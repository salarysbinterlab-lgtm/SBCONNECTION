-- ════════ #0147 · มินิกอล์ฟ: กลับไปผลัดกันพัตแบบเดิม ════════
-- ผู้ใช้สั่ง: "กลับไปใช้ระบบเดิม reroll ใช้แบบสลับกัน put เหมือนเดิม แค่นั้น"
--
-- #0136 (054) เปลี่ยนเป็นเล่นพร้อมกันแบบเงา ซึ่งเร็วกว่ามาก (1.5 นาที เทียบกับ 10.3 นาที)
-- แต่ผู้ใช้ลองแล้วขอกลับไปผลัดตา รอบนี้จึงคืนพฤติกรรมเดิมของ 049/051 กลับมา
--
-- สิ่งที่ "ไม่" ถอยกลับ เพราะเป็นคนละเรื่องกับการผลัดตาและผู้ใช้ไม่ได้ขอให้เอาออก:
--   เมนูสร้างห้อง (เลือกด่าน/จำนวนคน/เวลา) · ชวนเพื่อนจากรายชื่อ · การ์ดเชิญในแชท
--   หน้า loading · ไม่จำกัดจำนวนตี · แผนที่ 2 · แรงตีสูงสุด 1300
--
-- ⚠ ต้อง drop api.mg_create ตัวเก่าก่อน เพราะ 054 สร้างแบบ 4 พารามิเตอร์ไว้
--   และ p_sec เปลี่ยนความหมายจาก "วินาทีต่อหลุม" เป็น "วินาทีต่อตา" ตามระบบผลัดตา

-- ── เวลาต่อตา เก็บเป็นรายห้อง (เมนูสร้างห้องให้เลือกได้ จึงต้องมีผลจริง) ──
--    054 เคยเก็บเป็น hole_sec (วินาทีต่อหลุม) คนละความหมาย จึงใช้คอลัมน์ใหม่ ไม่ทับของเดิม
alter table sbc.mg_games add column if not exists turn_sec smallint;
update sbc.mg_games set turn_sec = 25 where turn_sec is null;

-- ── ตีได้เฉพาะตาตัวเอง ──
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

-- ── หมดเวลาตา = ตีอัตโนมัติให้คนนั้นแล้วเปลี่ยนตา (ไม่ใช่เล่นรวดทั้งหลุมแบบ 054) ──
create or replace function sbc.mg_tick(p_game bigint) returns void
language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; p sbc.mg_players%rowtype;
        v_sec int;
        v_hole jsonb; dx float8; dy float8; len float8; k int := 0;
begin
  select * into g from sbc.mg_games where id = p_game and status = 'live' and mode = 'room' for update;
  if not found then return; end if;
  v_sec := coalesce(g.turn_sec, (sbc.setting('golf.turn_sec'))::text::int, 20);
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

-- ── สถานะ: ส่ง turn / my_turn / turn_left กลับมา (แทน live / hole_left) ──
create or replace function sbc.mg_state_json(p_game bigint, p_emp text)
returns jsonb language plpgsql stable set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; v_hole jsonb; v_n int; v_sec int;
begin
  select * into g from sbc.mg_games where id = p_game;
  if not found then return null; end if;
  v_sec := coalesce(g.turn_sec, (sbc.setting('golf.turn_sec'))::text::int, 20);
  select * into c from sbc.mg_courses where id = g.course;
  v_n := jsonb_array_length(c.holes);
  v_hole := c.holes -> (g.hole - 1);
  return jsonb_build_object(
    'id', g.id, 'course', c.code, 'course_th', c.name_th, 'diff', c.diff,
    'mode', g.mode, 'status', g.status, 'seq', g.seq,
    'now', round(extract(epoch from clock_timestamp())::numeric, 3)::float8,
    'room', g.code, 'host', g.host, 'maxp', g.maxp, 'is_host', g.host = p_emp,
    'turn', g.turn, 'my_turn', g.turn = p_emp, 'turn_sec', v_sec,
    'turn_left', case when g.turn_at is null then null
                      else greatest(0, v_sec - floor(extract(epoch from now() - g.turn_at))::int) end,
    'hole_no', g.hole, 'holes', v_n, 'course_par', c.par,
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
    'last', (select jsonb_build_object('emp', sh.emp, 'n', sh.n, 'res', sh.res)
               from sbc.mg_shots sh where sh.game = g.id and sh.hole = g.hole
               order by sh.id desc limit 1));
end $$;

-- ── เริ่มเกม / หลุมถัดไป: ตั้งตาแรกและนาฬิกาตา ──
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

-- ── สร้างห้อง: เก็บเมนูเลือกเวลาไว้ แต่เป็นวินาทีต่อตา ──
drop function if exists api.mg_create(text, smallint, smallint, smallint);
drop function if exists api.mg_create(text, smallint, smallint);
create or replace function api.mg_create(p_token text, p_course smallint default 1,
                                         p_max smallint default 2, p_sec smallint default 25)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; c sbc.mg_courses%rowtype; v_id bigint; v_code text; v_tee jsonb; i int := 0; j int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into c from sbc.mg_courses where id = p_course and active;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if p_max is null or p_max < 2 or p_max > 4 then return sbc.err('E_INVALID'); end if;
  -- วินาทีต่อตา (ไม่ใช่ต่อหลุมแบบ 054) ช่วงที่เล่นจริงได้คือ 10-120 วินาที
  if p_sec is not null and (p_sec < 10 or p_sec > 120) then return sbc.err('E_INVALID'); end if;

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

  insert into sbc.mg_games (course, mode, status, code, host, maxp, turn_sec)
  values (c.id, 'room', 'wait', v_code, v_emp, p_max, p_sec) returning id into v_id;
  v_tee := c.holes->0->'tee';
  insert into sbc.mg_players (game, emp, ord, px, py)
  values (v_id, v_emp, 0, (v_tee->>0)::float8, (v_tee->>1)::float8);
  perform sbc.log_event(v_emp, 'MG_ROOM', 'mg_game', v_id::text, null,
                        jsonb_build_object('course', c.code, 'max', p_max));
  return sbc.ok(sbc.mg_state_json(v_id, v_emp));
end $$;

grant execute on function api.mg_shoot(text, bigint, float8, float8) to anon, authenticated;
grant execute on function api.mg_begin(text, bigint) to anon, authenticated;
grant execute on function api.mg_next(text, bigint) to anon, authenticated;
grant execute on function api.mg_create(text, smallint, smallint, smallint) to anon, authenticated;
