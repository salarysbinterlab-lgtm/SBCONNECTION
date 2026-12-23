-- =====================================================================
-- 113_season_pass_house_rewards.sql — 🎁 My Room Phase 7: Season Pass แจกธนบัตรกระต่าย & ไอเทมแต่งบ้าน/แต่งตัว + Admin Editor
--   1. ขยาย sbc.season_items ให้รองรับ kind = 'bucks' (ธนบัตรกระต่าย 💵) และ 'room_item' (ไอเทมแต่งบ้าน/แฟชั่น)
--   2. อัปเกรด api.season_claim ให้โอนธนบัตรกระต่ายเข้า bunny_wallets หรือส่งไอเทมเข้า room_inventory ทันที
--   3. Admin RPCs: adm_season_items_list, adm_season_item_save, adm_season_item_delete, adm_room_shop_stats
-- =====================================================================

alter table sbc.season_items drop constraint if exists season_items_kind_check;
alter table sbc.season_items
  add constraint season_items_kind_check check (kind in ('title', 'frame', 'name_fx', 'bucks', 'room_item'));

alter table sbc.season_items add column if not exists bucks_amount   int not null default 0 check (bucks_amount >= 0);
alter table sbc.season_items add column if not exists room_item_code text references sbc.room_catalog(code) on delete set null;

-- Seed ตัวอย่างรางวัลธนบัตรกระต่ายและไอเทมแต่งบ้านบางเลเวลที่ยังว่าง (ไม่ทับของเดิมที่มีอยู่แล้ว)
insert into sbc.season_items (level, kind, code, label_th, label_en, icon, style, bucks_amount, room_item_code) values
  (3,  'bucks',     'sp_bucks_lv3',  'ธนบัตรกระต่าย 150',       '150 Bunny Bucks',       '💵', '', 150, null),
  (7,  'bucks',     'sp_bucks_lv7',  'ธนบัตรกระต่าย 250',       '250 Bunny Bucks',       '💵', '', 250, null),
  (12, 'room_item', 'sp_item_lv12',  'พรมกลมหน้ากระต่าย SB',    'SB Bunny Round Rug',    '🧶', '', 0,   'rug_bunny_sb'),
  (18, 'bucks',     'sp_bucks_lv18', 'ธนบัตรกระต่าย 400',       '400 Bunny Bucks',       '💵', '', 400, null),
  (28, 'room_item', 'sp_item_lv28',  'ตุ๊กตากระต่าย SB ยักษ์',  'Giant SB Bunny Plush',  '🐰', '', 0,   'decor_bunny_plush')
on conflict (level) do nothing;

-- ── อัปเกรด api.season_claim ให้รองรับทั้ง Cosmetic เดิม + ธนบัตรกระต่าย + ไอเทมแต่งบ้าน/แต่งตัว ──
create or replace function api.season_claim(p_token text, p_level int default 0)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp   text;
  s       sbc.seasons%rowtype;
  v_act   jsonb;
  v_lvl   int;
  v_lv    int;
  v_pts   int := 0;
  v_bucks int := 0;
  v_cnt   int := 0;
  v_items jsonb := '[]'::jsonb;
  it      sbc.season_items%rowtype;
  v_bal   int;
  v_bbal  int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into s from sbc.seasons where active order by id desc limit 1;
  if not found then return sbc.err('E_NOT_FOUND'); end if;

  v_act := sbc.season_actions(v_emp, s.start_at, s.end_at);
  v_lvl := least(s.max_level, coalesce((v_act->>'total')::int, 0) / greatest(1, s.actions_per_level));
  if v_lvl < 1 then return sbc.err('E_INVALID'); end if;

  for v_lv in
    select gs from generate_series(
      case when coalesce(p_level, 0) > 0 then p_level else 1 end,
      case when coalesce(p_level, 0) > 0 then least(p_level, v_lvl) else v_lvl end
    ) gs
    where not exists (select 1 from sbc.season_claims where season_id = s.id and emp_id = v_emp and level = gs)
  loop
    select * into it from sbc.season_items where level = v_lv;
    if found then
      insert into sbc.season_claims(season_id, emp_id, level, points, item_code) values (s.id, v_emp, v_lv, 0, it.code) on conflict do nothing;
      if found then
        if it.kind = 'bucks' and it.bucks_amount > 0 then
          insert into sbc.bunny_wallets (emp_id) values (v_emp) on conflict (emp_id) do nothing;
          update sbc.bunny_wallets
             set balance      = balance + it.bucks_amount,
                 total_earned = total_earned + it.bucks_amount,
                 updated_at   = now()
           where emp_id = v_emp
           returning balance into v_bbal;
          insert into sbc.bunny_ledger (emp_id, amount, balance_after, kind, ref_id, note)
          values (v_emp, it.bucks_amount, v_bbal, 'season_pass', 'lv' || v_lv::text, 'รางวัล Season Pass Lv.' || v_lv::text);
          v_bucks := v_bucks + it.bucks_amount;
        elsif it.kind = 'room_item' and it.room_item_code is not null then
          insert into sbc.room_inventory (emp_id, item_code, qty)
          values (v_emp, it.room_item_code, 1)
          on conflict (emp_id, item_code) do update set qty = sbc.room_inventory.qty + 1;
        else
          insert into sbc.emp_cosmetics(emp_id, item_code, kind) values (v_emp, it.code, it.kind) on conflict do nothing;
        end if;
        v_items := v_items || jsonb_build_array(jsonb_build_object(
          'level', v_lv, 'code', it.code, 'kind', it.kind, 'label_th', it.label_th, 'icon', it.icon, 'bucks', it.bucks_amount
        ));
        v_cnt := v_cnt + 1;
      end if;
    else
      insert into sbc.season_claims(season_id, emp_id, level, points) values (s.id, v_emp, v_lv, s.pts_per_level) on conflict do nothing;
      if found then
        v_pts := v_pts + s.pts_per_level;
        v_cnt := v_cnt + 1;
      end if;
    end if;
  end loop;

  if v_cnt = 0 then return sbc.ok(jsonb_build_object('claimed', 0, 'points', 0, 'bucks', 0, 'items', '[]'::jsonb)); end if;
  if v_pts > 0 then
    v_bal := sbc.add_points(v_emp, v_pts, 'SEASON_CLAIM', 'season', s.id::text);
  else
    select balance into v_bal from sbc.point_balances where emp_id = v_emp;
  end if;
  return sbc.ok(jsonb_build_object('claimed', v_cnt, 'points', v_pts, 'bucks', v_bucks, 'items', v_items, 'balance', coalesce(v_bal, 0)));
end $$;

-- ── Admin: ดึงรายการของรางวัล Season Pass (Lv.1–100) + แคตตาล็อก My House ──────────────────
create or replace function api.adm_season_items_list(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_adm text;
  v_items jsonb;
  v_cat   jsonb;
begin
  v_adm := sbc.admin_emp(p_token, 'rewards.manage');
  if v_adm is null then return sbc.err('E_FORBIDDEN'); end if;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb) into v_items
  from (
    select level, kind, code, label_th, label_en, icon, style, bucks_amount, room_item_code
      from sbc.season_items order by level asc
  ) t;

  select coalesce(jsonb_agg(row_to_json(c)::jsonb), '[]'::jsonb) into v_cat
  from (
    select code, category, name_th, name_en, price, active
      from sbc.room_catalog order by sort_order asc, code asc
  ) c;

  return sbc.ok(jsonb_build_object('items', v_items, 'room_catalog', v_cat));
end $$;

-- ── Admin: เพิ่ม/แก้ไขรางวัล Season Pass รายเลเวล (แจกธนบัตรกระต่าย/ไอเทมแต่งบ้าน/ของแต่ง) ──
create or replace function api.adm_season_item_save(p_token text, p_item jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_adm   text;
  v_lv    int  := coalesce((p_item->>'level')::int, 0);
  v_kind  text := lower(btrim(coalesce(p_item->>'kind', 'bucks')));
  v_code  text;
  v_th    text := btrim(coalesce(p_item->>'label_th', ''));
  v_en    text := btrim(coalesce(p_item->>'label_en', ''));
  v_ic    text := coalesce(nullif(btrim(coalesce(p_item->>'icon', '')), ''), case when v_kind = 'bucks' then '💵' when v_kind = 'room_item' then '🛋️' else '✨' end);
  v_bucks int  := greatest(0, coalesce((p_item->>'bucks_amount')::int, 0));
  v_rcode text := nullif(btrim(coalesce(p_item->>'room_item_code', '')), '');
  v_rcat  sbc.room_catalog%rowtype;
begin
  v_adm := sbc.admin_emp(p_token, 'rewards.manage');
  if v_adm is null then return sbc.err('E_FORBIDDEN'); end if;
  if v_lv < 1 or v_lv > 100 then return sbc.err('E_INVALID'); end if;
  if v_kind not in ('title', 'frame', 'name_fx', 'bucks', 'room_item') then return sbc.err('E_INVALID'); end if;

  if v_kind = 'room_item' then
    select * into v_rcat from sbc.room_catalog where code = v_rcode;
    if not found then return sbc.err('E_NOT_FOUND'); end if;
    if v_th = '' then v_th := v_rcat.name_th; end if;
    if v_en = '' then v_en := v_rcat.name_en; end if;
  elsif v_kind = 'bucks' then
    if v_bucks <= 0 then return sbc.err('E_INVALID'); end if;
    if v_th = '' then v_th := 'ธนบัตรกระต่าย ' || v_bucks::text; end if;
    if v_en = '' then v_en := v_bucks::text || ' Bunny Bucks'; end if;
  end if;

  if v_th = '' then return sbc.err('E_INVALID'); end if;
  if v_en = '' then v_en := v_th; end if;
  v_code := coalesce(nullif(btrim(coalesce(p_item->>'code', '')), ''), 'sp_' || v_kind || '_lv' || v_lv::text);

  insert into sbc.season_items (level, kind, code, label_th, label_en, icon, style, bucks_amount, room_item_code)
  values (v_lv, v_kind, v_code, v_th, v_en, v_ic, coalesce(p_item->>'style', ''), case when v_kind = 'bucks' then v_bucks else 0 end, case when v_kind = 'room_item' then v_rcode else null end)
  on conflict (level) do update set
    kind           = excluded.kind,
    label_th       = excluded.label_th,
    label_en       = excluded.label_en,
    icon           = excluded.icon,
    style          = excluded.style,
    bucks_amount   = excluded.bucks_amount,
    room_item_code = excluded.room_item_code;

  perform sbc.log_event(v_adm, 'BUCKS_ADMIN', 'season_items', v_lv::text, null, jsonb_build_object('kind', v_kind, 'bucks', v_bucks, 'room_item', v_rcode));
  return sbc.ok(jsonb_build_object('saved', true, 'level', v_lv));
end $$;

create or replace function api.adm_season_item_delete(p_token text, p_level int)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_adm text;
begin
  v_adm := sbc.admin_emp(p_token, 'rewards.manage');
  if v_adm is null then return sbc.err('E_FORBIDDEN'); end if;
  delete from sbc.season_items where level = p_level;
  return sbc.ok(jsonb_build_object('deleted', true));
end $$;

-- ── Admin: ดูรายการแคตตาล็อกร้านค้า My House ทั้งหมด (รวมที่ปิดไว้) ────────────────────────
create or replace function api.adm_room_catalog_all(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; v_items jsonb;
begin
  v_adm := sbc.admin_emp(p_token, 'rewards.manage');
  if v_adm is null then return sbc.err('E_FORBIDDEN'); end if;
  select coalesce(jsonb_agg(row_to_json(c)::jsonb), '[]'::jsonb) into v_items
  from (
    select code, category, name_th, name_en, price, grid_w, grid_h, walkable, rotatable, wall_only, interact, is_starter, protected, sort_order, active
      from sbc.room_catalog order by sort_order asc, code asc
  ) c;
  return sbc.ok(jsonb_build_object('items', v_items));
end $$;

grant execute on function api.season_claim(text, int) to anon, authenticated, service_role;
grant execute on function api.adm_season_items_list(text) to anon, authenticated, service_role;
grant execute on function api.adm_season_item_save(text, jsonb) to anon, authenticated, service_role;
grant execute on function api.adm_season_item_delete(text, int) to anon, authenticated, service_role;
grant execute on function api.adm_room_catalog_all(text) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('113_season_pass_house_rewards') on conflict do nothing;
notify pgrst, 'reload schema';
