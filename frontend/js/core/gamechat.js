// js/core/gamechat.js — แชทในเกม ใช้ร่วมกันทั้งมินิกอล์ฟและกระต่ายปาแครอท (#0151)
//   ผู้ใช้สั่ง: "เพิ่ม chatbox ในเกม ทั้ง 2 เกมด้วยแบบ real-time พร้อมสติ๊กเกอร์
//               พูด debuff ใส่กวนประสาทได้ พิมพ์แชทได้ ไม่เก็บข้อมูลแชท หายตอนเกมจบ"
//
// คุยได้เฉพาะคนในเกมนั้น · ข้อความไม่ถูกเก็บถาวร ฐานลบทิ้งทันทีที่เกมจบ
// คำแซว (taunt) เด้งกลางจอของทุกคนให้กวนใจ แต่ไม่มีผลกับเกม เกมยังยุติธรรม
import { rpc } from './api.js';
import { L, esc, $ } from './ui.js';

const POLL_MS = 1200;

// สติ๊กเกอร์: อีโมจิล้วน ไม่ต้องโหลดไฟล์ภาพ จึงไม่กินเวลาตอนเข้าเกม
export const STICKERS = ['👏', '😂', '😱', '🔥', '💪', '🙈', '😭', '🤡', '👀', '🎯', '🍀', '💀'];

// คำแซวสำเร็จรูป — กวนแต่ไม่หยาบ ใช้ได้ในที่ทำงาน
export const TAUNTS = () => [
  L('ง่ายจัง~', 'Too easy~'),
  L('มือใหม่หรือเปล่า', 'First time?'),
  L('ดูให้ดีนะ', 'Watch and learn'),
  L('อุ๊ย พลาดแล้ว', 'Oops, missed'),
  L('เอาจริงดิ', 'Seriously?'),
  L('ลุ้นแทน', 'Nervous for you'),
  L('ยังไหวมั้ย', 'Still with us?'),
  L('สู้ ๆ นะ', 'You got this'),
];

/**
 * ติดกล่องแชทลงในเกม
 * @param {HTMLElement} host  ที่วางกล่อง (ตำแหน่งจริงคุมด้วย CSS)
 * @param {object} opt  kind: 'mg'|'cg' · gid: รหัสเกม · onTaunt: ให้เกมเอาคำแซวไปเด้งกลางจอ
 * @returns {{stop:Function, open:Function}} stop() ต้องเรียกตอนออกจากเกม ไม่งั้น poll ค้าง
 */
export function gameChat(host, { kind, gid, onTaunt = null } = {}) {
  if (!host || !gid) return { stop() {}, open() {} };
  let after = 0, timer = 0, dead = false, open = false, unread = 0, tab = 'sticker';

  host.innerHTML = `<div class="gc">
    <button class="gc-tab" id="gcTab" aria-expanded="false">💬 <b id="gcBadge" hidden>0</b></button>
    <div class="gc-box" id="gcBox" hidden>
      <div class="gc-head"><span>💬 ${L('แชทในเกม', 'Game chat')}</span><button type="button" class="gc-x" id="gcClose" aria-label="${L('ปิด', 'Close')}">✕</button></div>
      <div class="gc-log" id="gcLog"></div>
      <div class="gc-pick" id="gcPick">
        <div class="gc-seg"><button class="on" data-pk="sticker">${L('สติ๊กเกอร์', 'Stickers')}</button>
          <button data-pk="taunt">${L('คำแซว', 'Taunts')}</button></div>
        <div class="gc-items" id="gcItems"></div>
      </div>
      <form class="gc-send" id="gcForm">
        <input id="gcIn" maxlength="120" autocomplete="off" placeholder="${L('พิมพ์ข้อความ…', 'Type a message…')}">
        <button class="btn sm primary" type="submit">${L('ส่ง', 'Send')}</button>
      </form>
    </div></div>`;

  const box = $('#gcBox', host), log = $('#gcLog', host), badge = $('#gcBadge', host);
  const items = $('#gcItems', host), input = $('#gcIn', host);

  const paintItems = () => {
    items.innerHTML = tab === 'sticker'
      ? STICKERS.map((s) => `<button class="gc-st" data-send="${esc(s)}" data-type="sticker">${s}</button>`).join('')
      : TAUNTS().map((t) => `<button class="gc-tn" data-send="${esc(t)}" data-type="taunt">${esc(t)}</button>`).join('');
  };
  paintItems();

  const line = (m) => {
    if (m.kind === 'sticker') return `<div class="gc-line ${m.me ? 'me' : ''}"><span class="gc-who">${esc(short(m.name))}</span><span class="gc-big">${esc(m.body)}</span></div>`;
    if (m.kind === 'taunt') return `<div class="gc-line taunt ${m.me ? 'me' : ''}"><span class="gc-who">${esc(short(m.name))}</span><span class="gc-tx">💢 ${esc(m.body)}</span></div>`;
    return `<div class="gc-line ${m.me ? 'me' : ''}"><span class="gc-who">${esc(short(m.name))}</span><span class="gc-tx">${esc(m.body)}</span></div>`;
  };
  const short = (n) => String(n || '').split(' ')[0];

  const setBadge = () => {
    badge.hidden = !unread || open;
    badge.textContent = unread > 9 ? '9+' : String(unread);
  };

  async function pull() {
    if (dead) return;
    const r = await rpc('gc_read', { p_kind: kind, p_gid: gid, p_after: after }, { fresh: true });
    if (dead || !r?.ok) return;
    const list = r.data.items;
    if (list.length) {
      after = list[list.length - 1].id;
      log.insertAdjacentHTML('beforeend', list.map(line).join(''));
      while (log.children.length > 60) log.firstElementChild.remove();
      log.scrollTop = log.scrollHeight;
      const fresh = list.filter((m) => !m.me);
      if (!open) { unread += fresh.length; setBadge(); }
      // คำแซวของคนอื่นเด้งกลางจอ — กวนใจอย่างเดียว ไม่แตะกติกาเกม
      if (onTaunt) fresh.filter((m) => m.kind === 'taunt' || m.kind === 'sticker')
        .forEach((m) => onTaunt(m.body, short(m.name), m.kind));
    }
  }

  const send = async (body, type) => {
    if (!body) return;
    const r = await rpc('gc_send', { p_kind: kind, p_gid: gid, p_body: body, p_type: type || 'text' });
    if (r?.ok) pull();
    else if (r?.code === 'E_RATE') {
      log.insertAdjacentHTML('beforeend', `<div class="gc-line sys">${L('ส่งถี่ไป รอสักครู่', 'Too fast — slow down')}</div>`);
      log.scrollTop = log.scrollHeight;
    }
  };

  const toggle = (next) => {
    open = next; box.hidden = !open;
    $('#gcTab', host).setAttribute('aria-expanded', String(open));
    if (open) { unread = 0; setBadge(); log.scrollTop = log.scrollHeight; }
  };
  $('#gcTab', host).addEventListener('click', () => toggle(!open));
  $('#gcClose', host)?.addEventListener('click', () => toggle(false));
  const onDocTap = (e) => {
    if (!open || host.contains(e.target)) return;
    if (e.target.tagName === 'CANVAS' && (innerHeight <= 540 || innerWidth <= 960)) toggle(false);
  };
  document.addEventListener('pointerdown', onDocTap);
  $('#gcForm', host).addEventListener('submit', (e) => {
    e.preventDefault();
    const v = input.value.trim(); input.value = '';
    send(v, 'text');
  });
  $('#gcPick', host).addEventListener('click', (e) => {
    const seg = e.target.closest('[data-pk]');
    if (seg) { tab = seg.dataset.pk; [...seg.parentElement.children].forEach((b) => b.classList.toggle('on', b === seg)); paintItems(); return; }
    const b = e.target.closest('[data-send]');
    if (b) send(b.dataset.send, b.dataset.type);
  });

  pull();
  timer = setInterval(pull, POLL_MS);
  return {
    stop() { dead = true; clearInterval(timer); document.removeEventListener('pointerdown', onDocTap); },
    open() { if (!open) toggle(true); },
  };
}
