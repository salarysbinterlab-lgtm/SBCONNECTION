// js/views/company.js — 🏢 บริษัท SB (แมพโรงงาน 3D) · #0296 M2 · #0297 M3 · #0298 M4–M6
//   M4: แมพ 3D เดินได้จริง (company_engine.js) · มินิแมพ · ป้ายชื่อห้อง · ท้องฟ้า/ช่วงเวลาเหมือนบ้าน
//   M5: เดิน/วิ่ง (WASD/ลูกศร/จอย/แตะพื้น) · ท่าคู่ขอ-รับ 5 วิ · แชทรอบตัว + ฟองแชท · สติ๊กเกอร์ · ตั้งค่า · มือถือบังคับแนวนอน
//   M6: รายชื่อคนในเซิร์ฟเวอร์ — ค้นหา · อยู่ห้องไหน · 📍 ดูตำแหน่ง · 🚶 เดินไปหา · ✨ ทำท่า · 🏠 เยี่ยมบ้าน · พับได้
import { rpc } from '../core/api.js';
import { L, esc, toast, report, $ } from '../core/ui.js';
import { go } from '../core/router.js';
import { S } from '../core/state.js';
import { SERVERS, SERVER_CAP, MAP_ID, openCompanyEntry } from '../core/company_entry.js';
import { createCompanySync } from './company_sync.js';
import { createCompanyEngine } from './company_engine.js';
import { supportsWebGL } from './room_engine_3d.js';
import { loadSettings, openRoomSettings } from './room3d_settings.js';
import { renderStickerPickerHtml } from './room_sync.js';
import { stickerSvg, stickerLabel, hasSticker } from '../core/stickers.js';

function rleRow(s) { const o = []; const re = /(\d+)([a-z])/g; let m; while ((m = re.exec(s))) for (let i = 0; i < +m[1]; i++) o.push(m[2]); return o; }

const ACT_DUR = { wave: 2600, fistbump: 2400, highfive: 2400, handshake: 2800, hug: 3600, kiss: 3000, dance: 5200, bow: 2800 };
const ACTS = () => [['wave', '👋', L('โบกมือ', 'Wave')], ['fistbump', '👊', L('ชนหมัด', 'Fist bump')], ['highfive', '✋', L('ไฮไฟว์', 'High five')], ['handshake', '🤝', L('จับมือ', 'Handshake')],
  ['hug', '🤗', L('กอด', 'Hug')], ['kiss', '💋', L('จูบ', 'Kiss')], ['dance', '💃', L('เต้นคู่', 'Dance')], ['bow', '🙇', L('โค้งทักทาย', 'Bow')]];
const actOf = (k) => ACTS().find((x) => x[0] === k) || ['', '✨', k];
const ACT_ERR = () => ({ E_BUSY: L('ตอนนี้ยังขอไม่ได้ — รอคำขอเดิม/ท่าที่เล่นอยู่จบก่อน', 'Busy — wait a moment'), E_COOLDOWN: L('ขอถี่ไป รอ 3 วินาทีนะ', 'Too fast — wait 3s'),
  E_NOT_HERE: L('เพื่อนไม่ได้อยู่ในเซิร์ฟเวอร์นี้แล้ว', 'Friend left the server'), E_EXPIRED: L('คำขอหมดเวลาแล้ว', 'Request expired') });
const KEYMAP = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

export default async function companyView(view, serverParam) {
  const server = SERVERS.includes(Number(serverParam)) ? Number(serverParam) : null;
  if (!server) { go('home'); openCompanyEntry(); return; }
  const myEmp = S.me?.emp_id || '';
  view.innerHTML = `<div class="mr-stage co-stage"><div class="mr-loading"><div class="skel" style="width:260px;height:140px;border-radius:18px"></div></div></div>`;

  if (!supportsWebGL()) {
    view.innerHTML = `<div class="mr-stage co-stage"><div class="mr-loading"><div class="card pad t-center" style="max-width:340px">🧊 <b>${L('เครื่องนี้เปิดแมพ 3D ไม่ได้', 'This device cannot show the 3D map')}</b><p class="muted small">${L('เบราว์เซอร์ไม่รองรับ WebGL — ลอง Chrome / Edge / Safari รุ่นใหม่', 'WebGL is not available')}</p><button type="button" class="btn primary" data-co-home>← ${L('กลับหน้าแรก', 'Home')}</button></div></div></div>`;
    view.addEventListener('click', (e) => { if (e.target.closest('[data-co-home]')) go('home'); });
    return () => {};
  }

  let map, meInfo;
  try {
    const [mr, rr] = await Promise.all([fetch('maps/sb_factory.json', { cache: 'no-cache' }).then((x) => x.json()), rpc('map_me', {})]);
    map = mr; if (!view.isConnected) return;
    if (!rr?.ok) { report(rr); }
    meInfo = rr?.ok ? rr.data : { emp_id: myEmp, nick: S.me?.nick_th || '', avatar: {} };
  } catch { toast(L('โหลดแผนที่ไม่สำเร็จ', 'Could not load the map'), 'bad'); go('home'); return; }

  view.innerHTML = `
  <div class="mr-stage co-stage" id="coStage">
    <div id="coCv" class="mr-cv co-cv-host"></div>
    <header class="mr-top">
      <div class="mr-title-pill">
        <img src="img/ui/sb-hq-bunny.svg" alt="" style="width:34px;height:34px">
        <div><b>🏢 ${L('บริษัท เอสบี อินเตอร์แลบ', 'SB Interlab')}</b>
          <small>🖥️ ${L('เซิร์ฟ', 'Server')} ${server} · 👥 <i class="co-where" id="coCnt">…</i>/${SERVER_CAP} · 📍 <i class="co-where" id="coWhere">${L('ทางเข้า', 'Entrance')}</i></small></div>
      </div>
      <div class="mr-top-r">
        <span class="mr-pill co-fps" id="coFps" hidden>— fps</span>
        <button type="button" class="mr-pill" id="coSettings" title="${L('ตั้งค่า', 'Settings')}">⚙️ <span>${L('ตั้งค่า', 'Settings')}</span></button>
        <button type="button" class="mr-pill danger" id="coExit">🚪 ${L('ออก', 'Exit')}</button>
      </div>
    </header>

    <div class="co-mini" id="coMiniWrap" title="${L('มินิแมพ — แตะเพื่อเดินไปตรงนั้น', 'Minimap — tap to walk there')}">
      <canvas id="coMini"></canvas>
      <button type="button" class="co-mini-sz" id="coMiniSz" aria-label="${L('ขยาย/ย่อมินิแมพ', 'Toggle minimap size')}">⤢</button>
    </div>

    <aside class="co-roster" id="coRoster">
      <button type="button" class="co-ro-tab" id="coRoTab" aria-expanded="true">👥 <b id="coCnt2">…</b> <span class="co-ro-arr">›</span></button>
      <div class="co-ro-body">
        <div class="co-ro-head"><b>👥 ${L('คนในเซิร์ฟเวอร์', 'People here')}</b><small class="muted" id="coCnt3"></small></div>
        <input class="input sm co-ro-q" id="coQ" placeholder="🔍 ${L('ค้นหาชื่อเล่น…', 'Search nickname…')}" autocomplete="off" maxlength="30">
        <ul class="co-ro-list" id="coList"><li class="co-ro-empty">${L('กำลังเข้าเซิร์ฟเวอร์…', 'Joining…')}</li></ul>
      </div>
    </aside>

    <section class="mr-chat-panel co-chat" id="coChatPanel" hidden>
      <div class="mr-chat-head"><b>💬 ${L('แชทรอบตัว (30 ม.)', 'Nearby chat (30 m)')}</b><button type="button" class="mr-cbtn" id="coChatClose">✕</button></div>
      <div class="mr-chat-log" id="coChatLog"><div class="mr-chat-note">🔒 ${L('ได้ยินเฉพาะคนรอบตัว · แชทไม่ถูกบันทึก ออกแล้วหายหมด', 'Only people nearby hear you · not stored')}</div></div>
      <div class="mr-st-pop" id="coStPop" hidden>${renderStickerPickerHtml()}</div>
      <form class="mr-chat-form" id="coChatForm">
        <button type="button" class="mr-cbtn" id="coStToggle" title="${L('สติ๊กเกอร์กระต่าย', 'Stickers')}">🐰</button>
        <input class="input sm" id="coChatIn" placeholder="${L('พิมพ์คุยกับคนรอบ ๆ…', 'Say something…')}" maxlength="200" autocomplete="off">
        <button type="submit" class="btn sm primary">➤</button>
      </form>
    </section>

    <footer class="mr-bottom">
      <div class="mr-joy" id="coJoy" aria-label="${L('จอยสติ๊กเดิน', 'Move joystick')}"><div class="mr-joy-knob" id="coJoyKnob"></div></div>
      <nav class="mr-dock">
        <button type="button" class="mr-dbtn" id="coChat"><i>💬</i><span>${L('แชท', 'Chat')}</span></button>
        <button type="button" class="mr-dbtn" id="coSticker"><i>🐰</i><span>${L('สติ๊กเกอร์', 'Sticker')}</span></button>
        <button type="button" class="mr-dbtn" id="coRun" aria-pressed="false"><i>🏃</i><span>${L('วิ่ง', 'Run')}</span></button>
        <button type="button" class="mr-dbtn" id="coAssembly"><i>🟢</i><span>${L('จุดรวมพล', 'Assembly')}</span></button>
        <button type="button" class="mr-dbtn" id="coMyHome"><i>🏠</i><span>${L('บ้านฉัน', 'My house')}</span></button>
      </nav>
    </footer>

    <div class="mr-rotate" id="coRotate" aria-live="polite">
      <div class="mr-rotate-ic">📱</div>
      <b>${L('หมุนเครื่องเป็นแนวนอน', 'Rotate to landscape')}</b>
      <p>${L('แมพบริษัทเล่นได้เฉพาะแนวนอน — เห็นกว้างขึ้น ปุ่มไม่บังจอ', 'The company map is played in landscape')}</p>
      <button type="button" class="btn primary" id="coLandBtn">↻ ${L('เต็มจอแนวนอน', 'Fullscreen landscape')}</button>
      <small>${L('iPhone: ปิดล็อกการหมุนจอในศูนย์ควบคุม แล้วหมุนเครื่อง', 'iPhone: turn off rotation lock, then rotate')}</small>
    </div>
    <div class="mr-act-sheet" id="coActSheet" hidden></div>
    <div class="mr-act-req" id="coActReq" hidden></div>
    <div class="mr-act-wait" id="coActWait" hidden></div>
    <div class="mr-hint">${L('แตะพื้น/มินิแมพ = เดิน · แตะตัวคน = ทำท่าคู่ · WASD/ลูกศร/จอย (Shift = วิ่ง) · ลากหมุนกล้อง · ล้อ/2 นิ้วซูม · Q/E หมุน · Enter = แชท', 'Tap floor/minimap = walk · tap a person = pair action · WASD/arrows/joystick (Shift = run) · drag rotate · wheel/pinch zoom · Q/E rotate · Enter = chat')}</div>
  </div>`;

  const stage = $('#coStage', view);
  let st = loadSettings();
  const eng = createCompanyEngine($('#coCv', view), map, { meAvatar: meInfo.avatar, meNick: meInfo.nick, settings: st }, {
    onPersonTap: (id, nick) => openActSheet(id, nick),
    onWalkFail: () => toast(L('ไปตรงนั้นไม่ได้ (ติดกำแพง/เครื่องจักร)', 'Cannot walk there'), 'info', 1600),
    onMeMove: (x, y) => { const w = eng.nearestLabel(x, y); whereEl.textContent = w || L('ทางเดิน', 'Walkway'); },
    onStats: (s) => { stage.dataset.stats = `${s.fps}/${s.calls}/${s.people}`; if (fpsEl && !fpsEl.hidden) fpsEl.textContent = `${s.fps} fps · ${s.people} 👥`; autoGfx(s.fps); },
  });
  const whereEl = $('#coWhere', view), fpsEl = $('#coFps', view);
  const applyUi = (s) => { stage.classList.toggle('mr-joy-right', s.joySide === 'right'); fpsEl.hidden = !s.fps; };
  applyUi(st);
  // ปรับกราฟิกลงเองเมื่อ fps ต่ำต่อเนื่อง (เหมือนบ้าน)
  let lowN = 0;
  function autoGfx(fps) {
    if (!st.autoGfx || document.hidden) { lowN = 0; return; }
    lowN = fps < 28 ? lowN + 1 : 0;
    if (lowN >= 4) { lowN = 0; const t = eng.getGfx(); const nx = t === 'pretty' ? 'balanced' : t === 'balanced' ? 'fast' : null; if (nx) { eng.setGfx(nx); toast(L('⚡ ลดกราฟิกให้ลื่นขึ้นอัตโนมัติ', '⚡ Graphics lowered for smoothness'), 'info', 1800); } }
  }

  // ── ซิงก์เซิร์ฟเวอร์ ──
  const cntEls = [$('#coCnt', view), $('#coCnt2', view)], cnt3 = $('#coCnt3', view);
  const listEl = $('#coList', view), qEl = $('#coQ', view);
  const chatPanel = $('#coChatPanel', view), chatLog = $('#coChatLog', view), stPop = $('#coStPop', view);
  let roster = [], near = new Set();
  const sync = createCompanySync(MAP_ID, server, {
    getMe: () => eng.getMe(),
    onCount: (n, cap) => { for (const el of cntEls) el.textContent = String(n); cnt3.textContent = `${n}/${cap}`; },
    onPeople: (list) => { near = new Set(list.map((p) => p.emp_id)); eng.setPeople(list); },
    onRoster: (list) => { roster = list; paintRoster(); },
    onMessages: (msgs) => onMessages(msgs),
    onActions: (list) => onActions(list),
    onFull: () => { toast(L('เซิร์ฟเวอร์นี้เต็มแล้ว (100 คน) — ลองอีกเซิร์ฟเวอร์นะ', 'Server full — try the other one'), 'bad', 3500); go('home'); openCompanyEntry(); },
    onError: () => { listEl.innerHTML = `<li class="co-ro-empty">${L('ยังเชื่อมต่อเซิร์ฟเวอร์ไม่ได้ (ผู้ดูแลรัน migration 122–123 แล้วหรือยัง?)', 'Cannot reach the server yet')}</li>`; },
  });

  // ── M6: รายชื่อ ──
  const placeOf = (p) => eng.nearestLabel(+p.x, +p.y) || L('ทางเดิน', 'Walkway');
  function paintRoster() {
    const q = qEl.value.trim().toLowerCase();
    const list = roster.filter((p) => !q || String(p.nick || '').toLowerCase().includes(q));
    // ตัวเองอยู่บนสุด · ที่เหลือเรียงใกล้ → ไกล
    const me = eng.getMe();
    list.sort((a, b) => (a.emp_id === myEmp ? -1 : b.emp_id === myEmp ? 1 : ((a.x - me.x) ** 2 + (a.y - me.y) ** 2) - ((b.x - me.x) ** 2 + (b.y - me.y) ** 2)));
    listEl.innerHTML = list.length ? list.map((p0) => {
      let p = p0;
      const mine = p.emp_id === myEmp, id = esc(p.emp_id);
      if (mine) { p = { ...p, x: me.x, y: me.y }; }
      const dist = Math.round(Math.hypot(p.x - me.x, p.y - me.y));
      return `<li class="${mine ? 'me' : ''}">
        <div class="co-ro-who"><b class="ellipsis">${esc(p.nick)}${mine ? ` <small>(${L('ฉัน', 'me')})</small>` : ''}</b>
          <small class="ellipsis">📍 ${esc(placeOf(p))}${mine ? '' : ` · ${dist} ม.`}</small></div>
        ${mine ? '' : `<div class="co-ro-btns">
          <button type="button" class="co-ib" data-co-loc="${id}" title="${L('ดูตำแหน่งบนมินิแมพ', 'Show on minimap')}">📍</button>
          <button type="button" class="co-ib" data-co-walk="${id}" title="${L('เดินไปหา', 'Walk to')}">🚶</button>
          <button type="button" class="co-ib" data-co-act="${id}" data-co-nick="${esc(p.nick)}" title="${L('ทำท่าคู่', 'Pair action')}">✨</button>
          <a class="co-ib" href="#/myroom/${encodeURIComponent(p.emp_id)}" title="${L('เยี่ยมบ้าน', 'Visit house')}">🏠</a></div>`}
      </li>`;
    }).join('') : `<li class="co-ro-empty">${q ? L('ไม่พบชื่อนี้', 'No match') : L('ยังไม่มีใคร', 'Nobody yet')}</li>`;
  }
  qEl.addEventListener('input', paintRoster);
  const roster$ = $('#coRoster', view), roTab = $('#coRoTab', view);
  const setRoster = (open) => { roster$.classList.toggle('closed', !open); roTab.setAttribute('aria-expanded', String(open)); };
  setRoster(!matchMedia('(max-height: 500px), (max-width: 700px)').matches); // มือถือ: พับไว้ก่อน
  roTab.addEventListener('click', () => setRoster(roster$.classList.contains('closed')));
  let locate = null; // { id, until }
  function walkToEmp(id) {
    const p = roster.find((x) => x.emp_id === id); if (!p) return;
    if (eng.hasActor(id)) { eng.walkNear('me', id); return; }
    if (!eng.walkTo(+p.x, +p.y + 0.9) && !eng.walkTo(+p.x, +p.y)) return;
    toast(`🚶 ${L('กำลังเดินไปหา', 'Walking to')} ${p.nick}`, 'info', 1500);
  }
  listEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-co-loc],[data-co-walk],[data-co-act]'); if (!b) return;
    if (b.dataset.coLoc) { locate = { id: b.dataset.coLoc, until: performance.now() + 6000 }; miniBig(true); return; }
    if (b.dataset.coWalk) { walkToEmp(b.dataset.coWalk); return; }
    if (b.dataset.coAct) {
      if (!near.has(b.dataset.coAct) || eng.distanceBetween('me', b.dataset.coAct) > 8) { walkToEmp(b.dataset.coAct); toast(L('เดินไปใกล้ ๆ ก่อน แล้วแตะที่ตัวเพื่อนเพื่อทำท่า', 'Get closer first, then tap your friend'), 'info', 2200); return; }
      openActSheet(b.dataset.coAct, b.dataset.coNick);
    }
  });

  // ── มินิแมพ (พื้นวาดครั้งเดียว · จุดคนวาดทุก 250ms) ──
  const mini = $('#coMini', view), miniWrap = $('#coMiniWrap', view);
  const base = document.createElement('canvas');
  { const k = 3; base.width = map.w * k; base.height = map.h * k; const g = base.getContext('2d');
    map.floor.forEach((row, y) => rleRow(row).forEach((c, x) => { g.fillStyle = map.palette[c] || '#e5e7eb'; g.fillRect(x * k, y * k, k, k); }));
    g.fillStyle = '#64748b'; for (const [x, y, w, h] of map.blocks || []) g.fillRect(x * k, y * k, w * k, h * k);
    for (const [x, y, n, kd] of map.wall_v) { g.fillStyle = kd === 2 ? '#111821' : '#94a3b8'; g.fillRect(x * k - (kd === 2 ? 1.5 : 0.5), y * k, kd === 2 ? 3 : 1, n * k); }
    for (const [x, y, n, kd] of map.wall_h) { g.fillStyle = kd === 2 ? '#111821' : '#94a3b8'; g.fillRect(x * k, y * k - (kd === 2 ? 1.5 : 0.5), n * k, kd === 2 ? 3 : 1); } }
  let miniLarge = false;
  function miniBig(v) { miniLarge = v; miniWrap.classList.toggle('big', v); sizeMini(); }
  function sizeMini() {
    const w = miniWrap.clientWidth || 150, dpr = Math.min(2, devicePixelRatio || 1);
    mini.width = Math.round(w * dpr); mini.height = Math.round(w * (map.h / map.w) * dpr);
    mini.style.width = `${w}px`; mini.style.height = `${w * (map.h / map.w)}px`;
  }
  sizeMini();
  $('#coMiniSz', view).addEventListener('click', (e) => { e.stopPropagation(); miniBig(!miniLarge); });
  mini.addEventListener('click', (e) => {
    const r = mini.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * map.w, y = ((e.clientY - r.top) / r.height) * map.h;
    eng.walkTo(x, y);
  });
  const miniTm = setInterval(() => {
    const g = mini.getContext('2d'), s = mini.width / map.w;
    g.drawImage(base, 0, 0, mini.width, mini.height);
    const now = performance.now();
    for (const p of roster) {
      if (p.emp_id === myEmp) continue;
      const hl = locate && locate.id === p.emp_id && now < locate.until;
      g.fillStyle = hl ? '#ef4444' : '#0ea5e9';
      g.beginPath(); g.arc(p.x * s, p.y * s, hl ? 3.2 * s + 2 * Math.sin(now / 120) : Math.max(2, s * 0.9), 0, Math.PI * 2); g.fill();
    }
    const me = eng.getMe();
    g.fillStyle = '#f97316'; g.strokeStyle = '#fff'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(me.x * s, me.y * s, Math.max(3, s * 1.3), 0, Math.PI * 2); g.fill(); g.stroke();
    if (locate && now >= locate.until) { locate = null; if (miniLarge) miniBig(false); }
  }, 250);
  const ro = new ResizeObserver(sizeMini); ro.observe(miniWrap);

  // ── แชท / สติ๊กเกอร์ ──
  function onMessages(msgs) {
    const html = msgs.map((m) => {
      const sticker = m.kind === 'sticker' && hasSticker(m.body);
      if (st.bubbles !== false) eng.pushBubble(m.emp_id === myEmp ? 'me' : m.emp_id, sticker ? `🐰 ${stickerLabel(m.body)}` : m.body);
      return sticker ? `<div class="mr-cm"><b>${esc(m.nick)}:</b> <span class="mr-cm-st">${stickerSvg(m.body, { size: 52, label: false })}</span></div>`
        : `<div class="mr-cm"><b>${esc(m.nick)}:</b> ${esc(m.body)}</div>`;
    }).join('');
    chatLog.insertAdjacentHTML('beforeend', html);
    while (chatLog.children.length > 80) chatLog.children[1]?.remove();
    chatLog.scrollTop = chatLog.scrollHeight;
  }
  $('#coChatForm', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const inp = $('#coChatIn', view), v = inp.value.trim(); if (!v) return;
    inp.value = '';
    const r = await sync.say(v, 'chat'); if (!r?.ok) report(r); else sync.kick();
  });
  stPop.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-mrst]'); if (!b) return;
    stPop.hidden = true;
    const r = await sync.say(b.dataset.mrst, 'sticker'); if (!r?.ok) report(r); else sync.kick();
  });

  // ── M5: ท่าคู่ ──
  const actSheet = $('#coActSheet', view), actReq = $('#coActReq', view), actWait = $('#coActWait', view);
  let waitFor = null, reqShown = null, actTick = 0;
  const answered = new Set(), actState = new Map();
  let actTimer = 0;
  function openActSheet(id, nick) {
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
  function stepActions() {
    const now = performance.now(); let live = 0;
    for (const s of actState.values()) {
      if (s.phase === 'done') continue;
      live++;
      if (s.phase === 'approach') {
        const d = eng.distanceBetween(s.a, s.b);
        if (d === Infinity) { s.phase = 'done'; continue; }
        if (d < 1.15 || now - s.t0 > 4500) {
          s.phase = 'play'; s.end = now + (ACT_DUR[s.kind] || 3000);
          eng.setActorAction(s.a, s.kind, s.b); eng.setActorAction(s.b, s.kind, s.a);
        }
      } else if (s.phase === 'play' && now > s.end) {
        s.phase = 'done'; eng.setActorAction(s.a, null); eng.setActorAction(s.b, null);
      }
    }
    if (!live) { clearInterval(actTimer); actTimer = 0; }
    if (actState.size > 60) for (const [k, s] of actState) if (s.phase === 'done') { actState.delete(k); if (actState.size <= 40) break; }
  }
  function onActions(list) {
    const now = performance.now();
    const inc = (list || []).find((x) => x.status === 'pending' && x.to_emp === myEmp && x.left_ms > 300 && !answered.has(x.id));
    if (inc && (!reqShown || reqShown.id !== inc.id)) {
      const [, ic, lb] = actOf(inc.kind);
      reqShown = { id: inc.id, until: now + inc.left_ms };
      actReq.innerHTML = `<div class="mr-act-rq"><span class="mr-act-big">${ic}</span><div class="grow"><b>${esc(inc.from_nick)}</b> ${L('ขอ', 'wants to')} <b>${lb}</b> <small>(<span data-act-sec>${Math.ceil(inc.left_ms / 1000)}</span>s)</small></div>
        <button type="button" class="btn sm primary" data-act-ans="1" data-act-id="${inc.id}">✅ ${L('รับ', 'Accept')}</button><button type="button" class="btn sm" data-act-ans="0" data-act-id="${inc.id}">${L('ไม่', 'No')}</button></div>
        <div class="mr-act-bar"><i></i></div>`;
      actReq.hidden = false; ensureTick();
    }
    if (waitFor) {
      const mine = (list || []).find((x) => x.id === waitFor.id);
      if (mine?.status === 'accepted') { actWait.hidden = true; waitFor = null; }
      else if (mine?.status === 'declined') { toast(`🙅 ${waitFor.nick} ${L('ไม่สะดวกตอนนี้', 'declined')}`, 'info', 2200); actWait.hidden = true; waitFor = null; }
      else if (!mine && (waitFor.gone || now > waitFor.until + 1500)) { toast(L('⏰ หมดเวลา — ถ้ายังอยากทำท่า ต้องขอใหม่', '⏰ Expired — ask again'), 'info', 2400); actWait.hidden = true; waitFor = null; }
    }
    for (const x of list || []) {
      if (x.status !== 'accepted' || actState.has(x.id)) continue;
      if ((x.ago_ms ?? 0) > 9000) { actState.set(x.id, { phase: 'done' }); continue; }
      const a = x.from_emp === myEmp ? 'me' : x.from_emp, b = x.to_emp === myEmp ? 'me' : x.to_emp;
      if (!eng.hasActor(a) || !eng.hasActor(b)) { actState.set(x.id, { phase: 'done' }); continue; } // คู่อื่นที่อยู่ไกลเกินมองเห็น
      actState.set(x.id, { phase: 'approach', a, b, kind: x.kind, t0: now - (x.ago_ms || 0) });
      if (a === 'me') eng.walkNear('me', b);
    }
    if (!actTimer && [...actState.values()].some((s) => s.phase !== 'done')) actTimer = setInterval(stepActions, 120);
  }
  view.addEventListener('click', async (e) => {
    if (e.target.closest('[data-act-x]')) { actSheet.hidden = true; return; }
    const ak = e.target.closest('[data-act-kind]');
    if (ak) {
      actSheet.hidden = true;
      const r = await sync.requestAction(ak.dataset.actTo, ak.dataset.actKind);
      if (!r?.ok) { const m = ACT_ERR()[r?.code]; if (m) toast(m, 'bad', 2600); else report(r); return; }
      const [, ic, lb] = actOf(ak.dataset.actKind);
      waitFor = { id: r.data.id, nick: ak.dataset.actNick, kind: ak.dataset.actKind, until: performance.now() + (r.data.left_ms || 5000) };
      actWait.innerHTML = `${ic} ${L('รอ', 'Waiting for')} <b>${esc(ak.dataset.actNick)}</b> ${L('กดรับ', 'to accept')} ${lb}… <b data-act-sec>5</b>s`;
      actWait.hidden = false; ensureTick(); sync.kick();
      return;
    }
    const an = e.target.closest('[data-act-ans]');
    if (an) {
      const id = Number(an.dataset.actId); answered.add(id); actReq.hidden = true; reqShown = null;
      const r = await sync.respondAction(id, an.dataset.actAns === '1');
      if (!r?.ok) { const m = ACT_ERR()[r?.code]; if (m) toast(m, 'bad', 2200); else report(r); } else sync.kick();
      return;
    }
    if (e.target.closest('#coExit')) { go('home'); return; }
    if (e.target.closest('#coSettings')) {
      openRoomSettings({ getGfx: () => eng.getGfx(), apply: (s, gfx) => { st = s; eng.setOptions(s); if (gfx) eng.setGfx(gfx); applyUi(s); } });
      return;
    }
    if (e.target.closest('#coChat')) { chatPanel.hidden = !chatPanel.hidden; if (!chatPanel.hidden) $('#coChatIn', view).focus(); return; }
    if (e.target.closest('#coChatClose')) { chatPanel.hidden = true; return; }
    if (e.target.closest('#coSticker')) { chatPanel.hidden = false; stPop.hidden = false; return; }
    if (e.target.closest('#coStToggle')) { stPop.hidden = !stPop.hidden; return; }
    if (e.target.closest('#coRun')) { runLock = !runLock; $('#coRun', view).classList.toggle('accent', runLock); $('#coRun', view).setAttribute('aria-pressed', String(runLock)); pushMove(); return; }
    if (e.target.closest('#coAssembly')) { eng.walkTo(map.assembly.x + 1.2, map.assembly.y); return; }
    if (e.target.closest('#coMyHome')) { go('myroom'); }
  });

  // ── การเดิน: คีย์บอร์ด (e.code — ใช้ได้แม้แป้นพิมพ์ไทย) + จอย ──
  const held = new Set(); let shift = false, runLock = false, joy = [0, 0];
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable); };
  function pushMove() {
    let dx = joy[0], dz = joy[1];
    for (const c of held) { const v = KEYMAP[c]; if (v) { dx += v[0]; dz += v[1]; } }
    const n = Math.hypot(dx, dz); if (n > 1) { dx /= n; dz /= n; }
    eng.moveInput(dx, dz, shift || runLock);
  }
  const onKeyDown = (e) => {
    if (typing()) { if (e.code === 'Escape') document.activeElement.blur(); return; }
    if (e.code === 'Enter') { chatPanel.hidden = false; $('#coChatIn', view).focus(); e.preventDefault(); return; }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { shift = true; pushMove(); return; }
    if (e.code === 'KeyQ') { eng.rotate(0.35); return; }
    if (e.code === 'KeyE') { eng.rotate(-0.35); return; }
    if (KEYMAP[e.code]) { held.add(e.code); pushMove(); e.preventDefault(); }
  };
  const onKeyUp = (e) => {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') shift = false;
    held.delete(e.code); pushMove();
  };
  const releaseAll = () => { held.clear(); shift = false; joy = [0, 0]; pushMove(); };
  window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp); window.addEventListener('blur', releaseAll);
  const joyEl = $('#coJoy', view), knob = $('#coJoyKnob', view); let joyPid = null;
  const updateJoy = (cx, cy) => {
    const r = joyEl.getBoundingClientRect(), ox = r.left + r.width / 2, oy = r.top + r.height / 2, maxR = r.width * 0.36;
    let dx = cx - ox, dy = cy - oy; const d = Math.hypot(dx, dy); if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`; joy = [dx / maxR, dy / maxR]; pushMove();
  };
  const resetJoy = () => { joyPid = null; knob.style.transform = ''; joy = [0, 0]; pushMove(); };
  joyEl.addEventListener('pointerdown', (e) => { joyPid = e.pointerId; try { joyEl.setPointerCapture(e.pointerId); } catch { /* ไม่เป็นไร */ } updateJoy(e.clientX, e.clientY); });
  joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyPid) updateJoy(e.clientX, e.clientY); });
  joyEl.addEventListener('pointerup', (e) => { if (e.pointerId === joyPid) resetJoy(); });
  joyEl.addEventListener('pointercancel', resetJoy);

  // ── มือถือบังคับแนวนอน (เหมือนบ้าน #0287/#0291) ──
  const mqPortrait = window.matchMedia('(orientation: portrait) and (pointer: coarse) and (max-width: 700px)');
  const onOrient = () => { const p = mqPortrait.matches; stage.classList.toggle('mr-portrait', p); eng.setPaused(p || document.hidden); };
  const onVis = () => { eng.setPaused(mqPortrait.matches || document.hidden); if (document.hidden) releaseAll(); };
  mqPortrait.addEventListener?.('change', onOrient); document.addEventListener('visibilitychange', onVis); onOrient();
  $('#coLandBtn', view).addEventListener('click', async () => {
    try { if (!document.fullscreenElement && stage.requestFullscreen) await stage.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); }
    catch { toast(L('เครื่องนี้ล็อกแนวนอนเองไม่ได้ — หมุนเครื่องได้เลย', 'Rotate your device'), 'info', 2400); }
  });

  return () => {
    sync.stop(); eng.destroy(); clearInterval(miniTm); clearInterval(actTimer); clearInterval(actTick); ro.disconnect();
    window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', releaseAll);
    mqPortrait.removeEventListener?.('change', onOrient); document.removeEventListener('visibilitychange', onVis);
    try { screen.orientation?.unlock?.(); } catch { /* ไม่เป็นไร */ }
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  };
}
