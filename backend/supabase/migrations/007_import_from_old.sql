-- =============================================================================
-- 007_import_from_old.sql — ย้ายข้อมูลจากตารางแอปเก่า (public) → sbc
-- -----------------------------------------------------------------------------
-- sbc.import_from_old('all')      ครั้งแรก: โครงองค์กร + พนักงาน + บัญชี + แต้ม + เช็คอิน + เนื้อหา + ปฏิทิน + ไฟล์
-- sbc.import_from_old('activity') รอบสลับระบบ (cutover): เฉพาะของที่แอปเก่ายังเขียนอยู่
--                                 (รหัสผ่านที่เปลี่ยนใหม่ / แต้ม / เช็คอิน / การแลก / ภารกิจ / การอ่านข่าว)
-- รันซ้ำได้ ไม่ซ้ำข้อมูล (ใช้ legacy_id / primary key)
-- หลังครั้งแรก Sheet เป็นเจ้าของข้อมูลพนักงาน → 'activity' ไม่แตะชื่อ/แผนก/ตำแหน่ง
-- ไม่นำเข้า: log เก่า 4 ตาราง, แจ้งเตือนเช็คอิน, AI chat/แชท, referrals, ใบเสนอราคา, first_login_handout
--           (ยังอยู่ใน public ครบ → ย้ายเข้า archive ตอน cutover)
-- =============================================================================

create or replace function sbc.drive_id_of(p_url text)
returns text language sql immutable as $$
  select case
    when p_url is null or btrim(p_url) = '' then null
    when p_url ~ '^[A-Za-z0-9_-]{25,80}$' then p_url
    when p_url ~ '[?&]id=[A-Za-z0-9_-]{20,}' then substring(p_url from '[?&]id=([A-Za-z0-9_-]{20,})')
    when p_url ~ '/d/[A-Za-z0-9_-]{20,}' then substring(p_url from '/d/([A-Za-z0-9_-]{20,})')
    when p_url ~ '/file/d/[A-Za-z0-9_-]{20,}' then substring(p_url from '/file/d/([A-Za-z0-9_-]{20,})')
    when p_url ~* 'flaticon\.com' then null                       -- รูปตั้งต้นเก่า ไม่ต้องเก็บ
    else p_url
  end
$$;

create or replace function sbc.import_from_old(p_part text default 'all')
returns jsonb language plpgsql volatile set search_path = pg_catalog, sbc, public as $$
declare v jsonb := '{}'::jsonb; n int;
begin
  if p_part not in ('all','activity') then raise exception 'p_part ต้องเป็น all หรือ activity'; end if;
  if to_regclass('public.app_users') is null then return jsonb_build_object('skipped', 'ไม่มีตารางแอปเก่า'); end if;

  if p_part = 'all' then
    -- แผนก: จากตาราง + ค่าที่ใช้จริงใน app_users (เก่าเก็บเป็นข้อความ)
    insert into sbc.departments(code, name_th, name_en, active)
    select 'D' || lpad(d.dept_id::text, 3, '0'), btrim(d.dept_th), nullif(btrim(d.dept_en), ''), d.is_active
      from public.departments d where coalesce(btrim(d.dept_th), '') <> ''
    on conflict (code) do nothing;
    insert into sbc.departments(code, name_th, name_en)
    select 'DX' || lpad((row_number() over (order by t.dept_th))::text, 3, '0'), t.dept_th, t.dept_en
      from (select distinct on (btrim(u.dept_th)) btrim(u.dept_th) dept_th, nullif(btrim(u.dept_en),'') dept_en
              from public.app_users u where coalesce(btrim(u.dept_th),'') <> ''
               and not exists (select 1 from sbc.departments x where x.name_th = btrim(u.dept_th))) t
    on conflict (code) do nothing;
    get diagnostics n = row_count; v := v || jsonb_build_object('departments_extra', n);

    insert into sbc.positions(code, name_th, name_en, active)
    select 'P' || lpad(p.position_id::text, 3, '0'), btrim(p.position_th), nullif(btrim(p.position_en), ''), p.is_active
      from public.positions p where coalesce(btrim(p.position_th), '') <> ''
    on conflict (code) do nothing;
    insert into sbc.positions(code, name_th, name_en)
    select 'PX' || lpad((row_number() over (order by t.pos_th))::text, 3, '0'), t.pos_th, t.pos_en
      from (select distinct on (btrim(u.pos_th)) btrim(u.pos_th) pos_th, nullif(btrim(u.pos_en),'') pos_en
              from public.app_users u where coalesce(btrim(u.pos_th),'') <> ''
               and not exists (select 1 from sbc.positions x where x.name_th = btrim(u.pos_th))) t
    on conflict (code) do nothing;

    insert into sbc.employees(emp_id, first_th, last_th, nick_th, first_en, last_en, nick_en, dept_id, position_id,
                              email, phone, start_date, role, status, avatar_file, extra, created_at)
    select u.emp_id, nullif(btrim(u.name_th),''), nullif(btrim(u.surname_th),''), nullif(btrim(u.nickname_th),''),
           nullif(btrim(u.name_en),''), nullif(btrim(u.surname_en),''), nullif(btrim(u.nickname_en),''),
           (select min(d.id) from sbc.departments d where d.name_th = btrim(u.dept_th)),
           (select min(p.id) from sbc.positions p where p.name_th = btrim(u.pos_th)),
           lower(nullif(btrim(u.email::text),'')), nullif(btrim(u.phone),''), u.start_work_date,
           u.role::text, case when u.status::text = 'inactive' then 'inactive' else 'active' end,
           sbc.drive_id_of(u.avatar_url),
           jsonb_strip_nulls(jsonb_build_object('name_my', nullif(u.name_my,''), 'surname_my', nullif(u.surname_my,''),
                             'nickname_my', nullif(u.nickname_my,''), 'dept_my', nullif(u.dept_my,''), 'pos_my', nullif(u.pos_my,''))),
           u.created_at
      from (
        -- รหัสที่ต่างกันแค่ตัวพิมพ์เล็ก/ใหญ่ (เช่น ADMIN กับ admin) = คนเดียวกันในระบบใหม่ (login ไม่สนตัวพิมพ์)
        -- เก็บบัญชีเดียว: ใช้งานอยู่ > สิทธิ์สูงกว่า > มีรหัสผ่าน > แต้มมากกว่า > แก้ไขล่าสุด
        select distinct on (lower(btrim(x.emp_id))) x.*
          from public.app_users x
          left join sbc.roles ro on ro.role = x.role::text
         where coalesce(btrim(x.emp_id), '') <> ''
         order by lower(btrim(x.emp_id)),
                  (x.status::text = 'active') desc,
                  coalesce(ro.rank, 0) desc,
                  exists (select 1 from public.user_credentials c where c.emp_id = x.emp_id and coalesce(c.password_hash, '') <> '') desc,
                  coalesce(x.points, 0) desc,
                  x.updated_at desc nulls last
      ) u
     where not exists (select 1 from sbc.employees e where lower(e.emp_id) = lower(btrim(u.emp_id)))
    on conflict (emp_id) do nothing;
    get diagnostics n = row_count; v := v || jsonb_build_object('employees', n);
    -- รายงานบัญชีที่ไม่ได้นำเข้า (ซ้ำตัวพิมพ์) — ข้อมูลเดิมยังอยู่ใน public/archive
    v := v || jsonb_build_object('skipped_case_duplicates', coalesce((
      select jsonb_agg(u.emp_id order by u.emp_id) from public.app_users u
       where not exists (select 1 from sbc.employees e where e.emp_id = u.emp_id)
         and exists (select 1 from sbc.employees e where lower(e.emp_id) = lower(btrim(u.emp_id)))), '[]'::jsonb));

    -- ไฟล์ Drive ที่ระบบเก่าบันทึกไว้
    insert into sbc.files(file_id, kind, owner_emp_id, ref_type, ref_id, name, mime, created_at)
    select a.drive_file_id, coalesce(a.module, 'legacy'), a.owner_emp_id, a.ref_table, a.ref_id, a.file_name, a.mime_type, a.created_at
      from public.drive_assets a where a.drive_file_id ~ '^[A-Za-z0-9_-]{20,80}$'
    on conflict do nothing;
    insert into sbc.files(file_id, kind, owner_emp_id)
    select e.avatar_file, 'profile', e.emp_id from sbc.employees e where e.avatar_file ~ '^[A-Za-z0-9_-]{25,80}$'
    on conflict do nothing;

    -- เนื้อหา
    insert into sbc.news(title, body, image_file, points, pinned, publish_at, status, legacy_id, created_by, created_at)
    select n.topic, n.detail, sbc.drive_id_of(n.image_url), n.points, n.pinned,
           coalesce(n.publish_date::timestamptz, n.created_at),
           case n.status::text when 'active' then 'active' when 'draft' then 'draft' else 'archived' end,
           n.news_id, n.created_by_emp_id, n.created_at
      from public.news_posts n
    on conflict (legacy_id) do nothing;
    insert into sbc.missions(title, detail, image_file, link_url, points, needs_evidence, needs_approval, max_per_user,
                             status, legacy_id, created_by, created_at)
    select m.title, m.description, sbc.drive_id_of(m.image_url), m.link_url, m.points, m.requires_evidence, m.requires_approval,
           greatest(coalesce(m.limit_per_user, 1), 1),
           case m.status::text when 'active' then 'active' when 'draft' then 'draft' else 'archived' end,
           m.mission_id, m.created_by_emp_id, m.created_at
      from public.missions m
    on conflict (legacy_id) do nothing;
    insert into sbc.rewards(name, detail, image_file, cost, stock, status, legacy_id, created_by, created_at)
    select r.name, r.detail, sbc.drive_id_of(r.image_url), greatest(r.points_required, 1), greatest(r.stock, 0),
           case r.status::text when 'active' then 'active' when 'draft' then 'draft' else 'archived' end,
           r.reward_id, r.created_by_emp_id, r.created_at
      from public.rewards r
    on conflict (legacy_id) do nothing;

    -- ปฏิทิน: วันหยุด + กิจกรรม → ตารางเดียว
    insert into sbc.calendar(day, kind, label_th, color)
    select h.holiday_date, 'holiday', coalesce(nullif(btrim(h.holiday_name),''), 'วันหยุด'), null
      from public.holidays h where h.is_holiday
    on conflict do nothing;
    insert into sbc.calendar(day, kind, label_th, color)
    select c.event_date, 'event', c.label, c.color from public.calendar_events c where c.is_active
    on conflict do nothing;

    -- แจ้งเตือนที่ไม่ใช่ของอัตโนมัติ (เช็คอิน/ได้แต้ม ไม่ย้าย)
    insert into sbc.notifications(emp_id, title, body, kind, created_at)
    select case when exists (select 1 from sbc.employees e where e.emp_id = n.emp_id) then n.emp_id end,
           n.title, n.message, n.type::text, n.created_at
      from public.notifications n
     where n.type::text not in ('checkin','point_earn','it_request','it_status','chat')
       and n.created_at > now() - interval '90 days';

    -- รหัสกลางเข้าครั้งแรกของระบบเดิม → เก็บเป็น hash (ถ้ายังไม่ได้ตั้ง)
    if to_regclass('public.app_settings') is not null and sbc.setting('auth.first_password_hash') is null then
      perform sbc.set_first_password(s.value, null) from public.app_settings s
       where s.key = 'first_login_password' and s.value ~ '^[A-Za-z0-9]{6,32}$';
    end if;

    -- บัญชีที่ถูกระงับในระบบเก่า → ล็อก
    insert into sbc.credentials(emp_id, locked_at, locked_by)
    select u.emp_id, now(), 'import' from public.app_users u where u.status::text = 'suspended'
    on conflict (emp_id) do update set locked_at = now(), locked_by = 'import';
  end if;

  -- ── ส่วน activity (รันซ้ำตอน cutover ได้) ────────────────────────────────────
  -- รหัสผ่าน: ถ้าระบบเก่าเปลี่ยนหลังจากที่ v3 มี → เอาของเก่า
  insert into sbc.credentials(emp_id, pw_hash, temp_hash, temp_expires_at, must_change, changed_at)
  select c.emp_id,
         case when c.must_change then null else c.password_hash end,
         case when c.must_change then c.password_hash end,
         case when c.must_change then u.first_login_expires_at end,
         c.must_change, c.changed_at
    from public.user_credentials c join public.app_users u on u.emp_id = c.emp_id
   where exists (select 1 from sbc.employees e where e.emp_id = c.emp_id)
  on conflict (emp_id) do update
     set pw_hash = excluded.pw_hash, temp_hash = excluded.temp_hash, temp_expires_at = excluded.temp_expires_at,
         must_change = excluded.must_change, changed_at = excluded.changed_at, updated_at = now()
   where sbc.credentials.changed_at is null and sbc.credentials.pw_hash is null and sbc.credentials.temp_hash is null
      or excluded.changed_at > coalesce(sbc.credentials.changed_at, '-infinity');
  get diagnostics n = row_count; v := v || jsonb_build_object('credentials', n);

  -- แต้ม: รายการเก่าทั้งหมดเข้าสมุดบัญชี (ไม่นับซ้ำ)
  insert into sbc.points_ledger(emp_id, delta, balance_after, event_code, ref_type, ref_id, note, legacy_id, created_at)
  select t.emp_id, t.amount, t.balance_after,
         case upper(coalesce(t.source_type,''))
           when 'CHECKIN' then 'CHECKIN' when 'NEWS' then 'NEWS_READ' when 'MISSION' then 'MISSION_APPROVE'
           when 'REWARD' then 'REDEEM' when 'REDEEM' then 'REDEEM'
           else case when t.tx_type::text = 'refund' then 'REDEEM_REFUND' when t.tx_type::text = 'adjust' then 'POINTS_ADJUST'
                     else 'POINTS_LEGACY' end end,
         lower(t.source_type), t.source_id, t.description, t.tx_id, t.created_at
    from public.point_transactions t
   where t.amount <> 0 and exists (select 1 from sbc.employees e where e.emp_id = t.emp_id)
   order by t.created_at, t.tx_id
  on conflict (legacy_id) do nothing;
  get diagnostics n = row_count; v := v || jsonb_build_object('ledger_legacy', n);

  -- ยอดคงเหลือ = ยอดที่พนักงานเห็นในระบบเก่า + กิจกรรมที่เกิดใน v3
  insert into sbc.point_balances(emp_id) select emp_id from sbc.employees on conflict do nothing;
  with target as (
    select u.emp_id, u.points as old_points, u.total_earned as old_earned,
           coalesce((select sum(l.delta) from sbc.points_ledger l where l.emp_id = u.emp_id
                      and l.legacy_id is null and l.event_code <> 'POINTS_OPENING'), 0) as v3_delta,
           coalesce((select sum(greatest(l.delta,0)) from sbc.points_ledger l where l.emp_id = u.emp_id
                      and l.legacy_id is null and l.event_code not in ('POINTS_OPENING','REDEEM_REFUND')), 0) as v3_earned,
           coalesce((select sum(l.delta) from sbc.points_ledger l where l.emp_id = u.emp_id), 0) as ledger_sum
      from public.app_users u join sbc.employees e on e.emp_id = u.emp_id
  ), fix as (
    insert into sbc.points_ledger(emp_id, delta, balance_after, event_code, note)
    select emp_id, old_points + v3_delta - ledger_sum, old_points + v3_delta, 'POINTS_OPENING', 'ปรับให้ตรงยอดระบบเดิม'
      from target where old_points + v3_delta - ledger_sum <> 0
    returning emp_id
  )
  update sbc.point_balances pb
     set balance = t.old_points + t.v3_delta, earned_total = t.old_earned + t.v3_earned, updated_at = now()
    from target t where t.emp_id = pb.emp_id;

  -- เช็คอิน
  insert into sbc.checkins(emp_id, day, points, at)
  select c.emp_id, c.checkin_date, c.points_earned, c.created_at
    from public.checkin_logs c where exists (select 1 from sbc.employees e where e.emp_id = c.emp_id)
  on conflict do nothing;
  get diagnostics n = row_count; v := v || jsonb_build_object('checkins', n);

  -- การอ่านข่าว / ส่งภารกิจ / การแลก (แต้มอยู่ใน ledger แล้ว ตรงนี้แค่สถานะ)
  insert into sbc.news_reads(emp_id, news_id, points, at)
  select r.emp_id, n.id, r.points, r.read_at
    from public.user_news_reads r join sbc.news n on n.legacy_id = r.news_id
   where exists (select 1 from sbc.employees e where e.emp_id = r.emp_id)
  on conflict do nothing;
  insert into sbc.mission_submissions(mission_id, emp_id, evidence_file, status, points, reviewed_by, reviewed_at, review_note, created_at)
  select m.id, um.emp_id, sbc.drive_id_of(um.evidence_url),
         case when lower(um.status) in ('approved','completed','done','success') then 'approved'
              when lower(um.status) in ('rejected','failed') then 'rejected' else 'pending' end,
         case when lower(um.status) in ('approved','completed','done','success') then m.points else 0 end,
         um.reviewed_by_emp_id, um.reviewed_at, um.review_note, um.created_at
    from public.user_missions um join sbc.missions m on m.legacy_id = um.mission_id
   where exists (select 1 from sbc.employees e where e.emp_id = um.emp_id)
     and not exists (select 1 from sbc.mission_submissions s where s.mission_id = m.id and s.emp_id = um.emp_id and s.created_at = um.created_at);
  insert into sbc.redemptions(reward_id, emp_id, cost, status, handled_by, handled_at, legacy_id, created_at)
  select r.id, d.emp_id, d.points_spent,
         case lower(d.status) when 'approved' then 'approved' when 'delivered' then 'delivered' when 'completed' then 'delivered'
              when 'rejected' then 'rejected' when 'cancelled' then 'cancelled' else 'pending' end,
         d.approved_by_emp_id, d.approved_at, d.redemption_id, d.redeemed_at
    from public.reward_redemptions d join sbc.rewards r on r.legacy_id = d.reward_id
   where exists (select 1 from sbc.employees e where e.emp_id = d.emp_id)
  on conflict (legacy_id) do nothing;

  perform sbc.log_event(null, 'IMPORT_OLD', 'part', p_part, null, v, null, 'system');
  return v;
end $$;

revoke all on function sbc.import_from_old(text) from public, anon, authenticated;
revoke all on function sbc.drive_id_of(text)     from public, anon, authenticated;

-- ครั้งแรกเท่านั้น (ถ้ายังไม่มีพนักงานใน sbc)
do $$
begin
  if not exists (select 1 from sbc.employees) and to_regclass('public.app_users') is not null then
    raise notice 'import: %', sbc.import_from_old('all');
  end if;
end $$;

insert into sbc.migrations(name) values ('007_import_from_old') on conflict do nothing;
