-- =====================================================================
-- 123_company_map_me.sql — 🏢 บริษัท SB · M4: ข้อมูลตัวเองตอนเข้าแมพ (ชื่อเล่นสั้น + ชุดตัวละคร 3D)
--   • api.map_me(token) → { emp_id, nick, avatar }  (อ่านอย่างเดียว · ไม่สร้าง/แก้ข้อมูล)
--   ต้องรัน 122 ก่อน (ใช้ sbc.short_nick) · รันซ้ำได้
-- =====================================================================
begin;

create or replace function api.map_me(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_out jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select jsonb_build_object('emp_id', e.emp_id, 'nick', sbc.short_nick(e),
           'avatar', coalesce(row_to_json(a)::jsonb, '{"mode":"bunny","height_scale":1}'::jsonb))
    into v_out
    from sbc.employees e left join sbc.room_avatars a on a.emp_id = e.emp_id
   where e.emp_id = v_emp;
  return sbc.ok(v_out);
end $$;
revoke all on function api.map_me(text) from public;
grant execute on function api.map_me(text) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('123_company_map_me') on conflict do nothing;
commit;
notify pgrst, 'reload schema';
