-- =====================================================================
-- 072_chat_games_v2.sql — Game Phase 1 (ข้อ 1):
--   อัปเกรด api.cg_chat_invite ให้รับขนาดสนาม (p_size: 0=ปกติ, 1=กลาง, 2=ใหญ่)
--   + กวาดห้องค้างก่อนสร้างคำท้า เพื่อสร้างห้องเลือกด่านจากแชทได้ลื่นเหมือนมินิกอล์ฟ
-- =====================================================================

drop function if exists api.cg_chat_invite(text, text);

create or replace function api.cg_chat_invite(p_token text, p_room text, p_size int default 0)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_to text; v_id bigint; v_msg bigint; v_name text;
        v_sz int := case when p_size in (0, 1, 2) then p_size else 0 end;
        v_sz_lbl text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.cg_on() then return sbc.err('E_CG_OFF'); end if;
  if not sbc.chat_can(v_emp, p_room) then return sbc.err('E_CHAT_ROOM'); end if;
  if p_room like 'dm:%' then
    v_to := case when split_part(p_room, ':', 2) = v_emp then split_part(p_room, ':', 3) else split_part(p_room, ':', 2) end;
  end if;

  -- กวาดเกม/คำท้าค้างก่อนเช็กสถานะว่าง
  perform sbc.cg_sweep_emp(v_emp);
  if v_to is not null then perform sbc.cg_sweep_emp(v_to); end if;

  if exists (select 1 from sbc.cg_games where status = 'live' and v_emp in (a, b))
     or exists (select 1 from sbc.cg_invites where status = 'pending' and expires_at > now() and (from_emp = v_emp or to_emp = v_emp)) then
    return sbc.err('E_CG_BUSY');
  end if;
  if v_to is not null and (exists (select 1 from sbc.cg_games where status = 'live' and v_to in (a, b))
     or exists (select 1 from sbc.cg_invites where status = 'pending' and expires_at > now() and (from_emp = v_to or to_emp = v_to))) then
    return sbc.err('E_CG_BUSY');
  end if;

  insert into sbc.cg_invites(from_emp, to_emp, room, size, expires_at)
  values (v_emp, v_to, p_room, v_sz, now() + interval '5 minutes')
  returning id into v_id;

  v_name := (select coalesce(e.nick_th, e.first_th, sbc.display_name(e)) from sbc.employees e where e.emp_id = v_emp);
  v_sz_lbl := case v_sz when 1 then 'สนามกลาง 🔥' when 2 then 'สนามใหญ่ 🔥' else 'สนามปกติ' end;
  v_msg := sbc.pet_line(
    p_room, v_emp,
    '🥕 ' || v_name || case when v_to is null then ' สร้างห้องกระต่ายปาแครอท (' || v_sz_lbl || ')!' else ' ชวนเล่นกระต่ายปาแครอท (' || v_sz_lbl || ')!' end,
    jsonb_build_object('ev', 'cg_invite', 'invite', v_id, 'name', v_name, 'open', v_to is null, 'size', v_sz)
  );
  update sbc.cg_invites set msg_id = v_msg where id = v_id;

  if v_to is not null then
    insert into sbc.notifications(emp_id, title, title_en, body, kind, ref_type, ref_id)
    values (v_to, '🥕 ' || v_name || ' ชวนเล่นกระต่ายปาแครอท (' || v_sz_lbl || ')!',
            '🥕 ' || v_name || ' invites you to Bunny Carrot Toss!',
            'เปิดแชทแล้วกด "รับคำท้า" ภายใน 5 นาที', 'system', 'chat_fire', p_room);
  end if;

  perform sbc.log_event(v_emp, 'CG_INVITE', 'chat_room', p_room, null,
    jsonb_build_object('invite', v_id, 'open', v_to is null, 'size', v_sz), v_emp, 'app');
  return sbc.ok(jsonb_build_object('id', v_id, 'msg', v_msg, 'size', v_sz));
end $$;

insert into sbc.migrations(name) values ('072_chat_games_v2') on conflict do nothing;
notify pgrst, 'reload schema';
