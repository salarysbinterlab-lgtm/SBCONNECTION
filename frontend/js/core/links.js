// js/core/links.js — เมนู "ชุมชน" รวมลิงก์เพจโซเชียลของบริษัท (#0129 + #0193 โลโก้ตรงแพลตฟอร์ม)
// กดแล้วเปิดวงกลมกลางจอ ปุ่มเพจต่าง ๆ กางออกเป็นวงรอบ ๆ แบบ radial menu
// ลิงก์มาจาก setting app.community_links (แอดมินแก้เองได้) ไม่ได้ฝังไว้ในโค้ด
import { L, esc, icon, $ } from './ui.js';

// สี/ไล่เฉดประจำแพลตฟอร์ม + โลโก้ SVG คมชัดตรงเอกลักษณ์แต่ละแพลตฟอร์ม
// ถ้าวางไฟล์ไว้ที่ img/brand/social/<key>.svg ระบบจะใช้ไฟล์นั้นแทนให้อัตโนมัติ
const BRAND = {
  facebook: {
    bg: 'linear-gradient(145deg, #1877f2, #0d5bd6)',
    mark: '<path fill="#fff" d="M14.2 21v-8.2h2.8l.4-3.2h-3.2V7.6c0-.9.3-1.6 1.6-1.6h1.7V3.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.3H8v3.2h2.8V21h3.4z"/>',
  },
  instagram: {
    bg: 'radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285aeb 90%)',
    mark: '<rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="none" stroke="#fff" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="#fff" stroke-width="2"/><circle cx="17.2" cy="6.8" r="1.2" fill="#fff"/>',
  },
  tiktok: {
    bg: 'linear-gradient(145deg, #111821, #010101)',
    mark: '<path fill="#25f4ee" d="M16.1 6.2a4.4 4.4 0 0 1-2.6-3.4h-2.5v11.6a2.3 2.3 0 1 1-1.6-2.2V9.6a4.9 4.9 0 1 0 4.2 4.8V8.4a6.8 6.8 0 0 0 4 1.3V7.2a4.3 4.3 0 0 1-1.5-1z" transform="translate(-.7 -.5)"/>'
      + '<path fill="#fe2c55" d="M16.1 6.2a4.4 4.4 0 0 1-2.6-3.4h-2.5v11.6a2.3 2.3 0 1 1-1.6-2.2V9.6a4.9 4.9 0 1 0 4.2 4.8V8.4a6.8 6.8 0 0 0 4 1.3V7.2a4.3 4.3 0 0 1-1.5-1z" transform="translate(.7 .5)"/>'
      + '<path fill="#fff" d="M16.1 6.2a4.4 4.4 0 0 1-2.6-3.4h-2.5v11.6a2.3 2.3 0 1 1-1.6-2.2V9.6a4.9 4.9 0 1 0 4.2 4.8V8.4a6.8 6.8 0 0 0 4 1.3V7.2a4.3 4.3 0 0 1-1.5-1z"/>',
  },
  youtube: {
    bg: 'linear-gradient(145deg, #ff1a1a, #cc0000)',
    mark: '<rect x="2.8" y="5.8" width="18.4" height="12.4" rx="3.8" fill="#fff" fill-opacity=".18"/><path fill="#fff" d="M21 8.3a2.5 2.5 0 0 0-1.8-1.8C17.6 6 12 6 12 6s-5.6 0-7.2.5A2.5 2.5 0 0 0 3 8.3 26 26 0 0 0 2.5 12c0 1.3.2 2.6.5 3.7a2.5 2.5 0 0 0 1.8 1.8c1.6.5 7.2.5 7.2.5s5.6 0 7.2-.5a2.5 2.5 0 0 0 1.8-1.8c.3-1.1.5-2.4.5-3.7 0-1.3-.2-2.6-.5-3.7zM10.1 14.8V9.2l4.9 2.8-4.9 2.8z"/>',
  },
  line: {
    bg: 'linear-gradient(145deg, #06c755, #05a847)',
    mark: '<path fill="#fff" d="M12 3.5C6.8 3.5 2.6 6.9 2.6 11.1c0 3.7 3.3 6.8 7.8 7.4.3.1.7.2.8.5.1.3.1.7 0 1l-.1.8c0 .2-.2.9.8.5s5.2-3.1 7.1-5.3c1.3-1.4 2.4-3 2.4-4.9 0-4.2-4.2-7.6-9.4-7.6z"/>',
  },
  x: {
    bg: 'linear-gradient(145deg, #1f2937, #000000)',
    mark: '<path fill="#fff" d="M17.5 4h2.8l-6.1 7 7.2 9h-5.6l-4.4-5.7L6.4 20H3.6l6.5-7.4L3.2 4H9l4 5.2L17.5 4zm-1 14.3h1.5L8.2 5.6H6.6l9.9 12.7z"/>',
  },
  shopee: {
    bg: 'linear-gradient(145deg, #ff5722, #ee4d2d)',
    mark: '<path fill="#fff" d="M16.5 8h-1.2a3.3 3.3 0 0 0-6.6 0H7.5a1.5 1.5 0 0 0-1.5 1.6l.8 9.2A1.8 1.8 0 0 0 8.6 20.5h6.8a1.8 1.8 0 0 0 1.8-1.7l.8-9.2A1.5 1.5 0 0 0 16.5 8zM12 6.2a1.8 1.8 0 0 1 1.8 1.8h-3.6A1.8 1.8 0 0 1 12 6.2zm.2 10.6c-1.5 0-2.6-.6-3.1-1.3l.9-1c.5.6 1.2 1 2.2 1 .9 0 1.4-.4 1.4-.9 0-.6-.5-.9-1.6-1.2-1.6-.4-2.5-1-2.5-2.2 0-1.2 1-2.1 2.6-2.1 1.2 0 2.1.4 2.7 1l-.9 1c-.5-.4-1.1-.7-1.9-.7-.8 0-1.2.3-1.2.8s.4.8 1.6 1.1c1.7.4 2.5 1 2.5 2.3 0 1.3-1 2.2-2.7 2.2z"/>',
  },
  lazada: {
    bg: 'linear-gradient(145deg, #0f146d, #f57224)',
    mark: '<path fill="#fff" d="M12 19.5c-.4 0-.8-.1-1.1-.4l-6.2-4.6A2.2 2.2 0 0 1 3.8 12.7V8.4c0-.9.6-1.7 1.5-2l2.1-.7c.6-.2 1.3 0 1.8.4L12 8.5l2.8-2.4c.5-.4 1.2-.6 1.8-.4l2.1.7c.9.3 1.5 1.1 1.5 2v4.3c0 .7-.3 1.4-.9 1.8l-6.2 4.6c-.3.3-.7.4-1.1.4z"/>',
  },
  website: {
    bg: 'linear-gradient(145deg, #00c3b3, #0ea5e9)',
    mark: '<g fill="none" stroke="#fff" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="3.4" ry="8"/><path d="M4.5 9.5h15M4.5 14.5h15"/></g>',
  },
};
const fallback = { bg: 'linear-gradient(145deg, #64748b, #334155)', mark: '<circle cx="12" cy="12" r="4.5" fill="#fff"/>' };
const brandOf = (x) => {
  const k = String(x?.key || '').toLowerCase();
  if (BRAND[k]) return BRAND[k];
  const u = String(x?.url || '').toLowerCase();
  if (u.includes('facebook.com') || u.includes('fb.com')) return BRAND.facebook;
  if (u.includes('instagram.com')) return BRAND.instagram;
  if (u.includes('tiktok.com')) return BRAND.tiktok;
  if (u.includes('youtube.com') || u.includes('youtu.be')) return BRAND.youtube;
  if (u.includes('line.me') || u.includes('lin.ee')) return BRAND.line;
  if (u.includes('x.com') || u.includes('twitter.com')) return BRAND.x;
  if (u.includes('shopee')) return BRAND.shopee;
  if (u.includes('lazada')) return BRAND.lazada;
  return fallback;
};

let links = [];
/** เก็บลิงก์ที่โหลดมาจากเซิร์ฟเวอร์ (เรียกตอน mountShell) */
export function setCommunity(list) {
  links = Array.isArray(list) ? list.filter((x) => x && typeof x.url === 'string' && /^https:\/\//i.test(x.url)) : [];
}
export const hasCommunity = () => links.length > 0;

/** ปุ่มวงกลม 1 อัน — ลองใช้โลโก้จริงก่อน ถ้าไม่มีไฟล์ค่อยใช้โลโก้ SVG ประจำแพลตฟอร์ม */
function btn(x, i, total, open) {
  const b = brandOf(x);
  // กางเป็นครึ่งวงกลมด้านบน เริ่ม -200° ถึง 20° เพื่อไม่ให้ปุ่มทับนิ้วที่กดอยู่ตรงกลาง
  const a = (-200 + (220 / Math.max(1, total - 1)) * i) * Math.PI / 180;
  const r = total > 5 ? 132 : 112;
  const tx = open ? Math.cos(a) * r : 0, ty = open ? Math.sin(a) * r : 0;
  return `<a class="cm-b" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer"
    style="--tx:${tx.toFixed(1)}px;--ty:${ty.toFixed(1)}px;--bc:${b.bg};--d:${(i * 45)}ms"
    title="${esc(x.label)}" aria-label="${esc(x.label)}">
    <span class="cm-ic" style="background:${b.bg}"><img src="img/brand/social/${esc(x.key)}.svg" alt="" loading="lazy"
      onerror="this.remove()"><svg viewBox="0 0 24 24" aria-hidden="true">${b.mark}</svg></span>
    <span class="cm-lb">${esc(x.label)}</span></a>`;
}

/** เปิดเมนูชุมชน */
export function openCommunity() {
  if (!links.length) return;
  const list = links.map((x) => ({ ...x, label: (document.documentElement.lang === 'en' ? x.en : x.th) || x.th || x.en || x.key }));
  const wrap = document.createElement('div');
  wrap.className = 'cm-ov';
  wrap.innerHTML = `<div class="cm-bg"></div>
    <div class="cm-ring" role="dialog" aria-modal="true" aria-label="${L('ชุมชนของเรา', 'Our community')}">
      <div class="cm-items">${list.map((x, i) => btn(x, i, list.length, false)).join('')}</div>
      <button class="cm-core" id="cmClose" aria-label="${L('ปิด', 'Close')}">
        <span class="cm-core-in">${icon('share', 24) || '<b>+</b>'}</span></button>
      <p class="cm-title">${L('ชุมชนของเรา', 'Our community')}</p>
    </div>`;
  document.body.appendChild(wrap);
  // กางออกในเฟรมถัดไป ให้ทรานซิชันทำงาน
  requestAnimationFrame(() => {
    wrap.classList.add('show');
    $('.cm-items', wrap).innerHTML = list.map((x, i) => btn(x, i, list.length, true)).join('');
  });
  const close = () => {
    wrap.classList.remove('show');
    setTimeout(() => wrap.remove(), 220);
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('click', (e) => {
    if (e.target.closest('.cm-b')) return close();
    if (e.target.closest('#cmClose') || e.target.closest('.cm-bg') || e.target === wrap) close();
  });
}
