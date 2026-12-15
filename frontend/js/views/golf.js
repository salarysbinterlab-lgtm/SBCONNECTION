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
import { sim, grid, DRAG } from './golf_sim.js';
import { drawScene, drawAim, firstHit, fitScale, SQUASH, BALL_COLORS } from './golf_scene.js';

const reduce = () => document.documentElement.dataset.motion === 'reduce';
const relTag = (r) => r === 0 ? L('พาร์', 'Par') : r < 0 ? String(r) : '+' + r;
const relCls = (r) => r < 0 ? 'gs-bird' : r === 0 ? 'gs-par' : 'gs-bog';
const totTag = (t) => t === 0 ? 'E' : t > 0 ? '+' + t : String(t);
const PLAY_MAX = 4000;        // มาตรการคุมเวลาข้อ 2: อนิเมชันช็อตหนึ่งยาวสุด 4 วินาที
const POLL_MS = 900;   // ถี่หน่อยเพื่อให้ป้าย "ตาคุณ" ขึ้นเร็ว ไม่ใช่แตะแล้วเงียบ

// ════════════════════════ หน้ารวม ════════════════════════
async function lobby(view) {
  view.innerHTML = `<div class="g-lobby"><div class="card pad g-head">
      <h2>⛳ ${L('มินิกอล์ฟ SB', 'Mini Golf SB')}</h2>
      <p class="muted">${L('ตีให้ลงหลุมด้วยจำนวนครั้งน้อยที่สุด · สกอร์รวมน้อยสุดชนะ เหมือนกอล์ฟจริง',
        'Sink it in as few strokes as you can · lowest total wins, same as real golf')}</p>
    </div>
    <div id="gMine"></div>
    <div class="card pad g-modes">
      <div class="g-mode"><b>🏌️ ${L('เล่นคนเดียว', 'Solo')}</b>
        <small class="muted">${L('ซ้อมเก็บสกอร์ของตัวเอง', 'Practise and record your own score')}</small>
        <div id="gSolo" class="g-courses"><div class="spinner"></div></div></div>
      <div class="g-mode"><b>👥 ${L('เล่นกับเพื่อน', 'With friends')}</b>
        <small class="muted">${L('สร้างห้องแล้วบอกรหัสให้เพื่อน', 'Create a room and share the code')}</small>
        <div class="g-mkrow">
          <label>${L('จำนวนคน', 'Players')}
            <select id="gMax">
              <option value="2" selected>2 ${L('คน', 'players')}</option>
              <option value="3">3 ${L('คน', 'players')}</option>
              <option value="4">4 ${L('คน', 'players')}</option>
            </select></label>
          <button class="btn" id="gMake">${L('สร้างห้อง', 'Create room')}</button>
        </div>
        <p class="g-warn-slow" id="gSlow" hidden>${L('ห้อง 3–4 คนใช้เวลานานกว่า เพราะต้องรอกันตีทีละคน เล่นจบคอร์สราว 20–30 นาที',
          'Rooms of 3–4 take longer — everyone shoots in turn. A full course runs about 20–30 minutes')}</p>
        <div class="g-joinrow">
          <input id="gCode" maxlength="5" placeholder="${L('รหัสห้อง', 'Room code')}" autocomplete="off" spellcheck="false">
          <button class="btn ghost" id="gJoin">${L('เข้าห้อง', 'Join')}</button>
        </div>
        <div id="gRooms"></div>
      </div>
    </div>
    <div class="card pad" id="gBoard"></div></div>`;

  const [cs, bd, lb] = await Promise.all([rpc('mg_courses'), rpc('mg_board'), rpc('mg_lobby', {}, { fresh: true })]);

  const solo = $('#gSolo', view);
  if (!cs.ok) solo.innerHTML = `<p class="muted">${esc(cs.th || cs.code)}</p>`;
  else solo.innerHTML = cs.data.courses.map((c) => `
    <button class="g-course" data-id="${c.id}">
      <span class="g-cbadge ${c.diff ? 'hard' : ''}">${c.diff ? L('ยากมาก', 'Very hard') : L('เริ่มต้น', 'Beginner')}</span>
      <b>${esc(L(c.th, c.en))}</b>
      <small>${c.holes} ${L('หลุม', 'holes')} · ${L('พาร์รวม', 'par')} ${c.par}</small>
      <span class="g-go">${icon('right')}</span></button>`).join('');
  solo.addEventListener('click', async (e) => {
    const b = e.target.closest('.g-course'); if (!b) return;
    b.disabled = true;
    const r = await rpc('mg_start', { p_course: Number(b.dataset.id) });
    b.disabled = false;
    if (!r.ok) return toast(r.th || r.code, 'err');
    go('golf/' + r.data.id);
  });

  // มาตรการคุมเวลาข้อ 4: ค่าเริ่มต้น 2 คน · 3–4 คนเตือนว่านาน
  const maxSel = $('#gMax', view);
  maxSel.addEventListener('change', () => { $('#gSlow', view).hidden = Number(maxSel.value) < 3; });
  $('#gMake', view).addEventListener('click', async (e) => {
    e.target.disabled = true;
    const r = await rpc('mg_create', { p_course: 1, p_max: Number(maxSel.value) });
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
  const first = await rpc('mg_state', { p_game: gameId }, { fresh: true });
  if (!first.ok) {
    view.innerHTML = `<div class="card pad"><p>${esc(first.th || first.code)}</p><button class="btn" id="gBack2">${L('กลับ', 'Back')}</button></div>`;
    $('#gBack2', view)?.addEventListener('click', () => go('golf')); return;
  }

  view.innerHTML = `<div class="g-game" id="gGame">
    <div class="g-top">
      <div class="g-hole"><b id="gHoleNo"></b><small id="gHoleName"></small></div>
      <div class="g-par"><span>${L('พาร์', 'Par')}</span><b id="gPar"></b></div>
      <div class="g-strokes"><span>${L('ตี', 'Strokes')}</span><b id="gStroke"></b></div>
      <div class="g-players" id="gPlayers"></div>
      <div class="g-acts">
        <button class="btn sm ghost" id="gMap" title="${L('ดูทั้งหลุม', 'View whole hole')}">🗺️</button>
        <button class="btn sm ghost" id="gExit">${L('ออก', 'Exit')}</button>
      </div>
    </div>
    <div class="g-stage"><canvas id="gC"></canvas>
      <div class="g-turn" id="gTurn" hidden></div>
      <div class="g-hint" id="gHint"></div>
      <div class="g-power" id="gPow" hidden><i id="gPowFill"></i><b id="gPowTxt"></b></div>
      <div class="g-over" id="gOver" hidden></div>
    </div></div>`;

  const root = $('#gGame', view), cv = $('#gC', view), ctx = cv.getContext('2d');
  const coarse = matchMedia('(pointer: coarse)').matches;
  const fit = () => { root.style.setProperty('--vw', innerWidth + 'px'); root.style.setProperty('--vh', innerHeight + 'px'); resize(); };
  if (coarse) document.body.classList.add('g-play');
  if (coarse && document.fullscreenEnabled && screen.orientation?.lock) {
    const ov = document.createElement('button'); ov.className = 'cg-enter'; ov.type = 'button';
    ov.innerHTML = `<span class="cg-enter-box"><span class="cg-enter-ic">⛳↻</span><b>${L('แตะเพื่อลงสนาม', 'Tap to enter the course')}</b><small>${L('เกมจะเต็มจอและหมุนเป็นแนวนอน', 'The game goes full screen in landscape')}</small></span>`;
    ov.addEventListener('click', async () => {
      ov.remove();
      try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); } catch { /* ใช้แนวนอนจำลองแทน */ }
      fit();
    });
    document.body.appendChild(ov);
  }

  let st = first.data;
  let hole = grid(st.hole);
  let me = st.players.find((p) => p.me) || st.players[0];
  let balls = {};                                  // emp → {x,y}
  st.players.forEach((p) => { balls[p.emp] = { x: p.x, y: p.y }; });
  let cam = { x: me.x, y: me.y, scale: 1 };
  let overview = false, busy = false, anim = null, trail = null, raf = 0, dead = false;
  let drag = null, poll = 0, clock = 0, lastSeq = st.seq, shownShot = '', clockEnd = 0, endShown = '', watching = false;
  // ส่วนต่างนาฬิกาเครื่องกับนาฬิกาฐาน — ใช้วาดประตูเลื่อนให้ตรงกับที่ฐานคำนวณ
  let tOff = (st.now ?? 0) - Date.now() / 1000;
  const hasGate = () => (hole.gates || []).length > 0;
  const gameTime = () => anim && anim.t0g != null
    ? anim.t0g + (performance.now() - anim.t0) / 1000
    : Date.now() / 1000 + tOff;

  const isRoom = () => st.mode === 'room';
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
  const playScale = () => Math.max(0.62, Math.min(1, vw() / (hole.w * 0.72)));

  // กล้องตาม "ลูกที่กำลังสนใจ" = ลูกที่กำลังวิ่ง ถ้าไม่มีก็ลูกของคนที่ถึงตา ถ้าไม่มีอีกก็ลูกเรา
  function focusBall() {
    if (anim) return anim.pos || balls[anim.emp] || balls[me.emp];
    if (isRoom() && st.turn && balls[st.turn]) return balls[st.turn];
    return balls[me.emp] || { x: hole.tee[0], y: hole.tee[1] };
  }
  function camTarget() {
    if (overview) return { x: hole.w / 2, y: hole.h / 2, scale: fitScale(hole, vw(), vh()) };
    const f = focusBall(), s = playScale();
    const halfW = vw() / 2 / s, halfH = vh() / 2 / s / SQUASH;
    const cx = hole.w <= halfW * 2 ? hole.w / 2 : Math.min(hole.w - halfW, Math.max(halfW, f.x));
    const cy = hole.h <= halfH * 2 ? hole.h / 2 : Math.min(hole.h - halfH, Math.max(halfH, f.y));
    return { x: cx, y: cy, scale: s };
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
    else if (isRoom() && !st.my_turn) hint.innerHTML = '';
    else if (me.holed) hint.innerHTML = L('ลงหลุมแล้ว รอคนอื่น', 'You are in — waiting for the others');
    else hint.innerHTML = L('ลากจากลูกไปข้างหลังแล้วปล่อย', 'Drag back from the ball and release');
    paintTurn();
  }
  function paintTurn() {
    const box = $('#gTurn', view);
    if (!isRoom() || st.status !== 'live' || !st.turn) { box.hidden = true; return; }
    const p = st.players.find((x) => x.emp === st.turn);
    box.hidden = false;
    box.className = 'g-turn' + (st.my_turn ? ' mine' : '');
    const secs = Math.max(0, Math.ceil((clockEnd - Date.now()) / 1000));
    box.innerHTML = `<b>${st.my_turn ? L('ตาคุณ', 'Your turn') : L('ตาของ', 'Turn:') + ' ' + esc(p?.name || '')}</b>
      <span class="g-clock ${secs <= 5 ? 'hot' : ''}">${secs}</span>`;
  }

  // ── วาด ──
  function frame(t) {
    if (dead) return;
    const tg = camTarget();
    const k = reduce() ? 1 : 0.18;
    cam.x += (tg.x - cam.x) * k; cam.y += (tg.y - cam.y) * k; cam.scale += (tg.scale - cam.scale) * k;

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
      return { x: b.x, y: b.y, color: BALL_COLORS[i % 4], dim: p.holed && !p.me,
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
  cv.addEventListener('pointerdown', (ev) => {
    if (!canShoot()) return;
    const w = toWorld(ev), b = balls[me.emp];
    if (Math.hypot(w.x - b.x, w.y - b.y) > 70) return;
    cv.setPointerCapture?.(ev.pointerId);
    setDrag({ dx: 0, dy: 0, power: 0 }); ev.preventDefault();
  });
  cv.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    const w = toWorld(ev), b = balls[me.emp];
    let dx = b.x - w.x, dy = b.y - w.y;        // ลากถอยหลัง → ยิงไปทางตรงข้าม
    const len = Math.hypot(dx, dy);
    const power = Math.min(1, len / DRAG);
    if (len > DRAG) { dx = dx / len * DRAG; dy = dy / len * DRAG; }
    setDrag({ dx, dy, power }); ev.preventDefault();
  });
  cv.addEventListener('pointerup', async (ev) => {
    if (!drag) return;
    const d = drag; setDrag(null);
    cv.releasePointerCapture?.(ev.pointerId);
    if (d.power < 0.06) return;                 // แตะเฉย ๆ ไม่นับเป็นการตี
    await shoot(d.dx, d.dy);
  });
  cv.addEventListener('pointercancel', () => setDrag(null));

  // ── ตีของเรา ──
  async function shoot(dx, dy) {
    busy = true;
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
      apply(r.data.state);
      if (s.water) toast(L('ตกน้ำ! ปรับเพิ่ม 1 ครั้ง กลับไปตีที่เดิม', 'In the water! +1 stroke, back to the previous spot'), 'warn');
    };
    if (anim) { anim.done = finish; return; }
    if (s.path && s.path.length >= 2) {
      anim = { emp: me.emp, path: s.path, t0: performance.now(), t0g: s.t0 ?? null,
               dur: Math.min(PLAY_MAX, reduce() ? 1 : (s.t || 1) * 1000),
               end: { x: s.x, y: s.y }, done: finish };
    } else finish();
  }

  // ── ช็อตของเพื่อน: เล่นอนิเมชันให้ดูด้วย ──
  function playOthers(data) {
    const last = data.last;
    if (!last || last.emp === me.emp) return false;
    const key = `${last.emp}-${data.hole_no}-${last.n}`;
    if (key === shownShot) return false;
    shownShot = key;
    const res = last.res;
    if (!res || !res.path || res.path.length < 2) return false;
    anim = { emp: last.emp, path: res.path, t0: performance.now(), t0g: res.t0 ?? null,
             dur: Math.min(PLAY_MAX, reduce() ? 1 : (res.t || 1) * 1000),
             end: { x: res.x, y: res.y }, done: null };
    if (res.auto) toast(L('หมดเวลา ระบบตีให้', 'Time up — the system took the shot'), 'info');
    return true;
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
      hole = grid(st.hole); trail = null; shownShot = ''; anim = null; endShown = ''; watching = false;
      const ov = $('#gOver', view); ov.hidden = true; ov.innerHTML = '';
      cam = { ...camTarget() };
    }
    // ตำแหน่งลูกตามฐานเสมอ ยกเว้นลูกที่กำลังวิ่งอยู่
    st.players.forEach((p) => { if (!anim || anim.emp !== p.emp) balls[p.emp] = { x: p.x, y: p.y }; });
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

  // ── ห้องรอผู้เล่น ──
  function showWait() {
    const ov = $('#gOver', view);
    ov.hidden = false;
    const n = st.players.filter((p) => !p.left).length;
    ov.innerHTML = `<div class="g-card"><h3>👥 ${L('ห้องของคุณ', 'Your room')}</h3>
      <p class="muted">${L('บอกรหัสนี้ให้เพื่อนกดเข้าห้อง', 'Share this code with your friends')}</p>
      <div class="g-code" id="gCodeBox" title="${L('แตะเพื่อคัดลอก', 'Tap to copy')}">${esc(st.room || '')}</div>
      <ul class="g-wlist">${st.players.filter((p) => !p.left).map((p, i) =>
        `<li><s style="background:${BALL_COLORS[i % 4]}"></s>${esc(p.name)}${p.emp === st.host ? ` <span class="tag">${L('เจ้าของห้อง', 'Host')}</span>` : ''}</li>`).join('')}
        ${Array.from({ length: Math.max(0, st.maxp - n) }, () => `<li class="wait">${L('รอเพื่อน…', 'Waiting…')}</li>`).join('')}</ul>
      <div class="g-btns">
        ${st.is_host ? `<button class="btn" id="gBegin" ${n < 2 ? 'disabled' : ''}>${L('เริ่มเล่น', 'Start')}</button>`
                     : `<p class="muted">${L('รอเจ้าของห้องกดเริ่ม', 'Waiting for the host to start')}</p>`}
        <button class="btn ghost" id="gLeave">${L('ออกจากห้อง', 'Leave')}</button></div></div>`;
    $('#gCodeBox', view).addEventListener('click', () => {
      navigator.clipboard?.writeText(st.room).then(() => toast(L('คัดลอกรหัสแล้ว', 'Code copied'), 'ok')).catch(() => {});
    });
    $('#gBegin', view)?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      const r = await rpc('mg_begin', { p_game: st.id });
      if (!r.ok) { e.target.disabled = false; return toast(r.th || r.code, 'err'); }
      $('#gOver', view).hidden = true; apply(r.data); cam = { ...camTarget() };
    });
    $('#gLeave', view).addEventListener('click', async () => { await rpc('mg_quit', { p_game: st.id }); go('golf'); });
  }

  // ── จบหลุม / จบคอร์ส ──
  function showEnd() {
    const ov = $('#gOver', view);
    if (st.status === 'done') {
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
        <div class="g-btns"><button class="btn ghost" id="gHome">${L('กลับหน้าคอร์ส', 'Back to courses')}</button></div></div>`;
      $('#gHome', view).addEventListener('click', () => go('golf'));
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
    if (dead || busy || anim) return;
    if (!isRoom() || st.status === 'done' || st.status === 'gone') return;
    const r = await rpc('mg_state', { p_game: gameId }, { fresh: true });
    if (dead || !r.ok) return;
    const d = r.data;
    if (d.seq === lastSeq) {
      if (d.now != null) tOff = d.now - Date.now() / 1000;
      if (d.turn_left != null) { clockEnd = Date.now() + d.turn_left * 1000; }
      return;
    }
    const played = playOthers(d);
    if (played) { const keep = d; anim.done = () => apply(keep); lastSeq = d.seq; paintHudSoon(d); }
    else apply(d);
  }
  // อัปเดตแถบบนทันทีแม้อนิเมชันยังเล่นอยู่ จะได้เห็นสกอร์เปลี่ยน
  function paintHudSoon(d) { const old = st; st = d; me = st.players.find((p) => p.me) || me; paintHud(); st = old; }

  // ── ปุ่ม ──
  $('#gMap', view).addEventListener('click', () => {
    overview = !overview; $('#gMap', view).classList.toggle('on', overview); setDrag(null);
  });
  $('#gExit', view).addEventListener('click', async () => {
    const live = st.status === 'live' || st.status === 'wait';
    if (live && !await confirmBox(
      L('ออกจากรอบนี้?', 'Leave this round?'),
      isRoom() ? L('เพื่อนจะเล่นต่อได้ แต่สกอร์ของคุณจะไม่ถูกบันทึก', 'The others can keep playing, but your score will not be recorded')
               : L('รอบนี้จะไม่ถูกบันทึกสกอร์', 'This round will not be scored'),
      L('ออก', 'Leave'))) return;
    if (live) await rpc('mg_quit', { p_game: st.id });
    go('golf');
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
  poll = setInterval(tick, POLL_MS);
  clock = setInterval(paintTurn, 500);   // นาฬิกาเดินในเครื่อง ไม่ต้องถามฐานทุกวินาที
  tick();

  return () => {
    dead = true; cancelAnimationFrame(raf); clearInterval(poll); clearInterval(clock); ro.disconnect();
    removeEventListener('resize', fit);
    document.body.classList.remove('g-play');
    document.querySelector('.cg-enter')?.remove();
    if (document.fullscreenElement) { try { screen.orientation.unlock?.(); } catch { /* */ } document.exitFullscreen?.().catch(() => {}); }
  };
}

export default async function golf(view, id) {
  if (id) return play(view, id);
  return lobby(view);
}
