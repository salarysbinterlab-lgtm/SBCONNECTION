-- =====================================================================
-- 078_season_pass_wrapped.sql — V3.5 Phase 3+4 (รวมร้านของแต่งเข้า Season Pass):
--   1) SB Season Pass (Lv.1-100): ทำกิจกรรม 3 อย่าง = 1 เลเวล (ทบเกินไปเวลถัดไปอัตโนมัติ)
--      · เลเวลธรรมดาได้ +1 แต้ม (แอดมินปรับได้) · ทุกเลเวล 10 (10..100) ได้ไอเทมพิเศษลิมิเต็ด
--      · แอดมินเปิด/ปิดและตั้งค่าแต้ม/เกณฑ์แต่ละซีซันได้ (api.adm_seasons / api.adm_season_save)
--   2) ของแต่งโปรไฟล์ที่ปลดล็อก (Title ฉายาใต้ชื่อ, Name FX ชื่อสีไล่เฉด, Frame กรอบลิมิเต็ด)
--   3) SB Wrapped (api.my_wrapped): สรุปสถิติประจำเดือนสไตล์ Spotify พร้อมแชร์ลงแชททีม
-- =====================================================================

create table if not exists sbc.seasons (
  id                bigint generated always as identity primary key,
  code              text not null unique,
  name_th           text not null,
  name_en           text,
  start_at          timestamptz not null,
  end_at            timestamptz not null,
  max_level         int  not null default 100 check (max_level between 10 and 100),
  actions_per_level int  not null default 3   check (actions_per_level between 1 and 20),
  pts_per_level     int  not null default 1   check (pts_per_level between 0 and 500),
  active            boolean not null default true,
  created_at        timestamptz not null default now()
);

create table if not exists sbc.season_items (
  level     int  primary key check (level between 1 and 100),
  kind      text not null check (kind in ('title', 'frame', 'name_fx')),
  code      text not null unique,
  label_th  text not null,
  label_en  text not null,
  icon      text not null default '✨',
  style     text not null default ''
);

create table if not exists sbc.season_claims (
  season_id  bigint not null references sbc.seasons(id) on delete cascade,
  emp_id     text   not null references sbc.employees(emp_id) on delete cascade,
  level      int    not null,
  points     int    not null default 0,
  item_code  text,
  claimed_at timestamptz not null default now(),
  primary key (season_id, emp_id, level)
);

create table if not exists sbc.emp_cosmetics (
  emp_id      text not null references sbc.employees(emp_id) on delete cascade,
  item_code   text not null,
  kind        text not null,
  unlocked_at timestamptz not null default now(),
  primary key (emp_id, item_code)
);

alter table sbc.employees add column if not exists cosmetics jsonb not null default '{}'::jsonb;

insert into sbc.event_types (code, category, label_th, label_en, to_sheet) values
  ('SEASON_CLAIM', 'games', 'รับรางวัล SB Season Pass', 'SB Season Pass reward', false)
on conflict (code) do update set label_th = excluded.label_th, label_en = excluded.label_en;

-- ── 1) ไอเทมพิเศษทุกเลเวล 10 (Lv.10 .. Lv.100) ────────────────────────────────────
insert into sbc.season_items (level, kind, code, label_th, label_en, icon, style) values
  (10,  'title',   't_rising',    'ดาวรุ่ง SB',          'SB Rising Star',    '🌱', 'cos-t-mint'),
  (20,  'name_fx', 'n_aurora',    'ชื่อสีมิ้นต์ออโรร่า', 'Aurora Mint Name',  '🌈', 'nfx-aurora'),
  (30,  'frame',   'f_crystal',   'กรอบคริสตัลมิ้นต์',   'Crystal Mint Frame','💎', 'fr-crystal'),
  (40,  'title',   't_hunter',    'นักล่าภารกิจ',        'Mission Hunter',    '⚡', 'cos-t-gold'),
  (50,  'name_fx', 'n_sunset',    'ชื่อสีซันเซ็ตโกลด์',  'Sunset Gold Name',  '🔥', 'nfx-sunset'),
  (60,  'frame',   'f_royal',     'กรอบทองรอยัล',        'Royal Gold Frame',  '👑', 'fr-royal'),
  (70,  'title',   't_genius',    'อัจฉริยะแห่งแล็บ',    'Lab Genius',        '🧪', 'cos-t-cyber'),
  (80,  'name_fx', 'n_cyber',     'ชื่อสีนีออนไซเบอร์',  'Cyber Neon Name',   '✨', 'nfx-cyber'),
  (90,  'frame',   'f_galaxy',    'กรอบกาแล็กซี',        'Galaxy Holo Frame', '🌌', 'fr-galaxy'),
  (100, 'title',   't_legend',    'ตำนาน SB CARE',       'SB CARE Legend',    '🏆', 'cos-t-legend')
on conflict (level) do update set kind = excluded.kind, code = excluded.code,
  label_th = excluded.label_th, label_en = excluded.label_en, icon = excluded.icon, style = excluded.style;

-- ซีซันเริ่มต้น (ถ้ายังไม่มีซีซันเลย)
insert into sbc.seasons (code, name_th, name_en, start_at, end_at, max_level, actions_per_level, pts_per_level, active)
select 'S1-' || to_char(sbc.today_th(), 'YYYY-MM'),
       'SB Season Pass · ซีซัน 1',
       'SB Season Pass · Season 1',
       date_trunc('month', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok',
       (date_trunc('month', now() at time zone 'Asia/Bangkok') + interval '3 months') at time zone 'Asia/Bangkok',
       100, 3, 1, true
 where not exists (select 1 from sbc.seasons);

-- ── 2) Helper: นับกิจกรรมทั้งหมดของพนักงานในช่วงเวลา (เช็คอิน/ข่าว/ภารกิจ/ชื่นชม/QR/ควิซ/วงล้อ) ──
create or replace function sbc.season_actions(p_emp text, p_from timestamptz, p_to timestamptz)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  with cnt as (
    select
      (select count(*)::int from sbc.checkins where emp_id = p_emp and at >= p_from and at < p_to) as checkins,
      (select count(*)::int from sbc.news_reads where emp_id = p_emp and at >= p_from and at < p_to) as news,
      (select count(*)::int from sbc.mission_submissions where emp_id = p_emp and status = 'approved' and coalesce(reviewed_at, created_at) >= p_from and coalesce(reviewed_at, created_at) < p_to) as missions,
      (select count(*)::int from sbc.kudos where from_emp = p_emp and deleted_at is null and created_at >= p_from and created_at < p_to) as kudos,
      (select count(*)::int from sbc.qr_claims where emp_id = p_emp and claimed_at >= p_from and claimed_at < p_to) as qr,
      (select count(*)::int from sbc.quiz_answers where emp_id = p_emp and at >= p_from and at < p_to) as quiz,
      (select count(*)::int from sbc.wheel_spins where emp_id = p_emp and at >= p_from and at < p_to) as wheel
  )
  select jsonb_build_object(
    'total', checkins + news + missions + kudos + qr + quiz + wheel,
    'checkins', checkins, 'news', news, 'missions', missions,
    'kudos', kudos, 'qr', qr, 'quiz', quiz, 'wheel', wheel
  ) from cnt;
$$;

-- ── 3) ผู้ใช้: ดูสถานะ SB Season Pass ──────────────────────────────────────────────
create or replace function api.season_pass(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; s sbc.seasons%rowtype; v_act jsonb; v_tot int; v_lvl int; v_eq jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  select * into s from sbc.seasons where active order by id desc limit 1;
  select coalesce(cosmetics, '{}'::jsonb) into v_eq from sbc.employees where emp_id = v_emp;

  if not found then
    return sbc.ok(jsonb_build_object(
      'enabled', false,
      'equipped', v_eq,
      'unlocked', coalesce((select jsonb_agg(jsonb_build_object('code', i.code, 'kind', i.kind, 'level', i.level, 'label_th', i.label_th, 'label_en', i.label_en, 'icon', i.icon, 'style', i.style) order by i.level)
                              from sbc.emp_cosmetics ec join sbc.season_items i on i.code = ec.item_code where ec.emp_id = v_emp), '[]'::jsonb)
    ));
  end if;

  v_act := sbc.season_actions(v_emp, s.start_at, s.end_at);
  v_tot := coalesce((v_act->>'total')::int, 0);
  v_lvl := least(s.max_level, v_tot / greatest(1, s.actions_per_level));

  return sbc.ok(jsonb_build_object(
    'enabled', true,
    'season', jsonb_build_object('id', s.id, 'code', s.code, 'name_th', s.name_th, 'name_en', s.name_en,
      'start_at', s.start_at, 'end_at', s.end_at, 'max_level', s.max_level,
      'actions_per_level', s.actions_per_level, 'pts_per_level', s.pts_per_level),
    'actions', v_act,
    'level', v_lvl,
    'in_level', v_tot % greatest(1, s.actions_per_level),
    'claimed', coalesce((select jsonb_agg(level order by level) from sbc.season_claims where season_id = s.id and emp_id = v_emp), '[]'::jsonb),
    'milestones', coalesce((select jsonb_agg(jsonb_build_object('level', level, 'kind', kind, 'code', code, 'label_th', label_th, 'label_en', label_en, 'icon', icon, 'style', style) order by level) from sbc.season_items where level <= s.max_level), '[]'::jsonb),
    'unlocked', coalesce((select jsonb_agg(jsonb_build_object('code', i.code, 'kind', i.kind, 'level', i.level, 'label_th', i.label_th, 'label_en', i.label_en, 'icon', i.icon, 'style', i.style) order by i.level)
                            from sbc.emp_cosmetics ec join sbc.season_items i on i.code = ec.item_code where ec.emp_id = v_emp), '[]'::jsonb),
    'equipped', v_eq
  ));
end $$;

-- ── 4) ผู้ใช้: รับรางวัล Season Pass (p_level = 0 คือรับทั้งหมดที่ปลดล็อกแล้ว) ──────────
create or replace function api.season_claim(p_token text, p_level int default 0)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; s sbc.seasons%rowtype; v_act jsonb; v_lvl int;
        v_lv int; v_pts int := 0; v_cnt int := 0; v_items jsonb := '[]'::jsonb;
        it sbc.season_items%rowtype; v_bal int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into s from sbc.seasons where active order by id desc limit 1;
  if not found then return sbc.err('E_NOT_FOUND'); end if;

  v_act := sbc.season_actions(v_emp, s.start_at, s.end_at);
  v_lvl := least(s.max_level, coalesce((v_act->>'total')::int, 0) / greatest(1, s.actions_per_level));
  if v_lvl < 1 then return sbc.err('E_INVALID'); end if;

  for v_lv in
    select gs from generate_series(
      case when coalesce(p_level, 0) > 0 then p_level else 1 end,
      case when coalesce(p_level, 0) > 0 then least(p_level, v_lvl) else v_lvl end
    ) gs
    where not exists (select 1 from sbc.season_claims where season_id = s.id and emp_id = v_emp and level = gs)
  loop
    select * into it from sbc.season_items where level = v_lv;
    if found then
      insert into sbc.season_claims(season_id, emp_id, level, points, item_code) values (s.id, v_emp, v_lv, 0, it.code) on conflict do nothing;
      if found then
        insert into sbc.emp_cosmetics(emp_id, item_code, kind) values (v_emp, it.code, it.kind) on conflict do nothing;
        v_items := v_items || jsonb_build_array(jsonb_build_object('level', v_lv, 'code', it.code, 'label_th', it.label_th, 'icon', it.icon));
        v_cnt := v_cnt + 1;
      end if;
    else
      insert into sbc.season_claims(season_id, emp_id, level, points) values (s.id, v_emp, v_lv, s.pts_per_level) on conflict do nothing;
      if found then
        v_pts := v_pts + s.pts_per_level;
        v_cnt := v_cnt + 1;
      end if;
    end if;
  end loop;

  if v_cnt = 0 then return sbc.ok(jsonb_build_object('claimed', 0, 'points', 0, 'items', '[]'::jsonb)); end if;
  if v_pts > 0 then
    v_bal := sbc.add_points(v_emp, v_pts, 'SEASON_CLAIM', 'season', s.id::text);
  else
    select balance into v_bal from sbc.point_balances where emp_id = v_emp;
  end if;
  return sbc.ok(jsonb_build_object('claimed', v_cnt, 'points', v_pts, 'items', v_items, 'balance', coalesce(v_bal, 0)));
end $$;

-- ── 5) ผู้ใช้: สวมใส่ / ถอด ฉายา, ชื่อสี, กรอบโปรไฟล์ลิมิเต็ด ──────────────────────────
create or replace function api.cosmetic_equip(p_token text, p_kind text, p_code text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_eq jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if p_kind not in ('title', 'frame', 'name_fx') then return sbc.err('E_INVALID'); end if;

  if coalesce(btrim(p_code), '') <> '' then
    if not exists (select 1 from sbc.emp_cosmetics where emp_id = v_emp and item_code = p_code and kind = p_kind) then
      return sbc.err('E_FORBIDDEN');
    end if;
    update sbc.employees set cosmetics = coalesce(cosmetics, '{}'::jsonb) || jsonb_build_object(p_kind, p_code)
     where emp_id = v_emp returning cosmetics into v_eq;
  else
    update sbc.employees set cosmetics = coalesce(cosmetics, '{}'::jsonb) - p_kind
     where emp_id = v_emp returning cosmetics into v_eq;
  end if;
  return sbc.ok(jsonb_build_object('equipped', coalesce(v_eq, '{}'::jsonb)));
end $$;

-- ── 6) Batch lookup ของแต่งโปรไฟล์ที่สวมใส่อยู่ (ใช้แสดงหน้าแรก/โปรไฟล์/อันดับ/แชท) ────
create or replace function api.cosmetic_map(p_token text, p_emps jsonb default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_ids text[];
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if p_emps is not null and jsonb_typeof(p_emps) = 'array' then
    select coalesce(array_agg(x), '{}') into v_ids from jsonb_array_elements_text(p_emps) x;
  else
    v_ids := array[v_emp];
  end if;
  return sbc.ok(jsonb_build_object(
    'items', coalesce((select jsonb_object_agg(code, jsonb_build_object('kind', kind, 'label_th', label_th, 'label_en', label_en, 'icon', icon, 'style', style)) from sbc.season_items), '{}'::jsonb),
    'users', coalesce((select jsonb_object_agg(e.emp_id, e.cosmetics) from sbc.employees e where e.emp_id = any(v_ids) and e.cosmetics <> '{}'::jsonb), '{}'::jsonb)
  ));
end $$;

-- ── 7) SB Wrapped: สรุปสถิติประจำเดือนสไตล์ Spotify Wrapped ──────────────────────────
create or replace function api.my_wrapped(p_token text, p_month text default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_m text; v_from timestamptz; v_to timestamptz;
        v_act jsonb; v_pts int := 0; v_k_got int := 0; v_best_friend jsonb;
        v_rank int; v_total_emps int; v_top_pct int; v_lvl int := 0;
        s sbc.seasons%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  v_m := case when coalesce(p_month, '') ~ '^\d{4}-\d{2}$' then p_month else to_char(sbc.today_th(), 'YYYY-MM') end;
  v_from := ((v_m || '-01')::timestamp at time zone 'Asia/Bangkok');
  v_to   := (((v_m || '-01')::date + interval '1 month')::timestamp at time zone 'Asia/Bangkok');

  v_act := sbc.season_actions(v_emp, v_from, v_to);
  select coalesce(sum(delta), 0)::int into v_pts from sbc.point_ledger
   where emp_id = v_emp and delta > 0 and created_at >= v_from and created_at < v_to;
  select count(*)::int into v_k_got from sbc.kudos
   where to_emp = v_emp and deleted_at is null and created_at >= v_from and created_at < v_to;

  -- เพื่อนซี้ที่คุย DM บ่อยสุดในเดือนนี้
  select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96), 'msgs', q.n)
    into v_best_friend
    from (
      select case when split_part(room, ':', 2) = v_emp then split_part(room, ':', 3) else split_part(room, ':', 2) end as other_emp,
             count(*)::int as n
        from sbc.chat_messages
       where room like 'dm:%' and (split_part(room, ':', 2) = v_emp or split_part(room, ':', 3) = v_emp)
         and created_at >= v_from and created_at < v_to and deleted_at is null
       group by 1 order by 2 desc limit 1
    ) q join sbc.employees e on e.emp_id = q.other_emp;

  -- อันดับ Top % ของบริษัทจากแต้มสะสมรวม
  select count(*)::int into v_total_emps from sbc.employees where status = 'active';
  select rnk into v_rank from (
    select e.emp_id, rank() over (order by coalesce(b.balance, 0) desc) as rnk
      from sbc.employees e left join sbc.point_balances b on b.emp_id = e.emp_id
     where e.status = 'active'
  ) t where t.emp_id = v_emp;
  v_top_pct := greatest(1, least(100, round(100.0 * coalesce(v_rank, v_total_emps) / greatest(1, v_total_emps))::int));

  select * into s from sbc.seasons where active order by id desc limit 1;
  if found then
    v_lvl := least(s.max_level, coalesce((sbc.season_actions(v_emp, s.start_at, s.end_at)->>'total')::int, 0) / greatest(1, s.actions_per_level));
  end if;

  return sbc.ok(jsonb_build_object(
    'month', v_m,
    'actions', v_act,
    'points_earned', v_pts,
    'kudos_received', v_k_got,
    'best_friend', v_best_friend,
    'season_level', v_lvl,
    'rank', coalesce(v_rank, 1),
    'total_emps', coalesce(v_total_emps, 1),
    'top_pct', v_top_pct
  ));
end $$;

-- ── 8) แอดมิน: จัดการ SB Season Pass (ตั้งค่าแต้ม/เกณฑ์/เปิด-ปิดแต่ละซีซัน) ─────────
create or replace function api.adm_seasons(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_adm text;
begin
  v_adm := sbc.admin_emp(p_token, 'rewards.manage');
  return sbc.ok(jsonb_build_object('items', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'code', s.code, 'name_th', s.name_th, 'name_en', s.name_en,
      'start_at', s.start_at, 'end_at', s.end_at, 'max_level', s.max_level,
      'actions_per_level', s.actions_per_level, 'pts_per_level', s.pts_per_level, 'active', s.active,
      'claims', (select count(*) from sbc.season_claims c where c.season_id = s.id),
      'players', (select count(distinct emp_id) from sbc.season_claims c where c.season_id = s.id)
    ) order by s.id desc)
      from sbc.seasons s
  ), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_season_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; v_id bigint := nullif(p_data->>'id', '')::bigint;
        v_name text := left(btrim(coalesce(p_data->>'name_th', '')), 120);
        v_code text := upper(regexp_replace(coalesce(p_data->>'code', ''), '[^A-Za-z0-9_-]', '', 'g'));
        v_start timestamptz := nullif(p_data->>'start_at', '')::timestamptz;
        v_end   timestamptz := nullif(p_data->>'end_at', '')::timestamptz;
        v_max   int := least(100, greatest(10, coalesce((p_data->>'max_level')::int, 100)));
        v_apl   int := least(20, greatest(1, coalesce((p_data->>'actions_per_level')::int, 3)));
        v_pts   int := least(500, greatest(0, coalesce((p_data->>'pts_per_level')::int, 1)));
        v_act   boolean := coalesce((p_data->>'active')::boolean, false);
begin
  v_adm := sbc.admin_emp(p_token, 'rewards.manage');
  if v_name = '' or v_start is null or v_end is null or v_end <= v_start then return sbc.err('E_INVALID'); end if;
  if v_act then update sbc.seasons set active = false where active and (v_id is null or id <> v_id); end if;

  if v_id is null then
    if v_code = '' then v_code := 'S-' || to_char(now(), 'YYYYMMDD-HH24MI'); end if;
    insert into sbc.seasons(code, name_th, name_en, start_at, end_at, max_level, actions_per_level, pts_per_level, active)
    values (v_code, v_name, left(nullif(btrim(p_data->>'name_en'), ''), 120), v_start, v_end, v_max, v_apl, v_pts, v_act)
    returning id into v_id;
  else
    update sbc.seasons set name_th = v_name, name_en = left(nullif(btrim(p_data->>'name_en'), ''), 120),
      start_at = v_start, end_at = v_end, max_level = v_max, actions_per_level = v_apl, pts_per_level = v_pts, active = v_act
     where id = v_id;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
  end if;
  return sbc.ok(jsonb_build_object('id', v_id));
exception
  when unique_violation then return sbc.err('E_DUPLICATE');
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when invalid_text_representation then return sbc.err('E_INVALID');
end $$;

insert into sbc.migrations(name) values ('078_season_pass_wrapped') on conflict do nothing;
notify pgrst, 'reload schema';
