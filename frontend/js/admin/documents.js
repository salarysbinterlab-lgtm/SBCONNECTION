// js/admin/documents.js — เอกสารบริษัท: เก็บเป็นลิงก์ (Drive/SharePoint/เว็บ https) · หมวด · ปักหมุด · เฉพาะแผนก · นับคนเปิด
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, report, modal, confirmBox, toast, $ } from '../core/ui.js';
import { head, table } from './common.js';

const CATS = ['ระเบียบ/นโยบาย', 'แบบฟอร์ม', 'คู่มือ', 'ความปลอดภัย', 'สวัสดิการ', 'อื่นๆ'];

export default async function documentsAdmin(view) {
  view.innerHTML = head('archive', L('เอกสารบริษัท', 'Company documents'), `<button class="btn primary" id="add">${icon('plus', 18)} ${L('เพิ่มเอกสาร', 'Add document')}</button>`)
    + `<p class="muted small" style="margin:-6px 2px 12px">${L('เก็บเป็นลิงก์ (ไฟล์อยู่ Google Drive เดิม) — ตั้งสิทธิ์ไฟล์ใน Drive ให้พนักงานเปิดได้ก่อน', 'Stored as links (files stay in Google Drive) — make sure staff can open them in Drive')}</p>
      <div class="card pad" id="list"><div class="skel"></div></div>`;
  let items = [], depts = null;
  const load = async () => {
    const r = await rpc('adm_documents'); if (!report(r) || !view.isConnected) return;
    items = r.data.items;
    $('#list', view).innerHTML = table([L('เอกสาร', 'Document'), L('หมวด', 'Category'), L('คนเปิด', 'Opened by'), L('อัปเดต', 'Updated'), L('สถานะ', 'Status'), ''],
      items.map((d) => [`${d.pinned ? icon('pin', 13) + ' ' : ''}<b>${esc(d.title)}</b>${d.dept_th ? ` <span class="tag ok">${esc(d.dept_th)}</span>` : ''}`, esc(d.category), num(d.openers), date(d.updated_at),
        `<span class="tag ${d.status === 'active' ? 'ok' : 'warn'}">${d.status === 'active' ? L('แสดง', 'Visible') : L('ฉบับร่าง', 'Draft')}</span>`,
        `<button class="btn sm" data-e="${d.id}">${icon('edit', 14)}</button> <button class="btn sm ghost" data-x="${d.id}" title="${L('เก็บ', 'Archive')}">${icon('archive', 14)}</button>`]),
      L('ยังไม่มีเอกสาร', 'No documents yet'));
  };
  const save = (data) => rpc('adm_document_save', { p_data: data });
  const edit = async (d) => {
    if (!depts) { const x = await rpc('adm_departments'); depts = x.ok ? x.data.items : []; }
    await modal({ title: d ? L('แก้ไขเอกสาร', 'Edit document') : L('เพิ่มเอกสาร', 'Add document'), wide: true,
      body: `<form id="df">
        <label class="f"><span>${L('ชื่อเอกสาร (ไทย)', 'Title (Thai)')} *</span><input class="input" name="title" value="${esc(d?.title || '')}"></label>
        <label class="f"><span>${L('ชื่อเอกสาร (อังกฤษ)', 'Title (English)')}</span><input class="input" name="title_en" value="${esc(d?.title_en || '')}"></label>
        <label class="f"><span>${L('ลิงก์ (ขึ้นต้น https://)', 'Link (https://…)')} *</span><input class="input" name="url" value="${esc(d?.url || '')}" placeholder="https://drive.google.com/…"></label>
        <label class="f"><span>${L('คำอธิบายสั้น', 'Short description')}</span><input class="input" name="detail" value="${esc(d?.detail || '')}"></label>
        <div class="row wrap" style="gap:12px"><label class="f grow"><span>${L('หมวด', 'Category')}</span><input class="input" name="category" list="docCats" value="${esc(d?.category || 'ระเบียบ/นโยบาย')}">
          <datalist id="docCats">${[...new Set(CATS.concat(items.map((x) => x.category)))].map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
          <label class="f grow"><span>${L('เฉพาะแผนก (ว่าง = ทุกคน)', 'Department only')}</span><select class="input" name="dept_id"><option value="">${L('— ทุกคน —', '— everyone —')}</option>
            ${depts.map((x) => `<option value="${x.id}" ${String(d?.dept_id ?? '') === String(x.id) ? 'selected' : ''}>${esc(L(x.name_th, x.name_en || x.name_th))}</option>`).join('')}</select></label></div>
        <div class="row wrap" style="gap:14px"><label class="check f"><input type="checkbox" name="pinned" ${d?.pinned ? 'checked' : ''}> ${L('ปักหมุดไว้บนสุด', 'Pin to top')}</label>
          <label class="check f"><input type="checkbox" name="draft" ${d?.status === 'draft' ? 'checked' : ''}> ${L('ฉบับร่าง (ยังไม่แสดง)', 'Draft (hidden)')}</label></div></form>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
        const f = m.querySelector('#df'), g = (n) => f.elements[n];
        if (!/^https:\/\/\S+$/.test(g('url').value.trim())) { toast(L('ลิงก์ต้องขึ้นต้นด้วย https://', 'Link must start with https://'), 'bad'); return false; }
        const r = await save({ id: d?.id, title: g('title').value, title_en: g('title_en').value, url: g('url').value.trim(), detail: g('detail').value,
          category: g('category').value, dept_id: g('dept_id').value || null, pinned: g('pinned').checked, status: g('draft').checked ? 'draft' : 'active' });
        if (!report(r, L('บันทึกแล้ว', 'Saved'))) return false;
        load(); return true;
      } }] });
  };
  view.addEventListener('click', async (e) => {
    if (e.target.closest('#add')) return edit(null);
    const ed = e.target.closest('[data-e]'); if (ed) return edit(items.find((x) => x.id === Number(ed.dataset.e)));
    const x = e.target.closest('[data-x]');
    if (x && await confirmBox(L('เก็บเอกสารนี้?', 'Archive this document?'), L('พนักงานจะไม่เห็นอีก', 'Staff will no longer see it'), L('เก็บ', 'Archive'))) {
      const d = items.find((y) => y.id === Number(x.dataset.x));
      if (report(await save({ ...d, status: 'archived' }), L('เก็บแล้ว', 'Archived'))) load();
    }
  });
  load();
}
