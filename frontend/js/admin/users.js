// js/admin/users.js — พนักงานและบัญชี
// ชื่อ/แผนก/ตำแหน่ง/อีเมล/สถานะ แก้ใน Sheet (EMPLOYEES) · ที่นี่: ออกรหัสชั่วคราว ล็อกบัญชี เปลี่ยน role ปรับแต้ม
import { rpc } from '../core/api.js';
import { L, esc, icon, avatar, num, ago, report, $ } from '../core/ui.js';
import { head, table } from './common.js';

export default async function users(view) {
  view.innerHTML = head('users', L('พนักงานและบัญชี', 'Employees & accounts')) + `
    <p class="muted small">${icon('info', 14)} ${L('ข้อมูลพนักงานแก้ที่ Google Sheet แท็บ EMPLOYEES (ระบบซิงก์ทุก 10 นาที) · หน้านี้จัดการบัญชีและสิทธิ์', 'Employee data is edited in the Google Sheet (EMPLOYEES tab, synced every 10 min). This page manages accounts and roles.')}</p>
    <div class="toolbar"><input class="input" id="q" placeholder="${L('ค้นหา ชื่อ/รหัส/อีเมล', 'Search name/ID/email')}">
      <select class="input" id="dept"><option value="">${L('ทุกแผนก', 'All departments')}</option></select>
      <select class="input" id="st"><option value="active">${L('ใช้งาน', 'Active')}</option><option value="inactive">${L('พ้นสภาพ', 'Inactive')}</option><option value="">${L('ทั้งหมด', 'All')}</option></select>
      <span class="grow"></span><span class="muted small" id="total"></span></div>
    <div class="card pad" id="list"><div class="skel"></div></div>`;
  let items = [], deptsLoaded = false, tm;
  const load = async () => {
    const r = await rpc('adm_users', { p_q: $('#q', view).value.trim() || null, p_dept_id: Number($('#dept', view).value) || null,
      p_status: $('#st', view).value || null, p_limit: 300 });
    if (!report(r) || !view.isConnected) return;
    items = r.data.items;
    if (!deptsLoaded) { deptsLoaded = true; $('#dept', view).insertAdjacentHTML('beforeend', r.data.departments.map((d) => `<option value="${d.id}">${esc(d.name_th)}</option>`).join('')); }
    $('#total', view).textContent = `${num(r.data.total)} ${L('คน', 'people')}`;
    $('#list', view).innerHTML = table([L('พนักงาน', 'Employee'), L('แผนก', 'Department'), 'Role', L('แต้ม', 'Points'), L('เข้าล่าสุด', 'Last sign-in'), L('บัญชี', 'Account'), ''],
      items.map((u) => [
        `<a class="row ud-rowlink" href="#/user/${esc(u.emp_id)}">${avatar(u.avatar, u.name, 34)}<div><b>${esc(u.name)}</b><br><small class="muted">${esc(u.emp_id)}${u.email ? ' · ' + esc(u.email) : ''}</small></div></a>`,
        esc(u.dept_th || '-'), `<span class="tag accent">${esc(u.role)}</span>`, num(u.balance),
        u.last_login ? ago(u.last_login) : '<span class="muted">-</span>',
        u.locked ? `<span class="tag bad">${L('ล็อก', 'Locked')}</span>` : u.has_password ? `<span class="tag ok">${L('ตั้งรหัสแล้ว', 'Active')}</span>` : `<span class="tag warn">${L('ยังไม่ตั้งรหัส', 'No password yet')}</span>`,
        `<a class="btn sm" href="#/user/${esc(u.emp_id)}">${L('ดูข้อมูล', 'Open')}</a>`,
      ]));
  };
  view.addEventListener('input', (e) => { if (e.target.id === 'q') { clearTimeout(tm); tm = setTimeout(load, 300); } });
  view.addEventListener('change', (e) => { if (['dept', 'st'].includes(e.target.id)) load(); });
  load();
}
