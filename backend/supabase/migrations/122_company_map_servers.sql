-- =====================================================================
-- 122_company_map_servers.sql — 🏢 บริษัท SB · M3: เซิร์ฟเวอร์แมพโรงงาน (2 เซิร์ฟเวอร์ × สูงสุด 100 คน)
--   • sbc.map_presence  — อยู่แมพ/เซิร์ฟเวอร์ไหน ตำแหน่ง (หน่วย = ช่อง 1 ม.) · คนหนึ่งอยู่ได้ที่เดียว · หลุดเกิน 25 วิ = ออก
--   • api.map_servers   — จำนวนคนแต่ละเซิร์ฟเวอร์ (หน้าเลือกเซิร์ฟเวอร์)
--   • api.map_join      — เข้าเซิร์ฟเวอร์ (ล็อกนับ กันเกิน 100 แม้กดพร้อมกัน) · api.map_leave — ออก
--   • api.map_sync      — ส่งตำแหน่งตัวเอง · รับเฉพาะคนรอบตัว (รัศมี 24 ม. · ไม่เกิน 40 คนใกล้สุด) + แชทรอบตัว + ท่าคู่
--                         + รายชื่อทั้งเซิร์ฟเวอร์แบบย่อ (ชื่อเล่นสั้น ๆ · ขอเมื่อ p_roster = true ทุก ~5 วิ)
--   • แชทแมพ (sbc.map_chat · UNLOGGED · ≤ 2 นาที · ได้ยินในรัศมี 30 ม. · p_after_chat_id = -1 ตอนเข้า = ไม่เอาข้อความเก่า) · ท่าคู่ (sbc.map_actions · ขอ-รับ 5 วิ)
--   ไม่ยุ่งกับระบบบ้าน (room_*) · รันซ้ำได้
-- =====================================================================
begin;

create table if not exists sbc.map_presence (
  emp_id     text primary key references sbc.employees(emp_id) on update cascade on delete cascade,
  map_id     text not null,
  server     smallint not null check (server between 1 and 2),
  x          real not null default 46.5,
  y          real not null default 87.5,
  facing     smallint not null default 0,
  pose       text not null default 'idle',
  mic_on     boolean not null default false,
  joined_at  timestamptz not null default now(),
  seen_at    timestamptz not null default now()
);
create index if not exists ix_map_presence_srv on sbc.map_presence (map_id, server, seen_at desc);

create unlogged table if not exists sbc.map_chat (
  id         bigint generated always as identity primary key,
  map_id     text not null,
  server     smallint not null,
  emp_id     text not null,
  body       text not null default '',
  kind       text not null default 'chat' check (kind in ('chat', 'sticker', 'emote')),
  x          real not null default 0,
  y          real not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists ix_map_chat_srv on sbc.map_chat (map_id, server, id);
create index if not exists ix_map_chat_created on sbc.map_chat (created_at);

create table if not exists sbc.map_actions (
  id          bigserial primary key,
  map_id      text not null,
  server      smallint not null,
  from_emp    text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  to_emp      text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  kind        text not null check (kind in ('wave', 'fistbump', 'highfive', 'handshake', 'hug', 'kiss', 'dance', 'bow')),
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '5 seconds',
  answered_at timestamptz
);
create index if not exists ix_map_actions_srv on sbc.map_actions (map_id, server, created_at desc);
create index if not exists ix_map_actions_from on sbc.map_actions (from_emp, created_at desc);

revoke all on table sbc.map_presence, sbc.map_chat, sbc.map_actions from public, anon, authenticated;
grant all on table sbc.map_presence, sbc.map_chat, sbc.map_actions to service_role;

-- ชื่อเล่นสั้น ๆ (ชื่อเล่น → ชื่อจริง → ชื่อแสดงผล · ไม่เกิน 14 ตัวอักษร)
create or replace function sbc.short_nick(e sbc.employees)
returns text language sql stable set search_path = pg_catalog, sbc as $$
  select left(coalesce(nullif(btrim(e.nick_th), ''), nullif(btrim(e.first_th), ''), sbc.display_name(e), e.emp_id), 14);
$$;

create or replace function sbc.map_gc(p_map text)
returns void language sql volatile security definer set search_path = pg_catalog, sbc as $$
  delete from sbc.map_presence where map_id = p_map and seen_at < now() - interval '25 seconds';
  delete from sbc.map_chat where created_at < now() - interval '2 minutes';
  delete from sbc.map_actions where created_at < now() - interval '30 minutes';
$$;
revoke all on function sbc.map_gc(text) from public, anon, authenticated;

-- ── จำนวนคนต่อเซิร์ฟเวอร์ ──
create or replace function api.map_servers(p_token text, p_map text default 'sb_factory')
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_map text := coalesce(nullif(btrim(p_map), ''), 'sb_factory');
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  perform sbc.map_gc(v_map);
  return sbc.ok(jsonb_build_object('servers', (
    select jsonb_agg(jsonb_build_object('server', s, 'cap', 100,
             'count', (select count(*) from sbc.map_presence p where p.map_id = v_map and p.server = s)) order by s)
      from generate_series(1, 2) s),
    'mine', (select server from sbc.map_presence where emp_id = v_emp and map_id = v_map)));
end $$;

-- ── เข้าเซิร์ฟเวอร์ ──
create or replace function api.map_join(p_token text, p_map text, p_server int, p_x numeric default 46.5, p_y numeric default 87.5)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp text;
  v_map text := coalesce(nullif(btrim(p_map), ''), 'sb_factory');
  v_cnt int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if v_map !~ '^[a-z0-9_]{2,32}$' or p_server not between 1 and 2 then return sbc.err('E_INVALID'); end if;
  perform pg_advisory_xact_lock(hashtext('map_join:' || v_map || ':' || p_server));
  perform sbc.map_gc(v_map);
  if exists (select 1 from sbc.map_presence where emp_id = v_emp and map_id = v_map and server = p_server) then
    update sbc.map_presence set seen_at = now() where emp_id = v_emp;
  else
    select count(*) into v_cnt from sbc.map_presence where map_id = v_map and server = p_server;
    if v_cnt >= 100 then return sbc.err('E_SERVER_FULL'); end if;
    delete from sbc.map_presence where emp_id = v_emp;   -- ย้ายจากเซิร์ฟเวอร์/แมพอื่น
    insert into sbc.map_presence (emp_id, map_id, server, x, y)
    values (v_emp, v_map, p_server, least(200, greatest(0, coalesce(p_x, 46.5)))::real, least(200, greatest(0, coalesce(p_y, 87.5)))::real);
  end if;
  return sbc.ok(jsonb_build_object('server', p_server,
    'count', (select count(*) from sbc.map_presence where map_id = v_map and server = p_server), 'cap', 100));
end $$;

create or replace function api.map_leave(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  delete from sbc.map_presence where emp_id = v_emp;
  return sbc.ok(jsonb_build_object('left', true));
end $$;

-- ── ซิงก์ (เรียกทุก ~1.3 วิ) ──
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
  p_roster  boolean default false
)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp    text;
  v_map    text := coalesce(nullif(btrim(p_map), ''), 'sb_factory');
  v_x      real := least(200, greatest(0, coalesce(p_x, 0)))::real;
  v_y      real := least(200, greatest(0, coalesce(p_y, 0)))::real;
  v_after  bigint := coalesce(p_after_chat_id, 0);
  v_people jsonb; v_msgs jsonb; v_acts jsonb; v_roster jsonb := null; v_cnt int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  update sbc.map_presence
     set x = v_x, y = v_y, facing = coalesce(p_facing, 0), pose = left(coalesce(p_pose, 'idle'), 40),
         mic_on = coalesce(p_mic_on, false), seen_at = now()
   where emp_id = v_emp and map_id = v_map and server = p_server;
  if not found then return sbc.err('E_NOT_JOINED'); end if;   -- หลุด/ถูกย้าย → เครื่องลูกเรียก map_join ใหม่
  if random() < 0.15 then perform sbc.map_gc(v_map); end if;

  select count(*) into v_cnt from sbc.map_presence where map_id = v_map and server = p_server and seen_at > now() - interval '25 seconds';

  -- คนรอบตัว (ไม่รวมตัวเอง) · รัศมี 24 ม. · ไม่เกิน 40 คนใกล้สุด
  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb) into v_people from (
    select p.emp_id, sbc.short_nick(e) as nick, p.x, p.y, p.facing, p.pose, p.mic_on,
           coalesce(row_to_json(a)::jsonb, '{"mode":"bunny","height_scale":1}'::jsonb) as avatar
      from sbc.map_presence p
      join sbc.employees e on e.emp_id = p.emp_id
      left join sbc.room_avatars a on a.emp_id = p.emp_id
     where p.map_id = v_map and p.server = p_server and p.emp_id <> v_emp
       and p.seen_at > now() - interval '25 seconds'
       and (p.x - v_x) * (p.x - v_x) + (p.y - v_y) * (p.y - v_y) <= 24 * 24
     order by (p.x - v_x) * (p.x - v_x) + (p.y - v_y) * (p.y - v_y)
     limit 40
  ) t;

  -- แชทรอบตัว (รัศมี 30 ม. หรือของตัวเอง) · เข้าใหม่ไม่เห็นข้อความเก่า
  if v_after < 0 then select coalesce(max(id), 0) into v_after from sbc.map_chat where map_id = v_map and server = p_server; end if;
  select coalesce(jsonb_agg(row_to_json(m)::jsonb order by m.id), '[]'::jsonb) into v_msgs from (
    select c.id, c.emp_id, sbc.short_nick(e) as nick, c.body, c.kind, c.created_at
      from sbc.map_chat c join sbc.employees e on e.emp_id = c.emp_id
     where c.map_id = v_map and c.server = p_server and c.id > v_after
       and (c.emp_id = v_emp or (c.x - v_x) * (c.x - v_x) + (c.y - v_y) * (c.y - v_y) <= 30 * 30)
     order by c.id limit 40
  ) m;

  -- ท่าคู่: คำขอถึงฉัน/ของฉัน + ที่รับแล้วในเซิร์ฟเวอร์นี้ (15 วิ)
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
         or (a.status = 'accepted' and a.answered_at > now() - interval '15 seconds'))
  ) t;

  -- รายชื่อทั้งเซิร์ฟเวอร์ (ชื่อเล่นสั้น ๆ) — ขอเป็นระยะ
  if coalesce(p_roster, false) then
    select coalesce(jsonb_agg(jsonb_build_object('emp_id', p.emp_id, 'nick', sbc.short_nick(e), 'x', round(p.x::numeric, 1), 'y', round(p.y::numeric, 1)) order by sbc.short_nick(e)), '[]'::jsonb)
      into v_roster
      from sbc.map_presence p join sbc.employees e on e.emp_id = p.emp_id
     where p.map_id = v_map and p.server = p_server and p.seen_at > now() - interval '25 seconds';
  end if;

  return sbc.ok(jsonb_build_object('count', v_cnt, 'cap', 100, 'people', v_people, 'msgs', v_msgs,
    'chat_cursor', v_after, 'actions', v_acts, 'roster', v_roster));
end $$;

-- ── แชทแมพ ──
create or replace function api.map_chat_send(p_token text, p_map text, p_server int, p_body text, p_kind text default 'chat')
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_p sbc.map_presence%rowtype; v_body text := left(btrim(coalesce(p_body, '')), 200); v_id bigint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into v_p from sbc.map_presence where emp_id = v_emp and map_id = coalesce(nullif(btrim(p_map), ''), 'sb_factory') and server = p_server;
  if not found then return sbc.err('E_NOT_JOINED'); end if;
  if v_body = '' then return sbc.err('E_INVALID'); end if;
  insert into sbc.map_chat (map_id, server, emp_id, body, kind, x, y)
  values (v_p.map_id, v_p.server, v_emp, v_body, case when p_kind in ('chat', 'sticker', 'emote') then p_kind else 'chat' end, v_p.x, v_p.y)
  returning id into v_id;
  delete from sbc.map_chat where created_at < now() - interval '2 minutes';
  return sbc.ok(jsonb_build_object('id', v_id));
end $$;

-- ── ท่าคู่ในแมพ ──
create or replace function api.map_action_request(p_token text, p_to text, p_kind text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_me sbc.map_presence%rowtype; v_to text := btrim(coalesce(p_to, '')); v_kind text := lower(btrim(coalesce(p_kind, ''))); v_id bigint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if v_kind not in ('wave', 'fistbump', 'highfive', 'handshake', 'hug', 'kiss', 'dance', 'bow') or v_to = v_emp then return sbc.err('E_INVALID'); end if;
  select * into v_me from sbc.map_presence where emp_id = v_emp and seen_at > now() - interval '25 seconds';
  if not found or not exists (select 1 from sbc.map_presence where emp_id = v_to and map_id = v_me.map_id and server = v_me.server and seen_at > now() - interval '25 seconds') then
    return sbc.err('E_NOT_HERE');
  end if;
  perform pg_advisory_xact_lock(hashtext('map_action:' || v_emp));
  if exists (select 1 from sbc.map_actions where from_emp = v_emp and status = 'pending' and expires_at > now()) then return sbc.err('E_BUSY'); end if;
  if exists (select 1 from sbc.map_actions where from_emp = v_emp and created_at > now() - interval '3 seconds') then return sbc.err('E_COOLDOWN'); end if;
  if exists (select 1 from sbc.map_actions where status = 'accepted' and answered_at > now() - interval '8 seconds'
              and (from_emp in (v_emp, v_to) or to_emp in (v_emp, v_to))) then return sbc.err('E_BUSY'); end if;
  insert into sbc.map_actions (map_id, server, from_emp, to_emp, kind) values (v_me.map_id, v_me.server, v_emp, v_to, v_kind) returning id into v_id;
  return sbc.ok(jsonb_build_object('id', v_id, 'left_ms', 5000));
end $$;

create or replace function api.map_action_respond(p_token text, p_id bigint, p_accept boolean)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_a sbc.map_actions%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into v_a from sbc.map_actions where id = p_id for update;
  if not found or v_a.to_emp <> v_emp then return sbc.err('E_NOT_FOUND'); end if;
  if v_a.status <> 'pending' or v_a.expires_at <= now() then return sbc.err('E_EXPIRED'); end if;
  update sbc.map_actions set status = case when coalesce(p_accept, false) then 'accepted' else 'declined' end, answered_at = now() where id = p_id;
  return sbc.ok(jsonb_build_object('id', p_id, 'accepted', coalesce(p_accept, false)));
end $$;

grant execute on function api.map_servers(text, text) to anon, authenticated, service_role;
grant execute on function api.map_join(text, text, int, numeric, numeric) to anon, authenticated, service_role;
grant execute on function api.map_leave(text) to anon, authenticated, service_role;
grant execute on function api.map_sync(text, text, int, numeric, numeric, smallint, text, boolean, bigint, boolean) to anon, authenticated, service_role;
grant execute on function api.map_chat_send(text, text, int, text, text) to anon, authenticated, service_role;
grant execute on function api.map_action_request(text, text, text) to anon, authenticated, service_role;
grant execute on function api.map_action_respond(text, bigint, boolean) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('122_company_map_servers') on conflict do nothing;
commit;
notify pgrst, 'reload schema';
