// js/core/room_char3d.js — 🐰🧑 ตัวละคร 3D ของ My Room (Phase 3 · #0273)
//   สร้างด้วยโค้ดทั้งหมด สไตล์ low-poly สีเรียบ ให้เข้ากับโมเดล Kenney (ภาพ 3D-1) · ไม่มีเงาบนตัว
//   • ร่าง: น้องกระต่าย SB / ตัวละครคน (ชาย·หญิง·อิสระ) · รูปร่าง 3 แบบ · สูง/เตี้ย · สีผิว/สีขน
//   • ใบหน้า: ตา 11 แบบ + สีตา · คิ้ว 5 · ปาก 7 · แก้มแดง · หนวดกระต่าย
//   • ผม 14 ทรง + สี · เสื้อ 14 · กางเกง/กระโปรง 7 · รองเท้า 7 · หมวก 14 · แว่น 6 · คอ 7 · หลัง 6 (รวม 72 ชิ้น ครบทุกชิ้นในร้าน)
//   • บุคลิกภาพ 12 แบบ: ท่า idle ต่างกัน + ออร่าใต้เท้า + อีโมจิลอย · ท่า เดิน/นั่ง/นอน · ป้ายชื่อ · วงไมค์
//   • ชิ้นส่วนนิ่งในแต่ละข้อต่อรวม mesh ตามวัสดุ → ตัวละคร 1 ตัว ~15–25 draw call
//   #0277 (P7): setFar() ซ่อนเอฟเฟกต์เมื่ออยู่ไกลกล้อง
//   #0283 (Pack D · D4–D5): ทรงผมประกอบชิ้น (hair_m_*) · แฟชั่นเข้ารหัส (top_x_/bottom_x_/shoes_x_/hat_x_/glasses_x_/acc_x_/back_x_/makeup_) · ไฮไลต์ผม
//   #0282 (Pack D · D2–D3): ร่างแยกเพศชัด (หญิง: อก/เอว/สะโพก · ชาย: ไหล่กว้าง/อกกล้าม) + สไลเดอร์ปั้นหุ่น 7 ค่า (av.extra.body)
//     เสื้อผ้ายืดตามหุ่นอัตโนมัติ · รูปหน้า 5 · จมูก 5 · ตา 21 · คิ้ว 8 · ปาก 11 · ขนตา/อายไลเนอร์/อายแชโดว์/ลิป/บลัช/กระ/ไฝ · หนวดเครา 5 · หูเอลฟ์
//   หน่วย: 1 = แผ่นพื้น Kenney · คนสูง ≈ 0.75 · กระต่าย ≈ 0.7 (+หู) (CHAR_SCALE 1.25) · ด้านหน้า +z
import { THREE, mergeByMaterial } from './room3d_assets.js';

export const DEFAULT_AV = {
  mode: 'bunny', gender: 'neutral', build: 'normal', height_scale: 1.0,
  skin: '#fde2c8', eyes: 'round', eye_color: '#0f172a', brows: 'soft', mouth: 'smile', blush: true,
  hair: 'hair_short_neat', hair_color: '#3f2a1e', top: 'top_tee_basic', top_color: '#14b8a6',
  bottom: 'bottom_jeans', bottom_color: '#1e3a8a', shoes: 'shoes_sneaker', shoes_color: '#f8fafc',
  hat: '', glasses: '', acc: '', back: '', vibe: 'vibe_cheerful', fur_color: '#ffffff', scarf_color: '#14b8a6', extra: {},
};
// ── #0282: ค่าปั้นหุ่น/หน้า (เก็บใน av.extra · 0..1 · 0.5 = กลาง) ──
export const BODY_KEYS = ['bust', 'waist', 'hips', 'shoulders', 'muscle', 'legs', 'head'];
const clamp01 = (v, d = 0.5) => { const n = Number(v); return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : d; };
export function bodyOf(av) { const b = (av && av.extra && av.extra.body) || {}; const o = {}; for (const k of BODY_KEYS) o[k] = clamp01(b[k]); return o; }
export function faceOf(av) { const f = (av && av.extra && av.extra.face); return f && typeof f === 'object' ? f : {}; }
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
    case 'taper': { g = new THREE.BoxGeometry(1, 1, 1); const P = g.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) < 0) P.setX(i, P.getX(i) * a); g.computeVertexNormals(); break; } // กล่องสอบล่าง (คาง)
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
    const sx = x < 0 ? -1 : 1;
    switch (style) {
      case 'big': add(g, 'box', eyeC, [x, ey, z], [es * 1.35, es * 1.6, 0.01]); add(g, 'box', WHITE, [x + es * 0.25, ey + es * 0.35, z + 0.006], [es * 0.45, es * 0.45, 0.006], [0, 0, 0], { basic: true }); break;
      case 'sparkle': add(g, 'box', eyeC, [x, ey, z], [es, es * 1.25, 0.01]); add(g, 'box', WHITE, [x + es * 0.2, ey + es * 0.3, z + 0.006], [es * 0.35, es * 0.35, 0.006], [0, 0, 0], { basic: true }); add(g, 'box', WHITE, [x - es * 0.2, ey - es * 0.25, z + 0.006], [es * 0.2, es * 0.2, 0.006], [0, 0, 0], { basic: true }); break;
      case 'happy': add(g, 'box', eyeC, [x - es * 0.28, ey, z], [es * 0.7, es * 0.22, 0.01], [0, 0, 0.6]); add(g, 'box', eyeC, [x + es * 0.28, ey, z], [es * 0.7, es * 0.22, 0.01], [0, 0, -0.6]); break;
      case 'sleepy': add(g, 'box', eyeC, [x, ey - es * 0.15, z], [es * 1.2, es * 0.22, 0.01]); break;
      case 'cat': add(g, 'box', '#a3e635', [x, ey, z - 0.002], [es * 1.1, es * 1.3, 0.008]); add(g, 'box', eyeC, [x, ey, z + 0.003], [es * 0.3, es * 1.2, 0.008]); break;
      case 'star': add(g, 'star', '#facc15', [x, ey, z], [es * 1.7, es * 1.7, 0.05]); break;
      case 'heart': add(g, 'heart', '#f43f5e', [x, ey, z], [es * 1.6, es * 1.6, 0.05]); break;
      case 'dot': add(g, 'box', eyeC, [x, ey, z], [es * 0.55, es * 0.55, 0.01]); break;
      // #0282: ตาแบบใหม่
      case 'almond': add(g, 'box', eyeC, [x, ey, z], [es * 1.35, es * 0.85, 0.01], [0, 0, sx * 0.12]); add(g, 'box', WHITE, [x + es * 0.25, ey + es * 0.18, z + 0.006], [es * 0.26, es * 0.26, 0.006], [0, 0, 0], { basic: true }); break;
      case 'sharp': add(g, 'box', eyeC, [x, ey, z], [es * 1.35, es * 0.58, 0.01], [0, 0, sx * 0.3]); add(g, 'box', WHITE, [x + es * 0.2, ey + es * 0.08, z + 0.006], [es * 0.2, es * 0.2, 0.006], [0, 0, 0], { basic: true }); break;
      case 'droopy': add(g, 'box', eyeC, [x, ey, z], [es * 1.2, es * 0.85, 0.01], [0, 0, -sx * 0.28]); add(g, 'box', WHITE, [x + es * 0.22, ey + es * 0.18, z + 0.006], [es * 0.25, es * 0.25, 0.006], [0, 0, 0], { basic: true }); break;
      case 'anime':
        add(g, 'box', eyeC, [x, ey - es * 0.1, z], [es * 1.3, es * 1.85, 0.01]);
        add(g, 'box', shade(eyeC, 45), [x, ey - es * 0.55, z + 0.003], [es * 1.0, es * 0.55, 0.006]);
        add(g, 'box', '#0b0b10', [x, ey + es * 0.85, z + 0.004], [es * 1.55, es * 0.25, 0.008], [0, 0, sx * 0.12]);
        add(g, 'box', WHITE, [x + es * 0.28, ey + es * 0.35, z + 0.007], [es * 0.42, es * 0.42, 0.006], [0, 0, 0], { basic: true });
        add(g, 'box', WHITE, [x - es * 0.25, ey - es * 0.4, z + 0.007], [es * 0.2, es * 0.2, 0.006], [0, 0, 0], { basic: true }); break;
      case 'closed': add(g, 'torus', eyeC, [x, ey + es * 0.2, z], [es * 1.1, es * 1.0, 0.2], [0, 0, Math.PI], { a: 0.12, b: Math.PI }); break;
      case 'glow': add(g, 'box', eyeC === '#0f172a' ? '#22d3ee' : eyeC, [x, ey, z], [es * 1.1, es * 1.25, 0.01], [0, 0, 0], { basic: true }); add(g, 'box', WHITE, [x, ey, z + 0.005], [es * 0.45, es * 0.55, 0.006], [0, 0, 0], { basic: true }); break;
      case 'sleepy2': add(g, 'box', eyeC, [x, ey - es * 0.12, z], [es * 1.05, es * 0.75, 0.01]); add(g, 'box', F.skin || '#fde2c8', [x, ey + es * 0.28, z + 0.004], [es * 1.25, es * 0.5, 0.008]); add(g, 'box', '#0b0b10', [x, ey + es * 0.04, z + 0.006], [es * 1.25, es * 0.12, 0.006]); break;
      case 'teary': add(g, 'box', eyeC, [x, ey, z], [es * 1.05, es * 1.25, 0.01]); add(g, 'box', WHITE, [x + es * 0.22, ey + es * 0.3, z + 0.006], [es * 0.32, es * 0.32, 0.006], [0, 0, 0], { basic: true }); add(g, 'box', '#93c5fd', [x + sx * es * 0.5, ey - es * 0.95, z + 0.004], [es * 0.32, es * 0.5, 0.006], [0, 0, 0], { op: 0.9 }); break;
      case 'button': add(g, 'cyl', '#111827', [x, ey, z], [es * 1.25, 0.01, es * 1.25], [Math.PI / 2, 0, 0], { a: 10 }); for (const [hx, hy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(g, 'box', '#475569', [x + hx * es * 0.18, ey + hy * es * 0.18, z + 0.006], [es * 0.16, es * 0.16, 0.004]); break;
      case 'spiral': add(g, 'torus', eyeC, [x, ey, z], [es * 1.3, es * 1.3, 0.2], [0, 0, 0], { a: 0.09 }); add(g, 'torus', eyeC, [x, ey, z], [es * 0.65, es * 0.65, 0.2], [0, 0, 0], { a: 0.14 }); break;
      default: add(g, 'box', eyeC, [x, ey, z], [es, es * 1.2, 0.01]); add(g, 'box', WHITE, [x + es * 0.22, ey + es * 0.3, z + 0.006], [es * 0.3, es * 0.3, 0.006], [0, 0, 0], { basic: true });
    }
  };
  const style = av.eyes || 'round';
  if (style === 'cool') {
    add(g, 'box', '#111827', [0, ey, z + 0.004], [dx * 2 + es * 2.4, es * 1.3, 0.012]);
  } else if (style === 'wink') { eye(-dx, 'round'); eye(dx, 'happy'); } else { eye(-dx, style); eye(dx, style); }
  // คิ้ว
  const by = ey + es * 1.35, bc = isBunny ? shade(safeHex(av.fur_color, '#ffffff'), -70) : shade(safeHex(av.hair_color, '#3f2a1e'), -10);
  const browR = { soft: 0.12, thick: 0, angry: -0.35, worried: 0.35, thin: 0.1, straight: 0, arched: 0.22 }[av.brows];
  if (av.brows === 'arched') {
    for (const sx of [-1, 1]) add(g, 'torus', bc, [sx * dx, by - es * 0.35, z], [es * 1.5, es * 1.2, 0.2], [0, 0, 0], { a: 0.1, b: Math.PI });
  } else if (av.brows !== 'none' && browR !== undefined) {
    const th = av.brows === 'thick' ? es * 0.42 : av.brows === 'thin' ? es * 0.14 : av.brows === 'straight' ? es * 0.3 : es * 0.25;
    add(g, 'box', bc, [-dx, by, z], [es * 1.3, th, 0.01], [0, 0, browR]);
    add(g, 'box', bc, [dx, by, z], [es * 1.3, th, 0.01], [0, 0, -browR]);
  }
  // ปาก
  const FX = faceOf(av);
  // #0282: แต่งตา (อายแชโดว์ / อายไลเนอร์ / ขนตา) — ใช้เฉพาะตาที่เปิดอยู่
  const openEye = !['cool', 'closed', 'happy', 'star', 'heart', 'button', 'spiral'].includes(style);
  if (openEye) for (const sx of [-1, 1]) {
    const x = sx * dx;
    if (/^#[0-9a-f]{6}$/i.test(FX.shadow || '')) add(g, 'box', FX.shadow, [x, ey + es * 0.62, z - 0.002], [es * 1.7, es * 0.75, 0.006], [0, 0, 0], { op: 0.85 });
    if (FX.liner) add(g, 'box', '#0b0b10', [x + sx * es * 0.12, ey + es * 0.66, z + 0.003], [es * 1.5, es * 0.17, 0.006], [0, 0, sx * 0.18]);
    if (FX.lashes) for (let i = 0; i < 2; i++) add(g, 'box', '#0b0b10', [x + sx * es * (0.62 + i * 0.12), ey + es * (0.55 + i * 0.12), z + 0.004], [es * 0.42, es * 0.12, 0.006], [0, 0, sx * (0.6 + i * 0.35)]);
  }
  const lip = /^#[0-9a-f]{6}$/i.test(FX.lip || '') ? FX.lip : null;
  const my = F.mouthY, mc = lip || '#7f1d1d', mw = F.mw;
  switch (av.mouth) {
    case 'grin': add(g, 'box', mc, [0, my, z], [mw * 1.3, mw * 0.55, 0.01]); add(g, 'box', WHITE, [0, my + mw * 0.12, z + 0.004], [mw * 1.1, mw * 0.2, 0.006], [0, 0, 0], { basic: true }); break;
    case 'cat': add(g, 'torus', mc, [-mw * 0.25, my, z], [mw * 0.5, mw * 0.5, 0.2], [0, 0, Math.PI], { a: 0.14, b: Math.PI }); add(g, 'torus', mc, [mw * 0.25, my, z], [mw * 0.5, mw * 0.5, 0.2], [0, 0, Math.PI], { a: 0.14, b: Math.PI }); break;
    case 'o': add(g, 'torus', mc, [0, my, z], [mw * 0.55, mw * 0.55, 0.2], [0, 0, 0], { a: 0.2 }); break;
    case 'tongue': add(g, 'torus', mc, [0, my + mw * 0.15, z], [mw, mw, 0.2], [0, 0, Math.PI], { a: 0.1, b: Math.PI }); add(g, 'box', '#fb7185', [0, my - mw * 0.25, z + 0.002], [mw * 0.4, mw * 0.4, 0.01]); break;
    case 'smirk': add(g, 'torus', mc, [mw * 0.2, my, z], [mw * 0.8, mw * 0.8, 0.2], [0, 0, Math.PI + 0.35], { a: 0.1, b: Math.PI * 0.7 }); break;
    case 'flat': add(g, 'box', mc, [0, my, z], [mw * 0.9, mw * 0.14, 0.01]); break;
    case 'pout': add(g, 'box', lip || '#e11d48', [0, my, z], [mw * 0.6, mw * 0.42, 0.012]); add(g, 'box', shade(lip || '#e11d48', -40), [0, my, z + 0.005], [mw * 0.42, mw * 0.08, 0.006]); break;
    case 'laugh': add(g, 'box', '#7f1d1d', [0, my - mw * 0.1, z], [mw * 1.2, mw * 0.8, 0.01]); add(g, 'box', '#fb7185', [0, my - mw * 0.32, z + 0.004], [mw * 0.7, mw * 0.3, 0.006]); add(g, 'box', WHITE, [0, my + mw * 0.22, z + 0.004], [mw * 1.05, mw * 0.16, 0.006], [0, 0, 0], { basic: true }); if (lip) add(g, 'box', lip, [0, my + mw * 0.34, z - 0.001], [mw * 1.3, mw * 0.1, 0.008]); break;
    case 'kiss': add(g, 'heart', lip || '#e11d48', [mw * 0.1, my, z], [mw * 0.8, mw * 0.8, 0.04], [0, 0, -0.2]); break;
    case 'teeth': add(g, 'box', lip || '#9f1239', [0, my, z], [mw * 1.25, mw * 0.55, 0.01]); add(g, 'box', WHITE, [0, my, z + 0.004], [mw * 1.05, mw * 0.32, 0.006], [0, 0, 0], { basic: true }); for (const tx of [-0.25, 0, 0.25]) add(g, 'box', '#cbd5e1', [tx * mw, my, z + 0.007], [0.0025, mw * 0.32, 0.003]); break;
    default: add(g, 'torus', mc, [0, my + mw * 0.15, z], [mw, mw, 0.2], [0, 0, Math.PI], { a: 0.1, b: Math.PI });
  }
  const blushC = /^#[0-9a-f]{6}$/i.test(FX.blush_c || '') ? FX.blush_c : PINK;
  if (av.blush !== false || vibe.blush) {
    add(g, 'box', blushC, [-dx * 1.55, my + mw * 0.3, z - 0.001], [es * 1.4, es * 0.65, 0.008], [0, 0, 0], { op: vibe.blush ? 0.95 : 0.75 });
    add(g, 'box', blushC, [dx * 1.55, my + mw * 0.3, z - 0.001], [es * 1.4, es * 0.65, 0.008], [0, 0, 0], { op: vibe.blush ? 0.95 : 0.75 });
  }
  applyMakeup(g, av.extra && av.extra.makeup, F, my, mw, dx, ey, z);
  // #0282: กระ / ไฝ / จมูก / หนวดเครา
  const skinC = F.skin || '#fde2c8';
  if (FX.freckles) for (const sx of [-1, 1]) for (const [fx2, fy2] of [[1.25, 0.95], [1.55, 0.75], [1.4, 0.55], [1.75, 0.95]]) add(g, 'box', shade(skinC, -55), [sx * dx * fx2, my + mw * fy2 + 0.008, z + 0.002], [0.006, 0.006, 0.004]);
  if (FX.mole) add(g, 'box', '#3f2a1e', [dx * 0.85, my - mw * 0.15, z + 0.002], [0.008, 0.008, 0.004]);
  if (!isBunny) {
    const nc = shade(skinC, -16), ny = (ey + my) / 2 - 0.004;
    switch (FX.nose) {
      case 'button': add(g, 'box', nc, [0, ny, z + 0.006], [0.02, 0.016, 0.014]); break;
      case 'small': add(g, 'box', nc, [0, ny, z + 0.002], [0.012, 0.01, 0.008]); break;
      case 'round': add(g, 'ico', nc, [0, ny, z + 0.005], [0.03, 0.026, 0.024], [0, 0, 0], { flat: true }); break;
      case 'long': add(g, 'box', nc, [0, ny + 0.008, z + 0.007], [0.016, 0.04, 0.016]); break;
      case 'pointy': add(g, 'cone', nc, [0, ny, z + 0.012], [0.022, 0.028, 0.022], [Math.PI / 2, 0, 0], { a: 4 }); break;
      default: break;
    }
    const bc2 = shade(safeHex(av.hair_color, '#3f2a1e'), -8);
    switch (FX.beard) {
      case 'stubble': add(g, 'box', bc2, [0, my - 0.014, z - 0.0006], [F.w * 0.68, 0.05, 0.002], [0, 0, 0], { op: 0.2 }); break;
      case 'mustache': for (const sx of [-1, 1]) add(g, 'box', bc2, [sx * mw * 0.42, my + mw * 0.5, z + 0.004], [mw * 0.85, mw * 0.32, 0.01], [0, 0, sx * -0.25]); break;
      case 'goatee': add(g, 'box', bc2, [0, my - mw * 1.05, z + 0.004], [mw * 0.75, mw * 0.65, 0.012]); for (const sx of [-1, 1]) add(g, 'box', bc2, [sx * mw * 0.42, my + mw * 0.5, z + 0.004], [mw * 0.7, mw * 0.25, 0.01], [0, 0, sx * -0.2]); break;
      case 'full':
        add(g, 'box', bc2, [0, my - 0.022, z + 0.002], [F.w * 0.82, 0.06, 0.012]);
        for (const sx of [-1, 1]) add(g, 'box', bc2, [sx * (F.w / 2 - 0.004), my + 0.004, z - 0.04], [0.016, 0.09, 0.09]);
        add(g, 'box', '#7f1d1d', [0, my, z + 0.009], [mw * 0.9, mw * 0.22, 0.006]); break;
      case 'chin': add(g, 'box', bc2, [0, my - 0.03, z + 0.002], [F.w * 0.7, 0.022, 0.012]); for (const sx of [-1, 1]) add(g, 'box', bc2, [sx * (F.w / 2 - 0.004), my - 0.006, z - 0.03], [0.012, 0.05, 0.07]); break;
      default: break;
    }
  }
  if (isBunny) {
    add(g, 'box', '#fb7185', [0, my + mw * 0.75, z + 0.003], [mw * 0.45, mw * 0.32, 0.012]);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) add(g, 'box', '#94a3b8', [sx * dx * 1.9, my + mw * 0.6, z - 0.004], [0.05, 0.003, 0.003], [0, sx * 0.25, sx * sy * 0.15]);
  }
}

// ── ผม (เฉพาะคน) ──
function buildHair(g, code, colIn, F, hi) {
  const HM = /^hair_m_([a-z]+)_([a-z]+)_([a-z]+)_([a-z]+)$/.exec(code || '');
  if (HM) return buildHairM(g, HM, colIn, hi, F);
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
  const X = /^hat_x_([a-z]+)_([a-z]+)$/.exec(code || ''); if (X) return buildHatX(g, X[1], X[2], F);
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
  const X = /^glasses_x_([a-z0-9]+)_([a-z]+)$/.exec(code || ''); if (X) return buildGlassesX(g, X[1], X[2], F);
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
  const X = /^acc_x_([a-z]+)_([a-z]+)$/.exec(code || ''); if (X) return buildNeckX(g, X[1], X[2], N);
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
  const X = /^back_x_([a-z]+)_([a-z]+)$/.exec(code || ''); if (X) return buildBackX(g, X[1], X[2], B);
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
// #0282: ลำตัวตามหุ่น (อก/เอว/อกกล้าม) — เสื้อทุกตัวใช้ฟังก์ชันนี้ จึงยืดตามหุ่นอัตโนมัติ
function shell(torso, c, T, inf = 0) {
  const { th, td, cW, wW, y0 } = T, hW = th * 0.44, hC = th - hW;
  add(torso, 'box', c, [0, y0 + hW / 2, 0], [wW + inf, hW + 0.002, td * 0.94 + inf]);
  add(torso, 'box', c, [0, y0 + hW + hC / 2, 0], [cW + inf, hC, td + inf]);
  if (T.bustR > 0) {
    const r = T.bustR, by = y0 + th * 0.66;
    for (const sx of [-1, 1]) add(torso, 'ico', c, [sx * Math.min(cW * 0.2, r * 0.95), by - r * 0.1, td / 2 - r * 0.35], [r * 2.1 + inf, r * 1.8 + inf, r * 1.7 + inf], [0, 0, 0], { flat: true });
    add(torso, 'box', c, [0, by + r * 0.35, td / 2 - r * 0.2], [cW * 0.7 + inf, r * 0.9, r * 0.9 + inf]); // เนินอกด้านบน (ไม่ให้เป็น 2 ลูกแยก)
  }
  if (T.pec > 0) for (const sx of [-1, 1]) add(torso, 'box', c, [sx * cW * 0.21, y0 + th * 0.72, td / 2 + T.pec / 2 - 0.001], [cW * 0.36 + inf, th * 0.22, T.pec + inf]);
}
// ══ #0283 (Pack D · D4–D5): ทรงผมประกอบชิ้น + แฟชั่นแบบเข้ารหัสในรหัสสินค้า ══
//   รหัสบอกรูปทรงในตัว → เพื่อนในบ้านเห็นถูกต้องโดยไม่ต้องโหลดแคตตาล็อก
//   hair_m_<หน้า>_<หลัง>_<บน>_<เสริม> · top_x_<แบบ>_<ลาย> · bottom_x_<แบบ>_<ลาย> · shoes_x_<แบบ>_<สี>
//   hat_x_<แบบ>_<สี> · glasses_x_<แบบ>_<สี> · acc_x_<แบบ>_<สี> · back_x_<แบบ>_<สี> · makeup_<แบบ>_<สี>
export const FPAL = {
  white: '#f8fafc', black: '#111827', red: '#ef4444', pink: '#f472b6', rose: '#fb7185', gold: '#f5c542', silver: '#cbd5e1',
  blue: '#3b82f6', navy: '#1e3a8a', sky: '#7dd3fc', green: '#22c55e', mint: '#5eead4', purple: '#8b5cf6', lilac: '#c4b5fd',
  orange: '#f97316', yellow: '#fde047', brown: '#78350f', teal: '#0f766e', cream: '#fef3c7', wine: '#7f1d1d',
};
const pc = (k, d) => FPAL[k] || d;
const isDark = (hex) => { const c = new THREE.Color(hex); const h = {}; c.getHSL(h, THREE.SRGBColorSpace); return h.l < 0.45; };
const patColor = (col) => (isDark(col) ? '#f8fafc' : shade(col, -70));
export const DRESS_BASES = ['dress', 'gown', 'mini', 'qipao'];
export function isDressTop(code) { return code === 'top_dress_pastel' || /^top_x_(dress|gown|mini|qipao)_/.test(code || ''); }

function buildHairM(g, m, colIn, hi, F) {
  const [, fr, bk, tp, ex] = m;
  const c = safeHex(colIn, '#3f2a1e'), c2 = shade(c, -18), h = safeHex(hi, '') || null, ch = h || c2;
  const { cy, top, front, w, d } = F;
  const cap = (hh = 0.07, ww = 0) => add(g, 'box', c, [0, top - hh / 2 + 0.012, -0.004], [w + 0.02 + ww, hh, d + 0.016 + ww]);
  const back = (len, col = c) => add(g, 'box', col, [0, top - len / 2, -d / 2 - 0.012], [w + 0.02, len, 0.03]);
  const sides = (len) => { for (const sx of [-1, 1]) add(g, 'box', c, [sx * (w / 2 + 0.01), top - len / 2, -0.01], [0.022, len, d - 0.02]); };
  // บน
  switch (tp) {
    case 'volume': cap(0.095, 0.02); break;
    case 'bun': cap(); add(g, 'ico', c, [0, top + 0.045, -0.035], [0.1, 0.09, 0.1], [0, 0, 0], { flat: true }); break;
    case 'spikes': cap(0.06); for (let i = 0; i < 5; i++) add(g, 'cone', c, [(-2 + i) * 0.045, top + 0.035, -0.01 - Math.abs(i - 2) * 0.012], [0.05, 0.09, 0.05], [-0.25, 0, (i - 2) * 0.25], { a: 4 }); break;
    case 'mohawk': cap(0.035); for (let i = 0; i < 5; i++) add(g, 'cone', ch, [0, top + 0.035, d / 2 - 0.02 - i * 0.045], [0.035, 0.09, 0.045], [-0.2, 0, 0], { a: 4 }); break;
    case 'quiff': cap(0.07); add(g, 'box', c, [0, top + 0.02, front - 0.03], [w * 0.8, 0.06, 0.07], [-0.35, 0, 0]); break;
    case 'knot': cap(); add(g, 'cyl', c, [0, top + 0.02, -0.06], [0.04, 0.04, 0.04], [0, 0, 0], { a: 6 }); add(g, 'ico', c, [0, top + 0.06, -0.06], [0.07, 0.06, 0.07], [0, 0, 0], { flat: true }); break;
    default: cap();
  }
  // ด้านหลัง/ความยาว
  switch (bk) {
    case 'bob': sides(0.14); back(0.15); break;
    case 'mid': sides(0.2); back(0.24); break;
    case 'long': sides(0.22); back(0.33); break;
    case 'xlong': sides(0.24); back(0.46); add(g, 'box', c2, [0, top - 0.44, -d / 2 - 0.02], [w * 0.9, 0.04, 0.03]); break;
    case 'wave': sides(0.22); back(0.33); for (let i = 0; i < 3; i++) add(g, 'box', ch, [(-1 + i) * 0.07, top - 0.31, -d / 2 - 0.02], [0.06, 0.06, 0.03], [0, 0, 0.4]); break;
    case 'layer': sides(0.18); back(0.26); for (const sx of [-1, 1]) add(g, 'box', ch, [sx * (w / 2 + 0.014), top - 0.2, -0.02], [0.02, 0.05, d * 0.6], [0, 0, sx * 0.25]); break;
    default: sides(0.07); back(0.1);
  }
  // หน้า
  const fy = top - 0.026;
  switch (fr) {
    case 'fringe': add(g, 'box', ch, [0, fy, front + 0.008], [w, 0.038, 0.024]); break;
    case 'side': add(g, 'box', ch, [0.02, top - 0.045, front + 0.009], [w + 0.02, 0.06, 0.026], [0, 0, -0.3]); break;
    case 'split': for (const sx of [-1, 1]) add(g, 'box', ch, [sx * w * 0.25, fy - 0.01, front + 0.008], [w * 0.52, 0.045, 0.024], [0, 0, sx * -0.35]); break;
    case 'bangs': add(g, 'box', ch, [0, top - 0.04, front + 0.008], [w + 0.01, 0.065, 0.024]); break;
    case 'curtain': for (const sx of [-1, 1]) { add(g, 'box', ch, [sx * w * 0.3, fy - 0.012, front + 0.008], [w * 0.42, 0.04, 0.024], [0, 0, sx * -0.45]); add(g, 'box', c, [sx * (w / 2 - 0.004), top - 0.12, front - 0.005], [0.03, 0.15, 0.03]); } break;
    case 'spiky': for (let i = 0; i < 3; i++) add(g, 'cone', ch, [(-1 + i) * 0.06, fy - 0.012, front + 0.012], [0.05, 0.07, 0.03], [0, 0, Math.PI + (i - 1) * 0.3], { a: 4 }); break;
    default: break;
  }
  if (h) for (const sx of [-1, 1]) add(g, 'box', h, [sx * (w / 2 + 0.013), top - 0.08, front - 0.03], [0.018, 0.12, 0.03]);
  // ส่วนเสริม
  const ribbon = (x, y, z, col) => { for (const s of [-1, 1]) add(g, 'box', col, [x + s * 0.025, y, z], [0.04, 0.035, 0.02], [0, 0, s * 0.4]); add(g, 'box', shade(col, -25), [x, y, z + 0.004], [0.015, 0.02, 0.02]); };
  switch (ex) {
    case 'twin': for (const sx of [-1, 1]) { add(g, 'cyl', c, [sx * (w / 2 + 0.04), cy - 0.04, -0.03], [0.055, 0.2, 0.055], [0, 0, sx * 0.25], { a: 6 }); add(g, 'box', '#f472b6', [sx * (w / 2 + 0.02), cy + 0.06, -0.03], [0.03, 0.03, 0.03]); } break;
    case 'pony': add(g, 'box', c, [0, cy - 0.01, -d / 2 - 0.05], [0.06, 0.2, 0.055], [0.3, 0, 0]); add(g, 'box', '#f472b6', [0, cy + 0.07, -d / 2 - 0.02], [0.05, 0.03, 0.03]); break;
    case 'braid': for (let i = 0; i < 6; i++) add(g, 'box', i % 2 ? ch : c, [0, cy - 0.04 - i * 0.045, -d / 2 - 0.035], [0.05, 0.05, 0.045], [0, 0, i % 2 ? 0.3 : -0.3]); break;
    case 'side': add(g, 'cyl', c, [w / 2 + 0.05, cy - 0.05, -0.02], [0.06, 0.22, 0.06], [0, 0, 0.3], { a: 6 }); add(g, 'box', '#fde047', [w / 2 + 0.025, cy + 0.06, -0.02], [0.03, 0.03, 0.03]); break;
    case 'dango': for (const sx of [-1, 1]) add(g, 'ico', c, [sx * (w / 2 - 0.02), top + 0.03, -0.02], [0.08, 0.075, 0.08], [0, 0, 0], { flat: true }); break;
    case 'ahoge': add(g, 'torus', c, [0.01, top + 0.05, 0.01], [0.06, 0.08, 0.2], [0, Math.PI / 2, 0.3], { a: 0.12, b: Math.PI * 1.2 }); break;
    case 'ribbon': ribbon(w * 0.22, top - 0.005, front - 0.02, '#ef4444'); break;
    case 'clip': add(g, 'star', '#fde047', [w * 0.3, top - 0.05, front + 0.012], [0.04, 0.04, 0.04]); break;
    case 'flower': for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; add(g, 'ico', '#f9a8d4', [-w * 0.3 + Math.cos(a) * 0.018, top - 0.035 + Math.sin(a) * 0.018, front + 0.006], [0.022, 0.022, 0.012]); } add(g, 'ico', '#fde047', [-w * 0.3, top - 0.035, front + 0.012], [0.016, 0.016, 0.01]); break;
    default: break;
  }
}

function patTop(torso, T, col, pat, inf = 0, crop = false) {
  const { th, td, cW, wW, y0 } = T, p2 = patColor(col);
  const fz = (y) => (y > y0 + th * 0.48 ? T.fz : td * 0.47) + inf / 2 + 0.002;
  const wAt = (y) => (y > y0 + th * 0.44 ? cW : wW), dAt = (y) => (y > y0 + th * 0.44 ? td : td * 0.94);
  const band = (f, hh) => { const y = y0 + th * f; if (crop && f < 0.44) return; add(torso, 'box', p2, [0, y, 0], [wAt(y) + inf + 0.004, th * hh, dAt(y) + inf + 0.004]); };
  switch (pat) {
    case 'stripe': for (const f of [0.12, 0.36, 0.6, 0.84]) band(f, 0.09); break;
    case 'dots': for (const [x, f] of [[-0.3, 0.22], [0.26, 0.12], [0.02, 0.36], [-0.28, 0.6], [0.3, 0.52], [0.04, 0.86], [-0.33, 0.9], [0.32, 0.8]]) { if (crop && f < 0.44) continue; const y = y0 + th * f; add(torso, 'box', p2, [x * wAt(y), y, fz(y)], [0.014, 0.014, 0.004]); } break;
    case 'plaid': band(0.3, 0.07); band(0.72, 0.07); for (const x of [-0.24, 0.24]) add(torso, 'box', shade(col, -45), [x * cW, y0 + th * (crop ? 0.72 : 0.5), 0], [0.012, th * (crop ? 0.56 : 1) + 0.002, T.fz * 2 + inf + 0.006]); break;
    case 'grad': if (!crop) add(torso, 'box', shade(col, -38), [0, y0 + th * 0.2, 0], [wW + inf + 0.003, th * 0.4, td * 0.94 + inf + 0.003]); add(torso, 'box', shade(col, 25), [0, y0 + th * 0.93, 0], [cW + inf + 0.003, th * 0.14, td + inf + 0.003]); break;
    case 'star': { const y = y0 + th * 0.58; add(torso, 'star', isDark(col) ? '#fde047' : p2, [0, y, fz(y) + 0.004], [0.06, 0.06, 0.03]); break; }
    case 'heart': { const y = y0 + th * 0.58; add(torso, 'heart', isDark(col) ? '#fda4af' : '#e11d48', [0, y, fz(y) + 0.004], [0.06, 0.06, 0.03]); break; }
    case 'logo': { const y = y0 + th * 0.6; add(torso, 'box', p2, [0, y, fz(y)], [cW * 0.42, th * 0.28, 0.004]); add(torso, 'box', col, [0, y, fz(y) + 0.003], [cW * 0.16, th * 0.16, 0.004]); break; }
    default: break;
  }
}

/** เสื้อแบบเข้ารหัส · คืน { arms, full, sleeve } ให้ buildTop วาดแขนต่อ */
function buildTopX(torso, av, T, skin, base, pat, col) {
  const { th, td, cW, wW, y0, hipW } = T, yc = y0 + th / 2;
  const fzAt = (y) => (y > y0 + th * 0.48 ? T.fz : td / 2);
  const box = (c, p, s, r) => add(torso, 'box', c, p, s, r);
  let arms = true, full = false, sleeve = col, inf = 0;
  switch (base) {
    case 'tank': arms = false; shell(torso, col, T); break;
    case 'crop': {
      const hW = th * 0.44;
      box(skin, [0, y0 + hW / 2, 0], [wW, hW + 0.002, td * 0.94]);
      add(torso, 'box', col, [0, y0 + hW + (th - hW) / 2, 0], [cW, th - hW, td]);
      if (T.bustR > 0) { const r = T.bustR, by = y0 + th * 0.66; for (const sx of [-1, 1]) add(torso, 'ico', col, [sx * Math.min(cW * 0.2, r * 0.95), by - r * 0.1, td / 2 - r * 0.35], [r * 2.1, r * 1.8, r * 1.7], [0, 0, 0], { flat: true }); add(torso, 'box', col, [0, by + r * 0.35, td / 2 - r * 0.2], [cW * 0.7, r * 0.9, r * 0.9]); }
      patTop(torso, T, col, pat, 0, true);
      return { arms, full, sleeve };
    }
    case 'shirt': full = true; shell(torso, col, T); for (const sx of [-1, 1]) box(shade(col, -25), [sx * 0.03, y0 + th - 0.005, fzAt(y0 + th) + 0.006], [0.05, 0.02, 0.008], [0, 0, sx * 0.4]); for (let i = 0; i < 4; i++) { const y = y0 + 0.03 + i * 0.04; box(WHITE, [0, y, fzAt(y) + 0.004], [0.01, 0.01, 0.005]); } break;
    case 'hoodie': full = true; inf = 0.01; shell(torso, col, T, inf); box(shade(col, -20), [0, y0 + th + 0.02, -td / 2 - 0.01], [cW * 0.8, 0.07, 0.04]); box(shade(col, -15), [0, yc - 0.04, fzAt(yc - 0.04) + 0.008], [cW * 0.6, 0.05, 0.004]); break;
    case 'jacket': full = true; inf = 0.008; shell(torso, col, T, inf); { const y = yc; box(WHITE, [0, y, fzAt(y) + 0.006], [cW * 0.24, th, 0.006]); } for (const sx of [-1, 1]) box(shade(col, -30), [sx * cW * 0.16, y0 + th - 0.03, fzAt(y0 + th) + 0.009], [0.03, 0.06, 0.004], [0, 0, sx * 0.5]); break;
    case 'blazer': full = true; inf = 0.008; shell(torso, col, T, inf); { const y = y0 + th - 0.045; box(WHITE, [0, y, fzAt(y) + 0.006], [cW * 0.28, 0.09, 0.004]); box('#be123c', [0, y - 0.03, fzAt(y) + 0.009], [0.02, 0.08, 0.004]); } for (let i = 0; i < 2; i++) { const y = y0 + 0.04 + i * 0.04; box(GOLD, [cW * 0.12, y, fzAt(y) + 0.008], [0.012, 0.012, 0.005]); } break;
    case 'sweater': full = true; inf = 0.006; shell(torso, col, T, inf); box(shade(col, -22), [0, y0 + 0.012, 0], [wW + inf + 0.006, 0.025, td * 0.94 + inf + 0.006]); box(shade(col, -22), [0, y0 + th - 0.006, 0], [cW * 0.5, 0.02, td + inf + 0.006]); break;
    case 'dress': shell(torso, col, T); add(torso, 'flare', col, [0, y0 - 0.06, 0], [hipW * 1.35, 0.13, td * 1.6], [0, 0, 0], { a: 0.62 }); box(WHITE, [0, y0 + 0.01, 0], [wW + 0.008, 0.02, td * 0.94 + 0.008]); break;
    case 'mini': shell(torso, col, T); add(torso, 'flare', col, [0, y0 - 0.035, 0], [hipW * 1.25, 0.08, td * 1.45], [0, 0, 0], { a: 0.7 }); break;
    case 'gown': {
      arms = false; shell(torso, col, T);
      const L = T.legLen + 0.01;
      add(torso, 'flare', col, [0, y0 - L / 2 - 0.005, 0], [hipW * 2.1, L, td * 2.2], [0, 0, 0], { a: 0.42 });
      add(torso, 'box', shade(col, 30), [0, y0 + 0.005, 0], [wW + 0.01, 0.018, td * 0.94 + 0.01]);
      break;
    }
    case 'qipao': {
      shell(torso, col, T);
      const L = T.legLen * 0.72;
      box(col, [0, y0 - L / 2, 0], [hipW * 1.02, L, td * 1.04]);
      box(shade(col, -30), [hipW * 0.5, y0 - L * 0.62, 0], [0.004, L * 0.76, td * 0.7]);
      box(GOLD, [0, y0 + th + 0.002, 0], [cW * 0.45, 0.025, td + 0.01]);
      for (let i = 0; i < 3; i++) { const y = y0 + th - 0.04 - i * 0.035; box(GOLD, [cW * 0.18, y, fzAt(y) + 0.004], [0.02, 0.008, 0.005]); }
      break;
    }
    default: shell(torso, col, T);
  }
  if (pat !== 'plain') patTop(torso, T, col, pat, inf);
  return { arms, full, sleeve };
}

function patLegs(leg, L, lw, col, pat, len = 1) {
  const p2 = patColor(col);
  switch (pat) {
    case 'stripe': add(leg, 'box', p2, [lw / 2 + 0.001, -L * len / 2, 0], [0.006, L * len * 0.98, lw * 0.4]); break;
    case 'plaid': for (const f of [0.25, 0.6]) if (f < len) add(leg, 'box', shade(col, -45), [0, -L * f, 0], [lw + 0.004, 0.012, lw + 0.004]); add(leg, 'box', shade(col, -45), [0, -L * len / 2, lw / 2 + 0.001], [0.01, L * len * 0.98, 0.004]); break;
    case 'dots': for (const f of [0.2, 0.5, 0.8]) if (f < len) add(leg, 'box', p2, [0, -L * f, lw / 2 + 0.002], [0.012, 0.012, 0.004]); break;
    case 'grad': add(leg, 'box', shade(col, -38), [0, -L * len * 0.75, 0], [lw + 0.003, L * len * 0.5, lw + 0.003]); break;
    default: break;
  }
}

function buildShoeX(leg, T, base, acc, c) {
  const y = -T.legLen, lw = T.legW, f = 0.018, a = pc(acc, '#f8fafc');
  switch (base) {
    case 'platform': add(leg, 'box', c, [0, y + 0.02, f], [lw + 0.014, 0.03, lw + 0.05]); add(leg, 'box', a, [0, y - 0.006, f], [lw + 0.018, 0.028, lw + 0.054]); break;
    case 'rain': add(leg, 'box', a, [0, y + 0.04, 0.006], [lw + 0.016, 0.09, lw + 0.03]); add(leg, 'box', shade(a, -40), [0, y - 0.002, f], [lw + 0.018, 0.012, lw + 0.05]); break;
    case 'ballet': add(leg, 'box', a, [0, y + 0.008, f], [lw + 0.008, 0.02, lw + 0.04]); add(leg, 'box', shade(a, -30), [0, y + 0.03, 0], [lw + 0.01, 0.004, lw + 0.01]); break;
    case 'sport': add(leg, 'box', c, [0, y + 0.016, f], [lw + 0.014, 0.034, lw + 0.05]); add(leg, 'box', a, [lw / 2 + 0.008, y + 0.018, f], [0.004, 0.012, lw * 0.9]); add(leg, 'box', a, [-lw / 2 - 0.008, y + 0.018, f], [0.004, 0.012, lw * 0.9]); add(leg, 'box', WHITE, [0, y - 0.004, f], [lw + 0.016, 0.014, lw + 0.054]); break;
    case 'cowboy': add(leg, 'box', '#92400e', [0, y + 0.045, 0.006], [lw + 0.016, 0.1, lw + 0.03]); add(leg, 'box', a, [0, y + 0.07, lw / 2 + 0.01], [lw * 0.6, 0.012, 0.004]); add(leg, 'box', '#3f2a1e', [0, y - 0.006, -lw * 0.3], [lw + 0.006, 0.02, 0.02]); break;
    default: add(leg, 'box', c, [0, y + 0.016, f], [lw + 0.012, 0.03, lw + 0.045]);
  }
}

function buildHatX(g, base, colK, F) {
  const { top, front, w, d } = F, c = pc(colK, '#1e293b'), c2 = shade(c, -30);
  switch (base) {
    case 'bucket': add(g, 'flare', c, [0, top + 0.03, -0.004], [w + 0.03, 0.08, d + 0.03], [0, 0, 0], { a: 0.85 }); add(g, 'cyl', c2, [0, top - 0.008, -0.004], [w + 0.11, 0.014, d + 0.11], [0, 0, 0], { a: 12 }); break;
    case 'fedora': add(g, 'cyl', c, [0, top + 0.04, -0.004], [w * 0.92, 0.08, d * 0.9], [0, 0, 0], { a: 10 }); add(g, 'cyl', c2, [0, top + 0.012, -0.004], [w * 0.95, 0.02, d * 0.93], [0, 0, 0], { a: 10 }); add(g, 'cyl', c, [0, top + 0.002, -0.004], [w + 0.13, 0.01, d + 0.13], [0, 0, 0], { a: 12 }); break;
    case 'tophat': add(g, 'cyl', c, [0, top + 0.08, -0.004], [w * 0.8, 0.16, d * 0.78], [0, 0, 0], { a: 12 }); add(g, 'cyl', '#be123c', [0, top + 0.02, -0.004], [w * 0.82, 0.025, d * 0.8], [0, 0, 0], { a: 12 }); add(g, 'cyl', c, [0, top + 0.004, -0.004], [w + 0.1, 0.012, d + 0.1], [0, 0, 0], { a: 12 }); break;
    case 'pom': add(g, 'box', c, [0, top + 0.012, -0.004], [w + 0.03, 0.08, d + 0.03]); add(g, 'box', c2, [0, top - 0.025, -0.004], [w + 0.035, 0.03, d + 0.035]); add(g, 'ico', WHITE, [0, top + 0.07, -0.004], [0.06, 0.06, 0.06], [0, 0, 0], { flat: true }); break;
    case 'headband': add(g, 'box', c, [0, top - 0.005, -0.004], [w + 0.026, 0.022, d + 0.026]); for (const s of [-1, 1]) add(g, 'box', c, [w * 0.22 + s * 0.028, top + 0.02, front - 0.03], [0.05, 0.04, 0.02], [0, 0, s * 0.45]); break;
    case 'tiara': add(g, 'box', c, [0, top + 0.002, front - 0.04], [w * 0.7, 0.012, 0.012]); for (let i = -2; i <= 2; i++) add(g, 'cone', c, [i * 0.03, top + 0.022 - Math.abs(i) * 0.006, front - 0.04], [0.016, 0.04 - Math.abs(i) * 0.008, 0.012], [0, 0, 0], { a: 4 }); add(g, 'ico', '#e879f9', [0, top + 0.03, front - 0.034], [0.016, 0.016, 0.01], [0, 0, 0], { basic: true }); break;
    case 'horns': for (const s of [-1, 1]) add(g, 'cone', c, [s * w * 0.3, top + 0.035, 0], [0.035, 0.08, 0.035], [0, 0, -s * 0.35], { a: 6 }); break;
    case 'antlers': for (const s of [-1, 1]) { add(g, 'box', '#92400e', [s * w * 0.3, top + 0.05, -0.01], [0.014, 0.1, 0.014], [0, 0, -s * 0.3]); add(g, 'box', '#92400e', [s * w * 0.4, top + 0.07, -0.01], [0.012, 0.05, 0.012], [0, 0, -s * 1.0]); } add(g, 'ico', '#ef4444', [0, F.cy + 0.02, front + 0.02], [0.03, 0.03, 0.03], [0, 0, 0], { flat: true }); break;
    default: break;
  }
}
function buildGlassesX(g, base, colK, F) {
  const z = F.front + 0.012, y = F.eyeY, dx = F.dx, c = pc(colK, '#111827');
  switch (base) {
    case 'aviator': for (const s of [-1, 1]) add(g, 'box', '#334155', [s * dx, y - 0.004, z], [0.05, 0.044, 0.006], [0, 0, 0], { op: 0.75 }); add(g, 'box', c, [0, y + 0.02, z], [dx * 2 + 0.06, 0.006, 0.006]); break;
    case 'cateye': for (const s of [-1, 1]) { add(g, 'box', c, [s * dx, y, z], [0.05, 0.034, 0.006]); add(g, 'box', '#e0f2fe', [s * dx, y - 0.002, z + 0.002], [0.036, 0.022, 0.004], [0, 0, 0], { op: 0.6 }); add(g, 'box', c, [s * (dx + 0.026), y + 0.02, z], [0.022, 0.01, 0.006], [0, 0, s * 0.6]); } add(g, 'box', c, [0, y + 0.006, z], [0.04, 0.006, 0.006]); break;
    case 'round2': for (const s of [-1, 1]) add(g, 'torus', c, [s * dx, y, z], [0.044, 0.044, 0.2], [0, 0, 0], { a: 0.1 }); add(g, 'box', c, [0, y + 0.006, z], [0.036, 0.005, 0.005]); break;
    case 'visor': add(g, 'box', c, [0, y, z + 0.004], [dx * 2 + 0.08, 0.036, 0.01], [0, 0, 0], { op: 0.7, basic: true }); break;
    case 'goggles': add(g, 'box', '#57534e', [0, y, z - 0.004], [F.w + 0.02, 0.018, 0.012]); for (const s of [-1, 1]) { add(g, 'cyl', c, [s * dx, y, z], [0.05, 0.014, 0.05], [Math.PI / 2, 0, 0], { a: 10 }); add(g, 'cyl', '#bae6fd', [s * dx, y, z + 0.008], [0.036, 0.004, 0.036], [Math.PI / 2, 0, 0], { a: 10, op: 0.8 }); } break;
    default: break;
  }
}
function buildNeckX(g, base, colK, N) {
  const { y, rx, rz } = N, c = pc(colK, '#f8fafc');
  switch (base) {
    case 'pearl': for (let i = 0; i < 9; i++) { const a = Math.PI * (0.12 + 0.76 * i / 8); add(g, 'ico', c, [Math.cos(a) * rx * 1.05, y - 0.012 - Math.sin(a) * 0.02, Math.sin(a) * rz * 1.05], [0.016, 0.016, 0.016], [0, 0, 0], { flat: true }); } break;
    case 'choker': add(g, 'box', c, [0, y + 0.004, 0], [rx * 2 * 0.7, 0.016, rz * 2 * 0.75]); add(g, 'ico', '#e879f9', [0, y - 0.004, rz * 0.8], [0.016, 0.016, 0.01], [0, 0, 0], { basic: true }); break;
    case 'chain': add(g, 'torus', c, [0, y - 0.02, rz * 0.4], [rx * 1.6, rz * 1.6, 0.25], [Math.PI / 2 + 0.5, 0, 0], { a: 0.04 }); add(g, 'box', c, [0, y - 0.05, rz + 0.01], [0.02, 0.026, 0.006]); break;
    case 'longscarf': add(g, 'box', c, [0, y - 0.005, 0], [rx * 2.2, 0.035, rz * 2.3]); add(g, 'box', c, [rx * 0.5, y - 0.07, rz + 0.012], [0.04, 0.13, 0.012], [0, 0, 0.1]); add(g, 'box', shade(c, -30), [rx * 0.5, y - 0.13, rz + 0.012], [0.042, 0.012, 0.014]); break;
    case 'bigbow': for (const s of [-1, 1]) add(g, 'box', c, [s * 0.03, y - 0.015, rz + 0.012], [0.05, 0.04, 0.016], [0, 0, s * 0.4]); add(g, 'box', shade(c, -25), [0, y - 0.015, rz + 0.02], [0.018, 0.022, 0.012]); break;
    default: break;
  }
}
function buildBackX(g, base, colK, B) {
  const { y, z, w } = B, c = pc(colK, '#8b5cf6');
  switch (base) {
    case 'devil': for (const s of [-1, 1]) add(g, 'bat', c, [s * 0.02, y + 0.02, z - 0.02], [0.16 * s, 0.16, 0.6], [0, s * 0.35, 0]); break;
    case 'butterfly': for (const s of [-1, 1]) { add(g, 'wing', c, [s * 0.015, y + 0.03, z - 0.02], [0.15 * s, 0.15, 0.4], [0, s * 0.3, 0], { op: 0.85 }); add(g, 'wing', shade(c, 30), [s * 0.015, y - 0.02, z - 0.02], [0.1 * s, -0.1, 0.4], [0, s * 0.3, 0], { op: 0.85 }); } break;
    case 'katana': add(g, 'box', '#111827', [0, y, z - 0.02], [0.02, 0.32, 0.02], [0, 0, 0.7]); add(g, 'box', c, [-0.1, y + 0.1, z - 0.02], [0.03, 0.07, 0.03], [0, 0, 0.7]); break;
    case 'teddy': add(g, 'ico', c, [0, y, z - 0.05], [w * 0.7, 0.13, 0.09], [0, 0, 0], { flat: true }); for (const s of [-1, 1]) add(g, 'ico', c, [s * w * 0.25, y + 0.075, z - 0.05], [0.04, 0.04, 0.03], [0, 0, 0], { flat: true }); add(g, 'box', '#111827', [0, y + 0.01, z - 0.095], [0.02, 0.015, 0.004]); break;
    case 'jetpack': for (const s of [-1, 1]) { add(g, 'cyl', c, [s * 0.035, y, z - 0.04], [0.05, 0.14, 0.05], [0, 0, 0], { a: 8 }); add(g, 'cone', '#f97316', [s * 0.035, y - 0.1, z - 0.04], [0.04, 0.06, 0.04], [Math.PI, 0, 0], { a: 6, basic: true }); } add(g, 'box', '#475569', [0, y + 0.02, z - 0.02], [0.1, 0.04, 0.02]); break;
    default: break;
  }
}
function applyMakeup(g, code, F, my, mw, dx, ey, z) {
  const m = /^makeup_([a-z]+)_([a-z]+)$/.exec(code || '');
  if (!m) return;
  const c = pc(m[2], '#f472b6');
  switch (m[1]) {
    case 'star': add(g, 'star', c, [dx * 1.6, ey - 0.03, z + 0.002], [0.026, 0.026, 0.02]); break;
    case 'heart': for (const s of [-1, 1]) add(g, 'heart', c, [s * dx * 1.6, my + mw * 0.4, z + 0.002], [0.022, 0.022, 0.02]); break;
    case 'tears': for (const s of [-1, 1]) add(g, 'box', c, [s * dx, ey - 0.03, z + 0.002], [0.007, 0.03, 0.004]); break;
    case 'whisker': for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(g, 'box', c, [s * dx * 1.55, my + mw * (0.7 - i * 0.35), z + 0.002], [0.035, 0.004, 0.004], [0, 0, s * (i - 1) * 0.2]); break;
    case 'glitter': for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1; add(g, 'box', c, [s * (dx * 1.1 + (i % 3) * 0.012), ey - 0.022 - (i % 4) * 0.006, z + 0.002], [0.005, 0.005, 0.003], [0, 0, 0.78], { basic: true }); } break;
    case 'paint': for (const s of [-1, 1]) for (let i = 0; i < 2; i++) add(g, 'box', c, [s * dx * 1.5, my + mw * (0.9 - i * 0.6), z + 0.002], [0.04, 0.008, 0.004], [0, 0, s * 0.15]); break;
    case 'bandaid': add(g, 'box', '#fcd9b6', [dx * 1.4, my + mw * 0.7, z + 0.003], [0.036, 0.014, 0.004], [0, 0, 0.5]); break;
    case 'flower': for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; add(g, 'box', c, [-dx * 1.6 + Math.cos(a) * 0.008, ey - 0.03 + Math.sin(a) * 0.008, z + 0.002], [0.007, 0.007, 0.003]); } add(g, 'box', '#fde047', [-dx * 1.6, ey - 0.03, z + 0.004], [0.005, 0.005, 0.003]); break;
    default: break;
  }
}

function buildTop(torso, armL, armR, av, T, skin) {
  const code = av.top || 'top_tee_basic', col = safeHex(av.top_color, '#14b8a6');
  const { tw, th, td, y0 } = T, yc = y0 + th / 2;
  const fzAt = (y) => (y > y0 + th * 0.48 ? T.fz : td / 2); // ผิวด้านหน้า (รวมอก)
  const box = (c, p, s, r) => add(torso, 'box', c, p, s, r);
  let body = col, sleeve = col, full = LONG_SLEEVE.has(code), arms = true;
  const TX = /^top_x_([a-z]+)_([a-z]+)$/.exec(code);
  if (TX) ({ arms, full, sleeve } = buildTopX(torso, av, T, skin, TX[1], TX[2], col));
  else switch (code) {
    case 'top_tank': arms = false; shell(torso, col, T); box(skin, [0, y0 + th - 0.02, fzAt(y0 + th - 0.02) + 0.001], [tw * 0.45, 0.035, 0.004]); break;
    case 'top_lab_coat': body = WHITE; sleeve = WHITE; shell(torso, WHITE, T, 0.012); box(WHITE, [0, y0 - 0.02, 0], [T.wW + 0.02, 0.05, td + 0.012]); box(col, [0, yc + 0.03, fzAt(yc + 0.03) + 0.008], [tw * 0.3, th * 0.55, 0.004]); box('#cbd5e1', [tw * 0.25, yc, fzAt(yc) + 0.008], [0.035, 0.03, 0.004]); break;
    case 'top_hoodie_cozy': shell(torso, col, T, 0.01); box(shade(col, -20), [0, y0 + th + 0.02, -td / 2 - 0.01], [T.cW * 0.8, 0.07, 0.04]); box(shade(col, -15), [0, yc - 0.035, fzAt(yc - 0.035) + 0.006], [tw * 0.6, 0.05, 0.004]); break;
    case 'top_suit_exec': body = '#1e293b'; sleeve = '#1e293b'; shell(torso, '#1e293b', T, 0.008); box(WHITE, [0, y0 + th - 0.04, fzAt(y0 + th - 0.04) + 0.006], [tw * 0.3, 0.08, 0.004], [0, 0, 0]); box(col, [0, y0 + th - 0.07, fzAt(y0 + th - 0.07) + 0.009], [0.022, 0.09, 0.004]); break;
    case 'top_dress_pastel': shell(torso, col, T); add(torso, 'flare', col, [0, y0 - 0.06, 0], [T.hipW * 1.35, 0.13, td * 1.6], [0, 0, 0], { a: 0.62 }); box(WHITE, [0, y0 + 0.01, 0], [T.wW + 0.008, 0.02, td * 0.94 + 0.008]); break;
    case 'top_polo': shell(torso, col, T); for (const sx of [-1, 1]) box(shade(col, -25), [sx * 0.03, y0 + th - 0.005, fzAt(y0 + th - 0.005) + 0.006], [0.05, 0.02, 0.008], [0, 0, sx * 0.4]); break;
    case 'top_sweater_stripe': shell(torso, col, T, 0.006); box(WHITE, [0, y0 + th * 0.22, 0], [T.wW + 0.012, th * 0.11, td * 0.94 + 0.012]); box(WHITE, [0, y0 + th * 0.86, 0], [T.cW + 0.012, th * 0.1, td + 0.012]); sleeve = col; break;
    case 'top_cardigan': shell(torso, col, T, 0.004); box(WHITE, [0, yc, fzAt(yc) + 0.004], [T.cW * 0.18, th, 0.006]); for (let i = 0; i < 3; i++) box(GOLD, [tw * 0.1, y0 + 0.04 + i * 0.045, fzAt(y0 + 0.04 + i * 0.045) + 0.008], [0.012, 0.012, 0.006]); break;
    case 'top_overalls': shell(torso, col, T); box(DENIM, [0, y0 + th * 0.35, fzAt(y0 + th * 0.35) + 0.004], [tw * 0.7, th * 0.6, 0.008]); for (const sx of [-1, 1]) box(DENIM, [sx * T.cW * 0.28, y0 + th * 0.8, 0], [0.025, th * 0.45, T.fz * 2 + 0.012]); box(DENIM, [0, y0 + 0.015, 0], [T.wW + 0.01, 0.04, td * 0.94 + 0.01]); break;
    case 'top_jersey_sb': shell(torso, col, T); box(WHITE, [0, yc, fzAt(yc) + 0.004], [tw * 0.42, th * 0.45, 0.004]); box(col, [0, yc, fzAt(yc) + 0.007], [tw * 0.14, th * 0.3, 0.004]); box(WHITE, [0, y0 + th - 0.01, 0], [T.cW + 0.008, 0.02, td + 0.008]); break;
    case 'top_chef': body = WHITE; sleeve = WHITE; shell(torso, WHITE, T, 0.006); for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) box('#94a3b8', [sx * tw * 0.18, y0 + 0.04 + i * 0.05, fzAt(y0 + 0.04 + i * 0.05) + 0.006], [0.014, 0.014, 0.006]); box(col, [0, y0 + th + 0.005, 0], [T.cW * 0.6, 0.03, td + 0.012]); break;
    case 'top_sailor': body = WHITE; sleeve = WHITE; shell(torso, WHITE, T); box('#1e3a8a', [0, y0 + th - 0.03, -td / 2 - 0.004], [T.cW + 0.01, 0.07, 0.01]); box('#dc2626', [0, y0 + th - 0.06, fzAt(y0 + th - 0.06) + 0.006], [0.04, 0.04, 0.008], [0, 0, Math.PI / 4]); break;
    case 'top_yukata': shell(torso, col, T, 0.008); box(shade(col, 30), [0, y0 + th - 0.05, fzAt(y0 + th - 0.05) + 0.006], [0.02, 0.11, 0.004], [0, 0, 0.5]); box('#be123c', [0, y0 + 0.03, 0], [T.wW + 0.016, 0.04, td * 0.94 + 0.016]); break;
    default: shell(torso, col, T); // tee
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
  let b = av.bottom || 'bottom_jeans';
  const col = safeHex(av.bottom_color, '#1e3a8a');
  const BX = /^bottom_x_([a-z]+)_([a-z]+)$/.exec(b);
  const bBase = BX ? BX[1] : '', bPat = BX ? BX[2] : 'plain', wide = bBase === 'wide';
  if (BX) b = { jeans: 'bottom_jeans', shorts: 'bottom_shorts', skirt: 'bottom_skirt', long: 'bottom_long_skirt', pleat: 'bottom_skirt', wide: 'bottom_jeans' }[bBase] || 'bottom_jeans';
  const top = av.top || '';
  const L = T.legLen, lw = T.legW;
  const robe = top === 'top_yukata' ? safeHex(av.top_color, '#14b8a6') : null;
  const overall = top === 'top_overalls';
  const dress = isDressTop(top);
  for (const leg of [legL, legR]) {
    const c = robe || (overall ? DENIM : col);
    if (robe) add(leg, 'box', c, [0, -L * 0.45, 0], [lw + 0.012, L * 0.9, lw + 0.012]);
    else if (dress || b === 'bottom_skirt' || b === 'bottom_long_skirt') add(leg, 'box', skin, [0, -L / 2, 0], [lw * 0.85, L, lw * 0.85]);
    else if (b === 'bottom_shorts') { add(leg, 'box', c, [0, -L * 0.22, 0], [lw + 0.008, L * 0.44, lw + 0.008]); if (bPat !== 'plain') patLegs(leg, L, lw + 0.008, c, bPat, 0.44); add(leg, 'box', skin, [0, -L * 0.72, 0], [lw * 0.85, L * 0.56, lw * 0.85]); }
    else {
      add(leg, 'box', c, [0, -L / 2, 0], [wide ? lw * 1.28 : lw, L, wide ? lw * 1.28 : lw]);
      if (wide) add(leg, 'box', c, [0, -L + 0.03, 0.002], [lw * 1.5, 0.06, lw * 1.5]);
      if (bPat !== 'plain' && !robe && !overall) patLegs(leg, L, wide ? lw * 1.28 : lw, c, bPat);
      if (b === 'bottom_sweatpants') add(leg, 'box', shade(c, -20), [0, -L + 0.02, 0], [lw + 0.006, 0.025, lw + 0.006]);
      if (b === 'bottom_cargo') add(leg, 'box', shade(c, -18), [leg === legL ? -lw / 2 - 0.004 : lw / 2 + 0.004, -L * 0.45, 0], [0.008, 0.05, 0.04]);
      if (b === 'bottom_slacks') add(leg, 'box', shade(c, -25), [0, -L / 2, lw / 2 + 0.001], [0.004, L * 0.9, 0.004]);
    }
    buildShoe(leg, av, T, skin);
  }
  if (!robe && !dress) {
    if (b === 'bottom_skirt') {
      add(hips, 'flare', col, [0, -0.04, 0], [T.hipW * 1.3, 0.09, T.td * 1.5], [0, 0, 0], { a: 0.7 });
      if (bBase === 'pleat') for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(hips, 'box', shade(col, -30), [Math.sin(a) * T.hipW * 0.58, -0.045, Math.cos(a) * T.td * 0.68], [0.004, 0.08, 0.004], [0, a, 0]); }
      if (bPat === 'stripe' || bPat === 'plaid') add(hips, 'flare', patColor(col), [0, -0.07, 0], [T.hipW * 1.34, 0.014, T.td * 1.56], [0, 0, 0], { a: 0.75 });
      if (bPat === 'plaid') add(hips, 'flare', shade(col, -45), [0, -0.035, 0], [T.hipW * 1.28, 0.012, T.td * 1.48], [0, 0, 0], { a: 0.8 });
      if (bPat === 'grad') add(hips, 'flare', shade(col, -38), [0, -0.07, 0], [T.hipW * 1.35, 0.03, T.td * 1.57], [0, 0, 0], { a: 0.8 });
      if (bPat === 'dots') for (let i = 0; i < 6; i++) { const a = (i / 6 - 0.25) * Math.PI; add(hips, 'box', patColor(col), [Math.sin(a) * T.hipW * 0.55, -0.05, Math.cos(a) * T.td * 0.7], [0.012, 0.012, 0.012]); }
    }
    else if (b === 'bottom_long_skirt') {
      add(hips, 'flare', col, [0, -0.085, 0], [T.hipW * 1.42, 0.17, T.td * 1.7], [0, 0, 0], { a: 0.62 });
      if (bPat !== 'plain') add(hips, 'flare', bPat === 'grad' ? shade(col, -38) : patColor(col), [0, bPat === 'grad' ? -0.14 : -0.1, 0], [T.hipW * 1.46, bPat === 'grad' ? 0.06 : 0.016, T.td * 1.75], [0, 0, 0], { a: 0.9 });
    }
    else add(hips, 'box', overall ? DENIM : col, [0, -0.012, 0], [T.hipW, 0.05, T.td * 1.02]);
  }
  if (top === 'top_lab_coat') add(hips, 'box', WHITE, [0, -0.04, 0], [T.hipW + 0.02, 0.08, T.td + 0.016]);
  else if (robe || dress) add(hips, 'box', robe || safeHex(av.top_color, '#14b8a6'), [0, -0.012, 0], [T.hipW, 0.05, T.td * 1.02]);
}
function buildShoe(leg, av, T) {
  const s = av.shoes || 'shoes_sneaker', c = safeHex(av.shoes_color, '#f8fafc');
  const SX = /^shoes_x_([a-z]+)_([a-z]+)$/.exec(s); if (SX) return buildShoeX(leg, T, SX[1], SX[2], c);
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
    // #0282: หุ่นตามเพศ + สไลเดอร์ (ค่า 0.5 = รูปร่างมาตรฐานของเพศนั้น)
    const B = bodyOf(av), sexF = av.gender === 'female', sexM = av.gender === 'male';
    const tw = (sexF ? 0.15 : sexM ? 0.172 : 0.162) * bw, td = 0.1 * Math.min(1.15, bw), th = 0.175;
    const cW = tw * (sexF ? 0.92 + 0.22 * B.shoulders : sexM ? 0.95 + 0.35 * B.shoulders : 0.93 + 0.28 * B.shoulders);
    const wW = tw * (sexF ? 0.55 + 0.36 * B.waist : sexM ? 0.78 + 0.25 * B.waist : 0.72 + 0.3 * B.waist) * (bw > 1.05 ? 1.12 : 1);
    const hipW = tw * (sexF ? 1.0 + 0.45 * B.hips : sexM ? 0.78 + 0.3 * B.hips : 0.85 + 0.35 * B.hips);
    const bustV = sexF ? 0.15 + 0.85 * B.bust : sexM ? 0 : Math.max(0, (B.bust - 0.55) * 1.6);
    const bustR = bustV > 0 ? 0.02 + 0.026 * bustV : 0;
    const pec = sexM ? 0.004 + 0.018 * B.muscle : 0;
    const legLen = 0.175 * (0.86 + 0.28 * B.legs);
    const armW = (sexF ? 0.045 : 0.05) * (0.88 + 0.36 * B.muscle);
    const T = { tw, td, th, y0: 0, cW, wW, hipW, bustR, pec, fz: Math.max(td / 2, td / 2 - bustR * 0.32 + bustR * 0.78, td / 2 + pec), armLen: 0.16, armW, legLen, legW: (sexF ? 0.06 : 0.062) * Math.min(1.12, bw) * (0.92 + 0.16 * (sexF ? B.hips : B.muscle)) };
    J = { hipY: legLen + 0.015, shoulderY: th - 0.012, armX: cW / 2 + armW / 2 + 0.004, legX: hipW * 0.26, headY: th + 0.012, legLen: T.legLen, T, headS: 0.85 + 0.3 * B.head };
    buildTop(tmp.torso, tmp.armL, tmp.armR, av, T, skin);
    buildLegs(tmp.legL, tmp.legR, tmp.hips, av, T, skin);
    add(tmp.torso, 'box', shade(skin, -10), [0, th + 0.008, 0], [0.05, 0.02, 0.05]);
    const F = { cy: 0.1, top: 0.2, front: 0.101, w: 0.22, d: 0.2, eyeY: 0.105, dx: 0.05, es: 0.024, mouthY: 0.055, mw: 0.028, skin };
    const FX = faceOf(av);
    // #0282: รูปหน้า — ส่วนบนเป็นกล่อง ส่วนล่าง (คาง) สอบตามรูปหน้า
    const JAW = { round: 0.9, oval: 0.78, square: 1.0, v: 0.5, heart: 0.58 }[FX.shape];
    if (JAW) {
      const wTop = FX.shape === 'heart' ? F.w * 1.03 : FX.shape === 'square' ? F.w * 1.03 : F.w;
      add(tmp.head, 'box', skin, [0, F.cy + 0.0325, 0], [wTop, 0.135, F.d]);
      add(tmp.head, 'taper', skin, [0, F.cy - 0.0675, 0], [wTop, 0.065, F.d], [0, 0, 0], { a: JAW });
      if (FX.shape === 'round') for (const sx of [-1, 1]) add(tmp.head, 'ico', skin, [sx * F.w * 0.3, F.cy - 0.04, F.d / 2 - 0.03], [0.085, 0.07, 0.065], [0, 0, 0], { flat: true });
    } else add(tmp.head, 'box', skin, [0, F.cy, 0], [F.w, 0.2, F.d]);
    for (const sx of [-1, 1]) {
      if (FX.ears === 'elf') add(tmp.head, 'cone', skin, [sx * (F.w / 2 + 0.03), F.cy + 0.03, -0.01], [0.03, 0.09, 0.02], [0, 0, -sx * 1.15], { a: 4 });
      else if (FX.ears === 'small') add(tmp.head, 'box', skin, [sx * (F.w / 2 + 0.005), F.cy, 0], [0.01, 0.028, 0.022]);
      else add(tmp.head, 'box', skin, [sx * (F.w / 2 + 0.008), F.cy, 0], [0.016, 0.04, 0.03]);
    }
    buildFace(tmp.head, av, F, false, vibe);
    const hairHi = av.extra && /^#[0-9a-f]{6}$/i.test(av.extra.hair_hi || '') ? av.extra.hair_hi : '';
    buildHair(tmp.head, av.hair, av.hair_color, F, hairHi);
    if (hairHi && !/^hair_m_/.test(av.hair || '') && av.hair !== 'hair_mohawk') for (const sx of [-1, 1]) add(tmp.head, 'box', hairHi, [sx * (F.w / 2 + 0.013), F.top - 0.08, F.front - 0.03], [0.018, 0.12, 0.03]);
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
  if (J.headS) head.scale.setScalar(J.headS);
  head.add(M.head, earL, earR);
  if (tmp.earL.userData.at) earL.position.fromArray(tmp.earL.userData.at);
  if (tmp.earR.userData.at) earR.position.fromArray(tmp.earR.userData.at);
  earL.add(M.earL); earR.add(M.earR);
  const s = Math.max(0.85, Math.min(1.15, Number(av.height_scale) || 1)) * CHAR_SCALE;
  root.scale.setScalar(s);
  const topY = (J.hipY + J.headY + J.F.top * (J.headS || 1) + (bunny && av.hat !== 'hat_bunny_ears' ? 0.17 : 0.04)) * s;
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
  let rig = null, pose = 'idle', moving = false, mic = false, showFx = fx, t = Math.random() * 10, walkPh = 0, far = false, nameOn = true;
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
      nameSp.visible = nameOn;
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

  // #0289 (E4): ท่าคู่กับเพื่อน — วาดทับท่าปกติ (ยกแขน/โน้มตัว) จนกว่าจะ setAction(null)
  let action = null, actT = 0;
  const ACT_EMO = { wave: '👋', fistbump: '👊', highfive: '✋', handshake: '🤝', hug: '🤗', kiss: '💋', dance: '💃', bow: '🙇' };
  function applyAction(dt) {
    actT += dt;
    const { body, armL, armR, head, torso, legL, legR } = rig, k = actT;
    const ease = Math.min(1, k * 4);
    armL.rotation.set(0, 0, 0); armR.rotation.set(0, 0, 0); head.rotation.set(0, 0, 0); torso.rotation.set(0, 0, 0);
    legL.rotation.x = legR.rotation.x = 0; body.position.y = rig.J.hipY; body.rotation.z = 0;
    switch (action) {
      case 'wave': armR.rotation.x = -2.7 * ease; armR.rotation.z = 0.25 + Math.sin(k * 11) * 0.35; head.rotation.z = Math.sin(k * 3) * 0.08; break;
      case 'fistbump': { const p = Math.max(0, Math.sin(k * 3.2)); armR.rotation.x = (-1.2 - p * 0.35) * ease; armR.rotation.z = -0.15; torso.rotation.x = 0.06 * p; break; }
      case 'highfive': { const p = Math.max(0, Math.sin(k * 3)); armR.rotation.x = -2.5 * ease; armR.rotation.z = -0.35 * p; body.position.y = rig.J.hipY + p * 0.02; break; }
      case 'handshake': armR.rotation.x = -1.05 * ease + Math.sin(k * 13) * 0.14; armR.rotation.z = -0.3; torso.rotation.x = 0.05; break;
      case 'hug': armL.rotation.x = armR.rotation.x = -1.4 * ease; armL.rotation.z = -0.55 * ease; armR.rotation.z = 0.55 * ease; torso.rotation.x = 0.12 * ease; torso.rotation.z = Math.sin(k * 2.4) * 0.06; break;
      case 'kiss': torso.rotation.x = 0.16 * ease; head.rotation.x = 0.12 * ease; armL.rotation.x = armR.rotation.x = -0.5 * ease; armL.rotation.z = -0.25; armR.rotation.z = 0.25; break;
      case 'dance': { const b = Math.sin(k * 7); armL.rotation.x = -2.4 + b * 0.5; armR.rotation.x = -2.4 - b * 0.5; armL.rotation.z = -0.4; armR.rotation.z = 0.4; body.position.y = rig.J.hipY + Math.abs(b) * 0.03; body.rotation.z = b * 0.12; legL.rotation.x = Math.max(0, b) * 0.4; legR.rotation.x = Math.max(0, -b) * 0.4; break; }
      case 'bow': torso.rotation.x = 0.6 * Math.min(1, k * 2) * (k > 2.2 ? Math.max(0, 1 - (k - 2.2) * 2) : 1); armL.rotation.x = armR.rotation.x = 0.1; break;
      default: break;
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
    if (action && pose !== 'lie' && pose !== 'sit') applyAction(dt);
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
    /** แสดง/ซ่อนป้ายชื่อ (#0281 เมนูตั้งค่า) */
    setNameVisible: (v) => { nameOn = !!v; if (nameSp) nameSp.visible = nameOn; },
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
    /** #0289: ท่าคู่ ('wave'|'fistbump'|'highfive'|'handshake'|'hug'|'kiss'|'dance'|'bow' | null = จบ) */
    setAction: (k) => {
      k = ACT_EMO[k] ? k : null;
      if (k === action) return;
      action = k; actT = 0;
      if (!k && rig) { rig.torso.rotation.set(0, 0, 0); rig.head.rotation.set(0, 0, 0); applyPose(); }
      emote = k ? ACT_EMO[k] : ''; decorate();
    },
    getAction: () => action,
    setFx: (v) => { showFx = !!v; decorate(); },
    /** หันหน้า: เรเดียนรอบแกน y (0 = +z) */
    setFacing: (rad) => { group.rotation.y = rad; },
    update,
    dispose: () => { if (bubSp) { bubSp.removeFromParent(); bubSp.material.dispose(); } clearDeco(); if (rig) { rig.root.removeFromParent(); disposeRig(rig); } group.removeFromParent(); },
  };
}

/** ชิ้นแต่งบ้านที่สร้างด้วยโค้ดชุดเดียวกับตัวละคร (asset_meta.m3d → proc) */
// ══ #0284 (Pack D · D6): ของแต่งบ้านเคลื่อนไหว / เรืองแสง (สร้างด้วยโค้ด) ══
//   คืน Group: ชิ้นนิ่งรวม mesh แล้ว + ชิ้นขยับอยู่ใน userData.anims [{ node, tick(t) }] (เอนจินแยกออกก่อนรวมทั้งห้อง)
function ownBasic(hex, op = 1) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex), transparent: op < 1, opacity: op, depthWrite: op >= 1 });
  m.userData.own = true;
  return m;
}
const HUES = ['#f43f5e', '#f59e0b', '#fde047', '#22c55e', '#22d3ee', '#6366f1', '#d946ef'];
const PROC3D = {
  aquarium(S, A, c, W, D) {
    add(S, 'box', '#8b5e3c', [W / 2, 0.16, D / 2], [W * 0.94, 0.32, D * 0.8]);
    add(S, 'box', '#bae6fd', [W / 2, 0.52, D / 2], [W * 0.9, 0.4, D * 0.74], [0, 0, 0], { op: 0.28 });
    add(S, 'box', c, [W / 2, 0.5, D / 2], [W * 0.86, 0.32, D * 0.68], [0, 0, 0], { op: 0.35 });
    add(S, 'box', '#fde68a', [W / 2, 0.345, D / 2], [W * 0.86, 0.03, D * 0.68]);
    for (const [x, h] of [[0.2, 0.18], [0.75, 0.24], [0.55, 0.12]]) add(S, 'cone', '#22c55e', [W * x, 0.36 + h / 2, D * 0.35], [0.05, h, 0.05], [0, 0, 0], { a: 5 });
    add(S, 'box', '#475569', [W / 2, 0.73, D / 2], [W * 0.92, 0.03, D * 0.76]);
    ['#f97316', '#facc15', '#ec4899'].forEach((fc, i) => {
      const f = new THREE.Group();
      add(f, 'box', fc, [0, 0, 0], [0.07, 0.04, 0.025]);
      add(f, 'box', shade(fc, -30), [-0.045, 0, 0], [0.03, 0.04, 0.012], [0, 0, 0.6]);
      f.position.set(W / 2, 0.45 + i * 0.07, D * (0.4 + i * 0.1));
      A.push({ node: f, tick: (t) => { const k = t * (0.5 + i * 0.17) + i * 2; f.position.x = W / 2 + Math.sin(k) * W * 0.32; f.rotation.y = Math.cos(k) > 0 ? 0 : Math.PI; f.position.y = 0.45 + i * 0.07 + Math.sin(k * 2.3) * 0.015; } });
    });
  },
  fireplace(S, A, c, W, D) {
    add(S, 'box', c, [W / 2, 0.36, 0.12], [W * 0.96, 0.72, 0.22]);
    add(S, 'box', '#1c1917', [W / 2, 0.2, 0.2], [W * 0.5, 0.32, 0.1]);
    add(S, 'box', '#f5f5f4', [W / 2, 0.74, 0.16], [W, 0.05, 0.3]);
    for (const x of [-0.08, 0.08]) add(S, 'cyl', '#78350f', [W / 2 + x, 0.07, 0.28], [0.05, 0.22, 0.05], [0, 0, Math.PI / 2 + x * 3], { a: 6 });
    const glow = new THREE.Mesh(geo('box'), ownBasic('#fb923c', 0.35)); glow.position.set(W / 2, 0.2, 0.3); glow.scale.set(W * 0.48, 0.3, 0.01);
    A.push({ node: glow, tick: (t) => { glow.material.opacity = 0.25 + 0.15 * Math.abs(Math.sin(t * 7.3) * Math.sin(t * 3.1)); } });
    [['#f97316', 0, 0.2], ['#fde047', -0.07, 0.13], ['#ef4444', 0.07, 0.15]].forEach(([fc, x, h], i) => {
      const fl = new THREE.Mesh(geo('cone', 5), ownBasic(fc)); fl.position.set(W / 2 + x, 0.1 + h / 2, 0.28); fl.scale.set(0.08, h, 0.06);
      A.push({ node: fl, tick: (t) => { const s = 0.8 + 0.3 * Math.abs(Math.sin(t * (6 + i * 2.1) + i)); fl.scale.y = h * s; fl.position.y = 0.1 + h * s / 2; } });
    });
  },
  fan(S, A, c, W, D) {
    add(S, 'cyl', '#334155', [W / 2, 0.015, D / 2], [0.26, 0.03, 0.26], [0, 0, 0], { a: 12 });
    add(S, 'cyl', '#94a3b8', [W / 2, 0.3, D / 2], [0.03, 0.58, 0.03], [0, 0, 0], { a: 6 });
    add(S, 'box', c, [W / 2, 0.62, D / 2 - 0.02], [0.1, 0.1, 0.12]);
    const b = new THREE.Group(); b.position.set(W / 2, 0.62, D / 2 + 0.06);
    for (let i = 0; i < 4; i++) add(b, 'box', shade(c, 30), [0, 0, 0], [0.05, 0.3, 0.01], [0, 0, i * Math.PI / 2]);
    add(b, 'cyl', '#e2e8f0', [0, 0, 0.01], [0.05, 0.02, 0.05], [Math.PI / 2, 0, 0], { a: 8 });
    A.push({ node: b, tick: (t) => { b.rotation.z = t * 14; } });
  },
  disco(S, A, c, W, D) {
    add(S, 'cyl', '#1f2937', [W / 2, 0.02, D / 2], [0.22, 0.04, 0.22], [0, 0, 0], { a: 10 });
    add(S, 'cyl', '#9ca3af', [W / 2, 0.45, D / 2], [0.02, 0.86, 0.02], [0, 0, 0], { a: 6 });
    const ball = new THREE.Group(); ball.position.set(W / 2, 0.95, D / 2);
    add(ball, 'ico', '#e5e7eb', [0, 0, 0], [0.22, 0.22, 0.22], [0, 0, 0], { flat: true });
    const spots = [];
    for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(geo('box'), ownBasic(HUES[i % 7])); const a = i / 8 * Math.PI * 2; m.position.set(Math.cos(a) * 0.12, Math.sin(i) * 0.05, Math.sin(a) * 0.12); m.scale.setScalar(0.03); ball.add(m); spots.push(m); }
    A.push({ node: ball, tick: (t) => { ball.rotation.y = t * 1.6; spots.forEach((m, i) => m.material.color.set(HUES[(i + Math.floor(t * 4)) % 7])); } });
  },
  clock(S, A, c, W, D) {
    add(S, 'cyl', c, [W / 2, 0.6, 0.03], [0.34, 0.04, 0.34], [Math.PI / 2, 0, 0], { a: 20 });
    add(S, 'cyl', '#f8fafc', [W / 2, 0.6, 0.052], [0.29, 0.01, 0.29], [Math.PI / 2, 0, 0], { a: 20 });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; add(S, 'box', '#334155', [W / 2 + Math.sin(a) * 0.12, 0.6 + Math.cos(a) * 0.12, 0.06], [0.012, i % 3 ? 0.012 : 0.03, 0.006], [0, 0, -a]); }
    const mk = (len, w, col) => { const g = new THREE.Group(); g.position.set(W / 2, 0.6, 0.065); add(g, 'box', col, [0, len / 2, 0], [w, len, 0.006]); return g; };
    const hH = mk(0.07, 0.014, '#111827'), mH = mk(0.11, 0.009, '#111827'), sH = mk(0.12, 0.004, '#ef4444');
    A.push({ node: hH, tick: () => { const d = new Date(); hH.rotation.z = -((d.getHours() % 12) + d.getMinutes() / 60) / 12 * Math.PI * 2; } });
    A.push({ node: mH, tick: () => { const d = new Date(); mH.rotation.z = -(d.getMinutes() + d.getSeconds() / 60) / 60 * Math.PI * 2; } });
    A.push({ node: sH, tick: () => { const d = new Date(); sH.rotation.z = -(d.getSeconds() + d.getMilliseconds() / 1000) / 60 * Math.PI * 2; } });
  },
  xmas_tree(S, A, c, W, D) {
    add(S, 'cyl', '#b91c1c', [W / 2, 0.06, D / 2], [0.16, 0.12, 0.16], [0, 0, 0], { a: 8 });
    add(S, 'cyl', '#78350f', [W / 2, 0.16, D / 2], [0.05, 0.1, 0.05], [0, 0, 0], { a: 6 });
    [[0.36, 0.42, 0.24], [0.56, 0.32, 0.22], [0.74, 0.22, 0.2]].forEach(([y, r, h]) => add(S, 'cone', c, [W / 2, y, D / 2], [r, h, r], [0, 0, 0], { a: 8, flat: true }));
    const star = new THREE.Mesh(geo('star'), ownBasic('#fde047')); star.position.set(W / 2, 0.9, D / 2); star.scale.set(0.1, 0.1, 0.05);
    A.push({ node: star, tick: (t) => { star.rotation.y = t * 1.2; } });
    const lights = new THREE.Group(); lights.position.set(W / 2, 0, D / 2);
    const bulbs = [];
    for (let i = 0; i < 16; i++) { const a = i * 2.4, y = 0.28 + (i / 16) * 0.5, r = 0.2 * (1 - (y - 0.25) / 0.65) + 0.03; const m = new THREE.Mesh(geo('ico'), ownBasic(HUES[i % 7])); m.position.set(Math.cos(a) * r, y, Math.sin(a) * r); m.scale.setScalar(0.03); lights.add(m); bulbs.push(m); }
    A.push({ node: lights, tick: (t) => { const k = Math.floor(t * 3); bulbs.forEach((m, i) => { m.visible = (i + k) % 3 !== 0; }); } });
  },
  neon(S, A, c, W, D, meta) {
    add(S, 'box', '#111827', [W / 2, 0.62, 0.02], [W * 0.92, 0.46, 0.02], [0, 0, 0], { op: 0.55 });
    const shape = meta.shape || 'heart';
    const halo = new THREE.Mesh(geo('box'), ownBasic(c, 0.22)); halo.position.set(W / 2, 0.62, 0.035); halo.scale.set(W * 0.8, 0.38, 0.004);
    const g = new THREE.Group(); g.position.set(W / 2, 0.62, 0.05);
    const tube = ownBasic(c);
    if (shape === 'bunny') { const h = new THREE.Mesh(geo('torus', 0.06), tube); h.scale.set(0.2, 0.2, 0.2); g.add(h); for (const s of [-1, 1]) { const e = new THREE.Mesh(geo('torus', 0.08), tube); e.scale.set(0.07, 0.2, 0.2); e.position.set(s * 0.05, 0.18, 0); g.add(e); } }
    else if (shape === 'sb') { for (const [x, w2, h2] of [[-0.12, 0.12, 0.02], [-0.12, 0.02, 0.1], [0.05, 0.02, 0.26], [0.12, 0.1, 0.02]]) { const m = new THREE.Mesh(geo('box'), tube); m.position.set(x, 0, 0); m.scale.set(w2, h2, 0.02); g.add(m); } }
    else if (shape === 'moon') { const m = new THREE.Mesh(geo('torus', 0.1, Math.PI * 1.3), tube); m.scale.set(0.3, 0.3, 0.3); m.rotation.z = 0.8; g.add(m); }
    else { const m = new THREE.Mesh(geo(shape === 'star' ? 'star' : 'heart'), tube); m.scale.set(0.32, 0.32, 0.08); g.add(m); }
    A.push({ node: halo, tick: (t) => { halo.material.opacity = 0.14 + 0.12 * (0.5 + 0.5 * Math.sin(t * 2.4)); } });
    A.push({ node: g, tick: (t) => { tube.opacity = 1; tube.color.set(c).multiplyScalar(0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 2.7)); } });
  },
  light_strip(S, A, c, W, D) {
    add(S, 'box', '#e5e7eb', [W / 2, 0.86, 0.02], [W * 0.96, 0.03, 0.02]);
    const g = new THREE.Group(); const leds = [];
    for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(geo('box'), ownBasic(HUES[i % 7])); m.position.set(W * (0.06 + i * 0.08), 0.86, 0.035); m.scale.set(0.05, 0.025, 0.01); g.add(m); leds.push(m); }
    A.push({ node: g, tick: (t) => { const k = t * 2; leds.forEach((m, i) => m.material.color.setHSL(((i / 12) + k * 0.1) % 1, 0.9, 0.6)); } });
  },
  lava_lamp(S, A, c, W, D) {
    add(S, 'cone', '#94a3b8', [W / 2, 0.06, D / 2], [0.14, 0.12, 0.14], [0, 0, 0], { a: 8 });
    add(S, 'cyl', '#fef3c7', [W / 2, 0.27, D / 2], [0.11, 0.3, 0.11], [0, 0, 0], { a: 10, op: 0.4 });
    add(S, 'cone', '#94a3b8', [W / 2, 0.45, D / 2], [0.08, 0.06, 0.08], [Math.PI, 0, 0], { a: 8 });
    const g = new THREE.Group(); g.position.set(W / 2, 0, D / 2);
    const blobs = [0, 1, 2].map((i) => { const m = new THREE.Mesh(geo('ico'), ownBasic(c)); m.scale.setScalar(0.05 - i * 0.008); g.add(m); return m; });
    A.push({ node: g, tick: (t) => blobs.forEach((m, i) => { m.position.set(Math.sin(t * 0.7 + i) * 0.015, 0.27 + Math.sin(t * (0.5 + i * 0.13) + i * 2) * 0.1, 0); }) });
  },
  hologram(S, A, c, W, D) {
    add(S, 'cyl', '#1f2937', [W / 2, 0.04, D / 2], [0.3, 0.08, 0.3], [0, 0, 0], { a: 12 });
    add(S, 'cyl', c, [W / 2, 0.082, D / 2], [0.24, 0.006, 0.24], [0, 0, 0], { a: 12, basic: true });
    add(S, 'cone', c, [W / 2, 0.3, D / 2], [0.28, 0.42, 0.28], [Math.PI, 0, 0], { a: 12, op: 0.12, basic: true });
    const h = new THREE.Mesh(geo('ico'), ownBasic(c, 0.65)); h.position.set(W / 2, 0.42, D / 2); h.scale.setScalar(0.16);
    A.push({ node: h, tick: (t) => { h.rotation.y = t * 1.1; h.rotation.x = t * 0.5; h.position.y = 0.42 + Math.sin(t * 1.8) * 0.03; } });
  },
  fountain(S, A, c, W, D) {
    add(S, 'cyl', '#d6d3d1', [W / 2, 0.08, D / 2], [W * 0.9, 0.16, D * 0.9], [0, 0, 0], { a: 14 });
    add(S, 'cyl', c, [W / 2, 0.15, D / 2], [W * 0.8, 0.02, D * 0.8], [0, 0, 0], { a: 14, op: 0.7 });
    add(S, 'cyl', '#d6d3d1', [W / 2, 0.32, D / 2], [0.1, 0.34, 0.1], [0, 0, 0], { a: 8 });
    add(S, 'cyl', '#d6d3d1', [W / 2, 0.5, D / 2], [0.34, 0.05, 0.34], [0, 0, 0], { a: 12 });
    const jet = new THREE.Mesh(geo('cyl', 8), ownBasic('#bae6fd', 0.7)); jet.position.set(W / 2, 0.62, D / 2); jet.scale.set(0.03, 0.2, 0.03);
    A.push({ node: jet, tick: (t) => { const s = 0.85 + 0.25 * Math.sin(t * 3.3); jet.scale.y = 0.2 * s; jet.position.y = 0.52 + 0.1 * s; } });
    const drops = new THREE.Group(); drops.position.set(W / 2, 0, D / 2);
    const ds = [0, 1, 2, 3, 4, 5].map(() => { const m = new THREE.Mesh(geo('box'), ownBasic('#e0f2fe', 0.9)); m.scale.setScalar(0.025); drops.add(m); return m; });
    A.push({ node: drops, tick: (t) => ds.forEach((m, i) => { const p = (t * 0.8 + i / 6) % 1, a = i / 6 * Math.PI * 2; m.position.set(Math.cos(a) * 0.17 * p, 0.72 - 0.55 * p * p + 0.15 * p, Math.sin(a) * 0.17 * p); }) });
  },
  arcade(S, A, c, W, D) {
    add(S, 'box', c, [W / 2, 0.45, D / 2 - 0.02], [0.38, 0.9, 0.34]);
    add(S, 'box', '#111827', [W / 2, 0.6, D / 2 + 0.15], [0.3, 0.24, 0.02]);
    add(S, 'box', shade(c, -30), [W / 2, 0.42, D / 2 + 0.18], [0.36, 0.04, 0.12], [-0.3, 0, 0]);
    for (const [x, col] of [[-0.08, '#ef4444'], [0.03, '#22c55e'], [0.1, '#3b82f6']]) add(S, 'cyl', col, [W / 2 + x, 0.46, D / 2 + 0.2], [0.03, 0.02, 0.03], [0, 0, 0], { a: 8 });
    const scr = new THREE.Mesh(geo('box'), ownBasic('#22d3ee')); scr.position.set(W / 2, 0.6, D / 2 + 0.162); scr.scale.set(0.26, 0.2, 0.004);
    A.push({ node: scr, tick: (t) => { scr.material.color.set(HUES[Math.floor(t * 2) % 7]).multiplyScalar(0.7 + 0.3 * Math.abs(Math.sin(t * 5))); } });
  },
  galaxy(S, A, c, W, D) {
    add(S, 'cyl', '#1e1b4b', [W / 2, 0.05, D / 2], [0.2, 0.1, 0.2], [0, 0, 0], { a: 10 });
    add(S, 'ico', c, [W / 2, 0.13, D / 2], [0.12, 0.1, 0.12], [0, 0, 0], { op: 0.6, basic: true });
    const g = new THREE.Group(); g.position.set(W / 2, 0.15, D / 2);
    for (let i = 0; i < 22; i++) { const a = i * 2.39996, r = 0.08 + (i % 5) * 0.045, y = 0.35 + (i % 4) * 0.1; const m = new THREE.Mesh(geo(i % 5 ? 'box' : 'star'), ownBasic(i % 3 ? '#fde68a' : c)); m.position.set(Math.cos(a) * r, y, Math.sin(a) * r); m.scale.setScalar(i % 5 ? 0.015 : 0.04); g.add(m); }
    A.push({ node: g, tick: (t) => { g.rotation.y = t * 0.35; } });
  },
};
export const PROC_KINDS = Object.keys(PROC3D);

export function buildProcItem(proc, item, W = 0.5, D = 0.5) {
  if (PROC3D[proc]) {
    const meta = item?.asset_meta || {};
    const c = safeHex(meta.tint?.main || meta.col, '#14b8a6');
    const S = new THREE.Group(), A = [];
    PROC3D[proc](S, A, c, W, D, meta);
    S.updateMatrixWorld(true);
    const wrap = new THREE.Group();
    wrap.add(mergeByMaterial(S, 'proc_' + proc));
    for (const a of A) { wrap.add(a.node); try { a.tick(0.6); } catch { /* ไม่เป็นไร */ } }
    wrap.userData.anims = A;
    return wrap;
  }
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
