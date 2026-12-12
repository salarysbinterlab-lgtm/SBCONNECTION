-- =============================================================================
-- 027_games_battle.sql — รอบ 5D: แผนกปะทะแผนก · กระดาน streak · วงล้อเสี่ยงโชค · ควิซรายวัน
-- -----------------------------------------------------------------------------
--   แผนกปะทะแผนก: แต้มเฉลี่ยต่อคน + อัตราการมีส่วนร่วม เดือนนี้ · ตามหลังแผนกข้างบนกี่แต้ม · แชมป์เดือนก่อน (บันทึกอัตโนมัติวันที่ 1)
--   streak: เข้าแอปติดต่อกันนานสุดตอนนี้ + สถิติสูงสุดตลอดกาล
--   วงล้อ: 5 ช่อง แอดมินใส่รางวัลเอง (แต้ม / ของรางวัลในร้าน / ของจาก HR / ไม่ได้อะไร) · น้ำหนักโอกาสต่อช่อง
--          ค่าเริ่ม = ปิด · โหมด "วันละครั้ง" หรือ "สะสมสิทธิ์" (ไม่ได้หมุนวันไหนเก็บไว้ได้ สูงสุด N ครั้ง)
--   ควิซรายวัน: แอดมินใส่คำถาม (ตั้งวันเฉพาะได้ ไม่ตั้ง = ระบบสุ่มจากคลัง) · ตอบวันละครั้ง · ถูกได้แต้ม · ค่าเริ่ม = ปิด
--   เขียนทับในไฟล์นี้: api.sys_medals_run (021)
-- =============================================================================

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('WHEEL_SPIN',    'points', 'หมุนวงล้อ', 'Wheel spin', true),
  ('WHEEL_SAVE',    'admin',  'ตั้งค่าวงล้อ', 'Wheel settings', true),
  ('WHEEL_FULFILL', 'admin',  'มอบของรางวัลจากวงล้อ', 'Wheel prize handed over', true),
  ('QUIZ_CORRECT',  'points', 'ตอบควิซถูก', 'Quiz answered correctly', true),
  ('QUIZ_ANSWER',   'app',    'ตอบควิซ', 'Quiz answered', false),
  ('QUIZ_SAVE',     'admin',  'ตั้งค่าควิซ', 'Quiz settings', true),
  ('DEPT_CHAMP',    'app',    'แชมป์แผนกประจำเดือน', 'Department of the month', true)
on conflict (code) do nothing;

do $$ begin
  if sbc.setting('game.wheel') is null then
    perform sbc.put_setting('game.wheel', '{"enabled":false,"mode":"daily","max_bank":7}'::jsonb, 'วงล้อเสี่ยงโชค: enabled · mode daily/accumulate · max_bank');
  end if;
  if sbc.setting('game.quiz') is null then
    perform sbc.put_setting('game.quiz', '{"enabled":false,"points":5}'::jsonb, 'ควิซรายวัน: enabled · points (แต้มเมื่อตอบถูก)');
  end if;
end $$;

-- ═══ 1) แผนกปะทะแผนก ════════════════════════════════════════════════════════════
create table if not exists sbc.dept_champs (
  month   date not null,
  rank    smallint not null check (rank between 1 and 3),
  dept_id smallint not null references sbc.departments(id) on delete cascade,
  avg_pts numeric(10,1) not null,
  members int not null,
  created_at timestamptz not null default now(),
  primary key (month, rank)
);

-- คะแนนแผนกในช่วง (แผนก ≥ 2 คน) · active = คนที่เข้าแอปในช่วงนั้น
create or replace function sbc.dept_scores(p_from timestamptz, p_to timestamptz)
returns table (dept_id smallint, name_th text, name_en text, members int, active int, total int, avg_pts numeric)
language sql stable set search_path = pg_catalog, sbc as $$
  select d.id, d.name_th, d.name_en, count(*)::int,
         count(*) filter (where exists (select 1 from sbc.visits v where v.emp_id = e.emp_id
                                          and v.day >= (p_from at time zone 'Asia/Bangkok')::date and v.day < (p_to at time zone 'Asia/Bangkok')::date))::int,
         coalesce(sum(p.pts), 0)::int, round(coalesce(sum(p.pts), 0)::numeric / count(*), 1)
    from sbc.employees e join sbc.departments d on d.id = e.dept_id
    left join lateral (select sum(l.delta) pts from sbc.points_ledger l where l.emp_id = e.emp_id and l.delta > 0
                         and l.created_at >= p_from and l.created_at < p_to and l.event_code <> 'MONTHLY_STAR') p on true
   where e.status = 'active'
   group by d.id, d.name_th, d.name_en having count(*) >= 2
$$;

create or replace function api.dept_battle(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint; m0 timestamptz := date_trunc('month', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok';
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object(
    'my_dept', v_dept,
    'days_left', (date_trunc('month', sbc.today_th()) + interval '1 month')::date - sbc.today_th(),
    'items', coalesce((select jsonb_agg(jsonb_build_object('rank', rk, 'dept_id', s.dept_id, 'name_th', s.name_th, 'name_en', s.name_en,
               'members', s.members, 'active', s.active, 'rate', round(100.0 * s.active / s.members), 'total', s.total, 'avg', s.avg_pts,
               'mine', s.dept_id = v_dept) order by rk)
      from (select *, rank() over (order by avg_pts desc, total desc) rk from sbc.dept_scores(m0, now() + interval '1 second')) s), '[]'::jsonb),
    'champs', coalesce((select jsonb_agg(jsonb_build_object('month', c.month, 'rank', c.rank, 'name_th', d.name_th, 'name_en', d.name_en,
               'avg', c.avg_pts, 'mine', c.dept_id = v_dept) order by c.month desc, c.rank)
      from sbc.dept_champs c join sbc.departments d on d.id = c.dept_id where c.month >= (date_trunc('month', sbc.today_th()) - interval '3 months')::date), '[]'::jsonb)));
end $$;

-- แชมป์แผนกเดือนก่อน (ครั้งเดียวต่อเดือน) + แจ้งเตือนสมาชิกแผนกที่ชนะ
create or replace function sbc.dept_battle_run()
returns int language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare v_m date := (date_trunc('month', sbc.today_th()) - interval '1 month')::date; v_from timestamptz; v_to timestamptz; n int := 0; s record;
begin
  if exists (select 1 from sbc.dept_champs where month = v_m) then return 0; end if;
  v_from := v_m::timestamp at time zone 'Asia/Bangkok'; v_to := (v_m + interval '1 month')::timestamp at time zone 'Asia/Bangkok';
  for s in select x.*, row_number() over (order by x.avg_pts desc, x.total desc) rk from sbc.dept_scores(v_from, v_to) x where x.total > 0 order by rk limit 3 loop
    insert into sbc.dept_champs(month, rank, dept_id, avg_pts, members) values (v_m, s.rk, s.dept_id, s.avg_pts, s.members) on conflict do nothing;
    if s.rk = 1 then
      insert into sbc.notifications(emp_id, title, title_en, body, kind, ref_type)
      select e.emp_id, '🏆 แผนกของคุณคือแชมป์ประจำเดือน ' || to_char(v_m, 'MM/YYYY') || '!', '🏆 Your department won ' || to_char(v_m, 'MM/YYYY') || '!',
             'เฉลี่ย ' || s.avg_pts || ' แต้ม/คน — ขอบคุณทุกคนในทีม', 'medal', 'battle'
        from sbc.employees e where e.status = 'active' and e.dept_id = s.dept_id;
      perform sbc.log_event(null, 'DEPT_CHAMP', 'department', s.dept_id::text, null, jsonb_build_object('month', v_m, 'avg', s.avg_pts), null, 'system');
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ═══ 2) กระดาน streak ═══════════════════════════════════════════════════════════
create or replace function api.streak_board(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
-- คำนวณ streak ทุกคนในรอบเดียว (เดิมเรียก sbc.streak ทีละคน 2 ครั้ง → 300 คน ~400ms · แบบนี้ ~1 รอบสแกน visits)
declare v_emp text; v_today date := sbc.today_th(); v jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  with g as (select vi.emp_id, vi.day, vi.day - (row_number() over (partition by vi.emp_id order by vi.day))::int grp
               from sbc.visits vi join sbc.employees e on e.emp_id = vi.emp_id and e.status = 'active'),
       s as (select emp_id, count(*)::int n, max(day) last_day from g group by emp_id, grp),
       per as (select emp_id, max(n) best, max(n) filter (where last_day >= v_today - 1) cur from s group by emp_id),
       card as (select p.*, sbc.person_card(e) || jsonb_build_object('me', e.emp_id = v_emp,
                       'dept_th', (select name_th from sbc.departments where id = e.dept_id)) c
                  from per p join sbc.employees e on e.emp_id = p.emp_id
                 where p.emp_id = v_emp or p.cur >= 2 or p.best >= 3)
  select jsonb_build_object(
    'mine', jsonb_build_object('current', coalesce((select cur from per where emp_id = v_emp), 0), 'best', coalesce((select best from per where emp_id = v_emp), 0)),
    -- ติดต่อกันตอนนี้ (เข้าวันนี้/เมื่อวาน) ≥2 วัน · สถิติสูงสุดตลอดกาล ≥3 วัน
    'current', coalesce((select jsonb_agg(c || jsonb_build_object('n', cur) order by cur desc, c->>'name')
                           from (select * from card where cur >= 2 order by cur desc, c->>'name' limit 10) t), '[]'::jsonb),
    'best', coalesce((select jsonb_agg(c || jsonb_build_object('n', best) order by best desc, c->>'name')
                        from (select * from card where best >= 3 order by best desc, c->>'name' limit 10) t), '[]'::jsonb))
    into v;
  return sbc.ok(v);
end $$;

-- ═══ 3) วงล้อเสี่ยงโชค ═══════════════════════════════════════════════════════════
create table if not exists sbc.wheel_slots (
  slot      smallint primary key check (slot between 1 and 5),
  label_th  text not null, label_en text,
  kind      text not null default 'none' check (kind in ('points', 'reward', 'gift', 'none')),   -- gift = ของจาก HR (มอบเอง)
  points    int not null default 0 check (points between 0 and 10000),
  reward_id bigint references sbc.rewards(id) on delete set null,
  weight    int not null default 1 check (weight between 0 and 1000),
  color     text not null default '#00c3b3' check (color ~ '^#[0-9a-fA-F]{6}$'),
  updated_at timestamptz not null default now()
);
insert into sbc.wheel_slots(slot, label_th, label_en, kind, points, weight, color) values
  (1, '+5 แต้ม', '+5 pts', 'points', 5, 40, '#00c3b3'),
  (2, '+10 แต้ม', '+10 pts', 'points', 10, 25, '#3b82f6'),
  (3, 'ไว้ลุ้นใหม่', 'Try again', 'none', 0, 25, '#94a3b8'),
  (4, '+20 แต้ม', '+20 pts', 'points', 20, 8, '#f59e0b'),
  (5, 'รางวัลใหญ่', 'Jackpot', 'points', 50, 2, '#ec4899')
on conflict (slot) do nothing;

create table if not exists sbc.wheel_bank (
  emp_id     text primary key references sbc.employees(emp_id) on delete cascade,
  banked     int  not null default 0,
  last_grant date not null
);
create table if not exists sbc.wheel_spins (
  id           bigint generated by default as identity primary key,
  emp_id       text not null references sbc.employees(emp_id) on delete cascade,
  slot         smallint not null, kind text not null, label text not null,
  points       int not null default 0, reward_id bigint, redemption_id bigint,
  at           timestamptz not null default now(),
  fulfilled_at timestamptz, fulfilled_by text
);
create index if not exists wheel_spins_emp_idx on sbc.wheel_spins (emp_id, at desc);
create index if not exists wheel_spins_gift_idx on sbc.wheel_spins (kind, fulfilled_at) where kind = 'gift';

-- เติมสิทธิ์ตามวัน (วันละครั้ง = ได้ 1 ไม่สะสม · สะสม = +1 ต่อวัน สูงสุด max_bank)
-- นับเฉพาะวันที่วงล้อเปิดอยู่ (cfg.since = วันที่เปิดล่าสุด) — ปิดไว้นานแล้วเปิดใหม่ ไม่ได้สิทธิ์ย้อนหลังช่วงที่ปิด
create or replace function sbc.wheel_grant(p_emp text)
returns int language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare cfg jsonb := coalesce(sbc.setting('game.wheel'), '{}'::jsonb); v_today date := sbc.today_th(); b sbc.wheel_bank%rowtype;
        v_max int := least(greatest(coalesce((cfg->>'max_bank')::int, 7), 1), 30);
        v_since date := coalesce(nullif(cfg->>'since', '')::date, v_today);
begin
  select * into b from sbc.wheel_bank where emp_id = p_emp for update;
  if not found then
    insert into sbc.wheel_bank(emp_id, banked, last_grant) values (p_emp, 1, v_today) returning * into b;
  elsif b.last_grant < v_today then
    update sbc.wheel_bank set banked = case when cfg->>'mode' = 'accumulate'
                                            then least(v_max, case when last_grant < v_since then 0 else banked end + (v_today - greatest(last_grant, v_since - 1)))
                                            else 1 end,
           last_grant = v_today where emp_id = p_emp returning * into b;
  end if;
  return b.banked;
end $$;

create or replace function sbc.wheel_slots_json()
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select coalesce(jsonb_agg(jsonb_build_object('slot', w.slot, 'label_th', w.label_th, 'label_en', w.label_en, 'kind', w.kind, 'color', w.color,
           'reward', case when w.kind = 'reward' then (select jsonb_build_object('name', r.name, 'image', sbc.file_url(r.image_file, 300), 'stock', r.stock)
                                                       from sbc.rewards r where r.id = w.reward_id) end) order by w.slot), '[]'::jsonb)
    from sbc.wheel_slots w
$$;

create or replace function api.wheel_status(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; cfg jsonb := coalesce(sbc.setting('game.wheel'), '{}'::jsonb);
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if coalesce((cfg->>'enabled')::boolean, false) is not true then return sbc.ok(jsonb_build_object('enabled', false)); end if;
  return sbc.ok(jsonb_build_object('enabled', true, 'mode', coalesce(cfg->>'mode', 'daily'), 'max_bank', coalesce((cfg->>'max_bank')::int, 7),
    'spins', sbc.wheel_grant(v_emp), 'slots', sbc.wheel_slots_json(),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('label', s.label, 'kind', s.kind, 'at', s.at, 'fulfilled', s.fulfilled_at is not null) order by s.at desc)
                        from (select * from sbc.wheel_spins where emp_id = v_emp order by at desc limit 8) s), '[]'::jsonb)));
end $$;

-- หมุน: สุ่มตามน้ำหนัก (ช่องของรางวัลที่หมดสต็อก ไม่ถูกสุ่ม) · คืนช่องที่ได้ให้หน้าเว็บหมุนไปหยุด
create or replace function api.wheel_spin(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; cfg jsonb := coalesce(sbc.setting('game.wheel'), '{}'::jsonb); v_left int; w sbc.wheel_slots%rowtype;
        v_total int; v_pick numeric; v_bal int; v_red bigint; v_id bigint; v_kind text; v_label text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if coalesce((cfg->>'enabled')::boolean, false) is not true then return sbc.err('E_CLOSED'); end if;
  v_left := sbc.wheel_grant(v_emp);
  if v_left < 1 then return sbc.err('E_LIMIT'); end if;
  select sum(weight) into v_total from sbc.wheel_slots s
   where s.weight > 0 and (s.kind <> 'reward' or exists (select 1 from sbc.rewards r where r.id = s.reward_id and r.status = 'active' and r.stock > 0));
  if coalesce(v_total, 0) = 0 then return sbc.err('E_CLOSED'); end if;
  v_pick := random() * v_total;
  for w in select s.* from sbc.wheel_slots s
            where s.weight > 0 and (s.kind <> 'reward' or exists (select 1 from sbc.rewards r where r.id = s.reward_id and r.status = 'active' and r.stock > 0))
            order by s.slot loop
    v_pick := v_pick - w.weight;
    exit when v_pick < 0;
  end loop;
  if w.kind = 'reward' then
    update sbc.rewards set stock = stock - 1, updated_at = now() where id = w.reward_id and stock > 0;
    if not found then return sbc.err('E_OUT_OF_STOCK'); end if;               -- ชิ้นสุดท้ายโดนหมุนไปพร้อมกัน — ไม่เสียสิทธิ์
  end if;
  update sbc.wheel_bank set banked = banked - 1 where emp_id = v_emp;
  v_kind := w.kind; v_label := w.label_th;
  insert into sbc.wheel_spins(emp_id, slot, kind, label, points, reward_id) values (v_emp, w.slot, w.kind, w.label_th, w.points, w.reward_id) returning id into v_id;
  if w.kind = 'points' and w.points > 0 then
    v_bal := sbc.add_points(v_emp, w.points, 'WHEEL_SPIN', 'wheel_spin', v_id::text, w.label_th);
  elsif w.kind = 'reward' then
    -- ของในร้าน: สร้างรายการแลก (ไม่ใช้แต้ม) ให้ HR ดำเนินการเหมือนการแลกปกติ
    insert into sbc.redemptions(reward_id, emp_id, cost, note) values (w.reward_id, v_emp, 0, 'ได้จากวงล้อเสี่ยงโชค') returning id into v_red;
    update sbc.wheel_spins set redemption_id = v_red where id = v_id;
    perform sbc.log_event(v_emp, 'WHEEL_SPIN', 'wheel_spin', v_id::text, null, jsonb_build_object('slot', w.slot, 'reward', w.reward_id));
  else
    perform sbc.log_event(v_emp, 'WHEEL_SPIN', 'wheel_spin', v_id::text, null, jsonb_build_object('slot', w.slot, 'kind', w.kind));
    if w.kind = 'gift' then
      insert into sbc.notifications(emp_id, title, title_en, body, kind, ref_type)
      select distinct e.emp_id, '🎡 มีคนได้ของรางวัลจากวงล้อ: ' || w.label_th, '🎡 Wheel prize to hand over', 'เปิดแอดมิน > เกม เพื่อบันทึกว่ามอบแล้ว', 'system', 'wheel_admin'
        from sbc.employees e join sbc.role_perms rp on rp.role = e.role and rp.perm = 'rewards.manage' where e.status = 'active';
    end if;
  end if;
  return sbc.ok(jsonb_build_object('slot', w.slot, 'kind', v_kind, 'label_th', w.label_th, 'label_en', w.label_en, 'points', w.points,
    'balance', v_bal, 'spins', v_left - 1, 'redemption_id', v_red));
end $$;

create or replace function api.adm_games(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'rewards.manage');
  return sbc.ok(jsonb_build_object(
    'wheel', coalesce(sbc.setting('game.wheel'), '{}'::jsonb),
    'quiz', coalesce(sbc.setting('game.quiz'), '{}'::jsonb),
    'slots', coalesce((select jsonb_agg(to_jsonb(w) order by w.slot) from sbc.wheel_slots w), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'stock', r.stock) order by r.name) from sbc.rewards r where r.status = 'active'), '[]'::jsonb),
    'spins_today', (select count(*) from sbc.wheel_spins where at >= sbc.today_th()::timestamp at time zone 'Asia/Bangkok'),
    'gifts', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'label', s.label, 'at', s.at, 'fulfilled_at', s.fulfilled_at,
                 'name', sbc.display_name(e), 'emp_id', e.emp_id, 'dept', (select name_th from sbc.departments where id = e.dept_id)) order by s.fulfilled_at nulls first, s.at desc)
               from (select * from sbc.wheel_spins where kind = 'gift' order by at desc limit 100) s join sbc.employees e on e.emp_id = s.emp_id), '[]'::jsonb),
    'questions', coalesce((select jsonb_agg(to_jsonb(q) || jsonb_build_object('answers', (select count(*) from sbc.quiz_answers a where a.question_id = q.id),
                 'correct', (select count(*) from sbc.quiz_answers a where a.question_id = q.id and a.correct)) order by q.day nulls last, q.id desc)
               from sbc.quiz_questions q where q.status <> 'archived'), '[]'::jsonb),
    'today_question', (select q.id from sbc.quiz_questions q where q.id = sbc.quiz_pick(sbc.today_th()))));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- บันทึกวงล้อ: {enabled, mode, max_bank, slots:[{slot,label_th,label_en,kind,points,reward_id,weight,color} x5]}
create or replace function api.adm_wheel_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; s jsonb;
begin
  v_emp := sbc.admin_emp(p_token, 'rewards.manage');
  if coalesce(p_data->>'mode', 'daily') not in ('daily', 'accumulate') then return sbc.err('E_INVALID', jsonb_build_object('field', 'mode')); end if;
  for s in select * from jsonb_array_elements(coalesce(p_data->'slots', '[]'::jsonb)) loop
    if coalesce(btrim(s->>'label_th'), '') = '' then return sbc.err('E_INVALID', jsonb_build_object('field', 'label_th', 'slot', s->>'slot')); end if;
    if s->>'kind' = 'reward' and nullif(s->>'reward_id', '') is null then return sbc.err('E_INVALID', jsonb_build_object('field', 'reward_id', 'slot', s->>'slot')); end if;
    update sbc.wheel_slots set label_th = left(btrim(s->>'label_th'), 40), label_en = nullif(left(btrim(coalesce(s->>'label_en', '')), 40), ''),
           kind = coalesce(nullif(s->>'kind', ''), 'none'), points = case when s->>'kind' = 'points' then coalesce((s->>'points')::int, 0) else 0 end,
           reward_id = case when s->>'kind' = 'reward' then nullif(s->>'reward_id', '')::bigint end,
           weight = coalesce((s->>'weight')::int, 1), color = coalesce(nullif(s->>'color', ''), color), updated_at = now()
     where slot = (s->>'slot')::smallint;
  end loop;
  -- since = วันที่เปิดล่าสุด (เปลี่ยนเฉพาะตอนเปลี่ยนจากปิด → เปิด)
  perform sbc.put_setting('game.wheel', jsonb_build_object('enabled', coalesce((p_data->>'enabled')::boolean, false), 'mode', coalesce(p_data->>'mode', 'daily'),
            'max_bank', least(greatest(coalesce((p_data->>'max_bank')::int, 7), 1), 30),
            'since', case when coalesce((p_data->>'enabled')::boolean, false) and coalesce((sbc.setting('game.wheel')->>'enabled')::boolean, false)
                          then coalesce(sbc.setting('game.wheel')->>'since', sbc.today_th()::text) else sbc.today_th()::text end),
          'วงล้อเสี่ยงโชค: enabled · mode daily/accumulate · max_bank · since');
  perform sbc.log_event(null, 'WHEEL_SAVE', 'setting', 'game.wheel', null, p_data, v_emp, 'admin');
  return sbc.ok();
exception
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when invalid_text_representation or check_violation or foreign_key_violation then return sbc.err('E_INVALID', jsonb_build_object('detail', sqlerrm));
end $$;

create or replace function api.adm_wheel_fulfill(p_token text, p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; s sbc.wheel_spins%rowtype;
begin
  v_emp := sbc.admin_emp(p_token, 'rewards.manage');
  update sbc.wheel_spins set fulfilled_at = now(), fulfilled_by = v_emp where id = p_id and kind = 'gift' and fulfilled_at is null returning * into s;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  insert into sbc.notifications(emp_id, title, title_en, kind, ref_type) values (s.emp_id, '🎁 รับของรางวัลจากวงล้อแล้ว: ' || s.label, '🎁 Wheel prize handed over', 'redeem', 'games');
  perform sbc.log_event(s.emp_id, 'WHEEL_FULFILL', 'wheel_spin', p_id::text, null, null, v_emp, 'admin');
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ═══ 4) ควิซรายวัน ═══════════════════════════════════════════════════════════════
create table if not exists sbc.quiz_questions (
  id          bigint generated by default as identity primary key,
  question    text not null, question_en text,
  choices     jsonb not null,                                  -- ["…","…"] 2–4 ข้อ
  answer      smallint not null check (answer between 0 and 3),
  reason     text,
  day         date unique,                                     -- ตั้งให้ขึ้นวันเฉพาะ (ว่าง = อยู่ในคลังสุ่ม)
  status      text not null default 'active' check (status in ('active', 'archived')),
  created_by  text, created_at timestamptz not null default now()
);
create table if not exists sbc.quiz_answers (
  emp_id      text not null references sbc.employees(emp_id) on delete cascade,
  day         date not null,
  question_id bigint not null references sbc.quiz_questions(id) on delete cascade,
  choice      smallint not null,
  correct     boolean not null,
  at          timestamptz not null default now(),
  primary key (emp_id, day)
);

-- คำถามของวัน: ตั้งวันไว้ก่อน · ไม่มี = สุ่มจากคลังแบบเดียวกันทั้งบริษัท (คงที่ทั้งวัน)
create or replace function sbc.quiz_pick(p_day date)
returns bigint language sql stable set search_path = pg_catalog, sbc as $$
  select coalesce(
    (select id from sbc.quiz_questions where day = p_day and status = 'active'),
    (select id from sbc.quiz_questions where day is null and status = 'active'
      order by md5(id::text || p_day::text) limit 1))
$$;

create or replace function api.quiz_today(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; cfg jsonb := coalesce(sbc.setting('game.quiz'), '{}'::jsonb); v_day date := sbc.today_th(); q sbc.quiz_questions%rowtype; a sbc.quiz_answers%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if coalesce((cfg->>'enabled')::boolean, false) is not true then return sbc.ok(jsonb_build_object('enabled', false)); end if;
  select * into a from sbc.quiz_answers where emp_id = v_emp and day = v_day;
  -- ตอบแล้ว = โชว์ข้อที่ตอบไปจริง (แม้แอดมินจะเปลี่ยนคำถามของวันทีหลัง)
  select * into q from sbc.quiz_questions where id = coalesce(a.question_id, sbc.quiz_pick(v_day));
  if not found then return sbc.ok(jsonb_build_object('enabled', true, 'question', null)); end if;
  return sbc.ok(jsonb_build_object('enabled', true, 'points', coalesce((cfg->>'points')::int, 5),
    'question', jsonb_build_object('id', q.id, 'question', q.question, 'question_en', q.question_en, 'choices', q.choices),
    'answered', a.emp_id is not null,
    'mine', case when a.emp_id is not null then jsonb_build_object('choice', a.choice, 'correct', a.correct) end,
    'answer', case when a.emp_id is not null then q.answer end,
    'reason', case when a.emp_id is not null then q.reason end,
    'stats', case when a.emp_id is not null then (select jsonb_build_object('n', count(*), 'correct', count(*) filter (where correct)) from sbc.quiz_answers where day = v_day and question_id = q.id) end));
end $$;

create or replace function api.quiz_answer(p_token text, p_choice int)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; cfg jsonb := coalesce(sbc.setting('game.quiz'), '{}'::jsonb); v_day date := sbc.today_th(); q sbc.quiz_questions%rowtype;
        v_ok boolean; v_pts int := least(greatest(coalesce((cfg->>'points')::int, 5), 0), 1000); v_bal int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if coalesce((cfg->>'enabled')::boolean, false) is not true then return sbc.err('E_CLOSED'); end if;
  select * into q from sbc.quiz_questions where id = sbc.quiz_pick(v_day);
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if p_choice is null or p_choice < 0 or p_choice >= jsonb_array_length(q.choices) then return sbc.err('E_INVALID'); end if;
  v_ok := p_choice = q.answer;
  insert into sbc.quiz_answers(emp_id, day, question_id, choice, correct) values (v_emp, v_day, q.id, p_choice, v_ok) on conflict do nothing;
  if not found then return sbc.err('E_LIMIT'); end if;
  if v_ok and v_pts > 0 then v_bal := sbc.add_points(v_emp, v_pts, 'QUIZ_CORRECT', 'quiz', q.id::text);
  else perform sbc.log_event(v_emp, 'QUIZ_ANSWER', 'quiz', q.id::text, null, jsonb_build_object('correct', v_ok)); end if;
  return api.quiz_today(p_token) || jsonb_build_object('balance', v_bal);
end $$;

create or replace function api.adm_quiz_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'rewards.manage');
  perform sbc.put_setting('game.quiz', jsonb_build_object('enabled', coalesce((p_data->>'enabled')::boolean, false),
            'points', least(greatest(coalesce((p_data->>'points')::int, 5), 0), 1000)), 'ควิซรายวัน: enabled · points (แต้มเมื่อตอบถูก)');
  perform sbc.log_event(null, 'QUIZ_SAVE', 'setting', 'game.quiz', null, p_data, v_emp, 'admin');
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_quiz_question_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint := nullif(p_data->>'id', '')::bigint; v_ch jsonb;
begin
  v_emp := sbc.admin_emp(p_token, 'rewards.manage');
  if coalesce(btrim(p_data->>'question'), '') = '' then return sbc.err('E_INVALID', jsonb_build_object('field', 'question')); end if;
  select coalesce(jsonb_agg(btrim(c #>> '{}')), '[]'::jsonb) into v_ch from jsonb_array_elements(coalesce(p_data->'choices', '[]'::jsonb)) c where coalesce(btrim(c #>> '{}'), '') <> '';
  if jsonb_array_length(v_ch) not between 2 and 4 then return sbc.err('E_INVALID', jsonb_build_object('field', 'choices')); end if;
  if coalesce((p_data->>'answer')::int, -1) not between 0 and jsonb_array_length(v_ch) - 1 then return sbc.err('E_INVALID', jsonb_build_object('field', 'answer')); end if;
  if v_id is null then
    insert into sbc.quiz_questions(question, question_en, choices, answer, reason, day, status, created_by)
    values (btrim(p_data->>'question'), nullif(btrim(coalesce(p_data->>'question_en', '')), ''), v_ch, (p_data->>'answer')::int,
            nullif(btrim(coalesce(p_data->>'reason', '')), ''), nullif(p_data->>'day', '')::date, coalesce(nullif(p_data->>'status', ''), 'active'), v_emp)
    returning id into v_id;
  else
    update sbc.quiz_questions set question = btrim(p_data->>'question'), question_en = nullif(btrim(coalesce(p_data->>'question_en', '')), ''),
           choices = v_ch, answer = (p_data->>'answer')::int, reason = nullif(btrim(coalesce(p_data->>'reason', '')), ''),
           day = nullif(p_data->>'day', '')::date, status = coalesce(nullif(p_data->>'status', ''), 'active') where id = v_id;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
  end if;
  return sbc.ok(jsonb_build_object('id', v_id));
exception
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when unique_violation then return sbc.err('E_DUPLICATE', jsonb_build_object('field', 'day'));
  when invalid_text_representation or invalid_datetime_format or check_violation then return sbc.err('E_INVALID', jsonb_build_object('detail', sqlerrm));
end $$;

-- ═══ งานรายชั่วโมง (เขียนทับ 021): + แชมป์แผนกประจำเดือน ═══════════════════════════════
create or replace function api.sys_medals_run()
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
begin
  return sbc.ok(coalesce(sbc.medals_run_all(null, 'system'), '{}'::jsonb) || jsonb_build_object(
    'wishlist_notified', sbc.wishlist_notify(),
    'notify_batches', sbc.notify_flush(),
    'monthly_stars', sbc.monthly_stars_run(),
    'dept_champs', sbc.dept_battle_run()));
end $$;

insert into sbc.migrations(name) values ('027_games_battle') on conflict do nothing;
