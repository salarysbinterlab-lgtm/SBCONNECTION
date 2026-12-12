-- =============================================================================
-- 032_rank_boards.sql — อันดับเพิ่ม 3 กระดาน (หน้าอันดับ): 🔥 คู่ไฟ · 🎯 ภารกิจที่สำเร็จ · 📰 อ่านข่าว
-- -----------------------------------------------------------------------------
--   api.rank_board(token, kind, period, offset, limit)
--     kind = 'fire'     : คู่แชทที่ไฟติดอยู่/รอกู้ (≥ min_show) เรียงไฟปัจจุบัน → ไฟสูงสุด → เริ่มก่อน · ไม่มีช่วงเวลา (สถานะตอนนี้)
--            'missions' : จำนวนภารกิจที่อนุมัติแล้วในช่วง (เสมอ → แต้มจากภารกิจ → ทำครบก่อน)
--            'news'     : จำนวนข่าวที่อ่านในช่วง (เสมอ → อ่านถึงก่อน)
--     period = month / year / all (เวลาไทย) · offset/limit = แบ่งหน้า (ปุ่ม "ดูทั้งหมด") สูงสุด 100 ต่อครั้ง
--     คืน { kind, period, participants, items[], me } · me = แถวของฉัน (คู่ไฟ = คู่ที่อันดับดีที่สุดของฉัน)
--   นับเฉพาะพนักงานที่ยังใช้งาน · ทั้งบริษัทเห็น (เหมือนอันดับแต้ม · ตราคู่ไฟเปิดให้ทั้งบริษัทเห็นอยู่แล้ว)
-- =============================================================================

create or replace function api.rank_board(p_token text, p_kind text, p_period text default 'month', p_offset int default 0, p_limit int default 10)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_per text; v_from timestamptz; v_off int := greatest(coalesce(p_offset, 0), 0); v_lim int := least(greatest(coalesce(p_limit, 10), 1), 100);
        v_min int := sbc.fire_min_show();
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if p_kind not in ('fire', 'missions', 'news') then return sbc.err('E_INVALID', jsonb_build_object('field', 'kind')); end if;
  v_per := case when p_kind = 'fire' then 'now' when p_period in ('month', 'year', 'all') then p_period else 'month' end;
  v_from := case v_per when 'month' then date_trunc('month', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok'
                       when 'year'  then date_trunc('year',  now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok'
                       else '-infinity'::timestamptz end;

  -- ── คู่ไฟ ──
  if p_kind = 'fire' then
    return (with f as (
      select c.room, c.emp_a, c.emp_b, c.count, c.best, c.started_on,
             row_number() over (order by c.count desc, c.best desc, c.started_on nulls last, c.room) rk
        from sbc.chat_fires c
        join sbc.employees a on a.emp_id = c.emp_a and a.status = 'active'
        join sbc.employees b on b.emp_id = c.emp_b and b.status = 'active'
       where c.count >= v_min and sbc.fire_status(c.last_day, c.gap_day, c.count, c.room) in ('ok', 'pending')
    ), card as (
      select f.rk, f.room, f.emp_a, f.emp_b, jsonb_build_object('rank', f.rk, 'room', f.room, 'score', f.count, 'best', f.best,
               'a', sbc.person_card(a), 'b', sbc.person_card(b), 'tier', sbc.fire_tier_json(f.count),
               'me', v_emp in (f.emp_a, f.emp_b)) j
        from f join sbc.employees a on a.emp_id = f.emp_a join sbc.employees b on b.emp_id = f.emp_b
    )
    select sbc.ok(jsonb_build_object('kind', 'fire', 'period', v_per,
      'participants', (select count(*) from card),
      'items', coalesce((select jsonb_agg(c.j || jsonb_build_object('pet', sbc.fire_json(c.room, c.emp_a)->'pet') order by c.rk)
                           from card c where c.rk > v_off and c.rk <= v_off + v_lim), '[]'::jsonb),
      'me', (select c.j || jsonb_build_object('pet', sbc.fire_json(c.room, c.emp_a)->'pet') from card c
              where v_emp in (c.emp_a, c.emp_b) order by c.rk limit 1)))
    from (select 1) z);
  end if;

  -- ── รายคน: ภารกิจ / ข่าว ──
  return (with s as (
    select e.emp_id,
           case when p_kind = 'missions'
                then (select count(*) from sbc.mission_submissions ms where ms.emp_id = e.emp_id and ms.status = 'approved'
                        and coalesce(ms.reviewed_at, ms.created_at) >= v_from)
                else (select count(*) from sbc.news_reads nr where nr.emp_id = e.emp_id and nr.at >= v_from) end score,
           case when p_kind = 'missions'
                then (select coalesce(sum(ms.points), 0) from sbc.mission_submissions ms where ms.emp_id = e.emp_id and ms.status = 'approved'
                        and coalesce(ms.reviewed_at, ms.created_at) >= v_from)
                else 0 end tie,
           case when p_kind = 'missions'
                then (select max(coalesce(ms.reviewed_at, ms.created_at)) from sbc.mission_submissions ms where ms.emp_id = e.emp_id and ms.status = 'approved'
                        and coalesce(ms.reviewed_at, ms.created_at) >= v_from)
                else (select max(nr.at) from sbc.news_reads nr where nr.emp_id = e.emp_id and nr.at >= v_from) end last_at
      from sbc.employees e where e.status = 'active'
  ), r as (
    select s.*, row_number() over (order by score desc, tie desc, last_at nulls last, emp_id) rk from s where score > 0
  ), card as (
    select r.rk, r.emp_id, jsonb_build_object('rank', r.rk, 'score', r.score, 'points', r.tie, 'emp_id', e.emp_id, 'name', sbc.display_name(e),
             'nick_th', e.nick_th, 'nick_en', e.nick_en, 'dept_th', d.name_th, 'dept_en', d.name_en,
             'avatar', sbc.file_url(e.avatar_file, 128), 'me', e.emp_id = v_emp) j
      from r join sbc.employees e on e.emp_id = r.emp_id left join sbc.departments d on d.id = e.dept_id
  )
  select sbc.ok(jsonb_build_object('kind', p_kind, 'period', v_per,
    'participants', (select count(*) from card),
    'items', coalesce((select jsonb_agg(j order by rk) from card where rk > v_off and rk <= v_off + v_lim), '[]'::jsonb),
    'me', (select j from card where emp_id = v_emp)))
  from (select 1) z);
end $$;

insert into sbc.migrations(name) values ('032_rank_boards') on conflict do nothing;
