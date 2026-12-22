# 🏡 SB My Room (SB House 4D) — Live Progress & Agent Handoff Log (`logHouse.md`)

> **เอกสารติดตามสถานะงานแบบเรียลไทม์สำหรับทุก AI Agent**
> **พิมพ์เขียวฉบับเต็ม:** `_ai/MY_ROOM_BLUEPRINT.md` · **คู่มือระบบหลัก:** `_ai/AI_HANDOFF_V3_2026_12.md`
> **อัปเดตล่าสุด:** `2026-12-22 17:35` · **โดย:** `Antigravity`

---

## ⚡ กฎเหล็กสำหรับ AI Agent ทุกตัวที่เข้ามารับช่วงต่อ
1. **ก่อนลงมือเขียนโค้ด:** อ่านไฟล์นี้ (`_ai/logHouse.md`) + `_ai/MY_ROOM_BLUEPRINT.md` ก่อนเสมอ เพื่อดูว่าทำค้างไว้จุดไหน
2. **ระหว่างและหลังจบแต่ละงานย่อย:** **ต้องอัปเดตไฟล์นี้ทุกครั้ง** (อัปเดต `%` ของ Phase, ติ๊ก `[x]` งานย่อยที่เสร็จ, อัปเดต `Next Exact Action`, `Last Migration`, และเพิ่มบรรทัดในตาราง `Session Activity Log`) เพื่อกัน Token หมดกลางคัน
3. **ห้ามข้ามการตรวจสอบ:** ทุกครั้งที่แก้ JS/SQL ต้องรัน `node --check` + `node scripts/check.mjs` + เพิ่ม check ใน `backend/supabase/verify/v3_verify.sql` + บันทึก `_ai/CHANGELOG.txt`
4. **แยกชั้นเกมไม่ชนของเดิม:** เล่นจาก Game Center (`#/games`) จบกลับ `#/games` · เล่นจากในบ้าน (`#/myroom/<owner>`) จบกลับ `#/myroom/<owner>` ผ่าน `frontend/js/core/game_return.js`

---

## 📊 ภาพรวมความคืบหน้า (Overall Progress)

- **ความคืบหน้ารวมทั้งโปรเจกต์:** **`0%`** (`0 / 8 Phases เสร็จสมบูรณ์`)
- **Phase ปัจจุบัน:** **`Phase 1 — พร้อมเริ่มทำงาน (0%)`**
- **Migration ล่าสุดของโปรเจกต์:** `108_unified_game_invites.sql` *(Migration ถัดไปสำหรับ My Room Phase 1 คือ `109_bunny_bucks_economy.sql`)*
- **CHANGELOG ล่าสุด:** `#0252` *(รายการถัดไปคือ `#0253`)*
- **Next Exact Action (จุดที่ต้องทำต่อทันที):**
  > เริ่ม **Phase 1**: เจนภาพธนบัตรกระต่าย 3D (`frontend/img/room/bunny-bill.png`) ด้วย Nano Banana + สร้าง `backend/supabase/migrations/109_bunny_bucks_economy.sql` (`sbc.bunny_wallets`, `sbc.bunny_ledger`, `sbc.bunny_game_rates`, `sbc.grant_game_bucks`, `api.bucks_wallet`, `api.adm_bucks_*`)

| Phase | ชื่อเฟส | สถานะ | ความคืบหน้า | Migration |
|---|---|---|---:|---|
| **Phase 1** | เศรษฐกิจธนบัตรกระต่าย 💵 + เชื่อม 4 เกม + Admin Rate Console | ⏳ รอเริ่ม | `0%` | `109_bunny_bucks_economy.sql` |
| **Phase 2** | Nano Banana Asset Pack & แคตตาล็อกร้านค้า (40+ ไอเทม) | ⬜ ยังไม่เริ่ม | `0%` | `110_my_room_catalog.sql` |
| **Phase 3** | ห้อง My Room `16×12` 2.5D/4D + Cross-Device Controls & House HUD | ⬜ ยังไม่เริ่ม | `0%` | `111_my_room_core.sql` |
| **Phase 4** | โหมดตกแต่งห้อง (Build Mode: ย้าย / หมุน / พื้น-ผนัง-หน้าต่าง) | ⬜ ยังไม่เริ่ม | `0%` | — |
| **Phase 5** | ตู้เสื้อผ้าหลัก & Avatar Studio 8 ส่วน (กระต่าย ↔ คน + สูง/เตี้ย) | ⬜ ยังไม่เริ่ม | `0%` | — |
| **Phase 6** | Real-time 15 คน + เสียงเคาะประตู + สติ๊กเกอร์ + ไมค์ + จอยเกมในบ้าน | ⬜ ยังไม่เริ่ม | `0%` | `112_my_room_realtime.sql` |
| **Phase 7** | ร้านค้า SB House Shop (ซื้อด้วยธนบัตรกระต่าย) + Admin Shop Console | ⬜ ยังไม่เริ่ม | `0%` | — |
| **Phase 8** | Polish 4D, Interactive Furniture, Mobile UX & Full Verification | ⬜ ยังไม่เริ่ม | `0%` | — |

---

## 📋 เช็กลิสต์ละเอียดราย Phase (อัปเดต `[x]` + `%` ทุกครั้งที่ทำ)

### Phase 1 — เศรษฐกิจธนบัตรกระต่าย 💵 & Admin Rate Console (`0%`)
- [ ] `1.1` เจนภาพธนบัตรกระต่าย 3D (`frontend/img/room/bunny-bill.png`) ด้วย Nano Banana
- [ ] `1.2` สร้าง `backend/supabase/migrations/109_bunny_bucks_economy.sql` (`sbc.bunny_wallets`, `sbc.bunny_ledger`, `sbc.bunny_game_rates`, Event Types `BUCKS_EARN`/`BUCKS_SPEND`/`BUCKS_ADMIN`, `sbc.grant_game_bucks`, `api.bucks_wallet`, `api.adm_bucks_*`)
- [ ] `1.3` เชื่อมการจ่ายธนบัตรกระต่ายตอนจบเกมทั้ง 4 เกม (`uno`, `golf`, `labmystery`, `carrot`) + ป๊อปอัป/แบนเนอร์รับเงิน & Win Streak
- [ ] `1.4` แสดงยอดธนบัตรกระต่าย 💵 บนหน้า Game Center (`frontend/js/views/games.js`)
- [ ] `1.5` เพิ่มแท็บ **"💵 เศรษฐกิจเกม & ธนบัตรกระต่าย"** ในฝั่งแอดมิน (`frontend/js/admin/games.js`) ปรับเรทเงินชนะ/เล่น/Streak/Daily Cap ได้ทุกเกม + แจกโบนัส
- [ ] `1.6` อัปเดต `v3_verify.sql`, `_ai/CHANGELOG.txt`, รัน `node scripts/check.mjs` ผ่าน 100%

### Phase 2 — Nano Banana Asset Pack & แคตตาล็อกร้านค้า (`0%`)
- [ ] `2.1` เจนภาพปก My House + เฟอร์นิเจอร์ชิ้นเอกสไตล์ Cozy Stardew ลง `frontend/img/room/`
- [ ] `2.2` สร้าง `backend/supabase/migrations/110_my_room_catalog.sql` (`sbc.room_catalog`, `sbc.room_inventory`, Starter Pack ฟรี, 40+ รายการ)
- [ ] `2.3` อัปเดต `v3_verify.sql`, `_ai/CHANGELOG.txt`, รัน `node scripts/check.mjs` ผ่าน 100%

### Phase 3 — ห้อง My Room 2.5D/4D, Cross-Device Controls & House HUD (`0%`)
- [ ] `3.1` สร้าง `backend/supabase/migrations/111_my_room_core.sql` (`sbc.my_rooms`, `sbc.room_placements`, `sbc.room_avatars`, `api.room_enter`, `api.room_save_layout`, `api.room_avatar_save`)
- [ ] `3.2` สร้าง `frontend/js/views/myroom.js`, `room_engine.js`, `room_fx4d.js` (Grid `16×12`, Y-Depth Sorting, แสงแดดตามเวลาจริง, เสียงฝีเท้า)
- [ ] `3.3` สร้าง Cross-Device Controls (PC `WASD`/คลิกพื้น + มือถือ/Tablet Bottom Control Bar + Virtual Joystick + House HUD ปุ่ม 🎤/💬/🐰/🎮/🚪)
- [ ] `3.4` เพิ่ม Route `#/myroom` ใน `app.js` + เมนูทางเข้า + รัน `node scripts/check.mjs`

### Phase 4 — โหมดตกแต่งห้อง Build Mode (`0%`)
- [ ] `4.1` สร้าง `frontend/js/views/room_builder.js` (โหมด Grid เขียว/แดง, ย้ายช่อง, หมุน 4 ทิศ, เก็บเข้าคลัง, ล็อกตู้เสื้อผ้าหลักห้ามลบ)
- [ ] `4.2` สลับพื้น / ผนัง / หน้าต่างแบบสด + บันทึกผ่าน `api.room_save_layout` + เสียง 4D SFX
- [ ] `4.3` อัปเดต `_ai/CHANGELOG.txt` + รัน `node scripts/check.mjs`

### Phase 5 — ตู้เสื้อผ้าหลัก & Avatar Studio (`0%`)
- [ ] `5.1` สร้าง `frontend/js/views/room_avatar.js` (Layered Paper-Doll Canvas 2.5D: น้องกระต่าย SB ↔ ตัวละครคน 8 ส่วน + ปรับความสูง เตี้ย/ปกติ/สูง + ชื่อเล่น `nick_th` บนหัว)
- [ ] `5.2` เชื่อมการเดินไปกด **ตู้เสื้อผ้าหลัก** เพื่อเปิด Avatar Studio + บันทึกผ่าน `api.room_avatar_save`
- [ ] `5.3` อัปเดต `_ai/CHANGELOG.txt` + รัน `node scripts/check.mjs`

### Phase 6 — Real-time 15 คน, เสียงเคาะประตู, สติ๊กเกอร์, ไมค์ & จอยเกมในบ้าน (`0%`)
- [ ] `6.1` สร้าง `backend/supabase/migrations/112_my_room_realtime.sql` (`room_presence`, `room_chat`, `room_voice_signals`, `room_sync`, `room_chat_send`, `room_game_create`, `room_leave`, `room_directory`)
- [ ] `6.2` สร้าง Return-Context Layer `frontend/js/core/game_return.js` และเชื่อม 4 เกม (จาก Game Center กลับ `#/games` · จากในบ้านกลับ `#/myroom/<owner>`)
- [ ] `6.3` สร้าง `room_sync.js` (15 คน Lerp 60fps + เสียงเคาะประตู "ก๊อกๆ!" + ฟองคำพูดแชท + สติ๊กเกอร์ชุดเดียวกับแชทกระต่าย + กล่องจอยเกมในบ้าน + Badge `🎮 กำลังเล่น`)
- [ ] `6.4` สร้าง `room_voice.js` (เปิด/ปิดไมค์ WebRTC P2P ฟรีในบ้าน + วงแสงตอนพูด) + สมุดเยี่ยมบ้านเพื่อน (`🏡 บ้านเพื่อน`)
- [ ] `6.5` อัปเดต `v3_verify.sql`, `_ai/CHANGELOG.txt`, รัน `node scripts/check.mjs` ผ่าน 100%

### Phase 7 — ร้านค้า SB House Shop & Admin Shop Console (`0%`)
- [ ] `7.1` สร้าง `frontend/js/views/room_shop.js` (ซื้อเฟอร์นิเจอร์/พื้น/ผนัง/หน้าต่าง/แฟชั่นด้วยธนบัตรกระต่าย 💵 เท่านั้น)
- [ ] `7.2` สร้าง `frontend/js/admin/myroom.js` (แอดมินเพิ่ม/แก้ไข/เปิด-ปิดสินค้าและราคา + ดูสถิติเศรษฐกิจ)
- [ ] `7.3` อัปเดต `_ai/CHANGELOG.txt` + รัน `node scripts/check.mjs`

### Phase 8 — Polish 4D, Interactive Furniture & Full Verification (`0%`)
- [ ] `8.1` เพิ่ม Interactive Furniture (กดนั่งเก้าอี้/โซฟา, กดเปิด-ปิดไฟโคม, กดนอนเตียง)
- [ ] `8.2` ทดสอบ Responsive ครบ PC / Tablet / มือถือแนวตั้ง-แนวนอน + Memory Cleanup
- [ ] `8.3` รัน `node scripts/check.mjs` ผ่าน 100% + อัปเดต `AI_HANDOFF_V3_2026_12.md` & `README.md` พร้อม `PUSH.bat`

---

## 📝 Session Activity Log (บันทึกทุกครั้งที่มีการอัปเดต)
| วันเวลา | Agent / Model | Phase | ความคืบหน้า | สรุปสิ่งที่ทำ & ไฟล์ที่สร้าง/แก้ |
|---|---|---|---:|---|
| `2026-12-22 17:35` | Antigravity | Blueprint | `0%` | ออกแบบพิมพ์เขียว `_ai/MY_ROOM_BLUEPRINT.md` ครบ 8 Phases + สร้างไฟล์ติดตามงาน `_ai/logHouse.md` พร้อมเริ่ม Phase 1 |
