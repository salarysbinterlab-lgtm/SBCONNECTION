-- =============================================================================
-- 064_auth_session_v2.sql — Phase 1: Auth, Session ถาวร, ยกเลิกล็อก 15 นาที, First Pass
-- -----------------------------------------------------------------------------
--   ข้อ 1: ยกเลิกล็อก 15 นาทีเมื่อล็อกอินผิดเกิน 5 ครั้ง (auth.max_fail_user/ip = 0)
--          ปรับ auth_login ให้รองรับคนเข้าพร้อมกันจำนวนมาก (ลด bcrypt ซ้ำ + ข้าม query นับผิดเมื่อตั้ง 0)
--          ปรับ session.days = 3650 (จำจนกว่าจะกด Logout เอง) + ยืดอายุ session เดิม + ลด write บน sessions
--   ข้อ 4: ยืนยัน flow ออกรหัสชั่วคราว (admin/dev) + คนผูกเมลเปลี่ยน/รีเซ็ตได้เอง
--   ข้อ 10: First Pass ใช้ได้เฉพาะคนที่ยังไม่เคยตั้งรหัสเอง (pw_hash IS NULL) และห้ามใช้กับ admin/dev
--           เตรียมแถว credentials (must_change = true) ให้พนักงาน active ที่ยังไม่มี pw_hash ทุกคน (ไม่แตะ admin/คนที่ตั้งรหัสแล้ว)
-- =============================================================================

-- ── 1) ค่าตั้งต้น Auth & Session ────────────────────────────────────────────────
update sbc.settings
   set value = '0'::jsonb,
       description = 'ใส่ผิดกี่ครั้ง/คน ใน 15 นาที ถึงล็อก (0 = ไม่จำกัดครั้ง ไม่ล็อก 15 นาที)',
       updated_at = now()
 where key = 'auth.max_fail_user';

update sbc.settings
   set value = '0'::jsonb,
       description = 'ใส่ผิดกี่ครั้ง/IP ใน 15 นาที ถึงล็อก (0 = ไม่จำกัดครั้ง ไม่ล็อก 15 นาที)',
       updated_at = now()
 where key = 'auth.max_fail_ip';

update sbc.settings
   set value = '3650'::jsonb,
       description = 'อายุ session (วัน) นับจากใช้งานล่าสุด (3650 = จำไว้จนกว่าจะกด Logout เอง)',
       updated_at = now()
 where key = 'session.days';

-- ยืดอายุ session ปกติที่ยังไม่ถูกเพิกถอน ให้ทุกคนที่ล็อกอินอยู่แล้วไม่เด้งออก
update sbc.sessions
   set expires_at = greatest(expires_at, now() + interval '3650 days')
 where revoked_at is null and not limited;

-- ── 2) ข้อ 10: เตรียมสถานะ First Pass เฉพาะคนที่ยังไม่เคยตั้งรหัส (ไม่แตะ admin/dev และคนที่ตั้ง pw_hash แล้ว) ──
insert into sbc.credentials(emp_id, must_change)
select e.emp_id, true
  from sbc.employees e
 where e.status = 'active'
   and lower(e.emp_id) <> 'admin'
   and e.role <> 'dev'
   and not exists (select 1 from sbc.credentials c where c.emp_id = e.emp_id)
on conflict (emp_id) do nothing;

-- คนที่มีแถว credentials แล้วแต่ยังไม่มี pw_hash (ยังไม่เคยตั้งรหัสผ่านถาวร) → บังคับ must_change = true (ไม่แตะ admin/dev)
update sbc.credentials c
   set must_change = true, updated_at = now()
  from sbc.employees e
 where c.emp_id = e.emp_id
   and c.pw_hash is null
   and c.must_change = false
   and lower(e.emp_id) <> 'admin'
   and e.role <> 'dev';

-- ── 3) ปรับ sbc.session_emp ลด write contention ตอนคนเข้าพร้อมกัน (อัปเดต last_seen_at ไม่เกินชม.ละครั้ง) ──
create or replace function sbc.session_emp(p_token text, p_allow_limited boolean default false)
returns text language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare s sbc.sessions%rowtype; v_days int := coalesce((sbc.setting('session.days'))::text::int, 3650);
begin
  if p_token is null or char_length(p_token) < 32 then return null; end if;
  select * into s from sbc.sessions where token_hash = sbc.sha256(p_token);
  if not found or s.revoked_at is not null or s.expires_at < now() then return null; end if;
  if s.limited and not p_allow_limited then return null; end if;
  if not exists (select 1 from sbc.employees where emp_id = s.emp_id and status = 'active')
     or exists (select 1 from sbc.credentials where emp_id = s.emp_id and locked_at is not null) then return null; end if;
  if s.last_seen_at < now() - interval '1 hour' then
    update sbc.sessions set last_seen_at = now(),
           expires_at = case when s.limited then s.expires_at else now() + make_interval(days => greatest(v_days, 1)) end
     where token_hash = s.token_hash;
  end if;
  return s.emp_id;
end $$;

-- ── 4) ปรับ sbc.new_session ให้ default 3650 วัน ──────────────────────────────────
create or replace function sbc.new_session(p_emp text, p_limited boolean, p_ua text)
returns text language plpgsql volatile set search_path = pg_catalog, sbc, extensions as $$
declare v_token text := encode(extensions.gen_random_bytes(32), 'hex');
        v_days int := coalesce((sbc.setting('session.days'))::text::int, 3650);
begin
  insert into sbc.sessions(token_hash, emp_id, limited, expires_at, user_agent)
  values (sbc.sha256(v_token), p_emp, p_limited,
          now() + case when p_limited then interval '2 hours' else make_interval(days => greatest(v_days, 1)) end,
          left(p_ua, 300));
  return v_token;
end $$;

-- ── 5) ปรับ api.auth_login: ไม่ล็อก 15 นาทีเมื่อตั้ง 0 · รองรับ concurrent login · First Pass ห้ามใช้กับ admin/dev ──
create or replace function api.auth_login(p_emp_id text, p_password text, p_user_agent text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_in         text := lower(btrim(coalesce(p_emp_id, '')));
  v_ip         text := sbc.client_ip();
  e            sbc.employees%rowtype;
  c            sbc.credentials%rowtype;
  v_max_user   int := coalesce((sbc.setting('auth.max_fail_user'))::text::int, 0);
  v_max_ip     int := coalesce((sbc.setting('auth.max_fail_ip'))::text::int, 0);
  v_fail_user  int := 0;
  v_fail_ip    int := 0;
  v_mode       text;           -- 'pw' | 'temp' | 'first'
  v_first_hash text := sbc.setting('auth.first_password_hash') #>> '{}';
  v_first_on   boolean := coalesce((sbc.setting('auth.first_password_enabled') #>> '{}')::boolean, true);
  v_limited    boolean;
  v_temp_ok    boolean := false;
  v_token      text;
begin
  if v_in = '' or coalesce(p_password, '') = '' or char_length(p_password) > 72 or char_length(v_in) > 40 then
    return sbc.err('E_BAD_LOGIN');
  end if;

  -- ข้ามการนับ rate limit ทันทีเมื่อตั้งค่าเป็น 0 (ไม่ล็อก 15 นาที + ลดโหลดฐานตอนคนเข้าพร้อมกัน)
  if v_max_user > 0 then
    select count(*) into v_fail_user from sbc.login_attempts a
     where lower(a.emp_id) = v_in and not a.ok and a.reason <> 'RATE_LIMIT'
       and a.at > greatest(now() - interval '15 minutes',
             coalesce((select max(s.at) from sbc.login_attempts s where lower(s.emp_id) = v_in and s.ok), '-infinity'));
  end if;
  if v_max_ip > 0 and v_ip is not null then
    select count(*) into v_fail_ip from sbc.login_attempts a
     where a.ip = v_ip and not a.ok and a.reason <> 'RATE_LIMIT'
       and a.at > now() - interval '15 minutes';
  end if;
  if (v_max_user > 0 and v_fail_user >= v_max_user)
     or (v_max_ip > 0 and v_fail_ip >= v_max_ip) then
    insert into sbc.login_attempts(emp_id, ok, reason, ip) values (left(btrim(p_emp_id), 40), false, 'RATE_LIMIT', v_ip);
    return sbc.err('E_RATE_LIMIT');
  end if;

  select * into e from sbc.employees where lower(emp_id) = v_in and status = 'active';
  if not found then
    perform sbc.pw_check(p_password, sbc.setting('auth.dummy_hash') #>> '{}');
    insert into sbc.login_attempts(emp_id, ok, reason, ip) values (left(btrim(p_emp_id), 40), false, 'NO_USER', v_ip);
    return sbc.err('E_BAD_LOGIN');
  end if;

  select * into c from sbc.credentials where emp_id = e.emp_id;

  -- ลำดับตรวจที่ประหยัด CPU ที่สุดตอนคนเข้าพร้อมกัน (รหัสถาวร → รหัสชั่วคราว → รหัสกลางเข้าครั้งแรก)
  if c.pw_hash is not null and sbc.pw_check(p_password, c.pw_hash) then
    v_mode := 'pw';
  else
    if c.temp_hash is not null then
      v_temp_ok := sbc.pw_check(p_password, c.temp_hash);
    end if;
    if v_temp_ok and c.temp_expires_at > now() then
      v_mode := 'temp';
    elsif c.pw_hash is null and v_first_on
          and lower(e.emp_id) <> 'admin' and e.role <> 'dev'
          and v_first_hash is not null and sbc.pw_check(p_password, v_first_hash) then
      v_mode := 'first';
    elsif v_temp_ok then
      insert into sbc.login_attempts(emp_id, ok, reason, ip) values (e.emp_id, false, 'TEMP_EXPIRED', v_ip);
      return sbc.err('E_TEMP_EXPIRED');
    else
      insert into sbc.login_attempts(emp_id, ok, reason, ip) values (e.emp_id, false, 'BAD_PASSWORD', v_ip);
      return sbc.err('E_BAD_LOGIN');
    end if;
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

-- ── 6) สรุปจำนวนพนักงานที่ยังไม่เคยตั้งรหัส (ใช้ First Pass) สำหรับหน้าแอดมิน ──
create or replace function api.adm_first_password_stats(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'auth.manage');
  return sbc.ok(jsonb_build_object(
    'enabled', coalesce((sbc.setting('auth.first_password_enabled') #>> '{}')::boolean, true),
    'is_set', coalesce(sbc.setting('auth.first_password_hash') #>> '{}', '') <> '',
    'waiting_count', (select count(*) from sbc.employees e
                        left join sbc.credentials c on c.emp_id = e.emp_id
                       where e.status = 'active' and lower(e.emp_id) <> 'admin' and e.role <> 'dev'
                         and c.pw_hash is null),
    'set_count', (select count(*) from sbc.employees e
                    join sbc.credentials c on c.emp_id = e.emp_id
                   where e.status = 'active' and c.pw_hash is not null)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

insert into sbc.migrations(name) values ('064_auth_session_v2') on conflict do nothing;
notify pgrst, 'reload schema';
