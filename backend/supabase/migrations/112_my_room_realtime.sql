-- =====================================================================
-- 112_my_room_realtime.sql — 🌐 My Room Phase 6: Real-time 15 คน/ห้อง · เสียงเคาะประตู · แชท+สติ๊กเกอร์ · ไมค์ WebRTC · จอยเกมในบ้าน
--   1. ตาราง sbc.room_presence (สูงสุด 15 คน/ห้อง · พิกัด · ไมค์ · สถานะกำลังเล่นเกม)
--   2. ตาราง sbc.room_chat (ข้อความ · สติ๊กเกอร์กระต่าย · เสียงเคาะประตู knock · ตั้งวงเกม game_open)
--   3. ตาราง sbc.room_voice_signals (WebRTC P2P Signaling ฟรีภายในบ้าน)
--   4. APIs: room_sync, room_chat_send, room_game_create, room_leave, room_directory, room_voice_send, room_voice_poll
-- =====================================================================

create table if not exists sbc.room_presence (
  room_owner         text not null references sbc.my_rooms(owner_emp) on update cascade on delete cascade,
  emp_id             text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  x                  numeric(7,2) not null default 528,
  y                  numeric(7,2) not null default 638,
  facing             smallint not null default 1,
  pose               text not null default 'idle',
  mic_on             boolean not null default false,
  active_game_kind   text,
  active_game_id     bigint,
  active_game_code   text,
  active_game_status text,
  joined_at          timestamptz not null default now(),
  seen_at            timestamptz not null default now(),
  primary key (room_owner, emp_id)
);
create index if not exists ix_room_presence_seen on sbc.room_presence (room_owner, seen_at desc);

create table if not exists sbc.room_chat (
  id         bigint generated always as identity primary key,
  room_owner text not null references sbc.my_rooms(owner_emp) on update cascade on delete cascade,
  emp_id     text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  body       text not null default '',
  kind       text not null default 'chat' check (kind in ('chat', 'sticker', 'knock', 'emote', 'game_open')),
  meta       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists ix_room_chat_room on sbc.room_chat (room_owner, id desc);

create table if not exists sbc.room_voice_signals (
  id         bigint generated always as identity primary key,
  room_owner text not null references sbc.my_rooms(owner_emp) on update cascade on delete cascade,
  from_emp   text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  to_emp     text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  payload    jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists ix_room_voice_to on sbc.room_voice_signals (room_owner, to_emp, id asc);

revoke all on table sbc.room_presence, sbc.room_chat, sbc.room_voice_signals from public, anon, authenticated;
grant all on table sbc.room_presence, sbc.room_chat, sbc.room_voice_signals to service_role;

-- ── 1) ซิงก์ห้อง Real-time (15 คน/ห้อง + แชท/สติ๊กเกอร์ + เคาะประตู + สถานะเกมสด) ────────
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
  v_emp      text;
  v_owner    text := btrim(coalesce(p_owner, ''));
  v_existed  boolean := false;
  v_cnt      int := 0;
  v_nick     text;
  v_people   jsonb;
  v_msgs     jsonb;
  v_games    jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not exists (select 1 from sbc.my_rooms where owner_emp = v_owner) then return sbc.err('E_NOT_FOUND'); end if;

  -- กวาดคนที่หลุดเกิน 25 วิ + แชทเก่าเกิน 6 ชม.
  delete from sbc.room_presence where room_owner = v_owner and seen_at < now() - interval '25 seconds';
  delete from sbc.room_chat where room_owner = v_owner and created_at < now() - interval '6 hours';

  select exists(select 1 from sbc.room_presence where room_owner = v_owner and emp_id = v_emp) into v_existed;
  if not v_existed then
    select count(*)::int into v_cnt from sbc.room_presence where room_owner = v_owner;
    if v_cnt >= 15 then return sbc.err('E_ROOM_FULL'); end if;
  end if;

  insert into sbc.room_presence (room_owner, emp_id, x, y, facing, pose, mic_on, joined_at, seen_at)
  values (v_owner, v_emp, coalesce(p_x, 528), coalesce(p_y, 638), coalesce(p_facing, 1), coalesce(p_pose, 'idle'), coalesce(p_mic_on, false), now(), now())
  on conflict (room_owner, emp_id) do update set
    x       = excluded.x,
    y       = excluded.y,
    facing  = excluded.facing,
    pose    = excluded.pose,
    mic_on  = excluded.mic_on,
    seen_at = now();

  -- ถ้าเพิ่งเดินเข้าห้อง → ส่ง event 'knock' (เสียงก๊อกๆ!) ให้ทุกคนในห้องได้ยิน!
  if not v_existed then
    select coalesce(nullif(btrim(nick_th), ''), nullif(btrim(first_th), ''), sbc.display_name(e))
      into v_nick from sbc.employees e where e.emp_id = v_emp;
    insert into sbc.room_chat (room_owner, emp_id, body, kind, meta)
    values (v_owner, v_emp, coalesce(v_nick, v_emp) || ' เดินเข้ามาในบ้าน', 'knock', jsonb_build_object('nick', coalesce(v_nick, v_emp)));
  end if;

  -- รายชื่อทุกคนในห้อง (สูงสุด 15 คน) พร้อม Avatar + สถานะกำลังเล่นเกมจริง
  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb) into v_people
  from (
    select
      p.emp_id,
      coalesce(nullif(btrim(e.nick_th), ''), nullif(btrim(e.first_th), ''), sbc.display_name(e)) as nick,
      sbc.file_url(e.avatar_file, 96) as emp_avatar,
      p.x, p.y, p.facing, p.pose, p.mic_on,
      coalesce(row_to_json(a)::jsonb, '{"mode":"bunny","height_scale":1}'::jsonb) as avatar,
      -- ตรวจสถานะเกมสดของผู้เล่นคนนี้ (รอคน / กำลังเล่น)
      case
        when p.active_game_kind is not null and p.active_game_id is not null
        then sbc.gc_room_probe(p.active_game_kind, p.active_game_id, v_emp)
        else null
      end as live_game
    from sbc.room_presence p
    join sbc.employees e on e.emp_id = p.emp_id
    left join sbc.room_avatars a on a.emp_id = p.emp_id
    where p.room_owner = v_owner
    order by p.joined_at asc
    limit 15
  ) t;

  -- ข้อความแชท / สติ๊กเกอร์ / เสียงเคาะประตูใหม่
  select coalesce(jsonb_agg(row_to_json(m)::jsonb), '[]'::jsonb) into v_msgs
  from (
    select
      c.id, c.emp_id,
      coalesce(nullif(btrim(e.nick_th), ''), nullif(btrim(e.first_th), ''), sbc.display_name(e)) as nick,
      c.body, c.kind, c.meta, c.created_at
    from sbc.room_chat c
    join sbc.employees e on e.emp_id = c.emp_id
    where c.room_owner = v_owner and c.id > coalesce(p_after_chat_id, 0)
    order by c.id asc
    limit 35
  ) m;

  -- วงเกมที่กำลังเปิดรอ/กำลังเล่นอยู่ในบ้านนี้
  select coalesce(jsonb_agg(row_to_json(g)::jsonb), '[]'::jsonb) into v_games
  from (
    select distinct on (p.active_game_kind, p.active_game_id)
      p.emp_id as host_emp,
      coalesce(nullif(btrim(e.nick_th), ''), nullif(btrim(e.first_th), ''), sbc.display_name(e)) as host_nick,
      p.active_game_kind as game,
      p.active_game_id as game_id,
      p.active_game_code as code,
      sbc.gc_room_probe(p.active_game_kind, p.active_game_id, v_emp) as probe
    from sbc.room_presence p
    join sbc.employees e on e.emp_id = p.emp_id
    where p.room_owner = v_owner
      and p.active_game_kind is not null
      and p.active_game_id is not null
  ) g
  where g.probe is not null and (g.probe->>'status') in ('wait', 'live');

  return sbc.ok(jsonb_build_object(
    'people', v_people,
    'msgs', v_msgs,
    'games', coalesce(v_games, '[]'::jsonb),
    'count', jsonb_array_length(v_people)
  ));
end $$;

-- ── 2) ส่งแชท / สติ๊กเกอร์กระต่าย / Emote ในห้อง ─────────────────────────────────────────
create or replace function api.room_chat_send(
  p_token text,
  p_owner text,
  p_body  text,
  p_kind  text default 'chat',
  p_meta  jsonb default '{}'::jsonb
)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp  text;
  v_kind text := case when p_kind in ('chat', 'sticker', 'emote') then p_kind else 'chat' end;
  v_body text := left(btrim(coalesce(p_body, '')), 240);
  v_id   bigint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if v_body = '' and v_kind = 'chat' then return sbc.err('E_INVALID'); end if;
  if not exists (select 1 from sbc.my_rooms where owner_emp = p_owner) then return sbc.err('E_NOT_FOUND'); end if;

  insert into sbc.room_chat (room_owner, emp_id, body, kind, meta)
  values (p_owner, v_emp, v_body, v_kind, coalesce(p_meta, '{}'::jsonb))
  returning id into v_id;

  return sbc.ok(jsonb_build_object('id', v_id));
end $$;

-- ── 3) ตั้งวงเล่นเกมในบ้าน (สร้างห้อง + ปักกล่องชวนในบ้าน + คืน route) ─────────────────────
create or replace function api.room_game_create(p_token text, p_owner text, p_game text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp  text;
  v_res  jsonb;
  v_gid  bigint;
  v_code text;
  v_nick text;
  v_g    text := lower(btrim(coalesce(p_game, '')));
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not exists (select 1 from sbc.my_rooms where owner_emp = p_owner) then return sbc.err('E_NOT_FOUND'); end if;

  select coalesce(nullif(btrim(nick_th), ''), nullif(btrim(first_th), ''), sbc.display_name(e))
    into v_nick from sbc.employees e where e.emp_id = v_emp;

  v_res := api.gc_quick_create(p_token, v_g, 'วงเกมในบ้าน ' || coalesce(v_nick, ''), null);
  if coalesce((v_res->>'ok')::boolean, false) is not true then return v_res; end if;

  v_gid  := (v_res->'data'->>'id')::bigint;
  v_code := v_res->'data'->>'code';

  update sbc.room_presence
     set active_game_kind   = v_g,
         active_game_id     = v_gid,
         active_game_code   = v_code,
         active_game_status = 'wait',
         seen_at            = now()
   where room_owner = p_owner and emp_id = v_emp;

  insert into sbc.room_chat (room_owner, emp_id, body, kind, meta)
  values (
    p_owner, v_emp,
    coalesce(v_nick, '') || ' ตั้งวงเล่นเกม #' || v_code,
    'game_open',
    jsonb_build_object('game', v_g, 'game_id', v_gid, 'code', v_code)
  );

  return v_res;
end $$;

-- ── 4) ออกจากบ้าน ────────────────────────────────────────────────────────────────────────
create or replace function api.room_leave(p_token text, p_owner text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  delete from sbc.room_presence where room_owner = p_owner and emp_id = v_emp;
  delete from sbc.room_voice_signals where room_owner = p_owner and (from_emp = v_emp or to_emp = v_emp);
  return sbc.ok(jsonb_build_object('left', true));
end $$;

-- ── 5) สมุดเยี่ยมบ้านเพื่อน (เรียงบ้านที่มีคนอยู่ / เจ้าบ้านออนไลน์ขึ้นก่อน) ────────────────────
create or replace function api.room_directory(p_token text, p_q text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp   text;
  v_q     text := nullif(btrim(coalesce(p_q, '')), '');
  v_items jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  delete from sbc.room_presence where seen_at < now() - interval '25 seconds';

  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb) into v_items
  from (
    select
      e.emp_id as owner_emp,
      coalesce(nullif(btrim(e.nick_th), ''), nullif(btrim(e.first_th), ''), sbc.display_name(e)) as nick,
      sbc.display_name(e) as name,
      sbc.file_url(e.avatar_file, 96) as avatar,
      coalesce(d.name_th, '') as dept,
      coalesce(r.room_name, 'บ้านของ ' || coalesce(nullif(btrim(e.nick_th), ''), e.first_th, e.emp_id)) as room_name,
      coalesce(r.privacy, 'public') as privacy,
      coalesce(r.visit_count, 0) as visit_count,
      (select count(*)::int from sbc.room_presence rp where rp.room_owner = e.emp_id) as pop,
      (pr.seen_at is not null and pr.seen_at > now() - interval '3 minutes') as online,
      (e.emp_id = v_emp) as mine
    from sbc.employees e
    left join sbc.departments d on d.id = e.dept_id
    left join sbc.my_rooms r on r.owner_emp = e.emp_id
    left join sbc.presence pr on pr.emp_id = e.emp_id
    where e.status = 'active'
      and (v_q is null
           or sbc.display_name(e) ilike '%' || v_q || '%'
           or coalesce(e.nick_th, '') ilike '%' || v_q || '%'
           or coalesce(r.room_name, '') ilike '%' || v_q || '%'
           or coalesce(d.name_th, '') ilike '%' || v_q || '%')
    order by
      (e.emp_id = v_emp) desc,
      (select count(*) from sbc.room_presence rp where rp.room_owner = e.emp_id) desc,
      (pr.seen_at is not null and pr.seen_at > now() - interval '3 minutes') desc,
      coalesce(r.visit_count, 0) desc,
      sbc.display_name(e) asc
    limit 40
  ) t;

  return sbc.ok(jsonb_build_object('rooms', v_items));
end $$;

-- ── 6) WebRTC Voice Signaling ภายในบ้าน (ส่ง/ดึง SDP & ICE ฟรี!) ──────────────────────────
create or replace function api.room_voice_send(p_token text, p_owner text, p_to text, p_payload jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  delete from sbc.room_voice_signals where created_at < now() - interval '2 minutes';
  insert into sbc.room_voice_signals (room_owner, from_emp, to_emp, payload)
  values (p_owner, v_emp, p_to, coalesce(p_payload, '{}'::jsonb));
  return sbc.ok(jsonb_build_object('sent', true));
end $$;

create or replace function api.room_voice_poll(p_token text, p_owner text, p_after bigint default 0)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_items jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb) into v_items
  from (
    select id, from_emp, payload
      from sbc.room_voice_signals
     where room_owner = p_owner and to_emp = v_emp and id > coalesce(p_after, 0)
     order by id asc limit 40
  ) t;
  return sbc.ok(jsonb_build_object('items', v_items));
end $$;

grant execute on function api.room_sync(text, text, numeric, numeric, smallint, text, boolean, bigint) to anon, authenticated, service_role;
grant execute on function api.room_chat_send(text, text, text, text, jsonb) to anon, authenticated, service_role;
grant execute on function api.room_game_create(text, text, text) to anon, authenticated, service_role;
grant execute on function api.room_leave(text, text) to anon, authenticated, service_role;
grant execute on function api.room_directory(text, text) to anon, authenticated, service_role;
grant execute on function api.room_voice_send(text, text, text, jsonb) to anon, authenticated, service_role;
grant execute on function api.room_voice_poll(text, text, bigint) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('112_my_room_realtime') on conflict do nothing;
notify pgrst, 'reload schema';
