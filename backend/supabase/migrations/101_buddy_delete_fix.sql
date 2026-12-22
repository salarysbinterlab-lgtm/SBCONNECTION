-- =====================================================================
-- 101_buddy_delete_fix.sql — แก้บั๊กกดลบประวัติ SB Buddy ขึ้น "เชื่อมต่อไม่ได้"
--   สาเหตุที่แท้จริง:
--     sbc.event_log.event_code มี Foreign Key อ้างอิง sbc.event_types(code)
--     แต่ 099_buddy_clear_history.sql เรียก sbc.log_event(..., 'BUDDY_LOG_DELETE', ...)
--     โดยยังไม่ได้เพิ่ม 'BUDDY_LOG_DELETE' ใน sbc.event_types → เกิด FK Violation (HTTP 409)
--     ทำให้หน้าแอดมินขึ้น "เชื่อมต่อไม่ได้ กรุณาลองใหม่" และ ROLLBACK ไม่ลบข้อมูล
--   การแก้ไข:
--     1. เพิ่ม 'BUDDY_LOG_DELETE' เข้า sbc.event_types
--     2. อัปเกรด api.buddy_clear_today (เมื่อ p_id is null ล้างทั้งหมดของพนักงานคนนั้นโดยไม่ติดเงื่อนไขวันข้ามเที่ยงคืน)
--     3. ยืนยันสิทธิ์ execute ของ api.buddy_clear_today, api.adm_buddy_log_delete, api.adm_buddy_log_clear + reload schema
-- =====================================================================

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('BUDDY_LOG_DELETE', 'admin', 'ลบประวัติ Q&A น้อง SB Buddy', 'Deleted SB Buddy Q&A logs', false)
on conflict (code) do nothing;

-- ── ผู้ใช้ (หน้าบ้าน): ลบประวัติ Q&A ทีละคู่ หรือล้างทั้งหมดของตัวเอง (ไม่ติดเงื่อนไขวันข้ามเที่ยงคืน) ──
create or replace function api.buddy_clear_today(p_token text, p_id bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_cnt int := 0;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  if p_id is not null then
    update sbc.buddy_qa_log
       set user_cleared = true
     where id = p_id and emp_id = v_emp and not user_cleared;
    get diagnostics v_cnt = row_count;
  else
    update sbc.buddy_qa_log
       set user_cleared = true
     where emp_id = v_emp and not user_cleared;
    get diagnostics v_cnt = row_count;
  end if;

  return sbc.ok(jsonb_build_object('cleared', v_cnt));
end $$;

grant execute on function api.buddy_today(text) to anon, authenticated, service_role;
grant execute on function api.buddy_clear_today(text, bigint) to anon, authenticated, service_role;
grant execute on function api.adm_buddy_logs(text, int) to anon, authenticated, service_role;
grant execute on function api.adm_buddy_log_delete(text, bigint) to anon, authenticated, service_role;
grant execute on function api.adm_buddy_log_clear(text, int) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('101_buddy_delete_fix') on conflict do nothing;
notify pgrst, 'reload schema';
