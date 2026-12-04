-- =============================================================================
-- 006_api_sys.sql — ฟังก์ชันระบบ (เรียกได้เฉพาะ secret key: Apps Script / PUSH)
--   sys_session        Apps Script ตรวจ token ก่อนรับไฟล์อัปโหลด
--   sys_file_register  ลงทะเบียนไฟล์ Drive (+ ตั้งรูปโปรไฟล์)
--   sys_sync_master    Sheet → ฐาน (EMPLOYEES / DEPARTMENTS / POSITIONS / EVENT_TYPES)
--   sys_master_export  ฐาน → Sheet ครั้งแรก (เติมแท็บที่ว่าง)
--   sys_logs_since     ฐาน → Sheet LOG_YYYY_MM (ต่อจาก id ล่าสุด)
--   sys_points_summary ฐาน → Sheet POINTS_SUMMARY
--   sys_change_log_put PUSH ส่ง CHANGELOG เข้าฐาน
--   sys_setting_put    PUSH เขียนค่าระบบ (เวอร์ชัน, ลายนิ้วมือ ID)
--   sys_health         ตรวจสุขภาพ
-- =============================================================================

create or replace function api.sys_session(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('emp_id', v_emp,
    'role', (select role from sbc.employees where emp_id = v_emp),
    'perms', (select coalesce(jsonb_agg(perm), '[]') from sbc.role_perms rp join sbc.employees e on e.role = rp.role where e.emp_id = v_emp)));
end $$;

create or replace function api.sys_file_register(p_file_id text, p_kind text, p_owner text, p_ref_type text default null,
  p_ref_id text default null, p_name text default null, p_mime text default null, p_bytes bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_old text;
begin
  if coalesce(p_file_id,'') !~ '^[A-Za-z0-9_-]{20,80}$' then return sbc.err('E_INVALID'); end if;
  insert into sbc.files(file_id, kind, owner_emp_id, ref_type, ref_id, name, mime, bytes)
  values (p_file_id, p_kind, p_owner, p_ref_type, p_ref_id, left(p_name, 200), p_mime, p_bytes)
  on conflict (file_id) do nothing;
  if p_kind = 'profile' and p_owner is not null then
    select avatar_file into v_old from sbc.employees where emp_id = p_owner;
    update sbc.employees set avatar_file = p_file_id, updated_at = now() where emp_id = p_owner;
    perform sbc.log_event(p_owner, 'PROFILE_AVATAR', 'file', p_file_id, null, jsonb_build_object('old', v_old));
    return sbc.ok(jsonb_build_object('file_id', p_file_id, 'url', sbc.file_url(p_file_id, 256), 'old_file_id', v_old));
  end if;
  -- รูปปกโปรไฟล์ที่อัปโหลดเอง (เก็บใน extra.cover = 'file:<id>')
  if p_kind = 'cover' and p_owner is not null then
    select case when extra->>'cover' like 'file:%' then substr(extra->>'cover', 6) end into v_old from sbc.employees where emp_id = p_owner;
    update sbc.employees set extra = jsonb_set(coalesce(extra, '{}'::jsonb), '{cover}', to_jsonb('file:' || p_file_id)), updated_at = now() where emp_id = p_owner;
    perform sbc.log_event(p_owner, 'PROFILE_COVER', 'file', p_file_id, null, jsonb_build_object('old', v_old));
    return sbc.ok(jsonb_build_object('file_id', p_file_id, 'url', sbc.file_url(p_file_id, 1600), 'old_file_id', v_old));
  end if;
  return sbc.ok(jsonb_build_object('file_id', p_file_id, 'url', sbc.file_url(p_file_id, 800)));
end $$;

-- แปลงค่าจาก Sheet ให้ปลอดภัย
create or replace function sbc.clean(p jsonb, k text)
returns text language sql immutable as $$ select nullif(btrim(p->>k), '') $$;

-- วันเกิด (ข้อมูลส่วนตัว: แอปแสดงแค่วัน/เดือน ไม่แสดงปี และเจ้าตัวปิดการแสดงได้)
alter table sbc.employees add column if not exists birth_date date;

-- วันที่จาก Sheet: ปปปป-ดด-วว หรือ วว/ดด/ปปปป · ปี พ.ศ. (>2400) แปลงเป็น ค.ศ. ให้เอง · ผิดรูปแบบ = error
create or replace function sbc.parse_date(p text)
returns date language plpgsql immutable as $$
declare v date; y int;
begin
  p := nullif(btrim(coalesce(p, '')), '');
  if p is null then return null; end if;
  if p ~ '^\d{4}-\d{1,2}-\d{1,2}$' then v := to_date(p, 'YYYY-MM-DD');
  elsif p ~ '^\d{1,2}/\d{1,2}/\d{4}$' then v := to_date(p, 'DD/MM/YYYY');
  else raise exception 'E_INVALID_DATE' using errcode = 'P0001';
  end if;
  y := extract(year from v)::int;
  if y > 2400 then v := (v - make_interval(years => 543))::date; end if;
  return v;
end $$;

-- Sheet → ฐาน · p_rows = [{row: 3, hash: '...', ...คอลัมน์}] · คืนผลทีละแถว
create or replace function api.sys_sync_master(p_tab text, p_rows jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_run bigint; r jsonb; v_res jsonb := '[]'::jsonb; v_ok int := 0; v_err int := 0; v_skip int := 0;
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
        else
          insert into sbc.departments(code, name_th, name_en, sort, active)
          values (sbc.clean(r,'code'), sbc.clean(r,'name_th'), sbc.clean(r,'name_en'), coalesce(sbc.clean(r,'sort')::smallint, 0),
                  coalesce(upper(sbc.clean(r,'active')) not in ('FALSE','N','NO','0','ปิด'), true))
          on conflict (code) do update set name_th = excluded.name_th, name_en = excluded.name_en, sort = excluded.sort,
                                           active = excluded.active, updated_at = now();
        end if;
      elsif p_tab = 'POSITIONS' then
        if sbc.clean(r,'code') is null or sbc.clean(r,'name_th') is null then v_code := 'E_INVALID'; v_note := 'ต้องมี code และ name_th';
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
          -- แก้ได้เฉพาะชื่อ/การส่งลง Sheet ของ code ที่มีอยู่ (code ใหม่ต้องมาจากโค้ด)
          update sbc.event_types set label_th = sbc.clean(r,'label_th'), label_en = sbc.clean(r,'label_en'),
                 to_sheet = coalesce(upper(sbc.clean(r,'to_sheet')) not in ('FALSE','N','NO','0'), true), updated_at = now()
           where code = sbc.clean(r,'code');
          if not found then v_code := 'E_NOT_FOUND'; v_note := 'ไม่มี code นี้ในระบบ'; end if;
        end if;
      else -- EMPLOYEES
        v_emp := sbc.clean(r,'emp_id');
        v_status := lower(coalesce(sbc.clean(r,'status'), 'active'));
        if v_emp is null or v_emp !~ '^[A-Za-z0-9._-]{1,30}$' then v_code := 'E_INVALID'; v_note := 'รหัสพนักงานว่างหรือมีอักขระไม่อนุญาต';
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
            -- ถ้ามีคนเดิมที่ตัวพิมพ์ต่างกัน ใช้รหัสเดิม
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

    if v_code is null then v_ok := v_ok + 1; elsif v_code <> 'SKIP' then v_err := v_err + 1; end if;
    v_res := v_res || jsonb_build_object('row', r->'row', 'ok', v_code is null or v_code = 'SKIP',
                                         'code', coalesce(v_code, 'OK'), 'note', v_note);
  end loop;

  update sbc.sync_runs set finished_at = now(), rows_ok = v_ok, rows_err = v_err,
         note = case when v_skip > 0 then 'ไม่เปลี่ยน ' || v_skip || ' แถว' end
   where id = v_run;
  if p_tab <> 'EMPLOYEES' and v_ok > 0 then
    perform sbc.log_event(null, 'SYNC_MASTER', 'sheet_tab', p_tab, null, jsonb_build_object('ok', v_ok, 'err', v_err), null, 'sheet');
  end if;
  return sbc.ok(jsonb_build_object('run_id', v_run, 'ok', v_ok, 'err', v_err, 'skip', v_skip, 'rows', v_res));
end $$;

-- ฐาน → Sheet (ใช้ตอนแท็บยังว่าง)
create or replace function api.sys_master_export(p_tab text)
returns jsonb language sql stable security definer set search_path = pg_catalog, sbc as $$
  select sbc.ok(jsonb_build_object('rows', coalesce(case p_tab
    when 'DEPARTMENTS' then (select jsonb_agg(jsonb_build_object('code', code, 'name_th', name_th, 'name_en', name_en,
                              'sort', sort, 'active', active) order by sort, code) from sbc.departments)
    when 'POSITIONS'   then (select jsonb_agg(jsonb_build_object('code', code, 'name_th', name_th, 'name_en', name_en,
                              'sort', sort, 'active', active) order by sort, code) from sbc.positions)
    when 'EVENT_TYPES' then (select jsonb_agg(jsonb_build_object('code', code, 'category', category, 'label_th', label_th,
                              'label_en', label_en, 'to_sheet', to_sheet) order by category, code) from sbc.event_types)
    when 'EMPLOYEES'   then (select jsonb_agg(jsonb_build_object('emp_id', e.emp_id, 'first_th', e.first_th, 'last_th', e.last_th,
                              'nick_th', e.nick_th, 'first_en', e.first_en, 'last_en', e.last_en, 'nick_en', e.nick_en,
                              'dept_code', d.code, 'position_code', p.code, 'email', e.email, 'phone', e.phone,
                              'start_date', e.start_date, 'status', e.status, 'birth_date', e.birth_date) order by e.emp_id)
                              from sbc.employees e left join sbc.departments d on d.id = e.dept_id left join sbc.positions p on p.id = e.position_id)
  end, '[]'::jsonb)))
$$;

create or replace function api.sys_logs_since(p_last_id bigint, p_limit int default 2000)
returns jsonb language sql stable security definer set search_path = pg_catalog, sbc as $$
  select sbc.ok(jsonb_build_object('rows', coalesce((select jsonb_agg(x order by (x->>'id')::bigint) from (
    select jsonb_build_object(
      'id', l.id,
      'at', to_char(l.at at time zone 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI:SS'),
      'month', to_char(l.at at time zone 'Asia/Bangkok', 'YYYY_MM'),
      'emp_id', l.emp_id, 'name', coalesce(sbc.display_name(e), ''), 'dept', coalesce(d.name_th, ''),
      'code', l.event_code, 'label_th', t.label_th, 'label_en', t.label_en,
      'detail_th', coalesce(l.detail->>'note', l.detail->>'title', ''), 'detail_en', '',
      'points', l.points_delta, 'ref', concat_ws(':', l.ref_type, l.ref_id),
      'actor', coalesce(l.actor_emp_id, ''), 'source', l.source) x
    from sbc.event_log l
    join sbc.event_types t on t.code = l.event_code
    left join sbc.employees e on e.emp_id = l.emp_id
    left join sbc.departments d on d.id = e.dept_id
    where l.id > coalesce(p_last_id, 0) and t.to_sheet
    order by l.id
    limit least(greatest(coalesce(p_limit, 2000), 1), 5000)) t), '[]'::jsonb),
    'max_id', (select coalesce(max(id), 0) from sbc.event_log)))
$$;

create or replace function api.sys_points_summary()
returns jsonb language sql stable security definer set search_path = pg_catalog, sbc as $$
  select sbc.ok(jsonb_build_object('rows', coalesce((select jsonb_agg(jsonb_build_object(
      'emp_id', e.emp_id, 'name', sbc.display_name(e), 'dept', d.name_th, 'status', e.status,
      'balance', coalesce(pb.balance, 0), 'earned_total', coalesce(pb.earned_total, 0),
      'checkins', (select count(*) from sbc.checkins c where c.emp_id = e.emp_id),
      'last_checkin', (select max(day) from sbc.checkins c where c.emp_id = e.emp_id))
    order by coalesce(pb.balance, 0) desc, e.emp_id)
    from sbc.employees e left join sbc.point_balances pb on pb.emp_id = e.emp_id left join sbc.departments d on d.id = e.dept_id), '[]'::jsonb)))
$$;

create or replace function api.sys_change_log_put(p_rows jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_n int;
begin
  insert into sbc.change_log(no, at, kind, area, title, body)
  select (x->>'no')::int, (x->>'at')::timestamptz, x->>'kind', x->>'area', x->>'title', x->>'body'
    from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) x
  on conflict (no) do nothing;
  get diagnostics v_n = row_count;
  return sbc.ok(jsonb_build_object('inserted', v_n, 'max_no', (select max(no) from sbc.change_log)));
end $$;

create or replace function api.sys_setting_put(p_key text, p_value jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
begin
  if p_key !~ '^(sys|app|cfg)\.' then return sbc.err('E_INVALID'); end if;
  insert into sbc.settings(key, value, is_public) values (p_key, p_value, p_key like 'app.%')
  on conflict (key) do update set value = excluded.value, updated_at = now();
  if p_key = 'sys.version' then
    perform sbc.log_event(null, 'DEPLOY', 'version', p_value #>> '{}', null, '{}'::jsonb, null, 'system');
  end if;
  return sbc.ok();
end $$;

create or replace function api.sys_health()
returns jsonb language sql stable security definer set search_path = pg_catalog, sbc as $$
  select sbc.ok(jsonb_build_object(
    'db', 'ok', 'time', now(),
    'version', sbc.setting('sys.version'),
    'ids_fingerprint', sbc.setting('cfg.ids_fingerprint'),
    'migrations', (select jsonb_agg(name order by name) from sbc.migrations),
    'counts', jsonb_build_object(
       'employees', (select count(*) from sbc.employees where status = 'active'),
       'sessions',  (select count(*) from sbc.sessions where revoked_at is null and expires_at > now()),
       'events',    (select count(*) from sbc.event_log),
       'ledger_vs_balance_mismatch', (select count(*) from sbc.point_balances pb
          where pb.balance <> coalesce((select sum(delta) from sbc.points_ledger l where l.emp_id = pb.emp_id), 0)))))
$$;

-- ล้างของเก่าที่ไม่ต้องเก็บนาน (PUSH เรียกทุกครั้ง)
create or replace function api.sys_housekeeping()
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare a int; b int; c int;
begin
  delete from sbc.api_requests   where at < now() - interval '7 days';  get diagnostics a = row_count;
  delete from sbc.sessions       where coalesce(revoked_at, expires_at) < now() - interval '30 days'; get diagnostics b = row_count;
  delete from sbc.login_attempts where at < now() - interval '90 days'; get diagnostics c = row_count;
  return sbc.ok(jsonb_build_object('api_requests', a, 'sessions', b, 'login_attempts', c));
end $$;

insert into sbc.migrations(name) values ('006_api_sys') on conflict do nothing;
