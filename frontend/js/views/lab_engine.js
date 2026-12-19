// js/views/lab_engine.js — ⚙️ Lab Mystery Deep 60fps Canvas Engine + Smart Bots + Fog of War + CCTV + Freeze/Vent/Sabotage + Voting
import { rpc } from '../core/api.js';
import { L, esc, toast, modal, $ } from '../core/ui.js';
import { ROOMS, CORRIDORS, VENTS, TASK_SPOTS, EMERGENCY_BTN, CCTV_SPOT, SABOTAGE_FIX, canWalk, roomAt, spawnPos } from './lab_map.js';
import { openLabTask, openMeetingCards } from './lab_tasks.js';

const SPEED = 220;
const BOT_SPEED = 148;
const dist = (a, b) => Math.hypot((a.x || 0) - (b.x || 0), (a.y || 0) - (b.y || 0));

/** เปิดสนามเล่นจริง 60fps ของ Lab Mystery · onExit() เรียกเมื่อออกจากเกม */
export function startLabMatch(host, state, onExit) {
  const players = (state.players || []).map((p, idx) => {
    const sp = spawnPos(idx, state.players.length);
    return {
      ...p,
      id: p.emp_id || `bot_${p.slot}`,
      x: sp.x, y: sp.y,
      alive: true, frozen: false,
      target: null, waitUntil: 0,
      killCd: 12000 + idx * 1200,
      tasks: TASK_SPOTS.map((t) => t.id),
      doneTasks: new Set(),
    };
  });
  const me = players.find((p) => p.me) || players[0];
  const isImp = me.role === 'imp';

  // ตัวแปรสถานะเกม
  let dead = false, paused = true, inTask = false, inMeet = false, ended = false;
  let lightsOff = false, sabCd = 0, freezeCd = 0, emerLeft = 1;
  let myFreezes = 0, myTasks = 0, lastSync = 0;
  let bodies = []; // [{ id, name, color, x, y, reported }]
  const keys = new Set();
  const joy = { on: false, dx: 0, dy: 0, id: null, ox: 0, oy: 0 };

  host.innerHTML = `<div class="lm-play-shell" id="lmShell">
    <canvas id="lmCv"></canvas>
    <div class="lm-hud-top">
      <div class="lm-hud-bar">
        <span class="lm-role-pill ${isImp ? 'imp' : 'crew'}">${isImp ? '🕵️ ' + L('สายลับป่วนแล็บ', 'SABOTEUR') : '🧪 ' + L('นักวิจัย', 'RESEARCHER')}</span>
        <div class="lm-task-prog"><small id="lmTaskTxt">${L('ภารกิจทีม', 'Team Tasks')}: 0%</small><div class="lm-tbar"><i id="lmTaskFill" style="width:0%"></i></div></div>
        <span class="lm-room-badge" id="lmRoomTxt">🔔 ${L('โถงกลาง', 'Central Hall')}</span>
        <span class="lm-alert-pill" id="lmSabAlert" hidden>⚡ ${L('ไฟดับ! ไปซ่อมที่ห้อง IT Server', 'LIGHTS OUT! Fix at IT Server')}</span>
        <button type="button" class="btn3d sm glass" id="lmQuitBtn">✕ ${L('ออก', 'Exit')}</button>
      </div>
    </div>

    <div class="lm-joy" id="lmJoy" aria-hidden="true"><span class="lm-joy-knob" id="lmKnob"></span></div>

    <div class="lm-act-pad" id="lmActs">
      <button type="button" class="btn3d sm primary lm-abtn" id="actTask" hidden>🧪 ${L('ทำภารกิจ', 'Task')}</button>
      <button type="button" class="btn3d sm gold lm-abtn" id="actFix" hidden>🔧 ${L('ซ่อมไฟดับ', 'Fix Lights')}</button>
      <button type="button" class="btn3d sm glass lm-abtn" id="actCctv" hidden>📹 ${L('ดู CCTV', 'CCTV')}</button>
      <button type="button" class="btn3d sm orange lm-abtn" id="actEmer" hidden>🔔 ${L('เรียกประชุม', 'Meeting')}</button>
      <button type="button" class="btn3d sm orange lm-abtn" id="actRep" hidden>📣 ${L('แจ้งประชุม!', 'REPORT!')}</button>
      <button type="button" class="btn3d sm purple lm-abtn" id="actFreeze" hidden>🧊 ${L('แช่แข็ง', 'FREEZE')}</button>
      <button type="button" class="btn3d sm glass lm-abtn" id="actVent" hidden>🌀 ${L('มุดท่อแอร์', 'VENT')}</button>
      <button type="button" class="btn3d sm purple lm-abtn" id="actSab" hidden>⚡ ${L('ป่วนไฟดับ', 'SABOTAGE')}</button>
    </div>

    <div class="lm-intro-ov" id="lmIntro">
      <div class="lm-intro-box ${isImp ? 'imp' : 'crew'}">
        <img src="${isImp ? 'img/lm/char-saboteur.jpg' : 'img/lm/char-researcher.jpg'}" alt="">
        <span class="lm-role-tag">${isImp ? '🕵️ SABOTEUR' : '🧪 RESEARCHER'}</span>
        <h2>${isImp ? L('คุณคือ สายลับป่วนแล็บ!', 'You are the LAB SABOTEUR!') : L('คุณคือ นักวิจัย SB Lab!', 'You are a LAB RESEARCHER!')}</h2>
        <p>${isImp
          ? L('แอบแช่แข็งนักวิจัย (Freeze) มุดท่อแอร์ (Vent) และป่วนไฟดับ (Sabotage) อย่าให้โดนจับโหวตออก!', 'Freeze researchers, slip through Vents & sabotage lights without getting voted out!')
          : L('เดินทำภารกิจ 5 จุดให้หลอดทีมเต็ม 100% หรือจับโหวตสายลับออกให้หมด! (เดินด้วย WASD / ลูกศร หรือจอยสติ๊ก)', 'Finish 5 lab tasks or vote out the Saboteur! (Move with WASD / Arrows or Joystick)')}</p>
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

  // คีย์บอร์ด PC
  const onKeyDown = (e) => {
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) keys.add(k);
    if ((k === 'e' || k === ' ') && !paused && !inTask && !inMeet) triggerNearestAction();
  };
  const onKeyUp = (e) => keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // Virtual Joystick (มือถือ/ทัชสกรีน)
  const joyEl = $('#lmJoy', host), knobEl = $('#lmKnob', host);
  const joyMove = (e) => {
    if (!joy.on || e.pointerId !== joy.id) return;
    const dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const m = Math.hypot(dx, dy) || 1, cl = Math.min(36, m);
    joy.dx = (dx / m) * (cl / 36);
    joy.dy = (dy / m) * (cl / 36);
    knobEl.style.transform = `translate(${(joy.dx * 34).toFixed(1)}px, ${(joy.dy * 34).toFixed(1)}px)`;
  };
  const joyEnd = (e) => {
    if (e.pointerId !== joy.id) return;
    joy.on = false; joy.dx = 0; joy.dy = 0; knobEl.style.transform = '';
  };
  joyEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const r = joyEl.getBoundingClientRect();
    joy.on = true; joy.id = e.pointerId; joy.ox = r.left + r.width / 2; joy.oy = r.top + r.height / 2;
    joyEl.setPointerCapture?.(e.pointerId);
    joyMove(e);
  });
  joyEl.addEventListener('pointermove', joyMove);
  joyEl.addEventListener('pointerup', joyEnd);
  joyEl.addEventListener('pointercancel', joyEnd);

  // คำนวณหลอดภารกิจรวมของทีม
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
    if (aliveImp === 0 || taskProgress() >= 100) { endMatch('crew', aliveImp === 0 ? L('จับสายลับออกหมดแล้ว!', 'All Saboteurs voted out!') : L('ทำภารกิจห้องแล็บครบ 100%!', 'All Lab Tasks Completed!')); return true; }
    if (aliveImp >= aliveCrew) { endMatch('imp', L('สายลับยึดห้องแล็บสำเร็จ!', 'Saboteurs took over the Lab!')); return true; }
    return false;
  };

  const endMatch = async (winner, reason) => {
    if (ended) return;
    ended = true; paused = true;
    const won = me.role === winner;
    const imps = players.filter((p) => p.role === 'imp').map((p) => p.name).join(', ');
    if (state.id) rpc('lm_finish', { p_game: state.id, p_winner: winner, p_freezes: myFreezes, p_tasks: myTasks }).catch(() => {});
    if (won) import('../core/fx.js').then((f) => f.confetti({ count: 90 })).catch(() => {});
    await modal({
      title: won ? '🏆 ' + L('VICTORY! คุณชนะ!', 'VICTORY!') : '💥 ' + L('DEFEAT! แพ้ในรอบนี้', 'DEFEAT'),
      body: `<div style="text-align:center;display:grid;gap:10px;justify-items:center">
        <img src="${winner === 'imp' ? 'img/lm/char-saboteur.jpg' : 'img/lm/char-researcher.jpg'}" alt="" style="width:140px;height:140px;border-radius:20px;object-fit:cover;border:3px solid ${winner === 'imp' ? '#a855f7' : '#00c3b3'}">
        <h3 style="margin:0">${esc(reason)}</h3>
        <p class="small muted" style="margin:0">${L('สายลับในรอบนี้คือ:', 'Saboteur(s):')} <b style="color:#f43f5e">${esc(imps)}</b></p>
        <div class="row wrap center" style="gap:8px">
          ${isImp ? `<span class="tag accent">🧊 ${L('แช่แข็งไป', 'Freezes')}: ${myFreezes}</span>` : `<span class="tag ok">🧪 ${L('ทำภารกิจไป', 'Tasks')}: ${myTasks}</span>`}
          <span class="tag">${L('โหมดเล่นสนุก (บันทึกสถิติอันดับในเกม)', 'For-fun mode (Stats saved to leaderboard)')}</span>
        </div>
      </div>`,
      actions: [{ label: '🏠 ' + L('กลับหน้าเมนู Lab Mystery', 'Back to Lobby'), kind: 'primary' }],
    });
    cleanup();
    onExit?.();
  };

  // เรียกประชุมฉุกเฉิน & โหวตด้วย Meeting Cards 3D
  const startMeeting = (callerName, reportedBody = null) => {
    if (inMeet || ended) return;
    inMeet = true; paused = true;
    bodies = [];
    // พาผู้เล่นที่ยังมีชีวิตกลับมาล้อมโต๊ะกลาง
    players.forEach((p, idx) => { const sp = spawnPos(idx, players.length); p.x = sp.x; p.y = sp.y; });

    const votes = {};
    const tallyAndEject = (myVote) => {
      votes[me.id] = myVote || 'skip';
      // บอทที่ยังมีชีวิตโหวตอย่างมีเหตุผล (มีโอกาสจับสายลับสูงขึ้นถ้ารอบหลังๆ)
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
      let msg = L('ไม่มีใครถูกโหวตออก (ผลเสมอกันหรือข้ามโหวต)', 'No one was ejected (Skipped / Tie)');
      if (top && !tie && top[0] !== 'skip') {
        const victim = players.find((p) => p.id === top[0]);
        if (victim) {
          victim.alive = false;
          msg = `${victim.name} ${L('ถูกเชิญออกจากห้องแล็บ!', 'was ejected!')} — ${victim.role === 'imp' ? '🕵️ ' + L('เขาคือสายลับจริง!!', 'WAS the Saboteur!!') : '🧪 ' + L('เขาเป็นนักวิจัยผู้บริสุทธิ์…', 'was an innocent Researcher…')}`;
        }
      }
      setTimeout(() => {
        toast(msg, 'info', 4500);
        inMeet = false; paused = false;
        checkWin();
      }, 600);
    };

    toast(reportedBody
      ? `📣 ${callerName} ${L(`พบร่าง ${reportedBody.name} โดนแช่แข็ง!`, `reported ${reportedBody.name}!`)}`
      : `🔔 ${callerName} ${L('กดปุ่มประชุมฉุกเฉิน!', 'called an Emergency Meeting!')}`, 'info', 3500);

    openMeetingCards({
      players: players.map((p) => ({ id: p.id, name: p.name, color: p.color, alive: p.alive })),
      onVote: (v) => { setTimeout(() => { document.querySelector('.modal-bg')?.remove(); tallyAndEject(v); }, 550); },
    });
  };

  // กล้องวงจรปิด CCTV มุมกาแฟ
  const openCctv = () => {
    paused = true;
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

  // Action Helpers
  const nearestTask = () => (!isImp ? TASK_SPOTS.find((t) => !me.doneTasks.has(t.id) && dist(me, t) < 92) : null);
  const nearestBody = () => (me.alive ? bodies.find((b) => dist(me, b) < 110) : null);
  const nearestTarget = () => (isImp && me.alive ? players.find((p) => p.alive && p.role === 'crew' && dist(me, p) < 105) : null);
  const nearestVent = () => (isImp && me.alive ? VENTS.find((v) => dist(me, v) < 88) : null);

  const doTask = async () => {
    const tk = nearestTask(); if (!tk || inTask) return;
    inTask = true; paused = true;
    const ok = await openLabTask(tk.id);
    inTask = false; paused = false;
    if (ok) { me.doneTasks.add(tk.id); myTasks++; checkWin(); }
  };
  const doFreeze = () => {
    const tgt = nearestTarget(); if (!tgt || freezeCd > 0) return;
    tgt.alive = false; tgt.frozen = true;
    bodies.push({ id: tgt.id, name: tgt.name, color: tgt.color, x: tgt.x, y: tgt.y });
    myFreezes++; freezeCd = 12000;
    toast(`🧊 ${L(`แช่แข็ง ${tgt.name} สำเร็จ!`, `Froze ${tgt.name}!`)}`);
    checkWin();
  };
  const doVent = () => {
    const v = nearestVent(); if (!v) return;
    const nextId = v.to[Math.floor(Math.random() * v.to.length)];
    const dst = VENTS.find((x) => x.id === nextId);
    if (dst) { me.x = dst.x; me.y = dst.y; toast('🌀 ' + L('มุดท่อแอร์ข้ามห้องแล้ว!', 'Vented to another room!')); }
  };
  const doSabotage = () => {
    if (sabCd > 0) return;
    lightsOff = true; sabCd = 25000;
    toast('⚡ ' + L('ป่วนไฟดับแล้ว! ระยะมองเห็นของนักวิจัยลดลง!', 'Sabotaged lights! Researcher vision reduced!'), 'bad');
  };
  const triggerNearestAction = () => {
    if (nearestBody()) return startMeeting(me.name, nearestBody());
    if (lightsOff && dist(me, SABOTAGE_FIX.lights) < 95) { lightsOff = false; toast('💡 ' + L('ซ่อมไฟห้องแล็บสำเร็จ!', 'Lights restored!')); return; }
    if (nearestTask()) return doTask();
    if (isImp && nearestTarget() && freezeCd <= 0) return doFreeze();
    if (isImp && nearestVent()) return doVent();
    if (me.alive && dist(me, CCTV_SPOT) < 85) return openCctv();
    if (me.alive && emerLeft > 0 && dist(me, EMERGENCY_BTN) < 95) { emerLeft--; return startMeeting(me.name, null); }
  };

  // ผูกปุ่ม HUD
  $('#lmGoNow', host).onclick = () => { $('#lmIntro', host)?.remove(); paused = false; };
  $('#lmQuitBtn', host).onclick = () => {
    if (state.id && !ended) rpc('lm_quit', { p_game: state.id }).catch(() => {});
    cleanup(); onExit?.();
  };
  $('#actTask', host).onclick = doTask;
  $('#actFix', host).onclick = () => { lightsOff = false; toast('💡 ' + L('ซ่อมไฟห้องแล็บสำเร็จ!', 'Lights restored!')); };
  $('#actCctv', host).onclick = openCctv;
  $('#actEmer', host).onclick = () => { if (emerLeft > 0) { emerLeft--; startMeeting(me.name, null); } };
  $('#actRep', host).onclick = () => { const b = nearestBody(); if (b) startMeeting(me.name, b); };
  $('#actFreeze', host).onclick = doFreeze;
  $('#actVent', host).onclick = doVent;
  $('#actSab', host).onclick = doSabotage;

  // Smart Bots AI Update
  const updateBots = (dt, now) => {
    players.filter((p) => p.is_bot && p.alive).forEach((b) => {
      if (b.killCd > 0) b.killCd -= dt * 1000;
      // บอทนักวิจัยพบร่างโดนแช่แข็ง → กดแจ้งประชุม
      if (b.role === 'crew') {
        const seen = bodies.find((bd) => dist(b, bd) < 95);
        if (seen && Math.random() < 0.03) return startMeeting(b.name, seen);
      }
      // บอทสายลับแอบแช่แข็งนักวิจัยใกล้ตัว (ถ้าไม่มีพยาน)
      if (b.role === 'imp' && b.killCd <= 0) {
        const prey = players.find((x) => x.alive && x.role === 'crew' && dist(b, x) < 92);
        const witness = players.find((x) => x.alive && x.id !== b.id && x.id !== prey?.id && dist(b, x) < 220);
        if (prey && !witness) {
          prey.alive = false; prey.frozen = true;
          bodies.push({ id: prey.id, name: prey.name, color: prey.color, x: prey.x, y: prey.y });
          b.killCd = 18000;
          if (prey.me) toast('🧊 ' + L('คุณโดนสายลับแช่แข็ง! เข้าสู่โหมดวิญญาณ 👻 (เดินทะลุกำแพงช่วยทำภารกิจต่อได้)', 'You were frozen! Ghost Mode active 👻'), 'bad', 5000);
          checkWin();
          return;
        }
      }
      // เดินไปเป้าหมาย
      if (!b.target || dist(b, b.target) < 26) {
        if (b.target && b.target.taskId && b.role === 'crew' && !b.doneTasks.has(b.target.taskId)) {
          if (!b.waitUntil) b.waitUntil = now + 2600;
          if (now < b.waitUntil) return;
          b.doneTasks.add(b.target.taskId); b.waitUntil = 0; checkWin();
        }
        const undone = TASK_SPOTS.filter((t) => !b.doneTasks.has(t.id));
        const nextRm = undone.length && Math.random() < 0.72
          ? { x: undone[Math.floor(Math.random() * undone.length)].x, y: undone[Math.floor(Math.random() * undone.length)].y, taskId: undone[0].id }
          : (() => { const r = ROOMS[Math.floor(Math.random() * ROOMS.length)]; return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; })();
        b.target = nextRm;
      }
      const dx = b.target.x - b.x, dy = b.target.y - b.y, m = Math.hypot(dx, dy) || 1;
      const nx = b.x + (dx / m) * BOT_SPEED * dt, ny = b.y + (dy / m) * BOT_SPEED * dt;
      if (canWalk(nx, b.y, 14)) b.x = nx;
      if (canWalk(b.x, ny, 14)) b.y = ny;
      else if (Math.random() < 0.04) b.target = null;
    });
  };

  // วาดตัวละครน้องกระต่าย 2.5D บน Canvas
  const drawBunny = (p, t) => {
    const bob = Math.sin(t / 140 + p.slot) * (p.alive ? 2 : 5);
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    if (!p.alive) ctx.globalAlpha = 0.52;
    // เงาใต้เท้า
    ctx.fillStyle = 'rgba(0,0,0,.38)';
    ctx.beginPath(); ctx.ellipse(0, 18, 16, 7, 0, 0, Math.PI * 2); ctx.fill();
    // ตัว + ผ้าพันคอสีประจำตัว
    ctx.fillStyle = p.color || '#00c3b3';
    ctx.beginPath(); ctx.roundRect(-14, -4, 28, 22, 10); ctx.fill();
    // หู 2 ข้าง
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(-7, -25, 5, 11, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(7, -25, 5, 11, 0.15, 0, Math.PI * 2); ctx.fill();
    // หัว
    ctx.beginPath(); ctx.arc(0, -10, 14, 0, Math.PI * 2); ctx.fill();
    // ตา / แว่นดำสายลับ (เห็นเฉพาะสายลับด้วยกันหรือตอนจบ)
    if (p.role === 'imp' && (isImp || ended)) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-10, -14, 9, 6); ctx.fillRect(1, -14, 9, 6);
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.beginPath(); ctx.arc(-5, -11, 2.3, 0, Math.PI * 2); ctx.arc(5, -11, 2.3, 0, Math.PI * 2); ctx.fill();
    }
    // วงแหวนวิญญาณ
    if (!p.alive) {
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, -37, 10, 3.5, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    // ป้ายชื่อ
    ctx.save();
    ctx.font = '700 12px Prompt, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = p.role === 'imp' && isImp ? '#f43f5e' : '#f8fafc';
    ctx.fillText(p.name, p.x, p.y - 36);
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

      // เดินตัวละครเรา
      let vx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + joy.dx;
      let vy = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0) + joy.dy;
      const vm = Math.hypot(vx, vy);
      if (vm > 0.08) {
        if (vm > 1) { vx /= vm; vy /= vm; }
        const nx = me.x + vx * SPEED * dt, ny = me.y + vy * SPEED * dt;
        // Ghost ทะลุกำแพงได้!
        if (!me.alive || canWalk(nx, me.y, 16)) me.x = Math.max(40, Math.min(1960, nx));
        if (!me.alive || canWalk(me.x, ny, 16)) me.y = Math.max(40, Math.min(1260, ny));
      }
      updateBots(dt, now);
      if (state.id && now - lastSync > 1200) { lastSync = now; rpc('lm_sync', { p_game: state.id, p_x: Math.round(me.x), p_y: Math.round(me.y) }).catch(() => {}); }
    }

    // กล้องตามตัวละครนุ่มๆ
    cam.x += (me.x - cam.x) * 0.14;
    cam.y += (me.y - cam.y) * 0.14;

    const W = innerWidth, H = innerHeight;
    ctx.fillStyle = '#050b14';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W / 2 - cam.x, H / 2 - cam.y);

    // วาดทางเดิน & 7 ห้องแล็บ
    CORRIDORS.forEach((c) => {
      ctx.fillStyle = '#0c1f30'; ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.strokeStyle = 'rgba(0, 195, 179, .28)'; ctx.lineWidth = 3; ctx.strokeRect(c.x, c.y, c.w, c.h);
    });
    ROOMS.forEach((r) => {
      ctx.fillStyle = r.floor; ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = r.color; ctx.lineWidth = 4; ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.font = '800 22px Prompt, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`${r.ic} ${L(r.th, r.en)}`, r.x + r.w / 2, r.y + 38);
    });

    // ปุ่มประชุมฉุกเฉินตรงกลางโถง
    ctx.fillStyle = '#0f2d3e'; ctx.beginPath(); ctx.arc(EMERGENCY_BTN.x, EMERGENCY_BTN.y, 58, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#00c3b3'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(EMERGENCY_BTN.x, EMERGENCY_BTN.y, 20, 0, Math.PI * 2); ctx.fill();

    // จุด CCTV
    ctx.fillStyle = 'rgba(245,158,11,.25)'; ctx.beginPath(); ctx.arc(CCTV_SPOT.x, CCTV_SPOT.y, 24, 0, Math.PI * 2); ctx.fill();
    ctx.font = '20px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('📹', CCTV_SPOT.x, CCTV_SPOT.y + 7);

    // ท่อแอร์ Vent
    VENTS.forEach((v) => {
      ctx.fillStyle = isImp ? 'rgba(139,92,246,.35)' : 'rgba(148,163,184,.2)';
      ctx.fillRect(v.x - 18, v.y - 12, 36, 24);
      ctx.strokeStyle = isImp ? '#a855f7' : '#64748b'; ctx.lineWidth = 2; ctx.strokeRect(v.x - 18, v.y - 12, 36, 24);
    });

    // 5 จุดภารกิจ
    TASK_SPOTS.forEach((t) => {
      const d = me.doneTasks.has(t.id);
      ctx.fillStyle = d ? 'rgba(16,185,129,.25)' : 'rgba(251,191,36,.32)';
      ctx.beginPath(); ctx.arc(t.x, t.y, 22 + Math.sin(now / 260) * 3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = d ? '#10b981' : '#fbbf24'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(d ? '✅' : t.ic, t.x, t.y + 6);
    });

    // จุดซ่อมไฟดับ
    if (lightsOff) {
      const f = SABOTAGE_FIX.lights;
      ctx.fillStyle = 'rgba(239,68,68,.38)'; ctx.beginPath(); ctx.arc(f.x, f.y, 26 + Math.sin(now / 150) * 4, 0, Math.PI * 2); ctx.fill();
      ctx.font = '20px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('⚡', f.x, f.y + 7);
    }

    // ร่างผู้เล่นโดนแช่แข็ง (🧊)
    bodies.forEach((b) => {
      ctx.fillStyle = 'rgba(125,211,252,.45)';
      ctx.beginPath(); ctx.roundRect(b.x - 18, b.y - 22, 36, 38, 8); ctx.fill();
      ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.font = '20px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🧊', b.x, b.y + 4);
    });

    // วาดผู้เล่นทุกคน (คนเป็นไม่เห็นวิญญาณ)
    players.forEach((p) => { if (p.alive || !me.alive || p.me) drawBunny(p, now); });
    ctx.restore();

    // Fog of War (ไฟดับ = มองเห็นแคบลงสำหรับนักวิจัย)
    const visR = !me.alive ? 460 : (lightsOff && !isImp ? 155 : isImp ? 360 : 290);
    const grd = ctx.createRadialGradient(W / 2, H / 2, visR * 0.45, W / 2, H / 2, visR);
    grd.addColorStop(0, 'rgba(5, 11, 20, 0)');
    grd.addColorStop(1, lightsOff && !isImp ? 'rgba(5, 11, 20, .94)' : 'rgba(5, 11, 20, .72)');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H);

    // อัปเดต HUD & ปุ่ม Action
    const rm = roomAt(me.x, me.y);
    const rTxt = $('#lmRoomTxt', host); if (rTxt) rTxt.textContent = rm ? `${rm.ic} ${L(rm.th, rm.en)}` : '🚶 ' + L('ทางเดิน', 'Hallway');
    const tp = taskProgress();
    const tf = $('#lmTaskFill', host), tt = $('#lmTaskTxt', host);
    if (tf) tf.style.width = tp + '%';
    if (tt) tt.textContent = `${L('ภารกิจทีม', 'Team Tasks')}: ${tp}%`;
    const sa = $('#lmSabAlert', host); if (sa) sa.hidden = !lightsOff;

    $('#actTask', host).hidden = !nearestTask();
    $('#actFix', host).hidden = !(lightsOff && dist(me, SABOTAGE_FIX.lights) < 95);
    $('#actCctv', host).hidden = !(me.alive && dist(me, CCTV_SPOT) < 85);
    $('#actEmer', host).hidden = !(me.alive && emerLeft > 0 && dist(me, EMERGENCY_BTN) < 95);
    $('#actRep', host).hidden = !nearestBody();
    const fb = $('#actFreeze', host);
    fb.hidden = !(isImp && me.alive);
    fb.disabled = !nearestTarget() || freezeCd > 0;
    fb.textContent = freezeCd > 0 ? `🧊 ${Math.ceil(freezeCd / 1000)}s` : '🧊 ' + L('แช่แข็ง', 'FREEZE');
    $('#actVent', host).hidden = !nearestVent();
    const sb = $('#actSab', host);
    sb.hidden = !(isImp && me.alive);
    sb.disabled = sabCd > 0 || lightsOff;
    sb.textContent = sabCd > 0 ? `⚡ ${Math.ceil(sabCd / 1000)}s` : '⚡ ' + L('ป่วนไฟดับ', 'SABOTAGE');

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
