-- =============================================================================
-- 069_feed_news_mission_v2.sql — Phase 6 (ข้อ 7, 8, 9, 11)
-- -----------------------------------------------------------------------------
--   ข้อ 11: ประกาศปักหมุดถาวรเหนือฟีด รองรับรูป 1–8 รูป + เลือก Layout ได้ 8 แบบ (รวม 4/4)
--   ข้อ 7,8,9: Link Preview (OG) บนข่าวและภารกิจ · ข่าวปกติบังคับอ่าน 20–30 วิ (ตรวจฝั่ง SQL)
--              ข่าวแบบลิงก์โซเชียล (Facebook/TikTok) กดเข้าไปดูได้แต้มทันที
-- =============================================================================

-- ── 1) โครงสร้างคอลัมน์ใหม่บน sbc.news และ sbc.missions ─────────────────────────
alter table sbc.news add column if not exists images jsonb not null default '[]'::jsonb;
alter table sbc.news add column if not exists layout text not null default 'auto';
alter table sbc.news add column if not exists link_url text;
alter table sbc.news add column if not exists link_preview jsonb;
alter table sbc.news add column if not exists read_sec int not null default 25;

alter table sbc.news drop constraint if exists news_layout_chk;
alter table sbc.news add constraint news_layout_chk
  check (layout in ('auto', 'single', 'grid2', 'grid3', 'grid4', 'grid44', 'hero', 'mosaic'));

alter table sbc.news drop constraint if exists news_read_sec_chk;
alter table sbc.news add constraint news_read_sec_chk check (read_sec between 0 and 120);

alter table sbc.missions add column if not exists link_preview jsonb;

-- ตารางบันทึกเวลาเปิดอ่านข่าว (กันยิง api.news_read ข้ามเวลาอ่าน)
create table if not exists sbc.news_opens (
  emp_id    text not null references sbc.employees(emp_id) on delete cascade,
  news_id   bigint not null references sbc.news(id) on delete cascade,
  opened_at timestamptz not null default now(),
  primary key (emp_id, news_id)
);
alter table sbc.news_opens enable row level security;

insert into sbc.messages(code, th, en) values
  ('E_READ_WAIT', 'กรุณาอ่านข่าวให้ครบเวลาที่กำหนดก่อนรับแต้ม', 'Please finish reading for the required time before claiming points')
on conflict (code) do update set th = excluded.th, en = excluded.en;

-- แปลง array ของ Drive file IDs → array ของ URL
create or replace function sbc.file_urls(p_files jsonb, p_size int default 800)
returns jsonb language sql immutable as $$
  select coalesce((
    select jsonb_agg(sbc.file_url(x, p_size))
      from jsonb_array_elements_text(case when jsonb_typeof(p_files) = 'array' then p_files else '[]'::jsonb end) x
     where btrim(x) <> ''
  ), '[]'::jsonb)
$$;

-- ── 2) ข่าวปักหมุดถาวรเหนือฟีด (อัปเดต sbc.feed_pinned จาก 036) ───────────────────
create or replace function sbc.feed_pinned(p_emp text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select coalesce((select jsonb_agg(jsonb_build_object(
           'id', n.id, 'type', 'news', 'k', 'news:' || n.id, 'title', n.title, 'title_en', n.title_en,
           'body', n.body, 'body_en', n.body_en, 'image', sbc.file_url(n.image_file, 1000),
           'images', sbc.file_urls(n.images, 1000), 'layout', n.layout,
           'link_url', n.link_url, 'link_preview', n.link_preview, 'read_sec', n.read_sec,
           'points', n.points, 'pinned', true, 'requires_ack', n.requires_ack, 'at', n.publish_at,
           'read', exists (select 1 from sbc.news_reads r where r.emp_id = p_emp and r.news_id = n.id),
           'author', (select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96))
                        from sbc.employees e where e.emp_id = n.created_by),
           'social', sbc.reaction_summary('news', n.id, p_emp)) order by n.publish_at desc)
     from sbc.news n where n.status = 'active' and n.pinned and n.publish_at <= now() and (n.expire_at is null or n.expire_at > now())), '[]'::jsonb)
$$;

-- ── 3) รายการข่าว (อัปเดต api.news_list จาก 012) ─────────────────────────────────
create or replace function api.news_list(p_token text, p_limit int default 20, p_before_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', n.id, 'title', n.title, 'title_en', n.title_en, 'body', n.body, 'body_en', n.body_en,
             'image', sbc.file_url(n.image_file, 1000), 'images', sbc.file_urls(n.images, 1000), 'layout', n.layout,
             'link_url', n.link_url, 'link_preview', n.link_preview, 'read_sec', n.read_sec,
             'points', n.points, 'pinned', n.pinned, 'requires_ack', n.requires_ack, 'publish_at', n.publish_at,
             'read', exists(select 1 from sbc.news_reads r where r.emp_id = v_emp and r.news_id = n.id),
             'author', (select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96))
                          from sbc.employees e where e.emp_id = n.created_by),
             'social', sbc.reaction_summary('news', n.id, v_emp)) x
      from sbc.news n
     where n.status = 'active' and n.publish_at <= now() and (n.expire_at is null or n.expire_at > now())
       and (p_before_id is null or n.id < p_before_id)
     order by n.pinned desc, n.publish_at desc, n.id desc
     limit least(greatest(coalesce(p_limit, 20), 1), 50)) t), '[]'::jsonb)));
end $$;

-- ── 4) เปิดอ่านข่าว + ตรวจเวลาอ่าน 20–30 วิ (ข่าวลิงก์ได้แต้มทันที) ──────────────────
create or replace function api.news_open(p_token text, p_news_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; n sbc.news%rowtype; v_at timestamptz; v_need int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into n from sbc.news where id = p_news_id and status = 'active' and publish_at <= now();
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  insert into sbc.news_opens(emp_id, news_id, opened_at) values (v_emp, n.id, now()) on conflict do nothing;
  select opened_at into v_at from sbc.news_opens where emp_id = v_emp and news_id = n.id;
  v_need := case when coalesce(n.link_url, '') <> '' or n.points <= 0 then 0 else greatest(coalesce(n.read_sec, 25), 0) end;
  return sbc.ok(jsonb_build_object(
    'opened_at', v_at,
    'read_sec', v_need,
    'left_sec', greatest(0, v_need - floor(extract(epoch from now() - v_at))::int),
    'is_link', coalesce(n.link_url, '') <> ''
  ));
end $$;

create or replace function api.news_read(p_token text, p_news_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; n sbc.news%rowtype; v_bal int; v_at timestamptz; v_need int; v_left int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into n from sbc.news where id = p_news_id and status = 'active' and publish_at <= now();
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if exists (select 1 from sbc.news_reads where emp_id = v_emp and news_id = n.id) then
    return sbc.ok(jsonb_build_object('points', 0, 'already', true));
  end if;

  -- ข่าวปกติ (ไม่มี link_url) ที่มีแต้มและตั้ง read_sec > 0 → ตรวจว่าเปิดอ่านครบเวลาแล้วจริง
  v_need := case when coalesce(n.link_url, '') <> '' or n.points <= 0 then 0 else greatest(coalesce(n.read_sec, 25), 0) end;
  if v_need > 0 then
    select opened_at into v_at from sbc.news_opens where emp_id = v_emp and news_id = n.id;
    if v_at is null then
      insert into sbc.news_opens(emp_id, news_id, opened_at) values (v_emp, n.id, now()) on conflict do nothing;
      return sbc.err('E_READ_WAIT', jsonb_build_object('left_sec', v_need));
    end if;
    v_left := greatest(0, (v_need - 2) - floor(extract(epoch from now() - v_at))::int);
    if v_left > 0 then
      return sbc.err('E_READ_WAIT', jsonb_build_object('left_sec', v_left));
    end if;
  end if;

  insert into sbc.news_reads(emp_id, news_id, points) values (v_emp, n.id, n.points) on conflict do nothing;
  if not found then return sbc.ok(jsonb_build_object('points', 0, 'already', true)); end if;
  v_bal := sbc.add_points(v_emp, n.points, 'NEWS_READ', 'news', n.id::text);
  if n.points = 0 then perform sbc.log_event(v_emp, 'NEWS_READ', 'news', n.id::text, 0); end if;
  return sbc.ok(jsonb_build_object('points', n.points, 'balance', v_bal, 'already', false));
end $$;

-- ── 5) รายการภารกิจ: คืน link_preview ด้วย (เขียนทับ 021) ─────────────────────────
create or replace function api.mission_list(p_token text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x order by (x->>'sort_key')) from (
    select jsonb_build_object('id', m.id, 'title', m.title, 'title_en', m.title_en, 'detail', m.detail, 'detail_en', m.detail_en,
             'image', sbc.file_url(m.image_file, 800), 'link_url', m.link_url, 'link_preview', m.link_preview,
             'points', m.points, 'needs_evidence', m.needs_evidence, 'needs_approval', m.needs_approval, 'max_per_user', m.max_per_user,
             'end_at', m.end_at, 'period', m.period, 'resets_at', sbc.mission_period_next(m.period),
             'team', m.dept_id is not null,
             'team_done', case when m.dept_id is not null then (select count(distinct s.emp_id) from sbc.mission_submissions s join sbc.employees e on e.emp_id = s.emp_id
                                 where s.mission_id = m.id and s.status = 'approved' and e.dept_id = m.dept_id and s.created_at >= sbc.mission_period_start(m.period)) end,
             'team_size', case when m.dept_id is not null then (select count(*) from sbc.employees e where e.status = 'active' and e.dept_id = m.dept_id) end,
             'done', (select count(*) from sbc.mission_submissions s where s.mission_id = m.id and s.emp_id = v_emp and s.status = 'approved'
                        and s.created_at >= sbc.mission_period_start(m.period)),
             'pending', (select count(*) from sbc.mission_submissions s where s.mission_id = m.id and s.emp_id = v_emp and s.status = 'pending'
                        and s.created_at >= sbc.mission_period_start(m.period)),
             'sort_key', to_char(coalesce(m.end_at, 'infinity'::timestamptz), 'YYYYMMDDHH24MI') || lpad(m.id::text, 12, '0')) x
      from sbc.missions m
     where m.status = 'active' and (m.start_at is null or m.start_at <= now()) and (m.end_at is null or m.end_at > now())
       and (m.dept_id is null or m.dept_id = v_dept)) t), '[]'::jsonb)));
end $$;

-- ── 6) Admin Extra RPCs สำหรับบันทึกภาพหลายรูป/Layout/Link Preview/เวลาอ่าน ─────────
create or replace function api.adm_news_v2_extra(
  p_token text, p_id bigint, p_images jsonb default null, p_layout text default 'auto',
  p_link_url text default null, p_link_preview jsonb default null, p_read_sec int default 25
) returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_imgs jsonb := '[]'::jsonb; v_lay text := coalesce(nullif(btrim(p_layout), ''), 'auto');
        v_url text := nullif(btrim(coalesce(p_link_url, '')), '');
        v_sec int := least(120, greatest(0, coalesce(p_read_sec, 25)));
begin
  v_emp := sbc.admin_emp(p_token, 'news.manage');
  if v_lay not in ('auto', 'single', 'grid2', 'grid3', 'grid4', 'grid44', 'hero', 'mosaic') then return sbc.err('E_INVALID'); end if;
  if v_url is not null and v_url !~ '^https?://' then return sbc.err('E_INVALID'); end if;
  if p_images is not null and jsonb_typeof(p_images) = 'array' then
    select coalesce(jsonb_agg(x), '[]'::jsonb) into v_imgs
      from (select btrim(e) x from jsonb_array_elements_text(p_images) e where btrim(e) <> '' limit 8) q;
  end if;
  update sbc.news
     set images = v_imgs, layout = v_lay, link_url = v_url,
         link_preview = case when v_url is null then null else p_link_preview end,
         read_sec = v_sec, updated_at = now()
   where id = p_id;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_mission_preview(p_token text, p_id bigint, p_preview jsonb default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'missions.manage');
  update sbc.missions set link_preview = p_preview, updated_at = now() where id = p_id;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

insert into sbc.migrations(name) values ('069_feed_news_mission_v2') on conflict do nothing;
notify pgrst, 'reload schema';
