-- =====================================================================
-- 114_my_room_detail_pack.sql — 🎨 My Room Detail Pack (Deep Detail Upgrade)
--   1. ขยายหมวดแคตตาล็อก: ของแต่งบ้าน (light · plant · wall_decor) + ของแต่งตัว (glasses · acc · back · vibe)
--   2. ขยาย sbc.room_avatars: ตา · สีตา · คิ้ว · ปาก · แก้มแดง · แว่น · เครื่องประดับคอ · ของสะพายหลัง · บุคลิกภาพ · สีขนกระต่าย · สีผ้าพันคอ · สีรองเท้า · รูปร่าง
--   3. เพิ่มสินค้า 110+ รายการ (บ้าน 60+ · แฟชั่น 70+ · บุคลิกภาพ 12 แบบ) พร้อมหมวดย่อยห้องนอน/นั่งเล่น/ครัว/ทำงาน/ห้องน้ำ/บันเทิง
--   4. อัปเกรด room_avatar_save (ตรวจความเป็นเจ้าของไอเทมกันโกง) + room_shop_buy (ซื้อซ้ำได้ทุกหมวดของแต่งบ้าน)
-- =====================================================================

alter table sbc.room_catalog drop constraint if exists room_catalog_category_check;
alter table sbc.room_catalog add constraint room_catalog_category_check check (category in (
  'floor', 'wall', 'window', 'furniture', 'rug', 'decor', 'light', 'plant', 'wall_decor',
  'hair', 'face', 'top', 'bottom', 'shoes', 'hat', 'glasses', 'acc', 'back', 'vibe'
));

alter table sbc.room_avatars
  add column if not exists eyes        text    not null default 'round',
  add column if not exists eye_color   text    not null default '#0f172a',
  add column if not exists brows       text    not null default 'soft',
  add column if not exists mouth       text    not null default 'smile',
  add column if not exists blush       boolean not null default true,
  add column if not exists glasses     text    not null default '',
  add column if not exists acc         text    not null default '',
  add column if not exists back        text    not null default '',
  add column if not exists vibe        text    not null default 'vibe_cheerful',
  add column if not exists fur_color   text    not null default '#ffffff',
  add column if not exists scarf_color text    not null default '#14b8a6',
  add column if not exists shoes_color text    not null default '#f8fafc',
  add column if not exists build       text    not null default 'normal';

-- ── จัดหมวดย่อยของเฟอร์นิเจอร์เดิม + ย้ายหมวดให้ถูกต้อง ──────────────────────────────────
update sbc.room_catalog set asset_meta = asset_meta || '{"sub":"bedroom"}'::jsonb where code in ('furn_wardrobe_main', 'furn_bed_basic', 'furn_bed_pastel', 'furn_bed_neon');
update sbc.room_catalog set asset_meta = asset_meta || '{"sub":"living"}'::jsonb  where code in ('furn_table_basic', 'furn_chair_basic', 'furn_sofa_cream', 'furn_sofa_mint', 'furn_tv_retro', 'furn_tv_4k');
update sbc.room_catalog set asset_meta = asset_meta || '{"sub":"kitchen"}'::jsonb where code in ('furn_kitchen_set', 'furn_fridge', 'furn_coffee_bar');
update sbc.room_catalog set asset_meta = asset_meta || '{"sub":"office"}'::jsonb  where code in ('furn_pc_gaming', 'furn_bookshelf');
update sbc.room_catalog set asset_meta = asset_meta || '{"sub":"fun"}'::jsonb     where code in ('furn_bear_statue', 'furn_aquarium', 'furn_piano');
update sbc.room_catalog set category = 'plant'      where code in ('decor_plant_basic', 'decor_monstera');
update sbc.room_catalog set category = 'light'      where code in ('decor_lamp_warm');
update sbc.room_catalog set category = 'wall_decor' where code in ('decor_art_mountain', 'decor_clock_wall');

-- ── Seed ของแต่งบ้าน 60+ รายการ ────────────────────────────────────────────────────────
insert into sbc.room_catalog (code, category, name_th, name_en, price, grid_w, grid_h, walkable, rotatable, wall_only, interact, is_starter, protected, asset_meta, sort_order) values
  -- 🛏️ ห้องนอน
  ('furn_bunk_bed',      'furniture', 'เตียงสองชั้นผจญภัย',        'Adventure Bunk Bed',     480, 2, 2, false, true,  false, 'bed',  false, false, '{"kind":"bunk","c1":"#a16207","c2":"#38bdf8","c3":"#fca5a5","sub":"bedroom"}', 201),
  ('furn_canopy_bed',    'furniture', 'เตียงเจ้าหญิงมีม่านระบาย',   'Royal Canopy Bed',       820, 2, 2, false, true,  false, 'bed',  false, false, '{"kind":"canopy","c1":"#f9a8d4","c2":"#fdf2f8","c3":"#e879f9","sub":"bedroom"}', 202),
  ('furn_nightstand',    'furniture', 'โต๊ะข้างเตียงพร้อมโคมเล็ก',  'Nightstand & Lamp',      140, 1, 1, false, true,  false, 'lamp', false, false, '{"kind":"nightstand","c1":"#92400e","c2":"#fde68a","sub":"bedroom"}', 203),
  ('furn_dresser',       'furniture', 'ตู้ลิ้นชักไม้วินเทจ',         'Vintage Dresser',        260, 2, 1, false, true,  false, null,   false, false, '{"kind":"dresser","c1":"#b45309","c2":"#fcd34d","sub":"bedroom"}', 204),
  ('furn_vanity',        'furniture', 'โต๊ะเครื่องแป้งกระจกไฟ',     'Lighted Vanity',         380, 2, 1, false, true,  false, 'lamp', false, false, '{"kind":"vanity","c1":"#fbcfe8","c2":"#f8fafc","sub":"bedroom"}', 205),
  -- 🛋️ ห้องนั่งเล่น
  ('furn_beanbag',       'furniture', 'บีนแบ็กนุ่มฟู',               'Fluffy Beanbag',         180, 1, 1, false, false, false, 'sit',  false, false, '{"kind":"beanbag","c1":"#f472b6","c2":"#fbcfe8","sub":"living"}', 211),
  ('furn_armchair',      'furniture', 'อาร์มแชร์กำมะหยี่',           'Velvet Armchair',        260, 1, 1, false, true,  false, 'sit',  false, false, '{"kind":"armchair","c1":"#7c3aed","c2":"#c4b5fd","sub":"living"}', 212),
  ('furn_coffee_table',  'furniture', 'โต๊ะกาแฟกระจกกลาง',          'Glass Coffee Table',     200, 2, 1, false, true,  false, null,   false, false, '{"kind":"coffee_table","c1":"#78350f","c2":"#bae6fd","sub":"living"}', 213),
  ('furn_fireplace',     'furniture', 'เตาผิงอิฐอบอุ่น',             'Cozy Brick Fireplace',   720, 2, 1, false, false, false, 'lamp', false, false, '{"kind":"fireplace","c1":"#9a3412","c2":"#f97316","sub":"living"}', 214),
  ('furn_sofa_pink',     'furniture', 'โซฟาชมพูมาร์ชเมลโลว์',        'Marshmallow Pink Sofa',  360, 2, 1, false, true,  false, 'sit',  false, false, '{"kind":"sofa","c1":"#f9a8d4","c2":"#db2777","sub":"living"}', 215),
  -- 🍳 ครัว
  ('furn_stove',         'furniture', 'เตาอบย้อนยุค',                'Retro Oven Stove',       320, 1, 1, false, true,  false, 'lamp', false, false, '{"kind":"stove","c1":"#e2e8f0","c2":"#ef4444","sub":"kitchen"}', 221),
  ('furn_dining_set',    'furniture', 'ชุดโต๊ะอาหาร 4 ที่นั่ง',      'Dining Set for 4',       420, 2, 2, false, true,  false, 'sit',  false, false, '{"kind":"dining","c1":"#b45309","c2":"#fef3c7","sub":"kitchen"}', 222),
  ('furn_kitchen_island','furniture', 'เคาน์เตอร์ไอส์แลนด์หินอ่อน',  'Marble Kitchen Island',  480, 2, 1, false, true,  false, null,   false, false, '{"kind":"island","c1":"#f1f5f9","c2":"#0f766e","sub":"kitchen"}', 223),
  -- 💻 มุมทำงาน
  ('furn_desk_study',    'furniture', 'โต๊ะอ่านหนังสือไม้โอ๊ค',      'Oak Study Desk',         260, 2, 1, false, true,  false, null,   false, false, '{"kind":"desk","c1":"#a16207","c2":"#fde68a","sub":"office"}', 231),
  ('furn_office_chair',  'furniture', 'เก้าอี้สำนักงานเออร์โกฯ',     'Ergonomic Chair',        180, 1, 1, false, true,  false, 'sit',  false, false, '{"kind":"office_chair","c1":"#1e293b","c2":"#14b8a6","sub":"office"}', 232),
  ('furn_whiteboard',    'furniture', 'ไวท์บอร์ดระดมไอเดีย',         'Brainstorm Whiteboard',  220, 2, 1, false, true,  false, null,   false, false, '{"kind":"whiteboard","c1":"#f8fafc","c2":"#64748b","sub":"office"}', 233),
  ('furn_lab_bench',     'furniture', 'โต๊ะแล็บทดลอง SB Interlab',   'SB Interlab Lab Bench',  560, 2, 1, false, true,  false, 'lamp', false, false, '{"kind":"lab_bench","c1":"#e2e8f0","c2":"#14b8a6","c3":"#a855f7","sub":"office"}', 234),
  -- 🛁 ห้องน้ำ
  ('furn_bathtub',       'furniture', 'อ่างอาบน้ำฟองสบู่',            'Bubble Bathtub',         520, 2, 1, false, true,  false, 'sit',  false, false, '{"kind":"bathtub","c1":"#f8fafc","c2":"#7dd3fc","sub":"bath"}', 241),
  ('furn_bath_sink',     'furniture', 'อ่างล้างหน้ากระจกกลม',        'Round Mirror Sink',      240, 1, 1, false, true,  false, null,   false, false, '{"kind":"bath_sink","c1":"#f1f5f9","c2":"#bae6fd","sub":"bath"}', 242),
  ('furn_shower',        'furniture', 'ห้องอาบน้ำฝักบัวกระจก',       'Glass Shower Booth',     460, 1, 1, false, false, false, null,   false, false, '{"kind":"shower","c1":"#e0f2fe","c2":"#94a3b8","sub":"bath"}', 243),
  -- 🎮 บันเทิง
  ('furn_arcade',        'furniture', 'ตู้เกมอาร์เคดย้อนยุค',         'Retro Arcade Cabinet',   650, 1, 1, false, true,  false, 'tv',   false, false, '{"kind":"arcade","c1":"#7c3aed","c2":"#22d3ee","sub":"fun"}', 251),
  ('furn_jukebox',       'furniture', 'ตู้เพลงจู๊กบ็อกซ์นีออน',      'Neon Jukebox',           590, 1, 1, false, true,  false, 'lamp', false, false, '{"kind":"jukebox","c1":"#be123c","c2":"#fbbf24","sub":"fun"}', 252),
  ('furn_bunny_hutch',   'furniture', 'บ้านน้องกระต่ายสัตว์เลี้ยง',   'Pet Bunny Hutch',        450, 2, 1, false, true,  false, null,   false, false, '{"kind":"hutch","c1":"#d97706","c2":"#fef3c7","sub":"fun"}', 253),
  ('furn_drum_kit',      'furniture', 'กลองชุดร็อคสตาร์',             'Rockstar Drum Kit',      680, 2, 1, false, true,  false, null,   false, false, '{"kind":"drums","c1":"#dc2626","c2":"#e2e8f0","sub":"fun"}', 254),
  ('furn_gaming_chair',  'furniture', 'เก้าอี้เกมมิ่ง RGB',           'RGB Gaming Chair',       340, 1, 1, false, true,  false, 'sit',  false, false, '{"kind":"gaming_chair","c1":"#0f172a","c2":"#ec4899","sub":"fun"}', 255),

  -- 🌿 ต้นไม้
  ('plant_cactus',       'plant', 'กระบองเพชรจิ๋วออกดอก',      'Blooming Cactus',        120, 1, 1, false, false, false, null, false, false, '{"kind":"cactus","c1":"#16a34a","c2":"#f472b6"}', 301),
  ('plant_tulips',       'plant', 'กระถางทิวลิปหลากสี',        'Rainbow Tulips',         150, 1, 1, false, false, false, null, false, false, '{"kind":"tulips","c1":"#ef4444","c2":"#facc15"}', 302),
  ('plant_sunflower',    'plant', 'ทานตะวันยิ้มแฉ่ง',           'Smiling Sunflower',      180, 1, 1, false, false, false, null, false, false, '{"kind":"sunflower","c1":"#facc15","c2":"#78350f"}', 303),
  ('plant_hanging',      'plant', 'ไม้แขวนพลูด่างระย้า',        'Hanging Pothos',         200, 1, 1, false, false, false, null, false, false, '{"kind":"hanging","c1":"#22c55e","c2":"#d6d3d1"}', 304),
  ('plant_bonsai',       'plant', 'บอนไซสนญี่ปุ่น',              'Japanese Bonsai',        260, 1, 1, false, false, false, null, false, false, '{"kind":"bonsai","c1":"#15803d","c2":"#7c2d12"}', 305),
  ('plant_succulents',   'plant', 'ชั้นไม้อวบน้ำคอลเลกชัน',     'Succulent Shelf',        300, 2, 1, false, true,  false, null, false, false, '{"kind":"succulents","c1":"#4ade80","c2":"#a16207"}', 306),
  ('plant_lemon_tree',   'plant', 'ต้นมะนาวในกระถางใหญ่',      'Potted Lemon Tree',      420, 1, 2, false, false, false, null, false, false, '{"kind":"lemon_tree","c1":"#16a34a","c2":"#fde047"}', 307),
  -- 💡 แสงไฟ
  ('light_candles',      'light', 'เทียนหอมอโรมา',              'Aroma Candles',          140, 1, 1, false, false, false, 'lamp', false, false, '{"kind":"candles","c1":"#fef3c7","c2":"#f59e0b"}', 401),
  ('light_lantern',      'light', 'ตะเกียงแคมป์ปิ้ง',            'Camping Lantern',        210, 1, 1, false, false, false, 'lamp', false, false, '{"kind":"lantern","c1":"#0f766e","c2":"#fde047"}', 402),
  ('light_fairy',        'light', 'ไฟประดับดวงดาววิบวับ',       'Twinkle Fairy Lights',   260, 3, 1, true,  true,  false, 'lamp', false, false, '{"kind":"fairy_lights","c1":"#fde047","c2":"#f472b6"}', 403),
  ('light_moon',         'light', 'โคมไฟพระจันทร์ลอยฟ้า',       'Floating Moon Lamp',     380, 1, 1, false, false, false, 'lamp', false, false, '{"kind":"moon_lamp","c1":"#fef9c3","c2":"#94a3b8"}', 404),
  ('light_neon_sb',      'light', 'ป้ายไฟนีออน SB Interlab',     'SB Neon Sign',           520, 2, 1, false, true,  false, 'lamp', false, false, '{"kind":"neon_sign","c1":"#2dd4bf","c2":"#f472b6"}', 405),
  ('light_disco',        'light', 'ลูกบอลดิสโก้หมุนวน',          'Spinning Disco Ball',    680, 1, 1, false, false, false, 'lamp', false, false, '{"kind":"disco","c1":"#e2e8f0","c2":"#a855f7"}', 406),
  -- 🖼️ ของติดผนัง
  ('wall_calendar',      'wall_decor', 'ปฏิทินแขวนน้องกระต่าย',  'Bunny Wall Calendar',     90, 1, 1, false, false, false, null, false, false, '{"kind":"calendar","c1":"#f8fafc","c2":"#ef4444"}', 501),
  ('wall_poster_sb',     'wall_decor', 'โปสเตอร์ SB Interlab',   'SB Interlab Poster',     120, 1, 1, false, false, false, null, false, false, '{"kind":"poster","c1":"#0f766e","c2":"#fde047"}', 502),
  ('wall_certificate',   'wall_decor', 'กรอบใบประกาศพนักงานดีเด่น','Employee Award Frame',  150, 1, 1, false, false, false, null, false, false, '{"kind":"certificate","c1":"#fef3c7","c2":"#b45309"}', 503),
  ('wall_dartboard',     'wall_decor', 'กระดานปาเป้า',            'Dartboard',              160, 1, 1, false, false, false, null, false, false, '{"kind":"dartboard","c1":"#1e293b","c2":"#ef4444"}', 504),
  ('wall_shelf_books',   'wall_decor', 'ชั้นลอยติดผนังวางของ',    'Floating Wall Shelf',    200, 2, 1, false, true,  false, null, false, false, '{"kind":"wall_shelf","c1":"#92400e","c2":"#60a5fa"}', 505),
  ('wall_mirror',        'wall_decor', 'กระจกบานยาวขอบทอง',       'Gold Frame Mirror',      220, 1, 1, false, false, false, null, false, false, '{"kind":"mirror","c1":"#fcd34d","c2":"#e0f2fe"}', 506),
  ('wall_world_map',     'wall_decor', 'แผนที่โลกวินเทจ',          'Vintage World Map',      280, 2, 1, false, true,  false, null, false, false, '{"kind":"world_map","c1":"#fef3c7","c2":"#0ea5e9"}', 507),
  -- 🧶 พรม
  ('rug_checker',        'rug', 'พรมตารางหมากรุก',              'Checker Rug',            190, 2, 2, true, false, false, null, false, false, '{"kind":"rug_checker","c1":"#fef3c7","c2":"#14b8a6"}', 601),
  ('rug_heart',          'rug', 'พรมหัวใจสีชมพู',               'Pink Heart Rug',         220, 2, 2, true, false, false, null, false, false, '{"kind":"rug_heart","c1":"#f9a8d4","c2":"#db2777"}', 602),
  ('rug_cloud',          'rug', 'พรมก้อนเมฆนุ่มฟู',              'Fluffy Cloud Rug',       330, 3, 2, true, false, false, null, false, false, '{"kind":"rug_cloud","c1":"#f8fafc","c2":"#bae6fd"}', 603),
  -- 🧸 ของตกแต่ง
  ('decor_gift_pile',    'decor', 'กองกล่องของขวัญ',             'Gift Box Pile',          160, 1, 1, false, false, false, null, false, false, '{"kind":"gifts","c1":"#ef4444","c2":"#22c55e"}', 701),
  ('decor_fishbowl',     'decor', 'โถปลาทองกลม',                 'Goldfish Bowl',          200, 1, 1, false, false, false, null, false, false, '{"kind":"fishbowl","c1":"#bae6fd","c2":"#fb923c"}', 702),
  ('decor_teddy',        'decor', 'ตุ๊กตาหมีเท็ดดี้ผูกโบว์',     'Teddy Bear with Bow',    230, 1, 1, false, true,  false, null, false, false, '{"kind":"teddy","c1":"#b45309","c2":"#f43f5e"}', 703),
  ('decor_globe',        'decor', 'ลูกโลกตั้งโต๊ะ',              'Desk Globe',             240, 1, 1, false, false, false, null, false, false, '{"kind":"globe","c1":"#0ea5e9","c2":"#22c55e"}', 704),
  ('decor_record',       'decor', 'เครื่องเล่นแผ่นเสียง',         'Vinyl Record Player',    360, 1, 1, false, true,  false, null, false, false, '{"kind":"record","c1":"#78350f","c2":"#0f172a"}', 705),
  ('decor_trophy',       'decor', 'ตู้โชว์ถ้วยรางวัลแชมป์',      'Champion Trophy Case',   520, 1, 1, false, false, false, null, false, false, '{"kind":"trophy","c1":"#fbbf24","c2":"#78350f"}', 706),
  ('decor_xmas_tree',    'decor', 'ต้นคริสต์มาสประดับไฟ',        'Sparkly Xmas Tree',      600, 1, 2, false, false, false, 'lamp', false, false, '{"kind":"xmas_tree","c1":"#15803d","c2":"#facc15"}', 707),
  ('decor_gold_bunny',   'decor', 'รูปปั้นกระต่ายทองคำ SB',      'Golden SB Bunny Statue', 999, 1, 1, false, false, false, null, false, false, '{"kind":"gold_bunny","c1":"#fbbf24","c2":"#b45309"}', 708),
  -- 🪵 พื้นใหม่
  ('floor_carpet_blue',  'floor', 'พรมปูพื้นสีฟ้าละมุน',        'Soft Blue Carpet',       220, 1, 1, true, false, false, null, false, false, '{"style":"carpet","c1":"#93c5fd","c2":"#60a5fa","step":"rug"}', 16),
  ('floor_stone',        'floor', 'พื้นหินธรรมชาติ',             'Natural Stone',          280, 1, 1, true, false, false, null, false, false, '{"style":"stone","c1":"#a8a29e","c2":"#78716c","step":"tile"}', 17),
  ('floor_herringbone',  'floor', 'พื้นไม้ปาร์เก้ก้างปลา',       'Herringbone Parquet',    300, 1, 1, true, false, false, null, false, false, '{"style":"herringbone","c1":"#d4a373","c2":"#a47148","step":"wood"}', 18),
  ('floor_tatami',       'floor', 'เสื่อทาทามิญี่ปุ่น',           'Japanese Tatami',        350, 1, 1, true, false, false, null, false, false, '{"style":"tatami","c1":"#d9d3a0","c2":"#6b7f3a","step":"rug"}', 19),
  -- 🎨 วอลเปเปอร์ใหม่
  ('wall_floral',        'wall', 'วอลเปเปอร์ลายดอกไม้',          'Floral Wallpaper',       260, 1, 1, false, false, false, null, false, false, '{"style":"floral","c1":"#fef3c7","c2":"#f472b6"}', 26),
  ('wall_ocean',         'wall', 'ผนังโลกใต้ทะเล',               'Under The Sea Wall',     380, 1, 1, false, false, false, null, false, false, '{"style":"ocean","c1":"#0369a1","c2":"#38bdf8"}', 27),
  ('wall_sakura',        'wall', 'ผนังซากุระบานสะพรั่ง',          'Sakura Blossom Wall',    400, 1, 1, false, false, false, null, false, false, '{"style":"sakura","c1":"#fdf2f8","c2":"#f9a8d4"}', 28),
  ('wall_lab_tech',      'wall', 'ผนังแล็บไฮเทค SB',             'SB Hi-Tech Lab Wall',    420, 1, 1, false, false, false, null, false, false, '{"style":"tech","c1":"#0f172a","c2":"#2dd4bf"}', 29),
  -- 🪟 หน้าต่างใหม่
  ('win_bay',            'window', 'หน้าต่างเบย์มีกระถางริมขอบ', 'Bay Window with Plants', 380, 2, 1, false, false, true, null, false, false, '{"style":"bay","frame":"#f8fafc","curtain":"#bae6fd"}', 34),
  ('win_heart',          'window', 'หน้าต่างรูปหัวใจ',            'Heart Window',           450, 2, 1, false, false, true, null, false, false, '{"style":"heart","frame":"#db2777"}', 35),
  ('win_stained',        'window', 'หน้าต่างกระจกสีโบสถ์',        'Stained Glass Window',   560, 2, 1, false, false, true, null, false, false, '{"style":"stained","frame":"#78350f","curtain":"#7c3aed"}', 36)
on conflict (code) do nothing;

-- ── Seed ของแต่งตัว 70+ รายการ (ผม · เสื้อ · กางเกง · รองเท้า · หมวก · แว่น · คอ · หลัง · บุคลิกภาพ) ──
insert into sbc.room_catalog (code, category, name_th, name_en, price, grid_w, grid_h, walkable, rotatable, wall_only, interact, is_starter, protected, asset_meta, sort_order) values
  -- 💇 ทรงผม
  ('hair_ponytail',      'hair', 'ผมหางม้าสปอร์ต',       'Sporty Ponytail',      0,   1, 1, true, false, false, null, true,  false, '{"style":"ponytail"}', 130),
  ('hair_pixie',         'hair', 'ผมพิกซี่สั้นเท่',        'Pixie Cut',            160, 1, 1, true, false, false, null, false, false, '{"style":"pixie"}', 131),
  ('hair_side_swept',    'hair', 'ผมปัดข้างเกาหลี',       'K-Style Side Swept',   200, 1, 1, true, false, false, null, false, false, '{"style":"side_swept"}', 132),
  ('hair_long_straight', 'hair', 'ผมยาวตรงสลวย',          'Long Straight Hair',   200, 1, 1, true, false, false, null, false, false, '{"style":"long_straight"}', 133),
  ('hair_bun_top',       'hair', 'ผมมวยจุกน่ารัก',        'Cute Top Bun',         220, 1, 1, true, false, false, null, false, false, '{"style":"bun"}', 134),
  ('hair_braid',         'hair', 'ผมเปียข้างหวาน',         'Side Braid',           240, 1, 1, true, false, false, null, false, false, '{"style":"braid"}', 135),
  ('hair_wolf',          'hair', 'ผมวูล์ฟคัตร็อค',         'Wolf Cut',             280, 1, 1, true, false, false, null, false, false, '{"style":"wolf"}', 136),
  ('hair_curly_afro',    'hair', 'ผมหยิกฟูแอฟโฟร',         'Curly Afro',           300, 1, 1, true, false, false, null, false, false, '{"style":"afro"}', 137),
  ('hair_mohawk',        'hair', 'ผมโมฮอว์กพังก์',         'Punk Mohawk',          320, 1, 1, true, false, false, null, false, false, '{"style":"mohawk"}', 138),
  -- 👕 เสื้อ
  ('top_tank',           'top', 'เสื้อกล้ามคูลๆ',          'Cool Tank Top',        120, 1, 1, true, false, false, null, false, false, '{"style":"tank"}', 140),
  ('top_polo',           'top', 'เสื้อโปโลออฟฟิศ',         'Office Polo',          150, 1, 1, true, false, false, null, false, false, '{"style":"polo"}', 141),
  ('top_sweater_stripe', 'top', 'สเวตเตอร์ลายทาง',         'Striped Sweater',      220, 1, 1, true, false, false, null, false, false, '{"style":"stripe"}', 142),
  ('top_cardigan',       'top', 'คาร์ดิแกนไหมพรม',         'Knit Cardigan',        260, 1, 1, true, false, false, null, false, false, '{"style":"cardigan"}', 143),
  ('top_overalls',       'top', 'เอี๊ยมยีนส์ชาวไร่',        'Farmer Overalls',      280, 1, 1, true, false, false, null, false, false, '{"style":"overalls"}', 144),
  ('top_jersey_sb',      'top', 'เสื้อทีม SB Interlab',     'SB Team Jersey',       300, 1, 1, true, false, false, null, false, false, '{"style":"jersey"}', 145),
  ('top_chef',           'top', 'เสื้อเชฟมิชลิน',           'Michelin Chef Coat',   320, 1, 1, true, false, false, null, false, false, '{"style":"chef"}', 146),
  ('top_sailor',         'top', 'ชุดกะลาสีญี่ปุ่น',          'Sailor Uniform',       340, 1, 1, true, false, false, null, false, false, '{"style":"sailor"}', 147),
  ('top_yukata',         'top', 'ชุดยูกาตะเทศกาล',          'Festival Yukata',      450, 1, 1, true, false, false, null, false, false, '{"style":"yukata"}', 148),
  -- 👖 กางเกง / กระโปรง
  ('bottom_sweatpants',  'bottom', 'กางเกงวอร์มสบายๆ',      'Comfy Sweatpants',     140, 1, 1, true, false, false, null, false, false, '{"style":"sweat"}', 150),
  ('bottom_slacks',      'bottom', 'กางเกงสแล็คทำงาน',      'Office Slacks',        160, 1, 1, true, false, false, null, false, false, '{"style":"slacks"}', 151),
  ('bottom_cargo',       'bottom', 'กางเกงคาร์โก้สตรีท',     'Street Cargo Pants',   200, 1, 1, true, false, false, null, false, false, '{"style":"cargo"}', 152),
  ('bottom_long_skirt',  'bottom', 'กระโปรงยาวพลิ้ว',        'Flowy Long Skirt',     220, 1, 1, true, false, false, null, false, false, '{"style":"long_skirt"}', 153),
  -- 👟 รองเท้า
  ('shoes_sandals',      'shoes', 'รองเท้าแตะชายหาด',       'Beach Sandals',        100, 1, 1, true, false, false, null, false, false, '{"style":"sandals"}', 160),
  ('shoes_loafers',      'shoes', 'รองเท้าโลฟเฟอร์หนัง',    'Leather Loafers',      180, 1, 1, true, false, false, null, false, false, '{"style":"loafers"}', 161),
  ('shoes_hightop',      'shoes', 'รองเท้าผ้าใบหุ้มข้อ',    'High-top Sneakers',    220, 1, 1, true, false, false, null, false, false, '{"style":"hightop"}', 162),
  ('shoes_heels',        'shoes', 'รองเท้าส้นสูงแก้ว',       'Glass Heels',          260, 1, 1, true, false, false, null, false, false, '{"style":"heels"}', 163),
  ('shoes_bunny_slippers','shoes','สลิปเปอร์หัวกระต่าย',     'Bunny Slippers',       300, 1, 1, true, false, false, null, false, false, '{"style":"bunny_slippers"}', 164),
  -- 🎩 หมวก
  ('hat_cap',            'hat', 'หมวกแก๊ปสตรีท',            'Street Cap',           140, 1, 1, true, false, false, null, false, false, '{"style":"cap"}', 170),
  ('hat_beanie',         'hat', 'หมวกไหมพรมปอมปอม',         'Pom-pom Beanie',       160, 1, 1, true, false, false, null, false, false, '{"style":"beanie"}', 171),
  ('hat_party',          'hat', 'หมวกปาร์ตี้กรวย',           'Party Cone Hat',       180, 1, 1, true, false, false, null, false, false, '{"style":"party"}', 172),
  ('hat_beret',          'hat', 'หมวกเบเร่ต์ศิลปิน',         'Artist Beret',         200, 1, 1, true, false, false, null, false, false, '{"style":"beret"}', 173),
  ('hat_chef',           'hat', 'หมวกเชฟทรงสูง',             'Tall Chef Hat',        220, 1, 1, true, false, false, null, false, false, '{"style":"chef"}', 174),
  ('hat_flower_crown',   'hat', 'มงกุฎดอกไม้',               'Flower Crown',         280, 1, 1, true, false, false, null, false, false, '{"style":"flower_crown"}', 175),
  ('hat_cat_ears',       'hat', 'ที่คาดหูแมวเหมียว',         'Kitty Ears',           300, 1, 1, true, false, false, null, false, false, '{"style":"cat_ears"}', 176),
  ('hat_santa',          'hat', 'หมวกซานตาคลอส',             'Santa Hat',            360, 1, 1, true, false, false, null, false, false, '{"style":"santa"}', 177),
  ('hat_witch',          'hat', 'หมวกแม่มดน้อย',              'Little Witch Hat',     420, 1, 1, true, false, false, null, false, false, '{"style":"witch"}', 178),
  ('hat_halo',           'hat', 'วงแหวนนางฟ้าเรืองแสง',      'Glowing Halo',         650, 1, 1, true, false, false, null, false, false, '{"style":"halo"}', 179),
  -- 👓 แว่นตา
  ('glasses_round',      'glasses', 'แว่นกลมวินเทจ',         'Round Vintage Glasses',120, 1, 1, true, false, false, null, false, false, '{"style":"round"}', 180),
  ('glasses_square',     'glasses', 'แว่นกรอบเหลี่ยมโปรแกรมเมอร์','Square Dev Glasses',140, 1, 1, true, false, false, null, false, false, '{"style":"square"}', 181),
  ('glasses_sun',        'glasses', 'แว่นกันแดดสุดคูล',      'Cool Sunglasses',      220, 1, 1, true, false, false, null, false, false, '{"style":"sun"}', 182),
  ('glasses_heart',      'glasses', 'แว่นหัวใจชมพู',          'Pink Heart Glasses',   260, 1, 1, true, false, false, null, false, false, '{"style":"heart"}', 183),
  ('glasses_star',       'glasses', 'แว่นดาวซุปตาร์',         'Superstar Glasses',    280, 1, 1, true, false, false, null, false, false, '{"style":"star"}', 184),
  ('glasses_monocle',    'glasses', 'แว่นข้างเดียวผู้ดี',      'Gentleman Monocle',    350, 1, 1, true, false, false, null, false, false, '{"style":"monocle"}', 185),
  -- 🎀 เครื่องประดับคอ
  ('acc_scarf_mint',     'acc', 'ผ้าพันคอมิ้นต์ SB',          'SB Mint Scarf',        0,   1, 1, true, false, false, null, true,  false, '{"style":"scarf","color":"#14b8a6"}', 190),
  ('acc_bowtie',         'acc', 'โบว์ไทสุภาพบุรุษ',            'Dapper Bow Tie',       120, 1, 1, true, false, false, null, false, false, '{"style":"bowtie"}', 191),
  ('acc_scarf_red',      'acc', 'ผ้าพันคอแดงฮีโร่',            'Hero Red Scarf',       140, 1, 1, true, false, false, null, false, false, '{"style":"scarf","color":"#dc2626"}', 192),
  ('acc_tie',            'acc', 'เนคไทผู้บริหาร',              'Executive Necktie',    140, 1, 1, true, false, false, null, false, false, '{"style":"tie"}', 193),
  ('acc_bell',           'acc', 'ปลอกคอกระดิ่งทอง',            'Golden Bell Collar',   200, 1, 1, true, false, false, null, false, false, '{"style":"bell"}', 194),
  ('acc_lei',            'acc', 'พวงมาลัยฮาวาย',              'Hawaiian Lei',         240, 1, 1, true, false, false, null, false, false, '{"style":"lei"}', 195),
  ('acc_necklace',       'acc', 'สร้อยคอจี้เพชร',              'Diamond Necklace',     260, 1, 1, true, false, false, null, false, false, '{"style":"necklace"}', 196),
  -- 🎒 ของสะพายหลัง
  ('back_backpack',      'back', 'เป้สะพาย SB Explorer',      'SB Explorer Backpack', 260, 1, 1, true, false, false, null, false, false, '{"style":"backpack"}', 200),
  ('back_guitar',        'back', 'กีตาร์โปร่งสะพายหลัง',      'Acoustic Guitar',      380, 1, 1, true, false, false, null, false, false, '{"style":"guitar"}', 201),
  ('back_cape',          'back', 'ผ้าคลุมซูเปอร์ฮีโร่',        'Superhero Cape',       420, 1, 1, true, false, false, null, false, false, '{"style":"cape"}', 202),
  ('back_bat',           'back', 'ปีกค้างคาวแวมไพร์',          'Vampire Bat Wings',    600, 1, 1, true, false, false, null, false, false, '{"style":"bat"}', 203),
  ('back_angel',         'back', 'ปีกนางฟ้าขนนก',              'Angel Feather Wings',  650, 1, 1, true, false, false, null, false, false, '{"style":"angel"}', 204),
  ('back_fairy',         'back', 'ปีกภูตพรายประกายรุ้ง',       'Rainbow Fairy Wings',  720, 1, 1, true, false, false, null, false, false, '{"style":"fairy"}', 205),
  -- ✨ บุคลิกภาพ (Vibe · มีแอนิเมชันท่าทาง + เอฟเฟกต์ลอยรอบตัว)
  ('vibe_cheerful',      'vibe', 'สดใสร่าเริง',      'Cheerful',   0,   1, 1, true, false, false, null, true,  false, '{"ic":"✨","desc":"กระโดดดึ๋งๆ มีประกายวิบวับรอบตัว"}', 210),
  ('vibe_cool',          'vibe', 'คูลนิ่งๆ',          'Cool',       0,   1, 1, true, false, false, null, true,  false, '{"ic":"😎","desc":"โยกตัวช้าๆ มีเกล็ดหิมะเย็นๆ ลอย"}', 211),
  ('vibe_shy',           'vibe', 'ขี้อายแก้มแดง',     'Shy',        0,   1, 1, true, false, false, null, true,  false, '{"ic":"☺️","desc":"แก้มแดงตลอดเวลา มีหยดเหงื่อเขินๆ"}', 212),
  ('vibe_chill',         'vibe', 'ชิลล์สบายๆ',        'Chill',      0,   1, 1, true, false, false, null, true,  false, '{"ic":"🍃","desc":"หายใจช้าๆ มีใบไม้ปลิวรอบตัว"}', 213),
  ('vibe_sleepy',        'vibe', 'ง่วงงุนตลอดกาล',    'Sleepy',     150, 1, 1, true, false, false, null, false, false, '{"ic":"💤","desc":"โยกหัวช้าๆ มีตัว Z ลอยตลอด"}', 214),
  ('vibe_energetic',     'vibe', 'พลังล้นเหลือ',       'Energetic',  200, 1, 1, true, false, false, null, false, false, '{"ic":"⚡","desc":"เด้งเร็วสุดพลัง มีสายฟ้าแปลบปลาบ"}', 215),
  ('vibe_nerd',          'vibe', 'เนิร์ดหัวไว',        'Nerdy',      220, 1, 1, true, false, false, null, false, false, '{"ic":"💡","desc":"มีหลอดไฟไอเดียผุดขึ้นเหนือหัว"}', 216),
  ('vibe_artsy',         'vibe', 'ศิลปินสายดนตรี',     'Artsy',      250, 1, 1, true, false, false, null, false, false, '{"ic":"🎵","desc":"โยกตามจังหวะ มีโน้ตเพลงลอย"}', 217),
  ('vibe_lovely',        'vibe', 'หวานละมุนคลั่งรัก',  'Lovely',     280, 1, 1, true, false, false, null, false, false, '{"ic":"💗","desc":"มีหัวใจสีชมพูลอยฟุ้ง"}', 218),
  ('vibe_spooky',        'vibe', 'ลึกลับสยองขวัญ',     'Spooky',     450, 1, 1, true, false, false, null, false, false, '{"ic":"👻","desc":"หมอกม่วงลึกลับ มีผีน้อยลอยวน"}', 219),
  ('vibe_boss',          'vibe', 'บอสใหญ่ออร่าทอง',    'Big Boss',   600, 1, 1, true, false, false, null, false, false, '{"ic":"👑","desc":"วงออร่าทองใต้เท้า มีมงกุฎลอย"}', 220),
  ('vibe_star',          'vibe', 'ซุปตาร์ออร่ารุ้ง',    'Superstar',  800, 1, 1, true, false, false, null, false, false, '{"ic":"⭐","desc":"วงออร่ารุ้งหมุน มีดาวระยิบรอบตัว"}', 221)
on conflict (code) do nothing;

-- ── Helper: ตรวจว่าเป็นเจ้าของไอเทม (ค่าว่าง = ถอดออกได้เสมอ) ─────────────────────────────
create or replace function sbc.room_owns(p_emp text, p_code text)
returns boolean language sql stable set search_path = pg_catalog, sbc as $$
  select coalesce(btrim(p_code), '') = ''
      or exists (select 1 from sbc.room_inventory where emp_id = p_emp and item_code = btrim(p_code));
$$;

-- ── อัปเกรดบันทึก Avatar (รองรับ 20+ ช่อง + กันใส่ไอเทมที่ไม่ได้เป็นเจ้าของ) ─────────────────
create or replace function api.room_avatar_save(p_token text, p_avatar jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp  text;
  v_mode text := case when p_avatar->>'mode' = 'human' then 'human' else 'bunny' end;
  v_gen  text := case when p_avatar->>'gender' in ('male', 'female') then p_avatar->>'gender' else 'neutral' end;
  v_h    numeric(3,2) := least(1.15, greatest(0.85, coalesce((p_avatar->>'height_scale')::numeric, 1.00)));
  v_hex  text := '^#[0-9a-fA-F]{6}$';
  a      sbc.room_avatars%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  perform sbc.room_ensure_home(v_emp);
  select * into a from sbc.room_avatars where emp_id = v_emp;

  update sbc.room_avatars set
    mode         = v_mode,
    gender       = v_gen,
    height_scale = v_h,
    build        = case when p_avatar->>'build' in ('slim', 'normal', 'chubby') then p_avatar->>'build' else a.build end,
    skin         = case when coalesce(p_avatar->>'skin', '') ~ v_hex then p_avatar->>'skin' else a.skin end,
    face         = coalesce(nullif(left(p_avatar->>'face', 24), ''), a.face),
    eyes         = case when p_avatar->>'eyes' in ('round','sparkle','happy','sleepy','cat','star','heart','wink','big','dot','cool') then p_avatar->>'eyes' else a.eyes end,
    eye_color    = case when coalesce(p_avatar->>'eye_color', '') ~ v_hex then p_avatar->>'eye_color' else a.eye_color end,
    brows        = case when p_avatar->>'brows' in ('none','soft','thick','angry','worried') then p_avatar->>'brows' else a.brows end,
    mouth        = case when p_avatar->>'mouth' in ('smile','grin','cat','o','tongue','flat','smirk') then p_avatar->>'mouth' else a.mouth end,
    blush        = coalesce((p_avatar->>'blush')::boolean, a.blush),
    hair         = case when coalesce(p_avatar->>'hair', '') <> '' and sbc.room_owns(v_emp, p_avatar->>'hair') then left(p_avatar->>'hair', 48) else a.hair end,
    hair_color   = case when coalesce(p_avatar->>'hair_color', '') ~ v_hex then p_avatar->>'hair_color' else a.hair_color end,
    top          = case when coalesce(p_avatar->>'top', '') <> '' and sbc.room_owns(v_emp, p_avatar->>'top') then left(p_avatar->>'top', 48) else a.top end,
    top_color    = case when coalesce(p_avatar->>'top_color', '') ~ v_hex then p_avatar->>'top_color' else a.top_color end,
    bottom       = case when coalesce(p_avatar->>'bottom', '') <> '' and sbc.room_owns(v_emp, p_avatar->>'bottom') then left(p_avatar->>'bottom', 48) else a.bottom end,
    bottom_color = case when coalesce(p_avatar->>'bottom_color', '') ~ v_hex then p_avatar->>'bottom_color' else a.bottom_color end,
    shoes        = case when coalesce(p_avatar->>'shoes', '') <> '' and sbc.room_owns(v_emp, p_avatar->>'shoes') then left(p_avatar->>'shoes', 48) else a.shoes end,
    shoes_color  = case when coalesce(p_avatar->>'shoes_color', '') ~ v_hex then p_avatar->>'shoes_color' else a.shoes_color end,
    hat          = case when sbc.room_owns(v_emp, p_avatar->>'hat') then coalesce(left(p_avatar->>'hat', 48), '') else a.hat end,
    glasses      = case when sbc.room_owns(v_emp, p_avatar->>'glasses') then coalesce(left(p_avatar->>'glasses', 48), '') else a.glasses end,
    acc          = case when sbc.room_owns(v_emp, p_avatar->>'acc') then coalesce(left(p_avatar->>'acc', 48), '') else a.acc end,
    back         = case when sbc.room_owns(v_emp, p_avatar->>'back') then coalesce(left(p_avatar->>'back', 48), '') else a.back end,
    vibe         = case when coalesce(p_avatar->>'vibe', '') <> '' and sbc.room_owns(v_emp, p_avatar->>'vibe') then left(p_avatar->>'vibe', 48) else a.vibe end,
    fur_color    = case when coalesce(p_avatar->>'fur_color', '') ~ v_hex then p_avatar->>'fur_color' else a.fur_color end,
    scarf_color  = case when coalesce(p_avatar->>'scarf_color', '') ~ v_hex then p_avatar->>'scarf_color' else a.scarf_color end,
    updated_at   = now()
  where emp_id = v_emp;

  return sbc.ok(jsonb_build_object('saved', true));
end $$;

-- ── อัปเกรดการซื้อ: ของแต่งบ้านทุกหมวด (เฟอร์นิเจอร์/พรม/ของแต่ง/ต้นไม้/ไฟ/ของติดผนัง) ซื้อซ้ำได้ ──
create or replace function api.room_shop_buy(p_token text, p_code text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp   text;
  v_item  sbc.room_catalog%rowtype;
  v_w     sbc.bunny_wallets%rowtype;
  v_bal   int;
  v_multi boolean;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  select * into v_item from sbc.room_catalog where code = btrim(coalesce(p_code, '')) and active = true;
  if not found then return sbc.err('E_NOT_FOUND'); end if;

  v_multi := v_item.category in ('furniture', 'rug', 'decor', 'light', 'plant', 'wall_decor') and not v_item.protected;
  if not v_multi and exists (select 1 from sbc.room_inventory where emp_id = v_emp and item_code = v_item.code) then
    return sbc.err('E_ITEM_OWNED');
  end if;

  insert into sbc.bunny_wallets (emp_id) values (v_emp) on conflict (emp_id) do nothing;
  select * into v_w from sbc.bunny_wallets where emp_id = v_emp for update;
  if v_w.balance < v_item.price then return sbc.err('E_BUCKS_LOW'); end if;

  v_bal := v_w.balance - v_item.price;
  update sbc.bunny_wallets
     set balance = v_bal, total_spent = total_spent + v_item.price, updated_at = now()
   where emp_id = v_emp;

  insert into sbc.room_inventory (emp_id, item_code, qty) values (v_emp, v_item.code, 1)
  on conflict (emp_id, item_code) do update set qty = sbc.room_inventory.qty + 1;

  if v_item.price > 0 then
    insert into sbc.bunny_ledger (emp_id, amount, balance_after, kind, ref_id, note)
    values (v_emp, -v_item.price, v_bal, 'shop_buy', v_item.code, 'ซื้อ ' || v_item.name_th);
    perform sbc.log_event(v_emp, 'BUCKS_SPEND', 'room_catalog', v_item.code, null,
      jsonb_build_object('price', v_item.price, 'item', v_item.name_th));
  end if;

  return sbc.ok(jsonb_build_object('bought', true, 'code', v_item.code, 'balance', v_bal));
end $$;

grant execute on function api.room_avatar_save(text, jsonb) to anon, authenticated, service_role;
grant execute on function api.room_shop_buy(text, text) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('114_my_room_detail_pack') on conflict do nothing;
notify pgrst, 'reload schema';
