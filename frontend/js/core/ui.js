// js/core/ui.js — ตัวช่วยหน้าจอที่ใช้ทุกหน้า: ภาษา, escape, toast, modal, รูปแบบตัวเลข/วันที่, ไอคอน, avatar
import { errText } from './api.js';

// ── ภาษา ─────────────────────────────────────────────────────────────────────
let LANG = (() => { try { return localStorage.getItem('sbc_lang') || 'th'; } catch { return 'th'; } })();
export const lang = () => LANG;
export function setLang(l) { LANG = l === 'en' ? 'en' : 'th'; try { localStorage.setItem('sbc_lang', LANG); } catch {} document.documentElement.lang = LANG; }
/** ข้อความ 2 ภาษา: L('ไทย', 'English') */
export const L = (th, en) => (LANG === 'en' ? (en ?? th) : th);
/** เลือกฟิลด์ตามภาษา เช่น pick(row, 'title') → title_en ถ้าภาษาอังกฤษและมีค่า */
export const pick = (o, f) => (LANG === 'en' && o?.[f + '_en'] ? o[f + '_en'] : o?.[f] ?? o?.[f + '_th'] ?? '');

// ── HTML ─────────────────────────────────────────────────────────────────────
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
/** ข้อความหลายบรรทัด → <br> (escape ก่อน) */
export const nl2br = (v) => esc(v).replace(/\n/g, '<br>');
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function html(strings, ...vals) { return strings.reduce((a, s, i) => a + s + (i < vals.length ? vals[i] : ''), ''); }
export function el(markup) { const t = document.createElement('template'); t.innerHTML = markup.trim(); return t.content.firstElementChild; }

// ── รูปแบบ ───────────────────────────────────────────────────────────────────
export const num = (n) => Number(n || 0).toLocaleString(LANG === 'en' ? 'en-US' : 'th-TH');
export function date(d, withTime = false) {
  if (!d) return '';
  const x = new Date(d);
  return x.toLocaleDateString(LANG === 'en' ? 'en-GB' : 'th-TH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' })
    + (withTime ? ' ' + x.toLocaleTimeString(LANG === 'en' ? 'en-GB' : 'th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }) : '');
}
export const time = (d) => new Date(d).toLocaleTimeString(LANG === 'en' ? 'en-GB' : 'th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' });
export function ago(d) {
  const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return L('เมื่อสักครู่', 'just now');
  if (s < 3600) return L(`${Math.floor(s / 60)} นาทีที่แล้ว`, `${Math.floor(s / 60)} min ago`);
  if (s < 86400) return L(`${Math.floor(s / 3600)} ชม.ที่แล้ว`, `${Math.floor(s / 3600)} h ago`);
  if (s < 7 * 86400) return L(`${Math.floor(s / 86400)} วันที่แล้ว`, `${Math.floor(s / 86400)} d ago`);
  return date(d);
}

// ── ไอคอน (SVG เส้น 24px) ────────────────────────────────────────────────────
const P = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  news: 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5M8 16h3',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
  gift: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7c-2-4-6-4-6-1.5S10 7 12 7c2 0 6 1 6-1.5S14 3 12 7',
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3',
  share: 'M18 5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM18 14a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8.3 11.2l7.4-3.4M8.3 12.8l7.4 3.4',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4.5-6.5',
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
  bell: 'M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  cog: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  plus: 'M12 5v14M5 12h14',
  menu: 'M4 6h16M4 12h16M4 18h16',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  check: 'M20 6 9 17l-5-5',
  x: 'M18 6 6 18M6 6l12 12',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
  down: 'm6 9 6 6 6-6',
  right: 'm9 18 6-6-6-6',
  left: 'm15 18-6-6 6-6',
  calendar: 'M4 5h16v16H4zM16 3v4M8 3v4M4 10h16',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  star: 'm12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
  send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
  image: 'M3 5h18v14H3zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 19',
  book: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14',
  rocket: 'M14 4c3 0 6 3 6 6-2 4-6 7-8 8l-4-4c1-2 4-6 6-10zM8 14l-3 1-1 4 4-1 1-3M15 9h.01',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  unlock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 7.5-2',
  ban: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8',
  flame: 'M12 21c4 0 6-2.7 6-6 0-4-3-6-4-9-1 2-2 3-3 3 0-2-1-3-2-4-1 3-3 5-3 10 0 3.3 2 6 6 6z',
  refresh: 'M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  archive: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.7 0-3 .9-3 2s1.3 1.6 3 2 3 .9 3 2-1.3 2-3 2c-1.1 0-2.1-.5-2.6-1.5M12 6v2M12 16v2',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z',
  pin: 'M12 17v5M9 3h6l-1 6 4 4H6l4-4z',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l4 2',
  palette: 'M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-2a2 2 0 0 0-1.5 3.3A1.6 1.6 0 0 1 12 22zM7.5 11a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM12 7.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM16.5 11a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16v-4M12 8h.01',
  sparkle: 'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  layout: 'M4 4h16v16H4zM4 10h16M10 10v10',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
};
export const icon = (name, size = 20, cls = '') =>
  `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[name] || P.info}"/></svg>`;

// ── ไอคอนรูปของปุ่มเมนูหลัก (แบบแอปเดิม) — ใช้กับ rail / เมนูสำรวจ / แอปลัด / หน้าเพิ่มเติม ──
const NAV_IMG = {
  home: 'img/brand/sb-interlab-3d.png', news: 'img/menu/news.png', missions: 'img/menu/missions.png',
  rewards: 'img/menu/transfer.png', ranking: 'img/menu/ranking.png', history: 'img/menu/points.png',
  checkin: 'img/ui/ic-checkin.webp', calendar: 'img/ui/ic-calendar.webp', chat: 'img/ui/ic-chat.webp',
  it: 'img/ui/ic-itdesk.webp', medals: 'img/ui/ic-medals.webp', games: 'img/game/coin-128.png', bunny: 'img/ui/empty-bunny.webp',
  myroom: 'img/ui/menu-myroom.jpg',
};
/** รูปเมนูของหน้า `to` ถ้ามี ไม่งั้นใช้ไอคอนเส้น `ic` */
export const navIc = (to, ic, size = 20, imgSize = size) => NAV_IMG[to]
  ? `<img class="ic nav-img" src="${NAV_IMG[to]}" width="${imgSize}" height="${imgSize}" alt="" aria-hidden="true" loading="lazy" decoding="async">`
  : icon(ic, size);

// ── avatar / สถานะ ──────────────────────────────────────────────────────────
const COLORS = ['#7c3aed', '#db2777', '#ea580c', '#0d9488', '#2563eb', '#65a30d', '#9333ea', '#0891b2'];
export function initials(name = '') {
  // ไทย: ข้ามสระหน้า (เ แ โ ใ ไ) ใช้พยัญชนะตัวแรกของชื่อ + นามสกุล
  const first = (w) => (w || '').replace(/^[\u0E40-\u0E44]+/, '')[0] || '';
  const p = String(name).trim().split(/\s+/);
  return (first(p[0]) + first(p[1])).toUpperCase() || '?';
}
// emp = รหัสพนักงาน · ใส่แล้วรูปจะกดไปหน้าโปรไฟล์คนนั้นได้ทันที (#0147)
//   ใช้ data-person ที่ app.js จัดการอยู่แล้ว ไม่ต้องเพิ่มตัวจัดการใหม่
//   และ stopPropagation ไว้ จึงกดรูปในปุ่มที่ทำอย่างอื่นอยู่ (เช่น โน้ตที่เปิดแชท) ได้โดยไม่ชนกัน
export function avatar(url, name, size = 40, presence = '', emp = '') {
  const c = COLORS[[...String(name)].reduce((a, ch) => a + ch.charCodeAt(0), 0) % COLORS.length];
  const inner = url ? `<img src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-ini="${esc(initials(name))}">`
                    : `<span>${esc(initials(name))}</span>`;
  const link = emp ? ` data-person="${esc(emp)}" role="link" tabindex="0" title="${esc(name)}"` : '';
  return `<span class="av${emp ? ' av-link' : ''}" style="--s:${size}px;--c:${c}"${link}>${inner}${presence ? `<i class="dot ${esc(presence)}"></i>` : ''}</span>`;
}
// รูปโหลดไม่ได้ → แสดงตัวย่อแทน (ไม่ใช้ onerror ใน HTML เพราะ CSP ห้าม inline script)
// รูปจาก Drive ที่เสีย → บอก sw.js ลบออกจากแคช (กันรูปพังค้างถาวร) แล้วครั้งหน้าจะโหลดใหม่
const DRIVE_IMG = /^https:\/\/([^/]+\.)?(drive\.google\.com|googleusercontent\.com)\//;
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img?.tagName !== 'IMG') return;
  if (DRIVE_IMG.test(img.src)) { try { navigator.serviceWorker?.controller?.postMessage({ type: 'drop', url: img.src }); } catch { /* ไม่มี SW */ } }
  if (img.dataset.ini !== undefined) img.replaceWith(Object.assign(document.createElement('span'), { textContent: img.dataset.ini }));
}, true);
// สถานะอีโมจิข้างชื่อ (ผูกกับโน้ต · หายเองเมื่อโน้ตหมดอายุ)
export const STATUSES = [
  ['wfh', '🏠', 'ทำงานที่บ้าน (WFH)', 'Working from home'], ['leave', '🌴', 'ลาพักร้อน', 'On leave'], ['focus', '🎯', 'โฟกัสงาน', 'Focusing'],
  ['meeting', '📅', 'ประชุม', 'In meetings'], ['onsite', '🏭', 'อยู่หน้างาน/ไลน์ผลิต', 'On site'], ['travel', '✈️', 'เดินทาง/ต่างจังหวัด', 'Travelling'],
  ['sick', '🤒', 'ลาป่วย', 'Sick leave'], ['busy', '⛔', 'ไม่ว่าง', 'Busy'],
];
const ST_MAP = Object.fromEntries(STATUSES.map((x) => [x[0], x]));
/** อีโมจิสถานะ (ว่าง = ไม่แสดง) */
export const stEmoji = (code) => { const x = ST_MAP[code]; return x ? `<span class="st-emo" title="${esc(L(x[2], x[3]))}" aria-label="${esc(L(x[2], x[3]))}">${x[1]}</span>` : ''; };
export const stText = (code) => { const x = ST_MAP[code]; return x ? `${x[1]} ${L(x[2], x[3])}` : ''; };
export const presenceText = (p) => ({ online: L('ออนไลน์', 'Online'), away: L('ไม่อยู่ชั่วคราว', 'Away'), offline: L('ออฟไลน์', 'Offline') }[p] || '');

// ── toast ────────────────────────────────────────────────────────────────────
export function toast(msg, kind = 'ok', ms = 3200) {
  let box = $('#toasts');
  if (!box) { box = el('<div id="toasts" aria-live="polite"></div>'); document.body.append(box); }
  const fsEl = document.fullscreenElement; if (fsEl && fsEl !== document.documentElement && !fsEl.contains(box)) fsEl.append(box); else if (!fsEl && box.parentNode !== document.body) document.body.append(box); // #0307: เต็มจอแล้วยังเห็น
  const t = el(`<div class="toast ${kind}"><span class="t-ic">${icon(kind === 'bad' ? 'x' : kind === 'info' ? 'info' : 'check', 18)}</span><span>${esc(msg)}</span></div>`);
  box.append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
}
/** แสดงผลจาก API: ok → ข้อความสำเร็จ, ไม่ ok → error 2 ภาษา · คืน true ถ้าสำเร็จ */
export function report(r, okMsg) {
  if (r?.ok) { if (okMsg) toast(okMsg); return true; }
  toast(errText(r || {}, LANG), 'bad', 4500);
  return false;
}

// ── modal ────────────────────────────────────────────────────────────────────
export function modal({ title = '', body = '', actions = [], wide = false, onOpen } = {}) {
  return new Promise((resolve) => {
    const m = el(`<div class="modal-bg" role="dialog" aria-modal="true">
      <div class="modal ${wide ? 'wide' : ''}">
        <div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn" data-x aria-label="close">${icon('x')}</button></div>
        <div class="modal-body">${body}</div>
        ${actions.length ? `<div class="modal-foot">${actions.map((a, i) => `<button class="btn ${a.kind || ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}</div>` : ''}
      </div></div>`);
    const close = (v) => { m.classList.add('out'); setTimeout(() => m.remove(), 180); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') close(null); };
    m.addEventListener('click', async (e) => {
      if (e.target === m || e.target.closest('[data-x]')) return close(null);
      const b = e.target.closest('[data-i]');
      if (!b) return;
      const a = actions[Number(b.dataset.i)];
      if (a.run) {
        b.disabled = true;
        const v = await a.run(m);
        b.disabled = false;
        if (v === false) return;
        return close(v ?? a.value ?? true);
      }
      close(a.value ?? true);
    });
    document.addEventListener('keydown', onKey);
    const fsEl = document.fullscreenElement; // #0307: เต็มจอเฉพาะบางส่วน → ใส่หน้าต่างไว้ในส่วนนั้นให้ยังมองเห็น
    (fsEl && fsEl !== document.documentElement ? fsEl : document.body).append(m);
    onOpen?.(m, close);
    setTimeout(() => (m.querySelector('[autofocus]') || m.querySelector('input,textarea,select'))?.focus(), 50);
  });
}
export const confirmBox = (title, text, okLabel = L('ยืนยัน', 'Confirm'), kind = 'primary') =>
  modal({ title, body: `<p>${esc(text)}</p>`, actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: okLabel, kind, value: true }] });

// เร็วๆ นี้ → ป๊อปอัปนาฬิกาหมุน (โหลด fx ตอนใช้)
export const comingSoon = (what) => import('./fx.js').then((f) => f.pop('soon', L('เร็วๆ นี้', 'Coming soon'), what || '', { ms: 1800 }))
  .catch(() => toast(L(`${what || 'ฟีเจอร์นี้'} — เร็วๆ นี้`, `${what || 'This feature'} — coming soon`), 'info'));

export function loading(target, rows = 3) {
  target.innerHTML = Array.from({ length: rows }, () => '<div class="skel"></div>').join('');
}
// ic = 'bunny' → ภาพน้องกระต่าย (img/ui) แทนไอคอนเส้น
export const empty = (text, ic = 'info') => `<div class="empty">${ic === 'bunny'
  ? '<img class="empty-img" src="img/ui/empty-bunny.webp" width="180" height="128" alt="" loading="lazy" decoding="async">' : icon(ic, 36)}<p>${esc(text)}</p></div>`;

/** แปลงรูปเป็น JPEG ย่อขนาด (ลดเวลาอัปโหลด) */
export async function shrinkImage(file, max = 1600, quality = 0.85) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) return file;
  const k = Math.min(1, max / Math.max(img.width, img.height));
  if (k === 1 && file.size < 900 * 1024) return file;
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', quality));
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
}

export function pickFile(accept = 'image/*') {
  return new Promise((resolve) => {
    const i = Object.assign(document.createElement('input'), { type: 'file', accept });
    i.onchange = () => resolve(i.files?.[0] || null);
    i.click();
  });
}

// ── สลับ Grid / List Layout + พับปิด/เปิดการ์ด (จำค่าต่อหน้าใน localStorage) ──
export function getLayout(key, def = 'grid') {
  try { const v = localStorage.getItem('sbc_lay_' + key); return v === 'grid' || v === 'list' ? v : def; } catch { return def; }
}
export function layoutToggle(key, def = 'grid') {
  const cur = getLayout(key, def);
  return `<span class="lay-sw" data-lay="${esc(key)}" role="group" aria-label="${L('สลับมุมมอง', 'Switch layout')}">
    <button type="button" data-m="grid" class="${cur === 'grid' ? 'on' : ''}" title="${L('มุมมองการ์ด (Grid)', 'Grid view')}">⊞</button>
    <button type="button" data-m="list" class="${cur === 'list' ? 'on' : ''}" title="${L('มุมมองรายการ (List)', 'List view')}">☰</button></span>`;
}
export function wireLayout(root, key, targetSel, def = 'grid') {
  const apply = (mode) => {
    root.querySelectorAll(targetSel).forEach((el) => {
      el.classList.toggle('mode-grid', mode === 'grid');
      el.classList.toggle('mode-list', mode === 'list');
    });
    root.querySelectorAll(`[data-lay="${key}"] button`).forEach((b) => b.classList.toggle('on', b.dataset.m === mode));
  };
  apply(getLayout(key, def));
  root.addEventListener('click', (e) => {
    const b = e.target.closest(`[data-lay="${key}"] button[data-m]`); if (!b) return;
    e.stopPropagation();
    const m = b.dataset.m;
    try { localStorage.setItem('sbc_lay_' + key, m); } catch {}
    apply(m);
  });
  return apply;
}
export function isFolded(key) {
  try { return localStorage.getItem('sbc_fold_' + key) === '1'; } catch { return false; }
}
export function foldBtn(key) {
  return `<button type="button" class="fold-btn" data-fold="${esc(key)}" title="${L('พับ / เปิด', 'Collapse / Expand')}" aria-label="${L('พับ / เปิด', 'Collapse / Expand')}">▾</button>`;
}
export function wireFold(root) {
  const sync = () => root.querySelectorAll('[data-fold]').forEach((b) => {
    const box = b.closest('.card, section, .fold-wrap');
    if (box) box.classList.toggle('is-folded', isFolded(b.dataset.fold));
  });
  sync();
  if (root.__foldWired) return sync;
  root.__foldWired = true;
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fold]'); if (!b) return;
    e.stopPropagation();
    const k = b.dataset.fold, next = !isFolded(k);
    try { localStorage.setItem('sbc_fold_' + k, next ? '1' : '0'); } catch {}
    const box = b.closest('.card, section, .fold-wrap');
    if (box) box.classList.toggle('is-folded', next);
  });
  return sync;
}
