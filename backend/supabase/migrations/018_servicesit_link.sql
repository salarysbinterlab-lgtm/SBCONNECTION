-- =============================================================================
-- 018_servicesit_link.sql — เปิดใช้ปุ่ม "แจ้งปัญหา IT" → ระบบ ServicesIT
-- -----------------------------------------------------------------------------
--   ปุ่มมีอยู่แล้วในเมนู (app.js) · ว่าง = ขึ้น "เร็วๆ นี้" · ใส่ลิงก์ = ใช้งานได้ทันที
--   หน้าเว็บเปิดลิงก์ใน "แท็บเดิม" → กดย้อนกลับจนสุดของ ServicesIT จะกลับ SB CARE เอง
--   ServicesIT ยังใช้การล็อกอินของตัวเองตามเดิม (ยังไม่ทำ single sign-on)
--   แก้ลิงก์ภายหลังได้ที่ แอดมิน > ตั้งค่าระบบ (คีย์ app.servicesit_url) — ไฟล์นี้ตั้งให้เฉพาะตอนยังว่าง
-- =============================================================================

update sbc.settings
   set value = '"https://servicesit-1zt.pages.dev"'::jsonb,
       description = 'ลิงก์ระบบแจ้ง IT (ServicesIT) — ว่าง = ปุ่มขึ้น "เร็วๆ นี้" · เปิดในแท็บเดิม',
       updated_at = now()
 where key = 'app.servicesit_url'
   and coalesce(value #>> '{}', '') = '';

insert into sbc.migrations(name) values ('018_servicesit_link') on conflict do nothing;
