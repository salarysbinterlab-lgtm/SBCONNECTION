-- =============================================================================
-- 063_audit_fixes.sql — แก้ 4 จุด Regression ที่ตรวจพบจากการวิเคราะห์ SQL เชิงลึก
-- -----------------------------------------------------------------------------
--   1. api.mg_next      เรียก sbc.mg_finish_stats(p_game) (อัปเดต mg_best + ลบแชท gc_clear)
--   2. api.mg_quit      คืน logic สลับตา sbc.mg_turn_next เมื่อคนที่ถึงตากดออก + ลบแชทเมื่อห้องปิด
--   3. sbc.cg_tick      สุ่มลมตอนหมดเวลาตาด้วย sbc.cg_wind_for(g.size) ตามขนาดสนามจริง
--   4. api.home_extra   นับ missions_open กรองตามรอบ (mission_period_start) และแผนก (dept_id)
-- =============================================================================

-- ── 1) มินิกอล์ฟ: จบเกมต้องเรียก sbc.mg_finish_stats (อัปเดต mg_stats + mg_best + ลบแชท gc_clear) ──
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

-- ── 2) มินิกอล์ฟ: ออกห้องแล้วต้องเปลี่ยนตาทันทีถ้าเป็นตาของคนที่ออก + ล้างแชทเมื่อห้องปิด ──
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
    update sbc.mg_games set status = 'gone', ended_at = now(), turn = null, turn_at = null, seq = seq + 1
     where id = p_game and status in ('wait', 'live');
    perform sbc.gc_clear('mg', p_game);
    return sbc.ok();
  end if;
  select count(*) into v_left from sbc.mg_players where game = p_game and left_at is null;
  if v_left = 0 then
    update sbc.mg_games set status = 'gone', ended_at = now(), turn = null, turn_at = null, seq = seq + 1
     where id = p_game;
    perform sbc.gc_clear('mg', p_game);
  else
    if g.host = v_emp then
      update sbc.mg_games set host = (select emp from sbc.mg_players
        where game = p_game and left_at is null order by ord limit 1) where id = p_game;
    end if;
    if g.turn = v_emp then
      perform sbc.mg_turn_next(p_game);
    else
      update sbc.mg_games set seq = seq + 1 where id = p_game;
    end if;
  end if;
  return sbc.ok();
end $$;

-- ── 3) ปาแครอท: หมดเวลาตาต้องสุ่มลมตามขนาดสนาม (cg_wind_for) ──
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
           wind = sbc.cg_wind_for(g.size), seq = seq + 1,
           last_shot = jsonb_build_object('by', g.turn, 'timeout', true, 'seq', g.seq + 1)
     where id = p_id;
  end if;
end $$;

-- ── 4) หน้าแรก: missions_open กรองตามรอบ (period) และแผนก (dept_id) ตรงกับ mission_list ──
create or replace function api.home_extra(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object(
    'checkins', (select count(*) from sbc.checkins where emp_id = v_emp),
    'streak', (with d as (select day, day - (row_number() over (order by day))::int as g from sbc.checkins where emp_id = v_emp)
               select coalesce((select count(*) from d where g = (select g from d where day = (select max(day) from d))
                                 and (select max(day) from d) >= (now() at time zone 'Asia/Bangkok')::date - 1), 0)),
    'prefs', (select coalesce(extra->'prefs', '{}'::jsonb) from sbc.employees where emp_id = v_emp),
    'badges', sbc.badges(v_emp),
    'upcoming', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'kind', kind, 'label_th', label_th, 'label_en', label_en, 'color', color) order by day)
                 from (select * from sbc.calendar where kind <> 'weekend' and day >= (now() at time zone 'Asia/Bangkok')::date
                        order by day limit 5) c), '[]'::jsonb),
    'missions_open', (select count(*) from sbc.missions m where m.status = 'active'
                        and (m.start_at is null or m.start_at <= now()) and (m.end_at is null or m.end_at > now())
                        and (m.dept_id is null or m.dept_id = v_dept)
                        and (select count(*) from sbc.mission_submissions s
                              where s.mission_id = m.id and s.emp_id = v_emp and s.status <> 'rejected'
                                and s.created_at >= sbc.mission_period_start(m.period)) < m.max_per_user),
    'servicesit_url', sbc.setting('app.servicesit_url'),
    'community', coalesce(sbc.setting('app.community_links'), '[]'::jsonb)));
end $$;

insert into sbc.migrations(name) values ('063_audit_fixes') on conflict do nothing;
notify pgrst, 'reload schema';
