// js/views/carrot.js — มินิเกม "กระต่ายปาแครอท" (#0102 · แนว Cat vs Dog)
// #/carrot = ล็อบบี้ (คนออนไลน์ · ท้า · คำท้าที่รอ · อันดับ · ประวัติคู่ใครคู่มัน) · #/carrot/<id> = ในเกม
// ฐานคำนวณผลทุกตา (api.cg_throw → sbc.cg_sim) · หน้านี้แค่วาดตามผล (sim() สูตรเดียวกัน ใช้วาดเส้นทาง แล้วจบที่จุดที่ฐานบอก)
// #0107: กระต่าย = แบบเดียวกับน้องคู่แชท (bunnySvg) ผ้าพันคอสีแผนก + ชุดลงสนาม (ปลดตามน้องคู่แชทคู่ไหนก็ได้)
//        มือถือ: เต็มจอแนวนอน (Android ล็อกจอได้ · iPhone = หมุนสนามให้เองถ้าถือแนวตั้ง) · PC แบบเดิม
// #0112: ฉากสุ่ม 10 แบบ (carrot_scene.js) · ไอเทมใหม่ (ดับเบิ้ล 2 ลูก · โลโก้ยักษ์ · ขวดแล็บ · เติมพลัง) · ป้ายลมลูกศร
//        คำพูด/สีหน้า (ปาโดน · ปาพลาด · โดนปา · หลบได้) · ท้าแทรกคนที่มีคำท้าค้างไม่ได้ · อันดับคะแนน/ชนะรวม · ประวัติรายคู่
import { rpc } from '../core/api.js';
import { loadScreen } from '../core/gameshell.js';
import { gameChat } from '../core/gamechat.js';
import { S } from '../core/state.js';
import { L, esc, icon, avatar, num, ago, report, empty, toast, confirmBox, modal, $, $$ } from '../core/ui.js';
import { go } from '../core/router.js';
import { getGameOrigin, returnFromGame } from '../core/game_return.js';
import { openRoomSettingsModal } from '../core/roomcfg.js';
import { openInviteFriendsModal } from '../core/gameinvite.js';
import { showGameBucksReward } from '../core/bucks.js';
import { bunnySvg, SLOTS, slotName, itemsOf, itemName, setOf } from '../core/bunny.js';
import { drawScene, darkScene, THEMES } from './carrot_scene.js';
import { trigger4D, play4DSfx } from '../core/fx4d.js';

const H = 520, GROUND = 452;
// ── ขนาดสนาม (#0125) · ต้องตรงกับ sbc.cg_sim ──
// สนามกว้างขึ้น = ปาไกลขึ้น จึงคูณความเร็วด้วย √(อัตราส่วนระยะ) → เต็มแรงยังถึงพอดี ๆ เหมือนสนามปกติ
export const FIELDS = [
  { w: 1000, ax: 110, bx: 890, w0: 482, w1: 518, wh: 190, vk: 1.00, wa: 26 },
  { w: 1400, ax: 130, bx: 1270, w0: 670, w1: 730, wh: 250, vk: 1.21, wa: 21 },
  { w: 1800, ax: 150, bx: 1650, w0: 860, w1: 940, wh: 320, vk: 1.39, wa: 17 },
];
export const fieldOf = (size) => FIELDS[Math.min(2, Math.max(0, Number(size) || 0))];
export const FIELD_NAMES = () => [L('สนามปกติ', 'Normal field'), L('สนามกลาง', 'Medium field'), L('สนามใหญ่', 'Big field')];
const W = FIELDS[0].w;   // ค่าอ้างอิงเดิม (สนามปกติ)
const reduce = () => document.documentElement.dataset.motion === 'reduce';
const DEPT_COLORS = ['#14b8a6', '#ff7a1a', '#6366f1', '#e11d48', '#0ea5e9', '#a855f7', '#22c55e', '#f59e0b', '#ec4899', '#64748b'];
const deptColor = (p) => DEPT_COLORS[Math.abs([...String(p?.dept_code || p?.dept_id || 'x')].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % DEPT_COLORS.length];
// ไอเทม (power/stink = ชุดเก่า ยังแสดงได้ถ้าเกมเก่าค้าง) · [ไอคอน, ชื่อ, คำอธิบาย, ป้ายดาเมจ ตัว/หัว]
const ITEMS = () => ({
  double: ['🥕🥕', L('ดับเบิ้ล', 'Double'), L('ปา 2 ลูก (ตัว 12 / หัว 22 ต่อลูก)', '2 carrots (12 body / 22 head each)'), '12/22×2'],
  logo: ['🔷', L('โลโก้ยักษ์', 'Giant logo'), L('ลูกใหญ่ โดนง่าย (ตัว 22 / หัว 35)', 'Big hitbox (22 body / 35 head)'), '22/35'],
  bottle: ['🧪', L('ขวดแล็บ', 'Lab bottle'), L('แรงพิเศษ (ตัว 22 / หัว 34)', 'High damage (22 body / 34 head)'), '22/34'],
  heal: ['💚', L('เติมพลัง', 'Heal'), L('ฟื้น +25 HP แล้วปาปกติ (12/22)', '+25 HP then throw (12/22)'), '+25HP'],
  fire: ['🔥', L('ลูกไฟ', 'Fireball'), L('เร็วขึ้น · ลมมีผล 40% (ตัว 26 / หัว 40)', 'Faster · 40% wind (26 body / 40 head)'), '26/40'],
  power: ['💪', L('ปาแรง', 'Power'), 'ตัว 22 / หัว 35', '22/35'], stink: ['🤢', L('แครอทเน่า', 'Rotten'), 'ตัว 22 / หัว 34', '22/34'],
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

// ── ฟิสิกส์ (ต้องตรงกับ sbc.cg_sim ใน 067_carrot_rebalance.sql) · ลม×แรงปาช่วง 15%–90% ──
export function sim(side, power, wind, big = false, size = 0, fire = false) {
  const F = fieldOf(size);
  const d = side === 'a' ? 1 : -1, tx = side === 'a' ? F.bx : F.ax, ang = 52 * Math.PI / 180, dt = 1 / 120, e = big ? 14 : 0;
  const wk = fire ? 0.4 : 1.0;
  const pw = Math.min(1, Math.max(0, power || 0)), v = (580 + 600 * pw) * F.vk * (fire ? 1.25 : 1.0);
  let x = side === 'a' ? F.ax : F.bx, y = 120, vx = v * Math.cos(ang) * d, vy = v * Math.sin(ang), t = 0;
  const path = [];
  while (t < 6) {
    vx += wind * F.wa * wk * dt; vy -= 980 * dt; x += vx * dt; y += vy * dt; t += dt;
    path.push([x, y, t]);
    if (x >= F.w0 - e && x <= F.w1 + e && y <= F.wh + e) return { hit: 'wall', x, y, t, path };
    if (Math.abs(x - tx) <= 32 + e && y >= 115 && y <= 178 + e) return { hit: 'head', x, y, t, path };
    if (Math.abs(x - tx) <= 38 + e && y >= 0 && y < 115) return { hit: 'body', x, y, t, path };
    if (y < 0) return { hit: 'ground', x, y: 0, t, path };
    if (x < -40 || x > F.w + 40) return { hit: 'out', x, y, t, path };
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

// ออกจากเกมหรือจบเกม = กลับตามต้นทาง (ในบ้านกลับบ้านเดิม · นอกบ้านกลับ Game Center · #0259)
export const cgFrom = (h) => { try { sessionStorage.setItem('cg_from', h); } catch { /* */ } };
const cgBack = () => {
  const o = getGameOrigin();
  return o.type === 'myroom' && o.owner ? 'myroom/' + encodeURIComponent(o.owner) : 'games';
};

export default async function carrot(view, gameId, subId) {
  if (gameId === 'train') return practice(view);
  if (gameId === 'wait' && subId) return openWaitRoom(view, Number(subId));
  if (gameId) return game(view, Number(gameId));
  return lobby(view);
}

// ── ห้องรอสาธารณะสำหรับกระต่ายปาแครอท (สร้างจากตารางห้องรวมใน Game Center · #0248) ──
async function openWaitRoom(view, roomId) {
  view.innerHTML = `<div class="page gc3d-page" style="max-width:680px">
    <div class="card pad gc3d-cab" id="cgWaitBox"><div class="skel" style="height:220px"></div></div>
  </div>`;
  let timer = null;
  const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
  const szName = (s) => s === 1 ? L('สนามกลาง 🔥', 'Medium 🔥') : s === 2 ? L('สนามใหญ่ 🔥', 'Large 🔥') : L('สนามปกติ', 'Normal');

  const poll = async () => {
    if (!view.isConnected) return stop();
    const r = await rpc('cg_room_state', { p_room_id: roomId }, { fresh: true });
    if (!view.isConnected) return stop();
    if (!r.ok) {
      stop();
      toast(L('ห้องรอถูกยุบหรือหมดเวลาแล้ว', 'Waiting room closed or expired'), 'bad');
      return go('games');
    }
    const d = r.data;
    if (d.status === 'live' && d.game_id) {
      stop();
      toast(L('🥕 มีคู่แข่งเข้าร่วมแล้ว! กำลังเข้าสนาม…', '🥕 Challenger joined! Starting match…'), 'ok');
      return go('carrot/' + d.game_id);
    }
    const box = $('#cgWaitBox', view);
    if (!box) return;
    box.innerHTML = `
      <div class="row" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px">
        <span class="sp-live-pill"><i class="sp-live-dot"></i> 🥕 ${L('ห้องรอกระต่ายปาแครอท 1v1', 'Bunny Carrot 1v1 Waiting Room')}</span>
        <div class="row" style="gap:6px">
          ${d.is_host ? `<button type="button" class="btn3d sm primary" id="cgWaitCfg">⚙️ ${L('ตั้งค่าห้อง', 'Settings')}</button>` : ''}
          <button type="button" class="btn3d sm glass" id="cgWaitQuit">✕ ${L('ยุบห้อง / ออก', 'Close Room')}</button>
        </div>
      </div>
      <div class="t-center" style="padding:10px 0 14px">
        <h2 style="margin:0 0 6px">${esc(d.title)}</h2>
        <div class="row wrap" style="justify-content:center;gap:8px;margin-bottom:14px">
          <span class="gb-code" style="font-size:1.15rem;padding:6px 14px">#${esc(d.code)}</span>
          <span class="tag accent">${szName(d.size)}</span>
          ${d.locked ? `<span class="gb-lock">🔒 ${L('ล็อกรหัส', 'PIN')}${d.pin ? ': ' + esc(d.pin) : ''}</span>` : `<span class="gb-open">🌐 ${L('ห้องสาธารณะ', 'Public')}</span>`}
        </div>
        <div class="row wrap" style="justify-content:center;gap:14px;margin:14px 0">
          <div class="card pad" style="min-width:160px;background:var(--bg)">
            ${avatar(d.host?.avatar, d.host?.name || 'Host', 52)}
            <div style="margin-top:6px"><b>${esc(d.host?.name || 'Host')}</b><br><span class="tag ok">👑 Host</span></div>
          </div>
          <div style="align-self:center;font-weight:900;font-size:1.2rem;color:var(--brand)">VS</div>
          <div class="card pad" style="min-width:160px;background:var(--bg);border-style:dashed">
            <div style="font-size:2rem;line-height:52px">⏳</div>
            <div style="margin-top:6px"><b>${L('รอคู่แข่ง…', 'Waiting…')}</b><br><small class="muted">${L('แสดงในตาราง Game Center แล้ว', 'Visible in Game Center')}</small></div>
          </div>
        </div>
        <div class="row wrap" style="justify-content:center;gap:8px;margin-top:12px">
          <button type="button" class="btn3d sm primary" id="cgWaitInv" data-code="${esc(d.code)}">📩 ${L('ชวนเพื่อนออนไลน์', 'Invite Friends')}</button>
          <button type="button" class="btn3d sm glass" id="cgCopyCode" data-code="${esc(d.code)}">📋 ${L('คัดลอกรหัสห้อง', 'Copy Code')}</button>
          <a class="btn3d sm glass" href="#/games">← ${L('กลับ Game Center', 'Back to Game Center')}</a>
        </div>
      </div>`;
  };

  view.addEventListener('click', async (e) => {
    const cp = e.target.closest('#cgCopyCode');
    if (cp) {
      try { await navigator.clipboard.writeText(cp.dataset.code); toast(L('คัดลอกรหัสห้อง #' + cp.dataset.code + ' แล้ว!', 'Copied room code #' + cp.dataset.code)); } catch {}
      return;
    }
    const invBtn = e.target.closest('#cgWaitInv');
    if (invBtn) {
      return openInviteFriendsModal('carrot', roomId, invBtn.dataset.code || '');
    }
    if (e.target.closest('#cgWaitCfg')) {
      return openRoomSettingsModal('carrot', roomId, () => poll());
    }
    if (e.target.closest('#cgWaitQuit')) {
      stop();
      await rpc('cg_room_quit', { p_room_id: roomId });
      toast(L('ยุบห้องรอแล้ว', 'Room dissolved'));
      returnFromGame();
    }
  });

  await poll();
  timer = setInterval(poll, 1600);
  return stop;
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
  let invSize = pracCfg().size;   // สนามที่จะใช้ตอนท้าคนอื่น (#0125)
  view.innerHTML = `<div class="page cg-page gc3d-page" style="max-width:1040px">
    <section class="gc3d-hero g3d-hero-carrot">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-aurora" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in" style="max-width:100%">
        <div class="gc3d-hero-top">
          <span class="sp-live-pill"><i class="sp-live-dot"></i> 🥕 BUNNY CARROT TOSS · 3D ARENA</span>
          <div class="row wrap" style="gap:8px">
            <a class="btn3d sm orange" href="#/carrot/train">🤖 ${L('ซ้อมกับบอท', 'Practice')}</a>
            <button class="btn3d sm glass" id="gpAll">🎮 ${L('เกมทั้งหมด', 'All games')}</button>
            <a class="btn3d sm glass" href="#/games">← ${L('Game Center', 'Game Center')}</a>
          </div>
        </div>
        <div class="row wrap between" style="gap:16px;align-items:center">
          <div class="grow" style="min-width:240px">
            <h2 class="gc3d-title">🥕 ${L('กระต่ายปาแครอท', 'Bunny Carrot Toss')}</h2>
            <p class="gc3d-sub" style="margin-bottom:0">${L('วัดลม วัดแรง ปาแครอทสู้เพื่อนสด 1v1 · 3 ขนาดสนาม · 10 ฉากสุ่ม · 5 ไอเทมสุดป่วน',
              'Read the wind, duel live 1v1 · 3 field sizes · 10 random scenes · 5 tactical items')}</p>
          </div>
          <div class="g3d-hero-ic" aria-hidden="true">🥕🐰</div>
        </div>
      </div>
    </section>
    <div id="cgBody"><div class="card pad gc3d-cab"><div class="skel" style="height:200px"></div></div></div></div>`;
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
    : `${p.lobby ? `<span class="tag accent">${L('อยู่หน้าเกม', 'In lobby')}</span>` : ''}<button class="btn3d sm orange" data-inv="${esc(p.emp_id)}" ${d.outgoing ? 'disabled' : ''}>🥕 ${L('ท้าเลย', 'Challenge')}</button>`;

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
    if (d.game) { stop(); cgFrom('#/home'); go('carrot/' + d.game); return; }
    const me = d.me;
    body.innerHTML = `
      <div class="card pad cg-me gc3d-cab"><button class="cg-mybun" data-ward title="${L('ชุดลงสนาม', 'Game outfit')}">${bunnyOf(me, 56)}<span>👗</span></button>
        <div class="grow"><b>${esc(me.name)}</b><small class="muted">${esc(L(me.dept_th || '', me.dept_en || me.dept_th || ''))}</small>
          <button class="btn3d sm glass cg-wbtn" data-ward style="margin-top:6px">👗 ${L('ชุดลงสนาม', 'Game outfit')}</button></div>
        <div class="cg-stat g3d-stat"><b>${num(me.wins || 0)}</b><small>${L('ชนะ', 'Wins')}</small></div>
        <div class="cg-stat g3d-stat"><b>${num(me.losses || 0)}</b><small>${L('แพ้', 'Losses')}</small></div>
        <div class="cg-stat g3d-stat"><b>${num(me.score || 0)}</b><small>${L('คะแนน', 'Score')}</small></div></div>
      <div class="cg-menu cg3d-menu">
        <button class="cg-mtile cg3d-tile" data-ward><span class="cg-mic">👗</span><b>${L('แต่งตัวละคร', 'Dress up')}</b><small>${L('ชุดลงสนาม ผ้าพันคอสีแผนก', 'Outfit & dept scarf')}</small></button>
        <button class="cg-mtile cg3d-tile" data-go="pick"><span class="cg-mic">🏟</span><b>${L('เลือกด่าน', 'Pick a field')}</b><small>${FIELD_NAMES()[invSize]}</small></button>
        <button class="cg-mtile cg3d-tile" data-go="players"><span class="cg-mic">🥕</span><b>${L('ท้าเพื่อน', 'Challenge a friend')}</b><small>${L(`ออนไลน์ ${d.players.length} คน`, `${d.players.length} online`)}</small></button>
        <a class="cg-mtile cg3d-tile" href="#/carrot/train"><span class="cg-mic">🤖</span><b>${L('ซ้อมกับบอท', 'Practice')}</b><small>${L('ไม่นับสถิติ เล่นคนเดียวได้', 'Solo · not recorded')}</small></a>
      </div>
      ${d.incoming.length ? `<div class="card pad cg-inc gc3d-cab">${d.incoming.map((i) => `<div class="cg-inv">${avatar(i.from.avatar, i.from.name, 40)}
          <div class="grow"><b>${esc(i.from.name)}</b> ${L('ท้าคุณปาแครอท!', 'challenges you!')}<small class="muted">${FIELD_NAMES()[i.size || 0]} · ${L(`หมดเวลาใน ${i.left} วิ`, `${i.left}s left`)}</small></div>
          <button class="btn3d sm glass" data-dec="${i.id}">${L('ไม่รับ', 'Decline')}</button><button class="btn3d sm orange" data-acc="${i.id}">⚡ ${L('รับคำท้า', 'Accept')}</button></div>`).join('')}</div>` : ''}
      <div class="card pad cg-pick gc3d-cab"><b>🏟 ${L('เลือกด่าน (สนามที่จะใช้ตอนท้า)', 'Pick a field for your challenges')}</b>
        <div class="chips-row">${[0, 1, 2].map((i) => `<button class="chip ${invSize === i ? 'on' : ''}" data-fs="${i}">${FIELD_NAMES()[i]}</button>`).join('')}</div>
        <small class="muted">${L('สนามกลาง/ใหญ่: ปาไกลขึ้น ลมแรงขึ้น และมีไอเทม 🔥 ลูกไฟ · คนที่ถูกท้าจะเห็นสนามก่อนกดรับ', 'Medium/Big: longer throws, stronger wind, plus the 🔥 fireball item · the other player sees the field before accepting')}</small></div>
      <div class="card pad cg-how gc3d-cab"><b>${L('วิธีเล่น', 'How to play')}</b> · ${L('กดค้างที่ปุ่มปาหรือที่ตัวกระต่าย แล้วปล่อยตอนเข็มได้แรงที่ต้องการ (จะลากขึ้น-ลงปรับเองก็ได้) · ดูลูกศรลมด้านบน · โดนหัวแรงกว่าโดนตัว · ไอเทมใช้ได้อย่างละครั้ง: 🥕🥕 ดับเบิ้ล 2 ลูก · 🔷 โลโก้ยักษ์ · 🧪 ขวดแล็บ · 💚 เติมพลัง · ฉากสุ่มทุกเกม',
        'Hold the throw button or your bunny and release at the power you want (or drag up/down to set it) · watch the wind arrow · head hits hurt more · items once each: 🥕🥕 double · 🔷 giant logo · 🧪 lab bottle · 💚 heal · random scene every game')}</div>
      <div class="tabs" id="cgTabs"><button data-t="players" class="${tab === 'players' ? 'on' : ''}">${L('ผู้เล่นออนไลน์', 'Online players')} (${d.players.length})</button>
        <button data-t="board" class="${tab === 'board' ? 'on' : ''}">${L('อันดับ', 'Leaderboard')}</button>
        <button data-t="hist" class="${tab === 'hist' ? 'on' : ''}">${L('ประวัติแพ้/ชนะ', 'Win/loss history')}</button></div>
      ${tab === 'players' ? playersHtml(d) : tab === 'board' ? boardHtml() : histHtml()}
      ${rewardNote()}`;
    // รอผู้เล่น 3D VS Stage
    const ov = $('#cgWait', document);
    if (d.outgoing) {
      const o = d.outgoing;
      const html = `<div class="cg-wait-box w3d-card w3d-vs-box">
        <div class="w3d-bg-grid" aria-hidden="true"></div>
        <span class="sp-live-pill" style="margin:0 auto"><i class="sp-live-dot"></i> 🥕 ${FIELD_NAMES()[o.size || invSize || 0]}</span>
        <h3 style="margin:8px 0 4px">${L('Waiting player join with me…', 'Waiting player join with me…')}</h3>
        <div class="w3d-vs">
          <div class="w3d-slot joined" style="--sc:#00c3b3">
            ${bunnyOf(me, 62)}
            <b class="ellipsis">${esc(me.name)}</b>
            <span class="w3d-st">✅ READY</span>
          </div>
          <div class="w3d-vs-mid"><span>VS</span><small id="cgWl">${o.left}s</small></div>
          <div class="w3d-slot empty">
            <div class="w3d-wait-bun">${bunnyOf(o.to, 62)}<span class="w3d-spin-ring"></span></div>
            <b class="ellipsis">${esc(o.to.name)}</b>
            <span class="w3d-st">⏳ ${L('รอตอบรับ…', 'Waiting…')}</span>
          </div>
        </div>
        <button class="btn3d glass" data-cancel="${o.id}" style="margin-top:6px">✕ ${L('ยกเลิกคำท้า', 'Cancel Challenge')}</button></div>`;
      if (!ov) { const x = document.createElement('div'); x.id = 'cgWait'; x.className = 'cg-wait'; x.innerHTML = html; view.appendChild(x); }
      else ov.innerHTML = html;
      clearInterval(waitT); let left = o.left; waitT = setInterval(() => { left = Math.max(0, left - 1); const e = $('#cgWl', document); if (e) e.textContent = left + 's'; }, 1000);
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
    if (data.accepted) { stop(); cgFrom('#/home'); go('carrot/' + data.accepted); return; }
    paint();
  };
  view.addEventListener('click', async (e) => {
    if (e.target.closest('[data-ward]')) return wardrobe(data.me, load);
    // ⚠ ห้ามตั้งชื่อตัวแปรนี้ว่า go — จะทับ go() ที่ import มาจาก router
    //   แล้วบรรทัดที่พาเข้าเกมหลังรับคำท้าจะพังทั้งหมด (บั๊กของ #0137 ที่แก้ใน #0151)
    const tile = e.target.closest('[data-go]');
    if (tile) {
      const k = tile.dataset.go;
      if (k === 'players' && tab !== 'players') { tab = 'players'; paint(); }
      (k === 'pick' ? $('.cg-pick', view) : $('#cgTabs', view))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (e.target.closest('#gpAll')) return import('../core/gamepick.js').then((m) => m.pickGame()).then((k) => { if (k === 'carrot_train') go('carrot/train'); if (k === 'golf') go('golf'); });
    const t = e.target.closest('[data-t]');
    if (t) { tab = t.dataset.t; paint(); if (tab === 'board') loadBoard(); if (tab === 'hist') loadHist(); return; }
    const by = e.target.closest('[data-by]'); if (by) { boardBy = by.dataset.by; paint(); return loadBoard(); }
    const hh = e.target.closest('[data-h2h]'); if (hh && !hh.disabled) return h2h(hh.dataset.h2h, data?.me);
    const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; return paint(); }
    const inv = e.target.closest('[data-inv]');
    const fs = e.target.closest('[data-fs]');
    if (fs) { invSize = Number(fs.dataset.fs); pracSave({ ...pracCfg(), size: invSize }); load(); return; }
    if (inv) { inv.disabled = true; if (report(await rpc('cg_invite', { p_to: inv.dataset.inv, p_size: invSize }))) load(); else { inv.disabled = false; load(); } return; }
    const c = e.target.closest('[data-cancel]'); if (c) { await rpc('cg_invite_cancel', { p_id: Number(c.dataset.cancel) }); $('#cgWait', document)?.remove(); return load(); }
    const a = e.target.closest('[data-acc]'), dc = e.target.closest('[data-dec]');
    if (a || dc) {
      const r = await rpc('cg_invite_answer', { p_id: Number((a || dc).dataset.acc || (a || dc).dataset.dec), p_accept: !!a });
      if (!report(r)) return load();
      if (r.data.accepted) { stop(); cgFrom('#/home'); go('carrot/' + r.data.game); } else load();
    }
  });
  await loadRw();
  await load();
  timer = setInterval(load, 3000);
  return () => { stop(); $('#cgWait', document)?.remove(); };
}

// ═════════════════ ในเกม ═════════════════
async function game(view, id, eng) {
  const FD0 = { ...fieldOf(eng?.size || 0), size: Number(eng?.size) || 0 };
  // #H6: โหลดจริง ไม่ใช่หลอกเดินหลอด — ดึงสถานะเกม + เตรียมรูปกระต่ายทั้งสองฝั่งไว้ก่อนเข้าสนาม
  let boot = null, preImgs = null;
  await loadScreen(view, L('กระต่ายปาแครอท', 'Bunny carrot toss'), '🥕', [
    [L('เชื่อมต่อสนาม', 'Connecting'), async () => { boot = eng ? eng.state() : await rpc('cg_state', { p_id: id }); }],
    [L('เตรียมตัวละคร', 'Loading characters'), async () => {
      const d = boot?.data; if (!d?.a || !d?.b) return;
      const g = { a: bunnyImg(d.a), b: bunnyImg(d.b), ao: bunnyImg(d.a, { sleep: true }), bo: bunnyImg(d.b, { sleep: true }) };
      // รอให้ SVG ถอดรหัสเสร็จจริง เฟรมแรกจะได้ไม่วาบ
      await Promise.all(Object.values(g).map((im) => im.decode?.().catch(() => {}) ?? Promise.resolve()));
      preImgs = g;
    }],
  ]);
  view.innerHTML = `<div class="page cg-page cg-game cg-full" id="cgGame">
    <div class="cg-top"><button class="btn sm ghost" id="cgExit">✕ ${L('ออก', 'Exit')}</button>${eng ? `<span class="cg-prac-tag">🤖 ${L('โหมดซ้อม · ไม่นับสถิติ', 'Practice · not recorded')}</span>` : ''}<span class="spacer"></span>
      ${eng ? `<button class="btn sm ghost" id="cgUndo">↺ ${L('ปาใหม่', 'Undo')}</button><button class="btn sm ghost" id="cgTrail">👁 ${L('เส้นทาง', 'Trails')}</button><button class="btn sm ghost" id="cgCfg">⚙ ${L('ตั้งค่า', 'Settings')}</button>` : ''}
      <button class="btn sm ghost" id="cgQuit">🏳️ ${L('ยอมแพ้', 'Forfeit')}</button></div>
    <div class="card cg-stage"><canvas id="cgC" width="${FD0.w}" height="${H}"></canvas><div class="cg-hud" id="cgHud"></div>
      <div class="cg-ring" id="cgRing"></div><div class="cg-drag" id="cgDrag" hidden></div>
      <div class="g-chat" id="cgChat"></div><div class="g-taunt" id="cgTaunt" hidden></div>
      <div class="cg-end" id="cgEnd" hidden></div></div>
    <div class="card pad cg-ctrl" id="cgCtrl"></div></div>`;
  const cv = $('#cgC', view), ctx = cv.getContext('2d'), root = $('#cgGame', view);
  // ── มือถือ: เต็มจอแนวนอน ──
  //   Android/Chrome: แตะ 1 ครั้ง → เต็มจอ + ล็อกแนวนอน (เบราว์เซอร์บังคับให้ต้องมีการแตะ)
  //   iPhone/เครื่องที่ล็อกไม่ได้: ถือแนวตั้ง = หมุนสนาม 90° ให้เอง (CSS) · หมุนเครื่องจริง = ใช้แนวนอนจริง
  const coarse = matchMedia('(pointer: coarse)').matches;
  const fit = () => { root.style.setProperty('--vw', innerWidth + 'px'); root.style.setProperty('--vh', innerHeight + 'px'); };
  if (coarse) { document.body.classList.add('cg-play'); fit(); }
  addEventListener('resize', () => { if (coarse) fit(); placeRing(); });
  // มือถือ: ต้องมี overlay เพราะเบราว์เซอร์บังคับให้มี user gesture ก่อนล็อกแนวนอน
  // คอม: ห้ามใช้ overlay คลุมจอ (บังสนามจนเล่นไม่ได้) ใช้ปุ่มเล็กบนแถบบนแทน
  if (coarse && document.fullscreenEnabled && screen.orientation?.lock) {
    const ov = document.createElement('button'); ov.className = 'cg-enter'; ov.type = 'button';
    ov.innerHTML = `<span class="cg-enter-box"><span class="cg-enter-ic">📱↻</span><b>${L('แตะเพื่อเข้าสนาม', 'Tap to enter the field')}</b><small>${L('เกมจะเต็มจอและหมุนเป็นแนวนอน', 'The game goes full screen in landscape')}</small></span>`;
    ov.addEventListener('click', async () => {
      ov.remove();
      try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); } catch { /* ใช้แนวนอนจำลองแทน */ }
      fit(); placeRing();
    });
    document.body.appendChild(ov);   // นอกสนามที่หมุน = อ่านตรงตอนยังถือแนวตั้ง
  } else if (document.fullscreenEnabled) {
    const fsb = document.createElement('button');
    fsb.className = 'btn sm ghost'; fsb.id = 'cgFs'; fsb.type = 'button';
    fsb.innerHTML = `⛶ ${L('เต็มจอ', 'Full screen')}`;
    fsb.addEventListener('click', async () => {
      if (document.fullscreenElement) { document.exitFullscreen?.().catch(() => {}); return; }
      try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { /* ไม่ได้ก็เล่นหน้าต่างปกติ */ }
      if (document.fullscreenElement) document.body.classList.add('cg-play');
      fit(); placeRing();
    });
    $('#cgQuit', view)?.before(fsb);
    document.addEventListener('fullscreenchange', function off() {
      if (!cv.isConnected) return document.removeEventListener('fullscreenchange', off);
      if (!document.fullscreenElement) document.body.classList.remove('cg-play');
      fit(); placeRing();
    });
  }
  // #0151 แชทในเกม: เฉพาะดวลกับคนจริง โหมดซ้อมกับบอทไม่ต้องมี
  let chat = null;
  let tauntT = 0;
  function showTaunt(body, who, kind) {
    const el = $('#cgTaunt', view); if (!el) return;
    el.hidden = false;
    el.className = 'g-taunt show' + (kind === 'sticker' ? ' st' : '');
    el.innerHTML = `<b>${esc(who)}</b><span>${esc(body)}</span>`;
    clearTimeout(tauntT);
    tauntT = setTimeout(() => { el.hidden = true; el.className = 'g-taunt'; }, kind === 'sticker' ? 1600 : 2200);
  }
  if (!eng && id) chat = gameChat($('#cgChat', view), { kind: 'cg', gid: Number(id), onTaunt: showTaunt });

  const leave = () => {
    chat?.stop();
    stop(); document.body.classList.remove('cg-play'); removeEventListener('resize', fit); document.querySelector('.cg-enter')?.remove();
    if (document.fullscreenElement) { try { screen.orientation.unlock?.(); } catch { /* */ } document.exitFullscreen?.().catch(() => {}); }
  };

  let st = null, imgs = {}, anim = null, item = null, charging = false, dragNowF = false, power = 0, cStart = 0, poll = null, busy = false, lastSeq = -1, raf = 0, clockT = 0, lastWind = null;
  let FD = FD0, trails = [], showTrail = false;   // FD = ขนาดสนามจริงจาก state · trails = เส้นทางที่ปาไปแล้ว (โหมดซ้อม)
  // สีหน้า/ท่าทาง + คำพูด ต่อฝั่ง: { mood: 'ouch'|'happy'|'sad'|'dodge', until, say, sayUntil }
  const fx = { a: {}, b: {} };
  const say = (side, kind, delay = 0) => { const t0 = performance.now() + delay; fx[side] = { ...fx[side], say: pick(LINES()[kind]), sayAt: t0, sayUntil: t0 + 1700 }; };
  const mood = (side, m, ms = 1100, delay = 0) => { const t0 = performance.now() + delay; fx[side] = { ...fx[side], mood: m, moodAt: t0, moodUntil: t0 + ms }; };

  const toScr = (x, y) => [x, GROUND - y];
  // แปลงพิกัดสนาม → พิกัดบนจอจริง (canvas ถูก CSS ย่อให้พอดีจอ สนามใหญ่ตัวจะเล็กลงเอง)
  const scrPos = (fx, fy) => {
    const b = cv.getBoundingClientRect();
    return { x: b.left + fx / cv.width * b.width, y: b.top + fy / cv.height * b.height,
             k: b.width / cv.width };
  };
  const myX = () => (st && st.me === 'b' ? FD.bx : FD.ax);
  // วาดหลอดแรงจากค่า power ปัจจุบัน (hud() วาดใหม่เมื่อไหร่ก็เรียกซ้ำได้)
  const dragNow = () => dragNowF;
  const paintPow = () => {
    const nd = $('#cgNeedle', view), fl = $('#cgFill', view), pc = $('#cgPct', view);
    if (nd) nd.style.left = (power * 100) + '%';
    if (fl) fl.style.width = (power * 100) + '%';
    if (pc) pc.textContent = Math.round(power * 100) + '%';
  };   // me เป็นฝั่ง 'a' หรือ 'b' ไม่ใช่รหัสพนักงาน
  function placeRing() {
    const ring = $('#cgRing', view); if (!ring || !st) return;
    const host = cv.parentElement.getBoundingClientRect();
    const p = scrPos(myX(), GROUND - 150);
    ring.style.left = (p.x - host.left) + 'px';
    ring.style.top = (p.y - host.top) + 'px';
  }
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
    drawScene(ctx, st?.theme ?? 0, t, st?.wind ?? 0, FD.w, H, GROUND, FD);
    windFx(ctx, t, st?.wind ?? 0, GROUND, FD.w);
    if (showTrail && trails.length) { ctx.save(); ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
      trails.forEach((tr) => { ctx.strokeStyle = tr.by === 'a' ? 'rgba(0,195,179,.5)' : 'rgba(255,122,26,.45)'; ctx.beginPath();
        tr.path.forEach((q, i) => { const [px, py] = toScr(q[0], q[1]); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.stroke(); });
      ctx.restore(); }
    // กระต่าย + สีหน้า
    ['a', 'b'].forEach((s) => {
      const x = s === 'a' ? FD.ax : FD.bx, f = fx[s], on = f.mood && t >= f.moodAt && t < f.moodUntil, m = on ? f.mood : null;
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
    ['a', 'b'].forEach((s) => { const f = fx[s]; if (f.say && t >= f.sayAt && t < f.sayUntil) bubble(s === 'a' ? FD.ax + 20 : FD.bx - 20, GROUND - 196, f.say, darkScene(st?.theme)); });
  };
  const loop = (t) => {
    if (!cv.isConnected) return stop();
    if (charging) {
      // ยังไม่ลาก = เข็มแกว่งไป-มาเองรอบละ 1.6 วินาที (แบบเดิม) · เริ่มลากเมื่อไหร่เข็มหยุด
      if (!dragNow()) { const k = ((t - cStart) % 1600) / 800; power = k <= 1 ? k : 2 - k; }
      placeRing(); paintPow();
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
    const kind = ['logo', 'bottle', 'stink', 'fire'].includes(ls.item) ? ls.item : 'carrot', big = ls.item === 'logo', fire = ls.item === 'fire';
    const list = ls.shots?.length ? ls.shots : [{ power: ls.power, sim: ls.sim, dmg: ls.dmg }];
    // วาดเส้นทางตามสูตรเดียวกัน แต่จบที่จุดที่ฐานบอก (กันทศนิยมคลาดกันตรงขอบ)
    const shots = list.map((s, i) => { const r = s.sim, p = sim(ls.by, Number(s.power), Number(ls.wind), big, FD.size, fire).path.filter((q) => q[2] <= r.t); p.push([r.x, r.y, r.t]);
      return { path: p, endT: r.t, res: r, dmg: s.dmg, delay: i * 380 }; });
    if (eng) { shots.forEach((sh) => trails.push({ by: ls.by, path: sh.path })); if (trails.length > 12) trails = trails.slice(-12); }
    const target = ls.by === 'a' ? 'b' : 'a';
    play4DSfx(ls.item === 'fire' || ls.item === 'double' || ls.item === 'logo' || ls.item === 'bottle' ? 'item' : 'throw');
    anim = { shots, start: performance.now(), kind, target, onEnd: () => {
      const hit = list.some((s) => s.dmg > 0);
      const isHead = list.some((s) => s.sim?.hit === 'head');
      if (isHead) trigger4D(view, 'headshot', { banner: '💥 HEADSHOT!!', tone: 'fx-red', color: '#ef4444', shake: 'lg', wave: true });
      else if (hit) trigger4D(view, 'hit', { banner: '🎯 HIT!', tone: 'fx-amber', color: '#f59e0b', shake: 'sm', wave: true });
      else play4DSfx('bounce');
      // คำพูด + สีหน้า: คนโดนพูดก่อน แล้วคนปาตอบ
      if (hit) { say(target, 'ouch'); mood(target, 'ouch', 1000); say(ls.by, 'hit', 450); mood(ls.by, 'happy', 900, 450); }
      else { say(target, 'dodge'); mood(target, 'dodge', 800); say(ls.by, 'miss', 450); mood(ls.by, 'sad', 1100, 450); }
      setTimeout(() => onEnd?.(), reduce() ? 200 : 900);
    } };
    if (ls.heal) {
      toast(L('💚 เติมพลัง +25', '💚 Healed +25'), 'ok');
      trigger4D(view, 'heal', { banner: '💚 HEAL +25!', tone: 'fx-mint', color: '#22c55e', wave: true });
    }
  };

  const hud = () => {
    const s = st, itMap = ITEMS();
    const bar = (side) => { const p = s[side], hp = s['hp_' + side], bag = s['items_' + side] || [];
      const pills = bag.map((k) => `<span title="${esc((itMap[k]?.[1] || k) + ' ' + (itMap[k]?.[3] || ''))}">${itMap[k]?.[0] || ''}</span>`).join('');
      return `<div class="cg-hp ${side} ${s.turn === side && s.status === 'live' ? 'turn' : ''}">${avatar(p.avatar, p.name, 34)}<div class="grow"><b>${esc(p.nick || p.name)}</b>
        <span class="cg-hpbar"><i style="width:${hp}%;background:${hp > 50 ? '#22c55e' : hp > 25 ? '#f59e0b' : '#ef4444'}"></i></span>
        <small>${hp}/100${pills ? ` <span class="cg-bag-mini">${pills}</span>` : ''}</small></div></div>`; };
    const pop = lastWind !== null && lastWind !== s.wind; lastWind = s.wind;
    $('#cgHud', view).innerHTML = bar('a') + `<div class="cg-mid ${darkScene(s.theme) ? 'dark' : ''}"><div class="${pop ? 'cg-pop-in' : ''}">${windBadge(s.wind)}</div>
        <div class="cg-turn">${s.status !== 'live' ? '' : s.turn === s.me ? L('ตาคุณ!', 'Your turn!') : L('ตาอีกฝ่าย', "Opponent's turn")}<b id="cgClock">${s.status === 'live' ? (s.turn_left ?? '') : ''}</b></div></div>` + bar('b');
    const mine = s['items_' + s.me] || [];
    if (item && !mine.includes(item)) item = null;
    const myTurn = s.status === 'live' && s.turn === s.me && !(anim && !anim.done) && !busy;
    const keys = mine.some((k) => k === 'power' || k === 'stink') ? ['double', 'power', 'stink', 'heal']
      : (s.size > 0 ? ['double', 'logo', 'bottle', 'heal', 'fire'] : ['double', 'logo', 'bottle', 'heal']);
    const lm = s['last_' + s.me];
    const gauge = `<div class="cg-gauge"><div class="cg-gtrack"><i class="cg-gfill" id="cgFill"></i>
        ${Array.from({ length: 11 }, (_, i) => `<span class="cg-tick ${i % 5 === 0 || i === 10 ? 'big' : ''}" style="left:${i * 10}%">${[0, 5, 10].includes(i) ? `<em>${i * 10}</em>` : ''}</span>`).join('')}
        ${[15, 25, 75, 90].map((v) => `<span class="cg-tick mid" style="left:${v}%"><em>${v}</em></span>`).join('')}
        ${lm ? `<span class="cg-glast" style="left:${lm.power * 100}%" title="${L('ครั้งที่แล้ว', 'Last throw')}">▼</span>` : ''}<span class="cg-gneedle" id="cgNeedle" style="left:${power * 100}%"></span></div>
      <div class="cg-gread"><b id="cgPct">${Math.round(power * 100)}%</b>${lm ? `<span class="cg-glast-tx">▼ ${L('ครั้งที่แล้ว', 'Last')} ${Math.round(lm.power * 100)}% · <i class="r-${esc(lm.res)}">${esc(RES()[lm.res] || '')}</i></span>` : `<span class="muted">${L('ปกติ 12/หัว 22 · กดค้างปล่อยเพื่อปา หรือกดค้างลากขึ้น-ลง', 'Normal 12/Head 22 · hold & release or drag up/down')}</span>`}</div></div>`;
    // #0158: ย้ายปุ่มไอเทมทั้งหมด (ครบทุกชิ้นไม่ตัด .slice(0,4)) มารวมในแถบเดียวกับหลอดปา พร้อมป้ายดาเมจ ตัว/หัว
    const itemStrip = `<div class="cg-bar-items">${keys.map((k) => { const [ic, nm, ds, dmg] = itMap[k];
      return `<button type="button" class="cg-ibtn ${item === k ? 'on' : ''}" data-item="${k}" ${mine.includes(k) && myTurn ? '' : 'disabled'} title="${esc(nm + ' — ' + ds)}">
        <span class="cg-ib-ic">${ic}</span><span class="cg-ib-tx"><b>${esc(nm)}</b><em>${esc(dmg || '')}</em></span></button>`; }).join('')}</div>`;
    $('#cgCtrl', view).innerHTML = gauge
      + `<div class="cg-act-row">${itemStrip}<button class="cg-throw" id="cgThrow" ${myTurn ? '' : 'disabled'}>${item ? itMap[item][0] : '🥕'} ${myTurn ? L('กดค้างปา!', 'Hold & throw!') : L('รออีกฝ่าย…', 'Waiting…')}</button></div>`;
    const ring = $('#cgRing', view); if (ring) { ring.innerHTML = ''; ring.hidden = true; }
    wireThrow();
  };
  const endScreen = () => {
    const win = st.winner === S.me.emp_id, box = $('#cgEnd', view);
    if (eng) { box.hidden = false; box.innerHTML = `<div class="cg-end-box"><div class="cg-end-ic">${win ? '🏆' : '🤖'}</div><h2>${win ? L('ชนะบอท!', 'You beat the bot!') : L('บอทชนะรอบนี้', 'The bot wins this one')}</h2>
      <p class="muted">${L('โหมดซ้อม ไม่นับสถิติ', 'Practice · not recorded')}</p>
      <div class="row" style="gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn primary" id="cgAgain">🤖 ${L('ซ้อมอีกครั้ง', 'Practise again')}</button>
        <button class="btn" id="cgCfg2">⚙ ${L('เปลี่ยนค่า', 'Change setup')}</button><button class="btn" id="cgExit2">✕ ${L('ออก', 'Exit')}</button></div></div>`;
      if (win && !reduce()) import('../core/fx.js').then((f) => f.confetti({ count: 70 })).catch(() => {});
      return; }
    box.hidden = false;
    box.innerHTML = `<div class="cg-end-box"><div class="cg-end-ic">${win ? '🏆' : '🥕'}</div><h2>${win ? L('คุณชนะ!', 'You win!') : L('แพ้ไปนิดเดียว', 'So close!')}</h2>
      <p class="muted">${st.reason === 'left' ? L('อีกฝ่ายออกจากเกม', 'Opponent left') : st.reason === 'forfeit' ? (win ? L('อีกฝ่ายยอมแพ้', 'Opponent forfeited') : L('คุณยอมแพ้', 'You forfeited')) : ''}</p>
      ${win && st.reward?.points ? `<p class="cg-end-pts">🪙 +${num(st.reward.points)} ${L('แต้มบริษัท!', 'company points!')}</p>` : ''}
      <div class="cg-re" id="cgRe"></div>
      <div class="row" style="gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn primary" id="cgAgain">${eng ? `🤖 ${L('ซ้อมอีกครั้ง', 'Practise again')}` : `🔁 ${L('ดวลอีกครั้ง', 'Try again')}`}</button>
        <button class="btn" id="cgExit2">✕ ${L('ออก', 'Exit')}</button></div></div>`;
    if (!eng) { watchRematch(); showGameBucksReward('carrot', id); }
    if (win) { mood(st.me, 'happy', 2500); say(st.me, 'hit'); }
    trigger4D(view, win ? 'win' : 'lose', { banner: win ? '🏆 VICTORY!' : '🥕 GOOD GAME!', tone: win ? 'fx-gold' : 'fx-blue', wave: win });
    if (win && !reduce()) import('../core/fx.js').then((f) => f.confetti({ count: 100 })).catch(() => {});
  };
  const apply = (s) => {
    const first = !st; st = s;
    if (first) {
      FD = { ...fieldOf(s.size), size: Number(s.size) || 0 }; if (cv.width !== FD.w) cv.width = FD.w;
      imgs = preImgs || { a: bunnyImg(s.a), b: bunnyImg(s.b), ao: bunnyImg(s.a, { sleep: true }), bo: bunnyImg(s.b, { sleep: true }) };
      preImgs = null;   // ใช้ชุดที่โหลดตอน loading ได้ครั้งเดียว (รอบถัดไปชุดอาจเปลี่ยน)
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
    const r = eng ? eng.state() : await rpc('cg_state', { p_id: id });
    if (!cv.isConnected) return;
    if (!r.ok) { toast(r.th || r.code, 'bad'); stop(); go('games'); return; }
    if (r.data.seq !== lastSeq || !st) apply(r.data);
    else { st.turn_left = r.data.turn_left; const c = $('#cgClock', view); if (c) c.textContent = r.data.turn_left; }
  };
  function wireThrow() {
    const b = $('#cgThrow', view); if (!b || b.disabled) return;
    // #0146: ได้ทั้งสองแบบในปุ่มเดียว ผู้เล่นเลือกเองโดยไม่ต้องตั้งค่าอะไร
    //   กดค้างเฉย ๆ ไม่ขยับ = เข็มแกว่งไป-มาเอง ปล่อยตอนเข็มอยู่ตรงแรงที่ต้องการ (แบบคลาสสิก)
    //   กดค้างแล้วลากขึ้น-ลง = ปรับแรงเองได้ละเอียด เข็มหยุดแกว่งทันทีที่เริ่มลาก
    let dragY = 0, dragging = false;
    const DRAGH = 170;                       // ลากขึ้นเท่านี้ = เต็มแรง
    const setPow = (v) => { power = Math.min(1, Math.max(0, v)); paintPow(); };
    const startC = (e) => {
      if (charging) return;
      charging = true; cStart = performance.now(); dragY = e.clientY ?? 0; dragging = false; dragNowF = false;
      setPow(0); b.classList.add('on');
      $('#cgDrag', view).hidden = false;
      e.preventDefault();
    };
    const moveC = (e) => {
      if (!charging) return;
      const dy = dragY - (e.clientY ?? 0);
      if (!dragging && Math.abs(dy) < 12) return;   // ขยับนิดเดียวยังไม่นับว่าลาก เข็มแกว่งต่อ
      dragging = true; dragNowF = true;             // เริ่มลากแล้ว เข็มหยุด ผู้เล่นคุมเอง
      setPow(dy / DRAGH);
      const d = $('#cgDrag', view);
      if (d) { const host = cv.parentElement.getBoundingClientRect();
        d.style.left = ((e.clientX ?? 0) - host.left) + 'px';
        d.style.top = ((e.clientY ?? 0) - host.top) + 'px';
        d.style.setProperty('--p', Math.round(power * 100) + '%'); }
      e.preventDefault();
    };
    const release = async (e) => {
      if (!charging) return; e?.preventDefault();
      charging = false; b.classList.remove('on');
      $('#cgDrag', view).hidden = true;
      if (power < 0.03) { setPow(0); return; }      // แตะเฉย ๆ ไม่นับเป็นการปา
      b.disabled = true;
      const pw = Math.round(power * 10000) / 10000;
      const r = eng ? await eng.throw(pw, item) : await rpc('cg_throw', { p_id: id, p_power: pw, p_item: item });
      item = null;
      if (!report(r)) { hud(); return; }
      apply(r.data);
    };

    // ลากได้ทั้งที่ตัวกระต่ายบนสนาม และที่ปุ่มด้านล่าง (บางคนถนัดคนละแบบ)
    const near = (e) => {
      const p = scrPos(myX(), GROUND - 95);
      return Math.hypot((e.clientX ?? 0) - p.x, (e.clientY ?? 0) - p.y) < 90 * Math.max(0.6, p.k);
    };
    const onCv = (e) => { if (!b.disabled && near(e)) startC(e); };
    cv.addEventListener('pointerdown', onCv);
    b.addEventListener('pointerdown', startC);
    addEventListener('pointermove', moveC);
    addEventListener('pointerup', release);
    b.addEventListener('pointerleave', (e) => { if (charging && e.buttons === 0) release(e); });
    b.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) startC(e); });
    b.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') release(e); });
  }
  function stop() { clearInterval(poll); clearInterval(clockT); clearInterval(reT); cancelAnimationFrame(raf); }
  // ── หลังจบเกม: ดวลอีกครั้ง (คำท้าคนเดิม) · อีกฝ่ายท้ากลับ = ปุ่มรับบนจอผล · รับแล้วเข้าเกมใหม่ทั้งคู่ ──
  let reT = 0, reOut = null;
  const oppOf = () => st[st.me === 'a' ? 'b' : 'a'];
  function watchRematch() {
    clearInterval(reT);
    const run = async () => {
      if (!cv.isConnected) return clearInterval(reT);
      const r = await rpc('cg_lobby'); if (!r.ok || !cv.isConnected) return;
      const d = r.data, opp = oppOf(), box = $('#cgRe', view); if (!box) return;
      const next = d.game && d.game !== id ? d.game : d.accepted && d.accepted !== id ? d.accepted : null;
      if (next) { clearInterval(reT); toast(L('🔁 เริ่มดวลรอบใหม่!', '🔁 New round!'), 'ok'); go('carrot/' + next); return; }
      const inc = (d.incoming || []).find((i) => i.from.emp_id === opp.emp_id);
      reOut = d.outgoing && d.outgoing.to?.emp_id === opp.emp_id ? d.outgoing : null;
      box.innerHTML = inc ? `<div class="cg-re-in">🥕 <b>${esc(opp.nick || opp.name)}</b> ${L('ท้าดวลอีกครั้ง!', 'wants a rematch!')}
          <button class="btn sm primary" data-reacc="${inc.id}">${L('รับคำท้า', 'Accept')}</button><button class="btn sm" data-redec="${inc.id}">${L('ไม่รับ', 'Decline')}</button></div>`
        : reOut ? `<div class="cg-re-wait"><span class="cg-spin">🥕</span> ${L(`รอ ${esc(opp.nick || opp.name)} ตอบ…`, `Waiting for ${esc(opp.nick || opp.name)}…`)} <small class="muted">${reOut.left}s</small>
          <button class="btn sm ghost" data-recan="${reOut.id}">${L('ยกเลิก', 'Cancel')}</button></div>`
        : d.declined && d.declined.emp_id === opp.emp_id ? `<p class="muted small">${L('อีกฝ่ายไม่รับคำท้า', 'They declined')}</p>` : '';
      const again = $('#cgAgain', view); if (again) again.hidden = !!(inc || reOut);
    };
    run(); reT = setInterval(run, 2500);
  }
  const exitGame = async (needConfirm) => {
    if (eng) { if (st?.status === 'live' && needConfirm
      && !(await confirmBox(L('ออกจากห้องซ้อม?', 'Leave practice?'), L('ห้องซ้อมไม่นับสถิติอยู่แล้ว ออกได้เลย', 'Nothing is recorded in practice'), L('ออก', 'Leave')))) return;
      go(cgBack()); return; }
    if (st?.status === 'live' && needConfirm) {
      if (!(await confirmBox(L('ออกจากเกม?', 'Leave the game?'), L('ออกตอนนี้ = ยอมแพ้ นับเป็นแพ้ในอันดับมินิเกม', 'Leaving now counts as a forfeit (a loss)'), L('ออก', 'Leave'), 'danger'))) return;
      await rpc('cg_forfeit', { p_id: id });
    }
    if (reOut) rpc('cg_invite_cancel', { p_id: reOut.id });
    go(cgBack());
  };

  view.addEventListener('click', async (e) => {
    const it = e.target.closest('[data-item]'); if (it && !it.disabled) { item = item === it.dataset.item ? null : it.dataset.item; hud(); return; }
    if (e.target.closest('#cgExit')) return exitGame(true);
    if (e.target.closest('#cgExit2')) return exitGame(false);
    if (e.target.closest('#cgUndo')) { if (eng?.undo()) { trails = trails.slice(0, -1); busy = false; anim = null; tick(); } else toast(L('ยังไม่มีตาให้ย้อน', 'Nothing to undo'), 'info'); return; }
    if (e.target.closest('#cgTrail')) { showTrail = !showTrail; toast(showTrail ? L('โชว์เส้นทางที่ปาไปแล้ว', 'Showing past trails') : L('ซ่อนเส้นทาง', 'Trails hidden'), 'info'); return; }
    if (e.target.closest('#cgCfg') || e.target.closest('#cgCfg2')) { go('carrot/train'); return; }
    if (e.target.closest('#cgQuit')) {
      if (st?.status !== 'live') return;
      if (eng) { if (await confirmBox(L('ยอมแพ้รอบซ้อม?', 'Forfeit this practice?'), L('ไม่นับสถิติ เริ่มใหม่ได้เลย', 'Nothing is recorded'), L('ยอมแพ้', 'Forfeit'), 'danger')) { eng.forfeit(); tick(); } return; }
      if (await confirmBox(L('ยอมแพ้เกมนี้?', 'Forfeit this game?'), L('นับเป็นแพ้ในอันดับมินิเกม · แล้วเลือกได้ว่าจะดวลอีกครั้งหรือออก', 'Counts as a loss · then choose Try again or Exit'), L('ยอมแพ้', 'Forfeit'), 'danger')) { await rpc('cg_forfeit', { p_id: id }); tick(); }
      return;
    }
    if (e.target.closest('#cgAgain')) {
      if (eng) { eng.reset(); trails = []; busy = false; anim = null; lastSeq = -1; st = null; $('#cgEnd', view).hidden = true; await tick(); return; }
      const opp = oppOf(), b = $('#cgAgain', view); b.disabled = true;
      let r = await rpc('cg_invite', { p_to: opp.emp_id });
      // อีกฝ่ายไม่ออนไลน์ (ออกไปแล้ว) → ส่งคำท้าผ่านแชทแทน (รอ 5 นาที)
      if (r.code === 'E_CG_OFFLINE') { const o = await rpc('chat_open', { p_with: opp.emp_id }); if (o.ok) r = await rpc('cg_chat_invite', { p_room: o.data.room }); }
      b.disabled = false;
      if (report(r, L('ส่งคำท้าดวลอีกครั้งแล้ว', 'Rematch sent'))) watchRematch();
      return;
    }
    const ra = e.target.closest('[data-reacc]'), rd = e.target.closest('[data-redec]'), rc = e.target.closest('[data-recan]');
    if (ra || rd) {
      const r = await rpc('cg_invite_answer', { p_id: Number((ra || rd).dataset.reacc || (ra || rd).dataset.redec), p_accept: !!ra });
      if (report(r) && r.data.accepted) { clearInterval(reT); go('carrot/' + r.data.game); } else watchRematch();
      return;
    }
    if (rc) { await rpc('cg_invite_cancel', { p_id: Number(rc.dataset.recan) }); reOut = null; watchRematch(); return; }
  });
  await tick();
  raf = requestAnimationFrame(loop);
  poll = setInterval(tick, 750);
  clockT = setInterval(() => { if (st?.status === 'live' && st.turn_left > 0) { st.turn_left--; const c = $('#cgClock', view); if (c) c.textContent = st.turn_left; } }, 1000);
  return leave;
}

// ── ห้องซ้อมกับบอท (#0125) ────────────────────────────────────────────────────
// ทำงานฝั่งหน้าเว็บล้วน: ไม่สร้างเกมในฐานข้อมูล ไม่เรียก cg_throw/cg_state
// ใช้ sim() ตัวเดียวกับเกมจริง ผลจึงเหมือนกันเป๊ะ แต่ไม่นับสถิติ ไม่ขึ้นอันดับ ไม่ได้แต้ม
const PRAC_KEY = 'cg_prac';
const pracCfg = () => { try { return { size: 0, level: 'normal', items: true, ...JSON.parse(localStorage.getItem(PRAC_KEY) || '{}') }; } catch { return { size: 0, level: 'normal', items: true }; } };
const pracSave = (c) => { try { localStorage.setItem(PRAC_KEY, JSON.stringify(c)); } catch { /* */ } };
const LV_NAMES = () => ({ easy: L('ง่าย', 'Easy'), normal: L('ปกติ', 'Normal'), hard: L('ยาก', 'Hard') });

function pracEngine(cfg, meCard, bot) {
  const { botAim, botItem, botCfg } = bot;
  const base = () => ({
    id: 0, status: 'live', seq: 0, me: 'a', theme: Math.floor(Math.random() * 10), size: cfg.size,
    a: meCard, b: { emp_id: '__bot', name: L('บอทแครอท', 'Carrot bot'), nick: L('บอทแครอท', 'Carrot bot'), avatar: null, dept_code: 'bot', outfit: {} },
    hp_a: 100, hp_b: 100, turn: Math.random() < 0.5 ? 'a' : 'b', turn_left: null,
    wind: windRand(cfg.size), items_a: itemBag(cfg), items_b: itemBag(cfg), extra: false,
    last_shot: null, last_a: null, last_b: null, winner: null, reason: null, reward: null,
  });
  let g = base(), hist = [], botAt = 0, memo = null;
  const snap = () => JSON.parse(JSON.stringify(g));
  const dmgOf = (hit, item) => {
    const hd = hit === 'head';
    if (item === 'logo' || item === 'power') return hd ? 35 : 22;
    if (item === 'bottle' || item === 'stink') return hd ? 34 : 22;
    if (item === 'fire') return hd ? 40 : 26;
    return hd ? 22 : 12;
  };

  const doThrow = (side, pw, item) => {
    const bag = side === 'a' ? g.items_a : g.items_b;
    if (item && !bag.includes(item)) item = null;
    if (item === 'fire' && g.size === 0) item = null;
    if (item) { const i = bag.indexOf(item); bag.splice(i, 1); }
    const big = item === 'logo', fire = item === 'fire', heal = item === 'heal' ? 25 : 0;
    const pows = item === 'double' ? [pw, pw + 0.04 <= 1 ? pw + 0.04 : pw - 0.04] : [pw];
    let dmg = 0; const shots = pows.map((p) => {
      const r = sim(side, p, g.wind, big, g.size, fire), res = { hit: r.hit, x: Math.round(r.x), y: Math.round(r.y), t: Math.round(r.t * 1000) / 1000 };
      const d = ['head', 'body'].includes(r.hit) ? dmgOf(r.hit, item) : 0; dmg += d;
      return { power: Math.round(p * 10000) / 10000, sim: res, dmg: d };
    });
    const F = fieldOf(g.size), tx = side === 'a' ? F.bx : F.ax, lx = shots[0].sim.x, lh = shots[0].sim.hit;
    const res = ['head', 'body', 'wall'].includes(lh) ? lh : (side === 'a' ? lx > tx : lx < tx) ? 'long' : 'short';
    const last = { power: Math.round(pw * 10000) / 10000, item, res };
    if (side === 'a') g.last_a = last; else g.last_b = last;
    if (dmg && side === 'b') memo = { wind: g.wind, power: pw, item };
    const meKey = side === 'a' ? 'hp_a' : 'hp_b', opKey = side === 'a' ? 'hp_b' : 'hp_a';
    g[meKey] = Math.min(100, g[meKey] + heal); g[opKey] = Math.max(0, g[opKey] - dmg);
    g.seq += 1;
    g.last_shot = { by: side, power: last.power, wind: g.wind, item, sim: shots[0].sim, dmg, heal, seq: g.seq, shots };
    g.turn = side === 'a' ? 'b' : 'a'; g.wind = windRand(g.size);
    if (g[opKey] <= 0) { g.status = 'done'; g.winner = side === 'a' ? meCard.emp_id : '__bot'; g.reason = 'ko'; }
    else if (g.turn === 'b') botAt = Date.now() + botCfg(cfg.level).think;
  };

  return {
    size: cfg.size,
    state() {
      // บอทเริ่มก่อนก็ต้องปา (ไม่งั้นค้างรอตั้งแต่ตาแรก)
      if (g.status === 'live' && g.turn === 'b' && !botAt) botAt = Date.now() + botCfg(cfg.level).think;
      if (g.status === 'live' && g.turn === 'b' && botAt && Date.now() >= botAt) {
        botAt = 0;
        const it = botItem(cfg.level, g.items_b, g.hp_b, g.hp_a, g.wind);
        doThrow('b', botAim('b', g.wind, g.size, cfg.level, it, memo), it);
      }
      return { ok: true, data: snap() };
    },
    async throw(pw, item) { hist.push(snap()); doThrow('a', pw, item); return { ok: true, data: snap() }; },
    undo() { if (!hist.length) return false; g = hist.pop(); botAt = 0; return true; },
    reset() { g = base(); hist = []; botAt = 0; memo = null; return true; },
    forfeit() { g.status = 'done'; g.winner = '__bot'; g.reason = 'forfeit'; g.seq += 1; },
  };
}
const itemBag = (cfg) => !cfg.items ? [] : cfg.size > 0 ? ['double', 'logo', 'bottle', 'heal', 'fire'] : ['double', 'logo', 'bottle', 'heal'];
// ลมสุ่มตามขนาดสนาม (ต้องตรงกับ sbc.cg_wind_for)
function windRand(size) {
  const r = Math.random(), f = Math.random, pick = (lo, n) => lo + Math.floor(f() * n);
  const m = size >= 2 ? (r < 0.03 ? 0 : r < 0.15 ? pick(1, 3) : r < 0.40 ? pick(4, 3) : r < 0.70 ? pick(7, 2) : pick(9, 7))
    : size === 1 ? (r < 0.06 ? 0 : r < 0.28 ? pick(1, 3) : r < 0.60 ? pick(4, 3) : r < 0.85 ? pick(7, 2) : pick(9, 4))
      : (r < 0.12 ? 0 : r < 0.45 ? pick(1, 3) : r < 0.80 ? pick(4, 3) : r < 0.95 ? pick(7, 2) : pick(9, 2));
  return Math.random() < 0.5 ? -m : m;
}

async function practice(view) {
  const cfg = pracCfg();
  const fieldCard = (i) => `<button class="cg-fcard ${cfg.size === i ? 'on' : ''}" data-size="${i}">
      <span class="cg-fmini s${i}"><i></i></span><b>${FIELD_NAMES()[i]}</b>
      <small>${[L('ระยะ 780 · ลมปกติ', '780 apart · normal wind'), L('ระยะ 1140 · ลมแรงขึ้น · มีลูกไฟ', '1140 · stronger wind · fireball'), L('ระยะ 1500 · ลมโคตรแรง · มีลูกไฟ', '1500 · wild wind · fireball')][i]}</small></button>`;
  view.innerHTML = `<div class="page cg-page" style="max-width:860px">
    <div class="page-head"><h2>🤖 ${L('ห้องซ้อมกับบอท', 'Practice with a bot')}</h2><span class="spacer"></span>
      <a class="btn sm ghost" href="#/carrot">${icon('left', 16)} ${L('ล็อบบี้', 'Lobby')}</a></div>
    <div class="card pad cg-prac">
      <p class="muted small">${L('ซ้อมกี่รอบก็ได้ ไม่นับสถิติ ไม่ขึ้นอันดับ ไม่ได้แต้ม และไม่กวนคนอื่นในระบบ', 'Practise as much as you like — nothing is recorded, no points, no load on anyone else')}</p>
      <h4>${L('ขนาดสนาม', 'Field size')}</h4>
      <div class="cg-fields">${[0, 1, 2].map(fieldCard).join('')}</div>
      <h4>${L('ความเก่งของบอท', 'Bot skill')}</h4>
      <div class="seg cg-lv">${['easy', 'normal', 'hard'].map((k) => `<button data-lv="${k}" class="${cfg.level === k ? 'on' : ''}">${LV_NAMES()[k]}</button>`).join('')}</div>
      <p class="muted small" id="cgLvNote"></p>
      <label class="row cg-sw"><input type="checkbox" id="cgItems" ${cfg.items ? 'checked' : ''}><span>${L('ใช้ไอเทมได้', 'Items enabled')}</span></label>
      <button class="btn primary lg" id="cgGo">🥕 ${L('เริ่มซ้อม', 'Start practice')}</button>
    </div></div>`;
  const note = () => { const n = { easy: L('ปาพลาดบ่อย ไม่ใช้ไอเทม เหมาะกับหัดจับแรง', 'Misses often, no items — good for learning the gauge'),
    normal: L('เล็งค่อนข้างแม่น ใช้ไอเทมแบบสุ่ม', 'Fairly accurate, uses items at random'),
    hard: L('เล็งแม่นมาก ใช้ไอเทมตอนคุ้มที่สุด และจำแรงที่เคยโดนมาใช้ซ้ำ', 'Very accurate, uses items at the best moment, remembers what worked') };
    $('#cgLvNote', view).textContent = n[cfg.level]; };
  note();
  view.addEventListener('click', async (e) => {
    const f = e.target.closest('[data-size]'), lv = e.target.closest('[data-lv]');
    if (f) { cfg.size = Number(f.dataset.size); pracSave(cfg); $$('.cg-fcard', view).forEach((b) => b.classList.toggle('on', Number(b.dataset.size) === cfg.size)); return; }
    if (lv) { cfg.level = lv.dataset.lv; pracSave(cfg); $$('.cg-lv button', view).forEach((b) => b.classList.toggle('on', b.dataset.lv === cfg.level)); note(); return; }
    if (e.target.closest('#cgGo')) {
      cfg.items = !!$('#cgItems', view).checked; pracSave(cfg);
      const r = await rpc('cg_outfit').catch(() => null);
      const me = { emp_id: S.me.emp_id, name: S.me.name, nick: S.me.nick || S.me.name, avatar: S.me.avatar, dept_code: S.me.dept_code, dept_id: S.me.dept_id, outfit: r?.data?.outfit || {} };
      const bot = await import('./carrot_bot.js');
      return game(view, 0, pracEngine({ ...cfg }, me, bot));
    }
  });
}
