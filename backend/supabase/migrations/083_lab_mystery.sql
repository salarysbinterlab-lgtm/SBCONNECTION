-- =====================================================================
-- 083_lab_mystery.sql — 🕵️ Lab Mystery (LM Phase 5: Deep Engine & Leaderboard)
--   · เล่นเพื่อความสนุกเท่านั้น (ไม่แจกแต้มบริษัท 0 pts)
--   · ระบบห้องจริง 1–10 คน + เติมบอทอัจฉริยะ + Waiting Room 3D + เลือกสีชุด
--   · กระดานอันดับในเกม: 🕵️ สายลับจอมป่วน (ยอด Freeze มากสุด) · 🏆 ชนะรวม · 🧪 ภารกิจรวม
-- =====================================================================

create table if not exists sbc.lm_games (
  id          bigint generated always as identity primary key,
  code        text not null unique,
  host        text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  status      text not null default 'wait' check (status in ('wait', 'play', 'done')),
  max_players int  not null default 6 check (max_players between 4 and 10),
  impostors   int  not null default 1 check (impostors between 1 and 2),
  fill_bots   boolean not null default true,
  winner      text check (winner in ('crew', 'imp')),
  created_at  timestamptz not null default now(),
  started_at  timestamptz,
  ended_at    timestamptz
);
create index if not exists ix_lm_games_status on sbc.lm_games (status, created_at desc);

create table if not exists sbc.lm_players (
  game_id    bigint not null references sbc.lm_games(id) on delete cascade,
  slot       int    not null,
  emp_id     text   references sbc.employees(emp_id) on update cascade on delete cascade,
  name       text   not null,
  is_bot     boolean not null default false,
  color      text   not null default '#00c3b3',
  role       text   not null default 'crew' check (role in ('crew', 'imp')),
  alive      boolean not null default true,
  x          int    not null default 1000,
  y          int    not null default 640,
  freezes    int    not null default 0,
  tasks_done int    not null default 0,
  joined_at  timestamptz not null default now(),
  primary key (game_id, slot)
);
create index if not exists ix_lm_players_emp on sbc.lm_players (emp_id, game_id);

create table if not exists sbc.lm_stats (
  emp_id     text primary key references sbc.employees(emp_id) on update cascade on delete cascade,
  games      int  not null default 0,
  wins       int  not null default 0,
  imp_wins   int  not null default 0,
  crew_wins  int  not null default 0,
  freezes    int  not null default 0,
  tasks_done int  not null default 0,
  updated_at timestamptz not null default now()
);

-- Helper: สุ่มรหัสห้อง 5 ตัวอักษรไม่ซ้ำ
create or replace function sbc.lm_gen_code()
returns text language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; out text; i int;
begin
  loop
    out := '';
    for i in 1..5 loop
      out := out || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from sbc.lm_games where code = out);
  end loop;
  return out;
end $$;

-- ── 1) ล็อบบี้ + ห้องที่เปิดรอ + กระดานอันดับสายลับจอมป่วน ──────────────────────────
create or replace function api.lm_lobby(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_mine bigint; v_rooms jsonb; v_imp jsonb; v_wins jsonb; v_tasks jsonb; v_me jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  select g.id into v_mine
    from sbc.lm_games g join sbc.lm_players p on p.game_id = g.id
   where p.emp_id = v_emp and g.status in ('wait', 'play')
     and g.created_at > now() - interval '2 hours'
   order by g.id desc limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id, 'code', g.code, 'host', sbc.display_name(e),
    'maxp', g.max_players, 'imp', g.impostors, 'bots', g.fill_bots,
    'n', (select count(*)::int from sbc.lm_players p where p.game_id = g.id and not p.is_bot)
  ) order by g.id desc), '[]'::jsonb) into v_rooms
  from sbc.lm_games g join sbc.employees e on e.emp_id = g.host
  where g.status = 'wait' and g.created_at > now() - interval '30 minutes';

  -- อันดับสายลับจอมป่วน (ยอด Freeze/ฆ่ามากสุด)
  select coalesce(jsonb_agg(jsonb_build_object(
    'emp_id', s.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96),
    'freezes', s.freezes, 'imp_wins', s.imp_wins, 'games', s.games, 'me', s.emp_id = v_emp
  ) order by s.freezes desc, s.imp_wins desc), '[]'::jsonb) into v_imp
  from (select * from sbc.lm_stats where freezes > 0 order by freezes desc, imp_wins desc limit 15) s
  join sbc.employees e on e.emp_id = s.emp_id;

  -- อันดับชนะรวม
  select coalesce(jsonb_agg(jsonb_build_object(
    'emp_id', s.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96),
    'wins', s.wins, 'games', s.games, 'me', s.emp_id = v_emp
  ) order by s.wins desc, s.games asc), '[]'::jsonb) into v_wins
  from (select * from sbc.lm_stats where wins > 0 order by wins desc, games asc limit 15) s
  join sbc.employees e on e.emp_id = s.emp_id;

  -- อันดับทำภารกิจรวม
  select coalesce(jsonb_agg(jsonb_build_object(
    'emp_id', s.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96),
    'tasks_done', s.tasks_done, 'games', s.games, 'me', s.emp_id = v_emp
  ) order by s.tasks_done desc), '[]'::jsonb) into v_tasks
  from (select * from sbc.lm_stats where tasks_done > 0 order by tasks_done desc limit 15) s
  join sbc.employees e on e.emp_id = s.emp_id;

  select jsonb_build_object('games', games, 'wins', wins, 'freezes', freezes, 'tasks_done', tasks_done)
    into v_me from sbc.lm_stats where emp_id = v_emp;

  return sbc.ok(jsonb_build_object(
    'mine', v_mine,
    'rooms', v_rooms,
    'me', coalesce(v_me, jsonb_build_object('games', 0, 'wins', 0, 'freezes', 0, 'tasks_done', 0)),
    'board', jsonb_build_object('top_imp', v_imp, 'top_wins', v_wins, 'top_tasks', v_tasks)
  ));
end $$;

-- ── 2) สร้างห้อง 3D ใหม่ ────────────────────────────────────────────────────────────
create or replace function api.lm_create(
  p_token text,
  p_max   int default 6,
  p_imp   int default 1,
  p_bots  boolean default true,
  p_color text default '#00c3b3'
) returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_nm text; v_id bigint; v_code text; v_max int; v_imp int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  v_max := least(10, greatest(4, coalesce(p_max, 6)));
  v_imp := case when v_max >= 8 and coalesce(p_imp, 1) >= 2 then 2 else 1 end;
  v_code := sbc.lm_gen_code();
  select sbc.display_name(e) into v_nm from sbc.employees e where e.emp_id = v_emp;

  insert into sbc.lm_games (code, host, max_players, impostors, fill_bots)
  values (v_code, v_emp, v_max, v_imp, coalesce(p_bots, true)) returning id into v_id;

  insert into sbc.lm_players (game_id, slot, emp_id, name, is_bot, color)
  values (v_id, 1, v_emp, coalesce(v_nm, v_emp), false, coalesce(nullif(p_color, ''), '#00c3b3'));

  return sbc.ok(jsonb_build_object('id', v_id, 'code', v_code));
end $$;

-- ── 3) เข้าห้องด้วยรหัส ────────────────────────────────────────────────────────────
create or replace function api.lm_join(p_token text, p_code text, p_color text default '#0ea5e9')
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.lm_games%rowtype; v_nm text; v_slot int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.lm_games where code = upper(btrim(coalesce(p_code, ''))) and status = 'wait';
  if not found then return sbc.err('E_NOT_FOUND'); end if;

  if exists (select 1 from sbc.lm_players where game_id = g.id and emp_id = v_emp) then
    return sbc.ok(jsonb_build_object('id', g.id, 'code', g.code));
  end if;

  select coalesce(max(slot), 0) + 1 into v_slot from sbc.lm_players where game_id = g.id and not is_bot;
  if v_slot > g.max_players then return sbc.err('E_FULL'); end if;
  select sbc.display_name(e) into v_nm from sbc.employees e where e.emp_id = v_emp;

  insert into sbc.lm_players (game_id, slot, emp_id, name, is_bot, color)
  values (g.id, v_slot, v_emp, coalesce(v_nm, v_emp), false, coalesce(nullif(p_color, ''), '#0ea5e9'));

  return sbc.ok(jsonb_build_object('id', g.id, 'code', g.code));
end $$;

-- ── 4) เปลี่ยนสีชุดในห้องรอ 3D ───────────────────────────────────────────────────────
create or replace function api.lm_color(p_token text, p_game bigint, p_color text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  update sbc.lm_players set color = coalesce(nullif(p_color, ''), '#00c3b3')
   where game_id = p_game and emp_id = v_emp;
  return sbc.ok(jsonb_build_object('ok', true));
end $$;

-- ── 5) เจ้าของห้องกดเริ่มเกม (เติมบอท + สุ่มบทบาท) ─────────────────────────────────────
create or replace function api.lm_begin(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.lm_games%rowtype; v_cnt int; i int;
        bot_cols text[] := array['#0ea5e9','#8b5cf6','#f59e0b','#f43f5e','#22c55e','#f97316','#ec4899','#6366f1','#e2e8f0','#00c3b3'];
        bot_names text[] := array['น้องมิ้นต์ (Bot)','น้องบีม (Bot)','น้องฟ้า (Bot)','น้องเจ (Bot)','น้องพลอย (Bot)','น้องเกม (Bot)','น้องน้ำ (Bot)','น้องปอนด์ (Bot)','น้องออม (Bot)'];
        v_slot int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.lm_games where id = p_game and status = 'wait' for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if g.host <> v_emp then return sbc.err('E_FORBIDDEN'); end if;

  select count(*)::int into v_cnt from sbc.lm_players where game_id = g.id;
  if g.fill_bots and v_cnt < g.max_players then
    for i in (v_cnt + 1)..g.max_players loop
      insert into sbc.lm_players (game_id, slot, emp_id, name, is_bot, color)
      values (g.id, i, null, bot_names[1 + ((i - 1) % array_length(bot_names, 1))], true, bot_cols[1 + ((i - 1) % array_length(bot_cols, 1))])
      on conflict do nothing;
    end loop;
  end if;

  select count(*)::int into v_cnt from sbc.lm_players where game_id = g.id;
  if v_cnt < 4 then return sbc.err('E_INVALID'); end if;

  update sbc.lm_players set role = 'crew', alive = true where game_id = g.id;
  -- สุ่มสายลับตามจำนวน g.impostors
  for v_slot in select slot from sbc.lm_players where game_id = g.id order by random() limit g.impostors loop
    update sbc.lm_players set role = 'imp' where game_id = g.id and slot = v_slot;
  end loop;

  update sbc.lm_games set status = 'play', started_at = now() where id = g.id;
  return api.lm_state(p_token, g.id);
end $$;

-- ── 6) ดึงสถานะห้อง & ผู้เล่น ───────────────────────────────────────────────────────
create or replace function api.lm_state(p_token text, p_game bigint)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.lm_games%rowtype; v_my_role text; v_ps jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.lm_games where id = p_game;
  if not found then return sbc.err('E_NOT_FOUND'); end if;

  select role into v_my_role from sbc.lm_players where game_id = g.id and emp_id = v_emp;

  select coalesce(jsonb_agg(jsonb_build_object(
    'slot', p.slot, 'emp_id', p.emp_id, 'name', p.name, 'is_bot', p.is_bot,
    'avatar', case when p.emp_id is not null then sbc.file_url(e.avatar_file, 96) else null end,
    'color', p.color, 'alive', p.alive, 'x', p.x, 'y', p.y,
    'me', p.emp_id = v_emp, 'host', p.emp_id = g.host,
    'role', case when g.status = 'done' or p.emp_id = v_emp or v_my_role = 'imp' then p.role else 'crew' end
  ) order by p.slot), '[]'::jsonb) into v_ps
  from sbc.lm_players p left join sbc.employees e on e.emp_id = p.emp_id
  where p.game_id = g.id;

  return sbc.ok(jsonb_build_object(
    'id', g.id, 'code', g.code, 'status', g.status, 'host', g.host, 'is_host', g.host = v_emp,
    'maxp', g.max_players, 'imp', g.impostors, 'bots', g.fill_bots, 'winner', g.winner,
    'my_role', coalesce(v_my_role, 'crew'), 'players', v_ps
  ));
end $$;

-- ── 7) ซิงก์ตำแหน่งเดินผู้เล่นจริง ────────────────────────────────────────────────────
create or replace function api.lm_sync(p_token text, p_game bigint, p_x int, p_y int)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  update sbc.lm_players set x = least(2000, greatest(0, coalesce(p_x, 1000))), y = least(1300, greatest(0, coalesce(p_y, 640)))
   where game_id = p_game and emp_id = v_emp;
  return sbc.ok(jsonb_build_object('ok', true));
end $$;

-- ── 8) จบเกม + บันทึกสถิติ (ไม่แจกแต้มบริษัท 0 pts · เก็บอันดับสายลับจอมป่วน/ชนะ/ภารกิจ) ──
create or replace function api.lm_finish(
  p_token   text,
  p_game    bigint,
  p_winner  text,
  p_freezes int default 0,
  p_tasks   int default 0
) returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.lm_games%rowtype; v_role text; v_win boolean; v_fr int; v_tk int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if p_winner not in ('crew', 'imp') then return sbc.err('E_INVALID'); end if;
  select * into g from sbc.lm_games where id = p_game for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;

  select role into v_role from sbc.lm_players where game_id = g.id and emp_id = v_emp;
  if v_role is null then return sbc.err('E_FORBIDDEN'); end if;

  v_fr := least(10, greatest(0, coalesce(p_freezes, 0)));
  v_tk := least(10, greatest(0, coalesce(p_tasks, 0)));
  v_win := (v_role = p_winner);

  if g.status <> 'done' then
    update sbc.lm_games set status = 'done', winner = p_winner, ended_at = now() where id = g.id;
  end if;

  -- บันทึกสถิติเฉพาะในเกม (ไม่มีการเรียก add_points — 0 แต้มบริษัทตามกติกา)
  insert into sbc.lm_stats (emp_id, games, wins, imp_wins, crew_wins, freezes, tasks_done, updated_at)
  values (v_emp, 1, case when v_win then 1 else 0 end,
          case when v_win and v_role = 'imp' then 1 else 0 end,
          case when v_win and v_role = 'crew' then 1 else 0 end,
          case when v_role = 'imp' then v_fr else 0 end,
          case when v_role = 'crew' then v_tk else 0 end, now())
  on conflict (emp_id) do update set
    games      = sbc.lm_stats.games + 1,
    wins       = sbc.lm_stats.wins + excluded.wins,
    imp_wins   = sbc.lm_stats.imp_wins + excluded.imp_wins,
    crew_wins  = sbc.lm_stats.crew_wins + excluded.crew_wins,
    freezes    = sbc.lm_stats.freezes + excluded.freezes,
    tasks_done = sbc.lm_stats.tasks_done + excluded.tasks_done,
    updated_at = now();

  return sbc.ok(jsonb_build_object('saved', true, 'winner', p_winner, 'win', v_win));
end $$;

-- ── 9) ออกจากห้อง ───────────────────────────────────────────────────────────────────
create or replace function api.lm_quit(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.lm_games%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.lm_games where id = p_game;
  if not found then return sbc.ok(jsonb_build_object('ok', true)); end if;
  if g.status = 'wait' then
    if g.host = v_emp then delete from sbc.lm_games where id = g.id;
    else delete from sbc.lm_players where game_id = g.id and emp_id = v_emp; end if;
  elsif g.host = v_emp then
    update sbc.lm_games set status = 'done', ended_at = now() where id = g.id;
  end if;
  return sbc.ok(jsonb_build_object('ok', true));
end $$;
