// sw.js — เปิดแอปได้เร็วและเปิดได้ตอนเน็ตหลุด (เฉพาะไฟล์หน้าเว็บ ไม่แคชข้อมูล API)
// เน็ตมาก่อนเสมอ (ได้เวอร์ชันใหม่ทันทีหลัง PUSH) · เน็ตไม่มี → ใช้ของที่เคยโหลด
const CACHE = 'sbc-v3';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/version.json')) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
  );
});
