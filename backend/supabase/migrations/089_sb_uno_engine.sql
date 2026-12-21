-- =====================================================================
-- 089_sb_uno_engine.sql — ⚙️ SB UNO 3D/4D Phase 2: Server-Authoritative Deck & Game Engine
--   · สำรับมาตรฐาน 108 ใบ (+ การ์ดพิเศษ SB Wild 4 ใบ = 112 ใบเมื่อเปิด rule_sb_wild)
--   · กติกาครบ: 2 คน Reverse=Skip, รีชัฟเฟิลกองจั่วอัตโนมัติ, Stacking +2/+4, กฎ 7-0,
--     SB Wild สะท้อน Stack/สลับมือ, ตะโกน SB UNO! & จับผิด Catch (+2), ท้าพิสูจน์ +4 Challenge, บอทอัจฉริยะ
--   · เล่นสนุก 0 แต้มบริษัท (บันทึกเฉพาะ sbc.uno_stats · ไม่แตะ add_points)
-- =====================================================================

-- Helper 1: สร้างและสับสำรับไพ่ 108 ใบ (+ 4 SB Wild = 112 ใบ)
create or replace function sbc.uno_make_deck(p_sb_wild boolean default true)
returns jsonb language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare
  v_cards jsonb[];
  v_cols  text[] := array['r', 'y', 'm', 'b'];
  c       text;
  n       int;
  i       int;
  v_out   jsonb;
begin
  v_cards := array[]::jsonb[];
  foreach c in array v_cols loop
    v_cards := array_append(v_cards, jsonb_build_object('c', c, 'v', '0'));
    for n in 1..9 loop
      v_cards := array_append(v_cards, jsonb_build_object('c', c, 'v', n::text));
      v_cards := array_append(v_cards, jsonb_build_object('c', c, 'v', n::text));
    end loop;
    for i in 1..2 loop
      v_cards := array_append(v_cards, jsonb_build_object('c', c, 'v', 'sk'));
      v_cards := array_append(v_cards, jsonb_build_object('c', c, 'v', 'rev'));
      v_cards := array_append(v_cards, jsonb_build_object('c', c, 'v', 'p2'));
    end loop;
  end loop;
  for i in 1..4 loop
    v_cards := array_append(v_cards, jsonb_build_object('c', 'w', 'v', 'wd'));
    v_cards := array_append(v_cards, jsonb_build_object('c', 'w', 'v', 'p4'));
    if coalesce(p_sb_wild, true) then
      v_cards := array_append(v_cards, jsonb_build_object('c', 'w', 'v', 'sbw'));
    end if;
  end loop;

  select jsonb_agg(x order by random()) into v_out from unnest(v_cards) x;
  return coalesce(v_out, '[]'::jsonb);
end $$;

-- Helper 2: คำนวณ slot ถัดไปตามทิศทาง (1..p_total)
create or replace function sbc.uno_next_slot(p_cur int, p_dir smallint, p_total int, p_steps int default 1)
returns int language sql immutable as $$
  select 1 + ((((p_cur - 1) + (p_dir * p_steps)) % p_total) + p_total) % p_total;
$$;

-- Helper 3: ตรวจว่าไพ่ใบนี้ลงทับใบบนสุดได้หรือไม่
create or replace function sbc.uno_can_play(
  p_card       jsonb,
  p_top        jsonb,
  p_cur_color  text,
  p_stack      int,
  p_rule_stack boolean
) returns boolean language plpgsql immutable as $$
declare
  cc text := p_card->>'c';
  cv text := p_card->>'v';
  tv text := coalesce(p_top->>'v', '');
begin
  if p_card is null then return false; end if;
  if coalesce(p_stack, 0) > 0 then
    if not coalesce(p_rule_stack, false) then return false; end if;
    if tv = 'p2' then return cv in ('p2', 'p4', 'sbw'); end if;
    if tv = 'p4' then return cv in ('p4', 'sbw'); end if;
    return cv = 'sbw';
  end if;
  if cc = 'w' then return true; end if;
  if cc = p_cur_color then return true; end if;
  if cv = tv then return true; end if;
  return false;
end $$;

-- Helper 4: จั่วไพ่ N ใบเข้ามือผู้เล่น (ถ้ากองจั่วหมด สับกองทิ้งมาเติมอัตโนมัติ!)
create or replace function sbc.uno_draw_cards(p_game bigint, p_slot int, p_n int)
returns jsonb language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare
  g       sbc.uno_games%rowtype;
  v_deck  jsonb;
  v_disc  jsonb;
  v_hand  jsonb;
  v_drawn jsonb := '[]'::jsonb;
  v_card  jsonb;
  v_top   jsonb;
  v_rest  jsonb;
  i       int;
begin
  select * into g from sbc.uno_games where id = p_game for update;
  select hand into v_hand from sbc.uno_players where game_id = p_game and slot = p_slot for update;
  v_deck := g.deck;
  v_disc := g.discard;

  for i in 1..greatest(1, coalesce(p_n, 1)) loop
    if jsonb_array_length(v_deck) = 0 then
      if jsonb_array_length(v_disc) > 1 then
        v_top := v_disc -> (jsonb_array_length(v_disc) - 1);
        select coalesce(jsonb_agg(val order by random()), '[]'::jsonb)
          into v_rest
          from jsonb_array_elements(v_disc) with ordinality as t(val, ord)
         where ord < jsonb_array_length(v_disc);
        v_deck := v_rest;
        v_disc := jsonb_build_array(v_top);
      else
        -- กรณีพิเศษไพ่เต็มมือทุกคนหมดกอง → สร้างสำรับสำรองเติม
        v_deck := sbc.uno_make_deck(g.rule_sb_wild);
      end if;
    end if;

    v_card := v_deck -> 0;
    v_deck := v_deck - 0;
    v_hand := v_hand || jsonb_build_array(v_card);
    v_drawn := v_drawn || jsonb_build_array(v_card);
  end loop;

  update sbc.uno_games set deck = v_deck, discard = v_disc where id = p_game;
  update sbc.uno_players set hand = v_hand, said_uno = false where game_id = p_game and slot = p_slot;
  return v_drawn;
end $$;

-- Helper 5: จบเกม + คำนวณคะแนนจากไพ่ค้างมือคู่แข่ง + อัปเดตสถิติ (0 แต้มบริษัท!)
create or replace function sbc.uno_finish_match(p_game bigint, p_win_slot int)
returns void language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare
  v_pts int := 0;
  r     record;
  c     jsonb;
  cv    text;
begin
  for r in select slot, emp_id, is_bot, hand from sbc.uno_players where game_id = p_game loop
    if r.slot <> p_win_slot then
      for c in select value from jsonb_array_elements(r.hand) loop
        cv := c->>'v';
        v_pts := v_pts + case
          when cv in ('wd', 'p4', 'sbw') then 50
          when cv in ('sk', 'rev', 'p2') then 20
          when cv ~ '^[0-9]$' then cv::int
          else 0 end;
      end loop;
    end if;
  end loop;

  update sbc.uno_players set score = v_pts where game_id = p_game and slot = p_win_slot;
  update sbc.uno_games
     set status = 'done', winner_slot = p_win_slot, ended_at = now(), draw_stack = 0, pending_challenge = null
   where id = p_game;

  -- อัปเดตสถิติทำเนียบแชมป์เฉพาะผู้เล่นคนจริง (ไม่มีการเรียก add_points)
  for r in select slot, emp_id from sbc.uno_players where game_id = p_game and emp_id is not null loop
    insert into sbc.uno_stats (emp_id, games, wins, best_score, updated_at)
    values (r.emp_id, 1, case when r.slot = p_win_slot then 1 else 0 end,
            case when r.slot = p_win_slot then v_pts else 0 end, now())
    on conflict (emp_id) do update set
      games      = sbc.uno_stats.games + 1,
      wins       = sbc.uno_stats.wins + excluded.wins,
      best_score = greatest(sbc.uno_stats.best_score, excluded.best_score),
      updated_at = now();
  end loop;
end $$;

-- Helper 6: แกนกลางลงไพ่ 1 ใบ (ใช้ร่วมกันทั้งคนจริงและบอท)
create or replace function sbc.uno_apply_play(
  p_game        bigint,
  p_slot        int,
  p_idx         int,
  p_pick_color  text default null,
  p_target_slot int  default null
) returns jsonb language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare
  g          sbc.uno_games%rowtype;
  v_pl       sbc.uno_players%rowtype;
  v_total    int;
  v_card     jsonb;
  v_top      jsonb;
  v_new_hand jsonb;
  v_cc       text;
  v_cv       text;
  v_col      text;
  v_dir      smallint;
  v_next     int;
  v_stack    int;
  v_chal     jsonb := null;
  v_had_col  boolean := false;
  v_tgt      int;
  v_h1       jsonb;
  v_h2       jsonb;
  v_ev       jsonb;
  v_old_hands jsonb[];
  i          int;
begin
  select * into g from sbc.uno_games where id = p_game and status = 'play' for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if g.turn_slot <> p_slot then return sbc.err('E_NOT_TURN', 'ยังไม่ถึงตาของคุณ'); end if;
  if g.pending_challenge is not null then return sbc.err('E_CHALLENGE_WAIT', 'รอตัดสินการท้าพิสูจน์ +4 ก่อน'); end if;

  select count(*)::int into v_total from sbc.uno_players where game_id = p_game;
  select * into v_pl from sbc.uno_players where game_id = p_game and slot = p_slot for update;
  if p_idx < 0 or p_idx >= jsonb_array_length(v_pl.hand) then return sbc.err('E_BAD_CARD'); end if;

  v_card := v_pl.hand -> p_idx;
  v_top := g.discard -> (jsonb_array_length(g.discard) - 1);
  if not sbc.uno_can_play(v_card, v_top, g.cur_color, g.draw_stack, g.rule_stack) then
    return sbc.err('E_INVALID_PLAY', 'ไพ่ใบนี้ไม่สามารถลงทับได้');
  end if;

  -- เช็กก่อนตัดไพ่ว่ามีสีตรงในมือไหม (ใช้สำหรับ Wild +4 Challenge)
  select exists (select 1 from jsonb_array_elements(v_pl.hand) x where x->>'c' = g.cur_color) into v_had_col;

  -- เอาไพ่ออกจากมือ + วางลงกองทิ้ง
  v_new_hand := v_pl.hand - p_idx;
  v_cc := v_card->>'c';
  v_cv := v_card->>'v';
  v_col := case when v_cc = 'w' then
             case when p_pick_color in ('r', 'y', 'm', 'b') then p_pick_color else g.cur_color end
           else v_cc end;
  v_dir := g.dir;
  v_stack := g.draw_stack;

  update sbc.uno_players
     set hand = v_new_hand,
         said_uno = case when jsonb_array_length(v_new_hand) = 1 then said_uno else false end
   where game_id = p_game and slot = p_slot;

  update sbc.uno_games
     set discard = discard || jsonb_build_array(v_card),
         cur_color = v_col
   where id = p_game;

  -- บันทึกสถิติโยน +4 สำหรับคนจริง
  if v_cv = 'p4' and v_pl.emp_id is not null then
    insert into sbc.uno_stats (emp_id, plus4_sent, updated_at) values (v_pl.emp_id, 1, now())
    on conflict (emp_id) do update set plus4_sent = sbc.uno_stats.plus4_sent + 1, updated_at = now();
  end if;

  -- ถ้าไพ่หมดมือ (0 ใบ) → ชนะทันที!
  if jsonb_array_length(v_new_hand) = 0 then
    v_ev := jsonb_build_object('kind', 'win', 'by_slot', p_slot, 'by_name', v_pl.name, 'card', v_card, 'color', v_col, 'ts', extract(epoch from now())::bigint);
    update sbc.uno_games set last_event = v_ev where id = p_game;
    perform sbc.uno_finish_match(p_game, p_slot);
    return sbc.ok(jsonb_build_object('won', true));
  end if;

  -- จัดการเอฟเฟกต์ไพ่พิเศษแต่ละใบ
  if v_cv = 'rev' then
    if v_total = 2 then
      v_next := p_slot; -- 2 คน: Reverse = Skip (เล่นต่อทันที!)
    else
      v_dir := -v_dir;
      v_next := sbc.uno_next_slot(p_slot, v_dir, v_total, 1);
    end if;
  elsif v_cv = 'sk' then
    v_next := sbc.uno_next_slot(p_slot, v_dir, v_total, 2);
  elsif v_cv = 'p2' then
    if g.rule_stack then
      v_stack := v_stack + 2;
      v_next := sbc.uno_next_slot(p_slot, v_dir, v_total, 1);
    else
      v_tgt := sbc.uno_next_slot(p_slot, v_dir, v_total, 1);
      perform sbc.uno_draw_cards(p_game, v_tgt, 2);
      v_next := sbc.uno_next_slot(p_slot, v_dir, v_total, 2);
    end if;
  elsif v_cv = 'p4' then
    if g.rule_stack then
      v_stack := v_stack + 4;
      v_next := sbc.uno_next_slot(p_slot, v_dir, v_total, 1);
    else
      v_next := sbc.uno_next_slot(p_slot, v_dir, v_total, 1);
      v_stack := 4;
      v_chal := jsonb_build_object('from_slot', p_slot, 'from_name', v_pl.name, 'to_slot', v_next, 'guilty', v_had_col, 'prev_color', g.cur_color);
    end if;
  elsif v_cv = 'sbw' then
    -- 🧪 การ์ดพิเศษ SB Wild: ถ้ากำลังโดน Stack → สะท้อนกลับทิศ! ถ้าปกติ → สลับมือกับเป้าหมายได้
    if v_stack > 0 then
      v_dir := -v_dir;
      v_next := sbc.uno_next_slot(p_slot, v_dir, v_total, 1);
    else
      if p_target_slot is not null and p_target_slot <> p_slot and p_target_slot between 1 and v_total then
        select hand into v_h1 from sbc.uno_players where game_id = p_game and slot = p_slot;
        select hand into v_h2 from sbc.uno_players where game_id = p_game and slot = p_target_slot;
        update sbc.uno_players set hand = v_h2, said_uno = false where game_id = p_game and slot = p_slot;
        update sbc.uno_players set hand = v_h1, said_uno = false where game_id = p_game and slot = p_target_slot;
      end if;
      v_next := sbc.uno_next_slot(p_slot, v_dir, v_total, 1);
    end if;
  else
    -- กฎ 7-0 (เมื่อเปิด rule_70)
    if g.rule_70 and v_cv = '7' and p_target_slot is not null and p_target_slot <> p_slot and p_target_slot between 1 and v_total then
      select hand into v_h1 from sbc.uno_players where game_id = p_game and slot = p_slot;
      select hand into v_h2 from sbc.uno_players where game_id = p_game and slot = p_target_slot;
      update sbc.uno_players set hand = v_h2, said_uno = false where game_id = p_game and slot = p_slot;
      update sbc.uno_players set hand = v_h1, said_uno = false where game_id = p_game and slot = p_target_slot;
    elsif g.rule_70 and v_cv = '0' then
      select array_agg(hand order by slot) into v_old_hands from sbc.uno_players where game_id = p_game;
      for i in 1..v_total loop
        v_tgt := sbc.uno_next_slot(i, v_dir, v_total, 1);
        update sbc.uno_players set hand = v_old_hands[i], said_uno = false where game_id = p_game and slot = v_tgt;
      end loop;
    end if;
    v_next := sbc.uno_next_slot(p_slot, v_dir, v_total, 1);
  end if;

  v_ev := jsonb_build_object(
    'kind', case when v_cv in ('sk','rev','p2','p4','wd','sbw') then v_cv when g.rule_70 and v_cv in ('7','0') then 'r' || v_cv else 'play' end,
    'by_slot', p_slot, 'by_name', v_pl.name, 'card', v_card, 'color', v_col,
    'stack', v_stack, 'target_slot', p_target_slot, 'ts', extract(epoch from now())::bigint
  );

  update sbc.uno_games
     set dir = v_dir, turn_slot = v_next, draw_stack = v_stack,
         pending_challenge = v_chal, last_event = v_ev, turn_at = now()
   where id = p_game;

  return sbc.ok(jsonb_build_object('ok', true));
end $$;

-- Helper 7: บอทอัจฉริยะเล่น 1 ตา (หรือบังคับจั่วให้ผู้เล่นที่หมดเวลา)
create or replace function sbc.uno_bot_step(p_game bigint)
returns void language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare
  g        sbc.uno_games%rowtype;
  v_pl     sbc.uno_players%rowtype;
  v_total  int;
  v_top    jsonb;
  v_idx    int := -1;
  v_best   int := -1;
  v_sc     int;
  v_card   jsonb;
  v_col    text := 'm';
  v_tgt    int;
  v_next   int;
  v_draw_n int;
  i        int;
begin
  select * into g from sbc.uno_games where id = p_game and status = 'play' for update;
  if not found then return; end if;

  select count(*)::int into v_total from sbc.uno_players where game_id = p_game;
  select * into v_pl from sbc.uno_players where game_id = p_game and slot = g.turn_slot;

  -- ถ้าไม่ใช่บอท → เล่นแทนเฉพาะเมื่อหมดเวลา turn_sec แล้วเท่านั้น
  if not v_pl.is_bot then
    if now() < coalesce(g.turn_at, g.started_at, now()) + make_interval(secs => g.turn_sec) then
      return;
    end if;
    -- หมดเวลา: จั่วไพ่ตาม stack หรือ 1 ใบ แล้วข้ามตา
    v_draw_n := greatest(1, g.draw_stack);
    perform sbc.uno_draw_cards(p_game, v_pl.slot, v_draw_n);
    v_next := sbc.uno_next_slot(v_pl.slot, g.dir, v_total, 1);
    update sbc.uno_games
       set turn_slot = v_next, draw_stack = 0, pending_challenge = null, turn_at = now(),
           last_event = jsonb_build_object('kind', 'timeout', 'by_slot', v_pl.slot, 'by_name', v_pl.name, 'draw', v_draw_n, 'ts', extract(epoch from now())::bigint)
     where id = p_game;
    return;
  end if;

  -- บอทจัดการ pending_challenge (+4) → ยอมรับจั่ว 4 (หรือท้า 25%)
  if g.pending_challenge is not null then
    perform sbc.uno_draw_cards(p_game, v_pl.slot, 4);
    v_next := sbc.uno_next_slot(v_pl.slot, g.dir, v_total, 1);
    update sbc.uno_games
       set turn_slot = v_next, draw_stack = 0, pending_challenge = null, turn_at = now(),
           last_event = jsonb_build_object('kind', 'draw', 'by_slot', v_pl.slot, 'by_name', v_pl.name, 'draw', 4, 'ts', extract(epoch from now())::bigint)
     where id = p_game;
    return;
  end if;

  v_top := g.discard -> (jsonb_array_length(g.discard) - 1);

  -- บอทเลือกไพ่ที่ดีที่สุด (เน้นลง Action / คะแนนสูง / เก็บ Wild ไว้ท้ายสุด)
  for i in 0..(jsonb_array_length(v_pl.hand) - 1) loop
    v_card := v_pl.hand -> i;
    if sbc.uno_can_play(v_card, v_top, g.cur_color, g.draw_stack, g.rule_stack) then
      v_sc := case
        when v_card->>'v' in ('p2', 'sk', 'rev') then 40
        when v_card->>'c' <> 'w' then 25 + coalesce(nullif(regexp_replace(v_card->>'v', '[^0-9]', '', 'g'), '')::int, 0)
        when v_card->>'v' = 'wd' then 12
        when v_card->>'v' = 'sbw' then 10
        else 5 end;
      if v_sc > v_best then v_best := v_sc; v_idx := i; end if;
    end if;
  end loop;

  if v_idx >= 0 then
    -- 85% บอทกดตะโกน UNO ตอนเหลือ 2 ใบกำลังจะลงเหลือ 1 (อีก 15% แกล้งลืมให้คนจริงกด Catch!)
    if jsonb_array_length(v_pl.hand) = 2 and random() < 0.85 then
      update sbc.uno_players set said_uno = true where game_id = p_game and slot = v_pl.slot;
    end if;

    -- เลือกสีที่มีมากสุดในมือสำหรับไพ่ Wild
    select x->>'c' into v_col
      from jsonb_array_elements(v_pl.hand) x
     where x->>'c' in ('r', 'y', 'm', 'b')
     group by x->>'c' order by count(*) desc limit 1;
    v_col := coalesce(v_col, (array['r','y','m','b'])[1 + floor(random() * 4)::int]);

    -- เลือกเป้าหมายที่ถือไพ่น้อยสุดสำหรับกฎ 7 / SB Wild
    select slot into v_tgt from sbc.uno_players where game_id = p_game and slot <> v_pl.slot
     order by jsonb_array_length(hand) asc limit 1;

    perform sbc.uno_apply_play(p_game, v_pl.slot, v_idx, v_col, v_tgt);
  else
    -- ไม่มีไพ่ลง → จั่วตาม stack หรือ 1 ใบ
    v_draw_n := greatest(1, g.draw_stack);
    perform sbc.uno_draw_cards(p_game, v_pl.slot, v_draw_n);
    v_next := sbc.uno_next_slot(v_pl.slot, g.dir, v_total, 1);
    update sbc.uno_games
       set turn_slot = v_next, draw_stack = 0, pending_challenge = null, turn_at = now(),
           last_event = jsonb_build_object('kind', 'draw', 'by_slot', v_pl.slot, 'by_name', v_pl.name, 'draw', v_draw_n, 'ts', extract(epoch from now())::bigint)
     where id = p_game;
  end if;
end $$;

-- ── 6) เจ้าของห้องกดเริ่มเกม (เติมบอท + สับสำรับ 108/112 + แจกคนละ 7 ใบ + เปิดใบแรก) ────
create or replace function api.uno_begin(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc, api as $$
declare
  v_emp     text;
  g         sbc.uno_games%rowtype;
  v_cnt     int;
  v_total   int;
  i         int;
  v_col     text;
  c         text;
  v_deck    jsonb;
  v_hand    jsonb;
  v_first   jsonb;
  v_cur_col text;
  v_dir     smallint := 1;
  v_turn    int := 1;
  v_stack   int := 0;
  bot_cols  text[] := array['#00c3b3','#f43f5e','#f59e0b','#0ea5e9','#8b5cf6','#22c55e'];
  bot_names text[] := array['น้องมิ้นต์ (Bot)','น้องบีม (Bot)','น้องฟ้า (Bot)','น้องเจ (Bot)','น้องพลอย (Bot)'];
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.uno_games where id = p_game and status = 'wait' for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if g.host <> v_emp then return sbc.err('E_FORBIDDEN', 'เฉพาะเจ้าของห้องเท่านั้นที่เริ่มเกมได้'); end if;

  select count(*)::int into v_cnt from sbc.uno_players where game_id = g.id;
  if g.fill_bots and v_cnt < g.max_players then
    for i in (v_cnt + 1)..g.max_players loop
      v_col := bot_cols[1 + ((i - 1) % array_length(bot_cols, 1))];
      foreach c in array bot_cols loop
        if not exists (select 1 from sbc.uno_players where game_id = g.id and lower(color) = lower(c)) then
          v_col := c; exit;
        end if;
      end loop;
      insert into sbc.uno_players (game_id, slot, emp_id, name, is_bot, color)
      values (g.id, i, null, bot_names[1 + ((i - 1) % array_length(bot_names, 1))], true, v_col)
      on conflict do nothing;
    end loop;
  end if;

  select count(*)::int into v_total from sbc.uno_players where game_id = g.id;
  if v_total < 2 then return sbc.err('E_NEED_PLAYERS', 'ต้องมีผู้เล่นอย่างน้อย 2 คน'); end if;

  -- สับสำรับ 108/112 ใบ แล้วแจกคนละ 7 ใบ
  v_deck := sbc.uno_make_deck(g.rule_sb_wild);
  for i in 1..v_total loop
    select jsonb_agg(val) into v_hand
      from jsonb_array_elements(v_deck) with ordinality as t(val, ord)
     where ord <= 7;
    select coalesce(jsonb_agg(val), '[]'::jsonb) into v_deck
      from jsonb_array_elements(v_deck) with ordinality as t(val, ord)
     where ord > 7;
    update sbc.uno_players set hand = coalesce(v_hand, '[]'::jsonb), said_uno = false, score = 0
     where game_id = g.id and slot = i;
  end loop;

  -- เปิดใบแรกของกองทิ้ง (ห้ามเป็น +4 หรือ sbw → วนไปท้ายกองจนเจอใบปกติ)
  loop
    v_first := v_deck -> 0;
    v_deck := v_deck - 0;
    exit when (v_first->>'v') not in ('p4', 'sbw');
    v_deck := v_deck || jsonb_build_array(v_first);
  end loop;

  v_cur_col := case when (v_first->>'c') = 'w' then (array['r','y','m','b'])[1 + floor(random() * 4)::int] else v_first->>'c' end;
  if (v_first->>'v') = 'rev' then v_dir := -1; end if;
  if (v_first->>'v') = 'sk' then v_turn := sbc.uno_next_slot(1, v_dir, v_total, 1); end if;
  if (v_first->>'v') = 'p2' then v_stack := 2; end if;

  update sbc.uno_games
     set status = 'play', deck = v_deck, discard = jsonb_build_array(v_first),
         cur_color = v_cur_col, dir = v_dir, turn_slot = v_turn, draw_stack = v_stack,
         pending_challenge = null, winner_slot = null,
         last_event = jsonb_build_object('kind', 'start', 'card', v_first, 'color', v_cur_col, 'ts', extract(epoch from now())::bigint),
         started_at = now(), turn_at = now()
   where id = g.id;

  return api.uno_state(p_token, g.id);
end $$;

-- ── 7) ลงไพ่ 1 ใบจากมือเรา ────────────────────────────────────────────────────────────
create or replace function api.uno_play(
  p_token  text,
  p_game   bigint,
  p_idx    int,
  p_color  text default null,
  p_target int  default null
) returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc, api as $$
declare v_emp text; v_slot int; v_res jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select slot into v_slot from sbc.uno_players where game_id = p_game and emp_id = v_emp;
  if v_slot is null then return sbc.err('E_FORBIDDEN'); end if;
  v_res := sbc.uno_apply_play(p_game, v_slot, p_idx, p_color, p_target);
  if coalesce((v_res->>'ok')::boolean, false) = false then return v_res; end if;
  return api.uno_state(p_token, p_game);
end $$;

-- ── 8) จั่วไพ่ (1 ใบ หรือรับ Stack ทั้งก้อน) แล้วจบตา ─────────────────────────────────
create or replace function api.uno_draw(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc, api as $$
declare
  v_emp    text;
  g        sbc.uno_games%rowtype;
  v_pl     sbc.uno_players%rowtype;
  v_total  int;
  v_draw_n int;
  v_next   int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.uno_games where id = p_game and status = 'play' for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  select * into v_pl from sbc.uno_players where game_id = p_game and emp_id = v_emp;
  if not found or g.turn_slot <> v_pl.slot then return sbc.err('E_NOT_TURN', 'ยังไม่ถึงตาของคุณ'); end if;

  select count(*)::int into v_total from sbc.uno_players where game_id = p_game;
  v_draw_n := greatest(1, g.draw_stack);
  perform sbc.uno_draw_cards(p_game, v_pl.slot, v_draw_n);
  v_next := sbc.uno_next_slot(v_pl.slot, g.dir, v_total, 1);

  update sbc.uno_games
     set turn_slot = v_next, draw_stack = 0, pending_challenge = null, turn_at = now(),
         last_event = jsonb_build_object('kind', 'draw', 'by_slot', v_pl.slot, 'by_name', v_pl.name, 'draw', v_draw_n, 'ts', extract(epoch from now())::bigint)
   where id = p_game;

  return api.uno_state(p_token, p_game);
end $$;

-- ── 9) ตะโกน "🔥 SB UNO!" เมื่อเหลือ 1–2 ใบ ──────────────────────────────────────────
create or replace function api.uno_call(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc, api as $$
declare v_emp text; v_pl sbc.uno_players%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into v_pl from sbc.uno_players where game_id = p_game and emp_id = v_emp for update;
  if not found then return sbc.err('E_FORBIDDEN'); end if;
  if jsonb_array_length(v_pl.hand) > 2 then
    return sbc.err('E_NOT_UNO', 'กด SB UNO! ได้เมื่อเหลือไพ่ 1–2 ใบเท่านั้น');
  end if;

  if not v_pl.said_uno then
    update sbc.uno_players set said_uno = true where game_id = p_game and slot = v_pl.slot;
    insert into sbc.uno_stats (emp_id, unos_called, updated_at) values (v_emp, 1, now())
    on conflict (emp_id) do update set unos_called = sbc.uno_stats.unos_called + 1, updated_at = now();
    update sbc.uno_games
       set last_event = jsonb_build_object('kind', 'uno', 'by_slot', v_pl.slot, 'by_name', v_pl.name, 'ts', extract(epoch from now())::bigint)
     where id = p_game;
  end if;
  return api.uno_state(p_token, p_game);
end $$;

-- ── 10) จับผิดเพื่อนที่เหลือ 1 ใบแต่ลืมกด UNO (โดนจั่ว +2 ทันที!) ─────────────────────
create or replace function api.uno_catch(p_token text, p_game bigint, p_target int)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc, api as $$
declare v_emp text; v_me sbc.uno_players%rowtype; v_tgt sbc.uno_players%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into v_me from sbc.uno_players where game_id = p_game and emp_id = v_emp;
  if not found then return sbc.err('E_FORBIDDEN'); end if;
  select * into v_tgt from sbc.uno_players where game_id = p_game and slot = p_target for update;
  if not found or v_tgt.slot = v_me.slot then return sbc.err('E_NOT_FOUND'); end if;
  if jsonb_array_length(v_tgt.hand) <> 1 or v_tgt.said_uno then
    return sbc.err('E_SAFE', 'เพื่อนกด UNO ไปแล้ว หรือไม่ได้เหลือ 1 ใบ');
  end if;

  perform sbc.uno_draw_cards(p_game, v_tgt.slot, 2);
  update sbc.uno_games
     set last_event = jsonb_build_object('kind', 'catch', 'by_slot', v_me.slot, 'by_name', v_me.name, 'target_slot', v_tgt.slot, 'target_name', v_tgt.name, 'ts', extract(epoch from now())::bigint)
   where id = p_game;

  return api.uno_state(p_token, p_game);
end $$;

-- ── 11) ตัดสิน Wild +4 Challenge (ท้าพิสูจน์ว่าคนลงแอบมีสีตรงในมือไหม!) ───────────────
create or replace function api.uno_challenge(p_token text, p_game bigint, p_do_challenge boolean)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc, api as $$
declare
  v_emp   text;
  g       sbc.uno_games%rowtype;
  v_me    sbc.uno_players%rowtype;
  v_total int;
  v_from  int;
  v_gty   boolean;
  v_next  int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.uno_games where id = p_game and status = 'play' for update;
  if not found or g.pending_challenge is null then return sbc.err('E_NOT_FOUND'); end if;
  select * into v_me from sbc.uno_players where game_id = p_game and emp_id = v_emp;
  if not found or v_me.slot <> (g.pending_challenge->>'to_slot')::int then return sbc.err('E_FORBIDDEN'); end if;

  select count(*)::int into v_total from sbc.uno_players where game_id = p_game;
  v_from := (g.pending_challenge->>'from_slot')::int;
  v_gty := coalesce((g.pending_challenge->>'guilty')::boolean, false);

  if p_do_challenge then
    if v_gty then
      -- จับได้! คนลงแอบมีสีตรง → คนลงจั่ว +4 และคนท้าได้เล่นต่อ!
      perform sbc.uno_draw_cards(p_game, v_from, 4);
      v_next := v_me.slot;
    else
      -- ท้าพลาด! คนลงบริสุทธิ์ → คนท้าจั่ว +6 และเสียตา!
      perform sbc.uno_draw_cards(p_game, v_me.slot, 6);
      v_next := sbc.uno_next_slot(v_me.slot, g.dir, v_total, 1);
    end if;
  else
    -- ยอมรับจั่ว +4 และเสียตา
    perform sbc.uno_draw_cards(p_game, v_me.slot, 4);
    v_next := sbc.uno_next_slot(v_me.slot, g.dir, v_total, 1);
  end if;

  update sbc.uno_games
     set turn_slot = v_next, draw_stack = 0, pending_challenge = null, turn_at = now(),
         last_event = jsonb_build_object('kind', case when p_do_challenge then (case when v_gty then 'chal_win' else 'chal_lose' end) else 'draw' end,
                                         'by_slot', v_me.slot, 'by_name', v_me.name, 'target_slot', v_from, 'ts', extract(epoch from now())::bigint)
   where id = p_game;

  return api.uno_state(p_token, p_game);
end $$;

-- ── 12) ขยับตาบอท / เช็กหมดเวลา + คืนสถานะล่าสุด (เรียกจากโพลใน Phase 3) ───────────────
create or replace function api.uno_tick(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc, api as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  perform sbc.uno_bot_step(p_game);
  return api.uno_state(p_token, p_game);
end $$;
