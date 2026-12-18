-- =============================================================================
-- 068_notes_chat_v3.sql — Phase 5 (ข้อ 6 + ข้อ 14): Note ยาว+สี Two-Tone+เพลง YouTube & Chat v3
-- -----------------------------------------------------------------------------
--   ข้อ 6 (Notes v2):
--     - ขยายความยาวโน้ตจาก 60 → 300 ตัวอักษร
--     - เพิ่มคอลัมน์ bg (สี/Two-Tone) และ music (jsonb: yt_id, title, start, dur)
--     - drop api.note_set(text,text,text,int) ตัวเก่า แล้วสร้างแบบ 6 พารามิเตอร์
--   ข้อ 14 (Chat v3):
--     - chat_themes.bg_file: ภาพพื้นหลังแชทที่อัปโหลดร่วมกันทั้งห้อง (1 ห้อง 1 ไฟล์ เขียนทับไฟล์เดิม)
--     - chat_messages.edited_at / deleted_at: แก้ไขข้อความ & ยกเลิกข้อความ (Unsend)
--     - api.chat_bg_set · api.chat_edit · api.chat_unsend · อัปเดต api.chat_messages ส่ง bg + updates
-- =============================================================================

-- ═══ 1) ข้อ 6: Notes v2 (300 ตัวอักษร + สี/Two-Tone + เพลง YouTube) ═══════════════
alter table sbc.notes add column if not exists bg text;
alter table sbc.notes add column if not exists music jsonb;

alter table sbc.notes drop constraint if exists notes_body_check;
alter table sbc.notes add constraint notes_body_check check (char_length(body) between 0 and 300);

alter table sbc.notes drop constraint if exists notes_bg_chk;
alter table sbc.notes add constraint notes_bg_chk
  check (bg is null or bg in ('mint', 'sunset', 'berry', 'ocean', 'lavender', 'gold', 'navy', 'forest', 'rose', 'cyber'));

alter table sbc.notes drop constraint if exists notes_content_chk;
alter table sbc.notes add constraint notes_content_chk
  check (char_length(body) > 0 or status is not null or music is not null);

update sbc.messages
   set th = 'โน้ตยาวเกิน 300 ตัวอักษร', en = 'Note must be 300 characters or fewer'
 where code = 'E_NOTE_LONG';

create or replace function sbc.note_of(p_emp text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('body', n.body, 'status', n.status, 'bg', n.bg, 'music', n.music,
                            'at', n.created_at, 'expires_at', n.expires_at)
    from sbc.notes n where n.emp_id = p_emp and n.expires_at > now();
$$;

drop function if exists api.note_set(text, text, text, int);
create or replace function api.note_set(p_token text, p_body text, p_status text default null,
                                        p_days int default 1, p_bg text default null, p_music jsonb default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp   text;
  v_body  text := btrim(regexp_replace(coalesce(p_body, ''), E'[ \t]+', ' ', 'g'));
  v_st    text := nullif(btrim(coalesce(p_status, '')), '');
  v_bg    text := nullif(btrim(coalesce(p_bg, '')), '');
  v_days  int  := case when p_days in (1, 3, 7) then p_days else 1 end;
  v_music jsonb := null;
  v_yt    text;
  v_start int;
  v_dur   int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if char_length(v_body) > 300 then return sbc.err('E_NOTE_LONG'); end if;
  if v_st is not null and v_st not in ('wfh', 'leave', 'focus', 'meeting', 'onsite', 'travel', 'sick', 'busy') then
    return sbc.err('E_INVALID');
  end if;
  if v_bg is not null and v_bg not in ('mint', 'sunset', 'berry', 'ocean', 'lavender', 'gold', 'navy', 'forest', 'rose', 'cyber') then
    return sbc.err('E_INVALID');
  end if;
  if p_music is not null and jsonb_typeof(p_music) = 'object' then
    v_yt := btrim(coalesce(p_music->>'yt_id', ''));
    if v_yt <> '' then
      if v_yt !~ '^[A-Za-z0-9_-]{11}$' then return sbc.err('E_INVALID'); end if;
      v_start := least(36000, greatest(0, coalesce((p_music->>'start')::int, 0)));
      v_dur   := least(60, greatest(5, coalesce((p_music->>'dur')::int, 30)));
      v_music := jsonb_build_object(
        'yt_id', v_yt,
        'title', left(btrim(coalesce(p_music->>'title', 'YouTube')), 80),
        'start', v_start,
        'dur',   v_dur
      );
    end if;
  end if;

  delete from sbc.notes where expires_at < now() - interval '1 day';
  if v_body = '' and v_st is null and v_music is null then
    delete from sbc.notes where emp_id = v_emp;
    if found then perform sbc.log_event(v_emp, 'NOTE_CLEAR'); end if;
    return sbc.ok(jsonb_build_object('note', null));
  end if;

  insert into sbc.notes(emp_id, body, status, bg, music, created_at, expires_at)
  values (v_emp, v_body, v_st, v_bg, v_music, now(), now() + make_interval(days => v_days))
  on conflict (emp_id) do update
    set body = excluded.body, status = excluded.status, bg = excluded.bg, music = excluded.music,
        created_at = excluded.created_at, expires_at = excluded.expires_at;
  perform sbc.log_event(v_emp, 'NOTE_SET', null, null, null,
                        jsonb_build_object('body', left(v_body, 120), 'status', v_st, 'bg', v_bg, 'has_music', v_music is not null, 'days', v_days));
  return sbc.ok(jsonb_build_object('note', sbc.note_of(v_emp)));
end $$;

create or replace function api.notes_feed(p_token text, p_limit int default 30)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object(
    'mine', sbc.note_of(v_emp),
    'total', (select count(*) from sbc.notes n join sbc.employees e on e.emp_id = n.emp_id
               where n.expires_at > now() and e.status = 'active' and e.emp_id <> v_emp),
    'items', coalesce((select jsonb_agg(x order by (x->>'score')::int desc, x->>'at' desc) from (
       select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th, 'avatar', sbc.file_url(e.avatar_file, 128),
                'presence', sbc.presence_of(e.emp_id), 'body', n.body, 'status', n.status, 'bg', n.bg, 'music', n.music, 'at', n.created_at,
                'same_dept', e.dept_id is not distinct from v_dept,
                'score', (case when exists (select 1 from sbc.chat_reads r where r.emp_id = v_emp
                                             and r.room in ('dm:' || v_emp || ':' || e.emp_id, 'dm:' || e.emp_id || ':' || v_emp)) then 10 else 0 end)
                       + least((select count(*) from sbc.chat_messages m
                                 where m.room in ('dm:' || v_emp || ':' || e.emp_id, 'dm:' || e.emp_id || ':' || v_emp)), 20)::int
                       + least((select count(*) from sbc.kudos k
                                 where k.deleted_at is null and k.created_at > now() - interval '90 days'
                                   and ((k.from_emp = v_emp and k.to_emp = e.emp_id) or (k.from_emp = e.emp_id and k.to_emp = v_emp))), 10)::int * 4
                       + case when e.dept_id is not distinct from v_dept then 3 else 0 end) x
         from sbc.notes n join sbc.employees e on e.emp_id = n.emp_id
        where n.expires_at > now() and e.status = 'active' and e.emp_id <> v_emp
        order by 1 limit least(greatest(coalesce(p_limit, 30), 1), 300)) t), '[]'::jsonb)));
end $$;

-- ═══ 2) ข้อ 14: Chat v3 (ภาพพื้นหลังอัปโหลดร่วมกัน + Unsend + Edit) ═══════════════
alter table sbc.chat_themes add column if not exists bg_file text;
alter table sbc.chat_messages add column if not exists edited_at timestamptz;
alter table sbc.chat_messages add column if not exists deleted_at timestamptz;

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('CHAT_BG',     'content', 'เปลี่ยนภาพพื้นหลังแชท', 'Changed chat wallpaper', false),
  ('CHAT_EDIT',   'content', 'แก้ไขข้อความแชท',       'Edited chat message',    false),
  ('CHAT_UNSEND', 'content', 'ยกเลิกข้อความแชท',      'Unsent chat message',    false)
on conflict (code) do nothing;

-- ตั้ง/ลบภาพพื้นหลังแชท (เห็นเหมือนกันทั้งห้อง · ห้องแผนกต้องไม่ใช่ role user)
create or replace function api.chat_bg_set(p_token text, p_room text, p_file_id text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_name text; v_file text := nullif(btrim(coalesce(p_file_id, '')), '');
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.chat_can(v_emp, p_room) then return sbc.err('E_CHAT_ROOM'); end if;
  if p_room like 'dept:%' and coalesce((select role from sbc.employees where emp_id = v_emp), 'user') = 'user' then
    return sbc.err('E_FORBIDDEN');
  end if;
  if v_file is not null and not exists (select 1 from sbc.files f where f.file_id = v_file and f.kind = 'chatbg') then
    return sbc.err('E_INVALID');
  end if;
  insert into sbc.chat_themes(room, theme, bg_file, set_by, set_at) values (p_room, 0, v_file, v_emp, now())
  on conflict (room) do update set bg_file = excluded.bg_file, set_by = excluded.set_by, set_at = now();
  v_name := (select coalesce(e.nick_th, e.first_th, sbc.display_name(e)) from sbc.employees e where e.emp_id = v_emp);
  perform sbc.pet_line(p_room, v_emp,
    case when v_file is not null then '🖼️ ' || v_name || ' เปลี่ยนภาพพื้นหลังห้องแชท' else '🖼️ ' || v_name || ' ลบภาพพื้นหลังห้องแชท' end,
    jsonb_build_object('ev', 'chat_bg', 'has_bg', v_file is not null, 'name', v_name));
  perform sbc.log_event(v_emp, 'CHAT_BG', 'chat_room', p_room, null, jsonb_build_object('has_bg', v_file is not null), null, 'app');
  return sbc.ok(jsonb_build_object('bg', sbc.file_url(v_file, 1400)));
end $$;

-- ยกเลิกข้อความ (Unsend) — เฉพาะเจ้าของข้อความ
create or replace function api.chat_unsend(p_token text, p_msg_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; m sbc.chat_messages%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into m from sbc.chat_messages where id = p_msg_id for update;
  if not found or m.sender <> v_emp or m.kind <> 'text' then return sbc.err('E_NOT_FOUND'); end if;
  if not sbc.chat_can(v_emp, m.room) then return sbc.err('E_CHAT_ROOM'); end if;
  if m.deleted_at is not null then return sbc.ok(jsonb_build_object('id', m.id, 'deleted', true)); end if;
  update sbc.chat_messages set deleted_at = now(), body = '', meta = null, share_id = null where id = m.id;
  perform sbc.log_event(v_emp, 'CHAT_UNSEND', 'chat_room', m.room, null, jsonb_build_object('msg_id', m.id), null, 'app');
  return sbc.ok(jsonb_build_object('id', m.id, 'deleted', true));
end $$;

-- แก้ไขข้อความ — เฉพาะข้อความ text ของตัวเองที่ยังไม่ถูกลบ (ไม่รวมสติกเกอร์/การ์ดแชร์)
create or replace function api.chat_edit(p_token text, p_msg_id bigint, p_body text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; m sbc.chat_messages%rowtype; v_body text := btrim(coalesce(p_body, ''));
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if v_body = '' then return sbc.err('E_INVALID'); end if;
  if char_length(v_body) > 1000 then return sbc.err('E_TOO_LONG'); end if;
  select * into m from sbc.chat_messages where id = p_msg_id for update;
  if not found or m.sender <> v_emp or m.kind <> 'text' or m.deleted_at is not null
     or m.share_id is not null or (m.meta->>'sticker') is not null then
    return sbc.err('E_NOT_FOUND');
  end if;
  if not sbc.chat_can(v_emp, m.room) then return sbc.err('E_CHAT_ROOM'); end if;
  update sbc.chat_messages set body = v_body, edited_at = now() where id = m.id;
  perform sbc.log_event(v_emp, 'CHAT_EDIT', 'chat_room', m.room, null, jsonb_build_object('msg_id', m.id), null, 'app');
  return sbc.ok(jsonb_build_object('id', m.id, 'body', v_body, 'edited_at', now()));
end $$;

-- อัปเดต api.chat_messages (เขียนทับ 043): + bg (URL ภาพพื้นหลัง) + edited_at/deleted + updates สำหรับข้อความที่ถูกแก้/ลบ
create or replace function api.chat_messages(p_token text, p_room text, p_after_id bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_max bigint; v_today date := sbc.today_th(); v_mine bigint; v_other text; v_seen jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.chat_can(v_emp, p_room) then return sbc.err('E_CHAT_ROOM'); end if;
  select max(id) into v_max from sbc.chat_messages where room = p_room;
  if v_max is not null and v_max > coalesce((select last_read_id from sbc.chat_reads where emp_id = v_emp and room = p_room), 0) then
    insert into sbc.chat_reads(emp_id, room, last_read_id, read_at) values (v_emp, p_room, v_max, now())
    on conflict (emp_id, room) do update set last_read_id = greatest(sbc.chat_reads.last_read_id, excluded.last_read_id), read_at = now();
  end if;
  select max(id) into v_mine from sbc.chat_messages where room = p_room and sender = v_emp and kind = 'text' and deleted_at is null and created_at > sbc.chat_since();
  if p_room like 'dm:%' then
    v_other := case when split_part(p_room, ':', 2) = v_emp then split_part(p_room, ':', 3) else split_part(p_room, ':', 2) end;
    v_seen := (select jsonb_build_object('upto', r.last_read_id, 'at', r.read_at) from sbc.chat_reads r where r.emp_id = v_other and r.room = p_room);
  elsif v_mine is not null then
    v_seen := jsonb_build_object('msg', v_mine, 'count', (select count(*) from sbc.chat_reads r join sbc.employees e on e.emp_id = r.emp_id and e.status = 'active'
                                                          where r.room = p_room and r.emp_id <> v_emp and r.last_read_id >= v_mine));
  end if;
  return sbc.ok(jsonb_build_object(
    'theme', coalesce((select theme from sbc.chat_themes where room = p_room), 0),
    'bg', (select sbc.file_url(bg_file, 1400) from sbc.chat_themes where room = p_room),
    'typing', coalesce((select jsonb_agg(coalesce(e.nick_th, e.first_th, sbc.display_name(e)) order by t.at) from sbc.chat_typing t join sbc.employees e on e.emp_id = t.emp_id
                         where t.room = p_room and t.emp_id <> v_emp and t.at > now() - interval '6 seconds'), '[]'::jsonb),
    'seen', v_seen,
    'updates', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'body', case when u.deleted_at is not null then '' else u.body end,
                  'edited_at', u.edited_at, 'deleted', u.deleted_at is not null))
                from sbc.chat_messages u
               where u.room = p_room and u.created_at > sbc.chat_since()
                 and (u.edited_at is not null or u.deleted_at is not null)
                 and (p_after_id is not null and u.id <= p_after_id)), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(x order by (x->>'id')::bigint) from (
    select jsonb_build_object('id', m.id, 'kind', m.kind, 'meta', m.meta, 'sender', m.sender, 'name', sbc.display_name(e), 'nick_th', e.nick_th,
             'avatar', sbc.file_url(e.avatar_file, 96), 'body', case when m.deleted_at is not null then '' else m.body end,
             'at', m.created_at, 'me', m.sender = v_emp, 'edited_at', m.edited_at, 'deleted', m.deleted_at is not null,
             'dept_id', e.dept_id, 'dept_code', (select d.code from sbc.departments d where d.id = e.dept_id),
             'share', case when s.id is not null and m.deleted_at is null then jsonb_build_object('id', s.id, 'kind', s.kind, 'ref_id', s.ref_id,
                 'title', case s.kind when 'news' then (select n.title from sbc.news n where n.id = s.ref_id)
                                      else (select mi.title from sbc.missions mi where mi.id = s.ref_id) end,
                 'opened', s.opened_at is not null, 'bonus', s.bonus, 'today', s.day = v_today) end) x
      from sbc.chat_messages m join sbc.employees e on e.emp_id = m.sender
      left join sbc.chat_shares s on s.id = m.share_id
     where m.room = p_room and m.created_at > sbc.chat_since()
       and (p_after_id is null or m.id > p_after_id)
     order by m.id desc limit 100) t), '[]'::jsonb)));
end $$;

insert into sbc.migrations(name) values ('068_notes_chat_v3') on conflict do nothing;
notify pgrst, 'reload schema';
