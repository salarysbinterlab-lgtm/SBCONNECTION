// js/views/company_engine.js — 🏢 บริษัท SB · เอนจินแมพโรงงาน 3D (#0298 M4–M5 · #0300 รอบ N)
//   แมพ: frontend/maps/sb_factory.json (93×91 ช่อง · 1 ช่อง = 1 ม. = CELL หน่วยโลก) + sb_factory_decor.json (พื้น/ของ/ชั้น 2)
//   ไม่หน่วง: พื้นชนิดละ 1 mesh · กำแพง 1 mesh · ของชนิดเดียวกันทั้งแมพ = InstancedMesh 1 ชิ้น (วาดเฉพาะใกล้กล้อง)
//             จอ/ไฟสถานะ/หลอดไฟ = instanced เปลี่ยนแค่สี · ใบพัด/กล่องบนสายพานขยับเฉพาะที่อยู่ใกล้ · ตัวละครคนอื่นวาดเฉพาะใกล้สุด
//   การเดิน: WASD/ลูกศร/จอย (ชนกำแพง/ของจริง) · แตะพื้น = A* 8 ทิศ · แตะของ = เดินไปใช้ · แตะคน = onPersonTap · บันได = เปลี่ยนชั้น
//   ในอาคารสว่างตลอด (ฟ้า/นอกอาคารยังเปลี่ยนตามช่วงเวลา)
import { THREE } from '../core/room3d_assets.js';
import { createCharacter3D } from '../core/room_char3d.js';
import { createOutdoor, skyParams } from '../core/room3d_sky.js';
import { decorTemplate, DEFAULT_STATE, ACT_EMO } from '../core/company_decor.js';

const CELL = 0.5;
const WALL_H = 0.55, FACTORY_H = 0.95, WALL_T = 0.05;
const SPEED = 2.6, R = 0.24;
const PHASE_H = { dawn: 7.5, day: 12.5, dusk: 17.6, night: 22.5 };
const TIER = { fast: { pr: 1, aa: false, reach: 13, cap: 15 }, balanced: { pr: 1.5, aa: true, reach: 18, cap: 25 }, pretty: { pr: 2, aa: true, reach: 24, cap: 40 } };

function rleRow(s) { const o = []; const re = /(\d+)([a-z])/g; let m; while ((m = re.exec(s))) for (let i = 0; i < +m[1]; i++) o.push(m[2]); return o; }

/** ตารางเดิน: กำแพงขอบช่อง + ช่องทึบ */
export function buildGrid(map) {
  const W = map.w, H = map.h;
  const vw = new Uint8Array((W + 1) * H), hw = new Uint8Array(W * (H + 1)), solid = new Uint8Array(W * H);
  for (const [x, y, n, k] of map.wall_v) for (let i = 0; i < n; i++) if (y + i < H) vw[(y + i) * (W + 1) + x] = k;
  for (const [x, y, n, k] of map.wall_h) for (let i = 0; i < n; i++) if (x + i < W) hw[y * W + x + i] = k;
  for (const [x, y, w, h] of map.blocks || []) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) solid[(y + j) * W + x + i] = 1;
  const inb = (c, r) => c >= 0 && r >= 0 && c < W && r < H;
  const free = (c, r) => inb(c, r) && !solid[r * W + c];
  const step4 = (c, r, dc, dr) => {
    const nc = c + dc, nr = r + dr;
    if (!free(nc, nr)) return false;
    if (dc === 1) return !vw[r * (W + 1) + c + 1];
    if (dc === -1) return !vw[r * (W + 1) + c];
    if (dr === 1) return !hw[(r + 1) * W + c];
    return !hw[r * W + c];
  };
  const step = (c, r, dc, dr) => (!dc || !dr) ? step4(c, r, dc, dr)
    : step4(c, r, dc, 0) && step4(c + dc, r, 0, dr) && step4(c, r, 0, dr) && step4(c, r + dr, dc, 0);
  return { W, H, vw, hw, solid, free, step, step4 };
}

/** A* บนตาราง (คืนรายการจุดกลางช่อง [x, y] หน่วย ม.) */
export function findPath(G, sx, sy, tx, ty, maxNodes = 14000) {
  const W = G.W, H = G.H;
  const s = Math.floor(sy) * W + Math.floor(sx);
  const t = Math.floor(ty) * W + Math.floor(tx);
  if (!G.free(t % W, (t / W) | 0)) return null;
  const g = new Float32Array(W * H).fill(Infinity), came = new Int32Array(W * H).fill(-1), closed = new Uint8Array(W * H);
  const heap = []; const push = (n, f) => { heap.push([f, n]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const tc = t % W, tr = (t / W) | 0;
  const hfn = (n) => { const dx = Math.abs((n % W) - tc), dy = Math.abs(((n / W) | 0) - tr); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  g[s] = 0; push(s, hfn(s));
  let seen = 0;
  while (heap.length && seen < maxNodes) {
    const [, n] = pop();
    if (closed[n]) continue;
    closed[n] = 1; seen++;
    if (n === t) break;
    const c = n % W, r = (n / W) | 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dc && !dr) continue;
      if (!G.step(c, r, dc, dr)) continue;
      const m = (r + dr) * W + c + dc, ng = g[n] + (dc && dr ? 1.414 : 1);
      if (ng < g[m]) { g[m] = ng; came[m] = n; push(m, ng + hfn(m)); }
    }
  }
  if (came[t] < 0 && t !== s) return null;
  const out = []; for (let n = t; n !== s && n >= 0; n = came[n]) out.push([(n % W) + 0.5, ((n / W) | 0) + 0.5]);
  out.reverse();
  const sm = []; for (let i = 0; i < out.length; i++) { const a = sm[sm.length - 2], b = sm[sm.length - 1], c = out[i]; if (a && b && (b[0] - a[0]) === (c[0] - b[0]) && (b[1] - a[1]) === (c[1] - b[1])) sm[sm.length - 1] = c; else sm.push(c); }
  return sm;
}

function textSprite(text, { bg = 'rgba(17,24,33,.78)', fg = '#ffffff', font = 30, scale = 0.0038 } = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  g.font = `700 ${font}px Prompt, 'Segoe UI', sans-serif`;
  const w = Math.ceil(g.measureText(text).width) + 24, h = font + 16;
  c.width = w; c.height = h;
  g.font = `700 ${font}px Prompt, 'Segoe UI', sans-serif`;
  g.fillStyle = bg; const r = h / 2; g.beginPath(); g.moveTo(r, 0); g.arcTo(w, 0, w, h, r); g.arcTo(w, h, 0, h, r); g.arcTo(0, h, 0, 0, r); g.arcTo(0, 0, w, 0, r); g.fill();
  g.fillStyle = fg; g.textBaseline = 'middle'; g.fillText(text, 12, h / 2 + 1);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 2;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  sp.scale.set(w * scale, h * scale, 1);
  return sp;
}

// ── ลายพื้นแบบ My House (วาดครั้งเดียว · 1 รูป = 4×4 ช่อง) ──
function floorTexture(kind) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); let seed = kind.charCodeAt(0) * 99 + 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const fill = (col) => { g.fillStyle = col; g.fillRect(0, 0, S, S); };
  const speck = (n, cols, sz = 2) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(rnd() * S, rnd() * S, sz, sz); } };
  const grid = (step, col, lw = 2) => { g.strokeStyle = col; g.lineWidth = lw; for (let i = 0; i <= S; i += step) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); } };
  switch (kind) {
    case 'w': case 'p': { // ไม้ลามิเนต (โถงชั้น 2 สีอ่อนกว่า)
      const base = kind === 'w' ? ['#d9a86c', '#cf9c5f', '#e0b47b', '#c99456'] : ['#ead2ae', '#e3c79f', '#efdbbd', '#dcc097'];
      const ph = S / 8;
      for (let r = 0; r < 8; r++) {
        let x = -((r * 37) % 96), i = r;
        while (x < S) { const L = 80 + rnd() * 70; g.fillStyle = base[i++ % 4]; g.fillRect(x, r * ph, L, ph); g.fillStyle = 'rgba(80,50,20,.25)'; g.fillRect(x, r * ph, 2, ph); x += L; }
        g.fillStyle = 'rgba(80,50,20,.28)'; g.fillRect(0, r * ph, S, 2);
      }
      for (let i = 0; i < 120; i++) { g.fillStyle = 'rgba(120,80,40,.08)'; g.fillRect(rnd() * S, rnd() * S, 30 + rnd() * 40, 1); }
      break;
    }
    case 't': fill('#f3f6f9'); speck(200, ['#e6ebf0', '#fbfdff']); grid(S / 4, '#d5dde5', 3); break;
    case 'k': fill('#d7ecf3'); speck(120, ['#c7e2ec', '#e6f5fa']); grid(S / 8, '#b5d3de', 2); break;
    case 'e': fill('#b7e4cd'); speck(500, ['#a9dbc1', '#c6ecd9'], 3); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, S, S / 3); break;
    case 'g': fill('#cfd6dd'); speck(500, ['#c2cad2', '#dbe1e7'], 3); break;
    case 'b': fill('#bdd5ea'); speck(500, ['#afcbe3', '#cce0f1'], 3); break;
    case 'c': fill('#dcdad3'); speck(900, ['#cfcdc5', '#e7e5df', '#c8c6bd'], 2); g.strokeStyle = 'rgba(120,115,105,.35)'; g.lineWidth = 2; g.strokeRect(1, 1, S - 2, S - 2); break;
    case 'h': fill('#e6e4dc'); speck(600, ['#dad8cf', '#efede7'], 2); grid(S / 2, 'rgba(150,145,130,.35)', 2); break;
    case 'm': {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#f6f1e8' : '#ece4d6'; g.fillRect(x * S / 4, y * S / 4, S / 4, S / 4); }
      g.strokeStyle = 'rgba(160,140,110,.25)'; g.lineWidth = 1.2;
      for (let i = 0; i < 14; i++) { g.beginPath(); let x = rnd() * S, y = rnd() * S; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (rnd() - 0.3) * 60; y += (rnd() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
      grid(S / 4, 'rgba(190,170,140,.6)', 2); break;
    }
    case 'l': fill('#86c060'); speck(1400, ['#7ab454', '#93cc6c', '#6ea84a'], 3); break;
    case 'a': { fill('#cfccc4'); g.fillStyle = '#c2bfb6'; for (let y = 0; y < 8; y++) for (let x = 0; x < 5; x++) { const ox = (y % 2) * S / 8; g.fillRect(x * S / 4 - ox + 2, y * S / 8 + 2, S / 4 - 4, S / 8 - 4); } speck(400, ['#bdb9b0', '#d8d5ce'], 2); break; }
    default: fill('#e5e7eb');
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

export function createCompanyEngine(container, map, decor, { meAvatar, meNick = '', settings = {} } = {}, cb = {}) {
  const W = map.w, H = map.h, RW = W * CELL, RD = H * CELL;
  const opt = { names: 'all', fx: true, sky: 'auto', outdoor: true, fpsCap: 60, ...settings };
  let saved = null; try { saved = localStorage.getItem('sbc.room3d.gfx'); } catch { /* ไม่เป็นไร */ }
  let tier = TIER[saved] ? saved : 'pretty'; // #0307: เข้าครั้งแรกเป็น ✨ สวยสุด
  const stairs = decor.stairs;
  const L2def = decor.levels[1];
  const ELEV2 = L2def.elev;
  const inStairs = (x, y) => x >= stairs.x && x < stairs.x + stairs.w && y >= stairs.y && y < stairs.y + stairs.h;
  const stairsElev = (x) => ELEV2 * Math.min(1, Math.max(0, (x - stairs.x) / stairs.w));
  let dead = false;

  // ── renderer / scene ──
  let renderer;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#dff3ff');
  scene.fog = new THREE.Fog(0xdff3ff, 30, 80);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 220);
  // ในอาคารสว่างตลอด: แสงคงที่ ไม่ขึ้นกับช่วงเวลา
  const hemi = new THREE.HemisphereLight(0xffffff, 0xc8d0d8, 1.75); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.25); sun.position.set(RW / 2 + 12, 16, RD / 2 + 10); scene.add(sun);
  const outdoor = createOutdoor(RW, RD); scene.add(outdoor.group);
  const lvl1 = new THREE.Group(), lvl2 = new THREE.Group(); scene.add(lvl1, lvl2); lvl2.visible = false;
  const disposables = [];

  // ── ตารางเดินของแต่ละชั้น ──
  const G1 = buildGrid(map);
  const G2 = buildGrid({ w: W, h: H, wall_v: L2def.wall_v, wall_h: L2def.wall_h, blocks: [] });
  {
    const [x0, y0, w, h] = L2def.rect;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!((x >= x0 && x < x0 + w && y >= y0 && y < y0 + h) || inStairs(x, y))) G2.solid[y * W + x] = 1;
  }
  // บันได: ข้างราว + ปลายบนชั้นล่างเป็นผนัง (ขึ้นได้จากฝั่งล่างเท่านั้น · ไม่กลายเป็นทางลัด)
  for (const G of [G1, G2]) for (let x = stairs.x; x < stairs.x + stairs.w; x++) { G.hw[stairs.y * W + x] = 1; G.hw[(stairs.y + stairs.h) * W + x] = 1; }
  for (let y = stairs.y; y < stairs.y + stairs.h; y++) G1.vw[y * (W + 1) + stairs.x + stairs.w] = 1;
  const levels = [null, { id: 1, elev: 0, G: G1, group: lvl1, objs: [], labels: [] }, { id: 2, elev: ELEV2, G: G2, group: lvl2, objs: [], labels: [] }];
  let level = 1;
  const Lv = () => levels[level];

  // ── พื้น (ชนิดละ 1 mesh · ลาย My House) ──
  function buildFloor(rows, elev, group, skip) {
    const byKind = new Map();
    rows.forEach((row, r) => rleRow(row).forEach((k, c) => {
      if (k === 'o' || (skip && skip(c, r))) return;
      let a = byKind.get(k); if (!a) { a = { p: [], u: [] }; byKind.set(k, a); }
      const x0 = c * CELL, x1 = x0 + CELL, z0 = r * CELL, z1 = z0 + CELL;
      for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) { a.p.push(x, elev, z); a.u.push(x / 2, -z / 2); }
    }));
    for (const [k, a] of byKind) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(a.p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(a.u, 2)); geo.computeVertexNormals();
      const tex = floorTexture(k), m = new THREE.MeshLambertMaterial({ map: tex });
      const mesh = new THREE.Mesh(geo, m); mesh.name = 'floor_' + k; group.add(mesh); disposables.push(geo, m, tex);
    }
  }
  buildFloor(decor.levels[0].floor, 0, lvl1);
  buildFloor(L2def.floor, ELEV2 + 0.004, lvl2, (c, r) => inStairs(c, r));
  {
    const [x0, y0, w, h] = L2def.rect; // แผ่นพื้นชั้น 2
    const geo = new THREE.BoxGeometry(w * CELL, 0.08, h * CELL), m = new THREE.MeshLambertMaterial({ color: '#e5e7eb' });
    const slab = new THREE.Mesh(geo, m); slab.position.set((x0 + w / 2) * CELL, ELEV2 - 0.04, (y0 + h / 2) * CELL); lvl2.add(slab); disposables.push(geo, m);
  }

  // ── กำแพง (ภายในสีครีม · ผนังนอกอาคารเทาฟ้า + หน้าต่าง · กำแพงโรงงานกรมท่า · ราวกระจกชั้น 2) ──
  const floorRows = decor.levels[0].floor.map(rleRow);
  const outdoorCell = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return true; const k = floorRows[y][x]; return k === 'a' || k === 'l'; };
  function buildWalls(wv, wh, elev, group, isL1) {
    const P = [], C = [], GP = [], GC = [];
    const box = (x0, y0, z0, x1, y1, z1, hex, topHex, Pp = P, Cc = C) => {
      const c = new THREE.Color(hex), t = new THREE.Color(topHex || hex);
      const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
      const faces = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]];
      faces.forEach((f, fi) => { const cc = fi === 4 ? t : c; for (const idx of [f[0], f[1], f[2], f[0], f[2], f[3]]) { Pp.push(...v[idx]); Cc.push(cc.r, cc.g, cc.b); } });
    };
    const style = (k, ext) => k === 2 ? ['#1e293b', '#00c3b3', FACTORY_H, WALL_T * 2.4] : ext ? ['#e2e8f0', '#111821', WALL_H, WALL_T * 1.4] : ['#f5f1e8', '#049f95', WALL_H, WALL_T];
    for (const [x, y, n, k] of wv) {
      if (k === 3) { box(x * CELL - 0.015, elev, y * CELL, x * CELL + 0.015, elev + 0.32, (y + n) * CELL, '#bae6fd', '#0f766e', GP, GC); continue; }
      for (let i = 0; i < n; i++) {
        const yy = y + i, ext = isL1 && k === 1 && (outdoorCell(x - 1, yy) !== outdoorCell(x, yy));
        const [col, top, h, t] = style(k, ext);
        box(x * CELL - t, elev, yy * CELL, x * CELL + t, elev + h, (yy + 1) * CELL, col, top);
        if (ext && yy % 3 === 1) box(x * CELL - t - 0.006, elev + 0.18, yy * CELL + 0.05, x * CELL + t + 0.006, elev + 0.44, (yy + 1) * CELL - 0.05, '#93c5fd', '#e0f2fe', GP, GC);
      }
    }
    for (const [x, y, n, k] of wh) {
      if (k === 3) { box(x * CELL, elev, y * CELL - 0.015, (x + n) * CELL, elev + 0.32, y * CELL + 0.015, '#bae6fd', '#0f766e', GP, GC); continue; }
      for (let i = 0; i < n; i++) {
        const xx = x + i, ext = isL1 && k === 1 && (outdoorCell(xx, y - 1) !== outdoorCell(xx, y));
        const [col, top, h, t] = style(k, ext);
        box(xx * CELL, elev, y * CELL - t, (xx + 1) * CELL, elev + h, y * CELL + t, col, top);
        if (ext && xx % 3 === 1) box(xx * CELL + 0.05, elev + 0.18, y * CELL - t - 0.006, (xx + 1) * CELL - 0.05, elev + 0.44, y * CELL + t + 0.006, '#93c5fd', '#e0f2fe', GP, GC);
      }
    }
    const mk = (Pp, Cc, m) => { if (!Pp.length) { m.dispose(); return; } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(Pp, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); geo.computeVertexNormals(); group.add(new THREE.Mesh(geo, m)); disposables.push(geo, m); };
    mk(P, C, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    mk(GP, GC, new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.72 }));
  }
  buildWalls(map.wall_v, map.wall_h, 0, lvl1, true);
  buildWalls(L2def.wall_v, L2def.wall_h, ELEV2, lvl2, false);

  // ── ป้ายชื่อห้อง (เล็กลง · ป้ายสายพานโชว์เฉพาะใกล้) ──
  const addLabel = (lv, x, y, t, o = {}) => {
    const s = textSprite(t, o); s.position.set(x * CELL, levels[lv].elev + (o.h || 0.72), y * CELL); s.visible = false; levels[lv].group.add(s);
    levels[lv].labels.push({ sp: s, x, y, t, near: /สายพาน/.test(t), always: !!o.always, sys: !!o.always });
  };
  for (const l of map.labels) addLabel(1, l.x, l.y, l.t);
  addLabel(1, decor.center.x, decor.center.y - 1.2, decor.center.t, { bg: 'rgba(0,195,179,.92)', always: true, h: 1.25, scale: 0.0048 });
  addLabel(1, map.assembly.x, map.assembly.y, '🟢 จุดรวมพล', { bg: 'rgba(22,163,74,.92)', always: true, h: 1.0 });
  addLabel(1, stairs.x + 1, stairs.y - 0.6, '🪜 ชั้น 2 · R&D · HR · จัดซื้อ · QCM', { bg: 'rgba(17,24,33,.9)', always: true, h: 1.45 });
  for (const l of L2def.labels) addLabel(2, l.x, l.y, l.t);

  // ── ของตกแต่ง / ของใช้ได้ ──
  const kindsDef = decor.kinds;
  const dimsOf = (k, r, it) => { const g = k === 'conveyor' ? [it[4], it[5]] : kindsDef[k].g; return r % 2 ? [g[1], g[0]] : [g[0], g[1]]; };
  function frontCell(o) {
    const { gx, gy, r, gw, gh } = o;
    if (r === 0) return [gx + Math.floor((gw - 1) / 2), gy + gh];
    if (r === 2) return [gx + Math.floor((gw - 1) / 2), gy - 1];
    if (r === 1) return [gx - 1, gy + Math.floor((gh - 1) / 2)];
    return [gx + gw, gy + Math.floor((gh - 1) / 2)];
  }
  const objById = new Map();
  for (const lv of [1, 2]) {
    const L = levels[lv];
    decor.levels[lv - 1].items.forEach((it, i) => {
      const [k, gx, gy, r0] = it; if (!kindsDef[k]) return;
      const r = (r0 | 0) & 3, [gw, gh] = dimsOf(k, r, it);
      const o = {
        oid: lv * 10000 + i, lvl: lv, kind: k, gx, gy, r, gw, gh, act: kindsDef[k].a, solid: !!kindsDef[k].s, it,
        cx: gx + gw / 2, cy: gy + gh / 2, state: DEFAULT_STATE[k] ?? 0, tpl: null, height: 0.5, matrix: new THREE.Matrix4(), seats: [],
      };
      L.objs.push(o); objById.set(o.oid, o);
      if (o.solid && k !== 'conveyor') for (let y = gy; y < gy + gh; y++) for (let x = gx; x < gx + gw; x++) if (x >= 0 && y >= 0 && x < W && y < H) L.G.solid[y * W + x] = 1;
    });
  }
  const allObjs = [...levels[1].objs, ...levels[2].objs];
  const litMat = new THREE.MeshLambertMaterial({ vertexColors: true }), glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  disposables.push(litMat, glowMat);
  const meshes = new Map(); // key → { tpl, key, objs[], lit, glow, big }
  const tplKeyOf = (o) => o.kind === 'conveyor' ? `conveyor:${o.it[4]}x${o.it[5]}` : o.kind;
  let ready = false;

  // ── ของซ้อนทับ (จอ · ไฟสถานะ · หลอดไฟ · ใบพัด · กล่องบนสายพาน) ──
  const PLANE = new THREE.PlaneGeometry(1, 1), BALL = new THREE.SphereGeometry(0.5, 10, 8), BELT_BOX = new THREE.BoxGeometry(0.16, 0.12, 0.16);
  const BLADES = (() => {
    const pos = [];
    for (let i = 0; i < 4; i++) { const p = new THREE.BoxGeometry(0.05, 0.3, 0.008).toNonIndexed(); p.translate(0, 0.13, 0); p.rotateZ(i * Math.PI / 2 + 0.3); pos.push(...p.attributes.position.array); p.dispose(); }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.computeVertexNormals(); return out;
  })();
  disposables.push(PLANE, BALL, BELT_BOX, BLADES);
  const ov = { screen: null, ind: null, bulb: null, blade: null, belt: null };
  const ovObjs = { screen: [], ind: [], bulb: [], blade: [], belt: [] };
  let dirtyOv = true, visT = 0;
  const _m = new THREE.Matrix4(), _t = new THREE.Matrix4(), _s = new THREE.Matrix4(), _c = new THREE.Color(), _v = new THREE.Vector3();
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const lvlShown = (o) => o.lvl === 1 || level === 2;

  const tplLoad = (async () => {
    const keys = new Map();
    for (const o of allObjs) {
      const g = o.kind === 'conveyor' ? [o.it[4], o.it[5]] : kindsDef[o.kind].g;
      if (!keys.has(tplKeyOf(o))) keys.set(tplKeyOf(o), decorTemplate(o.kind, g[0], g[1]));
      if (o.kind === 'box' && !keys.has('box_open')) keys.set('box_open', decorTemplate('box_open', g[0], g[1]));
    }
    const tpls = new Map();
    await Promise.all([...keys].map(async ([key, pr]) => { try { tpls.set(key, await pr); } catch (e) { console.warn('[company decor]', key, e); } }));
    if (dead) return;
    const pivot = new THREE.Matrix4(), rot = new THREE.Matrix4(), off = new THREE.Matrix4();
    for (const o of allObjs) {
      const tpl = tpls.get(tplKeyOf(o)); if (!tpl) continue;
      o.tpl = tpl; o.height = tpl.height;
      pivot.makeTranslation((o.gx + o.gw / 2) * CELL, levels[o.lvl].elev, (o.gy + o.gh / 2) * CELL);
      rot.makeRotationY(-o.r * Math.PI / 2); off.makeTranslation(-tpl.W / 2, 0, -tpl.D / 2);
      o.matrix.copy(pivot).multiply(rot).multiply(off);
      o.seats = tpl.seats.map((s) => { const v = new THREE.Vector3(s.u * tpl.W, 0, s.v * tpl.D).applyMatrix4(o.matrix); return { x: v.x / CELL, y: v.z / CELL, h: s.y, yaw: (s.face - o.r) * Math.PI / 2 }; });
      for (const sm of tpl.special) { const c = sm.clone(); c.matrixAutoUpdate = false; c.matrix.copy(o.matrix).multiply(sm.matrixWorld); levels[o.lvl].group.add(c); }
    }
    for (const [key, tpl] of tpls) {
      const list = (key === 'box' || key === 'box_open') ? allObjs.filter((o) => o.kind === 'box' && o.tpl) : allObjs.filter((o) => o.tpl && tplKeyOf(o) === key);
      if (!list.length) continue;
      const e = { tpl, key, objs: list, lit: null, glow: null, big: tpl.height > 0.75 || (tpl.W * tpl.D) > 0.9 };
      if (tpl.lit) { e.lit = new THREE.InstancedMesh(tpl.lit, litMat, list.length); e.lit.count = 0; e.lit.frustumCulled = false; scene.add(e.lit); }
      if (tpl.glow) { e.glow = new THREE.InstancedMesh(tpl.glow, glowMat, list.length); e.glow.count = 0; e.glow.frustumCulled = false; scene.add(e.glow); }
      meshes.set(key, e);
    }
    buildOverlays();
    ready = true; visT = 0; dirtyOv = true;
    cb.onDecorReady?.({ objects: allObjs.length, kinds: meshes.size });
  })();

  function buildOverlays() {
    for (const o of allObjs) if (o.tpl) for (const t of Object.keys(ovObjs)) if (o.tpl.ov[t]) ovObjs[t].push(o);
    const mk = (geo, n, m) => { if (!n) { m.dispose(); return null; } const im = new THREE.InstancedMesh(geo, m, n); im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im); disposables.push(m); return im; };
    ov.screen = mk(PLANE, ovObjs.screen.length, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    ov.ind = mk(BALL, ovObjs.ind.length, new THREE.MeshBasicMaterial());
    ov.bulb = mk(BALL, ovObjs.bulb.length, new THREE.MeshBasicMaterial());
    ov.blade = mk(BLADES, ovObjs.blade.length, new THREE.MeshLambertMaterial({ color: '#94a3b8', side: THREE.DoubleSide }));
    ov.belt = mk(BELT_BOX, 240, new THREE.MeshLambertMaterial({ color: '#c08a53' }));
    for (const im of [ov.screen, ov.ind, ov.bulb]) if (im) { for (let i = 0; i < im.count; i++) im.setColorAt(i, _c.set('#ffffff')); }
    placeStaticOverlays();
  }
  function placeStaticOverlays() {
    const put = (im, list, fn) => { if (!im) return; list.forEach((o, i) => { if (lvlShown(o)) { fn(o); im.setMatrixAt(i, _m); } else im.setMatrixAt(i, ZERO); }); im.instanceMatrix.needsUpdate = true; };
    put(ov.screen, ovObjs.screen, (o) => { const [x, y, z, w, h] = o.tpl.ov.screen; _m.copy(o.matrix).multiply(_t.makeTranslation(x, y, z)).multiply(_s.makeScale(w, h, 1)); });
    put(ov.ind, ovObjs.ind, (o) => { const [x, y, z] = o.tpl.ov.ind; _m.copy(o.matrix).multiply(_t.makeTranslation(x, y, z)).multiply(_s.makeScale(0.05, 0.05, 0.05)); });
    put(ov.bulb, ovObjs.bulb, (o) => { const [x, y, z, r] = o.tpl.ov.bulb; _m.copy(o.matrix).multiply(_t.makeTranslation(x, y, z)).multiply(_s.makeScale(r * 2, r * 2, r * 2)); });
  }
  /** สีจอ/ไฟตามสถานะ + ท่าของคน (ใช้คอม = จอสว่าง · สแกนหน้า = เขียว) */
  function paintOverlays() {
    const busy = new Set();
    for (const a of actors.values()) if (a.useOid) busy.add(a.useOid);
    if (ov.screen) {
      ovObjs.screen.forEach((o, i) => {
        const mode = o.tpl.ov.screen[5];
        _c.set(mode === 1 ? (busy.has(o.oid) ? '#22c55e' : '#38bdf8') : mode === 2 ? (o.state ? '#60a5fa' : '#1f2937') : (busy.has(o.oid) ? '#5eead4' : '#1e293b'));
        ov.screen.setColorAt(i, _c);
      });
      ov.screen.instanceColor.needsUpdate = true;
    }
    if (ov.ind) { ovObjs.ind.forEach((o, i) => { ov.ind.setColorAt(i, _c.set(o.state || busy.has(o.oid) ? '#22c55e' : '#ef4444')); }); ov.ind.instanceColor.needsUpdate = true; }
    if (ov.bulb) { ovObjs.bulb.forEach((o, i) => { ov.bulb.setColorAt(i, _c.set(o.state ? '#fef08a' : '#6b7280')); }); ov.bulb.instanceColor.needsUpdate = true; }
    dirtyOv = false;
  }
  let animT = 0;
  function tickOverlays(dt) {
    animT += dt;
    const lim = (TIER[tier].reach * 0.8) ** 2;
    const near = (o) => lvlShown(o) && ((o.cx * CELL - cam.tx) ** 2 + (o.cy * CELL - cam.tz) ** 2) < lim;
    if (ov.blade) {
      ovObjs.blade.forEach((o, i) => {
        if (!near(o)) { ov.blade.setMatrixAt(i, ZERO); return; }
        const [x, y, z] = o.tpl.ov.blade;
        _m.copy(o.matrix).multiply(_t.makeTranslation(x, y, z)).multiply(_s.makeRotationZ(o.state ? animT * 14 + i : i));
        ov.blade.setMatrixAt(i, _m);
      });
      ov.blade.instanceMatrix.needsUpdate = true;
    }
    if (ov.belt) {
      let n = 0;
      for (const o of ovObjs.belt) {
        if (!o.state || !near(o)) continue;
        const b = o.tpl.ov.belt;
        for (let s = (animT * 0.5) % 0.7; s < b.L - 0.05 && n < 240; s += 0.7) {
          _v.set(b.along ? s : b.T / 2, b.y + 0.06, b.along ? b.T / 2 : s).applyMatrix4(o.matrix);
          ov.belt.setMatrixAt(n++, _m.makeTranslation(_v.x, _v.y, _v.z));
        }
      }
      ov.belt.count = n; ov.belt.instanceMatrix.needsUpdate = true;
    }
  }
  /** วาดของเฉพาะที่อยู่ใกล้กล้อง (ทุก ~0.4 วิ) */
  function updateVisible() {
    const reach = TIER[tier].reach, rb = reach * reach, rs = (reach * 0.62) ** 2;
    for (const e of meshes.values()) {
      let n = 0;
      const lim = e.big ? rb : rs;
      for (const o of e.objs) {
        if (!lvlShown(o)) continue;
        if (o.kind === 'box' && (e.key === 'box_open') !== !!o.state) continue; // กล่องปิด/เปิด
        if ((o.cx * CELL - cam.tx) ** 2 + (o.cy * CELL - cam.tz) ** 2 > lim) continue;
        if (e.lit) e.lit.setMatrixAt(n, o.matrix);
        if (e.glow) e.glow.setMatrixAt(n, o.matrix);
        n++;
      }
      if (e.lit) { e.lit.count = n; e.lit.instanceMatrix.needsUpdate = true; }
      if (e.glow) { e.glow.count = n; e.glow.instanceMatrix.needsUpdate = true; }
    }
  }

  // ── ท้องฟ้า/ช่วงเวลา (เปลี่ยนเฉพาะฟ้าและนอกอาคาร) ──
  function applySky() {
    const d = new Date(), hNow = d.getHours() + d.getMinutes() / 60;
    const h = opt.sky === 'auto' ? hNow : PHASE_H[opt.sky] ?? hNow;
    const p = skyParams(opt.sky === 'auto' ? hNow : opt.sky);
    outdoor.setDetail(opt.outdoor !== false ? (tier === 'fast' ? 'lite' : 'full') : 'off');
    if (opt.outdoor !== false) { outdoor.apply(p, h); scene.background.copy(p.hor); scene.fog.color.copy(p.hor); } else { scene.background.set('#e9e4da'); scene.fog.color.set('#e9e4da'); }
  }
  const skyTimer = setInterval(() => { if (opt.sky === 'auto') applySky(); }, 30000);

  // ── ตัวละคร ──
  const nameOn = (isMe) => opt.names === 'all' || (opt.names === 'me' && isMe) || (opt.names === 'others' && !isMe);
  const actors = new Map();
  const groundElev = (a) => (inStairs(a.x, a.y) ? stairsElev(a.x) : levels[level].elev);
  function addActor(id, av, nick, x, y, remote) {
    const ch = createCharacter3D(av || {}, { nick, isMe: !remote, fx: opt.fx });
    ch.setNameVisible(nameOn(!remote));
    scene.add(ch.object3d);
    const a = {
      id, ch, x, y, tx: x, ty: y, yaw: 0, tyaw: 0, elev: 0, remote, path: [], keys: null, action: null, actYaw: 0, nick, seen: performance.now(),
      avKey: JSON.stringify(av || {}), mode: 'free', useOid: 0, useAct: '', seat: null, seatKey: null, seatH: null, faceYaw: null, tw: null, carry: false, pose: 'idle', climb: 0,
    };
    actors.set(id, a); place(a); return a;
  }
  function place(a) {
    let y;
    if (a.remote) y = a.seatH != null ? levels[level].elev + a.seatH : groundElev(a);
    else y = a.mode === 'seat' && a.seat ? levels[level].elev + a.seat.h : a.elev;
    a.ch.object3d.position.set(a.x * CELL, y, a.y * CELL); a.ch.setFacing(a.yaw);
  }
  const spawn = decor.spawn || map.spawn;
  const me = addActor('me', meAvatar, meNick, spawn.x, spawn.y, false);
  me.yaw = Math.PI; place(me);

  // การเคลื่อนที่ + ชนกำแพง/ของ (แยกแกน)
  function moveAxis(a, d, ax) {
    if (!d) return;
    const G = Lv().G;
    const pos = ax ? a.y : a.x, oc = Math.floor(ax ? a.x : a.y);
    const pass = (c, dir) => (ax ? G.step4(oc, c, 0, dir) : G.step4(c, oc, dir, 0));
    const s = Math.sign(d);
    let n = pos + d;
    const c0 = Math.floor(pos);
    if (Math.floor(n) !== c0 && !pass(c0, s)) n = s > 0 ? c0 + 1 - R : c0 + R;
    const cc = Math.floor(n), lead = Math.floor(n + s * R);
    if (lead !== cc && !pass(cc, s)) n = s > 0 ? cc + 1 - R : cc + R;
    n = Math.min((ax ? H : W) - R, Math.max(R, n));
    if (ax) a.y = n; else a.x = n;
  }
  const turn = (a, target, dt) => { let d = target - a.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); a.yaw += d * Math.min(1, dt * 12); };
  function walkTo(id, x, y) {
    const a = actors.get(id); if (!a || a.action || a.climb) return false;
    if (a.mode !== 'free') standUp(a);
    const p = findPath(Lv().G, a.x, a.y, x, y);
    if (!p) { cb.onWalkFail?.(); return false; }
    if (p.length) p[p.length - 1] = [Math.min(W - 0.5, Math.max(0.5, x)), Math.min(H - 0.5, Math.max(0.5, y))];
    a.path = p; a.goal = null; return true;
  }

  // ── ใช้ของ ──
  const occupiedSeats = () => { const s = new Set(); for (const a of actors.values()) if (a.seatKey && a !== me) s.add(a.seatKey); return s; };
  function nearestFreeAround(G, cx, cy, fromX, fromY) {
    let best = null, bd = Infinity;
    for (let r = 1; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = Math.floor(cx) + dx, y = Math.floor(cy) + dy; if (!G.free(x, y)) continue;
      const d = (x + 0.5 - fromX) ** 2 + (y + 0.5 - fromY) ** 2 + r * 4; if (d < bd) { bd = d; best = [x + 0.5, y + 0.5]; }
    }
    return best;
  }
  function useObject(oid) {
    const o = objById.get(oid); if (!o || !o.act || !o.tpl || o.lvl !== level || me.action || me.climb) return false;
    if (me.mode !== 'free') standUp(me);
    const G = Lv().G;
    let stand = null, seatIdx = -1;
    if (o.seats.length && (o.act === 'sit' || o.act === 'work')) {
      const occ = occupiedSeats();
      let bd = Infinity;
      o.seats.forEach((s, i) => { if (occ.has(`${oid}:${i}`)) return; const d = (s.x - me.x) ** 2 + (s.y - me.y) ** 2; if (d < bd) { bd = d; seatIdx = i; } });
      if (seatIdx < 0) { cb.onUseFail?.(o, 'seat_taken'); return false; }
      const s = o.seats[seatIdx]; stand = nearestFreeAround(G, s.x, s.y, me.x, me.y);
    } else {
      const [fx, fy] = frontCell(o);
      stand = G.free(fx, fy) ? [fx + 0.5, fy + 0.5] : nearestFreeAround(G, o.cx - 0.5, o.cy - 0.5, me.x, me.y);
    }
    if (!stand) { cb.onUseFail?.(o, 'blocked'); return false; }
    const p = findPath(G, me.x, me.y, stand[0], stand[1]);
    if (!p) { cb.onUseFail?.(o, 'blocked'); return false; }
    me.path = p; me.goal = { oid, seatIdx };
    if (!p.length) arriveUse();
    return true;
  }
  function arriveUse() {
    const g = me.goal; me.goal = null; if (!g) return;
    const o = objById.get(g.oid); if (!o) return;
    if (g.seatIdx >= 0) {
      const s = o.seats[g.seatIdx];
      me.seatBack = [me.x, me.y];
      me.tw = {
        fx: me.x, fy: me.y, tx: s.x, ty: s.y, t: 0, dur: 0.35, then: () => {
          me.mode = 'seat'; me.seat = s; me.seatKey = `${o.oid}:${g.seatIdx}`; me.yaw = s.yaw; me.ch.setPose('sit');
          me.useOid = o.act === 'work' ? o.oid : 0; me.useAct = o.act === 'work' ? 'work' : ''; me.ch.setEmote(o.act === 'work' ? ACT_EMO.work : (me.carry ? '📦' : ''));
          dirtyOv = true; cb.onUse?.(o, o.act);
        },
      };
      return;
    }
    me.yaw = Math.atan2(o.cx - me.x, o.cy - me.y);
    const act = o.act;
    if (act === 'box' && o.kind === 'pallet') { me.carry = !me.carry; me.ch.setEmote(me.carry ? '📦' : ''); cb.onUse?.(o, me.carry ? 'carry' : 'drop'); return; }
    const keep = ['lab', 'use', 'photo', 'read', 'wash'].includes(act);
    if (keep || ['drink', 'coffee', 'scan', 'clock'].includes(act)) {
      me.mode = 'use'; me.useOid = o.oid; me.useAct = act;
      me.ch.setPose(act === 'photo' || act === 'scan' || act === 'clock' ? 'idle' : 'use'); me.ch.setEmote(ACT_EMO[act] || '✨');
      me.useUntil = keep ? 0 : performance.now() + (act === 'scan' ? 2600 : act === 'clock' ? 2000 : 4000);
      dirtyOv = true;
    }
    cb.onUse?.(o, act);
  }
  function standUp(a) {
    if (a.mode === 'seat' && a.seatBack) { const [bx, by] = a.seatBack; a.x = bx; a.y = by; a.seatBack = null; }
    a.mode = 'free'; a.seat = null; a.seatKey = null; a.useOid = 0; a.useAct = ''; a.useUntil = 0; a.tw = null;
    a.ch.setPose('idle'); a.ch.setEmote(a.carry ? '📦' : '');
    dirtyOv = true;
  }

  // ── บันได (เปลี่ยนชั้น) ──
  function setLevel(n) {
    if (n === level) return;
    level = n; lvl2.visible = level === 2;
    placeStaticOverlays(); visT = 0; dirtyOv = true;
    for (const a of [...actors.values()]) if (a.remote) { a.ch.dispose(); actors.delete(a.id); }
    cb.onLevel?.(level);
  }
  function tickClimb(a, dt) {
    const up = a.climb > 0;
    a.x += (up ? 1 : -1) * SPEED * 0.8 * dt;
    a.y = Math.min(stairs.y + stairs.h - 0.3, Math.max(stairs.y + 0.3, a.y));
    a.yaw = up ? Math.PI / 2 : -Math.PI / 2;
    a.elev = stairsElev(a.x);
    if (up && a.x >= stairs.x + stairs.w + 0.2) { a.climb = 0; setLevel(2); a.x = stairs.l2_exit[0]; a.elev = ELEV2; }
    else if (!up && a.x <= stairs.x - 0.25) { a.climb = 0; setLevel(1); a.x = stairs.l1_exit[0]; a.elev = 0; }
  }

  function tickMe(dt) {
    const a = me;
    if (a.climb) { tickClimb(a, dt); a.ch.setMoving(true); place(a); return; }
    if (a.tw) {
      const tw = a.tw; tw.t += dt; const k = Math.min(1, tw.t / tw.dur);
      a.x = tw.fx + (tw.tx - tw.fx) * k; a.y = tw.fy + (tw.ty - tw.fy) * k;
      if (k >= 1) { a.tw = null; tw.then?.(); }
      a.ch.setMoving(false); place(a); return;
    }
    if (a.action) { a.path = []; turn(a, a.actYaw, dt); place(a); a.ch.setMoving(false); return; }
    if (a.mode === 'use' && a.useUntil && performance.now() > a.useUntil) standUp(a);
    let moving = false;
    if (a.keys) {
      if (a.mode !== 'free') standUp(a);
      a.path = []; a.goal = null;
      const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
      const vx = -a.keys.dx * cy - a.keys.dz * sy, vy = a.keys.dx * sy - a.keys.dz * cy; // ขวาจอ/ขึ้นจอ → ทิศในโลกตามมุมกล้อง
      const len = Math.hypot(vx, vy) || 1, sp = SPEED * Math.min(1, Math.hypot(a.keys.dx, a.keys.dz)) * (a.keys.run ? 1.75 : 1) * dt;
      moveAxis(a, (vx / len) * sp, 0); moveAxis(a, (vy / len) * sp, 1);
      turn(a, Math.atan2(vx, vy), dt); moving = true;
    } else if (a.path.length) {
      const [tx, ty] = a.path[0], dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy), sp = SPEED * (a.run ? 1.75 : 1) * dt;
      if (d <= sp) { a.x = tx; a.y = ty; a.path.shift(); if (!a.path.length && a.goal) arriveUse(); } else { a.x += (dx / d) * sp; a.y += (dy / d) * sp; }
      turn(a, Math.atan2(dx, dy), dt); moving = true;
    }
    if (a.mode === 'seat' && a.seat) a.yaw = a.seat.yaw;
    // เข้าเขตบันได → ขึ้น/ลงเอง
    if (a.mode === 'free' && !a.tw && inStairs(a.x, a.y)) { a.path = []; a.goal = null; a.climb = level === 1 ? 1 : -1; }
    a.elev = groundElev(a);
    a.ch.setMoving(moving && a.mode === 'free');
    place(a);
  }
  function tickRemote(a, dt) {
    const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy);
    if (d > 6) { a.x = a.tx; a.y = a.ty; } else if (d > 0.02) { const k = Math.min(1, dt * 6); a.x += dx * k; a.y += dy * k; }
    const moving = d > 0.08 && !a.action && a.seatH == null;
    a.ch.setMoving(moving);
    turn(a, a.action ? a.actYaw : a.faceYaw != null ? a.faceYaw : moving ? Math.atan2(dx, dy) : a.tyaw, dt);
    place(a);
  }
  /** ท่าของคนอื่นจากเซิร์ฟเวอร์: s:<oid>:<i> นั่ง · w:<oid> ใช้คอม · u:<oid> ใช้ของ · c ยกกล่อง */
  function applyRemotePose(a, pose) {
    if (pose === a.pose) return; a.pose = pose;
    a.seatH = null; a.seatPos = null; a.faceYaw = null; a.useOid = 0; a.useAct = ''; a.seatKey = null;
    let emo = '', p = 'idle';
    const m = /^([swu]):(\d+)(?::(\d+))?$/.exec(pose || '');
    if (m) {
      const o = objById.get(+m[2]);
      if (o && o.lvl === level && o.tpl) {
        if (m[1] === 's' || m[1] === 'w') {
          const i = m[1] === 'w' ? 0 : +(m[3] || 0), s = o.seats[i];
          if (s) { a.seatH = s.h; a.seatPos = [s.x, s.y]; a.faceYaw = s.yaw; p = 'sit'; a.seatKey = `${o.oid}:${i}`; }
          if (m[1] === 'w') { emo = ACT_EMO.work; a.useOid = o.oid; a.useAct = 'work'; }
        } else { a.useOid = o.oid; a.useAct = o.act; emo = ACT_EMO[o.act] || '✨'; a.faceYaw = Math.atan2(o.cx - a.tx, o.cy - a.ty); p = ['scan', 'photo', 'clock'].includes(o.act) ? 'idle' : 'use'; }
      }
    } else if (pose === 'c') emo = '📦';
    if (m && !objById.get(+m[2])?.tpl) a.pose = null; // ของยังโหลดไม่เสร็จ → ลองใหม่รอบหน้า
    if (!a.action) { a.ch.setPose(p); a.ch.setEmote(emo); }
    dirtyOv = true;
  }
  function setPeople(list) {
    const now = performance.now(), keep = new Set();
    for (const p of list || []) {
      keep.add(p.emp_id);
      let a = actors.get(p.emp_id);
      const avKey = JSON.stringify(p.avatar || {});
      if (!a) a = addActor(p.emp_id, p.avatar, p.nick, +p.x, +p.y, true);
      else if (a.avKey !== avKey) { a.ch.setAvatar(p.avatar || {}); a.avKey = avKey; }
      a.tx = +p.x; a.ty = +p.y; a.tyaw = ((+p.facing || 0) / 180) * Math.PI; a.seen = now; a.nick = p.nick;
      if (p.mic_on != null) a.ch.setMic(!!p.mic_on);
      applyRemotePose(a, String(p.pose || 'idle'));
      if (a.seatPos) { a.tx = a.seatPos[0]; a.ty = a.seatPos[1]; }
    }
    for (const [id, a] of actors) if (a.remote && !keep.has(id) && now - a.seen > 3500 && !a.action) { a.ch.dispose(); actors.delete(id); dirtyOv = true; }
  }

  // ── กล้อง ──
  const cam = { yaw: Math.PI, pitch: 0.95, dist: 9, tx: me.x * CELL, tz: me.y * CELL, ty: 0 };
  function updateCamera(dt) {
    const k = Math.min(1, dt * 6);
    cam.tx += (me.x * CELL - cam.tx) * k; cam.tz += (me.y * CELL - cam.tz) * k; cam.ty += (me.elev - cam.ty) * k;
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    camera.position.set(cam.tx - Math.sin(cam.yaw) * cp * cam.dist, cam.ty + sp * cam.dist + 0.4, cam.tz - Math.cos(cam.yaw) * cp * cam.dist);
    camera.lookAt(cam.tx, cam.ty + 0.35, cam.tz);
  }

  // ── อินพุต ──
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3(), box3 = new THREE.Box3();
  let unbind = null;
  function bindInput(el) {
    unbind?.();
    let down = null; const pts = new Map();
    const pd = (e) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); down = { x: e.clientX, y: e.clientY, yaw: cam.yaw, t: performance.now(), moved: false }; try { el.setPointerCapture?.(e.pointerId); } catch { /* ไม่เป็นไร */ } };
    const pm = (e) => {
      if (!down || !pts.has(e.pointerId)) return;
      const prev = pts.get(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const other = [...pts.entries()].find(([id]) => id !== e.pointerId)?.[1];
        if (other) { const d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y), d0 = Math.hypot(prev.x - other.x, prev.y - other.y); if (d0 > 0 && d1 > 0) zoom(d0 / d1); }
        down.moved = true; return;
      }
      const dx = e.clientX - down.x;
      if (Math.abs(dx) > 6 || Math.abs(e.clientY - down.y) > 6) down.moved = true;
      if (down.moved) cam.yaw = down.yaw - dx * 0.006;
    };
    const pu = (e) => { const was = down; pts.delete(e.pointerId); if (pts.size) return; down = null; if (!was || was.moved || performance.now() - was.t > 600) return; tap(e.clientX, e.clientY); };
    const wh = (e) => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.1 : 0.9); };
    el.addEventListener('pointerdown', pd); el.addEventListener('pointermove', pm); el.addEventListener('pointerup', pu); el.addEventListener('pointercancel', pu);
    el.addEventListener('wheel', wh, { passive: false });
    unbind = () => { el.removeEventListener('pointerdown', pd); el.removeEventListener('pointermove', pm); el.removeEventListener('pointerup', pu); el.removeEventListener('pointercancel', pu); el.removeEventListener('wheel', wh); };
  }
  function zoom(f) { cam.dist = Math.min(24, Math.max(4, cam.dist * f)); }
  function pickObject() {
    let best = null, bd = Infinity;
    for (const o of Lv().objs) {
      if (!o.act || !o.tpl) continue;
      if ((o.cx * CELL - cam.tx) ** 2 + (o.cy * CELL - cam.tz) ** 2 > 400) continue;
      const e = levels[o.lvl].elev;
      box3.min.set(o.gx * CELL, e, o.gy * CELL); box3.max.set((o.gx + o.gw) * CELL, e + Math.max(0.25, o.height), (o.gy + o.gh) * CELL);
      const hit = ray.ray.intersectBox(box3, hitP);
      if (hit) { const d = hit.distanceTo(ray.ray.origin); if (d < bd) { bd = d; best = o; } }
    }
    return best;
  }
  function tap(cx, cy) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    let who = null, best = Infinity;
    for (const a of actors.values()) {
      if (!a.remote || !a.ch.object3d.visible) continue;
      const c = new THREE.Vector3(a.x * CELL, a.ch.object3d.position.y + 0.42, a.y * CELL);
      if (ray.ray.distanceSqToPoint(c) < 0.32 * 0.32) { const d = c.distanceTo(ray.ray.origin); if (d < best) { best = d; who = a; } }
    }
    if (who) { cb.onPersonTap?.(who.id, who.nick); return; }
    const o = pickObject();
    if (o) { cb.onObjectTap?.(o); return; }
    plane.constant = -Lv().elev;
    if (ray.ray.intersectPlane(plane, hitP)) walkTo('me', hitP.x / CELL, hitP.z / CELL);
  }

  // ── วนวาด ──
  let raf = 0, last = performance.now(), paused = false, labelT = 0, fpsN = 0, fpsT = 0, nearT = 0, lastNear = null;
  function nearestUsable() {
    let best = null, bd = 1.7 * 1.7;
    for (const o of Lv().objs) {
      if (!o.act || !o.tpl) continue;
      const dx = Math.max(o.gx - me.x, 0, me.x - (o.gx + o.gw)), dy = Math.max(o.gy - me.y, 0, me.y - (o.gy + o.gh));
      const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  let capLast = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (paused) { last = now; return; }
    // #0307: จำกัดเฟรมเรตตามที่ตั้ง (0 = ไม่จำกัด)
    const cap = +opt.fpsCap || 0;
    if (cap > 0) { if (now - capLast < 1000 / cap - 1.5) return; capLast = now; }
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    tickMe(dt);
    for (const a of actors.values()) if (a.remote) tickRemote(a, dt);
    for (const a of actors.values()) {
      if (!a.ch.object3d.visible) continue;
      const d = Math.hypot(a.x * CELL - cam.tx, a.y * CELL - cam.tz);
      a.ch.setFar(d > 9); a.ch.update(dt);
    }
    if (opt.outdoor !== false) outdoor.tick(dt);
    updateCamera(dt);
    if (ready) { if (dirtyOv) paintOverlays(); tickOverlays(dt); visT -= dt; if (visT <= 0) { visT = 0.4; updateVisible(); } }
    labelT -= dt;
    if (labelT <= 0) {
      labelT = 0.4;
      const lim = (cam.dist * 1.1 + 4) ** 2, limNear = 36;
      for (const L of [levels[1], levels[2]]) for (const l of L.labels) {
        const d = (l.x * CELL - cam.tx) ** 2 + (l.y * CELL - cam.tz) ** 2;
        l.sp.visible = (L.id === 1 || level === 2) && (L.id === level || l.sys) && (l.always || d < (l.near ? limNear : lim));
      }
      const cap = TIER[tier].cap;
      const rem = [...actors.values()].filter((a) => a.remote).sort((a, b) => ((a.x - me.x) ** 2 + (a.y - me.y) ** 2) - ((b.x - me.x) ** 2 + (b.y - me.y) ** 2));
      rem.forEach((a, i) => { a.ch.object3d.visible = i < cap || !!a.action; });
      cb.onMeMove?.(me.x, me.y);
    }
    nearT -= dt;
    if (nearT <= 0) { nearT = 0.3; const n = ready && me.mode === 'free' && !me.path.length && !me.climb ? nearestUsable() : null; if (n !== lastNear) { lastNear = n; cb.onNear?.(n); } }
    renderer.render(scene, camera);
    fpsN++; fpsT += dt;
    if (fpsT >= 1) { cb.onStats?.({ fps: Math.round(fpsN / fpsT), calls: renderer.info.render.calls, people: actors.size, tris: renderer.info.render.triangles }); fpsN = 0; fpsT = 0; }
  }
  function resize() {
    if (!renderer) return;
    const w = container.clientWidth || 800, h = container.clientHeight || 500;
    renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  function makeRenderer() {
    if (renderer) { renderer.domElement.remove(); renderer.dispose(); }
    renderer = new THREE.WebGLRenderer({ antialias: TIER[tier].aa, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(Math.min(TIER[tier].pr, window.devicePixelRatio || 1));
    renderer.domElement.className = 'co-cv';
    renderer.domElement.style.touchAction = 'none';
    container.prepend(renderer.domElement);
    bindInput(renderer.domElement);
    resize();
  }
  const ro = new ResizeObserver(resize);
  makeRenderer(); ro.observe(container); applySky();
  raf = requestAnimationFrame(frame);

  const nearestLabel = (x, y, max = 9, lv = level) => { let b = null, bd = max * max; for (const l of levels[lv].labels) { if (l.always) continue; const d = (l.x - x) ** 2 + (l.y - y) ** 2; if (d < bd) { bd = d; b = l.t; } } return b; };
  const poseOfMe = () => {
    if (me.action) return 'act';
    if (me.mode === 'seat' && me.seatKey) { const [oid, i] = me.seatKey.split(':'); return me.useAct === 'work' ? `w:${oid}` : `s:${oid}:${i}`; }
    if (me.mode === 'use' && me.useOid) return `u:${me.useOid}`;
    if (me.carry) return 'c';
    return me.keys || me.path.length || me.climb ? 'walk' : 'idle';
  };

  return {
    ready: tplLoad,
    getMe: () => ({ x: Math.round(me.x * 100) / 100, y: Math.round(me.y * 100) / 100, facing: Math.round((me.yaw * 180) / Math.PI), pose: poseOfMe(), floor: level }),
    getLevel: () => level,
    setPeople,
    moveInput: (dx, dz, run = false) => { me.keys = Math.abs(dx) > 0.05 || Math.abs(dz) > 0.05 ? { dx, dz, run } : null; me.run = run; },
    walkTo: (x, y) => walkTo('me', x, y),
    rotate: (d) => { cam.yaw += d; },
    zoom,
    pushBubble: (id, text) => { const a = actors.get(id); a?.ch.setBubble(text); },
    nearestLabel,
    hasActor: (id) => actors.has(id),
    actorPos: (id) => { const a = actors.get(id); return a ? { x: a.x, y: a.y } : null; },
    distanceBetween: (i1, i2) => { const a = actors.get(i1), b = actors.get(i2); return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity; },
    walkNear: (id, targetId) => {
      const a = actors.get(id), b = actors.get(targetId); if (!a || !b) return false;
      const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || 1;
      if (d < 1.1) return true;
      return walkTo(id, b.x + (dx / d) * 0.9, b.y + (dy / d) * 0.9) || walkTo(id, b.x, b.y);
    },
    setActorAction: (id, kind, faceId) => {
      const a = actors.get(id); if (!a) return false;
      const b = faceId ? actors.get(faceId) : null;
      if (kind && a === me && me.mode !== 'free') standUp(me);
      a.action = kind || null; if (b) a.actYaw = Math.atan2(b.x - a.x, b.y - a.y);
      if (kind) { a.path = []; a.keys = null; }
      a.ch.setAction(kind || null);
      if (!kind && a.remote) { const p = a.pose; a.pose = ''; applyRemotePose(a, p); }
      return true;
    },
    isActing: () => !!me.action,
    // ของใช้ได้
    useObject,
    standUp: () => standUp(me),
    isBusy: () => me.mode !== 'free',
    getObject: (oid) => objById.get(oid) || null,
    setObjectStates: (pairs) => { for (const [oid, st] of pairs || []) { const o = objById.get(+oid); if (o) o.state = +st; } dirtyOv = true; visT = 0; },
    setObjectState: (oid, st) => { const o = objById.get(oid); if (o) { o.state = st; dirtyOv = true; visT = 0; } },
    objectCount: () => allObjs.length,
    setOptions: (o) => {
      Object.assign(opt, o || {});
      for (const a of actors.values()) { a.ch.setNameVisible(nameOn(!a.remote)); a.ch.setFx?.(opt.fx); }
      if ('sky' in (o || {}) || 'outdoor' in (o || {})) applySky();
    },
    setGfx: (t, { auto = false } = {}) => { if (!TIER[t] || t === tier) return; tier = t; if (!auto) { try { localStorage.setItem('sbc.room3d.gfx', t); } catch { /* ไม่เป็นไร */ } } makeRenderer(); applySky(); visT = 0; },
    getGfx: () => tier,
    setMeAvatar: (av) => me.ch.setAvatar(av || {}),
    setMyMic: (v) => me.ch.setMic(!!v),
    setPaused: (v) => { paused = !!v; },
    debug: () => ({ level, me: { x: me.x, y: me.y, mode: me.mode, elev: me.elev, climb: me.climb }, objs: allObjs.length, meshes: meshes.size, ready,
      remote: [...actors.values()].filter((a) => a.remote).map((a) => ({ id: a.id, pose: a.pose, seatH: a.seatH, x: a.x, y: a.y, tx: a.tx })) }),
    destroy: () => {
      dead = true;
      cancelAnimationFrame(raf); clearInterval(skyTimer); ro.disconnect(); unbind?.();
      for (const a of actors.values()) a.ch.dispose();
      for (const L of [levels[1], levels[2]]) for (const l of L.labels) { l.sp.material.map?.dispose(); l.sp.material.dispose(); }
      for (const e of meshes.values()) { e.lit?.dispose(); e.glow?.dispose(); }
      for (const im of Object.values(ov)) im?.dispose();
      for (const d of disposables) d.dispose?.();
      outdoor.dispose();
      renderer.dispose(); renderer.domElement.remove();
    },
  };
}
