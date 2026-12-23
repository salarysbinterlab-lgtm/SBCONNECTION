-- =====================================================================
-- 116_my_room_3d_launch.sql — 🧊 My Room 3D Phase 6: ห้อง 3D เปิดใช้จริง
--   เปิดขายสินค้าชนิดใหม่ที่มีเฉพาะในห้อง 3D (asset_meta.launch = '3d' จาก 115 · 68 รายการ + ที่แอดมินสร้างเพิ่ม)
--   ไม่แตะของที่ถูกปลด (asset_meta.retired) · ไม่แตะข้อมูลพนักงาน · รันซ้ำได้
-- =====================================================================
begin;

update sbc.room_catalog
   set active = true,
       asset_meta = (asset_meta - 'launch') || jsonb_build_object('launched_3d', to_char(now(), 'YYYY-MM-DD'))
 where asset_meta->>'launch' = '3d'
   and not (asset_meta ? 'retired');

insert into sbc.migrations(name) values ('116_my_room_3d_launch') on conflict do nothing;
commit;
notify pgrst, 'reload schema';
