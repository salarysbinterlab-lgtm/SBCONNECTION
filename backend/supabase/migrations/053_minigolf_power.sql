-- 053_minigolf_power.sql — มินิกอล์ฟ SB: เพิ่มแรงตีสูงสุด + ปรับพาร์ตามผลที่วัดได้ (#H2)
--
-- ผู้ใช้สั่ง "ตีได้แรงมากๆ" → เพิ่มความเร็วเต็มแรงจาก 900 เป็น 1300 หน่วย/วินาที
--   กลิ้งได้ไกลสุดบนหญ้า 813 → 1,179 หน่วย (วัดจริง) · เวลาต่อช็อตยาวสุด 4.3 วินาที
--   ผลพลอยได้ตามที่สั่ง: เจอเนินแล้วกระเด้งออกนอกสนามได้ง่ายขึ้น (ออกนอก = ปรับ 1 ตี กลับที่เดิม)
--
-- ⚠ ไฟล์นี้ต้องมาคู่กับ frontend/js/views/golf_sim.js ที่ตั้ง V0 = 1300 เท่ากัน
--   ถ้าขึ้นข้างเดียว หน้าเว็บกับฐานจะคำนวณคนละอย่างทันที
--
-- ⚠ แรงที่เพิ่มทำให้หลุมง่ายลง วัดใหม่ด้วยตัวแก้ปัญหาเดิมแล้วพบว่าเปลี่ยน 2 หลุม:
--     แผนที่ 1 หลุม 5 ลาดชัน  ตีน้อยสุด 4 → 3  จึงลดพาร์ 5 → 4 (เกณฑ์แผนที่ 1 คือ ตีน้อยสุด + 1)
--     แผนที่ 2 หลุม 3 ท่อแล็บ ตีน้อยสุด 3 → 2  จึงลดพาร์ 5 → 4 (เกณฑ์แผนที่ 2 คือ ตีน้อยสุด + 2)
--   อีก 8 หลุมตีน้อยสุดเท่าเดิม พาร์จึงเท่าเดิม
--   พาร์รวม: แผนที่ 1 16 → 15 · แผนที่ 2 26 → 25

drop function if exists sbc.mg_sim(jsonb, float8, float8, float8, float8);
create or replace function sbc.mg_sim(p_hole jsonb, p_x float8, p_y float8,
                                      p_dx float8, p_dy float8, p_t0 float8 default 0)
returns jsonb language plpgsql immutable set search_path = pg_catalog as $$
declare
  DT   float8 := 1.0 / 240;
  R    float8 := 7;
  V0   float8 := 1300;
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


-- ════════════════════════ ปรับพาร์ 2 หลุมตามที่วัดได้ ════════════════════════
update sbc.mg_courses set
  holes = jsonb_set(holes, '{4,par}', '4'::jsonb),
  par = 15
 where id = 1;
update sbc.mg_courses set
  holes = jsonb_set(holes, '{2,par}', '4'::jsonb),
  par = 25
 where id = 2;
