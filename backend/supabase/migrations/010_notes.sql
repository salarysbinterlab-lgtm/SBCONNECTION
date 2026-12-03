-- =============================================================================
-- 010_notes.sql — โน้ต "กำลังคิดอะไรอยู่" (แบบ Notes ของ Facebook/Messenger)
--   · คนละ 1 โน้ต ข้อความสั้น ≤ 60 ตัวอักษร · หายเองใน 24 ชม. · ตั้งใหม่ = แทนของเดิม
--   · แทนระบบ "โพสต์" (ตัดออกแล้ว) · ทุกครั้งที่ตั้ง/ลบ ลง event_log → Sheet LOG_YYYY_MM
-- รันซ้ำได้
-- =============================================================================

create table if not exists sbc.notes (
  emp_id      text primary key references sbc.employees(emp_id) on update cascade on delete cascade,
  body        text not null check (char_length(body) between 1 and 60),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '24 hours'
);
create index if not exists notes_exp_idx on sbc.notes (expires_at);

insert into sbc.messages(code, th, en) values
  ('E_NOTE_LONG', 'โน้ตยาวได้ไม่เกิน 60 ตัวอักษร', 'Notes can be at most 60 characters')
on conflict (code) do update set th = excluded.th, en = excluded.en;

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('NOTE_SET',   'content', 'ตั้งโน้ต',  'Note set',     true),
  ('NOTE_CLEAR', 'content', 'ลบโน้ต',   'Note cleared', true)
on conflict (code) do nothing;

-- โน้ตที่ยังไม่หมดอายุของคนหนึ่ง (null = ไม่มี)
create or replace function sbc.note_of(p_emp text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('body', n.body, 'at', n.created_at, 'expires_at', n.expires_at)
    from sbc.notes n where n.emp_id = p_emp and n.expires_at > now();
$$;

-- ── ตั้ง / ลบโน้ตของฉัน (ส่งข้อความว่าง = ลบ) ─────────────────────────────────
create or replace function api.note_set(p_token text, p_body text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_body text := btrim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g'));
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if char_length(v_body) > 60 then return sbc.err('E_NOTE_LONG'); end if;
  delete from sbc.notes where expires_at < now() - interval '1 day';   -- เก็บกวาดของหมดอายุ
  if v_body = '' then
    delete from sbc.notes where emp_id = v_emp;
    if found then perform sbc.log_event(v_emp, 'NOTE_CLEAR'); end if;
    return sbc.ok(jsonb_build_object('note', null));
  end if;
  insert into sbc.notes(emp_id, body, created_at, expires_at) values (v_emp, v_body, now(), now() + interval '24 hours')
  on conflict (emp_id) do update set body = excluded.body, created_at = excluded.created_at, expires_at = excluded.expires_at;
  perform sbc.log_event(v_emp, 'NOTE_SET', null, null, null, jsonb_build_object('body', v_body));
  return sbc.ok(jsonb_build_object('note', sbc.note_of(v_emp)));
end $$;

-- ── เก็บกวาด (เพิ่มโน้ตหมดอายุ) — Apps Script เรียกชั่วโมงละครั้ง + PUSH เรียกทุกครั้ง ──
create or replace function api.sys_housekeeping()
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare a int; b int; c int; d int; e int;
begin
  delete from sbc.api_requests   where at < now() - interval '7 days';  get diagnostics a = row_count;
  delete from sbc.sessions       where coalesce(revoked_at, expires_at) < now() - interval '30 days'; get diagnostics b = row_count;
  delete from sbc.login_attempts where at < now() - interval '90 days'; get diagnostics c = row_count;
  delete from sbc.chat_messages  where id <= coalesce((sbc.setting('sys.chat_exported_id') #>> '{}')::bigint, 0)
                                   and created_at < sbc.chat_since(); get diagnostics d = row_count;
  delete from sbc.notes          where expires_at < now(); get diagnostics e = row_count;
  return sbc.ok(jsonb_build_object('api_requests', a, 'sessions', b, 'login_attempts', c, 'chat', d, 'notes', e));
end $$;

-- ── แถบโน้ตหน้าแรก: ของฉัน + เพื่อนที่มีโน้ต (แผนกเดียวกันก่อน แล้วล่าสุดก่อน) ──────
create or replace function api.notes_feed(p_token text, p_limit int default 30)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object(
    'mine', sbc.note_of(v_emp),
    'items', coalesce((select jsonb_agg(x) from (
       select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 128),
                'presence', sbc.presence_of(e.emp_id), 'body', n.body, 'at', n.created_at,
                'same_dept', e.dept_id is not distinct from v_dept) x
         from sbc.notes n join sbc.employees e on e.emp_id = n.emp_id
        where n.expires_at > now() and e.status = 'active' and e.emp_id <> v_emp
        order by (e.dept_id is not distinct from v_dept) desc, n.created_at desc
        limit least(greatest(coalesce(p_limit, 30), 1), 100)) t), '[]'::jsonb)));
end $$;

insert into sbc.migrations(name) values ('010_notes') on conflict do nothing;
