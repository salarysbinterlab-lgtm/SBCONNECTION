-- 045_carrot_fields.sql — กระต่ายปาแครอท: ขนาดสนาม 3 แบบ + ไอเทมลูกไฟ
-- สนาม 0 ปกติ (ค่าเท่าเดิมทุกตัว) · 1 กลาง · 2 ใหญ่
--   สนามกว้างขึ้น = คู่แข่งห่างขึ้น ปาเต็มแรงแบบเดิมจะไปไม่ถึง จึงคูณความเร็วด้วย √(อัตราส่วนระยะ)
--   → 1.00 / 1.21 / 1.39 ทำให้ "เต็มแรงถึงพอดี ๆ" เหมือนสนามปกติ คือยังต้องเล็งจริง
--   ลม: สนามใหญ่เจอลมแรงบ่อยกว่าและแรงได้ถึง 15 · ลูกลอยนานกว่า ลมจึงพัดเบี่ยงมากขึ้นเองตามฟิสิกส์
-- ไอเทม fire (ลูกไฟ): มีเฉพาะสนาม 1–2 · เร็ว ×1.25 · ลมมีผลแค่ 40% · โดนตรงไหนก็ 30
-- ⚠ sim() ใน frontend/js/views/carrot.js ต้องตรงกับ sbc.cg_sim ทุกบรรทัด (ทดสอบเทียบกันก่อน PUSH)

alter table sbc.cg_games   add column if not exists size smallint not null default 0;
alter table sbc.cg_invites add column if not exists size smallint not null default 0;

-- ── ลมตามขนาดสนาม (ของเดิม sbc.cg_wind() ยังอยู่ ใช้เป็นค่าตั้งต้นของคอลัมน์) ──
create or replace function sbc.cg_wind_for(p_size int) returns int language plpgsql volatile set search_path = pg_catalog as $$
declare r float8 := random(); sz int := coalesce(p_size, 0); m int;
begin
  if sz >= 2 then        -- สนามใหญ่: สงบ 3% · เบา 12% · กลาง 25% · แรง 30% · กรรโชก 30% (ถึง 15)
    m := case when r < 0.03 then 0 when r < 0.15 then 1 + floor(random() * 3)::int when r < 0.40 then 4 + floor(random() * 3)::int
              when r < 0.70 then 7 + floor(random() * 2)::int else 9 + floor(random() * 7)::int end;
  elsif sz = 1 then      -- สนามกลาง: สงบ 6% · เบา 22% · กลาง 32% · แรง 25% · กรรโชก 15% (ถึง 12)
    m := case when r < 0.06 then 0 when r < 0.28 then 1 + floor(random() * 3)::int when r < 0.60 then 4 + floor(random() * 3)::int
              when r < 0.85 then 7 + floor(random() * 2)::int else 9 + floor(random() * 4)::int end;
  else                   -- สนามปกติ: เท่าเดิมทุกค่า (#0117)
    m := case when r < 0.12 then 0 when r < 0.45 then 1 + floor(random() * 3)::int when r < 0.80 then 4 + floor(random() * 3)::int
              when r < 0.95 then 7 + floor(random() * 2)::int else 9 + floor(random() * 2)::int end;
  end if;
  return case when random() < 0.5 then -m else m end;
end $$;

-- ── ฟิสิกส์: เพิ่ม p_size / p_fire (มีค่าตั้งต้น จึงเรียกแบบ 4 พารามิเตอร์ได้เหมือนเดิม) ──
drop function if exists sbc.cg_sim(char, numeric, int, boolean);
create or replace function sbc.cg_sim(p_side char, p_power numeric, p_wind int, p_big boolean default false,
                                      p_size int default 0, p_fire boolean default false)
returns jsonb language plpgsql immutable set search_path = pg_catalog as $$
declare x numeric; y numeric := 120; v numeric; vx numeric; vy numeric; dt numeric := 1.0 / 120; t numeric := 0;
        tx numeric; d int; ang numeric := radians(52); pw numeric := least(1, greatest(0, coalesce(p_power, 0)));
        e numeric := case when coalesce(p_big, false) then 14 else 0 end;
        sz int := coalesce(p_size, 0); fr boolean := coalesce(p_fire, false);
        f_w numeric; f_ax numeric; f_bx numeric; f_w0 numeric; f_w1 numeric; f_wh numeric; f_vk numeric; wk numeric;
begin
  f_w  := case sz when 1 then 1400 when 2 then 1800 else 1000 end;
  f_ax := case sz when 1 then  130 when 2 then  150 else  110 end;
  f_bx := case sz when 1 then 1270 when 2 then 1650 else  890 end;
  f_w0 := case sz when 1 then  670 when 2 then  860 else  482 end;
  f_w1 := case sz when 1 then  730 when 2 then  940 else  518 end;
  f_wh := case sz when 1 then  250 when 2 then  320 else  190 end;
  f_vk := case sz when 1 then 1.21 when 2 then 1.39 else 1.00 end;
  wk   := case when fr then 0.4 else 1.0 end;
  d := case when p_side = 'a' then 1 else -1 end;
  x := case when p_side = 'a' then f_ax else f_bx end;
  tx := case when p_side = 'a' then f_bx else f_ax end;
  v := (320 + 680 * pw) * f_vk * case when fr then 1.25 else 1.0 end;
  vx := v * cos(ang) * d; vy := v * sin(ang);
  while t < 6 loop
    vx := vx + p_wind * 14 * wk * dt; vy := vy - 980 * dt;
    x := x + vx * dt; y := y + vy * dt; t := t + dt;
    if x >= f_w0 - e and x <= f_w1 + e and y <= f_wh + e then return jsonb_build_object('hit', 'wall', 'x', round(x), 'y', round(y), 't', round(t, 3)); end if;
    if abs(x - tx) <= 32 + e and y >= 115 and y <= 178 + e then return jsonb_build_object('hit', 'head', 'x', round(x), 'y', round(y), 't', round(t, 3)); end if;
    if abs(x - tx) <= 38 + e and y >= 0 and y < 115 then return jsonb_build_object('hit', 'body', 'x', round(x), 'y', round(y), 't', round(t, 3)); end if;
    if y < 0 then return jsonb_build_object('hit', 'ground', 'x', round(x), 'y', 0, 't', round(t, 3)); end if;
    if x < -40 or x > f_w + 40 then return jsonb_build_object('hit', 'out', 'x', round(x), 'y', round(y), 't', round(t, 3)); end if;
  end loop;
  return jsonb_build_object('hit', 'out', 'x', round(x), 'y', round(y), 't', 6);
end $$;

-- ── state: ส่งขนาดสนามไปให้หน้าเว็บวาดสนามให้ถูก ──
create or replace function sbc.cg_state_json(p_id bigint, p_me text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('id', g.id, 'status', g.status, 'seq', g.seq, 'me', case when g.a = p_me then 'a' else 'b' end, 'theme', g.theme,
           'size', g.size,
           'a', sbc.cg_card(g.a) || jsonb_build_object('outfit', g.out_a), 'b', sbc.cg_card(g.b) || jsonb_build_object('outfit', g.out_b),
           'hp_a', g.hp_a, 'hp_b', g.hp_b, 'turn', g.turn,
           'turn_left', greatest(0, coalesce((sbc.setting('games.carrot_turn_sec'))::text::int, 15) - extract(epoch from now() - g.turn_at)::int),
           'wind', g.wind, 'items_a', to_jsonb(g.items_a), 'items_b', to_jsonb(g.items_b), 'extra', g.extra,
           'last_a', g.last_a, 'last_b', g.last_b,
           'last_shot', g.last_shot, 'winner', g.winner, 'reason', g.reason, 'reward', g.reward)
    from (select g.*, (select jsonb_build_object('points', q.points) from sbc.cg_qwins q where q.game_id = g.id and q.points > 0) reward
            from sbc.cg_games g where g.id = p_id) g
$$;

-- ── ปา: รองรับขนาดสนาม + ลูกไฟ ──
create or replace function api.cg_throw(p_token text, p_id bigint, p_power numeric, p_item text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.cg_games%rowtype; v_side char; v_items text[]; v_heal int := 0; v_hp_opp int; v_hp_me int;
        v_extra boolean := false; v_next char; v_pows numeric[]; v_pw numeric; v_sim jsonb; v_d int; v_dmg int := 0; v_hits int := 0;
        v_shots jsonb := '[]'::jsonb; v_big boolean; v_fire boolean; v_last jsonb; v_lx numeric; v_lh text; v_fx numeric;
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
  if p_item = 'fire' and g.size = 0 then return sbc.err('E_INVALID'); end if;   -- ลูกไฟมีเฉพาะสนามกลาง/ใหญ่
  if p_item is not null then v_items := array_remove(v_items, p_item); end if;

  if p_item = 'heal' then v_heal := 25; end if;
  v_big := p_item = 'logo'; v_fire := p_item = 'fire';
  -- double (ชุดใหม่) = 2 ลูกในตาเดียว · double ของเกมเก่าที่ยังค้าง (มี power ในกระเป๋า) = ได้ปาอีกตาแบบเดิม
  if p_item = 'double' and 'power' = any (case when v_side = 'a' then g.items_a else g.items_b end) then v_extra := true; end if;
  v_pows := case when p_item = 'double' and not v_extra then array[p_power, case when p_power + 0.05 <= 1 then p_power + 0.05 else p_power - 0.05 end]
                 else array[p_power] end;
  foreach v_pw in array v_pows loop
    v_sim := sbc.cg_sim(v_side, v_pw, g.wind, coalesce(v_big, false), g.size, coalesce(v_fire, false));
    v_d := 0;
    if v_sim->>'hit' in ('head', 'body') then
      v_d := case when p_item in ('bottle', 'stink') then 25 when p_item = 'fire' then 30
                  when v_sim->>'hit' = 'head' then 22 else 14 end;
      if p_item in ('logo', 'power') then v_d := round(v_d * 1.6); end if;
      v_hits := v_hits + 1;
    end if;
    v_dmg := v_dmg + v_d;
    v_shots := v_shots || jsonb_build_array(jsonb_build_object('power', round(v_pw, 4), 'sim', v_sim, 'dmg', v_d));
  end loop;
  -- จำแรงปาตาก่อนของคนนี้ (ลูกแรก) + ผล: head/body/wall/long (เลยไป)/short (ขาดไป)
  v_lx := (v_shots->0->'sim'->>'x')::numeric; v_lh := v_shots->0->'sim'->>'hit';
  v_fx := case when v_side = 'a' then (case g.size when 1 then 1270 when 2 then 1650 else 890 end)
               else (case g.size when 1 then 130 when 2 then 150 else 110 end) end;
  v_last := jsonb_build_object('power', round(p_power, 4), 'item', p_item, 'res',
    case when v_lh in ('head', 'body', 'wall') then v_lh
         when (v_side = 'a' and v_lx > v_fx) or (v_side = 'b' and v_lx < v_fx) then 'long' else 'short' end);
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
     last_a = case when v_side = 'a' then v_last else last_a end, last_b = case when v_side = 'b' then v_last else last_b end,
     turn = v_next, turn_at = now(), extra = v_extra, seq = seq + 1,
     wind = sbc.cg_wind_for(g.size),
     last_shot = jsonb_build_object('by', v_side, 'power', round(p_power, 4), 'wind', g.wind, 'item', p_item, 'sim', v_shots->0->'sim',
                                    'dmg', v_dmg, 'heal', v_heal, 'seq', g.seq + 1, 'shots', v_shots),
     seen_a = case when v_side = 'a' then now() else seen_a end, seen_b = case when v_side = 'b' then now() else seen_b end
   where id = p_id;
  if v_hp_opp <= 0 then perform sbc.cg_finish(p_id, v_emp, 'ko'); end if;
  return sbc.ok(sbc.cg_state_json(p_id, v_emp));
end $$;

-- ── ท้า: เลือกขนาดสนามได้ (คนท้าเป็นคนเลือก · อีกฝ่ายเห็นก่อนกดรับ) ──
drop function if exists api.cg_invite(text, text);
create or replace function api.cg_invite(p_token text, p_to text, p_size int default 0)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint; v_sz smallint := least(2, greatest(0, coalesce(p_size, 0)))::smallint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.cg_on() then return sbc.err('E_CG_OFF'); end if;
  if p_to = v_emp or not exists (select 1 from sbc.employees where emp_id = p_to and status = 'active') then return sbc.err('E_INVALID'); end if;
  if not sbc.cg_online(p_to) then return sbc.err('E_CG_OFFLINE'); end if;
  if exists (select 1 from sbc.cg_games where status = 'live' and (p_to in (a, b) or v_emp in (a, b)))
     or exists (select 1 from sbc.cg_invites where status = 'pending' and expires_at > now() and (to_emp in (p_to, v_emp) or from_emp in (p_to, v_emp))) then
    return sbc.err('E_CG_BUSY');
  end if;
  insert into sbc.cg_invites(from_emp, to_emp, size) values (v_emp, p_to, v_sz) returning id into v_id;
  perform sbc.log_event(v_emp, 'CG_INVITE', 'emp', p_to, null, jsonb_build_object('size', v_sz), v_emp, 'app');
  return sbc.ok(jsonb_build_object('id', v_id, 'size', v_sz));
end $$;

-- ── รับคำท้า: สร้างเกมตามขนาดสนามที่คนท้าเลือก + แจกลูกไฟให้ถ้าสนามกลาง/ใหญ่ ──
create or replace function api.cg_invite_answer(p_token text, p_id bigint, p_accept boolean)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; i sbc.cg_invites%rowtype; v_game bigint; v_first boolean := random() < 0.5; v_items text[];
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.cg_on() then return sbc.err('E_CG_OFF'); end if;
  select * into i from sbc.cg_invites where id = p_id for update;
  if not found then return sbc.err('E_CG_GONE'); end if;
  if i.status = 'accepted' and i.room like 'dept:%' and v_emp not in (i.from_emp, coalesce(i.to_emp, '')) then return sbc.err('E_CG_TAKEN'); end if;
  if i.to_emp is null then
    if i.room is null or v_emp = i.from_emp or not sbc.chat_can(v_emp, i.room) then return sbc.err('E_CG_GONE'); end if;
    if i.status = 'accepted' then return sbc.err('E_CG_TAKEN'); end if;
    if not coalesce(p_accept, false) then return sbc.err('E_INVALID'); end if;
  elsif i.to_emp <> v_emp then return sbc.err('E_CG_GONE');
  end if;
  if i.status <> 'pending' or i.expires_at < now() then return sbc.err('E_CG_GONE'); end if;
  if not coalesce(p_accept, false) then
    update sbc.cg_invites set status = 'declined', answered_at = now() where id = p_id;
    return sbc.ok(jsonb_build_object('accepted', false));
  end if;
  if exists (select 1 from sbc.cg_games where status = 'live' and (i.from_emp in (a, b) or v_emp in (a, b))) then return sbc.err('E_CG_BUSY'); end if;
  v_items := case when i.size > 0 then array['double', 'logo', 'bottle', 'heal', 'fire']
                  else array['double', 'logo', 'bottle', 'heal'] end;
  -- คนท้าอยู่ซ้าย · สุ่มว่าใครปาก่อน · ลมสุ่มตามขนาดสนาม
  insert into sbc.cg_games(a, b, turn, wind, size, items_a, items_b)
  values (i.from_emp, v_emp, case when v_first then 'a' else 'b' end, sbc.cg_wind_for(i.size), i.size, v_items, v_items)
  returning id into v_game;
  update sbc.cg_invites set status = 'accepted', answered_at = now(), game_id = v_game, to_emp = v_emp where id = p_id;
  update sbc.cg_invites set status = 'cancelled', answered_at = now()
   where status = 'pending' and id <> p_id and (from_emp in (i.from_emp, v_emp) or to_emp in (i.from_emp, v_emp));
  return sbc.ok(jsonb_build_object('accepted', true, 'game', v_game, 'size', i.size));
end $$;


-- ── ล็อบบี้: บอกขนาดสนามของคำท้าด้วย (#0125) ──
create or replace function api.cg_lobby(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_game bigint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.cg_on() then return sbc.ok(jsonb_build_object('enabled', false)); end if;
  insert into sbc.cg_lobby(emp_id, seen_at) values (v_emp, now()) on conflict (emp_id) do update set seen_at = now();
  update sbc.cg_invites set status = 'expired', answered_at = now() where status = 'pending' and expires_at < now();
  select id into v_game from sbc.cg_games where status = 'live' and v_emp in (a, b) order by id desc limit 1;
  if v_game is not null then perform sbc.cg_tick(v_game); select id into v_game from sbc.cg_games where id = v_game and status = 'live'; end if;
  return sbc.ok(jsonb_build_object('enabled', true, 'game', v_game,
    'me', sbc.cg_card(v_emp) || coalesce((select to_jsonb(s) - 'emp_id' - 'updated_at' - 'outfit' from sbc.cg_stats s where s.emp_id = v_emp), '{}'::jsonb),
    'players', coalesce((select jsonb_agg(sbc.cg_card(e.emp_id) || jsonb_build_object(
                  'lobby', exists (select 1 from sbc.cg_lobby l where l.emp_id = e.emp_id and l.seen_at > now() - interval '30 seconds'),
                  'busy', exists (select 1 from sbc.cg_games g where g.status = 'live' and e.emp_id in (g.a, g.b)),
                  'invited', exists (select 1 from sbc.cg_invites i where i.status = 'pending' and i.expires_at > now()
                                      and e.emp_id in (i.from_emp, i.to_emp) and v_emp not in (i.from_emp, i.to_emp)),
                  'wins', coalesce((select s.wins from sbc.cg_stats s where s.emp_id = e.emp_id), 0))
                order by (e.dept_id = (select dept_id from sbc.employees where emp_id = v_emp)) desc nulls last, sbc.display_name(e))
               from sbc.employees e
              where e.status = 'active' and e.emp_id <> v_emp and sbc.cg_online(e.emp_id)), '[]'::jsonb),
    'incoming', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'from', sbc.cg_card(i.from_emp),
                  'size', i.size, 'left', greatest(0, extract(epoch from i.expires_at - now())::int)) order by i.id desc)
               from sbc.cg_invites i where i.to_emp = v_emp and i.status = 'pending' and i.expires_at > now()), '[]'::jsonb),
    'outgoing', (select jsonb_build_object('id', i.id, 'to', sbc.cg_card(i.to_emp), 'room', i.room, 'size', i.size, 'left', greatest(0, extract(epoch from i.expires_at - now())::int))
               from sbc.cg_invites i where i.from_emp = v_emp and i.status = 'pending' and i.expires_at > now() order by i.id desc limit 1),
    'accepted', (select i.game_id from sbc.cg_invites i where i.from_emp = v_emp and i.status = 'accepted' and i.answered_at > now() - interval '20 seconds'
                  and exists (select 1 from sbc.cg_games g where g.id = i.game_id and g.status = 'live') order by i.id desc limit 1),
    'declined', (select sbc.cg_card(i.to_emp) from sbc.cg_invites i where i.from_emp = v_emp and i.status = 'declined' and i.answered_at > now() - interval '10 seconds' order by i.id desc limit 1)));
end $$;


insert into sbc.migrations(name) values ('045_carrot_fields') on conflict do nothing;
notify pgrst, 'reload schema';
