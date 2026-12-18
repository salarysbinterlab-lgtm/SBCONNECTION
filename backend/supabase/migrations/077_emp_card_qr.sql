-- =====================================================================
-- 077_emp_card_qr.sql — V3.5 Phase 2:
--   ระบบ QR เช็คอินงานบริษัท / อบรม / Townhall ผูกกับบัตรพนักงาน (สแกนหรือกรอกโค้ดรับแต้มทันที)
-- =====================================================================

create table if not exists sbc.qr_events (
  id          bigint generated always as identity primary key,
  code        text not null unique,
  title       text not null,
  title_en    text,
  category    text not null default 'training' check (category in ('training', 'townhall', 'event', 'activity')),
  points      int  not null default 10 check (points >= 0 and points <= 10000),
  max_claims  int  check (max_claims is null or max_claims > 0),
  start_at    timestamptz,
  end_at      timestamptz,
  active      boolean not null default true,
  created_by  text,
  created_at  timestamptz not null default now()
);

create table if not exists sbc.qr_claims (
  event_id    bigint not null references sbc.qr_events(id) on delete cascade,
  emp_id      text   not null references sbc.employees(emp_id) on delete cascade,
  points      int    not null default 0,
  claimed_at  timestamptz not null default now(),
  primary key (event_id, emp_id)
);
create index if not exists qr_claims_emp_idx on sbc.qr_claims (emp_id, claimed_at desc);

insert into sbc.event_types (code, category, label_th, label_en, to_sheet) values
  ('QR_CHECKIN', 'activity', 'เช็คอินงาน/อบรม (QR)', 'QR Event Check-in', true)
on conflict (code) do update set label_th = excluded.label_th, label_en = excluded.label_en;

insert into sbc.messages (code, th, en) values
  ('E_QR_GONE',    'ไม่พบโค้ดกิจกรรมนี้ หรือปิดรับเช็คอินแล้ว', 'Event code not found or closed'),
  ('E_QR_CLAIMED', 'คุณสแกนเช็คอินกิจกรรมนี้ไปแล้ว',             'You already checked in to this event'),
  ('E_QR_FULL',    'จำนวนผู้เข้าร่วมเช็คอินงานนี้เต็มแล้ว',       'Event check-in limit reached')
on conflict (code) do update set th = excluded.th, en = excluded.en;

-- ── 1) พนักงาน: สแกน QR หรือกรอกโค้ดรับแต้มทันที ───────────────────────────────────
create or replace function api.qr_claim(p_token text, p_code text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_raw text := btrim(coalesce(p_code, '')); v_code text;
        ev sbc.qr_events%rowtype; v_cnt int; v_bal int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  -- รองรับทั้งโค้ดตรงๆ (SB-8K4P2) และ URL จาก QR (https://.../#/qr/SB-8K4P2)
  if v_raw ~* '/qr/([A-Za-z0-9_-]+)' then
    v_code := upper((regexp_match(v_raw, '/qr/([A-Za-z0-9_-]+)', 'i'))[1]);
  else
    v_code := upper(regexp_replace(v_raw, '\s+', '', 'g'));
  end if;
  if v_code = '' then return sbc.err('E_QR_GONE'); end if;

  select * into ev from sbc.qr_events where upper(code) = v_code and active for update;
  if not found then return sbc.err('E_QR_GONE'); end if;
  if (ev.start_at is not null and ev.start_at > now()) or (ev.end_at is not null and ev.end_at < now()) then
    return sbc.err('E_QR_GONE');
  end if;
  if exists (select 1 from sbc.qr_claims where event_id = ev.id and emp_id = v_emp) then
    return sbc.err('E_QR_CLAIMED');
  end if;
  if ev.max_claims is not null then
    select count(*) into v_cnt from sbc.qr_claims where event_id = ev.id;
    if v_cnt >= ev.max_claims then return sbc.err('E_QR_FULL'); end if;
  end if;

  insert into sbc.qr_claims(event_id, emp_id, points) values (ev.id, v_emp, ev.points);
  v_bal := sbc.add_points(v_emp, ev.points, 'QR_CHECKIN', 'qr_event', ev.id::text);
  if ev.points = 0 then
    perform sbc.log_event(v_emp, 'QR_CHECKIN', 'qr_event', ev.id::text, 0, jsonb_build_object('title', ev.title, 'code', ev.code));
  end if;

  return sbc.ok(jsonb_build_object(
    'event', jsonb_build_object('id', ev.id, 'code', ev.code, 'title', ev.title, 'title_en', ev.title_en, 'category', ev.category),
    'points', ev.points,
    'balance', v_bal
  ));
end $$;

-- ── 2) พนักงาน: ประวัติการสแกนเช็คอินอบรม/งานของฉัน ─────────────────────────────────
create or replace function api.qr_my_history(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', ev.id, 'code', ev.code, 'title', ev.title, 'title_en', ev.title_en,
      'category', ev.category, 'points', c.points, 'at', c.claimed_at
    ) order by c.claimed_at desc)
      from sbc.qr_claims c join sbc.qr_events ev on ev.id = c.event_id
     where c.emp_id = v_emp
  ), '[]'::jsonb)));
end $$;

-- ── 3) แอดมิน: จัดการกิจกรรม QR เช็คอิน ────────────────────────────────────────────
create or replace function api.adm_qr_list(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_adm text;
begin
  v_adm := sbc.admin_emp(p_token, 'missions.manage');
  return sbc.ok(jsonb_build_object('items', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', ev.id, 'code', ev.code, 'title', ev.title, 'title_en', ev.title_en,
      'category', ev.category, 'points', ev.points, 'max_claims', ev.max_claims,
      'start_at', ev.start_at, 'end_at', ev.end_at, 'active', ev.active,
      'created_at', ev.created_at,
      'claims', (select count(*) from sbc.qr_claims c where c.event_id = ev.id)
    ) order by ev.id desc)
      from sbc.qr_events ev
  ), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_qr_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; v_id bigint := nullif(p_data->>'id', '')::bigint;
        v_title text := left(btrim(coalesce(p_data->>'title', '')), 120);
        v_cat text := case when p_data->>'category' in ('training','townhall','event','activity') then p_data->>'category' else 'training' end;
        v_code text := upper(regexp_replace(coalesce(p_data->>'code', ''), '[^A-Za-z0-9_-]', '', 'g'));
        v_pts int := least(10000, greatest(0, coalesce((p_data->>'points')::int, 10)));
        v_max int := nullif(p_data->>'max_claims', '')::int;
        i int := 0; j int;
begin
  v_adm := sbc.admin_emp(p_token, 'missions.manage');
  if v_title = '' then return sbc.err('E_INVALID'); end if;
  if v_max is not null and v_max <= 0 then v_max := null; end if;

  if v_id is null then
    if v_code = '' then
      loop
        i := i + 1; v_code := 'SB-';
        for j in 1 .. 5 loop
          v_code := v_code || substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1);
        end loop;
        exit when not exists (select 1 from sbc.qr_events where upper(code) = v_code);
        if i > 12 then return sbc.err('E_SERVER'); end if;
      end loop;
    end if;
    insert into sbc.qr_events(code, title, title_en, category, points, max_claims, start_at, end_at, active, created_by)
    values (v_code, v_title, left(nullif(btrim(p_data->>'title_en'), ''), 120), v_cat, v_pts, v_max,
            nullif(p_data->>'start_at', '')::timestamptz, nullif(p_data->>'end_at', '')::timestamptz,
            coalesce((p_data->>'active')::boolean, true), v_adm)
    returning id into v_id;
  else
    update sbc.qr_events
       set title = v_title,
           title_en = left(nullif(btrim(p_data->>'title_en'), ''), 120),
           category = v_cat,
           points = v_pts,
           max_claims = v_max,
           start_at = nullif(p_data->>'start_at', '')::timestamptz,
           end_at = nullif(p_data->>'end_at', '')::timestamptz,
           active = coalesce((p_data->>'active')::boolean, active)
     where id = v_id;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
  end if;
  return sbc.ok(jsonb_build_object('id', v_id, 'code', v_code));
exception
  when unique_violation then return sbc.err('E_DUPLICATE');
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when invalid_text_representation then return sbc.err('E_INVALID');
end $$;

create or replace function api.adm_qr_claims(p_token text, p_event_id bigint)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_adm text;
begin
  v_adm := sbc.admin_emp(p_token, 'missions.manage');
  return sbc.ok(jsonb_build_object('items', coalesce((
    select jsonb_agg(jsonb_build_object(
      'emp_id', c.emp_id, 'name', sbc.display_name(e), 'dept', d.name_th, 'points', c.points, 'at', c.claimed_at
    ) order by c.claimed_at desc)
      from sbc.qr_claims c
      join sbc.employees e on e.emp_id = c.emp_id
      left join sbc.departments d on d.id = e.dept_id
     where c.event_id = p_event_id
  ), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

insert into sbc.migrations(name) values ('077_emp_card_qr') on conflict do nothing;
notify pgrst, 'reload schema';
