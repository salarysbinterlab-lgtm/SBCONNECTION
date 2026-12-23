-- =====================================================================
-- 115_my_room_3d_catalog.sql — 🧱 My Room 3D Phase 1: แคตตาล็อกสินค้าใช้โมเดล 3D (Kenney CC0) ทั้งหมด
--   1. bunny_ledger รองรับรายการ 'room_refund' + ตารางเก็บประวัติของที่ถูกปลด (room_refund_archive)
--   2. ผูกสินค้าเดิมทุกชิ้นที่มีโมเดลตรงชนิดเข้ากับ asset_meta.m3d (ชื่อแบบใน frontend/js/core/room_models.js) + asset_meta.tint (สีแต่ละส่วน)
--   3. เพิ่มสินค้าหลายสีที่เปิดขายได้ทันที (ห้อง 2.5D ตอนนี้วาดตาม kind/c1/c2 ได้) และชนิดใหม่เฉพาะ 3D
--      (active=false, asset_meta.launch='3d' → เปิดขายพร้อมห้อง 3D ใน Phase 6)
--   4. ปิดการขายสินค้าที่ไม่มีโมเดล 3D ตรงชนิด (ไม่ลบแถวออกจากแคตตาล็อก) แล้ว
--      คืนธนบัตรกระต่าย "ตามที่จ่ายจริง" (ผลรวม shop_buy ในสมุดบัญชี − ที่เคยคืนแล้ว) · ของที่ได้ฟรี/จากรางวัลไม่มีเงินคืน
--      เก็บสำเนาของที่เอาออกจากคลัง/ห้องไว้ใน sbc.room_refund_archive ก่อนลบเสมอ (ย้อนกลับได้)
--      หน้าต่างที่ถูกปลดและกำลังใช้อยู่ → เปลี่ยนเป็น win_classic
--   5. แอดมิน: adm_room_catalog_all ส่ง asset_meta · adm_room_item_save บันทึกโมเดล 3D/สี (m3d · tint · sub) ได้
--   รันซ้ำได้ (idempotent): สินค้าใหม่ใช้ on conflict · การคืนเงินทำเฉพาะของที่ยังอยู่ในคลัง
-- =====================================================================

begin;

-- ── 1) ledger kind + archive ─────────────────────────────────────────────────────
do $$
declare v_def text;
begin
  select pg_get_constraintdef(oid) into v_def
    from pg_constraint
   where conname = 'bunny_ledger_kind_check' and conrelid = 'sbc.bunny_ledger'::regclass;
  if v_def is null then
    alter table sbc.bunny_ledger add constraint bunny_ledger_kind_check check (kind in (
      'game_win', 'game_play', 'streak_bonus', 'shop_buy', 'season_pass', 'admin_grant', 'welcome_bonus', 'room_refund'));
  elsif position('room_refund' in v_def) = 0 then
    alter table sbc.bunny_ledger drop constraint bunny_ledger_kind_check;
    execute 'alter table sbc.bunny_ledger add constraint bunny_ledger_kind_check '
         || regexp_replace(v_def, '\]', ', ''room_refund''::text]');
  end if;
end $$;

create table if not exists sbc.room_refund_archive (
  id         bigint generated always as identity primary key,
  emp_id     text not null,
  item_code  text not null,
  qty        int  not null default 0,
  refund     int  not null default 0,
  placements jsonb not null default '[]'::jsonb,
  note       text,
  created_at timestamptz not null default now()
);
create index if not exists ix_room_refund_archive_emp on sbc.room_refund_archive (emp_id, item_code);
alter table sbc.room_refund_archive enable row level security;
revoke all on sbc.room_refund_archive from anon, authenticated;

-- ปลดสินค้า: ปิดขาย → เก็บสำเนา → เอาออกจากห้อง/คลัง → คืนเงินที่จ่ายจริง (เรียกจาก migration/แอดมินฐานข้อมูลเท่านั้น ไม่เปิดผ่าน API)
create or replace function sbc.room_retire_items(p_codes text[], p_window_fallback text default 'win_classic')
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  r        record;
  v_codes  text[];
  v_paid   int;
  v_pl     jsonb;
  v_bal    int;
  v_rows   int := 0;
  v_people int := 0;
  v_total  int := 0;
  v_orph   int := 0;
begin
  update sbc.room_catalog
     set active = false,
         asset_meta = asset_meta || jsonb_build_object('retired', '3d', 'retired_at', to_char(now(), 'YYYY-MM-DD'))
   where code = any(p_codes) and not protected and not is_starter;

  select coalesce(array_agg(code), '{}') into v_codes
    from sbc.room_catalog where code = any(p_codes) and active = false and asset_meta ? 'retired';

  -- หน้าต่างที่ใช้อยู่ → กลับเป็นแบบเริ่มต้น (จดไว้ใน archive)
  for r in select owner_emp, window_code from sbc.my_rooms where window_code = any(v_codes) loop
    insert into sbc.room_refund_archive (emp_id, item_code, placements, note)
    values (r.owner_emp, r.window_code, jsonb_build_object('equipped_window', true), 'reset equipped window → ' || p_window_fallback);
    update sbc.my_rooms set window_code = p_window_fallback, updated_at = now() where owner_emp = r.owner_emp;
  end loop;

  for r in
    select i.emp_id, i.item_code, i.qty, c.name_th
      from sbc.room_inventory i
      join sbc.room_catalog c on c.code = i.item_code
     where i.item_code = any(v_codes)
     order by i.emp_id, i.item_code
  loop
    select greatest(0,
             coalesce(sum(case when kind = 'shop_buy' and amount < 0 then -amount else 0 end), 0)
           - coalesce(sum(case when kind = 'room_refund' and amount > 0 then amount else 0 end), 0))::int
      into v_paid
      from sbc.bunny_ledger
     where emp_id = r.emp_id and ref_id = r.item_code and kind in ('shop_buy', 'room_refund');

    select coalesce(jsonb_agg(jsonb_build_object('gx', gx, 'gy', gy, 'rot', rot, 'z', z_layer, 'state', state)), '[]'::jsonb)
      into v_pl
      from sbc.room_placements where owner_emp = r.emp_id and item_code = r.item_code;

    insert into sbc.room_refund_archive (emp_id, item_code, qty, refund, placements, note)
    values (r.emp_id, r.item_code, r.qty, v_paid, v_pl, 'retired for 3D catalog');

    delete from sbc.room_placements where owner_emp = r.emp_id and item_code = r.item_code;
    delete from sbc.room_inventory  where emp_id = r.emp_id and item_code = r.item_code;

    if v_paid > 0 then
      insert into sbc.bunny_wallets (emp_id) values (r.emp_id) on conflict (emp_id) do nothing;
      update sbc.bunny_wallets
         set balance = balance + v_paid, total_spent = greatest(0, total_spent - v_paid), updated_at = now()
       where emp_id = r.emp_id
      returning balance into v_bal;
      insert into sbc.bunny_ledger (emp_id, amount, balance_after, kind, ref_id, note)
      values (r.emp_id, v_paid, v_bal, 'room_refund', r.item_code, left('คืนเงิน: ' || r.name_th || ' (ย้ายบ้านเป็นโมเดล 3D)', 200));
      v_total := v_total + v_paid;
      v_people := v_people + 1;
    end if;
    v_rows := v_rows + 1;
  end loop;

  -- ของที่วางในห้องแต่ไม่มีในคลัง (ข้อมูลกำพร้า) → เก็บสำเนาแล้วเอาออก
  with gone as (
    delete from sbc.room_placements where item_code = any(v_codes)
    returning owner_emp, item_code, gx, gy, rot, z_layer, state
  )
  insert into sbc.room_refund_archive (emp_id, item_code, placements, note)
  select owner_emp, item_code, jsonb_agg(jsonb_build_object('gx', gx, 'gy', gy, 'rot', rot, 'z', z_layer, 'state', state)), 'orphan placement'
    from gone group by owner_emp, item_code;
  get diagnostics v_orph = row_count;

  return jsonb_build_object('retired', coalesce(array_length(v_codes, 1), 0), 'inventory_rows', v_rows,
                            'refund_rows', v_people, 'refund_total', v_total, 'orphan_groups', v_orph);
end $$;
revoke all on function sbc.room_retire_items(text[], text) from public, anon, authenticated;

-- ── แอดมิน: รายการสินค้าทั้งหมด (+asset_meta) ─────────────────────────────────────────
create or replace function api.adm_room_catalog_all(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; v_items jsonb;
begin
  v_adm := sbc.admin_emp(p_token, 'rewards.manage');
  if v_adm is null then return sbc.err('E_FORBIDDEN'); end if;
  select coalesce(jsonb_agg(row_to_json(c)::jsonb), '[]'::jsonb) into v_items
  from (
    select code, category, name_th, name_en, price, grid_w, grid_h, walkable, rotatable, wall_only, interact,
           is_starter, protected, sort_order, active, asset_meta
      from sbc.room_catalog order by sort_order asc, code asc
  ) c;
  return sbc.ok(jsonb_build_object('items', v_items));
end $$;

-- ── แอดมิน: บันทึกสินค้า (+โมเดล 3D/สี) ─────────────────────────────────────────────
--   asset_meta ที่รับจากแอดมิน: เฉพาะคีย์ m3d · tint · sub · launch (+ kind/c1/c2/style/frame ตอนสร้างใหม่)
--   ขนาด grid ตั้งได้ตอนสร้างเท่านั้น (กันของที่วางในห้องแล้วทับกัน)
create or replace function api.adm_room_item_save(p_token text, p_item jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_adm  text;
  v_code text := lower(regexp_replace(btrim(coalesce(p_item->>'code', '')), '[^a-z0-9_]', '', 'g'));
  v_cat  text := lower(btrim(coalesce(p_item->>'category', 'furniture')));
  v_in   jsonb := case when jsonb_typeof(p_item->'asset_meta') = 'object' then p_item->'asset_meta' else '{}'::jsonb end;
  v_meta jsonb := '{}'::jsonb;
  v_old  sbc.room_catalog%rowtype;
  k      text;
begin
  v_adm := sbc.admin_emp(p_token, 'games.manage');
  if v_adm is null then return sbc.err('E_FORBIDDEN'); end if;
  if v_code = '' or length(v_code) > 48 then return sbc.err('E_INVALID'); end if;

  foreach k in array array['m3d', 'tint', 'sub', 'launch', 'kind', 'c1', 'c2', 'c3', 'style', 'frame', 'step'] loop
    if v_in ? k then v_meta := v_meta || jsonb_build_object(k, v_in->k); end if;
  end loop;
  if v_meta ? 'm3d' and (jsonb_typeof(v_meta->'m3d') <> 'string' or (v_meta->>'m3d') !~ '^[a-z0-9_]{2,40}$') then return sbc.err('E_INVALID'); end if;
  if v_meta ? 'tint' and jsonb_typeof(v_meta->'tint') <> 'object' then return sbc.err('E_INVALID'); end if;

  select * into v_old from sbc.room_catalog where code = v_code;
  if found then
    update sbc.room_catalog set
      name_th    = coalesce(nullif(btrim(p_item->>'name_th'), ''), v_old.name_th),
      name_en    = coalesce(nullif(btrim(p_item->>'name_en'), ''), v_old.name_en),
      price      = greatest(0, coalesce((p_item->>'price')::int, v_old.price)),
      active     = coalesce((p_item->>'active')::boolean, v_old.active),
      sort_order = coalesce((p_item->>'sort_order')::int, v_old.sort_order),
      asset_meta = v_old.asset_meta || (v_meta - 'kind' - 'c1' - 'c2' - 'c3' - 'style' - 'frame' - 'step')
     where code = v_code;
  else
    insert into sbc.room_catalog (
      code, category, name_th, name_en, price, grid_w, grid_h,
      walkable, rotatable, wall_only, interact, asset_meta, sort_order, active
    ) values (
      v_code, v_cat,
      coalesce(nullif(btrim(p_item->>'name_th'), ''), v_code),
      coalesce(nullif(btrim(p_item->>'name_en'), ''), v_code),
      greatest(0, coalesce((p_item->>'price')::int, 100)),
      least(4, greatest(1, coalesce((p_item->>'grid_w')::int, 1))),
      least(4, greatest(1, coalesce((p_item->>'grid_h')::int, 1))),
      coalesce((p_item->>'walkable')::boolean, false),
      coalesce((p_item->>'rotatable')::boolean, true),
      coalesce((p_item->>'wall_only')::boolean, false),
      nullif(btrim(coalesce(p_item->>'interact', '')), ''),
      v_meta,
      coalesce((p_item->>'sort_order')::int, 100),
      coalesce((p_item->>'active')::boolean, true)
    );
  end if;

  perform sbc.log_event(v_adm, 'BUCKS_ADMIN', 'room_catalog', v_code, null,
    jsonb_build_object('price', (p_item->>'price')::int, 'm3d', v_meta->>'m3d'));
  return sbc.ok(jsonb_build_object('saved', true, 'code', v_code));
end $$;

-- ── 2) ผูกสินค้าเดิมเข้ากับโมเดล 3D (asset_meta.m3d + tint) ─────────────────────────────
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"wardrobe","tint":{"wood":"#d4a373"}}'::jsonb where code = 'furn_wardrobe_main';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"bed_double","tint":{"wood":"#f3caa7","sheet":"#fcffff","fabric":"#f8a29d"}}'::jsonb where code = 'furn_bed_basic';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"bed_double","tint":{"wood":"#f4f1ea","sheet":"#fdf2f8","fabric":"#c4b5fd"}}'::jsonb where code = 'furn_bed_pastel';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"bed_double","tint":{"wood":"#3f3f46","sheet":"#1f2937","fabric":"#14b8a6"}}'::jsonb where code = 'furn_bed_neon';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"bed_bunk","tint":{"wood":"#a16207","fabric":"#8ec5ff"}}'::jsonb where code = 'furn_bunk_bed';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"nightstand","tint":{"wood":"#92400e","shade":"#fde68a"}}'::jsonb where code = 'furn_nightstand';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"dresser","tint":{"wood":"#b45309"}}'::jsonb where code = 'furn_dresser';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"vanity","tint":{"wood":"#fbcfe8","shade":"#fff5c8"}}'::jsonb where code = 'furn_vanity';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"side_table","tint":{"wood":"#f3caa7"}}'::jsonb where code = 'furn_table_basic';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"chair_wood","tint":{"wood":"#f3caa7"}}'::jsonb where code = 'furn_chair_basic';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"sofa_lounge","tint":{"fabric":"#f3e7d3","wood":"#d4a373"}}'::jsonb where code = 'furn_sofa_cream';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"sofa_design","tint":{"fabric":"#7fd8be","metal":"#dee9ec"}}'::jsonb where code = 'furn_sofa_mint';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"sofa_lounge","tint":{"fabric":"#f9a8d4","wood":"#f4f1ea"}}'::jsonb where code = 'furn_sofa_pink';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"armchair","tint":{"fabric":"#7c3aed","wood":"#8b5e3c"}}'::jsonb where code = 'furn_armchair';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"pouf","tint":{"fabric":"#f472b6","wood":"#f4f1ea"}}'::jsonb where code = 'furn_beanbag';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"table_coffee_glass","tint":{"glass":"#bae6fd"}}'::jsonb where code = 'furn_coffee_table';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"tv_retro","tint":{"wood":"#a16207"}}'::jsonb where code = 'furn_tv_retro';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"tv_modern","tint":{"wood":"#3f3f46"}}'::jsonb where code = 'furn_tv_4k';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"kitchen_set","tint":{"wood":"#7fd8be","wood2":"#5fb79c"}}'::jsonb where code = 'furn_kitchen_set';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"kitchen_island","tint":{"wood":"#f1f5f9","wood2":"#0f766e"}}'::jsonb where code = 'furn_kitchen_island';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"stove","tint":{"metal":"#e2e8f0"}}'::jsonb where code = 'furn_stove';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"fridge","tint":{"metal":"#a7f3d0"}}'::jsonb where code = 'furn_fridge';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"coffee_bar","tint":{"wood":"#8b5e3c","wood2":"#6b4226"}}'::jsonb where code = 'furn_coffee_bar';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"dining_4","tint":{"wood":"#b45309","fabric":"#fef3c7"}}'::jsonb where code = 'furn_dining_set';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"desk_study","tint":{"wood":"#a16207","shade":"#fde68a"}}'::jsonb where code = 'furn_desk_study';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"desk_pc","tint":{"wood":"#27272a","dark":"#111827"}}'::jsonb where code = 'furn_pc_gaming';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"chair_office","tint":{"fabric":"#1e293b","metal":"#94a3b8"}}'::jsonb where code = 'furn_office_chair';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"chair_office","tint":{"fabric":"#ef4444","metal":"#27272a"}}'::jsonb where code = 'furn_gaming_chair';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"bookshelf","tint":{"wood":"#8b5e3c"}}'::jsonb where code = 'furn_bookshelf';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"bathtub","tint":{}}'::jsonb where code = 'furn_bathtub';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"bath_sink","tint":{"wood":"#d4af37"}}'::jsonb where code = 'furn_bath_sink';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"shower","tint":{}}'::jsonb where code = 'furn_shower';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"lamp_floor_round","tint":{"shade":"#fde68a"}}'::jsonb where code = 'decor_lamp_warm';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"lamp_table_square","tint":{"shade":"#fdba74","wood":"#8b5e3c"}}'::jsonb where code = 'light_lantern';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"plant_potted","tint":{}}'::jsonb where code = 'decor_plant_basic';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"plant_big","tint":{"plant":"#2f9e6e"}}'::jsonb where code = 'decor_monstera';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"plant_tree","tint":{"plant":"#84cc16","wood":"#f5f5f4"}}'::jsonb where code = 'plant_lemon_tree';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"plant_small_a","tint":{"plant":"#4ade80"}}'::jsonb where code = 'plant_cactus';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"plant_small_b","tint":{"plant":"#166534","wood":"#8b5e3c"}}'::jsonb where code = 'plant_bonsai';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"plant_small_c","tint":{"plant":"#fcd34d"}}'::jsonb where code = 'plant_sunflower';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"plant_small_c","tint":{"plant":"#f472b6","wood":"#fde68a"}}'::jsonb where code = 'plant_tulips';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"plant_shelf","tint":{"plant":"#86efac","wood":"#f3caa7"}}'::jsonb where code = 'plant_succulents';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"rug_mat","tint":{"wood":"#d6a86a"}}'::jsonb where code = 'rug_welcome';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"rug_round","tint":{"fabric":"#ccfbf1","fabric2":"#14b8a6"}}'::jsonb where code = 'rug_bunny_sb';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"rug_square","tint":{"fabric":"#e2e8f0","fabric2":"#64748b"}}'::jsonb where code = 'rug_checker';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"rug_rounded","tint":{"fabric":"#e0f2fe","fabric2":"#bae6fd"}}'::jsonb where code = 'rug_cloud';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"rug_rect","tint":{"fabric":"#dc2626","fabric2":"#fbbf24"}}'::jsonb where code = 'rug_cozy_red';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"rug_rect","tint":{"fabric":"#312e81","fabric2":"#a78bfa"}}'::jsonb where code = 'rug_galaxy';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"rug_round","tint":{"fabric":"#fbcfe8","fabric2":"#ec4899"}}'::jsonb where code = 'rug_heart';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"gift_pile","tint":{"wood":"#ef4444","wood2":"#22c55e"}}'::jsonb where code = 'decor_gift_pile';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"wall_mirror","tint":{"wood":"#d4af37"}}'::jsonb where code = 'wall_mirror';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"wall_shelf","tint":{"wood":"#d4a373","wood2":"#8b5e3c"}}'::jsonb where code = 'wall_shelf_books';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"bunny_plush","tint":{"fur":"#ffffff"}}'::jsonb where code = 'decor_bunny_plush';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"floor"}'::jsonb where category = 'floor';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"wall"}'::jsonb where category = 'wall';
update sbc.room_catalog set asset_meta = asset_meta || '{"m3d":"window"}'::jsonb where category = 'window';

-- ── 3) สินค้าใหม่หลายสี (เปิดขายทันที) + ชนิดใหม่เฉพาะ 3D (เก็บไว้ เปิดพร้อมห้อง 3D) ─────────────
insert into sbc.room_catalog (code, category, name_th, name_en, price, grid_w, grid_h, walkable, rotatable, wall_only, interact, is_starter, protected, asset_meta, sort_order, active) values
  ('furn_sofa_rose', 'furniture', 'โซฟาเลานจ์สีชมพูกุหลาบ', 'Rose Lounge Sofa', 300, 2, 1, false, true, false, 'sit', false, false, '{"c1":"#f8a29d","c2":"#d4a373","m3d":"sofa_lounge","tint":{"fabric":"#f8a29d","wood":"#d4a373"},"kind":"sofa","sub":"living"}'::jsonb, 401, true),
  ('furn_sofa_sky', 'furniture', 'โซฟาเลานจ์สีฟ้าใส', 'Sky Lounge Sofa', 300, 2, 1, false, true, false, 'sit', false, false, '{"c1":"#8ec5ff","c2":"#f4f1ea","m3d":"sofa_lounge","tint":{"fabric":"#8ec5ff","wood":"#f4f1ea"},"kind":"sofa","sub":"living"}'::jsonb, 402, true),
  ('furn_sofa_sun', 'furniture', 'โซฟาเลานจ์สีเหลืองทานตะวัน', 'Sun Lounge Sofa', 300, 2, 1, false, true, false, 'sit', false, false, '{"c1":"#fcd34d","c2":"#d4a373","m3d":"sofa_lounge","tint":{"fabric":"#fcd34d","wood":"#d4a373"},"kind":"sofa","sub":"living"}'::jsonb, 403, true),
  ('furn_sofa_sage', 'furniture', 'โซฟาเลานจ์สีเขียวเสจ', 'Sage Lounge Sofa', 300, 2, 1, false, true, false, 'sit', false, false, '{"c1":"#a3b18a","c2":"#8b5e3c","m3d":"sofa_lounge","tint":{"fabric":"#a3b18a","wood":"#8b5e3c"},"kind":"sofa","sub":"living"}'::jsonb, 404, true),
  ('furn_sofa_navy', 'furniture', 'โซฟาเลานจ์สีกรมท่า', 'Navy Lounge Sofa', 300, 2, 1, false, true, false, 'sit', false, false, '{"c1":"#3b4a6b","c2":"#8b5e3c","m3d":"sofa_lounge","tint":{"fabric":"#3b4a6b","wood":"#8b5e3c"},"kind":"sofa","sub":"living"}'::jsonb, 405, true),
  ('furn_sofa_lavender', 'furniture', 'โซฟาเลานจ์สีลาเวนเดอร์', 'Lavender Lounge Sofa', 300, 2, 1, false, true, false, 'sit', false, false, '{"c1":"#c4b5fd","c2":"#f4f1ea","m3d":"sofa_lounge","tint":{"fabric":"#c4b5fd","wood":"#f4f1ea"},"kind":"sofa","sub":"living"}'::jsonb, 406, true),
  ('furn_sofa_charcoal', 'furniture', 'โซฟาเลานจ์สีเทาถ่าน', 'Charcoal Lounge Sofa', 300, 2, 1, false, true, false, 'sit', false, false, '{"c1":"#4b5563","c2":"#3f3f46","m3d":"sofa_lounge","tint":{"fabric":"#4b5563","wood":"#3f3f46"},"kind":"sofa","sub":"living"}'::jsonb, 407, true),
  ('furn_sofa_coral', 'furniture', 'โซฟาเลานจ์สีปะการัง', 'Coral Lounge Sofa', 300, 2, 1, false, true, false, 'sit', false, false, '{"c1":"#fb7185","c2":"#f3caa7","m3d":"sofa_lounge","tint":{"fabric":"#fb7185","wood":"#f3caa7"},"kind":"sofa","sub":"living"}'::jsonb, 408, true),
  ('furn_sofa_design_sky', 'furniture', 'โซฟาดีไซน์ยาวสีฟ้าใส', 'Sky Design Sofa', 480, 3, 1, false, true, false, 'sit', false, false, '{"c1":"#8ec5ff","c2":"#dee9ec","m3d":"sofa_design","tint":{"fabric":"#8ec5ff"},"kind":"sofa","sub":"living"}'::jsonb, 409, true),
  ('furn_sofa_design_lavender', 'furniture', 'โซฟาดีไซน์ยาวสีลาเวนเดอร์', 'Lavender Design Sofa', 480, 3, 1, false, true, false, 'sit', false, false, '{"c1":"#c4b5fd","c2":"#dee9ec","m3d":"sofa_design","tint":{"fabric":"#c4b5fd"},"kind":"sofa","sub":"living"}'::jsonb, 410, true),
  ('furn_sofa_design_coral', 'furniture', 'โซฟาดีไซน์ยาวสีปะการัง', 'Coral Design Sofa', 480, 3, 1, false, true, false, 'sit', false, false, '{"c1":"#fb7185","c2":"#dee9ec","m3d":"sofa_design","tint":{"fabric":"#fb7185"},"kind":"sofa","sub":"living"}'::jsonb, 411, true),
  ('furn_sofa_design_charcoal', 'furniture', 'โซฟาดีไซน์ยาวสีเทาถ่าน', 'Charcoal Design Sofa', 480, 3, 1, false, true, false, 'sit', false, false, '{"c1":"#4b5563","c2":"#dee9ec","m3d":"sofa_design","tint":{"fabric":"#4b5563"},"kind":"sofa","sub":"living"}'::jsonb, 412, true),
  ('furn_sofa_design_sun', 'furniture', 'โซฟาดีไซน์ยาวสีเหลืองทานตะวัน', 'Sun Design Sofa', 480, 3, 1, false, true, false, 'sit', false, false, '{"c1":"#fcd34d","c2":"#dee9ec","m3d":"sofa_design","tint":{"fabric":"#fcd34d"},"kind":"sofa","sub":"living"}'::jsonb, 413, true),
  ('furn_armchair_mint', 'furniture', 'อาร์มแชร์สีมิ้นต์', 'Mint Armchair', 240, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#7fd8be","c2":"#d4a373","m3d":"armchair","tint":{"fabric":"#7fd8be","wood":"#d4a373"},"kind":"armchair","sub":"living"}'::jsonb, 414, true),
  ('furn_armchair_sun', 'furniture', 'อาร์มแชร์สีเหลืองทานตะวัน', 'Sun Armchair', 240, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#fcd34d","c2":"#8b5e3c","m3d":"armchair","tint":{"fabric":"#fcd34d","wood":"#8b5e3c"},"kind":"armchair","sub":"living"}'::jsonb, 415, true),
  ('furn_armchair_rose', 'furniture', 'อาร์มแชร์สีชมพูกุหลาบ', 'Rose Armchair', 240, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#f8a29d","c2":"#f4f1ea","m3d":"armchair","tint":{"fabric":"#f8a29d","wood":"#f4f1ea"},"kind":"armchair","sub":"living"}'::jsonb, 416, true),
  ('furn_armchair_navy', 'furniture', 'อาร์มแชร์สีกรมท่า', 'Navy Armchair', 240, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#3b4a6b","c2":"#d4a373","m3d":"armchair","tint":{"fabric":"#3b4a6b","wood":"#d4a373"},"kind":"armchair","sub":"living"}'::jsonb, 417, true),
  ('furn_armchair_sage', 'furniture', 'อาร์มแชร์สีเขียวเสจ', 'Sage Armchair', 240, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#a3b18a","c2":"#f3caa7","m3d":"armchair","tint":{"fabric":"#a3b18a","wood":"#f3caa7"},"kind":"armchair","sub":"living"}'::jsonb, 418, true),
  ('furn_armchair_peach', 'furniture', 'อาร์มแชร์สีพีช', 'Peach Armchair', 240, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#fdba8c","c2":"#8b5e3c","m3d":"armchair","tint":{"fabric":"#fdba8c","wood":"#8b5e3c"},"kind":"armchair","sub":"living"}'::jsonb, 419, true),
  ('furn_pouf_mint', 'furniture', 'ปูฟนั่งเล่นสีมิ้นต์', 'Mint Pouf', 160, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#7fd8be","c2":"#f3e7d3","m3d":"pouf","tint":{"fabric":"#7fd8be","wood":"#f4f1ea"},"kind":"beanbag","sub":"living"}'::jsonb, 420, true),
  ('furn_pouf_sky', 'furniture', 'ปูฟนั่งเล่นสีฟ้าใส', 'Sky Pouf', 160, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#8ec5ff","c2":"#f3e7d3","m3d":"pouf","tint":{"fabric":"#8ec5ff","wood":"#f4f1ea"},"kind":"beanbag","sub":"living"}'::jsonb, 421, true),
  ('furn_pouf_sun', 'furniture', 'ปูฟนั่งเล่นสีเหลืองทานตะวัน', 'Sun Pouf', 160, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#fcd34d","c2":"#f3e7d3","m3d":"pouf","tint":{"fabric":"#fcd34d","wood":"#f4f1ea"},"kind":"beanbag","sub":"living"}'::jsonb, 422, true),
  ('furn_pouf_lavender', 'furniture', 'ปูฟนั่งเล่นสีลาเวนเดอร์', 'Lavender Pouf', 160, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#c4b5fd","c2":"#f3e7d3","m3d":"pouf","tint":{"fabric":"#c4b5fd","wood":"#f4f1ea"},"kind":"beanbag","sub":"living"}'::jsonb, 423, true),
  ('furn_pouf_charcoal', 'furniture', 'ปูฟนั่งเล่นสีเทาถ่าน', 'Charcoal Pouf', 160, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#4b5563","c2":"#f3e7d3","m3d":"pouf","tint":{"fabric":"#4b5563","wood":"#f4f1ea"},"kind":"beanbag","sub":"living"}'::jsonb, 424, true),
  ('furn_chair_oak', 'furniture', 'เก้าอี้ไม้โอ๊ค', 'Oak Wooden Chair', 90, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#d4a373","c2":"#d4a373","m3d":"chair_wood","tint":{"wood":"#d4a373"},"kind":"chair","sub":"living"}'::jsonb, 425, true),
  ('furn_chair_walnut', 'furniture', 'เก้าอี้ไม้วอลนัท', 'Walnut Wooden Chair', 90, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#8b5e3c","c2":"#8b5e3c","m3d":"chair_wood","tint":{"wood":"#8b5e3c"},"kind":"chair","sub":"living"}'::jsonb, 426, true),
  ('furn_chair_birch', 'furniture', 'เก้าอี้ไม้เบิร์ช', 'Birch Wooden Chair', 90, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#f4f1ea","c2":"#f4f1ea","m3d":"chair_wood","tint":{"wood":"#f4f1ea"},"kind":"chair","sub":"living"}'::jsonb, 427, true),
  ('furn_chair_ebony', 'furniture', 'เก้าอี้ไม้ดำ', 'Ebony Wooden Chair', 90, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#3f3f46","c2":"#3f3f46","m3d":"chair_wood","tint":{"wood":"#3f3f46"},"kind":"chair","sub":"living"}'::jsonb, 428, true),
  ('furn_chair_cushion_rose', 'furniture', 'เก้าอี้เบาะนุ่มสีชมพูกุหลาบ', 'Rose Cushion Chair', 130, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#f3caa7","c2":"#f8a29d","m3d":"chair_cushion","tint":{"wood":"#f3caa7","fabric":"#f8a29d"},"kind":"chair","sub":"living"}'::jsonb, 429, true),
  ('furn_chair_cushion_sky', 'furniture', 'เก้าอี้เบาะนุ่มสีฟ้าใส', 'Sky Cushion Chair', 130, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#d4a373","c2":"#8ec5ff","m3d":"chair_cushion","tint":{"wood":"#d4a373","fabric":"#8ec5ff"},"kind":"chair","sub":"living"}'::jsonb, 430, true),
  ('furn_chair_cushion_mint', 'furniture', 'เก้าอี้เบาะนุ่มสีมิ้นต์', 'Mint Cushion Chair', 130, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#f4f1ea","c2":"#7fd8be","m3d":"chair_cushion","tint":{"wood":"#f4f1ea","fabric":"#7fd8be"},"kind":"chair","sub":"living"}'::jsonb, 431, true),
  ('furn_chair_cushion_sun', 'furniture', 'เก้าอี้เบาะนุ่มสีเหลืองทานตะวัน', 'Sun Cushion Chair', 130, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#8b5e3c","c2":"#fcd34d","m3d":"chair_cushion","tint":{"wood":"#8b5e3c","fabric":"#fcd34d"},"kind":"chair","sub":"living"}'::jsonb, 432, true),
  ('furn_chair_cushion_navy', 'furniture', 'เก้าอี้เบาะนุ่มสีกรมท่า', 'Navy Cushion Chair', 130, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#3f3f46","c2":"#3b4a6b","m3d":"chair_cushion","tint":{"wood":"#3f3f46","fabric":"#3b4a6b"},"kind":"chair","sub":"living"}'::jsonb, 433, true),
  ('furn_chair_modern_sky', 'furniture', 'เก้าอี้โมเดิร์นสีฟ้าใส', 'Sky Modern Chair', 150, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#dee9ec","c2":"#8ec5ff","m3d":"chair_modern","tint":{"fabric":"#8ec5ff"},"kind":"chair","sub":"office"}'::jsonb, 434, true),
  ('furn_chair_modern_mint', 'furniture', 'เก้าอี้โมเดิร์นสีมิ้นต์', 'Mint Modern Chair', 150, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#dee9ec","c2":"#7fd8be","m3d":"chair_modern","tint":{"fabric":"#7fd8be"},"kind":"chair","sub":"office"}'::jsonb, 435, true),
  ('furn_chair_modern_coral', 'furniture', 'เก้าอี้โมเดิร์นสีปะการัง', 'Coral Modern Chair', 150, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#dee9ec","c2":"#fb7185","m3d":"chair_modern","tint":{"fabric":"#fb7185"},"kind":"chair","sub":"office"}'::jsonb, 436, true),
  ('furn_chair_modern_black', 'furniture', 'เก้าอี้โมเดิร์นสีดำ', 'Black Modern Chair', 150, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#dee9ec","c2":"#27272a","m3d":"chair_modern","tint":{"fabric":"#27272a"},"kind":"chair","sub":"office"}'::jsonb, 437, true),
  ('furn_office_chair_mint', 'furniture', 'เก้าอี้สำนักงานสีมิ้นต์', 'Mint Office Chair', 180, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#1e293b","c2":"#7fd8be","m3d":"chair_office","tint":{"fabric":"#7fd8be"},"kind":"office_chair","sub":"office"}'::jsonb, 438, true),
  ('furn_office_chair_lavender', 'furniture', 'เก้าอี้สำนักงานสีลาเวนเดอร์', 'Lavender Office Chair', 180, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#1e293b","c2":"#c4b5fd","m3d":"chair_office","tint":{"fabric":"#c4b5fd"},"kind":"office_chair","sub":"office"}'::jsonb, 439, true),
  ('furn_office_chair_sky', 'furniture', 'เก้าอี้สำนักงานสีฟ้าใส', 'Sky Office Chair', 180, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#1e293b","c2":"#8ec5ff","m3d":"chair_office","tint":{"fabric":"#8ec5ff"},"kind":"office_chair","sub":"office"}'::jsonb, 440, true),
  ('furn_office_chair_sun', 'furniture', 'เก้าอี้สำนักงานสีเหลืองทานตะวัน', 'Sun Office Chair', 180, 1, 1, false, true, false, 'sit', false, false, '{"c1":"#1e293b","c2":"#fcd34d","m3d":"chair_office","tint":{"fabric":"#fcd34d"},"kind":"office_chair","sub":"office"}'::jsonb, 441, true),
  ('furn_bed_sky', 'furniture', 'เตียงคู่ผ้าห่มสีฟ้าใส', 'Sky Double Bed', 420, 2, 2, false, true, false, 'bed', false, false, '{"c1":"#d4a373","c2":"#8ec5ff","m3d":"bed_double","tint":{"fabric":"#8ec5ff","wood":"#d4a373","sheet":"#eff6ff"},"kind":"bed","sub":"bedroom"}'::jsonb, 442, true),
  ('furn_bed_mint', 'furniture', 'เตียงคู่ผ้าห่มสีมิ้นต์', 'Mint Double Bed', 420, 2, 2, false, true, false, 'bed', false, false, '{"c1":"#f4f1ea","c2":"#7fd8be","m3d":"bed_double","tint":{"fabric":"#7fd8be","wood":"#f4f1ea","sheet":"#f0fdf4"},"kind":"bed","sub":"bedroom"}'::jsonb, 443, true),
  ('furn_bed_sun', 'furniture', 'เตียงคู่ผ้าห่มสีเหลืองทานตะวัน', 'Sun Double Bed', 420, 2, 2, false, true, false, 'bed', false, false, '{"c1":"#f3caa7","c2":"#fcd34d","m3d":"bed_double","tint":{"fabric":"#fcd34d","wood":"#f3caa7","sheet":"#fffbeb"},"kind":"bed","sub":"bedroom"}'::jsonb, 444, true),
  ('furn_bed_navy', 'furniture', 'เตียงคู่ผ้าห่มสีกรมท่า', 'Navy Double Bed', 420, 2, 2, false, true, false, 'bed', false, false, '{"c1":"#8b5e3c","c2":"#3b4a6b","m3d":"bed_double","tint":{"fabric":"#3b4a6b","wood":"#8b5e3c","sheet":"#e2e8f0"},"kind":"bed","sub":"bedroom"}'::jsonb, 445, true),
  ('furn_bed_coral', 'furniture', 'เตียงคู่ผ้าห่มสีปะการัง', 'Coral Double Bed', 420, 2, 2, false, true, false, 'bed', false, false, '{"c1":"#f4f1ea","c2":"#fb7185","m3d":"bed_double","tint":{"fabric":"#fb7185","wood":"#f4f1ea","sheet":"#fff1f2"},"kind":"bed","sub":"bedroom"}'::jsonb, 446, true),
  ('furn_bed_sage', 'furniture', 'เตียงคู่ผ้าห่มสีเขียวเสจ', 'Sage Double Bed', 420, 2, 2, false, true, false, 'bed', false, false, '{"c1":"#d4a373","c2":"#a3b18a","m3d":"bed_double","tint":{"fabric":"#a3b18a","wood":"#d4a373","sheet":"#f7fee7"},"kind":"bed","sub":"bedroom"}'::jsonb, 447, true),
  ('furn_bunk_lavender', 'furniture', 'เตียงสองชั้นสีลาเวนเดอร์', 'Lavender Bunk Bed', 460, 2, 2, false, true, false, 'bed', false, false, '{"c1":"#f4f1ea","c2":"#c4b5fd","m3d":"bed_bunk","tint":{"fabric":"#c4b5fd","wood":"#f4f1ea"},"kind":"bunk","sub":"bedroom"}'::jsonb, 448, true),
  ('furn_bunk_sun', 'furniture', 'เตียงสองชั้นสีเหลืองทานตะวัน', 'Sun Bunk Bed', 460, 2, 2, false, true, false, 'bed', false, false, '{"c1":"#d4a373","c2":"#fcd34d","m3d":"bed_bunk","tint":{"fabric":"#fcd34d","wood":"#d4a373"},"kind":"bunk","sub":"bedroom"}'::jsonb, 449, true),
  ('furn_bunk_teal', 'furniture', 'เตียงสองชั้นสีเขียวทีล', 'Teal Bunk Bed', 460, 2, 2, false, true, false, 'bed', false, false, '{"c1":"#8b5e3c","c2":"#14b8a6","m3d":"bed_bunk","tint":{"fabric":"#14b8a6","wood":"#8b5e3c"},"kind":"bunk","sub":"bedroom"}'::jsonb, 450, true),
  ('furn_bookshelf_walnut', 'furniture', 'ชั้นหนังสือไม้วอลนัท', 'Walnut Bookshelf', 320, 2, 1, false, true, false, null, false, false, '{"c1":"#8b5e3c","c2":"#fde68a","m3d":"bookshelf","tint":{"wood":"#8b5e3c"},"kind":"bookshelf","sub":"office"}'::jsonb, 451, true),
  ('furn_bookshelf_birch', 'furniture', 'ชั้นหนังสือไม้เบิร์ช', 'Birch Bookshelf', 320, 2, 1, false, true, false, null, false, false, '{"c1":"#f4f1ea","c2":"#fde68a","m3d":"bookshelf","tint":{"wood":"#f4f1ea"},"kind":"bookshelf","sub":"office"}'::jsonb, 452, true),
  ('furn_bookshelf_ebony', 'furniture', 'ชั้นหนังสือไม้ดำ', 'Ebony Bookshelf', 320, 2, 1, false, true, false, null, false, false, '{"c1":"#3f3f46","c2":"#fde68a","m3d":"bookshelf","tint":{"wood":"#3f3f46"},"kind":"bookshelf","sub":"office"}'::jsonb, 453, true),
  ('furn_desk_oak', 'furniture', 'โต๊ะทำงานไม้โอ๊ค', 'Oak Study Desk', 240, 2, 1, false, true, false, null, false, false, '{"c1":"#d4a373","c2":"#fde68a","m3d":"desk_study","tint":{"wood":"#d4a373","shade":"#fde68a"},"kind":"desk","sub":"office"}'::jsonb, 454, true),
  ('furn_desk_birch', 'furniture', 'โต๊ะทำงานไม้เบิร์ช', 'Birch Study Desk', 240, 2, 1, false, true, false, null, false, false, '{"c1":"#f4f1ea","c2":"#fde68a","m3d":"desk_study","tint":{"wood":"#f4f1ea","shade":"#fde68a"},"kind":"desk","sub":"office"}'::jsonb, 455, true),
  ('furn_desk_ebony', 'furniture', 'โต๊ะทำงานไม้ดำ', 'Ebony Study Desk', 240, 2, 1, false, true, false, null, false, false, '{"c1":"#3f3f46","c2":"#fde68a","m3d":"desk_study","tint":{"wood":"#3f3f46","shade":"#fde68a"},"kind":"desk","sub":"office"}'::jsonb, 456, true),
  ('furn_tv_retro_walnut', 'furniture', 'ทีวีย้อนยุคตู้ไม้วอลนัท', 'Walnut Retro TV', 280, 2, 1, false, true, false, 'tv', false, false, '{"c1":"#8b5e3c","c2":"#94a3b8","m3d":"tv_retro","tint":{"wood":"#8b5e3c"},"kind":"tv","sub":"living"}'::jsonb, 457, true),
  ('furn_tv_retro_birch', 'furniture', 'ทีวีย้อนยุคตู้ไม้เบิร์ช', 'Birch Retro TV', 280, 2, 1, false, true, false, 'tv', false, false, '{"c1":"#f4f1ea","c2":"#94a3b8","m3d":"tv_retro","tint":{"wood":"#f4f1ea"},"kind":"tv","sub":"living"}'::jsonb, 458, true),
  ('furn_tv_retro_ebony', 'furniture', 'ทีวีย้อนยุคตู้ไม้ดำ', 'Ebony Retro TV', 280, 2, 1, false, true, false, 'tv', false, false, '{"c1":"#3f3f46","c2":"#94a3b8","m3d":"tv_retro","tint":{"wood":"#3f3f46"},"kind":"tv","sub":"living"}'::jsonb, 459, true),
  ('furn_tv_4k_oak', 'furniture', 'สมาร์ททีวีตู้ไม้โอ๊ค', 'Oak Smart TV', 560, 2, 1, false, true, false, 'tv', false, false, '{"c1":"#d4a373","c2":"#0f172a","m3d":"tv_modern","tint":{"wood":"#d4a373"},"kind":"tv_4k","sub":"living"}'::jsonb, 460, true),
  ('furn_tv_4k_birch', 'furniture', 'สมาร์ททีวีตู้ไม้เบิร์ช', 'Birch Smart TV', 560, 2, 1, false, true, false, 'tv', false, false, '{"c1":"#f4f1ea","c2":"#0f172a","m3d":"tv_modern","tint":{"wood":"#f4f1ea"},"kind":"tv_4k","sub":"living"}'::jsonb, 461, true),
  ('furn_table_walnut', 'furniture', 'โต๊ะไม้ไม้วอลนัท', 'Walnut Wooden Table', 160, 2, 1, false, true, false, null, false, false, '{"c1":"#8b5e3c","c2":"#8b5e3c","m3d":"side_table","tint":{"wood":"#8b5e3c"},"kind":"table","sub":"living"}'::jsonb, 462, true),
  ('furn_table_birch', 'furniture', 'โต๊ะไม้ไม้เบิร์ช', 'Birch Wooden Table', 160, 2, 1, false, true, false, null, false, false, '{"c1":"#f4f1ea","c2":"#f4f1ea","m3d":"side_table","tint":{"wood":"#f4f1ea"},"kind":"table","sub":"living"}'::jsonb, 463, true),
  ('furn_table_pine', 'furniture', 'โต๊ะไม้ไม้สน', 'Pine Wooden Table', 160, 2, 1, false, true, false, null, false, false, '{"c1":"#f3caa7","c2":"#f3caa7","m3d":"side_table","tint":{"wood":"#f3caa7"},"kind":"table","sub":"living"}'::jsonb, 464, true),
  ('furn_coffee_table_walnut', 'furniture', 'โต๊ะกาแฟไม้วอลนัท', 'Walnut Coffee Table', 180, 2, 1, false, true, false, null, false, false, '{"c1":"#8b5e3c","c2":"#8b5e3c","m3d":"table_coffee","tint":{"wood":"#8b5e3c"},"kind":"coffee_table","sub":"living"}'::jsonb, 465, true),
  ('furn_coffee_table_birch', 'furniture', 'โต๊ะกาแฟไม้เบิร์ช', 'Birch Coffee Table', 180, 2, 1, false, true, false, null, false, false, '{"c1":"#f4f1ea","c2":"#f4f1ea","m3d":"table_coffee","tint":{"wood":"#f4f1ea"},"kind":"coffee_table","sub":"living"}'::jsonb, 466, true),
  ('furn_kitchen_white', 'furniture', 'ชุดครัวสีขาว', 'White Kitchen Set', 560, 3, 1, false, true, false, null, false, false, '{"c1":"#f8fafc","c2":"#cbd5e1","m3d":"kitchen_set","tint":{"wood":"#f8fafc","wood2":"#cbd5e1"},"kind":"kitchen","sub":"kitchen"}'::jsonb, 467, true),
  ('furn_kitchen_sky', 'furniture', 'ชุดครัวสีฟ้าใส', 'Sky Kitchen Set', 560, 3, 1, false, true, false, null, false, false, '{"c1":"#8ec5ff","c2":"#5b8fd6","m3d":"kitchen_set","tint":{"wood":"#8ec5ff","wood2":"#5b8fd6"},"kind":"kitchen","sub":"kitchen"}'::jsonb, 468, true),
  ('furn_kitchen_sun', 'furniture', 'ชุดครัวสีเหลืองทานตะวัน', 'Sun Kitchen Set', 560, 3, 1, false, true, false, null, false, false, '{"c1":"#fcd34d","c2":"#d4a017","m3d":"kitchen_set","tint":{"wood":"#fcd34d","wood2":"#d4a017"},"kind":"kitchen","sub":"kitchen"}'::jsonb, 469, true),
  ('furn_kitchen_charcoal', 'furniture', 'ชุดครัวสีเทาถ่าน', 'Charcoal Kitchen Set', 560, 3, 1, false, true, false, null, false, false, '{"c1":"#4b5563","c2":"#1f2937","m3d":"kitchen_set","tint":{"wood":"#4b5563","wood2":"#1f2937"},"kind":"kitchen","sub":"kitchen"}'::jsonb, 470, true),
  ('furn_kitchen_peach', 'furniture', 'ชุดครัวสีพีช', 'Peach Kitchen Set', 560, 3, 1, false, true, false, null, false, false, '{"c1":"#fdba8c","c2":"#e08a5f","m3d":"kitchen_set","tint":{"wood":"#fdba8c","wood2":"#e08a5f"},"kind":"kitchen","sub":"kitchen"}'::jsonb, 471, true),
  ('furn_fridge_sky', 'furniture', 'ตู้เย็นย้อนยุคสีฟ้าใส', 'Sky Retro Fridge', 340, 1, 1, false, true, false, null, false, false, '{"c1":"#8ec5ff","c2":"#94a3b8","m3d":"fridge","tint":{"metal":"#8ec5ff"},"kind":"fridge","sub":"kitchen"}'::jsonb, 472, true),
  ('furn_fridge_rose', 'furniture', 'ตู้เย็นย้อนยุคสีชมพูกุหลาบ', 'Rose Retro Fridge', 340, 1, 1, false, true, false, null, false, false, '{"c1":"#f8a29d","c2":"#94a3b8","m3d":"fridge","tint":{"metal":"#f8a29d"},"kind":"fridge","sub":"kitchen"}'::jsonb, 473, true),
  ('furn_fridge_sun', 'furniture', 'ตู้เย็นย้อนยุคสีเหลืองทานตะวัน', 'Sun Retro Fridge', 340, 1, 1, false, true, false, null, false, false, '{"c1":"#fcd34d","c2":"#94a3b8","m3d":"fridge","tint":{"metal":"#fcd34d"},"kind":"fridge","sub":"kitchen"}'::jsonb, 474, true),
  ('furn_fridge_charcoal', 'furniture', 'ตู้เย็นย้อนยุคสีเทาถ่าน', 'Charcoal Retro Fridge', 340, 1, 1, false, true, false, null, false, false, '{"c1":"#4b5563","c2":"#94a3b8","m3d":"fridge","tint":{"metal":"#4b5563"},"kind":"fridge","sub":"kitchen"}'::jsonb, 475, true),
  ('furn_fridge_white', 'furniture', 'ตู้เย็นย้อนยุคสีขาว', 'White Retro Fridge', 340, 1, 1, false, true, false, null, false, false, '{"c1":"#f8fafc","c2":"#94a3b8","m3d":"fridge","tint":{"metal":"#f8fafc"},"kind":"fridge","sub":"kitchen"}'::jsonb, 476, true),
  ('furn_stove_charcoal', 'furniture', 'เตาอบสีเทาถ่าน', 'Charcoal Oven Stove', 300, 1, 1, false, true, false, 'lamp', false, false, '{"c1":"#4b5563","c2":"#ef4444","m3d":"stove","tint":{"metal":"#4b5563"},"kind":"stove","sub":"kitchen"}'::jsonb, 477, true),
  ('furn_stove_mint', 'furniture', 'เตาอบสีมิ้นต์', 'Mint Oven Stove', 300, 1, 1, false, true, false, 'lamp', false, false, '{"c1":"#7fd8be","c2":"#ef4444","m3d":"stove","tint":{"metal":"#7fd8be"},"kind":"stove","sub":"kitchen"}'::jsonb, 478, true),
  ('furn_stove_coral', 'furniture', 'เตาอบสีปะการัง', 'Coral Oven Stove', 300, 1, 1, false, true, false, 'lamp', false, false, '{"c1":"#fb7185","c2":"#ef4444","m3d":"stove","tint":{"metal":"#fb7185"},"kind":"stove","sub":"kitchen"}'::jsonb, 479, true),
  ('furn_dining_walnut', 'furniture', 'ชุดโต๊ะอาหารไม้วอลนัท', 'Walnut Dining Set', 400, 2, 2, false, true, false, 'sit', false, false, '{"c1":"#8b5e3c","c2":"#f3e7d3","m3d":"dining_4","tint":{"wood":"#8b5e3c","fabric":"#f3e7d3"},"kind":"dining","sub":"kitchen"}'::jsonb, 480, true),
  ('furn_dining_birch', 'furniture', 'ชุดโต๊ะอาหารไม้เบิร์ช', 'Birch Dining Set', 400, 2, 2, false, true, false, 'sit', false, false, '{"c1":"#f4f1ea","c2":"#7fd8be","m3d":"dining_4","tint":{"wood":"#f4f1ea","fabric":"#7fd8be"},"kind":"dining","sub":"kitchen"}'::jsonb, 481, true),
  ('furn_dining_ebony', 'furniture', 'ชุดโต๊ะอาหารไม้ดำ', 'Ebony Dining Set', 400, 2, 2, false, true, false, 'sit', false, false, '{"c1":"#3f3f46","c2":"#f8a29d","m3d":"dining_4","tint":{"wood":"#3f3f46","fabric":"#f8a29d"},"kind":"dining","sub":"kitchen"}'::jsonb, 482, true),
  ('light_floor_sun', 'light', 'โคมไฟตั้งพื้นโคมสีเหลืองทานตะวัน', 'Sun Floor Lamp', 200, 1, 1, false, true, false, 'lamp', false, false, '{"c1":"#fcd34d","m3d":"lamp_floor_round","tint":{"shade":"#fcd34d"},"kind":"lamp"}'::jsonb, 401, true),
  ('light_floor_rose', 'light', 'โคมไฟตั้งพื้นโคมสีชมพูกุหลาบ', 'Rose Floor Lamp', 200, 1, 1, false, true, false, 'lamp', false, false, '{"c1":"#f8a29d","m3d":"lamp_floor_round","tint":{"shade":"#f8a29d"},"kind":"lamp"}'::jsonb, 402, true),
  ('light_floor_mint', 'light', 'โคมไฟตั้งพื้นโคมสีมิ้นต์', 'Mint Floor Lamp', 200, 1, 1, false, true, false, 'lamp', false, false, '{"c1":"#7fd8be","m3d":"lamp_floor_round","tint":{"shade":"#7fd8be"},"kind":"lamp"}'::jsonb, 403, true),
  ('light_floor_sky', 'light', 'โคมไฟตั้งพื้นโคมสีฟ้าใส', 'Sky Floor Lamp', 200, 1, 1, false, true, false, 'lamp', false, false, '{"c1":"#8ec5ff","m3d":"lamp_floor_round","tint":{"shade":"#8ec5ff"},"kind":"lamp"}'::jsonb, 404, true),
  ('light_floor_lavender', 'light', 'โคมไฟตั้งพื้นโคมสีลาเวนเดอร์', 'Lavender Floor Lamp', 200, 1, 1, false, true, false, 'lamp', false, false, '{"c1":"#c4b5fd","m3d":"lamp_floor_round","tint":{"shade":"#c4b5fd"},"kind":"lamp"}'::jsonb, 405, true),
  ('light_floor_white', 'light', 'โคมไฟตั้งพื้นโคมสีขาว', 'White Floor Lamp', 200, 1, 1, false, true, false, 'lamp', false, false, '{"c1":"#f8fafc","m3d":"lamp_floor_round","tint":{"shade":"#f8fafc"},"kind":"lamp"}'::jsonb, 406, true),
  ('light_table_sun', 'light', 'โคมไฟตั้งโต๊ะสีเหลืองทานตะวัน', 'Sun Table Lamp', 170, 1, 1, false, true, false, 'lamp', false, false, '{"c1":"#fcd34d","m3d":"lamp_table_square","tint":{"shade":"#fcd34d","wood":"#d4a373"},"kind":"lantern"}'::jsonb, 407, true),
  ('light_table_peach', 'light', 'โคมไฟตั้งโต๊ะสีพีช', 'Peach Table Lamp', 170, 1, 1, false, true, false, 'lamp', false, false, '{"c1":"#fdba8c","m3d":"lamp_table_square","tint":{"shade":"#fdba8c","wood":"#d4a373"},"kind":"lantern"}'::jsonb, 408, true),
  ('light_table_mint', 'light', 'โคมไฟตั้งโต๊ะสีมิ้นต์', 'Mint Table Lamp', 170, 1, 1, false, true, false, 'lamp', false, false, '{"c1":"#7fd8be","m3d":"lamp_table_square","tint":{"shade":"#7fd8be","wood":"#d4a373"},"kind":"lantern"}'::jsonb, 409, true),
  ('light_table_lavender', 'light', 'โคมไฟตั้งโต๊ะสีลาเวนเดอร์', 'Lavender Table Lamp', 170, 1, 1, false, true, false, 'lamp', false, false, '{"c1":"#c4b5fd","m3d":"lamp_table_square","tint":{"shade":"#c4b5fd","wood":"#d4a373"},"kind":"lantern"}'::jsonb, 410, true),
  ('plant_potted_sage', 'plant', 'กระถางต้นไม้ใบเขียวเสจ', 'Sage Potted Plant', 110, 1, 1, false, true, false, null, false, false, '{"c1":"#a3b18a","m3d":"plant_potted","tint":{"plant":"#a3b18a","wood":"#f4f1ea"},"kind":"plant"}'::jsonb, 401, true),
  ('plant_potted_mint', 'plant', 'กระถางต้นไม้ใบมิ้นต์', 'Mint Potted Plant', 110, 1, 1, false, true, false, null, false, false, '{"c1":"#7fd8be","m3d":"plant_potted","tint":{"plant":"#7fd8be","wood":"#8b5e3c"},"kind":"plant"}'::jsonb, 402, true),
  ('plant_potted_teal', 'plant', 'กระถางต้นไม้ใบเขียวทีล', 'Teal Potted Plant', 110, 1, 1, false, true, false, null, false, false, '{"c1":"#14b8a6","m3d":"plant_potted","tint":{"plant":"#14b8a6","wood":"#f8fafc"},"kind":"plant"}'::jsonb, 403, true),
  ('plant_potted_sun', 'plant', 'กระถางต้นไม้ใบเหลืองทานตะวัน', 'Sun Potted Plant', 110, 1, 1, false, true, false, null, false, false, '{"c1":"#fcd34d","m3d":"plant_potted","tint":{"plant":"#fcd34d","wood":"#d4a373"},"kind":"plant"}'::jsonb, 404, true),
  ('plant_flower_rose', 'plant', 'กระถางดอกไม้สีชมพูกุหลาบ', 'Rose Flower Pot', 130, 1, 1, false, true, false, null, false, false, '{"c1":"#f8a29d","m3d":"plant_small_c","tint":{"plant":"#f8a29d","wood":"#f8fafc"},"kind":"tulips"}'::jsonb, 405, true),
  ('plant_flower_lavender', 'plant', 'กระถางดอกไม้สีลาเวนเดอร์', 'Lavender Flower Pot', 130, 1, 1, false, true, false, null, false, false, '{"c1":"#c4b5fd","m3d":"plant_small_c","tint":{"plant":"#c4b5fd","wood":"#f4f1ea"},"kind":"tulips"}'::jsonb, 406, true),
  ('plant_flower_coral', 'plant', 'กระถางดอกไม้สีปะการัง', 'Coral Flower Pot', 130, 1, 1, false, true, false, null, false, false, '{"c1":"#fb7185","m3d":"plant_small_c","tint":{"plant":"#fb7185","wood":"#d4a373"},"kind":"tulips"}'::jsonb, 407, true),
  ('plant_flower_sky', 'plant', 'กระถางดอกไม้สีฟ้าใส', 'Sky Flower Pot', 130, 1, 1, false, true, false, null, false, false, '{"c1":"#8ec5ff","m3d":"plant_small_c","tint":{"plant":"#8ec5ff","wood":"#8b5e3c"},"kind":"tulips"}'::jsonb, 408, true),
  ('rug_round_mint', 'rug', 'พรมกลมสีมิ้นต์', 'Mint Round Rug', 180, 2, 2, true, true, false, null, false, false, '{"c1":"#7fd8be","c2":"#0f766e","m3d":"rug_round","tint":{"fabric":"#7fd8be","fabric2":"#0f766e"},"kind":"rug_bunny"}'::jsonb, 401, true),
  ('rug_round_sun', 'rug', 'พรมกลมสีเหลืองทานตะวัน', 'Sun Round Rug', 180, 2, 2, true, true, false, null, false, false, '{"c1":"#fcd34d","c2":"#d97706","m3d":"rug_round","tint":{"fabric":"#fcd34d","fabric2":"#d97706"},"kind":"rug_bunny"}'::jsonb, 402, true),
  ('rug_round_lavender', 'rug', 'พรมกลมสีลาเวนเดอร์', 'Lavender Round Rug', 180, 2, 2, true, true, false, null, false, false, '{"c1":"#c4b5fd","c2":"#7c3aed","m3d":"rug_round","tint":{"fabric":"#c4b5fd","fabric2":"#7c3aed"},"kind":"rug_bunny"}'::jsonb, 403, true),
  ('rug_round_sky', 'rug', 'พรมกลมสีฟ้าใส', 'Sky Round Rug', 180, 2, 2, true, true, false, null, false, false, '{"c1":"#8ec5ff","c2":"#2563eb","m3d":"rug_round","tint":{"fabric":"#8ec5ff","fabric2":"#2563eb"},"kind":"rug_bunny"}'::jsonb, 404, true),
  ('rug_round_peach', 'rug', 'พรมกลมสีพีช', 'Peach Round Rug', 180, 2, 2, true, true, false, null, false, false, '{"c1":"#fdba8c","c2":"#ea580c","m3d":"rug_round","tint":{"fabric":"#fdba8c","fabric2":"#ea580c"},"kind":"rug_bunny"}'::jsonb, 405, true),
  ('rug_round_sage', 'rug', 'พรมกลมสีเขียวเสจ', 'Sage Round Rug', 180, 2, 2, true, true, false, null, false, false, '{"c1":"#a3b18a","c2":"#4d7c0f","m3d":"rug_round","tint":{"fabric":"#a3b18a","fabric2":"#4d7c0f"},"kind":"rug_bunny"}'::jsonb, 406, true),
  ('rug_rect_navy', 'rug', 'พรมผืนใหญ่สีกรมท่า', 'Navy Large Rug', 240, 3, 2, true, true, false, null, false, false, '{"c1":"#3b4a6b","c2":"#93c5fd","m3d":"rug_rect","tint":{"fabric":"#3b4a6b","fabric2":"#93c5fd"},"kind":"rug_woven"}'::jsonb, 407, true),
  ('rug_rect_cream', 'rug', 'พรมผืนใหญ่สีครีม', 'Cream Large Rug', 240, 3, 2, true, true, false, null, false, false, '{"c1":"#f3e7d3","c2":"#b45309","m3d":"rug_rect","tint":{"fabric":"#f3e7d3","fabric2":"#b45309"},"kind":"rug_woven"}'::jsonb, 408, true),
  ('rug_rect_sage', 'rug', 'พรมผืนใหญ่สีเขียวเสจ', 'Sage Large Rug', 240, 3, 2, true, true, false, null, false, false, '{"c1":"#a3b18a","c2":"#f7fee7","m3d":"rug_rect","tint":{"fabric":"#a3b18a","fabric2":"#f7fee7"},"kind":"rug_woven"}'::jsonb, 409, true),
  ('rug_rect_plum', 'rug', 'พรมผืนใหญ่สีม่วงพลัม', 'Plum Large Rug', 240, 3, 2, true, true, false, null, false, false, '{"c1":"#9d4edd","c2":"#f0abfc","m3d":"rug_rect","tint":{"fabric":"#9d4edd","fabric2":"#f0abfc"},"kind":"rug_woven"}'::jsonb, 410, true),
  ('rug_rect_teal', 'rug', 'พรมผืนใหญ่สีเขียวทีล', 'Teal Large Rug', 240, 3, 2, true, true, false, null, false, false, '{"c1":"#14b8a6","c2":"#ccfbf1","m3d":"rug_rect","tint":{"fabric":"#14b8a6","fabric2":"#ccfbf1"},"kind":"rug_woven"}'::jsonb, 411, true),
  ('rug_rect_coral', 'rug', 'พรมผืนใหญ่สีปะการัง', 'Coral Large Rug', 240, 3, 2, true, true, false, null, false, false, '{"c1":"#fb7185","c2":"#fde68a","m3d":"rug_rect","tint":{"fabric":"#fb7185","fabric2":"#fde68a"},"kind":"rug_woven"}'::jsonb, 412, true),
  ('rug_square_sky', 'rug', 'พรมสี่เหลี่ยมสีฟ้าใส', 'Sky Square Rug', 170, 2, 2, true, true, false, null, false, false, '{"c1":"#8ec5ff","c2":"#1d4ed8","m3d":"rug_square","tint":{"fabric":"#8ec5ff","fabric2":"#1d4ed8"},"kind":"rug_checker"}'::jsonb, 413, true),
  ('rug_square_sun', 'rug', 'พรมสี่เหลี่ยมสีเหลืองทานตะวัน', 'Sun Square Rug', 170, 2, 2, true, true, false, null, false, false, '{"c1":"#fcd34d","c2":"#b45309","m3d":"rug_square","tint":{"fabric":"#fcd34d","fabric2":"#b45309"},"kind":"rug_checker"}'::jsonb, 414, true),
  ('rug_square_rose', 'rug', 'พรมสี่เหลี่ยมสีชมพูกุหลาบ', 'Rose Square Rug', 170, 2, 2, true, true, false, null, false, false, '{"c1":"#f8a29d","c2":"#be185d","m3d":"rug_square","tint":{"fabric":"#f8a29d","fabric2":"#be185d"},"kind":"rug_checker"}'::jsonb, 415, true),
  ('rug_square_charcoal', 'rug', 'พรมสี่เหลี่ยมสีเทาถ่าน', 'Charcoal Square Rug', 170, 2, 2, true, true, false, null, false, false, '{"c1":"#4b5563","c2":"#e5e7eb","m3d":"rug_square","tint":{"fabric":"#4b5563","fabric2":"#e5e7eb"},"kind":"rug_checker"}'::jsonb, 416, true),
  ('floor_birch', 'floor', 'พื้นไม้เบิร์ชสว่าง', 'Light Birch Planks', 260, 1, 1, false, true, false, null, false, false, '{"style":"wood_warm","c1":"#efe3cf","c2":"#e2d2b6","step":"wood","m3d":"floor"}'::jsonb, 401, true),
  ('floor_walnut', 'floor', 'พื้นไม้วอลนัท', 'Walnut Planks', 260, 1, 1, false, true, false, null, false, false, '{"style":"wood_dark","c1":"#8b5e3c","c2":"#74492c","step":"wood","m3d":"floor"}'::jsonb, 402, true),
  ('floor_pink_tile', 'floor', 'พื้นกระเบื้องชมพูพาสเทล', 'Pastel Pink Tile', 260, 1, 1, false, true, false, null, false, false, '{"style":"checker","c1":"#fde2e4","c2":"#fbcfe8","step":"tile","m3d":"floor"}'::jsonb, 403, true),
  ('floor_sky_tile', 'floor', 'พื้นกระเบื้องฟ้าใส', 'Sky Blue Tile', 260, 1, 1, false, true, false, null, false, false, '{"style":"checker","c1":"#e0f2fe","c2":"#bae6fd","step":"tile","m3d":"floor"}'::jsonb, 404, true),
  ('floor_lavender_carpet', 'floor', 'พื้นพรมลาเวนเดอร์', 'Lavender Carpet', 260, 1, 1, false, true, false, null, false, false, '{"style":"carpet","c1":"#ddd6fe","c2":"#c4b5fd","step":"rug","m3d":"floor"}'::jsonb, 405, true),
  ('floor_charcoal_tile', 'floor', 'พื้นกระเบื้องเทาเข้ม', 'Charcoal Tile', 260, 1, 1, false, true, false, null, false, false, '{"style":"checker","c1":"#4b5563","c2":"#374151","step":"tile","m3d":"floor"}'::jsonb, 406, true),
  ('wall_sky', 'wall', 'ผนังสีฟ้าพาสเทล', 'Pastel Sky Wall', 240, 1, 1, false, true, false, null, false, false, '{"style":"panel","c1":"#dbeafe","c2":"#93c5fd","m3d":"wall"}'::jsonb, 401, true),
  ('wall_lavender', 'wall', 'ผนังสีลาเวนเดอร์', 'Lavender Wall', 240, 1, 1, false, true, false, null, false, false, '{"style":"panel","c1":"#ede9fe","c2":"#a78bfa","m3d":"wall"}'::jsonb, 402, true),
  ('wall_sun', 'wall', 'ผนังสีเหลืองอบอุ่น', 'Sunny Yellow Wall', 240, 1, 1, false, true, false, null, false, false, '{"style":"stripe","c1":"#fef9c3","c2":"#fde68a","m3d":"wall"}'::jsonb, 403, true),
  ('wall_sage', 'wall', 'ผนังสีเขียวเสจ', 'Sage Green Wall', 240, 1, 1, false, true, false, null, false, false, '{"style":"panel","c1":"#e7efd9","c2":"#8a9a5b","m3d":"wall"}'::jsonb, 404, true),
  ('wall_navy', 'wall', 'ผนังสีกรมท่า', 'Navy Wall', 240, 1, 1, false, true, false, null, false, false, '{"style":"panel","c1":"#334155","c2":"#cbd5e1","m3d":"wall"}'::jsonb, 405, true),
  ('wall_coral', 'wall', 'ผนังสีปะการัง', 'Coral Wall', 240, 1, 1, false, true, false, null, false, false, '{"style":"stripe","c1":"#ffe4e6","c2":"#fda4af","m3d":"wall"}'::jsonb, 406, true),
  ('wall_white', 'wall', 'ผนังขาวมินิมอล', 'Minimal White Wall', 240, 1, 1, false, true, false, null, false, false, '{"style":"panel","c1":"#f8fafc","c2":"#e2e8f0","m3d":"wall"}'::jsonb, 407, true),
  ('wall_mocha', 'wall', 'ผนังสีมอคค่า', 'Mocha Wall', 240, 1, 1, false, true, false, null, false, false, '{"style":"panel","c1":"#d6c2a8","c2":"#8b5e3c","m3d":"wall"}'::jsonb, 408, true),
  ('win_white', 'window', 'หน้าต่างกรอบขาว', 'White Frame Window', 280, 2, 1, false, true, true, null, false, false, '{"style":"classic","frame":"#f8fafc","m3d":"window"}'::jsonb, 401, true),
  ('win_mint', 'window', 'หน้าต่างกรอบมิ้นต์', 'Mint Frame Window', 280, 2, 1, false, true, true, null, false, false, '{"style":"classic","frame":"#5eead4","m3d":"window"}'::jsonb, 402, true),
  ('win_rose', 'window', 'หน้าต่างกรอบชมพู', 'Rose Frame Window', 280, 2, 1, false, true, true, null, false, false, '{"style":"classic","frame":"#f9a8d4","m3d":"window"}'::jsonb, 403, true),
  ('win_slide_black', 'window', 'หน้าต่างบานเลื่อนกรอบดำ', 'Black Sliding Window', 280, 2, 1, false, true, true, null, false, false, '{"style":"modern","frame":"#27272a","m3d":"window"}'::jsonb, 404, true),
  ('win_slide_oak', 'window', 'หน้าต่างบานเลื่อนไม้โอ๊ค', 'Oak Sliding Window', 280, 2, 1, false, true, true, null, false, false, '{"style":"modern","frame":"#d4a373","m3d":"window"}'::jsonb, 405, true),
  ('furn_sofa_corner_rose', 'furniture', 'โซฟาเข้ามุมสีชมพูกุหลาบ', 'Rose Corner Sofa', 620, 2, 2, false, true, false, 'sit', false, false, '{"m3d":"sofa_corner","tint":{"fabric":"#f8a29d","wood":"#d4a373"},"sub":"living","launch":"3d"}'::jsonb, 483, false),
  ('furn_sofa_corner_sky', 'furniture', 'โซฟาเข้ามุมสีฟ้าใส', 'Sky Corner Sofa', 620, 2, 2, false, true, false, 'sit', false, false, '{"m3d":"sofa_corner","tint":{"fabric":"#8ec5ff","wood":"#d4a373"},"sub":"living","launch":"3d"}'::jsonb, 484, false),
  ('furn_sofa_corner_sage', 'furniture', 'โซฟาเข้ามุมสีเขียวเสจ', 'Sage Corner Sofa', 620, 2, 2, false, true, false, 'sit', false, false, '{"m3d":"sofa_corner","tint":{"fabric":"#a3b18a","wood":"#d4a373"},"sub":"living","launch":"3d"}'::jsonb, 485, false),
  ('furn_sofa_corner_charcoal', 'furniture', 'โซฟาเข้ามุมสีเทาถ่าน', 'Charcoal Corner Sofa', 620, 2, 2, false, true, false, 'sit', false, false, '{"m3d":"sofa_corner","tint":{"fabric":"#4b5563","wood":"#d4a373"},"sub":"living","launch":"3d"}'::jsonb, 486, false),
  ('furn_sofa_design_corner_sky', 'furniture', 'โซฟาดีไซน์ตัวแอลสีฟ้าใส', 'Sky L-Shape Sofa', 880, 3, 3, false, true, false, 'sit', false, false, '{"m3d":"sofa_design_corner","tint":{"fabric":"#8ec5ff"},"sub":"living","launch":"3d"}'::jsonb, 487, false),
  ('furn_sofa_design_corner_lavender', 'furniture', 'โซฟาดีไซน์ตัวแอลสีลาเวนเดอร์', 'Lavender L-Shape Sofa', 880, 3, 3, false, true, false, 'sit', false, false, '{"m3d":"sofa_design_corner","tint":{"fabric":"#c4b5fd"},"sub":"living","launch":"3d"}'::jsonb, 488, false),
  ('furn_design_chair_sky', 'furniture', 'เก้าอี้ดีไซน์สีฟ้าใส', 'Sky Design Lounge Chair', 320, 2, 1, false, true, false, 'sit', false, false, '{"m3d":"armchair_design","tint":{"fabric":"#8ec5ff"},"sub":"living","launch":"3d"}'::jsonb, 489, false),
  ('furn_design_chair_coral', 'furniture', 'เก้าอี้ดีไซน์สีปะการัง', 'Coral Design Lounge Chair', 320, 2, 1, false, true, false, 'sit', false, false, '{"m3d":"armchair_design","tint":{"fabric":"#fb7185"},"sub":"living","launch":"3d"}'::jsonb, 490, false),
  ('furn_design_chair_sun', 'furniture', 'เก้าอี้ดีไซน์สีเหลืองทานตะวัน', 'Sun Design Lounge Chair', 320, 2, 1, false, true, false, 'sit', false, false, '{"m3d":"armchair_design","tint":{"fabric":"#fcd34d"},"sub":"living","launch":"3d"}'::jsonb, 491, false),
  ('furn_recliner_rose', 'furniture', 'เก้าอี้ปรับนอนสีชมพูกุหลาบ', 'Rose Recliner', 420, 1, 2, false, true, false, 'sit', false, false, '{"m3d":"recliner","tint":{"fabric":"#f8a29d","wood":"#8b5e3c"},"sub":"living","launch":"3d"}'::jsonb, 492, false),
  ('furn_recliner_navy', 'furniture', 'เก้าอี้ปรับนอนสีกรมท่า', 'Navy Recliner', 420, 1, 2, false, true, false, 'sit', false, false, '{"m3d":"recliner","tint":{"fabric":"#3b4a6b","wood":"#8b5e3c"},"sub":"living","launch":"3d"}'::jsonb, 493, false),
  ('furn_recliner_sage', 'furniture', 'เก้าอี้ปรับนอนสีเขียวเสจ', 'Sage Recliner', 420, 1, 2, false, true, false, 'sit', false, false, '{"m3d":"recliner","tint":{"fabric":"#a3b18a","wood":"#8b5e3c"},"sub":"living","launch":"3d"}'::jsonb, 494, false),
  ('furn_bench_rose', 'furniture', 'ม้านั่งเบาะสีชมพูกุหลาบ', 'Rose Cushion Bench', 220, 2, 1, false, true, false, 'sit', false, false, '{"m3d":"bench","tint":{"fabric":"#f8a29d","wood":"#d4a373"},"sub":"living","launch":"3d"}'::jsonb, 495, false),
  ('furn_bench_mint', 'furniture', 'ม้านั่งเบาะสีมิ้นต์', 'Mint Cushion Bench', 220, 2, 1, false, true, false, 'sit', false, false, '{"m3d":"bench","tint":{"fabric":"#7fd8be","wood":"#d4a373"},"sub":"living","launch":"3d"}'::jsonb, 496, false),
  ('furn_bench_sun', 'furniture', 'ม้านั่งเบาะสีเหลืองทานตะวัน', 'Sun Cushion Bench', 220, 2, 1, false, true, false, 'sit', false, false, '{"m3d":"bench","tint":{"fabric":"#fcd34d","wood":"#d4a373"},"sub":"living","launch":"3d"}'::jsonb, 497, false),
  ('furn_stool_bar_rose', 'furniture', 'เก้าอี้บาร์สีชมพูกุหลาบ', 'Rose Bar Stool', 140, 1, 1, false, true, false, 'sit', false, false, '{"m3d":"stool_bar","tint":{"fabric":"#f8a29d","wood":"#8b5e3c"},"sub":"kitchen","launch":"3d"}'::jsonb, 498, false),
  ('furn_stool_bar_mint', 'furniture', 'เก้าอี้บาร์สีมิ้นต์', 'Mint Bar Stool', 140, 1, 1, false, true, false, 'sit', false, false, '{"m3d":"stool_bar","tint":{"fabric":"#7fd8be","wood":"#8b5e3c"},"sub":"kitchen","launch":"3d"}'::jsonb, 499, false),
  ('furn_stool_bar_black', 'furniture', 'เก้าอี้บาร์สีดำ', 'Black Bar Stool', 140, 1, 1, false, true, false, 'sit', false, false, '{"m3d":"stool_bar","tint":{"fabric":"#27272a","wood":"#8b5e3c"},"sub":"kitchen","launch":"3d"}'::jsonb, 500, false),
  ('furn_chair_rounded_birch', 'furniture', 'เก้าอี้พนักโค้งไม้เบิร์ช', 'Birch Rounded Chair', 110, 1, 1, false, true, false, 'sit', false, false, '{"m3d":"chair_rounded","tint":{"wood":"#f4f1ea"},"sub":"living","launch":"3d"}'::jsonb, 501, false),
  ('furn_chair_rounded_walnut', 'furniture', 'เก้าอี้พนักโค้งไม้วอลนัท', 'Walnut Rounded Chair', 110, 1, 1, false, true, false, 'sit', false, false, '{"m3d":"chair_rounded","tint":{"wood":"#8b5e3c"},"sub":"living","launch":"3d"}'::jsonb, 502, false),
  ('furn_table_round_oak', 'furniture', 'โต๊ะกลมไม้โอ๊ค', 'Oak Round Table', 260, 2, 2, false, true, false, null, false, false, '{"m3d":"table_round","tint":{"wood":"#d4a373"},"sub":"kitchen","launch":"3d"}'::jsonb, 503, false),
  ('furn_table_cross_oak', 'furniture', 'โต๊ะขาไขว้ไม้โอ๊ค', 'Oak Cross-Leg Table', 220, 2, 1, false, true, false, null, false, false, '{"m3d":"table_cross","tint":{"wood":"#d4a373"},"sub":"kitchen","launch":"3d"}'::jsonb, 504, false),
  ('furn_side_table_oak', 'furniture', 'โต๊ะข้างตัวเล็กไม้โอ๊ค', 'Oak Side Table', 90, 1, 1, false, true, false, null, false, false, '{"m3d":"side_table_low","tint":{"wood":"#d4a373"},"sub":"living","launch":"3d"}'::jsonb, 505, false),
  ('furn_table_round_walnut', 'furniture', 'โต๊ะกลมไม้วอลนัท', 'Walnut Round Table', 260, 2, 2, false, true, false, null, false, false, '{"m3d":"table_round","tint":{"wood":"#8b5e3c"},"sub":"kitchen","launch":"3d"}'::jsonb, 506, false),
  ('furn_table_cross_walnut', 'furniture', 'โต๊ะขาไขว้ไม้วอลนัท', 'Walnut Cross-Leg Table', 220, 2, 1, false, true, false, null, false, false, '{"m3d":"table_cross","tint":{"wood":"#8b5e3c"},"sub":"kitchen","launch":"3d"}'::jsonb, 507, false),
  ('furn_side_table_walnut', 'furniture', 'โต๊ะข้างตัวเล็กไม้วอลนัท', 'Walnut Side Table', 90, 1, 1, false, true, false, null, false, false, '{"m3d":"side_table_low","tint":{"wood":"#8b5e3c"},"sub":"living","launch":"3d"}'::jsonb, 508, false),
  ('furn_desk_corner_oak', 'furniture', 'โต๊ะทำงานเข้ามุมไม้โอ๊ค+แล็ปท็อป', 'Oak Corner Desk', 520, 2, 2, false, true, false, 'work', false, false, '{"m3d":"desk_corner","tint":{"wood":"#d4a373"},"sub":"office","launch":"3d"}'::jsonb, 509, false),
  ('furn_desk_corner_ebony', 'furniture', 'โต๊ะทำงานเข้ามุมไม้ดำ+แล็ปท็อป', 'Ebony Corner Desk', 520, 2, 2, false, true, false, 'work', false, false, '{"m3d":"desk_corner","tint":{"wood":"#3f3f46"},"sub":"office","launch":"3d"}'::jsonb, 510, false),
  ('furn_pc_desk_white', 'furniture', 'โต๊ะคอมขาวมินิมอล', 'White PC Desk', 560, 2, 1, false, true, false, 'work', false, false, '{"m3d":"desk_pc","tint":{"wood":"#f8fafc"},"sub":"office","launch":"3d"}'::jsonb, 511, false),
  ('furn_bookcase_closed_oak', 'furniture', 'ตู้หนังสือบานทึบไม้โอ๊ค', 'Oak Closed Bookcase', 300, 2, 1, false, true, false, null, false, false, '{"m3d":"bookcase_closed","tint":{"wood":"#d4a373"},"sub":"office","launch":"3d"}'::jsonb, 512, false),
  ('furn_bookcase_low_oak', 'furniture', 'ชั้นหนังสือเตี้ยไม้โอ๊ค', 'Oak Low Bookcase', 150, 1, 1, false, true, false, 'read', false, false, '{"m3d":"bookcase_low","tint":{"wood":"#d4a373"},"sub":"office","launch":"3d"}'::jsonb, 513, false),
  ('furn_bookcase_closed_walnut', 'furniture', 'ตู้หนังสือบานทึบไม้วอลนัท', 'Walnut Closed Bookcase', 300, 2, 1, false, true, false, null, false, false, '{"m3d":"bookcase_closed","tint":{"wood":"#8b5e3c"},"sub":"office","launch":"3d"}'::jsonb, 514, false),
  ('furn_bookcase_low_walnut', 'furniture', 'ชั้นหนังสือเตี้ยไม้วอลนัท', 'Walnut Low Bookcase', 150, 1, 1, false, true, false, 'read', false, false, '{"m3d":"bookcase_low","tint":{"wood":"#8b5e3c"},"sub":"office","launch":"3d"}'::jsonb, 515, false),
  ('furn_coat_rack', 'furniture', 'ราวแขวนเสื้อตั้งพื้น', 'Standing Coat Rack', 120, 1, 1, false, true, false, null, false, false, '{"m3d":"coat_rack","tint":{"wood":"#8b5e3c"},"sub":"bedroom","launch":"3d"}'::jsonb, 516, false),
  ('furn_trashcan', 'furniture', 'ถังขยะสแตนเลส', 'Steel Trash Can', 60, 1, 1, false, true, false, null, false, false, '{"m3d":"trashcan","tint":{},"sub":"kitchen","launch":"3d"}'::jsonb, 517, false),
  ('furn_microwave', 'furniture', 'ตู้ครัวพร้อมไมโครเวฟ', 'Microwave Cabinet', 320, 1, 1, false, true, false, 'cook', false, false, '{"m3d":"microwave_cab","tint":{"wood":"#f8fafc"},"sub":"kitchen","launch":"3d"}'::jsonb, 518, false),
  ('furn_fridge_large', 'furniture', 'ตู้เย็นใหญ่สองประตู', 'Large Double Fridge', 520, 2, 1, false, true, false, 'fridge', false, false, '{"m3d":"fridge_large","tint":{},"sub":"kitchen","launch":"3d"}'::jsonb, 519, false),
  ('furn_toilet', 'furniture', 'ชักโครกขาว', 'White Toilet', 180, 1, 1, false, true, false, null, false, false, '{"m3d":"toilet","tint":{},"sub":"bath","launch":"3d"}'::jsonb, 520, false),
  ('furn_bath_cabinet', 'furniture', 'ตู้ลิ้นชักห้องน้ำ', 'Bathroom Drawer Cabinet', 200, 1, 1, false, true, false, null, false, false, '{"m3d":"bath_cabinet","tint":{"wood":"#f4f1ea"},"sub":"bath","launch":"3d"}'::jsonb, 521, false),
  ('furn_washer', 'furniture', 'เครื่องซักผ้าฝาหน้า', 'Front-Load Washer', 380, 1, 1, false, true, false, 'wash', false, false, '{"m3d":"washer","tint":{},"sub":"bath","launch":"3d"}'::jsonb, 522, false),
  ('furn_dryer', 'furniture', 'เครื่องอบผ้า', 'Clothes Dryer', 360, 1, 1, false, true, false, 'wash', false, false, '{"m3d":"dryer","tint":{},"sub":"bath","launch":"3d"}'::jsonb, 523, false),
  ('furn_washer_stack', 'furniture', 'เครื่องซัก-อบซ้อนชั้น', 'Stacked Washer Dryer', 620, 1, 1, false, true, false, 'wash', false, false, '{"m3d":"washer_stack","tint":{},"sub":"bath","launch":"3d"}'::jsonb, 524, false),
  ('furn_speaker', 'furniture', 'ลำโพงตั้งพื้น', 'Floor Speaker', 260, 1, 1, false, true, false, 'music', false, false, '{"m3d":"speaker","tint":{"wood":"#8b5e3c"},"sub":"fun","launch":"3d"}'::jsonb, 525, false),
  ('furn_radio', 'furniture', 'วิทยุย้อนยุคบนโต๊ะ', 'Retro Radio Table', 240, 1, 1, false, true, false, 'music', false, false, '{"m3d":"radio","tint":{"wood":"#d4a373"},"sub":"fun","launch":"3d"}'::jsonb, 526, false),
  ('light_square_floor_sun', 'light', 'โคมไฟเหลี่ยมตั้งพื้นสีเหลืองทานตะวัน', 'Sun Square Floor Lamp', 210, 1, 1, false, true, false, 'lamp', false, false, '{"m3d":"lamp_floor_square","tint":{"shade":"#fcd34d"},"launch":"3d"}'::jsonb, 411, false),
  ('light_wall_sun', 'light', 'โคมไฟติดผนังสีเหลืองทานตะวัน', 'Sun Wall Lamp', 160, 1, 1, false, true, true, 'lamp', false, false, '{"m3d":"lamp_wall","tint":{"shade":"#fcd34d"},"launch":"3d"}'::jsonb, 412, false),
  ('light_square_floor_mint', 'light', 'โคมไฟเหลี่ยมตั้งพื้นสีมิ้นต์', 'Mint Square Floor Lamp', 210, 1, 1, false, true, false, 'lamp', false, false, '{"m3d":"lamp_floor_square","tint":{"shade":"#7fd8be"},"launch":"3d"}'::jsonb, 413, false),
  ('light_wall_mint', 'light', 'โคมไฟติดผนังสีมิ้นต์', 'Mint Wall Lamp', 160, 1, 1, false, true, true, 'lamp', false, false, '{"m3d":"lamp_wall","tint":{"shade":"#7fd8be"},"launch":"3d"}'::jsonb, 414, false),
  ('light_square_floor_white', 'light', 'โคมไฟเหลี่ยมตั้งพื้นสีขาว', 'White Square Floor Lamp', 210, 1, 1, false, true, false, 'lamp', false, false, '{"m3d":"lamp_floor_square","tint":{"shade":"#f8fafc"},"launch":"3d"}'::jsonb, 415, false),
  ('light_wall_white', 'light', 'โคมไฟติดผนังสีขาว', 'White Wall Lamp', 160, 1, 1, false, true, true, 'lamp', false, false, '{"m3d":"lamp_wall","tint":{"shade":"#f8fafc"},"launch":"3d"}'::jsonb, 416, false),
  ('plant_cactus_sage', 'plant', 'กระบองเพชรจิ๋วสีเขียวเสจ', 'Sage Mini Cactus', 90, 1, 1, false, true, false, null, false, false, '{"m3d":"plant_small_a","tint":{"plant":"#a3b18a","wood":"#f8fafc"},"launch":"3d"}'::jsonb, 409, false),
  ('plant_cactus_teal', 'plant', 'กระบองเพชรจิ๋วสีเขียวทีล', 'Teal Mini Cactus', 90, 1, 1, false, true, false, null, false, false, '{"m3d":"plant_small_a","tint":{"plant":"#14b8a6","wood":"#f8fafc"},"launch":"3d"}'::jsonb, 410, false),
  ('rug_rounded_rose', 'rug', 'พรมวงรีสีชมพูกุหลาบ', 'Rose Oval Rug', 220, 3, 2, true, true, false, null, false, false, '{"m3d":"rug_rounded","tint":{"fabric":"#f8a29d","fabric2":"#9f1239"},"launch":"3d"}'::jsonb, 417, false),
  ('rug_rounded_mint', 'rug', 'พรมวงรีสีมิ้นต์', 'Mint Oval Rug', 220, 3, 2, true, true, false, null, false, false, '{"m3d":"rug_rounded","tint":{"fabric":"#7fd8be","fabric2":"#047857"},"launch":"3d"}'::jsonb, 418, false),
  ('rug_rounded_sky', 'rug', 'พรมวงรีสีฟ้าใส', 'Sky Oval Rug', 220, 3, 2, true, true, false, null, false, false, '{"m3d":"rug_rounded","tint":{"fabric":"#8ec5ff","fabric2":"#1e40af"},"launch":"3d"}'::jsonb, 419, false),
  ('decor_pillows_rose', 'decor', 'กองหมอนอิงสีชมพูกุหลาบ', 'Rose Pillow Pile', 80, 1, 1, true, true, false, null, false, false, '{"m3d":"pillow_pile","tint":{"fabric":"#f8a29d"},"launch":"3d"}'::jsonb, 401, false),
  ('decor_pillows_sky', 'decor', 'กองหมอนอิงสีฟ้าใส', 'Sky Pillow Pile', 80, 1, 1, true, true, false, null, false, false, '{"m3d":"pillow_pile","tint":{"fabric":"#8ec5ff"},"launch":"3d"}'::jsonb, 402, false),
  ('decor_pillows_sun', 'decor', 'กองหมอนอิงสีเหลืองทานตะวัน', 'Sun Pillow Pile', 80, 1, 1, true, true, false, null, false, false, '{"m3d":"pillow_pile","tint":{"fabric":"#fcd34d"},"launch":"3d"}'::jsonb, 403, false),
  ('decor_pillows_lavender', 'decor', 'กองหมอนอิงสีลาเวนเดอร์', 'Lavender Pillow Pile', 80, 1, 1, true, true, false, null, false, false, '{"m3d":"pillow_pile","tint":{"fabric":"#c4b5fd"},"launch":"3d"}'::jsonb, 404, false),
  ('decor_box_open', 'decor', 'กล่องกระดาษเปิดฝา', 'Open Cardboard Box', 40, 1, 1, false, true, false, null, false, false, '{"m3d":"box_open","tint":{},"launch":"3d"}'::jsonb, 405, false),
  ('decor_bear_plaque', 'wall_decor', 'ป้ายหัวหมีไม้ติดผนัง', 'Bear Wall Plaque', 260, 1, 1, false, true, true, null, false, false, '{"m3d":"bear_plaque","tint":{},"launch":"3d"}'::jsonb, 401, false),
  ('decor_wall_cabinet', 'wall_decor', 'ตู้แขวนผนังเล็ก', 'Small Wall Cabinet', 150, 1, 1, false, true, true, null, false, false, '{"m3d":"wall_cabinet","tint":{"wood":"#f4f1ea"},"launch":"3d"}'::jsonb, 402, false),
  ('decor_wall_hook', 'wall_decor', 'ราวตะขอแขวนเสื้อติดผนัง', 'Wall Coat Hooks', 90, 1, 1, false, true, true, null, false, false, '{"m3d":"wall_coat_hook","tint":{},"launch":"3d"}'::jsonb, 403, false),
  ('decor_wall_panel_oak', 'wall_decor', 'แผ่นไม้ตกแต่งผนังไม้โอ๊ค', 'Oak Wall Panel', 70, 1, 1, false, true, true, null, false, false, '{"m3d":"wall_panel","tint":{"wood":"#d4a373"},"launch":"3d"}'::jsonb, 404, false),
  ('decor_wall_panel_walnut', 'wall_decor', 'แผ่นไม้ตกแต่งผนังไม้วอลนัท', 'Walnut Wall Panel', 70, 1, 1, false, true, true, null, false, false, '{"m3d":"wall_panel","tint":{"wood":"#8b5e3c"},"launch":"3d"}'::jsonb, 405, false),
  ('decor_wall_panel_birch', 'wall_decor', 'แผ่นไม้ตกแต่งผนังไม้เบิร์ช', 'Birch Wall Panel', 70, 1, 1, false, true, true, null, false, false, '{"m3d":"wall_panel","tint":{"wood":"#f4f1ea"},"launch":"3d"}'::jsonb, 406, false),
  ('decor_wall_mirror_sun', 'wall_decor', 'กระจกกรอบสีเหลืองทานตะวัน', 'Sun Frame Mirror', 200, 1, 1, false, true, true, null, false, false, '{"m3d":"wall_mirror","tint":{"wood":"#fcd34d"},"launch":"3d"}'::jsonb, 407, false),
  ('decor_wall_mirror_charcoal', 'wall_decor', 'กระจกกรอบสีเทาถ่าน', 'Charcoal Frame Mirror', 200, 1, 1, false, true, true, null, false, false, '{"m3d":"wall_mirror","tint":{"wood":"#4b5563"},"launch":"3d"}'::jsonb, 408, false)
on conflict (code) do update set asset_meta = sbc.room_catalog.asset_meta || excluded.asset_meta;

-- ── 4) ปิดการขายสินค้าที่ไม่มีโมเดล 3D ตรงชนิด + คืนเงินกระต่ายตามที่จ่ายจริง ───────────────
select sbc.room_retire_items(array['furn_aquarium', 'furn_arcade', 'furn_piano', 'furn_drum_kit', 'furn_fireplace', 'furn_bunny_hutch', 'furn_lab_bench', 'furn_whiteboard', 'furn_canopy_bed', 'furn_bear_statue', 'furn_jukebox', 'decor_fishbowl', 'decor_globe', 'decor_gold_bunny', 'decor_trophy', 'decor_xmas_tree', 'decor_teddy', 'decor_record', 'light_candles', 'light_disco', 'light_fairy', 'light_moon', 'light_neon_sb', 'plant_hanging', 'decor_art_mountain', 'decor_clock_wall', 'wall_calendar', 'wall_certificate', 'wall_dartboard', 'wall_poster_sb', 'wall_world_map', 'win_arch', 'win_heart', 'win_lab_round', 'win_stained']::text[], 'win_classic');

grant execute on function api.adm_room_catalog_all(text) to anon, authenticated, service_role;
grant execute on function api.adm_room_item_save(text, jsonb) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('115_my_room_3d_catalog') on conflict do nothing;
commit;
notify pgrst, 'reload schema';

