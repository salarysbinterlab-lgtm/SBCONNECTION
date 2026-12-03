-- =============================================================================
-- 011_brand_sbcare.sql — เปลี่ยนชื่อแอปที่แสดงผลเป็น "SB CARE"
--   (ชื่อระบบภายใน / repo / worker / schema ยังเหมือนเดิม — เปลี่ยนเฉพาะชื่อที่ผู้ใช้เห็น)
--   แก้เฉพาะค่าที่ยังเป็นค่าเริ่มต้นเดิม ถ้าแอดมินตั้งเองไว้แล้วจะไม่ทับ · รันซ้ำได้
-- =============================================================================
update sbc.settings set value = '"SB CARE"', updated_at = now()
 where key = 'app.name' and value = '"SB Connect"';
update sbc.settings set value = '"ยินดีต้อนรับสู่ SB CARE"', updated_at = now()
 where key = 'app.welcome_th' and value = '"ยินดีต้อนรับสู่ SB Connect"';
update sbc.settings set value = '"Welcome to SB CARE"', updated_at = now()
 where key = 'app.welcome_en' and value = '"Welcome to SB Connect"';

insert into sbc.migrations(name) values ('011_brand_sbcare') on conflict do nothing;
