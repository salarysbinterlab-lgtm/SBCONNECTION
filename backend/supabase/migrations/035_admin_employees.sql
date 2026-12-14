-- =============================================================================
-- 035_admin_employees.sql — แอดมินเพิ่ม/แก้พนักงานในแอป + Sheet EMPLOYEES ซิงก์ 2 ทาง (ผู้ใช้สั่ง 2026-12-12)
-- -----------------------------------------------------------------------------
--   ข้อมูลหลักอยู่ใน Supabase · Sheet ยังแก้ได้ (dev คนเดียวเข้าถึง) · ชนกันในรอบเดียว → แอปชนะ
--   1) แอดมิน (users.manage) เพิ่มพนักงาน: รหัส ชื่อ แผนก ตำแหน่ง เบอร์ เมล วันเริ่มงาน วันเกิด role → ได้รหัสผ่านครั้งแรก (แสดงครั้งเดียว)
--      ไม่มีช่องรูป (ใช้รูปตัวอักษรจนกว่าพนักงานตั้งเอง) · รหัสพนักงานแก้ไม่ได้หลังสร้าง
--   2) แก้ข้อมูล / ใช้งาน-พ้นสภาพ / ออกรหัสชั่วคราว: ได้ทุกบัญชี ยกเว้นบัญชี dev (เฉพาะ dev ทำกับ dev)
--   3) role ที่แอดมินตั้งได้: user manager exec hr admin · admin_it และ dev = dev เท่านั้น
--      เปลี่ยน role ของคนที่เป็น admin_it = dev เท่านั้น · เปลี่ยน role / ปิดบัญชีตัวเองไม่ได้
--   4) แผนก/ตำแหน่ง: แอดมินเพิ่ม แก้ชื่อ ปิดใช้งานได้ในแอป
--   5) ซิงก์: แถวที่แอปแก้ (app_pending) → Sheet ข้ามแถวนั้นตอนส่งเข้า แล้วระบบเขียนค่าจากแอปลง Sheet (sys_master_pending / sys_master_ack)
--   ยังเป็นของ dev เหมือนเดิม: ปรับแต้ม ลบรูป ตั้งกรอบ ล็อก/แบน
--   เขียนทับในไฟล์นี้: api.adm_user_issue_temp · api.adm_user_set_role (005) · api.sys_sync_master (006)
--   ⚠ ไม่ลบ/ไม่แก้ข้อมูลเดิม — เพิ่มแค่คอลัมน์ app_pending (ค่าเริ่ม false)
-- =============================================================================

alter table sbc.employees   add column if not exists app_pending boolean not null default false;
alter table sbc.departments add column if not exists app_pending boolean not null default false;
alter table sbc.positions   add column if not exists app_pending boolean not null default false;
create index if not exists employees_app_pending_ix   on sbc.employees (emp_id) where app_pending;

insert into sbc.messages(code, th, en) values
  ('E_EMP_EXISTS', 'รหัสพนักงานนี้มีอยู่แล้ว', 'This employee ID already exists'),
  ('E_EMP_ID',     'รหัสพนักงานใช้ได้เฉพาะ A-Z 0-9 . _ - ยาวไม่เกิน 30 ตัว', 'Employee ID may use A-Z 0-9 . _ - only (max 30)'),
  ('E_NAME_REQUIRED', 'ต้องมีชื่อไทยหรือชื่ออังกฤษ', 'Thai or English first name is required'),
  ('E_EMAIL_INVALID', 'อีเมลไม่ถูกต้อง', 'Invalid email'),
  ('E_EMAIL_EXISTS',  'อีเมลนี้มีพนักงานคนอื่นใช้แล้ว', 'This email is used by another employee'),
  ('E_ROLE_DENIED',   'ตั้ง role นี้ไม่ได้ (admin_it และ dev ตั้งได้เฉพาะ dev)', 'You cannot assign this role (admin_it and dev are dev-only)'),
  ('E_SELF',          'ทำรายการนี้กับบัญชีตัวเองไม่ได้', 'You cannot do this to your own account'),
  ('E_DEV_ONLY',      'บัญชี dev แก้ได้เฉพาะ dev', 'Only dev can change the dev account'),
  ('E_MASTER_EXISTS', 'ชื่อนี้มีอยู่แล้ว', 'This name already exists')
on conflict (code) do update set th = excluded.th, en = excluded.en;

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('EMP_CREATE', 'admin', 'แอดมินเพิ่มพนักงาน', 'Admin added employee', true),
  ('EMP_UPDATE', 'admin', 'แอดมินแก้ข้อมูลพนักงาน', 'Admin edited employee', true),
  ('EMP_STATUS', 'admin', 'แอดมินเปลี่ยนสถานะพนักงาน', 'Admin changed employee status', true),
  ('MASTER_SAVE', 'admin', 'แอดมินบันทึกแผนก/ตำแหน่ง', 'Admin saved department/position', true)
on conflict (code) do nothing;

insert into sbc.settings(key, value, description, is_public, level) values
  ('auth.new_emp_hours', '168', 'อายุรหัสผ่านครั้งแรกของพนักงานใหม่ที่แอดมินเพิ่ม (ชั่วโมง)', false, 'admin')
on conflict (key) do nothing;

-- set_role เดิมถูกแปลงเป็นสิทธิ์ dev (033) → เลิกแปลง ใช้กติกาใหม่ด้านล่าง
delete from sbc.perm_patches where fn = 'api.adm_user_set_role(text,text,text)';

-- ── กติกา ───────────────────────────────────────────────────────────────────────
create or replace function sbc.is_dev(p_emp text)
returns boolean language sql stable set search_path = pg_catalog, sbc as $$
  select exists (select 1 from sbc.employees where emp_id = p_emp and role = 'dev' and status = 'active')
$$;

-- role ที่ผู้ทำตั้งให้คนอื่นได้
create or replace function sbc.assignable_roles(p_actor text)
returns text[] language sql stable set search_path = pg_catalog, sbc as $$
  select case when sbc.is_dev(p_actor)
              then array(select role from sbc.roles where role <> 'dev' order by rank)
              else array(select role from sbc.roles where role in ('user', 'manager', 'exec', 'hr', 'admin') order by rank) end
$$;

-- ตรวจเปลี่ยน role: คืน null = ได้ · คืนรหัส error
create or replace function sbc.role_change_error(p_actor text, p_target text, p_old text, p_new text)
returns text language sql stable set search_path = pg_catalog, sbc as $$
  select case
    when p_new is not distinct from p_old then null
    when not exists (select 1 from sbc.roles where role = p_new) then 'E_INVALID'
    when p_target = p_actor then 'E_SELF'
    when sbc.is_dev(p_actor) then case when p_new = 'dev' then 'E_ROLE_DENIED' end
    when p_old in ('dev', 'admin_it') then 'E_ROLE_DENIED'
    when not (p_new = any (sbc.assignable_roles(p_actor))) then 'E_ROLE_DENIED'
  end
$$;

-- แผนก/ตำแหน่ง (ใช้ในฟอร์ม)
create or replace function sbc.master_list(p_kind text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'code', code, 'name_th', name_th, 'name_en', name_en, 'active', active,
           'count', (select count(*) from sbc.employees e where e.status = 'active'
                       and case when p_kind = 'dept' then e.dept_id = m.id else e.position_id = m.id end))
         order by sort, name_th), '[]'::jsonb)
    from (select id, code, name_th, name_en, active, sort from sbc.departments where p_kind = 'dept'
          union all
          select id, code, name_th, name_en, active, sort from sbc.positions where p_kind = 'pos') m
$$;

-- ── ฟอร์ม (เพิ่ม = p_emp_id ว่าง) ──────────────────────────────────────────────────
create or replace function api.adm_emp_form(p_token text, p_emp_id text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_me text; e sbc.employees%rowtype; v_emp jsonb; v_dev boolean;
begin
  v_me := sbc.admin_emp(p_token, 'users.manage');
  v_dev := sbc.is_dev(v_me);
  if p_emp_id is not null then
    select * into e from sbc.employees where emp_id = p_emp_id;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
    v_emp := jsonb_build_object('emp_id', e.emp_id, 'first_th', e.first_th, 'last_th', e.last_th, 'nick_th', e.nick_th,
      'first_en', e.first_en, 'last_en', e.last_en, 'nick_en', e.nick_en, 'dept_id', e.dept_id, 'position_id', e.position_id,
      'email', e.email, 'phone', e.phone, 'start_date', e.start_date, 'birth_date', e.birth_date, 'role', e.role, 'status', e.status);
  end if;
  return sbc.ok(jsonb_build_object(
    'emp', v_emp,
    'departments', sbc.master_list('dept'),
    'positions', sbc.master_list('pos'),
    'roles', (select coalesce(jsonb_agg(jsonb_build_object('role', r.role, 'label_th', r.label_th, 'label_en', r.label_en) order by r.rank), '[]')
                from sbc.roles r where r.role = any (sbc.assignable_roles(v_me))),
    'can_edit', p_emp_id is null or e.role <> 'dev' or v_dev,
    'can_role', p_emp_id is null or (e.emp_id <> v_me and (v_dev or e.role not in ('dev', 'admin_it'))),
    'can_status', p_emp_id is not null and e.emp_id <> v_me and (v_dev or e.role <> 'dev'),
    'is_dev', v_dev));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── เพิ่ม / แก้ (p_emp_id ว่าง = เพิ่ม · รหัสมาจาก p_data.emp_id) ────────────────────────
create or replace function api.adm_emp_save(p_token text, p_emp_id text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_me text; v_new boolean := p_emp_id is null; e sbc.employees%rowtype; v_id text; v_err text;
  v_role text; v_dept smallint; v_pos smallint; v_email text; v_start date; v_birth date; v_pw text; v_hours int;
  v_before jsonb; v_after jsonb;
begin
  v_me := sbc.admin_emp(p_token, 'users.manage');
  if jsonb_typeof(p_data) is distinct from 'object' then return sbc.err('E_INVALID'); end if;

  if v_new then
    v_id := sbc.clean(p_data, 'emp_id');
    if v_id is null or v_id !~ '^[A-Za-z0-9._-]{1,30}$' then return sbc.err('E_EMP_ID'); end if;
    if exists (select 1 from sbc.employees where lower(emp_id) = lower(v_id)) then return sbc.err('E_EMP_EXISTS'); end if;
  else
    select * into e from sbc.employees where emp_id = p_emp_id for update;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
    if e.role = 'dev' and not sbc.is_dev(v_me) then return sbc.err('E_DEV_ONLY'); end if;
    v_id := e.emp_id;
  end if;

  if sbc.clean(p_data, 'first_th') is null and sbc.clean(p_data, 'first_en') is null then return sbc.err('E_NAME_REQUIRED'); end if;
  v_email := lower(sbc.clean(p_data, 'email'));
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return sbc.err('E_EMAIL_INVALID'); end if;
  if v_email is not null and exists (select 1 from sbc.employees where lower(email) = v_email and emp_id <> v_id) then
    return sbc.err('E_EMAIL_EXISTS');
  end if;
  v_dept := nullif(p_data->>'dept_id', '')::smallint;
  v_pos  := nullif(p_data->>'position_id', '')::smallint;
  if v_dept is not null and not exists (select 1 from sbc.departments where id = v_dept) then return sbc.err('E_NOT_FOUND'); end if;
  if v_pos  is not null and not exists (select 1 from sbc.positions   where id = v_pos)  then return sbc.err('E_NOT_FOUND'); end if;
  begin
    v_start := sbc.parse_date(sbc.clean(p_data, 'start_date'));
    v_birth := sbc.parse_date(sbc.clean(p_data, 'birth_date'));
  exception when others then return sbc.err('E_INVALID');
  end;
  if v_birth is not null and (v_birth > current_date or v_birth < date '1920-01-01') then return sbc.err('E_INVALID'); end if;

  v_role := coalesce(sbc.clean(p_data, 'role'), case when v_new then 'user' else e.role end);
  v_err := case when v_new then
                  case when not exists (select 1 from sbc.roles where role = v_role) then 'E_INVALID'
                       when not (v_role = any (sbc.assignable_roles(v_me))) then 'E_ROLE_DENIED' end
                else sbc.role_change_error(v_me, v_id, e.role, v_role) end;
  if v_err is not null then return sbc.err(v_err); end if;

  if v_new then
    insert into sbc.employees(emp_id, first_th, last_th, nick_th, first_en, last_en, nick_en, dept_id, position_id,
                              email, phone, start_date, birth_date, role, status, app_pending)
    values (v_id, sbc.clean(p_data,'first_th'), sbc.clean(p_data,'last_th'), sbc.clean(p_data,'nick_th'),
            sbc.clean(p_data,'first_en'), sbc.clean(p_data,'last_en'), sbc.clean(p_data,'nick_en'), v_dept, v_pos,
            v_email, sbc.clean(p_data,'phone'), v_start, v_birth, v_role, 'active', true);
    insert into sbc.point_balances(emp_id) values (v_id) on conflict do nothing;
    v_hours := coalesce((sbc.setting('auth.new_emp_hours') #>> '{}')::int, 168);
    v_pw := sbc.issue_temp(v_id, v_hours, 'PASSWORD_TEMP_ISSUE', v_me, 'admin');
    update sbc.credentials set must_change = true where emp_id = v_id;
    perform sbc.log_event(v_id, 'EMP_CREATE', null, null, null, jsonb_build_object('role', v_role), v_me, 'admin');
    return sbc.ok(jsonb_build_object('emp_id', v_id, 'created', true, 'temp_password', v_pw, 'hours', v_hours));
  end if;

  v_before := to_jsonb(e) - 'sheet_hash' - 'updated_at' - 'app_pending' - 'extra' - 'avatar_file' - 'created_at';
  update sbc.employees set first_th = sbc.clean(p_data,'first_th'), last_th = sbc.clean(p_data,'last_th'), nick_th = sbc.clean(p_data,'nick_th'),
         first_en = sbc.clean(p_data,'first_en'), last_en = sbc.clean(p_data,'last_en'), nick_en = sbc.clean(p_data,'nick_en'),
         dept_id = v_dept, position_id = v_pos, email = v_email, phone = sbc.clean(p_data,'phone'),
         start_date = v_start, birth_date = v_birth, role = v_role, app_pending = true, updated_at = now()
   where emp_id = v_id
  returning to_jsonb(employees.*) - 'sheet_hash' - 'updated_at' - 'app_pending' - 'extra' - 'avatar_file' - 'created_at' into v_after;
  perform sbc.log_event(v_id, 'EMP_UPDATE', null, null, null,
    jsonb_build_object('fields', (select coalesce(jsonb_agg(k), '[]') from jsonb_object_keys(v_after) k where v_after->k is distinct from v_before->k)),
    v_me, 'admin');
  if v_role is distinct from e.role then
    perform sbc.log_event(v_id, 'USER_ROLE', null, null, null, jsonb_build_object('from', e.role, 'to', v_role), v_me, 'admin');
  end if;
  return sbc.ok(jsonb_build_object('emp_id', v_id, 'created', false));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── ใช้งาน / พ้นสภาพ ─────────────────────────────────────────────────────────────
create or replace function api.adm_emp_status(p_token text, p_emp_id text, p_active boolean)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_me text; e sbc.employees%rowtype; v_st text := case when p_active then 'active' else 'inactive' end;
begin
  v_me := sbc.admin_emp(p_token, 'users.manage');
  select * into e from sbc.employees where emp_id = p_emp_id for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if e.emp_id = v_me then return sbc.err('E_SELF'); end if;
  if e.role = 'dev' and not sbc.is_dev(v_me) then return sbc.err('E_DEV_ONLY'); end if;
  if e.status = v_st then return sbc.ok(jsonb_build_object('status', v_st)); end if;
  update sbc.employees set status = v_st, app_pending = true, updated_at = now() where emp_id = e.emp_id;
  if not p_active then
    update sbc.sessions set revoked_at = now() where emp_id = e.emp_id and revoked_at is null;
  end if;
  perform sbc.log_event(e.emp_id, 'EMP_STATUS', null, null, null, jsonb_build_object('from', e.status, 'to', v_st), v_me, 'admin');
  return sbc.ok(jsonb_build_object('status', v_st));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── แผนก / ตำแหน่ง: เพิ่ม (p_id ว่าง) / แก้ชื่อ / เปิด-ปิด ─────────────────────────────────
create or replace function api.adm_master_save(p_token text, p_kind text, p_id int, p_name_th text, p_name_en text default null,
  p_active boolean default true)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_me text; v_th text := nullif(btrim(coalesce(p_name_th, '')), ''); v_en text := nullif(btrim(coalesce(p_name_en, '')), '');
        v_code text; v_base text; v_id int; n int := 1;
begin
  v_me := sbc.admin_emp(p_token, 'users.manage');
  if p_kind not in ('dept', 'pos') or v_th is null or length(v_th) > 80 or length(coalesce(v_en, '')) > 80 then return sbc.err('E_INVALID'); end if;
  if p_kind = 'dept' then
    if exists (select 1 from sbc.departments where lower(name_th) = lower(v_th) and id is distinct from p_id) then return sbc.err('E_MASTER_EXISTS'); end if;
  else
    if exists (select 1 from sbc.positions where lower(name_th) = lower(v_th) and id is distinct from p_id) then return sbc.err('E_MASTER_EXISTS'); end if;
  end if;

  if p_id is null then
    v_base := upper(left(regexp_replace(coalesce(v_en, ''), '[^A-Za-z0-9]', '', 'g'), 10));
    if v_base = '' then v_base := case p_kind when 'dept' then 'D' else 'P' end
                                  || lpad(((select count(*) from sbc.departments where p_kind = 'dept')
                                           + (select count(*) from sbc.positions where p_kind = 'pos') + 1)::text, 3, '0'); end if;
    v_code := v_base;
    while (p_kind = 'dept' and exists (select 1 from sbc.departments where code = v_code))
       or (p_kind = 'pos' and exists (select 1 from sbc.positions where code = v_code)) loop
      n := n + 1; v_code := v_base || '-' || n;
    end loop;
    if p_kind = 'dept' then
      insert into sbc.departments(code, name_th, name_en, sort, active, app_pending)
      values (v_code, v_th, v_en, coalesce((select max(sort) + 1 from sbc.departments), 1), true, true) returning id into v_id;
    else
      insert into sbc.positions(code, name_th, name_en, sort, active, app_pending)
      values (v_code, v_th, v_en, coalesce((select max(sort) + 1 from sbc.positions), 1), true, true) returning id into v_id;
    end if;
  else
    if p_kind = 'dept' then
      update sbc.departments set name_th = v_th, name_en = v_en, active = coalesce(p_active, true), app_pending = true, updated_at = now()
       where id = p_id returning id, code into v_id, v_code;
    else
      update sbc.positions set name_th = v_th, name_en = v_en, active = coalesce(p_active, true), app_pending = true, updated_at = now()
       where id = p_id returning id, code into v_id, v_code;
    end if;
    if v_id is null then return sbc.err('E_NOT_FOUND'); end if;
  end if;
  perform sbc.log_event(null, 'MASTER_SAVE', p_kind, v_code, null,
    jsonb_build_object('name_th', v_th, 'active', coalesce(p_active, true), 'new', p_id is null), v_me, 'admin');
  return sbc.ok(jsonb_build_object('id', v_id, 'code', v_code, 'list', sbc.master_list(p_kind)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── ออกรหัสชั่วคราว: ได้ทุกบัญชี ยกเว้น dev (เดิมได้แค่คนที่ตำแหน่งต่ำกว่า) ───────────────────────
create or replace function api.adm_user_issue_temp(p_token text, p_emp_id text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; e sbc.employees%rowtype; v_pw text; v_hours int := coalesce((sbc.setting('auth.temp_hours'))::text::int, 72);
begin
  v_emp := sbc.admin_emp(p_token, 'users.manage'::text);
  select * into e from sbc.employees where emp_id = p_emp_id and status = 'active';
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if e.role = 'dev' and not sbc.is_dev(v_emp) then return sbc.err('E_DEV_ONLY'); end if;
  v_pw := sbc.issue_temp(e.emp_id, v_hours, 'PASSWORD_TEMP_ISSUE', v_emp, 'admin');
  update sbc.credentials set must_change = true where emp_id = e.emp_id;
  update sbc.sessions set revoked_at = now() where emp_id = e.emp_id and revoked_at is null;
  return sbc.ok(jsonb_build_object('emp_id', e.emp_id, 'email', e.email, 'temp_password', v_pw, 'hours', v_hours));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── เปลี่ยน role: แอดมินตั้ง user/manager/exec/hr/admin · admin_it, dev = dev เท่านั้น ─────────────
-- ('users.manage'::text เขียนแบบนี้กัน perm_patches เก่าแปลงกลับเป็น dev-only)
create or replace function api.adm_user_set_role(p_token text, p_emp_id text, p_role text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_old text; v_err text;
begin
  v_emp := sbc.admin_emp(p_token, 'users.manage'::text);
  select role into v_old from sbc.employees where emp_id = p_emp_id for update;
  if v_old is null then return sbc.err('E_NOT_FOUND'); end if;
  v_err := sbc.role_change_error(v_emp, p_emp_id, v_old, p_role);
  if v_err is not null then return sbc.err(v_err); end if;
  if p_role is distinct from v_old then
    update sbc.employees set role = p_role, updated_at = now() where emp_id = p_emp_id;
    perform sbc.log_event(p_emp_id, 'USER_ROLE', null, null, null, jsonb_build_object('from', v_old, 'to', p_role), v_emp, 'admin');
  end if;
  return sbc.ok(jsonb_build_object('role', p_role));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── Sheet → ฐาน: ข้ามแถวที่แอปแก้ล่าสุดและยังไม่ได้เขียนลง Sheet (แอปชนะ) ─────────────────
create or replace function api.sys_sync_master(p_tab text, p_rows jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_run bigint; r jsonb; v_res jsonb := '[]'::jsonb; v_ok int := 0; v_err int := 0; v_skip int := 0; v_app int := 0;
  v_code text; v_note text; v_dept smallint; v_pos smallint; v_emp text; v_before jsonb; v_status text; v_date date; v_birth date;
begin
  if p_tab not in ('EMPLOYEES','DEPARTMENTS','POSITIONS','EVENT_TYPES') or jsonb_typeof(p_rows) <> 'array' then
    return sbc.err('E_INVALID');
  end if;
  insert into sbc.sync_runs(direction, tab, rows_in) values ('sheet_to_db', p_tab, jsonb_array_length(p_rows)) returning id into v_run;

  for r in select * from jsonb_array_elements(p_rows) loop
    v_code := null; v_note := null;
    begin
      if p_tab = 'DEPARTMENTS' then
        if sbc.clean(r,'code') is null or sbc.clean(r,'name_th') is null then v_code := 'E_INVALID'; v_note := 'ต้องมี code และ name_th';
        elsif exists (select 1 from sbc.departments where code = sbc.clean(r,'code') and app_pending) then
          v_code := 'APP_NEWER';
        else
          insert into sbc.departments(code, name_th, name_en, sort, active)
          values (sbc.clean(r,'code'), sbc.clean(r,'name_th'), sbc.clean(r,'name_en'), coalesce(sbc.clean(r,'sort')::smallint, 0),
                  coalesce(upper(sbc.clean(r,'active')) not in ('FALSE','N','NO','0','ปิด'), true))
          on conflict (code) do update set name_th = excluded.name_th, name_en = excluded.name_en, sort = excluded.sort,
                                           active = excluded.active, updated_at = now();
        end if;
      elsif p_tab = 'POSITIONS' then
        if sbc.clean(r,'code') is null or sbc.clean(r,'name_th') is null then v_code := 'E_INVALID'; v_note := 'ต้องมี code และ name_th';
        elsif exists (select 1 from sbc.positions where code = sbc.clean(r,'code') and app_pending) then
          v_code := 'APP_NEWER';
        else
          insert into sbc.positions(code, name_th, name_en, sort, active)
          values (sbc.clean(r,'code'), sbc.clean(r,'name_th'), sbc.clean(r,'name_en'), coalesce(sbc.clean(r,'sort')::smallint, 0),
                  coalesce(upper(sbc.clean(r,'active')) not in ('FALSE','N','NO','0','ปิด'), true))
          on conflict (code) do update set name_th = excluded.name_th, name_en = excluded.name_en, sort = excluded.sort,
                                           active = excluded.active, updated_at = now();
        end if;
      elsif p_tab = 'EVENT_TYPES' then
        if sbc.clean(r,'code') is null or sbc.clean(r,'label_th') is null or sbc.clean(r,'label_en') is null then
          v_code := 'E_INVALID'; v_note := 'ต้องมี code, label_th, label_en';
        else
          update sbc.event_types set label_th = sbc.clean(r,'label_th'), label_en = sbc.clean(r,'label_en'),
                 to_sheet = coalesce(upper(sbc.clean(r,'to_sheet')) not in ('FALSE','N','NO','0'), true), updated_at = now()
           where code = sbc.clean(r,'code');
          if not found then v_code := 'E_NOT_FOUND'; v_note := 'ไม่มี code นี้ในระบบ'; end if;
        end if;
      else -- EMPLOYEES
        v_emp := sbc.clean(r,'emp_id');
        v_status := lower(coalesce(sbc.clean(r,'status'), 'active'));
        if v_emp is null or v_emp !~ '^[A-Za-z0-9._-]{1,30}$' then v_code := 'E_INVALID'; v_note := 'รหัสพนักงานว่างหรือมีอักขระไม่อนุญาต';
        elsif exists (select 1 from sbc.employees where lower(emp_id) = lower(v_emp) and app_pending) then
          v_code := 'APP_NEWER';
        elsif v_status not in ('active','inactive') then v_code := 'E_INVALID'; v_note := 'status ต้องเป็น active หรือ inactive';
        elsif sbc.clean(r,'first_th') is null and sbc.clean(r,'first_en') is null then v_code := 'E_INVALID'; v_note := 'ต้องมีชื่อไทยหรืออังกฤษ';
        elsif sbc.clean(r,'email') is not null and sbc.clean(r,'email') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then v_code := 'E_INVALID'; v_note := 'อีเมลไม่ถูกต้อง';
        else
          v_dept := null; v_pos := null;
          if sbc.clean(r,'dept_code') is not null then
            select id into v_dept from sbc.departments where code = sbc.clean(r,'dept_code');
            if v_dept is null then v_code := 'E_NOT_FOUND'; v_note := 'ไม่พบแผนก ' || sbc.clean(r,'dept_code'); end if;
          end if;
          if v_code is null and sbc.clean(r,'position_code') is not null then
            select id into v_pos from sbc.positions where code = sbc.clean(r,'position_code');
            if v_pos is null then v_code := 'E_NOT_FOUND'; v_note := 'ไม่พบตำแหน่ง ' || sbc.clean(r,'position_code'); end if;
          end if;
          if v_code is null then
            v_date := sbc.parse_date(sbc.clean(r,'start_date'));
            v_birth := sbc.parse_date(sbc.clean(r,'birth_date'));
            if v_birth is not null and (v_birth > current_date or v_birth < date '1920-01-01') then
              raise exception 'E_INVALID_DATE' using errcode = 'P0001';
            end if;
            select emp_id into v_emp from sbc.employees where lower(emp_id) = lower(sbc.clean(r,'emp_id'));
            v_emp := coalesce(v_emp, sbc.clean(r,'emp_id'));
            select to_jsonb(e) - 'sheet_hash' - 'updated_at' into v_before from sbc.employees e where emp_id = v_emp;
            if v_before is not null and sbc.clean(r,'hash') is not null and (select sheet_hash from sbc.employees where emp_id = v_emp) is not distinct from sbc.clean(r,'hash') then
              v_skip := v_skip + 1; v_code := 'SKIP';
            else
              -- role ไม่มาจาก Sheet (ตั้งในแอปเท่านั้น)
              insert into sbc.employees(emp_id, first_th, last_th, nick_th, first_en, last_en, nick_en, dept_id, position_id,
                                        email, phone, start_date, birth_date, status, sheet_hash)
              values (v_emp, sbc.clean(r,'first_th'), sbc.clean(r,'last_th'), sbc.clean(r,'nick_th'), sbc.clean(r,'first_en'),
                      sbc.clean(r,'last_en'), sbc.clean(r,'nick_en'), v_dept, v_pos, lower(sbc.clean(r,'email')),
                      sbc.clean(r,'phone'), v_date, v_birth, v_status, sbc.clean(r,'hash'))
              on conflict (emp_id) do update set first_th = excluded.first_th, last_th = excluded.last_th, nick_th = excluded.nick_th,
                      first_en = excluded.first_en, last_en = excluded.last_en, nick_en = excluded.nick_en, dept_id = excluded.dept_id,
                      position_id = excluded.position_id, email = excluded.email, phone = excluded.phone,
                      start_date = excluded.start_date, birth_date = excluded.birth_date, status = excluded.status, sheet_hash = excluded.sheet_hash, updated_at = now();
              insert into sbc.point_balances(emp_id) values (v_emp) on conflict do nothing;
              if v_status = 'inactive' then
                update sbc.sessions set revoked_at = now() where emp_id = v_emp and revoked_at is null;
              end if;
              perform sbc.log_event(v_emp, 'SYNC_EMPLOYEE', 'sheet_row', sbc.clean(r,'row'), null,
                        jsonb_build_object('new', v_before is null, 'status', v_status), null, 'sheet');
            end if;
          end if;
        end if;
      end if;
    exception when others then
      v_code := 'E_INVALID';
      v_note := case when sqlerrm = 'E_INVALID_DATE' then 'วันที่ผิดรูปแบบ ใช้ ปปปป-ดด-วว หรือ วว/ดด/ปปปป' else left(sqlerrm, 200) end;
    end;

    if v_code = 'APP_NEWER' then
      v_app := v_app + 1; v_note := 'แอปแก้ล่าสุด — ใช้ค่าจากแอปแทนแถวนี้';
    elsif v_code is null then v_ok := v_ok + 1;
    elsif v_code <> 'SKIP' then v_err := v_err + 1; end if;
    v_res := v_res || jsonb_build_object('row', r->'row', 'ok', v_code is null or v_code in ('SKIP', 'APP_NEWER'),
                                         'code', coalesce(v_code, 'OK'), 'note', v_note);
  end loop;

  update sbc.sync_runs set finished_at = now(), rows_ok = v_ok, rows_err = v_err,
         note = nullif(concat_ws(' · ', case when v_skip > 0 then 'ไม่เปลี่ยน ' || v_skip || ' แถว' end,
                                        case when v_app > 0 then 'แอปแก้ล่าสุด ' || v_app || ' แถว' end), '')
   where id = v_run;
  if p_tab <> 'EMPLOYEES' and v_ok > 0 then
    perform sbc.log_event(null, 'SYNC_MASTER', 'sheet_tab', p_tab, null, jsonb_build_object('ok', v_ok, 'err', v_err), null, 'sheet');
  end if;
  return sbc.ok(jsonb_build_object('run_id', v_run, 'ok', v_ok, 'err', v_err, 'skip', v_skip, 'app', v_app, 'rows', v_res));
end $$;

-- ── ฐาน → Sheet: แถวที่แอปแก้ (ใช้รูปแบบเดียวกับ sys_master_export) ───────────────────────
create or replace function api.sys_master_pending(p_tab text)
returns jsonb language sql stable security definer set search_path = pg_catalog, sbc as $$
  select sbc.ok(jsonb_build_object('rows', coalesce(case p_tab
    when 'DEPARTMENTS' then (select jsonb_agg(jsonb_build_object('code', code, 'name_th', name_th, 'name_en', name_en,
                              'sort', sort, 'active', active, '_key', code, '_ver', updated_at::text) order by sort, code)
                              from sbc.departments where app_pending)
    when 'POSITIONS'   then (select jsonb_agg(jsonb_build_object('code', code, 'name_th', name_th, 'name_en', name_en,
                              'sort', sort, 'active', active, '_key', code, '_ver', updated_at::text) order by sort, code)
                              from sbc.positions where app_pending)
    when 'EMPLOYEES'   then (select jsonb_agg(jsonb_build_object('emp_id', e.emp_id, 'first_th', e.first_th, 'last_th', e.last_th,
                              'nick_th', e.nick_th, 'first_en', e.first_en, 'last_en', e.last_en, 'nick_en', e.nick_en,
                              'dept_code', d.code, 'position_code', p.code, 'email', e.email, 'phone', e.phone,
                              'start_date', e.start_date, 'status', e.status, 'birth_date', e.birth_date,
                              '_key', e.emp_id, '_ver', e.updated_at::text) order by e.emp_id)
                              from sbc.employees e left join sbc.departments d on d.id = e.dept_id left join sbc.positions p on p.id = e.position_id
                             where e.app_pending and e.status in ('active', 'inactive'))
  end, '[]'::jsonb)))
$$;

-- Sheet เขียนแล้ว → ปลด app_pending (เฉพาะแถวที่ยังเป็นเวอร์ชันเดิม กันแอปแก้ซ้อนระหว่างทาง)
create or replace function api.sys_master_ack(p_tab text, p_items jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare x jsonb; n int := 0; c int;
begin
  if p_tab not in ('EMPLOYEES','DEPARTMENTS','POSITIONS') or jsonb_typeof(p_items) <> 'array' then return sbc.err('E_INVALID'); end if;
  for x in select * from jsonb_array_elements(p_items) loop
    if p_tab = 'EMPLOYEES' then
      update sbc.employees set app_pending = false, sheet_hash = coalesce(x->>'hash', sheet_hash)
       where emp_id = x->>'key' and app_pending and updated_at::text = x->>'ver';
    elsif p_tab = 'DEPARTMENTS' then
      update sbc.departments set app_pending = false where code = x->>'key' and app_pending and updated_at::text = x->>'ver';
    else
      update sbc.positions set app_pending = false where code = x->>'key' and app_pending and updated_at::text = x->>'ver';
    end if;
    get diagnostics c = row_count; n := n + c;
  end loop;
  if n > 0 then
    insert into sbc.sync_runs(direction, tab, rows_in, rows_ok, rows_err, finished_at, note)
    values ('db_to_sheet', p_tab, jsonb_array_length(p_items), n, 0, now(), 'ค่าที่แอปแก้ → Sheet');
  end if;
  return sbc.ok(jsonb_build_object('acked', n));
end $$;

insert into sbc.migrations(name) values ('035_admin_employees') on conflict do nothing;
