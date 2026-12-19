# 🕵️ Lab Mystery — พิมพ์เขียวเกมสายลับในห้องแล็บ (HOLD)

> **สถานะ:** ⏸️ **HOLD** (ผู้ใช้สั่งพักไว้ก่อน เพื่อไปอัปเกรด Game Hub / Game Center & Waiting Room แบบ 3D ก่อน — กลับมาเริ่ม `LM Phase 1` ได้ทันทีเมื่อผู้ใช้สั่ง)

## คอนเซปต์หลัก
- **แนวเกม:** Social Deduction สไตล์ Among Us × Meeting Cards ธีมห้องแล็บ SB Interlab (1–10 คน + เติมบอทอัจฉริยะได้)
- **บทบาท:** 🧪 นักวิจัย (Crewmate) · 🕵️ สายลับป่วนแล็บ (Saboteur: แช่แข็ง/ป่วนงาน, มุดท่อแอร์ Vent, ป่วนระบบ Sabotage) · 👻 โหมดผู้ชม (Ghost ทะลุกำแพงช่วยทำภารกิจ)
- **แผนที่ 7 ห้อง (2D Canvas + Fog of War):** โถงกลาง (ปุ่มฉุกเฉิน), R&D, QC, คลังวัตถุดิบ, IT Server, ห้องเก็บความเย็น, มุมกาแฟ (CCTV)
- **5 มินิเกมภารกิจ:** ต่อสายไฟ, ผสมสารสี, สแกน QC, ปรับอุณหภูมิ, เรียงขวดตัวอย่าง
- **Meeting Cards:** การ์ดข้อกล่าวหา/แก้ตัวแบบกดจิ้มไวสำหรับมือถือ + แชทสด + โหวต/Skip + ฉากเชิญออก

## แผน 4 เฟส (เมื่อกลับมาทำ)
1. **LM Phase 1:** `081_lab_mystery.sql` (DB + RPC) + หน้า Lobby + เติมบอท + ชวนจากแชท
2. **LM Phase 2:** แผนที่ 7 ห้องบน Canvas (`lab_map.js`, `lab_scene.js`) + เดิน WASD/Joystick + Fog of War + 5 มินิเกมภารกิจ
3. **LM Phase 3:** ระบบสายลับ (Freeze / Vent / Sabotage) + ปุ่ม Report + โหมด Ghost
4. **LM Phase 4:** Meeting Cards + โหวต + ฉากเชิญออก + สรุปผล Victory/Defeat + เชื่อมแต้ม Season Pass
