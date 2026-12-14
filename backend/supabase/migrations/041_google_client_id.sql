-- =============================================================================
-- 041_google_client_id.sql — ใส่ Google OAuth Client ID ให้ปุ่ม "เชื่อมกับ Google" ใช้ได้ทันทีหลัง PUSH (#0109)
-- -----------------------------------------------------------------------------
--   Client ID ไม่ใช่ค่าลับ (หน้าเว็บต้องส่งให้ Google อยู่แล้ว) · โปรเจกต์ Google Cloud: SB CARE (sb-care-517705) · Client "SB CARE Web"
--   origins: sbconnection / v3-sbconnection .salary-sbinterlab.workers.dev · Client secret ไม่ใช้และไม่เก็บ
--   ใส่เฉพาะตอนยังว่าง — ถ้า dev ตั้งค่าเองไว้แล้ว ไม่ทับ · เปลี่ยนภายหลังได้ที่ ตั้งค่าระบบ → auth.google_client_id
-- =============================================================================
update sbc.settings
   set value = to_jsonb('842437594135-167j5trqaro95g8sin68mjqonirk4vs0.apps.googleusercontent.com'::text), updated_at = now()
 where key = 'auth.google_client_id' and coalesce(value #>> '{}', '') = '';
