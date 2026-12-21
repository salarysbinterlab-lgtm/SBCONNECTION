-- =====================================================================
-- 090_mbti.sql — 🧠 SB MBTI 32-Type Personality Card (16 Types × -A/-T)
--   · เก็บผลลัพธ์บุคลิกภาพรายคน (แสดงบนหน้าโปรไฟล์ของตัวเอง/เพื่อน + หน้าแรก Home)
--   · คำนวณ % ความหายากจริงภายในบริษัท SB Interlab + รายชื่อเพื่อนร่วมไทป์
-- =====================================================================

create table if not exists sbc.mbti_results (
  emp_id      text primary key references sbc.employees(emp_id) on update cascade on delete cascade,
  base_type   text not null check (base_type in (
    'INTJ','INTP','ENTJ','ENTP',
    'INFJ','INFP','ENFJ','ENFP',
    'ISTJ','ISFJ','ESTJ','ESFJ',
    'ISTP','ISFP','ESTP','ESFP'
  )),
  variant     text not null default 'A' check (variant in ('A', 'T')),
  full_type   text generated always as (base_type || '-' || variant) stored,
  scores      jsonb not null default '{}'::jsonb,
  taken_count int  not null default 1,
  updated_at  timestamptz not null default now()
);
create index if not exists ix_mbti_base on sbc.mbti_results (base_type);

-- ── 1) บันทึกผลแบบทดสอบ MBTI ของตัวเอง + คืนสถิติความหายากในบริษัท SB Interlab ─────────
create or replace function api.mbti_save(
  p_token   text,
  p_base    text,
  p_variant text,
  p_scores  jsonb default '{}'::jsonb
) returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc, api as $$
declare
  v_emp text;
  v_b   text := upper(btrim(coalesce(p_base, '')));
  v_v   text := upper(btrim(coalesce(p_variant, 'A')));
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if v_b not in ('INTJ','INTP','ENTJ','ENTP','INFJ','INFP','ENFJ','ENFP','ISTJ','ISFJ','ESTJ','ESFJ','ISTP','ISFP','ESTP','ESFP') then
    return sbc.err('E_BAD_INPUT', 'รหัสบุคลิกภาพไม่ถูกต้อง');
  end if;
  if v_v not in ('A', 'T') then v_v := 'A'; end if;

  insert into sbc.mbti_results (emp_id, base_type, variant, scores, taken_count, updated_at)
  values (v_emp, v_b, v_v, coalesce(p_scores, '{}'::jsonb), 1, now())
  on conflict (emp_id) do update set
    base_type   = excluded.base_type,
    variant     = excluded.variant,
    scores      = excluded.scores,
    taken_count = sbc.mbti_results.taken_count + 1,
    updated_at  = now();

  return api.mbti_get(p_token, v_emp);
end $$;

-- ── 2) ดึงผล MBTI ของตัวเองหรือเพื่อน + สัดส่วน % ในบริษัท SB + เพื่อนไทป์เดียวกัน ──────
create or replace function api.mbti_get(p_token text, p_emp text default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp   text;
  v_tgt   text;
  v_r     sbc.mbti_results%rowtype;
  v_tot   int;
  v_same  int;
  v_peers jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  v_tgt := coalesce(nullif(btrim(p_emp), ''), v_emp);

  select * into v_r from sbc.mbti_results where emp_id = v_tgt;
  if not found then
    return sbc.ok(jsonb_build_object('has_result', false, 'emp_id', v_tgt));
  end if;

  select count(*)::int into v_tot from sbc.mbti_results;
  select count(*)::int into v_same from sbc.mbti_results where base_type = v_r.base_type;

  select coalesce(jsonb_agg(jsonb_build_object(
    'emp_id', m.emp_id,
    'name', sbc.display_name(e),
    'avatar', sbc.file_url(e.avatar_file, 96),
    'full_type', m.full_type
  ) order by m.updated_at desc), '[]'::jsonb)
    into v_peers
    from (select * from sbc.mbti_results where base_type = v_r.base_type and emp_id <> v_tgt order by updated_at desc limit 8) m
    join sbc.employees e on e.emp_id = m.emp_id;

  return sbc.ok(jsonb_build_object(
    'has_result', true,
    'emp_id', v_r.emp_id,
    'base_type', v_r.base_type,
    'variant', v_r.variant,
    'full_type', v_r.full_type,
    'scores', v_r.scores,
    'taken_count', v_r.taken_count,
    'updated_at', v_r.updated_at,
    'company', jsonb_build_object(
      'total', v_tot,
      'same', v_same,
      'pct', case when v_tot > 0 then round((100.0 * v_same) / v_tot, 1) else 0 end,
      'peers', v_peers
    )
  ));
end $$;

-- ── 3) สถิติภาพรวม MBTI ทั้งบริษัท SB Interlab ────────────────────────────────────────
create or replace function api.mbti_stats(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp  text;
  v_tot  int;
  v_dist jsonb;
  v_mine jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  select count(*)::int into v_tot from sbc.mbti_results;
  select coalesce(jsonb_agg(jsonb_build_object(
    'type', base_type,
    'count', cnt,
    'pct', case when v_tot > 0 then round((100.0 * cnt) / v_tot, 1) else 0 end
  ) order by cnt desc, base_type), '[]'::jsonb)
    into v_dist
    from (select base_type, count(*)::int as cnt from sbc.mbti_results group by base_type) q;

  select jsonb_build_object('base_type', base_type, 'variant', variant, 'full_type', full_type, 'scores', scores, 'updated_at', updated_at)
    into v_mine from sbc.mbti_results where emp_id = v_emp;

  return sbc.ok(jsonb_build_object(
    'total', v_tot,
    'dist', v_dist,
    'mine', v_mine
  ));
end $$;
