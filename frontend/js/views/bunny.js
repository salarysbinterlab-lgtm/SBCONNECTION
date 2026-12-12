// js/views/bunny.js — ตู้เสื้อผ้าน้องกระต่าย SB: 4 ช่อง (หัว/เสื้อ/กางเกง/เครื่องประดับ) อย่างละ 1 ชิ้น
// ชุดที่ 1 ฟรี · ทุก 100 ไฟสะสม (ไฟแชทรวมทุกคู่) ปลดชุดใหม่ช่องละ 10 ชิ้น · #/bunny/<รหัสพนักงาน> = ดูของคนอื่น
import { rpc } from '../core/api.js';
import { L, esc, icon, num, report, toast, $ } from '../core/ui.js';
import { bunnySvg, SLOTS, slotName, itemsOf, itemName, setOf } from '../core/bunny.js';
import { flameSvg } from '../core/fire.js';

export default async function bunny(view, who) {
  view.innerHTML = `<div class="page" style="max-width:1080px"><div class="card pad"><div class="skel" style="height:320px"></div></div></div>`;
  const r = await rpc('bunny_get', who ? { p_emp: who } : {});
  if (!report(r) || !view.isConnected) return;
  const D = r.data;
  let outfit = { ...(D.outfit || {}) }, slot = 'head', saved = JSON.stringify(outfit);
  const dirty = () => JSON.stringify(outfit) !== saved;
  const lockedAt = (k) => (setOf(k) - 1) * D.step;

  const paintPreview = () => {
    $('#bnPrev', view).innerHTML = bunnySvg(outfit, 230);
    $('#bnWear', view).innerHTML = SLOTS.map((s) => `<span class="bn-wear ${outfit[s] ? 'on' : ''}"><small>${slotName(s)}</small>${outfit[s] ? esc(itemName(outfit[s])) : L('—', '—')}</span>`).join('');
    const sv = $('#bnSave', view); if (sv) sv.disabled = !dirty();
  };
  const paintGrid = () => {
    $$tabs();
    const items = itemsOf(slot);
    $('#bnGrid', view).innerHTML = `<button class="bn-item none ${!outfit[slot] ? 'on' : ''}" data-it="">${icon('x', 22)}<small>${L('ไม่ใส่', 'None')}</small></button>`
      + items.map(([k]) => {
        const lock = setOf(k) > D.sets, on = outfit[slot] === k;
        return `<button class="bn-item ${on ? 'on' : ''} ${lock ? 'locked' : ''}" data-it="${k}" ${lock ? `title="${L(`ปลดที่ไฟสะสม ${num(lockedAt(k))}`, `Unlocks at ${num(lockedAt(k))} fires`)}"` : ''}>
          ${bunnySvg({ [slot]: k }, 66, { gray: lock })}<small>${esc(itemName(k))}</small>
          ${lock ? `<span class="bn-lock">${icon('lock', 13)} ${num(lockedAt(k))}</span>` : ''}</button>`;
      }).join('');
  };
  const $$tabs = () => view.querySelectorAll('[data-slot]').forEach((b) => b.classList.toggle('on', b.dataset.slot === slot));

  const pct = D.next_at ? Math.min(100, Math.round((100 * (D.fire - (D.sets - 1) * D.step)) / D.step)) : 100;
  view.innerHTML = `<div class="page" style="max-width:1080px">
    <div class="page-head"><h2>🐰 ${D.me ? L('น้องกระต่ายของฉัน', 'My SB bunny') : L('น้องกระต่าย', 'SB bunny')}</h2><span class="spacer"></span>
      <span class="balance-pill">${flameSvg(null, 16)} ${L(`ไฟสะสม ${num(D.fire)}`, `${num(D.fire)} fires`)}</span></div>
    <div class="bn-layout">
      <div class="card pad bn-stage">
        <div class="bn-prev" id="bnPrev"></div>
        <div class="bn-wears" id="bnWear"></div>
        ${D.me ? `<div class="bn-unlock">${D.next_at
          ? `<div class="row small"><span class="grow">${L(`ชุดที่ ${D.sets + 1} ปลดที่ไฟสะสม ${num(D.next_at)} (อีก ${num(D.next_at - D.fire)})`, `Set ${D.sets + 1} unlocks at ${num(D.next_at)} fires (${num(D.next_at - D.fire)} to go)`)}</span></div>
             <div class="fire-bar"><i style="width:${pct}%;background:#ff7a1a"></i></div>`
          : `<p class="small" style="margin:0">${L('ปลดครบทุกชุดแล้ว 🎉', 'Every set unlocked 🎉')}</p>`}
          <p class="muted small" style="margin:8px 0 0">${L('ไฟสะสม = ไฟแชทที่เคยได้กับทุกคน (ไม่ลดตอนไฟดับ) · แชทกับเพื่อนทุกวันเพื่อปลดชุดใหม่', 'Fires = every chat fire you have earned (never goes down) · chat daily to unlock more')}</p></div>
          <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="bnRand">🎲 ${L('สุ่มชุด', 'Random')}</button><button class="btn ghost" id="bnClear">${L('ถอดหมด', 'Clear')}</button>
            <span class="spacer"></span><button class="btn primary" id="bnSave" disabled>${icon('check', 16)} ${L('บันทึก', 'Save')}</button></div>` : ''}
      </div>
      ${D.me ? `<div class="card pad bn-closet"><div class="seg seg-scroll" style="margin-bottom:12px">${SLOTS.map((s) => `<button data-slot="${s}">${slotName(s)}</button>`).join('')}</div>
        <div class="bn-grid" id="bnGrid"></div>
        <p class="muted small" style="margin:10px 2px 0">${L(`ปลดแล้ว ${D.sets} จาก ${D.max_sets} ชุด · ชุดละ 10 ชิ้นต่อช่อง`, `${D.sets} of ${D.max_sets} sets unlocked · 10 items per slot each`)}</p></div>` : ''}
    </div></div>`;
  paintPreview();
  if (!D.me) return;
  paintGrid();

  view.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-slot]'); if (t) { slot = t.dataset.slot; return paintGrid(); }
    const it = e.target.closest('[data-it]');
    if (it) {
      const k = it.dataset.it;
      if (k && setOf(k) > D.sets) return toast(L(`ยังล็อกอยู่ — ปลดที่ไฟสะสม ${num(lockedAt(k))}`, `Locked — unlocks at ${num(lockedAt(k))} fires`), 'bad');
      if (k) outfit[slot] = k; else delete outfit[slot];
      paintPreview(); paintGrid(); return;
    }
    if (e.target.closest('#bnRand')) {
      SLOTS.forEach((s) => { const ok = itemsOf(s).filter(([k]) => setOf(k) <= D.sets); if (ok.length && Math.random() > 0.15) outfit[s] = ok[Math.floor(Math.random() * ok.length)][0]; else delete outfit[s]; });
      paintPreview(); paintGrid(); return;
    }
    if (e.target.closest('#bnClear')) { outfit = {}; paintPreview(); paintGrid(); return; }
    if (e.target.closest('#bnSave')) {
      const res = await rpc('bunny_set', { p_outfit: outfit });
      if (report(res, L('บันทึกชุดแล้ว 🐰', 'Outfit saved 🐰'))) { saved = JSON.stringify(outfit); paintPreview(); }
    }
  });
}
