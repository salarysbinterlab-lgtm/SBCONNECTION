-- =====================================================================
-- 108_unified_game_invites.sql — 📩 Game Hub Phase 3: Unified 3-Channel Game Invite Hub
--   เชิญเล่นเกมครบทั้ง 4 เกม (uno · golf · labmystery · carrot) พร้อมกัน 3 ช่องทาง:
--     1. การ์ดเชิญ 3D ในแชท (DM หรือห้องแชททีม) พร้อมอัปเดตสถานะสด
--     2. แจ้งเตือนกระดิ่ง (กดแล้ว Auto-Join เข้าห้องทันที ข้ามรหัส PIN)
--     3. Pop-up กลางจอผ่าน Fast Poll (ทุก 8 วิ) พร้อมปุ่ม รับคำเชิญ / ยกเลิก
-- =====================================================================

create table if not exists sbc.game_invites (
  id          bigint generated always as identity primary key,
  game_kind   text not null check (game_kind in ('uno', 'golf', 'labmystery', 'carrot')),
  game_id     bigint not null,
  room_code   text not null,
  from_emp    text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  to_emp      text references sbc.employees(emp_id) on update cascade on delete cascade,
  chat_room   text,
  meta        jsonb not null default '{}'::jsonb,
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default (now() + interval '5 minutes'),
  answered_at timestamptz
);
create index if not exists ix_game_invites_to_pending on sbc.game_invites (to_emp, status, expires_at desc);
create index if not exists ix_game_invites_room on sbc.game_invites (game_kind, game_id, status);
revoke all on table sbc.game_invites from public, anon, authenticated;
grant all on table sbc.game_invites to service_role;

insert into sbc.event_types (code, category, label_th, label_en, to_sheet) values
  ('GAME_INVITE', 'games', 'เชิญเล่นเกม', 'Game invite', false)
on conflict (code) do nothing;

insert into sbc.messages (code, th, en) values
  ('E_INVITE_EXPIRED', 'คำเชิญหมดอายุหรือห้องปิดไปแล้ว', 'Invite expired or room closed'),
  ('E_INVITE_DONE',    'คำเชิญนี้ถูกตอบรับหรือยกเลิกไปแล้ว', 'This invite has already been handled'),
  ('E_INVITE_SELF',    'ไม่สามารถเชิญตัวเองได้',           'You cannot invite yourself')
on conflict (code) do update set th = excluded.th, en = excluded.en;

-- Helper: ตรวจสอบสถานะห้องจริงของทั้ง 4 เกมในจุดเดียว
create or replace function sbc.gc_room_probe(p_game text, p_id bigint, p_emp text default null)
returns jsonb language plpgsql stable set search_path = pg_catalog, sbc as $$
declare
  v_g text := lower(btrim(coalesce(p_game, '')));
  u sbc.uno_games%rowtype;
  m sbc.mg_games%rowtype;
  l sbc.lm_games%rowtype;
  c sbc.cg_open_rooms%rowtype;
  v_n int := 0;
  v_mine boolean := false;
begin
  if v_g = 'uno' then
    select * into u from sbc.uno_games where id = p_id;
    if not found then return null; end if;
    select count(*)::int into v_n from sbc.uno_players where game_id = u.id and not is_bot;
    if p_emp is not null then
      select exists(select 1 from sbc.uno_players where game_id = u.id and emp_id = p_emp) into v_mine;
    end if;
    return jsonb_build_object(
      'game', 'uno', 'id', u.id, 'code', u.code, 'host', u.host,
      'title', coalesce(nullif(btrim(u.room_title), ''), 'ห้อง SB UNO 4D'),
      'pin', coalesce(u.room_pin, ''), 'status', case when u.status = 'play' then 'live' else u.status end,
      'n', v_n, 'maxp', u.max_players, 'mine', v_mine, 'route', 'uno/' || u.id::text
    );
  elsif v_g = 'golf' then
    select * into m from sbc.mg_games where id = p_id and mode = 'room';
    if not found then return null; end if;
    select count(*)::int into v_n from sbc.mg_players where game = m.id and left_at is null;
    if p_emp is not null then
      select exists(select 1 from sbc.mg_players where game = m.id and emp = p_emp and left_at is null) into v_mine;
    end if;
    return jsonb_build_object(
      'game', 'golf', 'id', m.id, 'code', m.code, 'host', m.host,
      'title', coalesce(nullif(btrim(m.room_title), ''), 'ห้องมินิกอล์ฟ SB'),
      'pin', coalesce(m.room_pin, ''), 'status', m.status,
      'n', v_n, 'maxp', m.maxp::int, 'mine', v_mine, 'route', 'golf/' || m.id::text
    );
  elsif v_g = 'labmystery' then
    select * into l from sbc.lm_games where id = p_id;
    if not found then return null; end if;
    select count(*)::int into v_n from sbc.lm_players where game_id = l.id and not is_bot;
    if p_emp is not null then
      select exists(select 1 from sbc.lm_players where game_id = l.id and emp_id = p_emp) into v_mine;
    end if;
    return jsonb_build_object(
      'game', 'labmystery', 'id', l.id, 'code', l.code, 'host', l.host,
      'title', coalesce(nullif(btrim(l.room_title), ''), 'ห้อง Lab Mystery 3D'),
      'pin', coalesce(l.room_pin, ''), 'status', case when l.status = 'play' then 'live' else l.status end,
      'n', v_n, 'maxp', l.max_players, 'mine', v_mine, 'route', 'labmystery/' || l.id::text
    );
  elsif v_g = 'carrot' then
    select * into c from sbc.cg_open_rooms where id = p_id;
    if not found then return null; end if;
    return jsonb_build_object(
      'game', 'carrot', 'id', c.id, 'code', c.code, 'host', c.host,
      'title', coalesce(nullif(btrim(c.room_title), ''), 'ห้องปาแครอท 1v1'),
      'pin', coalesce(c.room_pin, ''), 'status', c.status,
      'n', case when c.status = 'live' then 2 else 1 end, 'maxp', 2,
      'mine', (p_emp is not null and c.host = p_emp),
      'route', case when c.status = 'live' and c.game_id is not null then 'carrot/' || c.game_id::text else 'carrot/wait/' || c.id::text end
    );
  end if;
  return null;
end $$;

-- ── 1) รายชื่อเพื่อนสำหรับกดเชิญ (เรียงคนออนไลน์ขึ้นบนสุด) ────────────────────────────────
create or replace function api.game_invite_people(p_token text, p_q text default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp text;
  v_q   text := nullif(btrim(coalesce(p_q, '')), '');
  v_items jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb) into v_items
  from (
    select
      e.emp_id,
      sbc.display_name(e) as name,
      coalesce(e.nick_th, e.first_th, '') as nick,
      sbc.file_url(e.avatar_file, 96) as avatar,
      coalesce(d.name_th, '') as dept,
      (p.seen_at is not null and p.seen_at > now() - interval '3 minutes') as online
    from sbc.employees e
    left join sbc.departments d on d.id = e.dept_id
    left join sbc.presence p on p.emp_id = e.emp_id
    where e.status = 'active' and e.emp_id <> v_emp
      and (v_q is null
           or sbc.display_name(e) ilike '%' || v_q || '%'
           or coalesce(e.nick_th, '') ilike '%' || v_q || '%'
           or e.emp_id ilike '%' || v_q || '%'
           or coalesce(d.name_th, '') ilike '%' || v_q || '%')
    order by (p.seen_at is not null and p.seen_at > now() - interval '3 minutes') desc,
             p.seen_at desc nulls last,
             sbc.display_name(e) asc
    limit 40
  ) t;

  return sbc.ok(jsonb_build_object('people', v_items));
end $$;

-- ── 2) ส่งคำเชิญ 3 ช่องทาง (Chat Card + Notification + Center Pop-up) ─────────────────────
create or replace function api.game_invite_send(
  p_token     text,
  p_game      text,
  p_game_id   bigint,
  p_to_emp    text default null,
  p_chat_room text default null
)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp       text;
  v_game      text := lower(btrim(coalesce(p_game, '')));
  v_to        text := nullif(btrim(coalesce(p_to_emp, '')), '');
  v_room      text := nullif(btrim(coalesce(p_chat_room, '')), '');
  v_info      jsonb;
  v_from_name text;
  v_from_av   text;
  v_label_th  text;
  v_label_en  text;
  v_inv_id    bigint;
  v_msg_id    bigint;
  v_meta      jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if v_game not in ('uno', 'golf', 'labmystery', 'carrot') then return sbc.err('E_INVALID'); end if;
  if v_to is not null and v_to = v_emp then return sbc.err('E_INVITE_SELF'); end if;
  if v_to is not null and not exists (select 1 from sbc.employees where emp_id = v_to and status = 'active') then
    return sbc.err('E_NOT_FOUND');
  end if;
  if v_to is null and v_room is null then return sbc.err('E_INVALID'); end if;
  if v_room is not null and not sbc.chat_can(v_emp, v_room) then return sbc.err('E_CHAT_ROOM'); end if;

  v_info := sbc.gc_room_probe(v_game, p_game_id, v_emp);
  if v_info is null or (v_info->>'status') <> 'wait' then return sbc.err('E_ROOM_CLOSED'); end if;
  if not coalesce((v_info->>'mine')::boolean, false) then return sbc.err('E_FORBIDDEN'); end if;

  select coalesce(e.nick_th, e.first_th, sbc.display_name(e)), sbc.file_url(e.avatar_file, 96)
    into v_from_name, v_from_av
    from sbc.employees e where e.emp_id = v_emp;

  v_label_th := case v_game
    when 'uno'        then '🃏 SB UNO 4D'
    when 'golf'       then '⛳ มินิกอล์ฟ SB'
    when 'labmystery' then '🕵️ Lab Mystery 3D'
    else                   '🥕 กระต่ายปาแครอท'
  end;
  v_label_en := case v_game
    when 'uno'        then '🃏 SB UNO 4D'
    when 'golf'       then '⛳ Mini Golf SB'
    when 'labmystery' then '🕵️ Lab Mystery 3D'
    else                   '🥕 Carrot Toss'
  end;

  -- ห้องแชทปลายทาง: เชิญรายคน → DM ส่วนตัว · เชิญในแชททีม → ใช้ห้องที่ส่งมา
  if v_room is null and v_to is not null then
    v_room := 'dm:' || least(v_emp, v_to) || ':' || greatest(v_emp, v_to);
  end if;

  v_meta := jsonb_build_object(
    'title',       v_info->>'title',
    'from_name',   v_from_name,
    'from_avatar', v_from_av,
    'maxp',        (v_info->>'maxp')::int
  );

  -- ถ้าเพิ่งเชิญคนเดิมเข้าห้องเดิมแล้วยัง pending อยู่ → รีเซ็ตหมดอายุเดิมไม่สร้างซ้อน
  if v_to is not null then
    update sbc.game_invites
       set status = 'expired'
     where game_kind = v_game and game_id = p_game_id
       and from_emp = v_emp and to_emp = v_to and status = 'pending';
  end if;

  insert into sbc.game_invites (game_kind, game_id, room_code, from_emp, to_emp, chat_room, meta, expires_at)
  values (v_game, p_game_id, v_info->>'code', v_emp, v_to, v_room, v_meta, now() + interval '5 minutes')
  returning id into v_inv_id;

  -- ช่องทาง 1: การ์ดเชิญ 3D ในแชท
  if v_room is not null then
    v_msg_id := sbc.pet_line(
      v_room, v_emp,
      v_label_th || ' · ' || v_from_name || ' ชวนเล่น! รหัสห้อง ' || (v_info->>'code'),
      jsonb_build_object(
        'ev', 'game_invite',
        'invite_id', v_inv_id,
        'game', v_game,
        'game_id', p_game_id,
        'code', v_info->>'code',
        'title', v_info->>'title',
        'name', v_from_name,
        'open', (v_to is null)
      )
    );
  end if;

  -- ช่องทาง 2: แจ้งเตือนกระดิ่ง (กดแล้ว Auto-Join เข้าห้องทันที)
  if v_to is not null then
    insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    values (
      v_to,
      v_label_th || ' · ' || v_from_name || ' ชวนคุณเล่น!',
      v_label_en || ' · ' || v_from_name || ' invited you!',
      (v_info->>'title') || ' · รหัสห้อง ' || (v_info->>'code') || ' (แตะเพื่อเข้าห้องทันที)',
      (v_info->>'title') || ' · Code ' || (v_info->>'code') || ' (tap to join)',
      'system', 'game_invite', v_inv_id::text
    );
  end if;

  perform sbc.log_event(v_emp, 'GAME_INVITE', v_game, p_game_id::text, null,
    jsonb_build_object('invite_id', v_inv_id, 'to', v_to, 'code', v_info->>'code', 'room', v_room));

  return sbc.ok(jsonb_build_object(
    'id', v_inv_id, 'msg', v_msg_id, 'room', v_room,
    'game', v_game, 'game_id', p_game_id, 'code', v_info->>'code'
  ));
end $$;

-- ── 3) Fast Poll คำเชิญขาเข้า (สำหรับ Center-Screen Pop-up ทุก 8 วิ) ──────────────────────
create or replace function api.game_invite_pending(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp   text;
  v_items jsonb := '[]'::jsonb;
  r       record;
  v_info  jsonb;
  v_left  int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  -- ปิดคำเชิญที่หมดอายุแล้ว
  update sbc.game_invites
     set status = 'expired'
   where to_emp = v_emp and status = 'pending' and expires_at <= now();

  for r in
    select i.*,
           coalesce(e.nick_th, e.first_th, sbc.display_name(e)) as from_name,
           sbc.file_url(e.avatar_file, 96) as from_avatar
      from sbc.game_invites i
      join sbc.employees e on e.emp_id = i.from_emp
     where i.to_emp = v_emp and i.status = 'pending' and i.expires_at > now()
     order by i.created_at desc
     limit 5
  loop
    v_info := sbc.gc_room_probe(r.game_kind, r.game_id, v_emp);
    if v_info is null
       or (v_info->>'status') <> 'wait'
       or coalesce((v_info->>'mine')::boolean, false)
       or ((v_info->>'n')::int >= (v_info->>'maxp')::int) then
      update sbc.game_invites set status = 'expired' where id = r.id;
      continue;
    end if;
    v_left := greatest(1, extract(epoch from (r.expires_at - now()))::int);
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'id', r.id,
      'game', r.game_kind,
      'game_id', r.game_id,
      'code', r.room_code,
      'title', v_info->>'title',
      'n', (v_info->>'n')::int,
      'maxp', (v_info->>'maxp')::int,
      'left', v_left,
      'chat_room', r.chat_room,
      'from', jsonb_build_object('emp_id', r.from_emp, 'name', r.from_name, 'avatar', r.from_avatar)
    ));
  end loop;

  return sbc.ok(jsonb_build_object('items', v_items));
end $$;

-- ── 4) ตอบรับ / ปฏิเสธคำเชิญ (ถ้ารับ → Auto-Join เข้าห้องทันที พร้อม Bypass PIN) ──────────
create or replace function api.game_invite_respond(
  p_token     text,
  p_invite_id bigint,
  p_accept    boolean default true
)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp  text;
  v_inv  sbc.game_invites%rowtype;
  v_info jsonb;
  v_join jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  select * into v_inv from sbc.game_invites where id = p_invite_id for update;
  if not found then return sbc.err('E_INVITE_EXPIRED'); end if;
  if v_inv.to_emp is not null and v_inv.to_emp <> v_emp then return sbc.err('E_FORBIDDEN'); end if;

  if not coalesce(p_accept, false) then
    if v_inv.to_emp = v_emp and v_inv.status = 'pending' then
      update sbc.game_invites set status = 'declined', answered_at = now() where id = v_inv.id;
    end if;
    return sbc.ok(jsonb_build_object('accepted', false, 'id', v_inv.id));
  end if;

  -- ถ้ารับคำเชิญ: เช็คห้องจริงก่อน
  v_info := sbc.gc_room_probe(v_inv.game_kind, v_inv.game_id, v_emp);
  if v_info is null then
    update sbc.game_invites set status = 'expired' where id = v_inv.id and status = 'pending';
    return sbc.err('E_ROOM_CLOSED');
  end if;

  -- ถ้าอยู่ในห้องอยู่แล้ว → พาเข้าห้องเลย
  if coalesce((v_info->>'mine')::boolean, false) then
    if v_inv.to_emp = v_emp and v_inv.status = 'pending' then
      update sbc.game_invites set status = 'accepted', answered_at = now() where id = v_inv.id;
    end if;
    return sbc.ok(jsonb_build_object(
      'accepted', true, 'game', v_inv.game_kind, 'id', v_inv.game_id,
      'code', v_inv.room_code, 'route', v_info->>'route'
    ));
  end if;

  if (v_info->>'status') <> 'wait' then
    update sbc.game_invites set status = 'expired' where id = v_inv.id and status = 'pending';
    return sbc.err('E_ROOM_CLOSED');
  end if;
  if v_inv.status in ('declined', 'cancelled', 'expired') or v_inv.expires_at <= now() then
    update sbc.game_invites set status = 'expired' where id = v_inv.id and status = 'pending';
    return sbc.err('E_INVITE_EXPIRED');
  end if;

  -- Auto-Join ข้าม PIN เพราะ Host เป็นคนเชิญโดยตรง
  v_join := api.gc_join_by_code(p_token, v_inv.room_code, nullif(v_info->>'pin', ''));
  if coalesce((v_join->>'ok')::boolean, false) is not true then
    return v_join;
  end if;

  if v_inv.to_emp = v_emp then
    update sbc.game_invites set status = 'accepted', answered_at = now() where id = v_inv.id;
  end if;

  return sbc.ok(jsonb_build_object(
    'accepted', true,
    'game',  v_join->'data'->>'game',
    'id',    (v_join->'data'->>'id')::bigint,
    'code',  v_join->'data'->>'code',
    'route', v_join->'data'->>'route'
  ));
end $$;

-- ── 5) สถานะสดของการ์ดเชิญในแชท (batch query) ───────────────────────────────────────────
create or replace function api.game_invite_status(p_token text, p_ids jsonb)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp   text;
  v_ids   bigint[];
  v_items jsonb := '[]'::jsonb;
  r       record;
  v_info  jsonb;
  v_st    text;
  v_left  int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if jsonb_typeof(p_ids) is distinct from 'array' or jsonb_array_length(p_ids) > 50 then
    return sbc.ok(jsonb_build_object('items', '[]'::jsonb));
  end if;
  select array_agg(x::bigint) into v_ids from jsonb_array_elements_text(p_ids) x where x ~ '^\d+$';
  if v_ids is null or array_length(v_ids, 1) is null then
    return sbc.ok(jsonb_build_object('items', '[]'::jsonb));
  end if;

  for r in select * from sbc.game_invites where id = any(v_ids) loop
    v_info := sbc.gc_room_probe(r.game_kind, r.game_id, v_emp);
    v_left := greatest(0, extract(epoch from (r.expires_at - now()))::int);
    v_st := r.status;
    if v_st = 'pending' then
      if v_left <= 0 or v_info is null then v_st := 'expired';
      elsif (v_info->>'status') = 'live' then v_st := 'live';
      elsif (v_info->>'status') <> 'wait' then v_st := 'expired';
      end if;
    end if;

    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'id', r.id,
      'game', r.game_kind,
      'game_id', r.game_id,
      'code', r.room_code,
      'title', coalesce(v_info->>'title', r.meta->>'title', ''),
      'status', v_st,
      'left', v_left,
      'n', coalesce((v_info->>'n')::int, 0),
      'maxp', coalesce((v_info->>'maxp')::int, coalesce((r.meta->>'maxp')::int, 4)),
      'mine', coalesce((v_info->>'mine')::boolean, false),
      'is_sender', (r.from_emp = v_emp),
      'open', (r.to_emp is null),
      'can_accept', (v_st = 'pending' and not coalesce((v_info->>'mine')::boolean, false)
                     and (r.to_emp is null or r.to_emp = v_emp)
                     and coalesce((v_info->>'n')::int, 0) < coalesce((v_info->>'maxp')::int, 4)),
      'route', coalesce(v_info->>'route', '')
    ));
  end loop;

  return sbc.ok(jsonb_build_object('items', v_items));
end $$;

grant execute on function api.game_invite_people(text, text) to anon, authenticated, service_role;
grant execute on function api.game_invite_send(text, text, bigint, text, text) to anon, authenticated, service_role;
grant execute on function api.game_invite_pending(text) to anon, authenticated, service_role;
grant execute on function api.game_invite_respond(text, bigint, boolean) to anon, authenticated, service_role;
grant execute on function api.game_invite_status(text, jsonb) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('108_unified_game_invites') on conflict do nothing;
notify pgrst, 'reload schema';
