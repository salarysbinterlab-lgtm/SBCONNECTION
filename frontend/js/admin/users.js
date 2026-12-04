// js/admin/users.js — พนักงานและบัญชี
// ชื่อ/แผนก/ตำแหน่ง/อีเมล/สถานะ แก้ใน Sheet (EMPLOYEES) · ที่นี่: ออกรหัสชั่วคราว ล็อกบัญชี เปลี่ยน role ปรับแต้ม
import { rpc, requestId } from '../core/api.js';
import { S, can } from '../core/state.js';
import { L, esc, icon, avatar, num, ago, report, modal, confirmBox, toast, $ } from '../core/ui.js';
import { head, table } from './common.js';

const ROLES = [['user', 'พนักงาน / Employee'], ['manager', 'หัวหน้า / Manager'], ['exec', 'ผู้บริหาร / Executive'],
  ['admin', 'แอดมิน / Admin'], ['admin_it', 'IT Admin'], ['dev', 'Dev / Owner']];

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
        `<div class="row">${avatar(u.avatar, u.name, 34)}<div><b>${esc(u.name)}</b><br><small class="muted">${esc(u.emp_id)}${u.email ? ' · ' + esc(u.email) : ''}</small></div></div>`,
        esc(u.dept_th || '-'), `<span class="tag accent">${esc(u.role)}</span>`, num(u.balance),
        u.last_login ? ago(u.last_login) : '<span class="muted">-</span>',
        u.locked ? `<span class="tag bad">${L('ล็อก', 'Locked')}</span>` : u.has_password ? `<span class="tag ok">${L('ตั้งรหัสแล้ว', 'Active')}</span>` : `<span class="tag warn">${L('ยังไม่ตั้งรหัส', 'No password yet')}</span>`,
        u.emp_id === S.me.emp_id ? `<span class="muted small">${L('คุณ', 'You')}</span>` : `<button class="btn sm" data-u="${esc(u.emp_id)}">${L('จัดการ', 'Manage')}</button>`,
      ]));
  };
  view.addEventListener('input', (e) => { if (e.target.id === 'q') { clearTimeout(tm); tm = setTimeout(load, 300); } });
  view.addEventListener('change', (e) => { if (['dept', 'st'].includes(e.target.id)) load(); });
  view.addEventListener('click', (e) => { const b = e.target.closest('[data-u]'); if (b) manage(items.find((u) => u.emp_id === b.dataset.u), load); });
  load();
}

async function manage(u, reload) {
  const canManage = can('users.manage'), canPts = can('points.adjust');
  await modal({
    title: u.name, wide: true,
    body: `<div class="row" style="margin-bottom:14px">${avatar(u.avatar, u.name, 56)}<div><b>${esc(u.emp_id)}</b> · ${esc(u.dept_th || '')} · ${esc(u.pos_th || '')}<br>
        <small class="muted">${esc(u.email || L('ไม่มีอีเมล', 'No email'))} · ${L('แต้ม', 'Points')} ${num(u.balance)}</small></div></div>
      <div class="set-row"><div class="grow"><h4>${L('บัตรพนักงาน', 'Employee card')}</h4><p>${L('ดูบัตร 3 มิติ (แตะพลิกดูด้านหลัง)', '3D card — tap to flip')}</p></div>
        <button class="btn" data-a="card">${icon('user', 16)} ${L('ดูบัตร', 'View card')}</button></div>
      ${canManage ? `
      <div class="set-row"><div class="grow"><h4>${L('ออกรหัสผ่านชั่วคราว', 'Issue temporary password')}</h4><p>${L('ใช้ได้ 72 ชม. ผู้ใช้ต้องตั้งรหัสใหม่ · ตัดการเข้าใช้เดิมทุกเครื่อง', 'Valid 72 h, must be changed at sign-in. Signs out all devices.')}</p></div>
        <button class="btn" data-a="temp">${icon('lock', 16)} ${L('ออกรหัส', 'Issue')}</button></div>
      <div class="set-row"><div class="grow"><h4>${u.locked ? L('ปลดล็อกบัญชี', 'Unlock account') : L('ล็อกบัญชี', 'Lock account')}</h4><p>${L('ล็อก = เข้าระบบไม่ได้ทันที (ใช้ตอนฉุกเฉิน)', 'Locked accounts cannot sign in (emergency use)')}</p></div>
        <button class="btn ${u.locked ? '' : 'danger'}" data-a="lock">${u.locked ? L('ปลดล็อก', 'Unlock') : L('ล็อก', 'Lock')}</button></div>
      <div class="set-row"><div class="grow"><h4>Role</h4><p>${L('ให้สิทธิ์ได้ไม่เกินระดับของคุณ', 'Cannot grant above your own level')}</p></div>
        <select class="input" id="role" style="width:auto">${ROLES.map(([v, t]) => `<option value="${v}" ${u.role === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <button class="btn" data-a="role">${L('บันทึก', 'Save')}</button></div>` : ''}
      ${canPts ? `<div class="set-row"><div class="grow"><h4>${L('ปรับแต้ม', 'Adjust points')}</h4><p>${L('บวกหรือลบ พร้อมเหตุผล (บันทึกใน log)', 'Positive or negative, with a reason (logged)')}</p></div>
        <input class="input" type="number" id="pd" placeholder="+10 / -5" style="width:110px"><input class="input" id="pn" placeholder="${L('เหตุผล', 'Reason')}" style="width:200px">
        <button class="btn" data-a="pts">${L('ปรับ', 'Apply')}</button></div>` : ''}`,
    onOpen: (box, close) => box.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'card') {
        const [{ idCardHtml, wireIdCards }, pr] = await Promise.all([import('../core/idcard.js'), rpc('profile', { p_emp: u.emp_id })]);
        if (!report(pr)) return;
        return modal({ title: L('บัตรพนักงาน', 'Employee card'), body: idCardHtml(pr.data), onOpen: (m) => wireIdCards(m) });
      }
      if (a === 'temp') {
        if (!(await confirmBox(L('ออกรหัสชั่วคราว?', 'Issue temporary password?'), L('รหัสเดิมยังใช้ได้ แต่จะถูกออกจากระบบทุกเครื่อง', 'Current sessions will be signed out')))) return;
        const r = await rpc('adm_user_issue_temp', { p_emp_id: u.emp_id });
        if (!report(r)) return;
        close();
        modal({ title: L('รหัสชั่วคราว', 'Temporary password'),
          body: `<p>${L('แจ้งรหัสนี้ให้พนักงานโดยตรง (แสดงครั้งเดียว)', 'Give this to the employee directly (shown once)')}</p>
            <div class="card pad" style="font-size:1.6rem;font-weight:800;letter-spacing:.08em;text-align:center;user-select:all">${esc(r.data.temp_password)}</div>
            <p class="muted small" style="margin-top:10px">${L(`ใช้ได้ ${r.data.hours} ชั่วโมง`, `Valid for ${r.data.hours} hours`)}</p>`,
          actions: [{ label: L('คัดลอก', 'Copy'), run: async () => { await navigator.clipboard?.writeText(r.data.temp_password); toast(L('คัดลอกแล้ว', 'Copied')); return false; } }, { label: L('ปิด', 'Close'), kind: 'primary' }] });
      }
      if (a === 'lock') {
        if (!u.locked && !(await confirmBox(L('ล็อกบัญชีนี้?', 'Lock this account?'), u.name, L('ล็อก', 'Lock'), 'danger'))) return;
        if (report(await rpc('adm_user_lock', { p_emp_id: u.emp_id, p_locked: !u.locked }), L('บันทึกแล้ว', 'Saved'))) { close(); reload(); }
      }
      if (a === 'role') {
        if (report(await rpc('adm_user_set_role', { p_emp_id: u.emp_id, p_role: box.querySelector('#role').value }), L('เปลี่ยน role แล้ว', 'Role updated'))) { close(); reload(); }
      }
      if (a === 'pts') {
        const d = Number(box.querySelector('#pd').value), n = box.querySelector('#pn').value.trim();
        if (!d || !n) return toast(L('ใส่จำนวนและเหตุผล', 'Enter amount and reason'), 'bad');
        if (report(await rpc('adm_points_adjust', { p_emp_id: u.emp_id, p_delta: d, p_note: n, p_request_id: requestId() }), L('ปรับแต้มแล้ว', 'Points adjusted'))) { close(); reload(); }
      }
    }),
  });
}
