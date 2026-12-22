-- =====================================================================
-- 107_game_hub_phase2_config.sql — ⚙️ Game Hub Phase 2: Host ปรับกติกาสดในห้องรอครบทั้ง 4 เกม
--   1. api.gc_room_meta(p_token, p_game, p_id): ดึงค่าห้องปัจจุบัน (รวม room_title & room_pin เฉพาะ Host)
--   2. api.gc_room_config(p_token, p_game, p_id, p_cfg): Host ปรับจำนวนคน / บอท / กติกา / ชื่อห้อง / ล็อกรหัส PIN
--      ได้สดๆ จากในห้องรอครบทั้ง 4 เกม (uno · golf · labmystery · carrot)
-- =====================================================================

create or replace function api.gc_room_meta(p_token text, p_game text, p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp  text;
  v_game text := lower(btrim(coalesce(p_game, '')));
  u sbc.uno_games%rowtype;
  m sbc.mg_games%rowtype;
  l sbc.lm_games%rowtype;
  c sbc.cg_open_rooms%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  if v_game = 'uno' then
    select * into u from sbc.uno_games where id = p_id;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
    return sbc.ok(jsonb_build_object(
      'game', 'uno', 'id', u.id, 'code', u.code, 'is_host', u.host = v_emp,
      'title', coalesce(u.room_title, ''), 'pin', case when u.host = v_emp then coalesce(u.room_pin, '') else '' end,
      'locked', coalesce(u.room_pin, '') <> '',
      'maxp', u.max_players, 'bots', u.fill_bots, 'stack', u.rule_stack, 'r70', u.rule_70, 'sbw', u.rule_sb_wild, 'sec', u.turn_sec
    ));
  elsif v_game = 'golf' then
    select * into m from sbc.mg_games where id = p_id and mode = 'room';
    if not found then return sbc.err('E_NOT_FOUND'); end if;
    return sbc.ok(jsonb_build_object(
      'game', 'golf', 'id', m.id, 'code', m.code, 'is_host', m.host = v_emp,
      'title', coalesce(m.room_title, ''), 'pin', case when m.host = v_emp then coalesce(m.room_pin, '') else '' end,
      'locked', coalesce(m.room_pin, '') <> '',
      'maxp', m.maxp, 'sec', coalesce(m.turn_sec, 25)
    ));
  elsif v_game = 'labmystery' then
    select * into l from sbc.lm_games where id = p_id;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
    return sbc.ok(jsonb_build_object(
      'game', 'labmystery', 'id', l.id, 'code', l.code, 'is_host', l.host = v_emp,
      'title', coalesce(l.room_title, ''), 'pin', case when l.host = v_emp then coalesce(l.room_pin, '') else '' end,
      'locked', coalesce(l.room_pin, '') <> '',
      'maxp', l.max_players, 'imp', l.impostors, 'bots', l.fill_bots
    ));
  elsif v_game = 'carrot' then
    select * into c from sbc.cg_open_rooms where id = p_id;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
    return sbc.ok(jsonb_build_object(
      'game', 'carrot', 'id', c.id, 'code', c.code, 'is_host', c.host = v_emp,
      'title', coalesce(c.room_title, ''), 'pin', case when c.host = v_emp then coalesce(c.room_pin, '') else '' end,
      'locked', coalesce(c.room_pin, '') <> '',
      'size', c.size
    ));
  end if;
  return sbc.err('E_INVALID');
end $$;

create or replace function api.gc_room_config(p_token text, p_game text, p_id bigint, p_cfg jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp   text;
  v_game  text := lower(btrim(coalesce(p_game, '')));
  v_title text := nullif(left(btrim(coalesce(p_cfg->>'title', '')), 60), '');
  v_pin   text := nullif(left(regexp_replace(coalesce(p_cfg->>'pin', ''), '\s+', '', 'g'), 12), '');
  v_cur   int;
  v_max   int;
  v_imp   int;
  v_sec   int;
  v_sz    int;
  u sbc.uno_games%rowtype;
  m sbc.mg_games%rowtype;
  l sbc.lm_games%rowtype;
  c sbc.cg_open_rooms%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  if v_game = 'uno' then
    select * into u from sbc.uno_games where id = p_id and status = 'wait' for update;
    if not found then return sbc.err('E_ROOM_CLOSED'); end if;
    if u.host <> v_emp then return sbc.err('E_FORBIDDEN'); end if;
    select count(*)::int into v_cur from sbc.uno_players where game_id = u.id and not is_bot;
    v_max := least(6, greatest(greatest(2, v_cur), coalesce((p_cfg->>'maxp')::int, u.max_players)));
    v_sec := least(45, greatest(10, coalesce((p_cfg->>'sec')::int, u.turn_sec)));
    update sbc.uno_games
       set max_players  = v_max,
           fill_bots    = coalesce((p_cfg->>'bots')::boolean, u.fill_bots),
           rule_stack   = coalesce((p_cfg->>'stack')::boolean, u.rule_stack),
           rule_70      = coalesce((p_cfg->>'r70')::boolean, u.rule_70),
           rule_sb_wild = coalesce((p_cfg->>'sbw')::boolean, u.rule_sb_wild),
           turn_sec     = v_sec,
           room_title   = case when p_cfg ? 'title' then v_title else u.room_title end,
           room_pin     = case when p_cfg ? 'pin' then v_pin else u.room_pin end
     where id = u.id;
    return sbc.ok(jsonb_build_object('updated', true, 'maxp', v_max, 'sec', v_sec, 'locked', v_pin is not null));

  elsif v_game = 'golf' then
    select * into m from sbc.mg_games where id = p_id and mode = 'room' and status = 'wait' for update;
    if not found then return sbc.err('E_ROOM_CLOSED'); end if;
    if m.host <> v_emp then return sbc.err('E_FORBIDDEN'); end if;
    select count(*)::int into v_cur from sbc.mg_players where game = m.id and left_at is null;
    v_max := least(4, greatest(greatest(2, v_cur), coalesce((p_cfg->>'maxp')::int, m.maxp)));
    v_sec := least(60, greatest(10, coalesce((p_cfg->>'sec')::int, coalesce(m.turn_sec, 25))));
    update sbc.mg_games
       set maxp       = v_max::smallint,
           turn_sec   = v_sec::smallint,
           room_title = case when p_cfg ? 'title' then v_title else m.room_title end,
           room_pin   = case when p_cfg ? 'pin' then v_pin else m.room_pin end,
           seq        = seq + 1
     where id = m.id;
    return sbc.ok(jsonb_build_object('updated', true, 'maxp', v_max, 'sec', v_sec, 'locked', v_pin is not null));

  elsif v_game = 'labmystery' then
    select * into l from sbc.lm_games where id = p_id and status = 'wait' for update;
    if not found then return sbc.err('E_ROOM_CLOSED'); end if;
    if l.host <> v_emp then return sbc.err('E_FORBIDDEN'); end if;
    select count(*)::int into v_cur from sbc.lm_players where game_id = l.id and not is_bot;
    v_max := least(10, greatest(greatest(4, v_cur), coalesce((p_cfg->>'maxp')::int, l.max_players)));
    v_imp := case when v_max >= 6 and coalesce((p_cfg->>'imp')::int, l.impostors) >= 2 then 2 else 1 end;
    update sbc.lm_games
       set max_players = v_max,
           impostors   = v_imp,
           fill_bots   = coalesce((p_cfg->>'bots')::boolean, l.fill_bots),
           room_title  = case when p_cfg ? 'title' then v_title else l.room_title end,
           room_pin    = case when p_cfg ? 'pin' then v_pin else l.room_pin end
     where id = l.id;
    return sbc.ok(jsonb_build_object('updated', true, 'maxp', v_max, 'imp', v_imp, 'locked', v_pin is not null));

  elsif v_game = 'carrot' then
    select * into c from sbc.cg_open_rooms where id = p_id and status = 'wait' for update;
    if not found then return sbc.err('E_ROOM_CLOSED'); end if;
    if c.host <> v_emp then return sbc.err('E_FORBIDDEN'); end if;
    v_sz := coalesce((p_cfg->>'size')::int, c.size);
    if v_sz not in (0, 1, 2) then v_sz := 0; end if;
    update sbc.cg_open_rooms
       set size       = v_sz,
           room_title = case when p_cfg ? 'title' then v_title else c.room_title end,
           room_pin   = case when p_cfg ? 'pin' then v_pin else c.room_pin end
     where id = c.id;
    return sbc.ok(jsonb_build_object('updated', true, 'size', v_sz, 'locked', v_pin is not null));
  end if;

  return sbc.err('E_INVALID');
end $$;

grant execute on function api.gc_room_meta(text, text, bigint) to anon, authenticated, service_role;
grant execute on function api.gc_room_config(text, text, bigint, jsonb) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('107_game_hub_phase2_config') on conflict do nothing;
notify pgrst, 'reload schema';
