-- ════════ #0143 · กอล์ฟ: รายชื่อชวนเพื่อน เอาเฉพาะคนที่ออนไลน์ ════════
-- ผู้ใช้สั่ง: "ไม่ต้องแสดงรายชื่อเพื่อนทั้งหมด แสดงเฉพาะ ชื่อที่ online แล้ว พิมหาได้"
--   #0140 แสดงทุกคน (คนออนไลน์ขึ้นก่อน) ซึ่งรายชื่อยาวจนดันปุ่ม "เริ่มเล่น" ตกขอบ pop-up
--   รอบนี้: ไม่พิมพ์อะไร = เห็นเฉพาะคนที่ออนไลน์ · พิมพ์ค้นหา = หาได้ทุกคนในแอป
--           (ชวนคนที่ยังไม่ออนไลน์ได้อยู่ เพราะการ์ดเชิญไปรออยู่ในแชทให้เขาเห็นทีหลัง)
--   ⚠ ต้อง drop ก่อน ไม่งั้น PostgREST เจอสองลายเซ็นแล้วตอบ HTTP 400

drop function if exists api.mg_people(text, text);
create or replace function api.mg_people(p_token text, p_q text default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_q text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  v_q := nullif(btrim(coalesce(p_q, '')), '');
  return sbc.ok(jsonb_build_object(
    'q', v_q is not null,
    'people', coalesce((
    select jsonb_agg(x order by x->>'on' desc, x->>'name')
      from (
        select jsonb_build_object('emp', e.emp_id, 'name', sbc.display_name(e),
                 'dept', (select d.name_th from sbc.departments d where d.id = e.dept_id),
                 'on', sbc.cg_online(e.emp_id)) x
          from sbc.employees e
         where e.status = 'active' and e.emp_id <> v_emp
           and (case when v_q is null
                     then sbc.cg_online(e.emp_id)          -- ไม่พิมพ์ = เฉพาะคนออนไลน์
                     else sbc.display_name(e) ilike '%' || v_q || '%'
                       or e.emp_id ilike '%' || v_q || '%' end)
         order by sbc.cg_online(e.emp_id) desc, sbc.display_name(e)
         limit 30
      ) q), '[]'::jsonb)));
end $$;

grant execute on function api.mg_people(text, text) to anon, authenticated;
