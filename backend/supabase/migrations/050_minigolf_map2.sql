-- 050_minigolf_map2.sql — มินิกอล์ฟ SB: กลไกใหม่ + แผนที่ 2 "ในแล็บ SB" (เฟส G5)
--
-- กลไกที่เพิ่ม
--   ท่อเทเลพอร์ต (pipes)  — เข้าปากหนึ่ง ออกอีกปาก เก็บความเร็วไว้ 80%
--   แทรมโพลีน (boost)     — เหยียบแล้วดีดแรงขึ้น ×1.25 คิดครั้งเดียวตอนเข้า ไม่ใช่ทุกสเต็ปที่อยู่บนนั้น
--   สายพาน (slopes kind=conv) — ฟิสิกส์เหมือนทางลาดทุกอย่าง ต่างแค่รูปที่วาด จึงไม่ต้องเพิ่มกลไกใหม่
--   ประตูเลื่อน (gates)   — ผนังที่เลื่อนไป-กลับตามเวลา ต้องรอจังหวะถึงจะผ่านได้
--
-- ⚠ สองเรื่องที่เปลี่ยนจากที่ร่างไว้ในเอกสารออกแบบ และเหตุผล
--   1) "ประตูหมุน" → "ประตูเลื่อน"
--      การหมุนต้องใช้ sin/cos ซึ่งมาตรฐาน IEEE ไม่ได้บังคับให้ปัดเศษเหมือนกันทุกเครื่อง
--      ต่างกันแค่บิตสุดท้ายแล้วเดินต่ออีกพันกว่าสเต็ป ผลจะไปคนละทาง = หน้าเว็บกับฐานไม่ตรงกัน
--      ประตูเลื่อนให้โจทย์เดียวกัน (ต้องรอจังหวะ) แต่ใช้แค่บวกลบคูณหาร ซึ่งตรงกันแน่นอน
--   2) "ลิฟต์ขึ้นชั้นบน" → "ทางลาดขึ้น + ประตูเลื่อน"
--      ตอนออกแบบเกมที่ 2 สรุปไว้แล้วว่าการเรียงภาพตามแกน Y รองรับได้ชั้นเดียว
--      ลิฟต์จริงต้องมีสองชั้นซ้อนกัน ซึ่งระบบวาดภาพตอนนี้ทำไม่ได้ถ้าไม่รื้อ
--
-- ⚠ เวลา: ประตูเลื่อนคิดตำแหน่งจากเวลา ฐานจึงต้องเป็นคนกำหนดเวลาเริ่มช็อต (t0) และส่งกลับมา
--   หน้าเว็บห้ามเดาเวลาเอง ไม่งั้นจะเลือกจังหวะที่ประตูเปิดได้ตามใจ
--   หลุมที่มีประตู หน้าเว็บจะรอผลจากฐานก่อนค่อยเล่นภาพ (ฐานตอบใน ~10 มิลลิวินาที จึงแทบไม่รู้สึก)

-- ════════════════════════ ฟิสิกส์ (เพิ่ม p_t0) ════════════════════════
drop function if exists sbc.mg_sim(jsonb, float8, float8, float8, float8);
create or replace function sbc.mg_sim(p_hole jsonb, p_x float8, p_y float8,
                                      p_dx float8, p_dy float8, p_t0 float8 default 0)
returns jsonb language plpgsql immutable set search_path = pg_catalog as $$
declare
  DT   float8 := 1.0 / 240;
  R    float8 := 7;
  V0   float8 := 900;
  DRAG float8 := 220;
  STOP float8 := 12;
  CR   float8 := 14;
  CV   float8 := 420;
  WE   float8 := 0.78;
  BE   float8 := 1.25;
  MAXN int := 1920;

  w float8 := (p_hole->>'w')::float8;
  h float8 := (p_hole->>'h')::float8;
  cux float8 := (p_hole->'cup'->>0)::float8;
  cuy float8 := (p_hole->'cup'->>1)::float8;
  gs float8 := (p_hole->>'gs')::float8;
  gw int := (p_hole->>'gw')::int;
  gh int := (p_hole->>'gh')::int;

  wx1 float8[]; wy1 float8[]; wx2 float8[]; wy2 float8[];
  goff int[]; gidx int[];
  zc int[]; zx float8[]; zy float8[]; zw float8[]; zh float8[]; nz int := 0;
  sx float8[]; sy float8[]; sw float8[]; sh float8[]; sax float8[]; say float8[]; ns int := 0;
  bpx float8[]; bpy float8[]; bpr float8[]; nb int := 0;
  pax float8[]; pay float8[]; pbx float8[]; pby float8[]; ppr float8[]; np int := 0;
  box float8[]; boy float8[]; bow float8[]; boh float8[]; bok float8[]; nbo int := 0;
  gx1 float8[]; gy1 float8[]; gx2 float8[]; gy2 float8[]; gdx float8[]; gdy float8[]; gp float8[]; ng int := 0;

  x float8 := p_x; y float8 := p_y;
  vx float8; vy float8; len float8; pw float8;
  n int := 0; i int; k int; c int; a int; b int;
  nx float8; ny float8; sp float8;
  ax float8; ay float8; bxx float8; byy float8;
  ex float8; ey float8; tt float8; px float8; py float8;
  ddx float8; ddy float8; d float8; vn float8; fr float8;
  ph float8; u float8; ox float8; oy float8;
  holed boolean := false; water boolean := false;
  path jsonb := '[]'::jsonb;
  hits int; cool int := 0; inbo int := -1; nowbo int;
begin
  len := sqrt(p_dx * p_dx + p_dy * p_dy);
  if len <= 0 then return jsonb_build_object('ok', false, 'err', 'E_ZERO'); end if;
  pw := len / DRAG; if pw > 1 then pw := 1; end if;
  vx := p_dx / len * V0 * pw;
  vy := p_dy / len * V0 * pw;

  select array_agg((e->>0)::float8 order by o), array_agg((e->>1)::float8 order by o),
         array_agg((e->>2)::float8 order by o), array_agg((e->>3)::float8 order by o)
    into wx1, wy1, wx2, wy2
    from jsonb_array_elements(coalesce(p_hole->'walls','[]'::jsonb)) with ordinality t(e, o);
  select array_agg(v::int order by o) into goff
    from jsonb_array_elements_text(p_hole->'goff') with ordinality t(v, o);
  select array_agg(v::int order by o) into gidx
    from jsonb_array_elements_text(coalesce(p_hole->'gidx','[]'::jsonb)) with ordinality t(v, o);
  gidx := coalesce(gidx, array[]::int[]);

  select array_agg(case e->>'t' when 'rough' then 1 when 'ice' then 2 when 'sand' then 3 else 4 end order by o),
         array_agg((e->'r'->>0)::float8 order by o), array_agg((e->'r'->>1)::float8 order by o),
         array_agg((e->'r'->>2)::float8 order by o), array_agg((e->'r'->>3)::float8 order by o)
    into zc, zx, zy, zw, zh
    from jsonb_array_elements(coalesce(p_hole->'zones','[]'::jsonb)) with ordinality t(e, o);
  nz := coalesce(array_length(zc, 1), 0);

  select array_agg((e->'r'->>0)::float8 order by o), array_agg((e->'r'->>1)::float8 order by o),
         array_agg((e->'r'->>2)::float8 order by o), array_agg((e->'r'->>3)::float8 order by o),
         array_agg((e->'a'->>0)::float8 order by o), array_agg((e->'a'->>1)::float8 order by o)
    into sx, sy, sw, sh, sax, say
    from jsonb_array_elements(coalesce(p_hole->'slopes','[]'::jsonb)) with ordinality t(e, o);
  ns := coalesce(array_length(sx, 1), 0);

  select array_agg((e->>0)::float8 order by o), array_agg((e->>1)::float8 order by o),
         array_agg((e->>2)::float8 order by o)
    into bpx, bpy, bpr
    from jsonb_array_elements(coalesce(p_hole->'bumps','[]'::jsonb)) with ordinality t(e, o);
  nb := coalesce(array_length(bpx, 1), 0);

  -- ท่อเทเลพอร์ต
  select array_agg((e->'a'->>0)::float8 order by o), array_agg((e->'a'->>1)::float8 order by o),
         array_agg((e->'b'->>0)::float8 order by o), array_agg((e->'b'->>1)::float8 order by o),
         array_agg(coalesce((e->>'r')::float8, 24) order by o)
    into pax, pay, pbx, pby, ppr
    from jsonb_array_elements(coalesce(p_hole->'pipes','[]'::jsonb)) with ordinality t(e, o);
  np := coalesce(array_length(pax, 1), 0);

  -- แทรมโพลีน
  select array_agg((e->'r'->>0)::float8 order by o), array_agg((e->'r'->>1)::float8 order by o),
         array_agg((e->'r'->>2)::float8 order by o), array_agg((e->'r'->>3)::float8 order by o),
         array_agg(coalesce((e->>'k')::float8, 1.25) order by o)
    into box, boy, bow, boh, bok
    from jsonb_array_elements(coalesce(p_hole->'boost','[]'::jsonb)) with ordinality t(e, o);
  nbo := coalesce(array_length(box, 1), 0);

  -- ประตูเลื่อน
  select array_agg((e->'a'->>0)::float8 order by o), array_agg((e->'a'->>1)::float8 order by o),
         array_agg((e->'a'->>2)::float8 order by o), array_agg((e->'a'->>3)::float8 order by o),
         array_agg((e->'d'->>0)::float8 order by o), array_agg((e->'d'->>1)::float8 order by o),
         array_agg(coalesce((e->>'p')::float8, 4) order by o)
    into gx1, gy1, gx2, gy2, gdx, gdy, gp
    from jsonb_array_elements(coalesce(p_hole->'gates','[]'::jsonb)) with ordinality t(e, o);
  ng := coalesce(array_length(gx1, 1), 0);

  path := path || jsonb_build_array(round(x::numeric, 2), round(y::numeric, 2));

  while n < MAXN loop
    n := n + 1;

    fr := 0.99546930;
    for i in 1 .. nz loop
      if x >= zx[i] and x <= zx[i] + zw[i] and y >= zy[i] and y <= zy[i] + zh[i] then
        if    zc[i] = 1 then fr := 0.98595695;
        elsif zc[i] = 2 then fr := 0.99849661;
        elsif zc[i] = 3 then fr := 0.97669811;
        else  water := true;
        end if;
        exit;
      end if;
    end loop;
    exit when water;

    for i in 1 .. ns loop
      if x >= sx[i] and x <= sx[i] + sw[i] and y >= sy[i] and y <= sy[i] + sh[i] then
        vx := vx + sax[i] * DT; vy := vy + say[i] * DT; exit;
      end if;
    end loop;

    vx := vx * fr; vy := vy * fr;
    nx := x + vx * DT; ny := y + vy * DT;

    -- ผนังนิ่ง
    hits := 0;
    c := floor(nx / gs)::int; if c < 0 then c := 0; elsif c > gw - 1 then c := gw - 1; end if;
    k := floor(ny / gs)::int; if k < 0 then k := 0; elsif k > gh - 1 then k := gh - 1; end if;
    c := c + k * gw;
    a := goff[c + 1]; b := goff[c + 2] - 1;
    for i in a .. b loop
      k := gidx[i + 1] + 1;
      ax := wx1[k]; ay := wy1[k]; bxx := wx2[k]; byy := wy2[k];
      ex := bxx - ax; ey := byy - ay;
      d := ex * ex + ey * ey;
      if d > 0 then
        tt := ((nx - ax) * ex + (ny - ay) * ey) / d;
        if tt < 0 then tt := 0; elsif tt > 1 then tt := 1; end if;
      else tt := 0; end if;
      px := ax + ex * tt; py := ay + ey * tt;
      ddx := nx - px; ddy := ny - py;
      d := sqrt(ddx * ddx + ddy * ddy);
      if d < R then
        if d > 0 then ddx := ddx / d; ddy := ddy / d; else ddx := 0; ddy := -1; end if;
        nx := px + ddx * R; ny := py + ddy * R;
        vn := vx * ddx + vy * ddy;
        vx := (vx - 2 * vn * ddx) * WE; vy := (vy - 2 * vn * ddy) * WE;
        hits := hits + 1;
        exit when hits >= 3;
      end if;
    end loop;

    -- ประตูเลื่อน: ตำแหน่งคิดจากเวลา เป็นคลื่นสามเหลี่ยม (ไม่ใช้ตรีโกณ จะได้ตรงกันทุกเครื่อง)
    for i in 1 .. ng loop
      ph := (p_t0 + n * DT) / gp[i];
      ph := ph - floor(ph);
      if ph < 0.5 then u := ph * 2; else u := 2 - ph * 2; end if;
      ox := gdx[i] * u; oy := gdy[i] * u;
      ax := gx1[i] + ox; ay := gy1[i] + oy; bxx := gx2[i] + ox; byy := gy2[i] + oy;
      ex := bxx - ax; ey := byy - ay;
      d := ex * ex + ey * ey;
      if d > 0 then
        tt := ((nx - ax) * ex + (ny - ay) * ey) / d;
        if tt < 0 then tt := 0; elsif tt > 1 then tt := 1; end if;
      else tt := 0; end if;
      px := ax + ex * tt; py := ay + ey * tt;
      ddx := nx - px; ddy := ny - py;
      d := sqrt(ddx * ddx + ddy * ddy);
      if d < R then
        if d > 0 then ddx := ddx / d; ddy := ddy / d; else ddx := 0; ddy := -1; end if;
        nx := px + ddx * R; ny := py + ddy * R;
        vn := vx * ddx + vy * ddy;
        vx := (vx - 2 * vn * ddx) * WE; vy := (vy - 2 * vn * ddy) * WE;
      end if;
    end loop;

    -- ยางกันกระแทก
    for i in 1 .. nb loop
      ddx := nx - bpx[i]; ddy := ny - bpy[i];
      d := sqrt(ddx * ddx + ddy * ddy);
      if d < bpr[i] + R then
        if d > 0 then ddx := ddx / d; ddy := ddy / d; else ddx := 0; ddy := -1; end if;
        nx := bpx[i] + ddx * (bpr[i] + R); ny := bpy[i] + ddy * (bpr[i] + R);
        vn := vx * ddx + vy * ddy;
        vx := (vx - 2 * vn * ddx) * BE; vy := (vy - 2 * vn * ddy) * BE;
        exit;
      end if;
    end loop;

    -- แทรมโพลีน: คิดครั้งเดียวตอนเหยียบเข้าไป ไม่ใช่ทุกสเต็ปที่ยังอยู่บนนั้น
    nowbo := -1;
    for i in 1 .. nbo loop
      if nx >= box[i] and nx <= box[i] + bow[i] and ny >= boy[i] and ny <= boy[i] + boh[i] then
        nowbo := i; exit;
      end if;
    end loop;
    if nowbo > 0 and nowbo <> inbo then vx := vx * bok[nowbo]; vy := vy * bok[nowbo]; end if;
    inbo := nowbo;

    -- ท่อเทเลพอร์ต (cool = กันเด้งกลับเข้าท่อเดิมทันที)
    if cool > 0 then cool := cool - 1;
    else
      for i in 1 .. np loop
        if sqrt((nx - pax[i]) * (nx - pax[i]) + (ny - pay[i]) * (ny - pay[i])) < ppr[i] then
          nx := pbx[i]; ny := pby[i]; vx := vx * 0.8; vy := vy * 0.8; cool := 40; exit;
        elsif sqrt((nx - pbx[i]) * (nx - pbx[i]) + (ny - pby[i]) * (ny - pby[i])) < ppr[i] then
          nx := pax[i]; ny := pay[i]; vx := vx * 0.8; vy := vy * 0.8; cool := 40; exit;
        end if;
      end loop;
    end if;

    if nx < 0 or nx > w or ny < 0 or ny > h then water := true; exit; end if;
    x := nx; y := ny;

    ddx := x - cux; ddy := y - cuy;
    sp := sqrt(vx * vx + vy * vy);
    if sqrt(ddx * ddx + ddy * ddy) < CR and sp < CV then
      holed := true;
      path := path || jsonb_build_array(round(x::numeric, 2), round(y::numeric, 2));
      exit;
    end if;

    if n % 8 = 0 then
      path := path || jsonb_build_array(round(x::numeric, 2), round(y::numeric, 2));
    end if;

    exit when sp < STOP;
  end loop;

  if not holed and not water and (n % 8) <> 0 then
    path := path || jsonb_build_array(round(x::numeric, 2), round(y::numeric, 2));
  end if;

  return jsonb_build_object('ok', true, 'x', x, 'y', y, 'n', n,
                            't', round((n * DT)::numeric, 4),
                            't0', p_t0,
                            'holed', holed, 'water', water, 'path', path);
end $$;

-- ════════════════════════ การตี: ฐานเป็นคนกำหนดเวลา ════════════════════════
create or replace function sbc.mg_do_shot(p_game bigint, p_emp text, p_dx float8, p_dy float8,
                                          p_auto boolean default false)
returns jsonb language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; p sbc.mg_players%rowtype;
        v_hole jsonb; v_par int; v_cap int; v_sim jsonb; v_n int;
        v_ox float8; v_oy float8; v_rel int; v_forced boolean := false; v_t0 float8;
begin
  select * into g from sbc.mg_games where id = p_game;
  select * into c from sbc.mg_courses where id = g.course;
  select * into p from sbc.mg_players where game = p_game and emp = p_emp for update;
  if not found or p.holed then return sbc.err('E_MG_HOLED'); end if;

  v_hole := c.holes -> (g.hole - 1);
  v_par  := (v_hole->>'par')::int;
  v_cap  := v_par + 4;
  if p.strokes >= v_cap then return sbc.err('E_MG_CAP'); end if;

  -- เวลาเริ่มช็อต กำหนดที่ฐานเท่านั้น ประตูเลื่อนจึงโกงจังหวะไม่ได้
  -- ตัดให้เหลือทศนิยม 3 ตำแหน่ง เพื่อให้ตัวเลขที่ส่งกลับไปตรงกับที่ใช้คำนวณเป๊ะ ๆ
  v_t0 := round(extract(epoch from clock_timestamp())::numeric, 3)::float8;

  v_ox := p.px; v_oy := p.py;
  v_sim := sbc.mg_sim(v_hole, p.px, p.py, p_dx, p_dy, v_t0);
  if not (v_sim->>'ok')::boolean then return sbc.err('E_INVALID'); end if;

  v_n := p.strokes + 1;
  if (v_sim->>'water')::boolean then
    v_n := v_n + 1; p.px := v_ox; p.py := v_oy;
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

-- ════════════════════════ ส่งเวลาของฐานมาด้วย ════════════════════════
-- หน้าเว็บต้องวาดประตูเลื่อนให้ตรงกับที่ฐานคำนวณ จึงต้องรู้ว่าตอนนี้ฐานคิดว่าเป็นเวลาอะไร
-- ห้ามใช้นาฬิกาเครื่องตัวเอง ไม่งั้นภาพที่เห็นจะไม่ตรงกับผลที่ฐานตัดสิน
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

-- ════════════════════════ แผนที่ 2 "ในแล็บ SB" ════════════════════════
-- พาร์ตั้งจากการวัดจริง: ตัวแก้ปัญหาแบบมองทั้งหลุมหา "ตีน้อยสุด" ได้ 3-4 ครั้งทุกหลุม
-- แผนที่ 1 ตั้งพาร์ = ตีน้อยสุด + 1 เพราะหลุมตรงไปตรงมา คนเล่นเก่งทำซ้ำได้จริง
-- แผนที่ 2 ตั้งพาร์ = ตีน้อยสุด + 2 เพราะมีพื้นลื่น น้ำ ประตูเลื่อน สายพาน ท่อ
--   เส้นทางที่ดีที่สุดมีอยู่จริงแต่ทำซ้ำยากมาก (บอทที่มองล่วงหน้าตาเดียวทำได้ 3.7-5.0 ครั้ง)
insert into sbc.mg_courses (id, code, name_th, name_en, diff, par, holes, sort)
select 2, 'lab', 'ในแล็บ SB', 'Inside SB Lab', 1, 26,
       (select jsonb_agg(sbc.mg_grid(h) order by o) from jsonb_array_elements('[{"n":"ลื่นไถล","par":5,"w":1300,"h":850,"tee":[110,760],"cup":[1190,90],"walls":[[0,0,1300,0],[1300,0,1300,850],[1300,850,0,850],[0,850,0,0],[300,850,300,430],[620,0,620,420],[940,850,940,430]],"zones":[{"t":"ice","r":[300,300,320,200]},{"t":"ice","r":[620,430,320,200]},{"t":"ice","r":[940,180,360,180]},{"t":"rough","r":[0,0,300,120]}]},{"n":"สายพาน","par":5,"w":1400,"h":900,"tee":[120,800],"cup":[160,110],"walls":[[0,0,1400,0],[1400,0,1400,900],[1400,900,0,900],[0,900,0,0],[0,620,1000,620],[1220,620,1400,620],[420,300,1400,300],[0,300,200,300]],"zones":[{"t":"sand","r":[1180,660,180,120]},{"t":"rough","r":[340,120,900,110]}],"slopes":[{"r":[0,320,1400,140],"a":[110,0],"kind":"conv"},{"r":[0,460,1400,140],"a":[-95,0],"kind":"conv"}]},{"n":"ท่อแล็บ","par":5,"w":1300,"h":950,"tee":[130,860],"cup":[1170,110],"walls":[[0,0,1300,0],[1300,0,1300,950],[1300,950,0,950],[0,950,0,0],[0,560,1300,560],[780,0,780,330],[420,330,420,560]],"zones":[{"t":"rough","r":[840,380,460,120]},{"t":"sand","r":[900,150,240,120]},{"t":"ice","r":[0,330,420,110]}],"pipes":[{"a":[210,660],"b":[170,460],"r":32},{"a":[1120,860],"b":[560,420],"r":30}]},{"n":"เขาวงกตชั้นวาง","par":6,"w":1200,"h":1000,"tee":[90,900],"cup":[120,90],"walls":[[0,0,1200,0],[1200,0,1200,1000],[1200,1000,0,1000],[0,1000,0,0],[0,680,980,680],[220,360,1200,360]],"zones":[{"t":"sand","r":[980,710,200,110]},{"t":"sand","r":[20,390,200,110]},{"t":"rough","r":[300,420,620,200]},{"t":"sand","r":[520,700,220,110]}]},{"n":"ปิดท้ายแล็บ","par":5,"w":1400,"h":1050,"tee":[120,960],"cup":[1280,90],"walls":[[0,0,1400,0],[1400,0,1400,1050],[1400,1050,0,1050],[0,1050,0,0],[0,700,560,700],[740,700,1400,700],[0,380,620,380],[820,380,1400,380]],"zones":[{"t":"water","r":[0,120,560,90]},{"t":"water","r":[860,120,540,90]},{"t":"ice","r":[900,210,500,160]},{"t":"rough","r":[0,980,1400,70]}],"slopes":[{"r":[0,380,1400,320],"a":[0,300]}],"boost":[{"r":[600,210,220,110],"k":1.3}],"gates":[{"a":[560,700,740,700],"d":[182,0],"p":3.4}]}]'::jsonb) with ordinality t(h, o)),
       2
on conflict (id) do update set holes = excluded.holes, par = excluded.par,
       name_th = excluded.name_th, name_en = excluded.name_en, diff = excluded.diff, sort = excluded.sort;
