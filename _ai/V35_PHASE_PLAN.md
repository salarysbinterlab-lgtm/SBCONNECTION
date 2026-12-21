# SB CARE v3.5 — แผนพัฒนาฟีเจอร์ทันสมัย & Gamification (5 Phases · Token-Safe)

> **กติกาการเซฟความคืบหน้า:**
> - อัปเดตสถานะในไฟล์นี้ + `_ai/CHANGELOG.txt` ทันทีทุกครั้งที่จบ 1 เฟส
> - ทุกเฟสต้องผ่าน `node scripts/check.mjs` + ด่านตรวจใน `v3_verify.sql` + ทดสอบตรรกะก่อนจบเฟส
> - **รายการที่ผู้ใช้สั่ง HOLD ไว้สำหรับอนาคต:** (1) Story 24 ชม. (2) เกมไว XO กระต่าย / กดเร็ววัดใจ *(หมายเหตุ: Lab Mystery ทำเสร็จแล้ว ดู `_ai/LAB_MYSTERY_PLAN.md`)*

---

## สถานะรวม (Master Progress)

| เฟส | ชื่อเฟส | Migration | สถานะ | รายละเอียดหลัก |
|---|---|---|---|---|
| **V3.5 Phase 1** | ⌘ Command Palette (`Ctrl+K`) + 🟩 Quiz Share (`🟩⬜`) & Streak | `076_ux_quiz_v2.sql` | ✅ **เสร็จแล้ว** | `#0173` · ผ่าน check.mjs |
| **V3.5 Phase 2** | 🎟️ Digital Employee Card + QR Check-in กิจกรรมบริษัทรับแต้ม | `077_emp_card_qr.sql` | ✅ **เสร็จแล้ว** | `#0175` · ผ่าน check.mjs (Hold รอดันพร้อมกัน) |
| **V3.5 Phase 3** | ~~ร้านค้าของแต่งโปรไฟล์ (Cosmetic Shop)~~ | — | ⏭️ **ยุบรวมเข้า Phase 4** | ผู้ใช้สั่งยุบแบบร้าน ไปปลดล็อกผ่าน SB Season Pass แทน |
| **V3.5 Phase 4** | 🎁 SB Season Pass (Lv.1–100 · 3 กิจกรรม=1 เวล · ของแต่งทุกเวล 10) + 📊 SB Wrapped | `078_season_pass_wrapped.sql` | ✅ **เสร็จแล้ว** | `#0176` · แอดมินตั้งค่า/เปิดปิดซีซันได้ · ผ่าน check.mjs |
| **V3.5 Phase 5** | 🐰 น้อง SB Buddy (Topbar Drawer ขวา · เคลียร์แชท 00:00 น. + เก็บ Q&A เรียนรู้) + ✨ AI ร่างโพสแอดมิน | `079_sb_buddy_ai.sql` | ✅ **เสร็จแล้ว** | `#0177` · ปลอดภัย คีย์อยู่ Apps Script เท่านั้น · ผ่าน check.mjs |

---

## รายละเอียดแต่ละเฟส (Technical Blueprint)

### ✅ V3.5 Phase 1 — Command Palette (`Ctrl+K`) + Quiz Share Card (`076_ux_quiz_v2.sql`)
- **Command Palette (`core/cmdk.js`):**
  - ปุ่ม `⌘K` / `ค้นหาด่วน` บน Top Nav Bar (กด `Ctrl+K` หรือ `Cmd+K` ได้จากทุกหน้า)
  - ค้นหาและวาร์ปได้ทันที: หน้าเมนูทั้งหมด, พนักงาน (`people_search`), ข่าว, ภารกิจ, ของรางวัล, เกม (ปาแครอท/มินิกอล์ฟ/วงล้อ/ควิซ)
- **Quiz Share Card & Streak (`076_ux_quiz_v2.sql` + `views/games.js`):**
  - เพิ่ม `api.quiz_streak(p_token)` คำนวณจำนวนวันตอบควิซต่อเนื่อง + ผลล่าสุด
  - ปุ่ม **"แชร์ผลควิซลงแชททีม"** สร้างข้อความแบบกล่องสี (เช่น `🧪 SB Quiz 18/12 · 🟩 ตอบถูก! 🔥 Streak 5 วัน`) ไม่สปอยล์คำตอบ

### ✅ V3.5 Phase 2 — Digital Employee Card + QR Event Check-in (`077_emp_card_qr.sql`)
- **Digital Employee Card (`views/profile.js` / modal):**
  - บัตรพนักงานดิจิทัลสวยๆ แสดงรูป, ชื่อ-นามสกุล, รหัสพนักงาน, ตำแหน่ง, แผนก, QR ประจำตัวพนักงาน (กดเปิดได้จากโปรไฟล์และหน้าแรก)
- **QR Event Check-in (`sbc.qr_events`, `sbc.qr_claims`):**
  - ฝั่งแอดมิน (`admin/qrevents.js`): สร้างกิจกรรมเช็คอิน (ชื่อกิจกรรม, แต้มที่จะแจก, วันเริ่ม-หมดอายุ, จำกัดคน/ครั้ง) → สร้าง QR Code ให้ดาวน์โหลด/ฉายขึ้นจอทันที + ดูรายชื่อคนสแกน
  - ฝั่งพนักงาน: สแกน QR ด้วยกล้องมือถือ (`BarcodeDetector` / ลิงก์ตรง `#/qr/<code>`) หรือพิมพ์รหัสกิจกรรม → รับแต้มเข้าบัญชีทันที (กันสแกนซ้ำ)

### ⏭️ V3.5 Phase 3 — ~~Cosmetic Shop / ร้านของแต่งโปรไฟล์~~ (ยุบรวมเข้า SB Season Pass ใน Phase 4)
- ตาราง `sbc.cosmetics` (หมวด `name_fx` ชื่อสีไล่เฉด, `title` ฉายาใต้ชื่อ, `frame` กรอบโปรไฟล์ลิมิเต็ด) + `sbc.emp_cosmetics` + คอลัมน์ `equipped jsonb` บน `sbc.employees`
- หน้าร้านของแต่งใน `views/rewards.js` (แท็บใหม่ `✨ ของแต่งโปรไฟล์`) ซื้อด้วยแต้ม + กดสวมใส่/ถอดได้ทันที
- แสดงผลชื่อสีไล่เฉดและฉายาในหน้าแรก, โปรไฟล์, อันดับ, และแชท

### ✅ V3.5 Phase 4 — Season Pass รายเดือน + SB Wrapped (`078_season_pass_wrapped.sql`)
- **Season Pass รายเดือน:** `api.season_pass(p_token)` + `api.season_claim(p_token, p_level)` คำนวณ XP ประจำเดือนอัตโนมัติจากเช็คอิน, อ่านข่าว, ภารกิจ, เกม, ชื่นชม → ปลดล็อกเลเวล 1–10 รับแต้มโบนัส / ของแต่งประจำซีซัน
- **SB Wrapped (Monthly Recap):** `api.my_wrapped(p_token, p_month)` สรุปไฮไลต์ประจำเดือนแบบสไลด์การ์ดสไตล์ Spotify Wrapped (เช็คอินกี่วัน, แต้มรวม, เพื่อนซี้ในแชท, เกมที่ชนะ, เหรียญที่ได้, อันดับ Top %) พร้อมปุ่มแชร์ลงแชททีม

### ✅ V3.5 Phase 5 — น้อง SB Buddy (Topbar Drawer ขวา) + AI ช่วยร่างโพสแอดมิน (`079_sb_buddy_ai.sql`)
- **UI น้อง SB Buddy:** ปุ่ม `🐰 SB Buddy` บน **Top Nav Bar** (ไม่เป็นปุ่มลอยเกะกะ) → กดแล้วสไลด์กล่องแชทออกมาจากด้านขวา (`core/buddy.js`)
- **ระบบเก็บข้อมูล & รีเซ็ตทุก 00:00 น.:**
  - ตาราง `sbc.buddy_qa_log(id, emp_id, question, answer, helpful, day_th, created_at)` + `sbc.buddy_kb(id, keywords, question, answer, hits)`
  - ฝั่ง User: `api.buddy_history(p_token)` คืนเฉพาะข้อความที่ `day_th = sbc.today_th()` → **หลัง 00:00 น. (เวลาไทย) แชทฝั่ง User จะโล่งสะอาดอัตโนมัติทุกวัน** แต่ข้อมูล Q&A ใน `sbc.buddy_qa_log` ยังเก็บไว้ครบสำหรับวิเคราะห์และเรียนรู้!
  - Apps Script action `ai_buddy`: อ่านคำถาม + ดึงบริบทจาก `hr_info`, `documents`, และ Q&A ยอดนิยมที่แอดมินอนุมัติใน `buddy_kb` ส่งให้ Gemini ตอบอย่างแม่นยำและเก่งขึ้นเรื่อยๆ
  - ฝั่งแอดมิน: หน้าดูประวัติคำถามยอดนิยม + ปุ่ม **"✨ AI ช่วยร่างโพส/ข่าว"** ใน `admin/content.js`

---

## จุดเซฟล่าสุด (Last Checkpoint)
- **วันที่:** 2026-12-18
- **สถานะ:** **เสร็จครบ 100% ทุกเฟสของ V3.5 แล้ว!** (`076`–`079` · `#0173`–`#0177` · 88 verify checks) — พร้อมกด `PUSH.bat` รอบเดียวจบครับ!
