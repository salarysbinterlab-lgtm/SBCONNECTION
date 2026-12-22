-- =====================================================================
-- 102_mission_proof_link_and_hardening.sql —
--   1. ระบบภารกิจแชร์: เพิ่มคอลัมน์ proof_url ใน sbc.mission_submissions + รับ p_proof_url ใน api.mission_submit
--      + ส่ง proof_url กลับใน api.adm_submissions เพื่อให้แอดมินคลิกเปิดตรวจโพสแชร์สาธารณะได้ทันที
--   2. อุดช่องโหว่กันปั้มแต้ม (Security Audit Hardening):
--      · api.news_open & api.news_read: เพิ่มเงื่อนไข (expire_at is null or expire_at > now()) กันยิงรับแต้มข่าวหมดอายุ
--      · api.reward_redeem: เพิ่มตรวจ rw.cost <= 0 กันของรางวัลตั้งแต้มผิดพลาดกลายเป็นบวกแต้ม
-- =====================================================================

alter table sbc.mission_submissions
  add column if not exists proof_url text;

-- ลบ signature 5-arg เก่าก่อนสร้าง 6-arg เพื่อไม่ให้ PostgREST overload ชนกัน
drop function if exists api.mission_submit(text, bigint, text, text, uuid);

create or replace function api.mission_submit(
  p_token         text,
  p_mission_id    bigint,
  p_evidence_file text default null,
  p_note          text default null,
  p_request_id    uuid default null,
  p_proof_url     text default null
)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp    text;
  m        sbc.missions%rowtype;
  v_used   int;
  v_id     bigint;
  v_bal    int;
  v_status text;
  v_url    text := nullif(left(btrim(coalesce(p_proof_url, '')), 1000), '');
  r        jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  r := sbc.replay(p_request_id); if r is not null then return r; end if;

  if v_url is not null and v_url !~* '^https?://' then
    return sbc.err('E_INVALID', jsonb_build_object('field', 'proof_url'));
  end if;

  select * into m from sbc.missions where id = p_mission_id for update;
  if not found or m.status <> 'active' then return sbc.err('E_NOT_FOUND'); end if;
  if m.dept_id is not null and m.dept_id is distinct from (select dept_id from sbc.employees where emp_id = v_emp) then
    return sbc.err('E_NOT_FOUND');
  end if;
  if (m.start_at is not null and m.start_at > now()) or (m.end_at is not null and m.end_at <= now()) then
    return sbc.err('E_CLOSED');
  end if;
  if m.needs_evidence then
    if p_evidence_file is null or not exists (select 1 from sbc.files f where f.file_id = p_evidence_file and f.owner_emp_id = v_emp) then
      return sbc.err('E_EVIDENCE');
    end if;
  end if;

  select count(*) into v_used from sbc.mission_submissions
   where mission_id = m.id and emp_id = v_emp and status <> 'rejected'
     and created_at >= sbc.mission_period_start(m.period);
  if v_used >= greatest(coalesce(m.max_per_user, 1), 1) then return sbc.err('E_LIMIT'); end if;

  v_status := case when m.needs_approval then 'pending' else 'approved' end;
  insert into sbc.mission_submissions(mission_id, emp_id, evidence_file, proof_url, note, status, points, reviewed_at)
  values (m.id, v_emp, p_evidence_file, v_url, left(p_note, 1000), v_status,
          case when v_status = 'approved' then greatest(m.points, 0) else 0 end,
          case when v_status = 'approved' then now() end)
  returning id into v_id;

  perform sbc.log_event(v_emp, 'MISSION_SUBMIT', 'mission', m.id::text, null,
    jsonb_build_object('submission', v_id, 'has_link', v_url is not null));
  if v_status = 'approved' and m.points > 0 then
    v_bal := sbc.add_points(v_emp, m.points, 'MISSION_APPROVE', 'mission_submission', v_id::text);
  end if;
  return sbc.remember(p_request_id, v_emp, 'mission_submit',
    sbc.ok(jsonb_build_object('submission_id', v_id, 'status', v_status,
      'points', case when v_status = 'approved' then greatest(m.points, 0) else 0 end, 'balance', v_bal)));
end $$;

-- ── แอดมิน: รายการรอตรวจภารกิจ (คืน proof_url + mission_link ให้แอดมินกดเปิดตรวจได้ทันที) ──
create or replace function api.adm_submissions(p_token text, p_status text default 'pending', p_limit int default 100)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'missions.review');
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', s.id, 'mission_id', m.id, 'mission', m.title, 'mission_link', m.link_url, 'points', m.points,
             'emp_id', e.emp_id, 'name', sbc.display_name(e), 'evidence', sbc.file_url(s.evidence_file, 1200),
             'proof_url', s.proof_url, 'note', s.note, 'status', s.status, 'created_at', s.created_at,
             'reviewed_by', s.reviewed_by, 'reviewed_at', s.reviewed_at, 'review_note', s.review_note) x
      from sbc.mission_submissions s join sbc.missions m on m.id = s.mission_id join sbc.employees e on e.emp_id = s.emp_id
     where p_status is null or s.status = p_status
     order by s.id desc limit least(greatest(coalesce(p_limit, 100), 1), 500)) t), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── Hardening 1: ข่าวอ่าน — กันยิง API รับแต้มจากข่าวที่หมดอายุแล้ว (expire_at <= now()) ──
create or replace function api.news_open(p_token text, p_news_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; n sbc.news%rowtype; v_at timestamptz; v_need int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into n from sbc.news
   where id = p_news_id and status = 'active' and publish_at <= now()
     and (expire_at is null or expire_at > now());
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  insert into sbc.news_opens(emp_id, news_id, opened_at) values (v_emp, n.id, now()) on conflict do nothing;
  select opened_at into v_at from sbc.news_opens where emp_id = v_emp and news_id = n.id;
  v_need := case when coalesce(n.link_url, '') <> '' or n.points <= 0 then 0 else greatest(coalesce(n.read_sec, 25), 0) end;
  return sbc.ok(jsonb_build_object(
    'opened_at', v_at,
    'read_sec', v_need,
    'left_sec', greatest(0, v_need - floor(extract(epoch from now() - v_at))::int),
    'is_link', coalesce(n.link_url, '') <> ''
  ));
end $$;

create or replace function api.news_read(p_token text, p_news_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; n sbc.news%rowtype; v_bal int; v_at timestamptz; v_need int; v_left int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into n from sbc.news
   where id = p_news_id and status = 'active' and publish_at <= now()
     and (expire_at is null or expire_at > now());
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if exists (select 1 from sbc.news_reads where emp_id = v_emp and news_id = n.id) then
    return sbc.ok(jsonb_build_object('points', 0, 'already', true));
  end if;

  v_need := case when coalesce(n.link_url, '') <> '' or n.points <= 0 then 0 else greatest(coalesce(n.read_sec, 25), 0) end;
  if v_need > 0 then
    select opened_at into v_at from sbc.news_opens where emp_id = v_emp and news_id = n.id;
    if v_at is null then
      insert into sbc.news_opens(emp_id, news_id, opened_at) values (v_emp, n.id, now()) on conflict do nothing;
      return sbc.err('E_READ_WAIT', jsonb_build_object('left_sec', v_need));
    end if;
    v_left := greatest(0, (v_need - 2) - floor(extract(epoch from now() - v_at))::int);
    if v_left > 0 then
      return sbc.err('E_READ_WAIT', jsonb_build_object('left_sec', v_left));
    end if;
  end if;

  insert into sbc.news_reads(emp_id, news_id, points) values (v_emp, n.id, greatest(n.points, 0)) on conflict do nothing;
  if not found then return sbc.ok(jsonb_build_object('points', 0, 'already', true)); end if;
  if n.points > 0 then
    v_bal := sbc.add_points(v_emp, n.points, 'NEWS_READ', 'news', n.id::text);
  else
    perform sbc.log_event(v_emp, 'NEWS_READ', 'news', n.id::text, 0);
  end if;
  return sbc.ok(jsonb_build_object('points', greatest(n.points, 0), 'balance', v_bal, 'already', false));
end $$;

-- ── Hardening 2: แลกของรางวัล — กัน rw.cost <= 0 กลายเป็นบวกแต้ม ──────────────────────────
create or replace function api.reward_redeem(p_token text, p_reward_id bigint, p_request_id uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; rw sbc.rewards%rowtype; v_id bigint; v_bal int; r jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  r := sbc.replay(p_request_id); if r is not null then return r; end if;

  select * into rw from sbc.rewards where id = p_reward_id for update;
  if not found or rw.status <> 'active' then return sbc.err('E_NOT_FOUND'); end if;
  if rw.cost <= 0 then return sbc.err('E_INVALID'); end if;
  if rw.stock <= 0 then return sbc.err('E_OUT_OF_STOCK'); end if;

  insert into sbc.redemptions(reward_id, emp_id, cost) values (rw.id, v_emp, rw.cost) returning id into v_id;
  begin
    v_bal := sbc.add_points(v_emp, -rw.cost, 'REDEEM', 'redemption', v_id::text, rw.name);
  exception when raise_exception then
    if sqlerrm = 'E_POINTS_NOT_ENOUGH' then
      delete from sbc.redemptions where id = v_id;
      return sbc.err('E_POINTS_NOT_ENOUGH');
    end if;
    raise;
  end;
  update sbc.rewards set stock = stock - 1, updated_at = now() where id = rw.id;
  return sbc.remember(p_request_id, v_emp, 'reward_redeem',
    sbc.ok(jsonb_build_object('redemption_id', v_id, 'balance', v_bal, 'status', 'pending')));
end $$;

grant execute on function api.mission_submit(text, bigint, text, text, uuid, text) to anon, authenticated, service_role;
grant execute on function api.adm_submissions(text, text, int) to anon, authenticated, service_role;
grant execute on function api.news_open(text, bigint) to anon, authenticated, service_role;
grant execute on function api.news_read(text, bigint) to anon, authenticated, service_role;
grant execute on function api.reward_redeem(text, bigint, uuid) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('102_mission_proof_link_and_hardening') on conflict do nothing;
notify pgrst, 'reload schema';
