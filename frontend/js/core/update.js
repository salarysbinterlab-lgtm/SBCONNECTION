// js/core/update.js — เวอร์ชันใหม่หลัง PUSH: ไฟล์เปิดจากแคชก่อน (เร็ว) แล้วเทียบ version.json → ถ้าใหม่กว่า ล้างแคช + โหลดใหม่ 1 ครั้ง
// ใช้ทั้งหน้าพนักงาน (app.js) และหน้าแอดมิน (admin.js)
import { CONFIG } from './config.js';

export async function checkUpdate() {
  try {
    const v = await (await fetch('version.json', { cache: 'no-store' })).json();
    if (!v?.version || !CONFIG.version || v.version === CONFIG.version) return;
    if (sessionStorage.getItem('sbc_upd') === v.version) return;          // ลองแล้วรอบนี้ กันวนโหลด
    sessionStorage.setItem('sbc_upd', v.version);
    let reg = await navigator.serviceWorker?.getRegistration();
    if (reg) { await freshWorker(reg); reg = await navigator.serviceWorker.getRegistration(); }
    if (reg?.active) await new Promise((ok) => {
      navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.type === 'purged') ok(); });
      reg.active.postMessage({ type: 'purge' }); setTimeout(ok, 1500);
    });
    location.reload();
  } catch { /* ออฟไลน์ — ใช้ของในแคชต่อ */ }
}
// รอ sw.js ตัวใหม่ขึ้นทำงานก่อนโหลดหน้าใหม่ (ไม่งั้นหน้าที่โหลดใหม่ยังวิ่งผ่าน sw.js ตัวเก่า 1 รอบ · #0073) — ไม่เกิน 5 วินาที
async function freshWorker(reg) {
  try {
    await reg.update();
    const nw = reg.installing || reg.waiting;
    if (!nw) return;
    await new Promise((ok) => {
      const t = setTimeout(ok, 5000), done = () => { clearTimeout(t); ok(); };
      navigator.serviceWorker.addEventListener('controllerchange', done, { once: true });
      nw.addEventListener('statechange', () => { if (nw.state === 'activated' || nw.state === 'redundant') done(); });
    });
  } catch { /* อัปเดต sw ไม่ได้ (ออฟไลน์) — โหลดใหม่ตามเดิม */ }
}
let hiddenAt = 0;
export function watchUpdates() {
  checkUpdate();
  warmCache();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > 20 * 60e3) checkUpdate();   // กลับมาเปิดแอปหลังพักนาน → เช็กเวอร์ชัน
  });
}

// ส่งรายชื่อไฟล์ที่หน้านี้โหลดแล้วให้ SW เก็บ (ไฟล์ที่โหลดก่อน SW เริ่มคุมหน้าจะไม่ผ่าน SW)
async function warmCache() {
  try {
    const reg = await navigator.serviceWorker?.ready;
    if (!reg?.active) return;
    const send = () => reg.active.postMessage({ type: 'warm', urls: [location.href.split('#')[0], ...performance.getEntriesByType('resource').map((r) => r.name)] });
    setTimeout(send, 4000);                // หลังหน้าแรกโหลดเสร็จ
    setTimeout(send, 60e3);                // อีกรอบ (หน้าที่เปิดเพิ่ม)
  } catch { /* ไม่รองรับ */ }
}
