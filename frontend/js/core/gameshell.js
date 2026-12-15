// js/core/gameshell.js — โครงร่วมของทุกเกม (#H1)
// หน้า loading → เต็มจอแนวนอน → เข้าเกม  ใช้ร่วมกันทั้งเกมแครอทและมินิกอล์ฟ
//
// ⚠ เรื่องหน้า loading ที่ต้องบอกตรง ๆ
//   เกมของเราวาดด้วยโค้ดล้วน **ไม่มีไฟล์ภาพหรือ texture ให้โหลดเลย** (เป็นสิ่งที่ตกลงกันตอนออกแบบ)
//   จะทำแถบโหลดปลอมให้ดูเท่ก็ได้ แต่นั่นคือหลอกผู้ใช้
//   หน้านี้จึงโหลด "ของที่โหลดจริงและใช้เวลาจริง" แล้วขึ้นเปอร์เซ็นต์ตามงานที่เสร็จจริง:
//     1) ดึงข้อมูลคอร์ส/ห้องจากฐาน
//     2) สร้างภาพพื้นหลังของทุกหลุมล่วงหน้า (วัดได้ 39-45 มิลลิวินาทีต่อหลุม)
//     3) สร้างตารางค้นผนังของทุกหลุม
//   ผลพลอยได้คือหายอาการสะดุดหนึ่งเฟรมตอนเปิดหลุมใหม่ ซึ่งเมื่อก่อนมี
//   ถ้าของโหลดเร็วกว่าที่ตาจะทัน จะคงหน้าไว้ขั้นต่ำ MIN_MS เพื่อไม่ให้กระพริบ
import { L, esc } from './ui.js';

const MIN_MS = 650;          // ขั้นต่ำกันจอกระพริบ ไม่ใช่การถ่วงเวลาปลอม

/** แสดงหน้า loading แล้วทำงานจริงไปด้วย
 *  steps = [{ th, en, run }]  — run() ทำงานจริงหนึ่งขั้น
 *  คืนค่า array ของผลลัพธ์แต่ละขั้น
 */
export async function loadScreen(host, title, icon, steps) {
  const el = document.createElement('div');
  el.className = 'gs-load';
  el.innerHTML = `<div class="gs-load-in">
      <div class="gs-load-ic">${icon}</div>
      <b class="gs-load-t">${esc(title)}</b>
      <div class="gs-bar"><i></i></div>
      <small class="gs-load-s">${L('กำลังเตรียม…', 'Preparing…')}</small>
    </div>`;
  host.appendChild(el);
  const bar = el.querySelector('.gs-bar i'), sub = el.querySelector('.gs-load-s');
  const t0 = performance.now();
  const out = [];
  for (let i = 0; i < steps.length; i++) {
    sub.textContent = L(steps[i].th, steps[i].en);
    bar.style.width = Math.round(i / steps.length * 100) + '%';
    // ปล่อยให้เบราว์เซอร์วาดเฟรมก่อน ไม่งั้นแถบจะไม่ขยับเลยจนจบ
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    try { out.push(await steps[i].run()); } catch (err) { console.warn('[gameshell]', err); out.push(null); }
  }
  bar.style.width = '100%';
  sub.textContent = L('พร้อมแล้ว', 'Ready');
  const left = MIN_MS - (performance.now() - t0);
  if (left > 0) await new Promise((r) => setTimeout(r, left));
  el.classList.add('gone');
  setTimeout(() => el.remove(), 260);
  return out;
}

/** ปุ่มเข้าเต็มจอแนวนอนสำหรับมือถือ · คืนฟังก์ชันเก็บกวาด */
export function fullscreenGate(onEnter, { icon = '🎮', th = 'แตะเพื่อเริ่มเล่น', en = 'Tap to play' } = {}) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  if (!coarse) { onEnter?.(); return () => {}; }
  const ov = document.createElement('button');
  ov.className = 'cg-enter'; ov.type = 'button';
  ov.innerHTML = `<span class="cg-enter-box"><span class="cg-enter-ic">${icon}↻</span>
    <b>${esc(L(th, en))}</b><small>${L('เกมจะเต็มจอและหมุนเป็นแนวนอน', 'The game goes full screen in landscape')}</small></span>`;
  ov.addEventListener('click', async () => {
    ov.remove();
    try {
      if (document.fullscreenEnabled) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      await screen.orientation?.lock?.('landscape');
    } catch { /* เครื่องที่ล็อกแนวนอนไม่ได้ ใช้แนวนอนจำลองแทน */ }
    onEnter?.();
  });
  document.body.appendChild(ov);
  return () => ov.remove();
}

/** ออกจากเต็มจอ เรียกตอนออกจากเกม */
export function exitFullscreen() {
  document.querySelector('.cg-enter')?.remove();
  if (document.fullscreenElement) {
    try { screen.orientation?.unlock?.(); } catch { /* */ }
    document.exitFullscreen?.().catch(() => {});
  }
}
