// sw.js — ปิดระบบแคชแล้ว (#0074 ผู้ใช้สั่ง "เอาแคชออก") · ไฟล์นี้เหลือไว้เป็น "ตัวล้าง" เท่านั้น
//   เครื่องที่เคยติด sw.js รุ่นแคช (6A+) จะดึงไฟล์นี้ไปแทนเอง → ลบแคชทั้งหมด → ถอดตัวเอง → โหลดหน้าใหม่ 1 ครั้ง
//   ไม่มี fetch handler = ทุกคำขอวิ่งตรงไปเซิร์ฟเวอร์เหมือนเว็บปกติ
//   ห้ามลบไฟล์นี้ออกจากเว็บ: ถ้าลบ เครื่องที่ยังติดตัวเก่าจะค้างกับแคชเดิม
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.clients.claim();
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) { try { await c.navigate(c.url); } catch { /* ปิดไปแล้ว */ } }
})()));
