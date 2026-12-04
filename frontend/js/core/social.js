// js/core/social.js — รีแอคชัน + คอมเมนต์ (ใช้ร่วม: ฟีดหน้าแรก / หน้าข่าว)
// วางแถบด้วย socialBar(type, id, social) แล้วเรียก initSocial() ครั้งเดียว (ฟังคลิกระดับ document)
import { rpc } from './api.js';
import { L, esc, icon, avatar, ago, num, report, toast, $, $$ } from './ui.js';

export const REACTS = [
  ['like', '👍', 'ถูกใจ', 'Like'], ['love', '❤️', 'รักเลย', 'Love'], ['haha', '😂', 'ขำ', 'Haha'],
  ['wow', '😮', 'ว้าว', 'Wow'], ['clap', '👏', 'ปรบมือ', 'Applause'], ['fire', '🔥', 'สุดยอด', 'Fire'],
];
const EMOJI = Object.fromEntries(REACTS.map((r) => [r[0], r[1]]));

function chips(s) {
  const c = s?.counts || {};
  return REACTS.filter(([k]) => c[k]).map(([k, e]) => `<span class="rchip ${s.mine === k ? 'mine' : ''}">${e} ${num(c[k])}</span>`).join('');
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
  document.addEventListener('click', async (e) => {
    const box = e.target.closest('[data-social]');
    if (!box) return;
    e.stopPropagation();
    const re = e.target.closest('[data-react]');
    if (re) {
      e.preventDefault();
      const r = await rpc('react', { ...keyOf(box), p_kind: re.dataset.react || '' });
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
