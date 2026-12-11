-- =============================================================================
-- 022_new_systems.sql — รอบ 3 ของแผนพัฒนา: ระบบใหม่
-- -----------------------------------------------------------------------------
--   ดาวเด่นประจำเดือน: แอดมินกำหนดแต้มรางวัลเอง (ค่าเริ่ม 0 = แจ้งเตือนอย่างเดียว) + มอบย้อนหลังรายคน
--   โพล/แบบสำรวจสั้น · กดรับทราบประกาศ (ข่าว) · เอกสารบริษัท (ลิงก์) · สมุดรายชื่อ + ผังองค์กร
--   กล่องข้อเสนอแนะ (เลือกไม่ระบุตัวตนได้ · ติดตามคำตอบด้วยรหัส)
--   สิทธิ์ใหม่ suggestions.manage → admin, dev, exec
--   เขียนทับในไฟล์นี้: sbc.monthly_stars_run (021)
-- =============================================================================

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('POLL_VOTE',        'points', 'ตอบโพล', 'Answered a poll', true),
  ('POLL_SAVE',        'admin',  'บันทึกโพล', 'Save poll', true),
  ('NEWS_ACK',         'app',    'รับทราบประกาศ', 'Acknowledged announcement', true),
  ('NEWS_EXTRA',       'admin',  'ตั้งให้ประกาศต้องรับทราบ', 'Set announcement acknowledgement', true),
  ('DOC_SAVE',         'admin',  'บันทึกเอกสารบริษัท', 'Save company document', true),
  ('SUGGESTION_REPLY', 'admin',  'ตอบข้อเสนอแนะ', 'Reply to suggestion', true),
  ('STAR_AWARD',       'admin',  'มอบแต้มดาวเด่น', 'Award star points', true),
  ('STAR_SETTINGS',    'admin',  'ตั้งรางวัลดาวเด่น', 'Set star rewards', true)
on conflict (code) do nothing;

insert into sbc.role_perms(role, perm)
select r, 'suggestions.manage' from unnest(array['admin', 'dev', 'exec']) r
where exists (select 1 from sbc.role_perms where role = r)
on conflict do nothing;

-- ═══ 1) ดาวเด่น: รางวัลที่แอดมินกำหนด ═══════════════════════════════════════════
alter table sbc.monthly_stars add column if not exists awarded_points int not null default 0;
alter table sbc.monthly_stars add column if not exists awarded_by text;
alter table sbc.monthly_stars add column if not exists awarded_at timestamptz;

do $$ begin
  if sbc.setting('stars.reward') is null then
    perform sbc.put_setting('stars.reward', '{"1":0,"2":0,"3":0}'::jsonb, 'แต้มรางวัลดาวเด่นประจำเดือน อันดับ 1/2/3 (0 = แจ้งเตือนอย่างเดียว)');
  end if;
end $$;

create or replace function sbc.star_award(p_month date, p_rank int, p_points int, p_actor text, p_source text)
returns boolean language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare s sbc.monthly_stars%rowtype;
begin
  select * into s from sbc.monthly_stars where month = p_month and rank = p_rank for update;
  if not found or s.awarded_points > 0 or coalesce(p_points, 0) <= 0 then return false; end if;
  perform sbc.add_points(s.emp_id, p_points, 'MONTHLY_STAR', 'month', p_month::text, 'ดาวเด่นอันดับ ' || p_rank, p_actor, p_source);
  update sbc.monthly_stars set awarded_points = p_points, awarded_by = p_actor, awarded_at = now() where month = p_month and rank = p_rank;
  insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type)
  values (s.emp_id, 'ได้รับ +' || p_points || ' แต้ม รางวัลดาวเด่น ' || to_char(p_month, 'MM/YYYY'),
          '+' || p_points || ' pts — star of ' || to_char(p_month, 'MM/YYYY'), null, null, 'medal', 'medal');
  return true;
end $$;

-- ดาวเด่น (เขียนทับ 021): เดิม + แจกแต้มตามที่แอดมินตั้ง (ถ้า 0 = แจ้งเตือนอย่างเดียว)
create or replace function sbc.monthly_stars_run()
returns int language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare v_m date := (date_trunc('month', sbc.today_th()) - interval '1 month')::date; n int := 0; s record;
        v_from timestamptz; v_to timestamptz; v_rw jsonb := coalesce(sbc.setting('stars.reward'), '{}'::jsonb);
begin
  if exists (select 1 from sbc.monthly_stars where month = v_m) then return 0; end if;
  v_from := v_m::timestamp at time zone 'Asia/Bangkok'; v_to := (v_m + interval '1 month')::timestamp at time zone 'Asia/Bangkok';
  for s in select l.emp_id, sum(l.delta)::int pts, row_number() over (order by sum(l.delta) desc, min(l.created_at)) rk
             from sbc.points_ledger l join sbc.employees e on e.emp_id = l.emp_id
            where l.delta > 0 and l.created_at >= v_from and l.created_at < v_to and e.status = 'active' and e.role = 'user'
              and l.event_code <> 'MONTHLY_STAR'
            group by l.emp_id order by pts desc limit 3 loop
    insert into sbc.monthly_stars(month, rank, emp_id, points) values (v_m, s.rk, s.emp_id, s.pts) on conflict do nothing;
    insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    values (s.emp_id, '⭐ คุณคือดาวเด่นอันดับ ' || s.rk || ' ประจำเดือน ' || to_char(v_m, 'MM/YYYY'),
            '⭐ You are star #' || s.rk || ' of ' || to_char(v_m, 'MM/YYYY'),
            'ได้ ' || s.pts || ' แต้มในเดือนนั้น — ขอบคุณที่มีส่วนร่วมนะ', s.pts || ' points that month — thank you!', 'medal', 'medal', null);
    perform sbc.log_event(s.emp_id, 'MONTHLY_STAR', 'month', v_m::text, null, jsonb_build_object('rank', s.rk, 'points', s.pts), null, 'system');
    perform sbc.star_award(v_m, s.rk::int, coalesce((v_rw->>s.rk::text)::int, 0), null, 'system');
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function api.adm_stars(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'medals.manage');
  return sbc.ok(jsonb_build_object(
    'reward', coalesce(sbc.setting('stars.reward'), '{"1":0,"2":0,"3":0}'::jsonb),
    'months', coalesce((select jsonb_agg(jsonb_build_object('month', m.month, 'items', (
        select jsonb_agg(jsonb_build_object('rank', s.rank, 'points', s.points, 'awarded_points', s.awarded_points, 'awarded_at', s.awarded_at,
                 'emp_id', e.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96),
                 'dept_th', (select name_th from sbc.departments where id = e.dept_id)) order by s.rank)
          from sbc.monthly_stars s join sbc.employees e on e.emp_id = s.emp_id where s.month = m.month)) order by m.month desc)
      from (select distinct month from sbc.monthly_stars order by month desc limit 12) m), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_stars_reward_set(p_token text, p_value jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v jsonb;
begin
  v_emp := sbc.admin_emp(p_token, 'medals.manage');
  v := jsonb_build_object('1', least(greatest(coalesce((p_value->>'1')::int, 0), 0), 10000),
                          '2', least(greatest(coalesce((p_value->>'2')::int, 0), 0), 10000),
                          '3', least(greatest(coalesce((p_value->>'3')::int, 0), 0), 10000));
  perform sbc.put_setting('stars.reward', v, 'แต้มรางวัลดาวเด่นประจำเดือน อันดับ 1/2/3 (0 = แจ้งเตือนอย่างเดียว)');
  perform sbc.log_event(null, 'STAR_SETTINGS', 'setting', 'stars.reward', null, v, v_emp, 'admin');
  return sbc.ok(jsonb_build_object('reward', v));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
          when invalid_text_representation then return sbc.err('E_INVALID');
end $$;

create or replace function api.adm_star_award(p_token text, p_month date, p_rank int, p_points int)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'medals.manage');
  if coalesce(p_points, 0) not between 1 and 10000 then return sbc.err('E_INVALID', jsonb_build_object('field', 'points')); end if;
  if not sbc.star_award(p_month, p_rank, p_points, v_emp, 'admin') then return sbc.err('E_INVALID', jsonb_build_object('detail', 'already awarded or not found')); end if;
  perform sbc.log_event(null, 'STAR_AWARD', 'month', p_month::text, p_points, jsonb_build_object('rank', p_rank), v_emp, 'admin');
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ═══ 2) โพล / แบบสำรวจสั้น ═════════════════════════════════════════════════════
create table if not exists sbc.polls (
  id          bigint generated by default as identity primary key,
  question    text not null, question_en text, detail text, detail_en text,
  options     jsonb not null,                                  -- [{"th":"..","en":".."}, ...] 2–10 ตัวเลือก
  multi       boolean not null default false,                  -- เลือกได้หลายข้อ
  anonymous   boolean not null default true,                   -- แอดมินไม่เห็นชื่อผู้ตอบ
  results     text not null default 'after_vote' check (results in ('always', 'after_vote', 'after_close', 'admin')),
  points      int not null default 0 check (points between 0 and 1000),
  dept_id     smallint references sbc.departments(id) on delete set null,
  closes_at   timestamptz,
  status      text not null default 'active' check (status in ('active', 'draft', 'closed', 'archived')),
  created_by  text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists sbc.poll_votes (
  poll_id    bigint not null references sbc.polls(id) on delete cascade,
  emp_id     text   not null references sbc.employees(emp_id) on delete cascade,
  choices    smallint[] not null,
  created_at timestamptz not null default now(),
  primary key (poll_id, emp_id)
);

create or replace function sbc.poll_counts(p_id bigint)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('total', (select count(*) from sbc.poll_votes where poll_id = p_id),
    'counts', coalesce((select jsonb_agg(coalesce(c.n, 0) order by g.i) from sbc.polls p
       cross join lateral generate_series(0, jsonb_array_length(p.options) - 1) g(i)
       left join (select x::int i, count(*) n from sbc.poll_votes v, unnest(v.choices) x where v.poll_id = p_id group by x) c on c.i = g.i
      where p.id = p_id), '[]'::jsonb))
$$;

create or replace function api.poll_list(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x order by (x->>'open')::boolean desc, (x->>'voted')::boolean, (x->>'id')::bigint desc) from (
    select jsonb_build_object('id', p.id, 'question', p.question, 'question_en', p.question_en, 'detail', p.detail, 'detail_en', p.detail_en,
             'options', p.options, 'multi', p.multi, 'anonymous', p.anonymous, 'points', p.points, 'closes_at', p.closes_at, 'team', p.dept_id is not null,
             'open', p.status = 'active' and (p.closes_at is null or p.closes_at > now()),
             'voted', v.emp_id is not null, 'my', v.choices,
             'results', case when p.results = 'always' or (p.results = 'after_vote' and v.emp_id is not null)
                               or (p.results in ('after_vote', 'after_close') and (p.status = 'closed' or p.closes_at <= now()))
                             then sbc.poll_counts(p.id) end) x
      from sbc.polls p left join sbc.poll_votes v on v.poll_id = p.id and v.emp_id = v_emp
     where p.status in ('active', 'closed') and (p.dept_id is null or p.dept_id = v_dept)
       and (p.status = 'active' or p.updated_at > now() - interval '60 days')
     limit 60) t), '[]'::jsonb)));
end $$;

-- p_choices เป็น jsonb [0,2] (ไม่ใช้ int[] — ส่งผ่าน REST ได้แน่นอนทุกไคลเอนต์)
drop function if exists api.poll_vote(text, bigint, int[]);
create or replace function api.poll_vote(p_token text, p_poll_id bigint, p_choices jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; p sbc.polls%rowtype; v_n int; v_ch smallint[]; v_bal int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into p from sbc.polls where id = p_poll_id;
  if not found or p.status <> 'active' then return sbc.err('E_NOT_FOUND'); end if;
  if p.dept_id is not null and p.dept_id is distinct from (select dept_id from sbc.employees where emp_id = v_emp) then return sbc.err('E_NOT_FOUND'); end if;
  if p.closes_at is not null and p.closes_at <= now() then return sbc.err('E_CLOSED'); end if;
  v_n := jsonb_array_length(p.options);
  if jsonb_typeof(p_choices) <> 'array' then return sbc.err('E_INVALID'); end if;
  select array_agg(distinct c::smallint order by c::smallint) into v_ch
    from (select (x #>> '{}')::int c from jsonb_array_elements(p_choices) x where jsonb_typeof(x) = 'number') q where c between 0 and v_n - 1;
  if v_ch is null or (not p.multi and array_length(v_ch, 1) <> 1) then return sbc.err('E_INVALID'); end if;
  insert into sbc.poll_votes(poll_id, emp_id, choices) values (p.id, v_emp, v_ch) on conflict do nothing;
  if not found then return sbc.err('E_LIMIT'); end if;
  if p.points > 0 then v_bal := sbc.add_points(v_emp, p.points, 'POLL_VOTE', 'poll', p.id::text);
  else perform sbc.log_event(v_emp, 'POLL_VOTE', 'poll', p.id::text, null, null); end if;
  return sbc.ok(jsonb_build_object('points', p.points, 'balance', v_bal,
    'results', case when p.results in ('always', 'after_vote') then sbc.poll_counts(p.id) end));
end $$;

create or replace function api.adm_polls(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'news.manage');
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(to_jsonb(p) || sbc.poll_counts(p.id)
      || jsonb_build_object('dept_th', (select name_th from sbc.departments where id = p.dept_id),
           'eligible', (select count(*) from sbc.employees e where e.status = 'active' and (p.dept_id is null or e.dept_id = p.dept_id))) order by p.id desc)
    from sbc.polls p where p.status <> 'archived'), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- p_data.notify = true → แจ้งเตือนทุกคน (หรือเฉพาะแผนก) ตอนสร้าง
create or replace function api.adm_poll_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint := nullif(p_data->>'id', '')::bigint; v_opts jsonb; v_voted boolean := false; v_dept smallint := nullif(p_data->>'dept_id', '')::smallint;
begin
  v_emp := sbc.admin_emp(p_token, 'news.manage');
  if coalesce(btrim(p_data->>'question'), '') = '' then return sbc.err('E_INVALID', jsonb_build_object('field', 'question')); end if;
  select coalesce(jsonb_agg(jsonb_build_object('th', btrim(o->>'th'), 'en', nullif(btrim(coalesce(o->>'en', '')), ''))), '[]'::jsonb) into v_opts
    from jsonb_array_elements(coalesce(p_data->'options', '[]'::jsonb)) o where coalesce(btrim(o->>'th'), '') <> '';
  if jsonb_array_length(v_opts) not between 2 and 10 then return sbc.err('E_INVALID', jsonb_build_object('field', 'options')); end if;
  if v_id is not null then
    v_voted := exists (select 1 from sbc.poll_votes where poll_id = v_id);
    -- มีคนตอบแล้ว: ห้ามเปลี่ยนจำนวน/ลำดับตัวเลือก (ผลจะเพี้ยน) แก้ได้แค่คำสะกด
    if v_voted and jsonb_array_length(v_opts) <> (select jsonb_array_length(options) from sbc.polls where id = v_id) then
      return sbc.err('E_INVALID', jsonb_build_object('field', 'options', 'detail', 'has votes'));
    end if;
    update sbc.polls set question = btrim(p_data->>'question'), question_en = nullif(btrim(coalesce(p_data->>'question_en', '')), ''),
           detail = nullif(btrim(coalesce(p_data->>'detail', '')), ''), detail_en = nullif(btrim(coalesce(p_data->>'detail_en', '')), ''),
           options = v_opts, multi = case when v_voted then multi else coalesce((p_data->>'multi')::boolean, false) end,
           anonymous = case when v_voted then anonymous else coalesce((p_data->>'anonymous')::boolean, true) end,
           results = coalesce(nullif(p_data->>'results', ''), 'after_vote'), points = least(greatest(coalesce((p_data->>'points')::int, 0), 0), 1000),
           dept_id = v_dept, closes_at = nullif(p_data->>'closes_at', '')::timestamptz,
           status = coalesce(nullif(p_data->>'status', ''), 'active'), updated_at = now()
     where id = v_id;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
  else
    insert into sbc.polls(question, question_en, detail, detail_en, options, multi, anonymous, results, points, dept_id, closes_at, status, created_by)
    values (btrim(p_data->>'question'), nullif(btrim(coalesce(p_data->>'question_en', '')), ''), nullif(btrim(coalesce(p_data->>'detail', '')), ''),
            nullif(btrim(coalesce(p_data->>'detail_en', '')), ''), v_opts, coalesce((p_data->>'multi')::boolean, false),
            coalesce((p_data->>'anonymous')::boolean, true), coalesce(nullif(p_data->>'results', ''), 'after_vote'),
            least(greatest(coalesce((p_data->>'points')::int, 0), 0), 1000), v_dept, nullif(p_data->>'closes_at', '')::timestamptz,
            coalesce(nullif(p_data->>'status', ''), 'active'), v_emp) returning id into v_id;
    if coalesce((p_data->>'notify')::boolean, false) and coalesce(nullif(p_data->>'status', ''), 'active') = 'active' then
      if v_dept is null then
        insert into sbc.notifications(emp_id, title, title_en, body, kind, ref_type, ref_id)
        values (null, '🗳️ โพลใหม่: ' || btrim(p_data->>'question'), '🗳️ New poll', null, 'news', 'poll', v_id::text);
      else
        insert into sbc.notifications(emp_id, title, title_en, kind, ref_type, ref_id)
        select e.emp_id, '🗳️ โพลใหม่ของทีม: ' || btrim(p_data->>'question'), '🗳️ New team poll', 'news', 'poll', v_id::text
          from sbc.employees e where e.status = 'active' and e.dept_id = v_dept;
      end if;
    end if;
  end if;
  perform sbc.log_event(null, 'POLL_SAVE', 'poll', v_id::text, null, jsonb_build_object('question', p_data->>'question', 'status', p_data->>'status'), v_emp, 'admin');
  return sbc.ok(jsonb_build_object('id', v_id));
exception
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when invalid_text_representation or invalid_datetime_format or check_violation or datetime_field_overflow then return sbc.err('E_INVALID', jsonb_build_object('detail', sqlerrm));
end $$;

-- ผลโพลละเอียด: แยกแผนก · ชื่อผู้ตอบเฉพาะโพลที่ไม่นิรนาม
create or replace function api.adm_poll_results(p_token text, p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; p sbc.polls%rowtype;
begin
  v_emp := sbc.admin_emp(p_token, 'news.manage');
  select * into p from sbc.polls where id = p_id;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  return sbc.ok(to_jsonb(p) || sbc.poll_counts(p_id) || jsonb_build_object(
    'by_dept', coalesce((select jsonb_agg(jsonb_build_object('dept', coalesce(d.name_th, '-'), 'n', q.n) order by q.n desc)
                 from (select e.dept_id, count(*) n from sbc.poll_votes v join sbc.employees e on e.emp_id = v.emp_id where v.poll_id = p_id group by e.dept_id) q
                 left join sbc.departments d on d.id = q.dept_id), '[]'::jsonb),
    'voters', case when p.anonymous then null else coalesce((select jsonb_agg(jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e),
                 'dept', (select name_th from sbc.departments where id = e.dept_id), 'choices', v.choices, 'at', v.created_at) order by v.created_at)
               from sbc.poll_votes v join sbc.employees e on e.emp_id = v.emp_id where v.poll_id = p_id), '[]'::jsonb) end));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ═══ 3) กดรับทราบประกาศ ═══════════════════════════════════════════════════════
alter table sbc.news add column if not exists requires_ack boolean not null default false;
create table if not exists sbc.news_acks (
  news_id bigint not null references sbc.news(id) on delete cascade,
  emp_id  text   not null references sbc.employees(emp_id) on delete cascade,
  at      timestamptz not null default now(),
  primary key (news_id, emp_id)
);

create or replace function api.news_acks_mine(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object(
    'required', coalesce((select jsonb_agg(n.id order by n.id desc) from sbc.news n where n.requires_ack and n.status = 'active'
                          and n.publish_at <= now() and (n.expire_at is null or n.expire_at > now())), '[]'::jsonb),
    'acked', coalesce((select jsonb_agg(a.news_id) from sbc.news_acks a join sbc.news n on n.id = a.news_id
                        where a.emp_id = v_emp and n.requires_ack), '[]'::jsonb)));
end $$;

create or replace function api.news_ack(p_token text, p_news_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not exists (select 1 from sbc.news where id = p_news_id and status = 'active' and requires_ack) then return sbc.err('E_NOT_FOUND'); end if;
  insert into sbc.news_acks(news_id, emp_id) values (p_news_id, v_emp) on conflict do nothing;
  if found then perform sbc.log_event(v_emp, 'NEWS_ACK', 'news', p_news_id::text, null, null); end if;
  return sbc.ok(jsonb_build_object('at', (select at from sbc.news_acks where news_id = p_news_id and emp_id = v_emp)));
end $$;

-- ตั้ง "ต้องรับทราบ" (เรียกหลังบันทึกข่าว) · เปิดครั้งแรก = แจ้งเตือนทุกคน
create or replace function api.adm_news_extra(p_token text, p_id bigint, p_requires_ack boolean)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_old boolean; n sbc.news%rowtype;
begin
  v_emp := sbc.admin_emp(p_token, 'news.manage');
  select * into n from sbc.news where id = p_id for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  v_old := n.requires_ack;
  update sbc.news set requires_ack = coalesce(p_requires_ack, false), updated_at = now() where id = p_id;
  if coalesce(p_requires_ack, false) and not v_old and n.status = 'active' then
    insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    values (null, '📌 ประกาศที่ต้องกดรับทราบ: ' || n.title, '📌 Please acknowledge: ' || coalesce(n.title_en, n.title),
            'เปิดอ่านแล้วกด "รับทราบ" ท้ายประกาศ', 'Open it and tap "Acknowledge"', 'news', 'news', p_id::text);
  end if;
  if coalesce(p_requires_ack, false) is distinct from v_old then
    perform sbc.log_event(null, 'NEWS_EXTRA', 'news', p_id::text, null, jsonb_build_object('requires_ack', p_requires_ack), v_emp, 'admin');
  end if;
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_news_ack_report(p_token text, p_news_id bigint)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'news.manage');
  if not exists (select 1 from sbc.news where id = p_news_id) then return sbc.err('E_NOT_FOUND'); end if;
  return sbc.ok(jsonb_build_object(
    'title', (select title from sbc.news where id = p_news_id),
    'total', (select count(*) from sbc.employees where status = 'active'),
    'acked', (select count(*) from sbc.news_acks a join sbc.employees e on e.emp_id = a.emp_id where a.news_id = p_news_id and e.status = 'active'),
    'by_dept', coalesce((select jsonb_agg(jsonb_build_object('dept', coalesce(d.name_th, '-'), 'members', q.m, 'acked', q.a) order by q.a::numeric / q.m, d.name_th)
                from (select e.dept_id, count(*) m, count(a.emp_id) a from sbc.employees e
                        left join sbc.news_acks a on a.emp_id = e.emp_id and a.news_id = p_news_id
                       where e.status = 'active' group by e.dept_id) q left join sbc.departments d on d.id = q.dept_id), '[]'::jsonb),
    'pending', coalesce((select jsonb_agg(jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e),
                  'dept', (select name_th from sbc.departments where id = e.dept_id)) order by e.dept_id nulls last, e.emp_id)
                from sbc.employees e where e.status = 'active'
                 and not exists (select 1 from sbc.news_acks a where a.news_id = p_news_id and a.emp_id = e.emp_id)), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ═══ 4) เอกสารบริษัท (เก็บเป็นลิงก์ — ไฟล์อยู่ Drive/SharePoint เดิม) ═════════════════
create table if not exists sbc.documents (
  id         bigint generated by default as identity primary key,
  title      text not null, title_en text, detail text,
  category   text not null default 'อื่นๆ',
  url        text not null check (url ~ '^https://'),
  dept_id    smallint references sbc.departments(id) on delete set null,
  pinned     boolean not null default false,
  status     text not null default 'active' check (status in ('active', 'draft', 'archived')),
  created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists sbc.document_opens (
  doc_id  bigint not null references sbc.documents(id) on delete cascade,
  emp_id  text   not null references sbc.employees(emp_id) on delete cascade,
  first_at timestamptz not null default now(), last_at timestamptz not null default now(), n int not null default 1,
  primary key (doc_id, emp_id)
);

create or replace function api.documents(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'title_en', d.title_en,
           'detail', d.detail, 'category', d.category, 'pinned', d.pinned, 'team', d.dept_id is not null, 'updated_at', d.updated_at,
           'opened', exists (select 1 from sbc.document_opens o where o.doc_id = d.id and o.emp_id = v_emp))
         order by d.pinned desc, d.category, d.title)
    from sbc.documents d where d.status = 'active' and (d.dept_id is null or d.dept_id = v_dept)), '[]'::jsonb)));
end $$;

-- เปิดเอกสาร: บันทึกการเปิด แล้วคืนลิงก์ (ไม่ส่งลิงก์ในรายการ → นับการเปิดได้จริง)
create or replace function api.doc_open(p_token text, p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_url text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select url into v_url from sbc.documents d where d.id = p_id and d.status = 'active'
     and (d.dept_id is null or d.dept_id = (select dept_id from sbc.employees where emp_id = v_emp));
  if v_url is null then return sbc.err('E_NOT_FOUND'); end if;
  insert into sbc.document_opens(doc_id, emp_id) values (p_id, v_emp)
  on conflict (doc_id, emp_id) do update set last_at = now(), n = sbc.document_opens.n + 1;
  return sbc.ok(jsonb_build_object('url', v_url));
end $$;

create or replace function api.adm_documents(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'news.manage');
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(to_jsonb(d) || jsonb_build_object(
      'dept_th', (select name_th from sbc.departments where id = d.dept_id),
      'openers', (select count(*) from sbc.document_opens o where o.doc_id = d.id)) order by d.status, d.pinned desc, d.category, d.title)
    from sbc.documents d where d.status <> 'archived'), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_document_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint := nullif(p_data->>'id', '')::bigint; v_url text := btrim(coalesce(p_data->>'url', ''));
begin
  v_emp := sbc.admin_emp(p_token, 'news.manage');
  if coalesce(btrim(p_data->>'title'), '') = '' then return sbc.err('E_INVALID', jsonb_build_object('field', 'title')); end if;
  if v_url !~ '^https://[^\s]+$' or length(v_url) > 2000 then return sbc.err('E_INVALID', jsonb_build_object('field', 'url')); end if;
  if v_id is null then
    insert into sbc.documents(title, title_en, detail, category, url, dept_id, pinned, status, created_by)
    values (btrim(p_data->>'title'), nullif(btrim(coalesce(p_data->>'title_en', '')), ''), nullif(btrim(coalesce(p_data->>'detail', '')), ''),
            coalesce(nullif(btrim(coalesce(p_data->>'category', '')), ''), 'อื่นๆ'), v_url, nullif(p_data->>'dept_id', '')::smallint,
            coalesce((p_data->>'pinned')::boolean, false), coalesce(nullif(p_data->>'status', ''), 'active'), v_emp) returning id into v_id;
  else
    update sbc.documents set title = btrim(p_data->>'title'), title_en = nullif(btrim(coalesce(p_data->>'title_en', '')), ''),
           detail = nullif(btrim(coalesce(p_data->>'detail', '')), ''), category = coalesce(nullif(btrim(coalesce(p_data->>'category', '')), ''), 'อื่นๆ'),
           url = v_url, dept_id = nullif(p_data->>'dept_id', '')::smallint, pinned = coalesce((p_data->>'pinned')::boolean, false),
           status = coalesce(nullif(p_data->>'status', ''), 'active'), updated_at = now() where id = v_id;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
  end if;
  perform sbc.log_event(null, 'DOC_SAVE', 'document', v_id::text, null, jsonb_build_object('title', p_data->>'title', 'status', p_data->>'status'), v_emp, 'admin');
  return sbc.ok(jsonb_build_object('id', v_id));
exception
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when invalid_text_representation or check_violation or foreign_key_violation then return sbc.err('E_INVALID', jsonb_build_object('detail', sqlerrm));
end $$;

-- ═══ 5) สมุดรายชื่อ + ผังองค์กร (ไม่ส่งเบอร์/อีเมล) ════════════════════════════════
create or replace function api.directory(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
begin
  if sbc.session_emp(p_token) is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('depts', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name_th', d.name_th, 'name_en', d.name_en,
      'members', (select jsonb_agg(jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th, 'nick_en', e.nick_en,
                     'pos_th', p.name_th, 'pos_en', p.name_en, 'avatar', sbc.file_url(e.avatar_file, 96), 'presence', sbc.presence_of(e.emp_id),
                     'level', sbc.frame_position(e)) order by sbc.frame_position(e) desc, p.name_th nulls last, e.first_th)
                  from sbc.employees e left join sbc.positions p on p.id = e.position_id
                 where e.status = 'active' and e.dept_id is not distinct from d.id)) order by d.sort, d.name_th)
    from (select id, name_th, name_en, sort from sbc.departments where active
          union all select null, 'ไม่ระบุแผนก', 'No department', 32767 where exists (select 1 from sbc.employees where status = 'active' and dept_id is null)) d
    where exists (select 1 from sbc.employees e where e.status = 'active' and e.dept_id is not distinct from d.id)), '[]'::jsonb)));
end $$;

-- ═══ 6) กล่องข้อเสนอแนะ ════════════════════════════════════════════════════════
-- ไม่ระบุตัวตน = ไม่เก็บรหัสพนักงาน · เวลาปัดเป็นชั่วโมง · ไม่ลง event log · โควตารายวันแยกตาราง (ผูกกลับไม่ได้)
create table if not exists sbc.suggestions (
  id          bigint generated by default as identity primary key,
  code        text not null unique,
  emp_id      text references sbc.employees(emp_id) on delete set null,
  category    text not null default 'อื่นๆ',
  body        text not null check (length(body) between 5 and 2000),
  status      text not null default 'new' check (status in ('new', 'reviewing', 'done', 'declined')),
  reply       text, replied_by text, replied_at timestamptz,
  created_at  timestamptz not null default date_trunc('hour', now())
);
create table if not exists sbc.suggestion_limits (
  emp_id text not null references sbc.employees(emp_id) on delete cascade,
  day    date not null,
  n      int  not null default 0,
  primary key (emp_id, day)
);

create or replace function api.suggestion_send(p_token text, p_category text, p_body text, p_anonymous boolean default true)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_code text; v_n int; v_body text := btrim(coalesce(p_body, ''));
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if length(v_body) not between 5 and 2000 then return sbc.err('E_INVALID', jsonb_build_object('field', 'body')); end if;
  insert into sbc.suggestion_limits(emp_id, day, n) values (v_emp, sbc.today_th(), 1)
  on conflict (emp_id, day) do update set n = sbc.suggestion_limits.n + 1 returning n into v_n;
  if v_n > 3 then return sbc.err('E_LIMIT'); end if;
  v_code := upper(encode(extensions.gen_random_bytes(5), 'hex'));
  insert into sbc.suggestions(code, emp_id, category, body)
  values (v_code, case when coalesce(p_anonymous, true) then null else v_emp end, left(coalesce(nullif(btrim(p_category), ''), 'อื่นๆ'), 40), v_body);
  -- แจ้งผู้ดูแล (ไม่ใส่ชื่อผู้ส่ง)
  insert into sbc.notifications(emp_id, title, title_en, kind, ref_type)
  select distinct e.emp_id, '💡 มีข้อเสนอแนะใหม่ (' || left(coalesce(nullif(btrim(p_category), ''), 'อื่นๆ'), 40) || ')', '💡 New suggestion', 'system', 'suggestion_admin'
    from sbc.employees e join sbc.role_perms rp on rp.role = e.role and rp.perm = 'suggestions.manage' where e.status = 'active';
  if not coalesce(p_anonymous, true) then perform sbc.log_event(v_emp, 'SUGGESTION_SEND', 'suggestion', v_code, null, null); end if;
  return sbc.ok(jsonb_build_object('code', v_code));
end $$;
insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('SUGGESTION_SEND', 'app', 'ส่งข้อเสนอแนะ (ระบุชื่อ)', 'Sent a named suggestion', true)
on conflict (code) do nothing;

-- ของฉัน: ที่ระบุชื่อ + ที่ไม่ระบุชื่อ (ดูด้วยรหัสที่เครื่องจำไว้)
drop function if exists api.suggestion_mine(text, text[]);
create or replace function api.suggestion_mine(p_token text, p_codes jsonb default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('code', s.code, 'category', s.category, 'body', s.body,
           'status', s.status, 'reply', s.reply, 'replied_at', s.replied_at, 'created_at', s.created_at, 'anonymous', s.emp_id is null) order by s.id desc)
    from sbc.suggestions s where s.emp_id = v_emp
       or s.code in (select x #>> '{}' from jsonb_array_elements(case when jsonb_typeof(p_codes) = 'array' then p_codes else '[]'::jsonb end) x limit 50)), '[]'::jsonb)));
end $$;

create or replace function api.adm_suggestions(p_token text, p_status text default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'suggestions.manage');
  return sbc.ok(jsonb_build_object(
    'counts', (select jsonb_object_agg(status, n) from (select status, count(*) n from sbc.suggestions group by status) c),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'code', s.code, 'category', s.category, 'body', s.body, 'status', s.status,
             'reply', s.reply, 'replied_at', s.replied_at, 'created_at', s.created_at,
             'by', case when s.emp_id is not null then (select sbc.display_name(e) || ' (' || e.emp_id || ')' from sbc.employees e where e.emp_id = s.emp_id) end,
             'replied_by', (select sbc.display_name(e) from sbc.employees e where e.emp_id = s.replied_by)) order by s.id desc)
      from (select * from sbc.suggestions where p_status is null or status = p_status order by id desc limit 300) s), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_suggestion_update(p_token text, p_id bigint, p_status text, p_reply text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; s sbc.suggestions%rowtype; v_reply text := nullif(btrim(coalesce(p_reply, '')), '');
begin
  v_emp := sbc.admin_emp(p_token, 'suggestions.manage');
  if p_status not in ('new', 'reviewing', 'done', 'declined') then return sbc.err('E_INVALID'); end if;
  update sbc.suggestions set status = p_status,
         reply = coalesce(v_reply, reply), replied_by = case when v_reply is not null then v_emp else replied_by end,
         replied_at = case when v_reply is not null then now() else replied_at end
   where id = p_id returning * into s;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if v_reply is not null and s.emp_id is not null then
    insert into sbc.notifications(emp_id, title, title_en, body, kind, ref_type, ref_id)
    values (s.emp_id, '💡 ข้อเสนอแนะของคุณได้รับคำตอบแล้ว', '💡 Your suggestion got a reply', left(v_reply, 200), 'system', 'suggestion', s.code);
  end if;
  perform sbc.log_event(null, 'SUGGESTION_REPLY', 'suggestion', p_id::text, null, jsonb_build_object('status', p_status, 'replied', v_reply is not null), v_emp, 'admin');
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

insert into sbc.migrations(name) values ('022_new_systems') on conflict do nothing;
