-- =====================================================================
-- 117_my_room_avatar_v2.sql — 👗 Upgrade Pack D · D2–D3: ตัวละคร v2 (รูปร่างแยกเพศ + ปั้นหุ่น + หน้า/แต่งหน้า)
--   1. sbc.room_avatars.extra jsonb — เก็บค่าใหม่ทั้งหมดในช่องเดียว (ของเดิมไม่หาย · room_enter/room_sync ส่งออกให้อัตโนมัติผ่าน row_to_json)
--        body : { bust, waist, hips, shoulders, muscle, legs, head }  ค่า 0..1 (0.5 = กลาง)
--        face : { shape, nose, lashes, liner, lip, shadow, blush_c, freckles, mole, beard, ears }
--        hair_hi : สีไฮไลต์ผม '#rrggbb' หรือ ''  ·  makeup : รหัสสินค้าหมวด makeup ที่เป็นเจ้าของ หรือ ''
--   2. หมวดสินค้าใหม่ 'makeup' (เครื่องสำอาง/ลวดลายบนหน้าแบบพิเศษ) + 'set' (ชุดเซ็ตซื้อทีเดียวได้หลายชิ้น · ใช้ใน 118)
--   3. api.room_avatar_save: รับตาแบบใหม่ + ทำความสะอาด extra ฝั่งเซิร์ฟเวอร์ (ตัดค่าแปลก/คีย์ที่ไม่รู้จัก · makeup ต้องเป็นเจ้าของ)
--   รันซ้ำได้
-- =====================================================================
begin;

alter table sbc.room_avatars add column if not exists extra jsonb not null default '{}'::jsonb;

alter table sbc.room_catalog drop constraint if exists room_catalog_category_check;
alter table sbc.room_catalog add constraint room_catalog_category_check check (category in (
  'floor', 'wall', 'window', 'furniture', 'rug', 'decor', 'light', 'plant', 'wall_decor',
  'hair', 'face', 'top', 'bottom', 'shoes', 'hat', 'glasses', 'acc', 'back', 'vibe', 'makeup', 'set'
));

-- ทำความสะอาด extra (คืน jsonb ที่ปลอดภัยเสมอ)
create or replace function sbc.room_avatar_extra_clean(p_emp text, p_in jsonb, p_old jsonb)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_in   jsonb := case when jsonb_typeof(p_in) = 'object' then p_in else '{}'::jsonb end;
  v_old  jsonb := case when jsonb_typeof(p_old) = 'object' then p_old else '{}'::jsonb end;
  v_body jsonb := '{}'::jsonb;
  v_face jsonb := '{}'::jsonb;
  v_hex  text := '^#[0-9a-fA-F]{6}$';
  k      text;
  f      jsonb;
  n      numeric;
begin
  if jsonb_typeof(v_in->'body') = 'object' then
    foreach k in array array['bust', 'waist', 'hips', 'shoulders', 'muscle', 'legs', 'head'] loop
      if jsonb_typeof(v_in->'body'->k) = 'number' then
        n := least(1, greatest(0, (v_in->'body'->>k)::numeric));
        v_body := v_body || jsonb_build_object(k, round(n, 2));
      end if;
    end loop;
  else
    v_body := coalesce(v_old->'body', '{}'::jsonb);
  end if;

  if jsonb_typeof(v_in->'face') = 'object' then
    f := v_in->'face';
    if f->>'shape' in ('round', 'oval', 'square', 'v', 'heart') then v_face := v_face || jsonb_build_object('shape', f->>'shape'); end if;
    if f->>'nose' in ('none', 'button', 'small', 'round', 'long', 'pointy') then v_face := v_face || jsonb_build_object('nose', f->>'nose'); end if;
    if f->>'beard' in ('none', 'stubble', 'mustache', 'goatee', 'full', 'chin') then v_face := v_face || jsonb_build_object('beard', f->>'beard'); end if;
    if f->>'ears' in ('normal', 'elf', 'small') then v_face := v_face || jsonb_build_object('ears', f->>'ears'); end if;
    foreach k in array array['lashes', 'liner', 'freckles', 'mole'] loop
      if jsonb_typeof(f->k) = 'boolean' then v_face := v_face || jsonb_build_object(k, (f->>k)::boolean); end if;
    end loop;
    foreach k in array array['lip', 'shadow', 'blush_c'] loop
      if coalesce(f->>k, '') ~ v_hex or f->>k = '' then v_face := v_face || jsonb_build_object(k, f->>k); end if;
    end loop;
  else
    v_face := coalesce(v_old->'face', '{}'::jsonb);
  end if;

  return jsonb_build_object(
    'body', v_body,
    'face', v_face,
    'hair_hi', case when coalesce(v_in->>'hair_hi', '') ~ v_hex then v_in->>'hair_hi'
                    when v_in ? 'hair_hi' then '' else coalesce(v_old->>'hair_hi', '') end,
    'makeup', case when coalesce(v_in->>'makeup', '') = '' and v_in ? 'makeup' then ''
                   when coalesce(v_in->>'makeup', '') <> '' and sbc.room_owns(p_emp, v_in->>'makeup') then left(v_in->>'makeup', 48)
                   else coalesce(v_old->>'makeup', '') end
  );
end $$;
revoke all on function sbc.room_avatar_extra_clean(text, jsonb, jsonb) from public, anon, authenticated;

create or replace function api.room_avatar_save(p_token text, p_avatar jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp  text;
  v_mode text := case when p_avatar->>'mode' = 'human' then 'human' else 'bunny' end;
  v_gen  text := case when p_avatar->>'gender' in ('male', 'female') then p_avatar->>'gender' else 'neutral' end;
  v_h    numeric(3,2) := least(1.15, greatest(0.85, coalesce((p_avatar->>'height_scale')::numeric, 1.00)));
  v_hex  text := '^#[0-9a-fA-F]{6}$';
  a      sbc.room_avatars%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  perform sbc.room_ensure_home(v_emp);
  select * into a from sbc.room_avatars where emp_id = v_emp;

  update sbc.room_avatars set
    mode         = v_mode,
    gender       = v_gen,
    height_scale = v_h,
    build        = case when p_avatar->>'build' in ('slim', 'normal', 'chubby') then p_avatar->>'build' else a.build end,
    skin         = case when coalesce(p_avatar->>'skin', '') ~ v_hex then p_avatar->>'skin' else a.skin end,
    face         = coalesce(nullif(left(p_avatar->>'face', 24), ''), a.face),
    eyes         = case when p_avatar->>'eyes' in ('round','sparkle','happy','sleepy','cat','star','heart','wink','big','dot','cool',
                                                   'almond','sharp','droopy','anime','closed','glow','sleepy2','teary','button','spiral')
                        then p_avatar->>'eyes' else a.eyes end,
    eye_color    = case when coalesce(p_avatar->>'eye_color', '') ~ v_hex then p_avatar->>'eye_color' else a.eye_color end,
    brows        = case when p_avatar->>'brows' in ('none','soft','thick','angry','worried','thin','arched','straight') then p_avatar->>'brows' else a.brows end,
    mouth        = case when p_avatar->>'mouth' in ('smile','grin','cat','o','tongue','flat','smirk','pout','laugh','kiss','teeth') then p_avatar->>'mouth' else a.mouth end,
    blush        = coalesce((p_avatar->>'blush')::boolean, a.blush),
    hair         = case when coalesce(p_avatar->>'hair', '') <> '' and sbc.room_owns(v_emp, p_avatar->>'hair') then left(p_avatar->>'hair', 48) else a.hair end,
    hair_color   = case when coalesce(p_avatar->>'hair_color', '') ~ v_hex then p_avatar->>'hair_color' else a.hair_color end,
    top          = case when coalesce(p_avatar->>'top', '') <> '' and sbc.room_owns(v_emp, p_avatar->>'top') then left(p_avatar->>'top', 48) else a.top end,
    top_color    = case when coalesce(p_avatar->>'top_color', '') ~ v_hex then p_avatar->>'top_color' else a.top_color end,
    bottom       = case when coalesce(p_avatar->>'bottom', '') <> '' and sbc.room_owns(v_emp, p_avatar->>'bottom') then left(p_avatar->>'bottom', 48) else a.bottom end,
    bottom_color = case when coalesce(p_avatar->>'bottom_color', '') ~ v_hex then p_avatar->>'bottom_color' else a.bottom_color end,
    shoes        = case when coalesce(p_avatar->>'shoes', '') <> '' and sbc.room_owns(v_emp, p_avatar->>'shoes') then left(p_avatar->>'shoes', 48) else a.shoes end,
    shoes_color  = case when coalesce(p_avatar->>'shoes_color', '') ~ v_hex then p_avatar->>'shoes_color' else a.shoes_color end,
    hat          = case when sbc.room_owns(v_emp, p_avatar->>'hat') then coalesce(left(p_avatar->>'hat', 48), '') else a.hat end,
    glasses      = case when sbc.room_owns(v_emp, p_avatar->>'glasses') then coalesce(left(p_avatar->>'glasses', 48), '') else a.glasses end,
    acc          = case when sbc.room_owns(v_emp, p_avatar->>'acc') then coalesce(left(p_avatar->>'acc', 48), '') else a.acc end,
    back         = case when sbc.room_owns(v_emp, p_avatar->>'back') then coalesce(left(p_avatar->>'back', 48), '') else a.back end,
    vibe         = case when coalesce(p_avatar->>'vibe', '') <> '' and sbc.room_owns(v_emp, p_avatar->>'vibe') then left(p_avatar->>'vibe', 48) else a.vibe end,
    fur_color    = case when coalesce(p_avatar->>'fur_color', '') ~ v_hex then p_avatar->>'fur_color' else a.fur_color end,
    scarf_color  = case when coalesce(p_avatar->>'scarf_color', '') ~ v_hex then p_avatar->>'scarf_color' else a.scarf_color end,
    extra        = case when p_avatar ? 'extra' then sbc.room_avatar_extra_clean(v_emp, p_avatar->'extra', a.extra) else a.extra end,
    updated_at   = now()
  where emp_id = v_emp;

  return sbc.ok(jsonb_build_object('saved', true));
end $$;
grant execute on function api.room_avatar_save(text, jsonb) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('117_my_room_avatar_v2') on conflict do nothing;
commit;
notify pgrst, 'reload schema';
