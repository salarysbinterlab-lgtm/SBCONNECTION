-- 087_lab_mystery_room_stability.sql — 🛡️ Lab Mystery Room Stability (1 คน 1 ห้อง · ยุบห้องทันทีเมื่อออก · โหมดเทส Impostor + บอท)
-- แก้ปัญหาห้องค้าง/สร้างซ้อน/ออกแล้วห้องไม่ยุบ + อัปเดต lm_sync รองรับ Mega Map 4600×3000

alter table sbc.lm_games
  add column if not exists test_role text not null default 'random'
  check (test_role in ('random', 'imp', 'crew'));

-- Helper ภายใน: ล้างห้องค้างเก่า + ยุบ/ออกจากห้องเก่าทั้งหมดของพนักงานก่อนสร้างหรือเข้าห้องใหม่ (1 คน = 1 ห้องเท่านั้น!)
create or replace function sbc.lm_leave_all(p_emp text)
returns void language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
begin
  -- 1. ล้างห้องร้างเก่าทั้งระบบที่เปิดทิ้งไว้นานเกินไป
  delete from sbc.lm_games where status = 'wait' and created_at < now() - interval '30 minutes';
  update sbc.lm_games set status = 'done', ended_at = now()
   where status = 'play' and coalesce(started_at, created_at) < now() - interval '2 hours';

  -- 2. ถ้าคนนี้เป็นเจ้าของห้องที่รออยู่ → ยุบห้องทิ้งทันที
  delete from sbc.lm_games where host = p_emp and status = 'wait';
  -- 3. ถ้าคนนี้เป็นเจ้าของห้องที่กำลังเล่นอยู่ → ปิดจบห้องทันที
  update sbc.lm_games set status = 'done', ended_at = now() where host = p_emp and status = 'play';
  -- 4. ลบตัวออกจากห้องอื่นที่เคยเข้าร่วมไว้ (เฉพาะห้องที่ยังไม่จบ)
  delete from sbc.lm_players p
   using sbc.lm_games g
   where p.game_id = g.id and p.emp_id = p_emp and g.status in ('wait', 'play');
  -- 5. ห้องไหนไม่เหลือผู้เล่นคนจริงเลย (เหลือแต่บอทหรือว่างเปล่า) → ยุบทิ้งทันที
  delete from sbc.lm_games g
   where g.status = 'wait'
     and not exists (select 1 from sbc.lm_players p where p.game_id = g.id and not p.is_bot);
  update sbc.lm_games g set status = 'done', ended_at = now()
   where g.status = 'play'
     and not exists (select 1 from sbc.lm_players p where p.game_id = g.id and not p.is_bot);
end $$;

-- 1) สร้างห้องใหม่ (บังคับยุบห้องเก่าของตัวเองก่อนเสมอ → 1 คนสร้างได้ห้องเดียว ไม่ซ้อนแน่นอน!)
create or replace function api.lm_create(
  p_token text,
  p_max   int default 6,
  p_imp   int default 1,
  p_bots  boolean default true,
  p_color text default '#00c3b3'
) returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_nm text; v_id bigint; v_code text; v_max int; v_imp int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  -- ยุบ/ออกจากห้องเดิมทั้งหมดของคนนี้ก่อนสร้างใหม่
  perform sbc.lm_leave_all(v_emp);

  v_max := least(10, greatest(4, coalesce(p_max, 6)));
  -- อนุญาต 2 สายลับได้ตั้งแต่ห้อง 6 คนขึ้นไป (จะได้เทสเห็นชื่อสายลับเพื่อนเป็นสีแดงได้เลย!)
  v_imp := case when v_max >= 6 and coalesce(p_imp, 1) >= 2 then 2 else 1 end;
  v_code := sbc.lm_gen_code();
  select sbc.display_name(e) into v_nm from sbc.employees e where e.emp_id = v_emp;

  insert into sbc.lm_games (code, host, max_players, impostors, fill_bots, test_role)
  values (v_code, v_emp, v_max, v_imp, coalesce(p_bots, true), 'random') returning id into v_id;

  insert into sbc.lm_players (game_id, slot, emp_id, name, is_bot, color, hat, aura, x, y)
  values (v_id, 1, v_emp, coalesce(v_nm, v_emp), false, coalesce(nullif(p_color, ''), '#00c3b3'), 'none', 'ring', 2300, 1450);

  return sbc.ok(jsonb_build_object('id', v_id, 'code', v_code));
end $$;

-- 2) เข้าห้องด้วยรหัส (ออกจากห้องเก่าก่อนอัตโนมัติ + แจกสีว่างไม่ซ้ำ)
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
  if not found then return sbc.err('E_NOT_FOUND', 'ไม่พบห้องนี้ หรือห้องถูกยุบไปแล้ว'); end if;

  if exists (select 1 from sbc.lm_players where game_id = g.id and emp_id = v_emp) then
    return sbc.ok(jsonb_build_object('id', g.id, 'code', g.code));
  end if;

  -- ยุบ/ออกจากห้องเดิมก่อนเข้าห้องใหม่ (1 คนอยู่ได้ห้องเดียว)
  perform sbc.lm_leave_all(v_emp);

  -- ตรวจอีกครั้งหลัง leave_all ว่าห้องปลายทางยังอยู่
  select * into g from sbc.lm_games where id = g.id and status = 'wait' for update;
  if not found then return sbc.err('E_NOT_FOUND', 'ห้องนี้ถูกยุบไปแล้ว'); end if;

  select coalesce(max(slot), 0) + 1 into v_slot from sbc.lm_players where game_id = g.id and not is_bot;
  if v_slot > g.max_players then return sbc.err('E_FULL', 'ห้องเต็มแล้ว'); end if;
  select sbc.display_name(e) into v_nm from sbc.employees e where e.emp_id = v_emp;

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

  insert into sbc.lm_players (game_id, slot, emp_id, name, is_bot, color, hat, aura, x, y)
  values (g.id, v_slot, v_emp, coalesce(v_nm, v_emp), false, v_col, 'none', 'ring', 2300, 1450);

  return sbc.ok(jsonb_build_object('id', g.id, 'code', g.code, 'color', v_col));
end $$;

-- 3) ตั้งโหมดเลือกบทบาทตอนเทสกับบอท ('random' | 'imp' | 'crew')
create or replace function api.lm_set_test_role(p_token text, p_game bigint, p_role text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_r text := lower(btrim(coalesce(p_role, 'random')));
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if v_r not in ('random', 'imp', 'crew') then return sbc.err('E_BAD_INPUT'); end if;
  update sbc.lm_games set test_role = v_r where id = p_game and host = v_emp and status = 'wait';
  if not found then return sbc.err('E_FORBIDDEN'); end if;
  return sbc.ok(jsonb_build_object('test_role', v_r));
end $$;

-- 4) กดเริ่มเกม (รองรับเลือกเป็น Impostor ตอนเทสกับบอท + ไม่ซ้ำสี + รีเซ็ตจุดเกิด 2300,1450)
create or replace function api.lm_begin(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc, api as $$
declare
  v_emp     text;
  g         sbc.lm_games%rowtype;
  v_cnt     int;
  i         int;
  v_col     text;
  c         text;
  v_need    int;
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
      v_col := bot_cols[1 + ((i - 1) % array_length(bot_cols, 1))];
      foreach c in array bot_cols loop
        if not exists (select 1 from sbc.lm_players where game_id = g.id and lower(color) = lower(c)) then
          v_col := c; exit;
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

  -- รีเซ็ตทุกคนเป็น crew ที่โถงกลาง Mega Lab
  update sbc.lm_players set role = 'crew', alive = true, x = 2300, y = 1450 where game_id = g.id;
  v_need := greatest(1, least(2, g.impostors));

  -- โหมดเทสกับบอท: ให้เจ้าของห้องเลือกเป็น Impostor หรือ Crewmate ได้เลย!
  if g.fill_bots and g.test_role = 'imp' then
    update sbc.lm_players set role = 'imp' where game_id = g.id and emp_id = v_emp;
    if v_need > 1 then
      update sbc.lm_players set role = 'imp'
       where game_id = g.id and slot in (
         select slot from sbc.lm_players where game_id = g.id and emp_id is distinct from v_emp order by random() limit (v_need - 1)
       );
    end if;
  elsif g.fill_bots and g.test_role = 'crew' then
    update sbc.lm_players set role = 'imp'
     where game_id = g.id and slot in (
       select slot from sbc.lm_players where game_id = g.id and emp_id is distinct from v_emp order by random() limit v_need
     );
  else
    update sbc.lm_players set role = 'imp'
     where game_id = g.id and slot in (
       select slot from sbc.lm_players where game_id = g.id order by random() limit v_need
     );
  end if;

  update sbc.lm_games set status = 'play', started_at = now() where id = g.id;
  return api.lm_state(p_token, g.id);
end $$;

-- 5) ออกจากห้อง → ยุบห้องทันทีถ้าเป็นเจ้าของห้อง หรือถ้าไม่เหลือคนจริงในห้อง (ไม่ค้าง!)
create or replace function api.lm_quit(p_token text, p_game bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.lm_games%rowtype; v_left int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into g from sbc.lm_games where id = p_game for update;
  if not found then return sbc.ok(jsonb_build_object('ok', true, 'dissolved', true)); end if;

  if g.host = v_emp then
    if g.status = 'wait' then
      delete from sbc.lm_games where id = g.id;
    else
      update sbc.lm_games set status = 'done', ended_at = now() where id = g.id;
    end if;
    return sbc.ok(jsonb_build_object('ok', true, 'dissolved', true));
  end if;

  -- ถ้าไม่ใช่เจ้าของห้อง → ลบตัวออก และถ้าไม่เหลือคนจริงเลยให้ยุบห้องด้วย
  delete from sbc.lm_players where game_id = g.id and emp_id = v_emp;
  select count(*)::int into v_left from sbc.lm_players where game_id = g.id and not is_bot;
  if v_left = 0 then
    if g.status = 'wait' then delete from sbc.lm_games where id = g.id;
    else update sbc.lm_games set status = 'done', ended_at = now() where id = g.id; end if;
    return sbc.ok(jsonb_build_object('ok', true, 'dissolved', true));
  end if;

  return sbc.ok(jsonb_build_object('ok', true, 'dissolved', false));
end $$;

-- 6) อัปเดต lm_sync ให้รองรับพิกัด Mega Map 4600×3000 (แก้บัคเดิมที่จำกัดไว้แค่ 2000×1300!)
create or replace function api.lm_sync(p_token text, p_game bigint, p_x int, p_y int)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  update sbc.lm_players
     set x = least(4600, greatest(0, coalesce(p_x, 2300))),
         y = least(3000, greatest(0, coalesce(p_y, 1450)))
   where game_id = p_game and emp_id = v_emp;
  return sbc.ok(jsonb_build_object('ok', true));
end $$;

-- 7) อัปเดต lm_state ให้ส่ง test_role กลับมาด้วย และใช้ sbc.file_url(e.avatar_file, 96) ที่ถูกต้อง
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
      'test_role', g.test_role, 'winner', g.winner, 'meeting_seq', g.meeting_seq
    ),
    'players', v_pl
  ));
end $$;
