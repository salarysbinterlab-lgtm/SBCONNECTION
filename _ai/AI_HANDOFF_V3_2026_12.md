# SB CARE (SB Connect v3) — Complete System Knowledge & AI Agent Master Handoff

> **เอกสารความรู้ฉบับสมบูรณ์ตั้งแต่ต้นจนจบโปรแกรม (สำหรับ AI Agent ทุกตัวและทีมพัฒนา)**
> อัปเดตล่าสุด: **2026-12-18** · สถานะล่าสุด: **Migration `001`–`075` (`84` verify checks)** · **Changelog `#0001`–`#0172`**
> **คำสั่งตรวจสอบก่อน PUSH:** `node scripts/check.mjs` · **คำสั่ง Deploy ทั้งระบบ:** `PUSH.bat` (หรือ `PUSH.bat --skip-db --skip-gas` เมื่อแก้เฉพาะ Frontend)

---

## 1. แอปนี้คืออะไร & สถาปัตยกรรมทั้งระบบ (End-to-End Architecture)

**SB CARE** เป็นพอร์ทัลพนักงานและระบบ Employee Engagement ของ **SB Interlab** ออกแบบให้ **เบา เร็ว ฟรี และดูแลง่าย** ด้วยโครงสร้าง 3 ชั้นแบบ Zero-Runtime-Dependency:

| ชั้น (Layer) | เทคโนโลยี | ไฟล์/โฟลเดอร์หลัก | บทบาทหน้าที่ |
|---|---|---|---|
| **1. Frontend (Web & Mobile PWA)** | Vanilla ES Modules + CSS ตัวเดียว (ไม่มี npm runtime deps) บน Cloudflare Workers Static Assets | `frontend/index.html`, `frontend/admin.html`, `frontend/css/app.css`, `frontend/js/core/`, `frontend/js/views/`, `frontend/js/admin/` | หน้าบ้านพนักงาน + หน้าหลังบ้านแอดมิน · รองรับ Dark/Light theme, ไทย/อังกฤษ, Grid/List Layout + พับปิด/เปิดการ์ด |
| **2. Backend Database & RPC API** | Supabase PostgreSQL (`sbc` private schema + `api` PostgREST RPC schema) | `backend/supabase/migrations/001`–`075`, `backend/supabase/verify/v3_verify.sql` | Logic ธุรกิจทั้งหมด, Auth/Session, แต้ม/รางวัล, ฟีด/ข่าว/ภารกิจ, แชท, ปฏิทิน, ฟิสิกส์เกม (Carrot & Mini-Golf) |
| **3. Sidecar (Files / Mail / Sync)** | Google Apps Script + Google Drive + Google Sheets | `backend/apps_script/*.gs` (`00_Config.gs`, `20_Router.gs`, `30_Drive.gs`, ฯลฯ) | อัปโหลดรูปลง Drive (`img_profile`, `img_cover`, `img_chatbg`, `img_news`, `img_mission`, `img_evidence`, `img_ui`), OG Link Preview Scraper, อีเมล reset, Sync Sheet, Backup |
| **4. Config & DevOps** | Single Source of Truth + Node CLI | `config/ids.json`, `scripts/gen-config.mjs`, `scripts/check.mjs`, `scripts/push.mjs`, `PUSH.bat` | สร้างไฟล์ Config & CSP อัตโนมัติ, ตรวจจับ Secret/Syntax/Shadowing/Changelog, Backup & Deploy ครบ 3 ฝั่ง |

---

## 2. แผนที่ฟีเจอร์ทั้งโปรแกรม (Complete Feature Map — ล่าสุด `#0172`)

### 2.1 Auth, Session & Security (`064` · `#0155`)
- **ไม่มีการล็อก 15 นาที:** `auth.max_fail_user = 0`, `auth.max_fail_ip = 0`, ปรับ `api.auth_login` รองรับการล็อกอินพร้อมกันจำนวนมาก
- **จำการล็อกอินถาวร:** `session.days = 3650`, ลด write `last_seen_at` ใน `sbc.session_emp` เหลือชั่วโมงละ 1 ครั้ง, `core/state.js` คง token ไว้เมื่อเน็ตหลุด (`E_NETWORK`/`E_SERVER`)
- **First Pass & Temp Password:** เตรียม `credentials(must_change=true)` ให้พนักงาน active ที่ยังไม่มี `pw_hash` (ยกเว้น `admin`/`dev` ห้ามใช้ First Pass) · แอดมินออกรหัสชั่วคราว 1 คลิกใน `admin/users.js` · ดูสถิติ First Pass ใน `admin/settings.js`
- **Role ในระบบ:** `user`, `manager`, `exec`, `admin`, `admin_it`, `dev` (**ไม่มี role `hr`** — พนักงาน HR เป็น user แผนกปกติ การจัดการระบบใช้ผ่าน ID `admin`/`dev` ตาม `#0165`)

### 2.2 หน้าแรก (Home Page — `frontend/js/views/home.js`)
**ลำดับคอลัมน์กลางจากบนลงล่าง (Exact Vertical Order):**
1. **Hero Banner** (ปรับแต่งได้จากแอดมิน `homepage`)
2. **Gifts / Moments / Online / Todo** (ขึ้นเฉพาะเมื่อมีรายการ)
3. **Notes (`#notes` — สไตล์ IG/Facebook Notes · `#0159`, `#0163`, `#0164`, `#0169`):**
   - เขียนได้สูงสุด **300 ตัวอักษร** + **10 โทนสี Two-Tone** + **สถานะอีโมจิ**
   - **เพลง Highlight จาก YouTube (ฟรี 100% · ไม่แสดงกรอบ MV):** วางลิงก์ YouTube → ดึงชื่อเพลงและปกอัตโนมัติ (YouTube oEmbed) + เล่นเสียงทันทีแบบซ่อน MV (`.nv-yt-hid`) + เลือกเวลา `start` ได้ทั้งลากสไลเดอร์และพิมพ์เวลาตรงๆ (เล่นวนท่อนฮุก 30 วิ)
   - กดโน้ตของตัวเอง → เปิด **Note Viewer** ให้ฟังเพลง/อ่านโน้ตเต็มก่อน พร้อมปุ่ม `🗑️ ลบโน้ต` และ `✏️ เขียนโน้ตใหม่ / แก้ไข`
4. **โพสเพจแอดมินบนสุด (`#adminPost` · `071` · `#0165`, `#0171`):**
   - แสดง **1 โพสล่าสุดที่สถานะ `active`** จากเมนูแอดมิน **`📌 โพสหน้าแรก (เพจ)`** (`#/posts`)
   - สไตล์ Facebook Page: ข้อความ + รูปสูงสุด **12 รูป** (Layout **`2×6` `grid26`** + Lightbox กดขยายดู) + กด React/คอมเมนต์เก็บข้อมูลได้ (ไม่ใช่ข่าวอ่าน ไม่มีแต้ม)
5. **บ็อกข่าวสาร (`#homeNews` · `069`, `071` · `#0160`, `#0165`, `#0171`, `#0172`):**
   - อยู่เหนือบ็อกภารกิจ · สลับ **Grid 2 คอลัมน์ / List** และ **พับปิด/เปิด** ได้
   - ข่าวยังไม่อ่าน = การ์ดเต็ม (ค้างอยู่ทุกวันจนกว่าจะอ่าน) · กดแล้วเด้ง **Pop-up** แสดงรูป+เนื้อหาพร้อมแถบนับถอยหลัง **20 วินาที** (หยุดนับเมื่อสลับแท็บ, ปิดก่อนไม่ได้แต้ม, ครบ 20 วิแจกแต้มอัตโนมัติ — ฝั่ง SQL เช็กเวลาจริงด้วย `api.news_open` + `api.news_read`)
   - อ่านสำเร็จวันนี้ (`read_today`) = ย่อเหลือ 1 บรรทัด `✅ [หัวข้อ] · อ่านข่าวสำเร็จแล้ว` · วันถัดไปซ่อนอัตโนมัติ (เก็บข้อมูลไว้ให้แอดมิน) · แสดงสูงสุด **5 รายการ** + ปุ่ม `อ่านข่าวทั้งหมด`
6. **บ็อกภารกิจ (`#homeMissions` · `069`, `071` · `#0165`, `#0172`):**
   - สลับ **Grid 2 คอลัมน์ / List** และ **พับปิด/เปิด** ได้
   - ยังไม่ผ่าน = การ์ดเต็ม (ส่งแล้วขึ้น `⏳ รอแอดมินอนุมัติ`) · ผ่านเมื่อแอดมินอนุมัติ (อนุมัติวันนี้ `approved_today` ย่อเหลือ 1 บรรทัด `✅ [ชื่อภารกิจ] · ทำภารกิจสำเร็จแล้ว (+N)` · วันถัดไปซ่อน) · แสดงสูงสุด **5 รายการ** + ปุ่ม `ดูภารกิจทั้งหมด`
7. **ฟีดชุมชน (`#community`):** ความเคลื่อนไหวเหรียญ, คำชม, โน้ต, กิจกรรมปฏิทิน

**คอลัมน์ซ้าย & ขวา:**
- ซ้าย: การ์ดโปรไฟล์ + เช็คอินรายวัน, แอปลัด (App Launcher), **ทีมของฉัน (`#team` · พับปิด/เปิดได้)**
- ขวา: เกม/อารมณ์วันนี้/น้องกระต่ายคู่แชท, วันเกิด/ครบรอบ, **Spotlight (อันดับสูงสุด / ความสำเร็จล่าสุด / วันสำคัญที่จะถึง — พับปิด/เปิดได้ทุกใบ)**

### 2.3 ข่าวสาร (News) & ภารกิจ (Missions) & ของรางวัล (Rewards)
- **News (`views/news.js`):** กดข่าวเปิด **20s Pop-up (`openNewsPopup`)**, รองรับ OG Link Preview Card (`og-card`, กดลิงก์รับแต้มทันที), Lightbox, สลับ Grid/List ได้
- **Missions (`views/missions.js`):** แสดง OG Link Preview Card, รองรับทั้งโหมดแนบหลักฐานรออนุมัติ และโหมด Engage (`⚡ รับแต้มทันที`), สลับ Grid การ์ด / List แนวนอนได้
- **Rewards (`views/rewards.js`):** แลกของรางวัล + Wishlist + ประวัติการแลก, สลับ Grid การ์ด / List แนวนอนได้

### 2.4 แชท v3 & ระบบเกมในแชท (`068`, `072` · `#0159`, `#0166`)
- **Chat v3 (`views/chat.js`):**
  - 10 ธีมสี + อัปโหลดภาพพื้นหลังห้องทับของเดิมได้ (1 ไฟล์ต่อห้องใน Drive `img_chatbg` ผ่าน `replaceRoomFiles_` ใน `30_Drive.gs`)
  - แก้ไขข้อความ (`✎` `api.chat_edit`), ยกเลิกข้อความ (`↶` `api.chat_unsend`), กดชื่อ/รูปในแชทเปิดโปรไฟล์ได้, อีโมจิ + สติกเกอร์น้องกระต่าย 16 ท่า + ไฟแชท
- **Chat Game Hub (`core/gamepick.js` + `views/chat.js`):**
  - ปุ่ม 🎮 ในแชทเลือกได้ **2 เกมพร้อมเล่น:** **🥕 กระต่ายปาแครอท** และ **⛳ มินิกอล์ฟ SB**
  - **Flow เหมือนกันทั้ง 2 เกม:** เลือกด่าน/ตั้งค่าห้องก่อน → ส่งการ์ดชวนลงแชท → ขึ้นหน้า **`Waiting player join with me…`** รอเพื่อนกดเข้าร่วม (แครอทมี overlay นับถอยหลัง 5 นาที/พับได้/ยกเลิกได้ · กอล์ฟพาเข้าหน้าห้องรอทันที)

### 2.5 ระบบเกมทั้งหมด (`065`–`067`, `072`–`075` · `#0156`–`#0158`, `#0166`–`#0168`)
- **วงล้อ & ควิซ (`views/games.js`):** แสดงประวัติการเล่นทั้งบริษัท 5 รายการล่าสุด + ปุ่มดูทั้งหมดแบบแบ่งหน้า (`api.wheel_history`, `api.quiz_history` ไม่รั่วเฉลย)
- **กระต่ายปาแครอท (`views/carrot.js`, `067`):**
  - แผนที่เต็มจอ (`.cg-full`), ปรับฟิสิกส์ลม×แรงปาครอบคลุม 15%–90% (`v = (580+600*pw)*f_vk`, `wa = 26/21/17`), ไอเทมครบทุกปุ่มแถบล่างพร้อมป้ายดาเมจหัว/ตัว (`12/22`, `22/35`, `22/34`, `26/40`) และแสดงไอเทมคงเหลือทั้ง 2 ฝั่ง
  - แชทในเกมแนวนอนเป็น Drawer มุมขวาบนโปร่งแสง ไม่บังสนาม (`core/gamechat.js`) · Poll 750ms · `pg_advisory_xact_lock` กันท้าซ้อน
- **มินิกอล์ฟ SB (`views/golf.js`, `066`, `073`–`075`):**
  - **ตัดระบบความยาก/ง่ายออกทั้งหมด** — รวมทุกด่านเข้าคลังเดียว (**7 ชุด 35 ด่านไม่ซ้ำ** ผ่านฟิสิกส์ `golf_sim.js` ครบ 100%)
  - **Random 5 ด่านทุกตา (`sbc.mg_random_holes(5)` → `sbc.mg_games.custom_holes`)** ทั้งโหมดเล่นคนเดียว, สร้างห้อง, และชวนจากแชท
  - คิวเล่นช็อตเพื่อนสดไม่วาร์ป (`shotQ` + `seenShotId`, Poll 750ms) + แชทในเกมแนวนอนไม่บังสนาม

### 2.6 ปฏิทิน v2, โปรไฟล์, ทีม & การสลับ Layout/พับการ์ด (`065`, `070` · `#0156`, `#0161`, `#0172`)
- **ปฏิทิน v2 (`views/calendar.js`, `admin/calendar.js`):** สีช่องวัน (`cell_color`), สีโน้ต (`note_color`), แท็กพนักงาน/แผนก (+ ส่ง `sbc.notifications` อัตโนมัติ), แผง **"📌 วันสำคัญที่ปักหมุด"** ด้านขวา (ค้างไว้จนกว่าแอดมินแก้หรือเลยวัน · พับปิด/เปิดได้บนมือถือ)
- **โปรไฟล์ & ตั้งค่า (`views/profile.js`, `views/settings.js`):** หน้าปกใหญ่ขึ้น (260px คอม / 185px มือถือ) ครอป 2.5:1 เปลี่ยนได้ทั้งจากโปรไฟล์และหน้าตั้งค่า · ชื่นชมเพื่อน (Kudos) 2 ครั้ง/วัน
- **UI Layout & Fold System (`core/ui.js`):** `layoutToggle` (`⊞`/`☰`) + `foldBtn` (`▾`) จำค่าใน `localStorage` ใช้ครบทั้ง Home, Missions, Rewards, News, Team, Calendar

### 2.7 หน้าหลังบ้านแอดมิน (`frontend/admin.html`, `frontend/js/admin.js`)
- แยกเมนูชัดเจน: **`📌 โพสหน้าแรก (เพจ)` (`#/posts`)** กับ **`📰 ข่าวสาร (NEWS)` (`#/news`)**
- เมนูครบ: Dashboard, Employees & Accounts (Temp PW 1 คลิก), Suggestions, HR, Trainings, Home Page, Festivals, Games, Golf Bot, Chat Fire, Home Posts, News, Polls, Documents, Missions, Review Submissions, Rewards, Medals, Redemptions, Calendar v2, Send Notification, Online/Maintenance, Logs, Health, Settings (First Pass Stats)

---

## 3. กฎเหล็กและกับดักสำคัญสำหรับ AI Agent ตัวถัดไป (Critical Engineering Rules)

1. **Single Source of Truth (`config/ids.json`):** ห้ามใส่ Secret หรือ ID จริงกระจายในโค้ด หากแก้ `config/ids.json` หรือ `scripts/gen-config.mjs` ต้องรัน `node scripts/gen-config.mjs` เสมอ (ห้ามแก้ไฟล์ `AUTO-GENERATED` ด้วยมือ)
2. **PostgREST Function Overload Trap:** ถ้าเปลี่ยนจำนวน/ชนิด parameter ของ `api.*` ต้อง `DROP FUNCTION IF EXISTS api.xxx(...old_args...);` ก่อน `CREATE OR REPLACE` เสมอ และปิดท้ายทุก migration ด้วย:
   ```sql
   insert into sbc.migrations(name) values ('07X_name') on conflict do nothing;
   notify pgrst, 'reload schema';
   ```
3. **ห้ามทำ Variable Shadowing:** `node scripts/check.mjs` จะปฏิเสธทันทีถ้าประกาศ `const/let/var` ชื่อซ้ำกับฟังก์ชันที่ import มา (`go`, `rpc`, `report`, `toast`, `modal`, `avatar`, `icon`, `esc`)
4. **Strict CSP (`frontend/_headers`):** ห้ามใช้ inline script หรือ `onclick=`/`onerror=` · ทุกข้อความจากผู้ใช้ต้องผ่าน `esc()` · ปัจจุบัน `script-src` อนุญาต Google GSI + YouTube IFrame API (`youtube.com`, `s.ytimg.com`), `img-src` อนุญาต `https:` (สำหรับ OG preview & YouTube thumbs), `frame-src` อนุญาต Google GSI + YouTube
5. **`api.js` Cache (`READ` / `QUIET` / `NOCLEAR`):** การเรียก RPC ที่ไม่อยู่ใน 3 กลุ่มนี้จะล้างแคชทั้งแอป — หากเพิ่ม RPC อ่านข้อมูลหรือ polling ใหม่ ต้องใส่เข้ากลุ่มที่เหมาะสม
6. **ชื่อคอลัมน์และ Invariants ที่ห้ามเผลอเปลี่ยน:**
   - `sbc.news_reads` ใช้คอลัมน์เวลาชื่อ **`at`** (ไม่ใช่ `read_at`)
   - `sbc.mission_submissions` ใช้ **`reviewed_at`**
   - `sbc.mg_courses` `id = 1` ต้องมี 5 หลุม `par = 15` (หลุม 1 ยิงแรง 190 ลงหลุมที่ `x = 776.151`) และ `id = 2` ต้องมี 5 หลุม `par = 25, diff = 1` เพื่อผ่าน `v3_verify.sql`
   - `api.mg_create` รับพารามิเตอร์ `(p_token, p_course, p_max, p_sec)`
7. **ทุกครั้งก่อนจบงาน:** ต่อท้าย `_ai/CHANGELOG.txt` (เลขถัดจาก `#0172`) และรัน `node scripts/check.mjs` ให้ขึ้น **`All checks passed.`**

---

## 4. ดัชนี Migration รอบปรับปรุงล่าสุด (`063`–`075`)

| Migration | Changelog | สรุป |
|---|---|---|
| `063_audit_fixes.sql` | `#0154` | แก้ 4 จุด SQL regression (`mg_next`, `mg_quit`, `cg_tick`, `home_extra`) |
| `064_auth_session_v2.sql` | `#0155` | ยกเลิกล็อก 15 นาที, session 3650 วัน, concurrency, First Pass stats |
| `065_profile_games_kudos.sql` | `#0156` | `kudos.daily_limit=2`, `api.wheel_history`, `api.quiz_history` |
| `066_game_stability.sql` | `#0157` | กอล์ฟ `shots` array, กวาดห้องค้าง, `pg_advisory_xact_lock` แครอท |
| `067_carrot_rebalance.sql` | `#0158` | สมดุลลม×แรงปา 15–90% + ดาเมจหัว/ตัวครบทุกไอเทม |
| `068_notes_chat_v3.sql` | `#0159` | Note 300 ตัว + Two-Tone + YouTube · Chat พื้นหลัง + Edit + Unsend |
| `069_feed_news_mission_v2.sql` | `#0160` | Collage, OG Link Preview, `sbc.news_opens` + จับเวลาอ่านข่าว |
| `070_calendar_v2.sql` | `#0161` | ปฏิทินสีช่องวัน/สีโน้ต, แท็กคน/แผนก+แจ้งเตือน, `api.calendar_pinned` |
| `071_home_boxes_post_v1.sql` | `#0165` | โพสแอดมิน 12 รูป (`grid26`), `read_today`/`approved_today` วันต่อวัน |
| `072_chat_games_v2.sql` | `#0166` | `api.cg_chat_invite` 3-arg (เลือกขนาดสนาม) + กวาดห้องค้าง |
| `073_golf_random_and_5holes.sql` | `#0167`, `#0170` | `custom_holes` + `sbc.mg_random_holes(5)` + ปรับด่านเก่า + Course 3 (5 หลุม) |
| `074_golf_courses_4_5.sql` | `#0168` | เพิ่ม Course 4–5 (+10 หลุม) |
| `075_golf_courses_6_7.sql` | `#0168` | เพิ่ม Course 6–7 (+10 หลุม → รวม 7 ชุด **35 ด่านไม่ซ้ำ**) |

---

## 5. เช็กลิสต์ก่อนและหลัง PUSH ทั้งหมด (`PUSH.bat`)
- [x] `node scripts/check.mjs` ผ่าน **`All checks passed.`** (`238` files scanned, `117` JS/GS parsed, 0 shadowing)
- [ ] รัน **`PUSH.bat`** → ตรวจให้ผ่านครบ `[1/8]` ถึง `[8/8]` และ `v3_verify: 84 checks ok`
- [ ] ทดสอบจริงบน Preview:
  1. **Notes:** วางลิงก์ YouTube → ดึงชื่อเพลง+เล่นเสียงอัตโนมัติไม่แสดง MV + ลาก/พิมพ์เวลา `start` + กดโน้ตตัวเองเปิดฟัง/ลบได้
  2. **Admin แยกเมนู:** ลองสร้างโพสใน `📌 โพสหน้าแรก (เพจ)` (รูป 2×6) และสร้างข่าวใน `📰 ข่าวสาร (NEWS)` → เช็กหน้าแรกว่าโพสขึ้นบนสุดใต้โน้ต และข่าวขึ้นในบ็อก NEWS กดแล้วเด้ง Pop-up 20 วิ
  3. **Grid/List & พับการ์ด:** ลองกดปุ่ม `⊞`/`☰` และปุ่มพับ `▾` บนหน้า Home, Missions, Rewards, News, Team, Calendar ทั้งคอมและมือถือ
  4. **เกมในแชท & มินิกอล์ฟ 35 ด่าน:** กด 🎮 ในแชทชวนทั้งแครอทและกอล์ฟ (เช็กหน้าเลือกด่าน + `Waiting player join with me…`) และลองเล่นมินิกอล์ฟสุ่ม 5 ด่าน
