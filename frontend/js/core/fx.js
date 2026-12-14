// js/core/fx.js — เอฟเฟกต์ขยับ: พลุ/คอนเฟตติ · ป๊อปอัปสถานะ (สำเร็จ ไม่สำเร็จ รอก่อนนะ เร็วๆ นี้ กำลังดำเนินการ
// กำลังประมวลผล ยินดีด้วย อันดับเพิ่ม ได้เหรียญ) · แถบกำลังโหลดด้านบน · ไอคอนขยับในแจ้งเตือน
// ไม่ใช้ไลบรารีภายนอก · ผู้ใช้ที่ตั้ง "ลดการเคลื่อนไหว" ในเครื่อง จะไม่เห็นพลุและการขยับ
import { L, esc } from './ui.js';

const calm = () => document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const COLORS = ['#00c3b3', '#7fe3da', '#f2c94c', '#ffe08a', '#111821', '#ff8fab', '#ffffff'];

// ── ไอคอนขยับ (SVG + คลาส CSS ใน app.css หมวด "เอฟเฟกต์") ────────────────────────
export const FX_ICON = {
  success: '<svg class="fxi fx-ok" viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path d="M15 27l7 7 15-16"/></svg>',
  error: '<svg class="fxi fx-bad" viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path d="M18 18l16 16M34 18 18 34"/></svg>',
  wait: '<svg class="fxi fx-wait" viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path class="hg" d="M18 13h16M18 39h16M20 13c0 9 12 9 12 13s-12 4-12 13M32 13c0 9-12 9-12 13s12 4 12 13"/></svg>',
  soon: '<svg class="fxi fx-soon" viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path class="hh" d="M26 26V15"/><path class="mh" d="M26 26h9"/><circle cx="26" cy="26" r="2.5"/></svg>',
  busy: '<svg class="fxi fx-busy" viewBox="0 0 52 52"><circle class="d1" cx="14" cy="26" r="5"/><circle class="d2" cx="26" cy="26" r="5"/><circle class="d3" cx="38" cy="26" r="5"/></svg>',
  process: '<svg class="fxi fx-proc" viewBox="0 0 52 52"><circle class="trk" cx="26" cy="26" r="20"/><circle class="arc" cx="26" cy="26" r="20"/></svg>',
  congrats: '<svg class="fxi fx-cong" viewBox="0 0 52 52"><path d="M16 9h20v9a10 10 0 0 1-20 0zM16 13H9a7 7 0 0 0 9 9M36 13h7a7 7 0 0 1-9 9M26 28v8M18 43h16M20 36h12v7H20z"/></svg>',
  rankup: '<svg class="fxi fx-up" viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path d="M26 38V15M16 25l10-10 10 10"/></svg>',
  medal: '<svg class="fxi fx-medal" viewBox="0 0 52 52"><path d="M18 4l8 14 8-14M14 4h8M30 4h8"/><circle cx="26" cy="32" r="14"/><path d="M26 25l2.3 4.7 5.2.8-3.8 3.6.9 5.1-4.6-2.4-4.6 2.4.9-5.1-3.8-3.6 5.2-.8z"/></svg>',
};
const DEF = {
  success: ['สำเร็จ!', 'Done!'], error: ['ไม่สำเร็จ', 'Something went wrong'], wait: ['รอก่อนนะ', 'Please wait'],
  soon: ['เร็วๆ นี้', 'Coming soon'], busy: ['กำลังดำเนินการ', 'Working on it'], process: ['กำลังประมวลผล', 'Processing'],
  congrats: ['ยินดีด้วย!', 'Congratulations!'], rankup: ['อันดับคุณเพิ่มขึ้น!', 'You moved up!'], medal: ['คุณได้เหรียญ!', 'You earned a medal!'],
};

/** ป๊อปอัปสถานะกลางจอ · คืนฟังก์ชันปิด · ms=0 = ค้างไว้จนเรียกปิด (เช่น กำลังประมวลผล) */
export function pop(kind = 'success', title, sub = '', { ms = 1900, burst } = {}) {
  document.querySelector('.fx-pop')?.remove();
  const [th, en] = DEF[kind] || DEF.success;
  const el = document.createElement('div');
  el.className = `fx-pop fxp-${kind}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `<div class="fx-card">${FX_ICON[kind] || FX_ICON.success}<b>${esc(title || L(th, en))}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
  document.body.append(el);
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 260); };
  el.addEventListener('click', close);
  if (burst ?? ['congrats', 'rankup', 'medal'].includes(kind)) confetti();
  if (ms) setTimeout(close, ms);
  return close;
}

// ── คอนเฟตติ / พลุ (canvas ชั่วคราว ลบเองเมื่อจบ) ──────────────────────────────────
let cvs = null; let parts = []; let raf = 0;
// ถอด listener ตอนลบ canvas (เดิมค้างไว้ → resize หลังคอนเฟตติจบ error "setting 'width'")
const fit = () => { if (!cvs) return; const d = Math.min(devicePixelRatio || 1, 2); cvs.width = innerWidth * d; cvs.height = innerHeight * d; cvs.getContext('2d').setTransform(d, 0, 0, d, 0, 0); };
function ensureCanvas() {
  if (cvs) return cvs;
  cvs = document.createElement('canvas');
  cvs.className = 'fx-canvas'; cvs.setAttribute('aria-hidden', 'true');
  document.body.append(cvs);
  fit(); addEventListener('resize', fit);
  return cvs;
}
function loop() {
  const ctx = cvs.getContext('2d');
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter((p) => p.life > 0);
  for (const p of parts) {
    p.vy += p.g; p.vx *= p.drag; p.vy *= p.drag; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= 1;
    ctx.save(); ctx.globalAlpha = Math.min(1, p.life / 30); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
    if (p.spark) { ctx.beginPath(); ctx.arc(0, 0, p.s, 0, 6.283); ctx.fill(); } else ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.6);
    ctx.restore();
  }
  if (parts.length) raf = requestAnimationFrame(loop); else { cancelAnimationFrame(raf); raf = 0; removeEventListener('resize', fit); cvs?.remove(); cvs = null; }
}
const start = () => { if (!raf) raf = requestAnimationFrame(loop); };

/** คอนเฟตติพุ่งจากล่างกลางจอ */
export function confetti({ count = 120, x = innerWidth / 2, y = innerHeight * 0.72 } = {}) {
  if (calm()) return;
  ensureCanvas();
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6; const v = 9 + Math.random() * 9;
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.32, drag: 0.985, s: 6 + Math.random() * 6,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: COLORS[i % COLORS.length], life: 110 + Math.random() * 50 });
  }
  start();
}

/** พลุ: ระเบิดเป็นวงหลายลูก */
export function fireworks(n = 4) {
  if (calm()) return;
  ensureCanvas();
  for (let k = 0; k < n; k++) {
    setTimeout(() => {
      const x = innerWidth * (0.2 + Math.random() * 0.6); const y = innerHeight * (0.18 + Math.random() * 0.3);
      const c1 = COLORS[k % 4]; const c2 = COLORS[(k + 2) % 4];
      for (let i = 0; i < 70; i++) {
        const a = (Math.PI * 2 * i) / 70; const v = 3 + Math.random() * 3.5;
        parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.06, drag: 0.97, s: 1.8 + Math.random() * 1.6, spark: true,
          rot: 0, vr: 0, c: i % 2 ? c1 : c2, life: 70 + Math.random() * 30 });
      }
      start();
    }, k * 320);
  }
}

/** ใจลอย (หลังชื่นชม/กดใจ) */
export function hearts(fromEl) {
  if (calm() || !fromEl) return;
  const r = fromEl.getBoundingClientRect();
  for (let i = 0; i < 6; i++) {
    const h = document.createElement('span');
    h.className = 'fx-heart'; h.textContent = ['❤️', '💚', '👏'][i % 3];
    h.style.left = `${r.left + r.width / 2 + (Math.random() - 0.5) * 40}px`; h.style.top = `${r.top}px`;
    h.style.animationDelay = `${i * 90}ms`;
    document.body.append(h); setTimeout(() => h.remove(), 1600);
  }
}

// ── แถบกำลังโหลดด้านบน (เรียกจาก api.js เมื่อรอนานกว่า 0.4 วิ) ───────────────────────
let pending = 0; let barTimer = 0;
export function busyStart() {
  pending++;
  if (pending === 1) barTimer = setTimeout(() => {
    let b = document.getElementById('fxBar');
    if (!b) { b = document.createElement('div'); b.id = 'fxBar'; b.setAttribute('aria-hidden', 'true'); document.body.append(b); }
    b.classList.add('on');
  }, 400);
}
export function busyEnd() {
  pending = Math.max(0, pending - 1);
  if (!pending) { clearTimeout(barTimer); document.getElementById('fxBar')?.classList.remove('on'); }
}

/** อันดับเพิ่มไหม (เทียบกับครั้งก่อนในเครื่องนี้) */
export function checkRankUp(emp, rank) {
  if (!rank) return;
  const k = `sbc_rank_${emp}`; let prev = 0;
  try { prev = Number(localStorage.getItem(k)) || 0; localStorage.setItem(k, String(rank)); } catch { return; }
  // เด้งเฉพาะตอนขึ้นท็อป 3 (#0095)
  if (prev && rank < prev && rank <= 3) setTimeout(() => pop('rankup', L(`อันดับคุณขึ้นเป็น #${rank}!`, `You're now #${rank}!`), L(`จากเดิม #${prev}`, `Up from #${prev}`), { ms: 2600 }), 900);
}
