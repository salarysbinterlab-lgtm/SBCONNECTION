-- ════════ #0147 · กดรูปโปรไฟล์ในฟีด/โน้ตแล้วไปหน้าโปรไฟล์คนนั้น ════════
-- ผู้ใช้สั่ง: "หน้าฟีตต่างๆ โปรไฟล์เพื่อนสามารถกดได้แล้วไปหน้าโปรไฟล์เพื่อน เช่น note กดรูปแล้วไปดูโปรไฟล์"
--   หน้าโปรไฟล์คนอื่นมีอยู่แล้วที่ #/people/<รหัส> และ notes_feed ก็ส่ง emp_id มาอยู่แล้ว
--   ที่ขาดคือผู้เขียนโพสต์ในฟีด ซึ่งส่งมาแค่ชื่อกับรูป ไม่มีรหัสให้ลิงก์
--   รอบนี้เติม emp_id ให้ author · ฝั่งหน้าเว็บใช้ data-person ที่มีตัวจัดการกลางอยู่แล้ว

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
             'author', (select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96)) from sbc.employees e where e.emp_id = n.created_by),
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
