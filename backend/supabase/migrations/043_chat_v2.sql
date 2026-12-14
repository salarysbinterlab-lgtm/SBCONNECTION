-- =============================================================================
-- 043_chat_v2.sql — แชท รอบ 2 (ผู้ใช้สั่ง 2026-12-14 · #0113)
-- -----------------------------------------------------------------------------
--   อ่านแล้ว: chat_reads.read_at (เวลาอ่านล่าสุด) · คุยสองคน = "✓✓ อ่านแล้ว hh:mm" · ห้องแผนก = "อ่านแล้ว N คน" (api.chat_readers ดูรายชื่อ)
--   กำลังพิมพ์…: sbc.chat_typing (ห้อง+คน+เวลา) · หน้าเว็บส่งทุก ≤3 วิ ระหว่างพิมพ์ · โชว์คนที่พิมพ์ใน 6 วิล่าสุด · ส่งข้อความ = ล้าง
--   ธีมแชทต่อห้อง (ทั้งคู่เห็น): sbc.chat_themes 0–9 · ห้องแผนก = role ที่ไม่ใช่ user (หัวหน้า/HR/แอดมิน) เปลี่ยนได้ · เปลี่ยนแล้วมีบรรทัดระบบ (kind 'pet' · ev 'theme' · ไม่นับไฟ/ไม่นับยังไม่อ่าน)
--   สติกเกอร์น้องกระต่าย SB 16 ท่า: เก็บเป็นข้อความปกติ (kind 'text' · meta.sticker = รหัส · body = ป้ายข้อความ) → นับไฟ/ยังไม่อ่าน/ข้อความล่าสุด/Sheet เหมือนเดิม
--   เขียนทับในไฟล์นี้: api.chat_send · api.chat_messages
-- =============================================================================

alter table sbc.chat_reads add column if not exists read_at timestamptz;

create table if not exists sbc.chat_typing (
  room   text not null,
  emp_id text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  at     timestamptz not null default now(),
  primary key (room, emp_id)
);
create table if not exists sbc.chat_themes (
  room   text primary key,
  theme  smallint not null check (theme between 0 and 9),
  set_by text,
  set_at timestamptz not null default now()
);
alter table sbc.chat_typing enable row level security;
alter table sbc.chat_themes enable row level security;
revoke all on sbc.chat_typing, sbc.chat_themes from public, anon, authenticated;
grant all on sbc.chat_typing, sbc.chat_themes to service_role;

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('CHAT_THEME', 'app', 'เปลี่ยนธีมแชท', 'Changed chat theme', false)
on conflict (code) do nothing;

-- ชื่อธีม (ไทย) · ต้องตรงกับ CHAT_THEMES ใน js/views/chat.js
create or replace function sbc.chat_theme_name(p int) returns text language sql immutable as $$
  select (array['SB มิ้นต์', 'กรมท่า', 'ส้มพระอาทิตย์', 'ซากุระ', 'ทะเล', 'ป่าสน', 'ลาเวนเดอร์', 'ลายแล็บ', 'กลางคืนดาวระยิบ', 'ลายน้องกระต่าย'])[p + 1]
$$;
-- สติกเกอร์ 16 ท่า (รหัส → ป้ายไทย) · ต้องตรงกับ js/core/stickers.js
create or replace function sbc.chat_sticker_label(p text) returns text language sql immutable as $$
  select case p when 'b01' then 'สวัสดี' when 'b02' then 'ขอบคุณ' when 'b03' then 'สู้ๆ' when 'b04' then 'เยี่ยม' when 'b05' then 'ฮ่าๆ'
                when 'b06' then 'เศร้า' when 'b07' then 'ขอโทษ' when 'b08' then 'ง่วง' when 'b09' then 'หิว' when 'b10' then 'โอเค'
                when 'b11' then 'ยินดีด้วย' when 'b12' then 'ตกใจ' when 'b13' then 'รักนะ' when 'b14' then 'รอแป๊บ' when 'b15' then 'ประชุม'
                when 'b16' then 'เลิกงาน' end
$$;

-- ── ส่งข้อความ (เขียนทับ 009): + ล้าง "กำลังพิมพ์" ───────────────────────────────
create or replace function api.chat_send(p_token text, p_room text, p_body text, p_request_id uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_body text := btrim(coalesce(p_body, '')); v_id bigint; r jsonb; v_recent int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  r := sbc.replay(p_request_id); if r is not null then return r; end if;
  if not sbc.chat_can(v_emp, p_room) then return sbc.err('E_CHAT_ROOM'); end if;
  if v_body = '' then return sbc.err('E_INVALID'); end if;
  if char_length(v_body) > 1000 then return sbc.err('E_TOO_LONG'); end if;
  select count(*) into v_recent from sbc.chat_messages where sender = v_emp and created_at > now() - interval '10 seconds';
  if v_recent >= 10 then return sbc.err('E_TOO_FAST'); end if;
  insert into sbc.chat_messages(room, sender, body) values (p_room, v_emp, v_body) returning id into v_id;
  insert into sbc.chat_reads(emp_id, room, last_read_id, read_at) values (v_emp, p_room, v_id, now())
  on conflict (emp_id, room) do update set last_read_id = excluded.last_read_id, read_at = now();
  delete from sbc.chat_typing where room = p_room and emp_id = v_emp;
  return sbc.remember(p_request_id, v_emp, 'chat_send', sbc.ok(jsonb_build_object('id', v_id, 'at', now())));
end $$;

-- ส่งสติกเกอร์ (ข้อความปกติ + meta.sticker)
create or replace function api.chat_sticker(p_token text, p_room text, p_code text, p_request_id uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint; r jsonb; v_recent int; v_label text := sbc.chat_sticker_label(p_code);
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  r := sbc.replay(p_request_id); if r is not null then return r; end if;
  if not sbc.chat_can(v_emp, p_room) then return sbc.err('E_CHAT_ROOM'); end if;
  if v_label is null then return sbc.err('E_INVALID'); end if;
  select count(*) into v_recent from sbc.chat_messages where sender = v_emp and created_at > now() - interval '10 seconds';
  if v_recent >= 10 then return sbc.err('E_TOO_FAST'); end if;
  insert into sbc.chat_messages(room, sender, body, meta) values (p_room, v_emp, '🐰 ' || v_label, jsonb_build_object('sticker', p_code)) returning id into v_id;
  insert into sbc.chat_reads(emp_id, room, last_read_id, read_at) values (v_emp, p_room, v_id, now())
  on conflict (emp_id, room) do update set last_read_id = excluded.last_read_id, read_at = now();
  delete from sbc.chat_typing where room = p_room and emp_id = v_emp;
  return sbc.remember(p_request_id, v_emp, 'chat_sticker', sbc.ok(jsonb_build_object('id', v_id, 'at', now())));
end $$;

-- กำลังพิมพ์ (หน้าเว็บเรียกทุก ≤3 วิ ระหว่างพิมพ์)
create or replace function api.chat_typing(p_token text, p_room text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.chat_can(v_emp, p_room) then return sbc.err('E_CHAT_ROOM'); end if;
  insert into sbc.chat_typing(room, emp_id, at) values (p_room, v_emp, now()) on conflict (room, emp_id) do update set at = now();
  delete from sbc.chat_typing where at < now() - interval '2 minutes';
  return sbc.ok();
end $$;

-- เปลี่ยนธีมห้อง (ทั้งห้องเห็น) · ห้องแผนก = หัวหน้า/HR/แอดมิน
create or replace function api.chat_theme_set(p_token text, p_room text, p_theme int)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_old int; v_name text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.chat_can(v_emp, p_room) then return sbc.err('E_CHAT_ROOM'); end if;
  if p_theme is null or p_theme < 0 or p_theme > 9 then return sbc.err('E_INVALID'); end if;
  if p_room like 'dept:%' and coalesce((select role from sbc.employees where emp_id = v_emp), 'user') = 'user' then return sbc.err('E_FORBIDDEN'); end if;
  select theme into v_old from sbc.chat_themes where room = p_room;
  if v_old is not distinct from p_theme then return sbc.ok(jsonb_build_object('theme', p_theme)); end if;
  insert into sbc.chat_themes(room, theme, set_by, set_at) values (p_room, p_theme, v_emp, now())
  on conflict (room) do update set theme = excluded.theme, set_by = excluded.set_by, set_at = now();
  v_name := (select coalesce(e.nick_th, e.first_th, sbc.display_name(e)) from sbc.employees e where e.emp_id = v_emp);
  perform sbc.pet_line(p_room, v_emp, '🎨 ' || v_name || ' เปลี่ยนธีมแชทเป็น "' || sbc.chat_theme_name(p_theme) || '"',
                       jsonb_build_object('ev', 'theme', 'theme', p_theme, 'name', v_name));
  perform sbc.log_event(v_emp, 'CHAT_THEME', 'chat_room', p_room, null, jsonb_build_object('theme', p_theme), null, 'app');
  return sbc.ok(jsonb_build_object('theme', p_theme));
end $$;

-- ใครอ่านข้อความนี้แล้ว (ห้องแผนก)
create or replace function api.chat_readers(p_token text, p_room text, p_msg_id bigint)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.chat_can(v_emp, p_room) then return sbc.err('E_CHAT_ROOM'); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e),
             'avatar', sbc.file_url(e.avatar_file, 96), 'at', r.read_at) order by r.read_at desc nulls last)
      from sbc.chat_reads r join sbc.employees e on e.emp_id = r.emp_id
     where r.room = p_room and r.emp_id <> v_emp and r.last_read_id >= p_msg_id and e.status = 'active'), '[]'::jsonb)));
end $$;

-- ── ข้อความ (เขียนทับ 034): + เวลาอ่าน · ธีมห้อง · คนกำลังพิมพ์ · อ่านแล้ว · แผนกของคนส่ง (สีผ้าพันคอสติกเกอร์) ─────
create or replace function api.chat_messages(p_token text, p_room text, p_after_id bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_max bigint; v_today date := sbc.today_th(); v_mine bigint; v_other text; v_seen jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.chat_can(v_emp, p_room) then return sbc.err('E_CHAT_ROOM'); end if;
  select max(id) into v_max from sbc.chat_messages where room = p_room;
  -- เขียน "อ่านแล้ว" เฉพาะตอนมีข้อความใหม่จริง
  if v_max is not null and v_max > coalesce((select last_read_id from sbc.chat_reads where emp_id = v_emp and room = p_room), 0) then
    insert into sbc.chat_reads(emp_id, room, last_read_id, read_at) values (v_emp, p_room, v_max, now())
    on conflict (emp_id, room) do update set last_read_id = greatest(sbc.chat_reads.last_read_id, excluded.last_read_id), read_at = now();
  end if;
  -- อ่านแล้ว: ข้อความล่าสุดของฉัน (ไม่นับบรรทัดระบบ)
  select max(id) into v_mine from sbc.chat_messages where room = p_room and sender = v_emp and kind = 'text' and created_at > sbc.chat_since();
  if p_room like 'dm:%' then
    v_other := case when split_part(p_room, ':', 2) = v_emp then split_part(p_room, ':', 3) else split_part(p_room, ':', 2) end;
    v_seen := (select jsonb_build_object('upto', r.last_read_id, 'at', r.read_at) from sbc.chat_reads r where r.emp_id = v_other and r.room = p_room);
  elsif v_mine is not null then
    v_seen := jsonb_build_object('msg', v_mine, 'count', (select count(*) from sbc.chat_reads r join sbc.employees e on e.emp_id = r.emp_id and e.status = 'active'
                                                          where r.room = p_room and r.emp_id <> v_emp and r.last_read_id >= v_mine));
  end if;
  return sbc.ok(jsonb_build_object(
    'theme', coalesce((select theme from sbc.chat_themes where room = p_room), 0),
    'typing', coalesce((select jsonb_agg(coalesce(e.nick_th, e.first_th, sbc.display_name(e)) order by t.at) from sbc.chat_typing t join sbc.employees e on e.emp_id = t.emp_id
                         where t.room = p_room and t.emp_id <> v_emp and t.at > now() - interval '6 seconds'), '[]'::jsonb),
    'seen', v_seen,
    'items', coalesce((select jsonb_agg(x order by (x->>'id')::bigint) from (
    select jsonb_build_object('id', m.id, 'kind', m.kind, 'meta', m.meta, 'sender', m.sender, 'name', sbc.display_name(e), 'nick_th', e.nick_th,
             'avatar', sbc.file_url(e.avatar_file, 96), 'body', m.body, 'at', m.created_at, 'me', m.sender = v_emp,
             'dept_id', e.dept_id, 'dept_code', (select d.code from sbc.departments d where d.id = e.dept_id),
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
