// js/admin/calendar.js — ปฏิทินบริษัท: เพิ่มวันหยุด / นัดหมาย / กิจกรรม · ติ๊ก "ดันขึ้นฟีด" ให้ทุกคนเห็นในฟีดชุมชน
import { rpc } from '../core/api.js';
import { L, esc, icon, report, toast, modal, confirmBox, $ } from '../core/ui.js';
import { head, table } from './common.js';

const pad = (n) => String(n).padStart(2, '0');

export default async function calendarAdmin(view) {
  const now = new Date(Date.now() + 7 * 3600e3);
  let y = now.getUTCFullYear(); let m = now.getUTCMonth();
  view.innerHTML = head('calendar', L('ปฏิทินและนัดหมาย', 'Calendar & events'),
    `<button class="btn primary" id="cNew">${icon('plus', 16)} ${L('เพิ่มวัน/นัดหมาย', 'Add item')}</button>`)
    + `<p class="muted small">${L('ทุกคนเห็นในหน้าปฏิทิน · ติ๊ก "ดันขึ้นฟีด" เพื่อแจ้งในฟีดชุมชนหน้าแรก · วันนั้นจะขึ้น "วันนี้ในปฏิทิน" ให้เองด้วย',
      'Everyone sees these in Calendar · tick "Post to feed" to announce on the home feed')}</p>
      <div class="row" style="margin:10px 0"><button class="icon-btn" id="prev">${icon('left')}</button><b id="mt" style="min-width:170px;text-align:center"></b>
        <button class="icon-btn" id="next">${icon('right')}</button></div><div class="card" id="cBody"><div class="skel" style="height:200px"></div></div>`;
  const load = async () => {
    const from = `${y}-${pad(m + 1)}-01`;
    const to = `${y}-${pad(m + 1)}-${pad(new Date(Date.UTC(y, m + 1, 0)).getUTCDate())}`;
    $('#mt', view).textContent = new Date(Date.UTC(y, m, 1)).toLocaleDateString(L('th-TH', 'en-GB'), { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const r = await rpc('adm_calendar', { p_from: from, p_to: to });
    if (!report(r)) return;
    const items = r.data.items;
    $('#cBody', view).innerHTML = table([L('วันที่', 'Date'), L('ชนิด', 'Type'), L('หัวข้อ', 'Title'), L('เวลา', 'Time'), L('ฟีด', 'Feed'), ''],
      items.map((c) => [esc(new Date(c.day + 'T00:00:00Z').toLocaleDateString(L('th-TH', 'en-GB'), { day: 'numeric', month: 'short', timeZone: 'UTC' })),
        `<span class="tag ${c.kind === 'holiday' ? 'bad' : 'accent'}">${c.kind === 'holiday' ? L('วันหยุด', 'Holiday') : L('นัดหมาย', 'Event')}</span>`,
        `<b>${esc(c.label_th)}</b>${c.note ? `<br><small class="muted">${esc(c.note)}</small>` : ''}`, esc(c.time || ''),
        c.to_feed ? `<span class="tag accent">${L('ขึ้นฟีด', 'On feed')}</span>` : '',
        `<button class="btn sm" data-ed="${c.id}">${icon('edit', 14)}</button> <button class="btn sm ghost" data-del="${c.id}">${icon('trash', 14)}</button>`]),
      L('เดือนนี้ยังไม่มีรายการ', 'Nothing this month'));
    $('#cBody', view).onclick = async (e) => {
      const ed = e.target.closest('[data-ed]'); if (ed) return edit(items.find((x) => String(x.id) === ed.dataset.ed), load);
      const del = e.target.closest('[data-del]');
      if (del && await confirmBox(L('ลบรายการนี้?', 'Delete this item?'), L('จะหายจากปฏิทินและฟีดของทุกคน', 'Removed from everyone\'s calendar and feed'))) {
        if (report(await rpc('adm_calendar_delete', { p_id: Number(del.dataset.del) }), L('ลบแล้ว', 'Deleted'))) load();
      }
    };
  };
  $('#prev', view).onclick = () => { m--; if (m < 0) { m = 11; y--; } load(); };
  $('#next', view).onclick = () => { m++; if (m > 11) { m = 0; y++; } load(); };
  $('#cNew', view).onclick = () => edit({ day: `${y}-${pad(m + 1)}-${pad(now.getUTCMonth() === m ? now.getUTCDate() : 1)}`, kind: 'event', to_feed: true }, load);
  load();
}

function edit(c, after) {
  modal({
    title: c.id ? L('แก้ไขรายการ', 'Edit item') : L('เพิ่มวัน/นัดหมาย', 'Add item'), wide: true,
    body: `<form id="cf" class="stack">
      <div class="row"><label class="f grow"><span>${L('วันที่ *', 'Date *')}</span><input class="input" type="date" name="day" value="${esc(c.day)}" required></label>
        <label class="f grow"><span>${L('ชนิด', 'Type')}</span><select class="input" name="kind">
          <option value="event" ${c.kind !== 'holiday' ? 'selected' : ''}>${L('นัดหมาย / กิจกรรม', 'Event')}</option>
          <option value="holiday" ${c.kind === 'holiday' ? 'selected' : ''}>${L('วันหยุด', 'Holiday')}</option></select></label>
        <label class="f grow"><span>${L('เวลา (ไม่บังคับ)', 'Time (optional)')}</span><input class="input" name="time" maxlength="40" value="${esc(c.time || '')}" placeholder="13:30-15:00"></label></div>
      <label class="f"><span>${L('หัวข้อ (ไทย) *', 'Title (TH) *')}</span><input class="input" name="label_th" maxlength="120" value="${esc(c.label_th || '')}" required></label>
      <label class="f"><span>${L('หัวข้อ (อังกฤษ)', 'Title (EN)')}</span><input class="input" name="label_en" maxlength="120" value="${esc(c.label_en || '')}"></label>
      <label class="f"><span>${L('โน้ต / รายละเอียด (สถานที่ สิ่งที่ต้องเตรียม)', 'Note / details')}</span><textarea class="input" name="note" rows="3" maxlength="500">${esc(c.note || '')}</textarea></label>
      <label class="check f"><input type="checkbox" name="to_feed" ${c.to_feed ? 'checked' : ''}> ${L('ดันขึ้นฟีดชุมชน (ทุกคนเห็นในหน้าแรก)', 'Post to the community feed')}</label>
    </form>`,
    actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost' }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (mm) => {
      const f = mm.querySelector('#cf');
      const d = { id: c.id || '', day: f.day.value, kind: f.kind.value, time: f.time.value.trim(), label_th: f.label_th.value.trim(),
        label_en: f.label_en.value.trim(), note: f.note.value.trim(), to_feed: f.to_feed.checked, color: c.color || '' };
      if (!d.day || !d.label_th) { toast(L('ใส่วันที่และหัวข้อ', 'Date and title required'), 'bad'); return false; }
      const r = await rpc('adm_calendar_save', { p_data: d });
      if (!report(r, d.to_feed ? L('บันทึกแล้ว · ขึ้นฟีดแล้ว', 'Saved · posted to feed') : L('บันทึกแล้ว', 'Saved'))) return false;
      after();
    } }],
  });
}
