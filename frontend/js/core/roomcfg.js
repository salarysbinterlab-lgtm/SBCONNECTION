// js/core/roomcfg.js — ⚙️ แผง Host ปรับกติกาสดในห้องรอ (ใช้ร่วมกันทั้ง 4 เกม: UNO · Golf · Lab Mystery · Carrot)
import { rpc } from './api.js';
import { L, esc, modal, report, toast } from './ui.js';

export async function openRoomSettingsModal(game, id, onSaved) {
  const mr = await rpc('gc_room_meta', { p_game: game, p_id: Number(id) }, { fresh: true });
  if (!report(mr)) return;
  const d = mr.data;
  if (!d.is_host) return toast(L('เฉพาะเจ้าของห้อง (Host) เท่านั้นที่ตั้งค่าห้องได้', 'Only the Host can change room settings'), 'bad');

  let gameHtml = '';
  if (game === 'uno') {
    gameHtml = `
      <div class="row wrap" style="gap:10px">
        <label class="f grow"><span>👥 ${L('จำนวนผู้เล่นสูงสุด', 'Max players')}</span>
          <select class="input" id="rcMax">
            ${[2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${d.maxp === n ? 'selected' : ''}>${n} ${L('คน', 'players')}${n === 6 ? ' (🌈 ' + L('โหมด 6 สี', '6-Color') + ')' : ''}</option>`).join('')}
          </select></label>
        <label class="f grow"><span>⏱️ ${L('เวลาต่อตา', 'Turn timer')}</span>
          <select class="input" id="rcSec">
            ${[15, 20, 30, 40].map((s) => `<option value="${s}" ${d.sec === s ? 'selected' : ''}>${s} ${L('วิ', 's')}</option>`).join('')}
          </select></label>
      </div>
      <div class="row wrap" style="gap:12px;margin-top:8px">
        <label class="check"><input type="checkbox" id="rcBots" ${d.bots ? 'checked' : ''}> 🤖 ${L('เติมบอทที่นั่งว่าง', 'Fill empty seats with bots')}</label>
        <label class="check"><input type="checkbox" id="rcStack" ${d.stack ? 'checked' : ''}> 🔥 ${L('ทับ +2/+4 สะสม', 'Stack +2/+4')}</label>
        <label class="check"><input type="checkbox" id="rcR70" ${d.r70 ? 'checked' : ''}> 🔄 ${L('กฎ 7-0 สลับมือ', '7-0 Swap')}</label>
        <label class="check"><input type="checkbox" id="rcSbw" ${d.sbw ? 'checked' : ''}> 🧪 ${L('การ์ด SB Wild', 'SB Wild')}</label>
      </div>`;
  } else if (game === 'golf') {
    gameHtml = `
      <div class="row wrap" style="gap:10px">
        <label class="f grow"><span>👥 ${L('จำนวนผู้เล่นสูงสุด', 'Max players')}</span>
          <select class="input" id="rcMax">
            ${[2, 3, 4].map((n) => `<option value="${n}" ${d.maxp === n ? 'selected' : ''}>${n} ${L('คน', 'players')}</option>`).join('')}
          </select></label>
        <label class="f grow"><span>⏱️ ${L('เวลาต่อตา', 'Turn timer')}</span>
          <select class="input" id="rcSec">
            ${[15, 25, 40, 60].map((s) => `<option value="${s}" ${d.sec === s ? 'selected' : ''}>${s} ${L('วิ', 's')}</option>`).join('')}
          </select></label>
      </div>`;
  } else if (game === 'labmystery') {
    gameHtml = `
      <div class="row wrap" style="gap:10px">
        <label class="f grow"><span>👥 ${L('จำนวนผู้เล่นสูงสุด', 'Max players')}</span>
          <select class="input" id="rcMax">
            ${[4, 6, 8, 10].map((n) => `<option value="${n}" ${d.maxp === n ? 'selected' : ''}>${n} ${L('คน', 'players')}</option>`).join('')}
          </select></label>
        <label class="f grow"><span>🕵️ ${L('จำนวนสายลับ (Impostor)', 'Impostors')}</span>
          <select class="input" id="rcImp">
            <option value="1" ${d.imp === 1 ? 'selected' : ''}>1 ${L('คน', 'Impostor')}</option>
            <option value="2" ${d.imp === 2 ? 'selected' : ''}>2 ${L('คน (ห้อง 6+ คน)', 'Impostors (6+ players)')}</option>
          </select></label>
      </div>
      <div class="row wrap" style="gap:12px;margin-top:8px">
        <label class="check"><input type="checkbox" id="rcBots" ${d.bots ? 'checked' : ''}> 🤖 ${L('เติมบอทที่นั่งว่างอัตโนมัติ', 'Auto-fill empty seats with bots')}</label>
      </div>`;
  } else if (game === 'carrot') {
    gameHtml = `
      <label class="f"><span>🎯 ${L('ขนาดสนามปาแครอท', 'Field Size')}</span>
        <select class="input" id="rcSize">
          <option value="0" ${d.size === 0 ? 'selected' : ''}>${L('สนามปกติ (4 ไอเทม)', 'Normal (4 items)')}</option>
          <option value="1" ${d.size === 1 ? 'selected' : ''}>${L('สนามกลาง 🔥 (5 ไอเทม · ลมแรงขึ้น)', 'Medium 🔥 (5 items)')}</option>
          <option value="2" ${d.size === 2 ? 'selected' : ''}>${L('สนามใหญ่ 🔥 (5 ไอเทม · วัดใจสุดๆ)', 'Large 🔥 (5 items)')}</option>
        </select></label>`;
  }

  await modal({
    title: `⚙️ ${L('ตั้งค่าห้องรอ (Host)', 'Host Room Settings')} · #${esc(d.code)}`,
    wide: true,
    body: `<div class="stack" style="gap:10px">
      <label class="f"><span>🏷️ ${L('ชื่อห้อง (แสดงในตาราง Game Center)', 'Room name (shown in Game Center)')}</span>
        <input class="input" id="rcTitle" maxlength="60" value="${esc(d.title || '')}" placeholder="${L('เว้นว่างเพื่อใช้ชื่อเกมปกติ', 'Leave blank for default game name')}"></label>
      <div class="row wrap" style="gap:10px;align-items:center">
        <label class="check"><input type="checkbox" id="rcLock" ${d.locked ? 'checked' : ''}> 🔒 ${L('ล็อกรหัสผ่านเข้าห้อง', 'Lock room with PIN')}</label>
        <input class="input" id="rcPin" maxlength="12" style="width:160px" value="${esc(d.pin || '')}" placeholder="${L('รหัส เช่น 1234', 'PIN e.g. 1234')}" ${d.locked ? '' : 'hidden'} autocomplete="off">
      </div>
      <hr style="border:0;border-top:1px solid var(--line);margin:2px 0">
      ${gameHtml}
    </div>`,
    onOpen: (m) => {
      const lk = m.querySelector('#rcLock'), pin = m.querySelector('#rcPin');
      lk.addEventListener('change', () => { pin.hidden = !lk.checked; if (lk.checked) pin.focus(); else pin.value = ''; });
    },
    actions: [
      { label: L('ยกเลิก', 'Cancel'), kind: 'ghost', value: false },
      { label: '💾 ' + L('บันทึกการตั้งค่า', 'Save Settings'), kind: 'primary', run: async (m) => {
        const lk = m.querySelector('#rcLock').checked;
        const pin = lk ? m.querySelector('#rcPin').value.trim() : '';
        if (lk && !pin) { toast(L('กรุณากรอกรหัสผ่านห้องก่อน', 'Please enter a room PIN'), 'bad'); return false; }
        const cfg = { title: m.querySelector('#rcTitle').value.trim(), pin };
        if (game === 'uno') {
          cfg.maxp = Number(m.querySelector('#rcMax').value);
          cfg.sec = Number(m.querySelector('#rcSec').value);
          cfg.bots = m.querySelector('#rcBots').checked;
          cfg.stack = m.querySelector('#rcStack').checked;
          cfg.r70 = m.querySelector('#rcR70').checked;
          cfg.sbw = m.querySelector('#rcSbw').checked;
        } else if (game === 'golf') {
          cfg.maxp = Number(m.querySelector('#rcMax').value);
          cfg.sec = Number(m.querySelector('#rcSec').value);
        } else if (game === 'labmystery') {
          cfg.maxp = Number(m.querySelector('#rcMax').value);
          cfg.imp = Number(m.querySelector('#rcImp').value);
          cfg.bots = m.querySelector('#rcBots').checked;
        } else if (game === 'carrot') {
          cfg.size = Number(m.querySelector('#rcSize').value);
        }
        const r = await rpc('gc_room_config', { p_game: game, p_id: Number(id), p_cfg: cfg });
        if (!report(r, L('อัปเดตการตั้งค่าห้องแล้ว!', 'Room settings updated!'))) return false;
        if (typeof onSaved === 'function') await onSaved(r.data);
        return true;
      } },
    ],
  });
}
