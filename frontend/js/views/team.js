// js/views/team.js — ทีมของฉัน (คนในแผนก + สถานะออนไลน์) และค้นหาเพื่อนร่วมงานทั้งบริษัท
import { rpc } from '../core/api.js';
import { L, esc, icon, avatar, pick, presenceText, report, empty, $ } from '../core/ui.js';
import { go } from '../core/router.js';

const card = (m) => `<div class="list-item" data-person="${esc(m.emp_id)}" style="cursor:pointer">${avatar(m.avatar, m.name, 44, m.presence)}
  <div class="grow"><b>${esc(m.name)}</b>${m.nick_th ? ` <span class="muted">(${esc(m.nick_th)})</span>` : ''}<br>
  <small class="muted">${esc(pick(m, 'pos') || '')}${m.dept_th ? ' · ' + esc(pick(m, 'dept')) : ''} · ${presenceText(m.presence)}</small></div>
  <button class="btn sm" data-dm="${esc(m.emp_id)}">${icon('chat', 16)} ${L('แชท', 'Chat')}</button></div>`;

export default async function team(view, mode) {
  view.innerHTML = `<div class="page" style="max-width:900px">
    <div class="page-head"><h2>${icon('users', 26)} ${L('ทีมของฉัน', 'My team')}</h2><span class="spacer"></span><span id="room"></span></div>
    <div class="card pad" style="margin-bottom:var(--gap)">
      <label class="f" style="margin:0"><span>${L('ค้นหาเพื่อนร่วมงานทั้งบริษัท', 'Search everyone in the company')}</span>
      <input class="input" id="q" placeholder="${L('ชื่อ ชื่อเล่น รหัส หรือแผนก', 'Name, nickname, ID or department')}" autocomplete="off" ${mode === 'search' ? 'autofocus' : ''}></label>
      <div id="res"></div></div>
    <div class="card pad"><p class="card-title" id="dept">${L('คนในแผนก', 'Department')}</p><div id="list"><div class="skel"></div></div></div></div>`;
  if (mode === 'search') setTimeout(() => $('#q', view)?.focus(), 50);
  let tm;
  $('#q', view).addEventListener('input', (e) => {
    clearTimeout(tm);
    const q = e.target.value.trim();
    if (!q) { $('#res', view).innerHTML = ''; return; }
    tm = setTimeout(async () => {
      const r = await rpc('people_search', { p_q: q, p_limit: 30 });
      if (!view.isConnected) return;
      $('#res', view).innerHTML = r.ok && r.data.items.length ? r.data.items.map(card).join('') : `<p class="muted small" style="margin-top:10px">${L('ไม่พบ', 'No match')}</p>`;
    }, 250);
  });
  view.addEventListener('click', (e) => {
    const r = e.target.closest('[data-room]'); if (r) return go('chat/' + encodeURIComponent(r.dataset.room));
    const d = e.target.closest('[data-dm]'); if (d) { e.stopPropagation(); go('chat/with/' + encodeURIComponent(d.dataset.dm)); }
  });
  const t = await rpc('my_team');
  if (!report(t) || !view.isConnected) return;
  $('#dept', view).textContent = `${L('คนในแผนก', 'Department')} ${pick(t.data, 'dept') || ''} · ${t.data.members.length} ${L('คน', 'people')}`;
  if (t.data.room) $('#room', view).innerHTML = `<button class="btn primary" data-room="${esc(t.data.room)}">${icon('chat', 18)} ${L('แชทกลุ่มทีม', 'Team chat')}</button>`;
  const others = t.data.members.filter((m) => !m.me);
  $('#list', view).innerHTML = others.length ? others.map(card).join('') : empty(L('ยังไม่มีเพื่อนในแผนกเดียวกัน (แผนกมาจาก Sheet)', 'No teammates yet'), 'users');
}
