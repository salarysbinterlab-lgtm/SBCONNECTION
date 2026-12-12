-- =============================================================================
-- 033_admin_perms.sql — รอบ 9A: สิทธิ์แอดมินรอบสุดท้าย (ผู้ใช้สั่ง 2026-12-12)
-- -----------------------------------------------------------------------------
--   dev = ไอดี 'admin' คนเดียว · ได้ทุกสิทธิ์อัตโนมัติ (รวมสิทธิ์ที่เพิ่มในอนาคต) · บัญชีอื่นที่เป็น dev → admin_it
--   admin (แอดมินทั่วไป): จัดการเนื้อหา/ระบบได้หมด + ดูทุกระบบ (สุขภาพระบบ · ค่าตั้งค่าทั้งหมด ค่าลับถูกปิดบัง)
--     แก้ค่าตั้งค่าได้เฉพาะระดับ 'admin' · แต้มของระบบ (เช็คอิน คำชื่นชม ดาวเด่น) แก้ได้
--   dev เท่านั้น: ปรับแต้มตรง · เปลี่ยนบทบาท · กรอบโปรไฟล์/ลบรูป/ล็อกบัญชีของคนอื่น · ค่าระดับ 'dev' (เข้าสู่ระบบ session SSO เก็บแชท ชื่อแอป เพดานแต้ม)
--   กันแต้มอ้อม (ไม่ใช่ dev):
--     • อนุมัติ/มอบของที่ให้แต้มกับ "ตัวเอง" ไม่ได้ (ภารกิจ ใบเซอร์ เหรียญ คืนแต้มแลกรางวัล) → E_SELF_APPROVE
--     • ตั้งแต้มต่อรายการเกินเพดาน points.content_cap (100) ไม่ได้: ข่าว ภารกิจ เหรียญ โพล อบรม onboarding วงล้อ ดาวเด่น → E_POINTS_CAP
--     ทำที่ชั้นฐานข้อมูล (trigger + add_points) ใช้ได้กับทุกฟังก์ชันแอดมินทั้งเก่าและใหม่
--   ผู้ทำรายการ: sbc.admin_emp() จำ sbc.actor / sbc.actor_role ไว้ในธุรกรรม (set_config local)
--   ฟังก์ชันเก่าที่ต้องเปลี่ยนสิทธิ์ → ตาราง sbc.perm_patches + sbc.apply_perm_patches() (008_grants เรียกทุกครั้งที่ PUSH กันโดนเขียนทับ)
-- =============================================================================

insert into sbc.messages(code, th, en) values
  ('E_SELF_APPROVE', 'อนุมัติหรือมอบแต้มให้ตัวเองไม่ได้ — ให้แอดมินคนอื่นทำ', 'You cannot approve or award points to yourself — ask another admin'),
  ('E_POINTS_CAP',   'แต้มต่อรายการเกินเพดานที่กำหนด', 'Points per item exceed the allowed cap')
on conflict (code) do update set th = excluded.th, en = excluded.en;

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('ROLE_DEMOTE', 'admin', 'ลดสิทธิ์ dev อัตโนมัติ (dev มีได้คนเดียว)', 'Auto-demoted from dev (single dev)', true)
on conflict (code) do nothing;

-- ── dev มีได้แค่ 'admin' ─────────────────────────────────────────────────────────
do $$
declare r record;
begin
  for r in select emp_id from sbc.employees where role = 'dev' and lower(emp_id) <> 'admin' loop
    update sbc.employees set role = 'admin_it', updated_at = now() where emp_id = r.emp_id;
    perform sbc.log_event(r.emp_id, 'ROLE_DEMOTE', null, null, null, jsonb_build_object('from', 'dev', 'to', 'admin_it'), null, 'system');
    raise notice 'ROLE_DEMOTE % dev → admin_it', r.emp_id;
  end loop;
end $$;

create or replace function sbc.employees_dev_guard()
returns trigger language plpgsql set search_path = pg_catalog, sbc as $$
begin
  if new.role = 'dev' and lower(new.emp_id) <> 'admin' then raise exception 'E_FORBIDDEN' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists employees_dev_guard_trg on sbc.employees;
create trigger employees_dev_guard_trg before insert or update of role, emp_id on sbc.employees for each row execute function sbc.employees_dev_guard();

-- ── dev = ทุกสิทธิ์ ─────────────────────────────────────────────────────────────
create or replace function sbc.role_perms_dev_mirror()
returns trigger language plpgsql set search_path = pg_catalog, sbc as $$
begin
  if new.role <> 'dev' then insert into sbc.role_perms(role, perm) values ('dev', new.perm) on conflict do nothing; end if;
  return null;
end $$;
drop trigger if exists role_perms_dev_trg on sbc.role_perms;
create trigger role_perms_dev_trg after insert on sbc.role_perms for each row execute function sbc.role_perms_dev_mirror();

create or replace function sbc.has_perm(p_emp text, p_perm text)
returns boolean language sql stable set search_path = pg_catalog, sbc as $$
  select exists (select 1 from sbc.employees e where e.emp_id = p_emp and e.status = 'active'
                   and (e.role = 'dev' or exists (select 1 from sbc.role_perms rp where rp.role = e.role and rp.perm = p_perm)))
$$;

-- ตรวจสิทธิ์แอดมิน + จำผู้ทำรายการไว้ในธุรกรรม (ใช้กันแต้มอ้อม)
create or replace function sbc.admin_emp(p_token text, p_perm text)
returns text language plpgsql set search_path = pg_catalog, sbc as $$
declare v_emp text; v_role text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then raise exception '%', sbc.session_code(p_token) using errcode = 'P0001'; end if;
  if not sbc.has_perm(v_emp, p_perm) then raise exception 'E_FORBIDDEN' using errcode = 'P0001'; end if;
  select role into v_role from sbc.employees where emp_id = v_emp;
  perform set_config('sbc.actor', v_emp, true);
  perform set_config('sbc.actor_role', coalesce(v_role, ''), true);
  return v_emp;
end $$;

create or replace function sbc.actor_is_dev()
returns boolean language sql stable as $$
  select coalesce(nullif(current_setting('sbc.actor_role', true), ''), 'dev') = 'dev'   -- ไม่มีผู้ทำ (ระบบ/migration) = ไม่จำกัด
$$;

-- ── สิทธิ์ใหม่ / ย้ายสิทธิ์ ─────────────────────────────────────────────────────────
delete from sbc.role_perms where role <> 'dev' and perm in ('users.sensitive', 'points.adjust', 'settings.manage', 'system.cooldown', 'users.role', 'auth.manage');
insert into sbc.role_perms(role, perm) values
  ('admin', 'health.view'), ('admin', 'settings.view'), ('admin', 'settings.edit'),
  ('admin_it', 'settings.view'),
  ('dev', 'users.role'), ('dev', 'users.sensitive'), ('dev', 'points.adjust'), ('dev', 'settings.manage'), ('dev', 'auth.manage'), ('dev', 'system.cooldown')
on conflict do nothing;
insert into sbc.role_perms(role, perm) select 'dev', perm from sbc.role_perms where role <> 'dev' on conflict do nothing;

-- ฟังก์ชันเก่าที่ต้องเปลี่ยนสิทธิ์ (ค้นแทนข้อความในตัวฟังก์ชัน) · 008_grants เรียก apply ทุกครั้ง
create table if not exists sbc.perm_patches (
  fn        text primary key,       -- regprocedure เช่น api.adm_user_set_role(text,text,text)
  from_perm text not null,
  to_perm   text not null
);
revoke all on sbc.perm_patches from public, anon, authenticated;
insert into sbc.perm_patches(fn, from_perm, to_perm) values
  ('api.adm_user_set_role(text,text,text)', 'users.manage', 'users.role'),
  ('api.adm_user_set_frame(text,text,integer)', 'users.manage', 'users.sensitive')
on conflict (fn) do update set from_perm = excluded.from_perm, to_perm = excluded.to_perm;

create or replace function sbc.apply_perm_patches()
returns int language plpgsql set search_path = pg_catalog, sbc as $$
declare p record; d text; n int := 0;
begin
  for p in select * from sbc.perm_patches loop
    if to_regprocedure(p.fn) is null then continue; end if;
    d := pg_get_functiondef(to_regprocedure(p.fn));
    if position(format('admin_emp(p_token, %L)', p.from_perm) in d) > 0 then
      execute replace(d, format('admin_emp(p_token, %L)', p.from_perm), format('admin_emp(p_token, %L)', p.to_perm));
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
select sbc.apply_perm_patches();

-- ── กันแต้มอ้อม ─────────────────────────────────────────────────────────────────
-- เพดานแต้มต่อรายการ (dev ตั้งได้ · แอดมินห้ามเกิน)
insert into sbc.settings(key, value, description, is_public) values
  ('points.content_cap', '100', 'เพดานแต้มต่อรายการที่แอดมินตั้งได้ (ข่าว ภารกิจ เหรียญ โพล อบรม onboarding วงล้อ ดาวเด่น) — dev ตั้งเกินได้', false)
on conflict (key) do nothing;

create or replace function sbc.points_cap_guard()
returns trigger language plpgsql set search_path = pg_catalog, sbc as $$
declare v_cap int := coalesce((sbc.setting('points.content_cap') #>> '{}')::int, 100);
begin
  if sbc.actor_is_dev() then return new; end if;
  if coalesce(new.points, 0) > v_cap and (tg_op = 'INSERT' or new.points is distinct from old.points) then
    raise exception 'E_POINTS_CAP' using errcode = 'P0001';
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['news', 'missions', 'medals', 'polls', 'trainings', 'onboarding_steps', 'wheel_slots', 'monthly_stars'] loop
    if to_regclass('sbc.' || t) is not null then
      execute format('drop trigger if exists points_cap_trg on sbc.%I', t);
      execute format('create trigger points_cap_trg before insert or update of points on sbc.%I for each row execute function sbc.points_cap_guard()', t);
    end if;
  end loop;
end $$;

-- อนุมัติ/มอบให้ตัวเองไม่ได้
create or replace function sbc.self_approve_guard()
returns trigger language plpgsql set search_path = pg_catalog, sbc as $$
begin
  if sbc.actor_is_dev() or new.emp_id is distinct from nullif(current_setting('sbc.actor', true), '') then return new; end if;
  if tg_table_name = 'medal_awards' then
    if coalesce(new.source, '') = 'admin' then raise exception 'E_SELF_APPROVE' using errcode = 'P0001'; end if;
  elsif new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
    raise exception 'E_SELF_APPROVE' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists self_approve_trg on sbc.mission_submissions;
create trigger self_approve_trg before update of status on sbc.mission_submissions for each row execute function sbc.self_approve_guard();
drop trigger if exists self_approve_trg on sbc.certificates;
create trigger self_approve_trg before update of status on sbc.certificates for each row execute function sbc.self_approve_guard();
drop trigger if exists self_approve_trg on sbc.medal_awards;
create trigger self_approve_trg before insert on sbc.medal_awards for each row execute function sbc.self_approve_guard();

-- แต้ม (เขียนทับ 002): แอดมิน (ไม่ใช่ dev) ให้แต้มบวกกับตัวเองผ่านงานแอดมินไม่ได้ (คืนแต้มแลกรางวัล ฯลฯ)
create or replace function sbc.add_points(p_emp text, p_delta integer, p_code text, p_ref_type text default null, p_ref_id text default null,
                                          p_note text default null, p_actor text default null, p_source text default 'app')
returns integer language plpgsql set search_path = pg_catalog, sbc as $$
declare v_bal int;
begin
  if p_delta = 0 then
    select balance into v_bal from sbc.point_balances where emp_id = p_emp;
    return coalesce(v_bal, 0);
  end if;
  if p_delta > 0 and p_source = 'admin' and p_actor is not null and p_actor = p_emp
     and coalesce((select role from sbc.employees where emp_id = p_actor), '') <> 'dev' then
    raise exception 'E_SELF_APPROVE' using errcode = 'P0001';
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

-- ── ค่าตั้งค่า: ระดับ (admin / dev / system) ─────────────────────────────────────────
alter table sbc.settings add column if not exists level text not null default 'dev';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'settings_level_chk') then
    alter table sbc.settings add constraint settings_level_chk check (level in ('admin', 'dev', 'system'));
  end if;
end $$;
-- ค่าใหม่ในอนาคต = dev โดยปริยาย (ปลอดภัยไว้ก่อน) · ระบบเขียนเอง = system · แอดมินแก้ได้ = ระบุชื่อ
update sbc.settings set level = 'system' where key ~ '^(sys|cfg)\.' or key ~ '_hash$' or key ~ '_backfilled$';
update sbc.settings set level = 'admin' where key in ('app.welcome_th', 'app.welcome_en', 'app.servicesit_url', 'bunny.config', 'points.checkin',
  'fire.config', 'game.quiz', 'game.wheel', 'home.hero', 'hr.cert_request_url', 'hr.policy_note', 'onboarding.days',
  'kudos.daily_limit', 'kudos.points', 'medals.enabled', 'stars.reward');

-- ค่าที่มีหน้าแก้เฉพาะ (มีตัวตรวจค่าของมันเอง) → หน้าตั้งค่ากลางให้ดูอย่างเดียว + ลิงก์ไปหน้านั้น
create or replace function sbc.setting_page(p_key text)
returns text language sql immutable as $$
  select case when p_key = 'fire.config' then 'fires' when p_key like 'game.%' then 'games' when p_key = 'home.hero' then 'homepage'
              when p_key like 'hr.%' or p_key = 'onboarding.days' then 'hr'
              when p_key like 'kudos.%' or p_key in ('medals.enabled', 'stars.reward') then 'medals'
              when p_key = 'sys.cooldown' then 'online' when p_key = 'auth.first_password_hash' then 'settings' end
$$;
create or replace function sbc.setting_secret(p_key text)
returns boolean language sql immutable as $$ select p_key ~ '(secret|_hash|token|password)' $$;

-- ดูค่าตั้งค่าทั้งหมด (แอดมินขึ้นไป) · ค่าลับไม่ส่งค่าจริง · editable ตามระดับของคนดู
create or replace function api.adm_settings2(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dev boolean;
begin
  v_emp := sbc.admin_emp(p_token, 'settings.view');
  v_dev := (select role = 'dev' from sbc.employees where emp_id = v_emp);
  return sbc.ok(jsonb_build_object('dev', v_dev, 'items', coalesce((select jsonb_agg(jsonb_build_object(
      'key', s.key, 'level', s.level, 'description', s.description, 'is_public', s.is_public, 'updated_at', s.updated_at,
      'type', jsonb_typeof(s.value), 'secret', sbc.setting_secret(s.key),
      'value', case when sbc.setting_secret(s.key) then null else s.value end,
      'is_set', case when sbc.setting_secret(s.key) then coalesce(s.value #>> '{}', '') <> '' end,
      'page', sbc.setting_page(s.key),
      'editable', s.level <> 'system' and sbc.setting_page(s.key) is null and (s.level = 'admin' and sbc.has_perm(v_emp, 'settings.edit') or v_dev))
      order by s.key) from sbc.settings s), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- บันทึกค่า: ระดับ admin = แอดมินขึ้นไป · ระดับ dev = dev · system/มีหน้าเฉพาะ = ห้าม · ชนิดต้องตรงของเดิม
create or replace function api.adm_setting_save(p_token text, p_key text, p_value jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; s sbc.settings%rowtype; v_dev boolean; k text; v jsonb; n numeric; v_min numeric;
begin
  v_emp := sbc.admin_emp(p_token, 'settings.edit');
  v_dev := (select role = 'dev' from sbc.employees where emp_id = v_emp);
  select * into s from sbc.settings where key = p_key for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if s.level = 'system' or sbc.setting_page(p_key) is not null then return sbc.err('E_FORBIDDEN'); end if;
  if s.level = 'dev' and not v_dev then return sbc.err('E_FORBIDDEN'); end if;
  if p_value is null or jsonb_typeof(p_value) <> jsonb_typeof(s.value) then
    return sbc.err('E_INVALID', jsonb_build_object('expect', jsonb_typeof(s.value)));
  end if;
  -- ตัวเลข: 0..1,000,000 (session/auth ต้อง ≥ 1) · ข้อความ ≤ 2000 · ออบเจกต์: คีย์/ชนิดเดิมเท่านั้น
  if jsonb_typeof(p_value) = 'number' then
    n := (p_value #>> '{}')::numeric;
    v_min := case when p_key ~ '^(session|auth)\.' then 1 else 0 end;
    if n < v_min or n > 1000000 then return sbc.err('E_INVALID', jsonb_build_object('range', true)); end if;
  elsif jsonb_typeof(p_value) = 'string' and char_length(p_value #>> '{}') > 2000 then
    return sbc.err('E_TOO_LONG');
  elsif jsonb_typeof(p_value) = 'object' then
    for k, v in select * from jsonb_each(p_value) loop
      if not s.value ? k or jsonb_typeof(v) <> jsonb_typeof(s.value->k) then return sbc.err('E_INVALID', jsonb_build_object('field', k)); end if;
      if jsonb_typeof(v) = 'number' and ((v #>> '{}')::numeric < 0 or (v #>> '{}')::numeric > 1000000) then return sbc.err('E_INVALID', jsonb_build_object('field', k)); end if;
    end loop;
    p_value := s.value || p_value;
  end if;
  update sbc.settings set value = p_value, updated_at = now() where key = p_key;
  perform sbc.log_event(null, 'SETTING_CHANGE', 'setting', p_key, null,
    jsonb_build_object('before', case when sbc.setting_secret(p_key) then '"***"'::jsonb else s.value end,
                       'after', case when sbc.setting_secret(p_key) then '"***"'::jsonb else p_value end), v_emp, 'admin');
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when invalid_text_representation then return sbc.err('E_INVALID');
end $$;

insert into sbc.migrations(name) values ('033_admin_perms') on conflict do nothing;
