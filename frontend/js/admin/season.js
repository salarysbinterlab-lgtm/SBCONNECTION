// js/admin/season.js — แอดมินจัดการ SB Season Pass (ตั้งค่าแต้ม/จำนวนกิจกรรมต่อเวล/เปิด-ปิดแต่ละซีซัน)
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, report, toast, modal, $ } from '../core/ui.js';
import { head, table } from './common.js';

export default async function seasonAdmin(view) {
  view.innerHTML = head('trophy', L('SB Season Pass (Lv.1–100)', 'SB Season Pass (Lv.1–100)'),
    `<button class="btn primary" id="spNew">${icon('plus', 16)} ${L('สร้างซีซันใหม่', 'New season')}</button>`)
    + `<p class="muted small">${L('ตั้งค่าแต้มต่อเลเวล, จำนวนกิจกรรมต่อ 1 เลเวล (ค่าเริ่ม 3 กิจกรรม = 1 เวล), และเปิด/ปิดแต่ละซีซันได้ (เปิดได้ทีละ 1 ซีซัน)', 'Configure points per level, activities per level (default 3 = 1 lvl), and toggle seasons on/off')}</p>
      <div class="card pad" id="spList"><div class="skel" style="height:180px"></div></div>`;

  let items = [];
  const load = async () => {
    const r = await rpc('adm_seasons');
    if (!report(r) || !view.isConnected) return;
    items = r.data.items || [];
    $('#spList', view).innerHTML = table(
      [L('ซีซัน', 'Season'), L('ช่วงเวลา', 'Period'), L('เกณฑ์ / แต้ม', 'Rule / Pts'), L('ผู้รับรางวัล', 'Claims'), L('สถานะ', 'Status'), ''],
      items.map((s) => [
        `<b>${esc(s.name_th)}</b><br><small class="muted"><code>${esc(s.code)}</code> · LVL 1–${s.max_level}</small>`,
        `<small>${date(s.start_at)} – ${date(s.end_at)}</small>`,
        `${s.actions_per_level} ${L('กิจกรรม/เวล', 'act/lvl')} · +${s.pts_per_level} ${L('แต้ม', 'pt')}`,
        `${num(s.players)} ${L('คน', 'users')} (${num(s.claims)})`,
        `<span class="tag ${s.active ? 'ok' : ''}">${s.active ? L('เปิดใช้งาน', 'Active') : L('ปิดอยู่', 'Off')}</span>`,
        `<button class="btn sm" data-ed="${s.id}">${icon('edit', 14)}</button>`,
      ]),
      L('ยังไม่มีซีซัน', 'No seasons yet')
    );
  };

  const openEdit = (s = {}) => {
    const nowIso = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 16);
    const endIso = new Date(Date.now() + 90 * 864e5 + 7 * 3600e3).toISOString().slice(0, 16);
    modal({
      title: s.id ? L('แก้ไข SB Season Pass', 'Edit Season Pass') : L('สร้างซีซันใหม่', 'New Season Pass'),
      wide: true,
      body: `<form id="sf" class="stack">
        <label class="f"><span>${L('ชื่อซีซัน (ไทย) *', 'Season name (TH) *')}</span><input class="input" name="name_th" maxlength="120" value="${esc(s.name_th || '')}" required></label>
        <label class="f"><span>${L('ชื่อซีซัน (อังกฤษ)', 'Season name (EN)')}</span><input class="input" name="name_en" maxlength="120" value="${esc(s.name_en || '')}"></label>
        ${!s.id ? `<label class="f"><span>${L('รหัสซีซัน (ว่าง = สร้างอัตโนมัติ)', 'Code (optional)')}</span><input class="input" name="code" maxlength="30" placeholder="S2-2027-01"></label>` : ''}
        <div class="row wrap" style="gap:10px">
          <label class="f grow"><span>${L('เริ่มซีซัน *', 'Start *')}</span><input class="input" type="datetime-local" name="start_at" value="${s.start_at ? s.start_at.slice(0, 16) : nowIso}" required></label>
          <label class="f grow"><span>${L('สิ้นสุดซีซัน *', 'End *')}</span><input class="input" type="datetime-local" name="end_at" value="${s.end_at ? s.end_at.slice(0, 16) : endIso}" required></label>
        </div>
        <div class="row wrap" style="gap:10px">
          <label class="f grow"><span>${L('กิจกรรมต่อ 1 เลเวล', 'Activities per level')}</span><input class="input" type="number" name="actions_per_level" min="1" max="20" value="${s.actions_per_level ?? 3}"></label>
          <label class="f grow"><span>${L('แต้มต่อเลเวลธรรมดา', 'Points per normal level')}</span><input class="input" type="number" name="pts_per_level" min="0" max="500" value="${s.pts_per_level ?? 1}"></label>
          <label class="f grow"><span>${L('เลเวลสูงสุด', 'Max level')}</span><input class="input" type="number" name="max_level" min="10" max="100" value="${s.max_level ?? 100}"></label>
        </div>
        <label class="check f"><input type="checkbox" name="active" ${s.active ? 'checked' : ''}> ${L('เปิดใช้งานซีซันนี้ (ปิดซีซันอื่นอัตโนมัติ)', 'Activate this season (deactivates others)')}</label>
      </form>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost' }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (mm) => {
        const f = mm.querySelector('#sf');
        const d = {
          id: s.id || '', name_th: f.name_th.value.trim(), name_en: f.name_en.value.trim(),
          code: f.code ? f.code.value.trim() : (s.code || ''),
          start_at: new Date(f.start_at.value).toISOString(), end_at: new Date(f.end_at.value).toISOString(),
          actions_per_level: Number(f.actions_per_level.value || 3),
          pts_per_level: Number(f.pts_per_level.value ?? 1),
          max_level: Number(f.max_level.value || 100),
          active: f.active.checked,
        };
        if (!d.name_th) { toast(L('กรุณาใส่ชื่อซีซัน', 'Name required'), 'bad'); return false; }
        const r = await rpc('adm_season_save', { p_data: d });
        if (!report(r, L('บันทึกซีซันแล้ว', 'Season saved'))) return false;
        load();
      } }],
    });
  };

  view.addEventListener('click', (e) => {
    if (e.target.closest('#spNew')) return openEdit({ active: true });
    const ed = e.target.closest('[data-ed]');
    if (ed) return openEdit(items.find((x) => String(x.id) === ed.dataset.ed));
  });
  load();
}
