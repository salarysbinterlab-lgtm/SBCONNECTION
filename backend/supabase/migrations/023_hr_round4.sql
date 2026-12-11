-- =============================================================================
-- 023_hr_round4.sql — รอบ 4 ของแผนพัฒนา: HR
-- -----------------------------------------------------------------------------
--   role ใหม่ hr (ฝ่ายบุคคล) + สิทธิ์ hr.manage · HR เห็นกล่องข้อเสนอแนะด้วย (ผู้ใช้สั่ง)
--   สมุดรายชื่อ: แต่ละคนเลือกเปิดเบอร์/อีเมลเองได้ (prefs.show_contact · ค่าเริ่ม = ปิด)
--   สิทธิ์วันลา + สวัสดิการ: แอดมิน/HR ตั้งเอง ทุกคนดูอย่างเดียว (มีเงื่อนไขอายุงาน → บอกว่ามีสิทธิ์แล้วหรือยัง)
--   ขอหนังสือรับรอง: ลิงก์ (Drive/Form) ที่แอดมินวาง · ว่าง = "เร็วๆ นี้"
--   อบรม + ใบเซอร์: แอดมินวางลิงก์คอร์ส → พนักงานแนบใบเซอร์ (เก็บ Drive) → อนุมัติ = แต้ม + เหรียญใบเซอร์ของคอร์สนั้น
--     ตาราง sbc.certificates ใช้ชื่อเดิมที่เหรียญหมวด "ใบเซอร์" (013) รอไว้ → เหรียญตำนาน "ใบเซอร์ 10 ใบ" นับได้ทันที
--   Onboarding: เช็กลิสต์พนักงานใหม่ (แอดมินกำหนดขั้นตอน) + ความคืบหน้ารายคน
--   เขียนทับในไฟล์นี้: api.directory (022) · api.me_prefs_set (021)
-- =============================================================================

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('HR_POLICY_SAVE',  'admin',  'บันทึกสิทธิ์วันลา/สวัสดิการ', 'Save leave/welfare policy', true),
  ('HR_SETTINGS',     'admin',  'ตั้งค่า HR', 'HR settings', true),
  ('TRAINING_SAVE',   'admin',  'บันทึกคอร์สอบรม', 'Save training', true),
  ('CERT_SUBMIT',     'app',    'ส่งใบเซอร์', 'Submitted certificate', true),
  ('CERT_APPROVE',    'points', 'ใบเซอร์ได้รับอนุมัติ', 'Certificate approved', true),
  ('CERT_REJECT',     'admin',  'ใบเซอร์ไม่ผ่าน', 'Certificate rejected', true),
  ('ONBOARD_STEP',    'points', 'ทำขั้นตอนพนักงานใหม่', 'Onboarding step done', true),
  ('ONBOARD_SAVE',    'admin',  'บันทึกขั้นตอนพนักงานใหม่', 'Save onboarding step', true)
on conflict (code) do nothing;

-- ═══ 0) role HR + สิทธิ์ ═══════════════════════════════════════════════════════
insert into sbc.roles(role, rank, label_th, label_en) values ('hr', 65, 'ฝ่ายบุคคล (HR)', 'Human resources')
on conflict (role) do nothing;
insert into sbc.role_perms(role, perm)
select 'hr', p from unnest(array['admin.view', 'users.view', 'news.manage', 'suggestions.manage', 'hr.manage', 'logs.view']) p
on conflict do nothing;
insert into sbc.role_perms(role, perm)
select r, 'hr.manage' from unnest(array['admin', 'dev']) r where exists (select 1 from sbc.roles where role = r)
on conflict do nothing;

-- ═══ 1) ตั้งค่าส่วนตัว (เขียนทับ 021): + show_contact ═══════════════════════════
create or replace function api.me_prefs_set(p_token text, p_prefs jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_clean jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if jsonb_typeof(p_prefs) <> 'object' or length(p_prefs::text) > 2000 then return sbc.err('E_INVALID'); end if;
  if p_prefs ? 'notify_mute' and jsonb_typeof(p_prefs->'notify_mute') <> 'array' then return sbc.err('E_INVALID'); end if;
  if p_prefs ? 'show_contact' and jsonb_typeof(p_prefs->'show_contact') <> 'boolean' then return sbc.err('E_INVALID'); end if;
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v_clean
    from jsonb_each(p_prefs) where key in ('theme', 'accent', 'lang', 'density', 'font', 'sound', 'show_birthday', 'motion', 'notify_mute', 'show_contact');
  update sbc.employees set extra = jsonb_set(extra, '{prefs}', coalesce(extra->'prefs', '{}'::jsonb) || v_clean), updated_at = now()
   where emp_id = v_emp;
  perform sbc.log_event(v_emp, 'PREFS_CHANGE', null, null, null, v_clean);
  return sbc.ok(jsonb_build_object('prefs', (select extra->'prefs' from sbc.employees where emp_id = v_emp)));
end $$;

-- สมุดรายชื่อ (เขียนทับ 022): เบอร์/อีเมล เฉพาะคนที่เปิดเอง
create or replace function api.directory(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
begin
  if sbc.session_emp(p_token) is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('depts', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name_th', d.name_th, 'name_en', d.name_en,
      'members', (select jsonb_agg(jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th, 'nick_en', e.nick_en,
                     'pos_th', p.name_th, 'pos_en', p.name_en, 'avatar', sbc.file_url(e.avatar_file, 96), 'presence', sbc.presence_of(e.emp_id),
                     'level', sbc.frame_position(e))
                     || case when (e.extra->'prefs'->>'show_contact')::boolean is true
                             then jsonb_strip_nulls(jsonb_build_object('phone', nullif(btrim(e.phone), ''), 'email', nullif(btrim(e.email), ''))) else '{}'::jsonb end
                   order by sbc.frame_position(e) desc, p.name_th nulls last, e.first_th)
                  from sbc.employees e left join sbc.positions p on p.id = e.position_id
                 where e.status = 'active' and e.dept_id is not distinct from d.id)) order by d.sort, d.name_th)
    from (select id, name_th, name_en, sort from sbc.departments where active
          union all select null, 'ไม่ระบุแผนก', 'No department', 32767 where exists (select 1 from sbc.employees where status = 'active' and dept_id is null)) d
    where exists (select 1 from sbc.employees e where e.status = 'active' and e.dept_id is not distinct from d.id)), '[]'::jsonb)));
end $$;

-- ═══ 2) สิทธิ์วันลา / สวัสดิการ + ขอหนังสือรับรอง ═════════════════════════════════
create table if not exists sbc.hr_policies (
  id              bigint generated by default as identity primary key,
  kind            text not null check (kind in ('leave', 'welfare')),
  title           text not null, title_en text,
  amount          text,                                   -- เช่น "6 วัน/ปี", "ตามจริงไม่เกิน 30 วัน", "500 บาท/ปี"
  detail          text, detail_en text,                   -- เงื่อนไข/วิธีใช้สิทธิ์
  min_tenure_days int not null default 0 check (min_tenure_days between 0 and 20000),   -- ต้องทำงานครบกี่วัน
  sort            int not null default 0,
  status          text not null default 'active' check (status in ('active', 'draft', 'archived')),
  created_by      text, updated_at timestamptz not null default now()
);

do $$ begin
  if sbc.setting('hr.cert_request_url') is null then perform sbc.put_setting('hr.cert_request_url', '""'::jsonb, 'ลิงก์ขอหนังสือรับรอง (Drive/Google Form) · ว่าง = เร็วๆ นี้'); end if;
  if sbc.setting('hr.policy_note') is null then perform sbc.put_setting('hr.policy_note', '""'::jsonb, 'หมายเหตุท้ายหน้าสิทธิ์วันลา/สวัสดิการ'); end if;
  if sbc.setting('onboarding.days') is null then perform sbc.put_setting('onboarding.days', '90'::jsonb, 'พนักงานใหม่เห็นเช็กลิสต์ onboarding กี่วันนับจากวันเริ่มงาน'); end if;
end $$;

create or replace function api.hr_info(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_start date; v_days int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select start_date into v_start from sbc.employees where emp_id = v_emp;
  v_days := case when v_start is not null then sbc.today_th() - v_start end;
  return sbc.ok(jsonb_build_object(
    'start_date', v_start, 'tenure_days', v_days,
    'cert_request_url', coalesce(sbc.setting('hr.cert_request_url') #>> '{}', ''),
    'note', coalesce(sbc.setting('hr.policy_note') #>> '{}', ''),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'kind', h.kind, 'title', h.title, 'title_en', h.title_en, 'amount', h.amount,
               'detail', h.detail, 'detail_en', h.detail_en, 'min_tenure_days', h.min_tenure_days,
               'eligible', case when h.min_tenure_days = 0 then true when v_days is null then null else v_days >= h.min_tenure_days end,
               'days_left', case when v_days is not null and v_days < h.min_tenure_days then h.min_tenure_days - v_days end) order by h.kind, h.sort, h.id)
      from sbc.hr_policies h where h.status = 'active'), '[]'::jsonb)));
end $$;

create or replace function api.adm_hr(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'hr.manage');
  return sbc.ok(jsonb_build_object(
    'cert_request_url', coalesce(sbc.setting('hr.cert_request_url') #>> '{}', ''),
    'note', coalesce(sbc.setting('hr.policy_note') #>> '{}', ''),
    'onboarding_days', coalesce((sbc.setting('onboarding.days') #>> '{}')::int, 90),
    'items', coalesce((select jsonb_agg(to_jsonb(h) order by h.kind, h.sort, h.id) from sbc.hr_policies h where h.status <> 'archived'), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_hr_policy_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint := nullif(p_data->>'id', '')::bigint;
begin
  v_emp := sbc.admin_emp(p_token, 'hr.manage');
  if coalesce(btrim(p_data->>'title'), '') = '' then return sbc.err('E_INVALID', jsonb_build_object('field', 'title')); end if;
  if coalesce(p_data->>'kind', '') not in ('leave', 'welfare') then return sbc.err('E_INVALID', jsonb_build_object('field', 'kind')); end if;
  if v_id is null then
    insert into sbc.hr_policies(kind, title, title_en, amount, detail, detail_en, min_tenure_days, sort, status, created_by)
    values (p_data->>'kind', btrim(p_data->>'title'), nullif(btrim(coalesce(p_data->>'title_en', '')), ''), nullif(btrim(coalesce(p_data->>'amount', '')), ''),
            nullif(btrim(coalesce(p_data->>'detail', '')), ''), nullif(btrim(coalesce(p_data->>'detail_en', '')), ''),
            coalesce((p_data->>'min_tenure_days')::int, 0), coalesce((p_data->>'sort')::int, 0), coalesce(nullif(p_data->>'status', ''), 'active'), v_emp)
    returning id into v_id;
  else
    update sbc.hr_policies set kind = p_data->>'kind', title = btrim(p_data->>'title'), title_en = nullif(btrim(coalesce(p_data->>'title_en', '')), ''),
           amount = nullif(btrim(coalesce(p_data->>'amount', '')), ''), detail = nullif(btrim(coalesce(p_data->>'detail', '')), ''),
           detail_en = nullif(btrim(coalesce(p_data->>'detail_en', '')), ''), min_tenure_days = coalesce((p_data->>'min_tenure_days')::int, 0),
           sort = coalesce((p_data->>'sort')::int, 0), status = coalesce(nullif(p_data->>'status', ''), 'active'), updated_at = now()
     where id = v_id;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
  end if;
  perform sbc.log_event(null, 'HR_POLICY_SAVE', 'hr_policy', v_id::text, null, p_data, v_emp, 'admin');
  return sbc.ok(jsonb_build_object('id', v_id));
exception
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when invalid_text_representation or check_violation or numeric_value_out_of_range then return sbc.err('E_INVALID', jsonb_build_object('detail', sqlerrm));
end $$;

-- ตั้งค่า HR: ลิงก์ขอหนังสือรับรอง (https หรือว่าง) · หมายเหตุ · จำนวนวัน onboarding
create or replace function api.adm_hr_settings_set(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_url text := btrim(coalesce(p_data->>'cert_request_url', ''));
begin
  v_emp := sbc.admin_emp(p_token, 'hr.manage');
  if v_url <> '' and v_url !~ '^https://\S+$' then return sbc.err('E_INVALID', jsonb_build_object('field', 'cert_request_url')); end if;
  perform sbc.put_setting('hr.cert_request_url', to_jsonb(v_url), 'ลิงก์ขอหนังสือรับรอง (Drive/Google Form) · ว่าง = เร็วๆ นี้');
  if p_data ? 'note' then perform sbc.put_setting('hr.policy_note', to_jsonb(left(btrim(coalesce(p_data->>'note', '')), 1000)), 'หมายเหตุท้ายหน้าสิทธิ์วันลา/สวัสดิการ'); end if;
  if p_data ? 'onboarding_days' then
    perform sbc.put_setting('onboarding.days', to_jsonb(least(greatest(coalesce((p_data->>'onboarding_days')::int, 90), 7), 365)), 'พนักงานใหม่เห็นเช็กลิสต์ onboarding กี่วันนับจากวันเริ่มงาน');
  end if;
  perform sbc.log_event(null, 'HR_SETTINGS', 'setting', 'hr', null, p_data, v_emp, 'admin');
  return sbc.ok();
exception
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when invalid_text_representation then return sbc.err('E_INVALID');
end $$;

-- ═══ 3) อบรม + ใบเซอร์ ═════════════════════════════════════════════════════════
create table if not exists sbc.trainings (
  id         bigint generated by default as identity primary key,
  title      text not null, title_en text, detail text,
  provider   text,                                   -- เช่น กรมสวัสดิการและคุ้มครองแรงงาน
  url        text check (url is null or url ~ '^https://'),
  category   text not null default 'ทั่วไป',
  hours      numeric(5,1),
  points     int not null default 0 check (points between 0 and 10000),
  medal_id   bigint references sbc.medals(id) on delete set null,
  dept_id    smallint references sbc.departments(id) on delete set null,
  closes_at  timestamptz,
  status     text not null default 'active' check (status in ('active', 'draft', 'archived')),
  created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists sbc.certificates (
  id           bigint generated by default as identity primary key,
  training_id  bigint not null references sbc.trainings(id) on delete cascade,
  emp_id       text   not null references sbc.employees(emp_id) on delete cascade,
  file_id      text   not null,
  note         text,
  status       text   not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note  text, reviewed_by text, reviewed_at timestamptz,
  created_at   timestamptz not null default now()
);
create unique index if not exists certificates_one_live on sbc.certificates (training_id, emp_id) where status <> 'rejected';
create index if not exists certificates_status_idx on sbc.certificates (status, created_at);

create or replace function api.training_list(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object(
    'approved', (select count(*) from sbc.certificates where emp_id = v_emp and status = 'approved'),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'title_en', t.title_en, 'detail', t.detail, 'provider', t.provider,
             'url', t.url, 'category', t.category, 'hours', t.hours, 'points', t.points, 'closes_at', t.closes_at, 'team', t.dept_id is not null,
             'medal', case when m.id is not null then sbc.medal_json(m) end,
             'mine', (select jsonb_build_object('id', c.id, 'status', c.status, 'review_note', c.review_note, 'at', c.created_at, 'file', sbc.file_url(c.file_id, 400))
                        from sbc.certificates c where c.training_id = t.id and c.emp_id = v_emp order by c.id desc limit 1),
             'done_count', (select count(*) from sbc.certificates c where c.training_id = t.id and c.status = 'approved'))
           order by t.created_at desc)
      from sbc.trainings t left join sbc.medals m on m.id = t.medal_id
     where t.status = 'active' and (t.dept_id is null or t.dept_id = v_dept)), '[]'::jsonb)));
end $$;

create or replace function api.cert_submit(p_token text, p_training_id bigint, p_file_id text, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; t sbc.trainings%rowtype; v_id bigint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into t from sbc.trainings where id = p_training_id and status = 'active';
  if not found or (t.dept_id is not null and t.dept_id is distinct from (select dept_id from sbc.employees where emp_id = v_emp)) then return sbc.err('E_NOT_FOUND'); end if;
  if t.closes_at is not null and t.closes_at <= now() then return sbc.err('E_CLOSED'); end if;
  if not exists (select 1 from sbc.files f where f.file_id = p_file_id and f.owner_emp_id = v_emp) then return sbc.err('E_EVIDENCE'); end if;
  insert into sbc.certificates(training_id, emp_id, file_id, note) values (t.id, v_emp, p_file_id, left(nullif(btrim(p_note), ''), 500))
  on conflict do nothing returning id into v_id;
  if v_id is null then return sbc.err('E_DUPLICATE'); end if;
  perform sbc.log_event(v_emp, 'CERT_SUBMIT', 'training', t.id::text, null, jsonb_build_object('certificate', v_id));
  return sbc.ok(jsonb_build_object('id', v_id));
end $$;

create or replace function api.adm_trainings(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'hr.manage');
  return sbc.ok(jsonb_build_object(
    'pending', (select count(*) from sbc.certificates where status = 'pending'),
    'items', coalesce((select jsonb_agg(to_jsonb(t) || jsonb_build_object(
        'dept_th', (select name_th from sbc.departments where id = t.dept_id),
        'medal_name', (select name_th from sbc.medals where id = t.medal_id),
        'approved', (select count(*) from sbc.certificates c where c.training_id = t.id and c.status = 'approved'),
        'pending', (select count(*) from sbc.certificates c where c.training_id = t.id and c.status = 'pending')) order by t.status, t.created_at desc)
      from sbc.trainings t where t.status <> 'archived'), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- p_data.create_medal = true → สร้างเหรียญใบเซอร์ของคอร์สนี้ให้อัตโนมัติ (หมวด "แอดมินมอบ" ตรา book)
create or replace function api.adm_training_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint := nullif(p_data->>'id', '')::bigint; v_url text := nullif(btrim(coalesce(p_data->>'url', '')), ''); v_medal bigint;
begin
  v_emp := sbc.admin_emp(p_token, 'hr.manage');
  if coalesce(btrim(p_data->>'title'), '') = '' then return sbc.err('E_INVALID', jsonb_build_object('field', 'title')); end if;
  if v_url is not null and v_url !~ '^https://\S+$' then return sbc.err('E_INVALID', jsonb_build_object('field', 'url')); end if;
  if v_id is null then
    insert into sbc.trainings(title, title_en, detail, provider, url, category, hours, points, dept_id, closes_at, status, created_by)
    values (btrim(p_data->>'title'), nullif(btrim(coalesce(p_data->>'title_en', '')), ''), nullif(btrim(coalesce(p_data->>'detail', '')), ''),
            nullif(btrim(coalesce(p_data->>'provider', '')), ''), v_url, coalesce(nullif(btrim(coalesce(p_data->>'category', '')), ''), 'ทั่วไป'),
            nullif(p_data->>'hours', '')::numeric, coalesce((p_data->>'points')::int, 0), nullif(p_data->>'dept_id', '')::smallint,
            nullif(p_data->>'closes_at', '')::timestamptz, coalesce(nullif(p_data->>'status', ''), 'active'), v_emp) returning id, medal_id into v_id, v_medal;
  else
    update sbc.trainings set title = btrim(p_data->>'title'), title_en = nullif(btrim(coalesce(p_data->>'title_en', '')), ''),
           detail = nullif(btrim(coalesce(p_data->>'detail', '')), ''), provider = nullif(btrim(coalesce(p_data->>'provider', '')), ''), url = v_url,
           category = coalesce(nullif(btrim(coalesce(p_data->>'category', '')), ''), 'ทั่วไป'), hours = nullif(p_data->>'hours', '')::numeric,
           points = coalesce((p_data->>'points')::int, 0), dept_id = nullif(p_data->>'dept_id', '')::smallint,
           closes_at = nullif(p_data->>'closes_at', '')::timestamptz, status = coalesce(nullif(p_data->>'status', ''), 'active'), updated_at = now()
     where id = v_id returning medal_id into v_medal;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
  end if;
  if coalesce((p_data->>'create_medal')::boolean, false) and v_medal is null then
    insert into sbc.medals(name_th, name_en, desc_th, kind, threshold, tier, emblem, points, active, sort, created_by)
    values (left('ใบเซอร์: ' || btrim(p_data->>'title'), 120), left('Certificate: ' || coalesce(nullif(btrim(coalesce(p_data->>'title_en', '')), ''), btrim(p_data->>'title')), 120),
            'ได้เมื่อส่งใบเซอร์คอร์สนี้และ HR อนุมัติ', 'manual', 1, coalesce(nullif(p_data->>'medal_tier', ''), 'silver'), 'book', 0, true, 900, v_emp)
    returning id into v_medal;
    update sbc.trainings set medal_id = v_medal where id = v_id;
  end if;
  perform sbc.log_event(null, 'TRAINING_SAVE', 'training', v_id::text, null, jsonb_build_object('title', p_data->>'title', 'medal', v_medal), v_emp, 'admin');
  return sbc.ok(jsonb_build_object('id', v_id, 'medal_id', v_medal));
exception
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when invalid_text_representation or invalid_datetime_format or check_violation or numeric_value_out_of_range or foreign_key_violation then
    return sbc.err('E_INVALID', jsonb_build_object('detail', sqlerrm));
end $$;

create or replace function api.adm_certs(p_token text, p_status text default 'pending')
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'hr.manage');
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'status', c.status, 'note', c.note, 'review_note', c.review_note,
           'created_at', c.created_at, 'reviewed_at', c.reviewed_at, 'file', sbc.file_url(c.file_id, 1200), 'file_id', c.file_id,
           'mime', (select mime from sbc.files where file_id = c.file_id),
           'emp_id', e.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96),
           'dept', (select name_th from sbc.departments where id = e.dept_id), 'training', t.title, 'points', t.points,
           'medal', (select name_th from sbc.medals where id = t.medal_id)) order by c.created_at)
    from (select * from sbc.certificates where p_status is null or status = p_status order by created_at limit 300) c
    join sbc.employees e on e.emp_id = c.emp_id join sbc.trainings t on t.id = c.training_id), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- อนุมัติ = แต้มของคอร์ส + เหรียญใบเซอร์ของคอร์ส + เช็กเหรียญหมวด "ใบเซอร์" (เช่น ตำนาน 10 ใบ) · ไม่ผ่าน = ส่งใหม่ได้
create or replace function api.adm_cert_review(p_token text, p_id bigint, p_approve boolean, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; c sbc.certificates%rowtype; t sbc.trainings%rowtype; m sbc.medals%rowtype;
begin
  v_adm := sbc.admin_emp(p_token, 'hr.manage');
  select * into c from sbc.certificates where id = p_id for update;
  if not found or c.status <> 'pending' then return sbc.err('E_NOT_FOUND'); end if;
  select * into t from sbc.trainings where id = c.training_id;
  update sbc.certificates set status = case when p_approve then 'approved' else 'rejected' end,
         review_note = left(nullif(btrim(p_note), ''), 500), reviewed_by = v_adm, reviewed_at = now() where id = p_id;
  if p_approve then
    if t.points > 0 then perform sbc.add_points(c.emp_id, t.points, 'CERT_APPROVE', 'certificate', p_id::text, t.title, v_adm, 'admin');
    else perform sbc.log_event(c.emp_id, 'CERT_APPROVE', 'certificate', p_id::text, null, null, v_adm, 'admin'); end if;
    if t.medal_id is not null then
      select * into m from sbc.medals where id = t.medal_id;
      insert into sbc.medal_awards(emp_id, medal_id, points, source, awarded_by, note) values (c.emp_id, m.id, m.points, 'admin', v_adm, t.title)
      on conflict do nothing;
      if found and m.points > 0 then perform sbc.add_points(c.emp_id, m.points, 'MEDAL_AWARD', 'medal', m.id::text, m.name_th, v_adm, 'admin'); end if;
    end if;
    perform sbc.medal_check(c.emp_id, 'auto');
    insert into sbc.notifications(emp_id, title, title_en, body, kind, ref_type, ref_id)
    values (c.emp_id, '🎓 ใบเซอร์ "' || t.title || '" ได้รับอนุมัติ' || case when t.points > 0 then ' +' || t.points || ' แต้ม' else '' end,
            '🎓 Certificate approved: ' || coalesce(t.title_en, t.title), case when m.id is not null then 'ได้เหรียญ ' || m.name_th end, 'medal', 'training', t.id::text);
  else
    perform sbc.log_event(c.emp_id, 'CERT_REJECT', 'certificate', p_id::text, null, jsonb_build_object('note', p_note), v_adm, 'admin');
    insert into sbc.notifications(emp_id, title, title_en, body, kind, ref_type, ref_id)
    values (c.emp_id, 'ใบเซอร์ "' || t.title || '" ยังไม่ผ่าน — แนบใหม่ได้', 'Certificate not approved — you can resubmit', nullif(btrim(p_note), ''), 'mission', 'training', t.id::text);
  end if;
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ═══ 4) Onboarding พนักงานใหม่ ═════════════════════════════════════════════════
create table if not exists sbc.onboarding_steps (
  id         bigint generated by default as identity primary key,
  title      text not null, title_en text, detail text, detail_en text,
  url        text check (url is null or url ~ '^https://' or url ~ '^#/'),   -- ลิงก์นอก หรือหน้าในแอป (#/docs)
  points     int not null default 0 check (points between 0 and 1000),
  sort       int not null default 0,
  status     text not null default 'active' check (status in ('active', 'draft', 'archived')),
  created_by text, updated_at timestamptz not null default now()
);
create table if not exists sbc.onboarding_done (
  step_id bigint not null references sbc.onboarding_steps(id) on delete cascade,
  emp_id  text   not null references sbc.employees(emp_id) on delete cascade,
  at      timestamptz not null default now(),
  primary key (step_id, emp_id)
);

create or replace function api.onboarding(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_start date; v_days int := coalesce((sbc.setting('onboarding.days') #>> '{}')::int, 90); v_total int; v_done int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select coalesce(start_date, created_at::date) into v_start from sbc.employees where emp_id = v_emp;
  select count(*), count(d.emp_id) into v_total, v_done from sbc.onboarding_steps s
    left join sbc.onboarding_done d on d.step_id = s.id and d.emp_id = v_emp where s.status = 'active';
  return sbc.ok(jsonb_build_object(
    'is_new', v_start is not null and sbc.today_th() - v_start <= v_days,
    'show_home', v_total > 0 and v_done < v_total and v_start is not null and sbc.today_th() - v_start <= v_days,
    'total', v_total, 'done', v_done,
    'steps', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'title_en', s.title_en, 'detail', s.detail, 'detail_en', s.detail_en,
               'url', s.url, 'points', s.points, 'done', d.emp_id is not null, 'at', d.at) order by s.sort, s.id)
      from sbc.onboarding_steps s left join sbc.onboarding_done d on d.step_id = s.id and d.emp_id = v_emp where s.status = 'active'), '[]'::jsonb)));
end $$;

create or replace function api.onboarding_done(p_token text, p_step_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; s sbc.onboarding_steps%rowtype; v_bal int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into s from sbc.onboarding_steps where id = p_step_id and status = 'active';
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  insert into sbc.onboarding_done(step_id, emp_id) values (s.id, v_emp) on conflict do nothing;
  if not found then return sbc.ok(jsonb_build_object('points', 0)); end if;
  if s.points > 0 then v_bal := sbc.add_points(v_emp, s.points, 'ONBOARD_STEP', 'onboarding', s.id::text);
  else perform sbc.log_event(v_emp, 'ONBOARD_STEP', 'onboarding', s.id::text, null, null); end if;
  return sbc.ok(jsonb_build_object('points', s.points, 'balance', v_bal));
end $$;

create or replace function api.adm_onboarding(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_days int := coalesce((sbc.setting('onboarding.days') #>> '{}')::int, 90);
begin
  v_emp := sbc.admin_emp(p_token, 'hr.manage');
  return sbc.ok(jsonb_build_object(
    'days', v_days,
    'steps', coalesce((select jsonb_agg(to_jsonb(s) || jsonb_build_object('done_count', (select count(*) from sbc.onboarding_done d where d.step_id = s.id)) order by s.sort, s.id)
                        from sbc.onboarding_steps s where s.status <> 'archived'), '[]'::jsonb),
    'people', coalesce((select jsonb_agg(jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96),
                 'dept', (select name_th from sbc.departments where id = e.dept_id), 'start_date', coalesce(e.start_date, e.created_at::date),
                 'done', (select count(*) from sbc.onboarding_done d join sbc.onboarding_steps s on s.id = d.step_id where d.emp_id = e.emp_id and s.status = 'active'))
               order by coalesce(e.start_date, e.created_at::date) desc)
      from sbc.employees e where e.status = 'active' and sbc.today_th() - coalesce(e.start_date, e.created_at::date) between 0 and v_days), '[]'::jsonb),
    'total', (select count(*) from sbc.onboarding_steps where status = 'active')));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_onboarding_step_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint := nullif(p_data->>'id', '')::bigint; v_url text := nullif(btrim(coalesce(p_data->>'url', '')), '');
begin
  v_emp := sbc.admin_emp(p_token, 'hr.manage');
  if coalesce(btrim(p_data->>'title'), '') = '' then return sbc.err('E_INVALID', jsonb_build_object('field', 'title')); end if;
  if v_url is not null and v_url !~ '^(https://\S+|#/\S*)$' then return sbc.err('E_INVALID', jsonb_build_object('field', 'url')); end if;
  if v_id is null then
    insert into sbc.onboarding_steps(title, title_en, detail, detail_en, url, points, sort, status, created_by)
    values (btrim(p_data->>'title'), nullif(btrim(coalesce(p_data->>'title_en', '')), ''), nullif(btrim(coalesce(p_data->>'detail', '')), ''),
            nullif(btrim(coalesce(p_data->>'detail_en', '')), ''), v_url, coalesce((p_data->>'points')::int, 0), coalesce((p_data->>'sort')::int, 0),
            coalesce(nullif(p_data->>'status', ''), 'active'), v_emp) returning id into v_id;
  else
    update sbc.onboarding_steps set title = btrim(p_data->>'title'), title_en = nullif(btrim(coalesce(p_data->>'title_en', '')), ''),
           detail = nullif(btrim(coalesce(p_data->>'detail', '')), ''), detail_en = nullif(btrim(coalesce(p_data->>'detail_en', '')), ''), url = v_url,
           points = coalesce((p_data->>'points')::int, 0), sort = coalesce((p_data->>'sort')::int, 0),
           status = coalesce(nullif(p_data->>'status', ''), 'active'), updated_at = now() where id = v_id;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
  end if;
  perform sbc.log_event(null, 'ONBOARD_SAVE', 'onboarding', v_id::text, null, jsonb_build_object('title', p_data->>'title'), v_emp, 'admin');
  return sbc.ok(jsonb_build_object('id', v_id));
exception
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when invalid_text_representation or check_violation then return sbc.err('E_INVALID', jsonb_build_object('detail', sqlerrm));
end $$;

insert into sbc.migrations(name) values ('023_hr_round4') on conflict do nothing;
