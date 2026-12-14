-- =============================================================================
-- 044_carrot_chat.sql — มินิเกมปาแครอท รอบ 4 (ผู้ใช้สั่ง 2026-12-14 · #0117)
-- -----------------------------------------------------------------------------
--   ชวนเล่นผ่านแชท (api.cg_chat_invite): การ์ดคำท้าในแชท = บรรทัดระบบ kind 'pet' ev 'cg_invite' (ไม่นับไฟ/ไม่นับยังไม่อ่าน)
--     แชทส่วนตัว: ชวนได้แม้เพื่อนออฟไลน์ · รอ 5 นาที · เพื่อนได้แจ้งเตือน (ref chat_fire → เปิดห้องแชท)
--     ห้องแผนก: การ์ดเปิด (to_emp ว่าง) — คนแรกในแผนกที่กดรับ = คู่แข่ง · รอ 5 นาที
--     สถานะการ์ดสด: api.cg_invite_status(ids) · รับแล้วทั้งคู่เข้าเกม (คนชวนเด้งผ่านแชท/ล็อบบี้/ping.cg_go)
--   ล็อบบี้ยังเหมือนเดิม: เฉพาะคนออนไลน์ · 90 วิ — คำท้าทุกแบบใช้ cg_invites.expires_at แทนการนับ 90 วิจาก created_at
--   ลมสมจริง (sbc.cg_wind): สงบ ~12% · เบา 1–3 ~33% · กลาง 4–6 ~35% · แรง 7–8 ~15% · กรรโชก 9–10 ~5% · ฟิสิกส์เท่าเดิม
--   จำแรงปาตาก่อนต่อคน (cg_games.last_a / last_b = {power, item, res: head|body|wall|long|short}) → ลูกศร "ครั้งที่แล้ว" บนหลอดแรง
--   เขียนทับในไฟล์นี้: sbc.cg_tick · api.cg_throw · sbc.cg_state_json · api.cg_lobby · api.cg_invite · sbc.cg_pending · api.ping
--                      api.cg_invite_answer · api.cg_invite_cancel
-- =============================================================================

alter table sbc.cg_invites alter column to_emp drop not null;
alter table sbc.cg_invites add column if not exists room text;
alter table sbc.cg_invites add column if not exists msg_id bigint;
alter table sbc.cg_invites add column if not exists expires_at timestamptz;
update sbc.cg_invites set expires_at = created_at + interval '90 seconds' where expires_at is null;
alter table sbc.cg_invites alter column expires_at set default (now() + interval '90 seconds');
alter table sbc.cg_invites alter column expires_at set not null;
create index if not exists cg_invites_room_ix on sbc.cg_invites (room) where room is not null;
alter table sbc.cg_games add column if not exists last_a jsonb;
alter table sbc.cg_games add column if not exists last_b jsonb;

insert into sbc.messages(code, th, en) values
  ('E_CG_TAKEN', 'มีคนรับคำท้านี้ไปแล้ว', 'Someone already took this challenge')
on conflict (code) do update set th = excluded.th, en = excluded.en;

-- ลมสมจริง: เบาบ่อย แรงนานๆ ที (ขนาด 0–10 · ทิศสุ่ม)
create or replace function sbc.cg_wind() returns int language plpgsql volatile set search_path = pg_catalog as $$
declare r float8 := random(); m int;
begin
  m := case when r < 0.12 then 0 when r < 0.45 then 1 + floor(random() * 3)::int when r < 0.80 then 4 + floor(random() * 3)::int
            when r < 0.95 then 7 + floor(random() * 2)::int else 9 + floor(random() * 2)::int end;
  return case when random() < 0.5 then -m else m end;
end $$;
alter table sbc.cg_games alter column wind set default sbc.cg_wind();

-- คนชวนเด้งเข้าเกม: คำท้าที่ฉันส่งถูกรับในไม่กี่นาทีที่ผ่านมา และเกมยังเล่นอยู่ (ใส่ใน ping)
create or replace function sbc.cg_go(p_emp text) returns bigint language sql stable set search_path = pg_catalog, sbc as $$
  select i.game_id from sbc.cg_invites i join sbc.cg_games g on g.id = i.game_id and g.status = 'live'
   where i.from_emp = p_emp and i.status = 'accepted' and i.answered_at > now() - interval '3 minutes' order by i.id desc limit 1
$$;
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
           wind = sbc.cg_wind(), seq = seq + 1,
           last_shot = jsonb_build_object('by', g.turn, 'timeout', true, 'seq', g.seq + 1)
     where id = p_id;
  end if;
end $$;

create or replace function api.cg_throw(p_token text, p_id bigint, p_power numeric, p_item text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.cg_games%rowtype; v_side char; v_items text[]; v_heal int := 0; v_hp_opp int; v_hp_me int;
        v_extra boolean := false; v_next char; v_pows numeric[]; v_pw numeric; v_sim jsonb; v_d int; v_dmg int := 0; v_hits int := 0;
        v_shots jsonb := '[]'::jsonb; v_big boolean; v_last jsonb; v_lx numeric; v_lh text;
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
  -- จำแรงปาตาก่อนของคนนี้ (ลูกแรก) + ผล: head/body/wall/long (เลยไป)/short (ขาดไป)
  v_lx := (v_shots->0->'sim'->>'x')::numeric; v_lh := v_shots->0->'sim'->>'hit';
  v_last := jsonb_build_object('power', round(p_power, 4), 'item', p_item, 'res',
    case when v_lh in ('head', 'body', 'wall') then v_lh
         when (v_side = 'a' and v_lx > 890) or (v_side = 'b' and v_lx < 110) then 'long' else 'short' end);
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
     wind = sbc.cg_wind(),
     last_shot = jsonb_build_object('by', v_side, 'power', round(p_power, 4), 'wind', g.wind, 'item', p_item, 'sim', v_shots->0->'sim',
                                    'dmg', v_dmg, 'heal', v_heal, 'seq', g.seq + 1, 'shots', v_shots),
     seen_a = case when v_side = 'a' then now() else seen_a end, seen_b = case when v_side = 'b' then now() else seen_b end
   where id = p_id;
  if v_hp_opp <= 0 then perform sbc.cg_finish(p_id, v_emp, 'ko'); end if;
  return sbc.ok(sbc.cg_state_json(p_id, v_emp));
end $$;

create or replace function sbc.cg_state_json(p_id bigint, p_me text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('id', g.id, 'status', g.status, 'seq', g.seq, 'me', case when g.a = p_me then 'a' else 'b' end, 'theme', g.theme,
           'a', sbc.cg_card(g.a) || jsonb_build_object('outfit', g.out_a), 'b', sbc.cg_card(g.b) || jsonb_build_object('outfit', g.out_b),
           'hp_a', g.hp_a, 'hp_b', g.hp_b, 'turn', g.turn,
           'turn_left', greatest(0, coalesce((sbc.setting('games.carrot_turn_sec'))::text::int, 15) - extract(epoch from now() - g.turn_at)::int),
           'wind', g.wind, 'items_a', to_jsonb(g.items_a), 'items_b', to_jsonb(g.items_b), 'extra', g.extra,
           'last_shot', g.last_shot, 'last_a', g.last_a, 'last_b', g.last_b, 'winner', g.winner, 'reason', g.reason, 'reward', g.reward)
    from (select g.*, (select jsonb_build_object('points', q.points) from sbc.cg_qwins q where q.game_id = g.id and q.points > 0) reward
            from sbc.cg_games g where g.id = p_id) g
$$;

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
                  'left', greatest(0, extract(epoch from i.expires_at - now())::int)) order by i.id desc)
               from sbc.cg_invites i where i.to_emp = v_emp and i.status = 'pending' and i.expires_at > now()), '[]'::jsonb),
    'outgoing', (select jsonb_build_object('id', i.id, 'to', sbc.cg_card(i.to_emp), 'room', i.room, 'left', greatest(0, extract(epoch from i.expires_at - now())::int))
               from sbc.cg_invites i where i.from_emp = v_emp and i.status = 'pending' and i.expires_at > now() order by i.id desc limit 1),
    'accepted', (select i.game_id from sbc.cg_invites i where i.from_emp = v_emp and i.status = 'accepted' and i.answered_at > now() - interval '20 seconds'
                  and exists (select 1 from sbc.cg_games g where g.id = i.game_id and g.status = 'live') order by i.id desc limit 1),
    'declined', (select sbc.cg_card(i.to_emp) from sbc.cg_invites i where i.from_emp = v_emp and i.status = 'declined' and i.answered_at > now() - interval '10 seconds' order by i.id desc limit 1)));
end $$;

create or replace function api.cg_invite(p_token text, p_to text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint;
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
  insert into sbc.cg_invites(from_emp, to_emp) values (v_emp, p_to) returning id into v_id;
  perform sbc.log_event(v_emp, 'CG_INVITE', 'emp', p_to, null, '{}'::jsonb, v_emp, 'app');
  return sbc.ok(jsonb_build_object('id', v_id));
end $$;

create or replace function sbc.cg_pending(p_emp text) returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select case when sbc.cg_on() then (select jsonb_build_object('id', i.id, 'from', sbc.cg_card(i.from_emp), 'room', i.room) from sbc.cg_invites i
     where i.to_emp = p_emp and i.status = 'pending' and i.expires_at > now() order by i.id desc limit 1) end
$$;

create or replace function api.ping(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_cd jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  v_cd := sbc.active_state('sys.cooldown');
  if v_cd is not null and not sbc.bypass_cooldown(v_emp) then
    update sbc.sessions set revoked_at = now() where token_hash = sbc.sha256(p_token) and revoked_at is null;
    return sbc.err('E_COOLDOWN');
  end if;
  insert into sbc.presence(emp_id, seen_at) values (v_emp, now())
  on conflict (emp_id) do update set seen_at = now() where sbc.presence.seen_at < now() - interval '30 seconds';
  perform sbc.notify_flush();
  perform sbc.notify_mute_apply(v_emp);
  return sbc.ok(sbc.badges(v_emp) || jsonb_build_object(
    'banner', sbc.active_state('sys.banner'), 'cooldown', v_cd, 'cg_invite', sbc.cg_pending(v_emp), 'cg_go', sbc.cg_go(v_emp)));
end $$;
-- ── ตอบคำท้า (เขียนทับ 039): การ์ดเปิด (to_emp ว่าง) = คนในห้องคนแรกที่กดรับ ─────────────────
create or replace function api.cg_invite_answer(p_token text, p_id bigint, p_accept boolean)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; i sbc.cg_invites%rowtype; v_game bigint; v_first boolean := random() < 0.5;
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
  -- คนท้าอยู่ซ้าย · สุ่มว่าใครปาก่อน · ลมสุ่มแบบสมจริง
  insert into sbc.cg_games(a, b, turn, wind) values (i.from_emp, v_emp, case when v_first then 'a' else 'b' end, sbc.cg_wind())
  returning id into v_game;
  update sbc.cg_invites set status = 'accepted', answered_at = now(), game_id = v_game, to_emp = v_emp where id = p_id;
  update sbc.cg_invites set status = 'cancelled', answered_at = now()
   where status = 'pending' and id <> p_id and (from_emp in (i.from_emp, v_emp) or to_emp in (i.from_emp, v_emp));
  return sbc.ok(jsonb_build_object('accepted', true, 'game', v_game));
end $$;

create or replace function api.cg_invite_cancel(p_token text, p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  update sbc.cg_invites set status = 'cancelled', answered_at = now() where id = p_id and from_emp = v_emp and status = 'pending';
  return sbc.ok();
end $$;

-- ── ชวนผ่านแชท ───────────────────────────────────────────────────────────────────
create or replace function api.cg_chat_invite(p_token text, p_room text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_to text; v_id bigint; v_msg bigint; v_name text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.cg_on() then return sbc.err('E_CG_OFF'); end if;
  if not sbc.chat_can(v_emp, p_room) then return sbc.err('E_CHAT_ROOM'); end if;
  if p_room like 'dm:%' then v_to := case when split_part(p_room, ':', 2) = v_emp then split_part(p_room, ':', 3) else split_part(p_room, ':', 2) end; end if;
  update sbc.cg_invites set status = 'expired', answered_at = now() where status = 'pending' and expires_at < now();
  if exists (select 1 from sbc.cg_games where status = 'live' and v_emp in (a, b))
     or exists (select 1 from sbc.cg_invites where status = 'pending' and expires_at > now() and (from_emp = v_emp or to_emp = v_emp)) then
    return sbc.err('E_CG_BUSY');
  end if;
  if v_to is not null and (exists (select 1 from sbc.cg_games where status = 'live' and v_to in (a, b))
     or exists (select 1 from sbc.cg_invites where status = 'pending' and expires_at > now() and (from_emp = v_to or to_emp = v_to))) then
    return sbc.err('E_CG_BUSY');
  end if;
  insert into sbc.cg_invites(from_emp, to_emp, room, expires_at) values (v_emp, v_to, p_room, now() + interval '5 minutes') returning id into v_id;
  v_name := (select coalesce(e.nick_th, e.first_th, sbc.display_name(e)) from sbc.employees e where e.emp_id = v_emp);
  v_msg := sbc.pet_line(p_room, v_emp, '🥕 ' || v_name || case when v_to is null then ' ท้าใครก็ได้ในแผนกเล่นกระต่ายปาแครอท!' else ' ท้าเล่นกระต่ายปาแครอท!' end,
                        jsonb_build_object('ev', 'cg_invite', 'invite', v_id, 'name', v_name, 'open', v_to is null));
  update sbc.cg_invites set msg_id = v_msg where id = v_id;
  if v_to is not null then
    insert into sbc.notifications(emp_id, title, title_en, body, kind, ref_type, ref_id)
    values (v_to, '🥕 ' || v_name || ' ท้าคุณเล่นกระต่ายปาแครอท!', '🥕 ' || v_name || ' challenges you to a carrot toss!',
            'เปิดแชทแล้วกด "รับคำท้า" ภายใน 5 นาที', 'system', 'chat_fire', p_room);
  end if;
  perform sbc.log_event(v_emp, 'CG_INVITE', 'chat_room', p_room, null, jsonb_build_object('invite', v_id, 'open', v_to is null), v_emp, 'app');
  return sbc.ok(jsonb_build_object('id', v_id, 'msg', v_msg));
end $$;

-- สถานะการ์ดคำท้าในแชท (หน้าเว็บถามเฉพาะการ์ดที่เห็น)
-- p_ids = JSON array ของเลขคำท้า (jsonb · ส่งจากหน้าเว็บตรงๆ)
drop function if exists api.cg_invite_status(text, bigint[]);
create or replace function api.cg_invite_status(p_token text, p_ids jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_ids bigint[];
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if jsonb_typeof(p_ids) is distinct from 'array' or jsonb_array_length(p_ids) > 100 then return sbc.err('E_INVALID'); end if;
  v_ids := (select coalesce(array_agg(x::bigint), '{}') from jsonb_array_elements_text(p_ids) x where x ~ '^\d{1,18}$');
  update sbc.cg_invites set status = 'expired', answered_at = now() where id = any (v_ids) and status = 'pending' and expires_at < now();
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'status', i.status, 'mine', i.from_emp = v_emp,
             'open', i.room like 'dept:%', 'from', sbc.cg_card(i.from_emp), 'to', case when i.to_emp is not null then sbc.cg_card(i.to_emp) end,
             'left', greatest(0, extract(epoch from i.expires_at - now())::int),
             'game', case when i.status = 'accepted' and v_emp in (i.from_emp, i.to_emp) and exists (select 1 from sbc.cg_games g where g.id = i.game_id and g.status = 'live') then i.game_id end,
             'can_accept', i.status = 'pending' and i.expires_at > now() and i.from_emp <> v_emp and (i.to_emp = v_emp or i.to_emp is null)))
      from sbc.cg_invites i where i.id = any (v_ids) and i.room is not null and sbc.chat_can(v_emp, i.room)), '[]'::jsonb)));
end $$;
