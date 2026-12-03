-- =============================================================================
-- 003_api_auth.sql — เข้าสู่ระบบ / session / รหัสผ่าน
-- ทุกฟังก์ชันคืน {ok:true,data:{...}} หรือ {ok:false,code,th,en}
-- =============================================================================

-- ข้อมูลก่อน login: ค่าที่เปิดสาธารณะ + ข้อความ 2 ภาษา
create or replace function api.app_info()
returns jsonb language sql stable security definer set search_path = pg_catalog, sbc as $$
  select sbc.ok(jsonb_build_object(
    'settings', coalesce((select jsonb_object_agg(key, value) from sbc.settings where is_public), '{}'::jsonb),
    'messages', coalesce((select jsonb_object_agg(code, jsonb_build_object('th', th, 'en', en)) from sbc.messages), '{}'::jsonb),
    'server_time', now()))
$$;

create or replace function sbc.new_session(p_emp text, p_limited boolean, p_ua text)
returns text language plpgsql volatile set search_path = pg_catalog, sbc, extensions as $$
declare v_token text := encode(extensions.gen_random_bytes(32), 'hex');
        v_days int := coalesce((sbc.setting('session.days'))::text::int, 7);
begin
  insert into sbc.sessions(token_hash, emp_id, limited, expires_at, user_agent)
  values (sbc.sha256(v_token), p_emp, p_limited,
          now() + case when p_limited then interval '2 hours' else make_interval(days => v_days) end,
          left(p_ua, 300));
  return v_token;
end $$;

-- เข้าสู่ระบบ
--   รหัสถาวร (pw_hash) → ใช้งานได้เต็ม
--   รหัสชั่วคราว (temp_hash: แอดมินออกให้ / ลืมรหัส) → ต้องตั้งรหัสใหม่ก่อน
--   รหัสกลางเข้าครั้งแรก (settings auth.first_password_hash) → เฉพาะคนที่ยังไม่เคยตั้งรหัสเอง → ต้องตั้งรหัสใหม่ก่อน
-- กันเจาะ: ตอบ error เดียวกันทุกกรณีรหัสผิด/ไม่มีบัญชี · เทียบ bcrypt ทุกครั้ง (เวลาเท่ากัน) · จำกัดครั้ง/คน/IP
--          บอกสถานะพิเศษ (ล็อก/หมดอายุ) เฉพาะเมื่อรหัสถูกแล้วเท่านั้น
create or replace function api.auth_login(p_emp_id text, p_password text, p_user_agent text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_in   text := lower(btrim(coalesce(p_emp_id, '')));
  v_ip   text := sbc.client_ip();
  e      sbc.employees%rowtype;
  c      sbc.credentials%rowtype;
  v_fail_user int; v_fail_ip int;
  v_mode text;           -- 'pw' | 'temp' | 'first'
  v_first_hash text := sbc.setting('auth.first_password_hash') #>> '{}';
  v_first_on boolean := coalesce((sbc.setting('auth.first_password_enabled') #>> '{}')::boolean, true);
  v_limited boolean;
  v_temp_ok boolean;
  v_token text;
begin
  if v_in = '' or coalesce(p_password, '') = '' or char_length(p_password) > 72 or char_length(v_in) > 40 then
    return sbc.err('E_BAD_LOGIN');
  end if;

  select count(*) into v_fail_user from sbc.login_attempts a
   where lower(a.emp_id) = v_in and not a.ok and a.reason <> 'RATE_LIMIT'
     and a.at > greatest(now() - interval '15 minutes',
           coalesce((select max(s.at) from sbc.login_attempts s where lower(s.emp_id) = v_in and s.ok), '-infinity'));
  select count(*) into v_fail_ip from sbc.login_attempts a
   where v_ip is not null and a.ip = v_ip and not a.ok and a.reason <> 'RATE_LIMIT'
     and a.at > now() - interval '15 minutes';
  if v_fail_user >= coalesce((sbc.setting('auth.max_fail_user'))::text::int, 5)
     or v_fail_ip >= coalesce((sbc.setting('auth.max_fail_ip'))::text::int, 20) then
    insert into sbc.login_attempts(emp_id, ok, reason, ip) values (left(btrim(p_emp_id), 40), false, 'RATE_LIMIT', v_ip);
    return sbc.err('E_RATE_LIMIT');
  end if;

  select * into e from sbc.employees where lower(emp_id) = v_in and status = 'active';
  if not found then
    perform sbc.pw_check(p_password, sbc.setting('auth.dummy_hash') #>> '{}');   -- เวลาเท่ากับกรณีมีบัญชี
    insert into sbc.login_attempts(emp_id, ok, reason, ip) values (left(btrim(p_emp_id), 40), false, 'NO_USER', v_ip);
    return sbc.err('E_BAD_LOGIN');
  end if;

  select * into c from sbc.credentials where emp_id = e.emp_id;

  v_temp_ok := sbc.pw_check(p_password, c.temp_hash);
  if sbc.pw_check(p_password, c.pw_hash) then
    v_mode := 'pw';
  elsif v_temp_ok and c.temp_expires_at > now() then
    v_mode := 'temp';
  elsif c.pw_hash is null and v_first_on and sbc.pw_check(p_password, v_first_hash) then
    v_mode := 'first';
  elsif v_temp_ok then
    insert into sbc.login_attempts(emp_id, ok, reason, ip) values (e.emp_id, false, 'TEMP_EXPIRED', v_ip);
    return sbc.err('E_TEMP_EXPIRED');
  else
    insert into sbc.login_attempts(emp_id, ok, reason, ip) values (e.emp_id, false, 'BAD_PASSWORD', v_ip);
    return sbc.err('E_BAD_LOGIN');
  end if;

  if c.locked_at is not null then
    insert into sbc.login_attempts(emp_id, ok, reason, ip) values (e.emp_id, false, 'LOCKED', v_ip);
    return sbc.err('E_LOCKED');
  end if;

  -- hash เก่า cost ต่ำ → เข้ารหัสใหม่
  if v_mode = 'pw' and c.pw_hash !~ '^\$2[abxy]\$1[0-9]\$' then
    update sbc.credentials set pw_hash = sbc.pw_hash(p_password), updated_at = now() where emp_id = e.emp_id;
  end if;
  if v_mode = 'first' then
    insert into sbc.credentials(emp_id, must_change) values (e.emp_id, true) on conflict (emp_id) do nothing;
  end if;

  v_limited := v_mode in ('temp', 'first') or coalesce(c.must_change, true) or c.pw_hash is null;
  v_token := sbc.new_session(e.emp_id, v_limited, p_user_agent);
  insert into sbc.login_attempts(emp_id, ok, reason, ip) values (e.emp_id, true, v_mode, v_ip);
  perform sbc.log_event(e.emp_id, 'LOGIN', null, null, null, jsonb_build_object('mode', v_mode, 'ip', v_ip));

  return sbc.ok(jsonb_build_object('token', v_token, 'must_change', v_limited, 'first', v_mode = 'first', 'user', sbc.employee_card(e)));
end $$;

create or replace function api.auth_logout(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  update sbc.sessions set revoked_at = now()
   where token_hash = sbc.sha256(coalesce(p_token,'')) and revoked_at is null
  returning emp_id into v_emp;
  if v_emp is not null then perform sbc.log_event(v_emp, 'LOGOUT'); end if;
  return sbc.ok();
end $$;

-- ข้อมูลตัวเอง + สิทธิ์ (ใช้ตอนเปิดแอปทุกครั้ง)
create or replace function api.auth_me(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; e sbc.employees%rowtype; v_limited boolean;
begin
  v_emp := sbc.session_emp(p_token, true);
  if v_emp is null then return sbc.err('E_SESSION'); end if;
  select * into e from sbc.employees where emp_id = v_emp;
  select limited into v_limited from sbc.sessions where token_hash = sbc.sha256(p_token);
  return sbc.ok(jsonb_build_object(
    'user', sbc.employee_card(e),
    'must_change', v_limited,
    'perms', coalesce((select jsonb_agg(perm order by perm) from sbc.role_perms where role = e.role), '[]'::jsonb),
    'balance', coalesce((select balance from sbc.point_balances where emp_id = v_emp), 0)));
end $$;

create or replace function api.auth_change_password(p_token text, p_old text, p_new text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; s sbc.sessions%rowtype; c sbc.credentials%rowtype;
begin
  v_emp := sbc.session_emp(p_token, true);
  if v_emp is null then return sbc.err('E_SESSION'); end if;
  select * into s from sbc.sessions where token_hash = sbc.sha256(p_token);
  select * into c from sbc.credentials where emp_id = v_emp for update;

  -- session ปกติต้องยืนยันรหัสเดิม / session จำกัด (เพิ่งใช้รหัสชั่วคราว) ไม่ต้อง
  if not s.limited and not sbc.pw_check(p_old, c.pw_hash) then return sbc.err('E_PW_OLD'); end if;
  if not sbc.pw_valid(p_new) then return sbc.err('E_PW_RULE'); end if;
  if lower(p_new) = lower(v_emp) or sbc.pw_check(p_new, c.pw_hash)
     or sbc.pw_check(p_new, sbc.setting('auth.first_password_hash') #>> '{}') then return sbc.err('E_PW_SAME'); end if;

  insert into sbc.credentials(emp_id) values (v_emp) on conflict do nothing;
  update sbc.credentials
     set pw_hash = sbc.pw_hash(p_new), temp_hash = null, temp_expires_at = null,
         must_change = false, changed_at = now(), updated_at = now()
   where emp_id = v_emp;
  -- ตัด session อื่นทั้งหมด แล้วปลดล็อก session นี้
  update sbc.sessions set revoked_at = now()
   where emp_id = v_emp and revoked_at is null and token_hash <> s.token_hash;
  update sbc.sessions set limited = false,
         expires_at = now() + make_interval(days => coalesce((sbc.setting('session.days'))::text::int, 7))
   where token_hash = s.token_hash;
  perform sbc.log_event(v_emp, 'PASSWORD_CHANGE');
  return sbc.ok(jsonb_build_object('must_change', false));
end $$;

-- ออกรหัสชั่วคราว (ใช้ร่วม: แอดมินออกให้ / ลืมรหัสทางอีเมล)
create or replace function sbc.issue_temp(p_emp text, p_hours int, p_code text, p_actor text, p_source text)
returns text language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare v_pw text;
begin
  v_pw := case when p_code = 'PASSWORD_RESET_REQ'
               then sbc.random_text('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 8)
               else 'Sb' || sbc.random_text('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', 8) end;
  insert into sbc.credentials(emp_id, temp_hash, temp_expires_at, must_change)
  values (p_emp, sbc.pw_hash(v_pw), now() + make_interval(hours => p_hours), true)
  on conflict (emp_id) do update
     set temp_hash = excluded.temp_hash, temp_expires_at = excluded.temp_expires_at, updated_at = now();
  perform sbc.log_event(p_emp, p_code, null, null, null, jsonb_build_object('hours', p_hours), p_actor, p_source);
  return v_pw;
end $$;

-- เรียกจาก Apps Script เท่านั้น (secret key) — คืนรหัส + อีเมล ให้ Apps Script ส่งเมล
create or replace function api.sys_reset_issue(p_emp_id text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare e sbc.employees%rowtype; v_cnt int; v_pw text;
begin
  select * into e from sbc.employees where lower(emp_id) = lower(btrim(coalesce(p_emp_id,''))) and status = 'active';
  -- ไม่บอกว่าไม่มีบัญชี (กันเดารหัสพนักงาน) — Apps Script ตอบผู้ใช้แบบกลางๆ
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if coalesce(e.email, '') !~ '@' then return sbc.err('E_NO_EMAIL'); end if;
  select count(*) into v_cnt from sbc.event_log
   where emp_id = e.emp_id and event_code = 'PASSWORD_RESET_REQ' and at > now() - interval '1 day';
  if v_cnt >= coalesce((sbc.setting('auth.reset_per_day'))::text::int, 3) then return sbc.err('E_RESET_LIMIT'); end if;
  v_pw := sbc.issue_temp(e.emp_id, coalesce((sbc.setting('auth.reset_hours'))::text::int, 1), 'PASSWORD_RESET_REQ', null, 'system');
  return sbc.ok(jsonb_build_object('emp_id', e.emp_id, 'email', e.email, 'name', sbc.display_name(e),
                                   'code', v_pw, 'hours', coalesce((sbc.setting('auth.reset_hours'))::text::int, 1)));
end $$;

-- ตั้ง/เปลี่ยนรหัสกลางเข้าครั้งแรก (เก็บแค่ hash) — PUSH (FIRST_LOGIN_PASSWORD ใน .env.secret) หรือ dev ในหน้าแอดมิน
create or replace function sbc.set_first_password(p_plain text, p_actor text)
returns jsonb language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare v_old text := sbc.setting('auth.first_password_hash') #>> '{}';
begin
  if coalesce(p_plain, '') = '' or char_length(p_plain) not between 6 and 32 or p_plain !~ '^[A-Za-z0-9]+$' then return sbc.err('E_PW_RULE'); end if;
  if v_old is not null and sbc.pw_check(p_plain, v_old) then return sbc.ok(jsonb_build_object('changed', false)); end if;
  insert into sbc.settings(key, value, description) values ('auth.first_password_hash', to_jsonb(sbc.pw_hash(p_plain)), 'hash รหัสกลางเข้าครั้งแรก (ไม่เก็บรหัสจริง)')
  on conflict (key) do update set value = excluded.value, updated_at = now();
  perform sbc.log_event(null, 'SETTING_CHANGE', 'setting', 'auth.first_password_hash', null, '{}'::jsonb, p_actor, case when p_actor is null then 'system' else 'admin' end);
  return sbc.ok(jsonb_build_object('changed', true));
end $$;

create or replace function api.sys_first_password_set(p_plain text)
returns jsonb language sql volatile security definer set search_path = pg_catalog, sbc as $$
  select sbc.set_first_password(p_plain, null)
$$;

insert into sbc.migrations(name) values ('003_api_auth') on conflict do nothing;
