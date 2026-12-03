-- =============================================================================
-- 005_api_admin.sql — ฟังก์ชันฝั่งแอดมิน
-- ทุกตัวตรวจสิทธิ์ที่ฐาน (sbc.role_perms) ไม่เชื่อหน้าเว็บ
-- ข้อมูลพนักงาน/แผนก/ตำแหน่ง: เจ้าของคือ Sheet → แอปแก้ได้แค่ role / ล็อก / ออกรหัสชั่วคราว
-- เนื้อหา (ข่าว ภารกิจ รางวัล): เจ้าของคือแอป → ใช้ 3 ฟังก์ชันรวม list / save / archive
-- =============================================================================

create or replace function sbc.admin_emp(p_token text, p_perm text)
returns text language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then raise exception '%', sbc.session_code(p_token) using errcode = 'P0001'; end if;
  if not sbc.has_perm(v_emp, p_perm) then raise exception 'E_FORBIDDEN' using errcode = 'P0001'; end if;
  return v_emp;
end $$;

create or replace function sbc.code_of(p_sqlerrm text)
returns text language sql immutable as $$
  select case when p_sqlerrm ~ '^E_[A-Z_]+$' then p_sqlerrm else 'E_SERVER' end
$$;

-- ── Dashboard ─────────────────────────────────────────────────────────────────
create or replace function api.adm_dashboard(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  v_emp := sbc.admin_emp(p_token, 'admin.view');
  return sbc.ok(jsonb_build_object(
    'employees_active',    (select count(*) from sbc.employees where status = 'active'),
    'checkins_today',      (select count(*) from sbc.checkins where day = v_today),
    'logins_today',        (select count(distinct emp_id) from sbc.login_attempts where ok and at >= v_today::timestamptz),
    'missions_pending',    (select count(*) from sbc.mission_submissions where status = 'pending'),
    'redemptions_pending', (select count(*) from sbc.redemptions where status = 'pending'),
    'points_month',        (select coalesce(sum(delta),0) from sbc.points_ledger
                             where delta > 0 and created_at >= date_trunc('month', now() at time zone 'Asia/Bangkok')),
    'points_outstanding',  (select coalesce(sum(balance),0) from sbc.point_balances),
    'perms',               (select coalesce(jsonb_agg(perm), '[]') from sbc.role_perms rp join sbc.employees e on e.role = rp.role where e.emp_id = v_emp)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── พนักงาน ───────────────────────────────────────────────────────────────────
create or replace function api.adm_users(p_token text, p_q text default null, p_dept_id int default null,
  p_status text default 'active', p_limit int default 100, p_offset int default 0)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_q text := nullif(lower(btrim(coalesce(p_q,''))), '');
begin
  v_emp := sbc.admin_emp(p_token, 'users.view');
  return sbc.ok(jsonb_build_object(
    'total', (select count(*) from sbc.employees e
               where (p_status is null or e.status = p_status) and (p_dept_id is null or e.dept_id = p_dept_id)
                 and (v_q is null or lower(concat_ws(' ', e.emp_id, e.first_th, e.last_th, e.nick_th, e.first_en, e.last_en, e.nick_en, e.email)) like '%' || v_q || '%')),
    'items', coalesce((select jsonb_agg(x) from (
      select sbc.employee_card(e) || jsonb_build_object(
               'status', e.status, 'email', e.email, 'phone', e.phone, 'start_date', e.start_date,
               'balance', coalesce(pb.balance, 0), 'earned_total', coalesce(pb.earned_total, 0),
               'locked', c.locked_at is not null, 'must_change', coalesce(c.must_change, true),
               'has_password', c.pw_hash is not null,
               'last_login', (select max(a.at) from sbc.login_attempts a where a.emp_id = e.emp_id and a.ok)) x
        from sbc.employees e
        left join sbc.point_balances pb on pb.emp_id = e.emp_id
        left join sbc.credentials c on c.emp_id = e.emp_id
       where (p_status is null or e.status = p_status) and (p_dept_id is null or e.dept_id = p_dept_id)
         and (v_q is null or lower(concat_ws(' ', e.emp_id, e.first_th, e.last_th, e.nick_th, e.first_en, e.last_en, e.nick_en, e.email)) like '%' || v_q || '%')
       order by e.emp_id
       limit least(greatest(coalesce(p_limit,100),1),500) offset greatest(coalesce(p_offset,0),0)) t), '[]'::jsonb),
    'departments', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name_th', name_th, 'name_en', name_en) order by sort, name_th), '[]')
                      from sbc.departments where active)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ออกรหัสชั่วคราว (แสดงให้แอดมินครั้งเดียว) + ตัด session เดิม
create or replace function api.adm_user_issue_temp(p_token text, p_emp_id text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; e sbc.employees%rowtype; v_pw text; v_hours int := coalesce((sbc.setting('auth.temp_hours'))::text::int, 72);
begin
  v_emp := sbc.admin_emp(p_token, 'users.manage');
  select * into e from sbc.employees where emp_id = p_emp_id and status = 'active';
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if (select rank from sbc.roles where role = e.role) >= (select r.rank from sbc.roles r join sbc.employees a on a.role = r.role where a.emp_id = v_emp)
     and e.emp_id <> v_emp then
    return sbc.err('E_FORBIDDEN');
  end if;
  v_pw := sbc.issue_temp(e.emp_id, v_hours, 'PASSWORD_TEMP_ISSUE', v_emp, 'admin');
  update sbc.credentials set must_change = true where emp_id = e.emp_id;
  update sbc.sessions set revoked_at = now() where emp_id = e.emp_id and revoked_at is null;
  return sbc.ok(jsonb_build_object('emp_id', e.emp_id, 'email', e.email, 'temp_password', v_pw, 'hours', v_hours));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_user_lock(p_token text, p_emp_id text, p_locked boolean)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'users.manage');
  if p_emp_id = v_emp then return sbc.err('E_INVALID'); end if;
  if not exists (select 1 from sbc.employees where emp_id = p_emp_id) then return sbc.err('E_NOT_FOUND'); end if;
  insert into sbc.credentials(emp_id) values (p_emp_id) on conflict do nothing;
  update sbc.credentials set locked_at = case when p_locked then now() end,
                             locked_by = case when p_locked then v_emp end, updated_at = now()
   where emp_id = p_emp_id;
  if p_locked then update sbc.sessions set revoked_at = now() where emp_id = p_emp_id and revoked_at is null; end if;
  perform sbc.log_event(p_emp_id, 'USER_LOCK', null, null, null, jsonb_build_object('locked', p_locked), v_emp, 'admin');
  return sbc.ok(jsonb_build_object('locked', p_locked));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- role เปลี่ยนได้เฉพาะในแอป (Sheet ไม่มีสิทธิ์ให้ role) และให้ได้ไม่เกินระดับตัวเอง
create or replace function api.adm_user_set_role(p_token text, p_emp_id text, p_role text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_my int; v_old text;
begin
  v_emp := sbc.admin_emp(p_token, 'users.manage');
  select r.rank into v_my from sbc.roles r join sbc.employees e on e.role = r.role where e.emp_id = v_emp;
  select role into v_old from sbc.employees where emp_id = p_emp_id;
  if v_old is null or not exists (select 1 from sbc.roles where role = p_role) then return sbc.err('E_NOT_FOUND'); end if;
  if p_emp_id = v_emp then return sbc.err('E_INVALID'); end if;
  if (select rank from sbc.roles where role = p_role) >= v_my or (select rank from sbc.roles where role = v_old) >= v_my then
    return sbc.err('E_FORBIDDEN');
  end if;
  update sbc.employees set role = p_role, updated_at = now() where emp_id = p_emp_id;
  perform sbc.log_event(p_emp_id, 'USER_ROLE', null, null, null, jsonb_build_object('from', v_old, 'to', p_role), v_emp, 'admin');
  return sbc.ok(jsonb_build_object('role', p_role));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── เนื้อหา: news / mission / reward (3 ฟังก์ชันรวม) ──────────────────────────────
create or replace function api.adm_content_list(p_token text, p_kind text, p_status text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_items jsonb;
begin
  v_emp := sbc.admin_emp(p_token, case p_kind when 'news' then 'news.manage' when 'mission' then 'missions.manage'
                                              when 'reward' then 'rewards.manage' else 'E_INVALID' end);
  if p_kind = 'news' then
    select coalesce(jsonb_agg(to_jsonb(n) || jsonb_build_object('image', sbc.file_url(n.image_file, 400),
             'reads', (select count(*) from sbc.news_reads r where r.news_id = n.id)) order by n.pinned desc, n.publish_at desc), '[]')
      into v_items from sbc.news n where p_status is null or n.status = p_status;
  elsif p_kind = 'mission' then
    select coalesce(jsonb_agg(to_jsonb(m) || jsonb_build_object('image', sbc.file_url(m.image_file, 400),
             'approved', (select count(*) from sbc.mission_submissions s where s.mission_id = m.id and s.status = 'approved'),
             'pending',  (select count(*) from sbc.mission_submissions s where s.mission_id = m.id and s.status = 'pending')) order by m.id desc), '[]')
      into v_items from sbc.missions m where p_status is null or m.status = p_status;
  elsif p_kind = 'reward' then
    select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('image', sbc.file_url(r.image_file, 400),
             'redeemed', (select count(*) from sbc.redemptions d where d.reward_id = r.id and d.status not in ('rejected','cancelled'))) order by r.sort, r.id), '[]')
      into v_items from sbc.rewards r where p_status is null or r.status = p_status;
  end if;
  return sbc.ok(jsonb_build_object('items', v_items));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- p_data.id ว่าง = สร้างใหม่ · มี = แก้
create or replace function api.adm_content_save(p_token text, p_kind text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint := nullif(p_data->>'id','')::bigint; v_img text := nullif(p_data->>'image_file','');
        v_before jsonb; v_after jsonb;
begin
  v_emp := sbc.admin_emp(p_token, case p_kind when 'news' then 'news.manage' when 'mission' then 'missions.manage'
                                              when 'reward' then 'rewards.manage' else 'E_INVALID' end);
  if v_img is not null and v_img !~ '^img/' and not exists (select 1 from sbc.files where file_id = v_img) then
    return sbc.err('E_INVALID', jsonb_build_object('field', 'image_file'));
  end if;
  if coalesce(btrim(p_data->>case when p_kind = 'reward' then 'name' else 'title' end), '') = '' then
    return sbc.err('E_INVALID', jsonb_build_object('field', case when p_kind = 'reward' then 'name' else 'title' end));
  end if;

  if p_kind = 'news' then
    if v_id is not null then select to_jsonb(n) into v_before from sbc.news n where id = v_id; if v_before is null then return sbc.err('E_NOT_FOUND'); end if; end if;
    insert into sbc.news as n (id, title, title_en, body, body_en, image_file, points, pinned, publish_at, expire_at, status, created_by)
    values (coalesce(v_id, nextval(pg_get_serial_sequence('sbc.news','id'))), btrim(p_data->>'title'), p_data->>'title_en', p_data->>'body', p_data->>'body_en', v_img,
            greatest(coalesce((p_data->>'points')::int, 0), 0), coalesce((p_data->>'pinned')::boolean, false),
            coalesce((p_data->>'publish_at')::timestamptz, now()), (p_data->>'expire_at')::timestamptz,
            coalesce(nullif(p_data->>'status',''), 'active'), v_emp)
    on conflict (id) do update set title = excluded.title, title_en = excluded.title_en, body = excluded.body, body_en = excluded.body_en,
            image_file = excluded.image_file, points = excluded.points, pinned = excluded.pinned, publish_at = excluded.publish_at,
            expire_at = excluded.expire_at, status = excluded.status, updated_at = now()
    returning id, to_jsonb(n) into v_id, v_after;
  elsif p_kind = 'mission' then
    if v_id is not null then select to_jsonb(m) into v_before from sbc.missions m where id = v_id; if v_before is null then return sbc.err('E_NOT_FOUND'); end if; end if;
    insert into sbc.missions as m (id, title, title_en, detail, detail_en, image_file, link_url, points, needs_evidence, needs_approval,
                              max_per_user, start_at, end_at, status, created_by)
    values (coalesce(v_id, nextval(pg_get_serial_sequence('sbc.missions','id'))), btrim(p_data->>'title'), p_data->>'title_en', p_data->>'detail', p_data->>'detail_en',
            v_img, p_data->>'link_url', greatest(coalesce((p_data->>'points')::int, 0), 0),
            coalesce((p_data->>'needs_evidence')::boolean, false), coalesce((p_data->>'needs_approval')::boolean, true),
            greatest(coalesce((p_data->>'max_per_user')::int, 1), 1), (p_data->>'start_at')::timestamptz, (p_data->>'end_at')::timestamptz,
            coalesce(nullif(p_data->>'status',''), 'active'), v_emp)
    on conflict (id) do update set title = excluded.title, title_en = excluded.title_en, detail = excluded.detail, detail_en = excluded.detail_en,
            image_file = excluded.image_file, link_url = excluded.link_url, points = excluded.points, needs_evidence = excluded.needs_evidence,
            needs_approval = excluded.needs_approval, max_per_user = excluded.max_per_user, start_at = excluded.start_at,
            end_at = excluded.end_at, status = excluded.status, updated_at = now()
    returning id, to_jsonb(m) into v_id, v_after;
  elsif p_kind = 'reward' then
    if coalesce((p_data->>'cost')::int, 0) <= 0 then return sbc.err('E_INVALID', jsonb_build_object('field', 'cost')); end if;
    if v_id is not null then select to_jsonb(r) into v_before from sbc.rewards r where id = v_id; if v_before is null then return sbc.err('E_NOT_FOUND'); end if; end if;
    insert into sbc.rewards as r (id, name, name_en, detail, detail_en, image_file, cost, stock, status, sort, created_by)
    values (coalesce(v_id, nextval(pg_get_serial_sequence('sbc.rewards','id'))), btrim(p_data->>'name'), p_data->>'name_en', p_data->>'detail', p_data->>'detail_en', v_img,
            (p_data->>'cost')::int, greatest(coalesce((p_data->>'stock')::int, 0), 0),
            coalesce(nullif(p_data->>'status',''), 'active'), coalesce((p_data->>'sort')::smallint, 0), v_emp)
    on conflict (id) do update set name = excluded.name, name_en = excluded.name_en, detail = excluded.detail, detail_en = excluded.detail_en,
            image_file = excluded.image_file, cost = excluded.cost, stock = excluded.stock, status = excluded.status,
            sort = excluded.sort, updated_at = now()
    returning id, to_jsonb(r) into v_id, v_after;
  end if;

  perform sbc.log_event(null, 'CONTENT_SAVE', p_kind, v_id::text, null,
                        jsonb_build_object('before', v_before, 'after', v_after), v_emp, 'admin');
  return sbc.ok(jsonb_build_object('id', v_id));
exception
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or check_violation or numeric_value_out_of_range then
    return sbc.err('E_INVALID', jsonb_build_object('detail', sqlerrm));
end $$;

-- ไม่ลบจริง: เปลี่ยนเป็น archived (ประวัติการอ่าน/แลกยังอยู่ครบ)
create or replace function api.adm_content_archive(p_token text, p_kind text, p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, case p_kind when 'news' then 'news.manage' when 'mission' then 'missions.manage'
                                              when 'reward' then 'rewards.manage' else 'E_INVALID' end);
  if p_kind = 'news'    then update sbc.news     set status = 'archived', updated_at = now() where id = p_id;
  elsif p_kind = 'mission' then update sbc.missions set status = 'archived', updated_at = now() where id = p_id;
  elsif p_kind = 'reward'  then update sbc.rewards  set status = 'archived', updated_at = now() where id = p_id;
  end if;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  perform sbc.log_event(null, 'CONTENT_DELETE', p_kind, p_id::text, null, '{}'::jsonb, v_emp, 'admin');
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── ตรวจภารกิจ ────────────────────────────────────────────────────────────────
create or replace function api.adm_submissions(p_token text, p_status text default 'pending', p_limit int default 100)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'missions.review');
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', s.id, 'mission_id', m.id, 'mission', m.title, 'points', m.points,
             'emp_id', e.emp_id, 'name', sbc.display_name(e), 'evidence', sbc.file_url(s.evidence_file, 1200),
             'note', s.note, 'status', s.status, 'created_at', s.created_at, 'reviewed_by', s.reviewed_by,
             'reviewed_at', s.reviewed_at, 'review_note', s.review_note) x
      from sbc.mission_submissions s join sbc.missions m on m.id = s.mission_id join sbc.employees e on e.emp_id = s.emp_id
     where p_status is null or s.status = p_status
     order by s.id desc limit least(greatest(coalesce(p_limit,100),1),500)) t), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_submission_review(p_token text, p_id bigint, p_approve boolean, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; s sbc.mission_submissions%rowtype; m sbc.missions%rowtype; v_bal int;
begin
  v_emp := sbc.admin_emp(p_token, 'missions.review');
  select * into s from sbc.mission_submissions where id = p_id for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if s.status <> 'pending' then return sbc.err('E_ALREADY'); end if;
  select * into m from sbc.missions where id = s.mission_id;
  update sbc.mission_submissions
     set status = case when p_approve then 'approved' else 'rejected' end,
         points = case when p_approve then m.points else 0 end,
         reviewed_by = v_emp, reviewed_at = now(), review_note = left(p_note, 500)
   where id = p_id;
  if p_approve and m.points > 0 then
    v_bal := sbc.add_points(s.emp_id, m.points, 'MISSION_APPROVE', 'mission_submission', s.id::text, m.title, v_emp, 'admin');
  else
    perform sbc.log_event(s.emp_id, case when p_approve then 'MISSION_APPROVE' else 'MISSION_REJECT' end,
                          'mission_submission', s.id::text, 0, jsonb_build_object('note', p_note), v_emp, 'admin');
  end if;
  insert into sbc.notifications(emp_id, title, title_en, body, kind, ref_type, ref_id)
  values (s.emp_id,
          case when p_approve then 'ภารกิจได้รับการอนุมัติ' else 'ภารกิจไม่ได้รับการอนุมัติ' end,
          case when p_approve then 'Mission approved' else 'Mission not approved' end,
          m.title || coalesce(' — ' || nullif(p_note,''), ''), 'mission', 'mission', m.id::text);
  return sbc.ok(jsonb_build_object('status', case when p_approve then 'approved' else 'rejected' end));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── การแลกของรางวัล ────────────────────────────────────────────────────────────
create or replace function api.adm_redemptions(p_token text, p_status text default 'pending', p_limit int default 100)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'redemptions.manage');
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', d.id, 'reward_id', r.id, 'reward', r.name, 'cost', d.cost, 'emp_id', e.emp_id,
             'name', sbc.display_name(e), 'status', d.status, 'note', d.note, 'created_at', d.created_at,
             'handled_by', d.handled_by, 'handled_at', d.handled_at) x
      from sbc.redemptions d join sbc.rewards r on r.id = d.reward_id join sbc.employees e on e.emp_id = d.emp_id
     where p_status is null or d.status = p_status
     order by d.id desc limit least(greatest(coalesce(p_limit,100),1),500)) t), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- pending → approved → delivered · rejected/cancelled = คืนแต้ม + คืนสต็อก
create or replace function api.adm_redemption_update(p_token text, p_id bigint, p_status text, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; d sbc.redemptions%rowtype;
begin
  v_emp := sbc.admin_emp(p_token, 'redemptions.manage');
  select * into d from sbc.redemptions where id = p_id for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if d.status in ('delivered','rejected','cancelled') then return sbc.err('E_ALREADY'); end if;
  if p_status not in ('approved','delivered','rejected','cancelled') or (d.status = 'approved' and p_status = 'approved') then
    return sbc.err('E_INVALID');
  end if;
  update sbc.redemptions set status = p_status, handled_by = v_emp, handled_at = now(), note = coalesce(left(p_note,500), note)
   where id = p_id;
  if p_status in ('rejected','cancelled') then
    perform sbc.add_points(d.emp_id, d.cost, 'REDEEM_REFUND', 'redemption', d.id::text, p_note, v_emp, 'admin');
    update sbc.rewards set stock = stock + 1, updated_at = now() where id = d.reward_id;
  else
    perform sbc.log_event(d.emp_id, 'REDEEM_STATUS', 'redemption', d.id::text, null,
                          jsonb_build_object('from', d.status, 'to', p_status), v_emp, 'admin');
  end if;
  insert into sbc.notifications(emp_id, title, title_en, body, kind, ref_type, ref_id)
  values (d.emp_id, 'อัปเดตการแลกของรางวัล', 'Redemption updated',
          (select name from sbc.rewards where id = d.reward_id) || ' : ' || p_status, 'redeem', 'redemption', d.id::text);
  return sbc.ok(jsonb_build_object('status', p_status));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── แต้ม / แจ้งเตือน / log ─────────────────────────────────────────────────────
create or replace function api.adm_points_adjust(p_token text, p_emp_id text, p_delta int, p_note text, p_request_id uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_bal int; r jsonb;
begin
  v_emp := sbc.admin_emp(p_token, 'points.adjust');
  r := sbc.replay(p_request_id); if r is not null then return r; end if;
  if coalesce(p_delta, 0) = 0 or abs(p_delta) > 100000 or coalesce(btrim(p_note), '') = '' then return sbc.err('E_INVALID'); end if;
  if not exists (select 1 from sbc.employees where emp_id = p_emp_id) then return sbc.err('E_NOT_FOUND'); end if;
  v_bal := sbc.add_points(p_emp_id, p_delta, 'POINTS_ADJUST', 'admin', v_emp, left(p_note, 300), v_emp, 'admin');
  return sbc.remember(p_request_id, v_emp, 'adm_points_adjust', sbc.ok(jsonb_build_object('balance', v_bal)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- p_emp_id ว่าง = ส่งทุกคน
create or replace function api.adm_notify(p_token text, p_emp_id text, p_title text, p_body text default null,
  p_title_en text default null, p_body_en text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint;
begin
  v_emp := sbc.admin_emp(p_token, 'news.manage');
  if coalesce(btrim(p_title), '') = '' then return sbc.err('E_INVALID'); end if;
  insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind)
  values (nullif(p_emp_id,''), btrim(p_title), p_title_en, p_body, p_body_en, 'admin') returning id into v_id;
  return sbc.ok(jsonb_build_object('id', v_id));
exception when foreign_key_violation then return sbc.err('E_NOT_FOUND');
          when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_logs(p_token text, p_emp_id text default null, p_code text default null,
  p_limit int default 100, p_before_id bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'logs.view');
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', l.id, 'at', l.at, 'emp_id', l.emp_id, 'actor', l.actor_emp_id, 'code', l.event_code,
             'label_th', t.label_th, 'label_en', t.label_en, 'ref_type', l.ref_type, 'ref_id', l.ref_id,
             'points', l.points_delta, 'source', l.source, 'detail', l.detail) x
      from sbc.event_log l join sbc.event_types t on t.code = l.event_code
     where (p_emp_id is null or l.emp_id = p_emp_id) and (p_code is null or l.event_code = p_code)
       and (p_before_id is null or l.id < p_before_id)
     order by l.id desc limit least(greatest(coalesce(p_limit,100),1),500)) t), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_first_password_set(p_token text, p_plain text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'settings.manage');
  return sbc.set_first_password(p_plain, v_emp);
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

insert into sbc.migrations(name) values ('005_api_admin') on conflict do nothing;
