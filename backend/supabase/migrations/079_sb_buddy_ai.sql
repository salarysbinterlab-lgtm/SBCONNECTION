-- =====================================================================
-- 079_sb_buddy_ai.sql — V3.5 Phase 5:
--   น้อง SB Buddy (Top Nav Bar → Drawer ขวา) + AI ช่วยร่างโพส/ข่าวฝั่งแอดมิน
--   · แชทฝั่ง User คืนเฉพาะวันนี้ (day_th = sbc.today_th()) → รีเซ็ตสะอาดทุกวันหลัง 00:00 น.
--   · เก็บคำถาม-คำตอบทั้งหมดไว้ใน sbc.buddy_qa_log + คลังความรู้ sbc.buddy_kb เพื่อให้แอดมินวิเคราะห์และสอนให้เก่งขึ้น
--   · GEMINI_API_KEY อยู่เฉพาะใน Apps Script Script Properties เท่านั้น (ไม่หลุดออกหน้าเว็บ/GitHub)
-- =====================================================================

create table if not exists sbc.buddy_qa_log (
  id          bigint generated always as identity primary key,
  emp_id      text   not null references sbc.employees(emp_id) on delete cascade,
  question    text   not null,
  answer      text   not null,
  source      text   not null default 'ai',          -- ai | kb | fallback
  helpful     boolean,                                -- true=👍, false=👎, null=ยังไม่กด
  day_th      date   not null default sbc.today_th(),
  created_at  timestamptz not null default now()
);
create index if not exists buddy_qa_emp_day_idx on sbc.buddy_qa_log (emp_id, day_th, id);
create index if not exists buddy_qa_created_idx on sbc.buddy_qa_log (created_at desc);

create table if not exists sbc.buddy_kb (
  id          bigint generated always as identity primary key,
  keywords    text   not null default '',
  question    text   not null,
  answer      text   not null,
  hits        int    not null default 0,
  active      boolean not null default true,
  created_by  text,
  updated_at  timestamptz not null default now()
);

-- คลังความรู้ตั้งต้นของ SB CARE (ใช้งานได้ทันทีแม้ยังไม่ใส่ GEMINI_API_KEY)
insert into sbc.buddy_kb (keywords, question, answer, created_by)
select k, q, a, 'system' from (values
  ('แต้ม เช็คอิน ภารกิจ ข่าว', 'สะสมแต้มใน SB CARE ได้จากอะไรบ้าง?',
   'คุณสามารถสะสมแต้มได้จาก: 1) เช็คอินหน้าแรกทุกวัน 2) อ่านข่าวสารครบ 20 วินาที 3) ทำภารกิจให้แอดมินอนุมัติ 4) สแกน QR เช็คอินงานอบรม/กิจกรรมผ่านบัตรพนักงาน 5) เล่นวงล้อ ควิซ และ SB Season Pass ครับ', 'system'),
  ('บัตรพนักงาน สแกน qr อบรม', 'สแกน QR เช็คอินอบรมหรือกิจกรรมบริษัทตรงไหน?',
   'กดที่รูปโปรไฟล์ของคุณ → เลื่อนลงมาที่ "บัตรพนักงาน" → กดปุ่ม "📷 สแกน QR อบรม / เข้างาน" แล้วอนุญาตกล้อง (หรือกรอกรหัสกิจกรรมใต้ QR) เพื่อรับแต้มทันทีครับ', 'system'),
  ('season pass เวล ของแต่ง ฉายา กรอบ', 'SB Season Pass อัปเลเวลยังไง?',
   'ทุกกิจกรรมที่ทำในแอป (เช็คอิน, อ่านข่าว, ภารกิจ, ชื่นชม, QR, ควิซ, วงล้อ) ทุกๆ 3 กิจกรรมจะอัป 1 เลเวล (สูงสุด Lv.100) เลเวลธรรมดาได้ +1 แต้ม และทุกเลเวล 10 จะปลดล็อกฉายาใต้ชื่อ ชื่อสีไล่เฉด หรือกรอบโปรไฟล์ลิมิเต็ดครับ', 'system'),
  ('รหัสผ่าน ลืมรหัส เปลี่ยนรหัส อีเมล', 'ลืมรหัสผ่านหรืออยากเปลี่ยนรหัสทำยังไง?',
   'ถ้าผูกอีเมลไว้แล้วสามารถกด "ลืมรหัสผ่าน" ที่หน้าเข้าสู่ระบบเพื่อรับรหัสทางอีเมลได้ทันที หรือติดต่อแอดมินให้ออกรหัสชั่วคราว 1 คลิกให้ครับ', 'system')
) v(k, q, a, c)
where not exists (select 1 from sbc.buddy_kb);

-- ── 1) ผู้ใช้: ดึงแชทของวันนี้เท่านั้น (หลัง 00:00 น. เวลาไทยจะเริ่มวันใหม่สะอาดอัตโนมัติ) ──
create or replace function api.buddy_today(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_today date := sbc.today_th();
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object(
    'day', v_today,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id, 'q', l.question, 'a', l.answer, 'source', l.source, 'helpful', l.helpful, 'at', l.created_at
      ) order by l.id asc)
        from sbc.buddy_qa_log l
       where l.emp_id = v_emp and l.day_th = v_today
    ), '[]'::jsonb)
  ));
end $$;

-- ── 2) ผู้ใช้: กดให้คะแนนคำตอบ 👍/👎 เพื่อสอนให้น้อง SB Buddy เก่งขึ้น ───────────────────
create or replace function api.buddy_feedback(p_token text, p_id bigint, p_helpful boolean)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  update sbc.buddy_qa_log set helpful = p_helpful where id = p_id and emp_id = v_emp;
  return sbc.ok();
end $$;

-- ── 3) ระบบ (Apps Script เรียกด้วย secret key): ดึงบริบทบริษัท + KB + Q&A เก่าที่เคยได้ 👍 ──
create or replace function api.sys_buddy_context(p_q text default '')
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
begin
  return sbc.ok(jsonb_build_object(
    'kb', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'keywords', keywords, 'q', question, 'a', answer) order by hits desc, id asc)
        from (select id, keywords, question, answer, hits from sbc.buddy_kb where active order by hits desc, id asc limit 30) t
    ), '[]'::jsonb),
    'learned', coalesce((
      select jsonb_agg(jsonb_build_object('q', question, 'a', answer) order by id desc)
        from (select id, question, answer from sbc.buddy_qa_log where helpful is true order by id desc limit 15) t
    ), '[]'::jsonb),
    'docs', coalesce((
      select jsonb_agg(jsonb_build_object('title', title, 'cat', category) order by id desc)
        from (select id, title, category from sbc.documents where status = 'active' order by id desc limit 15) t
    ), '[]'::jsonb)
  ));
end $$;

create or replace function api.sys_buddy_log(p_emp text, p_q text, p_a text, p_source text default 'ai', p_kb_id bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_id bigint;
begin
  insert into sbc.buddy_qa_log(emp_id, question, answer, source, day_th)
  values (p_emp, left(btrim(coalesce(p_q, '')), 500), left(btrim(coalesce(p_a, '')), 2000),
          coalesce(nullif(p_source, ''), 'ai'), sbc.today_th())
  returning id into v_id;
  if p_kb_id is not null then
    update sbc.buddy_kb set hits = hits + 1 where id = p_kb_id;
  end if;
  return sbc.ok(jsonb_build_object('id', v_id));
end $$;

-- ── 4) แอดมิน: ดูประวัติคำถาม-คำตอบเพื่อวิเคราะห์ + จัดการคลังความรู้ SB Buddy ──────────
create or replace function api.adm_buddy_logs(p_token text, p_limit int default 60)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_adm text;
begin
  v_adm := sbc.admin_emp(p_token, 'news.manage');
  return sbc.ok(jsonb_build_object(
    'logs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id, 'emp_id', l.emp_id, 'name', sbc.display_name(e), 'q', l.question, 'a', l.answer,
        'source', l.source, 'helpful', l.helpful, 'day', l.day_th, 'at', l.created_at
      ) order by l.id desc)
        from (select * from sbc.buddy_qa_log order by id desc limit least(greatest(coalesce(p_limit, 60), 1), 200)) l
        join sbc.employees e on e.emp_id = l.emp_id
    ), '[]'::jsonb),
    'kb', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', k.id, 'keywords', k.keywords, 'question', k.question, 'answer', k.answer, 'hits', k.hits, 'active', k.active
      ) order by k.hits desc, k.id desc)
        from sbc.buddy_kb k
    ), '[]'::jsonb)
  ));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_buddy_kb_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; v_id bigint := nullif(p_data->>'id', '')::bigint;
        v_q text := left(btrim(coalesce(p_data->>'question', '')), 300);
        v_a text := left(btrim(coalesce(p_data->>'answer', '')), 2000);
        v_k text := left(btrim(coalesce(p_data->>'keywords', '')), 300);
begin
  v_adm := sbc.admin_emp(p_token, 'news.manage');
  if v_q = '' or v_a = '' then return sbc.err('E_INVALID'); end if;
  if v_id is null then
    insert into sbc.buddy_kb(keywords, question, answer, active, created_by)
    values (v_k, v_q, v_a, coalesce((p_data->>'active')::boolean, true), v_adm)
    returning id into v_id;
  else
    update sbc.buddy_kb set keywords = v_k, question = v_q, answer = v_a,
      active = coalesce((p_data->>'active')::boolean, active), updated_at = now()
     where id = v_id;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
  end if;
  return sbc.ok(jsonb_build_object('id', v_id));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_buddy_kb_delete(p_token text, p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_adm text;
begin
  v_adm := sbc.admin_emp(p_token, 'news.manage');
  delete from sbc.buddy_kb where id = p_id;
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

insert into sbc.migrations(name) values ('079_sb_buddy_ai') on conflict do nothing;
notify pgrst, 'reload schema';
