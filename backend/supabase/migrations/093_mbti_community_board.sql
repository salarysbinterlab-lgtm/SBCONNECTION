-- =====================================================================
-- 093_mbti_community_board.sql — 🧠 แดชบอร์ด MBTI แบบ Interactive ฝั่งหน้าบ้าน (หน้าอันดับ #/ranking/mbti) (#0223)
--   · ส่งสัดส่วน % แยก 4 กลุ่ม + แยก 16 ไทป์ + การ์ดรายชื่อเพื่อนทุกคนที่ทำแบบทดสอบแล้ว
--   · เพื่อให้พนักงานคลิกดูเพื่อนในกลุ่มเดียวกัน / ไทป์เดียวกันได้แบบ Interactive
-- =====================================================================

create or replace function api.mbti_community(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp     text;
  v_tot_emp int;
  v_tested  int;
  v_mine    jsonb;
  v_groups  jsonb;
  v_types   jsonb;
  v_members jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  select count(*)::int into v_tot_emp from sbc.employees where status = 'active';
  select count(*)::int into v_tested
    from sbc.mbti_results m join sbc.employees e on e.emp_id = m.emp_id
   where e.status = 'active';

  select jsonb_build_object(
    'base_type', m.base_type,
    'variant',   m.variant,
    'full_type', m.full_type
  ) into v_mine
    from sbc.mbti_results m
   where m.emp_id = v_emp;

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

  select coalesce(jsonb_agg(jsonb_build_object(
    'emp_id',    e.emp_id,
    'name',      sbc.display_name(e),
    'nick_th',   e.nick_th,
    'avatar',    sbc.file_url(e.avatar_file, 96),
    'dept_th',   coalesce(d.name_th, ''),
    'dept_en',   coalesce(d.name_en, d.name_th, ''),
    'pos_th',    coalesce(p.name_th, ''),
    'base_type', m.base_type,
    'variant',   m.variant,
    'full_type', m.full_type,
    'me',        e.emp_id = v_emp
  ) order by (e.emp_id = v_emp) desc, m.updated_at desc), '[]'::jsonb)
    into v_members
    from sbc.mbti_results m
    join sbc.employees e on e.emp_id = m.emp_id
    left join sbc.departments d on d.id = e.dept_id
    left join sbc.positions   p on p.id = e.position_id
   where e.status = 'active';

  return sbc.ok(jsonb_build_object(
    'total_emp',    v_tot_emp,
    'total_tested', v_tested,
    'mine',         v_mine,
    'groups',       v_groups,
    'types',        v_types,
    'members',      v_members
  ));
end $$;

grant execute on function api.mbti_community(text) to anon, authenticated;
