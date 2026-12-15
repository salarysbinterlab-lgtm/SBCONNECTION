-- 051_minigolf_nocap.sql — มินิกอล์ฟ SB: เลิกเพดานจำนวนครั้งต่อหลุม (ตามที่ผู้ใช้สั่ง)
--
-- เดิม: ตีได้สูงสุดพาร์ + 4 ครบแล้วบังคับจบหลุม บันทึกเป็นเพดานนั้น
-- ใหม่: **ตีได้เรื่อย ๆ จนกว่าจะลงหลุม สกอร์ + ไปเรื่อย ๆ** แบบ stroke play ของกอล์ฟจริง
--       ไม่มีปุ่มยอมแพ้หลุม ไม่มีการข้ามคน
--
-- ⚠ ผลข้างเคียงที่ต้องรับมือ: เพดานเคยเป็นตัวกันไม่ให้คนหนึ่งตีไม่ลงแล้วกั้นทั้งห้องไว้
--   พอไม่มีเพดานแล้ว สิ่งเดียวที่ทำให้ห้องเดินต่อคือ "หมดเวลาตา 20 วินาที แล้วระบบตีให้"
--   ของเดิมตีไปทางหลุมด้วยแรงครึ่งหนึ่งเสมอ ซึ่งไม่การันตีว่าจะเข้าใกล้ขึ้น
--   จึงเปลี่ยนเป็นเล็งแรงให้พอดีกับระยะที่เหลือ เพื่อให้ลูกค่อย ๆ เข้าหาหลุมจนลงจริง

-- ════════════════════════ การตี: ไม่มีเพดานแล้ว ════════════════════════
create or replace function sbc.mg_do_shot(p_game bigint, p_emp text, p_dx float8, p_dy float8,
                                          p_auto boolean default false)
returns jsonb language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; p sbc.mg_players%rowtype;
        v_hole jsonb; v_par int; v_sim jsonb; v_n int;
        v_ox float8; v_oy float8; v_rel int; v_t0 float8;
begin
  select * into g from sbc.mg_games where id = p_game;
  select * into c from sbc.mg_courses where id = g.course;
  select * into p from sbc.mg_players where game = p_game and emp = p_emp for update;
  if not found or p.holed then return sbc.err('E_MG_HOLED'); end if;

  v_hole := c.holes -> (g.hole - 1);
  v_par  := (v_hole->>'par')::int;

  v_t0 := round(extract(epoch from clock_timestamp())::numeric, 3)::float8;
  v_ox := p.px; v_oy := p.py;
  v_sim := sbc.mg_sim(v_hole, p.px, p.py, p_dx, p_dy, v_t0);
  if not (v_sim->>'ok')::boolean then return sbc.err('E_INVALID'); end if;

  v_n := p.strokes + 1;
  if (v_sim->>'water')::boolean then
    v_n := v_n + 1;                       -- ตกน้ำ/ออกนอกสนาม: ปรับ 1 ตี กลับที่เดิม
    p.px := v_ox; p.py := v_oy;
  else
    p.px := (v_sim->>'x')::float8; p.py := (v_sim->>'y')::float8;
  end if;
  p.holed := (v_sim->>'holed')::boolean;   -- จบหลุมเมื่อ "ลงหลุม" อย่างเดียว ไม่มีเงื่อนไขอื่น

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

-- ════════════════════════ ตีอัตโนมัติให้เข้าใกล้หลุมจริง ════════════════════════
-- นี่คือสิ่งเดียวที่กันห้องค้างแล้ว จึงต้องทำให้ลู่เข้าหาหลุม ไม่ใช่ตีมั่ว ๆ ด้วยแรงเท่าเดิมทุกครั้ง
-- เต็มแรงกลิ้งได้ราว 813 หน่วยบนหญ้า จึงเทียบแรงจากระยะที่เหลือตรง ๆ
create or replace function sbc.mg_tick(p_game bigint) returns void
language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; p sbc.mg_players%rowtype;
        v_sec int := coalesce((sbc.setting('golf.turn_sec'))::text::int, 20);
        v_hole jsonb; dx float8; dy float8; len float8; k int := 0; pw float8;
begin
  select * into g from sbc.mg_games where id = p_game and status = 'live' and mode = 'room' for update;
  if not found then return; end if;
  if g.turn is null then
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
    -- แรงพอดีระยะ: ใกล้แล้วเบา ไกลแล้วแรง · ขั้นต่ำ 0.18 เพื่อให้ขยับเสมอ
    pw := len / 813.0; if pw > 1 then pw := 1; elsif pw < 0.18 then pw := 0.18; end if;
    perform sbc.mg_do_shot(p_game, g.turn, dx / len * 220 * pw, dy / len * 220 * pw, true);
    perform sbc.mg_turn_next(p_game);
  end loop;
end $$;

-- ════════════════════════ สถานะ: ไม่ส่งเพดานแล้ว ════════════════════════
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

-- ข้อความเพดานไม่ได้ใช้แล้ว แต่ยังเก็บไว้เผื่อเกมเก่าที่ค้างอยู่อ้างถึง
update sbc.messages set th = 'ตีครบจำนวนสูงสุดของหลุมนี้แล้ว (ไม่ใช้แล้ว)',
                        en = 'Stroke limit reached (no longer used)'
 where code = 'E_MG_CAP';
