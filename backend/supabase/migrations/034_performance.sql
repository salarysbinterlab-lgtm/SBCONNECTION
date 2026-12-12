-- =============================================================================
-- 034_performance.sql — รอบ 10: ใช้ฐานข้อมูลให้ประหยัด เร็ว เสถียร (ผู้ใช้สั่ง 2026-12-12)
-- -----------------------------------------------------------------------------
--   ⚠ ไม่ลบ/ไม่แก้ข้อมูลจริง (แต้ม ประวัติแต้ม บัญชี พนักงาน เหรียญ ภารกิจ ข่าว ไฟแชท น้อง event_log ข้อเสนอแนะ) — มีแค่ index + เขียนฟังก์ชันให้เบาลง + เก็บกวาดของชั่วคราว
--   1) index ให้ทุก foreign key ที่ยังไม่มี (ค้น/ลบ/join เร็วขึ้นเมื่อข้อมูลโต) + index ที่กระดานอันดับใช้
--   2) ตัวเลขแชทยังไม่อ่าน (ทุกคน ทุก 60 วิ): เดิมไล่ข้อความ 3 วันของทั้งบริษัท → นับเฉพาะห้องของฉันผ่าน index นิพจน์ฝั่ง a/b
--   3) รายการห้องแชท: หา "ห้องส่วนตัวของฉัน" ผ่าน index เดียวกัน (เดิมไล่ทั้งตาราง)
--   4) เปิดห้องแชท (ทุก 4 วิ): เขียน "อ่านแล้ว" เฉพาะตอนมีข้อความใหม่ (เดิมเขียนทุกครั้ง)
--   5) เก็บกวาดรายวัน: + แจ้งเตือนส่วนตัวที่อ่านแล้ว และแจ้งเตือนทุกคนที่เก่ากว่า 180 วัน
--   6) api.adm_db_stats (dev): ขนาดตาราง + คำสั่งที่ใช้เวลามากสุด (ถ้า Supabase เปิด pg_stat_statements)
--   เขียนทับในไฟล์นี้: sbc.badges · api.chat_rooms · api.chat_messages (031) · api.sys_housekeeping
-- =============================================================================

-- ── 1) index ──────────────────────────────────────────────────────────────────
do $$
declare x text[]; c text[]; n text;
begin
  foreach x slice 1 in array array[
    ['certificates', 'emp_id'],
    ['chat_messages', 'sender'],
    ['chat_shares', 'sender'],
    ['comments', 'emp_id'],
    ['dept_champs', 'dept_id'],
    ['document_opens', 'emp_id'],
    ['documents', 'dept_id'],
    ['employees', 'position_id'],
    ['employees', 'role'],
    ['fire_restores', 'used_by'],
    ['medal_awards', 'medal_id'],
    ['mission_submissions', 'mission_id'],
    ['missions', 'dept_id'],
    ['monthly_stars', 'emp_id'],
    ['news_acks', 'emp_id'],
    ['news_bookmarks', 'news_id'],
    ['news_reads', 'news_id'],
    ['notification_reads', 'notification_id'],
    ['onboarding_done', 'emp_id'],
    ['points_ledger', 'event_code'],
    ['poll_votes', 'emp_id'],
    ['polls', 'dept_id'],
    ['quiz_answers', 'question_id'],
    ['reactions', 'emp_id'],
    ['redemptions', 'reward_id'],
    ['suggestions', 'emp_id'],
    ['trainings', 'dept_id'],
    ['trainings', 'medal_id'],
    ['wheel_slots', 'reward_id'],
    ['news_reads', 'emp_id,at'],
    ['mission_submissions', 'emp_id,status']
  ] loop
    if to_regclass('sbc.' || x[1]) is null then continue; end if;
    c := string_to_array(x[2], ',');
    if exists (select 1 from unnest(c) col where not exists (select 1 from information_schema.columns
                 where table_schema = 'sbc' and table_name = x[1] and column_name = col)) then continue; end if;
    n := left(x[1] || '_' || replace(x[2], ',', '_') || '_ix', 63);
    execute format('create index if not exists %I on sbc.%I (%s)', n, x[1], x[2]);
  end loop;
end $$;

-- ห้องแชทส่วนตัว 'dm:a:b' → หาเร็วด้วยรหัสฝั่ง a หรือ b
create index if not exists chat_dm_a_ix on sbc.chat_messages (split_part(room, ':', 2), created_at) where room like 'dm:%';
create index if not exists chat_dm_b_ix on sbc.chat_messages (split_part(room, ':', 3), created_at) where room like 'dm:%';

-- ── 2) ตัวเลขแจ้งเตือน (เขียนทับ 031) ──────────────────────────────────────────────
create or replace function sbc.badges(p_emp text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object(
    'notifications', (select count(*) from sbc.notifications n join sbc.employees e on e.emp_id = p_emp
                       where (n.emp_id = p_emp or n.emp_id is null) and n.created_at > e.created_at - interval '30 days'
                         and not exists (select 1 from sbc.notification_reads r where r.emp_id = p_emp and r.notification_id = n.id)),
    'chat', (select count(*) from (
               select m.id, m.room from sbc.chat_messages m join sbc.employees e on e.emp_id = p_emp
                where m.room = 'dept:' || e.dept_id and m.kind = 'text' and m.sender <> p_emp and m.created_at > sbc.chat_since()
               union all
               select m.id, m.room from sbc.chat_messages m
                where m.room like 'dm:%' and split_part(m.room, ':', 2) = p_emp and m.kind = 'text' and m.sender <> p_emp and m.created_at > sbc.chat_since()
               union all
               select m.id, m.room from sbc.chat_messages m
                where m.room like 'dm:%' and split_part(m.room, ':', 3) = p_emp and m.kind = 'text' and m.sender <> p_emp and m.created_at > sbc.chat_since()
             ) x
             where x.id > coalesce((select r.last_read_id from sbc.chat_reads r where r.emp_id = p_emp and r.room = x.room), 0)))
$$;

-- ── 3) + 4) แชท (เขียนทับ 031) ──────────────────────────────────────────────────
create or replace function api.chat_rooms(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(r order by (r->>'pinned') desc, (r->>'last_id')::bigint desc nulls last) from (
    select jsonb_build_object(
             'room', rm.room,
             'kind', case when rm.room like 'dept:%' then 'team' else 'dm' end,
             'pinned', rm.room like 'dept:%',
             'title', case when rm.room like 'dept:%' then (select name_th from sbc.departments where id = v_dept)
                           else (select sbc.display_name(o) from sbc.employees o where o.emp_id = rm.other) end,
             'title_en', case when rm.room like 'dept:%' then (select name_en from sbc.departments where id = v_dept) end,
             'other', rm.other,
             'avatar', (select sbc.file_url(o.avatar_file, 128) from sbc.employees o where o.emp_id = rm.other),
             'presence', case when rm.other is not null then sbc.presence_of(rm.other) end,
             'fire', case when rm.room like 'dm:%' then sbc.fire_json(rm.room, v_emp) end,
             'last_id', lm.id, 'last_body', left(lm.body, 80), 'last_at', lm.created_at, 'last_sender', lm.sender,
             'unread', (select count(*) from sbc.chat_messages m where m.room = rm.room and m.sender <> v_emp and m.kind = 'text'
                          and m.created_at > sbc.chat_since()
                          and m.id > coalesce((select last_read_id from sbc.chat_reads x where x.emp_id = v_emp and x.room = rm.room), 0))) r
      from (
        select 'dept:' || v_dept as room, null::text as other where v_dept is not null
        union
        select distinct m.room, split_part(m.room, ':', 3)
          from sbc.chat_messages m
         where m.room like 'dm:%' and split_part(m.room, ':', 2) = v_emp and m.kind = 'text' and m.created_at > sbc.chat_since()
        union
        select distinct m.room, split_part(m.room, ':', 2)
          from sbc.chat_messages m
         where m.room like 'dm:%' and split_part(m.room, ':', 3) = v_emp and m.kind = 'text' and m.created_at > sbc.chat_since()
        union   -- ห้องที่ไฟยังติด/รอกู้ แม้ข้อความเก่ากว่า 3 วัน
        select f.room, case when f.emp_a = v_emp then f.emp_b else f.emp_a end
          from sbc.chat_fires f where v_emp in (f.emp_a, f.emp_b) and f.count > 0
           and sbc.fire_status(f.last_day, f.gap_day, f.count, f.room) in ('ok', 'pending')
      ) rm
      left join lateral (select id, body, created_at, sender from sbc.chat_messages m
                          where m.room = rm.room and m.kind = 'text' and m.created_at > sbc.chat_since() order by id desc limit 1) lm on true
  ) t), '[]'::jsonb)));
end $$;

create or replace function api.chat_messages(p_token text, p_room text, p_after_id bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_max bigint; v_today date := sbc.today_th();
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.chat_can(v_emp, p_room) then return sbc.err('E_CHAT_ROOM'); end if;
  select max(id) into v_max from sbc.chat_messages where room = p_room;
  -- เขียน "อ่านแล้ว" เฉพาะตอนมีข้อความใหม่จริง (เดิมเขียนทุก 4 วิ แม้ไม่มีอะไรใหม่)
  if v_max is not null and v_max > coalesce((select last_read_id from sbc.chat_reads where emp_id = v_emp and room = p_room), 0) then
    insert into sbc.chat_reads(emp_id, room, last_read_id) values (v_emp, p_room, v_max)
    on conflict (emp_id, room) do update set last_read_id = greatest(sbc.chat_reads.last_read_id, excluded.last_read_id);
  end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x order by (x->>'id')::bigint) from (
    select jsonb_build_object('id', m.id, 'kind', m.kind, 'meta', m.meta, 'sender', m.sender, 'name', sbc.display_name(e), 'nick_th', e.nick_th,
             'avatar', sbc.file_url(e.avatar_file, 96), 'body', m.body, 'at', m.created_at, 'me', m.sender = v_emp,
             'share', case when s.id is not null then jsonb_build_object('id', s.id, 'kind', s.kind, 'ref_id', s.ref_id,
                 'title', case s.kind when 'news' then (select n.title from sbc.news n where n.id = s.ref_id)
                                      else (select mi.title from sbc.missions mi where mi.id = s.ref_id) end,
                 'opened', s.opened_at is not null, 'bonus', s.bonus, 'today', s.day = v_today) end) x
      from sbc.chat_messages m join sbc.employees e on e.emp_id = m.sender
      left join sbc.chat_shares s on s.id = m.share_id
     where m.room = p_room and m.created_at > sbc.chat_since()
       and (p_after_id is null or m.id > p_after_id)
     order by m.id desc limit 100) t), '[]'::jsonb)));
end $$;

-- ── 5) เก็บกวาดรายวัน (เขียนทับ) ───────────────────────────────────────────────
create or replace function api.sys_housekeeping()
returns jsonb language plpgsql security definer set search_path = pg_catalog, sbc as $$
declare a int; b int; c int; d int; e int;
begin
  delete from sbc.api_requests   where at < now() - interval '7 days';  get diagnostics a = row_count;
  delete from sbc.sessions       where coalesce(revoked_at, expires_at) < now() - interval '30 days'; get diagnostics b = row_count;
  delete from sbc.login_attempts where at < now() - interval '90 days'; get diagnostics c = row_count;
  -- แจ้งเตือนส่วนตัวที่อ่านแล้วและเก่ากว่า 180 วัน (การอ่านลบตามอัตโนมัติ)
  delete from sbc.notifications n where n.emp_id is not null and n.created_at < now() - interval '180 days'
     and exists (select 1 from sbc.notification_reads r where r.notification_id = n.id and r.emp_id = n.emp_id);
  get diagnostics d = row_count;
  -- แจ้งเตือนถึงทุกคน (emp_id ว่าง) เก่ากว่า 180 วัน — ตัวเลขแจ้งเตือนดูแค่ 30 วันอยู่แล้ว
  delete from sbc.notifications n where n.emp_id is null and n.created_at < now() - interval '180 days';
  get diagnostics e = row_count;
  return sbc.ok(jsonb_build_object('api_requests', a, 'sessions', b, 'login_attempts', c, 'notifications_read_old', d, 'broadcast_old', e));
end $$;

-- ── 6) สถิติฐานข้อมูล (dev) ───────────────────────────────────────────────────
create or replace function api.adm_db_stats(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_stmt jsonb := null; v_ns text;
begin
  v_emp := sbc.admin_emp(p_token, 'settings.manage');
  select n.nspname into v_ns from pg_extension x join pg_namespace n on n.oid = x.extnamespace where x.extname = 'pg_stat_statements';
  if v_ns is not null then
    begin
      execute format($q$select coalesce(jsonb_agg(t order by (t->>'total_ms')::numeric desc), '[]'::jsonb) from (
          select jsonb_build_object('calls', s.calls, 'total_ms', round(s.total_exec_time::numeric, 1), 'mean_ms', round(s.mean_exec_time::numeric, 2),
                                    'query', left(regexp_replace(s.query, '\s+', ' ', 'g'), 160)) t
            from %I.pg_stat_statements s where s.query ~* '(api|sbc)\.' order by s.total_exec_time desc limit 15) z$q$, v_ns) into v_stmt;
    exception when others then v_stmt := null;
    end;
  end if;
  return sbc.ok(jsonb_build_object(
    'db_size', pg_size_pretty(pg_database_size(current_database())),
    'tables', coalesce((select jsonb_agg(jsonb_build_object('table', c.relname, 'rows', greatest(c.reltuples, 0)::bigint,
                                   'size', pg_size_pretty(pg_total_relation_size(c.oid))) order by pg_total_relation_size(c.oid) desc)
                          from (select * from pg_class c where c.relnamespace = 'sbc'::regnamespace and c.relkind = 'r'
                                order by pg_total_relation_size(c.oid) desc limit 15) c), '[]'::jsonb),
    'statements', v_stmt));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- สถิติให้ตัววางแผนคำสั่งเลือก index ใหม่ทันที
do $$ declare t record; begin
  for t in select c.relname from pg_class c where c.relnamespace = 'sbc'::regnamespace and c.relkind = 'r' loop
    execute format('analyze sbc.%I', t.relname);
  end loop;
end $$;

insert into sbc.migrations(name) values ('034_performance') on conflict do nothing;
