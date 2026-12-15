-- 054_minigolf_live.sql — มินิกอล์ฟ SB: เลิกผลัดตา เล่นพร้อมกันแบบเงา (เฟส H3)
--
-- ผู้ใช้สั่งข้อ 7: "ไม่ต้องรอผู้เล่นแล้ว ให้แข่งกันแบบเงา แต่ตีลงแล้วจะต้องรออีกคนตีจนครบ"
--
-- ⚠ นี่กลับทิศจากข้อตกลงเดิม (ข้อ 9.3 เคยเลือก "ผลัดกันตีทีละคน" และทำไว้ในเฟส G4)
--   แต่เป็นการเปลี่ยนที่ดี เพราะแก้ปัญหาเวลาที่ใช้ทั้งเฟส G4 แก้กันได้ในทีเดียว:
--   วัดจริงไว้แล้ว 4 คนผลัดกันตีใช้ 10.3 นาที (ยังไม่รวมเวลาเล็งของคน)
--   เล่นพร้อมกันจะเหลือประมาณ "เวลาของคนที่ช้าที่สุดคนเดียว"
--
-- สิ่งที่หายไปและสิ่งที่มาแทน
--   ผลัดตา (turn/turn_at)        → ทุกคนตีได้ตลอดเวลาจนกว่าตัวเองจะลงหลุม
--   นาฬิกาต่อตา 20 วินาที        → นาฬิกาต่อหลุม (ตั้งได้ ค่าเริ่ม 3 นาที)
--   หมดเวลาตา = ตีให้ 1 ครั้ง    → หมดเวลาหลุม = ตีให้จนลงหลุมเลย เกมจะได้ไม่ค้าง
--   คอลัมน์ turn/turn_at ยังอยู่ ไม่ลบทิ้ง เผื่ออยากกลับไปโหมดผลัดตาในอนาคต

alter table sbc.mg_games add column if not exists hole_at timestamptz;
alter table sbc.mg_games add column if not exists hole_sec smallint;

insert into sbc.settings (key, value, description, is_public, level) values
  ('golf.hole_sec', '180'::jsonb, 'มินิกอล์ฟ: วินาทีต่อหลุม หมดเวลาแล้วระบบตีให้จนจบ', true, 'admin')
on conflict (key) do nothing;

-- ════════════════════════ ตี: ใครตีก็ได้ ไม่ต้องรอตา ════════════════════════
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
  -- ไม่มีการเช็กตาแล้ว ทุกคนตีพร้อมกันได้ · กันได้แค่ "ลงหลุมแล้วตีซ้ำ" ซึ่งอยู่ใน mg_do_shot
  if p_dx is null or p_dy is null or (p_dx = 0 and p_dy = 0) then return sbc.err('E_INVALID'); end if;
  if abs(p_dx) > 1e4 or abs(p_dy) > 1e4 then return sbc.err('E_INVALID'); end if;

  r := sbc.mg_do_shot(p_game, v_emp, p_dx, p_dy, false);
  if not (r->>'ok')::boolean then return r; end if;
  return sbc.ok((r->'data') || jsonb_build_object('state', sbc.mg_state_json(p_game, v_emp)));
end $$;

-- ════════════════════════ หมดเวลาหลุม = ตีให้จนจบ ════════════════════════
-- เล่นพร้อมกันแล้ว ไม่มี "ตา" ให้หมดเวลาอีก นาฬิกาจึงเป็นของทั้งหลุม
-- พอหมดเวลา คนที่ยังไม่ลงจะถูกตีให้จนลงหลุม (เล็งแรงพอดีระยะ ลู่เข้าหาหลุมเรื่อย ๆ)
-- ไม่ใช่ตีให้ครั้งเดียวแล้วรอหมดเวลาอีกรอบ เพราะไม่มีเพดานการตีแล้ว เกมจะค้างได้
create or replace function sbc.mg_tick(p_game bigint) returns void
language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; p sbc.mg_players%rowtype;
        v_sec int; v_hole jsonb; dx float8; dy float8; len float8; pw float8; k int := 0;
begin
  select * into g from sbc.mg_games where id = p_game and status = 'live' and mode = 'room' for update;
  if not found then return; end if;
  v_sec := coalesce(g.hole_sec, (sbc.setting('golf.hole_sec'))::text::int, 180);
  if g.hole_at is null then
    update sbc.mg_games set hole_at = now() where id = p_game; return;
  end if;
  if g.hole_at > now() - make_interval(secs => v_sec) then return; end if;

  select * into c from sbc.mg_courses where id = g.course;
  v_hole := c.holes -> (g.hole - 1);
  -- ตีให้ทุกคนที่ยังค้างจนลงหลุมหมด · เพดาน 200 ช็อตรวมกันกันลูปไม่รู้จบ
  while k < 200 loop
    k := k + 1;
    select * into p from sbc.mg_players
     where game = p_game and not holed and left_at is null order by ord limit 1;
    exit when not found;
    dx := (v_hole->'cup'->>0)::float8 - p.px;
    dy := (v_hole->'cup'->>1)::float8 - p.py;
    len := sqrt(dx * dx + dy * dy);
    if len <= 0 then dx := 0; dy := -1; len := 1; end if;
    pw := len / 1179.0; if pw > 1 then pw := 1; elsif pw < 0.18 then pw := 0.18; end if;
    perform sbc.mg_do_shot(p_game, p.emp, dx / len * 220 * pw, dy / len * 220 * pw, true);
  end loop;
end $$;

-- ════════════════════════ สถานะ: นาฬิกาต่อหลุม ════════════════════════
create or replace function sbc.mg_state_json(p_game bigint, p_emp text)
returns jsonb language plpgsql stable set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; v_hole jsonb; v_n int; v_sec int;
begin
  select * into g from sbc.mg_games where id = p_game;
  if not found then return null; end if;
  select * into c from sbc.mg_courses where id = g.course;
  v_n := jsonb_array_length(c.holes);
  v_hole := c.holes -> (g.hole - 1);
  v_sec := coalesce(g.hole_sec, (sbc.setting('golf.hole_sec'))::text::int, 180);
  return jsonb_build_object(
    'id', g.id, 'course', c.code, 'course_th', c.name_th, 'diff', c.diff,
    'mode', g.mode, 'status', g.status, 'seq', g.seq,
    'now', round(extract(epoch from clock_timestamp())::numeric, 3)::float8,
    'room', g.code, 'host', g.host, 'maxp', g.maxp, 'is_host', g.host = p_emp,
    'live', true,                              -- เล่นพร้อมกัน ไม่ใช่ผลัดตาแล้ว
    'hole_sec', v_sec,
    'hole_left', case when g.hole_at is null or g.status <> 'live' then null
                      else greatest(0, v_sec - floor(extract(epoch from now() - g.hole_at))::int) end,
    'hole_no', g.hole, 'holes', v_n, 'course_par', c.par,
    'hole', v_hole,
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
               'emp', p.emp, 'name', (select sbc.display_name(e) from sbc.employees e where e.emp_id = p.emp),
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

-- ════════════════════════ เริ่มเกม / ไปหลุมถัดไป: ตั้งนาฬิกาหลุม ════════════════════════
create or replace function api.mg_begin(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.mg_games%rowtype; v_cnt int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.mg_games where id = p_game for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if g.status <> 'wait' then return sbc.err('E_MG_STATE'); end if;
  if g.host <> v_emp then return sbc.err('E_MG_HOST'); end if;
  select count(*) into v_cnt from sbc.mg_players where game = p_game and left_at is null;
  if v_cnt < 2 then return sbc.err('E_MG_FEW'); end if;
  update sbc.mg_games set status = 'live', hole_at = now(), turn = null, turn_at = null, seq = seq + 1
   where id = p_game;
  return sbc.ok(sbc.mg_state_json(p_game, v_emp));
end $$;

create or replace function api.mg_next(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; v_tee jsonb;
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
    update sbc.mg_games set status = 'done', ended_at = now(), hole_at = null, seq = seq + 1
     where id = p_game;
    perform sbc.mg_finish_stats(p_game);
    perform sbc.log_event(v_emp, 'MG_FINISH', 'mg_game', p_game::text, null,
                          jsonb_build_object('course', c.code, 'mode', g.mode));
    return sbc.ok(sbc.mg_state_json(p_game, v_emp));
  end if;

  v_tee := c.holes->(g.hole)->'tee';
  update sbc.mg_players set px = (v_tee->>0)::float8, py = (v_tee->>1)::float8,
                            strokes = 0, holed = false
   where game = p_game;
  update sbc.mg_games set hole = g.hole + 1, seq = seq + 1, hole_at = now() where id = p_game;
  return sbc.ok(sbc.mg_state_json(p_game, v_emp));
end $$;

-- สร้างห้องแบบตั้งเวลาต่อหลุมได้ (เฟส H4 จะเรียกใช้)
create or replace function api.mg_create(p_token text, p_course smallint default 1,
                                         p_max smallint default 2, p_sec smallint default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; c sbc.mg_courses%rowtype; v_id bigint; v_code text; v_tee jsonb; i int := 0; j int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into c from sbc.mg_courses where id = p_course and active;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if p_max is null or p_max < 2 or p_max > 4 then return sbc.err('E_INVALID'); end if;
  if p_sec is not null and (p_sec < 30 or p_sec > 900) then return sbc.err('E_INVALID'); end if;

  update sbc.mg_players set left_at = now()
   where emp = v_emp and left_at is null
     and game in (select id from sbc.mg_games where status in ('wait', 'live'));
  update sbc.mg_games set status = 'gone', ended_at = now()
   where status in ('wait', 'live') and mode = 'solo'
     and exists (select 1 from sbc.mg_players p where p.game = id and p.emp = v_emp);

  loop
    i := i + 1;
    v_code := '';
    for j in 1 .. 5 loop
      v_code := v_code || substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1);
    end loop;
    exit when not exists (select 1 from sbc.mg_games where code = v_code and status in ('wait', 'live'));
    if i > 12 then return sbc.err('E_SERVER'); end if;
  end loop;

  insert into sbc.mg_games (course, mode, status, code, host, maxp, hole_sec)
  values (c.id, 'room', 'wait', v_code, v_emp, p_max, p_sec) returning id into v_id;
  v_tee := c.holes->0->'tee';
  insert into sbc.mg_players (game, emp, ord, px, py)
  values (v_id, v_emp, 0, (v_tee->>0)::float8, (v_tee->>1)::float8);
  perform sbc.log_event(v_emp, 'MG_ROOM', 'mg_game', v_id::text, null,
                        jsonb_build_object('course', c.code, 'max', p_max));
  return sbc.ok(sbc.mg_state_json(v_id, v_emp));
end $$;
drop function if exists api.mg_create(text, smallint, smallint);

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
    update sbc.mg_games set status = 'gone', ended_at = now(), seq = seq + 1 where id = p_game;
  else
    if g.host = v_emp then
      update sbc.mg_games set host = (select emp from sbc.mg_players
        where game = p_game and left_at is null order by ord limit 1) where id = p_game;
    end if;
    update sbc.mg_games set seq = seq + 1 where id = p_game;
  end if;
  return sbc.ok();
end $$;
