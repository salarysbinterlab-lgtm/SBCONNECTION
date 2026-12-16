-- ════════ #0151 · แชทในเกม (กอล์ฟ + แครอท) ════════
-- ผู้ใช้สั่ง: "เพิ่ม chatbox ในเกม ทั้ง 2 เกมด้วยแบบ real-time พร้อมสติ๊กเกอร์
--             พูด debuff ใส่กวนประสาทได้ พิมพ์แชทได้ ไม่เก็บข้อมูลแชท หายตอนเกมจบ"
--   ตกลงกันแล้วว่า debuff = กวนเฉย ๆ ไม่มีผลกับเกม (เกมยังยุติธรรม)
--   และคุยได้เฉพาะคนในห้อง/เกมนั้น
--
-- "ไม่เก็บข้อมูล หายตอนเกมจบ" ทำจริง 3 ชั้น:
--   1) ตารางนี้เป็น unlogged — ไม่เขียน WAL จึงไม่ติดไปกับการสำรองข้อมูลและ replica
--   2) ลบทันทีที่เกมจบ (เรียกจาก mg_finish_stats และ cg_finish)
--   3) กวาดทิ้งอัตโนมัติทุกครั้งที่มีคนส่งข้อความ: อะไรที่เก่ากว่า 2 ชั่วโมงไปหมด
--      กันกรณีเกมค้างไม่เคยจบ ข้อความจะไม่ค้างอยู่ในฐานข้ามวัน

create unlogged table if not exists sbc.game_chat (
  id     bigserial primary key,
  gkind  text not null check (gkind in ('mg', 'cg')),   -- mg = มินิกอล์ฟ · cg = แครอท
  gid    bigint not null,
  emp    text not null,
  kind   text not null default 'text' check (kind in ('text', 'sticker', 'taunt')),
  body   text not null,
  at     timestamptz not null default now()
);
create index if not exists game_chat_room on sbc.game_chat (gkind, gid, id);

-- คนนี้อยู่ในเกมนั้นจริงไหม (กันคนนอกแอบส่งเข้าห้องคนอื่น)
create or replace function sbc.gc_in_game(p_kind text, p_gid bigint, p_emp text)
returns boolean language sql stable set search_path = pg_catalog, sbc as $$
  select case p_kind
    when 'mg' then exists (select 1 from sbc.mg_players p where p.game = p_gid and p.emp = p_emp)
    when 'cg' then exists (select 1 from sbc.cg_games g where g.id = p_gid and p_emp in (g.a, g.b))
    else false end
$$;

-- ── ส่งข้อความ ──
create or replace function api.gc_send(p_token text, p_kind text, p_gid bigint, p_body text, p_type text default 'text')
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_body text; v_n int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if p_kind not in ('mg', 'cg') then return sbc.err('E_INVALID'); end if;
  if coalesce(p_type, 'text') not in ('text', 'sticker', 'taunt') then return sbc.err('E_INVALID'); end if;
  if not sbc.gc_in_game(p_kind, p_gid, v_emp) then return sbc.err('E_NOT_FOUND'); end if;

  v_body := btrim(coalesce(p_body, ''));
  if v_body = '' then return sbc.err('E_INVALID'); end if;
  if length(v_body) > 120 then v_body := left(v_body, 120); end if;

  -- กันสแปมรัว ๆ: 6 ข้อความต่อ 10 วินาทีต่อคน พอให้แซวกันได้แต่ไม่ถล่มจอ
  select count(*) into v_n from sbc.game_chat
   where gkind = p_kind and gid = p_gid and emp = v_emp and at > now() - interval '10 seconds';
  if v_n >= 6 then return sbc.err('E_RATE'); end if;

  delete from sbc.game_chat where at < now() - interval '2 hours';   -- กวาดของค้าง
  insert into sbc.game_chat (gkind, gid, emp, kind, body) values (p_kind, p_gid, v_emp, coalesce(p_type, 'text'), v_body);
  return sbc.ok(jsonb_build_object('sent', true));
end $$;

-- ── อ่านข้อความใหม่ (ส่ง after มาเพื่อเอาเฉพาะที่ยังไม่เคยเห็น) ──
create or replace function api.gc_read(p_token text, p_kind text, p_gid bigint, p_after bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.gc_in_game(p_kind, p_gid, v_emp) then return sbc.err('E_NOT_FOUND'); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((
    select jsonb_agg(jsonb_build_object('id', c.id, 'emp', c.emp, 'kind', c.kind, 'body', c.body,
             'me', c.emp = v_emp, 'at', c.at,
             'name', (select sbc.display_name(e) from sbc.employees e where e.emp_id = c.emp))
           order by c.id)
      from (select * from sbc.game_chat
             where gkind = p_kind and gid = p_gid and id > coalesce(p_after, 0)
             order by id limit 40) c), '[]'::jsonb)));
end $$;

-- ── เกมจบ = ลบแชทของเกมนั้นทิ้ง ──
create or replace function sbc.gc_clear(p_kind text, p_gid bigint) returns void
language sql volatile set search_path = pg_catalog, sbc as $$
  delete from sbc.game_chat where gkind = p_kind and gid = p_gid
$$;

grant execute on function api.gc_send(text, text, bigint, text, text) to anon, authenticated;
grant execute on function api.gc_read(text, text, bigint, bigint) to anon, authenticated;

-- ── เกมจบ = ลบแชทในเกมทิ้งทันที (ต่อท้าย 062) ──
--    ต้องแก้ทั้งสองเกม ไม่งั้นข้อความจะค้างอยู่จนกว่าตัวกวาด 2 ชั่วโมงจะทำงาน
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
  perform sbc.gc_clear('mg', p_game);   -- #0151 เกมจบ แชทในเกมหายไปด้วย
end $$;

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
  perform sbc.gc_clear('cg', p_id);   -- #0151 เกมจบ แชทในเกมหายไปด้วย
end $$;
