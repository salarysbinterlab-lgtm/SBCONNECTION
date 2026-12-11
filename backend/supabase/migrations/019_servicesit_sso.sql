-- =============================================================================
-- 019_servicesit_sso.sql — ตั๋วเข้าระบบ ServicesIT จาก SB CARE (SSO ทางเดียว)
-- -----------------------------------------------------------------------------
--   SB CARE รู้อยู่แล้วว่าคนที่ล็อกอินอยู่คือใคร → ออก "ตั๋ว" ที่เซ็นลายเซ็นไว้ให้
--   ServicesIT ตรวจลายเซ็นด้วยกุญแจเดียวกัน แล้วให้พนักงานทั่วไปเข้าได้เลย
--   (role ที่มีรหัสผ่านของ ServicesIT เอง ยังต้องพิมพ์รหัสผ่าน — ฝั่งนั้นเป็นคนตัดสิน)
--
--   รูปแบบตั๋ว : <payload>.<signature>   (base64url ทั้งคู่)
--     payload   = {"e":"รหัสพนักงาน","x":หมดอายุ(unix),"n":"เลขสุ่มกันใช้ซ้ำ"}
--     signature = HMAC-SHA256 ของสตริง payload ด้วยกุญแจลับ
--   อายุ 2 นาที · ใช้ได้ครั้งเดียว (ServicesIT จำเลขสุ่มไว้กันยิงซ้ำ)
--
--   กุญแจลับ : settings 'servicesit.sso_secret' (is_public=false ไม่หลุดไปหน้าเว็บ)
--     ไฟล์นี้สุ่มให้อัตโนมัติถ้ายังไม่มี · ต้องเอาค่าเดียวกันไปใส่ Script Properties
--     ของ ServicesIT ชื่อ SBCARE_SSO_SECRET (ดูวิธีอ่านค่าใน _ai/CHANGELOG)
--   ถ้ายังไม่ได้ตั้งค่าฝั่ง ServicesIT → ตั๋วใช้ไม่ได้ แต่ปุ่มยังเข้าเว็บได้ตามปกติ
-- =============================================================================

insert into sbc.settings(key, value, description, is_public) values
  ('servicesit.sso_secret', '""', 'กุญแจลับเซ็นตั๋ว SSO ไป ServicesIT (ห้ามเปิดเผย / ต้องตรงกับ Script Properties SBCARE_SSO_SECRET)', false)
on conflict (key) do nothing;

-- สุ่มกุญแจให้ครั้งแรกครั้งเดียว (รันซ้ำไม่เปลี่ยนค่า ไม่งั้นสองฝั่งจะหลุดกัน)
update sbc.settings
   set value = to_jsonb(encode(extensions.gen_random_bytes(32), 'hex')), updated_at = now()
 where key = 'servicesit.sso_secret' and coalesce(value #>> '{}', '') = '';

-- base64url (ตัด = และขึ้นบรรทัดใหม่ที่ encode ใส่มาให้)
create or replace function sbc.b64url(p bytea)
returns text language sql immutable set search_path = pg_catalog, sbc as $$
  select translate(encode(p, 'base64'), '+/=' || chr(10) || chr(13), '-_')
$$;

-- ออกตั๋วให้คนที่ล็อกอิน SB CARE อยู่ (ใครไม่มี session ก็ขอไม่ได้)
create or replace function api.servicesit_ticket(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_secret text; v_payload text; v_body text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  v_secret := coalesce(sbc.setting('servicesit.sso_secret') #>> '{}', '');
  if v_secret = '' then return sbc.err('E_NOT_READY'); end if;   -- ยังไม่ตั้งกุญแจ → หน้าเว็บเปิดลิงก์เปล่าแทน

  v_payload := jsonb_build_object(
    'e', v_emp,
    'x', (extract(epoch from now()) + 120)::bigint,              -- อายุ 2 นาที
    'n', encode(extensions.gen_random_bytes(9), 'hex'))::text;
  v_body := sbc.b64url(convert_to(v_payload, 'UTF8'));

  return sbc.ok(jsonb_build_object(
    'ticket', v_body || '.' || sbc.b64url(extensions.hmac(v_body, v_secret, 'sha256'))));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

insert into sbc.messages(code, th, en) values
  ('E_NOT_READY', 'ยังไม่ได้ตั้งค่าส่วนนี้ กรุณาแจ้งผู้ดูแลระบบ', 'This feature is not configured yet')
on conflict (code) do nothing;

insert into sbc.migrations(name) values ('019_servicesit_sso') on conflict do nothing;
