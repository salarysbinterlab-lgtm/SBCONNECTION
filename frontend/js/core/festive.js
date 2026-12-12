// js/core/festive.js — ธีมเทศกาล: พื้นสีอ่อน + เอฟเฟกต์บางเบา + มาสคอตทักทาย (วันละครั้ง)
// เทศกาลมาจาก api.festival_now (แอดมินตั้งในหน้า "ธีมเทศกาล") · หมดเทศกาลแล้วกลับเป็นปกติเอง
// ปิดได้: ตั้งค่า > ธีม > "เอฟเฟกต์เทศกาล" · ลดการเคลื่อนไหว = เหลือแค่พื้นสี + การ์ดทักทาย (ไม่มีของลอย)
import { L, esc } from './ui.js';

const COUNT = () => (innerWidth < 700 ? 10 : 20);
const rnd = (a, b) => a + Math.random() * (b - a);

/** สีเข้มขึ้นจากสีพื้น (ใช้กับกลีบดอก/ของลอย) */
function strong(hex) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b); let h = 0;
  if (max !== min) {
    const d = max - min;
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return `hsl(${Math.round(h)} 72% 66%)`;
}

const calm = () => document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** สร้างชั้นเอฟเฟกต์ (คืน element) */
function fxLayer(effect, color) {
  const el = document.createElement('div');
  el.className = `fest-fx fx-${effect}`;
  el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('--fx', color);
  const n = effect === 'fireworks' ? 6 : effect === 'lanterns' ? Math.ceil(COUNT() * 0.6) : COUNT();
  let html = '';
  for (let i = 0; i < n; i++) {
    const style = `left:${rnd(0, 100).toFixed(1)}%;--d:${rnd(effect === 'lanterns' ? 14 : 9, effect === 'lanterns' ? 26 : 18).toFixed(1)}s;`
      + `--delay:-${rnd(0, 18).toFixed(1)}s;--s:${rnd(0.6, 1.25).toFixed(2)};--drift:${rnd(-40, 40).toFixed(0)}px;--top:${rnd(8, 60).toFixed(0)}%`;
    const inner = effect === 'hearts' ? '❤' : effect === 'leaves' ? (i % 2 ? '🍂' : '🍁') : effect === 'snow' && i % 4 === 0 ? '❄' : '';
    html += `<i style="${style}">${inner}</i>`;
  }
  el.innerHTML = html;
  return el;
}

let current = null;
/** ใช้ธีมเทศกาล (fest = ผลจาก festival_now · null = ปกติ) · opts.preview = แอดมินดูตัวอย่าง · opts.nick = ชื่อเล่นสำหรับคำทักทาย */
export function applyFestival(fest, opts = {}) {
  clearFestival();
  if (!fest) return;
  const root = document.documentElement;
  current = fest.key;
  root.dataset.fest = fest.key;
  root.style.setProperty('--fest', fest.tint || '#e0f2fe');
  root.style.setProperty('--fest-strong', strong(fest.tint || '#e0f2fe'));
  const off = opts.enabled === false;
  if (!off && !calm() && fest.effect && fest.effect !== 'none') document.body.appendChild(fxLayer(fest.effect, strong(fest.tint || '#e0f2fe')));
  if (!off) greet(fest, opts);
}

export function clearFestival() {
  const root = document.documentElement;
  delete root.dataset.fest;
  root.style.removeProperty('--fest'); root.style.removeProperty('--fest-strong');
  document.querySelectorAll('.fest-fx, .fest-greet').forEach((x) => x.remove());
  current = null;
}

/** การ์ดทักทาย: มุมขวาล่าง · วันละครั้งต่อเทศกาล (ดูตัวอย่าง = แสดงเสมอ) */
function greet(fest, opts) {
  const key = `sbc_fest_${fest.key}_${new Date().toISOString().slice(0, 10)}`;
  try { if (!opts.preview && localStorage.getItem(key)) return; } catch {}
  const text = L(fest.text_th, fest.text_en || fest.text_th);
  const raw = String(fest.mascot || '🎉');
  const parts = typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(raw)].map((x) => x.segment) : [raw];
  const el = document.createElement('div');
  el.className = `fest-greet ${fest.phase === 'day' ? 'day' : ''} ${fest.solemn ? 'solemn' : ''}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `<span class="fg-mascot">${parts.filter((x) => x.trim()).slice(0, 3).map((x) => `<b>${esc(x)}</b>`).join('')}</span>
    <div class="fg-text">${opts.nick && !fest.solemn ? `<small>${L(`สวัสดี ${esc(opts.nick)}`, `Hi ${esc(opts.nick)}`)}</small>` : ''}<b>${esc(text)}</b></div>
    <button class="fg-x" aria-label="${L('ปิด', 'Close')}">×</button>`;
  el.querySelector('.fg-x').onclick = () => {
    try { localStorage.setItem(key, '1'); } catch {}
    el.classList.add('out'); setTimeout(() => el.remove(), 300);
  };
  document.body.appendChild(el);
  // วันจริง (ไม่ใช่วันสำคัญทางศาสนา/ราชพิธี): พลุเล็กๆ ครั้งเดียว
  if (fest.phase === 'day' && !fest.solemn && !calm() && !opts.preview) import('./fx.js').then((f) => f.confetti({ count: 70 })).catch(() => {});
  setTimeout(() => { if (el.isConnected && !opts.preview) { try { localStorage.setItem(key, '1'); } catch {} el.classList.add('out'); setTimeout(() => el.remove(), 300); } }, 12000);
}

export const festivalKey = () => current;
