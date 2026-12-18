-- =====================================================================
-- 080_season_start_fresh.sql — รีเซ็ต SB Season Pass ให้เริ่มนับจาก 0 ณ วันนี้วันแรก
--   · ตั้ง start_at = now() (ไม่นับกิจกรรมย้อนหลังก่อนเปิดตัว Season Pass)
--   · ตั้ง end_at = now() + 3 months
--   · ล้างประวัติ season_claims, emp_cosmetics และ cosmetics ที่เคยกดรับก่อนรีเซ็ต
-- =====================================================================

update sbc.seasons
   set start_at = now(),
       end_at   = now() + interval '3 months'
 where active = true;

delete from sbc.season_claims;
delete from sbc.emp_cosmetics;
update sbc.employees set cosmetics = '{}'::jsonb where cosmetics <> '{}'::jsonb;
