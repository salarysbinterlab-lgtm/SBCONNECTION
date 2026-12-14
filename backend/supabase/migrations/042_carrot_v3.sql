-- =============================================================================
-- 042_carrot_v3.sql — มินิเกมปาแครอท รอบ 3 (ผู้ใช้สั่ง 2026-12-14 · #0112)
-- -----------------------------------------------------------------------------
--   ฉากสุ่ม 10 แบบต่อเกม (cg_games.theme 0–9 · ทั้งสองคนเห็นเหมือนกัน · หน้าตาเท่านั้น ฟิสิกส์เท่าเดิม)
--   ไอเทมชุดใหม่ (เกมใหม่): double = ปาครั้งเดียวออก 2 ลูก (ลูก 2 แรง ±0.05) · logo = โลโก้ SB ยักษ์ (พื้นที่โดนกว้าง +14 · แรง ×1.6)
--                         bottle = ขวดแล็บ (โดนตรงไหนก็ 25) · heal = +25 · เกมเก่าที่ค้าง: power/stink ยังใช้ได้
--   ประวัติแพ้/ชนะ "คู่ใครคู่มัน": api.cg_history (รวมทุกคู่ / รายคู่) · อันดับ 2 แบบ: คะแนน / ชนะรวม (api.cg_board)
--   ล็อบบี้: คนที่มีคำท้าค้าง (ส่ง/รับ) = invited (ท้าแทรกไม่ได้ เหมือนคนกำลังเล่น)
--   คะแนน: -1 = ไม่จำกัด (same_opp · daily_cap) — หน้าตั้งค่ากลางใส่ค่าติดลบไม่ได้ จึงย้ายไปแก้ที่การ์ดแอดมิน → เกม (api.adm_cg_*)
--   ล้างอันดับ (ฤดูกาลใหม่): เก็บอันดับเดิมไว้ใน cg_seasons · ประวัติเกมไม่ลบ · ชุด/ความคืบหน้าแต้มไม่ล้าง
--   เขียนทับในไฟล์นี้: sbc.setting_page · sbc.cg_sim · sbc.cg_state_json · sbc.cg_finish · api.cg_lobby · api.cg_throw
-- =============================================================================

alter table sbc.cg_games add column if not exists theme smallint not null default (floor(random() * 10))::smallint;
alter table sbc.cg_games alter column items_a set default array['double', 'logo', 'bottle', 'heal'];
alter table sbc.cg_games alter column items_b set default array['double', 'logo', 'bottle', 'heal'];

create table if not exists sbc.cg_seasons (
  id bigint generated always as identity primary key,
  ended_at timestamptz not null default now(),
  ended_by text,
  board jsonb not null default '[]'::jsonb
);
alter table sbc.cg_seasons enable row level security;
revoke all on sbc.cg_seasons from public, anon, authenticated;

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('CG_ADMIN', 'admin', 'ตั้งค่าเกมปาแครอท', 'Carrot game settings', false),
  ('CG_SEASON', 'admin', 'ล้างอันดับเกมปาแครอท (ฤดูกาลใหม่)', 'Carrot game season reset', true)
on conflict (code) do nothing;

-- ค่าของเกมนี้แก้ที่หน้าแอดมิน → เกม (การ์ดปาแครอท) · หน้าตั้งค่ากลางดูอย่างเดียว + ลิงก์ (เขียนทับ 033)
create or replace function sbc.setting_page(p_key text)
returns text language sql immutable as $$
  select case when p_key = 'fire.config' then 'fires' when p_key like 'game.%' or p_key like 'games.%' then 'games' when p_key = 'home.hero' then 'homepage'
              when p_key like 'hr.%' or p_key = 'onboarding.days' then 'hr'
              when p_key like 'kudos.%' or p_key in ('medals.enabled', 'stars.reward') then 'medals'
              when p_key = 'sys.cooldown' then 'online' when p_key = 'auth.first_password_hash' then 'settings' end
$$;

-- ── ฟิสิกส์ (ต้องตรงกับ sim() ใน carrot.js) · p_big = โลโก้ยักษ์: พื้นที่ชน/โดน กว้างขึ้น 14 ทุกด้าน ─────
drop function if exists sbc.cg_sim(char, numeric, int);
create or replace function sbc.cg_sim(p_side char, p_power numeric, p_wind int, p_big boolean default false)
returns jsonb language plpgsql immutable set search_path = pg_catalog as $$
declare x numeric; y numeric := 120; v numeric; vx numeric; vy numeric; dt numeric := 1.0 / 120; t numeric := 0;
        tx numeric; d int; ang numeric := radians(52); pw numeric := least(1, greatest(0, coalesce(p_power, 0)));
        e numeric := case when coalesce(p_big, false) then 14 else 0 end;
begin
  d := case when p_side = 'a' then 1 else -1 end;
  x := case when p_side = 'a' then 110 else 890 end;
  tx := case when p_side = 'a' then 890 else 110 end;
  v := 320 + 680 * pw; vx := v * cos(ang) * d; vy := v * sin(ang);
  while t < 6 loop
    vx := vx + p_wind * 14 * dt; vy := vy - 980 * dt;
    x := x + vx * dt; y := y + vy * dt; t := t + dt;
    if x >= 482 - e and x <= 518 + e and y <= 190 + e then return jsonb_build_object('hit', 'wall', 'x', round(x), 'y', round(y), 't', round(t, 3)); end if;
    if abs(x - tx) <= 32 + e and y >= 115 and y <= 178 + e then return jsonb_build_object('hit', 'head', 'x', round(x), 'y', round(y), 't', round(t, 3)); end if;
    if abs(x - tx) <= 38 + e and y >= 0 and y < 115 then return jsonb_build_object('hit', 'body', 'x', round(x), 'y', round(y), 't', round(t, 3)); end if;
    if y < 0 then return jsonb_build_object('hit', 'ground', 'x', round(x), 'y', 0, 't', round(t, 3)); end if;
    if x < -40 or x > 1040 then return jsonb_build_object('hit', 'out', 'x', round(x), 'y', round(y), 't', round(t, 3)); end if;
  end loop;
  return jsonb_build_object('hit', 'out', 'x', round(x), 'y', round(y), 't', 6);
end $$;

create or replace function sbc.cg_state_json(p_id bigint, p_me text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('id', g.id, 'status', g.status, 'seq', g.seq, 'me', case when g.a = p_me then 'a' else 'b' end, 'theme', g.theme,
           'a', sbc.cg_card(g.a) || jsonb_build_object('outfit', g.out_a), 'b', sbc.cg_card(g.b) || jsonb_build_object('outfit', g.out_b),
           'hp_a', g.hp_a, 'hp_b', g.hp_b, 'turn', g.turn,
           'turn_left', greatest(0, coalesce((sbc.setting('games.carrot_turn_sec'))::text::int, 15) - extract(epoch from now() - g.turn_at)::int),
           'wind', g.wind, 'items_a', to_jsonb(g.items_a), 'items_b', to_jsonb(g.items_b), 'extra', g.extra,
           'last_shot', g.last_shot, 'winner', g.winner, 'reason', g.reason, 'reward', g.reward)
    from (select g.*, (select jsonb_build_object('points', q.points) from sbc.cg_qwins q where q.game_id = g.id and q.points > 0) reward
            from sbc.cg_games g where g.id = p_id) g
$$;

-- ── ปา: ไอเทมชุดใหม่ (เขียนทับ 039) ─────────────────────────────────────────────
create or replace function api.cg_throw(p_token text, p_id bigint, p_power numeric, p_item text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.cg_games%rowtype; v_side char; v_items text[]; v_heal int := 0; v_hp_opp int; v_hp_me int;
        v_extra boolean := false; v_next char; v_pows numeric[]; v_pw numeric; v_sim jsonb; v_d int; v_dmg int := 0; v_hits int := 0;
        v_shots jsonb := '[]'::jsonb; v_big boolean;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  perform sbc.cg_tick(p_id);
  select * into g from sbc.cg_games where id = p_id and v_emp in (a, b) and status = 'live' for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  v_side := case when g.a = v_emp then 'a' else 'b' end;
  if g.turn <> v_side then return sbc.err('E_CG_TURN'); end if;
  if p_power is null or p_power < 0 or p_power > 1 then return sbc.err('E_INVALID'); end if;
  v_items := case when v_side = 'a' then g.items_a else g.items_b end;
  if p_item is not null and not (p_item = any (v_items)) then return sbc.err('E_INVALID'); end if;
  if p_item is not null then v_items := array_remove(v_items, p_item); end if;

  if p_item = 'heal' then v_heal := 25; end if;
  v_big := p_item = 'logo';
  -- double (ชุดใหม่) = 2 ลูกในตาเดียว · double ของเกมเก่าที่ยังค้าง (มี power ในกระเป๋า) = ได้ปาอีกตาแบบเดิม
  if p_item = 'double' and 'power' = any (case when v_side = 'a' then g.items_a else g.items_b end) then v_extra := true; end if;
  v_pows := case when p_item = 'double' and not v_extra then array[p_power, case when p_power + 0.05 <= 1 then p_power + 0.05 else p_power - 0.05 end]
                 else array[p_power] end;
  foreach v_pw in array v_pows loop
    v_sim := sbc.cg_sim(v_side, v_pw, g.wind, coalesce(v_big, false));
    v_d := 0;
    if v_sim->>'hit' in ('head', 'body') then
      v_d := case when p_item in ('bottle', 'stink') then 25 when v_sim->>'hit' = 'head' then 22 else 14 end;
      if p_item in ('logo', 'power') then v_d := round(v_d * 1.6); end if;
      v_hits := v_hits + 1;
    end if;
    v_dmg := v_dmg + v_d;
    v_shots := v_shots || jsonb_build_array(jsonb_build_object('power', round(v_pw, 4), 'sim', v_sim, 'dmg', v_d));
  end loop;
  v_hp_me := least(100, (case when v_side = 'a' then g.hp_a else g.hp_b end) + v_heal);
  v_hp_opp := greatest(0, (case when v_side = 'a' then g.hp_b else g.hp_a end) - v_dmg);
  v_next := case when v_extra then v_side when v_side = 'a' then 'b' else 'a' end;

  update sbc.cg_games set
     hp_a = case when v_side = 'a' then v_hp_me else v_hp_opp end,
     hp_b = case when v_side = 'b' then v_hp_me else v_hp_opp end,
     items_a = case when v_side = 'a' then v_items else items_a end,
     items_b = case when v_side = 'b' then v_items else items_b end,
     hits_a = hits_a + case when v_side = 'a' then v_hits else 0 end,
     hits_b = hits_b + case when v_side = 'b' then v_hits else 0 end,
     turn = v_next, turn_at = now(), extra = v_extra, seq = seq + 1,
     wind = (floor(random() * 21) - 10)::int,
     last_shot = jsonb_build_object('by', v_side, 'power', round(p_power, 4), 'wind', g.wind, 'item', p_item, 'sim', v_shots->0->'sim',
                                    'dmg', v_dmg, 'heal', v_heal, 'seq', g.seq + 1, 'shots', v_shots),
     seen_a = case when v_side = 'a' then now() else seen_a end, seen_b = case when v_side = 'b' then now() else seen_b end
   where id = p_id;
  if v_hp_opp <= 0 then perform sbc.cg_finish(p_id, v_emp, 'ko'); end if;
  return sbc.ok(sbc.cg_state_json(p_id, v_emp));
end $$;

-- ── จบเกม (เขียนทับ 040): same_opp / daily_cap = -1 → ไม่จำกัด ─────────────────────
create or replace function sbc.cg_finish(p_id bigint, p_winner text, p_reason text)
returns void language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare g sbc.cg_games%rowtype; v_loser text; c jsonb := sbc.cg_reward_cfg(); v_day date := sbc.today_th();
        v_q int; v_every int; v_pts int := 0; v_today int; v_same int; v_cap int;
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

  v_same := coalesce((c->>'same_opp')::int, 3); v_cap := coalesce((c->>'daily_cap')::int, 20);
  if (p_reason = 'ko' or (p_reason = 'forfeit' and g.ended_at - g.created_at >= make_interval(secs => greatest((c->>'min_sec')::int, 0))))
     and (v_same < 0 or (select count(*) from sbc.cg_qwins q where q.emp_id = p_winner and q.opp = v_loser and q.day = v_day) < v_same) then
    update sbc.cg_stats set qwins = qwins + 1 where emp_id = p_winner returning qwins into v_q;
    v_every := (c->>'every')::int;
    if (c->>'give_points')::boolean and coalesce(v_every, 0) > 0 and v_q % v_every = 0 and (c->>'points')::int > 0 then
      select coalesce(sum(q.points), 0) into v_today from sbc.cg_qwins q where q.emp_id = p_winner and q.day = v_day;
      v_pts := case when v_cap < 0 then (c->>'points')::int else least((c->>'points')::int, greatest(v_cap - v_today, 0)) end;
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

-- ── ล็อบบี้ (เขียนทับ 039): + invited = มีคำท้าค้าง (ส่งหรือรับ) → ท้าแทรกไม่ได้ ─────────────
create or replace function api.cg_lobby(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_game bigint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.cg_on() then return sbc.ok(jsonb_build_object('enabled', false)); end if;
  insert into sbc.cg_lobby(emp_id, seen_at) values (v_emp, now()) on conflict (emp_id) do update set seen_at = now();
  update sbc.cg_invites set status = 'expired', answered_at = now() where status = 'pending' and created_at < now() - interval '90 seconds';
  select id into v_game from sbc.cg_games where status = 'live' and v_emp in (a, b) order by id desc limit 1;
  if v_game is not null then perform sbc.cg_tick(v_game); select id into v_game from sbc.cg_games where id = v_game and status = 'live'; end if;
  return sbc.ok(jsonb_build_object('enabled', true, 'game', v_game,
    'me', sbc.cg_card(v_emp) || coalesce((select to_jsonb(s) - 'emp_id' - 'updated_at' - 'outfit' from sbc.cg_stats s where s.emp_id = v_emp), '{}'::jsonb),
    'players', coalesce((select jsonb_agg(sbc.cg_card(e.emp_id) || jsonb_build_object(
                  'lobby', exists (select 1 from sbc.cg_lobby l where l.emp_id = e.emp_id and l.seen_at > now() - interval '30 seconds'),
                  'busy', exists (select 1 from sbc.cg_games g where g.status = 'live' and e.emp_id in (g.a, g.b)),
                  'invited', exists (select 1 from sbc.cg_invites i where i.status = 'pending' and i.created_at > now() - interval '90 seconds'
                                      and e.emp_id in (i.from_emp, i.to_emp) and v_emp not in (i.from_emp, i.to_emp)),
                  'wins', coalesce((select s.wins from sbc.cg_stats s where s.emp_id = e.emp_id), 0))
                order by (e.dept_id = (select dept_id from sbc.employees where emp_id = v_emp)) desc nulls last, sbc.display_name(e))
               from sbc.employees e
              where e.status = 'active' and e.emp_id <> v_emp and sbc.cg_online(e.emp_id)), '[]'::jsonb),
    'incoming', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'from', sbc.cg_card(i.from_emp),
                  'left', greatest(0, 90 - extract(epoch from now() - i.created_at)::int)) order by i.id desc)
               from sbc.cg_invites i where i.to_emp = v_emp and i.status = 'pending'), '[]'::jsonb),
    'outgoing', (select jsonb_build_object('id', i.id, 'to', sbc.cg_card(i.to_emp), 'left', greatest(0, 90 - extract(epoch from now() - i.created_at)::int))
               from sbc.cg_invites i where i.from_emp = v_emp and i.status = 'pending' order by i.id desc limit 1),
    'accepted', (select i.game_id from sbc.cg_invites i where i.from_emp = v_emp and i.status = 'accepted' and i.answered_at > now() - interval '20 seconds'
                  and exists (select 1 from sbc.cg_games g where g.id = i.game_id and g.status = 'live') order by i.id desc limit 1),
    'declined', (select sbc.cg_card(i.to_emp) from sbc.cg_invites i where i.from_emp = v_emp and i.status = 'declined' and i.answered_at > now() - interval '10 seconds' order by i.id desc limit 1)));
end $$;

-- ── อันดับ: by = 'score' (คะแนน) | 'wins' (ชนะรวม · ชนะใครก็นับ) · 20 อันดับแรก + แถวของฉัน ─────────
create or replace function api.cg_board(p_token text, p_by text default 'score')
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_by text := case when p_by = 'wins' then 'wins' else 'score' end;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok((with r as (
      select s.*, row_number() over (order by case when v_by = 'wins' then s.wins else s.score end desc,
                                              case when v_by = 'wins' then s.score else s.wins end desc, s.updated_at) rk
        from sbc.cg_stats s join sbc.employees e on e.emp_id = s.emp_id and e.status = 'active' where s.games > 0)
    select jsonb_build_object('by', v_by,
      'rows', coalesce((select jsonb_agg(sbc.cg_card(r.emp_id) || jsonb_build_object('rank', r.rk, 'score', r.score, 'wins', r.wins, 'losses', r.losses,
                  'hits', r.hits, 'best_streak', r.best_streak, 'games', r.games) order by r.rk) from r where r.rk <= 20), '[]'::jsonb),
      'mine', (select jsonb_build_object('rank', r.rk, 'score', r.score, 'wins', r.wins, 'losses', r.losses, 'games', r.games) from r where r.emp_id = v_emp))));
end $$;

-- ── ประวัติแพ้/ชนะ คู่ใครคู่มัน: p_opp ว่าง = สรุปทุกคู่ · มี = รายเกมกับคนนั้น ─────────────────
create or replace function api.cg_history(p_token text, p_opp text default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if nullif(p_opp, '') is null then
    return sbc.ok(jsonb_build_object('pairs', coalesce((select jsonb_agg(sbc.cg_card(x.opp) || jsonb_build_object('wins', x.w, 'losses', x.l, 'last_at', x.last_at)
                order by x.last_at desc)
       from (select case when g.a = v_emp then g.b else g.a end opp, count(*) filter (where g.winner = v_emp) w,
                    count(*) filter (where g.winner is not null and g.winner <> v_emp) l, max(coalesce(g.ended_at, g.created_at)) last_at
               from sbc.cg_games g where g.status = 'done' and g.winner is not null and v_emp in (g.a, g.b) group by 1 order by max(coalesce(g.ended_at, g.created_at)) desc limit 50) x), '[]'::jsonb)));
  end if;
  return sbc.ok(jsonb_build_object('opp', sbc.cg_card(p_opp),
    'wins', (select count(*) from sbc.cg_games g where g.status = 'done' and v_emp in (g.a, g.b) and p_opp in (g.a, g.b) and g.winner = v_emp),
    'losses', (select count(*) from sbc.cg_games g where g.status = 'done' and v_emp in (g.a, g.b) and p_opp in (g.a, g.b) and g.winner = p_opp),
    'games', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'win', g.winner = v_emp, 'reason', g.reason, 'ended_at', g.ended_at, 'theme', g.theme,
                  'my_hits', case when g.a = v_emp then g.hits_a else g.hits_b end, 'opp_hits', case when g.a = v_emp then g.hits_b else g.hits_a end,
                  'my_hp', case when g.a = v_emp then g.hp_a else g.hp_b end, 'opp_hp', case when g.a = v_emp then g.hp_b else g.hp_a end) order by coalesce(g.ended_at, g.created_at) desc, g.id desc)
       from (select * from sbc.cg_games g where g.status = 'done' and g.winner is not null and v_emp in (g.a, g.b) and p_opp in (g.a, g.b) and p_opp <> v_emp
              order by coalesce(g.ended_at, g.created_at) desc, g.id desc limit 30) g), '[]'::jsonb)));
end $$;

-- ── แอดมิน → เกม: การ์ดปาแครอท ───────────────────────────────────────────────────
create or replace function api.adm_cg(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'rewards.manage');
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('enabled', sbc.cg_on(), 'turn_sec', coalesce((sbc.setting('games.carrot_turn_sec'))::text::int, 15),
    'reward', sbc.cg_reward_cfg(),
    'games_today', (select count(*) from sbc.cg_games where created_at >= (sbc.today_th()::timestamp at time zone 'Asia/Bangkok')),
    'live_now', (select count(*) from sbc.cg_games where status = 'live'),
    'players', (select count(*) from sbc.cg_stats where games > 0),
    'games_total', (select count(*) from sbc.cg_games where status = 'done'),
    'points_total', coalesce((select sum(points) from sbc.cg_qwins), 0),
    'points_today', coalesce((select sum(points) from sbc.cg_qwins where day = sbc.today_th()), 0),
    'top', coalesce((select jsonb_agg(sbc.cg_card(s.emp_id) || jsonb_build_object('score', s.score, 'wins', s.wins, 'losses', s.losses, 'reward_pts', s.reward_pts)
               order by s.score desc, s.wins desc) from (select * from sbc.cg_stats where games > 0 order by score desc, wins desc limit 10) s), '[]'::jsonb),
    'seasons', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'ended_at', x.ended_at, 'ended_by', x.ended_by, 'top', x.board->0) order by x.id desc)
               from (select * from sbc.cg_seasons order by id desc limit 5) x), '[]'::jsonb)));
end $$;

-- บันทึก: enabled · turn_sec (8–60) · reward {give_points, every ≥1, points 0–1000, daily_cap -1|0–100000, same_opp -1|0–100, min_sec 0–300}
create or replace function api.adm_cg_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; r jsonb := p_data->'reward'; v_new jsonb; v_old jsonb := sbc.cg_reward_cfg(); v_sec int;
begin
  v_emp := sbc.admin_emp(p_token, 'rewards.manage');
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if jsonb_typeof(p_data) is distinct from 'object' or jsonb_typeof(p_data->'enabled') is distinct from 'boolean' then return sbc.err('E_INVALID', '{"field":"enabled"}'); end if;
  v_sec := (p_data->>'turn_sec')::int;
  if v_sec is null or v_sec < 8 or v_sec > 60 then return sbc.err('E_INVALID', '{"field":"turn_sec"}'); end if;
  if jsonb_typeof(r) is distinct from 'object' or jsonb_typeof(r->'give_points') is distinct from 'boolean' then return sbc.err('E_INVALID', '{"field":"give_points"}'); end if;
  if (r->>'every')::int is null or (r->>'every')::int < 1 or (r->>'every')::int > 1000 then return sbc.err('E_INVALID', '{"field":"every"}'); end if;
  if (r->>'points')::int is null or (r->>'points')::int < 0 or (r->>'points')::int > 1000 then return sbc.err('E_INVALID', '{"field":"points"}'); end if;
  if (r->>'daily_cap')::int is null or (r->>'daily_cap')::int < -1 or (r->>'daily_cap')::int > 100000 then return sbc.err('E_INVALID', '{"field":"daily_cap"}'); end if;
  if (r->>'same_opp')::int is null or (r->>'same_opp')::int < -1 or (r->>'same_opp')::int > 100 then return sbc.err('E_INVALID', '{"field":"same_opp"}'); end if;
  if (r->>'min_sec')::int is null or (r->>'min_sec')::int < 0 or (r->>'min_sec')::int > 300 then return sbc.err('E_INVALID', '{"field":"min_sec"}'); end if;
  v_new := jsonb_build_object('give_points', (r->>'give_points')::boolean, 'every', (r->>'every')::int, 'points', (r->>'points')::int,
                              'daily_cap', (r->>'daily_cap')::int, 'same_opp', (r->>'same_opp')::int, 'min_sec', (r->>'min_sec')::int);
  update sbc.settings set value = to_jsonb((p_data->>'enabled')::boolean), updated_at = now() where key = 'games.carrot_enabled';
  update sbc.settings set value = to_jsonb(v_sec), updated_at = now() where key = 'games.carrot_turn_sec';
  update sbc.settings set value = v_new, updated_at = now() where key = 'games.carrot_reward';
  perform sbc.log_event(null, 'CG_ADMIN', 'setting', 'games.carrot', null,
    jsonb_build_object('enabled', (p_data->>'enabled')::boolean, 'turn_sec', v_sec, 'before', v_old, 'after', v_new), v_emp, 'admin');
  return sbc.ok();
end $$;

-- ล้างอันดับ (ฤดูกาลใหม่): เก็บ 50 อันดับเดิมใน cg_seasons · ประวัติเกม ชุด และความคืบหน้าแต้มไม่ล้าง
create or replace function api.adm_cg_reset(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint;
begin
  v_emp := sbc.admin_emp(p_token, 'rewards.manage');
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  insert into sbc.cg_seasons(ended_by, board)
  values (v_emp, coalesce((select jsonb_agg(jsonb_build_object('emp_id', s.emp_id, 'name', (select sbc.display_name(e) from sbc.employees e where e.emp_id = s.emp_id),
            'score', s.score, 'wins', s.wins, 'losses', s.losses, 'hits', s.hits) order by s.score desc, s.wins desc)
          from (select * from sbc.cg_stats where games > 0 order by score desc, wins desc limit 50) s), '[]'::jsonb))
  returning id into v_id;
  update sbc.cg_stats set games = 0, wins = 0, losses = 0, hits = 0, streak = 0, best_streak = 0, score = 0, updated_at = now() where games > 0;
  perform sbc.log_event(null, 'CG_SEASON', 'cg_season', v_id::text, null, '{}'::jsonb, v_emp, 'admin');
  return sbc.ok(jsonb_build_object('season', v_id));
end $$;

-- ข้อมูลคะแนนสำหรับล็อบบี้ (เขียนทับ 040): + same_opp (-1 = ไม่จำกัด)
create or replace function api.cg_reward_info(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; c jsonb := sbc.cg_reward_cfg();
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('give_points', (c->>'give_points')::boolean, 'every', (c->>'every')::int, 'points', (c->>'points')::int,
    'daily_cap', (c->>'daily_cap')::int, 'same_opp', (c->>'same_opp')::int,
    'qwins', coalesce((select qwins from sbc.cg_stats where emp_id = v_emp), 0),
    'reward_pts', coalesce((select reward_pts from sbc.cg_stats where emp_id = v_emp), 0),
    'today', coalesce((select sum(points) from sbc.cg_qwins where emp_id = v_emp and day = sbc.today_th()), 0)));
end $$;
