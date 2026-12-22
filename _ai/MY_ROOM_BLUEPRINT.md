# 🏡 SB My Room (SB House 4D) & Bunny Bucks Economy — Master Blueprint & Phase Plan

> **สถานะ:** `DESIGN & ARCHITECTURE APPROVED — READY FOR PHASE 1`
> **ติดตามความคืบหน้า & จุดรับช่วงต่อแบบสด:** `_ai/logHouse.md` *(ต้องอัปเดตทุกครั้งที่ทำงานจบแต่ละขั้น!)*
> **สร้างเมื่อ:** 2026-12-22 · **Migration เริ่มต้นที่:** `109_...sql` · **Changelog เริ่มต้นที่:** `#0253`
> **เป้าหมายเอกสารนี้:** เป็นพิมพ์เขียวฉบับสมบูรณ์ระดับ Production เพื่อให้ทีมพัฒนาหรือ AI Agent ตัวใดก็ตามสามารถหยิบไปทำต่อทีละ Phase ได้ทันทีโดยไม่หลุดสเปก ไม่ชนระบบเดิม และผ่าน `node scripts/check.mjs` + `v3_verify.sql` ทุกเฟส

---

## 1. วิสัยทัศน์ & ประสบการณ์ที่ผู้ใช้ต้องการ (Core Vision)

สร้างพื้นที่คอมมูนิตี้ส่วนตัวและสังคมออฟฟิศแบบ **"Cozy 2.5D/4D Top-Down Room"** ที่ได้กลิ่นอายความอบอุ่น น่ารัก มีชีวิตชีวาแบบ **Stardew Valley** ผสมผสานคาแรกเตอร์ **มาสคอตกระต่าย SB Interlab** และความเนียนลื่นแบบ Modern 4D Web App:

1. **My Room / My House (บ้านของฉัน):**
   - ห้องสี่เหลี่ยม Grid กว้าง × ยาว (เริ่มต้น `16 × 12` ช่อง — ขยายขนาดห้องได้ในอนาคต) มีผนังด้านบนสำหรับติดหน้าต่าง/กรอบรูป/วอลเปเปอร์, พื้นห้องเปลี่ยนลายได้, ประตูทางเข้าพร้อมพรมเช็ดเท้า และพื้นที่วางเฟอร์นิเจอร์แบบ Tile Grid
   - **Real-time Seamless Community (รองรับสูงสุด 15 คน/ห้อง):** ไม่ต้องขึ้นป้าย "LIVE" ให้รกตา แต่ทุกคนที่อยู่ในห้องเดียวกันจะเห็นกันเดินจริง พูดคุยแชทจริง (ฟองคำพูดลอยบนหัว + กล่องแชทมุมล่าง) ตลอดเวลา
   - **Door Knock & Walk-In 4D Event:** เมื่อเพื่อนกดเยี่ยมชมห้องเรา จะมีเสียง **"ก๊อกๆ!" (Knock-Knock SFX)** + ประตูแง้ม/แสงสว่างวาบ + แบนเนอร์ต้อนรับเล็กๆ แล้วตัวละครเพื่อนจะเดินผ่านประตูเข้ามาในห้องจริง!
   - **Visit Friends Directory:** กดดูรายชื่อบ้านเพื่อนได้ (เรียงบ้านที่เจ้าบ้านออนไลน์อยู่หรือมีคนกำลังนั่งคุยกันอยู่ขึ้นบนสุด พร้อมเลข `👥 3/15`, กดเข้าเยี่ยมได้ใน 1 คลิก, ตั้งค่าความเป็นส่วนตัวห้องได้: เปิดสาธารณะ / เฉพาะเพื่อนร่วมงาน / ล็อกห้อง)
2. **Grid Furniture Placement & Master Wardrobe (ตู้เสื้อผ้าหลัก):**
   - เฟอร์นิเจอร์ทุกชิ้น **ย้ายตำแหน่งบน Grid ได้ + หมุนได้ (4 ทิศ N/E/S/W หรือ 2 มุม ซ้าย/ขวา ตามประเภท) + เก็บเข้าคลังได้** พร้อมระบบกันวางทับกันและกันขวางหน้าประตู
   - ทุกห้องจะมี **ตู้เสื้อผ้าหลัก (Master Wardrobe)** วางมาให้ฟรีตั้งแต่เริ่ม (ย้ายและหมุนได้ แต่ลบออกไม่ได้)
   - **ระบบแปลงร่าง & แต่งตัว (Avatar Studio):**
     - **ครั้งแรกทุกคนเริ่มต้นเป็น "น้องกระต่าย SB"** เดินดุ๊กดิ๊กในห้อง
     - เมื่อเดินไปใกล้แล้วกดที่ **ตู้เสื้อผ้า** จะเปิด **Avatar Studio** ให้เลือกเปลี่ยนได้ทั้ง:
       - โหมดร่าง: `🐰 น้องกระต่าย SB` หรือ `🧑 ตัวละครคน (ชาย / หญิง / Neutral)`
       - ปรับแต่งครบ 8 ส่วน: **ใบหน้า/สีผิว, ทรงผม+สีผม, เสื้อ, กางเกง/กระโปรง, รองเท้า, หมวก/เครื่องประดับ, และความสูง (เตี้ย 0.88× / ปกติ 1.00× / สูง 1.12×)**
     - **ป้ายชื่อบนหัว:** แสดง **ชื่อเล่น (`nick_th`)** (ถ้าไม่มีให้ใช้ชื่อจริง `first_th`)
3. **ระบบเศรษฐกิจใหม่ "ธนบัตรกระต่าย (SB Bunny Bucks 💵)" แยกขาดจากแต้มบริษัท 100%:**
   - **ไม่ยุ่งกับแต้มบริษัท (`sbc.point_ledger`) เด็ดขาด!** (แต้มบริษัทใช้แลกของรางวัลจริง/ภารกิจ/ข่าวตามเดิม)
   - สัญลักษณ์เป็น **ธนบัตรรูปน้องกระต่าย SB 3D** (ออกแบบด้วย Nano Banana)
   - **เชื่อมกับเกมทั้ง 4 เกมใน Game Center (SB UNO 4D, มินิกอล์ฟ SB, Lab Mystery 3.5D, กระต่ายปาแครอท):**
     - จบเกมแล้วจ่ายรางวัลเป็น **ธนบัตรกระต่าย 💵** อัตโนมัติ (Server-Authoritative 100% ป้องกันปั๊ม)
     - **แอดมินปรับเรทได้อิสระทุกเกม:** เงินชนะ, เงินเข้าร่วม/แพ้, เพดานต่อวัน (`daily_cap`), และ **ตัวคูณแชมป์ต่อเนื่อง (Win Streak Bonus)** เช่น ชนะ 2 ตาติด ×1.25, 3 ตาติด ×1.5, 5 ตาติด ×2.0!
   - **SB House Shop (ร้านค้าเฟอร์นิเจอร์ & แฟชั่น):** ใช้ **ธนบัตรกระต่าย 💵 เท่านั้น** ซื้อพื้น, วอลเปเปอร์, หน้าต่าง, เฟอร์นิเจอร์, เสื้อผ้า, ทรงผม, รองเท้า ฯลฯ (แอดมินเพิ่ม/แก้ไข/เปิด-ปิดสินค้าและตั้งราคาได้จากหลังบ้าน)

---

## 2. การวิเคราะห์กราฟิก แอนิเมชัน และสถาปัตยกรรม 4D (Art & Tech Strategy)

เพื่อให้ได้ภาพที่ **"น่ารัก อบอุ่น มีมิติ 4D ลื่น 60fps ทั้ง PC และมือถือ และไม่เปลือง Token/พื้นที่เกินจำเป็น"** เราใช้สถาปัตยกรรมแบบ **Hybrid Art Pipeline (Nano Banana + Layered Canvas 2.5D/4D)**:

| องค์ประกอบ | แนวทางที่เหมาะสมที่สุด | เหตุผลเชิงวิศวกรรม |
|---|---|---|
| **ธนบัตรกระต่าย 3D (`bunny-bill.png`), แบนเนอร์ห้อง, ไอคอนร้านค้า, เฟอร์นิเจอร์ชิ้นเด่น (Hero Props)** | **Nano Banana (AI Art)** สร้างภาพ PNG/JPG โทน Cozy 2.5D Pixel-Painted / Warm Storybook | ได้ความน่ารัก ละเอียด อบอุ่นแบบ Stardew Valley × 3D Soft Lighting ที่โค้ดวาดมือสู้ไม่ได้ |
| **พื้น (Floor Tiles) & ผนัง (Wallpapers) & หน้าต่าง (Windows)** | **Seamless Procedural Canvas + Nano Banana Tile Textures** | วาดซ้ำเป็นตาราง `16×12` ได้คมกริบทุกความละเอียด โหลดเร็วมาก และสลับลายได้ทันทีไม่มีหน่วง |
| **ตัวละคร (น้องกระต่าย SB + Avatar คน แต่งตัวได้ 8 ส่วน + สูง/เตี้ย)** | **Layered Paper-Doll Canvas 2.5D Engine (`room_avatar.js`)** | แต่งตัวได้ **1,000,000+ คอมโบ** (สีผิว × หน้า × ผม × สีผม × เสื้อ × กางเกง × รองเท้า × หมวก × ความสูง) พร้อมแอนิเมชันเดิน 4 ทิศ, หายใจ Idle, กระพริบตา, นั่งเก้าอี้, โบกมือ ที่ 60fps — ไม่ต้องเจนรูปแยกเป็นพันไฟล์ |
| **เอฟเฟกต์ 4D (แสง, เงา, เสียง, สภาพอากาศ)** | **4D Atmosphere & Audio Engine (`room_fx4d.js`)** | 1) ลำแสงแดดเฉียงจากหน้าต่างเปลี่ยนสีตามเวลาจริง (เช้าทอง / บ่ายใส / เย็นส้ม / ค่ำน้ำเงิน+เปิดไฟโคม)<br>2) ฝุ่นละอองวิบวับลอยในลำแสง<br>3) เงาตกกระทบใต้เฟอร์นิเจอร์และเท้าตัวละคร<br>4) **Web Audio 4D SFX**: เสียงเคาะประตู "ก๊อกๆ!" ตอนเพื่อนเข้า, เสียงฝีเท้าตามชนิดพื้น (ไม้/กระเบื้อง/พรม), เสียงวาง/หมุนเฟอร์นิเจอร์, เสียงธนบัตรกระต่ายเด้ง! |
| **ระบบ Real-time 15 คน/ห้อง** | **Adaptive Fast-Sync + Client-Side Interpolation (`room_sync.js`)** | เก็บพิกัด/ท่าทาง/แชทในตาราง `sbc.room_presence` + `sbc.room_chat` โพลแบบเบามากทุก `700–1200ms` (เงียบเมื่อไม่มีคนขยับจะชะลอเอง) แล้วใช้ **Linear/Cubic Interpolation (Lerp)** ฝั่ง Client ให้ตัวละครเพื่อนทุกคนเดินลื่น 60fps เหมือนเกมออนไลน์จริง โดยไม่ต้องเสียเงินค่า WebSocket Server เพิ่ม! |

---

## 3. โครงสร้างฐานข้อมูล (Database Schema Design — `sbc.*` & `api.*`)

> **กฎเหล็กที่ห้ามลืม:**
> - ทุก `api.*` ต้องเรียก `sbc.session_emp(p_token)` หรือ `sbc.admin_emp(p_token, ...)` โดยตรง
> - ทุก `event_code` ที่ส่งให้ `sbc.log_event` **ต้อง `INSERT INTO sbc.event_types` ก่อนเสมอ** (กัน HTTP 409 FK error)
> - ปิดท้ายทุก migration ด้วย `insert into sbc.migrations(name) ... on conflict do nothing; notify pgrst, 'reload schema';`

### 3.1 ตารางเศรษฐกิจธนบัตรกระต่าย (`109_bunny_bucks_economy.sql`)
- **`sbc.bunny_wallets`**: `(emp_id PK FK, balance int default 0 check >= 0, total_earned int default 0, total_spent int default 0, win_streak int default 0, last_game_at timestamptz, updated_at timestamptz)`
- **`sbc.bunny_ledger`**: `(id PK, emp_id FK, amount int, balance_after int, kind text ('game_win','game_play','streak_bonus','shop_buy','admin_grant','welcome_bonus'), game_kind text, ref_id text, note text, created_at timestamptz)`
- **`sbc.bunny_game_rates`**: `(game_kind PK ('uno','golf','labmystery','carrot'), win_bucks int, play_bucks int, streak_step_pct int default 25, streak_max_mult numeric(4,2) default 2.00, daily_cap int default 1500, enabled boolean default true, updated_at timestamptz)`
- **Event Types:** `'BUCKS_EARN'`, `'BUCKS_SPEND'`, `'BUCKS_ADMIN'`
- **RPCs:**
  - `sbc.grant_game_bucks(p_emp, p_game, p_won boolean, p_ref text)` — ฟังก์ชันกลางเรียกจากตอนจบเกมทั้ง 4 เกม (คำนวณ Win Streak + Daily Cap + บันทึก Ledger คืน `{ earned, streak, mult, balance }`)
  - `api.bucks_wallet(p_token)` — ดึงยอดธนบัตรกระต่าย + ประวัติล่าสุด + Win Streak
  - `api.adm_bucks_rates_get(p_token)` / `api.adm_bucks_rates_save(p_token, p_rates jsonb)` / `api.adm_bucks_grant(p_token, p_emp, p_amount, p_note)`

### 3.2 ตารางร้านค้า & คลังไอเทม (`110_my_room_catalog.sql`)
- **`sbc.room_catalog`**: `(code PK, category text ('floor','wall','window','furniture','rug','decor','hair','face','top','bottom','shoes','hat'), name_th text, name_en text, price int default 0, grid_w smallint default 1, grid_h smallint default 1, walkable boolean default false, rotatable boolean default true, wall_only boolean default false, interact text, asset_meta jsonb, sort_order int, active boolean default true)`
- **`sbc.room_inventory`**: `(emp_id FK, item_code FK, qty int default 1, owned_at timestamptz, PK(emp_id, item_code))`
- **Starter Pack ฟรีอัตโนมัติ (แจกตอนเข้าห้องครั้งแรก):**
  - พื้นไม้สนอบอุ่น (`floor_wood_warm`), ผนังครีม (`wall_cream`), หน้าต่างบานไม้ (`win_classic`), **ตู้เสื้อผ้าหลัก (`furn_wardrobe_main` — ลบไม่ได้)**, เตียงเริ่มต้น (`furn_bed_basic`), โต๊ะ+เก้าอี้ (`furn_table_basic`), ต้นไม้กระถาง (`decor_plant_basic`), พรมหน้าประตู (`rug_welcome`), ชุดเสื้อผ้าเริ่มต้น (ชาย/หญิง)
- **RPCs:** `api.room_shop_list(p_token, p_category)`, `api.room_shop_buy(p_token, p_code)`, `api.adm_room_item_save(p_token, p_item jsonb)`

### 3.3 ตารางห้อง My Room, การวางเฟอร์นิเจอร์ & Avatar (`111_my_room_core.sql`)
- **`sbc.my_rooms`**: `(owner_emp PK FK, room_name text, width smallint default 16, height smallint default 12, floor_code text, wall_code text, window_code text, privacy text default 'public' check ('public','closed'), bgm_mood text default 'cozy', likes_count int default 0, visit_count int default 0, updated_at timestamptz)`
- **`sbc.room_placements`**: `(id PK, owner_emp FK, item_code FK, gx smallint, gy smallint, rot smallint default 0 check (rot in (0,1,2,3)), z_layer smallint default 1, state jsonb default '{}'::jsonb)`
- **`sbc.room_avatars`**: `(emp_id PK FK, mode text default 'bunny' check ('bunny','human'), gender text default 'neutral' check ('male','female','neutral'), height_scale numeric(3,2) default 1.00 check (height_scale between 0.85 and 1.15), skin text, face text, hair text, hair_color text, top text, top_color text, bottom text, bottom_color text, shoes text, hat text, updated_at timestamptz)`
- **RPCs:**
  - `api.room_enter(p_token, p_owner_emp default null)` — สร้างห้อง+Starter Pack อัตโนมัติถ้ายังไม่มี, เช็คจำนวนคนไม่เกิน **15 คน**, บันทึกเข้า `room_presence` (trigger door knock!), คืนข้อมูลห้อง + เฟอร์นิเจอร์ + คลัง + Avatar ตัวเอง
  - `api.room_save_layout(p_token, p_floor, p_wall, p_window, p_room_name, p_privacy, p_items jsonb)` — บันทึกการตกแต่ง/ย้าย/หมุน (ตรวจ ownership จาก `room_inventory`, ตรวจไม่ให้ลบตู้เสื้อผ้าหลัก, ตรวจไม่ให้วางเกินขอบ `width × height`)
  - `api.room_avatar_save(p_token, p_avatar jsonb)` — บันทึกการแต่งตัวจากหน้าตู้เสื้อผ้า

### 3.4 ตาราง Real-time Presence (15 คน/ห้อง), เสียงเคาะประตู & แชทในห้อง (`112_my_room_realtime.sql`)
- **`sbc.room_presence`**: `(room_owner FK, emp_id FK, x numeric(5,2), y numeric(5,2), dir smallint default 0, pose text default 'idle', joined_at timestamptz, seen_at timestamptz, PK(room_owner, emp_id))`
- **`sbc.room_chat`**: `(id PK, room_owner FK, emp_id FK, body text, kind text default 'chat' check ('chat','knock','emote'), created_at timestamptz default now())` (auto-prune เก่ากว่า 6 ชม.)
- **RPCs (ทั้งหมดใส่ `QUIET` ใน `api.js`):**
  - `api.room_sync(p_token, p_owner, p_x, p_y, p_dir, p_pose, p_after_chat_id)` — **1 RPC เดียวจบ!** อัปเดตตำแหน่งตัวเอง + กวาดคนที่หลุดเกิน 25 วิ + คืนรายชื่อคนในห้อง (สูงสุด 15 คน พร้อม `nick_th` + `avatar` config + พิกัดเป้าหมาย) + ข้อความแชทใหม่ + event `'knock'` (เพื่อให้ทุกคนในห้องได้ยินเสียง **"ก๊อกๆ!"** เมื่อมีคนเดินเข้าประตู!)
  - `api.room_chat_send(p_token, p_owner, p_body, p_kind default 'chat')`
### 3.4 ตาราง Real-time Presence (15 คน/ห้อง), เสียงเคาะประตู, แชท+สติ๊กเกอร์ & วงเกมในบ้าน (`112_my_room_realtime.sql`)
- **`sbc.room_presence`**: `(room_owner FK, emp_id FK, x numeric(5,2), y numeric(5,2), dir smallint default 0, pose text default 'idle', mic_on boolean default false, active_game_kind text, active_game_id bigint, active_game_code text, active_game_status text, joined_at timestamptz, seen_at timestamptz, PK(room_owner, emp_id))`
- **`sbc.room_chat`**: `(id PK, room_owner FK, emp_id FK, body text, kind text default 'chat' check ('chat','sticker','knock','emote','game_open'), meta jsonb default '{}'::jsonb, created_at timestamptz default now())` (auto-prune เก่ากว่า 6 ชม.)
- **`sbc.room_voice_signals`**: `(id PK, room_owner FK, from_emp FK, to_emp FK, payload jsonb, created_at timestamptz default now())` (WebRTC P2P Signaling ฟรี แบบเดียวกับ `lab_voice.js` สำหรับเปิดไมค์คุยกันในบ้าน สูงสุด 15 คน)
- **RPCs (ทั้งหมดใส่ `QUIET` ใน `api.js`):**
  - `api.room_sync(p_token, p_owner, p_x, p_y, p_dir, p_pose, p_mic_on, p_after_chat_id)` — **1 RPC เดียวจบ!** อัปเดตตำแหน่งตัวเอง + สถานะไมค์ + กวาดคนที่หลุดเกิน 25 วิ + คืนรายชื่อคนในห้อง (สูงสุด 15 คน พร้อม `nick_th`, `avatar`, `mic_on`, และสถานะ **`active_game_*`** ว่ากำลังชวนเล่นหรือกำลังเล่นเกมอยู่) + ข้อความแชท/สติ๊กเกอร์ใหม่ + event `'knock'` (เสียง **"ก๊อกๆ!"**)
  - `api.room_chat_send(p_token, p_owner, p_body, p_kind default 'chat', p_meta default '{}'::jsonb)` — รองรับทั้งข้อความปกติ, **สติ๊กเกอร์ชุดเดียวกับแชทกระต่าย (`kind='sticker'`)**, และ Emote
  - `api.room_game_create(p_token, p_owner, p_game)` — สร้างห้องเกมจากในบ้านผ่าน `api.gc_quick_create` + ปักกล่อง **"🎮 ชวนเล่นเกม"** ไว้ใน `room_presence` และ `room_chat` เพื่อให้เพื่อนในบ้านเดินเข้ามาแตะ **"เข้าร่วม"** ได้ทันที!
  - `api.room_leave(p_token, p_owner)` — ออกจากบ้าน + ปิดสัญญาณไมค์
  - `api.room_directory(p_token, p_q default null)` — รายชื่อบ้านเพื่อนทั้งหมด เรียงตามจำนวนคนในห้อง + เจ้าบ้านออนไลน์ (`👥 n/15`) + ยอดไลก์บ้าน

---

## 3.5 การแบ่งชั้นโค้ด (Layered Architecture) — Cross-Device HUD & แยกเส้นทางจบเกมไม่ชนของเดิม

> **กฎการแยกชั้นสำคัญ:** ระบบเกมเดิมเล่นจาก **Game Center (`#/games`)** จบหรือออกแล้วต้องกลับ **`#/games`** เหมือนเดิม 100% ส่วนการเล่นเกมจาก **ในบ้าน (`#/myroom/<owner>`)** จบหรือออกแล้วต้องกลับเข้า **บ้านหลังเดิม (`#/myroom/<owner>`)** โดยไม่เขียนโค้ดทับกันหรือทำให้ระบบเดิมพัง!

### A. Return-Context Layer (`frontend/js/core/game_return.js`)
สร้างโมดูลกลาง 1 ไฟล์ควบคุมเส้นทางกลับหลังจบเกม/ออกจากเกมทั้งระบบ:
- `setGameOrigin({ type: 'gamecenter' } | { type: 'myroom', owner })` — บันทึกต้นทางลง `sessionStorage('sbc_game_origin')`
- `getGameOrigin()` — อ่านต้นทางปัจจุบัน
- `returnFromGame()` — ฟังก์ชันเดียวที่ `uno.js`, `golf.js`, `labmystery.js`, `carrot.js` เรียกตอนจบเกมหรือกดออก:
  - ถ้า `origin.type === 'myroom'` → เคลียร์สถานะ `active_game` แล้ว `go('myroom/' + encodeURIComponent(origin.owner))` (กลับเข้าบ้านหลังเดิมทันที!)
  - ถ้าไม่ใช่ (หรือเข้าจาก Game Center / แชท / แจ้งเตือน) → `go('games')` (กลับ Game Center เหมือนเดิม 100%!)
- **ข้อดี:** โค้ดเกมเดิมทั้ง 4 เกมไม่ต้องรู้เรื่อง My Room เลย แค่เปลี่ยนจุด `go('games')` เป็น `returnFromGame()`

### B. In-House Game Flow (ชวนเล่นเกมในบ้าน + สถานะกำลังเล่น)
1. ผู้เล่นกดปุ่ม **`🎮 เล่นเกม`** บน House HUD → เลือก 1 ใน 4 เกม (UNO / กอล์ฟ / Lab Mystery / แครอท)
2. ระบบสร้างห้อง + ปัก **Floating Game Card** ในบ้าน (เหนือตัวละครผู้สร้าง & มุมจอ):
   - **สถานะรอคน (`wait`):** แสดงกล่อง `🃏 ชวนเล่น SB UNO 4D (1/4) — [🚀 กดเข้าร่วม]` เพื่อนในบ้านเดินเข้ามาใกล้หรือแตะที่กล่องเพื่อเข้าห้องเดียวกันได้ทันที (เรียก `setGameOrigin({ type: 'myroom', owner })` ให้อัตโนมัติ!)
   - **สถานะกำลังเล่น (`play` / `live`):** ตัวละคร/ป้ายในบ้านจะขึ้น Badge **`🎮 กำลังเล่น SB UNO 4D`** ให้เพื่อนคนอื่นในบ้านเห็นชัดเจนว่าคนนี้กำลังอยู่ในแมตช์
3. **เมื่อเล่นจบหรือกดออกจากเกม:** `returnFromGame()` พาทุกคนที่เข้าจากบ้านกลับเข้า **`#/myroom/<owner>`** หลังเดิมโดยอัตโนมัติ พร้อมแสดงแบนเนอร์รางวัล **💵 ธนบัตรกระต่าย** ที่เพิ่งได้มา!

### C. Cross-Device Controls & House HUD (PC / มือถือแนวตั้ง-แนวนอน / Tablet)
- **Layout เต็มจอแบบ Responsive (`100dvh` + `env(safe-area-inset-bottom)`):**
  - **Top HUD Bar (บาง โปร่งแสง Glassmorphism):** ชื่อบ้าน + ยอด **💵 ธนบัตรกระต่าย** + จำนวนคน `👥 4/15` + ปุ่ม **`🏡 บ้านเพื่อน`**, **`🛒 ร้านค้า`**, **`🔨 ตกแต่ง`** (เฉพาะเจ้าบ้าน), และ **`🚪 ออกจากบ้าน`**
  - **Canvas 2.5D/4D กลางจอ:** ปรับซูม/กล้องตามตัวละครอัตโนมัติ รองรับทั้งจอใหญ่ PC, Tablet, และมือถือแนวตั้ง/แนวนอน
  - **Bottom Control Bar (รองรับ PC + มือถือ + Tablet ทุกจอ):**
    - **ฝั่งซ้าย (เฉพาะจอสัมผัส หรือเปิดใช้ได้บน Tablet/มือถือ):** **Virtual D-Pad / Joystick 4 ทิศ** ลากเดินลื่นๆ (พร้อมรองรับ **แตะพื้นให้เดินหา** และ **WASD / Arrow Keys** บน PC)
    - **ตรงกลาง/ขวา — แถบปุ่มคำสั่ง House Action Dock:**
      1. **🎤 เปิด/ปิดไมค์** (WebRTC P2P Voice คุยสดในบ้าน มีไฟเขียวกระพริบรอบตัวละครเวลาพูด)
      2. **💬 แชท + พิมพ์ข้อความ** (เปิดแผงแชทขนาดกะทัดรัด + ลอยเป็นฟองคำพูดเหนือหัว)
      3. **🐰 สติ๊กเกอร์** (ใช้ชุดสติ๊กเกอร์น้องกระต่ายชุดเดียวกับระบบแชท `chat.js` ส่งแล้วลอยเป็นสติ๊กเกอร์ใหญ่เหนือหัวตัวละคร + ในกล่องแชท!)
      4. **🎮 จอยเกม / ตั้งวงเกม** (สร้างห้องเกมให้เพื่อนในบ้านกดเข้าร่วม หรือดูวงเกมที่กำลังเปิดอยู่)
      5. **✨ ปุ่มโต้ตอบ (`Interact`)** — เด้งไฮไลต์อัตโนมัติเมื่อเดินใกล้ **ตู้เสื้อผ้า / เก้าอี้ / โคมไฟ / กล่องจอยเกม**

---

## 4. แผนแบ่ง Phase การทำงานอย่างละเอียด (8 Phases)

> **วิธีสั่งงานต่อ (แม้เปลี่ยนแชทหรือเปลี่ยน AI Agent):**
> พิมพ์สั่งทีละเฟส เช่น `"เริ่ม My Room Phase 1"` → ตรวจผ่าน `node scripts/check.mjs` → ค่อยต่อเฟสถัดไป

### ✅ Phase 1 — ระบบสกุลเงิน "ธนบัตรกระต่าย (SB Bunny Bucks 💵)" & Admin Rate Console
- **Migration:** `109_bunny_bucks_economy.sql`
- **Nano Banana Art:** เจนภาพ `frontend/img/room/bunny-bill.png` (ธนบัตรกระต่าย SB สีเขียวมิ้นต์-ทอง 3D น่ารักพรีเมียม)
- **Backend:** สร้าง `sbc.bunny_wallets`, `sbc.bunny_ledger`, `sbc.bunny_game_rates`, `sbc.grant_game_bucks()`, `api.bucks_wallet`, `api.adm_bucks_*`
- **เชื่อม 4 เกม:** แทรกการเรียก `sbc.grant_game_bucks()` ตอนจบเกมใน `uno`, `golf`, `labmystery`, `carrot` + โชว์ป๊อปอัป/แบนเนอร์ **"💵 +120 ธนบัตรกระต่าย! (🔥 ชนะติดกัน ×1.5)"** ตอนจบเกม
- **Frontend & Admin:**
  - แสดงยอดธนบัตรกระต่าย 💵 บนหน้า Game Center (`games.js`)
  - เพิ่มแท็บ **"💵 เศรษฐกิจเกม & ธนบัตรกระต่าย"** ใน `frontend/js/admin/games.js` ให้แอดมินตั้งเงินชนะ/เล่น/Streak Bonus/Daily Cap ของทุกเกมได้อิสระ + ปุ่มแจกโบนัสพิเศษให้พนักงาน
- **Verify:** เพิ่ม check ใน `v3_verify.sql`, รัน `node scripts/check.mjs`

### ✅ Phase 2 — งานศิลป์ Nano Banana Asset Pack & แคตตาล็อกร้านค้า (`110_my_room_catalog.sql`)
- **Nano Banana Art Pack** (บันทึกลง `frontend/img/room/`):
  - แบนเนอร์ปก My House (`myhouse-hero-3d.jpg`)
  - ชุดเฟอร์นิเจอร์ชิ้นเอกสไตล์ Cozy Stardew 2.5D (เตียง, โซฟา, ตู้เสื้อผ้าหลัก, โต๊ะคอมเกมมิ่ง, ทีวี, ต้นไม้, โคมไฟ, ชั้นหนังสือ, หมีไม้, พรม, ตู้เย็น/เคาน์เตอร์ครัว)
- **Migration:** `110_my_room_catalog.sql` — สร้าง `sbc.room_catalog`, `sbc.room_inventory`, Seed สินค้าเริ่มต้น 40+ รายการ (พื้น 6 ลาย, ผนัง 6 ลาย, หน้าต่าง 4 แบบ, เฟอร์นิเจอร์/ของแต่ง 20+ ชิ้น, แฟชั่นแต่งตัว 15+ ชิ้น)
- **Verify:** `v3_verify.sql` + `node scripts/check.mjs`

### ✅ Phase 3 — ฐานข้อมูลห้อง My Room, Grid Engine 2.5D/4D, Cross-Device Controls & House HUD (`111_my_room_core.sql`)
- **Migration:** `111_my_room_core.sql` — สร้าง `sbc.my_rooms`, `sbc.room_placements`, `sbc.room_avatars` + RPC `room_enter`, `room_save_layout`, `room_avatar_save`
- **Frontend Core Engine (`frontend/js/views/myroom.js`, `room_engine.js`, `room_fx4d.js`):**
  - แผนที่ห้อง `16×12` สไตล์ Stardew Valley 2.5D (ผนังด้านบนมีหน้าต่าง + พื้นปูลาย + ประตูทางเข้า + Y-Depth Sorting เดินอ้อมหน้า/หลังเฟอร์นิเจอร์ได้จริง!)
  - **รองรับครบ PC / มือถือ (แนวตั้ง-แนวนอน) / Tablet:** PC ใช้ `WASD` / ลูกศร / คลิกพื้นเดิน · มือถือ & Tablet มี **Bottom Control Bar** พร้อม **Virtual D-Pad/Joystick** + ปุ่ม `Interact` + แตะพื้นให้เดินอัตโนมัติ
  - **House HUD Bar ครบปุ่มหลัก:** `🎤 ไมค์`, `💬 แชท`, `🐰 สติ๊กเกอร์`, `🎮 ตั้งวงเกม`, `🛒 ร้านค้า`, `🔨 ตกแต่ง`, `🏡 บ้านเพื่อน`, และ **`🚪 ออกจากบ้าน`**
  - **4D Atmosphere:** แสงแดดเฉียงจากหน้าต่างตามเวลาจริง (เช้า/กลางวัน/เย็น/กลางคืน), ฝุ่นละอองวิบวับ, เสียงฝีเท้าตามชนิดพื้น
  - เมนูเข้า **`#/myroom`** บน Topbar/Drawer/Game Center

### ✅ Phase 4 — โหมดตกแต่งห้อง (Build Mode: ย้าย / หมุน / เปลี่ยนพื้น-ผนัง-หน้าต่าง)
- **Frontend (`frontend/js/views/room_builder.js`):**
  - ปุ่ม **`🔨 ตกแต่งห้อง`** (เฉพาะเจ้าของห้อง) → แสดงเส้น Grid บนพื้น + ไฮไลต์ช่องวางได้ (เขียว) / วางทับไม่ได้ (แดง)
  - กดเลือกเฟอร์นิเจอร์ → **ย้ายช่อง**, **🔄 หมุน 90° (4 ทิศ)**, **📦 เก็บเข้าคลัง** (ล็อกไม่ให้ลบตู้เสื้อผ้าหลัก)
  - แท็บสลับ **พื้น / ผนัง / หน้าต่าง** เห็นผลสดทันที + ปุ่ม **💾 บันทึกห้อง** ส่งเข้า `api.room_save_layout` พร้อมเสียง 4D SFX ตอนวางของ

### ✅ Phase 5 — ตู้เสื้อผ้าหลัก & Avatar Studio 2.5D (`room_avatar.js`)
- **ตัวละคร 2 โหมด:**
  - ค่าเริ่มต้นทุกคนเป็น **🐰 น้องกระต่าย SB** เดินดุ๊กดิ๊ก มีชื่อเล่น (`nick_th`) ลอยบนหัว
  - เดินไปกดที่ **🚪 ตู้เสื้อผ้าหลัก** ในห้อง → เปิด **Avatar Studio 3D/2.5D Preview**:
    - สลับร่าง `🐰 กระต่าย SB` ↔ `🧑 ตัวละครคน (ชาย / หญิง / Neutral)`
    - ปรับ **ความสูง (เตี้ย / ปกติ / สูง)**, **สีผิว & ใบหน้า**, **ทรงผม & สีผม**, **เสื้อ**, **กางเกง/กระโปรง**, **รองเท้า**, **หมวก/แว่น**
    - บันทึกแล้วเปลี่ยนร่างทันทีในห้องแบบ Real-time!

### ✅ Phase 6 — Real-time 15 คน/ห้อง, เสียงเคาะประตู, แชท+สติ๊กเกอร์กระต่าย, เปิดไมค์ & ตั้งวงเกมในบ้าน
- **Migration:** `112_my_room_realtime.sql` — `sbc.room_presence`, `sbc.room_chat`, `sbc.room_voice_signals` + RPC `room_sync`, `room_chat_send`, `room_game_create`, `room_leave`, `room_directory`
- **Return-Context Layer (`frontend/js/core/game_return.js`):**
  - แยกชั้นเส้นทางจบเกมชัดเจนไม่ชนของเดิม: เล่นจาก Game Center จบกลับ `#/games` · เล่นจากในบ้าน จบกลับเข้า **`#/myroom/<owner>`** หลังเดิมอัตโนมัติ!
- **Frontend (`frontend/js/views/room_sync.js`, `room_voice.js`):**
  - ซิงก์ตำแหน่ง/ทิศทาง/ชุดแต่งตัวของเพื่อนทุกคนในห้อง (สูงสุด **15 คน/ห้อง**) แบบ Seamless Real-time + Lerp ลื่น 60fps
  - **เสียงเคาะประตู "ก๊อกๆ!" (Web Audio Knock SFX)** + แอนิเมชันประตูเปิดและตัวละครเพื่อนเดินเข้ามาจากหน้าประตู
  - **แชทในห้อง + สติ๊กเกอร์ชุดเดียวกับแชทกระต่าย** (ส่งแล้วลอยเป็นฟองคำพูด/สติ๊กเกอร์ใหญ่เหนือหัวตัวละคร)
  - **🎤 เปิด/ปิดไมค์สดในบ้าน** (WebRTC P2P ฟรี คุยได้เฉพาะคนในบ้านเดียวกัน + วงแสงสีเขียวตอนพูด)
  - **🎮 ตั้งวงเกม & จอยเกมในบ้าน:** กดสร้างห้องเกม → ขึ้นกล่องชวนเล่นในบ้านให้เพื่อนเดินเข้ามาแตะเข้าร่วมได้ทันที + ขึ้นสถานะ **`🎮 กำลังเล่น...`** เมื่อมีคนกำลังอยู่ในแมตช์
  - **สมุดเยี่ยมบ้านเพื่อน (`🏡 บ้านเพื่อน`):** ค้นหาเพื่อน, เห็นบ้านที่เปิดอยู่ + จำนวนคน `👥 3/15`, กดเข้าเยี่ยมได้ทันที + ปุ่มกดไลก์บ้านเพื่อน

### ✅ Phase 7 — ร้านค้า SB House Shop, Admin Shop Console & Season Pass Reward Editor (ธนบัตรกระต่าย + ไอเทมแต่งบ้าน/แต่งตัว)
- **Frontend ร้านค้า (`frontend/js/views/room_shop.js`):**
  - ร้านค้าในหน้า My Room แยกหมวด: `🛋️ เฟอร์นิเจอร์`, `🪵 พื้น & ผนัง`, `🪟 หน้าต่าง`, `👕 แฟชั่นแต่งตัว`, `🌿 ของตกแต่ง`
  - แสดงยอด **💵 ธนบัตรกระต่าย** ชัดเจน, พรีวิวก่อนซื้อ, กดซื้อแล้วหักธนบัตรกระต่ายและเข้าคลังพร้อมวางแต่งห้อง/ใส่ในตู้เสื้อผ้าได้ทันที!
- **Admin Shop Console (`frontend/js/admin/myroom.js`):**
  - แอดมินจัดการสินค้าในร้านค้า (เพิ่ม/แก้ราคา/เปิด-ปิดไอเทม) + ดูสถิติเศรษฐกิจธนบัตรกระต่าย
- **Admin Season Pass Reward Editor (`113_season_pass_house_rewards.sql` + `frontend/js/admin/season.js`):**
  - ให้แอดมิน **แก้ไขของรางวัล SB Season Pass (Lv.1–100)** ได้อิสระจากหลังบ้าน รองรับประเภทรางวัลใหม่ครบ:
    1. **💵 ธนบัตรกระต่าย (`bucks`):** ตั้งจำนวนเงินธนบัตรกระต่ายที่จะแจกในแต่ละเลเวล (โอนเข้า `sbc.bunny_wallets` + บันทึก `bunny_ledger` ทันทีเมื่อพนักงานกดรับ)
    2. **🛋️ ไอเทมแต่งบ้าน & แฟชั่นแต่งตัว (`room_item`):** เลือกไอเทมจาก `sbc.room_catalog` มาแจกเป็นรางวัล Exclusive ประจำซีซั่น (เฟอร์นิเจอร์หายาก, พื้น/ผนัง/หน้าต่างพิเศษ, ชุดแต่งตัว/ทรงผม/หมวก) กดรับแล้วเข้า `sbc.room_inventory` ทันที!
    3. **คงของรางวัลเดิมครบ** (กรอบโปรไฟล์, ฉายา, ชื่อสี, แต้ม) พร้อมปุ่มพรีวิว/สลับเปิด-ปิดรายเลเวล

### ✅ Phase 8 — Polish 4D, Responsive มือถือแนวนอน/แนวตั้ง & Full Verification
- ทดสอบครบทุกอุปกรณ์ (PC, Tablet, มือถือแนวตั้ง/แนวนอน, iOS Safari)
- ปรับ Performance Canvas + Memory Cleanup ตอนเปลี่ยนหน้า (ไม่รั่ว timer/audio)
- เพิ่ม Interactive Furniture เล็กๆ (กดนั่งเก้าอี้/โซฟา, กดเปิด-ปิดไฟโคม, กดนอนเตียง)
- รัน `node scripts/check.mjs` + อัปเดต `v3_verify.sql`, `AI_HANDOFF_V3_2026_12.md`, `CHANGELOG.txt` พร้อม `PUSH.bat`

---

## 5. Checklist ความปลอดภัย & ความสมดุล (Anti-Abuse Rules)
1. **แยกกระเป๋าเงินเด็ดขาด:** `sbc.bunny_wallets` ห้ามแปลงเป็น `sbc.point_ledger` (แต้มบริษัท) โดยเด็ดขาด
2. **Server-Authoritative Reward:** การแจกธนบัตรกระต่ายหลังจบเกมคำนวณใน PostgreSQL (`sbc.grant_game_bucks`) เท่านั้น + มี `daily_cap` กันเปิดบอทปั๊ม
3. **15-Player Cap Enforced in DB:** `api.room_enter` นับจำนวนคนที่มี `seen_at > now() - interval '25 seconds'` ถ้าครบ 15 คนคืน `E_ROOM_FULL`
4. **Master Wardrobe Protected:** `api.room_save_layout` ตรวจสอบเสมอว่าต้องมี `furn_wardrobe_main` อย่างน้อย 1 ชิ้นในห้อง ห้ามลบหาย
