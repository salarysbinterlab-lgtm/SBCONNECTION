// js/admin/review.js — ตรวจภารกิจ (อนุมัติ/ไม่อนุมัติ) และจัดการการแลกรางวัล
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, report, modal, $ } from '../core/ui.js';
import { head, table } from './common.js';

export async function submissions(view) {
  view.innerHTML = head('check', L('ตรวจภารกิจ', 'Review submissions')) + `
    <div class="toolbar"><select class="input" id="st"><option value="pending">${L('รอตรวจ', 'Pending')}</option><option value="approved">${L('อนุมัติแล้ว', 'Approved')}</option><option value="rejected">${L('ไม่อนุมัติ', 'Rejected')}</option><option value="">${L('ทั้งหมด', 'All')}</option></select></div>
    <div class="card pad" id="list"><div class="skel"></div></div>`;
  let items = [];
  const load = async () => {
    const r = await rpc('adm_submissions', { p_status: $('#st', view).value || null });
    if (!report(r) || !view.isConnected) return;
    items = r.data.items;
    $('#list', view).innerHTML = table([L('หลักฐาน', 'Evidence'), L('ภารกิจ', 'Mission'), L('พนักงาน', 'Employee'), L('หมายเหตุ', 'Note'), L('ส่งเมื่อ', 'Submitted'), ''],
      items.map((s) => [s.evidence ? `<a href="#" data-img="${esc(s.evidence)}"><img class="thumb" src="${esc(s.evidence.replace(/sz=w\d+/, 'sz=w200'))}" alt=""></a>` : '-',
        `<b>${esc(s.mission)}</b><br><small class="muted">+${num(s.points)}</small>`, `${esc(s.name)}<br><small class="muted">${esc(s.emp_id)}</small>`,
        esc(s.note || ''), date(s.created_at, true),
        s.status === 'pending' ? `<button class="btn sm primary" data-ok="${s.id}">${icon('check', 14)} ${L('อนุมัติ', 'Approve')}</button> <button class="btn sm" data-no="${s.id}">${L('ไม่อนุมัติ', 'Reject')}</button>`
          : `<span class="tag ${s.status === 'approved' ? 'ok' : 'bad'}">${s.status}</span><br><small class="muted">${esc(s.reviewed_by || '')} ${esc(s.review_note || '')}</small>`]),
      L('ไม่มีรายการ', 'Nothing here'));
  };
  view.addEventListener('change', (e) => { if (e.target.id === 'st') load(); });
  view.addEventListener('click', async (e) => {
    const img = e.target.closest('[data-img]');
    if (img) { e.preventDefault(); return modal({ title: L('หลักฐาน', 'Evidence'), wide: true, body: `<img src="${esc(img.dataset.img)}" alt="" style="width:100%;border-radius:12px">` }); }
    const ok = e.target.closest('[data-ok]'), no = e.target.closest('[data-no]');
    if (!ok && !no) return;
    const id = Number((ok || no).dataset.ok || (ok || no).dataset.no);
    const note = await modal({ title: ok ? L('อนุมัติภารกิจ', 'Approve') : L('ไม่อนุมัติ', 'Reject'),
      body: `<label class="f"><span>${L('หมายเหตุถึงพนักงาน', 'Note to employee')}${ok ? '' : ' *'}</span><textarea class="input" id="n"></textarea></label>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: null }, { label: L('ยืนยัน', 'Confirm'), kind: ok ? 'primary' : 'danger', run: (m) => {
        const v = m.querySelector('#n').value.trim(); if (!ok && !v) return false; return v || ''; } }] });
    if (note === null) return;
    if (report(await rpc('adm_submission_review', { p_id: id, p_approve: !!ok, p_note: note || null }), L('บันทึกแล้ว', 'Saved'))) load();
  });
  load();
}

const RS = () => ({ pending: L('รอดำเนินการ', 'Pending'), approved: L('อนุมัติ', 'Approved'), delivered: L('ส่งมอบแล้ว', 'Delivered'), rejected: L('ไม่อนุมัติ', 'Rejected'), cancelled: L('ยกเลิก', 'Cancelled') });

export async function redemptions(view) {
  view.innerHTML = head('coin', L('การแลกรางวัล', 'Redemptions')) + `
    <div class="toolbar"><select class="input" id="st">${Object.entries(RS()).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}<option value="">${L('ทั้งหมด', 'All')}</option></select>
      <span class="muted small">${L('ไม่อนุมัติ/ยกเลิก = คืนแต้มและคืนสต็อกอัตโนมัติ', 'Reject/cancel refunds points and stock automatically')}</span></div>
    <div class="card pad" id="list"><div class="skel"></div></div>`;
  const load = async () => {
    const r = await rpc('adm_redemptions', { p_status: $('#st', view).value || null });
    if (!report(r) || !view.isConnected) return;
    const rs = RS();
    $('#list', view).innerHTML = table([L('ของรางวัล', 'Reward'), L('พนักงาน', 'Employee'), L('แต้ม', 'Points'), L('เมื่อ', 'When'), L('สถานะ', 'Status'), ''],
      r.data.items.map((d) => [`<b>${esc(d.reward)}</b>`, `${esc(d.name)}<br><small class="muted">${esc(d.emp_id)}</small>`, num(d.cost), date(d.created_at, true),
        `<span class="tag ${d.status === 'delivered' ? 'ok' : d.status === 'pending' ? 'warn' : ['rejected', 'cancelled'].includes(d.status) ? 'bad' : 'accent'}">${rs[d.status]}</span>${d.note ? `<br><small class="muted">${esc(d.note)}</small>` : ''}`,
        d.status === 'pending' ? `<button class="btn sm primary" data-s="approved" data-id="${d.id}">${rs.approved}</button> <button class="btn sm" data-s="delivered" data-id="${d.id}">${rs.delivered}</button> <button class="btn sm" data-s="rejected" data-id="${d.id}">${rs.rejected}</button>`
          : d.status === 'approved' ? `<button class="btn sm primary" data-s="delivered" data-id="${d.id}">${rs.delivered}</button> <button class="btn sm" data-s="cancelled" data-id="${d.id}">${rs.cancelled}</button>` : '']),
      L('ไม่มีรายการ', 'Nothing here'));
  };
  view.addEventListener('change', (e) => { if (e.target.id === 'st') load(); });
  view.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    const refund = ['rejected', 'cancelled'].includes(b.dataset.s);
    const note = await modal({ title: RS()[b.dataset.s], body: `${refund ? `<p class="muted">${L('ระบบจะคืนแต้มให้พนักงาน', 'Points will be refunded')}</p>` : ''}
        <label class="f"><span>${L('หมายเหตุ', 'Note')}${refund ? ' *' : ''}</span><input class="input" id="n"></label>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: null }, { label: L('ยืนยัน', 'Confirm'), kind: refund ? 'danger' : 'primary', run: (m) => {
        const v = m.querySelector('#n').value.trim(); if (refund && !v) return false; return v || ''; } }] });
    if (note === null) return;
    if (report(await rpc('adm_redemption_update', { p_id: Number(b.dataset.id), p_status: b.dataset.s, p_note: note || null }), L('บันทึกแล้ว', 'Saved'))) load();
  });
  load();
}
