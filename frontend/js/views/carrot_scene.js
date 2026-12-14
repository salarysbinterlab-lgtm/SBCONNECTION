// js/views/carrot_scene.js — ฉากเกมปาแครอท 10 แบบ (#0112) · ฐานสุ่ม cg_games.theme 0–9 → ทั้งสองคนเห็นฉากเดียวกัน
// หน้าตาเท่านั้น: กำแพงทุกแบบวาดอยู่ในกรอบชนเดิม (x 482–518 สูง 190) · ของที่ลอยในฉากปลิวตามลม (ช่วยอ่านลม)
// วาดด้วย canvas ล้วน (ไม่มีไฟล์ภาพ) · คำนวณตำแหน่งจากเวลา (ไม่เก็บ state) → เบา ลื่น
import { L } from '../core/ui.js';

export const THEMES = () => [
  L('ทุ่งหญ้า', 'Meadow'), L('ชายหาด', 'Beach'), L('หิมะ', 'Snow'), L('ป่ากลางคืน', 'Night forest'), L('ทะเลทราย', 'Desert'),
  L('ห้องแล็บ SB', 'SB lab'), L('ดาดฟ้าเมือง', 'Rooftop'), L('สวนซากุระ', 'Sakura garden'), L('ใบไม้ร่วง', 'Autumn'), L('ดวงจันทร์', 'Moon'),
];

// สุ่มแบบคงที่ (ทุกเฟรมได้ค่าเดิม)
const rnd = (i, k = 1) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const wrap = (v, m) => ((v % m) + m) % m;

function sky(ctx, W, H, stops) {
  const g = ctx.createLinearGradient(0, 0, 0, H); stops.forEach(([o, c]) => g.addColorStop(o, c)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function ground(ctx, W, H, GY, top, body) {
  ctx.fillStyle = body; ctx.fillRect(0, GY, W, H - GY); ctx.fillStyle = top; ctx.fillRect(0, GY, W, 6);
}
function circle(ctx, x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
function cloud(ctx, x, y, s, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, 26 * s, 0, 7); ctx.arc(x + 30 * s, y - 10 * s, 32 * s, 0, 7); ctx.arc(x + 62 * s, y, 24 * s, 0, 7); ctx.fill(); }
// ของลอยตามลม: n ชิ้น · base = ความเร็วพื้นฐาน · fall = ตกลง (px/s) · draw(x, y, i, t)
function drift(ctx, W, H, t, wind, n, { base = 0, fall = 0, k = 14, top = 0, bottom = H, sway = 0 }, draw) {
  const sec = t / 1000;
  for (let i = 0; i < n; i++) {
    const vx = base * (0.6 + rnd(i, 2) * 0.8) + wind * k * (0.7 + rnd(i, 3) * 0.6);
    const x = wrap(rnd(i, 1) * (W + 80) + sec * vx, W + 80) - 40;
    const span = bottom - top;
    const y = fall ? top + wrap(rnd(i, 4) * span + sec * fall * (0.6 + rnd(i, 5) * 0.8), span) : top + rnd(i, 4) * span;
    draw(x + (sway ? Math.sin(sec * 1.7 + i) * sway : 0), y, i, sec);
  }
}

// ── กำแพงกลาง (กรอบ x 482–518 · สูง 190 จากพื้น) ──
const WALL = {
  fence(ctx, GY) { ctx.fillStyle = '#c9a26b'; for (let x = 482; x <= 512; x += 10) ctx.fillRect(x, GY - 190, 7, 190); ctx.fillStyle = '#b08a55'; ctx.fillRect(476, GY - 160, 48, 8); ctx.fillRect(476, GY - 70, 48, 8); },
  sandcastle(ctx, GY) {
    ctx.fillStyle = '#e8c98a'; ctx.fillRect(484, GY - 160, 32, 160); ctx.fillStyle = '#d9b46e';
    for (let x = 484; x < 516; x += 8) ctx.fillRect(x, GY - 172, 6, 12); ctx.fillRect(492, GY - 190, 16, 20);
    ctx.fillStyle = '#c99d55'; ctx.fillRect(495, GY - 40, 10, 40); circle(ctx, 500, GY - 110, 4, '#c99d55');
    ctx.fillStyle = '#ff6b6b'; ctx.fillRect(499, GY - 214, 2, 26); ctx.beginPath(); ctx.moveTo(501, GY - 214); ctx.lineTo(514, GY - 208); ctx.lineTo(501, GY - 202); ctx.fill();
  },
  ice(ctx, GY) {
    for (let r = 0; r < 6; r++) for (let c = 0; c < 2; c++) {
      const x = 483 + c * 17 - (r % 2) * 4, y = GY - 32 - r * 31.5;
      ctx.fillStyle = r % 2 ? 'rgba(186,230,253,.92)' : 'rgba(224,242,254,.95)'; ctx.fillRect(Math.max(482, x), y, 17, 30);
      ctx.strokeStyle = 'rgba(125,211,252,.9)'; ctx.lineWidth = 1.5; ctx.strokeRect(Math.max(482, x), y, 17, 30);
    }
    ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(482, GY - 192, 36, 6);
  },
  stump(ctx, GY) {
    ctx.fillStyle = '#6d4c2f'; ctx.fillRect(484, GY - 182, 32, 182); ctx.fillStyle = '#8b6440'; ctx.beginPath(); ctx.ellipse(500, GY - 182, 17, 7, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#6d4c2f'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(500, GY - 182, 10, 4, 0, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#5a3d24'; ctx.lineWidth = 2; for (let y = GY - 160; y < GY; y += 26) { ctx.beginPath(); ctx.moveTo(488, y); ctx.lineTo(492, y + 14); ctx.stroke(); }
    circle(ctx, 512, GY - 120, 6, '#4ade80');
  },
  rocks(ctx, GY) {
    [[500, 24, 22, '#8d8d8d'], [492, 62, 18, '#a3a3a3'], [508, 96, 17, '#8d8d8d'], [498, 130, 16, '#b5b5b5'], [503, 164, 14, '#9a9a9a'], [500, 182, 9, '#a3a3a3']]
      .forEach(([x, y, r, c]) => { circle(ctx, x, GY - y, r, c); circle(ctx, x - r * 0.3, GY - y - r * 0.3, r * 0.35, 'rgba(255,255,255,.18)'); });
  },
  shelf(ctx, GY, t) {
    ctx.fillStyle = '#e5edf0'; ctx.fillRect(483, GY - 190, 34, 190); ctx.fillStyle = '#9fb3bd'; [GY - 190, GY - 128, GY - 66].forEach((y) => ctx.fillRect(480, y, 40, 5));
    const fl = [['#00c3b3', GY - 128], ['#ff7a1a', GY - 66], ['#a855f7', GY - 4]];
    fl.forEach(([c, y], i) => {
      ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.moveTo(494, y - 40); ctx.lineTo(506, y - 40); ctx.lineTo(506, y - 28); ctx.lineTo(514, y); ctx.lineTo(486, y); ctx.lineTo(494, y - 28); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(490, y - 14); ctx.lineTo(510, y - 14); ctx.lineTo(514, y); ctx.lineTo(486, y); ctx.closePath(); ctx.fill();
      for (let b = 0; b < 3; b++) { const p = wrap(t / 900 + b / 3 + i * 0.2, 1); circle(ctx, 500 + Math.sin(p * 9 + b) * 3, y - 14 - p * 34, 2.4 * (1 - p) + 0.6, c); }
    });
  },
  bricks(ctx, GY) {
    for (let r = 0; r < 10; r++) for (let c = 0; c < 3; c++) {
      const w = 12, x = 482 + c * w - (r % 2 ? 6 : 0), y = GY - 19 - r * 19;
      ctx.fillStyle = (r + c) % 3 ? '#b4533a' : '#9c4330'; ctx.fillRect(Math.max(482, x), y, Math.min(w - 1, 518 - Math.max(482, x)), 18);
    }
    ctx.fillStyle = '#7c3326'; ctx.fillRect(480, GY - 194, 40, 6);
  },
  torii(ctx, GY) {
    ctx.fillStyle = '#e11d48'; ctx.fillRect(486, GY - 176, 7, 176); ctx.fillRect(507, GY - 176, 7, 176);
    ctx.fillRect(480, GY - 150, 40, 7); ctx.fillStyle = '#1f2937'; ctx.fillRect(478, GY - 190, 44, 8); ctx.fillStyle = '#e11d48'; ctx.fillRect(480, GY - 182, 40, 7);
  },
  hay(ctx, GY) {
    [[GY - 60, 34], [GY - 120, 32], [GY - 180, 30]].forEach(([y, w]) => {
      ctx.fillStyle = '#e9c46a'; ctx.fillRect(500 - w / 2, y, w, 58); ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 1.5;
      for (let x = 504 - w / 2; x < 498 + w / 2; x += 6) { ctx.beginPath(); ctx.moveTo(x, y + 3); ctx.lineTo(x + 2, y + 55); ctx.stroke(); }
      ctx.fillStyle = '#8d6e63'; ctx.fillRect(500 - w / 2, y + 18, w, 3); ctx.fillRect(500 - w / 2, y + 38, w, 3);
    });
  },
  moonrock(ctx, GY) {
    ctx.fillStyle = '#9ca3af'; ctx.beginPath(); ctx.moveTo(482, GY); ctx.lineTo(484, GY - 120); ctx.lineTo(492, GY - 176); ctx.lineTo(504, GY - 190); ctx.lineTo(514, GY - 160); ctx.lineTo(518, GY - 80); ctx.lineTo(518, GY); ctx.closePath(); ctx.fill();
    circle(ctx, 498, GY - 120, 6, '#6b7280'); circle(ctx, 508, GY - 60, 5, '#6b7280'); circle(ctx, 494, GY - 30, 4, '#6b7280');
  },
};

// ── ฉาก ── t = ms · wind = -10..10
// กำแพงตามขนาดสนาม (#0125): ย่อ/ขยายกรอบ 482–518 สูง 190 ไปเป็นกรอบของสนามนั้น
let WF = null;
const wall = (c, GY, k, t) => {
  if (!WF) return WALL[k](c, GY, t);
  const sx = (WF.w1 - WF.w0) / 36, sy = WF.wh / 190;
  c.save(); c.translate(WF.w0 - 482 * sx, GY - GY * sy); c.scale(sx, sy);
  WALL[k](c, GY, t); c.restore();
};

const SCENES = [
  // 0 ทุ่งหญ้า
  (c, W, H, GY, t, w) => {
    sky(c, W, H, [[0, '#7cc8f0'], [0.6, '#bfe9ff'], [1, '#e9fbff']]); circle(c, 860, 80, 36, '#fff3b0'); circle(c, 860, 80, 52, 'rgba(255,243,176,.25)');
    drift(c, W, H, t, w, 5, { base: 10, k: 9, top: 40, bottom: 170 }, (x, y, i) => cloud(c, x, y, 0.7 + rnd(i, 6) * 0.5, 'rgba(255,255,255,.85)'));
    c.fillStyle = '#9bd38a'; c.beginPath(); c.moveTo(0, GY); c.quadraticCurveTo(250, GY - 90, 520, GY); c.quadraticCurveTo(780, GY - 70, W, GY); c.fill();
    ground(c, W, H, GY, '#5bb463', '#7ccf7f');
    drift(c, W, H, t, w, 4, { base: 18, k: 6, top: GY - 140, bottom: GY - 40, sway: 12 }, (x, y, i, s) => {
      const f = Math.abs(Math.sin(s * 9 + i)); c.fillStyle = ['#ffd166', '#ff8fab', '#bde0fe', '#cdb4db'][i % 4];
      c.beginPath(); c.ellipse(x - 5 * f, y, 6 * f + 1, 4, -0.5, 0, 7); c.ellipse(x + 5 * f, y, 6 * f + 1, 4, 0.5, 0, 7); c.fill();
    });
    wall(c, GY, 'fence');
  },
  // 1 ชายหาด
  (c, W, H, GY, t, w) => {
    sky(c, W, H, [[0, '#4cc9f0'], [0.55, '#a5e4ff'], [1, '#fff5d6']]); circle(c, 140, 80, 34, '#fff6c2');
    drift(c, W, H, t, w, 3, { base: 8, k: 8, top: 40, bottom: 130 }, (x, y, i) => cloud(c, x, y, 0.6 + rnd(i, 6) * 0.3, 'rgba(255,255,255,.9)'));
    c.fillStyle = '#1d9bd1'; c.fillRect(0, GY - 70, W, 70);
    c.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 14; i++) { const x = wrap(i * 80 + t / 30, W + 80) - 40; c.fillRect(x, GY - 52 + (i % 3) * 14, 26, 3); }
    c.fillStyle = '#f6e7a1'; c.beginPath(); c.moveTo(0, GY - 8); for (let x = 0; x <= W; x += 20) c.lineTo(x, GY - 8 - Math.sin(x / 60 + t / 500) * 5); c.lineTo(W, GY); c.lineTo(0, GY); c.fill();
    ground(c, W, H, GY, '#e9d27f', '#f3e3a5');
    drift(c, W, H, t, w, 3, { base: 30, k: 10, top: 60, bottom: 180, sway: 6 }, (x, y, i, s) => {
      const f = Math.sin(s * 8 + i) * 6; c.strokeStyle = '#334155'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x - 12, y - f); c.quadraticCurveTo(x - 6, y - 6, x, y); c.quadraticCurveTo(x + 6, y - 6, x + 12, y - f); c.stroke();
    });
    wall(c, GY, 'sandcastle');
  },
  // 2 หิมะ
  (c, W, H, GY, t, w) => {
    sky(c, W, H, [[0, '#8fa9c9'], [0.6, '#c9d8ea'], [1, '#eef4fb']]);
    c.fillStyle = '#dbe6f3'; c.beginPath(); c.moveTo(0, GY); c.lineTo(160, GY - 150); c.lineTo(320, GY); c.moveTo(620, GY); c.lineTo(800, GY - 180); c.lineTo(980, GY); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(130, GY - 120); c.lineTo(160, GY - 150); c.lineTo(190, GY - 120); c.moveTo(765, GY - 140); c.lineTo(800, GY - 180); c.lineTo(835, GY - 140); c.fill();
    ground(c, W, H, GY, '#ffffff', '#eef4fb');
    wall(c, GY, 'ice');
    drift(c, W, H, t, w, 60, { base: 0, fall: 45, k: 16, top: -10, bottom: H }, (x, y, i) => circle(c, x, y, 1.5 + rnd(i, 7) * 2.5, 'rgba(255,255,255,.95)'));
  },
  // 3 ป่ากลางคืน
  (c, W, H, GY, t, w) => {
    sky(c, W, H, [[0, '#0b1026'], [0.6, '#1b2a4a'], [1, '#2c3e63']]);
    for (let i = 0; i < 50; i++) circle(c, rnd(i, 1) * W, rnd(i, 2) * 220, rnd(i, 3) * 1.6 + 0.4, `rgba(255,255,255,${0.35 + 0.6 * Math.abs(Math.sin(t / 700 + i))})`);
    circle(c, 820, 90, 34, '#fef9c3'); circle(c, 806, 82, 30, '#1b2a4a');
    c.fillStyle = '#0f1f17'; for (let i = 0; i < 14; i++) { const x = i * 76 - 10, h = 120 + rnd(i, 4) * 90; c.beginPath(); c.moveTo(x, GY); c.lineTo(x + 36, GY - h); c.lineTo(x + 72, GY); c.fill(); }
    ground(c, W, H, GY, '#1f4a32', '#163826');
    wall(c, GY, 'stump');
    drift(c, W, H, t, w, 16, { base: 4, k: 5, top: GY - 220, bottom: GY - 20, sway: 14 }, (x, y, i, s) => {
      const a = 0.3 + 0.7 * Math.abs(Math.sin(s * 2 + i)); circle(c, x, y, 7, `rgba(190,242,100,${a * 0.25})`); circle(c, x, y, 2.4, `rgba(217,249,157,${a})`);
    });
  },
  // 4 ทะเลทราย
  (c, W, H, GY, t, w) => {
    sky(c, W, H, [[0, '#f59e0b'], [0.55, '#fcd38d'], [1, '#fff1d6']]); circle(c, 500, 110, 60, 'rgba(255,237,180,.9)');
    c.fillStyle = '#e2a65b'; c.beginPath(); c.moveTo(0, GY); c.quadraticCurveTo(200, GY - 110, 420, GY); c.quadraticCurveTo(700, GY - 140, W, GY); c.fill();
    ground(c, W, H, GY, '#d99a4e', '#e8b46c');
    [[220, 1], [760, 0.8], [930, 0.6]].forEach(([x, s]) => {
      c.fillStyle = '#2f855a'; c.fillRect(x - 7 * s, GY - 90 * s, 14 * s, 90 * s); c.fillRect(x - 26 * s, GY - 60 * s, 8 * s, 26 * s); c.fillRect(x - 26 * s, GY - 40 * s, 20 * s, 7 * s);
      c.fillRect(x + 18 * s, GY - 72 * s, 8 * s, 30 * s); c.fillRect(x + 6 * s, GY - 48 * s, 20 * s, 7 * s);
    });
    wall(c, GY, 'rocks');
    drift(c, W, H, t, w, 40, { base: 20, k: 26, top: GY - 120, bottom: GY - 4 }, (x, y, i) => { c.fillStyle = 'rgba(180,120,60,.45)'; c.fillRect(x, y, 3 + rnd(i, 8) * 6, 1.6); });
  },
  // 5 ห้องแล็บ SB
  (c, W, H, GY, t, w) => {
    sky(c, W, H, [[0, '#111821'], [1, '#1d2b38']]);
    c.strokeStyle = 'rgba(0,195,179,.12)'; c.lineWidth = 1; for (let x = 0; x < W; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, GY); c.stroke(); } for (let y = 0; y < GY; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(60, 60, 260, 120); c.fillRect(680, 60, 260, 120);
    c.fillStyle = '#00c3b3'; c.font = '900 34px system-ui'; c.textAlign = 'center'; c.fillText('SB INTERLAB', 190, 132); c.fillStyle = '#ff7a1a'; c.fillText('LAB', 810, 132);
    for (let i = 0; i < 6; i++) { const on = Math.sin(t / 300 + i * 1.7) > 0.2; circle(c, 90 + i * 160, 30, 5, on ? '#00c3b3' : 'rgba(0,195,179,.2)'); }
    ground(c, W, H, GY, '#9fb3bd', '#cfdbe0'); c.strokeStyle = '#b6c6cc'; for (let x = 0; x < W; x += 50) { c.beginPath(); c.moveTo(x, GY + 6); c.lineTo(x - 30, H); c.stroke(); }
    wall(c, GY, 'shelf', t);
    drift(c, W, H, t, w, 14, { base: 0, fall: -20, k: 8, top: 0, bottom: GY - 10 }, (x, y, i) => circle(c, x, y, 2 + rnd(i, 9) * 3, 'rgba(0,195,179,.25)'));
  },
  // 6 ดาดฟ้าเมือง
  (c, W, H, GY, t, w) => {
    sky(c, W, H, [[0, '#3b1d5e'], [0.55, '#a1467e'], [1, '#f6a06b']]);
    for (let i = 0; i < 16; i++) {
      const x = i * 64, h = 120 + rnd(i, 2) * 160; c.fillStyle = i % 2 ? '#2a1846' : '#331d55'; c.fillRect(x, GY - h, 58, h);
      for (let yy = GY - h + 12; yy < GY - 20; yy += 20) for (let xx = x + 8; xx < x + 52; xx += 14) { const on = rnd(xx + yy, 3) > 0.45 + 0.3 * Math.sin(t / 2000 + xx); c.fillStyle = on ? 'rgba(255,214,102,.85)' : 'rgba(255,255,255,.08)'; c.fillRect(xx, yy, 7, 9); }
    }
    const px = wrap(t / 12, W + 200) - 100; c.fillStyle = '#e5e7eb'; c.fillRect(px, 70, 46, 7); c.fillRect(px + 14, 62, 14, 22); c.fillRect(px + 38, 64, 8, 8); circle(c, px + 46, 74, 3, Math.sin(t / 150) > 0 ? '#ef4444' : '#7f1d1d');
    ground(c, W, H, GY, '#6b7280', '#4b5563'); c.fillStyle = '#9ca3af'; for (let x = 0; x < W; x += 120) c.fillRect(x + 30, GY - 22, 4, 22);
    wall(c, GY, 'bricks');
  },
  // 7 สวนซากุระ
  (c, W, H, GY, t, w) => {
    sky(c, W, H, [[0, '#fbcfe8'], [0.6, '#fde7f1'], [1, '#fff7fb']]); circle(c, 880, 90, 40, '#fff1f2');
    [[120, 1.1], [330, 0.8], [700, 0.9], [900, 1.2]].forEach(([x, s]) => {
      c.fillStyle = '#7c4a3a'; c.fillRect(x - 6 * s, GY - 130 * s, 12 * s, 130 * s);
      [[0, -150, 60], [-46, -126, 44], [46, -124, 46], [0, -104, 40]].forEach(([dx, dy, r]) => circle(c, x + dx * s, GY + dy * s, r * s, 'rgba(249,168,212,.9)'));
    });
    ground(c, W, H, GY, '#86c97e', '#a7d99a');
    wall(c, GY, 'torii');
    drift(c, W, H, t, w, 40, { base: 10, fall: 34, k: 18, top: -10, bottom: H, sway: 10 }, (x, y, i, s) => {
      c.save(); c.translate(x, y); c.rotate(s * 2 + i); c.fillStyle = i % 3 ? '#f9a8d4' : '#fbcfe8'; c.beginPath(); c.ellipse(0, 0, 5, 3, 0, 0, 7); c.fill(); c.restore();
    });
  },
  // 8 ใบไม้ร่วง
  (c, W, H, GY, t, w) => {
    sky(c, W, H, [[0, '#f4a261'], [0.6, '#f9d29d'], [1, '#fff1dc']]);
    [[150, 1], [380, 0.8], [690, 0.95], [890, 1.15]].forEach(([x, s], j) => {
      c.fillStyle = '#6b3f2a'; c.fillRect(x - 7 * s, GY - 130 * s, 14 * s, 130 * s);
      [[0, -160, 58], [-44, -128, 44], [46, -130, 44]].forEach(([dx, dy, r], k) => circle(c, x + dx * s, GY + dy * s, r * s, ['#e76f51', '#f4a261', '#e9c46a'][(j + k) % 3]));
    });
    ground(c, W, H, GY, '#a0703c', '#b8864c');
    wall(c, GY, 'hay');
    drift(c, W, H, t, w, 30, { base: 12, fall: 40, k: 18, top: -10, bottom: H, sway: 16 }, (x, y, i, s) => {
      c.save(); c.translate(x, y); c.rotate(Math.sin(s * 2 + i) * 1.2); c.fillStyle = ['#e76f51', '#f4a261', '#e9c46a', '#d62828'][i % 4];
      c.beginPath(); c.moveTo(0, -6); c.quadraticCurveTo(6, 0, 0, 6); c.quadraticCurveTo(-6, 0, 0, -6); c.fill(); c.restore();
    });
  },
  // 9 ดวงจันทร์
  (c, W, H, GY, t, w) => {
    sky(c, W, H, [[0, '#020617'], [1, '#0f172a']]);
    for (let i = 0; i < 90; i++) circle(c, rnd(i, 1) * W, rnd(i, 2) * (GY - 20), rnd(i, 3) * 1.5 + 0.3, `rgba(255,255,255,${0.4 + 0.5 * Math.abs(Math.sin(t / 900 + i))})`);
    circle(c, 820, 110, 46, '#2563eb'); c.fillStyle = '#22c55e'; c.beginPath(); c.ellipse(808, 98, 18, 12, 0.5, 0, 7); c.ellipse(838, 124, 12, 9, -0.3, 0, 7); c.fill(); circle(c, 820, 110, 52, 'rgba(96,165,250,.18)');
    const ph = wrap(t, 4200) / 1200; if (ph < 1) { const sx = 120 + ph * 420, sy = 40 + ph * 120; c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx - 60, sy - 18); c.stroke(); }
    ground(c, W, H, GY, '#9ca3af', '#6b7280'); [[120, 14], [330, 9], [640, 18], [860, 11]].forEach(([x, r]) => { c.fillStyle = '#4b5563'; c.beginPath(); c.ellipse(x, GY + 26, r * 2, r * 0.6, 0, 0, 7); c.fill(); });
    wall(c, GY, 'moonrock');
    drift(c, W, H, t, w, 12, { base: 0, k: 10, top: GY - 60, bottom: GY - 4 }, (x, y, i) => circle(c, x, y, 1.4, 'rgba(229,231,235,.5)'));
  },
];

export function drawScene(ctx, theme, t, wind, W, H, GY, field) {
  WF = field && field.w !== 1000 ? field : null;
  (SCENES[((Number(theme) % 10) + 10) % 10] || SCENES[0])(ctx, W, H, GY, t, Number(wind) || 0);
}
// สีตัวหนังสือบนฉาก (ฉากมืด = ขาว)
export const darkScene = (theme) => [3, 5, 6, 9].includes(Number(theme));
