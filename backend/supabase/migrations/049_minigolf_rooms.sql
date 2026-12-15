-- 049_minigolf_rooms.sql — มินิกอล์ฟ SB: ห้อง 2–4 คน ผลัดกันตี + มาตรการคุมเวลา (เฟส G4)
--
-- มาตรการคุมเวลาที่ตกลงไว้ 4 ข้อ ข้อที่ต้องทำฝั่งฐานคือ 1 กับ 3
--   1) นาฬิกาต่อตา 20 วินาที หมดเวลาตีอัตโนมัติ  → sbc.mg_tick
--   2) อนิเมชันลูกเร็วสุด 4 วินาที                → ทำฝั่งหน้าเว็บแล้วใน #0131
--   3) คนที่ลงหลุมแล้วข้ามทันที                   → sbc.mg_turn_next
--   4) ห้อง 2 คนเป็นค่าเริ่มต้น                   → ทำฝั่งหน้าเว็บ
--
-- ⚠ หัวใจของไฟล์นี้คือ sbc.mg_do_shot: ตรรกะการตี "ที่เดียว"
--   ทั้งคนกดตีเองและการตีอัตโนมัติตอนหมดเวลา เรียกตัวเดียวกัน
--   ถ้าแยกเป็นสองชุด วันหนึ่งจะแก้ที่เดียวแล้วอีกที่เพี้ยนโดยไม่มีใครรู้

alter table sbc.mg_games   add column if not exists code    text;
alter table sbc.mg_games   add column if not exists host    text;
alter table sbc.mg_games   add column if not exists maxp    smallint not null default 2;
alter table sbc.mg_games   add column if not exists turn    text;
alter table sbc.mg_games   add column if not exists turn_at timestamptz;
alter table sbc.mg_players add column if not exists left_at timestamptz;
alter table sbc.mg_players add column if not exists autos   smallint not null default 0;
create unique index if not exists mg_games_code_idx on sbc.mg_games (code) where code is not null and status in ('wait', 'live');

insert into sbc.settings (key, value, description, is_public, level) values
  ('golf.turn_sec', '20'::jsonb, 'มินิกอล์ฟ: วินาทีต่อตา หมดเวลาแล้วตีอัตโนมัติ', true, 'admin')
on conflict (key) do nothing;

insert into sbc.messages (code, th, en) values
  ('E_MG_FULL',  'ห้องเต็มแล้ว',                'This room is full'),
  ('E_MG_STATE', 'ห้องนี้เริ่มไปแล้วหรือปิดไปแล้ว', 'This room has already started or closed'),
  ('E_MG_HOST',  'เฉพาะคนสร้างห้องเท่านั้นที่กดเริ่มได้', 'Only the room creator can start'),
  ('E_MG_FEW',   'ต้องมีอย่างน้อย 2 คนถึงจะเริ่มได้',  'At least 2 players are needed')
on conflict (code) do update set th = excluded.th, en = excluded.en;

insert into sbc.event_types (code, category, label_th, label_en, to_sheet) values
  ('MG_ROOM', 'games', 'สร้างห้องมินิกอล์ฟ', 'Mini golf room created', false)
on conflict (code) do nothing;

-- ════════════════════════ ตรรกะการตี (ที่เดียว) ════════════════════════
create or replace function sbc.mg_do_shot(p_game bigint, p_emp text, p_dx float8, p_dy float8,
                                          p_auto boolean default false)
returns jsonb language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; p sbc.mg_players%rowtype;
        v_hole jsonb; v_par int; v_cap int; v_sim jsonb; v_n int;
        v_ox float8; v_oy float8; v_rel int; v_forced boolean := false;
begin
  select * into g from sbc.mg_games where id = p_game;
  select * into c from sbc.mg_courses where id = g.course;
  select * into p from sbc.mg_players where game = p_game and emp = p_emp for update;
  if not found or p.holed then return sbc.err('E_MG_HOLED'); end if;

  v_hole := c.holes -> (g.hole - 1);
  v_par  := (v_hole->>'par')::int;
  v_cap  := v_par + 4;
  if p.strokes >= v_cap then return sbc.err('E_MG_CAP'); end if;

  v_ox := p.px; v_oy := p.py;
  v_sim := sbc.mg_sim(v_hole, p.px, p.py, p_dx, p_dy);
  if not (v_sim->>'ok')::boolean then return sbc.err('E_INVALID'); end if;

  v_n := p.strokes + 1;
  if (v_sim->>'water')::boolean then
    v_n := v_n + 1;                       -- ตกน้ำ/ออกนอกสนาม: ปรับ 1 ตี กลับที่เดิม
    p.px := v_ox; p.py := v_oy;
  else
    p.px := (v_sim->>'x')::float8; p.py := (v_sim->>'y')::float8;
  end if;
  if v_n > v_cap then v_n := v_cap; end if;
  p.holed := (v_sim->>'holed')::boolean;
  if not p.holed and v_n >= v_cap then p.holed := true; v_forced := true; end if;

  insert into sbc.mg_shots (game, emp, hole, n, dx, dy, res)
  values (p_game, p_emp, g.hole, v_n, p_dx, p_dy, v_sim || jsonb_build_object('auto', p_auto));

  update sbc.mg_players set px = p.px, py = p.py, strokes = v_n, holed = p.holed,
         autos = autos + case when p_auto then 1 else 0 end
   where game = p_game and emp = p_emp;

  if p.holed then
    v_rel := v_n - v_par;
    insert into sbc.mg_scores (game, emp, hole, strokes, par, rel)
    values (p_game, p_emp, g.hole, v_n, v_par, v_rel)
    on conflict (game, emp, hole) do update
      set strokes = excluded.strokes, par = excluded.par, rel = excluded.rel;
    update sbc.mg_players set total = total + v_rel where game = p_game and emp = p_emp;
  end if;

  update sbc.mg_games set seq = seq + 1 where id = p_game;
  return sbc.ok(jsonb_build_object('sim', v_sim, 'strokes', v_n, 'par', v_par,
                                   'holed', p.holed, 'forced', v_forced, 'auto', p_auto));
end $$;

-- ════════════════════════ เลือกคนที่ถึงตาต่อไป ════════════════════════
-- วนตามลำดับ ord · ข้ามคนที่ลงหลุมแล้วและคนที่ออกไปแล้ว (มาตรการคุมเวลาข้อ 3)
-- ถ้าไม่เหลือใครให้ตา = null แปลว่าหลุมนี้จบแล้ว รอกดไปหลุมถัดไป
create or replace function sbc.mg_turn_next(p_game bigint) returns void
language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; v_cur int; v_next text;
begin
  select * into g from sbc.mg_games where id = p_game;
  if g.mode <> 'room' then return; end if;
  select ord into v_cur from sbc.mg_players where game = p_game and emp = g.turn;
  v_cur := coalesce(v_cur, -1);
  -- หาคนถัดไปที่ยังเล่นอยู่ โดยเริ่มนับจากคนปัจจุบัน
  select emp into v_next from sbc.mg_players
   where game = p_game and not holed and left_at is null
   order by case when ord > v_cur then 0 else 1 end, ord
   limit 1;
  update sbc.mg_games set turn = v_next, turn_at = case when v_next is null then null else now() end,
         seq = seq + 1
   where id = p_game;
end $$;

-- ════════════════════════ หมดเวลา = ตีอัตโนมัติ ════════════════════════
-- ตีไปทางหลุมด้วยแรงกลาง (ครึ่งหนึ่งของเต็มแรง) — เดาแทนคนที่หายไป ไม่ใช่เล่นแทนให้เก่ง
-- วนได้หลายตาในครั้งเดียว เผื่อไม่มีใครเปิดหน้าเลยนานหลายนาที เกมจะได้ไม่ค้าง
create or replace function sbc.mg_tick(p_game bigint) returns void
language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; p sbc.mg_players%rowtype;
        v_sec int := coalesce((sbc.setting('golf.turn_sec'))::text::int, 20);
        v_hole jsonb; dx float8; dy float8; len float8; k int := 0;
begin
  select * into g from sbc.mg_games where id = p_game and status = 'live' and mode = 'room' for update;
  if not found then return; end if;
  if g.turn is null then
    -- ไม่มีใครถึงตา: ถ้ายังมีคนเล่นอยู่แปลว่าหลุดจังหวะ ให้หาคนใหม่
    if exists (select 1 from sbc.mg_players where game = p_game and not holed and left_at is null)
      then perform sbc.mg_turn_next(p_game); end if;
    return;
  end if;
  select * into c from sbc.mg_courses where id = g.course;
  while k < 24 loop
    k := k + 1;
    select * into g from sbc.mg_games where id = p_game;
    exit when g.turn is null or g.status <> 'live';
    exit when g.turn_at is null or g.turn_at > now() - make_interval(secs => v_sec + 2);
    select * into p from sbc.mg_players where game = p_game and emp = g.turn;
    exit when not found;
    v_hole := c.holes -> (g.hole - 1);
    dx := (v_hole->'cup'->>0)::float8 - p.px;
    dy := (v_hole->'cup'->>1)::float8 - p.py;
    len := sqrt(dx * dx + dy * dy);
    if len <= 0 then dx := 0; dy := -1; len := 1; end if;
    perform sbc.mg_do_shot(p_game, g.turn, dx / len * 110, dy / len * 110, true);
    perform sbc.mg_turn_next(p_game);
  end loop;
end $$;

-- ════════════════════════ สถานะเกม (เพิ่มข้อมูลห้อง) ════════════════════════
create or replace function sbc.mg_state_json(p_game bigint, p_emp text)
returns jsonb language plpgsql stable set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; v_hole jsonb; v_n int;
        v_sec int := coalesce((sbc.setting('golf.turn_sec'))::text::int, 20);
begin
  select * into g from sbc.mg_games where id = p_game;
  if not found then return null; end if;
  select * into c from sbc.mg_courses where id = g.course;
  v_n := jsonb_array_length(c.holes);
  v_hole := c.holes -> (g.hole - 1);
  return jsonb_build_object(
    'id', g.id, 'course', c.code, 'course_th', c.name_th, 'diff', c.diff,
    'mode', g.mode, 'status', g.status, 'seq', g.seq,
    'room', g.code, 'host', g.host, 'maxp', g.maxp, 'is_host', g.host = p_emp,
    'turn', g.turn, 'my_turn', g.turn = p_emp, 'turn_sec', v_sec,
    'turn_left', case when g.turn_at is null then null
                      else greatest(0, v_sec - floor(extract(epoch from now() - g.turn_at))::int) end,
    'hole_no', g.hole, 'holes', v_n, 'course_par', c.par,
    'hole', v_hole,
    'cap', (v_hole->>'par')::int + 4,
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
               'emp', p.emp, 'name', (select sbc.display_name(e) from sbc.employees e where e.emp_id = p.emp),
               'avatar', (select sbc.file_url(e.avatar_file) from sbc.employees e where e.emp_id = p.emp),
               'ord', p.ord, 'x', p.px, 'y', p.py, 'strokes', p.strokes, 'holed', p.holed,
               'total', p.total, 'left', p.left_at is not null, 'autos', p.autos,
               'me', p.emp = p_emp) order by p.ord)
      from sbc.mg_players p where p.game = g.id), '[]'::jsonb),
    'card', coalesce((
      select jsonb_agg(jsonb_build_object('emp', s.emp, 'hole', s.hole, 'strokes', s.strokes,
                                          'par', s.par, 'rel', s.rel) order by s.hole, s.emp)
      from sbc.mg_scores s where s.game = g.id), '[]'::jsonb),
    'last', (select jsonb_build_object('emp', sh.emp, 'n', sh.n, 'res', sh.res)
               from sbc.mg_shots sh where sh.game = g.id and sh.hole = g.hole
               order by sh.id desc limit 1));
end $$;

-- ════════════════════════ RPC ห้อง ════════════════════════
create or replace function api.mg_create(p_token text, p_course smallint default 1, p_max smallint default 2)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; c sbc.mg_courses%rowtype; v_id bigint; v_code text; v_tee jsonb; i int := 0; j int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into c from sbc.mg_courses where id = p_course and active;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if p_max is null or p_max < 2 or p_max > 4 then return sbc.err('E_INVALID'); end if;

  -- ออกจากห้อง/รอบเก่าที่ยังค้างก่อน จะได้ไม่อยู่สองที่พร้อมกัน
  update sbc.mg_players set left_at = now()
   where emp = v_emp and left_at is null
     and game in (select id from sbc.mg_games where status in ('wait', 'live'));
  update sbc.mg_games set status = 'gone', ended_at = now()
   where status in ('wait', 'live') and mode = 'solo'
     and exists (select 1 from sbc.mg_players p where p.game = id and p.emp = v_emp);

  loop
    i := i + 1;
    -- ตัวอักษรที่อ่านผิดกันง่ายออกหมด (ไม่มี I L O กับเลข 0 1) เพราะรหัสนี้คนต้องอ่านออกเสียงบอกกัน
    v_code := '';
    for j in 1 .. 5 loop
      v_code := v_code || substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789',
                                 1 + floor(random() * 31)::int, 1);
    end loop;
    exit when not exists (select 1 from sbc.mg_games where code = v_code and status in ('wait', 'live'));
    if i > 12 then return sbc.err('E_SERVER'); end if;
  end loop;

  insert into sbc.mg_games (course, mode, status, code, host, maxp)
  values (c.id, 'room', 'wait', v_code, v_emp, p_max) returning id into v_id;
  v_tee := c.holes->0->'tee';
  insert into sbc.mg_players (game, emp, ord, px, py)
  values (v_id, v_emp, 0, (v_tee->>0)::float8, (v_tee->>1)::float8);
  perform sbc.log_event(v_emp, 'MG_ROOM', 'mg_game', v_id::text, null,
                        jsonb_build_object('course', c.code, 'max', p_max));
  return sbc.ok(sbc.mg_state_json(v_id, v_emp));
end $$;

create or replace function api.mg_join(p_token text, p_code text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; v_tee jsonb; v_cnt int; v_ord int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.mg_games
   where code = upper(trim(coalesce(p_code, ''))) and status in ('wait', 'live') for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;

  -- กลับเข้าห้องเดิมที่เคยออกไป
  if exists (select 1 from sbc.mg_players where game = g.id and emp = v_emp) then
    update sbc.mg_players set left_at = null where game = g.id and emp = v_emp;
    return sbc.ok(sbc.mg_state_json(g.id, v_emp));
  end if;
  if g.status <> 'wait' then return sbc.err('E_MG_STATE'); end if;
  select count(*) into v_cnt from sbc.mg_players where game = g.id and left_at is null;
  if v_cnt >= g.maxp then return sbc.err('E_MG_FULL'); end if;

  update sbc.mg_players set left_at = now()
   where emp = v_emp and left_at is null
     and game in (select id from sbc.mg_games where status in ('wait', 'live') and id <> g.id);

  select * into c from sbc.mg_courses where id = g.course;
  v_tee := c.holes->0->'tee';
  select coalesce(max(ord), -1) + 1 into v_ord from sbc.mg_players where game = g.id;
  insert into sbc.mg_players (game, emp, ord, px, py)
  values (g.id, v_emp, v_ord, (v_tee->>0)::float8, (v_tee->>1)::float8);
  update sbc.mg_games set seq = seq + 1 where id = g.id;
  return sbc.ok(sbc.mg_state_json(g.id, v_emp));
end $$;

create or replace function api.mg_begin(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.mg_games%rowtype; v_cnt int; v_first text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.mg_games where id = p_game for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if g.status <> 'wait' then return sbc.err('E_MG_STATE'); end if;
  if g.host <> v_emp then return sbc.err('E_MG_HOST'); end if;
  select count(*) into v_cnt from sbc.mg_players where game = p_game and left_at is null;
  if v_cnt < 2 then return sbc.err('E_MG_FEW'); end if;
  select emp into v_first from sbc.mg_players
   where game = p_game and left_at is null order by ord limit 1;
  update sbc.mg_games set status = 'live', turn = v_first, turn_at = now(), seq = seq + 1 where id = p_game;
  return sbc.ok(sbc.mg_state_json(p_game, v_emp));
end $$;

-- รายการห้องที่เปิดรออยู่ + ห้องที่ตัวเองอยู่
create or replace function api.mg_lobby(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object(
    'mine', (select g.id from sbc.mg_games g join sbc.mg_players p on p.game = g.id
              where p.emp = v_emp and p.left_at is null and g.status in ('wait', 'live')
              order by g.id desc limit 1),
    'rooms', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', g.id, 'code', g.code, 'course', c.name_th, 'maxp', g.maxp,
               'host', (select sbc.display_name(e) from sbc.employees e where e.emp_id = g.host),
               'n', (select count(*) from sbc.mg_players p where p.game = g.id and p.left_at is null))
             order by g.id desc)
      from sbc.mg_games g join sbc.mg_courses c on c.id = g.course
      where g.status = 'wait' and g.created_at > now() - interval '2 hours'
        and (select count(*) from sbc.mg_players p where p.game = g.id and p.left_at is null) < g.maxp
      limit 12), '[]'::jsonb)));
end $$;

-- ════════════════════════ ตี / ไปหลุมถัดไป / ออก (รองรับห้อง) ════════════════════════
create or replace function api.mg_shoot(p_token text, p_game bigint, p_dx float8, p_dy float8)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.mg_games%rowtype; r jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  perform sbc.mg_tick(p_game);
  select * into g from sbc.mg_games where id = p_game;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if g.status <> 'live' then return sbc.err('E_MG_DONE'); end if;
  if not exists (select 1 from sbc.mg_players where game = p_game and emp = v_emp)
    then return sbc.err('E_NOT_FOUND'); end if;
  if g.mode = 'room' and g.turn is distinct from v_emp then return sbc.err('E_MG_TURN'); end if;
  if p_dx is null or p_dy is null or (p_dx = 0 and p_dy = 0) then return sbc.err('E_INVALID'); end if;
  if abs(p_dx) > 1e4 or abs(p_dy) > 1e4 then return sbc.err('E_INVALID'); end if;

  r := sbc.mg_do_shot(p_game, v_emp, p_dx, p_dy, false);
  if not (r->>'ok')::boolean then return r; end if;
  if g.mode = 'room' then perform sbc.mg_turn_next(p_game); end if;
  return sbc.ok((r->'data') || jsonb_build_object('state', sbc.mg_state_json(p_game, v_emp)));
end $$;

create or replace function api.mg_state(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_j jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not exists (select 1 from sbc.mg_players where game = p_game and emp = v_emp)
    then return sbc.err('E_NOT_FOUND'); end if;
  perform sbc.mg_tick(p_game);
  v_j := sbc.mg_state_json(p_game, v_emp);
  if v_j is null then return sbc.err('E_NOT_FOUND'); end if;
  return sbc.ok(v_j);
end $$;

create or replace function api.mg_next(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; v_tee jsonb;
        v_e text; v_total int; v_aces int; v_birds int; v_first text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.mg_games where id = p_game for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if not exists (select 1 from sbc.mg_players where game = p_game and emp = v_emp)
    then return sbc.err('E_NOT_FOUND'); end if;
  if g.status <> 'live' then return sbc.err('E_MG_DONE'); end if;
  if exists (select 1 from sbc.mg_players where game = p_game and not holed and left_at is null)
    then return sbc.err('E_MG_WAIT'); end if;

  select * into c from sbc.mg_courses where id = g.course;
  if g.hole >= jsonb_array_length(c.holes) then
    update sbc.mg_games set status = 'done', ended_at = now(), turn = null, turn_at = null, seq = seq + 1
     where id = p_game;
    for v_e, v_total, v_aces, v_birds in
      select s.emp, sum(s.rel)::int, count(*) filter (where s.strokes = 1)::int,
             count(*) filter (where s.rel < 0)::int
        from sbc.mg_scores s where s.game = p_game group by s.emp
    loop
      insert into sbc.mg_stats (emp, rounds, best, aces, birdies, updated)
      values (v_e, 1, v_total, v_aces, v_birds, now())
      on conflict (emp) do update
        set rounds = sbc.mg_stats.rounds + 1,
            best = least(coalesce(sbc.mg_stats.best, 32767), excluded.best),
            aces = sbc.mg_stats.aces + excluded.aces,
            birdies = sbc.mg_stats.birdies + excluded.birdies,
            updated = now();
    end loop;
    perform sbc.log_event(v_emp, 'MG_FINISH', 'mg_game', p_game::text, null,
                          jsonb_build_object('course', c.code, 'mode', g.mode));
    return sbc.ok(sbc.mg_state_json(p_game, v_emp));
  end if;

  v_tee := c.holes->(g.hole)->'tee';
  update sbc.mg_players set px = (v_tee->>0)::float8, py = (v_tee->>1)::float8,
                            strokes = 0, holed = false
   where game = p_game;
  -- หลุมใหม่เริ่มที่คนแรกเสมอ จะได้ไม่งงว่าตาใคร
  select emp into v_first from sbc.mg_players
   where game = p_game and left_at is null order by ord limit 1;
  update sbc.mg_games set hole = g.hole + 1, seq = seq + 1,
         turn = case when g.mode = 'room' then v_first else null end,
         turn_at = case when g.mode = 'room' then now() else null end
   where id = p_game;
  return sbc.ok(sbc.mg_state_json(p_game, v_emp));
end $$;

create or replace function api.mg_quit(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.mg_games%rowtype; v_left int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.mg_games where id = p_game for update;
  if not found then return sbc.ok(); end if;
  update sbc.mg_players set left_at = now() where game = p_game and emp = v_emp and left_at is null;
  if g.mode <> 'room' then
    update sbc.mg_games set status = 'gone', ended_at = now(), seq = seq + 1
     where id = p_game and status in ('wait', 'live');
    return sbc.ok();
  end if;
  select count(*) into v_left from sbc.mg_players where game = p_game and left_at is null;
  if v_left = 0 then
    update sbc.mg_games set status = 'gone', ended_at = now(), turn = null, seq = seq + 1 where id = p_game;
  else
    if g.host = v_emp then      -- คนสร้างห้องออก ให้คนถัดไปเป็นแทน ห้องจะได้ไม่ค้างเริ่มไม่ได้
      update sbc.mg_games set host = (select emp from sbc.mg_players
        where game = p_game and left_at is null order by ord limit 1) where id = p_game;
    end if;
    if g.turn = v_emp then perform sbc.mg_turn_next(p_game);
    else update sbc.mg_games set seq = seq + 1 where id = p_game; end if;
  end if;
  return sbc.ok();
end $$;
