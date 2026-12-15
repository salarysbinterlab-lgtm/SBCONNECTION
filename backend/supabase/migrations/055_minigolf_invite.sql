-- 055_minigolf_invite.sql — มินิกอล์ฟ SB: ชวนเพื่อนจากรายชื่อ + ชวนจากแชท (เฟส H4 + H7)
--
-- เกมแครอทมีระบบชวนจากแชทอยู่แล้ว (api.cg_chat_invite) แต่ของมันซับซ้อนกว่ามาก
-- เพราะเป็นคำท้าตัวต่อตัวที่ต้องมีสถานะ รอตอบ/รับ/ปฏิเสธ/หมดเวลา
-- กอล์ฟง่ายกว่าเพราะ "ห้อง" มีอยู่จริงและมีรหัสอยู่แล้ว การ์ดในแชทจึงเป็นแค่ทางลัดเข้าห้อง
-- ไม่ต้องมีสถานะอะไรเลย ใครกดก็เข้าห้องนั้น ถ้าเต็มก็บอกว่าเต็ม

insert into sbc.messages (code, th, en) values
  ('E_MG_NOTROOM', 'ต้องสร้างห้องก่อนถึงจะชวนเพื่อนได้', 'Create a room first'),
  ('E_MG_SELF',    'ชวนตัวเองไม่ได้',                   'You cannot invite yourself')
on conflict (code) do update set th = excluded.th, en = excluded.en;

insert into sbc.event_types (code, category, label_th, label_en, to_sheet) values
  ('MG_INVITE', 'games', 'ชวนเล่นมินิกอล์ฟ', 'Mini golf invite', false)
on conflict (code) do nothing;

-- ════════════════════════ ค้นรายชื่อคนเพื่อชวน ════════════════════════
create or replace function api.mg_people(p_token text, p_q text default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_q text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  v_q := nullif(btrim(coalesce(p_q, '')), '');
  return sbc.ok(jsonb_build_object('people', coalesce((
    select jsonb_agg(jsonb_build_object('emp', e.emp_id, 'name', sbc.display_name(e),
                                        'dept', (select d.name_th from sbc.departments d where d.id = e.dept_id)) order by sbc.display_name(e))
      from sbc.employees e
     where e.status = 'active' and e.emp_id <> v_emp
       and (v_q is null or sbc.display_name(e) ilike '%' || v_q || '%' or e.emp_id ilike '%' || v_q || '%')
     limit 30), '[]'::jsonb)));
end $$;

-- ════════════════════════ ชวนคนเดียวจากรายชื่อ ════════════════════════
-- ส่งทั้งแจ้งเตือน และการ์ดในแชทส่วนตัว เพื่อให้กดเข้าห้องได้จากทั้งสองที่
create or replace function api.mg_invite_user(p_token text, p_game bigint, p_emp text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype;
        v_name text; v_room text; v_msg bigint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if p_emp = v_emp then return sbc.err('E_MG_SELF'); end if;
  if not exists (select 1 from sbc.employees where emp_id = p_emp and status = 'active')
    then return sbc.err('E_NOT_FOUND'); end if;
  select * into g from sbc.mg_games where id = p_game;
  if not found or g.mode <> 'room' or g.status <> 'wait' then return sbc.err('E_MG_NOTROOM'); end if;
  if not exists (select 1 from sbc.mg_players where game = p_game and emp = v_emp and left_at is null)
    then return sbc.err('E_MG_NOTROOM'); end if;
  select * into c from sbc.mg_courses where id = g.course;

  v_name := (select coalesce(e.nick_th, e.first_th, sbc.display_name(e)) from sbc.employees e where e.emp_id = v_emp);
  -- ห้องแชทส่วนตัว: เรียงรหัสพนักงานให้คงที่ จะได้เป็นห้องเดียวกันเสมอไม่ว่าใครชวนใคร
  v_room := 'dm:' || least(v_emp, p_emp) || ':' || greatest(v_emp, p_emp);
  v_msg := sbc.pet_line(v_room, v_emp,
    '⛳ ' || v_name || ' ชวนเล่นมินิกอล์ฟ SB · ' || c.name_th,
    jsonb_build_object('ev', 'mg_invite', 'game', g.id, 'code', g.code,
                       'name', v_name, 'course', c.name_th));

  insert into sbc.notifications(emp_id, title, title_en, body, kind, ref_type, ref_id)
  values (p_emp, '⛳ ' || v_name || ' ชวนเล่นมินิกอล์ฟ!', '⛳ ' || v_name || ' invited you to mini golf!',
          'คอร์ส ' || c.name_th || ' · รหัสห้อง ' || g.code, 'system', 'chat_fire', v_room);

  perform sbc.log_event(v_emp, 'MG_INVITE', 'mg_game', g.id::text, null,
                        jsonb_build_object('to', p_emp, 'code', g.code));
  return sbc.ok(jsonb_build_object('msg', v_msg, 'room', v_room));
end $$;

-- ════════════════════════ ชวนทั้งห้องแชท ════════════════════════
create or replace function api.mg_chat_invite(p_token text, p_game bigint, p_room text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; v_name text; v_msg bigint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.chat_can(v_emp, p_room) then return sbc.err('E_CHAT_ROOM'); end if;
  select * into g from sbc.mg_games where id = p_game;
  if not found or g.mode <> 'room' or g.status <> 'wait' then return sbc.err('E_MG_NOTROOM'); end if;
  if not exists (select 1 from sbc.mg_players where game = p_game and emp = v_emp and left_at is null)
    then return sbc.err('E_MG_NOTROOM'); end if;
  select * into c from sbc.mg_courses where id = g.course;
  v_name := (select coalesce(e.nick_th, e.first_th, sbc.display_name(e)) from sbc.employees e where e.emp_id = v_emp);
  v_msg := sbc.pet_line(p_room, v_emp,
    '⛳ ' || v_name || ' ชวนเล่นมินิกอล์ฟ SB · ' || c.name_th,
    jsonb_build_object('ev', 'mg_invite', 'game', g.id, 'code', g.code,
                       'name', v_name, 'course', c.name_th));
  perform sbc.log_event(v_emp, 'MG_INVITE', 'chat_room', p_room, null,
                        jsonb_build_object('game', g.id, 'code', g.code));
  return sbc.ok(jsonb_build_object('msg', v_msg));
end $$;

-- ════════════════════════ สถานะห้องสำหรับการ์ดในแชท ════════════════════════
-- การ์ดในแชทต้องรู้ว่าห้องยังเปิดอยู่ไหม เต็มหรือยัง เราอยู่ในห้องนั้นแล้วหรือเปล่า
create or replace function api.mg_room_status(p_token text, p_ids jsonb)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_ids bigint[];
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if jsonb_typeof(p_ids) is distinct from 'array' or jsonb_array_length(p_ids) > 50
    then return sbc.err('E_INVALID'); end if;
  v_ids := (select coalesce(array_agg(x::bigint), '{}')
              from jsonb_array_elements_text(p_ids) x where x ~ '^\d{1,18}$');
  return sbc.ok(jsonb_build_object('items', coalesce((
    select jsonb_agg(jsonb_build_object(
             'game', g.id, 'code', g.code, 'status', g.status, 'maxp', g.maxp,
             'n', (select count(*) from sbc.mg_players p where p.game = g.id and p.left_at is null),
             'mine', exists (select 1 from sbc.mg_players p
                              where p.game = g.id and p.emp = v_emp and p.left_at is null)))
      from sbc.mg_games g where g.id = any (v_ids)), '[]'::jsonb)));
end $$;
