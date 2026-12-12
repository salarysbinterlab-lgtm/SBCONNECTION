-- =============================================================================
-- 029_medal_tiers10.sql — รอบ 6M: เหรียญทุกหมวด 5 → 10 ระดับ
-- -----------------------------------------------------------------------------
--   ระดับ: บรอนซ์ · ซิลเวอร์ · โกลด์ · แพลทินัม · ไดมอนด์ · รูบี้ · มรกต · แซฟไฟร์ · อเมทิสต์ · มาสเตอร์  (+ ตำนาน = ระดับพิเศษเหมือนเดิม)
--   เกณฑ์เดิมไม่เปลี่ยน (ใครได้แล้วยังได้อยู่) · เพิ่ม 5 ระดับเหนือไดมอนด์ทุกหมวด · ภารกิจ 10 เหรียญเดิมจัดระดับใหม่ให้ครบ 10 ขั้น
--   ใบเซอร์ / สะสมเหรียญ (เดิมมีแต่ตำนาน) / คอมเมนต์ (เดิมไม่มีเหรียญ) ได้ครบ 10 ระดับ · เกณฑ์ใหม่เลี่ยงเลขที่ตรงกับเหรียญตำนานเดิม
--   ใครผ่านเกณฑ์ใหม่อยู่แล้ว → ได้ย้อนหลัง ไม่ได้แต้ม ไม่แจ้งเตือน (ครั้งเดียว · เหมือนตอนเปิดระบบเหรียญ)
--   เขียนทับในไฟล์นี้: sbc.medals_of (013) · api.adm_medal_save (013) · api.moments (026)
-- =============================================================================

-- ลำดับระดับ (0 = ไม่รู้จัก) — ใช้แทนรายการ tier ที่เขียนกระจายไว้
create or replace function sbc.medal_tier_rank(p_tier text)
returns int language sql immutable as $$
  select coalesce(array_position(array['bronze','silver','gold','platinum','diamond','ruby','emerald','sapphire','amethyst','master','legendary'], p_tier), 0)
$$;

alter table sbc.medals drop constraint if exists medals_tier_check;
alter table sbc.medals add constraint medals_tier_check check (sbc.medal_tier_rank(tier) > 0);

-- แต้มตามระดับ (เหรียญตั้งต้น) — แอดมินแก้รายเหรียญได้
create or replace function sbc.medal_tier_points(p_tier text)
returns int language sql immutable as $$
  select (array[10,20,30,50,100,120,140,160,180,200,300])[greatest(sbc.medal_tier_rank(p_tier), 1)]
$$;

-- ภารกิจ: 10 เหรียญเดิม (10…100) จัดให้ครบ 10 ระดับเรียงขั้น
update sbc.medals m set tier = t.tier, points = sbc.medal_tier_points(t.tier), updated_at = now()
  from (values (10,'bronze'),(20,'silver'),(30,'gold'),(40,'platinum'),(50,'diamond'),(60,'ruby'),(70,'emerald'),(80,'sapphire'),(90,'amethyst'),(100,'master')) t(th, tier)
 where m.seed_key = 'seed:missions_done:' || t.th and m.tier is distinct from t.tier;

-- ระดับใหม่ของแต่ละหมวด (seed_key กันซ้ำ)
insert into sbc.medals(seed_key, name_th, name_en, kind, threshold, tier, emblem, points, sort)
select 'seed:' || s.kind || ':' || s.th, s.name_th, s.name_en, s.kind, s.th, s.tier, s.emblem, sbc.medal_tier_points(s.tier), s.th
from (values
  ('activity', 700, 'ruby', 'flame', 'ขยัน 700', 'Active 700'),
  ('activity', 900, 'emerald', 'flame', 'ขยัน 900', 'Active 900'),
  ('activity', 1200, 'sapphire', 'flame', 'ขยัน 1,200', 'Active 1,200'),
  ('activity', 1500, 'amethyst', 'flame', 'ขยัน 1,500', 'Active 1,500'),
  ('activity', 1800, 'master', 'flame', 'มาสเตอร์ความขยัน 1,800', 'Activity master 1,800'),
  ('kudos_received', 125, 'ruby', 'heart', 'ขวัญใจ 125', 'Appreciated 125'),
  ('kudos_received', 150, 'emerald', 'heart', 'ขวัญใจ 150', 'Appreciated 150'),
  ('kudos_received', 175, 'sapphire', 'heart', 'ขวัญใจ 175', 'Appreciated 175'),
  ('kudos_received', 200, 'amethyst', 'heart', 'ขวัญใจ 200', 'Appreciated 200'),
  ('kudos_received', 250, 'master', 'heart', 'มาสเตอร์ขวัญใจ 250', 'Beloved master 250'),
  ('kudos_given', 150, 'ruby', 'clap', 'ใจดี 150', 'Kind 150'),
  ('kudos_given', 200, 'emerald', 'clap', 'ใจดี 200', 'Kind 200'),
  ('kudos_given', 300, 'sapphire', 'clap', 'ใจดี 300', 'Kind 300'),
  ('kudos_given', 400, 'amethyst', 'clap', 'ใจดี 400', 'Kind 400'),
  ('kudos_given', 500, 'master', 'clap', 'มาสเตอร์ให้กำลังใจ 500', 'Encouragement master 500'),
  ('login_streak', 130, 'ruby', 'star', 'ติดกัน 130 วัน', '130-day streak'),
  ('login_streak', 160, 'emerald', 'star', 'ติดกัน 160 วัน', '160-day streak'),
  ('login_streak', 200, 'sapphire', 'star', 'ติดกัน 200 วัน', '200-day streak'),
  ('login_streak', 250, 'amethyst', 'star', 'ติดกัน 250 วัน', '250-day streak'),
  ('login_streak', 300, 'master', 'star', 'มาสเตอร์ความต่อเนื่อง 300 วัน', '300-day streak master'),
  ('checkins', 450, 'ruby', 'shield', 'เช็คอิน 450', 'Check-in 450'),
  ('checkins', 550, 'emerald', 'shield', 'เช็คอิน 550', 'Check-in 550'),
  ('checkins', 650, 'sapphire', 'shield', 'เช็คอิน 650', 'Check-in 650'),
  ('checkins', 750, 'amethyst', 'shield', 'เช็คอิน 750', 'Check-in 750'),
  ('checkins', 900, 'master', 'shield', 'มาสเตอร์เช็คอิน 900', 'Check-in master 900'),
  ('news_read', 300, 'ruby', 'book', 'ติดตามข่าว 300', 'Reader 300'),
  ('news_read', 400, 'emerald', 'book', 'ติดตามข่าว 400', 'Reader 400'),
  ('news_read', 500, 'sapphire', 'book', 'ติดตามข่าว 500', 'Reader 500'),
  ('news_read', 700, 'amethyst', 'book', 'ติดตามข่าว 700', 'Reader 700'),
  ('news_read', 1000, 'master', 'book', 'มาสเตอร์ข่าวสาร 1,000', 'News master 1,000'),
  ('work_years', 12, 'ruby', 'gem', 'ครบ 12 ปี', '12 years'),
  ('work_years', 18, 'emerald', 'gem', 'ครบ 18 ปี', '18 years'),
  ('work_years', 25, 'sapphire', 'crown', 'ครบ 25 ปี', '25 years'),
  ('work_years', 35, 'amethyst', 'crown', 'ครบ 35 ปี', '35 years'),
  ('work_years', 40, 'master', 'crown', 'ครบ 40 ปี', '40 years'),
  ('certificates', 1, 'bronze', 'book', 'ใบเซอร์ใบแรก', 'First certificate'),
  ('certificates', 2, 'silver', 'book', 'ใบเซอร์ 2', 'Certificates 2'),
  ('certificates', 3, 'gold', 'book', 'ใบเซอร์ 3', 'Certificates 3'),
  ('certificates', 4, 'platinum', 'book', 'ใบเซอร์ 4', 'Certificates 4'),
  ('certificates', 5, 'diamond', 'book', 'ใบเซอร์ 5', 'Certificates 5'),
  ('certificates', 6, 'ruby', 'book', 'ใบเซอร์ 6', 'Certificates 6'),
  ('certificates', 8, 'emerald', 'book', 'ใบเซอร์ 8', 'Certificates 8'),
  ('certificates', 12, 'sapphire', 'book', 'ใบเซอร์ 12', 'Certificates 12'),
  ('certificates', 15, 'amethyst', 'book', 'ใบเซอร์ 15', 'Certificates 15'),
  ('certificates', 20, 'master', 'book', 'มาสเตอร์ใบเซอร์ 20', 'Certificate master 20'),
  ('comments', 5, 'bronze', 'heart', 'ช่างคุย 5', 'Chatty 5'),
  ('comments', 10, 'silver', 'heart', 'ช่างคุย 10', 'Chatty 10'),
  ('comments', 25, 'gold', 'heart', 'ช่างคุย 25', 'Chatty 25'),
  ('comments', 50, 'platinum', 'heart', 'ช่างคุย 50', 'Chatty 50'),
  ('comments', 100, 'diamond', 'heart', 'ช่างคุย 100', 'Chatty 100'),
  ('comments', 150, 'ruby', 'heart', 'ช่างคุย 150', 'Chatty 150'),
  ('comments', 200, 'emerald', 'heart', 'ช่างคุย 200', 'Chatty 200'),
  ('comments', 300, 'sapphire', 'heart', 'ช่างคุย 300', 'Chatty 300'),
  ('comments', 400, 'amethyst', 'heart', 'ช่างคุย 400', 'Chatty 400'),
  ('comments', 500, 'master', 'heart', 'มาสเตอร์นักคอมเมนต์ 500', 'Comment master 500'),
  ('medals_count', 3, 'bronze', 'medal', 'นักสะสม 3', 'Collector 3'),
  ('medals_count', 5, 'silver', 'medal', 'นักสะสม 5', 'Collector 5'),
  ('medals_count', 8, 'gold', 'medal', 'นักสะสม 8', 'Collector 8'),
  ('medals_count', 12, 'platinum', 'medal', 'นักสะสม 12', 'Collector 12'),
  ('medals_count', 16, 'diamond', 'medal', 'นักสะสม 16', 'Collector 16'),
  ('medals_count', 20, 'ruby', 'medal', 'นักสะสม 20', 'Collector 20'),
  ('medals_count', 25, 'emerald', 'medal', 'นักสะสม 25', 'Collector 25'),
  ('medals_count', 30, 'sapphire', 'medal', 'นักสะสม 30', 'Collector 30'),
  ('medals_count', 35, 'amethyst', 'medal', 'นักสะสม 35', 'Collector 35'),
  ('medals_count', 45, 'master', 'medal', 'มาสเตอร์นักสะสม 45', 'Collector master 45')
) as s(kind, th, tier, emblem, name_th, name_en)
where exists (select 1 from sbc.medal_kinds k where k.kind = s.kind)
on conflict (seed_key) do nothing;

-- เรียงเหรียญในโปรไฟล์: ระดับสูงก่อน (เขียนทับ 013)
create or replace function sbc.medals_of(p_emp text, p_limit int default 100)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select sbc.medal_json(m) || jsonb_build_object('awarded_at', a.awarded_at, 'source', a.source, 'expires_at', a.expires_at) as x
      from sbc.medal_awards a join sbc.medals m on m.id = a.medal_id
     where a.emp_id = p_emp and (a.expires_at is null or a.expires_at > now())
     order by sbc.medal_tier_rank(m.tier) desc, a.awarded_at desc
     limit p_limit) t
$$;

-- แอดมินบันทึกเหรียญ: รับระดับใหม่ (เขียนทับ 013)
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
    tier = case when sbc.medal_tier_rank(p_data->>'tier') > 0 then p_data->>'tier' else 'bronze' end,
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


-- โมเมนต์ฉลอง: เหรียญระดับโกลด์ขึ้นไป (เขียนทับ 026)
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
     where a.source <> 'backfill' and sbc.medal_tier_rank(m.tier) >= 3 and e.status = 'active'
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


-- ย้อนหลังครั้งเดียว (ไม่ให้แต้ม ไม่แจ้งเตือน)
do $$
declare r record; m record; v_n int := 0;
begin
  if exists (select 1 from sbc.settings where key = 'medals.tier10_backfilled') then return; end if;
  for m in select id from sbc.medals where seed_key like 'seed:%' and sbc.medal_tier_rank(tier) between 6 and 10
                                     or seed_key like 'seed:certificates:%' or seed_key like 'seed:medals_count:%' or seed_key like 'seed:comments:%' loop
    for r in select emp_id from sbc.employees where status = 'active' loop
      v_n := v_n + jsonb_array_length(sbc.medal_check(r.emp_id, 'backfill', m.id));
    end loop;
  end loop;
  insert into sbc.settings(key, value, description, is_public)
  values ('medals.tier10_backfilled', to_jsonb(now()), 'วันที่มอบเหรียญ 10 ระดับย้อนหลัง (ไม่ให้แต้ม)', false);
  perform sbc.log_event(null, 'MEDAL_BACKFILL', null, null, null, jsonb_build_object('tier', 'tier10', 'medals', v_n), null, 'system');
end $$;

insert into sbc.migrations(name) values ('029_medal_tiers10') on conflict do nothing;
