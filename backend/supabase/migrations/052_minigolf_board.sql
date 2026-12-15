-- 052_minigolf_board.sql — มินิกอล์ฟ SB: กระดานอันดับเต็มรูปแบบ + ดึงแผนที่ไปซ้อม (เฟส G6)
--
-- ไม่มีแต้มเข้าระบบเหมือนเดิม กระดานนี้เป็นสกอร์ล้วน ๆ ไว้แซวกันเล่น

-- สถิติรายคอร์ส: เดิมเก็บแค่ "ดีที่สุดรวม" ซึ่งเทียบข้ามคอร์สไม่ได้
-- เพราะแผนที่ 2 ยากกว่ามาก คนที่เล่นแต่แผนที่ 1 จะดูเก่งกว่าเสมอ
create table if not exists sbc.mg_best (
  emp     text not null,
  course  smallint not null references sbc.mg_courses(id),
  best    smallint not null,
  strokes smallint not null,
  rounds  integer not null default 1,
  at      timestamptz not null default now(),
  primary key (emp, course)
);

-- บันทึกสถิติรายคอร์สตอนจบรอบ
create or replace function sbc.mg_finish_stats(p_game bigint) returns void
language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; r record;
begin
  select * into g from sbc.mg_games where id = p_game;
  for r in
    select s.emp, sum(s.rel)::int rel, sum(s.strokes)::int st,
           count(*) filter (where s.strokes = 1)::int aces,
           count(*) filter (where s.rel < 0)::int birds
      from sbc.mg_scores s where s.game = p_game group by s.emp
  loop
    insert into sbc.mg_stats (emp, rounds, best, aces, birdies, updated)
    values (r.emp, 1, r.rel, r.aces, r.birds, now())
    on conflict (emp) do update
      set rounds = sbc.mg_stats.rounds + 1,
          best = least(coalesce(sbc.mg_stats.best, 32767), excluded.best),
          aces = sbc.mg_stats.aces + excluded.aces,
          birdies = sbc.mg_stats.birdies + excluded.birdies,
          updated = now();
    insert into sbc.mg_best (emp, course, best, strokes, rounds, at)
    values (r.emp, g.course, r.rel, r.st, 1, now())
    on conflict (emp, course) do update
      set rounds = sbc.mg_best.rounds + 1,
          best = least(sbc.mg_best.best, excluded.best),
          strokes = case when excluded.best < sbc.mg_best.best then excluded.strokes else sbc.mg_best.strokes end,
          at = now();
  end loop;
end $$;

create or replace function api.mg_next(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; v_tee jsonb; v_first text;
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
    perform sbc.mg_finish_stats(p_game);
    perform sbc.log_event(v_emp, 'MG_FINISH', 'mg_game', p_game::text, null,
                          jsonb_build_object('course', c.code, 'mode', g.mode));
    return sbc.ok(sbc.mg_state_json(p_game, v_emp));
  end if;

  v_tee := c.holes->(g.hole)->'tee';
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

-- ════════════════════════ กระดานอันดับ ════════════════════════
-- ⚠ ต้อง drop ตัวเก่าก่อน ไม่งั้นจะมีสองตัวซ้อนกัน (1 กับ 2 พารามิเตอร์)
--   แล้วการเรียกแบบพารามิเตอร์เดียวจะกำกวม PostgREST ตอบ HTTP 400 ทันที
drop function if exists api.mg_board(text);
create or replace function api.mg_board(p_token text, p_course smallint default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object(
    'courses', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'th', name_th, 'en', name_en, 'par', par, 'diff', diff)
             order by sort, id) from sbc.mg_courses where active), '[]'::jsonb),
    -- อันดับแยกตามคอร์ส เทียบกันได้จริง (แผนที่ 2 ยากกว่ามาก เอามารวมกันไม่ยุติธรรม)
    'best', coalesce((select jsonb_agg(j order by rk) from (
        select jsonb_build_object('emp', b.emp,
                 'name', (select sbc.display_name(e) from sbc.employees e where e.emp_id = b.emp),
                 'best', b.best, 'strokes', b.strokes, 'rounds', b.rounds,
                 'me', b.emp = v_emp) j,
               row_number() over (order by b.best, b.strokes, b.at) rk
          from sbc.mg_best b
         where b.course = coalesce(p_course, (select min(id) from sbc.mg_courses where active))
         order by b.best, b.strokes, b.at limit 10) q), '[]'::jsonb),
    'aces', coalesce((select jsonb_agg(j order by rk) from (
        select jsonb_build_object('emp', emp,
                 'name', (select sbc.display_name(e) from sbc.employees e where e.emp_id = sbc.mg_stats.emp),
                 'aces', aces, 'me', emp = v_emp) j,
               row_number() over (order by aces desc, updated) rk
          from sbc.mg_stats where aces > 0 order by aces desc, updated limit 10) q), '[]'::jsonb),
    'birdies', coalesce((select jsonb_agg(j order by rk) from (
        select jsonb_build_object('emp', emp,
                 'name', (select sbc.display_name(e) from sbc.employees e where e.emp_id = sbc.mg_stats.emp),
                 'birdies', birdies, 'me', emp = v_emp) j,
               row_number() over (order by birdies desc, updated) rk
          from sbc.mg_stats where birdies > 0 order by birdies desc, updated limit 10) q), '[]'::jsonb),
    'me', (select jsonb_build_object('rounds', rounds, 'best', best, 'aces', aces, 'birdies', birdies,
             'courses', coalesce((select jsonb_agg(jsonb_build_object('course', b.course, 'best', b.best,
                                    'strokes', b.strokes, 'rounds', b.rounds) order by b.course)
                                    from sbc.mg_best b where b.emp = v_emp), '[]'::jsonb))
             from sbc.mg_stats where emp = v_emp)));
end $$;

-- ════════════════════════ ดึงแผนที่ไปใช้ในห้องซ้อม ════════════════════════
-- ห้องซ้อมทำงานในหน่วยความจำล้วน ไม่สร้างเกมในฐาน จึงต้องมีทางขอข้อมูลหลุมตรง ๆ
-- ข้อมูลนี้ไม่ใช่ความลับ ตอนเล่นจริงหน้าเว็บก็ได้รับอยู่แล้ว
create or replace function api.mg_course(p_token text, p_id smallint default 1)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; c sbc.mg_courses%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into c from sbc.mg_courses where id = p_id and active;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  return sbc.ok(jsonb_build_object('id', c.id, 'code', c.code, 'th', c.name_th, 'en', c.name_en,
                                   'par', c.par, 'diff', c.diff, 'holes', c.holes));
end $$;
