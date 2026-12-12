-- =============================================================================
-- 024_feed_notes_status.sql — รอบ 5A: ฟีดกิจกรรมรวม · โน้ตเรียงตามความสนิท · สถานะอีโมจิข้างชื่อ
-- -----------------------------------------------------------------------------
--   สถานะอีโมจิ (🏠 WFH, 🌴 ลาพักร้อน, 🎯 โฟกัส ...) ผูกกับโน้ต: ตั้งพร้อมโน้ต อยู่ 1/3/7 วัน หมดแล้วหายเอง
--     โน้ตมีแค่สถานะไม่มีข้อความได้ · แสดงข้างชื่อทุกที่ที่ใช้ person_card / ทีม / สมุดรายชื่อ
--   โน้ต: เรียงตาม "ความสนิท" = เคยแชทส่วนตัว + ข้อความล่าสุด + ชื่นชมกันไปมา + แผนกเดียวกัน แล้วตามเวลา
--   ฟีดชุมชน: เพิ่ม ข่าว · โพลใหม่ · ของรางวัลใหม่ · ดาวเด่นประจำเดือน · ผ่านอบรม (คอร์สที่ไม่มีเหรียญ) + รีแอคชันได้
--   เขียนทับในไฟล์นี้: sbc.note_of · api.note_set (010 · เปลี่ยนพารามิเตอร์) · api.notes_feed (010)
--                     sbc.person_card (016) · api.my_team (009) · api.directory (023)
--                     sbc.target_ok (014) · api.community_feed (014)
-- =============================================================================

-- ═══ 1) สถานะอีโมจิในโน้ต ═══════════════════════════════════════════════════════
alter table sbc.notes add column if not exists status text;
alter table sbc.notes drop constraint if exists notes_body_check;
alter table sbc.notes add constraint notes_body_check check (char_length(body) between 0 and 60);
alter table sbc.notes drop constraint if exists notes_status_chk;
alter table sbc.notes add constraint notes_status_chk
  check (status is null or status in ('wfh', 'leave', 'focus', 'meeting', 'onsite', 'travel', 'sick', 'busy'));
alter table sbc.notes drop constraint if exists notes_content_chk;
alter table sbc.notes add constraint notes_content_chk check (char_length(body) > 0 or status is not null);

insert into sbc.messages(code, th, en) values
  ('E_NOTE_EMPTY', 'ใส่ข้อความหรือเลือกสถานะอย่างน้อย 1 อย่าง', 'Write something or pick a status')
on conflict (code) do update set th = excluded.th, en = excluded.en;

create or replace function sbc.status_of(p_emp text)
returns text language sql stable set search_path = pg_catalog, sbc as $$
  select n.status from sbc.notes n where n.emp_id = p_emp and n.expires_at > now()
$$;

create or replace function sbc.note_of(p_emp text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('body', n.body, 'status', n.status, 'at', n.created_at, 'expires_at', n.expires_at)
    from sbc.notes n where n.emp_id = p_emp and n.expires_at > now();
$$;

-- ตั้ง / ลบโน้ต: p_status = สถานะอีโมจิ (ว่าง = ไม่มี) · p_days = อยู่กี่วัน (1/3/7) · ข้อความว่าง + ไม่มีสถานะ = ลบ
drop function if exists api.note_set(text, text);
create or replace function api.note_set(p_token text, p_body text, p_status text default null, p_days int default 1)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_body text := btrim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g'));
        v_st text := nullif(btrim(coalesce(p_status, '')), ''); v_days int := case when p_days in (1, 3, 7) then p_days else 1 end;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if char_length(v_body) > 60 then return sbc.err('E_NOTE_LONG'); end if;
  if v_st is not null and v_st not in ('wfh', 'leave', 'focus', 'meeting', 'onsite', 'travel', 'sick', 'busy') then return sbc.err('E_INVALID'); end if;
  delete from sbc.notes where expires_at < now() - interval '1 day';
  if v_body = '' and v_st is null then
    delete from sbc.notes where emp_id = v_emp;
    if found then perform sbc.log_event(v_emp, 'NOTE_CLEAR'); end if;
    return sbc.ok(jsonb_build_object('note', null));
  end if;
  insert into sbc.notes(emp_id, body, status, created_at, expires_at) values (v_emp, v_body, v_st, now(), now() + make_interval(days => v_days))
  on conflict (emp_id) do update set body = excluded.body, status = excluded.status, created_at = excluded.created_at, expires_at = excluded.expires_at;
  perform sbc.log_event(v_emp, 'NOTE_SET', null, null, null, jsonb_build_object('body', v_body, 'status', v_st, 'days', v_days));
  return sbc.ok(jsonb_build_object('note', sbc.note_of(v_emp)));
end $$;

-- การ์ดบุคคล (เขียนทับ 016): + สถานะอีโมจิ
create or replace function sbc.person_card(e sbc.employees)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th, 'nick_en', e.nick_en,
           'avatar', sbc.file_url(e.avatar_file, 128), 'status', sbc.status_of(e.emp_id),
           'frame', jsonb_build_object('tier', sbc.frame_tier(e), 'legendary', sbc.has_legendary(e.emp_id)))
$$;

-- ทีมของฉัน (เขียนทับ 009): + สถานะอีโมจิ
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
                'presence', sbc.presence_of(e.emp_id), 'me', e.emp_id = v_emp, 'status', sbc.status_of(e.emp_id),
                'order', case sbc.presence_of(e.emp_id) when 'online' then 1 when 'away' then 2 else 3 end) x
         from sbc.employees e left join sbc.positions p on p.id = e.position_id
        where e.status = 'active' and e.dept_id is not distinct from v_dept and v_dept is not null) t), '[]'::jsonb)));
end $$;

-- สมุดรายชื่อ (เขียนทับ 023): + สถานะอีโมจิ
create or replace function api.directory(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
begin
  if sbc.session_emp(p_token) is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('depts', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name_th', d.name_th, 'name_en', d.name_en,
      'members', (select jsonb_agg(jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th, 'nick_en', e.nick_en,
                     'pos_th', p.name_th, 'pos_en', p.name_en, 'avatar', sbc.file_url(e.avatar_file, 96), 'presence', sbc.presence_of(e.emp_id),
                     'level', sbc.frame_position(e), 'status', sbc.status_of(e.emp_id))
                     || case when (e.extra->'prefs'->>'show_contact')::boolean is true
                             then jsonb_strip_nulls(jsonb_build_object('phone', nullif(btrim(e.phone), ''), 'email', nullif(btrim(e.email), ''))) else '{}'::jsonb end
                   order by sbc.frame_position(e) desc, p.name_th nulls last, e.first_th)
                  from sbc.employees e left join sbc.positions p on p.id = e.position_id
                 where e.status = 'active' and e.dept_id is not distinct from d.id)) order by d.sort, d.name_th)
    from (select id, name_th, name_en, sort from sbc.departments where active
          union all select null, 'ไม่ระบุแผนก', 'No department', 32767 where exists (select 1 from sbc.employees where status = 'active' and dept_id is null)) d
    where exists (select 1 from sbc.employees e where e.status = 'active' and e.dept_id is not distinct from d.id)), '[]'::jsonb)));
end $$;

-- ═══ 2) โน้ตเรียงตามความสนิท ═════════════════════════════════════════════════════
-- คะแนน = เคยมีห้องแชทส่วนตัว 10 + ข้อความในห้องนั้นที่ยังเก็บอยู่ (สูงสุด 20) + ชื่นชมกันไปมา 90 วัน ×4 + แผนกเดียวกัน 3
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
                'presence', sbc.presence_of(e.emp_id), 'body', n.body, 'status', n.status, 'at', n.created_at,
                'same_dept', e.dept_id is not distinct from v_dept,
                'score', (case when exists (select 1 from sbc.chat_reads r where r.emp_id = v_emp
                                             and r.room in ('dm:' || v_emp || ':' || e.emp_id, 'dm:' || e.emp_id || ':' || v_emp)) then 10 else 0 end)
                       + least((select count(*) from sbc.chat_messages m
                                 where m.room in ('dm:' || v_emp || ':' || e.emp_id, 'dm:' || e.emp_id || ':' || v_emp)), 20)::int
                       + 4 * (select count(*) from sbc.kudos k where k.deleted_at is null and k.created_at > now() - interval '90 days'
                                and ((k.from_emp = v_emp and k.to_emp = e.emp_id) or (k.from_emp = e.emp_id and k.to_emp = v_emp)))::int
                       + case when e.dept_id is not distinct from v_dept then 3 else 0 end) x
         from sbc.notes n join sbc.employees e on e.emp_id = n.emp_id
        where n.expires_at > now() and e.status = 'active' and e.emp_id <> v_emp
        order by n.created_at desc
        limit 300) t), '[]'::jsonb)
    ));
end $$;

-- ═══ 3) ฟีดชุมชน: เพิ่มข่าว / โพล / ของรางวัล / ดาวเด่น / ผ่านอบรม ═════════════════════
alter table sbc.reactions drop constraint if exists reactions_target_type_check;
alter table sbc.reactions add constraint reactions_target_type_check
  check (target_type in ('news', 'note', 'medal', 'kudos', 'calendar', 'poll', 'reward', 'star', 'cert'));

create or replace function sbc.target_ok(p_type text, p_id bigint)
returns boolean language sql stable set search_path = pg_catalog, sbc as $$
  select case p_type
    when 'news'     then exists (select 1 from sbc.news where id = p_id and status = 'active' and publish_at <= now())
    when 'note'     then exists (select 1 from sbc.notes where id = p_id and expires_at > now())
    when 'medal'    then exists (select 1 from sbc.medal_awards where id = p_id and source <> 'backfill')
    when 'kudos'    then exists (select 1 from sbc.kudos where id = p_id and deleted_at is null)
    when 'calendar' then exists (select 1 from sbc.calendar where id = p_id and to_feed)
    when 'poll'     then exists (select 1 from sbc.polls where id = p_id and status in ('active', 'closed'))
    when 'reward'   then exists (select 1 from sbc.rewards where id = p_id and status = 'active')
    when 'star'     then exists (select 1 from sbc.monthly_stars where to_char(month, 'YYYYMM')::bigint * 10 + rank = p_id)
    when 'cert'     then exists (select 1 from sbc.certificates where id = p_id and status = 'approved')
    else false end;
$$;

create or replace function api.community_feed(p_token text, p_scope text default 'all', p_before timestamptz default null, p_limit int default 20)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint; v_team boolean := p_scope = 'team'; v_lim int := least(greatest(coalesce(p_limit, 20), 1), 40);
        v_today date := sbc.today_th(); v_before timestamptz := coalesce(p_before, now() + interval '1 day');
        v_items jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;

  with
  ok_emp as (select e.* from sbc.employees e where e.status = 'active' and (not v_team or e.dept_id is not distinct from v_dept)),
  medal as (
    select a.awarded_at as at, jsonb_build_object('type', 'medal', 'id', a.id, 'at', a.awarded_at, 'who', sbc.person_card(e), 'me', e.emp_id = v_emp,
             'medal', sbc.medal_json(m), 'social', sbc.reaction_summary('medal', a.id, v_emp)) as x
      from sbc.medal_awards a join sbc.medals m on m.id = a.medal_id join ok_emp e on e.emp_id = a.emp_id
     where a.source <> 'backfill' and a.awarded_at < v_before and a.awarded_at > now() - interval '60 days'
     order by a.awarded_at desc limit v_lim),
  kudo as (
    select k.created_at as at, jsonb_build_object('type', 'kudos', 'id', k.id, 'at', k.created_at, 'who', sbc.person_card(e), 'me', e.emp_id = v_emp,
             'from', sbc.person_card(f), 'social', sbc.reaction_summary('kudos', k.id, v_emp)) as x
      from sbc.kudos k join ok_emp e on e.emp_id = k.to_emp join sbc.employees f on f.emp_id = k.from_emp
     where k.deleted_at is null and k.created_at < v_before and k.created_at > now() - interval '60 days'
     order by k.created_at desc limit v_lim),
  note as (
    select n.created_at as at, jsonb_build_object('type', 'note', 'id', n.id, 'at', n.created_at, 'who', sbc.person_card(e), 'me', e.emp_id = v_emp,
             'body', n.body, 'status', n.status, 'social', sbc.reaction_summary('note', n.id, v_emp)) as x
      from sbc.notes n join ok_emp e on e.emp_id = n.emp_id
     -- โน้ตขึ้นฟีดเฉพาะแท็บ "ทีมของฉัน" (ทั้งบริษัทอาจมีหลายร้อยคน — ดูได้ที่แถบโน้ตด้านบนแทน)
     where v_team and n.expires_at > now() and n.created_at < v_before and char_length(n.body) > 0
     order by n.created_at desc limit v_lim),
  cal as (
    select c.created_at as at, jsonb_build_object('type', 'calendar', 'id', c.id, 'at', c.created_at, 'day', c.day, 'kind', c.kind,
             'label_th', c.label_th, 'label_en', c.label_en, 'time', c.time_text, 'note', c.note, 'color', c.color,
             'by', (select sbc.person_card(b) from sbc.employees b where b.emp_id = c.created_by),
             'social', sbc.reaction_summary('calendar', c.id, v_emp)) as x
      from sbc.calendar c
     where not v_team and c.to_feed and c.created_at < v_before and c.created_at > now() - interval '60 days'
     order by c.created_at desc limit v_lim),
  -- ข่าว (ทั้งบริษัทเท่านั้น · ปักหมุดแสดงแยกด้านบนหน้าแรก)
  nws as (
    select n.publish_at as at, jsonb_build_object('type', 'news', 'id', n.id, 'at', n.publish_at, 'title', n.title, 'title_en', n.title_en,
             'body', left(n.body, 400), 'body_en', left(n.body_en, 400), 'image', sbc.file_url(n.image_file, 1200), 'points', n.points,
             'requires_ack', n.requires_ack, 'read', exists (select 1 from sbc.news_reads r where r.emp_id = v_emp and r.news_id = n.id),
             'author', (select jsonb_build_object('name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96)) from sbc.employees e where e.emp_id = n.created_by),
             'social', sbc.reaction_summary('news', n.id, v_emp)) as x
      from sbc.news n
     where not v_team and n.status = 'active' and not n.pinned and n.publish_at <= now() and n.publish_at < v_before
       and (n.expire_at is null or n.expire_at > now()) and n.publish_at > now() - interval '90 days'
     order by n.publish_at desc limit v_lim),
  -- โพลใหม่ (เห็นเฉพาะที่มีสิทธิ์ตอบ)
  pol as (
    select p.created_at as at, jsonb_build_object('type', 'poll', 'id', p.id, 'at', p.created_at, 'question', p.question, 'question_en', p.question_en,
             'points', p.points, 'team', p.dept_id is not null,
             'open', p.status = 'active' and (p.closes_at is null or p.closes_at > now()),
             'voted', exists (select 1 from sbc.poll_votes v where v.poll_id = p.id and v.emp_id = v_emp),
             'total', (select count(*) from sbc.poll_votes v where v.poll_id = p.id),
             'social', sbc.reaction_summary('poll', p.id, v_emp)) as x
      from sbc.polls p
     where p.status in ('active', 'closed') and (p.dept_id is null or p.dept_id = v_dept) and (not v_team or p.dept_id = v_dept)
       and p.created_at < v_before and p.created_at > now() - interval '60 days'
     order by p.created_at desc limit v_lim),
  -- ของรางวัลใหม่
  rwd as (
    select r.created_at as at, jsonb_build_object('type', 'reward', 'id', r.id, 'at', r.created_at, 'name', r.name, 'name_en', r.name_en,
             'cost', r.cost, 'stock', r.stock, 'image', sbc.file_url(r.image_file, 600),
             'social', sbc.reaction_summary('reward', r.id, v_emp)) as x
      from sbc.rewards r
     where not v_team and r.status = 'active' and r.created_at < v_before and r.created_at > now() - interval '30 days'
     order by r.created_at desc limit v_lim),
  -- ดาวเด่นประจำเดือน (1 การ์ดต่อเดือน)
  str as (
    select max(s.created_at) as at, jsonb_build_object('type', 'star', 'id', to_char(s.month, 'YYYYMM')::bigint * 10 + 1, 'at', max(s.created_at), 'month', s.month,
             'items', jsonb_agg(jsonb_build_object('rank', s.rank, 'points', s.points, 'who', sbc.person_card(e)) order by s.rank),
             'social', sbc.reaction_summary('star', to_char(s.month, 'YYYYMM')::bigint * 10 + 1, v_emp)) as x
      from sbc.monthly_stars s join ok_emp e on e.emp_id = s.emp_id
     where s.created_at > now() - interval '45 days'
     group by s.month having max(s.created_at) < v_before),
  -- ผ่านอบรม (เฉพาะคอร์สที่ไม่มีเหรียญ — มีเหรียญจะขึ้นเป็นการ์ดเหรียญอยู่แล้ว)
  crt as (
    select c.reviewed_at as at, jsonb_build_object('type', 'cert', 'id', c.id, 'at', c.reviewed_at, 'who', sbc.person_card(e), 'me', e.emp_id = v_emp,
             'training', t.title, 'training_en', t.title_en, 'provider', t.provider,
             'social', sbc.reaction_summary('cert', c.id, v_emp)) as x
      from sbc.certificates c join sbc.trainings t on t.id = c.training_id join ok_emp e on e.emp_id = c.emp_id
     where c.status = 'approved' and t.medal_id is null and c.reviewed_at < v_before and c.reviewed_at > now() - interval '60 days'
     order by c.reviewed_at desc limit v_lim),
  celeb as (
    select (v_today::timestamp at time zone 'Asia/Bangkok') as at,
           jsonb_build_object('type', 'birthday', 'id', 0, 'at', (v_today::timestamp at time zone 'Asia/Bangkok'), 'who', sbc.person_card(e), 'me', e.emp_id = v_emp) as x
      from ok_emp e where sbc.birthday_visible(e) and to_char(e.birth_date, 'MM-DD') = to_char(v_today, 'MM-DD')
    union all
    select (v_today::timestamp at time zone 'Asia/Bangkok'),
           jsonb_build_object('type', 'anniversary', 'id', 0, 'at', (v_today::timestamp at time zone 'Asia/Bangkok'), 'who', sbc.person_card(e), 'me', e.emp_id = v_emp,
                              'years', extract(year from age(v_today, e.start_date))::int)
      from ok_emp e where e.start_date is not null and to_char(e.start_date, 'MM-DD') = to_char(v_today, 'MM-DD')
       and extract(year from age(v_today, e.start_date)) >= 1
    union all
    select (e.start_date::timestamp at time zone 'Asia/Bangkok') + interval '8 hours',
           jsonb_build_object('type', 'newcomer', 'id', 0, 'at', (e.start_date::timestamp at time zone 'Asia/Bangkok') + interval '8 hours',
                              'who', sbc.person_card(e), 'me', e.emp_id = v_emp, 'start_date', e.start_date)
      from ok_emp e where e.start_date between v_today - 14 and v_today),
  allx as (select * from medal union all select * from kudo union all select * from note union all select * from cal
           union all select * from nws union all select * from pol union all select * from rwd union all select * from str
           union all select * from crt union all select * from celeb where at < v_before)
  select coalesce(jsonb_agg(x order by at desc), '[]'::jsonb) into v_items
    from (select * from allx order by at desc limit v_lim) t;

  return sbc.ok(jsonb_build_object(
    'items', v_items,
    'more', jsonb_array_length(v_items) >= v_lim,
    'pinned', case when p_before is null and not v_team then coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'title_en', n.title_en,
                 'body', left(n.body, 400), 'body_en', left(n.body_en, 400), 'image', sbc.file_url(n.image_file, 1200), 'points', n.points, 'pinned', true,
                 'publish_at', n.publish_at, 'requires_ack', n.requires_ack,
                 'read', exists (select 1 from sbc.news_reads r where r.emp_id = v_emp and r.news_id = n.id),
                 'author', (select jsonb_build_object('name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96)) from sbc.employees e where e.emp_id = n.created_by),
                 'social', sbc.reaction_summary('news', n.id, v_emp)) order by n.publish_at desc)
               from sbc.news n where n.status = 'active' and n.pinned and n.publish_at <= now() and (n.expire_at is null or n.expire_at > now())), '[]'::jsonb) end,
    'today', case when p_before is null then coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind,
                 'label_th', c.label_th, 'label_en', c.label_en, 'time', c.time_text, 'note', c.note) order by c.time_text nulls first)
               from sbc.calendar c where c.day = v_today and c.kind <> 'weekend'), '[]'::jsonb) end));
end $$;

insert into sbc.migrations(name) values ('024_feed_notes_status') on conflict do nothing;
