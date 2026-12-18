# SB CARE v3 — แผนการทำงานแบบแบ่งเฟส (Update Roadmap & Session Checkpoint)

> **กติกาการเซฟความคืบหน้า (Token-Safe Handoff):**
> - อัปเดตสถานะในไฟล์นี้ทันทีทุกครั้งที่จบ 1 เฟส (หรือก่อนจบรอบหากใกล้หมด token)
> - ทุกเฟสจบในตัว: SQL Migration + `v3_verify.sql` + Frontend/GAS + `_ai/CHANGELOG.txt` + `node scripts/check.mjs`
> - อ้างอิงข้อกำหนดต้นทาง: `new version update.txt` (17 ข้อ) + ผลตรวจ SQL เชิงลึก (4 ข้อ)

---

## สถานะรวม (Master Progress)

| เฟส | ชื่อเฟส | ครอบคลุมข้อ | Migration | สถานะ | หมายเหตุ |
|---|---|---|---|---|---|
| **Phase 0** | แก้ 4 จุด SQL Silent Regressions | Audit 1–4 | `063_audit_fixes.sql` | ✅ **เสร็จแล้ว** | `#0154` · รอ PUSH |
| **Phase 1** | Auth, Session, Concurrency, First Pass & Temp PW | ข้อ 1, 4, 10 | `064_auth_session_v2.sql` | ✅ **เสร็จแล้ว** | `#0155` · รอ PUSH |
| **Phase 2** | Profile Cover Crop/Size, Wheel/Quiz History, Kudos 2/day | ข้อ 15, 16, 17 | `065_profile_games_kudos.sql` | ✅ **เสร็จแล้ว** | `#0156` · รอ PUSH |
| **Phase 3** | Game Landscape Chat, Smooth Real-time & Room Stability | ข้อ 2, 3, 12 | `066_game_stability.sql` | ✅ **เสร็จแล้ว** | `#0157` · รอ PUSH |
| **Phase 4** | Carrot Throw Rebalance (Full Map, Wind 15–90%, Items, Head/Body) | ข้อ 5 | `067_carrot_rebalance.sql` | ✅ **เสร็จแล้ว** | `#0158` · รอ PUSH |
| **Phase 5** | Rich Notes (Expand, Two-Tone, YouTube Music) & Chat v3 | ข้อ 6, 14 | `068_notes_chat_v3.sql` | ✅ **เสร็จแล้ว** | `#0159` · รอ PUSH |
| **Phase 6** | Pinned Collage Announcements (1–8 รูป) & News/Mission Link Preview + Read Timer | ข้อ 7, 8, 9, 11 | `069_feed_news_mission_v2.sql` | ✅ **เสร็จแล้ว** | `#0160` · รอ PUSH |
| **Phase 7** | Calendar v2 (สีช่องวัน, โน้ตสี, แท็กคน/ทีม, ปักหมุดขวา) | ข้อ 13 | `070_calendar_v2.sql` | ✅ **เสร็จแล้ว** | `#0161` · รอ PUSH |

---

## รายละเอียดแต่ละเฟส (Technical Blueprint)

### ✅ Phase 0 — แก้ 4 จุด SQL Silent Regressions (`063_audit_fixes.sql`)
- [x] `api.mg_next`: เรียก `sbc.mg_finish_stats(p_game)` แทน loop เดิม (อัปเดต `mg_best` + ลบแชท `gc_clear`)
- [x] `api.mg_quit`: คืน `sbc.mg_turn_next(p_game)` เมื่อคนที่ถึงตากดออก + ลบแชทเมื่อห้องปิด
- [x] `sbc.cg_tick`: ใช้ `sbc.cg_wind_for(g.size)` ตามขนาดสนามจริง
- [x] `api.home_extra`: กรอง `missions_open` ด้วย `m.dept_id` และ `sbc.mission_period_start(m.period)`
- [x] เพิ่มด่านตรวจ `audit_fixes_063` ใน `v3_verify.sql`

---

### ✅ Phase 1 — Auth, Session, Concurrency, First Pass & Temp Password (`064_auth_session_v2.sql`)
- [x] **ข้อ 1:** ตั้ง `auth.max_fail_user = 0`, `auth.max_fail_ip = 0`, ปรับ `api.auth_login` ข้าม rate-limit query & ลด bcrypt ซ้ำ, ปรับ `session.days = 3650` + ยืดอายุ session เดิม + ลด write `session_emp` เหลือ 1 ชม. + แก้ `state.js` & `login.js`
- [x] **ข้อ 4:** เพิ่มปุ่ม "รหัสชั่วคราว" 1 คลิกใน `admin/users.js` (admin/dev ใช้ได้) + เติม role `hr` ใน `admin/userdetail.js` + ปรับข้อความอธิบายคนผูกเมลเปลี่ยนรหัสเองใน `login.js`
- [x] **ข้อ 10:** เตรียม `credentials(must_change=true)` ให้พนักงาน active ที่ยังไม่มี `pw_hash` (ไม่แตะ `admin`/`dev` และคนที่ตั้งรหัสแล้ว) + บังคับใน `auth_login` ห้าม `admin`/`dev` ใช้ first pass + เพิ่ม `api.adm_first_password_stats` แสดงยอดใน `admin/settings.js`
- [x] เพิ่มด่านตรวจ `auth_session_v2_ready` ใน `v3_verify.sql` (`#0155`)

---

### ✅ Phase 2 — Profile Cover, Wheel/Quiz History & Kudos Limit (`065_profile_games_kudos.sql`)
- [x] **ข้อ 15 (Profile Cover):** ขยาย `.prof-cover` เป็น 260px (มือถือ 185px), สัดส่วนครอป 2.5:1 (1600px) ใน `profile.js` + เพิ่มปุ่ม "เปลี่ยนรูปหน้าปก" พร้อม cropper ใน `settings.js`
- [x] **ข้อ 16 (Wheel & Quiz History):** เพิ่ม `api.wheel_history` + `api.quiz_history` + index ใน `065_profile_games_kudos.sql` และแสดง 5 ลำดับล่าสุด + ปุ่ม "ดูทั้งหมด" แบบ pagination ใน `views/games.js` (ชื่อ แผนก รางวัล/ผล)
- [x] **ข้อ 17 (Kudos Limit 2/day):** ปรับ `kudos.daily_limit = 2` ใน `065_profile_games_kudos.sql` + อัปเดตข้อความโควตาใน `core/medal.js`
- [x] เพิ่มด่านตรวจ `phase2_profile_games_kudos` ใน `v3_verify.sql` (`#0156`)

---

### ✅ Phase 3 — Game Landscape Chat, Smooth Real-time & Room Stability (`066_game_stability.sql`)
- [x] **ข้อ 2 (Landscape Chat):** ปรับ `core/gamechat.js` เพิ่มหัวแชท+ปุ่มปิด `✕` และแตะสนามเพื่อพับ + ปรับ `app.css` ย้ายแชทขึ้นมุมขวาบนแบบโปร่งใสกะทัดรัดบนจอแนวนอน
- [x] **ข้อ 3 (Real-time ไม่วาร์ป):** เพิ่มคิว `shots` ใน `sbc.mg_state_json` + ทำคิวเล่นอนิเมชัน `shotQ` ใน `views/golf.js` (แก้บั๊กเดิมที่ `playOthers` ไม่เคยถูกเรียก!) + เร่ง polling เหลือ 750ms ทั้งกอล์ฟและแครอท
- [x] **ข้อ 12 (เสถียรภาพห้อง/จับคู่):** เพิ่ม `sbc.mg_cleanup_stale`, `sbc.mg_leave_others`, `sbc.cg_sweep_emp` และ advisory lock ใน `api.cg_invite`
- [x] เพิ่มด่านตรวจ `phase3_game_stability` ใน `v3_verify.sql` (`#0157`)

---

### ✅ Phase 4 — Carrot Throw Rebalance & Full-Width Map (`067_carrot_rebalance.sql`)
- [x] **Map กว้างเต็มจอ:** ปรับ `.cg-full` และ `canvas` กว้าง 100% เต็มจอทั้ง desktop และมือถือ
- [x] **สมดุลความแรง 15%–90% × แรงลม:** ปรับสูตร `v = (580 + 600*pw)*vk`, `wa = 26/21/17` ตรงกันทั้ง SQL `sbc.cg_sim` และ JS `carrot.js` (บอทใช้ `sim()` เดียวกัน) — ทดสอบเมทริกซ์ครบ 3 ขนาดสนามทุกระดับลม
- [x] **ไอเทม + ดาเมจหัว/ตัว:** แก้บั๊ก `.slice(0,4)` ตัดลูกไฟทิ้ง, โชว์ไอเทมคงเหลือทั้ง 2 ฝั่งใต้หลอด HP, ย้ายปุ่มไอเทมทั้งหมดรวมในแถบหลอดปาแบบกะทัดรัดพร้อมป้ายดาเมจ ตัว/หัว (ปกติ 12/22, โลโก้ 22/35, ขวด 22/34, ลูกไฟ 26/40)
- [x] เพิ่มด่านตรวจ `phase4_carrot_rebalance` ใน `v3_verify.sql` (`#0158`)

---

### ⬜ Phase 5 — Rich Notes (Expand, Two-Tone, YouTube Highlight) & Chat v3 (`068`)
- **ข้อ 6 (Notes v2):**
  - ขยายความยาวโน้ตสูงสุด (เช่น 300–500 ตัวอักษร) + กดที่กล่องโน้ตเปิด Modal อ่านเต็มและกดปิดได้แบบ Facebook
  - เพิ่มสีพื้นหลังโน้ต (สีล้วน + **Two-Tone Gradient** ~8–12 ธีม) เก็บใน `notes.bg`
  - **เพลง Highlight จาก YouTube ฟรี:** เก็บ `notes.music jsonb` (`{yt_id, title, artist, start_sec, dur_sec}`) + ปุ่มเล่น/หยุดในโน้ตผ่าน YouTube Embed (`youtube-nocookie.com/embed/<id>?start=...&autoplay=1`) — อัปเดต CSP `frame-src` ใน `scripts/gen-config.mjs` (ฟรี 100% ไม่ต้องใช้ API Key เสียเงิน)
- **ข้อ 14 (Chat v3):**
  - **พื้นหลังแชทอัปโหลดได้ (Shared per Room):** เพิ่มโฟลเดอร์ `img_chatbg` ใน `config/ids.json` + `30_Drive.gs` (1 ห้อง = 1 ไฟล์ ชื่อไฟล์ตามรหัสห้อง อัปใหม่ย้ายไฟล์เก่าลงถังขยะไม่กินพื้นที่) + ตาราง `sbc.chat_themes.bg_file`
  - **Unsend ข้อความ:** เพิ่ม `deleted_at` ใน `sbc.chat_messages` + `api.chat_unsend(p_token, p_msg_id)` (เฉพาะเจ้าของข้อความ ล้างเนื้อหา/สติกเกอร์ แสดง "ยกเลิกข้อความแล้ว")
  - **แก้ไขข้อความ:** เพิ่ม `edited_at` ใน `sbc.chat_messages` + `api.chat_edit(p_token, p_msg_id, p_body)` (เฉพาะข้อความ text ของตัวเอง + ป้าย "แก้ไขแล้ว")
  - **กดโปรไฟล์ในแชท:** แตะชื่อ/รูปในหัวแชท DM หรือรูปคู่สนทนา → พาไปหน้า `#/people/<emp_id>`

---

### ✅ Phase 6 — Pinned Multi-Photo Announcements & News/Mission Link Preview + Read Timer (`069_feed_news_mission_v2.sql`)
- [x] **ข้อ 11 (ประกาศปักหมุด + Collage 1–8 รูป):** ขยาย `sbc.news` (`images jsonb`, `layout`, `link_url`, `link_preview`, `read_sec`) + `sbc.feed_pinned` แสดงปักหมุดตลอดไม่ถูกซ่อน + `collageHtml` 8 รูปแบบ (รวม `grid44` 4/4 บน-ล่าง) + Lightbox กดขยายดูรูป
- [x] **ข้อ 7 + 8 + 9 (Link Preview + Read Timer + Social Engage):** เพิ่ม Apps Script `link_preview` (OG Scraper) + `api.news_open` / `api.news_read` เช็กเวลาอ่านขั้นต่ำฝั่งเซิร์ฟเวอร์ (default 25 วิ, หยุดเมื่อซ่อนแท็บ) + ข่าวที่มี `link_url` กดลิงก์รับแต้มทันที + ภารกิจแสดง `og-card` และรองรับทั้งโหมดแนบหลักฐานและโหมด Engage รับแต้มทันที + แอดมินอัปโหลด 1–8 รูป & ดึง OG Preview
- [x] เพิ่มด่านตรวจ `phase6_feed_news_mission_v2` ใน `v3_verify.sql` (`#0160`)

---

### ✅ Phase 7 — Calendar v2 (สีช่องวัน, โน้ตสี, แท็กคน/ทีม, ปักหมุดขวา) (`070_calendar_v2.sql`)
- [x] **ข้อ 13 (ปฏิทิน):**
  - ขยาย `sbc.calendar` เพิ่ม `cell_color`, `note_color`, `tagged_emps text[]`, `tagged_depts smallint[]`, `pinned boolean` + `sbc.cal_visible_to` + `api.calendar_pinned`
  - แอดมิน/HR (`admin/calendar.js`) เลือกสีช่องวัน สีโน้ต แท็กแผนก แท็กพนักงานรายคน (+ ส่งแจ้งเตือนอัตโนมัติใน `sbc.notifications`) และปักหมุดด้านขวาได้
  - ฝั่ง User (`views/calendar.js`) แสดงสีช่องวัน สีโน้ต ป้ายแท็ก และแผง **"📌 วันสำคัญที่ปักหมุด" ด้านขวา** ค้างไว้จนกว่า HR/แอดมินจะแก้หรือเลยวันนั้นไปแล้ว (ลบเองไม่ได้)
  - เพิ่มด่านตรวจ `phase7_calendar_v2` ใน `v3_verify.sql` (`#0161`)

---

## จุดเซฟล่าสุด (Last Checkpoint)
- **วันที่:** 2026-12-18
- **ทำเสร็จล่าสุด:** Phase 7 — **ครบทุกเฟสแล้ว (Phase 0–7 · `063`–`070` · `#0154`–`#0161`)**
- **ขั้นตอนถัดไป:** พร้อมรัน `PUSH.bat` เพื่ออัปขึ้น Supabase + Apps Script + Cloudflare preview และทดสอบจริงครับ
