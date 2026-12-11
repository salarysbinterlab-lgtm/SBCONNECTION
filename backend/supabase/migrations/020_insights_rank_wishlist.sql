-- =============================================================================
-- 020_insights_rank_wishlist.sql — รอบ 1 ของแผนพัฒนา (SBCare_Enhancement_Plan)
-- -----------------------------------------------------------------------------
--   api.adm_dashboard2(token, days)   แดชบอร์ดแอดมิน: เทียบช่วงก่อน + กราฟ + แผนก + ต้องดูด่วน
--   api.my_points_summary(token)      หน้าประวัติแต้ม: 6 เดือน + เดือนนี้ + ได้จากอะไรมากสุด
--   api.my_team_stats(token)          หน้าทีม: สถิติแผนก + วันเกิด/ครบรอบเดือนนี้ + หัวหน้า
--   api.ranking2(token, period, dept) อันดับตามช่วง (เดือน/ปี/ตลอดกาล) + ลูกศรขยับ + คนรอบตัว + อันดับแผนก
--   sbc.wishlist + api.wishlist_toggle + reward_list (เขียนทับ) — ป้ายใหม่/ใกล้หมด/ยอดนิยม + อยากได้
--   sbc.wishlist_notify()  แจ้งเตือนเมื่อแต้มถึง (รันรายชั่วโมงผ่าน sys_medals_run — เขียนทับ)
--   ดัชนีช่วงเวลา บนตารางที่โตเร็ว
--   แก้ api.reward_list / api.sys_medals_run ที่ไฟล์นี้เท่านั้น
-- =============================================================================

-- ── ดัชนีสำหรับค้นตามช่วงเวลา (ตารางที่โตเร็ว) ─────────────────────────────────
create index if not exists points_ledger_at_idx   on sbc.points_ledger (created_at);
create index if not exists event_log_at_idx       on sbc.event_log (at);
create index if not exists visits_day_idx         on sbc.visits (day);
create index if not exists login_attempts_at_idx  on sbc.login_attempts (at);
create index if not exists kudos_at_idx           on sbc.kudos (created_at);
create index if not exists news_reads_at_idx      on sbc.news_reads (at);

-- จัดกลุ่มเหตุการณ์ให้คนอ่านเข้าใจ (ใช้ร่วมกันหลายหน้า)
create or replace function sbc.activity_group(p_code text)
returns text language sql immutable set search_path = pg_catalog, sbc as $$
  select case
    when p_code = 'LOGIN' then 'เข้าใช้งาน'
    when p_code = 'CHECKIN' then 'เช็คอิน'
    when p_code = 'NEWS_READ' then 'อ่านข่าว'
    when p_code like 'MISSION%' then 'ภารกิจ'
    when p_code like 'REDEEM%' then 'แลกรางวัล'
    when p_code like 'KUDOS%' then 'คำชื่นชม'
    when p_code in ('REACT','COMMENT_ADD','NOTE_SET') then 'โต้ตอบ'
    when p_code like 'MEDAL%' then 'เหรียญ'
    when p_code like 'CHAT%' then 'แชท'
    else null end
$$;

-- ── แดชบอร์ดแอดมิน v2 ────────────────────────────────────────────────────────
create or replace function api.adm_dashboard2(p_token text, p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; d int := case when p_days in (7, 30, 90) then p_days else 30 end;
        t_now date := sbc.today_th(); f1 date; f0 date; ts1 timestamptz; ts0 timestamptz; weekly boolean;
begin
  v_emp := sbc.admin_emp(p_token, 'admin.view');
  f1 := t_now - d + 1;  f0 := f1 - d;                 -- ช่วงนี้ [f1, วันนี้] · ช่วงก่อน [f0, f1)
  ts1 := f1::timestamptz; ts0 := f0::timestamptz; weekly := d > 31;

  return sbc.ok(jsonb_build_object(
    'days', d, 'weekly', weekly,
    'kpi', jsonb_build_object(
      'active',   jsonb_build_object('now', (select count(distinct emp_id) from sbc.visits where day >= f1),
                                     'prev', (select count(distinct emp_id) from sbc.visits where day >= f0 and day < f1)),
      'employees', (select count(*) from sbc.employees where status = 'active'),
      'visits',   jsonb_build_object('now', (select count(*) from sbc.visits where day >= f1),
                                     'prev', (select count(*) from sbc.visits where day >= f0 and day < f1)),
      'checkins', jsonb_build_object('now', (select count(*) from sbc.checkins where day >= f1),
                                     'prev', (select count(*) from sbc.checkins where day >= f0 and day < f1)),
      'given',    jsonb_build_object('now', (select coalesce(sum(delta),0) from sbc.points_ledger where delta > 0 and created_at >= ts1),
                                     'prev', (select coalesce(sum(delta),0) from sbc.points_ledger where delta > 0 and created_at >= ts0 and created_at < ts1)),
      'redeemed', jsonb_build_object('now', (select coalesce(-sum(delta),0) from sbc.points_ledger where delta < 0 and created_at >= ts1),
                                     'prev', (select coalesce(-sum(delta),0) from sbc.points_ledger where delta < 0 and created_at >= ts0 and created_at < ts1)),
      'missions', jsonb_build_object('now', (select count(*) from sbc.mission_submissions where status = 'approved' and created_at >= ts1),
                                     'prev', (select count(*) from sbc.mission_submissions where status = 'approved' and created_at >= ts0 and created_at < ts1)),
      'kudos',    jsonb_build_object('now', (select count(*) from sbc.kudos where deleted_at is null and created_at >= ts1),
                                     'prev', (select count(*) from sbc.kudos where deleted_at is null and created_at >= ts0 and created_at < ts1)),
      'reads',    jsonb_build_object('now', (select count(*) from sbc.news_reads where at >= ts1),
                                     'prev', (select count(*) from sbc.news_reads where at >= ts0 and at < ts1)),
      'outstanding', (select coalesce(sum(balance),0) from sbc.point_balances)),

    -- คนเข้าใช้รายวัน (หรือรายสัปดาห์ถ้า 90 วัน)
    'series_active', coalesce((select jsonb_agg(jsonb_build_object('t', to_char(b, 'DD/MM'), 'v', n) order by b) from (
        select g.b, (select count(distinct v.emp_id) from sbc.visits v
                      where v.day >= g.b and v.day < g.b + case when weekly then 7 else 1 end) n
          from generate_series(case when weekly then date_trunc('week', f1)::date else f1 end, t_now,
                               case when weekly then interval '7 day' else interval '1 day' end) g0(b0), lateral (select g0.b0::date b) g) s), '[]'::jsonb),

    -- แต้มแจก vs แต้มแลก
    'series_points', coalesce((select jsonb_agg(jsonb_build_object('t', to_char(b, 'DD/MM'), 'earned', e, 'spent', s) order by b) from (
        select g.b,
               coalesce((select sum(delta) from sbc.points_ledger l where delta > 0 and l.created_at >= g.b::timestamptz
                          and l.created_at < (g.b + case when weekly then 7 else 1 end)::timestamptz), 0) e,
               coalesce((select -sum(delta) from sbc.points_ledger l where delta < 0 and l.created_at >= g.b::timestamptz
                          and l.created_at < (g.b + case when weekly then 7 else 1 end)::timestamptz), 0) s
          from generate_series(case when weekly then date_trunc('week', f1)::date else f1 end, t_now,
                               case when weekly then interval '7 day' else interval '1 day' end) g0(b0), lateral (select g0.b0::date b) g) s), '[]'::jsonb),

    -- คนเข้ามาทำอะไร
    'activity', coalesce((select jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc) from (
        select sbc.activity_group(event_code) k, count(*)::int n from sbc.event_log
         where at >= ts1 and sbc.activity_group(event_code) is not null group by 1) a), '[]'::jsonb),

    -- แผนกไหนใช้งานมาก/เงียบ (สัดส่วนคนที่เข้าใช้ในช่วงนี้)
    'depts', coalesce((select jsonb_agg(x order by (x->>'rate')::numeric desc, x->>'name') from (
        select jsonb_build_object('name', coalesce(dp.name_th, 'ไม่ระบุแผนก'), 'members', count(*),
                 'active', count(*) filter (where exists (select 1 from sbc.visits v where v.emp_id = e.emp_id and v.day >= f1)),
                 'rate', round(100.0 * count(*) filter (where exists (select 1 from sbc.visits v where v.emp_id = e.emp_id and v.day >= f1)) / count(*), 0)) x
          from sbc.employees e left join sbc.departments dp on dp.id = e.dept_id
         where e.status = 'active' group by dp.name_th having count(*) >= 2) q), '[]'::jsonb),

    -- คนแต้มสูงสุดในช่วงนี้
    'top', coalesce((select jsonb_agg(x order by (x->>'pts')::int desc) from (
        select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96),
                 'pts', sum(l.delta)) x
          from sbc.points_ledger l join sbc.employees e on e.emp_id = l.emp_id
         where l.delta > 0 and l.created_at >= ts1 and e.status = 'active'
         group by e.emp_id order by sum(l.delta) desc limit 5) q), '[]'::jsonb),

    -- ต้องดูด่วน
    'urgent', jsonb_build_object(
      'missions_pending',   (select count(*) from sbc.mission_submissions where status = 'pending'),
      'missions_stale',     (select count(*) from sbc.mission_submissions where status = 'pending' and created_at < now() - interval '7 days'),
      'redemptions_pending',(select count(*) from sbc.redemptions where status = 'pending'),
      'inactive_30',        (select count(*) from sbc.employees e where e.status = 'active'
                              and not exists (select 1 from sbc.visits v where v.emp_id = e.emp_id and v.day > t_now - 30)),
      'no_password',        (select count(*) from sbc.employees e where e.status = 'active'
                              and not exists (select 1 from sbc.credentials c where c.emp_id = e.emp_id and c.pw_hash is not null)),
      'rewards_low',        coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'stock', stock) order by stock)
                               from sbc.rewards where status = 'active' and stock <= 3), '[]'::jsonb))));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── สรุปแต้มของฉัน (หน้าประวัติแต้ม) ────────────────────────────────────────────
create or replace function api.my_points_summary(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; m0 timestamptz := date_trunc('month', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok';
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object(
    'balance',      coalesce((select balance from sbc.point_balances where emp_id = v_emp), 0),
    'earned_total', coalesce((select earned_total from sbc.point_balances where emp_id = v_emp), 0),
    'month', jsonb_build_object(
      'earned', (select coalesce(sum(delta),0) from sbc.points_ledger where emp_id = v_emp and delta > 0 and created_at >= m0),
      'spent',  (select coalesce(-sum(delta),0) from sbc.points_ledger where emp_id = v_emp and delta < 0 and created_at >= m0),
      'count',  (select count(*) from sbc.points_ledger where emp_id = v_emp and created_at >= m0)),
    'months', coalesce((select jsonb_agg(jsonb_build_object('t', to_char(g.m, 'MM/YY'), 'earned', e, 'spent', s) order by g.m) from (
        select g.m,
               coalesce((select sum(delta) from sbc.points_ledger where emp_id = v_emp and delta > 0
                          and created_at >= g.m and created_at < g.m + interval '1 month'), 0) e,
               coalesce((select -sum(delta) from sbc.points_ledger where emp_id = v_emp and delta < 0
                          and created_at >= g.m and created_at < g.m + interval '1 month'), 0) s
          from generate_series(m0 - interval '5 months', m0, interval '1 month') g(m)) g), '[]'::jsonb),
    'sources', coalesce((select jsonb_agg(jsonb_build_object('label_th', t.label_th, 'label_en', t.label_en, 'pts', s) order by s desc) from (
        select event_code, sum(delta) s from sbc.points_ledger
         where emp_id = v_emp and delta > 0 and created_at >= m0 group by 1 order by 2 desc limit 5) q
        join sbc.event_types t on t.code = q.event_code), '[]'::jsonb)));
end $$;

-- ── สถิติทีม/แผนก (หน้าทีมของฉัน) ──────────────────────────────────────────────
create or replace function api.my_team_stats(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint; m0 timestamptz := date_trunc('month', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok';
        v_mon int := extract(month from sbc.today_th());
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  if v_dept is null then return sbc.ok(jsonb_build_object('dept', null)); end if;

  return sbc.ok(jsonb_build_object(
    'dept', v_dept,
    'members',      (select count(*) from sbc.employees where status = 'active' and dept_id = v_dept),
    'online',       (select count(*) from sbc.employees e where e.status = 'active' and e.dept_id = v_dept and sbc.presence_of(e.emp_id) = 'online'),
    'points_month', (select coalesce(sum(l.delta),0) from sbc.points_ledger l join sbc.employees e on e.emp_id = l.emp_id
                      where e.dept_id = v_dept and l.delta > 0 and l.created_at >= m0),
    'missions_month', (select count(*) from sbc.mission_submissions s join sbc.employees e on e.emp_id = s.emp_id
                        where e.dept_id = v_dept and s.status = 'approved' and s.created_at >= m0),
    -- อันดับแผนก: แต้มเฉลี่ยต่อคนเดือนนี้ (เทียบแผนกที่มีอย่างน้อย 2 คน)
    'dept_rank', (select r from (
        select dept_id, rank() over (order by avg_pts desc) r from (
          select e.dept_id, coalesce(sum(l.delta),0)::numeric / count(distinct e.emp_id) avg_pts
            from sbc.employees e left join sbc.points_ledger l on l.emp_id = e.emp_id and l.delta > 0 and l.created_at >= m0
           where e.status = 'active' and e.dept_id is not null group by e.dept_id having count(distinct e.emp_id) >= 2) a) b
       where dept_id = v_dept),
    'dept_count', (select count(*) from (select dept_id from sbc.employees where status = 'active' and dept_id is not null
                                          group by dept_id having count(*) >= 2) c),
    -- หัวหน้าในแผนก (ผังย่อ)
    'leads', coalesce((select jsonb_agg(jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th,
                 'pos_th', p.name_th, 'avatar', sbc.file_url(e.avatar_file, 128), 'presence', sbc.presence_of(e.emp_id))
               order by sbc.frame_position(e) desc, e.emp_id)
             from sbc.employees e left join sbc.positions p on p.id = e.position_id
            where e.status = 'active' and e.dept_id = v_dept and sbc.frame_position(e) >= 5), '[]'::jsonb),
    -- วันเกิด / ครบรอบงาน ในแผนกเดือนนี้
    'celebrate', coalesce((select jsonb_agg(x order by (x->>'day')::int) from (
        select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th,
                 'avatar', sbc.file_url(e.avatar_file, 96), 'kind', 'birthday', 'day', extract(day from e.birth_date)::int) x
          from sbc.employees e where e.status = 'active' and e.dept_id = v_dept and e.birth_date is not null
           and extract(month from e.birth_date) = v_mon and sbc.birthday_visible(e)
        union all
        select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th,
                 'avatar', sbc.file_url(e.avatar_file, 96), 'kind', 'anniversary', 'day', extract(day from e.start_date)::int,
                 'years', extract(year from sbc.today_th())::int - extract(year from e.start_date)::int) x
          from sbc.employees e where e.status = 'active' and e.dept_id = v_dept and e.start_date is not null
           and extract(month from e.start_date) = v_mon and e.start_date < sbc.today_th() - 300) q), '[]'::jsonb)));
end $$;

-- ── อันดับ v2: ตามช่วงเวลา + ลูกศรขยับ (เทียบ 7 วันก่อน) + คนรอบตัว + แผนก ─────
-- แสดงท็อป 10 + ตัวเอง + คนรอบตัว (ไม่โชว์ทั้งตาราง ลดแรงกดดันคนอันดับท้าย — ตามแผน)
create or replace function api.ranking2(p_token text, p_period text default 'month', p_dept int default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_from timestamptz; v_cut timestamptz := now() - interval '7 days'; v_per text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  v_per := case when p_period in ('month', 'year', 'all') then p_period else 'month' end;
  v_from := case v_per when 'month' then date_trunc('month', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok'
                       when 'year'  then date_trunc('year',  now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok'
                       else '-infinity'::timestamptz end;

  return (with s as (
    -- ตลอดกาล = แต้มสะสมทั้งหมด (earned_total) · เดือน/ปี = แต้มที่ได้ในช่วงนั้น · prev = ณ 7 วันก่อน
    select e.emp_id, e.dept_id,
           case when v_per = 'all' then coalesce(pb.earned_total, 0)
                else coalesce(sum(l.delta) filter (where l.created_at >= v_from), 0) end score,
           case when v_per = 'all' then coalesce(pb.earned_total, 0) - coalesce(sum(l.delta) filter (where l.created_at >= v_cut), 0)
                else coalesce(sum(l.delta) filter (where l.created_at >= v_from and l.created_at < v_cut), 0) end prev_score
      from sbc.employees e
      left join sbc.point_balances pb on pb.emp_id = e.emp_id
      left join sbc.points_ledger l on l.emp_id = e.emp_id and l.delta > 0
             and l.created_at >= case when v_per = 'all' then v_cut else v_from end
     where e.status = 'active' and (p_dept is null or e.dept_id = p_dept)
     group by e.emp_id, e.dept_id, pb.earned_total
  ), r as (
    -- rk = ลำดับที่แสดง (ไม่ซ้ำ) · move เทียบด้วย rank() (คะแนนเท่ากัน = อันดับเท่ากัน) เฉพาะคนที่มีแต้มเมื่อ 7 วันก่อน
    select s.*, row_number() over (order by score desc, emp_id) rk,
           rank() over (order by score desc) crk,
           case when prev_score > 0 then rank() over (order by prev_score desc) end prk
      from s
  ), card as (
    select r.*, jsonb_build_object('rank', r.rk, 'move', case when r.score <= 0 then 0 when r.prk is null then null else r.prk - r.crk end,
             'score', r.score, 'emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th, 'nick_en', e.nick_en,
             'dept_th', d.name_th, 'dept_en', d.name_en, 'avatar', sbc.file_url(e.avatar_file, 128), 'me', e.emp_id = v_emp,
             'frame', jsonb_build_object('tier', sbc.frame_tier(e))) j
      from r join sbc.employees e on e.emp_id = r.emp_id left join sbc.departments d on d.id = e.dept_id
  ), me as (select rk from card where emp_id = v_emp)
  select sbc.ok(jsonb_build_object(
    'period', v_per,
    'participants', (select count(*) from card where score > 0),
    'top', coalesce((select jsonb_agg(j order by rk) from card where rk <= 10 and score > 0), '[]'::jsonb),
    'me', (select j from card where emp_id = v_emp),
    'around', coalesce((select jsonb_agg(card.j order by card.rk) from card, me
                        where card.rk between me.rk - 2 and me.rk + 2 and card.rk > 10), '[]'::jsonb),
    'depts', case when p_dept is not null then '[]'::jsonb else coalesce((select jsonb_agg(x order by (x->>'rank')::int) from (
        select jsonb_build_object('rank', rank() over (order by round(avg(c.score)) desc), 'dept_id', c.dept_id,
                 'name_th', d.name_th, 'name_en', d.name_en, 'members', count(*), 'avg', round(avg(c.score)),
                 'total', sum(c.score), 'mine', bool_or(c.emp_id = v_emp)) x
          from card c join sbc.departments d on d.id = c.dept_id
         group by c.dept_id, d.name_th, d.name_en having count(*) >= 2) q), '[]'::jsonb) end))
  from (select 1) z);
end $$;

-- ── อยากได้ (wishlist) ───────────────────────────────────────────────────────
create table if not exists sbc.wishlist (
  emp_id      text   not null references sbc.employees(emp_id) on delete cascade,
  reward_id   bigint not null references sbc.rewards(id) on delete cascade,
  created_at  timestamptz not null default now(),
  notified_at timestamptz,
  primary key (emp_id, reward_id)
);
create index if not exists wishlist_reward_idx on sbc.wishlist (reward_id);

create or replace function api.wishlist_toggle(p_token text, p_reward_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_on boolean;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not exists (select 1 from sbc.rewards where id = p_reward_id and status = 'active') then return sbc.err('E_NOT_FOUND'); end if;
  delete from sbc.wishlist where emp_id = v_emp and reward_id = p_reward_id;
  if found then v_on := false;
  else insert into sbc.wishlist(emp_id, reward_id) values (v_emp, p_reward_id); v_on := true; end if;
  return sbc.ok(jsonb_build_object('wished', v_on));
end $$;

-- ของรางวัล (เขียนทับ 004): เพิ่มป้าย ใหม่ / ใกล้หมด / ยอดนิยม + อยากได้ + จำนวนคนแลก
create or replace function api.reward_list(p_token text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object(
    'balance', coalesce((select balance from sbc.point_balances where emp_id = v_emp), 0),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'name_en', r.name_en,
               'detail', r.detail, 'detail_en', r.detail_en, 'image', sbc.file_url(r.image_file, 600),
               'cost', r.cost, 'stock', r.stock,
               'is_new', r.created_at > now() - interval '14 days',
               'low', r.stock between 1 and 3,
               'popular', r.id in (select reward_id from sbc.redemptions where created_at > now() - interval '30 days'
                                    and status <> 'rejected' group by reward_id order by count(*) desc limit 3),
               'redeemed_30', (select count(*) from sbc.redemptions x where x.reward_id = r.id and x.created_at > now() - interval '30 days' and x.status <> 'rejected'),
               'wished', exists (select 1 from sbc.wishlist w where w.emp_id = v_emp and w.reward_id = r.id))
             order by r.sort, r.cost, r.id)
             from sbc.rewards r where r.status = 'active'), '[]'::jsonb)));
end $$;

-- แจ้งเตือนเมื่อแต้มพอแลกของที่อยากได้ (แจ้งครั้งเดียวจนกว่าแต้มจะตกลงต่ำกว่าอีก)
create or replace function sbc.wishlist_notify()
returns int language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare n int := 0; rec record;
begin
  -- แต้มตกลงต่ำกว่าราคา → เปิดให้แจ้งได้อีกครั้งเมื่อถึงใหม่
  update sbc.wishlist w set notified_at = null
    from sbc.rewards r, sbc.point_balances b
   where r.id = w.reward_id and b.emp_id = w.emp_id and w.notified_at is not null and b.balance < r.cost;
  for rec in select w.emp_id, w.reward_id, r.name, r.name_en, r.cost
             from sbc.wishlist w join sbc.rewards r on r.id = w.reward_id
             join sbc.point_balances b on b.emp_id = w.emp_id
            where w.notified_at is null and r.status = 'active' and r.stock > 0 and b.balance >= r.cost loop
    insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    values (rec.emp_id, 'แต้มคุณพอแลก "' || rec.name || '" แล้ว', 'You can now redeem "' || coalesce(rec.name_en, rec.name) || '"',
            'ของที่คุณกดอยากได้ ใช้ ' || rec.cost || ' แต้ม — ไปแลกได้เลย', 'An item on your wishlist (' || rec.cost || ' pts)',
            'redeem', 'reward', rec.reward_id::text);
    update sbc.wishlist set notified_at = now() where emp_id = rec.emp_id and reward_id = rec.reward_id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- งานรายชั่วโมง (เขียนทับ 013): เหรียญ + แจ้งเตือนของที่อยากได้
create or replace function api.sys_medals_run()
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
begin
  return sbc.ok(coalesce(sbc.medals_run_all(null, 'system'), '{}'::jsonb) || jsonb_build_object('wishlist_notified', sbc.wishlist_notify()));
end $$;

-- ตั้งค่าส่วนตัว (เขียนทับ 009): เพิ่มคีย์ motion (ลดการเคลื่อนไหว) · font รองรับ xl
create or replace function api.me_prefs_set(p_token text, p_prefs jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_clean jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if jsonb_typeof(p_prefs) <> 'object' or length(p_prefs::text) > 2000 then return sbc.err('E_INVALID'); end if;
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v_clean
    from jsonb_each(p_prefs) where key in ('theme', 'accent', 'lang', 'density', 'font', 'sound', 'show_birthday', 'motion');
  update sbc.employees set extra = jsonb_set(extra, '{prefs}', coalesce(extra->'prefs', '{}'::jsonb) || v_clean), updated_at = now()
   where emp_id = v_emp;
  perform sbc.log_event(v_emp, 'PREFS_CHANGE', null, null, null, v_clean);
  return sbc.ok(jsonb_build_object('prefs', (select extra->'prefs' from sbc.employees where emp_id = v_emp)));
end $$;

insert into sbc.migrations(name) values ('020_insights_rank_wishlist') on conflict do nothing;
