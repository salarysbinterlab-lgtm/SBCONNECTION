-- =============================================================================
-- 030_bunny.sql — รอบ 6B: น้องกระต่าย SB แต่งตัว (1 ตัวต่อคน)
-- -----------------------------------------------------------------------------
--   4 ช่อง อย่างละ 1 ชิ้น: head (หัว) · top (เสื้อ) · bottom (กางเกง) · acc (เครื่องประดับ)
--   รหัสชิ้น = '<ช่อง>-<ชุด>-<ลำดับ>' เช่น head-1-03 — ภาพวาดอยู่ในหน้าเว็บ (js/core/bunny.js) ฐานข้อมูลเช็กแค่ช่อง + ชุด
--   ปลดล็อก: ชุด 1 ฟรี · ทุก 100 ไฟสะสม (sbc.fire_points รวมทุกคู่ ไม่ลด) ปลดอีกชุด = ช่องละ 10 ชิ้น
--   ข้ามชุดใหม่ → แจ้งเตือน · แอดมินปรับ step/จำนวนชุดได้ (setting bunny.config)
--   เขียนทับในไฟล์นี้: sbc.fire_add_points (028)
-- =============================================================================

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('BUNNY_DRESS',  'app', 'แต่งตัวน้องกระต่าย', 'Dressed the bunny', false),
  ('BUNNY_UNLOCK', 'app', 'ปลดชุดน้องกระต่าย', 'Bunny outfit set unlocked', true)
on conflict (code) do nothing;

do $$ begin
  if sbc.setting('bunny.config') is null then
    perform sbc.put_setting('bunny.config', '{"step":100,"sets":5}'::jsonb, 'น้องกระต่าย: step (ไฟสะสมต่อ 1 ชุด) · sets (จำนวนชุดที่มีภาพในแอป)');
  end if;
end $$;

create table if not exists sbc.bunnies (
  emp_id     text primary key references sbc.employees(emp_id) on update cascade on delete cascade,
  outfit     jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
revoke all on sbc.bunnies from public, anon, authenticated;
grant all on sbc.bunnies to service_role;

create or replace function sbc.bunny_step()
returns int language sql stable set search_path = pg_catalog, sbc as $$
  select greatest(coalesce((sbc.setting('bunny.config')->>'step')::int, 100), 1)
$$;

-- จำนวนชุดที่ปลดแล้วจากไฟสะสม
create or replace function sbc.bunny_sets_for(p_total int)
returns int language sql stable set search_path = pg_catalog, sbc as $$
  select least(1 + greatest(coalesce(p_total, 0), 0) / sbc.bunny_step(), greatest(coalesce((sbc.setting('bunny.config')->>'sets')::int, 5), 1))
$$;

create or replace function sbc.bunny_json(p_emp text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('outfit', coalesce((select outfit from sbc.bunnies where emp_id = p_emp), '{}'::jsonb))
$$;

-- ไฟสะสม (เขียนทับ 028): + แจ้งเตือนเมื่อปลดชุดกระต่ายใหม่
create or replace function sbc.fire_add_points(p_emp text, p_n int)
returns void language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare v_old int; v_new int; s_old int; s_new int;
begin
  select total into v_old from sbc.fire_points where emp_id = p_emp;
  insert into sbc.fire_points(emp_id, total) values (p_emp, p_n)
  on conflict (emp_id) do update set total = sbc.fire_points.total + excluded.total, updated_at = now()
  returning total into v_new;
  s_old := sbc.bunny_sets_for(coalesce(v_old, 0)); s_new := sbc.bunny_sets_for(v_new);
  if s_new > s_old then
    insert into sbc.notifications(emp_id, title, title_en, body, kind, ref_type)
    values (p_emp, '🐰 ปลดชุดน้องกระต่ายใหม่! (ชุดที่ ' || s_new || ')', '🐰 New bunny outfits unlocked! (set ' || s_new || ')',
            'ไฟสะสมครบ ' || v_new || ' ดวง — ได้ของแต่งตัวใหม่ช่องละ 10 ชิ้น ไปแต่งตัวน้องกันเลย', 'system', 'bunny');
    perform sbc.log_event(p_emp, 'BUNNY_UNLOCK', 'bunny', s_new::text, null, jsonb_build_object('fire', v_new));
  end if;
end $$;

-- ข้อมูลกระต่าย (ของตัวเอง หรือของคนอื่นแบบดูอย่างเดียว)
create or replace function api.bunny_get(p_token text, p_emp text default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_who text; v_total int; v_sets int; v_max int := greatest(coalesce((sbc.setting('bunny.config')->>'sets')::int, 5), 1);
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  v_who := coalesce(nullif(p_emp, ''), v_emp);
  if not exists (select 1 from sbc.employees where emp_id = v_who and status = 'active') then return sbc.err('E_NOT_FOUND'); end if;
  v_total := coalesce((select total from sbc.fire_points where emp_id = v_who), 0);
  v_sets := sbc.bunny_sets_for(v_total);
  return sbc.ok(sbc.bunny_json(v_who) || jsonb_build_object('me', v_who = v_emp, 'fire', v_total, 'sets', v_sets, 'max_sets', v_max,
    'step', sbc.bunny_step(), 'next_at', case when v_sets < v_max then v_sets * sbc.bunny_step() end));
end $$;

-- กระต่ายหลายคนพร้อมกัน (หัวห้องแชท/รายการ) · p_emps = ["SB001","SB002"]
create or replace function api.bunnies(p_token text, p_emps jsonb)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if jsonb_typeof(p_emps) <> 'array' or jsonb_array_length(p_emps) > 50 then return sbc.err('E_INVALID'); end if;
  return sbc.ok(coalesce((select jsonb_object_agg(e.emp_id, coalesce(b.outfit, '{}'::jsonb))
                            from sbc.employees e left join sbc.bunnies b on b.emp_id = e.emp_id
                           where e.emp_id in (select x #>> '{}' from jsonb_array_elements(p_emps) x) and e.status = 'active'), '{}'::jsonb));
end $$;

-- แต่งตัว: {head,top,bottom,acc} ค่า = รหัสชิ้น หรือ null (ไม่ใส่) · ต้องเป็นชุดที่ปลดแล้ว
create or replace function api.bunny_set(p_token text, p_outfit jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_sets int; k text; v text; v_clean jsonb := '{}'::jsonb; m text[];
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if jsonb_typeof(p_outfit) <> 'object' then return sbc.err('E_INVALID'); end if;
  v_sets := sbc.bunny_sets_for(coalesce((select total from sbc.fire_points where emp_id = v_emp), 0));
  foreach k in array array['head', 'top', 'bottom', 'acc'] loop
    v := nullif(p_outfit->>k, '');
    if v is null then continue; end if;
    m := regexp_match(v, '^(head|top|bottom|acc)-(\d{1,2})-(\d{1,2})$');
    if m is null or m[1] <> k then return sbc.err('E_INVALID', jsonb_build_object('field', k)); end if;
    if m[2]::int > v_sets then return sbc.err('E_LOCKED', jsonb_build_object('field', k, 'set', m[2]::int)); end if;
    v_clean := v_clean || jsonb_build_object(k, v);
  end loop;
  insert into sbc.bunnies(emp_id, outfit) values (v_emp, v_clean)
  on conflict (emp_id) do update set outfit = excluded.outfit, updated_at = now();
  perform sbc.log_event(v_emp, 'BUNNY_DRESS', 'bunny', null, null, v_clean);
  return sbc.ok(jsonb_build_object('outfit', v_clean));
end $$;

insert into sbc.messages(code, th, en) values ('E_LOCKED', 'ยังไม่ได้ปลดล็อก', 'Not unlocked yet') on conflict (code) do nothing;

insert into sbc.migrations(name) values ('030_bunny') on conflict do nothing;
