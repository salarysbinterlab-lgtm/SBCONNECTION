// js/views/myroom.js — 🏡 SB My Room (SB House 4D/5D) — Phase 3: Full-Screen 24×16 Room + 360° Camera + Zoom + Cross-Device HUD
import { rpc } from '../core/api.js';
import { L, esc, num, report, toast, $ } from '../core/ui.js';
import { go } from '../core/router.js';
import { BILL_IMG, openBucksWalletModal } from '../core/bucks.js';
import { createRoomEngine } from './room_engine.js';
import { createRoomBuilder } from './room_builder.js';

export default async function myroom(view, ownerParam) {
  view.innerHTML = `<div class="mr-stage"><div class="mr-loading"><div class="skel" style="width:260px;height:140px;border-radius:18px"></div></div></div>`;
  const r = await rpc('room_enter', { p_owner_emp: ownerParam ? decodeURIComponent(ownerParam) : null });
  if (!view.isConnected) return;
  if (!report(r)) { go('games'); return; }

  const d = r.data;
  const rm = d.room;
  let nearbyItem = null;
  let builder = null;

  view.innerHTML = `
    <div class="mr-stage" id="mrStage">
      <canvas id="mrCv" class="mr-cv"></canvas>

      <!-- Top HUD Bar -->
      <header class="mr-top">
        <div class="mr-title-pill">
          <span>🏡</span>
          <div>
            <b id="mrNameLbl">${esc(rm.room_name)}</b>
            <small>${rm.width}×${rm.height} · 👥 <span id="mrPop">1</span>/15</small>
          </div>
        </div>
        <div class="mr-top-r">
          <button type="button" class="mr-pill bb-pill" id="mrBucks" title="${L('กระเป๋าธนบัตรกระต่าย', 'Bunny Bucks Wallet')}">
            <img src="${BILL_IMG}" alt=""><b>${num(d.balance)}</b>
          </button>
          <button type="button" class="mr-pill danger" id="mrExit">🚪 ${L('ออกจากบ้าน', 'Exit')}</button>
        </div>
      </header>

      <!-- Camera 4D/5D & 360° Controls (ขวาบน) -->
      <aside class="mr-cam-bar" aria-label="Camera 360 & Zoom">
        <div class="mr-cam-row">
          <button type="button" class="mr-cbtn" id="mrZoomIn" title="${L('ซูมเข้า (+)', 'Zoom In')}">＋</button>
          <span class="mr-cval" id="mrZoomLbl">100%</span>
          <button type="button" class="mr-cbtn" id="mrZoomOut" title="${L('ซูมออก (-)', 'Zoom Out')}">−</button>
        </div>
        <div class="mr-cam-row">
          <button type="button" class="mr-cbtn" id="mrRotL" title="${L('หมุนซ้าย 45° (Q)', 'Rotate Left')}">↺</button>
          <span class="mr-cval" id="mrAngLbl">0°</span>
          <button type="button" class="mr-cbtn" id="mrRotR" title="${L('หมุนขวา 45° (E)', 'Rotate Right')}">↻</button>
        </div>
        <input type="range" class="mr-rot-slider" id="mrRotSlider" min="0" max="360" value="0" aria-label="360 Rotate">
        <div class="mr-cam-row">
          <button type="button" class="mr-cbtn wide on" id="mrTiltBtn" title="${L('สลับมุมมอง 5D เอียง / 2.5D', 'Toggle 5D Tilt')}">5D</button>
          <button type="button" class="mr-cbtn wide" id="mrResetCam" title="${L('รีเซ็ตมุมกล้อง', 'Reset Camera')}">⌖</button>
        </div>
      </aside>

      <!-- ปุ่มโต้ตอบอัตโนมัติเมื่อเดินใกล้ตู้เสื้อผ้า / เฟอร์นิเจอร์ -->
      <button type="button" class="mr-interact" id="mrInteract" hidden>✨ <span id="mrIntTxt"></span></button>

      <!-- Bottom Control Bar (PC + มือถือแนวตั้ง/แนวนอน + Tablet) -->
      <footer class="mr-bottom">
        <div class="mr-joy" id="mrJoy" aria-label="${L('จอยสติ๊กเดิน', 'Move Joystick')}">
          <div class="mr-joy-knob" id="mrJoyKnob"></div>
        </div>
        <nav class="mr-dock">
          <button type="button" class="mr-dbtn" id="mrMic" title="${L('เปิด/ปิดไมค์', 'Voice Mic')}"><i>🎤</i><span>${L('ไมค์', 'Mic')}</span></button>
          <button type="button" class="mr-dbtn" id="mrChat" title="${L('แชทในห้อง', 'Room Chat')}"><i>💬</i><span>${L('แชท', 'Chat')}</span></button>
          <button type="button" class="mr-dbtn" id="mrSticker" title="${L('ส่งสติ๊กเกอร์กระต่าย', 'Stickers')}"><i>🐰</i><span>${L('สติ๊กเกอร์', 'Sticker')}</span></button>
          <button type="button" class="mr-dbtn" id="mrGame" title="${L('ตั้งวงเล่นเกม', 'Play Game')}"><i>🎮</i><span>${L('เล่นเกม', 'Game')}</span></button>
          ${d.is_owner ? `<button type="button" class="mr-dbtn accent" id="mrBuild" title="${L('ตกแต่งห้อง', 'Build Mode')}"><i>🔨</i><span>${L('ตกแต่ง', 'Build')}</span></button>` : ''}
          <button type="button" class="mr-dbtn" id="mrShop" title="${L('ร้านค้า My House', 'Shop')}"><i>🛒</i><span>${L('ร้านค้า', 'Shop')}</span></button>
          <button type="button" class="mr-dbtn" id="mrFriends" title="${L('เยี่ยมบ้านเพื่อน', 'Visit Friends')}"><i>🏡</i><span>${L('บ้านเพื่อน', 'Visit')}</span></button>
        </nav>
      </footer>

      <div class="mr-hint">${L('PC: WASD/คลิกพื้นเดิน · ล้อเมาส์ซูม · คลิกขวา/Q/E หมุน 360° | มือถือ: จอยซ้าย/แตะพื้น · 2 นิ้วซูมและหมุน 360°', 'PC: WASD/Click walk · Wheel zoom · Right-drag/Q/E 360° | Touch: Joystick/Tap · 2-finger pinch & twist')}</div>
    </div>`;

  const cv = $('#mrCv', view);
  const zoomLbl = $('#mrZoomLbl', view);
  const angLbl = $('#mrAngLbl', view);
  const rotSlider = $('#mrRotSlider', view);
  const tiltBtn = $('#mrTiltBtn', view);
  const intBtn = $('#mrInteract', view);
  const intTxt = $('#mrIntTxt', view);

  const eng = createRoomEngine(cv, d, {
    onCamChange: ({ zoom, angle, tilt5D }) => {
      if (zoomLbl) zoomLbl.textContent = Math.round(zoom * 100) + '%';
      const a = Math.round(angle) % 360;
      if (angLbl) angLbl.textContent = a + '°';
      if (rotSlider && document.activeElement !== rotSlider) rotSlider.value = String(a);
      if (tiltBtn) { tiltBtn.classList.toggle('on', tilt5D); tiltBtn.textContent = tilt5D ? '5D' : '2.5D'; }
    },
    onNearbyChange: (p) => {
      nearbyItem = p;
      if (!intBtn) return;
      if (!p) { intBtn.hidden = true; return; }
      const map = {
        wardrobe: L('เปิดตู้เสื้อผ้า (แต่งตัว)', 'Open Wardrobe'),
        lamp: L('เปิด/ปิดไฟ', 'Toggle Lamp'),
        tv: L('เปิด/ปิดทีวี', 'Toggle TV'),
        sit: L('นั่งพักผ่อน', 'Sit Down'),
        bed: L('นอนพักบนเตียง', 'Rest on Bed'),
      };
      intTxt.textContent = map[p.cat.interact] || p.cat.name_th;
      intBtn.hidden = false;
    },
    onBuildChange: () => builder?.refresh(),
    onBuildWarn: () => toast(L('วางตรงนี้ไม่ได้ (ติดขอบห้อง / ทับเฟอร์นิเจอร์ / ขวางประตู)', 'Cannot place here (blocked)'), 'bad', 1800),
  });

  // ── Virtual Joystick (รองรับทั้ง Touch มือถือ/Tablet และ Mouse PC) ──
  const joyEl = $('#mrJoy', view), knob = $('#mrJoyKnob', view);
  let joyPid = null;
  const updateJoy = (cx, cy) => {
    const rct = joyEl.getBoundingClientRect();
    const ox = rct.left + rct.width / 2, oy = rct.top + rct.height / 2;
    const maxR = rct.width * 0.36;
    let dx = cx - ox, dy = cy - oy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    eng.setJoy(dx / maxR, dy / maxR);
  };
  const resetJoy = () => { joyPid = null; knob.style.transform = ''; eng.setJoy(0, 0); };
  joyEl.addEventListener('pointerdown', (e) => { joyPid = e.pointerId; joyEl.setPointerCapture(e.pointerId); updateJoy(e.clientX, e.clientY); });
  joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyPid) updateJoy(e.clientX, e.clientY); });
  joyEl.addEventListener('pointerup', (e) => { if (e.pointerId === joyPid) resetJoy(); });
  joyEl.addEventListener('pointercancel', resetJoy);

  // ── Camera & HUD Clicks ──
  rotSlider.addEventListener('input', (e) => eng.setAngle(Number(e.target.value)));
  view.addEventListener('click', (e) => {
    if (e.target.closest('#mrZoomIn')) return eng.setZoom(eng.getCam().zoom + 0.2);
    if (e.target.closest('#mrZoomOut')) return eng.setZoom(eng.getCam().zoom - 0.2);
    if (e.target.closest('#mrRotL')) return eng.setAngle(eng.getCam().angle - 45);
    if (e.target.closest('#mrRotR')) return eng.setAngle(eng.getCam().angle + 45);
    if (e.target.closest('#mrTiltBtn')) return eng.toggleTilt5D();
    if (e.target.closest('#mrResetCam')) return eng.resetCam();
    if (e.target.closest('#mrBucks')) return openBucksWalletModal();
    if (e.target.closest('#mrExit')) return go('games');
    if (e.target.closest('#mrInteract') && nearbyItem) {
      const act = nearbyItem.cat.interact;
      if (act === 'lamp' || act === 'tv') {
        eng.togglePlacementLit(nearbyItem.id);
        toast(`✨ ${L('สลับเปิด/ปิดแล้ว!', 'Toggled!')}`, 'ok', 1500);
      } else if (act === 'wardrobe') {
        toast(`🚪 ${L('ตู้เสื้อผ้าหลักพร้อมแต่งตัว 8 ส่วนใน Phase 5!', 'Avatar Studio unlocks in Phase 5!')}`, 'info');
      } else {
        toast(`🛋️ ${L('กำลังพักผ่อนในบ้านแสนอบอุ่น~', 'Relaxing in your cozy house~')}`, 'ok', 1800);
      }
      return;
    }
    if (e.target.closest('#mrBuild')) {
      if (builder) return;
      const stage = $('#mrStage', view), bot = $('.mr-bottom', view);
      if (bot) bot.hidden = true;
      if (intBtn) intBtn.hidden = true;
      builder = createRoomBuilder(stage, d, eng, {
        onSaved: (snap) => {
          const nl = $('#mrNameLbl', view);
          if (nl && snap?.room_name) nl.textContent = snap.room_name;
        },
        onClose: () => {
          builder = null;
          if (bot) bot.hidden = false;
        },
      });
      return;
    }
    if (e.target.closest('#mrShop')) return toast(`🛒 ${L('ร้านค้า SB House Shop (ซื้อด้วยธนบัตรกระต่าย) จะเปิดใน Phase 7!', 'SB House Shop unlocks in Phase 7!')}`, 'info');
    if (e.target.closest('#mrMic') || e.target.closest('#mrChat') || e.target.closest('#mrSticker') || e.target.closest('#mrGame') || e.target.closest('#mrFriends')) {
      return toast(`✨ ${L('ระบบ Real-time 15 คน · ไมค์ · แชท+สติ๊กเกอร์ · จอยเกมในบ้าน จะเปิดใน Phase 6!', 'Multiplayer 15p, Voice, Stickers & In-House Games unlock in Phase 6!')}`, 'info');
    }
  });

  document.body.classList.add('mr-full');
  return () => {
    builder?.destroy();
    document.body.classList.remove('mr-full');
    eng.destroy();
  };
}
