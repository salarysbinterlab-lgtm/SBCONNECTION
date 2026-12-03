// js/admin/notify.js — ส่งแจ้งเตือนถึงทุกคนหรือรายคน
import { rpc } from '../core/api.js';
import { L, icon, report, confirmBox, $ } from '../core/ui.js';
import { head } from './common.js';

export default async function notify(view) {
  view.innerHTML = head('bell', L('ส่งแจ้งเตือน', 'Send notification')) + `
    <form class="card pad" id="f" style="max-width:640px">
      <label class="f"><span>${L('ถึง', 'To')}</span><select class="input" id="to"><option value="">${L('ทุกคน', 'Everyone')}</option><option value="one">${L('รายคน (รหัสพนักงาน)', 'One person (employee ID)')}</option></select></label>
      <label class="f hide" id="empWrap"><span>${L('รหัสพนักงาน', 'Employee ID')}</span><input class="input" id="emp"></label>
      <label class="f"><span>${L('หัวข้อ (ไทย)', 'Title (Thai)')} *</span><input class="input" id="t" maxlength="200"></label>
      <label class="f"><span>${L('หัวข้อ (อังกฤษ)', 'Title (English)')}</span><input class="input" id="te" maxlength="200"></label>
      <label class="f"><span>${L('ข้อความ (ไทย)', 'Message (Thai)')}</span><textarea class="input" id="b"></textarea></label>
      <label class="f"><span>${L('ข้อความ (อังกฤษ)', 'Message (English)')}</span><textarea class="input" id="be"></textarea></label>
      <button class="btn primary">${icon('send', 16)} ${L('ส่ง', 'Send')}</button></form>`;
  $('#to', view).onchange = (e) => $('#empWrap', view).classList.toggle('hide', e.target.value !== 'one');
  $('#f', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const one = $('#to', view).value === 'one';
    const emp = one ? $('#emp', view).value.trim() : '';
    if (one && !emp) return;
    if (!one && !(await confirmBox(L('ส่งถึงทุกคน?', 'Send to everyone?'), $('#t', view).value))) return;
    const r = await rpc('adm_notify', { p_emp_id: emp || null, p_title: $('#t', view).value.trim(), p_body: $('#b', view).value.trim() || null,
      p_title_en: $('#te', view).value.trim() || null, p_body_en: $('#be', view).value.trim() || null });
    if (report(r, L('ส่งแล้ว', 'Sent'))) e.target.reset();
  });
}
