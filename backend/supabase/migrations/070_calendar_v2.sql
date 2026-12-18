-- =====================================================================
-- 070_calendar_v2.sql — Phase 7: ปฏิทิน v2 (ข้อ 13)
--   1) สีช่องวัน (cell_color) + สีโน้ต (note_color)
--   2) แท็กพนักงานรายคน (tagged_emps) และแท็กแผนก (tagged_depts) + ส่งแจ้งเตือนเมื่อแท็กใหม่
--   3) ปักหมุดวันสำคัญด้านขวา (pinned) — ค้างไว้จนกว่า HR/แอดมินจะแก้หรือเลยวันนั้นไปแล้ว (ลบเองไม่ได้)
--   4) กรองการมองเห็น: ไม่แท็กใคร = ทุกคนเห็น · แท็กคน/แผนก = เฉพาะคนที่เกี่ยวข้องเห็น
-- =====================================================================

-- ── 1) ขยายตาราง sbc.calendar ────────────────────────────────────────────────────
alter table sbc.calendar
  add column if not exists cell_color   text,
  add column if not exists note_color   text,
  add column if not exists tagged_emps  text[]     not null default '{}',
  add column if not exists tagged_depts smallint[] not null default '{}',
  add column if not exists pinned       boolean    not null default false;

create index if not exists calendar_pinned_day_idx on sbc.calendar (day) where pinned;

-- ── 2) Helper: ตรวจสิทธิ์การมองเห็นรายการปฏิทินของพนักงาน ───────────────────────────
create or replace function sbc.cal_visible_to(c sbc.calendar, p_emp text, p_dept smallint)
returns boolean language sql immutable as $$
  select (cardinality(c.tagged_emps) = 0 and cardinality(c.tagged_depts) = 0)
      or (p_emp = any(c.tagged_emps))
      or (p_dept is not null and p_dept = any(c.tagged_depts));
$$;

-- Helper: แปลงแถวปฏิทินเป็น jsonb พร้อมชื่อคน/แผนกที่ถูกแท็ก
create or replace function sbc.cal_row_json(c sbc.calendar, p_emp text, p_dept smallint)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object(
    'id', c.id,
    'day', c.day,
    'kind', c.kind,
    'label_th', c.label_th,
    'label_en', c.label_en,
    'color', c.color,
    'cell_color', c.cell_color,
    'note_color', c.note_color,
    'time', c.time_text,
    'note', c.note,
    'pinned', c.pinned,
    'tagged_me', (p_emp is not null and p_emp = any(c.tagged_emps)),
    'tagged_dept', (p_dept is not null and p_dept = any(c.tagged_depts)),
    'tagged_emp_names', coalesce((
      select jsonb_agg(sbc.display_name(e) order by sbc.display_name(e))
        from sbc.employees e where e.emp_id = any(c.tagged_emps)
    ), '[]'::jsonb),
    'tagged_dept_names', coalesce((
      select jsonb_agg(d.name_th order by d.name_th)
        from sbc.departments d where d.id = any(c.tagged_depts)
    ), '[]'::jsonb)
  );
$$;

-- ── 3) ปฏิทินผู้ใช้ (เขียนทับ 014) ─────────────────────────────────────────────────
create or replace function api.calendar(p_token text, p_from date, p_to date)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then return sbc.err('E_INVALID'); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object('items', coalesce((
    select jsonb_agg(sbc.cal_row_json(c, v_emp, v_dept) order by c.day, c.pinned desc, c.time_text nulls first)
      from sbc.calendar c
     where c.day between p_from and p_to
       and c.kind <> 'weekend'
       and sbc.cal_visible_to(c, v_emp, v_dept)
  ), '[]'::jsonb)));
end $$;

-- ── 4) แผงปักหมุดวันสำคัญด้านขวา (ไม่หายจนกว่า HR/แอดมินจะแก้หรือเลยวันนั้นไปแล้ว) ────
create or replace function api.calendar_pinned(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint; v_today date := sbc.today_th();
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object('items', coalesce((
    select jsonb_agg(sbc.cal_row_json(c, v_emp, v_dept) order by c.day, c.time_text nulls first, c.id)
      from sbc.calendar c
     where c.pinned
       and c.day >= v_today
       and c.kind <> 'weekend'
       and sbc.cal_visible_to(c, v_emp, v_dept)
  ), '[]'::jsonb)));
end $$;

-- ── 5) แอดมิน/HR: รายการปฏิทิน (เขียนทับ 014) ───────────────────────────────────────
create or replace function api.adm_calendar(p_token text, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_adm text;
begin
  v_adm := sbc.admin_emp(p_token, 'news.manage');
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then return sbc.err('E_INVALID'); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'day', c.day, 'kind', c.kind, 'label_th', c.label_th, 'label_en', c.label_en,
      'color', c.color, 'cell_color', c.cell_color, 'note_color', c.note_color,
      'time', c.time_text, 'note', c.note, 'to_feed', c.to_feed, 'pinned', c.pinned,
      'tagged_emps', to_jsonb(c.tagged_emps), 'tagged_depts', to_jsonb(c.tagged_depts),
      'tagged_emp_names', coalesce((select jsonb_agg(sbc.display_name(e) order by sbc.display_name(e)) from sbc.employees e where e.emp_id = any(c.tagged_emps)), '[]'::jsonb),
      'tagged_dept_names', coalesce((select jsonb_agg(d.name_th order by d.name_th) from sbc.departments d where d.id = any(c.tagged_depts)), '[]'::jsonb),
      'created_at', c.created_at,
      'by', (select sbc.display_name(b) from sbc.employees b where b.emp_id = c.created_by)
    ) order by c.day, c.pinned desc, c.time_text nulls first)
      from sbc.calendar c where c.day between p_from and p_to and c.kind <> 'weekend'
  ), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── 6) แอดมิน/HR: บันทึกปฏิทิน + สีช่อง/โน้ต + แท็กคน/แผนก + แจ้งเตือน (เขียนทับ 014) ──
create or replace function api.adm_calendar_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; v_id bigint := nullif(p_data->>'id', '')::bigint;
        v_day date; v_kind text; v_label text; c sbc.calendar%rowtype; v_new boolean;
        v_old_emps text[] := '{}'; v_old_depts smallint[] := '{}';
        v_emps text[] := '{}'; v_depts smallint[] := '{}';
        v_cell text; v_ncol text; v_col text; v_pin boolean;
begin
  v_adm := sbc.admin_emp(p_token, 'news.manage');
  v_day := sbc.parse_date(p_data->>'day');
  v_kind := case when p_data->>'kind' in ('holiday', 'event') then p_data->>'kind' else 'event' end;
  v_label := left(btrim(coalesce(p_data->>'label_th', '')), 120);
  if v_day is null or v_label = '' then return sbc.err('E_INVALID'); end if;

  v_col  := case when coalesce(p_data->>'color', '')      ~ '^#[0-9a-fA-F]{6}$' then p_data->>'color' end;
  v_cell := case when coalesce(p_data->>'cell_color', '') ~ '^#[0-9a-fA-F]{6}$' then p_data->>'cell_color' end;
  v_ncol := case when coalesce(p_data->>'note_color', '') ~ '^#[0-9a-fA-F]{6}$' then p_data->>'note_color' end;
  v_pin  := coalesce((p_data->>'pinned')::boolean, false);

  if p_data ? 'tagged_emps' and jsonb_typeof(p_data->'tagged_emps') = 'array' then
    select coalesce(array_agg(distinct x), '{}') into v_emps
      from (select btrim(e) x from jsonb_array_elements_text(p_data->'tagged_emps') e where btrim(e) <> '') q
      join sbc.employees emp on emp.emp_id = q.x and emp.status = 'active';
  end if;
  if p_data ? 'tagged_depts' and jsonb_typeof(p_data->'tagged_depts') = 'array' then
    select coalesce(array_agg(distinct d.id), '{}') into v_depts
      from (select nullif(btrim(e), '')::smallint id from jsonb_array_elements_text(p_data->'tagged_depts') e) q
      join sbc.departments d on d.id = q.id;
  end if;

  v_new := v_id is null;
  if v_new then
    insert into sbc.calendar(day, kind, label_th, created_by) values (v_day, v_kind, v_label, v_adm)
    on conflict (day, kind, label_th) do nothing returning id into v_id;
    if v_id is null then return sbc.err('E_DUPLICATE'); end if;
  else
    select tagged_emps, tagged_depts into v_old_emps, v_old_depts from sbc.calendar where id = v_id;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
  end if;

  update sbc.calendar set
    day = v_day, kind = v_kind, label_th = v_label,
    label_en = left(nullif(btrim(p_data->>'label_en'), ''), 120),
    note = left(nullif(btrim(p_data->>'note'), ''), 500),
    time_text = left(nullif(btrim(p_data->>'time'), ''), 40),
    color = v_col,
    cell_color = v_cell,
    note_color = v_ncol,
    tagged_emps = v_emps,
    tagged_depts = v_depts,
    pinned = v_pin,
    to_feed = coalesce((p_data->>'to_feed')::boolean, false),
    created_at = case when coalesce((p_data->>'to_feed')::boolean, false) and not to_feed then now() else created_at end
  where id = v_id returning * into c;

  -- ส่งแจ้งเตือนให้พนักงานที่เพิ่งถูกแท็ก (รายคนหรือทั้งแผนก)
  if cardinality(v_emps) > 0 or cardinality(v_depts) > 0 then
    insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    select e.emp_id,
           '📌 ปฏิทิน: ' || c.label_th,
           '📌 Calendar: ' || coalesce(c.label_en, c.label_th),
           'วันที่ ' || to_char(c.day, 'DD/MM/YYYY') || coalesce(' · ' || c.time_text, '') || coalesce(' — ' || left(c.note, 120), ''),
           to_char(c.day, 'DD/MM/YYYY') || coalesce(' · ' || c.time_text, '') || coalesce(' — ' || left(c.note, 120), ''),
           'calendar', 'calendar', v_id::text
      from sbc.employees e
     where e.status = 'active'
       and (e.emp_id = any(v_emps) or (e.dept_id is not null and e.dept_id = any(v_depts)))
       and not (e.emp_id = any(v_old_emps) or (e.dept_id is not null and e.dept_id = any(v_old_depts)));
  end if;

  perform sbc.log_event(null, 'CAL_SAVE', 'calendar', v_id::text, null,
    jsonb_build_object('day', c.day, 'kind', c.kind, 'label', c.label_th, 'pinned', c.pinned,
                       'tagged_emps', cardinality(v_emps), 'tagged_depts', cardinality(v_depts), 'new', v_new),
    v_adm, 'admin');
  return sbc.ok(jsonb_build_object('id', v_id));
exception
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when unique_violation then return sbc.err('E_DUPLICATE');
  when invalid_text_representation then return sbc.err('E_INVALID');
end $$;

insert into sbc.migrations(name) values ('070_calendar_v2') on conflict do nothing;
notify pgrst, 'reload schema';
