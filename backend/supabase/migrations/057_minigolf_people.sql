-- ════════ #0138 · กอล์ฟ: เห็นคนออนไลน์ทันทีโดยไม่ต้องพิมพ์ค้นหา ════════
-- ผู้ใช้สั่ง: "กด สร้างห้องต้องเลือกด่านได้แล้วเห็น คน online invite ได้"
--   ของ #0136 ต้องพิมพ์ชื่อค้นหาก่อนถึงจะเห็นคน ซึ่งไม่ตรงกับที่สั่ง
--   รอบนี้: เปิดห้องแล้วเห็นรายชื่อเลย คนที่ออนไลน์อยู่ขึ้นก่อน พร้อมจุดเขียวบอกสถานะ
--   ใช้ sbc.presence ตัวเดียวกับที่เกมแครอทใช้ จึงไม่ต้องสร้างระบบ presence ใหม่

drop function if exists api.mg_people(text, text);
create or replace function api.mg_people(p_token text, p_q text default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_q text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  v_q := nullif(btrim(coalesce(p_q, '')), '');
  return sbc.ok(jsonb_build_object('people', coalesce((
    select jsonb_agg(x order by x->>'on' desc, x->>'name')
      from (
        select jsonb_build_object('emp', e.emp_id, 'name', sbc.display_name(e),
                 'dept', (select d.name_th from sbc.departments d where d.id = e.dept_id),
                 'on', sbc.cg_online(e.emp_id)) x
          from sbc.employees e
         where e.status = 'active' and e.emp_id <> v_emp
           and (v_q is null or sbc.display_name(e) ilike '%' || v_q || '%' or e.emp_id ilike '%' || v_q || '%')
         -- ไม่มีคำค้น = เอาคนออนไลน์ก่อน แล้วค่อยคนอื่น (จำกัด 30 เหมือนเดิม)
         order by sbc.cg_online(e.emp_id) desc, sbc.display_name(e)
         limit 30
      ) q), '[]'::jsonb)));
end $$;

grant execute on function api.mg_people(text, text) to anon, authenticated;
