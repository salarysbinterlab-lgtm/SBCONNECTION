-- =====================================================================
-- 095_uno_6p_6colors.sql — 🌈 SB UNO โหมด 6 คน 6 สี (สมดุลสำรับ 162/168 ใบ) (#0229)
--   · เพิ่ม 2 สีใหม่สำหรับห้อง 6 คน: 'p' (ม่วง Amethyst) และ 'o' (ส้ม Sunset)
--   · สมดุลจำนวนไพ่ห้อง 6 คน: 6 สี × 25 ใบ (150) + Wild 6 + Wild+4 6 (+ SB Wild 6) = 162 / 168 ใบ
--     แจก 6 คน × 7 ใบ = 42 ใบ เหลือกองจั่ว 120–126 ใบ สมดุลเท่ากติกามาตรฐาน 4 คน!
-- =====================================================================

-- 1) ขยาย constraint ของ cur_color ให้รองรับ 6 สี ('r', 'y', 'm', 'b', 'p', 'o')
do $$
declare v_con text;
begin
  select conname into v_con
    from pg_constraint
   where conrelid = 'sbc.uno_games'::regclass
     and contype = 'c'
     and pg_get_constraintdef(oid) ilike '%cur_color%';
  if v_con is not null then
    execute format('alter table sbc.uno_games drop constraint %I', v_con);
  end if;
  alter table sbc.uno_games add constraint uno_games_cur_color_chk
    check (cur_color in ('r', 'y', 'm', 'b', 'p', 'o'));
end $$;

-- 2) สร้างสำรับไพ่รองรับทั้ง 4 สี (108/112 ใบ) และโหมด 6 คน 6 สี (162/168 ใบ)
drop function if exists sbc.uno_make_deck(boolean);
create or replace function sbc.uno_make_deck(
  p_sb_wild    boolean default true,
  p_six_colors boolean default false
) returns jsonb language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare
  v_cards jsonb[];
  v_cols  text[];
  v_wilds int;
  c       text;
  n       int;
  i       int;
  v_out   jsonb;
begin
  v_cols  := case when coalesce(p_six_colors, false)
                  then array['r', 'y', 'm', 'b', 'p', 'o']
                  else array['r', 'y', 'm', 'b'] end;
  v_wilds := case when coalesce(p_six_colors, false) then 6 else 4 end;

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
  for i in 1..v_wilds loop
    v_cards := array_append(v_cards, jsonb_build_object('c', 'w', 'v', 'wd'));
    v_cards := array_append(v_cards, jsonb_build_object('c', 'w', 'v', 'p4'));
    if coalesce(p_sb_wild, true) then
      v_cards := array_append(v_cards, jsonb_build_object('c', 'w', 'v', 'sbw'));
    end if;
  end loop;

  select jsonb_agg(x order by random()) into v_out from unnest(v_cards) x;
  return coalesce(v_out, '[]'::jsonb);
end $$;

-- 3) อัปเดต uno_draw_cards ให้สร้างสำรับสำรองตามโหมด 4/6 สี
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
        v_deck := sbc.uno_make_deck(g.rule_sb_wild, g.max_players >= 6);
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

-- 4) อัปเดต uno_apply_play ให้รองรับเลือกสี Wild ครบ 6 สีเมื่อ max_players >= 6
create or replace function sbc.uno_apply_play(
  p_game        bigint,
  p_slot        int,
  p_idx         int,
  p_pick_color  text default null,
  p_target_slot int  default null
) returns jsonb language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare
  g           sbc.uno_games%rowtype;
  v_pl        sbc.uno_players%rowtype;
  v_total     int;
  v_card      jsonb;
  v_top       jsonb;
  v_new_hand  jsonb;
  v_cc        text;
  v_cv        text;
  v_col       text;
  v_dir       smallint;
  v_next      int;
  v_stack     int;
  v_chal      jsonb := null;
  v_had_col   boolean := false;
  v_tgt       int;
  v_h1        jsonb;
  v_h2        jsonb;
  v_ev        jsonb;
  v_old_hands jsonb[];
  v_valid     text[];
  i           int;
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

  select exists (select 1 from jsonb_array_elements(v_pl.hand) x where x->>'c' = g.cur_color) into v_had_col;

  v_valid := case when g.max_players >= 6
                  then array['r', 'y', 'm', 'b', 'p', 'o']
                  else array['r', 'y', 'm', 'b'] end;

  v_new_hand := v_pl.hand - p_idx;
  v_cc := v_card->>'c';
  v_cv := v_card->>'v';
  v_col := case when v_cc = 'w' then
             case when p_pick_color = any(v_valid) then p_pick_color else g.cur_color end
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

  if v_cv = 'p4' and v_pl.emp_id is not null then
    insert into sbc.uno_stats (emp_id, plus4_sent, updated_at) values (v_pl.emp_id, 1, now())
    on conflict (emp_id) do update set plus4_sent = sbc.uno_stats.plus4_sent + 1, updated_at = now();
  end if;

  if jsonb_array_length(v_new_hand) = 0 then
    v_ev := jsonb_build_object('kind', 'win', 'by_slot', p_slot, 'by_name', v_pl.name, 'card', v_card, 'color', v_col, 'ts', extract(epoch from now())::bigint);
    update sbc.uno_games set last_event = v_ev where id = p_game;
    perform sbc.uno_finish_match(p_game, p_slot);
    return sbc.ok(jsonb_build_object('won', true));
  end if;

  if v_cv = 'rev' then
    if v_total = 2 then
      v_next := p_slot;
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

-- 5) อัปเดตบอทให้เลือกสีจาก 6 สีได้ในห้อง 6 คน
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
  v_valid  text[];
  v_tgt    int;
  v_next   int;
  v_draw_n int;
  i        int;
begin
  select * into g from sbc.uno_games where id = p_game and status = 'play' for update;
  if not found then return; end if;

  select count(*)::int into v_total from sbc.uno_players where game_id = p_game;
  select * into v_pl from sbc.uno_players where game_id = p_game and slot = g.turn_slot;

  if not v_pl.is_bot then
    if now() < coalesce(g.turn_at, g.started_at, now()) + make_interval(secs => g.turn_sec) then
      return;
    end if;
    v_draw_n := greatest(1, g.draw_stack);
    perform sbc.uno_draw_cards(p_game, v_pl.slot, v_draw_n);
    v_next := sbc.uno_next_slot(v_pl.slot, g.dir, v_total, 1);
    update sbc.uno_games
       set turn_slot = v_next, draw_stack = 0, pending_challenge = null, turn_at = now(),
           last_event = jsonb_build_object('kind', 'timeout', 'by_slot', v_pl.slot, 'by_name', v_pl.name, 'draw', v_draw_n, 'ts', extract(epoch from now())::bigint)
     where id = p_game;
    return;
  end if;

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
  v_valid := case when g.max_players >= 6
                  then array['r', 'y', 'm', 'b', 'p', 'o']
                  else array['r', 'y', 'm', 'b'] end;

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
    if jsonb_array_length(v_pl.hand) = 2 and random() < 0.85 then
      update sbc.uno_players set said_uno = true where game_id = p_game and slot = v_pl.slot;
    end if;

    select x->>'c' into v_col
      from jsonb_array_elements(v_pl.hand) x
     where x->>'c' = any(v_valid)
     group by x->>'c' order by count(*) desc limit 1;
    v_col := coalesce(v_col, v_valid[1 + floor(random() * array_length(v_valid, 1))::int]);

    select slot into v_tgt from sbc.uno_players where game_id = p_game and slot <> v_pl.slot
     order by jsonb_array_length(hand) asc limit 1;

    perform sbc.uno_apply_play(p_game, v_pl.slot, v_idx, v_col, v_tgt);
  else
    v_draw_n := greatest(1, g.draw_stack);
    perform sbc.uno_draw_cards(p_game, v_pl.slot, v_draw_n);
    v_next := sbc.uno_next_slot(v_pl.slot, g.dir, v_total, 1);
    update sbc.uno_games
       set turn_slot = v_next, draw_stack = 0, pending_challenge = null, turn_at = now(),
           last_event = jsonb_build_object('kind', 'draw', 'by_slot', v_pl.slot, 'by_name', v_pl.name, 'draw', v_draw_n, 'ts', extract(epoch from now())::bigint)
     where id = p_game;
  end if;
end $$;

-- 6) อัปเดต api.uno_begin ให้แจกสำรับ 6 สี (162/168 ใบ) อัตโนมัติสำหรับห้อง 6 คน
create or replace function api.uno_begin(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc, api as $$
declare
  v_emp     text;
  g         sbc.uno_games%rowtype;
  v_cnt     int;
  v_total   int;
  v_six     boolean;
  v_valid   text[];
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
  bot_cols  text[] := array['#00c3b3','#f43f5e','#f59e0b','#0ea5e9','#a855f7','#f97316'];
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

  v_six := (g.max_players >= 6);
  v_valid := case when v_six then array['r','y','m','b','p','o'] else array['r','y','m','b'] end;

  v_deck := sbc.uno_make_deck(g.rule_sb_wild, v_six);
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

  loop
    v_first := v_deck -> 0;
    v_deck := v_deck - 0;
    exit when (v_first->>'v') not in ('p4', 'sbw');
    v_deck := v_deck || jsonb_build_array(v_first);
  end loop;

  v_cur_col := case when (v_first->>'c') = 'w'
                    then v_valid[1 + floor(random() * array_length(v_valid, 1))::int]
                    else v_first->>'c' end;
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

notify pgrst, 'reload schema';
