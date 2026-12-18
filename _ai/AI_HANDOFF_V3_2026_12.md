# SB CARE (SB Connect v3) — AI Agent Handoff & Post-PUSH Testing Guide

> **เอกสารนี้สำหรับ AI Agent ทุกตัว (Claude, Gemini, Codex, Cursor, Antigravity) และทีมพัฒนา**
> อัปเดตล่าสุด: **2026-12-18** · ครอบคลุมการปรับปรุงรอบใหญ่ **Phase 0 – Phase 7** (`063`–`070`, `#0154`–`#0161`) จาก `new version update.txt` (17 ข้อ) + ผล Audit SQL เชิงลึก (4 ข้อ)

---

## 1. ภาพรวมสถาปัตยกรรมระบบ (System Architecture)

**SB CARE** เป็น Employee Engagement & HR/Community Portal ของ SB Interlab ทำงานแบบ **Zero-Dependency Static Frontend + Supabase RPC + Google Apps Script Sidecar**

| ชั้น (Layer) | เทคโนโลยี | ตำแหน่งไฟล์หลัก | หน้าที่ |
|---|---|---|---|
| **Frontend** | Vanilla ES Modules (Zero npm deps), Cloudflare Workers Static Assets | `frontend/js/`, `frontend/css/app.css`, `frontend/index.html`, `frontend/admin.html` | แอปพนักงาน + หน้าแอดมิน + PWA |
| **Backend DB & API** | Supabase PostgreSQL (`sbc` private schema + `api` PostgREST RPC schema) | `backend/supabase/migrations/001`–`070`, `backend/supabase/verify/v3_verify.sql` | Logic ธุรกิจทั้งหมด, Auth/Session, เกมฟิสิกส์ (Carrot/Golf), ฟีด, แชท, ปฏิทิน |
| **Sidecar / Files** | Google Apps Script + Google Drive + Google Sheets | `backend/apps_script/*.gs` | อัปโหลดรูปลง Drive, OG Link Preview Scraper, อีเมล reset, Sync Sheet, Backup |
| **Config & Deploy** | Single Source of Truth + Node Scripts | `config/ids.json`, `scripts/gen-config.mjs`, `scripts/check.mjs`, `PUSH.bat` | สร้างไฟล์ config อัตโนมัติ, ตรวจโค้ดก่อน push, deploy ครบ 3 ฝั่ง |

---

## 2. กฎเหล็กที่ AI Agent ต้องรู้ก่อนแก้โค้ด (Critical Rules & Traps)

1. **ห้ามใส่ Secret หรือ ID จริงกระจายในโค้ด:**
   - เก็บไว้ที่ `config/ids.json` เท่านั้น แล้วรัน `node scripts/gen-config.mjs` เพื่อสร้าง `frontend/js/core/config.js`, `frontend/_headers`, `backend/apps_script/00_Config.gs` (ห้ามแก้ไฟล์ที่ขึ้นต้นว่า `AUTO-GENERATED` ด้วยมือ)
2. **PostgREST Function Overload Trap (สำคัญมากใน SQL):**
   - ถ้าเปลี่ยนจำนวนหรือชนิด parameter ของฟังก์ชันใน `api.*` ต้อง `DROP FUNCTION IF EXISTS api.xxx(...old_args...);` ก่อน `CREATE OR REPLACE` เสมอ ไม่งั้น PostgREST จะสับสน overload และเรียกผิดตัว
   - ท้ายทุกไฟล์ migration ต้องใส่:
     ```sql
     insert into sbc.migrations(name) values ('07X_name') on conflict do nothing;
     notify pgrst, 'reload schema';
     ```
3. **ห้ามตั้งชื่อตัวแปร Local ซ้ำกับฟังก์ชันที่ Import (Shadowing):**
   - `node scripts/check.mjs` จะตรวจจับและปฏิเสธทันทีถ้าประกาศ `const/let/var` ชื่อซ้ำกับฟังก์ชันที่ import มา เช่น `go`, `rpc`, `report`, `toast`, `modal`, `avatar`, `icon`, `esc`
4. **Strict CSP (Content-Security-Policy):**
   - ห้ามใช้ inline script หรือ `onclick="..."` / `onerror="..."` ใน HTML string
   - ข้อความจากผู้ใช้ทุกตัวต้องผ่าน `esc()` ก่อนใส่ `innerHTML`
   - `frame-src` อนุญาต `https://www.youtube-nocookie.com https://www.youtube.com` สำหรับ Note Music
5. **In-Memory Cache ใน `frontend/js/core/api.js`:**
   - การเรียก RPC ใด ๆ ที่ไม่ได้อยู่ใน `READ`, `QUIET`, หรือ `NOCLEAR` จะล้างแคชทั้งแอปและเพิ่ม `GEN` ทันที
   - หากเพิ่ม RPC อ่านข้อมูลหรือ polling ใหม่ ให้เพิ่มเข้า `READ` / `QUIET` / `NOCLEAR` ให้เหมาะสม
6. **ต้องผ่าน `node scripts/check.mjs` และอัปเดต `_ai/CHANGELOG.txt` ทุกครั้ง:**
   - ทุกครั้งที่แก้โค้ด ต้องเพิ่มรายการใน `_ai/CHANGELOG.txt` (ต่อท้ายเลข `#0161`) และรัน `node scripts/check.mjs` จนขึ้น `All checks passed.`

---

## 3. สรุปงานที่ทำเสร็จแล้วทั้งหมด (Phase 0 – Phase 7)

### Phase 0 — แก้ 4 จุด SQL Silent Regressions (`063_audit_fixes.sql` · `#0154`)
- `api.mg_next`: เรียก `sbc.mg_finish_stats(p_game)` เพื่ออัปเดตสถิติ `mg_best` และล้างแชทเกม `gc_clear`
- `api.mg_quit`: คืนการเรียก `sbc.mg_turn_next(p_game)` เมื่อคนถึงตากดออก + ล้างแชทเมื่อห้องปิด
- `sbc.cg_tick`: ใช้ `sbc.cg_wind_for(g.size)` ให้ตรงขนาดสนามจริง
- `api.home_extra`: กรอง `missions_open` ด้วย `dept_id` และ `sbc.mission_period_start(m.period)`
- แก้บั๊ก `scripts/check.mjs` บรรทัดตัด prefix ของ `git status --porcelain`

### Phase 1 — Auth, Session, Concurrency, First Pass & Temp PW (`064_auth_session_v2.sql` · `#0155` · ข้อ 1, 4, 10)
- **ยกเลิกล็อก 15 นาที & รองรับล็อกอินพร้อมกันจำนวนมาก:** ตั้ง `auth.max_fail_user = 0`, `auth.max_fail_ip = 0`, ปรับ `api.auth_login` ข้าม rate-limit query และลด bcrypt ซ้ำ
- **จำการล็อกอินถาวร:** ตั้ง `session.days = 3650`, ยืดอายุ session ปัจจุบัน, ลดความถี่ write `last_seen_at` ใน `sbc.session_emp` เหลือชั่วโมงละครั้ง, คง token ไว้เมื่อเน็ตหลุด (`E_NETWORK`/`E_SERVER`) ใน `core/state.js`
- **Temp Password 1 คลิก:** เพิ่มปุ่มออกรหัสชั่วคราวใน `admin/users.js` (สิทธิ์ `admin`/`dev`), เพิ่ม role `hr` ใน `admin/userdetail.js`
- **First Pass ปลอดภัย:** เตรียม `credentials(must_change=true)` ให้พนักงาน active ที่ยังไม่มี `pw_hash` (ไม่แตะ `admin`/`dev` และคนที่มีรหัสแล้ว) + เพิ่ม `api.adm_first_password_stats` แสดงใน `admin/settings.js`

### Phase 2 — Profile Cover, Wheel/Quiz History & Kudos 2/day (`065_profile_games_kudos.sql` · `#0156` · ข้อ 15, 16, 17)
- **Profile Cover:** ขยาย `.prof-cover` เป็น 260px (มือถือ 185px), สัดส่วนครอป 2.5:1 ใน `views/profile.js` + เพิ่มปุ่มเปลี่ยนรูปหน้าปกพร้อม cropper ใน `views/settings.js`
- **ประวัติวงล้อ & ควิซทั้งบริษัท:** เพิ่ม `api.wheel_history`, `api.quiz_history` (ไม่รั่วเฉลยควิซ) แสดง 5 รายการล่าสุด + ปุ่มดูทั้งหมดแบบแบ่งหน้าใน `views/games.js`
- **ชื่นชม (Kudos):** ตั้ง `kudos.daily_limit = 2`

### Phase 3 — Game Landscape Chat, Smooth Real-time & Room Stability (`066_game_stability.sql` · `#0157` · ข้อ 2, 3, 12)
- **แชทในเกมแนวนอนไม่บังสนาม:** ปรับ `core/gamechat.js` + `app.css` เป็น Drawer โปร่งแสงมุมขวาบน มีปุ่มปิด `✕` และแตะสนามเพื่อปิด
- **มินิกอล์ฟ/ปาแครอทลื่นไม่วาร์ป:** เพิ่ม array `shots` (10 ช็อตล่าสุด) ใน `sbc.mg_state_json`, เพิ่มคิวเล่นช็อต `shotQ` + `seenShotId` ใน `views/golf.js`, ปรับ poll เป็น 750ms ทั้งกอล์ฟและแครอท
- **เสถียรภาพห้อง/จับคู่:** เพิ่ม `sbc.mg_cleanup_stale`, `sbc.mg_leave_others`, `sbc.cg_sweep_emp`, และ `pg_advisory_xact_lock` ใน `api.cg_invite`

### Phase 4 — Carrot Throw Rebalance (`067_carrot_rebalance.sql` · `#0158` · ข้อ 5)
- **แผนที่เต็มจอ & ปุ่มไอเทมครบ:** ขยาย `.cg-full` เต็มจอ, แก้บั๊ก `keys.slice(0,4)` ที่ทำให้ไอเทม `fire` หาย, ย้ายปุ่มไอเทมทั้งหมดมาแถบล่างข้างปุ่มปาพร้อมป้ายดาเมจ และแสดงไอเทมคงเหลือของทั้ง 2 ฝั่งใต้หลอดเลือด (`views/carrot.js`)
- **ฟิสิกส์แรง 15–90% × ลม:** ปรับ `sbc.cg_sim` และ `pracEngine` ให้ตรงกัน (`v = (580 + 600*pw)*f_vk`, `wa = 26/21/17`)
- **ดาเมจหัว/ตัวครบทุกไอเทม:** ปกติ/ฮีล/ปา2ที `12/22`, โลโก้ `22/35`, ขวดแล็บ `22/34`, ลูกไฟ `26/40`

### Phase 5 — Rich Notes & Chat v3 (`068_notes_chat_v3.sql` · `#0159` · ข้อ 6, 14)
- **Note v2:** ขยาย `sbc.notes.body` เป็น 300 ตัวอักษร, เพิ่ม `bg` (10 โทนสี Two-Tone), เพิ่ม `music` (`yt_id`, `title`, `start`, `dur`), ปรับ `api.note_set` (6 args), เพิ่ม Note Viewer Modal สไตล์ Facebook พร้อมเล่น YouTube Highlight ใน `views/home.js`
- **Chat v3:** เพิ่ม `chat_themes.bg_file` (อัปโหลดภาพพื้นหลังทับได้ 1 ไฟล์ต่อห้องผ่าน `chatbg` ใน `30_Drive.gs` + `ids.json`), เพิ่ม `chat_messages.edited_at` / `deleted_at`, เพิ่ม `api.chat_bg_set`, `api.chat_edit`, `api.chat_unsend`, และกดรูป/ชื่อในแชทเปิดโปรไฟล์ได้ (`views/chat.js`)

### Phase 6 — Pinned Collage Announcements, OG Link Preview & Read Timer (`069_feed_news_mission_v2.sql` · `#0160` · ข้อ 7, 8, 9, 11)
- **ประกาศปักหมุดถาวร + Collage 1–8 รูป:** ขยาย `sbc.news` (`images jsonb`, `layout` 8 แบบรวม `grid44` 4/4 บน-ล่าง, `link_url`, `link_preview`, `read_sec`), `sbc.feed_pinned` ไม่ถูกซ่อนด้วย `feed_seen`, เพิ่ม `collageHtml` + `linkPreviewHtml` (`views/home.js`) + Lightbox (`views/news.js`)
- **จับเวลาอ่านข่าว (Server-Enforced):** เพิ่ม `sbc.news_opens`, `api.news_open`, `E_READ_WAIT` — ข่าวปกติที่มีแต้มต้องอ่านครบ `read_sec` (ค่าเริ่ม 25 วิ, หยุดนับเมื่อสลับแท็บ); ข่าวที่มี `link_url` กดลิงก์รับแต้มทันที
- **OG Link Preview & ภารกิจ 2 โหมด:** เพิ่ม `link_preview` action (`handleLinkPreview_` + SSRF guard) ใน `20_Router.gs` / `30_Drive.gs`, แสดง `og-card` ใน `views/missions.js` (รองรับทั้งโหมดแนบหลักฐาน และโหมด Engage `⚡ รับแต้มทันที`), และหน้าแอดมินอัปโหลด 1–8 รูป + ดึง OG Preview (`admin/content.js`)

### Phase 7 — Calendar v2 (`070_calendar_v2.sql` · `#0161` · ข้อ 13)
- **สีช่องวัน, สีโน้ต, แท็กคน/แผนก + แจ้งเตือน:** ขยาย `sbc.calendar` (`cell_color`, `note_color`, `tagged_emps text[]`, `tagged_depts smallint[]`, `pinned boolean`), `sbc.cal_visible_to`, ส่ง `sbc.notifications` อัตโนมัติเมื่อแท็กคน/แผนกใหม่
- **แผงปักหมุดวันสำคัญด้านขวา:** เพิ่ม `api.calendar_pinned` (คืนเฉพาะ `pinned = true` และ `day >= today_th` — ผู้ใช้ลบเองไม่ได้ ค้างไว้จนกว่า HR/แอดมินจะแก้หรือเลยวัน), ปรับ UI 2 คอลัมน์ใน `views/calendar.js` และเพิ่มจานสี + แท็กแผนก/พนักงานใน `admin/calendar.js`

---

## 4. รายการทดสอบหลังกด `PUSH.bat` (Post-PUSH Testing Checklist)

### 4.1 ตรวจโครงสร้างฐานข้อมูล & Apps Script
- [ ] รัน `PUSH.bat` ผ่านครบทุกขั้นตอน (Supabase migrations `063`–`070`, Apps Script clasp push, Cloudflare deploy)
- [ ] รัน `backend/supabase/verify/v3_verify.sql` ใน Supabase SQL Editor → ต้องได้ผล **`ok` ครบ 80/80 ด่าน** (`audit_fixes_063` ถึง `phase7_calendar_v2`)
- [ ] ใน Apps Script Editor: ตรวจสอบว่า `SB_SETUP` สร้างโฟลเดอร์ `img_chatbg` เรียบร้อยแล้ว (สำหรับพื้นหลังแชท)

### 4.2 ตรวจฟีเจอร์รายเฟสบน Preview จริง
- [ ] **Phase 1 (Auth/Session):** ลองใส่รหัสผิดเกิน 5 ครั้ง (ต้องไม่โดนล็อก 15 นาที), รีเฟรช/ปิดเปิดเบราว์เซอร์ (session ยังอยู่), แอดมินกดปุ่ม "รหัสชั่วคราว" 1 คลิกในหน้าผู้ใช้, เช็กยอด First Pass ในหน้าตั้งค่าแอดมิน
- [ ] **Phase 2 (Profile/Games/Kudos):** เปลี่ยนรูปหน้าปกทั้งจากหน้าโปรไฟล์และหน้าตั้งค่า (เช็กขนาดใหญ่ขึ้น + ครอป 2.5:1), ดูประวัติวงล้อ & ควิซ 5 รายการ + กด "ดูทั้งหมด", ลองชื่นชมเพื่อนครบ 2 ครั้งในวันเดียวกัน
- [ ] **Phase 3 & 4 (Games):** เปิดเกมปาแครอท/มินิกอล์ฟแนวนอนบนมือถือ → เปิดแชท (ต้องอยู่ขวาบนโปร่งแสง ไม่บังสนาม + กดปิดได้), ทดสอบปาแครอทในลมแรง (ช่วง 15–90% โดนได้), เช็กปุ่มไอเทมครบ 6 ปุ่ม (รวมลูกไฟ) + ดาเมจหัว/ตัว
- [ ] **Phase 5 (Notes & Chat):** เขียนโน้ตยาว >100 ตัวอักษร เลือกสี Two-Tone ใส่ลิงก์ YouTube + ช่วงเวลา แล้วกดเปิดอ่าน/ฟังใน Modal; ในแชทลองอัปโหลดรูปพื้นหลังทับของเดิม, แก้ไขข้อความ (`✎`), ยกเลิกข้อความ (`↶`), และกดชื่อ/รูปเปิดโปรไฟล์
- [ ] **Phase 6 (Feed/News/Missions):** แอดมินสร้างข่าวปักหมุดใส่รูป 8 รูปเลือก Layout `4/4` → เช็กหน้าฟีด (ต้องอยู่บนสุดตลอดไม่หาย + กดรูปขยาย Lightbox ได้); ทดสอบข่าวปกติที่มีแต้ม (ตัวนับถอยหลัง 25 วิ หยุดเมื่อสลับแท็บ ครบเวลาจึงได้แต้ม); ทดสอบกดปุ่ม `🔍 ดึงตัวอย่างลิงก์` ทั้งข่าวและภารกิจ และกดลิงก์จากหน้าข่าว/ภารกิจ
- [ ] **Phase 7 (Calendar v2):** แอดมินสร้างวันสำคัญ ใส่สีช่องวัน สีโน้ต แท็กพนักงาน/แผนก และติ๊กปักหมุดด้านขวา → เช็กว่าคนที่ถูกแท็กได้รับแจ้งเตือน, เห็นสีช่อง/สีโน้ต, และเห็นหมุดค้างอยู่แผงด้านขวา (ลบเองไม่ได้) ส่วนคนนอกแผนกที่ไม่ถูกแท็กจะไม่เห็นรายการเฉพาะทีมนั้น

---

## 5. ข้อจำกัดทางเทคนิคที่ตกลงกับผู้ใช้แล้ว (Known Constraints)
- **เพลงในโน้ต (ข้อ 6):** ใช้ YouTube Embed (`youtube-nocookie.com`) เลือกช่วงเวลาเริ่ม–จบ (ไม่มีค่าลิขสิทธิ์/API key)
- **ภารกิจโซเชียล (ข้อ 7):** เบราว์เซอร์ไม่สามารถแอบแคปหน้าจอแอปภายนอก (Facebook/TikTok) อัตโนมัติได้ จึงรองรับทั้ง **โหมดแนบรูปหลักฐาน** และ **โหมด Engage รับแต้มทันที** พร้อม OG Link Preview
- **ภาพพื้นหลังแชท (ข้อ 14):** เก็บ 1 ไฟล์ต่อห้องใน Drive (`img_chatbg`) อัปโหลดใหม่จะย้ายไฟล์เก่าลงถังขยะอัตโนมัติเพื่อประหยัดพื้นที่

---

## 6. วิธีเริ่มงานสำหรับ AI Agent ตัวถัดไป
1. อ่านไฟล์นี้ (`_ai/AI_HANDOFF_V3_2026_12.md`) + `_ai/PHASE_PLAN.md` + ส่วนท้ายของ `_ai/CHANGELOG.txt`
2. หากผู้ใช้รายงานบั๊กหลังทดสอบบน Preview ให้แก้ตามกฎในข้อ 2
3. หลังแก้ทุกครั้ง รัน `node scripts/check.mjs` ให้ขึ้น `All checks passed.` และบันทึกการเปลี่ยนแปลงลง `_ai/CHANGELOG.txt` (ต่อจาก `#0161`)
