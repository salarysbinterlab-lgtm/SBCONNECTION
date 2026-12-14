-- =============================================================================
-- 039_carrot_game.sql — มินิเกม "กระต่ายปาแครอท" (ผู้ใช้สั่ง 2026-12-14 · เฟส 5 · แนวเดียวกับ Cat vs Dog)
-- -----------------------------------------------------------------------------
--   2 คน ผลัดกันปา · กดค้างชาร์จแรง ปล่อยปา · ลมมีผล · โดนหัวแรงกว่าโดนตัว · พลัง 100 หมด = แพ้
--   ไอเทมคนละ 1 ชิ้นต่อเกม: double (ปา 2 ครั้ง) · power (แรง ×1.6) · stink (แครอทเน่า 25 ทุกจุดที่โดน) · heal (+25 พลัง)
--   เล่นได้เฉพาะคนที่ออนไลน์ในแอป · ท้า → อีกฝ่ายรับ/ปฏิเสธ (รอ 90 วิ · คนที่อยู่หน้าเกมเห็นทันที · คนอยู่หน้าอื่นเห็นทาง ping ≤60 วิ)
--   ตาละ 15 วิ (เกิน = ปาไม่ทัน ข้ามตา) · หายเกิน 30 วิ = แพ้ · ฐานคำนวณผลทุกตา (กันโกง) — สูตรเดียวกับ js/views/carrot.js (sim)
--   อันดับในเกมเอง (ชนะ/แพ้/โดน/คะแนน) ไม่ให้แต้มบริษัท ไม่ปนอันดับหลัก · แอดมินเปิด/ปิด games.carrot_enabled (ค่าเริ่ม ปิด)
-- =============================================================================

create table if not exists sbc.cg_lobby (emp_id text primary key references sbc.employees(emp_id) on delete cascade, seen_at timestamptz not null default now());

create table if not exists sbc.cg_invites (
  id bigint generated always as identity primary key,
  from_emp text not null references sbc.employees(emp_id) on delete cascade,
  to_emp   text not null references sbc.employees(emp_id) on delete cascade,
  status   text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  game_id  bigint,
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create index if not exists cg_invites_to_ix on sbc.cg_invites (to_emp, created_at desc) where status = 'pending';
create index if not exists cg_invites_from_ix on sbc.cg_invites (from_emp, created_at desc) where status = 'pending';

create table if not exists sbc.cg_games (
  id bigint generated always as identity primary key,
  a text not null references sbc.employees(emp_id) on delete cascade,     -- ซ้าย
  b text not null references sbc.employees(emp_id) on delete cascade,     -- ขวา
  hp_a int not null default 100, hp_b int not null default 100,
  turn char(1) not null default 'a',
  turn_at timestamptz not null default now(),
  wind int not null default 0,
  items_a text[] not null default array['double', 'power', 'stink', 'heal'],
  items_b text[] not null default array['double', 'power', 'stink', 'heal'],
  extra boolean not null default false,                  -- ไอเทม double: ปาได้อีกครั้ง
  seq int not null default 0,
  last_shot jsonb,
  seen_a timestamptz not null default now(), seen_b timestamptz not null default now(),
  status text not null default 'live' check (status in ('live', 'done')),
  winner text, reason text,
  hits_a int not null default 0, hits_b int not null default 0,
  created_at timestamptz not null default now(), ended_at timestamptz
);
create index if not exists cg_games_live_ix on sbc.cg_games (a, b) where status = 'live';

create table if not exists sbc.cg_stats (
  emp_id text primary key references sbc.employees(emp_id) on delete cascade,
  games int not null default 0, wins int not null default 0, losses int not null default 0, hits int not null default 0,
  streak int not null default 0, best_streak int not null default 0, score int not null default 0,
  updated_at timestamptz not null default now()
);
create index if not exists cg_stats_score_ix on sbc.cg_stats (score desc, wins desc);

alter table sbc.cg_lobby enable row level security;
alter table sbc.cg_invites enable row level security;
alter table sbc.cg_games enable row level security;
alter table sbc.cg_stats enable row level security;

insert into sbc.settings(key, value, description, is_public, level) values
  ('games.carrot_enabled', 'false', 'มินิเกมกระต่ายปาแครอท เปิด/ปิด', true, 'admin'),
  ('games.carrot_turn_sec', '15', 'มินิเกมปาแครอท: เวลาต่อตา (วินาที)', false, 'admin')
on conflict (key) do nothing;

insert into sbc.messages(code, th, en) values
  ('E_CG_OFF',     'มินิเกมปาแครอทยังไม่เปิด', 'The carrot game is not open'),
  ('E_CG_BUSY',    'อีกฝ่ายกำลังเล่นอยู่ หรือมีคำท้าค้างอยู่', 'They are busy or already have a pending challenge'),
  ('E_CG_OFFLINE', 'อีกฝ่ายไม่ได้ออนไลน์อยู่', 'They are not online'),
  ('E_CG_TURN',    'ยังไม่ถึงตาคุณ', 'Not your turn'),
  ('E_CG_GONE',    'คำท้าหมดเวลาหรือถูกยกเลิกแล้ว', 'This challenge expired or was cancelled')
on conflict (code) do update set th = excluded.th, en = excluded.en;

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('CG_INVITE', 'games', 'ท้าแข่งปาแครอท', 'Carrot game challenge', false),
  ('CG_RESULT', 'games', 'จบเกมปาแครอท', 'Carrot game finished', false)
on conflict (code) do nothing;

-- ── ฟิสิกส์ (ต้องตรงกับ sim() ใน carrot.js) ─────────────────────────────────────────
--   สนามกว้าง 1000 · ซ้าย x=110 ขวา x=890 · รั้วกลาง x 482–518 สูง 190 · มุม 52° · v = 320 + 680·power · g = 980 · ลม a = wind·14
create or replace function sbc.cg_sim(p_side char, p_power numeric, p_wind int)
returns jsonb language plpgsql immutable set search_path = pg_catalog as $$
declare x numeric; y numeric := 120; v numeric; vx numeric; vy numeric; dt numeric := 1.0 / 120; t numeric := 0;
        tx numeric; d int; ang numeric := radians(52); pw numeric := least(1, greatest(0, coalesce(p_power, 0)));
begin
  d := case when p_side = 'a' then 1 else -1 end;
  x := case when p_side = 'a' then 110 else 890 end;
  tx := case when p_side = 'a' then 890 else 110 end;
  v := 320 + 680 * pw; vx := v * cos(ang) * d; vy := v * sin(ang);
  while t < 6 loop
    vx := vx + p_wind * 14 * dt; vy := vy - 980 * dt;
    x := x + vx * dt; y := y + vy * dt; t := t + dt;
    if x >= 482 and x <= 518 and y <= 190 then return jsonb_build_object('hit', 'wall', 'x', round(x), 'y', round(y), 't', round(t, 3)); end if;
    if abs(x - tx) <= 32 and y >= 115 and y <= 178 then return jsonb_build_object('hit', 'head', 'x', round(x), 'y', round(y), 't', round(t, 3)); end if;
    if abs(x - tx) <= 38 and y >= 0 and y < 115 then return jsonb_build_object('hit', 'body', 'x', round(x), 'y', round(y), 't', round(t, 3)); end if;
    if y < 0 then return jsonb_build_object('hit', 'ground', 'x', round(x), 'y', 0, 't', round(t, 3)); end if;
    if x < -40 or x > 1040 then return jsonb_build_object('hit', 'out', 'x', round(x), 'y', round(y), 't', round(t, 3)); end if;
  end loop;
  return jsonb_build_object('hit', 'out', 'x', round(x), 'y', round(y), 't', 6);
end $$;

create or replace function sbc.cg_on() returns boolean language sql stable set search_path = pg_catalog, sbc as $$
  select coalesce((sbc.setting('games.carrot_enabled'))::text = 'true', false)
$$;
create or replace function sbc.cg_online(p_emp text) returns boolean language sql stable set search_path = pg_catalog, sbc as $$
  select exists (select 1 from sbc.presence p where p.emp_id = p_emp and p.seen_at > now() - interval '3 minutes')
      or exists (select 1 from sbc.cg_lobby l where l.emp_id = p_emp and l.seen_at > now() - interval '30 seconds')
$$;
create or replace function sbc.cg_card(p_emp text) returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick', coalesce(e.nick_th, e.first_th, e.first_en),
           'avatar', sbc.file_url(e.avatar_file, 96), 'dept_id', e.dept_id, 'dept_code', d.code, 'dept_th', d.name_th, 'dept_en', d.name_en)
    from sbc.employees e left join sbc.departments d on d.id = e.dept_id where e.emp_id = p_emp
$$;

-- จบเกม + อันดับในเกม (ชนะ +10 · โดนเป้า +1 ต่อครั้ง)
create or replace function sbc.cg_finish(p_id bigint, p_winner text, p_reason text)
returns void language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare g sbc.cg_games%rowtype; v_loser text;
begin
  update sbc.cg_games set status = 'done', winner = p_winner, reason = p_reason, ended_at = now(), seq = seq + 1
   where id = p_id and status = 'live' returning * into g;
  if not found then return; end if;
  v_loser := case when g.a = p_winner then g.b else g.a end;
  insert into sbc.cg_stats(emp_id) values (g.a), (g.b) on conflict do nothing;
  update sbc.cg_stats set games = games + 1, wins = wins + 1, streak = streak + 1, best_streak = greatest(best_streak, streak + 1),
         hits = hits + case when emp_id = g.a then g.hits_a else g.hits_b end,
         score = score + 10 + case when emp_id = g.a then g.hits_a else g.hits_b end, updated_at = now()
   where emp_id = p_winner;
  update sbc.cg_stats set games = games + 1, losses = losses + 1, streak = 0,
         hits = hits + case when emp_id = g.a then g.hits_a else g.hits_b end,
         score = score + case when emp_id = g.a then g.hits_a else g.hits_b end, updated_at = now()
   where emp_id = v_loser;
  perform sbc.log_event(p_winner, 'CG_RESULT', 'cg_game', p_id::text, null, jsonb_build_object('win', true, 'reason', p_reason), null, 'app');
  perform sbc.log_event(v_loser, 'CG_RESULT', 'cg_game', p_id::text, null, jsonb_build_object('win', false, 'reason', p_reason), null, 'app');
end $$;

-- ตรวจเวลา (ตาเกิน / คนหาย) — เรียกทุกครั้งที่มีคนดูสถานะ
create or replace function sbc.cg_tick(p_id bigint)
returns void language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare g sbc.cg_games%rowtype; v_sec int := coalesce((sbc.setting('games.carrot_turn_sec'))::text::int, 15);
begin
  select * into g from sbc.cg_games where id = p_id and status = 'live' for update;
  if not found then return; end if;
  if g.seen_a < now() - interval '30 seconds' then perform sbc.cg_finish(p_id, g.b, 'left'); return; end if;
  if g.seen_b < now() - interval '30 seconds' then perform sbc.cg_finish(p_id, g.a, 'left'); return; end if;
  if g.turn_at < now() - make_interval(secs => v_sec + 2) then
    update sbc.cg_games set turn = case when turn = 'a' then 'b' else 'a' end, turn_at = now(), extra = false,
           wind = (floor(random() * 21) - 10)::int, seq = seq + 1,
           last_shot = jsonb_build_object('by', g.turn, 'timeout', true, 'seq', g.seq + 1)
     where id = p_id;
  end if;
end $$;

create or replace function sbc.cg_state_json(p_id bigint, p_me text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('id', g.id, 'status', g.status, 'seq', g.seq, 'me', case when g.a = p_me then 'a' else 'b' end,
           'a', sbc.cg_card(g.a), 'b', sbc.cg_card(g.b), 'hp_a', g.hp_a, 'hp_b', g.hp_b, 'turn', g.turn,
           'turn_left', greatest(0, coalesce((sbc.setting('games.carrot_turn_sec'))::text::int, 15) - extract(epoch from now() - g.turn_at)::int),
           'wind', g.wind, 'items_a', to_jsonb(g.items_a), 'items_b', to_jsonb(g.items_b), 'extra', g.extra,
           'last_shot', g.last_shot, 'winner', g.winner, 'reason', g.reason)
    from sbc.cg_games g where g.id = p_id
$$;

-- ── ล็อบบี้ ───────────────────────────────────────────────────────────────────────
create or replace function api.cg_lobby(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_game bigint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.cg_on() then return sbc.ok(jsonb_build_object('enabled', false)); end if;
  insert into sbc.cg_lobby(emp_id, seen_at) values (v_emp, now()) on conflict (emp_id) do update set seen_at = now();
  update sbc.cg_invites set status = 'expired', answered_at = now() where status = 'pending' and created_at < now() - interval '90 seconds';
  select id into v_game from sbc.cg_games where status = 'live' and v_emp in (a, b) order by id desc limit 1;
  if v_game is not null then perform sbc.cg_tick(v_game); select id into v_game from sbc.cg_games where id = v_game and status = 'live'; end if;
  return sbc.ok(jsonb_build_object('enabled', true, 'game', v_game,
    'me', sbc.cg_card(v_emp) || coalesce((select to_jsonb(s) - 'emp_id' - 'updated_at' from sbc.cg_stats s where s.emp_id = v_emp), '{}'::jsonb),
    'players', coalesce((select jsonb_agg(sbc.cg_card(e.emp_id) || jsonb_build_object(
                  'lobby', exists (select 1 from sbc.cg_lobby l where l.emp_id = e.emp_id and l.seen_at > now() - interval '30 seconds'),
                  'busy', exists (select 1 from sbc.cg_games g where g.status = 'live' and e.emp_id in (g.a, g.b)),
                  'wins', coalesce((select s.wins from sbc.cg_stats s where s.emp_id = e.emp_id), 0))
                order by (e.dept_id = (select dept_id from sbc.employees where emp_id = v_emp)) desc nulls last, sbc.display_name(e))
               from sbc.employees e
              where e.status = 'active' and e.emp_id <> v_emp and sbc.cg_online(e.emp_id)), '[]'::jsonb),
    'incoming', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'from', sbc.cg_card(i.from_emp),
                  'left', greatest(0, 90 - extract(epoch from now() - i.created_at)::int)) order by i.id desc)
               from sbc.cg_invites i where i.to_emp = v_emp and i.status = 'pending'), '[]'::jsonb),
    'outgoing', (select jsonb_build_object('id', i.id, 'to', sbc.cg_card(i.to_emp), 'left', greatest(0, 90 - extract(epoch from now() - i.created_at)::int))
               from sbc.cg_invites i where i.from_emp = v_emp and i.status = 'pending' order by i.id desc limit 1),
    'accepted', (select i.game_id from sbc.cg_invites i where i.from_emp = v_emp and i.status = 'accepted' and i.answered_at > now() - interval '20 seconds'
                  and exists (select 1 from sbc.cg_games g where g.id = i.game_id and g.status = 'live') order by i.id desc limit 1),
    'declined', (select sbc.cg_card(i.to_emp) from sbc.cg_invites i where i.from_emp = v_emp and i.status = 'declined' and i.answered_at > now() - interval '10 seconds' order by i.id desc limit 1),
    'board', coalesce((select jsonb_agg(sbc.cg_card(s.emp_id) || jsonb_build_object('rank', rk, 'score', s.score, 'wins', s.wins, 'losses', s.losses, 'hits', s.hits, 'best_streak', s.best_streak) order by rk)
               from (select s.*, row_number() over (order by s.score desc, s.wins desc, s.updated_at) rk from sbc.cg_stats s
                       join sbc.employees e on e.emp_id = s.emp_id and e.status = 'active') s where rk <= 20), '[]'::jsonb)));
end $$;

-- คำท้าที่รออยู่ (ใส่ใน ping ทุกหน้า)
create or replace function sbc.cg_pending(p_emp text) returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select case when sbc.cg_on() then (select jsonb_build_object('id', i.id, 'from', sbc.cg_card(i.from_emp)) from sbc.cg_invites i
     where i.to_emp = p_emp and i.status = 'pending' and i.created_at > now() - interval '90 seconds' order by i.id desc limit 1) end
$$;

create or replace function api.cg_invite(p_token text, p_to text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.cg_on() then return sbc.err('E_CG_OFF'); end if;
  if p_to = v_emp or not exists (select 1 from sbc.employees where emp_id = p_to and status = 'active') then return sbc.err('E_INVALID'); end if;
  if not sbc.cg_online(p_to) then return sbc.err('E_CG_OFFLINE'); end if;
  if exists (select 1 from sbc.cg_games where status = 'live' and (p_to in (a, b) or v_emp in (a, b)))
     or exists (select 1 from sbc.cg_invites where status = 'pending' and created_at > now() - interval '90 seconds' and (to_emp = p_to or from_emp = v_emp)) then
    return sbc.err('E_CG_BUSY');
  end if;
  insert into sbc.cg_invites(from_emp, to_emp) values (v_emp, p_to) returning id into v_id;
  perform sbc.log_event(v_emp, 'CG_INVITE', 'emp', p_to, null, '{}'::jsonb, v_emp, 'app');
  return sbc.ok(jsonb_build_object('id', v_id));
end $$;

create or replace function api.cg_invite_cancel(p_token text, p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  update sbc.cg_invites set status = 'cancelled', answered_at = now() where id = p_id and from_emp = v_emp and status = 'pending';
  return sbc.ok();
end $$;

create or replace function api.cg_invite_answer(p_token text, p_id bigint, p_accept boolean)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; i sbc.cg_invites%rowtype; v_game bigint; v_first boolean := random() < 0.5;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into i from sbc.cg_invites where id = p_id and to_emp = v_emp for update;
  if not found or i.status <> 'pending' or i.created_at < now() - interval '90 seconds' then return sbc.err('E_CG_GONE'); end if;
  if not coalesce(p_accept, false) then
    update sbc.cg_invites set status = 'declined', answered_at = now() where id = p_id;
    return sbc.ok(jsonb_build_object('accepted', false));
  end if;
  if exists (select 1 from sbc.cg_games where status = 'live' and (i.from_emp in (a, b) or v_emp in (a, b))) then return sbc.err('E_CG_BUSY'); end if;
  -- คนท้าอยู่ซ้าย · สุ่มว่าใครปาก่อน · ลมสุ่ม
  insert into sbc.cg_games(a, b, turn, wind) values (i.from_emp, v_emp, case when v_first then 'a' else 'b' end, (floor(random() * 21) - 10)::int)
  returning id into v_game;
  update sbc.cg_invites set status = 'accepted', answered_at = now(), game_id = v_game where id = p_id;
  -- คำท้าอื่นที่ค้างของสองคนนี้ = ยกเลิก
  update sbc.cg_invites set status = 'cancelled', answered_at = now()
   where status = 'pending' and id <> p_id and (from_emp in (i.from_emp, v_emp) or to_emp in (i.from_emp, v_emp));
  return sbc.ok(jsonb_build_object('accepted', true, 'game', v_game));
end $$;

-- ── ในเกม ─────────────────────────────────────────────────────────────────────────
create or replace function api.cg_state(p_token text, p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.cg_games%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.cg_games where id = p_id and v_emp in (a, b);
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if g.status = 'live' then
    update sbc.cg_games set seen_a = case when a = v_emp then now() else seen_a end, seen_b = case when b = v_emp then now() else seen_b end where id = p_id;
    insert into sbc.cg_lobby(emp_id, seen_at) values (v_emp, now()) on conflict (emp_id) do update set seen_at = now();
    perform sbc.cg_tick(p_id);
  end if;
  return sbc.ok(sbc.cg_state_json(p_id, v_emp));
end $$;

create or replace function api.cg_throw(p_token text, p_id bigint, p_power numeric, p_item text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.cg_games%rowtype; v_side char; v_items text[]; v_sim jsonb; v_dmg int := 0; v_heal int := 0; v_hp_opp int; v_hp_me int;
        v_extra boolean := false; v_next char;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  perform sbc.cg_tick(p_id);
  select * into g from sbc.cg_games where id = p_id and v_emp in (a, b) and status = 'live' for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  v_side := case when g.a = v_emp then 'a' else 'b' end;
  if g.turn <> v_side then return sbc.err('E_CG_TURN'); end if;
  if p_power is null or p_power < 0 or p_power > 1 then return sbc.err('E_INVALID'); end if;
  v_items := case when v_side = 'a' then g.items_a else g.items_b end;
  if p_item is not null and not (p_item = any (v_items)) then return sbc.err('E_INVALID'); end if;
  if p_item is not null then v_items := array_remove(v_items, p_item); end if;

  if p_item = 'heal' then v_heal := 25; end if;
  v_sim := sbc.cg_sim(v_side, p_power, g.wind);
  if v_sim->>'hit' in ('head', 'body') then
    v_dmg := case when p_item = 'stink' then 25 when v_sim->>'hit' = 'head' then 22 else 14 end;
    if p_item = 'power' then v_dmg := round(v_dmg * 1.6); end if;
  end if;
  v_hp_me := least(100, (case when v_side = 'a' then g.hp_a else g.hp_b end) + v_heal);
  v_hp_opp := greatest(0, (case when v_side = 'a' then g.hp_b else g.hp_a end) - v_dmg);
  v_extra := coalesce(p_item = 'double', false);
  v_next := case when v_extra then v_side when v_side = 'a' then 'b' else 'a' end;

  update sbc.cg_games set
     hp_a = case when v_side = 'a' then v_hp_me else v_hp_opp end,
     hp_b = case when v_side = 'b' then v_hp_me else v_hp_opp end,
     items_a = case when v_side = 'a' then v_items else items_a end,
     items_b = case when v_side = 'b' then v_items else items_b end,
     hits_a = hits_a + case when v_side = 'a' and v_dmg > 0 then 1 else 0 end,
     hits_b = hits_b + case when v_side = 'b' and v_dmg > 0 then 1 else 0 end,
     turn = v_next, turn_at = now(), extra = v_extra, seq = seq + 1,
     wind = (floor(random() * 21) - 10)::int,
     last_shot = jsonb_build_object('by', v_side, 'power', round(p_power, 4), 'wind', g.wind, 'item', p_item, 'sim', v_sim, 'dmg', v_dmg, 'heal', v_heal, 'seq', g.seq + 1),
     seen_a = case when v_side = 'a' then now() else seen_a end, seen_b = case when v_side = 'b' then now() else seen_b end
   where id = p_id;
  if v_hp_opp <= 0 then perform sbc.cg_finish(p_id, v_emp, 'ko'); end if;
  return sbc.ok(sbc.cg_state_json(p_id, v_emp));
end $$;

create or replace function api.cg_forfeit(p_token text, p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.cg_games%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.cg_games where id = p_id and v_emp in (a, b) and status = 'live';
  if found then perform sbc.cg_finish(p_id, case when g.a = v_emp then g.b else g.a end, 'forfeit'); end if;
  return sbc.ok();
end $$;

-- ping (เขียนทับ 021): เดิม + คำท้าที่รออยู่ (เด้งทุกหน้า)
create or replace function api.ping(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_cd jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  v_cd := sbc.active_state('sys.cooldown');
  if v_cd is not null and not sbc.bypass_cooldown(v_emp) then
    update sbc.sessions set revoked_at = now() where token_hash = sbc.sha256(p_token) and revoked_at is null;
    return sbc.err('E_COOLDOWN');
  end if;
  insert into sbc.presence(emp_id, seen_at) values (v_emp, now())
  on conflict (emp_id) do update set seen_at = now() where sbc.presence.seen_at < now() - interval '30 seconds';
  perform sbc.notify_flush();
  perform sbc.notify_mute_apply(v_emp);
  return sbc.ok(sbc.badges(v_emp) || jsonb_build_object(
    'banner', sbc.active_state('sys.banner'), 'cooldown', v_cd, 'cg_invite', sbc.cg_pending(v_emp)));
end $$;

insert into sbc.migrations(name) values ('039_carrot_game') on conflict do nothing;
