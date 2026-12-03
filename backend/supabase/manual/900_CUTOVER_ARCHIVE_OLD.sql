-- =============================================================================
-- 900_CUTOVER_ARCHIVE_OLD.sql — รันด้วยมือ ครั้งเดียว ตอนสลับไปใช้ v3 จริง (PUSH ไม่รันไฟล์นี้)
-- -----------------------------------------------------------------------------
-- ก่อนรัน: ปิดหน้าเว็บเก่า (หน้าเว็บ v3 ขึ้นแล้ว) → BACKUP.bat → รันไฟล์นี้ใน Supabase SQL Editor
-- ทำอะไร
--   1) ดึงกิจกรรมล่าสุดจากแอปเก่า (sbc.import_from_old('activity'))
--   2) ย้ายตารางเก่าทั้งหมดใน public → schema archive (ไม่ลบข้อมูล ถอยกลับได้ด้วย SET SCHEMA public)
--   3) ลบฟังก์ชัน/วิวเก่าใน public (โค้ดเก่าเก็บใน _db_backups/_functions.sql แล้ว)
--   4) ลบตาราง first_login_handout (เก็บรหัสผ่านแบบอ่านออกได้ — ไม่ควรมีอยู่)
-- =============================================================================
begin;

select sbc.import_from_old('activity') as import_result;

create schema if not exists archive;
revoke all on schema archive from public, anon, authenticated;

-- ข้อมูลรหัสผ่านอ่านออกได้: ไม่เก็บต่อ
drop table if exists public.first_login_handout;
delete from public.app_settings where key = 'first_login_password';

-- วิวเก่าก่อน (อ้างตาราง)
do $$ declare r record; begin
  for r in select viewname from pg_views where schemaname = 'public' loop
    execute format('drop view if exists public.%I cascade', r.viewname);
  end loop;
end $$;

-- ฟังก์ชันเก่าใน public (ยกเว้นของ extension)
do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute format('drop function if exists %s cascade', r.sig);
  end loop;
end $$;

-- ตารางเก่าทั้งหมด → archive
do $$ declare r record; begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I set schema archive', r.tablename);
  end loop;
end $$;
revoke all on all tables in schema archive from public, anon, authenticated;

insert into sbc.migrations(name) values ('900_CUTOVER_ARCHIVE_OLD') on conflict do nothing;
notify pgrst, 'reload schema';
commit;
