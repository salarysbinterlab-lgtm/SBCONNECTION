-- =====================================================================
-- 104_complete_notifications.sql — 🔔 ปิดจ๊อบระบบแจ้งเตือนครบ 100% ทุกการเคลื่อนไหว + เลขแดงเมนูแอดมิน
--   1. 📦 สต็อกของรางวัล (Trigger sbc.rewards): ใกล้หมด (<=3) / หมดสต็อก (=0) / เติมสต็อกกลับมาใหม่ (0 → >0)
--   2. 🛡️ แจ้งเตือนแอดมินเรียลไทม์ (Triggers): ภารกิจใหม่รอตรวจ · แลกรางวัลใหม่ · ใบเซอร์ใหม่ · Co-op รอตรวจ
--   3. 🤝 ภารกิจทีม Co-op (Trigger sbc.coop_quests): เปิดเควสต์ทีมใหม่ + ครบเป้าแจกโบนัสแล้ว
--   4. 🎂 วันเกิดเพื่อนร่วมงานวันนี้ (เพิ่มใน sbc.daily_routine_notify() รอบ 00:00 น.)
--   5. 💌 Kudos Drop เปิดกล่อง 16:30 น. (sbc.kudos_drop_notify() ผูกใน sbc.notify_flush())
--   6. 🔴 api.adm_badges(p_token): ตัวเลขแจ้งเตือนงานค้างบนทุกไอคอนเมนูฝั่ง Admin Sidebar
-- =====================================================================

-- ── 1) 📦 Trigger สต็อกของรางวัล: ใกล้หมด (1..3) / หมดสต็อก (0) / เติมสต็อกใหม่ (0 → >0) ──
create or replace function sbc.trg_reward_stock_notify()
returns trigger language plpgsql security definer set search_path = pg_catalog, sbc as $$
begin
  -- 1.1 สินค้าหมดสต็อก (ลดจาก >0 เป็น 0)
  if old.stock > 0 and new.stock = 0 and new.status = 'active' then
    -- แจ้งแอดมินผู้ดูแลของรางวัลให้รีบเติมสต็อก
    insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    select distinct e.emp_id,
           '📦 สินค้าหมดสต็อก: ' || new.name,
           '📦 Out of stock: ' || coalesce(new.name_en, new.name),
           'ของรางวัลชิ้นนี้ถูกแลกหมดแล้ว (0 ชิ้น) แตะเพื่อเข้าไปเติมสต็อกในหลังบ้าน',
           'This reward is now out of stock (0 left) — tap to restock in Admin',
           'redeem', 'reward_admin', new.id::text
      from sbc.employees e
      join sbc.role_perms rp on rp.role = e.role and rp.perm = 'rewards.manage'
     where e.status = 'active';

    -- แจ้งพนักงานที่กด Wishlist ไว้
    insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    select w.emp_id,
           '📦 ของรางวัลที่อยากได้หมดชั่วคราว: ' || new.name,
           '📦 Wishlist item out of stock: ' || coalesce(new.name_en, new.name),
           'ตอนนี้สินค้าหมดสต็อกแล้ว เมื่อแอดมินเติมของระบบจะแจ้งเตือนให้ทราบทันที',
           'Currently out of stock — we will notify you as soon as it is restocked!',
           'redeem', 'reward', new.id::text
      from sbc.wishlist w
      join sbc.employees e on e.emp_id = w.emp_id and e.status = 'active'
     where w.reward_id = new.id;

  -- 1.2 สินค้าใกล้หมดสต็อก (ลดจาก >3 เหลือ 1..3 ชิ้น)
  elsif old.stock > 3 and new.stock between 1 and 3 and new.status = 'active' then
    insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    select distinct e.emp_id,
           '⚠️ สินค้าใกล้หมด (เหลือ ' || new.stock || ' ชิ้น): ' || new.name,
           '⚠️ Low stock (' || new.stock || ' left): ' || coalesce(new.name_en, new.name),
           'สต็อกเหลือน้อยแล้ว แตะตรวจสอบหรือเติมสต็อกเพิ่มในหลังบ้าน',
           'Stock is running low — tap to manage in Admin',
           'redeem', 'reward_admin', new.id::text
      from sbc.employees e
      join sbc.role_perms rp on rp.role = e.role and rp.perm = 'rewards.manage'
     where e.status = 'active';

    insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    select w.emp_id,
           '⚡ รีบเลย! ' || new.name || ' เหลือแค่ ' || new.stock || ' ชิ้นแล้ว',
           '⚡ Hurry! Only ' || new.stock || ' left: ' || coalesce(new.name_en, new.name),
           'ของรางวัลใน Wishlist ของคุณใกล้หมดแล้ว (' || new.cost || ' แต้ม) แตะไปแลกเลย!',
           'Your wishlist reward is almost gone (' || new.cost || ' pts) — tap to redeem!',
           'redeem', 'reward', new.id::text
      from sbc.wishlist w
      join sbc.employees e on e.emp_id = w.emp_id and e.status = 'active'
     where w.reward_id = new.id;

  -- 1.3 เติมสต็อกกลับมาใหม่ (เพิ่มจาก 0 เป็น >0 และเปิดใช้งาน)
  elsif old.stock = 0 and new.stock > 0 and new.status = 'active' then
    insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    values (
      null,
      '🎉 เติมสต็อกแล้ว! ' || new.name || ' กลับมาให้แลกแล้ว',
      '🎉 Back in stock! ' || coalesce(new.name_en, new.name),
      'มีของเข้าใหม่ ' || new.stock || ' ชิ้น · ใช้ ' || new.cost || ' แต้ม แตะไปแลกเลย!',
      new.stock || ' available · ' || new.cost || ' pts — tap to redeem now!',
      'redeem', 'reward_new', new.id::text
    );
  end if;
  return new;
end $$;

drop trigger if exists reward_stock_notify_trg on sbc.rewards;
create trigger reward_stock_notify_trg
  after update of stock, status on sbc.rewards
  for each row execute function sbc.trg_reward_stock_notify();

-- ── 2) 🛡️ Triggers แจ้งเตือนแอดมินเรียลไทม์เมื่อมีรายการใหม่รอตรวจ ──────────────────────
-- 2.1 พนักงานส่งภารกิจใหม่ (pending) → แจ้งแอดมิน missions.review
create or replace function sbc.trg_submission_admin_notify()
returns trigger language plpgsql security definer set search_path = pg_catalog, sbc as $$
declare v_title text; v_name text;
begin
  if new.status <> 'pending' then return new; end if;
  select title into v_title from sbc.missions where id = new.mission_id;
  select sbc.display_name(e) into v_name from sbc.employees e where e.emp_id = new.emp_id;
  insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
  select distinct e.emp_id,
         '🎯 มีภารกิจรอตรวจ: ' || coalesce(v_title, 'ภารกิจ'),
         '🎯 Mission pending review: ' || coalesce(v_title, 'Mission'),
         'ส่งโดย ' || coalesce(v_name, new.emp_id) || ' · แตะเพื่อเข้าไปตรวจและอนุมัติ',
         'Submitted by ' || coalesce(v_name, new.emp_id) || ' · tap to review',
         'mission', 'submission_admin', new.id::text
    from sbc.employees e
    join sbc.role_perms rp on rp.role = e.role and rp.perm = 'missions.review'
   where e.status = 'active' and e.emp_id <> new.emp_id;
  return new;
end $$;

drop trigger if exists submission_admin_notify_trg on sbc.mission_submissions;
create trigger submission_admin_notify_trg
  after insert on sbc.mission_submissions
  for each row execute function sbc.trg_submission_admin_notify();

-- 2.2 พนักงานกดแลกของรางวัลใหม่ (pending) → แจ้งแอดมิน redemptions.manage
create or replace function sbc.trg_redemption_admin_notify()
returns trigger language plpgsql security definer set search_path = pg_catalog, sbc as $$
declare v_rw text; v_name text;
begin
  if new.status <> 'pending' then return new; end if;
  select name into v_rw from sbc.rewards where id = new.reward_id;
  select sbc.display_name(e) into v_name from sbc.employees e where e.emp_id = new.emp_id;
  insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
  select distinct e.emp_id,
         '🎁 มีรายการแลกของรางวัลใหม่: ' || coalesce(v_rw, 'ของรางวัล'),
         '🎁 New reward redemption: ' || coalesce(v_rw, 'Reward'),
         'โดย ' || coalesce(v_name, new.emp_id) || ' (' || new.cost || ' แต้ม) · แตะเพื่อจัดการ',
         'By ' || coalesce(v_name, new.emp_id) || ' (' || new.cost || ' pts) · tap to manage',
         'redeem', 'redemption_admin', new.id::text
    from sbc.employees e
    join sbc.role_perms rp on rp.role = e.role and rp.perm = 'redemptions.manage'
   where e.status = 'active' and e.emp_id <> new.emp_id;
  return new;
end $$;

drop trigger if exists redemption_admin_notify_trg on sbc.redemptions;
create trigger redemption_admin_notify_trg
  after insert on sbc.redemptions
  for each row execute function sbc.trg_redemption_admin_notify();

-- 2.3 พนักงานแนบใบเซอร์อบรมใหม่ (pending) → แจ้งแอดมิน hr.manage
create or replace function sbc.trg_cert_admin_notify()
returns trigger language plpgsql security definer set search_path = pg_catalog, sbc as $$
declare v_tr text; v_name text;
begin
  if new.status <> 'pending' then return new; end if;
  select title into v_tr from sbc.trainings where id = new.training_id;
  select sbc.display_name(e) into v_name from sbc.employees e where e.emp_id = new.emp_id;
  insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
  select distinct e.emp_id,
         '🎓 มีใบเซอร์รอตรวจ: ' || coalesce(v_tr, 'อบรม'),
         '🎓 Certificate pending review: ' || coalesce(v_tr, 'Training'),
         'แนบโดย ' || coalesce(v_name, new.emp_id) || ' · แตะเพื่อตรวจสอบ',
         'Uploaded by ' || coalesce(v_name, new.emp_id) || ' · tap to review',
         'admin', 'training_admin', new.id::text
    from sbc.employees e
    join sbc.role_perms rp on rp.role = e.role and rp.perm = 'hr.manage'
   where e.status = 'active' and e.emp_id <> new.emp_id;
  return new;
end $$;

drop trigger if exists cert_admin_notify_trg on sbc.certificates;
create trigger cert_admin_notify_trg
  after insert on sbc.certificates
  for each row execute function sbc.trg_cert_admin_notify();

-- 2.4 พนักงานส่งหลักฐาน Co-op รอตรวจ (pending) → แจ้งแอดมิน missions.manage
create or replace function sbc.trg_coop_entry_admin_notify()
returns trigger language plpgsql security definer set search_path = pg_catalog, sbc as $$
declare v_q text; v_name text;
begin
  if new.status <> 'pending' then return new; end if;
  select title_th into v_q from sbc.coop_quests where id = new.quest_id;
  select sbc.display_name(e) into v_name from sbc.employees e where e.emp_id = new.emp_id;
  insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
  select distinct e.emp_id,
         '🤝 มีหลักฐานภารกิจทีมรอตรวจ: ' || coalesce(v_q, 'Co-op Quest'),
         '🤝 Co-op proof pending review: ' || coalesce(v_q, 'Co-op Quest'),
         'ส่งโดย ' || coalesce(v_name, new.emp_id) || ' · แตะเพื่อตรวจอนุมัติ',
         'Submitted by ' || coalesce(v_name, new.emp_id) || ' · tap to review',
         'mission', 'coop_admin', new.quest_id::text
    from sbc.employees e
    join sbc.role_perms rp on rp.role = e.role and rp.perm = 'missions.manage'
   where e.status = 'active' and e.emp_id <> new.emp_id;
  return new;
end $$;

drop trigger if exists coop_entry_admin_notify_trg on sbc.coop_entries;
create trigger coop_entry_admin_notify_trg
  after insert on sbc.coop_entries
  for each row execute function sbc.trg_coop_entry_admin_notify();

-- ── 3) 🤝 Trigger ภารกิจทีม Co-op: เปิดเควสต์ทีมใหม่ + ครบเป้าปลดล็อกโบนัสแล้ว ─────────
create or replace function sbc.trg_coop_quest_notify()
returns trigger language plpgsql security definer set search_path = pg_catalog, sbc as $$
begin
  if tg_op = 'INSERT' and new.active then
    insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    values (
      null,
      '🤝 ภารกิจทีมใหม่: ' || new.title_th,
      '🤝 New Co-op Team Quest: ' || coalesce(new.title_en, new.title_th),
      'เป้าหมาย ' || new.target_count || ' คน · ครบเป้ารับโบนัส +' || new.bonus_points || ' แต้ม แตะไปช่วยทีมเลย!',
      'Goal: ' || new.target_count || ' teammates · +' || new.bonus_points || ' bonus pts — tap to join!',
      'mission', 'coop', new.id::text
    );
  elsif tg_op = 'UPDATE' and old.rewarded_at is null and new.rewarded_at is not null then
    insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    values (
      null,
      '🎉 ภารกิจทีมสำเร็จครบเป้าแล้ว! ' || new.title_th,
      '🎉 Co-op Quest completed! ' || coalesce(new.title_en, new.title_th),
      case when new.bonus_points > 0 then 'ปลดล็อกโบนัส +' || new.bonus_points || ' แต้มเรียบร้อย! ขอบคุณทุกแรงใจจากทีม SB'
           else 'ทุกคนช่วยกันทำสำเร็จครบเป้าหมายแล้ว เยี่ยมมาก!' end,
      case when new.bonus_points > 0 then 'Unlocked +' || new.bonus_points || ' bonus pts! Great teamwork!'
           else 'Target reached together — awesome teamwork!' end,
      'medal', 'coop', new.id::text
    );
  end if;
  return new;
end $$;

drop trigger if exists coop_quest_notify_trg on sbc.coop_quests;
create trigger coop_quest_notify_trg
  after insert or update of rewarded_at on sbc.coop_quests
  for each row execute function sbc.trg_coop_quest_notify();

-- ── 4) 💌 Kudos Drop 16:30 น.: แจ้งเตือนเมื่อถึงเวลาเปิดกล่องคำชื่นชม ───────────────────
alter table sbc.kudos add column if not exists drop_notified_at timestamptz;
create index if not exists kudos_drop_notify_idx on sbc.kudos (drop_at)
  where drop_at is not null and opened_at is null and drop_notified_at is null and deleted_at is null;

create or replace function sbc.kudos_drop_notify()
returns int language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare r record; v_cnt int := 0;
begin
  if not exists (
    select 1 from sbc.kudos
     where drop_at is not null and drop_at <= now()
       and opened_at is null and drop_notified_at is null and deleted_at is null
  ) then return 0; end if;
  if not pg_try_advisory_xact_lock(hashtext('sbc.kudos_drop_notify')) then return 0; end if;

  for r in
    with due as (
      update sbc.kudos
         set drop_notified_at = now()
       where drop_at is not null and drop_at <= now()
         and opened_at is null and drop_notified_at is null and deleted_at is null
      returning to_emp
    )
    select to_emp, count(*)::int as n from due group by to_emp
  loop
    insert into sbc.notifications(emp_id, title, title_en, body, body_en, kind, ref_type, ref_id)
    values (
      r.to_emp,
      '🎁 ได้เวลา 16:30 น.! กล่องคำชื่นชม Kudos Drop เปิดได้แล้ว (' || r.n || ' กล่อง)',
      '🎁 16:30 Kudos Drop is open! (' || r.n || ' waiting)',
      'มีเพื่อนร่วมงานส่งคำชื่นชมให้คุณ แตะหน้าแรกเพื่อเปิดกล่องอ่านข้อความดีๆ ได้เลย!',
      'Teammates sent you kudos — tap Home to unwrap your box now!',
      'kudos', 'kudos_drop', to_char(sbc.today_th(), 'YYYY-MM-DD')
    );
    v_cnt := v_cnt + 1;
  end loop;
  return v_cnt;
end $$;

-- ── 5) 🎂 เพิ่มแจ้งเตือนวันเกิดเพื่อนร่วมงานวันนี้ใน sbc.daily_routine_notify() (รอบ 00:00 น.) ──
create or replace function sbc.daily_routine_notify()
returns int language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare
  v_today      date := sbc.today_th();
  v_day_str    text := to_char(v_today, 'YYYY-MM-DD');
  v_midnight   timestamptz := (v_today::timestamp at time zone 'Asia/Bangkok');
  v_day_end    timestamptz := ((v_today + 1)::timestamp at time zone 'Asia/Bangkok');
  v_cfg        jsonb := coalesce(sbc.setting('notify.daily_routine', '{"enabled":true,"checkin":true,"kudos":true,"games":true,"fire":true,"birthday":true}'::jsonb), '{}'::jsonb);
  v_kudos_lim  int := greatest(coalesce((sbc.setting('kudos.daily_limit', '2'::jsonb))::text::int, 2), 1);
  v_chk_pts    int := greatest(coalesce((sbc.setting('points.checkin', '1'::jsonb))::text::int, 1), 0);
  v_wheel_on   boolean := coalesce((sbc.setting('game.wheel', '{}'::jsonb)->>'enabled')::boolean, false);
  v_quiz_on    boolean := coalesce((sbc.setting('game.quiz', '{}'::jsonb)->>'enabled')::boolean, false);
  v_quiz_avail boolean := false;
  v_fire_on    boolean := coalesce((sbc.setting('fire.config', '{"enabled":true}'::jsonb)->>'enabled')::boolean, true);
  v_daily_mis  boolean := false;
  v_bday_cnt   int := 0;
  v_bday_names text;
  v_bday_emp   text;
  v_cnt        int := 0;
begin
  if coalesce((v_cfg->>'enabled')::boolean, true) is not true then return 0; end if;
  if exists (select 1 from sbc.daily_routine_runs where day = v_today) then return 0; end if;
  if not pg_try_advisory_xact_lock(hashtext('sbc.daily_routine:' || v_day_str)) then return 0; end if;

  insert into sbc.daily_routine_runs(day, count) values (v_today, 0) on conflict do nothing;
  if not found then return 0; end if;

  -- ล้างแจ้งเตือนรูทีนของวันเก่าก่อนสร้างชุดใหม่ของวันนี้
  delete from sbc.notifications
   where emp_id is null
     and ref_type like 'routine_%'
     and coalesce(split_part(ref_id, ':', 1), '') <> v_day_str;

  -- 1) 👏 รูทีนชื่นชมเพื่อน (วันละ 2 ครั้ง รับเหรียญตราทุกวัน)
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

  -- 2) 🎡 หมุนวงล้อ & 🧠 ตอบควิซรายวัน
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

  -- 5) 🎂 วันเกิดเพื่อนร่วมงานวันนี้ (เฉพาะคนที่เปิดแสดงวันเกิด)
  if coalesce((v_cfg->>'birthday')::boolean, true) then
    select count(*)::int,
           string_agg(sbc.display_name(e), ', ' order by e.emp_id),
           min(e.emp_id)
      into v_bday_cnt, v_bday_names, v_bday_emp
      from sbc.employees e
     where e.status = 'active'
       and sbc.birthday_visible(e)
       and to_char(e.birth_date, 'MM-DD') = to_char(v_today, 'MM-DD');

    if v_bday_cnt > 0 then
      insert into sbc.notifications (emp_id, title, title_en, body, body_en, kind, ref_type, ref_id, created_at)
      values (
        null,
        case when v_bday_cnt = 1 then '🎂 สุขสันต์วันเกิด ' || left(v_bday_names, 80) || '!'
             else '🎂 สุขสันต์วันเกิดเพื่อนร่วมงานวันนี้ (' || v_bday_cnt || ' คน)!' end,
        case when v_bday_cnt = 1 then '🎂 Happy Birthday ' || left(v_bday_names, 80) || '!'
             else '🎂 Happy Birthday to ' || v_bday_cnt || ' teammates today!' end,
        'ร่วมส่งคำอวยพรและคำชื่นชมให้ ' || left(v_bday_names, 140) || ' แตะเพื่อไปหน้าโปรไฟล์เพื่อนเลย!',
        'Send birthday wishes & kudos to ' || left(v_bday_names, 140) || '!',
        'kudos', 'routine_birthday',
        case when v_bday_cnt = 1 then v_day_str || ':' || v_bday_emp else v_day_str end,
        v_midnight
      );
      v_cnt := v_cnt + 1;
    end if;
  end if;

  update sbc.daily_routine_runs set count = v_cnt, sent_at = now() where day = v_today;
  return v_cnt;
end $$;

-- ── อัปเดต sbc.notify_flush() ให้ตรวจ Kudos Drop 16:30 น. ด้วย ─────────────────────────
create or replace function sbc.notify_flush()
returns int language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare n int := 0; b record;
begin
  if not exists (select 1 from sbc.daily_routine_runs where day = sbc.today_th()) then
    n := n + sbc.daily_routine_notify();
  end if;
  n := n + sbc.kudos_drop_notify();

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

-- ── 6) 🔴 api.adm_badges(p_token): ตัวเลขแจ้งเตือนบนทุกเมนูฝั่ง Admin Sidebar ───────────
create or replace function api.adm_badges(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp text;
  v_sub int := 0;
  v_red int := 0;
  v_rew int := 0;
  v_cop int := 0;
  v_sug int := 0;
  v_tr  int := 0;
  v_gam int := 0;
  v_bd  int := 0;
begin
  v_emp := sbc.admin_emp(p_token, 'admin.view');

  if sbc.has_perm(v_emp, 'missions.review') then
    select count(*)::int into v_sub from sbc.mission_submissions where status = 'pending';
  end if;
  if sbc.has_perm(v_emp, 'redemptions.manage') then
    select count(*)::int into v_red from sbc.redemptions where status = 'pending';
  end if;
  if sbc.has_perm(v_emp, 'rewards.manage') then
    select count(*)::int into v_rew from sbc.rewards where status = 'active' and stock <= 3;
    select count(*)::int into v_gam from sbc.wheel_spins where kind = 'gift' and fulfilled_at is null;
  end if;
  if sbc.has_perm(v_emp, 'missions.manage') then
    select count(*)::int into v_cop from sbc.coop_entries where status = 'pending';
  end if;
  if sbc.has_perm(v_emp, 'suggestions.manage') then
    select count(*)::int into v_sug from sbc.suggestions where status = 'new';
  end if;
  if sbc.has_perm(v_emp, 'hr.manage') then
    select count(*)::int into v_tr from sbc.certificates where status = 'pending';
  end if;
  if sbc.has_perm(v_emp, 'news.manage') then
    select count(*)::int into v_bd from sbc.buddy_qa_log where helpful is false and created_at > now() - interval '14 days';
  end if;

  return sbc.ok(jsonb_build_object(
    'submissions', v_sub,
    'redemptions', v_red,
    'rewards',     v_rew,
    'coop',        v_cop,
    'suggestions', v_sug,
    'trainings',   v_tr,
    'games',       v_gam,
    'buddy',       v_bd,
    'total',       v_sub + v_red + v_rew + v_cop + v_sug + v_tr + v_gam + v_bd
  ));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

grant execute on function api.adm_badges(text) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('104_complete_notifications') on conflict do nothing;
notify pgrst, 'reload schema';
