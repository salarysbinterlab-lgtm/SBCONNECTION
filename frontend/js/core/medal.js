// js/core/medal.js — วาดเหรียญ (SVG ในเครื่อง ไม่โหลดรูป) + ป๊อปอัป "ได้เหรียญใหม่" + กล่องชื่นชมเพื่อน
// รูปทรงตามระดับ: บรอนซ์/ซิลเวอร์ = วงกลม · โกลด์ = ดาวแฉก · แพลทินัม = หกเหลี่ยม · ไดมอนด์ = เพชร+ประกาย · ตรากลาง = emblem
import { rpc } from './api.js';
import { L, esc, icon, modal, toast, report } from './ui.js';

export const TIERS = {
  bronze: { th: 'บรอนซ์', en: 'Bronze', a: '#e7a46b', b: '#9a5a2a', rim: '#7a4520' },
  silver: { th: 'ซิลเวอร์', en: 'Silver', a: '#f1f4f7', b: '#9ea9b5', rim: '#76828f' },
  gold: { th: 'โกลด์', en: 'Gold', a: '#ffe08a', b: '#d39b1a', rim: '#a87512' },
  platinum: { th: 'แพลทินัม', en: 'Platinum', a: '#dffaf6', b: '#3fb8ad', rim: '#11807a' },
  diamond: { th: 'ไดมอนด์', en: 'Diamond', a: '#d6f4ff', b: '#5b7cff', rim: '#3c49c9' },
};
export const TIER_ORDER = ['bronze', 'silver', 'gold', 'platinum', 'diamond'];

// ตรากลางเหรียญ (เส้นขาว 24px)
export const EMBLEMS = {
  medal: 'M12 15a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 8v4l2 1',
  star: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.3 6-5.4-3.1-5.4 3.1 1.3-6L3.4 9.3l6-.7z',
  shield: 'M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6zM9 12l2 2 4-4',
  crown: 'M4 17h16M5 17l-1-9 5 4 3-6 3 6 5-4-1 9',
  gem: 'M7 4h10l4 5-9 11L3 9zM3 9h18M12 20 9 9l3-5 3 5z',
  flame: 'M12 21c4 0 6-2.7 6-6 0-4-3-6-4-9-1 2-2 3-3 3 0-2-1-3-2-4-1 3-3 5-3 10 0 3.3 2 6 6 6z',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  rocket: 'M14 4c3 0 6 3 6 6-2 4-6 7-8 8l-4-4c1-2 4-6 6-10zM8 14l-3 1-1 4 4-1 1-3M14 9.5a1 1 0 1 0 0 .1',
  book: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
  clap: 'M7 11 4.5 8.5a1.5 1.5 0 0 1 2-2L11 11M9 9 6.5 6.5a1.5 1.5 0 0 1 2-2L13 9M11 7l-1-1a1.5 1.5 0 0 1 2-2l5 5c2 2 2 6 0 8s-6 2-8 0l-4-4a1.5 1.5 0 0 1 2-2l2 2M17 3l1-1M20 6l1-1',
  cake: 'M4 20h16v-7H4zM4 15c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 4 0M12 13V9M12 6a1 1 0 0 0 1-1c0-1-1-2-1-2s-1 1-1 2a1 1 0 0 0 1 1z',
  bolt: 'M13 3 5 14h6l-1 7 8-11h-6z',
  leaf: 'M5 19c0-8 5-13 14-14 0 9-5 14-14 14zM5 19l8-8',
};

function outline(tier) {
  switch (tier) {
    case 'gold': { // ดาวแฉก 12
      let d = '';
      for (let i = 0; i < 24; i++) {
        const r = i % 2 ? 40 : 46; const a = (Math.PI * 2 * i) / 24 - Math.PI / 2;
        d += `${i ? 'L' : 'M'}${(50 + r * Math.cos(a)).toFixed(1)} ${(46 + r * Math.sin(a)).toFixed(1)}`;
      }
      return d + 'Z';
    }
    case 'platinum': return 'M50 2 90 24v44L50 90 10 68V24z';
    case 'diamond': return 'M26 6h48l22 26-46 58L4 32z';
    default: return 'M50 4a42 42 0 1 1 0 84 42 42 0 0 1 0-84z';
  }
}

let uid = 0;
/** SVG เหรียญ · locked = เทา (ยังไม่ได้) */
export function medalSvg(m, size = 64, locked = false) {
  const t = TIERS[m.tier] || TIERS.bronze;
  const id = `md${++uid}`;
  const a = locked ? '#eef1f4' : t.a; const b = locked ? '#c4ccd4' : t.b; const rim = locked ? '#aab4be' : t.rim;
  const em = EMBLEMS[m.emblem] || EMBLEMS.medal;
  return `<svg class="medal-svg ${locked ? 'locked' : ''}" width="${size}" height="${size * 1.12}" viewBox="0 0 100 112" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
    <path d="M34 78 26 110l12-7 8 9 6-30M66 78l8 32-12-7-8 9-6-30" fill="${locked ? '#cfd6dd' : '#111821'}" opacity="${locked ? 1 : 0.9}"/>
    <path d="M38 80h24" stroke="${locked ? '#cfd6dd' : '#00c3b3'}" stroke-width="6"/>
    <path d="${outline(m.tier)}" fill="url(#${id})" stroke="${rim}" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="50" cy="46" r="25" fill="${rim}" opacity="${locked ? 0.35 : 0.9}"/>
    <g transform="translate(32 28) scale(1.5)" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${em}"/></g>
    ${m.tier === 'diamond' && !locked ? '<path d="M84 8l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM14 60l1.5 3.5L19 65l-3.5 1.5L14 70l-1.5-3.5L9 65l3.5-1.5z" fill="#fff"/>' : ''}
  </svg>`;
}

export const medalName = (m) => L(m.name_th, m.name_en || m.name_th);
export const tierName = (tier) => L(TIERS[tier]?.th || tier, TIERS[tier]?.en || tier);

/** ป๊อปอัปเหรียญใหม่ (หลายเหรียญแสดงในกล่องเดียว) */
export function celebrateMedals(list) {
  if (!list?.length) return;
  const pts = list.reduce((s, m) => s + (m.points || 0), 0);
  modal({
    title: L('ยินดีด้วย! ได้เหรียญใหม่', 'Congrats! New medal'),
    body: `<img class="pop-sticker" src="img/ui/st-champion.webp" width="110" height="110" alt="">
      <div class="medal-pop">${list.map((m) => `<div class="medal-pop-item">${medalSvg(m, 92)}
        <b>${esc(medalName(m))}</b><small class="muted">${esc(tierName(m.tier))}${m.points ? ` · +${m.points} ${L('แต้ม', 'pts')}` : ''}</small></div>`).join('')}</div>
      ${pts ? `<p class="center muted small">${L(`รวมได้ +${pts} แต้ม`, `+${pts} points in total`)}</p>` : ''}`,
    actions: [{ label: L('ดูเหรียญทั้งหมด', 'See all medals'), kind: 'ghost', value: 'all' }, { label: L('เยี่ยม!', 'Awesome!'), kind: 'primary' }],
  }).then((v) => { if (v === 'all') location.hash = '#/medals'; });
}

const QUICK = [
  ['ขอบคุณที่ช่วยงานนะ 🙏', 'Thanks for your help 🙏'], ['ทำงานดีมาก เก่งสุดๆ 👏', 'Great work 👏'],
  ['สุขสันต์วันเกิดนะ 🎂', 'Happy birthday 🎂'], ['ยินดีด้วยครบรอบงาน 🎉', 'Happy work anniversary 🎉'], ['ยินดีต้อนรับสู่ทีม 👋', 'Welcome to the team 👋'],
];

/** กล่องชื่นชมเพื่อน · คืน true ถ้าส่งสำเร็จ */
export function kudosDialog(person, preset = '') {
  return modal({
    title: L(`ชื่นชม ${person.name}`, `Kudos to ${person.name}`),
    body: `<div class="stack">
      <div class="kudos-head"><img src="img/ui/st-hello.webp" width="72" height="72" alt=""><p class="muted small">${L('คำชมสั้นๆ ทำให้วันของเพื่อนดีขึ้นได้', 'A few kind words can make their day')}</p></div>
      <div class="chips-row">${QUICK.map(([th, en]) => `<button type="button" class="chip" data-q="${esc(L(th, en))}">${esc(L(th, en))}</button>`).join('')}</div>
      <textarea class="input" id="kdMsg" rows="3" maxlength="200" placeholder="${L('เขียนคำชื่นชม…', 'Write something nice…')}">${esc(preset)}</textarea>
      <p class="muted small"><span id="kdN">${[...preset].length}</span>/200 · ${L('ขึ้นในหน้าโปรไฟล์ของเพื่อน (ไม่ขึ้นฟีด)', 'Shown on their profile (not in the feed)')}</p></div>`,
    actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost', value: false }, { label: L('ส่งคำชื่นชม', 'Send kudos'), kind: 'primary', run: async (m) => {
      const msg = m.querySelector('#kdMsg').value.trim();
      if (!msg) { toast(L('เขียนข้อความก่อน', 'Write a message first'), 'bad'); return false; }
      const r = await rpc('kudos_send', { p_to: person.emp_id, p_message: msg });
      if (!report(r, L('ส่งคำชื่นชมแล้ว 👏', 'Kudos sent 👏'))) return false;
      setTimeout(() => celebrateMedals(r.data.new_medals), 400);
      return true;
    } }],
    onOpen: (m) => {
      const t = m.querySelector('#kdMsg');
      t.addEventListener('input', () => { m.querySelector('#kdN').textContent = [...t.value].length; });
      m.querySelector('.chips-row').onclick = (e) => { const c = e.target.closest('[data-q]'); if (c) { t.value = c.dataset.q; t.dispatchEvent(new Event('input')); t.focus(); } };
    },
  });
}

/** เรียกครั้งเดียวต่อวันต่อเครื่อง: นับวันเข้าแอป + ตรวจเหรียญ */
export async function visitOnce() {
  const key = 'sbc_visit_' + new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
  try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { /* ignore */ }
  const r = await rpc('visit');
  if (r.ok && r.data.new_medals?.length) setTimeout(() => celebrateMedals(r.data.new_medals), 1200);
}
export { icon };
