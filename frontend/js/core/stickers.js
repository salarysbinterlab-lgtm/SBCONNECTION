// js/core/stickers.js — สติกเกอร์น้องกระต่าย SB 16 ท่า (#0113) · ตัวกระต่าย = bunnySvg (มาสคอตหลักเป๊ะ) + ของประกอบ + ป้ายข้อความ
// ผ้าพันคอ = สีแผนกของคนส่ง · รหัส b01–b16 ต้องตรงกับ sbc.chat_sticker_label (043)
import { L } from './ui.js';
import { bunnySvg } from './bunny.js';

const DEPT_COLORS = ['#14b8a6', '#ff7a1a', '#6366f1', '#e11d48', '#0ea5e9', '#a855f7', '#22c55e', '#f59e0b', '#ec4899', '#64748b'];
/** สีแผนก (สูตรเดียวกับเกมปาแครอท) */
export const deptColor = (p) => DEPT_COLORS[Math.abs([...String(p?.dept_code || p?.dept_id || 'x')].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % DEPT_COLORS.length];

// พิกัดในกรอบ 160×170: หัว ~(80,90) · ตา (67,91)/(93,91) · มือ (56,133)/(102,133) · เท้า y≈148
const heart = (x, y, s, c = '#ff6b81') => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 4C-6-4-14 2-8 9L0 16 8 9C14 2 6-4 0 4z" fill="${c}"/>`;
const drop = (x, y, s, c = '#60a5fa') => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-8C4-2 6 2 6 5A6 6 0 0 1-6 5C-6 2-4-2 0-8z" fill="${c}"/>`;
const spark = (x, y, s, c = '#ffd166') => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-8L2-2 8 0 2 2 0 8-2 2-8 0-2-2z" fill="${c}"/>`;
const txt = (x, y, t, size = 14, c = '#111821', w = 900) => `<text x="${x}" y="${y}" font-size="${size}" font-weight="${w}" fill="${c}" text-anchor="middle" font-family="system-ui,sans-serif">${t}</text>`;
const paw = (x, y, rot = 0) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="10" transform="rotate(${rot} ${x} ${y})" fill="#fff" stroke="#dfe6e8" stroke-width="1.4"/>`;

// [รหัส, ไทย, อังกฤษ, { outfit, sleep, tilt, dy, back, front }]
export const STICKERS = [
  ['b01', 'สวัสดี', 'Hello', { front: `${paw(112, 104, -30)}<path d="M122 92q6-4 6-12M126 100q8-2 10-10" stroke="#00c3b3" stroke-width="3" fill="none" stroke-linecap="round"/>` }],
  ['b02', 'ขอบคุณ', 'Thank you', { tilt: -6, back: `${heart(28, 40, 1.1)}${heart(132, 52, 0.9, '#ff8fab')}${heart(122, 20, 0.7)}` }],
  ['b03', 'สู้ๆ', 'You got this', { front: `<path d="M50 62q30-12 60 0" stroke="#e11d48" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M110 60l14-6-4 12z" fill="#e11d48"/>${paw(108, 112, -10)}${spark(132, 86, 1.2, '#ff7a1a')}${spark(24, 84, 0.9, '#ff7a1a')}` }],
  ['b04', 'เยี่ยม', 'Awesome', { front: `<g transform="translate(108 106)"><rect x="-9" y="-4" width="18" height="18" rx="5" fill="#fff" stroke="#dfe6e8" stroke-width="1.4"/><rect x="-5" y="-18" width="8" height="16" rx="4" fill="#fff" stroke="#dfe6e8" stroke-width="1.4"/></g>${spark(132, 70, 1.3)}${spark(26, 60, 1)}${spark(128, 120, 0.8)}` }],
  ['b05', 'ฮ่าๆ', 'Haha', { tilt: 6, front: `${txt(136, 52, '555', 18, '#ff7a1a')}${drop(64, 100, 0.7)}${drop(96, 100, 0.7)}` }],
  ['b06', 'เศร้า', 'Sad', { back: `<g fill="#94a3b8"><circle cx="64" cy="22" r="12"/><circle cx="80" cy="16" r="15"/><circle cx="97" cy="22" r="12"/><rect x="54" y="20" width="52" height="12" rx="6"/></g><path d="M66 38l-3 8M80 38l-3 8M94 38l-3 8" stroke="#60a5fa" stroke-width="2.4" stroke-linecap="round"/>`, front: `${drop(64, 104, 0.9)}${drop(96, 104, 0.9)}` }],
  ['b07', 'ขอโทษ', 'Sorry', { tilt: 10, front: `${drop(112, 64, 1.1, '#7dd3fc')}<g transform="translate(80 132)">${paw(-6, 0, 20)}${paw(6, 0, -20)}</g>` }],
  ['b08', 'ง่วง', 'Sleepy', { sleep: true, front: `${txt(124, 54, 'Z', 18, '#6366f1')}${txt(136, 38, 'z', 14, '#6366f1')}${txt(144, 26, 'z', 11, '#6366f1')}` }],
  ['b09', 'หิว', 'Hungry', { front: `<g transform="translate(110 118) rotate(-35)"><path d="M0-22L7 10H-7z" fill="#ff7a1a"/><path d="M-2-22l-5-9M2-22l5-9M0-22v-10" stroke="#22c55e" stroke-width="3" stroke-linecap="round"/></g>${drop(84, 112, 0.6, '#93c5fd')}` }],
  ['b10', 'โอเค', 'OK', { front: `<g transform="translate(116 104)"><circle r="16" fill="#00c3b3"/>${txt(0, 5, 'OK', 13, '#fff')}</g>${paw(104, 118, -20)}` }],
  ['b11', 'ยินดีด้วย', 'Congrats', { outfit: { head: 'head-1-07' }, back: `${['#ff6b81', '#ffd166', '#00c3b3', '#a855f7', '#ff7a1a', '#60a5fa'].map((c, i) => `<rect x="${18 + i * 24}" y="${20 + (i % 3) * 14}" width="6" height="10" rx="2" fill="${c}" transform="rotate(${i * 30} ${21 + i * 24} ${25 + (i % 3) * 14})"/>`).join('')}` }],
  ['b12', 'ตกใจ', 'Shocked', { dy: -8, front: `${txt(130, 60, '!', 30, '#e11d48')}${txt(30, 66, '!', 22, '#e11d48')}${drop(112, 76, 0.9, '#7dd3fc')}` }],
  ['b13', 'รักนะ', 'Love you', { front: `${heart(80, 112, 1.9, '#ff3d6e')}${heart(128, 54, 0.8)}${heart(32, 62, 0.7, '#ff8fab')}` }],
  ['b14', 'รอแป๊บ', 'One sec', { front: `<g transform="translate(118 100)"><circle r="17" fill="#fff" stroke="#111821" stroke-width="3"/><path d="M0-10V0l7 5" stroke="#ff7a1a" stroke-width="3" fill="none" stroke-linecap="round"/></g>` }],
  ['b15', 'ประชุม', 'Meeting', { outfit: { acc: 'acc-1-01' }, front: `<g transform="translate(80 138)"><rect x="-26" y="-18" width="52" height="30" rx="4" fill="#334155"/><rect x="-22" y="-14" width="44" height="22" rx="2" fill="#7dd3fc"/><rect x="-32" y="12" width="64" height="5" rx="2" fill="#475569"/></g>` }],
  ['b16', 'เลิกงาน', 'Home time', { back: `<circle cx="132" cy="38" r="18" fill="#ffb36b"/><path d="M108 52h48" stroke="#ff7a1a" stroke-width="3" stroke-linecap="round"/>`, front: `<g transform="translate(112 126)"><rect x="-12" y="-6" width="24" height="18" rx="4" fill="#8b5e34"/><path d="M-6-6v-5h12v5" stroke="#5b3a1e" stroke-width="3" fill="none"/></g>` }],
];
const BY = new Map(STICKERS.map((s) => [s[0], s]));
export const stickerLabel = (code) => { const s = BY.get(code); return s ? L(s[1], s[2]) : ''; };
export const hasSticker = (code) => BY.has(code);

/** วาดสติกเกอร์ · scarf = สีผ้าพันคอ (สีแผนกคนส่ง) · label = โชว์ป้ายข้อความ */
export function stickerSvg(code, { scarf = '', size = 120, label = true } = {}) {
  const s = BY.get(code); if (!s) return '';
  const o = s[3];
  const bunny = bunnySvg(o.outfit || {}, 100, { scarf, sleep: !!o.sleep, title: L(s[1], s[2]) }).replace('<svg ', `<svg x="30" y="${8 + (o.dy || 0)}" `);
  return `<svg class="sticker-svg" width="${size}" height="${Math.round(size * 172 / 160)}" viewBox="0 0 160 172" role="img" aria-label="${L(s[1], s[2])}">
    ${o.back || ''}<g transform="rotate(${o.tilt || 0} 80 120)">${bunny}</g>${o.front || ''}
    ${label ? `<g transform="translate(80 158)"><rect x="-44" y="-13" width="88" height="24" rx="12" fill="#111821"/>${txt(0, 5, L(s[1], s[2]), 13, '#fff', 800)}</g>` : ''}
  </svg>`;
}
