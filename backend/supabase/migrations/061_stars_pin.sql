-- ════════ #0147 เฟส 4 · ติดดาวเพื่อน: เข้าทีมข้ามแผนก + ปักหมุดบนสุดแชท ════════
-- ผู้ใช้สั่ง: "สามารถติดดาวโปรไฟล์ได้เหมือนแบบไปเพิ่มใน team ที่ไม่เกี่ยวกับแผนก
--             สมมุติคนละแผนก และไปหัว บนสุดแชท เพิ่มกี่คนก็ได้ปักหมุด"
--
-- ติดดาวเป็นเรื่องส่วนตัวของแต่ละคน ไม่ใช่การจัดทีมจริงในระบบ HR
-- อีกฝ่ายจึงไม่รู้ว่าถูกติดดาว และไม่มีการแจ้งเตือน
-- ติดได้ไม่จำกัดจำนวน ข้ามแผนกได้ และยกเลิกเมื่อไหร่ก็ได้

create table if not exists sbc.stars (
  emp_id   text not null references sbc.employees(emp_id) on delete cascade,
  star_emp text not null references sbc.employees(emp_id) on delete cascade,
  at       timestamptz not null default now(),
  primary key (emp_id, star_emp),
  constraint stars_not_self check (emp_id <> star_emp)
);
create index if not exists stars_by_emp on sbc.stars (emp_id, at desc);

-- ── ติด/ปลดดาว ──
create or replace function api.star_toggle(p_token text, p_emp text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_on boolean;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if p_emp is null or p_emp = v_emp then return sbc.err('E_INVALID'); end if;
  if not exists (select 1 from sbc.employees where emp_id = p_emp and status = 'active')
    then return sbc.err('E_NOT_FOUND'); end if;
  if exists (select 1 from sbc.stars where emp_id = v_emp and star_emp = p_emp) then
    delete from sbc.stars where emp_id = v_emp and star_emp = p_emp; v_on := false;
  else
    insert into sbc.stars (emp_id, star_emp) values (v_emp, p_emp); v_on := true;
  end if;
  return sbc.ok(jsonb_build_object('emp', p_emp, 'starred', v_on,
    'count', (select count(*) from sbc.stars where emp_id = v_emp)));
end $$;

-- ── รายชื่อคนที่ติดดาวไว้ ──
create or replace function api.star_list(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((
    select jsonb_agg(jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e),
             'nick_th', e.nick_th, 'avatar', sbc.file_url(e.avatar_file, 128),
             'dept_th', (select d.name_th from sbc.departments d where d.id = e.dept_id),
             'presence', sbc.presence_of(e.emp_id)) order by sbc.display_name(e))
      from sbc.stars s join sbc.employees e on e.emp_id = s.star_emp
     where s.emp_id = v_emp and e.status = 'active'), '[]'::jsonb)));
end $$;

-- ── ทีมของฉัน: รวมคนที่ติดดาวไว้ด้วย แม้อยู่คนละแผนก ──
create or replace function api.my_team(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object(
    'dept_id', v_dept,
    'dept_th', (select name_th from sbc.departments where id = v_dept),
    'dept_en', (select name_en from sbc.departments where id = v_dept),
    'room', case when v_dept is not null then 'dept:' || v_dept end,
    -- คนติดดาวขึ้นก่อนเสมอ แล้วค่อยเรียงตามสถานะออนไลน์เหมือนเดิม
    'members', coalesce((select jsonb_agg(x order by (x->>'starred')::boolean desc, (x->>'order'), x->>'name') from (
       select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'nick_th', e.nick_th, 'nick_en', e.nick_en,
                'pos_th', p.name_th, 'pos_en', p.name_en, 'avatar', sbc.file_url(e.avatar_file, 128),
                'presence', sbc.presence_of(e.emp_id), 'me', e.emp_id = v_emp, 'status', sbc.status_of(e.emp_id),
                'starred', exists (select 1 from sbc.stars s where s.emp_id = v_emp and s.star_emp = e.emp_id),
                'order', case sbc.presence_of(e.emp_id) when 'online' then 1 when 'away' then 2 else 3 end) x
         from sbc.employees e left join sbc.positions p on p.id = e.position_id
        where e.status = 'active'
          and ((e.dept_id is not distinct from v_dept and v_dept is not null)
               or exists (select 1 from sbc.stars s where s.emp_id = v_emp and s.star_emp = e.emp_id))) t), '[]'::jsonb)));
end $$;

-- ── แชท: คนที่ติดดาวปักหมุดอยู่บนสุด และโผล่ในรายการแม้ยังไม่เคยคุยกัน ──
create or replace function api.chat_rooms(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object('items', coalesce((
    select jsonb_agg(r order by (r->>'starred') desc, (r->>'pinned') desc, (r->>'last_id')::bigint desc nulls last) from (
    select jsonb_build_object(
             'room', rm.room,
             'kind', case when rm.room like 'dept:%' then 'team' else 'dm' end,
             'pinned', rm.room like 'dept:%',
             'starred', rm.other is not null
                        and exists (select 1 from sbc.stars s where s.emp_id = v_emp and s.star_emp = rm.other),
             'title', case when rm.room like 'dept:%' then (select name_th from sbc.departments where id = v_dept)
                           else (select sbc.display_name(o) from sbc.employees o where o.emp_id = rm.other) end,
             'title_en', case when rm.room like 'dept:%' then (select name_en from sbc.departments where id = v_dept) end,
             'other', rm.other,
             'avatar', (select sbc.file_url(o.avatar_file, 128) from sbc.employees o where o.emp_id = rm.other),
             'presence', case when rm.other is not null then sbc.presence_of(rm.other) end,
             'fire', case when rm.room like 'dm:%' then sbc.fire_json(rm.room, v_emp) end,
             'last_id', lm.id, 'last_body', left(lm.body, 80), 'last_at', lm.created_at, 'last_sender', lm.sender,
             'unread', (select count(*) from sbc.chat_messages m where m.room = rm.room and m.sender <> v_emp and m.kind = 'text'
                          and m.created_at > sbc.chat_since()
                          and m.id > coalesce((select last_read_id from sbc.chat_reads x where x.emp_id = v_emp and x.room = rm.room), 0))) r
      from (
        select 'dept:' || v_dept as room, null::text as other where v_dept is not null
        union
        select distinct m.room, split_part(m.room, ':', 3)
          from sbc.chat_messages m
         where m.room like 'dm:%' and split_part(m.room, ':', 2) = v_emp and m.kind = 'text' and m.created_at > sbc.chat_since()
        union
        select distinct m.room, split_part(m.room, ':', 2)
          from sbc.chat_messages m
         where m.room like 'dm:%' and split_part(m.room, ':', 3) = v_emp and m.kind = 'text' and m.created_at > sbc.chat_since()
        union   -- ห้องที่ไฟยังติด/รอกู้ แม้ข้อความเก่ากว่า 3 วัน
        select f.room, case when f.emp_a = v_emp then f.emp_b else f.emp_a end
          from sbc.chat_fires f where v_emp in (f.emp_a, f.emp_b) and f.count > 0
           and sbc.fire_status(f.last_day, f.gap_day, f.count, f.room) in ('ok', 'pending')
        union   -- #0147 คนที่ติดดาวไว้ ขึ้นรายการเสมอ แม้ยังไม่เคยคุยกัน จะได้ทักได้เลย
        select 'dm:' || least(v_emp, s.star_emp) || ':' || greatest(v_emp, s.star_emp), s.star_emp
          from sbc.stars s where s.emp_id = v_emp
      ) rm
      left join lateral (select id, body, created_at, sender from sbc.chat_messages m
                          where m.room = rm.room and m.kind = 'text' and m.created_at > sbc.chat_since() order by id desc limit 1) lm on true
  ) t), '[]'::jsonb)));
end $$;

grant execute on function api.star_toggle(text, text) to anon, authenticated;
grant execute on function api.star_list(text) to anon, authenticated;

-- ── หน้าโปรไฟล์: บอกว่าเราติดดาวคนนี้ไว้หรือยัง (ปุ่มจะได้ขึ้นสถานะถูก) ──
create or replace function api.profile(p_token text, p_emp text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_me text; e sbc.employees%rowtype; v_today date := sbc.today_th();
begin
  v_me := sbc.session_emp(p_token);
  if v_me is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into e from sbc.employees where lower(emp_id) = lower(btrim(coalesce(p_emp, ''))) and status = 'active';
  if e.emp_id is null then return sbc.err('E_NOT_FOUND'); end if;
  return sbc.ok(sbc.person_card(e) || jsonb_build_object(
    'me', e.emp_id = v_me,
    'first_th', e.first_th, 'first_en', e.first_en,
    'dept_th', (select name_th from sbc.departments where id = e.dept_id), 'dept_en', (select name_en from sbc.departments where id = e.dept_id),
    'dept_code', (select code from sbc.departments where id = e.dept_id),
    'cover', sbc.cover_of(e),
    'pos_th', (select name_th from sbc.positions where id = e.position_id), 'pos_en', (select name_en from sbc.positions where id = e.position_id),
    'avatar_big', sbc.file_url(e.avatar_file, 400),
    'presence', sbc.presence_of(e.emp_id),
    'start_date', e.start_date,
    'years', case when e.start_date is not null then extract(year from age(v_today, e.start_date))::int end,
    'birthday', case when sbc.birthday_visible(e) or e.emp_id = v_me then to_char(e.birth_date, 'MM-DD') end,
    'earned_total', (select earned_total from sbc.point_balances where emp_id = e.emp_id),
    'streak', sbc.streak(e.emp_id, true),
    'medals', sbc.medals_of(e.emp_id),
    'kudos_count', (select count(*) from sbc.kudos where to_emp = e.emp_id and deleted_at is null),
    'kudos', coalesce((select jsonb_agg(x) from (
        select jsonb_build_object('id', k.id, 'message', k.message, 'at', k.created_at, 'from', sbc.person_card(f)) x
          from sbc.kudos k join sbc.employees f on f.emp_id = k.from_emp
         where k.to_emp = e.emp_id and k.deleted_at is null order by k.id desc limit 20) t), '[]'::jsonb),
    'starred', exists (select 1 from sbc.stars s where s.emp_id = v_me and s.star_emp = e.emp_id),
    'kudos_sent_today', exists (select 1 from sbc.kudos where from_emp = v_me and to_emp = e.emp_id
                                   and (created_at at time zone 'Asia/Bangkok')::date = v_today and deleted_at is null)));
end $$;