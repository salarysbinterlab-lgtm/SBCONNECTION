-- =============================================================================
-- 065_profile_games_kudos.sql — Phase 2: ประวัติวงล้อ/ควิซทั้งบริษัท + ชื่นชมวันละ 2 ครั้ง
-- -----------------------------------------------------------------------------
--   ข้อ 16: api.wheel_history / api.quiz_history (5 ลำดับล่าสุด + ดูทั้งหมด พร้อมชื่อ แผนก รางวัล/ผล)
--   ข้อ 17: ปรับ kudos.daily_limit = 2 (ชื่นชมเพื่อนได้วันละ 2 ครั้ง)
-- =============================================================================

-- ── 1) ข้อ 17: จำกัดชื่นชมเพื่อนวันละ 2 ครั้ง ─────────────────────────────────────
insert into sbc.settings(key, value, description, is_public, level)
values ('kudos.daily_limit', '2'::jsonb, 'จำนวนครั้งที่ชื่นชมเพื่อนได้ต่อวัน (2 ครั้ง/วัน)', false, 'admin')
on conflict (key) do update
  set value = '2'::jsonb,
      description = 'จำนวนครั้งที่ชื่นชมเพื่อนได้ต่อวัน (2 ครั้ง/วัน)',
      updated_at = now();

-- ── 2) ข้อ 16: ดัชนีสำหรับดึงประวัติวงล้อและควิซทั้งบริษัท ─────────────────────────
create index if not exists wheel_spins_id_desc_ix on sbc.wheel_spins (id desc);
create index if not exists quiz_answers_at_desc_ix on sbc.quiz_answers (at desc);

-- ── 3) api.wheel_history: ประวัติคนหมุนวงล้อทั้งหมด (ชื่อ แผนก รางวัล เวลา) ─────────
create or replace function api.wheel_history(p_token text, p_limit int default 5, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp   text;
  v_lim   int := least(greatest(coalesce(p_limit, 5), 1), 100);
  v_off   int := greatest(coalesce(p_offset, 0), 0);
  v_total int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select count(*) into v_total from sbc.wheel_spins;
  return sbc.ok(jsonb_build_object(
    'total', v_total,
    'has_more', (v_off + v_lim) < v_total,
    'items', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object(
        'id', ws.id,
        'emp_id', e.emp_id,
        'name', sbc.display_name(e),
        'nick_th', e.nick_th,
        'avatar', sbc.file_url(e.avatar_file, 128),
        'dept_th', d.name_th,
        'dept_en', d.name_en,
        'kind', ws.kind,
        'label', ws.label,
        'points', ws.points,
        'fulfilled', ws.fulfilled_at is not null,
        'at', ws.at
      ) x
      from sbc.wheel_spins ws
      join sbc.employees e on e.emp_id = ws.emp_id
      left join sbc.departments d on d.id = e.dept_id
      order by ws.id desc
      limit v_lim offset v_off
    ) t), '[]'::jsonb)
  ));
end $$;

-- ── 4) api.quiz_history: ประวัติคนร่วมตอบควิซทั้งหมด (ชื่อ แผนก ผลถูก/ผิด ไม่เฉลยคำตอบ) ──
create or replace function api.quiz_history(p_token text, p_limit int default 5, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp   text;
  v_lim   int := least(greatest(coalesce(p_limit, 5), 1), 100);
  v_off   int := greatest(coalesce(p_offset, 0), 0);
  v_total int;
  v_pts   int := coalesce((sbc.setting('game.quiz', '{"points":5}'::jsonb)->>'points')::int, 5);
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select count(*) into v_total from sbc.quiz_answers;
  return sbc.ok(jsonb_build_object(
    'total', v_total,
    'has_more', (v_off + v_lim) < v_total,
    'items', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object(
        'day', qa.day,
        'emp_id', e.emp_id,
        'name', sbc.display_name(e),
        'nick_th', e.nick_th,
        'avatar', sbc.file_url(e.avatar_file, 128),
        'dept_th', d.name_th,
        'dept_en', d.name_en,
        'correct', qa.correct,
        'points', case when qa.correct then v_pts else 0 end,
        'at', qa.at
      ) x
      from sbc.quiz_answers qa
      join sbc.employees e on e.emp_id = qa.emp_id
      left join sbc.departments d on d.id = e.dept_id
      order by qa.at desc
      limit v_lim offset v_off
    ) t), '[]'::jsonb)
  ));
end $$;

insert into sbc.migrations(name) values ('065_profile_games_kudos') on conflict do nothing;
notify pgrst, 'reload schema';
