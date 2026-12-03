-- =============================================================================
-- 004_api_user.sql — ฟังก์ชันฝั่งพนักงาน (หน้า Home ข่าว ภารกิจ รางวัล อันดับ แจ้งเตือน ประวัติ)
-- ทุกฟังก์ชันรับ p_token ตัวแรก · การเขียนที่มีแต้มรับ p_request_id กันกดซ้ำ
-- =============================================================================

create or replace function api.home(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; e sbc.employees%rowtype; b sbc.point_balances%rowtype; v_rank int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into e from sbc.employees where emp_id = v_emp;
  select * into b from sbc.point_balances where emp_id = v_emp;
  select 1 + count(*) into v_rank from sbc.point_balances pb join sbc.employees x on x.emp_id = pb.emp_id
   where x.status = 'active' and pb.balance > coalesce(b.balance, 0);
  return sbc.ok(jsonb_build_object(
    'user', sbc.employee_card(e),
    'balance', coalesce(b.balance, 0),
    'earned_total', coalesce(b.earned_total, 0),
    'rank', v_rank,
    'checked_in_today', exists(select 1 from sbc.checkins where emp_id = v_emp and day = (now() at time zone 'Asia/Bangkok')::date),
    'checkin_points', coalesce((sbc.setting('points.checkin'))::text::int, 1),
    'unread', (select count(*) from sbc.notifications n
                where (n.emp_id = v_emp or n.emp_id is null) and n.created_at > e.created_at - interval '30 days'
                  and not exists (select 1 from sbc.notification_reads r where r.emp_id = v_emp and r.notification_id = n.id)),
    'news', coalesce((select jsonb_agg(x) from (
               select jsonb_build_object('id', n.id, 'title', n.title, 'title_en', n.title_en,
                        'image', sbc.file_url(n.image_file, 600), 'points', n.points, 'pinned', n.pinned,
                        'publish_at', n.publish_at,
                        'read', exists(select 1 from sbc.news_reads r where r.emp_id = v_emp and r.news_id = n.id)) x
                 from sbc.news n
                where n.status = 'active' and n.publish_at <= now() and (n.expire_at is null or n.expire_at > now())
                order by n.pinned desc, n.publish_at desc limit 3) t), '[]'::jsonb),
    'top', coalesce((select jsonb_agg(x) from (
               select jsonb_build_object('emp_id', x.emp_id, 'name', sbc.display_name(x), 'nick_th', x.nick_th,
                        'avatar', sbc.file_url(x.avatar_file, 128), 'balance', pb.balance) x
                 from sbc.point_balances pb join sbc.employees x on x.emp_id = pb.emp_id
                where x.status = 'active' order by pb.balance desc, pb.earned_total desc, x.emp_id limit 5) t), '[]'::jsonb)));
end $$;

create or replace function api.checkin(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_day date := (now() at time zone 'Asia/Bangkok')::date;
        v_pts int := coalesce((sbc.setting('points.checkin'))::text::int, 1); v_bal int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  insert into sbc.checkins(emp_id, day, points) values (v_emp, v_day, v_pts) on conflict do nothing;
  if not found then return sbc.err('E_ALREADY'); end if;
  v_bal := sbc.add_points(v_emp, v_pts, 'CHECKIN', 'checkin', v_day::text);
  return sbc.ok(jsonb_build_object('points', v_pts, 'balance', v_bal, 'day', v_day));
end $$;

create or replace function api.news_list(p_token text, p_limit int default 20, p_before_id bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', n.id, 'title', n.title, 'title_en', n.title_en, 'body', n.body, 'body_en', n.body_en,
             'image', sbc.file_url(n.image_file, 800), 'points', n.points, 'pinned', n.pinned, 'publish_at', n.publish_at,
             'read', exists(select 1 from sbc.news_reads r where r.emp_id = v_emp and r.news_id = n.id)) x
      from sbc.news n
     where n.status = 'active' and n.publish_at <= now() and (n.expire_at is null or n.expire_at > now())
       and (p_before_id is null or n.id < p_before_id)
     order by n.pinned desc, n.publish_at desc, n.id desc
     limit least(greatest(coalesce(p_limit, 20), 1), 50)) t), '[]'::jsonb)));
end $$;

create or replace function api.news_read(p_token text, p_news_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; n sbc.news%rowtype; v_bal int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into n from sbc.news where id = p_news_id and status = 'active' and publish_at <= now();
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  insert into sbc.news_reads(emp_id, news_id, points) values (v_emp, n.id, n.points) on conflict do nothing;
  if not found then return sbc.ok(jsonb_build_object('points', 0, 'already', true)); end if;
  v_bal := sbc.add_points(v_emp, n.points, 'NEWS_READ', 'news', n.id::text);
  if n.points = 0 then perform sbc.log_event(v_emp, 'NEWS_READ', 'news', n.id::text, 0); end if;
  return sbc.ok(jsonb_build_object('points', n.points, 'balance', v_bal, 'already', false));
end $$;

create or replace function api.mission_list(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x order by (x->>'sort_key')) from (
    select jsonb_build_object('id', m.id, 'title', m.title, 'title_en', m.title_en, 'detail', m.detail, 'detail_en', m.detail_en,
             'image', sbc.file_url(m.image_file, 800), 'link_url', m.link_url, 'points', m.points,
             'needs_evidence', m.needs_evidence, 'needs_approval', m.needs_approval, 'max_per_user', m.max_per_user,
             'end_at', m.end_at,
             'done', (select count(*) from sbc.mission_submissions s where s.mission_id = m.id and s.emp_id = v_emp and s.status = 'approved'),
             'pending', (select count(*) from sbc.mission_submissions s where s.mission_id = m.id and s.emp_id = v_emp and s.status = 'pending'),
             'sort_key', to_char(coalesce(m.end_at, 'infinity'::timestamptz), 'YYYYMMDDHH24MI') || lpad(m.id::text, 12, '0')) x
      from sbc.missions m
     where m.status = 'active' and (m.start_at is null or m.start_at <= now()) and (m.end_at is null or m.end_at > now())) t), '[]'::jsonb)));
end $$;

create or replace function api.mission_submit(p_token text, p_mission_id bigint, p_evidence_file text default null,
  p_note text default null, p_request_id uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; m sbc.missions%rowtype; v_used int; v_id bigint; v_bal int; v_status text; r jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  r := sbc.replay(p_request_id); if r is not null then return r; end if;

  select * into m from sbc.missions where id = p_mission_id for update;
  if not found or m.status <> 'active' then return sbc.err('E_NOT_FOUND'); end if;
  if (m.start_at is not null and m.start_at > now()) or (m.end_at is not null and m.end_at <= now()) then return sbc.err('E_CLOSED'); end if;
  if m.needs_evidence then
    if p_evidence_file is null or not exists (select 1 from sbc.files f where f.file_id = p_evidence_file and f.owner_emp_id = v_emp) then
      return sbc.err('E_EVIDENCE');
    end if;
  end if;
  select count(*) into v_used from sbc.mission_submissions where mission_id = m.id and emp_id = v_emp and status <> 'rejected';
  if v_used >= m.max_per_user then return sbc.err('E_LIMIT'); end if;

  v_status := case when m.needs_approval then 'pending' else 'approved' end;
  insert into sbc.mission_submissions(mission_id, emp_id, evidence_file, note, status, points, reviewed_at)
  values (m.id, v_emp, p_evidence_file, left(p_note, 1000), v_status, case when v_status = 'approved' then m.points else 0 end,
          case when v_status = 'approved' then now() end)
  returning id into v_id;
  perform sbc.log_event(v_emp, 'MISSION_SUBMIT', 'mission', m.id::text, null, jsonb_build_object('submission', v_id));
  if v_status = 'approved' and m.points > 0 then
    v_bal := sbc.add_points(v_emp, m.points, 'MISSION_APPROVE', 'mission_submission', v_id::text);
  end if;
  return sbc.remember(p_request_id, v_emp, 'mission_submit',
    sbc.ok(jsonb_build_object('submission_id', v_id, 'status', v_status, 'points', case when v_status = 'approved' then m.points else 0 end, 'balance', v_bal)));
end $$;

create or replace function api.reward_list(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object(
    'balance', coalesce((select balance from sbc.point_balances where emp_id = v_emp), 0),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'name_en', r.name_en,
               'detail', r.detail, 'detail_en', r.detail_en, 'image', sbc.file_url(r.image_file, 600),
               'cost', r.cost, 'stock', r.stock) order by r.sort, r.cost, r.id)
             from sbc.rewards r where r.status = 'active'), '[]'::jsonb)));
end $$;

create or replace function api.reward_redeem(p_token text, p_reward_id bigint, p_request_id uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; rw sbc.rewards%rowtype; v_id bigint; v_bal int; r jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  r := sbc.replay(p_request_id); if r is not null then return r; end if;

  select * into rw from sbc.rewards where id = p_reward_id for update;
  if not found or rw.status <> 'active' then return sbc.err('E_NOT_FOUND'); end if;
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

create or replace function api.my_redemptions(p_token text, p_limit int default 30)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', d.id, 'reward', r.name, 'reward_en', r.name_en, 'image', sbc.file_url(r.image_file, 300),
             'cost', d.cost, 'status', d.status, 'note', d.note, 'created_at', d.created_at, 'handled_at', d.handled_at) x
      from sbc.redemptions d join sbc.rewards r on r.id = d.reward_id
     where d.emp_id = v_emp order by d.id desc limit least(greatest(coalesce(p_limit,30),1),100)) t), '[]'::jsonb)));
end $$;

create or replace function api.ranking(p_token text, p_limit int default 50)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('rank', row_number() over (order by pb.balance desc, pb.earned_total desc, e.emp_id),
             'emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th, 'nick_en', e.nick_en,
             'dept_th', d.name_th, 'dept_en', d.name_en, 'avatar', sbc.file_url(e.avatar_file, 128),
             'balance', pb.balance, 'me', e.emp_id = v_emp) x
      from sbc.point_balances pb join sbc.employees e on e.emp_id = pb.emp_id
      left join sbc.departments d on d.id = e.dept_id
     where e.status = 'active'
     order by pb.balance desc, pb.earned_total desc, e.emp_id
     limit least(greatest(coalesce(p_limit,50),1),500)) t), '[]'::jsonb)));
end $$;

create or replace function api.notifications(p_token text, p_limit int default 30)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', n.id, 'title', n.title, 'title_en', n.title_en, 'body', n.body, 'body_en', n.body_en,
             'kind', n.kind, 'ref_type', n.ref_type, 'ref_id', n.ref_id, 'created_at', n.created_at,
             'read', exists(select 1 from sbc.notification_reads r where r.emp_id = v_emp and r.notification_id = n.id)) x
      from sbc.notifications n
     where n.emp_id = v_emp or n.emp_id is null
     order by n.id desc limit least(greatest(coalesce(p_limit,30),1),100)) t), '[]'::jsonb)));
end $$;

-- p_id ว่าง = อ่านทั้งหมด
create or replace function api.notification_read(p_token text, p_id bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  insert into sbc.notification_reads(emp_id, notification_id)
  select v_emp, n.id from sbc.notifications n
   where (n.emp_id = v_emp or n.emp_id is null) and (p_id is null or n.id = p_id)
  on conflict do nothing;
  return sbc.ok();
end $$;

create or replace function api.my_history(p_token text, p_limit int default 50, p_before_id bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', l.id, 'at', l.created_at, 'delta', l.delta, 'balance', l.balance_after,
             'code', l.event_code, 'label_th', t.label_th, 'label_en', t.label_en, 'note', l.note) x
      from sbc.points_ledger l join sbc.event_types t on t.code = l.event_code
     where l.emp_id = v_emp and (p_before_id is null or l.id < p_before_id)
     order by l.id desc limit least(greatest(coalesce(p_limit,50),1),200)) t), '[]'::jsonb)));
end $$;

create or replace function api.calendar(p_token text, p_from date, p_to date)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then return sbc.err('E_INVALID'); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object(
      'day', c.day, 'kind', c.kind, 'label_th', c.label_th, 'label_en', c.label_en, 'color', c.color) order by c.day)
    from sbc.calendar c where c.day between p_from and p_to and c.kind <> 'weekend'), '[]'::jsonb)));
end $$;

insert into sbc.migrations(name) values ('004_api_user') on conflict do nothing;
