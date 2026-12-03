# SB CARE (v3) — ตั้งค่าครั้งแรก (ทำครั้งเดียว)

**ทางลัด: ดับเบิลคลิก `SETUP.bat`** — พาทำทีละขั้น เปิดหน้าเว็บที่ต้องใช้ให้ คัดลอก SYS_KEY ใส่คลิปบอร์ดให้วาง ตรวจผลทุกข้อ
(รันซ้ำได้ ขั้นที่เสร็จแล้วข้ามเอง) ครบแล้วถามว่าจะกด PUSH ต่อเลยไหม · รายละเอียดแต่ละขั้นอยู่ด้านล่าง

ทำตามลำดับ ใช้เวลาราว 15 นาที หลังจากนี้ใช้ `PUSH.bat` อย่างเดียว

## 1. เครื่องนี้
1. ติดตั้ง Node.js 20 ขึ้นไป (มีอยู่แล้วจากแอปเก่า) และ Git
2. เปิด Command Prompt ที่โฟลเดอร์ `NEW APP` แล้วพิมพ์
   ```
   npx @google/clasp@3.4.1 login
   ```
   ล็อกอินด้วย `salary.sbinterlab@gmail.com`
3. เปิด https://script.google.com/home/usersettings → **Google Apps Script API = On**

## 2. Apps Script ตัวใหม่
1. เปิดโปรเจกต์ Apps Script (Script ID อยู่ใน `config/ids.json` → `apps_script.script_id`)
2. Project Settings (รูปเฟือง) → Script Properties → Add
   - `SUPABASE_SECRET_KEY` = คีย์ `sb_secret_...` ตัวที่ใช้อยู่ (Supabase → Project Settings → API Keys → Secret keys)
   - `SYS_KEY` = ค่าเดียวกับใน `config\.env.secret` (ข้อ 3 สร้างให้)
3. ห้ามวางค่าลับในแชต / LINE / อีเมล

## 3. ค่าลับในเครื่อง
ดับเบิลคลิก `CHECK.bat` 1 ครั้ง แล้ว `PUSH.bat` ครั้งแรกจะสร้าง `config\.env.secret` ให้
(คัดลอก `SUPABASE_ACCESS_TOKEN` จากแอปเก่าให้เองถ้ามี + สุ่ม `SYS_KEY` ให้)
→ เปิดไฟล์นั้น คัดลอก `SYS_KEY` ไปวางใน Script Properties (ข้อ 2)
→ ใส่ `FIRST_LOGIN_PASSWORD=` รหัสกลางเข้าครั้งแรก (ระบบเก็บเป็น hash ในฐาน ค่าจริงอยู่แค่ในไฟล์นี้)

## 4. ดันครั้งแรก
ดับเบิลคลิก `PUSH.bat` ระบบจะ
1. ตรวจค่าลับ / ID / CHANGELOG
2. สร้าง config ทุกไฟล์จาก `config/ids.json`
3. Supabase: สำรองฐาน → สร้าง schema `sbc` + `api` → **นำเข้าข้อมูลจากแอปเก่า** → ตรวจ
   (แอปเก่ายังใช้งานได้ตามปกติ ไม่ถูกแตะ)
4. Apps Script: อัปโค้ด → deployment เดิม (URL เดิม) → สร้างโฟลเดอร์ที่ขาด + แท็บ Sheet → ดึงข้อมูลพนักงานลง Sheet
5. GitHub: branch `v3` (ประวัติต่อจาก `main`)
6. Cloudflare: เว็บ preview `https://v3-sbconnection.salary-sbinterlab.workers.dev`
7. สำรองโค้ดขึ้น Drive โฟลเดอร์ `backup`
8. จด CHANGELOG + Sheet แท็บ DEPLOY

**ครั้งแรกครั้งเดียว:** ตอนขั้น Apps Script ระบบจะเปิดหน้าแก้โค้ด Apps Script ให้ → เลือกฟังก์ชัน `SB_SETUP` ด้านบน → Run →
Review permissions → เลือกบัญชี `salary.sbinterlab@gmail.com` → Allow → รอให้รันเสร็จ แล้วกลับมากด Enter ที่หน้าต่าง PUSH
(Google บังคับให้เจ้าของกดอนุญาตเอง · ทำครั้งเดียว · SB_SETUP ตั้งเวลาซิงก์ 10 นาทีให้ด้วย)

ถ้าหยุดกลางทาง อ่านบรรทัด `STOP` จะบอกว่าต้องทำอะไร ขั้นที่ยังไม่ถึงจะไม่ทำงาน

## 5. หลังดันครั้งแรก
- เปิด Sheet `Log_overall` → จะมีเมนู **SB CARE** (ถ้าสคริปต์ผูกกับ Sheet นี้)
- แก้ข้อมูลพนักงานในแท็บ `EMPLOYEES` → ระบบส่งเข้าฐานทุก 10 นาที (ดูผลที่คอลัมน์ `sync_status`)
- log ทั้งหมดไหลลงแท็บ `LOG_YYYY_MM` ทุก 10 นาที

## 6. วันสลับระบบ (ทดสอบบนเว็บ preview ผ่านแล้ว)
1. `BACKUP.bat`
2. `PUSH_LIVE.bat` (พิมพ์ LIVE) → ลิงก์เดิม https://sbconnection.salary-sbinterlab.workers.dev เป็น v3
3. Supabase SQL Editor → รัน `backend/supabase/manual/900_CUTOVER_ARCHIVE_OLD.sql`
   (ดึงกิจกรรมล่าสุดจากแอปเก่า แล้วย้ายตารางเก่าไป schema `archive` — ไม่ลบข้อมูล)
