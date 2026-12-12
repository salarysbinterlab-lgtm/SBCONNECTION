-- =============================================================================
-- 008_grants.sql — สิทธิ์เรียกฟังก์ชัน (allowlist) · รันท้ายสุดทุกครั้ง
-- anon (หน้าเว็บ) เรียกได้เฉพาะ api.* ที่ไม่ใช่ sys_*  ·  sys_* = secret key เท่านั้น
-- ตาราง sbc.* ไม่มีใครภายนอกแตะได้
-- =============================================================================

alter default privileges in schema api revoke execute on functions from public;
alter default privileges in schema sbc revoke execute on functions from public;

revoke all on all functions in schema api from public, anon, authenticated;
revoke all on all functions in schema sbc from public, anon, authenticated;
revoke all on all tables    in schema sbc from public, anon, authenticated;

-- ฟังก์ชันเก่าที่เปลี่ยนสิทธิ์ (033) — ใส่ซ้ำทุกครั้ง กัน migration เก่าที่รันใหม่เขียนทับ
do $$ begin
  if to_regprocedure('sbc.apply_perm_patches()') is not null then perform sbc.apply_perm_patches(); end if;
end $$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p where p.pronamespace = 'api'::regnamespace loop
    if f.proname like 'sys\_%' then
      execute format('grant execute on function %s to service_role', f.sig);
    else
      execute format('grant execute on function %s to anon, authenticated, service_role', f.sig);
    end if;
  end loop;
end $$;

grant execute on all functions in schema sbc to service_role;

-- ให้ PostgREST โหลดรายการฟังก์ชันใหม่
notify pgrst, 'reload schema';

insert into sbc.migrations(name) values ('008_grants') on conflict do nothing;
