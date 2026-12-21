-- =====================================================================
-- 098_quiz_v2_schedule.sql — 🧠 ควิซรายวัน V2: ตั้งเวลาเปิด-ปิดล่วงหน้า · แต้มรายข้อ · ตอบได้ครั้งเดียว · เฉลยตอนท้าย (#0233)
--   1. ขยาย sbc.quiz_questions: points (แต้มรายข้อ), starts_at / ends_at (ว/ด/ป + เวลาทำงานอัตโนมัติ),
--      enabled (เปิด/ปิดรายข้อ), sort_order (ลำดับข้อ) และปลด unique(day) ให้ตั้งหลายข้อพร้อมกันได้!
--   2. เปลี่ยน PK ของ sbc.quiz_answers เป็น (emp_id, question_id) → ตอบได้ครั้งเดียวต่อข้อ 100%
--      ตอบครบทุกข้อที่เปิดอยู่ถึงจะเฉลยตอนท้าย (🟢 ถูก · 🔴 ที่ตอบผิด) กันแอบดูเฉลยก่อนตอบครบ!
-- =====================================================================

-- 1) ปลด unique เดิมของ day ใน sbc.quiz_questions เพื่อให้ตั้งหลายคำถามในวันเดียวกันได้
do $$
declare v_con text;
begin
  select conname into v_con
    from pg_constraint
   where conrelid = 'sbc.quiz_questions'::regclass
     and contype = 'u'
     and pg_get_constraintdef(oid) ilike '%(day)%';
  if v_con is not null then
    execute format('alter table sbc.quiz_questions drop constraint %I', v_con);
  end if;
end $$;

alter table sbc.quiz_questions
  add column if not exists points     int not null default 5 check (points between 0 and 1000),
  add column if not exists starts_at  timestamptz,
  add column if not exists ends_at    timestamptz,
  add column if not exists enabled    boolean not null default true,
  add column if not exists sort_order int not null default 0;

create index if not exists ix_quiz_q_sched on sbc.quiz_questions (status, enabled, starts_at, ends_at);

-- 2) เปลี่ยน PK ของ sbc.quiz_answers จาก (emp_id, day) → (emp_id, question_id)
--    เพื่อให้ 1 คนตอบคำถามแต่ละข้อได้ 1 ครั้งถาวร และตอบชุดหลายข้อในวันเดียวกันได้!
do $$
declare v_pk text;
begin
  -- เก็บเฉพาะแถวล่าสุดหากมี (emp_id, question_id) ซ้ำจากประวัติเก่า
  delete from sbc.quiz_answers a
   using sbc.quiz_answers b
   where a.emp_id = b.emp_id
     and a.question_id = b.question_id
     and (a.at < b.at or (a.at = b.at and a.ctid < b.ctid));

  select conname into v_pk
    from pg_constraint
   where conrelid = 'sbc.quiz_answers'::regclass
     and contype = 'p';
  if v_pk is not null then
    execute format('alter table sbc.quiz_answers drop constraint %I', v_pk);
  end if;
  alter table sbc.quiz_answers add primary key (emp_id, question_id);
end $$;

create index if not exists ix_quiz_ans_emp_day on sbc.quiz_answers (emp_id, day desc);

-- 3) Helper: คืนรายการ ID คำถามที่ "กำลังเปิดทำงานอยู่ตอนนี้" (ตามเวลา starts_at/ends_at หรือ day วันนี้ หรือคลังสุ่ม)
create or replace function sbc.quiz_active_ids(p_day date default sbc.today_th())
returns bigint[] language plpgsql stable set search_path = pg_catalog, sbc as $$
declare
  v_ids bigint[];
begin
  -- ลำดับ 1: คำถามที่ตั้งเวลา (starts_at/ends_at) หรือตั้งวัน (day = วันนี้) และกำลังเปิดอยู่ในช่วงเวลาตอนนี้
  select array_agg(q.id order by q.sort_order asc, q.starts_at asc nulls last, q.id asc)
    into v_ids
    from sbc.quiz_questions q
   where q.status = 'active'
     and q.enabled = true
     and (
       ((q.starts_at is not null or q.ends_at is not null)
        and (q.starts_at is null or now() >= q.starts_at)
        and (q.ends_at   is null or now() <= q.ends_at))
       or
       (q.starts_at is null and q.ends_at is null and q.day = p_day)
     );

  if v_ids is not null and array_length(v_ids, 1) > 0 then
    return v_ids;
  end if;

  -- ลำดับ 2: ถ้าไม่มีคำถามตามกำหนดเวลา → สุ่มจากคลังสุ่ม 1 ข้อประจำวันเหมือนเดิม
  select array_agg(id)
    into v_ids
    from (
      select q.id from sbc.quiz_questions q
       where q.status = 'active' and q.enabled = true
         and q.day is null and q.starts_at is null and q.ends_at is null
       order by md5(q.id::text || p_day::text) limit 1
    ) p;

  return coalesce(v_ids, '{}'::bigint[]);
end $$;

-- 4) api.quiz_today — คืนชุดคำถามทั้งหมดที่เปิดอยู่ตอนนี้ + ล็อกเฉลยไว้จนกว่าจะตอบครบทุกข้อ!
create or replace function api.quiz_today(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp      text;
  cfg        jsonb := coalesce(sbc.setting('game.quiz'), '{}'::jsonb);
  v_def_pts  int   := least(greatest(coalesce((cfg->>'points')::int, 5), 0), 1000);
  v_day      date  := sbc.today_th();
  v_ids      bigint[];
  v_total    int;
  v_ans_cnt  int;
  v_all_done boolean;
  v_correct  int;
  v_earned   int;
  v_next_at  timestamptz;
  v_items    jsonb;
  v_first    jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if coalesce((cfg->>'enabled')::boolean, false) is not true then
    return sbc.ok(jsonb_build_object('enabled', false));
  end if;

  v_ids := sbc.quiz_active_ids(v_day);
  v_total := coalesce(array_length(v_ids, 1), 0);

  -- หาเวลารอบถัดไปที่ตั้งล่วงหน้าไว้ (กรณีตอนนี้ยังไม่มีคำถามเปิดอยู่)
  select min(q.starts_at) into v_next_at
    from sbc.quiz_questions q
   where q.status = 'active' and q.enabled = true and q.starts_at > now();

  if v_total = 0 then
    return sbc.ok(jsonb_build_object(
      'enabled', true, 'points', v_def_pts, 'total', 0, 'answered_count', 0,
      'all_done', false, 'items', '[]'::jsonb, 'question', null, 'next_at', v_next_at
    ));
  end if;

  select
    count(a.question_id)::int,
    count(*) filter (where a.correct)::int,
    coalesce(sum(case when a.correct then coalesce(q.points, v_def_pts) else 0 end), 0)::int
    into v_ans_cnt, v_correct, v_earned
    from unnest(v_ids) with ordinality as u(qid, ord)
    join sbc.quiz_questions q on q.id = u.qid
    left join sbc.quiz_answers a on a.question_id = q.id and a.emp_id = v_emp;

  v_all_done := (v_ans_cnt >= v_total);

  -- ส่งรายการคำถามทั้งหมด (ซ่อน answer/reason ไว้จนกว่าจะตอบครบทุกข้อในชุด เพื่อเฉลยพร้อมกันตอนท้าย!)
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',          q.id,
    'question',    q.question,
    'question_en', q.question_en,
    'choices',     q.choices,
    'points',      coalesce(q.points, v_def_pts),
    'answered',    (a.question_id is not null),
    'my_choice',   a.choice,
    'correct',     case when v_all_done then a.correct else null end,
    'answer',      case when v_all_done then q.answer else null end,
    'reason',      case when v_all_done then q.reason else null end,
    'stats',       case when v_all_done then (
      select jsonb_build_object('n', count(*)::int, 'correct', count(*) filter (where correct)::int)
        from sbc.quiz_answers x where x.question_id = q.id
    ) else null end
  ) order by u.ord), '[]'::jsonb)
    into v_items
    from unnest(v_ids) with ordinality as u(qid, ord)
    join sbc.quiz_questions q on q.id = u.qid
    left join sbc.quiz_answers a on a.question_id = q.id and a.emp_id = v_emp;

  v_first := v_items -> 0;

  return sbc.ok(jsonb_build_object(
    'enabled',        true,
    'points',         (select coalesce(sum(coalesce(q.points, v_def_pts)), 0)::int from sbc.quiz_questions q where q.id = any(v_ids)),
    'total',          v_total,
    'answered_count', v_ans_cnt,
    'all_done',       v_all_done,
    'total_correct',  case when v_all_done then v_correct else null end,
    'earned_pts',     case when v_all_done then v_earned else null end,
    'next_at',        v_next_at,
    'items',          v_items,
    -- ช่องเดิมเพื่อความเข้ากันได้กับ pulse.js บนหน้าแรก
    'question',       v_first,
    'answered',       v_all_done
  ));
end $$;

-- 5) api.quiz_submit — ตอบได้ครั้งเดียวต่อข้อ (ป้องกันตอบซ้ำ 100%) + คิดแต้มตามแต้มรายข้อ
--    คง api.quiz_answer(text, int) ไว้ให้ตรงตาม v3_verify.sql (games_ready) ไม่มี overload ชนใน PostgREST!
create or replace function api.quiz_submit(
  p_token       text,
  p_question_id bigint,
  p_choice      int
) returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc, api as $$
declare
  v_emp     text;
  cfg       jsonb := coalesce(sbc.setting('game.quiz'), '{}'::jsonb);
  v_def_pts int   := least(greatest(coalesce((cfg->>'points')::int, 5), 0), 1000);
  v_day     date  := sbc.today_th();
  v_ids     bigint[];
  v_qid     bigint;
  q         sbc.quiz_questions%rowtype;
  v_ok      boolean;
  v_pts     int;
  v_bal     int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if coalesce((cfg->>'enabled')::boolean, false) is not true then return sbc.err('E_CLOSED'); end if;

  v_ids := sbc.quiz_active_ids(v_day);
  if coalesce(array_length(v_ids, 1), 0) = 0 then return sbc.err('E_NOT_FOUND'); end if;

  if p_question_id is not null then
    if not (p_question_id = any(v_ids)) then
      return sbc.err('E_CLOSED', 'คำถามนี้หมดเวลาหรือยังไม่เปิดให้ตอบ');
    end if;
    v_qid := p_question_id;
  else
    select u.qid into v_qid
      from unnest(v_ids) with ordinality as u(qid, ord)
     where not exists (select 1 from sbc.quiz_answers a where a.emp_id = v_emp and a.question_id = u.qid)
     order by u.ord limit 1;
    if v_qid is null then return sbc.err('E_LIMIT', 'คุณตอบควิซครบทุกข้อแล้ว'); end if;
  end if;

  select * into q from sbc.quiz_questions where id = v_qid;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if p_choice is null or p_choice < 0 or p_choice >= jsonb_array_length(q.choices) then
    return sbc.err('E_INVALID');
  end if;

  v_ok  := (p_choice = q.answer);
  v_pts := least(greatest(coalesce(q.points, v_def_pts), 0), 1000);

  insert into sbc.quiz_answers (emp_id, day, question_id, choice, correct)
  values (v_emp, v_day, q.id, p_choice, v_ok)
  on conflict (emp_id, question_id) do nothing;
  if not found then return sbc.err('E_LIMIT', 'คุณตอบคำถามข้อนี้ไปแล้ว (ตอบได้ครั้งเดียว)'); end if;

  if v_ok and v_pts > 0 then
    v_bal := sbc.add_points(v_emp, v_pts, 'QUIZ_CORRECT', 'quiz', q.id::text);
  else
    perform sbc.log_event(v_emp, 'QUIZ_ANSWER', 'quiz', q.id::text, null, jsonb_build_object('correct', v_ok));
  end if;

  return api.quiz_today(p_token) || jsonb_build_object('balance', v_bal);
end $$;

create or replace function api.quiz_answer(p_token text, p_choice int)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc, api as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return api.quiz_submit(p_token, null, p_choice);
end $$;

-- 6) แอดมิน: บันทึกคำถามควิซ (รองรับ points, starts_at, ends_at, enabled, sort_order)
create or replace function api.adm_quiz_question_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp    text;
  v_id     bigint := nullif(p_data->>'id', '')::bigint;
  v_ch     jsonb;
  v_pts    int    := least(greatest(coalesce(nullif(p_data->>'points', '')::int, 5), 0), 1000);
  v_st_at  timestamptz := nullif(btrim(coalesce(p_data->>'starts_at', '')), '')::timestamptz;
  v_en_at  timestamptz := nullif(btrim(coalesce(p_data->>'ends_at', '')), '')::timestamptz;
  v_en     boolean := coalesce((p_data->>'enabled')::boolean, true);
  v_sort   int     := coalesce(nullif(p_data->>'sort_order', '')::int, 0);
begin
  v_emp := sbc.admin_emp(p_token, 'rewards.manage');
  if coalesce(btrim(p_data->>'question'), '') = '' then
    return sbc.err('E_INVALID', jsonb_build_object('field', 'question'));
  end if;
  select coalesce(jsonb_agg(btrim(c #>> '{}')), '[]'::jsonb) into v_ch
    from jsonb_array_elements(coalesce(p_data->'choices', '[]'::jsonb)) c
   where coalesce(btrim(c #>> '{}'), '') <> '';
  if jsonb_array_length(v_ch) not between 2 and 4 then
    return sbc.err('E_INVALID', jsonb_build_object('field', 'choices'));
  end if;
  if coalesce((p_data->>'answer')::int, -1) not between 0 and jsonb_array_length(v_ch) - 1 then
    return sbc.err('E_INVALID', jsonb_build_object('field', 'answer'));
  end if;

  if v_id is null then
    insert into sbc.quiz_questions (question, question_en, choices, answer, reason, day, points, starts_at, ends_at, enabled, sort_order, status, created_by)
    values (
      btrim(p_data->>'question'),
      nullif(btrim(coalesce(p_data->>'question_en', '')), ''),
      v_ch,
      (p_data->>'answer')::int,
      nullif(btrim(coalesce(p_data->>'reason', '')), ''),
      nullif(p_data->>'day', '')::date,
      v_pts, v_st_at, v_en_at, v_en, v_sort,
      coalesce(nullif(p_data->>'status', ''), 'active'),
      v_emp
    ) returning id into v_id;
  else
    update sbc.quiz_questions
       set question    = btrim(p_data->>'question'),
           question_en = nullif(btrim(coalesce(p_data->>'question_en', '')), ''),
           choices     = v_ch,
           answer      = (p_data->>'answer')::int,
           reason      = nullif(btrim(coalesce(p_data->>'reason', '')), ''),
           day         = nullif(p_data->>'day', '')::date,
           points      = v_pts,
           starts_at   = v_st_at,
           ends_at     = v_en_at,
           enabled     = v_en,
           sort_order  = v_sort,
           status      = coalesce(nullif(p_data->>'status', ''), 'active')
     where id = v_id;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
  end if;

  return sbc.ok(jsonb_build_object('id', v_id));
exception
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when invalid_text_representation or invalid_datetime_format or check_violation then
    return sbc.err('E_INVALID', jsonb_build_object('detail', sqlerrm));
end $$;

-- 7) แอดมิน: อัปเดต api.adm_games ให้คืน active_ids เพื่อโชว์สถานะคำถามที่กำลังทำงานจริงตอนนี้
create or replace function api.adm_games(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp text;
  v_act bigint[];
begin
  v_emp := sbc.admin_emp(p_token, 'rewards.manage');
  v_act := sbc.quiz_active_ids(sbc.today_th());
  return sbc.ok(jsonb_build_object(
    'wheel', coalesce(sbc.setting('game.wheel'), '{}'::jsonb),
    'quiz', coalesce(sbc.setting('game.quiz'), '{}'::jsonb),
    'slots', coalesce((select jsonb_agg(to_jsonb(w) order by w.slot) from sbc.wheel_slots w), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'stock', r.stock) order by r.name) from sbc.rewards r where r.status = 'active'), '[]'::jsonb),
    'spins_today', (select count(*) from sbc.wheel_spins where at >= sbc.today_th()::timestamp at time zone 'Asia/Bangkok'),
    'gifts', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'label', s.label, 'at', s.at, 'fulfilled_at', s.fulfilled_at,
                 'name', sbc.display_name(e), 'emp_id', e.emp_id, 'dept', (select name_th from sbc.departments where id = e.dept_id)) order by s.fulfilled_at nulls first, s.at desc)
               from (select * from sbc.wheel_spins where kind = 'gift' order by at desc limit 100) s join sbc.employees e on e.emp_id = s.emp_id), '[]'::jsonb),
    'questions', coalesce((select jsonb_agg(to_jsonb(q) || jsonb_build_object(
                 'is_live', (q.id = any(v_act)),
                 'answers', (select count(*) from sbc.quiz_answers a where a.question_id = q.id),
                 'correct', (select count(*) from sbc.quiz_answers a where a.question_id = q.id and a.correct))
                 order by q.sort_order asc, q.starts_at desc nulls last, q.day desc nulls last, q.id desc)
               from sbc.quiz_questions q where q.status <> 'archived'), '[]'::jsonb),
    'active_ids', to_jsonb(v_act),
    'today_question', case when array_length(v_act, 1) > 0 then v_act[1] else null end));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- 8) แอดมิน: สวิตช์เปิด/ปิดคำถามรายข้อแบบ 1 คลิก
create or replace function api.adm_quiz_question_toggle(p_token text, p_id bigint, p_enabled boolean)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'rewards.manage');
  update sbc.quiz_questions set enabled = coalesce(p_enabled, true) where id = p_id;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  return sbc.ok(jsonb_build_object('id', p_id, 'enabled', coalesce(p_enabled, true)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

grant execute on function api.quiz_submit(text, bigint, int) to anon, authenticated;
grant execute on function api.quiz_answer(text, int) to anon, authenticated;
grant execute on function api.adm_quiz_question_toggle(text, bigint, boolean) to anon, authenticated;

notify pgrst, 'reload schema';
