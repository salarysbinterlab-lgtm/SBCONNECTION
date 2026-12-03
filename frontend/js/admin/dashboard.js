// js/admin/dashboard.js — ตัวเลขภาพรวม + งานที่รอ
import { rpc } from '../core/api.js';
import { can } from '../core/state.js';
import { L, icon, num, report, $ } from '../core/ui.js';
import { head } from './common.js';

export default async function dashboard(view) {
  view.innerHTML = head('grid', L('แดชบอร์ด', 'Dashboard')) + '<div class="kpis" id="k"><div class="skel"></div></div><div id="todo" style="margin-top:20px"></div>';
  const r = await rpc('adm_dashboard');
  if (!report(r)) return;
  const d = r.data;
  const k = [
    ['users', L('พนักงานที่ใช้งาน', 'Active employees'), d.employees_active],
    ['check', L('เช็คอินวันนี้', 'Check-ins today'), d.checkins_today],
    ['user', L('เข้าใช้วันนี้', 'Signed in today'), d.logins_today],
    ['coin', L('แต้มที่แจกเดือนนี้', 'Points given this month'), d.points_month],
    ['star', L('แต้มคงค้างทั้งระบบ', 'Points outstanding'), d.points_outstanding],
  ];
  $('#k', view).innerHTML = k.map(([ic, t, v]) => `<div class="card kpi">${icon(ic, 22)}<b>${num(v)}</b><span>${t}</span></div>`).join('');
  $('#todo', view).innerHTML = `<div class="kpis">
    ${can('missions.review') ? `<a class="card kpi" href="#/submissions" style="color:inherit">${icon('target', 22)}<b>${num(d.missions_pending)}</b><span>${L('ภารกิจรอตรวจ', 'Submissions to review')}</span></a>` : ''}
    ${can('redemptions.manage') ? `<a class="card kpi" href="#/redemptions" style="color:inherit">${icon('gift', 22)}<b>${num(d.redemptions_pending)}</b><span>${L('การแลกรอดำเนินการ', 'Redemptions pending')}</span></a>` : ''}
  </div>`;
}
