-- =============================================================================
-- 038_email_link.sql — เชื่อมต่ออีเมล (Google / รหัส 6 หลักทางเมล) + ลืมรหัสด้วยตัวเอง (ผู้ใช้สั่ง 2026-12-14 · เฟส 4)
-- -----------------------------------------------------------------------------
--   ไม่บังคับ: อยู่ในหน้าตั้งค่า · ถ้าในฐานมีอีเมลอยู่แล้ว ต้องเชื่อมเมลเดียวกันเท่านั้น · ไม่มีเมล = เชื่อมเมลใหม่ได้ (ห้ามซ้ำคนอื่น)
--   Google: หน้าเว็บได้ id_token → Apps Script ตรวจกับ Google (tokeninfo) → api.sys_google_auth (กุญแจระบบเท่านั้น)
--           mode link = ผูกกับบัญชีที่ล็อกอินอยู่ · login = เข้าสู่ระบบ (เฉพาะคนที่ผูกแล้ว) · reset = ลืมรหัส → session จำกัด ต้องตั้งรหัสใหม่
--   รหัสทางเมล: api.sys_email_code_issue (Apps Script ส่งเมล) → api.email_code_verify (หน้าเว็บ) · 15 นาที · ผิดได้ 5 ครั้ง · ขอได้ 5 ครั้ง/วัน
--   ลืมรหัส: รหัสพนักงาน + อีเมลต้องตรงกับในฐาน → ส่งรหัสชั่วคราวไปเมลนั้น (api.sys_reset_issue เขียนทับ 003 · เพิ่ม p_email)
--   Client ID ของ Google = ตั้งค่า auth.google_client_id (ไม่ใช่ค่าลับ · dev ใส่ในหน้าตั้งค่าระบบ) · ว่าง = ไม่มีปุ่ม Google
-- =============================================================================

alter table sbc.employees add column if not exists email_verified_at timestamptz;
alter table sbc.employees add column if not exists google_sub text;
create unique index if not exists employees_google_sub_uq on sbc.employees (google_sub) where google_sub is not null;

create table if not exists sbc.email_codes (
  emp_id     text primary key references sbc.employees(emp_id) on delete cascade,
  email      text not null,
  code_hash  text not null,
  expires_at timestamptz not null,
  tries      int not null default 0,
  sent_at    timestamptz not null default now()
);
alter table sbc.email_codes enable row level security;

insert into sbc.settings(key, value, description, is_public, level) values
  ('auth.google_client_id', '""', 'Google OAuth Client ID (ชนิด Web) สำหรับปุ่ม "เชื่อมกับ Google" / เข้าสู่ระบบด้วย Google · ว่าง = ปิด', true, 'dev'),
  ('auth.email_code_per_day', '5', 'ขอรหัสยืนยันอีเมลได้กี่ครั้งต่อวัน', false, 'dev')
on conflict (key) do nothing;

insert into sbc.messages(code, th, en) values
  ('E_EMAIL_MISMATCH', 'อีเมลไม่ตรงกับที่บริษัทบันทึกไว้ ถ้าต้องการเปลี่ยนอีเมล ให้แอดมินแก้ให้ก่อน', 'This email does not match the one on file. Ask an admin to update it first'),
  ('E_EMAIL_USED',     'อีเมลนี้เชื่อมกับพนักงานคนอื่นแล้ว', 'This email is already linked to another employee'),
  ('E_GOOGLE_USED',    'บัญชี Google นี้เชื่อมกับพนักงานคนอื่นแล้ว', 'This Google account is linked to another employee'),
  ('E_GOOGLE_OFF',     'ยังไม่ได้เปิดใช้การเชื่อมต่อ Google', 'Google sign-in is not enabled yet'),
  ('E_GOOGLE_NOLINK',  'บัญชี Google นี้ยังไม่ได้เชื่อมกับรหัสพนักงาน — เข้าสู่ระบบด้วยรหัสผ่าน แล้วเชื่อมที่ ตั้งค่า', 'This Google account is not linked yet — sign in with your password, then link it in Settings'),
  ('E_GOOGLE_BAD',     'ยืนยันกับ Google ไม่สำเร็จ ลองใหม่อีกครั้ง', 'Google verification failed, please try again'),
  ('E_CODE_BAD',       'รหัสยืนยันไม่ถูกต้องหรือหมดอายุ', 'The code is wrong or expired'),
  ('E_CODE_WAIT',      'เพิ่งส่งรหัสไป รอสักครู่แล้วค่อยขอใหม่', 'A code was just sent — please wait a moment'),
  ('E_CODE_LIMIT',     'ขอรหัสครบจำนวนต่อวันแล้ว ลองใหม่พรุ่งนี้', 'Daily code limit reached, try tomorrow')
on conflict (code) do update set th = excluded.th, en = excluded.en;

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('EMAIL_LINK',    'auth', 'เชื่อมต่ออีเมล', 'Linked email', true),
  ('EMAIL_UNLINK',  'auth', 'ยกเลิกการเชื่อมต่ออีเมล', 'Unlinked email', true),
  ('EMAIL_CODE',    'auth', 'ขอรหัสยืนยันอีเมล', 'Requested email code', false),
  ('LOGIN_GOOGLE',  'auth', 'เข้าสู่ระบบด้วย Google', 'Signed in with Google', true)
on conflict (code) do nothing;

-- อีเมลที่ใช้เชื่อมได้: มีในฐาน = ต้องตรง · ไม่มี = ต้องไม่ซ้ำคนอื่น · คืนรหัส error หรือ null
create or replace function sbc.email_link_error(p_emp text, p_email text)
returns text language sql stable set search_path = pg_catalog, sbc as $$
  select case
    when coalesce(p_email, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then 'E_EMAIL_INVALID'
    when coalesce((select e.email from sbc.employees e where e.emp_id = p_emp), '') <> ''
         and lower((select e.email from sbc.employees e where e.emp_id = p_emp)) <> lower(p_email) then 'E_EMAIL_MISMATCH'
    when exists (select 1 from sbc.employees e where lower(e.email) = lower(p_email) and e.emp_id <> p_emp) then 'E_EMAIL_USED'
  end
$$;

create or replace function sbc.email_mark_verified(p_emp text, p_email text, p_sub text, p_how text)
returns void language plpgsql volatile set search_path = pg_catalog, sbc as $$
begin
  update sbc.employees
     set email = coalesce(nullif(email, ''), lower(p_email)), email_verified_at = now(),
         google_sub = coalesce(p_sub, google_sub),
         app_pending = case when coalesce(email, '') = '' then true else app_pending end, updated_at = now()
   where emp_id = p_emp;
  perform sbc.log_event(p_emp, 'EMAIL_LINK', null, null, null, jsonb_build_object('how', p_how), p_emp, 'app');
end $$;

-- สถานะของฉัน (หน้าตั้งค่า)
create or replace function api.email_link_status(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; e sbc.employees%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into e from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object('email', e.email, 'verified', e.email_verified_at is not null, 'verified_at', e.email_verified_at,
    'google', e.google_sub is not null,
    'google_enabled', coalesce(sbc.setting('auth.google_client_id') #>> '{}', '') <> '',
    'pending', (select jsonb_build_object('email', c.email, 'expires_at', c.expires_at) from sbc.email_codes c where c.emp_id = v_emp and c.expires_at > now())));
end $$;

-- ยกเลิกการเชื่อม Google ของตัวเอง (อีเมลยังอยู่)
create or replace function api.email_unlink_google(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  update sbc.employees set google_sub = null, updated_at = now() where emp_id = v_emp and google_sub is not null;
  if found then perform sbc.log_event(v_emp, 'EMAIL_UNLINK', null, null, null, '{"what":"google"}'::jsonb, v_emp, 'app'); end if;
  return sbc.ok();
end $$;

-- Apps Script: ออกรหัส 6 หลัก (ส่งเมลเอง) · ต้องล็อกอินอยู่ (session ปกติ)
create or replace function api.sys_email_code_issue(p_token text, p_email text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc, extensions as $$
declare v_emp text; v_err text; v_code text; v_n int; c sbc.email_codes%rowtype; v_email text := lower(btrim(coalesce(p_email, '')));
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  v_err := sbc.email_link_error(v_emp, v_email);
  if v_err is not null then return sbc.err(v_err); end if;
  select * into c from sbc.email_codes where emp_id = v_emp;
  if found and c.sent_at > now() - interval '60 seconds' then return sbc.err('E_CODE_WAIT'); end if;
  select count(*) into v_n from sbc.event_log where emp_id = v_emp and event_code = 'EMAIL_CODE' and at > now() - interval '1 day';
  if v_n >= coalesce((sbc.setting('auth.email_code_per_day'))::text::int, 5) then return sbc.err('E_CODE_LIMIT'); end if;
  v_code := lpad((abs(('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::int::bigint) % 1000000)::text, 6, '0');
  insert into sbc.email_codes(emp_id, email, code_hash, expires_at, tries, sent_at)
  values (v_emp, v_email, sbc.sha256(v_emp || ':' || v_code), now() + interval '15 minutes', 0, now())
  on conflict (emp_id) do update set email = excluded.email, code_hash = excluded.code_hash, expires_at = excluded.expires_at, tries = 0, sent_at = now();
  perform sbc.log_event(v_emp, 'EMAIL_CODE', null, null, null, '{}'::jsonb, v_emp, 'app');
  return sbc.ok(jsonb_build_object('email', v_email, 'code', v_code, 'name', (select sbc.display_name(e) from sbc.employees e where e.emp_id = v_emp), 'minutes', 15));
end $$;

-- หน้าเว็บ: ใส่รหัส 6 หลัก
create or replace function api.email_code_verify(p_token text, p_code text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; c sbc.email_codes%rowtype; v_err text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into c from sbc.email_codes where emp_id = v_emp for update;
  if not found or c.expires_at < now() or c.tries >= 5 then return sbc.err('E_CODE_BAD'); end if;
  if c.code_hash <> sbc.sha256(v_emp || ':' || btrim(coalesce(p_code, ''))) then
    update sbc.email_codes set tries = tries + 1 where emp_id = v_emp;
    return sbc.err('E_CODE_BAD');
  end if;
  v_err := sbc.email_link_error(v_emp, c.email);   -- ตรวจซ้ำ (เผื่อมีคนเชื่อมเมลนี้ระหว่างรอ)
  if v_err is not null then return sbc.err(v_err); end if;
  delete from sbc.email_codes where emp_id = v_emp;
  perform sbc.email_mark_verified(v_emp, c.email, null, 'code');
  return sbc.ok(jsonb_build_object('email', c.email));
end $$;

-- Apps Script: Google ยืนยัน id_token แล้ว → link / login / reset
create or replace function api.sys_google_auth(p_mode text, p_session text, p_aud text, p_email text, p_email_verified boolean,
  p_sub text, p_user_agent text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_cid text := coalesce(sbc.setting('auth.google_client_id') #>> '{}', ''); v_emp text; v_err text; e sbc.employees%rowtype;
        c sbc.credentials%rowtype; v_limited boolean; v_token text; v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_cid = '' then return sbc.err('E_GOOGLE_OFF'); end if;
  if coalesce(p_aud, '') <> v_cid or not coalesce(p_email_verified, false) or coalesce(p_sub, '') = '' or v_email = '' then return sbc.err('E_GOOGLE_BAD'); end if;

  if p_mode = 'link' then
    v_emp := sbc.session_emp(p_session);
    if v_emp is null then return sbc.err(sbc.session_code(p_session)); end if;
    if exists (select 1 from sbc.employees where google_sub = p_sub and emp_id <> v_emp) then return sbc.err('E_GOOGLE_USED'); end if;
    v_err := sbc.email_link_error(v_emp, v_email);
    if v_err is not null then return sbc.err(v_err); end if;
    perform sbc.email_mark_verified(v_emp, v_email, p_sub, 'google');
    return sbc.ok(jsonb_build_object('email', v_email));
  end if;

  if p_mode not in ('login', 'reset') then return sbc.err('E_INVALID'); end if;
  -- เข้าได้เฉพาะคนที่ผูก Google ไว้ และอีเมลยังตรงกับในฐาน
  select * into e from sbc.employees where google_sub = p_sub and status = 'active';
  if not found or lower(coalesce(e.email, '')) <> v_email then return sbc.err('E_GOOGLE_NOLINK'); end if;
  select * into c from sbc.credentials where emp_id = e.emp_id;
  if c.locked_at is not null then return sbc.err('E_LOCKED'); end if;
  v_limited := p_mode = 'reset' or coalesce(c.must_change, true) or c.pw_hash is null;
  if p_mode = 'reset' then
    insert into sbc.credentials(emp_id, must_change) values (e.emp_id, true) on conflict (emp_id) do update set must_change = true, updated_at = now();
  end if;
  v_token := sbc.new_session(e.emp_id, v_limited, p_user_agent);
  insert into sbc.login_attempts(emp_id, ok, reason, ip) values (e.emp_id, true, 'google_' || p_mode, null);
  perform sbc.log_event(e.emp_id, 'LOGIN_GOOGLE', null, null, null, jsonb_build_object('mode', p_mode), e.emp_id, 'app');
  return sbc.ok(jsonb_build_object('token', v_token, 'must_change', v_limited, 'user', sbc.employee_card(e)));
end $$;

-- ลืมรหัส (เขียนทับ 003): ต้องใส่อีเมลให้ตรงกับในฐานด้วย
drop function if exists api.sys_reset_issue(text);
create or replace function api.sys_reset_issue(p_emp_id text, p_email text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare e sbc.employees%rowtype; v_cnt int; v_pw text;
begin
  select * into e from sbc.employees where lower(emp_id) = lower(btrim(coalesce(p_emp_id,''))) and status = 'active';
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if coalesce(e.email, '') !~ '@' then return sbc.err('E_NO_EMAIL'); end if;
  -- รหัสพนักงาน + อีเมลต้องตรงกัน (กันคนอื่นใช้รหัสเรา) · ไม่ตรง = ตอบกลางๆ เหมือนไม่มีบัญชี
  if lower(btrim(coalesce(p_email, ''))) <> lower(e.email) then return sbc.err('E_NOT_FOUND'); end if;
  select count(*) into v_cnt from sbc.event_log
   where emp_id = e.emp_id and event_code = 'PASSWORD_RESET_REQ' and at > now() - interval '1 day';
  if v_cnt >= coalesce((sbc.setting('auth.reset_per_day'))::text::int, 3) then return sbc.err('E_RESET_LIMIT'); end if;
  v_pw := sbc.issue_temp(e.emp_id, coalesce((sbc.setting('auth.reset_hours'))::text::int, 1), 'PASSWORD_RESET_REQ', null, 'system');
  -- ไม่ตั้ง must_change: รหัสเดิมยังใช้ได้ (คนอื่นขอแทนเราไม่ทำให้เราโดนบังคับเปลี่ยน) · เข้าด้วยรหัสชั่วคราว = ต้องตั้งรหัสใหม่อยู่แล้ว
  return sbc.ok(jsonb_build_object('emp_id', e.emp_id, 'email', e.email, 'name', sbc.display_name(e),
                                   'code', v_pw, 'hours', coalesce((sbc.setting('auth.reset_hours'))::text::int, 1)));
end $$;

-- แอดมิน: ดู/ยกเลิกการเชื่อมอีเมลของพนักงาน (ยกเว้นบัญชี dev = dev เท่านั้น)
create or replace function api.adm_email_link(p_token text, p_emp_id text, p_action text default 'status')
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_me text; e sbc.employees%rowtype;
begin
  v_me := sbc.admin_emp(p_token, 'users.manage');
  select * into e from sbc.employees where emp_id = p_emp_id;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if p_action = 'unlink' then
    if e.role = 'dev' and not sbc.is_dev(v_me) then return sbc.err('E_DEV_ONLY'); end if;
    update sbc.employees set email_verified_at = null, google_sub = null, updated_at = now() where emp_id = e.emp_id;
    delete from sbc.email_codes where emp_id = e.emp_id;
    perform sbc.log_event(e.emp_id, 'EMAIL_UNLINK', null, null, null, '{"what":"all"}'::jsonb, v_me, 'admin');
    select * into e from sbc.employees where emp_id = p_emp_id;
  end if;
  return sbc.ok(jsonb_build_object('email', e.email, 'verified', e.email_verified_at is not null, 'verified_at', e.email_verified_at, 'google', e.google_sub is not null));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

insert into sbc.migrations(name) values ('038_email_link') on conflict do nothing;
