-- =====================================================================
-- 100_global_notifications.sql — 🔔 แจ้งเตือนแบบ Global (emp_id IS NULL)
--   ให้พนักงานเข้าใหม่ครั้งแรก และคนที่ยังไม่อ่าน เห็นแจ้งเตือนอัปเดตที่ผ่านมาทั้งหมดครบ 100%
--   1. ปรับ sbc.badges(p_emp) เอาเงื่อนไขตัด 30 วันออก → เลขแดงกระดิ่งตรงกับรายการยังไม่อ่านทุกอัน
--   2. ปรับ api.notifications รองรับสูงสุด 200 รายการ
--   3. ปรับ api.adm_post_form_save (notify_all = true) ให้บันทึกเป็น Global (emp_id IS NULL) 1 แถว
--   4. ย้ายแจ้งเตือนรอบอัปเดตจาก 097 (โพสโหวต / MBTI / แดชบอร์ด MBTI / UNO 4D) จากรายคนเป็น Global
--      พร้อมโอนประวัติ notification_reads ของคนที่อ่านไปแล้ว (ไม่เด้งซ้ำคนเก่า · คนใหม่เห็นครบ!)
--   5. เพิ่มแจ้งเตือนอัปเดตล่าสุดแบบ Global: ควิซรายวัน V2 3D + น้อง SB Buddy ลบประวัติ Q&A
-- =====================================================================

-- ── 1) sbc.badges: นับแจ้งเตือนที่ยังไม่อ่านครบทุกอัน (รวมประกาศ Global ทั้งหมดโดยไม่ตัด 30 วัน) ──
create or replace function sbc.badges(p_emp text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object(
    'notifications', (select count(*) from sbc.notifications n
                       where (n.emp_id = p_emp or n.emp_id is null)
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

-- ── 2) api.notifications: เพิ่มเพดานโหลดเป็นสูงสุด 200 รายการ เพื่อไม่ตกหล่นประกาศเก่า ────────
create or replace function api.notifications(p_token text, p_limit integer default 50)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  perform sbc.notify_flush();
  perform sbc.notify_mute_apply(v_emp);
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', n.id, 'title', n.title, 'title_en', n.title_en, 'body', n.body, 'body_en', n.body_en,
             'kind', n.kind, 'ref_type', n.ref_type, 'ref_id', n.ref_id, 'created_at', n.created_at,
             'read', exists(select 1 from sbc.notification_reads r where r.emp_id = v_emp and r.notification_id = n.id)) x
      from sbc.notifications n
     where n.emp_id = v_emp or n.emp_id is null
     order by n.id desc limit least(greatest(coalesce(p_limit, 50), 1), 200)) t), '[]'::jsonb)));
end $$;

-- ── 3) api.adm_post_form_save: เมื่อติ๊ก notify_all ส่งเป็น Global (emp_id IS NULL) 1 แถว ──────
create or replace function api.adm_post_form_save(p_token text, p_news_id bigint, p_form jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp    text;
  v_mode   text;
  v_maxp   int;
  v_title  text;
  v_ntitle text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.has_perm(v_emp, 'news.manage') then return sbc.err('E_FORBIDDEN'); end if;

  v_mode := coalesce(nullif(btrim(p_form->>'mode'), ''), 'vote');
  if v_mode not in ('vote', 'rating', 'form') then v_mode := 'vote'; end if;
  v_maxp := greatest(1, least(10, coalesce((p_form->>'max_pick')::int, 1)));
  v_title := coalesce(p_form->>'title', '');

  insert into sbc.post_forms (news_id, enabled, title, mode, max_pick, show_results, closed, items, updated_at)
  values (
    p_news_id,
    coalesce((p_form->>'enabled')::boolean, false),
    v_title,
    v_mode,
    v_maxp,
    coalesce((p_form->>'show_results')::boolean, true),
    coalesce((p_form->>'closed')::boolean, false),
    coalesce(p_form->'items', '[]'::jsonb),
    now()
  )
  on conflict (news_id) do update set
    enabled      = excluded.enabled,
    title        = excluded.title,
    mode         = excluded.mode,
    max_pick     = excluded.max_pick,
    show_results = excluded.show_results,
    closed       = excluded.closed,
    items        = excluded.items,
    updated_at   = now();

  if coalesce((p_form->>'notify_all')::boolean, false) and coalesce((p_form->>'enabled')::boolean, false) then
    select coalesce(nullif(v_title, ''), title, 'กิจกรรมร่วมโหวต') into v_ntitle from sbc.news where id = p_news_id;
    insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    values (
      null,
      '🗳️ ชวนร่วมโหวต: ' || v_ntitle,
      '🗳️ Vote now: ' || v_ntitle,
      'แตะที่นี่เพื่อเปิดดูรูปเต็มและกดโหวต/ให้คะแนนได้ทันที!',
      'Tap here to view full photos and cast your vote now!',
      'news', 'news', p_news_id::text
    );
  end if;

  return sbc.ok(jsonb_build_object('saved', true, 'news_id', p_news_id));
end $$;

-- ── 4) แปลงแจ้งเตือนอัปเดต/โหวตที่เคยสร้างแยกรายคนจาก 097 ให้เป็น Global (emp_id IS NULL) ────
--    พร้อมโอน notification_reads ของคนที่เคยกดอ่านแล้ว ไม่ให้เด้งซ้ำ และพนักงานใหม่เห็นครบทั้งหมด!
do $$
declare
  g     record;
  v_gid bigint;
begin
  -- 4.1 กลุ่มแจ้งเตือน launch_v5 และโพสโหวตที่สร้างแบบรายคน
  for g in
    select ref_type, ref_id, title,
           min(title_en) as title_en, min(body) as body, min(body_en) as body_en,
           min(kind) as kind, min(created_at) as created_at
      from sbc.notifications
     where emp_id is not null
       and (
         (ref_id = 'launch_v5' and ref_type in ('mbti', 'ranking_mbti', 'uno'))
         or (ref_type = 'news' and (title like '🗳️ ร่วมโหวต:%' or title like '🗳️ ชวนร่วมโหวต:%'))
       )
     group by ref_type, ref_id, title
  loop
    select id into v_gid
      from sbc.notifications
     where emp_id is null
       and ref_type is not distinct from g.ref_type
       and ref_id   is not distinct from g.ref_id
       and title = g.title
     limit 1;

    if v_gid is null then
      insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id, created_at)
      values (null, g.title, g.title_en, g.body, g.body_en, g.kind, g.ref_type, g.ref_id, g.created_at)
      returning id into v_gid;
    end if;

    -- โอนสถานะ "อ่านแล้ว" ของคนที่อ่านรายการเดิมไปแล้วมาผูกกับแถว Global
    insert into sbc.notification_reads (emp_id, notification_id, at)
    select distinct r.emp_id, v_gid, max(r.at)
      from sbc.notification_reads r
      join sbc.notifications n on n.id = r.notification_id
     where n.emp_id is not null
       and n.ref_type is not distinct from g.ref_type
       and n.ref_id   is not distinct from g.ref_id
       and n.title = g.title
     group by r.emp_id
    on conflict do nothing;

    -- ลบแถวซ้ำแบบรายคน (notification_reads ที่ผูกกับแถวเดิมจะ cascade ออกเอง)
    delete from sbc.notifications
     where emp_id is not null
       and ref_type is not distinct from g.ref_type
       and ref_id   is not distinct from g.ref_id
       and title = g.title;
  end loop;

  -- 4.2 ประกันว่ามีแจ้งเตือนอัปเดตใหญ่แบบ Global ครบทุกกิจกรรม (รวมของใหม่ล่าสุด v5.1)
  if not exists (select 1 from sbc.notifications where emp_id is null and ref_type = 'mbti' and ref_id = 'launch_v5') then
    insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    values (
      null,
      '🧠 ใหม่! ค้นหาตัวตน SB MBTI 32 ไทป์ + การ์ดมาสคอต 3D',
      '🧠 New! SB MBTI 32-Type Test + 3D Bunny Card',
      'ทำแบบทดสอบ 2 นาที รับการ์ดมาสคอตกระต่าย 3D ประจำตัว พร้อมเทียบความหายากใน SB Interlab แตะเริ่มเลย!',
      'Take the 2-min test to unlock your 3D Mascot Card & SB rarity badge!',
      'admin', 'mbti', 'launch_v5'
    );
  end if;

  if not exists (select 1 from sbc.notifications where emp_id is null and ref_type = 'ranking_mbti' and ref_id = 'launch_v5') then
    insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    values (
      null,
      '✨ ใหม่! แดชบอร์ด MBTI ชาว SB — ดูซิใครไทป์เดียวกับเรา!',
      '✨ New! SB MBTI Teammates Board — Find your type twins!',
      'แตะเพื่อสำรวจสัดส่วน 4 กลุ่ม 16 ไทป์ และคลิกดูการ์ดเพื่อนร่วมแก๊งในบริษัทได้เลย!',
      'Tap to explore all 4 groups & 16 types across SB Interlab!',
      'rank', 'ranking_mbti', 'launch_v5'
    );
  end if;

  if not exists (select 1 from sbc.notifications where emp_id is null and ref_type = 'uno' and ref_id = 'launch_v5') then
    insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    values (
      null,
      '🃏 ใหม่! SB UNO 4D โหมด 6 คน 6 สี + อัปเกรด 4D ครบทุกเกม!',
      '🃏 New! SB UNO 4D (6-Player 6-Color) + 4D FX Across All Games!',
      'โต๊ะล้อมวง 4D เปลี่ยนสีตามไพ่ ชวนเพื่อนออนไลน์ พิมพ์แชท & ยิง Debuff สด แตะเข้าล็อบบี้เลย!',
      '4D color-reactive arena, invite online friends, live chat & debuffs — tap to play!',
      'system', 'uno', 'launch_v5'
    );
  end if;

  -- 4.3 อัปเดตใหม่ v5.1: ควิซรายวัน V2 3D
  if not exists (select 1 from sbc.notifications where emp_id is null and ref_type = 'quiz' and ref_id = 'launch_v51') then
    insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    values (
      null,
      '🧠 ใหม่! ควิซรายวัน V2 3D — ตอบเก็บแต้มพร้อมเฉลยสีเขียว/แดง',
      '🧠 New! Daily Quiz V2 3D — Earn points with instant answer review',
      'โฉมใหม่ 3D มาสคอต SB! ตอบคำถามเก็บแต้ม (ตอบได้ครั้งเดียวต่อข้อ) พร้อมเฉลยถูก/ผิดครบตอนท้าย แตะไปลองเล่นเลย!',
      'Brand-new 3D Quiz! Answer once per question and see green/red answer review at the end!',
      'system', 'quiz', 'launch_v51'
    );
  end if;

  -- 4.4 อัปเดตใหม่ v5.1: น้อง SB Buddy ลบประวัติ Q&A ได้ทั้งคำถามและคำตอบ
  if not exists (select 1 from sbc.notifications where emp_id is null and ref_type = 'buddy' and ref_id = 'launch_v51') then
    insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    values (
      null,
      '🐰 อัปเกรด! น้อง SB Buddy ลบประวัติ Q&A ได้ทั้งคำถามและคำตอบแล้ว',
      '🐰 Updated! SB Buddy now lets you delete Q&A chat history anytime',
      'ถามตอบกับน้อง SB Buddy ได้อิสระ ลบทีละคู่ Q&A หรือกดล้างแชทวันนี้ทั้งหมดได้ทันที แตะเพื่อคุยกับน้องเลย!',
      'Chat freely with SB Buddy and delete individual Q&A pairs or clear today’s chat anytime!',
      'system', 'buddy', 'launch_v51'
    );
  end if;
end $$;

insert into sbc.migrations(name) values ('100_global_notifications') on conflict do nothing;
notify pgrst, 'reload schema';
