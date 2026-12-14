-- =============================================================================
-- 036_feed_v2.sql — ฟีดแบบเฟซบุ๊ก + อันดับท็อป 3 + แจ้งเตือนทุกคนเมื่อแอดมินอัปเดต + กิจกรรมของฉัน (ผู้ใช้สั่ง 2026-12-14)
-- -----------------------------------------------------------------------------
--   A) ฟีด api.feed(token, scope, mode, before, limit)
--      mode 'new'     : เฉพาะที่ยังไม่เห็น (จำตามบัญชี sbc.feed_seen ล้างเกิน 30 วัน) · คนหลายคนเรื่องเดียวกันวันเดียว (≥3) รวมเป็นการ์ดเดียว
--                       คัดสมดุล: ของแอดมินมาก่อน (+36 ชม.) · คนในทีม/คู่ไฟ (+12 ชม.) · ชนิดเดียวกันติดกันไม่เกิน 2 ใบ · สูงสุด 60 ใบ
--      mode 'history' : ทุกอย่างตามเวลา (รวมที่เห็นแล้ว) แบ่งหน้าเป็นช่วงวัน (การ์ดรวมไม่ขาดกลางหน้า)
--      คำชมไม่ขึ้นฟีดแล้ว (ผู้รับได้แจ้งเตือน · ข้อความอยู่ในโปรไฟล์) · เพิ่มการ์ด ภารกิจใหม่ / อบรมใหม่ / ประกาศ
--      api.feed_seen(token, keys[]) · api.feed_new_count(token, since) = ปุ่ม "มี N อัปเดตใหม่"
--   B) อันดับ (เดือนนี้): แต้ม · คู่ไฟ · ภารกิจสำเร็จ · อ่านข่าว → มีคนขึ้นท็อป 3 / แซงในท็อป 3
--      → sbc.rank_events (แถบบนสุดหน้าแรก api.moments) + แจ้งเตือนเฉพาะคน/คู่ที่ขึ้น · ตรวจทุก ≤5 นาทีตอนมีคนใช้แอป (sbc.rank_watch)
--      กันแจ้งรัว: อันดับเดิมคนเดิมไม่ซ้ำใน 24 ชม. · ต้นเดือนรอให้อันดับ 3 ถึงขั้นต่ำก่อน (feed.rank_min)
--   C) แอดมินเพิ่ม ข่าว / ภารกิจ / ของรางวัล / อบรม / นัดหมาย(ขึ้นฟีด) → แจ้งเตือนทุกคน 1 แถวต่อเรื่อง (ภารกิจ/อบรมของแผนก = เฉพาะแผนก)
--      ข่าวตั้งเวลา/ภารกิจที่เริ่มทีหลัง = แจ้งตอนถึงเวลา (sbc.feed_broadcasts → notify_flush ทุกนาทีจาก ping) · โพลแจ้งอยู่แล้ว
--      ของที่มีอยู่ก่อน migration นี้ = ไม่แจ้งย้อนหลัง
--   D) api.my_activity = แท็บ "กิจกรรมของฉัน" จาก event_log ที่มีอยู่แล้ว (ไม่เพิ่มแถวแจ้งเตือน · ไม่มีเลขแดง)
--   เขียนทับในไฟล์นี้: api.moments (029) · sbc.notify_flush (021)
--   ⚠ ไม่ลบ/ไม่แก้ข้อมูลเดิม · api.community_feed เดิมยังอยู่ (หน้าเว็บเก่าที่ค้างเครื่องยังใช้ได้)
-- =============================================================================

-- ── ตาราง ───────────────────────────────────────────────────────────────────────
create table if not exists sbc.feed_seen (
  emp_id text not null references sbc.employees(emp_id) on delete cascade,
  k      text not null,
  at     timestamptz not null default now(),
  primary key (emp_id, k)
);

create table if not exists sbc.rank_top (
  board   text not null,
  rk      smallint not null,
  who     text not null,
  members text[] not null,
  score   int not null,
  period  text not null,
  updated_at timestamptz not null default now(),
  primary key (board, rk)
);

create table if not exists sbc.rank_events (
  id      bigint generated always as identity primary key,
  board   text not null,
  period  text not null,
  rk      smallint not null,
  who     text not null,
  members text[] not null,
  prev_members text[],
  score   int not null,
  at      timestamptz not null default now()
);
create index if not exists rank_events_at_ix on sbc.rank_events (at desc);
create index if not exists rank_events_who_ix on sbc.rank_events (board, who, rk, at desc);

create table if not exists sbc.job_state (name text primary key, at timestamptz not null);

create table if not exists sbc.feed_broadcasts (
  ref_type text not null,
  ref_id   text not null,
  due_at   timestamptz not null default now(),
  sent_at  timestamptz,
  primary key (ref_type, ref_id)
);
create index if not exists feed_broadcasts_due_ix on sbc.feed_broadcasts (due_at) where sent_at is null;

create index if not exists event_log_actor_ix on sbc.event_log (actor_emp_id, id desc) where actor_emp_id is not null;
create index if not exists missions_created_ix on sbc.missions (created_at desc) where status = 'active';
create index if not exists trainings_created_ix on sbc.trainings (created_at desc) where status = 'active';
create index if not exists rewards_created_ix on sbc.rewards (created_at desc) where status = 'active';
create index if not exists notify_batches_sent_ix on sbc.notify_batches (sent_at desc) where sent_at is not null;

alter table sbc.feed_seen enable row level security;
alter table sbc.rank_top enable row level security;
alter table sbc.rank_events enable row level security;
alter table sbc.job_state enable row level security;
alter table sbc.feed_broadcasts enable row level security;

insert into sbc.settings(key, value, description, is_public, level) values
  ('feed.rank_min', '{"points": 30, "missions": 2, "news": 3, "fire": 0}',
   'ขั้นต่ำของอันดับ 3 ก่อนเริ่มแจ้ง "ขึ้นท็อป 3" (กันต้นเดือนแจ้งรัว)', false, 'admin')
on conflict (key) do nothing;

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('RANK_TOP3', 'system', 'ขึ้นท็อป 3', 'Moved into top 3', true)
on conflict (code) do nothing;

-- ── A) ฟีด: รายการดิบ ────────────────────────────────────────────────────────────
-- fam: admin (ของบริษัท) / people (ความเคลื่อนไหวของคน) · who = รหัสคนที่เกี่ยว (ใช้ดูว่าเป็นทีม/คู่ไฟ)
create or replace function sbc.feed_raw(p_emp text, p_team boolean, p_before timestamptz, p_since_people timestamptz,
  p_since_admin timestamptz, p_cap int default 120)
returns table(k text, at timestamptz, t text, fam text, who text[], x jsonb)
language sql stable set search_path = pg_catalog, sbc as $$
  with me as (select (select e.dept_id from sbc.employees e where e.emp_id = p_emp) as dept, sbc.today_th() as today),
  ok_emp as (select e.* from sbc.employees e, me where e.status = 'active' and (not p_team or e.dept_id is not distinct from me.dept))
  -- ของบริษัท ─────────────────
  select * from (
    select 'news:' || n.id, n.publish_at, 'news', 'admin', array[]::text[],
           jsonb_build_object('type', 'news', 'id', n.id, 'at', n.publish_at, 'title', n.title, 'title_en', n.title_en,
             'body', left(n.body, 400), 'body_en', left(n.body_en, 400), 'image', sbc.file_url(n.image_file, 1200), 'points', n.points,
             'requires_ack', n.requires_ack, 'read', exists (select 1 from sbc.news_reads r where r.emp_id = p_emp and r.news_id = n.id),
             'author', (select jsonb_build_object('name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96)) from sbc.employees e where e.emp_id = n.created_by),
             'social', sbc.reaction_summary('news', n.id, p_emp))
      from sbc.news n
     where not p_team and n.status = 'active' and not n.pinned and n.publish_at <= now() and n.publish_at < p_before
       and n.publish_at >= p_since_admin and (n.expire_at is null or n.expire_at > now())
     order by n.publish_at desc limit p_cap) a1
  union all
  select * from (
    select 'poll:' || p.id, p.created_at, 'poll', 'admin', array[]::text[],
           jsonb_build_object('type', 'poll', 'id', p.id, 'at', p.created_at, 'question', p.question, 'question_en', p.question_en,
             'points', p.points, 'team', p.dept_id is not null,
             'open', p.status = 'active' and (p.closes_at is null or p.closes_at > now()),
             'voted', exists (select 1 from sbc.poll_votes v where v.poll_id = p.id and v.emp_id = p_emp),
             'total', (select count(*) from sbc.poll_votes v where v.poll_id = p.id),
             'social', sbc.reaction_summary('poll', p.id, p_emp))
      from sbc.polls p
     where p.status in ('active', 'closed') and (p.dept_id is null or p.dept_id = (select dept from me)) and (not p_team or p.dept_id = (select dept from me))
       and p.created_at < p_before and p.created_at >= p_since_admin
     order by p.created_at desc limit p_cap) a2
  union all
  select * from (
    select 'reward:' || r.id, r.created_at, 'reward', 'admin', array[]::text[],
           jsonb_build_object('type', 'reward', 'id', r.id, 'at', r.created_at, 'name', r.name, 'name_en', r.name_en,
             'cost', r.cost, 'stock', r.stock, 'image', sbc.file_url(r.image_file, 600),
             'social', sbc.reaction_summary('reward', r.id, p_emp))
      from sbc.rewards r
     where not p_team and r.status = 'active' and r.created_at < p_before and r.created_at >= p_since_admin
     order by r.created_at desc limit p_cap) a3
  union all
  select * from (
    select 'mission:' || m.id, greatest(m.created_at, coalesce(m.start_at, m.created_at)), 'mission', 'admin', array[]::text[],
           jsonb_build_object('type', 'mission', 'id', m.id, 'at', greatest(m.created_at, coalesce(m.start_at, m.created_at)),
             'title', m.title, 'title_en', m.title_en, 'points', m.points, 'image', sbc.file_url(m.image_file, 600),
             'end_at', m.end_at, 'team', m.dept_id is not null)
      from sbc.missions m
     where m.status = 'active' and (m.dept_id is null or m.dept_id = (select dept from me)) and (not p_team or m.dept_id = (select dept from me))
       and coalesce(m.start_at, m.created_at) <= now() and (m.end_at is null or m.end_at > now())
       and greatest(m.created_at, coalesce(m.start_at, m.created_at)) < p_before
       and greatest(m.created_at, coalesce(m.start_at, m.created_at)) >= p_since_admin
     order by 2 desc limit p_cap) a4
  union all
  select * from (
    select 'training:' || t.id, t.created_at, 'training', 'admin', array[]::text[],
           jsonb_build_object('type', 'training', 'id', t.id, 'at', t.created_at, 'title', t.title, 'title_en', t.title_en,
             'provider', t.provider, 'points', t.points, 'hours', t.hours, 'closes_at', t.closes_at, 'team', t.dept_id is not null)
      from sbc.trainings t
     where t.status = 'active' and (t.dept_id is null or t.dept_id = (select dept from me)) and (not p_team or t.dept_id = (select dept from me))
       and (t.closes_at is null or t.closes_at > now()) and t.created_at < p_before and t.created_at >= p_since_admin
     order by t.created_at desc limit p_cap) a5
  union all
  select * from (
    select 'calendar:' || c.id, c.created_at, 'calendar', 'admin', array[]::text[],
           jsonb_build_object('type', 'calendar', 'id', c.id, 'at', c.created_at, 'day', c.day, 'kind', c.kind,
             'label_th', c.label_th, 'label_en', c.label_en, 'time', c.time_text, 'note', c.note, 'color', c.color,
             'by', (select sbc.person_card(b) from sbc.employees b where b.emp_id = c.created_by),
             'social', sbc.reaction_summary('calendar', c.id, p_emp))
      from sbc.calendar c
     where not p_team and c.to_feed and c.created_at < p_before and c.created_at >= p_since_admin
     order by c.created_at desc limit p_cap) a6
  union all
  -- ประกาศจากแอดมิน (ชุดแจ้งเตือนที่ส่งแล้ว ถึงเรา)
  select * from (
    select 'announce:' || b.id, b.sent_at, 'announce', 'admin', array[]::text[],
           jsonb_build_object('type', 'announce', 'id', b.id, 'at', b.sent_at, 'title', b.title, 'title_en', b.title_en,
             'body', b.body, 'body_en', b.body_en,
             'by', (select sbc.person_card(e) from sbc.employees e where e.emp_id = b.created_by))
      from sbc.notify_batches b
     where not p_team and b.sent_at is not null and b.cancelled_at is null and b.created_by is not null
       and b.sent_at < p_before and b.sent_at >= p_since_admin
       and (coalesce(b.target->>'type', 'all') = 'all' or p_emp in (select sbc.notify_targets(b.target)))
     order by b.sent_at desc limit p_cap) a7
  union all
  select * from (
    select 'star:' || to_char(s.month, 'YYYYMM'), max(s.created_at), 'star', 'admin', array_agg(e.emp_id),
           jsonb_build_object('type', 'star', 'id', to_char(s.month, 'YYYYMM')::bigint * 10 + 1, 'at', max(s.created_at), 'month', s.month,
             'items', jsonb_agg(jsonb_build_object('rank', s.rank, 'points', s.points, 'who', sbc.person_card(e)) order by s.rank),
             'social', sbc.reaction_summary('star', to_char(s.month, 'YYYYMM')::bigint * 10 + 1, p_emp))
      from sbc.monthly_stars s join ok_emp e on e.emp_id = s.emp_id
     where s.created_at >= p_since_admin
     group by s.month having max(s.created_at) < p_before) a8
  -- ความเคลื่อนไหวของคน ─────────
  union all
  select * from (
    select 'medal:' || a.id, a.awarded_at, 'medal', 'people', array[e.emp_id],
           jsonb_build_object('type', 'medal', 'id', a.id, 'at', a.awarded_at, 'who', sbc.person_card(e), 'me', e.emp_id = p_emp,
             'medal', sbc.medal_json(m))
      from sbc.medal_awards a join sbc.medals m on m.id = a.medal_id join ok_emp e on e.emp_id = a.emp_id
     where a.source <> 'backfill' and a.awarded_at < p_before and a.awarded_at >= p_since_people
     order by a.awarded_at desc limit p_cap) b1
  union all
  select * from (
    select 'cert:' || c.id, c.reviewed_at, 'cert', 'people', array[e.emp_id],
           jsonb_build_object('type', 'cert', 'id', c.id, 'at', c.reviewed_at, 'who', sbc.person_card(e), 'me', e.emp_id = p_emp,
             'training', t.title, 'training_en', t.title_en, 'provider', t.provider, 'social', sbc.reaction_summary('cert', c.id, p_emp))
      from sbc.certificates c join sbc.trainings t on t.id = c.training_id join ok_emp e on e.emp_id = c.emp_id
     where c.status = 'approved' and t.medal_id is null and c.reviewed_at < p_before and c.reviewed_at >= p_since_people
     order by c.reviewed_at desc limit p_cap) b2
  union all
  select * from (
    select 'note:' || n.id, n.created_at, 'note', 'people', array[e.emp_id],
           jsonb_build_object('type', 'note', 'id', n.id, 'at', n.created_at, 'who', sbc.person_card(e), 'me', e.emp_id = p_emp,
             'body', n.body, 'status', n.status, 'social', sbc.reaction_summary('note', n.id, p_emp))
      from sbc.notes n join ok_emp e on e.emp_id = n.emp_id
     where p_team and n.expires_at > now() and n.created_at < p_before and n.created_at >= p_since_people and char_length(n.body) > 0
     order by n.created_at desc limit p_cap) b3
  union all
  -- วันเกิด / ครบรอบ (วันนี้) · คนใหม่ (14 วัน)
  select * from (
    select 'bday:' || e.emp_id || ':' || (select today from me) as ck, ((select today from me)::timestamp at time zone 'Asia/Bangkok') as cat, 'birthday', 'people', array[e.emp_id],
           jsonb_build_object('type', 'birthday', 'id', 0, 'at', ((select today from me)::timestamp at time zone 'Asia/Bangkok'), 'who', sbc.person_card(e), 'me', e.emp_id = p_emp)
      from ok_emp e where sbc.birthday_visible(e) and to_char(e.birth_date, 'MM-DD') = to_char((select today from me), 'MM-DD')
    union all
    select 'anniv:' || e.emp_id || ':' || (select today from me), ((select today from me)::timestamp at time zone 'Asia/Bangkok'), 'anniversary', 'people', array[e.emp_id],
           jsonb_build_object('type', 'anniversary', 'id', 0, 'at', ((select today from me)::timestamp at time zone 'Asia/Bangkok'), 'who', sbc.person_card(e), 'me', e.emp_id = p_emp,
                              'years', extract(year from age((select today from me), e.start_date))::int)
      from ok_emp e where e.start_date is not null and to_char(e.start_date, 'MM-DD') = to_char((select today from me), 'MM-DD')
       and extract(year from age((select today from me), e.start_date)) >= 1
    union all
    select 'new:' || e.emp_id, (e.start_date::timestamp at time zone 'Asia/Bangkok') + interval '8 hours', 'newcomer', 'people', array[e.emp_id],
           jsonb_build_object('type', 'newcomer', 'id', 0, 'at', (e.start_date::timestamp at time zone 'Asia/Bangkok') + interval '8 hours',
                              'who', sbc.person_card(e), 'me', e.emp_id = p_emp, 'start_date', e.start_date)
      from ok_emp e where e.start_date between (select today from me) - 14 and (select today from me)) b4
  where b4.cat < p_before and b4.cat >= p_since_people
$$;

-- คนที่ "ใกล้ตัว": แผนกเดียวกัน + คู่ไฟที่ยังติด
create or replace function sbc.feed_rel(p_emp text)
returns text[] language sql stable set search_path = pg_catalog, sbc as $$
  select array(
    select e.emp_id from sbc.employees e
     where e.status = 'active' and e.emp_id <> p_emp
       and e.dept_id = (select dept_id from sbc.employees where emp_id = p_emp)
    union
    select case when c.emp_a = p_emp then c.emp_b else c.emp_a end from sbc.chat_fires c
     where p_emp in (c.emp_a, c.emp_b) and c.count > 0)
$$;

-- รวมการ์ดคน (≥3 คน ชนิดเดียวกัน วันเดียวกัน) + จัดลำดับ · p_new = เรียงแบบคัดสมดุล / false = ตามเวลา
create or replace function sbc.feed_compose(p_emp text, p_rows jsonb, p_new boolean)
returns jsonb language plpgsql stable set search_path = pg_catalog, sbc as $$
declare v_rel text[] := sbc.feed_rel(p_emp); v_arr jsonb; v_out jsonb := '[]'; v_q jsonb := '[]'; v_x jsonb;
        t1 text; t2 text; v_i int; v_pick int; v_dv text; v_fam text; v_adm int := 0; v_has_people boolean;
begin
  with r as (
    select e->>'k' k, (e->>'at')::timestamptz at, e->>'t' t, e->>'fam' fam,
           array(select jsonb_array_elements_text(e->'who')) who, e->'x' x
      from jsonb_array_elements(p_rows) e
  ), r2 as (
    select r.*, (r.at at time zone 'Asia/Bangkok')::date d, r.who && v_rel rel,
           count(*) over (partition by r.t, (r.at at time zone 'Asia/Bangkok')::date) n
      from r
  ), single as (
    select k, at, t, fam, rel, x || jsonb_build_object('k', k) j from r2
     where not (t in ('medal', 'cert', 'birthday', 'anniversary', 'newcomer') and n >= 3)
  ), grp as (
    select 'grp:' || t || ':' || d k, max(at) at, t, 'people' fam, bool_or(rel) rel,
           jsonb_build_object('type', 'group', 'sub', t, 'day', d, 'at', max(at), 'count', count(*), 'k', 'grp:' || t || ':' || d,
             'keys', jsonb_agg(k), 'me', bool_or((x->>'me')::boolean),
             'items', (select jsonb_agg(z.x) from (select x from unnest(array_agg(x order by rel desc, at desc)) with ordinality u(x, o) where o <= 8) z)) j
      from r2 where t in ('medal', 'cert', 'birthday', 'anniversary', 'newcomer') and n >= 3
     group by t, d
  ), allx as (select * from single union all select * from grp)
  select coalesce(jsonb_agg(j || jsonb_build_object('_dv', t, '_fam', fam) order by
           case when p_new then at + case when fam = 'admin' and at > now() - interval '3 days' then interval '36 hours' else interval '0' end
                                   + case when rel then interval '12 hours' else interval '0' end
                else at end desc, k), '[]') into v_arr
    from allx;

  if not p_new then return v_arr; end if;
  -- ชนิดเดียวกันติดกันไม่เกิน 2 ใบ · ของบริษัทติดกันไม่เกิน 3 ใบถ้ายังมีเรื่องของคนเหลือ
  -- (ดูทั้งรายการที่เหลือ หยิบใบแรกที่ผ่านเงื่อนไข · ไม่มีใบไหนผ่าน = หยิบใบบนสุด)
  v_q := v_arr;
  while jsonb_array_length(v_q) > 0 loop
    v_has_people := exists (select 1 from jsonb_array_elements(v_q) q where q->>'_fam' = 'people');
    v_pick := null;
    for v_i in 0 .. jsonb_array_length(v_q) - 1 loop
      v_dv := v_q->v_i->>'_dv'; v_fam := v_q->v_i->>'_fam';
      if not (t1 is not null and v_dv = t1 and v_dv = t2) and not (v_fam = 'admin' and v_adm >= 3 and v_has_people) then v_pick := v_i; exit; end if;
    end loop;
    v_pick := coalesce(v_pick, 0);
    v_out := v_out || jsonb_build_array(v_q->v_pick);
    t2 := t1; t1 := v_q->v_pick->>'_dv';
    v_adm := case when v_q->v_pick->>'_fam' = 'admin' then v_adm + 1 else 0 end;
    v_q := v_q - v_pick;
  end loop;
  return v_out;
end $$;

create or replace function sbc.feed_pinned(p_emp text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'title_en', n.title_en,
           'body', left(n.body, 400), 'body_en', left(n.body_en, 400), 'image', sbc.file_url(n.image_file, 1200), 'points', n.points, 'pinned', true,
           'publish_at', n.publish_at, 'requires_ack', n.requires_ack,
           'read', exists (select 1 from sbc.news_reads r where r.emp_id = p_emp and r.news_id = n.id),
           'author', (select jsonb_build_object('name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96)) from sbc.employees e where e.emp_id = n.created_by),
           'social', sbc.reaction_summary('news', n.id, p_emp)) order by n.publish_at desc)
     from sbc.news n where n.status = 'active' and n.pinned and n.publish_at <= now() and (n.expire_at is null or n.expire_at > now())), '[]'::jsonb)
$$;

-- ฟีดหลัก
create or replace function api.feed(p_token text, p_scope text default 'all', p_mode text default 'new',
  p_before timestamptz default null, p_limit int default 15)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_team boolean := p_scope = 'team'; v_rows jsonb; v_items jsonb; v_lim int := least(greatest(coalesce(p_limit, 15), 5), 40);
        v_to timestamptz; v_from timestamptz; v_floor timestamptz := now() - interval '60 days'; v_first boolean := p_before is null;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  if p_mode = 'history' then
    -- แบ่งหน้าเป็นช่วงวัน (เวลาไทย) ขยายทีละ 3 วันจนได้พอ · การ์ดรวมไม่ขาดกลางหน้า
    v_to := coalesce(p_before, (sbc.today_th() + 1)::timestamp at time zone 'Asia/Bangkok');
    v_from := v_to;
    loop
      v_from := v_from - interval '3 days';
      select coalesce(jsonb_agg(to_jsonb(f)), '[]') into v_rows
        from sbc.feed_raw(v_emp, v_team, v_to, v_from, v_from, 200) f;
      exit when jsonb_array_length(v_rows) >= v_lim or v_from <= v_floor;
    end loop;
    v_items := sbc.feed_compose(v_emp, v_rows, false);
    return sbc.ok(jsonb_build_object('mode', 'history', 'items', v_items,
      'next_before', case when v_from > v_floor then v_from end));
  end if;

  -- ยังไม่เห็น: คน 14 วัน · ของบริษัท 30 วัน
  select coalesce(jsonb_agg(to_jsonb(f)), '[]') into v_rows
    from sbc.feed_raw(v_emp, v_team, now() + interval '1 day', now() - interval '14 days', now() - interval '30 days', 120) f
   where not exists (select 1 from sbc.feed_seen s where s.emp_id = v_emp and s.k = f.k);
  v_items := sbc.feed_compose(v_emp, v_rows, true);
  if jsonb_array_length(v_items) > 60 then
    v_items := (select jsonb_agg(e order by o) from jsonb_array_elements(v_items) with ordinality a(e, o) where o <= 60);
  end if;
  return sbc.ok(jsonb_build_object('mode', 'new', 'items', v_items, 'loaded_at', now(),
    'pinned', case when not v_team then sbc.feed_pinned(v_emp) else '[]'::jsonb end,
    'today', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind,
                 'label_th', c.label_th, 'label_en', c.label_en, 'time', c.time_text, 'note', c.note) order by c.time_text nulls first)
               from sbc.calendar c where c.day = sbc.today_th() and c.kind <> 'weekend'), '[]'::jsonb)));
end $$;

-- จำว่าเห็นแล้ว (ส่งเป็นชุด ≤100) · ล้างของตัวเองที่เกิน 30 วัน
create or replace function api.feed_seen(p_token text, p_keys jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; n int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if jsonb_typeof(p_keys) is distinct from 'array' then return sbc.err('E_INVALID'); end if;
  insert into sbc.feed_seen(emp_id, k)
  select v_emp, k from (select distinct jsonb_array_elements_text(p_keys) k limit 100) z
   where k ~ '^[a-z]{2,10}:[A-Za-z0-9:._-]{1,60}$'
  on conflict do nothing;
  get diagnostics n = row_count;
  if random() < 0.05 then delete from sbc.feed_seen where emp_id = v_emp and at < now() - interval '30 days'; end if;
  return sbc.ok(jsonb_build_object('saved', n));
end $$;

-- มีอัปเดตใหม่กี่เรื่อง (ใหม่กว่าที่โหลดไว้ + ยังไม่เห็น) · เรียกทุก 90 วิ — ตรวจอันดับไปด้วย
create or replace function api.feed_new_count(p_token text, p_since timestamptz)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_since timestamptz := greatest(coalesce(p_since, now() - interval '1 hour'), now() - interval '14 days'); n int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  perform sbc.rank_watch();
  select count(*) into n from sbc.feed_raw(v_emp, false, now() + interval '1 second', v_since, v_since, 50) f
   where f.at > v_since and f.t not in ('birthday', 'anniversary', 'newcomer')
     and not exists (select 1 from sbc.feed_seen s where s.emp_id = v_emp and s.k = f.k);
  return sbc.ok(jsonb_build_object('n', n, 'at', now()));
end $$;

-- ── B) อันดับท็อป 3 (เดือนนี้) ─────────────────────────────────────────────────────────
create or replace function sbc.rank_current(p_board text)
returns table(rk int, who text, members text[], score int)
language sql stable set search_path = pg_catalog, sbc as $$
  with m as (select date_trunc('month', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok' as f)
  select * from (
    select row_number() over (order by sum(l.delta) desc, max(l.created_at), l.emp_id)::int, l.emp_id, array[l.emp_id], sum(l.delta)::int
      from sbc.points_ledger l join sbc.employees e on e.emp_id = l.emp_id and e.status = 'active', m
     where p_board = 'points' and l.delta > 0 and l.created_at >= m.f
     group by l.emp_id
    union all
    select row_number() over (order by count(*) desc, max(coalesce(s.reviewed_at, s.created_at)), s.emp_id)::int, s.emp_id, array[s.emp_id], count(*)::int
      from sbc.mission_submissions s join sbc.employees e on e.emp_id = s.emp_id and e.status = 'active', m
     where p_board = 'missions' and s.status = 'approved' and coalesce(s.reviewed_at, s.created_at) >= m.f
     group by s.emp_id
    union all
    select row_number() over (order by count(*) desc, max(r.at), r.emp_id)::int, r.emp_id, array[r.emp_id], count(*)::int
      from sbc.news_reads r join sbc.employees e on e.emp_id = r.emp_id and e.status = 'active', m
     where p_board = 'news' and r.at >= m.f
     group by r.emp_id
    union all
    select row_number() over (order by c.count desc, c.best desc, c.started_on nulls last, c.room)::int, c.room, array[c.emp_a, c.emp_b], c.count
      from sbc.chat_fires c
      join sbc.employees a on a.emp_id = c.emp_a and a.status = 'active'
      join sbc.employees b on b.emp_id = c.emp_b and b.status = 'active'
     where p_board = 'fire' and c.count >= sbc.fire_min_show() and sbc.fire_status(c.last_day, c.gap_day, c.count, c.room) in ('ok', 'pending')
  ) z where z.row_number <= 3
$$;

create or replace function sbc.rank_watch(p_force boolean default false)
returns int language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare v_at timestamptz; v_period text := to_char(now() at time zone 'Asia/Bangkok', 'YYYY-MM'); b text; c record; v_prev record;
        v_old_period text; v_min int; v_3rd int; n int := 0; v_ev bigint; m text; v_other text; v_title text; v_title_en text;
        v_body text; v_body_en text; v_lbl text; v_lbl_en text; v_pm text[];
begin
  if not pg_try_advisory_xact_lock(hashtext('sbc.rank_watch')) then return 0; end if;
  select at into v_at from sbc.job_state where name = 'rank_watch';
  if not p_force and v_at > now() - interval '5 minutes' then return 0; end if;
  insert into sbc.job_state(name, at) values ('rank_watch', now()) on conflict (name) do update set at = now();

  foreach b in array array['points', 'fire', 'missions', 'news'] loop
    select max(period) into v_old_period from sbc.rank_top where board = b;
    v_min := coalesce((sbc.setting('feed.rank_min')->>b)::int, 0);
    select score into v_3rd from sbc.rank_current(b) where rk = 3;
    if v_old_period = v_period and coalesce(v_3rd, 0) >= v_min then
      for c in select * from sbc.rank_current(b) order by rk loop
        select * into v_prev from sbc.rank_top where board = b and who = c.who;
        continue when v_prev.rk is not null and v_prev.rk <= c.rk;          -- ไม่ได้ขึ้น
        continue when exists (select 1 from sbc.rank_events e where e.board = b and e.who = c.who and e.rk = c.rk and e.at > now() - interval '24 hours');
        v_pm := (select t.members from sbc.rank_top t where t.board = b and t.rk = c.rk and t.who <> c.who);
        insert into sbc.rank_events(board, period, rk, who, members, prev_members, score)
        values (b, v_period, c.rk, c.who, c.members, v_pm, c.score)
        returning id into v_ev;
        v_lbl := case b when 'points' then 'แต้มประจำเดือน' when 'fire' then 'คู่ไฟแชท' when 'missions' then 'ภารกิจสำเร็จเดือนนี้' else 'นักอ่านข่าวเดือนนี้' end;
        v_lbl_en := case b when 'points' then 'monthly points' when 'fire' then 'chat fire pairs' when 'missions' then 'missions this month' else 'news readers this month' end;
        foreach m in array c.members loop
          v_other := (select sbc.display_name(e) from sbc.employees e where e.emp_id = any (c.members) and e.emp_id <> m limit 1);
          v_title := case when b = 'fire' then '🔥 คู่ไฟของคุณกับ ' || coalesce(v_other, '') || ' ขึ้นอันดับ ' || c.rk || '!'
                          else (case b when 'missions' then '🎯' when 'news' then '📰' else '🏆' end) || ' คุณขึ้นอันดับ ' || c.rk || ' ' || v_lbl || '!' end;
          v_title_en := case when b = 'fire' then '🔥 Your fire with ' || coalesce(v_other, '') || ' is now #' || c.rk || '!'
                             else (case b when 'missions' then '🎯' when 'news' then '📰' else '🏆' end) || ' You are now #' || c.rk || ' in ' || v_lbl_en || '!' end;
          v_body := 'คะแนน ' || c.score || coalesce(' · แซง ' || (select string_agg(sbc.display_name(e), ' & ') from sbc.employees e
                     where e.emp_id = any (v_pm)), '');
          v_body_en := 'Score ' || c.score;
          insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
          values (m, v_title, v_title_en, v_body, v_body_en, 'rank', 'rank', b);
          perform sbc.log_event(m, 'RANK_TOP3', 'rank', b, null, jsonb_build_object('rank', c.rk, 'score', c.score, 'period', v_period), null, 'system');
        end loop;
        n := n + 1;
      end loop;
    end if;
    delete from sbc.rank_top where board = b;
    insert into sbc.rank_top(board, rk, who, members, score, period)
    select b, rk, who, members, score, v_period from sbc.rank_current(b);
  end loop;
  return n;
end $$;

-- แถบบนสุดหน้าแรก (เขียนทับ 029): เดิม + ขึ้นท็อป 3 ใน 24 ชม. · ตรวจอันดับไปด้วย
create or replace function api.moments(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_today date := sbc.today_th();
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  perform sbc.rank_watch();
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x order by x->>'at' desc) from (
    select jsonb_build_object('id', 'medal:' || a.id, 'type', 'medal', 'at', a.awarded_at, 'who', sbc.person_card(e), 'me', e.emp_id = v_emp,
             'medal', sbc.medal_json(m)) x
      from sbc.medal_awards a join sbc.medals m on m.id = a.medal_id join sbc.employees e on e.emp_id = a.emp_id
     where a.source <> 'backfill' and sbc.medal_tier_rank(m.tier) >= 3 and e.status = 'active'
       and a.awarded_at > now() - interval '48 hours'
    union all
    select jsonb_build_object('id', 'anniv:' || e.emp_id || ':' || extract(year from v_today), 'type', 'anniversary',
             'at', (v_today::timestamp at time zone 'Asia/Bangkok'), 'who', sbc.person_card(e), 'me', e.emp_id = v_emp,
             'years', extract(year from age(v_today, e.start_date))::int)
      from sbc.employees e
     where e.status = 'active' and e.start_date is not null and to_char(e.start_date, 'MM-DD') = to_char(v_today, 'MM-DD')
       and extract(year from age(v_today, e.start_date))::int in (1, 3, 5, 10, 15, 20, 25, 30, 35, 40)
    union all
    select jsonb_build_object('id', 'star:' || to_char(s.month, 'YYYYMM'), 'type', 'star', 'at', max(s.created_at), 'month', s.month,
             'items', jsonb_agg(jsonb_build_object('rank', s.rank, 'who', sbc.person_card(e)) order by s.rank),
             'me', bool_or(e.emp_id = v_emp)) x
      from sbc.monthly_stars s join sbc.employees e on e.emp_id = s.emp_id
     where s.created_at > now() - interval '3 days'
     group by s.month
    union all
    select jsonb_build_object('id', 'rank:' || r.id, 'type', 'rank', 'at', r.at, 'board', r.board, 'rank', r.rk, 'score', r.score,
             'who', (select jsonb_agg(sbc.person_card(e)) from sbc.employees e where e.emp_id = any (r.members)),
             'prev', (select jsonb_agg(sbc.person_card(e)) from sbc.employees e where e.emp_id = any (r.prev_members)),
             'me', v_emp = any (r.members)) x
      from sbc.rank_events r
     where r.at > now() - interval '24 hours'
    limit 12) t), '[]'::jsonb)));
end $$;

-- ── C) แอดมินอัปเดต → แจ้งเตือนทุกคน ─────────────────────────────────────────────────────
create or replace function sbc.feed_broadcast_trg()
returns trigger language plpgsql set search_path = pg_catalog, sbc as $$
declare v_due timestamptz := now(); v_ok boolean;
begin
  if tg_table_name = 'news' then
    v_ok := new.status = 'active'; v_due := greatest(now(), coalesce(new.publish_at, now()));
  elsif tg_table_name = 'missions' then
    v_ok := new.status = 'active'; v_due := greatest(now(), coalesce(new.start_at, now()));
  elsif tg_table_name = 'calendar' then
    v_ok := new.to_feed and new.created_by is not null;   -- เฉพาะที่แอดมินเพิ่ม (ไม่ใช่นำเข้าวันหยุด)
  else
    v_ok := new.status = 'active';
  end if;
  if v_ok then
    insert into sbc.feed_broadcasts(ref_type, ref_id, due_at) values (tg_table_name, new.id::text, v_due)
    on conflict (ref_type, ref_id) do update set due_at = excluded.due_at
     where sbc.feed_broadcasts.sent_at is null;
  end if;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['news', 'missions', 'rewards', 'trainings', 'calendar'] loop
    execute format('drop trigger if exists feed_broadcast on sbc.%I', t);
    execute format('create trigger feed_broadcast after insert or update on sbc.%I for each row execute function sbc.feed_broadcast_trg()', t);
  end loop;
end $$;

-- ของที่มีอยู่ก่อนไฟล์นี้ = ถือว่าแจ้งแล้ว (ไม่ยิงย้อนหลัง)
insert into sbc.feed_broadcasts(ref_type, ref_id, due_at, sent_at)
select 'news', id::text, now(), now() from sbc.news where status = 'active' and publish_at <= now()
union all select 'missions', id::text, now(), now() from sbc.missions where status = 'active' and coalesce(start_at, now()) <= now()
union all select 'rewards', id::text, now(), now() from sbc.rewards where status = 'active'
union all select 'trainings', id::text, now(), now() from sbc.trainings where status = 'active'
union all select 'calendar', id::text, now(), now() from sbc.calendar where to_feed
on conflict do nothing;

create or replace function sbc.feed_broadcast_send(p_type text, p_id text)
returns int language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare v_title text; v_title_en text; v_body text; v_body_en text; v_kind text; v_ref text; v_dept smallint; v_ok boolean := false; n int := 0;
        nw sbc.news%rowtype; ms sbc.missions%rowtype; rw sbc.rewards%rowtype; tr sbc.trainings%rowtype; ca sbc.calendar%rowtype;
begin
  if p_type = 'news' then
    select * into nw from sbc.news where id = p_id::bigint;
    v_ok := found and nw.status = 'active' and nw.publish_at <= now() and (nw.expire_at is null or nw.expire_at > now())
            and not exists (select 1 from sbc.notifications x where x.ref_type = 'news' and x.ref_id = p_id and x.created_at > now() - interval '30 days');
    v_title := case when nw.requires_ack then '📌 ข่าวสำคัญ: ' else '📰 ข่าวใหม่: ' end || nw.title;
    v_title_en := case when nw.requires_ack then '📌 Important: ' else '📰 News: ' end || coalesce(nw.title_en, nw.title);
    v_body := left(nw.body, 140); v_body_en := left(coalesce(nw.body_en, nw.body), 140); v_kind := 'news'; v_ref := 'news';
  elsif p_type = 'missions' then
    select * into ms from sbc.missions where id = p_id::bigint;
    v_ok := found and ms.status = 'active' and coalesce(ms.start_at, now()) <= now() and (ms.end_at is null or ms.end_at > now());
    v_title := '🎯 ภารกิจใหม่: ' || ms.title; v_title_en := '🎯 New mission: ' || coalesce(ms.title_en, ms.title);
    v_body := case when ms.points > 0 then '+' || ms.points || ' แต้ม' end; v_body_en := case when ms.points > 0 then '+' || ms.points || ' pts' end;
    v_kind := 'mission'; v_ref := 'mission'; v_dept := ms.dept_id;
  elsif p_type = 'rewards' then
    select * into rw from sbc.rewards where id = p_id::bigint;
    v_ok := found and rw.status = 'active';
    v_title := '🎁 ของรางวัลใหม่: ' || rw.name; v_title_en := '🎁 New reward: ' || coalesce(rw.name_en, rw.name);
    v_body := rw.cost || ' แต้ม'; v_body_en := rw.cost || ' pts'; v_kind := 'redeem'; v_ref := 'reward_new';
  elsif p_type = 'trainings' then
    select * into tr from sbc.trainings where id = p_id::bigint;
    v_ok := found and tr.status = 'active' and (tr.closes_at is null or tr.closes_at > now());
    v_title := '🎓 อบรมใหม่: ' || tr.title; v_title_en := '🎓 New training: ' || coalesce(tr.title_en, tr.title);
    v_body := tr.provider; v_body_en := tr.provider; v_kind := 'admin'; v_ref := 'training'; v_dept := tr.dept_id;
  elsif p_type = 'calendar' then
    select * into ca from sbc.calendar where id = p_id::bigint;
    v_ok := found and ca.to_feed and ca.day >= sbc.today_th();
    v_title := '📅 ' || ca.label_th || ' · ' || to_char(ca.day, 'DD/MM'); v_title_en := '📅 ' || coalesce(ca.label_en, ca.label_th) || ' · ' || to_char(ca.day, 'DD/MM');
    v_body := concat_ws(' · ', ca.time_text, ca.note); v_body_en := v_body; v_kind := 'admin'; v_ref := 'calendar';
  end if;
  if v_ok then
    if v_dept is null then
      insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
      values (null, v_title, v_title_en, v_body, v_body_en, v_kind, v_ref, p_id);
      n := 1;
    else
      insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
      select e.emp_id, v_title, v_title_en, v_body, v_body_en, v_kind, v_ref, p_id from sbc.employees e where e.status = 'active' and e.dept_id = v_dept;
      get diagnostics n = row_count;
    end if;
  end if;
  update sbc.feed_broadcasts set sent_at = now() where ref_type = p_type and ref_id = p_id;
  return n;
end $$;

-- ส่งแจ้งเตือนที่ถึงเวลา (เขียนทับ 021): ชุดของแอดมิน + เรื่องใหม่จากแอดมิน
create or replace function sbc.notify_flush()
returns int language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare n int := 0; b record;
begin
  if not exists (select 1 from sbc.notify_batches where sent_at is null and cancelled_at is null and send_at <= now())
     and not exists (select 1 from sbc.feed_broadcasts where sent_at is null and due_at <= now()) then return 0; end if;
  if not pg_try_advisory_xact_lock(hashtext('sbc.notify_flush')) then return 0; end if;
  for b in select id from sbc.notify_batches where sent_at is null and cancelled_at is null and send_at <= now() order by send_at limit 20 loop
    perform sbc.notify_deliver(b.id); n := n + 1;
  end loop;
  for b in select ref_type, ref_id from sbc.feed_broadcasts where sent_at is null and due_at <= now() order by due_at limit 20 loop
    perform sbc.feed_broadcast_send(b.ref_type, b.ref_id); n := n + 1;
  end loop;
  return n;
end $$;

-- ── D) กิจกรรมของฉัน (จาก event_log · ไม่เพิ่มแถว · ไม่มีเลขแดง) ─────────────────────────────
create or replace function api.my_activity(p_token text, p_before bigint default null, p_limit int default 40)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_lim int := least(greatest(coalesce(p_limit, 40), 1), 100); v_before bigint := coalesce(p_before, 9223372036854775807); v_items jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  with ev as (
    (select * from sbc.event_log where emp_id = v_emp and id < v_before order by id desc limit v_lim)
    union
    (select * from sbc.event_log where actor_emp_id = v_emp and id < v_before order by id desc limit v_lim)
  ), top as (select * from ev where event_code not in ('SYNC_EMPLOYEE', 'SYNC_MASTER') order by id desc limit v_lim)
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'at', t.at, 'code', t.event_code,
           'label_th', coalesce(et.label_th, t.event_code), 'label_en', coalesce(et.label_en, t.event_code),
           'category', et.category, 'points', t.points_delta, 'ref_type', t.ref_type, 'ref_id', t.ref_id,
           'by_other', t.actor_emp_id is not null and t.actor_emp_id <> v_emp,
           'by', case when t.actor_emp_id is not null and t.actor_emp_id <> v_emp
                      then (select sbc.display_name(e) from sbc.employees e where e.emp_id = t.actor_emp_id) end,
           'to', case when t.emp_id is not null and t.emp_id <> v_emp
                      then (select sbc.display_name(e) from sbc.employees e where e.emp_id = t.emp_id) end,
           'source', t.source) order by t.id desc), '[]') into v_items
    from top t left join sbc.event_types et on et.code = t.event_code;
  return sbc.ok(jsonb_build_object('items', v_items, 'more', jsonb_array_length(v_items) >= v_lim,
    'before', (select min((e->>'id')::bigint) from jsonb_array_elements(v_items) e)));
end $$;

insert into sbc.migrations(name) values ('036_feed_v2') on conflict do nothing;
