// js/admin/empform.js — ฟอร์มเพิ่ม/แก้พนักงาน + จัดการแผนก/ตำแหน่ง (#0094)
// ข้อมูลหลักอยู่ในฐาน · Sheet EMPLOYEES รับค่าที่แก้ในแอปเองทุก 10 นาที
// แอดมินตั้ง role ได้: user manager exec hr admin · admin_it / dev = dev เท่านั้น · บัญชี dev แก้ได้เฉพาะ dev
import { rpc, errText } from '../core/api.js';
import { L, esc, icon, modal, toast } from '../core/ui.js';

const isEn = () => document.documentElement.lang === 'en';
const nm = (x) => (isEn() && x.name_en) || x.name_th;
const NEW = '__new';

function opts(list, cur, kind) {
  const act = list.filter((x) => x.active || x.id === cur);
  return `<option value="">${L('— ไม่ระบุ —', '— None —')}</option>`
    + act.map((x) => `<option value="${x.id}" ${x.id === cur ? 'selected' : ''}>${esc(nm(x))}${x.active ? '' : L(' (ปิดใช้)', ' (inactive)')}</option>`).join('')
    + `<option value="${NEW}">${kind === 'dept' ? L('+ เพิ่มแผนกใหม่…', '+ New department…') : L('+ เพิ่มตำแหน่งใหม่…', '+ New position…')}</option>`;
}

const inp = (k, label, v, extra = '') => `<label class="f"><span>${label}</span><input class="input" name="${k}" value="${esc(v ?? '')}" ${extra}></label>`;

function showErr(m, r) {
  const b = m.querySelector('.form-err');
  b.innerHTML = `${icon('info', 16)} ${esc(typeof r === 'string' ? r : errText(r, isEn() ? 'en' : 'th'))}`;
  b.classList.add('show');
  b.scrollIntoView({ block: 'nearest' });
}

/** เพิ่ม (empId ว่าง) หรือแก้ข้อมูลพนักงาน · คืน true เมื่อบันทึกแล้ว */
export async function openEmpForm(empId = null) {
  const f = await rpc('adm_emp_form', { p_emp_id: empId });
  if (!f.ok) { toast(errText(f, isEn() ? 'en' : 'th'), 'bad'); return false; }
  const d = f.data, e = d.emp || {}, add = !empId;
  const lists = { dept: d.departments, pos: d.positions };
  const roles = d.roles.slice();
  if (e.role && !roles.some((x) => x.role === e.role)) roles.push({ role: e.role, label_th: e.role, label_en: e.role });
  const roleSel = `<select class="input" name="role" ${d.can_role ? '' : 'disabled'}>${roles.map((x) =>
    `<option value="${esc(x.role)}" ${(e.role || 'user') === x.role ? 'selected' : ''}>${esc(isEn() ? x.label_en : x.label_th)}</option>`).join('')}</select>`;
  const roleNote = d.can_role ? '' : `<small class="muted">${empId && e.emp_id && d.is_dev === false && ['admin_it', 'dev'].includes(e.role)
    ? L('เปลี่ยน role ของบัญชีนี้ได้เฉพาะ Dev', 'Only Dev can change this account\'s role')
    : L('เปลี่ยน role ของตัวเองไม่ได้', 'You cannot change your own role')}</small>`;

  const body = `<form id="ef" autocomplete="off">
    <div class="form-err"></div>
    ${add ? `<p class="muted small ef-note">${icon('info', 14)} ${L('บันทึกแล้วระบบสร้างรหัสผ่านครั้งแรกให้ (แสดงครั้งเดียว) · รูปโปรไฟล์ใช้ตัวอักษรย่อจนกว่าพนักงานจะตั้งเอง',
      'A first-time password is generated on save (shown once). The profile picture uses initials until the employee sets one.')}</p>` : ''}
    <div class="ef-grid">
      ${inp('emp_id', L('รหัสพนักงาน (ใช้เข้าสู่ระบบ) *', 'Employee ID (sign-in) *'), e.emp_id, add ? 'autofocus maxlength="30" pattern="[A-Za-z0-9._-]+" autocapitalize="characters"' : 'disabled')}
      <label class="f"><span>Role</span>${roleSel}${roleNote}</label>
      ${inp('first_th', L('ชื่อ (ไทย) *', 'First name (TH) *'), e.first_th)}
      ${inp('last_th', L('นามสกุล (ไทย)', 'Last name (TH)'), e.last_th)}
      ${inp('first_en', L('ชื่อ (อังกฤษ)', 'First name (EN)'), e.first_en)}
      ${inp('last_en', L('นามสกุล (อังกฤษ)', 'Last name (EN)'), e.last_en)}
      ${inp('nick_th', L('ชื่อเล่น (ไทย)', 'Nickname (TH)'), e.nick_th)}
      ${inp('nick_en', L('ชื่อเล่น (อังกฤษ)', 'Nickname (EN)'), e.nick_en)}
      <label class="f"><span>${L('แผนก', 'Department')}</span><select class="input" name="dept_id" data-kind="dept">${opts(lists.dept, e.dept_id, 'dept')}</select></label>
      <label class="f"><span>${L('ตำแหน่ง', 'Position')}</span><select class="input" name="position_id" data-kind="pos">${opts(lists.pos, e.position_id, 'pos')}</select></label>
      ${inp('phone', L('เบอร์โทร', 'Phone'), e.phone, 'type="tel" inputmode="tel" maxlength="30"')}
      ${inp('email', L('อีเมล', 'Email'), e.email, 'type="email" inputmode="email" maxlength="120"')}
      ${inp('start_date', L('วันเริ่มงาน', 'Start date'), e.start_date, 'type="date"')}
      ${inp('birth_date', L('วันเกิด (แอปโชว์แค่วัน/เดือน)', 'Birthday (day/month shown)'), e.birth_date, 'type="date"')}
    </div></form>`;

  return modal({
    title: add ? L('เพิ่มพนักงาน', 'Add employee') : L('แก้ไขข้อมูลพนักงาน', 'Edit employee'),
    body, wide: true,
    onOpen: (m) => m.addEventListener('change', async (ev) => {
      const sel = ev.target.closest('select[data-kind]');
      if (!sel || sel.value !== NEW) return;
      const kind = sel.dataset.kind, prev = sel.dataset.prev || '';
      const r = await masterEdit(kind, null);
      if (r) { lists[kind] = r.list; sel.innerHTML = opts(r.list, r.id, kind); }
      else sel.value = prev;
      sel.dataset.prev = sel.value;
    }),
    actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, {
      label: add ? L('เพิ่มพนักงาน', 'Add employee') : L('บันทึก', 'Save'), kind: 'primary',
      run: async (m) => {
        const fm = m.querySelector('#ef'), g = (k) => fm.elements[k]?.value.trim() ?? '';
        const data = {};
        for (const k of ['emp_id', 'first_th', 'last_th', 'nick_th', 'first_en', 'last_en', 'nick_en', 'phone', 'email', 'start_date', 'birth_date']) data[k] = g(k);
        for (const k of ['dept_id', 'position_id']) data[k] = g(k) && g(k) !== NEW ? Number(g(k)) : null;
        data.role = fm.elements.role.value;
        if (add && !/^[A-Za-z0-9._-]{1,30}$/.test(data.emp_id)) return showErr(m, L('รหัสพนักงานใช้ได้เฉพาะ A-Z 0-9 . _ - ยาวไม่เกิน 30 ตัว', 'Employee ID: A-Z 0-9 . _ - only (max 30)')), false;
        if (!data.first_th && !data.first_en) return showErr(m, L('ต้องมีชื่อไทยหรือชื่ออังกฤษ', 'Thai or English first name is required')), false;
        const r = await rpc('adm_emp_save', { p_emp_id: empId, p_data: data });
        if (!r.ok) return showErr(m, r), false;
        if (r.data.temp_password) showFirstPassword(r.data);
        else toast(L('บันทึกแล้ว', 'Saved'));
        return true;
      },
    }],
  });
}

function showFirstPassword(d) {
  modal({
    title: L('รหัสผ่านครั้งแรก', 'First-time password'),
    body: `<p>${L(`เพิ่ม <b>${esc(d.emp_id)}</b> แล้ว · แจ้งรหัสนี้ให้พนักงานโดยตรง (แสดงครั้งเดียว)`, `<b>${esc(d.emp_id)}</b> added. Give this password to the employee directly (shown once)`)}</p>
      <div class="card pad" style="font-size:1.6rem;font-weight:800;letter-spacing:.08em;text-align:center;user-select:all">${esc(d.temp_password)}</div>
      <p class="muted small" style="margin-top:10px">${L(`เข้าสู่ระบบด้วยรหัสพนักงาน + รหัสนี้ ภายใน ${Math.round(d.hours / 24)} วัน แล้วระบบจะให้ตั้งรหัสใหม่ทันที`,
        `Sign in with the employee ID + this password within ${Math.round(d.hours / 24)} days; a new password must be set right away`)}</p>`,
    actions: [{ label: L('คัดลอก', 'Copy'), run: async () => { await navigator.clipboard?.writeText(d.temp_password); toast(L('คัดลอกแล้ว', 'Copied')); return false; } },
      { label: L('ปิด', 'Close'), kind: 'primary' }],
  });
}

/** เพิ่ม/แก้แผนกหรือตำแหน่ง · คืน { id, list } หรือ null */
async function masterEdit(kind, x) {
  const what = kind === 'dept' ? L('แผนก', 'department') : L('ตำแหน่ง', 'position');
  return modal({
    title: x ? L(`แก้${what}`, `Edit ${what}`) : L(`เพิ่ม${what}ใหม่`, `New ${what}`),
    body: `<div class="form-err"></div>
      ${inp('m_th', L('ชื่อ (ไทย) *', 'Name (TH) *'), x?.name_th, 'autofocus maxlength="80"')}
      ${inp('m_en', L('ชื่อ (อังกฤษ)', 'Name (EN)'), x?.name_en, 'maxlength="80"')}
      ${x ? `<label class="check f"><input type="checkbox" name="m_on" ${x.active ? 'checked' : ''}> ${L('ใช้งาน (ปิด = ไม่แสดงในตัวเลือก คนเดิมยังอยู่)', 'Active (off = hidden from choices; existing staff keep it)')}</label>` : ''}`,
    actions: [{ label: L('ยกเลิก', 'Cancel'), value: null }, {
      label: L('บันทึก', 'Save'), kind: 'primary',
      run: async (m) => {
        const th = m.querySelector('[name=m_th]').value.trim(), en = m.querySelector('[name=m_en]').value.trim();
        if (!th) return showErr(m, L('ใส่ชื่อไทย', 'Enter the Thai name')), false;
        const on = x ? m.querySelector('[name=m_on]').checked : true;
        const r = await rpc('adm_master_save', { p_kind: kind, p_id: x?.id ?? null, p_name_th: th, p_name_en: en || null, p_active: on });
        if (!r.ok) return showErr(m, r), false;
        toast(L('บันทึกแล้ว', 'Saved'));
        return { id: r.data.id, list: r.data.list };
      },
    }],
  });
}

/** หน้าจัดการแผนก/ตำแหน่ง (รายการ + เพิ่ม + แก้ชื่อ/เปิด-ปิด) */
export async function openMasters() {
  const f = await rpc('adm_emp_form', { p_emp_id: null });
  if (!f.ok) { toast(errText(f, isEn() ? 'en' : 'th'), 'bad'); return; }
  const lists = { dept: f.data.departments, pos: f.data.positions };
  let tab = 'dept';
  const draw = (m) => {
    m.querySelector('.ms-tabs').innerHTML = ['dept', 'pos'].map((k) =>
      `<button type="button" class="chip ${tab === k ? 'on' : ''}" data-tab="${k}">${k === 'dept' ? L('แผนก', 'Departments') : L('ตำแหน่ง', 'Positions')} (${lists[k].length})</button>`).join('');
    m.querySelector('.ms-list').innerHTML = lists[tab].map((x) => `<div class="ms-row ${x.active ? '' : 'off'}">
        <div><b>${esc(x.name_th)}</b>${x.name_en ? ` <span class="muted">· ${esc(x.name_en)}</span>` : ''}<br>
          <small class="muted">${esc(x.code)} · ${x.count} ${L('คน', 'staff')}${x.active ? '' : ' · ' + L('ปิดใช้', 'inactive')}</small></div>
        <button type="button" class="btn sm" data-edit="${x.id}">${icon('edit', 14)} ${L('แก้', 'Edit')}</button></div>`).join('')
      || `<div class="ch-empty">${L('ยังไม่มีรายการ', 'Nothing yet')}</div>`;
  };
  modal({
    title: L('แผนกและตำแหน่ง', 'Departments & positions'),
    body: `<div class="ms-tabs row"></div><div class="ms-list"></div>
      <button type="button" class="btn" data-add>${icon('plus', 16)} ${L('เพิ่ม', 'Add')}</button>`,
    onOpen: (m) => {
      draw(m);
      m.addEventListener('click', async (ev) => {
        const t = ev.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; return draw(m); }
        const ed = ev.target.closest('[data-edit]'), ad = ev.target.closest('[data-add]');
        if (!ed && !ad) return;
        const r = await masterEdit(tab, ed ? lists[tab].find((x) => String(x.id) === ed.dataset.edit) : null);
        if (r) { lists[tab] = r.list; draw(m); }
      });
    },
    actions: [{ label: L('ปิด', 'Close'), kind: 'primary' }],
  });
}
