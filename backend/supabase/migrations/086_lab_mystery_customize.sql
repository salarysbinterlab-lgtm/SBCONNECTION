-- 086_lab_mystery_customize.sql — 🎨 Lab Mystery Character Layers (Hat + Aura) & Unique Color Lock per Room
-- กฎ: ในห้องรอเดียวกัน ห้ามผู้เล่นหรือบอทใช้สีซ้ำกันเด็ดขาด (ตรวจทั้งฝั่ง lm_join, lm_color และ lm_begin)

alter table sbc.lm_players
  add column if not exists hat  text not null default 'none',
  add column if not exists aura text not null default 'ring';

-- อัปเดต api.lm_join: แจกสีแรกที่ยังไม่มีคนใช้ในห้องให้อัตโนมัติ (ไม่มีทางทับสีเจ้าของห้องหรือเพื่อน)
create or replace function api.lm_join(p_token text, p_code text, p_color text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp  text;
  g      sbc.lm_games%rowtype;
  v_slot int;
  v_nm   text;
  v_col  text;
  v_pal  text[] := array['#00c3b3','#0ea5e9','#8b5cf6','#f59e0b','#f43f5e','#22c55e','#f97316','#ec4899','#6366f1','#e2e8f0'];
  c      text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.lm_games where code = upper(btrim(coalesce(p_code, ''))) and status = 'wait' for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;

  if exists (select 1 from sbc.lm_players where game_id = g.id and emp_id = v_emp) then
    return sbc.ok(jsonb_build_object('id', g.id, 'code', g.code));
  end if;

  select coalesce(max(slot), 0) + 1 into v_slot from sbc.lm_players where game_id = g.id and not is_bot;
  if v_slot > g.max_players then return sbc.err('E_FULL'); end if;
  select sbc.display_name(e) into v_nm from sbc.employees e where e.emp_id = v_emp;

  -- ถ้าสีที่ขอว่างอยู่ใช้เลย ไม่งั้นหาสีแรกที่ยังว่างในห้อง
  v_col := nullif(btrim(coalesce(p_color, '')), '');
  if v_col is null or exists (select 1 from sbc.lm_players where game_id = g.id and lower(color) = lower(v_col)) then
    v_col := '#0ea5e9';
    foreach c in array v_pal loop
      if not exists (select 1 from sbc.lm_players where game_id = g.id and lower(color) = lower(c)) then
        v_col := c;
        exit;
      end if;
    end loop;
  end if;

  insert into sbc.lm_players (game_id, slot, emp_id, name, is_bot, color, hat, aura)
  values (g.id, v_slot, v_emp, coalesce(v_nm, v_emp), false, v_col, 'none', 'ring');

  return sbc.ok(jsonb_build_object('id', g.id, 'code', g.code, 'color', v_col));
end $$;

-- ปรับสี + หมวก (Layer 2) + ออร่า (Layer 3) ในห้องรอ · บล็อกสีซ้ำทันที!
create or replace function api.lm_customize(
  p_token text,
  p_game  bigint,
  p_color text default null,
  p_hat   text default null,
  p_aura  text default null
) returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp text;
  v_col text := nullif(btrim(coalesce(p_color, '')), '');
  v_hat text := nullif(btrim(coalesce(p_hat, '')), '');
  v_aur text := nullif(btrim(coalesce(p_aura, '')), '');
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  if not exists (select 1 from sbc.lm_players where game_id = p_game and emp_id = v_emp) then
    return sbc.err('E_FORBIDDEN', 'คุณไม่ได้อยู่ในห้องนี้');
  end if;

  -- ล็อกแถวห้องเพื่อกัน 2 คนกดเลือกสีเดียวกันในเสี้ยววินาทีเดียวกัน
  perform 1 from sbc.lm_games where id = p_game for update;

  if v_col is not null then
    if exists (select 1 from sbc.lm_players where game_id = p_game and emp_id is distinct from v_emp and lower(color) = lower(v_col)) then
      return sbc.err('E_COLOR_TAKEN', 'สีนี้มีเพื่อนในห้องเลือกไปแล้ว กรุณาเลือกสีอื่นครับ');
    end if;
    update sbc.lm_players set color = v_col where game_id = p_game and emp_id = v_emp;
  end if;

  if v_hat is not null and v_hat in ('none','crown','goggles','shades','sprout','halo','beanie','chef') then
    update sbc.lm_players set hat = v_hat where game_id = p_game and emp_id = v_emp;
  end if;

  if v_aur is not null and v_aur in ('ring','sparkle','fire','frost','neon') then
    update sbc.lm_players set aura = v_aur where game_id = p_game and emp_id = v_emp;
  end if;

  return sbc.ok(jsonb_build_object('ok', true));
end $$;

-- ให้ api.lm_color เดิมส่งต่อไปเช็กสีซ้ำด้วยเช่นกัน
create or replace function api.lm_color(p_token text, p_game bigint, p_color text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc, api as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return api.lm_customize(p_token, p_game, p_color, null, null);
end $$;

-- อัปเดต api.lm_begin: เติมบอทโดยเลือกเฉพาะสีที่ยังไม่มีผู้เล่นใช้ + สุ่มหมวกให้บอทน่ารักๆ + เกิดที่พิกัดโถงกลางใหม่ (2300, 1450)
create or replace function api.lm_begin(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc, api as $$
declare
  v_emp     text;
  g         sbc.lm_games%rowtype;
  v_cnt     int;
  i         int;
  v_col     text;
  c         text;
  bot_cols  text[] := array['#00c3b3','#0ea5e9','#8b5cf6','#f59e0b','#f43f5e','#22c55e','#f97316','#ec4899','#6366f1','#e2e8f0'];
  bot_hats  text[] := array['none','goggles','sprout','beanie','chef','crown','shades','halo'];
  bot_names text[] := array['น้องมิ้นต์ (Bot)','น้องบีม (Bot)','น้องฟ้า (Bot)','น้องเจ (Bot)','น้องพลอย (Bot)','น้องเกม (Bot)','น้องน้ำ (Bot)','น้องปอนด์ (Bot)','น้องออม (Bot)'];
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.lm_games where id = p_game and status = 'wait' for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if g.host <> v_emp then return sbc.err('E_FORBIDDEN'); end if;

  select count(*)::int into v_cnt from sbc.lm_players where game_id = g.id;
  if g.fill_bots and v_cnt < g.max_players then
    for i in (v_cnt + 1)..g.max_players loop
      -- หาสีที่ยังไม่ซ้ำกับใครในห้อง
      v_col := bot_cols[1 + ((i - 1) % array_length(bot_cols, 1))];
      foreach c in array bot_cols loop
        if not exists (select 1 from sbc.lm_players where game_id = g.id and lower(color) = lower(c)) then
          v_col := c;
          exit;
        end if;
      end loop;
      insert into sbc.lm_players (game_id, slot, emp_id, name, is_bot, color, hat, aura, x, y)
      values (
        g.id, i, null,
        bot_names[1 + ((i - 1) % array_length(bot_names, 1))],
        true, v_col,
        bot_hats[1 + ((i * 3) % array_length(bot_hats, 1))],
        'ring', 2300, 1450
      ) on conflict do nothing;
    end loop;
  end if;

  -- รีเซ็ตพิกัดเริ่มต้นทุกคนมาที่โถงกลาง Mega Lab (2300, 1450)
  update sbc.lm_players set role = 'crew', alive = true, x = 2300, y = 1450 where game_id = g.id;

  -- สุ่มสายลับตามจำนวน g.impostors
  update sbc.lm_players
     set role = 'imp'
   where game_id = g.id
     and slot in (
       select slot from sbc.lm_players where game_id = g.id order by random() limit greatest(1, least(2, g.impostors))
     );

  update sbc.lm_games set status = 'play', started_at = now() where id = g.id;
  return api.lm_state(p_token, g.id);
end $$;

-- อัปเดต api.lm_state ให้ส่ง hat และ aura กลับมาด้วยครบทุก Layer
create or replace function api.lm_state(p_token text, p_game bigint)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp text;
  g     sbc.lm_games%rowtype;
  v_me  sbc.lm_players%rowtype;
  v_pl  jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.lm_games where id = p_game;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  select * into v_me from sbc.lm_players where game_id = g.id and emp_id = v_emp;

  select coalesce(jsonb_agg(jsonb_build_object(
    'slot', p.slot,
    'emp_id', p.emp_id,
    'name', p.name,
    'avatar', sbc.file_url(e.avatar_file, 96),
    'bot', p.is_bot,
    'me', p.emp_id = v_emp,
    'color', p.color,
    'hat', p.hat,
    'aura', p.aura,
    'role', case when g.status = 'done' or p.emp_id = v_emp or (v_me.role = 'imp' and p.role = 'imp') then p.role else 'crew' end,
    'alive', p.alive,
    'x', p.x,
    'y', p.y
  ) order by p.slot), '[]'::jsonb)
    into v_pl
    from sbc.lm_players p
    left join sbc.employees e on e.emp_id = p.emp_id
   where p.game_id = g.id;

  return sbc.ok(jsonb_build_object(
    'game', jsonb_build_object(
      'id', g.id, 'code', g.code, 'host', g.host, 'status', g.status,
      'maxp', g.max_players, 'imp', g.impostors, 'bots', g.fill_bots,
      'winner', g.winner, 'meeting_seq', g.meeting_seq
    ),
    'players', v_pl
  ));
end $$;
