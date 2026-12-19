// js/views/labmystery.js — 🕵️ Lab Mystery Phase 5: 3D Menu + Live 3D Waiting Hall + Fun Leaderboard (0 pts) + 60fps Engine
import { rpc } from '../core/api.js';
import { S } from '../core/state.js';
import { go } from '../core/router.js';
import { L, esc, avatar, num, toast, report, modal, empty, $ } from '../core/ui.js';
import { ROOMS, TASK_SPOTS, VENTS } from './lab_map.js';
import { openLabTask, openMeetingCards } from './lab_tasks.js';
import { startLabMatch } from './lab_engine.js';

const ROLES = () => [
  { id: 'researcher', img: 'img/lm/char-researcher.jpg', ic: '🧪', cls: 'lm-r-mint',
    name: L('นักวิจัย (Crewmate)', 'Lab Researcher'),
    tag: L('ฝ่ายห้องแล็บ', 'Lab Team'),
    desc: L('เดินทำมินิเกมภารกิจ 5 จุดใน 7 ห้องแล็บให้หลอดงานเต็ม 100% หรือจับโหวตสายลับออกให้หมด', 'Complete 5 lab mini-tasks across 7 rooms or vote out all Saboteurs') },
  { id: 'saboteur', img: 'img/lm/char-saboteur.jpg', ic: '🕵️', cls: 'lm-r-purple',
    name: L('สายลับป่วนแล็บ (Saboteur)', 'Lab Saboteur'),
    tag: L('ฝ่ายป่วนแล็บ', 'Impostor'),
    desc: L('แอบแช่แข็ง (Freeze) นักวิจัยระยะใกล้ · มุดท่อแอร์ (Vent) ข้ามห้อง · ป่วนระบบไฟดับ/สารรั่ว', 'Freeze nearby researchers, slip through Vents & trigger lab Sabotage') },
  { id: 'ghost', img: 'img/lm/char-ghost.jpg', ic: '👻', cls: 'lm-r-cyan',
    name: L('โหมดวิญญาณ (Ghost)', 'Ghost Spectator'),
    tag: L('หลังโดนป่วน/โหวตออก', 'After Freeze / Eject'),
    desc: L('เดินทะลุกำแพงได้อิสระ ช่วยทำภารกิจให้ทีมชนะต่อได้ และสังเกตการณ์ทั้งห้องแล็บ', 'Phase through walls, finish remaining tasks for your team & observe the lab') },
  { id: 'frozen', img: 'img/lm/char-researcher.jpg', ic: '🧊', cls: 'lm-r-ice', frost: true,
    name: L('โดนแช่แข็ง (Frozen)', 'Frozen in Ice'),
    tag: L('รอเพื่อนกดแจ้งประชุม', 'Reportable'),
    desc: L('เมื่อโดนสายลับป่วนจะกลายเป็นคริสตัลน้ำแข็ง รอเพื่อนมาพบแล้วกดปุ่ม 📣 Report เรียกประชุม', 'Encased in a crystal ice block until a teammate taps Report for a meeting') },
];

const PLAYER_COLORS = [
  { id: 'mint',   hex: '#00c3b3', th: 'มิ้นต์ SB', en: 'SB Mint' },
  { id: 'cyan',   hex: '#0ea5e9', th: 'ไซแอน', en: 'Cyan' },
  { id: 'purple', hex: '#8b5cf6', th: 'ม่วงนีออน', en: 'Neon Purple' },
  { id: 'gold',   hex: '#f59e0b', th: 'ทองแชมป์', en: 'Gold' },
  { id: 'rose',   hex: '#f43f5e', th: 'โรสเรด', en: 'Rose' },
  { id: 'lime',   hex: '#22c55e', th: 'เขียวมะนาว', en: 'Lime' },
  { id: 'orange', hex: '#f97316', th: 'ส้มแครอท', en: 'Carrot' },
  { id: 'pink',   hex: '#ec4899', th: 'ชมพูซากุระ', en: 'Sakura' },
  { id: 'indigo', hex: '#6366f1', th: 'ครามแล็บ', en: 'Indigo' },
  { id: 'white',  hex: '#e2e8f0', th: 'ขาวบริสุทธิ์', en: 'Lab White' },
];

export default async function labmystery(view, gameParam) {
  let activeId = gameParam && /^\d+$/.test(String(gameParam)) ? Number(gameParam) : null;
  let lobbyData = null;
  let roomState = null;
  let lbTab = 'freezes'; // 'freezes' | 'wins' | 'tasks'
  let maxP = 6, impostors = 1, fillBots = true;
  let pollTimer = null, matchCleanup = null, inMatch = false;

  const stopPoll = () => { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } };
  const stopMatch = () => { if (matchCleanup) { try { matchCleanup(); } catch { /* */ } matchCleanup = null; } inMatch = false; };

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
    const list = lbTab === 'freezes' ? (d.top_saboteurs || []) : lbTab === 'wins' ? (d.top_wins || []) : (d.top_tasks || []);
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
            <button type="button" class="btn3d primary" id="lmQuickPlay">🤖 ${L('เริ่มดวลกับบอททันที', 'Quick Play vs Bots')}</button>
            <button type="button" class="btn3d glass" id="lmRoleFlip">🎴 ${L('สุ่มเปิดการ์ด 3D', '3D Role Flip')}</button>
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
              <select class="input" id="lmImp"><option value="1" ${impostors === 1 ? 'selected' : ''}>1 ${L('คน', 'Saboteur')}</option><option value="2" ${impostors === 2 ? 'selected' : ''}>2 ${L('คน (ห้อง 8–10 คน)', 'Saboteurs (8–10p)')}</option></select></label>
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

  // ── 2) ห้องรอ 3D จริง (Waiting player join with me…) ──
  const paintWaiting = (st) => {
    roomState = st;
    const g = st.game, plist = st.players || [];
    const meP = plist.find((p) => p.me);
    const myColor = meP?.color || PLAYER_COLORS[0].hex;
    const isHost = g.host === S.me?.id;
    const slots = Array.from({ length: g.maxp }, (_, idx) => plist[idx] || null);
    view.innerHTML = `<div class="page gc3d-page" style="max-width:1080px">
      <section class="lm-wait-stage">
        <div class="gc3d-grid-floor" aria-hidden="true"></div>
        <div class="sp-sheen" aria-hidden="true"></div>
        <div class="lm-wait-in">
          <div class="gc3d-hero-top">
            <span class="sp-live-pill"><i class="sp-live-dot"></i> 🕵️ LAB MYSTERY · 3D WAITING HALL</span>
            <button type="button" class="btn3d sm glass" id="lmLeaveRoom">← ${L('ออกจากห้อง', 'Leave Room')}</button>
          </div>
          <div class="w3d-head" style="margin:8px 0 16px">
            <div class="w3d-radar-ic" aria-hidden="true"><span></span><b>🕵️</b></div>
            <div class="grow" style="text-align:left">
              <h2 class="gc3d-title" style="margin:0 0 2px">${L('Waiting player join with me…', 'Waiting player join with me…')}</h2>
              <p class="gc3d-sub" style="margin:0">${L(`ผู้เล่น ${plist.length}/${g.maxp} คน · สายลับ ${g.imp} คน${g.bots ? ' · 🤖 เติมบอทอัตโนมัติตอนเริ่มเกม' : ''} · เล่นสนุก 0 แต้ม`, `${plist.length}/${g.maxp} players · ${g.imp} Saboteur(s)${g.bots ? ' · 🤖 Auto-fill AI Bots on launch' : ''} · For Fun (0 pts)`)}</p>
            </div>
            <button type="button" class="w3d-code" id="lmCopyCode" data-code="${esc(g.code)}"><small>${L('รหัสห้อง', 'ROOM')}</small><b>${esc(g.code)}</b></button>
          </div>

          <div class="lm-podiums">${slots.map((s, i) => s ? `
            <div class="w3d-slot joined lm-slot" style="--sc:${esc(s.color || '#00c3b3')}">
              <span class="lm-pod-ring"></span>
              ${s.bot ? `<span class="w3d-ball">🤖</span>` : avatar(s.avatar, s.name, 46)}
              <b class="ellipsis">${esc(s.name)}${s.me ? ` (${L('ฉัน', 'Me')})` : ''}</b>
              <span class="w3d-st">${s.emp_id === g.host ? '👑 ' + L('เจ้าของห้อง', 'Host') : s.bot ? '🤖 AI BOT' : '✅ READY'}</span>
            </div>` : `
            <div class="w3d-slot empty lm-slot">
              <span class="w3d-spin-ring"></span>
              <b>${L(`ช่องที่ ${i + 1}`, `Slot ${i + 1}`)}</b>
              <span class="w3d-st">${g.bots ? '🤖 ' + L('บอทพร้อมเติม', 'Bot Ready') : '⏳ Waiting…'}</span>
            </div>`).join('')}</div>

          <div class="lm-color-bar">
            <small style="color:#cbd5e1;font-weight:700">🎨 ${L('เลือกสีชุดกระต่ายของคุณ:', 'Pick your suit color:')}</small>
            <div class="row wrap" style="gap:7px">${PLAYER_COLORS.map((c) => `
              <button type="button" class="lm-col-dot ${myColor === c.hex ? 'on' : ''}" data-pick-col="${c.hex}" title="${esc(L(c.th, c.en))}" style="background:${c.hex}"></button>`).join('')}</div>
          </div>

          <div class="row wrap between" style="margin-top:16px;gap:10px">
            <small style="color:#cbd5e1">${isHost
              ? L('แชร์รหัสห้องให้เพื่อน หรือกด "เริ่มเกมเลย!" เพื่อให้บอทเติมช่องว่างแล้วลงสนามทันที', 'Share the room code or tap "Start Match!" to fill bots and launch now')
              : L('กำลังรอเจ้าของห้องกดเริ่มเกม… (อัปเดตอัตโนมัติ)', 'Waiting for the Host to start the match…')}</small>
            <div class="row wrap" style="gap:10px">
              ${isHost ? `<button type="button" class="btn3d purple" id="lmBeginBtn">🚀 ${L('เริ่มเกมเลย!', 'Start Match!')}</button>` : ''}
            </div>
          </div>
        </div>
      </section>
    </div>`;
  };

  // ── 3) เข้าสู่สนามเล่นจริง 60fps ──
  const enterMatch = (st) => {
    stopPoll();
    if (inMatch) return;
    inMatch = true;
    matchCleanup = startLabMatch(view, st, () => {
      stopMatch();
      activeId = null;
      go('labmystery');
      loadLobby();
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
      return loadLobby();
    }
    const st = r.data;
    if (st.game.status === 'play') return enterMatch(st);
    if (st.game.status === 'done') {
      stopPoll();
      toast(L('ห้องนี้จบเกมแล้ว', 'This match has ended'), 'info');
      activeId = null;
      return loadLobby();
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

    // สร้างห้อง 3D (เข้าห้องรอ)
    if (e.target.closest('#lmCreateBtn')) {
      const btn = e.target.closest('button'); btn.disabled = true;
      const r = await rpc('lm_create', { p_max: maxP, p_imp: impostors, p_bots: fillBots });
      btn.disabled = false;
      if (!report(r)) return;
      return loadRoom(r.data.id);
    }

    // เริ่มดวลกับบอททันที (สร้าง + เริ่มเกมเลย!)
    if (e.target.closest('#lmQuickPlay')) {
      const btn = e.target.closest('button'); btn.disabled = true;
      const cr = await rpc('lm_create', { p_max: Math.max(6, maxP), p_imp: impostors, p_bots: true });
      if (!report(cr)) { btn.disabled = false; return; }
      const bg = await rpc('lm_begin', { p_game: cr.data.id });
      btn.disabled = false;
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

    // ในห้องรอ 3D
    const colBtn = e.target.closest('[data-pick-col]');
    if (colBtn && activeId) {
      await rpc('lm_color', { p_game: activeId, p_color: colBtn.dataset.pickCol });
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
      const btn = e.target.closest('button'); btn.disabled = true;
      const r = await rpc('lm_begin', { p_game: activeId });
      btn.disabled = false;
      if (!report(r)) return;
      return enterMatch(r.data);
    }
    if (e.target.closest('#lmLeaveRoom') && activeId) {
      stopPoll();
      await rpc('lm_quit', { p_game: activeId });
      activeId = null;
      return loadLobby();
    }
  });

  if (activeId) await loadRoom(activeId);
  else await loadLobby();

  return () => { stopPoll(); stopMatch(); };
}
