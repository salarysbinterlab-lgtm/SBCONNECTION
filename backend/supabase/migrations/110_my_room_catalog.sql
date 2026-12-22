-- =====================================================================
-- 110_my_room_catalog.sql — 🛋️ My Room Phase 2: แคตตาล็อกเฟอร์นิเจอร์ พื้น ผนัง หน้าต่าง แฟชั่น & ร้านค้า
--   1. ตาราง sbc.room_catalog (55+ รายการ ครบทุกหมวด พร้อม Starter Pack ฟรี)
--   2. ตาราง sbc.room_inventory (คลังไอเทมของพนักงานแต่ละคน)
--   3. Helper sbc.room_ensure_starter(p_emp) แจก Starter Pack ฟรีอัตโนมัติ
--   4. APIs: room_shop_list, room_shop_buy (จ่ายด้วยธนบัตรกระต่าย 💵 เท่านั้น), adm_room_item_save
-- =====================================================================

create table if not exists sbc.room_catalog (
  code       text primary key,
  category   text not null check (category in ('floor', 'wall', 'window', 'furniture', 'rug', 'decor', 'hair', 'face', 'top', 'bottom', 'shoes', 'hat')),
  name_th    text not null,
  name_en    text not null,
  price      int  not null default 0 check (price >= 0),
  grid_w     smallint not null default 1 check (grid_w between 1 and 4),
  grid_h     smallint not null default 1 check (grid_h between 1 and 4),
  walkable   boolean not null default false,
  rotatable  boolean not null default true,
  wall_only  boolean not null default false,
  interact   text,                                    -- 'wardrobe' | 'sit' | 'bed' | 'lamp' | 'tv' | null
  is_starter boolean not null default false,
  protected  boolean not null default false,          -- true = ห้ามลบออกจากห้อง (ตู้เสื้อผ้าหลัก)
  asset_meta jsonb not null default '{}'::jsonb,
  sort_order int  not null default 100,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists ix_room_catalog_cat on sbc.room_catalog (category, active, sort_order);

create table if not exists sbc.room_inventory (
  emp_id    text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  item_code text not null references sbc.room_catalog(code) on update cascade on delete cascade,
  qty       int  not null default 1 check (qty >= 1),
  owned_at  timestamptz not null default now(),
  primary key (emp_id, item_code)
);
create index if not exists ix_room_inventory_emp on sbc.room_inventory (emp_id);

revoke all on table sbc.room_catalog, sbc.room_inventory from public, anon, authenticated;
grant all on table sbc.room_catalog, sbc.room_inventory to service_role;

insert into sbc.messages (code, th, en) values
  ('E_ITEM_OWNED', 'คุณมีไอเทมชิ้นนี้อยู่ในคลังแล้ว', 'You already own this item')
on conflict (code) do update set th = excluded.th, en = excluded.en;

-- ── Seed 56 รายการ (ครบทุกหมวด: พื้น · ผนัง · หน้าต่าง · เฟอร์นิเจอร์ · พรม · ของแต่ง · แฟชั่น) ──
insert into sbc.room_catalog (code, category, name_th, name_en, price, grid_w, grid_h, walkable, rotatable, wall_only, interact, is_starter, protected, asset_meta, sort_order) values
  -- 🪵 พื้น (Floors · 6 ลาย)
  ('floor_wood_warm',  'floor', 'พื้นไม้สนอบอุ่น',        'Warm Pine Wood',       0,   1, 1, true, false, false, null, true,  false, '{"style":"wood_warm","c1":"#c98a4b","c2":"#b5763a","step":"wood"}', 10),
  ('floor_checker',    'floor', 'กระเบื้องหมากรุกครัว',    'Stardew Checker Tile', 150, 1, 1, true, false, false, null, false, false, '{"style":"checker","c1":"#e2e8f0","c2":"#94a3b8","step":"tile"}', 11),
  ('floor_oak_dark',   'floor', 'พื้นไม้โอ๊คเข้มหรู',       'Dark Oak Planks',      220, 1, 1, true, false, false, null, false, false, '{"style":"wood_dark","c1":"#7c4d2b","c2":"#5e381d","step":"wood"}', 12),
  ('floor_mint_tile',  'floor', 'กระเบื้องหินอ่อนมิ้นต์ SB', 'SB Mint Marble',      320, 1, 1, true, false, false, null, false, false, '{"style":"marble","c1":"#d1fae5","c2":"#99f6e4","step":"tile"}', 13),
  ('floor_cherry',     'floor', 'พื้นไม้เชอร์รี่พาสเทล',    'Cherry Blossom Wood',  380, 1, 1, true, false, false, null, false, false, '{"style":"wood_cherry","c1":"#d69e8e","c2":"#be8070","step":"wood"}', 14),
  ('floor_garden',     'floor', 'พื้นหญ้าสวนในร่ม',        'Indoor Garden Grass',  450, 1, 1, true, false, false, null, false, false, '{"style":"grass","c1":"#65a30d","c2":"#4d7c0f","step":"rug"}', 15),

  -- 🎨 ผนัง (Walls · 6 ลาย)
  ('wall_cream',       'wall',  'ผนังไม้ครีมอบอุ่น',       'Warm Cream Wainscot',  0,   1, 1, false, false, false, null, true,  false, '{"style":"panel","c1":"#f5e6c8","c2":"#d4a373"}', 20),
  ('wall_stardew',     'wall',  'ผนังไม้สน Stardew',       'Stardew Honey Wood',   160, 1, 1, false, false, false, null, false, false, '{"style":"wood","c1":"#e9c48b","c2":"#b87d3b"}', 21),
  ('wall_mint_sb',     'wall',  'ผนังเขียวมิ้นต์ SB',       'SB Mint Wallpaper',    240, 1, 1, false, false, false, null, false, false, '{"style":"stripe","c1":"#ccfbf1","c2":"#5eead4"}', 22),
  ('wall_brick',       'wall',  'ผนังอิฐลอฟท์อบอุ่น',      'Cozy Loft Brick',      300, 1, 1, false, false, false, null, false, false, '{"style":"brick","c1":"#c26d53","c2":"#9a4d38"}', 23),
  ('wall_pastel',      'wall',  'ผนังชมพูพีชพาสเทล',       'Pastel Peach Wall',    280, 1, 1, false, false, false, null, false, false, '{"style":"dots","c1":"#ffe4e6","c2":"#fda4af"}', 24),
  ('wall_starry',      'wall',  'ผนังท้องฟ้าดาวระยิบ',      'Starry Night Wall',    480, 1, 1, false, false, false, null, false, false, '{"style":"starry","c1":"#1e293b","c2":"#312e81"}', 25),

  -- 🪟 หน้าต่าง (Windows · 4 แบบ)
  ('win_classic',      'window', 'หน้าต่างไม้คลาสสิก',      'Classic Wooden Window', 0,   2, 1, false, false, true, null, true,  false, '{"style":"classic","frame":"#8b5a2b"}', 30),
  ('win_arch',         'window', 'หน้าต่างโค้งวิวสวน',      'Arched Garden Window',  260, 2, 1, false, false, true, null, false, false, '{"style":"arch","frame":"#a16207"}', 31),
  ('win_modern',       'window', 'หน้าต่างบานใหญ่โมเดิร์น',  'Modern Panorama Glass', 420, 3, 1, false, false, true, null, false, false, '{"style":"modern","frame":"#334155"}', 32),
  ('win_lab_round',    'window', 'หน้าต่างกลมแล็บอวกาศ',    'SB Lab Porthole',       520, 2, 1, false, false, true, null, false, false, '{"style":"round","frame":"#0f766e"}', 33),

  -- 🛋️ เฟอร์นิเจอร์ (Furniture · 18 ชิ้น)
  ('furn_wardrobe_main', 'furniture', '🚪 ตู้เสื้อผ้าหลัก (แต่งตัว)', 'Master Wardrobe',      0,   2, 1, false, true,  false, 'wardrobe', true,  true,  '{"kind":"wardrobe","c1":"#8b5a2b","c2":"#f5d0a9"}', 40),
  ('furn_bed_basic',     'furniture', 'เตียงไม้สนอบอุ่น',           'Cozy Pine Bed',         0,   2, 2, false, true,  false, 'bed',      true,  false, '{"kind":"bed","c1":"#92400e","c2":"#38bdf8","c3":"#fef3c7"}', 41),
  ('furn_bed_pastel',    'furniture', 'เตียงเจ้าหญิงพาสเทล',        'Pastel Cloud Bed',      450, 2, 2, false, true,  false, 'bed',      false, false, '{"kind":"bed","c1":"#f472b6","c2":"#fbcfe8","c3":"#ffffff"}', 42),
  ('furn_bed_neon',      'furniture', 'เตียงเกมเมอร์ SB Neon',      'SB Neon Gamer Bed',     620, 2, 2, false, true,  false, 'bed',      false, false, '{"kind":"bed","c1":"#1e293b","c2":"#00c3b3","c3":"#a855f7"}', 43),
  ('furn_table_basic',   'furniture', 'โต๊ะไม้กลมเริ่มต้น',          'Wooden Side Table',     0,   2, 1, false, true,  false, null,       true,  false, '{"kind":"table","c1":"#b45309","c2":"#d97706"}', 44),
  ('furn_chair_basic',   'furniture', 'เก้าอี้ไม้น่ารัก',            'Wooden Chair',          0,   1, 1, false, true,  false, 'sit',      true,  false, '{"kind":"chair","c1":"#a16207","c2":"#fde68a"}', 45),
  ('furn_sofa_cream',    'furniture', 'โซฟาครีมนุ่ม 2 ที่นั่ง',       'Cream Cozy Sofa',       320, 2, 1, false, true,  false, 'sit',      false, false, '{"kind":"sofa","c1":"#fef3c7","c2":"#d97706"}', 46),
  ('furn_sofa_mint',     'furniture', 'โซฟามิ้นต์ SB 3 ที่นั่ง',      'SB Mint Lounge Sofa',   540, 3, 1, false, true,  false, 'sit',      false, false, '{"kind":"sofa","c1":"#14b8a6","c2":"#0f766e"}', 47),
  ('furn_pc_gaming',     'furniture', 'โต๊ะคอมเกมมิ่ง RGB',          'RGB Gaming Desk',       680, 2, 1, false, true,  false, null,       false, false, '{"kind":"pc_desk","c1":"#1e293b","c2":"#38bdf8","c3":"#a855f7"}', 48),
  ('furn_kitchen_set',   'furniture', 'เคาน์เตอร์ครัว Stardew',      'Stardew Kitchen',       580, 3, 1, false, true,  false, null,       false, false, '{"kind":"kitchen","c1":"#b45309","c2":"#e2e8f0"}', 49),
  ('furn_fridge',        'furniture', 'ตู้เย็นมินิมอล',              'Retro Mint Fridge',     360, 1, 1, false, true,  false, null,       false, false, '{"kind":"fridge","c1":"#99f6e4","c2":"#0f766e"}', 50),
  ('furn_tv_retro',      'furniture', 'ทีวีย้อนยุค Stardew',         'Retro Box TV',          290, 2, 1, false, true,  false, 'tv',       false, false, '{"kind":"tv","c1":"#78350f","c2":"#334155"}', 51),
  ('furn_tv_4k',         'furniture', 'ทีวีจอแบน 4K โฮมเธียเตอร์',   '4K Smart TV Stand',     590, 2, 1, false, true,  false, 'tv',       false, false, '{"kind":"tv_4k","c1":"#0f172a","c2":"#38bdf8"}', 52),
  ('furn_bookshelf',     'furniture', 'ชั้นหนังสือไม้ใหญ่',          'Tall Bookshelf',        340, 2, 1, false, true,  false, null,       false, false, '{"kind":"bookshelf","c1":"#7c2d12","c2":"#f59e0b"}', 53),
  ('furn_bear_statue',   'furniture', 'รูปปั้นหมีไม้ Stardew',       'Wooden Bear Statue',    490, 1, 2, false, true,  false, null,       false, false, '{"kind":"bear","c1":"#92400e","c2":"#b45309"}', 54),
  ('furn_aquarium',      'furniture', 'ตู้ปลานีออนเรืองแสง',         'Neon Fish Aquarium',    650, 2, 1, false, true,  false, 'lamp',     false, false, '{"kind":"aquarium","c1":"#0ea5e9","c2":"#38bdf8"}', 55),
  ('furn_coffee_bar',    'furniture', 'บาร์ชงกาแฟบาริสต้า',          'Barista Coffee Bar',    520, 2, 1, false, true,  false, null,       false, false, '{"kind":"coffee","c1":"#451a03","c2":"#d97706"}', 56),
  ('furn_piano',         'furniture', 'เปียโนไม้คลาสสิก',           'Classic Upright Piano', 780, 2, 1, false, true,  false, null,       false, false, '{"kind":"piano","c1":"#3b1d0c","c2":"#f8fafc"}', 57),

  -- 🧶 พรม (Rugs · walkable = true · 4 ชิ้น)
  ('rug_welcome',        'rug', 'พรมต้อนรับหน้าประตู',        'Welcome Mat',            0,   2, 1, true, true, false, null, true,  false, '{"kind":"rug","c1":"#b45309","c2":"#fde68a"}', 60),
  ('rug_bunny_sb',       'rug', 'พรมกลมหน้ากระต่าย SB',      'SB Bunny Round Rug',     280, 2, 2, true, false, false, null, false, false, '{"kind":"rug_bunny","c1":"#ecfdf5","c2":"#14b8a6"}', 61),
  ('rug_cozy_red',       'rug', 'พรมทอวินเทจ Stardew',       'Vintage Woven Rug',      240, 3, 2, true, true, false, null, false, false, '{"kind":"rug_woven","c1":"#991b1b","c2":"#f59e0b"}', 62),
  ('rug_galaxy',         'rug', 'พรมกาแล็กซีวิบวับ',         'Galaxy Starlight Rug',   460, 3, 2, true, false, false, null, false, false, '{"kind":"rug_galaxy","c1":"#312e81","c2":"#38bdf8"}', 63),

  -- 🌿 ของตกแต่ง (Decor · 6 ชิ้น)
  ('decor_plant_basic',  'decor', 'กระถางต้นไม้เล็ก',        'Potted Plant',           0,   1, 1, false, false, false, null,   true,  false, '{"kind":"plant","c1":"#16a34a","c2":"#b45309"}', 70),
  ('decor_lamp_warm',    'decor', 'โคมไฟตั้งพื้นแสงอุ่น',    'Warm Floor Lamp',        220, 1, 1, false, false, false, 'lamp', false, false, '{"kind":"lamp","c1":"#fef08a","c2":"#92400e"}', 71),
  ('decor_monstera',     'decor', 'ต้นมอนสเตอร่าใบใหญ่',     'Big Monstera Pot',       290, 1, 1, false, false, false, null,   false, false, '{"kind":"monstera","c1":"#15803d","c2":"#f8fafc"}', 72),
  ('decor_bunny_plush',  'decor', 'ตุ๊กตากระต่าย SB ยักษ์',  'Giant SB Bunny Plush',   420, 1, 1, false, true,  false, null,   false, false, '{"kind":"plush","c1":"#ffffff","c2":"#14b8a6"}', 73),
  ('decor_art_mountain', 'decor', 'กรอบรูปวิวภูเขา Stardew', 'Mountain Painting',      250, 2, 1, false, false, true,  null,   false, false, '{"kind":"painting","c1":"#0ea5e9","c2":"#16a34a"}', 74),
  ('decor_clock_wall',   'decor', 'นาฬิกาแขวนวินเทจ',        'Vintage Wall Clock',     190, 1, 1, false, false, true,  null,   false, false, '{"kind":"clock","c1":"#fef3c7","c2":"#78350f"}', 75),

  -- 👗 แฟชั่นแต่งตัว (Avatar Fashion · 16 ชิ้น)
  ('hair_short_neat',    'hair',   'ทรงผมสั้นเรียบร้อย',      'Neat Short Hair',        0,   1, 1, true, false, false, null, true,  false, '{"style":"short"}', 80),
  ('hair_long_wave',     'hair',   'ทรงผมยาวลอนน่ารัก',      'Long Wavy Hair',         0,   1, 1, true, false, false, null, true,  false, '{"style":"long"}', 81),
  ('hair_bob_cute',      'hair',   'ทรงผมบ๊อบสั้นคิ้วท์',     'Cute Bob Cut',           180, 1, 1, true, false, false, null, false, false, '{"style":"bob"}', 82),
  ('hair_spiky_cool',    'hair',   'ทรงผมตั้งสุดเท่',         'Cool Spiky Hair',        220, 1, 1, true, false, false, null, false, false, '{"style":"spiky"}', 83),
  ('hair_twintail',      'hair',   'ทรงผมแกละคู่สดใส',        'Twin Tails',             260, 1, 1, true, false, false, null, false, false, '{"style":"twintail"}', 84),

  ('top_tee_basic',      'top',    'เสื้อยืดลำลอง',           'Casual T-Shirt',         0,   1, 1, true, false, false, null, true,  false, '{"style":"tee"}', 90),
  ('top_lab_coat',       'top',    'เสื้อกาวน์นักวิทย์ SB',    'SB Lab Coat',            280, 1, 1, true, false, false, null, false, false, '{"style":"labcoat"}', 91),
  ('top_hoodie_cozy',    'top',    'เสื้อฮู้ดดี้สุดชิค',       'Cozy Hoodie',            240, 1, 1, true, false, false, null, false, false, '{"style":"hoodie"}', 92),
  ('top_suit_exec',      'top',    'สูทผู้บริหารสุดหรู',       'Executive Suit',         390, 1, 1, true, false, false, null, false, false, '{"style":"suit"}', 93),
  ('top_dress_pastel',   'top',    'ชุดเดรสพาสเทลหวาน',       'Pastel Dress',           340, 1, 1, true, false, false, null, false, false, '{"style":"dress"}', 94),

  ('bottom_jeans',       'bottom', 'กางเกงยีนส์คลาสสิก',      'Classic Jeans',          0,   1, 1, true, false, false, null, true,  false, '{"style":"jeans"}', 100),
  ('bottom_skirt',       'bottom', 'กระโปรงพลีทน่ารัก',       'Pleated Skirt',          0,   1, 1, true, false, false, null, true,  false, '{"style":"skirt"}', 101),
  ('bottom_shorts',      'bottom', 'กางเกงขาสั้นสบายๆ',       'Comfy Shorts',           140, 1, 1, true, false, false, null, false, false, '{"style":"shorts"}', 102),

  ('shoes_sneaker',      'shoes',  'รองเท้าผ้าใบลำลอง',       'Casual Sneakers',        0,   1, 1, true, false, false, null, true,  false, '{"style":"sneaker"}', 110),
  ('shoes_boots',        'shoes',  'รองเท้าบูท Stardew',      'Stardew Boots',          190, 1, 1, true, false, false, null, false, false, '{"style":"boots"}', 111),

  ('hat_bunny_ears',     'hat',    'ที่คาดผมหูกระต่าย SB',    'SB Bunny Headband',      320, 1, 1, true, false, false, null, false, false, '{"style":"bunny_ears"}', 120),
  ('hat_headset',        'hat',    'หูฟังเกมมิ่ง RGB',        'RGB Gaming Headset',     380, 1, 1, true, false, false, null, false, false, '{"style":"headset"}', 121),
  ('hat_crown_gold',     'hat',    'มงกุฎทองแชมป์เปี้ยน',     'Golden Champion Crown',  750, 1, 1, true, false, false, null, false, false, '{"style":"crown"}', 122),
  ('hat_straw',          'hat',    'หมวกฟางชาวไร่ Stardew',   'Stardew Straw Hat',      260, 1, 1, true, false, false, null, false, false, '{"style":"straw"}', 123)
on conflict (code) do nothing;

-- ── Helper: แจก Starter Pack ฟรีอัตโนมัติให้พนักงานทุกคนเมื่อเข้าห้อง/ร้านค้าครั้งแรก ────────
create or replace function sbc.room_ensure_starter(p_emp text)
returns void language plpgsql volatile set search_path = pg_catalog, sbc as $$
begin
  insert into sbc.room_inventory (emp_id, item_code, qty)
  select p_emp, c.code, 1
    from sbc.room_catalog c
   where c.is_starter = true and c.active = true
  on conflict (emp_id, item_code) do nothing;
end $$;

-- ── API 1: รายการสินค้าใน SB House Shop (พร้อมสถานะ owned + ยอดธนบัตรกระต่าย) ──────────────
create or replace function api.room_shop_list(p_token text, p_category text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp   text;
  v_cat   text := nullif(lower(btrim(coalesce(p_category, ''))), '');
  v_bal   int := 0;
  v_items jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  perform sbc.room_ensure_starter(v_emp);
  insert into sbc.bunny_wallets (emp_id) values (v_emp) on conflict (emp_id) do nothing;
  select coalesce(balance, 0) into v_bal from sbc.bunny_wallets where emp_id = v_emp;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb) into v_items
  from (
    select
      c.code, c.category, c.name_th, c.name_en, c.price,
      c.grid_w, c.grid_h, c.walkable, c.rotatable, c.wall_only,
      c.interact, c.is_starter, c.protected, c.asset_meta,
      (i.item_code is not null) as owned,
      coalesce(i.qty, 0) as qty
    from sbc.room_catalog c
    left join sbc.room_inventory i on i.emp_id = v_emp and i.item_code = c.code
    where c.active = true and (v_cat is null or c.category = v_cat)
    order by c.sort_order asc, c.price asc, c.code asc
  ) t;

  return sbc.ok(jsonb_build_object('balance', v_bal, 'items', v_items));
end $$;

-- ── API 2: ซื้อไอเทมด้วยธนบัตรกระต่าย 💵 เท่านั้น (ไม่ยุ่งกับแต้มบริษัท) ───────────────────
create or replace function api.room_shop_buy(p_token text, p_code text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp  text;
  v_item sbc.room_catalog%rowtype;
  v_w    sbc.bunny_wallets%rowtype;
  v_bal  int;
  v_multi boolean;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  select * into v_item from sbc.room_catalog where code = btrim(coalesce(p_code, '')) and active = true;
  if not found then return sbc.err('E_NOT_FOUND'); end if;

  -- เฟอร์นิเจอร์/พรม/ของตกแต่งซื้อซ้ำเพิ่มจำนวน (qty) ได้ · ส่วนพื้น/ผนัง/หน้าต่าง/แฟชั่นซื้อครั้งเดียว
  v_multi := v_item.category in ('furniture', 'rug', 'decor') and not v_item.protected;
  if not v_multi and exists (select 1 from sbc.room_inventory where emp_id = v_emp and item_code = v_item.code) then
    return sbc.err('E_ITEM_OWNED');
  end if;

  insert into sbc.bunny_wallets (emp_id) values (v_emp) on conflict (emp_id) do nothing;
  select * into v_w from sbc.bunny_wallets where emp_id = v_emp for update;
  if v_w.balance < v_item.price then return sbc.err('E_BUCKS_LOW'); end if;

  v_bal := v_w.balance - v_item.price;
  update sbc.bunny_wallets
     set balance     = v_bal,
         total_spent = total_spent + v_item.price,
         updated_at  = now()
   where emp_id = v_emp;

  insert into sbc.room_inventory (emp_id, item_code, qty)
  values (v_emp, v_item.code, 1)
  on conflict (emp_id, item_code) do update set qty = sbc.room_inventory.qty + 1;

  if v_item.price > 0 then
    insert into sbc.bunny_ledger (emp_id, amount, balance_after, kind, ref_id, note)
    values (v_emp, -v_item.price, v_bal, 'shop_buy', v_item.code, 'ซื้อ ' || v_item.name_th);
    perform sbc.log_event(v_emp, 'BUCKS_SPEND', 'room_catalog', v_item.code, null,
      jsonb_build_object('price', v_item.price, 'item', v_item.name_th));
  end if;

  return sbc.ok(jsonb_build_object('bought', true, 'code', v_item.code, 'balance', v_bal));
end $$;

-- ── API 3: Admin เพิ่ม/แก้ไขราคา/เปิด-ปิดสินค้าใน SB House Shop ────────────────────────────
create or replace function api.adm_room_item_save(p_token text, p_item jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_adm  text;
  v_code text := lower(regexp_replace(btrim(coalesce(p_item->>'code', '')), '[^a-z0-9_]', '', 'g'));
  v_cat  text := lower(btrim(coalesce(p_item->>'category', 'furniture')));
begin
  v_adm := sbc.admin_emp(p_token, 'games.manage');
  if v_adm is null then return sbc.err('E_FORBIDDEN'); end if;
  if v_code = '' or length(v_code) > 48 then return sbc.err('E_INVALID'); end if;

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
    coalesce(p_item->'asset_meta', '{}'::jsonb),
    coalesce((p_item->>'sort_order')::int, 100),
    coalesce((p_item->>'active')::boolean, true)
  )
  on conflict (code) do update set
    name_th    = excluded.name_th,
    name_en    = excluded.name_en,
    price      = excluded.price,
    active     = excluded.active,
    sort_order = excluded.sort_order;

  perform sbc.log_event(v_adm, 'BUCKS_ADMIN', 'room_catalog', v_code, null, jsonb_build_object('price', (p_item->>'price')::int));
  return sbc.ok(jsonb_build_object('saved', true, 'code', v_code));
end $$;

grant execute on function api.room_shop_list(text, text) to anon, authenticated, service_role;
grant execute on function api.room_shop_buy(text, text) to anon, authenticated, service_role;
grant execute on function api.adm_room_item_save(text, jsonb) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('110_my_room_catalog') on conflict do nothing;
notify pgrst, 'reload schema';
