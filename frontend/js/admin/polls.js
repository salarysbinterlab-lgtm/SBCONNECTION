// js/admin/polls.js — โพล/แบบสำรวจสั้น: สร้าง/แก้ · ตัวเลือก 2–10 · นิรนาม · แต้ม · เฉพาะแผนก · ผลแยกแผนก + รายชื่อ (ถ้าไม่นิรนาม) + CSV
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, report, modal, toast, $ } from '../core/ui.js';
import { head, table } from './common.js';

const RES = () => [['after_vote', L('ผู้ตอบเห็นผลหลังตอบ', 'After answering')], ['always', L('ทุกคนเห็นผลตลอด', 'Always visible')], ['after_close', L('เห็นผลเมื่อปิดโพล', 'When closed')], ['admin', L('แอดมินเห็นคนเดียว', 'Admins only')]];
const ST = () => [['active', L('เปิด', 'Open')], ['draft', L('ฉบับร่าง', 'Draft')], ['closed', L('ปิดแล้ว', 'Closed')], ['archived', L('เก็บ', 'Archived')]];
const local = (v) => v ? new Date(new Date(v).getTime() + 7 * 3600e3).toISOString().slice(0, 16) : '';
const csvDl = (name, rows) => {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const url = URL.createObjectURL(new Blob(['﻿' + rows.map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
};

export default async function pollsAdmin(view) {
  view.innerHTML = head('grid', L('โพลและแบบสำรวจ', 'Polls & surveys'), `<button class="btn primary" id="add">${icon('plus', 18)} ${L('สร้างโพล', 'New poll')}</button>`)
    + `<div class="card pad" id="list"><div class="skel"></div></div>`;
  let items = [], depts = null;
  const load = async () => {
    const r = await rpc('adm_polls'); if (!report(r) || !view.isConnected) return;
    items = r.data.items;
    const st = Object.fromEntries(ST());
    $('#list', view).innerHTML = table([L('คำถาม', 'Question'), L('ตอบแล้ว', 'Responses'), L('แต้ม', 'Pts'), L('ปิด', 'Closes'), L('สถานะ', 'Status'), ''],
      items.map((p) => [`<b>${esc(p.question)}</b>${p.dept_th ? ` <span class="tag ok">${esc(p.dept_th)}</span>` : ''}${p.anonymous ? ` <span class="tag">${icon('lock', 11)}</span>` : ''}`,
        `${num(p.total)} / ${num(p.eligible)} <small class="muted">(${p.eligible ? Math.round((100 * p.total) / p.eligible) : 0}%)</small>`, num(p.points),
        p.closes_at ? date(p.closes_at, true) : '-', `<span class="tag ${p.status === 'active' ? 'ok' : p.status === 'draft' ? 'warn' : ''}">${esc(st[p.status] || p.status)}</span>`,
        `<button class="btn sm" data-res="${p.id}">${icon('eye', 14)} ${L('ผล', 'Results')}</button> <button class="btn sm ghost" data-e="${p.id}">${icon('edit', 14)}</button>`]),
      L('ยังไม่มีโพล — กด "สร้างโพล"', 'No polls yet'));
  };
  const edit = async (p) => {
    if (!depts) { const d = await rpc('adm_departments'); depts = d.ok ? d.data.items : []; }
    const voted = p && p.total > 0;
    const opts = p ? p.options : [{ th: '' }, { th: '' }];
    const optRow = (o, i) => `<div class="row poll-edit-opt" style="gap:6px;margin-bottom:6px"><span class="muted" style="width:20px">${i + 1}.</span>
      <input class="input grow" data-oth value="${esc(o.th || '')}" placeholder="${L('ตัวเลือก (ไทย)', 'Option (Thai)')}"><input class="input grow" data-oen value="${esc(o.en || '')}" placeholder="${L('อังกฤษ (ไม่บังคับ)', 'English (optional)')}">
      ${voted ? '' : `<button type="button" class="btn sm ghost" data-rm>${icon('x', 14)}</button>`}</div>`;
    await modal({
      title: p ? L('แก้ไขโพล', 'Edit poll') : L('สร้างโพล', 'New poll'), wide: true,
      body: `<form id="pf">
        <label class="f"><span>${L('คำถาม (ไทย)', 'Question (Thai)')} *</span><input class="input" name="question" maxlength="300" value="${esc(p?.question || '')}"></label>
        <label class="f"><span>${L('คำถาม (อังกฤษ)', 'Question (English)')}</span><input class="input" name="question_en" maxlength="300" value="${esc(p?.question_en || '')}"></label>
        <label class="f"><span>${L('รายละเอียด (ไม่บังคับ)', 'Details (optional)')}</span><textarea class="input" name="detail" rows="2">${esc(p?.detail || '')}</textarea></label>
        <div class="f"><span class="small bold">${L('ตัวเลือก (2–10)', 'Options (2–10)')} *</span>${voted ? `<p class="muted small">${L('มีคนตอบแล้ว: แก้คำสะกดได้ แต่เพิ่ม/ลบตัวเลือกไม่ได้', 'Has responses: you can fix wording but not add/remove options')}</p>` : ''}
          <div id="opts">${opts.map(optRow).join('')}</div>${voted ? '' : `<button type="button" class="btn sm" id="addOpt">${icon('plus', 14)} ${L('เพิ่มตัวเลือก', 'Add option')}</button>`}</div>
        <div class="row wrap" style="gap:14px">
          <label class="check f"><input type="checkbox" name="multi" ${p?.multi ? 'checked' : ''} ${voted ? 'disabled' : ''}> ${L('เลือกได้หลายข้อ', 'Allow multiple choices')}</label>
          <label class="check f"><input type="checkbox" name="anonymous" ${p ? (p.anonymous ? 'checked' : '') : 'checked'} ${voted ? 'disabled' : ''}> ${L('ไม่แสดงชื่อผู้ตอบ (นิรนาม)', 'Anonymous (hide who answered)')}</label></div>
        <div class="row wrap" style="gap:12px">
          <label class="f grow"><span>${L('ใครเห็นผล', 'Who sees results')}</span><select class="input" name="results">${RES().map(([v, t]) => `<option value="${v}" ${(p?.results || 'after_vote') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label class="f" style="width:130px"><span>${L('แต้มเมื่อตอบ', 'Points')}</span><input class="input" type="number" min="0" max="1000" name="points" value="${p?.points ?? 0}"></label></div>
        <div class="row wrap" style="gap:12px">
          <label class="f grow"><span>${L('เฉพาะแผนก (ว่าง = ทุกคน)', 'Department only (empty = everyone)')}</span><select class="input" name="dept_id"><option value="">${L('— ทุกคน —', '— everyone —')}</option>
            ${depts.map((d) => `<option value="${d.id}" ${String(p?.dept_id ?? '') === String(d.id) ? 'selected' : ''}>${esc(L(d.name_th, d.name_en || d.name_th))} (${d.n})</option>`).join('')}</select></label>
          <label class="f grow"><span>${L('ปิดรับคำตอบ (ไม่บังคับ)', 'Closes (optional)')}</span><input class="input" type="datetime-local" name="closes_at" value="${local(p?.closes_at)}"></label>
          <label class="f" style="width:150px"><span>${L('สถานะ', 'Status')}</span><select class="input" name="status">${ST().map(([v, t]) => `<option value="${v}" ${(p?.status || 'active') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
        ${p ? '' : `<label class="check f"><input type="checkbox" name="notify" checked> ${L('แจ้งเตือนผู้มีสิทธิ์ตอบตอนสร้าง', 'Notify eligible people now')}</label>`}</form>`,
      onOpen: (m) => {
        m.addEventListener('click', (e) => {
          if (e.target.closest('#addOpt')) { const box = m.querySelector('#opts'); if (box.children.length >= 10) return toast(L('สูงสุด 10 ตัวเลือก', 'Max 10 options'), 'bad'); box.insertAdjacentHTML('beforeend', optRow({}, box.children.length)); }
          const rm = e.target.closest('[data-rm]'); if (rm && m.querySelectorAll('.poll-edit-opt').length > 2) rm.closest('.poll-edit-opt').remove();
        });
      },
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
        const f = m.querySelector('#pf'), g = (n) => f.elements[n];
        const options = [...m.querySelectorAll('.poll-edit-opt')].map((r) => ({ th: r.querySelector('[data-oth]').value.trim(), en: r.querySelector('[data-oen]').value.trim() })).filter((o) => o.th);
        if (!g('question').value.trim()) { toast(L('ใส่คำถาม', 'Enter a question'), 'bad'); return false; }
        if (options.length < 2) { toast(L('ต้องมีอย่างน้อย 2 ตัวเลือก', 'At least 2 options'), 'bad'); return false; }
        const data = { id: p?.id, question: g('question').value, question_en: g('question_en').value, detail: g('detail').value, options,
          multi: voted ? p.multi : g('multi').checked, anonymous: voted ? p.anonymous : g('anonymous').checked, results: g('results').value,
          points: Number(g('points').value) || 0, dept_id: g('dept_id').value || null, status: g('status').value,
          closes_at: g('closes_at').value ? new Date(g('closes_at').value + ':00+07:00').toISOString() : null, notify: !!g('notify')?.checked };
        const r = await rpc('adm_poll_save', { p_data: data });
        if (!report(r, L('บันทึกแล้ว', 'Saved'))) return false;
        load(); return true;
      } }],
    });
  };
  const results = async (id) => {
    const r = await rpc('adm_poll_results', { p_id: id }); if (!report(r)) return;
    const p = r.data, total = p.total;
    await modal({ title: p.question, wide: true,
      body: `<div class="poll-res">${p.options.map((o, i) => { const n = p.counts[i] || 0, pct = total ? Math.round((100 * n) / total) : 0;
          return `<div class="poll-bar"><i style="width:${pct}%"></i><span>${esc(o.th)}</span><b>${num(n)} · ${pct}%</b></div>`; }).join('')}
        <small class="muted">${L(`ตอบทั้งหมด ${num(total)} คน`, `${num(total)} responses`)}</small></div>
        ${p.by_dept.length ? `<p class="card-title" style="margin-top:16px">${L('ผู้ตอบแยกแผนก', 'Responses by department')}</p>${p.by_dept.map((d) => `<div class="row"><span class="grow">${esc(d.dept)}</span><b>${num(d.n)}</b></div>`).join('')}` : ''}
        ${p.voters ? `<p class="card-title" style="margin-top:16px">${L('รายชื่อผู้ตอบ', 'Respondents')}</p><div style="max-height:240px;overflow:auto">${p.voters.map((v) => `<div class="row small"><span class="grow">${esc(v.name)} <span class="muted">${esc(v.dept || '')}</span></span>${esc(v.choices.map((c) => p.options[c]?.th).join(', '))}</div>`).join('')}</div>`
          : `<p class="muted small" style="margin-top:12px">${icon('lock', 12)} ${L('โพลนิรนาม — ไม่แสดงรายชื่อ', 'Anonymous poll — names hidden')}</p>`}`,
      actions: [{ label: L('ส่งออก CSV', 'Export CSV'), kind: 'ghost', run: () => {
        const rows = [[L('ตัวเลือก', 'Option'), L('จำนวน', 'Count')], ...p.options.map((o, i) => [o.th, p.counts[i] || 0])];
        if (p.voters) rows.push([], [L('ชื่อ', 'Name'), L('แผนก', 'Dept'), L('คำตอบ', 'Answer'), L('เวลา', 'Time')], ...p.voters.map((v) => [v.name, v.dept, v.choices.map((c) => p.options[c]?.th).join(' | '), date(v.at, true)]));
        csvDl(`poll-${p.id}.csv`, rows); return false;
      } }, { label: L('ปิด', 'Close'), kind: 'primary' }] });
  };
  view.addEventListener('click', (e) => {
    if (e.target.closest('#add')) return edit(null);
    const ed = e.target.closest('[data-e]'); if (ed) return edit(items.find((x) => x.id === Number(ed.dataset.e)));
    const rs = e.target.closest('[data-res]'); if (rs) return results(Number(rs.dataset.res));
  });
  load();
}
