-- =====================================================================
-- 103_daily_routine_notify.sql — 🕛 ระบบแจ้งเตือนรูทีนประจำวันอัตโนมัติทุกวัน 00:00 น. (เวลาไทย)
--   1. 👏 อย่าลืมชื่นชมเพื่อน (วันละ N ครั้ง ตาม kudos.daily_limit = 2 รับเหรียญตราทุกวัน) → #/people
--   2. 🎡 หมุนวงล้อ & 🧠 ควิซรายวัน (ปรับข้อความอัตโนมัติตามเกมที่เปิดอยู่) → #/games
--   3. ☀️ เช็กอินรายวัน + Streak + Season Pass (+ ภารกิจรายวันถ้ามี) → #/home
--   4. 🔥 เติมไฟแชท & ดูแลน้องกระต่ายคู่หู → #/chat
--   การทำงาน:
--     · ผูกเข้ากับ sbc.notify_flush() (ทำงานทันทีหลังข้าม 00:00 น. Asia/Bangkok) + api.sys_housekeeping()
--     · สร้างเป็น Global (emp_id IS NULL) ประทับเวลา 00:00:00+07:00 ของวันนั้น (คนเข้าใหม่ก็เห็นทันที!)
--     · ลบแจ้งเตือนรูทีน (routine_*) ของวันเก่าออกอัตโนมัติทุกคืนเพื่อไม่ให้กล่องแจ้งเตือนรกสะสม
--     · แอดมินเปิด/ปิดได้ผ่านการตั้งค่า notify.daily_routine (level = 'admin')
-- =====================================================================

create table if not exists sbc.daily_routine_runs (
  day      date primary key,
  sent_at  timestamptz not null default now(),
  count    int not null default 0
);
revoke all on table sbc.daily_routine_runs from public, anon, authenticated;
grant all on table sbc.daily_routine_runs to service_role;

insert into sbc.settings(key, value, description, is_public, level)
values (
  'notify.daily_routine',
  '{"enabled":true,"checkin":true,"kudos":true,"games":true,"fire":true}'::jsonb,
  'แจ้งเตือนรูทีนประจำวันอัตโนมัติ 00:00 น. (เช็กอิน / ชื่นชมเพื่อน / วงล้อ-ควิซ / เติมไฟแชท)',
  false,
  'admin'
)
on conflict (key) do nothing;

-- ── ฟังก์ชันสร้างแจ้งเตือนรูทีนประจำวัน (ทำงานวันละ 1 ครั้งเมื่อขึ้นวันใหม่ 00:00 น. เวลาไทย) ──
create or replace function sbc.daily_routine_notify()
returns int language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare
  v_today      date := sbc.today_th();
  v_day_str    text := to_char(v_today, 'YYYY-MM-DD');
  v_midnight   timestamptz := (v_today::timestamp at time zone 'Asia/Bangkok');
  v_day_end    timestamptz := ((v_today + 1)::timestamp at time zone 'Asia/Bangkok');
  v_cfg        jsonb := coalesce(sbc.setting('notify.daily_routine', '{"enabled":true,"checkin":true,"kudos":true,"games":true,"fire":true}'::jsonb), '{}'::jsonb);
  v_kudos_lim  int := greatest(coalesce((sbc.setting('kudos.daily_limit', '2'::jsonb))::text::int, 2), 1);
  v_chk_pts    int := greatest(coalesce((sbc.setting('points.checkin', '1'::jsonb))::text::int, 1), 0);
  v_wheel_on   boolean := coalesce((sbc.setting('game.wheel', '{}'::jsonb)->>'enabled')::boolean, false);
  v_quiz_on    boolean := coalesce((sbc.setting('game.quiz', '{}'::jsonb)->>'enabled')::boolean, false);
  v_quiz_avail boolean := false;
  v_fire_on    boolean := coalesce((sbc.setting('fire.config', '{"enabled":true}'::jsonb)->>'enabled')::boolean, true);
  v_daily_mis  boolean := false;
  v_cnt        int := 0;
begin
  if coalesce((v_cfg->>'enabled')::boolean, true) is not true then return 0; end if;
  if exists (select 1 from sbc.daily_routine_runs where day = v_today) then return 0; end if;
  if not pg_try_advisory_xact_lock(hashtext('sbc.daily_routine:' || v_day_str)) then return 0; end if;

  insert into sbc.daily_routine_runs(day, count) values (v_today, 0) on conflict do nothing;
  if not found then return 0; end if;

  -- ล้างแจ้งเตือนรูทีนของวันเก่าก่อนสร้างชุดใหม่ของวันนี้ (กันกล่องแจ้งเตือนรกสะสม)
  delete from sbc.notifications
   where emp_id is null
     and ref_type like 'routine_%'
     and coalesce(ref_id, '') <> v_day_str;

  -- 1) 👏 รูทีนชื่นชมเพื่อน (วันละ 2 ครั้ง สะสมรับเหรียญตราทุกวัน)
  if coalesce((v_cfg->>'kudos')::boolean, true) then
    insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id, created_at)
    values (
      null,
      '👏 อย่าลืมชื่นชมเพื่อนวันนี้! (วันละ ' || v_kudos_lim || ' ครั้ง รับเหรียญตราทุกวัน)',
      '👏 Don’t forget to send Kudos today! (' || v_kudos_lim || '/day for medals)',
      'ส่งคำชื่นชมให้เพื่อนร่วมงานได้วันละ ' || v_kudos_lim || ' ครั้ง สะสมครบเกณฑ์รับเหรียญตราและอัปเวล Season Pass แตะเลือกเพื่อนเลย!',
      'Send up to ' || v_kudos_lim || ' kudos today to earn medals & Season Pass XP — tap to pick a teammate!',
      'kudos', 'routine_kudos', v_day_str, v_midnight
    );
    v_cnt := v_cnt + 1;
  end if;

  -- 2) 🎡 หมุนวงล้อ & 🧠 ตอบควิซรายวัน (เช็กว่าเปิดอยู่จริง)
  if coalesce((v_cfg->>'games')::boolean, true) then
    if v_quiz_on then
      select exists (
        select 1 from sbc.quiz_questions q
         where q.enabled
           and (
             (q.starts_at is null and q.ends_at is null and (q.day = v_today or q.day is null))
             or ((q.starts_at is null or q.starts_at < v_day_end) and (q.ends_at is null or q.ends_at > v_midnight))
           )
      ) into v_quiz_avail;
    end if;

    if v_wheel_on and v_quiz_avail then
      insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id, created_at)
      values (
        null,
        '🎡 หมุนวงล้อ & 🧠 ตอบควิซรายวัน รีเซ็ตสิทธิ์แล้ว!',
        '🎡 Lucky Wheel & 🧠 Daily Quiz are ready today!',
        'สิทธิ์หมุนวงล้อลุ้นรางวัลและคำถามควิซประจำวันเปิดแล้ว แตะเข้าไปเล่นเก็บแต้มวันนี้เลย!',
        'Your daily Lucky Wheel spin & Quiz questions are live — tap to play & earn points!',
        'system', 'routine_games', v_day_str, v_midnight
      );
      v_cnt := v_cnt + 1;
    elsif v_wheel_on then
      insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id, created_at)
      values (
        null,
        '🎡 วงล้อเสี่ยงโชครีเซ็ตสิทธิ์แล้ว! อย่าลืมมาหมุนวันนี้',
        '🎡 Lucky Wheel reset! Spin to win today',
        'สิทธิ์หมุนวงล้อประจำวันมาแล้ว แตะเข้าไปหมุนลุ้นแต้มและของรางวัลได้เลย!',
        'Your daily Lucky Wheel spin is ready — tap to spin and win!',
        'system', 'routine_games', v_day_str, v_midnight
      );
      v_cnt := v_cnt + 1;
    elsif v_quiz_avail then
      insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id, created_at)
      values (
        null,
        '🧠 ควิซรายวันเปิดให้ตอบแล้ว! เข้ามาตอบเก็บแต้มกัน',
        '🧠 Daily Quiz is live! Answer to earn points',
        'มีคำถามควิซประจำวันรอคุณอยู่ ตอบครบดูเฉลยสีเขียว/แดงพร้อมรับแต้มทันที แตะเล่นเลย!',
        'Today’s Quiz is open — answer to earn points and see the instant review!',
        'system', 'routine_games', v_day_str, v_midnight
      );
      v_cnt := v_cnt + 1;
    end if;
  end if;

  -- 3) 🔥 เติมไฟแชท & ดูแลน้องกระต่ายคู่หู
  if coalesce((v_cfg->>'fire')::boolean, true) and v_fire_on then
    insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id, created_at)
    values (
      null,
      '🔥 อย่าลืมเติมไฟแชท & ดูแลน้องกระต่ายคู่หูวันนี้!',
      '🔥 Keep your Chat Fire & Bunny Buddy alive today!',
      'ส่งข้อความทักทายคู่หูเพื่อเติมไฟประจำวัน รักษาสถิติไฟแชทและดูแลน้องกระต่ายไม่ให้ไฟดับ แตะเปิดแชทเลย!',
      'Send a quick chat to keep your Fire Streak & Bunny Buddy going strong!',
      'system', 'routine_fire', v_day_str, v_midnight
    );
    v_cnt := v_cnt + 1;
  end if;

  -- 4) ☀️ เช็กอินรายวัน + Streak + Season Pass (+ ภารกิจรายวันถ้ามี)
  if coalesce((v_cfg->>'checkin')::boolean, true) then
    select exists (
      select 1 from sbc.missions m
       where m.status = 'active' and m.period = 'daily'
         and (m.start_at is null or m.start_at <= v_day_end)
         and (m.end_at is null or m.end_at > v_midnight)
    ) into v_daily_mis;

    insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id, created_at)
    values (
      null,
      '☀️ เริ่มวันใหม่! อย่าลืมเช็กอินรับ +' || v_chk_pts || ' แต้ม & เก็บ Streak',
      '☀️ New day! Check in for +' || v_chk_pts || ' pt & keep your Streak',
      'รูทีนประจำวันรีเซ็ตแล้ว! เช็กอินหน้าแรก' || case when v_daily_mis then ' ทำภารกิจรายวัน' else '' end || ' และอัปเวล SB Season Pass วันนี้ แตะไปหน้าแรกเลย!',
      'Daily routine reset! Check in on Home' || case when v_daily_mis then ', complete daily missions,' else '' end || ' and level up your SB Season Pass!',
      'system', 'routine_checkin', v_day_str, v_midnight
    );
    v_cnt := v_cnt + 1;
  end if;

  update sbc.daily_routine_runs set count = v_cnt, sent_at = now() where day = v_today;
  return v_cnt;
end $$;

-- ── ผูกเข้ากับ sbc.notify_flush() — เรียกอัตโนมัติทุก ping / เปิดแจ้งเตือน / housekeeping ──
create or replace function sbc.notify_flush()
returns int language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare n int := 0; b record;
begin
  -- ตรวจรูทีนประจำวัน 00:00 น. (O(1) index lookup ถ้าวันนี้ส่งแล้วจะข้ามทันที)
  if not exists (select 1 from sbc.daily_routine_runs where day = sbc.today_th()) then
    n := n + sbc.daily_routine_notify();
  end if;

  if not exists (select 1 from sbc.notify_batches where sent_at is null and cancelled_at is null and send_at <= now())
     and not exists (select 1 from sbc.feed_broadcasts where sent_at is null and due_at <= now()) then return n; end if;
  if not pg_try_advisory_xact_lock(hashtext('sbc.notify_flush')) then return n; end if;
  for b in select id from sbc.notify_batches where sent_at is null and cancelled_at is null and send_at <= now() order by send_at limit 20 loop
    perform sbc.notify_deliver(b.id); n := n + 1;
  end loop;
  for b in select ref_type, ref_id from sbc.feed_broadcasts where sent_at is null and due_at <= now() order by due_at limit 20 loop
    perform sbc.feed_broadcast_send(b.ref_type, b.ref_id); n := n + 1;
  end loop;
  return n;
end $$;

-- ── ผูกเข้ากับ api.sys_housekeeping() ด้วย (Apps Script เรียกทุกชั่วโมงแม้ไม่มีคนออนไลน์ตอน 00:00 น.) ──
create or replace function api.sys_housekeeping()
returns jsonb language plpgsql security definer set search_path = pg_catalog, sbc as $$
declare a int; b int; c int; d int; e int; f int;
begin
  f := sbc.notify_flush();
  delete from sbc.api_requests   where at < now() - interval '7 days';  get diagnostics a = row_count;
  delete from sbc.sessions       where coalesce(revoked_at, expires_at) < now() - interval '30 days'; get diagnostics b = row_count;
  delete from sbc.login_attempts where at < now() - interval '90 days'; get diagnostics c = row_count;
  delete from sbc.notifications n where n.emp_id is not null and n.created_at < now() - interval '180 days'
     and exists (select 1 from sbc.notification_reads r where r.notification_id = n.id and r.emp_id = n.emp_id);
  get diagnostics d = row_count;
  delete from sbc.notifications n where n.emp_id is null and n.created_at < now() - interval '180 days';
  get diagnostics e = row_count;
  delete from sbc.daily_routine_runs where day < sbc.today_th() - 60;
  return sbc.ok(jsonb_build_object('flushed', f, 'api_requests', a, 'sessions', b, 'login_attempts', c, 'notifications_read_old', d, 'broadcast_old', e));
end $$;

-- สร้างแจ้งเตือนรูทีนของวันนี้ทันที 1 ชุด (และวันถัดไปจะทำงานอัตโนมัติทุกวันเวลา 00:00 น. เวลาไทย)
select sbc.daily_routine_notify();

insert into sbc.migrations(name) values ('103_daily_routine_notify') on conflict do nothing;
notify pgrst, 'reload schema';
