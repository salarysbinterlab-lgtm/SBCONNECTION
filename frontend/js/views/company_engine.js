// js/views/company_engine.js — 🏢 บริษัท SB · เอนจินแมพโรงงาน 3D (#0298 · M4–M5)
//   ข้อมูล: frontend/maps/sb_factory.json (93×91 ช่อง · 1 ช่อง = 1 ม. = CELL หน่วยโลก)
//   ไม่หน่วง: พื้นทั้งแมพ = 1 mesh (สีจุดยอด) · กำแพง/กำแพงโรงงาน/เครื่องจักร = 1 mesh · ป้ายชื่อห้องแสดงเฉพาะใกล้กล้อง
//             ตัวละครไกลลดรายละเอียด · ไม่เกิน 40 คนรอบตัว (เซิร์ฟเวอร์คัดให้) · ท้องฟ้า/ช่วงเวลาใช้ของบ้าน (room3d_sky)
//   การเดิน: WASD/ลูกศร/จอย (ชนกำแพงจริง) · แตะพื้น = เดินไป (A* 8 ทิศ ไม่ตัดมุม) · Shift = วิ่ง · แตะตัวคน = onPersonTap
import { THREE } from '../core/room3d_assets.js';
import { createCharacter3D } from '../core/room_char3d.js';
import { createOutdoor, skyParams } from '../core/room3d_sky.js';

const CELL = 0.5;                 // 1 ม. ในแมพ = 0.5 หน่วยโลก (เท่ากับ 1 ช่องในบ้าน)
const WALL_H = 0.55, FACTORY_H = 0.95, BLOCK_H = 0.34, WALL_T = 0.05;
const SPEED = 2.6;                // ม./วินาที (เดิน) · วิ่ง ×1.75
const R = 0.24;                   // รัศมีตัวละครชนกำแพง (ม.)
const PHASE_H = { dawn: 7.5, day: 12.5, dusk: 17.6, night: 22.5 };
const GFX = { fast: { pr: 1, aa: false }, balanced: { pr: 1.5, aa: true }, pretty: { pr: 2, aa: true } };

function rleRow(s) { const o = []; const re = /(\d+)([a-z])/g; let m; while ((m = re.exec(s))) for (let i = 0; i < +m[1]; i++) o.push(m[2]); return o; }

/** ตารางเดิน: กำแพงขอบช่อง + บล็อกทึบ */
export function buildGrid(map) {
  const W = map.w, H = map.h;
  const vw = new Uint8Array((W + 1) * H), hw = new Uint8Array(W * (H + 1)), solid = new Uint8Array(W * H);
  for (const [x, y, n, k] of map.wall_v) for (let i = 0; i < n; i++) if (y + i < H) vw[(y + i) * (W + 1) + x] = k;
  for (const [x, y, n, k] of map.wall_h) for (let i = 0; i < n; i++) if (x + i < W) hw[y * W + x + i] = k;
  for (const [x, y, w, h] of map.blocks || []) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) solid[(y + j) * W + x + i] = 1;
  const inb = (c, r) => c >= 0 && r >= 0 && c < W && r < H;
  const free = (c, r) => inb(c, r) && !solid[r * W + c];
  // ข้ามจากช่อง (c,r) ไปช่องข้าง (dc,dr ∈ 4 ทิศ) ได้ไหม
  const step4 = (c, r, dc, dr) => {
    const nc = c + dc, nr = r + dr;
    if (!free(nc, nr)) return false;
    if (dc === 1) return !vw[r * (W + 1) + c + 1];
    if (dc === -1) return !vw[r * (W + 1) + c];
    if (dr === 1) return !hw[(r + 1) * W + c];
    return !hw[r * W + c];
  };
  const step = (c, r, dc, dr) => {
    if (!dc || !dr) return step4(c, r, dc, dr);
    return step4(c, r, dc, 0) && step4(c + dc, r, 0, dr) && step4(c, r, 0, dr) && step4(c, r + dr, dc, 0);
  };
  return { W, H, vw, hw, solid, free, step, step4 };
}

/** A* บนตาราง (คืนรายการจุดกลางช่อง [x, y] หน่วย ม.) */
export function findPath(G, sx, sy, tx, ty, maxNodes = 12000) {
  const W = G.W, H = G.H;
  const s = Math.floor(sy) * W + Math.floor(sx);
  let t = Math.floor(ty) * W + Math.floor(tx);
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
  // ตัดจุดที่อยู่แนวเดียวกันออก (เดินลื่นขึ้น)
  const sm = []; for (let i = 0; i < out.length; i++) { const a = sm[sm.length - 2], b = sm[sm.length - 1], c = out[i]; if (a && b && (b[0] - a[0]) === (c[0] - b[0]) && (b[1] - a[1]) === (c[1] - b[1])) sm[sm.length - 1] = c; else sm.push(c); }
  return sm;
}

function textSprite(text, { bg = 'rgba(17,24,33,.82)', fg = '#ffffff', font = 30 } = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  g.font = `700 ${font}px Prompt, 'Segoe UI', sans-serif`;
  const w = Math.ceil(g.measureText(text).width) + 28, h = font + 18;
  c.width = w; c.height = h;
  g.font = `700 ${font}px Prompt, 'Segoe UI', sans-serif`;
  g.fillStyle = bg; const r = h / 2; g.beginPath(); g.moveTo(r, 0); g.arcTo(w, 0, w, h, r); g.arcTo(w, h, 0, h, r); g.arcTo(0, h, 0, 0, r); g.arcTo(0, 0, w, 0, r); g.fill();
  g.fillStyle = fg; g.textBaseline = 'middle'; g.fillText(text, 14, h / 2 + 1);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 2;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  const s = 0.0062; sp.scale.set(w * s, h * s, 1);
  return sp;
}

export function createCompanyEngine(container, map, { meAvatar, meNick = '', settings = {} } = {}, cb = {}) {
  const G = buildGrid(map), W = map.w, H = map.h, RW = W * CELL, RD = H * CELL;
  const opt = { names: 'all', fx: true, sky: 'auto', outdoor: true, autoGfx: true, follow: true, ...settings };
  let saved = null; try { saved = localStorage.getItem('sbc.room3d.gfx'); } catch { /* ไม่เป็นไร */ }
  let tier = GFX[saved] ? saved : (matchMedia('(pointer: coarse)').matches ? 'fast' : 'balanced');

  // ── renderer / scene ──
  let renderer;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#dff3ff');
  scene.fog = new THREE.Fog(0xdff3ff, 26, 70);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 220);
  function makeRenderer() {
    if (renderer) { renderer.domElement.remove(); renderer.dispose(); }
    renderer = new THREE.WebGLRenderer({ antialias: GFX[tier].aa, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(Math.min(GFX[tier].pr, window.devicePixelRatio || 1));
    renderer.domElement.className = 'co-cv';
    renderer.domElement.style.touchAction = 'none';
    container.prepend(renderer.domElement);
    bindInput(renderer.domElement);
    resize();
  }
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.45); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(RW / 2 + 10, 14, RD / 2 + 8); scene.add(sun);
  const outdoor = createOutdoor(RW, RD); scene.add(outdoor.group);

  // ── พื้น (1 mesh · สีจุดยอด) ──
  const pal = {}; for (const k of Object.keys(map.palette)) pal[k] = new THREE.Color(map.palette[k]);
  {
    const pos = new Float32Array(W * H * 18), col = new Float32Array(W * H * 18); let i = 0;
    map.floor.forEach((row, r) => rleRow(row).forEach((k, c) => {
      const x0 = c * CELL, x1 = x0 + CELL, z0 = r * CELL, z1 = z0 + CELL, cl = pal[k] || pal.n;
      const tone = ((c + r) & 1) ? 0.985 : 1;
      for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) {
        pos[i] = x; pos[i + 1] = 0; pos[i + 2] = z; col[i] = cl.r * tone; col[i + 1] = cl.g * tone; col[i + 2] = cl.b * tone; i += 3;
      }
    }));
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    const floor = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    floor.name = 'floor'; scene.add(floor);
  }
  // ── กำแพง + กำแพงโรงงาน + เครื่องจักร (1 mesh) ──
  {
    const P = [], C = [];
    const box = (x0, y0, z0, x1, y1, z1, hex, topHex) => {
      const c = new THREE.Color(hex), t = new THREE.Color(topHex || hex);
      const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
      const faces = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]];
      faces.forEach((f, fi) => { const cc = fi === 4 ? t : c; for (const idx of [f[0], f[1], f[2], f[0], f[2], f[3]]) { P.push(...v[idx]); C.push(cc.r, cc.g, cc.b); } });
    };
    for (const [x, y, n, k] of map.wall_v) { const h = k === 2 ? FACTORY_H : WALL_H, t = k === 2 ? WALL_T * 2.4 : WALL_T; box(x * CELL - t, 0, y * CELL, x * CELL + t, h, (y + n) * CELL, k === 2 ? '#1f2937' : '#f8fafc', k === 2 ? '#111821' : '#94a3b8'); }
    for (const [x, y, n, k] of map.wall_h) { const h = k === 2 ? FACTORY_H : WALL_H, t = k === 2 ? WALL_T * 2.4 : WALL_T; box(x * CELL, 0, y * CELL - t, (x + n) * CELL, h, y * CELL + t, k === 2 ? '#1f2937' : '#f1f5f9', k === 2 ? '#111821' : '#94a3b8'); }
    for (const [x, y, w, h] of map.blocks || []) {
      box(x * CELL + 0.03, 0, y * CELL + 0.03, (x + w) * CELL - 0.03, BLOCK_H, (y + h) * CELL - 0.03, '#64748b', '#334155');
      if (w > h * 2) box(x * CELL + 0.06, BLOCK_H, y * CELL + h * CELL * 0.35, (x + w) * CELL - 0.06, BLOCK_H + 0.02, y * CELL + h * CELL * 0.65, '#0f172a', '#1e293b'); // สายพาน
    }
    // ป้ายจุดรวมพล
    const a = map.assembly; box(a.x * CELL - 0.03, 0, a.y * CELL - 0.03, a.x * CELL + 0.03, 0.9, a.y * CELL + 0.03, '#94a3b8');
    box(a.x * CELL - 0.18, 0.62, a.y * CELL - 0.02, a.x * CELL + 0.18, 0.95, a.y * CELL + 0.02, '#16a34a', '#15803d');
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.computeVertexNormals();
    scene.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  }
  // ── ป้ายชื่อห้อง ──
  const labels = map.labels.map((lb) => { const sp = textSprite(lb.t); sp.position.set(lb.x * CELL, 0.95, lb.y * CELL); sp.visible = false; scene.add(sp); return { sp, x: lb.x, y: lb.y, t: lb.t }; });
  { const sp = textSprite('🟢 จุดรวมพล ASSEMBLY POINT', { bg: 'rgba(22,163,74,.92)' }); sp.position.set(map.assembly.x * CELL, 1.15, map.assembly.y * CELL); scene.add(sp); labels.push({ sp, x: map.assembly.x, y: map.assembly.y, t: 'จุดรวมพล', always: true }); }

  // ── ท้องฟ้า/ช่วงเวลา ──
  let skyNow = null;
  function applySky() {
    const d = new Date(), hNow = d.getHours() + d.getMinutes() / 60;
    const h = opt.sky === 'auto' ? hNow : PHASE_H[opt.sky] ?? hNow;
    const p = skyParams(opt.sky === 'auto' ? hNow : opt.sky);
    sun.color.copy(p.sun); sun.intensity = p.sunI; hemi.color.copy(p.hemi); hemi.groundColor.copy(p.gnd); hemi.intensity = p.hemiI;
    outdoor.setDetail(opt.outdoor !== false ? (tier === 'fast' ? 'lite' : 'full') : 'off');
    if (opt.outdoor !== false) { outdoor.apply(p, h); scene.background.copy(p.hor); scene.fog.color.copy(p.hor); } else { scene.background.set('#e9e4da'); scene.fog.color.set('#e9e4da'); }
    skyNow = p; dirty = true;
  }
  const skyTimer = setInterval(() => { if (opt.sky === 'auto') applySky(); }, 30000);

  // ── ตัวละคร ──
  const nameOn = (isMe) => opt.names === 'all' || (opt.names === 'me' && isMe) || (opt.names === 'others' && !isMe);
  const actors = new Map(); // id → { id, ch, x, y, tx, ty, yaw, remote, path, keys, action, actYaw, nick, seen }
  function addActor(id, av, nick, x, y, remote) {
    const ch = createCharacter3D(av || {}, { nick, isMe: !remote, fx: opt.fx });
    ch.setNameVisible(nameOn(!remote));
    scene.add(ch.object3d);
    const a = { id, ch, x, y, tx: x, ty: y, yaw: 0, tyaw: 0, remote, path: [], keys: null, action: null, actYaw: 0, nick, seen: performance.now(), avKey: JSON.stringify(av || {}) };
    actors.set(id, a); place(a); return a;
  }
  function place(a) { a.ch.object3d.position.set(a.x * CELL, 0, a.y * CELL); a.ch.setFacing(a.yaw); }
  const me = addActor('me', meAvatar, meNick, map.spawn.x, map.spawn.y, false);
  me.yaw = Math.PI; place(me);

  // การเคลื่อนที่ + ชนกำแพง (แยกแกน · ข้ามขอบช่องได้เฉพาะไม่มีกำแพง/เครื่องจักร)
  function moveAxis(a, d, ax) {
    if (!d) return;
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
  function moveBy(a, dx, dy) { moveAxis(a, dx, 0); moveAxis(a, dy, 1); }
  const turn = (a, target, dt) => { let d = target - a.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); a.yaw += d * Math.min(1, dt * 12); };
  function walkTo(id, x, y) {
    const a = actors.get(id); if (!a || a.action) return false;
    const p = findPath(G, a.x, a.y, x, y);
    if (!p || !p.length) { cb.onWalkFail?.(); return false; }
    p[p.length - 1] = [Math.min(W - 0.5, Math.max(0.5, x)), Math.min(H - 0.5, Math.max(0.5, y))];
    a.path = p; return true;
  }

  function tickMe(dt) {
    const a = me;
    if (a.action) { a.path = []; turn(a, a.actYaw, dt); place(a); a.ch.setMoving(false); return; }
    let moving = false;
    if (a.keys) {
      a.path = [];
      // แปลงทิศตามกล้อง
      const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
      const vx = -a.keys.dx * cy - a.keys.dz * sy, vy = a.keys.dx * sy - a.keys.dz * cy; // ขวาจอ/ขึ้นจอ → ทิศในโลกตามมุมกล้อง
      const len = Math.hypot(vx, vy) || 1, sp = SPEED * Math.min(1, Math.hypot(a.keys.dx, a.keys.dz)) * (a.keys.run ? 1.75 : 1) * dt;
      moveBy(a, (vx / len) * sp, (vy / len) * sp);
      turn(a, Math.atan2(vx, vy), dt); moving = true;
    } else if (a.path.length) {
      const [tx, ty] = a.path[0], dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy), sp = SPEED * dt;
      if (d <= sp) { a.x = tx; a.y = ty; a.path.shift(); } else { a.x += (dx / d) * sp; a.y += (dy / d) * sp; }
      turn(a, Math.atan2(dx, dy), dt); moving = true;
    }
    a.ch.setMoving(moving);
    place(a);
  }
  function tickRemote(a, dt) {
    const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy);
    if (d > 6) { a.x = a.tx; a.y = a.ty; }
    else if (d > 0.02) { const k = Math.min(1, dt * 6); a.x += dx * k; a.y += dy * k; }
    const moving = d > 0.08 && !a.action;
    a.ch.setMoving(moving);
    turn(a, a.action ? a.actYaw : moving ? Math.atan2(dx, dy) : a.tyaw, dt);
    place(a);
  }

  /** คนรอบตัวจากเซิร์ฟเวอร์ */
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
    }
    for (const [id, a] of actors) if (a.remote && !keep.has(id) && now - a.seen > 3500 && !a.action) { a.ch.dispose(); actors.delete(id); }
    dirty = true;
  }

  // ── กล้อง ──
  const cam = { yaw: Math.PI, pitch: 0.95, dist: 9, tx: me.x * CELL, tz: me.y * CELL };
  function updateCamera(dt) {
    const k = Math.min(1, dt * 6);
    { cam.tx += (me.x * CELL - cam.tx) * k; cam.tz += (me.y * CELL - cam.tz) * k; }
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    camera.position.set(cam.tx - Math.sin(cam.yaw) * cp * cam.dist, sp * cam.dist + 0.4, cam.tz - Math.cos(cam.yaw) * cp * cam.dist);
    camera.lookAt(cam.tx, 0.35, cam.tz);
  }

  // ── อินพุต (แตะ/ลาก/ล้อ) ──
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3();
  let unbind = null;
  function bindInput(el) {
    unbind?.();
    let down = null;
    const pts = new Map();
    const pd = (e) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); down = { x: e.clientX, y: e.clientY, yaw: cam.yaw, t: performance.now(), moved: false }; try { el.setPointerCapture?.(e.pointerId); } catch { /* ไม่เป็นไร */ } };
    const pm = (e) => {
      if (!down || !pts.has(e.pointerId)) return;
      const prev = pts.get(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) { const [a, b] = [...pts.values()]; const d1 = Math.hypot(a.x - b.x, a.y - b.y), pa = [...pts.values()]; const d0 = Math.hypot((e.pointerId === [...pts.keys()][0] ? prev.x : pa[0].x) - pa[1].x, (e.pointerId === [...pts.keys()][0] ? prev.y : pa[0].y) - pa[1].y); if (d0 > 0) zoom(d0 / d1); down.moved = true; return; }
      const dx = e.clientX - down.x;
      if (Math.abs(dx) > 6 || Math.abs(e.clientY - down.y) > 6) down.moved = true;
      if (down.moved) { cam.yaw = down.yaw - dx * 0.006; dirty = true; }
    };
    const pu = (e) => {
      const was = down; pts.delete(e.pointerId);
      if (pts.size) return;
      down = null;
      if (!was || was.moved || performance.now() - was.t > 600) return;
      tap(e.clientX, e.clientY);
    };
    const wh = (e) => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.1 : 0.9); };
    el.addEventListener('pointerdown', pd); el.addEventListener('pointermove', pm); el.addEventListener('pointerup', pu); el.addEventListener('pointercancel', pu);
    el.addEventListener('wheel', wh, { passive: false });
    unbind = () => { el.removeEventListener('pointerdown', pd); el.removeEventListener('pointermove', pm); el.removeEventListener('pointerup', pu); el.removeEventListener('pointercancel', pu); el.removeEventListener('wheel', wh); };
  }
  function zoom(f) { cam.dist = Math.min(24, Math.max(4.5, cam.dist * f)); dirty = true; }
  function tap(cx, cy) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    let who = null, best = Infinity;
    for (const [id, a] of actors) {
      if (!a.remote) continue;
      const c = new THREE.Vector3(a.x * CELL, 0.42, a.y * CELL);
      if (ray.ray.distanceSqToPoint(c) < 0.32 * 0.32) { const d = c.distanceTo(ray.ray.origin); if (d < best) { best = d; who = a; } }
    }
    if (who) { cb.onPersonTap?.(who.id, who.nick); return; }
    if (ray.ray.intersectPlane(plane, hitP)) walkTo('me', hitP.x / CELL, hitP.z / CELL);
  }

  // ── วนวาด ──
  let dirty = true, raf = 0, last = performance.now(), paused = false, labelT = 0, fpsN = 0, fpsT = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (paused) { last = now; return; }
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    tickMe(dt);
    for (const a of actors.values()) if (a.remote) tickRemote(a, dt);
    for (const a of actors.values()) {
      const d = Math.hypot(a.x * CELL - cam.tx, a.y * CELL - cam.tz);
      if (!a.ch.object3d.visible) continue;
      a.ch.setFar(d > 9); a.ch.update(dt);
    }
    if (opt.outdoor !== false) outdoor.tick(dt);
    updateCamera(dt);
    labelT -= dt;
    if (labelT <= 0) {
      labelT = 0.4;
      const lim = (cam.dist * 1.1 + 4) ** 2;
      for (const l of labels) l.sp.visible = l.always || ((l.x * CELL - cam.tx) ** 2 + (l.y * CELL - cam.tz) ** 2 < lim);
      // ไม่หน่วง: วาดตัวละครคนอื่นเฉพาะใกล้สุดตามระดับกราฟิก (ลื่นสุด 15 · สมดุล 25 · สวยสุด 40)
      const cap = tier === 'fast' ? 15 : tier === 'balanced' ? 25 : 40;
      const rem = [...actors.values()].filter((a) => a.remote).sort((a, b) => ((a.x - me.x) ** 2 + (a.y - me.y) ** 2) - ((b.x - me.x) ** 2 + (b.y - me.y) ** 2));
      rem.forEach((a, i) => { a.ch.object3d.visible = i < cap || !!a.action; });
      cb.onMeMove?.(me.x, me.y);
    }
    renderer.render(scene, camera);
    fpsN++; fpsT += dt;
    if (fpsT >= 1) { cb.onStats?.({ fps: Math.round(fpsN / fpsT), calls: renderer.info.render.calls, people: actors.size }); fpsN = 0; fpsT = 0; }
  }
  function resize() {
    if (!renderer) return;
    const w = container.clientWidth || 800, h = container.clientHeight || 500;
    renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true;
  }
  const ro = new ResizeObserver(resize);
  makeRenderer(); ro.observe(container); applySky();
  raf = requestAnimationFrame(frame);

  const nearestLabel = (x, y, max = 9) => { let b = null, bd = max * max; for (const l of labels) { if (l.always) continue; const d = (l.x - x) ** 2 + (l.y - y) ** 2; if (d < bd) { bd = d; b = l.t; } } return b; };

  return {
    G,
    getMe: () => ({ x: Math.round(me.x * 100) / 100, y: Math.round(me.y * 100) / 100, facing: Math.round((me.yaw * 180) / Math.PI), pose: me.action ? 'act' : (me.keys || me.path.length ? 'walk' : 'idle') }),
    setPeople,
    moveInput: (dx, dz, run = false) => { me.keys = Math.abs(dx) > 0.05 || Math.abs(dz) > 0.05 ? { dx, dz, run } : null; },
    walkTo: (x, y) => walkTo('me', x, y),
    rotate: (d) => { cam.yaw += d; dirty = true; },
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
      a.action = kind || null; if (b) a.actYaw = Math.atan2(b.x - a.x, b.y - a.y);
      if (kind) { a.path = []; a.keys = null; }
      a.ch.setAction(kind || null); return true;
    },
    isActing: () => !!me.action,
    setOptions: (o) => {
      Object.assign(opt, o || {});
      for (const a of actors.values()) { a.ch.setNameVisible(nameOn(!a.remote)); a.ch.setFx?.(opt.fx); }
      if ('sky' in (o || {}) || 'outdoor' in (o || {})) applySky();
    },
    setGfx: (t) => { if (!GFX[t] || t === tier) return; tier = t; try { localStorage.setItem('sbc.room3d.gfx', t); } catch { /* ไม่เป็นไร */ } makeRenderer(); applySky(); },
    getGfx: () => tier,
    setMeAvatar: (av) => me.ch.setAvatar(av || {}),
    setPaused: (v) => { paused = !!v; },
    destroy: () => {
      cancelAnimationFrame(raf); clearInterval(skyTimer); ro.disconnect(); unbind?.();
      for (const a of actors.values()) a.ch.dispose();
      for (const l of labels) { l.sp.material.map?.dispose(); l.sp.material.dispose(); }
      outdoor.dispose();
      scene.traverse((o) => { if (o.isMesh && o.geometry && o.parent === scene) { o.geometry.dispose(); o.material.dispose?.(); } });
      renderer.dispose(); renderer.domElement.remove();
    },
  };
}
