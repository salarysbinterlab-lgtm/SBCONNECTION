-- =====================================================================
-- 092_mbti_admin_lock.sql — 🧠 SB MBTI: เล่นได้ครั้งเดียว + เมนูแอดมินรีเซ็ต + วิเคราะห์แนวโน้มบุคลากรบนแดชบอร์ด (#0222)
-- =====================================================================

insert into sbc.messages (code, th, en) values
  ('E_MBTI_LOCKED', 'คุณทำแบบทดสอบ MBTI ไปแล้ว (หากต้องการทำใหม่ กรุณาแจ้งแอดมินรีเซ็ตให้ครับ)', 'You have already completed the MBTI test (ask an admin to reset it)')
on conflict (code) do update set th = excluded.th, en = excluded.en;

insert into sbc.event_types (code, category, label_th, label_en, to_sheet) values
  ('MBTI_RESET', 'users', 'รีเซ็ตผล MBTI พนักงาน', 'Reset employee MBTI', false)
on conflict (code) do nothing;

-- ── 1) ล็อก api.mbti_save ให้ทำได้คนละ 1 ครั้ง (จนกว่าแอดมินจะกดรีเซ็ตให้) ──────────────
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
  if exists (select 1 from sbc.mbti_results where emp_id = v_emp) then
    return sbc.err('E_MBTI_LOCKED');
  end if;
  if v_b not in ('INTJ','INTP','ENTJ','ENTP','INFJ','INFP','ENFJ','ENFP','ISTJ','ISFJ','ESTJ','ESFJ','ISTP','ISFP','ESTP','ESFP') then
    return sbc.err('E_BAD_INPUT', 'รหัสบุคลิกภาพไม่ถูกต้อง');
  end if;
  if v_v not in ('A', 'T') then v_v := 'A'; end if;

  insert into sbc.mbti_results (emp_id, base_type, variant, scores, taken_count, updated_at)
  values (v_emp, v_b, v_v, coalesce(p_scores, '{}'::jsonb), 1, now());

  return api.mbti_get(p_token, v_emp);
end $$;

-- ── 2) แอดมิน: รายชื่อพนักงานทั้งหมด + สถานะ MBTI + กรองชื่อ/แผนก/ไทป์ ─────────────────
create or replace function api.adm_mbti_list(
  p_token  text,
  p_q      text default null,
  p_status text default 'all'
) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp    text;
  v_q      text := nullif(btrim(coalesce(p_q, '')), '');
  v_st     text := lower(coalesce(nullif(btrim(p_status), ''), 'all'));
  v_tot    int;
  v_tested int;
  v_items  jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.has_perm(v_emp, 'users.view') and not sbc.has_perm(v_emp, 'admin.view') then
    return sbc.err('E_FORBIDDEN');
  end if;

  select count(*)::int into v_tot from sbc.employees where status = 'active';
  select count(*)::int into v_tested
    from sbc.employees e join sbc.mbti_results m on m.emp_id = e.emp_id
   where e.status = 'active';

  select coalesce(jsonb_agg(row_obj order by tested desc, updated_at desc nulls last, name asc), '[]'::jsonb)
    into v_items
    from (
      select
        (m.emp_id is not null) as tested,
        m.updated_at,
        sbc.display_name(e) as name,
        jsonb_build_object(
          'emp_id',     e.emp_id,
          'name',       sbc.display_name(e),
          'nick_th',    e.nick_th,
          'avatar',     sbc.file_url(e.avatar_file, 96),
          'dept_th',    coalesce(d.name_th, ''),
          'pos_th',     coalesce(p.name_th, ''),
          'tested',     (m.emp_id is not null),
          'base_type',  m.base_type,
          'variant',    m.variant,
          'full_type',  m.full_type,
          'updated_at', m.updated_at
        ) as row_obj
      from sbc.employees e
      left join sbc.departments d on d.id = e.dept_id
      left join sbc.positions   p on p.id = e.position_id
      left join sbc.mbti_results m on m.emp_id = e.emp_id
      where e.status = 'active'
        and (v_st = 'all' or (v_st = 'tested' and m.emp_id is not null) or (v_st = 'pending' and m.emp_id is null))
        and (
          v_q is null
          or sbc.display_name(e) ilike '%' || v_q || '%'
          or coalesce(e.nick_th, '') ilike '%' || v_q || '%'
          or e.emp_id ilike '%' || v_q || '%'
          or coalesce(d.name_th, '') ilike '%' || v_q || '%'
          or coalesce(m.full_type, '') ilike '%' || v_q || '%'
        )
    ) q;

  return sbc.ok(jsonb_build_object(
    'total_emp', v_tot,
    'tested',    v_tested,
    'pending',   greatest(0, v_tot - v_tested),
    'items',     v_items
  ));
end $$;

-- ── 3) แอดมิน: รีเซ็ตผล MBTI รายบุคคลเพื่อให้พนักงานทำใหม่ได้ 1 ครั้ง ────────────────────
create or replace function api.adm_mbti_reset(p_token text, p_emp text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp text;
  v_old text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.has_perm(v_emp, 'users.view') and not sbc.has_perm(v_emp, 'admin.view') then
    return sbc.err('E_FORBIDDEN');
  end if;

  select full_type into v_old from sbc.mbti_results where emp_id = p_emp;
  delete from sbc.mbti_results where emp_id = p_emp;
  perform sbc.log_event(v_emp, 'MBTI_RESET', 'employee', p_emp, null,
    jsonb_build_object('old_type', coalesce(v_old, '')));

  return sbc.ok(jsonb_build_object('reset', true, 'emp_id', p_emp, 'old_type', v_old));
end $$;

-- ── 4) แอดมินแดชบอร์ด: วิเคราะห์แนวโน้มบุคลิกภาพบุคลากรทั้งบริษัท (Groups / 5 Axes / Dept) ──
create or replace function api.adm_mbti_overview(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp    text;
  v_tot    int;
  v_tested int;
  v_groups jsonb;
  v_axes   jsonb;
  v_types  jsonb;
  v_depts  jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.has_perm(v_emp, 'admin.view') then return sbc.err('E_FORBIDDEN'); end if;

  select count(*)::int into v_tot from sbc.employees where status = 'active';
  select count(*)::int into v_tested
    from sbc.mbti_results m join sbc.employees e on e.emp_id = m.emp_id
   where e.status = 'active';

  -- สัดส่วน 4 กลุ่มบุคลิกภาพ
  select coalesce(jsonb_agg(jsonb_build_object(
    'group', grp,
    'count', cnt,
    'pct',   case when v_tested > 0 then round((100.0 * cnt) / v_tested, 1) else 0 end
  ) order by cnt desc), '[]'::jsonb)
    into v_groups
    from (
      select
        case
          when m.base_type in ('INTJ','INTP','ENTJ','ENTP') then 'analysts'
          when m.base_type in ('INFJ','INFP','ENFJ','ENFP') then 'diplomats'
          when m.base_type in ('ISTJ','ISFJ','ESTJ','ESFJ') then 'sentinels'
          else 'explorers'
        end as grp,
        count(*)::int as cnt
      from sbc.mbti_results m join sbc.employees e on e.emp_id = m.emp_id
      where e.status = 'active'
      group by 1
    ) g;

  -- ค่าเฉลี่ย 5 มิติทั้งบริษัท (E/I, S/N, T/F, J/P, A/T)
  select jsonb_build_object(
    'e', coalesce(round(avg(coalesce((m.scores->>'e')::numeric, case when left(m.base_type,1)='E' then 65 else 35 end)), 1), 50),
    's', coalesce(round(avg(coalesce((m.scores->>'s')::numeric, case when substr(m.base_type,2,1)='S' then 65 else 35 end)), 1), 50),
    't', coalesce(round(avg(coalesce((m.scores->>'t')::numeric, case when substr(m.base_type,3,1)='T' then 65 else 35 end)), 1), 50),
    'j', coalesce(round(avg(coalesce((m.scores->>'j')::numeric, case when substr(m.base_type,4,1)='J' then 65 else 35 end)), 1), 50),
    'a', coalesce(round(avg(coalesce((m.scores->>'a')::numeric, case when m.variant='A' then 65 else 35 end)), 1), 50)
  )
    into v_axes
    from sbc.mbti_results m join sbc.employees e on e.emp_id = m.emp_id
   where e.status = 'active';

  -- อันดับไทป์ทั้งหมดในบริษัท
  select coalesce(jsonb_agg(jsonb_build_object(
    'type',  base_type,
    'count', cnt,
    'pct',   case when v_tested > 0 then round((100.0 * cnt) / v_tested, 1) else 0 end
  ) order by cnt desc, base_type asc), '[]'::jsonb)
    into v_types
    from (
      select m.base_type, count(*)::int as cnt
        from sbc.mbti_results m join sbc.employees e on e.emp_id = m.emp_id
       where e.status = 'active'
       group by m.base_type
    ) t;

  -- ไทป์เด่นประจำแต่ละแผนก
  select coalesce(jsonb_agg(jsonb_build_object(
    'dept',     dept_name,
    'tested',   tested_cnt,
    'top_type', top_type,
    'top_cnt',  top_cnt
  ) order by tested_cnt desc, dept_name asc), '[]'::jsonb)
    into v_depts
    from (
      select
        dept_name,
        sum(cnt)::int as tested_cnt,
        (array_agg(base_type order by cnt desc, base_type asc))[1] as top_type,
        max(cnt)::int as top_cnt
      from (
        select coalesce(d.name_th, 'ไม่ระบุแผนก') as dept_name, m.base_type, count(*)::int as cnt
          from sbc.mbti_results m
          join sbc.employees e on e.emp_id = m.emp_id
          left join sbc.departments d on d.id = e.dept_id
         where e.status = 'active'
         group by 1, 2
      ) sub
      group by dept_name
    ) dp;

  return sbc.ok(jsonb_build_object(
    'total_emp',    v_tot,
    'tested',       v_tested,
    'coverage_pct', case when v_tot > 0 then round((100.0 * v_tested) / v_tot, 1) else 0 end,
    'groups',       v_groups,
    'axes',         v_axes,
    'top_types',    v_types,
    'by_dept',      v_depts
  ));
end $$;

grant execute on function api.adm_mbti_list(text, text, text) to anon, authenticated;
grant execute on function api.adm_mbti_reset(text, text) to anon, authenticated;
grant execute on function api.adm_mbti_overview(text) to anon, authenticated;
