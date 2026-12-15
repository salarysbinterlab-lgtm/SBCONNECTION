-- ════════ #0138 · เกมแครอท: ปาแบบ Angry Birds (เลือกองศาได้) ════════
-- ผู้ใช้สั่ง: "เป็นการลาก ที่ตัวกระต่ายเลย เลือก องศา ความแรงได้แบบ angy bird และจำระยะองศาค่ายิงเก่า"
--
-- ของเดิมล็อกองศาไว้ที่ 52 องศาตายตัว ส่งไปฐานแค่ความแรงอย่างเดียว
-- รอบนี้เพิ่มองศาตลอดสาย: หน้าเว็บ → api.cg_throw → sbc.cg_sim และเก็บไว้ใน last_a/last_b
-- เพื่อให้หน้าเว็บวาด "นัดที่แล้ว" ให้เล็งซ้ำได้
--
-- ช่วงองศาที่เปิดให้ (20-75) มาจากการวัดจริงทั้ง 3 ขนาดสนาม:
--   ต่ำกว่า 25 องศา = ชนกำแพงทุกระดับแรง · เกิน 65 องศา = ตกก่อนถึงอีกฝั่ง
--   เปิดกว้างกว่าช่วงที่ใช้ได้เล็กน้อย เพราะการลากพลาดแล้วเห็นผลคือส่วนหนึ่งของเกม
--   มุมแบน 30-40 องศา ช่วงแรงที่โดนกว้าง 25.6% · มุมชัน 65 องศา เหลือ 8.4% → เลือกมุมมีผลจริง
--
-- ความเร็วคงสูตรเดิม (320 + 680*pw) ไม่แตะ เพื่อให้สถิติและค่าแรงเก่ายังเทียบกันได้

-- ── ฟิสิกส์: เพิ่ม p_ang ──
--    ตัวเก่า 6 พารามิเตอร์ต้อง drop ก่อน ไม่งั้นจะมีสองตัวซ้อนกัน
drop function if exists sbc.cg_sim(char, numeric, int, boolean, int, boolean);
create or replace function sbc.cg_sim(p_side char, p_power numeric, p_wind int, p_big boolean default false,
                                      p_size int default 0, p_fire boolean default false, p_ang numeric default 52)
returns jsonb language plpgsql immutable set search_path = pg_catalog as $$
declare x numeric; y numeric := 120; v numeric; vx numeric; vy numeric; dt numeric := 1.0 / 120; t numeric := 0;
        tx numeric; d int; ang numeric := radians(least(75, greatest(20, coalesce(p_ang, 52)))); pw numeric := least(1, greatest(0, coalesce(p_power, 0)));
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

-- ── ปา: รับองศาจากหน้าเว็บ แล้วเก็บไว้ให้เล็งซ้ำได้ ──
--    ⚠ ต้อง drop ตัวเก่าก่อน ไม่งั้น PostgREST เจอสองลายเซ็นแล้วตอบ HTTP 400
--      (บทเรียนเดิมจาก mg_sim #0133 · mg_board #0134 · mg_create #0136)
drop function if exists api.cg_throw(text, bigint, numeric, text);
create or replace function api.cg_throw(p_token text, p_id bigint, p_power numeric, p_item text default null, p_ang numeric default 52)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.cg_games%rowtype; v_side char; v_items text[]; v_heal int := 0; v_hp_opp int; v_hp_me int;
        v_extra boolean := false; v_next char; v_pows numeric[]; v_pw numeric; v_sim jsonb; v_d int; v_dmg int := 0; v_hits int := 0;
        v_shots jsonb := '[]'::jsonb; v_big boolean; v_fire boolean; v_last jsonb; v_lx numeric; v_lh text; v_fx numeric; v_ang numeric;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  perform sbc.cg_tick(p_id);
  select * into g from sbc.cg_games where id = p_id and v_emp in (a, b) and status = 'live' for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  v_side := case when g.a = v_emp then 'a' else 'b' end;
  if g.turn <> v_side then return sbc.err('E_CG_TURN'); end if;
  if p_power is null or p_power < 0 or p_power > 1 then return sbc.err('E_INVALID'); end if;
  -- #0138: องศาปา — จำกัดช่วงที่วัดแล้วว่าเล่นได้จริง (ต่ำกว่า 20 ชนกำแพงเสมอ · เกิน 75 ตกก่อนถึง)
  v_ang := round(least(75, greatest(20, coalesce(p_ang, 52))), 2);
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
    v_sim := sbc.cg_sim(v_side, v_pw, g.wind, coalesce(v_big, false), g.size, coalesce(v_fire, false), v_ang);
    v_d := 0;
    if v_sim->>'hit' in ('head', 'body') then
      v_d := case when p_item in ('bottle', 'stink') then 25 when p_item = 'fire' then 30
                  when v_sim->>'hit' = 'head' then 22 else 14 end;
      if p_item in ('logo', 'power') then v_d := round(v_d * 1.6); end if;
      v_hits := v_hits + 1;
    end if;
    v_dmg := v_dmg + v_d;
    v_shots := v_shots || jsonb_build_array(jsonb_build_object('power', round(v_pw, 4), 'ang', v_ang, 'sim', v_sim, 'dmg', v_d));
  end loop;
  -- จำแรงปาตาก่อนของคนนี้ (ลูกแรก) + ผล: head/body/wall/long (เลยไป)/short (ขาดไป)
  v_lx := (v_shots->0->'sim'->>'x')::numeric; v_lh := v_shots->0->'sim'->>'hit';
  v_fx := case when v_side = 'a' then (case g.size when 1 then 1270 when 2 then 1650 else 890 end)
               else (case g.size when 1 then 130 when 2 then 150 else 110 end) end;
  v_last := jsonb_build_object('power', round(p_power, 4), 'ang', v_ang, 'item', p_item, 'res',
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
     last_shot = jsonb_build_object('by', v_side, 'power', round(p_power, 4), 'ang', v_ang, 'wind', g.wind, 'item', p_item, 'sim', v_shots->0->'sim',
                                    'dmg', v_dmg, 'heal', v_heal, 'seq', g.seq + 1, 'shots', v_shots),
     seen_a = case when v_side = 'a' then now() else seen_a end, seen_b = case when v_side = 'b' then now() else seen_b end
   where id = p_id;
  if v_hp_opp <= 0 then perform sbc.cg_finish(p_id, v_emp, 'ko'); end if;
  return sbc.ok(sbc.cg_state_json(p_id, v_emp));
end $$;


grant execute on function api.cg_throw(text, bigint, numeric, text, numeric) to anon, authenticated;
