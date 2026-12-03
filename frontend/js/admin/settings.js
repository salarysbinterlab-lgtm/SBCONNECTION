// js/admin/settings.js — ค่าระบบ (แต้มเช็คอิน, อายุ session, ข้อความต้อนรับ, ลิงก์ ServicesIT …) + รหัสกลางเข้าครั้งแรก
import { rpc } from '../core/api.js';
import { L, esc, icon, date, report, modal, $ } from '../core/ui.js';
import { head, table } from './common.js';

export default async function settings(view) {
  view.innerHTML = head('cog', L('ตั้งค่าระบบ', 'System settings'), `<button class="btn" id="fp">${icon('lock', 16)} ${L('รหัสเข้าครั้งแรก', 'First-login password')}</button>`) +
    `<div class="card pad" id="list"><div class="skel"></div></div>`;
  let items = [];
  const load = async () => {
    const r = await rpc('adm_settings');
    if (!report(r) || !view.isConnected) return;
    items = r.data.items;
    $('#list', view).innerHTML = table([L('คีย์', 'Key'), L('ค่า', 'Value'), L('คำอธิบาย', 'Description'), L('แก้ล่าสุด', 'Updated'), ''],
      items.map((s) => [`<code>${esc(s.key)}</code>`, `<code>${esc(JSON.stringify(s.value))}</code>`, esc(s.description || ''), date(s.updated_at), `<button class="btn sm" data-k="${esc(s.key)}">${icon('edit', 14)}</button>`]));
  };
  view.addEventListener('click', async (e) => {
    if (e.target.closest('#fp')) {
      return modal({ title: L('รหัสผ่านเข้าครั้งแรก (รหัสกลาง)', 'First-login password'),
        body: `<p class="muted">${L('ใช้ได้เฉพาะพนักงานที่ยังไม่เคยตั้งรหัสเอง เข้าแล้วต้องตั้งรหัสใหม่ทันที · ระบบเก็บแบบเข้ารหัส อ่านย้อนไม่ได้', 'Only for employees who never set their own password; they must change it right away. Stored hashed.')}</p>
          <label class="f"><span>${L('รหัสใหม่ (6–32 ตัว A–Z a–z 0–9)', 'New password (6–32 A–Z a–z 0–9)')}</span><input class="input" id="v" maxlength="32" autocomplete="off"></label>`,
        actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => report(await rpc('adm_first_password_set', { p_plain: m.querySelector('#v').value.trim() }), L('บันทึกแล้ว', 'Saved')) || false }] });
    }
    const b = e.target.closest('[data-k]'); if (!b) return;
    const s = items.find((x) => x.key === b.dataset.k);
    const typ = typeof s.value;
    await modal({ title: s.key, body: `<p class="muted">${esc(s.description || '')}</p>
        ${typ === 'boolean' ? `<label class="check"><input type="checkbox" id="v" ${s.value ? 'checked' : ''}> ${L('เปิดใช้', 'Enabled')}</label>`
          : `<label class="f"><span>${L('ค่า', 'Value')} (${typ})</span><input class="input" id="v" ${typ === 'number' ? 'type="number"' : ''} value="${esc(typ === 'string' ? s.value : JSON.stringify(s.value))}"></label>`}`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
        const el = m.querySelector('#v');
        let v;
        if (typ === 'boolean') v = el.checked; else if (typ === 'number') v = Number(el.value); else if (typ === 'string') v = el.value;
        else { try { v = JSON.parse(el.value); } catch { return false; } }
        if (!report(await rpc('adm_setting_set', { p_key: s.key, p_value: v }), L('บันทึกแล้ว', 'Saved'))) return false;
        load(); return true;
      } }] });
  });
  load();
}
