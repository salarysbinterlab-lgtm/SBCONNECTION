-- =============================================================================
-- 040_carrot_v2.sql — มินิเกมปาแครอท รอบ 2 (ผู้ใช้สั่ง 2026-12-14 · #0107)
-- -----------------------------------------------------------------------------
--   ชุดลงสนาม: ผสมเองทีละช่อง (หัว/เสื้อ/กางเกง/เครื่องประดับ) จากชิ้นที่ปลดแล้ว — ปลดตามน้องคู่แชท "คู่ไหนก็ได้"
--     ใช้ชุดสูงสุดในบรรดาคู่ที่ฟักแล้วและไฟยังไม่ดับ (sbc.pet_sets ของไฟปัจจุบัน) · ไม่มีเลย = กระต่ายเปล่า (ผ้าพันคอสีแผนก)
--     ไฟลด → ชิ้นที่ล็อกถูกซ่อน (ยังจำไว้) · เกมที่เริ่มแล้วใช้ชุดตอนเริ่มเกม (out_a / out_b) จนจบ
--   คะแนน (games.carrot_reward · แอดมินตั้ง · แยกจากวงล้อ):
--     give_points=false (ค่าเริ่ม) = แข่งอันดับในเกมอย่างเดียว · true = ชนะ "นับได้" ครบทุก every ครั้ง → +points แต้มบริษัท
--     ชนะนับได้ = KO หรืออีกฝ่ายยอมแพ้หลังเริ่มเกม ≥ min_sec วิ (หนีเกม/หลุดไม่นับ) · ชนะคนเดิมนับได้ ≤ same_opp ครั้ง/วัน
--     แต้มจากเกมนี้ต่อวัน ≤ daily_cap · ปิดกลับเป็นแข่งอันดับ: แต้มที่ให้ไปแล้วไม่ดึงคืน
--   เขียนทับในไฟล์นี้: sbc.cg_card · sbc.cg_finish · sbc.cg_state_json
-- =============================================================================

alter table sbc.cg_stats add column if not exists outfit jsonb not null default '{}'::jsonb;
alter table sbc.cg_stats add column if not exists qwins int not null default 0;            -- ชนะที่นับได้ (สะสม)
alter table sbc.cg_stats add column if not exists reward_pts int not null default 0;       -- แต้มบริษัทที่ได้จากเกมนี้ (สะสม)
alter table sbc.cg_games add column if not exists out_a jsonb not null default '{}'::jsonb;
alter table sbc.cg_games add column if not exists out_b jsonb not null default '{}'::jsonb;

create table if not exists sbc.cg_qwins (
  game_id bigint primary key references sbc.cg_games(id) on delete cascade,
  emp_id  text not null references sbc.employees(emp_id) on delete cascade,
  opp     text not null references sbc.employees(emp_id) on delete cascade,
  day     date not null,
  points  int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists cg_qwins_emp_day_ix on sbc.cg_qwins (emp_id, day);
alter table sbc.cg_qwins enable row level security;
revoke all on sbc.cg_qwins from public, anon, authenticated;

insert into sbc.settings(key, value, description, is_public, level) values
  ('games.carrot_reward', '{"give_points":false,"every":10,"points":5,"daily_cap":20,"same_opp":3,"min_sec":30}',
   'มินิเกมปาแครอท: คะแนน/แต้มบริษัท (ปิด "ให้แต้มบริษัท" = แข่งอันดับในเกมอย่างเดียว)',
   false, 'admin')
on conflict (key) do nothing;

insert into sbc.messages(code, th, en) values
  ('E_CG_NO_FIRE', 'ยังไม่มีชุดให้ใส่ — มีน้องคู่แชทที่ฟักแล้วอย่างน้อย 1 คู่ก่อนนะ', 'No outfits yet — hatch a chat bunny with a friend first')
on conflict (code) do update set th = excluded.th, en = excluded.en;

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('CG_REWARD', 'points', 'แต้มจากเกมปาแครอท', 'Carrot game reward', true),
  ('CG_DRESS',  'games',  'แต่งชุดลงสนามปาแครอท', 'Carrot game outfit', false)
on conflict (code) do nothing;

-- ── ชุดลงสนาม ─────────────────────────────────────────────────────────────────────
-- ชุดสูงสุดที่ปลดแล้ว จากทุกคู่แชทที่ฟักแล้วและไฟยังไม่ดับ (0 = ไม่มี)
create or replace function sbc.cg_max_set(p_emp text) returns int language sql stable set search_path = pg_catalog, sbc as $$
  select coalesce(max(sbc.pet_sets(f.count)), 0)
    from sbc.chat_fires f join sbc.pair_pets p on p.room = f.room and p.hatched_at is not null
   where (f.room like 'dm:' || p_emp || ':%' or f.room like 'dm:%:' || p_emp)
     and (split_part(f.room, ':', 2) = p_emp or split_part(f.room, ':', 3) = p_emp)
     and sbc.fire_status(f.last_day, f.gap_day, f.count, f.room) in ('ok', 'pending')
$$;

create or replace function sbc.cg_outfit_of(p_emp text) returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select sbc.pet_visible((select s.outfit from sbc.cg_stats s where s.emp_id = p_emp), sbc.cg_max_set(p_emp))
$$;

-- การ์ดผู้เล่น (เขียนทับ 039): + outfit ที่ใส่ได้ตอนนี้
create or replace function sbc.cg_card(p_emp text) returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick', coalesce(e.nick_th, e.first_th, e.first_en),
           'avatar', sbc.file_url(e.avatar_file, 96), 'dept_id', e.dept_id, 'dept_code', d.code, 'dept_th', d.name_th, 'dept_en', d.name_en,
           'outfit', sbc.cg_outfit_of(e.emp_id))
    from sbc.employees e left join sbc.departments d on d.id = e.dept_id where e.emp_id = p_emp
$$;

-- เริ่มเกม = จำชุดตอนนั้นไว้ (ไฟลดกลางเกมไม่ทำให้ชุดหาย)
create or replace function sbc.cg_games_outfit_trg() returns trigger language plpgsql set search_path = pg_catalog, sbc as $$
begin
  new.out_a := sbc.cg_outfit_of(new.a); new.out_b := sbc.cg_outfit_of(new.b);
  return new;
end $$;
drop trigger if exists cg_games_outfit on sbc.cg_games;
create trigger cg_games_outfit before insert on sbc.cg_games for each row execute function sbc.cg_games_outfit_trg();

create or replace function sbc.cg_state_json(p_id bigint, p_me text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('id', g.id, 'status', g.status, 'seq', g.seq, 'me', case when g.a = p_me then 'a' else 'b' end,
           'a', sbc.cg_card(g.a) || jsonb_build_object('outfit', g.out_a), 'b', sbc.cg_card(g.b) || jsonb_build_object('outfit', g.out_b),
           'hp_a', g.hp_a, 'hp_b', g.hp_b, 'turn', g.turn,
           'turn_left', greatest(0, coalesce((sbc.setting('games.carrot_turn_sec'))::text::int, 15) - extract(epoch from now() - g.turn_at)::int),
           'wind', g.wind, 'items_a', to_jsonb(g.items_a), 'items_b', to_jsonb(g.items_b), 'extra', g.extra,
           'last_shot', g.last_shot, 'winner', g.winner, 'reason', g.reason, 'reward', g.reward)
    from (select g.*, (select jsonb_build_object('points', q.points) from sbc.cg_qwins q where q.game_id = g.id and q.points > 0) reward
            from sbc.cg_games g where g.id = p_id) g
$$;

create or replace function api.cg_outfit(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_max int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  v_max := sbc.cg_max_set(v_emp);
  return sbc.ok(jsonb_build_object('sets', v_max, 'max_sets', greatest(coalesce((sbc.setting('bunny.config')->>'sets')::int, 5), 1),
    'step', sbc.bunny_step(), 'outfit', sbc.pet_visible((select outfit from sbc.cg_stats where emp_id = v_emp), v_max)));
end $$;

-- บันทึกชุด: {head,top,bottom,acc} = รหัสชิ้น / null · ชิ้นต้องอยู่ในชุดที่ปลดแล้ว
--   ช่องที่ส่ง null แต่ของเดิมเป็นชิ้นที่ล็อกอยู่ (ซ่อน) → เก็บของเดิมไว้ ไฟกลับมาแล้วโผล่เอง (แบบเดียวกับ pet_dress)
create or replace function api.cg_outfit_save(p_token text, p_outfit jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_max int; k text; v text; old jsonb; v_new jsonb := '{}'::jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if jsonb_typeof(p_outfit) is distinct from 'object' then return sbc.err('E_INVALID'); end if;
  v_max := sbc.cg_max_set(v_emp);
  if v_max < 1 then return sbc.err('E_CG_NO_FIRE'); end if;
  insert into sbc.cg_stats(emp_id) values (v_emp) on conflict do nothing;
  select outfit into old from sbc.cg_stats where emp_id = v_emp for update;
  foreach k in array array['head', 'top', 'bottom', 'acc'] loop
    v := nullif(p_outfit->>k, '');
    if v is null then
      if old->>k ~ ('^' || k || '-\d{1,2}-\d{1,2}$') and split_part(old->>k, '-', 2)::int > v_max then v_new := v_new || jsonb_build_object(k, old->>k); end if;
      continue;
    end if;
    if v !~ ('^' || k || '-\d{1,2}-\d{1,2}$') or split_part(v, '-', 2)::int > v_max then return sbc.err('E_INVALID'); end if;
    v_new := v_new || jsonb_build_object(k, v);
  end loop;
  update sbc.cg_stats set outfit = v_new, updated_at = now() where emp_id = v_emp;
  perform sbc.log_event(v_emp, 'CG_DRESS', 'cg_outfit', v_emp, null, v_new, null, 'app');
  return sbc.ok(jsonb_build_object('outfit', sbc.pet_visible(v_new, v_max), 'sets', v_max));
end $$;

-- ── จบเกม (เขียนทับ 039): อันดับในเกม + แต้มบริษัทตามที่แอดมินตั้ง ─────────────────────
create or replace function sbc.cg_reward_cfg() returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select '{"give_points":false,"every":10,"points":5,"daily_cap":20,"same_opp":3,"min_sec":30}'::jsonb || coalesce(sbc.setting('games.carrot_reward'), '{}'::jsonb)
$$;

create or replace function sbc.cg_finish(p_id bigint, p_winner text, p_reason text)
returns void language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare g sbc.cg_games%rowtype; v_loser text; c jsonb := sbc.cg_reward_cfg(); v_day date := sbc.today_th();
        v_q int; v_every int; v_pts int := 0; v_today int;
begin
  update sbc.cg_games set status = 'done', winner = p_winner, reason = p_reason, ended_at = now(), seq = seq + 1
   where id = p_id and status = 'live' returning * into g;
  if not found then return; end if;
  v_loser := case when g.a = p_winner then g.b else g.a end;
  insert into sbc.cg_stats(emp_id) values (g.a), (g.b) on conflict do nothing;
  update sbc.cg_stats set games = games + 1, wins = wins + 1, streak = streak + 1, best_streak = greatest(best_streak, streak + 1),
         hits = hits + case when emp_id = g.a then g.hits_a else g.hits_b end,
         score = score + 10 + case when emp_id = g.a then g.hits_a else g.hits_b end, updated_at = now()
   where emp_id = p_winner;
  update sbc.cg_stats set games = games + 1, losses = losses + 1, streak = 0,
         hits = hits + case when emp_id = g.a then g.hits_a else g.hits_b end,
         score = score + case when emp_id = g.a then g.hits_a else g.hits_b end, updated_at = now()
   where emp_id = v_loser;

  -- ชนะที่นับได้: KO หรือยอมแพ้หลัง min_sec · ชนะคนเดิมไม่เกิน same_opp ครั้ง/วัน
  if (p_reason = 'ko' or (p_reason = 'forfeit' and g.ended_at - g.created_at >= make_interval(secs => greatest((c->>'min_sec')::int, 0))))
     and (select count(*) from sbc.cg_qwins q where q.emp_id = p_winner and q.opp = v_loser and q.day = v_day) < greatest((c->>'same_opp')::int, 0) then
    update sbc.cg_stats set qwins = qwins + 1 where emp_id = p_winner returning qwins into v_q;
    v_every := (c->>'every')::int;
    if (c->>'give_points')::boolean and coalesce(v_every, 0) > 0 and v_q % v_every = 0 and (c->>'points')::int > 0 then
      select coalesce(sum(q.points), 0) into v_today from sbc.cg_qwins q where q.emp_id = p_winner and q.day = v_day;
      v_pts := least((c->>'points')::int, greatest((c->>'daily_cap')::int - v_today, 0));
    end if;
    insert into sbc.cg_qwins(game_id, emp_id, opp, day, points) values (p_id, p_winner, v_loser, v_day, v_pts);
    if v_pts > 0 then
      perform sbc.add_points(p_winner, v_pts, 'CG_REWARD', 'cg_game', p_id::text, 'ชนะเกมปาแครอทครบ ' || v_q || ' ครั้ง');
      update sbc.cg_stats set reward_pts = reward_pts + v_pts where emp_id = p_winner;
      insert into sbc.notifications(emp_id, title, title_en, body, kind, ref_type)
      values (p_winner, '🥕 ได้ ' || v_pts || ' แต้มจากเกมปาแครอท!', '🥕 +' || v_pts || ' points from the carrot game!',
              'ชนะครบ ' || v_q || ' ครั้งแล้ว เก่งมาก', 'system', 'carrot');
    end if;
  end if;

  perform sbc.log_event(p_winner, 'CG_RESULT', 'cg_game', p_id::text, null, jsonb_build_object('win', true, 'reason', p_reason), null, 'app');
  perform sbc.log_event(v_loser, 'CG_RESULT', 'cg_game', p_id::text, null, jsonb_build_object('win', false, 'reason', p_reason), null, 'app');
end $$;

-- ข้อมูลคะแนนสำหรับหน้าล็อบบี้ (ไม่ต้องใช้สิทธิ์แอดมิน)
create or replace function api.cg_reward_info(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; c jsonb := sbc.cg_reward_cfg();
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('give_points', (c->>'give_points')::boolean, 'every', (c->>'every')::int, 'points', (c->>'points')::int,
    'daily_cap', (c->>'daily_cap')::int, 'qwins', coalesce((select qwins from sbc.cg_stats where emp_id = v_emp), 0),
    'reward_pts', coalesce((select reward_pts from sbc.cg_stats where emp_id = v_emp), 0),
    'today', coalesce((select sum(points) from sbc.cg_qwins where emp_id = v_emp and day = sbc.today_th()), 0)));
end $$;
