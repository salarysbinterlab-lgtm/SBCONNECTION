-- =====================================================================
-- 105_auth_pw_fix.sql — แก้บั๊กตั้งรหัสผ่านใหม่ (E_SESSION) + ปรับกฎรหัสผ่านให้ตรงกับหน้าเว็บ
--   1. อัปเดต sbc.pw_valid(p): บังคับยาว 6–32 ตัว มีทั้งภาษาอังกฤษ (A–Z/a–z) และตัวเลข (0–9)
--      ใช้เฉพาะ A–Z a–z 0–9 และไม่ใช่รหัสเดาง่าย (ส่วนตัวพิมพ์ใหญ่/เล็ก/≥8 ตัว เป็นคำแนะนำเฉยๆ)
--   2. อัปเดตข้อความ E_PW_RULE ให้ชัดเจน 2 ภาษา
--   3. ขยายอายุ limited session (เข้าด้วยรหัสชั่วคราว/รหัสครั้งแรกเพื่อตั้งรหัสใหม่) จาก 2 ชม. → 24 ชม.
--   4. อัปเดต api.auth_change_password ให้ยืดอายุ session เป็น session.days (default 3650 วัน) หลังตั้งรหัสสำเร็จ
-- =====================================================================

-- 1) กฎรหัสผ่านบังคับ: ยาว 6–32 ตัว + มีทั้งภาษาอังกฤษ (A–Z/a–z) และตัวเลข (0–9) + เฉพาะ A–Z a–z 0–9 + ไม่เดาง่าย
create or replace function sbc.pw_valid(p text)
returns boolean language sql immutable as $$
  select p is not null
     and char_length(p) between 6 and 32
     and p ~ '^[A-Za-z0-9]+$'
     and p ~ '[A-Za-z]'
     and p ~ '[0-9]'
     and p !~ '^(.)\1+$'
     and lower(p) not in ('abc123','abcd1234','qwerty123','password1','admin123')
$$;

insert into sbc.messages(code, th, en) values
  ('E_PW_RULE',
   'รหัสผ่านต้องยาว 6–32 ตัว มีทั้งภาษาอังกฤษ (A–Z/a–z) และตัวเลข (0–9) เท่านั้น และไม่ใช่รหัสที่เดาง่าย',
   'Password must be 6–32 characters with both English letters (A–Z/a–z) and digits (0–9), and not easy to guess')
on conflict (code) do update set th = excluded.th, en = excluded.en;

-- 2) ขยายอายุ limited session ตอนตั้งรหัสใหม่เป็น 24 ชั่วโมง (เดิมแค่ 2 ชม.)
create or replace function sbc.new_session(p_emp text, p_limited boolean, p_ua text)
returns text language plpgsql volatile set search_path = pg_catalog, sbc, extensions as $$
declare v_token text := encode(extensions.gen_random_bytes(32), 'hex');
        v_days int := coalesce((sbc.setting('session.days'))::text::int, 3650);
begin
  insert into sbc.sessions(token_hash, emp_id, limited, expires_at, user_agent)
  values (sbc.sha256(v_token), p_emp, p_limited,
          now() + case when p_limited then interval '24 hours' else make_interval(days => greatest(v_days, 1)) end,
          left(p_ua, 300));
  return v_token;
end $$;

-- ยืดอายุ limited session ที่ยังไม่หมด/ยังไม่ถูกเพิกถอน
update sbc.sessions
   set expires_at = greatest(expires_at, now() + interval '24 hours')
 where revoked_at is null and limited and expires_at > now();

-- 3) ปรับ api.auth_change_password: ปลดล็อก session เป็นอายุถาวร (default 3650 วัน) + ใช้ sbc.pw_valid ใหม่
create or replace function api.auth_change_password(p_token text, p_old text, p_new text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; s sbc.sessions%rowtype; c sbc.credentials%rowtype;
        v_days int := greatest(coalesce((sbc.setting('session.days'))::text::int, 3650), 1);
begin
  v_emp := sbc.session_emp(p_token, true);
  if v_emp is null then return sbc.err('E_SESSION'); end if;
  select * into s from sbc.sessions where token_hash = sbc.sha256(p_token);
  select * into c from sbc.credentials where emp_id = v_emp for update;

  -- session ปกติต้องยืนยันรหัสเดิม / session จำกัด (เพิ่งใช้รหัสชั่วคราวหรือรหัสครั้งแรก) ไม่ต้อง
  if not s.limited and not sbc.pw_check(p_old, c.pw_hash) then return sbc.err('E_PW_OLD'); end if;
  if not sbc.pw_valid(p_new) then return sbc.err('E_PW_RULE'); end if;
  if lower(p_new) = lower(v_emp) or sbc.pw_check(p_new, c.pw_hash)
     or sbc.pw_check(p_new, sbc.setting('auth.first_password_hash') #>> '{}') then return sbc.err('E_PW_SAME'); end if;

  insert into sbc.credentials(emp_id) values (v_emp) on conflict do nothing;
  update sbc.credentials
     set pw_hash = sbc.pw_hash(p_new), temp_hash = null, temp_expires_at = null,
         must_change = false, changed_at = now(), updated_at = now()
   where emp_id = v_emp;

  -- ตัด session อื่นทั้งหมด แล้วปลดล็อก session นี้เป็น session ถาวร
  update sbc.sessions set revoked_at = now()
   where emp_id = v_emp and revoked_at is null and token_hash <> s.token_hash;
  update sbc.sessions set limited = false, last_seen_at = now(),
         expires_at = now() + make_interval(days => v_days)
   where token_hash = s.token_hash;

  perform sbc.log_event(v_emp, 'PASSWORD_CHANGE');
  return sbc.ok(jsonb_build_object('must_change', false));
end $$;

grant execute on function api.auth_change_password(text, text, text) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('105_auth_pw_fix') on conflict do nothing;
notify pgrst, 'reload schema';
