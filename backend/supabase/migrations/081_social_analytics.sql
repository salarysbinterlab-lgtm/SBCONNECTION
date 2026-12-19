-- =====================================================================
-- 081_social_analytics.sql — Social Engagement Dashboard & Executive Report
--   · รองรับ Facebook Page + Instagram Business (Auto-Sync via Meta Graph API)
--     และ TikTok / Manual / CSV Import
--   · เทียบยอด Social Reach & Engagement ซ้อนกับกิจกรรม/ภารกิจใน SB CARE รายวัน
-- =====================================================================

create table if not exists sbc.social_metrics_daily (
  day           date not null,
  platform      text not null check (platform in ('facebook', 'instagram', 'tiktok')),
  followers     int  not null default 0,
  new_followers int  not null default 0,
  reach         int  not null default 0,
  impressions   int  not null default 0,
  engagements   int  not null default 0,
  likes         int  not null default 0,
  comments      int  not null default 0,
  shares        int  not null default 0,
  clicks        int  not null default 0,
  views         int  not null default 0,
  source        text not null default 'manual' check (source in ('api', 'manual', 'csv', 'demo')),
  note          text,
  updated_at    timestamptz not null default now(),
  primary key (day, platform)
);
create index if not exists ix_social_daily_day on sbc.social_metrics_daily (day desc, platform);

create table if not exists sbc.social_posts (
  id           bigint generated always as identity primary key,
  platform     text not null check (platform in ('facebook', 'instagram', 'tiktok')),
  post_id      text not null unique,
  title        text not null default '',
  permalink    text,
  thumb        text,
  published_at timestamptz not null default now(),
  reach        int  not null default 0,
  likes        int  not null default 0,
  comments     int  not null default 0,
  shares       int  not null default 0,
  views        int  not null default 0,
  engagements  int  not null default 0,
  source       text not null default 'manual' check (source in ('api', 'manual', 'csv', 'demo')),
  updated_at   timestamptz not null default now()
);
create index if not exists ix_social_posts_pub on sbc.social_posts (published_at desc);

create table if not exists sbc.social_sync_log (
  id          bigint generated always as identity primary key,
  platform    text not null,
  status      text not null default 'ok',
  rows_synced int  not null default 0,
  message     text,
  at          timestamptz not null default now()
);

-- ── 1) แอดมิน: Dashboard + เปรียบเทียบ Before/After + เทียบกิจกรรมใน SB CARE ─────────
create or replace function api.adm_social_dashboard(
  p_token    text,
  p_days     int  default 30,
  p_platform text default 'all'
) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_days int; v_plat text; v_end date; v_start date; v_prev_start date;
        v_cur jsonb; v_prev jsonb; v_series jsonb; v_by_plat jsonb; v_posts jsonb; v_sync jsonb;
        v_followers int := 0; v_demo_cnt int := 0;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.has_perm(v_emp, 'admin.view') then return sbc.err('E_FORBIDDEN'); end if;

  v_days := least(180, greatest(7, coalesce(p_days, 30)));
  v_plat := case when p_platform in ('facebook', 'instagram', 'tiktok') then p_platform else 'all' end;
  v_end := sbc.today_th();
  v_start := v_end - (v_days - 1);
  v_prev_start := v_start - v_days;

  -- ยอดผู้ติดตามล่าสุดของแต่ละแพลตฟอร์ม (รวมหรือเฉพาะแพลตฟอร์มที่เลือก)
  select coalesce(sum(latest_f), 0)::int into v_followers from (
    select distinct on (platform) followers as latest_f
      from sbc.social_metrics_daily
     where (v_plat = 'all' or platform = v_plat)
       and day <= v_end
     order by platform, day desc
  ) t;

  -- KPI ช่วงปัจจุบัน
  select jsonb_build_object(
    'reach', coalesce(sum(reach), 0)::bigint,
    'impressions', coalesce(sum(impressions), 0)::bigint,
    'engagements', coalesce(sum(engagements), 0)::bigint,
    'likes', coalesce(sum(likes), 0)::bigint,
    'comments', coalesce(sum(comments), 0)::bigint,
    'shares', coalesce(sum(shares), 0)::bigint,
    'views', coalesce(sum(views), 0)::bigint,
    'new_followers', coalesce(sum(new_followers), 0)::bigint,
    'days_with_data', count(distinct day)::int
  ) into v_cur
  from sbc.social_metrics_daily
  where day between v_start and v_end and (v_plat = 'all' or platform = v_plat);

  -- KPI ช่วงก่อนหน้า (สำหรับเทียบ Before / After)
  select jsonb_build_object(
    'reach', coalesce(sum(reach), 0)::bigint,
    'engagements', coalesce(sum(engagements), 0)::bigint,
    'likes', coalesce(sum(likes), 0)::bigint,
    'comments', coalesce(sum(comments), 0)::bigint,
    'shares', coalesce(sum(shares), 0)::bigint,
    'new_followers', coalesce(sum(new_followers), 0)::bigint
  ) into v_prev
  from sbc.social_metrics_daily
  where day >= v_prev_start and day < v_start and (v_plat = 'all' or platform = v_plat);

  -- ซีรีส์รายวัน: Social Metrics ซ้อนกับกิจกรรมใน SB CARE (เช็คอิน+ข่าว+ภารกิจ+ชื่นชม+QR)
  with ds as (
    select generate_series(v_start, v_end, interval '1 day')::date as d
  ),
  sm as (
    select day,
           sum(reach)::int as reach,
           sum(engagements)::int as engagements,
           sum(likes)::int as likes,
           sum(comments)::int as comments,
           sum(shares)::int as shares,
           sum(views)::int as views,
           max(followers)::int as followers
      from sbc.social_metrics_daily
     where day between v_start and v_end and (v_plat = 'all' or platform = v_plat)
     group by day
  ),
  sb_m as (
    select (coalesce(reviewed_at, created_at) at time zone 'Asia/Bangkok')::date as d, count(*)::int as n
      from sbc.mission_submissions
     where status = 'approved'
       and (coalesce(reviewed_at, created_at) at time zone 'Asia/Bangkok')::date between v_start and v_end
     group by 1
  ),
  sb_c as (
    select (at at time zone 'Asia/Bangkok')::date as d, count(*)::int as n
      from sbc.checkins
     where (at at time zone 'Asia/Bangkok')::date between v_start and v_end
     group by 1
  ),
  sb_n as (
    select (at at time zone 'Asia/Bangkok')::date as d, count(*)::int as n
      from sbc.news_reads
     where (at at time zone 'Asia/Bangkok')::date between v_start and v_end
     group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'day', to_char(ds.d, 'YYYY-MM-DD'),
    'label', to_char(ds.d, 'DD/MM'),
    'reach', coalesce(sm.reach, 0),
    'engagements', coalesce(sm.engagements, 0),
    'likes', coalesce(sm.likes, 0),
    'comments', coalesce(sm.comments, 0),
    'shares', coalesce(sm.shares, 0),
    'views', coalesce(sm.views, 0),
    'followers', coalesce(sm.followers, 0),
    'sb_missions', coalesce(sb_m.n, 0),
    'sb_actions', coalesce(sb_m.n, 0) + coalesce(sb_c.n, 0) + coalesce(sb_n.n, 0)
  ) order by ds.d), '[]'::jsonb) into v_series
  from ds
  left join sm on sm.day = ds.d
  left join sb_m on sb_m.d = ds.d
  left join sb_c on sb_c.d = ds.d
  left join sb_n on sb_n.d = ds.d;

  -- แยกตามแพลตฟอร์ม
  select coalesce(jsonb_agg(jsonb_build_object(
    'platform', p.platform,
    'reach', coalesce(sum(m.reach), 0)::bigint,
    'engagements', coalesce(sum(m.engagements), 0)::bigint,
    'likes', coalesce(sum(m.likes), 0)::bigint,
    'comments', coalesce(sum(m.comments), 0)::bigint,
    'shares', coalesce(sum(m.shares), 0)::bigint,
    'views', coalesce(sum(m.views), 0)::bigint,
    'followers', coalesce((select followers from sbc.social_metrics_daily x where x.platform = p.platform order by day desc limit 1), 0)
  ) order by p.ord), '[]'::jsonb) into v_by_plat
  from (values ('facebook', 1), ('instagram', 2), ('tiktok', 3)) as p(platform, ord)
  left join sbc.social_metrics_daily m
    on m.platform = p.platform and m.day between v_start and v_end
  group by p.platform, p.ord;

  -- Top Posts
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'platform', platform, 'post_id', post_id, 'title', title,
    'permalink', permalink, 'thumb', thumb, 'published_at', published_at,
    'reach', reach, 'likes', likes, 'comments', comments, 'shares', shares,
    'views', views, 'engagements', engagements, 'source', source
  ) order by engagements desc, reach desc, published_at desc), '[]'::jsonb) into v_posts
  from (
    select * from sbc.social_posts
     where (v_plat = 'all' or platform = v_plat)
       and (published_at at time zone 'Asia/Bangkok')::date >= v_start - 30
     order by engagements desc, reach desc
     limit 15
  ) sp;

  -- ประวัติซิงก์ล่าสุด
  select coalesce(jsonb_agg(jsonb_build_object(
    'platform', platform, 'status', status, 'rows_synced', rows_synced, 'message', message, 'at', at
  ) order by at desc), '[]'::jsonb) into v_sync
  from (select * from sbc.social_sync_log order by at desc limit 5) sl;

  select count(*)::int into v_demo_cnt from sbc.social_metrics_daily where source = 'demo';

  return sbc.ok(jsonb_build_object(
    'days', v_days,
    'platform', v_plat,
    'from', to_char(v_start, 'YYYY-MM-DD'),
    'to', to_char(v_end, 'YYYY-MM-DD'),
    'followers', v_followers,
    'current', v_cur,
    'previous', v_prev,
    'series', v_series,
    'by_platform', v_by_plat,
    'posts', v_posts,
    'sync_log', v_sync,
    'has_demo', v_demo_cnt > 0
  ));
end $$;

-- ── 2) แอดมิน: บันทึกยอดรายวัน (Manual / แก้ไข) ─────────────────────────────────────
create or replace function api.adm_social_save_day(
  p_token         text,
  p_day           date,
  p_platform      text,
  p_followers     int  default 0,
  p_new_followers int  default 0,
  p_reach         int  default 0,
  p_engagements   int  default 0,
  p_likes         int  default 0,
  p_comments      int  default 0,
  p_shares        int  default 0,
  p_views         int  default 0,
  p_note          text default null
) returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_eng int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.has_perm(v_emp, 'news.manage') then return sbc.err('E_FORBIDDEN'); end if;
  if p_platform not in ('facebook', 'instagram', 'tiktok') or p_day is null then return sbc.err('E_INVALID'); end if;

  v_eng := greatest(coalesce(p_engagements, 0), coalesce(p_likes, 0) + coalesce(p_comments, 0) + coalesce(p_shares, 0));
  insert into sbc.social_metrics_daily (day, platform, followers, new_followers, reach, engagements, likes, comments, shares, views, source, note, updated_at)
  values (p_day, p_platform, greatest(0, coalesce(p_followers, 0)), coalesce(p_new_followers, 0),
          greatest(0, coalesce(p_reach, 0)), greatest(0, v_eng), greatest(0, coalesce(p_likes, 0)),
          greatest(0, coalesce(p_comments, 0)), greatest(0, coalesce(p_shares, 0)), greatest(0, coalesce(p_views, 0)),
          'manual', nullif(btrim(coalesce(p_note, '')), ''), now())
  on conflict (day, platform) do update set
    followers = excluded.followers, new_followers = excluded.new_followers, reach = excluded.reach,
    engagements = excluded.engagements, likes = excluded.likes, comments = excluded.comments,
    shares = excluded.shares, views = excluded.views, source = 'manual', note = excluded.note, updated_at = now();
  return sbc.ok(jsonb_build_object('saved', true));
end $$;

-- ── 3) แอดมิน: นำเข้าหลายแถวจาก CSV (Facebook / IG / TikTok Studio) ──────────────────
create or replace function api.adm_social_import_bulk(p_token text, p_rows jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; r jsonb; v_cnt int := 0; v_plat text; v_day date; v_eng int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.has_perm(v_emp, 'news.manage') then return sbc.err('E_FORBIDDEN'); end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then return sbc.err('E_INVALID'); end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    v_plat := lower(coalesce(r->>'platform', ''));
    if v_plat not in ('facebook', 'instagram', 'tiktok') then continue; end if;
    begin v_day := (r->>'day')::date; exception when others then continue; end;
    v_eng := greatest(coalesce((r->>'engagements')::int, 0),
      coalesce((r->>'likes')::int, 0) + coalesce((r->>'comments')::int, 0) + coalesce((r->>'shares')::int, 0));
    insert into sbc.social_metrics_daily (day, platform, followers, new_followers, reach, engagements, likes, comments, shares, views, source, updated_at)
    values (v_day, v_plat, greatest(0, coalesce((r->>'followers')::int, 0)), coalesce((r->>'new_followers')::int, 0),
            greatest(0, coalesce((r->>'reach')::int, 0)), greatest(0, v_eng), greatest(0, coalesce((r->>'likes')::int, 0)),
            greatest(0, coalesce((r->>'comments')::int, 0)), greatest(0, coalesce((r->>'shares')::int, 0)),
            greatest(0, coalesce((r->>'views')::int, 0)), 'csv', now())
    on conflict (day, platform) do update set
      followers = greatest(excluded.followers, sbc.social_metrics_daily.followers),
      new_followers = excluded.new_followers, reach = excluded.reach, engagements = excluded.engagements,
      likes = excluded.likes, comments = excluded.comments, shares = excluded.shares, views = excluded.views,
      source = 'csv', updated_at = now();
    v_cnt := v_cnt + 1;
  end loop;
  insert into sbc.social_sync_log(platform, status, rows_synced, message) values ('csv', 'ok', v_cnt, 'CSV import by ' || v_emp);
  return sbc.ok(jsonb_build_object('imported', v_cnt));
end $$;

-- ── 4) แอดมิน: ใส่/ล้างข้อมูลตัวอย่าง 14 วัน (เพื่อให้พรีวิว Dashboard ได้ทันทีก่อนใส่ API) ──
create or replace function api.adm_social_demo(p_token text, p_clear boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_end date := sbc.today_th(); i int; v_d date;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.has_perm(v_emp, 'news.manage') then return sbc.err('E_FORBIDDEN'); end if;

  delete from sbc.social_metrics_daily where source = 'demo';
  delete from sbc.social_posts where source = 'demo';
  if coalesce(p_clear, false) then
    return sbc.ok(jsonb_build_object('cleared', true));
  end if;

  for i in 0..27 loop
    v_d := v_end - (27 - i);
    -- Facebook (โตขึ้นในช่วง 14 วันหลัง)
    insert into sbc.social_metrics_daily (day, platform, followers, new_followers, reach, engagements, likes, comments, shares, views, source)
    values (v_d, 'facebook', 4200 + i * 14, 8 + (i % 7) * 3,
            1200 + i * 65 + ((i % 4) * 180), 95 + i * 9 + ((i % 3) * 28),
            65 + i * 6, 18 + i * 2, 12 + i, 850 + i * 40, 'demo')
    on conflict (day, platform) do nothing;
    -- Instagram
    insert into sbc.social_metrics_daily (day, platform, followers, new_followers, reach, engagements, likes, comments, shares, views, source)
    values (v_d, 'instagram', 1850 + i * 9, 5 + (i % 5) * 2,
            780 + i * 42 + ((i % 3) * 120), 68 + i * 6 + ((i % 4) * 15),
            52 + i * 4, 10 + i, 6 + (i / 2), 620 + i * 32, 'demo')
    on conflict (day, platform) do nothing;
    -- TikTok
    insert into sbc.social_metrics_daily (day, platform, followers, new_followers, reach, engagements, likes, comments, shares, views, source)
    values (v_d, 'tiktok', 2900 + i * 18, 12 + (i % 6) * 4,
            1950 + i * 110 + ((i % 5) * 320), 140 + i * 12 + ((i % 4) * 35),
            105 + i * 9, 20 + i * 2, 15 + i, 2400 + i * 150, 'demo')
    on conflict (day, platform) do nothing;
  end loop;

  insert into sbc.social_posts (platform, post_id, title, permalink, published_at, reach, likes, comments, shares, views, engagements, source) values
    ('facebook', 'demo_fb_1', '[ตัวอย่าง] กิจกรรม SB Interlab Open House & ทีมแล็บคุณภาพ', 'https://facebook.com', now() - interval '2 days', 6420, 412, 68, 94, 4800, 574, 'demo'),
    ('tiktok',   'demo_tt_1', '[ตัวอย่าง] พาทัวร์ห้องแล็บ SB 30 วิ เบื้องหลังการผลิตสกินแคร์', 'https://tiktok.com', now() - interval '4 days', 14200, 980, 84, 156, 18500, 1220, 'demo'),
    ('instagram','demo_ig_1', '[ตัวอย่าง] รีวิวสูตรใหม่ประจำซีซัน — Behind the Scenes', 'https://instagram.com', now() - interval '5 days', 3850, 310, 42, 38, 3100, 390, 'demo'),
    ('facebook', 'demo_fb_2', '[ตัวอย่าง] แคมเปญแชร์โพสต์รับแต้ม SB CARE กับเพื่อนร่วมงาน', 'https://facebook.com', now() - interval '7 days', 5180, 355, 51, 88, 3600, 494, 'demo')
  on conflict (post_id) do nothing;

  return sbc.ok(jsonb_build_object('seeded', true));
end $$;

-- ── 5) System RPC สำหรับ Apps Script Sidecar (Meta Graph API Auto-Sync) ───────────────
create or replace function api.sys_social_upsert(
  p_platform text,
  p_metrics  jsonb default '[]'::jsonb,
  p_posts    jsonb default '[]'::jsonb,
  p_status   text  default 'ok',
  p_message  text  default null
) returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare r jsonb; v_m int := 0; v_p int := 0; v_day date; v_eng int;
begin
  if current_user not in ('service_role', 'postgres') then return sbc.err('E_FORBIDDEN'); end if;
  if p_platform not in ('facebook', 'instagram', 'tiktok') then return sbc.err('E_INVALID'); end if;

  if p_metrics is not null and jsonb_typeof(p_metrics) = 'array' then
    for r in select * from jsonb_array_elements(p_metrics) loop
      begin v_day := (r->>'day')::date; exception when others then continue; end;
      v_eng := greatest(coalesce((r->>'engagements')::int, 0),
        coalesce((r->>'likes')::int, 0) + coalesce((r->>'comments')::int, 0) + coalesce((r->>'shares')::int, 0));
      insert into sbc.social_metrics_daily (day, platform, followers, new_followers, reach, impressions, engagements, likes, comments, shares, clicks, views, source, updated_at)
      values (v_day, p_platform, greatest(0, coalesce((r->>'followers')::int, 0)), coalesce((r->>'new_followers')::int, 0),
              greatest(0, coalesce((r->>'reach')::int, 0)), greatest(0, coalesce((r->>'impressions')::int, 0)),
              greatest(0, v_eng), greatest(0, coalesce((r->>'likes')::int, 0)), greatest(0, coalesce((r->>'comments')::int, 0)),
              greatest(0, coalesce((r->>'shares')::int, 0)), greatest(0, coalesce((r->>'clicks')::int, 0)),
              greatest(0, coalesce((r->>'views')::int, 0)), 'api', now())
      on conflict (day, platform) do update set
        followers = case when excluded.followers > 0 then excluded.followers else sbc.social_metrics_daily.followers end,
        new_followers = excluded.new_followers, reach = excluded.reach, impressions = excluded.impressions,
        engagements = excluded.engagements, likes = excluded.likes, comments = excluded.comments,
        shares = excluded.shares, clicks = excluded.clicks, views = excluded.views, source = 'api', updated_at = now();
      v_m := v_m + 1;
    end loop;
  end if;

  if p_posts is not null and jsonb_typeof(p_posts) = 'array' then
    for r in select * from jsonb_array_elements(p_posts) loop
      if coalesce(r->>'post_id', '') = '' then continue; end if;
      v_eng := greatest(coalesce((r->>'engagements')::int, 0),
        coalesce((r->>'likes')::int, 0) + coalesce((r->>'comments')::int, 0) + coalesce((r->>'shares')::int, 0));
      insert into sbc.social_posts (platform, post_id, title, permalink, thumb, published_at, reach, likes, comments, shares, views, engagements, source, updated_at)
      values (p_platform, r->>'post_id', left(coalesce(r->>'title', ''), 240), r->>'permalink', r->>'thumb',
              coalesce((r->>'published_at')::timestamptz, now()), greatest(0, coalesce((r->>'reach')::int, 0)),
              greatest(0, coalesce((r->>'likes')::int, 0)), greatest(0, coalesce((r->>'comments')::int, 0)),
              greatest(0, coalesce((r->>'shares')::int, 0)), greatest(0, coalesce((r->>'views')::int, 0)),
              greatest(0, v_eng), 'api', now())
      on conflict (post_id) do update set
        title = excluded.title, permalink = excluded.permalink, thumb = coalesce(excluded.thumb, sbc.social_posts.thumb),
        reach = excluded.reach, likes = excluded.likes, comments = excluded.comments, shares = excluded.shares,
        views = excluded.views, engagements = excluded.engagements, source = 'api', updated_at = now();
      v_p := v_p + 1;
    end loop;
  end if;

  insert into sbc.social_sync_log(platform, status, rows_synced, message)
  values (p_platform, coalesce(p_status, 'ok'), v_m + v_p, coalesce(p_message, 'metrics=' || v_m || ', posts=' || v_p));
  return sbc.ok(jsonb_build_object('metrics', v_m, 'posts', v_p));
end $$;
