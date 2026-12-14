// js/views/carrot.js — มินิเกม "กระต่ายปาแครอท" (#0102 · แนว Cat vs Dog)
// #/carrot = ล็อบบี้ (คนออนไลน์ · ท้า · คำท้าที่รอ · อันดับ · ประวัติคู่ใครคู่มัน) · #/carrot/<id> = ในเกม
// ฐานคำนวณผลทุกตา (api.cg_throw → sbc.cg_sim) · หน้านี้แค่วาดตามผล (sim() สูตรเดียวกัน ใช้วาดเส้นทาง แล้วจบที่จุดที่ฐานบอก)
// #0107: กระต่าย = แบบเดียวกับน้องคู่แชท (bunnySvg) ผ้าพันคอสีแผนก + ชุดลงสนาม (ปลดตามน้องคู่แชทคู่ไหนก็ได้)
//        มือถือ: เต็มจอแนวนอน (Android ล็อกจอได้ · iPhone = หมุนสนามให้เองถ้าถือแนวตั้ง) · PC แบบเดิม
// #0112: ฉากสุ่ม 10 แบบ (carrot_scene.js) · ไอเทมใหม่ (ดับเบิ้ล 2 ลูก · โลโก้ยักษ์ · ขวดแล็บ · เติมพลัง) · ป้ายลมลูกศร
//        คำพูด/สีหน้า (ปาโดน · ปาพลาด · โดนปา · หลบได้) · ท้าแทรกคนที่มีคำท้าค้างไม่ได้ · อันดับคะแนน/ชนะรวม · ประวัติรายคู่
import { rpc } from '../core/api.js';
import { S } from '../core/state.js';
import { L, esc, icon, avatar, num, ago, report, empty, toast, confirmBox, modal, $ } from '../core/ui.js';
import { go } from '../core/router.js';
import { bunnySvg, SLOTS, slotName, itemsOf, itemName, setOf } from '../core/bunny.js';
import { drawScene, darkScene, THEMES } from './carrot_scene.js';

const W = 1000, H = 520, GROUND = 452;
const reduce = () => document.documentElement.dataset.motion === 'reduce';
const DEPT_COLORS = ['#14b8a6', '#ff7a1a', '#6366f1', '#e11d48', '#0ea5e9', '#a855f7', '#22c55e', '#f59e0b', '#ec4899', '#64748b'];
const deptColor = (p) => DEPT_COLORS[Math.abs([...String(p?.dept_code || p?.dept_id || 'x')].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % DEPT_COLORS.length];
// ไอเทม (power/stink = ชุดเก่า ยังแสดงได้ถ้าเกมเก่าค้าง)
const ITEMS = () => ({
  double: ['🥕🥕', L('ดับเบิ้ลแครอท', 'Double carrot'), L('ปาครั้งเดียว ออก 2 ลูก', 'One throw, two carrots')],
  logo: ['🔷', L('โลโก้ยักษ์', 'Giant logo'), L('ลูกใหญ่ โดนง่าย แรง ×1.6', 'Big, easier to hit, ×1.6')],
  bottle: ['🧪', L('ขวดแล็บ', 'Lab bottle'), L('โดนตรงไหนก็ 25', '25 wherever it hits')],
  heal: ['💚', L('เติมพลัง', 'Heal'), L('+25 พลัง', '+25 HP')],
  power: ['💪', L('ปาแรง', 'Power'), '×1.6'], stink: ['🤢', L('แครอทเน่า', 'Rotten'), '25'],
});
// คำพูด (#0117: ล้อเล่นกันแบบเพื่อน ไม่หยาบ)
const LINES = () => ({
  hit: [L('โดนแล้วจ้า~ หลบไม่ทันเหรอ', 'Gotcha~ too slow?'), L('ยืนนิ่งเป็นเป้าเลยนะ', 'You make a great target'), L('ส่งแครอทถึงหน้าบ้าน!', 'Carrot delivered to your door!'),
    L('ตาดีกว่าแว่นแล็บอีก', 'Sharper than lab goggles'), L('เสียใจด้วยนะ (ไม่จริงหรอก)', "So sorry (not really)"), L('นี่แค่วอร์มนะ', 'That was just a warm-up'),
    L('รับไปอีกลูก ไม่ต้องเกรงใจ', 'Have another, my treat'), L('แม่นเหมือนพิเปตต์!', 'Pipette-precise!')],
  miss: [L('ลมมันอิจฉา…', 'The wind is jealous…'), L('ตั้งใจปาให้นกนะ', 'That one was for the birds'), L('เมื่อกี้ทดสอบระบบเฉยๆ', 'Just a system test'),
    L('แครอทมันดื้อ!', 'Naughty carrot!'), L('ขอเครื่องคิดเลขหน่อย', 'Someone pass a calculator'), L('ไม่เป็นไร ยังน่ารักอยู่', "Still cute though"), L('แป่ว… ทำเนียน', 'Oops… act natural')],
  ouch: [L('โอ๊ย! จำหน้าไว้แล้วนะ', "Ouch! I'll remember that face"), L('เจ็บแต่ไม่ร้องไห้', "Hurts, but I won't cry"), L('เดี๋ยวเอาคืน 10 เท่า!', "Payback ×10 coming!"),
    L('หูพับเลยเนี่ย', 'My ears just folded'), L('นี่เรายังเป็นเพื่อนกันอยู่ไหม', 'Are we still friends?'), L('ขอพักกินแครอทแป๊บ', 'Carrot break, please'), L('ใช้ไอเทมโกงหรือเปล่าเนี่ย', 'Was that a cheat item?!')],
  dodge: [L('ปาโดนนกแทนแล้ว~', 'You hit a bird instead~'), L('ไปฝึกมาใหม่นะจ๊ะ', 'Go practise, sweetie'), L('ลมช่วยเราอีกแล้ว', 'The wind is on my side'),
    L('เล็งตรงนี้! ตรงนี้!', 'Aim here! Right here!'), L('ช้าไปสามวิ~', 'Three seconds too slow~'), L('ใกล้แล้ว…อีกนิดเดียว', 'Close… almost…'), L('แครอทเสียดายแย่', 'What a waste of a carrot')],
});
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// ── ฟิสิกส์ (ต้องตรงกับ sbc.cg_sim) · big = โลโก้ยักษ์ (พื้นที่ชน/โดน +14) ──
export function sim(side, power, wind, big = false) {
  const d = side === 'a' ? 1 : -1, tx = side === 'a' ? 890 : 110, ang = 52 * Math.PI / 180, dt = 1 / 120, e = big ? 14 : 0;
  const pw = Math.min(1, Math.max(0, power || 0)), v = 320 + 680 * pw;
  let x = side === 'a' ? 110 : 890, y = 120, vx = v * Math.cos(ang) * d, vy = v * Math.sin(ang), t = 0;
  const path = [];
  while (t < 6) {
    vx += wind * 14 * dt; vy -= 980 * dt; x += vx * dt; y += vy * dt; t += dt;
    path.push([x, y, t]);
    if (x >= 482 - e && x <= 518 + e && y <= 190 + e) return { hit: 'wall', x, y, t, path };
    if (Math.abs(x - tx) <= 32 + e && y >= 115 && y <= 178 + e) return { hit: 'head', x, y, t, path };
    if (Math.abs(x - tx) <= 38 + e && y >= 0 && y < 115) return { hit: 'body', x, y, t, path };
    if (y < 0) return { hit: 'ground', x, y: 0, t, path };
    if (x < -40 || x > 1040) return { hit: 'out', x, y, t, path };
  }
  return { hit: 'out', x, y, t, path };
}

const bunnyOf = (p, size, o = {}) => bunnySvg(p?.outfit || {}, size, { scarf: deptColor(p), ...o });
function bunnyImg(p, o = {}) {
  const svg = bunnyOf(p, 120, o).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  return img;
}
const logoImg = (() => { let im = null; return () => { if (!im) { im = new Image(); im.src = '/img/brand/sbcare-short.png'; } return im; }; })();

// ลม 5 ระดับ (#0117) · 1 หน่วย = 3 กม./ชม. (ให้รู้สึกจริง · ฟิสิกส์ใช้ค่าเดิม)
const windLevel = (w) => { const a = Math.abs(w);
  return a === 0 ? ['calm', L('ลมสงบ', 'Calm')] : a <= 3 ? ['lo', L('ลมเบา', 'Light')] : a <= 6 ? ['mid', L('ลมปานกลาง', 'Moderate')] : a <= 8 ? ['hi', L('ลมแรง', 'Strong')] : ['gust', L('ลมกรรโชก', 'Gale')]; };
const windBadge = (w) => {
  const a = Math.abs(w), [lv, nm] = windLevel(w), len = 18 + a * 6;
  const arrow = a ? `<svg class="cg-warrow" width="${len + 18}" height="26" viewBox="0 0 ${len + 18} 26" style="transform:scaleX(${w < 0 ? -1 : 1})">
      <path d="M2 13H${len}" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><path d="M${len - 4} 3l14 10-14 10z" fill="currentColor"/></svg>` : '<span class="cg-wcalm">🍃</span>';
  return `<div class="cg-wind ${lv}" title="${esc(nm)}">${w < 0 ? `<span class="cg-wa l">${arrow}</span>` : ''}<span class="cg-wtx"><b>${a * 3}</b><small>${L('กม./ชม.', 'km/h')}</small><em>${esc(nm)}</em></span>${w > 0 ? `<span class="cg-wa r">${arrow}</span>` : ''}${!a ? arrow : ''}</div>`;
};
// ถุงลม + เส้นลม (วาดบน canvas ทับฉาก)
function windFx(ctx, t, w, GY, W) {
  const a = Math.abs(w), d = w < 0 ? -1 : 1, sec = t / 1000;
  // เส้นลม: จำนวน/ความยาว/ความเร็วตามแรงลม
  if (a) {
    ctx.strokeStyle = `rgba(255,255,255,${0.18 + a * 0.03})`; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < a * 2; i++) {
      const sp = 160 + a * 70, len = 30 + a * 7, y = 60 + ((i * 97) % 300) + Math.sin(sec * 2 + i) * 6;
      const x = (((i * 211) + sec * sp) % (W + len * 2)) - len; const xx = d > 0 ? x : W - x;
      ctx.beginPath(); ctx.moveTo(xx, y); ctx.lineTo(xx - d * len, y); ctx.stroke();
    }
  }
  // ถุงลม (ข้างรั้ว): ลมเบาห้อย ลมแรงกางเต็มและสะบัด
  const px = 590, top = GY - 140;
  ctx.fillStyle = '#9ca3af'; ctx.fillRect(px - 2, top, 4, 140); circle(ctx, px, top, 4, '#6b7280');
  const lift = Math.min(1, a / 9), ang = (1 - lift) * 1.35 + Math.sin(sec * (3 + a)) * (0.04 + a * 0.012);
  ctx.save(); ctx.translate(px, top + 2); ctx.scale(a ? d : 1, 1); ctx.rotate(ang);
  for (let k = 0; k < 4; k++) { const x0 = k * 14, h0 = 13 - k * 2, h1 = 13 - (k + 1) * 2; ctx.fillStyle = k % 2 ? '#fff' : '#ff7a1a';
    ctx.beginPath(); ctx.moveTo(x0, -h0); ctx.lineTo(x0 + 14, -h1 + Math.sin(sec * 8 + k) * a * 0.15); ctx.lineTo(x0 + 14, h1 + Math.sin(sec * 8 + k) * a * 0.15); ctx.lineTo(x0, h0); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}
function circle(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
const RES = () => ({ head: L('โดนหัว!', 'Headshot!'), body: L('โดนตัว', 'Body hit'), wall: L('โดนกำแพง', 'Hit the wall'), long: L('เลยไป', 'Too far'), short: L('ขาดไป', 'Too short') });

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


// ── ประวัติแพ้/ชนะ กับคนนั้น (คู่ใครคู่มัน) ──
async function h2h(opp, me) {
  const r = await rpc('cg_history', { p_opp: opp }); if (!report(r)) return;
  const d = r.data, o = d.opp || {};
  const why = (g) => (g.reason === 'ko' ? 'KO' : g.reason === 'forfeit' ? L('ยอมแพ้', 'forfeit') : g.reason === 'left' ? L('ออกเกม', 'left') : '');
  return modal({ title: L(`🥕 คุณ vs ${o.nick || o.name}`, `🥕 You vs ${o.nick || o.name}`), wide: true, body: `
    <div class="cg-h2h"><div>${bunnyOf(me || S.me, 54)}<b>${L('คุณ', 'You')}</b></div>
      <div class="cg-h2h-score"><b class="w">${num(d.wins)}</b><span>:</span><b class="l">${num(d.losses)}</b><small>${L('ชนะ : แพ้', 'W : L')}</small></div>
      <div>${bunnyOf(o, 54)}<b>${esc(o.nick || o.name || '')}</b></div></div>
    ${d.games.length ? `<div class="cg-hist">${d.games.map((g) => `<div class="cg-hrow ${g.win ? 'w' : 'l'}"><span class="cg-hres">${g.win ? L('ชนะ', 'WIN') : L('แพ้', 'LOSE')}</span>
        <div class="grow"><small class="muted">${esc(THEMES()[g.theme] || '')} · ${g.ended_at ? ago(g.ended_at) : ''} ${why(g) ? '· ' + why(g) : ''}</small>
          <span>${L('คุณโดน', 'You hit')} ${num(g.my_hits)} · ${L('เขาโดน', 'They hit')} ${num(g.opp_hits)}</span></div>
        <small class="muted">${num(g.my_hp)} : ${num(g.opp_hp)}</small></div>`).join('')}</div>`
      : `<div class="pad">${empty(L('ยังไม่เคยเจอกัน — ท้าเลย!', 'No games yet — challenge them!'), 'bunny')}</div>`}`,
    actions: [{ label: L('ปิด', 'Close'), value: false }] });
}

// ═════════════════ ล็อบบี้ ═════════════════
async function lobby(view) {
  let tab = 'players', filter = 'all', data = null, timer = null, waitT = null, rw = null, boardBy = 'score', board = {}, hist = null;
  view.innerHTML = `<div class="page cg-page" style="max-width:980px">
    <div class="page-head"><h2>🥕 ${L('กระต่ายปาแครอท', 'Bunny carrot toss')}</h2><span class="spacer"></span><button class="btn sm ghost" id="gpAll">🎮 ${L('เกมทั้งหมด', 'All games')}</button><a class="btn sm ghost" href="#/games">${icon('left', 16)} ${L('เกม', 'Games')}</a></div>
    <div id="cgBody"><div class="card pad"><div class="skel" style="height:200px"></div></div></div></div>`;
  const body = $('#cgBody', view);
  const stop = () => { clearInterval(timer); clearInterval(waitT); };
  const unlim = (n) => Number(n) < 0;

  const rewardNote = () => !rw ? '' : rw.give_points
    ? `<div class="card pad cg-reward">🪙 ${L(`ชนะครบทุก ${rw.every} ครั้ง ได้ ${rw.points} แต้มบริษัท`, `Every ${rw.every} wins = ${rw.points} company points`)}${unlim(rw.daily_cap) ? '' : L(` (วันละไม่เกิน ${rw.daily_cap} แต้ม)`, ` (max ${rw.daily_cap}/day)`)}
        <small class="muted">${L(`ชนะที่นับแล้ว ${num(rw.qwins)} ครั้ง · อีก ${rw.every - (rw.qwins % rw.every)} ครั้งได้แต้ม · วันนี้ได้ ${num(rw.today)} แต้ม`, `${num(rw.qwins)} counted wins · ${rw.every - (rw.qwins % rw.every)} to go · ${num(rw.today)} today`)}
        · ${L('นับเฉพาะชนะ KO หรือคู่แข่งยอมแพ้หลังเริ่มเกมสักพัก', 'KO wins or late forfeits only')}${unlim(rw.same_opp) ? L(' · ชนะใครก็นับ ไม่จำกัด', ' · any opponent, no limit') : L(` · ชนะคนเดิมนับวันละไม่เกิน ${rw.same_opp} ครั้ง`, ` · max ${rw.same_opp} counted wins vs the same player per day`)}</small></div>`
    : '';
  const rowState = (p, d) => p.busy ? `<span class="tag">${L('กำลังเล่น', 'In a game')}</span>`
    : p.invited ? `<span class="tag warn">${L('รอตอบคำท้า', 'Challenge pending')}</span>`
    : `${p.lobby ? `<span class="tag accent">${L('อยู่หน้าเกม', 'In lobby')}</span>` : ''}<button class="btn sm primary" data-inv="${esc(p.emp_id)}" ${d.outgoing ? 'disabled' : ''}>🥕 ${L('ท้า', 'Challenge')}</button>`;

  const playersHtml = (d) => {
    const list = d.players.filter((p) => filter === 'all' || p.dept_id === d.me.dept_id);
    return `<div class="chips-row" style="margin-bottom:10px"><button class="chip ${filter === 'all' ? 'on' : ''}" data-f="all">${L('ทุกแผนก', 'All departments')}</button>
        <button class="chip ${filter === 'dept' ? 'on' : ''}" data-f="dept">${L('แผนกเดียวกัน', 'My department')}</button></div>
      <div class="card cg-list">${list.map((p) => `<div class="cg-row"><span class="cg-bun">${bunnyOf(p, 30)}</span>${avatar(p.avatar, p.name, 40)}
          <button class="grow cg-who" data-h2h="${esc(p.emp_id)}" title="${L('ดูสถิติกับคนนี้', 'Head-to-head')}"><b>${esc(p.name)}</b> <span class="cg-dot" style="--c:${deptColor(p)}"></span>
            <small class="muted">${esc(L(p.dept_th || '', p.dept_en || p.dept_th || ''))}${p.wins ? ` · ${L('ชนะ', 'wins')} ${num(p.wins)}` : ''}</small></button>
          ${rowState(p, d)}</div>`).join('')
        || `<div class="pad">${empty(L('ยังไม่มีใครออนไลน์ในตอนนี้', 'Nobody is online right now'), 'bunny')}</div>`}</div>
      <p class="muted small">${L('"อยู่หน้าเกม" = ตอบรับได้ทันที · คนอยู่หน้าอื่นเห็นคำท้าภายใน ~1 นาที · คนที่กำลังเล่นหรือมีคำท้าค้างอยู่ ท้าแทรกไม่ได้ · แตะชื่อเพื่อดูสถิติกับคนนั้น',
        '"In lobby" answers instantly · others see it within ~1 minute · players in a game or with a pending challenge can\'t be challenged · tap a name for head-to-head')}</p>`;
  };
  const boardHtml = () => {
    const b = board[boardBy];
    const rows = b ? b.rows : null;
    return `<div class="seg" style="margin-bottom:10px"><button data-by="score" class="${boardBy === 'score' ? 'on' : ''}">🏅 ${L('คะแนน', 'Score')}</button>
        <button data-by="wins" class="${boardBy === 'wins' ? 'on' : ''}">🏆 ${L('ชนะรวม', 'Total wins')}</button></div>
      ${!rows ? '<div class="card pad"><div class="skel"></div></div>' : `<div class="card cg-list">${rows.map((p) => `<div class="cg-row ${p.emp_id === S.me.emp_id ? 'me' : ''}"><span class="rank-no top${p.rank}">${p.rank}</span>
          <span class="cg-bun">${bunnyOf(p, 30)}</span>${avatar(p.avatar, p.name, 36)}
          <button class="grow cg-who" data-h2h="${esc(p.emp_id)}" ${p.emp_id === S.me.emp_id ? 'disabled' : ''}><b>${esc(p.name)}</b><small class="muted">${L('ชนะ', 'W')} ${num(p.wins)} · ${L('แพ้', 'L')} ${num(p.losses)} · ${L('โดน', 'hits')} ${num(p.hits)} · ${L('ชนะติด', 'best streak')} ${num(p.best_streak)}</small></button>
          <b class="cg-score">${num(boardBy === 'wins' ? p.wins : p.score)}</b></div>`).join('') || `<div class="pad">${empty(L('ยังไม่มีใครเล่น — เป็นคนแรกเลย!', 'No games yet — be the first!'), 'trophy')}</div>`}</div>
        ${b.mine && b.mine.rank > 20 ? `<p class="small" style="margin:8px 2px">${L(`อันดับของคุณ: ${b.mine.rank}`, `Your rank: ${b.mine.rank}`)} · ${num(boardBy === 'wins' ? b.mine.wins : b.mine.score)}</p>` : ''}`}
      <p class="muted small">${boardBy === 'wins' ? L('ชนะรวม = ชนะใครก็นับ ไว้แข่งขำๆ', 'Total wins = every win counts, just for fun')
        : L('คะแนน = ชนะ 10 + โดนเป้าครั้งละ 1', 'Score = 10 per win + 1 per hit')} · ${L('อันดับในมินิเกมเท่านั้น ไม่ปนอันดับหลัก', 'mini-game board only')}</p>`;
  };
  const histHtml = () => !hist ? '<div class="card pad"><div class="skel"></div></div>'
    : `<div class="card cg-list">${hist.map((p) => `<button class="cg-row cg-hpair" data-h2h="${esc(p.emp_id)}"><span class="cg-bun">${bunnyOf(p, 30)}</span>${avatar(p.avatar, p.name, 36)}
          <div class="grow"><b>${esc(p.name)}</b><small class="muted">${L('ล่าสุด', 'last')} ${p.last_at ? ago(p.last_at) : ''}</small></div>
          <span class="cg-wl"><b class="w">${num(p.wins)}</b> : <b class="l">${num(p.losses)}</b></span>${icon('right', 16)}</button>`).join('')
        || `<div class="pad">${empty(L('ยังไม่มีประวัติ — ท้าใครสักคนเลย!', 'No history yet — challenge someone!'), 'bunny')}</div>`}</div>
      <p class="muted small">${L('ชนะ : แพ้ กับแต่ละคน (คู่ใครคู่มัน) · แตะเพื่อดูทีละเกม', 'Wins : losses per opponent · tap for each game')}</p>`;

  const paint = () => {
    const d = data;
    if (!d.enabled) { body.innerHTML = `<div class="card pad">${empty(L('มินิเกมนี้ยังไม่เปิด — รอแอดมินเปิดนะ', 'This mini game is not open yet'), 'bunny')}</div>`; return; }
    if (d.game) { stop(); go('carrot/' + d.game); return; }
    const me = d.me;
    body.innerHTML = `
      <div class="card pad cg-me"><button class="cg-mybun" data-ward title="${L('ชุดลงสนาม', 'Game outfit')}">${bunnyOf(me, 52)}<span>👗</span></button>
        <div class="grow"><b>${esc(me.name)}</b><small class="muted">${esc(L(me.dept_th || '', me.dept_en || me.dept_th || ''))}</small>
          <button class="btn sm ghost cg-wbtn" data-ward>👗 ${L('ชุดลงสนาม', 'Game outfit')}</button></div>
        <div class="cg-stat"><b>${num(me.wins || 0)}</b><small>${L('ชนะ', 'Wins')}</small></div><div class="cg-stat"><b>${num(me.losses || 0)}</b><small>${L('แพ้', 'Losses')}</small></div>
        <div class="cg-stat"><b>${num(me.score || 0)}</b><small>${L('คะแนน', 'Score')}</small></div></div>
      ${d.incoming.length ? `<div class="card pad cg-inc">${d.incoming.map((i) => `<div class="cg-inv">${avatar(i.from.avatar, i.from.name, 40)}
          <div class="grow"><b>${esc(i.from.name)}</b> ${L('ท้าคุณปาแครอท!', 'challenges you!')}<small class="muted">${L(`หมดเวลาใน ${i.left} วิ`, `${i.left}s left`)}</small></div>
          <button class="btn sm" data-dec="${i.id}">${L('ไม่รับ', 'Decline')}</button><button class="btn sm primary" data-acc="${i.id}">${L('รับคำท้า', 'Accept')}</button></div>`).join('')}</div>` : ''}
      <div class="card pad cg-how"><b>${L('วิธีเล่น', 'How to play')}</b> · ${L('กดค้างที่ปุ่ม "ปา!" ชาร์จแรง ปล่อยเพื่อปา · ดูลูกศรลมด้านบน · โดนหัวแรงกว่าโดนตัว · ไอเทมใช้ได้อย่างละครั้ง: 🥕🥕 ดับเบิ้ล 2 ลูก · 🔷 โลโก้ยักษ์ · 🧪 ขวดแล็บ · 💚 เติมพลัง · ฉากสุ่มทุกเกม',
        'Hold "Throw!" to charge, release to throw · watch the wind arrow · head hits hurt more · items once each: 🥕🥕 double · 🔷 giant logo · 🧪 lab bottle · 💚 heal · random scene every game')}</div>
      <div class="tabs" id="cgTabs"><button data-t="players" class="${tab === 'players' ? 'on' : ''}">${L('ผู้เล่นออนไลน์', 'Online players')} (${d.players.length})</button>
        <button data-t="board" class="${tab === 'board' ? 'on' : ''}">${L('อันดับ', 'Leaderboard')}</button>
        <button data-t="hist" class="${tab === 'hist' ? 'on' : ''}">${L('ประวัติแพ้/ชนะ', 'Win/loss history')}</button></div>
      ${tab === 'players' ? playersHtml(d) : tab === 'board' ? boardHtml() : histHtml()}
      ${rewardNote()}`;
    // รอผู้เล่น
    const ov = $('#cgWait', document);
    if (d.outgoing) {
      const o = d.outgoing;
      const html = `<div class="cg-wait-box">${bunnyOf(o.to, 70)}<div class="cg-spin">🥕</div>
        <b>${L('รอผู้เล่น…', 'Waiting for player…')}</b><p>${esc(o.to.name)}</p><p class="muted" id="cgWl">${o.left}</p>
        <button class="btn" data-cancel="${o.id}">${L('ยกเลิกคำท้า', 'Cancel')}</button></div>`;
      if (!ov) { const x = document.createElement('div'); x.id = 'cgWait'; x.className = 'cg-wait'; x.innerHTML = html; view.appendChild(x); }
      else ov.innerHTML = html;
      clearInterval(waitT); let left = o.left; waitT = setInterval(() => { left = Math.max(0, left - 1); const e = $('#cgWl', document); if (e) e.textContent = left; }, 1000);
    } else { ov?.remove(); clearInterval(waitT); }
    if (d.declined) toast(L(`${d.declined.name} ไม่รับคำท้า`, `${d.declined.name} declined`), 'info');
  };

  const loadRw = async () => { const r = await rpc('cg_reward_info'); if (r.ok) rw = r.data; };
  const loadBoard = async () => { const r = await rpc('cg_board', { p_by: boardBy }); if (r.ok) { board[boardBy] = r.data; if (tab === 'board' && data) paint(); } };
  const loadHist = async () => { const r = await rpc('cg_history', { p_opp: null }); if (r.ok) { hist = r.data.pairs; if (tab === 'hist' && data) paint(); } };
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
    if (e.target.closest('#gpAll')) return import('../core/gamepick.js').then((m) => m.pickGame());
    const t = e.target.closest('[data-t]');
    if (t) { tab = t.dataset.t; paint(); if (tab === 'board') loadBoard(); if (tab === 'hist') loadHist(); return; }
    const by = e.target.closest('[data-by]'); if (by) { boardBy = by.dataset.by; paint(); return loadBoard(); }
    const hh = e.target.closest('[data-h2h]'); if (hh && !hh.disabled) return h2h(hh.dataset.h2h, data?.me);
    const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; return paint(); }
    const inv = e.target.closest('[data-inv]');
    if (inv) { inv.disabled = true; if (report(await rpc('cg_invite', { p_to: inv.dataset.inv }))) load(); else { inv.disabled = false; load(); } return; }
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

  let st = null, imgs = {}, anim = null, item = null, charging = false, power = 0, cStart = 0, poll = null, busy = false, lastSeq = -1, raf = 0, clockT = 0, lastWind = null;
  // สีหน้า/ท่าทาง + คำพูด ต่อฝั่ง: { mood: 'ouch'|'happy'|'sad'|'dodge', until, say, sayUntil }
  const fx = { a: {}, b: {} };
  const say = (side, kind, delay = 0) => { const t0 = performance.now() + delay; fx[side] = { ...fx[side], say: pick(LINES()[kind]), sayAt: t0, sayUntil: t0 + 1700 }; };
  const mood = (side, m, ms = 1100, delay = 0) => { const t0 = performance.now() + delay; fx[side] = { ...fx[side], mood: m, moodAt: t0, moodUntil: t0 + ms }; };

  const toScr = (x, y) => [x, GROUND - y];
  const bubble = (x, y, text, dark) => {
    ctx.font = '700 18px system-ui'; const tw = Math.min(260, ctx.measureText(text).width) + 24, bx = Math.min(W - tw - 6, Math.max(6, x - tw / 2));
    ctx.fillStyle = dark ? 'rgba(255,255,255,.95)' : '#fff'; ctx.strokeStyle = '#111821'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(bx, y - 40, tw, 36, 14); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 8, y - 5); ctx.lineTo(x, y + 8); ctx.lineTo(x + 8, y - 5); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 8, y - 4); ctx.lineTo(x, y + 8); ctx.lineTo(x + 8, y - 4); ctx.stroke();
    ctx.fillStyle = '#111821'; ctx.textAlign = 'center'; ctx.fillText(text, bx + tw / 2, y - 16, 240);
  };
  const projectile = (kind, x, y, ang, t) => {
    ctx.save(); ctx.translate(x, y);
    if (kind === 'logo') {
      ctx.rotate(t / 90); const im = logoImg(), s = 56;
      ctx.fillStyle = 'rgba(0,195,179,.25)'; ctx.beginPath(); ctx.arc(0, 0, s * 0.62, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2, s, s, 12); ctx.fill(); ctx.strokeStyle = '#00c3b3'; ctx.lineWidth = 3; ctx.stroke();
      if (im.complete && im.naturalWidth) ctx.drawImage(im, -s / 2 + 5, -s / 2 + 5, s - 10, s - 10);
    } else if (kind === 'bottle' || kind === 'stink') {
      ctx.rotate(t / 120);
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.strokeStyle = '#334155'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-5, -18); ctx.lineTo(5, -18); ctx.lineTo(5, -6); ctx.lineTo(14, 14); ctx.lineTo(-14, 14); ctx.lineTo(-5, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = kind === 'stink' ? '#7a5a2a' : '#a855f7'; ctx.beginPath(); ctx.moveTo(-9, 4); ctx.lineTo(9, 4); ctx.lineTo(14, 14); ctx.lineTo(-14, 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff7a1a'; ctx.fillRect(-6, -22, 12, 5);
    } else {
      ctx.rotate(ang);
      ctx.fillStyle = '#ff7a1a'; ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-12, -7); ctx.lineTo(-12, 7); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#e8650c'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(4, -3); ctx.lineTo(0, 0); ctx.moveTo(-4, 4); ctx.lineTo(-8, 1); ctx.stroke();
      ctx.fillStyle = '#22c55e'; ctx.fillRect(-20, -5, 9, 3); ctx.fillRect(-20, 2, 9, 3);
    }
    ctx.restore();
  };
  const boom = (b, t) => {
    const [x, y] = toScr(b.x, b.y), k = (t - b.at) / 800;
    if (k < 0 || k > 1) return;
    ctx.globalAlpha = 1 - k;
    if (b.kind === 'bottle' || b.kind === 'stink') { for (let i = 0; i < 7; i++) { ctx.fillStyle = b.kind === 'stink' ? 'rgba(132,204,22,.5)' : 'rgba(168,85,247,.45)'; ctx.beginPath(); ctx.arc(x + Math.cos(i * 0.9) * (10 + k * 46), y - 10 + Math.sin(i * 0.9) * (8 + k * 30) - k * 30, 10 + k * 16, 0, 7); ctx.fill(); } }
    else { ctx.fillStyle = b.hit === 'head' ? '#ff3d3d' : b.kind === 'logo' ? '#00c3b3' : '#ffb27a'; for (let i = 0; i < 9; i++) { const r = 8 + k * (b.kind === 'logo' ? 60 : 40); ctx.beginPath(); ctx.arc(x + Math.cos(i * 0.7) * r, y + Math.sin(i * 0.7) * r, b.kind === 'logo' ? 6 : 4, 0, 7); ctx.fill(); } }
    ctx.font = '900 30px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(17,24,33,.75)';
    const txt = b.dmg ? `-${b.dmg}` : b.hit === 'wall' ? L('โดนกำแพง!', 'Wall!') : L('พลาด!', 'Miss!');
    ctx.strokeText(txt, x, y - 34 - k * 30); ctx.fillStyle = b.dmg ? '#fff' : '#ffe08a'; ctx.fillText(txt, x, y - 34 - k * 30);
    ctx.globalAlpha = 1;
  };

  const draw = (t = 0) => {
    drawScene(ctx, st?.theme ?? 0, t, st?.wind ?? 0, W, H, GROUND);
    windFx(ctx, t, st?.wind ?? 0, GROUND, W);
    // กระต่าย + สีหน้า
    ['a', 'b'].forEach((s) => {
      const x = s === 'a' ? 110 : 890, f = fx[s], on = f.mood && t >= f.moodAt && t < f.moodUntil, m = on ? f.mood : null;
      const im = m === 'ouch' ? imgs[s + 'o'] : imgs[s];
      if (!im?.complete) return;
      let dy = 0, rot = 0, sx = 1;
      if (m === 'ouch') dy = Math.sin(t / 25) * 3;
      if (m === 'happy' || m === 'dodge') dy = -Math.abs(Math.sin((t - f.moodAt) / 140)) * (m === 'dodge' ? 26 : 16);
      if (m === 'sad') { rot = (s === 'a' ? -1 : 1) * 0.08; sx = 0.97; }
      ctx.save(); ctx.translate(x, GROUND - 90 + dy); ctx.rotate(rot); if (s === 'b') ctx.scale(-1, 1); ctx.scale(sx, 1);
      if (st && st.status === 'done' && st.winner && st[s].emp_id !== st.winner) ctx.globalAlpha = 0.55;
      ctx.drawImage(im, -60, -90, 120, 180); ctx.restore();
      if (m === 'dodge') { ctx.fillStyle = '#ff6b81'; ctx.beginPath(); ctx.ellipse(x + (s === 'a' ? 4 : -4), GROUND - 74 + dy, 4, 6, 0, 0, 7); ctx.fill(); }
    });
    // ลูกที่ลอย (ดับเบิ้ล = 2 ลูก)
    if (anim) anim.shots.forEach((sh) => { if (sh.cur) { const [x, y] = toScr(sh.cur[0], sh.cur[1]); projectile(anim.kind, x, y, Math.atan2(-sh.vy, sh.vx), t); } if (sh.boom) boom(sh.boom, t); });
    // คำพูด
    ['a', 'b'].forEach((s) => { const f = fx[s]; if (f.say && t >= f.sayAt && t < f.sayUntil) bubble(s === 'a' ? 130 : 870, GROUND - 196, f.say, darkScene(st?.theme)); });
  };
  const loop = (t) => {
    if (!cv.isConnected) return stop();
    if (charging) {
      const k = ((t - cStart) % 1600) / 800; power = k <= 1 ? k : 2 - k;
      const nd = $('#cgNeedle', view), pc = $('#cgPct', view), fl = $('#cgFill', view);
      if (nd) nd.style.left = (power * 100) + '%'; if (fl) fl.style.width = (power * 100) + '%'; if (pc) pc.textContent = Math.round(power * 100) + '%';
    }
    if (anim && !anim.done) {
      const sp = reduce() ? 4 : 1.15; let allDone = true;
      anim.shots.forEach((sh) => {
        if (sh.done) return;
        const el = (t - anim.start - sh.delay) / 1000 * sp;
        if (el < 0) { allDone = false; return; }
        if (el >= sh.endT) { sh.done = true; sh.cur = null; sh.boom = { ...sh.res, at: t, dmg: sh.dmg, kind: anim.kind }; if (sh.dmg) mood(anim.target, 'ouch', 900); }
        else {
          allDone = false;
          const p = sh.path.find((q) => q[2] >= el) || sh.path[sh.path.length - 1], i = sh.path.indexOf(p), q = sh.path[Math.max(0, i - 1)];
          sh.cur = [p[0], p[1]]; sh.vx = p[0] - q[0]; sh.vy = p[1] - q[1];
        }
      });
      if (allDone) { anim.done = true; anim.onEnd?.(); }
    }
    draw(t); raf = requestAnimationFrame(loop);
  };
  const playShot = (ls, onEnd) => {
    if (ls.timeout) { toast(ls.by === st.me ? L('หมดเวลา! ข้ามตาคุณ', 'Time up! Your turn was skipped') : L('อีกฝ่ายปาไม่ทัน', 'Opponent ran out of time'), 'info'); onEnd?.(); return; }
    const kind = ls.item === 'logo' || ls.item === 'bottle' || ls.item === 'stink' ? ls.item : 'carrot', big = ls.item === 'logo';
    const list = ls.shots?.length ? ls.shots : [{ power: ls.power, sim: ls.sim, dmg: ls.dmg }];
    // วาดเส้นทางตามสูตรเดียวกัน แต่จบที่จุดที่ฐานบอก (กันทศนิยมคลาดกันตรงขอบ)
    const shots = list.map((s, i) => { const r = s.sim, p = sim(ls.by, Number(s.power), Number(ls.wind), big).path.filter((q) => q[2] <= r.t); p.push([r.x, r.y, r.t]);
      return { path: p, endT: r.t, res: r, dmg: s.dmg, delay: i * 380 }; });
    const target = ls.by === 'a' ? 'b' : 'a';
    anim = { shots, start: performance.now(), kind, target, onEnd: () => {
      const hit = list.some((s) => s.dmg > 0);
      // คำพูด + สีหน้า: คนโดนพูดก่อน แล้วคนปาตอบ
      if (hit) { say(target, 'ouch'); mood(target, 'ouch', 1000); say(ls.by, 'hit', 450); mood(ls.by, 'happy', 900, 450); }
      else { say(target, 'dodge'); mood(target, 'dodge', 800); say(ls.by, 'miss', 450); mood(ls.by, 'sad', 1100, 450); }
      setTimeout(() => onEnd?.(), reduce() ? 200 : 900);
    } };
    if (ls.heal) toast(L('💚 เติมพลัง +25', '💚 Healed +25'), 'ok');
  };

  const hud = () => {
    const s = st, bar = (side) => { const p = s[side], hp = s['hp_' + side];
      return `<div class="cg-hp ${side} ${s.turn === side && s.status === 'live' ? 'turn' : ''}">${avatar(p.avatar, p.name, 34)}<div class="grow"><b>${esc(p.nick || p.name)}</b>
        <span class="cg-hpbar"><i style="width:${hp}%;background:${hp > 50 ? '#22c55e' : hp > 25 ? '#f59e0b' : '#ef4444'}"></i></span><small>${hp}/100</small></div></div>`; };
    const pop = lastWind !== null && lastWind !== s.wind; lastWind = s.wind;
    $('#cgHud', view).innerHTML = bar('a') + `<div class="cg-mid ${darkScene(s.theme) ? 'dark' : ''}"><div class="${pop ? 'cg-pop-in' : ''}">${windBadge(s.wind)}</div>
        <div class="cg-turn">${s.status !== 'live' ? '' : s.turn === s.me ? L('ตาคุณ!', 'Your turn!') : L('ตาอีกฝ่าย', "Opponent's turn")}<b id="cgClock">${s.status === 'live' ? s.turn_left : ''}</b></div></div>` + bar('b');
    const mine = s['items_' + s.me] || [];
    const myTurn = s.status === 'live' && s.turn === s.me && !(anim && !anim.done) && !busy;
    const keys = mine.some((k) => k === 'power' || k === 'stink') ? ['double', 'power', 'stink', 'heal'] : ['double', 'logo', 'bottle', 'heal'];
    const lm = s['last_' + s.me];
    const gauge = `<div class="cg-gauge"><div class="cg-gtrack"><i class="cg-gfill" id="cgFill"></i>
        ${Array.from({ length: 11 }, (_, i) => `<span class="cg-tick ${i % 5 === 0 || i === 10 ? 'big' : ''}" style="left:${i * 10}%">${[0, 5, 10].includes(i) ? `<em>${i * 10}</em>` : ''}</span>`).join('')}
        ${[25, 75].map((v) => `<span class="cg-tick mid" style="left:${v}%"><em>${v}</em></span>`).join('')}
        ${lm ? `<span class="cg-glast" style="left:${lm.power * 100}%" title="${L('ครั้งที่แล้ว', 'Last throw')}">▼</span>` : ''}<span class="cg-gneedle" id="cgNeedle" style="left:0"></span></div>
      <div class="cg-gread"><b id="cgPct">0%</b>${lm ? `<span class="cg-glast-tx">▼ ${L('ครั้งที่แล้ว', 'Last')} ${Math.round(lm.power * 100)}% · <i class="r-${esc(lm.res)}">${esc(RES()[lm.res] || '')}</i></span>` : `<span class="muted">${L('กดค้างที่ปุ่มปา แล้วปล่อยตอนเข็มอยู่ตรงแรงที่ต้องการ', 'Hold Throw, release at the power you want')}</span>`}</div></div>`;
    $('#cgCtrl', view).innerHTML = gauge + `<div class="cg-items">${keys.map((k) => { const [ic, nm, ds] = ITEMS()[k];
        return `<button class="cg-item ${item === k ? 'on' : ''}" data-item="${k}" ${mine.includes(k) && myTurn ? '' : 'disabled'} title="${esc(nm + ' — ' + ds)}">
        <span>${ic}</span><small>${esc(nm)}</small></button>`; }).join('')}</div>
      <button class="cg-throw" id="cgThrow" ${myTurn ? '' : 'disabled'}>${item ? ITEMS()[item][0] : '🥕'} ${myTurn ? L('กดค้างแล้วปล่อยเพื่อปา!', 'Hold & release to throw!') : L('รออีกฝ่าย…', 'Waiting…')}</button>`;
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
    if (win) { mood(st.me, 'happy', 2500); say(st.me, 'hit'); }
    if (win && !reduce()) import('../core/fx.js').then((f) => f.confetti({ count: 100 })).catch(() => {});
  };
  const apply = (s) => {
    const first = !st; st = s;
    if (first) {
      imgs = { a: bunnyImg(s.a), b: bunnyImg(s.b), ao: bunnyImg(s.a, { sleep: true }), bo: bunnyImg(s.b, { sleep: true }) };
      toast(`🎬 ${L('ฉาก', 'Scene')}: ${THEMES()[s.theme] || ''}`, 'info');
    }
    if (s.last_shot && s.seq !== lastSeq && !first) {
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
      apply(r.data);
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
