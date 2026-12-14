-- =============================================================================
-- 037_gifts.sql — กล่องของขวัญ (ผู้ใช้สั่ง 2026-12-14 · เฟส 1)
--   เหรียญใหม่ + ของรางวัลที่อนุมัติ/ส่งมอบแล้ว → "ของขวัญรอเปิด" · เปิดแล้วจำไว้ (opened_at)
--   นับเฉพาะของที่ได้หลังไฟล์นี้รันครั้งแรก (gifts.since) — ของเก่าไม่กลายเป็นกล่องค้าง · ไม่แก้ข้อมูลเดิม
-- =============================================================================

alter table sbc.medal_awards add column if not exists opened_at timestamptz;
alter table sbc.redemptions  add column if not exists opened_at timestamptz;
create index if not exists medal_awards_gift_ix on sbc.medal_awards (emp_id) where opened_at is null;
create index if not exists redemptions_gift_ix  on sbc.redemptions (emp_id) where opened_at is null;

insert into sbc.settings(key, value, description, is_public, level)
values ('gifts.since', to_jsonb(now()), 'เริ่มนับกล่องของขวัญ (ของที่ได้ก่อนเวลานี้ไม่ขึ้นเป็นกล่อง)', false, 'system')
on conflict (key) do nothing;

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('GIFT_OPEN', 'engage', 'เปิดกล่องของขวัญ', 'Opened a gift', false)
on conflict (code) do nothing;

create or replace function sbc.gifts_since()
returns timestamptz language sql stable set search_path = pg_catalog, sbc as $$
  select coalesce((select (value #>> '{}')::timestamptz from sbc.settings where key = 'gifts.since'), now())
$$;

-- ของขวัญรอเปิดของฉัน (เหรียญ + ของรางวัล) ใหม่สุดก่อน
create or replace function api.gifts(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_since timestamptz := sbc.gifts_since();
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x order by x->>'at' desc) from (
    select jsonb_build_object('kind', 'medal', 'id', a.id, 'at', a.awarded_at, 'medal', sbc.medal_json(m)) x
      from sbc.medal_awards a join sbc.medals m on m.id = a.medal_id
     where a.emp_id = v_emp and a.opened_at is null and a.source <> 'backfill' and a.awarded_at >= v_since
    union all
    select jsonb_build_object('kind', 'reward', 'id', r.id, 'at', coalesce(r.handled_at, r.created_at), 'status', r.status,
             'reward', jsonb_build_object('name', w.name, 'name_en', w.name_en, 'cost', r.cost, 'image', sbc.file_url(w.image_file, 600)))
      from sbc.redemptions r join sbc.rewards w on w.id = r.reward_id
     where r.emp_id = v_emp and r.opened_at is null and r.status in ('approved', 'delivered')
       and coalesce(r.handled_at, r.created_at) >= v_since
    limit 20) t), '[]'::jsonb)));
end $$;

create or replace function api.gift_open(p_token text, p_kind text, p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; n int;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if p_kind = 'medal' then
    update sbc.medal_awards set opened_at = now() where id = p_id and emp_id = v_emp and opened_at is null;
  elsif p_kind = 'reward' then
    update sbc.redemptions set opened_at = now() where id = p_id and emp_id = v_emp and opened_at is null;
  else
    return sbc.err('E_INVALID');
  end if;
  get diagnostics n = row_count;
  if n > 0 then perform sbc.log_event(v_emp, 'GIFT_OPEN', p_kind, p_id::text, null, '{}'::jsonb, v_emp, 'app'); end if;
  return sbc.ok(jsonb_build_object('opened', n > 0));
end $$;

insert into sbc.migrations(name) values ('037_gifts') on conflict do nothing;
