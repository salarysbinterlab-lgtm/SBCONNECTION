-- =====================================================================
-- 120_my_room_actions.sql — 🤝 คิว E4: Action กับเพื่อนในบ้าน (ชนหมัด · โบกมือ · กอด · จูบ · จับมือ · ไฮไฟว์ · เต้นคู่ · โค้ง)
--   • กดที่ตัวเพื่อน → ส่งคำขอ · อีกฝั่งต้องกด "รับ" ภายใน 5 วินาที ไม่งั้นหมดอายุ (ต้องขอใหม่)
--   • ส่งผ่าน api.room_sync เดิม (เพิ่มคีย์ data.actions) — ไม่ต้อง poll เพิ่ม
--     ทำโดยย้าย room_sync เดิมไปเป็น sbc.room_sync_base แล้วสร้าง api.room_sync ตัวใหม่ (ลายเซ็นเดิม) ห่อไว้
--   • กันสแปม: ค้างได้ทีละ 1 คำขอต่อคน · เว้น 3 วินาทีระหว่างคำขอ · ทั้งคู่ต้องอยู่ในบ้านเดียวกันจริง
--   รันซ้ำได้ · ต้องรันหลัง 112
-- =====================================================================
begin;

create table if not exists sbc.room_actions (
  id          bigserial primary key,
  room_owner  text not null references sbc.my_rooms(owner_emp) on update cascade on delete cascade,
  from_emp    text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  to_emp      text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  kind        text not null check (kind in ('wave', 'fistbump', 'highfive', 'handshake', 'hug', 'kiss', 'dance', 'bow')),
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '5 seconds',
  answered_at timestamptz
);
create index if not exists ix_room_actions_room on sbc.room_actions (room_owner, created_at desc);
create index if not exists ix_room_actions_from on sbc.room_actions (from_emp, created_at desc);
revoke all on table sbc.room_actions from public, anon, authenticated;
grant all on table sbc.room_actions to service_role;

-- ย้าย room_sync เดิมไปเป็นฟังก์ชันภายใน (ครั้งแรกเท่านั้น)
do $$
begin
  if to_regprocedure('sbc.room_sync_base(text,text,numeric,numeric,smallint,text,boolean,bigint)') is null then
    alter function api.room_sync(text, text, numeric, numeric, smallint, text, boolean, bigint) set schema sbc;
    alter function sbc.room_sync(text, text, numeric, numeric, smallint, text, boolean, bigint) rename to room_sync_base;
  end if;
end $$;
revoke all on function sbc.room_sync_base(text, text, numeric, numeric, smallint, text, boolean, bigint) from public, anon, authenticated;

-- รายการ action ที่เกี่ยวกับฉัน/ที่กำลังเล่นในบ้านนี้
create or replace function sbc.room_actions_for(p_owner text, p_emp text)
returns jsonb language sql stable security definer set search_path = pg_catalog, sbc as $$
  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.id), '[]'::jsonb) from (
    select a.id, a.from_emp, a.to_emp, a.kind, a.status,
           coalesce(nullif(btrim(ef.nick_th), ''), nullif(btrim(ef.first_th), ''), sbc.display_name(ef)) as from_nick,
           coalesce(nullif(btrim(et.nick_th), ''), nullif(btrim(et.first_th), ''), sbc.display_name(et)) as to_nick,
           greatest(0, (extract(epoch from (a.expires_at - now())) * 1000)::int) as left_ms,
           case when a.answered_at is null then null else (extract(epoch from (now() - a.answered_at)) * 1000)::int end as ago_ms
      from sbc.room_actions a
      join sbc.employees ef on ef.emp_id = a.from_emp
      join sbc.employees et on et.emp_id = a.to_emp
     where a.room_owner = p_owner
       and (
         (a.status = 'pending' and a.expires_at > now() and (a.to_emp = p_emp or a.from_emp = p_emp))
         or (a.status = 'declined' and a.from_emp = p_emp and a.answered_at > now() - interval '4 seconds')
         or (a.status = 'accepted' and a.answered_at > now() - interval '15 seconds')
       )
  ) t;
$$;
revoke all on function sbc.room_actions_for(text, text) from public, anon, authenticated;

create or replace function api.room_sync(
  p_token         text,
  p_owner         text,
  p_x             numeric default 528,
  p_y             numeric default 638,
  p_facing        smallint default 1,
  p_pose          text default 'idle',
  p_mic_on        boolean default false,
  p_after_chat_id bigint default 0
)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  r     jsonb;
  v_emp text;
begin
  r := sbc.room_sync_base(p_token, p_owner, p_x, p_y, p_facing, p_pose, p_mic_on, p_after_chat_id);
  if coalesce((r->>'ok')::boolean, false) is not true then return r; end if;
  v_emp := sbc.session_emp(p_token);
  return jsonb_set(r, '{data,actions}', sbc.room_actions_for(btrim(coalesce(p_owner, '')), v_emp));
end $$;
grant execute on function api.room_sync(text, text, numeric, numeric, smallint, text, boolean, bigint) to anon, authenticated, service_role;

-- ส่งคำขอ
create or replace function api.room_action_request(p_token text, p_owner text, p_to text, p_kind text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp   text;
  v_owner text := btrim(coalesce(p_owner, ''));
  v_to    text := btrim(coalesce(p_to, ''));
  v_kind  text := lower(btrim(coalesce(p_kind, '')));
  v_id    bigint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if v_kind not in ('wave', 'fistbump', 'highfive', 'handshake', 'hug', 'kiss', 'dance', 'bow') or v_to = v_emp then return sbc.err('E_INVALID'); end if;
  if (select count(*) from sbc.room_presence
       where room_owner = v_owner and emp_id in (v_emp, v_to) and seen_at > now() - interval '25 seconds') < 2 then
    return sbc.err('E_NOT_HERE');
  end if;
  perform pg_advisory_xact_lock(hashtext('room_action:' || v_emp));
  if exists (select 1 from sbc.room_actions where from_emp = v_emp and status = 'pending' and expires_at > now()) then return sbc.err('E_BUSY'); end if;
  if exists (select 1 from sbc.room_actions where from_emp = v_emp and created_at > now() - interval '3 seconds') then return sbc.err('E_COOLDOWN'); end if;
  if exists (select 1 from sbc.room_actions where status = 'accepted' and answered_at > now() - interval '8 seconds'
              and (from_emp in (v_emp, v_to) or to_emp in (v_emp, v_to))) then return sbc.err('E_BUSY'); end if;
  delete from sbc.room_actions where created_at < now() - interval '1 hour';
  insert into sbc.room_actions (room_owner, from_emp, to_emp, kind) values (v_owner, v_emp, v_to, v_kind) returning id into v_id;
  return sbc.ok(jsonb_build_object('id', v_id, 'left_ms', 5000));
end $$;

-- ตอบรับ / ปฏิเสธ (ต้องภายใน 5 วินาที)
create or replace function api.room_action_respond(p_token text, p_id bigint, p_accept boolean)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp text;
  v_a   sbc.room_actions%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into v_a from sbc.room_actions where id = p_id for update;
  if not found or v_a.to_emp <> v_emp then return sbc.err('E_NOT_FOUND'); end if;
  if v_a.status <> 'pending' or v_a.expires_at <= now() then return sbc.err('E_EXPIRED'); end if;
  update sbc.room_actions set status = case when coalesce(p_accept, false) then 'accepted' else 'declined' end, answered_at = now() where id = p_id;
  return sbc.ok(jsonb_build_object('id', p_id, 'accepted', coalesce(p_accept, false)));
end $$;

grant execute on function api.room_action_request(text, text, text, text) to anon, authenticated, service_role;
grant execute on function api.room_action_respond(text, bigint, boolean) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('120_my_room_actions') on conflict do nothing;
commit;
notify pgrst, 'reload schema';
