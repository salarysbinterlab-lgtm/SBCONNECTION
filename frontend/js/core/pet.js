// js/core/pet.js — น้องกระต่ายประจำคู่แชท (รอบ 7B): ลอยอยู่ในห้องแชทส่วนตัว · ทั้งคู่เห็นตัวเดียวกัน (ชื่อ · ชุด · อารมณ์)
//   ลากได้อิสระ → ปล่อยแล้วเด้งไปติดขอบที่ใกล้สุด (บน/ล่าง/ซ้าย/ขวา) · ✕ ย่อเป็นไอคอนเล็ก แตะแล้วเด้งกลับ
//   ตำแหน่ง/ย่อ = ของแต่ละคน (จำในเครื่อง แยกห้อง) · แตะตัว = น้องพูด + ปุ่มแต่งตัว / ตั้งชื่อ / กู้ไฟ
//   สถานะจากเซิร์ฟเวอร์ (fire.pet.stage): egg 🥚 · awake 😊 · sleep 😴 (ยังไม่เติมวันนี้ / รอกู้)
import { rpc } from './api.js';
import { S } from './state.js';
import { L, esc, icon, num, modal, toast, report } from './ui.js';
import { bunnySvg, eggSvg, SLOTS, slotName, itemsOf, itemName, setOf } from './bunny.js';
import { petSay } from './petlines.js';

const KEY = (room) => 'sbc_pet:' + room;
const loadPos = (room) => { try { return { edge: 'right', p: 0.1, min: false, ...JSON.parse(localStorage.getItem(KEY(room)) || '{}') }; } catch { return { edge: 'right', p: 0.1, min: false }; } };
const savePos = (room, v) => { try { localStorage.setItem(KEY(room), JSON.stringify(v)); } catch { /* โหมดส่วนตัว */ } };
const dm = (d) => { if (!d) return ''; const [, m, dd] = String(d).split('-'); return `${dd}/${m}`; };

/** วาดน้องตามสถานะ */
export function petArt(pet, size = 84) {
  if (!pet || pet.stage === 'egg') return eggSvg(Math.round(size * 0.8), 0);
  return bunnySvg(pet.outfit || {}, size, { sleep: pet.stage === 'sleep', gray: pet.stage === 'sleep' });
}

/**
 * ติดตั้งน้องในห้องแชท
 * @param {HTMLElement} host  กล่องห้องแชท (#thread) — position: relative
 * @param {HTMLElement} area  พื้นที่ข้อความ (#msgs) — ขอบเขตที่น้องลอยได้
 * @param {object} o { room, partner, onChange(fire) }
 */
export function mountPet(host, area, o) {
  let fire = null, pos = loadPos(o.room), bubbleTimer = 0, taps = [], ctx = null;
  const el = document.createElement('div');
  el.className = 'pet-float';
  el.innerHTML = `<button class="pet-x" type="button" aria-label="${L('ย่อน้อง', 'Minimise bunny')}">${icon('x', 12)}</button>
    <div class="pet-body" role="button" tabindex="0" aria-label="${L('น้องกระต่ายของเรา — แตะเพื่อคุย', 'Our bunny — tap to talk')}"></div>
    <div class="pet-tag"></div><div class="pet-bubble" hidden></div>`;
  host.append(el);
  const body = el.querySelector('.pet-body'), tag = el.querySelector('.pet-tag'), bubble = el.querySelector('.pet-bubble');

  // ── ตำแหน่ง ──
  const bounds = () => {
    const h = host.getBoundingClientRect(), a = area.getBoundingClientRect();
    return { x: a.left - h.left, y: a.top - h.top, w: a.width, h: a.height };
  };
  const place = (animate = true) => {
    const b = bounds(), w = el.offsetWidth || 60, h = el.offsetHeight || 60, pad = 8;
    const maxX = Math.max(b.x + pad, b.x + b.w - w - pad), maxY = Math.max(b.y + pad, b.y + b.h - h - pad);
    const p = Math.min(1, Math.max(0, pos.p));
    let x, y;
    if (pos.edge === 'left') { x = b.x + pad; y = b.y + pad + p * (maxY - b.y - pad); }
    else if (pos.edge === 'right') { x = maxX; y = b.y + pad + p * (maxY - b.y - pad); }
    else if (pos.edge === 'top') { y = b.y + pad; x = b.x + pad + p * (maxX - b.x - pad); }
    else { y = maxY; x = b.x + pad + p * (maxX - b.x - pad); }
    el.classList.toggle('anim', animate);
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    el.dataset.edge = pos.edge;
  };
  // ปล่อยมือ → หาขอบที่ใกล้สุด
  const snap = (x, y) => {
    const b = bounds(), w = el.offsetWidth, h = el.offsetHeight;
    const cx = x + w / 2, cy = y + h / 2;
    const d = { left: cx - b.x, right: b.x + b.w - cx, top: cy - b.y, bottom: b.y + b.h - cy };
    const edge = Object.keys(d).reduce((a, k) => (d[k] < d[a] ? k : a), 'right');
    const p = edge === 'left' || edge === 'right' ? (y - b.y) / Math.max(1, b.h - h) : (x - b.x) / Math.max(1, b.w - w);
    pos = { ...pos, edge, p: Math.min(1, Math.max(0, p)) };
    savePos(o.room, pos); place(true);
  };

  // ── ลาก / แตะ ──
  let drag = null;
  const onDown = (e) => {
    if (e.button > 0 || e.target.closest('.pet-x, .pet-bubble')) return;
    const m = /translate\((-?\d+)px, (-?\d+)px\)/.exec(el.style.transform) || [0, 0, 0];
    drag = { sx: e.clientX, sy: e.clientY, x: +m[1], y: +m[2], moved: false, id: e.pointerId };
    el.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved) { drag.moved = true; hideBubble(); el.classList.add('drag'); }
    const b = bounds();
    const x = Math.min(b.x + b.w - el.offsetWidth, Math.max(b.x, drag.x + dx)), y = Math.min(b.y + b.h - el.offsetHeight, Math.max(b.y, drag.y + dy));
    el.classList.remove('anim');
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    drag.cx = x; drag.cy = y;
  };
  const onUp = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; el.classList.remove('drag');
    if (d.moved) return snap(d.cx ?? d.x, d.cy ?? d.y);
    if (pos.min) { pos = { ...pos, min: false }; savePos(o.room, pos); paint(); requestAnimationFrame(() => place(true)); return; }
    tap();
  };
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', () => { drag = null; el.classList.remove('drag'); place(true); });
  body.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (pos.min) { pos.min = false; savePos(o.room, pos); paint(); } else tap(); } });
  el.querySelector('.pet-x').addEventListener('click', (e) => { e.stopPropagation(); hideBubble(); pos = { ...pos, min: true }; savePos(o.room, pos); paint(); requestAnimationFrame(() => place(true)); });

  // ── คำพูด ──
  const hideBubble = () => { bubble.hidden = true; clearTimeout(bubbleTimer); };
  const getCtx = async () => {
    if (ctx && Date.now() - ctx.at < 5 * 60e3) return ctx;
    const r = await rpc('pet_context').catch(() => null);
    ctx = { at: Date.now(), ...(r?.ok ? r.data : {}) };
    return ctx;
  };
  const tap = async () => {
    const now = Date.now();
    taps = taps.filter((t) => now - t < 2500).concat(now);
    el.classList.remove('boing'); void el.offsetWidth; el.classList.add('boing');
    const c = await getCtx();
    const line = petSay({ fire, pet: fire?.pet || {}, partner: o.partner, me: S.me, tickle: taps.length >= 4, ctx: c });
    const p = fire?.pet || {}, pending = fire?.restore?.pending;
    bubble.innerHTML = `<p>${esc(line)}</p>${p.stage && p.stage !== 'egg' ? `<div class="pet-acts">
        <button type="button" data-pa="dress">👗 ${L('แต่งตัว', 'Dress')}</button>
        <button type="button" data-pa="name">🏷️ ${p.name ? L('เปลี่ยนชื่อ', 'Rename') : L('ตั้งชื่อ', 'Name')}</button></div>` : ''}
      ${pending ? `<button type="button" class="pet-restore" data-pa="restore">🛟 ${L(`กู้ไฟ (เหลือ ${fire.restore.left}/${fire.restore.max})`, `Restore fire (${fire.restore.left}/${fire.restore.max} left)`)}</button>` : ''}`;
    bubble.hidden = false;
    clearTimeout(bubbleTimer); bubbleTimer = setTimeout(hideBubble, pending ? 12000 : 7000);
  };
  bubble.addEventListener('click', (e) => {
    const a = e.target.closest('[data-pa]')?.dataset.pa; if (!a) return;
    hideBubble();
    if (a === 'dress') wardrobe(); else if (a === 'name') rename(); else if (a === 'restore') restore();
  });
  const outside = (e) => { if (!bubble.hidden && !el.contains(e.target)) hideBubble(); };
  document.addEventListener('pointerdown', outside, true);

  // ── วาด ──
  const paint = () => {
    const p = fire?.pet || { stage: 'egg' }, pend = fire?.restore?.pending;
    el.className = `pet-float st-${p.stage} ${pos.min ? 'min' : ''} ${pend ? 'pend' : ''}`;
    body.innerHTML = pos.min
      ? `<span class="pet-mini">${p.stage === 'egg' ? '🥚' : petArt(p, 40)}</span>${pend ? '<i class="pet-dot"></i>' : ''}`
      : `${petArt(p, window.innerWidth < 700 ? 74 : 86)}${p.stage === 'sleep' ? '<span class="pet-zzz">z<b>z</b><i>z</i></span>' : ''}`;
    const left = p.hatch_at && fire ? Math.max(0, p.hatch_at - (fire.count || 0)) : 0;
    tag.innerHTML = pos.min ? '' : pend ? `<span class="warn">⚠️ ${L('รอกู้ไฟ', 'Restore fire')}</span>`
      : p.stage === 'egg' ? `<span>${left ? L(`อีก ${left} วันฟัก`, `${left} day${left > 1 ? 's' : ''} to hatch`) : L('ไข่', 'Egg')}</span>`
      : `<span>${esc(p.name || L('น้อง', 'Bunny'))}</span>`;
  };
  const onResize = () => place(false);
  window.addEventListener('resize', onResize);

  // ── ตู้เสื้อผ้า (ในแชท) ──
  const wardrobe = async () => {
    const p = fire?.pet; if (!p || p.stage === 'egg') return;
    let outfit = { ...(p.outfit || {}) }, slot = 'head';
    const saved = JSON.stringify(outfit), lockAt = (k) => (setOf(k) - 1) * (p.step || 100);
    const grid = () => `<button class="bn-item none ${!outfit[slot] ? 'on' : ''}" data-it="">${icon('x', 20)}<small>${L('ไม่ใส่', 'None')}</small></button>`
      + itemsOf(slot).map(([k]) => { const lock = setOf(k) > p.sets;
        return `<button class="bn-item ${outfit[slot] === k ? 'on' : ''} ${lock ? 'locked' : ''}" data-it="${k}">${bunnySvg({ [slot]: k }, 56, { gray: lock })}<small>${esc(itemName(k))}</small>
          ${lock ? `<span class="bn-lock">${icon('lock', 12)} ${num(lockAt(k))}</span>` : ''}</button>`; }).join('');
    await modal({ title: L(`แต่งตัว${p.name ? ' ' + p.name : 'น้อง'}`, `Dress ${p.name || 'the bunny'}`), wide: true, body: `
      <div class="pet-ward"><div class="pet-ward-prev" id="pwPrev">${bunnySvg(outfit, 150)}</div>
        <div class="pet-ward-side"><div class="seg seg-scroll" id="pwTabs">${SLOTS.map((s) => `<button data-slot="${s}" class="${s === slot ? 'on' : ''}">${slotName(s)}</button>`).join('')}</div>
          <div class="bn-grid pet-grid" id="pwGrid">${grid()}</div>
          <p class="muted small" style="margin:8px 2px 0">${L(`ปลดแล้ว ${p.sets}/${p.max_sets} ชุด ตามไฟของคู่นี้ (${num(fire.count)} ดวง) · ไฟดับ = ชุดล็อกคืน`, `${p.sets}/${p.max_sets} sets unlocked by this pair's fire (${num(fire.count)}) · fire out = sets lock again`)}</p></div></div>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: '' }, { label: L('ใส่ชุดนี้', 'Wear it'), kind: 'primary', value: 'save' }],
      onOpen: (m) => {
        const repaint = () => { m.querySelector('#pwPrev').innerHTML = bunnySvg(outfit, 150); m.querySelector('#pwGrid').innerHTML = grid();
          m.querySelectorAll('#pwTabs [data-slot]').forEach((b) => b.classList.toggle('on', b.dataset.slot === slot)); };
        m.addEventListener('click', (e) => {
          const t = e.target.closest('[data-slot]'); if (t) { slot = t.dataset.slot; return repaint(); }
          const it = e.target.closest('[data-it]'); if (!it) return;
          const k = it.dataset.it;
          if (k && setOf(k) > p.sets) return toast(L(`ยังล็อก — ปลดเมื่อไฟคู่นี้ถึง ${num(lockAt(k))}`, `Locked — unlocks at ${num(lockAt(k))} fires`), 'bad');
          if (k) outfit[slot] = k; else delete outfit[slot];
          repaint();
        });
      } }).then(async (v) => {
      if (v !== 'save' || JSON.stringify(outfit) === saved) return;
      const r = await rpc('pet_dress', { p_room: o.room, p_outfit: Object.fromEntries(SLOTS.map((s) => [s, outfit[s] || null])) });
      if (report(r, L('น้องใส่ชุดใหม่แล้ว 👗', 'New outfit on 👗'))) o.onChange?.();
    });
  };
  const rename = async () => {
    const p = fire?.pet; if (!p || p.stage === 'egg') return;
    const name = await modal({ title: L('ตั้งชื่อน้อง', 'Name the bunny'), body: `<label class="field"><span>${L('ชื่อน้อง (ไม่เกิน 20 ตัวอักษร) — ทั้งคู่เห็นชื่อเดียวกัน', 'Name (max 20) — you both see it')}</span>
      <input class="input" id="pnIn" maxlength="20" value="${esc(p.name || '')}" placeholder="${L('เช่น ปุยฝ้าย', 'e.g. Fluffy')}"></label>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: '' }, { label: L('บันทึก', 'Save'), kind: 'primary', run: (m) => m.querySelector('#pnIn').value.trim() }],
      onOpen: (m) => { const i = m.querySelector('#pnIn'); i.select(); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); m.querySelector('.btn.primary')?.click(); } }); } });
    if (!name || typeof name !== 'string' || name === p.name) return;
    const r = await rpc('pet_name', { p_room: o.room, p_name: name });
    if (report(r, L(`ตั้งชื่อน้องว่า “${name}” แล้ว`, `Named “${name}”`))) o.onChange?.();
  };
  const restore = async () => {
    const R = fire?.restore; if (!R?.pending) return;
    const v = await modal({ title: L('กู้ไฟ 🛟', 'Restore the fire 🛟'), body: `<p>${L(`ไฟไม่ครบเมื่อ ${dm(R.missed)} — กู้ได้ถึง 23:59 น. ${dm(R.until)}`, `The fire was missed on ${dm(R.missed)} — restore by 23:59 on ${dm(R.until)}`)}</p>
      <p class="muted small">${L(`ใช้โควต้ากู้ของคู่นี้ 1 ครั้ง (เดือนนี้เหลือ ${R.left}/${R.max}) · ไฟ ${num(fire.count)} ดวงจะยังอยู่ ส่วนวันที่พลาดไม่นับเพิ่ม · ไม่กู้ = น้องกลับเป็นไข่`, `Uses 1 of this pair's restores (${R.left}/${R.max} left this month) · your ${num(fire.count)} fires stay, the missed day doesn't add · no restore = the bunny turns back into an egg`)}</p>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: '' }, { label: L('กู้ไฟเลย', 'Restore'), kind: 'primary', value: 'ok' }] });
    if (v !== 'ok') return;
    const r = await rpc('fire_restore', { p_room: o.room });
    if (report(r, L('กู้ไฟแล้ว! 🔥', 'Fire restored! 🔥'))) o.onChange?.(r.data);
  };

  paint(); requestAnimationFrame(() => place(false));
  return {
    el,
    update(f) { fire = f; const st = f?.pet?.stage; paint(); requestAnimationFrame(() => place(false)); el.hidden = !f; return st; },
    say: tap,
    destroy() { window.removeEventListener('resize', onResize); document.removeEventListener('pointerdown', outside, true); clearTimeout(bubbleTimer); el.remove(); },
  };
}

// ── บรรทัดระบบในแชท (kind='pet') ────────────────────────────────────────────────
const EN = {
  hatch: () => '🐣 3 days of fire — your bunny hatched! Give it a name and an outfit',
  dress: (m) => `👗 ${m.name} dressed ${m.pet || 'the bunny'}`,
  name: (m) => `🏷️ ${m.name} named the bunny “${m.meta.name}”`,
  level: (m) => [m.meta.tier ? `🔥 ${m.meta.tier}-day fire! New level` : '', m.meta.set_up ? `👗 Outfit set ${m.meta.sets} unlocked — 10 new items per slot` : ''].filter(Boolean).join(' · '),
  pending: (m) => `⚠️ Fire missed on ${dm(m.meta.missed)} — restore it by 23:59 on ${dm(m.meta.until)} (${m.meta.left}/${m.meta.max} left this month) or the bunny turns back into an egg`,
  restored: (m) => `🛟 ${m.name} restored the fire! ${m.meta.count} days kept (${m.meta.left}/${m.meta.max} restores left this month)`,
  theme: (m) => `🎨 ${m.meta.name || m.name} changed the chat theme`,
  dead: (m) => `💨 The fire went out (${m.meta.count} days). The bunny is an egg again 🥚 — chat 3 days to hatch it`,
};
export function petLineHtml(m) {
  const ev = m.meta?.ev, en = S.prefs?.lang === 'en' && EN[ev] ? EN[ev](m) : '';
  const art = ev === 'dress' && m.meta?.outfit ? `<span class="sys-pet">${bunnySvg(m.meta.outfit, 26)}</span>` : ev === 'hatch' ? `<span class="sys-pet">${bunnySvg({}, 24)}</span>` : '';
  return `<div class="sys-line ev-${esc(ev || 'x')}" data-id="${m.id}"><span>${art}${esc(en || m.body)}</span></div>`;
}
