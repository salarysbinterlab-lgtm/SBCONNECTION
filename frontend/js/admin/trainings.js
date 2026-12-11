// js/admin/trainings.js — อบรมและใบเซอร์: คอร์ส (ลิงก์ภายนอก · แต้ม · สร้างเหรียญใบเซอร์อัตโนมัติ) · ตรวจใบเซอร์ (อนุมัติ = แต้ม + เหรียญ)
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, avatar, report, modal, toast, $, $$ } from '../core/ui.js';
import { head, table } from './common.js';
import { TIERS, tierName } from '../core/medal.js';

const local = (v) => v ? new Date(new Date(v).getTime() + 7 * 3600e3).toISOString().slice(0, 16) : '';

export default async function trainingsAdmin(view, tab0) {
  let tab = tab0 === 'review' ? 'review' : 'courses', items = [], depts = null, certStatus = 'pending';
  view.innerHTML = head('book', L('อบรมและใบเซอร์', 'Training & certificates'), `<button class="btn primary" id="add">${icon('plus', 18)} ${L('เพิ่มคอร์ส', 'Add course')}</button>`)
    + `<div class="tabs" id="tabs"><button data-t="courses">${L('คอร์สอบรม', 'Courses')}</button><button data-t="review">${L('ตรวจใบเซอร์', 'Review certificates')} <span class="tag" id="pc" hidden></span></button></div>
       <div id="body"><div class="skel" style="height:200px"></div></div>`;
  const edit = async (t) => {
    if (!depts) { const d = await rpc('adm_departments'); depts = d.ok ? d.data.items : []; }
    await modal({ title: t ? L('แก้ไขคอร์ส', 'Edit course') : L('เพิ่มคอร์ส', 'Add course'), wide: true,
      body: `<form id="tf">
        <label class="f"><span>${L('ชื่อคอร์ส (ไทย)', 'Course (Thai)')} *</span><input class="input" name="title" value="${esc(t?.title || '')}"></label>
        <label class="f"><span>${L('ชื่อคอร์ส (อังกฤษ)', 'Course (English)')}</span><input class="input" name="title_en" value="${esc(t?.title_en || '')}"></label>
        <div class="row wrap" style="gap:12px"><label class="f grow"><span>${L('ผู้จัด / หน่วยงาน', 'Provider')}</span><input class="input" name="provider" value="${esc(t?.provider || '')}" placeholder="${L('เช่น กรมสวัสดิการและคุ้มครองแรงงาน', 'e.g. Department of Labour Protection')}"></label>
          <label class="f" style="width:200px"><span>${L('หมวด', 'Category')}</span><input class="input" name="category" value="${esc(t?.category || 'ความปลอดภัย')}" list="tcats">
          <datalist id="tcats">${['ความปลอดภัย', 'GMP/คุณภาพ', 'กฎหมายแรงงาน', 'ทักษะงาน', 'ทั่วไป'].map((c) => `<option value="${c}">`).join('')}</datalist></label></div>
        <label class="f"><span>${L('ลิงก์คอร์ส (https://)', 'Course link (https://)')}</span><input class="input" name="url" value="${esc(t?.url || '')}" placeholder="https://"></label>
        <label class="f"><span>${L('รายละเอียด / วิธีรับใบเซอร์', 'Details / how to get the certificate')}</span><textarea class="input" name="detail" rows="3">${esc(t?.detail || '')}</textarea></label>
        <div class="row wrap" style="gap:12px">
          <label class="f" style="width:120px"><span>${L('ชั่วโมง', 'Hours')}</span><input class="input" type="number" step="0.5" min="0" name="hours" value="${t?.hours ?? ''}"></label>
          <label class="f" style="width:140px"><span>${L('แต้มเมื่ออนุมัติ', 'Points on approval')}</span><input class="input" type="number" min="0" max="10000" name="points" value="${t?.points ?? 20}"></label>
          <label class="f grow"><span>${L('เฉพาะแผนก (ว่าง = ทุกคน)', 'Department only')}</span><select class="input" name="dept_id"><option value="">${L('— ทุกคน —', '— everyone —')}</option>
            ${depts.map((d) => `<option value="${d.id}" ${String(t?.dept_id ?? '') === String(d.id) ? 'selected' : ''}>${esc(L(d.name_th, d.name_en || d.name_th))}</option>`).join('')}</select></label>
          <label class="f grow"><span>${L('ส่งใบเซอร์ได้ถึง (ไม่บังคับ)', 'Submit by (optional)')}</span><input class="input" type="datetime-local" name="closes_at" value="${local(t?.closes_at)}"></label></div>
        ${t?.medal_id ? `<p class="muted small">${icon('trophy', 13)} ${L('เหรียญของคอร์ส', 'Course medal')}: <b>${esc(t.medal_name || '')}</b> (${L('แก้ชื่อ/แต้มเหรียญได้ที่หน้าเหรียญ', 'edit in Medals')})</p>`
          : `<div class="row wrap" style="gap:12px"><label class="check f"><input type="checkbox" name="create_medal" checked> ${L('สร้างเหรียญใบเซอร์ของคอร์สนี้ (ได้เมื่ออนุมัติ)', 'Create a certificate medal for this course')}</label>
            <label class="f" style="width:170px"><span>${L('ระดับเหรียญ', 'Medal tier')}</span><select class="input" name="medal_tier">${['bronze', 'silver', 'gold', 'platinum'].filter((k) => TIERS[k]).map((k) => `<option value="${k}" ${k === 'silver' ? 'selected' : ''}>${esc(tierName(k))}</option>`).join('')}</select></label></div>`}
        <label class="check f"><input type="checkbox" name="draft" ${t?.status === 'draft' ? 'checked' : ''}> ${L('ฉบับร่าง (ยังไม่แสดง)', 'Draft (hidden)')}</label></form>`,
      actions: [...(t ? [{ label: L('เก็บคอร์ส', 'Archive'), kind: 'danger', run: async () => {
          if (!report(await rpc('adm_training_save', { p_data: { ...t, status: 'archived' } }), L('เก็บแล้ว', 'Archived'))) return false; load(); return true; } }] : []),
        { label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
          const f = m.querySelector('#tf'), g = (n) => f.elements[n];
          if (g('url').value.trim() && !/^https:\/\/\S+$/.test(g('url').value.trim())) { toast(L('ลิงก์ต้องขึ้นต้นด้วย https://', 'Link must start with https://'), 'bad'); return false; }
          const r = await rpc('adm_training_save', { p_data: { id: t?.id, title: g('title').value, title_en: g('title_en').value, provider: g('provider').value, category: g('category').value,
            url: g('url').value.trim(), detail: g('detail').value, hours: g('hours').value, points: Number(g('points').value) || 0, dept_id: g('dept_id').value || null,
            closes_at: g('closes_at').value ? new Date(g('closes_at').value + ':00+07:00').toISOString() : null, status: g('draft').checked ? 'draft' : 'active',
            create_medal: !!g('create_medal')?.checked, medal_tier: g('medal_tier')?.value } });
          if (!report(r, L('บันทึกแล้ว', 'Saved'))) return false; load(); return true; } }] });
  };
  const load = async () => {
    $$('#tabs button', view).forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    $('#add', view).hidden = tab !== 'courses';
    const r = await rpc('adm_trainings'); if (!report(r) || !view.isConnected) return;
    items = r.data.items;
    $('#pc', view).hidden = !r.data.pending; $('#pc', view).textContent = r.data.pending;
    const body = $('#body', view);
    if (tab === 'courses') {
      body.innerHTML = `<div class="card pad">${table([L('คอร์ส', 'Course'), L('แต้ม', 'Pts'), L('เหรียญ', 'Medal'), L('ผ่านแล้ว', 'Approved'), L('รอตรวจ', 'Pending'), L('สถานะ', 'Status'), ''],
        items.map((t) => [`<b>${esc(t.title)}</b>${t.provider ? `<br><small class="muted">${esc(t.provider)}</small>` : ''}${t.dept_th ? ` <span class="tag ok">${esc(t.dept_th)}</span>` : ''}`, num(t.points),
          t.medal_name ? `<small>${esc(t.medal_name)}</small>` : '-', num(t.approved), t.pending ? `<button class="tag warn" data-t="review">${num(t.pending)}</button>` : '0',
          `<span class="tag ${t.status === 'active' ? 'ok' : 'warn'}">${t.status === 'active' ? L('เปิด', 'Open') : L('ฉบับร่าง', 'Draft')}</span>`, `<button class="btn sm" data-e="${t.id}">${icon('edit', 14)}</button>`]),
        L('ยังไม่มีคอร์ส — กด "เพิ่มคอร์ส" แล้ววางลิงก์คอร์สออนไลน์', 'No courses yet'))}</div>`;
      return;
    }
    const c = await rpc('adm_certs', { p_status: certStatus || null }); if (!report(c) || !view.isConnected) return;
    body.innerHTML = `<div class="seg" id="cs" style="margin-bottom:12px">${[['pending', L('รอตรวจ', 'Pending')], ['approved', L('อนุมัติแล้ว', 'Approved')], ['rejected', L('ไม่ผ่าน', 'Rejected')]]
        .map(([v, tt]) => `<button data-cs="${v}" class="${certStatus === v ? 'on' : ''}">${tt}</button>`).join('')}</div>
      <div class="card pad">${c.data.items.length ? c.data.items.map((x) => `<div class="list-item" style="align-items:flex-start">${avatar(x.avatar, x.name, 38)}
        <div class="grow"><b>${esc(x.name)}</b> <small class="muted">${esc(x.dept || '')}</small><br><span>${esc(x.training)}</span>${x.points ? ` <span class="tag accent">+${num(x.points)}</span>` : ''}${x.medal ? ` <span class="tag">${icon('trophy', 11)} ${esc(x.medal)}</span>` : ''}
          <br><small class="muted">${L('ส่งเมื่อ', 'Sent')} ${date(x.created_at, true)}${x.note ? ' · ' + esc(x.note) : ''}${x.review_note ? ' · ' + L('หมายเหตุ', 'note') + ': ' + esc(x.review_note) : ''}</small><br>
          <a class="btn sm ghost" href="https://drive.google.com/file/d/${esc(x.file_id)}/view" target="_blank" rel="noopener">${icon('eye', 14)} ${x.mime === 'application/pdf' ? L('เปิด PDF ใบเซอร์', 'Open PDF') : L('ดูรูปใบเซอร์', 'View image')}</a></div>
        ${x.status === 'pending' ? `<div class="row" style="gap:6px"><button class="btn sm primary" data-ok="${x.id}">${icon('check', 14)} ${L('อนุมัติ', 'Approve')}</button><button class="btn sm ghost" data-no="${x.id}">${L('ไม่ผ่าน', 'Reject')}</button></div>` : ''}</div>`).join('')
        : `<div class="ch-empty">${L('ไม่มีรายการ', 'Nothing here')}</div>`}</div>`;
  };
  view.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; return load(); }
    const cs = e.target.closest('[data-cs]'); if (cs) { certStatus = cs.dataset.cs; return load(); }
    if (e.target.closest('#add')) return edit(null);
    const ed = e.target.closest('[data-e]'); if (ed) return edit(items.find((x) => x.id === Number(ed.dataset.e)));
    const ok = e.target.closest('[data-ok]');
    if (ok) { ok.disabled = true; if (report(await rpc('adm_cert_review', { p_id: Number(ok.dataset.ok), p_approve: true }), L('อนุมัติแล้ว — ให้แต้มและเหรียญแล้ว', 'Approved — points and medal given'))) load(); else ok.disabled = false; return; }
    const no = e.target.closest('[data-no]');
    if (no) await modal({ title: L('ใบเซอร์ไม่ผ่าน', 'Reject certificate'), body: `<label class="f"><span>${L('เหตุผล (พนักงานเห็น)', 'Reason (shown to the employee)')}</span><input class="input" id="rn" maxlength="500" placeholder="${L('เช่น รูปไม่ชัด ชื่อไม่ตรง', 'e.g. blurry, wrong name')}"></label>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('ไม่ผ่าน', 'Reject'), kind: 'danger', run: async (m) => {
        if (!report(await rpc('adm_cert_review', { p_id: Number(no.dataset.no), p_approve: false, p_note: m.querySelector('#rn').value }), L('บันทึกแล้ว', 'Saved'))) return false; load(); return true; } }] });
  });
  load();
}
