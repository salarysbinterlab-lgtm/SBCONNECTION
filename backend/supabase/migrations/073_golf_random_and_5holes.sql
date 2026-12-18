-- =====================================================================
-- 073_golf_random_and_5holes.sql — Game Phase 2 (ข้อ 2 + ข้อ 3):
--   1) ตัดระบบความยาก/ง่ายออก → รวมทุกด่านเป็นคลังเดียว สุ่มอย่างน้อย 5 ด่านทุกตา (custom_holes)
--   2) ปรับด่านเก่าที่ยากเกินไป (Course 1 หลุม 5 "ลาดชัน" · Course 2 หลุม 4 "เขาวงกตชั้นวาง")
--      โดยคงหลุมที่ v3_verify.sql ทดสอบ (Course 1 หลุม 1 & Course 2 หลุม 5) ไว้เหมือนเดิม
--   3) สร้างด่านใหม่เพิ่มอีก 5 ด่าน (Course 3 "รวมมิตร SB" · 5 หลุม → รวมทั้งหมด 15 ด่านไม่ซ้ำ)
-- =====================================================================

-- ── 1) เพิ่มคอลัมน์ custom_holes บน sbc.mg_games สำหรับเก็บชุดหลุมสุ่มประจำรอบ ─────
alter table sbc.mg_games add column if not exists custom_holes jsonb;

-- ── 2) ปรับด่านเก่าที่ยากเกินไป (Course 1 หลุม 5 และ Course 2 หลุม 4) ────────────────
update sbc.mg_courses
   set holes = jsonb_set(
     holes, '{4}',
     sbc.mg_grid('{"n":"ลาดชัน","par":4,"w":1300,"h":950,"tee":[130,860],"cup":[1180,90],"walls":[[0,0,1300,0],[1300,0,1300,950],[1300,950,0,950],[0,950,0,0],[0,580,520,580],[520,580,520,380],[0,380,520,380],[700,580,1300,580],[700,580,700,380],[700,380,1300,380],[1060,0,1060,150]],"zones":[{"t":"rough","r":[0,640,1300,70]},{"t":"sand","r":[720,180,240,110]}],"slopes":[{"r":[0,380,1300,200],"a":[0,210]}]}'::jsonb)
   )
 where id = 1;

update sbc.mg_courses
   set holes = jsonb_set(
     holes, '{3}',
     sbc.mg_grid('{"n":"เขาวงกตชั้นวาง","par":6,"w":1200,"h":1000,"tee":[90,900],"cup":[120,90],"walls":[[0,0,1200,0],[1200,0,1200,1000],[1200,1000,0,1000],[0,1000,0,0],[0,680,940,680],[260,360,1200,360]],"zones":[{"t":"sand","r":[980,730,160,90]},{"t":"sand","r":[30,400,160,90]},{"t":"rough","r":[360,440,480,120]}]}'::jsonb)
   )
 where id = 2;

-- ── 3) สร้างด่านใหม่เพิ่มอีก 5 ด่าน (Course 3 "รวมมิตร SB" · รวมคลังเป็น 15 ด่าน) ─────
insert into sbc.mg_courses (id, code, name_th, name_en, diff, par, holes, sort, active)
select 3, 'arena', 'รวมมิตร SB', 'SB Arena', 0, 17,
       (select jsonb_agg(sbc.mg_grid(h) order by o)
          from jsonb_array_elements('[
            {"n":"พินบอลแล็บ","par":3,"w":1000,"h":650,"tee":[110,325],"cup":[890,325],"walls":[[0,0,1000,0],[1000,0,1000,650],[1000,650,0,650],[0,650,0,0]],"bumps":[[380,210,36],[380,440,36],[560,325,42],[700,190,34],[700,460,34]]},
            {"n":"สะพานข้ามน้ำ","par":3,"w":1100,"h":700,"tee":[110,350],"cup":[990,350],"walls":[[0,0,1100,0],[1100,0,1100,700],[1100,700,0,700],[0,700,0,0]],"zones":[{"t":"water","r":[380,0,340,220]},{"t":"water","r":[380,480,340,220]}],"bumps":[[550,255,26],[550,445,26]]},
            {"n":"ทางด่วนบูสต์","par":3,"w":1200,"h":750,"tee":[120,620],"cup":[1060,140],"walls":[[0,0,1200,0],[1200,0,1200,750],[1200,750,0,750],[0,750,0,0],[0,420,820,420]],"zones":[{"t":"sand","r":[520,70,200,100]}],"boost":[{"r":[220,520,240,120],"k":1.35}],"bumps":[[1120,660,44]]},
            {"n":"ท่อวาร์ปคู่","par":4,"w":1200,"h":800,"tee":[120,680],"cup":[1060,130],"walls":[[0,0,1200,0],[1200,0,1200,800],[1200,800,0,800],[0,800,0,0],[0,440,1200,440]],"zones":[{"t":"ice","r":[420,120,260,140]}],"pipes":[{"a":[280,560],"b":[200,300],"r":34},{"a":[980,680],"b":[840,240],"r":34}]},
            {"n":"ประตูกลสายพาน","par":4,"w":1250,"h":800,"tee":[120,680],"cup":[1120,140],"walls":[[0,0,1250,0],[1250,0,1250,800],[1250,800,0,800],[0,800,0,0],[0,420,480,420],[720,420,1250,420]],"slopes":[{"r":[220,100,760,160],"a":[115,0],"kind":"conv"}],"bumps":[[920,280,36]],"gates":[{"a":[480,420,720,420],"d":[240,0],"p":4.0}]}
          ]'::jsonb) with ordinality t(h, o)),
       3, true
on conflict (id) do update set holes = excluded.holes, par = excluded.par,
       name_th = excluded.name_th, name_en = excluded.name_en, diff = excluded.diff, sort = excluded.sort, active = true;

-- ── 4) Helper: สุ่มด่านอย่างน้อย 5 ด่านจากทุกคอร์สที่เปิดอยู่ (ยาก-ง่ายปนกัน) ───────────
create or replace function sbc.mg_random_holes(p_count int default 5)
returns jsonb language sql volatile set search_path = pg_catalog, sbc as $$
  select coalesce((
    select jsonb_agg(h) from (
      select h from sbc.mg_courses c, jsonb_array_elements(c.holes) h
       where c.active
       order by random()
       limit greatest(5, least(10, coalesce(p_count, 5)))
    ) q
  ), '[]'::jsonb);
$$;

-- ── 5) อัปเดต 7 ฟังก์ชันกอล์ฟให้รองรับ g.custom_holes (สุ่ม 5 ด่าน) ──────────────────
create or replace function sbc.mg_do_shot(p_game bigint, p_emp text, p_dx float8, p_dy float8,
                                          p_auto boolean default false)
returns jsonb language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; p sbc.mg_players%rowtype;
        v_holes jsonb; v_hole jsonb; v_par int; v_sim jsonb; v_n int;
        v_ox float8; v_oy float8; v_rel int; v_t0 float8;
begin
  select * into g from sbc.mg_games where id = p_game;
  select * into c from sbc.mg_courses where id = g.course;
  select * into p from sbc.mg_players where game = p_game and emp = p_emp for update;
  if not found or p.holed then return sbc.err('E_MG_HOLED'); end if;

  v_holes := coalesce(g.custom_holes, c.holes);
  v_hole := v_holes -> (g.hole - 1);
  v_par  := (v_hole->>'par')::int;

  v_t0 := round(extract(epoch from clock_timestamp())::numeric, 3)::float8;
  v_ox := p.px; v_oy := p.py;
  v_sim := sbc.mg_sim(v_hole, p.px, p.py, p_dx, p_dy, v_t0);
  if not (v_sim->>'ok')::boolean then return sbc.err('E_INVALID'); end if;

  v_n := p.strokes + 1;
  if (v_sim->>'water')::boolean then
    v_n := v_n + 1;
    p.px := v_ox; p.py := v_oy;
  else
    p.px := (v_sim->>'x')::float8; p.py := (v_sim->>'y')::float8;
  end if;
  p.holed := (v_sim->>'holed')::boolean;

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
                                   'holed', p.holed, 'forced', false, 'auto', p_auto));
end $$;

create or replace function sbc.mg_tick(p_game bigint) returns void
language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; p sbc.mg_players%rowtype;
        v_sec int; v_holes jsonb; v_hole jsonb; dx float8; dy float8; len float8; k int := 0;
begin
  select * into g from sbc.mg_games where id = p_game and status = 'live' and mode = 'room' for update;
  if not found then return; end if;
  v_sec := coalesce(g.turn_sec, (sbc.setting('golf.turn_sec'))::text::int, 20);
  if g.turn is null then
    if exists (select 1 from sbc.mg_players where game = p_game and not holed and left_at is null)
      then perform sbc.mg_turn_next(p_game); end if;
    return;
  end if;
  select * into c from sbc.mg_courses where id = g.course;
  v_holes := coalesce(g.custom_holes, c.holes);
  while k < 24 loop
    k := k + 1;
    select * into g from sbc.mg_games where id = p_game;
    exit when g.turn is null or g.status <> 'live';
    exit when g.turn_at is null or g.turn_at > now() - make_interval(secs => v_sec + 2);
    select * into p from sbc.mg_players where game = p_game and emp = g.turn;
    exit when not found;
    v_hole := v_holes -> (g.hole - 1);
    dx := (v_hole->'cup'->>0)::float8 - p.px;
    dy := (v_hole->'cup'->>1)::float8 - p.py;
    len := sqrt(dx * dx + dy * dy);
    if len <= 0 then dx := 0; dy := -1; len := 1; end if;
    perform sbc.mg_do_shot(p_game, g.turn, dx / len * 110, dy / len * 110, true);
    perform sbc.mg_turn_next(p_game);
  end loop;
end $$;

create or replace function sbc.mg_state_json(p_game bigint, p_emp text)
returns jsonb language plpgsql stable set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; v_holes jsonb; v_hole jsonb; v_n int; v_sec int; v_par int;
begin
  select * into g from sbc.mg_games where id = p_game;
  if not found then return null; end if;
  v_sec := coalesce(g.turn_sec, (sbc.setting('golf.turn_sec'))::text::int, 20);
  select * into c from sbc.mg_courses where id = g.course;
  v_holes := coalesce(g.custom_holes, c.holes);
  v_n := jsonb_array_length(v_holes);
  v_hole := v_holes -> (g.hole - 1);
  v_par := case when g.custom_holes is not null
                then coalesce((select sum((h->>'par')::int) from jsonb_array_elements(v_holes) h), 18)
                else c.par end;
  return jsonb_build_object(
    'id', g.id,
    'course', case when g.custom_holes is not null then 'random' else c.code end,
    'course_th', case when g.custom_holes is not null then 'สุ่ม 5 ด่าน' else c.name_th end,
    'diff', 0,
    'mode', g.mode, 'status', g.status, 'seq', g.seq,
    'now', round(extract(epoch from clock_timestamp())::numeric, 3)::float8,
    'room', g.code, 'host', g.host, 'maxp', g.maxp, 'is_host', g.host = p_emp,
    'turn', g.turn, 'my_turn', g.turn = p_emp, 'turn_sec', v_sec,
    'turn_left', case when g.turn_at is null then null
                      else greatest(0, v_sec - floor(extract(epoch from now() - g.turn_at))::int) end,
    'hole_no', g.hole, 'holes', v_n, 'course_par', v_par,
    'hole', v_hole,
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
    'last', (select jsonb_build_object('id', sh.id, 'emp', sh.emp, 'n', sh.n, 'res', sh.res)
               from sbc.mg_shots sh where sh.game = g.id and sh.hole = g.hole
               order by sh.id desc limit 1),
    'shots', coalesce((
      select jsonb_agg(jsonb_build_object('id', q.id, 'emp', q.emp, 'n', q.n, 'res', q.res) order by q.id asc)
        from (select sh.id, sh.emp, sh.n, sh.res from sbc.mg_shots sh
               where sh.game = g.id and sh.hole = g.hole
               order by sh.id desc limit 10) q), '[]'::jsonb));
end $$;

create or replace function api.mg_lobby(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  perform sbc.mg_cleanup_stale();
  return sbc.ok(jsonb_build_object(
    'mine', (select g.id from sbc.mg_games g join sbc.mg_players p on p.game = g.id
              where p.emp = v_emp and p.left_at is null and g.status in ('wait', 'live')
              order by g.id desc limit 1),
    'rooms', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', g.id, 'code', g.code,
               'course', case when g.custom_holes is not null then 'สุ่ม 5 ด่าน' else c.name_th end,
               'maxp', g.maxp,
               'host', (select sbc.display_name(e) from sbc.employees e where e.emp_id = g.host),
               'n', (select count(*) from sbc.mg_players p where p.game = g.id and p.left_at is null))
             order by g.id desc)
      from sbc.mg_games g join sbc.mg_courses c on c.id = g.course
      where g.status = 'wait' and g.created_at > now() - interval '30 minutes'
        and (select count(*) from sbc.mg_players p where p.game = g.id and p.left_at is null) between 1 and g.maxp - 1
      limit 12), '[]'::jsonb)));
end $$;

create or replace function api.mg_start(p_token text, p_course smallint default 0)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; c sbc.mg_courses%rowtype; v_custom jsonb := null; v_holes jsonb; v_id bigint; v_tee jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if coalesce(p_course, 0) = 0 then
    select * into c from sbc.mg_courses where active order by id limit 1;
    v_custom := sbc.mg_random_holes(5);
  else
    select * into c from sbc.mg_courses where id = p_course and active;
  end if;
  if not found then return sbc.err('E_NOT_FOUND'); end if;

  perform sbc.mg_cleanup_stale();
  perform sbc.mg_leave_others(v_emp, null);

  insert into sbc.mg_games (course, mode, custom_holes)
  values (c.id, 'solo', v_custom) returning id into v_id;
  v_holes := coalesce(v_custom, c.holes);
  v_tee := v_holes->0->'tee';
  insert into sbc.mg_players (game, emp, ord, px, py)
  values (v_id, v_emp, 0, (v_tee->>0)::float8, (v_tee->>1)::float8);
  perform sbc.log_event(v_emp, 'MG_START', 'mg_game', v_id::text, null,
                        jsonb_build_object('course', case when v_custom is not null then 'random' else c.code end));
  return sbc.ok(sbc.mg_state_json(v_id, v_emp));
end $$;

create or replace function api.mg_create(p_token text, p_course smallint default 0,
                                         p_max smallint default 2, p_sec smallint default 25)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; c sbc.mg_courses%rowtype; v_custom jsonb := null; v_holes jsonb;
        v_id bigint; v_code text; v_tee jsonb; i int := 0; j int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if coalesce(p_course, 0) = 0 then
    select * into c from sbc.mg_courses where active order by id limit 1;
    v_custom := sbc.mg_random_holes(5);
  else
    select * into c from sbc.mg_courses where id = p_course and active;
  end if;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if p_max is null or p_max < 2 or p_max > 4 then return sbc.err('E_INVALID'); end if;
  if p_sec is not null and (p_sec < 10 or p_sec > 120) then return sbc.err('E_INVALID'); end if;

  perform sbc.mg_cleanup_stale();
  perform sbc.mg_leave_others(v_emp, null);

  loop
    i := i + 1;
    v_code := '';
    for j in 1 .. 5 loop
      v_code := v_code || substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1);
    end loop;
    exit when not exists (select 1 from sbc.mg_games where code = v_code and status in ('wait', 'live'));
    if i > 12 then return sbc.err('E_SERVER'); end if;
  end loop;

  insert into sbc.mg_games (course, mode, status, code, host, maxp, turn_sec, custom_holes)
  values (c.id, 'room', 'wait', v_code, v_emp, p_max, coalesce(p_sec, 25), v_custom) returning id into v_id;
  v_holes := coalesce(v_custom, c.holes);
  v_tee := v_holes->0->'tee';
  insert into sbc.mg_players (game, emp, ord, px, py)
  values (v_id, v_emp, 0, (v_tee->>0)::float8, (v_tee->>1)::float8);
  perform sbc.log_event(v_emp, 'MG_ROOM', 'mg_game', v_id::text, null,
                        jsonb_build_object('course', case when v_custom is not null then 'random' else c.code end, 'max', p_max));
  return sbc.ok(sbc.mg_state_json(v_id, v_emp));
end $$;

create or replace function api.mg_join(p_token text, p_code text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; v_holes jsonb; v_tee jsonb; v_cnt int; v_ord int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  perform sbc.mg_cleanup_stale();
  select * into g from sbc.mg_games
   where code = upper(trim(coalesce(p_code, ''))) and status in ('wait', 'live') for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;

  if exists (select 1 from sbc.mg_players where game = g.id and emp = v_emp) then
    perform sbc.mg_leave_others(v_emp, g.id);
    update sbc.mg_players set left_at = null where game = g.id and emp = v_emp;
    update sbc.mg_games set seq = seq + 1 where id = g.id;
    return sbc.ok(sbc.mg_state_json(g.id, v_emp));
  end if;
  if g.status <> 'wait' then return sbc.err('E_MG_STATE'); end if;
  select count(*) into v_cnt from sbc.mg_players where game = g.id and left_at is null;
  if v_cnt >= g.maxp then return sbc.err('E_MG_FULL'); end if;

  perform sbc.mg_leave_others(v_emp, g.id);

  select * into c from sbc.mg_courses where id = g.course;
  v_holes := coalesce(g.custom_holes, c.holes);
  v_tee := v_holes->0->'tee';
  select coalesce(max(ord), -1) + 1 into v_ord from sbc.mg_players where game = g.id;
  insert into sbc.mg_players (game, emp, ord, px, py)
  values (g.id, v_emp, v_ord, (v_tee->>0)::float8, (v_tee->>1)::float8);
  update sbc.mg_games set seq = seq + 1 where id = g.id;
  return sbc.ok(sbc.mg_state_json(g.id, v_emp));
end $$;

create or replace function api.mg_next(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; v_holes jsonb; v_tee jsonb; v_first text;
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
  v_holes := coalesce(g.custom_holes, c.holes);
  if g.hole >= jsonb_array_length(v_holes) then
    update sbc.mg_games set status = 'done', ended_at = now(), turn = null, turn_at = null, seq = seq + 1
     where id = p_game;
    perform sbc.mg_finish_stats(p_game);
    perform sbc.log_event(v_emp, 'MG_FINISH', 'mg_game', p_game::text, null,
                          jsonb_build_object('course', case when g.custom_holes is not null then 'random' else c.code end, 'mode', g.mode));
    return sbc.ok(sbc.mg_state_json(p_game, v_emp));
  end if;

  v_tee := v_holes->(g.hole)->'tee';
  update sbc.mg_players set px = (v_tee->>0)::float8, py = (v_tee->>1)::float8,
                            strokes = 0, holed = false
   where game = p_game;
  select emp into v_first from sbc.mg_players
   where game = p_game and left_at is null order by ord limit 1;
  update sbc.mg_games set hole = g.hole + 1, seq = seq + 1,
         turn = case when g.mode = 'room' then v_first else null end,
         turn_at = case when g.mode = 'room' then now() else null end
   where id = p_game;
  return sbc.ok(sbc.mg_state_json(p_game, v_emp));
end $$;

insert into sbc.migrations(name) values ('073_golf_random_and_5holes') on conflict do nothing;
notify pgrst, 'reload schema';
