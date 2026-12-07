-- =============================================================================
-- 017_presence_cooldown.sql — ใครออนไลน์ + แจ้งเตือนทั้งระบบ + Cooldown ปิดปรับปรุง
-- -----------------------------------------------------------------------------
--   ออนไลน์: ใช้ sbc.presence เดิม (หน้าเว็บ ping ทุก 60 วิ — ตอนนี้จะเร่งเป็น 60 วิ)
--   แจ้งเตือนทุกคน: sys.banner (ข้อความ + นับถอยหลัง) — admin/dev (news.manage)
--   Cooldown: sys.cooldown (ปิดระบบถึงเวลา X) — dev เท่านั้น (system.cooldown)
--             ตั้ง = เตะทุกคนที่ไม่ใช่ admin/dev ออก + กันเข้าใหม่ · admin/dev ยังเข้าได้ (ทดสอบ)
--   ยกเว้น cooldown: perm system.bypass_cooldown (admin, admin_it, dev)
-- =============================================================================

insert into sbc.role_perms(role, perm)
select r, p from (values ('dev','system.cooldown'),
  ('dev','system.bypass_cooldown'), ('admin','system.bypass_cooldown'), ('admin_it','system.bypass_cooldown')) v(r, p)
on conflict do nothing;

insert into sbc.messages(code, th, en) values
  ('E_COOLDOWN', 'ระบบปิดปรับปรุงชั่วคราว กรุณารอสักครู่', 'System is temporarily closed for maintenance')
on conflict (code) do update set th = excluded.th, en = excluded.en;

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('BROADCAST',    'admin', 'แจ้งเตือนทุกคน',       'Broadcast to all',    true),
  ('COOLDOWN_ON',  'admin', 'เปิด Cooldown ปิดระบบ', 'Cooldown started',    true),
  ('COOLDOWN_OFF', 'admin', 'ปิด Cooldown เปิดระบบ', 'Cooldown ended',      true)
on conflict (code) do nothing;

-- ── ตัวช่วย: เขียนค่าระบบ (public) ────────────────────────────────────────────
create or replace function sbc.put_setting(p_key text, p_value jsonb, p_desc text)
returns void language sql volatile set search_path = pg_catalog, sbc as $$
  insert into sbc.settings(key, value, description, is_public) values (p_key, p_value, p_desc, true)
  on conflict (key) do update set value = excluded.value, is_public = true, updated_at = now();
$$;

-- ── ตัวช่วย: อ่าน banner / cooldown ที่ยังไม่หมดเวลา ───────────────────────────
create or replace function sbc.active_state(p_key text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select case when (v->>'until') is not null and (v->>'until')::timestamptz > now() then v end
  from (select sbc.setting(p_key) as v) q
$$;
create or replace function sbc.bypass_cooldown(p_emp text)
returns boolean language sql stable set search_path = pg_catalog, sbc as $$
  select sbc.has_perm(p_emp, 'system.bypass_cooldown')
$$;

-- ── ping: อัปเดตออนไลน์ + badges + banner/cooldown (เตะคนที่ไม่ยกเว้นถ้ากำลัง cooldown) ──
create or replace function api.ping(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_cd jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  v_cd := sbc.active_state('sys.cooldown');
  if v_cd is not null and not sbc.bypass_cooldown(v_emp) then
    update sbc.sessions set revoked_at = now() where token_hash = sbc.sha256(p_token) and revoked_at is null;
    return sbc.err('E_COOLDOWN');
  end if;
  insert into sbc.presence(emp_id, seen_at) values (v_emp, now())
  on conflict (emp_id) do update set seen_at = now() where sbc.presence.seen_at < now() - interval '30 seconds';
  return sbc.ok(sbc.badges(v_emp) || jsonb_build_object(
    'banner', sbc.active_state('sys.banner'), 'cooldown', v_cd));
end $$;

-- ── auth_me: เพิ่มด่าน cooldown + ส่ง banner/cooldown ให้แอป ───────────────────
create or replace function api.auth_me(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; e sbc.employees%rowtype; v_limited boolean; v_cd jsonb;
begin
  v_emp := sbc.session_emp(p_token, true);
  if v_emp is null then return sbc.err('E_SESSION'); end if;
  v_cd := sbc.active_state('sys.cooldown');
  if v_cd is not null and not sbc.bypass_cooldown(v_emp) then
    update sbc.sessions set revoked_at = now() where token_hash = sbc.sha256(p_token) and revoked_at is null;
    return sbc.err('E_COOLDOWN');
  end if;
  select * into e from sbc.employees where emp_id = v_emp;
  select limited into v_limited from sbc.sessions where token_hash = sbc.sha256(p_token);
  return sbc.ok(jsonb_build_object(
    'user', sbc.employee_card(e),
    'must_change', v_limited,
    'perms', coalesce((select jsonb_agg(perm order by perm) from sbc.role_perms where role = e.role), '[]'::jsonb),
    'balance', coalesce((select balance from sbc.point_balances where emp_id = v_emp), 0),
    'banner', sbc.active_state('sys.banner'), 'cooldown', v_cd));
end $$;

-- ── app_info (หน้า login): แนบ banner/cooldown ให้หน้าเข้าสู่ระบบแสดงได้ ───────
create or replace function api.app_info()
returns jsonb language sql stable security definer set search_path = pg_catalog, sbc as $$
  select sbc.ok(jsonb_build_object(
    'settings', coalesce((select jsonb_object_agg(key, value) from sbc.settings where is_public), '{}'::jsonb),
    'messages', coalesce((select jsonb_object_agg(code, jsonb_build_object('th', th, 'en', en)) from sbc.messages), '{}'::jsonb),
    'banner', sbc.active_state('sys.banner'),
    'cooldown', sbc.active_state('sys.cooldown'),
    'server_time', now()))
$$;

-- ── แอดมิน: ใครออนไลน์ (+ แอปเก่า ถ้ายังมีตาราง public.public_sessions) ────────
create or replace function api.adm_online(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_old jsonb := '[]'::jsonb;
begin
  v_emp := sbc.admin_emp(p_token, 'users.view');
  if to_regclass('public.public_sessions') is not null then
    execute $q$
      select coalesce(jsonb_agg(jsonb_build_object('emp_id', s.emp_id, 'name', sbc.display_name(e),
               'dept_th', (select name_th from sbc.departments where id = e.dept_id), 'seen', s.last_seen_at) order by s.last_seen_at desc), '[]'::jsonb)
        from (select distinct on (emp_id) emp_id, last_seen_at from public.public_sessions
               where revoked_at is null and last_seen_at > now() - interval '15 minutes' order by emp_id, last_seen_at desc) s
        left join sbc.employees e on e.emp_id = s.emp_id $q$ into v_old;
  end if;
  return sbc.ok(jsonb_build_object(
    'now', now(),
    'cooldown', sbc.active_state('sys.cooldown'),
    'banner', sbc.active_state('sys.banner'),
    'can_cooldown', sbc.has_perm(v_emp, 'system.cooldown'),
    'people', coalesce((select jsonb_agg(x order by x->>'seen' desc) from (
        select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th,
                 'avatar', sbc.file_url(e.avatar_file, 128),
                 'dept_th', (select name_th from sbc.departments where id = e.dept_id),
                 'role', e.role, 'presence', sbc.presence_of(e.emp_id), 'seen', p.seen_at,
                 'device', case when ua.ua ~* 'mobile|android|iphone|ipad' then 'mobile' else 'desktop' end) x
          from sbc.presence p join sbc.employees e on e.emp_id = p.emp_id
          left join lateral (select user_agent ua from sbc.sessions where emp_id = p.emp_id and revoked_at is null
                              order by last_seen_at desc limit 1) ua on true
         where p.seen_at > now() - interval '15 minutes') t), '[]'::jsonb),
    'online_count', (select count(*) from sbc.presence where seen_at > now() - interval '2 minutes'),
    'away_count',   (select count(*) from sbc.presence where seen_at <= now() - interval '2 minutes' and seen_at > now() - interval '15 minutes'),
    'old', v_old));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── แจ้งเตือนทุกคน (แบนเนอร์นับถอยหลัง) ────────────────────────────────────────
create or replace function api.adm_broadcast(p_token text, p_message text, p_minutes int default 5)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_until timestamptz;
begin
  v_emp := sbc.admin_emp(p_token, 'news.manage');
  if coalesce(btrim(p_message), '') = '' then                                   -- ล้างแบนเนอร์
    perform sbc.put_setting('sys.banner', 'null'::jsonb, 'แบนเนอร์แจ้งเตือนทั้งระบบ');
    return sbc.ok(jsonb_build_object('cleared', true));
  end if;
  v_until := now() + make_interval(mins => greatest(1, least(coalesce(p_minutes, 5), 120)));
  perform sbc.put_setting('sys.banner', jsonb_build_object('message', left(btrim(p_message), 300),
    'until', v_until, 'by', v_emp), 'แบนเนอร์แจ้งเตือนทั้งระบบ');
  perform sbc.log_event(null, 'BROADCAST', null, null, null, jsonb_build_object('message', left(btrim(p_message), 300), 'until', v_until), v_emp, 'admin');
  return sbc.ok(jsonb_build_object('until', v_until));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── Cooldown ปิดระบบ (dev เท่านั้น) ───────────────────────────────────────────
create or replace function api.adm_cooldown_set(p_token text, p_minutes int default 15, p_message text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_until timestamptz; v_kicked int;
begin
  v_emp := sbc.admin_emp(p_token, 'system.cooldown');
  if coalesce(p_minutes, 0) <= 0 then                                           -- เปิดระบบ (ปิด cooldown)
    perform sbc.put_setting('sys.cooldown', 'null'::jsonb, 'ปิดระบบปรับปรุงถึงเวลา');
    perform sbc.log_event(null, 'COOLDOWN_OFF', null, null, null, '{}'::jsonb, v_emp, 'admin');
    return sbc.ok(jsonb_build_object('open', true));
  end if;
  v_until := now() + make_interval(mins => least(p_minutes, 720));
  perform sbc.put_setting('sys.cooldown', jsonb_build_object('until', v_until, 'by', v_emp,
    'message', nullif(left(btrim(coalesce(p_message, '')), 300), '')), 'ปิดระบบปรับปรุงถึงเวลา');
  -- เตะทุกคนที่ไม่ใช่ admin/dev ออกจากระบบ
  update sbc.sessions set revoked_at = now()
   where revoked_at is null and emp_id in (
     select emp_id from sbc.employees where not sbc.bypass_cooldown(emp_id));
  get diagnostics v_kicked = row_count;
  perform sbc.log_event(null, 'COOLDOWN_ON', null, null, null,
    jsonb_build_object('until', v_until, 'minutes', p_minutes, 'kicked', v_kicked), v_emp, 'admin');
  return sbc.ok(jsonb_build_object('until', v_until, 'kicked', v_kicked));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

insert into sbc.migrations(name) values ('017_presence_cooldown') on conflict do nothing;
