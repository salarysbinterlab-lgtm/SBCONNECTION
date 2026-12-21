-- =====================================================================
-- 091_uno_chat_invite.sql — 🃏 SB UNO: แชทในเกม + Debuff/Taunt สด + ชวนเพื่อนออนไลน์เข้าโต๊ะ (#0220)
--   · ขยาย sbc.game_chat ให้รองรับ gkind = 'uno' (พิมพ์แชท/สติ๊กเกอร์/คำแซว debuff สดในโต๊ะ UNO)
--   · เพิ่ม api.uno_invite_user: ชวนเพื่อนที่ออนไลน์จากห้องรอ UNO (ส่งแจ้งเตือน + การ์ดในแชทส่วนตัว)
-- =====================================================================

insert into sbc.event_types (code, category, label_th, label_en, to_sheet) values
  ('UNO_INVITE', 'games', 'ชวนเล่น SB UNO', 'SB UNO invite', false)
on conflict (code) do nothing;

-- 1) ขยาย constraint ของ sbc.game_chat ให้รองรับ 'uno'
do $$
declare v_con text;
begin
  select conname into v_con
    from pg_constraint
   where conrelid = 'sbc.game_chat'::regclass
     and contype = 'c'
     and pg_get_constraintdef(oid) ilike '%gkind%';
  if v_con is not null then
    execute format('alter table sbc.game_chat drop constraint %I', v_con);
  end if;
  alter table sbc.game_chat add constraint game_chat_gkind_chk check (gkind in ('mg', 'cg', 'uno'));
end $$;

-- 2) ขยาย sbc.gc_in_game ให้ตรวจสมาชิกในห้อง SB UNO ด้วย
create or replace function sbc.gc_in_game(p_kind text, p_gid bigint, p_emp text)
returns boolean language sql stable set search_path = pg_catalog, sbc as $$
  select case p_kind
    when 'mg'  then exists (select 1 from sbc.mg_players p where p.game = p_gid and p.emp = p_emp)
    when 'cg'  then exists (select 1 from sbc.cg_games g where g.id = p_gid and p_emp in (g.a, g.b))
    when 'uno' then exists (select 1 from sbc.uno_players p where p.game_id = p_gid and p.emp_id = p_emp)
    else false end
$$;

-- 3) อัปเดต api.gc_send ให้รองรับ 'uno'
create or replace function api.gc_send(p_token text, p_kind text, p_gid bigint, p_body text, p_type text default 'text')
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_body text; v_n int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if p_kind not in ('mg', 'cg', 'uno') then return sbc.err('E_INVALID'); end if;
  if coalesce(p_type, 'text') not in ('text', 'sticker', 'taunt') then return sbc.err('E_INVALID'); end if;
  if not sbc.gc_in_game(p_kind, p_gid, v_emp) then return sbc.err('E_NOT_FOUND'); end if;

  v_body := btrim(coalesce(p_body, ''));
  if v_body = '' then return sbc.err('E_INVALID'); end if;
  if length(v_body) > 120 then v_body := left(v_body, 120); end if;

  select count(*) into v_n from sbc.game_chat
   where gkind = p_kind and gid = p_gid and emp = v_emp and at > now() - interval '10 seconds';
  if v_n >= 6 then return sbc.err('E_RATE'); end if;

  delete from sbc.game_chat where at < now() - interval '2 hours';
  insert into sbc.game_chat (gkind, gid, emp, kind, body) values (p_kind, p_gid, v_emp, coalesce(p_type, 'text'), v_body);
  return sbc.ok(jsonb_build_object('sent', true));
end $$;

-- 4) ชวนเพื่อนที่ออนไลน์เข้าห้องรอ SB UNO (ส่งแจ้งเตือน + ข้อความแชทส่วนตัว)
create or replace function api.uno_invite_user(p_token text, p_game bigint, p_emp text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp  text;
  g      sbc.uno_games%rowtype;
  v_name text;
  v_room text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if p_emp = v_emp then return sbc.err('E_BAD_INPUT', 'ชวนตัวเองไม่ได้'); end if;
  if not exists (select 1 from sbc.employees where emp_id = p_emp and status = 'active') then
    return sbc.err('E_NOT_FOUND');
  end if;
  select * into g from sbc.uno_games where id = p_game;
  if not found or g.status <> 'wait' then
    return sbc.err('E_NOT_FOUND', 'ห้องนี้เริ่มเกมไปแล้วหรือถูกยุบแล้ว');
  end if;
  if not exists (select 1 from sbc.uno_players where game_id = p_game and emp_id = v_emp) then
    return sbc.err('E_DENIED');
  end if;

  v_name := (select coalesce(e.nick_th, e.first_th, sbc.display_name(e)) from sbc.employees e where e.emp_id = v_emp);
  v_room := 'dm:' || least(v_emp, p_emp) || ':' || greatest(v_emp, p_emp);

  perform sbc.pet_line(v_room, v_emp,
    '🃏 ' || v_name || ' ชวนเล่น SB UNO 4D! รหัสห้อง ' || g.code || ' (เข้าที่ #/uno/' || g.id || ')',
    jsonb_build_object('ev', 'uno_invite', 'game', g.id, 'code', g.code, 'name', v_name));

  insert into sbc.notifications(emp_id, title, title_en, body, kind, ref_type, ref_id)
  values (p_emp,
    '🃏 ' || v_name || ' ชวนเล่น SB UNO 4D!',
    '🃏 ' || v_name || ' invited you to SB UNO 4D!',
    'รหัสห้อง ' || g.code || ' · แตะเพื่อเข้าโต๊ะไพ่เลย!',
    'system', 'uno', g.id::text);

  perform sbc.log_event(v_emp, 'UNO_INVITE', 'uno_game', g.id::text, null,
    jsonb_build_object('to', p_emp, 'code', g.code));
  return sbc.ok(jsonb_build_object('invited', true, 'code', g.code));
end $$;

grant execute on function api.uno_invite_user(text, bigint, text) to anon, authenticated;
