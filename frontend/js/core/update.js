// js/core/update.js — เวอร์ชันใหม่หลัง PUSH: เทียบ version.json → ถ้าใหม่กว่า โหลดใหม่ 1 ครั้ง (ส่วน sw ใช้เฉพาะเครื่องที่ยังติดตัวเก่า · ปิดแคชแล้ว #0074)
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
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > 20 * 60e3) checkUpdate();   // กลับมาเปิดแอปหลังพักนาน → เช็กเวอร์ชัน
  });
}
