// js/core/room3d_nav.js — 🧭 กริดเดิน + หาทาง + จุดใช้งานเฟอร์นิเจอร์ ของ My Room 3D (Phase 4 · #0275)
//   ตรรกะล้วน ไม่มี three.js → ทดสอบใน Node ได้ · หน่วยโลก = หน่วยห้อง (1 ช่อง = CELL = 0.5)
//   • กริด: ช่องไหนมีของตันวางอยู่ (คิดขนาดตามทิศหมุน) · พรม/ของติดผนัง ไม่กันทาง
//   • หาทาง A* 8 ทิศ ห้ามตัดมุมเฉียงผ่านของ
//   • จุดใช้งาน: จุดนั่ง/นอน/ยืนของแต่ละชิ้น (หมุนตาม rot) + "ช่องยืนก่อนใช้" ที่เดินไปถึงได้จริง

export const CELL = 0.5;
const SQ2 = Math.SQRT2;

export function dimsOf(cat, rot) {
  const r = (Number(rot) || 0) & 3;
  return { gw: r % 2 ? cat.grid_h : cat.grid_w, gh: r % 2 ? cat.grid_w : cat.grid_h };
}
/** ของชิ้นนี้กันทางเดินไหม */
export function isSolid(cat, def) {
  return !!cat && !cat.walkable && !cat.wall_only && !(def && (def.flat || def.wall));
}

/**
 * สร้างกริด
 * @param {{cols:number, rows:number, placements:object[], catOf:(code)=>object, defOf:(cat)=>object}} o
 */
export function buildGrid({ cols, rows, placements, catOf, defOf }) {
  const n = cols * rows;
  const blocked = new Uint8Array(n);
  const owner = new Int32Array(n).fill(-1);
  placements.forEach((p, i) => {
    const cat = catOf(p.item_code);
    if (!cat || !isSolid(cat, defOf(cat))) return;
    const { gw, gh } = dimsOf(cat, p.rot);
    for (let y = p.gy; y < p.gy + gh; y++) for (let x = p.gx; x < p.gx + gw; x++) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      blocked[y * cols + x] = 1;
      owner[y * cols + x] = i;
    }
  });
  return { cols, rows, blocked, owner };
}

export const inGrid = (g, x, y) => x >= 0 && y >= 0 && x < g.cols && y < g.rows;
export const free = (g, x, y) => inGrid(g, x, y) && !g.blocked[y * g.cols + x];
export const cellOf = (x, z) => ({ gx: Math.floor(x / CELL), gy: Math.floor(z / CELL) });
export const centerOf = (gx, gy) => ({ x: (gx + 0.5) * CELL, z: (gy + 0.5) * CELL });

/** ช่องว่างที่ใกล้ที่สุด (BFS) */
export function nearestFree(g, gx, gy, maxR = 40) {
  if (free(g, gx, gy)) return { gx, gy };
  const seen = new Set([gy * g.cols + gx]);
  let q = [[gx, gy]];
  for (let r = 0; r < maxR && q.length; r++) {
    const nq = [];
    for (const [x, y] of q) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = ny * g.cols + nx;
      if (!inGrid(g, nx, ny) || seen.has(k)) continue;
      seen.add(k);
      if (free(g, nx, ny)) return { gx: nx, gy: ny };
      nq.push([nx, ny]);
    }
    q = nq;
  }
  return null;
}

/** A* 8 ทิศ (ห้ามตัดมุม) → รายการช่อง [{gx,gy}] รวมต้นทางและปลายทาง หรือ null */
export function findPath(g, from, to, { allowStartBlocked = true } = {}) {
  const { cols, rows } = g;
  if (!inGrid(g, to.gx, to.gy) || !free(g, to.gx, to.gy)) return null;
  if (!inGrid(g, from.gx, from.gy)) return null;
  if (!allowStartBlocked && !free(g, from.gx, from.gy)) return null;
  const N = cols * rows, start = from.gy * cols + from.gx, goal = to.gy * cols + to.gx;
  if (start === goal) return [{ gx: from.gx, gy: from.gy }];
  const gS = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const h = (k) => { const x = k % cols, y = (k / cols) | 0, dx = Math.abs(x - to.gx), dy = Math.abs(y - to.gy); return Math.max(dx, dy) + (SQ2 - 1) * Math.min(dx, dy); };
  // binary heap
  const heap = [], fS = new Float32Array(N).fill(Infinity);
  const push = (k) => { heap.push(k); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (fS[heap[p]] <= fS[heap[i]]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && fS[heap[l]] < fS[heap[m]]) m = l; if (r < heap.length && fS[heap[r]] < fS[heap[m]]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  gS[start] = 0; fS[start] = h(start); push(start);
  const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQ2], [1, -1, SQ2], [-1, 1, SQ2], [-1, -1, SQ2]];
  while (heap.length) {
    const k = pop();
    if (k === goal) break;
    if (closed[k]) continue;
    closed[k] = 1;
    const x = k % cols, y = (k / cols) | 0;
    for (const [dx, dy, c] of D) {
      const nx = x + dx, ny = y + dy;
      if (!free(g, nx, ny)) continue;
      if (dx && dy && (!free(g, x + dx, y) || !free(g, x, y + dy))) continue; // ห้ามตัดมุม
      const nk = ny * cols + nx, ng = gS[k] + c;
      if (ng < gS[nk]) { gS[nk] = ng; came[nk] = k; fS[nk] = ng + h(nk); push(nk); }
    }
  }
  if (came[goal] < 0) return null;
  const out = [];
  for (let k = goal; k !== -1; k = came[k]) { out.push({ gx: k % cols, gy: (k / cols) | 0 }); if (k === start) break; }
  return out.reverse();
}

/** ลดจุดเลี้ยวของทาง: ข้ามช่องที่มองเห็นกันได้ตรง ๆ (ไม่ผ่านของ) */
export function smoothPath(g, cells) {
  if (!cells || cells.length < 3) return cells;
  const out = [cells[0]];
  let i = 0;
  while (i < cells.length - 1) {
    let j = cells.length - 1;
    while (j > i + 1 && !lineFree(g, cells[i], cells[j])) j--;
    out.push(cells[j]);
    i = j;
  }
  return out;
}
function lineFree(g, a, b) {
  const steps = Math.max(Math.abs(b.gx - a.gx), Math.abs(b.gy - a.gy)) * 3;
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const x = (a.gx + 0.5) + (b.gx - a.gx) * t, y = (a.gy + 0.5) + (b.gy - a.gy) * t;
    // ตรวจรัศมีตัวละคร ~0.3 ช่อง
    for (const [ox, oy] of [[0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) if (!free(g, Math.floor(x + ox), Math.floor(y + oy))) return false;
  }
  return true;
}

/** หมุนจุดในพื้นที่ footprint (ยังไม่หมุน) → พิกัดโลก · คืน {x,z} */
export function localToWorld(p, cat, lx, lz) {
  const rot = (Number(p.rot) || 0) & 3;
  const W = cat.grid_w * CELL, D = cat.grid_h * CELL;
  const { gw, gh } = dimsOf(cat, rot);
  const cx = p.gx * CELL + (gw * CELL) / 2, cz = p.gy * CELL + (gh * CELL) / 2;
  const x = lx - W / 2, z = lz - D / 2;
  const a = -rot * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
  return { x: cx + x * c + z * s, z: cz - x * s + z * c };
}
/** ทิศหน้าของเฟอร์นิเจอร์ในโลก (เรเดียนรอบแกน y · 0 = +z) */
export const yawOf = (face, rot) => ((Number(face) || 0) - ((Number(rot) || 0) & 3)) * Math.PI / 2;
export const fwd = (yaw) => ({ x: Math.sin(yaw), z: Math.cos(yaw) });

/** ช่องยืนก่อนใช้: ก้าวออกจากจุด (x,z) ไปตามทิศ yaw จนพ้น footprint · ถ้าตันหาช่องรอบ footprint ที่ใกล้ที่สุด */
export function approachCell(g, p, cat, x, z, yaw, reachableFrom) {
  const f = fwd(yaw);
  const { gw, gh } = dimsOf(cat, p.rot);
  const inside = (cx, cy) => cx >= p.gx && cx < p.gx + gw && cy >= p.gy && cy < p.gy + gh;
  for (let d = 0.25; d < 2.5; d += 0.25) {
    const c = cellOf(x + f.x * d, z + f.z * d);
    if (inside(c.gx, c.gy)) continue;
    if (free(g, c.gx, c.gy) && (!reachableFrom || findPath(g, reachableFrom, c))) return c;
    break;
  }
  // รอบ ๆ footprint เรียงตามระยะจากจุดใช้งาน
  const ring = [];
  for (let y = p.gy - 1; y <= p.gy + gh; y++) for (let xg = p.gx - 1; xg <= p.gx + gw; xg++) {
    if (inside(xg, y) || !free(g, xg, y)) continue;
    const ctr = centerOf(xg, y);
    ring.push({ gx: xg, gy: y, d: Math.hypot(ctr.x - x, ctr.z - z) - 0.15 * ((ctr.x - x) * f.x + (ctr.z - z) * f.z) });
  }
  ring.sort((a, b) => a.d - b.d);
  for (const c of ring) if (!reachableFrom || findPath(g, reachableFrom, c)) return { gx: c.gx, gy: c.gy };
  return null;
}

/**
 * จุดใช้งานทั้งหมดของเฟอร์นิเจอร์ 1 ชิ้น
 * คืน [{ key, act, pose, x, z, y, yaw, seat:boolean }]
 *   seat = true → ต้องจองที่ (นั่ง/นอน/ยืนในฝักบัว) · false → ยืนหน้าของแล้วใช้
 */
export function anchorsOf(p, idx, cat, def) {
  if (!def || def.surface) return [];
  const act = (def.act || [])[0];
  if (!act) return [];
  const W = cat.grid_w * CELL, D = cat.grid_h * CELL;
  const out = [];
  if (def.seats?.length) {
    def.seats.forEach((s, i) => {
      const w = localToWorld(p, cat, s.u * W, s.v * D);
      out.push({ key: `${idx}:${i}`, act, pose: s.pose === 'lie' ? 'lie' : s.pose === 'stand' ? 'idle' : 'sit', x: w.x, z: w.z, y: s.y, yaw: yawOf(s.face, p.rot), seat: true });
    });
  } else {
    // ไม่มีที่นั่ง → จุดหน้าของ (กลางขอบหน้า)
    const w = localToWorld(p, cat, W / 2, D);
    out.push({ key: `${idx}:f`, act, pose: 'use', x: w.x, z: w.z, y: 0, yaw: yawOf(0, p.rot), seat: false });
  }
  return out;
}
