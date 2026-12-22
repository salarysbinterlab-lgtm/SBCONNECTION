# 🗑️ น้อง SB Buddy — ระบบลบประวัติการโต้ตอบ (Q&A)

> **สถานะ:** ✅ **เสร็จสมบูรณ์แล้ว (`#0238`, `#0243` · `099_buddy_clear_history.sql` + `101_buddy_delete_fix.sql` · `buddy_clear_099`, `buddy_delete_fix_101`)**

---

## 1. วิเคราะห์ระบบปัจจุบัน (`079_sb_buddy_ai.sql`, `core/buddy.js`, `admin/buddy.js`)
- ประวัติการถาม-ตอบทั้งหมดเก็บอยู่ในตาราง **`sbc.buddy_qa_log`** (`id, emp_id, question, answer, source, helpful, day_th, created_at`)
- ฝั่งพนักงาน (`api.buddy_today`) ดึงเฉพาะ `day_th = sbc.today_th()` (ล้างอัตโนมัติหลัง 00:00 น.) แต่ยังไม่มีปุ่มกดล้างเองระหว่างวัน
- ฝั่งแอดมิน (`admin/buddy.js`) ดูประวัติผ่าน `api.adm_buddy_logs` และมีเฉพาะปุ่ม `✨ สอนน้อง` — ยังไม่มีปุ่มลบประวัติ Q&A รายบรรทัด หรือล้างทั้งหมด

---

## 2. แนวทางออกแบบที่เหมาะสมที่สุด (แยก 2 ฝั่งชัดเจน)

### ฝั่งที่ 1: พนักงาน (Soft-Clear — ล้างหน้าจอแชททันที แต่ไม่ทำลายข้อมูลวิเคราะห์)
- **เหตุผล:** ตามเจตนารมณ์เดิมของระบบ ("เก็บข้อมูลไว้ให้แอดมินวิเคราะห์พัฒนา AI แต่ฝั่งแชท user ล้างสะอาดได้")
- **SQL (`099_buddy_clear_history.sql`):**
  - เพิ่มคอลัมน์ `user_cleared boolean not null default false` ใน `sbc.buddy_qa_log`
  - อัปเดต `api.buddy_today` ให้กรองเพิ่ม `and not l.user_cleared`
  - เพิ่ม `api.buddy_clear_today(p_token text, p_id bigint default null)`:
    - ถ้าส่ง `p_id` → ซ่อนเฉพาะข้อความนั้น (`id = p_id and emp_id = v_emp`)
    - ถ้าไม่ส่ง `p_id` (null) → ซ่อนแชทของวันนี้ทั้งหมดของพนักงานคนนั้น
- **Frontend (`frontend/js/core/buddy.js`, `frontend/css/app.css`):**
  - ✅ เพิ่มปุ่ม **🗑️ ล้างแชท** บนหัว Drawer ข้างปุ่ม `✕` (พร้อม `confirmBox`) → ล้างประวัติ Q&A วันนี้ทั้งหมดกลับสู่หน้าต้อนรับทันที แม้รีเฟรชหน้าก็ไม่กลับมา
  - ✅ เพิ่มปุ่ม **🗑️ ลบ Q&A** ท้ายทุกคู่สนทนา → ลบหายพร้อมกันทั้งบับเบิลคำถาม (Q) และคำตอบ (A)
  - ✅ ปรับ `.buddy-bg` เป็น `z-index: 96` ให้ `confirmBox` (`100`) และ `toast` (`200`) แสดงอยู่ด้านบนไม่โดนบัง

### ฝั่งที่ 2: แอดมิน (Hard-Delete — ลบจริงออกจากฐานข้อมูล)
- **SQL (`099_buddy_clear_history.sql`):**
  - `api.adm_buddy_log_delete(p_token text, p_id bigint)`: ลบประวัติ Q&A รายบรรทัด (เช็กสิทธิ์ `news.manage` / `admin.view`)
  - `api.adm_buddy_log_clear(p_token text, p_days int default 0)`:
    - `p_days = 0` → ล้างประวัติ Q&A ทั้งหมด (เหมาะสำหรับเคลียร์ช่วงทดสอบ)
    - `p_days > 0` → ลบเฉพาะประวัติที่เก่ากว่า `p_days` วัน (เช่น เก่ากว่า 30 วัน)
  - บันทึก event `BUDDY_LOG_DELETE` และปิดท้ายด้วย `notify pgrst, 'reload schema';`
- **Frontend (`frontend/js/admin/buddy.js`):**
  - เพิ่มปุ่ม **🗑️ ลบ** ท้ายแต่ละแถวในแท็บ "ประวัติการถาม-ตอบทั้งหมด" พร้อม `confirmBox`
  - เพิ่มปุ่ม **🗑️ ล้างประวัติ Q&A** ด้านบนของแท็บ Logs (เลือกได้ว่าจะลบทั้งหมด หรือลบที่เก่ากว่า 30 วัน)

---

## 3. ไฟล์ที่ดำเนินการเรียบร้อยแล้ว (`#0238`)
1. `backend/supabase/migrations/099_buddy_clear_history.sql` *(ใหม่ — `user_cleared`, `api.buddy_today`, `api.buddy_clear_today`, `api.adm_buddy_logs`, `api.adm_buddy_log_delete`, `api.adm_buddy_log_clear`)*
2. `backend/supabase/verify/v3_verify.sql` *(เพิ่มด่านตรวจ `buddy_clear_099`)*
3. `frontend/js/core/buddy.js` + `frontend/css/app.css` *(ปุ่มล้างแชท + ลบคู่ Q&A + แก้ z-index)*
4. `frontend/js/admin/buddy.js` *(ปุ่มลบ Q&A รายแถว + ลบเก่ากว่า 30 วัน + ล้างประวัติ Q&A ทั้งหมด + ป้ายผู้ใช้ล้างแล้ว)*
5. `_ai/CHANGELOG.txt` (`#0238`) + ผ่าน `node scripts/check.mjs` ครบทุกด่าน (295 ไฟล์)

> **หมายเหตุ:** ระบบคลังความรู้ที่แอดมินสอนไว้ (`sbc.buddy_kb`) จะไม่ถูกลบไปด้วยเมื่อกดล้างประวัติการโต้ตอบ
