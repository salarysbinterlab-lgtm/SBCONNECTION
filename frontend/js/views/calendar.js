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
      cells += `<div style="min-height:74px;border:1px solid var(--line);border-radius:10px;padding:6px;${key === today ? 'outline:2px solid var(--brand)' : ''};${ev.some((x) => x.kind === 'holiday') ? 'background:color-mix(in srgb, #ef4444 13%, transparent)' : ''}">
        <b class="small">${d}</b>${ev.map((x) => `<div class="small" style="color:${x.kind === 'holiday' ? 'var(--bad)' : 'var(--brand-text)'};line-height:1.25;margin-top:2px">${esc(pick(x, 'label'))}</div>`).join('')}</div>`;
    }
    $('#body', view).innerHTML = `<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px;text-align:left">
      ${head.map((h) => `<div class="muted small" style="text-align:center;font-weight:700">${h}</div>`).join('')}${cells}</div>
      <div class="stack" style="margin-top:18px;--gap:6px">${r.data.items.map((c) => `<div class="list-item"><span class="tag ${c.kind === 'holiday' ? 'bad' : 'accent'}">${Number(c.day.slice(8))}</span><span class="grow">${esc(pick(c, 'label'))}</span></div>`).join('')}</div>`;
  };
  view.addEventListener('click', (e) => {
    if (e.target.closest('#prev')) { m--; if (m < 0) { m = 11; y--; } load(); }
    if (e.target.closest('#next')) { m++; if (m > 11) { m = 0; y++; } load(); }
  });
  load();
}
