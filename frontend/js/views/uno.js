// js/views/uno.js — 🃏 SB UNO 3D/4D (Phase 1: 3D Lobby, Rule Setup, Live 3D Waiting Room & Fun Hall of Fame)
import { rpc } from '../core/api.js';
import { S } from '../core/state.js';
import { go } from '../core/router.js';
import { returnFromGame } from '../core/game_return.js';
import { L, esc, avatar, num, toast, report, $ } from '../core/ui.js';
import { startUnoMatch } from './uno_table.js';
import { openRoomSettingsModal } from '../core/roomcfg.js';
import { openInviteFriendsModal } from '../core/gameinvite.js';

const DEMO_CARDS = [
  { c: 'r', v: '7',  lbl: '7' },
  { c: 'o', v: 'p2', lbl: '+2' },
  { c: 'y', v: 'rev', lbl: '🔄' },
  { c: 'm', v: 'sk',  lbl: '🚫' },
  { c: 'b', v: '9',   lbl: '9' },
  { c: 'p', v: 'p4',  lbl: '+4' },
];

export default async function uno(view, gameParam) {
  let activeId = gameParam && /^\d+$/.test(String(gameParam)) ? Number(gameParam) : null;
  let lobbyData = null;
  let lbTab = 'wins'; // 'wins' | 'plus4' | 'unos'
  let maxP = 4, fillBots = true, ruleStack = true, rule70 = false, ruleSbWild = true, turnSec = 20;
  let pollTimer = null, matchCleanup = null, inMatch = false, busy = false;
  let onlineList = [], onlineLoaded = false;
  const invitedSet = new Set();

  const loadOnline = async () => {
    const r = await rpc('online_now', {}, { fresh: true }).catch(() => ({ ok: false }));
    if (r?.ok && Array.isArray(r.data?.items)) {
      onlineList = r.data.items.filter((x) => !x.me);
      onlineLoaded = true;
    }
  };

  const stopPoll = () => { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } };
  const stopMatch = () => { if (matchCleanup) { try { matchCleanup(); } catch { /* */ } matchCleanup = null; } inMatch = false; };

  const renderBoard = () => {
    const bd = lobbyData?.board || {};
    const list = lbTab === 'wins' ? (bd.top_wins || []) : lbTab === 'plus4' ? (bd.top_plus4 || []) : (bd.top_unos || []);
    const metric = (r) => lbTab === 'wins'
      ? `🏆 <b>${num(r.wins)}</b> <small>${L('ชนะ', 'wins')}</small>`
      : lbTab === 'plus4'
        ? `⚡ <b>${num(r.plus4_sent)}</b> <small>+4</small>`
        : `🔥 <b>${num(r.unos_called)}</b> <small>UNO</small>`;
    if (!list.length) return `<p class="muted small center" style="padding:18px 0">${L('ยังไม่มีสถิติ — สร้างห้องลงเล่นคนแรกเพื่อขึ้นทำเนียบแชมป์ SB UNO ได้เลย!', 'No stats yet — play the first match to claim #1!')}</p>`;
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

  // ── 1) หน้าเมนูหลัก SB UNO 3D/4D ────────────────────────────────────────────────
  const paintLobby = () => {
    stopPoll();
    const d = lobbyData || {};
    const meSt = d.me || { games: 0, wins: 0, unos_called: 0, plus4_sent: 0 };
    const openRooms = d.rooms || [];
    view.innerHTML = `<div class="page gc3d-page" style="max-width:1100px">
      <section class="gc3d-hero uno-hero-3d">
        <div class="gc3d-grid-floor" aria-hidden="true"></div>
        <div class="sp-aurora" aria-hidden="true"></div>
        <div class="sp-sheen" aria-hidden="true"></div>
        <div class="gc3d-hero-in" style="max-width:630px">
          <div class="gc3d-hero-top">
            <span class="sp-live-pill"><i class="sp-live-dot"></i> 🃏 SB UNO · 3D/4D EDITION</span>
            <a class="btn3d sm glass" href="#/games">← ${L('กลับ Game Center', 'Game Center')}</a>
          </div>
          <h2 class="gc3d-title">${L('SB UNO 4D · ศึกไพ่สีห้องแล็บ SB', 'SB UNO 4D · SB Lab Card Arena')}</h2>
          <p class="gc3d-sub">${L('ไพ่มาตรฐาน 108 ใบ + การ์ดพิเศษ SB · ทับ +2/+4 สะสม, กฎ 7-0 สลับมือ, กด SB UNO! · เล่นสนุก 0 แต้มบริษัท', '108-card deck + SB Wild · +2/+4 Stacking, 7-0 Swap, SB UNO! Shout · For Fun (0 pts)')}</p>
          <div class="gc3d-quick-bar">
            <button type="button" class="btn3d gold" id="unoCreateBtn">🃏 ${L('สร้างห้อง 3D (เข้าห้องรอ)', 'Create 3D Room')}</button>
            <button type="button" class="btn3d purple" id="unoQuick6Btn">🌈 ${L('ดวล 6 คน · 6 สี (168 ใบ)!', 'Quick 6P · 6-Color (168)!')}</button>
            <button type="button" class="btn3d primary" id="unoQuickPlay">🤖 ${L('ดวลบอท 4 คน', 'Quick 4P Bots')}</button>
          </div>
        </div>
      </section>

      ${d.mine ? `<section class="gc3d-radar" style="margin-bottom:14px">
        <div class="gc3d-room mine">
          <span class="gc3d-ric">🃏</span>
          <div class="grow"><b>${L('คุณมีห้อง SB UNO ที่เปิดค้างอยู่', 'You have an active SB UNO room')}</b>
            <small>${L('กดเพื่อกลับเข้าห้องรอหรือโต๊ะไพ่ทันที', 'Tap to rejoin your room')}</small></div>
          <button type="button" class="btn3d sm gold" data-enter-uno="${d.mine}">▶ ${L('กลับเข้าห้อง', 'Rejoin')}</button>
        </div>
      </section>` : ''}

      <section class="g3d-modes" style="margin-bottom:16px">
        <div class="card pad gc3d-cab">
          <p class="card-title">⚙️ ${L('ตั้งค่ากติกาห้อง 3D & เข้าร่วมด้วยรหัส', '3D Room Rules & Join Code')}</p>
          <div class="form-grid">
            <label class="f"><span>👥 ${L('จำนวนผู้เล่น', 'Players')}</span>
              <select class="input" id="unoMaxP">${[2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${maxP === n ? 'selected' : ''}>${n} ${L('คน', 'Players')}${n === 6 ? L(' (🌈 โหมดพิเศษ 6 สี · 162/168 ใบ)', ' (🌈 6-Color · 162/168 cards)') : ''}</option>`).join('')}</select></label>
            <label class="f"><span>⏱️ ${L('เวลาต่อตา', 'Turn Timer')}</span>
              <select class="input" id="unoSec">${[15, 20, 30].map((s) => `<option value="${s}" ${turnSec === s ? 'selected' : ''}>${s} ${L('วินาที', 'sec')}</option>`).join('')}</select></label>
          </div>
          <div class="stack" style="gap:6px;margin:8px 0 12px">
            <label class="check"><input type="checkbox" id="unoBots" ${fillBots ? 'checked' : ''}><span class="small">🤖 ${L('เติมบอทอัจฉริยะให้ครบโต๊ะ (เล่นคนเดียวได้ทันที)', 'Auto-fill with Smart AI Bots')}</span></label>
            <label class="check"><input type="checkbox" id="unoStack" ${ruleStack ? 'checked' : ''}><span class="small">🔥 ${L('เปิดโหมด Stacking (ลง +2 ทับ +2 / +4 ทับ +4 สะสมได้!)', 'Enable +2/+4 Stacking')}</span></label>
            <label class="check"><input type="checkbox" id="unoR70" ${rule70 ? 'checked' : ''}><span class="small">🔄 ${L('เปิดกฎ 7-0 (เลข 7 สลับมือ / เลข 0 วนมือทั้งโต๊ะ)', 'Enable 7-0 Swap & Rotate')}</span></label>
            <label class="check"><input type="checkbox" id="unoSbW" ${ruleSbWild ? 'checked' : ''}><span class="small">🧪 ${L('เพิ่มการ์ดพิเศษ SB Wild (+4 ใบ รวม 112 ใบ)', 'Include 4 SB Special Wild Cards (112 deck)')}</span></label>
          </div>
          <div class="row" style="gap:8px;padding-top:10px;border-top:1px solid var(--line)">
            <input class="input grow" id="unoJoinIn" maxlength="6" placeholder="${L('กรอกรหัสห้อง 5 ตัว', 'Enter 5-char room code')}" style="text-transform:uppercase">
            <button type="button" class="btn3d sm emerald" id="unoJoinBtn">⚡ ${L('เข้าร่วม', 'Join')}</button>
          </div>
        </div>

        <div class="card pad gc3d-cab">
          <div class="row between" style="margin-bottom:8px">
            <p class="card-title" style="margin:0">📡 ${L('ห้อง SB UNO ที่เปิดรออยู่ตอนนี้', 'Open Waiting Rooms')}</p>
            <button type="button" class="btn3d sm glass" id="unoRefLobby">↻</button>
          </div>
          ${openRooms.length ? `<div class="stack" style="gap:8px">${openRooms.map((r) => `
            <div class="gc3d-room" style="padding:8px 10px">
              <span class="gc3d-ric" style="width:34px;height:34px;font-size:18px">🃏</span>
              <div class="grow" style="min-width:0">
                <b class="ellipsis" style="display:block">#${esc(r.code)} · ${esc(r.host)}</b>
                <small class="muted">${r.n}/${r.maxp} ${L('คน', 'p')}${r.maxp >= 6 ? ' · 🌈6สี' : ''} · ${r.sec}s${r.stack ? ' · 🔥Stack' : ''}${r.r70 ? ' · 🔄7-0' : ''}${r.bots ? ' · 🤖' : ''}</small>
              </div>
              <button type="button" class="btn3d sm gold" data-join-uno="${esc(r.code)}">${L('เข้าห้อง', 'Join')}</button>
            </div>`).join('')}</div>`
            : `<p class="muted small center" style="padding:22px 0">${L('ยังไม่มีห้องเปิดรออยู่ — กด "สร้างห้อง 3D" ด้านบนแล้วชวนเพื่อนมาดวลไพ่ได้เลย!', 'No open rooms yet — create a 3D room above!')}</p>`}

          <div class="uno-fan-preview" aria-label="3D Cards Preview">
            ${DEMO_CARDS.map((k, idx) => `<div class="uno-card-3d uno-c-${k.c}" style="--rot:${(idx - 2) * 9}deg">
              <span class="uc-tl">${k.lbl}</span><b class="uc-mid">${k.lbl}</b><span class="uc-br">${k.lbl}</span>
            </div>`).join('')}
          </div>
        </div>
      </section>

      <section class="card pad gc3d-cab">
        <div class="row wrap between" style="gap:10px;margin-bottom:12px">
          <div>
            <p class="card-title" style="margin:0">🏆 ${L('ทำเนียบแชมป์ SB UNO (เล่นสนุก 0 แต้มบริษัท)', 'SB UNO Fun Hall of Fame (0 pts)')}</p>
            <small class="muted">${L(`สถิติของคุณ: เล่น ${num(meSt.games)} ตา · ชนะ ${num(meSt.wins)} · ตะโกน UNO ${num(meSt.unos_called)} · โยน +4 ไป ${num(meSt.plus4_sent)} ใบ`, `Your stats: ${num(meSt.games)} games · ${num(meSt.wins)} wins · ${num(meSt.unos_called)} UNOs · ${num(meSt.plus4_sent)} +4s`)}</small>
          </div>
          <div class="row wrap" style="gap:6px">
            <button type="button" class="btn3d sm ${lbTab === 'wins' ? 'gold' : 'glass'}" data-ulbtab="wins">🏆 ${L('แชมป์ชนะสูงสุด', 'Top Wins')}</button>
            <button type="button" class="btn3d sm ${lbTab === 'plus4' ? 'purple' : 'glass'}" data-ulbtab="plus4">⚡ ${L('จอมโยน +4', 'Most +4s')}</button>
            <button type="button" class="btn3d sm ${lbTab === 'unos' ? 'primary' : 'glass'}" data-ulbtab="unos">🔥 ${L('เจ้าแห่ง UNO!', 'Most UNOs')}</button>
          </div>
        </div>
        <div>${renderBoard()}</div>
      </section>
    </div>`;
  };

  // ── 2) ห้องรอ 3D จริง (Waiting player join with me… + รายชื่อเพื่อนออนไลน์ชวนเข้าโต๊ะ) ──
  const paintWaiting = (st) => {
    const g = st.game, plist = st.players || [];
    const myEmp = S.me?.emp_id;
    const isHost = g.host === myEmp || plist.some((p) => p.me && p.emp_id === g.host);
    const inRoomIds = new Set(plist.map((p) => p.emp_id).filter(Boolean));
    const availOnline = onlineList.filter((o) => !inRoomIds.has(o.emp_id));
    const slots = Array.from({ length: g.maxp }, (_, idx) => plist[idx] || null);
    view.innerHTML = `<div class="page gc3d-page" style="max-width:1080px">
      <section class="uno-wait-stage">
        <div class="gc3d-grid-floor" aria-hidden="true"></div>
        <div class="sp-sheen" aria-hidden="true"></div>
        <div class="lm-wait-in">
          <div class="gc3d-hero-top">
            <span class="sp-live-pill"><i class="sp-live-dot"></i> 🃏 SB UNO 3D/4D · WAITING TABLE</span>
            <div class="row" style="gap:6px">
              <button type="button" class="btn3d sm glass" id="unoInvModal" data-code="${esc(g.code)}">📩 ${L('ชวนเพื่อน', 'Invite')}</button>
              ${isHost ? `<button type="button" class="btn3d sm primary" id="unoCfgBtn">⚙️ ${L('ตั้งค่าห้อง', 'Room Settings')}</button>` : ''}
              <button type="button" class="btn3d sm glass" id="unoLeaveBtn">← ${L('ออกจากห้อง', 'Leave Room')}</button>
            </div>
          </div>
          <div class="w3d-head" style="margin:8px 0 16px">
            <div class="w3d-radar-ic" aria-hidden="true"><span></span><b>🃏</b></div>
            <div class="grow" style="text-align:left">
              <h2 class="gc3d-title" style="margin:0 0 2px">Waiting player join with me…</h2>
              <p class="gc3d-sub" style="margin:0">${L(`ผู้เล่น ${plist.length}/${g.maxp} คน${g.maxp >= 6 ? ' · 🌈 โหมด 6 สี (162/168 ใบ)' : ''} · เวลาต่อตา ${g.sec} วิ${g.stack ? ' · 🔥 Stacking +2/+4' : ''}${g.r70 ? ' · 🔄 กฎ 7-0' : ''}${g.sbw ? ' · 🧪 SB Wild' : ''}`, `${plist.length}/${g.maxp} players${g.maxp >= 6 ? ' · 🌈 6-Color (162/168)' : ''} · ${g.sec}s/turn${g.stack ? ' · 🔥 Stacking' : ''}${g.r70 ? ' · 🔄 7-0' : ''}`)}</p>
            </div>
            <button type="button" class="w3d-code" id="unoCopyCode" data-code="${esc(g.code)}"><small>CODE</small><b>${esc(g.code)}</b></button>
          </div>

          <div class="w3d-podiums">${slots.map((s, i) => s ? `
            <div class="w3d-slot joined" style="--sc:${esc(s.color || '#00c3b3')}">
              ${s.bot ? `<span class="w3d-ball">🤖</span>` : avatar(s.avatar, s.name, 46)}
              <b class="ellipsis">${esc(s.name)}${s.me ? ` (${L('ฉัน', 'Me')})` : ''}</b>
              <span class="w3d-st">${s.emp_id === g.host ? '👑 ' + L('เจ้าของห้อง', 'Host') : s.bot ? '🤖 AI BOT' : '✅ READY'}</span>
            </div>` : `
            <div class="w3d-slot empty">
              <span class="w3d-spin-ring"></span>
              <b>${L(`ที่นั่ง ${i + 1}`, `Seat ${i + 1}`)}</b>
              <span class="w3d-st">${g.bots ? '🤖 ' + L('บอทพร้อมเติม', 'Bot Ready') : '⏳ Waiting…'}</span>
            </div>`).join('')}</div>

          <div class="uno-online-panel">
            <div class="uno-online-hd">
              <span>🟢 ${L(`เพื่อนที่ออนไลน์ตอนนี้ (${availOnline.length} คน)`, `Friends Online Now (${availOnline.length})`)}</span>
              <button type="button" class="btn3d sm glass" id="unoRefOnline">↻ ${L('รีเฟรช', 'Refresh')}</button>
            </div>
            ${!onlineLoaded
              ? `<p class="small" style="color:#94a3b8;margin:6px 0">${L('กำลังโหลดรายชื่อเพื่อนออนไลน์…', 'Loading online teammates…')}</p>`
              : availOnline.length
                ? `<div class="uno-online-grid">${availOnline.slice(0, 18).map((o) => {
                  const inv = invitedSet.has(o.emp_id);
                  return `<div class="uno-online-row">
                    <span class="uno-on-av">${avatar(o.avatar, o.name, 34)}<i class="uno-on-dot"></i></span>
                    <div class="grow" style="min-width:0">
                      <b class="ellipsis" style="display:block;font-size:.82rem">${esc(o.name)}</b>
                      <small class="ellipsis" style="display:block;color:#94a3b8;font-size:.7rem">${esc(o.dept_th || '')}</small>
                    </div>
                    <button type="button" class="btn3d sm ${inv ? 'glass' : 'emerald'}" data-uno-inv="${esc(o.emp_id)}" ${inv ? 'disabled' : ''}>
                      ${inv ? '✅ ' + L('ชวนแล้ว', 'Invited') : '📩 ' + L('ชวนเข้าโต๊ะ', 'Invite')}
                    </button>
                  </div>`;
                }).join('')}</div>`
                : `<p class="small" style="color:#94a3b8;margin:6px 0">${L('ตอนนี้ยังไม่มีเพื่อนคนอื่นออนไลน์ — กด "เริ่มแจกไพ่เลย!" เพื่อเล่นกับบอทอัจฉริยะ หรือคัดลอกรหัสห้องส่งให้เพื่อนได้ทันที', 'No other teammates online right now — tap "Deal Cards Now!" to play with AI bots or share the code!')}</p>`}
          </div>

          <div class="row wrap between" style="margin-top:16px;gap:10px">
            <small style="color:#cbd5e1">${isHost
              ? L('ชวนเพื่อนออนไลน์ด้านบน หรือกด "เริ่มแจกไพ่เลย!" เพื่อให้บอทเติมที่นั่งว่างแล้วลงโต๊ะ 4D ทันที', 'Invite online friends above or tap "Deal Cards Now!" to fill bots and play!')
              : L('กำลังรอเจ้าของห้องกดเริ่มแจกไพ่… (อัปเดตอัตโนมัติ)', 'Waiting for Host to deal cards…')}</small>
            ${isHost ? `<button type="button" class="btn3d gold" id="unoStartBtn">🃏 ${L('เริ่มแจกไพ่เลย!', 'Deal Cards Now!')}</button>` : ''}
          </div>
        </div>
      </section>
    </div>`;
  };

  const enterMatch = (st) => {
    stopPoll();
    if (inMatch) return;
    inMatch = true;
    matchCleanup = startUnoMatch(view, st, () => {
      stopMatch();
      activeId = null;
      returnFromGame();
    });
  };

  const loadRoom = async (gid, startPolling = true) => {
    activeId = gid;
    const r = await rpc('uno_state', { p_game: gid }, { fresh: true });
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
      toast(L('ห้องนี้ถูกยุบหรือจบเกมแล้ว', 'Room dissolved or finished'), 'info');
      activeId = null;
      return go('games');
    }
    paintWaiting(st);
    if (startPolling) {
      loadOnline().then(() => { if (view.isConnected && !inMatch && activeId === gid) paintWaiting(st); });
    }
    if (startPolling && !pollTimer) {
      let tickN = 0;
      pollTimer = setInterval(() => {
        if (!view.isConnected || inMatch || !activeId) return stopPoll();
        tickN++;
        if (tickN % 5 === 0) loadOnline();
        loadRoom(activeId, false);
      }, 2200);
    }
  };

  const loadLobby = async () => {
    stopPoll();
    stopMatch();
    const r = await rpc('uno_lobby', {}, { fresh: true });
    if (!view.isConnected) return;
    if (r.ok) lobbyData = r.data;
    paintLobby();
  };

  view.addEventListener('change', (e) => {
    if (e.target.id === 'unoMaxP') maxP = Number(e.target.value);
    if (e.target.id === 'unoSec') turnSec = Number(e.target.value);
    if (e.target.id === 'unoBots') fillBots = e.target.checked;
    if (e.target.id === 'unoStack') ruleStack = e.target.checked;
    if (e.target.id === 'unoR70') rule70 = e.target.checked;
    if (e.target.id === 'unoSbW') ruleSbWild = e.target.checked;
  });

  view.addEventListener('click', async (e) => {
    if (inMatch) return;
    const lt = e.target.closest('[data-ulbtab]')?.dataset.ulbtab;
    if (lt) { lbTab = lt; paintLobby(); return; }
    if (e.target.closest('#unoRefLobby')) return loadLobby();

    const ent = e.target.closest('[data-enter-uno]')?.dataset.enterUno;
    if (ent) return loadRoom(Number(ent));

    if (e.target.closest('#unoCreateBtn')) {
      if (busy) return;
      busy = true;
      const btn = e.target.closest('button'); btn.disabled = true;
      const r = await rpc('uno_create', {
        p_max: maxP, p_bots: fillBots, p_stack: ruleStack, p_r70: rule70, p_sb_wild: ruleSbWild, p_sec: turnSec,
      });
      busy = false; btn.disabled = false;
      if (!report(r)) return;
      return loadRoom(r.data.id);
    }

    if (e.target.closest('#unoQuickPlay') || e.target.closest('#unoQuick6Btn')) {
      if (busy) return;
      busy = true;
      const is6 = !!e.target.closest('#unoQuick6Btn');
      const btn = e.target.closest('button'); btn.disabled = true;
      const cr = await rpc('uno_create', {
        p_max: is6 ? 6 : 4, p_bots: true, p_stack: ruleStack, p_r70: rule70, p_sb_wild: ruleSbWild, p_sec: turnSec,
      });
      if (!report(cr)) { busy = false; btn.disabled = false; return; }
      const bg = await rpc('uno_begin', { p_game: cr.data.id });
      busy = false; btn.disabled = false;
      if (!report(bg)) return loadRoom(cr.data.id);
      return enterMatch(bg.data);
    }

    const jCode = e.target.closest('[data-join-uno]')?.dataset.joinUno
      || (e.target.closest('#unoJoinBtn') ? ($('#unoJoinIn', view)?.value || '').trim().toUpperCase() : '');
    if (jCode) {
      if (busy) return;
      busy = true;
      const r = await rpc('uno_join', { p_code: jCode });
      busy = false;
      if (!report(r)) return;
      return loadRoom(r.data.id);
    }
    if (e.target.closest('#unoJoinBtn')) return toast(L('กรุณากรอกรหัสห้อง 5 ตัวก่อนครับ', 'Enter a 5-char room code'), 'bad');

    const cp = e.target.closest('#unoCopyCode');
    if (cp) {
      const code = cp.dataset.code || '';
      navigator.clipboard?.writeText(code).catch(() => {});
      toast(L(`คัดลอกรหัสห้อง ${code} แล้ว!`, `Copied room code ${code}!`));
      return;
    }

    if (e.target.closest('#unoRefOnline') && activeId) {
      await loadOnline();
      return loadRoom(activeId, false);
    }

    const invEmp = e.target.closest('[data-uno-inv]')?.dataset.unoInv;
    if (invEmp && activeId) {
      const btn = e.target.closest('button');
      btn.disabled = true;
      const r = await rpc('game_invite_send', { p_game: 'uno', p_game_id: activeId, p_to_emp: invEmp });
      if (report(r, L('ส่งคำเชิญแล้ว (แชท + แจ้งเตือน + Pop-up)!', 'Invite sent (Chat + Alert + Pop-up)!'))) {
        invitedSet.add(invEmp);
        btn.textContent = '✅ ' + L('ชวนแล้ว', 'Invited');
        btn.className = 'btn3d sm glass';
      } else {
        btn.disabled = false;
      }
      return;
    }

    const invBtn = e.target.closest('#unoInvModal');
    if (invBtn && activeId) {
      return openInviteFriendsModal('uno', activeId, invBtn.dataset.code || '');
    }

    if (e.target.closest('#unoCfgBtn') && activeId) {
      return openRoomSettingsModal('uno', activeId, () => loadRoom(activeId, false));
    }

    if (e.target.closest('#unoLeaveBtn') && activeId) {
      if (busy) return;
      busy = true;
      stopPoll();
      const r = await rpc('uno_quit', { p_game: activeId });
      busy = false;
      activeId = null;
      if (r.ok && r.data?.dissolved) toast(L('ออกจากห้องและยุบห้องเรียบร้อยแล้ว', 'Left & dissolved room cleanly'), 'info', 2200);
      return returnFromGame();
    }

    if (e.target.closest('#unoStartBtn') && activeId) {
      if (busy) return;
      busy = true;
      const btn = e.target.closest('button'); btn.disabled = true;
      const r = await rpc('uno_begin', { p_game: activeId });
      busy = false; btn.disabled = false;
      if (!report(r)) return;
      return enterMatch(r.data);
    }
  });

  if (activeId) await loadRoom(activeId);
  else await loadLobby();

  return () => { stopPoll(); stopMatch(); };
}
