-- =====================================================================
-- 121_my_room_chat_ephemeral.sql — 💬 แชทในบ้านแบบไม่เก็บข้อมูล (ผู้ใช้สั่ง 2026-12-23)
--   • ข้อความ/สติกเกอร์อยู่ในฐานข้อมูลแค่ชั่วคราวพอส่งถึงทุกคน (≤ 2 นาที) แล้วลบทิ้งอัตโนมัติ
--   • บ้านไม่มีคนอยู่แล้ว → ลบข้อความของบ้านนั้นทั้งหมดทันที · เข้าบ้านใหม่ไม่เห็นข้อความเก่า (เริ่มนับจากตอนเข้า)
--   • ตาราง sbc.room_chat เป็น UNLOGGED (ไม่เขียน WAL/สำรอง → ไม่เปลืองพื้นที่ · ข้อมูลชั่วคราวอยู่แล้ว)
--   • ลบประวัติแชทในบ้านที่ค้างอยู่ทั้งหมด (ผู้ใช้สั่งไม่เก็บ)
--   รันซ้ำได้ · ต้องรันหลัง 120
-- =====================================================================
begin;

truncate table sbc.room_chat;
do $$
begin
  if (select relpersistence from pg_class where oid = 'sbc.room_chat'::regclass) = 'p' then
    execute 'alter table sbc.room_chat set unlogged';
  end if;
exception when others then
  raise notice 'room_chat: ตั้ง UNLOGGED ไม่ได้ (%), ใช้ตารางปกติต่อ — ยังลบอัตโนมัติเหมือนเดิม', sqlerrm;
end $$;
create index if not exists ix_room_chat_created on sbc.room_chat (created_at);

-- กวาดแชท: เก่าเกิน 2 นาที (ทุกบ้าน) + บ้านที่ไม่มีคนอยู่แล้ว
create or replace function sbc.room_chat_gc()
returns void language sql volatile security definer set search_path = pg_catalog, sbc as $$
  delete from sbc.room_chat c
   where c.created_at < now() - interval '2 minutes'
      or not exists (select 1 from sbc.room_presence p where p.room_owner = c.room_owner and p.seen_at > now() - interval '25 seconds');
$$;
revoke all on function sbc.room_chat_gc() from public, anon, authenticated;

-- room_sync (ตัวห่อจาก 120): เข้าบ้านครั้งแรก (after = -1) → เริ่มอ่านจากข้อความล่าสุด ไม่ส่งประวัติ · ส่ง chat_cursor ให้เครื่องลูก
create or replace function api.room_sync(
  p_token         text,
  p_owner         text,
  p_x             numeric default 528,
  p_y             numeric default 638,
  p_facing        smallint default 1,
  p_pose          text default 'idle',
  p_mic_on        boolean default false,
  p_after_chat_id bigint default 0
)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  r       jsonb;
  v_emp   text;
  v_owner text := btrim(coalesce(p_owner, ''));
  v_after bigint := coalesce(p_after_chat_id, -1);
begin
  -- -1 = เพิ่งเข้าบ้าน → เริ่มที่ข้อความล่าสุด (ไม่ส่งประวัติ) · 0 ขึ้นไป = อ่านต่อจากจุดเดิม (#0297 แก้: ห้องที่ยังไม่มีข้อความ cursor = 0 ต้องไม่รีเซ็ตซ้ำ)
  if v_after < 0 then
    select coalesce(max(id), 0) into v_after from sbc.room_chat where room_owner = v_owner;
  end if;
  r := sbc.room_sync_base(p_token, p_owner, p_x, p_y, p_facing, p_pose, p_mic_on, v_after);
  if coalesce((r->>'ok')::boolean, false) is not true then return r; end if;
  perform sbc.room_chat_gc();
  v_emp := sbc.session_emp(p_token);
  r := jsonb_set(r, '{data,chat_cursor}', to_jsonb(v_after));
  return jsonb_set(r, '{data,actions}', sbc.room_actions_for(v_owner, v_emp));
end $$;
grant execute on function api.room_sync(text, text, numeric, numeric, smallint, text, boolean, bigint) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('121_my_room_chat_ephemeral') on conflict do nothing;
commit;
notify pgrst, 'reload schema';
