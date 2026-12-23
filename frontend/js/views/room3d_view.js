// js/views/room3d_view.js — 🧊 หน้าต่างดูบ้านแบบ 3D (Phase 2 · #0272)
//   เปิดทับหน้า My Room: ห้อง + เฟอร์นิเจอร์จริงของบ้านนี้ในโมเดล 3D · หมุน 360° · ซูม · ปรับกราฟิก 3 ระดับ
//   #0273 (Phase 3): ตัวละคร 3D ของเรายืนในบ้าน + ปุ่มลองท่า ยืน/เดิน/นั่ง/นอน (เดินจริง/ใช้ของ/ตกแต่ง ใน Phase 4–6)
import { L, esc, toast } from '../core/ui.js';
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
      <div class="r3d-title"><b>🧊 ${esc(data.title || L('บ้าน 3D', '3D House'))}</b><small>${L('ทดลอง · การเดินและการใช้ของจะตามมาเฟสถัดไป', 'Preview · walking & using furniture coming next')}</small></div>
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
      <div class="r3d-row" id="r3dPose" hidden>
        <button type="button" class="r3d-btn on" data-pose="idle" title="${L('ยืน', 'Stand')}">🧍<span>${L('ยืน', 'Stand')}</span></button>
        <button type="button" class="r3d-btn" data-pose="walk" title="${L('เดิน', 'Walk')}">🚶<span>${L('เดิน', 'Walk')}</span></button>
        <button type="button" class="r3d-btn" data-pose="sit" title="${L('นั่ง', 'Sit')}">🪑<span>${L('นั่ง', 'Sit')}</span></button>
        <button type="button" class="r3d-btn" data-pose="sleep" title="${L('นอน', 'Sleep')}">🛏️<span>${L('นอน', 'Sleep')}</span></button>
        <button type="button" class="r3d-btn" data-pose="turn" title="${L('หันตัว', 'Turn')}">🔄</button>
      </div>
      <small class="r3d-fps" id="r3dFps">—</small>
    </aside>
    <div class="r3d-hint">${L('ลากเพื่อหมุน · ล้อเมาส์/2 นิ้วเพื่อซูม · 2 นิ้วบิดเพื่อหมุน', 'Drag to rotate · wheel/pinch to zoom · twist to rotate')}</div>`;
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
    eng?.destroy();
    el.remove();
    openNow = null;
    onClose?.();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (!eng) return;
    const k = e.key.toLowerCase();
    if (k === 'q') eng.rotateBy(-45); else if (k === 'e') eng.rotateBy(45);
    else if (k === '+' || k === '=') eng.setZoom(eng.getCam().zoom * 1.15);
    else if (k === '-') eng.setZoom(eng.getCam().zoom / 1.15);
    else return;
    e.preventDefault(); e.stopPropagation();
  };
  window.addEventListener('keydown', onKey, true);

  let facing = 0;
  el.addEventListener('click', (e) => {
    const ps = e.target.closest('[data-pose]');
    if (ps && eng) {
      const ch = eng.getCharacter('me');
      if (!ch) return;
      const k = ps.dataset.pose;
      if (k === 'turn') { facing += Math.PI / 2; ch.setFacing(facing); return; }
      ch.setMoving(k === 'walk');
      ch.setPose(k === 'walk' ? 'idle' : k);
      const { RW, RD } = eng.roomSize();
      // นั่ง: ยกตัวขึ้นเท่าเก้าอี้ (ตัวอย่าง) · นอน/ยืน: บนพื้น
      eng.setCharacterPos('me', RW / 2, RD - 1, facing, k === 'sit' ? 0.24 : 0);
      eng.setFocus(RW / 2, RD - 1);
      if (eng.getCam().zoom < 2.6) eng.setZoom(3.4);
      el.querySelectorAll('[data-pose]').forEach((b) => b.classList.toggle('on', b === ps && k !== 'turn'));
      return;
    }
    const g = e.target.closest('[data-gfx]');
    if (g && eng) { eng.setGfx(g.dataset.gfx); return; }
    const b = e.target.closest('[data-r3]');
    if (!b) return;
    const a = b.dataset.r3;
    if (a === 'close') return close();
    if (!eng) return;
    if (a === 'rotl') eng.rotateBy(-45);
    else if (a === 'rotr') eng.rotateBy(45);
    else if (a === 'zin') eng.setZoom(eng.getCam().zoom * 1.2);
    else if (a === 'zout') eng.setZoom(eng.getCam().zoom / 1.2);
    else if (a === 'reset') eng.resetCam();
  });

  const api = { close, get engine() { return eng; } };
  openNow = api;
  try {
    const { createRoom3D } = await import('./room_engine_3d.js');
    eng = await createRoom3D(box, data, {
      onStats: (s) => { if (fpsEl) fpsEl.textContent = `${s.fps} fps · ${s.calls} draw · ${Math.round(s.tris / 100) / 10}k tris`; },
      onGfxChange: markGfx,
      onAutoTier: (t) => { markGfx(t); if (t === 'fast') toast(L('⚡ ปรับเป็นโหมดลื่นสุดให้อัตโนมัติ (เปลี่ยนได้ที่ปุ่มขวาบน)', '⚡ Switched to Smooth mode automatically'), 'ok', 3200); },
      onContextLost: () => { toast(L('การ์ดจอหยุดทำงานชั่วคราว ปิดแล้วเปิด 3D ใหม่อีกครั้งนะ', 'Graphics context lost — reopen 3D'), 'bad', 4000); },
    });
    if (closed) { eng.destroy(); return null; }
    el.querySelector('#r3dLoad')?.remove();
    markGfx(eng.getGfx());
    if (data.avatar) {
      const { RW, RD } = eng.roomSize();
      await eng.addCharacter('me', data.avatar, { x: RW / 2, z: RD - 1, facing: 0, nick: data.nick || '', isMe: true });
      el.querySelector('#r3dPose').hidden = false;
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
