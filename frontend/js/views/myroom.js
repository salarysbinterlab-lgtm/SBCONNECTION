// js/views/myroom.js — 🏡 SB My Room — ห้อง 3D เต็มตัว (#0276 · 3D Phase 6: เลิกใช้ห้อง 2.5D) + 360° Camera + Zoom + Cross-Device HUD
//   #0273: ส่งตัวละครของเราเข้าไปในบ้าน 3D ด้วย · #0272 (3D Phase 2): ปุ่ม 🧊 ดูแบบ 3D เปิดห้องเดียวกันในโมเดล 3D (โหลด three.js เฉพาะตอนกด · หยุดวาดห้อง 2.5D ระหว่างเปิด)
import { rpc } from '../core/api.js';
import { L, esc, num, report, toast, $ } from '../core/ui.js';
import { go } from '../core/router.js';
import { BILL_IMG, openBucksWalletModal } from '../core/bucks.js';
import { createRoomEngine3D, supportsWebGL, GFX } from './room3d_room.js';
import { loadSettings, openRoomSettings } from './room3d_settings.js';
import { ACT_TH } from '../core/room_models.js';
import { createRoomBuilder } from './room_builder.js';
import { openWardrobeStudio } from './room_avatar.js';
import { createRoomVoice } from './room_voice.js';
import { createRoomSync, joinHouseGame, renderStickerPickerHtml, openVisitFriendsModal } from './room_sync.js';
import { openHouseShopModal } from './room_shop.js';
import { stickerSvg } from '../core/stickers.js';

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
      <div id="mrCv" class="mr-cv"><div class="mr-loading"><div class="skel" style="width:260px;height:140px;border-radius:18px"></div></div></div>

      <!-- Top HUD Bar -->
      <header class="mr-top">
        <div class="mr-title-pill">
          <img src="img/ui/menu-myroom.jpg" alt="" style="width:30px;height:30px;border-radius:9px;object-fit:cover">
          <div>
            <b id="mrNameLbl">${esc(rm.room_name)}</b>
            <small>${rm.width}×${rm.height} · 👥 <span id="mrPop">1</span>/15</small>
          </div>
        </div>
        <div class="mr-top-r">
          <button type="button" class="mr-pill bb-pill" id="mrBucks" title="${L('กระเป๋าธนบัตรกระต่าย', 'Bunny Bucks Wallet')}">
            <img src="${BILL_IMG}" alt=""><b>${num(d.balance)}</b>
          </button>
          <button type="button" class="mr-pill mr-set-btn" id="mrSettings" title="${L('ตั้งค่า', 'Settings')}">⚙️ <span>${L('ตั้งค่า', 'Settings')}</span></button>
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
          <button type="button" class="mr-cbtn wide on" id="mrTiltBtn" title="${L('สลับมุมกล้อง เอียง / มองจากบน', 'Toggle tilt / top view')}">${L('เอียง', 'Tilt')}</button>
          <button type="button" class="mr-cbtn wide" id="mrResetCam" title="${L('รีเซ็ตมุมกล้อง', 'Reset Camera')}">⌖</button>
        </div>
        <div class="mr-cam-row mr-gfx" role="radiogroup" aria-label="${L('ระดับกราฟิก', 'Graphics')}">${Object.entries(GFX).map(([k, g]) => `<button type="button" class="mr-cbtn" data-mrgfx="${k}" title="${L('กราฟิก', 'Graphics')}: ${L(g.name_th, g.name_en)}">${g.label}</button>`).join('')}</div>
      </aside>

      <!-- วงเกมที่กำลังเปิดรอ / กำลังเล่นในบ้านนี้ -->
      <div class="mr-live-games" id="mrLiveGames"></div>
      <small class="mr-fps" id="mrFps" hidden>—</small>

      <!-- แผงแชท & สติ๊กเกอร์กระต่ายในห้อง -->
      <section class="mr-chat-panel" id="mrChatPanel" hidden>
        <div class="mr-chat-head"><b>💬 ${L('แชทในบ้าน', 'House Chat')}</b><button type="button" class="mr-cbtn" id="mrChatClose">✕</button></div>
        <div class="mr-chat-log" id="mrChatLog"><div class="mr-chat-note">🔒 ${L('แชทในบ้านไม่ถูกบันทึก — ออกจากบ้านแล้วข้อความหายหมด', 'House chat is not saved — it disappears when you leave')}</div></div>
        <div class="mr-st-pop" id="mrStPop" hidden>${renderStickerPickerHtml()}</div>
        <form class="mr-chat-form" id="mrChatForm">
          <button type="button" class="mr-cbtn" id="mrStToggle" title="${L('สติ๊กเกอร์กระต่าย', 'Stickers')}">🐰</button>
          <input class="input sm" id="mrChatIn" placeholder="${L('พิมพ์คุยกับเพื่อนในบ้าน…', 'Say something…')}" maxlength="200" autocomplete="off">
          <button type="submit" class="btn sm primary">➤</button>
        </form>
      </section>

      <!-- ปุ่มโต้ตอบอัตโนมัติเมื่อเดินใกล้ตู้เสื้อผ้า / เฟอร์นิเจอร์ -->
      <button type="button" class="mr-interact" id="mrInteract" hidden>✨ <span id="mrIntTxt"></span></button>

      <!-- Bottom Control Bar (PC + มือถือแนวตั้ง/แนวนอน + Tablet) -->
      <footer class="mr-bottom">
        <div class="mr-joy" id="mrJoy" aria-label="${L('จอยสติ๊กเดิน', 'Move Joystick')}">
          <div class="mr-joy-knob" id="mrJoyKnob"></div>
        </div>
        <nav class="mr-dock"><!-- #0290: ถอดปุ่ม 🎮 เล่นเกม ออกจากบ้าน (ผู้ใช้สั่ง · เกมยังเล่นได้ตามปกติจากหน้าเกม) -->
          <button type="button" class="mr-dbtn" id="mrMic" title="${L('เปิด/ปิดไมค์', 'Voice Mic')}"><i>🎤</i><span>${L('ไมค์', 'Mic')}</span></button>
          <button type="button" class="mr-dbtn" id="mrChat" title="${L('แชทในห้อง', 'Room Chat')}"><i>💬</i><span>${L('แชท', 'Chat')}</span></button>
          <button type="button" class="mr-dbtn" id="mrSticker" title="${L('ส่งสติ๊กเกอร์กระต่าย', 'Stickers')}"><i>🐰</i><span>${L('สติ๊กเกอร์', 'Sticker')}</span></button>
          ${d.is_owner ? `<button type="button" class="mr-dbtn accent" id="mrBuild" title="${L('ตกแต่งห้อง', 'Build Mode')}"><i>🔨</i><span>${L('ตกแต่ง', 'Build')}</span></button>` : ''}
          <button type="button" class="mr-dbtn" id="mrShop" title="${L('ร้านค้า My House', 'Shop')}"><i>🛒</i><span>${L('ร้านค้า', 'Shop')}</span></button>
          <button type="button" class="mr-dbtn" id="mrFriends" title="${L('เยี่ยมบ้านเพื่อน', 'Visit Friends')}"><i>🏡</i><span>${L('บ้านเพื่อน', 'Visit')}</span></button>
        </nav>
      </footer>

      <!-- #0287 (E2): มือถือ/ไอโฟนต้องเล่นแนวนอน — ถือแนวตั้งจะขึ้นหน้านี้ทับ (และหยุดวาดบ้านชั่วคราว) -->
      <div class="mr-rotate" id="mrRotate" aria-live="polite">
        <div class="mr-rotate-ic">📱</div>
        <b>${L('หมุนเครื่องเป็นแนวนอน', 'Rotate to landscape')}</b>
        <p>${L('บ้าน 3D เล่นได้เฉพาะแนวนอน — เห็นห้องกว้างขึ้น ปุ่มไม่บังจอ', 'The 3D house is played in landscape')}</p>
        <button type="button" class="btn primary" id="mrLandBtn">↻ ${L('เต็มจอแนวนอน', 'Fullscreen landscape')}</button>
        <small>${L('iPhone: ปิดล็อกการหมุนจอในศูนย์ควบคุม แล้วหมุนเครื่อง', 'iPhone: turn off rotation lock, then rotate')}</small>
      </div>
      <!-- #0289 (E4): ท่าคู่กับเพื่อน -->
      <div class="mr-act-sheet" id="mrActSheet" hidden></div>
      <div class="mr-act-req" id="mrActReq" hidden></div>
      <div class="mr-act-wait" id="mrActWait" hidden></div>
      <div class="mr-hint">${L('แตะพื้น = เดิน · แตะเฟอร์นิเจอร์ = ใช้ (นั่ง/นอน/ดูทีวี…) · WASD/ลูกศร/จอยเดิน (Shift = วิ่ง) · ลากหมุนกล้อง · ล้อ/2 นิ้วซูม · Q/E หมุน', 'Tap floor = walk · tap furniture = use · WASD/arrows/joystick (Shift = run) · drag to rotate · wheel/pinch zoom · Q/E rotate')}</div>
    </div>`;

  const cv = $('#mrCv', view);
  const zoomLbl = $('#mrZoomLbl', view);
  const angLbl = $('#mrAngLbl', view);
  const rotSlider = $('#mrRotSlider', view);
  const tiltBtn = $('#mrTiltBtn', view);
  const intBtn = $('#mrInteract', view);
  const intTxt = $('#mrIntTxt', view);

  if (!supportsWebGL()) {
    cv.innerHTML = `<div class="mr-loading"><div class="card pad t-center" style="max-width:340px">🧊 <b>${L('เครื่องนี้เปิดบ้าน 3D ไม่ได้', 'This device cannot show the 3D house')}</b><p class="muted small">${L('เบราว์เซอร์ไม่รองรับ WebGL — ลองเปิดด้วย Chrome / Edge / Safari รุ่นใหม่ หรือเปิดการเร่งกราฟิก (Hardware acceleration)', 'WebGL is not available — try a recent Chrome / Edge / Safari or enable hardware acceleration')}</p><button type="button" class="btn primary" id="mrExit">🚪 ${L('กลับ', 'Back')}</button></div></div>`;
    cv.addEventListener('click', (e) => { if (e.target.closest('#mrExit')) go('games'); });
    return () => {};
  }
  const gfxMark = (t) => view.querySelectorAll('[data-mrgfx]').forEach((b) => b.classList.toggle('on', b.dataset.mrgfx === t));
  let eng;
  try {
  eng = await createRoomEngine3D(cv, d, {
    onPersonTap: (id, nick) => openActSheet(id, nick),
    onActionPlay: (kind, on) => { if (!on) toast(L('จบท่าแล้ว เดินต่อได้เลย', 'Done!'), 'info', 1400); },
    onCamChange: ({ zoom, angle, tilt5D }) => {
      if (zoomLbl) zoomLbl.textContent = Math.round(zoom * 100) + '%';
      const a = Math.round(angle) % 360;
      if (angLbl) angLbl.textContent = a + '°';
      if (rotSlider && document.activeElement !== rotSlider) rotSlider.value = String(a);
      if (tiltBtn) { tiltBtn.classList.toggle('on', tilt5D); tiltBtn.textContent = tilt5D ? L('เอียง', 'Tilt') : L('มุมบน', 'Top'); }
    },
    onNearbyChange: (p) => {
      nearbyItem = p;
      if (!intBtn) return;
      if (eng?.isSeated?.()) { intTxt.textContent = L('ลุกขึ้น', 'Stand Up'); intBtn.hidden = false; return; }
      if (!p) { intBtn.hidden = true; return; }
      intTxt.textContent = p.act ? L(ACT_TH[p.act] || p.act, p.act) + ' · ' + L(p.cat.name_th || '', p.cat.name_en || '') : (p.cat.name_th || '');
      intBtn.hidden = false;
    },
    onPoseChange: (pose) => {
      if (!intBtn) return;
      if (pose === 'sit' || pose === 'sleep') {
        intTxt.textContent = L('ลุกขึ้น', 'Stand Up');
        intBtn.hidden = false;
      } else if (!nearbyItem) {
        intBtn.hidden = true;
      }
    },
    onBuildChange: () => builder?.refresh(),
    onBuildWarn: () => toast(L('วางตรงนี้ไม่ได้ (ติดขอบห้อง / ทับเฟอร์นิเจอร์ / ขวางประตู / ของติดผนังต้องอยู่แถวผนังหลัง)', 'Cannot place here (blocked)'), 'bad', 1800),
    onAct: (act) => {
      if (act === 'wardrobe') openWardrobeStudio(d, d.my_avatar, (nextAv) => { d.my_avatar = nextAv; eng.setMyAvatar(nextAv); sync?.kick(); });
    },
    onActFail: (why) => toast(why === 'seat_taken' ? L('ที่นั่งนี้มีคนใช้อยู่แล้ว 🙏', 'That seat is taken') : L('เดินไปตรงนั้นไม่ได้ (มีของขวาง)', 'Cannot reach there'), 'bad', 1800),
    onGfxChange: gfxMark,
    onAutoTier: (t) => { gfxMark(t); if (t === 'fast') toast(L('⚡ ปรับกราฟิกเป็นโหมดลื่นสุดให้อัตโนมัติ (เปลี่ยนได้ที่ปุ่ม ⚡⚖️✨)', '⚡ Switched to Smooth graphics automatically'), 'ok', 3200); },
    onContextLost: () => toast(L('การ์ดจอหยุดทำงานชั่วคราว — ออกแล้วเข้าบ้านใหม่อีกครั้งนะ', 'Graphics context lost — please re-enter'), 'bad', 4000),
    onStats: (st) => { const f = view.querySelector('#mrFps'); if (f && !f.hidden) f.textContent = `${st.fps} fps · ${st.calls} draw · ${st.tier}`; },
    onSelfTest: (st, rep) => {
      if (st === 'start') toast(L('🧪 กำลังทดสอบทุกชิ้นที่ใช้ได้ × 4 ทิศ…', '🧪 Self-test running…'), 'ok', 2000);
      else toast(rep.fail ? L(`🧪 ไม่ผ่าน ${rep.fail}/${rep.total} (ดู Console)`, `🧪 ${rep.fail}/${rep.total} failed`) : L(`🧪 ผ่านครบ ${rep.total}/${rep.total} ✅`, `🧪 All ${rep.total} passed ✅`), rep.fail ? 'bad' : 'ok', 5000);
    },
  });
  } catch (err) {
    console.warn('[myroom 3d]', err);
    cv.innerHTML = `<div class="mr-loading"><div class="card pad t-center">🧊 ${L('สร้างบ้าน 3D ไม่สำเร็จ ลองใหม่อีกครั้ง', 'Could not build the 3D house — please retry')}</div></div>`;
    return () => {};
  }
  if (!view.isConnected) { eng.destroy(); return () => {}; }
  cv.querySelector('.mr-loading')?.remove();
  gfxMark(eng.getGfx());
  // #0281: ใช้ค่าจากเมนูตั้งค่า
  const applyUi = (st) => {
    view.querySelector('#mrStage')?.classList.toggle('mr-joy-right', st.joySide === 'right');
    const f = view.querySelector('#mrFps'); if (f) f.hidden = !st.fps;
  };
  const startSt = loadSettings();
  eng.applySettings(startSt);
  applyUi(startSt);
  let sync = null;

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

  const voice = createRoomVoice(rm.owner_emp, d.me?.emp_id || '');
  const chatPanel = $('#mrChatPanel', view);
  const chatLog = $('#mrChatLog', view);
  const stPop = $('#mrStPop', view);
  const liveGamesEl = $('#mrLiveGames', view);
  const popEl = $('#mrPop', view);
  const micBtn = $('#mrMic', view);

  const GAME_IC = { uno: '🃏', golf: '⛳', labmystery: '🕵️', carrot: '🥕' };
  const GAME_NM = { uno: 'SB UNO 4D', golf: 'มินิกอล์ฟ SB', labmystery: 'Lab Mystery', carrot: 'ปาแครอท' };

  sync = createRoomSync(rm.owner_emp, d.me?.emp_id || '', eng, voice, {
    onPopChange: (n) => { if (popEl) popEl.textContent = String(n); },
    onActions: (list) => onActions(list),
    onGamesChange: (games) => {
      if (!liveGamesEl) return;
      liveGamesEl.innerHTML = (games || []).map((g) => {
        const pr = g.probe || {};
        const isLive = pr.status === 'live';
        return `<div class="mr-gbox ${isLive ? 'live' : ''}">
          <span>${GAME_IC[g.game] || '🎮'}</span>
          <div class="grow">
            <b>${esc(GAME_NM[g.game] || g.game)} · #${esc(g.code || '')}</b>
            <small>${esc(g.host_nick)} · ${isLive ? L('🎮 กำลังเล่นอยู่', '🎮 Playing now') : `${pr.n || 1}/${pr.maxp || 4} ${L('คน', 'p')}`}</small>
          </div>
          ${isLive
            ? `<span class="tag warn">${L('กำลังเล่น', 'Playing')}</span>`
            : `<button type="button" class="btn sm primary" data-mr-join="${esc(g.code)}">🚀 ${L('เข้าร่วม', 'Join')}</button>`}
        </div>`;
      }).join('');
    },
    onMessages: (msgs) => {
      if (!chatLog) return;
      const html = msgs.map((m) => {
        if (m.kind === 'knock') return `<div class="mr-cm sys">🚪 ${esc(m.body)}</div>`;
        if (m.kind === 'game_open') return `<div class="mr-cm sys">🎮 ${esc(m.body)}</div>`;
        if (m.kind === 'sticker' && m.meta?.sticker) {
          return `<div class="mr-cm"><b>${esc(m.nick)}:</b> <span class="mr-cm-st">${stickerSvg(m.meta.sticker, '#14b8a6')}</span></div>`;
        }
        return `<div class="mr-cm"><b>${esc(m.nick)}:</b> ${esc(m.body)}</div>`;
      }).join('');
      chatLog.insertAdjacentHTML('beforeend', html);
      chatLog.scrollTop = chatLog.scrollHeight;
    },
  });

  $('#mrChatForm', view)?.addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('#mrChatIn', view);
    const val = inp?.value.trim();
    if (!val) return;
    inp.value = '';
    sync.sendChat(val);
  });

  // ── Camera & HUD Clicks ──
  rotSlider.addEventListener('input', (e) => eng.setAngle(Number(e.target.value)));
  // ── #0289 (E4): ท่าคู่กับเพื่อน — กดที่ตัวเพื่อน → เลือกท่า → อีกฝั่งกดรับภายใน 5 วิ → เล่นท่าด้วยกันจนจบ ──
  const ACTS = () => [['wave', '👋', L('โบกมือ', 'Wave')], ['fistbump', '👊', L('ชนหมัด', 'Fist bump')], ['highfive', '✋', L('ไฮไฟว์', 'High five')], ['handshake', '🤝', L('จับมือ', 'Handshake')],
    ['hug', '🤗', L('กอด', 'Hug')], ['kiss', '💋', L('จูบ', 'Kiss')], ['dance', '💃', L('เต้นคู่', 'Dance')], ['bow', '🙇', L('โค้งทักทาย', 'Bow')]];
  const actOf = (k) => ACTS().find((x) => x[0] === k) || ['', '✨', k];
  const myEmp = d.me?.emp_id || '';
  const actSheet = $('#mrActSheet', view), actReq = $('#mrActReq', view), actWait = $('#mrActWait', view);
  const ACT_ERR = () => ({ E_BUSY: L('ตอนนี้ยังขอไม่ได้ — รอคำขอเดิม/ท่าที่เล่นอยู่จบก่อน', 'Busy — wait a moment'), E_COOLDOWN: L('ขอถี่ไป รอ 3 วินาทีนะ', 'Too fast — wait 3s'), E_NOT_HERE: L('เพื่อนไม่ได้อยู่ในบ้านนี้แล้ว', 'Friend left the house'), E_EXPIRED: L('คำขอหมดเวลาแล้ว', 'Request expired') });
  let waitFor = null;          // คำขอที่เราส่ง { id, nick, kind, until }
  let reqShown = null;         // คำขอที่ส่งมาถึงเรา { id, until }
  const answered = new Set();
  let actTick = 0;
  function openActSheet(id, nick) {
    if (!actSheet || buildActive()) return;
    actSheet.innerHTML = `<div class="mr-act-h"><b>✨ ${L('ทำท่ากับ', 'Do with')} ${esc(nick || '')}</b><button type="button" class="mr-act-x" data-act-x aria-label="close">✕</button></div>
      <div class="mr-act-grid">${ACTS().map(([k, ic, lb]) => `<button type="button" data-act-kind="${k}" data-act-to="${esc(id)}" data-act-nick="${esc(nick || '')}"><i>${ic}</i><span>${lb}</span></button>`).join('')}</div>
      <small>${L('เพื่อนต้องกดรับภายใน 5 วินาที', 'Your friend has 5 seconds to accept')}</small>`;
    actSheet.hidden = false;
  }
  function renderActTimers() {
    const now = performance.now();
    if (reqShown) {
      const left = Math.max(0, reqShown.until - now);
      const bar = actReq.querySelector('.mr-act-bar i'); if (bar) bar.style.width = (left / 50) + '%';
      const sec = actReq.querySelector('[data-act-sec]'); if (sec) sec.textContent = Math.ceil(left / 1000);
      if (left <= 0) { actReq.hidden = true; reqShown = null; }
    }
    if (waitFor) {
      const left = Math.max(0, waitFor.until - now);
      const sec = actWait.querySelector('[data-act-sec]'); if (sec) sec.textContent = Math.ceil(left / 1000);
      if (left <= 0 && !waitFor.gone) waitFor.gone = now;
    }
    if (!reqShown && !waitFor) { clearInterval(actTick); actTick = 0; }
  }
  const ensureTick = () => { if (!actTick) actTick = setInterval(renderActTimers, 100); };
  function onActions(list) {
    const now = performance.now();
    // คำขอที่ส่งมาถึงเรา
    const inc = (list || []).find((x) => x.status === 'pending' && x.to_emp === myEmp && x.left_ms > 300 && !answered.has(x.id));
    if (inc && (!reqShown || reqShown.id !== inc.id)) {
      const [, ic, lb] = actOf(inc.kind);
      reqShown = { id: inc.id, until: now + inc.left_ms };
      actReq.innerHTML = `<div class="mr-act-rq"><span class="mr-act-big">${ic}</span><div class="grow"><b>${esc(inc.from_nick)}</b> ${L('ขอ', 'wants to')} <b>${lb}</b> <small>(<span data-act-sec>${Math.ceil(inc.left_ms / 1000)}</span>s)</small></div>
        <button type="button" class="btn sm primary" data-act-ans="1" data-act-id="${inc.id}">✅ ${L('รับ', 'Accept')}</button><button type="button" class="btn sm" data-act-ans="0" data-act-id="${inc.id}">${L('ไม่', 'No')}</button></div>
        <div class="mr-act-bar"><i></i></div>`;
      actReq.hidden = false; ensureTick();
    }
    // คำขอที่เราส่ง
    if (waitFor) {
      const mine = (list || []).find((x) => x.id === waitFor.id);
      if (mine?.status === 'accepted') { actWait.hidden = true; waitFor = null; }
      else if (mine?.status === 'declined') { toast(`🙅 ${waitFor.nick} ${L('ไม่สะดวกตอนนี้', 'declined')}`, 'info', 2200); actWait.hidden = true; waitFor = null; }
      else if (!mine && (waitFor.gone || now > waitFor.until + 1500)) { toast(L('⏰ หมดเวลา — ถ้ายังอยากทำท่า ต้องขอใหม่', '⏰ Expired — ask again'), 'info', 2400); actWait.hidden = true; waitFor = null; }
    }
    eng.applyActions(list || [], myEmp);
  }
  const buildActive = () => !!$('#mrStage', view)?.classList.contains('mr-building');

  // #0287 (E2): บังคับแนวนอนบนมือถือ — Android: เต็มจอ + ล็อกแนวนอน (ต้องมาจากการแตะ) · iPhone: ล็อกจากเว็บไม่ได้ จึงแสดงหน้าให้หมุนเครื่อง
  const mqPortrait = window.matchMedia('(orientation: portrait) and (pointer: coarse) and (max-width: 700px)'); // #0291: เฉพาะมือถือ (iPad แนวตั้งยังเล่นได้)
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  let landTried = false;
  const tryLandscape = async () => {
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
      await screen.orientation?.lock?.('landscape');
    } catch { /* iPhone / เบราว์เซอร์ที่ไม่ยอม — ใช้หน้าให้หมุนเครื่องแทน */ }
  };
  const onOrient = () => { const p = mqPortrait.matches; $('#mrStage', view)?.classList.toggle('mr-portrait', p); eng.setPaused?.(p || document.hidden); };
  mqPortrait.addEventListener?.('change', onOrient);
  onOrient();
  const viewAC = new AbortController(); // #0277: ถอด listener ของ view ตอนออกจากหน้า (กันหน่วยความจำรั่วเมื่อ router ใช้ element เดิม)
  // แตะครั้งแรกในบ้าน (มือถือ) หรือกดปุ่ม → ขอเต็มจอแนวนอน (เบราว์เซอร์อนุญาตเฉพาะตอนผู้ใช้แตะ)
  view.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#mrLandBtn') || (isTouch && !landTried)) { landTried = true; tryLandscape(); }
  }, { signal: viewAC.signal });
  view.addEventListener('click', async (e) => {
    if (e.target.closest('[data-act-x]')) { actSheet.hidden = true; return; }
    const ak = e.target.closest('[data-act-kind]');
    if (ak) {
      actSheet.hidden = true;
      const r = await rpc('room_action_request', { p_owner: rm.owner_emp, p_to: ak.dataset.actTo, p_kind: ak.dataset.actKind });
      if (!r?.ok) { const m = ACT_ERR()[r?.code]; if (m) toast(m, 'bad', 2600); else report(r); return; }
      const [, ic, lb] = actOf(ak.dataset.actKind);
      waitFor = { id: r.data.id, nick: ak.dataset.actNick, kind: ak.dataset.actKind, until: performance.now() + 5000 };
      actWait.innerHTML = `${ic} ${L('ขอ', 'Asked')} ${esc(lb)} ${L('กับ', 'with')} <b>${esc(waitFor.nick)}</b> · ${L('รอตอบรับ', 'waiting')} <span data-act-sec>5</span>s`;
      actWait.hidden = false; ensureTick(); sync?.kick();
      return;
    }
    const an = e.target.closest('[data-act-ans]');
    if (an) {
      const id = Number(an.dataset.actId); answered.add(id);
      actReq.hidden = true; reqShown = null;
      const r = await rpc('room_action_respond', { p_id: id, p_accept: an.dataset.actAns === '1' });
      if (!r?.ok) { const m = ACT_ERR()[r?.code]; if (m) toast(m, 'bad', 2200); else report(r); }
      sync?.kick();
      return;
    }
  }, { signal: viewAC.signal });
  view.addEventListener('click', (e) => {
    if (e.target.closest('#mrZoomIn')) return eng.setZoom(eng.getCam().zoom + 0.2);
    if (e.target.closest('#mrZoomOut')) return eng.setZoom(eng.getCam().zoom - 0.2);
    if (e.target.closest('#mrRotL')) return eng.setAngle(eng.getCam().angle - 45);
    if (e.target.closest('#mrRotR')) return eng.setAngle(eng.getCam().angle + 45);
    if (e.target.closest('#mrTiltBtn')) return eng.toggleTilt5D();
    if (e.target.closest('#mrResetCam')) return eng.resetCam();
    if (e.target.closest('#mrSettings')) {
      return openRoomSettings({ getGfx: () => eng.getGfx(), apply: (st, g) => { eng.applySettings(st, g); applyUi(st); gfxMark(eng.getGfx()); } });
    }
    const gb = e.target.closest('[data-mrgfx]');
    if (gb) { eng.setGfx(gb.dataset.mrgfx); return; }
    if (e.target.closest('#mrBucks')) return openBucksWalletModal();
    if (e.target.closest('#mrExit')) return go('games');
    if (e.target.closest('#mrInteract')) {
      if (eng.isSeated()) {
        eng.standUp();
        sync.kick();
        return;
      }
      if (!nearbyItem) return;
      // เดินไปใช้ของชิ้นนั้น (นั่ง/นอน/ดูทีวี/ทำอาหาร/ตู้เสื้อผ้า…) · ตู้เสื้อผ้าเปิดหน้าแต่งตัวเมื่อเดินถึง (onAct)
      eng.useFurniture(nearbyItem);
      sync.kick();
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
    if (e.target.closest('#mrShop')) {
      return openHouseShopModal({
        avatar: d.my_avatar,
        onBought: ({ code, balance, granted }) => {
          d.balance = balance;
          const bb = $('#mrBucks b', view);
          if (bb) bb.textContent = num(balance);
          const ex = (d.inventory || []).find((x) => x.item_code === code);
          if (ex) ex.qty = Number(ex.qty || 1) + 1;
          else if (!(granted && granted.length)) (d.inventory = d.inventory || []).push({ item_code: code, qty: 1 });
          for (const g of granted || []) if (!(d.inventory || []).some((x) => x.item_code === g)) (d.inventory = d.inventory || []).push({ item_code: g, qty: 1 }); // #0283 ชุดเซ็ต
        },
      });
    }
    if (e.target.closest('#mrMic')) {
      voice.toggleMic().then((state) => {
        if (state === null) return toast(L('ไม่สามารถเข้าถึงไมโครโฟนได้ (ตรวจสิทธิ์เบราว์เซอร์)', 'Microphone permission denied'), 'bad');
        eng.setMyMic(state);
        micBtn?.classList.toggle('accent', state);
        toast(state ? `🎤 ${L('เปิดไมค์คุยสดในบ้านแล้ว!', 'Mic ON in house!')}` : `🔇 ${L('ปิดไมค์แล้ว', 'Mic OFF')}`, 'info', 1800);
        sync.kick();
      });
      return;
    }
    if (e.target.closest('#mrChat')) {
      chatPanel.hidden = !chatPanel.hidden;
      if (!chatPanel.hidden) { stPop.hidden = true; $('#mrChatIn', view)?.focus(); }
      return;
    }
    if (e.target.closest('#mrChatClose')) { chatPanel.hidden = true; return; }
    if (e.target.closest('#mrSticker')) {
      chatPanel.hidden = false;
      stPop.hidden = !stPop.hidden;
      return;
    }
    if (e.target.closest('#mrStToggle')) { stPop.hidden = !stPop.hidden; return; }
    const stb = e.target.closest('[data-mrst]');
    if (stb) {
      stPop.hidden = true;
      sync.sendSticker(stb.dataset.mrst, stb.dataset.mrstl || '');
      return;
    }
    const jg = e.target.closest('[data-mr-join]');
    if (jg) return joinHouseGame(rm.owner_emp, jg.dataset.mrJoin);
    if (e.target.closest('#mrFriends')) return openVisitFriendsModal(rm.owner_emp);
  }, { signal: viewAC.signal });

  document.body.classList.add('mr-full');
  return () => {
    mqPortrait.removeEventListener?.('change', onOrient);
    try { screen.orientation?.unlock?.(); } catch { /* ไม่เป็นไร */ }
    if (landTried && document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    clearInterval(actTick);
    viewAC.abort();
    sync.destroy();
    voice.destroy();
    builder?.destroy();
    document.body.classList.remove('mr-full');
    eng.destroy();
  };
}
