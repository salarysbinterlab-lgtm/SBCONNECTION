// js/views/carrot.js — มินิเกม "กระต่ายปาแครอท" (#0102 · แนว Cat vs Dog)
// #/carrot = ล็อบบี้ (คนออนไลน์ · ท้า · คำท้าที่รอ · อันดับในเกม) · #/carrot/<id> = ในเกม
// ฐานคำนวณผลทุกตา (api.cg_throw → sbc.cg_sim) · หน้านี้แค่วาดตามผล (sim() สูตรเดียวกัน ใช้วาดเส้นทาง แล้วจบที่จุดที่ฐานบอก)
// #0107: กระต่าย = แบบเดียวกับน้องคู่แชท (bunnySvg) ผ้าพันคอสีแผนก + ชุดลงสนาม (ปลดตามน้องคู่แชทคู่ไหนก็ได้)
//        มือถือ: เต็มจอแนวนอน (Android ล็อกจอได้ · iPhone = หมุนสนามให้เองถ้าถือแนวตั้ง) · PC แบบเดิม
import { rpc } from '../core/api.js';
import { S } from '../core/state.js';
import { L, esc, icon, avatar, num, report, empty, toast, confirmBox, modal, $ } from '../core/ui.js';
import { go } from '../core/router.js';
import { bunnySvg, SLOTS, slotName, itemsOf, itemName, setOf } from '../core/bunny.js';

const W = 1000, H = 520, GROUND = 452;
const reduce = () => document.documentElement.dataset.motion === 'reduce';
const DEPT_COLORS = ['#14b8a6', '#ff7a1a', '#6366f1', '#e11d48', '#0ea5e9', '#a855f7', '#22c55e', '#f59e0b', '#ec4899', '#64748b'];
const deptColor = (p) => DEPT_COLORS[Math.abs([...String(p?.dept_code || p?.dept_id || 'x')].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % DEPT_COLORS.length];
const ITEMS = () => ({
  double: ['✌️', L('ปา 2 ครั้ง', 'Throw twice')], power: ['💪', L('ปาแรง ×1.6', 'Power ×1.6')],
  stink: ['🤢', L('แครอทเน่า 25', 'Rotten carrot 25')], heal: ['💚', L('เติมพลัง +25', 'Heal +25')],
});

// ── ฟิสิกส์ (ต้องตรงกับ sbc.cg_sim) ──
export function sim(side, power, wind) {
  const d = side === 'a' ? 1 : -1, tx = side === 'a' ? 890 : 110, ang = 52 * Math.PI / 180, dt = 1 / 120;
  const pw = Math.min(1, Math.max(0, power || 0)), v = 320 + 680 * pw;
  let x = side === 'a' ? 110 : 890, y = 120, vx = v * Math.cos(ang) * d, vy = v * Math.sin(ang), t = 0;
  const path = [];
  while (t < 6) {
    vx += wind * 14 * dt; vy -= 980 * dt; x += vx * dt; y += vy * dt; t += dt;
    path.push([x, y, t]);
    if (x >= 482 && x <= 518 && y <= 190) return { hit: 'wall', x, y, t, path };
    if (Math.abs(x - tx) <= 32 && y >= 115 && y <= 178) return { hit: 'head', x, y, t, path };
    if (Math.abs(x - tx) <= 38 && y >= 0 && y < 115) return { hit: 'body', x, y, t, path };
    if (y < 0) return { hit: 'ground', x, y: 0, t, path };
    if (x < -40 || x > 1040) return { hit: 'out', x, y, t, path };
  }
  return { hit: 'out', x, y, t, path };
}

const bunnyOf = (p, size, o = {}) => bunnySvg(p?.outfit || {}, size, { scarf: deptColor(p), ...o });
function bunnyImg(p, flip) {
  const svg = bunnyOf(p, 120).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); img._flip = flip;
  return img;
}

export default async function carrot(view, gameId) {
  if (gameId) return game(view, Number(gameId));
  return lobby(view);
}

// ── ชุดลงสนาม ──
async function wardrobe(me, onDone) {
  const r = await rpc('cg_outfit'); if (!report(r)) return;
  const p = r.data; let outfit = { ...(p.outfit || {}) }, slot = 'head';
  const card = { ...me, outfit }, saved = JSON.stringify(outfit), lockAt = (k) => (setOf(k) - 1) * (p.step || 100);
  if (!p.sets) {
    return modal({ title: L('👗 ชุดลงสนาม', '👗 Game outfit'), body: `<div class="cg-ward-none">${bunnyOf(me, 110)}
      <p>${L('ยังไม่มีชุดให้ใส่ — ชุดปลดตาม<b>น้องคู่แชท</b>ของคุณ: คุยกับเพื่อนคนไหนก็ได้ติดกันจนน้องฟัก (ไฟ 3 วัน) แล้วกลับมาเลือกชุดได้เลย',
        'No outfits yet — they unlock with your <b>chat bunnies</b>: keep a fire with any friend until the bunny hatches (3 days)')}</p>
      <p class="muted small">${L('ตอนนี้กระต่ายของคุณใส่ผ้าพันคอสีแผนก', 'For now your bunny wears your department scarf')}</p></div>`,
      actions: [{ label: L('ปิด', 'Close'), value: false }, { label: L('ไปแชท', 'Go to chat'), kind: 'primary', run: () => { go('chat'); return true; } }] });
  }
  const grid = () => `<button class="bn-item none ${!outfit[slot] ? 'on' : ''}" data-it="">${icon('x', 20)}<small>${L('ไม่ใส่', 'None')}</small></button>`
    + itemsOf(slot).map(([k]) => { const lock = setOf(k) > p.sets;
      return `<button class="bn-item ${outfit[slot] === k ? 'on' : ''} ${lock ? 'locked' : ''}" data-it="${k}">${bunnySvg({ [slot]: k }, 56, { gray: lock, scarf: deptColor(me) })}<small>${esc(itemName(k))}</small>
        ${lock ? `<span class="bn-lock">${icon('lock', 12)} ${num(lockAt(k))}</span>` : ''}</button>`; }).join('');
  const v = await modal({ title: L('👗 ชุดลงสนาม', '👗 Game outfit'), wide: true, body: `
    <div class="pet-ward"><div class="pet-ward-prev" id="cwPrev">${bunnyOf(card, 150)}</div>
      <div class="pet-ward-side"><div class="seg seg-scroll" id="cwTabs">${SLOTS.map((s) => `<button data-slot="${s}" class="${s === slot ? 'on' : ''}">${slotName(s)}</button>`).join('')}</div>
        <div class="bn-grid pet-grid" id="cwGrid">${grid()}</div>
        <p class="muted small" style="margin:8px 2px 0">${L(`ปลดแล้ว ${p.sets}/${p.max_sets} ชุด — ใช้ชุดสูงสุดจากน้องคู่แชททุกคู่ที่ไฟยังไม่ดับ · ผ้าพันคอสีแผนกอยู่เสมอ · เกมที่เริ่มแล้วใช้ชุดตอนเริ่ม`,
          `${p.sets}/${p.max_sets} sets unlocked — from your best chat-bunny pair with a live fire · the department scarf always stays`)}</p></div></div>`,
    actions: [{ label: L('ยกเลิก', 'Cancel'), value: '' }, { label: L('ใส่ชุดนี้', 'Wear it'), kind: 'primary', value: 'save' }],
    onOpen: (m) => {
      const repaint = () => { m.querySelector('#cwPrev').innerHTML = bunnyOf({ ...me, outfit }, 150); m.querySelector('#cwGrid').innerHTML = grid();
        m.querySelectorAll('#cwTabs [data-slot]').forEach((b) => b.classList.toggle('on', b.dataset.slot === slot)); };
      m.addEventListener('click', (e) => {
        const t = e.target.closest('[data-slot]'); if (t) { slot = t.dataset.slot; return repaint(); }
        const it = e.target.closest('[data-it]'); if (!it) return;
        const k = it.dataset.it;
        if (k && setOf(k) > p.sets) return toast(L(`ยังล็อก — ปลดเมื่อมีคู่แชทที่ไฟถึง ${num(lockAt(k))}`, `Locked — unlocks when a chat pair reaches ${num(lockAt(k))} fires`), 'bad');
        if (k) outfit[slot] = k; else delete outfit[slot];
        repaint();
      });
    } });
  if (v !== 'save' || JSON.stringify(outfit) === saved) return;
  if (report(await rpc('cg_outfit_save', { p_outfit: Object.fromEntries(SLOTS.map((s) => [s, outfit[s] || null])) }), L('ใส่ชุดลงสนามแล้ว 👗', 'Outfit on 👗'))) onDone?.();
}

// ═════════════════ ล็อบบี้ ═════════════════
async function lobby(view) {
  let tab = 'players', filter = 'all', data = null, timer = null, waitT = null, rw = null;
  view.innerHTML = `<div class="page cg-page" style="max-width:980px">
    <div class="page-head"><h2>🥕 ${L('กระต่ายปาแครอท', 'Bunny carrot toss')}</h2><span class="spacer"></span><a class="btn sm ghost" href="#/games">${icon('left', 16)} ${L('เกม', 'Games')}</a></div>
    <div id="cgBody"><div class="card pad"><div class="skel" style="height:200px"></div></div></div></div>`;
  const body = $('#cgBody', view);
  const stop = () => { clearInterval(timer); clearInterval(waitT); };

  const paint = () => {
    const d = data;
    if (!d.enabled) { body.innerHTML = `<div class="card pad">${empty(L('มินิเกมนี้ยังไม่เปิด — รอแอดมินเปิดนะ', 'This mini game is not open yet'), 'bunny')}</div>`; return; }
    if (d.game) { stop(); go('carrot/' + d.game); return; }
    const me = d.me, myDept = me.dept_id;
    const list = d.players.filter((p) => filter === 'all' || p.dept_id === myDept);
    body.innerHTML = `
      <div class="card pad cg-me"><button class="cg-mybun" data-ward title="${L('ชุดลงสนาม', 'Game outfit')}">${bunnyOf(me, 52)}<span>👗</span></button>
        <div class="grow"><b>${esc(me.name)}</b><small class="muted">${esc(L(me.dept_th || '', me.dept_en || me.dept_th || ''))}</small>
          <button class="btn sm ghost cg-wbtn" data-ward>👗 ${L('ชุดลงสนาม', 'Game outfit')}</button></div>
        <div class="cg-stat"><b>${num(me.wins || 0)}</b><small>${L('ชนะ', 'Wins')}</small></div><div class="cg-stat"><b>${num(me.losses || 0)}</b><small>${L('แพ้', 'Losses')}</small></div>
        <div class="cg-stat"><b>${num(me.score || 0)}</b><small>${L('คะแนน', 'Score')}</small></div></div>
      ${d.incoming.length ? `<div class="card pad cg-inc">${d.incoming.map((i) => `<div class="cg-inv">${avatar(i.from.avatar, i.from.name, 40)}
          <div class="grow"><b>${esc(i.from.name)}</b> ${L('ท้าคุณปาแครอท!', 'challenges you!')}<small class="muted">${L(`หมดเวลาใน ${i.left} วิ`, `${i.left}s left`)}</small></div>
          <button class="btn sm" data-dec="${i.id}">${L('ไม่รับ', 'Decline')}</button><button class="btn sm primary" data-acc="${i.id}">${L('รับคำท้า', 'Accept')}</button></div>`).join('')}</div>` : ''}
      <div class="card pad cg-how"><b>${L('วิธีเล่น', 'How to play')}</b> · ${L('กดค้างที่ปุ่ม "ปา!" ชาร์จแรง ปล่อยเพื่อปา · ดูลมด้านบน · โดนหัวแรงกว่าโดนตัว · ใช้ไอเทมได้อย่างละครั้ง · ตาละ 15 วิ',
        'Hold "Throw!" to charge, release to throw · watch the wind · head hits hurt more · one use per item · 15s per turn')}</div>
      <div class="tabs" id="cgTabs"><button data-t="players" class="${tab === 'players' ? 'on' : ''}">${L('ผู้เล่นออนไลน์', 'Online players')} (${d.players.length})</button>
        <button data-t="board" class="${tab === 'board' ? 'on' : ''}">${L('อันดับในเกม', 'Leaderboard')}</button></div>
      ${tab === 'players' ? `<div class="chips-row" style="margin-bottom:10px"><button class="chip ${filter === 'all' ? 'on' : ''}" data-f="all">${L('ทุกแผนก', 'All departments')}</button>
          <button class="chip ${filter === 'dept' ? 'on' : ''}" data-f="dept">${L('แผนกเดียวกัน', 'My department')}</button></div>
        <div class="card cg-list">${list.map((p) => `<div class="cg-row"><span class="cg-bun">${bunnyOf(p, 30)}</span>${avatar(p.avatar, p.name, 40)}
            <div class="grow"><b>${esc(p.name)}</b> <span class="cg-dot" style="--c:${deptColor(p)}"></span><small class="muted">${esc(L(p.dept_th || '', p.dept_en || p.dept_th || ''))}${p.wins ? ` · ${L('ชนะ', 'wins')} ${num(p.wins)}` : ''}</small></div>
            ${p.busy ? `<span class="tag">${L('กำลังเล่น', 'In a game')}</span>` : `${p.lobby ? `<span class="tag accent">${L('อยู่หน้าเกม', 'In lobby')}</span>` : ''}
              <button class="btn sm primary" data-inv="${esc(p.emp_id)}" ${d.outgoing ? 'disabled' : ''}>🥕 ${L('ท้า', 'Challenge')}</button>`}</div>`).join('')
          || `<div class="pad">${empty(L('ยังไม่มีใครออนไลน์ในตอนนี้', 'Nobody is online right now'), 'bunny')}</div>`}</div>
        <p class="muted small">${L('"อยู่หน้าเกม" = ตอบรับได้ทันที · คนอยู่หน้าอื่นจะเห็นคำท้าภายใน ~1 นาที', '"In lobby" answers instantly · others see your challenge within ~1 minute')}</p>`
      : `<div class="card cg-list">${d.board.map((p) => `<div class="cg-row ${p.emp_id === S.me.emp_id ? 'me' : ''}"><span class="rank-no top${p.rank}">${p.rank}</span>${avatar(p.avatar, p.name, 36)}
            <div class="grow"><b>${esc(p.name)}</b><small class="muted">${L('ชนะ', 'W')} ${num(p.wins)} · ${L('แพ้', 'L')} ${num(p.losses)} · ${L('โดน', 'hits')} ${num(p.hits)} · ${L('ชนะติด', 'best streak')} ${num(p.best_streak)}</small></div>
            <b class="cg-score">${num(p.score)}</b></div>`).join('') || `<div class="pad">${empty(L('ยังไม่มีใครเล่น — เป็นคนแรกเลย!', 'No games yet — be the first!'), 'trophy')}</div>`}</div>
        <p class="muted small">${L('คะแนน = ชนะ 10 + โดนเป้าครั้งละ 1 · อันดับในมินิเกมเท่านั้น ไม่ปนอันดับหลัก', 'Score = 10 per win + 1 per hit · mini-game board only')}</p>`}
      ${rewardNote()}`;
    // รอผู้เล่น
    const ov = $('#cgWait', document);
    if (d.outgoing) {
      const o = d.outgoing;
      const html = `<div class="cg-wait-box">${avatar(o.to.avatar, o.to.name, 64)}<div class="cg-spin">🥕</div>
        <b>${L('รอผู้เล่น…', 'Waiting for player…')}</b><p>${esc(o.to.name)}</p><p class="muted" id="cgWl">${o.left}</p>
        <button class="btn" data-cancel="${o.id}">${L('ยกเลิกคำท้า', 'Cancel')}</button></div>`;
      if (!ov) { const x = document.createElement('div'); x.id = 'cgWait'; x.className = 'cg-wait'; x.innerHTML = html; view.appendChild(x); }
      else ov.innerHTML = html;
      clearInterval(waitT); let left = o.left; waitT = setInterval(() => { left = Math.max(0, left - 1); const e = $('#cgWl', document); if (e) e.textContent = left; }, 1000);
    } else { ov?.remove(); clearInterval(waitT); }
    if (d.declined) toast(L(`${d.declined.name} ไม่รับคำท้า`, `${d.declined.name} declined`), 'info');
  };

  const rewardNote = () => !rw ? '' : rw.give_points
    ? `<div class="card pad cg-reward">🪙 ${L(`ชนะครบทุก ${rw.every} ครั้ง ได้ ${rw.points} แต้มบริษัท (วันละไม่เกิน ${rw.daily_cap} แต้ม)`, `Every ${rw.every} wins = ${rw.points} company points (max ${rw.daily_cap}/day)`)}
        <small class="muted">${L(`ชนะที่นับแล้ว ${num(rw.qwins)} ครั้ง · อีก ${rw.every - (rw.qwins % rw.every)} ครั้งได้แต้ม · วันนี้ได้ ${num(rw.today)} แต้ม`, `${num(rw.qwins)} counted wins · ${rw.every - (rw.qwins % rw.every)} to go · ${num(rw.today)} today`)}
        · ${L('นับเฉพาะชนะ KO หรือคู่แข่งยอมแพ้หลังเริ่ม 30 วิ · ชนะคนเดิมนับวันละไม่เกิน 3 ครั้ง', 'KO wins or late forfeits only · max 3 counted wins vs the same player per day')}</small></div>`
    : '';
  const loadRw = async () => { const r = await rpc('cg_reward_info'); if (r.ok) rw = r.data; };
  const load = async () => {
    if (!view.isConnected) return stop();
    if (document.hidden) return;
    const r = await rpc('cg_lobby');
    if (!view.isConnected) return stop();
    if (!r.ok) { body.innerHTML = `<div class="card pad">${esc(r.th || r.code)}</div>`; return; }
    data = r.data;
    if (data.accepted) { stop(); go('carrot/' + data.accepted); return; }
    paint();
  };
  view.addEventListener('click', async (e) => {
    if (e.target.closest('[data-ward]')) return wardrobe(data.me, load);
    const t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; return paint(); }
    const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; return paint(); }
    const inv = e.target.closest('[data-inv]');
    if (inv) { inv.disabled = true; if (report(await rpc('cg_invite', { p_to: inv.dataset.inv }))) load(); else inv.disabled = false; return; }
    const c = e.target.closest('[data-cancel]'); if (c) { await rpc('cg_invite_cancel', { p_id: Number(c.dataset.cancel) }); $('#cgWait', document)?.remove(); return load(); }
    const a = e.target.closest('[data-acc]'), dc = e.target.closest('[data-dec]');
    if (a || dc) {
      const r = await rpc('cg_invite_answer', { p_id: Number((a || dc).dataset.acc || (a || dc).dataset.dec), p_accept: !!a });
      if (!report(r)) return load();
      if (r.data.accepted) { stop(); go('carrot/' + r.data.game); } else load();
    }
  });
  await loadRw();
  await load();
  timer = setInterval(load, 3000);
  return () => { stop(); $('#cgWait', document)?.remove(); };
}

// ═════════════════ ในเกม ═════════════════
async function game(view, id) {
  view.innerHTML = `<div class="page cg-page cg-game" id="cgGame" style="max-width:1180px">
    <div class="cg-top"><a class="btn sm ghost" href="#/carrot">${icon('left', 16)} ${L('ล็อบบี้', 'Lobby')}</a><span class="spacer"></span>
      <button class="btn sm ghost" id="cgQuit">${L('ยอมแพ้', 'Forfeit')}</button></div>
    <div class="card cg-stage"><canvas id="cgC" width="${W}" height="${H}"></canvas><div class="cg-hud" id="cgHud"></div><div class="cg-end" id="cgEnd" hidden></div></div>
    <div class="card pad cg-ctrl" id="cgCtrl"></div></div>`;
  const cv = $('#cgC', view), ctx = cv.getContext('2d'), root = $('#cgGame', view);
  // ── มือถือ: เต็มจอแนวนอน ──
  //   Android/Chrome: แตะ 1 ครั้ง → เต็มจอ + ล็อกแนวนอน (เบราว์เซอร์บังคับให้ต้องมีการแตะ)
  //   iPhone/เครื่องที่ล็อกไม่ได้: ถือแนวตั้ง = หมุนสนาม 90° ให้เอง (CSS) · หมุนเครื่องจริง = ใช้แนวนอนจริง
  const coarse = matchMedia('(pointer: coarse)').matches;
  const fit = () => { root.style.setProperty('--vw', innerWidth + 'px'); root.style.setProperty('--vh', innerHeight + 'px'); };
  if (coarse) { document.body.classList.add('cg-play'); fit(); addEventListener('resize', fit); }
  if (coarse && document.fullscreenEnabled && screen.orientation?.lock) {
    const ov = document.createElement('button'); ov.className = 'cg-enter'; ov.type = 'button';
    ov.innerHTML = `<span class="cg-enter-box"><span class="cg-enter-ic">📱↻</span><b>${L('แตะเพื่อเข้าสนาม', 'Tap to enter the field')}</b><small>${L('เกมจะเต็มจอและหมุนเป็นแนวนอน', 'The game goes full screen in landscape')}</small></span>`;
    ov.addEventListener('click', async () => {
      ov.remove();
      try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); } catch { /* ใช้แนวนอนจำลองแทน */ }
      fit();
    });
    document.body.appendChild(ov);   // นอกสนามที่หมุน = อ่านตรงตอนยังถือแนวตั้ง
  }
  const leave = () => {
    stop(); document.body.classList.remove('cg-play'); removeEventListener('resize', fit); document.querySelector('.cg-enter')?.remove();
    if (document.fullscreenElement) { try { screen.orientation.unlock?.(); } catch { /* */ } document.exitFullscreen?.().catch(() => {}); }
  };
  let st = null, imgs = {}, anim = null, item = null, charging = false, power = 0, cStart = 0, poll = null, busy = false, lastSeq = -1, raf = 0, clockT = 0;

  const toScr = (x, y) => [x, GROUND - y];
  const draw = (t = 0) => {
    // ฉาก
    const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0e2c35'); sky.addColorStop(0.55, '#2f8f8a'); sky.addColorStop(1, '#bfeee8');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.08)'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc((i * 260 + (t / 40)) % (W + 200) - 100, 70 + (i % 2) * 40, 40, 0, 7); ctx.arc((i * 260 + (t / 40)) % (W + 200) - 60, 60 + (i % 2) * 40, 30, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#7ccf7f'; ctx.fillRect(0, GROUND, W, H - GROUND); ctx.fillStyle = '#5bb463'; ctx.fillRect(0, GROUND, W, 6);
    // รั้วกลาง
    ctx.fillStyle = '#c9a26b'; for (let x = 482; x <= 512; x += 10) ctx.fillRect(x, GROUND - 190, 7, 190);
    ctx.fillStyle = '#b08a55'; ctx.fillRect(476, GROUND - 160, 48, 8); ctx.fillRect(476, GROUND - 70, 48, 8);
    // กระต่าย
    ['a', 'b'].forEach((s) => {
      const im = imgs[s], x = s === 'a' ? 110 : 890, hurt = anim?.hurt === s && t - anim.hitAt < 500;
      if (im?.complete) {
        ctx.save(); ctx.translate(x, GROUND - 180 + (hurt ? Math.sin(t / 30) * 3 : 0)); if (s === 'b') ctx.scale(-1, 1);
        if (st && st.status === 'done' && st.winner && st[s].emp_id !== st.winner) ctx.globalAlpha = 0.55;
        ctx.drawImage(im, -60, 0, 120, 180); ctx.restore();
      }
    });
    // แครอทที่กำลังลอย
    if (anim && anim.cur) {
      const [x, y] = toScr(anim.cur[0], anim.cur[1]); const a = Math.atan2(-anim.vy, anim.vx);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = anim.item === 'stink' ? '#7a5a2a' : '#ff7a1a'; ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-12, -7); ctx.lineTo(-12, 7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#22c55e'; ctx.fillRect(-20, -5, 9, 3); ctx.fillRect(-20, 2, 9, 3); ctx.restore();
      if (anim.item === 'stink') { ctx.fillStyle = 'rgba(132,204,22,.35)'; ctx.beginPath(); ctx.arc(x - 14, y - 10, 10, 0, 7); ctx.fill(); }
    }
    if (anim && anim.boom && t - anim.boom.at < 700) {
      const [x, y] = toScr(anim.boom.x, anim.boom.y), k = (t - anim.boom.at) / 700;
      ctx.globalAlpha = 1 - k; ctx.fillStyle = anim.boom.hit === 'head' ? '#ff3d3d' : '#ffb27a';
      for (let i = 0; i < 8; i++) { const r = 8 + k * 40; ctx.beginPath(); ctx.arc(x + Math.cos(i) * r, y + Math.sin(i) * r, 4, 0, 7); ctx.fill(); }
      ctx.font = '800 28px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(anim.boom.dmg ? `-${anim.boom.dmg}` : anim.boom.hit === 'wall' ? L('โดนรั้ว!', 'Fence!') : L('พลาด!', 'Miss!'), x, y - 30 - k * 30);
      ctx.globalAlpha = 1;
    }
    // ลม
    if (st) {
      const w = st.wind; ctx.fillStyle = 'rgba(17,24,33,.55)'; ctx.fillRect(W / 2 - 90, 12, 180, 34); ctx.fillStyle = '#fff'; ctx.font = '700 16px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(`${L('ลม', 'Wind')} ${w > 0 ? '→' : w < 0 ? '←' : '·'} ${Math.abs(w)}`, W / 2, 35);
    }
    // เกจแรง
    if (charging) {
      const me = st.me, x = me === 'a' ? 110 : 890; ctx.fillStyle = 'rgba(17,24,33,.6)'; ctx.fillRect(x - 60, GROUND - 210, 120, 14);
      ctx.fillStyle = power > 0.85 ? '#ff3d3d' : power > 0.6 ? '#ff7a1a' : '#00c3b3'; ctx.fillRect(x - 58, GROUND - 208, 116 * power, 10);
    }
  };
  const loop = (t) => {
    if (!cv.isConnected) return stop();
    if (charging) { const k = ((t - cStart) % 1600) / 800; power = k <= 1 ? k : 2 - k; }
    if (anim && !anim.done) {
      const el = (t - anim.start) / 1000 * (reduce() ? 4 : 1.15);
      if (el >= anim.endT) { anim.done = true; anim.cur = null; anim.boom = { ...anim.res, at: t, dmg: anim.dmg }; anim.hitAt = t; anim.hurt = anim.dmg ? anim.target : null; anim.onEnd?.(); }
      else {
        const p = anim.path.find((q) => q[2] >= el) || anim.path[anim.path.length - 1], i = anim.path.indexOf(p), q = anim.path[Math.max(0, i - 1)];
        anim.cur = [p[0], p[1]]; anim.vx = p[0] - q[0]; anim.vy = p[1] - q[1];
      }
    }
    draw(t); raf = requestAnimationFrame(loop);
  };
  const playShot = (ls, onEnd) => {
    if (ls.timeout) { toast(ls.by === st.me ? L('หมดเวลา! ข้ามตาคุณ', 'Time up! Your turn was skipped') : L('อีกฝ่ายปาไม่ทัน', 'Opponent ran out of time'), 'info'); onEnd?.(); return; }
    const s = sim(ls.by, Number(ls.power), Number(ls.wind)), res = ls.sim;
    // วาดเส้นทางตามสูตรเดียวกัน แต่จบที่จุดที่ฐานบอก (กันทศนิยมคลาดกันตรงขอบ)
    const path = s.path.filter((q) => q[2] <= res.t); path.push([res.x, res.y, res.t]);
    anim = { path, endT: res.t, start: performance.now(), res, dmg: ls.dmg, item: ls.item, target: ls.by === 'a' ? 'b' : 'a', onEnd };
    if (ls.heal) toast(L('💚 เติมพลัง +25', '💚 Healed +25'), 'ok');
  };

  const hud = () => {
    const s = st, bar = (side) => { const p = s[side], hp = s['hp_' + side];
      return `<div class="cg-hp ${side} ${s.turn === side && s.status === 'live' ? 'turn' : ''}">${avatar(p.avatar, p.name, 34)}<div class="grow"><b>${esc(p.nick || p.name)}</b>
        <span class="cg-hpbar"><i style="width:${hp}%;background:${hp > 50 ? '#22c55e' : hp > 25 ? '#f59e0b' : '#ef4444'}"></i></span><small>${hp}/100</small></div></div>`; };
    $('#cgHud', view).innerHTML = bar('a') + `<div class="cg-turn">${s.status !== 'live' ? '' : s.turn === s.me ? L('ตาคุณ!', 'Your turn!') : L('ตาอีกฝ่าย', "Opponent's turn")}<b id="cgClock">${s.status === 'live' ? s.turn_left : ''}</b></div>` + bar('b');
    const mine = s['items_' + s.me] || [];
    const myTurn = s.status === 'live' && s.turn === s.me && !(anim && !anim.done);
    $('#cgCtrl', view).innerHTML = `<div class="cg-items">${Object.entries(ITEMS()).map(([k, [ic, nm]]) => `<button class="cg-item ${item === k ? 'on' : ''}" data-item="${k}" ${mine.includes(k) && myTurn ? '' : 'disabled'} title="${esc(nm)}">
        <span>${ic}</span><small>${esc(nm)}</small></button>`).join('')}</div>
      <button class="cg-throw" id="cgThrow" ${myTurn ? '' : 'disabled'}>🥕 ${myTurn ? L('กดค้างแล้วปล่อยเพื่อปา!', 'Hold & release to throw!') : L('รออีกฝ่าย…', 'Waiting…')}</button>`;
    wireThrow();
  };
  const endScreen = () => {
    const win = st.winner === S.me.emp_id, box = $('#cgEnd', view);
    box.hidden = false;
    box.innerHTML = `<div class="cg-end-box"><div class="cg-end-ic">${win ? '🏆' : '🥕'}</div><h2>${win ? L('คุณชนะ!', 'You win!') : L('แพ้ไปนิดเดียว', 'So close!')}</h2>
      <p class="muted">${st.reason === 'left' ? L('อีกฝ่ายออกจากเกม', 'Opponent left') : st.reason === 'forfeit' ? L('มีคนยอมแพ้', 'Someone forfeited') : ''}</p>
      ${win && st.reward?.points ? `<p class="cg-end-pts">🪙 +${num(st.reward.points)} ${L('แต้มบริษัท!', 'company points!')}</p>` : ''}
      <div class="row" style="gap:8px;justify-content:center"><a class="btn" href="#/carrot">${L('กลับล็อบบี้', 'Lobby')}</a>
      <button class="btn primary" data-rematch="${esc(st[st.me === 'a' ? 'b' : 'a'].emp_id)}">${L('ท้าอีกรอบ', 'Rematch')}</button></div></div>`;
    if (win && !reduce()) import('../core/fx.js').then((f) => f.confetti({ count: 100 })).catch(() => {});
  };
  const apply = (s, fromThrow) => {
    const first = !st; st = s;
    if (first) { imgs = { a: bunnyImg(s.a, false), b: bunnyImg(s.b, true) }; }
    if (s.last_shot && s.seq !== lastSeq && !first && (!fromThrow || true)) {
      lastSeq = s.seq; busy = true;
      playShot(s.last_shot, () => { busy = false; hud(); if (st.status === 'done') endScreen(); });
      hud();
      return;
    }
    lastSeq = s.seq; hud();
    if (s.status === 'done') endScreen();
  };
  const tick = async () => {
    if (!cv.isConnected) return stop();
    if (busy || document.hidden) return;
    const r = await rpc('cg_state', { p_id: id });
    if (!cv.isConnected) return;
    if (!r.ok) { toast(r.th || r.code, 'bad'); stop(); go('carrot'); return; }
    if (r.data.seq !== lastSeq || !st) apply(r.data);
    else { st.turn_left = r.data.turn_left; const c = $('#cgClock', view); if (c) c.textContent = r.data.turn_left; }
  };
  function wireThrow() {
    const b = $('#cgThrow', view); if (!b || b.disabled) return;
    const startC = (e) => { e.preventDefault(); if (charging) return; charging = true; cStart = performance.now(); power = 0; b.classList.add('on'); };
    const release = async (e) => {
      if (!charging) return; e?.preventDefault(); charging = false; b.classList.remove('on'); b.disabled = true;
      const pw = Math.round(power * 10000) / 10000;
      const r = await rpc('cg_throw', { p_id: id, p_power: pw, p_item: item });
      item = null;
      if (!report(r)) { hud(); return; }
      apply(r.data, true);
    };
    b.addEventListener('pointerdown', startC); b.addEventListener('pointerup', release); b.addEventListener('pointerleave', release);
    b.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) startC(e); });
    b.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') release(e); });
  }
  function stop() { clearInterval(poll); clearInterval(clockT); cancelAnimationFrame(raf); }

  view.addEventListener('click', async (e) => {
    const it = e.target.closest('[data-item]'); if (it && !it.disabled) { item = item === it.dataset.item ? null : it.dataset.item; hud(); return; }
    if (e.target.closest('#cgQuit')) { if (st?.status === 'live' && await confirmBox(L('ยอมแพ้เกมนี้?', 'Forfeit this game?'), L('นับเป็นแพ้ในอันดับมินิเกม', 'Counts as a loss on the mini-game board'), L('ยอมแพ้', 'Forfeit'), 'danger')) { await rpc('cg_forfeit', { p_id: id }); tick(); } return; }
    const rm = e.target.closest('[data-rematch]'); if (rm) { if (report(await rpc('cg_invite', { p_to: rm.dataset.rematch }), L('ส่งคำท้าแล้ว', 'Challenge sent'))) go('carrot'); }
  });
  await tick();
  raf = requestAnimationFrame(loop);
  poll = setInterval(tick, 1000);
  clockT = setInterval(() => { if (st?.status === 'live' && st.turn_left > 0) { st.turn_left--; const c = $('#cgClock', view); if (c) c.textContent = st.turn_left; } }, 1000);
  return leave;
}
