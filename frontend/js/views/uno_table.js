// js/views/uno_table.js — 🃏 SB UNO 3D Interactive Card Table (Phase 3: 3D Fan Hand + Mascot Seats + Wild Wheel + Live Bot/Multiplayer)
import { rpc } from '../core/api.js';
import { L, esc, toast, report, modal, $ } from '../core/ui.js';
import { createUno4D } from './uno_fx.js';

const COL_META = {
  r: { hex: '#ef4444', th: 'แดง Ruby',    en: 'Ruby Red' },
  y: { hex: '#f59e0b', th: 'ทอง Amber',   en: 'Gold Amber' },
  m: { hex: '#00c3b3', th: 'มิ้นต์ SB',   en: 'SB Mint' },
  b: { hex: '#0ea5e9', th: 'ฟ้า Cyan',    en: 'Electric Cyan' },
};

const cardLabel = (v) => (
  v === 'sk' ? '🚫' : v === 'rev' ? '🔄' : v === 'p2' ? '+2'
    : v === 'wd' ? '🌈' : v === 'p4' ? '+4' : v === 'sbw' ? '🧪' : String(v)
);
const cardSub = (v) => (
  v === 'sk' ? 'SKIP' : v === 'rev' ? 'REV' : v === 'p2' ? 'DRAW'
    : v === 'wd' ? 'WILD' : v === 'p4' ? 'WILD' : v === 'sbw' ? 'SB LAB' : ''
);

/** ตรวจสิทธิ์ลงไพ่ฝั่ง Client ให้ตรงกับ sbc.uno_can_play 100% เพื่อเรืองแสงใบที่ลงได้ทันที */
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

/** เปิดโต๊ะไพ่ SB UNO 3D จริง · คืนฟังก์ชัน cleanup() */
export function startUnoMatch(host, initState, onExit, { onEvent } = {}) {
  let st = initState;
  let dead = false, busy = false, lastEvTs = 0, endedShown = false;
  let pollTimer = null;
  const fx4d = createUno4D();

  const gameId = () => st?.game?.id;

  const pickWildColor = () => new Promise((resolve) => {
    let picked = null;
    modal({
      title: '🌈 ' + L('เลือกสีถัดไป (Wild Color Wheel 3D)', 'Pick Next Color'),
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
      case 'sk': return `🚫 ${nm} ${L('ลง Skip ข้ามตาคนถัดไป!', 'skipped the next player!')}`;
      case 'rev': return `🔄 ${nm} ${L('ลง Reverse กลับทิศทางโต๊ะ!', 'reversed table direction!')}`;
      case 'wd': return `🌈 ${nm} ${L(`เปลี่ยนสีโต๊ะเป็นสี${cn}!`, `changed color to ${cn}!`)}`;
      case 'sbw': return `🧪 ${nm} ${L(`ใช้การ์ดพิเศษ SB Wild (สี${cn})!`, `used SB Lab Wild (${cn})!`)}`;
      case 'r7': return `🔄 ${nm} ${L('ลงเลข 7 สลับไพ่ทั้งมือ!', 'played 7 — Swapped Hands!')}`;
      case 'r0': return `🌀 ${nm} ${L('ลงเลข 0 วนไพ่ทั้งโต๊ะ!', 'played 0 — Everyone Rotates Hands!')}`;
      case 'uno': return `🔥 ${nm} ${L('ตะโกน SB UNO!! (เหลือใบเดียว!)', 'shouted SB UNO!!')}`;
      case 'catch': return `🚨 ${nm} ${L(`จับผิด ${ev.target_name || ''} ลืมกด UNO! โดนจั่ว +2!`, `caught ${ev.target_name || ''} forgetting UNO! +2!`)}`;
      case 'chal_win': return `🔍 ${nm} ${L('ท้าพิสูจน์สำเร็จ! คนลง +4 โดนจั่ว +4 แทน!', 'won the Challenge! Bluffer draws +4!')}`;
      case 'chal_lose': return `💥 ${nm} ${L('ท้าพิสูจน์พลาด! โดนจั่ว +6 ใบ!', 'lost the Challenge! Draws +6!')}`;
      case 'draw': return `🃏 ${nm} ${L(`จั่วไพ่ ${ev.draw || 1} ใบ`, `drew ${ev.draw || 1} card(s)`)}`;
      case 'timeout': return `⏱️ ${nm} ${L(`หมดเวลา! ระบบจั่วให้ ${ev.draw || 1} ใบ`, `timed out! Auto-drew ${ev.draw || 1}`)}`;
      case 'win': return `🏆 ${nm} ${L('ลงไพ่หมดมือ ชนะรอบนี้!!', 'emptied their hand & WON!!')}`;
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

  const paint = () => {
    if (dead || !host.isConnected) return;
    const g = st.game, plist = st.players || [], hand = st.my_hand || [];
    const mySlot = st.my_slot;
    const myTurn = g.status === 'play' && g.turn_slot === mySlot;
    const meP = plist.find((p) => p.slot === mySlot);
    const opps = plist.filter((p) => p.slot !== mySlot);
    const cm = COL_META[g.cur_color] || COL_META.m;
    const top = g.top;
    const chalForMe = g.challenge && Number(g.challenge.to_slot) === mySlot;
    const canShoutUno = g.status === 'play' && hand.length >= 1 && hand.length <= 2 && !meP?.said_uno;
    const fanStep = hand.length > 9 ? 2.4 : 4.2;

    host.innerHTML = `<div class="uno-stage" style="--ucol:${cm.hex}">
      <div class="uno-top-bar">
        <span class="sp-live-pill"><i class="sp-live-dot"></i> 🃏 #${esc(g.code)}</span>
        <span class="tag" style="background:rgba(0,0,0,.45);color:#e2e8f0;border-color:${cm.hex}">${L('สีปัจจุบัน:', 'Color:')} <b style="color:${cm.hex}">${esc(L(cm.th, cm.en))}</b></span>
        ${g.stack ? `<span class="tag" style="background:rgba(0,0,0,.4);color:#fde68a">🔥 Stack</span>` : ''}
        ${g.r70 ? `<span class="tag" style="background:rgba(0,0,0,.4);color:#93c5fd">🔄 7-0</span>` : ''}
        <span class="tag" style="background:rgba(0,0,0,.45);color:#cbd5e1">⏱️ ${g.turn_left ?? g.sec}s</span>
        <button type="button" class="btn3d sm glass" id="unoSfxBtn" style="margin-left:auto" title="${L('เปิด/ปิดเสียง 4D', 'Toggle 4D SFX')}">${fx4d.isSoundOn() ? '🔊 4D' : '🔇'}</button>
        <button type="button" class="btn3d sm glass" id="unoExitBtn">✕ ${L('ออก', 'Exit')}</button>
      </div>

      <div class="uno-opps">${opps.map((p) => {
        const active = g.turn_slot === p.slot && g.status === 'play';
        const catchable = p.count === 1 && !p.said_uno && g.status === 'play';
        return `<div class="uno-seat ${active ? 'turn' : ''}" style="--sc:${esc(p.color || '#00c3b3')}">
          <div class="uno-seat-av">
            <img src="img/lm/sprite-bunny-crew.png" alt="">
            ${p.count === 1 && p.said_uno ? `<span class="uno-shout-tag">🔥 UNO!</span>` : ''}
          </div>
          <b class="ellipsis">${esc(p.name)}</b>
          <div class="uno-mini-fan">${Array.from({ length: Math.min(7, p.count) }).map(() => `<i></i>`).join('')}<span>${p.count} ${L('ใบ', 'c')}</span></div>
          ${catchable ? `<button type="button" class="btn3d sm orange" data-catch-slot="${p.slot}" style="margin-top:4px;height:24px;font-size:.66rem">🚨 ${L('จับผิด! +2', 'CATCH! +2')}</button>` : ''}
        </div>`;
      }).join('')}</div>

      <div class="uno-center-arena">
        <div class="uno-dir-ring ${g.dir < 0 ? 'ccw' : 'cw'}" aria-hidden="true"></div>
        <div class="uno-piles">
          <button type="button" class="uno-draw-pile ${myTurn && !chalForMe ? 'can' : ''}" id="unoDrawBtn" ${myTurn && !chalForMe ? '' : 'disabled'}>
            <img src="img/uno/uno-card-back.jpg" alt="Draw Pile">
            <span>${g.draw_stack > 0 ? `⚡ +${g.draw_stack}` : `🃏 ${L('จั่ว', 'DRAW')} (${g.deck_count})`}</span>
          </button>
          <div class="uno-discard-slot">
            ${top ? renderCardHtml(top, { big: true, rot: ((g.deck_count * 7) % 11) - 5 }) : ''}
            ${g.draw_stack > 0 ? `<div class="uno-stack-pill">⚡ STACK +${g.draw_stack}!</div>` : ''}
          </div>
        </div>
        <div class="uno-event-bar" id="unoEvBar">${esc(eventBannerText(g.last_event))}</div>
      </div>

      ${chalForMe ? `<div class="uno-chal-bar">
        <b>💥 ${esc(g.challenge.from_name || '')} ${L('โยน Wild +4 ใส่คุณ!', 'played Wild +4 on you!')}</b>
        <div class="row center wrap" style="gap:8px;margin-top:8px">
          <button type="button" class="btn3d sm orange" id="unoChalYes">🔍 ${L('ท้าพิสูจน์! (จับได้เขา +4 / พลาดเรา +6)', 'CHALLENGE! (+4 vs +6)')}</button>
          <button type="button" class="btn3d sm glass" id="unoChalNo">✋ ${L('ยอมจั่ว +4', 'Accept +4')}</button>
        </div>
      </div>` : ''}

      <div class="uno-my-zone ${myTurn ? 'my-turn' : ''}">
        <div class="uno-my-head">
          <span class="tag ${myTurn ? 'ok' : ''}" style="font-size:.78rem">${myTurn
            ? (g.draw_stack > 0 && g.stack ? `⚡ ${L(`ตาคุณ! ลงทับ +${g.draw_stack} หรือกดจั่ว`, `Your turn! Stack +${g.draw_stack} or Draw`)}` : `✨ ${L('ถึงตาคุณแล้ว! แตะไพ่ที่เรืองแสงเพื่อลง', 'Your Turn! Tap a glowing card to play')}`)
            : `⏳ ${L(`รอตาของ ${plist.find((x) => x.slot === g.turn_slot)?.name || '…'}`, `Waiting for ${plist.find((x) => x.slot === g.turn_slot)?.name || '…'}`)}`}</span>
          ${canShoutUno ? `<button type="button" class="btn3d sm orange uno-shout-btn" id="unoShoutBtn">🔥 SB UNO!</button>` : ''}
          ${meP?.said_uno && hand.length === 1 ? `<span class="tag warn">🔥 UNO!</span>` : ''}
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
      const stage = $('.uno-stage', host);
      fx4d.trigger(stage, ev);
      const topCard = $('.uno-discard-slot .uno-card-3d', host);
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
    if (dead || busy) return;

    if (e.target.closest('#unoSfxBtn')) {
      const on = fx4d.toggleSound();
      const b = $('#unoSfxBtn', host);
      if (b) b.textContent = on ? '🔊 4D' : '🔇';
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
    host.removeEventListener('click', onClick);
  }
  return cleanup;
}
