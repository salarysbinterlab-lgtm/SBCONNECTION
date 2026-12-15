-- 046_stars_activity.sql — ดาวเด่นประจำเดือน: ตัดสินจาก "กิจกรรมรวม" ไม่ใช่แต้มอย่างเดียว
-- เดิม (021/022): เรียงจากแต้มที่ได้ในเดือนนั้นอย่างเดียว → ใครได้แต้มเยอะสุด 3 คนแรกเป็นดาวเด่น
-- ใหม่: คะแนนรวม 100 เต็ม จาก 4 ด้าน — แต้ม 40 · ภารกิจ 25 · อ่านข่าว 20 · แลกรางวัล 15
--   แต่ละด้านมี "เพดาน" (cap) ทำให้คนที่ทุ่มด้านเดียวจนสุดโต่งไม่กินรวบ และคนที่ทำครบทุกด้านได้เปรียบ
--   น้ำหนักและเพดานปรับได้ที่ setting 'stars.weights' (admin) โดยไม่ต้องแก้โค้ด
-- หมายเหตุ: ยังนับเฉพาะพนักงาน role='user' ที่ status='active' เหมือนเดิม

alter table sbc.monthly_stars add column if not exists score numeric(6, 2) not null default 0;
alter table sbc.monthly_stars add column if not exists act jsonb not null default '{}'::jsonb;

-- ค่าตั้งต้นของน้ำหนัก/เพดาน (ใส่ครั้งเดียว ไม่ทับของเดิมถ้าแอดมินแก้ไว้แล้ว)
insert into sbc.settings(key, value, description, is_public, level) values
  ('stars.weights', '{"w_points":40,"w_mission":25,"w_news":20,"w_redeem":15,"cap_points":500,"cap_mission":20,"cap_news":30,"cap_redeem":4}',
   'ดาวเด่นประจำเดือน: คะแนนรวม 100 เต็ม · w_* = น้ำหนักแต่ละด้าน (แต้ม/ภารกิจ/อ่านข่าว/แลกรางวัล) · cap_* = ทำถึงเท่านี้ถือว่าเต็มด้านนั้น', true, 'admin')
on conflict (key) do nothing;

-- ── คะแนนกิจกรรมของคน 1 คน ในช่วงเวลาหนึ่ง ──
-- คืน jsonb: แต่ละด้านบอกทั้งจำนวนจริง (raw) และคะแนนที่ได้ (sc) เพื่อให้หน้าเว็บอธิบายได้ว่าทำไมถึงได้อันดับนี้
create or replace function sbc.stars_score(p_emp text, p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable set search_path = pg_catalog, sbc as $$
declare w jsonb := coalesce(sbc.setting('stars.weights'), '{}'::jsonb);
        wp numeric := coalesce((w->>'w_points')::numeric, 40); wm numeric := coalesce((w->>'w_mission')::numeric, 25);
        wn numeric := coalesce((w->>'w_news')::numeric, 20); wr numeric := coalesce((w->>'w_redeem')::numeric, 15);
        cp numeric := greatest(1, coalesce((w->>'cap_points')::numeric, 500)); cm numeric := greatest(1, coalesce((w->>'cap_mission')::numeric, 20));
        cn numeric := greatest(1, coalesce((w->>'cap_news')::numeric, 30)); cr numeric := greatest(1, coalesce((w->>'cap_redeem')::numeric, 4));
        v_pts int; v_mis int; v_news int; v_red int; s_pts numeric; s_mis numeric; s_news numeric; s_red numeric;
begin
  -- แต้มที่ได้ในเดือนนั้น (ไม่นับแต้มรางวัลดาวเด่นเอง กันวนลูป)
  select coalesce(sum(delta), 0)::int into v_pts from sbc.points_ledger
   where emp_id = p_emp and delta > 0 and created_at >= p_from and created_at < p_to and event_code <> 'MONTHLY_STAR';
  -- ภารกิจที่ผ่านการอนุมัติ (ยึดเวลาที่อนุมัติ เพราะนั่นคือตอนที่งานเสร็จจริง)
  select count(*)::int into v_mis from sbc.mission_submissions
   where emp_id = p_emp and status = 'approved' and coalesce(reviewed_at, created_at) >= p_from and coalesce(reviewed_at, created_at) < p_to;
  -- ข่าวที่อ่าน (นับบทความละครั้ง ตามที่ news_reads เก็บ)
  select count(*)::int into v_news from sbc.news_reads where emp_id = p_emp and at >= p_from and at < p_to;
  -- รางวัลที่แลก (ไม่นับใบที่ถูกยกเลิก)
  select count(*)::int into v_red from sbc.redemptions
   where emp_id = p_emp and created_at >= p_from and created_at < p_to and coalesce(status, '') <> 'cancelled';

  s_pts := round(wp * least(v_pts, cp) / cp, 2);
  s_mis := round(wm * least(v_mis, cm) / cm, 2);
  s_news := round(wn * least(v_news, cn) / cn, 2);
  s_red := round(wr * least(v_red, cr) / cr, 2);
  return jsonb_build_object(
    'points', jsonb_build_object('raw', v_pts, 'sc', s_pts, 'cap', cp, 'w', wp),
    'mission', jsonb_build_object('raw', v_mis, 'sc', s_mis, 'cap', cm, 'w', wm),
    'news', jsonb_build_object('raw', v_news, 'sc', s_news, 'cap', cn, 'w', wn),
    'redeem', jsonb_build_object('raw', v_red, 'sc', s_red, 'cap', cr, 'w', wr),
    'total', round(s_pts + s_mis + s_news + s_red, 2));
end $$;

-- ── ตารางคะแนนทั้งบริษัทในช่วงเวลาหนึ่ง (ใช้ทั้งตอนตัดรอบจริง และตอนดูสดระหว่างเดือน) ──
create or replace function sbc.stars_table(p_from timestamptz, p_to timestamptz, p_limit int default 3)
returns table (emp_id text, score numeric, act jsonb, pts int) language sql stable set search_path = pg_catalog, sbc as $$
  select q.emp_id, (q.act->>'total')::numeric, q.act, (q.act->'points'->>'raw')::int
    from (select e.emp_id, sbc.stars_score(e.emp_id, p_from, p_to) act
            from sbc.employees e where e.status = 'active' and e.role = 'user') q
   where (q.act->>'total')::numeric > 0
   order by (q.act->>'total')::numeric desc, (q.act->'points'->>'raw')::int desc, q.emp_id
   limit p_limit
$$;

-- ── ตัดรอบดาวเด่นของเดือนที่แล้ว (แทนของเดิมใน 022) ──
create or replace function sbc.monthly_stars_run()
returns int language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare v_m date := (date_trunc('month', sbc.today_th()) - interval '1 month')::date; n int := 0; s record; rk int := 0;
        v_from timestamptz; v_to timestamptz; v_rw jsonb := coalesce(sbc.setting('stars.reward'), '{}'::jsonb);
begin
  if exists (select 1 from sbc.monthly_stars where month = v_m) then return 0; end if;
  v_from := v_m::timestamp at time zone 'Asia/Bangkok'; v_to := (v_m + interval '1 month')::timestamp at time zone 'Asia/Bangkok';
  for s in select * from sbc.stars_table(v_from, v_to, 3) loop
    rk := rk + 1;
    insert into sbc.monthly_stars(month, rank, emp_id, points, score, act)
    values (v_m, rk, s.emp_id, s.pts, s.score, s.act) on conflict do nothing;
    insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    values (s.emp_id, '⭐ คุณคือดาวเด่นอันดับ ' || rk || ' ประจำเดือน ' || to_char(v_m, 'MM/YYYY'),
            '⭐ You are star #' || rk || ' of ' || to_char(v_m, 'MM/YYYY'),
            'คะแนนกิจกรรมรวม ' || s.score || '/100 — แต้ม ' || (s.act->'points'->>'raw') || ' · ภารกิจ ' || (s.act->'mission'->>'raw')
              || ' · อ่านข่าว ' || (s.act->'news'->>'raw') || ' · แลกรางวัล ' || (s.act->'redeem'->>'raw') || ' ขอบคุณที่มีส่วนร่วมนะ',
            'Activity score ' || s.score || '/100 — thank you for taking part!', 'medal', 'medal', null);
    perform sbc.log_event(s.emp_id, 'MONTHLY_STAR', 'month', v_m::text, null,
                          jsonb_build_object('rank', rk, 'points', s.pts, 'score', s.score, 'act', s.act), null, 'system');
    perform sbc.star_award(v_m, rk::int, coalesce((v_rw->>rk::text)::int, 0), null, 'system');
    n := n + 1;
  end loop;
  return n;
end $$;

-- ── ส่งคะแนนย่อยไปให้หน้าเว็บอธิบายได้ ──
create or replace function sbc.stars_json(p_months int default 3)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select coalesce(jsonb_agg(jsonb_build_object('month', m.month, 'items', (
           select jsonb_agg(jsonb_build_object('rank', s.rank, 'points', s.points, 'score', s.score, 'act', s.act,
                    'emp_id', e.emp_id, 'name', sbc.display_name(e),
                    'nick_th', e.nick_th, 'avatar', sbc.file_url(e.avatar_file, 128)) order by s.rank)
             from sbc.monthly_stars s join sbc.employees e on e.emp_id = s.emp_id where s.month = m.month)) order by m.month desc), '[]'::jsonb)
    from (select distinct month from sbc.monthly_stars order by month desc limit p_months) m
$$;

-- ── ดูสดว่าเดือนนี้ใครกำลังนำ + คะแนนของตัวเอง (ทุกคนเปิดดูได้ ความโปร่งใสช่วยให้คนอยากร่วม) ──
create or replace function api.stars_live(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_from timestamptz; v_to timestamptz; v_m date := date_trunc('month', sbc.today_th())::date;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  v_from := v_m::timestamp at time zone 'Asia/Bangkok'; v_to := (v_m + interval '1 month')::timestamp at time zone 'Asia/Bangkok';
  return sbc.ok(jsonb_build_object(
    'month', v_m,
    'days_left', greatest(0, ((v_m + interval '1 month')::date - sbc.today_th())),
    'weights', coalesce(sbc.setting('stars.weights'), '{}'::jsonb),
    'top', coalesce((select jsonb_agg(j order by rk)
                       from (select row_number() over (order by t.score desc, t.pts desc, t.emp_id) rk,
                                    jsonb_build_object('emp_id', t.emp_id, 'score', t.score, 'act', t.act,
                                      'name', sbc.display_name(e), 'nick_th', e.nick_th,
                                      'avatar', sbc.file_url(e.avatar_file, 128), 'mine', t.emp_id = v_emp) j
                               from sbc.stars_table(v_from, v_to, 5) t join sbc.employees e on e.emp_id = t.emp_id) q), '[]'::jsonb),
    'me', case when exists (select 1 from sbc.employees where emp_id = v_emp and role = 'user')
               then sbc.stars_score(v_emp, v_from, v_to) else null end));
end $$;

insert into sbc.migrations(name) values ('046_stars_activity') on conflict do nothing;
notify pgrst, 'reload schema';
