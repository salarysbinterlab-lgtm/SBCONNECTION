// js/core/idcard.js — บัตรพนักงาน 3 มิติ (แตะพลิก · เอียงตามเมาส์) สไตล์ SB CARE + น้องกระต่ายประจำแผนก
//
// Safari/iPhone เคยพลิกแล้วตัวหนังสือกลับด้าน (แอปเก่า) — กันไว้ 2 ชั้นเหมือนที่แก้สำเร็จ:
//   1) ใส่ -webkit- ครบทั้ง transform-style / backface-visibility (อยู่ใน CSS .idc-*)
//   2) สลับ opacity ของสองหน้าตอนบัตรหันข้างพอดี (ครึ่งทางของการหมุน) จึงไม่พึ่ง backface-visibility อย่างเดียว
//   + ไม่ใส่ overflow:hidden ที่ชั้นที่ preserve-3d (Safari จะแบนชั้น 3 มิติ) ใส่เฉพาะที่หน้าบัตร
import { L, esc, avatar } from './ui.js';

// กลุ่มแผนก → ภาพน้องกระต่าย (img/ui/dept-<กลุ่ม>.webp) · ภาพไหนยังไม่มี ใช้ภาพสำรองไปก่อน
export const DEPT_GROUPS = {
  production: { th: 'ฝ่ายผลิต', en: 'Production' },
  warehouse: { th: 'คลังสินค้าและขนส่ง', en: 'Warehouse & logistics' },
  rd: { th: 'วิจัยและพัฒนา', en: 'R&D' },
  qc: { th: 'ควบคุมคุณภาพ', en: 'Quality control' },
  sales: { th: 'ขายและการตลาด', en: 'Sales & marketing' },
  finance: { th: 'บัญชีและจัดซื้อ', en: 'Finance & purchasing' },
  hr: { th: 'บุคคลและสำนักงาน', en: 'HR & office' },
  it: { th: 'ไอที', en: 'IT' },
  maintenance: { th: 'ซ่อมบำรุงและความปลอดภัย', en: 'Maintenance & safety' },
  exec: { th: 'บริหาร', en: 'Management' },
};
// ภาพแผนกที่วางไฟล์แล้ว (เพิ่มชื่อกลุ่มเมื่อได้ภาพจริง)
const READY = new Set([]);
const FALLBACK = { exec: 'st-champion', sales: 'st-news', hr: 'st-checkin', it: 'st-checkin' };

const BY_CODE = {
  D014: 'production', D019: 'production', D162: 'production', D026: 'production', D027: 'production', D028: 'production', D029: 'production',
  D002: 'warehouse', D003: 'warehouse', D008: 'warehouse', D009: 'warehouse', D012: 'warehouse',
  D021: 'rd', D022: 'rd', D171: 'rd', D010: 'qc',
  D005: 'sales', D006: 'sales', D007: 'sales', D024: 'sales', D025: 'sales', D151: 'sales',
  D011: 'finance', D016: 'finance', D017: 'finance', D018: 'hr', D020: 'hr', D023: 'hr',
  D001: 'it', D030: 'it', DX001: 'it', D004: 'maintenance', D013: 'maintenance', D015: 'exec',
};
const KEYWORDS = [
  ['rd', /วิจัย|พัฒนาผลิตภัณฑ์|r&d|research/i], ['qc', /ควบคุมคุณภาพ|qc|qa|quality/i], ['warehouse', /คลัง|logistic|ขนส่ง|ชั่งสาร|warehouse/i],
  ['production', /ผลิต|บรรจุ|ผสม|ปั่น|สายพาน|production/i], ['sales', /ขาย|การตลาด|ส่งออก|sales|market/i],
  ['finance', /บัญชี|การเงิน|จัดซื้อ|account|financ|purchas/i], ['hr', /บุคคล|สำนักงาน|hr|office/i], ['it', /ไอที|\bit\b|admin/i],
  ['maintenance', /ซ่อม|safety|ปลอดภัย|maint/i], ['exec', /บริหาร|ผู้บริหาร|exec|manage/i],
];
export function deptGroup(code, name) {
  if (code && BY_CODE[code]) return BY_CODE[code];
  const k = KEYWORDS.find(([, re]) => re.test(name || ''));
  return k ? k[0] : 'hr';
}
export const deptArt = (g) => READY.has(g) ? `img/ui/dept-${g}.webp` : `img/ui/${FALLBACK[g] || 'st-hello'}.webp`;

// ลายจุดตกแต่งจากรหัส (ไม่ใช่ QR จริง)
function dots(seed) {
  let h = [...String(seed)].reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 5381); let s = '';
  for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
    h = (h * 1103515245 + 12345) >>> 0;
    const corner = (x < 2 && y < 2) || (x > 4 && y < 2) || (x < 2 && y > 4);
    if (corner || (h >> 16) % 2) s += `<rect x="${x * 6}" y="${y * 6}" width="5" height="5" rx="1"/>`;
  }
  return `<svg viewBox="0 0 41 41" width="44" height="44" aria-hidden="true" fill="#111821">${s}</svg>`;
}

const fmt = (d) => d ? new Date(d + 'T00:00:00Z').toLocaleDateString(L('th-TH', 'en-GB'), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '-';

/** HTML บัตร · p = ข้อมูลจาก api.profile (หรือรูปแบบเดียวกัน) */
export function idCardHtml(p) {
  const g = deptGroup(p.dept_code, p.dept_th);
  const nick = L(p.nick_th, p.nick_en || p.nick_th);
  return `<div class="idc-wrap">
    <div class="idc" role="button" tabindex="0" aria-label="${L('บัตรพนักงาน แตะเพื่อพลิก', 'Employee card, tap to flip')}" data-idc>
      <div class="idc-tilt"><div class="idc-in">
        <div class="idc-face idc-front dept-${g}">
          <div class="idc-top"><span class="idc-logo"><img src="img/brand/sb-icon-en.png" alt=""></span>
            <span><b>SB CARE</b><small>EMPLOYEE CARD</small></span><span class="idc-corner"></span></div>
          <div class="idc-photo">${avatar(p.avatar_big || p.avatar, p.name, 132)}</div>
          <div class="idc-name"><b>${esc(p.name)}</b>${nick ? `<small>(${esc(nick)})</small>` : ''}</div>
          <p class="idc-pos">${esc(L(p.pos_th, p.pos_en || p.pos_th) || '')}</p>
          <span class="idc-dept">${esc(L(p.dept_th, p.dept_en || p.dept_th) || L(DEPT_GROUPS[g].th, DEPT_GROUPS[g].en))}</span>
          <img class="idc-art" src="${deptArt(g)}" alt="" loading="lazy">
          <div class="idc-foot">${dots(p.emp_id)}<div><small>${L('รหัสพนักงาน', 'Employee ID')}</small><b>${esc(p.emp_id)}</b>
            <small>${L('เริ่มงาน', 'Since')} ${esc(fmt(p.start_date))}</small></div></div>
          <div class="idc-wave"></div>
        </div>
        <div class="idc-face idc-back">
          <div class="idc-back-head"><img src="img/brand/sbcare-full.png" alt="SB CARE"></div>
          <h4>${L('เงื่อนไขการใช้บัตร', 'Terms of use')}</h4>
          <ol>
            <li>${L('ติดบัตรตลอดเวลาในขณะปฏิบัติหน้าที่', 'Wear this card at all times while on duty')}</li>
            <li>${L('บัตรนี้เป็นทรัพย์สินของ บริษัท เอสบี อินเตอร์แล็บ จำกัด', 'This card is the property of SB Interlab Co., Ltd.')}</li>
            <li>${L('ใช้เฉพาะผู้ที่มีชื่อในบัตรเท่านั้น และส่งคืนเมื่อพ้นสภาพพนักงาน', 'For the named holder only; return it when leaving the company')}</li>
            <li>${L('บัตรสูญหายหรือชำรุด แจ้งฝ่ายบุคคล (HR)', 'Report a lost or damaged card to HR')}</li>
          </ol>
          <div class="idc-back-foot"><div><small>${L('แผนก', 'Department')}</small><b>${esc(L(DEPT_GROUPS[g].th, DEPT_GROUPS[g].en))}</b></div>
            <div><small>${L('อายุงาน', 'Service')}</small><b>${p.years != null ? L(`${p.years} ปี`, `${p.years} yrs`) : '-'}</b></div></div>
        </div>
      </div></div>
    </div>
    <p class="muted small t-center">${L('แตะบัตรเพื่อพลิกดูด้านหลัง', 'Tap the card to flip')}</p>
  </div>`;
}

/** ผูกการพลิก/เอียง ให้บัตรทุกใบใน root (เรียกหลังวาง HTML) */
export function wireIdCards(root) {
  root.querySelectorAll('[data-idc]').forEach((c) => {
    if (c.dataset.wired) return; c.dataset.wired = '1';
    const flip = () => c.classList.toggle('flipped');
    c.addEventListener('click', flip);
    c.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
    const tilt = c.querySelector('.idc-tilt');
    const fine = matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!fine || !tilt) return;
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5; const y = (e.clientY - r.top) / r.height - 0.5;
      tilt.style.setProperty('--rx', `${(-y * 12).toFixed(2)}deg`); tilt.style.setProperty('--ry', `${(x * 14).toFixed(2)}deg`);
      tilt.style.setProperty('--gx', `${((x + 0.5) * 100).toFixed(0)}%`); tilt.style.setProperty('--gy', `${((y + 0.5) * 100).toFixed(0)}%`);
    });
    c.addEventListener('pointerleave', () => { tilt.style.setProperty('--rx', '0deg'); tilt.style.setProperty('--ry', '0deg'); });
  });
}
