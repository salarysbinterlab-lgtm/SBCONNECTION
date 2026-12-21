-- =====================================================================
-- 096_post_forms.sql — 🗳️ โหมดโหวต / ให้คะแนนดาว 1–5 / Google Form ใต้โพสแอดมิน (#0230)
--   · รองรับ 3 โหมด: 'vote' (ปุ่มแข่งโหวตเลือก 1..N คน), 'rating' (ให้ดาว 1–5 ⭐), 'form' (ผสมปุ่ม+ดาว+ข้อความ)
--   · 1 คน = 1 สิทธิ์ต่อโพส (primary key news_id, emp_id) กันโหวตซ้ำ 100%
--   · แอดมินดูผลคะแนนเรียลไทม์ + อันดับผู้ชนะ + รายชื่อผู้โหวต & Export CSV ได้
-- =====================================================================

insert into sbc.event_types (code, category, label_th, label_en, to_sheet) values
  ('POST_FORM_SUBMIT', 'news', 'โหวต/ส่งแบบฟอร์มใต้โพส', 'Post form vote/rating', false)
on conflict (code) do nothing;

create table if not exists sbc.post_forms (
  news_id      bigint primary key references sbc.news(id) on delete cascade,
  enabled      boolean not null default false,
  title        text not null default '',
  mode         text not null default 'vote' check (mode in ('vote', 'rating', 'form')),
  max_pick     int  not null default 1 check (max_pick between 1 and 10),
  show_results boolean not null default true,
  closed       boolean not null default false,
  items        jsonb not null default '[]'::jsonb,
  updated_at   timestamptz not null default now()
);

create table if not exists sbc.post_form_responses (
  news_id    bigint not null references sbc.news(id) on delete cascade,
  emp_id     text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  answers    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (news_id, emp_id)
);
create index if not exists ix_post_form_resp_news on sbc.post_form_responses (news_id, created_at desc);

-- ── 1) ดึงแบบฟอร์ม/โหวตใต้โพส + ผลคะแนนสด (ฝั่งพนักงาน & แอดมิน) ────────────────────────
create or replace function api.post_form_get(p_token text, p_news_id bigint)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp    text;
  v_f      sbc.post_forms%rowtype;
  v_mine   jsonb;
  v_tot    int;
  v_picks  jsonb;
  v_stars  jsonb;
  v_cansee boolean;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  select * into v_f from sbc.post_forms where news_id = p_news_id;
  if not found then
    return sbc.ok(jsonb_build_object('has_form', false));
  end if;

  select answers into v_mine from sbc.post_form_responses where news_id = p_news_id and emp_id = v_emp;
  select count(*)::int into v_tot from sbc.post_form_responses where news_id = p_news_id;

  v_cansee := v_f.show_results or sbc.has_perm(v_emp, 'news.manage') or sbc.has_perm(v_emp, 'admin.view');

  if v_cansee then
    -- นับคะแนนโหวตปุ่มเลือก (picks array)
    select coalesce(jsonb_object_agg(opt_id, cnt), '{}'::jsonb)
      into v_picks
      from (
        select x as opt_id, count(*)::int as cnt
          from sbc.post_form_responses r,
               jsonb_array_elements_text(coalesce(r.answers->'picks', '[]'::jsonb)) x
         where r.news_id = p_news_id
         group by x
      ) q;

    -- ค่าเฉลี่ยดาว 1–5 ต่อหัวข้อ (stars object)
    select coalesce(jsonb_object_agg(opt_id, jsonb_build_object('avg', avg_val, 'count', cnt, 'sum', sum_val)), '{}'::jsonb)
      into v_stars
      from (
        select kv.key as opt_id,
               round(avg((kv.value)::numeric), 2) as avg_val,
               count(*)::int as cnt,
               sum((kv.value)::numeric) as sum_val
          from sbc.post_form_responses r,
               jsonb_each_text(coalesce(r.answers->'stars', '{}'::jsonb)) kv
         where r.news_id = p_news_id and kv.value ~ '^[1-5]$'
         group by kv.key
      ) q;
  else
    v_picks := '{}'::jsonb;
    v_stars := '{}'::jsonb;
  end if;

  return sbc.ok(jsonb_build_object(
    'has_form', true,
    'form', jsonb_build_object(
      'news_id',      v_f.news_id,
      'enabled',      v_f.enabled,
      'title',        v_f.title,
      'mode',         v_f.mode,
      'max_pick',     v_f.max_pick,
      'show_results', v_f.show_results,
      'closed',       v_f.closed,
      'items',        v_f.items
    ),
    'submitted',   (v_mine is not null),
    'my_answers',  v_mine,
    'can_see_res', v_cansee,
    'stats', jsonb_build_object(
      'total_voters', v_tot,
      'picks',        v_picks,
      'stars',        v_stars
    )
  ));
end $$;

-- ── 2) ส่งผลโหวต / ให้คะแนนดาว / แบบฟอร์ม (1 คน = 1 สิทธิ์ต่อโพส) ───────────────────────
create or replace function api.post_form_submit(p_token text, p_news_id bigint, p_answers jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc, api as $$
declare
  v_emp text;
  v_f   sbc.post_forms%rowtype;
  v_pn  int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  select * into v_f from sbc.post_forms where news_id = p_news_id and enabled = true;
  if not found then return sbc.err('E_NOT_FOUND', 'โพสนี้ไม่ได้เปิดโหมดโหวต/แบบฟอร์ม'); end if;
  if v_f.closed then return sbc.err('E_CLOSED', 'ปิดรับโหวต/คำตอบสำหรับโพสนี้แล้ว'); end if;

  if exists (select 1 from sbc.post_form_responses where news_id = p_news_id and emp_id = v_emp) then
    return sbc.err('E_ALREADY', 'คุณได้ส่งคำตอบ/โหวตสำหรับโพสนี้ไปแล้ว');
  end if;

  v_pn := case when jsonb_typeof(p_answers->'picks') = 'array' then jsonb_array_length(p_answers->'picks') else 0 end;
  if v_pn > v_f.max_pick then
    return sbc.err('E_BAD_INPUT', 'เลือกเกินจำนวนสิทธิ์ที่กำหนด');
  end if;

  insert into sbc.post_form_responses (news_id, emp_id, answers)
  values (p_news_id, v_emp, coalesce(p_answers, '{}'::jsonb));

  perform sbc.log_event(v_emp, 'POST_FORM_SUBMIT', 'news', p_news_id::text, null,
    jsonb_build_object('mode', v_f.mode));

  return api.post_form_get(p_token, p_news_id);
end $$;

-- ── 3) แอดมิน: บันทึกการตั้งค่าโหมดโหวต/ดาว/ฟอร์มใต้โพส ──────────────────────────────────
create or replace function api.adm_post_form_save(p_token text, p_news_id bigint, p_form jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp  text;
  v_mode text;
  v_maxp int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.has_perm(v_emp, 'news.manage') then return sbc.err('E_FORBIDDEN'); end if;

  v_mode := coalesce(nullif(btrim(p_form->>'mode'), ''), 'vote');
  if v_mode not in ('vote', 'rating', 'form') then v_mode := 'vote'; end if;
  v_maxp := greatest(1, least(10, coalesce((p_form->>'max_pick')::int, 1)));

  insert into sbc.post_forms (news_id, enabled, title, mode, max_pick, show_results, closed, items, updated_at)
  values (
    p_news_id,
    coalesce((p_form->>'enabled')::boolean, false),
    coalesce(p_form->>'title', ''),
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

  return sbc.ok(jsonb_build_object('saved', true, 'news_id', p_news_id));
end $$;

-- ── 4) แอดมิน: ดูสรุปอันดับผลโหวต/ดาว + รายชื่อผู้ตอบทั้งหมด (Export CSV ได้) ───────────────
create or replace function api.adm_post_form_report(p_token text, p_news_id bigint)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc, api as $$
declare
  v_emp  text;
  v_base jsonb;
  v_rows jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.has_perm(v_emp, 'news.manage') and not sbc.has_perm(v_emp, 'admin.view') then
    return sbc.err('E_FORBIDDEN');
  end if;

  v_base := api.post_form_get(p_token, p_news_id);

  select coalesce(jsonb_agg(jsonb_build_object(
    'emp_id',     e.emp_id,
    'name',       sbc.display_name(e),
    'dept_th',    coalesce(d.name_th, ''),
    'answers',    r.answers,
    'created_at', r.created_at
  ) order by r.created_at desc), '[]'::jsonb)
    into v_rows
    from sbc.post_form_responses r
    join sbc.employees e on e.emp_id = r.emp_id
    left join sbc.departments d on d.id = e.dept_id
   where r.news_id = p_news_id;

  return sbc.ok(jsonb_build_object(
    'summary', v_base->'data',
    'rows',    v_rows
  ));
end $$;

grant execute on function api.post_form_get(text, bigint) to anon, authenticated;
grant execute on function api.post_form_submit(text, bigint, jsonb) to anon, authenticated;
grant execute on function api.adm_post_form_save(text, bigint, jsonb) to anon, authenticated;
grant execute on function api.adm_post_form_report(text, bigint) to anon, authenticated;

notify pgrst, 'reload schema';
