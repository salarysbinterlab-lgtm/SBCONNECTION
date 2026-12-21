-- =====================================================================
-- 097_notify_new_activities.sql — 🔔 แจ้งเตือนแบบ Deep-Link กดแล้วถึงหน้ากิจกรรมทันที (#0232)
--   1. อัปเดต api.adm_post_form_save ให้รองรับ notify_all = true → ส่งแจ้งเตือนทุกคนกดเข้าหน้าโหวตทันที
--   2. ส่งแจ้งเตือนรอบอัปเดตใหญ่ 1 ครั้งถึงพนักงานทุกคนที่ active (กระตุ้นให้กดเข้ามาลองทุกกิจกรรมใหม่!):
--      - โพสโหวตล่าสุดที่เปิดอยู่ (เช่น ผู้เข้าประกวดมิสเอสบี → กดแล้วเข้าหน้าโหวตเต็มจอทันที)
--      - แบบทดสอบ SB MBTI 32 ไทป์ & แดชบอร์ดดูเพื่อนร่วมไทป์
--      - เกมใหม่ SB UNO 4D โหมด 6 คน 6 สี + ระบบ 4D ครบทุกเกม
-- =====================================================================

-- 1) เพิ่มตัวเลือก notify_all ใน api.adm_post_form_save (แอดมินติ๊กส่งแจ้งเตือนชวนโหวตได้ทันที)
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
    select e.emp_id,
           '🗳️ ชวนร่วมโหวต: ' || v_ntitle,
           '🗳️ Vote now: ' || v_ntitle,
           'แตะที่นี่เพื่อเปิดดูรูปเต็มและกดโหวต/ให้คะแนนได้ทันที!',
           'Tap here to view full photos and cast your vote now!',
           'news', 'news', p_news_id::text
      from sbc.employees e
     where e.status = 'active';
  end if;

  return sbc.ok(jsonb_build_object('saved', true, 'news_id', p_news_id));
end $$;

-- 2) ส่งแจ้งเตือนรอบอัปเดตใหญ่ 1 ครั้งให้พนักงาน active ทุกคน (กดแจ้งเตือนแล้วพุ่งตรงเข้าหน้ากิจกรรมทันที!)
do $$
declare
  v_post_id    bigint;
  v_post_title text;
begin
  -- 2.1 โพสโหวตล่าสุดที่เปิดใช้งานอยู่ (ถ้ามี เช่น ผู้เข้าประกวดมิสเอสบี)
  select n.id, coalesce(nullif(pf.title, ''), n.title)
    into v_post_id, v_post_title
    from sbc.news n
    join sbc.post_forms pf on pf.news_id = n.id
   where n.status = 'active' and n.pinned = true and pf.enabled = true and not pf.closed
   order by n.publish_at desc nulls last, n.id desc
   limit 1;

  if v_post_id is not null and not exists (
    select 1 from sbc.notifications where ref_type = 'news' and ref_id = v_post_id::text and title like '🗳️ ร่วมโหวต:%'
  ) then
    insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    select e.emp_id,
           '🗳️ ร่วมโหวต: ' || v_post_title,
           '🗳️ Vote now: ' || v_post_title,
           'แตะเพื่อเปิดดูรูปเต็มและร่วมโหวต / ให้คะแนนดาวได้ทันที!',
           'Tap to open full photos and vote right away!',
           'news', 'news', v_post_id::text
      from sbc.employees e
     where e.status = 'active';
  end if;

  -- 2.2 กิจกรรมใหม่: แบบทดสอบบุคลิกภาพ SB MBTI 32 ไทป์ + การ์ดมาสคอต 3D
  if not exists (select 1 from sbc.notifications where ref_type = 'mbti' and ref_id = 'launch_v5') then
    insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    select e.emp_id,
           '🧠 ใหม่! ค้นหาตัวตน SB MBTI 32 ไทป์ + การ์ดมาสคอต 3D',
           '🧠 New! SB MBTI 32-Type Test + 3D Bunny Card',
           'ทำแบบทดสอบ 2 นาที รับการ์ดมาสคอตกระต่าย 3D ประจำตัว พร้อมเทียบความหายากใน SB Interlab แตะเริ่มเลย!',
           'Take the 2-min test to unlock your 3D Mascot Card & SB rarity badge!',
           'admin', 'mbti', 'launch_v5'
      from sbc.employees e
     where e.status = 'active';
  end if;

  -- 2.3 กิจกรรมใหม่: แดชบอร์ด MBTI ดูเพื่อนร่วมไทป์ในหน้าอันดับ
  if not exists (select 1 from sbc.notifications where ref_type = 'ranking_mbti' and ref_id = 'launch_v5') then
    insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    select e.emp_id,
           '✨ ใหม่! แดชบอร์ด MBTI ชาว SB — ดูซิใครไทป์เดียวกับเรา!',
           '✨ New! SB MBTI Teammates Board — Find your type twins!',
           'แตะเพื่อสำรวจสัดส่วน 4 กลุ่ม 16 ไทป์ และคลิกดูการ์ดเพื่อนร่วมแก๊งในบริษัทได้เลย!',
           'Tap to explore all 4 groups & 16 types across SB Interlab!',
           'rank', 'ranking_mbti', 'launch_v5'
      from sbc.employees e
     where e.status = 'active';
  end if;

  -- 2.4 เกมใหม่ & อัปเกรด 4D: SB UNO 4D โหมด 6 คน 6 สี + ระบบ 4D ครบทุกเกม
  if not exists (select 1 from sbc.notifications where ref_type = 'uno' and ref_id = 'launch_v5') then
    insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    select e.emp_id,
           '🃏 ใหม่! SB UNO 4D โหมด 6 คน 6 สี + อัปเกรด 4D ครบทุกเกม!',
           '🃏 New! SB UNO 4D (6-Player 6-Color) + 4D FX Across All Games!',
           'โต๊ะล้อมวง 4D เปลี่ยนสีตามไพ่ ชวนเพื่อนออนไลน์ พิมพ์แชท & ยิง Debuff สด แตะเข้าล็อบบี้เลย!',
           '4D color-reactive arena, invite online friends, live chat & debuffs — tap to play!',
           'system', 'uno', 'launch_v5'
      from sbc.employees e
     where e.status = 'active';
  end if;
end $$;

notify pgrst, 'reload schema';
