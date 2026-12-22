-- =====================================================================
-- 106_game_hub_phase1.sql — 🏟️ Game Hub Phase 1: SB Game Center ตารางห้องรวมส่วนกลาง
--   1. เพิ่ม room_title / room_pin บน sbc.mg_games, sbc.uno_games, sbc.lm_games
--   2. เพิ่ม sbc.cg_open_rooms (ห้องรอสาธารณะ/ใส่รหัสสำหรับกระต่ายปาแครอท 1v1)
--   3. เพิ่ม sbc.gc_sweep_rooms() กวาดห้องร้าง/ห้องผีข้ามทุกเกมอัตโนมัติ
--   4. เพิ่ม api.gc_room_browser(p_token, p_game) ดึงตารางห้องรวมทั้ง 4 เกมใน 1 RPC
--   5. เพิ่ม api.gc_quick_create(p_token, p_game, p_title, p_pin) สร้างห้อง 1 คลิกจาก Game Center
--   6. เพิ่ม api.gc_join_by_code(p_token, p_code, p_pin) เข้าร่วมด้วยรหัส + ตรวจ PIN ข้ามทุกเกม
--   7. เพิ่ม api.cg_room_state / api.cg_room_quit สำหรับหน้าห้องรอกระต่ายปาแครอท
-- =====================================================================

alter table sbc.mg_games  add column if not exists room_title text;
alter table sbc.mg_games  add column if not exists room_pin   text;
alter table sbc.uno_games add column if not exists room_title text;
alter table sbc.uno_games add column if not exists room_pin   text;
alter table sbc.lm_games  add column if not exists room_title text;
alter table sbc.lm_games  add column if not exists room_pin   text;

create table if not exists sbc.cg_open_rooms (
  id         bigint generated always as identity primary key,
  code       text not null unique,
  host       text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  room_title text,
  room_pin   text,
  size       int  not null default 0 check (size in (0, 1, 2)),
  status     text not null default 'wait' check (status in ('wait', 'live', 'done')),
  game_id    bigint,
  created_at timestamptz not null default now()
);
create index if not exists ix_cg_open_rooms_status on sbc.cg_open_rooms (status, created_at desc);
revoke all on table sbc.cg_open_rooms from public, anon, authenticated;
grant all on table sbc.cg_open_rooms to service_role;

insert into sbc.messages(code, th, en) values
  ('E_ROOM_PIN',    'รหัสผ่านห้องไม่ถูกต้อง',         'Incorrect room password'),
  ('E_ROOM_FULL',   'ห้องนี้เต็มแล้ว',                 'This room is full'),
  ('E_ROOM_CLOSED', 'ห้องนี้เริ่มเกมไปแล้วหรือถูกยุบแล้ว', 'This room has already started or closed')
on conflict (code) do update set th = excluded.th, en = excluded.en;

-- Helper: สุ่มรหัสห้อง 5 หลักไม่ซ้ำข้ามทุกเกม
create or replace function sbc.gc_gen_code()
returns text language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare chars text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; out text; i int; tries int := 0;
begin
  loop
    tries := tries + 1;
    out := '';
    for i in 1..5 loop
      out := out || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from sbc.mg_games where code = out and status in ('wait', 'live'))
          and not exists (select 1 from sbc.uno_games where code = out and status <> 'done')
          and not exists (select 1 from sbc.lm_games where code = out and status <> 'done')
          and not exists (select 1 from sbc.cg_open_rooms where code = out and status <> 'done');
    if tries > 20 then exit; end if;
  end loop;
  return out;
end $$;

-- Helper: กวาดห้องผี/ห้องร้างที่ค้างเกิน 25 นาที หรือไม่มีคนจริงเหลืออยู่ (ทุกเกม)
create or replace function sbc.gc_sweep_rooms()
returns void language plpgsql volatile set search_path = pg_catalog, sbc as $$
begin
  -- UNO
  delete from sbc.uno_games where status = 'wait' and created_at < now() - interval '25 minutes';
  delete from sbc.uno_games g
   where g.status = 'wait'
     and not exists (select 1 from sbc.uno_players p where p.game_id = g.id and not p.is_bot);
  -- Lab Mystery
  delete from sbc.lm_games where status = 'wait' and created_at < now() - interval '25 minutes';
  delete from sbc.lm_games g
   where g.status = 'wait'
     and not exists (select 1 from sbc.lm_players p where p.game_id = g.id and not p.is_bot);
  -- Mini-Golf
  perform sbc.mg_cleanup_stale();
  update sbc.mg_games g set status = 'done'
   where g.mode = 'room' and g.status = 'wait'
     and (g.created_at < now() - interval '25 minutes'
          or not exists (select 1 from sbc.mg_players p where p.game = g.id and p.left_at is null));
  -- Carrot Open Rooms
  delete from sbc.cg_open_rooms where status = 'wait' and created_at < now() - interval '25 minutes';
  delete from sbc.cg_open_rooms where status = 'live' and created_at < now() - interval '2 hours';
end $$;

-- ── 1) ตารางห้องรวมทุกเกมใน 1 RPC เดียว (api.gc_room_browser) ──────────────────────────
create or replace function api.gc_room_browser(p_token text, p_game text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp    text;
  v_filter text := nullif(lower(btrim(coalesce(p_game, ''))), '');
  v_rooms  jsonb;
  v_online int := 0;
  v_counts jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  perform sbc.gc_sweep_rooms();

  select count(*)::int into v_online
    from sbc.presence p
    join sbc.employees e on e.emp_id = p.emp_id and e.status = 'active'
   where p.seen_at > now() - interval '3 minutes' and p.emp_id <> v_emp;

  with all_rooms as (
    -- 🃏 SB UNO 4D
    select
      'uno'::text as game,
      g.id,
      g.code,
      coalesce(nullif(btrim(g.room_title), ''), 'ห้อง SB UNO 4D') as title,
      g.host as host_id,
      sbc.display_name(e) as host_name,
      sbc.file_url(e.avatar_file, 96) as host_avatar,
      (select count(*)::int from sbc.uno_players p where p.game_id = g.id and not p.is_bot) as n,
      g.max_players as maxp,
      coalesce(nullif(btrim(g.room_pin), ''), '') <> '' as locked,
      case when g.status = 'play' then 'live' else 'wait' end as status,
      exists (select 1 from sbc.uno_players p where p.game_id = g.id and p.emp_id = v_emp) as mine,
      concat_ws(' · ',
        case when g.max_players >= 6 then '🌈 6 สี' else '4 สี' end,
        case when g.fill_bots then '🤖 มีบอท' else 'คนล้วน' end,
        case when g.rule_stack then '🔥 Stack' end,
        g.turn_sec || 'วิ'
      ) as meta,
      'uno/' || g.id::text as route,
      g.created_at
    from sbc.uno_games g
    join sbc.employees e on e.emp_id = g.host
    where g.status = 'wait'
       or (g.status = 'play' and exists (select 1 from sbc.uno_players p where p.game_id = g.id and p.emp_id = v_emp))

    union all

    -- ⛳ มินิกอล์ฟ SB
    select
      'golf'::text as game,
      g.id,
      g.code,
      coalesce(nullif(btrim(g.room_title), ''), 'ห้องมินิกอล์ฟ SB') as title,
      g.host as host_id,
      sbc.display_name(e) as host_name,
      sbc.file_url(e.avatar_file, 96) as host_avatar,
      (select count(*)::int from sbc.mg_players p where p.game = g.id and p.left_at is null) as n,
      g.maxp::int as maxp,
      coalesce(nullif(btrim(g.room_pin), ''), '') <> '' as locked,
      g.status as status,
      exists (select 1 from sbc.mg_players p where p.game = g.id and p.emp = v_emp and p.left_at is null) as mine,
      '🎲 สุ่ม 5 หลุม · ' || coalesce(g.turn_sec, 25) || 'วิ' as meta,
      'golf/' || g.id::text as route,
      g.created_at
    from sbc.mg_games g
    join sbc.employees e on e.emp_id = g.host
    where g.mode = 'room' and g.code is not null
      and (g.status = 'wait'
           or (g.status = 'live' and exists (select 1 from sbc.mg_players p where p.game = g.id and p.emp = v_emp and p.left_at is null)))

    union all

    -- 🕵️ Lab Mystery 3.5D
    select
      'labmystery'::text as game,
      g.id,
      g.code,
      coalesce(nullif(btrim(g.room_title), ''), 'ห้อง Lab Mystery 3D') as title,
      g.host as host_id,
      sbc.display_name(e) as host_name,
      sbc.file_url(e.avatar_file, 96) as host_avatar,
      (select count(*)::int from sbc.lm_players p where p.game_id = g.id and not p.is_bot) as n,
      g.max_players as maxp,
      coalesce(nullif(btrim(g.room_pin), ''), '') <> '' as locked,
      case when g.status = 'play' then 'live' else 'wait' end as status,
      exists (select 1 from sbc.lm_players p where p.game_id = g.id and p.emp_id = v_emp) as mine,
      concat_ws(' · ',
        '🕵️ ' || g.impostors || ' สายลับ',
        case when g.fill_bots then '🤖 มีบอท' else 'คนล้วน' end
      ) as meta,
      'labmystery/' || g.id::text as route,
      g.created_at
    from sbc.lm_games g
    join sbc.employees e on e.emp_id = g.host
    where g.status = 'wait'
       or (g.status = 'play' and exists (select 1 from sbc.lm_players p where p.game_id = g.id and p.emp_id = v_emp))

    union all

    -- 🥕 กระต่ายปาแครอท (ห้องเปิด 1v1 + แมตช์ที่กำลังเล่นของฉัน)
    select
      'carrot'::text as game,
      r.id,
      r.code,
      coalesce(nullif(btrim(r.room_title), ''), 'ห้องปาแครอท 1v1') as title,
      r.host as host_id,
      sbc.display_name(e) as host_name,
      sbc.file_url(e.avatar_file, 96) as host_avatar,
      1 as n,
      2 as maxp,
      coalesce(nullif(btrim(r.room_pin), ''), '') <> '' as locked,
      'wait'::text as status,
      (r.host = v_emp) as mine,
      case r.size when 1 then 'สนามกลาง 🔥' when 2 then 'สนามใหญ่ 🔥' else 'สนามปกติ' end as meta,
      'carrot/wait/' || r.id::text as route,
      r.created_at
    from sbc.cg_open_rooms r
    join sbc.employees e on e.emp_id = r.host
    where r.status = 'wait' and sbc.cg_on()

    union all

    select
      'carrot'::text as game,
      g.id,
      'CG' || g.id::text as code,
      'แมตช์ปาแครอท 1v1 (กำลังแข่ง)' as title,
      g.a as host_id,
      sbc.display_name(e) as host_name,
      sbc.file_url(e.avatar_file, 96) as host_avatar,
      2 as n,
      2 as maxp,
      false as locked,
      'live'::text as status,
      true as mine,
      case coalesce(g.size, 0) when 1 then 'สนามกลาง' when 2 then 'สนามใหญ่' else 'สนามปกติ' end as meta,
      'carrot/' || g.id::text as route,
      g.created_at
    from sbc.cg_games g
    join sbc.employees e on e.emp_id = g.a
    where g.status = 'live' and v_emp in (g.a, g.b)
  )
  select
    jsonb_build_object(
      'all',        count(*)::int,
      'uno',        count(*) filter (where game = 'uno')::int,
      'golf',       count(*) filter (where game = 'golf')::int,
      'labmystery', count(*) filter (where game = 'labmystery')::int,
      'carrot',     count(*) filter (where game = 'carrot')::int
    ),
    coalesce(jsonb_agg(
      jsonb_build_object(
        'game', game, 'id', id, 'code', code, 'title', title,
        'host_id', host_id, 'host_name', host_name, 'host_avatar', host_avatar,
        'n', n, 'maxp', maxp, 'locked', locked, 'status', status,
        'mine', mine, 'meta', meta, 'route', route, 'created_at', created_at
      ) order by mine desc, (status = 'wait') desc, created_at desc
    ) filter (where v_filter is null or game = v_filter), '[]'::jsonb)
  into v_counts, v_rooms
  from all_rooms;

  return sbc.ok(jsonb_build_object(
    'rooms',  coalesce(v_rooms, '[]'::jsonb),
    'counts', coalesce(v_counts, '{"all":0,"uno":0,"golf":0,"labmystery":0,"carrot":0}'::jsonb),
    'online', v_online,
    'carrot_on', sbc.cg_on()
  ));
end $$;

-- ── 2) สร้างห้องด่วนจาก Game Center (เลือกเกม → สร้างทันที → เข้าห้องไปปรับกติกาต่อ) ───────
create or replace function api.gc_quick_create(
  p_token text,
  p_game  text,
  p_title text default null,
  p_pin   text default null
)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp   text;
  v_game  text := lower(btrim(coalesce(p_game, '')));
  v_title text := nullif(left(btrim(coalesce(p_title, '')), 60), '');
  v_pin   text := nullif(left(regexp_replace(coalesce(p_pin, ''), '\s+', '', 'g'), 12), '');
  v_res   jsonb;
  v_id    bigint;
  v_code  text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  if v_game = 'uno' then
    v_res := api.uno_create(p_token, 4, true, true, false, true, 20);
    if coalesce((v_res->>'ok')::boolean, false) is not true then return v_res; end if;
    v_id := (v_res->'data'->>'id')::bigint;
    v_code := v_res->'data'->>'code';
    update sbc.uno_games set room_title = v_title, room_pin = v_pin where id = v_id;
    return sbc.ok(jsonb_build_object('game', 'uno', 'id', v_id, 'code', v_code, 'route', 'uno/' || v_id::text));

  elsif v_game = 'golf' then
    v_res := api.mg_create(p_token, 0::smallint, 4::smallint, 25::smallint);
    if coalesce((v_res->>'ok')::boolean, false) is not true then return v_res; end if;
    v_id := (v_res->'data'->>'id')::bigint;
    v_code := v_res->'data'->>'code';
    update sbc.mg_games set room_title = v_title, room_pin = v_pin where id = v_id;
    return sbc.ok(jsonb_build_object('game', 'golf', 'id', v_id, 'code', v_code, 'route', 'golf/' || v_id::text));

  elsif v_game = 'labmystery' then
    v_res := api.lm_create(p_token, 6, 1, true, '#00c3b3');
    if coalesce((v_res->>'ok')::boolean, false) is not true then return v_res; end if;
    v_id := (v_res->'data'->>'id')::bigint;
    v_code := v_res->'data'->>'code';
    update sbc.lm_games set room_title = v_title, room_pin = v_pin where id = v_id;
    return sbc.ok(jsonb_build_object('game', 'labmystery', 'id', v_id, 'code', v_code, 'route', 'labmystery/' || v_id::text));

  elsif v_game = 'carrot' then
    if not sbc.cg_on() then return sbc.err('E_CG_OFF'); end if;
    perform sbc.cg_sweep_emp(v_emp);
    if exists (select 1 from sbc.cg_games where status = 'live' and v_emp in (a, b)) then
      return sbc.err('E_CG_BUSY');
    end if;
    delete from sbc.cg_open_rooms where host = v_emp and status = 'wait';
    v_code := sbc.gc_gen_code();
    insert into sbc.cg_open_rooms (code, host, room_title, room_pin, size)
    values (v_code, v_emp, v_title, v_pin, 0)
    returning id into v_id;
    return sbc.ok(jsonb_build_object('game', 'carrot', 'id', v_id, 'code', v_code, 'route', 'carrot/wait/' || v_id::text));

  else
    return sbc.err('E_INVALID');
  end if;
end $$;

-- ── 3) เข้าร่วมห้องด้วยรหัส + ตรวจรหัสผ่านห้อง (PIN) อัตโนมัติข้ามทั้ง 4 เกม ──────────────
create or replace function api.gc_join_by_code(
  p_token text,
  p_code  text,
  p_pin   text default null
)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp  text;
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_pin  text := nullif(regexp_replace(coalesce(p_pin, ''), '\s+', '', 'g'), '');
  v_res  jsonb;
  u      sbc.uno_games%rowtype;
  m      sbc.mg_games%rowtype;
  l      sbc.lm_games%rowtype;
  c      sbc.cg_open_rooms%rowtype;
  v_gid  bigint;
  v_first boolean := random() < 0.5;
  v_items text[];
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if v_code = '' then return sbc.err('E_NOT_FOUND'); end if;

  perform sbc.gc_sweep_rooms();

  -- 1) SB UNO 4D
  select * into u from sbc.uno_games where code = v_code and status in ('wait', 'play') limit 1;
  if found then
    if not exists (select 1 from sbc.uno_players where game_id = u.id and emp_id = v_emp) then
      if u.status <> 'wait' then return sbc.err('E_ROOM_CLOSED'); end if;
      if coalesce(u.room_pin, '') <> '' and coalesce(v_pin, '') <> u.room_pin then
        return sbc.err('E_ROOM_PIN');
      end if;
    end if;
    v_res := api.uno_join(p_token, v_code);
    if coalesce((v_res->>'ok')::boolean, false) is not true then return v_res; end if;
    return sbc.ok(jsonb_build_object('game', 'uno', 'id', (v_res->'data'->>'id')::bigint, 'code', v_code, 'route', 'uno/' || (v_res->'data'->>'id')));
  end if;

  -- 2) มินิกอล์ฟ SB
  select * into m from sbc.mg_games where code = v_code and mode = 'room' and status in ('wait', 'live') limit 1;
  if found then
    if not exists (select 1 from sbc.mg_players where game = m.id and emp = v_emp and left_at is null) then
      if m.status <> 'wait' then return sbc.err('E_ROOM_CLOSED'); end if;
      if coalesce(m.room_pin, '') <> '' and coalesce(v_pin, '') <> m.room_pin then
        return sbc.err('E_ROOM_PIN');
      end if;
    end if;
    v_res := api.mg_join(p_token, v_code);
    if coalesce((v_res->>'ok')::boolean, false) is not true then return v_res; end if;
    return sbc.ok(jsonb_build_object('game', 'golf', 'id', (v_res->'data'->>'id')::bigint, 'code', v_code, 'route', 'golf/' || (v_res->'data'->>'id')));
  end if;

  -- 3) Lab Mystery 3.5D
  select * into l from sbc.lm_games where code = v_code and status in ('wait', 'play') limit 1;
  if found then
    if not exists (select 1 from sbc.lm_players where game_id = l.id and emp_id = v_emp) then
      if l.status <> 'wait' then return sbc.err('E_ROOM_CLOSED'); end if;
      if coalesce(l.room_pin, '') <> '' and coalesce(v_pin, '') <> l.room_pin then
        return sbc.err('E_ROOM_PIN');
      end if;
    end if;
    v_res := api.lm_join(p_token, v_code, null);
    if coalesce((v_res->>'ok')::boolean, false) is not true then return v_res; end if;
    return sbc.ok(jsonb_build_object('game', 'labmystery', 'id', (v_res->'data'->>'id')::bigint, 'code', v_code, 'route', 'labmystery/' || (v_res->'data'->>'id')));
  end if;

  -- 4) กระต่ายปาแครอท (ห้องเปิด 1v1)
  select * into c from sbc.cg_open_rooms where code = v_code and status = 'wait' for update;
  if found then
    if c.host = v_emp then
      return sbc.ok(jsonb_build_object('game', 'carrot', 'id', c.id, 'code', c.code, 'route', 'carrot/wait/' || c.id::text));
    end if;
    if coalesce(c.room_pin, '') <> '' and coalesce(v_pin, '') <> c.room_pin then
      return sbc.err('E_ROOM_PIN');
    end if;
    if not sbc.cg_on() then return sbc.err('E_CG_OFF'); end if;
    perform sbc.cg_sweep_emp(v_emp);
    perform sbc.cg_sweep_emp(c.host);
    if exists (select 1 from sbc.cg_games where status = 'live' and (c.host in (a, b) or v_emp in (a, b))) then
      return sbc.err('E_CG_BUSY');
    end if;
    v_items := case when c.size > 0 then array['double', 'logo', 'bottle', 'heal', 'fire']
                    else array['double', 'logo', 'bottle', 'heal'] end;
    insert into sbc.cg_games(a, b, turn, wind, size, items_a, items_b)
    values (c.host, v_emp, case when v_first then 'a' else 'b' end, sbc.cg_wind_for(c.size), c.size, v_items, v_items)
    returning id into v_gid;
    update sbc.cg_open_rooms set status = 'live', game_id = v_gid where id = c.id;
    return sbc.ok(jsonb_build_object('game', 'carrot', 'id', v_gid, 'code', c.code, 'route', 'carrot/' || v_gid::text));
  end if;

  return sbc.err('E_NOT_FOUND');
end $$;

-- ── 4) สถานะห้องรอปาแครอท & ปุ่มออกจากห้องรอ ────────────────────────────────────────────
create or replace function api.cg_room_state(p_token text, p_room_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; c sbc.cg_open_rooms%rowtype; v_host jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into c from sbc.cg_open_rooms where id = p_room_id;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96))
    into v_host from sbc.employees e where e.emp_id = c.host;
  return sbc.ok(jsonb_build_object(
    'id', c.id, 'code', c.code, 'title', coalesce(nullif(btrim(c.room_title), ''), 'ห้องปาแครอท 1v1'),
    'size', c.size, 'locked', coalesce(c.room_pin, '') <> '',
    'pin', case when c.host = v_emp then c.room_pin else null end,
    'status', c.status, 'game_id', c.game_id, 'is_host', c.host = v_emp, 'host', v_host
  ));
end $$;

create or replace function api.cg_room_quit(p_token text, p_room_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  delete from sbc.cg_open_rooms where id = p_room_id and host = v_emp and status = 'wait';
  return sbc.ok(jsonb_build_object('dissolved', true));
end $$;

grant execute on function api.gc_room_browser(text, text) to anon, authenticated, service_role;
grant execute on function api.gc_quick_create(text, text, text, text) to anon, authenticated, service_role;
grant execute on function api.gc_join_by_code(text, text, text) to anon, authenticated, service_role;
grant execute on function api.cg_room_state(text, bigint) to anon, authenticated, service_role;
grant execute on function api.cg_room_quit(text, bigint) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('106_game_hub_phase1') on conflict do nothing;
notify pgrst, 'reload schema';
