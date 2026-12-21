// js/views/uno_table.js — 🃏 SB UNO 4D Circular Arena Table (ผู้เล่นล้อมวง · ตัวเองอยู่ล่างเสมอ · แชทสด & Debuff เสถียร · รองรับทุกจอ)
import { rpc } from '../core/api.js';
import { L, esc, avatar, toast, report, modal, $ } from '../core/ui.js';
import { gameChat } from '../core/gamechat.js';
import { createUno4D } from './uno_fx.js';

const UNO_MAPS = [
  { img: 'img/uno/uno-table-3d.jpg', th: 'ห้องแล็บ 3D คลาสสิก',   en: 'Classic Lab 3D' },
  { img: 'img/uno/uno-bg-1.jpg',     th: 'ไซเบอร์นีออนแล็บ',      en: 'Cyber Neon Lab' },
  { img: 'img/uno/uno-bg-2.jpg',     th: 'อารีน่ากาแล็กซีคริสตัล', en: 'Cosmic Crystal' },
  { img: 'img/uno/uno-bg-3.jpg',     th: 'เลานจ์ทับทิมซันเซ็ต',    en: 'Sunset Ruby Lounge' },
];

const COL_META = {
  r: { hex: '#ef4444', bg: '#7f1d1d', th: 'แดง Ruby',  en: 'Ruby Red' },
  y: { hex: '#f59e0b', bg: '#78350f', th: 'ทอง Amber', en: 'Gold Amber' },
  m: { hex: '#00c3b3', bg: '#064e3b', th: 'มิ้นต์ SB', en: 'SB Mint' },
  b: { hex: '#0ea5e9', bg: '#0c4a6e', th: 'ฟ้า Cyan',  en: 'Electric Cyan' },
};

const QUICK_DEBUFFS = () => [
  { ic: '💣', txt: L('+4 รออยู่นะจ๊ะ!', '+4 incoming!') },
  { ic: '❄️', txt: L('แข็งไปเลย อย่าเพิ่งลง!', 'Freeze! Hold on!') },
  { ic: '🔥', txt: L('รอบนี้โดนแน่!', 'You are in trouble!') },
  { ic: '🤡', txt: L('จั่วไปยาวๆ เลยเพื่อน~', 'Keep drawing~') },
  { ic: '😱', txt: L('เฮ้ย อย่านะ!!', 'Nooo please!!') },
];

const cardLabel = (v) => (
  v === 'sk' ? '🚫' : v === 'rev' ? '🔄' : v === 'p2' ? '+2'
    : v === 'wd' ? '🌈' : v === 'p4' ? '+4' : v === 'sbw' ? '🧪' : String(v)
);
const cardSub = (v) => (
  v === 'sk' ? 'SKIP' : v === 'rev' ? 'REV' : v === 'p2' ? 'DRAW'
    : v === 'wd' ? 'WILD' : v === 'p4' ? 'WILD' : v === 'sbw' ? 'SB LAB' : ''
);

function canPlayClient(card, top, curColor, stack, ruleStack) {
  if (!card || !top) return false;
  if (stack > 0) {
    if (!ruleStack) return false;
    if (top.v === 'p2') return ['p2', 'p4', 'sbw'].includes(card.v);
    if (top.v === 'p4') return ['p4', 'sbw'].includes(card.v);
    return card.v === 'sbw';
  }
  return card.c === 'w' || card.c === curColor || card.v === top.v;
}

function renderCardHtml(card, { idx = -1, playable = false, big = false, rot = 0 } = {}) {
  const lbl = cardLabel(card.v), sub = cardSub(card.v);
  const tag = idx >= 0 ? 'button type="button"' : 'div';
  const end = idx >= 0 ? 'button' : 'div';
  return `<${tag} class="uno-card-3d uno-c-${esc(card.c)} ${big ? 'big' : ''} ${idx >= 0 ? (playable ? 'can' : 'dim') : ''}"
    ${idx >= 0 ? `data-play-idx="${idx}" ${playable ? '' : 'disabled'}` : ''} style="--rot:${rot.toFixed(1)}deg">
    <span class="uc-tl">${lbl}</span>
    <span class="uc-center"><b class="uc-mid">${lbl}</b>${sub ? `<small class="uc-sub">${sub}</small>` : ''}</span>
    <span class="uc-br">${lbl}</span>
  </${end}>`;
}

/** แมปตำแหน่งคู่แข่งรอบวงตามเข็มนาฬิกา (ตัวเราอยู่ล่างเสมอ) */
function seatPositions(n) {
  if (n <= 1) return ['top'];
  if (n === 2) return ['left', 'right'];
  if (n === 3) return ['left', 'top', 'right'];
  if (n === 4) return ['left', 'tl', 'tr', 'right'];
  return ['left', 'tl', 'top', 'tr', 'right'];
}

/** วาดพัดไพ่คว่ำ 3D ของคู่แข่ง (มีเงาสะท้อนบนโต๊ะ 4D) */
function oppFanHtml(count, pos) {
  const show = Math.min(pos === 'top' || pos === 'tl' || pos === 'tr' ? 8 : 9, Math.max(0, count));
  const cards = Array.from({ length: show }, (_, i) => {
    const mid = (show - 1) / 2;
    const deg = (i - mid) * (pos === 'left' || pos === 'right' ? 3.5 : 4.5);
    return `<i style="--ci:${i};--cr:${deg.toFixed(1)}deg"></i>`;
  }).join('');
  return `<div class="uno-opp-fan fan-${pos}">${cards}</div>`;
}

/** การ์ดโปรไฟล์ผู้เล่น (เหมือนตัวอย่าง: ชื่อบน + รูปโปรไฟล์จริง + ป้ายจำนวนไพ่ด้านข้าง) */
function playerBadgeHtml(p, { active = false, isMe = false, catchable = false, bubble = '' } = {}) {
  const av = p.bot
    ? `<img class="uno-p-botimg" src="img/lm/sprite-bunny-crew.png" alt="Bot">`
    : avatar(p.avatar, p.name, 48);
  return `<div class="uno-pcard ${active ? 'turn' : ''} ${isMe ? 'me' : ''}" style="--sc:${esc(p.color || '#00c3b3')}">
    ${bubble ? `<div class="uno-p-bubble">${esc(bubble)}</div>` : ''}
    <div class="uno-p-name ellipsis">${esc(p.name)}${isMe ? ` (${L('ฉัน', 'Me')})` : ''}</div>
    <div class="uno-p-row">
      <div class="uno-p-av">
        ${av}
        ${p.count === 1 && p.said_uno ? `<span class="uno-shout-tag">UNO!</span>` : ''}
      </div>
      <div class="uno-p-cnt" title="${L('จำนวนไพ่ในมือ', 'Cards left')}">
        <span class="uno-p-cnt-ic">🃏</span>
        <b>${p.count}</b>
      </div>
    </div>
    ${catchable ? `<button type="button" class="btn3d sm orange uno-catch-btn" data-catch-slot="${p.slot}">🚨 ${L('จับผิด +2', 'CATCH +2')}</button>` : ''}
  </div>`;
}

/** เปิดโต๊ะไพ่ SB UNO 4D ล้อมวง · คืนฟังก์ชัน cleanup() */
export function startUnoMatch(host, initState, onExit, { onEvent } = {}) {
  let st = initState;
  let dead = false, busy = false, lastEvTs = 0, endedShown = false;
  let pollTimer = null, chatHandle = null, debuffCool = 0;
  const fx4d = createUno4D();
  const bubbles = new Map(); // shortName -> { text, exp }

  const gameId = () => st?.game?.id;
  const arenaMap = UNO_MAPS[Math.abs((Number(gameId()) || Math.floor(Math.random() * 99)) % UNO_MAPS.length)];

  // สร้างโครง Stage คงที่ครั้งเดียว → แชทในเกม (#unoChatHost) จะไม่ถูกรีเซ็ตตอนโต๊ะอัปเดต!
  host.innerHTML = `<div class="uno-stage uno-arena-4d" id="unoStage" style="--ucol:#00c3b3;--ubg:#064e3b;--uno-map:url('${arenaMap.img}')">
    <div class="uno-board-layer" id="unoBoard"></div>
    <div class="uno-taunt-layer" id="unoTauntLayer"></div>
    <div class="uno-debuff-dock" id="unoDebuffDock">
      <button type="button" class="uno-db-toggle" id="unoDbToggle" title="${L('ส่ง Debuff / แซวเพื่อน', 'Quick Debuff / Taunt')}">💢</button>
      <div class="uno-db-pop" id="unoDbPop" hidden>
        ${QUICK_DEBUFFS().map((d) => `<button type="button" class="uno-db-item" data-debuff="${esc(d.ic + ' ' + d.txt)}"><span>${d.ic}</span><small>${esc(d.txt)}</small></button>`).join('')}
      </div>
    </div>
    <div class="uno-chat-host" id="unoChatHost"></div>
  </div>`;

  const stageEl = $('#unoStage', host);
  const boardEl = $('#unoBoard', host);
  const tauntEl = $('#unoTauntLayer', host);
  const chatHost = $('#unoChatHost', host);
  const dbPop = $('#unoDbPop', host);

  const showFloatingTaunt = (body, who, kind) => {
    if (dead || !tauntEl) return;
    if (who) bubbles.set(who, { text: body, exp: Date.now() + 4200 });
    const el = document.createElement('div');
    el.className = `uno-taunt-toast ${kind === 'sticker' ? 'is-sticker' : ''}`;
    el.innerHTML = `<small>${esc(who || '')}</small><b>${esc(body)}</b>`;
    tauntEl.appendChild(el);
    setTimeout(() => el.remove(), 2900);
    if (kind === 'taunt') fx4d.trigger(stageEl, { kind: 'sk', color: st?.game?.cur_color || 'm' });
    paint();
  };

  // ติดตั้งแชทสดในเกม (กวน/แซว/สติ๊กเกอร์/พิมพ์แชท ไม่ค้าง ไม่รีเฟรชตอนไพ่เปลี่ยน)
  chatHandle = gameChat(chatHost, {
    kind: 'uno',
    gid: gameId(),
    onTaunt: (body, who, kind) => showFloatingTaunt(body, who, kind),
  });

  const pickWildColor = () => new Promise((resolve) => {
    let picked = null;
    modal({
      title: '🌈 ' + L('เลือกสีถัดไป (Wild Color Wheel 4D)', 'Pick Next Color'),
      body: `<div class="uno-wheel-4">${['r', 'y', 'm', 'b'].map((k) => `
        <button type="button" class="uno-wquad uno-c-${k}" data-wcol="${k}">
          <b>${esc(L(COL_META[k].th, COL_META[k].en))}</b>
        </button>`).join('')}</div>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost' }],
      onOpen: (m) => m.addEventListener('click', (e) => {
        const b = e.target.closest('[data-wcol]'); if (!b) return;
        picked = b.dataset.wcol;
        m.closest('.modal-bg')?.remove();
        resolve(picked);
      }),
    }).then(() => { if (!picked) resolve(null); });
  });

  const pickSwapTarget = (opps, allowSkip = false) => new Promise((resolve) => {
    let picked = undefined;
    modal({
      title: '🔄 ' + L('เลือกเพื่อนที่จะสลับไพ่ทั้งมือด้วย!', 'Choose a Player to Swap Hands With!'),
      body: `<div class="stack" style="gap:8px">${opps.map((p) => `
        <button type="button" class="btn3d purple" data-swap-slot="${p.slot}" style="width:100%;justify-content:space-between">
          <span>🐰 ${esc(p.name)}</span>
          <span class="tag">${p.count} ${L('ใบ', 'cards')}</span>
        </button>`).join('')}
        ${allowSkip ? `<button type="button" class="btn3d glass" data-swap-slot="0" style="width:100%">⏭️ ${L('ไม่ต้องสลับมือ (แค่เปลี่ยนสี)', 'Skip Swap (Color only)')}</button>` : ''}
      </div>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost' }],
      onOpen: (m) => m.addEventListener('click', (e) => {
        const b = e.target.closest('[data-swap-slot]'); if (!b) return;
        picked = Number(b.dataset.swapSlot);
        m.closest('.modal-bg')?.remove();
        resolve(picked);
      }),
    }).then(() => { if (picked === undefined) resolve(null); });
  });

  const eventBannerText = (ev) => {
    if (!ev) return L('เริ่มเกมแล้ว! ลงไพ่สีหรือเลขเดียวกันได้เลย', 'Match started! Match color or number');
    const nm = ev.by_name || '';
    const cm = COL_META[ev.color];
    const cn = cm ? L(cm.th, cm.en) : '';
    switch (ev.kind) {
      case 'start': return `🃏 ${L('เปิดไพ่ใบแรกแล้ว — เริ่มดวลได้เลย!', 'First card flipped — let’s play!')}`;
      case 'p2': return `⚡ ${nm} ${L('โยน +2!', 'played +2!')}${ev.stack > 0 ? ` (STACK +${ev.stack})` : ''}`;
      case 'p4': return `💥 ${nm} ${L(`โยน Wild +4 เปลี่ยนเป็นสี${cn}!`, `dropped Wild +4 → ${cn}!`)}${ev.stack > 0 ? ` (STACK +${ev.stack})` : ''}`;
      case 'sk': return `🚫 ${nm} ${L('ลง Skip ข้ามตา!', 'skipped next player!')}`;
      case 'rev': return `🔄 ${nm} ${L('ลง Reverse กลับทิศ!', 'reversed direction!')}`;
      case 'wd': return `🌈 ${nm} ${L(`เปลี่ยนสีเป็น${cn}!`, `changed color → ${cn}!`)}`;
      case 'sbw': return `🧪 ${nm} ${L(`ใช้ SB Wild (${cn})!`, `used SB Wild (${cn})!`)}`;
      case 'r7': return `🔄 ${nm} ${L('ลง 7 สลับมือ!', 'played 7 — Swapped Hands!')}`;
      case 'r0': return `🌀 ${nm} ${L('ลง 0 วนมือทั้งโต๊ะ!', 'played 0 — Rotate All!')}`;
      case 'uno': return `🔥 ${nm} ${L('ตะโกน SB UNO!!', 'shouted SB UNO!!')}`;
      case 'catch': return `🚨 ${nm} ${L(`จับผิด ${ev.target_name || ''} ลืม UNO! +2`, `caught ${ev.target_name || ''}! +2`)}`;
      case 'chal_win': return `🔍 ${nm} ${L('ท้าพิสูจน์ชนะ! คนลง +4 โดน +4 แทน!', 'won Challenge! Bluffer +4!')}`;
      case 'chal_lose': return `💥 ${nm} ${L('ท้าพิสูจน์พลาด! โดน +6 ใบ!', 'lost Challenge! +6!')}`;
      case 'draw': return `🃏 ${nm} ${L(`จั่ว ${ev.draw || 1} ใบ`, `drew ${ev.draw || 1}`)}`;
      case 'timeout': return `⏱️ ${nm} ${L(`หมดเวลา! จั่ว ${ev.draw || 1} ใบ`, `timed out! +${ev.draw || 1}`)}`;
      case 'win': return `🏆 ${nm} ${L('ชนะรอบนี้!!', 'WON!!')}`;
      default: return `🃏 ${nm} ${L('ลงไพ่', 'played')} ${ev.card ? cardLabel(ev.card.v) : ''}`;
    }
  };

  const showWinnerModal = async () => {
    if (endedShown) return;
    endedShown = true;
    stopPoll();
    const g = st.game, plist = st.players || [];
    const winP = plist.find((p) => p.slot === g.winner_slot);
    const iWon = winP && winP.slot === st.my_slot;
    if (iWon) import('../core/fx.js').then((f) => f.confetti({ count: 95 })).catch(() => {});
    await modal({
      title: iWon ? '🏆 ' + L('VICTORY! คุณคือแชมป์ SB UNO!', 'VICTORY! SB UNO CHAMPION!') : '🃏 ' + L(`จบเกม! ${winP?.name || ''} ชนะรอบนี้`, `Match Over! ${winP?.name || ''} Wins`),
      body: `<div style="text-align:center;display:grid;gap:10px;justify-items:center">
        <img src="img/lm/sprite-bunny-crew.png" alt="" style="width:110px;height:110px;object-fit:contain;filter:drop-shadow(0 10px 18px rgba(0,195,179,.45))">
        <h3 style="margin:0">${iWon ? L('สุดยอด! ลงไพ่หมดมือก่อนใคร!', 'Amazing! You emptied your hand first!') : L(`${esc(winP?.name || '')} ลงไพ่หมดมือแล้ว`, `${esc(winP?.name || '')} cleared their hand`)}</h3>
        <div class="row wrap center" style="gap:8px">
          <span class="tag ok">⭐ ${L('คะแนนรอบนี้', 'Round Score')}: +${winP?.score || 0}</span>
          <span class="tag">${L('เล่นสนุก 0 แต้มบริษัท · บันทึกสถิติแชมป์ UNO แล้ว', 'For Fun (0 pts) · Saved to UNO Hall of Fame')}</span>
        </div>
      </div>`,
      actions: [{ label: '🏠 ' + L('กลับหน้าเมนู SB UNO', 'Back to UNO Lobby'), kind: 'primary' }],
    });
    cleanup();
    onExit?.();
  };

  const getBubble = (name) => {
    const short = String(name || '').split(' ')[0];
    const b = bubbles.get(short);
    if (!b || b.exp < Date.now()) { bubbles.delete(short); return ''; }
    return b.text;
  };

  const paint = () => {
    if (dead || !host.isConnected || !boardEl) return;
    const g = st.game, plist = st.players || [], hand = st.my_hand || [];
    const mySlot = st.my_slot;
    const myTurn = g.status === 'play' && g.turn_slot === mySlot;
    const cm = COL_META[g.cur_color] || COL_META.m;
    const top = g.top;
    const chalForMe = g.challenge && Number(g.challenge.to_slot) === mySlot;

    // หมุนลำดับผู้เล่นตามเข็มนาฬิกาให้ "ตัวเรา" อยู่ตำแหน่ง index 0 (ด้านล่างเสมอ)
    const ordered = [...plist].sort((a, b) => a.slot - b.slot);
    const myIdx = Math.max(0, ordered.findIndex((p) => p.slot === mySlot));
    const clockwise = [...ordered.slice(myIdx), ...ordered.slice(0, myIdx)];
    const meP = clockwise[0] || { slot: mySlot, name: L('ฉัน', 'Me'), count: hand.length };
    const opps = clockwise.slice(1);
    const positions = seatPositions(opps.length);

    const canShoutUno = g.status === 'play' && hand.length >= 1 && hand.length <= 2 && !meP?.said_uno;
    const fanStep = hand.length > 10 ? 1.8 : hand.length > 7 ? 2.6 : 3.8;

    stageEl.style.setProperty('--ucol', cm.hex);
    stageEl.style.setProperty('--ubg', cm.bg);

    boardEl.innerHTML = `
      <div class="uno-top-bar">
        <span class="sp-live-pill"><i class="sp-live-dot"></i> 🃏 #${esc(g.code)}</span>
        <span class="uno-mini-tag">🗺️ ${esc(L(arenaMap.th, arenaMap.en))}</span>
        <span class="uno-col-dot" style="--dc:${cm.hex}"><i></i><b>${esc(L(cm.th, cm.en))}</b></span>
        ${g.stack ? `<span class="uno-mini-tag">🔥 Stack</span>` : ''}
        ${g.r70 ? `<span class="uno-mini-tag">🔄 7-0</span>` : ''}
        <span class="uno-timer-pill ${(g.turn_left ?? 20) <= 5 ? 'urg' : ''}">⏱️ ${g.turn_left ?? g.sec}s</span>
        <span class="uno-ev-inline ellipsis">${esc(eventBannerText(g.last_event))}</span>
        <button type="button" class="btn3d sm glass" id="unoSfxBtn" style="margin-left:auto" title="${L('เปิด/ปิดเสียง 4D', 'Toggle 4D SFX')}">${fx4d.isSoundOn() ? '🔊' : '🔇'}</button>
        <button type="button" class="btn3d sm glass" id="unoExitBtn">✕ ${L('ออก', 'Exit')}</button>
      </div>

      <div class="uno-table-oval">
        <div class="uno-oval-ring" aria-hidden="true"></div>
        <div class="uno-dir-ring ${g.dir < 0 ? 'ccw' : 'cw'}" aria-hidden="true"></div>

        ${opps.map((p, idx) => {
          const pos = positions[idx] || 'top';
          const active = g.turn_slot === p.slot && g.status === 'play';
          const catchable = p.count === 1 && !p.said_uno && g.status === 'play';
          return `<div class="uno-around seat-${pos}">
            ${playerBadgeHtml(p, { active, catchable, bubble: getBubble(p.name) })}
            ${oppFanHtml(p.count, pos)}
          </div>`;
        }).join('')}

        <div class="uno-center-core">
          <button type="button" class="uno-draw-pile ${myTurn && !chalForMe ? 'can' : ''}" id="unoDrawBtn" ${myTurn && !chalForMe ? '' : 'disabled'}>
            <img src="img/uno/uno-card-back.jpg" alt="Draw Pile">
            <span>${g.draw_stack > 0 ? `⚡ +${g.draw_stack}` : `${L('จั่ว', 'DRAW')} (${g.deck_count})`}</span>
          </button>

          <div class="uno-discard-slot">
            <div class="uno-under-card u1" aria-hidden="true"></div>
            <div class="uno-under-card u2" aria-hidden="true"></div>
            ${top ? renderCardHtml(top, { big: true, rot: ((g.deck_count * 7) % 13) - 6 }) : ''}
            ${g.draw_stack > 0 ? `<div class="uno-stack-pill">⚡ STACK +${g.draw_stack}!</div>` : ''}
          </div>
        </div>

        ${chalForMe ? `<div class="uno-chal-strip">
          <div class="uno-chal-msg">💥 ${esc(g.challenge.from_name || '')} ${L('โยน Wild +4 ใส่คุณ!', 'played Wild +4!')}</div>
          <div class="uno-chal-btns">
            <button type="button" class="uno-cbtn red" id="unoChalYes">🔍 ${L('ท้าพิสูจน์ (Challenge)', 'Challenge')}</button>
            <button type="button" class="uno-cbtn blue" id="unoChalNo">✋ ${L('ยอมจั่ว (Decline)', 'Decline')}</button>
          </div>
        </div>` : ''}

        <div class="uno-bottom-dock ${myTurn ? 'my-turn' : ''}">
          <div class="uno-me-side">
            ${playerBadgeHtml({ ...meP, count: hand.length }, { active: myTurn, isMe: true, bubble: getBubble(meP.name) })}
            <div class="uno-me-status">
              <span class="uno-turn-chip ${myTurn ? 'on' : ''}">${myTurn
                ? (g.draw_stack > 0 && g.stack ? `⚡ ${L(`ลงทับ +${g.draw_stack} หรือจั่ว`, `Stack +${g.draw_stack} or Draw`)}` : `✨ ${L('ตาคุณ!', 'Your Turn!')}`)
                : `⏳ ${esc((plist.find((x) => x.slot === g.turn_slot)?.name || '…').split(' ')[0])}`}</span>
              ${canShoutUno ? `<button type="button" class="btn3d sm orange uno-shout-btn" id="unoShoutBtn">🔥 SB UNO!</button>` : ''}
            </div>
          </div>

          <div class="uno-hand-fan">${hand.map((c, idx) => {
            const ok = myTurn && !chalForMe && canPlayClient(c, top, g.cur_color, g.draw_stack, g.stack);
            const rot = (idx - (hand.length - 1) / 2) * fanStep;
            return renderCardHtml(c, { idx, playable: ok, rot });
          }).join('')}</div>
        </div>
      </div>`;
  };

  const applyState = (nextSt) => {
    if (!nextSt || dead) return;
    st = nextSt;
    const ev = st.game?.last_event;
    const isNewEv = !!(ev && ev.ts && ev.ts !== lastEvTs);
    if (isNewEv) {
      lastEvTs = ev.ts;
      onEvent?.(ev, st);
    }
    paint();
    if (isNewEv) {
      fx4d.trigger(stageEl, ev);
      const topCard = $('.uno-discard-slot .uno-card-3d', boardEl);
      if (topCard) topCard.classList.add('uno-card-drop');
    }
    if (st.game?.status === 'done') {
      if (st.game.winner_slot) showWinnerModal();
      else {
        toast(L('เจ้าของห้องยุบห้องแล้ว กลับหน้าเมนูหลัก', 'Host dissolved the room'), 'info', 2800);
        cleanup(); onExit?.();
      }
    }
  };

  const stopPoll = () => { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } };
  const startPoll = () => {
    stopPoll();
    pollTimer = setInterval(async () => {
      if (dead || !host.isConnected || busy || endedShown) return;
      const g = st.game;
      const curP = (st.players || []).find((p) => p.slot === g.turn_slot);
      const needTick = g.status === 'play' && (curP?.bot || (g.turn_left ?? 99) <= 0);
      const r = await rpc(needTick ? 'uno_tick' : 'uno_state', { p_game: gameId() }, { fresh: true }).catch(() => ({ ok: false }));
      if (r.ok && r.data) applyState(r.data);
    }, 1350);
  };

  const onClick = async (e) => {
    if (dead) return;

    // 4D Quick Debuff Toggle & Send (ทำงานอิสระ ไม่โดน busy ของการลงไพ่บล็อก)
    if (e.target.closest('#unoDbToggle')) {
      if (dbPop) dbPop.hidden = !dbPop.hidden;
      return;
    }
    const dbItem = e.target.closest('[data-debuff]');
    if (dbItem) {
      if (dbPop) dbPop.hidden = true;
      const now = Date.now();
      if (now - debuffCool < 1800) return toast(L('รอสักครู่ก่อนส่ง Debuff อีกครั้ง', 'Wait a moment before next taunt'), 'info', 1400);
      debuffCool = now;
      const txt = dbItem.dataset.debuff;
      const myName = (st.players || []).find((p) => p.slot === st.my_slot)?.name || '';
      showFloatingTaunt(txt, String(myName).split(' ')[0], 'taunt');
      rpc('gc_send', { p_kind: 'uno', p_gid: gameId(), p_body: txt, p_type: 'taunt' }).catch(() => {});
      return;
    }

    if (busy) return;

    if (e.target.closest('#unoSfxBtn')) {
      const on = fx4d.toggleSound();
      const b = $('#unoSfxBtn', boardEl);
      if (b) b.textContent = on ? '🔊' : '🔇';
      return;
    }

    if (e.target.closest('#unoExitBtn')) {
      busy = true;
      stopPoll();
      await rpc('uno_quit', { p_game: gameId() }).catch(() => {});
      cleanup(); onExit?.();
      return;
    }

    if (e.target.closest('#unoShoutBtn')) {
      busy = true;
      const r = await rpc('uno_call', { p_game: gameId() });
      busy = false;
      if (report(r)) applyState(r.data);
      return;
    }

    const catchBtn = e.target.closest('[data-catch-slot]');
    if (catchBtn) {
      busy = true;
      const r = await rpc('uno_catch', { p_game: gameId(), p_target: Number(catchBtn.dataset.catchSlot) });
      busy = false;
      if (report(r)) applyState(r.data);
      return;
    }

    if (e.target.closest('#unoChalYes') || e.target.closest('#unoChalNo')) {
      busy = true;
      const r = await rpc('uno_challenge', { p_game: gameId(), p_do_challenge: !!e.target.closest('#unoChalYes') });
      busy = false;
      if (report(r)) applyState(r.data);
      return;
    }

    if (e.target.closest('#unoDrawBtn')) {
      busy = true;
      const r = await rpc('uno_draw', { p_game: gameId() });
      busy = false;
      if (report(r)) applyState(r.data);
      return;
    }

    const playBtn = e.target.closest('[data-play-idx]');
    if (playBtn && !playBtn.disabled) {
      const idx = Number(playBtn.dataset.playIdx);
      const card = (st.my_hand || [])[idx];
      if (!card) return;
      const g = st.game;
      const opps = (st.players || []).filter((p) => p.slot !== st.my_slot);

      let pickCol = null, pickTgt = null;
      if (card.c === 'w') {
        pickCol = await pickWildColor();
        if (!pickCol) return;
      }
      if ((card.v === '7' && g.r70) || (card.v === 'sbw' && g.draw_stack === 0)) {
        if (opps.length) {
          pickTgt = await pickSwapTarget(opps, card.v === 'sbw');
          if (pickTgt === null) return;
          if (pickTgt === 0) pickTgt = null;
        }
      }

      busy = true;
      const r = await rpc('uno_play', {
        p_game: gameId(),
        p_idx: idx,
        p_color: pickCol,
        p_target: pickTgt,
      });
      busy = false;
      if (report(r)) applyState(r.data);
    }
  };

  host.addEventListener('click', onClick);
  paint();
  startPoll();

  function cleanup() {
    dead = true;
    stopPoll();
    try { chatHandle?.stop?.(); } catch { /* */ }
    host.removeEventListener('click', onClick);
  }
  return cleanup;
}
