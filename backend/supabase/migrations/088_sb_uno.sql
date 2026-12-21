-- =====================================================================
-- 088_sb_uno.sql — 🃏 SB UNO 3D/4D (Phase 1: Tables, Room Stability & Leaderboard)
--   · เล่นสนุก 0 แต้มบริษัท (ไม่เรียก add_points) + ทำเนียบแชมป์ SB UNO ในเกม
--   · กฎเสถียร 1 คน 1 ห้อง (sbc.uno_leave_all) + ออกห้อง = ยุบห้องทันที
--   · Server-Authoritative: ไพ่ในมือผู้เล่นเก็บฝั่ง DB เท่านั้น (uno_state ส่งเฉพาะ count ของเพื่อน กันโกง 100%)
-- =====================================================================

create table if not exists sbc.uno_games (
  id                bigint generated always as identity primary key,
  code              text not null unique,
  host              text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  status            text not null default 'wait' check (status in ('wait', 'play', 'done')),
  max_players       int  not null default 4 check (max_players between 2 and 6),
  fill_bots         boolean not null default true,
  rule_stack        boolean not null default true,   -- 🔥 ทับ +2 / +4 สะสมได้
  rule_70           boolean not null default false,  -- 🔄 เลข 7 สลับมือ / เลข 0 วนมือ
  rule_sb_wild      boolean not null default true,   -- 🧪 การ์ดพิเศษ SB Swap/Shield
  turn_sec          int  not null default 20 check (turn_sec between 10 and 45),
  deck              jsonb not null default '[]'::jsonb,
  discard           jsonb not null default '[]'::jsonb,
  cur_color         text not null default 'm' check (cur_color in ('r', 'y', 'm', 'b')),
  dir               smallint not null default 1 check (dir in (-1, 1)),
  turn_slot         int  not null default 1,
  draw_stack        int  not null default 0,
  pending_challenge jsonb,
  winner_slot       int,
  last_event        jsonb,
  created_at        timestamptz not null default now(),
  started_at        timestamptz,
  turn_at           timestamptz,
  ended_at          timestamptz
);
create index if not exists ix_uno_games_status on sbc.uno_games (status, created_at desc);

create table if not exists sbc.uno_players (
  game_id   bigint not null references sbc.uno_games(id) on delete cascade,
  slot      int    not null,
  emp_id    text   references sbc.employees(emp_id) on update cascade on delete cascade,
  name      text   not null,
  is_bot    boolean not null default false,
  color     text   not null default '#00c3b3',
  hand      jsonb  not null default '[]'::jsonb,
  said_uno  boolean not null default false,
  score     int    not null default 0,
  joined_at timestamptz not null default now(),
  primary key (game_id, slot)
);
create index if not exists ix_uno_players_emp on sbc.uno_players (emp_id, game_id);

create table if not exists sbc.uno_stats (
  emp_id      text primary key references sbc.employees(emp_id) on update cascade on delete cascade,
  games       int  not null default 0,
  wins        int  not null default 0,
  unos_called int  not null default 0,
  plus4_sent  int  not null default 0,
  best_score  int  not null default 0,
  updated_at  timestamptz not null default now()
);

-- Helper: สุ่มรหัสห้อง 5 ตัวไม่ซ้ำ
create or replace function sbc.uno_gen_code()
returns text language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; out text; i int;
begin
  loop
    out := '';
    for i in 1..5 loop
      out := out || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from sbc.uno_games where code = out and status <> 'done');
  end loop;
  return out;
end $$;

-- Helper: ล้างห้องร้างเก่า + ยุบ/ออกจากห้องเดิมของพนักงาน (1 คน = 1 ห้องเท่านั้น!)
create or replace function sbc.uno_leave_all(p_emp text)
returns void language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
begin
  delete from sbc.uno_games where status = 'wait' and created_at < now() - interval '30 minutes';
  update sbc.uno_games set status = 'done', ended_at = now()
   where status = 'play' and coalesce(started_at, created_at) < now() - interval '2 hours';

  delete from sbc.uno_games where host = p_emp and status = 'wait';
  update sbc.uno_games set status = 'done', ended_at = now() where host = p_emp and status = 'play';
  delete from sbc.uno_players p
   using sbc.uno_games g
   where p.game_id = g.id and p.emp_id = p_emp and g.status in ('wait', 'play');

  delete from sbc.uno_games g
   where g.status = 'wait'
     and not exists (select 1 from sbc.uno_players p where p.game_id = g.id and not p.is_bot);
  update sbc.uno_games g set status = 'done', ended_at = now()
   where g.status = 'play'
     and not exists (select 1 from sbc.uno_players p where p.game_id = g.id and not p.is_bot);
end $$;

-- ── 1) ล็อบบี้ SB UNO: ห้องเปิดรอ + ห้องค้างของฉัน + ทำเนียบแชมป์ (0 แต้มบริษัท) ──────────
create or replace function api.uno_lobby(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp   text;
  v_mine  bigint;
  v_rooms jsonb;
  v_wins  jsonb;
  v_p4    jsonb;
  v_unos  jsonb;
  v_me    jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  select g.id into v_mine
    from sbc.uno_games g join sbc.uno_players p on p.game_id = g.id
   where p.emp_id = v_emp and g.status in ('wait', 'play')
   order by g.id desc limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id, 'code', g.code, 'host', sbc.display_name(e),
    'maxp', g.max_players, 'bots', g.fill_bots,
    'stack', g.rule_stack, 'r70', g.rule_70, 'sbw', g.rule_sb_wild, 'sec', g.turn_sec,
    'n', (select count(*)::int from sbc.uno_players p where p.game_id = g.id and not p.is_bot)
  ) order by g.id desc), '[]'::jsonb) into v_rooms
  from sbc.uno_games g join sbc.employees e on e.emp_id = g.host
  where g.status = 'wait' and g.created_at > now() - interval '30 minutes';

  select coalesce(jsonb_agg(jsonb_build_object(
    'emp_id', s.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96),
    'wins', s.wins, 'games', s.games, 'best_score', s.best_score, 'me', s.emp_id = v_emp
  ) order by s.wins desc, s.best_score desc), '[]'::jsonb) into v_wins
  from (select * from sbc.uno_stats where wins > 0 order by wins desc, best_score desc limit 15) s
  join sbc.employees e on e.emp_id = s.emp_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'emp_id', s.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96),
    'plus4_sent', s.plus4_sent, 'games', s.games, 'wins', s.wins, 'me', s.emp_id = v_emp
  ) order by s.plus4_sent desc), '[]'::jsonb) into v_p4
  from (select * from sbc.uno_stats where plus4_sent > 0 order by plus4_sent desc limit 15) s
  join sbc.employees e on e.emp_id = s.emp_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'emp_id', s.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96),
    'unos_called', s.unos_called, 'games', s.games, 'wins', s.wins, 'me', s.emp_id = v_emp
  ) order by s.unos_called desc), '[]'::jsonb) into v_unos
  from (select * from sbc.uno_stats where unos_called > 0 order by unos_called desc limit 15) s
  join sbc.employees e on e.emp_id = s.emp_id;

  select jsonb_build_object('games', games, 'wins', wins, 'unos_called', unos_called, 'plus4_sent', plus4_sent, 'best_score', best_score)
    into v_me from sbc.uno_stats where emp_id = v_emp;

  return sbc.ok(jsonb_build_object(
    'mine', v_mine,
    'rooms', v_rooms,
    'me', coalesce(v_me, jsonb_build_object('games', 0, 'wins', 0, 'unos_called', 0, 'plus4_sent', 0, 'best_score', 0)),
    'board', jsonb_build_object('top_wins', v_wins, 'top_plus4', v_p4, 'top_unos', v_unos)
  ));
end $$;

-- ── 2) สร้างห้อง SB UNO 3D ใหม่ (1 คน 1 ห้อง ยุบห้องเก่าอัตโนมัติ) ──────────────────────
create or replace function api.uno_create(
  p_token   text,
  p_max     int     default 4,
  p_bots    boolean default true,
  p_stack   boolean default true,
  p_r70     boolean default false,
  p_sb_wild boolean default true,
  p_sec     int     default 20
) returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_nm text; v_id bigint; v_code text; v_max int; v_sec int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  perform sbc.uno_leave_all(v_emp);

  v_max := least(6, greatest(2, coalesce(p_max, 4)));
  v_sec := least(45, greatest(10, coalesce(p_sec, 20)));
  v_code := sbc.uno_gen_code();
  select sbc.display_name(e) into v_nm from sbc.employees e where e.emp_id = v_emp;

  insert into sbc.uno_games (code, host, max_players, fill_bots, rule_stack, rule_70, rule_sb_wild, turn_sec)
  values (v_code, v_emp, v_max, coalesce(p_bots, true), coalesce(p_stack, true), coalesce(p_r70, false), coalesce(p_sb_wild, true), v_sec)
  returning id into v_id;

  insert into sbc.uno_players (game_id, slot, emp_id, name, is_bot, color)
  values (v_id, 1, v_emp, coalesce(v_nm, v_emp), false, '#00c3b3');

  return sbc.ok(jsonb_build_object('id', v_id, 'code', v_code));
end $$;

-- ── 3) เข้าร่วมห้องด้วยรหัส 5 ตัว (ออกจากห้องเก่าก่อน + แจกสีไม่ซ้ำ) ────────────────────
create or replace function api.uno_join(p_token text, p_code text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp  text;
  g      sbc.uno_games%rowtype;
  v_slot int;
  v_nm   text;
  v_col  text := '#0ea5e9';
  v_pal  text[] := array['#00c3b3','#f43f5e','#f59e0b','#0ea5e9','#8b5cf6','#22c55e'];
  c      text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.uno_games where code = upper(btrim(coalesce(p_code, ''))) and status = 'wait' for update;
  if not found then return sbc.err('E_NOT_FOUND', 'ไม่พบห้องนี้ หรือห้องเริ่ม/ยุบไปแล้ว'); end if;

  if exists (select 1 from sbc.uno_players where game_id = g.id and emp_id = v_emp) then
    return sbc.ok(jsonb_build_object('id', g.id, 'code', g.code));
  end if;

  perform sbc.uno_leave_all(v_emp);
  select * into g from sbc.uno_games where id = g.id and status = 'wait' for update;
  if not found then return sbc.err('E_NOT_FOUND', 'ห้องนี้ถูกยุบไปแล้ว'); end if;

  select coalesce(max(slot), 0) + 1 into v_slot from sbc.uno_players where game_id = g.id and not is_bot;
  if v_slot > g.max_players then return sbc.err('E_FULL', 'ห้องเต็มแล้ว'); end if;
  select sbc.display_name(e) into v_nm from sbc.employees e where e.emp_id = v_emp;

  foreach c in array v_pal loop
    if not exists (select 1 from sbc.uno_players where game_id = g.id and lower(color) = lower(c)) then
      v_col := c; exit;
    end if;
  end loop;

  insert into sbc.uno_players (game_id, slot, emp_id, name, is_bot, color)
  values (g.id, v_slot, v_emp, coalesce(v_nm, v_emp), false, v_col);

  return sbc.ok(jsonb_build_object('id', g.id, 'code', g.code));
end $$;

-- ── 4) ออกจากห้อง → ยุบห้องทันทีถ้าเป็นเจ้าของห้อง หรือไม่เหลือคนจริง ───────────────────
create or replace function api.uno_quit(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.uno_games%rowtype; v_left int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.uno_games where id = p_game for update;
  if not found then return sbc.ok(jsonb_build_object('ok', true, 'dissolved', true)); end if;

  if g.host = v_emp then
    if g.status = 'wait' then delete from sbc.uno_games where id = g.id;
    else update sbc.uno_games set status = 'done', ended_at = now() where id = g.id; end if;
    return sbc.ok(jsonb_build_object('ok', true, 'dissolved', true));
  end if;

  delete from sbc.uno_players where game_id = g.id and emp_id = v_emp;
  select count(*)::int into v_left from sbc.uno_players where game_id = g.id and not is_bot;
  if v_left = 0 then
    if g.status = 'wait' then delete from sbc.uno_games where id = g.id;
    else update sbc.uno_games set status = 'done', ended_at = now() where id = g.id; end if;
    return sbc.ok(jsonb_build_object('ok', true, 'dissolved', true));
  end if;

  return sbc.ok(jsonb_build_object('ok', true, 'dissolved', false));
end $$;

-- ── 5) อ่านสถานะห้องสด (ซ่อนไพ่ในมือเพื่อน 100% · ส่งเฉพาะ my_hand ของตัวเอง) ─────────
create or replace function api.uno_state(p_token text, p_game bigint)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp  text;
  g      sbc.uno_games%rowtype;
  v_me   sbc.uno_players%rowtype;
  v_pl   jsonb;
  v_top  jsonb;
  v_left int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.uno_games where id = p_game;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  select * into v_me from sbc.uno_players where game_id = g.id and emp_id = v_emp;

  select coalesce(jsonb_agg(jsonb_build_object(
    'slot', p.slot,
    'emp_id', p.emp_id,
    'name', p.name,
    'avatar', sbc.file_url(e.avatar_file, 96),
    'bot', p.is_bot,
    'me', p.emp_id = v_emp,
    'color', p.color,
    'count', jsonb_array_length(p.hand),
    'said_uno', p.said_uno,
    'score', p.score
  ) order by p.slot), '[]'::jsonb)
    into v_pl
    from sbc.uno_players p
    left join sbc.employees e on e.emp_id = p.emp_id
   where p.game_id = g.id;

  v_top := case when jsonb_array_length(g.discard) > 0
                then g.discard -> (jsonb_array_length(g.discard) - 1)
                else null end;
  v_left := greatest(0, g.turn_sec - coalesce(extract(epoch from (now() - g.turn_at))::int, 0));

  return sbc.ok(jsonb_build_object(
    'game', jsonb_build_object(
      'id', g.id, 'code', g.code, 'host', g.host, 'status', g.status,
      'maxp', g.max_players, 'bots', g.fill_bots,
      'stack', g.rule_stack, 'r70', g.rule_70, 'sbw', g.rule_sb_wild,
      'sec', g.turn_sec, 'turn_left', v_left,
      'cur_color', g.cur_color, 'dir', g.dir, 'turn_slot', g.turn_slot,
      'draw_stack', g.draw_stack, 'deck_count', jsonb_array_length(g.deck),
      'top', v_top, 'challenge', g.pending_challenge, 'winner_slot', g.winner_slot, 'last_event', g.last_event
    ),
    'my_slot', v_me.slot,
    'my_hand', coalesce(v_me.hand, '[]'::jsonb),
    'players', v_pl
  ));
end $$;
