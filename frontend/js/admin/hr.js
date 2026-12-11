// js/admin/hr.js — HR: สิทธิ์วันลา · สวัสดิการ · ลิงก์ขอหนังสือรับรอง · Onboarding (ขั้นตอน + ความคืบหน้าพนักงานใหม่)
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, avatar, report, modal, confirmBox, toast, $, $$ } from '../core/ui.js';
import { head, table } from './common.js';

export default async function hrAdmin(view, tab0) {
  let tab = ['welfare', 'settings', 'onboarding'].includes(tab0) ? tab0 : 'leave', D = null;
  view.innerHTML = head('shield', L('HR: สิทธิ์ สวัสดิการ เริ่มงาน', 'HR: leave, benefits, onboarding'), `<button class="btn primary" id="add">${icon('plus', 18)} ${L('เพิ่ม', 'Add')}</button>`)
    + `<div class="tabs" id="tabs"><button data-t="leave">${L('สิทธิ์วันลา', 'Leave')}</button><button data-t="welfare">${L('สวัสดิการ', 'Benefits')}</button>
       <button data-t="onboarding">${L('เริ่มงาน (Onboarding)', 'Onboarding')}</button><button data-t="settings">${L('หนังสือรับรอง / ตั้งค่า', 'Letters / settings')}</button></div>
       <div id="body"><div class="skel" style="height:200px"></div></div>`;
  const tenureTxt = (d) => !d ? L('ตั้งแต่วันแรก', 'Day one') : d % 365 === 0 ? L(`${d / 365} ปี`, `${d / 365}y`) : d % 30 === 0 ? L(`${d / 30} เดือน`, `${d / 30}m`) : L(`${d} วัน`, `${d}d`);
  const editPolicy = (p, kind) => modal({ title: p ? L('แก้ไข', 'Edit') : (kind === 'leave' ? L('เพิ่มประเภทการลา', 'Add leave type') : L('เพิ่มสวัสดิการ', 'Add benefit')), wide: true,
    body: `<form id="hf">
      <label class="f"><span>${kind === 'leave' ? L('ประเภทการลา (ไทย)', 'Leave type (Thai)') : L('ชื่อสวัสดิการ (ไทย)', 'Benefit (Thai)')} *</span><input class="input" name="title" value="${esc(p?.title || '')}" placeholder="${kind === 'leave' ? L('เช่น ลาพักร้อน ลาป่วย ลากิจ', 'e.g. Annual leave') : L('เช่น ประกันสุขภาพกลุ่ม ชุดยูนิฟอร์ม', 'e.g. Group health insurance')}"></label>
      <label class="f"><span>${L('ชื่อ (อังกฤษ)', 'Name (English)')}</span><input class="input" name="title_en" value="${esc(p?.title_en || '')}"></label>
      <label class="f"><span>${L('สิทธิ์ / จำนวน', 'Entitlement / amount')}</span><input class="input" name="amount" value="${esc(p?.amount || '')}" placeholder="${kind === 'leave' ? L('เช่น 6 วัน/ปี, 30 วัน/ปี (ได้รับค่าจ้าง)', 'e.g. 6 days/year') : L('เช่น OPD 1,000 บาท/ครั้ง', 'e.g. OPD 1,000 THB/visit')}"></label>
      <label class="f"><span>${L('เงื่อนไข / วิธีใช้สิทธิ์ (ไทย)', 'Conditions / how to use (Thai)')}</span><textarea class="input" name="detail" rows="3">${esc(p?.detail || '')}</textarea></label>
      <label class="f"><span>${L('เงื่อนไข (อังกฤษ)', 'Conditions (English)')}</span><textarea class="input" name="detail_en" rows="2">${esc(p?.detail_en || '')}</textarea></label>
      <div class="row wrap" style="gap:12px"><label class="f grow"><span>${L('ต้องทำงานครบ (วัน) · 0 = ได้ตั้งแต่วันแรก', 'Service required (days) · 0 = day one')}</span>
        <input class="input" type="number" min="0" max="20000" name="min_tenure_days" value="${p?.min_tenure_days ?? 0}"></label>
        <label class="f" style="width:120px"><span>${L('ลำดับ', 'Order')}</span><input class="input" type="number" name="sort" value="${p?.sort ?? 0}"></label></div>
      <p class="muted small">${L('ทางลัด: 119 วัน = ผ่านทดลองงาน · 365 = 1 ปี · 1095 = 3 ปี — พนักงานจะเห็นว่า "มีสิทธิ์แล้ว" หรือ "อีกกี่วัน" จากวันเริ่มงานใน Sheet', 'Tip: 119 = after probation · 365 = 1 year — staff see "eligible" or "days to go" from their start date')}</p>
      <label class="check f"><input type="checkbox" name="draft" ${p?.status === 'draft' ? 'checked' : ''}> ${L('ฉบับร่าง (ยังไม่แสดง)', 'Draft (hidden)')}</label></form>`,
    actions: [...(p ? [{ label: L('ลบ', 'Delete'), kind: 'danger', run: async () => {
        if (!(await confirmBox(L('ลบรายการนี้?', 'Delete this?'), '', L('ลบ', 'Delete')))) return false;
        if (!report(await rpc('adm_hr_policy_save', { p_data: { ...p, status: 'archived' } }), L('ลบแล้ว', 'Deleted'))) return false; load(); return true; } }] : []),
      { label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
        const f = m.querySelector('#hf'), g = (n) => f.elements[n];
        const r = await rpc('adm_hr_policy_save', { p_data: { id: p?.id, kind, title: g('title').value, title_en: g('title_en').value, amount: g('amount').value,
          detail: g('detail').value, detail_en: g('detail_en').value, min_tenure_days: Number(g('min_tenure_days').value) || 0, sort: Number(g('sort').value) || 0,
          status: g('draft').checked ? 'draft' : 'active' } });
        if (!report(r, L('บันทึกแล้ว', 'Saved'))) return false; load(); return true; } }] });
  const editStep = (s) => modal({ title: s ? L('แก้ไขขั้นตอน', 'Edit step') : L('เพิ่มขั้นตอนเริ่มงาน', 'Add onboarding step'), wide: true,
    body: `<form id="of"><label class="f"><span>${L('ขั้นตอน (ไทย)', 'Step (Thai)')} *</span><input class="input" name="title" value="${esc(s?.title || '')}" placeholder="${L('เช่น อ่านระเบียบบริษัท, ตั้งรูปโปรไฟล์', 'e.g. Read company rules')}"></label>
      <label class="f"><span>${L('ขั้นตอน (อังกฤษ)', 'Step (English)')}</span><input class="input" name="title_en" value="${esc(s?.title_en || '')}"></label>
      <label class="f"><span>${L('รายละเอียด', 'Details')}</span><textarea class="input" name="detail" rows="3">${esc(s?.detail || '')}</textarea></label>
      <label class="f"><span>${L('ลิงก์ (https://… หรือหน้าในแอป เช่น #/docs, #/settings/profile)', 'Link (https://… or in-app page like #/docs)')}</span><input class="input" name="url" value="${esc(s?.url || '')}"></label>
      <div class="row wrap" style="gap:12px"><label class="f" style="width:140px"><span>${L('แต้ม', 'Points')}</span><input class="input" type="number" min="0" max="1000" name="points" value="${s?.points ?? 0}"></label>
        <label class="f" style="width:120px"><span>${L('ลำดับ', 'Order')}</span><input class="input" type="number" name="sort" value="${s?.sort ?? (D?.steps?.length || 0) + 1}"></label></div></form>`,
    actions: [...(s ? [{ label: L('ลบ', 'Delete'), kind: 'danger', run: async () => {
        if (!(await confirmBox(L('ลบขั้นตอนนี้?', 'Delete step?'), '', L('ลบ', 'Delete')))) return false;
        if (!report(await rpc('adm_onboarding_step_save', { p_data: { ...s, status: 'archived' } }), L('ลบแล้ว', 'Deleted'))) return false; load(); return true; } }] : []),
      { label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
        const f = m.querySelector('#of'), g = (n) => f.elements[n];
        const r = await rpc('adm_onboarding_step_save', { p_data: { id: s?.id, title: g('title').value, title_en: g('title_en').value, detail: g('detail').value,
          url: g('url').value, points: Number(g('points').value) || 0, sort: Number(g('sort').value) || 0, status: 'active' } });
        if (!report(r, L('บันทึกแล้ว', 'Saved'))) return false; load(); return true; } }] });

  const load = async () => {
    $$('#tabs button', view).forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    $('#add', view).hidden = tab === 'settings';
    const body = $('#body', view);
    if (tab === 'onboarding') {
      const r = await rpc('adm_onboarding'); if (!report(r) || !view.isConnected) return; D = r.data;
      body.innerHTML = `<div class="card pad"><p class="card-title">${L('ขั้นตอน', 'Steps')} <span class="muted small" style="font-weight:500">· ${L(`พนักงานใหม่เห็นใน ${D.days} วันแรก (ตั้งได้ที่แท็บตั้งค่า)`, `shown for the first ${D.days} days`)}</span></p>
          ${table(['#', L('ขั้นตอน', 'Step'), L('แต้ม', 'Pts'), L('ทำแล้ว (คน)', 'Done by'), ''], D.steps.map((s) => [num(s.sort), `<b>${esc(s.title)}</b>${s.url ? ` <small class="muted">${esc(s.url)}</small>` : ''}`, num(s.points), num(s.done_count), `<button class="btn sm" data-es="${s.id}">${icon('edit', 14)}</button>`]),
            L('ยังไม่มีขั้นตอน — กด "เพิ่ม"', 'No steps yet'))}</div>
        <div class="card pad" style="margin-top:var(--gap)"><p class="card-title">${L(`พนักงานใหม่ (${D.days} วันล่าสุด)`, `New joiners (last ${D.days} days)`)}</p>
          ${D.people.length ? D.people.map((p) => `<div class="list-item">${avatar(p.avatar, p.name, 34)}<div class="grow"><a class="ud-rowlink" href="#/user/${encodeURIComponent(p.emp_id)}"><b>${esc(p.name)}</b></a><br>
            <small class="muted">${esc(p.dept || '')} · ${L('เริ่มงาน', 'started')} ${date(p.start_date)}</small></div>
            <div style="width:140px"><div class="progress"><i style="width:${D.total ? Math.round((100 * p.done) / D.total) : 0}%"></i></div><small class="muted">${p.done}/${D.total}</small></div></div>`).join('')
            : `<div class="ch-empty">${L('ไม่มีพนักงานใหม่ในช่วงนี้', 'No new joiners in this period')}</div>`}</div>`;
      return;
    }
    const r = await rpc('adm_hr'); if (!report(r) || !view.isConnected) return; D = r.data;
    if (tab === 'settings') {
      body.innerHTML = `<div class="card pad" style="max-width:720px">
        <label class="f"><span>${L('ลิงก์ขอหนังสือรับรอง (Google Form / Drive) · ว่าง = แสดง "เร็วๆ นี้"', 'Employment-letter request link · empty = "Coming soon"')}</span><input class="input" id="cu" value="${esc(D.cert_request_url)}" placeholder="https://forms.gle/…"></label>
        <label class="f"><span>${L('หมายเหตุท้ายหน้าสิทธิ์วันลา/สวัสดิการ', 'Note shown under leave/benefits')}</span><textarea class="input" id="nt" rows="3" maxlength="1000">${esc(D.note)}</textarea></label>
        <label class="f" style="width:240px"><span>${L('แสดงเช็กลิสต์เริ่มงานกี่วัน', 'Show onboarding for (days)')}</span><input class="input" type="number" min="7" max="365" id="od" value="${D.onboarding_days}"></label>
        <button class="btn primary" id="saveSet">${L('บันทึก', 'Save')}</button></div>`;
      return;
    }
    const rows = D.items.filter((p) => p.kind === tab);
    body.innerHTML = `<div class="card pad">${table([L('รายการ', 'Item'), L('สิทธิ์', 'Entitlement'), L('ต้องทำงานครบ', 'Service required'), L('สถานะ', 'Status'), ''],
      rows.map((p) => [`<b>${esc(p.title)}</b>${p.detail ? `<br><small class="muted">${esc(String(p.detail).slice(0, 90))}</small>` : ''}`, esc(p.amount || '-'), tenureTxt(p.min_tenure_days),
        `<span class="tag ${p.status === 'active' ? 'ok' : 'warn'}">${p.status === 'active' ? L('แสดง', 'Visible') : L('ฉบับร่าง', 'Draft')}</span>`, `<button class="btn sm" data-ep="${p.id}">${icon('edit', 14)}</button>`]),
      L('ยังไม่มีรายการ — กด "เพิ่ม"', 'Nothing yet — click "Add"'))}</div><p class="muted small" style="margin:10px 4px">${L('พนักงานทุกคนเห็นหน้านี้แบบอ่านอย่างเดียว (เมนู บริการ > สิทธิ์วันลาและสวัสดิการ)', 'Everyone sees this read-only (Services > Leave & benefits)')}</p>`;
  };
  view.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; return load(); }
    if (e.target.closest('#add')) return tab === 'onboarding' ? editStep(null) : editPolicy(null, tab);
    const ep = e.target.closest('[data-ep]'); if (ep) { const p = D.items.find((x) => x.id === Number(ep.dataset.ep)); return editPolicy(p, p.kind); }
    const es = e.target.closest('[data-es]'); if (es) return editStep(D.steps.find((x) => x.id === Number(es.dataset.es)));
    if (e.target.closest('#saveSet')) {
      const url = $('#cu', view).value.trim();
      if (url && !/^https:\/\/\S+$/.test(url)) return toast(L('ลิงก์ต้องขึ้นต้นด้วย https://', 'Link must start with https://'), 'bad');
      if (report(await rpc('adm_hr_settings_set', { p_data: { cert_request_url: url, note: $('#nt', view).value, onboarding_days: Number($('#od', view).value) || 90 } }), L('บันทึกแล้ว', 'Saved'))) load();
    }
  });
  load();
}
