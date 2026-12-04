-- =============================================================================
-- 013_medals_kudos.sql — เฟส B1: เหรียญ (แอดมินตั้งเกณฑ์/แต้ม) · ชื่นชมเพื่อน (ปุ่มในโปรไฟล์ ไม่ขึ้นฟีด)
--                         · วันเกิด/ครบรอบงาน/คนใหม่ · หน้าโปรไฟล์คนอื่น · นับวันเข้าแอปติดกัน
--   เหรียญ: ระดับ bronze / silver / gold / platinum / diamond · ตรา (emblem) หลายแบบ
--   ได้อัตโนมัติเมื่อถึงเกณฑ์ (ตอนเปิดแอป / ชื่นชม / ทุกชั่วโมงจาก Apps Script) หรือแอดมินมอบเอง (แบบ manual)
--   เปิดระบบครั้งแรก: ใครเข้าเกณฑ์อยู่แล้วได้เหรียญ แต่ไม่ได้แต้มย้อนหลัง (กันแต้มพองวันขึ้นระบบ)
--   วันเกิด (birth_date เพิ่มใน 006 + Sheet EMPLOYEES): แสดงแค่วัน/เดือน และเจ้าตัวปิดได้ (prefs.show_birthday)
-- รันซ้ำได้
-- =============================================================================

insert into sbc.role_perms(role, perm) values ('admin', 'medals.manage'), ('dev', 'medals.manage')
on conflict do nothing;

insert into sbc.settings(key, value, description, is_public) values
  ('medals.enabled',    'true'::jsonb, 'เปิดระบบเหรียญ', false),
  ('kudos.daily_limit', '5'::jsonb,    'ชื่นชมเพื่อนได้กี่ครั้งต่อวัน (คนเดิมได้วันละ 1 ครั้ง)', false),
  ('kudos.points',      '0'::jsonb,    'แต้มที่ผู้ถูกชื่นชมได้ต่อครั้ง (0 = ไม่ให้แต้ม นับเหรียญอย่างเดียว)', false)
on conflict (key) do nothing;

-- ── ตาราง ───────────────────────────────────────────────────────────────────────
create table if not exists sbc.medal_kinds (
  kind      text primary key,
  label_th  text not null,
  label_en  text not null,
  unit_th   text not null default 'ครั้ง',
  unit_en   text not null default 'times',
  sort      int not null default 0
);

create table if not exists sbc.medals (
  id          bigint generated always as identity primary key,
  name_th     text not null,
  name_en     text,
  desc_th     text,
  desc_en     text,
  kind        text not null references sbc.medal_kinds(kind) on update cascade,
  threshold   int not null default 1 check (threshold >= 0),
  tier        text not null default 'bronze' check (tier in ('bronze', 'silver', 'gold', 'platinum', 'diamond')),
  emblem      text not null default 'medal',
  points      int not null default 0 check (points between 0 and 100000),
  active      boolean not null default true,
  sort        int not null default 0,
  seed_key    text unique,                        -- เหรียญตั้งต้นจากระบบ (กันใส่ซ้ำตอนรันซ้ำ)
  created_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists medals_kind_idx on sbc.medals (kind, threshold) where active;

create table if not exists sbc.medal_awards (
  emp_id      text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  medal_id    bigint not null references sbc.medals(id) on delete cascade,
  awarded_at  timestamptz not null default now(),
  points      int not null default 0,
  source      text not null default 'auto' check (source in ('auto', 'backfill', 'admin')),
  awarded_by  text,
  note        text,
  primary key (emp_id, medal_id)
);
create index if not exists medal_awards_recent_idx on sbc.medal_awards (awarded_at desc);

-- ระดับตำนาน (legendary) + เหรียญรายปี (ได้ชั่วคราวในปีนั้น หมดอายุสิ้นปี) — เพิ่ม 4 ธ.ค. รันซ้ำได้
alter table sbc.medals drop constraint if exists medals_tier_check;
alter table sbc.medals add constraint medals_tier_check check (tier in ('bronze', 'silver', 'gold', 'platinum', 'diamond', 'legendary'));
alter table sbc.medals add column if not exists yearly boolean not null default false;
alter table sbc.medal_awards add column if not exists expires_at timestamptz;

create table if not exists sbc.kudos (
  id          bigint generated always as identity primary key,
  from_emp    text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  to_emp      text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  message     text not null check (char_length(message) between 1 and 200),
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  deleted_by  text,
  check (from_emp <> to_emp)
);
create index if not exists kudos_to_idx on sbc.kudos (to_emp, created_at desc) where deleted_at is null;
create index if not exists kudos_from_idx on sbc.kudos (from_emp, created_at desc);

-- วันที่เข้าแอป (นับวันติดกัน) — ไม่ลง log Sheet เพราะเยอะและไม่มีความหมายรายครั้ง
create table if not exists sbc.visits (
  emp_id  text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  day     date not null,
  primary key (emp_id, day)
);

-- ── ข้อมูลตั้งต้น ──────────────────────────────────────────────────────────────────
insert into sbc.medal_kinds(kind, label_th, label_en, unit_th, unit_en, sort) values
  ('missions_done',  'ทำภารกิจผ่าน',            'Missions approved',      'ภารกิจ', 'missions', 10),
  ('activity',       'ทำกิจกรรมที่ได้แต้ม',       'Point-earning activities','ครั้ง', 'times', 20),
  ('kudos_received', 'ได้รับคำชื่นชม',           'Kudos received',         'ครั้ง', 'times', 30),
  ('kudos_given',    'ชื่นชมเพื่อน',              'Kudos given',            'ครั้ง', 'times', 40),
  ('login_streak',   'เข้าแอปติดกัน',            'Daily visit streak',     'วัน', 'days', 50),
  ('checkins',       'เช็คอิน',                  'Check-ins',              'วัน', 'days', 60),
  ('news_read',      'อ่านข่าว',                 'News read',              'ข่าว', 'news', 70),
  ('comments',       'แสดงความคิดเห็น',          'Comments',               'ครั้ง', 'times', 80),
  ('work_years',     'อายุงาน',                  'Years of service',       'ปี', 'years', 90),
  ('certificates',   'ใบเซอร์/ใบรับรองการอบรม',  'Certificates',           'ใบ', 'certificates', 95),
  ('medals_count',   'สะสมเหรียญ',               'Medals collected',       'เหรียญ', 'medals', 97),
  ('manual',         'แอดมินมอบให้ (เช่น ใบเซอร์)', 'Awarded by admin',       'ครั้ง', 'times', 99)
on conflict (kind) do update set label_th = excluded.label_th, label_en = excluded.label_en,
  unit_th = excluded.unit_th, unit_en = excluded.unit_en, sort = excluded.sort;

-- เหรียญตั้งต้น (แอดมินแก้ชื่อ/เกณฑ์/แต้ม/ปิดได้) · แต้มตามระดับ: B10 S20 G30 P50 D100
insert into sbc.medals(seed_key, name_th, name_en, kind, threshold, tier, emblem, points, sort)
select 'seed:' || s.kind || ':' || s.th, s.name_th, s.name_en, s.kind, s.th, s.tier, s.emblem,
       case s.tier when 'bronze' then 10 when 'silver' then 20 when 'gold' then 30 when 'platinum' then 50 else 100 end, s.th
from (values
  ('missions_done', 10, 'bronze', 'target', 'นักภารกิจ 10', 'Mission 10'),
  ('missions_done', 20, 'bronze', 'target', 'นักภารกิจ 20', 'Mission 20'),
  ('missions_done', 30, 'silver', 'target', 'นักภารกิจ 30', 'Mission 30'),
  ('missions_done', 40, 'silver', 'target', 'นักภารกิจ 40', 'Mission 40'),
  ('missions_done', 50, 'gold', 'target', 'นักภารกิจ 50', 'Mission 50'),
  ('missions_done', 60, 'gold', 'target', 'นักภารกิจ 60', 'Mission 60'),
  ('missions_done', 70, 'platinum', 'rocket', 'นักภารกิจ 70', 'Mission 70'),
  ('missions_done', 80, 'platinum', 'rocket', 'นักภารกิจ 80', 'Mission 80'),
  ('missions_done', 90, 'diamond', 'crown', 'นักภารกิจ 90', 'Mission 90'),
  ('missions_done', 100, 'diamond', 'crown', 'ตำนานภารกิจ 100', 'Mission legend 100'),
  ('activity', 25, 'bronze', 'flame', 'ขยัน 25', 'Active 25'),
  ('activity', 50, 'silver', 'flame', 'ขยัน 50', 'Active 50'),
  ('activity', 100, 'gold', 'flame', 'ขยัน 100', 'Active 100'),
  ('activity', 200, 'platinum', 'flame', 'ขยัน 200', 'Active 200'),
  ('activity', 500, 'diamond', 'flame', 'ขยันสุดๆ 500', 'Super active 500'),
  ('kudos_received', 5, 'bronze', 'heart', 'ขวัญใจ 5', 'Appreciated 5'),
  ('kudos_received', 10, 'silver', 'heart', 'ขวัญใจ 10', 'Appreciated 10'),
  ('kudos_received', 25, 'gold', 'heart', 'ขวัญใจ 25', 'Appreciated 25'),
  ('kudos_received', 50, 'platinum', 'heart', 'ขวัญใจ 50', 'Appreciated 50'),
  ('kudos_received', 100, 'diamond', 'heart', 'ขวัญใจทั้งบริษัท 100', 'Company favourite 100'),
  ('kudos_given', 5, 'bronze', 'clap', 'ใจดี 5', 'Kind 5'),
  ('kudos_given', 10, 'silver', 'clap', 'ใจดี 10', 'Kind 10'),
  ('kudos_given', 25, 'gold', 'clap', 'ใจดี 25', 'Kind 25'),
  ('kudos_given', 50, 'platinum', 'clap', 'ใจดี 50', 'Kind 50'),
  ('kudos_given', 100, 'diamond', 'clap', 'นักให้กำลังใจ 100', 'Cheerleader 100'),
  ('login_streak', 7, 'bronze', 'star', 'ติดกัน 7 วัน', '7-day streak'),
  ('login_streak', 14, 'silver', 'star', 'ติดกัน 14 วัน', '14-day streak'),
  ('login_streak', 30, 'gold', 'star', 'ติดกัน 30 วัน', '30-day streak'),
  ('login_streak', 60, 'platinum', 'star', 'ติดกัน 60 วัน', '60-day streak'),
  ('login_streak', 100, 'diamond', 'star', 'ติดกัน 100 วัน', '100-day streak'),
  ('checkins', 30, 'bronze', 'shield', 'เช็คอิน 30', 'Check-in 30'),
  ('checkins', 60, 'silver', 'shield', 'เช็คอิน 60', 'Check-in 60'),
  ('checkins', 120, 'gold', 'shield', 'เช็คอิน 120', 'Check-in 120'),
  ('checkins', 200, 'platinum', 'shield', 'เช็คอิน 200', 'Check-in 200'),
  ('checkins', 365, 'diamond', 'shield', 'เช็คอินครบปี 365', 'Check-in 365'),
  ('news_read', 10, 'bronze', 'book', 'ติดตามข่าว 10', 'Reader 10'),
  ('news_read', 25, 'silver', 'book', 'ติดตามข่าว 25', 'Reader 25'),
  ('news_read', 50, 'gold', 'book', 'ติดตามข่าว 50', 'Reader 50'),
  ('news_read', 100, 'platinum', 'book', 'ติดตามข่าว 100', 'Reader 100'),
  ('news_read', 200, 'diamond', 'book', 'คลังข่าว 200', 'News master 200'),
  ('work_years', 1, 'bronze', 'cake', 'ครบ 1 ปี', '1 year'),
  ('work_years', 3, 'silver', 'cake', 'ครบ 3 ปี', '3 years'),
  ('work_years', 5, 'gold', 'cake', 'ครบ 5 ปี', '5 years'),
  ('work_years', 10, 'platinum', 'crown', 'ครบ 10 ปี', '10 years'),
  ('work_years', 15, 'diamond', 'gem', 'ครบ 15 ปี', '15 years')
) as s(kind, th, tier, emblem, name_th, name_en)
on conflict (seed_key) do nothing;

-- ระดับตำนาน: ยากและใช้เวลานาน · กรอบปีก+มงกุฎทอง (หน้าเว็บ) · แต้ม 300 (แอดมินแก้ได้)
insert into sbc.medals(seed_key, name_th, name_en, kind, threshold, tier, emblem, points, sort, yearly, desc_th, desc_en)
select 'legend:' || s.key, s.name_th, s.name_en, s.kind, s.th, 'legendary', s.emblem, s.pts, 900 + s.ord, s.yearly, s.d_th, s.d_en
from (values
  ('years20',   1, 'work_years',     20,   'crown',  300, false, 'ตำนาน 20 ปี',            '20-year legend',        'ทำงานกับ SB Interlab ครบ 20 ปี', '20 years with SB Interlab'),
  ('years30',   2, 'work_years',     30,   'gem',    500, false, 'ตำนาน 30 ปี',            '30-year legend',        'ทำงานครบ 30 ปี', '30 years of service'),
  ('mission300',3, 'missions_done',  300,  'rocket', 300, false, 'เจ้าแห่งภารกิจ 300',      'Mission master 300',    'ทำภารกิจผ่าน 300 ครั้ง', '300 missions approved'),
  ('cert10',    4, 'certificates',   10,   'book',   300, false, 'ปราชญ์ใบเซอร์ 10 ใบ',     'Certified sage',        'มีใบรับรองการอบรม 10 ใบขึ้นไป', '10+ training certificates'),
  ('perfect',   5, 'manual',         0,    'shield', 300, true,  'ไม่ขาด ไม่ลา ทั้งปี',      'Perfect attendance',    'ไม่ขาดไม่ลาเลยทั้งปี (HR มอบ · ได้เฉพาะปีนั้น)', 'No absence all year (awarded by HR, valid that year)'),
  ('streak365', 6, 'login_streak',   365,  'flame',  300, false, 'ไฟไม่มอด 365 วัน',        '365-day flame',         'เข้าแอปติดกัน 365 วัน', '365-day visit streak'),
  ('kudos300',  7, 'kudos_received', 300,  'heart',  300, false, 'หัวใจของบริษัท',          'Heart of the company',  'ได้รับคำชม 300 ครั้ง', '300 kudos received'),
  ('active2000',8, 'activity',       2000, 'bolt',   300, false, 'ขยันระดับตำนาน 2,000',    'Legendary hustle',      'ทำกิจกรรมที่ได้แต้ม 2,000 ครั้ง', '2,000 point-earning activities'),
  ('checkin1000',9,'checkins',       1000, 'star',   300, false, 'เช็คอิน 1,000 วัน',       '1,000 check-ins',       'เช็คอินครบ 1,000 วัน', '1,000 check-ins'),
  ('collector', 10,'medals_count',   40,   'medal',  500, false, 'นักสะสมตำนาน',            'Legendary collector',   'สะสมเหรียญได้ 40 เหรียญ', 'Collect 40 medals')
) as s(key, ord, kind, th, emblem, pts, yearly, name_th, name_en, d_th, d_en)
on conflict (seed_key) do nothing;

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('MEDAL_AWARD',    'points',  'ได้เหรียญ',               'Medal earned',          true),
  ('MEDAL_MANUAL',   'admin',   'แอดมินมอบเหรียญ',          'Medal awarded by admin', true),
  ('MEDAL_REVOKE',   'admin',   'แอดมินถอนเหรียญ',          'Medal revoked',         true),
  ('MEDAL_SAVE',     'admin',   'บันทึกเหรียญ',             'Medal saved',           true),
  ('MEDAL_ARCHIVE',  'admin',   'ปิดเหรียญ',                'Medal disabled',        true),
  ('MEDAL_BACKFILL', 'system',  'มอบเหรียญย้อนหลัง (ไม่ให้แต้ม)', 'Medal backfill (no points)', true),
  ('MEDAL_RUN',      'system',  'ตรวจเหรียญทุกคน',          'Medal check (all)',     true),
  ('MEDAL_SETTINGS', 'admin',   'ตั้งค่าเหรียญ/ชื่นชม',        'Medal/kudos settings',  true),
  ('KUDOS_SEND',     'content', 'ชื่นชมเพื่อน',              'Kudos sent',            true),
  ('KUDOS_RECEIVE',  'points',  'ได้รับคำชื่นชม',            'Kudos received',        true),
  ('KUDOS_DELETE',   'admin',   'ลบคำชื่นชม',               'Kudos deleted',         true)
on conflict (code) do nothing;

insert into sbc.messages(code, th, en) values
  ('E_KUDOS_SELF',  'ชื่นชมตัวเองไม่ได้นะ', 'You cannot send kudos to yourself'),
  ('E_KUDOS_TODAY', 'วันนี้ชื่นชมคนนี้ไปแล้ว พรุ่งนี้ชื่นชมได้อีก', 'You already sent kudos to this person today'),
  ('E_KUDOS_LIMIT', 'วันนี้ชื่นชมครบจำนวนแล้ว พรุ่งนี้มาใหม่นะ', 'Daily kudos limit reached'),
  ('E_INVALID_DATE','วันที่ผิดรูปแบบ', 'Invalid date'),
  ('E_DUPLICATE',   'มีอยู่แล้ว', 'Already exists')
on conflict (code) do update set th = excluded.th, en = excluded.en;

-- ── ตัวช่วย ─────────────────────────────────────────────────────────────────────
create or replace function sbc.today_th()
returns date language sql stable as $$ select (now() at time zone 'Asia/Bangkok')::date $$;

-- วันติดกันยาวที่สุด / ปัจจุบัน (นับถึงวันนี้หรือเมื่อวาน)
create or replace function sbc.streak(p_emp text, p_current boolean default false)
returns int language sql stable set search_path = pg_catalog, sbc as $$
  with g as (select day, day - (row_number() over (order by day))::int as grp from sbc.visits where emp_id = p_emp),
       s as (select grp, count(*)::int as n, max(day) as last_day from g group by grp)
  select coalesce(case when p_current then (select n from s where last_day >= sbc.today_th() - 1 order by last_day desc limit 1)
                       else (select max(n) from s) end, 0)
$$;

-- ค่าที่ใช้เทียบเกณฑ์เหรียญ (เพิ่มชนิดใหม่ในไฟล์ถัดไปได้ด้วยการเขียนฟังก์ชันนี้ใหม่)
create or replace function sbc.medal_metric(p_emp text, p_kind text)
returns int language plpgsql stable set search_path = pg_catalog, sbc as $$
declare v int;
begin
  -- ใบเซอร์: ตารางมาในเฟส C (sbc.certificates: emp_id, status) · ยังไม่มีตาราง = 0
  if p_kind = 'certificates' then
    if to_regclass('sbc.certificates') is null then return 0; end if;
    execute 'select count(*) from sbc.certificates where emp_id = $1 and status = ''approved''' into v using p_emp;
    return coalesce(v, 0);
  end if;
  return coalesce(case p_kind
    when 'medals_count'   then (select count(*) from sbc.medal_awards a join sbc.medals m on m.id = a.medal_id
                                 where a.emp_id = p_emp and m.kind <> 'medals_count' and (a.expires_at is null or a.expires_at > now()))
    when 'missions_done'  then (select count(*) from sbc.mission_submissions where emp_id = p_emp and status = 'approved')
    when 'activity'       then (select count(*) from sbc.points_ledger where emp_id = p_emp and delta > 0
                                  and event_code not in ('POINTS_OPENING', 'REDEEM_REFUND', 'MEDAL_AWARD', 'KUDOS_RECEIVE', 'POINTS_ADJUST'))
    when 'kudos_received' then (select count(*) from sbc.kudos where to_emp = p_emp and deleted_at is null)
    when 'kudos_given'    then (select count(*) from sbc.kudos where from_emp = p_emp and deleted_at is null)
    when 'login_streak'   then sbc.streak(p_emp)
    when 'checkins'       then (select count(*) from sbc.checkins where emp_id = p_emp)
    when 'news_read'      then (select count(*) from sbc.news_reads where emp_id = p_emp)
    when 'comments'       then (select count(*) from sbc.comments where emp_id = p_emp and deleted_at is null)
    when 'work_years'     then (select extract(year from age(sbc.today_th(), start_date))::int from sbc.employees where emp_id = p_emp and start_date is not null)
    else 0 end, 0)::int;
end $$;

create or replace function sbc.medal_json(m sbc.medals)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('id', m.id, 'name_th', m.name_th, 'name_en', m.name_en, 'desc_th', m.desc_th, 'desc_en', m.desc_en,
           'kind', m.kind, 'threshold', m.threshold, 'tier', m.tier, 'emblem', m.emblem, 'points', m.points, 'yearly', m.yearly,
           'active', m.active, 'sort', m.sort)
$$;

-- ตรวจและมอบเหรียญที่ถึงเกณฑ์ · p_source: auto (ได้แต้ม) | backfill (ไม่ได้แต้ม ไม่แจ้งเตือน)
-- p_only = ตรวจเฉพาะเหรียญนี้ · คืนรายการเหรียญที่เพิ่งได้
create or replace function sbc.medal_check(p_emp text, p_source text default 'auto', p_only bigint default null)
returns jsonb language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare m sbc.medals%rowtype; v_cache jsonb := '{}'::jsonb; v_new jsonb := '[]'::jsonb; v_pts int; v_n int;
begin
  if not coalesce((sbc.setting('medals.enabled', 'true'::jsonb))::text::boolean, true) then return v_new; end if;
  if not exists (select 1 from sbc.employees where emp_id = p_emp and status = 'active') then return v_new; end if;
  for m in select md.* from sbc.medals md
            where md.active and md.kind <> 'manual' and (p_only is null or md.id = p_only)
              and not exists (select 1 from sbc.medal_awards a where a.emp_id = p_emp and a.medal_id = md.id)
            order by md.kind, md.threshold loop
    if not v_cache ? m.kind then v_cache := v_cache || jsonb_build_object(m.kind, sbc.medal_metric(p_emp, m.kind)); end if;
    continue when (v_cache->>m.kind)::int < m.threshold;
    v_pts := case when p_source = 'backfill' then 0 else m.points end;
    insert into sbc.medal_awards(emp_id, medal_id, points, source) values (p_emp, m.id, v_pts, p_source) on conflict do nothing;
    get diagnostics v_n = row_count;
    continue when v_n = 0;
    if p_source <> 'backfill' then
      if v_pts > 0 then
        perform sbc.add_points(p_emp, v_pts, 'MEDAL_AWARD', 'medal', m.id::text, m.name_th, null, 'system');
      else
        perform sbc.log_event(p_emp, 'MEDAL_AWARD', 'medal', m.id::text, null, jsonb_build_object('medal', m.name_th, 'tier', m.tier), null, 'system');
      end if;
      insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
      values (p_emp, case when m.tier = 'legendary' then 'ได้เหรียญระดับตำนาน! ' else 'ได้เหรียญใหม่: ' end || m.name_th,
              case when m.tier = 'legendary' then 'Legendary medal! ' else 'New medal: ' end || coalesce(m.name_en, m.name_th),
              case when v_pts > 0 then 'รับ +' || v_pts || ' แต้ม' end, case when v_pts > 0 then '+' || v_pts || ' points' end,
              'medal', 'medal', m.id::text);
    end if;
    v_new := v_new || jsonb_build_array(sbc.medal_json(m) || jsonb_build_object('points', v_pts));
  end loop;
  return v_new;
end $$;

-- เหรียญที่ได้ (ไว้แสดงในโปรไฟล์) เรียงระดับสูงก่อน
create or replace function sbc.medals_of(p_emp text, p_limit int default 100)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select sbc.medal_json(m) || jsonb_build_object('awarded_at', a.awarded_at, 'source', a.source, 'expires_at', a.expires_at) as x
      from sbc.medal_awards a join sbc.medals m on m.id = a.medal_id
     where a.emp_id = p_emp and (a.expires_at is null or a.expires_at > now())
     order by array_position(array['legendary','diamond','platinum','gold','silver','bronze'], m.tier), a.awarded_at desc
     limit p_limit) t
$$;

create or replace function sbc.person_card(e sbc.employees)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th, 'nick_en', e.nick_en,
           'avatar', sbc.file_url(e.avatar_file, 128))
$$;

-- รูปปกโปรไฟล์: 'app:<ชื่อภาพในแอป>' หรือ 'file:<Drive id>' → {kind, value|url} · ยังไม่ตั้ง = null (หน้าเว็บเลือกให้)
create or replace function sbc.cover_of(e sbc.employees)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select case when e.extra->>'cover' like 'file:%' then jsonb_build_object('kind', 'file', 'url', sbc.file_url(substr(e.extra->>'cover', 6), 1600))
              when e.extra->>'cover' like 'app:%' then jsonb_build_object('kind', 'app', 'value', substr(e.extra->>'cover', 5)) end
$$;

-- วันเกิดให้คนอื่นเห็นได้ไหม (ค่าเริ่มต้น = เห็น)
create or replace function sbc.birthday_visible(e sbc.employees)
returns boolean language sql stable as $$
  select e.birth_date is not null and coalesce((e.extra->'prefs'->>'show_birthday')::boolean, true)
$$;

-- ── ผู้ใช้: เปิดแอป (นับวัน + ตรวจเหรียญ) ────────────────────────────────────────────
create or replace function api.visit(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_new jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  insert into sbc.visits(emp_id, day) values (v_emp, sbc.today_th()) on conflict do nothing;
  v_new := sbc.medal_check(v_emp, 'auto');
  return sbc.ok(jsonb_build_object('streak', sbc.streak(v_emp, true), 'new_medals', v_new));
end $$;

-- เหรียญทั้งหมด + ของฉัน + ความคืบหน้า
create or replace function api.medals_mine(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object(
    'streak', sbc.streak(v_emp, true), 'best_streak', sbc.streak(v_emp),
    'kinds', coalesce((select jsonb_agg(jsonb_build_object('kind', k.kind, 'label_th', k.label_th, 'label_en', k.label_en,
               'unit_th', k.unit_th, 'unit_en', k.unit_en,
               'value', case when k.kind = 'manual' then null else sbc.medal_metric(v_emp, k.kind) end,
               'medals', (select coalesce(jsonb_agg(sbc.medal_json(m) || jsonb_build_object(
                             'earned', a.medal_id is not null, 'awarded_at', a.awarded_at, 'expires_at', a.expires_at) order by m.threshold, m.sort, m.id), '[]'::jsonb)
                            from sbc.medals m left join sbc.medal_awards a on a.medal_id = m.id and a.emp_id = v_emp
                                 and (a.expires_at is null or a.expires_at > now())
                           where m.kind = k.kind and (m.active or a.medal_id is not null))) order by k.sort)
       from sbc.medal_kinds k where exists (select 1 from sbc.medals m where m.kind = k.kind and m.active)
          or exists (select 1 from sbc.medal_awards a join sbc.medals m on m.id = a.medal_id where a.emp_id = v_emp and m.kind = k.kind)), '[]'::jsonb),
    'earned', (select count(*) from sbc.medal_awards where emp_id = v_emp and (expires_at is null or expires_at > now())),
    'total', (select count(*) from sbc.medals where active)));
end $$;

-- โปรไฟล์คนอื่น (หรือของตัวเอง): ข้อมูลงาน + เหรียญ + คำชื่นชม
create or replace function api.profile(p_token text, p_emp text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_me text; e sbc.employees%rowtype; v_today date := sbc.today_th();
begin
  v_me := sbc.session_emp(p_token);
  if v_me is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into e from sbc.employees where lower(emp_id) = lower(btrim(coalesce(p_emp, ''))) and status = 'active';
  if e.emp_id is null then return sbc.err('E_NOT_FOUND'); end if;
  return sbc.ok(sbc.person_card(e) || jsonb_build_object(
    'me', e.emp_id = v_me,
    'first_th', e.first_th, 'first_en', e.first_en,
    'dept_th', (select name_th from sbc.departments where id = e.dept_id), 'dept_en', (select name_en from sbc.departments where id = e.dept_id),
    'dept_code', (select code from sbc.departments where id = e.dept_id),
    'cover', sbc.cover_of(e),
    'pos_th', (select name_th from sbc.positions where id = e.position_id), 'pos_en', (select name_en from sbc.positions where id = e.position_id),
    'avatar_big', sbc.file_url(e.avatar_file, 400),
    'presence', sbc.presence_of(e.emp_id),
    'start_date', e.start_date,
    'years', case when e.start_date is not null then extract(year from age(v_today, e.start_date))::int end,
    'birthday', case when sbc.birthday_visible(e) or e.emp_id = v_me then to_char(e.birth_date, 'MM-DD') end,
    'earned_total', (select earned_total from sbc.point_balances where emp_id = e.emp_id),
    'streak', sbc.streak(e.emp_id, true),
    'medals', sbc.medals_of(e.emp_id),
    'kudos_count', (select count(*) from sbc.kudos where to_emp = e.emp_id and deleted_at is null),
    'kudos', coalesce((select jsonb_agg(x) from (
        select jsonb_build_object('id', k.id, 'message', k.message, 'at', k.created_at, 'from', sbc.person_card(f)) x
          from sbc.kudos k join sbc.employees f on f.emp_id = k.from_emp
         where k.to_emp = e.emp_id and k.deleted_at is null order by k.id desc limit 20) t), '[]'::jsonb),
    'kudos_sent_today', exists (select 1 from sbc.kudos where from_emp = v_me and to_emp = e.emp_id
                                   and (created_at at time zone 'Asia/Bangkok')::date = v_today and deleted_at is null)));
end $$;

-- ชื่นชมเพื่อน (คนเดิมวันละครั้ง · รวมไม่เกิน kudos.daily_limit ต่อวัน)
create or replace function api.kudos_send(p_token text, p_to text, p_message text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_me text; v_to text; v_msg text := btrim(coalesce(p_message, '')); v_today date := sbc.today_th();
        v_limit int; v_pts int; v_id bigint; v_name text; v_new jsonb;
begin
  v_me := sbc.session_emp(p_token);
  if v_me is null then return sbc.err(sbc.session_code(p_token)); end if;
  select emp_id into v_to from sbc.employees where lower(emp_id) = lower(btrim(coalesce(p_to, ''))) and status = 'active';
  if v_to is null then return sbc.err('E_NOT_FOUND'); end if;
  if v_to = v_me then return sbc.err('E_KUDOS_SELF'); end if;
  if char_length(v_msg) < 1 or char_length(v_msg) > 200 then return sbc.err('E_INVALID'); end if;
  perform pg_advisory_xact_lock(hashtext('kudos:' || v_me));
  if exists (select 1 from sbc.kudos where from_emp = v_me and to_emp = v_to and deleted_at is null
              and (created_at at time zone 'Asia/Bangkok')::date = v_today) then return sbc.err('E_KUDOS_TODAY'); end if;
  v_limit := coalesce((sbc.setting('kudos.daily_limit', '5'::jsonb))::text::int, 5);
  if (select count(*) from sbc.kudos where from_emp = v_me and (created_at at time zone 'Asia/Bangkok')::date = v_today) >= v_limit then
    return sbc.err('E_KUDOS_LIMIT', jsonb_build_object('limit', v_limit));
  end if;
  insert into sbc.kudos(from_emp, to_emp, message) values (v_me, v_to, v_msg) returning id into v_id;
  select sbc.display_name(e) into v_name from sbc.employees e where e.emp_id = v_me;
  perform sbc.log_event(v_me, 'KUDOS_SEND', 'kudos', v_id::text, null, jsonb_build_object('to', v_to, 'message', v_msg));
  v_pts := greatest(coalesce((sbc.setting('kudos.points', '0'::jsonb))::text::int, 0), 0);
  if v_pts > 0 then perform sbc.add_points(v_to, v_pts, 'KUDOS_RECEIVE', 'kudos', v_id::text, 'จาก ' || v_name, v_me, 'app'); end if;
  insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
  values (v_to, v_name || ' ชื่นชมคุณ 👏', v_name || ' sent you kudos 👏', v_msg, v_msg, 'kudos', 'profile', v_to);
  perform sbc.medal_check(v_to, 'auto');
  v_new := sbc.medal_check(v_me, 'auto');
  return sbc.ok(jsonb_build_object('id', v_id, 'new_medals', v_new,
    'kudos_count', (select count(*) from sbc.kudos where to_emp = v_to and deleted_at is null)));
end $$;

-- วันนี้มีอะไร: วันเกิด / ครบรอบงาน / คนใหม่ (ช่วง p_days วันข้างหน้า, คนใหม่ 30 วันที่ผ่านมา)
create or replace function api.celebrations(p_token text, p_days int default 7)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_me text; v_today date := sbc.today_th(); v_days int := least(greatest(coalesce(p_days, 7), 0), 31);
begin
  v_me := sbc.session_emp(p_token);
  if v_me is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('today', v_today, 'items', coalesce((select jsonb_agg(x order by (x->>'in_days')::int, x->>'type', x->>'name') from (
    -- วันเกิด (ปีนี้หรือปีหน้า · 29 ก.พ. ปีที่ไม่มี = 28 ก.พ.)
    select sbc.person_card(e) || jsonb_build_object('type', 'birthday', 'date', to_char(e.birth_date, 'MM-DD'),
             'in_days', d.n, 'me', e.emp_id = v_me) x
      from sbc.employees e
      cross join lateral (select min(n) n from generate_series(0, v_days) n
                           where to_char(v_today + n, 'MM-DD') = to_char(e.birth_date, 'MM-DD')
                              or (to_char(e.birth_date, 'MM-DD') = '02-29' and to_char(v_today + n, 'MM-DD') = '02-28'
                                  and not (extract(year from v_today + n)::int % 4 = 0 and (extract(year from v_today + n)::int % 100 <> 0 or extract(year from v_today + n)::int % 400 = 0)))) d
     where e.status = 'active' and sbc.birthday_visible(e) and d.n is not null
    union all
    select sbc.person_card(e) || jsonb_build_object('type', 'anniversary', 'date', to_char(e.start_date, 'MM-DD'),
             'in_days', d.n, 'years', extract(year from age(v_today + d.n, e.start_date))::int, 'me', e.emp_id = v_me)
      from sbc.employees e
      cross join lateral (select min(n) n from generate_series(0, v_days) n
                           where to_char(v_today + n, 'MM-DD') = to_char(e.start_date, 'MM-DD')) d
     where e.status = 'active' and e.start_date is not null and d.n is not null
       and extract(year from age(v_today + d.n, e.start_date)) >= 1
    union all
    select sbc.person_card(e) || jsonb_build_object('type', 'newcomer', 'date', to_char(e.start_date, 'YYYY-MM-DD'),
             'in_days', 0, 'since_days', v_today - e.start_date, 'me', e.emp_id = v_me)
      from sbc.employees e
     where e.status = 'active' and e.start_date between v_today - 30 and v_today) t), '[]'::jsonb)));
end $$;

-- ── แอดมิน ────────────────────────────────────────────────────────────────────
create or replace function api.adm_medals(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'medals.manage');
  return sbc.ok(jsonb_build_object(
    'kinds', (select jsonb_agg(to_jsonb(k) order by k.sort) from sbc.medal_kinds k),
    'items', coalesce((select jsonb_agg(sbc.medal_json(m) || jsonb_build_object(
               'holders', (select count(*) from sbc.medal_awards a where a.medal_id = m.id)) order by m.active desc, k.sort, m.threshold, m.id)
       from sbc.medals m join sbc.medal_kinds k on k.kind = m.kind), '[]'::jsonb),
    'settings', jsonb_build_object('medals_enabled', sbc.setting('medals.enabled', 'true'::jsonb),
               'kudos_daily_limit', sbc.setting('kudos.daily_limit', '5'::jsonb), 'kudos_points', sbc.setting('kudos.points', '0'::jsonb)),
    'recent', coalesce((select jsonb_agg(x) from (
        select jsonb_build_object('at', a.awarded_at, 'medal', m.name_th, 'tier', m.tier, 'emblem', m.emblem, 'source', a.source,
                 'points', a.points, 'emp', sbc.person_card(e)) x
          from sbc.medal_awards a join sbc.medals m on m.id = a.medal_id join sbc.employees e on e.emp_id = a.emp_id
         where a.source <> 'backfill' order by a.awarded_at desc limit 30) t), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- บันทึกเหรียญ · เหรียญใหม่: คนที่ถึงเกณฑ์อยู่แล้วได้ทันที — ให้แต้มด้วยไหม = p_data.retro_points
create or replace function api.adm_medal_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint := nullif(p_data->>'id', '')::bigint; m sbc.medals%rowtype; v_new boolean := false;
        r record; v_cnt int := 0; v_src text;
begin
  v_emp := sbc.admin_emp(p_token, 'medals.manage');
  if coalesce(btrim(p_data->>'name_th'), '') = '' then return sbc.err('E_INVALID'); end if;
  if not exists (select 1 from sbc.medal_kinds where kind = p_data->>'kind') then return sbc.err('E_INVALID'); end if;
  if v_id is null then
    insert into sbc.medals(name_th, kind, created_by) values (btrim(p_data->>'name_th'), p_data->>'kind', v_emp) returning id into v_id;
    v_new := true;
  elsif not exists (select 1 from sbc.medals where id = v_id) then return sbc.err('E_NOT_FOUND');
  end if;
  update sbc.medals set
    name_th = left(btrim(p_data->>'name_th'), 60), name_en = left(nullif(btrim(p_data->>'name_en'), ''), 60),
    desc_th = left(nullif(btrim(p_data->>'desc_th'), ''), 200), desc_en = left(nullif(btrim(p_data->>'desc_en'), ''), 200),
    kind = p_data->>'kind',
    threshold = greatest(coalesce(nullif(p_data->>'threshold', '')::int, 1), 0),
    tier = case when p_data->>'tier' in ('bronze', 'silver', 'gold', 'platinum', 'diamond', 'legendary') then p_data->>'tier' else 'bronze' end,
    yearly = coalesce((p_data->>'yearly')::boolean, false),
    emblem = case when coalesce(p_data->>'emblem', '') ~ '^[a-z]{2,16}$' then p_data->>'emblem' else 'medal' end,
    points = least(greatest(coalesce(nullif(p_data->>'points', '')::int, 0), 0), 100000),
    active = coalesce((p_data->>'active')::boolean, true),
    sort = coalesce(nullif(p_data->>'sort', '')::int, 0),
    updated_at = now()
  where id = v_id returning * into m;
  perform sbc.log_event(null, 'MEDAL_SAVE', 'medal', v_id::text, null, sbc.medal_json(m) || jsonb_build_object('new', v_new), v_emp, 'admin');
  -- ใครเข้าเกณฑ์อยู่แล้ว
  if m.active and m.kind <> 'manual' then
    v_src := case when coalesce((p_data->>'retro_points')::boolean, false) then 'auto' else 'backfill' end;
    for r in select emp_id from sbc.employees where status = 'active' loop
      if jsonb_array_length(sbc.medal_check(r.emp_id, v_src, m.id)) > 0 then v_cnt := v_cnt + 1; end if;
    end loop;
    if v_cnt > 0 and v_src = 'backfill' then
      perform sbc.log_event(null, 'MEDAL_BACKFILL', 'medal', v_id::text, null, jsonb_build_object('people', v_cnt), v_emp, 'admin');
    end if;
  end if;
  return sbc.ok(sbc.medal_json(m) || jsonb_build_object('awarded_now', v_cnt));
exception
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when invalid_text_representation or numeric_value_out_of_range then return sbc.err('E_INVALID');
end $$;

create or replace function api.adm_medal_award(p_token text, p_emp text, p_medal_id bigint, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; v_emp text; m sbc.medals%rowtype;
begin
  v_adm := sbc.admin_emp(p_token, 'medals.manage');
  select emp_id into v_emp from sbc.employees where lower(emp_id) = lower(btrim(coalesce(p_emp, ''))) and status = 'active';
  select * into m from sbc.medals where id = p_medal_id;
  if v_emp is null or m.id is null then return sbc.err('E_NOT_FOUND'); end if;
  -- เหรียญรายปี: ของปีก่อนหมดอายุแล้ว → มอบใหม่ได้ · หมดอายุสิ้นปีนี้ (เวลาไทย)
  delete from sbc.medal_awards where emp_id = v_emp and medal_id = m.id and expires_at is not null and expires_at <= now();
  insert into sbc.medal_awards(emp_id, medal_id, points, source, awarded_by, note, expires_at)
  values (v_emp, m.id, m.points, 'admin', v_adm, left(nullif(btrim(p_note), ''), 200),
          case when m.yearly then (date_trunc('year', now() at time zone 'Asia/Bangkok') + interval '1 year') at time zone 'Asia/Bangkok' end)
  on conflict do nothing;
  if not found then return sbc.err('E_DUPLICATE'); end if;
  perform sbc.log_event(v_emp, 'MEDAL_MANUAL', 'medal', m.id::text, null, jsonb_build_object('medal', m.name_th, 'note', p_note), v_adm, 'admin');
  if m.points > 0 then perform sbc.add_points(v_emp, m.points, 'MEDAL_AWARD', 'medal', m.id::text, m.name_th, v_adm, 'admin'); end if;
  insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
  values (v_emp, 'ได้เหรียญใหม่: ' || m.name_th, 'New medal: ' || coalesce(m.name_en, m.name_th), nullif(btrim(p_note), ''), nullif(btrim(p_note), ''), 'medal', 'medal', m.id::text);
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ถอนเหรียญ (แต้มที่ได้ไปแล้วไม่หักคืน — ถ้าต้องหัก ใช้ปรับแต้มในหน้าพนักงาน)
create or replace function api.adm_medal_revoke(p_token text, p_emp text, p_medal_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; v_row sbc.medal_awards%rowtype;
begin
  v_adm := sbc.admin_emp(p_token, 'medals.manage');
  delete from sbc.medal_awards where lower(emp_id) = lower(btrim(coalesce(p_emp, ''))) and medal_id = p_medal_id returning * into v_row;
  if v_row.emp_id is null then return sbc.err('E_NOT_FOUND'); end if;
  perform sbc.log_event(v_row.emp_id, 'MEDAL_REVOKE', 'medal', p_medal_id::text, null, to_jsonb(v_row), v_adm, 'admin');
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_medal_holders(p_token text, p_medal_id bigint)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_adm text;
begin
  v_adm := sbc.admin_emp(p_token, 'medals.manage');
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(sbc.person_card(e) || jsonb_build_object(
      'awarded_at', a.awarded_at, 'source', a.source, 'points', a.points, 'note', a.note) order by a.awarded_at desc)
    from sbc.medal_awards a join sbc.employees e on e.emp_id = a.emp_id where a.medal_id = p_medal_id), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_medal_settings(p_token text, p_value jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; v_lim int; v_pts int; v_on boolean;
begin
  v_adm := sbc.admin_emp(p_token, 'medals.manage');
  v_lim := least(greatest(coalesce((p_value->>'kudos_daily_limit')::int, 5), 1), 50);
  v_pts := least(greatest(coalesce((p_value->>'kudos_points')::int, 0), 0), 1000);
  v_on := coalesce((p_value->>'medals_enabled')::boolean, true);
  update sbc.settings set value = to_jsonb(v_lim), updated_at = now() where key = 'kudos.daily_limit';
  update sbc.settings set value = to_jsonb(v_pts), updated_at = now() where key = 'kudos.points';
  update sbc.settings set value = to_jsonb(v_on), updated_at = now() where key = 'medals.enabled';
  perform sbc.log_event(null, 'MEDAL_SETTINGS', 'setting', 'medals', null,
    jsonb_build_object('kudos_daily_limit', v_lim, 'kudos_points', v_pts, 'medals_enabled', v_on), v_adm, 'admin');
  return sbc.ok();
exception
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when invalid_text_representation or numeric_value_out_of_range then return sbc.err('E_INVALID');
end $$;

-- ตรวจเหรียญทุกคนทันที (ปกติ Apps Script ทำทุกชั่วโมง)
create or replace function sbc.medals_run_all(p_actor text, p_source text)
returns jsonb language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare r record; v_people int := 0; v_awards int := 0; v_n int;
begin
  for r in select emp_id from sbc.employees where status = 'active' loop
    v_n := jsonb_array_length(sbc.medal_check(r.emp_id, 'auto'));
    if v_n > 0 then v_people := v_people + 1; v_awards := v_awards + v_n; end if;
  end loop;
  if v_awards > 0 or p_source = 'admin' then
    perform sbc.log_event(null, 'MEDAL_RUN', null, null, null, jsonb_build_object('people', v_people, 'medals', v_awards), p_actor, p_source);
  end if;
  return jsonb_build_object('people', v_people, 'medals', v_awards);
end $$;

create or replace function api.adm_medals_run(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_adm text;
begin
  v_adm := sbc.admin_emp(p_token, 'medals.manage');
  return sbc.ok(sbc.medals_run_all(v_adm, 'admin'));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.sys_medals_run()
returns jsonb language sql volatile security definer set search_path = pg_catalog, sbc as $$
  select sbc.ok(sbc.medals_run_all(null, 'system'))
$$;

create or replace function api.adm_kudos(p_token text, p_limit int default 100)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_adm text;
begin
  v_adm := sbc.admin_emp(p_token, 'medals.manage');
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', k.id, 'message', k.message, 'at', k.created_at, 'from', sbc.person_card(f), 'to', sbc.person_card(t)) x
      from sbc.kudos k join sbc.employees f on f.emp_id = k.from_emp join sbc.employees t on t.emp_id = k.to_emp
     where k.deleted_at is null order by k.id desc limit least(greatest(coalesce(p_limit, 100), 1), 500)) z), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_kudos_delete(p_token text, p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; k sbc.kudos%rowtype;
begin
  v_adm := sbc.admin_emp(p_token, 'medals.manage');
  update sbc.kudos set deleted_at = now(), deleted_by = v_adm where id = p_id and deleted_at is null returning * into k;
  if k.id is null then return sbc.err('E_NOT_FOUND'); end if;
  perform sbc.log_event(k.to_emp, 'KUDOS_DELETE', 'kudos', k.id::text, null, jsonb_build_object('from', k.from_emp, 'message', k.message), v_adm, 'admin');
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── เปิดระบบครั้งแรก: มอบเหรียญย้อนหลังแบบไม่ให้แต้ม (ครั้งเดียว) ──────────────────────
do $$
declare r record; v_people int := 0; v_medals int := 0; v_n int;
begin
  if exists (select 1 from sbc.settings where key = 'medals.backfilled') then return; end if;
  for r in select emp_id from sbc.employees where status = 'active' loop
    v_n := jsonb_array_length(sbc.medal_check(r.emp_id, 'backfill'));
    if v_n > 0 then v_people := v_people + 1; v_medals := v_medals + v_n; end if;
  end loop;
  insert into sbc.settings(key, value, description, is_public)
  values ('medals.backfilled', to_jsonb(now()), 'วันที่มอบเหรียญย้อนหลังครั้งแรก (ไม่ให้แต้ม)', false);
  perform sbc.log_event(null, 'MEDAL_BACKFILL', null, null, null, jsonb_build_object('people', v_people, 'medals', v_medals), null, 'system');
end $$;

-- ระดับตำนานที่เพิ่มภายหลัง: ใครถึงเกณฑ์อยู่แล้วได้เหรียญ แต่ไม่ได้แต้มย้อนหลัง (ครั้งเดียว)
do $$
declare r record; m record; v_n int := 0;
begin
  if exists (select 1 from sbc.settings where key = 'medals.legend_backfilled') then return; end if;
  for m in select id from sbc.medals where tier = 'legendary' and kind <> 'manual' loop
    for r in select emp_id from sbc.employees where status = 'active' loop
      v_n := v_n + jsonb_array_length(sbc.medal_check(r.emp_id, 'backfill', m.id));
    end loop;
  end loop;
  insert into sbc.settings(key, value, description, is_public)
  values ('medals.legend_backfilled', to_jsonb(now()), 'วันที่มอบเหรียญตำนานย้อนหลังครั้งแรก (ไม่ให้แต้ม)', false);
  perform sbc.log_event(null, 'MEDAL_BACKFILL', null, null, null, jsonb_build_object('tier', 'legendary', 'medals', v_n), null, 'system');
end $$;

insert into sbc.migrations(name) values ('013_medals_kudos') on conflict do nothing;
