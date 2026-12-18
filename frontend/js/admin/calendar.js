// js/admin/calendar.js — ปฏิทินบริษัท: เพิ่มวันหยุด / นัดหมาย / กิจกรรม · ติ๊ก "ดันขึ้นฟีด" ให้ทุกคนเห็นในฟีดชุมชน
import { rpc } from '../core/api.js';
import { L, esc, icon, report, toast, modal, confirmBox, $ } from '../core/ui.js';
import { head, table } from './common.js';

const pad = (n) => String(n).padStart(2, '0');
const CELL_SWATCHES = ['#fef3c7', '#fee2e2', '#dcfce7', '#dbeafe', '#f3e8ff', '#fce7f3', '#ffedd5', '#ccfbf1'];
const NOTE_SWATCHES = ['#b45309', '#dc2626', '#15803d', '#1d4ed8', '#7e22ce', '#be185d', '#c2410c', '#0f766e'];
const safeHex = (v) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : '');

export default async function calendarAdmin(view) {
  const now = new Date(Date.now() + 7 * 3600e3);
  let y = now.getUTCFullYear(); let m = now.getUTCMonth();
  let depts = null, people = null;
  const ensureLists = async () => {
    if (!depts) { const d = await rpc('adm_departments'); depts = d.ok ? d.data.items : []; }
    if (!people) { const u = await rpc('adm_users', { p_limit: 400, p_status: 'active' }); people = u.ok ? u.data.items : []; }
  };
  view.innerHTML = head('calendar', L('ปฏิทินและนัดหมาย', 'Calendar & events'),
    `<button class="btn primary" id="cNew">${icon('plus', 16)} ${L('เพิ่มวัน/นัดหมาย', 'Add item')}</button>`)
    + `<p class="muted small">${L('ใส่สีช่องวัน/สีโน้ต · แท็กพนักงานหรือแผนก (แจ้งเตือนอัตโนมัติ) · ปักหมุดด้านขวาจะค้างไว้จนกว่าจะเลยวันหรือแก้ไข',
      'Color day cells & notes · tag people/departments (auto-notifies) · pinned items stay on the right panel until passed or edited')}</p>
      <div class="row" style="margin:10px 0"><button class="icon-btn" id="prev">${icon('left')}</button><b id="mt" style="min-width:170px;text-align:center"></b>
        <button class="icon-btn" id="next">${icon('right')}</button></div><div class="card" id="cBody"><div class="skel" style="height:200px"></div></div>`;
  const load = async () => {
    const from = `${y}-${pad(m + 1)}-01`;
    const to = `${y}-${pad(m + 1)}-${pad(new Date(Date.UTC(y, m + 1, 0)).getUTCDate())}`;
    $('#mt', view).textContent = new Date(Date.UTC(y, m, 1)).toLocaleDateString(L('th-TH', 'en-GB'), { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const r = await rpc('adm_calendar', { p_from: from, p_to: to });
    if (!report(r)) return;
    const items = r.data.items;
    $('#cBody', view).innerHTML = table([L('วันที่', 'Date'), L('ชนิด', 'Type'), L('หัวข้อ / สี / แท็ก', 'Title / Color / Tags'), L('เวลา', 'Time'), L('ปักหมุด/ฟีด', 'Pin/Feed'), ''],
      items.map((c) => {
        const cc = safeHex(c.cell_color), nc = safeHex(c.note_color);
        const tagInfo = [].concat(c.tagged_dept_names || [], c.tagged_emp_names || []);
        return [
          `${cc ? `<span class="cal-cdot" style="background:${cc}" title="${L('สีช่องวัน', 'Cell color')}"></span> ` : ''}${esc(new Date(c.day + 'T00:00:00Z').toLocaleDateString(L('th-TH', 'en-GB'), { day: 'numeric', month: 'short', timeZone: 'UTC' }))}`,
          `<span class="tag ${c.kind === 'holiday' ? 'bad' : 'accent'}">${c.kind === 'holiday' ? L('วันหยุด', 'Holiday') : L('นัดหมาย', 'Event')}</span>`,
          `<b>${esc(c.label_th)}</b>${c.note ? `<br><small class="${nc ? 'cal-note' : 'muted'}" ${nc ? `style="--nc:${nc}"` : ''}>${esc(c.note)}</small>` : ''}${tagInfo.length ? `<br><small class="muted">🏷️ ${esc(tagInfo.slice(0, 4).join(', '))}${tagInfo.length > 4 ? ` +${tagInfo.length - 4}` : ''}</small>` : ''}`,
          esc(c.time || ''),
          `${c.pinned ? `<span class="tag warn">📌 ${L('ปักหมุด', 'Pinned')}</span> ` : ''}${c.to_feed ? `<span class="tag accent">${L('ขึ้นฟีด', 'Feed')}</span>` : ''}`,
          `<button class="btn sm" data-ed="${c.id}">${icon('edit', 14)}</button> <button class="btn sm ghost" data-del="${c.id}">${icon('trash', 14)}</button>`,
        ];
      }),
      L('เดือนนี้ยังไม่มีรายการ', 'Nothing this month'));
    $('#cBody', view).onclick = async (e) => {
      const ed = e.target.closest('[data-ed]'); if (ed) { await ensureLists(); return edit(items.find((x) => String(x.id) === ed.dataset.ed), load, depts, people); }
      const del = e.target.closest('[data-del]');
      if (del && await confirmBox(L('ลบรายการนี้?', 'Delete this item?'), L('จะหายจากปฏิทินและฟีดของทุกคน', 'Removed from everyone\'s calendar and feed'))) {
        if (report(await rpc('adm_calendar_delete', { p_id: Number(del.dataset.del) }), L('ลบแล้ว', 'Deleted'))) load();
      }
    };
  };
  $('#prev', view).onclick = () => { m--; if (m < 0) { m = 11; y--; } load(); };
  $('#next', view).onclick = () => { m++; if (m > 11) { m = 0; y++; } load(); };
  $('#cNew', view).onclick = async () => { await ensureLists(); edit({ day: `${y}-${pad(m + 1)}-${pad(now.getUTCMonth() === m ? now.getUTCDate() : 1)}`, kind: 'event', to_feed: false, pinned: false }, load, depts, people); };
  load();
}

function edit(c, after, depts = [], people = []) {
  let cellColor = safeHex(c.cell_color);
  let noteColor = safeHex(c.note_color);
  const selDepts = new Set((c.tagged_depts || []).map(Number));
  const selEmps = new Set(c.tagged_emps || []);
  const swRow = (cls, list, cur) => `<div class="cal-swatches" data-sw="${cls}">${list.map((h) =>
    `<button type="button" class="cal-sw ${cur === h ? 'on' : ''}" data-c="${h}" style="background:${h}" title="${h}"></button>`).join('')}
    <input type="color" class="cal-cpick" data-pick="${cls}" value="${cur || '#00c3b3'}" title="${L('เลือกสีเอง', 'Custom color')}">
    <button type="button" class="btn sm ghost" data-clr="${cls}">${L('ไม่ใส่สี', 'Clear')}</button></div>`;
  modal({
    title: c.id ? L('แก้ไขรายการปฏิทิน', 'Edit calendar item') : L('เพิ่มวัน/นัดหมาย', 'Add calendar item'), wide: true,
    body: `<form id="cf" class="stack">
      <div class="row wrap"><label class="f grow"><span>${L('วันที่ *', 'Date *')}</span><input class="input" type="date" name="day" value="${esc(c.day)}" required></label>
        <label class="f grow"><span>${L('ชนิด', 'Type')}</span><select class="input" name="kind">
          <option value="event" ${c.kind !== 'holiday' ? 'selected' : ''}>${L('นัดหมาย / กิจกรรม', 'Event')}</option>
          <option value="holiday" ${c.kind === 'holiday' ? 'selected' : ''}>${L('วันหยุด', 'Holiday')}</option></select></label>
        <label class="f grow"><span>${L('เวลา (ไม่บังคับ)', 'Time (optional)')}</span><input class="input" name="time" maxlength="40" value="${esc(c.time || '')}" placeholder="13:30-15:00"></label></div>
      <label class="f"><span>${L('หัวข้อ (ไทย) *', 'Title (TH) *')}</span><input class="input" name="label_th" maxlength="120" value="${esc(c.label_th || '')}" required></label>
      <label class="f"><span>${L('หัวข้อ (อังกฤษ)', 'Title (EN)')}</span><input class="input" name="label_en" maxlength="120" value="${esc(c.label_en || '')}"></label>
      <label class="f"><span>${L('โน้ต / รายละเอียด (สถานที่ สิ่งที่ต้องเตรียม)', 'Note / details')}</span><textarea class="input" name="note" rows="3" maxlength="500">${esc(c.note || '')}</textarea></label>
      <div class="row wrap" style="gap:14px">
        <div class="f grow"><span>🎨 ${L('สีช่องวันในปฏิทิน', 'Day cell color')}</span>${swRow('cell', CELL_SWATCHES, cellColor)}</div>
        <div class="f grow"><span>🖍️ ${L('สีโน้ต/ข้อความเน้น', 'Note highlight color')}</span>${swRow('note', NOTE_SWATCHES, noteColor)}</div>
      </div>
      <div class="f"><span>👥 ${L('แท็กแผนก (ไม่เลือกเลย = ทุกคนเห็น · เลือกแล้วจะแจ้งเตือนทั้งแผนก)', 'Tag departments (empty = everyone · notifies department)')}</span>
        <div class="cal-tag-box" id="deptBox">${depts.map((d) => `<label class="cal-pill"><input type="checkbox" value="${d.id}" ${selDepts.has(Number(d.id)) ? 'checked' : ''}><span>${esc(L(d.name_th, d.name_en || d.name_th))}</span></label>`).join('')}</div></div>
      <div class="f"><span>🏷️ ${L('แท็กพนักงานรายคน (จะส่งแจ้งเตือนให้คนที่ถูกแท็ก)', 'Tag specific employees (notifies tagged people)')}</span>
        <div class="cal-chips" id="empChips"></div>
        <input class="input" id="empSearch" placeholder="${L('พิมพ์ชื่อหรือรหัสพนักงานเพื่อเพิ่ม...', 'Search name or ID to tag...')}" autocomplete="off">
        <div class="cal-emp-drop" id="empDrop" hidden></div></div>
      <label class="check f"><input type="checkbox" name="pinned" ${c.pinned ? 'checked' : ''}> 📌 ${L('ปักหมุดวันสำคัญไว้แถบขวา (ค้างไว้จนกว่าจะเลยวันหรือแอดมินแก้ไข/ลบ)', 'Pin to right-side Important Dates panel (stays until passed or edited)')}</label>
      <label class="check f"><input type="checkbox" name="to_feed" ${c.to_feed ? 'checked' : ''}> ${L('ดันขึ้นฟีดชุมชน (ทุกคนเห็นในหน้าแรก)', 'Post to the community feed')}</label>
    </form>`,
    onOpen: (mm) => {
      const syncSw = (kind, val) => {
        mm.querySelectorAll(`[data-sw="${kind}"] .cal-sw`).forEach((b) => b.classList.toggle('on', b.dataset.c === val));
        const pk = mm.querySelector(`[data-pick="${kind}"]`); if (pk && val) pk.value = val;
      };
      mm.addEventListener('click', (e) => {
        const sw = e.target.closest('.cal-sw');
        if (sw) {
          const kind = sw.closest('[data-sw]').dataset.sw;
          if (kind === 'cell') cellColor = sw.dataset.c; else noteColor = sw.dataset.c;
          syncSw(kind, sw.dataset.c);
          return;
        }
        const clr = e.target.closest('[data-clr]');
        if (clr) {
          const kind = clr.dataset.clr;
          if (kind === 'cell') cellColor = ''; else noteColor = '';
          syncSw(kind, '');
          return;
        }
        const rm = e.target.closest('[data-rm-emp]');
        if (rm) { selEmps.delete(rm.dataset.rmEmp); paintChips(); return; }
        const add = e.target.closest('[data-add-emp]');
        if (add) { selEmps.add(add.dataset.addEmp); paintChips(); mm.querySelector('#empSearch').value = ''; mm.querySelector('#empDrop').hidden = true; }
      });
      mm.addEventListener('input', (e) => {
        const pk = e.target.closest('[data-pick]');
        if (pk) {
          if (pk.dataset.pick === 'cell') cellColor = pk.value; else noteColor = pk.value;
          syncSw(pk.dataset.pick, pk.value);
          return;
        }
        if (e.target.id === 'empSearch') {
          const q = e.target.value.trim().toLowerCase();
          const drop = mm.querySelector('#empDrop');
          if (!q) { drop.hidden = true; return; }
          const hits = people.filter((p) => !selEmps.has(p.emp_id) && (`${p.emp_id} ${p.name} ${p.nick_th || ''} ${p.dept_th || ''}`.toLowerCase().includes(q))).slice(0, 8);
          drop.innerHTML = hits.length ? hits.map((p) => `<button type="button" class="cal-emp-opt" data-add-emp="${esc(p.emp_id)}"><b>${esc(p.name)}</b> <small class="muted">${esc(p.emp_id)}${p.dept_th ? ' · ' + esc(p.dept_th) : ''}</small></button>`).join('')
            : `<div class="muted small" style="padding:8px">${L('ไม่พบพนักงาน', 'No match')}</div>`;
          drop.hidden = false;
        }
      });
      const paintChips = () => {
        const box = mm.querySelector('#empChips');
        box.innerHTML = [...selEmps].map((id) => {
          const p = people.find((x) => x.emp_id === id);
          return `<span class="tag accent">${esc(p ? p.name : id)} <button type="button" class="cal-x" data-rm-emp="${esc(id)}">✕</button></span>`;
        }).join('');
      };
      paintChips();
    },
    actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost' }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (mm) => {
      const f = mm.querySelector('#cf');
      const taggedDepts = Array.from(mm.querySelectorAll('#deptBox input:checked')).map((i) => Number(i.value));
      const d = {
        id: c.id || '', day: f.day.value, kind: f.kind.value, time: f.time.value.trim(),
        label_th: f.label_th.value.trim(), label_en: f.label_en.value.trim(), note: f.note.value.trim(),
        to_feed: f.to_feed.checked, pinned: f.pinned.checked,
        color: c.color || '', cell_color: cellColor, note_color: noteColor,
        tagged_emps: [...selEmps], tagged_depts: taggedDepts,
      };
      if (!d.day || !d.label_th) { toast(L('ใส่วันที่และหัวข้อ', 'Date and title required'), 'bad'); return false; }
      const r = await rpc('adm_calendar_save', { p_data: d });
      if (!report(r, d.pinned ? L('บันทึกและปักหมุดแล้ว', 'Saved & pinned') : L('บันทึกแล้ว', 'Saved'))) return false;
      after();
    } }],
  });
}
