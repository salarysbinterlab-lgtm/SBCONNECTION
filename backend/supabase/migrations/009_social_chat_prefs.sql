-- =============================================================================
-- 009_social_chat_prefs.sql — ทีมของฉัน · สถานะออนไลน์ · แชท (ข้อความล้วน) · ตั้งค่าส่วนตัว/ธีม
--                             · ค้นหาคน · Spotlight · ตั้งค่าระบบ (แอดมิน) · ออกจากระบบทุกเครื่อง
-- แชท: เก็บในฐาน 3 วัน → Apps Script คัดลอกลง Sheet (CHAT_YYYY_MM) แล้วยืนยัน → ลบเฉพาะที่คัดลอกแล้วและเก่ากว่า 3 วัน
-- รันซ้ำได้
-- =============================================================================

-- ── สถานะออนไลน์ (หน้าเว็บส่ง ping ทุก 60 วิ) ────────────────────────────────
create table if not exists sbc.presence (
  emp_id   text primary key references sbc.employees(emp_id) on update cascade on delete cascade,
  seen_at  timestamptz not null default now()
);

-- ── แชท ───────────────────────────────────────────────────────────────────────
-- room = 'dept:<dept_id>' (ห้องทีม/แผนก) หรือ 'dm:<emp_a>:<emp_b>' (คุยสองคน เรียงรหัสน้อย→มาก)
create table if not exists sbc.chat_messages (
  id          bigint generated always as identity primary key,
  room        text not null check (room ~ '^(dept:\d+|dm:[A-Za-z0-9._-]+:[A-Za-z0-9._-]+)$'),
  sender      text not null references sbc.employees(emp_id) on update cascade,
  body        text not null check (char_length(body) between 1 and 1000),
  created_at  timestamptz not null default now()
);
create index if not exists chat_room_idx on sbc.chat_messages (room, id desc);
create index if not exists chat_time_idx on sbc.chat_messages (created_at);

create table if not exists sbc.chat_reads (
  emp_id        text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  room          text not null,
  last_read_id  bigint not null default 0,
  primary key (emp_id, room)
);

revoke all on sbc.presence, sbc.chat_messages, sbc.chat_reads from public, anon, authenticated;
grant all on sbc.presence, sbc.chat_messages, sbc.chat_reads to service_role;

insert into sbc.settings(key, value, description, is_public) values
  ('chat.keep_days',     '3',  'เก็บแชทในฐานกี่วัน (หลังคัดลอกลง Sheet แล้ว)', false),
  ('sys.chat_exported_id','0', 'แชทถึง id นี้คัดลอกลง Sheet แล้ว (ระบบเขียนเอง)', false),
  ('app.servicesit_url', '""', 'ลิงก์ระบบแจ้ง IT (ServicesIT) — ว่าง = ซ่อนปุ่ม', true)
on conflict (key) do nothing;

insert into sbc.messages(code, th, en) values
  ('E_CHAT_ROOM', 'ไม่มีสิทธิ์ในห้องแชทนี้', 'You are not in this chat room'),
  ('E_TOO_LONG',  'ข้อความยาวเกิน 1,000 ตัวอักษร', 'Message longer than 1,000 characters'),
  ('E_TOO_FAST',  'ส่งเร็วเกินไป รอสักครู่', 'Sending too fast, please wait')
on conflict (code) do update set th = excluded.th, en = excluded.en;

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('PREFS_CHANGE', 'content', 'เปลี่ยนการตั้งค่าส่วนตัว', 'Personal settings changed', false),
  ('LOGOUT_ALL',   'auth',    'ออกจากระบบทุกเครื่อง',   'Signed out everywhere',     true),
  ('SETTING_CHANGE','admin',  'เปลี่ยนค่าระบบ',          'System setting changed',    true)
on conflict (code) do nothing;

-- ── ตัวช่วย ──────────────────────────────────────────────────────────────────
create or replace function sbc.presence_of(p_emp text)
returns text language sql stable set search_path = pg_catalog, sbc as $$
  select case when p.seen_at > now() - interval '2 minutes'  then 'online'
              when p.seen_at > now() - interval '15 minutes' then 'away'
              else 'offline' end
  from (select 1) x left join sbc.presence p on p.emp_id = p_emp
$$;

create or replace function sbc.dm_room(a text, b text)
returns text language sql immutable as $$
  select 'dm:' || least(a, b) || ':' || greatest(a, b)
$$;

-- ห้องที่ผู้ใช้เข้าได้: ห้องแผนกตัวเอง + DM ที่มีชื่อตัวเอง
create or replace function sbc.chat_can(p_emp text, p_room text)
returns boolean language sql stable set search_path = pg_catalog, sbc as $$
  select case
    when p_room ~ '^dept:\d+$' then exists (select 1 from sbc.employees e where e.emp_id = p_emp and e.dept_id::text = substr(p_room, 6))
    when p_room ~ '^dm:' then p_emp in (split_part(p_room, ':', 2), split_part(p_room, ':', 3))
         and exists (select 1 from sbc.employees e where e.emp_id = case when split_part(p_room, ':', 2) = p_emp
                                                                         then split_part(p_room, ':', 3) else split_part(p_room, ':', 2) end
                                                     and e.status = 'active')
    else false end
$$;

create or replace function sbc.chat_since()
returns timestamptz language sql stable set search_path = pg_catalog, sbc as $$
  select now() - make_interval(days => coalesce((sbc.setting('chat.keep_days'))::text::int, 3))
$$;

create or replace function sbc.badges(p_emp text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object(
    'notifications', (select count(*) from sbc.notifications n join sbc.employees e on e.emp_id = p_emp
                       where (n.emp_id = p_emp or n.emp_id is null) and n.created_at > e.created_at - interval '30 days'
                         and not exists (select 1 from sbc.notification_reads r where r.emp_id = p_emp and r.notification_id = n.id)),
    'chat', (select count(*) from sbc.chat_messages m
              where m.created_at > sbc.chat_since() and m.sender <> p_emp and sbc.chat_can(p_emp, m.room)
                and m.id > coalesce((select last_read_id from sbc.chat_reads r where r.emp_id = p_emp and r.room = m.room), 0)))
$$;

-- ── ping: อัปเดตออนไลน์ + คืนตัวเลขแจ้งเตือน (เรียกทุก 60 วิ) ─────────────────────
create or replace function api.ping(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  insert into sbc.presence(emp_id, seen_at) values (v_emp, now())
  on conflict (emp_id) do update set seen_at = now() where sbc.presence.seen_at < now() - interval '30 seconds';
  return sbc.ok(sbc.badges(v_emp));
end $$;

-- ── ทีมของฉัน (คนในแผนกเดียวกัน) ───────────────────────────────────────────────
create or replace function api.my_team(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object(
    'dept_id', v_dept,
    'dept_th', (select name_th from sbc.departments where id = v_dept),
    'dept_en', (select name_en from sbc.departments where id = v_dept),
    'room', case when v_dept is not null then 'dept:' || v_dept end,
    'members', coalesce((select jsonb_agg(x order by (x->>'order'), x->>'name') from (
       select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th, 'nick_en', e.nick_en,
                'pos_th', p.name_th, 'pos_en', p.name_en, 'avatar', sbc.file_url(e.avatar_file, 128),
                'presence', sbc.presence_of(e.emp_id), 'me', e.emp_id = v_emp,
                'order', case sbc.presence_of(e.emp_id) when 'online' then 1 when 'away' then 2 else 3 end) x
         from sbc.employees e left join sbc.positions p on p.id = e.position_id
        where e.status = 'active' and e.dept_id is not distinct from v_dept and v_dept is not null) t), '[]'::jsonb)));
end $$;

-- ── ค้นหาคนทั้งบริษัท (ชื่อ ชื่อเล่น รหัส แผนก) ─────────────────────────────────
create or replace function api.people_search(p_token text, p_q text, p_limit int default 20)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_q text := lower(btrim(coalesce(p_q, '')));
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if char_length(v_q) < 1 then return sbc.ok(jsonb_build_object('items', '[]'::jsonb)); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th,
             'dept_th', d.name_th, 'dept_en', d.name_en, 'pos_th', p.name_th, 'avatar', sbc.file_url(e.avatar_file, 128),
             'presence', sbc.presence_of(e.emp_id)) x
      from sbc.employees e left join sbc.departments d on d.id = e.dept_id left join sbc.positions p on p.id = e.position_id
     where e.status = 'active' and e.emp_id <> v_emp
       and lower(concat_ws(' ', e.emp_id, e.first_th, e.last_th, e.nick_th, e.first_en, e.last_en, e.nick_en, d.name_th, d.name_en)) like '%' || v_q || '%'
     order by e.first_th nulls last, e.emp_id
     limit least(greatest(coalesce(p_limit, 20), 1), 50)) t), '[]'::jsonb)));
end $$;

-- ── แชท ───────────────────────────────────────────────────────────────────────
create or replace function api.chat_rooms(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(r order by (r->>'pinned') desc, (r->>'last_id')::bigint desc nulls last) from (
    select jsonb_build_object(
             'room', rm.room,
             'kind', case when rm.room like 'dept:%' then 'team' else 'dm' end,
             'pinned', rm.room like 'dept:%',
             'title', case when rm.room like 'dept:%' then (select name_th from sbc.departments where id = v_dept)
                           else (select sbc.display_name(o) from sbc.employees o where o.emp_id = rm.other) end,
             'title_en', case when rm.room like 'dept:%' then (select name_en from sbc.departments where id = v_dept) end,
             'other', rm.other,
             'avatar', (select sbc.file_url(o.avatar_file, 128) from sbc.employees o where o.emp_id = rm.other),
             'presence', case when rm.other is not null then sbc.presence_of(rm.other) end,
             'last_id', lm.id, 'last_body', left(lm.body, 80), 'last_at', lm.created_at, 'last_sender', lm.sender,
             'unread', (select count(*) from sbc.chat_messages m where m.room = rm.room and m.sender <> v_emp
                          and m.created_at > sbc.chat_since()
                          and m.id > coalesce((select last_read_id from sbc.chat_reads x where x.emp_id = v_emp and x.room = rm.room), 0))) r
      from (
        select 'dept:' || v_dept as room, null::text as other where v_dept is not null
        union
        select distinct m.room, case when split_part(m.room, ':', 2) = v_emp then split_part(m.room, ':', 3) else split_part(m.room, ':', 2) end
          from sbc.chat_messages m
         where m.room like 'dm:%' and m.created_at > sbc.chat_since()
           and v_emp in (split_part(m.room, ':', 2), split_part(m.room, ':', 3))
      ) rm
      left join lateral (select id, body, created_at, sender from sbc.chat_messages m
                          where m.room = rm.room and m.created_at > sbc.chat_since() order by id desc limit 1) lm on true
  ) t), '[]'::jsonb)));
end $$;

-- p_room ว่าง + p_with = รหัสคน → เปิด/สร้างห้อง DM
create or replace function api.chat_open(p_token text, p_with text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; o sbc.employees%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into o from sbc.employees where emp_id = p_with and status = 'active';
  if not found or o.emp_id = v_emp then return sbc.err('E_NOT_FOUND'); end if;
  return sbc.ok(jsonb_build_object('room', sbc.dm_room(v_emp, o.emp_id), 'title', sbc.display_name(o),
                                   'avatar', sbc.file_url(o.avatar_file, 128), 'presence', sbc.presence_of(o.emp_id), 'other', o.emp_id));
end $$;

-- ดึงข้อความ: p_after_id = ดึงต่อ (poll) · ไม่ใส่ = 100 ข้อความล่าสุด
create or replace function api.chat_messages(p_token text, p_room text, p_after_id bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_max bigint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.chat_can(v_emp, p_room) then return sbc.err('E_CHAT_ROOM'); end if;
  select max(id) into v_max from sbc.chat_messages where room = p_room;
  if v_max is not null then
    insert into sbc.chat_reads(emp_id, room, last_read_id) values (v_emp, p_room, v_max)
    on conflict (emp_id, room) do update set last_read_id = greatest(sbc.chat_reads.last_read_id, excluded.last_read_id);
  end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x order by (x->>'id')::bigint) from (
    select jsonb_build_object('id', m.id, 'sender', m.sender, 'name', sbc.display_name(e), 'nick_th', e.nick_th,
             'avatar', sbc.file_url(e.avatar_file, 96), 'body', m.body, 'at', m.created_at, 'me', m.sender = v_emp) x
      from sbc.chat_messages m join sbc.employees e on e.emp_id = m.sender
     where m.room = p_room and m.created_at > sbc.chat_since()
       and (p_after_id is null or m.id > p_after_id)
     order by m.id desc limit 100) t), '[]'::jsonb)));
end $$;

create or replace function api.chat_send(p_token text, p_room text, p_body text, p_request_id uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_body text := btrim(coalesce(p_body, '')); v_id bigint; r jsonb; v_recent int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  r := sbc.replay(p_request_id); if r is not null then return r; end if;
  if not sbc.chat_can(v_emp, p_room) then return sbc.err('E_CHAT_ROOM'); end if;
  if v_body = '' then return sbc.err('E_INVALID'); end if;
  if char_length(v_body) > 1000 then return sbc.err('E_TOO_LONG'); end if;
  select count(*) into v_recent from sbc.chat_messages where sender = v_emp and created_at > now() - interval '10 seconds';
  if v_recent >= 10 then return sbc.err('E_TOO_FAST'); end if;
  insert into sbc.chat_messages(room, sender, body) values (p_room, v_emp, v_body) returning id into v_id;
  insert into sbc.chat_reads(emp_id, room, last_read_id) values (v_emp, p_room, v_id)
  on conflict (emp_id, room) do update set last_read_id = excluded.last_read_id;
  return sbc.remember(p_request_id, v_emp, 'chat_send', sbc.ok(jsonb_build_object('id', v_id, 'at', now())));
end $$;

-- ── ตั้งค่าส่วนตัว (ธีม สี ภาษา) — เก็บใน employees.extra.prefs (Sheet ไม่แตะ) ────
create or replace function api.me_prefs_set(p_token text, p_prefs jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_clean jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if jsonb_typeof(p_prefs) <> 'object' or length(p_prefs::text) > 2000 then return sbc.err('E_INVALID'); end if;
  -- เก็บเฉพาะคีย์ที่รู้จัก
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v_clean
    from jsonb_each(p_prefs) where key in ('theme', 'accent', 'lang', 'density', 'font', 'sound', 'show_birthday');
  update sbc.employees set extra = jsonb_set(extra, '{prefs}', coalesce(extra->'prefs', '{}'::jsonb) || v_clean), updated_at = now()
   where emp_id = v_emp;
  perform sbc.log_event(v_emp, 'PREFS_CHANGE', null, null, null, v_clean);
  return sbc.ok(jsonb_build_object('prefs', (select extra->'prefs' from sbc.employees where emp_id = v_emp)));
end $$;

create or replace function api.auth_logout_all(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; n int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  update sbc.sessions set revoked_at = now() where emp_id = v_emp and revoked_at is null;
  get diagnostics n = row_count;
  perform sbc.log_event(v_emp, 'LOGOUT_ALL', null, null, null, jsonb_build_object('sessions', n));
  return sbc.ok(jsonb_build_object('sessions', n));
end $$;

-- ── Spotlight: อันดับ + ความเคลื่อนไหวน่าชื่นชม 7 วัน ─────────────────────────────
create or replace function api.spotlight(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object(
    'top', coalesce((select jsonb_agg(x) from (
       select jsonb_build_object('rank', row_number() over (order by pb.balance desc, pb.earned_total desc, e.emp_id),
                'emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th, 'avatar', sbc.file_url(e.avatar_file, 128),
                'dept_th', d.name_th, 'balance', pb.balance) x
         from sbc.point_balances pb join sbc.employees e on e.emp_id = pb.emp_id left join sbc.departments d on d.id = e.dept_id
        where e.status = 'active' order by pb.balance desc, pb.earned_total desc, e.emp_id limit 10) t), '[]'::jsonb),
    'highlights', coalesce((select jsonb_agg(x) from (
       select jsonb_build_object('id', l.id, 'at', l.at, 'emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th,
                'avatar', sbc.file_url(e.avatar_file, 96), 'code', l.event_code, 'label_th', t.label_th, 'label_en', t.label_en,
                'points', l.points_delta, 'note', l.detail->>'note') x
         from sbc.event_log l join sbc.event_types t on t.code = l.event_code join sbc.employees e on e.emp_id = l.emp_id
        where l.event_code in ('MISSION_APPROVE', 'POINTS_ADJUST') and coalesce(l.points_delta, 0) > 0
          and l.at > now() - interval '7 days' and e.status = 'active'
        order by l.id desc limit 20) t), '[]'::jsonb),
    'my_month', (select coalesce(sum(delta), 0) from sbc.points_ledger
                  where emp_id = v_emp and delta > 0 and created_at >= date_trunc('month', now() at time zone 'Asia/Bangkok'))));
end $$;

-- ── home: เพิ่มจำนวนเช็คอิน + การตั้งค่าส่วนตัว + ปฏิทินใกล้ๆ + ตัวเลขแจ้งเตือน ──────
create or replace function api.home_extra(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object(
    'checkins', (select count(*) from sbc.checkins where emp_id = v_emp),
    'streak', (with d as (select day, day - (row_number() over (order by day))::int as g from sbc.checkins where emp_id = v_emp)
               select coalesce((select count(*) from d where g = (select g from d where day = (select max(day) from d))
                                 and (select max(day) from d) >= (now() at time zone 'Asia/Bangkok')::date - 1), 0)),
    'prefs', (select coalesce(extra->'prefs', '{}'::jsonb) from sbc.employees where emp_id = v_emp),
    'badges', sbc.badges(v_emp),
    'upcoming', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'kind', kind, 'label_th', label_th, 'label_en', label_en, 'color', color) order by day)
                 from (select * from sbc.calendar where kind <> 'weekend' and day >= (now() at time zone 'Asia/Bangkok')::date
                        order by day limit 5) c), '[]'::jsonb),
    'missions_open', (select count(*) from sbc.missions m where m.status = 'active'
                        and (m.start_at is null or m.start_at <= now()) and (m.end_at is null or m.end_at > now())
                        and (select count(*) from sbc.mission_submissions s where s.mission_id = m.id and s.emp_id = v_emp and s.status <> 'rejected') < m.max_per_user),
    'servicesit_url', sbc.setting('app.servicesit_url')));
end $$;

-- ── แอดมิน: ค่าระบบ ───────────────────────────────────────────────────────────
create or replace function api.adm_settings(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'settings.manage');
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'value', value,
            'description', description, 'is_public', is_public, 'updated_at', updated_at) order by key)
     from sbc.settings where key !~ '^(sys|cfg)\.' and key !~ '_hash$'), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_setting_set(p_token text, p_key text, p_value jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_old jsonb;
begin
  v_emp := sbc.admin_emp(p_token, 'settings.manage');
  if p_key ~ '^(sys|cfg)\.' or p_key ~ '_hash$' then return sbc.err('E_FORBIDDEN'); end if;
  select value into v_old from sbc.settings where key = p_key;
  if v_old is null then return sbc.err('E_NOT_FOUND'); end if;
  if jsonb_typeof(v_old) <> jsonb_typeof(p_value) then return sbc.err('E_INVALID', jsonb_build_object('expect', jsonb_typeof(v_old))); end if;
  update sbc.settings set value = p_value, updated_at = now() where key = p_key;
  perform sbc.log_event(null, 'SETTING_CHANGE', 'setting', p_key, null, jsonb_build_object('before', v_old, 'after', p_value), v_emp, 'admin');
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── ระบบ: แชท → Sheet แล้วลบของเก่า ─────────────────────────────────────────────
create or replace function api.sys_chat_since(p_last_id bigint, p_limit int default 2000)
returns jsonb language sql stable security definer set search_path = pg_catalog, sbc as $$
  select sbc.ok(jsonb_build_object('rows', coalesce((select jsonb_agg(x order by (x->>'id')::bigint) from (
    select jsonb_build_object('id', m.id,
             'at', to_char(m.created_at at time zone 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI:SS'),
             'month', to_char(m.created_at at time zone 'Asia/Bangkok', 'YYYY_MM'),
             'room', m.room,
             'room_name', case when m.room like 'dept:%' then coalesce((select 'ทีม ' || name_th from sbc.departments where id::text = substr(m.room, 6)), m.room)
                               else 'DM ' || split_part(m.room, ':', 2) || ' ↔ ' || split_part(m.room, ':', 3) end,
             'sender', m.sender, 'name', sbc.display_name(e), 'body', m.body) x
      from sbc.chat_messages m join sbc.employees e on e.emp_id = m.sender
     where m.id > coalesce(p_last_id, 0)
     order by m.id limit least(greatest(coalesce(p_limit, 2000), 1), 5000)) t), '[]'::jsonb)))
$$;

-- Apps Script ยืนยันว่าเขียนลง Sheet แล้วถึง id ไหน → ลบเฉพาะที่ยืนยันแล้วและเก่ากว่าวันที่กำหนด
create or replace function api.sys_chat_ack(p_last_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_exported bigint; n int;
begin
  update sbc.settings set value = to_jsonb(greatest(coalesce((value #>> '{}')::bigint, 0), coalesce(p_last_id, 0))), updated_at = now()
   where key = 'sys.chat_exported_id'
  returning (value #>> '{}')::bigint into v_exported;
  delete from sbc.chat_messages where id <= coalesce(v_exported, 0) and created_at < sbc.chat_since();
  get diagnostics n = row_count;
  return sbc.ok(jsonb_build_object('exported_id', v_exported, 'deleted', n));
end $$;

-- housekeeping เดิม + ลบ presence เก่า
create or replace function api.sys_housekeeping()
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare a int; b int; c int; d int;
begin
  delete from sbc.api_requests   where at < now() - interval '7 days';  get diagnostics a = row_count;
  delete from sbc.sessions       where coalesce(revoked_at, expires_at) < now() - interval '30 days'; get diagnostics b = row_count;
  delete from sbc.login_attempts where at < now() - interval '90 days'; get diagnostics c = row_count;
  delete from sbc.chat_messages  where id <= coalesce((sbc.setting('sys.chat_exported_id') #>> '{}')::bigint, 0)
                                   and created_at < sbc.chat_since(); get diagnostics d = row_count;
  return sbc.ok(jsonb_build_object('api_requests', a, 'sessions', b, 'login_attempts', c, 'chat', d));
end $$;

revoke all on all functions in schema sbc from public, anon, authenticated;

insert into sbc.migrations(name) values ('009_social_chat_prefs') on conflict do nothing;
