// sw.js — แคชแอปให้เปิดเร็วและเสถียร (มือถือ/คอม) · ไม่แคชข้อมูล API (POST ไม่ผ่านที่นี่)
//   ไฟล์หน้าเว็บ (html/js/css/รูปในแอป): เปิดจากแคชทันที แล้วอัปเดตเบื้องหลัง (stale-while-revalidate)
//   รูปจาก Google Drive / ฟอนต์: เก็บไว้ในเครื่อง (cache-first) จำกัด 120 รูปล่าสุด
//     ⚠ fetch() ในไฟล์นี้ถูกคุมด้วย CSP connect-src ของ sw.js เอง → _headers ต้องอนุญาต Drive/googleusercontent/ฟอนต์ (#0073)
//     รูปที่แคชไว้แต่เสีย (Drive ตอบ error แบบ opaque แยกไม่ออก) → หน้าเว็บส่ง 'drop' มาลบ ครั้งหน้าโหลดใหม่
//   เวอร์ชันใหม่หลัง PUSH: หน้าเว็บเทียบ version.json กับ CONFIG.version → ส่ง 'purge' มาล้างแคช แล้วโหลดใหม่ 1 ครั้ง
//   เน็ตหลุด: ใช้ของในแคช · หน้าเว็บที่ไม่เคยเปิด → index.html
const STATIC = 'sbc-static-v2';
const IMAGES = 'sbc-img-v2';   // v2: ทิ้งแคชรูปรุ่นที่โดน CSP บล็อก
const KEEP = [STATIC, IMAGES];
const IMG_MAX = 120;   // รูปข้ามโดเมนเป็น opaque เบราว์เซอร์คิดโควตาเผื่อต่อรูปมาก — จำกัดไว้กันพื้นที่เต็มบนมือถือ
const IMG_HOSTS = /(^|\.)(drive\.google\.com|googleusercontent\.com)$/;
const FONT_HOSTS = /^fonts\.(googleapis|gstatic)\.com$/;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(STATIC).then((c) => c.addAll(['./', './index.html', './css/app.css', './js/app.js']).catch(() => {})));
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (!KEEP.includes(k)) await caches.delete(k);   // ล้างแคชรุ่นเก่า (sbc-v3 ฯลฯ)
  await self.clients.claim();
})()));

self.addEventListener('message', (e) => {
  if (e.data?.type === 'drop' && typeof e.data.url === 'string') e.waitUntil(caches.open(IMAGES).then((c) => c.delete(e.data.url)));
  if (e.data?.type === 'purge') e.waitUntil(caches.delete(STATIC).then(() => e.source?.postMessage({ type: 'purged' })));
  // หน้าเว็บส่งรายชื่อไฟล์ที่โหลดไปก่อน SW เริ่มคุม (ครั้งแรก) → เก็บเข้าแคชย้อนหลัง ให้เปิดตอนออฟไลน์ได้ครบ
  if (e.data?.type === 'warm' && Array.isArray(e.data.urls)) e.waitUntil((async () => {
    const c = await caches.open(STATIC);
    for (const u of e.data.urls.slice(0, 300)) {
      try {
        const url = new URL(u, location.href);
        const same = url.origin === location.origin, font = FONT_HOSTS.test(url.hostname);
        if ((!same && !font) || url.pathname.endsWith('/version.json') || url.pathname.endsWith('/sw.js') || await c.match(u)) continue;
        const res = await fetch(u, same ? {} : { mode: 'no-cors' });
        if (res.ok || res.type === 'opaque') await c.put(u, res);
      } catch { /* ข้าม */ }
    }
  })());
});

async function trimImages() {
  const c = await caches.open(IMAGES), keys = await c.keys();
  for (let i = 0; i < keys.length - IMG_MAX; i++) await c.delete(keys[i]);   // เก่าสุดออกก่อน
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    if (url.pathname.endsWith('/version.json') || url.pathname.endsWith('/sw.js')) return;   // ต้องสดเสมอ
    e.respondWith((async () => {
      const c = await caches.open(STATIC);
      const hit = await c.match(req, { ignoreSearch: req.mode === 'navigate' });
      const net = fetch(req).then((res) => { if (res.ok && res.type === 'basic') c.put(req, res.clone()); return res; });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      try { return await net; } catch {
        return (req.mode === 'navigate' && (await c.match('./index.html'))) || Response.error();
      }
    })());
    return;
  }

  if (IMG_HOSTS.test(url.hostname) && req.destination === 'image') {
    e.respondWith((async () => {
      const c = await caches.open(IMAGES);
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') { c.put(req, res.clone()); e.waitUntil(trimImages()); }
      return res;
    })());
    return;
  }

  if (FONT_HOSTS.test(url.hostname)) {
    e.respondWith(caches.open(STATIC).then(async (c) => (await c.match(req)) || fetch(req).then((res) => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; })));
  }
});
