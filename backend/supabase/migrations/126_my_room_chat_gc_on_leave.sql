-- =====================================================================
-- 126_my_room_chat_gc_on_leave.sql — 💬 แชทในบ้านไม่เก็บข้อมูล (ต่อจาก 121) (#0308)
--   ปัญหา: ข้อความถูกกวาดทิ้งเฉพาะตอนมีคนซิงก์บ้าน (room_sync) → คนสุดท้ายออกจากบ้านแล้วไม่มีใครเข้าบ้านไหนเลย ข้อความค้างอยู่
--   แก้:  • ออกจากบ้าน (ลบแถว room_presence) → กวาดแชททันที (trigger ระดับคำสั่ง)
--         • ส่งแชทใหม่ → กวาดข้อความเก่าเกิน 2 นาทีของทุกบ้านไปด้วย
--         • กวาดที่ค้างอยู่ตอนนี้ 1 ครั้ง (เฉพาะแชทในบ้าน — ผู้ใช้สั่งไม่เก็บอยู่แล้ว)
--   รันซ้ำได้ · ต้องรันหลัง 121
-- =====================================================================
begin;

create or replace function sbc.trg_room_chat_gc()
returns trigger language plpgsql security definer set search_path = pg_catalog, sbc as $$
begin
  perform sbc.room_chat_gc();
  return null;
end $$;
revoke all on function sbc.trg_room_chat_gc() from public, anon, authenticated;

drop trigger if exists trg_room_presence_chat_gc on sbc.room_presence;
create trigger trg_room_presence_chat_gc after delete on sbc.room_presence
  for each statement execute function sbc.trg_room_chat_gc();

create or replace function sbc.trg_room_chat_old_gc()
returns trigger language plpgsql security definer set search_path = pg_catalog, sbc as $$
begin
  delete from sbc.room_chat where created_at < now() - interval '2 minutes';
  return null;
end $$;
revoke all on function sbc.trg_room_chat_old_gc() from public, anon, authenticated;

drop trigger if exists trg_room_chat_insert_gc on sbc.room_chat;
create trigger trg_room_chat_insert_gc after insert on sbc.room_chat
  for each statement execute function sbc.trg_room_chat_old_gc();

select sbc.room_chat_gc();

insert into sbc.migrations(name) values ('126_my_room_chat_gc_on_leave') on conflict do nothing;
commit;
