-- =====================================================================
-- 082_coop_quest_mood_kudos.sql — V4.0 Phase 1+2 Database Foundation:
--   1) Co-op Team Quest (sbc.coop_quests, sbc.coop_entries):
--      · แอดมินเปิด/ปิด ตั้งเป้าหมาย โบนัสแต้ม ลิงก์โพสต์แชร์/คอมเมนต์ และเลือกว่าต้องอนุมัติไหม
--      · ครบเป้าแจกโบนัสให้ทั้งบริษัท (หรือเฉพาะคนร่วมทำ) อัตโนมัติครั้งเดียว
--   2) Office Mood Weather (sbc.settings 'mood.weather.enabled' + api.mood_weather):
--      · เปิด/ปิดจากหน้าธีมเทศกาล · ถ้ามีธีมเทศกาลเปิดอยู่ ระบบสภาพอากาศจะปิดอัตโนมัติ
--   3) Kudos Drop 16:30 น. (sbc.kudos.drop_at/opened_at + api.kudos_send_drop/status/open)
-- =====================================================================

-- ── 1) Co-op Team Quest ──────────────────────────────────────────────────────────
create table if not exists sbc.coop_quests (
  id               bigint generated always as identity primary key,
  title_th         text not null,
  title_en         text,
  detail_th        text not null default '',
  action_url       text,
  action_label     text not null default 'ร่วมแชร์โพสต์',
  target_count     int  not null default 30 check (target_count between 1 and 5000),
  bonus_points     int  not null default 5  check (bonus_points between 0 and 500),
  reward_scope     text not null default 'all' check (reward_scope in ('all', 'participants')),
  require_approval boolean not null default true,
  active           boolean not null default true,
  rewarded_at      timestamptz,
  starts_at        timestamptz not null default now(),
  ends_at          timestamptz,
  created_by       text,
  created_at       timestamptz not null default now()
);

create table if not exists sbc.coop_entries (
  quest_id    bigint not null references sbc.coop_quests(id) on delete cascade,
  emp_id      text   not null references sbc.employees(emp_id) on update cascade on delete cascade,
  status      text   not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  proof_url   text,
  note        text,
  created_at  timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by text,
  primary key (quest_id, emp_id)
);
create index if not exists ix_coop_entries_status on sbc.coop_entries (quest_id, status, created_at desc);

insert into sbc.event_types (code, category, label_th, label_en, to_sheet) values
  ('COOP_BONUS', 'missions', 'โบนัสภารกิจทีม (Co-op Quest)', 'Co-op Team Quest bonus', true)
on conflict (code) do update set label_th = excluded.label_th, label_en = excluded.label_en;

-- Helper: ตรวจว่าครบเป้าหรือยัง → ถ้าครบและยังไม่เคยแจก จะแจกโบนัสให้ทันทีครั้งเดียว
create or replace function sbc.coop_try_reward(p_quest_id bigint, p_actor text default null)
returns boolean language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare q sbc.coop_quests%rowtype; v_cnt int; v_e text;
begin
  perform pg_advisory_xact_lock(hashtext('coop_reward:' || p_quest_id::text));
  select * into q from sbc.coop_quests where id = p_quest_id for update;
  if not found or q.rewarded_at is not null then return false; end if;

  select count(*)::int into v_cnt from sbc.coop_entries where quest_id = p_quest_id and status = 'approved';
  if v_cnt < q.target_count then return false; end if;

  update sbc.coop_quests set rewarded_at = now() where id = p_quest_id;
  if q.bonus_points > 0 then
    if q.reward_scope = 'participants' then
      for v_e in select emp_id from sbc.coop_entries where quest_id = p_quest_id and status = 'approved' loop
        perform sbc.add_points(v_e, q.bonus_points, 'COOP_BONUS', 'coop', p_quest_id::text, q.title_th, p_actor, 'app');
      end loop;
    else
      for v_e in select emp_id from sbc.employees where status = 'active' loop
        perform sbc.add_points(v_e, q.bonus_points, 'COOP_BONUS', 'coop', p_quest_id::text, q.title_th, p_actor, 'app');
      end loop;
    end if;
  end if;
  return true;
end $$;

-- ผู้ใช้: ดูเควสต์ทีมที่เปิดอยู่ล่าสุด
create or replace function api.coop_active(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; q sbc.coop_quests%rowtype; v_app int; v_pen int; v_mine jsonb; v_av jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  select * into q from sbc.coop_quests
   where active and (ends_at is null or ends_at > now())
   order by (rewarded_at is null) desc, id desc limit 1;
  if not found then return sbc.ok(jsonb_build_object('quest', null)); end if;

  select count(*) filter (where status = 'approved')::int,
         count(*) filter (where status = 'pending')::int
    into v_app, v_pen from sbc.coop_entries where quest_id = q.id;

  select jsonb_build_object('status', status, 'proof_url', proof_url, 'note', note, 'created_at', created_at)
    into v_mine from sbc.coop_entries where quest_id = q.id and emp_id = v_emp;

  select coalesce(jsonb_agg(jsonb_build_object(
    'emp_id', e.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96)
  ) order by ce.created_at desc), '[]'::jsonb) into v_av
  from (select emp_id, created_at from sbc.coop_entries where quest_id = q.id and status in ('approved', 'pending') order by created_at desc limit 6) ce
  join sbc.employees e on e.emp_id = ce.emp_id;

  return sbc.ok(jsonb_build_object(
    'quest', jsonb_build_object(
      'id', q.id, 'title_th', q.title_th, 'title_en', q.title_en, 'detail_th', q.detail_th,
      'action_url', q.action_url, 'action_label', q.action_label, 'target_count', q.target_count,
      'bonus_points', q.bonus_points, 'reward_scope', q.reward_scope, 'require_approval', q.require_approval,
      'rewarded_at', q.rewarded_at, 'ends_at', q.ends_at,
      'approved', coalesce(v_app, 0), 'pending', coalesce(v_pen, 0),
      'avatars', v_av, 'mine', v_mine
    )
  ));
end $$;

-- ผู้ใช้: ส่งหลักฐานร่วมทำเควสต์ทีม
create or replace function api.coop_join(p_token text, p_quest_id bigint, p_proof_url text default null, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; q sbc.coop_quests%rowtype; v_st text; v_rw boolean := false;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into q from sbc.coop_quests where id = p_quest_id and active;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if q.ends_at is not null and q.ends_at < now() then return sbc.err('E_EXPIRED'); end if;

  v_st := case when q.require_approval then 'pending' else 'approved' end;
  insert into sbc.coop_entries (quest_id, emp_id, status, proof_url, note, reviewed_at)
  values (q.id, v_emp, v_st, nullif(btrim(coalesce(p_proof_url, '')), ''), left(btrim(coalesce(p_note, '')), 300),
          case when v_st = 'approved' then now() else null end)
  on conflict (quest_id, emp_id) do update set
    status = case when sbc.coop_entries.status = 'approved' then 'approved' else excluded.status end,
    proof_url = coalesce(excluded.proof_url, sbc.coop_entries.proof_url),
    note = coalesce(nullif(excluded.note, ''), sbc.coop_entries.note),
    created_at = now();

  if v_st = 'approved' then v_rw := sbc.coop_try_reward(q.id, v_emp); end if;
  return sbc.ok(jsonb_build_object('status', v_st, 'rewarded', v_rw));
end $$;

-- แอดมิน: รายการเควสต์ทีม + หลักฐานรอตรวจ
create or replace function api.adm_coop_list(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'missions.manage');
  return sbc.ok(jsonb_build_object(
    'quests', coalesce((select jsonb_agg(jsonb_build_object(
      'id', q.id, 'title_th', q.title_th, 'title_en', q.title_en, 'detail_th', q.detail_th,
      'action_url', q.action_url, 'action_label', q.action_label, 'target_count', q.target_count,
      'bonus_points', q.bonus_points, 'reward_scope', q.reward_scope, 'require_approval', q.require_approval,
      'active', q.active, 'rewarded_at', q.rewarded_at, 'ends_at', q.ends_at, 'created_at', q.created_at,
      'approved', (select count(*)::int from sbc.coop_entries ce where ce.quest_id = q.id and ce.status = 'approved'),
      'pending',  (select count(*)::int from sbc.coop_entries ce where ce.quest_id = q.id and ce.status = 'pending')
    ) order by q.active desc, q.id desc) from sbc.coop_quests q), '[]'::jsonb),
    'pending', coalesce((select jsonb_agg(jsonb_build_object(
      'quest_id', ce.quest_id, 'quest_title', q.title_th, 'emp_id', ce.emp_id,
      'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96),
      'proof_url', ce.proof_url, 'note', ce.note, 'created_at', ce.created_at
    ) order by ce.created_at asc)
    from sbc.coop_entries ce
    join sbc.coop_quests q on q.id = ce.quest_id
    join sbc.employees e on e.emp_id = ce.emp_id
    where ce.status = 'pending'), '[]'::jsonb)
  ));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- แอดมิน: สร้าง/แก้ไข/เปิด-ปิดเควสต์ทีม
create or replace function api.adm_coop_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint := nullif(p_data->>'id', '')::bigint;
begin
  v_emp := sbc.admin_emp(p_token, 'missions.manage');
  if coalesce(btrim(p_data->>'title_th'), '') = '' then return sbc.err('E_INVALID'); end if;
  if v_id is null then
    insert into sbc.coop_quests (title_th, title_en, detail_th, action_url, action_label, target_count, bonus_points, reward_scope, require_approval, active, ends_at, created_by)
    values (
      btrim(p_data->>'title_th'), nullif(btrim(coalesce(p_data->>'title_en', '')), ''),
      coalesce(p_data->>'detail_th', ''), nullif(btrim(coalesce(p_data->>'action_url', '')), ''),
      coalesce(nullif(btrim(p_data->>'action_label'), ''), 'ร่วมแชร์โพสต์'),
      least(5000, greatest(1, coalesce((p_data->>'target_count')::int, 30))),
      least(500, greatest(0, coalesce((p_data->>'bonus_points')::int, 5))),
      case when p_data->>'reward_scope' = 'participants' then 'participants' else 'all' end,
      coalesce((p_data->>'require_approval')::boolean, true),
      coalesce((p_data->>'active')::boolean, true),
      nullif(p_data->>'ends_at', '')::timestamptz, v_emp
    ) returning id into v_id;
  else
    update sbc.coop_quests set
      title_th = btrim(p_data->>'title_th'),
      title_en = nullif(btrim(coalesce(p_data->>'title_en', '')), ''),
      detail_th = coalesce(p_data->>'detail_th', detail_th),
      action_url = nullif(btrim(coalesce(p_data->>'action_url', '')), ''),
      action_label = coalesce(nullif(btrim(p_data->>'action_label'), ''), action_label),
      target_count = least(5000, greatest(1, coalesce((p_data->>'target_count')::int, target_count))),
      bonus_points = least(500, greatest(0, coalesce((p_data->>'bonus_points')::int, bonus_points))),
      reward_scope = case when p_data->>'reward_scope' = 'participants' then 'participants' else 'all' end,
      require_approval = coalesce((p_data->>'require_approval')::boolean, require_approval),
      active = coalesce((p_data->>'active')::boolean, active),
      ends_at = nullif(p_data->>'ends_at', '')::timestamptz
    where id = v_id;
  end if;
  return sbc.ok(jsonb_build_object('id', v_id));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- แอดมิน: อนุมัติ/ปฏิเสธหลักฐานเควสต์ทีม (ครบเป้าแจกโบนัสอัตโนมัติ)
create or replace function api.adm_coop_review(p_token text, p_quest_id bigint, p_emp_id text, p_approve boolean)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_rw boolean := false;
begin
  v_emp := sbc.admin_emp(p_token, 'missions.manage');
  update sbc.coop_entries
     set status = case when coalesce(p_approve, false) then 'approved' else 'rejected' end,
         reviewed_at = now(), reviewed_by = v_emp
   where quest_id = p_quest_id and emp_id = p_emp_id;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if coalesce(p_approve, false) then v_rw := sbc.coop_try_reward(p_quest_id, v_emp); end if;
  return sbc.ok(jsonb_build_object('approved', coalesce(p_approve, false), 'rewarded', v_rw));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── 2) Office Mood Weather ↔ Festival Switch ──────────────────────────────────────
insert into sbc.settings (key, value) values ('mood.weather.enabled', 'true'::jsonb)
on conflict (key) do nothing;

create or replace function api.mood_weather(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_on boolean; v_fest jsonb; v_day date := sbc.today_th();
        v_n int; v_avg numeric; v_pct int; v_sky text; v_th text; v_en text; v_ic text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  v_on := coalesce((sbc.setting('mood.weather.enabled', 'true'::jsonb))::text::boolean, true);
  v_fest := sbc.festival_now(null);
  -- กติกาข้อ 1.2: ถ้ามีธีมเทศกาลเปิดอยู่ ระบบสภาพอากาศต้องปิดอัตโนมัติ
  if v_fest is not null then
    return sbc.ok(jsonb_build_object('enabled', false, 'setting_on', v_on, 'reason', 'festival', 'festival', v_fest));
  end if;
  if not v_on then
    return sbc.ok(jsonb_build_object('enabled', false, 'setting_on', false, 'reason', 'disabled'));
  end if;

  select count(*)::int, coalesce(avg(mood), 4.2) into v_n, v_avg from sbc.moods where day = v_day;
  v_pct := least(100, greatest(10, round((v_avg / 5.0) * 100)::int));
  if v_n = 0 or v_avg >= 4.0 then
    v_sky := 'sunny'; v_ic := '🌤️';
    v_th := 'ท้องฟ้าสดใส · สดใสกระปรี้กระเปร่า'; v_en := 'Bright & Sunny · High positive energy';
  elsif v_avg >= 3.2 then
    v_sky := 'breeze'; v_ic := '⛅';
    v_th := 'ลมเย็นสบาย · โฟกัสงานกำลังดี'; v_en := 'Pleasant Breeze · Steady focus';
  elsif v_avg >= 2.4 then
    v_sky := 'cloudy'; v_ic := '🌥️';
    v_th := 'มีเมฆบางๆ · อย่าลืมพักจิบน้ำนะ'; v_en := 'Partly Cloudy · Remember to take a breather';
  else
    v_sky := 'rainy'; v_ic := '🌧️';
    v_th := 'ฟ้าครึ้มหน่อย · ส่งกำลังใจให้ทีมวันนี้!'; v_en := 'Rainy Mood · Send some team encouragement!';
  end if;

  return sbc.ok(jsonb_build_object(
    'enabled', true, 'setting_on', true, 'sky', v_sky, 'icon', v_ic,
    'positive_pct', v_pct, 'votes', v_n, 'avg', round(v_avg, 2),
    'label_th', v_th, 'label_en', v_en
  ));
end $$;

create or replace function api.adm_mood_weather_set(p_token text, p_enabled boolean)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'home.manage');
  insert into sbc.settings (key, value) values ('mood.weather.enabled', to_jsonb(coalesce(p_enabled, false)))
  on conflict (key) do update set value = excluded.value;
  return sbc.ok(jsonb_build_object('enabled', coalesce(p_enabled, false)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── 3) Kudos Drop (เปิดกล่องคำชื่นชมพร้อมกัน 16:30 น.) ──────────────────────────────
alter table sbc.kudos add column if not exists drop_at timestamptz;
alter table sbc.kudos add column if not exists opened_at timestamptz;

create or replace function api.kudos_send_drop(p_token text, p_to text, p_message text, p_drop boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_res jsonb; v_id bigint; v_now_th timestamp := (now() at time zone 'Asia/Bangkok');
        v_drop_th timestamp; v_drop_tz timestamptz;
begin
  if sbc.session_emp(p_token) is null then return sbc.err(sbc.session_code(p_token)); end if;
  v_res := api.kudos_send(p_token, p_to, p_message);
  if coalesce((v_res->>'ok')::boolean, false) is not true then return v_res; end if;
  if not coalesce(p_drop, false) then return v_res; end if;

  v_id := (v_res->'data'->>'id')::bigint;
  -- เวลาเปิดกล่อง 16:30 น. เวลาไทย (ถ้าส่งหลัง 16:30 น. จะเป็นรอบ 16:30 น. ของวันพรุ่งนี้)
  v_drop_th := date_trunc('day', v_now_th) + interval '16 hours 30 minutes';
  if v_now_th >= v_drop_th then v_drop_th := v_drop_th + interval '1 day'; end if;
  v_drop_tz := v_drop_th at time zone 'Asia/Bangkok';

  update sbc.kudos set drop_at = v_drop_tz where id = v_id;
  -- เปลี่ยนแจ้งเตือนเป็นแบบซ่อนข้อความรอเปิดกล่องตอน 16:30 น.
  update sbc.notifications
     set title = '🎁 มีกล่อง Kudos Drop รอเปิดตอน 16:30 น.!',
         title_en = '🎁 A Kudos Drop box awaits at 16:30!',
         body = 'มีเพื่อนร่วมงานส่งคำชื่นชมให้คุณ · แตะเปิดกล่องได้ตอน 16:30 น.',
         body_en = 'A teammate sent you kudos · open your box at 16:30'
   where ref_type = 'profile' and kind = 'kudos' and emp_id = (select to_emp from sbc.kudos where id = v_id)
     and created_at >= now() - interval '10 seconds';

  return sbc.ok((v_res->'data') || jsonb_build_object('drop_at', v_drop_tz));
end $$;

create or replace function api.kudos_drop_status(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_wait int; v_ready int; v_next timestamptz;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  select count(*) filter (where drop_at > now())::int,
         count(*) filter (where drop_at <= now() and opened_at is null)::int,
         min(drop_at) filter (where drop_at > now())
    into v_wait, v_ready, v_next
    from sbc.kudos
   where to_emp = v_emp and deleted_at is null and drop_at is not null;

  return sbc.ok(jsonb_build_object(
    'waiting', coalesce(v_wait, 0),
    'ready', coalesce(v_ready, 0),
    'next_drop_at', v_next
  ));
end $$;

create or replace function api.kudos_drop_open(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_items jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  with ready as (
    update sbc.kudos set opened_at = now()
     where to_emp = v_emp and deleted_at is null and drop_at is not null and drop_at <= now() and opened_at is null
    returning id, from_emp, message, created_at
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'from_emp', r.from_emp, 'from_name', sbc.display_name(e),
    'avatar', sbc.file_url(e.avatar_file, 96), 'message', r.message, 'created_at', r.created_at
  ) order by r.created_at desc), '[]'::jsonb) into v_items
  from ready r join sbc.employees e on e.emp_id = r.from_emp;

  return sbc.ok(jsonb_build_object('items', v_items));
end $$;
