-- 048_minigolf_core.sql — มินิกอล์ฟ SB: ฟิสิกส์ + ตาราง + แผนที่ 1 (เฟส G1+G2)
--
-- หลักการสำคัญ 3 ข้อ (ห้ามเปลี่ยนโดยไม่แก้ฝั่ง JS ด้วย)
-- 1) ใช้ float8 ไม่ใช่ numeric  → ตรงกับ Number ของ JS แบบบิตต่อบิต (IEEE 754) และเร็วกว่ามาก
-- 2) ไม่มี sin/cos ในลูป       → รับเวกเตอร์ลาก (dx,dy) แล้ว normalize ด้วย sqrt
--                                 sqrt เป็นค่าที่ IEEE บังคับให้ปัดเหมือนกันทุกที่ แต่ sin/cos ไม่บังคับ
--                                 ถ้าต่างแค่บิตสุดท้าย เดิน 1920 สเต็ปแล้วผลจะเพี้ยนคนละทาง
-- 3) ผนังทั้งหลุมถูกจัดลงตาราง (grid) ล่วงหน้า → แต่ละสเต็ปเช็กเฉพาะผนังในช่องที่ลูกอยู่
--                                 ไม่งั้น 1920 สเต็ป × ผนัง 40 เส้น = 77,000 ครั้งต่อช็อต plpgsql รับไม่ไหว
--
-- ⚠ frontend/js/views/golf_sim.js ต้องตรงกับ sbc.mg_sim ทุกบรรทัด (มี parity test ก่อน PUSH)

-- ════════════════════════════ ค่าคงที่ฟิสิกส์ ════════════════════════════
-- DT 1/240 วิ · ลูกเร็วสุด 900 หน่วย/วิ = ขยับ 3.75 หน่วย/สเต็ป < รัศมีลูก 7 จึงไม่มีทางทะลุผนัง
-- เสียดทานต่อสเต็ป = (1 - ค่าต่อเฟรม 60fps) ^ (1/4)
--   หญ้า 1.8%/เฟรม → 0.99546930 · หญ้ายาว 5.5% → 0.98595695
--   พื้นลื่น 0.6%   → 0.99849661 · ทราย 9.0%    → 0.97669811

-- ════════════════════════════ ตาราง ════════════════════════════
create table if not exists sbc.mg_courses (
  id        smallint primary key,
  code      text not null unique,
  name_th   text not null,
  name_en   text not null,
  diff      smallint not null default 0,          -- 0 ง่าย · 1 ยากมาก
  par       smallint not null,
  holes     jsonb not null,                       -- อาเรย์ของหลุม (ใส่ grid ไว้แล้ว)
  active    boolean not null default true,
  sort      smallint not null default 0
);

create table if not exists sbc.mg_games (
  id         bigint primary key generated always as identity,
  course     smallint not null references sbc.mg_courses(id),
  mode       text not null default 'solo',        -- solo · room (room ทำเฟส G4)
  hole       smallint not null default 1,         -- หลุมที่กำลังเล่น 1..n
  status     text not null default 'live',        -- live · done · gone
  seq        integer not null default 0,
  created_at timestamptz not null default now(),
  ended_at   timestamptz
);

create table if not exists sbc.mg_players (
  game    bigint not null references sbc.mg_games(id) on delete cascade,
  emp     text not null,
  ord     smallint not null default 0,            -- ลำดับตา
  px      float8 not null default 0,              -- ตำแหน่งลูกตอนนี้ (ชื่อ px/py เพราะ by เป็นคำสงวนของ plpgsql)
  py      float8 not null default 0,
  strokes smallint not null default 0,            -- จำนวนตีในหลุมปัจจุบัน
  holed   boolean not null default false,
  total   smallint not null default 0,            -- สกอร์สะสมเทียบพาร์
  primary key (game, emp)
);

create table if not exists sbc.mg_scores (
  game    bigint not null references sbc.mg_games(id) on delete cascade,
  emp     text not null,
  hole    smallint not null,
  strokes smallint not null,
  par     smallint not null,
  rel     smallint not null,                      -- strokes - par
  primary key (game, emp, hole)
);

create table if not exists sbc.mg_shots (
  id      bigint primary key generated always as identity,
  game    bigint not null references sbc.mg_games(id) on delete cascade,
  emp     text not null,
  hole    smallint not null,
  n       smallint not null,
  dx      float8 not null,
  dy      float8 not null,
  res     jsonb not null,
  at      timestamptz not null default now()
);
create index if not exists mg_shots_game_idx on sbc.mg_shots (game, hole, n);

create table if not exists sbc.mg_stats (
  emp      text primary key,
  rounds   integer not null default 0,
  best     smallint,                              -- สกอร์รวมเทียบพาร์ที่ดีที่สุด
  aces     integer not null default 0,            -- โฮลอินวัน
  birdies  integer not null default 0,
  updated  timestamptz not null default now()
);

-- ════════════════════════ สร้างตารางค้นผนัง (grid) ════════════════════════
-- เรียกครั้งเดียวตอนใส่แผนที่ ไม่ได้เรียกตอนเล่น
-- เก็บแบบ CSR: goff[i] ถึง goff[i+1]-1 คือช่วงใน gidx ที่เป็นผนังของช่อง i
create or replace function sbc.mg_grid(p_hole jsonb) returns jsonb
language plpgsql immutable set search_path = pg_catalog as $$
declare
  gs   float8 := 100;                 -- ขนาดช่อง
  w    float8 := (p_hole->>'w')::float8;
  h    float8 := (p_hole->>'h')::float8;
  gw   int := greatest(1, ceil(w / gs)::int);
  gh   int := greatest(1, ceil(h / gs)::int);
  n    int := gw * gh;
  bags int[][];
  cnt  int[];
  wl   jsonb := coalesce(p_hole->'walls', '[]'::jsonb);
  k    int; i int; j int; c int;
  x1 float8; y1 float8; x2 float8; y2 float8;
  ca int; cb int; ra int; rb int;
  off_ int[]; idx int[]; p int;
  lists jsonb := '{}'::jsonb;
  cur jsonb;
begin
  -- รวบรวมผนังของแต่ละช่องไว้ใน jsonb ชั่วคราว (ทำครั้งเดียว ไม่ซีเรียส)
  for k in 0 .. jsonb_array_length(wl) - 1 loop
    x1 := (wl->k->>0)::float8; y1 := (wl->k->>1)::float8;
    x2 := (wl->k->>2)::float8; y2 := (wl->k->>3)::float8;
    -- ขยายกรอบด้วยรัศมีลูก 7 + เผื่ออีก 1
    ca := greatest(0, floor((least(x1,x2) - 8) / gs)::int);
    cb := least(gw - 1, floor((greatest(x1,x2) + 8) / gs)::int);
    ra := greatest(0, floor((least(y1,y2) - 8) / gs)::int);
    rb := least(gh - 1, floor((greatest(y1,y2) + 8) / gs)::int);
    for j in ra .. rb loop
      for i in ca .. cb loop
        c := i + j * gw;
        cur := coalesce(lists->c::text, '[]'::jsonb);
        lists := jsonb_set(lists, array[c::text], cur || to_jsonb(k));
      end loop;
    end loop;
  end loop;

  off_ := array[0]; idx := array[]::int[]; p := 0;
  for c in 0 .. n - 1 loop
    cur := coalesce(lists->c::text, '[]'::jsonb);
    for k in 0 .. jsonb_array_length(cur) - 1 loop
      idx := idx || (cur->>k)::int; p := p + 1;
    end loop;
    off_ := off_ || p;
  end loop;

  return p_hole
    || jsonb_build_object('gs', gs, 'gw', gw, 'gh', gh,
                          'goff', to_jsonb(off_), 'gidx', to_jsonb(idx));
end $$;

-- ════════════════════════════ ฟิสิกส์ ════════════════════════════
-- p_dx,p_dy = เวกเตอร์ที่ลากจากลูก (หน่วยจอ) · ยาวเต็มแรง = 220
-- คืน {ok,x,y,t,holed,water,n,path:[x0,y0,x1,y1,..]}  path เก็บทุก 8 สเต็ป = 30 เฟรม/วินาที
create or replace function sbc.mg_sim(p_hole jsonb, p_x float8, p_y float8,
                                      p_dx float8, p_dy float8)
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
  MAXN int := 1920;                   -- 8 วินาที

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

  x float8 := p_x; y float8 := p_y;
  vx float8; vy float8; len float8; pw float8;
  n int := 0; i int; k int; c int; a int; b int;
  nx float8; ny float8; sp float8;
  ax float8; ay float8; bxx float8; byy float8;
  ex float8; ey float8; tt float8; px float8; py float8;
  ddx float8; ddy float8; d float8; vn float8; fr float8;
  holed boolean := false; water boolean := false;
  path jsonb := '[]'::jsonb;
  hits int;
begin
  -- แรงและทิศจากเวกเตอร์ลาก (ไม่ใช้ตรีโกณ)
  len := sqrt(p_dx * p_dx + p_dy * p_dy);
  if len <= 0 then
    return jsonb_build_object('ok', false, 'err', 'E_ZERO');
  end if;
  pw := len / DRAG; if pw > 1 then pw := 1; end if;
  vx := p_dx / len * V0 * pw;
  vy := p_dy / len * V0 * pw;

  -- โหลด jsonb ลงอาเรย์ครั้งเดียว แล้วลูปอ่านจากอาเรย์ (เร็วกว่าอ่าน jsonb ทุกสเต็ปมาก)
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

  path := path || jsonb_build_array(round(x::numeric, 2), round(y::numeric, 2));

  while n < MAXN loop
    n := n + 1;

    -- 1) พื้นผิวที่ลูกอยู่ → เสียดทาน / น้ำ
    fr := 0.99546930;                                   -- หญ้าปกติ
    for i in 1 .. nz loop
      if x >= zx[i] and x <= zx[i] + zw[i] and y >= zy[i] and y <= zy[i] + zh[i] then
        if    zc[i] = 1 then fr := 0.98595695;          -- หญ้ายาว
        elsif zc[i] = 2 then fr := 0.99849661;          -- พื้นลื่น
        elsif zc[i] = 3 then fr := 0.97669811;          -- ทราย
        else  water := true;                            -- น้ำ
        end if;
        exit;
      end if;
    end loop;
    exit when water;

    -- 2) ทางลาด
    for i in 1 .. ns loop
      if x >= sx[i] and x <= sx[i] + sw[i] and y >= sy[i] and y <= sy[i] + sh[i] then
        vx := vx + sax[i] * DT; vy := vy + say[i] * DT; exit;
      end if;
    end loop;

    -- 3) เสียดทาน
    vx := vx * fr; vy := vy * fr;

    -- 4) ขยับ
    nx := x + vx * DT; ny := y + vy * DT;

    -- 5) ชนผนัง (ดูเฉพาะผนังในช่องของ grid ที่ลูกไปอยู่)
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
        if d > 0 then ddx := ddx / d; ddy := ddy / d;
        else ddx := 0; ddy := -1; end if;                -- ลูกทับเส้นพอดี: ดันขึ้น
        nx := px + ddx * R; ny := py + ddy * R;
        vn := vx * ddx + vy * ddy;
        vx := (vx - 2 * vn * ddx) * WE; vy := (vy - 2 * vn * ddy) * WE;
        hits := hits + 1;
        exit when hits >= 3;
      end if;
    end loop;

    -- 6) ยางกันกระแทก (วงกลม สะท้อนแรงขึ้น)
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

    -- 7) หลุดนอกสนาม = ตกน้ำ (ปรับ 1 ตี)
    if nx < 0 or nx > w or ny < 0 or ny > h then water := true; exit; end if;

    x := nx; y := ny;

    -- 8) ลงหลุม: ต้องเข้าใกล้พอ และช้าพอ ไม่งั้นกระเด้งข้ามเหมือนของจริง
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
                            'holed', holed, 'water', water, 'path', path);
end $$;

-- ════════════════════════ ข้อความผิดพลาด ════════════════════════
insert into sbc.messages (code, th, en) values
  ('E_MG_TURN',   'ยังไม่ถึงตาคุณ',          'Not your turn'),
  ('E_MG_DONE',   'เกมนี้จบไปแล้ว',          'This round has ended'),
  ('E_MG_HOLED',  'คุณลงหลุมนี้ไปแล้ว',      'You already holed out'),
  ('E_MG_CAP',    'ตีครบจำนวนสูงสุดของหลุมนี้แล้ว', 'Stroke limit reached for this hole'),
  ('E_MG_WAIT',   'รอคนอื่นเล่นให้จบหลุมก่อน', 'Waiting for the others to finish the hole')
on conflict (code) do update set th = excluded.th, en = excluded.en;

insert into sbc.event_types (code, category, label_th, label_en, to_sheet) values
  ('MG_START',  'games', 'เริ่มรอบมินิกอล์ฟ', 'Mini golf round started',  false),
  ('MG_FINISH', 'games', 'จบรอบมินิกอล์ฟ',   'Mini golf round finished', false)
on conflict (code) do update set label_th = excluded.label_th, label_en = excluded.label_en;

-- ════════════════════════ แผนที่ 1 ════════════════════════
-- grid คำนวณตอน insert ไม่ได้คำนวณตอนเล่น
insert into sbc.mg_courses (id, code, name_th, name_en, diff, par, holes, sort)
select 1, 'garden', 'สวนหน้าโรงงาน', 'Factory Garden', 0, 16,
       (select jsonb_agg(sbc.mg_grid(h) order by o) from jsonb_array_elements('[{"n":"ตรงเข้า","par":2,"w":900,"h":500,"tee":[110,250],"cup":[790,250],"walls":[[0,0,900,0],[900,0,900,500],[900,500,0,500],[0,500,0,0]]},{"n":"หักศอก","par":3,"w":800,"h":800,"tee":[120,680],"cup":[680,120],"walls":[[0,0,800,0],[800,0,800,800],[800,800,0,800],[0,800,0,0],[0,560,560,560],[560,560,560,0]]},{"n":"สองทาง","par":3,"w":1100,"h":800,"tee":[100,700],"cup":[1000,110],"walls":[[0,0,1100,0],[1100,0,1100,800],[1100,800,0,800],[0,800,0,0],[0,400,480,400],[560,400,980,400]],"zones":[{"t":"rough","r":[560,420,420,120]}]},{"n":"บ่อน้ำ","par":3,"w":1100,"h":750,"tee":[110,375],"cup":[990,375],"walls":[[0,0,1100,0],[1100,0,1100,750],[1100,750,0,750],[0,750,0,0]],"zones":[{"t":"water","r":[440,200,240,350]}],"bumps":[[560,120,40],[560,630,40]]},{"n":"ลาดชัน","par":5,"w":1300,"h":950,"tee":[130,860],"cup":[1180,90],"walls":[[0,0,1300,0],[1300,0,1300,950],[1300,950,0,950],[0,950,0,0],[0,580,560,580],[560,580,560,380],[0,380,560,380],[680,580,1300,580],[680,580,680,380],[680,380,1300,380],[1060,0,1060,170]],"zones":[{"t":"rough","r":[0,620,1300,90]},{"t":"rough","r":[0,0,1300,80]},{"t":"sand","r":[700,180,300,140]}],"slopes":[{"r":[0,380,1300,200],"a":[0,330]}]}]'::jsonb) with ordinality t(h, o)),
       1
on conflict (id) do update set holes = excluded.holes, par = excluded.par,
       name_th = excluded.name_th, name_en = excluded.name_en, diff = excluded.diff, sort = excluded.sort;

-- ════════════════════════ ตัวช่วย ════════════════════════
-- สถานะเกมเป็น json สำหรับหน้าเว็บ (หลุมปัจจุบันเท่านั้น ไม่ส่งทั้งคอร์สทุกครั้ง)
create or replace function sbc.mg_state_json(p_game bigint, p_emp text)
returns jsonb language plpgsql stable set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; v_hole jsonb; v_n int;
begin
  select * into g from sbc.mg_games where id = p_game;
  if not found then return null; end if;
  select * into c from sbc.mg_courses where id = g.course;
  v_n := jsonb_array_length(c.holes);
  v_hole := c.holes -> (g.hole - 1);
  return jsonb_build_object(
    'id', g.id, 'course', c.code, 'course_th', c.name_th, 'diff', c.diff,
    'mode', g.mode, 'status', g.status, 'seq', g.seq,
    'hole_no', g.hole, 'holes', v_n, 'course_par', c.par,
    'hole', v_hole,
    'cap', (v_hole->>'par')::int + 4,
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
               'emp', p.emp, 'name', (select sbc.display_name(e) from sbc.employees e where e.emp_id = p.emp), 'ord', p.ord,
               'x', p.px, 'y', p.py, 'strokes', p.strokes, 'holed', p.holed, 'total', p.total,
               'me', p.emp = p_emp) order by p.ord)
      from sbc.mg_players p where p.game = g.id), '[]'::jsonb),
    'card', coalesce((
      select jsonb_agg(jsonb_build_object('emp', s.emp, 'hole', s.hole, 'strokes', s.strokes,
                                          'par', s.par, 'rel', s.rel) order by s.hole, s.emp)
      from sbc.mg_scores s where s.game = g.id), '[]'::jsonb));
end $$;

-- ════════════════════════ RPC ════════════════════════
create or replace function api.mg_courses(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('courses', coalesce((
    select jsonb_agg(jsonb_build_object('id', id, 'code', code, 'th', name_th, 'en', name_en,
                                        'diff', diff, 'par', par, 'holes', jsonb_array_length(holes))
             order by sort, id)
    from sbc.mg_courses where active), '[]'::jsonb)));
end $$;

-- เริ่มรอบเล่นคนเดียว (โหมดห้องหลายคนทำในเฟส G4)
create or replace function api.mg_start(p_token text, p_course smallint default 1)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; c sbc.mg_courses%rowtype; v_id bigint; v_tee jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into c from sbc.mg_courses where id = p_course and active;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  -- รอบเก่าที่ค้างอยู่ให้ปิดทิ้ง จะได้ไม่ค้างเป็นขยะ
  update sbc.mg_games g set status = 'gone', ended_at = now()
   where g.status = 'live' and g.mode = 'solo'
     and exists (select 1 from sbc.mg_players p where p.game = g.id and p.emp = v_emp);

  insert into sbc.mg_games (course, mode) values (c.id, 'solo') returning id into v_id;
  v_tee := c.holes->0->'tee';
  insert into sbc.mg_players (game, emp, ord, px, py)
  values (v_id, v_emp, 0, (v_tee->>0)::float8, (v_tee->>1)::float8);
  perform sbc.log_event(v_emp, 'MG_START', 'mg_game', v_id::text, null,
                        jsonb_build_object('course', c.code));
  return sbc.ok(sbc.mg_state_json(v_id, v_emp));
end $$;

create or replace function api.mg_state(p_token text, p_game bigint)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_j jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not exists (select 1 from sbc.mg_players where game = p_game and emp = v_emp)
    then return sbc.err('E_NOT_FOUND'); end if;
  v_j := sbc.mg_state_json(p_game, v_emp);
  if v_j is null then return sbc.err('E_NOT_FOUND'); end if;
  return sbc.ok(v_j);
end $$;

-- ตีหนึ่งครั้ง: เซิร์ฟเวอร์จำลองเองทั้งหมด หน้าเว็บส่งมาแค่เวกเตอร์ที่ลาก
create or replace function api.mg_shoot(p_token text, p_game bigint, p_dx float8, p_dy float8)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; p sbc.mg_players%rowtype;
        v_hole jsonb; v_par int; v_cap int; v_sim jsonb; v_n int;
        v_ox float8; v_oy float8; v_rel int; v_forced boolean := false;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.mg_games where id = p_game for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if g.status <> 'live' then return sbc.err('E_MG_DONE'); end if;
  select * into p from sbc.mg_players where game = p_game and emp = v_emp for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if p.holed then return sbc.err('E_MG_HOLED'); end if;
  -- โหมดห้อง: ต้องถึงตาตัวเอง (เฟส G4 จะใช้จริง · โหมดเดี่ยวมีคนเดียว ord 0 เสมอ)
  if g.mode = 'room' and exists (
       select 1 from sbc.mg_players q where q.game = p_game and not q.holed and q.strokes < p.strokes)
    then return sbc.err('E_MG_TURN'); end if;
  if p_dx is null or p_dy is null or (p_dx = 0 and p_dy = 0) then return sbc.err('E_INVALID'); end if;
  if abs(p_dx) > 1e4 or abs(p_dy) > 1e4 then return sbc.err('E_INVALID'); end if;

  select * into c from sbc.mg_courses where id = g.course;
  v_hole := c.holes -> (g.hole - 1);
  v_par := (v_hole->>'par')::int;
  v_cap := v_par + 4;
  if p.strokes >= v_cap then return sbc.err('E_MG_CAP'); end if;

  v_ox := p.px; v_oy := p.py;
  v_sim := sbc.mg_sim(v_hole, p.px, p.py, p_dx, p_dy);
  if not (v_sim->>'ok')::boolean then return sbc.err('E_INVALID'); end if;

  v_n := p.strokes + 1;
  if (v_sim->>'water')::boolean then
    -- ตกน้ำ/ออกนอกสนาม: ปรับอีก 1 ตี แล้วกลับไปตั้งที่เดิม
    v_n := v_n + 1;
    p.px := v_ox; p.py := v_oy;
  else
    p.px := (v_sim->>'x')::float8; p.py := (v_sim->>'y')::float8;
  end if;
  if v_n > v_cap then v_n := v_cap; end if;
  p.holed := (v_sim->>'holed')::boolean;
  if not p.holed and v_n >= v_cap then p.holed := true; v_forced := true; end if;

  insert into sbc.mg_shots (game, emp, hole, n, dx, dy, res)
  values (p_game, v_emp, g.hole, v_n, p_dx, p_dy, v_sim);

  update sbc.mg_players set px = p.px, py = p.py, strokes = v_n, holed = p.holed
   where game = p_game and emp = v_emp;

  if p.holed then
    v_rel := v_n - v_par;
    insert into sbc.mg_scores (game, emp, hole, strokes, par, rel)
    values (p_game, v_emp, g.hole, v_n, v_par, v_rel)
    on conflict (game, emp, hole) do update
      set strokes = excluded.strokes, par = excluded.par, rel = excluded.rel;
    update sbc.mg_players set total = total + v_rel where game = p_game and emp = v_emp;
  end if;

  update sbc.mg_games set seq = seq + 1 where id = p_game;
  return sbc.ok(jsonb_build_object('sim', v_sim, 'strokes', v_n, 'par', v_par,
                                   'holed', p.holed, 'forced', v_forced,
                                   'state', sbc.mg_state_json(p_game, v_emp)));
end $$;

-- ไปหลุมถัดไป (หรือจบคอร์ส)
create or replace function api.mg_next(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; v_tee jsonb;
        v_total int; v_aces int; v_birds int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.mg_games where id = p_game for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if not exists (select 1 from sbc.mg_players where game = p_game and emp = v_emp)
    then return sbc.err('E_NOT_FOUND'); end if;
  if g.status <> 'live' then return sbc.err('E_MG_DONE'); end if;
  if exists (select 1 from sbc.mg_players where game = p_game and not holed)
    then return sbc.err('E_MG_WAIT'); end if;

  select * into c from sbc.mg_courses where id = g.course;
  if g.hole >= jsonb_array_length(c.holes) then
    update sbc.mg_games set status = 'done', ended_at = now(), seq = seq + 1 where id = p_game;
    -- สถิติ: ไม่มีแต้มเข้าระบบ เก็บแค่สกอร์
    for v_emp, v_total, v_aces, v_birds in
      select s.emp, sum(s.rel)::int, count(*) filter (where s.strokes = 1)::int,
             count(*) filter (where s.rel < 0)::int
        from sbc.mg_scores s where s.game = p_game group by s.emp
    loop
      insert into sbc.mg_stats (emp, rounds, best, aces, birdies, updated)
      values (v_emp, 1, v_total, v_aces, v_birds, now())
      on conflict (emp) do update
        set rounds = sbc.mg_stats.rounds + 1,
            best = least(coalesce(sbc.mg_stats.best, 32767), excluded.best),
            aces = sbc.mg_stats.aces + excluded.aces,
            birdies = sbc.mg_stats.birdies + excluded.birdies,
            updated = now();
    end loop;
    v_emp := sbc.session_emp(p_token);
    perform sbc.log_event(v_emp, 'MG_FINISH', 'mg_game', p_game::text, null,
                          jsonb_build_object('course', c.code));
    return sbc.ok(sbc.mg_state_json(p_game, v_emp));
  end if;

  v_tee := c.holes->(g.hole)->'tee';          -- hole เป็น 1-based จึงเป็นหลุมถัดไปพอดี
  update sbc.mg_games set hole = g.hole + 1, seq = seq + 1 where id = p_game;
  update sbc.mg_players set px = (v_tee->>0)::float8, py = (v_tee->>1)::float8,
                            strokes = 0, holed = false
   where game = p_game;
  return sbc.ok(sbc.mg_state_json(p_game, v_emp));
end $$;

create or replace function api.mg_quit(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  update sbc.mg_games set status = 'gone', ended_at = now(), seq = seq + 1
   where id = p_game and status = 'live'
     and exists (select 1 from sbc.mg_players p where p.game = p_game and p.emp = v_emp);
  return sbc.ok();
end $$;

-- กระดานอันดับขำ ๆ (ไม่มีแต้ม)
create or replace function api.mg_board(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object(
    'best', coalesce((select jsonb_agg(j order by rk) from (
        select jsonb_build_object('emp', emp, 'name', (select sbc.display_name(e) from sbc.employees e where e.emp_id = sbc.mg_stats.emp), 'best', best,
                                  'rounds', rounds, 'me', emp = v_emp) j,
               row_number() over (order by best, rounds desc) rk
          from sbc.mg_stats where best is not null order by best, rounds desc limit 10) q), '[]'::jsonb),
    'aces', coalesce((select jsonb_agg(j order by rk) from (
        select jsonb_build_object('emp', emp, 'name', (select sbc.display_name(e) from sbc.employees e where e.emp_id = sbc.mg_stats.emp), 'aces', aces,
                                  'me', emp = v_emp) j,
               row_number() over (order by aces desc, updated) rk
          from sbc.mg_stats where aces > 0 order by aces desc, updated limit 10) q), '[]'::jsonb),
    'me', (select jsonb_build_object('rounds', rounds, 'best', best, 'aces', aces, 'birdies', birdies)
             from sbc.mg_stats where emp = v_emp)));
end $$;
