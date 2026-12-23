// js/core/company_decor.js — 🏢 บริษัท SB · แม่แบบของตกแต่งโรงงาน (#0300 · รอบ N2)
//   ของแต่ละชนิด → geometry เดียว (สีอยู่ในจุดยอด) · เอนจินวาดด้วย InstancedMesh ชนิดละ 1 ชิ้น (ของ 300 ชิ้น = 1 draw call)
//   แหล่ง: โมเดล Kenney ชุดเดียวกับ My House (ผ่าน M3D / buildItem3D) + ของโรงงานสร้างด้วยโค้ด (low-poly สไตล์เดียวกัน)
//   พิกัดในแม่แบบ: x 0..W · z 0..D (หน่วยโลก · 1 ช่อง = 0.5) · ด้านหน้า = +z · y ขึ้น
import { THREE, buildItem3D } from './room3d_assets.js';
import { M3D } from './room_models.js';

export const CELL = 0.5;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLS = new Map();
const cylGeo = (n) => { if (!CYLS.has(n)) CYLS.set(n, new THREE.CylinderGeometry(0.5, 0.5, 1, n)); return CYLS.get(n); };
const SPH = new THREE.SphereGeometry(0.5, 10, 8);
const MATS = new Map();
function mat(hex, glow = false) {
  const k = hex + (glow ? '|g' : '');
  if (!MATS.has(k)) { const m = glow ? new THREE.MeshBasicMaterial({ color: new THREE.Color(hex) }) : new THREE.MeshLambertMaterial({ color: new THREE.Color(hex) }); m.userData.glow = glow; MATS.set(k, m); }
  return MATS.get(k);
}
/** กล่อง: จุดกลาง (x, y, z) ขนาด (w, h, d) */
function bx(g, hex, x, y, z, w, h, d, o = {}) {
  const m = new THREE.Mesh(BOX, mat(hex, o.glow)); m.position.set(x, y, z); m.scale.set(w, h, d);
  if (o.ry) m.rotation.y = o.ry; if (o.rx) m.rotation.x = o.rx; if (o.rz) m.rotation.z = o.rz;
  g.add(m); return m;
}
/** ทรงกระบอก: จุดกลาง · รัศมี r · สูง h */
function cy(g, hex, x, y, z, r, h, o = {}) {
  const m = new THREE.Mesh(cylGeo(o.n || 12), mat(hex, o.glow)); m.position.set(x, y, z); m.scale.set(r * 2, h, (o.rz2 || r) * 2);
  if (o.rx) m.rotation.x = o.rx; if (o.rz) m.rotation.z = o.rz;
  g.add(m); return m;
}
function sp(g, hex, x, y, z, r, o = {}) { const m = new THREE.Mesh(SPH, mat(hex, o.glow)); m.position.set(x, y, z); m.scale.set(r * 2, (o.ry || r) * 2, r * 2); g.add(m); return m; }

/** อักษรบนป้าย (ทำเป็นพื้นผิวแยก · ใช้เฉพาะป้ายใหญ่ไม่กี่ชิ้น) */
function textPlane(text, w, h, { bg = '#111821', fg = '#ffffff', font = 64 } = {}) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = fg; x.font = `800 ${font}px Prompt, 'Segoe UI', sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, c.width / 2, c.height / 2 + 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}

// ══ ของโรงงาน (สร้างด้วยโค้ด) ══ — แต่ละตัว (g, W, D, ov) · ov = จุดซ้อนทับที่เปลี่ยนสี/ขยับได้
const STEEL = '#cbd5e1', STEEL2 = '#94a3b8', DARK = '#334155', NAVY = '#111821', TEAL = '#00c3b3', TEAL2 = '#049f95', WOOD = '#b7895a', WHITE = '#f8fafc';
const P = {
  printer(g, W, D, ov) { bx(g, '#e5e7eb', W / 2, 0.16, D / 2, 0.36, 0.32, 0.3); bx(g, '#cbd5e1', W / 2, 0.34, D / 2, 0.32, 0.05, 0.26); bx(g, WHITE, W / 2, 0.37, D / 2 + 0.06, 0.2, 0.01, 0.14); ov.ind = [W / 2 + 0.13, 0.3, D / 2 + 0.152]; },
  water_cooler(g, W, D) { bx(g, '#e2e8f0', W / 2, 0.22, D / 2, 0.24, 0.44, 0.24); cy(g, '#7dd3fc', W / 2, 0.56, D / 2, 0.09, 0.24); bx(g, '#38bdf8', W / 2 - 0.05, 0.3, D / 2 + 0.125, 0.04, 0.03, 0.02); bx(g, '#ef4444', W / 2 + 0.05, 0.3, D / 2 + 0.125, 0.04, 0.03, 0.02); },
  fan_stand(g, W, D, ov) { cy(g, DARK, W / 2, 0.015, D / 2, 0.13, 0.03); cy(g, STEEL2, W / 2, 0.3, D / 2, 0.015, 0.58, { n: 6 }); bx(g, '#64748b', W / 2, 0.62, D / 2 - 0.02, 0.1, 0.1, 0.12); cy(g, '#e2e8f0', W / 2, 0.62, D / 2 + 0.05, 0.17, 0.01, { rx: Math.PI / 2, n: 16 }); ov.blade = [W / 2, 0.62, D / 2 + 0.065]; },
  whiteboard(g, W, D) { bx(g, STEEL2, 0.12, 0.3, D * 0.4, 0.03, 0.6, 0.03); bx(g, STEEL2, W - 0.12, 0.3, D * 0.4, 0.03, 0.6, 0.03); bx(g, '#94a3b8', W / 2, 0.62, D * 0.4, W * 0.92, 0.42, 0.03); bx(g, WHITE, W / 2, 0.62, D * 0.4 + 0.016, W * 0.88, 0.38, 0.005); bx(g, '#0ea5e9', W * 0.35, 0.68, D * 0.4 + 0.02, 0.22, 0.012, 0.004); bx(g, '#ef4444', W * 0.55, 0.6, D * 0.4 + 0.02, 0.3, 0.012, 0.004); bx(g, '#22c55e', W * 0.45, 0.52, D * 0.4 + 0.02, 0.18, 0.012, 0.004); },
  meeting_table(g, W, D) { bx(g, '#a47148', W / 2, 0.37, D / 2, W * 0.92, 0.04, D * 0.78); for (const [a, b] of [[0.15, 0.2], [0.85, 0.2], [0.15, 0.8], [0.85, 0.8]]) bx(g, '#4b5563', W * a, 0.18, D * b, 0.04, 0.36, 0.04); bx(g, '#1f2937', W / 2, 0.4, D / 2, 0.2, 0.02, 0.14); },
  lab_bench(g, W, D, ov) { bx(g, '#e2e8f0', W / 2, 0.18, D / 2, W * 0.96, 0.36, D * 0.8); bx(g, '#1f2937', W / 2, 0.37, D / 2, W, 0.03, D * 0.86); bx(g, '#cbd5e1', W / 2, 0.2, D / 2 + D * 0.4, W * 0.9, 0.3, 0.005);
    for (let i = 0; i < 4; i++) { const c = ['#38bdf8', '#a3e635', '#f472b6', '#fbbf24'][i]; cy(g, '#e0f2fe', 0.12 + i * 0.12, 0.43, D * 0.4, 0.03, 0.1); cy(g, c, 0.12 + i * 0.12, 0.415, D * 0.4, 0.026, 0.05, { glow: true }); }
    bx(g, '#64748b', W - 0.2, 0.47, D * 0.38, 0.12, 0.16, 0.12); ov.ind = [W - 0.2, 0.5, D * 0.38 + 0.062]; },
  fume_hood(g, W, D, ov) { bx(g, '#e2e8f0', W / 2, 0.2, D * 0.45, W * 0.96, 0.4, D * 0.8); bx(g, '#cbd5e1', W / 2, 0.62, D * 0.35, W * 0.96, 0.46, D * 0.6); bx(g, '#bae6fd', W / 2, 0.6, D * 0.66, W * 0.86, 0.34, 0.01); bx(g, '#94a3b8', W / 2, 0.88, D * 0.35, W * 0.96, 0.08, D * 0.6); bx(g, '#64748b', W / 2, 1.0, D * 0.3, 0.12, 0.18, 0.12); ov.ind = [W * 0.86, 0.84, D * 0.66 + 0.01]; },
  microscope(g, W, D) { bx(g, '#e2e8f0', W / 2, 0.18, D / 2, W * 0.96, 0.36, D * 0.8); bx(g, '#1f2937', W / 2, 0.37, D / 2, W, 0.03, D * 0.86); bx(g, '#334155', W * 0.3, 0.41, D * 0.42, 0.12, 0.03, 0.1); bx(g, '#475569', W * 0.3, 0.5, D * 0.36, 0.03, 0.16, 0.03); cy(g, '#0f172a', W * 0.3, 0.56, D * 0.44, 0.025, 0.12, { rx: 0.5 }); bx(g, '#94a3b8', W * 0.7, 0.45, D * 0.42, 0.22, 0.12, 0.12); bx(g, '#0ea5e9', W * 0.7, 0.47, D * 0.42 + 0.061, 0.16, 0.06, 0.004, { glow: true }); },
  scale_bench(g, W, D, ov) { bx(g, '#e2e8f0', W / 2, 0.18, D / 2, W * 0.92, 0.36, D * 0.8); bx(g, '#1f2937', W / 2, 0.37, D / 2, W * 0.96, 0.03, D * 0.86); bx(g, WHITE, W / 2, 0.42, D / 2, 0.22, 0.06, 0.2); bx(g, '#cbd5e1', W / 2, 0.46, D / 2 - 0.02, 0.14, 0.01, 0.12); bx(g, '#bae6fd', W / 2, 0.5, D / 2 - 0.02, 0.15, 0.08, 0.13); ov.ind = [W / 2, 0.42, D / 2 + 0.101]; },
  chem_shelf(g, W, D) { bx(g, '#e5e7eb', W / 2, 0.42, D * 0.35, W * 0.94, 0.84, D * 0.6); for (let r = 0; r < 3; r++) { bx(g, '#cbd5e1', W / 2, 0.15 + r * 0.26, D * 0.4, W * 0.88, 0.02, D * 0.5); for (let i = 0; i < 6; i++) cy(g, ['#fde68a', '#bae6fd', '#fecaca', '#bbf7d0', '#ddd6fe', '#fed7aa'][(i + r) % 6], 0.1 + i * (W - 0.2) / 5, 0.21 + r * 0.26, D * 0.42, 0.03, 0.1); } },
  filler(g, W, D, ov) { bx(g, STEEL, W / 2, 0.22, D / 2, W * 0.9, 0.44, D * 0.6); bx(g, STEEL2, W / 2, 0.68, D * 0.35, W * 0.5, 0.48, D * 0.3); cy(g, '#e2e8f0', W / 2, 0.95, D * 0.35, 0.12, 0.2); for (let i = 0; i < 3; i++) cy(g, '#64748b', W * 0.3 + i * W * 0.2, 0.5, D * 0.55, 0.015, 0.12, { n: 6 }); bx(g, '#0f172a', W / 2, 0.45, D * 0.8, W * 0.7, 0.03, 0.12);
    for (let i = 0; i < 5; i++) cy(g, ['#f9a8d4', '#a5f3fc', '#fde68a'][i % 3], W * 0.2 + i * W * 0.15, 0.5, D * 0.8, 0.025, 0.08); bx(g, '#1f2937', W * 0.85, 0.5, D * 0.75, 0.14, 0.18, 0.06); ov.ind = [W * 0.85, 0.55, D * 0.75 + 0.032]; },
  steel_table(g, W, D) { bx(g, STEEL, W / 2, 0.37, D / 2, W * 0.94, 0.03, D * 0.8); bx(g, STEEL2, W / 2, 0.1, D / 2, W * 0.88, 0.02, D * 0.7); for (const [a, b] of [[0.06, 0.15], [0.94, 0.15], [0.06, 0.85], [0.94, 0.85]]) bx(g, STEEL2, W * a, 0.18, D * b, 0.03, 0.36, 0.03); bx(g, '#d6b48a', W * 0.3, 0.43, D / 2, 0.2, 0.1, 0.16); },
  crates(g, W, D) { const c = ['#c08a53', '#b07a45', '#d29b62']; bx(g, c[0], W * 0.4, 0.1, D * 0.45, 0.3, 0.2, 0.3); bx(g, c[1], W * 0.62, 0.09, D * 0.62, 0.24, 0.18, 0.24, { ry: 0.3 }); bx(g, c[2], W * 0.42, 0.29, D * 0.45, 0.24, 0.18, 0.24, { ry: -0.2 }); bx(g, '#e7c9a0', W * 0.4, 0.2, D * 0.45, 0.31, 0.005, 0.05); },
  mixer(g, W, D, ov) { cy(g, STEEL, W / 2, 0.42, D / 2, 0.36, 0.58, { n: 18 }); cy(g, STEEL2, W / 2, 0.13, D / 2, 0.3, 0.14, { n: 18 }); cy(g, '#e2e8f0', W / 2, 0.73, D / 2, 0.37, 0.04, { n: 18 }); cy(g, '#475569', W / 2, 0.84, D / 2, 0.08, 0.18); bx(g, '#1f2937', W / 2, 0.95, D / 2, 0.22, 0.06, 0.12);
    for (const a of [0.8, 2.4, 4.0, 5.5]) cy(g, STEEL2, W / 2 + Math.cos(a) * 0.3, 0.06, D / 2 + Math.sin(a) * 0.3, 0.02, 0.12, { n: 6 }); bx(g, '#1f2937', W / 2, 0.4, D / 2 + 0.36, 0.14, 0.12, 0.04); ov.ind = [W / 2, 0.43, D / 2 + 0.383]; },
  tank(g, W, D) { cy(g, '#e2e8f0', W / 2, 0.55, D / 2, 0.34, 0.9, { n: 18 }); sp(g, '#e2e8f0', W / 2, 1.0, D / 2, 0.34, { ry: 0.12 }); cy(g, STEEL2, W / 2 + 0.36, 0.3, D / 2, 0.03, 0.6, { n: 6 }); for (const a of [0.8, 2.4, 4.0, 5.5]) cy(g, STEEL2, W / 2 + Math.cos(a) * 0.28, 0.05, D / 2 + Math.sin(a) * 0.28, 0.025, 0.1, { n: 6 }); bx(g, TEAL2, W / 2, 0.6, D / 2 + 0.345, 0.2, 0.08, 0.004); },
  drum(g, W, D) { cy(g, '#2563eb', W / 2, 0.2, D / 2, 0.14, 0.4, { n: 14 }); cy(g, '#1d4ed8', W / 2, 0.13, D / 2, 0.145, 0.02, { n: 14 }); cy(g, '#1d4ed8', W / 2, 0.28, D / 2, 0.145, 0.02, { n: 14 }); cy(g, '#1e3a8a', W / 2 + 0.06, 0.405, D / 2, 0.025, 0.01); },
  valve_panel(g, W, D, ov) { bx(g, '#64748b', W / 2, 0.45, 0.08, 0.36, 0.5, 0.06); cy(g, '#94a3b8', W * 0.3, 0.32, 0.18, 0.03, 0.18, { rx: Math.PI / 2 }); cy(g, '#ef4444', W * 0.3, 0.32, 0.28, 0.07, 0.02, { rx: Math.PI / 2 }); cy(g, '#94a3b8', W * 0.7, 0.55, 0.16, 0.03, 0.14, { rx: Math.PI / 2 }); cy(g, '#eab308', W * 0.7, 0.55, 0.24, 0.06, 0.02, { rx: Math.PI / 2 }); cy(g, STEEL2, W / 2, 0.3, 0.06, 0.04, 0.6, { n: 8 }); ov.ind = [W / 2, 0.66, 0.112]; },
  rack(g, W, D) { const o = '#f97316', b = '#2563eb'; for (const x of [0.04, W / 2, W - 0.04]) { bx(g, b, x, 0.6, 0.06, 0.04, 1.2, 0.04); bx(g, b, x, 0.6, D - 0.06, 0.04, 1.2, 0.04); }
    for (let l = 0; l < 3; l++) { const y = 0.05 + l * 0.42; bx(g, o, W / 2, y, 0.06, W, 0.04, 0.04); bx(g, o, W / 2, y, D - 0.06, W, 0.04, 0.04); bx(g, '#a16207', W / 2, y + 0.03, D / 2, W * 0.96, 0.02, D * 0.8);
      for (let i = 0; i < 4; i++) { if ((i + l) % 5 === 4) continue; const h = 0.18 + ((i * 7 + l * 3) % 4) * 0.04; bx(g, ['#c08a53', '#d29b62', '#b07a45', '#e5c08f'][(i + l) % 4], 0.2 + i * (W - 0.4) / 3, y + 0.04 + h / 2, D / 2, 0.3, h, D * 0.7); } } },
  pallet(g, W, D) { bx(g, '#a16207', W / 2, 0.04, D / 2, W * 0.86, 0.07, D * 0.86); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) bx(g, ['#c08a53', '#d29b62', '#b07a45'][(i + j) % 3], W * 0.25 + i * W * 0.25, 0.2 + j * 0.24, D / 2, W * 0.23, 0.23, D * 0.74); bx(g, '#bae6fd', W / 2, 0.44, D / 2, W * 0.8, 0.012, D * 0.76); },
  hand_truck(g, W, D) { bx(g, '#dc2626', W / 2, 0.06, D * 0.55, 0.34, 0.04, 0.36); bx(g, '#dc2626', W / 2, 0.3, D * 0.3, 0.05, 0.46, 0.05, { rx: -0.2 }); bx(g, '#111827', W / 2, 0.54, D * 0.25, 0.18, 0.04, 0.04); for (const x of [W / 2 - 0.12, W / 2 + 0.12]) cy(g, '#111827', x, 0.04, D * 0.75, 0.04, 0.04, { rz: Math.PI / 2 }); },
  forklift(g, W, D) { bx(g, '#f59e0b', W / 2, 0.24, D * 0.55, W * 0.8, 0.3, D * 0.5); bx(g, '#1f2937', W / 2, 0.5, D * 0.62, W * 0.6, 0.06, D * 0.3); for (const x of [W * 0.2, W * 0.8]) { bx(g, '#1f2937', x, 0.62, D * 0.42, 0.03, 0.5, 0.03); bx(g, '#1f2937', x, 0.62, D * 0.78, 0.03, 0.5, 0.03); } bx(g, '#1f2937', W / 2, 0.88, D * 0.6, W * 0.66, 0.03, D * 0.4);
    bx(g, '#4b5563', W / 2, 0.55, D * 0.27, W * 0.7, 0.8, 0.04); for (const x of [W * 0.35, W * 0.65]) bx(g, '#9ca3af', x, 0.05, D * 0.12, 0.05, 0.03, D * 0.28); for (const [x, z] of [[W * 0.15, D * 0.4], [W * 0.85, D * 0.4], [W * 0.15, D * 0.8], [W * 0.85, D * 0.8]]) cy(g, '#111827', x, 0.08, z, 0.08, 0.06, { rz: Math.PI / 2 }); bx(g, '#111827', W / 2, 0.32, D * 0.9, W * 0.7, 0.18, 0.1); },
  locker(g, W, D) { bx(g, '#5eead4', W / 2, 0.45, D * 0.35, W * 0.96, 0.9, D * 0.6); for (let i = 0; i < 3; i++) { bx(g, '#2dd4bf', W * (0.18 + i * 0.32), 0.45, D * 0.66, W * 0.28, 0.84, 0.01); bx(g, '#0f766e', W * (0.18 + i * 0.32), 0.72, D * 0.665, W * 0.16, 0.012, 0.004); bx(g, '#334155', W * (0.18 + i * 0.32) + 0.06, 0.45, D * 0.67, 0.012, 0.05, 0.01); } },
  shoe_rack(g, W, D) { bx(g, '#d6b48a', W / 2, 0.22, D * 0.4, W * 0.94, 0.44, D * 0.6); for (let r = 0; r < 3; r++) { bx(g, '#b7895a', W / 2, 0.06 + r * 0.14, D * 0.45, W * 0.9, 0.015, D * 0.55); for (let i = 0; i < 5; i++) bx(g, ['#f8fafc', '#1f2937', '#60a5fa', '#f472b6'][(i + r) % 4], 0.12 + i * (W - 0.24) / 4, 0.1 + r * 0.14, D * 0.5, 0.08, 0.05, 0.16); } },
  air_shower(g, W, D, ov) { bx(g, '#e2e8f0', 0.06, 0.5, D / 2, 0.12, 1.0, D * 0.9); bx(g, '#e2e8f0', W - 0.06, 0.5, D / 2, 0.12, 1.0, D * 0.9); bx(g, '#cbd5e1', W / 2, 1.0, D / 2, W, 0.08, D * 0.9); for (let i = 0; i < 4; i++) { cy(g, '#64748b', 0.13, 0.25 + i * 0.2, D / 2, 0.025, 0.02, { rz: Math.PI / 2 }); cy(g, '#64748b', W - 0.13, 0.25 + i * 0.2, D / 2, 0.025, 0.02, { rz: Math.PI / 2 }); } ov.ind = [W - 0.06, 0.8, D * 0.95 + 0.01]; },
  boiler(g, W, D, ov) { cy(g, '#9ca3af', W / 2, 0.4, D / 2, 0.42, W * 0.8, { rz: Math.PI / 2, n: 18, rz2: 0.42 }); bx(g, '#6b7280', W / 2, 0.08, D / 2, W * 0.8, 0.16, D * 0.6); cy(g, '#4b5563', W * 0.25, 0.95, D / 2, 0.06, 0.4); cy(g, '#ef4444', W * 0.75, 0.86, D / 2, 0.05, 0.1); bx(g, '#1f2937', W * 0.9, 0.5, D * 0.85, 0.16, 0.2, 0.06); ov.ind = [W * 0.9, 0.55, D * 0.85 + 0.032]; },
  gas_tank(g, W, D) { for (const [x, z] of [[0.15, 0.15], [0.35, 0.18], [0.22, 0.36]]) { cy(g, '#16a34a', x, 0.28, z, 0.07, 0.5, { n: 10 }); sp(g, '#15803d', x, 0.53, z, 0.07); cy(g, '#9ca3af', x, 0.6, z, 0.02, 0.06, { n: 6 }); } },
  pump(g, W, D, ov) { bx(g, '#1d4ed8', W / 2, 0.06, D / 2, 0.36, 0.06, 0.24); cy(g, '#2563eb', W / 2 - 0.05, 0.18, D / 2, 0.1, 0.22, { rz: Math.PI / 2 }); cy(g, '#94a3b8', W / 2 + 0.12, 0.18, D / 2, 0.06, 0.1, { rz: Math.PI / 2 }); cy(g, STEEL2, W / 2 + 0.12, 0.3, D / 2, 0.03, 0.2, { n: 6 }); ov.ind = [W / 2 - 0.05, 0.31, D / 2]; },
  elec_panel(g, W, D, ov) { bx(g, '#9ca3af', W / 2, 0.45, D * 0.3, W * 0.9, 0.9, D * 0.5); bx(g, '#d1d5db', W * 0.3, 0.45, D * 0.555, W * 0.38, 0.8, 0.01); bx(g, '#d1d5db', W * 0.7, 0.45, D * 0.555, W * 0.38, 0.8, 0.01); bx(g, '#facc15', W * 0.3, 0.72, D * 0.56, 0.1, 0.09, 0.005); bx(g, '#111827', W * 0.3, 0.73, D * 0.562, 0.03, 0.03, 0.004); ov.ind = [W * 0.7, 0.75, D * 0.562]; },
  fire_ext(g, W, D) { bx(g, '#dc2626', W / 2, 0.42, 0.06, 0.2, 0.26, 0.02); cy(g, '#dc2626', W / 2, 0.16, 0.12, 0.05, 0.28); cy(g, '#111827', W / 2, 0.33, 0.12, 0.02, 0.06); bx(g, WHITE, W / 2, 0.42, 0.072, 0.14, 0.06, 0.004); },
  reception(g, W, D, ov) { bx(g, NAVY, W / 2, 0.24, D * 0.62, W * 0.96, 0.48, D * 0.36); bx(g, TEAL, W / 2, 0.36, D * 0.805, W * 0.96, 0.08, 0.01, { glow: true }); bx(g, WHITE, W / 2, 0.5, D * 0.6, W, 0.03, D * 0.44); bx(g, '#e5e7eb', W / 2, 0.36, D * 0.32, W * 0.8, 0.02, D * 0.3);
    bx(g, '#1f2937', W * 0.3, 0.6, D * 0.55, 0.18, 0.13, 0.02); bx(g, '#1f2937', W * 0.7, 0.6, D * 0.55, 0.18, 0.13, 0.02); cy(g, '#fde68a', W * 0.5, 0.56, D * 0.62, 0.04, 0.08); bx(g, '#d6b48a', W * 0.12, 0.6, D * 0.65, 0.08, 0.18, 0.08); sp(g, '#4ade80', W * 0.12, 0.72, D * 0.65, 0.08);
    ov.screen = [W * 0.3, 0.6, D * 0.55 + 0.012, 0.15, 0.1, 0]; },
  logo_wall(g, W, D) { bx(g, NAVY, W / 2, 0.55, 0.06, W, 1.1, 0.1); bx(g, TEAL, W / 2, 0.06, 0.12, W, 0.04, 0.02, { glow: true }); bx(g, TEAL2, W / 2, 1.08, 0.12, W, 0.04, 0.02, { glow: true });
    const t = textPlane('SB INTERLAB', W * 0.8, 0.32, { bg: NAVY, fg: '#ffffff', font: 92 }); t.position.set(W / 2, 0.72, 0.115); g.add(t);
    const t2 = textPlane('ยินดีต้อนรับ · WELCOME', W * 0.6, 0.12, { bg: NAVY, fg: '#5eead4', font: 54 }); t2.position.set(W / 2, 0.45, 0.115); g.add(t2); },
  scanner(g, W, D, ov) { cy(g, '#334155', W / 2, 0.02, D / 2, 0.12, 0.04); cy(g, '#94a3b8', W / 2, 0.3, D / 2, 0.025, 0.56, { n: 8 }); bx(g, '#1f2937', W / 2, 0.66, D / 2, 0.16, 0.22, 0.05); bx(g, '#0f172a', W / 2, 0.66, D / 2 + 0.026, 0.13, 0.16, 0.004); sp(g, '#111827', W / 2, 0.79, D / 2 + 0.02, 0.015);
    bx(g, '#cbd5e1', W / 2, 0.36, D / 2 + 0.12, 0.04, 0.04, 0.24); ov.screen = [W / 2, 0.66, D / 2 + 0.03, 0.12, 0.15, 1]; },
  time_clock(g, W, D, ov) { bx(g, '#e5e7eb', W / 2, 0.62, 0.05, 0.24, 0.3, 0.06); bx(g, '#111827', W / 2, 0.7, 0.082, 0.16, 0.08, 0.004); bx(g, '#9ca3af', W / 2, 0.52, 0.082, 0.12, 0.03, 0.01); bx(g, '#d1d5db', W / 2 + 0.2, 0.55, 0.04, 0.12, 0.3, 0.04); ov.screen = [W / 2, 0.7, 0.085, 0.14, 0.06, 1]; },
  notice(g, W, D) { bx(g, '#a16207', W / 2, 0.62, 0.05, W * 0.9, 0.5, 0.04); bx(g, '#d6b48a', W / 2, 0.62, 0.072, W * 0.84, 0.44, 0.005); const c = ['#fde68a', '#bfdbfe', '#fecaca', '#bbf7d0', '#ffffff', '#ddd6fe'];
    for (let i = 0; i < 6; i++) bx(g, c[i], W * (0.2 + (i % 3) * 0.3), 0.72 - Math.floor(i / 3) * 0.2, 0.077, 0.16, 0.13, 0.003, { rz: ((i * 37) % 9 - 4) * 0.02 }); },
  photo_frame(g, W, D) { bx(g, TEAL2, 0.05, 0.5, 0.1, 0.06, 1.0, 0.06); bx(g, TEAL2, W - 0.05, 0.5, 0.1, 0.06, 1.0, 0.06); bx(g, TEAL2, W / 2, 1.0, 0.1, W, 0.08, 0.06); bx(g, NAVY, W / 2, 0.55, 0.06, W - 0.12, 0.84, 0.02);
    const t = textPlane('📸 SB FAMILY', W * 0.8, 0.18, { bg: NAVY, fg: '#5eead4', font: 70 }); t.position.set(W / 2, 0.85, 0.072); g.add(t); for (let i = 0; i < 9; i++) sp(g, ['#f472b6', '#facc15', '#38bdf8'][i % 3], 0.15 + i * (W - 0.3) / 8, 1.06, 0.1, 0.035, { glow: true }); },
  tree(g, W, D) { cy(g, '#7c4a2a', W / 2, 0.25, D / 2, 0.05, 0.5, { n: 7 }); sp(g, '#3f8a3a', W / 2, 0.68, D / 2, 0.3, { ry: 0.26 }); sp(g, '#4d9b44', W / 2 + 0.1, 0.86, D / 2 - 0.05, 0.2); sp(g, '#357a31', W / 2 - 0.12, 0.8, D / 2 + 0.08, 0.18); },
  lamp_post(g, W, D, ov) { cy(g, '#1f2937', W / 2, 0.03, D / 2, 0.08, 0.06); cy(g, '#334155', W / 2, 0.55, D / 2, 0.025, 1.1, { n: 8 }); bx(g, '#1f2937', W / 2, 1.12, D / 2, 0.16, 0.05, 0.16); ov.bulb = [W / 2, 1.05, D / 2, 0.07]; },
  flower_bed(g, W, D) { bx(g, '#9ca3af', W / 2, 0.08, D / 2, W * 0.92, 0.16, D * 0.8); bx(g, '#5b3a22', W / 2, 0.165, D / 2, W * 0.86, 0.01, D * 0.7); for (let i = 0; i < 8; i++) sp(g, ['#f472b6', '#facc15', '#f87171', '#a78bfa'][i % 4], 0.1 + (i % 4) * (W - 0.2) / 3, 0.22, D * (0.35 + Math.floor(i / 4) * 0.3), 0.05); },
  rail(g, W, D) { bx(g, '#94a3b8', W / 2, 0.3, D / 2, 0.03, 0.6, 0.03); },
  conveyor(g, W, D, ov) { const along = W >= D, L = along ? W : D, T = along ? D : W;
    const B = (a, y, t, la, h, ta, hex, o) => along ? bx(g, hex, a, y, t, la, h, ta, o) : bx(g, hex, t, y, a, ta, h, la, o);
    B(L / 2, 0.3, T / 2, L, 0.04, T * 0.8, '#1f2937'); B(L / 2, 0.27, T * 0.08, L, 0.08, 0.04, '#64748b'); B(L / 2, 0.27, T * 0.92, L, 0.08, 0.04, '#64748b');
    for (let i = 0.2; i < L; i += 0.6) { B(i, 0.13, T * 0.08, 0.04, 0.26, 0.04, '#475569'); B(i, 0.13, T * 0.92, 0.04, 0.26, 0.04, '#475569'); }
    B(L - 0.1, 0.42, T * 0.92, 0.1, 0.16, 0.06, '#1f2937'); ov.ind = along ? [L - 0.1, 0.46, T * 0.92 + 0.032] : [T * 0.92 + 0.032, 0.46, L - 0.1]; ov.belt = { along, L, T, y: 0.37 }; },
  stairs(g, W, D) { const E = 1.3, N = 9; for (let i = 0; i < N; i++) { const h = (i + 1) * E / N; bx(g, i % 2 ? '#e2e8f0' : '#f1f5f9', (i + 0.5) * W / N, h / 2, D / 2, W / N + 0.002, h, D * 0.96); bx(g, '#facc15', (i + 0.95) * W / N, h + 0.004, D / 2, 0.03, 0.006, D * 0.9); }
    for (const z of [0.02, D - 0.02]) { for (let i = 0; i <= 4; i++) cy(g, '#64748b', i * W / 4, E * i / 4 + 0.3, z, 0.012, 0.6, { n: 6 }); const rl = bx(g, '#0f766e', W / 2, E / 2 + 0.6, z, Math.hypot(W, E), 0.03, 0.03); rl.rotation.z = Math.atan2(E, W); } },
};

// ══ ของจากโมเดล Kenney (ชุด My House) ══ [m3d, x ช่อง, z ช่อง, หมุน, สเกล]
const KM = {
  office_desk: [['desk_pc', 0, 0, 0], ['chair_office', 0.5, 1, 2]], file_cabinet: [['bookcase_closed', 0, 0, 0]], bookshelf: [['bookshelf', 0, 0, 0]],
  coffee_bar: [['coffee_bar', 0, 0, 0]], plant_big: [['plant_big', 0, 0, 0]], plant_tree: [['plant_tree', 0, -0.5, 0]], trashcan: [['trashcan', 0, 0, 0]],
  lamp_floor: [['lamp_floor_square', 0, 0, 0]], sofa: [['sofa_lounge', 0, 0, 0]], table_coffee: [['table_coffee', 0, 0, 0]], tv_board: [['tv_modern', 0, 0, 0]],
  chair: [['chair_cushion', 0, 0, 0]], stool: [['stool_bar', 0, 0, 0]], lab_fridge: [['fridge', 0, 0, 0]], sink: [['bath_sink', 0, 0, 0]], toilet: [['toilet', 0, 0, 0]],
  bench: [['bench', 0, 0, 0]], park_bench: [['bench', 0, 0, 0]], box: [['gift_pile', 0, 0, 0]], box_open: [['box_open', 0, 0, 0]], rug: [['rug_rect', 0, 0, 0]],
};
/** จุดนั่ง (u, v = สัดส่วนในพื้นที่ · y = ความสูงเบาะ · face = หันหน้า ×90°) */
const SEATS = {
  office_desk: [{ u: 0.5, v: 0.75, y: 0.3, face: 2 }], sofa: [{ u: 0.3, v: 0.6, y: 0.2, face: 0 }, { u: 0.7, v: 0.6, y: 0.2, face: 0 }],
  chair: [{ u: 0.5, v: 0.5, y: 0.26, face: 0 }], stool: [{ u: 0.5, v: 0.5, y: 0.42, face: 0 }],
  bench: [{ u: 0.3, v: 0.5, y: 0.2, face: 0 }, { u: 0.7, v: 0.5, y: 0.2, face: 0 }], park_bench: [{ u: 0.3, v: 0.5, y: 0.2, face: 0 }, { u: 0.7, v: 0.5, y: 0.2, face: 0 }],
};
/** จุดซ้อนทับของโมเดล Kenney (จอคอม · หลอดไฟ · จอทีวี) */
const KOV = {
  office_desk: { screen: [0.5, 0.62, 0.105, 0.17, 0.11, 0] }, lamp_floor: { bulb: [0.25, 0.62, 0.25, 0.09] }, tv_board: { screen: [0.5, 0.48, 0.07, 0.36, 0.2, 2] },
};

/** ยุบ group เป็น geometry เดียว (สีในจุดยอด) แยก lit / glow · ป้ายตัวอักษร (มี map) แยกไว้เป็น mesh พิเศษ */
function bake(root) {
  root.updateMatrixWorld(true);
  const buckets = { lit: [], glow: [] }, special = [];
  const n = new THREE.Matrix3();
  root.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    if (o.material.map) { special.push(o); return; }
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
    g.applyMatrix4(o.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    const c = o.material.color || new THREE.Color('#ffffff');
    const cnt = g.attributes.position.count, col = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', g.attributes.position); out.setAttribute('normal', g.attributes.normal); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    (o.material.userData?.glow || o.material.isMeshBasicMaterial ? buckets.glow : buckets.lit).push(out);
    n.getNormalMatrix(o.matrixWorld);
  });
  const merge = (list) => {
    if (!list.length) return null;
    let total = 0; for (const g of list) total += g.attributes.position.count;
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
    let o = 0;
    for (const g of list) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.computeBoundingBox(); out.computeBoundingSphere();
    return out;
  };
  const lit = merge(buckets.lit), glow = merge(buckets.glow);
  const bb = new THREE.Box3(); if (lit) bb.union(lit.boundingBox); if (glow) bb.union(glow.boundingBox);
  return { lit, glow, special, height: Math.max(0.2, bb.max.y || 0.5) };
}

async function kenneyGroup(kind, W, D) {
  const g = new THREE.Group();
  for (const [code, ox, oz, r, s] of KM[kind]) {
    const def = M3D[code]; if (!def) continue;
    const sub = await buildItem3D({ code, asset_meta: { m3d: code }, grid_w: def.grid[0], grid_h: def.grid[1] }).catch(() => null);
    if (!sub) continue;
    const sw = def.grid[0] * CELL, sd = def.grid[1] * CELL;
    const gw = (r % 2 ? sd : sw), gd = (r % 2 ? sw : sd);
    const pivot = new THREE.Group();
    pivot.position.set(ox * CELL + gw / 2, 0, oz * CELL + gd / 2);
    pivot.rotation.y = -r * Math.PI / 2;
    if (s) pivot.scale.setScalar(s);
    sub.position.set(-sw / 2, 0, -sd / 2);
    pivot.add(sub); g.add(pivot);
  }
  return g;
}

/** กระต่ายมาสคอตยักษ์ (ตุ๊กตากระต่ายของบ้าน ขยาย) บนแท่น */
async function mascotGroup(W, D) {
  const g = new THREE.Group();
  cy(g, '#111821', W / 2, 0.08, D / 2, 0.42, 0.16, { n: 20 }); cy(g, '#00c3b3', W / 2, 0.165, D / 2, 0.43, 0.012, { n: 20, glow: true });
  try {
    const { buildProcItem } = await import('./room_char3d.js');
    const b = buildProcItem('bunnyPlush', { asset_meta: { tint: { fur: '#ffffff' } } }, 0.5, 0.5);
    if (b) { const w = new THREE.Group(); w.add(b); w.scale.setScalar(2.1); w.position.set(W / 2 - 0.25 * 2.1, 0.17, D / 2 - 0.25 * 2.1); g.add(w); }
  } catch { /* ไม่เป็นไร */ }
  return g;
}

const cache = new Map();
/**
 * สร้างแม่แบบของชนิด kind (cache) · { lit, glow, special[], W, D, height, seats[], ov }
 * conveyor ต้องส่งขนาด (w, h ช่อง) เพราะยาวไม่เท่ากัน
 */
export async function decorTemplate(kind, gw, gh) {
  const key = kind === 'conveyor' ? `${kind}:${gw}x${gh}` : kind;
  if (cache.has(key)) return cache.get(key);
  const W = gw * CELL, D = gh * CELL;
  const pr = (async () => {
    let g = new THREE.Group(); const ov = {};
    if (kind === 'mascot') g = await mascotGroup(W, D);
    else if (P[kind]) P[kind](g, W, D, ov);
    else if (KM[kind]) {
      g = await kenneyGroup(kind, W, D);
      const k = KOV[kind];
      if (k) for (const [t, v] of Object.entries(k)) ov[t] = t === 'bulb' ? [v[0] * W * 2, v[1], v[2] * D * 2, v[3]] : [v[0] * W, v[1], v[2], v[3], v[4], v[5]];
    }
    const b = bake(g);
    return { ...b, W, D, ov, seats: SEATS[kind] || [] };
  })();
  cache.set(key, pr);
  return pr;
}

/** ค่าเริ่มต้นของสถานะ (เปิด = 1) */
export const DEFAULT_STATE = { fan_stand: 1, lamp_floor: 1, lamp_post: 1, filler: 1, mixer: 1, boiler: 1, pump: 1, valve_panel: 1, elec_panel: 1, conveyor: 1, tv_board: 1, box: 0, pallet: 0, printer: 1, lab_bench: 1, fume_hood: 1, scale_bench: 1, air_shower: 1 };
/** การใช้งาน → อีโมจิเหนือหัว */
export const ACT_EMO = { work: '💻', lab: '🧪', use: '✋', drink: '🥤', coffee: '☕', scan: '🙂', clock: '🕒', board: '📋', photo: '📸', read: '📖', wash: '🧼', tv: '📺', toggle: '👆', box: '📦' };
