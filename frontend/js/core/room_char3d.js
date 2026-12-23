// js/core/room_char3d.js — 🐰🧑 ตัวละคร 3D ของ My Room (Phase 3 · #0273)
//   สร้างด้วยโค้ดทั้งหมด สไตล์ low-poly สีเรียบ ให้เข้ากับโมเดล Kenney (ภาพ 3D-1) · ไม่มีเงาบนตัว
//   • ร่าง: น้องกระต่าย SB / ตัวละครคน (ชาย·หญิง·อิสระ) · รูปร่าง 3 แบบ · สูง/เตี้ย · สีผิว/สีขน
//   • ใบหน้า: ตา 11 แบบ + สีตา · คิ้ว 5 · ปาก 7 · แก้มแดง · หนวดกระต่าย
//   • ผม 14 ทรง + สี · เสื้อ 14 · กางเกง/กระโปรง 7 · รองเท้า 7 · หมวก 14 · แว่น 6 · คอ 7 · หลัง 6 (รวม 72 ชิ้น ครบทุกชิ้นในร้าน)
//   • บุคลิกภาพ 12 แบบ: ท่า idle ต่างกัน + ออร่าใต้เท้า + อีโมจิลอย · ท่า เดิน/นั่ง/นอน · ป้ายชื่อ · วงไมค์
//   • ชิ้นส่วนนิ่งในแต่ละข้อต่อรวม mesh ตามวัสดุ → ตัวละคร 1 ตัว ~15–25 draw call
//   #0277 (P7): setFar() ซ่อนเอฟเฟกต์เมื่ออยู่ไกลกล้อง
//   หน่วย: 1 = แผ่นพื้น Kenney · คนสูง ≈ 0.75 · กระต่าย ≈ 0.7 (+หู) (CHAR_SCALE 1.25) · ด้านหน้า +z
import { THREE, mergeByMaterial } from './room3d_assets.js';

export const DEFAULT_AV = {
  mode: 'bunny', gender: 'neutral', build: 'normal', height_scale: 1.0,
  skin: '#fde2c8', eyes: 'round', eye_color: '#0f172a', brows: 'soft', mouth: 'smile', blush: true,
  hair: 'hair_short_neat', hair_color: '#3f2a1e', top: 'top_tee_basic', top_color: '#14b8a6',
  bottom: 'bottom_jeans', bottom_color: '#1e3a8a', shoes: 'shoes_sneaker', shoes_color: '#f8fafc',
  hat: '', glasses: '', acc: '', back: '', vibe: 'vibe_cheerful', fur_color: '#ffffff', scarf_color: '#14b8a6',
};
export const VIBE3D = {
  vibe_cheerful:  { anim: 'bounce',  fx: ['✨', '⭐'] },
  vibe_cool:      { anim: 'sway',    fx: ['❄️'] },
  vibe_shy:       { anim: 'shy',     fx: ['💦'], blush: true },
  vibe_chill:     { anim: 'breathe', fx: ['🍃', '🌿'] },
  vibe_sleepy:    { anim: 'nod',     fx: ['💤'] },
  vibe_energetic: { anim: 'hyper',   fx: ['⚡', '💥'], aura: '#facc15' },
  vibe_nerd:      { anim: 'idle',    fx: ['💡', '📐'] },
  vibe_artsy:     { anim: 'sway',    fx: ['🎵', '🎶'] },
  vibe_lovely:    { anim: 'bounce',  fx: ['💗', '💕'], aura: '#f9a8d4' },
  vibe_spooky:    { anim: 'float',   fx: ['👻', '🦇'], aura: '#7c3aed', fog: true },
  vibe_boss:      { anim: 'idle',    fx: ['👑', '💰'], aura: '#fbbf24' },
  vibe_star:      { anim: 'float',   fx: ['⭐', '🌟', '✨'], aura: 'rainbow' },
};
const VIBE_IC = { vibe_cheerful: '✨', vibe_cool: '😎', vibe_shy: '☺️', vibe_chill: '🍃', vibe_sleepy: '💤', vibe_energetic: '⚡', vibe_nerd: '💡', vibe_artsy: '🎵', vibe_lovely: '💗', vibe_spooky: '👻', vibe_boss: '👑', vibe_star: '⭐' };
const BUILD_W = { slim: 0.86, normal: 1, chubby: 1.2 };
/** ขนาดตัวละครเทียบเฟอร์นิเจอร์ Kenney (สะโพกสูงพอดีเบาะเก้าอี้ ~0.24) */
export const CHAR_SCALE = 1.25;
const LONG_SLEEVE = new Set(['top_lab_coat', 'top_hoodie_cozy', 'top_suit_exec', 'top_sweater_stripe', 'top_cardigan', 'top_yukata', 'top_chef']);
const DENIM = '#3b5b92', WHITE = '#f8fafc', GOLD = '#f5c542', PINK = '#fda4af', DARK = '#1f2937';

// ── วัสดุ/geometry กลาง ──
const MAT = new Map();
function mat(hex, o = {}) {
  const k = `${hex}|${o.flat ? 1 : 0}|${o.basic ? 1 : 0}|${o.op ?? 1}`;
  let m = MAT.get(k);
  if (!m) {
    const P = { color: new THREE.Color(hex) };
    if (o.op !== undefined && o.op < 1) Object.assign(P, { transparent: true, opacity: o.op, depthWrite: false });
    m = o.basic ? new THREE.MeshBasicMaterial(P) : new THREE.MeshLambertMaterial({ ...P, flatShading: !!o.flat });
    MAT.set(k, m);
  }
  return m;
}
const GEO = new Map();
function geo(kind, a = 0, b = 0) {
  const k = `${kind}|${a}|${b}`;
  let g = GEO.get(k);
  if (g) return g;
  switch (kind) {
    case 'box': g = new THREE.BoxGeometry(1, 1, 1); break;
    case 'ico': g = new THREE.IcosahedronGeometry(0.5, 1); break;
    case 'cyl': g = new THREE.CylinderGeometry(0.5, 0.5, 1, a || 8); break;
    case 'cone': g = new THREE.ConeGeometry(0.5, 1, a || 8); break;
    case 'flare': g = new THREE.CylinderGeometry(0.5 * a, 0.5, 1, 10); break; // a = สัดส่วนบน/ล่าง
    case 'torus': g = new THREE.TorusGeometry(0.5, a, 5, 14, b || Math.PI * 2); break;
    case 'ring': g = new THREE.RingGeometry(0.42, 0.5, 28); break;
    case 'disk': g = new THREE.CircleGeometry(0.5, 24); break;
    case 'star': { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.2 : 0.5, t = (i / 10) * Math.PI * 2 + Math.PI / 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(t) * r, Math.sin(t) * r); } g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false }); g.center(); break; }
    case 'heart': { const s = new THREE.Shape(); s.moveTo(0, -0.45); s.bezierCurveTo(-0.6, 0, -0.45, 0.5, 0, 0.22); s.bezierCurveTo(0.45, 0.5, 0.6, 0, 0, -0.45); g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false, curveSegments: 6 }); g.center(); break; }
    case 'wing': { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.5, 0.55, 1, 0.45); s.quadraticCurveTo(0.8, 0.1, 0.95, -0.2); s.quadraticCurveTo(0.45, -0.05, 0, 0); g = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false, curveSegments: 5 }); break; }
    case 'bat': { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.35, 0.4); s.lineTo(1, 0.45); s.lineTo(0.85, 0.15); s.lineTo(0.65, 0.2); s.lineTo(0.5, -0.05); s.lineTo(0.3, 0.05); s.lineTo(0, 0); g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }); break; }
    default: g = new THREE.BoxGeometry(1, 1, 1);
  }
  GEO.set(k, g);
  return g;
}
/** เพิ่ม mesh: p ตำแหน่ง · s สเกล · r หมุน (เรเดียน) */
function add(parent, kind, color, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0], o = {}) {
  const m = new THREE.Mesh(geo(kind, o.a, o.b), color.isMaterial ? color : mat(color, o));
  m.position.set(p[0], p[1], p[2]);
  m.scale.set(s[0], s[1], s[2]);
  m.rotation.set(r[0], r[1], r[2]);
  parent.add(m);
  return m;
}
function shade(hex, amt) {
  const c = new THREE.Color(hex);
  const hsl = {}; c.getHSL(hsl, THREE.SRGBColorSpace); // คิดความสว่างแบบ sRGB (แบบ linear สีเข้มจะดำ)
  c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + amt / 255)), THREE.SRGBColorSpace);
  return '#' + c.getHexString();
}
const safeHex = (v, d) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : d);

// ── ใบหน้า ──
function buildFace(g, av, F, isBunny, vibe) {
  const z = F.front, eyeC = safeHex(av.eye_color, '#0f172a');
  const ey = F.eyeY, dx = F.dx, es = F.es;
  const eye = (x, style) => {
    switch (style) {
      case 'big': add(g, 'box', eyeC, [x, ey, z], [es * 1.35, es * 1.6, 0.01]); add(g, 'box', WHITE, [x + es * 0.25, ey + es * 0.35, z + 0.006], [es * 0.45, es * 0.45, 0.006], [0, 0, 0], { basic: true }); break;
      case 'sparkle': add(g, 'box', eyeC, [x, ey, z], [es, es * 1.25, 0.01]); add(g, 'box', WHITE, [x + es * 0.2, ey + es * 0.3, z + 0.006], [es * 0.35, es * 0.35, 0.006], [0, 0, 0], { basic: true }); add(g, 'box', WHITE, [x - es * 0.2, ey - es * 0.25, z + 0.006], [es * 0.2, es * 0.2, 0.006], [0, 0, 0], { basic: true }); break;
      case 'happy': add(g, 'box', eyeC, [x - es * 0.28, ey, z], [es * 0.7, es * 0.22, 0.01], [0, 0, 0.6]); add(g, 'box', eyeC, [x + es * 0.28, ey, z], [es * 0.7, es * 0.22, 0.01], [0, 0, -0.6]); break;
      case 'sleepy': add(g, 'box', eyeC, [x, ey - es * 0.15, z], [es * 1.2, es * 0.22, 0.01]); break;
      case 'cat': add(g, 'box', '#a3e635', [x, ey, z - 0.002], [es * 1.1, es * 1.3, 0.008]); add(g, 'box', eyeC, [x, ey, z + 0.003], [es * 0.3, es * 1.2, 0.008]); break;
      case 'star': add(g, 'star', '#facc15', [x, ey, z], [es * 1.7, es * 1.7, 0.05]); break;
      case 'heart': add(g, 'heart', '#f43f5e', [x, ey, z], [es * 1.6, es * 1.6, 0.05]); break;
      case 'dot': add(g, 'box', eyeC, [x, ey, z], [es * 0.55, es * 0.55, 0.01]); break;
      default: add(g, 'box', eyeC, [x, ey, z], [es, es * 1.2, 0.01]); add(g, 'box', WHITE, [x + es * 0.22, ey + es * 0.3, z + 0.006], [es * 0.3, es * 0.3, 0.006], [0, 0, 0], { basic: true });
    }
  };
  const style = av.eyes || 'round';
  if (style === 'cool') {
    add(g, 'box', '#111827', [0, ey, z + 0.004], [dx * 2 + es * 2.4, es * 1.3, 0.012]);
  } else if (style === 'wink') { eye(-dx, 'round'); eye(dx, 'happy'); } else { eye(-dx, style); eye(dx, style); }
  // คิ้ว
  const by = ey + es * 1.35, bc = isBunny ? shade(safeHex(av.fur_color, '#ffffff'), -70) : shade(safeHex(av.hair_color, '#3f2a1e'), -10);
  const browR = { soft: 0.12, thick: 0, angry: -0.35, worried: 0.35 }[av.brows];
  if (av.brows !== 'none' && browR !== undefined) {
    const th = av.brows === 'thick' ? es * 0.42 : es * 0.25;
    add(g, 'box', bc, [-dx, by, z], [es * 1.3, th, 0.01], [0, 0, browR]);
    add(g, 'box', bc, [dx, by, z], [es * 1.3, th, 0.01], [0, 0, -browR]);
  }
  // ปาก
  const my = F.mouthY, mc = '#7f1d1d', mw = F.mw;
  switch (av.mouth) {
    case 'grin': add(g, 'box', mc, [0, my, z], [mw * 1.3, mw * 0.55, 0.01]); add(g, 'box', WHITE, [0, my + mw * 0.12, z + 0.004], [mw * 1.1, mw * 0.2, 0.006], [0, 0, 0], { basic: true }); break;
    case 'cat': add(g, 'torus', mc, [-mw * 0.25, my, z], [mw * 0.5, mw * 0.5, 0.2], [0, 0, Math.PI], { a: 0.14, b: Math.PI }); add(g, 'torus', mc, [mw * 0.25, my, z], [mw * 0.5, mw * 0.5, 0.2], [0, 0, Math.PI], { a: 0.14, b: Math.PI }); break;
    case 'o': add(g, 'torus', mc, [0, my, z], [mw * 0.55, mw * 0.55, 0.2], [0, 0, 0], { a: 0.2 }); break;
    case 'tongue': add(g, 'torus', mc, [0, my + mw * 0.15, z], [mw, mw, 0.2], [0, 0, Math.PI], { a: 0.1, b: Math.PI }); add(g, 'box', '#fb7185', [0, my - mw * 0.25, z + 0.002], [mw * 0.4, mw * 0.4, 0.01]); break;
    case 'smirk': add(g, 'torus', mc, [mw * 0.2, my, z], [mw * 0.8, mw * 0.8, 0.2], [0, 0, Math.PI + 0.35], { a: 0.1, b: Math.PI * 0.7 }); break;
    case 'flat': add(g, 'box', mc, [0, my, z], [mw * 0.9, mw * 0.14, 0.01]); break;
    default: add(g, 'torus', mc, [0, my + mw * 0.15, z], [mw, mw, 0.2], [0, 0, Math.PI], { a: 0.1, b: Math.PI });
  }
  if (av.blush !== false || vibe.blush) {
    add(g, 'box', PINK, [-dx * 1.55, my + mw * 0.3, z - 0.001], [es * 1.4, es * 0.65, 0.008], [0, 0, 0], { op: vibe.blush ? 0.95 : 0.75 });
    add(g, 'box', PINK, [dx * 1.55, my + mw * 0.3, z - 0.001], [es * 1.4, es * 0.65, 0.008], [0, 0, 0], { op: vibe.blush ? 0.95 : 0.75 });
  }
  if (isBunny) {
    add(g, 'box', '#fb7185', [0, my + mw * 0.75, z + 0.003], [mw * 0.45, mw * 0.32, 0.012]);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) add(g, 'box', '#94a3b8', [sx * dx * 1.9, my + mw * 0.6, z - 0.004], [0.05, 0.003, 0.003], [0, sx * 0.25, sx * sy * 0.15]);
  }
}

// ── ผม (เฉพาะคน) ──
function buildHair(g, code, colIn, F) {
  const c = safeHex(colIn, '#3f2a1e'), c2 = shade(c, -18);
  const { cy, top, front, w, d } = F;
  const cap = (h = 0.07) => add(g, 'box', c, [0, top - h / 2 + 0.012, -0.004], [w + 0.02, h, d + 0.016]);
  const back = (len) => add(g, 'box', c, [0, top - len / 2, -d / 2 - 0.012], [w + 0.02, len, 0.03]);
  const sides = (len) => { for (const sx of [-1, 1]) add(g, 'box', c, [sx * (w / 2 + 0.01), top - len / 2, -0.01], [0.022, len, d - 0.02]); };
  const fringe = (wid = w, tilt = 0, x = 0) => add(g, 'box', c2, [x, top - 0.026, front + 0.008], [wid, 0.038, 0.024], [0, 0, tilt]);
  switch (code) {
    case 'hair_long_wave': case 'hair_long_straight':
      cap(); fringe(); sides(0.2); back(0.33);
      if (code === 'hair_long_wave') for (let i = 0; i < 3; i++) add(g, 'box', c2, [(-1 + i) * 0.07, top - 0.31, -d / 2 - 0.02], [0.06, 0.06, 0.03], [0, 0, 0.4]);
      break;
    case 'hair_bob_cute': cap(); fringe(w + 0.01); sides(0.14); back(0.15); break;
    case 'hair_spiky_cool':
      cap(0.06); fringe(w * 0.8, -0.15);
      for (let i = 0; i < 5; i++) add(g, 'cone', c, [(-2 + i) * 0.045, top + 0.035, -0.01 - Math.abs(i - 2) * 0.012], [0.05, 0.09, 0.05], [-0.25, 0, (i - 2) * 0.25], { a: 4 });
      break;
    case 'hair_twintail':
      cap(); fringe(); back(0.1);
      for (const sx of [-1, 1]) {
        add(g, 'cyl', c, [sx * (w / 2 + 0.04), cy - 0.04, -0.03], [0.055, 0.2, 0.055], [0, 0, sx * 0.25], { a: 6 });
        add(g, 'box', '#f472b6', [sx * (w / 2 + 0.02), cy + 0.06, -0.03], [0.03, 0.03, 0.03]);
      }
      break;
    case 'hair_wolf':
      cap(); fringe(w, 0.05); back(0.2);
      for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) add(g, 'cone', c, [sx * (w / 2 + 0.012), top - 0.09 - i * 0.06, -0.02], [0.04, 0.08, 0.04], [0, 0, sx * (2.6 + i * 0.2)], { a: 4 });
      break;
    case 'hair_ponytail':
      cap(); fringe(); back(0.1);
      add(g, 'box', c, [0, cy - 0.01, -d / 2 - 0.05], [0.06, 0.2, 0.055], [0.3, 0, 0]);
      add(g, 'box', '#f472b6', [0, cy + 0.07, -d / 2 - 0.02], [0.05, 0.03, 0.03]);
      break;
    case 'hair_pixie': cap(0.06); add(g, 'box', c2, [-0.03, top - 0.03, front + 0.008], [w * 0.75, 0.05, 0.026], [0, 0, 0.25]); back(0.08); break;
    case 'hair_side_swept': cap(); add(g, 'box', c2, [0.02, top - 0.045, front + 0.009], [w + 0.02, 0.06, 0.026], [0, 0, -0.3]); sides(0.1); back(0.12); break;
    case 'hair_bun_top': cap(); fringe(); back(0.1); add(g, 'ico', c, [0, top + 0.04, -0.03], [0.1, 0.09, 0.1], [0, 0, 0], { flat: true }); break;
    case 'hair_braid':
      cap(); fringe(); back(0.1);
      for (let i = 0; i < 5; i++) add(g, 'box', i % 2 ? c2 : c, [0, cy - 0.04 - i * 0.045, -d / 2 - 0.035], [0.05, 0.05, 0.045], [0, 0, i % 2 ? 0.3 : -0.3]);
      break;
    case 'hair_curly_afro': add(g, 'ico', c, [0, cy + 0.06, -0.045], [w + 0.13, 0.3, d + 0.04], [0, 0, 0], { flat: true }); break;
    case 'hair_mohawk': for (let i = 0; i < 5; i++) add(g, 'cone', c, [0, top + 0.03, d / 2 - 0.02 - i * 0.05], [0.04, 0.09, 0.05], [-0.2, 0, 0], { a: 4 }); break;
    default: cap(); fringe(); sides(0.08); back(0.12); // short_neat
  }
}

// ── หมวก / แว่น / คอ / หลัง (ใช้ได้ทั้ง 2 ร่าง) ──
function buildHat(g, code, F) {
  const { top, front, w, d, cy } = F;
  switch (code) {
    case 'hat_bunny_ears': for (const sx of [-1, 1]) { add(g, 'box', WHITE, [sx * 0.055, top + 0.09, 0], [0.05, 0.17, 0.03], [0, 0, sx * -0.12]); add(g, 'box', PINK, [sx * 0.055, top + 0.09, 0.016], [0.026, 0.12, 0.005], [0, 0, sx * -0.12]); } add(g, 'box', WHITE, [0, top + 0.005, 0], [w + 0.01, 0.02, 0.04]); break;
    case 'hat_headset': add(g, 'torus', DARK, [0, cy + 0.01, 0], [w + 0.04, w + 0.06, 0.4], [0, Math.PI / 2, 0], { a: 0.06, b: Math.PI }); for (const sx of [-1, 1]) add(g, 'box', '#06b6d4', [sx * (w / 2 + 0.02), cy, 0], [0.03, 0.07, 0.06]); add(g, 'box', DARK, [-(w / 2 + 0.02), cy - 0.05, 0.05], [0.01, 0.01, 0.09], [0.4, 0, 0]); break;
    case 'hat_crown_gold': add(g, 'cyl', GOLD, [0, top + 0.03, 0], [w * 0.8, 0.05, d * 0.8], [0, 0, 0], { a: 8 }); for (let i = 0; i < 5; i++) { const t = (i / 5) * Math.PI * 2; add(g, 'cone', GOLD, [Math.sin(t) * w * 0.36, top + 0.075, Math.cos(t) * d * 0.36], [0.035, 0.05, 0.035], [0, 0, 0], { a: 4 }); } add(g, 'ico', '#ef4444', [0, top + 0.035, d * 0.4], [0.025, 0.025, 0.02]); break;
    case 'hat_straw': add(g, 'cyl', '#e9c46a', [0, top + 0.005, 0], [w + 0.17, 0.012, d + 0.17], [0, 0, 0], { a: 12 }); add(g, 'cyl', '#e9c46a', [0, top + 0.04, 0], [w * 0.85, 0.07, d * 0.85], [0, 0, 0], { a: 10 }); add(g, 'cyl', '#ef4444', [0, top + 0.015, 0], [w * 0.87, 0.02, d * 0.87], [0, 0, 0], { a: 10 }); break;
    case 'hat_cap': add(g, 'box', '#14b8a6', [0, top + 0.02, -0.005], [w + 0.02, 0.05, d + 0.02]); add(g, 'box', '#0f766e', [0, top + 0.002, front + 0.05], [w * 0.8, 0.01, 0.1]); break;
    case 'hat_beanie': add(g, 'box', '#ef4444', [0, top + 0.01, -0.005], [w + 0.03, 0.08, d + 0.03]); add(g, 'box', '#b91c1c', [0, top - 0.025, -0.005], [w + 0.035, 0.03, d + 0.035]); add(g, 'ico', WHITE, [0, top + 0.07, 0], [0.05, 0.05, 0.05], [0, 0, 0], { flat: true }); break;
    case 'hat_party': add(g, 'cone', '#a855f7', [0.02, top + 0.08, 0], [0.11, 0.17, 0.11], [0, 0, -0.15], { a: 8 }); add(g, 'ico', '#facc15', [0.035, top + 0.17, 0], [0.04, 0.04, 0.04], [0, 0, 0], { flat: true }); add(g, 'cyl', '#facc15', [0.006, top + 0.04, 0], [0.085, 0.015, 0.085], [0, 0, -0.15], { a: 8 }); break;
    case 'hat_beret': add(g, 'cyl', '#be123c', [0.02, top + 0.015, 0], [w + 0.03, 0.03, d + 0.03], [0, 0, -0.18], { a: 12 }); add(g, 'box', '#881337', [0.03, top + 0.04, 0], [0.012, 0.02, 0.012]); break;
    case 'hat_chef': add(g, 'cyl', WHITE, [0, top + 0.02, 0], [w * 0.95, 0.05, d * 0.95], [0, 0, 0], { a: 10 }); add(g, 'ico', WHITE, [0, top + 0.1, 0], [w * 1.05, 0.14, d * 1.05], [0, 0, 0], { flat: true }); break;
    case 'hat_flower_crown': { const cols = ['#f472b6', '#facc15', '#a78bfa', '#fb7185', WHITE, '#34d399']; for (let i = 0; i < 9; i++) { const t = (i / 9) * Math.PI * 2; add(g, 'ico', cols[i % cols.length], [Math.sin(t) * (w / 2 + 0.005), top - 0.005, Math.cos(t) * (d / 2 + 0.005)], [0.04, 0.035, 0.04], [0, 0, 0], { flat: true }); } break; }
    case 'hat_cat_ears': for (const sx of [-1, 1]) { add(g, 'cone', '#1f2937', [sx * 0.065, top + 0.04, 0], [0.07, 0.08, 0.04], [0, 0, sx * -0.2], { a: 4 }); add(g, 'cone', PINK, [sx * 0.065, top + 0.035, 0.012], [0.035, 0.05, 0.02], [0, 0, sx * -0.2], { a: 4 }); } break;
    case 'hat_santa': add(g, 'cone', '#dc2626', [0.03, top + 0.08, -0.01], [w * 0.95, 0.17, d * 0.95], [0, 0, -0.35], { a: 10 }); add(g, 'cyl', WHITE, [0, top + 0.005, -0.005], [w + 0.03, 0.035, d + 0.03], [0, 0, 0], { a: 12 }); add(g, 'ico', WHITE, [0.09, top + 0.14, -0.01], [0.05, 0.05, 0.05], [0, 0, 0], { flat: true }); break;
    case 'hat_witch': add(g, 'cyl', '#312e81', [0, top + 0.005, 0], [w + 0.18, 0.012, d + 0.18], [0, 0, 0], { a: 12 }); add(g, 'cone', '#312e81', [0, top + 0.11, -0.01], [w * 0.75, 0.22, d * 0.75], [-0.15, 0, 0], { a: 8 }); add(g, 'cyl', '#a855f7', [0, top + 0.02, 0], [w * 0.77, 0.025, d * 0.77], [0, 0, 0], { a: 8 }); break;
    case 'hat_halo': add(g, 'torus', '#fde047', [0, top + 0.07, 0], [w * 0.7, w * 0.7, 0.5], [Math.PI / 2, 0, 0], { a: 0.08, basic: true }); break;
    default:
  }
}
function buildGlasses(g, code, F) {
  const { eyeY: y, front, dx } = F, z = front + 0.014;
  switch (code) {
    case 'glasses_round': for (const sx of [-1, 1]) add(g, 'torus', DARK, [sx * dx, y, z], [0.05, 0.05, 0.3], [0, 0, 0], { a: 0.12 }); add(g, 'box', DARK, [0, y, z], [dx * 0.7, 0.006, 0.006]); break;
    case 'glasses_square': for (const sx of [-1, 1]) { add(g, 'box', DARK, [sx * dx, y + 0.022, z], [0.055, 0.008, 0.008]); add(g, 'box', DARK, [sx * dx, y - 0.022, z], [0.055, 0.008, 0.008]); add(g, 'box', DARK, [sx * (dx + 0.026), y, z], [0.008, 0.05, 0.008]); add(g, 'box', DARK, [sx * (dx - 0.026), y, z], [0.008, 0.05, 0.008]); } break;
    case 'glasses_sun': for (const sx of [-1, 1]) add(g, 'box', '#0f172a', [sx * dx, y, z], [0.058, 0.042, 0.01]); add(g, 'box', '#0f172a', [0, y + 0.012, z], [dx, 0.007, 0.007]); break;
    case 'glasses_heart': for (const sx of [-1, 1]) add(g, 'heart', '#ec4899', [sx * dx, y, z], [0.065, 0.065, 0.03], [0, 0, 0], { op: 0.9 }); add(g, 'box', '#ec4899', [0, y + 0.01, z], [dx * 0.6, 0.006, 0.006]); break;
    case 'glasses_star': for (const sx of [-1, 1]) add(g, 'star', '#facc15', [sx * dx, y, z], [0.075, 0.075, 0.03]); add(g, 'box', '#eab308', [0, y + 0.01, z], [dx * 0.6, 0.006, 0.006]); break;
    case 'glasses_monocle': add(g, 'torus', GOLD, [dx, y, z], [0.055, 0.055, 0.3], [0, 0, 0], { a: 0.12 }); add(g, 'box', GOLD, [dx + 0.02, y - 0.06, z - 0.004], [0.004, 0.07, 0.004], [0, 0, 0.3]); break;
    default:
  }
}
function buildNeck(g, code, N, fallbackScarf) {
  const { y, rx, rz } = N;
  const scarf = (col) => {
    add(g, 'torus', col, [0, y, 0], [rx * 2, rz * 2, 1.6], [Math.PI / 2, 0, 0], { a: 0.11 });
    add(g, 'box', shade(col, -15), [rx * 0.45, y - 0.05, rz + 0.01], [0.04, 0.09, 0.016], [0, 0, 0.12]);
  };
  switch (code) {
    case 'acc_scarf_mint': scarf('#14b8a6'); break;
    case 'acc_scarf_red': scarf('#dc2626'); break;
    case 'acc_bowtie': for (const sx of [-1, 1]) add(g, 'cone', '#dc2626', [sx * 0.024, y - 0.01, rz + 0.012], [0.032, 0.045, 0.02], [0, 0, sx * Math.PI / 2], { a: 4 }); add(g, 'box', '#991b1b', [0, y - 0.01, rz + 0.015], [0.016, 0.016, 0.016]); break;
    case 'acc_tie': add(g, 'box', '#1d4ed8', [0, y - 0.015, rz + 0.008], [0.025, 0.02, 0.012]); add(g, 'box', '#1d4ed8', [0, y - 0.075, rz + 0.008], [0.03, 0.1, 0.01]); break;
    case 'acc_bell': add(g, 'torus', '#dc2626', [0, y, 0], [rx * 2, rz * 2, 1.2], [Math.PI / 2, 0, 0], { a: 0.07 }); add(g, 'ico', GOLD, [0, y - 0.03, rz + 0.02], [0.04, 0.04, 0.04], [0, 0, 0], { flat: true }); break;
    case 'acc_lei': { const cols = ['#f472b6', '#facc15', '#fb923c', WHITE]; for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; add(g, 'ico', cols[i % 4], [Math.sin(t) * rx * 1.05, y - 0.01 - Math.max(0, Math.cos(t)) * 0.03, Math.cos(t) * rz * 1.05], [0.032, 0.03, 0.032], [0, 0, 0], { flat: true }); } break; }
    case 'acc_necklace': add(g, 'torus', GOLD, [0, y - 0.01, 0.005], [rx * 2.05, rz * 2.05, 1], [Math.PI / 2 + 0.25, 0, 0], { a: 0.03 }); add(g, 'heart', '#ec4899', [0, y - 0.06, rz + 0.01], [0.03, 0.03, 0.01]); break;
    default: if (fallbackScarf) scarf(safeHex(fallbackScarf, '#14b8a6'));
  }
}
function buildBack(g, code, B) {
  const { y, z, w } = B;
  switch (code) {
    case 'back_backpack': add(g, 'box', '#f59e0b', [0, y, z - 0.045], [w * 0.8, 0.14, 0.07]); add(g, 'box', '#b45309', [0, y - 0.03, z - 0.083], [w * 0.55, 0.06, 0.012]); break;
    case 'back_guitar': add(g, 'ico', '#b45309', [0.02, y - 0.04, z - 0.035], [0.13, 0.15, 0.04], [0, 0, 0.5], { flat: true }); add(g, 'box', '#78350f', [-0.06, y + 0.08, z - 0.035], [0.025, 0.2, 0.015], [0, 0, 0.5]); break;
    case 'back_cape': add(g, 'box', '#dc2626', [0, y - 0.05, z - 0.018], [w * 1.1, 0.26, 0.012], [0.12, 0, 0]); break;
    case 'back_bat': for (const sx of [-1, 1]) add(g, 'bat', '#4c1d95', [sx * 0.03, y, z - 0.03], [sx * 0.22, 0.22, 0.5], [0, sx * 0.35, 0]); break;
    case 'back_angel': for (const sx of [-1, 1]) add(g, 'wing', WHITE, [sx * 0.03, y - 0.02, z - 0.03], [sx * 0.24, 0.24, 0.5], [0, sx * 0.35, 0]); break;
    case 'back_fairy': for (const sx of [-1, 1]) add(g, 'wing', '#a5f3fc', [sx * 0.03, y, z - 0.03], [sx * 0.2, 0.26, 0.4], [0, sx * 0.4, 0.2 * sx], { op: 0.7 }); break;
    default:
  }
}

// ── เสื้อ / กางเกง / รองเท้า (คน) ──
function buildTop(torso, armL, armR, av, T, skin) {
  const code = av.top || 'top_tee_basic', col = safeHex(av.top_color, '#14b8a6');
  const { tw, th, td, y0 } = T, yc = y0 + th / 2;
  const box = (c, p, s, r) => add(torso, 'box', c, p, s, r);
  let body = col, sleeve = col, full = LONG_SLEEVE.has(code), arms = true;
  switch (code) {
    case 'top_tank': arms = false; box(col, [0, yc, 0], [tw, th, td]); box(skin, [0, y0 + th - 0.02, td / 2 + 0.001], [tw * 0.45, 0.035, 0.004]); break;
    case 'top_lab_coat': body = WHITE; sleeve = WHITE; box(WHITE, [0, yc - 0.04, 0], [tw + 0.012, th + 0.08, td + 0.012]); box(col, [0, yc + 0.03, td / 2 + 0.008], [tw * 0.3, th * 0.55, 0.004]); box('#cbd5e1', [tw * 0.25, yc, td / 2 + 0.008], [0.035, 0.03, 0.004]); break;
    case 'top_hoodie_cozy': box(col, [0, yc, 0], [tw + 0.01, th, td + 0.01]); box(shade(col, -20), [0, y0 + th + 0.02, -td / 2 - 0.01], [tw * 0.8, 0.07, 0.04]); box(shade(col, -15), [0, yc - 0.035, td / 2 + 0.006], [tw * 0.6, 0.05, 0.004]); break;
    case 'top_suit_exec': body = '#1e293b'; sleeve = '#1e293b'; box('#1e293b', [0, yc, 0], [tw + 0.008, th, td + 0.008]); box(WHITE, [0, y0 + th - 0.04, td / 2 + 0.006], [tw * 0.3, 0.08, 0.004], [0, 0, 0]); box(col, [0, y0 + th - 0.07, td / 2 + 0.009], [0.022, 0.09, 0.004]); break;
    case 'top_dress_pastel': box(col, [0, yc, 0], [tw, th, td]); add(torso, 'flare', col, [0, y0 - 0.06, 0], [tw * 1.5, 0.13, td * 1.6], [0, 0, 0], { a: 0.62 }); box(WHITE, [0, y0 + 0.01, 0], [tw + 0.005, 0.02, td + 0.005]); break;
    case 'top_polo': box(col, [0, yc, 0], [tw, th, td]); for (const sx of [-1, 1]) box(shade(col, -25), [sx * 0.03, y0 + th - 0.005, td / 2 + 0.006], [0.05, 0.02, 0.008], [0, 0, sx * 0.4]); break;
    case 'top_sweater_stripe': for (let i = 0; i < 5; i++) box(i % 2 ? WHITE : col, [0, y0 + th * (i + 0.5) / 5, 0], [tw + 0.006, th / 5 + 0.001, td + 0.006]); sleeve = col; break;
    case 'top_cardigan': box(WHITE, [0, yc, 0], [tw, th, td]); for (const sx of [-1, 1]) box(col, [sx * tw * 0.3, yc, 0.002], [tw * 0.42, th, td + 0.008]); for (let i = 0; i < 3; i++) box(GOLD, [tw * 0.1, y0 + 0.04 + i * 0.045, td / 2 + 0.008], [0.012, 0.012, 0.006]); break;
    case 'top_overalls': box(col, [0, yc, 0], [tw, th, td]); box(DENIM, [0, y0 + th * 0.35, td / 2 + 0.004], [tw * 0.7, th * 0.6, 0.008]); for (const sx of [-1, 1]) box(DENIM, [sx * tw * 0.28, y0 + th * 0.8, 0], [0.025, th * 0.45, td + 0.012]); box(DENIM, [0, y0 + 0.015, 0], [tw + 0.008, 0.04, td + 0.008]); break;
    case 'top_jersey_sb': box(col, [0, yc, 0], [tw, th, td]); box(WHITE, [0, yc, td / 2 + 0.004], [tw * 0.42, th * 0.45, 0.004]); box(col, [0, yc, td / 2 + 0.007], [tw * 0.14, th * 0.3, 0.004]); box(WHITE, [0, y0 + th - 0.01, 0], [tw + 0.006, 0.02, td + 0.006]); break;
    case 'top_chef': body = WHITE; sleeve = WHITE; box(WHITE, [0, yc, 0], [tw + 0.006, th, td + 0.006]); for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) box('#94a3b8', [sx * tw * 0.18, y0 + 0.04 + i * 0.05, td / 2 + 0.006], [0.014, 0.014, 0.006]); box(col, [0, y0 + th + 0.005, 0], [tw * 0.6, 0.03, td + 0.012]); break;
    case 'top_sailor': body = WHITE; sleeve = WHITE; box(WHITE, [0, yc, 0], [tw, th, td]); box('#1e3a8a', [0, y0 + th - 0.03, -td / 2 - 0.004], [tw + 0.01, 0.07, 0.01]); box('#dc2626', [0, y0 + th - 0.06, td / 2 + 0.006], [0.04, 0.04, 0.008], [0, 0, Math.PI / 4]); break;
    case 'top_yukata': box(col, [0, yc, 0], [tw + 0.008, th, td + 0.008]); box(shade(col, 30), [0, y0 + th - 0.05, td / 2 + 0.006], [0.02, 0.11, 0.004], [0, 0, 0.5]); box('#be123c', [0, y0 + 0.03, 0], [tw + 0.014, 0.04, td + 0.014]); break;
    default: box(col, [0, yc, 0], [tw, th, td]); // tee
  }
  // แขน: ยาว = ผ้าตลอดแขน · สั้น = ผ้าครึ่งบน · ไม่มีแขน = ผิว
  for (const arm of [armL, armR]) {
    const L = T.armLen, aw = T.armW;
    if (!arms) add(arm, 'box', skin, [0, -L / 2, 0], [aw, L, aw]);
    else if (full) { add(arm, 'box', sleeve, [0, -L * 0.45, 0], [aw + 0.006, L * 0.9, aw + 0.006]); add(arm, 'box', skin, [0, -L * 0.95, 0], [aw * 0.85, L * 0.12, aw * 0.85]); }
    else { add(arm, 'box', sleeve, [0, -L * 0.22, 0], [aw + 0.008, L * 0.44, aw + 0.008]); add(arm, 'box', skin, [0, -L * 0.7, 0], [aw, L * 0.6, aw]); }
  }
  return { body };
}
function buildLegs(legL, legR, hips, av, T, skin) {
  const b = av.bottom || 'bottom_jeans', col = safeHex(av.bottom_color, '#1e3a8a');
  const top = av.top || '';
  const L = T.legLen, lw = T.legW;
  const robe = top === 'top_yukata' ? safeHex(av.top_color, '#14b8a6') : null;
  const overall = top === 'top_overalls';
  const dress = top === 'top_dress_pastel';
  for (const leg of [legL, legR]) {
    const c = robe || (overall ? DENIM : col);
    if (robe) add(leg, 'box', c, [0, -L * 0.45, 0], [lw + 0.012, L * 0.9, lw + 0.012]);
    else if (dress || b === 'bottom_skirt' || b === 'bottom_long_skirt') add(leg, 'box', skin, [0, -L / 2, 0], [lw * 0.85, L, lw * 0.85]);
    else if (b === 'bottom_shorts') { add(leg, 'box', c, [0, -L * 0.22, 0], [lw + 0.008, L * 0.44, lw + 0.008]); add(leg, 'box', skin, [0, -L * 0.72, 0], [lw * 0.85, L * 0.56, lw * 0.85]); }
    else {
      add(leg, 'box', c, [0, -L / 2, 0], [lw, L, lw]);
      if (b === 'bottom_sweatpants') add(leg, 'box', shade(c, -20), [0, -L + 0.02, 0], [lw + 0.006, 0.025, lw + 0.006]);
      if (b === 'bottom_cargo') add(leg, 'box', shade(c, -18), [leg === legL ? -lw / 2 - 0.004 : lw / 2 + 0.004, -L * 0.45, 0], [0.008, 0.05, 0.04]);
      if (b === 'bottom_slacks') add(leg, 'box', shade(c, -25), [0, -L / 2, lw / 2 + 0.001], [0.004, L * 0.9, 0.004]);
    }
    buildShoe(leg, av, T, skin);
  }
  if (!robe && !dress) {
    if (b === 'bottom_skirt') add(hips, 'flare', col, [0, -0.04, 0], [T.tw * 1.45, 0.09, T.td * 1.5], [0, 0, 0], { a: 0.7 });
    else if (b === 'bottom_long_skirt') add(hips, 'flare', col, [0, -0.085, 0], [T.tw * 1.6, 0.17, T.td * 1.7], [0, 0, 0], { a: 0.62 });
    else add(hips, 'box', overall ? DENIM : col, [0, -0.015, 0], [T.tw, 0.035, T.td]);
  }
  if (top === 'top_lab_coat') add(hips, 'box', WHITE, [0, -0.04, 0], [T.tw + 0.016, 0.08, T.td + 0.016]);
}
function buildShoe(leg, av, T) {
  const s = av.shoes || 'shoes_sneaker', c = safeHex(av.shoes_color, '#f8fafc');
  const y = -T.legLen, lw = T.legW, f = 0.018;
  const sole = (col, h = 0.015) => add(leg, 'box', col, [0, y + h / 2 - 0.01, f], [lw + 0.012, h, lw + 0.05]);
  switch (s) {
    case 'shoes_boots': add(leg, 'box', '#78350f', [0, y + 0.03, 0.008], [lw + 0.014, 0.07, lw + 0.03]); sole('#3f2a1e'); break;
    case 'shoes_sandals': sole('#a16207', 0.012); add(leg, 'box', '#a16207', [0, y + 0.012, f + 0.005], [lw + 0.01, 0.008, 0.012]); break;
    case 'shoes_loafers': add(leg, 'box', '#3f2a1e', [0, y + 0.012, f], [lw + 0.01, 0.025, lw + 0.045]); add(leg, 'box', GOLD, [0, y + 0.024, f + 0.02], [lw * 0.5, 0.005, 0.008]); break;
    case 'shoes_hightop': add(leg, 'box', c, [0, y + 0.025, 0.012], [lw + 0.014, 0.06, lw + 0.04]); sole(WHITE); add(leg, 'box', '#ef4444', [lw / 2 + 0.008, y + 0.03, 0], [0.003, 0.025, 0.025]); break;
    case 'shoes_heels': add(leg, 'box', '#be123c', [0, y + 0.012, f + 0.005], [lw + 0.006, 0.018, lw + 0.04]); add(leg, 'box', '#be123c', [0, y - 0.004, -lw * 0.35], [0.012, 0.03, 0.012]); break;
    case 'shoes_bunny_slippers': add(leg, 'box', WHITE, [0, y + 0.014, f], [lw + 0.025, 0.035, lw + 0.06]); for (const sx of [-1, 1]) add(leg, 'box', WHITE, [sx * 0.012, y + 0.045, f + 0.02], [0.012, 0.035, 0.008], [0, 0, sx * 0.25]); add(leg, 'box', PINK, [0, y + 0.02, f + lw / 2 + 0.03], [0.012, 0.01, 0.004]); break;
    default: add(leg, 'box', c, [0, y + 0.016, f], [lw + 0.012, 0.03, lw + 0.045]); sole(WHITE, 0.012); // sneaker
  }
}

// ── ข้อความลอย (ป้ายชื่อ / อีโมจิ) เป็น Sprite ──
const TEX = new Map();
function textTex(text, { bg = null, fg = '#fff', font = 34, pad = 16, border = null } = {}) {
  const k = `${text}|${bg}|${fg}|${font}|${border}`;
  if (TEX.has(k)) return TEX.get(k);
  const c = document.createElement('canvas'), x = c.getContext('2d');
  x.font = `700 ${font}px "Noto Sans Thai", "Segoe UI Emoji", system-ui, sans-serif`;
  const w = Math.ceil(Math.min(560, x.measureText(text).width + pad * 2)), h = Math.ceil(font * 1.55);
  c.width = w; c.height = h;
  x.font = `700 ${font}px "Noto Sans Thai", "Segoe UI Emoji", system-ui, sans-serif`;
  if (bg) { x.fillStyle = bg; x.beginPath(); x.roundRect(1, 1, w - 2, h - 2, h / 2); x.fill(); if (border) { x.strokeStyle = border; x.lineWidth = 3; x.stroke(); } }
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, w / 2, h / 2 + 1, w - pad);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData = { aspect: w / h };
  TEX.set(k, t);
  return t;
}
function sprite(tex, height) {
  const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const s = new THREE.Sprite(m);
  s.scale.set(height * tex.userData.aspect, height, 1);
  s.renderOrder = 5;
  return s;
}

// #0277 (P7): รวมชิ้นทึบทุกสีในข้อต่อเดียวเป็น mesh เดียว (สีเก็บในจุดยอด) → 1 ตัว ~10 draw call จากเดิม ~25
let VC_MAT = null;
function mergeVC(root, name) {
  root.updateMatrixWorld(true);
  const solid = [], rest = new THREE.Group();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m.isMeshLambertMaterial && !m.transparent) solid.push(o);
  });
  const out = new THREE.Group(); out.name = name;
  if (solid.length) {
    let nv = 0;
    const parts = solid.map((o) => { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry; nv += g.attributes.position.count; return { o, g, own: g !== o.geometry }; });
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
    const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    let ov = 0;
    for (const { o, g, own } of parts) {
      const P = g.attributes.position, N = g.attributes.normal, c = o.material.color;
      nm.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); pos.set([v.x, v.y, v.z], (ov + i) * 3);
        if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], (ov + i) * 3); }
        col.set([c.r, c.g, c.b], (ov + i) * 3);
      }
      ov += P.count;
      if (own) g.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeBoundingSphere();
    VC_MAT = VC_MAT || new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const mesh = new THREE.Mesh(g, VC_MAT); mesh.matrixAutoUpdate = false;
    out.add(mesh);
  }
  // ชิ้นโปร่งใส/ไม่รับแสง (แก้มแดง · ไฮไลต์ตา · ปีกนางฟ้า · วงรัศมี) รวมตามวัสดุแบบเดิม
  for (const o of root.children.slice()) if (o.isMesh && !(o.material.isMeshLambertMaterial && !o.material.transparent)) rest.add(o.clone());
  if (rest.children.length) { rest.matrixWorld.copy(root.matrixWorld); const m = mergeByMaterial(rest, name + '_fx'); for (const c of m.children.slice()) out.add(c); }
  return out;
}

/** สร้างร่างตัวละคร (ชิ้นส่วนแยกตามข้อต่อ แต่ละข้อต่อรวม mesh แล้ว) */
function buildRig(avIn) {
  const av = { ...DEFAULT_AV, ...(avIn || {}) };
  const bunny = av.mode !== 'human';
  const bw = BUILD_W[av.build] || 1;
  const vibe = VIBE3D[av.vibe] || VIBE3D.vibe_cheerful;
  const tmp = { torso: new THREE.Group(), head: new THREE.Group(), armL: new THREE.Group(), armR: new THREE.Group(), legL: new THREE.Group(), legR: new THREE.Group(), hips: new THREE.Group(), earL: new THREE.Group(), earR: new THREE.Group() };
  let J; // ตำแหน่งข้อต่อ
  if (bunny) {
    const fur = safeHex(av.fur_color, '#ffffff'), fur2 = shade(fur, -12), inner = PINK;
    const bwid = 0.21 * bw;
    J = { hipY: 0.07, shoulderY: 0.135, armX: bwid / 2 + 0.005, legX: 0.05, headY: 0.17, legLen: 0.07 };
    // เท้า (ข้อต่อขา)
    for (const [leg] of [[tmp.legL], [tmp.legR]]) { add(leg, 'box', fur2, [0, -0.045, 0.015], [0.07, 0.05, 0.1]); add(leg, 'box', inner, [0, -0.07, 0.066], [0.035, 0.012, 0.004]); }
    // ลำตัว + พุง + หาง
    add(tmp.torso, 'ico', fur, [0, 0.085, 0], [bwid, 0.2, 0.18], [0, 0, 0], { flat: true });
    add(tmp.torso, 'ico', shade(fur, 14), [0, 0.07, 0.05], [bwid * 0.62, 0.13, 0.1], [0, 0, 0], { flat: true });
    add(tmp.torso, 'ico', fur, [0, 0.03, -0.095], [0.07, 0.07, 0.07], [0, 0, 0], { flat: true });
    // แขน
    for (const arm of [tmp.armL, tmp.armR]) add(arm, 'box', fur, [0, -0.04, 0.01], [0.045, 0.085, 0.05]);
    // หัว
    const F = { cy: 0.1, top: 0.205, front: 0.112, w: 0.24, d: 0.22, eyeY: 0.115, dx: 0.052, es: 0.026, mouthY: 0.06, mw: 0.03 };
    add(tmp.head, 'ico', fur, [0, F.cy, 0], [0.25, 0.22, 0.22], [0, 0, 0], { flat: true });
    buildFace(tmp.head, av, F, true, vibe);
    if (av.hat !== 'hat_bunny_ears') for (const [ear, sx] of [[tmp.earL, -1], [tmp.earR, 1]]) { add(ear, 'box', fur, [0, 0.085, 0], [0.055, 0.17, 0.035]); add(ear, 'box', inner, [0, 0.085, 0.018], [0.028, 0.12, 0.005]); ear.userData.at = [sx * 0.055, 0.19, -0.01]; }
    buildGlasses(tmp.head, av.glasses, F);
    buildHat(tmp.head, av.hat, F);
    buildNeck(tmp.torso, av.acc, { y: 0.175, rx: bwid * 0.42, rz: 0.075 }, av.scarf_color);
    buildBack(tmp.torso, av.back, { y: 0.11, z: -0.07, w: bwid });
    J.F = F;
  } else {
    const skin = safeHex(av.skin, '#fde2c8');
    const tw = (av.gender === 'female' ? 0.155 : 0.172) * bw, td = 0.1 * Math.min(1.15, bw), th = 0.175;
    const T = { tw, td, th, y0: 0, armLen: 0.16, armW: 0.05, legLen: 0.175, legW: 0.062 * Math.min(1.12, bw) };
    J = { hipY: 0.19, shoulderY: th - 0.012, armX: tw / 2 + 0.03, legX: tw * 0.25, headY: th + 0.012, legLen: T.legLen, T };
    buildTop(tmp.torso, tmp.armL, tmp.armR, av, T, skin);
    buildLegs(tmp.legL, tmp.legR, tmp.hips, av, T, skin);
    add(tmp.torso, 'box', shade(skin, -10), [0, th + 0.008, 0], [0.05, 0.02, 0.05]);
    const F = { cy: 0.1, top: 0.2, front: 0.101, w: 0.22, d: 0.2, eyeY: 0.105, dx: 0.05, es: 0.024, mouthY: 0.055, mw: 0.028 };
    add(tmp.head, 'box', skin, [0, F.cy, 0], [F.w, 0.2, F.d]);
    for (const sx of [-1, 1]) add(tmp.head, 'box', skin, [sx * (F.w / 2 + 0.008), F.cy, 0], [0.016, 0.04, 0.03]);
    buildFace(tmp.head, av, F, false, vibe);
    buildHair(tmp.head, av.hair, av.hair_color, F);
    buildGlasses(tmp.head, av.glasses, F);
    buildHat(tmp.head, av.hat, F);
    buildNeck(tmp.torso, av.acc, { y: th - 0.005, rx: tw * 0.32, rz: td * 0.45 }, null);
    buildBack(tmp.torso, av.back, { y: th * 0.6, z: -td / 2, w: tw });
    J.F = F;
  }
  // รวม mesh ในแต่ละข้อต่อ
  const M = {};
  for (const k of Object.keys(tmp)) M[k] = tmp[k].children.length ? mergeVC(tmp[k], k) : new THREE.Group();
  // ประกอบโครง: root → body(bob) → hips → [legs] ; body → torso → [arms, head]
  const root = new THREE.Group(), body = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group();
  const armL = new THREE.Group(), armR = new THREE.Group(), legL = new THREE.Group(), legR = new THREE.Group(), earL = new THREE.Group(), earR = new THREE.Group();
  root.add(body);
  body.position.y = J.hipY;
  body.add(M.hips, torso, legL, legR);
  legL.position.set(-J.legX, 0, 0); legR.position.set(J.legX, 0, 0);
  legL.add(M.legL); legR.add(M.legR);
  torso.add(M.torso, armL, armR, head);
  armL.position.set(-J.armX, J.shoulderY, 0); armR.position.set(J.armX, J.shoulderY, 0);
  armL.add(M.armL); armR.add(M.armR);
  head.position.y = J.headY;
  head.add(M.head, earL, earR);
  if (tmp.earL.userData.at) earL.position.fromArray(tmp.earL.userData.at);
  if (tmp.earR.userData.at) earR.position.fromArray(tmp.earR.userData.at);
  earL.add(M.earL); earR.add(M.earR);
  const s = Math.max(0.85, Math.min(1.15, Number(av.height_scale) || 1)) * CHAR_SCALE;
  root.scale.setScalar(s);
  const topY = (J.hipY + J.headY + J.F.top + (bunny && av.hat !== 'hat_bunny_ears' ? 0.17 : 0.04)) * s;
  return { av, bunny, vibe, root, body, torso, head, armL, armR, legL, legR, earL, earR, J, scale: s, topY };
}

function disposeRig(r) {
  r?.root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
}

/**
 * ตัวละคร 3D หนึ่งตัว
 * @returns {{object3d:THREE.Group, setAvatar, setNick, setPose, setMoving, setMic, setFacing, setFx, update, height, dispose}}
 */
export function createCharacter3D(avIn, { nick = '', isMe = false, fx = true } = {}) {
  const group = new THREE.Group();
  group.name = 'character';
  let rig = null, pose = 'idle', moving = false, mic = false, showFx = fx, t = Math.random() * 10, walkPh = 0, far = false;
  let nameSp = null, micRing = null, aura = null, fog = null, zzz = null, emoteSp = null, emote = '', bubSp = null, bubUntil = 0;
  const fxSp = [];

  const clearDeco = () => {
    for (const o of [nameSp, micRing, aura, fog, zzz, emoteSp, ...fxSp]) { if (!o) continue; o.removeFromParent(); if (o.isSprite) o.material.dispose(); else if (o.material?.userData?.own) o.material.dispose(); }
    nameSp = micRing = aura = fog = zzz = emoteSp = null; fxSp.length = 0;
  };
  const decorate = () => {
    clearDeco();
    const av = rig.av;
    if (nick) {
      nameSp = sprite(textTex(`${VIBE_IC[av.vibe] || '✨'} ${nick}`, { bg: isMe ? 'rgba(15,118,110,.93)' : 'rgba(15,23,42,.84)', border: isMe ? 'rgba(253,224,71,.85)' : null, font: 30 }), 0.075);
      nameSp.position.y = rig.topY + 0.09;
      group.add(nameSp);
    }
    if (rig.vibe.aura) {
      const m = new THREE.MeshBasicMaterial({ color: rig.vibe.aura === 'rainbow' ? '#f43f5e' : rig.vibe.aura, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
      m.userData.own = true;
      aura = new THREE.Mesh(geo('ring'), m);
      aura.rotation.x = -Math.PI / 2; aura.position.y = 0.006; aura.scale.setScalar(0.36 * rig.scale);
      aura.renderOrder = 2;
      group.add(aura);
    }
    if (rig.vibe.fog) {
      const m = new THREE.MeshBasicMaterial({ color: '#7c3aed', transparent: true, opacity: 0.22, depthWrite: false });
      m.userData.own = true;
      fog = new THREE.Mesh(geo('disk'), m);
      fog.rotation.x = -Math.PI / 2; fog.position.y = 0.004; fog.scale.setScalar(0.42 * rig.scale);
      group.add(fog);
    }
    if (showFx) {
      rig.vibe.fx.slice(0, 3).forEach((e, i) => { const sp = sprite(textTex(e, { font: 40, pad: 6 }), 0.05); sp.userData.i = i; fxSp.push(sp); group.add(sp); });
    }
    const m = new THREE.MeshBasicMaterial({ color: '#10b981', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    m.userData.own = true;
    micRing = new THREE.Mesh(geo('ring'), m);
    micRing.rotation.x = -Math.PI / 2; micRing.position.y = 0.008; micRing.visible = mic;
    group.add(micRing);
    zzz = sprite(textTex('Zzz', { fg: '#bae6fd', font: 38, pad: 6 }), 0.05);
    zzz.visible = false;
    group.add(zzz);
    if (emote) { emoteSp = sprite(textTex(emote, { bg: 'rgba(255,255,255,.95)', fg: '#0f172a', font: 40, pad: 12 }), 0.075); group.add(emoteSp); }
  };
  const rebuild = (av) => {
    const old = rig;
    rig = buildRig(av);
    if (old) { old.root.removeFromParent(); disposeRig(old); }
    group.add(rig.root);
    decorate();
    applyPose();
  };

  // ท่าทาง: idle / walk / sit / lie(sleep) — sit/lie ให้ group อยู่ที่จุดนั่งพอดี (เอนจินวาง group ที่ความสูงเบาะ)
  function applyPose() {
    if (!rig) return;
    const { root, legL, legR, armL, armR, body } = rig;
    root.rotation.set(0, 0, 0); root.position.set(0, 0, 0);
    legL.rotation.set(0, 0, 0); legR.rotation.set(0, 0, 0); armL.rotation.set(0, 0, 0); armR.rotation.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
    if (pose === 'sit') {
      legL.rotation.x = legR.rotation.x = -Math.PI / 2;
      armL.rotation.x = armR.rotation.x = -0.35;
      root.position.y = -rig.J.hipY * rig.scale;
    } else if (pose === 'lie' || pose === 'sleep') {
      root.rotation.x = -Math.PI / 2;
      root.position.set(0, 0.06 * rig.scale, (rig.J.hipY + 0.05) * rig.scale);
      armL.rotation.z = 0.15; armR.rotation.z = -0.15;
    }
  }

  function update(dt) {
    if (!rig) return;
    t += dt;
    const { body, armL, armR, legL, legR, head, earL, earR, vibe } = rig;
    const anim = vibe.anim;
    if (pose === 'use') {
      // ใช้ของ: ยื่นมือไปข้างหน้าขยับเป็นจังหวะ (ทำอาหาร/พิมพ์งาน/ล้างมือ ฯลฯ)
      const k = Math.sin(t * 7);
      armL.rotation.x = -1.15 + k * 0.18; armR.rotation.x = -1.15 - k * 0.18;
      armL.rotation.z = armR.rotation.z = 0;
      legL.rotation.x = legR.rotation.x = 0;
      body.position.y = rig.J.hipY + Math.abs(k) * 0.004;
      body.rotation.z = 0; head.rotation.x = 0.15;
    } else if (pose === 'idle' || pose === 'walk') {
      if (moving) {
        walkPh += dt * 9;
        const sw = Math.sin(walkPh);
        legL.rotation.x = sw * 0.55; legR.rotation.x = -sw * 0.55;
        armL.rotation.x = -sw * 0.5; armR.rotation.x = sw * 0.5;
        body.position.y = rig.J.hipY + Math.abs(Math.cos(walkPh)) * 0.012;
        body.rotation.z = 0; head.rotation.x = 0;
      } else {
        legL.rotation.x += (0 - legL.rotation.x) * Math.min(1, dt * 12); legR.rotation.x += (0 - legR.rotation.x) * Math.min(1, dt * 12);
        armL.rotation.x += (0 - armL.rotation.x) * Math.min(1, dt * 12); armR.rotation.x += (0 - armR.rotation.x) * Math.min(1, dt * 12);
        let bob = 0, rz = 0, hx = 0;
        switch (anim) {
          case 'bounce': bob = Math.abs(Math.sin(t * 3.6)) * 0.018; break;
          case 'hyper': bob = Math.abs(Math.sin(t * 7.2)) * 0.026; break;
          case 'sway': rz = Math.sin(t * 1.55) * 0.06; break;
          case 'nod': hx = Math.max(0, Math.sin(t * 1.05)) * 0.22; break;
          case 'breathe': bob = Math.sin(t * 1.2) * 0.006; break;
          case 'float': bob = 0.03 + Math.sin(t * 2) * 0.014; break;
          case 'shy': rz = Math.sin(t * 2.6) * 0.04; hx = 0.08; break;
          default: bob = Math.sin(t * 2.4) * 0.005;
        }
        body.position.y = rig.J.hipY + bob;
        body.rotation.z = rz; head.rotation.x = hx;
        armL.rotation.z = -0.06 - Math.sin(t * 2) * 0.03; armR.rotation.z = 0.06 + Math.sin(t * 2) * 0.03;
      }
    }
    const wig = moving ? Math.sin(walkPh * 2) * 0.12 : Math.sin(t * 1.4) * 0.05;
    const droop = anim === 'nod' || pose === 'lie' || pose === 'sleep' ? 0.5 : 0;
    earL.rotation.z = 0.12 + wig + droop; earR.rotation.z = -0.12 - wig - droop;
    if (aura) {
      aura.scale.setScalar((0.36 + Math.sin(t * 3.3) * 0.02) * rig.scale);
      if (vibe.aura === 'rainbow') aura.material.color.setHSL((t * 0.15) % 1, 0.85, 0.6);
    }
    if (micRing?.visible) micRing.scale.setScalar((0.4 + Math.sin(t * 8) * 0.03) * rig.scale);
    const sleeping = pose === 'lie' || pose === 'sleep';
    for (const sp of fxSp) {
      const ph = ((t / 1.9) + sp.userData.i / 3) % 1;
      sp.visible = !sleeping && !far;
      if (far) continue;
      sp.position.set(Math.sin(ph * Math.PI * 2 + sp.userData.i * 2.1) * 0.09, rig.topY * 0.85 + ph * 0.15, 0.02);
      sp.material.opacity = Math.max(0, 1 - ph) * 0.95;
    }
    if (zzz) { zzz.visible = sleeping; if (sleeping) { const z = (t * 0.6) % 1; zzz.position.set(0.12, 0.18 + z * 0.12, 0); zzz.material.opacity = 1 - z; } }
    if (bubSp) { if (performance.now() > bubUntil) { bubSp.removeFromParent(); bubSp.material.dispose(); bubSp = null; } else bubSp.position.set(0, (sleeping ? 0.36 : rig.topY + (emoteSp ? 0.27 : 0.18)) + (pose === 'sit' ? -rig.J.hipY * rig.scale : 0), 0); }
    if (emoteSp) { emoteSp.position.set(0, (sleeping ? 0.32 : rig.topY + 0.17) + (pose === 'sit' ? -rig.J.hipY * rig.scale : 0) + Math.sin(t * 3) * 0.008, 0); }
    if (nameSp) nameSp.position.y = (sleeping ? 0.25 : rig.topY + 0.09) + (pose === 'sit' ? -rig.J.hipY * rig.scale : 0);
  }

  rebuild(avIn);
  return {
    object3d: group,
    get height() { return rig.topY; },
    get avatar() { return { ...rig.av }; },
    setAvatar: (av) => rebuild(av),
    setNick: (n) => { nick = n || ''; decorate(); },
    setPose: (p) => { pose = p === 'sleep' ? 'lie' : (p || 'idle'); if (pose === 'walk') { moving = true; pose = 'idle'; } applyPose(); },
    getPose: () => (moving ? 'walk' : pose),
    setMoving: (v) => { moving = !!v; },
    /** ระยะไกลจากกล้อง (#0277 P7): ซ่อนอีโมจิลอย/ออร่า ลดงานวาด */
    setFar: (v) => { v = !!v; if (v === far) return; far = v; if (aura) aura.visible = !far; if (fog) fog.visible = !far; },
    /** ฟองคำพูดเหนือหัว (แชท/สติ๊กเกอร์) แสดง ms มิลลิวินาที */
    setBubble: (text, ms = 5500) => {
      if (bubSp) { bubSp.removeFromParent(); bubSp.material.dispose(); bubSp = null; }
      const t = String(text || '').trim(); if (!t) return;
      const show = t.length > 28 ? t.slice(0, 27) + '…' : t;
      bubSp = sprite(textTex(show, { bg: 'rgba(255,255,255,.97)', fg: '#0f172a', font: 30, pad: 18, border: 'rgba(15,118,110,.55)' }), 0.085);
      bubUntil = performance.now() + ms;
      group.add(bubSp);
    },
    /** อีโมจิลอยเหนือหัว (เช่น 🍳 ตอนทำอาหาร) · '' = เอาออก */
    setEmote: (e) => { e = e || ''; if (e === emote) return; emote = e; decorate(); },
    setMic: (v) => { mic = !!v; if (micRing) micRing.visible = mic; },
    setFx: (v) => { showFx = !!v; decorate(); },
    /** หันหน้า: เรเดียนรอบแกน y (0 = +z) */
    setFacing: (rad) => { group.rotation.y = rad; },
    update,
    dispose: () => { if (bubSp) { bubSp.removeFromParent(); bubSp.material.dispose(); } clearDeco(); if (rig) { rig.root.removeFromParent(); disposeRig(rig); } group.removeFromParent(); },
  };
}

/** ชิ้นแต่งบ้านที่สร้างด้วยโค้ดชุดเดียวกับตัวละคร (asset_meta.m3d → proc) */
export function buildProcItem(proc, item) {
  if (proc === 'bunnyPlush') {
    const fur = item?.asset_meta?.tint?.fur || '#ffffff';
    const rig = buildRig({ mode: 'bunny', fur_color: fur, eyes: 'sparkle', mouth: 'cat', acc: 'acc_bowtie', vibe: 'vibe_cheerful', blush: true, height_scale: 1 });
    rig.legL.rotation.x = rig.legR.rotation.x = -Math.PI / 2;
    rig.armL.rotation.z = -0.5; rig.armR.rotation.z = 0.5;
    rig.root.position.y = -rig.J.hipY + 0.035;
    const wrap = new THREE.Group();
    rig.root.scale.setScalar(1.55);
    rig.root.position.set(0.25, (-rig.J.hipY + 0.035) * 1.55, 0.25);
    wrap.add(rig.root);
    wrap.updateMatrixWorld(true);
    return mergeByMaterial(wrap, 'bunny_plush');
  }
  return null;
}

/** พรีวิวตัวละคร 3D หมุนได้ (ใช้ในตู้เสื้อผ้า) — คืน null ถ้าเครื่องเปิด WebGL ไม่ได้ */
export function createAvatarPreview3D(container, avIn, { nick = '', walk = true } = {}) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return null; }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const cv = renderer.domElement;
  cv.className = 'wd-prev3d';
  cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab';
  container.appendChild(cv);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(1, 2, 2); scene.add(sun);
  const floor = new THREE.Mesh(geo('disk'), new THREE.MeshLambertMaterial({ color: '#0f766e', transparent: true, opacity: 0.35 }));
  floor.rotation.x = -Math.PI / 2; floor.scale.setScalar(0.6); scene.add(floor);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
  const ch = createCharacter3D(avIn, { nick, isMe: true });
  ch.setMoving(walk);
  scene.add(ch.object3d);
  let yaw = 0.35, alive = true, raf = 0, last = performance.now(), drag = null, autoSpin = true;
  const fit = () => {
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    const H = ch.height + 0.14, d = (H / 2) / Math.tan((cam.fov * Math.PI) / 360) * 1.15;
    cam.position.set(0, H * 0.55, d); cam.lookAt(0, H * 0.45, 0);
  };
  const ro = new ResizeObserver(fit); ro.observe(container); fit();
  cv.addEventListener('pointerdown', (e) => { drag = e.clientX; autoSpin = false; cv.setPointerCapture?.(e.pointerId); cv.style.cursor = 'grabbing'; });
  cv.addEventListener('pointermove', (e) => { if (drag === null) return; yaw += (e.clientX - drag) * 0.012; drag = e.clientX; });
  const end = () => { drag = null; cv.style.cursor = 'grab'; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  const loop = (now) => {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (autoSpin) yaw += dt * 0.5;
    ch.setFacing(yaw);
    ch.update(dt);
    renderer.render(scene, cam);
  };
  raf = requestAnimationFrame(loop);
  return {
    setAvatar: (av) => { ch.setAvatar(av); fit(); },
    setWalk: (v) => ch.setMoving(v),
    turn: () => { autoSpin = false; yaw += Math.PI / 2; },
    get el() { return cv; },
    dispose: () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); ch.dispose(); floor.material.dispose(); renderer.dispose(); renderer.forceContextLoss?.(); cv.remove(); },
  };
}
