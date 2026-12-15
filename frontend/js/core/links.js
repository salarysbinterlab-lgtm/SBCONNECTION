// js/core/links.js — เมนู "ชุมชน" รวมลิงก์เพจโซเชียลของบริษัท (#0129)
// กดแล้วเปิดวงกลมกลางจอ ปุ่มเพจต่าง ๆ กางออกเป็นวงรอบ ๆ แบบ radial menu
// ลิงก์มาจาก setting app.community_links (แอดมินแก้เองได้) ไม่ได้ฝังไว้ในโค้ด
import { L, esc, icon, $ } from './ui.js';

// สีประจำแพลตฟอร์ม + เครื่องหมายแทนโลโก้
// หมายเหตุ: เครื่องหมายพวกนี้เป็นสัญลักษณ์ทั่วไป (ตัวอักษร/รูปทรงพื้นฐาน) ไม่ใช่โลโก้จริงของแต่ละแบรนด์
// ถ้าวางไฟล์โลโก้ทางการไว้ที่ img/brand/social/<key>.svg ระบบจะใช้ไฟล์นั้นแทนให้อัตโนมัติ
const BRAND = {
  facebook: { c: '#1877f2', mark: '<text x="12" y="17.5" text-anchor="middle" font-size="15" font-weight="700" font-family="Georgia,serif" fill="#fff">f</text>' },
  website: { c: '#00c3b3', mark: '<g fill="none" stroke="#fff" stroke-width="1.8"><circle cx="12" cy="12" r="7.5"/><ellipse cx="12" cy="12" rx="3.2" ry="7.5"/><path d="M4.8 9.5h14.4M4.8 14.5h14.4"/></g>' },
  youtube: { c: '#ff0033', mark: '<path d="M9.5 8.2v7.6L16 12z" fill="#fff"/>' },
  instagram: { c: '#d62976', mark: '<g fill="none" stroke="#fff" stroke-width="1.8"><rect x="5" y="7" width="14" height="11" rx="3"/><circle cx="12" cy="12.5" r="3"/><path d="M9 7l1.2-2h3.6L15 7"/></g>' },
  x: { c: '#0f1419', mark: '<text x="12" y="17" text-anchor="middle" font-size="14" font-weight="700" font-family="system-ui,sans-serif" fill="#fff">X</text>' },
  tiktok: { c: '#111821', mark: '<g fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"><circle cx="9.5" cy="16" r="3"/><path d="M12.5 16V5.5c1 1.8 2.6 2.8 4.5 3"/></g>' },
};
const fallback = { c: '#5b6a76', mark: '<circle cx="12" cy="12" r="4.5" fill="#fff"/>' };
const brandOf = (k) => BRAND[k] || fallback;

let links = [];
/** เก็บลิงก์ที่โหลดมาจากเซิร์ฟเวอร์ (เรียกตอน mountShell) */
export function setCommunity(list) {
  links = Array.isArray(list) ? list.filter((x) => x && typeof x.url === 'string' && /^https:\/\//i.test(x.url)) : [];
}
export const hasCommunity = () => links.length > 0;

/** ปุ่มวงกลม 1 อัน — ลองใช้โลโก้จริงก่อน ถ้าไม่มีไฟล์ค่อยใช้เครื่องหมายแทน */
function btn(x, i, total, open) {
  const b = brandOf(x.key);
  // กางเป็นครึ่งวงกลมด้านบน เริ่ม -200° ถึง 20° เพื่อไม่ให้ปุ่มทับนิ้วที่กดอยู่ตรงกลาง
  const a = (-200 + (220 / Math.max(1, total - 1)) * i) * Math.PI / 180;
  const r = total > 5 ? 128 : 108;
  const tx = open ? Math.cos(a) * r : 0, ty = open ? Math.sin(a) * r : 0;
  return `<a class="cm-b" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer"
    style="--tx:${tx.toFixed(1)}px;--ty:${ty.toFixed(1)}px;--bc:${b.c};--d:${(i * 45)}ms"
    title="${esc(x.label)}" aria-label="${esc(x.label)}">
    <span class="cm-ic"><img src="img/brand/social/${esc(x.key)}.svg" alt="" loading="lazy"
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
    if (e.target.closest('.cm-b')) return close();        // คลิกลิงก์ = เปิดแท็บใหม่แล้วปิดเมนู
    if (e.target.closest('#cmClose') || e.target.closest('.cm-bg') || e.target === wrap) close();
  });
}
