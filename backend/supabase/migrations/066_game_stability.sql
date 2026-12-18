-- =============================================================================
-- 066_game_stability.sql — Phase 3: Real-time กอล์ฟไม่วาร์ป + เสถียรภาพห้อง/จับคู่ทั้ง 2 เกม
-- -----------------------------------------------------------------------------
--   ข้อ 3:  sbc.mg_state_json คืนคิว shots ล่าสุดของหลุมปัจจุบัน (ไม่ข้ามช็อต ไม่วาร์ป)
--   ข้อ 12: กวาดห้อง/เกมค้างอัตโนมัติ (sbc.mg_cleanup_stale, sbc.cg_sweep_emp)
--           แก้ zombie host ตอนสลับห้องใน mg_create/mg_join + advisory lock กันท้าซ้อนใน cg_invite
-- =============================================================================

-- ── 1) กวาดห้องมินิกอล์ฟที่ค้าง/ไม่มีคนเหลือ ───────────────────────────────────────
create or replace function sbc.mg_cleanup_stale() returns void
language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare r record;
begin
  for r in
    select g.id from sbc.mg_games g
     where g.status in ('wait', 'live')
       and (
         (g.status = 'wait' and g.created_at < now() - interval '30 minutes')
         or not exists (select 1 from sbc.mg_players p where p.game = g.id and p.left_at is null)
       )
  loop
    update sbc.mg_games set status = 'gone', ended_at = now(), turn = null, turn_at = null, seq = seq + 1
     where id = r.id and status in ('wait', 'live');
    perform sbc.gc_clear('mg', r.id);
  end loop;
end $$;

-- ── 2) ออกห้องมินิกอล์ฟเดิมอย่างสะอาด (โอน host + เปลี่ยนตา + ปิดห้องถ้าว่าง) ─────────
create or replace function sbc.mg_leave_others(p_emp text, p_keep bigint default null) returns void
language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare r record; v_left int;
begin
  for r in
    select g.id, g.mode, g.host, g.turn
      from sbc.mg_games g join sbc.mg_players p on p.game = g.id
     where p.emp = p_emp and p.left_at is null
       and g.status in ('wait', 'live')
       and (p_keep is null or g.id <> p_keep)
     for update of g
  loop
    update sbc.mg_players set left_at = now() where game = r.id and emp = p_emp and left_at is null;
    if r.mode <> 'room' then
      update sbc.mg_games set status = 'gone', ended_at = now(), turn = null, turn_at = null, seq = seq + 1
       where id = r.id;
      perform sbc.gc_clear('mg', r.id);
    else
      select count(*) into v_left from sbc.mg_players where game = r.id and left_at is null;
      if v_left = 0 then
        update sbc.mg_games set status = 'gone', ended_at = now(), turn = null, turn_at = null, seq = seq + 1
         where id = r.id;
        perform sbc.gc_clear('mg', r.id);
      else
        if r.host = p_emp then
          update sbc.mg_games set host = (select emp from sbc.mg_players
            where game = r.id and left_at is null order by ord limit 1) where id = r.id;
        end if;
        if r.turn = p_emp then perform sbc.mg_turn_next(r.id);
        else update sbc.mg_games set seq = seq + 1 where id = r.id; end if;
      end if;
    end if;
  end loop;
end $$;

-- ── 3) ข้อ 3: sbc.mg_state_json เพิ่มคิว shots ล่าสุด 10 ช็อตของหลุมปัจจุบัน (กันข้ามช็อต/วาร์ป) ──
create or replace function sbc.mg_state_json(p_game bigint, p_emp text)
returns jsonb language plpgsql stable set search_path = pg_catalog, sbc as $$
declare g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; v_hole jsonb; v_n int; v_sec int;
begin
  select * into g from sbc.mg_games where id = p_game;
  if not found then return null; end if;
  v_sec := coalesce(g.turn_sec, (sbc.setting('golf.turn_sec'))::text::int, 20);
  select * into c from sbc.mg_courses where id = g.course;
  v_n := jsonb_array_length(c.holes);
  v_hole := c.holes -> (g.hole - 1);
  return jsonb_build_object(
    'id', g.id, 'course', c.code, 'course_th', c.name_th, 'diff', c.diff,
    'mode', g.mode, 'status', g.status, 'seq', g.seq,
    'now', round(extract(epoch from clock_timestamp())::numeric, 3)::float8,
    'room', g.code, 'host', g.host, 'maxp', g.maxp, 'is_host', g.host = p_emp,
    'turn', g.turn, 'my_turn', g.turn = p_emp, 'turn_sec', v_sec,
    'turn_left', case when g.turn_at is null then null
                      else greatest(0, v_sec - floor(extract(epoch from now() - g.turn_at))::int) end,
    'hole_no', g.hole, 'holes', v_n, 'course_par', c.par,
    'hole', v_hole,
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
               'emp', p.emp, 'name', (select sbc.display_name(e) from sbc.employees e where e.emp_id = p.emp),
               'avatar', (select sbc.file_url(e.avatar_file) from sbc.employees e where e.emp_id = p.emp),
               'ord', p.ord, 'x', p.px, 'y', p.py, 'strokes', p.strokes, 'holed', p.holed,
               'total', p.total, 'left', p.left_at is not null, 'autos', p.autos,
               'me', p.emp = p_emp) order by p.ord)
      from sbc.mg_players p where p.game = g.id), '[]'::jsonb),
    'card', coalesce((
      select jsonb_agg(jsonb_build_object('emp', s.emp, 'hole', s.hole, 'strokes', s.strokes,
                                          'par', s.par, 'rel', s.rel) order by s.hole, s.emp)
      from sbc.mg_scores s where s.game = g.id), '[]'::jsonb),
    'last', (select jsonb_build_object('id', sh.id, 'emp', sh.emp, 'n', sh.n, 'res', sh.res)
               from sbc.mg_shots sh where sh.game = g.id and sh.hole = g.hole
               order by sh.id desc limit 1),
    'shots', coalesce((
      select jsonb_agg(jsonb_build_object('id', q.id, 'emp', q.emp, 'n', q.n, 'res', q.res) order by q.id asc)
        from (select sh.id, sh.emp, sh.n, sh.res from sbc.mg_shots sh
               where sh.game = g.id and sh.hole = g.hole
               order by sh.id desc limit 10) q), '[]'::jsonb));
end $$;

-- ── 4) มินิกอล์ฟ: mg_lobby / mg_create / mg_join / mg_room_status ใช้ cleanup + leave_others ──
create or replace function api.mg_lobby(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  perform sbc.mg_cleanup_stale();
  return sbc.ok(jsonb_build_object(
    'mine', (select g.id from sbc.mg_games g join sbc.mg_players p on p.game = g.id
              where p.emp = v_emp and p.left_at is null and g.status in ('wait', 'live')
              order by g.id desc limit 1),
    'rooms', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', g.id, 'code', g.code, 'course', c.name_th, 'maxp', g.maxp,
               'host', (select sbc.display_name(e) from sbc.employees e where e.emp_id = g.host),
               'n', (select count(*) from sbc.mg_players p where p.game = g.id and p.left_at is null))
             order by g.id desc)
      from sbc.mg_games g join sbc.mg_courses c on c.id = g.course
      where g.status = 'wait' and g.created_at > now() - interval '30 minutes'
        and (select count(*) from sbc.mg_players p where p.game = g.id and p.left_at is null) between 1 and g.maxp - 1
      limit 12), '[]'::jsonb)));
end $$;

create or replace function api.mg_create(p_token text, p_course smallint default 1,
                                         p_max smallint default 2, p_sec smallint default 25)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; c sbc.mg_courses%rowtype; v_id bigint; v_code text; v_tee jsonb; i int := 0; j int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into c from sbc.mg_courses where id = p_course and active;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if p_max is null or p_max < 2 or p_max > 4 then return sbc.err('E_INVALID'); end if;
  if p_sec is not null and (p_sec < 10 or p_sec > 120) then return sbc.err('E_INVALID'); end if;

  perform sbc.mg_cleanup_stale();
  perform sbc.mg_leave_others(v_emp, null);

  loop
    i := i + 1;
    v_code := '';
    for j in 1 .. 5 loop
      v_code := v_code || substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1);
    end loop;
    exit when not exists (select 1 from sbc.mg_games where code = v_code and status in ('wait', 'live'));
    if i > 12 then return sbc.err('E_SERVER'); end if;
  end loop;

  insert into sbc.mg_games (course, mode, status, code, host, maxp, turn_sec)
  values (c.id, 'room', 'wait', v_code, v_emp, p_max, coalesce(p_sec, 25)) returning id into v_id;
  v_tee := c.holes->0->'tee';
  insert into sbc.mg_players (game, emp, ord, px, py)
  values (v_id, v_emp, 0, (v_tee->>0)::float8, (v_tee->>1)::float8);
  perform sbc.log_event(v_emp, 'MG_ROOM', 'mg_game', v_id::text, null,
                        jsonb_build_object('course', c.code, 'max', p_max));
  return sbc.ok(sbc.mg_state_json(v_id, v_emp));
end $$;

create or replace function api.mg_join(p_token text, p_code text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; g sbc.mg_games%rowtype; c sbc.mg_courses%rowtype; v_tee jsonb; v_cnt int; v_ord int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  perform sbc.mg_cleanup_stale();
  select * into g from sbc.mg_games
   where code = upper(trim(coalesce(p_code, ''))) and status in ('wait', 'live') for update;
  if not found then return sbc.err('E_NOT_FOUND'); end if;

  if exists (select 1 from sbc.mg_players where game = g.id and emp = v_emp) then
    perform sbc.mg_leave_others(v_emp, g.id);
    update sbc.mg_players set left_at = null where game = g.id and emp = v_emp;
    update sbc.mg_games set seq = seq + 1 where id = g.id;
    return sbc.ok(sbc.mg_state_json(g.id, v_emp));
  end if;
  if g.status <> 'wait' then return sbc.err('E_MG_STATE'); end if;
  select count(*) into v_cnt from sbc.mg_players where game = g.id and left_at is null;
  if v_cnt >= g.maxp then return sbc.err('E_MG_FULL'); end if;

  perform sbc.mg_leave_others(v_emp, g.id);

  select * into c from sbc.mg_courses where id = g.course;
  v_tee := c.holes->0->'tee';
  select coalesce(max(ord), -1) + 1 into v_ord from sbc.mg_players where game = g.id;
  insert into sbc.mg_players (game, emp, ord, px, py)
  values (g.id, v_emp, v_ord, (v_tee->>0)::float8, (v_tee->>1)::float8);
  update sbc.mg_games set seq = seq + 1 where id = g.id;
  return sbc.ok(sbc.mg_state_json(g.id, v_emp));
end $$;

-- ── 5) ปาแครอท: กวาดเกม/คำท้าค้างก่อนเช็ก E_CG_BUSY + advisory lock กันท้าสวนพร้อมกัน ──
create or replace function sbc.cg_sweep_emp(p_emp text) returns void
language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare v_id bigint;
begin
  update sbc.cg_invites set status = 'expired', answered_at = now()
   where status = 'pending' and expires_at < now();
  for v_id in
    select id from sbc.cg_games
     where status = 'live' and p_emp in (a, b)
       and (seen_a < now() - interval '30 seconds'
            or seen_b < now() - interval '30 seconds'
            or created_at < now() - interval '30 minutes')
  loop
    perform sbc.cg_tick(v_id);
    update sbc.cg_games set status = 'done', reason = 'left', ended_at = now(), seq = seq + 1
     where id = v_id and status = 'live' and created_at < now() - interval '30 minutes';
  end loop;
end $$;

create or replace function api.cg_invite(p_token text, p_to text, p_size int default 0)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint; v_sz smallint := least(2, greatest(0, coalesce(p_size, 0)))::smallint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.cg_on() then return sbc.err('E_CG_OFF'); end if;
  if p_to = v_emp or not exists (select 1 from sbc.employees where emp_id = p_to and status = 'active') then return sbc.err('E_INVALID'); end if;
  if not sbc.cg_online(p_to) then return sbc.err('E_CG_OFFLINE'); end if;

  perform pg_advisory_xact_lock(hashtext('cg_inv:' || least(v_emp, p_to) || ':' || greatest(v_emp, p_to)));
  perform sbc.cg_sweep_emp(v_emp);
  perform sbc.cg_sweep_emp(p_to);

  if exists (select 1 from sbc.cg_games where status = 'live' and (p_to in (a, b) or v_emp in (a, b)))
     or exists (select 1 from sbc.cg_invites where status = 'pending' and expires_at > now() and (to_emp in (p_to, v_emp) or from_emp in (p_to, v_emp))) then
    return sbc.err('E_CG_BUSY');
  end if;
  insert into sbc.cg_invites(from_emp, to_emp, size) values (v_emp, p_to, v_sz) returning id into v_id;
  perform sbc.log_event(v_emp, 'CG_INVITE', 'emp', p_to, null, jsonb_build_object('size', v_sz), v_emp, 'app');
  return sbc.ok(jsonb_build_object('id', v_id, 'size', v_sz));
end $$;

create or replace function api.cg_invite_answer(p_token text, p_id bigint, p_accept boolean)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; i sbc.cg_invites%rowtype; v_game bigint; v_first boolean := random() < 0.5; v_items text[];
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.cg_on() then return sbc.err('E_CG_OFF'); end if;
  select * into i from sbc.cg_invites where id = p_id for update;
  if not found then return sbc.err('E_CG_GONE'); end if;
  if i.status = 'accepted' and i.room like 'dept:%' and v_emp not in (i.from_emp, coalesce(i.to_emp, '')) then return sbc.err('E_CG_TAKEN'); end if;
  if i.to_emp is null then
    if i.room is null or v_emp = i.from_emp or not sbc.chat_can(v_emp, i.room) then return sbc.err('E_CG_GONE'); end if;
    if i.status = 'accepted' then return sbc.err('E_CG_TAKEN'); end if;
    if not coalesce(p_accept, false) then return sbc.err('E_INVALID'); end if;
  elsif i.to_emp <> v_emp then return sbc.err('E_CG_GONE');
  end if;
  if i.status <> 'pending' or i.expires_at < now() then
    update sbc.cg_invites set status = 'expired', answered_at = now() where id = p_id and status = 'pending';
    return sbc.err('E_CG_GONE');
  end if;
  if not coalesce(p_accept, false) then
    update sbc.cg_invites set status = 'declined', answered_at = now() where id = p_id;
    return sbc.ok(jsonb_build_object('accepted', false));
  end if;

  perform sbc.cg_sweep_emp(v_emp);
  perform sbc.cg_sweep_emp(i.from_emp);
  if exists (select 1 from sbc.cg_games where status = 'live' and (i.from_emp in (a, b) or v_emp in (a, b))) then return sbc.err('E_CG_BUSY'); end if;
  v_items := case when i.size > 0 then array['double', 'logo', 'bottle', 'heal', 'fire']
                  else array['double', 'logo', 'bottle', 'heal'] end;
  insert into sbc.cg_games(a, b, turn, wind, size, items_a, items_b)
  values (i.from_emp, v_emp, case when v_first then 'a' else 'b' end, sbc.cg_wind_for(i.size), i.size, v_items, v_items)
  returning id into v_game;
  update sbc.cg_invites set status = 'accepted', answered_at = now(), game_id = v_game, to_emp = v_emp where id = p_id;
  update sbc.cg_invites set status = 'cancelled', answered_at = now()
   where status = 'pending' and id <> p_id and (from_emp in (i.from_emp, v_emp) or to_emp in (i.from_emp, v_emp));
  return sbc.ok(jsonb_build_object('accepted', true, 'game', v_game, 'size', i.size));
end $$;

insert into sbc.migrations(name) values ('066_game_stability') on conflict do nothing;
notify pgrst, 'reload schema';
