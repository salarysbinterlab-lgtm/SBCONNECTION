-- 047_community.sql — เมนู "ชุมชน" รวมลิงก์เพจโซเชียลของบริษัท
-- เก็บเป็น setting เพื่อให้แอดมินเพิ่ม/ลบ/แก้ลิงก์ได้เองทีหลัง ไม่ต้อง deploy ใหม่
-- รูปแบบ: array ของ {key, th, en, url}
--   key ใช้เลือกไอคอน/สีประจำแพลตฟอร์มฝั่งหน้าเว็บ (facebook, website, youtube, instagram, x, tiktok)
--   ลิงก์ที่ใส่ไว้ตัดพารามิเตอร์ติดตาม (fbclid) ออกแล้ว เพื่อไม่ให้ค่าติดตามหลุดไปกับการคลิกของพนักงาน

insert into sbc.settings(key, value, description, is_public, level) values
  ('app.community_links',
   '[{"key":"facebook","th":"Carebeau Official","en":"Carebeau Official","url":"https://www.facebook.com/carebeauofficial"},
     {"key":"website","th":"Carebeau Enjoy","en":"Carebeau Enjoy","url":"https://www.carebeau-enjoy.com/"},
     {"key":"youtube","th":"Carebeau Club","en":"Carebeau Club","url":"https://www.youtube.com/@carebeauclub"},
     {"key":"instagram","th":"carebeauclub","en":"carebeauclub","url":"https://www.instagram.com/carebeauclub"},
     {"key":"x","th":"CarebeauC","en":"CarebeauC","url":"https://x.com/CarebeauC"},
     {"key":"tiktok","th":"carebeauclub","en":"carebeauclub","url":"https://www.tiktok.com/@carebeauclub"},
     {"key":"tiktok","th":"HR SB Interlab","en":"HR SB Interlab","url":"https://www.tiktok.com/@hr_sbinterlab"}]',
   'เมนูชุมชน: ลิงก์เพจโซเชียลของบริษัท — array ของ {key, th, en, url} · key = facebook/website/youtube/instagram/x/tiktok (ใช้เลือกไอคอนกับสี) · ว่าง [] = ซ่อนเมนู',
   true, 'admin')
on conflict (key) do nothing;

-- ส่งลิงก์ไปกับ home_extra ที่โครงหน้าจอโหลดอยู่แล้วตอนเข้าแอป (ไม่เพิ่มรีเควสต์ใหม่)
create or replace function api.home_extra(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object(
    'checkins', (select count(*) from sbc.checkins where emp_id = v_emp),
    'streak', (with d as (select day, day - (row_number() over (order by day))::int as g from sbc.checkins where emp_id = v_emp)
               select coalesce((select count(*) from d where g = (select g from d where day = (select max(day) from d))
                                 and (select max(day) from d) >= (now() at time zone 'Asia/Bangkok')::date - 1), 0)),
    'prefs', (select coalesce(extra->'prefs', '{}'::jsonb) from sbc.employees where emp_id = v_emp),
    'badges', sbc.badges(v_emp),
    'upcoming', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'kind', kind, 'label_th', label_th, 'label_en', label_en, 'color', color) order by day)
                 from (select * from sbc.calendar where kind <> 'weekend' and day >= (now() at time zone 'Asia/Bangkok')::date
                        order by day limit 5) c), '[]'::jsonb),
    'missions_open', (select count(*) from sbc.missions m where m.status = 'active'
                        and (m.start_at is null or m.start_at <= now()) and (m.end_at is null or m.end_at > now())
                        and (select count(*) from sbc.mission_submissions s where s.mission_id = m.id and s.emp_id = v_emp and s.status <> 'rejected') < m.max_per_user),
    'servicesit_url', sbc.setting('app.servicesit_url'),
    'community', coalesce(sbc.setting('app.community_links'), '[]'::jsonb)));
end $$;

insert into sbc.migrations(name) values ('047_community') on conflict do nothing;
notify pgrst, 'reload schema';
