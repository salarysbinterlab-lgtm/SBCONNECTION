-- =============================================================================
-- 016_profile_frames.sql — กรอบโปรไฟล์ 11 ขั้นตามอายุงาน + ตำแหน่ง
-- -----------------------------------------------------------------------------
--   ขั้น 1 ทดลองงาน(<3ด) · 2 จูเนียร์ · 3 มิด(3ปี) · 4 ซีเนียร์(5ปี) · 5 ลีด(10ปี)
--        6 ผู้จัดการ · 7 ผู้อำนวยการ/กรรมการ · 8 รองประธาน · 9 C-Level · 10 Exclusive · 11 ประธาน/CEO
--   auto = มากกว่าระหว่าง (อายุงาน) กับ (คำในชื่อตำแหน่ง) · override รายคนเก็บใน employees.extra.frame_tier
--   กรอบตามเหรียญเดิมไม่ทิ้ง: คนมีเหรียญตำนาน frame.legendary=true (หน้าเว็บเสริมประกายให้)
-- =============================================================================

-- ── ขั้นจากอายุงาน (1–5) ──────────────────────────────────────────────────────
create or replace function sbc.frame_tenure(e sbc.employees)
returns int language sql stable set search_path = pg_catalog, sbc as $$
  select case
    when e.start_date is null then 2
    when e.start_date > sbc.today_th() - 90  then 1               -- ทดลองงาน < 3 เดือน
    when e.start_date > sbc.today_th() - 365*3 then 2             -- จูเนียร์ 3 เดือน–3 ปี
    when e.start_date > sbc.today_th() - 365*5 then 3             -- มิด 3–5 ปี
    when e.start_date > sbc.today_th() - 365*10 then 4            -- ซีเนียร์ 5–10 ปี
    else 5 end                                                   -- ลีด 10 ปีขึ้นไป
$$;

-- ── ขั้นจากชื่อตำแหน่ง (0 = ไม่เข้าเกณฑ์, ใช้อายุงาน) ──────────────────────────
create or replace function sbc.frame_position(e sbc.employees)
returns int language sql stable set search_path = pg_catalog, sbc as $$
  select coalesce((
    select case
      when p ~ 'ประธานกรรมการ|กรรมการผู้จัดการ|ประธานเจ้าหน้าที่|ceo|chief exec|^ประธาน' then 9
      when p ~ 'รองประธาน|vice president| vp\M' then 8
      when p ~ 'ผู้อำนวยการ|director|^กรรมการ|กรรมการฝ่าย|กรรมการบริ' then 7
      when p ~ 'ผู้ช่วยผู้จัดการ|ผู้ช่วยผู้บริหาร' then 5                         -- ผู้ช่วย ผจก. = ลีด
      when p ~ 'ผู้จัดการ|manager|ผู้บริหารหน่วยงาน|ผู้บริหารฝ่าย' then 6
      when p ~ 'หัวหน้า|supervisor|หัวหน้าแผนก|หัวหน้าฝ่าย' then 5                 -- หัวหน้า = ลีด
      else 0 end
    from sbc.positions pos, lateral (select lower(coalesce(pos.name_th, '') || ' ' || coalesce(pos.name_en, '')) p) q
    where pos.id = e.position_id), 0)
$$;

-- ── ขั้นสุดท้าย: override (ตั้งรายคน) > มากกว่าของ(อายุงาน, ตำแหน่ง) ───────────
create or replace function sbc.frame_tier(e sbc.employees)
returns int language sql stable set search_path = pg_catalog, sbc as $$
  select greatest(1, least(11, coalesce(
    nullif(e.extra->>'frame_tier', '')::int,
    greatest(sbc.frame_tenure(e), sbc.frame_position(e)))))
$$;

create or replace function sbc.has_legendary(p_emp text)
returns boolean language sql stable set search_path = pg_catalog, sbc as $$
  select exists (select 1 from sbc.medal_awards a join sbc.medals m on m.id = a.medal_id
                  where a.emp_id = p_emp and m.tier = 'legendary')
$$;

-- ── ใส่ frame ลง employee_card (เขียนทับ 002) → S.me / หน้าแรก / แอดมินได้ frame ──
create or replace function sbc.employee_card(e sbc.employees)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object(
    'emp_id', e.emp_id, 'name', sbc.display_name(e),
    'first_th', e.first_th, 'last_th', e.last_th, 'nick_th', e.nick_th,
    'first_en', e.first_en, 'last_en', e.last_en, 'nick_en', e.nick_en,
    'dept_th', d.name_th, 'dept_en', d.name_en, 'pos_th', p.name_th, 'pos_en', p.name_en,
    'role', e.role, 'avatar', sbc.file_url(e.avatar_file, 256),
    'frame', jsonb_build_object('tier', sbc.frame_tier(e), 'legendary', sbc.has_legendary(e.emp_id)))
  from (select 1) x
  left join sbc.departments d on d.id = e.dept_id
  left join sbc.positions   p on p.id = e.position_id
$$;

-- ── ใส่ frame ลง person_card (หน้าเว็บเลือกแสดงเฉพาะรูปใหญ่) ───────────────────
create or replace function sbc.person_card(e sbc.employees)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th, 'nick_en', e.nick_en,
           'avatar', sbc.file_url(e.avatar_file, 128),
           'frame', jsonb_build_object('tier', sbc.frame_tier(e), 'legendary', sbc.has_legendary(e.emp_id)))
$$;

-- ── ตั้งกรอบรายคน (override) / คืนค่าอัตโนมัติ ────────────────────────────────
create or replace function api.adm_user_set_frame(p_token text, p_emp_id text, p_tier int default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; e sbc.employees%rowtype;
begin
  v_emp := sbc.admin_emp(p_token, 'users.manage');
  if p_tier is not null and p_tier not between 1 and 11 then return sbc.err('E_INVALID'); end if;
  select * into e from sbc.employees where emp_id = p_emp_id;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  update sbc.employees set extra = case when p_tier is null then extra - 'frame_tier'
                                        else jsonb_set(coalesce(extra, '{}'::jsonb), '{frame_tier}', to_jsonb(p_tier)) end,
                           updated_at = now() where emp_id = p_emp_id;
  perform sbc.log_event(p_emp_id, 'FRAME_SET', null, null, null, jsonb_build_object('tier', p_tier), v_emp, 'admin');
  select * into e from sbc.employees where emp_id = p_emp_id;
  return sbc.ok(jsonb_build_object('tier', sbc.frame_tier(e), 'override', p_tier,
    'auto', greatest(sbc.frame_tenure(e), sbc.frame_position(e))));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- อ่านกรอบปัจจุบันของคน (ไว้แสดงในหน้าแอดมิน)
create or replace function api.adm_user_frame(p_token text, p_emp_id text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; e sbc.employees%rowtype;
begin
  v_emp := sbc.admin_emp(p_token, 'users.view');
  select * into e from sbc.employees where emp_id = p_emp_id;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  return sbc.ok(jsonb_build_object(
    'tier', sbc.frame_tier(e),
    'auto', greatest(sbc.frame_tenure(e), sbc.frame_position(e)),
    'override', nullif(e.extra->>'frame_tier', '')::int,
    'legendary', sbc.has_legendary(e.emp_id)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('FRAME_SET', 'admin', 'ตั้งกรอบโปรไฟล์', 'Set profile frame', true)
on conflict (code) do nothing;

-- ── seed override คนที่ระบุชื่อ (มีผลเฉพาะรหัสที่มีอยู่จริง) ───────────────────
--   ประธาน ธนิสร รังสิมาวงศ์ = 11 (CEO ใหญ่สุด) · C-Level = 9
update sbc.employees set extra = jsonb_set(coalesce(extra, '{}'::jsonb), '{frame_tier}', to_jsonb(v.tier))
from (values ('147', 11), ('002', 9), ('1605', 9), ('1374', 9), ('622', 9)) v(emp_id, tier)
where sbc.employees.emp_id = v.emp_id;

insert into sbc.migrations(name) values ('016_profile_frames') on conflict do nothing;
