// js/core/medal.js — วาดเหรียญ (SVG ในเครื่อง ไม่โหลดรูป) + ป๊อปอัป "ได้เหรียญใหม่" + กล่องชื่นชมเพื่อน
// รูปทรงตามระดับ: บรอนซ์/ซิลเวอร์ = วงกลม · โกลด์ = ดาวแฉก · แพลทินัม = หกเหลี่ยม · ไดมอนด์ = เพชร+ประกาย
//   รูบี้ = แปดเหลี่ยม · มรกต = หกเหลี่ยมแนวนอน · แซฟไฟร์ = ดาว 8 แฉก · อเมทิสต์ = โล่ · มาสเตอร์ = ดาว 16 แฉกดำ-ทอง + มงกุฎ · ตรากลาง = emblem
import { rpc } from './api.js';
import { L, esc, icon, modal, toast, report } from './ui.js';

export const TIERS = {
  bronze: { th: 'บรอนซ์', en: 'Bronze', a: '#e7a46b', b: '#9a5a2a', rim: '#7a4520' },
  silver: { th: 'ซิลเวอร์', en: 'Silver', a: '#f1f4f7', b: '#9ea9b5', rim: '#76828f' },
  gold: { th: 'โกลด์', en: 'Gold', a: '#ffe08a', b: '#d39b1a', rim: '#a87512' },
  platinum: { th: 'แพลทินัม', en: 'Platinum', a: '#dffaf6', b: '#3fb8ad', rim: '#11807a' },
  diamond: { th: 'ไดมอนด์', en: 'Diamond', a: '#d6f4ff', b: '#5b7cff', rim: '#3c49c9' },
  ruby: { th: 'รูบี้', en: 'Ruby', a: '#ffd6df', b: '#e0245e', rim: '#9d1240' },
  emerald: { th: 'มรกต', en: 'Emerald', a: '#d3f8e2', b: '#16a34a', rim: '#0d6a34' },
  sapphire: { th: 'แซฟไฟร์', en: 'Sapphire', a: '#dbe7ff', b: '#1d4ed8', rim: '#132f8c' },
  amethyst: { th: 'อเมทิสต์', en: 'Amethyst', a: '#f0e2ff', b: '#8b3fd9', rim: '#561c96' },
  master: { th: 'มาสเตอร์', en: 'Master', a: '#4a4f5c', b: '#111821', rim: '#d9a521' },
  legendary: { th: 'ตำนาน', en: 'Legendary', a: '#fff3c4', b: '#d39b1a', rim: '#a87512' },
};
export const TIER_ORDER = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'ruby', 'emerald', 'sapphire', 'amethyst', 'master', 'legendary'];
const HIGH = new Set(['diamond', 'ruby', 'emerald', 'sapphire', 'amethyst', 'master']);   // มีประกาย

// น้องกระต่าย SB แบบเวกเตอร์ (ชุดเดียวกับ img/ui/sb-bunny.svg)
const BUNNY = `<g transform="rotate(-10 38 26)"><ellipse cx="38" cy="24" rx="9.5" ry="21" fill="#fff" stroke="#dfe8ec" stroke-width="1.6"/><ellipse cx="38" cy="26" rx="4.6" ry="14" fill="#bff0ea"/></g>   <g transform="rotate(10 62 26)"><ellipse cx="62" cy="24" rx="9.5" ry="21" fill="#fff" stroke="#dfe8ec" stroke-width="1.6"/><ellipse cx="62" cy="26" rx="4.6" ry="14" fill="#bff0ea"/></g>   <ellipse cx="50" cy="55" rx="27" ry="24" fill="#fff" stroke="#dfe8ec" stroke-width="1.6"/>   <path d="M43 33c1-7 9-10 13-5-4-1-6 1-6 4 3-3 8-2 9 2-5-2-10 0-16-1z" fill="#8fe3d8"/>   <circle cx="34.5" cy="62" r="4.2" fill="#ffd0dc"/><circle cx="65.5" cy="62" r="4.2" fill="#ffd0dc"/>   <ellipse cx="41" cy="52.5" rx="4.4" ry="5.2" fill="#2b2a33"/><ellipse cx="59" cy="52.5" rx="4.4" ry="5.2" fill="#2b2a33"/>   <circle cx="42.4" cy="50.6" r="1.5" fill="#fff"/><circle cx="60.4" cy="50.6" r="1.5" fill="#fff"/>   <ellipse cx="50" cy="59.5" rx="2.6" ry="1.8" fill="#2b2a33"/>   <path d="M46.3 62.6q3.7 3.2 7.4 0" fill="none" stroke="#2b2a33" stroke-width="1.5" stroke-linecap="round"/>   <path d="M28 74q22 10 44 0l-7 7-15 12-15-12z" fill="#00c3b3"/>   <path d="M48 80h4M48.8 80v3.2l-2.4 4.2h7.2l-2.4-4.2V80" fill="none" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>`;

/** เหรียญระดับตำนาน: ปีกทองขยับ · มงกุฎมีประกาย · น้องกระต่าย SB ตรงกลาง */
function legendSvg(m, size, locked) {
  const id = `lg${++uid}`;
  const g1 = locked ? '#eef1f4' : '#fff3c4'; const g2 = locked ? '#c4ccd4' : '#f2c94c'; const g3 = locked ? '#9aa5b1' : '#b8860b';
  const wing = (dir) => `<g class="${locked ? '' : `lg-w${dir}`}"><path d="${dir === 'l'
    ? 'M54 66C34 52 18 56 12 70c10-3 18-2 24 3-11-1-19 4-21 12 9-3 16-3 22 0-8 3-13 9-13 16 9-6 19-8 28-6z'
    : 'M106 66c20-14 36-10 42 4-10-3-18-2-24 3 11-1 19 4 21 12-9-3-16-3-22 0 8 3 13 9 13 16-9-6-19-8-28-6z'}" fill="url(#${id}w)" stroke="${g3}" stroke-width="1.8" stroke-linejoin="round"/></g>`;
  const em = EMBLEMS[m.emblem] || EMBLEMS.medal;
  return `<svg class="medal-svg legend ${locked ? 'locked' : ''}" width="${Math.round(size * 1.45)}" height="${Math.round(size * 1.27)}" viewBox="0 0 160 140" aria-hidden="true">
    <defs><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${g1}"/><stop offset=".5" stop-color="${g2}"/><stop offset="1" stop-color="${g3}"/></linearGradient>
      <linearGradient id="${id}w" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fffbe9"/><stop offset="1" stop-color="${g2}"/></linearGradient>
      <radialGradient id="${id}c"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${locked ? '#eef1f4' : '#e3faf6'}"/></radialGradient>
      <clipPath id="${id}k"><path d="M62 42 67 18 77 32 80 12 83 32 93 18 98 42z"/></clipPath></defs>
    ${wing('l')}${wing('r')}
    <path d="M62 108 54 136l12-6 8 9 6-26M98 108l8 28-12-6-8 9-6-26" fill="${locked ? '#cfd6dd' : '#111821'}"/>
    <circle cx="80" cy="76" r="37" fill="url(#${id}g)" stroke="${g3}" stroke-width="2.5"/>
    <circle cx="80" cy="76" r="29.5" fill="url(#${id}c)" stroke="${locked ? '#c4ccd4' : '#00c3b3'}" stroke-width="2.2"/>
    <g transform="translate(55.5 50) scale(.49)">${BUNNY}</g>
    <circle cx="80" cy="110" r="9" fill="${locked ? '#aab4be' : '#00a99b'}" stroke="#fff" stroke-width="2"/>
    <g transform="translate(73.4 103.4) scale(.55)" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${em}"/></g>
    <path d="M62 42 67 18 77 32 80 12 83 32 93 18 98 42z" fill="url(#${id}g)" stroke="${g3}" stroke-width="1.8" stroke-linejoin="round"/>
    ${locked ? '' : `<g clip-path="url(#${id}k)"><rect class="lg-gl" x="60" y="6" width="9" height="40" fill="#fff" opacity=".6"/></g>`}
    <circle cx="67" cy="18" r="2.6" fill="#00c3b3" stroke="#fff"/><circle cx="80" cy="12" r="3.2" fill="#00c3b3" stroke="#fff"/><circle cx="93" cy="18" r="2.6" fill="#00c3b3" stroke="#fff"/>
    ${locked ? '' : '<g fill="#fff3b0"><path class="lg-sp" d="M24 34l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path class="lg-sp s2" d="M138 40l1.8 4.4 4.4 1.8-4.4 1.8-1.8 4.4-1.8-4.4-4.4-1.8 4.4-1.8z"/><path class="lg-sp s3" d="M132 104l1.5 3.6 3.6 1.5-3.6 1.5-1.5 3.6-1.5-3.6-3.6-1.5 3.6-1.5z"/></g>'}
  </svg>`;
}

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

const star = (n, ro, ri, rot = -Math.PI / 2) => {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ri : ro; const a = (Math.PI * i) / n + rot;
    d += `${i ? 'L' : 'M'}${(50 + r * Math.cos(a)).toFixed(1)} ${(46 + r * Math.sin(a)).toFixed(1)}`;
  }
  return d + 'Z';
};
function outline(tier) {
  switch (tier) {
    case 'gold': return star(12, 46, 40);
    case 'platinum': return 'M50 2 90 24v44L50 90 10 68V24z';
    case 'diamond': return 'M26 6h48l22 26-46 58L4 32z';
    case 'ruby': return 'M32 4h36l26 26v32L68 88H32L6 62V30z';
    case 'emerald': return 'M28 6h44l24 40-24 40H28L4 46z';
    case 'sapphire': return star(8, 47, 34, -Math.PI / 2);
    case 'amethyst': return 'M50 2 90 14v30c0 24-17 40-40 47C27 84 10 68 10 44V14z';
    case 'master': return star(16, 47, 40);
    default: return 'M50 4a42 42 0 1 1 0 84 42 42 0 0 1 0-84z';
  }
}

let uid = 0;
/** SVG เหรียญ · locked = เทา (ยังไม่ได้) */
export function medalSvg(m, size = 64, locked = false) {
  if (m.tier === 'legendary') return legendSvg(m, size, locked);
  const t = TIERS[m.tier] || TIERS.bronze;
  const id = `md${++uid}`;
  const a = locked ? '#eef1f4' : t.a; const b = locked ? '#c4ccd4' : t.b; const rim = locked ? '#aab4be' : t.rim;
  const em = EMBLEMS[m.emblem] || EMBLEMS.medal;
  return `<svg class="medal-svg ${locked ? 'locked' : ''}" width="${size}" height="${size * 1.12}" viewBox="0 ${m.tier === 'master' ? -8 : 0} 100 ${m.tier === 'master' ? 120 : 112}" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
    <path d="M34 78 26 110l12-7 8 9 6-30M66 78l8 32-12-7-8 9-6-30" fill="${locked ? '#cfd6dd' : '#111821'}" opacity="${locked ? 1 : 0.9}"/>
    <path d="M38 80h24" stroke="${locked ? '#cfd6dd' : '#00c3b3'}" stroke-width="6"/>
    <path d="${outline(m.tier)}" fill="url(#${id})" stroke="${rim}" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="50" cy="46" r="25" fill="${m.tier === 'master' && !locked ? '#b8860b' : rim}" opacity="${locked ? 0.35 : 0.9}"/>
    <g transform="translate(32 28) scale(1.5)" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${em}"/></g>
    ${m.tier === 'master' ? `<path d="${outline('master')}" fill="none" stroke="${locked ? '#c4ccd4' : '#f5d76e'}" stroke-width="1.2" transform="translate(5 4.6) scale(.9)"/>
      <path d="M36 2l5 8 9-9 9 9 5-8 1 13H35z" fill="${locked ? '#c4ccd4' : '#f2c94c'}" stroke="${rim}" stroke-width="1.5" stroke-linejoin="round" transform="translate(0 -6)"/>` : ''}
    ${HIGH.has(m.tier) && !locked ? '<path d="M84 8l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM14 60l1.5 3.5L19 65l-3.5 1.5L14 70l-1.5-3.5L9 65l3.5-1.5z" fill="#fff"/>' : ''}
  </svg>`;
}

export const medalName = (m) => L(m.name_th, m.name_en || m.name_th);
export const tierName = (tier) => L(TIERS[tier]?.th || tier, TIERS[tier]?.en || tier);

/** ป๊อปอัปเหรียญใหม่ (หลายเหรียญแสดงในกล่องเดียว) */
export function celebrateMedals(list) {
  if (!list?.length) return;
  import('./fx.js').then((f) => (list.some((m) => m.tier === 'legendary') ? f.fireworks(6) : f.confetti()));
  const pts = list.reduce((s, m) => s + (m.points || 0), 0);
  modal({
    title: list.some((m) => m.tier === 'legendary') ? L('ระดับตำนาน! ยินดีด้วยสุดๆ', 'Legendary! Incredible') : L('ยินดีด้วย! ได้เหรียญใหม่', 'Congrats! New medal'),
    body: `<img class="pop-sticker" src="img/ui/st-champion.webp" width="110" height="110" alt="">
      <div class="medal-pop">${list.map((m) => `<div class="medal-pop-item">${medalSvg(m, 92)}
        <b>${esc(medalName(m))}</b><small class="muted">${esc(tierName(m.tier))}${m.points ? ` · +${m.points} ${L('แต้ม', 'pts')}` : ''}</small></div>`).join('')}</div>
      ${pts ? `<p class="t-center muted small">${L(`รวมได้ +${pts} แต้ม`, `+${pts} points in total`)}</p>` : ''}`,
    actions: [{ label: L('ดูเหรียญทั้งหมด', 'See all medals'), kind: 'ghost', value: 'all' }, { label: L('เยี่ยม!', 'Awesome!'), kind: 'primary' }],
  }).then((v) => { if (v === 'all') location.hash = '#/medals'; });
}

const QUICK = [
  ['ขอบคุณที่ช่วยงานนะ 🙏', 'Thanks for your help 🙏'], ['ทำงานดีมาก เก่งสุดๆ 👏', 'Great work 👏'],
  ['สุขสันต์วันเกิดนะ 🎂', 'Happy birthday 🎂'], ['ยินดีด้วยครบรอบงาน 🎉', 'Happy work anniversary 🎉'], ['ยินดีต้อนรับสู่ทีม 👋', 'Welcome to the team 👋'],
];

/** กล่องชื่นชมเพื่อน · รองรับ Kudos Drop 16:30 น. · คืน true ถ้าส่งสำเร็จ */
export function kudosDialog(person, preset = '') {
  return modal({
    title: L(`ชื่นชม ${person.name}`, `Kudos to ${person.name}`),
    body: `<div class="stack">
      <div class="kudos-head"><img src="img/ui/st-hello.webp" width="72" height="72" alt=""><p class="muted small">${L('คำชมสั้นๆ ทำให้วันของเพื่อนดีขึ้นได้', 'A few kind words can make their day')}</p></div>
      <div class="chips-row">${QUICK.map(([th, en]) => `<button type="button" class="chip" data-q="${esc(L(th, en))}">${esc(L(th, en))}</button>`).join('')}</div>
      <textarea class="input" id="kdMsg" rows="3" maxlength="200" placeholder="${L('เขียนคำชื่นชม…', 'Write something nice…')}">${esc(preset)}</textarea>
      <label class="check" style="padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:var(--bg)">
        <input type="checkbox" id="kdDrop">
        <span class="small">🎁 <b>${L('ห่อเป็น Kudos Drop (เปิดพร้อมกันตอน 16:30 น.)', 'Wrap as Kudos Drop (opens together at 16:30)')}</b></span>
      </label>
      <p class="muted small"><span id="kdN">${[...preset].length}</span>/200 · ${L('ชื่นชมเพื่อนได้วันละ 2 ครั้ง · ขึ้นในหน้าโปรไฟล์ของเพื่อน (ไม่ขึ้นฟีด)', 'Up to 2 kudos per day · shown on their profile (not in the feed)')}</p></div>`,
    actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost', value: false }, { label: L('ส่งคำชื่นชม', 'Send kudos'), kind: 'primary', run: async (m) => {
      const msg = m.querySelector('#kdMsg').value.trim();
      const drop = !!m.querySelector('#kdDrop')?.checked;
      if (!msg) { toast(L('เขียนข้อความก่อน', 'Write a message first'), 'bad'); return false; }
      const r = await rpc('kudos_send_drop', { p_to: person.emp_id, p_message: msg, p_drop: drop });
      if (!report(r, drop ? L('ห่อกล่อง Kudos Drop แล้ว! จะเปิดพร้อมกันตอน 16:30 น. 🎁', 'Wrapped as Kudos Drop for 16:30! 🎁') : L('ส่งคำชื่นชมแล้ว 👏', 'Kudos sent 👏'))) return false;
      import('./fx.js').then((f) => f.hearts(m.querySelector('.modal-foot .btn.primary')));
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

/** แกะกล่อง Kudos Drop ที่ถึงเวลา 16:30 น. แล้ว */
export async function openKudosDropModal(onDone) {
  const r = await rpc('kudos_drop_open');
  if (!report(r)) return;
  const items = r.data.items || [];
  if (!items.length) return toast(L('ยังไม่มีกล่อง Kudos Drop ที่ถึงเวลาเปิด (เปิดพร้อมกันทุกวัน 16:30 น.)', 'No Kudos Drop ready yet (opens daily at 16:30)'), 'info');
  import('./fx.js').then((f) => f.confetti({ count: 75 })).catch(() => {});
  await modal({
    title: '🎁 ' + L(`เปิดกล่อง Kudos Drop (${items.length} ข้อความ!)`, `Kudos Drop Opened (${items.length})`),
    body: `<div class="stack">${items.map((k) => `<div class="card pad" style="background:var(--bg);box-shadow:none">
      <b>👏 ${esc(k.from_name)}</b>
      <p style="margin:6px 0 0;font-size:1rem">"${esc(k.message)}"</p>
    </div>`).join('')}</div>`,
    actions: [{ label: '💖 ' + L('ขอบคุณเพื่อนๆ!', 'Thank you!'), kind: 'primary' }],
  });
  onDone?.();
}

/** เรียกครั้งเดียวต่อวันต่อเครื่อง: นับวันเข้าแอป + ตรวจเหรียญ */
export async function visitOnce() {
  const key = 'sbc_visit_' + new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
  try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { /* ignore */ }
  const r = await rpc('visit');
  if (r.ok && r.data.new_medals?.length) setTimeout(() => celebrateMedals(r.data.new_medals), 1200);
}
export { icon };
