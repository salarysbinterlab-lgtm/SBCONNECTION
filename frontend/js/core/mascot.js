// js/core/mascot.js — น้องกระต่าย SB เกาะขอบการ์ดหน้าเข้าสู่ระบบ (#0099)
// ตามองช่องที่กำลังพิมพ์ (ลูกตาขยับ แสงในตาอยู่กับที่) · พิมพ์รหัสผ่าน = เอามือปิดตา · กดดูรหัส = แง้มนิ้ว · ผิด = ส่ายหัว · ถูก = กระโดด
import { L } from './ui.js';

// #0107: หัว หู หน้า = แบบเดียวกับน้องกระต่ายหลัก (core/bunny.js HEAD/EARS) ทุกเส้น · ต่างแค่ท่าทาง (ตามอง/ปิดตา/แง้มนิ้ว/กระพริบ)
//        ตาไม่มีตาขาวเหมือนแบบหลัก → "มองตาม" = ขยับทั้งดวงตาเล็กน้อยภายในหน้า
const LINE = '#dfe6e8';
const EYE = (cx) => `<g class="mc-eye"><g class="mc-pupil">
  <ellipse cx="${cx}" cy="95" rx="7.5" ry="8.6" fill="#4a2c1f"/><circle cx="${cx + 2.6}" cy="91.4" r="2.7" fill="#fff"/><circle cx="${cx - 2}" cy="98.5" r="1.1" fill="#fff" opacity=".8"/></g></g>`;

export function mascotSvg() {
  return `<svg class="mc" viewBox="0 0 120 132" aria-hidden="true">
    <g class="mc-head">
      <g class="mc-ears">
        <ellipse cx="38" cy="42" rx="14" ry="36" transform="rotate(-12 38 42)" fill="#fff" stroke="${LINE}" stroke-width="1.6"/><ellipse cx="39" cy="46" rx="6.5" ry="25" transform="rotate(-12 39 46)" fill="#bff0e8"/>
        <ellipse cx="82" cy="42" rx="14" ry="36" transform="rotate(12 82 42)" fill="#fff" stroke="${LINE}" stroke-width="1.6"/><ellipse cx="81" cy="46" rx="6.5" ry="25" transform="rotate(12 81 46)" fill="#bff0e8"/>
      </g>
      <path d="M15 95c0-23 20-40 45-40s45 17 45 40c0 3-1 6-2 9 2 3 1 7-2 9-6 11-22 18-41 18s-35-7-41-18c-3-2-4-6-2-9-1-3-2-6-2-9z" fill="#fff" stroke="${LINE}" stroke-width="1.6"/>
      <path d="M52 60c0-12 10-16 14-10 4-6 10 2 4 10-4 4-14 4-18 0z" fill="#7fe0d2"/><path d="M56 57c2-4 6-5 9-2" fill="none" stroke="#5fcfc0" stroke-width="1.4" stroke-linecap="round"/>
      ${EYE(43)}${EYE(77)}
      <ellipse cx="60" cy="104" rx="4.2" ry="2.9" fill="#3a2a24"/>
      <path class="mc-mouth" d="M54 109q6 6 12 0" fill="none" stroke="#3a2a24" stroke-width="1.9" stroke-linecap="round"/>
      <ellipse cx="32" cy="108" rx="6.5" ry="3.8" fill="#ffc9cf" opacity=".9"/><ellipse cx="88" cy="108" rx="6.5" ry="3.8" fill="#ffc9cf" opacity=".9"/>
    </g>
    <g class="mc-paw mc-paw-l"><ellipse cx="41" cy="99" rx="17" ry="14" transform="rotate(18 41 99)" fill="#fff" stroke="${LINE}" stroke-width="1.6"/>
      <ellipse cx="44" cy="104" rx="5" ry="3.6" fill="#ffc9cf"/><path d="M31 93q2 6 1 10M38 89q2 7 1 11M45 89q1 6 0 9" fill="none" stroke="${LINE}" stroke-width="1.4" stroke-linecap="round"/></g>
    <g class="mc-paw mc-paw-r"><ellipse cx="79" cy="99" rx="17" ry="14" transform="rotate(-18 79 99)" fill="#fff" stroke="${LINE}" stroke-width="1.6"/>
      <ellipse cx="76" cy="104" rx="5" ry="3.6" fill="#ffc9cf"/><path d="M75 89q-1 6 0 9M82 89q-2 7-1 11M89 93q-2 6-1 10" fill="none" stroke="${LINE}" stroke-width="1.4" stroke-linecap="round"/></g>
  </svg>`;
}

/** ผูกน้องกับฟอร์ม · el = กล่องที่มี mascotSvg() · คืน { sad(), happy(), destroy() } */
export function wireMascot(el, form) {
  const svg = el.querySelector('svg.mc');
  const pupils = [...svg.querySelectorAll('.mc-pupil')];
  const reduce = () => document.documentElement.dataset.motion === 'reduce';
  let mode = 'idle';
  const set = (m) => { mode = m; el.dataset.m = m; };
  const look = (dx, dy) => { pupils.forEach((p) => { p.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)`; }); };

  // มองตามตำแหน่งเคอร์เซอร์ในช่องที่พิมพ์ (ซ้าย→ขวา ตามความยาวข้อความ)
  const follow = (input) => {
    if (!input) return look(0, 0);
    const r = input.getBoundingClientRect(), b = svg.getBoundingClientRect();
    const frac = Math.min(1, (input.value.length || 0) / Math.max(10, input.maxLength > 0 ? Math.min(input.maxLength, 24) : 24));
    const tx = r.left + 14 + frac * (r.width - 28), ty = r.top + r.height / 2;
    const cx = b.left + b.width / 2, cy = b.top + b.height * 0.72;
    const ang = Math.atan2(ty - cy, tx - cx), dist = Math.min(1, Math.hypot(tx - cx, ty - cy) / 260);
    look(Math.cos(ang) * 2.4 * dist, Math.max(-1.2, Math.sin(ang) * 2 * dist));
  };
  const onFocus = (e) => {
    const t = e.target;
    if (!(t instanceof HTMLInputElement)) return;
    if (t.type === 'password') set('cover');
    else if (t.dataset.pw) set('peek');   // ช่องรหัสที่กดดูรหัสอยู่
    else { set('watch'); follow(t); }
  };
  const onInput = (e) => {
    const t = e.target;
    if (!(t instanceof HTMLInputElement)) return;
    if (t.type === 'password') return set('cover');
    if (t.dataset.pw) return set('peek');
    set('watch'); follow(t);
  };
  const onBlur = () => setTimeout(() => { if (!form.contains(document.activeElement) || !(document.activeElement instanceof HTMLInputElement)) { set('idle'); look(0, 0); } }, 60);
  const onMove = (e) => {
    if (mode !== 'idle' || reduce()) return;
    const b = svg.getBoundingClientRect();
    const ang = Math.atan2(e.clientY - (b.top + b.height * 0.72), e.clientX - (b.left + b.width / 2));
    look(Math.cos(ang) * 1.8, Math.sin(ang) * 1.5);
  };
  form.addEventListener('focusin', onFocus);
  form.addEventListener('input', onInput);
  form.addEventListener('focusout', onBlur);
  window.addEventListener('pointermove', onMove, { passive: true });
  el.title = L('น้องกระต่าย SB ไม่แอบดูรหัสนะ', 'The SB bunny never peeks at your password');
  set('idle');

  // กระพริบตาเป็นระยะ
  const blink = setInterval(() => {
    if (!el.isConnected) return destroy();
    if (mode === 'cover' || reduce()) return;
    el.classList.add('blink'); setTimeout(() => el.classList.remove('blink'), 160);
  }, 4200);
  function destroy() {
    clearInterval(blink);
    window.removeEventListener('pointermove', onMove);
  }
  return {
    sad() { el.classList.remove('happy'); el.classList.add('sad'); setTimeout(() => el.classList.remove('sad'), 900); },
    happy() { el.classList.add('happy'); },
    refresh(input) { if (input?.type === 'password') set('cover'); else if (input?.dataset.pw) set('peek'); },
    destroy,
  };
}
