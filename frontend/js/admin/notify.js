// js/admin/notify.js — ส่งแจ้งเตือน: เลือกกลุ่ม (ทุกคน/แผนก/บทบาท/รายคน) · ตั้งเวลา · เทมเพลต · ประวัติ + สถิติเปิดอ่าน
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, report, confirmBox, modal, toast, $, $$ } from '../core/ui.js';
import { head } from './common.js';

const TYPES = () => [['all', L('ทุกคน', 'Everyone')], ['dept', L('ตามแผนก', 'By department')], ['role', L('ตามบทบาท', 'By role')], ['emp', L('รายคน', 'Specific people')]];

export default async function notify(view) {
  view.innerHTML = head('bell', L('ส่งแจ้งเตือน', 'Send notification')) + `
    <div class="ntf-grid">
      <form class="card pad" id="f">
        <div class="row wrap" style="gap:8px;margin-bottom:6px"><label class="f grow" style="margin:0"><span>${L('ใช้เทมเพลต', 'Use a template')}</span>
          <select class="input" id="tpl"><option value="">${L('— ไม่ใช้ —', '— none —')}</option></select></label>
          <button type="button" class="btn sm ghost" id="tplDel" hidden>${icon('trash', 14)} ${L('ลบเทมเพลตนี้', 'Delete template')}</button></div>
        <label class="f"><span>${L('ส่งถึง', 'Send to')}</span><div class="seg" id="ty">${TYPES().map(([v, t]) => `<button type="button" data-ty="${v}" class="${v === 'all' ? 'on' : ''}">${t}</button>`).join('')}</div></label>
        <div id="pick"></div>
        <p class="muted small" id="cnt" style="margin:4px 2px 12px"></p>
        <label class="f"><span>${L('หัวข้อ (ไทย)', 'Title (Thai)')} *</span><input class="input" id="t" maxlength="200"></label>
        <label class="f"><span>${L('หัวข้อ (อังกฤษ)', 'Title (English)')}</span><input class="input" id="te" maxlength="200"></label>
        <label class="f"><span>${L('ข้อความ (ไทย)', 'Message (Thai)')}</span><textarea class="input" id="b" rows="3"></textarea></label>
        <label class="f"><span>${L('ข้อความ (อังกฤษ)', 'Message (English)')}</span><textarea class="input" id="be" rows="2"></textarea></label>
        <label class="check f"><input type="checkbox" id="later"> ${L('ตั้งเวลาส่ง', 'Schedule for later')}</label>
        <label class="f" id="atWrap" hidden><span>${L('ส่งเมื่อ (เวลาไทย)', 'Send at (Thai time)')}</span><input class="input" type="datetime-local" id="at"></label>
        <div class="row wrap" style="gap:8px"><button class="btn primary" id="go">${icon('send', 16)} ${L('ส่ง', 'Send')}</button>
          <button type="button" class="btn ghost" id="tplSave">${icon('archive', 16)} ${L('บันทึกเป็นเทมเพลต', 'Save as template')}</button></div>
      </form>
      <div class="card pad ntf-prev"><p class="card-title">${icon('eye', 14)} ${L('ตัวอย่างที่พนักงานเห็น', 'Preview')}</p>
        <div class="list-item unread"><span class="av brand-ic" style="--s:40px">${icon('bell', 20)}</span>
          <div class="grow"><b id="pvT">${L('หัวข้อ', 'Title')}</b><br><span class="small" id="pvB"></span><br><small class="muted">${L('เมื่อสักครู่', 'just now')}</small></div><span class="pdot online"></span></div></div>
    </div>
    <div class="card pad" style="margin-top:var(--gap)"><p class="card-title">${icon('history', 14)} ${L('ส่งไปแล้ว / ตั้งเวลาไว้', 'Sent & scheduled')}</p><div id="hist"><div class="skel"></div></div></div>`;

  let meta = { depts: [], roles: [], templates: [], employees: 0 }, type = 'all', tm;
  const target = () => {
    if (type === 'all') return { type };
    if (type === 'emp') return { type, ids: $('#ids', view)?.value.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean) || [] };
    return { type, ids: $$('#pick input:checked', view).map((i) => i.value) };
  };
  const recount = () => {
    clearTimeout(tm);
    tm = setTimeout(async () => {
      const t = target();
      if (t.type === 'all') { $('#cnt', view).textContent = L(`ถึงพนักงานทุกคน ${num(meta.employees)} คน`, `To all ${num(meta.employees)} employees`); return; }
      if (!t.ids.length) { $('#cnt', view).textContent = L('ยังไม่ได้เลือกผู้รับ', 'No recipients selected'); return; }
      const r = await rpc('adm_notify_count', { p_target: t });
      if (r.ok && view.isConnected) $('#cnt', view).innerHTML = L(`ผู้รับ <b>${num(r.data.n)}</b> คน`, `<b>${num(r.data.n)}</b> recipients`);
    }, 250);
  };
  const paintPick = () => {
    const box = $('#pick', view);
    if (type === 'dept') box.innerHTML = `<div class="ntf-checks">${meta.depts.map((d) => `<label class="check"><input type="checkbox" value="${d.id}"> ${esc(L(d.name_th, d.name_en || d.name_th))} <span class="muted small">(${d.n})</span></label>`).join('')}</div>`;
    else if (type === 'role') box.innerHTML = `<div class="ntf-checks">${meta.roles.map((r) => `<label class="check"><input type="checkbox" value="${esc(r.role)}"> ${esc(r.role)} <span class="muted small">(${r.n})</span></label>`).join('')}</div>`;
    else if (type === 'emp') box.innerHTML = `<label class="f"><span>${L('รหัสพนักงาน (คั่นด้วยเว้นวรรค จุลภาค หรือขึ้นบรรทัด)', 'Employee IDs (separated by space, comma or newline)')}</span><textarea class="input" id="ids" rows="2"></textarea></label>`;
    else box.innerHTML = '';
    recount();
  };
  const preview = () => { $('#pvT', view).textContent = $('#t', view).value || L('หัวข้อ', 'Title'); $('#pvB', view).textContent = $('#b', view).value; };
  const paintTpl = () => {
    $('#tpl', view).innerHTML = `<option value="">${L('— ไม่ใช้ —', '— none —')}</option>` + meta.templates.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
    $('#tplDel', view).hidden = true;
  };
  const loadMeta = async () => {
    const r = await rpc('adm_notify_meta');
    if (!report(r) || !view.isConnected) return;
    meta = r.data; paintTpl(); paintPick();
  };
  const loadHist = async () => {
    const r = await rpc('adm_notify_history', { p_limit: 30 });
    if (!report(r) || !view.isConnected) return;
    const tgt = (t) => t.type === 'all' ? L('ทุกคน', 'Everyone') : t.type === 'dept'
      ? (t.ids || []).map((id) => { const d = meta.depts.find((x) => String(x.id) === String(id)); return d ? L(d.name_th, d.name_en || d.name_th) : id; }).join(', ')
      : (t.ids || []).join(', ');
    $('#hist', view).innerHTML = r.data.items.length ? r.data.items.map((x) => {
      const pct = x.recipients ? Math.round((100 * x.reads) / x.recipients) : 0;
      const st = x.cancelled_at ? `<span class="tag">${L('ยกเลิกแล้ว', 'Cancelled')}</span>`
        : !x.sent_at ? `<span class="tag warn">${icon('clock', 12)} ${L('ส่ง', 'at')} ${date(x.send_at, true)}</span> <button class="btn sm ghost" data-cancel="${x.id}">${L('ยกเลิก', 'Cancel')}</button>`
        : `<span class="ntf-rate" title="${L('เปิดอ่าน', 'Opened')} ${num(x.reads)}/${num(x.recipients)}"><span class="hbar-track"><i style="width:${pct}%;background:var(--brand)"></i></span><b>${pct}%</b></span>`;
      return `<div class="list-item"><div class="grow"><b>${esc(x.title)}</b><br><small class="muted">${esc(tgt(x.target))} · ${x.sent_at ? date(x.sent_at, true) + ' · ' + L(`${num(x.recipients)} คน · อ่าน ${num(x.reads)}`, `${num(x.recipients)} people · ${num(x.reads)} read`) : ''}${x.by ? ' · ' + esc(x.by) : ''}</small></div>${st}</div>`;
    }).join('') : `<div class="ch-empty">${L('ยังไม่เคยส่ง', 'Nothing sent yet')}</div>`;
  };

  view.addEventListener('input', (e) => { if (['t', 'b'].includes(e.target.id)) preview(); if (e.target.id === 'ids') recount(); });
  view.addEventListener('change', (e) => {
    if (e.target.closest('#pick')) recount();
    if (e.target.id === 'later') $('#atWrap', view).hidden = !e.target.checked;
    if (e.target.id === 'tpl') {
      const t = meta.templates.find((x) => String(x.id) === e.target.value);
      $('#tplDel', view).hidden = !t;
      if (t) { $('#t', view).value = t.title || ''; $('#te', view).value = t.title_en || ''; $('#b', view).value = t.body || ''; $('#be', view).value = t.body_en || ''; preview(); }
    }
  });
  view.addEventListener('click', async (e) => {
    const ty = e.target.closest('[data-ty]');
    if (ty) { type = ty.dataset.ty; $$('#ty button', view).forEach((b) => b.classList.toggle('on', b === ty)); return paintPick(); }
    const c = e.target.closest('[data-cancel]');
    if (c && await confirmBox(L('ยกเลิกการส่งนี้?', 'Cancel this send?'), L('แจ้งเตือนที่ตั้งเวลาไว้จะไม่ถูกส่ง', 'The scheduled notification will not be sent'), L('ยกเลิกการส่ง', 'Cancel send'))) {
      if (report(await rpc('adm_notify_cancel', { p_id: Number(c.dataset.cancel) }), L('ยกเลิกแล้ว', 'Cancelled'))) loadHist();
      return;
    }
    if (e.target.closest('#tplSave')) {
      if (!$('#t', view).value.trim()) return toast(L('ใส่หัวข้อก่อน', 'Enter a title first'), 'bad');
      await modal({ title: L('บันทึกเป็นเทมเพลต', 'Save as template'),
        body: `<label class="f"><span>${L('ชื่อเทมเพลต', 'Template name')}</span><input class="input" id="tplName" maxlength="80" value="${esc($('#t', view).value.trim().slice(0, 40))}"></label>`,
        actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
          const name = m.querySelector('#tplName').value.trim(); if (!name) return false;
          const r = await rpc('adm_notify_template_save', { p_data: { name, title: $('#t', view).value, title_en: $('#te', view).value, body: $('#b', view).value, body_en: $('#be', view).value } });
          if (!report(r, L('บันทึกเทมเพลตแล้ว', 'Template saved'))) return false;
          loadMeta(); return true;
        } }] });
      return;
    }
    if (e.target.closest('#tplDel')) {
      const id = Number($('#tpl', view).value);
      if (id && await confirmBox(L('ลบเทมเพลตนี้?', 'Delete this template?'), '', L('ลบ', 'Delete')) && report(await rpc('adm_notify_template_delete', { p_id: id }), L('ลบแล้ว', 'Deleted'))) loadMeta();
    }
  });
  $('#f', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const t = target();
    if (!$('#t', view).value.trim()) return toast(L('ใส่หัวข้อก่อน', 'Enter a title first'), 'bad');
    if (t.type !== 'all' && !t.ids.length) return toast(L('เลือกผู้รับก่อน', 'Choose recipients first'), 'bad');
    const later = $('#later', view).checked && $('#at', view).value;
    const sendAt = later ? new Date($('#at', view).value + ':00+07:00').toISOString() : null;
    if (later && new Date(sendAt) <= new Date()) return toast(L('เวลาที่ตั้งต้องเป็นอนาคต', 'Pick a time in the future'), 'bad');
    if (!(await confirmBox(later ? L('ตั้งเวลาส่ง?', 'Schedule this?') : L('ส่งตอนนี้?', 'Send now?'), `${$('#t', view).value}\n${$('#cnt', view).textContent}`, later ? L('ตั้งเวลา', 'Schedule') : L('ส่ง', 'Send')))) return;
    const r = await rpc('adm_notify_send', { p_data: { target: t, title: $('#t', view).value, title_en: $('#te', view).value, body: $('#b', view).value, body_en: $('#be', view).value, send_at: sendAt } });
    if (!report(r, r.ok && r.data.scheduled ? L('ตั้งเวลาแล้ว', 'Scheduled') : L(`ส่งแล้ว ${num(r.data?.recipients)} คน`, `Sent to ${num(r.data?.recipients)}`))) return;
    ['t', 'te', 'b', 'be'].forEach((id) => ($(`#${id}`, view).value = '')); $('#later', view).checked = false; $('#atWrap', view).hidden = true; preview();
    loadHist();
  });
  await loadMeta(); loadHist();
}
