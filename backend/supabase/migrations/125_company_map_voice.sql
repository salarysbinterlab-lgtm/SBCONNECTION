-- =====================================================================
-- 125_company_map_voice.sql — 🎤 บริษัท SB: เสียงคุยสดในแมพ (#0304)
--   • sbc.map_voice_signals (UNLOGGED · ≤ 2 นาที) — ส่งสัญญาณ WebRTC ระหว่างคนในแมพ/เซิร์ฟเวอร์เดียวกัน
--   • api.map_voice_send(token, to, payload) · api.map_voice_poll(token, after) (after = -1 → เริ่มจากล่าสุด ไม่เอาของเก่า)
--   ตัวเสียงวิ่งตรงระหว่างเครื่อง (P2P) ไม่ผ่าน/ไม่เก็บในฐานข้อมูล · ต้องรัน 122 ก่อน · รันซ้ำได้
-- =====================================================================
begin;

create unlogged table if not exists sbc.map_voice_signals (
  id         bigint generated always as identity primary key,
  map_id     text not null,
  server     smallint not null,
  from_emp   text not null,
  to_emp     text not null,
  payload    jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists ix_map_voice_to on sbc.map_voice_signals (to_emp, id);
create index if not exists ix_map_voice_from on sbc.map_voice_signals (from_emp, created_at desc);
revoke all on table sbc.map_voice_signals from public, anon, authenticated;
grant all on table sbc.map_voice_signals to service_role;

create or replace function api.map_voice_send(p_token text, p_to text, p_payload jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_me sbc.map_presence%rowtype; v_to text := btrim(coalesce(p_to, ''));
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if v_to = '' or v_to = v_emp or p_payload is null or length(p_payload::text) > 8000 then return sbc.err('E_INVALID'); end if;
  select * into v_me from sbc.map_presence where emp_id = v_emp and seen_at > now() - interval '25 seconds';
  if not found or not exists (select 1 from sbc.map_presence where emp_id = v_to and map_id = v_me.map_id and server = v_me.server and seen_at > now() - interval '25 seconds') then
    return sbc.err('E_NOT_HERE');
  end if;
  if (select count(*) from sbc.map_voice_signals where from_emp = v_emp and created_at > now() - interval '10 seconds') >= 240 then
    return sbc.err('E_COOLDOWN');
  end if;
  if random() < 0.05 then delete from sbc.map_voice_signals where created_at < now() - interval '2 minutes'; end if;
  insert into sbc.map_voice_signals (map_id, server, from_emp, to_emp, payload) values (v_me.map_id, v_me.server, v_emp, v_to, p_payload);
  return sbc.ok(jsonb_build_object('sent', true));
end $$;

create or replace function api.map_voice_poll(p_token text, p_after bigint default -1)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_after bigint := coalesce(p_after, -1); v_items jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if v_after < 0 then
    select coalesce(max(id), 0) into v_after from sbc.map_voice_signals where to_emp = v_emp;
    return sbc.ok(jsonb_build_object('items', '[]'::jsonb, 'cursor', v_after));
  end if;
  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.id), '[]'::jsonb) into v_items from (
    select id, from_emp, payload from sbc.map_voice_signals
     where to_emp = v_emp and id > v_after and created_at > now() - interval '2 minutes'
     order by id limit 60
  ) t;
  return sbc.ok(jsonb_build_object('items', v_items));
end $$;

grant execute on function api.map_voice_send(text, text, jsonb) to anon, authenticated, service_role;
grant execute on function api.map_voice_poll(text, bigint) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('125_company_map_voice') on conflict do nothing;
commit;
notify pgrst, 'reload schema';
