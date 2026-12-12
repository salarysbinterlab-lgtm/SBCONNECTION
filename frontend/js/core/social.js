// js/core/social.js — รีแอคชัน + คอมเมนต์ (ใช้ร่วม: ฟีดหน้าแรก / หน้าข่าว)
// วางแถบด้วย socialBar(type, id, social) แล้วเรียก initSocial() ครั้งเดียว (ฟังคลิกระดับ document)
import { rpc } from './api.js';
import { L, esc, icon, avatar, ago, num, report, toast, modal, $, $$ } from './ui.js';

export const REACTS = [
  ['like', '👍', 'ถูกใจ', 'Like'], ['love', '❤️', 'รักเลย', 'Love'], ['haha', '😂', 'ขำ', 'Haha'],
  ['wow', '😮', 'ว้าว', 'Wow'], ['clap', '👏', 'ปรบมือ', 'Applause'], ['fire', '🔥', 'สุดยอด', 'Fire'],
];
const EMOJI = Object.fromEntries(REACTS.map((r) => [r[0], r[1]]));

function chips(s) {
  const c = s?.counts || {};
  const list = REACTS.filter(([k]) => c[k]);
  return list.length ? `<button class="rchips" data-who title="${L('ดูว่าใครกด', 'See who reacted')}">${list.map(([k, e]) => `<span class="rchip ${s.mine === k ? 'mine' : ''}">${e} ${num(c[k])}</span>`).join('')}</button>` : '';
}
const coarse = () => matchMedia('(pointer: coarse)').matches;

/** อีโมจิลอยขึ้นจากปุ่มตอนกด */
function burst(fromEl, emoji) {
  if (!fromEl || document.documentElement.dataset.motion === 'reduce') return;
  const r = fromEl.getBoundingClientRect();
  for (let i = 0; i < 5; i++) {
    const s = Object.assign(document.createElement('span'), { className: 'react-burst', textContent: emoji });
    s.style.left = `${r.left + r.width / 2 + (Math.random() * 40 - 20)}px`; s.style.top = `${r.top}px`;
    s.style.setProperty('--dx', `${Math.random() * 60 - 30}px`); s.style.animationDelay = `${i * 60}ms`;
    document.body.appendChild(s); setTimeout(() => s.remove(), 1200);
  }
}

/** หน้าต่าง "ใครกดรีแอคชัน" แยกแท็บตามอีโมจิ */
async function whoReacted(box) {
  const r = await rpc('reactions_who', keyOf(box));
  if (!report(r)) return;
  const items = r.data.items;
  const kinds = REACTS.filter(([k]) => items.some((x) => x.kind === k));
  let tab = '';
  const paint = (m) => {
    m.querySelector('#rwTabs').innerHTML = [`<button class="${tab ? '' : 'on'}" data-rk="">${L('ทั้งหมด', 'All')} ${items.length}</button>`]
      .concat(kinds.map(([k, e]) => `<button class="${tab === k ? 'on' : ''}" data-rk="${k}">${e} ${items.filter((x) => x.kind === k).length}</button>`)).join('');
    m.querySelector('#rwList').innerHTML = items.filter((x) => !tab || x.kind === tab).map((x) => `<a class="list-item" href="#/people/${encodeURIComponent(x.emp_id)}">
      <span class="rw-av">${avatar(x.avatar, x.name, 38)}<span class="rw-em">${REACTS.find((q) => q[0] === x.kind)?.[1] || ''}</span></span>
      <div class="grow"><b>${esc(x.name)}</b>${x.me ? ` <span class="tag">${L('คุณ', 'You')}</span>` : ''}<br><small class="muted">${ago(x.at)}</small></div></a>`).join('');
  };
  modal({ title: L('ใครกดรีแอคชัน', 'Reactions'), body: `<div class="tabs sm" id="rwTabs"></div><div id="rwList" style="max-height:55vh;overflow:auto"></div>`,
    actions: [{ label: L('ปิด', 'Close'), kind: 'primary' }],
    onOpen: (m) => { paint(m); m.addEventListener('click', (e) => { const b = e.target.closest('[data-rk]'); if (b) { tab = b.dataset.rk; paint(m); }
      if (e.target.closest('a.list-item')) m.closest('.modal-bg')?.remove(); }); } });
}

/** แถบใต้โพสต์ · open = เปิดคอมเมนต์ไว้เลย (หน้าอ่านข่าว) · comments=false = กดใจอย่างเดียว (การ์ดชุมชน) */
export function socialBar(type, id, s = {}, open = false, comments = true) {
  const mine = s.mine ? REACTS.find((r) => r[0] === s.mine) : null;
  return `<div class="social ${comments ? '' : 'nocmt'}" data-social="${type}:${id}" ${open ? 'data-open="1"' : ''} ${comments ? '' : 'data-nocmt="1"'}>
    <div class="social-sum">${chips(s)}<span class="grow"></span>
      ${comments ? `<button class="link" data-cmt-toggle>${num(s.comments || 0)} ${L('ความคิดเห็น', 'comments')}</button>` : ''}</div>
    <div class="social-act">
      <span class="react-wrap">
        <button class="sact ${mine ? 'on' : ''}" data-react="${mine ? '' : 'like'}" title="${L('กดค้างหรือชี้เพื่อเลือก', 'Hover to choose')}">
          ${mine ? `<span class="em">${mine[1]}</span> ${L(mine[2], mine[3])}` : `${icon('heart', 18)} ${L('รีแอคชัน', 'React')}`}</button>
        <span class="react-pick" role="menu">${REACTS.map(([k, e, th, en]) => `<button data-react="${k}" title="${L(th, en)}" aria-label="${L(th, en)}">${e}</button>`).join('')}</span>
      </span>
      ${comments ? `<button class="sact" data-cmt-toggle>${icon('chat', 18)} ${L('แสดงความคิดเห็น', 'Comment')}</button>` : ''}
    </div>
    <div class="comments" hidden></div>
  </div>`;
}

const keyOf = (box) => { const [type, id] = box.dataset.social.split(':'); return { p_type: type, p_id: Number(id) }; };

function paintSummary(box, s) {
  const wrap = document.createElement('div');
  wrap.innerHTML = socialBar(box.dataset.social.split(':')[0], box.dataset.social.split(':')[1], s, false, !box.dataset.nocmt);
  const fresh = wrap.firstElementChild;
  box.querySelector('.social-sum').replaceWith(fresh.querySelector('.social-sum'));
  box.querySelector('.social-act').replaceWith(fresh.querySelector('.social-act'));
}

async function loadComments(box) {
  const area = box.querySelector('.comments');
  area.hidden = false;
  area.innerHTML = `<div class="skel" style="height:40px"></div>`;
  const r = await rpc('comments', keyOf(box));
  if (!r.ok) { area.innerHTML = `<p class="muted small">${esc(L(r.th, r.en))}</p>`; return; }
  area.innerHTML = `${r.data.items.map((c) => `<div class="cmt">${avatar(c.avatar, c.name, 32)}
      <div class="cmt-b"><b>${esc(c.name)}</b><p>${esc(c.body)}</p><small>${ago(c.at)}${c.can_delete ? ` · <button class="link" data-cmt-del="${c.id}">${L('ลบ', 'Delete')}</button>` : ''}</small></div></div>`).join('')
    || `<p class="muted small">${L('ยังไม่มีความคิดเห็น เป็นคนแรกเลย', 'No comments yet — be the first')}</p>`}
    <form class="cmt-new" data-cmt-form><input maxlength="500" placeholder="${L('เขียนความคิดเห็น…', 'Write a comment…')}" aria-label="${L('ความคิดเห็น', 'Comment')}">
      <button class="btn primary sm" type="submit">${icon('send', 16)}</button></form>`;
}

let inited = false;
export function initSocial() {
  if (inited) return; inited = true;
  // แตะที่อื่น = ปิดแถบเลือกอีโมจิ (มือถือ)
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.react-wrap')) document.querySelectorAll('.react-wrap.open').forEach((w) => w.classList.remove('open')); });
  document.addEventListener('click', async (e) => {
    const box = e.target.closest('[data-social]');
    if (!box) return;
    e.stopPropagation();
    if (e.target.closest('[data-who]')) { e.preventDefault(); return whoReacted(box); }
    const re = e.target.closest('[data-react]');
    if (re) {
      e.preventDefault();
      const wrap = re.closest('.react-wrap');
      // มือถือ: แตะปุ่มหลัก (ยังไม่เคยกด) = เปิดแถบเลือกอีโมจิ ไม่กดถูกใจทันที
      if (coarse() && re.classList.contains('sact') && re.dataset.react && !wrap.classList.contains('open')) {
        document.querySelectorAll('.react-wrap.open').forEach((w) => w.classList.remove('open'));
        wrap.classList.add('open'); return;
      }
      wrap?.classList.remove('open');
      const kind = re.dataset.react || '';
      if (kind) burst(re, REACTS.find((x) => x[0] === kind)?.[1] || '👍');
      const r = await rpc('react', { ...keyOf(box), p_kind: kind });
      if (report(r)) paintSummary(box, r.data);
      return;
    }
    if (e.target.closest('[data-cmt-toggle]')) {
      const area = box.querySelector('.comments');
      if (area.hidden) loadComments(box); else area.hidden = true;
      return;
    }
    const del = e.target.closest('[data-cmt-del]');
    if (del) {
      const r = await rpc('comment_delete', { p_comment_id: Number(del.dataset.cmtDel) });
      if (report(r, L('ลบแล้ว', 'Deleted'))) { paintSummary(box, r.data); loadComments(box); }
    }
  }, true);
  document.addEventListener('submit', async (e) => {
    const f = e.target.closest('[data-cmt-form]');
    if (!f) return;
    e.preventDefault();
    const box = f.closest('[data-social]'); const inp = f.querySelector('input');
    const body = inp.value.trim();
    if (!body) return;
    inp.disabled = true;
    const r = await rpc('comment_add', { ...keyOf(box), p_body: body });
    inp.disabled = false;
    if (!report(r)) return;
    paintSummary(box, r.data.social); loadComments(box);
  });
}

/** เปิดคอมเมนต์ของแถบที่ตั้ง data-open ไว้ (หน้าอ่านข่าว) */
export function openMarked(root) { $$('[data-social][data-open]', root).forEach(loadComments); }
export { toast };
