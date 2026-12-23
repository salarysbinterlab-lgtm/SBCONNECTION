// js/views/myroom.js — 🏡 SB My Room (SB House 4D/5D) — Phase 3: Full-Screen 24×16 Room + 360° Camera + Zoom + Cross-Device HUD
//   #0273: ส่งตัวละครของเราเข้าไปในบ้าน 3D ด้วย · #0272 (3D Phase 2): ปุ่ม 🧊 ดูแบบ 3D เปิดห้องเดียวกันในโมเดล 3D (โหลด three.js เฉพาะตอนกด · หยุดวาดห้อง 2.5D ระหว่างเปิด)
import { rpc } from '../core/api.js';
import { L, esc, num, report, toast, $ } from '../core/ui.js';
import { go } from '../core/router.js';
import { BILL_IMG, openBucksWalletModal } from '../core/bucks.js';
import { createRoomEngine } from './room_engine.js';
import { createRoomBuilder } from './room_builder.js';
import { openWardrobeStudio } from './room_avatar.js';
import { createRoomVoice } from './room_voice.js';
import { createRoomSync, openHouseGameModal, joinHouseGame, renderStickerPickerHtml, openVisitFriendsModal } from './room_sync.js';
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
      <canvas id="mrCv" class="mr-cv"></canvas>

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
        <button type="button" class="mr-cbtn wide mr-3d-btn" id="mr3D" title="${L('ดูบ้านแบบ 3D (ทดลอง)', 'View house in 3D (preview)')}">🧊 ${L('ดูแบบ 3D', '3D View')}</button>
      </aside>

      <!-- วงเกมที่กำลังเปิดรอ / กำลังเล่นในบ้านนี้ -->
      <div class="mr-live-games" id="mrLiveGames"></div>

      <!-- แผงแชท & สติ๊กเกอร์กระต่ายในห้อง -->
      <section class="mr-chat-panel" id="mrChatPanel" hidden>
        <div class="mr-chat-head"><b>💬 ${L('แชทในบ้าน', 'House Chat')}</b><button type="button" class="mr-cbtn" id="mrChatClose">✕</button></div>
        <div class="mr-chat-log" id="mrChatLog"></div>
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
      if (eng?.isSeated?.()) { intTxt.textContent = L('ลุกขึ้น', 'Stand Up'); intBtn.hidden = false; return; }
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

  const voice = createRoomVoice(rm.owner_emp, d.me?.emp_id || '');
  const chatPanel = $('#mrChatPanel', view);
  const chatLog = $('#mrChatLog', view);
  const stPop = $('#mrStPop', view);
  const liveGamesEl = $('#mrLiveGames', view);
  const popEl = $('#mrPop', view);
  const micBtn = $('#mrMic', view);

  const GAME_IC = { uno: '🃏', golf: '⛳', labmystery: '🕵️', carrot: '🥕' };
  const GAME_NM = { uno: 'SB UNO 4D', golf: 'มินิกอล์ฟ SB', labmystery: 'Lab Mystery', carrot: 'ปาแครอท' };

  const sync = createRoomSync(rm.owner_emp, d.me?.emp_id || '', eng, voice, {
    onPopChange: (n) => { if (popEl) popEl.textContent = String(n); },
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
  view.addEventListener('click', (e) => {
    if (e.target.closest('#mrZoomIn')) return eng.setZoom(eng.getCam().zoom + 0.2);
    if (e.target.closest('#mrZoomOut')) return eng.setZoom(eng.getCam().zoom - 0.2);
    if (e.target.closest('#mrRotL')) return eng.setAngle(eng.getCam().angle - 45);
    if (e.target.closest('#mrRotR')) return eng.setAngle(eng.getCam().angle + 45);
    if (e.target.closest('#mrTiltBtn')) return eng.toggleTilt5D();
    if (e.target.closest('#mrResetCam')) return eng.resetCam();
    if (e.target.closest('#mr3D')) {
      const snap = eng.getLayoutSnapshot();
      eng.setPaused?.(true);
      import('./room3d_view.js')
        .then(({ openRoom3DView }) => openRoom3DView(
          { title: snap.room_name || rm.room_name, avatar: d.my_avatar || { mode: 'bunny' }, nick: d.me?.nick || d.me?.name || '', room: { ...rm, floor_code: snap.floor_code, wall_code: snap.wall_code, window_code: snap.window_code }, catalog: d.catalog || [], placements: snap.placements },
          { onClose: () => eng.setPaused?.(false) },
        ))
        .then((v) => { if (!v) eng.setPaused?.(false); })
        .catch(() => { eng.setPaused?.(false); toast(L('เปิดบ้าน 3D ไม่สำเร็จ', 'Could not open 3D view'), 'bad'); });
      return;
    }
    if (e.target.closest('#mrBucks')) return openBucksWalletModal();
    if (e.target.closest('#mrExit')) return go('games');
    if (e.target.closest('#mrInteract')) {
      if (eng.isSeated()) {
        eng.standUp();
        sync.kick();
        return;
      }
      if (!nearbyItem) return;
      const act = nearbyItem.cat.interact;
      if (act === 'lamp' || act === 'tv') {
        eng.togglePlacementLit(nearbyItem.id);
        toast(`✨ ${L('สลับเปิด/ปิดแล้ว!', 'Toggled!')}`, 'ok', 1500);
      } else if (act === 'wardrobe') {
        openWardrobeStudio(d, d.my_avatar, (nextAv) => {
          d.my_avatar = nextAv;
          eng.setMyAvatar(nextAv);
        });
      } else if (act === 'sit' || act === 'bed') {
        eng.useFurniture(nearbyItem);
        const msg = act === 'bed' ? L('💤 พักงีบแป๊บนึงนะ…', '💤 Taking a cozy nap…') : L('🪑 นั่งพักชิลล์ๆ ในบ้าน~', '🪑 Sitting comfortably~');
        eng.pushBubble(d.me?.emp_id || '', msg);
        toast(msg, 'ok', 1800);
        sync.kick();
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
    if (e.target.closest('#mrShop')) {
      return openHouseShopModal({
        onBought: ({ code, balance }) => {
          d.balance = balance;
          const bb = $('#mrBucks b', view);
          if (bb) bb.textContent = num(balance);
          const ex = (d.inventory || []).find((x) => x.item_code === code);
          if (ex) ex.qty = Number(ex.qty || 1) + 1;
          else (d.inventory = d.inventory || []).push({ item_code: code, qty: 1 });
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
    if (e.target.closest('#mrGame')) return openHouseGameModal(rm.owner_emp);
    const jg = e.target.closest('[data-mr-join]');
    if (jg) return joinHouseGame(rm.owner_emp, jg.dataset.mrJoin);
    if (e.target.closest('#mrFriends')) return openVisitFriendsModal(rm.owner_emp);
  });

  document.body.classList.add('mr-full');
  return () => {
    import('./room3d_view.js').then((m) => m.closeRoom3DView?.()).catch(() => {});
    sync.destroy();
    voice.destroy();
    builder?.destroy();
    document.body.classList.remove('mr-full');
    eng.destroy();
  };
}
