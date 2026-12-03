-- =============================================================================
-- 002_sbc_seed_and_core.sql — ค่าตั้งต้น + ฟังก์ชันแกนกลาง (ภายใน ไม่เปิดภายนอก)
-- รันซ้ำได้
-- =============================================================================

-- ── role / สิทธิ์ ──────────────────────────────────────────────────────────────
insert into sbc.roles(role, rank, label_th, label_en) values
  ('user',     10,  'พนักงาน',               'Employee'),
  ('manager',  50,  'หัวหน้างาน',             'Manager'),
  ('exec',     60,  'ผู้บริหาร',               'Executive'),
  ('admin',    70,  'แอดมิน',                'Admin'),
  ('admin_it', 90,  'ผู้ดูแลระบบ IT',          'IT Admin'),
  ('dev',      100, 'ผู้พัฒนา / เจ้าของระบบ',   'Developer / Owner')
on conflict (role) do update set rank = excluded.rank, label_th = excluded.label_th, label_en = excluded.label_en;

-- สิทธิ์ตั้งต้น (เพิ่ม/ลดได้ภายหลังที่ตาราง sbc.role_perms)
insert into sbc.role_perms(role, perm)
select r, p from (values
  ('manager','admin.view'),
  ('exec','admin.view'),('exec','users.view'),('exec','logs.view'),
  ('admin','admin.view'),('admin','users.view'),('admin','users.manage'),
  ('admin','news.manage'),('admin','missions.manage'),('admin','missions.review'),
  ('admin','rewards.manage'),('admin','redemptions.manage'),('admin','logs.view'),
  ('admin_it','admin.view'),('admin_it','users.view'),('admin_it','users.manage'),
  ('admin_it','logs.view'),('admin_it','health.view'),
  ('dev','admin.view'),('dev','users.view'),('dev','users.manage'),('dev','news.manage'),
  ('dev','missions.manage'),('dev','missions.review'),('dev','rewards.manage'),
  ('dev','redemptions.manage'),('dev','points.adjust'),('dev','logs.view'),
  ('dev','health.view'),('dev','settings.manage')
) v(r, p)
on conflict do nothing;

-- ── ค่าธุรกิจ (ไม่มี Drive ID ที่นี่แล้ว) ─────────────────────────────────────────
insert into sbc.settings(key, value, description, is_public) values
  ('app.name',              '"SB CARE"',                       'ชื่อแอป', true),
  ('app.welcome_th',        '"ยินดีต้อนรับสู่ SB CARE"',        'ข้อความหน้า login (ไทย)', true),
  ('app.welcome_en',        '"Welcome to SB CARE"',            'ข้อความหน้า login (อังกฤษ)', true),
  ('points.checkin',        '1',                                  'แต้มต่อการเช็คอิน 1 ครั้ง/วัน', false),
  ('session.days',          '7',                                  'อายุ session (วัน) นับจากใช้งานล่าสุด', false),
  ('auth.temp_hours',       '72',                                 'อายุรหัสชั่วคราวที่แอดมินออกให้ (ชั่วโมง)', false),
  ('auth.reset_hours',      '1',                                  'อายุรหัส reset ทางอีเมล (ชั่วโมง)', false),
  ('auth.reset_per_day',    '3',                                  'ขอ reset ได้กี่ครั้ง/คน/วัน', false),
  ('auth.max_fail_user',    '5',                                  'ใส่ผิดกี่ครั้ง/คน ใน 15 นาที ถึงล็อก', false),
  ('auth.max_fail_ip',      '20',                                 'ใส่ผิดกี่ครั้ง/IP ใน 15 นาที ถึงล็อก', false),
  ('auth.first_password_enabled', 'true',                    'อนุญาตรหัสเข้าครั้งแรกแบบรหัสกลาง (เฉพาะคนที่ยังไม่เคยตั้งรหัสเอง)', false),
  ('ui.default_avatar',     '"img/brand/sb-icon-en.png"',         'รูปโปรไฟล์ตั้งต้น (ไฟล์ในเว็บ)', true)
on conflict (key) do nothing;

-- hash หลอกไว้เทียบเวลา (กันเดาว่ารหัสพนักงานไหนมีจริงจากเวลาตอบ)
insert into sbc.settings(key, value, description)
select 'auth.dummy_hash', to_jsonb(extensions.crypt(encode(extensions.gen_random_bytes(12), 'hex'), extensions.gen_salt('bf', 10))), 'ระบบใช้ภายใน'
where not exists (select 1 from sbc.settings where key = 'auth.dummy_hash');

-- ── ข้อความ / error 2 ภาษา ───────────────────────────────────────────────────
insert into sbc.messages(code, th, en) values
  ('E_BAD_LOGIN',        'รหัสพนักงานหรือรหัสผ่านไม่ถูกต้อง',                     'Incorrect employee ID or password'),
  ('E_RATE_LIMIT',       'ลองผิดหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่',              'Too many attempts. Please wait 15 minutes'),
  ('E_TEMP_EXPIRED',     'รหัสชั่วคราวหมดอายุ กรุณาติดต่อผู้ดูแลระบบ',               'Temporary password expired. Please contact admin'),
  ('E_NOT_PROVISIONED',  'บัญชียังไม่ได้เปิดใช้งาน กรุณาติดต่อผู้ดูแลระบบ',            'Account not activated. Please contact admin'),
  ('E_SESSION',          'หมดเวลาการใช้งาน กรุณาเข้าสู่ระบบใหม่',                    'Session expired. Please sign in again'),
  ('E_MUST_CHANGE',      'กรุณาตั้งรหัสผ่านใหม่ก่อนใช้งาน',                         'Please set a new password first'),
  ('E_PW_RULE',          'รหัสผ่านต้องยาว 6-32 ตัว ใช้ A-Z a-z 0-9 และไม่ใช่รหัสที่เดาง่าย', 'Password must be 6-32 characters of A-Z a-z 0-9 and not easy to guess'),
  ('E_PW_SAME',          'รหัสผ่านใหม่ต้องไม่ซ้ำรหัสเดิมหรือรหัสพนักงาน',             'New password must differ from the old one and your employee ID'),
  ('E_PW_OLD',           'รหัสผ่านเดิมไม่ถูกต้อง',                                 'Current password is incorrect'),
  ('E_FORBIDDEN',        'ไม่มีสิทธิ์ทำรายการนี้',                                   'You do not have permission'),
  ('E_NOT_FOUND',        'ไม่พบข้อมูล',                                           'Not found'),
  ('E_INVALID',          'ข้อมูลไม่ถูกต้อง',                                       'Invalid data'),
  ('E_ALREADY',          'ทำรายการนี้ไปแล้ว',                                      'Already done'),
  ('E_POINTS_NOT_ENOUGH','แต้มไม่พอ',                                              'Not enough points'),
  ('E_OUT_OF_STOCK',     'ของรางวัลหมด',                                           'Out of stock'),
  ('E_LIMIT',            'ครบจำนวนครั้งที่ทำได้แล้ว',                                'Limit reached'),
  ('E_CLOSED',           'รายการนี้ปิดแล้ว',                                        'This item is closed'),
  ('E_EVIDENCE',         'กรุณาแนบหลักฐาน',                                        'Please attach evidence'),
  ('E_RESET_LIMIT',      'ขอรหัสใหม่ครบจำนวนต่อวันแล้ว',                            'Daily reset limit reached'),
  ('E_NO_EMAIL',         'บัญชีนี้ไม่มีอีเมล กรุณาติดต่อผู้ดูแลระบบ',                  'No email on file. Please contact admin'),
  ('E_LOCKED',           'บัญชีถูกระงับชั่วคราว กรุณาติดต่อผู้ดูแลระบบ',               'Account is locked. Please contact admin'),
  ('E_SERVER',           'ระบบขัดข้อง กรุณาลองใหม่',                                'Something went wrong. Please try again')
on conflict (code) do update set th = excluded.th, en = excluded.en;

-- ── พจนานุกรมเหตุการณ์ตั้งต้น (Sheet แท็บ EVENT_TYPES แก้ทับได้) ──────────────────
insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('LOGIN',               'auth',    'เข้าสู่ระบบ',                  'Signed in',                 true),
  ('LOGIN_FAIL',          'auth',    'เข้าสู่ระบบไม่สำเร็จ',          'Sign-in failed',            false),
  ('LOGOUT',              'auth',    'ออกจากระบบ',                  'Signed out',                false),
  ('PASSWORD_CHANGE',     'auth',    'เปลี่ยนรหัสผ่าน',               'Password changed',          true),
  ('PASSWORD_TEMP_ISSUE', 'auth',    'ออกรหัสชั่วคราว',              'Temporary password issued', true),
  ('PASSWORD_RESET_REQ',  'auth',    'ขอรหัสผ่านใหม่ทางอีเมล',        'Password reset requested',  true),
  ('CHECKIN',             'points',  'เช็คอินรายวัน',                'Daily check-in',            true),
  ('NEWS_READ',           'points',  'อ่านข่าว',                     'Read news',                 true),
  ('MISSION_SUBMIT',      'content', 'ส่งภารกิจ',                    'Mission submitted',         true),
  ('MISSION_APPROVE',     'points',  'อนุมัติภารกิจ',                 'Mission approved',          true),
  ('MISSION_REJECT',      'content', 'ไม่อนุมัติภารกิจ',              'Mission rejected',          true),
  ('REDEEM',              'points',  'แลกของรางวัล',                  'Reward redeemed',           true),
  ('REDEEM_REFUND',       'points',  'คืนแต้มการแลก',                'Redemption refunded',       true),
  ('REDEEM_STATUS',       'content', 'อัปเดตสถานะการแลก',            'Redemption status updated', true),
  ('POINTS_ADJUST',       'points',  'ปรับแต้มโดยผู้ดูแล',            'Points adjusted by admin',  true),
  ('POINTS_OPENING',      'points',  'ยอดยกมาจากระบบเดิม',           'Opening balance from old system', true),
  ('POINTS_LEGACY',       'points',  'รายการแต้มจากระบบเดิม',          'Legacy points entry',       false),
  ('PROFILE_AVATAR',      'content', 'เปลี่ยนรูปโปรไฟล์',              'Profile photo changed',     true),
  ('CONTENT_SAVE',        'admin',   'บันทึกเนื้อหา',                 'Content saved',             true),
  ('CONTENT_DELETE',      'admin',   'ลบ/เก็บเนื้อหา',                'Content archived',          true),
  ('USER_STATUS',         'admin',   'เปลี่ยนสถานะบัญชี',              'Account status changed',    true),
  ('SETTING_CHANGE',      'admin',   'เปลี่ยนค่าระบบ',                'System setting changed',    true),
  ('USER_LOCK',           'admin',   'ล็อก/ปลดล็อกบัญชี',             'Account locked/unlocked',   true),
  ('USER_ROLE',           'admin',   'เปลี่ยนสิทธิ์ผู้ใช้',              'User role changed',         true),
  ('SYNC_EMPLOYEE',       'sync',    'ซิงก์ข้อมูลพนักงานจาก Sheet',     'Employee synced from Sheet', true),
  ('SYNC_MASTER',         'sync',    'ซิงก์ข้อมูลหลักจาก Sheet',        'Master data synced from Sheet', true),
  ('IMPORT_OLD',          'system',  'นำเข้าข้อมูลจากระบบเดิม',          'Imported from old system',  true),
  ('DEPLOY',              'system',  'อัปเดตเวอร์ชันแอป',              'App deployed',              true)
on conflict (code) do nothing;

-- ── ตัวช่วยภายใน ───────────────────────────────────────────────────────────────
create or replace function sbc.setting(p_key text, p_default jsonb default null)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select coalesce((select value from sbc.settings where key = p_key), p_default)
$$;

create or replace function sbc.ok(p_data jsonb default '{}'::jsonb)
returns jsonb language sql immutable as $$
  select jsonb_build_object('ok', true, 'data', coalesce(p_data, '{}'::jsonb))
$$;

create or replace function sbc.err(p_code text, p_extra jsonb default null)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('ok', false, 'code', p_code,
           'th', coalesce(m.th, p_code), 'en', coalesce(m.en, p_code))
         || coalesce(p_extra, '{}'::jsonb)
  from (select 1) x left join sbc.messages m on m.code = p_code
$$;

create or replace function sbc.client_ip()
returns text language plpgsql stable set search_path = pg_catalog as $$
declare h json;
begin
  begin h := current_setting('request.headers', true)::json; exception when others then return null; end;
  if h is null then return null; end if;
  return left(coalesce(h->>'cf-connecting-ip', h->>'x-real-ip',
                       split_part(coalesce(h->>'x-forwarded-for',''), ',', 1)), 64);
end $$;

create or replace function sbc.sha256(p text)
returns text language sql immutable set search_path = pg_catalog, extensions as $$
  select encode(extensions.digest(p, 'sha256'), 'hex')
$$;

create or replace function sbc.random_text(p_alphabet text, p_len int)
returns text language plpgsql volatile set search_path = pg_catalog, extensions as $$
declare b bytea := extensions.gen_random_bytes(p_len * 2); n int := char_length(p_alphabet); o text := ''; i int;
begin
  for i in 0 .. p_len - 1 loop
    o := o || substr(p_alphabet, 1 + ((get_byte(b, i*2) * 256 + get_byte(b, i*2+1)) % n), 1);
  end loop;
  return o;
end $$;

create or replace function sbc.pw_valid(p text)
returns boolean language sql immutable as $$
  select p is not null
     and char_length(p) between 6 and 32
     and p ~ '^[A-Za-z0-9]+$'
     and p !~ '^(.)\1+$'
     and lower(p) not in ('123456','1234567','12345678','123456789','1234567890','654321','987654321',
       '012345','123123','121212','112233','111222','abcdef','abc123','abcd1234','qwerty','qwerty123',
       'password','password1','admin123','sbinterlab','carebeau','sbconnect','sbcare')
$$;

create or replace function sbc.pw_hash(p text)
returns text language sql volatile set search_path = pg_catalog, extensions as $$
  select extensions.crypt(p, extensions.gen_salt('bf', 10))
$$;

create or replace function sbc.pw_check(p text, h text)
returns boolean language sql stable set search_path = pg_catalog, extensions as $$
  select h is not null and p is not null and p <> '' and extensions.crypt(p, h) = h
$$;

-- URL รูปจาก Drive: ที่เดียวในระบบ (ค่าที่ขึ้นต้นด้วย img/ หรือ http = ใช้ตรง)
create or replace function sbc.file_url(p_file text, p_size int default 400)
returns text language sql immutable as $$
  select case
    when p_file is null or p_file = '' then null
    when p_file ~ '^(https?://|img/)' then p_file
    else 'https://drive.google.com/thumbnail?id=' || p_file || '&sz=w' || p_size
  end
$$;

create or replace function sbc.display_name(e sbc.employees)
returns text language sql immutable as $$
  select coalesce(nullif(btrim(concat_ws(' ', e.first_th, e.last_th)), ''),
                  nullif(btrim(concat_ws(' ', e.first_en, e.last_en)), ''), e.emp_id)
$$;

create or replace function sbc.has_perm(p_emp text, p_perm text)
returns boolean language sql stable set search_path = pg_catalog, sbc as $$
  select exists (select 1 from sbc.employees e join sbc.role_perms rp on rp.role = e.role
                 where e.emp_id = p_emp and e.status = 'active' and rp.perm = p_perm)
$$;

-- บันทึกเหตุการณ์ (ทุกการเปลี่ยนข้อมูลเรียกตัวนี้)
create or replace function sbc.log_event(p_emp text, p_code text, p_ref_type text default null,
  p_ref_id text default null, p_points int default null, p_detail jsonb default '{}'::jsonb,
  p_actor text default null, p_source text default 'app')
returns bigint language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare v_id bigint;
begin
  insert into sbc.event_log(emp_id, actor_emp_id, event_code, ref_type, ref_id, points_delta, detail, source)
  values (p_emp, nullif(p_actor, p_emp), p_code, p_ref_type, p_ref_id, p_points, coalesce(p_detail,'{}'::jsonb), p_source)
  returning id into v_id;
  return v_id;
end $$;

-- เพิ่ม/ลดแต้ม: ทางเดียวที่แตะยอดคงเหลือ (ล็อกแถวกันชนกัน)
create or replace function sbc.add_points(p_emp text, p_delta int, p_code text, p_ref_type text default null,
  p_ref_id text default null, p_note text default null, p_actor text default null, p_source text default 'app')
returns integer language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare v_bal int;
begin
  if p_delta = 0 then
    select balance into v_bal from sbc.point_balances where emp_id = p_emp;
    return coalesce(v_bal, 0);
  end if;
  insert into sbc.point_balances(emp_id) values (p_emp) on conflict do nothing;
  select balance into v_bal from sbc.point_balances where emp_id = p_emp for update;
  if v_bal + p_delta < 0 then
    raise exception 'E_POINTS_NOT_ENOUGH' using errcode = 'P0001';
  end if;
  update sbc.point_balances
     set balance = balance + p_delta,
         earned_total = earned_total + greatest(p_delta, 0) * (case when p_code in ('REDEEM_REFUND') then 0 else 1 end),
         updated_at = now()
   where emp_id = p_emp
  returning balance into v_bal;
  insert into sbc.points_ledger(emp_id, delta, balance_after, event_code, ref_type, ref_id, note, actor_emp_id)
  values (p_emp, p_delta, v_bal, p_code, p_ref_type, p_ref_id, p_note, p_actor);
  perform sbc.log_event(p_emp, p_code, p_ref_type, p_ref_id, p_delta,
                        jsonb_build_object('balance', v_bal, 'note', p_note), p_actor, p_source);
  return v_bal;
end $$;

-- ตรวจ session จาก token → คืน emp_id (null = ไม่ผ่าน)
create or replace function sbc.session_emp(p_token text, p_allow_limited boolean default false)
returns text language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare s sbc.sessions%rowtype; v_days int := coalesce((sbc.setting('session.days'))::text::int, 7);
begin
  if p_token is null or char_length(p_token) < 32 then return null; end if;
  select * into s from sbc.sessions where token_hash = sbc.sha256(p_token);
  if not found or s.revoked_at is not null or s.expires_at < now() then return null; end if;
  if s.limited and not p_allow_limited then return null; end if;
  if not exists (select 1 from sbc.employees where emp_id = s.emp_id and status = 'active')
     or exists (select 1 from sbc.credentials where emp_id = s.emp_id and locked_at is not null) then return null; end if;
  -- เลื่อนอายุ (เขียนไม่เกินทุก 10 นาที ลดภาระฐาน)
  if s.last_seen_at < now() - interval '10 minutes' then
    update sbc.sessions set last_seen_at = now(), expires_at = now() + make_interval(days => v_days)
     where token_hash = s.token_hash;
  end if;
  return s.emp_id;
end $$;

-- รหัส error ที่ถูกต้องเมื่อ session ใช้ไม่ได้ (session จำกัด = ต้องเปลี่ยนรหัสก่อน)
create or replace function sbc.session_code(p_token text)
returns text language sql stable set search_path = pg_catalog, sbc as $$
  select case when exists (select 1 from sbc.sessions where token_hash = sbc.sha256(coalesce(p_token,''))
                            and limited and revoked_at is null and expires_at > now())
              then 'E_MUST_CHANGE' else 'E_SESSION' end
$$;

-- กันส่งซ้ำ: ถ้า request_id เคยทำแล้ว คืนผลเดิม
create or replace function sbc.replay(p_request uuid)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select response from sbc.api_requests where request_id = p_request
$$;

create or replace function sbc.remember(p_request uuid, p_emp text, p_fn text, p_resp jsonb)
returns jsonb language plpgsql volatile set search_path = pg_catalog, sbc as $$
begin
  if p_request is not null and coalesce((p_resp->>'ok')::boolean, false) then
    insert into sbc.api_requests(request_id, emp_id, fn, response) values (p_request, p_emp, p_fn, p_resp)
    on conflict do nothing;
  end if;
  return p_resp;
end $$;

create or replace function sbc.employee_card(e sbc.employees)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object(
    'emp_id', e.emp_id, 'name', sbc.display_name(e),
    'first_th', e.first_th, 'last_th', e.last_th, 'nick_th', e.nick_th,
    'first_en', e.first_en, 'last_en', e.last_en, 'nick_en', e.nick_en,
    'dept_th', d.name_th, 'dept_en', d.name_en, 'pos_th', p.name_th, 'pos_en', p.name_en,
    'role', e.role, 'avatar', sbc.file_url(e.avatar_file, 256))
  from (select 1) x
  left join sbc.departments d on d.id = e.dept_id
  left join sbc.positions   p on p.id = e.position_id
$$;

-- ทุกฟังก์ชันใน sbc เป็นของภายใน
revoke all on all functions in schema sbc from public, anon, authenticated;

insert into sbc.migrations(name) values ('002_sbc_seed_and_core') on conflict do nothing;
