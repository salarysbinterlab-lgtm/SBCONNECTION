# SB CARE (SB Connect v5.0) — Complete System Knowledge & AI Agent Master Handoff

> **เอกสารความรู้ฉบับสมบูรณ์ตั้งแต่ต้นจนจบโปรแกรม (สำหรับ AI Agent ทุกตัวและทีมพัฒนา)**
> อัปเดตล่าสุด: **2026-12-21** · สถานะล่าสุด: **Migration `001`–`094` (`94` verify checks)** · **Changelog `#0001`–`#0226`**
> **คำสั่งตรวจสอบก่อน PUSH:** `node scripts/check.mjs` · **คำสั่ง Deploy ทั้งระบบ:** `PUSH.bat` (หรือ `PUSH.bat --skip-db --skip-gas` เมื่อแก้เฉพาะ Frontend)

---

## 1. สถาปัตยกรรมทั้งระบบ (End-to-End Architecture)

**SB CARE** เป็นพอร์ทัลพนักงานและแพลตฟอร์ม Employee Engagement + 4D Mini-Games + Personality Analytics ของ **SB Interlab** ออกแบบให้ **เบา เร็ว ฟรี และดูแลง่าย** ด้วยโครงสร้าง Zero-Runtime-Dependency:

| ชั้น (Layer) | เทคโนโลยี | ไฟล์/โฟลเดอร์หลัก | บทบาทหน้าที่ |
|---|---|---|---|
| **1. Frontend (Web & Mobile PWA)** | Vanilla ES Modules + CSS ตัวเดียว (ไม่มี npm runtime deps) บน Cloudflare Workers Static Assets | `frontend/index.html`, `frontend/admin.html`, `frontend/css/app.css`, `frontend/js/core/`, `frontend/js/views/`, `frontend/js/admin/` | หน้าบ้านพนักงาน + หน้าหลังบ้านแอดมิน · Dark/Light theme + Custom Brand Gradient, ไทย/อังกฤษ, Bento Grid, iOS Safari Safe-Area Dock |
| **2. Backend Database & RPC API** | Supabase PostgreSQL (`sbc` private schema + `api` PostgREST RPC schema) | `backend/supabase/migrations/001`–`094`, `backend/supabase/verify/v3_verify.sql` | Auth/Session, แต้ม/รางวัล, Season Pass, ฟีด/ข่าว/ภารกิจ/Co-op, แชท, ปฏิทิน, ฟิสิกส์เกม 4 เกม, SB MBTI 32 ไทป์ & Analytics |
| **3. Sidecar (Files / Mail / Sync)** | Google Apps Script + Google Drive + Google Sheets | `backend/apps_script/*.gs` (`00_Config.gs`, `20_Router.gs`, `30_Drive.gs`, ฯลฯ) | อัปโหลดรูปลง Drive, OG Link Preview Scraper, อีเมล reset, Sync Sheet, Backup |
| **4. Config & DevOps** | Single Source of Truth + Node CLI | `config/ids.json`, `scripts/gen-config.mjs`, `scripts/check.mjs`, `scripts/push.mjs`, `PUSH.bat` | สร้าง Config & CSP อัตโนมัติ, ตรวจ Secret/Syntax/Shadowing/Changelog, Backup & Deploy ครบ 3 ฝั่ง |

---

## 2. แผนที่ฟีเจอร์ทั้งหมดในเวอร์ชันปัจจุบัน (Complete Feature Map — `#0001`–`#0226`)

### 2.1 Auth, Session, Search & Navigation
- **ล็อกอินเสถียร & จำเครื่องถาวร (`064`):** ไม่ล็อก 15 นาที (`auth.max_fail_* = 0`), `session.days = 3650`, First Pass & Temp Password 1 คลิกจากแอดมิน · ไม่มี role `hr` (HR เป็น user ปกติ การจัดการใช้ผ่านสิทธิ์ `admin`/`dev`)
- **Command Palette (`Ctrl+K` / `core/cmdk.js`):** ค้นหาเมนู เพื่อนร่วมงาน และคำสั่งด่วนทั่วแอปจาก Top Bar
- **SB Buddy AI Drawer (`core/buddy.js` · `admin/buddy.js`):** ปุ่มน้องมาสคอตใส่แว่นดำบน Top Bar กดเปิดแชทสไลด์ด้านขวา เก็บสถิติคำถาม-คำตอบให้แอดมินพัฒนาคลังความรู้ ลบประวัติแชทฝั่งผู้ใช้ทุกวันหลัง 00:00 น.
- **Mobile & iOS Safari UX (`#0209`–`#0210`, `#0225`):** ย่อสัดส่วนหลายคอลัมน์บนมือถืออย่างเหมาะสม (คงหน้า Home เดิม) + ยึด `.bottom-nav.nb` ชิดขอบล่างสนิทแบบ Native iOS พร้อม `env(safe-area-inset-bottom)` ใน padding และ `translateZ(0)` กันกระตุก

### 2.2 หน้าแรก Bento Grid V4.0–V4.5 (`views/home.js`)
- **Hero Banner + Office Mood Weather (`082`):** แสดงสภาพอากาศรวมของออฟฟิศจากอารมณ์รายวัน (แอดมินเปิด/ปิดสลับกับธีมเทศกาลได้)
- **Notes สไตล์ IG + YouTube Audio (`068`):** โน้ต 300 ตัว + 10 โทนสี + วางลิงก์ YouTube เล่นเสียงทันทีแบบซ่อน MV เลือกเวลาเริ่มได้ และย่อปรับขนาดอัตโนมัติบนมือถือ
- **Co-op Team Quests (`082`):** ภารกิจรวมพลังทั้งบริษัท ช่วยกันแชร์/คอมเมนต์จริงครบหลอดปลดล็อกโบนัส
- **Kudos Drop 16:30 น. (`082`):** ห่อคำชื่นชมส่งเพื่อน เปิดกล่องพร้อมกัน 16:30 น. ทุกวัน
- **3D SB MBTI Mini Card (`#homeMbti`):** แสดงการ์ดบุคลิกภาพ 3D ย่อของตัวเองบนหน้าแรก (แตะเปิดดูการ์ดเต็ม 5 มิติได้ทันที)
- **โพสเพจแอดมิน (`#adminPost`) · บ็อกข่าว 20 วิ (`#homeNews`) · บ็อกภารกิจ (`#homeMissions`):** แยกเมนูโพสกับข่าวชัดเจน · ข่าวเปิด Pop-up นับถอยหลัง 20 วิรับแต้ม · สลับ Grid/List และพับการ์ดได้
- **3D Glass Visual System (`V4.5`):** ธีม Glassmorphism 3D + โลโก้โซเชียลในเมนูชุมชน + ปรับเฉดสีตามโทนโลโก้ SB Interlab

### 2.3 SB Season Pass (Lv.1–100), Wrapped & QR Event Check-in (`077`–`079`)
- **SB Season Pass (`views/season.js`, `admin/season.js`):** เก็บ XP อัตโนมัติจากกิจกรรมประจำวัน อัปเวล 1–100 ปลดล็อกฉายาใต้ชื่อ (Title), กรอบโปรไฟล์ลิมิเต็ด และสไลด์ **SB Wrapped** สรุปรายเดือน (แอดมินเปิด/ปิดและตั้งค่าแต่ละซีซันได้)
- **QR Event/Training Check-in (`core/idcard.js`, `core/qrscan.js`, `admin/qrevents.js`):** แอดมินสร้าง QR งานบริษัท/อบรม พนักงานเปิดกล้องสแกนจากบัตรพนักงานในโปรไฟล์เพื่อรับแต้มทันที

### 2.4 ระบบเกม 3D / 4D ทั้ง 4 เกม + Shared 4D Sensory Engine (`core/fx4d.js`)
> **ทุกเกมใช้ Shared 4D Sensory Engine (`core/fx4d.js` · `#0224`)** — เสียงสังเคราะห์ Web Audio 17 แบบ + สั่นมือถือ Haptic + จอสั่น + คลื่นกระแทก + ป้าย Callout กลางจอ + พลุ พร้อม **Game Center 3D (`views/games.js`)** และ **Live Rooms Radar** + **Chat Game Picker (`core/gamepick.js`)**

1. **🥕 กระต่ายปาแครอท (`views/carrot.js` · `067`, `#0224`):** 1v1 สด + บอทซ้อมมือ + ลม/ฟิสิกส์ 3 ขนาดสนาม + แชทในเกม + 4D FX (HEADSHOT!!, HIT!, HEAL +25!)
2. **⛳ มินิกอล์ฟ SB (`views/golf.js` · `073`–`075`, `#0224`):** คลัง 35 ด่านสุ่ม 5 หลุมทุกตา + เล่นเดี่ยว/ห้อง 1–4 คน + แชทในเกม + 4D FX (HOLE IN ONE!!, EAGLE!!, BIRDIE!, WATER +1!)
3. **🕵️ Lab Mystery 3.5D (`views/labmystery.js`, `lab_engine.js`, `lab_map.js`, `lab_avatar.js`, `lab_tasks.js`, `lab_voice.js` · `083`–`087`, `#0224`):**
   - Mega Lab 4600×3000 11 ห้อง + ตัวละครมาสคอต 3D แยกเลเยอร์แต่งสี/หมวก/ออร่าได้ (สีไม่ซ้ำกันในห้อง)
   - แชทสดแยกคนเป็น/วิญญาณ + WebRTC P2P Voice ฟรี (`microphone=(self)`) + 1 คน 1 ห้อง + ทดสอบเป็น Impostor กับบอทได้ (สายลับเห็นชื่อกันเป็นสีแดงทั้งในแมพและตอน Meeting) + 4D FX (TASK DONE!, FROZEN!!, VENT, SABOTAGE!, EMERGENCY!) · เล่นสนุก 0 แต้มบริษัท + ทำเนียบสายลับ
4. **🃏 SB UNO 4D (`views/uno.js`, `uno_table.js`, `uno_fx.js` · `088`–`089`, `091`, `#0220`, `#0224`):**
   - ไพ่ 108/112 ใบ Server-Authoritative (Stacking `+2/+4`, กฎ 7-0 สลับ/วนมือ, การ์ดพิเศษ SB Wild, กด SB UNO! & จับผิด +2, ท้าพิสูจน์ Wild +4 Challenge/Decline, บอทอัจฉริยะ, 0 แต้มบริษัท + ทำเนียบแชมป์)
   - **ห้องรอ 3D + รายชื่อเพื่อนออนไลน์ (`online_now`)** พร้อมปุ่ม **"📩 ชวนเข้าโต๊ะ"** (`api.uno_invite_user`)
   - **โต๊ะล้อมวง 4D (เราอยู่ล่างเสมอ)** เห็นหน้าโปรไฟล์จริง+ชื่อ+จำนวนไพ่+พัดไพ่คว่ำ 3D รอบวง + **สุ่ม 4 แมพพื้นหลัง 3D** (`uno-table-3d`, `uno-bg-1..3`) + **แชทสด & ปุ่ม Debuff 4D เสถียร** (`game_chat` `gkind='uno'` แยกเลเยอร์ไม่กระตุก) · รองรับ PC, Tablet, มือถือแนวตั้ง และมือถือแนวนอน

### 2.5 ระบบบุคลิกภาพ SB MBTI 32 ไทป์ (`090`, `092`, `093`, `094` · `#0216`–`#0226`)
- **แบบทดสอบ 33 ข้อ 5 แกน (`core/mbti_data.js`, `views/mbti.js`):** คำนวณครบ **32 ไทป์ย่อย (`16 ไทป์ × -A/-T`)** พร้อมภาพมาสคอต 3D ครบ **16/16 ไทป์** (`frontend/img/mbti/*.jpg`)
- **การ์ดบุคลิกภาพ 3D (`core/mbti_card.js`):** แยกกรอบ 3D อัตโนมัติ **`-A` (กรอบทองอร่าม)** vs **`-T` (กรอบโฮโลแกรมเรนโบว์)** แสดง % ความหายากโลก & บริษัท SB, จุดเด่น 3 ข้อ, มุมควรระวัง 2 ข้อ, แถบ 5 มิติ, คู่หูออฟฟิศ และเพื่อนร่วมไทป์ — แสดงทั้งบน **หน้าแรก (`home.js`)**, **โปรไฟล์ (`profile.js`)**, และ **`#/mbti`**
- **ล็อกทำได้ครั้งเดียว (`092`):** `api.mbti_save` คืน `E_MBTI_LOCKED` หากเคยทำแล้ว ต้องให้แอดมินรีเซ็ตให้เท่านั้น
- **แดชบอร์ด MBTI Interactive ฝั่งหน้าบ้าน (`#/ranking/mbti` · `093`–`094`):** แยก 4 กลุ่มพร้อม % + กริด 16 ไทป์พร้อมภาพมาสคอตและ % + คลิกกรองดูการ์ดเล็กของเพื่อนร่วมกลุ่ม/ร่วมไทป์ได้ทันที
- **ฝั่งแอดมิน (`admin/mbti.js` + `admin/dashboard.js` · `092`, `094`):**
  - เมนู **`🧠 บุคลิกภาพ MBTI`**: ดูพนักงานทุกคน (ทำแล้ว/ยังไม่ทำ/ไทป์ที่ได้), กรองชื่อ/รหัส/แผนก/ไทป์, และปุ่ม **"🔄 รีเซ็ต"** พร้อมหน้าต่างยืนยัน ตกลง/ยกเลิก
  - การ์ด **SB MBTI Insights บน Dashboard**: สรุปทิศทางองค์กรอัตโนมัติ, สัดส่วน 4 กลุ่ม, แนวโน้ม 5 มิติ, ไทป์ทั้งหมด และไทป์เด่นประจำแต่ละแผนก

### 2.6 หน้าหลังบ้านแอดมิน (`frontend/admin.html`, `frontend/js/admin.js`)
- แดชบอร์ด (KPI + กราฟ + อารมณ์ทีม + **SB MBTI Insights**), **Social Engagement & Report (`081`)**, พนักงานและบัญชี, **บุคลิกภาพ MBTI**, กล่องข้อเสนอแนะ, HR, อบรม, จัดหน้าแรก, ธีมเทศกาล, เกม/กอล์ฟบอท/ไฟแชท, โพสหน้าแรก, ข่าวสาร, โพล, เอกสาร, ภารกิจ, **ภารกิจทีม Co-op**, **QR งาน/อบรม**, ตรวจภารกิจ, ของรางวัล, **SB Season Pass**, เหรียญ/คำชม, การแลก, ปฏิทิน, ส่งแจ้งเตือน, **SB Buddy AI Q&A**, ออนไลน์/ปิดปรับปรุง, บันทึกกิจกรรม, สุขภาพระบบ, ตั้งค่าระบบ

---

## 3. กฎเหล็กและกับดักสำคัญสำหรับ AI Agent (Critical Engineering Rules)

1. **Single Source of Truth (`config/ids.json`):** ห้ามใส่ Secret/ID จริงในโค้ด หากแก้ `config/ids.json` หรือ `scripts/gen-config.mjs` ต้องรัน `node scripts/gen-config.mjs` เสมอ (ห้ามแก้ไฟล์ `AUTO-GENERATED` ด้วยมือ)
2. **ชื่อคอลัมน์ใน `sbc.*` ที่ต้องจำให้แม่น (ห้ามเดา!):**
   - `sbc.employees` ใช้ **`position_id`** (ไม่ใช่ `pos_id`), **`dept_id`**, **`avatar_file`** (ใช้ `sbc.file_url(e.avatar_file, 96)`), ชื่อใช้ **`sbc.display_name(e)`**
   - `sbc.news_reads` ใช้คอลัมน์เวลา **`at`** (ไม่ใช่ `read_at`)
   - Frontend `S.me` ใช้รหัสพนักงานเป็น **`S.me.emp_id`** (ไม่ใช่ `S.me.id`)
3. **Security & PostgREST Rules:**
   - ทุกฟังก์ชัน `api.*` ต้องเรียก `sbc.session_emp(p_token)` โดยตรง (ผ่านตรวจ `security_public_api`)
   - หากแก้ไขฟังก์ชันจาก migration ที่เคยรันไปแล้ว **ต้องสร้างไฟล์ migration เลขใหม่** (เช่น `094_...sql`) และปิดท้ายด้วย `notify pgrst, 'reload schema';` เพื่อให้ `PUSH.bat` รันอัปเดตจริงบน Supabase
4. **Strict CSP (`frontend/_headers`):** ห้ามใช้ inline script หรือ `onclick=`/`onerror=` · ทุกข้อความต้องผ่าน `esc()` · Image fallback ให้ผูกด้วย `addEventListener('error', ...)` + เช็ค `img.complete && img.naturalWidth === 0`
5. **Variable Shadowing & Changelog:** `node scripts/check.mjs` ตรวจจับชื่อตัวแปรซ้ำ import และบังคับอัปเดต `_ai/CHANGELOG.txt` ก่อน PUSH ทุกครั้ง
6. **แผนงานที่ Hold ไว้สำหรับอนาคต:**
   - SB Buddy Companion Sync (แต่งห้องกระต่ายคู่หู), โพลทายใจรายวัน / ชวนเพื่อนจัดกิจกรรม (V3.5 2.1/2.3), และเจนภาพ Nano Banana ทดแทน 5 ไทป์ MBTI (`estj`, `istp`, `isfp`, `estp`, `esfp`) + แมพ UNO 3 ภาพเมื่อโควต้ารีเซ็ตหากต้องการสไตล์เพิ่ม
