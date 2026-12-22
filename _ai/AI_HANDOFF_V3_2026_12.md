# SB CARE (SB Connect v5.1) — Complete System Knowledge & AI Agent Master Handoff

> **เอกสารความรู้ฉบับสมบูรณ์ตั้งแต่ต้นจนจบโปรแกรม (สำหรับ AI Agent ทุกตัวและทีมพัฒนา)**
> อัปเดตล่าสุด: **2026-12-22 15:56** · สถานะล่าสุด: **Migration `001`–`108` (`104` verify checks)** · **Changelog `#0001`–`#0250`**
> **คำสั่งตรวจสอบก่อน PUSH:** `node scripts/check.mjs` · **คำสั่ง Deploy ทั้งระบบ:** `PUSH.bat`

---

## 1. สถาปัตยกรรมทั้งระบบ (End-to-End Architecture)

**SB CARE** เป็นพอร์ทัลพนักงานและแพลตฟอร์ม Employee Engagement + 4D Mini-Games + Personality Analytics ของ **SB Interlab** ออกแบบให้ **เบา เร็ว ฟรี และดูแลง่าย** ด้วยโครงสร้าง Zero-Runtime-Dependency:

| ชั้น (Layer) | เทคโนโลยี | ไฟล์/โฟลเดอร์หลัก | บทบาทหน้าที่ |
|---|---|---|---|
| **1. Frontend (Web & Mobile PWA)** | Vanilla ES Modules + CSS ตัวเดียว (ไม่มี npm runtime deps) บน Cloudflare Workers Static Assets | `frontend/index.html`, `frontend/admin.html`, `frontend/css/app.css`, `frontend/js/core/`, `frontend/js/views/`, `frontend/js/admin/` | หน้าบ้านพนักงาน + หน้าหลังบ้านแอดมิน · Dark/Light theme + Custom Brand Gradient, ไทย/อังกฤษ, Bento Grid, iOS Safari Safe-Area Dock |
| **2. Backend Database & RPC API** | Supabase PostgreSQL (`sbc` private schema + `api` PostgREST RPC schema) | `backend/supabase/migrations/001`–`108`, `backend/supabase/verify/v3_verify.sql` | Auth/Session, แต้ม/รางวัล, Season Pass, ฟีด/ข่าว/โพสโหวต/ภารกิจ/Co-op, แชท, ปฏิทิน, เกม 4D + Game Hub (Room Browser + Host Config + Unified 3-Channel Invites) + ควิซ V2, SB MBTI 32 ไทป์, SB Buddy Q&A Clear, Complete 100% Notifications & Admin Badges |
| **3. Sidecar (Files / Mail / Sync)** | Google Apps Script + Google Drive + Google Sheets | `backend/apps_script/*.gs` (`00_Config.gs`, `20_Router.gs`, `30_Drive.gs`, ฯลฯ) | อัปโหลดรูปลง Drive, OG Link Preview Scraper, AI Buddy/Draft (Gemini Key เก็บใน Script Properties เท่านั้น), อีเมล reset, Sync Sheet, Backup |
| **4. Config & DevOps** | Single Source of Truth + Node CLI | `config/ids.json`, `scripts/gen-config.mjs`, `scripts/check.mjs`, `scripts/push.mjs`, `PUSH.bat` | สร้าง Config & CSP อัตโนมัติ, ตรวจ Secret/Syntax/Shadowing/Changelog, Backup & Deploy ครบ 3 ฝั่ง |

---

## 2. แผนที่ฟีเจอร์ทั้งโปรแกรม (Complete Feature Map — `#0001`–`#0250`)

### 2.1 Auth, Session, Search, Navigation & Deep-Link Notifications
- **ล็อกอินเสถียร & จำเครื่องถาวร (`064`, `105` · `#0247`):** ไม่ล็อก 15 นาที (`auth.max_fail_* = 0`), `session.days = 3650`, limited session 24 ชม., `memToken` ใน `api.js` กัน token หายใน LINE/FB WebView, กฎรหัสผ่านบังคับอังกฤษ+ตัวเลข 6–32 ตัว (ส่วนพิมพ์ใหญ่/เล็ก/≥8 ตัวเป็นคำแนะนำไม่บังคับ), ปุ่ม 👁️ hide/unhide ใช้ได้ทุกหน้า (แก้ listener ซ้ำด้วย AbortController) · ไม่มี role `hr`
- **Command Palette (`Ctrl+K` / `core/cmdk.js`):** ค้นหาเมนู เพื่อนร่วมงาน และคำสั่งด่วนทั่วแอปจาก Top Bar
- **SB Buddy AI Drawer (`core/buddy.js` · `admin/buddy.js` · `079`, `099`, `101` · `#0238`, `#0243`):** ปุ่มน้องมาสคอตใส่แว่นดำบน Top Bar กดเปิดแชทสไลด์ด้านขวา · พนักงานกด **🗑️ ลบ Q&A ทีละคู่** หรือ **🗑️ ล้างแชททั้งหมด** (ลบทั้ง Q และ A พร้อมกัน) · แอดมินมีปุ่มลบรายแถว / ลบเก่ากว่า 30 วัน / ล้างประวัติ Q&A ทั้งหมดถาวร (ลงทะเบียน `BUDDY_LOG_DELETE` ใน `sbc.event_types` เรียบร้อย ไม่กระทบ KB ที่สอนไว้)
- **ศูนย์แจ้งเตือนครบ 100% ทุกการเคลื่อนไหว & Admin Menu Badges (`views/inbox.js`, `admin.js` · `097`, `100`, `103`, `104` · `#0232`–`#0246`):** ประกาศอัปเดตและโพสโหวตเก็บเป็น Global (`emp_id IS NULL`) + `sbc.badges` ไม่ตัด 30 วัน · รูทีน 00:00 น. (ชื่นชม 2 ครั้ง / วงล้อ-ควิซ / เติมไฟแชท / เช็กอิน / วันเกิดเพื่อนวันนี้) · Kudos Drop 16:30 น. · สต็อกของรางวัล (ใกล้หมด/หมดสต็อก/เติมสต็อกใหม่) · Co-op เปิดใหม่ & ครบเป้า · แจ้งเตือนแอดมินเรียลไทม์ (ภารกิจ/แลกรางวัล/ใบเซอร์/Co-op) + **ตัวเลขแดง/ส้มบนทุกไอคอนเมนู Admin Sidebar (`api.adm_badges`)** อัปเดตสดทุก 30 วิ
- **Mobile & iOS Safari UX (`#0209`–`#0210`, `#0225`):** ย่อสัดส่วนหลายคอลัมน์บนมือถืออย่างเหมาะสม (คงหน้า Home เดิม) + ยึด `.bottom-nav.nb` ชิดขอบล่างสนิทแบบ Native iOS พร้อม `env(safe-area-inset-bottom)` ใน padding และ `translateZ(0)` กันกระตุก

### 2.2 หน้าแรก Bento Grid, โพสโหวตสไตล์ Google Form, ข่าว 20 วิ & ภารกิจ (`views/home.js`, `views/news.js`)
- **Hero Banner + Office Mood Weather (`082`):** แสดงสภาพอากาศรวมของออฟฟิศจากอารมณ์รายวัน (แอดมินเปิด/ปิดสลับกับธีมเทศกาลได้)
- **Notes สไตล์ IG + YouTube Audio (`068`):** โน้ต 300 ตัว + 10 โทนสี + วางลิงก์ YouTube เล่นเสียงทันทีแบบซ่อน MV เลือกเวลาเริ่มได้
- **Co-op Team Quests & Kudos Drop 16:30 น. (`082`):** ภารกิจรวมพลังช่วยกันแชร์/คอมเมนต์จริง + ห่อคำชื่นชมเปิดพร้อมกัน 16:30 น.
- **3D SB MBTI Mini Card (`#homeMbti`):** แสดงการ์ดบุคลิกภาพ 3D ย่อของตัวเองบนหน้าแรก (แตะเปิดดูการ์ดเต็ม 5 มิติได้ทันที)
- **โพสเพจแอดมิน (`#adminPost` & `#/news/<id>` · `071`, `096`, `097` · `#0230`, `#0232`):**
  - แสดง 1 โพสล่าสุดบนสุด (รูปสูงสุด 12 รูป) **แสดงรูปเต็มใบไม่ตัดหัว-ตัดท้าย (`object-fit: contain`)** ย่อความสูงเท่ากันทุกใบและจัดคอลัมน์อัจฉริยะ
  - **โหมดโหวต / ดาว Rating / Google Form ใต้โพส (`core/postform.js` · `096`):** รองรับ 3 โหมด (**🗳️ แข่งโหวตเลือก 1..10 ข้อ**, **⭐ ให้คะแนนดาว 1–5**, **📝 แบบฟอร์มผสมปุ่ม+ดาว+ข้อความ**), 1 คน = 1 สิทธิ์กันโหวตซ้ำ, แสดงผลอันดับสดหรือซ่อนไว้ลุ้นได้, แสดงครบทั้งบนหน้า Home และตอนกดจากแจ้งเตือน (`#/news/<id>`), แอดมินมีปุ่มวางรายชื่อหลายบรรทัด + ติ๊กแจ้งเตือนทุกคน + ปุ่ม 📊 ดูอันดับและคัดลอกลง Excel
- **บ็อกข่าว 20 วิ (`#homeNews`) & บ็อกภารกิจ (`#homeMissions` · `102` · `#0244`):** แยกเมนูชัดเจนจากโพส · ข่าวเปิด Pop-up นับถอยหลัง 20 วิรับแต้ม (ล็อกฝั่ง SQL + กันข่าวหมดอายุ) · ภารกิจรองรับแนบรูป + ช่อง **`🔗 ลิงก์โพสที่แชร์ *`** (`proof_url`) พร้อมคู่มือคัดลอกลิงก์โพสแชร์ของตัวเอง และแอดมินกดเปิดตรวจลิงก์ได้ 1 คลิก (`admin/review.js`) · สลับ Grid/List และพับการ์ดได้

### 2.3 อันดับ, ดาวเด่น, SB Season Pass & QR Check-in
- **หน้าอันดับ (`views/ranking.js` · `093`, `094`, `#0223`, `#0231`):**
  - แยกแท็บชัดเจน: `รายคน` · **`⭐ ดาวเด่น` (`#/ranking/stars` แยกเป็นโหมดตัวเองไม่แทรกโหมดอื่น)** · **`🧠 แดชบอร์ด MBTI` (`#/ranking/mbti` Interactive 4 กลุ่ม 16 ไทป์ พร้อมภาพมาสคอต % และการ์ดเพื่อนร่วมไทป์)** · `รายแผนก` · `แผนกปะทะ` · `Streak` · `คู่ไฟ` · `ภารกิจ` · `อ่านข่าว`
- **SB Season Pass (Lv.1–100) & Wrapped (`077`–`079`):** เก็บ XP อัตโนมัติปลดล็อกฉายาใต้ชื่อ, ชื่อสี, กรอบโปรไฟล์ลิมิเต็ด และสรุปรายเดือน
- **QR Event/Training Check-in (`core/idcard.js`, `core/qrscan.js`, `admin/qrevents.js`):** สแกน QR งานอบรม/กิจกรรมจากบัตรพนักงานในโปรไฟล์เพื่อรับแต้มทันที

### 2.4 ระบบเกม 3D / 4D ทั้ง 4 เกม + ควิซรายวัน V2 3D + Shared 4D Engine (`core/fx4d.js`)
> **ทุกเกมใช้ Shared 4D Sensory Engine (`core/fx4d.js` · `#0224`)** — เสียงสังเคราะห์ Web Audio 17 แบบ + สั่นมือถือ Haptic + จอสั่น + คลื่นกระแทก + ป้าย Callout กลางจอ + พลุ พร้อม **SB Game Center Room Browser (`views/games.js`, `core/roomcfg.js` · `106`–`107` · `#0248`–`#0249`)** ตารางห้องรวมทั้ง 4 เกมใน 1 RPC + **Host ปรับกติกา/จำนวนคน/บอท/รหัสผ่าน PIN สดในห้องรอครบทั้ง 4 เกม** + **Chat Game Picker (`core/gamepick.js`)**

1. **🧠 ควิซรายวัน V2 3D (`views/games.js`, `admin/games.js` · `098` · `#0233`):**
   - **ตอบได้ครั้งเดียวต่อข้อ 100%** (PK `emp_id, question_id`) ตอบครบแล้วล็อกขึ้น **"✅ ทำควิซสำเร็จแล้ว!"**
   - **ตั้งแต้มรายข้อ (0–1000)** + **ตั้ง ว/ด/ป + เวลาเปิด-ปิดล่วงหน้า (`starts_at`/`ends_at`)** ได้หลายข้อพร้อมกัน (เช่น ชุดวันจันทร์ 09:00–18:00) + สวิตช์เปิด/ปิดรายข้อ 1 คลิก
   - ซ่อนเฉลยฝั่งเซิร์ฟเวอร์จนกว่าจะตอบครบทุกข้อ → เฉลยตอนท้ายครบทุกข้อ (**🟢 สีเขียว = ถูก · 🔴 สีแดง = ที่ตอบผิด**) + ภาพมาสคอต 3D จาก **Nano Banana** (`quiz-3d-hero.jpg`, `quiz-mascot-win.jpg`) + เอฟเฟกต์ 4D
2. **🃏 SB UNO 4D (`views/uno.js`, `uno_table.js`, `uno_fx.js` · `088`, `089`, `091`, `095` · `#0211`–`#0229`):**
   - **โหมดปกติ 2–5 คน (4 สี · 108/112 ใบ)** และ **โหมดพิเศษ 6 คน (🌈 6 สี: เพิ่มม่วง Amethyst + ส้ม Sunset · สำรับสมดุล 162/168 ใบ!)**
   - กติกา Server-Authoritative ครบ: Stacking `+2/+4`, กฎ 7-0, การ์ดพิเศษ SB Wild, SB UNO! & Catch `+2`, Wild `+4` Challenge/Decline, บอทอัจฉริยะ, เล่นสนุก 0 แต้มบริษัท + ทำเนียบแชมป์
   - **ห้องรอ 3D + รายชื่อเพื่อนออนไลน์ (`online_now`)** พร้อมปุ่ม `📩 ชวนเข้าโต๊ะ` (`api.uno_invite_user`)
   - **โต๊ะล้อมวง 4D (เราอยู่ล่างเสมอ)** เห็นหน้าโปรไฟล์จริง+ชื่อ+พัดไพ่คว่ำ 3D รอบวง · **ไพ่ในมือเรียง 10 ใบ × สูงสุด 3 แถว (30+ ใบไม่ตกขอบ)** · **แมพสนาม 3D Nano Banana เปลี่ยนสีตามไพ่สด (`uno-bg-color-4d.jpg`)** + สลับได้ 4 แมพ · **หัวน้อง SB 3D พูดเยาะเย้ยอัตโนมัติ (`sb-taunt-head.png`)** · **แชทสด & ปุ่ม Debuff 4D เสถียร (`gkind='uno'`)** · รองรับ PC, Tablet, มือถือแนวตั้ง & แนวนอน
3. **🕵️ Lab Mystery 3.5D (`views/labmystery.js`, `lab_engine.js`, `lab_map.js`, `lab_avatar.js`, `lab_tasks.js`, `lab_voice.js` · `083`–`087`, `#0224`):**
   - Mega Lab 4600×3000 11 ห้อง · ตัวละครมาสคอต 3D แยกเลเยอร์แต่งสี/หมวก/ออร่า (สีไม่ซ้ำกัน) · แชทสดแยกคนเป็น/วิญญาณ · WebRTC P2P Voice ฟรี (`microphone=(self)`) · 1 คน 1 ห้อง · โหมดทดสอบ Impostor กับบอท (ชื่อแดงทั้งในแมพและ Meeting) · 4D FX ครบ · 0 แต้มบริษัท
4. **🥕 กระต่ายปาแครอท (`views/carrot.js` · `067`, `#0224`) & ⛳ มินิกอล์ฟ SB (`views/golf.js` · `073`–`075`, `#0224`):**
   - แครอท 1v1 สด + บอทซ้อมมือ + 3 ขนาดสนาม + 4D FX (HEADSHOT!!, HIT!, HEAL)
   - มินิกอล์ฟคลัง 35 ด่านสุ่ม 5 หลุมทุกตา + 1–4 คน + 4D FX (HOLE IN ONE!!, EAGLE!!, BIRDIE!, WATER)

### 2.5 ระบบบุคลิกภาพ SB MBTI 32 ไทป์ (`090`, `092`, `093`, `094` · `#0216`–`#0227`)
- แบบทดสอบ 33 ข้อ 5 แกน (`E/I`, `S/N`, `T/F`, `J/P`, `-A/-T`) → **32 ไทป์ย่อย** พร้อมภาพมาสคอต 3D ครบ **16/16 ไทป์** (`frontend/img/mbti/*.jpg`)
- การ์ดบุคลิกภาพ 3D (`core/mbti_card.js`): แยกกรอบ **`-A` ทองอร่าม** vs **`-T` โฮโลแกรมเรนโบว์** แสดงบน **หน้าแรก (`home.js`)**, **โปรไฟล์ (`profile.js`)**, และ **`#/mbti`**
- **ล็อกทำได้ 1 ครั้ง (`E_MBTI_LOCKED`)** · ฝั่งแอดมินมีเมนู **`🧠 บุคลิกภาพ MBTI`** (`admin/mbti.js`) กรองชื่อ/สถานะ/ไทป์และกด **รีเซ็ต** รายคนได้
- **แดชบอร์ด MBTI แบบ Interactive ทั้ง 2 ฝั่ง (แยกตาม 4 กลุ่ม & 16 ไทป์ ไม่แบ่งตามแผนก):** หน้าอันดับพนักงาน (`#/ranking/mbti`) และหน้าแดชบอร์ดแอดมิน (`admin/dashboard.js` + แนวโน้ม 5 มิติองค์กร)

---

## 3. กฎเหล็กและกับดักสำคัญสำหรับ AI Agent (Critical Engineering Rules)

1. **Single Source of Truth (`config/ids.json`):** ห้ามใส่ Secret/ID จริงในโค้ด หากแก้ `config/ids.json` หรือ `scripts/gen-config.mjs` ต้องรัน `node scripts/gen-config.mjs` เสมอ
2. **ชื่อคอลัมน์ใน `sbc.*` และ State ที่ห้ามเผลอผิด:**
   - `sbc.employees` ใช้ **`position_id`** (ไม่ใช่ `pos_id`), **`dept_id`**, **`avatar_file`** (ใช้ `sbc.file_url(e.avatar_file, 96)`), ชื่อใช้ **`sbc.display_name(e)`**
   - `sbc.news` ใช้ **`title`** (ไม่ใช่ `title_th`), `sbc.news_reads` ใช้เวลา **`at`** (ไม่ใช่ `read_at`)
   - Frontend `S.me` ใช้รหัสพนักงานเป็น **`S.me.emp_id`** (ไม่ใช่ `S.me.id`)
3. **Security, PostgREST & `v3_verify.sql` Rules:**
   - ทุกฟังก์ชัน `api.*` ต้องเรียก `sbc.session_emp(p_token)` หรือ `sbc.admin_emp(p_token, ...)` โดยตรง (ผ่านตรวจ `security_public_api`)
   - `v3_verify.sql` ตรวจ `to_regprocedure('api.quiz_answer(text,integer)')` — ห้ามลบ signature 2-arg นี้ (ใช้ `api.quiz_submit(text, bigint, int)` สำหรับหลายข้อแทน)
   - หากแก้ไขฟังก์ชันจาก migration ที่เคยรันไปแล้ว **ต้องสร้างไฟล์ migration เลขใหม่** (ถัดไปคือ `109_...sql`) และปิดท้ายด้วย `notify pgrst, 'reload schema';`
   - **กฎ `sbc.log_event`:** ทุกครั้งที่เรียก `sbc.log_event(..., 'EVENT_CODE', ...)` **ต้องเพิ่ม `'EVENT_CODE'` ใน `sbc.event_types` ก่อนเสมอ** ไม่งั้นจะติด Foreign Key Violation (HTTP 409) และ ROLLBACK ทันที!
4. **Strict CSP (`frontend/_headers`):** ห้ามใช้ inline script หรือ `onclick=`/`onerror=` · ทุกข้อความต้องผ่าน `esc()` · Image fallback ให้ผูกผ่าน `addEventListener('error', ...)` + เช็ค `img.complete && img.naturalWidth === 0`
5. **Variable Shadowing & Changelog:** `node scripts/check.mjs` ตรวจจับชื่อตัวแปรซ้ำ import และบังคับอัปเดต `_ai/CHANGELOG.txt` ก่อน PUSH ทุกครั้ง

---

## 4. รายการแผนงานที่ Hold ไว้สำหรับอนาคต (Next Backlog)
1. **🏡 SB My Room (SB House 4D) & Bunny Bucks Economy (`_ai/MY_ROOM_BLUEPRINT.md` · Progress Log: `_ai/logHouse.md`)** — แผนฉบับเต็ม 8 Phases (Migration `109`–`112`) พร้อมเริ่มทำทีละ Phase: ห้อง Stardew Valley 2.5D/4D ตกแต่งย้าย/หมุนได้, ตู้เสื้อผ้าแต่งตัว 8 ส่วน + สูง/เตี้ย, Real-time 15 คน/ห้อง + เสียงเคาะประตู "ก๊อกๆ!" + สติ๊กเกอร์กระต่าย + ไมค์สด + จอยเกมในบ้าน (`game_return.js`), สกุลเงินธนบัตรกระต่าย 💵 แยกจากแต้มบริษัท + Admin ปรับเรททุกเกม + ร้านค้า SB House Shop
2. **🐰 SB Buddy Companion Sync** — แต่งห้องน้องกระต่ายคู่หูตาม Streak เช็กอิน
3. **🎯 Social Games Backlog (V3.5 2.1 / 2.3)** — โพลทายใจรายวัน & ชวนเพื่อนจัดกิจกรรม
4. **🎨 Nano Banana Art Polish (Optional)** — เจนภาพเพิ่มทดแทน 5 ไทป์ MBTI (`estj`, `istp`, `isfp`, `estp`, `esfp`) หากต้องการท่าทางเฉพาะเพิ่ม
