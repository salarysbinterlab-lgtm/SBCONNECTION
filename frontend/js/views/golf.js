// js/views/golf.js — มินิกอล์ฟ SB หน้าจอเล่น (#G3 · ห้องหลายคน #G4)
// #/golf = หน้ารวม (เล่นคนเดียว · สร้างห้อง · เข้าห้อง) · #/golf/<id> = ในเกม
//
// ฐานเป็นคนตัดสินทุกช็อต (api.mg_shoot → sbc.mg_sim) หน้านี้วาดตามผล
// แต่ golf_sim.js ให้ผลตรงกับฐานทุกหลักแล้ว (เทียบไว้ 1,022 เคสใน #0130)
// จึงเริ่มเล่นอนิเมชันได้ทันทีที่ปล่อยนิ้ว ไม่ต้องรอฐานตอบ แล้วค่อยเทียบผลทีหลัง
// ถ้าผลไม่ตรง (ไม่ควรเกิด) จะเด้งลูกไปจุดที่ฐานบอกและเตือน — ฐานถูกเสมอ
//
// ห้องหลายคน: ผลัดกันตี ใช้ polling แบบเดียวกับเกมปาแครอท ไม่ต้องเรียลไทม์
//   ช็อตของเพื่อนก็เล่นอนิเมชันให้ดูด้วย เพราะนั่นคือความสนุกครึ่งหนึ่งของเกมนี้
import { rpc } from '../core/api.js';
import { L, esc, icon, toast, confirmBox, $, $$ } from '../core/ui.js';
import { go } from '../core/router.js';
import { returnFromGame } from '../core/game_return.js';
import { openRoomSettingsModal } from '../core/roomcfg.js';
import { showGameBucksReward } from '../core/bucks.js';
import { sim, grid, DRAG } from './golf_sim.js';
import { drawScene, drawAim, firstHit, fitScale, SQUASH, BALL_COLORS, prepHole } from './golf_scene.js';
import { loadScreen, fullscreenGate, exitFullscreen } from '../core/gameshell.js';
import { gameChat } from '../core/gamechat.js';
import { trigger4D, play4DSfx } from '../core/fx4d.js';

const reduce = () => document.documentElement.dataset.motion === 'reduce';
const relTag = (r) => r === 0 ? L('พาร์', 'Par') : r < 0 ? String(r) : '+' + r;
const relCls = (r) => r < 0 ? 'gs-bird' : r === 0 ? 'gs-par' : 'gs-bog';
const totTag = (t) => t === 0 ? 'E' : t > 0 ? '+' + t : String(t);
const PLAY_MAX = 4000;        // มาตรการคุมเวลาข้อ 2: อนิเมชันช็อตหนึ่งยาวสุด 4 วินาที
const POLL_MS = 750;   // ถี่หน่อยเพื่อให้เห็นลูกเพื่อนสดและป้าย "ตาคุณ" ขึ้นเร็ว

// ════════════════════════ หน้ารวม (3D Clubhouse) ════════════════════════
async function lobby(view) {
  view.innerHTML = `<div class="page g-lobby gc3d-page" style="max-width:1040px">
    <section class="gc3d-hero g3d-hero-golf">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-aurora" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in" style="max-width:100%">
        <div class="gc3d-hero-top">
          <span class="sp-live-pill"><i class="sp-live-dot"></i> ⛳ MINI GOLF SB · 3D CLUBHOUSE</span>
          <a class="btn3d sm glass" href="#/games">← ${L('กลับ Game Center', 'Back to Game Center')}</a>
        </div>
        <div class="row wrap between" style="gap:16px;align-items:center">
          <div class="grow" style="min-width:240px">
            <h2 class="gc3d-title">⛳ ${L('มินิกอล์ฟ SB', 'Mini Golf SB')}</h2>
            <p class="gc3d-sub" style="margin-bottom:0">${L('ตีให้ลงหลุมด้วยจำนวนครั้งน้อยที่สุด · สุ่ม 5 ด่านใหม่ทุกตาจากคลัง 35 ด่าน · เล่นได้ 1–4 คน',
              'Sink it in the fewest strokes · 5 random holes every game from 35 stages · 1–4 players')}</p>
          </div>
          <div class="g3d-hero-ic" aria-hidden="true">⛳🏌️</div>
        </div>
      </div>
    </section>
    <div id="gMine"></div>
    <div class="g-modes g3d-modes">
      <div class="card pad g-mode gc3d-cab">
        <div class="row between" style="margin-bottom:6px"><b>🏌️ ${L('เล่นคนเดียว (Solo)', 'Solo Mode')}</b><span class="tag accent">🎲 RANDOM 5</span></div>
        <small class="muted">${L('สุ่ม 5 ด่านใหม่ทุกตา (รวมทุกด่านทั้งง่ายและท้าทาย)', '5 random holes every game (all stages mixed)')}</small>
        <div id="gSolo" class="g-courses" style="margin-top:12px"><div class="spinner"></div></div>
      </div>
      <div class="card pad g-mode gc3d-cab">
        <div class="row between" style="margin-bottom:6px"><b>👥 ${L('เล่นกับเพื่อน (Multiplayer)', 'Play with Friends')}</b><span class="tag ok">2–4 ${L('คน', 'Players')}</span></div>
        <small class="muted">${L('สร้างห้องสุ่ม 5 ด่าน · ชวนเพื่อนจากรหัสห้องหรือจากแชท',
          'Create a random 5-hole room · invite via code or chat')}</small>
        <div class="g-mkrow" style="margin-top:12px">
          <label>${L('จำนวนคน', 'Players')}
            <select id="gMax"><option value="2" selected>2</option><option value="3">3</option><option value="4">4</option></select></label>
          <label>${L('เวลาต่อตา', 'Time per turn')}
            <select id="gSec">
              <option value="15">15 ${L('วินาที', 'sec')}</option>
              <option value="25" selected>25 ${L('วินาที', 'sec')}</option>
              <option value="40">40 ${L('วินาที', 'sec')}</option>
              <option value="60">60 ${L('วินาที', 'sec')}</option>
            </select></label>
          <button class="btn3d emerald" id="gMake">🎲 ${L('สร้างห้อง (สุ่ม 5 ด่าน)', 'Create room (Random 5)')}</button>
        </div>
        <p class="muted small" style="margin:8px 0 0">${L(
          'หมดเวลาตาแล้วระบบจะตีให้ แล้วข้ามไปคนถัดไป เพื่อไม่ให้เกมค้าง',
          'When your turn timer runs out the system plays your shot and moves on, so the game never stalls')}</p>
        <div class="g-joinrow" style="margin-top:10px">
          <input id="gCode" maxlength="5" placeholder="${L('กรอกรหัสห้อง…', 'Room code…')}" autocomplete="off" spellcheck="false">
          <button class="btn3d sm primary" id="gJoin">⚡ ${L('เข้าห้อง', 'Join')}</button>
        </div>
        <div id="gRooms" style="margin-top:10px"></div>
      </div>
    </div>
    <div class="card pad gc3d-cab" id="gBoard" style="margin-top:16px"></div></div>`;

  const [cs, bd, lb] = await Promise.all([rpc('mg_courses'), rpc('mg_board'), rpc('mg_lobby', {}, { fresh: true })]);

  const solo = $('#gSolo', view);
  const totalHoles = cs.ok ? cs.data.courses.reduce((s, c) => s + (Number(c.holes) || 5), 0) : 35;
  solo.innerHTML = `<button class="btn3d emerald g3d-solo-btn g-course" data-id="0" style="width:100%;height:auto;padding:14px 16px;justify-content:space-between">
      <span style="text-align:left"><b style="display:block;font-size:1rem">🎲 ${L('สุ่ม 5 ด่านทันที', 'Random 5 Holes')}</b>
      <small style="opacity:.88;font-weight:500">${L(`สุ่ม 5 ด่านจากคลังทั้งหมด ${totalHoles} ด่าน (ปนกันทุกแบบ)`, `5 random stages from ${totalHoles}-hole pool`)}</small></span>
      <span style="font-size:1.3rem">→</span></button>`;
  solo.addEventListener('click', async (e) => {
    const b = e.target.closest('.g-course'); if (!b) return;
    b.disabled = true;
    const r = await rpc('mg_start', { p_course: 0 });
    b.disabled = false;
    if (!r.ok) return toast(r.th || r.code, 'err');
    go('golf/' + r.data.id);
  });

  // มาตรการคุมเวลาข้อ 4: ค่าเริ่มต้น 2 คน · 3–4 คนเตือนว่านาน
  const maxSel = $('#gMax', view);
  $('#gMake', view).addEventListener('click', async (e) => {
    e.target.disabled = true;
    const r = await rpc('mg_create', {
      p_course: 0,
      p_max: Number(maxSel.value),
      p_sec: Number($('#gSec', view).value),
    });
    e.target.disabled = false;
    if (!r.ok) return toast(r.th || r.code, 'err');
    go('golf/' + r.data.id);
  });
  const joinBy = async (code) => {
    if (!code) return;
    const r = await rpc('mg_join', { p_code: code.toUpperCase() });
    if (!r.ok) return toast(r.th || r.code, 'err');
    go('golf/' + r.data.id);
  };
  $('#gJoin', view).addEventListener('click', () => joinBy($('#gCode', view).value.trim()));
  $('#gCode', view).addEventListener('keydown', (e) => { if (e.key === 'Enter') joinBy(e.target.value.trim()); });

  if (lb.ok) {
    if (lb.data.mine) {
      $('#gMine', view).innerHTML = `<button class="card pad g-resume" id="gBack">
        <b>${L('คุณมีเกมค้างอยู่', 'You have a game in progress')}</b>
        <small class="muted">${L('กดเพื่อกลับเข้าเกม', 'Tap to rejoin')}</small></button>`;
      $('#gBack', view).addEventListener('click', () => go('golf/' + lb.data.mine));
    }
    const rooms = lb.data.rooms.filter((r) => r.id !== lb.data.mine);
    if (rooms.length) $('#gRooms', view).innerHTML = `<p class="g-roomhead">${L('ห้องที่เปิดรออยู่', 'Open rooms')}</p>` +
      rooms.map((r) => `<button class="g-room" data-code="${esc(r.code)}">
        <b>${esc(r.code)}</b><small>${esc(r.host)} · ${esc(r.course)}</small>
        <span class="tag">${r.n}/${r.maxp}</span></button>`).join('');
    $('#gRooms', view).addEventListener('click', (e) => {
      const b = e.target.closest('.g-room'); if (b) joinBy(b.dataset.code);
    });
  }

  const bx = $('#gBoard', view);
  if (!bd.ok) { bx.remove(); return; }
  // อันดับแยกตามคอร์ส เพราะแผนที่ 2 ยากกว่ามาก เอาสกอร์มารวมกันแล้วไม่ยุติธรรม
  let tab = 'best', bcourse = bd.data.courses[0]?.id ?? 1, BD = bd.data;
  const drawBoard = () => {
    const me = BD.me;
    const rows = tab === 'best' ? BD.best : tab === 'aces' ? BD.aces : BD.birdies;
    const val = (p) => tab === 'best' ? relTag(p.best) : tab === 'aces' ? p.aces : p.birdies;
    const sub = (p) => tab === 'best' ? `<small>${p.strokes} ${L('ครั้ง', 'strokes')} · ${p.rounds} ${L('รอบ', 'rounds')}</small>` : '';
    bx.innerHTML = `<h3>🏆 ${L('กระดานอันดับ', 'Leaderboard')}</h3>
      <div class="g-boardtabs">
        <button data-t="best" class="${tab === 'best' ? 'on' : ''}">${L('สกอร์ดีที่สุด', 'Best score')}</button>
        <button data-t="aces" class="${tab === 'aces' ? 'on' : ''}">${L('โฮลอินวัน', 'Holes in one')}</button>
        <button data-t="birdies" class="${tab === 'birdies' ? 'on' : ''}">${L('เบอร์ดี้สะสม', 'Birdies')}</button>
      </div>
      ${tab === 'best' ? `<div class="g-boardtabs">${BD.courses.map((c) =>
        `<button data-c="${c.id}" class="${c.id === bcourse ? 'on' : ''}">${esc(L(c.th, c.en))}</button>`).join('')}</div>` : ''}
      ${rows.length ? `<ol class="g-rank">${rows.map((p) =>
          `<li class="${p.me ? 'me' : ''}"><span>${esc(p.name)}${sub(p)}</span><b>${val(p)}</b></li>`).join('')}</ol>`
        : `<p class="muted">${L('ยังไม่มีใครติดกระดานนี้', 'Nobody on this board yet')}</p>`}
      ${me ? `<p class="g-mine">${L('ของคุณ', 'You')}: ${me.rounds} ${L('รอบ', 'rounds')} ·
          ${L('โฮลอินวัน', 'aces')} <b>${me.aces}</b> · ${L('เบอร์ดี้', 'birdies')} <b>${me.birdies}</b>
          ${(me.courses || []).map((c) => {
            const cc = BD.courses.find((x) => x.id === c.course);
            return ` · ${esc(cc ? L(cc.th, cc.en) : '#' + c.course)} <b>${relTag(c.best)}</b>`;
          }).join('')}</p>` : ''}`;
  };
  bx.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-t]'), c = e.target.closest('[data-c]');
    if (t) { tab = t.dataset.t; return drawBoard(); }
    if (c) {
      bcourse = Number(c.dataset.c);
      const r = await rpc('mg_board', { p_course: bcourse }, { fresh: true });
      if (r.ok) BD = r.data;
      drawBoard();
    }
  });
  drawBoard();
}

// ════════════════════════ หน้าเล่น ════════════════════════
async function play(view, id) {
  const gameId = Number(id);
  view.innerHTML = '<div class="g-loadhost"></div>';
  const host = $('.g-loadhost', view);
  // โหลดของที่ใช้เวลาจริง แล้วขึ้นเปอร์เซ็นต์ตามงานที่เสร็จจริง
  let first = null, course = null;
  await loadScreen(host, L('มินิกอล์ฟ SB', 'Mini Golf SB'), '⛳', [
    { th: 'เชื่อมต่อห้อง', en: 'Connecting to the room',
      run: async () => { first = await rpc('mg_state', { p_game: gameId }, { fresh: true }); } },
    { th: 'เตรียมสนามทุกหลุม', en: 'Preparing every hole',
      run: async () => {
        if (!first?.ok) return;
        if (first.data.course === 'random' && first.data.hole) { course = { holes: [first.data.hole] }; return; }
        const cs = await rpc('mg_courses', {}, { fresh: true });
        const row = cs.ok ? cs.data.courses.find((c) => c.code === first.data.course) : null;
        if (!row) return;
        const c = await rpc('mg_course', { p_id: row.id }, { fresh: true });
        if (c.ok) course = c.data;
      } },
    { th: 'วาดพื้นสนาม', en: 'Drawing the greens',
      run: async () => {
        if (!course?.holes) return;
        // นี่คืองานที่ใช้เวลาจริง 39-45 มิลลิวินาทีต่อหลุม — ทำตรงนี้ทีเดียว
        // จะได้ไม่ไปสะดุดตอนกำลังเล่นแล้วเปลี่ยนหลุม
        for (const h of course.holes) { prepHole(h); await new Promise((r) => setTimeout(r, 0)); }
      } },
  ]);
  if (!first.ok) {
    view.innerHTML = `<div class="card pad"><p>${esc(first.th || first.code)}</p><button class="btn" id="gBack2">${L('กลับ', 'Back')}</button></div>`;
    $('#gBack2', view)?.addEventListener('click', () => go('games')); return;
  }

  view.innerHTML = `<div class="g-game" id="gGame">
    <div class="g-top">
      <div class="g-hole"><b id="gHoleNo"></b><small id="gHoleName"></small></div>
      <div class="g-par"><span>${L('พาร์', 'Par')}</span><b id="gPar"></b></div>
      <div class="g-strokes"><span>${L('ตี', 'Strokes')}</span><b id="gStroke"></b></div>
      <div class="g-players" id="gPlayers"></div>
      <div class="g-acts">
        <button class="btn sm ghost" id="gMap" title="${L('ดูทั้งหลุม', 'View whole hole')}">🗺️</button>
        <button class="btn sm ghost" id="gCam" title="${L('สลับกล้อง: ดูคนที่กำลังตี / ดูลูกของตัวเอง', 'Camera: follow the player / my ball')}" hidden>📹</button>
        <span class="g-zoom"><button class="btn sm ghost" id="gZoomOut" title="${L('ซูมออก', 'Zoom out')}">−</button><b id="gZoomTxt">100%</b><button class="btn sm ghost" id="gZoomIn" title="${L('ซูมเข้า', 'Zoom in')}">+</button></span>
        <button class="btn sm ghost" id="gExit">${L('ออก', 'Exit')}</button>
      </div>
    </div>
    <div class="g-stage"><canvas id="gC"></canvas>
      <div class="g-turn" id="gTurn" hidden></div>
      <div class="g-live" id="gLive" hidden></div>
      <div class="g-chat" id="gChat"></div>
      <div class="g-taunt" id="gTaunt" hidden></div>
      <div class="g-hint" id="gHint"></div>
      <div class="g-power" id="gPow" hidden><i id="gPowFill"></i><b id="gPowTxt"></b></div>
      <div class="g-over" id="gOver" hidden></div>
    </div></div>`;

  const root = $('#gGame', view), cv = $('#gC', view), ctx = cv.getContext('2d');
  const coarse = matchMedia('(pointer: coarse)').matches;
  const fit = () => { root.style.setProperty('--vw', innerWidth + 'px'); root.style.setProperty('--vh', innerHeight + 'px'); resize(); };
  if (coarse) document.body.classList.add('g-play');
  let killGate = fullscreenGate(() => fit(), { icon: '⛳', th: 'แตะเพื่อลงสนาม', en: 'Tap to enter the course' });

  let st = first.data;
  // สร้างภาพพื้นหลังของทุกหลุมล่วงหน้า หายสะดุดตอนเปิดหลุมใหม่
  if (course && Array.isArray(course.holes)) { try { course.holes.forEach(prepHole); } catch { /* */ } }
  let hole = grid(st.hole);
  let me = st.players.find((p) => p.me) || st.players[0];
  let balls = {};                                  // emp → {x,y}
  st.players.forEach((p) => { balls[p.emp] = { x: p.x, y: p.y }; });
  let cam = { x: me.x, y: me.y, scale: 1 };
  let overview = false, busy = false, anim = null, trail = null, raf = 0, dead = false;
  const sunk = {};            // emp → เวลาที่ลูกเริ่มจมลงหลุม
  let drag = null, poll = 0, clock = 0, lastSeq = st.seq, shownShot = '', clockEnd = 0, endShown = '', watching = false;
  // คิวช็อตเพื่อน: เล่นทุกช็อตตามลำดับต่อเนื่อง ไม่ข้ามช็อต ไม่วาร์ป (#0157)
  let seenShotId = Math.max(st.last?.id || 0, ...((st.shots || []).map((s) => s.id || 0)));
  let shotQ = [], pendingState = null;
  // ส่วนต่างนาฬิกาเครื่องกับนาฬิกาฐาน — ใช้วาดประตูเลื่อนให้ตรงกับที่ฐานคำนวณ
  let tOff = (st.now ?? 0) - Date.now() / 1000;
  const hasGate = () => (hole.gates || []).length > 0;
  const gameTime = () => anim && anim.t0g != null
    ? anim.t0g + (performance.now() - anim.t0) / 1000
    : Date.now() / 1000 + tOff;

  const isRoom = () => st.mode === 'room';
  // #0147 กลับไปผลัดกันพัต: ตีได้เฉพาะตาตัวเอง (ห้องเดี่ยวไม่มีตา ตีได้ตลอด)
  const canShoot = () => st.status === 'live' && !me.holed && !busy && !anim && !overview
    && (!isRoom() || st.my_turn);

  function resize() {
    const box = cv.parentElement.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    cv.__dpr = dpr;
    cv.width = Math.round(box.width * dpr); cv.height = Math.round(box.height * dpr);
    cv.style.width = box.width + 'px'; cv.style.height = box.height + 'px';
  }
  const vw = () => cv.width / (cv.__dpr || 1), vh = () => cv.height / (cv.__dpr || 1);
  // ซูมของผู้ใช้: คูณกับขนาดอัตโนมัติ · 1 = พอดีแบบที่เกมเลือกให้
  let userZoom = 1;
  const ZMIN = 0.45, ZMAX = 2.6;
  const baseScale = () => Math.max(0.62, Math.min(1, vw() / (hole.w * 0.72)));
  const playScale = () => baseScale() * userZoom;
  function setZoom(z, keepOverview = false) {
    userZoom = Math.min(ZMAX, Math.max(ZMIN, z));
    if (!keepOverview && overview) { overview = false; $('#gMap', view)?.classList.remove('on'); }
    const el = $('#gZoomTxt', view);
    if (el) el.textContent = Math.round(userZoom * 100) + '%';
  }

  // กล้องตาม "ลูกที่กำลังสนใจ" = ลูกที่กำลังวิ่ง ถ้าไม่มีก็ลูกของคนที่ถึงตา ถ้าไม่มีอีกก็ลูกเรา
  // ลงหลุมแล้วกล้องไปจับคนที่ยังตีอยู่ (ตามที่สั่งข้อ 7) · วนดูทีละคนถ้ามีหลายคน
  let watchIdx = 0, watchAt = 0, selfCam = false;   // selfCam = ผู้ใช้กดขอดูลูกตัวเองไว้
  // #0151 ดูสด: ใครถึงตา กล้องไปอยู่ที่ลูกคนนั้น จะได้เห็นเขาเล็งและเห็นลูกวิ่งตั้งแต่ต้น
  //   ไม่ใช่รอจนช็อตจบแล้วค่อยเห็นผล · กดปุ่มดูลูกตัวเองเพื่อวางแผนช็อตได้ตลอด
  function liveTarget() {
    if (!isRoom() || st.status !== 'live') return null;
    if (anim) return st.players.find((p) => p.emp === anim.emp) || null;
    if (st.turn && st.turn !== me.emp) return st.players.find((p) => p.emp === st.turn && !p.left) || null;
    if (me.holed) {
      const rest = st.players.filter((p) => !p.holed && !p.left && balls[p.emp]);
      if (rest.length) {
        if (Date.now() - watchAt > 6000) { watchIdx = (watchIdx + 1) % rest.length; watchAt = Date.now(); }
        return rest[watchIdx % rest.length];
      }
    }
    return null;
  }
  function focusBall() {
    if (anim) return anim.pos || balls[anim.emp] || balls[me.emp];
    if (!selfCam) { const w = liveTarget(); if (w && balls[w.emp]) return balls[w.emp]; }
    return balls[me.emp] || { x: hole.tee[0], y: hole.tee[1] };
  }
  const watchEmp = () => (anim ? anim.emp : (!selfCam && st.turn !== me.emp ? st.turn : null));
  function camTarget() {
    if (overview) return { x: hole.w / 2, y: hole.h / 2, scale: fitScale(hole, vw(), vh()) };
    const f = focusBall(), s = playScale();
    const halfW = vw() / 2 / s, halfH = vh() / 2 / s / SQUASH;
    const cx = hole.w <= halfW * 2 ? hole.w / 2 : Math.min(hole.w - halfW, Math.max(halfW, f.x));
    const cy = hole.h <= halfH * 2 ? hole.h / 2 : Math.min(hole.h - halfH, Math.max(halfH, f.y));
    return { x: cx, y: cy, scale: s };
  }

  // คำแซวและสติ๊กเกอร์ของคนอื่นเด้งกลางจอ กวนใจอย่างเดียว ไม่แตะกติกาเกม
  let tauntT = 0;
  function showTaunt(body, who, kind) {
    const el = $('#gTaunt', view); if (!el) return;
    el.hidden = false;
    el.className = 'g-taunt show' + (kind === 'sticker' ? ' st' : '');
    el.innerHTML = `<b>${esc(who)}</b><span>${esc(body)}</span>`;
    clearTimeout(tauntT);
    tauntT = setTimeout(() => { el.hidden = true; el.className = 'g-taunt'; }, kind === 'sticker' ? 1600 : 2200);
  }

  // ── แถบบน + ป้ายบอกตา ──
  function paintHud() {
    $('#gHoleNo', view).textContent = `${L('หลุม', 'Hole')} ${st.hole_no}/${st.holes}`;
    $('#gHoleName', view).textContent = st.hole.n || '';
    $('#gPar', view).textContent = st.hole.par;
    const d = me.strokes - st.hole.par;
    $('#gStroke', view).textContent = me.strokes + (me.strokes ? ` (${d === 0 ? 'E' : d > 0 ? '+' + d : d})` : '');
    $('#gPlayers', view).innerHTML = st.players.map((p, i) => `
      <span class="g-pl ${p.me ? 'me' : ''} ${p.left ? 'out' : ''} ${isRoom() && st.turn === p.emp ? 'turn' : ''}">
        <s style="background:${BALL_COLORS[i % 4]}"></s>
        <i>${esc(p.name)}${p.holed ? ' ✓' : ''}</i><b>${totTag(p.total)}</b></span>`).join('');
    const hint = $('#gHint', view);
    if (st.status !== 'live') hint.innerHTML = '';
    else if (me.holed) hint.innerHTML = L('ลงหลุมแล้ว รอคนอื่น', 'You are in — waiting for the others');
    else if (isRoom() && !st.my_turn) hint.innerHTML = L('รอตาคุณ…', 'Waiting for your turn…');
    else hint.innerHTML = L('ลากถอยหลังตรงไหนก็ได้ในจอแล้วปล่อย · สองนิ้วหุบ-อ้าเพื่อซูม',
                            'Drag backwards anywhere on screen, then release · pinch to zoom');
    paintTurn();
  }
  function paintTurn() {
    const box = $('#gTurn', view);
    if (!isRoom() || st.status !== 'live') { box.hidden = true; return; }
    const secs = Math.max(0, Math.ceil((clockEnd - Date.now()) / 1000));
    const mm = Math.floor(secs / 60), ss = String(secs % 60).padStart(2, '0');
    box.hidden = false;
    let txt;
    if (st.my_turn && !me.holed) { box.className = 'g-turn mine'; txt = L('ตาคุณ!', 'Your turn!'); }
    else if (me.holed) {
      box.className = 'g-turn';
      const rest = st.players.filter((p) => !p.holed && !p.left);
      txt = rest.length ? L('ลงหลุมแล้ว · รอคนอื่น', 'You are in · waiting') : L('ลงหลุมครบแล้ว', 'Everyone is in');
    } else {
      box.className = 'g-turn';
      const who = st.players.find((p) => p.emp === st.turn);
      txt = who ? L(`ตาของ ${who.name}`, `${who.name}'s turn`) : L('รอตาถัดไป…', 'Waiting…');
    }
    box.innerHTML = `<b>${txt}</b><span class="g-clock ${secs <= 20 ? 'hot' : ''}">${mm}:${ss}</span>`;
    paintLive();
  }
  // #0151 ป้ายดูสด: บอกว่ากำลังดูใครอยู่ และกดกลับไปดูลูกตัวเองได้
  function paintLive() {
    const el = $('#gLive', view), cam = $('#gCam', view);
    if (!el) return;
    const w = anim ? st.players.find((p) => p.emp === anim.emp) : (!selfCam ? liveTarget() : null);
    const canWatch = isRoom() && st.status === 'live' && (anim || liveTarget());
    if (cam) cam.hidden = !canWatch;
    if (cam) cam.classList.toggle('on', selfCam);
    if (!w || w.me) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = `<i class="g-dot-live"></i>${L('กำลังดู', 'Watching')} <b>${esc(w.name.split(' ')[0])}</b>${anim ? ` ${L('กำลังตี', 'is playing')}` : ''}`;
  }

  // ── วาด ──
  function frame(t) {
    if (dead) return;
    const tg = camTarget();
    const k = reduce() ? 1 : 0.18;
    cam.x += (tg.x - cam.x) * k; cam.y += (tg.y - cam.y) * k; cam.scale += (tg.scale - cam.scale) * k;

    // ลูกคนอื่นไหลไปหาตำแหน่งล่าสุดจากฐานแบบนุ่ม ๆ (ยกเว้นลูกที่กำลังวิ่งหรือรอเล่นในคิว shotQ)
    const queued = shotQ.length ? new Set(shotQ.map((s) => s.emp)) : null;
    for (const p of st.players) {
      if (p.me || p.left || (anim && anim.emp === p.emp) || queued?.has(p.emp)) continue;
      const b = balls[p.emp]; if (!b) { balls[p.emp] = { x: p.x, y: p.y }; continue; }
      b.x += (p.x - b.x) * 0.22; b.y += (p.y - b.y) * 0.22;
    }
    if (anim) {
      const p = anim.path, span = Math.max(1, anim.dur);
      let f = (t - anim.t0) / span; if (f >= 1) f = 1;
      // ช็อตที่ออกนอกสนามตั้งแต่สเต็ปแรกจะมีเส้นทางจุดเดียว ต้องกันไม่ให้ชี้เลยหัวอาเรย์
      const n = Math.max(1, p.length / 2 - 1);
      let i = Math.floor(f * n); if (i < 0) i = 0; else if (i > n - 1) i = n - 1;
      const fr = f * n - i;
      const ax = p[i * 2], ay = p[i * 2 + 1];
      const bx2 = p[i * 2 + 2] ?? ax, by2 = p[i * 2 + 3] ?? ay;
      let pos = { x: ax + (bx2 - ax) * fr, y: ay + (by2 - ay) * fr };
      if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) pos = { ...anim.end };
      anim.pos = pos;
      balls[anim.emp] = pos;
      if (f >= 1) { balls[anim.emp] = { ...anim.end }; const d = anim.done; anim = null; d?.(); }
    }

    const list = st.players.map((p, i) => {
      const b = balls[p.emp] || { x: p.x, y: p.y };
      if (p.left) return null;
      // ลงหลุมแล้วลูกค่อย ๆ จมหายไปในหลุม ใช้เวลา 0.45 วินาที
      let sink = 0;
      if (p.holed && sunk[p.emp]) sink = Math.min(1, (t - sunk[p.emp]) / 450);
      // ลูกคนอื่นจางกว่าลูกเรา แต่ลูกของคนที่กำลังตีอยู่ต้องเด่น เพราะเรากำลังดูเขา
      const live = watchEmp();
      return { x: b.x, y: b.y, color: BALL_COLORS[i % 4], dim: !p.me && p.emp !== live, sink,
               label: isRoom() && !p.me ? p.name.split(' ')[0] : '' };
    });
    drawScene(ctx, cv, hole, cam, list, t, { trail, gt: gameTime() });

    if (drag && !anim) {
      const b = balls[me.emp];
      const len = Math.hypot(drag.dx, drag.dy) || 1;
      const dir = { x: drag.dx / len, y: drag.dy / len };
      drawAim(ctx, cv, hole, cam, b, dir, drag.power, firstHit(hole, b.x, b.y, dir.x, dir.y));
    }
    raf = requestAnimationFrame(frame);
  }

  function toWorld(ev) {
    const b = cv.getBoundingClientRect();
    const px = (ev.clientX - b.left) - b.width / 2, py = (ev.clientY - b.top) - b.height / 2;
    return { x: cam.x + px / cam.scale, y: cam.y + py / cam.scale / SQUASH };
  }

  // ── ลากตี (สลิงช็อต) ──
  const powBox = $('#gPow', view), powFill = $('#gPowFill', view), powTxt = $('#gPowTxt', view);
  function setDrag(d) {
    drag = d;
    if (!d) { powBox.hidden = true; return; }
    powBox.hidden = false;
    powFill.style.width = Math.round(d.power * 100) + '%';
    powFill.style.background = d.power > 0.86 ? '#ff5a28' : '#00c3b3';
    powTxt.textContent = Math.round(d.power * 100) + '%';
  }
  // ลากจากตรงไหนก็ได้ในจอ ไม่ต้องแตะที่ลูก — เล็งจากระยะที่ลากไป ไม่ใช่ระยะจากลูก
  // (ของเดิมบังคับให้เริ่มลากใกล้ลูกไม่เกิน 70 หน่วย ซึ่งบนมือถือนิ้วบังลูกพอดี)
  const PT = new Map();                         // นิ้วที่แตะอยู่ตอนนี้ (ใช้ทำสองนิ้วหุบ-อ้า)
  let pinch = null;
  let dragFrom = null;                          // จุดที่เริ่มลาก (พิกัดจอ)

  cv.addEventListener('pointerdown', (ev) => {
    PT.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (PT.size === 2) {                        // สองนิ้ว = ซูม ไม่ใช่เล็ง
      setDrag(null); dragFrom = null;
      const [a, b] = [...PT.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: userZoom };
      return;
    }
    if (PT.size > 2 || !canShoot()) return;
    cv.setPointerCapture?.(ev.pointerId);
    dragFrom = { x: ev.clientX, y: ev.clientY };
    setDrag({ dx: 0, dy: 0, power: 0 });
    ev.preventDefault();
  });
  cv.addEventListener('pointermove', (ev) => {
    if (PT.has(ev.pointerId)) PT.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pinch && PT.size === 2) {
      const [a, b] = [...PT.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.d > 8) setZoom(pinch.z * (d / pinch.d));
      ev.preventDefault(); return;
    }
    if (!drag || !dragFrom) return;
    // ลากถอยหลัง → ยิงไปทางตรงข้าม · แปลงพิกเซลบนจอเป็นหน่วยโลกตามซูมปัจจุบัน
    let dx = (dragFrom.x - ev.clientX) / cam.scale;
    let dy = (dragFrom.y - ev.clientY) / cam.scale / SQUASH;
    const len = Math.hypot(dx, dy);
    const power = Math.min(1, len / DRAG);
    if (len > DRAG) { dx = dx / len * DRAG; dy = dy / len * DRAG; }
    setDrag({ dx, dy, power }); ev.preventDefault();
  });
  const liftPointer = async (ev) => {
    PT.delete(ev.pointerId);
    if (PT.size < 2) pinch = null;
    if (!drag) { dragFrom = null; return; }
    const d = drag; setDrag(null); dragFrom = null;
    cv.releasePointerCapture?.(ev.pointerId);
    if (d.power < 0.06) return;                 // แตะเฉย ๆ ไม่นับเป็นการตี
    await shoot(d.dx, d.dy);
  };
  cv.addEventListener('pointerup', liftPointer);
  cv.addEventListener('pointercancel', (ev) => { PT.delete(ev.pointerId); pinch = null; setDrag(null); dragFrom = null; });
  // ล้อเมาส์ = ซูม บนเดสก์ท็อป
  cv.addEventListener('wheel', (ev) => { ev.preventDefault(); setZoom(userZoom * (ev.deltaY > 0 ? 0.9 : 1.111)); }, { passive: false });

  // ── ตีของเรา ──
  async function shoot(dx, dy) {
    busy = true;
    play4DSfx('putt');
    const b = balls[me.emp];
    // หลุมที่มีประตูเลื่อน ผลขึ้นกับ "เวลาที่ฐานกำหนด" ซึ่งหน้าเว็บยังไม่รู้
    // จึงห้ามเดาเวลาเองแล้วเล่นภาพไปก่อน ต้องรอฐานตอบ (ราว 10 มิลลิวินาที แทบไม่รู้สึก)
    // หลุมที่ไม่มีประตู ผลไม่ขึ้นกับเวลาเลย เล่นภาพทันทีได้เหมือนเดิม
    const wait = hasGate();
    const local = wait ? null : sim(hole, b.x, b.y, dx, dy);
    const req = rpc('mg_shoot', { p_game: st.id, p_dx: dx, p_dy: dy });
    trail = null;
    if (local && local.ok) anim = { emp: me.emp, path: local.path, t0: performance.now(), t0g: null,
                           dur: Math.min(PLAY_MAX, reduce() ? 1 : local.t * 1000),
                           end: { x: local.x, y: local.y }, done: null };
    const r = await req;
    if (dead) return;
    busy = false;
    if (!r.ok) { anim = null; balls[me.emp] = { x: me.x, y: me.y }; toast(r.th || r.code, 'err'); return; }
    const s = r.data.sim;
    const finish = () => {
      if (local && (!local.ok || String(s.x) !== String(local.x) || String(s.y) !== String(local.y))) {
        console.warn('[golf] ผลไม่ตรงกับฐาน', { js: local, sql: s });
        toast(L('ผลจากเซิร์ฟเวอร์ต่างจากที่แสดง ปรับตำแหน่งลูกให้ตรงแล้ว', 'Server result differed; ball position corrected'), 'warn');
      }
      trail = s.path;
      shownShot = `${me.emp}-${r.data.state.hole_no}-${r.data.strokes}`;
      if (r.data.state.last?.id) seenShotId = Math.max(seenShotId, r.data.state.last.id);
      apply(r.data.state);
      if (s.water) {
        toast(L('ตกน้ำ! ปรับเพิ่ม 1 ครั้ง กลับไปตีที่เดิม', 'In the water! +1 stroke, back to the previous spot'), 'warn');
        trigger4D(root, 'splash', { banner: '💦 WATER +1!', tone: 'fx-blue', color: '#0ea5e9', shake: 'sm', wave: true });
      } else if (s.warp) {
        play4DSfx('warp');
      }
    };
    if (anim) { anim.done = finish; return; }
    if (s.path && s.path.length >= 2) {
      anim = { emp: me.emp, path: s.path, t0: performance.now(), t0g: s.t0 ?? null,
               dur: Math.min(PLAY_MAX, reduce() ? 1 : (s.t || 1) * 1000),
               end: { x: s.x, y: s.y }, done: finish };
    } else finish();
  }

  // ── คิวช็อตของเพื่อน: เล่นอนิเมชันต่อเนื่องทีละช็อต ไม่ข้าม ไม่วาร์ป (#0157) ──
  function enqueueShots(data) {
    if (data.hole_no !== st.hole_no) return 0;
    const list = (data.shots && data.shots.length) ? data.shots : (data.last ? [data.last] : []);
    let added = 0;
    for (const s of list) {
      const sid = s.id || 0;
      if (sid && sid <= seenShotId) continue;
      if (sid) seenShotId = sid;
      if (s.emp === me.emp) continue;
      const key = `${s.emp}-${data.hole_no}-${s.n}`;
      if (!sid && key === shownShot) continue;
      shownShot = key;
      if (s.res && s.res.path && s.res.path.length >= 2) { shotQ.push(s); added++; }
    }
    return added;
  }
  function drainShots() {
    if (anim) return;
    const next = shotQ.shift();
    if (!next) {
      if (pendingState) { const d = pendingState; pendingState = null; apply(d); }
      return;
    }
    const res = next.res;
    if (res.auto) toast(L('หมดเวลา ระบบตีให้', 'Time up — the system took the shot'), 'info');
    anim = {
      emp: next.emp, path: res.path, t0: performance.now(), t0g: res.t0 ?? null,
      dur: Math.min(PLAY_MAX, reduce() ? 1 : (res.t || 1) * 1000),
      end: { x: res.x, y: res.y },
      done: () => { paintLive(); drainShots(); },
    };
    paintLive();
  }

  // ── รับสถานะใหม่ ──
  function apply(data) {
    const prevHole = st.hole_no, prevStatus = st.status;
    st = data;
    lastSeq = st.seq;
    me = st.players.find((p) => p.me) || st.players[0];
    if (st.hole_no !== prevHole) {
      // หลุมเปลี่ยนแล้ว ต้องปิดกล่องสรุปหลุมเดิมให้ทุกคน
      // ไม่ใช่แค่คนที่กดปุ่ม "หลุมถัดไป" เอง — ไม่งั้นกล่องจะบังจอคนอื่นไว้ แตะตีไม่ได้
      // แล้วตาของเขาจะถูกตีอัตโนมัติทิ้งไปเรื่อย ๆ จนครบเพดาน
      hole = grid(st.hole); prepHole(hole); trail = null; shownShot = ''; anim = null; shotQ = []; pendingState = null; endShown = ''; watching = false;
      seenShotId = Math.max(st.last?.id || 0, ...((st.shots || []).map((s) => s.id || 0)));
      Object.keys(sunk).forEach((k) => delete sunk[k]);
      const ov = $('#gOver', view); ov.hidden = true; ov.innerHTML = '';
      cam = { ...camTarget() };
    }
    // ตำแหน่งลูกตามฐานเสมอ ยกเว้นลูกที่กำลังวิ่งอยู่
    st.players.forEach((p) => {
      if (!balls[p.emp]) balls[p.emp] = { x: p.x, y: p.y };
      else if (p.me && (!anim || anim.emp !== p.emp)) balls[p.emp] = { x: p.x, y: p.y };
      if (p.holed && !sunk[p.emp]) {
        sunk[p.emp] = performance.now();
        if (p.me) {
          const stks = Number(p.strokes || 0), par = Number(hole?.par || 3);
          if (stks === 1) trigger4D(root, 'ace', { banner: '👑 HOLE IN ONE!!', tone: 'fx-gold', color: '#f59e0b', shake: 'lg', wave: true, confetti: 85 });
          else if (stks > 0 && stks <= par - 2) trigger4D(root, 'ace', { banner: '🦅 EAGLE!!', tone: 'fx-gold', color: '#f59e0b', shake: 'sm', wave: true, confetti: 55 });
          else if (stks > 0 && stks === par - 1) trigger4D(root, 'hole', { banner: '🐦 BIRDIE!', tone: 'fx-mint', color: '#00c3b3', wave: true, confetti: 35 });
          else trigger4D(root, 'hole', { banner: '⛳ IN THE HOLE!', tone: 'fx-mint', color: '#00c3b3', wave: true });
        } else {
          play4DSfx('hole');
        }
      }
      if (!p.holed && sunk[p.emp]) delete sunk[p.emp];
    });
    if (st.now != null) tOff = st.now - Date.now() / 1000;
    if (st.turn_left != null) clockEnd = Date.now() + st.turn_left * 1000;
    paintHud();
    maybeEnd();
    if (st.status === 'wait') showWait();
    else if (prevStatus === 'wait') { $('#gOver', view).hidden = true; $('#gOver', view).innerHTML = ''; cam = { ...camTarget() }; }
  }
  const allHoled = () => st.players.every((p) => p.holed || p.left);

  // กล่องสรุปหลุมต้องวาดใหม่เมื่อ "คนอื่นลงหลุมครบ" ด้วย ไม่ใช่แค่ตอนเราลงเอง
  // ไม่งั้นกล่องจะค้างอยู่ที่ข้อความ "รอคนอื่น" ตลอด ปุ่มไปหลุมถัดไปไม่โผล่ แล้วเกมค้างทั้งห้อง
  function maybeEnd() {
    if (st.status === 'done') {
      if (endShown === 'done') return;
      endShown = 'done'; watching = false; showEnd(); return;
    }
    if (!me.holed) return;
    const done = allHoled();
    const key = `${st.hole_no}-${done}`;
    if (key === endShown) return;
    endShown = key;
    if (!done && watching) return;      // ผู้ใช้กด "ดูเกมต่อ" ไว้ ยังไม่ต้องเด้งกล่องซ้ำ
    showEnd();
  }

  // ── ห้องรอผู้เล่น 3D Stage ──
  function showWait() {
    const ov = $('#gOver', view);
    ov.hidden = false;
    const active = st.players.filter((p) => !p.left);
    const n = active.length;
    ov.innerHTML = `<div class="g-card g-room w3d-card">
      <div class="w3d-bg-grid" aria-hidden="true"></div>
      <div class="w3d-head">
        <div class="w3d-radar-ic" aria-hidden="true"><span></span><b>⛳</b></div>
        <div class="grow" style="text-align:left">
          <span class="sp-live-pill"><i class="sp-live-dot"></i> ${L('ห้องรอ 3D', '3D WAITING ROOM')} · ${n}/${st.maxp}</span>
          <h3 style="margin:4px 0 2px">${L('Waiting player join with me…', 'Waiting player join with me…')}</h3>
          <p class="muted small" style="margin:0">${L('รอเพื่อนกดเข้าร่วมจากแชท หรือแตะรหัสห้องด้านขวาเพื่อคัดลอกส่งให้เพื่อน', 'Waiting for players from chat, or tap the room code to copy')}</p>
        </div>
        <button type="button" class="w3d-code" id="gCodeBox" title="${L('แตะเพื่อคัดลอกรหัสห้อง', 'Tap to copy room code')}"><small>${L('รหัสห้อง', 'CODE')}</small><b>${esc(st.room || '')}</b></button>
      </div>
      <div class="g-roomscroll">
      <div class="w3d-podiums">${active.map((p, i) => `
        <div class="w3d-slot joined" style="--sc:${BALL_COLORS[i % 4]}">
          <span class="w3d-ball">⛳</span>
          <b class="ellipsis">${esc(p.name)}</b>
          <span class="w3d-st">${p.emp === st.host ? '👑 ' + L('เจ้าของห้อง', 'Host') : '✅ READY'}</span>
        </div>`).join('')}
        ${Array.from({ length: Math.max(0, st.maxp - n) }, () => `
        <div class="w3d-slot empty">
          <span class="w3d-spin-ring"></span>
          <b>${L('รอผู้เล่น…', 'Waiting…')}</b>
          <span class="w3d-st">${L('ว่าง', 'Open slot')}</span>
        </div>`).join('')}</div>
      <div class="g-invite">
        <div class="g-joinrow"><input id="gFind" placeholder="${L('ค้นชื่อเพื่อนเพื่อชวนเข้าห้อง…', 'Search a colleague to invite…')}" autocomplete="off">
          <button class="btn3d sm primary" id="gFindGo">${L('ค้นหา', 'Search')}</button></div>
        <div id="gPeople" class="g-people"><span class="muted small">${L('กำลังโหลดรายชื่อ…', 'Loading…')}</span></div>
      </div>
      </div>
      <div class="g-btns g-roomfoot">
        ${st.is_host ? `<button class="btn3d emerald" id="gBegin" ${n < 2 ? 'disabled' : ''}>${n < 2 ? '⏳ ' + L('เริ่มเล่น (รออีก 1 คน)', 'Start (need 1 more)') : '🚀 ' + L(`เริ่มเล่นเลย (${n} คน)`, `Start Game (${n})`)}</button>
                        <button class="btn3d primary" id="gRoomCfg">⚙️ ${L('ตั้งค่าห้อง', 'Settings')}</button>`
                     : `<span class="w3d-wait-note">⏳ ${L('รอเจ้าของห้องกดเริ่มเกม…', 'Waiting for the host to start…')}</span>`}
        <button class="btn3d glass" id="gLeave">${L('ออกจากห้อง', 'Leave')}</button></div></div>`;
    // ชวนเพื่อนจากรายชื่อคนในแอป (ข้อ 8)
    const findBox = $('#gFind', view), peo = $('#gPeople', view);
    const doFind = async () => {
      peo.innerHTML = `<span class="muted small">${L('กำลังค้น…', 'Searching…')}</span>`;
      const r = await rpc('mg_people', { p_q: findBox.value.trim() }, { fresh: true });
      if (!r.ok) { peo.innerHTML = `<span class="muted small">${esc(r.th || r.code)}</span>`; return; }
      const inRoom = new Set(st.players.map((p) => p.emp));
      peo.innerHTML = r.data.people.length ? r.data.people.map((p) => `
        <button class="g-person${p.on ? ' on' : ''}" data-emp="${esc(p.emp)}" ${inRoom.has(p.emp) ? 'disabled' : ''}>
          <i class="g-dot${p.on ? ' on' : ''}" title="${p.on ? L('ออนไลน์', 'Online') : L('ไม่ได้ออนไลน์', 'Offline')}"></i>
          <b>${esc(p.name)}</b>${p.dept ? `<small>${esc(p.dept)}</small>` : ''}
          <span>${inRoom.has(p.emp) ? '✓' : L('ชวน', 'Invite')}</span></button>`).join('')
        : `<span class="muted small">${r.data.q ? L('ไม่พบใครตามชื่อนี้', 'Nobody found')
             : L('ยังไม่มีใครออนไลน์ตอนนี้ · พิมพ์ชื่อเพื่อค้นหาและชวนไว้ก่อนได้ การ์ดเชิญจะไปรอในแชท',
                 'Nobody is online right now · search a name to invite anyway, the card waits in their chat')}</span>`;
    };
    doFind();   // เปิดห้องแล้วเห็นรายชื่อเลย คนออนไลน์ขึ้นก่อน ไม่ต้องพิมพ์ค้นหาก่อน
    $('#gFindGo', view).addEventListener('click', doFind);
    findBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') doFind(); });
    peo.addEventListener('click', async (e) => {
      const btn = e.target.closest('.g-person'); if (!btn) return;
      btn.disabled = true;
      const r = await rpc('game_invite_send', { p_game: 'golf', p_game_id: st.id, p_to_emp: btn.dataset.emp });
      btn.querySelector('span').textContent = r.ok ? L('ชวนแล้ว ✓', 'Invited ✓') : (r.th || r.code);
      if (r.ok) toast(`📩 ${L('ส่งคำเชิญแล้ว (แชท + แจ้งเตือน + Pop-up)', 'Invite sent (Chat + Alert + Pop-up)')}`, 'ok');
      if (!r.ok) btn.disabled = false;
    });
    $('#gCodeBox', view).addEventListener('click', () => {
      navigator.clipboard?.writeText(st.room).then(() => toast(L('คัดลอกรหัสแล้ว', 'Code copied'), 'ok')).catch(() => {});
    });
    $('#gBegin', view)?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      const r = await rpc('mg_begin', { p_game: st.id });
      if (!r.ok) { e.target.disabled = false; return toast(r.th || r.code, 'err'); }
      $('#gOver', view).hidden = true; apply(r.data); cam = { ...camTarget() };
    });
    $('#gRoomCfg', view)?.addEventListener('click', () => {
      openRoomSettingsModal('golf', st.id, async () => {
        const rr = await rpc('mg_state', { p_game: st.id }, { fresh: true });
        if (rr.ok) { apply(rr.data); showWait(); }
      });
    });
    $('#gLeave', view).addEventListener('click', async () => { await rpc('mg_quit', { p_game: st.id }); returnFromGame(); });
  }

  // ── จบหลุม / จบคอร์ส ──
  function showEnd() {
    const ov = $('#gOver', view);
    if (st.status === 'done') {
      showGameBucksReward('golf', st.id);
      const order = st.players.slice().sort((a, b) => a.total - b.total);
      const rows = order.map((p) => {
        const cells = [];
        for (let i = 1; i <= st.holes; i++) {
          const c = st.card.find((x) => x.emp === p.emp && x.hole === i);
          cells.push(`<td class="${c ? relCls(c.rel) : ''}">${c ? c.strokes : '-'}</td>`);
        }
        return `<tr class="${p.me ? 'me' : ''}"><th>${esc(p.name)}</th>${cells.join('')}<td class="g-tot"><b>${totTag(p.total)}</b></td></tr>`;
      }).join('');
      const pars = [];
      for (let i = 1; i <= st.holes; i++) pars.push(`<td>${st.card.find((x) => x.hole === i)?.par ?? ''}</td>`);
      const win = order[0];
      // สกอร์เท่ากันต้องบอกว่าเสมอ ไม่ใช่ยกให้คนที่ชื่อขึ้นก่อน
      const tied = order.filter((p) => p.total === win.total);
      ov.hidden = false;
      ov.innerHTML = `<div class="g-card"><h3>⛳ ${L('จบคอร์ส', 'Course complete')}</h3>
        ${isRoom() ? `<p class="g-win">${tied.length > 1
            ? `🤝 ${L('เสมอกัน', 'Tied')}: ${tied.map((p) => esc(p.name)).join(' · ')} (${totTag(win.total)})`
            : `🏆 ${esc(win.name)} ${L('ชนะ', 'wins')} (${totTag(win.total)})`}</p>` : ''}
        <table class="g-score"><thead><tr><th>${L('หลุม', 'Hole')}</th>${Array.from({ length: st.holes }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>${L('รวม', 'Total')}</th></tr>
        <tr class="g-parrow"><th>${L('พาร์', 'Par')}</th>${pars.join('')}<td>${st.course_par}</td></tr></thead><tbody>${rows}</tbody></table>
        <div class="g-btns"><button class="btn primary" id="gHome">🏟️ ${L('กลับ Game Center', 'Back to Game Center')}</button></div></div>`;
      $('#gHome', view).addEventListener('click', () => returnFromGame());
      return;
    }
    const c = st.card.find((x) => x.emp === me.emp && x.hole === st.hole_no);
    const rel = c ? c.rel : 0;
    const title = c?.strokes === 1 ? L('โฮลอินวัน! 🎯', 'Hole in one! 🎯')
      : rel < -1 ? L('อีเกิล!', 'Eagle!') : rel < 0 ? L('เบอร์ดี้!', 'Birdie!')
      : rel === 0 ? L('พาร์', 'Par') : rel === 1 ? L('โบกี้', 'Bogey')
      : L('จบหลุมแล้ว', 'Hole finished');
    const waiting = !allHoled();
    ov.hidden = false;
    ov.innerHTML = `<div class="g-card"><h3>${title}</h3>
      <p class="g-big ${relCls(rel)}">${relTag(rel)}</p>
      <p class="muted">${L('ตีไป', 'Strokes')} ${c?.strokes ?? me.strokes} · ${L('พาร์', 'par')} ${st.hole.par}</p>
      ${isRoom() ? `<ul class="g-wlist sm">${st.players.filter((p) => !p.left).map((p) =>
        `<li>${esc(p.name)} <b>${p.holed ? (st.card.find((x) => x.emp === p.emp && x.hole === st.hole_no)?.strokes ?? '✓') : '…'}</b></li>`).join('')}</ul>` : ''}
      <div class="g-btns">${waiting
        ? `<p class="muted">${L('รอคนอื่นให้จบหลุมก่อน', 'Waiting for the others to finish')}</p>
           <button class="btn ghost" id="gWatch">${L('ดูเกมต่อ', 'Watch')}</button>`
        : `<button class="btn" id="gNext">${st.hole_no >= st.holes ? L('ดูสรุปคอร์ส', 'See scorecard') : L('หลุมถัดไป', 'Next hole')}</button>`}</div></div>`;
    $('#gWatch', view)?.addEventListener('click', () => { ov.hidden = true; watching = true; });
    $('#gNext', view)?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      const r = await rpc('mg_next', { p_game: st.id });
      if (!r.ok) { e.target.disabled = false; return toast(r.th || r.code, 'err'); }
      ov.hidden = true; ov.innerHTML = ''; endShown = ''; watching = false; apply(r.data); cam = { ...camTarget() };
    });
  }

  // ── polling: เฉพาะตอนที่ต้องรอคนอื่น ──
  async function tick() {
    if (dead || busy) return;                  // ระหว่างอนิเมชันก็ยัง poll ได้ ลูกคนอื่นจะได้ไม่ค้าง
    if (!isRoom() || st.status === 'done' || st.status === 'gone') return;
    const r = await rpc('mg_state', { p_game: gameId }, { fresh: true });
    if (dead || !r.ok) return;
    const d = r.data;
    if (d.seq === lastSeq) {
      if (d.now != null) tOff = d.now - Date.now() / 1000;
      if (d.turn_left != null) { clockEnd = Date.now() + d.turn_left * 1000; }
      return;
    }
    // #0157: คิวช็อตเพื่อนทั้งหมดแล้วเล่นอนิเมชันต่อเนื่องจนจบก่อนอัปเดตสถานะปลายทาง (ไม่วาร์ป)
    const added = enqueueShots(d);
    if (added > 0 || anim || shotQ.length > 0) {
      lastSeq = d.seq;
      pendingState = d;
      paintHudSoon(d);
      drainShots();
      return;
    }
    apply(d);
  }
  // อัปเดตแถบบนทันทีแม้อนิเมชันยังเล่นอยู่ จะได้เห็นสกอร์เปลี่ยน
  function paintHudSoon(d) { const old = st; st = d; me = st.players.find((p) => p.me) || me; paintHud(); st = old; }

  // ── ปุ่ม ──
  $('#gMap', view).addEventListener('click', () => {
    overview = !overview; $('#gMap', view).classList.toggle('on', overview); setDrag(null);
  });
  $('#gCam', view).addEventListener('click', () => {
    selfCam = !selfCam; watchAt = Date.now();
    toast(selfCam ? L('กล้องอยู่ที่ลูกของคุณ', 'Camera on your ball') : L('กล้องตามคนที่กำลังตี', 'Camera follows the player'), 'info');
    paintLive();
  });
  $('#gZoomIn', view).addEventListener('click', () => setZoom(userZoom * 1.25));
  $('#gZoomOut', view).addEventListener('click', () => setZoom(userZoom / 1.25));
  $('#gExit', view).addEventListener('click', async () => {
    const live = st.status === 'live' || st.status === 'wait';
    if (live && !await confirmBox(
      L('ออกจากรอบนี้?', 'Leave this round?'),
      isRoom() ? L('เพื่อนจะเล่นต่อได้ แต่สกอร์ของคุณจะไม่ถูกบันทึก', 'The others can keep playing, but your score will not be recorded')
               : L('รอบนี้จะไม่ถูกบันทึกสกอร์', 'This round will not be scored'),
      L('ออก', 'Leave'))) return;
    if (live) await rpc('mg_quit', { p_game: st.id });
    returnFromGame();
  });

  const ro = new ResizeObserver(() => resize());
  ro.observe(cv.parentElement);
  addEventListener('resize', fit);
  resize(); if (coarse) fit();
  if (st.turn_left != null) clockEnd = Date.now() + st.turn_left * 1000;
  cam = { ...camTarget() };
  paintHud();
  if (st.status === 'wait') showWait();
  else maybeEnd();
  raf = requestAnimationFrame(frame);
  // #0151 แชทในเกม: เฉพาะห้องที่มีคนอื่น เล่นคนเดียวไม่ต้องมี
  let chat = null;
  if (isRoom()) chat = gameChat($('#gChat', view), { kind: 'mg', gid: st.id, onTaunt: showTaunt });
  poll = setInterval(tick, POLL_MS);
  clock = setInterval(paintTurn, 500);   // นาฬิกาเดินในเครื่อง ไม่ต้องถามฐานทุกวินาที
  tick();

  return () => {
    dead = true; cancelAnimationFrame(raf); clearInterval(poll); clearInterval(clock); ro.disconnect();
    removeEventListener('resize', fit);
    document.body.classList.remove('g-play');
    chat?.stop();
    killGate?.(); exitFullscreen();
  };
}

export default async function golf(view, id) {
  if (id) return play(view, id);
  return lobby(view);
}
