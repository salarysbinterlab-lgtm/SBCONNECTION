# 🧠 SB MBTI 16-Type Personality Card (ฉบับ SB Interlab Mascot 3D)

> **แนวคิด:** ระบบแบบทดสอบบุคลิกภาพ MBTI 28 ข้อ (4 มิติ × 7 ข้อ) พร้อม **การ์ดบุคลิกภาพ 3D Mascot กระต่าย SB 16 แบบไม่ซ้ำ** เจนด้วย Nano Banana ครบทั้ง 16 ไทป์ — เมื่อทำเสร็จจะแสดงเป็น **3D Personality Card** (ลักษณะบุคลิก · ข้อดี 3 ข้อ · ข้อควรระวัง 2 ข้อ · แถบ % 4 แกน · คู่หูที่เข้ากัน) บน **หน้าโปรไฟล์ (ทั้งของตัวเองและเพื่อน)** และ **หน้าแรก (Home)**

---

## โครงสร้าง 16 บุคลิกภาพ & 4 กลุ่มสี

| กลุ่ม | สีธีม | ไทป์ทั้ง 4 แบบ | ไฟล์ภาพ (`frontend/img/mbti/`) |
|---|---|---|---|
| **1. นักวิเคราะห์ (Analysts)** | 🟣 ม่วงนีออน (`#8b5cf6`) | `INTJ` จอมวางแผน · `INTP` นักคิดค้น · `ENTJ` ผู้นำทัพ · `ENTP` นักจุดไอเดีย | `intj.jpg`, `intp.jpg`, `entj.jpg`, `entp.jpg` |
| **2. นักการทูต (Diplomats)** | 🟢 มิ้นต์ SB (`#00c3b3`) | `INFJ` ผู้หยั่งรู้ · `INFP` นักฝันละมุน · `ENFJ` ตัวเอกพลังบวก · `ENFP` นักจุดประกาย | `infj.jpg`, `infp.jpg`, `enfj.jpg`, `enfp.jpg` |
| **3. ผู้พิทักษ์ (Sentinels)** | 🔵 ฟ้าไซแอน (`#0ea5e9`) | `ISTJ` นักจัดการเป๊ะ · `ISFJ` ผู้ดูแลใจดี · `ESTJ` ผู้บริหารจอมลุย · `ESFJ` พี่ใหญ่ซัพพอร์ต | `istj.jpg`, `isfj.jpg`, `estj.jpg`, `esfj.jpg` |
| **4. นักสำรวจ (Explorers)** | 🟡 ทองแอมเบอร์ (`#f59e0b`) | `ISTP` ช่างอัจฉริยะ · `ISFP` ศิลปินอิสระ · `ESTP` สายลุยตัวจริง · `ESFP` ดาวเด่นเอ็นเตอร์เทน | `istp.jpg`, `isfp.jpg`, `estp.jpg`, `esfp.jpg` |

---

## แผนแบ่งเฟสสร้าง (6 Phases — เจนภาพทีละ 4 รูป กัน Error/Token หมด)

| เฟส | ขอบเขตงาน | สถานะ |
|---|---|---|
| **MBTI Phase 1** | 🗄️ SQL `090_mbti.sql` (`sbc.mbti_results` + RPC `mbti_save`, `mbti_get`, `mbti_stats` + verify) + คลังคำถาม 33 ข้อ & ข้อมูล 32 ไทป์ (`-A/-T` + % ความหายากโลก/บริษัท ใน `core/mbti_data.js`) | ✅ **เสร็จแล้ว** (`#0216`) |
| **MBTI Phase 2** | 🎨 Nano Banana 3D Mascot กลุ่ม 1 **Analysts** (`intj`, `intp`, `entj`, `entp`) | ✅ **เสร็จแล้ว** (`#0217`) |
| **MBTI Phase 3** | 🎨 Nano Banana 3D Mascot กลุ่ม 2 **Diplomats** (`infj`, `infp`, `enfj`, `enfp`) | ✅ **เสร็จแล้ว** (`#0218`) |
| **MBTI Phase 4** | 🎨 Nano Banana 3D Mascot กลุ่ม 3 **Sentinels** (`istj`, `isfj`, `estj`, `esfj`) | ⏳ **ได้ 2/4** (`istj`, `isfj` เสร็จแล้ว · รอโควต้ารีเซ็ตอีก 2 รูป) |
| **MBTI Phase 5** | 🎨 Nano Banana 3D Mascot กลุ่ม 4 **Explorers** (`istp`, `isfp`, `estp`, `esfp`) | ⬜ รอเริ่ม |
| **MBTI Phase 6** | 🖥️ หน้าทำแบบทดสอบ `#/mbti` (33 ข้อ + พลิกการ์ด 3D + สถิติบริษัท + 16 ไทป์) + ติด **3D MBTI Card** บน **หน้าโปรไฟล์ (`profile.js`)** และ **หน้าแรก (`home.js`)** + `check.mjs` | ✅ **เสร็จแล้ว** (`#0219`) |
