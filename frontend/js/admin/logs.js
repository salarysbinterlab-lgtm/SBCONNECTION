// js/admin/logs.js — บันทึกกิจกรรมทั้งระบบ (ฉบับเต็มรายเดือนอยู่ใน Google Sheet)
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, pick, report, modal, $ } from '../core/ui.js';
import { head, table } from './common.js';

export default async function logs(view) {
  view.innerHTML = head('history', L('บันทึกกิจกรรม', 'Activity log')) + `
    <div class="toolbar"><input class="input" id="emp" placeholder="${L('รหัสพนักงาน', 'Employee ID')}"><input class="input" id="code" placeholder="${L('รหัสเหตุการณ์ เช่น LOGIN', 'Event code e.g. LOGIN')}">
      <button class="btn" id="go">${icon('search', 16)} ${L('ค้นหา', 'Search')}</button></div>
    <div class="card pad"><div id="list"><div class="skel"></div></div><div id="more" style="text-align:center;margin-top:12px"></div></div>`;
  let items = [];
  const load = async (before) => {
    const r = await rpc('adm_logs', { p_emp_id: $('#emp', view).value.trim() || null, p_code: $('#code', view).value.trim().toUpperCase() || null,
      p_limit: 100, p_before_id: before || null });
    if (!report(r) || !view.isConnected) return;
    items = before ? items.concat(r.data.items) : r.data.items;
    $('#list', view).innerHTML = table([L('เวลา', 'Time'), L('เหตุการณ์', 'Event'), L('พนักงาน', 'Employee'), L('ผู้ทำ', 'Actor'), L('แต้ม', 'Pts'), L('อ้างอิง', 'Ref'), ''],
      items.map((x) => [date(x.at, true), `<b>${esc(pick(x, 'label'))}</b><br><small class="muted">${esc(x.code)}</small>`, esc(x.emp_id || '-'), esc(x.actor || ''),
        x.points == null ? '' : (x.points > 0 ? '+' : '') + num(x.points), esc([x.ref_type, x.ref_id].filter(Boolean).join(':')),
        `<button class="btn sm ghost" data-d="${x.id}">${icon('info', 14)}</button>`]));
    $('#more', view).innerHTML = r.data.items.length === 100 ? `<button class="btn" id="m">${L('โหลดเพิ่ม', 'Load more')}</button>` : '';
  };
  view.addEventListener('click', (e) => {
    if (e.target.closest('#go')) return load();
    if (e.target.closest('#m')) return load(items.at(-1)?.id);
    const d = e.target.closest('[data-d]');
    if (d) { const x = items.find((i) => i.id === Number(d.dataset.d)); modal({ title: x.code, wide: true, body: `<pre style="white-space:pre-wrap;font-size:.85em">${esc(JSON.stringify(x, null, 2))}</pre>` }); }
  });
  view.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.toolbar input')) load(); });
  load();
}
