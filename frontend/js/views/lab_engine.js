// js/views/lab_engine.js — ✨ Lab Mystery 3.5D Animation Engine + Live WebRTC Voice (Alive/Ghost) (#0204)
// 3.5D Nano Banana Room Floors · 3.5D Extruded Beveled Walls + Volumetric Lighting · Pixar-grade SB Mascot Bunny Physics
// WASD (ไทย/อังกฤษ) + ลูกศร + คลิกพื้น PC + จอยสติ๊ก · ซิงก์สด 60fps Lerp · เสียง WebRTC P2P ฟรีแยกคนเป็น/วิญญาณ
import { rpc } from '../core/api.js';
import { L, esc, toast, modal, $ } from '../core/ui.js';
import { MAP_W, MAP_H, ROOMS, CORRIDORS, VENTS, TASK_SPOTS, EMERGENCY_BTN, CCTV_SPOT, SABOTAGE_FIX, canWalk, roomAt, spawnPos } from './lab_map.js';
import { openLabTask, openMeetingCards } from './lab_tasks.js';
import { createLabVoice } from './lab_voice.js';

const SPEED = 250;
const BOT_SPEED = 152;
const dist = (a, b) => Math.hypot((a.x || 0) - (b.x || 0), (a.y || 0) - (b.y || 0));

function loadTex(src) {
  const img = new Image();
  const obj = { img, ok: false };
  img.onload = () => { obj.ok = true; };
  img.src = src;
  return obj;
}

/** เปิดสนามเล่นจริง 3.5D 60fps ของ Lab Mystery · onExit() เรียกเมื่อออกจากเกม */
export function startLabMatch(host, state, onExit) {
  const gameId = state.game?.id || state.id || null;
  const players = (state.players || []).map((p, idx) => {
    const sp = spawnPos(idx, (state.players || []).length);
    return {
      ...p,
      id: p.emp_id || `bot_${p.slot}`,
      is_bot: !!(p.bot || p.is_bot),
      x: Number.isFinite(p.x) && p.x > 40 ? p.x : sp.x,
      y: Number.isFinite(p.y) && p.y > 40 ? p.y : sp.y,
      rx: sp.x, ry: sp.y,
      vx: 0, vy: 0, face: 1, lookX: 1, lookY: 0,
      walkPhase: idx * 1.3, lean: 0, earLag: 0,
      alive: p.alive !== false, frozen: false,
      target: null, waitUntil: 0,
      killCd: 11000 + idx * 1500,
      doneTasks: new Set(),
    };
  });
  const me = players.find((p) => p.me) || players[0];
  const isImp = me.role === 'imp';
  const hasOtherHumans = players.some((p) => !p.me && !p.is_bot);

  // โหลดพื้นผิวห้อง 3.5D ที่เจนจาก Nano Banana ครบชุด
  const tex = {
    world: loadTex('img/lm/map-lab-floor-3d.jpg'),
    hall: loadTex('img/lm/room-tex-hall.jpg'),
    rnd: loadTex('img/lm/room-tex-rnd.jpg'),
    tech: loadTex('img/lm/room-tex-tech.jpg'),
  };
  const roomTex = (id) => (id === 'lobby' ? tex.hall : (id === 'rnd' || id === 'qc' || id === 'warehouse') ? tex.rnd : tex.tech);

  // ระบบเสียงสด WebRTC P2P ฟรี 100% (แยกคนเป็น vs วิญญาณอัตโนมัติ)
  const syncVoiceUi = (st) => {
    const mb = $('#lmMicBtn', host), sb = $('#lmSpkBtn', host);
    if (mb) {
      mb.className = `btn3d sm ${st.micOn ? (st.myAlive ? 'emerald' : 'purple') : 'glass'}`;
      mb.textContent = st.micOn ? (st.myAlive ? '🎙️ ON' : '👻🎙️') : '🎙️ ' + L('ไมค์', 'Mic');
      mb.title = st.myAlive ? L('ไมค์สด (ช่องคนเป็น)', 'Live Mic (Alive)') : L('ไมค์วิญญาณ (เฉพาะผีได้ยิน)', 'Ghost Mic (Ghosts only)');
    }
    if (sb) {
      sb.textContent = st.speakerOn ? '🔊' : '🔇';
      sb.className = `btn3d sm ${st.speakerOn ? 'glass' : 'orange'}`;
    }
  };
  const voice = createLabVoice({ gameId, myEmpId: me.emp_id, onUpdate: syncVoiceUi });

  // สถานะเกม + เอฟเฟกต์ 3.5D (particles, ice shards, camera shake)
  let dead = false, paused = true, inTask = false, inMeet = false, ended = false, showMap = false;
  let lightsOff = false, sabCd = 0, freezeCd = 0, emerLeft = 1;
  let myFreezes = 0, myTasks = 0, lastSync = 0, lastPoll = 0, pingMs = 28;
  let splash = null, shake = 0, clickTarget = null;
  let bodies = [];
  const dusts = [];
  const shards = [];
  const motes = Array.from({ length: 42 }, () => ({
    x: Math.random() * MAP_W, y: Math.random() * MAP_H,
    r: 1.5 + Math.random() * 2.5, sp: 10 + Math.random() * 18,
    ph: Math.random() * 6.28, col: Math.random() < 0.65 ? '#5eead4' : '#a78bfa',
  }));
  const keys = new Set();
  const joy = { on: false, dx: 0, dy: 0, id: null, ox: 0, oy: 0 };

  const impCount = players.filter((p) => p.role === 'imp').length;
  const lineup = isImp ? players.filter((p) => p.role === 'imp') : players;
  const mascotSvg = (col, size = 54) => `<svg width="${size}" height="${Math.round(size * 1.15)}" viewBox="0 0 64 74" aria-hidden="true">
    <ellipse cx="32" cy="68" rx="18" ry="5" fill="rgba(0,0,0,.45)"/>
    <rect x="8" y="34" width="11" height="22" rx="5" fill="${esc(col)}" stroke="#09111f" stroke-width="3"/>
    <rect x="20" y="52" width="10" height="14" rx="4" fill="${esc(col)}" stroke="#09111f" stroke-width="3"/>
    <rect x="34" y="52" width="10" height="14" rx="4" fill="${esc(col)}" stroke="#09111f" stroke-width="3"/>
    <rect x="16" y="31" width="32" height="26" rx="12" fill="${esc(col)}" stroke="#09111f" stroke-width="3"/>
    <rect x="19" y="32" width="26" height="6" rx="3" fill="#00c3b3"/>
    <ellipse cx="23" cy="12" rx="6" ry="13" transform="rotate(-10 23 12)" fill="#f8fafc" stroke="#09111f" stroke-width="2.6"/>
    <ellipse cx="23" cy="12" rx="3" ry="8" transform="rotate(-10 23 12)" fill="${esc(col)}" opacity=".65"/>
    <ellipse cx="41" cy="12" rx="6" ry="13" transform="rotate(10 41 12)" fill="#f8fafc" stroke="#09111f" stroke-width="2.6"/>
    <ellipse cx="41" cy="12" rx="3" ry="8" transform="rotate(10 41 12)" fill="${esc(col)}" opacity=".65"/>
    <circle cx="32" cy="24" r="15" fill="#f8fafc" stroke="#09111f" stroke-width="3"/>
    <circle cx="26" cy="23" r="2.6" fill="#0f172a"/><circle cx="38" cy="23" r="2.6" fill="#0f172a"/>
    <ellipse cx="22" cy="27" rx="3" ry="1.8" fill="#f472b6" opacity=".5"/><ellipse cx="42" cy="27" rx="3" ry="1.8" fill="#f472b6" opacity=".5"/>
  </svg>`;

  host.innerHTML = `<div class="lm-play-shell" id="lmShell">
    <canvas id="lmCv"></canvas>

    <div class="lm-hud-top">
      <div class="lm-hud-bar">
        <span class="lm-role-pill ${isImp ? 'imp' : 'crew'}">${isImp ? '🕵️ ' + L('สายลับป่วนแล็บ', 'SABOTEUR') : '🧪 ' + L('นักวิจัย', 'RESEARCHER')}</span>
        <div class="lm-task-prog">
          <small id="lmTaskTxt">TOTAL TASKS: 0%</small>
          <div class="lm-tbar"><i id="lmTaskFill" style="width:0%"></i></div>
        </div>
        <span class="lm-room-badge" id="lmRoomTxt">🔔 ${L('โถงกลาง', 'Central Hall')}</span>
        <span class="lm-alert-pill" id="lmSabAlert" hidden>⚡ ${L('ไฟดับ! ซ่อมที่ห้อง IT', 'LIGHTS OUT!')}</span>
        <small id="lmPing" style="color:#94a3b8;font-size:11px;margin-left:auto">Ping: 28 ms</small>
        <button type="button" class="btn3d sm glass" id="lmMicBtn" title="${L('เปิด/ปิดไมค์สด', 'Toggle Live Mic')}">🎙️ ${L('ไมค์', 'Mic')}</button>
        <button type="button" class="btn3d sm glass" id="lmSpkBtn" title="${L('เปิด/ปิดลำโพง', 'Toggle Speaker')}">🔊</button>
        <button type="button" class="btn3d sm glass" id="lmMapBtn" title="${L('แผนที่ (M)', 'Map (M)')}">🗺️</button>
        <button type="button" class="btn3d sm glass" id="lmQuitBtn">✕ ${L('ออก', 'Exit')}</button>
      </div>
    </div>

    <div class="lm-quest-hud" id="lmQuestHud"></div>

    <div class="lm-pc-hint">⌨️ ${L('เดิน: WASD / ลูกศร / คลิกพื้น · กด E/Space ทำภารกิจ · M แผนที่ · 🎙️ เปิดไมค์สดแยกคนเป็น/วิญญาณ', 'Move: WASD / Arrows / Click · E/Space Action · M Map · 🎙️ Live Voice (Alive/Ghost)')}</div>

    <div class="lm-joy" id="lmJoy" aria-hidden="true"><span class="lm-joy-knob" id="lmKnob"></span></div>

    <div class="lm-act-pad" id="lmActs">
      <button type="button" class="btn3d sm primary lm-abtn" id="actUse" disabled>✋ USE</button>
      <button type="button" class="btn3d sm orange lm-abtn" id="actRep" disabled>📣 REPORT</button>
      ${isImp ? `
        <button type="button" class="btn3d sm purple lm-abtn" id="actFreeze" disabled>🧊 FREEZE</button>
        <button type="button" class="btn3d sm glass lm-abtn" id="actVent" disabled>🌀 VENT</button>
        <button type="button" class="btn3d sm purple lm-abtn" id="actSab">⚡ SABOTAGE</button>` : ''}
    </div>

    <div class="lm-intro-ov" id="lmIntro">
      <div class="lm-intro-box ${isImp ? 'imp' : 'crew'}" style="max-width:640px">
        <h2 style="font-size:38px;letter-spacing:.08em;color:${isImp ? '#ef4444' : '#67e8f9'};text-shadow:0 0 28px ${isImp ? 'rgba(239,68,68,.7)' : 'rgba(103,232,249,.65)'};margin:4px 0 4px">${isImp ? 'SABOTEUR' : 'CREWMATE'}</h2>
        <p style="margin:0 0 14px;font-size:14px;color:#e2e8f0">${isImp
          ? L('แอบแช่แข็งนักวิจัย (FREEZE) มุดท่อแอร์ (VENT) และป่วนไฟดับ (SABOTAGE)!', 'Freeze researchers, slip through Vents & sabotage lights!')
          : L(`มี <b style="color:#ef4444">${impCount} สายลับ</b> แฝงตัวอยู่ในห้องแล็บ SB ของเรา!`, `There are <b style="color:#ef4444">${impCount} Saboteur(s)</b> among us!`)}</p>
        <div style="padding:18px 10px;border-radius:18px;margin-bottom:16px;background:linear-gradient(180deg,rgba(0,0,0,0),${isImp ? 'rgba(239,68,68,.32)' : 'rgba(56,189,248,.28)'},rgba(0,0,0,0));display:flex;flex-wrap:wrap;justify-content:center;align-items:flex-end;gap:8px">
          ${lineup.map((p) => `<div style="display:grid;justify-items:center;gap:2px;transform:scale(${p.me ? 1.15 : 0.92})">
            ${mascotSvg(p.color || '#00c3b3', p.me ? 60 : 48)}
            <small style="color:${p.me ? '#5eead4' : '#cbd5e1'};font-weight:${p.me ? 800 : 600};font-size:11px">${esc(p.name)}</small>
          </div>`).join('')}
        </div>
        <button type="button" class="btn3d ${isImp ? 'purple' : 'primary'}" id="lmGoNow">🚀 ${L('เริ่มลงสนาม 3.5D!', 'ENTER 3.5D LAB')}</button>
      </div>
    </div>
  </div>`;

  const cv = $('#lmCv', host), ctx = cv.getContext('2d');
  const cam = { x: me.x, y: me.y };
  let raf = 0, lastT = performance.now();

  const resize = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(innerWidth * dpr);
    cv.height = Math.round(innerHeight * dpr);
    cv.style.width = innerWidth + 'px';
    cv.style.height = innerHeight + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const spawnIceBurst = (x, y) => {
    shake = 16;
    for (let i = 0; i < 24; i++) {
      const a = (Math.PI * 2 * i) / 24 + Math.random() * 0.2;
      const sp = 70 + Math.random() * 170;
      shards.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, sz: 4 + Math.random() * 7, a: 1, rot: Math.random() * 6 });
    }
  };

  // กล่องรายการภารกิจลอยด้านซ้าย
  const paintQuests = () => {
    const box = $('#lmQuestHud', host);
    if (!box) return;
    if (isImp) {
      box.innerHTML = `<b>🕵️ ${L('ภารกิจสายลับ (Saboteur)', 'Saboteur Goals')}</b>
        <div class="lm-qitem">🧊 ${L(`แช่แข็งนักวิจัยแล้ว: ${myFreezes} คน`, `Frozen: ${myFreezes}`)}</div>
        <div class="lm-qitem">🌀 ${L('มุดท่อแอร์ (Vent) หนีพยาน', 'Use Vents to escape')}</div>
        <div class="lm-qitem">⚡ ${L('ป่วนไฟดับที่ห้อง IT Server', 'Sabotage lights')}</div>`;
      return;
    }
    box.innerHTML = `<b>📋 ${L('ภารกิจของคุณ (คลิกดูจุด)', 'Your Tasks')} (${me.doneTasks.size}/${TASK_SPOTS.length})</b>
      ${TASK_SPOTS.map((t) => {
        const done = me.doneTasks.has(t.id);
        const rm = ROOMS.find((r) => r.id === t.room);
        return `<div class="lm-qitem ${done ? 'done' : ''}" data-qwalk="${t.id}">
          <span>${done ? '✅' : t.ic}</span>
          <span class="grow ellipsis">${esc(L(t.th, t.en))} <small style="opacity:.7">(${esc(rm ? L(rm.th, rm.en).split(' ')[0] : '')})</small></span>
        </div>`;
      }).join('')}`;
  };
  paintQuests();

  // คีย์บอร์ด PC (ใช้ e.code รองรับทั้งแป้นพิมพ์ไทยและอังกฤษ 100%)
  const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  const onKeyDown = (e) => {
    if (document.querySelector('.modal-bg')) return;
    if (MOVE_CODES.has(e.code)) { e.preventDefault(); keys.add(e.code); clickTarget = null; }
    if ((e.code === 'KeyE' || e.code === 'Space') && !paused && !inTask && !inMeet) { e.preventDefault(); triggerUseAction(); }
    if (e.code === 'KeyM' && !paused && !inTask && !inMeet) { e.preventDefault(); showMap = !showMap; }
    if (e.code === 'Escape' && showMap) showMap = false;
  };
  const onKeyUp = (e) => keys.delete(e.code);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // คลิกหรือลากบนพื้น Canvas เพื่อเดินบน PC + คลิกจุดภารกิจใกล้ตัวได้ทันที
  let mouseWalking = false;
  const setWorldClick = (e) => {
    const rect = cv.getBoundingClientRect();
    const wx = (e.clientX - rect.left) - rect.width / 2 + cam.x;
    const wy = (e.clientY - rect.top) - rect.height / 2 + cam.y;
    const tk = nearestTask();
    if (tk && Math.hypot(wx - tk.x, wy - tk.y) < 58) { doTask(); return; }
    if (me.alive && dist(me, CCTV_SPOT) < 100 && Math.hypot(wx - CCTV_SPOT.x, wy - CCTV_SPOT.y) < 52) { openCctv(); return; }
    if (me.alive && emerLeft > 0 && dist(me, EMERGENCY_BTN) < 110 && Math.hypot(wx - EMERGENCY_BTN.x, wy - EMERGENCY_BTN.y) < 64) { emerLeft--; startMeeting(me.name, null); return; }
    clickTarget = { x: Math.max(40, Math.min(MAP_W - 40, wx)), y: Math.max(40, Math.min(MAP_H - 40, wy)) };
  };
  cv.addEventListener('pointerdown', (e) => {
    if (paused || inTask || inMeet) return;
    if (showMap) { showMap = false; return; }
    mouseWalking = true;
    setWorldClick(e);
  });
  cv.addEventListener('pointermove', (e) => { if (mouseWalking && !paused && !inTask && !inMeet) setWorldClick(e); });
  const stopMouseWalk = () => { mouseWalking = false; };
  window.addEventListener('pointerup', stopMouseWalk);

  // Virtual Joystick (เมาส์ + มือถือ)
  const joyEl = $('#lmJoy', host), knobEl = $('#lmKnob', host);
  const joyMove = (e) => {
    if (!joy.on || e.pointerId !== joy.id) return;
    const dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const m = Math.hypot(dx, dy) || 1, cl = Math.min(38, m);
    joy.dx = (dx / m) * (cl / 38); joy.dy = (dy / m) * (cl / 38);
    clickTarget = null;
    knobEl.style.transform = `translate(${(joy.dx * 34).toFixed(1)}px, ${(joy.dy * 34).toFixed(1)}px)`;
  };
  const joyEnd = (e) => {
    if (e.pointerId !== joy.id) return;
    joy.on = false; joy.dx = 0; joy.dy = 0; knobEl.style.transform = '';
  };
  joyEl.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    const r = joyEl.getBoundingClientRect();
    joy.on = true; joy.id = e.pointerId; joy.ox = r.left + r.width / 2; joy.oy = r.top + r.height / 2;
    joyEl.setPointerCapture?.(e.pointerId);
    joyMove(e);
  });
  joyEl.addEventListener('pointermove', joyMove);
  joyEl.addEventListener('pointerup', joyEnd);
  joyEl.addEventListener('pointercancel', joyEnd);

  $('#lmQuestHud', host).addEventListener('click', (e) => {
    const q = e.target.closest('[data-qwalk]');
    if (!q || paused || inTask || inMeet) return;
    const t = TASK_SPOTS.find((x) => x.id === q.dataset.qwalk);
    if (!t) return;
    if (dist(me, t) < 115 && !me.doneTasks.has(t.id)) return doTask();
    showMap = true;
    toast(`${t.ic} ${L('จุดภารกิจนี้อยู่ที่', 'Located in')} ${L(ROOMS.find((r) => r.id === t.room)?.th || '', ROOMS.find((r) => r.id === t.room)?.en || '')}`, 'info', 2400);
  });

  const taskProgress = () => {
    const crew = players.filter((p) => p.role === 'crew');
    const tot = Math.max(1, crew.length * TASK_SPOTS.length);
    const done = crew.reduce((s, p) => s + p.doneTasks.size, 0);
    return Math.min(100, Math.round((100 * done) / tot));
  };

  const checkWin = () => {
    if (ended) return true;
    const aliveCrew = players.filter((p) => p.alive && p.role === 'crew').length;
    const aliveImp = players.filter((p) => p.alive && p.role === 'imp').length;
    if (aliveImp === 0 || taskProgress() >= 100) {
      endMatch('crew', aliveImp === 0 ? L('จับสายลับออกหมดแล้ว!', 'All Saboteurs voted out!') : L('ทำภารกิจห้องแล็บครบ 100%!', 'All Lab Tasks Completed!'));
      return true;
    }
    if (aliveImp >= aliveCrew) {
      endMatch('imp', L('สายลับยึดห้องแล็บสำเร็จ!', 'Saboteurs took over the Lab!'));
      return true;
    }
    return false;
  };

  const endMatch = async (winner, reason) => {
    if (ended) return;
    ended = true; paused = true;
    const won = me.role === winner;
    const imps = players.filter((p) => p.role === 'imp').map((p) => p.name).join(', ');
    if (gameId) rpc('lm_finish', { p_game: gameId, p_winner: winner, p_freezes: myFreezes, p_tasks: myTasks }).catch(() => {});
    if (won) import('../core/fx.js').then((f) => f.confetti({ count: 95 })).catch(() => {});
    await modal({
      title: won ? '🏆 ' + L('VICTORY! คุณชนะ!', 'VICTORY!') : '💥 ' + L('DEFEAT! แพ้ในรอบนี้', 'DEFEAT'),
      body: `<div style="text-align:center;display:grid;gap:10px;justify-items:center">
        <img src="${winner === 'imp' ? 'img/lm/char-saboteur.jpg' : 'img/lm/char-researcher.jpg'}" alt="" style="width:140px;height:140px;border-radius:20px;object-fit:cover;border:3px solid ${winner === 'imp' ? '#a855f7' : '#00c3b3'}">
        <h3 style="margin:0">${esc(reason)}</h3>
        <p class="small muted" style="margin:0">${L('สายลับในรอบนี้คือ:', 'Saboteur(s):')} <b style="color:#f43f5e">${esc(imps)}</b></p>
        <div class="row wrap center" style="gap:8px">
          ${isImp ? `<span class="tag accent">🧊 ${L('แช่แข็งไป', 'Freezes')}: ${myFreezes}</span>` : `<span class="tag ok">🧪 ${L('ทำภารกิจไป', 'Tasks')}: ${myTasks}</span>`}
          <span class="tag">${L('โหมดเล่นสนุก · บันทึกสถิติเข้าทำเนียบแล้ว', 'For-fun mode · Stats saved')}</span>
        </div>
      </div>`,
      actions: [{ label: '🏠 ' + L('กลับหน้าเมนู Lab Mystery', 'Back to Lobby'), kind: 'primary' }],
    });
    cleanup();
    onExit?.();
  };

  const startMeeting = async (callerName, reportedBody = null) => {
    if (inMeet || ended) return;
    inMeet = true; paused = true; showMap = false; clickTarget = null;
    if (gameId && callerName === me.name) {
      const repR = await rpc('lm_report', { p_game: gameId, p_reason: reportedBody ? `body:${reportedBody.name}` : 'emergency' }).catch(() => ({ ok: true }));
      if (repR.ok && repR.data && repR.data.accepted === false) {
        toast(L('เพื่อนกดแจ้งประชุมพร้อมกันพอดี — เข้าสู่ห้องประชุมเดียวกันแล้ว!', 'Synced with teammate meeting!'), 'info', 2800);
      }
    }
    bodies = [];
    players.forEach((p, idx) => { const sp = spawnPos(idx, players.length); p.x = sp.x; p.y = sp.y; });

    let tallied = false;
    const tallyAndEject = (myVote) => {
      if (tallied) return;
      tallied = true;
      const votes = { [me.id]: myVote || 'skip' };
      const alive = players.filter((p) => p.alive);
      alive.filter((p) => p.is_bot).forEach((b) => {
        const pool = alive.filter((x) => x.id !== b.id);
        if (!pool.length || Math.random() < 0.25) { votes[b.id] = 'skip'; return; }
        const suspect = b.role === 'crew' && Math.random() < 0.45
          ? (pool.find((x) => x.role === 'imp') || pool[Math.floor(Math.random() * pool.length)])
          : pool[Math.floor(Math.random() * pool.length)];
        votes[b.id] = suspect.id;
      });
      const counts = {};
      Object.values(votes).forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
      const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
      const top = sorted[0], tie = sorted[1] && sorted[1][1] === top[1];
      let msg = L('ไม่มีใครถูกโหวตออก (เสมอกันหรือข้ามโหวต)', 'No one was ejected (Skipped / Tie)');
      if (top && !tie && top[0] !== 'skip') {
        const victim = players.find((p) => p.id === top[0]);
        if (victim) {
          victim.alive = false;
          voice.setLocalAlive(false, victim.emp_id);
          if (gameId && victim.emp_id) rpc('lm_set_alive', { p_game: gameId, p_target_emp: victim.emp_id, p_alive: false }).catch(() => {});
          msg = `${victim.name} ${L('ถูกเชิญออกจากห้องแล็บ!', 'was ejected!')} — ${victim.role === 'imp' ? '🕵️ ' + L('เขาคือสายลับจริง!!', 'WAS the Saboteur!!') : '🧪 ' + L('เขาเป็นนักวิจัยผู้บริสุทธิ์…', 'was an innocent Researcher…')}`;
        }
      }
      setTimeout(() => {
        toast(msg, 'info', 4500);
        inMeet = false; paused = false;
        checkWin();
      }, 450);
    };

    toast(reportedBody
      ? `📣 ${callerName} ${L(`พบร่าง ${reportedBody.name} โดนแช่แข็ง!`, `reported ${reportedBody.name}!`)}`
      : `🔔 ${callerName} ${L('กดปุ่มประชุมฉุกเฉิน!', 'called an Emergency Meeting!')}`, 'info', 3500);

    openMeetingCards({
      gameId,
      myAlive: me.alive,
      voice,
      players: players.map((p) => ({ id: p.id, name: p.name, color: p.color, alive: p.alive })),
      onVote: (v) => { setTimeout(() => { document.querySelector('.modal-bg')?.remove(); tallyAndEject(v); }, 450); },
    });
  };

  const openCctv = () => {
    if (inTask || inMeet) return;
    paused = true; clickTarget = null;
    const cams = ['rnd', 'qc', 'server', 'warehouse'];
    const lines = cams.map((rid) => {
      const rm = ROOMS.find((r) => r.id === rid);
      const here = players.filter((p) => p.alive && roomAt(p.x, p.y)?.id === rid);
      return `<div class="card pad" style="background:#081320;color:#e2e8f0;border:1px solid rgba(0,245,212,.35)">
        <b>📹 ${rm.ic} ${esc(L(rm.th, rm.en))}</b>
        <div class="small" style="margin-top:6px;color:#5eead4">${here.length ? here.map((p) => `● ${esc(p.name)}`).join(' · ') : L('ไม่มีความเคลื่อนไหว', 'All clear')}</div>
      </div>`;
    }).join('');
    modal({
      title: '📹 ' + L('กล้องวงจรปิดห้องแล็บ (Live CCTV)', 'Live Lab Security CCTV'),
      wide: true,
      body: `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">${lines}</div>`,
      actions: [{ label: L('ปิดกล้อง', 'Close CCTV'), kind: 'primary' }],
    }).then(() => { paused = false; });
  };

  const nearestTask = () => (!isImp ? TASK_SPOTS.find((t) => !me.doneTasks.has(t.id) && dist(me, t) < 115) : null);
  const nearestBody = () => (me.alive ? bodies.find((b) => dist(me, b) < 125) : null);
  const nearestTarget = () => (isImp && me.alive ? players.find((p) => p.alive && p.role === 'crew' && dist(me, p) < 115) : null);
  const nearestVent = () => (isImp && me.alive ? VENTS.find((v) => dist(me, v) < 95) : null);

  const doTask = async () => {
    const tk = nearestTask(); if (!tk || inTask || inMeet) return;
    inTask = true; paused = true; clickTarget = null; keys.clear();
    const ok = await openLabTask(tk.id);
    inTask = false; paused = false;
    if (ok) { me.doneTasks.add(tk.id); myTasks++; paintQuests(); checkWin(); }
  };
  const doFreeze = () => {
    const tgt = nearestTarget(); if (!tgt || freezeCd > 0) return;
    tgt.alive = false; tgt.frozen = true;
    voice.setLocalAlive(false, tgt.emp_id);
    if (gameId && tgt.emp_id) rpc('lm_set_alive', { p_game: gameId, p_target_emp: tgt.emp_id, p_alive: false }).catch(() => {});
    bodies.push({ id: tgt.id, name: tgt.name, color: tgt.color, x: tgt.x, y: tgt.y });
    myFreezes++; freezeCd = 12000;
    spawnIceBurst(tgt.x, tgt.y);
    splash = { killer: me, victim: tgt, until: performance.now() + 1350 };
    paintQuests();
    toast(`🧊 ${L(`แช่แข็ง ${tgt.name} สำเร็จ!`, `Froze ${tgt.name}!`)}`);
    checkWin();
  };
  const doVent = () => {
    const v = nearestVent(); if (!v) return;
    const nextId = v.to[Math.floor(Math.random() * v.to.length)];
    const dst = VENTS.find((x) => x.id === nextId);
    if (dst) { me.x = dst.x; me.y = dst.y; clickTarget = null; spawnIceBurst(dst.x, dst.y); toast('🌀 ' + L('มุดท่อแอร์ข้ามห้องแล้ว!', 'Vented to another room!')); }
  };
  const doSabotage = () => {
    if (sabCd > 0 || lightsOff) return;
    lightsOff = true; sabCd = 25000; shake = 10;
    toast('⚡ ' + L('ป่วนไฟดับแล้ว! ระยะมองเห็นของนักวิจัยลดลง!', 'Sabotaged lights! Researcher vision reduced!'), 'bad');
  };
  const triggerUseAction = () => {
    if (lightsOff && dist(me, SABOTAGE_FIX.lights) < 115) { lightsOff = false; toast('💡 ' + L('ซ่อมไฟห้องแล็บสำเร็จ!', 'Lights restored!')); return; }
    if (nearestTask()) return doTask();
    if (me.alive && dist(me, CCTV_SPOT) < 100) return openCctv();
    if (me.alive && emerLeft > 0 && dist(me, EMERGENCY_BTN) < 110) { emerLeft--; return startMeeting(me.name, null); }
    if (nearestBody()) return startMeeting(me.name, nearestBody());
    if (isImp && nearestTarget() && freezeCd <= 0) return doFreeze();
    if (isImp && nearestVent()) return doVent();
  };

  // ผูกปุ่ม HUD + ไมค์/ลำโพง
  $('#lmGoNow', host).onclick = () => { $('#lmIntro', host)?.remove(); paused = false; };
  $('#lmMicBtn', host).onclick = () => voice.toggleMic();
  $('#lmSpkBtn', host).onclick = () => voice.toggleSpeaker();
  $('#lmMapBtn', host).onclick = () => { if (!inTask && !inMeet) showMap = !showMap; };
  $('#lmQuitBtn', host).onclick = () => {
    if (gameId && !ended) rpc('lm_quit', { p_game: gameId }).catch(() => {});
    cleanup(); onExit?.();
  };
  $('#actUse', host).onclick = triggerUseAction;
  $('#actRep', host).onclick = () => { const b = nearestBody(); if (b) startMeeting(me.name, b); };
  if (isImp) {
    $('#actFreeze', host).onclick = doFreeze;
    $('#actVent', host).onclick = doVent;
    $('#actSab', host).onclick = doSabotage;
  }

  // Smart Bots AI
  const updateBots = (dt, now) => {
    players.filter((p) => p.is_bot && p.alive).forEach((b) => {
      if (b.killCd > 0) b.killCd -= dt * 1000;
      if (b.role === 'crew') {
        const seen = bodies.find((bd) => dist(b, bd) < 95);
        if (seen && Math.random() < 0.025) return startMeeting(b.name, seen);
      }
      if (b.role === 'imp' && b.killCd <= 0) {
        const prey = players.find((x) => x.alive && x.role === 'crew' && dist(b, x) < 92);
        const witness = players.find((x) => x.alive && x.id !== b.id && x.id !== prey?.id && dist(b, x) < 220);
        if (prey && !witness) {
          prey.alive = false; prey.frozen = true;
          voice.setLocalAlive(false, prey.emp_id);
          if (gameId && prey.emp_id) rpc('lm_set_alive', { p_game: gameId, p_target_emp: prey.emp_id, p_alive: false }).catch(() => {});
          bodies.push({ id: prey.id, name: prey.name, color: prey.color, x: prey.x, y: prey.y });
          b.killCd = 18000;
          spawnIceBurst(prey.x, prey.y);
          if (prey.me) {
            splash = { killer: b, victim: prey, until: now + 1450 };
            toast('🧊 ' + L('คุณโดนสายลับแช่แข็ง! เข้าสู่โหมดวิญญาณ 👻 (แชทและไมค์สลับไปช่องวิญญาณอัตโนมัติ)', 'Frozen! Ghost Mode + Ghost Voice active 👻'), 'bad', 5000);
          }
          checkWin();
          return;
        }
      }
      if (!b.target || dist(b, b.target) < 26) {
        if (b.target && b.target.taskId && b.role === 'crew' && !b.doneTasks.has(b.target.taskId)) {
          if (!b.waitUntil) b.waitUntil = now + 2600;
          if (now < b.waitUntil) { b.vx = 0; b.vy = 0; return; }
          b.doneTasks.add(b.target.taskId); b.waitUntil = 0; checkWin();
        }
        const undone = TASK_SPOTS.filter((t) => !b.doneTasks.has(t.id));
        const pick = undone.length && Math.random() < 0.72 ? undone[Math.floor(Math.random() * undone.length)] : null;
        b.target = pick
          ? { x: pick.x, y: pick.y, taskId: pick.id }
          : (() => { const r = ROOMS[Math.floor(Math.random() * ROOMS.length)]; return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; })();
      }
      const dx = b.target.x - b.x, dy = b.target.y - b.y, m = Math.hypot(dx, dy) || 1;
      const vx = (dx / m) * BOT_SPEED, vy = (dy / m) * BOT_SPEED;
      b.vx = vx; b.vy = vy; b.lookX = dx / m; b.lookY = dy / m;
      if (Math.abs(vx) > 8) b.face = vx >= 0 ? 1 : -1;
      const nx = b.x + vx * dt, ny = b.y + vy * dt;
      if (canWalk(nx, b.y, 14)) b.x = nx;
      if (canWalk(b.x, ny, 14)) b.y = ny;
      else if (Math.random() < 0.05) b.target = null;
      b.walkPhase += dt * 11;
    });
  };

  // ✨ Pixar-Grade 3.5D Articulated SB Mascot Bunny Renderer (Squash/Stretch + Ear Spring + Scarf + Rim Light + Voice Wave)
  const drawMascot35D = (p, now, dt) => {
    const speed = Math.hypot(p.vx || 0, p.vy || 0);
    const moving = speed > 12;
    const stride = moving ? Math.sin(p.walkPhase || now / 85) : 0;
    const breathe = Math.sin(now / 360 + p.slot * 1.1);
    const targetLean = moving ? Math.max(-0.14, Math.min(0.14, (p.vx || 0) / SPEED * 0.13)) : 0;
    p.lean = (p.lean || 0) + (targetLean - (p.lean || 0)) * Math.min(1, dt * 10);
    const targetEar = moving ? -p.face * 0.22 + stride * 0.14 : breathe * 0.05;
    p.earLag = (p.earLag || 0) + (targetEar - (p.earLag || 0)) * Math.min(1, dt * 9);

    const suit = p.color || '#00c3b3';
    const talking = p.emp_id && voice.isSpeaking(p.emp_id);
    const sx = moving ? 1 + Math.abs(stride) * 0.055 : 1 + breathe * 0.022;
    const sy = moving ? 1 - Math.abs(stride) * 0.045 : 1 - breathe * 0.018;

    ctx.save();
    ctx.translate(p.x, p.y);

    // 0. วงแหวนคลื่นเสียงสด (Live Voice Speaking Ring)
    if (talking) {
      const wr = 24 + ((now / 14) % 18);
      ctx.strokeStyle = p.alive ? `rgba(16, 185, 129, ${(1 - (wr - 24) / 18).toFixed(2)})` : `rgba(168, 85, 247, ${(1 - (wr - 24) / 18).toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 20, wr, wr * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
    }

    // 1. เงา 3.5D Contact Shadow + Soft Ambient Shadow แนบพื้นจริง
    ctx.fillStyle = 'rgba(0,0,0,.58)';
    ctx.beginPath(); ctx.ellipse(0, 22, 18, 6.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath(); ctx.ellipse(0, 22, 24, 9.5, 0, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.translate(0, p.alive ? (moving ? -Math.abs(stride) * 3.8 : 0) : Math.sin(now / 210 + p.slot) * 5.5);
    ctx.rotate(p.lean);
    ctx.scale(sx * (p.face || 1), sy);
    if (!p.alive) ctx.globalAlpha = 0.56;

    // 2. ชายผ้าพันคอ SB Interlab ปลิวไสวด้านหลัง
    const scarfWave = Math.sin(now / 110 + p.slot) * (moving ? 5 : 1.5);
    ctx.fillStyle = '#00c3b3'; ctx.strokeStyle = '#08101c'; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-10, -3);
    ctx.quadraticCurveTo(-24, -1 + scarfWave, -28, 7 + scarfWave);
    ctx.quadraticCurveTo(-20, 10 + scarfWave * 0.6, -10, 4);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // 3. เป้ถังออกซิเจน 3D มีแสงไฮไลต์
    const packG = ctx.createLinearGradient(-22, -4, -10, 16);
    packG.addColorStop(0, '#ffffff'); packG.addColorStop(0.28, suit); packG.addColorStop(1, '#09111f');
    ctx.fillStyle = packG; ctx.strokeStyle = '#08101c'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.roundRect(-21, -4, 10, 20, 5); ctx.fill(); ctx.stroke();

    // 4. ขาและรองเท้าบูทแล็บ 3D (ขยับสลับซ้ายขวา)
    if (p.alive) {
      ctx.fillStyle = suit;
      ctx.beginPath(); ctx.roundRect(-11, 12 + stride * 4.2, 9.5, 11, 4.5); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(2, 12 - stride * 4.2, 9.5, 11, 4.5); ctx.fill(); ctx.stroke();
      // พื้นรองเท้าสีเข้ม
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-10, 19 + stride * 4.2, 7.5, 3); ctx.fillRect(3, 19 - stride * 4.2, 7.5, 3);
    }

    // 5. ลำตัวชุดแล็บ 3.5D (Studio Top-Left Key Light + Rim Highlight)
    const bodyG = ctx.createRadialGradient(-5, -2, 2, 0, 6, 22);
    bodyG.addColorStop(0, '#ffffff');
    bodyG.addColorStop(0.26, suit);
    bodyG.addColorStop(0.84, suit);
    bodyG.addColorStop(1, '#0b1628');
    ctx.fillStyle = bodyG; ctx.strokeStyle = '#08101c'; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.roundRect(-15, -6, 30, 24, 12); ctx.fill(); ctx.stroke();

    // ผ้าพันคอ SB + ตราขวดทดลองเรืองแสง
    ctx.fillStyle = '#00d2c0';
    ctx.beginPath(); ctx.roundRect(-13, -6, 26, 6.5, 3.2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath(); ctx.arc(3, 6, 3.6, 0, Math.PI * 2); ctx.fill();

    // แขนแกว่งด้านหน้า 3D
    ctx.save(); ctx.translate(9, 2); ctx.rotate(-stride * 0.45);
    ctx.fillStyle = suit; ctx.beginPath(); ctx.roundRect(-3.5, 0, 7, 12, 3.5); ctx.fill(); ctx.stroke();
    ctx.restore();

    // 6. หูกระต่าย Mascot 3.5D ขยับตามแรงเฉื่อย (Spring Ear Physics)
    const drawEar35 = (ex, baseAng) => {
      ctx.save(); ctx.translate(ex, -23); ctx.rotate(baseAng + p.earLag);
      const eg = ctx.createLinearGradient(-5, -22, 5, 0);
      eg.addColorStop(0, '#ffffff'); eg.addColorStop(0.75, '#e2e8f0'); eg.addColorStop(1, '#cbd5e1');
      ctx.fillStyle = eg; ctx.strokeStyle = '#08101c'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(0, -11, 5.8, 13.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = suit; ctx.globalAlpha *= 0.65;
      ctx.beginPath(); ctx.ellipse(0, -10, 2.9, 8.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    drawEar35(-7, -0.16);
    drawEar35(7, 0.14);

    // 7. หัวกลม Pixar 3.5D (Radial Gloss + Specular Rim Light)
    const headG = ctx.createRadialGradient(-5, -20, 2, 0, -14, 18);
    headG.addColorStop(0, '#ffffff');
    headG.addColorStop(0.68, '#f1f5f9');
    headG.addColorStop(1, '#94a3b8');
    ctx.fillStyle = headG; ctx.strokeStyle = '#08101c'; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.arc(0, -15, 15.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // หมวก/แถบสีชุดประจำตัวบนหัว + ไฮไลต์เงาวับ
    ctx.fillStyle = suit;
    ctx.beginPath(); ctx.arc(0, -25, 8.5, Math.PI, 0); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    ctx.beginPath(); ctx.ellipse(-6, -22, 4, 2, -0.5, 0, Math.PI * 2); ctx.fill();

    // แก้มชมพู + จมูกกระต่ายจิ๋ว
    ctx.fillStyle = 'rgba(244, 114, 182, .48)';
    ctx.beginPath(); ctx.ellipse(-7, -11, 3.4, 2.1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(9.5, -11, 3.4, 2.1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fb7185';
    ctx.beginPath(); ctx.arc(1.5, -11.5, 1.5, 0, Math.PI * 2); ctx.fill();

    // ตาหันมองตามทิศเดิน + กะพริบตา / แว่นดำสายลับ
    const exOff = Math.max(-1.6, Math.min(1.6, (p.lookX || 0) * (p.face || 1) * 1.4));
    const eyOff = Math.max(-1.2, Math.min(1.2, (p.lookY || 0) * 1.2));
    if (p.role === 'imp' && (isImp || ended)) {
      ctx.fillStyle = '#09111f';
      ctx.beginPath(); ctx.roundRect(-7, -19.5, 19, 7.5, 3.5); ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-4, -17.5, 5.5, 2.2); ctx.fillRect(4.5, -17.5, 5.5, 2.2);
    } else {
      const blink = Math.sin(now / 1450 + p.slot * 2.1) > 0.975;
      ctx.fillStyle = '#0f172a';
      if (blink) {
        ctx.fillRect(-6, -16, 4.5, 1.6); ctx.fillRect(4, -16, 4.5, 1.6);
      } else {
        ctx.beginPath(); ctx.arc(-4 + exOff, -16 + eyOff, 2.8, 0, Math.PI * 2); ctx.arc(6 + exOff, -16 + eyOff, 2.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(-3.1 + exOff, -17 + eyOff, 1.1, 0, Math.PI * 2); ctx.arc(6.9 + exOff, -17 + eyOff, 1.1, 0, Math.PI * 2); ctx.fill();
      }
    }

    // วงแหวนวิญญาณ 3.5D เรืองแสง
    if (!p.alive) {
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(0, -47, 12, 4, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    // 8. ป้ายชื่อ 3.5D Glass Pill บนหัว (+ ไอคอนไมค์ถ้ากำลังพูด!)
    ctx.font = '700 12px Prompt, sans-serif'; ctx.textAlign = 'center';
    const label = (talking ? '🎙️ ' : '') + p.name;
    const tw = ctx.measureText(label).width + 16;
    ctx.fillStyle = talking ? 'rgba(6, 78, 59, .86)' : 'rgba(7, 15, 28, .78)';
    ctx.beginPath(); ctx.roundRect(-tw / 2, -65, tw, 20, 10); ctx.fill();
    ctx.strokeStyle = talking ? '#34d399' : (p.role === 'imp' && isImp ? 'rgba(244, 63, 94, .8)' : 'rgba(255, 255, 255, .24)');
    ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = p.role === 'imp' && isImp ? '#fb7185' : '#f8fafc';
    ctx.fillText(label, 0, -51);
    ctx.restore();
  };

  // Main 60fps 3.5D Loop
  const loop = (now) => {
    if (dead) return;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    if (!paused && !ended) {
      if (freezeCd > 0) freezeCd = Math.max(0, freezeCd - dt * 1000);
      if (sabCd > 0) sabCd = Math.max(0, sabCd - dt * 1000);
      if (shake > 0) shake = Math.max(0, shake - dt * 36);

      let vx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + joy.dx;
      let vy = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) + joy.dy;

      if (Math.hypot(vx, vy) < 0.08 && clickTarget) {
        const dx = clickTarget.x - me.x, dy = clickTarget.y - me.y, dm = Math.hypot(dx, dy);
        if (dm < 14) clickTarget = null;
        else { vx = dx / dm; vy = dy / dm; }
      }

      const vm = Math.hypot(vx, vy);
      if (vm > 0.08) {
        if (vm > 1) { vx /= vm; vy /= vm; }
        me.vx = vx * SPEED; me.vy = vy * SPEED;
        me.lookX = vx; me.lookY = vy;
        if (Math.abs(vx) > 0.1) me.face = vx >= 0 ? 1 : -1;
        me.walkPhase += dt * 14;
        const nx = me.x + me.vx * dt, ny = me.y + me.vy * dt;
        const movedX = !me.alive || canWalk(nx, me.y, 16);
        const movedY = !me.alive || canWalk(me.x, ny, 16);
        if (movedX) me.x = Math.max(40, Math.min(MAP_W - 40, nx));
        if (movedY) me.y = Math.max(40, Math.min(MAP_H - 40, ny));
        if (!movedX && !movedY) clickTarget = null;
        if (me.alive && Math.random() < 0.36) dusts.push({ x: me.x + (Math.random() - 0.5) * 10, y: me.y + 18, r: 3.5 + Math.random() * 3, a: 0.45 });
      } else { me.vx = 0; me.vy = 0; }

      players.filter((p) => !p.me && !p.is_bot).forEach((p) => {
        const dx = p.rx - p.x, dy = p.ry - p.y;
        if (Math.hypot(dx, dy) > 2) {
          p.x += dx * Math.min(1, dt * 8); p.y += dy * Math.min(1, dt * 8);
          p.vx = dx * 5; p.vy = dy * 5; p.lookX = dx; p.lookY = dy;
          if (Math.abs(dx) > 1) p.face = dx >= 0 ? 1 : -1;
          p.walkPhase += dt * 12;
        } else { p.vx = 0; p.vy = 0; }
      });

      updateBots(dt, now);

      if (gameId && now - lastSync > 480 && (vm > 0.08 || hasOtherHumans)) {
        lastSync = now;
        const t0 = performance.now();
        rpc('lm_sync', { p_game: gameId, p_x: Math.round(me.x), p_y: Math.round(me.y) }).then(() => {
          pingMs = Math.max(12, Math.round(performance.now() - t0));
          const pe = $('#lmPing', host); if (pe) pe.textContent = `Ping: ${pingMs} ms`;
        }).catch(() => {});
      }
      if (gameId && hasOtherHumans && now - lastPoll > 1200) {
        lastPoll = now;
        rpc('lm_state', { p_game: gameId }, { fresh: true }).then((r) => {
          if (!r.ok || !r.data?.players) return;
          r.data.players.forEach((rp) => {
            const loc = players.find((x) => x.emp_id && x.emp_id === rp.emp_id && !x.me);
            if (loc && Number.isFinite(rp.x) && Number.isFinite(rp.y)) { loc.rx = rp.x; loc.ry = rp.y; }
          });
        }).catch(() => {});
      }
    }

    // อัปเดตอนุภาค 3.5D
    for (let i = dusts.length - 1; i >= 0; i--) { dusts[i].a -= dt * 1.4; dusts[i].r += dt * 7; if (dusts[i].a <= 0) dusts.splice(i, 1); }
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.92; s.vy *= 0.92; s.a -= dt * 1.3; s.rot += dt * 6;
      if (s.a <= 0) shards.splice(i, 1);
    }

    cam.x += (me.x - cam.x) * 0.16;
    cam.y += (me.y - cam.y) * 0.16;
    const sxOff = shake > 0.2 ? (Math.random() - 0.5) * shake : 0;
    const syOff = shake > 0.2 ? (Math.random() - 0.5) * shake : 0;

    const W = innerWidth, H = innerHeight;
    ctx.fillStyle = '#030812';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W / 2 - cam.x + sxOff, H / 2 - cam.y + syOff);

    // ฉากนอกห้องแล็บ 3.5D (Nano Banana World Map มัวๆ นอกผนังให้มิติลึก)
    if (tex.world.ok) {
      ctx.save(); ctx.globalAlpha = 0.22; ctx.drawImage(tex.world.img, 0, 0, MAP_W, MAP_H); ctx.restore();
    }

    // 1) โครงเงากำแพงนอก 3.5D หนาๆ ใต้ทุกห้องและทางเดิน
    ctx.fillStyle = '#050c18';
    ROOMS.forEach((r) => ctx.fillRect(r.x - 16, r.y - 34, r.w + 32, r.h + 50));
    CORRIDORS.forEach((c) => ctx.fillRect(c.x - 10, c.y - 18, c.w + 20, c.h + 28));

    // 2) ทางเดิน 3.5D + เส้นใยนำแสง Fiber-Optic วิ่งผ่านพื้น
    CORRIDORS.forEach((c) => {
      const cg = ctx.createLinearGradient(c.x, c.y, c.x, c.y + c.h);
      cg.addColorStop(0, '#1e3247'); cg.addColorStop(0.5, '#132234'); cg.addColorStop(1, '#0d1928');
      ctx.fillStyle = cg; ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.fillStyle = '#294059'; ctx.fillRect(c.x, c.y, c.w, 13);
      ctx.strokeStyle = 'rgba(0, 210, 190, .35)'; ctx.lineWidth = 2; ctx.strokeRect(c.x, c.y, c.w, c.h);
      // คลื่นไฟวิ่งกลางทางเดิน
      ctx.strokeStyle = `rgba(0, 245, 212, ${(0.22 + Math.sin(now / 260) * 0.14).toFixed(2)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      if (c.w >= c.h) { ctx.moveTo(c.x + 8, c.y + c.h / 2); ctx.lineTo(c.x + c.w - 8, c.y + c.h / 2); }
      else { ctx.moveTo(c.x + c.w / 2, c.y + 8); ctx.lineTo(c.x + c.w / 2, c.y + c.h - 8); }
      ctx.stroke();
    });

    // 3) 7 ห้องแล็บ 3.5D — ใช้พื้นผิว Nano Banana Pixar 3.5D จริงด้านใน + กำแพง Bevel 3D + แสง Volumetric!
    ROOMS.forEach((r) => {
      const wallH = 30;
      // ผนังด้านบน 3.5D (คิ้วบนสว่าง + หน้าผนังไล่เฉด + เส้นไฟ LED นีออน)
      const wg = ctx.createLinearGradient(0, r.y - wallH, 0, r.y);
      wg.addColorStop(0, '#364d68'); wg.addColorStop(0.25, '#223347'); wg.addColorStop(1, '#121e2e');
      ctx.fillStyle = wg; ctx.fillRect(r.x, r.y - wallH, r.w, wallH);
      ctx.fillStyle = r.color; ctx.globalAlpha = 0.65; ctx.fillRect(r.x, r.y - 5, r.w, 5); ctx.globalAlpha = 1;

      // พื้นห้องด้วยภาพ 3.5D จาก Nano Banana (เห็นชัดเต็มตา!)
      ctx.save();
      ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
      const rt = roomTex(r.id);
      if (rt.ok) {
        ctx.drawImage(rt.img, r.x, r.y, r.w, r.h);
        // ย้อมโทนสีประจำห้องบางๆ ให้แยกห้องได้ทันที
        ctx.fillStyle = r.floor; ctx.globalAlpha = 0.28; ctx.fillRect(r.x, r.y, r.w, r.h); ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = r.floor; ctx.fillRect(r.x, r.y, r.w, r.h);
      }
      // แสง Volumetric Spotlight กลางห้อง
      const spg = ctx.createRadialGradient(r.x + r.w / 2, r.y + r.h / 2, 18, r.x + r.w / 2, r.y + r.h / 2, Math.max(r.w, r.h) * 0.62);
      spg.addColorStop(0, 'rgba(255,255,255,.12)');
      spg.addColorStop(1, 'rgba(3, 8, 18, .42)');
      ctx.fillStyle = spg; ctx.fillRect(r.x, r.y, r.w, r.h);
      // เงา Ambient Occlusion ใต้ผนังบน
      const ao = ctx.createLinearGradient(0, r.y, 0, r.y + 30);
      ao.addColorStop(0, 'rgba(0,0,0,.58)'); ao.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ao; ctx.fillRect(r.x, r.y, r.w, 30);
      ctx.restore();

      // ขอบกำแพงเข้ม 3.5D + กรอบเรืองแสงประจำห้อง
      ctx.strokeStyle = '#070e1a'; ctx.lineWidth = 5; ctx.strokeRect(r.x, r.y - wallH, r.w, r.h + wallH);
      ctx.strokeStyle = r.color; ctx.lineWidth = 2.6; ctx.strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);

      // ป้ายชื่อห้อง 3.5D บนคิ้วผนังด้านบน
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '800 14px Prompt, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`${r.ic} ${L(r.th, r.en)}`, r.x + r.w / 2, r.y - 11);
    });

    // โต๊ะประชุมฉุกเฉิน 3.5D + วงแหวนโฮโลแกรมหมุนได้
    ctx.save(); ctx.translate(EMERGENCY_BTN.x, EMERGENCY_BTN.y);
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.ellipse(0, 12, 68, 56, 0, 0, Math.PI * 2); ctx.fill();
    const tg = ctx.createRadialGradient(-16, -16, 8, 0, 0, 62);
    tg.addColorStop(0, '#1e4e68'); tg.addColorStop(0.7, '#0c2738'); tg.addColorStop(1, '#071622');
    ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(0, 0, 62, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#00f5d4'; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.save(); ctx.rotate(now / 900);
    ctx.setLineDash([14, 10]); ctx.strokeStyle = 'rgba(0, 245, 212, .55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 48, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    // ปุ่มแดง 3D นูนกลางโต๊ะ
    const bg = ctx.createRadialGradient(-5, -6, 3, 0, 0, 22);
    bg.addColorStop(0, '#fca5a5'); bg.addColorStop(0.45, '#ef4444'); bg.addColorStop(1, '#991b1b');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fee2e2'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();

    // จุด CCTV 3.5D
    ctx.save(); ctx.translate(CCTV_SPOT.x, CCTV_SPOT.y);
    ctx.fillStyle = 'rgba(245,158,11,.28)'; ctx.beginPath(); ctx.arc(0, 0, 28 + Math.sin(now / 260) * 3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.font = '22px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('📹', 0, 7);
    ctx.restore();

    // ท่อแอร์ Vent 3.5D มีซี่เหล็ก
    VENTS.forEach((v) => {
      ctx.fillStyle = isImp ? 'rgba(139,92,246,.42)' : 'rgba(30,41,59,.8)';
      ctx.beginPath(); ctx.roundRect(v.x - 21, v.y - 14, 42, 28, 6); ctx.fill();
      ctx.strokeStyle = isImp ? '#c084fc' : '#64748b'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1.6;
      for (let ly = -7; ly <= 7; ly += 7) { ctx.beginPath(); ctx.moveTo(v.x - 14, v.y + ly); ctx.lineTo(v.x + 14, v.y + ly); ctx.stroke(); }
    });

    // 5 จุดภารกิจ 3.5D Hologram Beacon
    TASK_SPOTS.forEach((t) => {
      const done = me.doneTasks.has(t.id);
      const pulse = 25 + Math.sin(now / 210) * 4.5;
      ctx.save(); ctx.translate(t.x, t.y);
      ctx.fillStyle = done ? 'rgba(16,185,129,.26)' : 'rgba(251,191,36,.32)';
      ctx.beginPath(); ctx.arc(0, 0, pulse, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = done ? '#10b981' : '#fbbf24'; ctx.lineWidth = 3; ctx.stroke();
      if (!done) {
        ctx.save(); ctx.rotate(-now / 650);
        ctx.setLineDash([8, 6]); ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      ctx.font = '20px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(done ? '✅' : t.ic, 0, 7);
      ctx.restore();
    });

    if (lightsOff) {
      const f = SABOTAGE_FIX.lights;
      ctx.fillStyle = 'rgba(239,68,68,.46)'; ctx.beginPath(); ctx.arc(f.x, f.y, 30 + Math.sin(now / 120) * 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 3; ctx.stroke();
      ctx.font = '22px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('⚡', f.x, f.y + 8);
    }

    if (clickTarget) {
      ctx.strokeStyle = 'rgba(0, 245, 212, .75)'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(clickTarget.x, clickTarget.y, 10 + Math.sin(now / 110) * 3.5, 0, Math.PI * 2); ctx.stroke();
    }

    dusts.forEach((d) => {
      ctx.fillStyle = `rgba(226, 232, 240, ${d.a.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
    });

    // ร่างน้องกระต่ายที่โดนแช่แข็ง (3.5D Ice Crystal Tomb)
    bodies.forEach((b) => {
      ctx.save(); ctx.translate(b.x, b.y);
      ctx.fillStyle = 'rgba(0,0,0,.48)'; ctx.beginPath(); ctx.ellipse(0, 15, 25, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = b.color || '#38bdf8'; ctx.strokeStyle = '#08101c'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.roundRect(-18, -8, 36, 22, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(-10, -2, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const iceG = ctx.createLinearGradient(-22, -26, 22, 18);
      iceG.addColorStop(0, 'rgba(224, 242, 254, .82)');
      iceG.addColorStop(0.5, 'rgba(56, 189, 248, .44)');
      iceG.addColorStop(1, 'rgba(14, 165, 233, .66)');
      ctx.fillStyle = iceG; ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-23, 14); ctx.lineTo(-17, -21); ctx.lineTo(2, -28); ctx.lineTo(21, -17); ctx.lineTo(23, 14); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.font = '700 11px Prompt, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#bae6fd';
      ctx.fillText(`🧊 ${b.name}`, 0, -33);
      ctx.restore();
    });

    // Y-Sort วาดตัวละคร 3.5D ทุกตัวตามลำดับหน้า-หลัง
    players
      .filter((p) => p.alive || !me.alive || p.me)
      .sort((a, b) => a.y - b.y)
      .forEach((p) => drawMascot35D(p, now, dt));

    // เศษผลึกน้ำแข็งระเบิดตอน Freeze
    shards.forEach((s) => {
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot);
      ctx.fillStyle = `rgba(186, 230, 253, ${s.a.toFixed(2)})`;
      ctx.fillRect(-s.sz / 2, -s.sz / 2, s.sz, s.sz * 0.7);
      ctx.restore();
    });

    // ละอองแสง Bioluminescent ลอยในอากาศ 3.5D
    motes.forEach((m) => {
      const mx = m.x + Math.sin(now / 1200 + m.ph) * 18;
      const my = m.y + Math.cos(now / 1400 + m.ph) * 14;
      ctx.fillStyle = m.col; ctx.globalAlpha = 0.28 + Math.sin(now / 600 + m.ph) * 0.18;
      ctx.beginPath(); ctx.arc(mx, my, m.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;

    // ลูกศรนำทาง 3.5D รอบตัวชี้ไปจุดภารกิจ
    if (!isImp || lightsOff) {
      const targets = lightsOff ? [SABOTAGE_FIX.lights] : TASK_SPOTS.filter((t) => !me.doneTasks.has(t.id));
      targets.forEach((t) => {
        if (dist(me, t) < 130) return;
        const ang = Math.atan2(t.y - me.y, t.x - me.x);
        const ax = me.x + Math.cos(ang) * 64, ay = me.y + Math.sin(ang) * 64;
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
        ctx.fillStyle = lightsOff ? '#fb7185' : '#fbbf24';
        ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-6, -6.5); ctx.lineTo(-3, 0); ctx.lineTo(-6, 6.5); ctx.closePath(); ctx.fill();
        ctx.restore();
      });
    }

    ctx.restore();

    // Fog of War
    const visR = !me.alive ? 540 : (lightsOff && !isImp ? 170 : isImp ? 430 : 340);
    const grd = ctx.createRadialGradient(W / 2, H / 2, visR * 0.5, W / 2, H / 2, visR);
    grd.addColorStop(0, 'rgba(3, 8, 18, 0)');
    grd.addColorStop(1, lightsOff && !isImp ? 'rgba(3, 8, 18, .92)' : 'rgba(3, 8, 18, .62)');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H);

    // ฉากเอฟเฟกต์ Freeze Splash สไตล์อนิเมะ / Among Us
    if (splash && now < splash.until) {
      ctx.save();
      ctx.fillStyle = 'rgba(220, 38, 38, .85)';
      ctx.fillRect(0, H / 2 - 78, W, 156);
      ctx.fillStyle = 'rgba(254, 226, 226, .92)';
      ctx.fillRect(0, H / 2 - 24, W, 48);
      ctx.fillStyle = '#0f172a'; ctx.font = '900 28px Prompt, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`🧊 ${splash.killer.name}  ⚡  ${splash.victim.name}`, W / 2, H / 2 + 10);
      ctx.restore();
    } else { splash = null; }

    // Overlay แผนที่เต็มจอ (M)
    if (showMap) {
      const mw = Math.min(680, W - 40), mh = mw * (MAP_H / MAP_W);
      const mx = (W - mw) / 2, my = (H - mh) / 2;
      ctx.save();
      ctx.fillStyle = 'rgba(3, 8, 18, .88)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#081524'; ctx.beginPath(); ctx.roundRect(mx - 12, my - 12, mw + 24, mh + 24, 18); ctx.fill();
      ctx.strokeStyle = '#00c3b3'; ctx.lineWidth = 2.5; ctx.stroke();
      const msx = mw / MAP_W, msy = mh / MAP_H;
      CORRIDORS.forEach((c) => { ctx.fillStyle = '#142a40'; ctx.fillRect(mx + c.x * msx, my + c.y * msy, c.w * msx, c.h * msy); });
      ROOMS.forEach((r) => {
        ctx.fillStyle = r.floor; ctx.fillRect(mx + r.x * msx, my + r.y * msy, r.w * msx, r.h * msy);
        ctx.strokeStyle = r.color; ctx.lineWidth = 1.6; ctx.strokeRect(mx + r.x * msx, my + r.y * msy, r.w * msx, r.h * msy);
        ctx.fillStyle = '#e2e8f0'; ctx.font = '700 11px Prompt, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(L(r.th, r.en).split(' ')[0], mx + (r.x + r.w / 2) * msx, my + (r.y + r.h / 2) * msy + 4);
      });
      if (!isImp) TASK_SPOTS.filter((t) => !me.doneTasks.has(t.id)).forEach((t) => {
        ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(mx + t.x * msx, my + t.y * msy, 6, 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = '#00f5d4'; ctx.beginPath(); ctx.arc(mx + me.x * msx, my + me.y * msy, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#94a3b8'; ctx.font = '600 12px Prompt, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(L('คลิกที่ใดก็ได้หรือกด M เพื่อปิดแผนที่ · 🟡 = จุดภารกิจ · 🟢 = คุณ', 'Click anywhere or press M to close · 🟡 Tasks · 🟢 You'), W / 2, my + mh + 30);
      ctx.restore();
    }

    // อัปเดต HUD & ปุ่ม Action
    const rm = roomAt(me.x, me.y);
    const rTxt = $('#lmRoomTxt', host); if (rTxt) rTxt.textContent = rm ? `${rm.ic} ${L(rm.th, rm.en)}` : '🚶 ' + L('ทางเดิน', 'Hallway');
    const tp = taskProgress();
    const tf = $('#lmTaskFill', host), tt = $('#lmTaskTxt', host);
    if (tf) tf.style.width = tp + '%';
    if (tt) tt.textContent = `TOTAL TASKS: ${tp}%`;
    const sa = $('#lmSabAlert', host); if (sa) sa.hidden = !lightsOff;

    const canFix = lightsOff && dist(me, SABOTAGE_FIX.lights) < 115;
    const tkNow = nearestTask();
    const canCctv = me.alive && dist(me, CCTV_SPOT) < 100;
    const canEmer = me.alive && emerLeft > 0 && dist(me, EMERGENCY_BTN) < 110;
    const useBtn = $('#actUse', host);
    if (useBtn) {
      const okUse = !!(canFix || tkNow || canCctv || canEmer);
      useBtn.disabled = !okUse;
      useBtn.textContent = canFix ? '🔧 ' + L('ซ่อมไฟ', 'FIX')
        : tkNow ? `${tkNow.ic} ${L('ทำภารกิจ', 'TASK')}`
        : canCctv ? '📹 CCTV'
        : canEmer ? '🔔 ' + L('ประชุม', 'MEETING')
        : '✋ USE';
    }
    const repBtn = $('#actRep', host);
    const hasBody = !!nearestBody();
    if (repBtn) { repBtn.disabled = !hasBody; repBtn.classList.toggle('lm-rep-hot', hasBody); }

    if (isImp) {
      const fb = $('#actFreeze', host);
      if (fb) {
        fb.disabled = !me.alive || !nearestTarget() || freezeCd > 0;
        fb.textContent = freezeCd > 0 ? `🧊 ${Math.ceil(freezeCd / 1000)}s` : '🧊 FREEZE';
      }
      const vb = $('#actVent', host);
      if (vb) vb.disabled = !me.alive || !nearestVent();
      const sb = $('#actSab', host);
      if (sb) {
        sb.disabled = !me.alive || sabCd > 0 || lightsOff;
        sb.textContent = sabCd > 0 ? `⚡ ${Math.ceil(sabCd / 1000)}s` : '⚡ SABOTAGE';
      }
    }

    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  function cleanup() {
    dead = true;
    cancelAnimationFrame(raf);
    voice.destroy();
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('pointerup', stopMouseWalk);
  }
  return cleanup;
}
