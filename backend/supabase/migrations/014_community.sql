-- =============================================================================
-- 014_community.sql — ฟีดชุมชน (ต่อจากข่าว) + โพสต์นัดหมายในปฏิทิน + กดใจได้หลายอย่าง
--   ฟีดดึงจากของที่มีอยู่ ไม่มีตารางฟีดแยก (ไม่ซ้ำซ้อน):
--     เพื่อนได้เหรียญ · เพื่อนได้รับคำชม (ไม่โชว์ข้อความ) · โน้ต 24 ชม. · นัดในปฏิทินที่แอดมินดันขึ้นฟีด
--     · วันเกิด / ครบรอบงาน วันนี้ · พนักงานใหม่ 14 วัน
--   ขอบเขต: ทั้งบริษัท หรือ ทีมของฉัน (แผนกเดียวกัน) · ประกาศ HR = ข่าวที่แต้ม 0 (ใช้ระบบข่าวเดิม รูปเก็บ Drive ปักหมุดได้)
--   ฟังก์ชันที่เขียนทับจากไฟล์ก่อน: api.calendar (004), api.note_set (010), sbc.target_ok (012)
-- รันซ้ำได้
-- =============================================================================

-- ── ปฏิทิน: นัดหมาย/กิจกรรมที่แอดมินเพิ่มเอง ─────────────────────────────────────
alter table sbc.calendar add column if not exists id bigint generated always as identity;
alter table sbc.calendar add column if not exists note text;
alter table sbc.calendar add column if not exists time_text text;
alter table sbc.calendar add column if not exists to_feed boolean not null default false;
alter table sbc.calendar add column if not exists created_by text;
alter table sbc.calendar add column if not exists created_at timestamptz not null default now();
create unique index if not exists calendar_id_uq on sbc.calendar (id);
create index if not exists calendar_feed_idx on sbc.calendar (created_at desc) where to_feed;

-- ── id ให้สิ่งที่กดใจได้ ──────────────────────────────────────────────────────────
alter table sbc.notes add column if not exists id bigint generated always as identity;
create unique index if not exists notes_id_uq on sbc.notes (id);
alter table sbc.medal_awards add column if not exists id bigint generated always as identity;
create unique index if not exists medal_awards_id_uq on sbc.medal_awards (id);
create index if not exists medal_awards_feed_idx on sbc.medal_awards (awarded_at desc) where source <> 'backfill';
create index if not exists kudos_recent_idx on sbc.kudos (created_at desc) where deleted_at is null;

alter table sbc.reactions drop constraint if exists reactions_target_type_check;
alter table sbc.reactions add constraint reactions_target_type_check
  check (target_type in ('news', 'note', 'medal', 'kudos', 'calendar'));

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('CAL_SAVE',   'admin', 'บันทึกนัดหมาย/วันในปฏิทิน', 'Calendar item saved',   true),
  ('CAL_DELETE', 'admin', 'ลบวันในปฏิทิน',            'Calendar item deleted', true),
  ('PROFILE_COVER', 'content', 'เปลี่ยนรูปปกโปรไฟล์',     'Profile cover changed', true)
on conflict (code) do nothing;

-- ── สิ่งที่กดใจได้ ────────────────────────────────────────────────────────────────
create or replace function sbc.target_ok(p_type text, p_id bigint)
returns boolean language sql stable set search_path = pg_catalog, sbc as $$
  select case p_type
    when 'news'     then exists (select 1 from sbc.news where id = p_id and status = 'active' and publish_at <= now())
    when 'note'     then exists (select 1 from sbc.notes where id = p_id and expires_at > now())
    when 'medal'    then exists (select 1 from sbc.medal_awards where id = p_id and source <> 'backfill')
    when 'kudos'    then exists (select 1 from sbc.kudos where id = p_id and deleted_at is null)
    when 'calendar' then exists (select 1 from sbc.calendar where id = p_id and to_feed)
    else false end;
$$;

-- โน้ตใหม่ = id ใหม่ (กดใจของโน้ตเก่าไม่ติดมา)
create or replace function api.note_set(p_token text, p_body text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_body text := btrim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g')); v_old bigint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if char_length(v_body) > 60 then return sbc.err('E_NOTE_LONG'); end if;
  delete from sbc.reactions r where r.target_type = 'note'
     and not exists (select 1 from sbc.notes n where n.id = r.target_id and n.expires_at > now() - interval '1 day');
  delete from sbc.notes where expires_at < now() - interval '1 day';
  select id into v_old from sbc.notes where emp_id = v_emp;
  if v_old is not null then delete from sbc.reactions where target_type = 'note' and target_id = v_old; end if;
  delete from sbc.notes where emp_id = v_emp;
  if v_body = '' then
    if v_old is not null then perform sbc.log_event(v_emp, 'NOTE_CLEAR'); end if;
    return sbc.ok(jsonb_build_object('note', null));
  end if;
  insert into sbc.notes(emp_id, body, created_at, expires_at) values (v_emp, v_body, now(), now() + interval '24 hours');
  perform sbc.log_event(v_emp, 'NOTE_SET', null, null, null, jsonb_build_object('body', v_body));
  return sbc.ok(jsonb_build_object('note', sbc.note_of(v_emp)));
end $$;

-- ปฏิทินผู้ใช้ (เพิ่ม id / เวลา / โน้ต)
create or replace function api.calendar(p_token text, p_from date, p_to date)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then return sbc.err('E_INVALID'); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'day', c.day, 'kind', c.kind, 'label_th', c.label_th, 'label_en', c.label_en, 'color', c.color,
      'time', c.time_text, 'note', c.note) order by c.day, c.time_text nulls first)
    from sbc.calendar c where c.day between p_from and p_to and c.kind <> 'weekend'), '[]'::jsonb)));
end $$;

-- ── ฟีดชุมชน ─────────────────────────────────────────────────────────────────────
-- p_scope: all | team · p_before: เวลาของรายการสุดท้ายที่โหลดแล้ว (โหลดต่อ) · คืน today = นัดวันนี้ (เฉพาะหน้าแรก)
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
             'body', n.body, 'social', sbc.reaction_summary('note', n.id, v_emp)) as x
      from sbc.notes n join ok_emp e on e.emp_id = n.emp_id
     where n.expires_at > now() and n.created_at < v_before
     order by n.created_at desc limit v_lim),
  cal as (
    select c.created_at as at, jsonb_build_object('type', 'calendar', 'id', c.id, 'at', c.created_at, 'day', c.day, 'kind', c.kind,
             'label_th', c.label_th, 'label_en', c.label_en, 'time', c.time_text, 'note', c.note, 'color', c.color,
             'by', (select sbc.person_card(b) from sbc.employees b where b.emp_id = c.created_by),
             'social', sbc.reaction_summary('calendar', c.id, v_emp)) as x
      from sbc.calendar c
     where c.to_feed and c.created_at < v_before and c.created_at > now() - interval '60 days'
     order by c.created_at desc limit v_lim),
  celeb as (
    -- วันเกิด / ครบรอบงาน วันนี้ (เวลา = เที่ยงคืนวันนี้) · คนใหม่ (เวลา = วันเริ่มงาน)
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
           union all select * from celeb where at < v_before)
  select coalesce(jsonb_agg(x order by at desc), '[]'::jsonb) into v_items
    from (select * from allx order by at desc limit v_lim) t;

  return sbc.ok(jsonb_build_object(
    'items', v_items,
    'more', jsonb_array_length(v_items) >= v_lim,
    'today', case when p_before is null then coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind,
                 'label_th', c.label_th, 'label_en', c.label_en, 'time', c.time_text, 'note', c.note) order by c.time_text nulls first)
               from sbc.calendar c where c.day = v_today and c.kind <> 'weekend'), '[]'::jsonb) end));
end $$;

-- ── แอดมิน: ปฏิทิน ────────────────────────────────────────────────────────────────
create or replace function api.adm_calendar(p_token text, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_adm text;
begin
  v_adm := sbc.admin_emp(p_token, 'news.manage');
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then return sbc.err('E_INVALID'); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'day', c.day, 'kind', c.kind, 'label_th', c.label_th, 'label_en', c.label_en, 'color', c.color,
      'time', c.time_text, 'note', c.note, 'to_feed', c.to_feed, 'created_at', c.created_at,
      'by', (select sbc.display_name(b) from sbc.employees b where b.emp_id = c.created_by)) order by c.day, c.time_text nulls first)
    from sbc.calendar c where c.day between p_from and p_to and c.kind <> 'weekend'), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_calendar_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; v_id bigint := nullif(p_data->>'id', '')::bigint; v_day date; v_kind text; v_label text; c sbc.calendar%rowtype; v_new boolean;
begin
  v_adm := sbc.admin_emp(p_token, 'news.manage');
  v_day := sbc.parse_date(p_data->>'day');
  v_kind := case when p_data->>'kind' in ('holiday', 'event') then p_data->>'kind' else 'event' end;
  v_label := left(btrim(coalesce(p_data->>'label_th', '')), 120);
  if v_day is null or v_label = '' then return sbc.err('E_INVALID'); end if;
  v_new := v_id is null;
  if v_new then
    insert into sbc.calendar(day, kind, label_th, created_by) values (v_day, v_kind, v_label, v_adm)
    on conflict (day, kind, label_th) do nothing returning id into v_id;
    if v_id is null then return sbc.err('E_DUPLICATE'); end if;
  elsif not exists (select 1 from sbc.calendar where id = v_id) then return sbc.err('E_NOT_FOUND');
  end if;
  update sbc.calendar set day = v_day, kind = v_kind, label_th = v_label,
    label_en = left(nullif(btrim(p_data->>'label_en'), ''), 120),
    note = left(nullif(btrim(p_data->>'note'), ''), 500),
    time_text = left(nullif(btrim(p_data->>'time'), ''), 40),
    color = case when coalesce(p_data->>'color', '') ~ '^#[0-9a-fA-F]{6}$' then p_data->>'color' end,
    to_feed = coalesce((p_data->>'to_feed')::boolean, false),
    -- เพิ่งเปิด "ดันขึ้นฟีด" → ขึ้นบนสุดของฟีดตอนนี้
    created_at = case when coalesce((p_data->>'to_feed')::boolean, false) and not to_feed then now() else created_at end
  where id = v_id returning * into c;
  perform sbc.log_event(null, 'CAL_SAVE', 'calendar', v_id::text, null,
    jsonb_build_object('day', c.day, 'kind', c.kind, 'label', c.label_th, 'time', c.time_text, 'to_feed', c.to_feed, 'new', v_new), v_adm, 'admin');
  return sbc.ok(jsonb_build_object('id', v_id));
exception
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when unique_violation then return sbc.err('E_DUPLICATE');
  when invalid_text_representation then return sbc.err('E_INVALID');
end $$;

create or replace function api.adm_calendar_delete(p_token text, p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; c sbc.calendar%rowtype;
begin
  v_adm := sbc.admin_emp(p_token, 'news.manage');
  delete from sbc.calendar where id = p_id returning * into c;
  if c.id is null then return sbc.err('E_NOT_FOUND'); end if;
  delete from sbc.reactions where target_type = 'calendar' and target_id = p_id;
  perform sbc.log_event(null, 'CAL_DELETE', 'calendar', p_id::text, null,
    jsonb_build_object('day', c.day, 'kind', c.kind, 'label', c.label_th), v_adm, 'admin');
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── รูปปกโปรไฟล์: เลือกภาพในแอป (อัปโหลดเองไปทาง Apps Script kind 'cover') ─────────────
create or replace function api.profile_cover_set(p_token text, p_preset text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_p text := btrim(coalesce(p_preset, ''));
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if v_p <> '' and v_p !~ '^[a-z][a-z0-9-]{1,30}$' then return sbc.err('E_INVALID'); end if;
  update sbc.employees set extra = case when v_p = '' then coalesce(extra, '{}'::jsonb) - 'cover'
                                        else jsonb_set(coalesce(extra, '{}'::jsonb), '{cover}', to_jsonb('app:' || v_p)) end,
         updated_at = now()
   where emp_id = v_emp;
  perform sbc.log_event(v_emp, 'PROFILE_COVER', 'preset', nullif(v_p, ''), null, jsonb_build_object('preset', nullif(v_p, '')));
  return sbc.ok(jsonb_build_object('cover', (select sbc.cover_of(e) from sbc.employees e where e.emp_id = v_emp)));
end $$;

insert into sbc.migrations(name) values ('014_community') on conflict do nothing;
