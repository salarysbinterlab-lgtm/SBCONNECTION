-- =====================================================================
-- 111_my_room_core.sql — 🏡 My Room Phase 3: ห้อง My Room ใหญ่ 24x16 + วางเฟอร์นิเจอร์ + Avatar
--   1. ตาราง sbc.my_rooms (ขนาดใหญ่ 24x16 ช่อง รองรับเพื่อน 15 คน + พื้น/ผนัง/หน้าต่าง)
--   2. ตาราง sbc.room_placements (พิกัด gx, gy, rot 0..3, state)
--   3. ตาราง sbc.room_avatars (เริ่มต้นทุกคนเป็นน้องกระต่าย SB · แต่งตัว 8 ส่วน + สูง/เตี้ย)
--   4. APIs: room_enter, room_save_layout, room_avatar_save
-- =====================================================================

create table if not exists sbc.my_rooms (
  owner_emp   text primary key references sbc.employees(emp_id) on update cascade on delete cascade,
  room_name   text not null default 'บ้านแสนอบอุ่น',
  width       smallint not null default 24 check (width between 12 and 32),
  height      smallint not null default 16 check (height between 10 and 24),
  floor_code  text not null default 'floor_wood_warm' references sbc.room_catalog(code),
  wall_code   text not null default 'wall_cream'      references sbc.room_catalog(code),
  window_code text not null default 'win_classic'     references sbc.room_catalog(code),
  privacy     text not null default 'public' check (privacy in ('public', 'closed')),
  bgm_mood    text not null default 'cozy',
  likes_count int  not null default 0,
  visit_count int  not null default 0,
  updated_at  timestamptz not null default now()
);

create table if not exists sbc.room_placements (
  id        bigint generated always as identity primary key,
  owner_emp text not null references sbc.my_rooms(owner_emp) on update cascade on delete cascade,
  item_code text not null references sbc.room_catalog(code) on update cascade on delete cascade,
  gx        smallint not null,
  gy        smallint not null,
  rot       smallint not null default 0 check (rot in (0, 1, 2, 3)),
  z_layer   smallint not null default 1,
  state     jsonb not null default '{}'::jsonb
);
create index if not exists ix_room_placements_owner on sbc.room_placements (owner_emp);

create table if not exists sbc.room_avatars (
  emp_id       text primary key references sbc.employees(emp_id) on update cascade on delete cascade,
  mode         text not null default 'bunny' check (mode in ('bunny', 'human')),
  gender       text not null default 'neutral' check (gender in ('male', 'female', 'neutral')),
  height_scale numeric(3,2) not null default 1.00 check (height_scale between 0.85 and 1.15),
  skin         text not null default '#fde2c8',
  face         text not null default 'happy',
  hair         text not null default 'hair_short_neat',
  hair_color   text not null default '#2c1e16',
  top          text not null default 'top_tee_basic',
  top_color    text not null default '#14b8a6',
  bottom       text not null default 'bottom_jeans',
  bottom_color text not null default '#1e3a8a',
  shoes        text not null default 'shoes_sneaker',
  hat          text not null default '',
  updated_at   timestamptz not null default now()
);

revoke all on table sbc.my_rooms, sbc.room_placements, sbc.room_avatars from public, anon, authenticated;
grant all on table sbc.my_rooms, sbc.room_placements, sbc.room_avatars to service_role;

insert into sbc.messages (code, th, en) values
  ('E_ROOM_PRIVATE',      'เจ้าของบ้านตั้งค่าปิดรับแขกชั่วคราว',     'This house is currently private'),
  ('E_WARDROBE_REQUIRED', 'ต้องมีตู้เสื้อผ้าหลักอยู่ในห้องอย่างน้อย 1 ตู้', 'Master Wardrobe cannot be removed')
on conflict (code) do update set th = excluded.th, en = excluded.en;

-- Helper: สร้างบ้าน 24x16 + วาง Starter Pack อัตโนมัติเมื่อเข้าบ้านครั้งแรก
create or replace function sbc.room_ensure_home(p_emp text)
returns void language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare
  v_nick text;
begin
  perform sbc.room_ensure_starter(p_emp);
  insert into sbc.room_avatars (emp_id) values (p_emp) on conflict (emp_id) do nothing;
  insert into sbc.bunny_wallets (emp_id) values (p_emp) on conflict (emp_id) do nothing;

  if not exists (select 1 from sbc.my_rooms where owner_emp = p_emp) then
    select coalesce(nullif(btrim(nick_th), ''), nullif(btrim(first_th), ''), sbc.display_name(e))
      into v_nick from sbc.employees e where e.emp_id = p_emp;
    insert into sbc.my_rooms (owner_emp, room_name, width, height)
    values (p_emp, 'บ้านของ ' || coalesce(v_nick, 'ฉัน'), 24, 16);

    -- วางเฟอร์นิเจอร์เริ่มต้นให้สวยงาม (ห้องใหญ่ 24x16)
    insert into sbc.room_placements (owner_emp, item_code, gx, gy, rot, z_layer) values
      (p_emp, 'furn_wardrobe_main', 2,  1, 0, 1),   -- 🚪 ตู้เสื้อผ้าหลัก (มุมซ้ายบน)
      (p_emp, 'furn_bed_basic',     19, 1, 0, 1),   -- 🛏️ เตียงไม้สน (มุมขวาบน)
      (p_emp, 'furn_table_basic',   10, 6, 0, 1),   -- 🪑 โต๊ะกลางห้อง
      (p_emp, 'furn_chair_basic',   9,  6, 0, 1),   -- เก้าอี้ซ้าย
      (p_emp, 'decor_plant_basic',  6,  1, 0, 1),   -- 🌿 ต้นไม้ริมผนัง
      (p_emp, 'rug_welcome',        11, 14, 0, 0);  -- 🧶 พรมต้อนรับหน้าประตู
  end if;
end $$;

-- ── API 1: เข้าห้อง My Room (ห้องตัวเองหรือเยี่ยมบ้านเพื่อน) ───────────────────────────────
create or replace function api.room_enter(p_token text, p_owner_emp text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp   text;
  v_owner text;
  v_room  sbc.my_rooms%rowtype;
  v_oemp  record;
  v_me    record;
  v_av    sbc.room_avatars%rowtype;
  v_bal   int := 0;
  v_pl    jsonb;
  v_inv   jsonb;
  v_cat   jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  v_owner := coalesce(nullif(btrim(coalesce(p_owner_emp, '')), ''), v_emp);
  if not exists (select 1 from sbc.employees where emp_id = v_owner and status = 'active') then
    return sbc.err('E_NOT_FOUND');
  end if;

  perform sbc.room_ensure_home(v_emp);
  if v_owner <> v_emp then
    perform sbc.room_ensure_home(v_owner);
  end if;

  select * into v_room from sbc.my_rooms where owner_emp = v_owner;
  if v_owner <> v_emp and v_room.privacy = 'closed' then
    return sbc.err('E_ROOM_PRIVATE');
  end if;

  if v_owner <> v_emp then
    update sbc.my_rooms set visit_count = visit_count + 1 where owner_emp = v_owner;
  end if;

  select emp_id, coalesce(nullif(btrim(nick_th), ''), nullif(btrim(first_th), ''), sbc.display_name(e)) as nick,
         sbc.display_name(e) as name, sbc.file_url(avatar_file, 96) as avatar
    into v_oemp from sbc.employees e where e.emp_id = v_owner;

  select emp_id, coalesce(nullif(btrim(nick_th), ''), nullif(btrim(first_th), ''), sbc.display_name(e)) as nick,
         sbc.display_name(e) as name, sbc.file_url(avatar_file, 96) as avatar
    into v_me from sbc.employees e where e.emp_id = v_emp;

  select * into v_av from sbc.room_avatars where emp_id = v_emp;
  select coalesce(balance, 0) into v_bal from sbc.bunny_wallets where emp_id = v_emp;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb) into v_pl
  from (
    select id, item_code, gx, gy, rot, z_layer, state
      from sbc.room_placements
     where owner_emp = v_owner
     order by z_layer asc, gy asc, gx asc
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb) into v_inv
  from (
    select item_code, qty from sbc.room_inventory where emp_id = v_emp
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb) into v_cat
  from (
    select code, category, name_th, name_en, price, grid_w, grid_h, walkable, rotatable, wall_only, interact, protected, asset_meta
      from sbc.room_catalog where active = true order by sort_order asc
  ) t;

  return sbc.ok(jsonb_build_object(
    'room', jsonb_build_object(
      'owner_emp', v_room.owner_emp, 'room_name', v_room.room_name,
      'width', v_room.width, 'height', v_room.height,
      'floor_code', v_room.floor_code, 'wall_code', v_room.wall_code, 'window_code', v_room.window_code,
      'privacy', v_room.privacy, 'likes_count', v_room.likes_count, 'visit_count', v_room.visit_count
    ),
    'owner', jsonb_build_object('emp_id', v_oemp.emp_id, 'nick', v_oemp.nick, 'name', v_oemp.name, 'avatar', v_oemp.avatar),
    'me', jsonb_build_object('emp_id', v_me.emp_id, 'nick', v_me.nick, 'name', v_me.name, 'avatar', v_me.avatar),
    'is_owner', (v_owner = v_emp),
    'placements', v_pl,
    'inventory', v_inv,
    'catalog', v_cat,
    'my_avatar', row_to_json(v_av)::jsonb,
    'balance', v_bal
  ));
end $$;

-- ── API 2: บันทึกการตกแต่งห้อง (พื้น/ผนัง/หน้าต่าง/ตำแหน่งเฟอร์นิเจอร์) ────────────────────
create or replace function api.room_save_layout(
  p_token     text,
  p_floor     text,
  p_wall      text,
  p_window    text,
  p_room_name text,
  p_privacy   text,
  p_items     jsonb
)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp    text;
  v_room   sbc.my_rooms%rowtype;
  v_item   jsonb;
  v_code   text;
  v_gx     int;
  v_gy     int;
  v_rot    int;
  v_has_wd boolean := false;
  v_cat    sbc.room_catalog%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  perform sbc.room_ensure_home(v_emp);
  select * into v_room from sbc.my_rooms where owner_emp = v_emp for update;

  if not exists (select 1 from sbc.room_inventory where emp_id = v_emp and item_code = p_floor) then return sbc.err('E_FORBIDDEN'); end if;
  if not exists (select 1 from sbc.room_inventory where emp_id = v_emp and item_code = p_wall) then return sbc.err('E_FORBIDDEN'); end if;
  if not exists (select 1 from sbc.room_inventory where emp_id = v_emp and item_code = p_window) then return sbc.err('E_FORBIDDEN'); end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 120 then return sbc.err('E_INVALID'); end if;

  -- ตรวจว่ามีตู้เสื้อผ้าหลักอยู่เสมอ
  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(v_item->>'item_code', '') = 'furn_wardrobe_main' then v_has_wd := true; end if;
  end loop;
  if not v_has_wd then return sbc.err('E_WARDROBE_REQUIRED'); end if;

  update sbc.my_rooms
     set floor_code  = p_floor,
         wall_code   = p_wall,
         window_code = p_window,
         room_name   = coalesce(nullif(left(btrim(coalesce(p_room_name, '')), 50), ''), room_name),
         privacy     = case when p_privacy = 'closed' then 'closed' else 'public' end,
         updated_at  = now()
   where owner_emp = v_emp;

  delete from sbc.room_placements where owner_emp = v_emp;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_code := btrim(coalesce(v_item->>'item_code', ''));
    select * into v_cat from sbc.room_catalog where code = v_code and active = true;
    if not found then continue; end if;
    if not exists (select 1 from sbc.room_inventory where emp_id = v_emp and item_code = v_code) then continue; end if;
    v_gx := least(v_room.width - 1, greatest(0, coalesce((v_item->>'gx')::int, 0)));
    v_gy := least(v_room.height - 1, greatest(0, coalesce((v_item->>'gy')::int, 0)));
    v_rot := coalesce((v_item->>'rot')::int, 0) & 3;
    insert into sbc.room_placements (owner_emp, item_code, gx, gy, rot, z_layer, state)
    values (v_emp, v_code, v_gx, v_gy, v_rot, case when v_cat.walkable then 0 else 1 end, coalesce(v_item->'state', '{}'::jsonb));
  end loop;

  return sbc.ok(jsonb_build_object('saved', true));
end $$;

-- ── API 3: บันทึก Avatar จากหน้าตู้เสื้อผ้าหลัก ───────────────────────────────────────────
create or replace function api.room_avatar_save(p_token text, p_avatar jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp text;
  v_mode text := case when p_avatar->>'mode' = 'human' then 'human' else 'bunny' end;
  v_gen  text := case when p_avatar->>'gender' in ('male', 'female') then p_avatar->>'gender' else 'neutral' end;
  v_h    numeric(3,2) := least(1.15, greatest(0.85, coalesce((p_avatar->>'height_scale')::numeric, 1.00)));
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  perform sbc.room_ensure_home(v_emp);

  update sbc.room_avatars
     set mode         = v_mode,
         gender       = v_gen,
         height_scale = v_h,
         skin         = coalesce(nullif(left(p_avatar->>'skin', 16), ''), skin),
         face         = coalesce(nullif(left(p_avatar->>'face', 24), ''), face),
         hair         = coalesce(nullif(left(p_avatar->>'hair', 48), ''), hair),
         hair_color   = coalesce(nullif(left(p_avatar->>'hair_color', 16), ''), hair_color),
         top          = coalesce(nullif(left(p_avatar->>'top', 48), ''), top),
         top_color    = coalesce(nullif(left(p_avatar->>'top_color', 16), ''), top_color),
         bottom       = coalesce(nullif(left(p_avatar->>'bottom', 48), ''), bottom),
         bottom_color = coalesce(nullif(left(p_avatar->>'bottom_color', 16), ''), bottom_color),
         shoes        = coalesce(nullif(left(p_avatar->>'shoes', 48), ''), shoes),
         hat          = coalesce(left(coalesce(p_avatar->>'hat', ''), 48), ''),
         updated_at   = now()
   where emp_id = v_emp;

  return sbc.ok(jsonb_build_object('saved', true));
end $$;

grant execute on function api.room_enter(text, text) to anon, authenticated, service_role;
grant execute on function api.room_save_layout(text, text, text, text, text, text, jsonb) to anon, authenticated, service_role;
grant execute on function api.room_avatar_save(text, jsonb) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('111_my_room_core') on conflict do nothing;
notify pgrst, 'reload schema';
