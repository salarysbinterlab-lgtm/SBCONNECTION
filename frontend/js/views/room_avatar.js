// js/views/room_avatar.js — 🚪 My Room Detail Pack: Deep-Detail Layered 2.5D Avatar Engine & Avatar Studio
//   · ร่าง 🐰 น้องกระต่าย SB (สีขน 8 · สีผ้าพันคอ · ใส่หมวก/แว่น/เครื่องประดับ/ของหลังได้)
//   · ร่าง 🧑 ตัวละครคน (ชาย/หญิง/อิสระ · รูปร่าง 3 แบบ · ความสูง 3 ระดับ · สีผิว 8)
//   · ใบหน้า: ตา 11 แบบ + สีตา 8 · คิ้ว 5 · ปาก 7 · แก้มแดง · กระพริบตาอัตโนมัติ
//   · ผม 14 ทรง + 12 สี · เสื้อ 14 แบบ + 14 สี · กางเกง/กระโปรง 7 + สี · รองเท้า 7 + สี
//   · หมวก 14 · แว่น 6 · เครื่องประดับคอ 7 · ของสะพายหลัง 6 (ปีกขยับได้)
//   · บุคลิกภาพ 12 แบบ: ท่าทาง idle ต่างกัน + ออร่าใต้เท้า + เอฟเฟกต์ลอยรอบตัว
//   · #0273: ตู้เสื้อผ้าแสดงพรีวิว 3D หมุนได้ (core/room_char3d.js) สลับกลับ 2D ได้
import { rpc } from '../core/api.js';
import { L, esc, modal, report } from '../core/ui.js';

const SKINS = ['#fde7d6', '#fde2c8', '#f5cba7', '#eab98f', '#e0ac69', '#c68642', '#a0663a', '#8d5524'];
const FUR_COLORS = ['#ffffff', '#fef3c7', '#fde68a', '#fbcfe8', '#e7e5e4', '#d6d3d1', '#a8a29e', '#57534e'];
const HAIR_COLORS = ['#1e1b18', '#3f2a1e', '#5c3a21', '#8b5a2b', '#b45309', '#f59e0b', '#fde68a', '#e5e7eb', '#be123c', '#f472b6', '#0f766e', '#6d28d9'];
const CLOTH_COLORS = ['#14b8a6', '#0f766e', '#3b82f6', '#1e3a8a', '#ec4899', '#f9a8d4', '#f59e0b', '#fde047', '#8b5cf6', '#ef4444', '#22c55e', '#1e293b', '#78350f', '#f8fafc'];
const EYE_COLORS = ['#0f172a', '#5c3a21', '#1d4ed8', '#047857', '#7c3aed', '#be123c', '#0891b2', '#a16207'];
const EYES = [['round', '⚫ กลมโต'], ['sparkle', '✨ ประกาย'], ['big', '👀 ตาโตแบ๊ว'], ['happy', '😊 ยิ้มตาปิด'], ['wink', '😉 ขยิบตา'], ['sleepy', '😪 ง่วงๆ'], ['cat', '🐱 ตาแมว'], ['star', '⭐ ตาดาว'], ['heart', '💗 ตาหัวใจ'], ['dot', '• ตาจุด'], ['cool', '😎 ตาแว่นดำ'],
  ['almond', '🌰 อัลมอนด์'], ['sharp', '🗡️ คมเฉี่ยว'], ['droopy', '🥺 ตาตก'], ['anime', '🌟 อนิเมะ'], ['closed', '😌 หลับตา'], ['glow', '💠 ตาเรืองแสง'], ['sleepy2', '😑 ตาปรือ'], ['teary', '🥹 ตาซึ้ง'], ['button', '🔘 ตากระดุม'], ['spiral', '😵‍💫 ตาก้นหอย']];
const BROWS = [['none', 'ไม่มี'], ['soft', 'โค้งนุ่ม'], ['thick', 'หนาเข้ม'], ['angry', 'มุ่งมั่น'], ['worried', 'กังวล'], ['thin', 'บางเรียว'], ['arched', 'โก่งสวย'], ['straight', 'ตรงเข้ม']];
const MOUTHS = [['smile', '🙂 ยิ้ม'], ['grin', '😁 ยิ้มกว้าง'], ['cat', '🐱 ปากแมว'], ['o', '😮 อ้าปาก'], ['tongue', '😛 แลบลิ้น'], ['smirk', '😏 มุมปาก'], ['flat', '😐 นิ่ง'], ['pout', '😗 ปากจู๋'], ['laugh', '😆 หัวเราะ'], ['kiss', '😘 จุ๊บ'], ['teeth', '😬 ยิ้มเห็นฟัน']];
// #0282 (Pack D · D2–D3): ปั้นหุ่น + หน้า/แต่งหน้า (ฟรี · เก็บใน av.extra)
const BODY_SLIDERS = [['height', 'ความสูง'], ['bust', 'หน้าอก'], ['waist', 'เอว (คอด ↔ หนา)'], ['hips', 'สะโพก'], ['shoulders', 'ไหล่'], ['muscle', 'กล้ามเนื้อ / แขน'], ['legs', 'ความยาวขา'], ['head', 'ขนาดศีรษะ']];
const FACE_SHAPES = [['', '🙂 มาตรฐาน'], ['oval', '🥚 ไข่'], ['round', '🍡 กลม'], ['square', '⬜ เหลี่ยม'], ['v', '🔻 V-shape'], ['heart', '💗 หัวใจ']];
const NOSES = [['', 'ไม่มี'], ['small', 'เล็ก'], ['button', 'ปุ่มน่ารัก'], ['round', 'กลม'], ['long', 'โด่งยาว'], ['pointy', 'แหลม']];
const EARS = [['', 'ปกติ'], ['small', 'เล็ก'], ['elf', '🧝 เอลฟ์']];
const BEARDS = [['', 'ไม่มี'], ['stubble', 'ไรหนวด'], ['mustache', 'หนวด'], ['goatee', 'แพะ'], ['chin', 'เคราคาง'], ['full', 'เต็มหน้า']];
const LIP_COLORS = ['', '#e11d48', '#be185d', '#f472b6', '#fb7185', '#9f1239', '#c2410c', '#a855f7', '#7f1d1d'];
const SHADOW_COLORS = ['', '#f9a8d4', '#c084fc', '#93c5fd', '#86efac', '#fdba74', '#fde68a', '#a8a29e', '#1f2937'];
const BLUSH_COLORS = ['', '#fda4af', '#fb7185', '#fdba74', '#f0abfc', '#fca5a5'];
const BUILDS = [['slim', 'ผอมเพรียว'], ['normal', 'สมส่วน'], ['chubby', 'จ้ำม่ำ']];
const BUILD_W = { slim: 0.86, normal: 1, chubby: 1.2 };
const HEIGHTS = [[0.88, 'เตี้ย'], [1.0, 'ปกติ'], [1.12, 'สูง']];

export const VIBES = {
  vibe_cheerful:  { ic: '✨', anim: 'bounce',  fx: ['✨', '⭐'],  aura: null },
  vibe_cool:      { ic: '😎', anim: 'sway',    fx: ['❄️'],       aura: null },
  vibe_shy:       { ic: '☺️', anim: 'shy',     fx: ['💦'],       aura: null, blush: true },
  vibe_chill:     { ic: '🍃', anim: 'breathe', fx: ['🍃', '🌿'],  aura: null },
  vibe_sleepy:    { ic: '💤', anim: 'nod',     fx: ['💤'],       aura: null },
  vibe_energetic: { ic: '⚡', anim: 'hyper',   fx: ['⚡', '💥'],  aura: '#facc15' },
  vibe_nerd:      { ic: '💡', anim: 'idle',    fx: ['💡', '📐'],  aura: null },
  vibe_artsy:     { ic: '🎵', anim: 'sway',    fx: ['🎵', '🎶'],  aura: null },
  vibe_lovely:    { ic: '💗', anim: 'bounce',  fx: ['💗', '💕'],  aura: '#f9a8d4' },
  vibe_spooky:    { ic: '👻', anim: 'float',   fx: ['👻', '🦇'],  aura: '#7c3aed' },
  vibe_boss:      { ic: '👑', anim: 'idle',    fx: ['👑', '💰'],  aura: '#fbbf24' },
  vibe_star:      { ic: '⭐', anim: 'float',   fx: ['⭐', '🌟', '✨'], aura: 'rainbow' },
};

const DEFAULT_AV = {
  mode: 'bunny', gender: 'neutral', build: 'normal', height_scale: 1.0,
  skin: '#fde2c8', eyes: 'round', eye_color: '#0f172a', brows: 'soft', mouth: 'smile', blush: true,
  hair: 'hair_short_neat', hair_color: '#3f2a1e', top: 'top_tee_basic', top_color: '#14b8a6',
  bottom: 'bottom_jeans', bottom_color: '#1e3a8a', shoes: 'shoes_sneaker', shoes_color: '#f8fafc',
  hat: '', glasses: '', acc: '', back: '', vibe: 'vibe_cheerful', fur_color: '#ffffff', scarf_color: '#14b8a6',
};

// ── Helpers วาดรูปทรง ─────────────────────────────────────────────────────────────
function heart(c, x, y, s, col) {
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x, y + s * 0.35);
  c.bezierCurveTo(x - s, y - s * 0.4, x - s * 0.4, y - s * 1.05, x, y - s * 0.4);
  c.bezierCurveTo(x + s * 0.4, y - s * 1.05, x + s, y - s * 0.4, x, y + s * 0.35);
  c.fill();
}
function star(c, x, y, r, col) {
  c.fillStyle = col;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath(); c.fill();
}
function shade(hex, amt) {
  const n = parseInt(String(hex || '#888888').slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

// ── ใบหน้า: ตา · คิ้ว · ปาก · แก้ม ─────────────────────────────────────────────────
function drawEyes(c, style, col, cy, dx, r, t) {
  const pts = [[-dx, cy], [dx, cy]];
  const blink = (t % 4300) < 130;
  c.save();
  c.lineCap = 'round';
  if (blink && !['happy', 'sleepy', 'heart', 'star', 'cool'].includes(style)) {
    c.strokeStyle = col; c.lineWidth = 1.5;
    pts.forEach(([x, y]) => { c.beginPath(); c.moveTo(x - r, y); c.lineTo(x + r, y); c.stroke(); });
    c.restore(); return;
  }
  if (style === 'cool') {
    c.fillStyle = '#0f172a';
    c.beginPath(); c.roundRect(-dx - r * 1.9, cy - r * 1.2, r * 3.8, r * 2.4, 1.5); c.fill();
    c.beginPath(); c.roundRect(dx - r * 1.9, cy - r * 1.2, r * 3.8, r * 2.4, 1.5); c.fill();
    c.fillRect(-dx + r * 1.8, cy - 0.6, (dx - r * 1.8) * 2, 1.2);
    c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(-dx - r * 1.3, cy - r * 0.8, r * 1.2, 0.9);
    c.restore(); return;
  }
  pts.forEach(([x, y], i) => {
    const st = style === 'wink' && i === 1 ? 'happy' : style;
    c.fillStyle = col; c.strokeStyle = col;
    if (st === 'happy') {
      c.lineWidth = 1.6;
      c.beginPath(); c.arc(x, y + r * 0.6, r * 1.05, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
    } else if (st === 'sleepy') {
      c.lineWidth = 1.6;
      c.beginPath(); c.arc(x, y - r * 0.3, r * 1.05, Math.PI * 0.15, Math.PI * 0.85); c.stroke();
    } else if (st === 'cat') {
      c.fillStyle = '#fef9c3';
      c.beginPath(); c.ellipse(x, y, r * 1.25, r * 1.1, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = col;
      c.beginPath(); c.ellipse(x, y, r * 0.38, r * 1.05, 0, 0, Math.PI * 2); c.fill();
    } else if (st === 'star') {
      star(c, x, y, r * 1.55, '#facc15');
      c.strokeStyle = col; c.lineWidth = 0.6; c.stroke();
    } else if (st === 'heart') {
      heart(c, x, y + r * 0.3, r * 1.45, '#f43f5e');
    } else if (st === 'big') {
      c.fillStyle = '#ffffff';
      c.beginPath(); c.ellipse(x, y, r * 1.5, r * 1.7, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = col;
      c.beginPath(); c.ellipse(x, y + r * 0.15, r * 1.15, r * 1.35, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(x + r * 0.45, y - r * 0.45, r * 0.5, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(x - r * 0.4, y + r * 0.5, r * 0.25, 0, Math.PI * 2); c.fill();
    } else if (st === 'dot') {
      c.beginPath(); c.arc(x, y, r * 0.65, 0, Math.PI * 2); c.fill();
    } else {
      c.beginPath(); c.arc(x, y, r * (st === 'sparkle' ? 1.15 : 1), 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(x + r * 0.35, y - r * 0.4, r * 0.42, 0, Math.PI * 2); c.fill();
      if (st === 'sparkle') {
        c.beginPath(); c.arc(x - r * 0.35, y + r * 0.35, r * 0.22, 0, Math.PI * 2); c.fill();
        star(c, x + r * 1.5, y - r * 1.3, r * 0.6, 'rgba(250,204,21,.95)');
      }
    }
  });
  c.restore();
}

function drawBrows(c, style, col, cy, dx) {
  if (!style || style === 'none') return;
  c.save(); c.strokeStyle = col; c.lineCap = 'round';
  c.lineWidth = style === 'thick' ? 2.2 : 1.3;
  [[-1, -dx], [1, dx]].forEach(([sg, x]) => {
    c.beginPath();
    if (style === 'angry') { c.moveTo(x - 2.4 * sg, cy - 1.2); c.lineTo(x + 2.2 * sg, cy + 0.6); }
    else if (style === 'worried') { c.moveTo(x - 2.4 * sg, cy + 0.6); c.lineTo(x + 2.2 * sg, cy - 1.2); }
    else { c.arc(x, cy + 1.6, 2.6, Math.PI * 1.2, Math.PI * 1.8); }
    c.stroke();
  });
  c.restore();
}

function drawMouth(c, style, cy, isBunny) {
  const col = isBunny ? '#9f1239' : '#7c2d12';
  c.save(); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.3; c.lineCap = 'round';
  if (style === 'grin') {
    c.fillStyle = '#7f1d1d';
    c.beginPath(); c.arc(0, cy - 0.6, 2.8, 0, Math.PI); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.fillRect(-2.1, cy - 0.6, 4.2, 1);
  } else if (style === 'cat') {
    c.beginPath(); c.arc(-1.4, cy - 0.3, 1.4, 0.1, Math.PI - 0.1); c.stroke();
    c.beginPath(); c.arc(1.4, cy - 0.3, 1.4, 0.1, Math.PI - 0.1); c.stroke();
  } else if (style === 'o') {
    c.fillStyle = '#7f1d1d';
    c.beginPath(); c.ellipse(0, cy + 0.4, 1.4, 1.8, 0, 0, Math.PI * 2); c.fill();
  } else if (style === 'tongue') {
    c.beginPath(); c.arc(0, cy - 0.6, 2.4, 0.15, Math.PI - 0.15); c.stroke();
    c.fillStyle = '#fb7185';
    c.beginPath(); c.ellipse(0.8, cy + 1.3, 1.2, 1.5, 0, 0, Math.PI * 2); c.fill();
  } else if (style === 'smirk') {
    c.beginPath(); c.moveTo(-1.8, cy + 0.3); c.quadraticCurveTo(0.6, cy + 1.4, 2.4, cy - 0.8); c.stroke();
  } else if (style === 'flat') {
    c.beginPath(); c.moveTo(-1.8, cy + 0.4); c.lineTo(1.8, cy + 0.4); c.stroke();
  } else {
    c.beginPath(); c.arc(0, cy - 0.8, 2.4, 0.15, Math.PI - 0.15); c.stroke();
  }
  c.restore();
}

function drawBlush(c, cy, dx) {
  c.fillStyle = 'rgba(251, 113, 133, .5)';
  c.beginPath(); c.ellipse(-dx, cy, 2.6, 1.4, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(dx, cy, 2.6, 1.4, 0, 0, Math.PI * 2); c.fill();
}

function drawFace(c, av, cy, dx, r, isBunny, t, vibe) {
  const eyes = av.eyes || ({ wink: 'wink', cool: 'cool', cozy: 'happy' }[av.face] || 'round');
  drawBrows(c, av.brows, isBunny ? '#94a3b8' : shade(av.hair_color || '#3f2a1e', -10), cy - 4.3, dx);
  drawEyes(c, eyes, av.eye_color || '#0f172a', cy, dx, r, t);
  if (av.blush !== false || vibe?.blush) drawBlush(c, cy + 3.2, dx + (isBunny ? 4 : 3));
  if (isBunny) {
    c.fillStyle = '#fb7185';
    c.beginPath(); c.ellipse(0, cy + 2, 1.5, 1, 0, 0, Math.PI * 2); c.fill();
  }
  drawMouth(c, av.mouth || 'smile', cy + (isBunny ? 4.4 : 3.8), isBunny);
}

// ── เครื่องประดับ: แว่น · หมวก · คอ · หลัง ──────────────────────────────────────────
function drawGlasses(c, code, cy, dx) {
  if (!code) return;
  c.save(); c.lineWidth = 1.2;
  if (code === 'glasses_round' || code === 'glasses_monocle') {
    c.strokeStyle = code === 'glasses_monocle' ? '#ca8a04' : '#78350f';
    const list = code === 'glasses_monocle' ? [dx] : [-dx, dx];
    list.forEach((x) => { c.fillStyle = 'rgba(186,230,253,.28)'; c.beginPath(); c.arc(x, cy, 3.3, 0, Math.PI * 2); c.fill(); c.stroke(); });
    if (code === 'glasses_monocle') { c.beginPath(); c.moveTo(dx + 2.2, cy + 2.4); c.quadraticCurveTo(dx + 4, cy + 8, dx + 1, cy + 12); c.stroke(); }
    else { c.beginPath(); c.moveTo(-dx + 3.3, cy); c.lineTo(dx - 3.3, cy); c.stroke(); }
  } else if (code === 'glasses_square') {
    c.strokeStyle = '#0f172a'; c.lineWidth = 1.5;
    [-dx, dx].forEach((x) => { c.fillStyle = 'rgba(186,230,253,.25)'; c.beginPath(); c.roundRect(x - 3.6, cy - 2.6, 7.2, 5.2, 1); c.fill(); c.stroke(); });
    c.beginPath(); c.moveTo(-dx + 3.6, cy - 0.5); c.lineTo(dx - 3.6, cy - 0.5); c.stroke();
  } else if (code === 'glasses_sun') {
    c.fillStyle = '#0f172a';
    [-dx, dx].forEach((x) => { c.beginPath(); c.roundRect(x - 3.8, cy - 2.4, 7.6, 5, 2.4); c.fill(); });
    c.fillRect(-dx + 3.5, cy - 1, (dx - 3.5) * 2, 1.4);
    c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(-dx - 2.6, cy - 1.4, 2.4, 0.9); c.fillRect(dx - 2.6, cy - 1.4, 2.4, 0.9);
  } else if (code === 'glasses_heart') {
    [-dx, dx].forEach((x) => heart(c, x, cy + 1.3, 4.2, 'rgba(244,63,94,.85)'));
    c.strokeStyle = '#be123c'; c.beginPath(); c.moveTo(-dx + 3, cy - 0.4); c.lineTo(dx - 3, cy - 0.4); c.stroke();
  } else if (code === 'glasses_star') {
    [-dx, dx].forEach((x) => star(c, x, cy, 4.6, 'rgba(250,204,21,.92)'));
    c.strokeStyle = '#a16207'; c.beginPath(); c.moveTo(-dx + 3, cy); c.lineTo(dx - 3, cy); c.stroke();
  }
  c.restore();
}

function drawHat(c, code, headY, t) {
  if (!code) return;
  const top = headY - 11;
  c.save(); c.lineWidth = 1.2;
  switch (code) {
    case 'hat_bunny_ears':
      c.fillStyle = '#ffffff'; c.strokeStyle = '#cbd5e1';
      c.beginPath(); c.ellipse(-6, headY - 14, 3.6, 9, -0.15, 0, Math.PI * 2); c.fill(); c.stroke();
      c.beginPath(); c.ellipse(6, headY - 14, 3.6, 9, 0.15, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = '#fda4af';
      c.beginPath(); c.ellipse(-6, headY - 13.5, 1.7, 5.5, -0.15, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(6, headY - 13.5, 1.7, 5.5, 0.15, 0, Math.PI * 2); c.fill();
      break;
    case 'hat_headset':
      c.strokeStyle = '#1e293b'; c.lineWidth = 3.2;
      c.beginPath(); c.arc(0, headY - 1, 13.5, Math.PI, 0); c.stroke();
      c.fillStyle = '#06b6d4';
      c.beginPath(); c.roundRect(-16, headY - 4, 4.5, 9, 2); c.fill();
      c.beginPath(); c.roundRect(11.5, headY - 4, 4.5, 9, 2); c.fill();
      break;
    case 'hat_crown_gold':
      c.fillStyle = '#facc15'; c.strokeStyle = '#a16207';
      c.beginPath();
      c.moveTo(-9, top + 2); c.lineTo(-10, top - 7); c.lineTo(-4, top - 2); c.lineTo(0, top - 9);
      c.lineTo(4, top - 2); c.lineTo(10, top - 7); c.lineTo(9, top + 2); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#ef4444'; c.beginPath(); c.arc(0, top - 1, 1.5, 0, Math.PI * 2); c.fill();
      break;
    case 'hat_straw':
      c.fillStyle = '#fde047'; c.strokeStyle = '#ca8a04';
      c.beginPath(); c.ellipse(0, top + 2, 17, 4.5, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.beginPath(); c.arc(0, top + 1, 9.5, Math.PI, 0); c.fill(); c.stroke();
      c.fillStyle = '#dc2626'; c.fillRect(-9, top - 1, 18, 2.5);
      break;
    case 'hat_cap':
      c.fillStyle = '#ef4444';
      c.beginPath(); c.arc(0, top + 3, 11, Math.PI, 0); c.fill();
      c.fillStyle = '#b91c1c'; c.beginPath(); c.ellipse(7, top + 3, 9, 2.6, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(-1, top - 2, 2.2, 0, Math.PI * 2); c.fill();
      break;
    case 'hat_beanie':
      c.fillStyle = '#8b5cf6';
      c.beginPath(); c.arc(0, top + 4, 11.8, Math.PI, 0); c.fill();
      c.fillStyle = '#6d28d9'; c.fillRect(-12, top + 1.5, 24, 4.5);
      c.strokeStyle = 'rgba(255,255,255,.25)';
      for (let i = -9; i <= 9; i += 3) { c.beginPath(); c.moveTo(i, top + 1.5); c.lineTo(i, top + 6); c.stroke(); }
      c.fillStyle = '#f8fafc'; c.beginPath(); c.arc(0, top - 8.5, 3.6, 0, Math.PI * 2); c.fill();
      break;
    case 'hat_beret':
      c.fillStyle = '#be123c';
      c.beginPath(); c.ellipse(-2, top + 1, 13, 5.5, -0.18, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#9f1239'; c.fillRect(-1, top - 6, 2, 3);
      break;
    case 'hat_party':
      c.fillStyle = '#22d3ee';
      c.beginPath(); c.moveTo(-7, top + 3); c.lineTo(0, top - 17); c.lineTo(7, top + 3); c.closePath(); c.fill();
      c.fillStyle = '#f472b6'; c.beginPath(); c.moveTo(-4.5, top - 4); c.lineTo(4.5, top - 4); c.lineTo(3, top - 8); c.lineTo(-3, top - 8); c.closePath(); c.fill();
      c.fillStyle = '#facc15'; c.beginPath(); c.arc(0, top - 17.5, 2.6, 0, Math.PI * 2); c.fill();
      break;
    case 'hat_chef':
      c.fillStyle = '#f8fafc'; c.strokeStyle = '#cbd5e1';
      c.beginPath(); c.roundRect(-8.5, top - 6, 17, 9, 2); c.fill(); c.stroke();
      [-6, 0, 6].forEach((x) => { c.beginPath(); c.arc(x, top - 9, 5.5, 0, Math.PI * 2); c.fill(); c.stroke(); });
      break;
    case 'hat_flower_crown':
      ['#f472b6', '#facc15', '#a78bfa', '#fb7185', '#34d399', '#60a5fa'].forEach((col, i) => {
        const a = Math.PI + (i / 5) * Math.PI;
        const x = Math.cos(a) * 11, y = top + 4 + Math.sin(a) * 4;
        c.fillStyle = col; c.beginPath(); c.arc(x, y, 2.8, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#fef9c3'; c.beginPath(); c.arc(x, y, 1, 0, Math.PI * 2); c.fill();
      });
      break;
    case 'hat_cat_ears':
      [[-1, -8], [1, 8]].forEach(([sg, x]) => {
        c.fillStyle = '#1e293b';
        c.beginPath(); c.moveTo(x - 4.5 * sg, top + 4); c.lineTo(x + 0.5 * sg, top - 8); c.lineTo(x + 4.5 * sg, top + 3); c.closePath(); c.fill();
        c.fillStyle = '#f9a8d4';
        c.beginPath(); c.moveTo(x - 2.4 * sg, top + 2.6); c.lineTo(x + 0.4 * sg, top - 4.5); c.lineTo(x + 2.6 * sg, top + 2.2); c.closePath(); c.fill();
      });
      break;
    case 'hat_santa':
      c.fillStyle = '#dc2626';
      c.beginPath(); c.moveTo(-11, top + 3); c.quadraticCurveTo(0, top - 18, 13, top - 6); c.lineTo(10, top + 3); c.closePath(); c.fill();
      c.fillStyle = '#f8fafc'; c.beginPath(); c.roundRect(-12, top + 1, 24, 5, 2.5); c.fill();
      c.beginPath(); c.arc(13.5, top - 6, 3.2, 0, Math.PI * 2); c.fill();
      break;
    case 'hat_witch':
      c.fillStyle = '#4c1d95';
      c.beginPath(); c.ellipse(0, top + 3, 16, 3.8, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.moveTo(-8, top + 2); c.quadraticCurveTo(-2, top - 14, 6, top - 20); c.quadraticCurveTo(4, top - 8, 8, top + 2); c.closePath(); c.fill();
      c.fillStyle = '#f59e0b'; c.fillRect(-8, top - 1, 16, 2.6);
      star(c, 5, top - 9, 2, '#fde047');
      break;
    case 'hat_halo': {
      const fl = Math.sin(t / 380) * 1.4;
      c.strokeStyle = '#fde047'; c.lineWidth = 2.4;
      c.shadowColor = '#fde047'; c.shadowBlur = 8;
      c.beginPath(); c.ellipse(0, top - 6 + fl, 9, 2.6, 0, 0, Math.PI * 2); c.stroke();
      break;
    }
    default: break;
  }
  c.restore();
}

function drawNeckAcc(c, code, y, w, fallbackScarf) {
  const cd = code || (fallbackScarf ? 'acc_scarf_mint' : '');
  if (!cd) return;
  c.save();
  if (cd === 'acc_scarf_mint' || cd === 'acc_scarf_red') {
    const col = cd === 'acc_scarf_red' ? '#dc2626' : (fallbackScarf || '#14b8a6');
    c.fillStyle = col;
    c.beginPath(); c.ellipse(0, y, w * 0.52, 3.6, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = shade(col, -30);
    c.beginPath(); c.moveTo(3.5, y + 1); c.lineTo(8.5, y + 8.5); c.lineTo(2.5, y + 7.5); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(-w * 0.4, y - 1.4, w * 0.8, 0.9);
  } else if (cd === 'acc_bowtie') {
    c.fillStyle = '#be123c';
    c.beginPath(); c.moveTo(0, y); c.lineTo(-5, y - 3); c.lineTo(-5, y + 3); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(0, y); c.lineTo(5, y - 3); c.lineTo(5, y + 3); c.closePath(); c.fill();
    c.fillStyle = '#881337'; c.beginPath(); c.arc(0, y, 1.5, 0, Math.PI * 2); c.fill();
  } else if (cd === 'acc_tie') {
    c.fillStyle = '#1d4ed8';
    c.beginPath(); c.moveTo(-1.8, y); c.lineTo(1.8, y); c.lineTo(2.6, y + 9); c.lineTo(0, y + 12); c.lineTo(-2.6, y + 9); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(-1.6, y + 3, 3.2, 0.8); c.fillRect(-2, y + 6, 4, 0.8);
  } else if (cd === 'acc_bell') {
    c.fillStyle = '#dc2626'; c.beginPath(); c.roundRect(-w * 0.45, y - 1.6, w * 0.9, 3.2, 1.6); c.fill();
    c.fillStyle = '#fbbf24'; c.beginPath(); c.arc(0, y + 3, 2.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#78350f'; c.fillRect(-0.4, y + 3.6, 0.8, 1.6);
  } else if (cd === 'acc_lei') {
    ['#f472b6', '#facc15', '#fb923c', '#a78bfa', '#f472b6', '#34d399', '#facc15'].forEach((col, i) => {
      const a = Math.PI * 0.1 + (i / 6) * Math.PI * 0.8;
      c.fillStyle = col; c.beginPath(); c.arc(Math.cos(a) * w * 0.48 * -1 + 0, y + Math.sin(a) * 4.5, 2.1, 0, Math.PI * 2); c.fill();
    });
  } else if (cd === 'acc_necklace') {
    c.strokeStyle = '#fbbf24'; c.lineWidth = 0.9;
    c.beginPath(); c.arc(0, y - 2, 5.5, 0.25, Math.PI - 0.25); c.stroke();
    c.fillStyle = '#7dd3fc'; c.beginPath(); c.moveTo(0, y + 2.5); c.lineTo(-1.8, y + 4.5); c.lineTo(0, y + 7); c.lineTo(1.8, y + 4.5); c.closePath(); c.fill();
  }
  c.restore();
}

function drawBack(c, code, cy, t, bw) {
  if (!code) return;
  const flap = Math.sin(t / 260) * 0.14;
  c.save();
  if (code === 'back_angel' || code === 'back_bat' || code === 'back_fairy') {
    [-1, 1].forEach((sg) => {
      c.save(); c.translate(sg * bw * 0.35, cy - 2); c.rotate(sg * (0.25 + flap)); c.scale(sg, 1);
      if (code === 'back_angel') {
        c.fillStyle = '#ffffff'; c.strokeStyle = '#cbd5e1'; c.lineWidth = 0.9;
        for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(7 + i * 2, -2 + i * 3, 9 - i * 1.4, 3.6, -0.55, 0, Math.PI * 2); c.fill(); c.stroke(); }
      } else if (code === 'back_bat') {
        c.fillStyle = '#3b0764';
        c.beginPath(); c.moveTo(0, 0); c.lineTo(16, -10); c.lineTo(15, -2); c.lineTo(19, 2); c.lineTo(12, 3); c.lineTo(13, 8); c.lineTo(5, 5); c.closePath(); c.fill();
        c.strokeStyle = '#7c3aed'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(0, 0); c.lineTo(16, -10); c.stroke();
      } else {
        const g = c.createLinearGradient(0, -10, 16, 10);
        g.addColorStop(0, 'rgba(244,114,182,.65)'); g.addColorStop(0.5, 'rgba(167,139,250,.6)'); g.addColorStop(1, 'rgba(45,212,191,.65)');
        c.fillStyle = g; c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 0.8;
        c.beginPath(); c.ellipse(9, -6, 10, 5.5, -0.6, 0, Math.PI * 2); c.fill(); c.stroke();
        c.beginPath(); c.ellipse(7, 4, 7, 4, 0.5, 0, Math.PI * 2); c.fill(); c.stroke();
      }
      c.restore();
    });
  } else if (code === 'back_cape') {
    const sw = Math.sin(t / 340) * 2;
    c.fillStyle = '#dc2626';
    c.beginPath(); c.moveTo(-bw * 0.5, cy - 6); c.lineTo(bw * 0.5, cy - 6); c.lineTo(bw * 0.7 + sw, cy + 18); c.quadraticCurveTo(0, cy + 22, -bw * 0.7 + sw, cy + 18); c.closePath(); c.fill();
    c.fillStyle = '#991b1b'; c.fillRect(-bw * 0.5, cy - 7, bw, 2.4);
  } else if (code === 'back_backpack') {
    c.fillStyle = '#0f766e'; c.beginPath(); c.roundRect(-bw * 0.45 - 3, cy - 6, bw * 0.9 + 6, 14, 4); c.fill();
    c.fillStyle = '#14b8a6'; c.beginPath(); c.roundRect(-bw * 0.32, cy + 1, bw * 0.64, 6, 2); c.fill();
    c.fillStyle = '#fde047'; c.font = 'bold 4px sans-serif'; c.textAlign = 'center'; c.fillText('SB', 0, cy + 5.6);
  } else if (code === 'back_guitar') {
    c.save(); c.translate(0, cy); c.rotate(0.7);
    c.fillStyle = '#b45309'; c.beginPath(); c.ellipse(0, 6, 6, 7.5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#451a03'; c.beginPath(); c.arc(0, 5, 2, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#78350f'; c.fillRect(-1.2, -16, 2.4, 16);
    c.restore();
  }
  c.restore();
}

// ── ผม 14 ทรง (ด้านหลัง + ด้านหน้า) ────────────────────────────────────────────────
function drawHairBack(c, code, col) {
  c.save(); c.fillStyle = col;
  switch (code) {
    case 'hair_long_wave':
      c.beginPath(); c.roundRect(-13, -38, 26, 27, 10); c.fill();
      [-10, -4, 2, 8].forEach((x) => { c.beginPath(); c.arc(x + 1.5, -11.5, 3.4, 0, Math.PI * 2); c.fill(); });
      break;
    case 'hair_long_straight':
      c.beginPath(); c.roundRect(-12.6, -38, 25.2, 30, 6); c.fill();
      break;
    case 'hair_twintail':
      c.beginPath(); c.ellipse(-14, -24, 5, 11.5, 0.18, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(14, -24, 5, 11.5, -0.18, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#f472b6'; c.beginPath(); c.arc(-12, -34, 2.2, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(12, -34, 2.2, 0, Math.PI * 2); c.fill();
      break;
    case 'hair_ponytail':
      c.beginPath(); c.ellipse(11, -27, 4.6, 11, -0.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#14b8a6'; c.beginPath(); c.arc(8.5, -36, 2, 0, Math.PI * 2); c.fill();
      break;
    case 'hair_braid':
      for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(9 + i * 0.6, -30 + i * 4.3, 3.2, 2.6, 0.3, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = '#f9a8d4'; c.beginPath(); c.arc(12, -9, 1.8, 0, Math.PI * 2); c.fill();
      break;
    case 'hair_wolf':
      c.beginPath(); c.roundRect(-13.5, -39, 27, 22, 7); c.fill();
      [-11, -5, 1, 7].forEach((x) => { c.beginPath(); c.moveTo(x, -18); c.lineTo(x + 3, -13); c.lineTo(x + 6, -18); c.fill(); });
      break;
    case 'hair_curly_afro':
      for (let a = 0; a < 12; a++) { const ang = (a / 12) * Math.PI * 2; c.beginPath(); c.arc(Math.cos(ang) * 11, -36 + Math.sin(ang) * 9, 6, 0, Math.PI * 2); c.fill(); }
      break;
    default: break;
  }
  c.restore();
}

function drawHairFront(c, code, col) {
  c.save(); c.fillStyle = col;
  const cap = () => {
    c.beginPath(); c.arc(0, -35.5, 12.2, Math.PI * 0.95, Math.PI * 0.05); c.fill();
    c.beginPath(); c.roundRect(-11.5, -42, 23, 7, 4); c.fill();
  };
  switch (code) {
    case 'hair_spiky_cool':
      c.beginPath();
      c.moveTo(-12, -35); c.lineTo(-9, -47); c.lineTo(-3, -42); c.lineTo(1, -49);
      c.lineTo(6, -42); c.lineTo(11, -46); c.lineTo(12, -35);
      c.arc(0, -35, 12, 0, Math.PI, true); c.closePath(); c.fill();
      break;
    case 'hair_bob_cute':
      c.beginPath(); c.arc(0, -35, 12.6, Math.PI * 0.92, Math.PI * 0.08); c.fill();
      c.fillRect(-12.5, -36, 4.5, 11); c.fillRect(8, -36, 4.5, 11);
      c.beginPath(); c.roundRect(-10, -40, 20, 5, 2); c.fill();
      break;
    case 'hair_mohawk':
      c.fillStyle = shade(col, 40); c.globalAlpha = 0.35;
      c.beginPath(); c.arc(0, -34, 11.8, Math.PI, 0); c.fill();
      c.globalAlpha = 1; c.fillStyle = col;
      c.beginPath(); c.moveTo(-3, -42); c.lineTo(-2, -52); c.lineTo(0, -48); c.lineTo(2, -53); c.lineTo(3, -42); c.closePath(); c.fill();
      break;
    case 'hair_side_swept':
      cap();
      c.beginPath(); c.moveTo(-12, -37); c.quadraticCurveTo(-2, -46, 12, -38); c.quadraticCurveTo(2, -36, -9, -31); c.closePath(); c.fill();
      break;
    case 'hair_pixie':
      c.beginPath(); c.arc(0, -35.5, 12.1, Math.PI * 0.98, Math.PI * 0.02); c.fill();
      [-8, -3, 2, 7].forEach((x) => { c.beginPath(); c.moveTo(x - 2.5, -39); c.lineTo(x, -34.5); c.lineTo(x + 2.5, -39); c.fill(); });
      break;
    case 'hair_bun_top':
      cap();
      c.beginPath(); c.arc(0, -48.5, 5.8, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#f472b6'; c.fillRect(-4, -44, 8, 1.8);
      break;
    case 'hair_curly_afro':
      for (let i = -3; i <= 3; i++) { c.beginPath(); c.arc(i * 3.6, -42 + Math.abs(i) * 0.9, 4.2, 0, Math.PI * 2); c.fill(); }
      break;
    case 'hair_wolf':
      cap();
      [-8, -3, 2, 7].forEach((x) => { c.beginPath(); c.moveTo(x - 3, -37); c.lineTo(x, -32.5); c.lineTo(x + 3, -37); c.fill(); });
      break;
    case 'hair_long_wave': case 'hair_long_straight': case 'hair_ponytail': case 'hair_braid': case 'hair_twintail':
      c.beginPath(); c.arc(0, -35.5, 12.2, Math.PI * 0.95, Math.PI * 0.05); c.fill();
      c.beginPath(); c.moveTo(-11.5, -38); c.quadraticCurveTo(-4, -44, 0, -40); c.quadraticCurveTo(4, -44, 11.5, -38); c.lineTo(11.5, -42); c.lineTo(-11.5, -42); c.closePath(); c.fill();
      break;
    default:
      cap();
  }
  // เงาเงาประกายผม
  c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 1.4;
  c.beginPath(); c.arc(-2, -38, 7, Math.PI * 1.1, Math.PI * 1.45); c.stroke();
  c.restore();
}

// ── ช่วงล่าง: ขา · กางเกง · กระโปรง · รองเท้า ─────────────────────────────────────────
function drawLower(c, av, skin, legOff, build) {
  const bot = av.bottom || 'bottom_jeans';
  const botCol = av.bottom_color || '#1e3a8a';
  const top = av.top || 'top_tee_basic';
  const topCol = av.top_color || '#14b8a6';
  const lw = 5.5 * Math.min(1.12, build);
  c.save();
  if (top === 'top_yukata') {
    c.fillStyle = topCol;
    c.beginPath(); c.moveTo(-8.5, -14); c.lineTo(8.5, -14); c.lineTo(9.5, -2); c.lineTo(-9.5, -2); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 0.9;
    c.beginPath(); c.moveTo(-3, -14); c.lineTo(2, -2); c.stroke();
    for (let i = 0; i < 4; i++) { c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.arc(-5 + i * 3.5, -9 + (i % 2) * 3, 1.1, 0, Math.PI * 2); c.fill(); }
  } else if (top === 'top_dress_pastel' || bot === 'bottom_skirt' || bot === 'bottom_long_skirt') {
    const col = top === 'top_dress_pastel' ? topCol : botCol;
    const yb = bot === 'bottom_long_skirt' ? -2 : -5;
    c.fillStyle = skin;
    if (yb === -5) { c.fillRect(-6.5, -6 + legOff * 0.4, 4.2, 5); c.fillRect(2.3, -6 - legOff * 0.4, 4.2, 5); }
    c.fillStyle = col;
    c.beginPath(); c.moveTo(-8, -14); c.lineTo(8, -14); c.lineTo(11.5, yb); c.lineTo(-11.5, yb); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.14)'; c.lineWidth = 0.8;
    [-5, 0, 5].forEach((x) => { c.beginPath(); c.moveTo(x * 0.7, -13); c.lineTo(x, yb); c.stroke(); });
    c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(-11, yb - 1.4, 22, 1.2);
  } else if (bot === 'bottom_shorts') {
    c.fillStyle = skin;
    c.fillRect(-6.5, -9 + legOff * 0.5, 4.5, 5.5); c.fillRect(2, -9 - legOff * 0.5, 4.5, 5.5);
    c.fillStyle = botCol; c.beginPath(); c.roundRect(-8, -15, 16, 7.5, 3); c.fill();
    c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(-0.4, -14, 0.8, 6);
  } else {
    c.fillStyle = botCol;
    c.fillRect(-7, -14 + legOff * 0.4, lw, 10);
    c.fillRect(7 - lw, -14 - legOff * 0.4, lw, 10);
    c.fillRect(-7, -15, 14, 3);
    if (bot === 'bottom_jeans') {
      c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 0.7;
      c.beginPath(); c.moveTo(-4.3, -12); c.lineTo(-4.3, -5); c.moveTo(4.3, -12); c.lineTo(4.3, -5); c.stroke();
      c.fillStyle = '#fbbf24'; c.fillRect(-0.5, -14.6, 1, 1);
    } else if (bot === 'bottom_cargo') {
      c.fillStyle = shade(botCol, -25); c.fillRect(-7.5, -10, 3, 3.5); c.fillRect(4.5, -10, 3, 3.5);
    } else if (bot === 'bottom_slacks') {
      c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 0.6;
      c.beginPath(); c.moveTo(-4.3, -13); c.lineTo(-4.3, -4); c.moveTo(4.3, -13); c.lineTo(4.3, -4); c.stroke();
      c.fillStyle = '#1e293b'; c.fillRect(-7, -15, 14, 1.4);
    } else if (bot === 'bottom_sweatpants') {
      c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(-7, -13, 0.9, 8); c.fillRect(6.1, -13, 0.9, 8);
      c.fillStyle = shade(botCol, -20); c.fillRect(-7, -6 + legOff * 0.4, lw, 1.8); c.fillRect(7 - lw, -6 - legOff * 0.4, lw, 1.8);
    }
  }
  // รองเท้า 7 แบบ
  const sh = av.shoes || 'shoes_sneaker';
  const shCol = av.shoes_color || '#f8fafc';
  [[-7.5, legOff], [1.5, -legOff]].forEach(([x, off]) => {
    const y = -5 + off;
    c.strokeStyle = 'rgba(15,23,42,.65)'; c.lineWidth = 0.9;
    if (sh === 'shoes_boots') {
      c.fillStyle = '#78350f'; c.beginPath(); c.roundRect(x - 0.2, y - 3.5, 6.4, 9, 2); c.fill(); c.stroke();
      c.fillStyle = '#a16207'; c.fillRect(x, y - 3.5, 6, 1.5);
    } else if (sh === 'shoes_sandals') {
      c.fillStyle = skin; c.beginPath(); c.roundRect(x, y, 6, 5, 2); c.fill();
      c.fillStyle = '#b45309'; c.fillRect(x, y + 4, 6.4, 1.6); c.fillRect(x + 1.5, y + 1, 3, 1.2);
    } else if (sh === 'shoes_heels') {
      c.fillStyle = '#e0f2fe'; c.beginPath(); c.moveTo(x, y + 1); c.lineTo(x + 6.5, y + 3); c.lineTo(x + 6.5, y + 5.5); c.lineTo(x, y + 5.5); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#7dd3fc'; c.fillRect(x + 0.3, y + 5.2, 1.3, 1.8);
    } else if (sh === 'shoes_bunny_slippers') {
      c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(x + 3, y + 3, 4.3, 3.2, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = '#fda4af'; c.beginPath(); c.ellipse(x + 1.6, y - 0.4, 0.9, 2.2, -0.2, 0, Math.PI * 2); c.fill(); c.beginPath(); c.ellipse(x + 4.2, y - 0.4, 0.9, 2.2, 0.2, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#0f172a'; c.fillRect(x + 2, y + 2.4, 0.8, 0.8); c.fillRect(x + 3.8, y + 2.4, 0.8, 0.8);
    } else if (sh === 'shoes_hightop') {
      c.fillStyle = shCol; c.beginPath(); c.roundRect(x - 0.2, y - 2, 6.6, 7.5, 2.5); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.fillRect(x - 0.2, y + 4, 6.6, 1.5); c.fillStyle = '#ef4444'; c.beginPath(); c.arc(x + 3, y + 0.5, 1, 0, Math.PI * 2); c.fill();
    } else if (sh === 'shoes_loafers') {
      c.fillStyle = '#451a03'; c.beginPath(); c.roundRect(x, y, 6.4, 5.5, 2.5); c.fill(); c.stroke();
      c.fillStyle = '#fbbf24'; c.fillRect(x + 1.8, y + 1.5, 2.6, 0.9);
    } else {
      c.fillStyle = shCol; c.beginPath(); c.roundRect(x, y, 6.2, 5.5, 2.5); c.fill(); c.stroke();
      c.fillStyle = shade(shCol === '#f8fafc' ? '#14b8a6' : shCol, -30); c.fillRect(x, y + 4.2, 6.2, 1.3);
      c.strokeStyle = 'rgba(15,23,42,.4)'; c.beginPath(); c.moveTo(x + 1.5, y + 1.5); c.lineTo(x + 4.5, y + 1.5); c.stroke();
    }
  });
  c.restore();
}

// ── ช่วงบน: แขน · เสื้อ 14 แบบ ───────────────────────────────────────────────────────
const LONG_SLEEVE = new Set(['top_lab_coat', 'top_hoodie_cozy', 'top_suit_exec', 'top_sweater_stripe', 'top_cardigan', 'top_yukata', 'top_chef']);
function drawUpper(c, av, skin, bw, walk, pose) {
  const top = av.top || 'top_tee_basic';
  const topCol = av.top_color || '#14b8a6';
  const base = top === 'top_lab_coat' || top === 'top_chef' || top === 'top_sailor' ? '#f8fafc'
    : top === 'top_suit_exec' ? '#1e293b'
    : top === 'top_overalls' ? '#f8fafc' : topCol;
  const armSw = pose === 'walk' ? Math.sin(walk * 10) * 2.6 : 0;
  c.save();
  // แขน 2 ข้าง (แขนยาว = แขนเสื้อ · มือ = สีผิว)
  [[-bw / 2 - 4, -armSw], [bw / 2, armSw]].forEach(([x, off]) => {
    c.fillStyle = top === 'top_tank' ? skin : LONG_SLEEVE.has(top) ? base : skin;
    c.beginPath(); c.roundRect(x, -23.5 + off, 4, 11, 2); c.fill();
    if (!LONG_SLEEVE.has(top) && top !== 'top_tank') { c.fillStyle = base; c.beginPath(); c.roundRect(x - 0.3, -24 + off, 4.6, 4.5, 2); c.fill(); }
    c.fillStyle = skin; c.beginPath(); c.arc(x + 2, -12.5 + off, 2.1, 0, Math.PI * 2); c.fill();
  });
  // ลำตัว
  c.fillStyle = base; c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 1;
  c.beginPath(); c.roundRect(-bw / 2, -25.5, bw, 13.5, 4); c.fill(); c.stroke();
  const hw = bw / 2;
  switch (top) {
    case 'top_tank':
      c.fillStyle = skin; c.beginPath(); c.arc(0, -25.5, 4.5, 0, Math.PI); c.fill();
      break;
    case 'top_lab_coat':
      c.fillStyle = '#14b8a6'; c.fillRect(-2.5, -24.5, 5, 12);
      c.strokeStyle = '#cbd5e1'; c.beginPath(); c.moveTo(-2.5, -25); c.lineTo(-2.5, -12); c.moveTo(2.5, -25); c.lineTo(2.5, -12); c.stroke();
      c.fillStyle = '#e2e8f0'; c.fillRect(-hw + 1.5, -18, 3.5, 3);
      c.fillStyle = '#0f766e'; c.beginPath(); c.arc(hw - 3, -21.5, 1.3, 0, Math.PI * 2); c.fill();
      break;
    case 'top_hoodie_cozy':
      c.fillStyle = shade(topCol, -25); c.beginPath(); c.ellipse(0, -25.5, hw * 0.8, 3, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.roundRect(-5, -17.5, 10, 4.5, 2); c.fill();
      c.strokeStyle = '#f8fafc'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(-1.5, -24); c.lineTo(-1.5, -20); c.moveTo(1.5, -24); c.lineTo(1.5, -20); c.stroke();
      break;
    case 'top_suit_exec':
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-3.8, -25.5); c.lineTo(3.8, -25.5); c.lineTo(0, -17); c.closePath(); c.fill();
      c.fillStyle = '#ef4444'; c.beginPath(); c.moveTo(-0.9, -23.5); c.lineTo(0.9, -23.5); c.lineTo(1.2, -18); c.lineTo(0, -16.5); c.lineTo(-1.2, -18); c.closePath(); c.fill();
      c.fillStyle = '#fbbf24'; c.beginPath(); c.arc(-2, -15, 0.7, 0, Math.PI * 2); c.fill();
      break;
    case 'top_sweater_stripe':
      c.fillStyle = 'rgba(255,255,255,.75)';
      for (let y = -23; y < -12; y += 3.4) c.fillRect(-hw + 0.5, y, bw - 1, 1.5);
      break;
    case 'top_cardigan':
      c.fillStyle = '#f8fafc'; c.fillRect(-2.6, -25, 5.2, 12.5);
      c.fillStyle = '#fbbf24'; [-21, -17.5, -14].forEach((y) => { c.beginPath(); c.arc(-3.6, y, 0.8, 0, Math.PI * 2); c.fill(); });
      break;
    case 'top_overalls':
      c.fillStyle = topCol; c.beginPath(); c.roundRect(-5.5, -21.5, 11, 9.5, 2); c.fill();
      c.fillRect(-hw + 1.5, -25.5, 2.2, 5); c.fillRect(hw - 3.7, -25.5, 2.2, 5);
      c.fillStyle = '#fbbf24'; c.beginPath(); c.arc(-3.6, -20.5, 0.9, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(3.6, -20.5, 0.9, 0, Math.PI * 2); c.fill();
      c.fillStyle = shade(topCol, -25); c.fillRect(-2.5, -18.5, 5, 3);
      break;
    case 'top_jersey_sb':
      c.fillStyle = '#f8fafc'; c.fillRect(-hw, -25.5, 3, 4); c.fillRect(hw - 3, -25.5, 3, 4);
      c.fillStyle = '#fef08a'; c.font = 'bold 6px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SB', 0, -18.5);
      break;
    case 'top_polo':
      c.fillStyle = '#f8fafc'; c.beginPath(); c.moveTo(-4, -25.5); c.lineTo(0, -22.5); c.lineTo(-1, -25.5); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(4, -25.5); c.lineTo(0, -22.5); c.lineTo(1, -25.5); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.arc(0, -21, 0.6, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(0, -19, 0.6, 0, Math.PI * 2); c.fill();
      break;
    case 'top_sailor':
      c.fillStyle = '#1e3a8a'; c.beginPath(); c.moveTo(-hw, -25.5); c.lineTo(hw, -25.5); c.lineTo(0, -19); c.closePath(); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(-hw + 2, -24.5); c.lineTo(0, -20.5); c.lineTo(hw - 2, -24.5); c.stroke();
      c.fillStyle = topCol === '#f8fafc' ? '#ef4444' : topCol;
      c.beginPath(); c.moveTo(0, -19.5); c.lineTo(-3.2, -17); c.lineTo(0, -16.5); c.lineTo(3.2, -17); c.closePath(); c.fill();
      break;
    case 'top_chef':
      c.fillStyle = '#cbd5e1'; [-21, -17.5, -14].forEach((y) => { c.beginPath(); c.arc(-2.6, y, 0.8, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(2.6, y, 0.8, 0, Math.PI * 2); c.fill(); });
      c.fillStyle = topCol; c.beginPath(); c.ellipse(0, -25.2, 4.5, 1.6, 0, 0, Math.PI * 2); c.fill();
      break;
    case 'top_yukata':
      c.strokeStyle = '#f8fafc'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-3.5, -25.5); c.lineTo(2.5, -17); c.moveTo(3.5, -25.5); c.lineTo(-0.5, -20.5); c.stroke();
      c.fillStyle = '#fbbf24'; c.fillRect(-hw, -16.5, bw, 3.2);
      c.fillStyle = '#dc2626'; c.fillRect(-1, -16.5, 2, 3.2);
      break;
    case 'top_dress_pastel':
      c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(0, -25.5, 4, 0, Math.PI); c.fill();
      c.fillStyle = '#f472b6'; c.beginPath(); c.arc(0, -14.5, 1.4, 0, Math.PI * 2); c.fill();
      break;
    default:
      c.fillStyle = 'rgba(0,0,0,.14)'; c.beginPath(); c.arc(0, -25.5, 3.5, 0, Math.PI); c.fill();
      c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(hw - 3.5, -20, 1.6, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

// ── บุคลิกภาพ: ออร่าใต้เท้า + เอฟเฟกต์ลอย + จังหวะท่าทาง ─────────────────────────────────
function idleBob(anim, t) {
  switch (anim) {
    case 'bounce': return Math.abs(Math.sin(t / 280)) * 3;
    case 'hyper': return Math.abs(Math.sin(t / 140)) * 4.8;
    case 'sway': return Math.sin(t / 650) * 0.9;
    case 'nod': return Math.sin(t / 950) * 1.6;
    case 'breathe': return Math.sin(t / 820) * 1.4;
    case 'float': return 2.5 + Math.sin(t / 500) * 2.2;
    case 'shy': return Math.sin(t / 380) * 0.8;
    default: return Math.sin(t / 420) * 1.3;
  }
}
function drawAura(c, vibe, s, t) {
  if (!vibe?.aura) return;
  c.save();
  const r = 17 * s + Math.sin(t / 300) * 1.5;
  if (vibe.aura === 'rainbow') {
    const g = c.createConicGradient ? c.createConicGradient(t / 900, 0, 2) : null;
    if (g) {
      ['#f43f5e', '#f59e0b', '#facc15', '#22c55e', '#06b6d4', '#8b5cf6', '#f43f5e'].forEach((col, i, arr) => g.addColorStop(i / (arr.length - 1), col));
      c.strokeStyle = g;
    } else c.strokeStyle = '#facc15';
  } else c.strokeStyle = vibe.aura;
  c.lineWidth = 2.2; c.globalAlpha = 0.85;
  c.shadowColor = typeof c.strokeStyle === 'string' ? c.strokeStyle : '#facc15'; c.shadowBlur = 10;
  c.beginPath(); c.ellipse(0, 2, r, r * 0.42, 0, 0, Math.PI * 2); c.stroke();
  if (vibe === VIBES.vibe_spooky) {
    c.globalAlpha = 0.22; c.fillStyle = '#7c3aed';
    c.beginPath(); c.ellipse(0, 0, r * 1.1, r * 0.5, 0, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}
function drawVibeFx(c, vibe, s, t) {
  if (!vibe?.fx?.length) return;
  c.save();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let i = 0; i < 3; i++) {
    const ph = ((t / 1900) + i / 3) % 1;
    const x = Math.sin(ph * Math.PI * 2 + i * 2.1) * 15 * s;
    const y = -44 * s - ph * 22;
    c.globalAlpha = Math.max(0, 1 - ph) * 0.95;
    c.font = `${9 + (1 - ph) * 3}px sans-serif`;
    c.fillText(vibe.fx[i % vibe.fx.length], x, y);
  }
  c.restore();
}

// ── ร่างน้องกระต่าย SB (รายละเอียดสูง) ───────────────────────────────────────────────
function drawBunny(c, av, st) {
  const { walk, pose, legOff, t, vibe } = st;
  const fur = av.fur_color || '#ffffff';
  const furEdge = shade(fur, -40);
  const bw = 24 * (BUILD_W[av.build] || 1);
  drawBack(c, av.back, -14, t, bw);
  // หางปุยด้านหลัง
  c.fillStyle = fur; c.beginPath(); c.arc(-bw / 2 + 1, -8, 3.6, 0, Math.PI * 2); c.fill();
  // ขา
  c.fillStyle = shade(fur, -6);
  c.beginPath(); c.ellipse(-5, -3 + legOff, 4.2, 4.6, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(5, -3 - legOff, 4.2, 4.6, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#fda4af';
  c.beginPath(); c.ellipse(-5, -0.5 + legOff, 2, 1.3, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(5, -0.5 - legOff, 2, 1.3, 0, 0, Math.PI * 2); c.fill();
  // ลำตัว + พุงสีอ่อน (Soft 3D Radial Shading)
  const bGrad = c.createRadialGradient(-3, -18, 2, 0, -14, bw * 0.65);
  bGrad.addColorStop(0, shade(fur, 22)); bGrad.addColorStop(0.65, fur); bGrad.addColorStop(1, shade(fur, -26));
  c.fillStyle = bGrad; c.strokeStyle = furEdge; c.lineWidth = 1.2;
  c.beginPath(); c.ellipse(0, -14, bw / 2, 11, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(0, -11, bw / 3.4, 6.5, 0, 0, Math.PI * 2); c.fill();
  // แขนน้อย
  const armSw = pose === 'walk' ? Math.sin(walk * 10) * 2 : 0;
  c.fillStyle = fur;
  c.beginPath(); c.ellipse(-bw / 2 + 1.5, -14 - armSw, 2.8, 4, 0.3, 0, Math.PI * 2); c.fill(); c.stroke();
  c.beginPath(); c.ellipse(bw / 2 - 1.5, -14 + armSw, 2.8, 4, -0.3, 0, Math.PI * 2); c.fill(); c.stroke();
  drawNeckAcc(c, av.acc, -20, bw, av.scarf_color || '#14b8a6');
  // หู 2 ข้าง (ขยับตามการเดิน)
  const earWig = pose === 'walk' ? Math.sin(walk * 10) * 0.1 : Math.sin(t / 900) * 0.04;
  const earDroop = vibe?.anim === 'nod' || pose === 'sleep' ? 0.5 : 0;
  [[-6, -0.15 + earWig - earDroop], [6, 0.15 - earWig + earDroop]].forEach(([x, rot]) => {
    if (av.hat === 'hat_bunny_ears') return;
    c.save(); c.translate(x, -37); c.rotate(rot);
    c.fillStyle = fur; c.strokeStyle = furEdge;
    c.beginPath(); c.ellipse(0, 0, 4.3, 10.5, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#fda4af'; c.beginPath(); c.ellipse(0, 0.6, 2.1, 6.6, 0, 0, Math.PI * 2); c.fill();
    c.restore();
  });
  // หัว (Soft 3D Sphere Shading + ไฮไลต์เงาวับ)
  const hGrad = c.createRadialGradient(-4, -33, 2, 0, -28, 15);
  hGrad.addColorStop(0, shade(fur, 25)); hGrad.addColorStop(0.7, fur); hGrad.addColorStop(1, shade(fur, -28));
  c.fillStyle = hGrad; c.strokeStyle = furEdge;
  c.beginPath(); c.ellipse(0, -28, 13.8, 11.8, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.ellipse(-4.5, -33.5, 5.2, 2.6, -0.3, 0, Math.PI * 2); c.fill();
  // หนวด
  c.strokeStyle = 'rgba(148,163,184,.75)'; c.lineWidth = 0.6;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => { c.beginPath(); c.moveTo(sx * 4, -25.5); c.lineTo(sx * 11, -25.5 + sy * 1.4); c.stroke(); });
  drawFace(c, av, -28.5, 4.6, 2.2, true, t, vibe);
  drawGlasses(c, av.glasses, -28.5, 4.6);
  drawHat(c, av.hat, -30, t);
}

// ── ร่างตัวละครคน (รายละเอียดสูง) ─────────────────────────────────────────────────
function drawHuman(c, av, st) {
  const { walk, pose, legOff, t, vibe } = st;
  const skin = av.skin || '#fde2c8';
  const build = BUILD_W[av.build] || 1;
  const bw = (av.gender === 'female' ? 15.5 : 17.5) * build;
  const hairCol = av.hair_color || '#3f2a1e';
  drawBack(c, av.back, -19, t, bw);
  drawHairBack(c, av.hair, hairCol);
  drawLower(c, av, skin, legOff, build);
  drawUpper(c, av, skin, bw, walk, pose);
  drawNeckAcc(c, av.acc, -25, bw, null);
  // คอ + หู + หัว (Soft 3D Sphere Shading สไตล์โมเดล 3D)
  c.fillStyle = shade(skin, -14); c.fillRect(-2.4, -27.5, 4.8, 3);
  c.fillStyle = skin;
  c.beginPath(); c.ellipse(-11.6, -32.5, 2, 2.6, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(11.6, -32.5, 2, 2.6, 0, 0, Math.PI * 2); c.fill();
  const sGrad = c.createRadialGradient(-3.5, -37, 2, 0, -33, 13);
  sGrad.addColorStop(0, shade(skin, 20)); sGrad.addColorStop(0.72, skin); sGrad.addColorStop(1, shade(skin, -24));
  c.fillStyle = sGrad;
  c.strokeStyle = 'rgba(0,0,0,.15)'; c.lineWidth = 1.1;
  c.beginPath(); c.arc(0, -33, 11.5, 0, Math.PI * 2); c.fill(); c.stroke();
  drawFace(c, av, -33, 4.2, 1.9, false, t, vibe);
  drawHairFront(c, av.hair || 'hair_short_neat', hairCol);
  drawGlasses(c, av.glasses, -33, 4.2);
  drawHat(c, av.hat, -35, t);
}

/** วาดตัวละคร (น้องกระต่าย SB หรือ คน) แบบ Billboard พร้อมชื่อเล่น · ออร่า · เอฟเฟกต์บุคลิกภาพ */
export function drawRoomCharacter(c, x, y, nick, avIn = {}, opts = {}) {
  const { walk = 0, facing = 1, pose = 'idle', isMe = false, micOn = false } = opts;
  const av = { ...DEFAULT_AV, ...(avIn || {}) };
  const mode = av.mode === 'human' ? 'human' : 'bunny';
  const s = Math.max(0.85, Math.min(1.15, Number(av.height_scale || 1)));
  const vibe = VIBES[av.vibe] || VIBES.vibe_cheerful;
  const t = performance.now();
  const bob = pose === 'walk' ? Math.abs(Math.sin(walk * 10)) * 4.5
    : pose === 'sit' ? -4 : pose === 'sleep' ? -2 : idleBob(vibe.anim, t);
  const legOff = pose === 'walk' ? Math.sin(walk * 10) * 3.5 : 0;

  c.save();
  c.translate(x, y);
  if (micOn) {
    c.strokeStyle = 'rgba(16, 185, 129, .85)'; c.lineWidth = 2.5;
    c.beginPath(); c.ellipse(0, 2, 18 * s + Math.sin(t / 120) * 2.5, 8 * s, 0, 0, Math.PI * 2); c.stroke();
  }
  drawAura(c, vibe, s, t);
  c.fillStyle = 'rgba(0,0,0,.26)';
  c.beginPath(); c.ellipse(0, 2, 13 * s * (BUILD_W[av.build] || 1), 5.5 * s, 0, 0, Math.PI * 2); c.fill();

  c.translate(0, -bob);
  c.save();
  if (pose === 'sleep') c.rotate(facing * 0.45);
  else if (vibe.anim === 'sway' && pose === 'idle') c.rotate(Math.sin(t / 650) * 0.05);
  c.scale(facing * s, pose === 'sit' ? s * 0.92 : s);
  const st = { walk, pose, legOff, t, vibe };
  if (mode === 'bunny') drawBunny(c, av, st); else drawHuman(c, av, st);
  c.restore();

  if (pose !== 'sleep') drawVibeFx(c, vibe, s, t);
  if (pose === 'sleep') {
    const zOff = (t / 450) % 16;
    c.font = '800 11px sans-serif';
    c.fillStyle = `rgba(186, 230, 253, ${1 - zOff / 18})`;
    c.fillText('Zzz', 14 * s, -36 * s - zOff);
  }

  if (nick) {
    c.font = '700 11.5px "Noto Sans Thai", system-ui, sans-serif';
    const label = `${vibe.ic} ${nick}`;
    const tw = Math.max(40, c.measureText(label).width + 14);
    const ty = -58 * s;
    c.fillStyle = isMe ? 'rgba(15, 118, 110, .92)' : 'rgba(15, 23, 42, .82)';
    c.beginPath(); c.roundRect(-tw / 2, ty - 11, tw, 20, 10); c.fill();
    c.strokeStyle = isMe ? 'rgba(253, 224, 71, .8)' : 'rgba(255, 255, 255, .25)';
    c.lineWidth = 1.2; c.stroke();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(label, 0, ty - 0.5);
  }
  c.restore();
}

/** สร้างภาพพรีวิวตัวละครขนาดเล็ก (ใช้ในตู้เสื้อผ้า) */
export function miniAvatarPreview(av, size = 64) {
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const c = cv.getContext('2d');
  c.save(); c.translate(size / 2, size * 0.94);
  const sc = size / 66;
  c.scale(sc, sc);
  drawRoomCharacter(c, 0, 0, '', av, { pose: 'idle' });
  c.restore();
  return cv.toDataURL();
}

/** เปิด ตู้เสื้อผ้าหลัก (Avatar Studio) — แยก 6 แท็บ: ร่างกาย · ใบหน้า · ทรงผม · ชุด · เครื่องประดับ · บุคลิกภาพ */
export function openWardrobeStudio(data, currentAv, onSaved) {
  const invSet = new Set((data.inventory || []).map((x) => x.item_code));
  const catalog = data.catalog || [];
  const ownedOf = (cat) => catalog.filter((c) => c.category === cat && invSet.has(c.code));
  const av = { ...DEFAULT_AV, ...(currentAv || {}) };
  try { av.extra = JSON.parse(JSON.stringify(av.extra && typeof av.extra === 'object' ? av.extra : {})); } catch { av.extra = {}; }
  av.extra.body = av.extra.body || {}; av.extra.face = av.extra.face || {};
  if (!av.eyes) av.eyes = ({ wink: 'wink', cool: 'cool', cozy: 'happy' }[av.face] || 'round');
  let tab = 'body';
  let raf = 0, alive = true, previewFacing = 1, previewWalk = true;
  // #0273: พรีวิว 3D (ตัวละครชุดเดียวกับในบ้าน 3D) · เครื่องที่เปิด WebGL ไม่ได้ใช้ภาพ 2D เดิม
  let use3d = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })();
  let prev3d = null, prev3dLoading = false;
  const prev3dBox = document.createElement('div');
  prev3dBox.className = 'wd-prev3d-box';
  prev3dBox.style.cssText = 'width:220px;height:250px;border-radius:14px;overflow:hidden;background:linear-gradient(#1e293b,#0f766e);margin:0 auto';

  const sw = (field, list) => `<div class="wd-sw">${list.map((col) =>
    `<button type="button" class="wd-dot ${String(av[field]).toLowerCase() === col.toLowerCase() ? 'on' : ''}" data-wd-set="${field}:${col}" style="background:${col}" aria-label="${col}"></button>`).join('')}</div>`;
  const chips = (field, list) => `<div class="wd-pills">${list.map(([k, lb]) =>
    `<button type="button" class="chip ${String(av[field]) === String(k) ? 'on' : ''}" data-wd-set="${field}:${k}">${lb}</button>`).join('')}</div>`;
  const items = (field, cat, allowNone = false) => {
    const owned = ownedOf(cat);
    const cards = owned.map((it) => {
      // #0283: ของรุ่นใหม่ (รหัส _m_/_x_) ใช้รูป 3D · ของเดิมใช้รูป 2D ระหว่างรอ
      const enc = /^[a-z]+_(m|x)_/.test(it.code);
      const img = enc ? WD_ICON(it.asset_meta?.ic || '👗') : miniAvatarPreview({ ...av, [field]: it.code, mode: ['hair', 'top', 'bottom', 'shoes'].includes(cat) ? 'human' : av.mode }, 58);
      return `<button type="button" class="wd-item ${av[field] === it.code ? 'on' : ''}" data-wd-set="${field}:${esc(it.code)}"><img src="${img}" alt="" data-p3d="${esc(it.code)}"><span>${esc(L(it.name_th, it.name_en))}</span></button>`;
    }).join('');
    const none = allowNone ? `<button type="button" class="wd-item ${!av[field] ? 'on' : ''}" data-wd-set="${field}:"><span class="wd-none">🚫</span><span>${L('ไม่ใส่', 'None')}</span></button>` : '';
    return `<div class="wd-items">${none}${cards || (allowNone ? '' : `<p class="muted small">${L('ยังไม่มีไอเทม — ซื้อได้ที่ร้านค้า 🛒', 'No items yet — visit the shop 🛒')}</p>`)}</div>`;
  };
  const sec = (title, html) => `<div class="wd-sec"><label>${title}</label>${html}</div>`;
  const WD_ICON = (ic) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 58 58"><text x="29" y="40" font-size="28" text-anchor="middle">${ic}</text></svg>`)}`;
  const byCode = new Map(catalog.map((c) => [c.code, c]));
  // #0283: เครื่องสำอางพิเศษ (ซื้อจากร้าน) → av.extra.makeup
  const makeupItems = () => `<div class="wd-items"><button type="button" class="wd-item ${!av.extra.makeup ? 'on' : ''}" data-wd-mk=""><span class="wd-none">🚫</span><span>${L('ไม่ใส่', 'None')}</span></button>${ownedOf('makeup').map((it) =>
    `<button type="button" class="wd-item ${av.extra.makeup === it.code ? 'on' : ''}" data-wd-mk="${esc(it.code)}"><img src="${WD_ICON('💄')}" alt="" data-p3d="${esc(it.code)}"><span>${esc(L(it.name_th, it.name_en))}</span></button>`).join('') || ''}</div>${ownedOf('makeup').length ? '' : `<p class="muted small">${L('ยังไม่มี — ซื้อได้ที่ร้านค้า › 💄 เครื่องสำอางพิเศษ', 'None yet — visit the shop')}</p>`}`;
  const HILITE = ['', '#fde68a', '#f472b6', '#60a5fa', '#a78bfa', '#34d399', '#f97316', '#e5e7eb', '#ef4444'];
  const hiSw = () => `<div class="wd-sw">${HILITE.map((col) => col
    ? `<button type="button" class="wd-dot ${String(av.extra.hair_hi || '').toLowerCase() === col ? 'on' : ''}" data-wd-hi="${col}" style="background:${col}" aria-label="${col}"></button>`
    : `<button type="button" class="wd-dot wd-dot-none ${!av.extra.hair_hi ? 'on' : ''}" data-wd-hi="" aria-label="none">🚫</button>`).join('')}</div>`;
  // #0282: สไลเดอร์ปั้นหุ่น + ตัวเลือกหน้า (ค่าเก็บใน av.extra)
  const sliderVal = (k) => (k === 'height' ? Math.round(((Number(av.height_scale) || 1) - 0.85) / 0.3 * 100) : Math.round((av.extra.body[k] ?? 0.5) * 100));
  const sliders = () => `<div class="wd-sliders">${BODY_SLIDERS.map(([k, lb]) =>
    `<label class="wd-slider"><span>${lb}</span><input type="range" min="0" max="100" step="1" value="${sliderVal(k)}" data-wd-range="${k}"><b>${sliderVal(k)}</b></label>`).join('')}
    <button type="button" class="btn sm" data-wd-act="bodyreset">↺ ${L('รีเซ็ตหุ่น', 'Reset body')}</button></div>`;
  const fchips = (key, list) => `<div class="wd-pills">${list.map(([k, lb]) =>
    `<button type="button" class="chip ${String(av.extra.face[key] || '') === k ? 'on' : ''}" data-wd-fx="${key}:${k}">${lb}</button>`).join('')}</div>`;
  const fsw = (key, list) => `<div class="wd-sw">${list.map((col) => col
    ? `<button type="button" class="wd-dot ${String(av.extra.face[key] || '').toLowerCase() === col ? 'on' : ''}" data-wd-fx="${key}:${col}" style="background:${col}" aria-label="${col}"></button>`
    : `<button type="button" class="wd-dot wd-dot-none ${!av.extra.face[key] ? 'on' : ''}" data-wd-fx="${key}:" aria-label="none">🚫</button>`).join('')}</div>`;
  const ftog = (key, lb) => `<button type="button" class="chip ${av.extra.face[key] ? 'on' : ''}" data-wd-fxb="${key}">${lb}</button>`;

  const tabHtml = () => {
    const human = av.mode === 'human';
    const onlyHuman = `<p class="wd-note">🐰 ${L('ร่างน้องกระต่ายใส่ได้เฉพาะหมวก แว่น เครื่องประดับคอ ของสะพายหลัง และบุคลิกภาพ — สลับเป็น "🧑 ตัวละครคน" ที่แท็บร่างกายเพื่อแต่งผมและชุดได้เต็มที่!', 'Bunny form supports hats, glasses, neckwear, back items & vibes. Switch to Human in Body tab for hair & outfits!')}</p>`;
    switch (tab) {
      case 'body': return `
        ${sec(L('ร่าง', 'Form'), chips('mode', [['bunny', '🐰 น้องกระต่าย SB'], ['human', '🧑 ตัวละครคน']]))}
        ${human ? sec(L('เพศ / สไตล์', 'Style'), chips('gender', [['male', '👦 ชาย'], ['female', '👧 หญิง'], ['neutral', '✨ อิสระ']])) : ''}
        ${sec(L('รูปร่าง', 'Build'), chips('build', BUILDS))}
        ${human ? sec('🎚️ ' + L('ปั้นหุ่น (ฟรี · ปรับได้ละเอียด)', 'Body sculpt'), sliders()) : sec(L('ความสูง', 'Height'), `<div class="wd-pills">${HEIGHTS.map(([v, lb]) => `<button type="button" class="chip ${Math.abs(Number(av.height_scale) - v) < 0.03 ? 'on' : ''}" data-wd-num="height_scale:${v}">${lb}</button>`).join('')}</div>`)}
        ${human ? sec(L('สีผิว', 'Skin tone'), sw('skin', SKINS)) : `${sec(L('สีขนน้องกระต่าย', 'Fur color'), sw('fur_color', FUR_COLORS))}${sec(L('สีผ้าพันคอ SB (เมื่อไม่ได้ใส่เครื่องประดับคอ)', 'Default scarf color'), sw('scarf_color', CLOTH_COLORS))}`}`;
      case 'face': return `
        ${sec(L('ดวงตา', 'Eyes'), chips('eyes', EYES))}
        ${sec(L('สีตา', 'Eye color'), sw('eye_color', EYE_COLORS))}
        ${sec(L('คิ้ว', 'Brows'), chips('brows', BROWS))}
        ${sec(L('ปาก', 'Mouth'), chips('mouth', MOUTHS))}
        ${sec(L('แก้มแดงระเรื่อ', 'Blush'), `<div class="wd-pills"><button type="button" class="chip ${av.blush !== false ? 'on' : ''}" data-wd-bool="blush:1">🌸 ${L('เปิด', 'On')}</button><button type="button" class="chip ${av.blush === false ? 'on' : ''}" data-wd-bool="blush:0">${L('ปิด', 'Off')}</button></div>`)}
        ${av.mode === 'human' ? `
        ${sec('🙂 ' + L('รูปหน้า', 'Face shape'), fchips('shape', FACE_SHAPES))}
        ${sec('👃 ' + L('จมูก', 'Nose'), fchips('nose', NOSES))}
        ${sec('👂 ' + L('หู', 'Ears'), fchips('ears', EARS))}
        ${av.gender !== 'female' ? sec('🧔 ' + L('หนวด / เครา', 'Beard'), fchips('beard', BEARDS)) : ''}
        ${sec('💄 ' + L('แต่งหน้า', 'Makeup'), `<div class="wd-pills">${ftog('lashes', '👁️ ' + L('ขนตางอน', 'Lashes'))}${ftog('liner', '✒️ ' + L('อายไลเนอร์', 'Eyeliner'))}${ftog('freckles', '🟤 ' + L('กระ', 'Freckles'))}${ftog('mole', '• ' + L('ไฝเสน่ห์', 'Beauty mark'))}</div>`)}
        ${sec('💋 ' + L('สีลิป', 'Lip color'), fsw('lip', LIP_COLORS))}
        ${sec('🎨 ' + L('อายแชโดว์', 'Eyeshadow'), fsw('shadow', SHADOW_COLORS))}
        ${sec('🌸 ' + L('สีบลัชออน', 'Blush color'), fsw('blush_c', BLUSH_COLORS))}
        ${sec('💄 ' + L('เครื่องสำอางพิเศษ (จากร้านค้า)', 'Special makeup'), makeupItems())}` : ''}`;
      case 'hair': return human
        ? `${sec(L('สีผม', 'Hair color'), sw('hair_color', HAIR_COLORS))}${sec('✨ ' + L('ไฮไลต์ 2 โทน (ฟรี)', 'Highlights'), hiSw())}${sec(L('ทรงผม', 'Hairstyle') + ` (${ownedOf('hair').length})`, items('hair', 'hair'))}`
        : onlyHuman;
      case 'outfit': return human ? `
        ${sec(L('เสื้อ', 'Top'), items('top', 'top'))}${sec(L('สีเสื้อ', 'Top color'), sw('top_color', CLOTH_COLORS))}
        ${sec(L('กางเกง / กระโปรง', 'Bottom'), items('bottom', 'bottom'))}${sec(L('สีกางเกง/กระโปรง', 'Bottom color'), sw('bottom_color', CLOTH_COLORS))}
        ${sec(L('รองเท้า', 'Shoes'), items('shoes', 'shoes'))}${sec(L('สีรองเท้า (ผ้าใบ/หุ้มข้อ)', 'Shoe color'), sw('shoes_color', CLOTH_COLORS))}` : onlyHuman;
      case 'acc': return `
        ${sec('🎩 ' + L('หมวก / ที่คาดผม', 'Hats'), items('hat', 'hat', true))}
        ${sec('👓 ' + L('แว่นตา', 'Glasses'), items('glasses', 'glasses', true))}
        ${sec('🎀 ' + L('เครื่องประดับคอ', 'Neckwear'), items('acc', 'acc', true))}
        ${sec('🎒 ' + L('ของสะพายหลัง / ปีก', 'Back & Wings'), items('back', 'back', true))}`;
      case 'vibe': {
        const owned = ownedOf('vibe');
        return `<p class="wd-note">✨ ${L('บุคลิกภาพเปลี่ยนท่าทาง จังหวะการขยับ ออร่าใต้เท้า และเอฟเฟกต์ลอยรอบตัว — เพื่อนในบ้านเห็นแบบ Real-time!', 'Vibes change idle motion, aura & floating effects — visible to everyone live!')}</p>
          <div class="wd-vibes">${owned.map((it) => {
            const m = it.asset_meta || {};
            return `<button type="button" class="wd-vibe ${av.vibe === it.code ? 'on' : ''}" data-wd-set="vibe:${esc(it.code)}">
              <span class="wd-vibe-ic">${esc(m.ic || '✨')}</span><b>${esc(L(it.name_th, it.name_en))}</b><small>${esc(m.desc || '')}</small></button>`;
          }).join('') || `<p class="muted small">${L('ยังไม่มีบุคลิกภาพ', 'No vibes yet')}</p>`}</div>`;
      }
      default: return '';
    }
  };

  const TABS = () => [['body', '🧍 ' + L('ร่างกาย', 'Body')], ['face', '😊 ' + L('ใบหน้า', 'Face')], ['hair', '💇 ' + L('ทรงผม', 'Hair')], ['outfit', '👕 ' + L('ชุด', 'Outfit')], ['acc', '🎩 ' + L('เครื่องประดับ', 'Accessories')], ['vibe', '✨ ' + L('บุคลิกภาพ', 'Vibe')]];
  const bodyHtml = () => `
    <div class="wd-layout">
      <div class="wd-prev-box">
        <canvas id="wdPrevCv" width="220" height="250"></canvas>
        <div class="row" style="gap:6px;justify-content:center;margin-top:8px;flex-wrap:wrap">
          <button type="button" class="btn sm" data-wd-act="turn">⟲ ${L('หันข้าง', 'Turn')}</button>
          <button type="button" class="btn sm" data-wd-act="walk">${previewWalk ? '🚶 ' + L('เดินอยู่', 'Walking') : '🧍 ' + L('ยืนนิ่ง', 'Idle')}</button>
          <button type="button" class="btn sm primary" data-wd-act="random">🎲 ${L('สุ่มลุค', 'Random')}</button>
          <button type="button" class="btn sm" data-wd-act="view3d" title="${L('สลับภาพ 3D / 2D', 'Toggle 3D / 2D')}">${use3d ? '🖼️ 2D' : '🧊 3D'}</button>
        </div>
      </div>
      <div class="wd-right">
        <div class="wd-tabs">${TABS().map(([k, lb]) => `<button type="button" class="${tab === k ? 'on' : ''}" data-wd-tab="${k}">${lb}</button>`).join('')}</div>
        <div class="wd-opts">${tabHtml()}</div>
      </div>
    </div>`;

  const randomize = () => {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const pickOwned = (cat, allowNone) => {
      const list = ownedOf(cat).map((x) => x.code);
      if (allowNone) list.push('', '');
      return list.length ? pick(list) : '';
    };
    av.mode = Math.random() < 0.6 ? 'human' : 'bunny';
    av.gender = pick(['male', 'female', 'neutral']);
    av.build = pick(['slim', 'normal', 'normal', 'chubby']);
    av.height_scale = pick([0.88, 1.0, 1.0, 1.12]);
    av.skin = pick(SKINS); av.fur_color = pick(FUR_COLORS); av.scarf_color = pick(CLOTH_COLORS);
    av.eyes = pick(EYES)[0]; av.eye_color = pick(EYE_COLORS); av.brows = pick(BROWS)[0]; av.mouth = pick(MOUTHS)[0];
    av.blush = Math.random() < 0.7;
    av.hair = pickOwned('hair') || av.hair; av.hair_color = pick(HAIR_COLORS);
    av.top = pickOwned('top') || av.top; av.top_color = pick(CLOTH_COLORS);
    av.bottom = pickOwned('bottom') || av.bottom; av.bottom_color = pick(CLOTH_COLORS);
    av.shoes = pickOwned('shoes') || av.shoes; av.shoes_color = pick(CLOTH_COLORS);
    av.hat = pickOwned('hat', true); av.glasses = pickOwned('glasses', true);
    av.acc = pickOwned('acc', true); av.back = pickOwned('back', true);
    av.vibe = pickOwned('vibe') || av.vibe;
    const rnd = () => Math.round((0.15 + Math.random() * 0.7) * 100) / 100;
    av.extra = { ...av.extra, body: { bust: rnd(), waist: rnd(), hips: rnd(), shoulders: rnd(), muscle: rnd(), legs: rnd(), head: rnd() },
      face: { shape: pick(FACE_SHAPES)[0], nose: pick(NOSES)[0], lashes: av.gender === 'female' && Math.random() < 0.7, lip: av.gender === 'female' ? pick(LIP_COLORS) : '', beard: av.gender === 'male' && Math.random() < 0.35 ? pick(BEARDS)[0] : '', freckles: Math.random() < 0.15 } };
  };

  modal({
    title: '🚪 ' + L('ตู้เสื้อผ้าหลัก — Avatar Studio', 'Master Wardrobe — Avatar Studio'),
    wide: true,
    body: `<div id="wdRoot">${bodyHtml()}</div>`,
    actions: [
      { label: L('ยกเลิก', 'Cancel'), value: false },
      {
        label: '💾 ' + L('บันทึกลุคนี้', 'Save Look'),
        kind: 'primary',
        run: async () => {
          const r = await rpc('room_avatar_save', { p_avatar: av });
          if (!report(r, L('✨ เปลี่ยนลุคเรียบร้อยแล้ว!', '✨ Look saved!'))) return false;
          alive = false; cancelAnimationFrame(raf);
          onSaved?.({ ...av });
          return true;
        },
      },
    ],
    onOpen: (m) => {
      const root = m.querySelector('#wdRoot');
      const startLoop = () => {
        cancelAnimationFrame(raf);
        const cv = root.querySelector('#wdPrevCv');
        if (!cv) return;
        if (use3d) {
          cv.replaceWith(prev3dBox);
          if (prev3d) { prev3d.setAvatar({ ...av }); prev3d.setWalk(previewWalk); return; }
          if (prev3dLoading) return;
          prev3dLoading = true;
          import('../core/room_char3d.js').then((m) => {
            prev3dLoading = false;
            if (!alive) return;
            prev3d = m.createAvatarPreview3D(prev3dBox, { ...av }, { nick: data.me?.nick || data.me?.name || '', walk: previewWalk });
            if (!prev3d) { use3d = false; repaint(); }
          }).catch(() => { prev3dLoading = false; use3d = false; if (alive) repaint(); });
          return;
        }
        const c = cv.getContext('2d');
        const nick = data.me?.nick || data.me?.name || '';
        const t0 = performance.now();
        const tick = (now) => {
          if (!alive || !cv.isConnected) return;
          const dt = (now - t0) / 1000;
          c.clearRect(0, 0, cv.width, cv.height);
          const g = c.createLinearGradient(0, 0, 0, cv.height);
          g.addColorStop(0, '#1e293b'); g.addColorStop(1, '#0f766e');
          c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
          c.fillStyle = 'rgba(255,255,255,.08)';
          for (let i = 0; i < 18; i++) { c.beginPath(); c.arc((i * 47) % cv.width, (i * 31) % 150, 1.2, 0, Math.PI * 2); c.fill(); }
          c.fillStyle = 'rgba(253,224,71,.18)'; c.beginPath(); c.ellipse(110, 214, 70, 16, 0, 0, Math.PI * 2); c.fill();
          c.save(); c.translate(110, 212); c.scale(2.05, 2.05);
          drawRoomCharacter(c, 0, 0, nick, av, { walk: dt, pose: previewWalk ? 'walk' : 'idle', facing: previewFacing, isMe: true });
          c.restore();
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      };
      const hydrate = () => { if (use3d) import('../core/room3d_preview.js').then((P) => P.hydrate3DPreviews(root, byCode, 58)).catch(() => {}); };
      const repaint = () => { root.innerHTML = bodyHtml(); startLoop(); hydrate(); };
      root.addEventListener('click', (e) => {
        const tb = e.target.closest('[data-wd-tab]');
        if (tb) { tab = tb.dataset.wdTab; repaint(); return; }
        const act = e.target.closest('[data-wd-act]');
        if (act) {
          if (act.dataset.wdAct === 'turn') { previewFacing *= -1; prev3d?.turn(); }
          else if (act.dataset.wdAct === 'view3d') { use3d = !use3d; if (!use3d) { prev3d?.dispose(); prev3d = null; } }
          else if (act.dataset.wdAct === 'walk') previewWalk = !previewWalk;
          else if (act.dataset.wdAct === 'bodyreset') { av.extra.body = {}; av.height_scale = 1; }
          else randomize();
          repaint(); return;
        }
        const s = e.target.closest('[data-wd-set]');
        if (s) {
          const idx = s.dataset.wdSet.indexOf(':');
          av[s.dataset.wdSet.slice(0, idx)] = s.dataset.wdSet.slice(idx + 1);
          repaint(); return;
        }
        const fx = e.target.closest('[data-wd-fx]');
        if (fx) { const i = fx.dataset.wdFx.indexOf(':'); const k = fx.dataset.wdFx.slice(0, i), v = fx.dataset.wdFx.slice(i + 1); if (v) av.extra.face[k] = v; else delete av.extra.face[k]; repaint(); return; }
        const mk = e.target.closest('[data-wd-mk]');
        if (mk) { av.extra.makeup = mk.dataset.wdMk; repaint(); return; }
        const hi = e.target.closest('[data-wd-hi]');
        if (hi) { av.extra.hair_hi = hi.dataset.wdHi; repaint(); return; }
        const fb = e.target.closest('[data-wd-fxb]');
        if (fb) { const k = fb.dataset.wdFxb; if (av.extra.face[k]) delete av.extra.face[k]; else av.extra.face[k] = true; repaint(); return; }
        const n = e.target.closest('[data-wd-num]');
        if (n) { const [k, v] = n.dataset.wdNum.split(':'); av[k] = Number(v); repaint(); return; }
        const b = e.target.closest('[data-wd-bool]');
        if (b) { const [k, v] = b.dataset.wdBool.split(':'); av[k] = v === '1'; repaint(); }
      });
      // #0282: ลากสไลเดอร์ → อัปเดตพรีวิวแบบเฟรมต่อเฟรม (ไม่วาด HTML ใหม่ระหว่างลาก)
      let slRaf = 0;
      root.addEventListener('input', (e) => {
        const r = e.target.closest('[data-wd-range]');
        if (!r) return;
        const k = r.dataset.wdRange, v = Math.min(100, Math.max(0, Number(r.value) || 0));
        if (k === 'height') av.height_scale = Math.round((0.85 + v / 100 * 0.3) * 100) / 100;
        else av.extra.body[k] = Math.round(v) / 100;
        const b = r.parentElement?.querySelector('b'); if (b) b.textContent = String(v);
        cancelAnimationFrame(slRaf);
        slRaf = requestAnimationFrame(() => { if (prev3d) prev3d.setAvatar({ ...av }); });
      });
      startLoop(); hydrate();
    },
  }).finally(() => { alive = false; cancelAnimationFrame(raf); prev3d?.dispose(); prev3d = null; });
}
