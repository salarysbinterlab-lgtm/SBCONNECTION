// js/views/polls.js — โพล/แบบสำรวจสั้น: ตอบ (บางโพลได้แต้ม) · ดูผลตามที่แอดมินตั้ง · โพลทีมเห็นเฉพาะแผนก
import { rpc } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { L, esc, icon, num, date, pick, report, empty, toast, $ } from '../core/ui.js';

const opt = (o) => L(o.th, o.en || o.th);

function card(p) {
  const res = p.results, total = res?.total || 0;
  const body = p.open && !p.voted
    ? `<form class="poll-form" data-poll="${p.id}">${p.options.map((o, i) => `<label class="poll-opt"><input type="${p.multi ? 'checkbox' : 'radio'}" name="c${p.id}" value="${i}"> <span>${esc(opt(o))}</span></label>`).join('')}
        <div class="row" style="margin-top:10px"><small class="muted grow">${p.multi ? L('เลือกได้หลายข้อ', 'Pick one or more') : L('เลือก 1 ข้อ', 'Pick one')} · ${L('ตอบแล้วแก้ไม่ได้', 'Answers are final')}</small>
        <button class="btn primary sm">${L('ส่งคำตอบ', 'Submit')}</button></div></form>`
    : res ? `<div class="poll-res">${p.options.map((o, i) => {
        const n = res.counts[i] || 0, pct = total ? Math.round((100 * n) / total) : 0, mine = (p.my || []).includes(i);
        return `<div class="poll-bar ${mine ? 'mine' : ''}"><i style="width:${pct}%"></i><span>${mine ? icon('check', 13) + ' ' : ''}${esc(opt(o))}</span><b>${pct}%</b></div>`;
      }).join('')}<small class="muted">${L(`ตอบแล้ว ${num(total)} คน`, `${num(total)} responses`)}</small></div>`
    : `<p class="muted small" style="margin:6px 0 0">${p.voted ? L('ขอบคุณที่ตอบ — ผลจะแสดงเมื่อปิดโพล', 'Thanks — results appear when the poll closes') : L('โพลนี้ปิดแล้ว', 'This poll is closed')}</p>`;
  return `<article class="card pad poll ${p.open ? '' : 'closed'}">
    <div class="row wrap" style="gap:6px;margin-bottom:6px">${p.open ? (p.voted ? `<span class="tag ok">${icon('check', 12)} ${L('ตอบแล้ว', 'Answered')}</span>` : `<span class="tag warn">${L('รอคำตอบ', 'Open')}</span>`) : `<span class="tag">${L('ปิดแล้ว', 'Closed')}</span>`}
      ${p.points ? `<span class="tag accent">+${num(p.points)} ${L('แต้ม', 'pts')}</span>` : ''}${p.team ? `<span class="tag ok">${icon('users', 12)} ${L('เฉพาะทีม', 'Team')}</span>` : ''}
      ${p.anonymous ? `<span class="tag" title="${L('แอดมินไม่เห็นว่าใครตอบอะไร', 'Admins cannot see who answered what')}">${icon('lock', 12)} ${L('ไม่แสดงชื่อ', 'Anonymous')}</span>` : ''}
      <span class="grow"></span>${p.closes_at ? `<small class="muted">${p.open ? L('ปิด', 'Closes') : L('ปิดเมื่อ', 'Closed')} ${date(p.closes_at, true)}</small>` : ''}</div>
    <h3 style="margin:4px 0">${esc(pick(p, 'question'))}</h3>${pick(p, 'detail') ? `<p class="muted small" style="white-space:pre-line">${esc(pick(p, 'detail'))}</p>` : ''}
    ${body}</article>`;
}

export default async function polls(view) {
  view.innerHTML = `<div class="page" style="max-width:760px">
    <div class="page-head"><h2>${icon('grid', 26)} ${L('โพลและแบบสำรวจ', 'Polls & surveys')}</h2><span class="spacer"></span></div>
    <div id="list" class="stack"><div class="skel" style="height:180px"></div></div></div>`;
  let items = [];
  const load = async () => {
    const r = await rpc('poll_list');
    if (!report(r) || !view.isConnected) return;
    items = r.data.items;
    const open = items.filter((p) => p.open && !p.voted).length;
    $('#list', view).innerHTML = items.length ? (open ? `<p class="muted small" style="margin:0 4px">${L(`มี ${open} โพลรอคำตอบจากคุณ`, `${open} poll(s) waiting for you`)}</p>` : '') + items.map(card).join('')
      : `<div class="card">${empty(L('ยังไม่มีโพลตอนนี้', 'No polls right now'), 'grid')}</div>`;
  };
  view.addEventListener('submit', async (e) => {
    const f = e.target.closest('[data-poll]'); if (!f) return;
    e.preventDefault();
    const choices = [...f.querySelectorAll('input:checked')].map((i) => Number(i.value));
    if (!choices.length) return toast(L('เลือกคำตอบก่อน', 'Pick an answer first'), 'bad');
    f.querySelector('button').disabled = true;
    const r = await rpc('poll_vote', { p_poll_id: Number(f.dataset.poll), p_choices: choices });
    if (!report(r, r.ok && r.data.points ? L(`ขอบคุณ! +${r.data.points} แต้ม`, `Thanks! +${r.data.points} pts`) : L('ส่งคำตอบแล้ว ขอบคุณ', 'Thanks for answering'))) { f.querySelector('button').disabled = false; return; }
    if (r.data.balance != null) { S.balance = r.data.balance; emit('balance'); }
    load();
  });
  load();
}
