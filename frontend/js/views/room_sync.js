// js/views/room_sync.js — 🌐 My Room Phase 6: Real-time 15p Sync · แชท+สติ๊กเกอร์กระต่าย · กล่องจอยเกมในบ้าน · สมุดเยี่ยมบ้านเพื่อน
import { rpc } from '../core/api.js';
import { L, esc, avatar, toast, modal, report } from '../core/ui.js';
import { go } from '../core/router.js';
import { STICKERS, stickerSvg } from '../core/stickers.js';
import { setGameOrigin } from '../core/game_return.js';

const GAME_LIST = [
  { id: 'uno',        ic: '🃏', th: 'SB UNO 4D',        en: 'SB UNO 4D' },
  { id: 'golf',       ic: '⛳', th: 'มินิกอล์ฟ SB',      en: 'Mini Golf SB' },
  { id: 'labmystery', ic: '🕵️', th: 'Lab Mystery 3.5D', en: 'Lab Mystery 3.5D' },
  { id: 'carrot',     ic: '🥕', th: 'กระต่ายปาแครอท',    en: 'Carrot Toss 1v1' },
];

export function createRoomSync(roomOwner, myEmp, eng, voice, callbacks = {}) {
  let lastChatId = -1; // #0297: -1 = เพิ่งเข้า (เซิร์ฟเวอร์ไม่ส่งข้อความเก่า)
  let firstSync = true;
  let alive = true;
  let tm = null;
  let busy = false;

  const tick = async () => {
    if (!alive || busy || document.hidden) return;
    busy = true;
    const pos = eng.getMePos();
    const r = await rpc('room_sync', {
      p_owner: roomOwner,
      p_x: pos.x,
      p_y: pos.y,
      p_facing: pos.facing,
      p_pose: pos.pose,
      p_mic_on: voice.isMicOn(),
      p_after_chat_id: lastChatId,
    }, { timeoutMs: 8000 }).catch(() => null);
    busy = false;
    if (!r?.ok || !alive) return;

    const d = r.data;
    // #0295: แชทไม่เก็บประวัติ — เซิร์ฟเวอร์บอกจุดเริ่มอ่าน (ข้อความก่อนเข้าบ้านไม่ส่งมา)
    if (d.chat_cursor) lastChatId = Math.max(lastChatId, Number(d.chat_cursor) || 0);
    eng.setRemotePlayers(d.people || []);
    voice.syncPeers(d.people || []);
    callbacks.onPopChange?.(d.count || 1);
    callbacks.onGamesChange?.(d.games || []);
    callbacks.onActions?.(d.actions || []); // #0289 ท่าคู่กับเพื่อน

    const msgs = d.msgs || [];
    if (msgs.length) {
      for (const m of msgs) {
        lastChatId = Math.max(lastChatId, m.id);
        if (!firstSync) {
          if (m.kind === 'knock' && m.emp_id !== myEmp) {
            eng.triggerDoorKnock();
            toast(`🚪 ก๊อกๆ! ${esc(m.nick)} ${L('เดินเข้ามาในบ้าน!', 'walked in!')}`, 'info', 2600);
          } else if (m.kind === 'chat') {
            eng.pushBubble(m.emp_id, m.body);
          } else if (m.kind === 'sticker') {
            eng.pushBubble(m.emp_id, `🐰 ${m.body || 'สติ๊กเกอร์'}`);
          } else if (m.kind === 'emote') {
            eng.pushBubble(m.emp_id, m.body);
          }
        }
      }
      callbacks.onMessages?.(msgs);
    }
    firstSync = false;
  };

  tick();
  tm = setInterval(() => tick(), 1100);

  return {
    kick: () => tick(),
    sendChat: async (text) => {
      const t = String(text || '').trim();
      if (!t) return;
      eng.pushBubble(myEmp, t);
      await rpc('room_chat_send', { p_owner: roomOwner, p_body: t, p_kind: 'chat' });
      tick();
    },
    sendSticker: async (code, label) => {
      eng.pushBubble(myEmp, `🐰 ${label}`);
      await rpc('room_chat_send', { p_owner: roomOwner, p_body: label, p_kind: 'sticker', p_meta: { sticker: code } });
      tick();
    },
    destroy: () => {
      alive = false;
      clearInterval(tm);
      rpc('room_leave', { p_owner: roomOwner }).catch(() => {});
    },
  };
}

/** หน้าต่างเลือกเกมเพื่อตั้งวงเล่นเกมในบ้าน (จบเกมแล้วกลับเข้าบ้านหลังเดิม!) */
export function openHouseGameModal(roomOwner) {
  modal({
    title: '🎮 ' + L('ตั้งวงเล่นเกมในบ้าน (จบเกมกลับเข้าบ้านเดิม)', 'Host a Game in This House'),
    body: `<p class="muted small" style="margin:0 0 10px">${L('เลือกเกมที่ต้องการสร้างห้อง — จะขึ้นกล่องชวนเล่นในบ้านให้เพื่อนกดเข้าร่วมได้ทันที และเมื่อจบเกมจะพากลับเข้าบ้านหลังนี้โดยอัตโนมัติ!', 'Pick a game — a live Join Box appears inside this house, and everyone returns here when the match ends!')}</p>
      <div class="mr-game-grid">${GAME_LIST.map((g) => `<button type="button" class="btn mr-gpick" data-mrg="${g.id}"><span>${g.ic}</span><b>${esc(L(g.th, g.en))}</b></button>`).join('')}</div>`,
    actions: [{ label: L('ปิด', 'Close'), value: false }],
    onOpen: (m, close) => {
      m.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-mrg]');
        if (!b || b.disabled) return;
        b.disabled = true;
        const r = await rpc('room_game_create', { p_owner: roomOwner, p_game: b.dataset.mrg });
        if (!report(r)) { b.disabled = false; return; }
        setGameOrigin({ type: 'myroom', owner: roomOwner });
        close();
        if (r.data?.route) go(r.data.route);
      });
    },
  });
}

/** เข้าร่วมวงเกมที่มีคนเปิดอยู่ในบ้านนี้ */
export async function joinHouseGame(roomOwner, code) {
  const r = await rpc('gc_join_by_code', { p_code: code, p_pin: null });
  if (!report(r)) return;
  setGameOrigin({ type: 'myroom', owner: roomOwner });
  if (r.data?.route) go(r.data.route);
}

/** แผงสติ๊กเกอร์ชุดเดียวกับแชทกระต่าย SB */
export function renderStickerPickerHtml() {
  return `<div class="mr-st-grid">${STICKERS.map(([code, th, en]) =>
    `<button type="button" class="mr-st-btn" data-mrst="${esc(code)}" data-mrstl="${esc(L(th, en))}" title="${esc(L(th, en))}">${stickerSvg(code, '#14b8a6')}</button>`).join('')}</div>`;
}

/** สมุดเยี่ยมบ้านเพื่อน (ค้นหา · เห็นจำนวนคน 👥 n/15 · กดเข้าเยี่ยมได้ทันที) */
export function openVisitFriendsModal(currentOwner) {
  let searchTm = null;
  modal({
    title: '🏡 ' + L('สมุดเยี่ยมบ้านเพื่อน (สูงสุด 15 คน/บ้าน)', 'Visit Teammates\' Houses (Up to 15/house)'),
    body: `<div style="margin-bottom:10px"><input class="input" id="mrvQ" placeholder="🔍 ${L('ค้นหาชื่อ / ชื่อเล่น / ชื่อบ้าน / แผนก…', 'Search name / house / dept…')}" autocomplete="off"></div>
      <div class="gi-plist" id="mrvList"><div class="skel" style="height:140px"></div></div>`,
    actions: [{ label: L('ปิด', 'Close'), value: true }],
    onOpen: (m, close) => {
      const box = m.querySelector('#mrvList');
      const load = async (q = '') => {
        const r = await rpc('room_directory', { p_q: q || null });
        if (!m.isConnected) return;
        const list = r.ok ? (r.data?.rooms || []) : [];
        if (!list.length) { box.innerHTML = `<p class="muted small t-center">${L('ไม่พบบ้านเพื่อน', 'No houses found')}</p>`; return; }
        box.innerHTML = list.map((x) => {
          const isHere = x.owner_emp === currentOwner;
          const closed = x.privacy === 'closed' && !x.mine;
          return `<div class="gi-prow">
            ${avatar(x.avatar, x.name, 38, x.online ? 'online' : '')}
            <div class="grow" style="min-width:0">
              <b class="ellipsis" style="display:block">${esc(x.room_name)} ${x.mine ? `<span class="tag accent">${L('บ้านฉัน', 'Mine')}</span>` : ''}</b>
              <small class="muted">${esc(x.nick)}${x.dept ? ` · ${esc(x.dept)}` : ''} · 👥 ${x.pop}/15</small>
            </div>
            ${isHere ? `<span class="tag ok">${L('อยู่ที่นี่', 'Here')}</span>`
              : closed ? `<span class="tag">🔒 ${L('ปิดรับแขก', 'Closed')}</span>`
              : x.pop >= 15 ? `<span class="tag warn">${L('เต็ม 15/15', 'Full')}</span>`
              : `<button type="button" class="btn sm primary" data-visit="${esc(x.owner_emp)}">🚪 ${L('เข้าเยี่ยม', 'Visit')}</button>`}
          </div>`;
        }).join('');
      };
      m.querySelector('#mrvQ').addEventListener('input', (e) => { clearTimeout(searchTm); searchTm = setTimeout(() => load(e.target.value.trim()), 250); });
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-visit]');
        if (!b) return;
        close();
        go('myroom/' + encodeURIComponent(b.dataset.visit));
      });
      load('');
    },
  });
}
