-- =====================================================================
-- 118_my_room_fashion_rarity.sql — 👗 Upgrade Pack D · D4 + D5 + D7(ฝั่งเซิร์ฟเวอร์)
--   1. ระดับความหายาก + Limited: rarity · limited · stock · sold · sale_start · sale_end · set_items
--      ร้านค้าตัดสต็อกที่เซิร์ฟเวอร์ (ล็อกแถว · กันขายเกิน) · หมดเวลา/ยังไม่เริ่มขาย ซื้อไม่ได้
--   2. ชุดเซ็ต (category 'set'): ซื้อครั้งเดียวได้ทุกชิ้นที่ยังไม่มี
--   3. ของใหม่ 509 ชิ้น: ทรงผมประกอบชิ้น 240 · เสื้อ/เดรส 88 · กางเกง/กระโปรง 30 · รองเท้า 25 · หมวก 40
--      แว่น 15 · คอ 20 · หลัง/ปีก 15 · เครื่องสำอางพิเศษ 24 · ชุดเซ็ต 12  (ราคา 5k–500k ตามระดับ · แอดมินแก้ได้)
--   4. แอดมิน: แก้ราคา · เปิด/ปิดขาย · ระดับ · Limited · จำนวน · วันเริ่ม/หมดเขต · รายการในเซ็ต
--   รันซ้ำได้ (ของที่มีอยู่แล้วไม่ถูกเขียนทับ — ราคาที่แอดมินแก้ไว้ไม่หาย)
-- =====================================================================
begin;

alter table sbc.room_catalog add column if not exists rarity     text not null default 'common';
alter table sbc.room_catalog add column if not exists limited    boolean not null default false;
alter table sbc.room_catalog add column if not exists stock      int;
alter table sbc.room_catalog add column if not exists sold       int not null default 0;
alter table sbc.room_catalog add column if not exists sale_start timestamptz;
alter table sbc.room_catalog add column if not exists sale_end   timestamptz;
alter table sbc.room_catalog add column if not exists set_items  text[];
alter table sbc.room_catalog drop constraint if exists room_catalog_rarity_check;
alter table sbc.room_catalog add constraint room_catalog_rarity_check check (rarity in ('common', 'rare', 'epic', 'legendary'));
alter table sbc.room_catalog drop constraint if exists room_catalog_stock_check;
alter table sbc.room_catalog add constraint room_catalog_stock_check check (stock is null or stock >= 0);

-- ── ของใหม่ ──
insert into sbc.room_catalog (code, category, name_th, name_en, price, rarity, limited, stock, asset_meta, sort_order, set_items)
values
  ('hair_m_side_wave_quiff_ahoge', 'hair', 'ทรง #001 · ปัดข้าง + ลอนยาว + ควิฟ + เส้นผมชี้', 'Hair #001 · side/wave/quiff/ahoge', 184000, 'epic', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 301, null),
  ('hair_m_none_xlong_volume_pony', 'hair', 'ทรง #002 · เปิดหน้าผาก + ยาวพิเศษ + พองฟู + หางม้า', 'Hair #002 · none/xlong/volume/pony', 30000, 'rare', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 302, null),
  ('hair_m_curtain_wave_quiff_braid', 'hair', 'ทรง #003 · ม่านหน้า + ลอนยาว + ควิฟ + เปียยาว', 'Hair #003 · curtain/wave/quiff/braid', 490000, 'legendary', true, 50, '{"ic": "💇", "col": "#be123c"}'::jsonb, 303, null),
  ('hair_m_curtain_layer_knot_dango', 'hair', 'ทรง #004 · ม่านหน้า + ซอยเลเยอร์ + จุกซามูไร + ดังโงะคู่', 'Hair #004 · curtain/layer/knot/dango', 410000, 'legendary', true, 50, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 304, null),
  ('hair_m_bangs_long_mohawk_pony', 'hair', 'ทรง #005 · หน้าม้ายาว + ยาว + โมฮอว์ก + หางม้า', 'Hair #005 · bangs/long/mohawk/pony', 26000, 'rare', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 305, null),
  ('hair_m_fringe_layer_quiff_ribbon', 'hair', 'ทรง #006 · หน้าม้าตรง + ซอยเลเยอร์ + ควิฟ + โบว์แดง', 'Hair #006 · fringe/layer/quiff/ribbon', 133000, 'epic', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 306, null),
  ('hair_m_fringe_bob_knot_pony', 'hair', 'ทรง #007 · หน้าม้าตรง + บ๊อบ + จุกซามูไร + หางม้า', 'Hair #007 · fringe/bob/knot/pony', 31000, 'rare', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 307, null),
  ('hair_m_fringe_short_quiff_twin', 'hair', 'ทรง #008 · หน้าม้าตรง + สั้น + ควิฟ + แกละคู่', 'Hair #008 · fringe/short/quiff/twin', 53000, 'rare', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 308, null),
  ('hair_m_fringe_mid_volume_ahoge', 'hair', 'ทรง #009 · หน้าม้าตรง + ประบ่า + พองฟู + เส้นผมชี้', 'Hair #009 · fringe/mid/volume/ahoge', 8000, 'common', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 309, null),
  ('hair_m_bangs_short_mohawk_dango', 'hair', 'ทรง #010 · หน้าม้ายาว + สั้น + โมฮอว์ก + ดังโงะคู่', 'Hair #010 · bangs/short/mohawk/dango', 20000, 'rare', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 310, null),
  ('hair_m_curtain_short_spikes_none', 'hair', 'ทรง #011 · ม่านหน้า + สั้น + ตั้งชี้', 'Hair #011 · curtain/short/spikes', 10000, 'common', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 311, null),
  ('hair_m_curtain_layer_bun_ahoge', 'hair', 'ทรง #012 · ม่านหน้า + ซอยเลเยอร์ + มวยบน + เส้นผมชี้', 'Hair #012 · curtain/layer/bun/ahoge', 158000, 'epic', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 312, null),
  ('hair_m_bangs_layer_mohawk_side', 'hair', 'ทรง #013 · หน้าม้ายาว + ซอยเลเยอร์ + โมฮอว์ก + หางม้าข้าง', 'Hair #013 · bangs/layer/mohawk/side', 135000, 'epic', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 313, null),
  ('hair_m_bangs_wave_flat_none', 'hair', 'ทรง #014 · หน้าม้ายาว + ลอนยาว + เรียบ', 'Hair #014 · bangs/wave/flat', 5000, 'common', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 314, null),
  ('hair_m_bangs_bob_spikes_twin', 'hair', 'ทรง #015 · หน้าม้ายาว + บ๊อบ + ตั้งชี้ + แกละคู่', 'Hair #015 · bangs/bob/spikes/twin', 9000, 'common', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 315, null),
  ('hair_m_split_mid_bun_flower', 'hair', 'ทรง #016 · แสกกลาง + ประบ่า + มวยบน + ดอกไม้', 'Hair #016 · split/mid/bun/flower', 15000, 'common', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 316, null),
  ('hair_m_curtain_layer_volume_none', 'hair', 'ทรง #017 · ม่านหน้า + ซอยเลเยอร์ + พองฟู', 'Hair #017 · curtain/layer/volume', 28000, 'rare', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 317, null),
  ('hair_m_fringe_long_quiff_ribbon', 'hair', 'ทรง #018 · หน้าม้าตรง + ยาว + ควิฟ + โบว์แดง', 'Hair #018 · fringe/long/quiff/ribbon', 42000, 'rare', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 318, null),
  ('hair_m_spiky_short_quiff_clip', 'hair', 'ทรง #019 · หน้าม้าชี้ + สั้น + ควิฟ + กิ๊บดาว', 'Hair #019 · spiky/short/quiff/clip', 198000, 'epic', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 319, null),
  ('hair_m_bangs_mid_bun_dango', 'hair', 'ทรง #020 · หน้าม้ายาว + ประบ่า + มวยบน + ดังโงะคู่', 'Hair #020 · bangs/mid/bun/dango', 11000, 'common', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 320, null),
  ('hair_m_side_mid_mohawk_ahoge', 'hair', 'ทรง #021 · ปัดข้าง + ประบ่า + โมฮอว์ก + เส้นผมชี้', 'Hair #021 · side/mid/mohawk/ahoge', 31000, 'rare', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 321, null),
  ('hair_m_side_bob_flat_none', 'hair', 'ทรง #022 · ปัดข้าง + บ๊อบ + เรียบ', 'Hair #022 · side/bob/flat', 12000, 'common', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 322, null),
  ('hair_m_side_layer_spikes_clip', 'hair', 'ทรง #023 · ปัดข้าง + ซอยเลเยอร์ + ตั้งชี้ + กิ๊บดาว', 'Hair #023 · side/layer/spikes/clip', 40000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 323, null),
  ('hair_m_bangs_wave_quiff_flower', 'hair', 'ทรง #024 · หน้าม้ายาว + ลอนยาว + ควิฟ + ดอกไม้', 'Hair #024 · bangs/wave/quiff/flower', 146000, 'epic', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 324, null),
  ('hair_m_curtain_wave_quiff_twin', 'hair', 'ทรง #025 · ม่านหน้า + ลอนยาว + ควิฟ + แกละคู่', 'Hair #025 · curtain/wave/quiff/twin', 430000, 'legendary', true, 50, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 325, null),
  ('hair_m_curtain_xlong_knot_side', 'hair', 'ทรง #026 · ม่านหน้า + ยาวพิเศษ + จุกซามูไร + หางม้าข้าง', 'Hair #026 · curtain/xlong/knot/side', 440000, 'legendary', true, 50, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 326, null),
  ('hair_m_spiky_xlong_bun_dango', 'hair', 'ทรง #027 · หน้าม้าชี้ + ยาวพิเศษ + มวยบน + ดังโงะคู่', 'Hair #027 · spiky/xlong/bun/dango', 177000, 'epic', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 327, null),
  ('hair_m_fringe_xlong_knot_none', 'hair', 'ทรง #028 · หน้าม้าตรง + ยาวพิเศษ + จุกซามูไร', 'Hair #028 · fringe/xlong/knot', 55000, 'rare', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 328, null),
  ('hair_m_none_mid_mohawk_twin', 'hair', 'ทรง #029 · เปิดหน้าผาก + ประบ่า + โมฮอว์ก + แกละคู่', 'Hair #029 · none/mid/mohawk/twin', 38000, 'rare', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 329, null),
  ('hair_m_spiky_layer_mohawk_clip', 'hair', 'ทรง #030 · หน้าม้าชี้ + ซอยเลเยอร์ + โมฮอว์ก + กิ๊บดาว', 'Hair #030 · spiky/layer/mohawk/clip', 290000, 'legendary', true, 50, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 330, null),
  ('hair_m_split_short_flat_dango', 'hair', 'ทรง #031 · แสกกลาง + สั้น + เรียบ + ดังโงะคู่', 'Hair #031 · split/short/flat/dango', 5000, 'common', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 331, null),
  ('hair_m_curtain_xlong_bun_side', 'hair', 'ทรง #032 · ม่านหน้า + ยาวพิเศษ + มวยบน + หางม้าข้าง', 'Hair #032 · curtain/xlong/bun/side', 134000, 'epic', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 332, null),
  ('hair_m_fringe_xlong_bun_braid', 'hair', 'ทรง #033 · หน้าม้าตรง + ยาวพิเศษ + มวยบน + เปียยาว', 'Hair #033 · fringe/xlong/bun/braid', 50000, 'rare', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 333, null),
  ('hair_m_none_long_knot_braid', 'hair', 'ทรง #034 · เปิดหน้าผาก + ยาว + จุกซามูไร + เปียยาว', 'Hair #034 · none/long/knot/braid', 31000, 'rare', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 334, null),
  ('hair_m_fringe_wave_bun_clip', 'hair', 'ทรง #035 · หน้าม้าตรง + ลอนยาว + มวยบน + กิ๊บดาว', 'Hair #035 · fringe/wave/bun/clip', 59000, 'rare', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 335, null),
  ('hair_m_split_long_flat_ribbon', 'hair', 'ทรง #036 · แสกกลาง + ยาว + เรียบ + โบว์แดง', 'Hair #036 · split/long/flat/ribbon', 15000, 'common', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 336, null),
  ('hair_m_bangs_long_volume_ahoge', 'hair', 'ทรง #037 · หน้าม้ายาว + ยาว + พองฟู + เส้นผมชี้', 'Hair #037 · bangs/long/volume/ahoge', 15000, 'common', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 337, null),
  ('hair_m_split_wave_bun_clip', 'hair', 'ทรง #038 · แสกกลาง + ลอนยาว + มวยบน + กิ๊บดาว', 'Hair #038 · split/wave/bun/clip', 51000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 338, null),
  ('hair_m_side_short_flat_dango', 'hair', 'ทรง #039 · ปัดข้าง + สั้น + เรียบ + ดังโงะคู่', 'Hair #039 · side/short/flat/dango', 14000, 'common', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 339, null),
  ('hair_m_curtain_mid_quiff_none', 'hair', 'ทรง #040 · ม่านหน้า + ประบ่า + ควิฟ', 'Hair #040 · curtain/mid/quiff', 24000, 'rare', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 340, null),
  ('hair_m_side_bob_bun_dango', 'hair', 'ทรง #041 · ปัดข้าง + บ๊อบ + มวยบน + ดังโงะคู่', 'Hair #041 · side/bob/bun/dango', 15000, 'common', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 341, null),
  ('hair_m_bangs_layer_knot_pony', 'hair', 'ทรง #042 · หน้าม้ายาว + ซอยเลเยอร์ + จุกซามูไร + หางม้า', 'Hair #042 · bangs/layer/knot/pony', 190000, 'epic', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 342, null),
  ('hair_m_spiky_xlong_quiff_dango', 'hair', 'ทรง #043 · หน้าม้าชี้ + ยาวพิเศษ + ควิฟ + ดังโงะคู่', 'Hair #043 · spiky/xlong/quiff/dango', 440000, 'legendary', true, 50, '{"ic": "💇", "col": "#b45309"}'::jsonb, 343, null),
  ('hair_m_curtain_short_flat_none', 'hair', 'ทรง #044 · ม่านหน้า + สั้น + เรียบ', 'Hair #044 · curtain/short/flat', 5000, 'common', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 344, null),
  ('hair_m_none_wave_bun_braid', 'hair', 'ทรง #045 · เปิดหน้าผาก + ลอนยาว + มวยบน + เปียยาว', 'Hair #045 · none/wave/bun/braid', 36000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 345, null),
  ('hair_m_curtain_short_flat_dango', 'hair', 'ทรง #046 · ม่านหน้า + สั้น + เรียบ + ดังโงะคู่', 'Hair #046 · curtain/short/flat/dango', 51000, 'rare', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 346, null),
  ('hair_m_side_short_volume_side', 'hair', 'ทรง #047 · ปัดข้าง + สั้น + พองฟู + หางม้าข้าง', 'Hair #047 · side/short/volume/side', 15000, 'common', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 347, null),
  ('hair_m_bangs_mid_flat_clip', 'hair', 'ทรง #048 · หน้าม้ายาว + ประบ่า + เรียบ + กิ๊บดาว', 'Hair #048 · bangs/mid/flat/clip', 13000, 'common', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 348, null),
  ('hair_m_bangs_short_bun_none', 'hair', 'ทรง #049 · หน้าม้ายาว + สั้น + มวยบน', 'Hair #049 · bangs/short/bun', 12000, 'common', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 349, null),
  ('hair_m_bangs_long_bun_pony', 'hair', 'ทรง #050 · หน้าม้ายาว + ยาว + มวยบน + หางม้า', 'Hair #050 · bangs/long/bun/pony', 7000, 'common', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 350, null),
  ('hair_m_curtain_short_knot_pony', 'hair', 'ทรง #051 · ม่านหน้า + สั้น + จุกซามูไร + หางม้า', 'Hair #051 · curtain/short/knot/pony', 150000, 'epic', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 351, null),
  ('hair_m_side_bob_mohawk_ribbon', 'hair', 'ทรง #052 · ปัดข้าง + บ๊อบ + โมฮอว์ก + โบว์แดง', 'Hair #052 · side/bob/mohawk/ribbon', 39000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 352, null),
  ('hair_m_spiky_long_mohawk_braid', 'hair', 'ทรง #053 · หน้าม้าชี้ + ยาว + โมฮอว์ก + เปียยาว', 'Hair #053 · spiky/long/mohawk/braid', 176000, 'epic', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 353, null),
  ('hair_m_curtain_layer_spikes_flower', 'hair', 'ทรง #054 · ม่านหน้า + ซอยเลเยอร์ + ตั้งชี้ + ดอกไม้', 'Hair #054 · curtain/layer/spikes/flower', 133000, 'epic', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 354, null),
  ('hair_m_curtain_long_mohawk_pony', 'hair', 'ทรง #055 · ม่านหน้า + ยาว + โมฮอว์ก + หางม้า', 'Hair #055 · curtain/long/mohawk/pony', 142000, 'epic', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 355, null),
  ('hair_m_split_long_volume_twin', 'hair', 'ทรง #056 · แสกกลาง + ยาว + พองฟู + แกละคู่', 'Hair #056 · split/long/volume/twin', 10000, 'common', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 356, null),
  ('hair_m_none_bob_knot_ribbon', 'hair', 'ทรง #057 · เปิดหน้าผาก + บ๊อบ + จุกซามูไร + โบว์แดง', 'Hair #057 · none/bob/knot/ribbon', 26000, 'rare', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 357, null),
  ('hair_m_split_layer_knot_clip', 'hair', 'ทรง #058 · แสกกลาง + ซอยเลเยอร์ + จุกซามูไร + กิ๊บดาว', 'Hair #058 · split/layer/knot/clip', 80000, 'epic', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 358, null),
  ('hair_m_bangs_wave_knot_clip', 'hair', 'ทรง #059 · หน้าม้ายาว + ลอนยาว + จุกซามูไร + กิ๊บดาว', 'Hair #059 · bangs/wave/knot/clip', 167000, 'epic', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 359, null),
  ('hair_m_fringe_long_knot_braid', 'hair', 'ทรง #060 · หน้าม้าตรง + ยาว + จุกซามูไร + เปียยาว', 'Hair #060 · fringe/long/knot/braid', 47000, 'rare', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 360, null),
  ('hair_m_side_long_knot_ahoge', 'hair', 'ทรง #061 · ปัดข้าง + ยาว + จุกซามูไร + เส้นผมชี้', 'Hair #061 · side/long/knot/ahoge', 59000, 'rare', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 361, null),
  ('hair_m_spiky_mid_bun_clip', 'hair', 'ทรง #062 · หน้าม้าชี้ + ประบ่า + มวยบน + กิ๊บดาว', 'Hair #062 · spiky/mid/bun/clip', 51000, 'rare', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 362, null),
  ('hair_m_curtain_layer_flat_side', 'hair', 'ทรง #063 · ม่านหน้า + ซอยเลเยอร์ + เรียบ + หางม้าข้าง', 'Hair #063 · curtain/layer/flat/side', 162000, 'epic', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 363, null),
  ('hair_m_fringe_xlong_bun_dango', 'hair', 'ทรง #064 · หน้าม้าตรง + ยาวพิเศษ + มวยบน + ดังโงะคู่', 'Hair #064 · fringe/xlong/bun/dango', 52000, 'rare', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 364, null),
  ('hair_m_bangs_long_bun_dango', 'hair', 'ทรง #065 · หน้าม้ายาว + ยาว + มวยบน + ดังโงะคู่', 'Hair #065 · bangs/long/bun/dango', 10000, 'common', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 365, null),
  ('hair_m_curtain_short_volume_dango', 'hair', 'ทรง #066 · ม่านหน้า + สั้น + พองฟู + ดังโงะคู่', 'Hair #066 · curtain/short/volume/dango', 36000, 'rare', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 366, null),
  ('hair_m_split_bob_flat_none', 'hair', 'ทรง #067 · แสกกลาง + บ๊อบ + เรียบ', 'Hair #067 · split/bob/flat', 14000, 'common', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 367, null),
  ('hair_m_none_layer_quiff_none', 'hair', 'ทรง #068 · เปิดหน้าผาก + ซอยเลเยอร์ + ควิฟ', 'Hair #068 · none/layer/quiff', 42000, 'rare', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 368, null),
  ('hair_m_split_layer_bun_none', 'hair', 'ทรง #069 · แสกกลาง + ซอยเลเยอร์ + มวยบน', 'Hair #069 · split/layer/bun', 11000, 'common', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 369, null),
  ('hair_m_curtain_mid_spikes_clip', 'hair', 'ทรง #070 · ม่านหน้า + ประบ่า + ตั้งชี้ + กิ๊บดาว', 'Hair #070 · curtain/mid/spikes/clip', 50000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 370, null),
  ('hair_m_none_long_flat_pony', 'hair', 'ทรง #071 · เปิดหน้าผาก + ยาว + เรียบ + หางม้า', 'Hair #071 · none/long/flat/pony', 10000, 'common', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 371, null),
  ('hair_m_none_wave_bun_flower', 'hair', 'ทรง #072 · เปิดหน้าผาก + ลอนยาว + มวยบน + ดอกไม้', 'Hair #072 · none/wave/bun/flower', 25000, 'rare', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 372, null),
  ('hair_m_side_long_spikes_ahoge', 'hair', 'ทรง #073 · ปัดข้าง + ยาว + ตั้งชี้ + เส้นผมชี้', 'Hair #073 · side/long/spikes/ahoge', 6000, 'common', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 373, null),
  ('hair_m_none_long_flat_dango', 'hair', 'ทรง #074 · เปิดหน้าผาก + ยาว + เรียบ + ดังโงะคู่', 'Hair #074 · none/long/flat/dango', 11000, 'common', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 374, null),
  ('hair_m_spiky_xlong_bun_twin', 'hair', 'ทรง #075 · หน้าม้าชี้ + ยาวพิเศษ + มวยบน + แกละคู่', 'Hair #075 · spiky/xlong/bun/twin', 167000, 'epic', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 375, null),
  ('hair_m_spiky_layer_knot_none', 'hair', 'ทรง #076 · หน้าม้าชี้ + ซอยเลเยอร์ + จุกซามูไร', 'Hair #076 · spiky/layer/knot', 91000, 'epic', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 376, null),
  ('hair_m_none_mid_quiff_side', 'hair', 'ทรง #077 · เปิดหน้าผาก + ประบ่า + ควิฟ + หางม้าข้าง', 'Hair #077 · none/mid/quiff/side', 25000, 'rare', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 377, null),
  ('hair_m_none_xlong_volume_ahoge', 'hair', 'ทรง #078 · เปิดหน้าผาก + ยาวพิเศษ + พองฟู + เส้นผมชี้', 'Hair #078 · none/xlong/volume/ahoge', 46000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 378, null),
  ('hair_m_side_wave_quiff_side', 'hair', 'ทรง #079 · ปัดข้าง + ลอนยาว + ควิฟ + หางม้าข้าง', 'Hair #079 · side/wave/quiff/side', 115000, 'epic', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 379, null),
  ('hair_m_bangs_bob_knot_clip', 'hair', 'ทรง #080 · หน้าม้ายาว + บ๊อบ + จุกซามูไร + กิ๊บดาว', 'Hair #080 · bangs/bob/knot/clip', 24000, 'rare', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 380, null),
  ('hair_m_side_xlong_volume_dango', 'hair', 'ทรง #081 · ปัดข้าง + ยาวพิเศษ + พองฟู + ดังโงะคู่', 'Hair #081 · side/xlong/volume/dango', 50000, 'rare', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 381, null),
  ('hair_m_spiky_mid_bun_none', 'hair', 'ทรง #082 · หน้าม้าชี้ + ประบ่า + มวยบน', 'Hair #082 · spiky/mid/bun', 15000, 'common', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 382, null),
  ('hair_m_spiky_mid_mohawk_ribbon', 'hair', 'ทรง #083 · หน้าม้าชี้ + ประบ่า + โมฮอว์ก + โบว์แดง', 'Hair #083 · spiky/mid/mohawk/ribbon', 110000, 'epic', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 383, null),
  ('hair_m_curtain_long_quiff_twin', 'hair', 'ทรง #084 · ม่านหน้า + ยาว + ควิฟ + แกละคู่', 'Hair #084 · curtain/long/quiff/twin', 123000, 'epic', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 384, null),
  ('hair_m_fringe_mid_volume_pony', 'hair', 'ทรง #085 · หน้าม้าตรง + ประบ่า + พองฟู + หางม้า', 'Hair #085 · fringe/mid/volume/pony', 13000, 'common', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 385, null),
  ('hair_m_bangs_long_knot_braid', 'hair', 'ทรง #086 · หน้าม้ายาว + ยาว + จุกซามูไร + เปียยาว', 'Hair #086 · bangs/long/knot/braid', 39000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 386, null),
  ('hair_m_bangs_layer_bun_clip', 'hair', 'ทรง #087 · หน้าม้ายาว + ซอยเลเยอร์ + มวยบน + กิ๊บดาว', 'Hair #087 · bangs/layer/bun/clip', 22000, 'rare', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 387, null),
  ('hair_m_split_mid_mohawk_ahoge', 'hair', 'ทรง #088 · แสกกลาง + ประบ่า + โมฮอว์ก + เส้นผมชี้', 'Hair #088 · split/mid/mohawk/ahoge', 44000, 'rare', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 388, null),
  ('hair_m_split_bob_spikes_ribbon', 'hair', 'ทรง #089 · แสกกลาง + บ๊อบ + ตั้งชี้ + โบว์แดง', 'Hair #089 · split/bob/spikes/ribbon', 5000, 'common', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 389, null),
  ('hair_m_curtain_bob_bun_twin', 'hair', 'ทรง #090 · ม่านหน้า + บ๊อบ + มวยบน + แกละคู่', 'Hair #090 · curtain/bob/bun/twin', 29000, 'rare', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 390, null),
  ('hair_m_none_bob_knot_ahoge', 'hair', 'ทรง #091 · เปิดหน้าผาก + บ๊อบ + จุกซามูไร + เส้นผมชี้', 'Hair #091 · none/bob/knot/ahoge', 60000, 'rare', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 391, null),
  ('hair_m_spiky_short_spikes_twin', 'hair', 'ทรง #092 · หน้าม้าชี้ + สั้น + ตั้งชี้ + แกละคู่', 'Hair #092 · spiky/short/spikes/twin', 48000, 'rare', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 392, null),
  ('hair_m_fringe_short_flat_ahoge', 'hair', 'ทรง #093 · หน้าม้าตรง + สั้น + เรียบ + เส้นผมชี้', 'Hair #093 · fringe/short/flat/ahoge', 8000, 'common', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 393, null),
  ('hair_m_fringe_long_knot_pony', 'hair', 'ทรง #094 · หน้าม้าตรง + ยาว + จุกซามูไร + หางม้า', 'Hair #094 · fringe/long/knot/pony', 26000, 'rare', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 394, null),
  ('hair_m_curtain_short_spikes_ahoge', 'hair', 'ทรง #095 · ม่านหน้า + สั้น + ตั้งชี้ + เส้นผมชี้', 'Hair #095 · curtain/short/spikes/ahoge', 26000, 'rare', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 395, null),
  ('hair_m_fringe_long_bun_braid', 'hair', 'ทรง #096 · หน้าม้าตรง + ยาว + มวยบน + เปียยาว', 'Hair #096 · fringe/long/bun/braid', 9000, 'common', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 396, null),
  ('hair_m_spiky_layer_volume_none', 'hair', 'ทรง #097 · หน้าม้าชี้ + ซอยเลเยอร์ + พองฟู', 'Hair #097 · spiky/layer/volume', 38000, 'rare', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 397, null),
  ('hair_m_side_short_flat_twin', 'hair', 'ทรง #098 · ปัดข้าง + สั้น + เรียบ + แกละคู่', 'Hair #098 · side/short/flat/twin', 5000, 'common', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 398, null),
  ('hair_m_side_long_spikes_clip', 'hair', 'ทรง #099 · ปัดข้าง + ยาว + ตั้งชี้ + กิ๊บดาว', 'Hair #099 · side/long/spikes/clip', 14000, 'common', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 399, null),
  ('hair_m_side_long_bun_ahoge', 'hair', 'ทรง #100 · ปัดข้าง + ยาว + มวยบน + เส้นผมชี้', 'Hair #100 · side/long/bun/ahoge', 5000, 'common', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 400, null),
  ('hair_m_bangs_layer_volume_twin', 'hair', 'ทรง #101 · หน้าม้ายาว + ซอยเลเยอร์ + พองฟู + แกละคู่', 'Hair #101 · bangs/layer/volume/twin', 55000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 401, null),
  ('hair_m_curtain_wave_quiff_ahoge', 'hair', 'ทรง #102 · ม่านหน้า + ลอนยาว + ควิฟ + เส้นผมชี้', 'Hair #102 · curtain/wave/quiff/ahoge', 260000, 'legendary', true, 50, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 402, null),
  ('hair_m_split_bob_mohawk_flower', 'hair', 'ทรง #103 · แสกกลาง + บ๊อบ + โมฮอว์ก + ดอกไม้', 'Hair #103 · split/bob/mohawk/flower', 39000, 'rare', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 403, null),
  ('hair_m_spiky_short_volume_twin', 'hair', 'ทรง #104 · หน้าม้าชี้ + สั้น + พองฟู + แกละคู่', 'Hair #104 · spiky/short/volume/twin', 28000, 'rare', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 404, null),
  ('hair_m_none_long_volume_twin', 'hair', 'ทรง #105 · เปิดหน้าผาก + ยาว + พองฟู + แกละคู่', 'Hair #105 · none/long/volume/twin', 12000, 'common', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 405, null),
  ('hair_m_bangs_bob_spikes_ahoge', 'hair', 'ทรง #106 · หน้าม้ายาว + บ๊อบ + ตั้งชี้ + เส้นผมชี้', 'Hair #106 · bangs/bob/spikes/ahoge', 15000, 'common', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 406, null),
  ('hair_m_side_wave_bun_twin', 'hair', 'ทรง #107 · ปัดข้าง + ลอนยาว + มวยบน + แกละคู่', 'Hair #107 · side/wave/bun/twin', 56000, 'rare', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 407, null),
  ('hair_m_side_long_mohawk_twin', 'hair', 'ทรง #108 · ปัดข้าง + ยาว + โมฮอว์ก + แกละคู่', 'Hair #108 · side/long/mohawk/twin', 32000, 'rare', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 408, null),
  ('hair_m_split_layer_volume_clip', 'hair', 'ทรง #109 · แสกกลาง + ซอยเลเยอร์ + พองฟู + กิ๊บดาว', 'Hair #109 · split/layer/volume/clip', 28000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 409, null),
  ('hair_m_side_short_bun_flower', 'hair', 'ทรง #110 · ปัดข้าง + สั้น + มวยบน + ดอกไม้', 'Hair #110 · side/short/bun/flower', 14000, 'common', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 410, null),
  ('hair_m_spiky_mid_flat_flower', 'hair', 'ทรง #111 · หน้าม้าชี้ + ประบ่า + เรียบ + ดอกไม้', 'Hair #111 · spiky/mid/flat/flower', 41000, 'rare', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 411, null),
  ('hair_m_side_layer_spikes_pony', 'hair', 'ทรง #112 · ปัดข้าง + ซอยเลเยอร์ + ตั้งชี้ + หางม้า', 'Hair #112 · side/layer/spikes/pony', 59000, 'rare', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 412, null),
  ('hair_m_none_long_volume_none', 'hair', 'ทรง #113 · เปิดหน้าผาก + ยาว + พองฟู', 'Hair #113 · none/long/volume', 8000, 'common', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 413, null),
  ('hair_m_fringe_layer_knot_flower', 'hair', 'ทรง #114 · หน้าม้าตรง + ซอยเลเยอร์ + จุกซามูไร + ดอกไม้', 'Hair #114 · fringe/layer/knot/flower', 194000, 'epic', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 414, null),
  ('hair_m_split_xlong_volume_clip', 'hair', 'ทรง #115 · แสกกลาง + ยาวพิเศษ + พองฟู + กิ๊บดาว', 'Hair #115 · split/xlong/volume/clip', 50000, 'rare', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 415, null),
  ('hair_m_bangs_short_bun_dango', 'hair', 'ทรง #116 · หน้าม้ายาว + สั้น + มวยบน + ดังโงะคู่', 'Hair #116 · bangs/short/bun/dango', 10000, 'common', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 416, null),
  ('hair_m_spiky_mid_knot_braid', 'hair', 'ทรง #117 · หน้าม้าชี้ + ประบ่า + จุกซามูไร + เปียยาว', 'Hair #117 · spiky/mid/knot/braid', 149000, 'epic', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 417, null),
  ('hair_m_none_long_flat_flower', 'hair', 'ทรง #118 · เปิดหน้าผาก + ยาว + เรียบ + ดอกไม้', 'Hair #118 · none/long/flat/flower', 14000, 'common', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 418, null),
  ('hair_m_fringe_layer_flat_twin', 'hair', 'ทรง #119 · หน้าม้าตรง + ซอยเลเยอร์ + เรียบ + แกละคู่', 'Hair #119 · fringe/layer/flat/twin', 46000, 'rare', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 419, null),
  ('hair_m_side_short_spikes_clip', 'hair', 'ทรง #120 · ปัดข้าง + สั้น + ตั้งชี้ + กิ๊บดาว', 'Hair #120 · side/short/spikes/clip', 10000, 'common', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 420, null),
  ('hair_m_fringe_mid_quiff_clip', 'hair', 'ทรง #121 · หน้าม้าตรง + ประบ่า + ควิฟ + กิ๊บดาว', 'Hair #121 · fringe/mid/quiff/clip', 26000, 'rare', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 421, null),
  ('hair_m_split_layer_quiff_ahoge', 'hair', 'ทรง #122 · แสกกลาง + ซอยเลเยอร์ + ควิฟ + เส้นผมชี้', 'Hair #122 · split/layer/quiff/ahoge', 190000, 'epic', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 422, null),
  ('hair_m_bangs_layer_flat_ribbon', 'hair', 'ทรง #123 · หน้าม้ายาว + ซอยเลเยอร์ + เรียบ + โบว์แดง', 'Hair #123 · bangs/layer/flat/ribbon', 36000, 'rare', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 423, null),
  ('hair_m_bangs_short_flat_ribbon', 'hair', 'ทรง #124 · หน้าม้ายาว + สั้น + เรียบ + โบว์แดง', 'Hair #124 · bangs/short/flat/ribbon', 15000, 'common', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 424, null),
  ('hair_m_none_long_knot_side', 'hair', 'ทรง #125 · เปิดหน้าผาก + ยาว + จุกซามูไร + หางม้าข้าง', 'Hair #125 · none/long/knot/side', 58000, 'rare', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 425, null),
  ('hair_m_split_xlong_bun_flower', 'hair', 'ทรง #126 · แสกกลาง + ยาวพิเศษ + มวยบน + ดอกไม้', 'Hair #126 · split/xlong/bun/flower', 33000, 'rare', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 426, null),
  ('hair_m_fringe_bob_volume_none', 'hair', 'ทรง #127 · หน้าม้าตรง + บ๊อบ + พองฟู', 'Hair #127 · fringe/bob/volume', 11000, 'common', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 427, null),
  ('hair_m_fringe_mid_volume_clip', 'hair', 'ทรง #128 · หน้าม้าตรง + ประบ่า + พองฟู + กิ๊บดาว', 'Hair #128 · fringe/mid/volume/clip', 15000, 'common', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 428, null),
  ('hair_m_side_layer_bun_none', 'hair', 'ทรง #129 · ปัดข้าง + ซอยเลเยอร์ + มวยบน', 'Hair #129 · side/layer/bun', 8000, 'common', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 429, null),
  ('hair_m_split_xlong_knot_none', 'hair', 'ทรง #130 · แสกกลาง + ยาวพิเศษ + จุกซามูไร', 'Hair #130 · split/xlong/knot', 59000, 'rare', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 430, null),
  ('hair_m_bangs_short_mohawk_none', 'hair', 'ทรง #131 · หน้าม้ายาว + สั้น + โมฮอว์ก', 'Hair #131 · bangs/short/mohawk', 14000, 'common', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 431, null),
  ('hair_m_side_bob_volume_ribbon', 'hair', 'ทรง #132 · ปัดข้าง + บ๊อบ + พองฟู + โบว์แดง', 'Hair #132 · side/bob/volume/ribbon', 5000, 'common', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 432, null),
  ('hair_m_bangs_xlong_volume_flower', 'hair', 'ทรง #133 · หน้าม้ายาว + ยาวพิเศษ + พองฟู + ดอกไม้', 'Hair #133 · bangs/xlong/volume/flower', 45000, 'rare', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 433, null),
  ('hair_m_fringe_long_spikes_none', 'hair', 'ทรง #134 · หน้าม้าตรง + ยาว + ตั้งชี้', 'Hair #134 · fringe/long/spikes', 10000, 'common', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 434, null),
  ('hair_m_bangs_xlong_knot_flower', 'hair', 'ทรง #135 · หน้าม้ายาว + ยาวพิเศษ + จุกซามูไร + ดอกไม้', 'Hair #135 · bangs/xlong/knot/flower', 110000, 'epic', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 435, null),
  ('hair_m_none_layer_bun_ribbon', 'hair', 'ทรง #136 · เปิดหน้าผาก + ซอยเลเยอร์ + มวยบน + โบว์แดง', 'Hair #136 · none/layer/bun/ribbon', 50000, 'rare', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 436, null),
  ('hair_m_fringe_short_spikes_braid', 'hair', 'ทรง #137 · หน้าม้าตรง + สั้น + ตั้งชี้ + เปียยาว', 'Hair #137 · fringe/short/spikes/braid', 7000, 'common', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 437, null),
  ('hair_m_none_mid_knot_ahoge', 'hair', 'ทรง #138 · เปิดหน้าผาก + ประบ่า + จุกซามูไร + เส้นผมชี้', 'Hair #138 · none/mid/knot/ahoge', 30000, 'rare', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 438, null),
  ('hair_m_none_bob_mohawk_ribbon', 'hair', 'ทรง #139 · เปิดหน้าผาก + บ๊อบ + โมฮอว์ก + โบว์แดง', 'Hair #139 · none/bob/mohawk/ribbon', 34000, 'rare', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 439, null),
  ('hair_m_bangs_layer_volume_dango', 'hair', 'ทรง #140 · หน้าม้ายาว + ซอยเลเยอร์ + พองฟู + ดังโงะคู่', 'Hair #140 · bangs/layer/volume/dango', 56000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 440, null),
  ('hair_m_fringe_xlong_quiff_twin', 'hair', 'ทรง #141 · หน้าม้าตรง + ยาวพิเศษ + ควิฟ + แกละคู่', 'Hair #141 · fringe/xlong/quiff/twin', 150000, 'epic', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 441, null),
  ('hair_m_curtain_short_knot_dango', 'hair', 'ทรง #142 · ม่านหน้า + สั้น + จุกซามูไร + ดังโงะคู่', 'Hair #142 · curtain/short/knot/dango', 176000, 'epic', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 442, null),
  ('hair_m_fringe_wave_volume_dango', 'hair', 'ทรง #143 · หน้าม้าตรง + ลอนยาว + พองฟู + ดังโงะคู่', 'Hair #143 · fringe/wave/volume/dango', 37000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 443, null),
  ('hair_m_split_short_volume_twin', 'hair', 'ทรง #144 · แสกกลาง + สั้น + พองฟู + แกละคู่', 'Hair #144 · split/short/volume/twin', 8000, 'common', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 444, null),
  ('hair_m_curtain_short_volume_flower', 'hair', 'ทรง #145 · ม่านหน้า + สั้น + พองฟู + ดอกไม้', 'Hair #145 · curtain/short/volume/flower', 55000, 'rare', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 445, null),
  ('hair_m_bangs_mid_quiff_ahoge', 'hair', 'ทรง #146 · หน้าม้ายาว + ประบ่า + ควิฟ + เส้นผมชี้', 'Hair #146 · bangs/mid/quiff/ahoge', 53000, 'rare', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 446, null),
  ('hair_m_split_mid_flat_twin', 'hair', 'ทรง #147 · แสกกลาง + ประบ่า + เรียบ + แกละคู่', 'Hair #147 · split/mid/flat/twin', 6000, 'common', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 447, null),
  ('hair_m_fringe_short_mohawk_twin', 'hair', 'ทรง #148 · หน้าม้าตรง + สั้น + โมฮอว์ก + แกละคู่', 'Hair #148 · fringe/short/mohawk/twin', 56000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 448, null),
  ('hair_m_spiky_xlong_quiff_none', 'hair', 'ทรง #149 · หน้าม้าชี้ + ยาวพิเศษ + ควิฟ', 'Hair #149 · spiky/xlong/quiff', 189000, 'epic', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 449, null),
  ('hair_m_none_bob_spikes_none', 'hair', 'ทรง #150 · เปิดหน้าผาก + บ๊อบ + ตั้งชี้', 'Hair #150 · none/bob/spikes', 10000, 'common', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 450, null),
  ('hair_m_bangs_bob_mohawk_ahoge', 'hair', 'ทรง #151 · หน้าม้ายาว + บ๊อบ + โมฮอว์ก + เส้นผมชี้', 'Hair #151 · bangs/bob/mohawk/ahoge', 49000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 451, null),
  ('hair_m_bangs_bob_flat_ahoge', 'hair', 'ทรง #152 · หน้าม้ายาว + บ๊อบ + เรียบ + เส้นผมชี้', 'Hair #152 · bangs/bob/flat/ahoge', 15000, 'common', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 452, null),
  ('hair_m_bangs_long_quiff_clip', 'hair', 'ทรง #153 · หน้าม้ายาว + ยาว + ควิฟ + กิ๊บดาว', 'Hair #153 · bangs/long/quiff/clip', 22000, 'rare', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 453, null),
  ('hair_m_spiky_layer_knot_twin', 'hair', 'ทรง #154 · หน้าม้าชี้ + ซอยเลเยอร์ + จุกซามูไร + แกละคู่', 'Hair #154 · spiky/layer/knot/twin', 430000, 'legendary', true, 50, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 454, null),
  ('hair_m_curtain_xlong_volume_none', 'hair', 'ทรง #155 · ม่านหน้า + ยาวพิเศษ + พองฟู', 'Hair #155 · curtain/xlong/volume', 52000, 'rare', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 455, null),
  ('hair_m_curtain_bob_flat_clip', 'hair', 'ทรง #156 · ม่านหน้า + บ๊อบ + เรียบ + กิ๊บดาว', 'Hair #156 · curtain/bob/flat/clip', 56000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 456, null),
  ('hair_m_fringe_mid_knot_braid', 'hair', 'ทรง #157 · หน้าม้าตรง + ประบ่า + จุกซามูไร + เปียยาว', 'Hair #157 · fringe/mid/knot/braid', 51000, 'rare', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 457, null),
  ('hair_m_bangs_layer_mohawk_ribbon', 'hair', 'ทรง #158 · หน้าม้ายาว + ซอยเลเยอร์ + โมฮอว์ก + โบว์แดง', 'Hair #158 · bangs/layer/mohawk/ribbon', 186000, 'epic', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 458, null),
  ('hair_m_none_xlong_flat_ahoge', 'hair', 'ทรง #159 · เปิดหน้าผาก + ยาวพิเศษ + เรียบ + เส้นผมชี้', 'Hair #159 · none/xlong/flat/ahoge', 49000, 'rare', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 459, null),
  ('hair_m_split_layer_quiff_braid', 'hair', 'ทรง #160 · แสกกลาง + ซอยเลเยอร์ + ควิฟ + เปียยาว', 'Hair #160 · split/layer/quiff/braid', 190000, 'epic', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 460, null),
  ('hair_m_side_bob_bun_twin', 'hair', 'ทรง #161 · ปัดข้าง + บ๊อบ + มวยบน + แกละคู่', 'Hair #161 · side/bob/bun/twin', 11000, 'common', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 461, null),
  ('hair_m_side_wave_bun_ahoge', 'hair', 'ทรง #162 · ปัดข้าง + ลอนยาว + มวยบน + เส้นผมชี้', 'Hair #162 · side/wave/bun/ahoge', 57000, 'rare', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 462, null),
  ('hair_m_spiky_short_volume_side', 'hair', 'ทรง #163 · หน้าม้าชี้ + สั้น + พองฟู + หางม้าข้าง', 'Hair #163 · spiky/short/volume/side', 33000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 463, null),
  ('hair_m_bangs_layer_bun_flower', 'hair', 'ทรง #164 · หน้าม้ายาว + ซอยเลเยอร์ + มวยบน + ดอกไม้', 'Hair #164 · bangs/layer/bun/flower', 54000, 'rare', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 464, null),
  ('hair_m_spiky_layer_volume_twin', 'hair', 'ทรง #165 · หน้าม้าชี้ + ซอยเลเยอร์ + พองฟู + แกละคู่', 'Hair #165 · spiky/layer/volume/twin', 111000, 'epic', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 465, null),
  ('hair_m_side_wave_flat_side', 'hair', 'ทรง #166 · ปัดข้าง + ลอนยาว + เรียบ + หางม้าข้าง', 'Hair #166 · side/wave/flat/side', 34000, 'rare', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 466, null),
  ('hair_m_fringe_xlong_bun_clip', 'hair', 'ทรง #167 · หน้าม้าตรง + ยาวพิเศษ + มวยบน + กิ๊บดาว', 'Hair #167 · fringe/xlong/bun/clip', 27000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 467, null),
  ('hair_m_curtain_short_mohawk_ribbon', 'hair', 'ทรง #168 · ม่านหน้า + สั้น + โมฮอว์ก + โบว์แดง', 'Hair #168 · curtain/short/mohawk/ribbon', 166000, 'epic', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 468, null),
  ('hair_m_none_short_volume_pony', 'hair', 'ทรง #169 · เปิดหน้าผาก + สั้น + พองฟู + หางม้า', 'Hair #169 · none/short/volume/pony', 7000, 'common', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 469, null),
  ('hair_m_fringe_bob_flat_pony', 'hair', 'ทรง #170 · หน้าม้าตรง + บ๊อบ + เรียบ + หางม้า', 'Hair #170 · fringe/bob/flat/pony', 10000, 'common', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 470, null),
  ('hair_m_bangs_mid_spikes_none', 'hair', 'ทรง #171 · หน้าม้ายาว + ประบ่า + ตั้งชี้', 'Hair #171 · bangs/mid/spikes', 8000, 'common', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 471, null),
  ('hair_m_split_wave_volume_dango', 'hair', 'ทรง #172 · แสกกลาง + ลอนยาว + พองฟู + ดังโงะคู่', 'Hair #172 · split/wave/volume/dango', 50000, 'rare', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 472, null),
  ('hair_m_side_long_flat_braid', 'hair', 'ทรง #173 · ปัดข้าง + ยาว + เรียบ + เปียยาว', 'Hair #173 · side/long/flat/braid', 15000, 'common', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 473, null),
  ('hair_m_fringe_long_bun_none', 'hair', 'ทรง #174 · หน้าม้าตรง + ยาว + มวยบน', 'Hair #174 · fringe/long/bun', 12000, 'common', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 474, null),
  ('hair_m_split_long_flat_twin', 'hair', 'ทรง #175 · แสกกลาง + ยาว + เรียบ + แกละคู่', 'Hair #175 · split/long/flat/twin', 11000, 'common', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 475, null),
  ('hair_m_none_layer_spikes_ahoge', 'hair', 'ทรง #176 · เปิดหน้าผาก + ซอยเลเยอร์ + ตั้งชี้ + เส้นผมชี้', 'Hair #176 · none/layer/spikes/ahoge', 21000, 'rare', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 476, null),
  ('hair_m_curtain_layer_flat_clip', 'hair', 'ทรง #177 · ม่านหน้า + ซอยเลเยอร์ + เรียบ + กิ๊บดาว', 'Hair #177 · curtain/layer/flat/clip', 148000, 'epic', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 477, null),
  ('hair_m_side_short_quiff_clip', 'hair', 'ทรง #178 · ปัดข้าง + สั้น + ควิฟ + กิ๊บดาว', 'Hair #178 · side/short/quiff/clip', 23000, 'rare', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 478, null),
  ('hair_m_spiky_bob_flat_none', 'hair', 'ทรง #179 · หน้าม้าชี้ + บ๊อบ + เรียบ', 'Hair #179 · spiky/bob/flat', 9000, 'common', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 479, null),
  ('hair_m_curtain_wave_bun_none', 'hair', 'ทรง #180 · ม่านหน้า + ลอนยาว + มวยบน', 'Hair #180 · curtain/wave/bun', 44000, 'rare', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 480, null),
  ('hair_m_spiky_long_spikes_twin', 'hair', 'ทรง #181 · หน้าม้าชี้ + ยาว + ตั้งชี้ + แกละคู่', 'Hair #181 · spiky/long/spikes/twin', 21000, 'rare', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 481, null),
  ('hair_m_none_short_knot_braid', 'hair', 'ทรง #182 · เปิดหน้าผาก + สั้น + จุกซามูไร + เปียยาว', 'Hair #182 · none/short/knot/braid', 22000, 'rare', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 482, null),
  ('hair_m_fringe_wave_bun_twin', 'hair', 'ทรง #183 · หน้าม้าตรง + ลอนยาว + มวยบน + แกละคู่', 'Hair #183 · fringe/wave/bun/twin', 23000, 'rare', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 483, null),
  ('hair_m_bangs_layer_bun_none', 'hair', 'ทรง #184 · หน้าม้ายาว + ซอยเลเยอร์ + มวยบน', 'Hair #184 · bangs/layer/bun', 7000, 'common', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 484, null),
  ('hair_m_none_bob_spikes_flower', 'hair', 'ทรง #185 · เปิดหน้าผาก + บ๊อบ + ตั้งชี้ + ดอกไม้', 'Hair #185 · none/bob/spikes/flower', 11000, 'common', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 485, null),
  ('hair_m_curtain_bob_quiff_ribbon', 'hair', 'ทรง #186 · ม่านหน้า + บ๊อบ + ควิฟ + โบว์แดง', 'Hair #186 · curtain/bob/quiff/ribbon', 129000, 'epic', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 486, null),
  ('hair_m_fringe_long_spikes_flower', 'hair', 'ทรง #187 · หน้าม้าตรง + ยาว + ตั้งชี้ + ดอกไม้', 'Hair #187 · fringe/long/spikes/flower', 7000, 'common', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 487, null),
  ('hair_m_fringe_short_mohawk_none', 'hair', 'ทรง #188 · หน้าม้าตรง + สั้น + โมฮอว์ก', 'Hair #188 · fringe/short/mohawk', 6000, 'common', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 488, null),
  ('hair_m_side_layer_flat_side', 'hair', 'ทรง #189 · ปัดข้าง + ซอยเลเยอร์ + เรียบ + หางม้าข้าง', 'Hair #189 · side/layer/flat/side', 33000, 'rare', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 489, null),
  ('hair_m_curtain_layer_quiff_dango', 'hair', 'ทรง #190 · ม่านหน้า + ซอยเลเยอร์ + ควิฟ + ดังโงะคู่', 'Hair #190 · curtain/layer/quiff/dango', 350000, 'legendary', true, 50, '{"ic": "💇", "col": "#be123c"}'::jsonb, 490, null),
  ('hair_m_split_long_bun_pony', 'hair', 'ทรง #191 · แสกกลาง + ยาว + มวยบน + หางม้า', 'Hair #191 · split/long/bun/pony', 11000, 'common', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 491, null),
  ('hair_m_curtain_mid_quiff_side', 'hair', 'ทรง #192 · ม่านหน้า + ประบ่า + ควิฟ + หางม้าข้าง', 'Hair #192 · curtain/mid/quiff/side', 116000, 'epic', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 492, null),
  ('hair_m_none_wave_volume_clip', 'hair', 'ทรง #193 · เปิดหน้าผาก + ลอนยาว + พองฟู + กิ๊บดาว', 'Hair #193 · none/wave/volume/clip', 41000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 493, null),
  ('hair_m_curtain_xlong_bun_flower', 'hair', 'ทรง #194 · ม่านหน้า + ยาวพิเศษ + มวยบน + ดอกไม้', 'Hair #194 · curtain/xlong/bun/flower', 174000, 'epic', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 494, null),
  ('hair_m_bangs_wave_bun_braid', 'hair', 'ทรง #195 · หน้าม้ายาว + ลอนยาว + มวยบน + เปียยาว', 'Hair #195 · bangs/wave/bun/braid', 56000, 'rare', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 495, null),
  ('hair_m_none_long_bun_none', 'hair', 'ทรง #196 · เปิดหน้าผาก + ยาว + มวยบน', 'Hair #196 · none/long/bun', 7000, 'common', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 496, null),
  ('hair_m_bangs_mid_knot_flower', 'hair', 'ทรง #197 · หน้าม้ายาว + ประบ่า + จุกซามูไร + ดอกไม้', 'Hair #197 · bangs/mid/knot/flower', 34000, 'rare', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 497, null),
  ('hair_m_none_long_spikes_flower', 'hair', 'ทรง #198 · เปิดหน้าผาก + ยาว + ตั้งชี้ + ดอกไม้', 'Hair #198 · none/long/spikes/flower', 12000, 'common', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 498, null),
  ('hair_m_bangs_bob_knot_flower', 'hair', 'ทรง #199 · หน้าม้ายาว + บ๊อบ + จุกซามูไร + ดอกไม้', 'Hair #199 · bangs/bob/knot/flower', 40000, 'rare', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 499, null),
  ('hair_m_bangs_long_mohawk_ahoge', 'hair', 'ทรง #200 · หน้าม้ายาว + ยาว + โมฮอว์ก + เส้นผมชี้', 'Hair #200 · bangs/long/mohawk/ahoge', 20000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 500, null),
  ('hair_m_side_short_volume_none', 'hair', 'ทรง #201 · ปัดข้าง + สั้น + พองฟู', 'Hair #201 · side/short/volume', 6000, 'common', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 501, null),
  ('hair_m_fringe_layer_spikes_braid', 'hair', 'ทรง #202 · หน้าม้าตรง + ซอยเลเยอร์ + ตั้งชี้ + เปียยาว', 'Hair #202 · fringe/layer/spikes/braid', 58000, 'rare', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 502, null),
  ('hair_m_spiky_xlong_quiff_side', 'hair', 'ทรง #203 · หน้าม้าชี้ + ยาวพิเศษ + ควิฟ + หางม้าข้าง', 'Hair #203 · spiky/xlong/quiff/side', 290000, 'legendary', true, 50, '{"ic": "💇", "col": "#be123c"}'::jsonb, 503, null),
  ('hair_m_spiky_layer_flat_twin', 'hair', 'ทรง #204 · หน้าม้าชี้ + ซอยเลเยอร์ + เรียบ + แกละคู่', 'Hair #204 · spiky/layer/flat/twin', 176000, 'epic', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 504, null),
  ('hair_m_bangs_layer_bun_braid', 'hair', 'ทรง #205 · หน้าม้ายาว + ซอยเลเยอร์ + มวยบน + เปียยาว', 'Hair #205 · bangs/layer/bun/braid', 59000, 'rare', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 505, null),
  ('hair_m_bangs_layer_spikes_braid', 'hair', 'ทรง #206 · หน้าม้ายาว + ซอยเลเยอร์ + ตั้งชี้ + เปียยาว', 'Hair #206 · bangs/layer/spikes/braid', 29000, 'rare', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 506, null),
  ('hair_m_curtain_bob_flat_none', 'hair', 'ทรง #207 · ม่านหน้า + บ๊อบ + เรียบ', 'Hair #207 · curtain/bob/flat', 13000, 'common', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 507, null),
  ('hair_m_split_wave_quiff_dango', 'hair', 'ทรง #208 · แสกกลาง + ลอนยาว + ควิฟ + ดังโงะคู่', 'Hair #208 · split/wave/quiff/dango', 163000, 'epic', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 508, null),
  ('hair_m_bangs_xlong_knot_braid', 'hair', 'ทรง #209 · หน้าม้ายาว + ยาวพิเศษ + จุกซามูไร + เปียยาว', 'Hair #209 · bangs/xlong/knot/braid', 180000, 'epic', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 509, null),
  ('hair_m_fringe_short_volume_none', 'hair', 'ทรง #210 · หน้าม้าตรง + สั้น + พองฟู', 'Hair #210 · fringe/short/volume', 13000, 'common', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 510, null),
  ('hair_m_curtain_bob_knot_flower', 'hair', 'ทรง #211 · ม่านหน้า + บ๊อบ + จุกซามูไร + ดอกไม้', 'Hair #211 · curtain/bob/knot/flower', 101000, 'epic', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 511, null),
  ('hair_m_split_layer_bun_ribbon', 'hair', 'ทรง #212 · แสกกลาง + ซอยเลเยอร์ + มวยบน + โบว์แดง', 'Hair #212 · split/layer/bun/ribbon', 39000, 'rare', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 512, null),
  ('hair_m_side_bob_mohawk_ahoge', 'hair', 'ทรง #213 · ปัดข้าง + บ๊อบ + โมฮอว์ก + เส้นผมชี้', 'Hair #213 · side/bob/mohawk/ahoge', 32000, 'rare', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 513, null),
  ('hair_m_fringe_mid_bun_twin', 'hair', 'ทรง #214 · หน้าม้าตรง + ประบ่า + มวยบน + แกละคู่', 'Hair #214 · fringe/mid/bun/twin', 8000, 'common', false, null, '{"ic": "💇", "col": "#3f2a1e"}'::jsonb, 514, null),
  ('hair_m_none_xlong_knot_braid', 'hair', 'ทรง #215 · เปิดหน้าผาก + ยาวพิเศษ + จุกซามูไร + เปียยาว', 'Hair #215 · none/xlong/knot/braid', 87000, 'epic', false, null, '{"ic": "💇", "col": "#be123c"}'::jsonb, 515, null),
  ('hair_m_split_xlong_volume_braid', 'hair', 'ทรง #216 · แสกกลาง + ยาวพิเศษ + พองฟู + เปียยาว', 'Hair #216 · split/xlong/volume/braid', 37000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 516, null),
  ('hair_m_side_mid_spikes_side', 'hair', 'ทรง #217 · ปัดข้าง + ประบ่า + ตั้งชี้ + หางม้าข้าง', 'Hair #217 · side/mid/spikes/side', 14000, 'common', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 517, null),
  ('hair_m_curtain_mid_mohawk_none', 'hair', 'ทรง #218 · ม่านหน้า + ประบ่า + โมฮอว์ก', 'Hair #218 · curtain/mid/mohawk', 30000, 'rare', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 518, null),
  ('hair_m_bangs_layer_quiff_none', 'hair', 'ทรง #219 · หน้าม้ายาว + ซอยเลเยอร์ + ควิฟ', 'Hair #219 · bangs/layer/quiff', 33000, 'rare', false, null, '{"ic": "💇", "col": "#6d28d9"}'::jsonb, 519, null),
  ('hair_m_spiky_bob_volume_twin', 'hair', 'ทรง #220 · หน้าม้าชี้ + บ๊อบ + พองฟู + แกละคู่', 'Hair #220 · spiky/bob/volume/twin', 50000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 520, null),
  ('hair_m_fringe_short_quiff_pony', 'hair', 'ทรง #221 · หน้าม้าตรง + สั้น + ควิฟ + หางม้า', 'Hair #221 · fringe/short/quiff/pony', 52000, 'rare', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 521, null),
  ('hair_m_bangs_short_mohawk_pony', 'hair', 'ทรง #222 · หน้าม้ายาว + สั้น + โมฮอว์ก + หางม้า', 'Hair #222 · bangs/short/mohawk/pony', 22000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 522, null),
  ('hair_m_curtain_layer_bun_clip', 'hair', 'ทรง #223 · ม่านหน้า + ซอยเลเยอร์ + มวยบน + กิ๊บดาว', 'Hair #223 · curtain/layer/bun/clip', 101000, 'epic', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 523, null),
  ('hair_m_curtain_xlong_bun_clip', 'hair', 'ทรง #224 · ม่านหน้า + ยาวพิเศษ + มวยบน + กิ๊บดาว', 'Hair #224 · curtain/xlong/bun/clip', 120000, 'epic', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 524, null),
  ('hair_m_none_mid_quiff_pony', 'hair', 'ทรง #225 · เปิดหน้าผาก + ประบ่า + ควิฟ + หางม้า', 'Hair #225 · none/mid/quiff/pony', 38000, 'rare', false, null, '{"ic": "💇", "col": "#1e1b18"}'::jsonb, 525, null),
  ('hair_m_none_wave_volume_side', 'hair', 'ทรง #226 · เปิดหน้าผาก + ลอนยาว + พองฟู + หางม้าข้าง', 'Hair #226 · none/wave/volume/side', 48000, 'rare', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 526, null),
  ('hair_m_split_wave_flat_ahoge', 'hair', 'ทรง #227 · แสกกลาง + ลอนยาว + เรียบ + เส้นผมชี้', 'Hair #227 · split/wave/flat/ahoge', 41000, 'rare', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 527, null),
  ('hair_m_split_wave_bun_ribbon', 'hair', 'ทรง #228 · แสกกลาง + ลอนยาว + มวยบน + โบว์แดง', 'Hair #228 · split/wave/bun/ribbon', 54000, 'rare', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 528, null),
  ('hair_m_side_layer_volume_ribbon', 'hair', 'ทรง #229 · ปัดข้าง + ซอยเลเยอร์ + พองฟู + โบว์แดง', 'Hair #229 · side/layer/volume/ribbon', 37000, 'rare', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 529, null),
  ('hair_m_side_short_knot_flower', 'hair', 'ทรง #230 · ปัดข้าง + สั้น + จุกซามูไร + ดอกไม้', 'Hair #230 · side/short/knot/flower', 24000, 'rare', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 530, null),
  ('hair_m_side_bob_quiff_ahoge', 'hair', 'ทรง #231 · ปัดข้าง + บ๊อบ + ควิฟ + เส้นผมชี้', 'Hair #231 · side/bob/quiff/ahoge', 43000, 'rare', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 531, null),
  ('hair_m_side_mid_mohawk_none', 'hair', 'ทรง #232 · ปัดข้าง + ประบ่า + โมฮอว์ก', 'Hair #232 · side/mid/mohawk', 11000, 'common', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 532, null),
  ('hair_m_split_long_spikes_braid', 'hair', 'ทรง #233 · แสกกลาง + ยาว + ตั้งชี้ + เปียยาว', 'Hair #233 · split/long/spikes/braid', 5000, 'common', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 533, null),
  ('hair_m_curtain_layer_quiff_braid', 'hair', 'ทรง #234 · ม่านหน้า + ซอยเลเยอร์ + ควิฟ + เปียยาว', 'Hair #234 · curtain/layer/quiff/braid', 480000, 'legendary', true, 50, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 534, null),
  ('hair_m_bangs_short_spikes_ahoge', 'hair', 'ทรง #235 · หน้าม้ายาว + สั้น + ตั้งชี้ + เส้นผมชี้', 'Hair #235 · bangs/short/spikes/ahoge', 15000, 'common', false, null, '{"ic": "💇", "col": "#f472b6"}'::jsonb, 535, null),
  ('hair_m_spiky_layer_quiff_clip', 'hair', 'ทรง #236 · หน้าม้าชี้ + ซอยเลเยอร์ + ควิฟ + กิ๊บดาว', 'Hair #236 · spiky/layer/quiff/clip', 440000, 'legendary', true, 50, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 536, null),
  ('hair_m_bangs_bob_mohawk_flower', 'hair', 'ทรง #237 · หน้าม้ายาว + บ๊อบ + โมฮอว์ก + ดอกไม้', 'Hair #237 · bangs/bob/mohawk/flower', 36000, 'rare', false, null, '{"ic": "💇", "col": "#fde68a"}'::jsonb, 537, null),
  ('hair_m_split_bob_spikes_twin', 'hair', 'ทรง #238 · แสกกลาง + บ๊อบ + ตั้งชี้ + แกละคู่', 'Hair #238 · split/bob/spikes/twin', 8000, 'common', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 538, null),
  ('hair_m_bangs_bob_flat_flower', 'hair', 'ทรง #239 · หน้าม้ายาว + บ๊อบ + เรียบ + ดอกไม้', 'Hair #239 · bangs/bob/flat/flower', 5000, 'common', false, null, '{"ic": "💇", "col": "#0f766e"}'::jsonb, 539, null),
  ('hair_m_spiky_layer_spikes_twin', 'hair', 'ทรง #240 · หน้าม้าชี้ + ซอยเลเยอร์ + ตั้งชี้ + แกละคู่', 'Hair #240 · spiky/layer/spikes/twin', 150000, 'epic', false, null, '{"ic": "💇", "col": "#b45309"}'::jsonb, 540, null),
  ('top_x_tee_plain', 'top', 'เสื้อยืดสีพื้น', 'Tee · plain', 5000, 'common', false, null, '{"ic": "👕", "col": "#3b82f6", "g": "neutral"}'::jsonb, 701, null),
  ('top_x_tee_stripe', 'top', 'เสื้อยืดลายทาง', 'Tee · stripe', 14000, 'common', false, null, '{"ic": "👕", "col": "#ec4899", "g": "neutral"}'::jsonb, 702, null),
  ('top_x_tee_dots', 'top', 'เสื้อยืดลายจุด', 'Tee · dots', 7000, 'common', false, null, '{"ic": "👕", "col": "#f59e0b", "g": "neutral"}'::jsonb, 703, null),
  ('top_x_tee_plaid', 'top', 'เสื้อยืดลายสก็อต', 'Tee · plaid', 48000, 'rare', false, null, '{"ic": "👕", "col": "#8b5cf6", "g": "neutral"}'::jsonb, 704, null),
  ('top_x_tee_grad', 'top', 'เสื้อยืดไล่เฉด', 'Tee · grad', 59000, 'rare', false, null, '{"ic": "👕", "col": "#ef4444", "g": "neutral"}'::jsonb, 705, null),
  ('top_x_tee_star', 'top', 'เสื้อยืดลายดาว', 'Tee · star', 52000, 'rare', false, null, '{"ic": "👕", "col": "#22c55e", "g": "neutral"}'::jsonb, 706, null),
  ('top_x_tee_heart', 'top', 'เสื้อยืดลายหัวใจ', 'Tee · heart', 34000, 'rare', false, null, '{"ic": "👕", "col": "#1e293b", "g": "neutral"}'::jsonb, 707, null),
  ('top_x_tee_logo', 'top', 'เสื้อยืดโลโก้ SB', 'Tee · logo', 191000, 'epic', false, null, '{"ic": "👕", "col": "#f9a8d4", "g": "neutral"}'::jsonb, 708, null),
  ('top_x_tank_plain', 'top', 'เสื้อกล้ามสีพื้น', 'Tank · plain', 12000, 'common', false, null, '{"ic": "👕", "col": "#fde047", "g": "neutral"}'::jsonb, 709, null),
  ('top_x_tank_stripe', 'top', 'เสื้อกล้ามลายทาง', 'Tank · stripe', 10000, 'common', false, null, '{"ic": "👕", "col": "#0f766e", "g": "neutral"}'::jsonb, 710, null),
  ('top_x_tank_dots', 'top', 'เสื้อกล้ามลายจุด', 'Tank · dots', 10000, 'common', false, null, '{"ic": "👕", "col": "#f97316", "g": "neutral"}'::jsonb, 711, null),
  ('top_x_tank_plaid', 'top', 'เสื้อกล้ามลายสก็อต', 'Tank · plaid', 49000, 'rare', false, null, '{"ic": "👕", "col": "#14b8a6", "g": "neutral"}'::jsonb, 712, null),
  ('top_x_tank_grad', 'top', 'เสื้อกล้ามไล่เฉด', 'Tank · grad', 33000, 'rare', false, null, '{"ic": "👕", "col": "#3b82f6", "g": "neutral"}'::jsonb, 713, null),
  ('top_x_tank_star', 'top', 'เสื้อกล้ามลายดาว', 'Tank · star', 52000, 'rare', false, null, '{"ic": "👕", "col": "#ec4899", "g": "neutral"}'::jsonb, 714, null),
  ('top_x_tank_heart', 'top', 'เสื้อกล้ามลายหัวใจ', 'Tank · heart', 50000, 'rare', false, null, '{"ic": "👕", "col": "#f59e0b", "g": "neutral"}'::jsonb, 715, null),
  ('top_x_tank_logo', 'top', 'เสื้อกล้ามโลโก้ SB', 'Tank · logo', 127000, 'epic', false, null, '{"ic": "👕", "col": "#8b5cf6", "g": "neutral"}'::jsonb, 716, null),
  ('top_x_crop_plain', 'top', 'ครอปท็อปสีพื้น', 'Crop · plain', 24000, 'rare', false, null, '{"ic": "👕", "col": "#ef4444", "g": "female"}'::jsonb, 717, null),
  ('top_x_crop_stripe', 'top', 'ครอปท็อปลายทาง', 'Crop · stripe', 20000, 'rare', false, null, '{"ic": "👕", "col": "#22c55e", "g": "female"}'::jsonb, 718, null),
  ('top_x_crop_dots', 'top', 'ครอปท็อปลายจุด', 'Crop · dots', 40000, 'rare', false, null, '{"ic": "👕", "col": "#1e293b", "g": "female"}'::jsonb, 719, null),
  ('top_x_crop_plaid', 'top', 'ครอปท็อปลายสก็อต', 'Crop · plaid', 168000, 'epic', false, null, '{"ic": "👕", "col": "#f9a8d4", "g": "female"}'::jsonb, 720, null),
  ('top_x_crop_grad', 'top', 'ครอปท็อปไล่เฉด', 'Crop · grad', 139000, 'epic', false, null, '{"ic": "👕", "col": "#fde047", "g": "female"}'::jsonb, 721, null),
  ('top_x_crop_star', 'top', 'ครอปท็อปลายดาว', 'Crop · star', 196000, 'epic', false, null, '{"ic": "👕", "col": "#0f766e", "g": "female"}'::jsonb, 722, null),
  ('top_x_crop_heart', 'top', 'ครอปท็อปลายหัวใจ', 'Crop · heart', 83000, 'epic', false, null, '{"ic": "👕", "col": "#f97316", "g": "female"}'::jsonb, 723, null),
  ('top_x_crop_logo', 'top', 'ครอปท็อปโลโก้ SB', 'Crop · logo', 450000, 'legendary', false, null, '{"ic": "👕", "col": "#14b8a6", "g": "female"}'::jsonb, 724, null),
  ('top_x_shirt_plain', 'top', 'เชิ้ตคอปกสีพื้น', 'Shirt · plain', 7000, 'common', false, null, '{"ic": "👕", "col": "#3b82f6", "g": "neutral"}'::jsonb, 725, null),
  ('top_x_shirt_stripe', 'top', 'เชิ้ตคอปกลายทาง', 'Shirt · stripe', 15000, 'common', false, null, '{"ic": "👕", "col": "#ec4899", "g": "neutral"}'::jsonb, 726, null),
  ('top_x_shirt_dots', 'top', 'เชิ้ตคอปกลายจุด', 'Shirt · dots', 5000, 'common', false, null, '{"ic": "👕", "col": "#f59e0b", "g": "neutral"}'::jsonb, 727, null),
  ('top_x_shirt_plaid', 'top', 'เชิ้ตคอปกลายสก็อต', 'Shirt · plaid', 33000, 'rare', false, null, '{"ic": "👕", "col": "#8b5cf6", "g": "neutral"}'::jsonb, 728, null),
  ('top_x_shirt_grad', 'top', 'เชิ้ตคอปกไล่เฉด', 'Shirt · grad', 49000, 'rare', false, null, '{"ic": "👕", "col": "#ef4444", "g": "neutral"}'::jsonb, 729, null),
  ('top_x_shirt_star', 'top', 'เชิ้ตคอปกลายดาว', 'Shirt · star', 46000, 'rare', false, null, '{"ic": "👕", "col": "#22c55e", "g": "neutral"}'::jsonb, 730, null),
  ('top_x_shirt_heart', 'top', 'เชิ้ตคอปกลายหัวใจ', 'Shirt · heart', 20000, 'rare', false, null, '{"ic": "👕", "col": "#1e293b", "g": "neutral"}'::jsonb, 731, null),
  ('top_x_shirt_logo', 'top', 'เชิ้ตคอปกโลโก้ SB', 'Shirt · logo', 163000, 'epic', false, null, '{"ic": "👕", "col": "#f9a8d4", "g": "neutral"}'::jsonb, 732, null),
  ('top_x_hoodie_plain', 'top', 'ฮู้ดดี้สีพื้น', 'Hoodie · plain', 53000, 'rare', false, null, '{"ic": "👕", "col": "#fde047", "g": "neutral"}'::jsonb, 733, null),
  ('top_x_hoodie_stripe', 'top', 'ฮู้ดดี้ลายทาง', 'Hoodie · stripe', 51000, 'rare', false, null, '{"ic": "👕", "col": "#0f766e", "g": "neutral"}'::jsonb, 734, null),
  ('top_x_hoodie_dots', 'top', 'ฮู้ดดี้ลายจุด', 'Hoodie · dots', 52000, 'rare', false, null, '{"ic": "👕", "col": "#f97316", "g": "neutral"}'::jsonb, 735, null),
  ('top_x_hoodie_plaid', 'top', 'ฮู้ดดี้ลายสก็อต', 'Hoodie · plaid', 125000, 'epic', false, null, '{"ic": "👕", "col": "#14b8a6", "g": "neutral"}'::jsonb, 736, null),
  ('top_x_hoodie_grad', 'top', 'ฮู้ดดี้ไล่เฉด', 'Hoodie · grad', 162000, 'epic', false, null, '{"ic": "👕", "col": "#3b82f6", "g": "neutral"}'::jsonb, 737, null),
  ('top_x_hoodie_star', 'top', 'ฮู้ดดี้ลายดาว', 'Hoodie · star', 153000, 'epic', false, null, '{"ic": "👕", "col": "#ec4899", "g": "neutral"}'::jsonb, 738, null),
  ('top_x_hoodie_heart', 'top', 'ฮู้ดดี้ลายหัวใจ', 'Hoodie · heart', 113000, 'epic', false, null, '{"ic": "👕", "col": "#f59e0b", "g": "neutral"}'::jsonb, 739, null),
  ('top_x_hoodie_logo', 'top', 'ฮู้ดดี้โลโก้ SB', 'Hoodie · logo', 290000, 'legendary', false, null, '{"ic": "👕", "col": "#8b5cf6", "g": "neutral"}'::jsonb, 740, null),
  ('top_x_jacket_plain', 'top', 'แจ็กเก็ตสีพื้น', 'Jacket · plain', 29000, 'rare', false, null, '{"ic": "👕", "col": "#ef4444", "g": "neutral"}'::jsonb, 741, null),
  ('top_x_jacket_stripe', 'top', 'แจ็กเก็ตลายทาง', 'Jacket · stripe', 31000, 'rare', false, null, '{"ic": "👕", "col": "#22c55e", "g": "neutral"}'::jsonb, 742, null),
  ('top_x_jacket_dots', 'top', 'แจ็กเก็ตลายจุด', 'Jacket · dots', 55000, 'rare', false, null, '{"ic": "👕", "col": "#1e293b", "g": "neutral"}'::jsonb, 743, null),
  ('top_x_jacket_plaid', 'top', 'แจ็กเก็ตลายสก็อต', 'Jacket · plaid', 106000, 'epic', false, null, '{"ic": "👕", "col": "#f9a8d4", "g": "neutral"}'::jsonb, 744, null),
  ('top_x_jacket_grad', 'top', 'แจ็กเก็ตไล่เฉด', 'Jacket · grad', 189000, 'epic', false, null, '{"ic": "👕", "col": "#fde047", "g": "neutral"}'::jsonb, 745, null),
  ('top_x_jacket_star', 'top', 'แจ็กเก็ตลายดาว', 'Jacket · star', 117000, 'epic', false, null, '{"ic": "👕", "col": "#0f766e", "g": "neutral"}'::jsonb, 746, null),
  ('top_x_jacket_heart', 'top', 'แจ็กเก็ตลายหัวใจ', 'Jacket · heart', 96000, 'epic', false, null, '{"ic": "👕", "col": "#f97316", "g": "neutral"}'::jsonb, 747, null),
  ('top_x_jacket_logo', 'top', 'แจ็กเก็ตโลโก้ SB', 'Jacket · logo', 420000, 'legendary', false, null, '{"ic": "👕", "col": "#14b8a6", "g": "neutral"}'::jsonb, 748, null),
  ('top_x_blazer_plain', 'top', 'เบลเซอร์สีพื้น', 'Blazer · plain', 83000, 'epic', false, null, '{"ic": "👕", "col": "#3b82f6", "g": "neutral"}'::jsonb, 749, null),
  ('top_x_blazer_stripe', 'top', 'เบลเซอร์ลายทาง', 'Blazer · stripe', 164000, 'epic', false, null, '{"ic": "👕", "col": "#ec4899", "g": "neutral"}'::jsonb, 750, null),
  ('top_x_blazer_dots', 'top', 'เบลเซอร์ลายจุด', 'Blazer · dots', 150000, 'epic', false, null, '{"ic": "👕", "col": "#f59e0b", "g": "neutral"}'::jsonb, 751, null),
  ('top_x_blazer_plaid', 'top', 'เบลเซอร์ลายสก็อต', 'Blazer · plaid', 500000, 'legendary', false, null, '{"ic": "👕", "col": "#8b5cf6", "g": "neutral"}'::jsonb, 752, null),
  ('top_x_blazer_grad', 'top', 'เบลเซอร์ไล่เฉด', 'Blazer · grad', 280000, 'legendary', false, null, '{"ic": "👕", "col": "#ef4444", "g": "neutral"}'::jsonb, 753, null),
  ('top_x_blazer_star', 'top', 'เบลเซอร์ลายดาว', 'Blazer · star', 300000, 'legendary', false, null, '{"ic": "👕", "col": "#22c55e", "g": "neutral"}'::jsonb, 754, null),
  ('top_x_blazer_heart', 'top', 'เบลเซอร์ลายหัวใจ', 'Blazer · heart', 380000, 'legendary', false, null, '{"ic": "👕", "col": "#1e293b", "g": "neutral"}'::jsonb, 755, null),
  ('top_x_blazer_logo', 'top', 'เบลเซอร์โลโก้ SB', 'Blazer · logo', 340000, 'legendary', false, null, '{"ic": "👕", "col": "#f9a8d4", "g": "neutral"}'::jsonb, 756, null),
  ('top_x_sweater_plain', 'top', 'สเวตเตอร์สีพื้น', 'Sweater · plain', 8000, 'common', false, null, '{"ic": "👕", "col": "#fde047", "g": "neutral"}'::jsonb, 757, null),
  ('top_x_sweater_stripe', 'top', 'สเวตเตอร์ลายทาง', 'Sweater · stripe', 12000, 'common', false, null, '{"ic": "👕", "col": "#0f766e", "g": "neutral"}'::jsonb, 758, null),
  ('top_x_sweater_dots', 'top', 'สเวตเตอร์ลายจุด', 'Sweater · dots', 14000, 'common', false, null, '{"ic": "👕", "col": "#f97316", "g": "neutral"}'::jsonb, 759, null),
  ('top_x_sweater_plaid', 'top', 'สเวตเตอร์ลายสก็อต', 'Sweater · plaid', 40000, 'rare', false, null, '{"ic": "👕", "col": "#14b8a6", "g": "neutral"}'::jsonb, 760, null),
  ('top_x_sweater_grad', 'top', 'สเวตเตอร์ไล่เฉด', 'Sweater · grad', 30000, 'rare', false, null, '{"ic": "👕", "col": "#3b82f6", "g": "neutral"}'::jsonb, 761, null),
  ('top_x_sweater_star', 'top', 'สเวตเตอร์ลายดาว', 'Sweater · star', 26000, 'rare', false, null, '{"ic": "👕", "col": "#ec4899", "g": "neutral"}'::jsonb, 762, null),
  ('top_x_sweater_heart', 'top', 'สเวตเตอร์ลายหัวใจ', 'Sweater · heart', 25000, 'rare', false, null, '{"ic": "👕", "col": "#f59e0b", "g": "neutral"}'::jsonb, 763, null),
  ('top_x_sweater_logo', 'top', 'สเวตเตอร์โลโก้ SB', 'Sweater · logo', 136000, 'epic', false, null, '{"ic": "👕", "col": "#8b5cf6", "g": "neutral"}'::jsonb, 764, null),
  ('top_x_dress_plain', 'top', 'เดรสบานสีพื้น', 'Dress · plain', 44000, 'rare', false, null, '{"ic": "👗", "col": "#ef4444", "g": "female"}'::jsonb, 765, null),
  ('top_x_dress_stripe', 'top', 'เดรสบานลายทาง', 'Dress · stripe', 48000, 'rare', false, null, '{"ic": "👗", "col": "#22c55e", "g": "female"}'::jsonb, 766, null),
  ('top_x_dress_plaid', 'top', 'เดรสบานลายสก็อต', 'Dress · plaid', 152000, 'epic', false, null, '{"ic": "👗", "col": "#1e293b", "g": "female"}'::jsonb, 767, null),
  ('top_x_dress_grad', 'top', 'เดรสบานไล่เฉด', 'Dress · grad', 86000, 'epic', false, null, '{"ic": "👗", "col": "#f9a8d4", "g": "female"}'::jsonb, 768, null),
  ('top_x_dress_star', 'top', 'เดรสบานลายดาว', 'Dress · star', 182000, 'epic', false, null, '{"ic": "👗", "col": "#fde047", "g": "female"}'::jsonb, 769, null),
  ('top_x_dress_heart', 'top', 'เดรสบานลายหัวใจ', 'Dress · heart', 163000, 'epic', false, null, '{"ic": "👗", "col": "#0f766e", "g": "female"}'::jsonb, 770, null),
  ('top_x_mini_plain', 'top', 'มินิเดรสสีพื้น', 'Mini · plain', 26000, 'rare', false, null, '{"ic": "👗", "col": "#f97316", "g": "female"}'::jsonb, 771, null),
  ('top_x_mini_stripe', 'top', 'มินิเดรสลายทาง', 'Mini · stripe', 52000, 'rare', false, null, '{"ic": "👗", "col": "#14b8a6", "g": "female"}'::jsonb, 772, null),
  ('top_x_mini_plaid', 'top', 'มินิเดรสลายสก็อต', 'Mini · plaid', 173000, 'epic', false, null, '{"ic": "👗", "col": "#3b82f6", "g": "female"}'::jsonb, 773, null),
  ('top_x_mini_grad', 'top', 'มินิเดรสไล่เฉด', 'Mini · grad', 143000, 'epic', false, null, '{"ic": "👗", "col": "#ec4899", "g": "female"}'::jsonb, 774, null),
  ('top_x_mini_star', 'top', 'มินิเดรสลายดาว', 'Mini · star', 98000, 'epic', false, null, '{"ic": "👗", "col": "#f59e0b", "g": "female"}'::jsonb, 775, null),
  ('top_x_mini_heart', 'top', 'มินิเดรสลายหัวใจ', 'Mini · heart', 183000, 'epic', false, null, '{"ic": "👗", "col": "#8b5cf6", "g": "female"}'::jsonb, 776, null),
  ('top_x_gown_plain', 'top', 'ชุดราตรียาวสีพื้น', 'Gown · plain', 139000, 'epic', false, null, '{"ic": "👗", "col": "#ef4444", "g": "female"}'::jsonb, 777, null),
  ('top_x_gown_stripe', 'top', 'ชุดราตรียาวลายทาง', 'Gown · stripe', 155000, 'epic', false, null, '{"ic": "👗", "col": "#22c55e", "g": "female"}'::jsonb, 778, null),
  ('top_x_gown_plaid', 'top', 'ชุดราตรียาวลายสก็อต', 'Gown · plaid', 470000, 'legendary', true, 30, '{"ic": "👗", "col": "#1e293b", "g": "female"}'::jsonb, 779, null),
  ('top_x_gown_grad', 'top', 'ชุดราตรียาวไล่เฉด', 'Gown · grad', 260000, 'legendary', true, 30, '{"ic": "👗", "col": "#f9a8d4", "g": "female"}'::jsonb, 780, null),
  ('top_x_gown_star', 'top', 'ชุดราตรียาวลายดาว', 'Gown · star', 340000, 'legendary', true, 30, '{"ic": "👗", "col": "#fde047", "g": "female"}'::jsonb, 781, null),
  ('top_x_gown_heart', 'top', 'ชุดราตรียาวลายหัวใจ', 'Gown · heart', 480000, 'legendary', true, 30, '{"ic": "👗", "col": "#0f766e", "g": "female"}'::jsonb, 782, null),
  ('top_x_qipao_plain', 'top', 'กี่เพ้าสีพื้น', 'Qipao · plain', 163000, 'epic', false, null, '{"ic": "👗", "col": "#f97316", "g": "female"}'::jsonb, 783, null),
  ('top_x_qipao_stripe', 'top', 'กี่เพ้าลายทาง', 'Qipao · stripe', 93000, 'epic', false, null, '{"ic": "👗", "col": "#14b8a6", "g": "female"}'::jsonb, 784, null),
  ('top_x_qipao_plaid', 'top', 'กี่เพ้าลายสก็อต', 'Qipao · plaid', 390000, 'legendary', true, 30, '{"ic": "👗", "col": "#3b82f6", "g": "female"}'::jsonb, 785, null),
  ('top_x_qipao_grad', 'top', 'กี่เพ้าไล่เฉด', 'Qipao · grad', 380000, 'legendary', true, 30, '{"ic": "👗", "col": "#ec4899", "g": "female"}'::jsonb, 786, null),
  ('top_x_qipao_star', 'top', 'กี่เพ้าลายดาว', 'Qipao · star', 500000, 'legendary', true, 30, '{"ic": "👗", "col": "#f59e0b", "g": "female"}'::jsonb, 787, null),
  ('top_x_qipao_heart', 'top', 'กี่เพ้าลายหัวใจ', 'Qipao · heart', 250000, 'legendary', true, 30, '{"ic": "👗", "col": "#8b5cf6", "g": "female"}'::jsonb, 788, null),
  ('bottom_x_jeans_plain', 'bottom', 'กางเกงยีนส์สีพื้น', 'Jeans · plain', 14000, 'common', false, null, '{"ic": "👖", "col": "#22c55e", "g": "neutral"}'::jsonb, 801, null),
  ('bottom_x_jeans_stripe', 'bottom', 'กางเกงยีนส์ลายทาง', 'Jeans · stripe', 8000, 'common', false, null, '{"ic": "👖", "col": "#1e293b", "g": "neutral"}'::jsonb, 802, null),
  ('bottom_x_jeans_plaid', 'bottom', 'กางเกงยีนส์ลายสก็อต', 'Jeans · plaid', 51000, 'rare', false, null, '{"ic": "👖", "col": "#f9a8d4", "g": "neutral"}'::jsonb, 803, null),
  ('bottom_x_jeans_dots', 'bottom', 'กางเกงยีนส์ลายจุด', 'Jeans · dots', 7000, 'common', false, null, '{"ic": "👖", "col": "#fde047", "g": "neutral"}'::jsonb, 804, null),
  ('bottom_x_jeans_grad', 'bottom', 'กางเกงยีนส์ไล่เฉด', 'Jeans · grad', 55000, 'rare', false, null, '{"ic": "👖", "col": "#0f766e", "g": "neutral"}'::jsonb, 805, null),
  ('bottom_x_shorts_plain', 'bottom', 'กางเกงขาสั้นสีพื้น', 'Shorts · plain', 8000, 'common', false, null, '{"ic": "👖", "col": "#f97316", "g": "neutral"}'::jsonb, 806, null),
  ('bottom_x_shorts_stripe', 'bottom', 'กางเกงขาสั้นลายทาง', 'Shorts · stripe', 12000, 'common', false, null, '{"ic": "👖", "col": "#14b8a6", "g": "neutral"}'::jsonb, 807, null),
  ('bottom_x_shorts_plaid', 'bottom', 'กางเกงขาสั้นลายสก็อต', 'Shorts · plaid', 26000, 'rare', false, null, '{"ic": "👖", "col": "#3b82f6", "g": "neutral"}'::jsonb, 808, null),
  ('bottom_x_shorts_dots', 'bottom', 'กางเกงขาสั้นลายจุด', 'Shorts · dots', 15000, 'common', false, null, '{"ic": "👖", "col": "#ec4899", "g": "neutral"}'::jsonb, 809, null),
  ('bottom_x_shorts_grad', 'bottom', 'กางเกงขาสั้นไล่เฉด', 'Shorts · grad', 29000, 'rare', false, null, '{"ic": "👖", "col": "#f59e0b", "g": "neutral"}'::jsonb, 810, null),
  ('bottom_x_skirt_plain', 'bottom', 'กระโปรงสั้นสีพื้น', 'Skirt · plain', 13000, 'common', false, null, '{"ic": "👖", "col": "#8b5cf6", "g": "female"}'::jsonb, 811, null),
  ('bottom_x_skirt_stripe', 'bottom', 'กระโปรงสั้นลายทาง', 'Skirt · stripe', 15000, 'common', false, null, '{"ic": "👖", "col": "#ef4444", "g": "female"}'::jsonb, 812, null),
  ('bottom_x_skirt_plaid', 'bottom', 'กระโปรงสั้นลายสก็อต', 'Skirt · plaid', 37000, 'rare', false, null, '{"ic": "👖", "col": "#22c55e", "g": "female"}'::jsonb, 813, null),
  ('bottom_x_skirt_dots', 'bottom', 'กระโปรงสั้นลายจุด', 'Skirt · dots', 15000, 'common', false, null, '{"ic": "👖", "col": "#1e293b", "g": "female"}'::jsonb, 814, null),
  ('bottom_x_skirt_grad', 'bottom', 'กระโปรงสั้นไล่เฉด', 'Skirt · grad', 59000, 'rare', false, null, '{"ic": "👖", "col": "#f9a8d4", "g": "female"}'::jsonb, 815, null),
  ('bottom_x_long_plain', 'bottom', 'กระโปรงยาวสีพื้น', 'Long · plain', 37000, 'rare', false, null, '{"ic": "👖", "col": "#fde047", "g": "female"}'::jsonb, 816, null),
  ('bottom_x_long_stripe', 'bottom', 'กระโปรงยาวลายทาง', 'Long · stripe', 51000, 'rare', false, null, '{"ic": "👖", "col": "#0f766e", "g": "female"}'::jsonb, 817, null),
  ('bottom_x_long_plaid', 'bottom', 'กระโปรงยาวลายสก็อต', 'Long · plaid', 89000, 'epic', false, null, '{"ic": "👖", "col": "#f97316", "g": "female"}'::jsonb, 818, null),
  ('bottom_x_long_dots', 'bottom', 'กระโปรงยาวลายจุด', 'Long · dots', 43000, 'rare', false, null, '{"ic": "👖", "col": "#14b8a6", "g": "female"}'::jsonb, 819, null),
  ('bottom_x_long_grad', 'bottom', 'กระโปรงยาวไล่เฉด', 'Long · grad', 199000, 'epic', false, null, '{"ic": "👖", "col": "#3b82f6", "g": "female"}'::jsonb, 820, null),
  ('bottom_x_pleat_plain', 'bottom', 'กระโปรงจีบสีพื้น', 'Pleat · plain', 27000, 'rare', false, null, '{"ic": "👖", "col": "#ec4899", "g": "female"}'::jsonb, 821, null),
  ('bottom_x_pleat_stripe', 'bottom', 'กระโปรงจีบลายทาง', 'Pleat · stripe', 42000, 'rare', false, null, '{"ic": "👖", "col": "#f59e0b", "g": "female"}'::jsonb, 822, null),
  ('bottom_x_pleat_plaid', 'bottom', 'กระโปรงจีบลายสก็อต', 'Pleat · plaid', 148000, 'epic', false, null, '{"ic": "👖", "col": "#8b5cf6", "g": "female"}'::jsonb, 823, null),
  ('bottom_x_pleat_dots', 'bottom', 'กระโปรงจีบลายจุด', 'Pleat · dots', 24000, 'rare', false, null, '{"ic": "👖", "col": "#ef4444", "g": "female"}'::jsonb, 824, null),
  ('bottom_x_pleat_grad', 'bottom', 'กระโปรงจีบไล่เฉด', 'Pleat · grad', 89000, 'epic', false, null, '{"ic": "👖", "col": "#22c55e", "g": "female"}'::jsonb, 825, null),
  ('bottom_x_wide_plain', 'bottom', 'กางเกงขาบานสีพื้น', 'Wide · plain', 28000, 'rare', false, null, '{"ic": "👖", "col": "#1e293b", "g": "neutral"}'::jsonb, 826, null),
  ('bottom_x_wide_stripe', 'bottom', 'กางเกงขาบานลายทาง', 'Wide · stripe', 45000, 'rare', false, null, '{"ic": "👖", "col": "#f9a8d4", "g": "neutral"}'::jsonb, 827, null),
  ('bottom_x_wide_plaid', 'bottom', 'กางเกงขาบานลายสก็อต', 'Wide · plaid', 157000, 'epic', false, null, '{"ic": "👖", "col": "#fde047", "g": "neutral"}'::jsonb, 828, null),
  ('bottom_x_wide_dots', 'bottom', 'กางเกงขาบานลายจุด', 'Wide · dots', 34000, 'rare', false, null, '{"ic": "👖", "col": "#0f766e", "g": "neutral"}'::jsonb, 829, null),
  ('bottom_x_wide_grad', 'bottom', 'กางเกงขาบานไล่เฉด', 'Wide · grad', 133000, 'epic', false, null, '{"ic": "👖", "col": "#f97316", "g": "neutral"}'::jsonb, 830, null),
  ('shoes_x_platform_white', 'shoes', 'รองเท้าส้นตึก สีขาว', 'Platform · white', 54000, 'rare', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 901, null),
  ('shoes_x_platform_black', 'shoes', 'รองเท้าส้นตึก สีดำ', 'Platform · black', 34000, 'rare', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 902, null),
  ('shoes_x_platform_red', 'shoes', 'รองเท้าส้นตึก สีแดง', 'Platform · red', 33000, 'rare', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 903, null),
  ('shoes_x_platform_pink', 'shoes', 'รองเท้าส้นตึก สีชมพู', 'Platform · pink', 40000, 'rare', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 904, null),
  ('shoes_x_platform_gold', 'shoes', 'รองเท้าส้นตึก สีทอง', 'Platform · gold', 97000, 'epic', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 905, null),
  ('shoes_x_rain_white', 'shoes', 'บู๊ตกันฝน สีขาว', 'Rain · white', 8000, 'common', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 906, null),
  ('shoes_x_rain_black', 'shoes', 'บู๊ตกันฝน สีดำ', 'Rain · black', 6000, 'common', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 907, null),
  ('shoes_x_rain_red', 'shoes', 'บู๊ตกันฝน สีแดง', 'Rain · red', 11000, 'common', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 908, null),
  ('shoes_x_rain_pink', 'shoes', 'บู๊ตกันฝน สีชมพู', 'Rain · pink', 11000, 'common', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 909, null),
  ('shoes_x_rain_gold', 'shoes', 'บู๊ตกันฝน สีทอง', 'Rain · gold', 165000, 'epic', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 910, null),
  ('shoes_x_ballet_white', 'shoes', 'รองเท้าบัลเลต์ สีขาว', 'Ballet · white', 6000, 'common', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 911, null),
  ('shoes_x_ballet_black', 'shoes', 'รองเท้าบัลเลต์ สีดำ', 'Ballet · black', 9000, 'common', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 912, null),
  ('shoes_x_ballet_red', 'shoes', 'รองเท้าบัลเลต์ สีแดง', 'Ballet · red', 5000, 'common', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 913, null),
  ('shoes_x_ballet_pink', 'shoes', 'รองเท้าบัลเลต์ สีชมพู', 'Ballet · pink', 15000, 'common', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 914, null),
  ('shoes_x_ballet_gold', 'shoes', 'รองเท้าบัลเลต์ สีทอง', 'Ballet · gold', 90000, 'epic', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 915, null),
  ('shoes_x_sport_white', 'shoes', 'รองเท้ากีฬา สีขาว', 'Sport · white', 6000, 'common', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 916, null),
  ('shoes_x_sport_black', 'shoes', 'รองเท้ากีฬา สีดำ', 'Sport · black', 8000, 'common', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 917, null),
  ('shoes_x_sport_red', 'shoes', 'รองเท้ากีฬา สีแดง', 'Sport · red', 6000, 'common', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 918, null),
  ('shoes_x_sport_pink', 'shoes', 'รองเท้ากีฬา สีชมพู', 'Sport · pink', 11000, 'common', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 919, null),
  ('shoes_x_sport_gold', 'shoes', 'รองเท้ากีฬา สีทอง', 'Sport · gold', 126000, 'epic', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 920, null),
  ('shoes_x_cowboy_white', 'shoes', 'บู๊ตคาวบอย สีขาว', 'Cowboy · white', 125000, 'epic', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 921, null),
  ('shoes_x_cowboy_black', 'shoes', 'บู๊ตคาวบอย สีดำ', 'Cowboy · black', 98000, 'epic', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 922, null),
  ('shoes_x_cowboy_red', 'shoes', 'บู๊ตคาวบอย สีแดง', 'Cowboy · red', 109000, 'epic', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 923, null),
  ('shoes_x_cowboy_pink', 'shoes', 'บู๊ตคาวบอย สีชมพู', 'Cowboy · pink', 157000, 'epic', false, null, '{"ic": "👟", "g": "neutral"}'::jsonb, 924, null),
  ('shoes_x_cowboy_gold', 'shoes', 'บู๊ตคาวบอย สีทอง', 'Cowboy · gold', 460000, 'legendary', true, 20, '{"ic": "👟", "g": "neutral"}'::jsonb, 925, null),
  ('hat_x_bucket_black', 'hat', 'หมวกบักเก็ต สีดำ', 'Bucket · black', 8000, 'common', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1001, null),
  ('hat_x_bucket_white', 'hat', 'หมวกบักเก็ต สีขาว', 'Bucket · white', 9000, 'common', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1002, null),
  ('hat_x_bucket_pink', 'hat', 'หมวกบักเก็ต สีชมพู', 'Bucket · pink', 7000, 'common', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1003, null),
  ('hat_x_bucket_gold', 'hat', 'หมวกบักเก็ต สีทอง', 'Bucket · gold', 13000, 'common', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1004, null),
  ('hat_x_bucket_purple', 'hat', 'หมวกบักเก็ต สีม่วง', 'Bucket · purple', 12000, 'common', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1005, null),
  ('hat_x_fedora_black', 'hat', 'หมวกเฟดอร่า สีดำ', 'Fedora · black', 40000, 'rare', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1006, null),
  ('hat_x_fedora_white', 'hat', 'หมวกเฟดอร่า สีขาว', 'Fedora · white', 41000, 'rare', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1007, null),
  ('hat_x_fedora_pink', 'hat', 'หมวกเฟดอร่า สีชมพู', 'Fedora · pink', 51000, 'rare', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1008, null),
  ('hat_x_fedora_gold', 'hat', 'หมวกเฟดอร่า สีทอง', 'Fedora · gold', 29000, 'rare', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1009, null),
  ('hat_x_fedora_purple', 'hat', 'หมวกเฟดอร่า สีม่วง', 'Fedora · purple', 53000, 'rare', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1010, null),
  ('hat_x_tophat_black', 'hat', 'หมวกทรงสูง สีดำ', 'Tophat · black', 83000, 'epic', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1011, null),
  ('hat_x_tophat_white', 'hat', 'หมวกทรงสูง สีขาว', 'Tophat · white', 190000, 'epic', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1012, null),
  ('hat_x_tophat_pink', 'hat', 'หมวกทรงสูง สีชมพู', 'Tophat · pink', 139000, 'epic', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1013, null),
  ('hat_x_tophat_gold', 'hat', 'หมวกทรงสูง สีทอง', 'Tophat · gold', 164000, 'epic', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1014, null),
  ('hat_x_tophat_purple', 'hat', 'หมวกทรงสูง สีม่วง', 'Tophat · purple', 198000, 'epic', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1015, null),
  ('hat_x_pom_black', 'hat', 'หมวกไหมพรมปอมปอม สีดำ', 'Pom · black', 11000, 'common', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1016, null),
  ('hat_x_pom_white', 'hat', 'หมวกไหมพรมปอมปอม สีขาว', 'Pom · white', 7000, 'common', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1017, null),
  ('hat_x_pom_pink', 'hat', 'หมวกไหมพรมปอมปอม สีชมพู', 'Pom · pink', 9000, 'common', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1018, null),
  ('hat_x_pom_gold', 'hat', 'หมวกไหมพรมปอมปอม สีทอง', 'Pom · gold', 6000, 'common', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1019, null),
  ('hat_x_pom_purple', 'hat', 'หมวกไหมพรมปอมปอม สีม่วง', 'Pom · purple', 10000, 'common', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1020, null),
  ('hat_x_headband_black', 'hat', 'ที่คาดผมโบว์ สีดำ', 'Headband · black', 14000, 'common', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1021, null),
  ('hat_x_headband_white', 'hat', 'ที่คาดผมโบว์ สีขาว', 'Headband · white', 10000, 'common', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1022, null),
  ('hat_x_headband_pink', 'hat', 'ที่คาดผมโบว์ สีชมพู', 'Headband · pink', 5000, 'common', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1023, null),
  ('hat_x_headband_gold', 'hat', 'ที่คาดผมโบว์ สีทอง', 'Headband · gold', 8000, 'common', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1024, null),
  ('hat_x_headband_purple', 'hat', 'ที่คาดผมโบว์ สีม่วง', 'Headband · purple', 14000, 'common', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1025, null),
  ('hat_x_tiara_black', 'hat', 'มงกุฎเจ้าหญิง สีดำ', 'Tiara · black', 400000, 'legendary', true, 20, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1026, null),
  ('hat_x_tiara_white', 'hat', 'มงกุฎเจ้าหญิง สีขาว', 'Tiara · white', 290000, 'legendary', true, 20, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1027, null),
  ('hat_x_tiara_pink', 'hat', 'มงกุฎเจ้าหญิง สีชมพู', 'Tiara · pink', 450000, 'legendary', true, 20, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1028, null),
  ('hat_x_tiara_gold', 'hat', 'มงกุฎเจ้าหญิง สีทอง', 'Tiara · gold', 490000, 'legendary', true, 20, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1029, null),
  ('hat_x_tiara_purple', 'hat', 'มงกุฎเจ้าหญิง สีม่วง', 'Tiara · purple', 380000, 'legendary', true, 20, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1030, null),
  ('hat_x_horns_black', 'hat', 'เขาปีศาจ สีดำ', 'Horns · black', 162000, 'epic', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1031, null),
  ('hat_x_horns_white', 'hat', 'เขาปีศาจ สีขาว', 'Horns · white', 114000, 'epic', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1032, null),
  ('hat_x_horns_pink', 'hat', 'เขาปีศาจ สีชมพู', 'Horns · pink', 100000, 'epic', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1033, null),
  ('hat_x_horns_gold', 'hat', 'เขาปีศาจ สีทอง', 'Horns · gold', 143000, 'epic', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1034, null),
  ('hat_x_horns_purple', 'hat', 'เขาปีศาจ สีม่วง', 'Horns · purple', 158000, 'epic', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1035, null),
  ('hat_x_antlers_black', 'hat', 'เขากวางเรนเดียร์ สีดำ', 'Antlers · black', 32000, 'rare', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1036, null),
  ('hat_x_antlers_white', 'hat', 'เขากวางเรนเดียร์ สีขาว', 'Antlers · white', 42000, 'rare', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1037, null),
  ('hat_x_antlers_pink', 'hat', 'เขากวางเรนเดียร์ สีชมพู', 'Antlers · pink', 59000, 'rare', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1038, null),
  ('hat_x_antlers_gold', 'hat', 'เขากวางเรนเดียร์ สีทอง', 'Antlers · gold', 46000, 'rare', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1039, null),
  ('hat_x_antlers_purple', 'hat', 'เขากวางเรนเดียร์ สีม่วง', 'Antlers · purple', 22000, 'rare', false, null, '{"ic": "🎩", "g": "neutral"}'::jsonb, 1040, null),
  ('glasses_x_aviator_black', 'glasses', 'แว่นนักบิน สีดำ', 'Aviator · black', 42000, 'rare', false, null, '{"ic": "👓", "g": "neutral"}'::jsonb, 1101, null),
  ('glasses_x_aviator_gold', 'glasses', 'แว่นนักบิน สีทอง', 'Aviator · gold', 27000, 'rare', false, null, '{"ic": "👓", "g": "neutral"}'::jsonb, 1102, null),
  ('glasses_x_aviator_pink', 'glasses', 'แว่นนักบิน สีชมพู', 'Aviator · pink', 22000, 'rare', false, null, '{"ic": "👓", "g": "neutral"}'::jsonb, 1103, null),
  ('glasses_x_cateye_black', 'glasses', 'แว่นตาแมว สีดำ', 'Cateye · black', 30000, 'rare', false, null, '{"ic": "👓", "g": "neutral"}'::jsonb, 1104, null),
  ('glasses_x_cateye_gold', 'glasses', 'แว่นตาแมว สีทอง', 'Cateye · gold', 28000, 'rare', false, null, '{"ic": "👓", "g": "neutral"}'::jsonb, 1105, null),
  ('glasses_x_cateye_pink', 'glasses', 'แว่นตาแมว สีชมพู', 'Cateye · pink', 31000, 'rare', false, null, '{"ic": "👓", "g": "neutral"}'::jsonb, 1106, null),
  ('glasses_x_round2_black', 'glasses', 'แว่นกลมวินเทจ สีดำ', 'Round2 · black', 9000, 'common', false, null, '{"ic": "👓", "g": "neutral"}'::jsonb, 1107, null),
  ('glasses_x_round2_gold', 'glasses', 'แว่นกลมวินเทจ สีทอง', 'Round2 · gold', 15000, 'common', false, null, '{"ic": "👓", "g": "neutral"}'::jsonb, 1108, null),
  ('glasses_x_round2_pink', 'glasses', 'แว่นกลมวินเทจ สีชมพู', 'Round2 · pink', 7000, 'common', false, null, '{"ic": "👓", "g": "neutral"}'::jsonb, 1109, null),
  ('glasses_x_visor_black', 'glasses', 'แว่นไซเบอร์ สีดำ', 'Visor · black', 190000, 'epic', false, null, '{"ic": "👓", "g": "neutral"}'::jsonb, 1110, null),
  ('glasses_x_visor_gold', 'glasses', 'แว่นไซเบอร์ สีทอง', 'Visor · gold', 131000, 'epic', false, null, '{"ic": "👓", "g": "neutral"}'::jsonb, 1111, null),
  ('glasses_x_visor_pink', 'glasses', 'แว่นไซเบอร์ สีชมพู', 'Visor · pink', 186000, 'epic', false, null, '{"ic": "👓", "g": "neutral"}'::jsonb, 1112, null),
  ('glasses_x_goggles_black', 'glasses', 'แว่นนักประดิษฐ์ สีดำ', 'Goggles · black', 198000, 'epic', false, null, '{"ic": "👓", "g": "neutral"}'::jsonb, 1113, null),
  ('glasses_x_goggles_gold', 'glasses', 'แว่นนักประดิษฐ์ สีทอง', 'Goggles · gold', 164000, 'epic', false, null, '{"ic": "👓", "g": "neutral"}'::jsonb, 1114, null),
  ('glasses_x_goggles_pink', 'glasses', 'แว่นนักประดิษฐ์ สีชมพู', 'Goggles · pink', 97000, 'epic', false, null, '{"ic": "👓", "g": "neutral"}'::jsonb, 1115, null),
  ('acc_x_pearl_white', 'acc', 'สร้อยมุก สีขาว', 'Pearl · white', 127000, 'epic', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1201, null),
  ('acc_x_pearl_black', 'acc', 'สร้อยมุก สีดำ', 'Pearl · black', 109000, 'epic', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1202, null),
  ('acc_x_pearl_red', 'acc', 'สร้อยมุก สีแดง', 'Pearl · red', 105000, 'epic', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1203, null),
  ('acc_x_pearl_gold', 'acc', 'สร้อยมุก สีทอง', 'Pearl · gold', 440000, 'legendary', true, 20, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1204, null),
  ('acc_x_choker_white', 'acc', 'โชคเกอร์ สีขาว', 'Choker · white', 14000, 'common', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1205, null),
  ('acc_x_choker_black', 'acc', 'โชคเกอร์ สีดำ', 'Choker · black', 7000, 'common', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1206, null),
  ('acc_x_choker_red', 'acc', 'โชคเกอร์ สีแดง', 'Choker · red', 15000, 'common', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1207, null),
  ('acc_x_choker_gold', 'acc', 'โชคเกอร์ สีทอง', 'Choker · gold', 9000, 'common', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1208, null),
  ('acc_x_chain_white', 'acc', 'สร้อยโซ่ สีขาว', 'Chain · white', 50000, 'rare', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1209, null),
  ('acc_x_chain_black', 'acc', 'สร้อยโซ่ สีดำ', 'Chain · black', 27000, 'rare', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1210, null),
  ('acc_x_chain_red', 'acc', 'สร้อยโซ่ สีแดง', 'Chain · red', 59000, 'rare', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1211, null),
  ('acc_x_chain_gold', 'acc', 'สร้อยโซ่ สีทอง', 'Chain · gold', 50000, 'rare', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1212, null),
  ('acc_x_longscarf_white', 'acc', 'ผ้าพันคอยาว สีขาว', 'Longscarf · white', 12000, 'common', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1213, null),
  ('acc_x_longscarf_black', 'acc', 'ผ้าพันคอยาว สีดำ', 'Longscarf · black', 8000, 'common', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1214, null),
  ('acc_x_longscarf_red', 'acc', 'ผ้าพันคอยาว สีแดง', 'Longscarf · red', 8000, 'common', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1215, null),
  ('acc_x_longscarf_gold', 'acc', 'ผ้าพันคอยาว สีทอง', 'Longscarf · gold', 14000, 'common', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1216, null),
  ('acc_x_bigbow_white', 'acc', 'โบว์ใหญ่ สีขาว', 'Bigbow · white', 13000, 'common', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1217, null),
  ('acc_x_bigbow_black', 'acc', 'โบว์ใหญ่ สีดำ', 'Bigbow · black', 11000, 'common', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1218, null),
  ('acc_x_bigbow_red', 'acc', 'โบว์ใหญ่ สีแดง', 'Bigbow · red', 5000, 'common', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1219, null),
  ('acc_x_bigbow_gold', 'acc', 'โบว์ใหญ่ สีทอง', 'Bigbow · gold', 11000, 'common', false, null, '{"ic": "🎀", "g": "neutral"}'::jsonb, 1220, null),
  ('back_x_devil_purple', 'back', 'ปีกปีศาจ สีม่วง', 'Devil · purple', 300000, 'legendary', true, 20, '{"ic": "🦋", "g": "neutral"}'::jsonb, 1301, null),
  ('back_x_devil_black', 'back', 'ปีกปีศาจ สีดำ', 'Devil · black', 480000, 'legendary', true, 20, '{"ic": "🦋", "g": "neutral"}'::jsonb, 1302, null),
  ('back_x_devil_pink', 'back', 'ปีกปีศาจ สีชมพู', 'Devil · pink', 400000, 'legendary', true, 20, '{"ic": "🦋", "g": "neutral"}'::jsonb, 1303, null),
  ('back_x_butterfly_purple', 'back', 'ปีกผีเสื้อ สีม่วง', 'Butterfly · purple', 440000, 'legendary', true, 20, '{"ic": "🦋", "g": "neutral"}'::jsonb, 1304, null),
  ('back_x_butterfly_black', 'back', 'ปีกผีเสื้อ สีดำ', 'Butterfly · black', 400000, 'legendary', true, 20, '{"ic": "🦋", "g": "neutral"}'::jsonb, 1305, null),
  ('back_x_butterfly_pink', 'back', 'ปีกผีเสื้อ สีชมพู', 'Butterfly · pink', 250000, 'legendary', true, 20, '{"ic": "🦋", "g": "neutral"}'::jsonb, 1306, null),
  ('back_x_katana_purple', 'back', 'ดาบซามูไร สีม่วง', 'Katana · purple', 87000, 'epic', false, null, '{"ic": "🦋", "g": "neutral"}'::jsonb, 1307, null),
  ('back_x_katana_black', 'back', 'ดาบซามูไร สีดำ', 'Katana · black', 138000, 'epic', false, null, '{"ic": "🦋", "g": "neutral"}'::jsonb, 1308, null),
  ('back_x_katana_pink', 'back', 'ดาบซามูไร สีชมพู', 'Katana · pink', 160000, 'epic', false, null, '{"ic": "🦋", "g": "neutral"}'::jsonb, 1309, null),
  ('back_x_teddy_purple', 'back', 'กระเป๋าหมีเท็ดดี้ สีม่วง', 'Teddy · purple', 24000, 'rare', false, null, '{"ic": "🦋", "g": "neutral"}'::jsonb, 1310, null),
  ('back_x_teddy_black', 'back', 'กระเป๋าหมีเท็ดดี้ สีดำ', 'Teddy · black', 20000, 'rare', false, null, '{"ic": "🦋", "g": "neutral"}'::jsonb, 1311, null),
  ('back_x_teddy_pink', 'back', 'กระเป๋าหมีเท็ดดี้ สีชมพู', 'Teddy · pink', 37000, 'rare', false, null, '{"ic": "🦋", "g": "neutral"}'::jsonb, 1312, null),
  ('back_x_jetpack_purple', 'back', 'เจ็ตแพ็ก สีม่วง', 'Jetpack · purple', 380000, 'legendary', true, 20, '{"ic": "🦋", "g": "neutral"}'::jsonb, 1313, null),
  ('back_x_jetpack_black', 'back', 'เจ็ตแพ็ก สีดำ', 'Jetpack · black', 490000, 'legendary', true, 20, '{"ic": "🦋", "g": "neutral"}'::jsonb, 1314, null),
  ('back_x_jetpack_pink', 'back', 'เจ็ตแพ็ก สีชมพู', 'Jetpack · pink', 440000, 'legendary', true, 20, '{"ic": "🦋", "g": "neutral"}'::jsonb, 1315, null),
  ('makeup_star_pink', 'makeup', 'สติกเกอร์ดาว สีชมพู', 'Star · pink', 11000, 'common', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1401, null),
  ('makeup_star_gold', 'makeup', 'สติกเกอร์ดาว สีทอง', 'Star · gold', 10000, 'common', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1402, null),
  ('makeup_star_sky', 'makeup', 'สติกเกอร์ดาว สีฟ้า', 'Star · sky', 14000, 'common', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1403, null),
  ('makeup_heart_pink', 'makeup', 'แก้มหัวใจ สีชมพู', 'Heart · pink', 8000, 'common', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1404, null),
  ('makeup_heart_gold', 'makeup', 'แก้มหัวใจ สีทอง', 'Heart · gold', 5000, 'common', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1405, null),
  ('makeup_heart_sky', 'makeup', 'แก้มหัวใจ สีฟ้า', 'Heart · sky', 14000, 'common', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1406, null),
  ('makeup_tears_pink', 'makeup', 'น้ำตากลิตเตอร์ สีชมพู', 'Tears · pink', 43000, 'rare', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1407, null),
  ('makeup_tears_gold', 'makeup', 'น้ำตากลิตเตอร์ สีทอง', 'Tears · gold', 31000, 'rare', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1408, null),
  ('makeup_tears_sky', 'makeup', 'น้ำตากลิตเตอร์ สีฟ้า', 'Tears · sky', 50000, 'rare', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1409, null),
  ('makeup_whisker_pink', 'makeup', 'หนวดแมว สีชมพู', 'Whisker · pink', 10000, 'common', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1410, null),
  ('makeup_whisker_gold', 'makeup', 'หนวดแมว สีทอง', 'Whisker · gold', 13000, 'common', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1411, null),
  ('makeup_whisker_sky', 'makeup', 'หนวดแมว สีฟ้า', 'Whisker · sky', 9000, 'common', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1412, null),
  ('makeup_glitter_pink', 'makeup', 'กากเพชรใต้ตา สีชมพู', 'Glitter · pink', 28000, 'rare', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1413, null),
  ('makeup_glitter_gold', 'makeup', 'กากเพชรใต้ตา สีทอง', 'Glitter · gold', 39000, 'rare', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1414, null),
  ('makeup_glitter_sky', 'makeup', 'กากเพชรใต้ตา สีฟ้า', 'Glitter · sky', 53000, 'rare', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1415, null),
  ('makeup_paint_pink', 'makeup', 'ลายนักรบ สีชมพู', 'Paint · pink', 179000, 'epic', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1416, null),
  ('makeup_paint_gold', 'makeup', 'ลายนักรบ สีทอง', 'Paint · gold', 86000, 'epic', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1417, null),
  ('makeup_paint_sky', 'makeup', 'ลายนักรบ สีฟ้า', 'Paint · sky', 100000, 'epic', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1418, null),
  ('makeup_bandaid_pink', 'makeup', 'พลาสเตอร์แก้ม สีชมพู', 'Bandaid · pink', 13000, 'common', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1419, null),
  ('makeup_bandaid_gold', 'makeup', 'พลาสเตอร์แก้ม สีทอง', 'Bandaid · gold', 12000, 'common', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1420, null),
  ('makeup_bandaid_sky', 'makeup', 'พลาสเตอร์แก้ม สีฟ้า', 'Bandaid · sky', 9000, 'common', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1421, null),
  ('makeup_flower_pink', 'makeup', 'ดอกไม้ใต้ตา สีชมพู', 'Flower · pink', 29000, 'rare', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1422, null),
  ('makeup_flower_gold', 'makeup', 'ดอกไม้ใต้ตา สีทอง', 'Flower · gold', 42000, 'rare', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1423, null),
  ('makeup_flower_sky', 'makeup', 'ดอกไม้ใต้ตา สีฟ้า', 'Flower · sky', 40000, 'rare', false, null, '{"ic": "💄", "g": "female"}'::jsonb, 1424, null),
  ('set_f_school', 'set', 'ชุดเซ็ตนักเรียนญี่ปุ่น', 'School Set', 48000, 'rare', false, null, '{"ic": "🎁", "zone": "fashion", "g": "female"}'::jsonb, 1997, array['top_x_shirt_plain','bottom_x_pleat_plaid','shoes_x_ballet_black','hat_x_headband_black']::text[]),
  ('set_f_princess', 'set', 'ชุดเซ็ตเจ้าหญิง ✨', 'Princess Set', 410000, 'legendary', true, 25, '{"ic": "🎁", "zone": "fashion", "g": "female"}'::jsonb, 1998, array['top_x_gown_grad','hat_x_tiara_gold','acc_x_pearl_white','shoes_x_platform_pink']::text[]),
  ('set_f_street', 'set', 'ชุดเซ็ตสตรีทแฟชั่น', 'Street Set', 58000, 'rare', false, null, '{"ic": "🎁", "zone": "fashion", "g": "female"}'::jsonb, 1999, array['top_x_hoodie_logo','bottom_x_wide_plain','shoes_x_sport_black','glasses_x_visor_black']::text[]),
  ('set_f_office', 'set', 'ชุดเซ็ตออฟฟิศมืออาชีพ', 'Office Set', 103000, 'epic', false, null, '{"ic": "🎁", "zone": "fashion", "g": "female"}'::jsonb, 2000, array['top_x_blazer_plain','bottom_x_long_plain','shoes_x_ballet_black','glasses_x_cateye_black']::text[]),
  ('set_f_devil', 'set', 'ชุดเซ็ตปีศาจน้อย 😈', 'Little Devil Set', 450000, 'legendary', true, 25, '{"ic": "🎁", "zone": "fashion", "g": "female"}'::jsonb, 2001, array['top_x_crop_star','bottom_x_skirt_plaid','hat_x_horns_black','back_x_devil_black']::text[]),
  ('set_f_fairy', 'set', 'ชุดเซ็ตนางฟ้าผีเสื้อ', 'Butterfly Fairy Set', 250000, 'legendary', true, 25, '{"ic": "🎁", "zone": "fashion", "g": "female"}'::jsonb, 2002, array['top_x_dress_grad','back_x_butterfly_pink','hat_x_headband_pink','makeup_glitter_pink']::text[]),
  ('set_f_cowboy', 'set', 'ชุดเซ็ตคาวบอย', 'Cowboy Set', 89000, 'epic', false, null, '{"ic": "🎁", "zone": "fashion", "g": "female"}'::jsonb, 2003, array['top_x_shirt_plaid','bottom_x_jeans_plain','shoes_x_cowboy_gold','hat_x_fedora_black']::text[]),
  ('set_f_xmas', 'set', 'ชุดเซ็ตคริสต์มาส 🎄', 'Christmas Set', 128000, 'epic', false, null, '{"ic": "🎁", "zone": "fashion", "g": "female"}'::jsonb, 2004, array['top_x_sweater_stripe','hat_x_antlers_white','acc_x_longscarf_red','shoes_x_rain_red']::text[]),
  ('set_f_samurai', 'set', 'ชุดเซ็ตซามูไร', 'Samurai Set', 320000, 'legendary', true, 25, '{"ic": "🎁", "zone": "fashion", "g": "female"}'::jsonb, 2005, array['top_x_jacket_plain','bottom_x_wide_grad','back_x_katana_black','makeup_paint_pink']::text[]),
  ('set_f_qipao', 'set', 'ชุดเซ็ตกี่เพ้าตรุษจีน', 'Lunar New Year Set', 84000, 'epic', false, null, '{"ic": "🎁", "zone": "fashion", "g": "female"}'::jsonb, 2006, array['top_x_qipao_plain','shoes_x_ballet_gold','acc_x_choker_gold','makeup_flower_gold']::text[]),
  ('set_f_cyber', 'set', 'ชุดเซ็ตไซเบอร์พังก์', 'Cyberpunk Set', 410000, 'legendary', true, 25, '{"ic": "🎁", "zone": "fashion", "g": "female"}'::jsonb, 2007, array['top_x_jacket_grad','bottom_x_jeans_grad','glasses_x_visor_pink','back_x_jetpack_purple']::text[]),
  ('set_f_cozy', 'set', 'ชุดเซ็ตอยู่บ้านสบาย ๆ', 'Cozy Home Set', 7000, 'common', false, null, '{"ic": "🎁", "zone": "fashion", "g": "female"}'::jsonb, 2008, array['top_x_sweater_plain','bottom_x_shorts_plain','shoes_x_rain_white','hat_x_pom_white']::text[])on conflict (code) do nothing;

-- ── ร้านค้า: รายการ (มีระดับ/Limited/คงเหลือ/สถานะเซ็ต) ──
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
      c.rarity, c.limited, c.stock, c.sold, c.sale_start, c.sale_end, c.set_items,
      case when c.stock is null then null else greatest(0, c.stock - c.sold) end as remaining,
      (c.sale_start is not null and c.sale_start > now()) as upcoming,
      (c.stock is not null and c.sold >= c.stock) as sold_out,
      case when c.category = 'set'
           then coalesce(c.set_items, '{}') <> '{}' and not exists (
                  select 1 from unnest(c.set_items) s(code)
                   where not exists (select 1 from sbc.room_inventory i2 where i2.emp_id = v_emp and i2.item_code = s.code))
           else (i.item_code is not null) end as owned,
      coalesce(i.qty, 0) as qty
    from sbc.room_catalog c
    left join sbc.room_inventory i on i.emp_id = v_emp and i.item_code = c.code
    where c.active = true
      and (c.sale_end is null or c.sale_end > now())
      and (v_cat is null or c.category = v_cat)
    order by c.sort_order asc, c.price asc, c.code asc
  ) t;

  return sbc.ok(jsonb_build_object('balance', v_bal, 'items', v_items, 'now', now()));
end $$;

-- ── ร้านค้า: ซื้อ (ตัดสต็อก Limited ที่เซิร์ฟเวอร์ · ชุดเซ็ตได้ทุกชิ้นที่ยังไม่มี) ──
create or replace function api.room_shop_buy(p_token text, p_code text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp   text;
  v_item  sbc.room_catalog%rowtype;
  v_w     sbc.bunny_wallets%rowtype;
  v_bal   int;
  v_multi boolean;
  v_new   text[] := '{}';
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  -- ล็อกแถวสินค้า กันขายเกินจำนวนเมื่อหลายคนกดพร้อมกัน
  select * into v_item from sbc.room_catalog where code = btrim(coalesce(p_code, '')) and active = true for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if (v_item.sale_start is not null and v_item.sale_start > now())
     or (v_item.sale_end is not null and v_item.sale_end <= now()) then
    return sbc.err('E_NOT_ON_SALE');
  end if;
  if v_item.stock is not null and v_item.sold >= v_item.stock then return sbc.err('E_SOLD_OUT'); end if;

  if v_item.category = 'set' then
    select coalesce(array_agg(s.code), '{}') into v_new
      from unnest(coalesce(v_item.set_items, '{}')) s(code)
      join sbc.room_catalog c2 on c2.code = s.code
     where not exists (select 1 from sbc.room_inventory i where i.emp_id = v_emp and i.item_code = s.code);
    if coalesce(array_length(v_new, 1), 0) = 0 then return sbc.err('E_ITEM_OWNED'); end if;
  else
    v_multi := v_item.category in ('furniture', 'rug', 'decor', 'light', 'plant', 'wall_decor') and not v_item.protected;
    if not v_multi and exists (select 1 from sbc.room_inventory where emp_id = v_emp and item_code = v_item.code) then
      return sbc.err('E_ITEM_OWNED');
    end if;
  end if;

  insert into sbc.bunny_wallets (emp_id) values (v_emp) on conflict (emp_id) do nothing;
  select * into v_w from sbc.bunny_wallets where emp_id = v_emp for update;
  if v_w.balance < v_item.price then return sbc.err('E_BUCKS_LOW'); end if;

  v_bal := v_w.balance - v_item.price;
  update sbc.bunny_wallets
     set balance = v_bal, total_spent = total_spent + v_item.price, updated_at = now()
   where emp_id = v_emp;

  if v_item.category = 'set' then
    insert into sbc.room_inventory (emp_id, item_code, qty)
    select v_emp, x, 1 from unnest(v_new) x
    on conflict (emp_id, item_code) do nothing;
  else
    insert into sbc.room_inventory (emp_id, item_code, qty)
    values (v_emp, v_item.code, 1)
    on conflict (emp_id, item_code) do update set qty = sbc.room_inventory.qty + 1;
  end if;

  update sbc.room_catalog set sold = sold + 1 where code = v_item.code;

  if v_item.price > 0 then
    insert into sbc.bunny_ledger (emp_id, amount, balance_after, kind, ref_id, note)
    values (v_emp, -v_item.price, v_bal, 'shop_buy', v_item.code, 'ซื้อ ' || v_item.name_th);
    perform sbc.log_event(v_emp, 'BUCKS_SPEND', 'room_catalog', v_item.code, null,
      jsonb_build_object('price', v_item.price, 'item', v_item.name_th, 'rarity', v_item.rarity));
  end if;

  return sbc.ok(jsonb_build_object('bought', true, 'code', v_item.code, 'balance', v_bal, 'granted', to_jsonb(v_new)));
end $$;

-- ── แอดมิน: รายการทั้งหมด ──
create or replace function api.adm_room_catalog_all(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; v_items jsonb;
begin
  v_adm := sbc.admin_emp(p_token, 'rewards.manage');
  if v_adm is null then return sbc.err('E_FORBIDDEN'); end if;
  select coalesce(jsonb_agg(row_to_json(c)::jsonb), '[]'::jsonb) into v_items
  from (
    select code, category, name_th, name_en, price, grid_w, grid_h, walkable, rotatable, wall_only, interact,
           is_starter, protected, sort_order, active, asset_meta,
           rarity, limited, stock, sold, sale_start, sale_end, set_items
      from sbc.room_catalog order by sort_order asc, code asc
  ) c;
  return sbc.ok(jsonb_build_object('items', v_items));
end $$;

-- ── แอดมิน: บันทึกสินค้า (ราคา · เปิด/ปิด · ระดับ · Limited · จำนวน · ช่วงเวลา · เซ็ต) ──
create or replace function api.adm_room_item_save(p_token text, p_item jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_adm  text;
  v_code text := lower(regexp_replace(btrim(coalesce(p_item->>'code', '')), '[^a-z0-9_]', '', 'g'));
  v_cat  text := lower(btrim(coalesce(p_item->>'category', 'furniture')));
  v_in   jsonb := case when jsonb_typeof(p_item->'asset_meta') = 'object' then p_item->'asset_meta' else '{}'::jsonb end;
  v_meta jsonb := '{}'::jsonb;
  v_old  sbc.room_catalog%rowtype;
  v_rar  text := case when p_item->>'rarity' in ('common', 'rare', 'epic', 'legendary') then p_item->>'rarity' end;
  v_set  text[];
  k      text;
begin
  v_adm := sbc.admin_emp(p_token, 'games.manage');
  if v_adm is null then return sbc.err('E_FORBIDDEN'); end if;
  if v_code = '' or length(v_code) > 48 then return sbc.err('E_INVALID'); end if;

  foreach k in array array['m3d', 'tint', 'sub', 'launch', 'kind', 'c1', 'c2', 'c3', 'style', 'frame', 'step', 'ic', 'g', 'col', 'desc', 'zone', 'anim', 'glow'] loop
    if v_in ? k then v_meta := v_meta || jsonb_build_object(k, v_in->k); end if;
  end loop;
  if v_meta ? 'm3d' and (jsonb_typeof(v_meta->'m3d') <> 'string' or (v_meta->>'m3d') !~ '^[a-z0-9_]{2,40}$') then return sbc.err('E_INVALID'); end if;
  if v_meta ? 'tint' and jsonb_typeof(v_meta->'tint') <> 'object' then return sbc.err('E_INVALID'); end if;
  if jsonb_typeof(p_item->'set_items') = 'array' then
    select array_agg(x) into v_set from (
      select lower(regexp_replace(e, '[^a-z0-9_]', '', 'g')) x from jsonb_array_elements_text(p_item->'set_items') e
    ) s where x <> '' and exists (select 1 from sbc.room_catalog c where c.code = s.x and c.category <> 'set');
  end if;

  select * into v_old from sbc.room_catalog where code = v_code;
  if found then
    update sbc.room_catalog set
      name_th    = coalesce(nullif(btrim(p_item->>'name_th'), ''), v_old.name_th),
      name_en    = coalesce(nullif(btrim(p_item->>'name_en'), ''), v_old.name_en),
      price      = greatest(0, coalesce((p_item->>'price')::int, v_old.price)),
      active     = coalesce((p_item->>'active')::boolean, v_old.active),
      sort_order = coalesce((p_item->>'sort_order')::int, v_old.sort_order),
      rarity     = coalesce(v_rar, v_old.rarity),
      limited    = coalesce((p_item->>'limited')::boolean, v_old.limited),
      stock      = case when p_item ? 'stock' then (case when nullif(p_item->>'stock', '') is null then null else greatest(0, (p_item->>'stock')::int) end) else v_old.stock end,
      sale_start = case when p_item ? 'sale_start' then nullif(p_item->>'sale_start', '')::timestamptz else v_old.sale_start end,
      sale_end   = case when p_item ? 'sale_end' then nullif(p_item->>'sale_end', '')::timestamptz else v_old.sale_end end,
      set_items  = case when v_old.category = 'set' and v_set is not null then v_set else v_old.set_items end,
      asset_meta = v_old.asset_meta || (v_meta - 'kind' - 'c1' - 'c2' - 'c3' - 'style' - 'frame' - 'step')
     where code = v_code;
  else
    if v_cat not in ('floor', 'wall', 'window', 'furniture', 'rug', 'decor', 'light', 'plant', 'wall_decor',
                     'hair', 'face', 'top', 'bottom', 'shoes', 'hat', 'glasses', 'acc', 'back', 'vibe', 'makeup', 'set') then
      return sbc.err('E_INVALID');
    end if;
    insert into sbc.room_catalog (
      code, category, name_th, name_en, price, grid_w, grid_h,
      walkable, rotatable, wall_only, interact, asset_meta, sort_order, active,
      rarity, limited, stock, sale_start, sale_end, set_items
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
      coalesce((p_item->>'active')::boolean, true),
      coalesce(v_rar, 'common'),
      coalesce((p_item->>'limited')::boolean, false),
      case when nullif(p_item->>'stock', '') is null then null else greatest(0, (p_item->>'stock')::int) end,
      nullif(p_item->>'sale_start', '')::timestamptz,
      nullif(p_item->>'sale_end', '')::timestamptz,
      case when v_cat = 'set' then v_set end
    );
  end if;

  perform sbc.log_event(v_adm, 'BUCKS_ADMIN', 'room_catalog', v_code, null,
    jsonb_build_object('price', (p_item->>'price')::int, 'rarity', v_rar, 'stock', p_item->>'stock', 'active', p_item->>'active'));
  return sbc.ok(jsonb_build_object('saved', true, 'code', v_code));
end $$;

grant execute on function api.room_shop_list(text, text) to anon, authenticated, service_role;
grant execute on function api.room_shop_buy(text, text) to anon, authenticated, service_role;
grant execute on function api.adm_room_catalog_all(text) to anon, authenticated, service_role;
grant execute on function api.adm_room_item_save(text, jsonb) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('118_my_room_fashion_rarity') on conflict do nothing;
commit;
notify pgrst, 'reload schema';
