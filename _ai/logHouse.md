# 🏡 SB My Room (SB House 4D) — Live Progress & Agent Handoff Log (`logHouse.md`)

> **เอกสารติดตามสถานะงานแบบเรียลไทม์สำหรับทุก AI Agent**
> **พิมพ์เขียวฉบับเต็ม:** `_ai/MY_ROOM_BLUEPRINT.md` · **คู่มือระบบหลัก:** `_ai/AI_HANDOFF_V3_2026_12.md`
> **อัปเดตล่าสุด:** `2026-12-23 17:55` (ตรวจรับก่อน go live ✅) · **โดย:** `Claude`

---

## ⚡ กฎเหล็กสำหรับ AI Agent ทุกตัวที่เข้ามารับช่วงต่อ
1. **ก่อนลงมือเขียนโค้ด:** อ่านไฟล์นี้ (`_ai/logHouse.md`) + `_ai/MY_ROOM_BLUEPRINT.md` ก่อนเสมอ เพื่อดูว่าทำค้างไว้จุดไหน
2. **ระหว่างและหลังจบแต่ละงานย่อย:** **ต้องอัปเดตไฟล์นี้ทุกครั้ง** (อัปเดต `%` ของ Phase, ติ๊ก `[x]` งานย่อยที่เสร็จ, อัปเดต `Next Exact Action`, `Last Migration`, และเพิ่มบรรทัดในตาราง `Session Activity Log`) เพื่อกัน Token หมดกลางคัน
3. **ห้ามข้ามการตรวจสอบ:** ทุกครั้งที่แก้ JS/SQL ต้องรัน `node --check` + `node scripts/check.mjs` + เพิ่ม check ใน `backend/supabase/verify/v3_verify.sql` + บันทึก `_ai/CHANGELOG.txt`
4. **แยกชั้นเกมไม่ชนของเดิม:** เล่นจาก Game Center (`#/games`) จบกลับ `#/games` · เล่นจากในบ้าน (`#/myroom/<owner>`) จบกลับ `#/myroom/<owner>` ผ่าน `frontend/js/core/game_return.js`

---

## 📊 ภาพรวมความคืบหน้า (Overall Progress)

- **ความคืบหน้ารวมทั้งโปรเจกต์:** **`100%`** (`8 / 8 Phases เสร็จสมบูรณ์ 🎉`)
- **Phase ปัจจุบัน:** **`ALL PHASES COMPLETED (100% ✅)`** — พร้อมรัน `PUSH.bat` ขึ้นใช้งานจริง!
- **Migration ล่าสุดของโปรเจกต์:** `120_my_room_actions.sql` (ท่าคู่กับเพื่อน · ผู้ใช้ต้องรันเอง 117 → 118 → 119 → 120 ตามลำดับ)
- **CHANGELOG ล่าสุด:** `#0291` *(รายการถัดไปคือ `#0292` · #0278–#0280 = PUSH ของผู้ใช้)*
- **Next Exact Action:**
  > 🚧 **กำลังทำ Upgrade Pack D (แฟชั่น + ร้านค้าใหญ่ · 8 Phase)** — D1 (`#0281`) · D2–D3 (`#0282`) · D4–D5 + D7 ฝั่งเซิร์ฟเวอร์ (`#0283`) · D6 (`#0284`) · D7–D8 (`#0285`) เสร็จ ✅ **Pack D ครบ 8 เฟส** · ผู้ใช้รัน 117 → 118 → 119 แล้ว PUSH · คิว E: ผู้ใช้สั่งทำตามลำดับ E3 ✅ (`#0286`) → E2 ✅ (`#0287`) → E1 ✅ (`#0288`) → E4 ✅ (`#0289`) · **คิว E ครบ** — รอผู้ใช้รัน 117–120 + PUSH แล้วทดสอบบนเครื่องจริง  ช่วงเวลาเช้า/กลางวัน/เย็น/มืด → E4 Action กับเพื่อน · ดูหัวข้อ Upgrade Pack D ด้านล่าง

| Phase | ชื่อเฟส | สถานะ | ความคืบหน้า | Migration |
|---|---|---|---:|---|
| **Phase 1** | เศรษฐกิจธนบัตรกระต่าย 💵 + เชื่อม 4 เกม + Admin Rate Console | ✅ เสร็จแล้ว | `100%` | `109_bunny_bucks_economy.sql` |
| **Phase 2** | Nano Banana Asset Pack & แคตตาล็อกร้านค้า (40+ ไอเทม) | ✅ เสร็จแล้ว | `100%` | `110_my_room_catalog.sql` |
| **Phase 3** | ห้อง My Room ใหญ่ `24×16` 4D/5D + 360° + Zoom + Controls & HUD | ✅ เสร็จแล้ว | `100%` | `111_my_room_core.sql` |
| **Phase 4** | โหมดตกแต่งห้อง (Build Mode: ย้าย / หมุน / พื้น-ผนัง-หน้าต่าง) | ✅ เสร็จแล้ว | `100%` | — |
| **Phase 5** | ตู้เสื้อผ้าหลัก & Avatar Studio 8 ส่วน (กระต่าย ↔ คน + สูง/เตี้ย) | ✅ เสร็จแล้ว | `100%` | — |
| **Phase 6** | Real-time 15 คน + เสียงเคาะประตู + สติ๊กเกอร์ + ไมค์ + จอยเกมในบ้าน | ✅ เสร็จแล้ว | `100%` | `112_my_room_realtime.sql` |
| **Phase 7** | ร้านค้า SB House Shop + Admin Shop & Season Pass Reward Editor (💵/ไอเทม) | ✅ เสร็จแล้ว | `100%` | `113_season_pass_house_rewards.sql` |
| **Phase 8** | Polish 4D, Interactive Furniture, Mobile UX & Full Verification | ✅ เสร็จแล้ว | `100%` | — |

---

## 📋 เช็กลิสต์ละเอียดราย Phase (อัปเดต `[x]` + `%` ทุกครั้งที่ทำ)

### Phase 1 — เศรษฐกิจธนบัตรกระต่าย 💵 & Admin Rate Console (`100%` ✅)
- [x] `1.1` สร้างภาพธนบัตรกระต่าย SB (`frontend/img/room/bunny-bill.svg` — Nano Banana 503 ชั่วคราว ใช้ SVG 3D คุณภาพสูงแทนและอัปเกรดเป็น PNG ได้ภายหลัง)
- [x] `1.2` สร้าง `backend/supabase/migrations/109_bunny_bucks_economy.sql` (`sbc.bunny_wallets`, `sbc.bunny_ledger`, `sbc.bunny_game_rates`, Event Types `BUCKS_EARN`/`BUCKS_SPEND`/`BUCKS_ADMIN`, `sbc.grant_game_bucks`, Auto-Trigger จบเกมครบ 4 เกม, `api.bucks_wallet`, `api.bucks_game_reward`, `api.adm_bucks_*`)
- [x] `1.3` เชื่อมการจ่ายธนบัตรกระต่ายตอนจบเกมทั้ง 4 เกม (`uno_table.js`, `golf.js`, `lab_engine.js`, `carrot.js`) + ป๊อปอัป/Toast รับเงิน & Win Streak (`frontend/js/core/bucks.js`)
- [x] `1.4` แสดงชิปกระเป๋าธนบัตรกระต่าย 💵 + โมดอลดูยอด/เรท/ประวัติบนหน้า Game Center (`frontend/js/views/games.js`)
- [x] `1.5` เพิ่มการ์ด **"💵 เศรษฐกิจเกม & ธนบัตรกระต่าย"** ในฝั่งแอดมิน (`frontend/js/admin/games.js`) ปรับเรทเงินชนะ/เล่น/Streak/Daily Cap ได้ทุกเกม + ปุ่มแจก/ปรับธนบัตรกระต่ายให้พนักงาน
- [x] `1.6` อัปเดต `v3_verify.sql` (`my_room_phase1_109`, 105 checks), `_ai/CHANGELOG.txt` (`#0254`), รัน `node scripts/check.mjs` ผ่าน 100%

### Phase 2 — Nano Banana Asset Pack & แคตตาล็อกร้านค้า (`100%` ✅)
- [x] `2.1` เจนภาพปก My House 3D ด้วย Nano Banana (`frontend/img/room/myhouse-hero-3d.jpg`) + สร้าง Cozy Stardew 2.5D/4D Tile & Furniture Renderer (`frontend/js/core/room_art.js` รองรับพื้น 6 ลาย ผนัง 6 ลาย หน้าต่าง 4 แบบ เฟอร์นิเจอร์/พรม/ของแต่ง 28+ ชนิดพร้อมหมุน 4 ทิศ)
- [x] `2.2` สร้าง `backend/supabase/migrations/110_my_room_catalog.sql` (`sbc.room_catalog` 58 รายการ, `sbc.room_inventory`, Starter Pack ฟรีพร้อมตู้เสื้อผ้าหลัก `protected=true`, `api.room_shop_list`, `api.room_shop_buy`, `api.adm_room_item_save`)
- [x] `2.3` อัปเดต `v3_verify.sql` (`my_room_phase2_110`, 106 checks), `_ai/CHANGELOG.txt` (`#0255`), รัน `node scripts/check.mjs` ผ่าน 100%

### Phase 3 — ห้อง My Room ใหญ่ 24×16 4D/5D + 360° + Zoom, Cross-Device Controls & House HUD (`100%` ✅)
- [x] `3.1` สร้าง `backend/supabase/migrations/111_my_room_core.sql` (`sbc.my_rooms` 24×16, `sbc.room_placements`, `sbc.room_avatars`, `api.room_enter`, `api.room_save_layout`, `api.room_avatar_save`)
- [x] `3.2` สร้าง `frontend/js/views/room_engine.js` (Grid 24×16, Zoom In/Out 0.55×–2.2×, หมุนมุมกล้อง 360°, โหมดเอียง 5D Diorama, Billboard น้องกระต่ายตั้งตรง, ลำแสงแดดตามเวลาจริง + ฝุ่นละออง + เสียงฝีเท้า Web Audio)
- [x] `3.3` สร้าง `frontend/js/views/myroom.js` + CSS (Cross-Device PC `WASD`/คลิกพื้น/ล้อเมาส์/คลิกขวาหมุน + มือถือ/Tablet Virtual Joystick + Pinch/Twist 2 นิ้ว + Camera 360° Pod + House HUD ครบปุ่ม 🎤/💬/🐰/🎮/🔨/🛒/🏡/🚪)
- [x] `3.4` เพิ่ม Route `#/myroom` ใน `app.js` + เมนู & ปุ่มทางเข้าบน Game Center (`games.js`) + อัปเดต `v3_verify.sql` (107 checks) & รัน `node scripts/check.mjs` ผ่าน 100%

### Phase 4 — โหมดตกแต่งห้อง Build Mode (`100%` ✅)
- [x] `4.1` สร้าง `frontend/js/views/room_builder.js` + อัปเกรด `room_engine.js` (โหมด Grid เขียว/แดง, ย้ายช่อง, หมุน 4 ทิศ, เก็บเข้าคลัง, ล็อกตู้เสื้อผ้าหลักห้ามลบ)
- [x] `4.2` สลับพื้น / ผนัง / หน้าต่าง / ชื่อบ้าน / เปิด-ปิดรับแขก แบบสด + บันทึกผ่าน `api.room_save_layout` + เสียง 4D SFX
- [x] `4.3` อัปเดต `_ai/CHANGELOG.txt` (`#0257`) + รัน `node scripts/check.mjs` ผ่าน 100%

### Phase 5 — ตู้เสื้อผ้าหลัก & Avatar Studio (`100%` ✅)
- [x] `5.1` สร้าง `frontend/js/views/room_avatar.js` (Layered Paper-Doll Canvas 2.5D: น้องกระต่าย SB ↔ ตัวละครคน 8 ส่วน + ปรับความสูง เตี้ย/ปกติ/สูง + ชื่อเล่น `nick_th` บนหัว + Live Animated Preview)
- [x] `5.2` เชื่อมการเดินไปกด **ตู้เสื้อผ้าหลัก** ใน `myroom.js` + `room_engine.js` เพื่อเปิด Avatar Studio + บันทึกผ่าน `api.room_avatar_save`
- [x] `5.3` อัปเดต `_ai/CHANGELOG.txt` (`#0258`) + รัน `node scripts/check.mjs` ผ่าน 100%

### Phase 6 — Real-time 15 คน, เสียงเคาะประตู, สติ๊กเกอร์, ไมค์ & จอยเกมในบ้าน (`100%` ✅)
- [x] `6.1` สร้าง `backend/supabase/migrations/112_my_room_realtime.sql` (`room_presence`, `room_chat`, `room_voice_signals`, `room_sync`, `room_chat_send`, `room_game_create`, `room_leave`, `room_directory`, `room_voice_send/poll`)
- [x] `6.2` สร้าง Return-Context Layer `frontend/js/core/game_return.js` และเชื่อม 4 เกม (จาก Game Center กลับ `#/games` · จากในบ้านกลับ `#/myroom/<owner>`)
- [x] `6.3` สร้าง `room_sync.js` + อัปเกรด `room_engine.js` (15 คน Lerp 60fps + เสียงเคาะประตู "ก๊อกๆ!" + ฟองคำพูดแชท + สติ๊กเกอร์ชุดเดียวกับแชทกระต่าย + กล่องจอยเกมในบ้าน + Badge `🎮 กำลังเล่น`)
- [x] `6.4` สร้าง `room_voice.js` (เปิด/ปิดไมค์ WebRTC P2P ฟรีในบ้าน + วงแสงตอนพูด) + สมุดเยี่ยมบ้านเพื่อน (`🏡 บ้านเพื่อน`)
- [x] `6.5` อัปเดต `v3_verify.sql` (`my_room_phase6_112`, 108 checks), `_ai/CHANGELOG.txt` (`#0259`), รัน `node scripts/check.mjs` ผ่าน 100%

### Phase 7 — ร้านค้า SB House Shop, Admin Shop & Season Pass Reward Editor (`100%` ✅)
- [x] `7.1` สร้าง `frontend/js/views/room_shop.js` + เชื่อมใน `myroom.js` (ซื้อเฟอร์นิเจอร์/พื้น/ผนัง/หน้าต่าง/พรม/ของแต่ง/แฟชั่นด้วยธนบัตรกระต่าย 💵 เท่านั้น)
- [x] `7.2` สร้าง `frontend/js/admin/myroom.js` + เมนูใน `admin.js` (แอดมินเพิ่ม/แก้ไข/เปิด-ปิดสินค้าและราคา My House)
- [x] `7.3` สร้าง `backend/supabase/migrations/113_season_pass_house_rewards.sql` + อัปเกรด `frontend/js/admin/season.js` แก้ไขของรางวัล SB Season Pass (Lv.1–100) ให้แจก **💵 ธนบัตรกระต่าย (`bucks`)** และ **🛋️ ไอเทมแต่งบ้าน/แต่งตัว (`room_item`)** ได้อิสระ (กดรับแล้วเข้า `bunny_wallets` / `room_inventory` ทันที)
- [x] `7.4` อัปเดต `v3_verify.sql` (`my_room_phase7_113`, 109 checks), `_ai/CHANGELOG.txt` (`#0260`) + รัน `node scripts/check.mjs` ผ่าน 100%

### Phase 8 — Polish 4D, Interactive Furniture & Full Verification (`100%` ✅)
- [x] `8.1` เพิ่ม Interactive Furniture (กดนั่งเก้าอี้/โซฟา `pose='sit'`, กดนอนเตียง `pose='sleep'` พร้อม `Zzz` ลอย, กดเปิด-ปิดไฟโคม/ทีวี) ใน `room_avatar.js`, `room_engine.js`, `myroom.js`
- [x] `8.2` เพิ่ม Responsive Mobile Landscape (`max-height: 500px`) & Tablet Compact HUD ใน `app.css` + Memory Cleanup ครบ
- [x] `8.3` รัน `node scripts/check.mjs` ผ่าน 100% + อัปเดต `AI_HANDOFF_V3_2026_12.md`, `README.md`, `CHANGELOG.txt` (`#0261`) พร้อม `PUSH.bat`

---

## 📝 Session Activity Log (บันทึกทุกครั้งที่มีการอัปเดต)
| วันเวลา | Agent / Model | Phase | ความคืบหน้า | สรุปสิ่งที่ทำ & ไฟล์ที่สร้าง/แก้ |
|---|---|---|---:|---|
| `2026-12-22 17:35` | Antigravity | Blueprint | `0%` | ออกแบบพิมพ์เขียว `_ai/MY_ROOM_BLUEPRINT.md` ครบ 8 Phases + สร้างไฟล์ติดตามงาน `_ai/logHouse.md` พร้อมเริ่ม Phase 1 |
| `2026-12-22 17:49` | Antigravity | Blueprint | `0%` | เพิ่มสเปก **Admin Season Pass Reward Editor (`113_season_pass_house_rewards.sql`)** ใน Phase 7 ให้แอดมินแก้ของรางวัล Lv.1–100 เพื่อแจก **💵 ธนบัตรกระต่าย** และ **🛋️ ไอเทมแต่งบ้าน/แต่งตัว** ได้อิสระ |
| `2026-12-22 18:35` | Antigravity | Phase 1 | `100%` | เสร็จสมบูรณ์ Phase 1 (`#0254`, `109_bunny_bucks_economy.sql`, `bunny-bill.svg`, `core/bucks.js`, Wallet UI บน Game Center, Auto-Trigger + Toast จบเกมครบ 4 เกม, Admin Rate Console ใน `admin/games.js`, `v3_verify.sql`) |
| `2026-12-22 18:56` | Antigravity | Phase 2 | `100%` | เสร็จสมบูรณ์ Phase 2 (`#0255`, Nano Banana `myhouse-hero-3d.jpg`, `core/room_art.js`, `110_my_room_catalog.sql` 58 รายการ + Starter Pack + Shop RPCs, `v3_verify.sql`) |
| `2026-12-22 19:18` | Antigravity | Phase 3 | `100%` | เสร็จสมบูรณ์ Phase 3 (`#0256`, `111_my_room_core.sql` ห้องใหญ่ 24×16, `room_engine.js` 4D/5D + 360° + Zoom + Pinch/Twist, `myroom.js` House HUD + Joystick, Route `#/myroom`, `v3_verify.sql`) |
| `2026-12-22 19:56` | Antigravity | Phase 4 | `100%` | เสร็จสมบูรณ์ Phase 4 (`#0257`, `room_builder.js` + Build Mode Grid เขียว/แดงใน `room_engine.js` ย้าย/หมุน 4 ทิศ/เก็บเข้าคลัง/ล็อกตู้หลัก/สลับพื้น-ผนัง-หน้าต่างสด + บันทึก `room_save_layout`) |
| `2026-12-22 20:06` | Antigravity | Phase 5 | `100%` | เสร็จสมบูรณ์ Phase 5 (`#0258`, `room_avatar.js` Layered 2.5D น้องกระต่าย ↔ คน 8 ส่วน + สูง/เตี้ย + Live Preview Studio เชื่อมตู้เสื้อผ้าหลัก) |
| `2026-12-22 20:16` | Antigravity | Phase 6 | `100%` | เสร็จสมบูรณ์ Phase 6 (`#0259`, `112_my_room_realtime.sql`, `core/game_return.js`, `room_voice.js`, `room_sync.js`, Real-time 15 คน + ก๊อกๆ + แชท/สติ๊กเกอร์ + ไมค์ + จอยเกมในบ้าน + สมุดเยี่ยมบ้านเพื่อน) |
| `2026-12-22 20:34` | Antigravity | Phase 7 | `100%` | เสร็จสมบูรณ์ Phase 7 (`#0260`, `113_season_pass_house_rewards.sql`, `room_shop.js`, `admin/myroom.js`, `admin/season.js` Reward Editor แจก 💵 & ไอเทมแต่งบ้าน/แต่งตัวใน Season Pass) |
| `2026-12-22 20:40` | Antigravity | Phase 8 | `100%` | ปิดจ๊อบ 100% ทั้ง 8 Phases! (`#0261`, Interactive Sit/Sleep/Lamp/TV, Mobile Landscape HUD Polish, อัปเดต `AI_HANDOFF_V3_2026_12.md` & `README.md`, `check.mjs` ผ่าน 100%) |
| `2026-12-22 21:08` | Antigravity | Detail Pack | `100%` | เจาะลึก Detail Pack (`#0262`, `114_my_room_detail_pack.sql`, 170+ รายการ, Avatar 20+ ส่วน + บุคลิกภาพ 12 แบบ, พื้น/ผนัง/หน้าต่าง/เฟอร์นิเจอร์ 80+ แบบ, ร้านค้า 2 โซน+หมวดย่อยละเอียด) |
| `2026-12-23 10:45` | Claude | 3D-1 | `20%` | วาง three.js r188 self-hosted (`frontend/js/vendor/three.module.min.js` + `GLTFLoader.js`) + `.glb` 140 โมเดล + `manifest.json` + ใบอนุญาต CC0 → `frontend/models/room/` · ทดสอบใต้ CSP จริงโหลดครบ 140/140 (`#0269`) |
| `2026-12-23 11:05` | Claude | เปลี่ยนแผน | `20%` | ผู้ใช้สั่งเลิกใช้ Kenney ทั้งหมด: ถอด Kenney sprite layer ออกจาก `room_art.js` (ห้อง 2.5D ใช้ภาพวาดเอง 80+ ชนิดครบ ทดสอบวาดทุกชนิดไม่มี error) + แก้คอมเมนต์ `room_avatar.js` + ลบบรรทัด kenney ใน `.gitignore` · ไฟล์/โฟลเดอร์ Kenney ให้ผู้ใช้ลบเอง · 3D-2 เปลี่ยนเป็นโมเดลวาดเองด้วยโค้ด three.js (`#0270`) |
| `2026-12-23 11:45` | Claude | 3D Phase 1 | `100%` | กลับมาใช้โมเดล Kenney 3D (3D-1) เป็นหลักตามผู้ใช้สั่ง · ทะเบียนโมเดล `core/room_models.js` (82 แบบ + จุดนั่ง/นอน/ใช้งาน + ช่องย้อมสี) · `core/room3d_assets.js` (โหลด/ประกอบ/ย้อมสี Lambert ไม่เพิ่มเงา) · `core/room3d_preview.js` (รูปพรีวิว 3D) · ร้านค้า + แอดมินเลือกโมเดล/สีพร้อมพรีวิวสด · `115_my_room_3d_catalog.sql` ผูกสินค้าเดิม 53 + เพิ่มใหม่ 203 (เปิดขายทันที 135 · รอห้อง 3D 68) + ปลด 35 ชิ้นที่ไม่มีโมเดลพร้อมคืนเงินตามจ่ายจริง (`#0271`) |
| `2026-12-23 12:10` | Claude | 3D Phase 2 | `100%` | ห้อง 3D `views/room_engine_3d.js` (พื้น floorFull ลายตาม style · ผนัง wall/wallHalf + หน้าต่าง 3 บานหลัง/1 บานข้าง + ประตูหน้า · ซ่อนผนังด้านกล้อง · รวม mesh ตามวัสดุ ~60 draw call ทั้งห้อง · เรนเดอร์เมื่อภาพเปลี่ยน · หมุน/ซูม/2 นิ้ว · กล้องพอดีจอทุกมุม · จอแนวตั้งหมุนให้อัตโนมัติ · กราฟิก ⚡/⚖️/✨ + เลือกอัตโนมัติ · blob เงาใต้ของ · dispose ครบ) + หน้าต่างดู `views/room3d_view.js` + ปุ่ม 🧊 ใน `myroom.js` (หยุดวาด 2.5D ระหว่างเปิด · `room_engine.setPaused`) + CSS (`#0272`) |
| `2026-12-23 12:45` | Claude | 3D Phase 3 | `100%` | ตัวละคร 3D `core/room_char3d.js` (สร้างด้วยโค้ด low-poly เข้ากับ Kenney · กระต่าย/คน · รูปร่าง 3 · สูง/เตี้ย · ตา 11 คิ้ว 5 ปาก 7 แก้ม · ผม 14 เสื้อ 14 ล่าง 7 รองเท้า 7 หมวก 14 แว่น 6 คอ 7 หลัง 6 = ครบ 72 ชิ้นในร้าน ไม่ต้องปลด · บุคลิกภาพ 12: ท่า idle + ออร่า + อีโมจิลอย · ท่า ยืน/เดิน/นั่ง/นอน · ป้ายชื่อ · วงไมค์ · รวม mesh ต่อข้อต่อ) + ตุ๊กตากระต่าย (proc) + ตู้เสื้อผ้าพรีวิว 3D หมุนได้ + ตัวเราในบ้าน 3D + ปุ่มลองท่า + กล้องตามตัวละคร (`#0273`) |
| `2026-12-23 13:20` | Claude | 3D Phase 4 | `100%` | เดิน+ใช้ของ: `core/room3d_nav.js` (กริด · A* 8 ทิศห้ามตัดมุม · ลดจุดเลี้ยว · จุดใช้งานหมุนตาม rot · ช่องยืนก่อนใช้ที่ไปถึงได้จริง) + engine (state machine idle/walk/approach/enter/using/leave · จองที่นั่ง · คิวคำสั่งระหว่างลุก · ความสูงเบาะวัดจากผิวโมเดลจริง · ทีวีเปิด/ปิด+นั่งดูจากโซฟาที่หันหน้าเข้าจอ · โคมไฟ · เพลง · ใช้ของ 15 แบบพร้อมท่า/อีโมจิ · แตะเลือก · WASD ชนของไถลได้ · กล้องตามตัว) + `views/room3d_selftest.js` (797 กรณี ผ่าน 797 · ~2.5 วิ) (`#0275`) |
| `2026-12-23 14:05` | Claude | 3D Phase 5–6 | `100%` | P5 โหมดตกแต่ง 3D (กริด · กรอบเลือกเหลือง · เงาเขียว/แดงตามเมาส์ · ย้าย/หมุน/เก็บ · ของติดผนังแถวผนังหลัง · พรีวิว 3D ในแถบ) + P6 ห้อง My Room เป็น 3D เต็มตัว: `views/room3d_room.js` (API เดียวกับเอนจิน 2.5D ทุกฟังก์ชัน → HUD/ร้าน/15 คน/แชท/สติ๊กเกอร์/ไมค์/เคาะประตู/เกมในบ้าน/ตู้เสื้อผ้า ใช้ต่อได้) · sync ท่า/ที่นั่งผ่าน room_sync เดิม (pose `sit@gx,gy,i` ฯลฯ ไม่แก้ DB) · ฟองแชท 3D · ปุ่มกราฟิก ⚡⚖️✨ ในแผงกล้อง · `116_my_room_3d_launch.sql` เปิดขายของเฉพาะ 3D 68 ชิ้น · ห้อง 2.5D ไม่ถูกเรียกใช้แล้ว (`#0276`) |
| `2026-12-23 14:40` | Claude | 3D Phase 7 | `100%` | ความลื่น+ตรวจรับ: ตัวละครรวมทุกสีในข้อต่อเป็น mesh เดียว (vertex color) → ห้อง 15 คน 402 → 207 draw call · LOD คนเยอะซ่อนเอฟเฟกต์ตัวที่ไกล · ปรับกราฟิกลงอัตโนมัติเมื่อ fps < 32 ต่อเนื่อง 4 วิ · แก้หน่วยความจำรั่วใน myroom (listener ของ view ค้างทุกครั้งที่เข้าออก) → เข้า-ออก 12 รอบ heap คงที่ ~9 MB · ทดสอบอัตโนมัติ 797/797 ผ่าน (`#0277`) |
| `2026-12-23 15:45` | Claude | Pack D · D1 | `100%` | ⚙️ เมนูตั้งค่าบ้าน 3D (`views/room3d_settings.js` · ปุ่ม ⚙️ ตั้งค่า บนแถบบน): กราฟิก · ลดอัตโนมัติ · เงาใต้ของ · FPS · ป้ายชื่อ ทุกคน/คนอื่น/ตัวเอง/ไม่แสดง · เอฟเฟกต์ · ฟองแชท · กล้องตามตัว · จอยซ้าย/ขวา · เสียง · คืนค่าเริ่มต้น · แก้เตือน context lost ผิดตอนสลับกราฟิก (`#0281`) |
| `2026-12-23 16:40` | Claude | Pack D · D2–D3 | `100%` | 👗 ตัวละคร v2: ร่างแยกเพศ (หญิง อก/เอว/สะโพก · ชาย ไหล่/อกกล้าม) + สไลเดอร์ปั้นหุ่น 8 ค่า · เสื้อผ้ายืดตามหุ่น · รูปหน้า 5 · จมูก 5 · หูเอลฟ์ · ตา 21 · คิ้ว 8 · ปาก 11 · ขนตา/ไลเนอร์/แชโดว์/ลิป/บลัช/กระ/ไฝ/หนวดเครา · migration `117` (`extra jsonb`) (`#0282`) |
| `2026-12-23 17:20` | Claude | Pack D · D4–D5 (+D7 server) | `100%` | 💇 ผมประกอบชิ้น 240 ทรง + ไฮไลต์ · 👗 แฟชั่นใหม่ 269 ชิ้น (ลาย 8 แบบ · เดรส/ราตรี/กี่เพ้า · รองเท้า/หมวก/แว่น/คอ/ปีก · เครื่องสำอาง · ชุดเซ็ต 12) · ระดับหายาก 4 ขั้น + Limited ตัดสต็อกที่เซิร์ฟเวอร์ · ร้านค้า: ป้ายระดับ/กรอง/เรียงราคา/ลองใส่ 3D · migration `118` (`#0283`) |
| `2026-12-23 17:55` | Claude | Pack D · D6 | `100%` | 🏡 ของแต่งบ้าน 236 ชิ้น: พื้น 40 · ผนัง 40 · หน้าต่าง 15 · เฟอร์นิเจอร์สีใหม่ 80 · ชุดเซ็ตบ้าน 10 · ✨ ของเคลื่อนไหว/เรืองแสง 51 (ตู้ปลา เตาผิง พัดลม ดิสโก้ นาฬิกาเดินจริง ต้นคริสต์มาส ไฟ LED โคมลาวา โฮโลแกรม น้ำพุ ตู้เกม กาแล็กซี นีออน) · migration `119` (`#0284`) |
| `2026-12-23 18:20` | Claude | Pack D · D7–D8 | `100%` | 🛠️ แอดมิน: ระดับ · Limited · จำนวน/ขายแล้ว · วันเริ่ม-หมดเขต · เซ็ต · ปุ่มเปิด/ปิดขายด่วน · กรองระดับ/Limited/ขายหมด · 🧪 ทดสอบอัตโนมัติ 1,760/1,760 · แก้ 118 (จำนวนว่าง = ไม่จำกัด) · เอกสาร (`#0285`) ✅ Pack D ครบ |
| `2026-12-23 16:20` | Claude | คิว E · E3 | `100%` | ⌨️ WASD/ลูกศรใช้ได้แม้คีย์บอร์ดเป็นภาษาไทย (อ่าน e.code) · Shift = วิ่ง · สลับหน้าต่างแล้วปุ่มไม่ค้าง (`#0286`) |
| `2026-12-23 16:35` | Claude | คิว E · E2 | `100%` | 📱 มือถือแนวนอน: Android เต็มจอ+ล็อกแนวนอน · iPhone ขึ้นหน้าให้หมุนเครื่อง + หยุดวาดระหว่างแนวตั้ง · แนวนอนจอเตี้ยปุ่มไอคอน + safe area (`#0287`) |
| `2026-12-23 16:55` | Claude | คิว E · E1 | `100%` | 🌅 ช่วงเวลา เช้า/กลางวัน/เย็น/กลางคืน (ตามนาฬิกาหรือเลือกเอง) · นอกบ้าน: ฟ้า หญ้า ต้นไม้ รั้ว ดวงอาทิตย์/จันทร์ เมฆ ดาว หิ่งห้อย · แสงในบ้านเปลี่ยนตาม · ไม่หน่วง (`room3d_sky.js` · `#0288`) |
| `2026-12-23 17:30` | Claude | คิว E · E4 | `100%` | 🤝 ท่าคู่ 8 ท่า (โบกมือ ชนหมัด ไฮไฟว์ จับมือ กอด จูบ เต้นคู่ โค้ง) · แตะตัวเพื่อน → ขอ → อีกฝั่งรับภายใน 5 วิ → เดินเข้าหา เล่นท่าจนจบ (ล็อกการเดิน) · migration `120` ส่งผ่าน room_sync เดิม (`#0289`) |
| `2026-12-23 17:40` | Claude | แก้เล็ก | `100%` | ถอดปุ่ม 🎮 เล่นเกม ออกจากบ้าน (เกมทั้งหมดยังเล่นได้จากหน้าเกม) (`#0290`) |
| `2026-12-23 17:55` | Claude | ตรวจรับ go live | `100%` | DB ว่าง 112→120 + รันซ้ำผ่าน · v3_verify 115–120 ok · selftest 1,761/1,761 · ทุกหน้า My Room ไม่มี error · แก้: หน้าให้หมุนเครื่องเฉพาะมือถือ (ไม่บล็อก iPad) + กัน pointer capture error (`#0291`) · **พร้อม go live** |

---

## 🏗️ Upgrade Pack B — Kenney 3D House Structure + 3D-Shaded Avatar + Profile Visit (`100%` ✅)
- [x] ~~`B.1` ก๊อปปี้ Kenney 3D Structure Sprites~~ *(ถอดออกแล้ว #0270)* (`floorFull`, `wall`, `wallCorner`, `wallWindow`, `wallWindowSlide`, `wallDoorway`, `paneling` × 4 ทิศ = 28 ไฟล์) ลง `frontend/img/room/k/`
- [x] `B.2` เพิ่มปุ่ม **`🏡 เยี่ยมบ้าน / บ้านของฉัน`** (พร้อมไอคอน `img/ui/menu-myroom.jpg`) บนหน้าโปรไฟล์ (`frontend/js/views/profile.js`) กดแล้วพุ่งเข้า `#/myroom/<emp_id>`
- [x] `B.3` อัปเกรด `frontend/js/core/room_art.js` เพิ่มมิติ 3D Bevel พื้น, Wall Top Cap 3D กำแพง, และเงาตกกระทบ 3D ใต้หน้าต่างสไตล์ Kenney
- [x] `B.4` อัปเกรด `frontend/js/views/room_avatar.js` เพิ่ม Soft 3D Radial Shading & Glossy Highlights ทั้งร่างน้องกระต่ายและตัวละครคน (คงการแต่งตัว 20+ ส่วน + บุคลิกภาพ 12 แบบครบ)
- [x] `B.5` อัปเดต `_ai/CHANGELOG.txt` (`#0266`) + รัน `node --check` ผ่าน 100%


---

## 👗 Upgrade Pack D — แฟชั่นตัวละคร + ร้านค้าใหญ่ (8 Phase · `100%` ✅)
> **คำสั่งผู้ใช้ (2026-12-23 15:17/15:23):** เมนูตั้งค่า · ตัวละครแยกเพศชัด (หญิงมีอก/เอว/สะโพก ชายไหล่กว้าง) ปั้นหุ่นได้ · ทรงผมหลายร้อยแบบ · แต่งหน้า/แต่งตัวเยอะ · ขายเสื้อผ้าเหมือนของแต่งบ้าน · ของแต่งบ้าน/ผนัง/หน้าต่าง/พื้น/ชุด set เยอะ ๆ ราคา 5k–500k · 3D เคลื่อนไหว · เรืองแสง · limited เยอะ ๆ
> **ตัดสินใจ:** ราคาไม่ซีเรียส — แอดมิน/dev ปรับราคา เปิด-ปิดขาย แก้ไอเทมเองในหน้าแอดมิน · แถบปั้นหุ่น/รูปหน้าใช้ฟรี · ทรงผม/เครื่องสำอางพิเศษ/เสื้อผ้าต้องซื้อ · รันทั้ง 8 Phase ต่อเนื่อง บันทึกทุกเฟส
- [x] `D1` ⚙️ เมนูตั้งค่า (`#0281`)
- [x] `D2` (`#0282`) รูปร่างตัวละครใหม่แยกเพศ + แถบปั้นหุ่น (สูง · อก · เอว · สะโพก · ไหล่ · กล้าม · ขา · หัว) + migration 117 ช่อง `extra jsonb`
- [x] `D3` (`#0282`) หน้า + แต่งหน้า (รูปหน้า · จมูก · ตาเพิ่ม · ขนตา · สีปาก · อายแชโดว์ · อายไลเนอร์ · สีแก้ม · กระ/ไฝ · หนวดเครา · หูเอลฟ์)
- [x] `D4` (`#0283`) ทรงผมประกอบชิ้น (หน้าม้า × ความยาวหลัง × ทรงบน × ส่วนเสริม) + ไฮไลต์ 2 โทน → ขาย 200+ ทรง
- [x] `D5` (`#0283`) ร้านแฟชั่น: เสื้อ/กางเกง/กระโปรง/เดรส/รองเท้า/หมวก/แว่น/คอ/หลัง หลายลาย หลายสี + ชุด Set + ลองใส่ 3D ในร้าน
- [x] `D6` (`#0284`) ร้านของแต่งบ้าน: พื้น/ผนัง/หน้าต่างเพิ่ม · ชุดเฟอร์นิเจอร์ · ของเคลื่อนไหว (ตู้ปลา เตาผิง พัดลม ดิสโก้ นาฬิกา ต้นคริสต์มาส) · ของเรืองแสง (นีออน ไฟเส้น)
- [x] `D7` (`#0283` เซิร์ฟเวอร์ + `#0285` หน้าแอดมิน) ระดับหายาก Common/Rare/Epic/Legendary + Limited (จำนวน/เวลา ตัดสต็อกที่เซิร์ฟเวอร์) + แอดมินแก้ราคา/เปิดปิด/จำนวน/วันหมดเขต
- [x] `D8` (`#0285`) ทดสอบอัตโนมัติ 1,760/1,760 + เอกสาร (`MY_ROOM_3D_THREEJS_PLAN.md` หัวข้อ 11)

### 📌 คิวงานถัดไป หลังจบ Pack D (ผู้ใช้สั่ง 2026-12-23 15:43 · แก้ 16:01: ยกเลิกเกม pop-up · ทำตามลำดับ E3 → E2 → E1 → E4)
- [x] `E1` (`#0288`) ~~เล่นเกมในบ้านแบบ pop-up~~ (ยกเลิก) → **ช่วงเวลาเช้า/กลางวัน/เย็น/มืด** แสงในบ้าน + วิวนอกหน้าต่างเปลี่ยนตาม · ต้องไม่หน่วง
- [x] `E2` (`#0287`) มือถือ/ไอโฟน บังคับจอแนวนอนในบ้าน 3D (Android ล็อกจอ · iPhone หน้าให้หมุน)
- [x] `E3` (`#0286`) PC เดินด้วย WASD และปุ่มลูกศร (รองรับคีย์บอร์ดไทย · Shift วิ่ง)
- [x] `E4` (`#0289`) Action กับเพื่อน (กดที่ตัวเพื่อน → ชนหมัด/โบกมือ/กอด/จูบ/จับมือ ฯลฯ) · อีกฝั่งต้องกดรับภายใน 5 วิ (ไม่กด = หมดอายุ ต้องขอใหม่) · รับแล้วเล่นท่าคู่จนจบจึงเดินต่อได้

---

## 🧊 Upgrade Pack C — My Room 3D แท้ (Three.js + โมเดล Kenney 3D-1 ทั้งบ้าน · 7 Phase · `100%` ✅)
> **พิมพ์เขียวฉบับเต็ม:** `_ai/MY_ROOM_3D_THREEJS_PLAN.md` (v3 · 2026-12-23 11:45)
> **วิธีรับช่วงต่อ:** อ่าน `_ai/MY_ROOM_3D_THREEJS_PLAN.md` + ไฟล์นี้ แล้วทำ Phase ถัดไปที่ยังไม่ `[x]` **เมื่อผู้ใช้สั่งเท่านั้น**
> **ตัดสินใจล่าสุด (ผู้ใช้ 11:10):** ใช้โมเดล Kenney แบบภาพ 3D-1 เป็นหลัก ไม่เพิ่มเงาบนตัวของ · ของที่ไม่มีโมเดลตรงชนิด = ปิดขาย+คืนเงิน · ตัวละครสร้างด้วยโค้ดให้เข้าสไตล์ 3D-1 · ของแต่งตัวที่ทำ 3D ยาก = ปิดขาย+คืนเงิน · ลบห้อง 2.5D ทิ้งหลัง Phase 6 · กราฟิกปรับได้ ต้องลื่น fps สูง

- [x] `3D-1` three.js r188 self-hosted + `.glb` 140 โมเดล + `manifest.json` (`#0269`) — **ใช้ต่อ** (การถอดใน `#0270` ถูกยกเลิก)
- [x] `P1` **ทะเบียนโมเดล + สินค้าหลายสี** (`#0271` · `100%`)
  - [x] `P1.1` `frontend/js/core/room_models.js` — `M3D` 82 แบบ (ชิ้นส่วน · สเกล · ชิดหลัง · จุดนั่ง/นอน/ยืน + ทิศ · act 15 แบบ · ช่องย้อมสี 12 ช่อง) + `SURFACE`/`FLOOR_PATTERN`/`WALL_PATTERN` + `validateRegistry()` (ตรวจขนาดเทียบ footprint) — ไม่ import three
  - [x] `P1.2` `frontend/js/core/room3d_assets.js` — โหลด .glb ครั้งเดียว · clone แชร์ geometry · วัสดุ Lambert แชร์ตาม (ชื่อวัสดุ,สี) · `buildItem3D()` · `buildSurfacePreview()` · ไม่มี castShadow
  - [x] `P1.3` `frontend/js/core/room3d_preview.js` — WebGL context เดียว · คิวมีงานด่วน · เรนเดอร์เฉพาะรูปที่อยู่บนจอ (IntersectionObserver) · ปิด context เองเมื่อว่าง 45 วิ · fallback รูป 2D
  - [x] `P1.4` `115_my_room_3d_catalog.sql` — ผูก 53 สินค้าเดิม + พื้น/ผนัง/หน้าต่างทั้งหมด · เพิ่ม 203 (135 เปิดทันที · 68 `launch='3d'`) · ปลด 35 ชิ้น + คืนเงินตาม shop_buy จริง + เก็บสำเนาใน `sbc.room_refund_archive` · ledger kind `room_refund` · แอดมินบันทึก m3d/tint ได้ (ทดสอบบน Postgres 16 จำลอง: รัน 2 รอบ คืนเงินครั้งเดียว ยอดถูก)
  - [x] `P1.5` ร้านค้า (`views/room_shop.js`) แสดงพรีวิว 3D · แอดมิน (`admin/myroom.js`) คอลัมน์รูป 3D + สถานะโมเดล + ตัวกรอง + เลือกโมเดล/ย้อมสี/พรีวิวสด
- [x] `P2` **ห้อง 3D** (`#0272` · `100%`)
  - [x] `P2.1` `frontend/js/views/room_engine_3d.js` — `createRoom3D(container, data)` สร้าง canvas เอง · พื้น/ผนัง/หน้าต่าง/ประตูจากโมเดล + ย้อมสีตามแคตตาล็อก · เฟอร์นิเจอร์จาก `buildItem3D` วางตาม gx/gy/rot · รวม mesh ตามวัสดุ (ห้องตัวอย่าง 26 ชิ้น = ~60 draw call · 11k tris · สร้างเสร็จ ~0.15 วิ)
  - [x] `P2.2` กล้อง: หมุน 360° (ลาก/2 นิ้วบิด/Q E) · ก้ม-เงย · ซูม 0.55–2.4× (ล้อ/2 นิ้ว/+ −) · ระยะพอดีจอคำนวณจากมุมห้อง 8 จุด · จอแนวตั้งเริ่มที่มุมข้าง · ผนังที่หันเข้ากล้องซ่อนเอง
  - [x] `P2.3` กราฟิก 3 ระดับ (pixelRatio · antialias สร้าง renderer ใหม่ · blob เงา · แสงตามเวลาจริงเฉพาะ ✨) · ครั้งแรกวัด 90 เฟรมถ้าช้ากว่า ~38 fps ลดเป็น ⚡ เอง · จำค่าที่ผู้ใช้เลือก (`localStorage sbc.room3d.gfx`) · เรนเดอร์เฉพาะตอนภาพเปลี่ยน
  - [x] `P2.4` `frontend/js/views/room3d_view.js` หน้าต่างเต็มจอ + ปุ่ม 🧊 ดูแบบ 3D ใน `myroom.js` (dynamic import → three.js โหลดเฉพาะตอนกด) · ไม่รองรับ WebGL → แจ้งแล้วใช้ 2.5D ต่อ · context lost → แจ้ง · ปิดแล้ว dispose ทุกอย่าง
  - [x] `P2.5` ทดสอบใต้ CSP จริง: เดสก์ท็อป 1280×800 + มือถือ 390×780 (DPR 2) · พื้น 4 ลาย ผนัง 4 ลาย หน้าต่าง 3 แบบ · 4 มุมกล้อง · ไม่มี error
- [x] `P3` **ตัวละคร 3D** (`#0273` · `100%`)
  - [x] `P3.1` `frontend/js/core/room_char3d.js` — `createCharacter3D(av,{nick,isMe,fx})` → `object3d · setAvatar · setPose(idle/walk/sit/lie) · setMoving · setFacing · setMic · setFx · update(dt) · height · dispose` · โครง root→body→hips/legs · torso→arms/head/ears · แต่ละข้อต่อรวม mesh ตามวัสดุ (~25 draw call/ตัวรวมป้ายชื่อ)
  - [x] `P3.2` ของแต่งตัวครบทุกชิ้นในร้าน (ผม 14 · เสื้อ 14 · ล่าง 7 · รองเท้า 7 · หมวก 14 · แว่น 6 · คอ 7 · หลัง 6) + ใบหน้า (ตา 11 · คิ้ว 5 · ปาก 7 · แก้ม · จมูก/หนวดกระต่าย) → **ไม่ต้องปลดของแต่งตัว ไม่มีคืนเงิน**
  - [x] `P3.3` บุคลิกภาพ 12 แบบ: ท่า idle (bounce/hyper/sway/nod/breathe/float/shy) · ออร่าวงแหวน (สีรุ้งหมุนสำหรับ star) · หมอกม่วง spooky · อีโมจิลอย (ปิดในโหมด ⚡) · Zzz ตอนนอน
  - [x] `P3.4` `CHAR_SCALE = 1.25` (คนสูง ~0.75 · สะโพก ~0.24 = เบาะเก้าอี้ Kenney) · ท่านั่ง: วาง group ที่ความสูงเบาะ ตัวละครลดสะโพกลงเอง · ท่านอน: นอนหงาย หัวไป −z
  - [x] `P3.5` ตุ๊กตากระต่าย `decor_bunny_plush` (proc `bunnyPlush` ผ่าน `buildItem3D`) · ตู้เสื้อผ้า `room_avatar.js` พรีวิว 3D หมุน/ลากได้ (`createAvatarPreview3D`) สลับ 2D ได้ · เอนจิน `addCharacter/removeCharacter/getCharacter/setCharacterPos/setFocus` + เรนเดอร์ทุกเฟรมเมื่อมีตัวละคร · หน้าต่าง 3D แสดงตัวเรา + ปุ่มลองท่า
- [x] `P4` **เดินและใช้ของไม่บั๊ก** (`#0275` · `100%`)
  - [x] `P4.1` `frontend/js/core/room3d_nav.js` (ไม่มี three · ทดสอบใน Node ได้): `buildGrid` · `findPath` A* 8 ทิศห้ามตัดมุม · `smoothPath` · `nearestFree` · `anchorsOf` (จุดนั่ง/นอน/ยืนหมุนตาม rot) · `approachCell` (ก้าวออกจากของตามทิศหน้า ถ้าตันหาช่องรอบ ๆ ที่เดินไปถึงได้)
  - [x] `P4.2` engine: actors + state machine `idle → walk / approach → enter → using → leave → idle` · สั่งใหม่ระหว่างนั่ง = ลุกก่อนแล้วทำต่อ (คิว) · แตะของเดิมซ้ำ = ลุก · จองที่นั่ง (คืนทุกครั้งที่ลุก/ยกเลิก/ลบตัวละคร) · ความสูงเบาะ = ยิงเส้นลงหาผิวโมเดลจริง เลือกผิวที่ใกล้ค่าในทะเบียน (เตียง 2 ชั้นใช้ชั้นล่าง) · เปลี่ยนผังห้องแล้วตัวละครที่ทับของย้ายไปช่องว่างเอง
  - [x] `P4.3` act ครบ: นั่ง · นอน · ดูทีวี (เปิดจอแล้วไปนั่งที่ที่หันเข้าจอภายใน 4.5 หน่วย ถ้าไม่มียืนดู · แตะตอนเปิด = ปิด) · โคมไฟ (แสงเรือง) · เพลง (โน้ตลอย) · ทำอาหาร/ตู้เย็น/กาแฟ/ทำงาน/อ่าน/ล้างมือ/ซักผ้า/ตู้เสื้อผ้า (ยืนหันเข้าของ ท่า use + อีโมจิ) · อาบน้ำ (ยืนในฝักบัว) · แช่อ่าง (นอนในอ่าง)
  - [x] `P4.4` อินพุต: แตะ (ไม่ใช่ลาก) → `pickAt` เลือกของด้วยกล่องขอบเขต/พื้น · WASD/ลูกศรเดินตามมุมกล้อง ชนของแล้วไถลตามผนัง · กล้องตามตัวละครตามระดับซูม · หน้าต่าง 3D มีแถบสถานะ + ปุ่ม "ลุกขึ้น" + ปุ่ม 🎯 ตามตัว
  - [x] `P4.5` `frontend/js/views/room3d_selftest.js` (Shift+T ในหน้าต่าง 3D): ทุกชิ้นที่ใช้ได้ (รวมของรอห้อง 3D) × 4 ทิศ + จองที่นั่งเต็ม + ยกเลิกกลางทาง + ดูทีวีจากโซฟา → **797/797 ผ่าน** (รอบแรกเจอบั๊กคืนที่นั่งไม่ได้ แก้แล้ว)
- [x] `P5` **โหมดตกแต่ง 3D** (`#0276` · `100%`) — แตะของ = เลือก (กรอบเหลือง) · แตะพื้น = ย้าย · ปุ่มหมุน/เก็บ (ตู้หลักล็อก) · เงาวางเขียว/แดงตามเมาส์ · เส้นกริด · ของติดผนังวางได้เฉพาะแถวผนังหลัง (gy=0, rot 0) · พรมวางใต้ของได้ · ห้ามขวางประตู · เปลี่ยนพื้น/ผนัง/หน้าต่างเห็นทันที · บันทึกผ่าน `room_save_layout` เดิม · พรีวิว 3D ในแถบ (`room_builder.js`)
- [x] `P6` **เชื่อมระบบเดิม + ปลด 2.5D** (`#0276` · `100%`)
  - [x] `P6.1` `frontend/js/views/room3d_room.js` = `createRoomEngine3D()` ให้ API ชุดเดียวกับ `createRoomEngine` (2.5D) ครบ: กล้อง (setZoom/setAngle/toggleTilt5D→เอียง/มุมบน/resetCam/getCam) · setJoy · useFurniture/togglePlacementLit/standUp/isSeated · setMyAvatar/setMyMic · getMePos/setRemotePlayers/pushBubble/triggerDoorKnock · build mode ทั้งชุด · setPaused · destroy(purge)
  - [x] `P6.2` `myroom.js` ใช้ห้อง 3D เป็นหลัก (await · ตรวจ WebGL ถ้าไม่ได้แสดงคำแนะนำ) · ปุ่มกราฟิก ⚡⚖️✨ ในแผงกล้อง · ปุ่มโต้ตอบใช้ act จากทะเบียน · ตู้เสื้อผ้าเปิดเมื่อเดินถึง · Shift+T ทดสอบอัตโนมัติ
  - [x] `P6.3` ผู้เล่นอื่น: x,y เป็นพิกเซลแบบ 2.5D (TILE 44) · facing = องศา · pose = `idle|walk|sit@gx,gy,i|lie@gx,gy,i|stand@gx,gy,i|use@gx,gy|tv@gx,gy` → เห็นคนอื่นนั่ง/นอน/ใช้ของตรงที่จริง + จองที่นั่งกันนั่งทับ · ฟองแชท/สติ๊กเกอร์ 3D · วงไมค์ · ป้าย 🎮 ชวนเล่น · ไม่ต้องแก้ฐานข้อมูล
  - [x] `P6.4` `room_shop.js`/`room_builder.js` เลิก import `room_art.js` · `116_my_room_3d_launch.sql` เปิดขายของเฉพาะ 3D · ไฟล์ที่ไม่มีใครเรียกแล้ว (ผู้ใช้ลบเอง): `views/room_engine.js` · `core/room_art.js` · `views/room3d_view.js` · `img/room/k/`
- [x] `P7` **ความลื่น + ตรวจรับ** (`#0277` · `100%`)
  - [x] `P7.1` `room_char3d.js` `mergeVC`: ชิ้นทึบทุกสีในข้อต่อเดียว → 1 mesh (สีในจุดยอด · flat shading) · ตัวละคร 1 ตัว ~25 → ~12 draw call · ห้อง 15 คนรวมห้อง 402 → 207 draw call · 19k tris
  - [x] `P7.2` LOD: คน > 8 ตัวที่ห่างกล้อง > 9 หน่วยซ่อนอีโมจิลอย/ออร่า (`setFar`) · โหมด ⚡ ซ่อนทุกตัว
  - [x] `P7.3` ปรับกราฟิกลงอัตโนมัติ (✨→⚖️→⚡) เมื่อมีตัวละครและ fps < 32 ต่อเนื่อง 4 วิ · ห่างกันอย่างน้อย 20 วิ · แจ้งผู้ใช้ด้วย toast
  - [x] `P7.4` หน่วยความจำ: พบ listener คลิกของ `view` ใน `myroom.js` ไม่ถูกถอด (ค้างทั้งเอนจินทุกครั้งที่เข้าออก ~1 MB/รอบ) → ใช้ AbortController · เข้า-ออก 12 รอบ heap คงที่ 8.5–10 MB
  - [x] `P7.5` ตรวจรับ: ทดสอบอัตโนมัติ 797/797 · หน้า My Room จริง (mock API) โหมดเล่น/ตกแต่ง/15 คน ไม่มี error · node --check + สแกนแบบ check.mjs · ⚠ ค่า fps ทดสอบมาจาก GPU จำลอง (SwiftShader ~20 fps) — ต้องวัดบนมือถือ/คอมจริงหลัง PUSH

### 📌 บันทึกส่งต่อสำหรับ P3+ (จาก P1/P2)
- **พิกัด:** 1 หน่วย = 1 แผ่นพื้น Kenney · 1 ช่องในเกม = `CELL` = 0.5 · ห้อง 24×16 ช่อง = 12×8 หน่วย · `buildItem3D(item)` คืน group ในพิกัด footprint (x 0..W, z 0..D, ด้านหน้า +z) → เอนจินวางที่ `(gx*CELL, 0, gy*CELL)` แล้วหมุนรอบจุดกลาง footprint ตาม `rot`
- **วัสดุ:** ใช้ของกลางจาก `room3d_assets.js` ห้าม dispose วัสดุ/geometry ทีละชิ้น ใช้ `purgeAssets()` ตอนออกจากบ้าน
- **เงา:** ไม่ใช้ shadow map บนวัตถุ (ผู้ใช้ไม่ต้องการ) · ใช้ blob เงาจาง ๆ ใต้ของเฉพาะระดับ ⚖️/✨
- **ของ `launch='3d'`:** active=false ในฐานข้อมูล · เปิดขายใน P6 ด้วย migration ใหม่
- **P4 → P5:** `items[]` ต่อชิ้นมี box/anchors/overlay · หลังย้าย/หมุน/เก็บของให้เรียก `setPlacements()` (สร้างใหม่ทั้งชุด ~0.1–0.2 วิ) · `isCellFree` ใช้ตรวจวางได้ไหม · ตัวละครถูกย้ายพ้นของเองหลังเปลี่ยนผัง · P6 ต้อง sync `onActorState` (state/act/seat) ให้คนอื่นเห็น + จองที่นั่งฝั่งคนอื่น
- **P3 → P4 (เดิม):** ตำแหน่งตัวละคร = หน่วยห้อง (`gx*0.5`) · นั่ง: `setCharacterPos(id,x,z,facing,seatY)` + `setPose('sit')` · นอน: `setPose('lie')` (ตัวยาวไป −z จากจุดวาง) · กล้องตาม: `setFocus(x,z)` · ค่าจุดนั่งในทะเบียนต้องปรับเทียบ CHAR_SCALE 1.25
- **P2 → P3 (เดิม):** engine คืน `scene`, `camera`, `requestRender()` · ตัวละครต้องเรียก `requestRender()` ทุกเฟรมที่ขยับ (หรือเพิ่มโหมดเรนเดอร์ต่อเนื่อง) · ผนัง `walls.back/front/left/right` · การหมุนเฟอร์นิเจอร์ `rotation.y = -rot·90°` รอบกลาง footprint (ต้องเทียบกับ 2.5D ใน P5) · ตัวละครควรสูงราว 0.55–0.65 หน่วย (เก้าอี้ Kenney สูง 0.47)
