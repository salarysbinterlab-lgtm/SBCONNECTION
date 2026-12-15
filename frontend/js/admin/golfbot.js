// js/admin/golfbot.js — ห้องซ้อมมินิกอล์ฟกับบอท (เฉพาะฝั่งแอดมิน · #G6)
//
// ทำงานในหน่วยความจำล้วน ๆ ทั้งหมด:
//   ไม่สร้างเกมในฐาน · ไม่เรียก mg_shoot · ไม่ลงสถิติ · ไม่มีแต้ม
//   ขอแค่ข้อมูลแผนที่จาก api.mg_course แล้วคำนวณเองด้วย golf_sim ตัวเดียวกับเกมจริง
// จึงใช้ลองหลุมใหม่ ๆ ได้โดยไม่ไปปนกับสกอร์ของพนักงาน
import { rpc } from '../core/api.js';
import { L, esc, toast, report, $, $$ } from '../core/ui.js';
import { head } from './common.js';
import { sim, grid, DRAG } from '../views/golf_sim.js';
import { drawScene, drawAim, firstHit, fitScale, SQUASH, BALL_COLORS } from '../views/golf_scene.js';
import { botShot, LEVELS } from '../views/golf_bot.js';

const relTag = (r) => r === 0 ? L('พาร์', 'Par') : r < 0 ? String(r) : '+' + r;
const totTag = (t) => t === 0 ? 'E' : t > 0 ? '+' + t : String(t);
const PLAY_MAX = 4000;

export default async function golfBot(view) {
  view.innerHTML = head('star', L('ห้องซ้อมมินิกอล์ฟ (กับบอท)', 'Mini golf practice (vs bot)'))
    + `<p class="muted small" style="margin:-6px 2px 12px">${L(
      'ทำงานในเครื่องล้วน ๆ ไม่บันทึกอะไรลงฐาน ไม่มีแต้ม ไม่ขึ้นกระดานอันดับ — ใช้ลองหลุมได้เต็มที่',
      'Runs entirely in your browser — nothing is saved, no points, no leaderboard. Try the holes freely')}</p>
    <div class="card pad" id="gbSetup"><div class="skel"></div></div>
    <div id="gbWrap" hidden><div class="g-game" id="gbGame">
      <div class="g-top">
        <div class="g-hole"><b id="gbHoleNo"></b><small id="gbHoleName"></small></div>
        <div class="g-par"><span>${L('พาร์', 'Par')}</span><b id="gbPar"></b></div>
        <div class="g-strokes"><span>${L('ตี', 'Strokes')}</span><b id="gbStroke"></b></div>
        <div class="g-players" id="gbPlayers"></div>
        <div class="g-acts">
          <button class="btn sm ghost" id="gbMap">🗺️</button>
          <button class="btn sm ghost" id="gbQuit">${L('จบ', 'End')}</button>
        </div>
      </div>
      <div class="g-stage"><canvas id="gbC"></canvas>
        <div class="g-turn" id="gbTurn" hidden></div>
        <div class="g-hint" id="gbHint"></div>
        <div class="g-power" id="gbPow" hidden><i id="gbPowFill"></i><b id="gbPowTxt"></b></div>
        <div class="g-over" id="gbOver" hidden></div>
      </div></div></div>`;

  // ── หน้าตั้งค่า ──
  const cs = await rpc('mg_courses');
  if (!report(cs) || !view.isConnected) return;
  const setup = $('#gbSetup', view);
  setup.innerHTML = `<div class="g-mkrow">
      <label>${L('คอร์ส', 'Course')}<select id="gbCourse">${cs.data.courses.map((c) =>
        `<option value="${c.id}">${esc(L(c.th, c.en))} · ${c.holes} ${L('หลุม', 'holes')} · ${L('พาร์', 'par')} ${c.par}</option>`).join('')}</select></label>
      <label>${L('เริ่มที่หลุม', 'Start at hole')}<select id="gbHole"></select></label>
      <label>${L('ระดับบอท', 'Bot level')}<select id="gbLevel">${LEVELS().map((l) =>
        `<option value="${l.k}" ${l.k === 'normal' ? 'selected' : ''}>${esc(L(l.th, l.en))}</option>`).join('')}</select></label>
      <label class="g-chk"><input type="checkbox" id="gbSolo"> ${L('ซ้อมคนเดียว ไม่มีบอท', 'Alone, no bot')}</label>
      <button class="btn" id="gbStart">${L('เริ่มซ้อม', 'Start')}</button>
    </div>`;
  const courseSel = $('#gbCourse', view), holeSel = $('#gbHole', view);
  const fillHoles = () => {
    const c = cs.data.courses.find((x) => String(x.id) === courseSel.value);
    holeSel.innerHTML = Array.from({ length: c.holes }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
  };
  fillHoles(); courseSel.addEventListener('change', fillHoles);

  let stop = null;
  $('#gbStart', view).addEventListener('click', async (e) => {
    e.target.disabled = true;
    const r = await rpc('mg_course', { p_id: Number(courseSel.value) });
    e.target.disabled = false;
    if (!report(r)) return;
    stop?.();
    $('#gbWrap', view).hidden = false;
    stop = run(view, r.data, Number(holeSel.value) - 1, $('#gbLevel', view).value, $('#gbSolo', view).checked);
    $('#gbWrap', view).scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  return () => stop?.();
}

// ════════════════════════ ตัวเกมซ้อม (หน่วยความจำล้วน) ════════════════════════
function run(view, course, startHole, level, solo) {
  const cv = $('#gbC', view), ctx = cv.getContext('2d');
  const P = solo ? [{ n: L('คุณ', 'You'), bot: false }]
                 : [{ n: L('คุณ', 'You'), bot: false }, { n: L('บอท', 'Bot'), bot: true }];
  let hi = startHole, hole = grid(course.holes[hi]);
  let st = P.map((p, i) => ({ ...p, i, x: hole.tee[0], y: hole.tee[1], s: 0, holed: false, tot: 0, card: [] }));
  let turn = 0, anim = null, drag = null, overview = false, dead = false, raf = 0, trail = null, busy = false;
  let gt = Date.now() / 1000;      // ห้องซ้อมไม่มีฐาน จึงใช้นาฬิกาเครื่องเป็นเวลาเกมได้เลย

  const resize = () => {
    const b = cv.parentElement.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    cv.__dpr = dpr; cv.width = Math.round(b.width * dpr); cv.height = Math.round(b.height * dpr);
    cv.style.width = b.width + 'px'; cv.style.height = b.height + 'px';
  };
  const vw = () => cv.width / (cv.__dpr || 1), vh = () => cv.height / (cv.__dpr || 1);
  const scale = () => Math.max(0.62, Math.min(1, vw() / (hole.w * 0.72)));
  const focus = () => (anim ? anim.pos || st[anim.i] : st[turn]);
  function camTarget() {
    if (overview) return { x: hole.w / 2, y: hole.h / 2, scale: fitScale(hole, vw(), vh()) };
    const f = focus(), s = scale();
    const hw = vw() / 2 / s, hh = vh() / 2 / s / SQUASH;
    return { x: hole.w <= hw * 2 ? hole.w / 2 : Math.min(hole.w - hw, Math.max(hw, f.x)),
             y: hole.h <= hh * 2 ? hole.h / 2 : Math.min(hole.h - hh, Math.max(hh, f.y)), scale: s };
  }
  let cam = { x: hole.tee[0], y: hole.tee[1], scale: 1 };

  const me = () => st[0];
  const alive = () => st.filter((p) => !p.holed);
  function nextTurn() {
    if (!alive().length) { endHole(); return; }
    for (let k = 1; k <= st.length; k++) {
      const j = (turn + k) % st.length;
      if (!st[j].holed) { turn = j; break; }
    }
    paint();
    if (st[turn].bot) setTimeout(() => { if (!dead) botGo(); }, 700);
  }

  function paint() {
    $('#gbHoleNo', view).textContent = `${L('หลุม', 'Hole')} ${hi + 1}/${course.holes.length}`;
    $('#gbHoleName', view).textContent = hole.n || '';
    $('#gbPar', view).textContent = hole.par;
    const d = me().s - hole.par;
    $('#gbStroke', view).textContent = me().s + (me().s ? ` (${d === 0 ? 'E' : d > 0 ? '+' + d : d})` : '');
    $('#gbPlayers', view).innerHTML = st.map((p) => `<span class="g-pl ${p.i === 0 ? 'me' : ''} ${turn === p.i ? 'turn' : ''}">
      <s style="background:${BALL_COLORS[p.i % 4]}"></s><i>${esc(p.n)}${p.holed ? ' ✓' : ''}</i><b>${totTag(p.tot)}</b></span>`).join('');
    const tb = $('#gbTurn', view);
    if (solo || st.length < 2) tb.hidden = true;
    else { tb.hidden = false; tb.className = 'g-turn' + (turn === 0 ? ' mine' : ''); tb.innerHTML = `<b>${turn === 0 ? L('ตาคุณ', 'Your turn') : L('ตาบอท', "Bot's turn")}</b>`; }
    $('#gbHint', view).innerHTML = me().holed ? L('ลงหลุมแล้ว', 'You are in')
      : turn === 0 ? L('ลากจากลูกไปข้างหลังแล้วปล่อย', 'Drag back from the ball and release') : '';
  }

  function frame(t) {
    if (dead) return;
    const tg = camTarget(), k = 0.18;
    cam.x += (tg.x - cam.x) * k; cam.y += (tg.y - cam.y) * k; cam.scale += (tg.scale - cam.scale) * k;
    if (anim) {
      const p = anim.path, n = Math.max(1, p.length / 2 - 1);
      let f = (t - anim.t0) / Math.max(1, anim.dur); if (f >= 1) f = 1;
      let i = Math.floor(f * n); if (i < 0) i = 0; else if (i > n - 1) i = n - 1;
      const fr = f * n - i, ax = p[i * 2], ay = p[i * 2 + 1];
      const bx = p[i * 2 + 2] ?? ax, by = p[i * 2 + 3] ?? ay;
      let pos = { x: ax + (bx - ax) * fr, y: ay + (by - ay) * fr };
      if (!Number.isFinite(pos.x)) pos = { ...anim.end };
      anim.pos = pos; st[anim.i].x = pos.x; st[anim.i].y = pos.y;
      if (f >= 1) { st[anim.i].x = anim.end.x; st[anim.i].y = anim.end.y; const d = anim.done; anim = null; d?.(); }
    }
    drawScene(ctx, cv, hole, cam, st.map((p) => ({ x: p.x, y: p.y, color: BALL_COLORS[p.i % 4],
      dim: p.holed && p.i !== 0, label: st.length > 1 && p.i !== 0 ? p.n : '' })), t,
      { trail, gt: anim && anim.t0g != null ? anim.t0g + (t - anim.t0) / 1000 : Date.now() / 1000 });
    if (drag && !anim) {
      const b = st[0], len = Math.hypot(drag.dx, drag.dy) || 1;
      const dir = { x: drag.dx / len, y: drag.dy / len };
      drawAim(ctx, cv, hole, cam, b, dir, drag.power, firstHit(hole, b.x, b.y, dir.x, dir.y));
    }
    raf = requestAnimationFrame(frame);
  }

  function shoot(i, dx, dy) {
    busy = true;
    const p = st[i], t0 = Date.now() / 1000;
    const r = sim(hole, p.x, p.y, dx, dy, t0);
    if (!r.ok) { busy = false; return; }
    p.s += r.water ? 2 : 1;
    const done = () => {
      busy = false;
      if (r.water) { p.x = anim ? p.x : p.x; }
      trail = r.path;
      if (r.water) { toast(L('ตกน้ำ! ปรับเพิ่ม 1 ครั้ง', 'In the water! +1 stroke'), 'warn'); }
      if (r.holed) {
        p.holed = true; const rel = p.s - hole.par; p.tot += rel; p.card[hi] = p.s;
      }
      paint();
      if (!alive().length) endHole(); else nextTurn();
    };
    const ox = p.x, oy = p.y;
    anim = { i, path: r.path, t0: performance.now(), t0g: t0,
             dur: Math.min(PLAY_MAX, r.t * 1000),
             end: r.water ? { x: ox, y: oy } : { x: r.x, y: r.y }, done };
  }

  function botGo() { const p = st[turn]; const s = botShot(hole, p.x, p.y, level, Date.now() / 1000); shoot(turn, s.dx, s.dy); }

  function endHole() {
    const ov = $('#gbOver', view); ov.hidden = false;
    const last = hi + 1 >= course.holes.length;
    ov.innerHTML = `<div class="g-card"><h3>${L('จบหลุม', 'Hole done')} ${hi + 1}</h3>
      <ul class="g-wlist sm">${st.map((p) => `<li>${esc(p.n)} <b>${p.card[hi] ?? '-'} (${relTag((p.card[hi] ?? hole.par) - hole.par)})</b></li>`).join('')}</ul>
      <div class="g-btns">
        ${last ? '' : `<button class="btn" id="gbNext">${L('หลุมถัดไป', 'Next hole')}</button>`}
        <button class="btn ghost" id="gbAgain">${L('เล่นหลุมนี้ใหม่', 'Replay this hole')}</button></div></div>`;
    $('#gbNext', view)?.addEventListener('click', () => { hi++; loadHole(); });
    $('#gbAgain', view)?.addEventListener('click', () => loadHole());
  }

  function loadHole() {
    hole = grid(course.holes[hi]);
    st.forEach((p) => { p.x = hole.tee[0]; p.y = hole.tee[1]; p.s = 0; p.holed = false; });
    turn = 0; trail = null; anim = null;
    $('#gbOver', view).hidden = true; $('#gbOver', view).innerHTML = '';
    cam = { ...camTarget() }; paint();
  }

  // ── ลากตี ──
  const powBox = $('#gbPow', view), powFill = $('#gbPowFill', view), powTxt = $('#gbPowTxt', view);
  const setDrag = (d) => {
    drag = d;
    if (!d) { powBox.hidden = true; return; }
    powBox.hidden = false; powFill.style.width = Math.round(d.power * 100) + '%';
    powFill.style.background = d.power > 0.86 ? '#ff5a28' : '#00c3b3';
    powTxt.textContent = Math.round(d.power * 100) + '%';
  };
  const toWorld = (ev) => {
    const b = cv.getBoundingClientRect();
    return { x: cam.x + ((ev.clientX - b.left) - b.width / 2) / cam.scale,
             y: cam.y + ((ev.clientY - b.top) - b.height / 2) / cam.scale / SQUASH };
  };
  cv.addEventListener('pointerdown', (ev) => {
    if (busy || anim || overview || turn !== 0 || me().holed) return;
    const w = toWorld(ev);
    if (Math.hypot(w.x - me().x, w.y - me().y) > 70) return;
    cv.setPointerCapture?.(ev.pointerId); setDrag({ dx: 0, dy: 0, power: 0 }); ev.preventDefault();
  });
  cv.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    const w = toWorld(ev);
    let dx = me().x - w.x, dy = me().y - w.y;
    const len = Math.hypot(dx, dy), power = Math.min(1, len / DRAG);
    if (len > DRAG) { dx = dx / len * DRAG; dy = dy / len * DRAG; }
    setDrag({ dx, dy, power }); ev.preventDefault();
  });
  cv.addEventListener('pointerup', (ev) => {
    if (!drag) return;
    const d = drag; setDrag(null); cv.releasePointerCapture?.(ev.pointerId);
    if (d.power < 0.06) return;
    shoot(0, d.dx, d.dy);
  });
  cv.addEventListener('pointercancel', () => setDrag(null));

  $('#gbMap', view).addEventListener('click', () => { overview = !overview; $('#gbMap', view).classList.toggle('on', overview); setDrag(null); });
  $('#gbQuit', view).addEventListener('click', () => { dead = true; cancelAnimationFrame(raf); $('#gbWrap', view).hidden = true; });

  const ro = new ResizeObserver(resize); ro.observe(cv.parentElement);
  resize(); cam = { ...camTarget() }; paint();
  raf = requestAnimationFrame(frame);
  if (st[turn].bot) setTimeout(() => { if (!dead) botGo(); }, 800);

  return () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); };
}
