// js/views/history.js — ประวัติแต้มของฉัน (ได้ / ใช้ / คงเหลือหลังรายการ)
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, pick, report, empty, $ } from '../core/ui.js';

export default async function history(view) {
  view.innerHTML = `<div class="page" style="max-width:820px">
    <div class="page-head"><h2>${icon('history', 26)} ${L('ประวัติแต้ม', 'Points history')}</h2></div>
    <div class="card pad"><div id="list"><div class="skel"></div></div><div id="more" style="text-align:center;margin-top:12px"></div></div></div>`;
  let items = [];
  const load = async (before) => {
    const r = await rpc('my_history', { p_limit: 50, p_before_id: before || null });
    if (!report(r) || !view.isConnected) return;
    items = before ? items.concat(r.data.items) : r.data.items;
    $('#list', view).innerHTML = items.length ? items.map((x) => `<div class="list-item">
        <span class="av" style="--s:38px;--c:${x.delta > 0 ? 'var(--ok)' : 'var(--bad)'}">${icon(x.delta > 0 ? 'plus' : 'gift', 18)}</span>
        <div class="grow"><b>${esc(pick(x, 'label'))}</b>${x.note ? `<br><span class="small muted">${esc(x.note)}</span>` : ''}<br><small class="muted">${date(x.at, true)}</small></div>
        <div style="text-align:right"><b style="color:${x.delta > 0 ? 'var(--ok)' : 'var(--bad)'}">${x.delta > 0 ? '+' : ''}${num(x.delta)}</b><br><small class="muted">${L('คงเหลือ', 'Bal.')} ${num(x.balance)}</small></div></div>`).join('')
      : empty(L('ยังไม่มีรายการแต้ม', 'No points activity yet'), 'coin');
    $('#more', view).innerHTML = r.data.items.length === 50 ? `<button class="btn" id="m">${L('โหลดเพิ่ม', 'Load more')}</button>` : '';
  };
  view.addEventListener('click', (e) => { if (e.target.closest('#m')) load(items.at(-1)?.id); });
  load();
}
