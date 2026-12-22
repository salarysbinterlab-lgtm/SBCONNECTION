// js/views/labmystery.js — 🕵️ Lab Mystery Phase 5: 3D Menu + Live 3D Waiting Hall + Fun Leaderboard (0 pts) + 60fps Engine
import { rpc } from '../core/api.js';
import { S } from '../core/state.js';
import { go } from '../core/router.js';
import { returnFromGame } from '../core/game_return.js';
import { openRoomSettingsModal } from '../core/roomcfg.js';
import { openInviteFriendsModal } from '../core/gameinvite.js';
import { L, esc, avatar, num, toast, report, modal, empty, $ } from '../core/ui.js';
import { ROOMS, TASK_SPOTS, VENTS } from './lab_map.js';
import { openLabTask, openMeetingCards } from './lab_tasks.js';
import { startLabMatch } from './lab_engine.js';
import { PLAYER_COLORS, PLAYER_HATS, PLAYER_AURAS, drawLayeredMascot } from './lab_avatar.js';

const ROLES = () => [
  { id: 'researcher', img: 'img/lm/char-researcher.jpg', ic: '🧪', cls: 'lm-r-mint',
    name: L('นักวิจัย (Crewmate)', 'Lab Researcher'),
    tag: L('ฝ่ายห้องแล็บ', 'Lab Team'),
    desc: L('เดินทำมินิเกมภารกิจใน 11 ห้องแล็บให้หลอดงานเต็ม 100% หรือจับโหวตสายลับออกให้หมด', 'Complete lab mini-tasks across 11 rooms or vote out all Saboteurs') },
  { id: 'saboteur', img: 'img/lm/char-saboteur.jpg', ic: '🕵️', cls: 'lm-r-purple',
    name: L('สายลับป่วนแล็บ (Saboteur)', 'Lab Saboteur'),
    tag: L('ฝ่ายป่วนแล็บ', 'Impostor'),
    desc: L('แอบแช่แข็ง (Freeze) นักวิจัยระยะใกล้ · มุดท่อแอร์ (Vent) ข้ามฟาก · ป่วนระบบไฟดับ', 'Freeze nearby researchers, warp through long-range Vents & trigger Sabotage') },
  { id: 'ghost', img: 'img/lm/char-ghost.jpg', ic: '👻', cls: 'lm-r-cyan',
    name: L('โหมดวิญญาณ (Ghost)', 'Ghost Spectator'),
    tag: L('หลังโดนป่วน/โหวตออก', 'After Freeze / Eject'),
    desc: L('เดินทะลุกำแพงได้อิสระ ช่วยทำภารกิจให้ทีมชนะต่อได้ และแชท/คุยไมค์ในช่องวิญญาณ', 'Phase through walls, finish remaining tasks & chat/talk in Ghost channel') },
  { id: 'frozen', img: 'img/lm/char-researcher.jpg', ic: '🧊', cls: 'lm-r-ice', frost: true,
    name: L('โดนแช่แข็ง (Frozen)', 'Frozen in Ice'),
    tag: L('รอเพื่อนกดแจ้งประชุม', 'Reportable'),
    desc: L('เมื่อโดนสายลับป่วนจะกลายเป็นคริสตัลน้ำแข็ง รอเพื่อนมาพบแล้วกดปุ่ม 📣 Report เรียกประชุม', 'Encased in a crystal ice block until a teammate taps Report for a meeting') },
];

export default async function labmystery(view, gameParam) {
  let activeId = gameParam && /^\d+$/.test(String(gameParam)) ? Number(gameParam) : null;
  let lobbyData = null;
  let roomState = null;
  let lbTab = 'freezes'; // 'freezes' | 'wins' | 'tasks'
  let maxP = 6, impostors = 1, fillBots = true, testRole = 'random', busy = false;
  let pollTimer = null, matchCleanup = null, waitRaf = 0, waitKeyCleanup = null, inMatch = false;
  const waitPos = { x: 420, y: 210, face: 1, phase: 0, tx: null, ty: null };

  const stopWaitCanvas = () => {
    if (waitRaf) { cancelAnimationFrame(waitRaf); waitRaf = 0; }
    if (waitKeyCleanup) { waitKeyCleanup(); waitKeyCleanup = null; }
  };
  const stopPoll = () => { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } };
  const stopMatch = () => { stopWaitCanvas(); if (matchCleanup) { try { matchCleanup(); } catch { /* */ } matchCleanup = null; } inMatch = false; };

  const openRoleFlip = () => {
    const pick = Math.random() < 0.35 ? ROLES()[1] : ROLES()[0];
    modal({
      title: '🎴 ' + L('3D Role Reveal — แตะการ์ดเพื่อพลิกดูบทบาท!', '3D Role Reveal — Tap card to flip!'),
      body: `<div class="lm-flip-wrap">
        <button type="button" class="lm-flip-card" id="lmFlipBtn" aria-label="Flip role card">
          <div class="lm-flip-face lm-flip-back">
            <span class="lm-flip-logo">🕵️🧪</span>
            <b>SB LAB MYSTERY</b>
            <small>${L('แตะเพื่อเปิดการ์ดบทบาทของคุณ', 'Tap to reveal your secret role')}</small>
          </div>
          <div class="lm-flip-face lm-flip-front ${pick.cls}">
            <img src="${pick.img}" alt="">
            <span class="lm-role-tag">${pick.ic} ${esc(pick.tag)}</span>
            <h3>${esc(pick.name)}</h3>
            <p>${esc(pick.desc)}</p>
          </div>
        </button>
      </div>`,
      actions: [
        { label: '🔄 ' + L('สุ่มใหม่อีกครั้ง', 'Draw Again'), kind: 'primary', run: () => { setTimeout(openRoleFlip, 60); return true; } },
        { label: L('ปิด', 'Close'), kind: 'ghost' },
      ],
      onOpen: (m) => {
        const card = m.querySelector('#lmFlipBtn');
        card.onclick = () => {
          card.classList.toggle('flipped');
          if (card.classList.contains('flipped')) import('../core/fx.js').then((f) => f.confetti({ count: 55 })).catch(() => {});
        };
      },
    });
  };

  // ── เรนเดอร์อันดับความมันส์ (0 แต้ม · เน้นสายลับจอมป่วน) ──
  const renderBoard = () => {
    const d = lobbyData || {};
    const bd = d.board || {};
    const list = lbTab === 'freezes' ? (bd.top_imp || d.top_saboteurs || []) : lbTab === 'wins' ? (bd.top_wins || d.top_wins || []) : (bd.top_tasks || d.top_tasks || []);
    const metric = (r) => lbTab === 'freezes'
      ? `🧊 <b>${num(r.freezes)}</b> <small>${L('ครั้ง', 'freezes')}</small>`
      : lbTab === 'wins'
        ? `🏆 <b>${num(r.wins)}</b> <small>${L('ชนะ', 'wins')}</small>`
        : `🧪 <b>${num(r.tasks_done)}</b> <small>${L('ภารกิจ', 'tasks')}</small>`;
    if (!list.length) return `<p class="muted small center" style="padding:18px 0">${L('ยังไม่มีสถิติ — สร้างห้องลงเล่นคนแรกเพื่อขึ้นทำเนียบได้เลย!', 'No stats yet — play the first match to claim #1!')}</p>`;
    return `<div class="stack" style="gap:8px">${list.map((r, i) => `
      <div class="gh-row" style="padding:8px 10px;border-radius:12px;background:var(--surface-2,rgba(255,255,255,.04))">
        <span class="tag ${i === 0 ? 'warn' : i === 1 ? 'accent' : ''}" style="min-width:28px;justify-content:center">${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '#' + (i + 1)}</span>
        ${avatar(r.avatar, r.name, 32, '', r.emp_id)}
        <div class="grow" style="min-width:0">
          <b class="ellipsis" style="display:block">${esc(r.name)}</b>
          <small class="muted">${L(`เล่น ${num(r.games)} ตา · ชนะ ${num(r.wins)}`, `${num(r.games)} games · ${num(r.wins)} wins`)}</small>
        </div>
        <span style="white-space:nowrap">${metric(r)}</span>
      </div>`).join('')}</div>`;
  };

  // ── 1) หน้าเมนูหลัก 3D (Lobby + Open Rooms + Join Code + Fun Leaderboard + 3D Showcase) ──
  const paintLobby = () => {
    stopPoll();
    stopMatch();
    const d = lobbyData || {};
    const meSt = d.me || { games: 0, wins: 0, freezes: 0, tasks_done: 0 };
    const openRooms = d.rooms || [];
    view.innerHTML = `<div class="page gc3d-page" style="max-width:1100px">
      <section class="gc3d-hero lm-hero-3d">
        <div class="gc3d-grid-floor" aria-hidden="true"></div>
        <div class="sp-aurora" aria-hidden="true"></div>
        <div class="sp-sheen" aria-hidden="true"></div>
        <div class="gc3d-hero-in" style="max-width:630px">
          <div class="gc3d-hero-top">
            <span class="sp-live-pill"><i class="sp-live-dot"></i> 🕵️ LAB MYSTERY · PLAYABLE 3D</span>
            <a class="btn3d sm glass" href="#/games">← ${L('กลับ Game Center', 'Game Center')}</a>
          </div>
          <h2 class="gc3d-title">${L('Lab Mystery · สายลับในห้องแล็บ SB', 'Lab Mystery · Saboteur in SB Lab')}</h2>
          <p class="gc3d-sub">${L('เกมสืบสวนปาร์ตี้ 1–10 คน + บอทอัจฉริยะ · เล่นเพื่อความสนุก (0 แต้มบริษัท) เก็บอันดับสายลับจอมป่วน!', '1–10 players + Smart AI Bots · Just for fun (0 pts) with Top Saboteur Leaderboard!')}</p>
          <div class="gc3d-quick-bar">
            <button type="button" class="btn3d purple" id="lmCreateBtn">🚀 ${L('สร้างห้อง 3D (เข้าห้องรอ)', 'Create 3D Room')}</button>
            <button type="button" class="btn3d orange" id="lmTestImpBtn">🕵️ ${L('เทสเป็นสายลับ vs บอท', 'Test as Impostor vs Bots')}</button>
            <button type="button" class="btn3d primary" id="lmQuickPlay">🤖 ${L('เทสกับบอท (สุ่มบทบาท)', 'Quick Play vs Bots')}</button>
            <button type="button" class="btn3d glass" id="lmRoleFlip">🎴 ${L('สุ่มการ์ด 3D', '3D Role Flip')}</button>
          </div>
        </div>
      </section>

      ${d.mine ? `<section class="gc3d-radar" style="margin-bottom:16px">
        <div class="gc3d-room mine">
          <span class="gc3d-ric">🕵️</span>
          <div class="grow"><b>${L('คุณมีห้อง Lab Mystery ที่กำลังเปิดอยู่', 'You have an active Lab Mystery room')}</b>
            <small>${L('กดเพื่อกลับเข้าห้องรอหรือสนามเล่นทันที', 'Tap to jump back into your room')}</small></div>
          <button type="button" class="btn3d sm purple" data-enter-lm="${d.mine}">▶ ${L('กลับเข้าห้อง', 'Rejoin Room')}</button>
        </div>
      </section>` : ''}

      <section class="g3d-modes" style="margin-bottom:16px">
        <div class="card pad gc3d-cab">
          <p class="card-title">⚙️ ${L('ตั้งค่าห้อง 3D & เข้าร่วมด้วยรหัส', '3D Room Setup & Join Code')}</p>
          <div class="form-grid">
            <label class="f"><span>👥 ${L('จำนวนผู้เล่นสูงสุด', 'Max Players')}</span>
              <select class="input" id="lmMaxP">${[4, 6, 8, 10].map((n) => `<option value="${n}" ${maxP === n ? 'selected' : ''}>${n} ${L('คน', 'Players')}</option>`).join('')}</select></label>
            <label class="f"><span>🕵️ ${L('จำนวนสายลับ', 'Saboteurs')}</span>
              <select class="input" id="lmImp"><option value="1" ${impostors === 1 ? 'selected' : ''}>1 ${L('คน', 'Saboteur')}</option><option value="2" ${impostors === 2 ? 'selected' : ''}>2 ${L('คน (ห้อง 6–10 คน · เห็นชื่อกันสีแดง)', 'Saboteurs (6–10p · Red Ally Names)')}</option></select></label>
          </div>
          <label class="check" style="margin:6px 0 12px"><input type="checkbox" id="lmBots0" ${fillBots ? 'checked' : ''}>
            <span class="small">🤖 ${L('เติมบอทอัจฉริยะให้ครบห้อง (เล่นคนเดียวหรือเพื่อนไม่ครบได้ทันที)', 'Fill empty slots with Smart AI Bots')}</span></label>
          <div class="row" style="gap:8px;padding-top:10px;border-top:1px solid var(--line)">
            <input class="input grow" id="lmJoinInput" maxlength="6" placeholder="${L('กรอกรหัสห้อง 5 ตัว เช่น AB12C', 'Enter 5-char room code')}" style="text-transform:uppercase">
            <button type="button" class="btn3d sm emerald" id="lmJoinBtn">⚡ ${L('เข้าร่วม', 'Join')}</button>
          </div>
        </div>

        <div class="card pad gc3d-cab">
          <div class="row between" style="margin-bottom:8px">
            <p class="card-title" style="margin:0">📡 ${L('ห้องที่เปิดรออยู่ตอนนี้', 'Open Waiting Rooms')}</p>
            <button type="button" class="btn3d sm glass" id="lmRefLobby">↻</button>
          </div>
          ${openRooms.length ? `<div class="stack" style="gap:8px">${openRooms.map((r) => `
            <div class="gc3d-room" style="padding:8px 10px">
              <span class="gc3d-ric" style="width:34px;height:34px;font-size:18px">🕵️</span>
              <div class="grow" style="min-width:0">
                <b class="ellipsis" style="display:block">#${esc(r.code)} · ${esc(r.host)}</b>
                <small class="muted">${r.n}/${r.maxp} ${L('คน', 'players')} · ${r.imp} ${L('สายลับ', 'saboteur')}${r.bots ? ' · 🤖' : ''}</small>
              </div>
              <button type="button" class="btn3d sm purple" data-join-code="${esc(r.code)}">${L('เข้าห้อง', 'Join')}</button>
            </div>`).join('')}</div>`
            : `<p class="muted small center" style="padding:20px 0">${L('ยังไม่มีห้องเปิดรออยู่ — กด "สร้างห้อง 3D" ด้านบนแล้วชวนเพื่อนได้เลย!', 'No open rooms yet — create a 3D room above!')}</p>`}
        </div>
      </section>

      <section class="card pad gc3d-cab" style="margin-bottom:18px">
        <div class="row wrap between" style="gap:10px;margin-bottom:12px">
          <div>
            <p class="card-title" style="margin:0">🏆 ${L('ทำเนียบความมันส์ Lab Mystery (เล่นสนุก · ไม่นับแต้มบริษัท)', 'Lab Mystery Fun Hall of Fame (0 pts · For Fun)')}</p>
            <small class="muted">${L(`สถิติของคุณ: เล่น ${num(meSt.games)} ตา · ชนะ ${num(meSt.wins)} · แช่แข็ง ${num(meSt.freezes)} · ภารกิจ ${num(meSt.tasks_done)}`, `Your stats: ${num(meSt.games)} games · ${num(meSt.wins)} wins · ${num(meSt.freezes)} freezes · ${num(meSt.tasks_done)} tasks`)}</small>
          </div>
          <div class="row wrap" style="gap:6px">
            <button type="button" class="btn3d sm ${lbTab === 'freezes' ? 'purple' : 'glass'}" data-lbtab="freezes">🕵️ ${L('สายลับจอมป่วน', 'Top Saboteurs')}</button>
            <button type="button" class="btn3d sm ${lbTab === 'wins' ? 'primary' : 'glass'}" data-lbtab="wins">🏆 ${L('ชนะสูงสุด', 'Top Wins')}</button>
            <button type="button" class="btn3d sm ${lbTab === 'tasks' ? 'emerald' : 'glass'}" data-lbtab="tasks">🧪 ${L('ยอดนักวิจัย', 'Top Tasks')}</button>
          </div>
        </div>
        <div id="lmBoardBox">${renderBoard()}</div>
      </section>

      <details class="card pad gc3d-cab" open>
        <summary style="cursor:pointer;font-weight:800;font-size:15px">🎬 ${L('คู่มือตัวละคร 3D · แผนที่ 7 ห้อง · ทดลองมินิเกมภารกิจ & Meeting Cards', '3D Characters · 7-Room Map · Practice Mini-Tasks & Meeting Cards')}</summary>
        <div style="margin-top:14px">
          <div class="lm-roles-grid">${ROLES().map((r) => `
            <article class="lm-role-card ${r.cls}">
              <div class="lm-role-pic ${r.frost ? 'is-frost' : ''}">
                <img src="${r.img}" alt="${esc(r.name)}" loading="lazy">
                <span class="lm-role-tag">${r.ic} ${esc(r.tag)}</span>
              </div>
              <div class="lm-role-body"><b>${esc(r.name)}</b><p>${esc(r.desc)}</p></div>
            </article>`).join('')}</div>

          <div class="g3d-modes" style="margin:16px 0 12px">
            <div class="lm-art-frame"><img src="img/lm/map-lab-topdown.jpg" alt="SB Lab 3D Map" loading="lazy"><div class="lm-art-cap"><b>🗺️ ${L('แผนผังห้องแล็บ SB 7 ห้อง', '7-Room SB Lab Map')}</b></div></div>
            <div class="lm-art-frame"><img src="img/lm/room-meeting-table.jpg" alt="Emergency Meeting Room 3D" loading="lazy"><div class="lm-art-cap"><b>🔔 ${L('ห้องประชุมฉุกเฉิน 3D', '3D Emergency Meeting Hall')}</b></div></div>
          </div>

          <div class="lm-rooms-grid" style="margin-bottom:14px">${ROOMS.map((rm) => {
            const tk = TASK_SPOTS.find((t) => t.room === rm.id);
            const vt = VENTS.find((v) => v.room === rm.id);
            return `<div class="card pad gc3d-cab lm-rm-pill" style="border-left:4px solid ${rm.color} !important">
              <div class="row between"><b>${rm.ic} ${esc(L(rm.th, rm.en))}</b>${vt ? `<span class="tag">🌀 Vent</span>` : ''}</div>
              <small class="muted">${tk ? `${tk.ic} ${esc(L(tk.th, tk.en))}` : rm.id === 'lobby' ? '🔴 ' + L('ปุ่มเรียกประชุม', 'Emergency Button') : '📹 CCTV'}</small>
            </div>`;
          }).join('')}</div>

          <div class="row wrap" style="gap:8px">
            ${TASK_SPOTS.map((t) => `<button type="button" class="btn3d sm primary" data-try-task="${t.id}">${t.ic} ${esc(L(t.th, t.en))}</button>`).join('')}
            <button type="button" class="btn3d sm purple" id="lmTryMeet">🔔 ${L('ลองเปิด Meeting Cards 3D', 'Preview 3D Meeting Cards')}</button>
          </div>
        </div>
      </details>
    </div>`;
  };

  // ── 2) ห้องรอ 2.5D แบบ Dropship (เดินน้องกระต่าย Mascot รอเพื่อนได้จริงสไตล์ภาพตัวอย่าง!) ──
  const paintWaiting = (st) => {
    roomState = st;
    const g = st.game, plist = st.players || [];
    const meP = plist.find((p) => p.me);
    const myColor = meP?.color || PLAYER_COLORS[0].hex;
    const isHost = g.host === S.me?.emp_id || plist.some((p) => p.me && p.emp_id === g.host);
    const alreadyBuilt = !!$('#lmWaitCv', view);
    if (!alreadyBuilt) {
      stopWaitCanvas();
      view.innerHTML = `<div class="page gc3d-page" style="max-width:1080px">
        <section class="lm-wait-stage" style="padding:14px">
          <div class="lm-wait-in">
            <div class="gc3d-hero-top" style="margin-bottom:10px">
              <span class="sp-live-pill"><i class="sp-live-dot"></i> 🕵️ LAB MYSTERY · 2.5D DROPSHIP WAITING HALL</span>
              <div class="row" style="gap:6px">
                <button type="button" class="btn3d sm glass" id="lmInvBtn">📩 ${L('ชวนเพื่อน', 'Invite')}</button>
                ${isHost ? `<button type="button" class="btn3d sm primary" id="lmCfgBtn">⚙️ ${L('ตั้งค่าห้อง', 'Room Settings')}</button>` : ''}
                <button type="button" class="btn3d sm glass" id="lmLeaveRoom">← ${L('ออกจากห้อง', 'Leave Room')}</button>
              </div>
            </div>

            <div style="position:relative;border-radius:18px;overflow:hidden;border:2px solid rgba(0,195,179,.45);background:#071220;box-shadow:0 18px 44px rgba(0,0,0,.55)">
              <canvas id="lmWaitCv" width="840" height="390" style="display:block;width:100%;height:auto;max-height:420px;cursor:crosshair"></canvas>
              <div id="lmWaitSet" style="position:absolute;top:12px;left:12px;padding:8px 11px;border-radius:12px;background:rgba(4,10,20,.72);border:1px solid rgba(255,255,255,.14);color:#cbd5e1;font-size:11.5px;line-height:1.55;pointer-events:none"></div>
              <div style="position:absolute;bottom:12px;left:12px;right:12px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;pointer-events:none">
                <button type="button" class="w3d-code" id="lmCopyCode" data-code="${esc(g.code)}" style="pointer-events:auto;padding:6px 14px"><small>CODE</small><b>${esc(g.code)}</b></button>
                <div style="pointer-events:auto">${isHost ? `<button type="button" class="btn3d purple" id="lmBeginBtn" style="font-size:18px;padding:10px 30px;letter-spacing:.08em">🚀 START</button>` : `<span class="tag accent" style="padding:8px 14px">⏳ ${L('รอเจ้าของห้องกด START…', 'Waiting for Host…')}</span>`}</div>
                <div id="lmWaitCnt" class="tag ok" style="font-size:13px;padding:7px 14px;background:rgba(4,10,20,.8)">👥 ${plist.length}/${g.maxp}</div>
              </div>
            </div>

            <div class="lm-color-bar" style="margin-top:12px">
              <small style="color:#cbd5e1;font-weight:700">🎨 ${L('Layer 1 สีชุด (ห้ามซ้ำกับเพื่อนในห้อง 🔒):', 'Layer 1 Suit Color (Unique per player 🔒):')}</small>
              <div class="row wrap" id="lmColRow" style="gap:7px"></div>
            </div>
            <div class="lm-cust-row">
              <small style="color:#cbd5e1;font-weight:700">🎩 ${L('Layer 2 หมวก/แว่น:', 'Layer 2 Hat:')}</small>
              <div class="row wrap" id="lmHatRow" style="gap:6px"></div>
            </div>
            <div class="lm-cust-row">
              <small style="color:#cbd5e1;font-weight:700">✨ ${L('Layer 3 ออร่าใต้เท้า:', 'Layer 3 Aura:')}</small>
              <div class="row wrap" id="lmAuraRow" style="gap:6px"></div>
            </div>
            ${isHost && g.bots ? `<div class="lm-cust-row">
              <small style="color:#fca5a5;font-weight:700">🧪 ${L('โหมดเทสกับบอท (เลือกบทบาทได้):', 'Bot Test Role:')}</small>
              <div class="row wrap" id="lmRoleRow" style="gap:6px"></div>
            </div>` : ''}
          </div>
        </section>
      </div>`;

      // ผูกคอนโทรลเดินในห้องรอ 60fps + พื้นผิว 3.5D และตัวละคร Pixar 3D Mascot แยก Layer!
      const wcv = $('#lmWaitCv', view), wctx = wcv.getContext('2d');
      const hallImg = new Image(); let hallOk = false; hallImg.onload = () => { hallOk = true; }; hallImg.src = 'img/lm/room-tex-hall.jpg';
      const wkeys = new Set();
      const kd = (e) => { if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) { e.preventDefault(); wkeys.add(e.code); waitPos.tx = null; } };
      const ku = (e) => wkeys.delete(e.code);
      window.addEventListener('keydown', kd);
      window.addEventListener('keyup', ku);
      wcv.addEventListener('pointerdown', (e) => {
        const rc = wcv.getBoundingClientRect();
        waitPos.tx = ((e.clientX - rc.left) / rc.width) * 840;
        waitPos.ty = ((e.clientY - rc.top) / rc.height) * 390;
      });
      waitKeyCleanup = () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };

      let lt = performance.now();
      const wloop = (now) => {
        if (!wcv.isConnected || inMatch) return stopWaitCanvas();
        const dt = Math.min(0.05, (now - lt) / 1000); lt = now;
        let vx = (wkeys.has('KeyD') || wkeys.has('ArrowRight') ? 1 : 0) - (wkeys.has('KeyA') || wkeys.has('ArrowLeft') ? 1 : 0);
        let vy = (wkeys.has('KeyS') || wkeys.has('ArrowDown') ? 1 : 0) - (wkeys.has('KeyW') || wkeys.has('ArrowUp') ? 1 : 0);
        if (!vx && !vy && waitPos.tx != null) {
          const dx = waitPos.tx - waitPos.x, dy = waitPos.ty - waitPos.y, d = Math.hypot(dx, dy);
          if (d < 8) waitPos.tx = null; else { vx = dx / d; vy = dy / d; }
        }
        const m = Math.hypot(vx, vy);
        if (m > 0.05) {
          waitPos.x = Math.max(195, Math.min(645, waitPos.x + (vx / Math.max(1, m)) * 185 * dt));
          waitPos.y = Math.max(105, Math.min(305, waitPos.y + (vy / Math.max(1, m)) * 185 * dt));
          if (Math.abs(vx) > 0.1) waitPos.face = vx >= 0 ? 1 : -1;
          waitPos.phase += dt * 11;
        }

        // วาดห้อง Dropship / Lab Lobby 3.5D
        wctx.fillStyle = '#040914'; wctx.fillRect(0, 0, 840, 390);
        wctx.fillStyle = 'rgba(255,255,255,.35)';
        for (let i = 0; i < 24; i++) wctx.fillRect(((i * 97 + now * 0.02) % 840), (i * 53) % 390, 2, 2);
        wctx.fillStyle = '#1b2b3e'; wctx.strokeStyle = '#09111f'; wctx.lineWidth = 6;
        wctx.beginPath(); wctx.roundRect(160, 44, 520, 300, 28); wctx.fill(); wctx.stroke();
        if (hallOk) {
          wctx.save(); wctx.beginPath(); wctx.roundRect(168, 92, 504, 246, 18); wctx.clip();
          wctx.drawImage(hallImg, 168, 92, 504, 246);
          wctx.fillStyle = 'rgba(7, 18, 32, .25)'; wctx.fillRect(168, 92, 504, 246);
          wctx.restore();
        }
        wctx.fillStyle = '#253a52'; wctx.fillRect(166, 50, 508, 42);
        wctx.strokeStyle = 'rgba(0,210,190,.45)'; wctx.lineWidth = 2.5; wctx.strokeRect(168, 92, 504, 246);
        wctx.fillStyle = '#2b4a42'; wctx.strokeStyle = '#09111f'; wctx.lineWidth = 3;
        wctx.fillRect(240, 145, 58, 46); wctx.strokeRect(240, 145, 58, 46);
        wctx.fillStyle = '#0f172a'; wctx.fillRect(252, 134, 34, 22);
        wctx.fillStyle = '#00f5d4'; wctx.fillRect(256, 138, 26, 14);
        wctx.fillStyle = '#2b4a42'; wctx.fillRect(545, 220, 62, 48); wctx.strokeRect(545, 220, 62, 48);

        const curPlayers = (roomState?.players || []).map((p, idx) => {
          if (p.me) return { ...p, x: waitPos.x, y: waitPos.y, vx: m > 0.05 ? vx * 180 : 0, vy: m > 0.05 ? vy * 180 : 0, face: waitPos.face, walkPhase: waitPos.phase };
          const ang = idx * 1.15;
          return { ...p, x: 420 + Math.cos(ang + Math.sin(now / 2600 + idx) * 0.25) * 145, y: 205 + Math.sin(ang) * 70, vx: 0, vy: 0, face: Math.cos(ang) >= 0 ? -1 : 1, walkPhase: 0 };
        });
        curPlayers.sort((a, b) => a.y - b.y).forEach((p) => drawLayeredMascot(wctx, p, {
          now, dt, size: 72, prefix: p.emp_id === roomState?.game?.host ? '👑 ' : '',
        }));
        waitRaf = requestAnimationFrame(wloop);
      };
      waitRaf = requestAnimationFrame(wloop);
    }

    // อัปเดตข้อมูลสดในห้องรอ + ล็อกสีที่เพื่อนเลือกไปแล้วไม่ให้ทับกัน
    const ws = $('#lmWaitSet', view);
    if (ws) ws.innerHTML = `<b>⚙️ ${L('ตั้งค่าห้อง SB Mega Lab', 'Room Settings')}</b><br>Map: Mega Lab 4600×3000 (11 Rooms)<br>Vents: 9 Long-Range Cross-Map<br>Saboteurs: ${g.imp} · Max: ${g.maxp}<br>Smart Bots: ${g.bots ? 'ON' : 'OFF'} · 0 pts`;
    const wc = $('#lmWaitCnt', view);
    if (wc) wc.textContent = `👥 ${plist.length}/${g.maxp}`;

    const takenBy = new Map();
    plist.filter((p) => !p.me).forEach((p) => takenBy.set(String(p.color || '').toLowerCase(), p.name));
    const myHat = meP?.hat || 'none', myAura = meP?.aura || 'ring';

    const cr = $('#lmColRow', view);
    if (cr) cr.innerHTML = PLAYER_COLORS.map((c) => {
      const owner = takenBy.get(c.hex.toLowerCase());
      const isMine = String(myColor).toLowerCase() === c.hex.toLowerCase();
      return `<button type="button" class="lm-col-dot ${isMine ? 'on' : ''} ${owner ? 'taken' : ''}" data-pick-col="${c.hex}" ${owner ? 'disabled' : ''} title="${esc(owner ? `${L(c.th, c.en)} (${L('ถูกเลือกโดย', 'Taken by')} ${owner})` : L(c.th, c.en))}" style="background:${c.hex}"></button>`;
    }).join('');
    const hr = $('#lmHatRow', view);
    if (hr) hr.innerHTML = PLAYER_HATS.map((h) => `<button type="button" class="lm-cust-chip ${myHat === h.id ? 'on' : ''}" data-pick-hat="${h.id}">${h.ic} ${esc(L(h.th, h.en))}</button>`).join('');
    const ar = $('#lmAuraRow', view);
    if (ar) ar.innerHTML = PLAYER_AURAS.map((a) => `<button type="button" class="lm-cust-chip ${myAura === a.id ? 'on' : ''}" data-pick-aura="${a.id}">${a.ic} ${esc(L(a.th, a.en))}</button>`).join('');
    const rr = $('#lmRoleRow', view);
    if (rr) {
      const tr = g.test_role || 'random';
      rr.innerHTML = [
        ['random', '🎲 ' + L('สุ่มปกติ', 'Random')],
        ['imp', '🕵️ ' + L('เป็นสายลับ (Impostor)', 'Play as Impostor')],
        ['crew', '🧪 ' + L('เป็นนักวิจัย (Crewmate)', 'Play as Crewmate')],
      ].map(([id, lb]) => `<button type="button" class="lm-cust-chip ${tr === id ? 'on' : ''}" data-pick-role="${id}">${lb}</button>`).join('');
    }
  };

  // ── 3) เข้าสู่สนามเล่นจริง 60fps ──
  const enterMatch = (st) => {
    stopPoll();
    if (inMatch) return;
    inMatch = true;
    matchCleanup = startLabMatch(view, st, () => {
      stopMatch();
      activeId = null;
      returnFromGame();
    });
  };

  // ── โหลดสถานะห้องและโพลทุก 2 วิขณะอยู่ในห้องรอ ──
  const loadRoom = async (gid, startPolling = true) => {
    activeId = gid;
    const r = await rpc('lm_state', { p_game: gid }, { fresh: true });
    if (!view.isConnected) return;
    if (!r.ok) {
      stopPoll();
      toast(r.th || r.code || L('ไม่พบห้องนี้แล้ว', 'Room not found'), 'bad');
      activeId = null;
      return go('games');
    }
    const st = r.data;
    if (st.game.status === 'play') return enterMatch(st);
    if (st.game.status === 'done') {
      stopPoll();
      stopWaitCanvas();
      toast(L('ห้องนี้ถูกยุบหรือจบเกมแล้ว', 'This room was dissolved or ended'), 'info');
      activeId = null;
      return go('games');
    }
    paintWaiting(st);
    if (startPolling && !pollTimer) {
      pollTimer = setInterval(() => {
        if (!view.isConnected || inMatch || !activeId) return stopPoll();
        loadRoom(activeId, false);
      }, 2200);
    }
  };

  const loadLobby = async () => {
    stopPoll();
    stopMatch();
    const r = await rpc('lm_lobby', {}, { fresh: true });
    if (!view.isConnected) return;
    if (r.ok) lobbyData = r.data;
    paintLobby();
  };

  // ── Event Handlers ──
  view.addEventListener('change', (e) => {
    if (e.target.id === 'lmMaxP') maxP = Number(e.target.value);
    if (e.target.id === 'lmImp') impostors = Number(e.target.value);
    if (e.target.id === 'lmBots0') fillBots = e.target.checked;
  });

  view.addEventListener('click', async (e) => {
    if (inMatch) return;
    if (e.target.closest('#lmRoleFlip')) return openRoleFlip();
    if (e.target.closest('#lmTryMeet')) return openMeetingCards({ preview: true });
    const tk = e.target.closest('[data-try-task]')?.dataset.tryTask;
    if (tk) return openLabTask(tk);

    const lt = e.target.closest('[data-lbtab]')?.dataset.lbtab;
    if (lt) { lbTab = lt; paintLobby(); return; }

    if (e.target.closest('#lmRefLobby')) return loadLobby();

    const enterId = e.target.closest('[data-enter-lm]')?.dataset.enterLm;
    if (enterId) return loadRoom(Number(enterId));

    // สร้างห้อง 3D (1 คนสร้างได้ห้องเดียว — ระบบยุบห้องเก่าอัตโนมัติ + กันกดซ้ำ)
    if (e.target.closest('#lmCreateBtn')) {
      if (busy) return;
      busy = true;
      const btn = e.target.closest('button'); btn.disabled = true;
      const r = await rpc('lm_create', { p_max: maxP, p_imp: impostors, p_bots: fillBots });
      busy = false; btn.disabled = false;
      if (!report(r)) return;
      return loadRoom(r.data.id);
    }

    // เทสเป็นสายลับ Impostor vs บอททันที (ตั้งสายลับ 2 คนให้เห็นชื่อเพื่อนสายลับสีแดงด้วย!)
    if (e.target.closest('#lmTestImpBtn')) {
      if (busy) return;
      busy = true;
      const btn = e.target.closest('button'); btn.disabled = true;
      const cr = await rpc('lm_create', { p_max: Math.max(6, maxP), p_imp: 2, p_bots: true });
      if (!report(cr)) { busy = false; btn.disabled = false; return; }
      await rpc('lm_set_test_role', { p_game: cr.data.id, p_role: 'imp' });
      const bg = await rpc('lm_begin', { p_game: cr.data.id });
      busy = false; btn.disabled = false;
      if (!report(bg)) return loadRoom(cr.data.id);
      return enterMatch(bg.data);
    }

    // เริ่มดวลกับบอททันที (สุ่มบทบาท)
    if (e.target.closest('#lmQuickPlay')) {
      if (busy) return;
      busy = true;
      const btn = e.target.closest('button'); btn.disabled = true;
      const cr = await rpc('lm_create', { p_max: Math.max(6, maxP), p_imp: impostors, p_bots: true });
      if (!report(cr)) { busy = false; btn.disabled = false; return; }
      const bg = await rpc('lm_begin', { p_game: cr.data.id });
      busy = false; btn.disabled = false;
      if (!report(bg)) return loadRoom(cr.data.id);
      return enterMatch(bg.data);
    }

    // เข้าร่วมด้วยรหัสห้อง
    const joinCode = e.target.closest('[data-join-code]')?.dataset.joinCode
      || (e.target.closest('#lmJoinBtn') ? ($('#lmJoinInput', view)?.value || '').trim().toUpperCase() : '');
    if (joinCode) {
      const r = await rpc('lm_join', { p_code: joinCode });
      if (!report(r)) return;
      return loadRoom(r.data.id);
    }
    if (e.target.closest('#lmJoinBtn')) {
      return toast(L('กรุณากรอกรหัสห้อง 5 ตัวก่อนครับ', 'Please enter a 5-char room code'), 'bad');
    }

    // ในห้องรอ 3D — ปรับสี (กันซ้ำ), หมวก (Layer 2) และออร่า (Layer 3)
    const colBtn = e.target.closest('[data-pick-col]');
    if (colBtn && activeId && !colBtn.disabled) {
      const r = await rpc('lm_customize', { p_game: activeId, p_color: colBtn.dataset.pickCol });
      if (!r.ok) toast(r.th || L('สีนี้มีเพื่อนในห้องเลือกไปแล้วครับ', 'Color already taken!'), 'bad');
      return loadRoom(activeId, false);
    }
    const hatBtn = e.target.closest('[data-pick-hat]');
    if (hatBtn && activeId) {
      await rpc('lm_customize', { p_game: activeId, p_hat: hatBtn.dataset.pickHat });
      return loadRoom(activeId, false);
    }
    const auraBtn = e.target.closest('[data-pick-aura]');
    if (auraBtn && activeId) {
      await rpc('lm_customize', { p_game: activeId, p_aura: auraBtn.dataset.pickAura });
      return loadRoom(activeId, false);
    }
    const roleBtn = e.target.closest('[data-pick-role]');
    if (roleBtn && activeId) {
      const r = await rpc('lm_set_test_role', { p_game: activeId, p_role: roleBtn.dataset.pickRole });
      if (r.ok) toast(roleBtn.dataset.pickRole === 'imp' ? '🕵️ ' + L('ตั้งโหมดเทสเป็นสายลับแล้ว! กด START ได้เลย', 'Test Role set to Impostor!') : '✅ ' + L('อัปเดตโหมดเทสแล้ว', 'Test role updated'), 'info', 2000);
      return loadRoom(activeId, false);
    }
    const copyBtn = e.target.closest('#lmCopyCode');
    if (copyBtn) {
      const code = copyBtn.dataset.code || '';
      navigator.clipboard?.writeText(code).catch(() => {});
      toast(L(`คัดลอกรหัสห้อง ${code} แล้ว! ส่งให้เพื่อนเข้าได้เลย`, `Copied room code ${code}!`));
      return;
    }
    if (e.target.closest('#lmBeginBtn') && activeId) {
      if (busy) return;
      busy = true;
      const btn = e.target.closest('button'); btn.disabled = true;
      const r = await rpc('lm_begin', { p_game: activeId });
      busy = false; btn.disabled = false;
      if (!report(r)) return;
      return enterMatch(r.data);
    }
    if (e.target.closest('#lmInvBtn') && activeId) {
      return openInviteFriendsModal('labmystery', activeId, roomState?.game?.code || '');
    }
    if (e.target.closest('#lmCfgBtn') && activeId) {
      return openRoomSettingsModal('labmystery', activeId, () => loadRoom(activeId, false));
    }
    if (e.target.closest('#lmLeaveRoom') && activeId) {
      if (busy) return;
      busy = true;
      stopPoll();
      stopWaitCanvas();
      const r = await rpc('lm_quit', { p_game: activeId });
      busy = false;
      activeId = null;
      if (r.ok && r.data?.dissolved) toast(L('ออกจากห้องและยุบห้องเรียบร้อยแล้ว', 'Left & dissolved the room cleanly'), 'info', 2200);
      return returnFromGame();
    }
  });

  if (activeId) await loadRoom(activeId);
  else await loadLobby();

  return () => { stopPoll(); stopMatch(); };
}
