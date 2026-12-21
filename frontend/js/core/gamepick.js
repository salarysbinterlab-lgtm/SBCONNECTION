// js/core/gamepick.js — หน้าต่างเลือกเกมแบบ 3D Arcade (#0117 + #0183) · ใช้ทั้งในแชท (ปุ่ม 🎮) และหน้าเกม
import { L, esc, num, modal } from './ui.js';

const GAMES = () => [
  { key: 'carrot', ic: '🥕', theme: 'g3d-orange', tag: L('1v1 สด', 'Live 1v1'), name: L('กระต่ายปาแครอท', 'Bunny carrot toss'), desc: L('เลือกขนาดสนาม ดูลม ใช้ไอเทม · 2 คน', 'Pick field size, read wind, use items · 2 players'), ready: true },
  { key: 'golf', ic: '⛳', theme: 'g3d-emerald', tag: L('สุ่ม 5 ด่าน', 'Random 5'), name: L('มินิกอล์ฟ SB', 'Mini Golf SB'), desc: L('สร้างห้องชวนเพื่อน ตี 5 หลุมสุดมันส์ · 2–4 คน', 'Create room, 5-hole course · 2–4 players'), ready: true },
  { key: 'mystery', ic: '🕵️', theme: 'g3d-purple', tag: L('3D ปาร์ตี้', '3D Party'), name: L('Lab Mystery', 'Lab Mystery'), desc: L('หาสายลับในห้องแล็บ + Meeting Cards · 1–10 คน + บอท', 'Find the lab saboteur + Meeting Cards · 1–10p + Bots'), ready: true },
  { key: 'uno', ic: '🃏', theme: 'g3d-gold', tag: L('4D ใหม่!', '4D NEW!'), name: 'SB UNO 4D', desc: L('ไพ่สี 108 ใบ + ทับ +2/+4 · 2–6 คน + บอท', '108-card UNO + Stacking · 2–6p + Bots'), ready: true },
  { key: 'xo', ic: '❌⭕', theme: 'g3d-cyan', name: L('XO กระต่าย', 'Bunny XO'), desc: L('เรียงให้ได้ 3 ก่อนชนะ', 'Three in a row wins') },
  { key: 'memory', ic: '🧠', theme: 'g3d-pink', name: L('จับคู่ภาพ', 'Memory match'), desc: L('จำตำแหน่ง จับคู่ให้ไว', 'Remember and match fast') },
  { key: 'tap', ic: '⚡', theme: 'g3d-gold', name: L('กดเร็ววัดใจ', 'Quick tap'), desc: L('ใครกดเร็วกว่าชนะ', 'Fastest finger wins') },
];

/** เปิดหน้าต่างเลือกเกมแบบ 3D · vs = ชื่อคู่แข่ง (ถ้ามี) · record = { wins, losses } · คืน key ของเกมที่เลือก หรือ null */
export function pickGame({ vs = '', record = null, open = false } = {}) {
  return new Promise((resolve) => {
    let picked = null;
    const list = vs ? GAMES() : [...GAMES(), { key: 'carrot_train', ic: '🤖', theme: 'g3d-cyan', tag: L('ซ้อมมือ', 'Practice'), name: L('ซ้อมกับบอท', 'Practice with a bot'), desc: L('เลือกความเก่งบอทและขนาดสนาม · ไม่นับสถิติ', 'Pick bot skill and field size · not recorded'), ready: true }];
    modal({ title: L('🎮 เลือกเกม 3D Arcade', '🎮 Pick a 3D Arcade Game'), wide: true,
      body: `${vs ? `<p class="muted small" style="margin:-4px 0 12px">${open ? L('ท้าใครก็ได้ในห้องนี้ — คนแรกที่กดรับได้เล่น', 'Open challenge — the first to accept plays')
          : L(`ท้า ${esc(vs)} · รอตอบ 5 นาที`, `Challenge ${esc(vs)} · 5 minutes to answer`)}</p>` : ''}
        <div class="gp3d-grid">${list.map((g) => `<button type="button" class="gp3d-card ${g.theme || ''} ${g.ready ? '' : 'soon'}" data-gp="${g.key}" ${g.ready ? '' : 'disabled'}>
          <span class="gp3d-shine" aria-hidden="true"></span>
          ${g.tag ? `<span class="gp3d-tag">${esc(g.tag)}</span>` : ''}
          <span class="gp3d-ic">${g.ic}</span>
          <b>${esc(g.name)}</b>
          <small>${esc(g.desc)}</small>
          ${g.ready ? (record && (record.wins || record.losses) ? `<em class="gp3d-rec">${L('ชนะ', 'W')} ${num(record.wins)} : ${num(record.losses)} ${L('แพ้', 'L')}</em>` : `<span class="btn3d sm">${L('เล่นเลย', 'Play')} →</span>`)
            : `<em class="gp3d-soon">${L('เร็วๆ นี้', 'Coming soon')}</em>`}</button>`).join('')}</div>`,
      actions: [{ label: L('ปิด', 'Close'), value: null }],
      onOpen: (m) => m.addEventListener('click', (e) => { const b = e.target.closest('[data-gp]'); if (!b || b.disabled) return; picked = b.dataset.gp; m.querySelector('[data-x]')?.click(); }),
    }).then(() => resolve(picked));
  });
}
