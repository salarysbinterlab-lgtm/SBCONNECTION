// js/admin/season.js — แอดมินจัดการ SB Season Pass (ตั้งค่าแต้ม/จำนวนกิจกรรมต่อเวล/เปิด-ปิดแต่ละซีซัน)
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, report, toast, modal, confirmBox, $ } from '../core/ui.js';
import { head, table } from './common.js';

export default async function seasonAdmin(view) {
  view.innerHTML = head('trophy', L('SB Season Pass (Lv.1–100)', 'SB Season Pass (Lv.1–100)'),
    `<button class="btn primary" id="spNew">${icon('plus', 16)} ${L('สร้างซีซันใหม่', 'New season')}</button>`)
    + `<p class="muted small">${L('ตั้งค่าแต้มต่อเลเวล, จำนวนกิจกรรมต่อ 1 เลเวล (ค่าเริ่ม 3 กิจกรรม = 1 เวล), และเปิด/ปิดแต่ละซีซันได้ (เปิดได้ทีละ 1 ซีซัน)', 'Configure points per level, activities per level (default 3 = 1 lvl), and toggle seasons on/off')}</p>
      <div class="card pad" id="spList"><div class="skel" style="height:180px"></div></div>
      <div class="card pad" style="margin-top:var(--gap)" id="spRewards">
        <div class="row wrap between" style="gap:8px;margin-bottom:10px">
          <div>
            <p class="card-title" style="margin:0">🎁 ${L('ของรางวัลพิเศษรายเลเวล (Lv.1–100) — แจกธนบัตรกระต่าย 💵 & ไอเทมแต่งบ้าน/แต่งตัว', 'Level Rewards (Lv.1–100) — Bunny Bucks & My House Items')}</p>
            <small class="muted">${L('เลเวลที่ไม่ได้กำหนดไว้ในตารางนี้จะได้รับแต้มบริษัทตามค่าต่อเลเวลปกติ', 'Levels not listed here grant normal company points per level')}</small>
          </div>
          <button type="button" class="btn sm primary" id="spAddRw">${icon('plus', 14)} ${L('เพิ่ม/แก้รางวัลเลเวล', 'Add / Edit Level Reward')}</button>
        </div>
        <div id="spRwTbl"><div class="skel" style="height:140px"></div></div>
      </div>`;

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

  let rwItems = [], roomCat = [];
  const KIND_LBL = { bucks: '💵 ธนบัตรกระต่าย', room_item: '🛋️ ไอเทมแต่งบ้าน/แต่งตัว', title: '🏷️ ฉายา', frame: '🖼️ กรอบโปรไฟล์', name_fx: '✨ ชื่อสี' };
  const loadRewards = async () => {
    const r = await rpc('adm_season_items_list');
    if (!r.ok || !view.isConnected) return;
    rwItems = r.data.items || [];
    roomCat = r.data.room_catalog || [];
    $('#spRwTbl', view).innerHTML = table(
      ['Lv.', L('ประเภท', 'Type'), L('ของรางวัล', 'Reward'), L('รายละเอียด', 'Detail'), ''],
      rwItems.map((it) => [
        `<b>Lv.${it.level}</b>`,
        `<span class="tag ${it.kind === 'bucks' ? 'ok' : it.kind === 'room_item' ? 'accent' : ''}">${KIND_LBL[it.kind] || it.kind}</span>`,
        `${esc(it.icon || '✨')} <b>${esc(it.label_th)}</b>`,
        it.kind === 'bucks' ? `💵 +${num(it.bucks_amount)}` : it.kind === 'room_item' ? `<code>${esc(it.room_item_code || '')}</code>` : `<code>${esc(it.code)}</code>`,
        `<div class="row" style="gap:4px">
          <button class="btn sm" data-rwed="${it.level}">${icon('edit', 13)}</button>
          <button class="btn sm danger" data-rwdel="${it.level}">🗑️</button>
        </div>`,
      ]),
      L('ยังไม่มีรางวัลพิเศษ', 'No custom level rewards')
    );
  };

  const openRwEdit = (it = {}) => {
    const k0 = it.kind || 'bucks';
    modal({
      title: it.level ? L(`แก้ไขรางวัล Season Pass Lv.${it.level}`, `Edit Lv.${it.level} Reward`) : L('เพิ่มรางวัล Season Pass (Lv.1–100)', 'Add Season Pass Reward'),
      wide: true,
      body: `<form id="rwf" class="stack" style="gap:10px">
        <div class="row wrap" style="gap:10px">
          <label class="f" style="width:120px"><span>${L('เลเวล (1–100) *', 'Level *')}</span><input class="input" type="number" name="level" min="1" max="100" value="${it.level || ''}" required></label>
          <label class="f grow"><span>${L('ประเภทรางวัล *', 'Reward Type *')}</span>
            <select class="input" name="kind" id="rwKind">
              <option value="bucks" ${k0 === 'bucks' ? 'selected' : ''}>💵 ${L('ธนบัตรกระต่าย (SB Bunny Bucks)', 'SB Bunny Bucks')}</option>
              <option value="room_item" ${k0 === 'room_item' ? 'selected' : ''}>🛋️ ${L('ไอเทมแต่งบ้าน / แฟชั่นแต่งตัว (My House)', 'My House Furniture / Fashion')}</option>
              <option value="title" ${k0 === 'title' ? 'selected' : ''}>🏷️ ${L('ฉายา (Title)', 'Title')}</option>
              <option value="frame" ${k0 === 'frame' ? 'selected' : ''}>🖼️ ${L('กรอบโปรไฟล์ (Frame)', 'Profile Frame')}</option>
              <option value="name_fx" ${k0 === 'name_fx' ? 'selected' : ''}>✨ ${L('ชื่อสี (Name FX)', 'Name FX')}</option>
            </select></label>
        </div>
        <div id="rwBucksWrap" ${k0 === 'bucks' ? '' : 'hidden'}>
          <label class="f"><span>💵 ${L('จำนวนธนบัตรกระต่ายที่แจก *', 'Bunny Bucks Amount *')}</span><input class="input" type="number" name="bucks_amount" min="1" max="100000" value="${it.bucks_amount || 200}"></label>
        </div>
        <div id="rwItemWrap" ${k0 === 'room_item' ? '' : 'hidden'}>
          <label class="f"><span>🛋️ ${L('เลือกไอเทมแต่งบ้าน / แฟชั่น *', 'Select My House Item *')}</span>
            <select class="input" name="room_item_code">${roomCat.map((c) => `<option value="${esc(c.code)}" ${it.room_item_code === c.code ? 'selected' : ''}>[${esc(c.category)}] ${esc(c.name_th)} (💵${c.price})</option>`).join('')}</select></label>
        </div>
        <div class="row wrap" style="gap:10px">
          <label class="f grow"><span>${L('ชื่อแสดง (ไทย · ว่างได้ถ้าเป็นเงิน/ไอเทม)', 'Label (TH)')}</span><input class="input" name="label_th" value="${esc(it.label_th || '')}"></label>
          <label class="f" style="width:100px"><span>${L('ไอคอน', 'Icon')}</span><input class="input" name="icon" value="${esc(it.icon || '')}" placeholder="💵"></label>
        </div>
      </form>`,
      onOpen: (mm) => {
        mm.querySelector('#rwKind').addEventListener('change', (ev) => {
          mm.querySelector('#rwBucksWrap').hidden = ev.target.value !== 'bucks';
          mm.querySelector('#rwItemWrap').hidden = ev.target.value !== 'room_item';
        });
      },
      actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost' }, { label: L('บันทึกรางวัล', 'Save Reward'), kind: 'primary', run: async (mm) => {
        const f = mm.querySelector('#rwf');
        const payload = {
          level: Number(f.level.value),
          kind: f.kind.value,
          bucks_amount: Number(f.bucks_amount.value || 0),
          room_item_code: f.room_item_code.value || null,
          label_th: f.label_th.value.trim(),
          icon: f.icon.value.trim(),
          code: it.code || '',
          style: it.style || '',
        };
        const r = await rpc('adm_season_item_save', { p_item: payload });
        if (!report(r, L('บันทึกรางวัลเลเวลเรียบร้อย!', 'Level reward saved!'))) return false;
        loadRewards(); return true;
      } }],
    });
  };

  view.addEventListener('click', async (e) => {
    if (e.target.closest('#spNew')) return openEdit({ active: true });
    if (e.target.closest('#spAddRw')) return openRwEdit({});
    const ed = e.target.closest('[data-ed]');
    if (ed) return openEdit(items.find((x) => String(x.id) === ed.dataset.ed));
    const rwed = e.target.closest('[data-rwed]');
    if (rwed) return openRwEdit(rwItems.find((x) => String(x.level) === rwed.dataset.rwed));
    const rwdel = e.target.closest('[data-rwdel]');
    if (rwdel) {
      const lv = Number(rwdel.dataset.rwdel);
      if (!(await confirmBox(L(`ลบรางวัลพิเศษ Lv.${lv}?`, `Delete Lv.${lv} reward?`), L('เลเวลนี้จะกลับไปแจกแต้มบริษัทปกติแทน', 'This level will revert to normal company points'), L('ลบ', 'Delete'), 'danger'))) return;
      if (report(await rpc('adm_season_item_delete', { p_level: lv }), L('ลบแล้ว', 'Deleted'))) loadRewards();
    }
  });
  load(); loadRewards();
}
