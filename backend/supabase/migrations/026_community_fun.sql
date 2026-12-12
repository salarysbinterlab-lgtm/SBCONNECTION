-- =============================================================================
-- 026_community_fun.sql — รอบ 5C: รีแอคชันดูได้ว่าใครกด · ออนไลน์ตอนนี้ · เช็กอารมณ์ทีม · โมเมนต์ฉลองทั้งบริษัท
-- -----------------------------------------------------------------------------
--   reactions_who      ใครกดรีแอคชันอะไร (กดที่ตัวเลขใต้โพสต์)
--   online_now         คนที่กำลังใช้แอป (แผนกเดียวกันก่อน) สำหรับแถบ "ออนไลน์ตอนนี้"
--   mood_*             เช็กอารมณ์วันละครั้ง (เปลี่ยนได้ในวันเดียวกัน) · โชว์แค่ภาพรวม ไม่มีใครเห็นของรายคน
--                      ภาพรวมแผนกโชว์เมื่อตอบ ≥ 5 คน (กันเดาตัวคน) · HR ดูแนวโน้มรายวันในแดชบอร์ด
--   moments            เรื่องน่าฉลองของทั้งบริษัทใน 48 ชม. (เหรียญระดับทองขึ้นไป · ครบรอบงานปีหลัก · ดาวเด่นประจำเดือน)
-- =============================================================================

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('MOOD_SET', 'app', 'เช็กอารมณ์', 'Mood check-in', false)
on conflict (code) do nothing;

-- ── ใครกดรีแอคชัน ────────────────────────────────────────────────────────────────
create or replace function api.reactions_who(p_token text, p_type text, p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.target_ok(p_type, p_id) then return sbc.err('E_NOT_FOUND'); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('kind', r.kind, 'at', r.at, 'me', r.emp_id = v_emp) || sbc.person_card(e) order by r.at desc)
    from (select * from sbc.reactions where target_type = p_type and target_id = p_id order by at desc limit 200) r
    join sbc.employees e on e.emp_id = r.emp_id), '[]'::jsonb)));
end $$;

-- ── ออนไลน์ตอนนี้ ─────────────────────────────────────────────────────────────────
create or replace function api.online_now(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object(
    'count', (select count(*) from sbc.presence p join sbc.employees e on e.emp_id = p.emp_id
               where e.status = 'active' and p.seen_at > now() - interval '2 minutes'),
    'items', coalesce((select jsonb_agg(x) from (
       select sbc.person_card(e) || jsonb_build_object('me', e.emp_id = v_emp, 'same_dept', e.dept_id is not distinct from v_dept,
                'dept_th', (select name_th from sbc.departments where id = e.dept_id)) x
         from sbc.presence p join sbc.employees e on e.emp_id = p.emp_id
        where e.status = 'active' and p.seen_at > now() - interval '2 minutes'
        order by (e.emp_id = v_emp), (e.dept_id is not distinct from v_dept) desc, p.seen_at desc
        limit 60) t), '[]'::jsonb)));
end $$;

-- ── เช็กอารมณ์ทีม ──────────────────────────────────────────────────────────────────
create table if not exists sbc.moods (
  emp_id text not null references sbc.employees(emp_id) on delete cascade,
  day    date not null,
  mood   smallint not null check (mood between 1 and 5),     -- 1 แย่มาก … 5 ดีมาก
  at     timestamptz not null default now(),
  primary key (emp_id, day)
);
create index if not exists moods_day_idx on sbc.moods (day);

create or replace function sbc.mood_dist(p_day date, p_dept smallint default null, p_all boolean default true)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('n', count(*), 'avg', round(avg(m.mood), 2),
           'dist', jsonb_build_array(count(*) filter (where m.mood = 1), count(*) filter (where m.mood = 2), count(*) filter (where m.mood = 3),
                                     count(*) filter (where m.mood = 4), count(*) filter (where m.mood = 5)))
    from sbc.moods m join sbc.employees e on e.emp_id = m.emp_id
   where m.day = p_day and (p_all or e.dept_id is not distinct from p_dept)
$$;

create or replace function api.mood_today(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint; v_day date := sbc.today_th(); v_team jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  v_team := sbc.mood_dist(v_day, v_dept, false);
  return sbc.ok(jsonb_build_object(
    'mine', (select mood from sbc.moods where emp_id = v_emp and day = v_day),
    -- ภาพรวมบริษัทก็ใช้เกณฑ์ ≥5 คำตอบ (น้อยกว่านั้นคนตอบด้วยกันเดาคำตอบกันได้) — คืนแค่จำนวนคนตอบ
    'company', case when (sbc.mood_dist(v_day)->>'n')::int >= 5 then sbc.mood_dist(v_day) else jsonb_build_object('n', (sbc.mood_dist(v_day)->>'n')::int) end,
    'team', case when (v_team->>'n')::int >= 5 then v_team end,
    'team_n', (v_team->>'n')::int));
end $$;

create or replace function api.mood_set(p_token text, p_mood int)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if p_mood is null or p_mood not between 1 and 5 then return sbc.err('E_INVALID'); end if;
  insert into sbc.moods(emp_id, day, mood) values (v_emp, sbc.today_th(), p_mood)
  on conflict (emp_id, day) do update set mood = excluded.mood, at = now();
  return api.mood_today(p_token);
end $$;

-- HR/แอดมิน: แนวโน้มรายวัน (วันที่ตอบ < 5 คน ไม่โชว์ค่าเฉลี่ย กันเดาตัวคน)
create or replace function api.adm_mood_trend(p_token text, p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_d int := least(greatest(coalesce(p_days, 30), 7), 120);
begin
  v_emp := sbc.admin_emp(p_token, 'admin.view');
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('t', to_char(g.d, 'DD/MM'), 'day', g.d,
           'n', coalesce(q.n, 0), 'avg', case when q.n >= 5 then q.a end) order by g.d)
    from generate_series(sbc.today_th() - v_d + 1, sbc.today_th(), interval '1 day') g(d)
    left join (select day, count(*) n, round(avg(mood), 2) a from sbc.moods group by day) q on q.day = g.d::date), '[]'::jsonb),
    'today', sbc.mood_dist(sbc.today_th())));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── โมเมนต์ฉลองทั้งบริษัท (48 ชม.) ───────────────────────────────────────────────────
create or replace function api.moments(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_today date := sbc.today_th();
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x order by x->>'at' desc) from (
    -- เหรียญระดับทองขึ้นไป
    select jsonb_build_object('id', 'medal:' || a.id, 'type', 'medal', 'at', a.awarded_at, 'who', sbc.person_card(e), 'me', e.emp_id = v_emp,
             'medal', sbc.medal_json(m)) x
      from sbc.medal_awards a join sbc.medals m on m.id = a.medal_id join sbc.employees e on e.emp_id = a.emp_id
     where a.source <> 'backfill' and m.tier in ('gold', 'platinum', 'diamond', 'legendary') and e.status = 'active'
       and a.awarded_at > now() - interval '48 hours'
    union all
    -- ครบรอบงานปีหลัก (1, 3, 5, 10, 15, 20 …) วันนี้
    select jsonb_build_object('id', 'anniv:' || e.emp_id || ':' || extract(year from v_today), 'type', 'anniversary',
             'at', (v_today::timestamp at time zone 'Asia/Bangkok'), 'who', sbc.person_card(e), 'me', e.emp_id = v_emp,
             'years', extract(year from age(v_today, e.start_date))::int)
      from sbc.employees e
     where e.status = 'active' and e.start_date is not null and to_char(e.start_date, 'MM-DD') = to_char(v_today, 'MM-DD')
       and extract(year from age(v_today, e.start_date))::int in (1, 3, 5, 10, 15, 20, 25, 30, 35, 40)
    union all
    -- ดาวเด่นประจำเดือน (3 วันแรกหลังประกาศ)
    select jsonb_build_object('id', 'star:' || to_char(s.month, 'YYYYMM'), 'type', 'star', 'at', max(s.created_at), 'month', s.month,
             'items', jsonb_agg(jsonb_build_object('rank', s.rank, 'who', sbc.person_card(e)) order by s.rank),
             'me', bool_or(e.emp_id = v_emp)) x
      from sbc.monthly_stars s join sbc.employees e on e.emp_id = s.emp_id
     where s.created_at > now() - interval '3 days'
     group by s.month
    limit 10) t), '[]'::jsonb)));
end $$;

insert into sbc.migrations(name) values ('026_community_fun') on conflict do nothing;
