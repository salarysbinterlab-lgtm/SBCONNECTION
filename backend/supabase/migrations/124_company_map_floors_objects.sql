-- =====================================================================
-- 124_company_map_floors_objects.sql — 🏢 บริษัท SB · รอบ N (#0300)
--   1) ชั้น: map_presence.floor / map_chat.floor (1 = ชั้นล่าง · 2 = ชั้น 2 R&D/HR/จัดซื้อ/QCM) → เห็น/ได้ยินเฉพาะคนชั้นเดียวกัน
--   2) สถานะของใช้ได้ (พัดลม ไฟ เครื่องจักร สายพาน ทีวี กล่อง …) ทุกคนเห็นตรงกัน: sbc.map_objects (UNLOGGED · ไม่เก็บถาวร)
--      api.map_object_set · map_sync ส่งเฉพาะที่เปลี่ยนหลัง p_obj_ver (เข้าใหม่ = 0 = ได้ทั้งหมด)
--   3) ชวนเข้าบ้าน: map_actions ชนิด 'invite' อายุ 10 วิ · กดรับแล้วเช็กบ้านคนชวนยังไม่เต็ม (15 คน)
--   ต้องรัน 122 + 123 ก่อน · รันซ้ำได้ · ไม่แตะข้อมูลเดิม (เพิ่มคอลัมน์มีค่าเริ่มต้น)
-- =====================================================================
begin;

alter table sbc.map_presence add column if not exists floor smallint not null default 1;
alter table sbc.map_chat     add column if not exists floor smallint not null default 1;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'map_presence_floor_chk') then
    alter table sbc.map_presence add constraint map_presence_floor_chk check (floor between 1 and 2);
  end if;
end $$;

-- ท่าคู่ + ชวนเข้าบ้าน
alter table sbc.map_actions drop constraint if exists map_actions_kind_check;
alter table sbc.map_actions add constraint map_actions_kind_check
  check (kind in ('wave', 'fistbump', 'highfive', 'handshake', 'hug', 'kiss', 'dance', 'bow', 'invite'));

-- สถานะของในแมพ (เฉพาะที่ถูกเปลี่ยนจากค่าเริ่มต้นของเครื่องลูก)
create sequence if not exists sbc.map_objects_ver_seq;
create unlogged table if not exists sbc.map_objects (
  map_id     text not null,
  server     smallint not null,
  obj_id     int not null,
  state      smallint not null,
  by_emp     text,
  ver        bigint not null default nextval('sbc.map_objects_ver_seq'),
  updated_at timestamptz not null default now(),
  primary key (map_id, server, obj_id)
);
create index if not exists ix_map_objects_ver on sbc.map_objects (map_id, server, ver);
revoke all on table sbc.map_objects from public, anon, authenticated;
grant all on table sbc.map_objects to service_role;
revoke all on sequence sbc.map_objects_ver_seq from public, anon, authenticated;

-- ── ซิงก์ (แทนตัวเดิม · พารามิเตอร์ใหม่มีค่าเริ่มต้น → เครื่องลูกรุ่นเก่ายังเรียกได้) ──
drop function if exists api.map_sync(text, text, int, numeric, numeric, smallint, text, boolean, bigint, boolean);
create or replace function api.map_sync(
  p_token   text,
  p_map     text,
  p_server  int,
  p_x       numeric,
  p_y       numeric,
  p_facing  smallint default 0,
  p_pose    text default 'idle',
  p_mic_on  boolean default false,
  p_after_chat_id bigint default 0,
  p_roster  boolean default false,
  p_floor   smallint default 1,
  p_obj_ver bigint default null
)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp    text;
  v_map    text := coalesce(nullif(btrim(p_map), ''), 'sb_factory');
  v_x      real := least(200, greatest(0, coalesce(p_x, 0)))::real;
  v_y      real := least(200, greatest(0, coalesce(p_y, 0)))::real;
  v_floor  smallint := case when p_floor = 2 then 2 else 1 end;
  v_after  bigint := coalesce(p_after_chat_id, 0);
  v_people jsonb; v_msgs jsonb; v_acts jsonb; v_roster jsonb := null; v_objs jsonb := null; v_ver bigint := null; v_cnt int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  update sbc.map_presence
     set x = v_x, y = v_y, facing = coalesce(p_facing, 0), pose = left(coalesce(p_pose, 'idle'), 40),
         mic_on = coalesce(p_mic_on, false), floor = v_floor, seen_at = now()
   where emp_id = v_emp and map_id = v_map and server = p_server;
  if not found then return sbc.err('E_NOT_JOINED'); end if;
  if random() < 0.15 then perform sbc.map_gc(v_map); end if;

  select count(*) into v_cnt from sbc.map_presence where map_id = v_map and server = p_server and seen_at > now() - interval '25 seconds';

  -- คนรอบตัว ชั้นเดียวกัน (ไม่รวมตัวเอง) · รัศมี 24 ม. · ไม่เกิน 40 คนใกล้สุด
  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb) into v_people from (
    select p.emp_id, sbc.short_nick(e) as nick, p.x, p.y, p.facing, p.pose, p.mic_on,
           coalesce(row_to_json(a)::jsonb, '{"mode":"bunny","height_scale":1}'::jsonb) as avatar
      from sbc.map_presence p
      join sbc.employees e on e.emp_id = p.emp_id
      left join sbc.room_avatars a on a.emp_id = p.emp_id
     where p.map_id = v_map and p.server = p_server and p.emp_id <> v_emp and p.floor = v_floor
       and p.seen_at > now() - interval '25 seconds'
       and (p.x - v_x) * (p.x - v_x) + (p.y - v_y) * (p.y - v_y) <= 24 * 24
     order by (p.x - v_x) * (p.x - v_x) + (p.y - v_y) * (p.y - v_y)
     limit 40
  ) t;

  -- แชทรอบตัว ชั้นเดียวกัน (รัศมี 30 ม. หรือของตัวเอง) · เข้าใหม่ไม่เห็นข้อความเก่า
  if v_after < 0 then select coalesce(max(id), 0) into v_after from sbc.map_chat where map_id = v_map and server = p_server; end if;
  select coalesce(jsonb_agg(row_to_json(m)::jsonb order by m.id), '[]'::jsonb) into v_msgs from (
    select c.id, c.emp_id, sbc.short_nick(e) as nick, c.body, c.kind, c.created_at
      from sbc.map_chat c join sbc.employees e on e.emp_id = c.emp_id
     where c.map_id = v_map and c.server = p_server and c.id > v_after
       and (c.emp_id = v_emp or (c.floor = v_floor and (c.x - v_x) * (c.x - v_x) + (c.y - v_y) * (c.y - v_y) <= 30 * 30))
     order by c.id limit 40
  ) m;

  -- ท่าคู่/ชวนเข้าบ้าน: คำขอถึงฉัน/ของฉัน + ที่รับแล้วในเซิร์ฟเวอร์นี้ (15 วิ)
  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.id), '[]'::jsonb) into v_acts from (
    select a.id, a.from_emp, a.to_emp, a.kind, a.status,
           sbc.short_nick(ef) as from_nick, sbc.short_nick(et) as to_nick,
           greatest(0, (extract(epoch from (a.expires_at - now())) * 1000)::int) as left_ms,
           case when a.answered_at is null then null else (extract(epoch from (now() - a.answered_at)) * 1000)::int end as ago_ms
      from sbc.map_actions a
      join sbc.employees ef on ef.emp_id = a.from_emp
      join sbc.employees et on et.emp_id = a.to_emp
     where a.map_id = v_map and a.server = p_server
       and ((a.status = 'pending' and a.expires_at > now() and (a.to_emp = v_emp or a.from_emp = v_emp))
         or (a.status = 'declined' and a.from_emp = v_emp and a.answered_at > now() - interval '4 seconds')
         or (a.status = 'accepted' and a.answered_at > now() - interval '15 seconds'
             and (a.kind <> 'invite' or a.from_emp = v_emp or a.to_emp = v_emp)))
  ) t;

  -- รายชื่อทั้งเซิร์ฟเวอร์ (ชื่อเล่นสั้น ๆ + ชั้น) — ขอเป็นระยะ
  if coalesce(p_roster, false) then
    select coalesce(jsonb_agg(jsonb_build_object('emp_id', p.emp_id, 'nick', sbc.short_nick(e), 'x', round(p.x::numeric, 1), 'y', round(p.y::numeric, 1), 'f', p.floor) order by sbc.short_nick(e)), '[]'::jsonb)
      into v_roster
      from sbc.map_presence p join sbc.employees e on e.emp_id = p.emp_id
     where p.map_id = v_map and p.server = p_server and p.seen_at > now() - interval '25 seconds';
  end if;

  -- สถานะของที่เปลี่ยนหลังเวอร์ชันที่เครื่องลูกมี
  if p_obj_ver is not null then
    select coalesce(jsonb_agg(jsonb_build_array(o.obj_id, o.state) order by o.ver), '[]'::jsonb), max(o.ver)
      into v_objs, v_ver
      from sbc.map_objects o
     where o.map_id = v_map and o.server = p_server and o.ver > p_obj_ver;
    v_ver := coalesce(v_ver, p_obj_ver);
  end if;

  return sbc.ok(jsonb_build_object('count', v_cnt, 'cap', 100, 'floor', v_floor, 'people', v_people, 'msgs', v_msgs,
    'chat_cursor', v_after, 'actions', v_acts, 'roster', v_roster, 'objs', v_objs, 'obj_ver', v_ver));
end $$;

-- ── แชท: เก็บชั้นของคนส่ง ──
create or replace function api.map_chat_send(p_token text, p_map text, p_server int, p_body text, p_kind text default 'chat')
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_p sbc.map_presence%rowtype; v_body text := left(btrim(coalesce(p_body, '')), 200); v_id bigint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into v_p from sbc.map_presence where emp_id = v_emp and map_id = coalesce(nullif(btrim(p_map), ''), 'sb_factory') and server = p_server;
  if not found then return sbc.err('E_NOT_JOINED'); end if;
  if v_body = '' then return sbc.err('E_INVALID'); end if;
  insert into sbc.map_chat (map_id, server, emp_id, body, kind, x, y, floor)
  values (v_p.map_id, v_p.server, v_emp, v_body, case when p_kind in ('chat', 'sticker', 'emote') then p_kind else 'chat' end, v_p.x, v_p.y, v_p.floor)
  returning id into v_id;
  delete from sbc.map_chat where created_at < now() - interval '2 minutes';
  return sbc.ok(jsonb_build_object('id', v_id));
end $$;

-- ── ใช้ของ (เปิด/ปิด) · ทุกคนในเซิร์ฟเวอร์เห็น ──
create or replace function api.map_object_set(p_token text, p_obj int, p_state smallint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_p sbc.map_presence%rowtype; v_st smallint := least(9, greatest(0, coalesce(p_state, 0)));
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if p_obj is null or p_obj < 10000 or p_obj > 29999 then return sbc.err('E_INVALID'); end if;
  select * into v_p from sbc.map_presence where emp_id = v_emp and seen_at > now() - interval '25 seconds';
  if not found then return sbc.err('E_NOT_JOINED'); end if;
  if exists (select 1 from sbc.map_objects where by_emp = v_emp and map_id = v_p.map_id and server = v_p.server and updated_at > now() - interval '400 milliseconds') then
    return sbc.err('E_COOLDOWN');
  end if;
  insert into sbc.map_objects (map_id, server, obj_id, state, by_emp)
  values (v_p.map_id, v_p.server, p_obj, v_st, v_emp)
  on conflict (map_id, server, obj_id) do update
     set state = excluded.state, by_emp = excluded.by_emp, ver = nextval('sbc.map_objects_ver_seq'), updated_at = now();
  return sbc.ok(jsonb_build_object('obj', p_obj, 'state', v_st));
end $$;

-- ── ท่าคู่ / ชวนเข้าบ้าน (invite = 10 วิ) ──
create or replace function api.map_action_request(p_token text, p_to text, p_kind text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_me sbc.map_presence%rowtype; v_to text := btrim(coalesce(p_to, '')); v_kind text := lower(btrim(coalesce(p_kind, ''))); v_id bigint;
        v_ms int := case when lower(btrim(coalesce(p_kind, ''))) = 'invite' then 10000 else 5000 end;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if v_kind not in ('wave', 'fistbump', 'highfive', 'handshake', 'hug', 'kiss', 'dance', 'bow', 'invite') or v_to = v_emp then return sbc.err('E_INVALID'); end if;
  select * into v_me from sbc.map_presence where emp_id = v_emp and seen_at > now() - interval '25 seconds';
  if not found or not exists (select 1 from sbc.map_presence where emp_id = v_to and map_id = v_me.map_id and server = v_me.server and seen_at > now() - interval '25 seconds') then
    return sbc.err('E_NOT_HERE');
  end if;
  perform pg_advisory_xact_lock(hashtext('map_action:' || v_emp));
  if exists (select 1 from sbc.map_actions where from_emp = v_emp and status = 'pending' and expires_at > now()) then return sbc.err('E_BUSY'); end if;
  if exists (select 1 from sbc.map_actions where from_emp = v_emp and created_at > now() - interval '3 seconds') then return sbc.err('E_COOLDOWN'); end if;
  if v_kind <> 'invite' and exists (select 1 from sbc.map_actions where status = 'accepted' and kind <> 'invite' and answered_at > now() - interval '8 seconds'
              and (from_emp in (v_emp, v_to) or to_emp in (v_emp, v_to))) then return sbc.err('E_BUSY'); end if;
  if v_kind = 'invite' and (select count(*) from sbc.room_presence where room_owner = v_emp and seen_at > now() - interval '25 seconds') >= 14 then
    return sbc.err('E_HOUSE_FULL');
  end if;
  insert into sbc.map_actions (map_id, server, from_emp, to_emp, kind, expires_at)
  values (v_me.map_id, v_me.server, v_emp, v_to, v_kind, now() + make_interval(secs => v_ms / 1000.0)) returning id into v_id;
  return sbc.ok(jsonb_build_object('id', v_id, 'left_ms', v_ms));
end $$;

create or replace function api.map_action_respond(p_token text, p_id bigint, p_accept boolean)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_a sbc.map_actions%rowtype; v_ok boolean := coalesce(p_accept, false);
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into v_a from sbc.map_actions where id = p_id for update;
  if not found or v_a.to_emp <> v_emp then return sbc.err('E_NOT_FOUND'); end if;
  if v_a.status <> 'pending' or v_a.expires_at <= now() then return sbc.err('E_EXPIRED'); end if;
  if v_ok and v_a.kind = 'invite'
     and (select count(*) from sbc.room_presence where room_owner = v_a.from_emp and emp_id <> v_emp and seen_at > now() - interval '25 seconds') >= 14 then
    update sbc.map_actions set status = 'declined', answered_at = now() where id = p_id;
    return sbc.err('E_HOUSE_FULL');
  end if;
  update sbc.map_actions set status = case when v_ok then 'accepted' else 'declined' end, answered_at = now() where id = p_id;
  return sbc.ok(jsonb_build_object('id', p_id, 'accepted', v_ok, 'kind', v_a.kind, 'owner', case when v_a.kind = 'invite' then v_a.from_emp end));
end $$;

grant execute on function api.map_sync(text, text, int, numeric, numeric, smallint, text, boolean, bigint, boolean, smallint, bigint) to anon, authenticated, service_role;
grant execute on function api.map_chat_send(text, text, int, text, text) to anon, authenticated, service_role;
grant execute on function api.map_object_set(text, int, smallint) to anon, authenticated, service_role;
grant execute on function api.map_action_request(text, text, text) to anon, authenticated, service_role;
grant execute on function api.map_action_respond(text, bigint, boolean) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('124_company_map_floors_objects') on conflict do nothing;
commit;
notify pgrst, 'reload schema';
