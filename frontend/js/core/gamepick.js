// js/core/gamepick.js — หน้าต่างเลือกเกม (#0117) · ใช้ทั้งในแชท (ปุ่ม 🎮) และหน้าเกม
// เกมที่เล่นได้: 🥕 กระต่ายปาแครอท · ที่เหลือ = "เร็วๆ นี้" (เพิ่มเกมใหม่ = ย้ายมาอยู่ใน PLAYABLE)
import { L, esc, num, modal } from './ui.js';

const GAMES = () => [
  { key: 'carrot', ic: '🥕', name: L('กระต่ายปาแครอท', 'Bunny carrot toss'), desc: L('เลือกขนาดสนาม ดูลม ใช้ไอเทม · 2 คน', 'Pick field size, read wind, use items · 2 players'), ready: true },
  { key: 'golf', ic: '⛳', name: L('มินิกอล์ฟ SB', 'Mini Golf SB'), desc: L('สร้างห้องชวนเพื่อน ตี 5 หลุมสุดมันส์ · 2–4 คน', 'Create room, 5-hole course · 2–4 players'), ready: true },
  { key: 'xo', ic: '❌⭕', name: L('XO กระต่าย', 'Bunny XO'), desc: L('เรียงให้ได้ 3 ก่อนชนะ', 'Three in a row wins') },
  { key: 'memory', ic: '🧠', name: L('จับคู่ภาพ', 'Memory match'), desc: L('จำตำแหน่ง จับคู่ให้ไว', 'Remember and match fast') },
  { key: 'tap', ic: '⚡', name: L('กดเร็ววัดใจ', 'Quick tap'), desc: L('ใครกดเร็วกว่าชนะ', 'Fastest finger wins') },
  { key: 'lab', ic: '🧪', name: L('ทายสารในแล็บ', 'Guess the lab sample'), desc: L('ทายคำใบ้แข่งกัน', 'Race to guess from clues') },
];

/** เปิดหน้าต่างเลือกเกม · vs = ชื่อคู่แข่ง (ถ้ามี) · record = { wins, losses } กับคนนี้ · คืน key ของเกมที่เลือก หรือ null */
export function pickGame({ vs = '', record = null, open = false } = {}) {
  return new Promise((resolve) => {
    let picked = null;
    modal({ title: L('🎮 เลือกเกม', '🎮 Pick a game'), wide: true,
      body: `${vs ? `<p class="muted small" style="margin:-4px 0 10px">${open ? L('ท้าใครก็ได้ในห้องนี้ — คนแรกที่กดรับได้เล่น', 'Open challenge — the first to accept plays')
          : L(`ท้า ${esc(vs)} · รอตอบ 5 นาที`, `Challenge ${esc(vs)} · 5 minutes to answer`)}</p>` : ''}
        <div class="gp-grid">${(vs ? GAMES() : [...GAMES(), { key: 'carrot_train', ic: '🤖', name: L('ซ้อมกับบอท', 'Practice with a bot'), desc: L('เลือกความเก่งบอทและขนาดสนาม · ไม่นับสถิติ', 'Pick bot skill and field size · not recorded'), ready: true }]).map((g) => `<button type="button" class="gp-card ${g.ready ? '' : 'soon'}" data-gp="${g.key}" ${g.ready ? '' : 'disabled'}>
          <span class="gp-ic">${g.ic}</span><b>${esc(g.name)}</b><small>${esc(g.desc)}</small>
          ${g.ready ? (record && (record.wins || record.losses) ? `<em class="gp-rec">${L('ชนะ', 'W')} ${num(record.wins)} : ${num(record.losses)} ${L('แพ้', 'L')}</em>` : `<em class="gp-go">${L('เล่นเลย', 'Play')} →</em>`)
            : `<em class="gp-soon">${L('เร็วๆ นี้', 'Coming soon')}</em>`}</button>`).join('')}</div>`,
      actions: [{ label: L('ปิด', 'Close'), value: null }],
      onOpen: (m) => m.addEventListener('click', (e) => { const b = e.target.closest('[data-gp]'); if (!b || b.disabled) return; picked = b.dataset.gp; m.querySelector('[data-x]')?.click(); }),
    }).then(() => resolve(picked));
  });
}
