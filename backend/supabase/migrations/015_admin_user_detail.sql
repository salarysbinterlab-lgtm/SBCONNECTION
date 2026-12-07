-- =============================================================================
-- 015_admin_user_detail.sql — หน้า "user รายคน" ในแอดมิน + สิทธิ์ sensitive (dev)
-- -----------------------------------------------------------------------------
--   api.adm_user_detail(token, emp_id)  การ์ดสรุป + ข้อมูลกราฟ 4 แบบ + กิจกรรมล่าสุด
--   api.adm_user_avatar_clear(...)       ลบรูปโปรไฟล์ที่ไม่เหมาะสม (เฉพาะ users.sensitive = dev/admin_it)
--   api.adm_user_lock(...)               เขียนทับ 005 → ย้ายไปใช้สิทธิ์ users.sensitive (สั่งแบน = dev เท่านั้น)
-- สิทธิ์ใหม่ users.sensitive: การกระทำที่กระทบตัวบุคคลโดยตรง (แบน, ลบรูป) — ให้ dev + admin_it
-- แก้ api.adm_user_lock ที่ไฟล์นี้เท่านั้น (ห้ามแก้ที่ 005 ซ้ำ)
-- =============================================================================

insert into sbc.role_perms(role, perm)
select r, 'users.sensitive' from (values ('dev'), ('admin_it')) v(r)
on conflict do nothing;

-- ── สรุปรายคน + ข้อมูลกราฟ ────────────────────────────────────────────────────
create or replace function api.adm_user_detail(p_token text, p_emp_id text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; e sbc.employees%rowtype; v_sens boolean;
begin
  v_emp := sbc.admin_emp(p_token, 'users.view');
  select * into e from sbc.employees where emp_id = p_emp_id;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  v_sens := sbc.has_perm(v_emp, 'users.sensitive');

  return sbc.ok(jsonb_build_object(
    'profile', sbc.employee_card(e) || jsonb_build_object(
      'status', e.status, 'email', e.email, 'phone', e.phone, 'role', e.role,
      'start_date', e.start_date, 'cover', sbc.cover_of(e),
      'presence', sbc.presence_of(e.emp_id),
      'last_seen', (select seen_at from sbc.presence where emp_id = e.emp_id),
      'last_login', (select max(at) from sbc.login_attempts where emp_id = e.emp_id and ok),
      'locked', (select locked_at is not null from sbc.credentials where emp_id = e.emp_id),
      'has_password', (select pw_hash is not null from sbc.credentials where emp_id = e.emp_id)),

    -- การ์ดตัวเลข
    'stats', jsonb_build_object(
      'balance',     coalesce((select balance from sbc.point_balances where emp_id = e.emp_id), 0),
      'earned_total',coalesce((select earned_total from sbc.point_balances where emp_id = e.emp_id), 0),
      'streak',      sbc.streak(e.emp_id),
      'visits_30',   (select count(*) from sbc.visits where emp_id = e.emp_id and day > sbc.today_th() - 30),
      'missions_ok', (select count(*) from sbc.mission_submissions where emp_id = e.emp_id and status = 'approved'),
      'redeems',     (select count(*) from sbc.redemptions where emp_id = e.emp_id and status <> 'rejected'),
      'kudos_in',    (select count(*) from sbc.kudos where to_emp = e.emp_id and deleted_at is null),
      'medals',      (select count(*) from sbc.medal_awards where emp_id = e.emp_id)),

    -- กราฟ 1: แต้มสะสมรายสัปดาห์ (12 สัปดาห์)
    'points_weeks', coalesce((select jsonb_agg(jsonb_build_object(
        't', to_char(wk, 'DD/MM'), 'earned', earned, 'spent', spent) order by wk) from (
      select w.wk,
             coalesce(sum(l.delta) filter (where l.delta > 0), 0) as earned,
             coalesce(-sum(l.delta) filter (where l.delta < 0), 0) as spent
        from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') w(wk)
        left join sbc.points_ledger l on l.emp_id = e.emp_id and date_trunc('week', l.created_at) = w.wk
       group by w.wk) t), '[]'::jsonb),

    -- กราฟ 2: กิจกรรมแยกประเภท (90 วัน)
    'activity', coalesce((select jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc) from (
      select case
               when event_code = 'LOGIN' then 'เข้าใช้งาน'
               when event_code = 'CHECKIN' then 'เช็คอิน'
               when event_code = 'NEWS_READ' then 'อ่านข่าว'
               when event_code like 'MISSION%' then 'ภารกิจ'
               when event_code like 'REDEEM%' then 'แลกรางวัล'
               when event_code like 'KUDOS%' then 'คำชื่นชม'
               when event_code in ('REACT','COMMENT_ADD','NOTE_SET') then 'โต้ตอบ'
               when event_code like 'MEDAL%' then 'เหรียญ'
               else 'อื่นๆ' end as k,
             count(*)::int as n
        from sbc.event_log
       where emp_id = e.emp_id and at > now() - interval '90 days'
         and event_code not in ('LOGIN_FAIL')
       group by 1) t), '[]'::jsonb),

    -- กราฟ 3: ภารกิจ ส่ง/ผ่าน/รอ/ไม่ผ่าน
    'missions', jsonb_build_object(
      'approved', (select count(*) from sbc.mission_submissions where emp_id = e.emp_id and status = 'approved'),
      'pending',  (select count(*) from sbc.mission_submissions where emp_id = e.emp_id and status = 'pending'),
      'rejected', (select count(*) from sbc.mission_submissions where emp_id = e.emp_id and status = 'rejected')),

    -- กราฟ 4: เข้าใช้แอป 30 วันล่าสุด (ทำจริงมั้ย)
    'days_30', coalesce((select jsonb_agg(jsonb_build_object('d', to_char(d.day, 'DD/MM'), 'v',
        case when exists (select 1 from sbc.visits v where v.emp_id = e.emp_id and v.day = d.day) then 1 else 0 end) order by d.day)
      from generate_series(sbc.today_th() - 29, sbc.today_th(), interval '1 day') d(day)), '[]'::jsonb),

    -- กิจกรรมล่าสุด 15 รายการ
    'recent', coalesce((select jsonb_agg(jsonb_build_object(
        'at', l.at, 'code', l.event_code, 'label_th', t.label_th, 'label_en', t.label_en,
        'points', l.points_delta, 'ref', nullif(concat_ws(':', l.ref_type, l.ref_id), '')) order by l.id desc)
      from (select * from sbc.event_log where emp_id = e.emp_id order by id desc limit 15) l
      join sbc.event_types t on t.code = l.event_code), '[]'::jsonb),

    'can_sensitive', v_sens));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── ลบรูปโปรไฟล์ที่ไม่เหมาะสม (dev/admin_it) ──────────────────────────────────
create or replace function api.adm_user_avatar_clear(p_token text, p_emp_id text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_old text;
begin
  v_emp := sbc.admin_emp(p_token, 'users.sensitive');
  select avatar_file into v_old from sbc.employees where emp_id = p_emp_id;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  update sbc.employees set avatar_file = null, updated_at = now() where emp_id = p_emp_id;
  perform sbc.log_event(p_emp_id, 'PROFILE_AVATAR', 'file', null, null,
    jsonb_build_object('cleared_by_admin', true, 'old', v_old), v_emp, 'admin');
  return sbc.ok(jsonb_build_object('cleared', true, 'old_file_id', v_old));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── แบน/ล็อก = sensitive (เขียนทับ 005: เดิมใช้ users.manage) ───────────────────
create or replace function api.adm_user_lock(p_token text, p_emp_id text, p_locked boolean)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'users.sensitive');
  if p_emp_id = v_emp then return sbc.err('E_INVALID'); end if;
  if not exists (select 1 from sbc.employees where emp_id = p_emp_id) then return sbc.err('E_NOT_FOUND'); end if;
  insert into sbc.credentials(emp_id) values (p_emp_id) on conflict do nothing;
  update sbc.credentials set locked_at = case when p_locked then now() end,
                             locked_by = case when p_locked then v_emp end, updated_at = now()
   where emp_id = p_emp_id;
  if p_locked then update sbc.sessions set revoked_at = now() where emp_id = p_emp_id and revoked_at is null; end if;
  perform sbc.log_event(p_emp_id, 'USER_LOCK', null, null, null, jsonb_build_object('locked', p_locked), v_emp, 'admin');
  return sbc.ok(jsonb_build_object('locked', p_locked));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

insert into sbc.migrations(name) values ('015_admin_user_detail') on conflict do nothing;
