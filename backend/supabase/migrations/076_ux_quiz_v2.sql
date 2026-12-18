-- =====================================================================
-- 076_ux_quiz_v2.sql — V3.5 Phase 1:
--   1) api.quiz_streak(p_token): นับ Quiz Streak ต่อเนื่อง + ประวัติ 7 วันล่าสุดสำหรับแชร์แบบ Wordle
--   2) api.cmdk_search(p_token, p_q): ค้นหาด่วนสำหรับ Command Palette (Ctrl+K) ข้ามคน/ข่าว/ภารกิจ/รางวัล
-- =====================================================================

create or replace function api.quiz_streak(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_today date := sbc.today_th();
        v_cur int := 0; v_total int := 0; v_ok int := 0;
        v_d date; v_rec jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  select count(*), count(*) filter (where correct) into v_total, v_ok
    from sbc.quiz_answers where emp_id = v_emp;

  -- นับจำนวนวันต่อเนื่องย้อนหลังจากวันนี้ (หรือเมื่อวานถ้าวันนี้ยังไม่ตอบ)
  v_d := case when exists (select 1 from sbc.quiz_answers where emp_id = v_emp and day = v_today)
              then v_today else v_today - 1 end;
  while exists (select 1 from sbc.quiz_answers where emp_id = v_emp and day = v_d) loop
    v_cur := v_cur + 1;
    v_d := v_d - 1;
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object('day', q.day, 'correct', q.correct) order by q.day asc), '[]'::jsonb)
    into v_rec
    from (select day, correct from sbc.quiz_answers where emp_id = v_emp order by day desc limit 7) q;

  return sbc.ok(jsonb_build_object(
    'streak', v_cur,
    'total', v_total,
    'correct', v_ok,
    'recent', v_rec
  ));
end $$;

create or replace function api.cmdk_search(p_token text, p_q text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint; v_q text := btrim(coalesce(p_q, '')); v_like text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if length(v_q) < 1 then
    return sbc.ok(jsonb_build_object('people', '[]'::jsonb, 'news', '[]'::jsonb, 'missions', '[]'::jsonb, 'rewards', '[]'::jsonb));
  end if;
  v_like := '%' || replace(replace(v_q, '%', '\%'), '_', '\_') || '%';
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;

  return sbc.ok(jsonb_build_object(
    'people', coalesce((
      select jsonb_agg(jsonb_build_object(
               'emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick', e.nick_th,
               'dept', d.name_th, 'avatar', sbc.file_url(e.avatar_file, 64)) order by sbc.display_name(e))
        from (select e.* from sbc.employees e left join sbc.departments d on d.id = e.dept_id
               where e.status = 'active'
                 and (e.emp_id ilike v_like or e.first_th ilike v_like or e.last_th ilike v_like
                      or coalesce(e.nick_th, '') ilike v_like or coalesce(e.first_en, '') ilike v_like
                      or coalesce(d.name_th, '') ilike v_like)
               order by e.first_th limit 5) e
        left join sbc.departments d on d.id = e.dept_id
    ), '[]'::jsonb),
    'news', coalesce((
      select jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'points', n.points) order by n.publish_at desc)
        from (select id, title, points, publish_at from sbc.news
               where status = 'active' and not pinned and publish_at <= now() and (expire_at is null or expire_at > now())
                 and (title ilike v_like or coalesce(title_en, '') ilike v_like)
               order by publish_at desc limit 5) n
    ), '[]'::jsonb),
    'missions', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'points', m.points) order by m.id desc)
        from (select id, title, points from sbc.missions
               where status = 'active' and (start_at is null or start_at <= now()) and (end_at is null or end_at > now())
                 and (dept_id is null or dept_id = v_dept)
                 and (title ilike v_like or coalesce(title_en, '') ilike v_like)
               order by id desc limit 5) m
    ), '[]'::jsonb),
    'rewards', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'cost', r.cost, 'stock', r.stock) order by r.sort, r.id)
        from (select id, name, cost, stock, sort from sbc.rewards
               where status = 'active' and (name ilike v_like or coalesce(name_en, '') ilike v_like)
               order by sort, id limit 5) r
    ), '[]'::jsonb)
  ));
end $$;

insert into sbc.migrations(name) values ('076_ux_quiz_v2') on conflict do nothing;
notify pgrst, 'reload schema';
