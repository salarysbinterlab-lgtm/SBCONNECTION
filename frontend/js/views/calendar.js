// js/views/calendar.js — ปฏิทินวันหยุด/กิจกรรมบริษัท รายเดือน
import { rpc } from '../core/api.js';
import { L, esc, icon, pick, report, lang, $ } from '../core/ui.js';

export default async function calendar(view) {
  const now = new Date(Date.now() + 7 * 3600e3);
  let y = now.getUTCFullYear(), m = now.getUTCMonth();
  view.innerHTML = `<div class="page" style="max-width:900px">
    <div class="page-head"><h2>${icon('calendar', 26)} ${L('ปฏิทิน', 'Calendar')}</h2><img class="head-art" src="img/ui/card-calendar.webp" alt="" aria-hidden="true" loading="lazy"><span class="spacer"></span>
      <button class="icon-btn" id="prev">${icon('left')}</button><b id="title" style="min-width:160px;text-align:center"></b><button class="icon-btn" id="next">${icon('right')}</button></div>
    <div class="card pad" id="body"></div></div>`;
  const pad = (n) => String(n).padStart(2, '0');
  const load = async () => {
    const first = `${y}-${pad(m + 1)}-01`;
    const last = `${y}-${pad(m + 1)}-${pad(new Date(Date.UTC(y, m + 1, 0)).getUTCDate())}`;
    $('#title', view).textContent = new Date(Date.UTC(y, m, 1)).toLocaleDateString(lang() === 'en' ? 'en-GB' : 'th-TH', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const r = await rpc('calendar', { p_from: first, p_to: last });
    if (!report(r) || !view.isConnected) return;
    const byDay = {};
    r.data.items.forEach((c) => (byDay[c.day] = byDay[c.day] || []).push(c));
    const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const start = new Date(Date.UTC(y, m, 1)).getUTCDay();
    const head = (lang() === 'en' ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']);
    const today = now.toISOString().slice(0, 10);
    let cells = '';
    for (let i = 0; i < start; i++) cells += '<div></div>';
    for (let d = 1; d <= days; d++) {
      const key = `${y}-${pad(m + 1)}-${pad(d)}`;
      const ev = byDay[key] || [];
      cells += `<div class="cal-day ${key === today ? 'today' : ''} ${ev.some((x) => x.kind === 'holiday') ? 'holiday' : ''} ${ev.length ? 'has' : ''}">
        <b class="small">${d}</b>${ev.map((x) => `<div class="cal-ev ${x.kind}">${x.time ? `<span class="t">${esc(x.time)}</span> ` : ''}${esc(pick(x, 'label'))}</div>`).join('')}</div>`;
    }
    $('#body', view).innerHTML = `<div class="cal-grid">
      ${head.map((h) => `<div class="cal-h">${h}</div>`).join('')}${cells}</div>
      <div class="stack cal-list">${r.data.items.map((c) => `<div class="list-item ${c.day === today ? 'today' : ''}"><span class="tag ${c.kind === 'holiday' ? 'bad' : 'accent'}">${Number(c.day.slice(8))}</span>
        <span class="grow"><b>${esc(pick(c, 'label'))}</b>${c.time ? ` <span class="muted small">· ${esc(c.time)}</span>` : ''}
        ${c.note ? `<small class="muted" style="display:block;white-space:pre-line">${esc(c.note)}</small>` : ''}</span></div>`).join('')
        || `<p class="muted small t-center">${L('เดือนนี้ยังไม่มีวันหยุดหรือนัดหมาย', 'Nothing this month')}</p>`}</div>`;
  };
  view.addEventListener('click', (e) => {
    if (e.target.closest('#prev')) { m--; if (m < 0) { m = 11; y--; } load(); }
    if (e.target.closest('#next')) { m++; if (m > 11) { m = 0; y++; } load(); }
  });
  load();
}
