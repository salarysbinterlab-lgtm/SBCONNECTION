// js/core/gameinvite.js — 📩 Game Hub Phase 3: Unified 3-Channel Game Invite Hub
//   1) Fast-Poll (ทุก 8 วิ) → Pop-up กลางจอ (รับคำเชิญเข้าห้อง / ยกเลิก + นับถอยหลัง + เสียง 4D)
//   2) openInviteFriendsModal(game, gameId, code) — โมดอลชวนเพื่อนออนไลน์ใช้ร่วมกันครบทั้ง 4 เกม
import { rpc, getToken } from './api.js';
import { L, esc, avatar, toast, modal, report } from './ui.js';
import { go } from './router.js';

export const GAME_META = {
  uno:        { ic: '🃏', th: 'SB UNO 4D',        en: 'SB UNO 4D',        grad: 'linear-gradient(135deg,#0f172a,#1e3a8a 55%,#dc2626)' },
  golf:       { ic: '⛳', th: 'มินิกอล์ฟ SB',      en: 'Mini Golf SB',     grad: 'linear-gradient(135deg,#064e3b,#047857 55%,#10b981)' },
  labmystery: { ic: '🕵️', th: 'Lab Mystery 3.5D', en: 'Lab Mystery 3.5D', grad: 'linear-gradient(135deg,#1e1b4b,#4c1d95 55%,#06b6d4)' },
  carrot:     { ic: '🥕', th: 'กระต่ายปาแครอท',    en: 'Carrot Toss 1v1',  grad: 'linear-gradient(135deg,#7c2d12,#c2410c 55%,#f59e0b)' },
};

let pollTimer = null;
let visHandler = null;
let showing = false;
const shownIds = new Set();

function playInviteChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    [587.33, 880, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      g.gain.setValueAtTime(0.0001, now + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.07, now + i * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.28);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.3);
    });
    setTimeout(() => { try { ctx.close(); } catch { /* */ } }, 900);
  } catch { /* ignore autoplay restriction */ }
}

const fmtLeft = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

async function showInvitePopup(inv) {
  if (showing) return;
  const h = decodeURIComponent(location.hash || '');
  // ถ้ากำลังอยู่ในห้องนั้นอยู่แล้ว หรืออยู่ในห้องแชทที่มีการ์ดนั้นอยู่แล้ว ไม่ต้องเด้งทับ
  if (h.startsWith(`#/${inv.game}/${inv.game_id}`) || h.startsWith(`#/carrot/wait/${inv.game_id}`)) {
    shownIds.add(inv.id);
    return;
  }
  if (inv.chat_room && h.startsWith('#/chat/' + inv.chat_room)) {
    shownIds.add(inv.id);
    return;
  }

  showing = true;
  shownIds.add(inv.id);
  playInviteChime();

  const meta = GAME_META[inv.game] || GAME_META.uno;
  let left = Number(inv.left || 300);

  const bg = document.createElement('div');
  bg.className = 'gi-pop-bg';
  bg.innerHTML = `
    <div class="gi-pop" role="dialog" aria-modal="true">
      <div class="gi-pop-hero" style="background:${meta.grad}">
        <span class="gi-pop-pill">📩 ${L('คำเชิญเล่นเกมด่วน', 'LIVE GAME INVITE')}</span>
        <span class="gi-pop-timer" id="giPopTm">⏱ ${fmtLeft(left)}</span>
        <div class="gi-pop-game">
          <span class="gi-pop-ic">${meta.ic}</span>
          <div>
            <b>${esc(L(meta.th, meta.en))}</b>
            <small>${esc(inv.title || '')} · #${esc(inv.code)}</small>
          </div>
        </div>
      </div>
      <div class="gi-pop-body">
        <div class="gi-pop-from">
          ${avatar(inv.from?.avatar, inv.from?.name || '', 50)}
          <div class="grow">
            <b>${esc(inv.from?.name || L('เพื่อนร่วมงาน', 'Teammate'))}</b>
            <p class="muted small" style="margin:2px 0 0">${L('ชวนคุณเข้าห้องเล่นเกมด้วยกันตอนนี้!', 'invites you to join the game room now!')} · <span class="tag">${inv.n}/${inv.maxp} ${L('คน', 'players')}</span></p>
          </div>
        </div>
        <div class="gi-pop-actions">
          <button type="button" class="btn gi-btn-no" id="giNo">✕ ${L('ยกเลิก', 'Decline')}</button>
          <button type="button" class="btn primary gi-btn-yes" id="giYes">🚀 ${L('รับคำเชิญเข้าห้อง', 'Accept & Join')}</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(bg);
  requestAnimationFrame(() => bg.classList.add('show'));

  let cd = null;
  const close = () => {
    clearInterval(cd);
    bg.classList.remove('show');
    setTimeout(() => bg.remove(), 180);
    showing = false;
  };

  cd = setInterval(() => {
    left -= 1;
    const el = bg.querySelector('#giPopTm');
    if (el) el.textContent = '⏱ ' + fmtLeft(left);
    if (left <= 0) close();
  }, 1000);

  bg.querySelector('#giNo').onclick = async (e) => {
    e.currentTarget.disabled = true;
    await rpc('game_invite_respond', { p_invite_id: inv.id, p_accept: false }).catch(() => {});
    close();
  };
  bg.querySelector('#giYes').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = L('กำลังเข้าห้อง…', 'Joining…');
    const r = await rpc('game_invite_respond', { p_invite_id: inv.id, p_accept: true });
    close();
    if (!r.ok) return toast(r.th || r.code || L('เข้าห้องไม่สำเร็จ', 'Could not join'), 'bad');
    if (r.data?.route) {
      toast(`${meta.ic} ${L('เข้าร่วมห้องแล้ว!', 'Joined room!')}`, 'ok');
      go(r.data.route);
    }
  };
}

async function pollPending() {
  if (showing || document.hidden || !getToken()) return;
  const r = await rpc('game_invite_pending', {}, { timeoutMs: 8000 });
  if (!r.ok || !r.data?.items?.length) return;
  const next = r.data.items.find((x) => !shownIds.has(x.id));
  if (next) showInvitePopup(next);
}

export function startGameInvitePoll() {
  stopGameInvitePoll();
  pollTimer = setInterval(() => { pollPending().catch(() => {}); }, 8000);
  visHandler = () => { if (!document.hidden) pollPending().catch(() => {}); };
  document.addEventListener('visibilitychange', visHandler);
  setTimeout(() => { pollPending().catch(() => {}); }, 2200);
}

export function stopGameInvitePoll() {
  clearInterval(pollTimer);
  pollTimer = null;
  if (visHandler) {
    document.removeEventListener('visibilitychange', visHandler);
    visHandler = null;
  }
  shownIds.clear();
  showing = false;
}

/**
 * โมดอลกลาง "📩 ชวนเพื่อนออนไลน์เข้าห้อง" — ใช้ร่วมกันครบทั้ง 4 เกม
 * ส่งพร้อมกัน 3 ช่องทาง: แชท DM + แจ้งเตือนกระดิ่ง + Pop-up กลางจอ
 */
export function openInviteFriendsModal(game, gameId, code = '') {
  const meta = GAME_META[game] || GAME_META.uno;
  const sent = new Set();
  let searchTm = null;

  modal({
    title: `📩 ${L('ชวนเพื่อนออนไลน์เข้าห้อง', 'Invite Online Friends')} · ${meta.ic} #${esc(code)}`,
    body: `
      <div class="gi-inv-head">
        <span class="muted small">${L('กดชวนแล้วจะส่งพร้อมกัน 3 ช่องทาง: แชทส่วนตัว · แจ้งเตือน · เด้ง Pop-up กลางจอ (ข้ามรหัส PIN ให้เพื่อนอัตโนมัติ)', 'Sends via 3 channels at once: DM card · Notification · Center Pop-up (auto-bypasses room PIN)')}</span>
        ${code ? `<button type="button" class="btn sm" id="giCopyCode">📋 ${L('คัดลอกรหัส', 'Copy')} #${esc(code)}</button>` : ''}
      </div>
      <div class="gi-search-wrap">
        <input class="input" id="giSearch" placeholder="🔍 ${L('ค้นหาชื่อ / ชื่อเล่น / แผนก…', 'Search name / nickname / dept…')}" autocomplete="off">
      </div>
      <div class="gi-plist" id="giPlist"><div class="skel" style="height:140px"></div></div>`,
    actions: [{ label: L('ปิด', 'Close'), value: true }],
    onOpen: (m) => {
      const listEl = m.querySelector('#giPlist');
      const load = async (q = '') => {
        const r = await rpc('game_invite_people', { p_q: q || null });
        if (!m.isConnected) return;
        if (!r.ok) {
          listEl.innerHTML = `<p class="muted small t-center">${esc(r.th || L('โหลดรายชื่อไม่สำเร็จ', 'Failed to load'))}</p>`;
          return;
        }
        const people = r.data?.people || [];
        if (!people.length) {
          listEl.innerHTML = `<p class="muted small t-center" style="padding:18px 0">${L('ไม่พบรายชื่อเพื่อน', 'No teammates found')}</p>`;
          return;
        }
        listEl.innerHTML = people.map((p) => {
          const isSent = sent.has(p.emp_id);
          return `<div class="gi-prow">
            ${avatar(p.avatar, p.name, 38, p.online ? 'online' : '')}
            <div class="grow" style="min-width:0">
              <b class="ellipsis" style="display:block">${esc(p.name)}${p.nick ? ` <small class="muted">(${esc(p.nick)})</small>` : ''}</b>
              <small class="muted">${p.online ? `<span style="color:#10b981;font-weight:700">● ${L('ออนไลน์', 'Online')}</span>` : L('ออฟไลน์', 'Offline')}${p.dept ? ` · ${esc(p.dept)}` : ''}</small>
            </div>
            <button type="button" class="btn sm ${isSent ? '' : 'primary'}" data-gi-emp="${esc(p.emp_id)}" ${isSent ? 'disabled' : ''}>
              ${isSent ? '✅ ' + L('ส่งแล้ว', 'Sent') : '📩 ' + L('ชวน', 'Invite')}
            </button>
          </div>`;
        }).join('');
      };

      m.querySelector('#giCopyCode')?.addEventListener('click', () => {
        navigator.clipboard?.writeText(code).catch(() => {});
        toast(`📋 ${L('คัดลอกรหัสห้อง', 'Copied code')} ${code}`, 'ok');
      });

      m.querySelector('#giSearch')?.addEventListener('input', (e) => {
        clearTimeout(searchTm);
        searchTm = setTimeout(() => load(e.target.value.trim()), 250);
      });

      listEl.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-gi-emp]');
        if (!btn || btn.disabled) return;
        const emp = btn.dataset.giEmp;
        btn.disabled = true;
        btn.textContent = '…';
        const r = await rpc('game_invite_send', { p_game: game, p_game_id: Number(gameId), p_to_emp: emp });
        if (!report(r)) {
          btn.disabled = false;
          btn.textContent = '📩 ' + L('ชวน', 'Invite');
          return;
        }
        sent.add(emp);
        btn.classList.remove('primary');
        btn.textContent = '✅ ' + L('ส่งแล้ว', 'Sent');
        toast(`📩 ${L('ส่งคำเชิญแล้ว (แชท + แจ้งเตือน + Pop-up)', 'Invite sent (Chat + Alert + Pop-up)')}`, 'ok');
      });

      load('');
    },
  });
}
