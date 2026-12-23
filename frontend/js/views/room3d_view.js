// js/views/room3d_view.js — 🧊 หน้าต่างดูบ้านแบบ 3D (Phase 2 · #0272)
//   เปิดทับหน้า My Room: ห้อง + เฟอร์นิเจอร์จริงของบ้านนี้ในโมเดล 3D · หมุน 360° · ซูม · ปรับกราฟิก 3 ระดับ
//   #0273 (Phase 3): ตัวละคร 3D ของเรา · #0275 (Phase 4): แตะพื้น = เดินอ้อมของ · แตะเฟอร์นิเจอร์ = ใช้ (นั่ง/นอน/ดูทีวี/ทำอาหาร…) · WASD · ปุ่มลุก · กล้องตามตัว
//   Shift+T = ทดสอบอัตโนมัติทุกชิ้นที่ใช้ได้ × 4 ทิศ (room3d_selftest.js)
import { L, esc, toast } from '../core/ui.js';
import { ACT_TH } from '../core/room_models.js';
import { GFX, supportsWebGL } from './room_engine_3d.js';

let openNow = null;

/**
 * @param {{room:object, catalog:object[], placements:object[], title?:string, avatar?:object, nick?:string}} data
 * @param {{onClose?:Function}} opts
 */
export async function openRoom3DView(data, { onClose } = {}) {
  if (openNow) return openNow;
  if (!supportsWebGL()) { toast(L('เครื่องนี้เปิดภาพ 3D ไม่ได้ (ไม่รองรับ WebGL) — ใช้มุมมองเดิมต่อได้เลย', 'This device cannot show 3D (no WebGL)'), 'bad', 4200); return null; }

  const el = document.createElement('div');
  el.className = 'r3d-ov';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', L('บ้าน 3D', '3D House'));
  el.innerHTML = `
    <div class="r3d-box" id="r3dBox"><div class="r3d-load" id="r3dLoad"><div class="r3d-spin"></div><b>${L('กำลังสร้างบ้าน 3D…', 'Building your 3D house…')}</b></div></div>
    <header class="r3d-top">
      <div class="r3d-title"><b>🧊 ${esc(data.title || L('บ้าน 3D', '3D House'))}</b><small>${L('ทดลอง · แตะพื้นเพื่อเดิน แตะเฟอร์นิเจอร์เพื่อใช้', 'Preview · tap floor to walk, tap furniture to use')}</small></div>
      <button type="button" class="r3d-btn" data-r3="close" title="${L('ปิด (Esc)', 'Close (Esc)')}">✕</button>
    </header>
    <aside class="r3d-ctl">
      <div class="r3d-seg" role="radiogroup" aria-label="${L('ระดับกราฟิก', 'Graphics')}">
        ${Object.entries(GFX).map(([k, g]) => `<button type="button" class="r3d-btn" data-gfx="${k}" title="${esc(L(g.name_th, g.name_en))}">${g.label}<span>${esc(L(g.name_th, g.name_en))}</span></button>`).join('')}
      </div>
      <div class="r3d-row">
        <button type="button" class="r3d-btn" data-r3="rotl" title="${L('หมุนซ้าย (Q)', 'Rotate left (Q)')}">↺</button>
        <button type="button" class="r3d-btn" data-r3="zin" title="${L('ซูมเข้า (+)', 'Zoom in')}">＋</button>
        <button type="button" class="r3d-btn" data-r3="zout" title="${L('ซูมออก (−)', 'Zoom out')}">−</button>
        <button type="button" class="r3d-btn" data-r3="rotr" title="${L('หมุนขวา (E)', 'Rotate right (E)')}">↻</button>
        <button type="button" class="r3d-btn" data-r3="reset" title="${L('มุมเริ่มต้น', 'Reset view')}">⌖</button>
      </div>
      <div class="r3d-row">
        <button type="button" class="r3d-btn on" data-r3="follow" id="r3dFollow" title="${L('กล้องตามตัวละคร', 'Follow camera')}">🎯<span>${L('ตามตัว', 'Follow')}</span></button>
      </div>
      <small class="r3d-fps" id="r3dFps">—</small>
    </aside>
    <div class="r3d-status" id="r3dStatus" hidden><span id="r3dStTxt"></span><button type="button" class="r3d-btn" data-r3="stand" id="r3dStand" hidden>⬆️ ${L('ลุกขึ้น', 'Stand up')}</button></div>
    <div class="r3d-hint">${L('แตะพื้น = เดิน · แตะของ = ใช้ · WASD เดิน · ลากหมุนกล้อง · ล้อ/2 นิ้วซูม', 'Tap floor = walk · tap item = use · WASD · drag to rotate · wheel/pinch to zoom')}</div>`;
  document.body.appendChild(el);

  const box = el.querySelector('#r3dBox');
  const fpsEl = el.querySelector('#r3dFps');
  let eng = null;
  let closed = false;

  const markGfx = (t) => el.querySelectorAll('[data-gfx]').forEach((b) => b.classList.toggle('on', b.dataset.gfx === t));
  const close = () => {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('keyup', onKeyUp, true);
    eng?.destroy();
    el.remove();
    openNow = null;
    onClose?.();
  };
  let followOn = true;
  const held = new Set();
  const pushMove = () => {
    if (!eng?.getCharacter('me')) return;
    const dx = (held.has('d') || held.has('arrowright') ? 1 : 0) - (held.has('a') || held.has('arrowleft') ? 1 : 0);
    const dz = (held.has('s') || held.has('arrowdown') ? 1 : 0) - (held.has('w') || held.has('arrowup') ? 1 : 0);
    eng.moveInput('me', dx, dz);
  };
  const MOVE = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
  const onKeyUp = (e) => { const k = e.key.toLowerCase(); if (MOVE.has(k)) { held.delete(k); pushMove(); } };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (!eng) return;
    const k = e.key.toLowerCase();
    if (MOVE.has(k)) { held.add(k); pushMove(); e.preventDefault(); e.stopPropagation(); return; }
    if (k === 't' && e.shiftKey) { e.preventDefault(); runSelfTest(); return; }
    if (k === 'q') eng.rotateBy(-45); else if (k === 'e') eng.rotateBy(45);
    else if (k === '+' || k === '=') eng.setZoom(eng.getCam().zoom * 1.15);
    else if (k === '-') eng.setZoom(eng.getCam().zoom / 1.15);
    else return;
    e.preventDefault(); e.stopPropagation();
  };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKeyUp, true);

  el.addEventListener('click', (e) => {
    const g = e.target.closest('[data-gfx]');
    if (g && eng) { eng.setGfx(g.dataset.gfx); return; }
    const b = e.target.closest('[data-r3]');
    if (!b) return;
    const a = b.dataset.r3;
    if (a === 'close') return close();
    if (!eng) return;
    if (a === 'stand') { eng.standUp('me'); return; }
    if (a === 'follow') { followOn = !followOn; b.classList.toggle('on', followOn); eng.setFollow(followOn ? 'me' : null); return; }
    if (a === 'rotl') eng.rotateBy(-45);
    else if (a === 'rotr') eng.rotateBy(45);
    else if (a === 'zin') eng.setZoom(eng.getCam().zoom * 1.2);
    else if (a === 'zout') eng.setZoom(eng.getCam().zoom / 1.2);
    else if (a === 'reset') eng.resetCam();
  });

  const stEl = el.querySelector('#r3dStatus'), stTxt = el.querySelector('#r3dStTxt'), stBtn = el.querySelector('#r3dStand');
  const ACT_IC = { sit: '🪑', bed: '🛏️', tv: '📺', cook: '🍳', fridge: '🧊', coffee: '☕', work: '💻', read: '📖', music: '🎵', shower: '🚿', bath: '🛁', wash: '🧺', sink: '🫧', wardrobe: '👕' };
  const POSE_TH = { sit: L('🪑 นั่งอยู่', '🪑 Sitting'), lie: L('🛏️ นอนอยู่', '🛏️ Lying down'), use: L('✨ กำลังใช้', '✨ Using'), idle: '' };
  function showStatus(st) {
    if (!stEl) return;
    const using = st.state === 'using' || st.state === 'enter';
    const actName = st.act ? L(ACT_TH[st.act] || st.act, st.act) : '';
    let txt = '';
    if (st.state === 'approach') txt = `🚶 ${L('กำลังไป', 'Going to')} ${actName}…`;
    else if (using) txt = `${ACT_IC[st.act] || POSE_TH[st.pose] || '✨'} ${actName}`;
    stEl.hidden = !txt;
    stTxt.textContent = txt;
    stBtn.hidden = !using;
  }
  async function runSelfTest() {
    toast(L('🧪 กำลังทดสอบทุกชิ้นที่ใช้ได้ × 4 ทิศ…', '🧪 Self-test running…'), 'ok', 2000);
    const { runRoom3DSelfTest } = await import('./room3d_selftest.js');
    const rep = await runRoom3DSelfTest(data.catalog || []);
    console.log('[room3d selftest]', rep);
    toast(rep.fail ? L(`🧪 ไม่ผ่าน ${rep.fail}/${rep.total} (ดูรายละเอียดใน Console)`, `🧪 ${rep.fail}/${rep.total} failed (see console)`) : L(`🧪 ผ่านครบ ${rep.total}/${rep.total} ✅`, `🧪 All ${rep.total} passed ✅`), rep.fail ? 'bad' : 'ok', 5000);
  }

  const api = { close, get engine() { return eng; } };
  openNow = api;
  try {
    const { createRoom3D } = await import('./room_engine_3d.js');
    eng = await createRoom3D(box, data, {
      onStats: (s) => { if (fpsEl) fpsEl.textContent = `${s.fps} fps · ${s.calls} draw · ${Math.round(s.tris / 100) / 10}k tris`; },
      onGfxChange: markGfx,
      onAutoTier: (t) => { markGfx(t); if (t === 'fast') toast(L('⚡ ปรับเป็นโหมดลื่นสุดให้อัตโนมัติ (เปลี่ยนได้ที่ปุ่มขวาบน)', '⚡ Switched to Smooth mode automatically'), 'ok', 3200); },
      onTap: (hit) => {
        if (!eng?.getCharacter('me')) return;
        if (hit.type === 'floor') eng.walkTo('me', hit.x, hit.z);
        else if (hit.type === 'item') eng.interact('me', hit.index);
      },
      onActorState: (id, st) => { if (id === 'me') showStatus(st); },
      onActorFail: (id, why) => {
        if (id !== 'me') return;
        toast(why === 'seat_taken' ? L('ที่นั่งนี้มีคนใช้อยู่แล้ว 🙏', 'That seat is taken') : L('เดินไปตรงนั้นไม่ได้ (มีของขวาง)', 'Cannot reach there'), 'bad', 1800);
      },
      onAct: (id, act) => { if (id === 'me' && act === 'wardrobe') toast(L('👕 ตู้เสื้อผ้า — เปิดแต่งตัวได้จากปุ่มตู้เสื้อผ้าในบ้าน (จะเชื่อมใน 3D เฟสถัดไป)', 'Wardrobe — dress up from the house wardrobe'), 'ok', 2400); },
      onContextLost: () => { toast(L('การ์ดจอหยุดทำงานชั่วคราว ปิดแล้วเปิด 3D ใหม่อีกครั้งนะ', 'Graphics context lost — reopen 3D'), 'bad', 4000); },
    });
    if (closed) { eng.destroy(); return null; }
    el.querySelector('#r3dLoad')?.remove();
    markGfx(eng.getGfx());
    if (data.avatar) {
      const sp = eng.doorSpawn();
      await eng.addCharacter('me', data.avatar, { x: sp.x, z: sp.z, facing: Math.PI, nick: data.nick || '', isMe: true });
      eng.setFollow('me');
    }
    eng.canvas.focus({ preventScroll: true });
  } catch (err) {
    console.warn('[room3d]', err);
    toast(L('เปิดบ้าน 3D ไม่สำเร็จ ลองใหม่อีกครั้ง หรือใช้มุมมองเดิมได้', 'Could not open 3D view'), 'bad', 4200);
    close();
    return null;
  }
  return api;
}

/** ปิดหน้าต่าง 3D ถ้าเปิดอยู่ (เรียกตอนออกจากหน้า My Room) */
export function closeRoom3DView() { openNow?.close(); }
