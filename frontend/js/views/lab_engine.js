// js/views/lab_engine.js — ⚙️ Lab Mystery 3D 60fps Engine (#0201)
// แก้ทุกบัคค้าง/z-index · รองรับ WASD (ไทย/อังกฤษ) + ลูกศร + คลิกเดิน PC + จอยสติ๊ก · ซิงก์สด Smooth Lerp
// ตัวละคร SB Mascot Bunny 3D แยกสี + ป้ายชื่อบนหัว · แผนที่ 3D Nano Banana + Minimap · ฉาก Freeze Splash สไตล์ Among Us
import { rpc } from '../core/api.js';
import { L, esc, toast, modal, $ } from '../core/ui.js';
import { MAP_W, MAP_H, ROOMS, CORRIDORS, VENTS, TASK_SPOTS, EMERGENCY_BTN, CCTV_SPOT, SABOTAGE_FIX, canWalk, roomAt, spawnPos } from './lab_map.js';
import { openLabTask, openMeetingCards } from './lab_tasks.js';

const SPEED = 245;
const BOT_SPEED = 148;
const dist = (a, b) => Math.hypot((a.x || 0) - (b.x || 0), (a.y || 0) - (b.y || 0));

/** เปิดสนามเล่นจริง 60fps ของ Lab Mystery · onExit() เรียกเมื่อออกจากเกม */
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
      rx: sp.x, ry: sp.y, // target coords for live remote human lerp
      vx: 0, vy: 0, face: 1, walkPhase: idx * 1.3,
      alive: p.alive !== false, frozen: false,
      target: null, waitUntil: 0,
      killCd: 11000 + idx * 1500,
      doneTasks: new Set(),
    };
  });
  const me = players.find((p) => p.me) || players[0];
  const isImp = me.role === 'imp';
  const hasOtherHumans = players.some((p) => !p.me && !p.is_bot);

  // โหลดภาพแมพ 3D จาก Nano Banana มาซ้อนเป็นพื้นหลังโลก
  const mapImg = new Image();
  let mapReady = false;
  mapImg.onload = () => { mapReady = true; };
  mapImg.src = 'img/lm/map-lab-floor-3d.jpg';

  // สถานะเกม
  let dead = false, paused = true, inTask = false, inMeet = false, ended = false, showMap = false;
  let lightsOff = false, sabCd = 0, freezeCd = 0, emerLeft = 1;
  let myFreezes = 0, myTasks = 0, lastSync = 0, lastPoll = 0, pingMs = 32;
  let splash = null; // { killer, victim, until } — ฉากเอฟเฟกต์แช่แข็งสไตล์ Among Us
  let clickTarget = null; // { x, y } — คลิกพื้นเดินบน PC
  let bodies = [];
  const dusts = []; // ฝุ่นใต้เท้าตอนวิ่งให้ตัวละครดูเหยียบพื้นจริงไม่ลอย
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
        <span class="lm-alert-pill" id="lmSabAlert" hidden>⚡ ${L('ไฟดับ! ไปซ่อมที่ห้อง IT Server', 'LIGHTS OUT! Fix at IT Server')}</span>
        <small id="lmPing" style="color:#94a3b8;font-size:11px;margin-left:auto">Ping: 32 ms</small>
        <button type="button" class="btn3d sm glass" id="lmMapBtn" title="${L('แผนที่ (M)', 'Map (M)')}">🗺️ ${L('แผนที่', 'Map')}</button>
        <button type="button" class="btn3d sm glass" id="lmQuitBtn">✕ ${L('ออก', 'Exit')}</button>
      </div>
    </div>

    <div class="lm-quest-hud" id="lmQuestHud"></div>

    <div class="lm-pc-hint">⌨️ ${L('เดิน: WASD / ลูกศร / คลิกบนพื้น · ทำภารกิจ: E หรือ Space · แผนที่: M', 'Move: WASD / Arrows / Click floor · Action: E or Space · Map: M')}</div>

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
        <button type="button" class="btn3d ${isImp ? 'purple' : 'primary'}" id="lmGoNow">🚀 ${L('เริ่มลงสนาม!', 'ENTER LAB')}</button>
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

  // อัปเดตกล่องรายการภารกิจลอยด้านซ้าย
  const paintQuests = () => {
    const box = $('#lmQuestHud', host);
    if (!box) return;
    if (isImp) {
      box.innerHTML = `<b>🕵️ ${L('ภารกิจสายลับ (Saboteur)', 'Saboteur Goals')}</b>
        <div class="lm-qitem">🧊 ${L(`แช่แข็งนักวิจัยแล้ว: ${myFreezes} คน`, `Frozen: ${myFreezes}`)}</div>
        <div class="lm-qitem">🌀 ${L('มุดท่อแอร์ (Vent) หนีพยาน', 'Use Vents to escape')}</div>
        <div class="lm-qitem">⚡ ${L('ป่วนไฟดับที่ห้อง IT Server', 'Sabotage lights to blind crew')}</div>`;
      return;
    }
    box.innerHTML = `<b>📋 ${L('ภารกิจของคุณ (คลิกดูตำแหน่ง)', 'Your Tasks')} (${me.doneTasks.size}/${TASK_SPOTS.length})</b>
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

  // คีย์บอร์ด PC — ใช้ e.code รองรับทั้งคีย์บอร์ดภาษาไทยและอังกฤษ 100%!
  const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  const onKeyDown = (e) => {
    if (document.querySelector('.modal-bg')) return;
    if (MOVE_CODES.has(e.code)) {
      e.preventDefault();
      keys.add(e.code);
      clickTarget = null;
    }
    if ((e.code === 'KeyE' || e.code === 'Space') && !paused && !inTask && !inMeet) {
      e.preventDefault();
      triggerUseAction();
    }
    if (e.code === 'KeyM' && !paused && !inTask && !inMeet) {
      e.preventDefault();
      showMap = !showMap;
    }
    if (e.code === 'Escape' && showMap) showMap = false;
  };
  const onKeyUp = (e) => { keys.delete(e.code); };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // คลิกหรือลากบนพื้น Canvas เพื่อเดิน (สะดวกมากบน PC!) + คลิกจุดภารกิจใกล้ตัวได้ทันที
  let mouseWalking = false;
  const setWorldClick = (e) => {
    const rect = cv.getBoundingClientRect();
    const wx = (e.clientX - rect.left) - rect.width / 2 + cam.x;
    const wy = (e.clientY - rect.top) - rect.height / 2 + cam.y;
    // ถ้าคลิกใกล้จุดภารกิจ/ปุ่มฉุกเฉิน/CCTV ที่อยู่ในระยะ → เปิดเลย
    const tk = nearestTask();
    if (tk && Math.hypot(wx - tk.x, wy - tk.y) < 55) { doTask(); return; }
    if (me.alive && dist(me, CCTV_SPOT) < 95 && Math.hypot(wx - CCTV_SPOT.x, wy - CCTV_SPOT.y) < 50) { openCctv(); return; }
    if (me.alive && emerLeft > 0 && dist(me, EMERGENCY_BTN) < 105 && Math.hypot(wx - EMERGENCY_BTN.x, wy - EMERGENCY_BTN.y) < 62) { emerLeft--; startMeeting(me.name, null); return; }
    clickTarget = { x: Math.max(40, Math.min(MAP_W - 40, wx)), y: Math.max(40, Math.min(MAP_H - 40, wy)) };
  };
  cv.addEventListener('pointerdown', (e) => {
    if (paused || inTask || inMeet) return;
    if (showMap) { showMap = false; return; }
    mouseWalking = true;
    setWorldClick(e);
  });
  cv.addEventListener('pointermove', (e) => { if (mouseWalking && !paused && !inTask && !inMeet) setWorldClick(e); });
  window.addEventListener('pointerup', () => { mouseWalking = false; });

  // Virtual Joystick (ใช้ได้ทั้งเมาส์ PC และทัชมือถือ)
  const joyEl = $('#lmJoy', host), knobEl = $('#lmKnob', host);
  const joyMove = (e) => {
    if (!joy.on || e.pointerId !== joy.id) return;
    const dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const m = Math.hypot(dx, dy) || 1, cl = Math.min(38, m);
    joy.dx = (dx / m) * (cl / 38);
    joy.dy = (dy / m) * (cl / 38);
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

  // คลิกชื่อภารกิจในกล่องซ้าย → เดินอัตโนมัติหรือเปิดแผนที่ชี้จุด
  $('#lmQuestHud', host).addEventListener('click', (e) => {
    const q = e.target.closest('[data-qwalk]');
    if (!q || paused || inTask || inMeet) return;
    const t = TASK_SPOTS.find((x) => x.id === q.dataset.qwalk);
    if (!t) return;
    if (dist(me, t) < 115 && !me.doneTasks.has(t.id)) return doTask();
    showMap = true;
    toast(`${t.ic} ${L('จุดภารกิจนี้อยู่ที่', 'Located in')} ${L(ROOMS.find((r) => r.id === t.room)?.th || '', ROOMS.find((r) => r.id === t.room)?.en || '')}`, 'info', 2500);
  });

  // หลอดภารกิจทีม & ตรวจชนะ/แพ้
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
    if (won) import('../core/fx.js').then((f) => f.confetti({ count: 90 })).catch(() => {});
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

  // เรียกประชุมฉุกเฉิน & โหวตด้วย Meeting Cards 3D + Atomic Lock กัน Report ชนกัน
  const startMeeting = async (callerName, reportedBody = null) => {
    if (inMeet || ended) return;
    inMeet = true; paused = true; showMap = false; clickTarget = null;
    if (gameId && callerName === me.name) {
      const repR = await rpc('lm_report', { p_game: gameId, p_reason: reportedBody ? `body:${reportedBody.name}` : 'emergency' }).catch(() => ({ ok: true }));
      if (repR.ok && repR.data && repR.data.accepted === false) {
        toast(L('เพื่อนกดแจ้งประชุมพร้อมกันพอดี — เข้าสู่ห้องประชุมเดียวกันแล้ว!', 'Another player reported at the same time — syncing meeting!'), 'info', 2800);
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
      players: players.map((p) => ({ id: p.id, name: p.name, color: p.color, alive: p.alive })),
      onVote: (v) => { setTimeout(() => { document.querySelector('.modal-bg')?.remove(); tallyAndEject(v); }, 450); },
    });
  };

  // กล้องวงจรปิด CCTV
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

  // Action Helpers (ขยายระยะให้กดง่ายลื่นไหล)
  const nearestTask = () => (!isImp ? TASK_SPOTS.find((t) => !me.doneTasks.has(t.id) && dist(me, t) < 115) : null);
  const nearestBody = () => (me.alive ? bodies.find((b) => dist(me, b) < 125) : null);
  const nearestTarget = () => (isImp && me.alive ? players.find((p) => p.alive && p.role === 'crew' && dist(me, p) < 115) : null);
  const nearestVent = () => (isImp && me.alive ? VENTS.find((v) => dist(me, v) < 95) : null);

  const doTask = async () => {
    const tk = nearestTask(); if (!tk || inTask || inMeet) return;
    inTask = true; paused = true; clickTarget = null; keys.clear();
    const ok = await openLabTask(tk.id);
    inTask = false; paused = false;
    if (ok) {
      me.doneTasks.add(tk.id);
      myTasks++;
      paintQuests();
      checkWin();
    }
  };
  const doFreeze = () => {
    const tgt = nearestTarget(); if (!tgt || freezeCd > 0) return;
    tgt.alive = false; tgt.frozen = true;
    if (gameId && tgt.emp_id) rpc('lm_set_alive', { p_game: gameId, p_target_emp: tgt.emp_id, p_alive: false }).catch(() => {});
    bodies.push({ id: tgt.id, name: tgt.name, color: tgt.color, x: tgt.x, y: tgt.y });
    myFreezes++; freezeCd = 12000;
    splash = { killer: me, victim: tgt, until: performance.now() + 1350 };
    paintQuests();
    toast(`🧊 ${L(`แช่แข็ง ${tgt.name} สำเร็จ!`, `Froze ${tgt.name}!`)}`);
    checkWin();
  };
  const doVent = () => {
    const v = nearestVent(); if (!v) return;
    const nextId = v.to[Math.floor(Math.random() * v.to.length)];
    const dst = VENTS.find((x) => x.id === nextId);
    if (dst) { me.x = dst.x; me.y = dst.y; clickTarget = null; toast('🌀 ' + L('มุดท่อแอร์ข้ามห้องแล้ว!', 'Vented to another room!')); }
  };
  const doSabotage = () => {
    if (sabCd > 0 || lightsOff) return;
    lightsOff = true; sabCd = 25000;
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

  // ผูกปุ่ม HUD ทั้งหมด
  $('#lmGoNow', host).onclick = () => { $('#lmIntro', host)?.remove(); paused = false; };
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

  // Smart Bots AI Update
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
          bodies.push({ id: prey.id, name: prey.name, color: prey.color, x: prey.x, y: prey.y });
          b.killCd = 18000;
          if (prey.me) {
            splash = { killer: b, victim: prey, until: now + 1450 };
            toast('🧊 ' + L('คุณโดนสายลับแช่แข็ง! เข้าสู่โหมดวิญญาณ 👻 (เดินทะลุกำแพงช่วยทำภารกิจต่อได้)', 'You were frozen! Ghost Mode active 👻'), 'bad', 5000);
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
        const pick = undone.length && Math.random() < 0.72
          ? undone[Math.floor(Math.random() * undone.length)]
          : null;
        b.target = pick
          ? { x: pick.x, y: pick.y, taskId: pick.id }
          : (() => { const r = ROOMS[Math.floor(Math.random() * ROOMS.length)]; return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; })();
      }
      const dx = b.target.x - b.x, dy = b.target.y - b.y, m = Math.hypot(dx, dy) || 1;
      const vx = (dx / m) * BOT_SPEED, vy = (dy / m) * BOT_SPEED;
      const nx = b.x + vx * dt, ny = b.y + vy * dt;
      b.vx = vx; b.vy = vy;
      if (Math.abs(vx) > 8) b.face = vx >= 0 ? 1 : -1;
      if (canWalk(nx, b.y, 14)) b.x = nx;
      if (canWalk(b.x, ny, 14)) b.y = ny;
      else if (Math.random() < 0.05) b.target = null;
      b.walkPhase += dt * 10;
    });
  };

  // วาดตัวละคร SB Interlab Mascot Bunny 3D (แยกสีชุด + ป้ายชื่อบนหัว + ขาเดิน + หูขยับ + เงา 3D)
  const drawMascotBunny = (p, now, scale = 1) => {
    const moving = Math.hypot(p.vx || 0, p.vy || 0) > 12;
    const stride = moving ? Math.sin(p.walkPhase || now / 90) : 0;
    const bob = p.alive ? (moving ? Math.abs(stride) * -4.5 : Math.sin(now / 320 + p.slot) * 1.4) : Math.sin(now / 200 + p.slot) * 5;
    const suit = p.color || '#00c3b3';

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(scale, scale);

    // 1. เงา Contact Shadow ใต้เท้าแนบพื้น (กันตัวละครดูลอย)
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.beginPath(); ctx.ellipse(0, 21, 17, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath(); ctx.ellipse(0, 21, 22, 9, 0, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.translate(0, p.alive ? (moving ? Math.abs(stride) * -2.6 : 0) : bob);
    if (!p.alive) ctx.globalAlpha = 0.56;
    ctx.scale(p.face || 1, 1);

    // 2. เป้ถังออกซิเจนด้านหลัง (สไตล์ Among Us × SB Lab)
    ctx.fillStyle = suit;
    ctx.strokeStyle = '#09111f'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.roundRect(-20, -4, 9, 20, 5); ctx.fill(); ctx.stroke();

    // 3. ขาเดินขยับซ้าย-ขวา (เฉพาะตอนมีชีวิต)
    if (p.alive) {
      ctx.fillStyle = suit;
      ctx.beginPath(); ctx.roundRect(-11, 12 + stride * 3.5, 9, 10, 4); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(2, 12 - stride * 3.5, 9, 10, 4); ctx.fill(); ctx.stroke();
    }

    // 4. ตัวชุดแล็บ 3D แยกสีประจำตัว + แสงเงา Gradient
    const bodyGrad = ctx.createLinearGradient(-14, -8, 16, 18);
    bodyGrad.addColorStop(0, '#ffffff');
    bodyGrad.addColorStop(0.22, suit);
    bodyGrad.addColorStop(1, '#0b1628');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath(); ctx.roundRect(-14, -6, 28, 23, 11); ctx.fill(); ctx.stroke();

    // ผ้าพันคอ SB Interlab + ตราขวดทดลองบนอก
    ctx.fillStyle = '#00c3b3';
    ctx.beginPath(); ctx.roundRect(-12, -5, 24, 6, 3); ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath(); ctx.arc(2, 5, 3.2, 0, Math.PI * 2); ctx.fill();

    // 5. หูกระต่าย SB Mascot 2 ข้าง (ขยับตามจังหวะเดิน)
    const earTilt = stride * 0.1;
    const drawEar = (ex, ang) => {
      ctx.save(); ctx.translate(ex, -22); ctx.rotate(ang);
      ctx.fillStyle = '#f8fafc'; ctx.strokeStyle = '#09111f'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(0, -10, 5.5, 12.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = suit; ctx.globalAlpha *= 0.6;
      ctx.beginPath(); ctx.ellipse(0, -10, 2.7, 7.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    drawEar(-7, -0.18 - earTilt);
    drawEar(7, 0.16 + earTilt);

    // 6. หัวกลม 3D Mascot กระต่ายสีขาวนุ่ม
    const headGrad = ctx.createRadialGradient(-4, -18, 2, 0, -14, 17);
    headGrad.addColorStop(0, '#ffffff');
    headGrad.addColorStop(0.75, '#e2e8f0');
    headGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = headGrad;
    ctx.strokeStyle = '#09111f'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, -14, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // แถบสีประจำตัวบนหน้าผาก/หมวกแล็บให้แยกสีชัดแม้ซูมออก
    ctx.fillStyle = suit;
    ctx.beginPath(); ctx.arc(0, -24, 8, Math.PI, 0); ctx.fill();

    // แก้มชมพูน่ารัก
    ctx.fillStyle = 'rgba(244, 114, 182, .45)';
    ctx.beginPath(); ctx.ellipse(-7, -10, 3.2, 2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(9, -10, 3.2, 2, 0, 0, Math.PI * 2); ctx.fill();

    // ตากระพริบ / แว่นดำสายลับ (เห็นเฉพาะสายลับด้วยกัน)
    if (p.role === 'imp' && (isImp || ended)) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.roundRect(-7, -18, 18, 7, 3); ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-4, -16, 5, 2); ctx.fillRect(4, -16, 5, 2);
    } else {
      const blink = Math.sin(now / 1400 + p.slot * 2) > 0.97;
      ctx.fillStyle = '#0f172a';
      if (blink) {
        ctx.fillRect(-6, -15, 4, 1.5); ctx.fillRect(4, -15, 4, 1.5);
      } else {
        ctx.beginPath(); ctx.arc(-4, -15, 2.6, 0, Math.PI * 2); ctx.arc(6, -15, 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(-3.2, -16, 1, 0, Math.PI * 2); ctx.arc(6.8, -16, 1, 0, Math.PI * 2); ctx.fill();
      }
    }

    // วงแหวนวิญญาณ 3D
    if (!p.alive) {
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(0, -45, 11, 3.8, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    // 7. ป้ายชื่อ 3D Glass Pill บนหัว (ชัดเป๊ะ อ่านง่าย ไม่ซ้อนตัวละคร)
    ctx.font = '700 12px Prompt, sans-serif';
    ctx.textAlign = 'center';
    const label = p.name + (p.me ? '' : '');
    const tw = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(7, 15, 28, .76)';
    ctx.beginPath(); ctx.roundRect(-tw / 2, -62, tw, 20, 10); ctx.fill();
    ctx.strokeStyle = p.role === 'imp' && isImp ? 'rgba(244, 63, 94, .75)' : 'rgba(255, 255, 255, .24)';
    ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = p.role === 'imp' && isImp ? '#fb7185' : '#f8fafc';
    ctx.fillText(label, 0, -48);
    ctx.restore();
  };

  // Main 60fps Loop
  const loop = (now) => {
    if (dead) return;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    if (!paused && !ended) {
      if (freezeCd > 0) freezeCd = Math.max(0, freezeCd - dt * 1000);
      if (sabCd > 0) sabCd = Math.max(0, sabCd - dt * 1000);

      // คำนวณทิศเดิน (Keyboard e.code + Virtual Joystick + Click-to-Walk PC)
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
        if (Math.abs(vx) > 0.1) me.face = vx >= 0 ? 1 : -1;
        me.walkPhase += dt * 13;
        const nx = me.x + me.vx * dt, ny = me.y + me.vy * dt;
        const movedX = !me.alive || canWalk(nx, me.y, 16);
        const movedY = !me.alive || canWalk(me.x, ny, 16);
        if (movedX) me.x = Math.max(40, Math.min(MAP_W - 40, nx));
        if (movedY) me.y = Math.max(40, Math.min(MAP_H - 40, ny));
        if (!movedX && !movedY) clickTarget = null;
        if (me.alive && Math.random() < 0.35) dusts.push({ x: me.x + (Math.random() - 0.5) * 10, y: me.y + 18, r: 4 + Math.random() * 3, a: 0.45 });
      } else {
        me.vx = 0; me.vy = 0;
      }
      for (let i = dusts.length - 1; i >= 0; i--) {
        dusts[i].a -= dt * 1.4; dusts[i].r += dt * 7;
        if (dusts[i].a <= 0) dusts.splice(i, 1);
      }

      // Smooth Lerp ผู้เล่นคนจริงในห้อง (Multiplayer Live Sync)
      players.filter((p) => !p.me && !p.is_bot).forEach((p) => {
        const dx = p.rx - p.x, dy = p.ry - p.y;
        if (Math.hypot(dx, dy) > 2) {
          p.x += dx * Math.min(1, dt * 8);
          p.y += dy * Math.min(1, dt * 8);
          p.vx = dx * 5; p.vy = dy * 5;
          if (Math.abs(dx) > 1) p.face = dx >= 0 ? 1 : -1;
          p.walkPhase += dt * 11;
        } else { p.vx = 0; p.vy = 0; }
      });

      updateBots(dt, now);

      // ซิงก์ตำแหน่งเราขึ้น Supabase ทุก 480ms (เฉพาะตอนขยับหรือมีคนอื่นในห้อง)
      if (gameId && now - lastSync > 480 && (vm > 0.08 || hasOtherHumans)) {
        lastSync = now;
        const t0 = performance.now();
        rpc('lm_sync', { p_game: gameId, p_x: Math.round(me.x), p_y: Math.round(me.y) }).then(() => {
          pingMs = Math.max(12, Math.round(performance.now() - t0));
          const pe = $('#lmPing', host); if (pe) pe.textContent = `Ping: ${pingMs} ms`;
        }).catch(() => {});
      }
      // ดึงตำแหน่งเพื่อนคนจริงทุก 1200ms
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

    // กล้องตามตัวละครนุ่มลื่น 60fps
    cam.x += (me.x - cam.x) * 0.16;
    cam.y += (me.y - cam.y) * 0.16;

    const W = innerWidth, H = innerHeight;
    ctx.fillStyle = '#040914';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W / 2 - cam.x, H / 2 - cam.y);

    // พื้นหลัง 3D จาก Nano Banana (เบลนด์สวยงามทั่วทั้งแมพ)
    if (mapReady) {
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.drawImage(mapImg, 0, 0, MAP_W, MAP_H);
      ctx.restore();
    }

    // 1) เงาฐานกำแพงนอกของทุกห้องและทางเดิน (ให้โครงสร้างห้องแล็บหนาเหมือนยาน/แล็บจริงแบบ Among Us)
    ctx.fillStyle = '#070f1c';
    ROOMS.forEach((r) => { ctx.fillRect(r.x - 14, r.y - 28, r.w + 28, r.h + 42); });
    CORRIDORS.forEach((c) => { ctx.fillRect(c.x - 10, c.y - 16, c.w + 20, c.h + 26); });

    // 2) พื้นทางเดินแบบแผ่นเหล็ก Sci-Fi + รอยต่อแผ่นพื้น
    CORRIDORS.forEach((c) => {
      ctx.fillStyle = '#1b2c3f'; ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.fillStyle = '#25394f'; ctx.fillRect(c.x, c.y, c.w, 12); // ขอบกำแพงบนทางเดิน
      ctx.strokeStyle = 'rgba(0, 195, 179, .24)'; ctx.lineWidth = 2; ctx.strokeRect(c.x, c.y, c.w, c.h);
      ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 1;
      for (let gx = c.x + 40; gx < c.x + c.w; gx += 40) { ctx.beginPath(); ctx.moveTo(gx, c.y); ctx.lineTo(gx, c.y + c.h); ctx.stroke(); }
    });

    // 3) วาด 7 ห้องแล็บแบบ 2.5D มีผนังหนา, เงาขอบกำแพง (Ambient Occlusion), แผ่นพื้น และเครื่องจักรแล็บ
    ROOMS.forEach((r) => {
      // ผนังด้านบน 2.5D (ดูมีมิติความสูงแบบ Upper Engine ในตัวอย่าง)
      const wallH = 26;
      ctx.fillStyle = '#243447'; ctx.fillRect(r.x, r.y - wallH, r.w, wallH);
      ctx.fillStyle = r.color; ctx.globalAlpha = 0.35; ctx.fillRect(r.x, r.y - 6, r.w, 6); ctx.globalAlpha = 1;
      // พื้นห้อง + แผ่นกระเบื้อง 2.5D
      ctx.fillStyle = r.floor; ctx.fillRect(r.x, r.y, r.w, r.h);
      // เงาตกกระทบใต้กำแพงบน
      const ao = ctx.createLinearGradient(0, r.y, 0, r.y + 26);
      ao.addColorStop(0, 'rgba(0,0,0,.45)'); ao.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ao; ctx.fillRect(r.x, r.y, r.w, 26);
      // แผ่นพื้นตารางแล็บ
      ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 1;
      for (let gx = r.x + 56; gx < r.x + r.w; gx += 56) { ctx.beginPath(); ctx.moveTo(gx, r.y); ctx.lineTo(gx, r.y + r.h); ctx.stroke(); }
      for (let gy = r.y + 56; gy < r.y + r.h; gy += 56) { ctx.beginPath(); ctx.moveTo(r.x, gy); ctx.lineTo(r.x + r.w, gy); ctx.stroke(); }
      // ขอบกำแพงเข้มตัดชัด
      ctx.strokeStyle = '#09111f'; ctx.lineWidth = 5; ctx.strokeRect(r.x, r.y - wallH, r.w, r.h + wallH);
      ctx.strokeStyle = r.color; ctx.lineWidth = 2.5; ctx.strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);

      // 3D Lab Machinery & Interior Props (วางชิดผนังบนไม่บังทางเดิน)
      ctx.save();
      if (r.id === 'rnd') {
        for (let i = 0; i < 3; i++) {
          const px = r.x + 30 + i * 86, py = r.y + 18;
          ctx.fillStyle = '#0f293a'; ctx.strokeStyle = '#09111f'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.roundRect(px, py, 64, 52, 12); ctx.fill(); ctx.stroke();
          ctx.fillStyle = 'rgba(0, 245, 212, .55)'; ctx.beginPath(); ctx.arc(px + 32, py + 26, 15, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#99f6e4'; ctx.lineWidth = 2; ctx.stroke();
        }
      } else if (r.id === 'qc') {
        ctx.fillStyle = '#0c233a'; ctx.strokeStyle = '#09111f'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.roundRect(r.x + 32, r.y + 16, 120, 44, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#38bdf8'; ctx.fillRect(r.x + 44, r.y + 26, 96, 10);
        ctx.fillStyle = '#00f5d4'; ctx.fillRect(r.x + 44, r.y + 42, 60, 6);
      } else if (r.id === 'pantry') {
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = '#3b2b1a'; ctx.strokeStyle = '#09111f'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.roundRect(r.x + 30 + i * 86, r.y + 18, 60, 42, 8); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#fbbf24'; ctx.fillRect(r.x + 40 + i * 86, r.y + 28, 40, 12);
        }
      } else if (r.id === 'server') {
        for (let i = 0; i < 4; i++) {
          const sx = r.x + 26 + i * 102, sy = r.y + 18;
          ctx.fillStyle = '#111c30'; ctx.strokeStyle = '#09111f'; ctx.lineWidth = 3;
          ctx.fillRect(sx, sy, 74, 46); ctx.strokeRect(sx, sy, 74, 46);
          ctx.fillStyle = Math.sin(now / 240 + i) > 0 ? '#22c55e' : '#06b6d4';
          ctx.fillRect(sx + 10, sy + 12, 18, 7); ctx.fillRect(sx + 34, sy + 12, 30, 7);
          ctx.fillStyle = '#a855f7'; ctx.fillRect(sx + 10, sy + 26, 54, 6);
        }
      } else if (r.id === 'cold') {
        for (let i = 0; i < 3; i++) {
          const cx = r.x + 82 + i * 138, cy = r.y + 42;
          ctx.fillStyle = 'rgba(125, 211, 252, .3)'; ctx.strokeStyle = '#09111f'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(cx, cy, 28, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.stroke();
        }
      } else if (r.id === 'warehouse') {
        for (let i = 0; i < 3; i++) {
          const wx = r.x + 30 + i * 116, wy = r.y + 18;
          ctx.fillStyle = '#2d4a3e'; ctx.strokeStyle = '#09111f'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.roundRect(wx, wy, 78, 48, 6); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = '#10b981'; ctx.lineWidth = 1.5; ctx.strokeRect(wx + 8, wy + 8, 62, 32);
        }
      }
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,.32)'; ctx.font = '800 18px Prompt, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`${r.ic} ${L(r.th, r.en)}`, r.x + r.w / 2, r.y + r.h - 16);
    });

    // ฝุ่นใต้เท้าตอนวิ่ง
    dusts.forEach((d) => {
      ctx.fillStyle = `rgba(226, 232, 240, ${d.a.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
    });

    // โต๊ะประชุมฉุกเฉิน 3D ตรงกลางโถง
    ctx.fillStyle = '#0c2738'; ctx.beginPath(); ctx.arc(EMERGENCY_BTN.x, EMERGENCY_BTN.y, 62, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#00c3b3'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(EMERGENCY_BTN.x, EMERGENCY_BTN.y, 21, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fecaca'; ctx.lineWidth = 2; ctx.stroke();

    // จุด CCTV
    ctx.fillStyle = 'rgba(245,158,11,.28)'; ctx.beginPath(); ctx.arc(CCTV_SPOT.x, CCTV_SPOT.y, 26, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = '20px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('📹', CCTV_SPOT.x, CCTV_SPOT.y + 7);

    // ท่อแอร์ Vent
    VENTS.forEach((v) => {
      ctx.fillStyle = isImp ? 'rgba(139,92,246,.38)' : 'rgba(148,163,184,.22)';
      ctx.fillRect(v.x - 19, v.y - 13, 38, 26);
      ctx.strokeStyle = isImp ? '#a855f7' : '#64748b'; ctx.lineWidth = 2; ctx.strokeRect(v.x - 19, v.y - 13, 38, 26);
    });

    // 5 จุดภารกิจพร้อมวงแหวนแสง 3D
    TASK_SPOTS.forEach((t) => {
      const done = me.doneTasks.has(t.id);
      const pulse = 24 + Math.sin(now / 220) * 4;
      ctx.fillStyle = done ? 'rgba(16,185,129,.25)' : 'rgba(251,191,36,.34)';
      ctx.beginPath(); ctx.arc(t.x, t.y, pulse, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = done ? '#10b981' : '#fbbf24'; ctx.lineWidth = 3; ctx.stroke();
      ctx.font = '19px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(done ? '✅' : t.ic, t.x, t.y + 7);
    });

    // จุดซ่อมไฟดับ
    if (lightsOff) {
      const f = SABOTAGE_FIX.lights;
      ctx.fillStyle = 'rgba(239,68,68,.42)'; ctx.beginPath(); ctx.arc(f.x, f.y, 28 + Math.sin(now / 130) * 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 3; ctx.stroke();
      ctx.font = '21px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('⚡', f.x, f.y + 7);
    }

    // วงแหวนจุดคลิกเดินบน PC
    if (clickTarget) {
      ctx.strokeStyle = 'rgba(0, 245, 212, .65)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(clickTarget.x, clickTarget.y, 10 + Math.sin(now / 120) * 3, 0, Math.PI * 2); ctx.stroke();
    }

    // ร่างน้องกระต่ายผู้เล่นที่โดนแช่แข็ง (แสดงสีชุดจริงของเหยื่อ + ก้อนผลึกน้ำแข็ง 3D + วงแหวนแจ้งเตือน)
    bodies.forEach((b) => {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.fillStyle = 'rgba(0,0,0,.42)'; ctx.beginPath(); ctx.ellipse(0, 14, 24, 9, 0, 0, Math.PI * 2); ctx.fill();
      // ตัวกระต่ายสีประจำตัวนอนอยู่ด้านล่าง
      ctx.fillStyle = b.color || '#38bdf8'; ctx.strokeStyle = '#09111f'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.roundRect(-18, -8, 36, 22, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.arc(-10, -2, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // ผลึกน้ำแข็ง 3D ครอบร่าง
      const iceG = ctx.createLinearGradient(-22, -24, 22, 18);
      iceG.addColorStop(0, 'rgba(224, 242, 254, .75)');
      iceG.addColorStop(0.5, 'rgba(56, 189, 248, .42)');
      iceG.addColorStop(1, 'rgba(14, 165, 233, .62)');
      ctx.fillStyle = iceG; ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-22, 14); ctx.lineTo(-16, -20); ctx.lineTo(2, -26); ctx.lineTo(20, -16); ctx.lineTo(22, 14); ctx.closePath(); ctx.fill(); ctx.stroke();
      // ชื่อเหยื่อใต้ก้อนน้ำแข็ง
      ctx.font = '700 11px Prompt, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#bae6fd';
      ctx.fillText(`🧊 ${b.name}`, 0, -30);
      ctx.restore();
    });

    // เรียงลำดับวาดตัวละครตามแกน Y (Y-Sort 2.5D depth)
    players
      .filter((p) => p.alive || !me.alive || p.me)
      .sort((a, b) => a.y - b.y)
      .forEach((p) => drawMascotBunny(p, now));

    // ลูกศรนำทางรอบตัวเราชี้ไปภารกิจที่ยังไม่ได้ทำ (หรือจุดซ่อมไฟ)
    if (!isImp || lightsOff) {
      const targets = lightsOff ? [SABOTAGE_FIX.lights] : TASK_SPOTS.filter((t) => !me.doneTasks.has(t.id));
      targets.forEach((t) => {
        const d = dist(me, t);
        if (d < 130) return;
        const ang = Math.atan2(t.y - me.y, t.x - me.x);
        const ax = me.x + Math.cos(ang) * 62, ay = me.y + Math.sin(ang) * 62;
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
        ctx.fillStyle = lightsOff ? '#fb7185' : '#fbbf24';
        ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -6); ctx.lineTo(-3, 0); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill();
        ctx.restore();
      });
    }

    ctx.restore();

    // Fog of War
    const visR = !me.alive ? 500 : (lightsOff && !isImp ? 165 : isImp ? 400 : 320);
    const grd = ctx.createRadialGradient(W / 2, H / 2, visR * 0.48, W / 2, H / 2, visR);
    grd.addColorStop(0, 'rgba(4, 9, 20, 0)');
    grd.addColorStop(1, lightsOff && !isImp ? 'rgba(4, 9, 20, .93)' : 'rgba(4, 9, 20, .66)');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H);

    // ฉากเอฟเฟกต์ Freeze Splash สไตล์ Among Us (ตัวอย่างภาพที่ 2)
    if (splash && now < splash.until) {
      ctx.save();
      ctx.fillStyle = 'rgba(220, 38, 38, .82)';
      ctx.fillRect(0, H / 2 - 74, W, 148);
      ctx.fillStyle = 'rgba(254, 226, 226, .9)';
      ctx.fillRect(0, H / 2 - 22, W, 44);
      ctx.fillStyle = '#0f172a'; ctx.font = '900 28px Prompt, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`🧊 ${splash.killer.name}  ⚡  ${splash.victim.name}`, W / 2, H / 2 + 10);
      ctx.restore();
    } else { splash = null; }

    // Overlay แผนที่เต็มจอ (กดปุ่ม 🗺️ หรือปุ่ม M)
    if (showMap) {
      const mw = Math.min(680, W - 40), mh = mw * (MAP_H / MAP_W);
      const mx = (W - mw) / 2, my = (H - mh) / 2;
      ctx.save();
      ctx.fillStyle = 'rgba(4, 9, 20, .86)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#081524'; ctx.beginPath(); ctx.roundRect(mx - 12, my - 12, mw + 24, mh + 24, 18); ctx.fill();
      ctx.strokeStyle = '#00c3b3'; ctx.lineWidth = 2.5; ctx.stroke();
      const sx = mw / MAP_W, sy = mh / MAP_H;
      CORRIDORS.forEach((c) => { ctx.fillStyle = '#12283d'; ctx.fillRect(mx + c.x * sx, my + c.y * sy, c.w * sx, c.h * sy); });
      ROOMS.forEach((r) => {
        ctx.fillStyle = r.floor; ctx.fillRect(mx + r.x * sx, my + r.y * sy, r.w * sx, r.h * sy);
        ctx.strokeStyle = r.color; ctx.lineWidth = 1.6; ctx.strokeRect(mx + r.x * sx, my + r.y * sy, r.w * sx, r.h * sy);
        ctx.fillStyle = '#e2e8f0'; ctx.font = '700 11px Prompt, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(L(r.th, r.en).split(' ')[0], mx + (r.x + r.w / 2) * sx, my + (r.y + r.h / 2) * sy + 4);
      });
      if (!isImp) TASK_SPOTS.filter((t) => !me.doneTasks.has(t.id)).forEach((t) => {
        ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(mx + t.x * sx, my + t.y * sy, 6, 0, Math.PI * 2); ctx.fill();
      });
      // ตำแหน่งตัวเรา
      ctx.fillStyle = '#00f5d4'; ctx.beginPath(); ctx.arc(mx + me.x * sx, my + me.y * sy, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#94a3b8'; ctx.font = '600 12px Prompt, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(L('คลิกที่ใดก็ได้หรือกด M เพื่อปิดแผนที่ · 🟡 = จุดภารกิจ · 🟢 = คุณ', 'Click anywhere or press M to close · 🟡 Tasks · 🟢 You'), W / 2, my + mh + 30);
      ctx.restore();
    }

    // อัปเดต HUD & สถานะปุ่ม Action (เปิด/ปิดสว่างชัดแบบ Among Us)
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
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
  }
  return cleanup;
}
