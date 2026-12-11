// js/admin/suggestions.js — กล่องข้อเสนอแนะ: กรองสถานะ · เปลี่ยนสถานะ · ตอบกลับ (ผู้ส่งเห็นผ่านรหัส/แจ้งเตือน) · ไม่ระบุตัวตน = ไม่มีชื่อจริงๆ
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, report, modal, $, $$ } from '../core/ui.js';
import { head } from './common.js';

const ST = () => [['new', L('ใหม่', 'New'), 'warn'], ['reviewing', L('กำลังพิจารณา', 'Reviewing'), 'accent'], ['done', L('ดำเนินการแล้ว', 'Done'), 'ok'], ['declined', L('ไม่ดำเนินการ', 'Declined'), 'bad']];

export default async function suggestionsAdmin(view) {
  let status = 'new', items = [];
  view.innerHTML = head('sparkle', L('กล่องข้อเสนอแนะ', 'Suggestion box'))
    + `<p class="muted small" style="margin:-6px 2px 12px">${L('ข้อความที่ส่งแบบไม่ระบุตัวตน ระบบไม่ได้เก็บรหัสพนักงานไว้เลย — ไม่มีใครย้อนหาผู้ส่งได้', 'Anonymous messages are stored without any employee ID — nobody can trace the sender')}</p>
      <div class="tabs" id="tabs"></div><div class="card pad" id="list"><div class="skel"></div></div>`;
  const load = async () => {
    const r = await rpc('adm_suggestions', { p_status: status || null }); if (!report(r) || !view.isConnected) return;
    items = r.data.items; const c = r.data.counts || {};
    $('#tabs', view).innerHTML = ST().map(([v, t]) => `<button data-s="${v}" class="${status === v ? 'on' : ''}">${t}${c[v] ? ` <span class="tag">${num(c[v])}</span>` : ''}</button>`).join('')
      + `<button data-s="" class="${status ? '' : 'on'}">${L('ทั้งหมด', 'All')}</button>`;
    const st = Object.fromEntries(ST().map(([v, t, k]) => [v, [t, k]]));
    $('#list', view).innerHTML = items.length ? items.map((s) => `<div class="list-item" style="align-items:flex-start">
        <div class="grow"><div class="row wrap" style="gap:6px"><span class="tag ${st[s.status][1]}">${st[s.status][0]}</span><span class="tag">${esc(s.category)}</span>
          <small class="muted">${date(s.created_at, true)} · ${s.by ? esc(s.by) : `${icon('lock', 11)} ${L('ไม่ระบุตัวตน', 'Anonymous')}`}</small></div>
          <p style="margin:6px 0;white-space:pre-line">${esc(s.body)}</p>
          ${s.reply ? `<div class="sug-reply"><b>${L('ตอบแล้ว', 'Replied')}</b> <small class="muted">${esc(s.replied_by || '')} · ${date(s.replied_at, true)}</small><br>${esc(s.reply)}</div>` : ''}</div>
        <button class="btn sm" data-r="${s.id}">${icon('edit', 14)} ${L('ตอบ/สถานะ', 'Reply')}</button></div>`).join('')
      : `<div class="ch-empty">${L('ไม่มีรายการ', 'Nothing here')}</div>`;
  };
  view.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-s]'); if (t) { status = t.dataset.s; return load(); }
    const b = e.target.closest('[data-r]'); if (!b) return;
    const s = items.find((x) => x.id === Number(b.dataset.r));
    await modal({ title: L('ตอบข้อเสนอแนะ', 'Reply to suggestion'), wide: true,
      body: `<p style="white-space:pre-line;background:var(--brand-50);padding:10px 12px;border-radius:10px">${esc(s.body)}</p>
        <label class="f"><span>${L('สถานะ', 'Status')}</span><select class="input" id="sSt">${ST().map(([v, tt]) => `<option value="${v}" ${s.status === v ? 'selected' : ''}>${tt}</option>`).join('')}</select></label>
        <label class="f"><span>${L('คำตอบ (ผู้ส่งเห็น · ไม่ใส่ก็ได้)', 'Reply (visible to sender · optional)')}</span><textarea class="input" id="sRe" rows="4" maxlength="2000">${esc(s.reply || '')}</textarea></label>
        <p class="muted small">${s.by ? L('ผู้ส่งจะได้รับแจ้งเตือนเมื่อคุณตอบ', 'The sender is notified when you reply') : L('ผู้ส่งไม่ระบุตัวตน — จะเห็นคำตอบเมื่อเปิดหน้ากล่องข้อเสนอแนะ (ผ่านรหัสติดตาม)', 'Anonymous sender — they see the reply via their tracking code')}</p>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
        const re = m.querySelector('#sRe').value.trim();
        const r = await rpc('adm_suggestion_update', { p_id: s.id, p_status: m.querySelector('#sSt').value, p_reply: re && re !== (s.reply || '') ? re : null });
        if (!report(r, L('บันทึกแล้ว', 'Saved'))) return false;
        load(); return true;
      } }] });
  });
  load();
}
