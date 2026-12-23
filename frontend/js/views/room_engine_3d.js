// js/views/room_engine_3d.js — 🧊 My Room 3D Engine (Phase 2 · #0272 · Phase 3 ตัวละคร #0273)
//   ห้อง 3D จากโมเดล Kenney ชุดเดียวกับภาพ 3D-1: พื้น floorFull · ผนัง wall/wallHalf · หน้าต่าง wallWindow* · ประตู wallDoorway
//   • ไม่มีเงาบนตัววัตถุ (ตามที่ตกลง) · ระดับ ⚖️/✨ มีเงาจาง ๆ ใต้ของ (blob) เท่านั้น
//   • ของนิ่งทั้งหมดรวม mesh ตามวัสดุ → draw call ต่ำ · เรนเดอร์เฉพาะตอนภาพเปลี่ยน (ประหยัดแบต)
//   • ผนังด้านที่หันเข้ากล้องซ่อนอัตโนมัติ · หมุน 360° / ซูม / 2 นิ้ว / ล้อเมาส์ / Q E + −
//   • กราฟิก 3 ระดับ: fast ⚡ · balanced ⚖️ · pretty ✨ (เลือกอัตโนมัติครั้งแรกจากความลื่นของเครื่อง)
//   Phase 3 เพิ่มตัวละคร · Phase 4 ระบบใช้ของ · Phase 5 โหมดตกแต่ง — API ด้านล่างออกแบบให้ต่อยอดได้
import { THREE, loadManifest, loadModel, buildItem3D, purgeAssets, mergeByMaterial } from '../core/room3d_assets.js';
import { CELL, SURFACE, FLOOR_PATTERN, WALL_PATTERN, modelDefOf } from '../core/room_models.js';

export const GFX = {
  fast:     { label: '⚡', name_th: 'ลื่นสุด', name_en: 'Smooth', ratio: 1, aa: false, blobs: false, timeLight: false },
  balanced: { label: '⚖️', name_th: 'สมดุล', name_en: 'Balanced', ratio: 1.5, aa: true, blobs: true, timeLight: false },
  pretty:   { label: '✨', name_th: 'สวยสุด', name_en: 'Pretty', ratio: 2, aa: true, blobs: true, timeLight: true },
};
const GFX_KEY = 'sbc.room3d.gfx';
const ZMIN = 0.55, ZMAX = 4.5;
const WALL_H = 1.29;

export function supportsWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}
function savedGfx() { try { const v = localStorage.getItem(GFX_KEY); return GFX[v] ? v : null; } catch { return null; } }
function saveGfx(v) { try { localStorage.setItem(GFX_KEY, v); } catch { /* ignore */ } }

function disposeMerged(group) {
  group?.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  group?.removeFromParent();
}

/** ตัดผนังยาว L เป็นชิ้น 1.0 / 0.5 โดยเว้นช่องพิเศษ (หน้าต่าง/ประตู กว้าง 1 หน่วย) ที่จุดกึ่งกลาง c */
function wallPieces(L, specials) {
  const sp = specials.filter((s) => s.c - 0.5 >= 0 && s.c + 0.5 <= L).sort((a, b) => a.c - b.c);
  const out = [];
  let x = 0;
  const fill = (to) => {
    while (to - x >= 1 - 1e-6) { out.push({ x, w: 1, kind: 'wall' }); x += 1; }
    if (to - x >= 0.5 - 1e-6) { out.push({ x, w: 0.5, kind: 'half' }); x += 0.5; }
    x = to;
  };
  for (const s of sp) { fill(s.c - 0.5); out.push({ x, w: 1, kind: s.kind }); x += 1; }
  fill(L);
  return out;
}

/**
 * สร้างห้อง 3D ใน container (engine สร้าง canvas เอง เพื่อสลับระดับกราฟิกได้)
 * data = { room:{width,height,floor_code,wall_code,window_code}, catalog:[...], placements:[...] }
 */
export async function createRoom3D(container, data, callbacks = {}) {
  if (!supportsWebGL()) throw new Error('E_NO_WEBGL');
  await loadManifest();

  const room = { ...data.room };
  const cols = Number(room.width || 24), rows = Number(room.height || 16);
  const RW = cols * CELL, RD = rows * CELL;
  const catMap = new Map((data.catalog || []).map((x) => [x.code, x]));
  let placements = (data.placements || []).map((p) => ({ ...p }));
  let tier = savedGfx() || 'balanced';
  const autoTier = !savedGfx();

  // ── ฉาก + แสง ──
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e9e4da');
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.45);
  const sun = new THREE.DirectionalLight(0xffffff, 1.65);
  sun.position.set(RW * 0.35, 9, RD * 1.1);
  sun.target.position.set(RW / 2, 0, RD / 2);
  scene.add(hemi, sun, sun.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(RW + 40, RD + 40), new THREE.MeshLambertMaterial({ color: 0xdcd5c8 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(RW / 2, -0.06, RD / 2);
  scene.add(ground);

  const shell = new THREE.Group(); shell.name = 'shell';
  const furn = new THREE.Group(); furn.name = 'furniture';
  scene.add(shell, furn);
  const walls = { back: null, front: null, left: null, right: null };
  let floorMesh = null, furnMerged = null, blobMesh = null, blobTex = null;

  // ── กล้อง ──
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 200);
  const target = new THREE.Vector3(RW / 2, 0.25, RD / 2);
  const cam = { yaw: 0, tYaw: 0, pitch: 0.92, tPitch: 0.92, zoom: 1, tZoom: 1 };
  const home = new THREE.Vector3(RW / 2, 0.25, RD / 2);
  const tTarget = home.clone(); // จุดที่กล้องมอง (เลื่อนไปหาตัวละครได้)

  // ── renderer (สร้างใหม่เมื่อสลับ antialias) ──
  let renderer = null, canvas = null;
  function makeRenderer() {
    const g = GFX[tier];
    if (renderer) { renderer.dispose(); renderer.forceContextLoss?.(); canvas?.remove(); }
    canvas = document.createElement('canvas');
    canvas.className = 'r3d-cv';
    canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none';
    canvas.tabIndex = 0;
    container.appendChild(canvas);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: g.aa, powerPreference: 'high-performance', alpha: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = false;
    renderer.setPixelRatio(Math.min(g.ratio, window.devicePixelRatio || 1));
    bindInput();
    resize();
  }

  function resize() {
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    placeCamera();
    dirty = true;
  }

  // ── พื้น ──
  async function buildFloor() {
    disposeMerged(floorMesh);
    const item = catMap.get(room.floor_code) || { asset_meta: { style: 'wood_warm', c1: '#c98a4b', c2: '#b5763a' } };
    const meta = item.asset_meta || {};
    const pat = FLOOR_PATTERN[meta.style] || 'solid';
    const c1 = meta.c1 || '#d4a373', c2 = meta.c2 || c1;
    const tmp = new THREE.Group();
    const full = await loadModel(SURFACE.floor.model);
    const half = await loadModel('floorHalf');
    const mats = new Map();
    const matFor = (src, hex) => { const k = src.name + hex; if (!mats.has(k)) mats.set(k, tintMat(src, hex)); return mats.get(k); };
    for (let x = 0; x < RW - 1e-6; x += 1) {
      for (let z = 0; z < RD - 1e-6; z += 1) {
        const w = Math.min(1, RW - x);
        const o = (w < 1 ? half : full).clone(true);
        const ix = Math.round(x), iz = Math.round(z);
        const alt = pat === 'checker' ? (ix + iz) % 2 : pat === 'plank' ? ix % 2 : 0;
        o.traverse((m) => { if (m.isMesh) m.material = matFor(m.material, alt ? c2 : c1); });
        const d = Math.min(1, RD - z);
        o.scale.z = d;
        o.position.set(x, -0.05, z + d);
        tmp.add(o);
      }
    }
    floorMesh = mergeByMaterial(tmp, 'floor');
    shell.add(floorMesh);
  }

  // วัสดุย้อมสีจากวัสดุต้นแบบของโมเดล (ใช้แคชกลางผ่าน room3d_assets ไม่ได้เพราะต้องสีต่อแผ่น → แคชในห้องนี้)
  const roomMats = new Set();
  function tintMat(src, hex) {
    const m = new THREE.MeshLambertMaterial({ color: new THREE.Color(hex) });
    m.name = src.name;
    roomMats.add(m);
    return m;
  }

  // ── ผนัง + หน้าต่าง + ประตู ──
  async function buildWalls() {
    for (const k of Object.keys(walls)) { disposeMerged(walls[k]); walls[k] = null; }
    const wm = (catMap.get(room.wall_code) || { asset_meta: { style: 'panel', c1: '#f5e6c8', c2: '#d4a373' } }).asset_meta || {};
    const win = (catMap.get(room.window_code) || { asset_meta: { style: 'classic', frame: '#8b5a2b' } }).asset_meta || {};
    const pat = WALL_PATTERN[wm.style] || 'solid';
    const paint1 = wm.c1 || '#f5e6c8', paint2 = pat === 'stripe' ? (wm.c2 || paint1) : paint1;
    const trim = wm.c2 || '#d4a373';
    const winModel = SURFACE.window[win.style] || SURFACE.window.classic;
    const [mWall, mHalf, mDoor, mWin] = await Promise.all([loadModel(SURFACE.wall.model), loadModel('wallHalf'), loadModel(SURFACE.wall.door), loadModel(winModel)]);
    const mats = new Map();
    const matFor = (src, hex) => { const k = src.name + '|' + hex; if (!mats.has(k)) mats.set(k, tintMat(src, hex)); return mats.get(k); };
    const paintPiece = (tpl, paint, frame) => {
      const o = tpl.clone(true);
      o.traverse((m) => {
        if (!m.isMesh) return;
        const nm = m.material.name;
        if (nm === '_defaultMat') m.material = matFor(m.material, paint);
        else if (nm === 'wood') m.material = matFor(m.material, frame || trim);
      });
      return o;
    };
    const line = (name, L, specials, place) => {
      const tmp = new THREE.Group();
      wallPieces(L, specials).forEach((pc, i) => {
        const paint = i % 2 ? paint2 : paint1;
        const tpl = pc.kind === 'half' ? mHalf : pc.kind === 'door' ? mDoor : pc.kind === 'window' ? mWin : mWall;
        const o = paintPiece(tpl, paint, pc.kind === 'window' ? (win.frame || '#8b5a2b') : null);
        place(o, pc);
        tmp.add(o);
      });
      walls[name] = mergeByMaterial(tmp, 'wall_' + name);
      shell.add(walls[name]);
    };
    const snap = (v) => Math.round(v * 2) / 2;
    const backSp = [{ c: snap(RW / 2), kind: 'window' }];
    if (RW >= 9) backSp.push({ c: snap(RW / 2 - 3.5), kind: 'window' }, { c: snap(RW / 2 + 3.5), kind: 'window' });
    // ด้านหลัง (z = 0 · หันหน้าเข้าห้อง +z)
    line('back', RW, backSp, (o, pc) => { o.position.set(pc.x, 0, 0); });
    // ด้านหน้า (z = RD · หัน −z) ประตูกลาง
    line('front', RW, [{ c: snap(RW / 2), kind: 'door' }], (o, pc) => { o.rotation.y = Math.PI; o.position.set(pc.x + pc.w, 0, RD); });
    // ซ้าย (x = 0 · หัน +x)
    line('left', RD, RD >= 6 ? [{ c: snap(RD / 2), kind: 'window' }] : [], (o, pc) => { o.rotation.y = Math.PI / 2; o.position.set(0, 0, pc.x + pc.w); });
    // ขวา (x = RW · หัน −x)
    line('right', RD, RD >= 6 ? [{ c: snap(RD / 2), kind: 'window' }] : [], (o, pc) => { o.rotation.y = -Math.PI / 2; o.position.set(RW, 0, pc.x); });
    updateWallCut(true);
  }

  // ── เฟอร์นิเจอร์ ──
  let buildToken = 0;
  async function buildFurniture() {
    const token = ++buildToken;
    const tmp = new THREE.Group();
    const blobs = [];
    let n = 0, skipped = 0;
    await Promise.all(placements.map(async (p) => {
      const cat = catMap.get(p.item_code);
      if (!cat || !modelDefOf(cat)) { skipped++; return; }
      const g = await buildItem3D(cat).catch(() => null);
      if (!g) { skipped++; return; }
      const rot = (Number(p.rot) || 0) & 3;
      const { W, D } = g.userData;
      const gw = (rot % 2 ? cat.grid_h : cat.grid_w) * CELL;
      const gd = (rot % 2 ? cat.grid_w : cat.grid_h) * CELL;
      const pivot = new THREE.Group();
      pivot.position.set(p.gx * CELL + gw / 2, 0, p.gy * CELL + gd / 2);
      pivot.rotation.y = -rot * Math.PI / 2;
      g.position.set(-W / 2, 0, -D / 2);
      pivot.add(g);
      tmp.add(pivot);
      const def = modelDefOf(cat);
      if (!cat.walkable && !cat.wall_only && !def.wall && !def.flat) blobs.push({ x: pivot.position.x, z: pivot.position.z, w: gw, d: gd });
      n++;
    }));
    if (token !== buildToken) return; // มีการสร้างใหม่ซ้อน
    disposeMerged(furnMerged);
    furnMerged = mergeByMaterial(tmp, 'furniture_merged');
    furn.add(furnMerged);
    buildBlobs(blobs);
    stats.items = n; stats.skipped = skipped;
    dirty = true;
  }

  function blobTexture() {
    if (blobTex) return blobTex;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 4, 32, 32, 31);
    gr.addColorStop(0, 'rgba(40,30,20,0.34)'); gr.addColorStop(1, 'rgba(40,30,20,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    blobTex = new THREE.CanvasTexture(c);
    blobTex.colorSpace = THREE.SRGBColorSpace;
    return blobTex;
  }
  let lastBlobs = [];
  function buildBlobs(list) {
    lastBlobs = list;
    if (blobMesh) { blobMesh.geometry.dispose(); blobMesh.material.dispose(); blobMesh.removeFromParent(); blobMesh = null; }
    if (!GFX[tier].blobs || !list.length) return;
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false });
    blobMesh = new THREE.InstancedMesh(geo, mat, list.length);
    const m = new THREE.Matrix4();
    list.forEach((b, i) => { m.makeScale(b.w * 1.15, 1, b.d * 1.15); m.setPosition(b.x, 0.004, b.z); blobMesh.setMatrixAt(i, m); });
    blobMesh.renderOrder = 1;
    scene.add(blobMesh);
  }

  // ── แสงตามเวลา (✨) ──
  function applyTimeLight() {
    if (!GFX[tier].timeLight) { hemi.color.set(0xffffff); sun.color.set(0xffffff); sun.intensity = 1.65; scene.background.set('#e9e4da'); return; }
    const h = new Date().getHours() + new Date().getMinutes() / 60;
    const day = Math.max(0, Math.sin(((h - 6) / 12) * Math.PI));
    sun.color.setHSL(0.09, 0.6 - day * 0.45, 0.62 + day * 0.3);
    sun.intensity = 0.9 + day * 0.9;
    hemi.color.setHSL(0.6, 0.25 * (1 - day), 0.75 + day * 0.2);
    scene.background.setHSL(0.6 - day * 0.5, 0.25, 0.32 + day * 0.56);
  }

  // ── ซ่อนผนังด้านกล้อง ──
  const NORMALS = { back: [0, -1], front: [0, 1], left: [-1, 0], right: [1, 0] };
  function updateWallCut(force = false) {
    const dx = camera.position.x - target.x, dz = camera.position.z - target.z;
    const len = Math.hypot(dx, dz) || 1;
    for (const [k, [nx, nz]] of Object.entries(NORMALS)) {
      const g = walls[k]; if (!g) continue;
      const vis = (nx * dx + nz * dz) / len < 0.2;
      if (g.visible !== vis || force) { g.visible = vis; dirty = true; }
    }
  }

  // ระยะกล้องที่เห็นห้องพอดีจอ: ค้นหาแบบแบ่งครึ่งให้มุมห้องทั้ง 8 จุดอยู่ในจอ (คิดเฉพาะตอนกล้องขยับ)
  const corners = [];
  for (const x of [0, RW]) for (const y of [0, WALL_H]) for (const z of [0, RD]) corners.push(new THREE.Vector3(x, y, z));
  const pv = new THREE.Vector3();
  const fitCache = { yaw: NaN, pitch: NaN, aspect: NaN, d: 10 };
  function setPose(dist) {
    const cp = Math.cos(cam.pitch);
    camera.position.set(target.x + Math.sin(cam.yaw) * cp * dist, target.y + Math.sin(cam.pitch) * dist, target.z + Math.cos(cam.yaw) * cp * dist);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }
  function fitDist() {
    if (Math.abs(fitCache.yaw - cam.yaw) < 1e-3 && Math.abs(fitCache.pitch - cam.pitch) < 1e-3 && fitCache.aspect === camera.aspect) return fitCache.d;
    const keep = target.clone();
    target.copy(home); // ระยะพอดีห้องคิดจากกลางห้องเสมอ (ซูมไม่เพี้ยนตอนกล้องเลื่อนตามตัวละคร)
    let lo = 2, hi = 80;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      setPose(mid);
      let ok = true;
      for (const c of corners) { pv.copy(c).project(camera); if (Math.abs(pv.x) > 0.94 || Math.abs(pv.y) > 0.9 || pv.z > 1) { ok = false; break; } }
      if (ok) hi = mid; else lo = mid;
    }
    target.copy(keep);
    Object.assign(fitCache, { yaw: cam.yaw, pitch: cam.pitch, aspect: camera.aspect, d: hi });
    return hi;
  }
  function placeCamera() {
    setPose(fitDist() / cam.zoom);
    updateWallCut();
  }

  // ── ตัวละคร (Phase 3) ──
  const chars = new Map(); // id -> character
  let charMod = null;
  async function addCharacter(id, av, { x = RW / 2, z = RD - 0.6, y = 0, facing = 0, nick = '', isMe = false } = {}) {
    charMod = charMod || await import('../core/room_char3d.js');
    removeCharacter(id);
    const ch = charMod.createCharacter3D(av, { nick, isMe, fx: tier !== 'fast' });
    ch.object3d.position.set(x, y, z);
    ch.setFacing(facing);
    scene.add(ch.object3d);
    chars.set(id, ch);
    dirty = true;
    return ch;
  }
  function removeCharacter(id) { const ch = chars.get(id); if (ch) { ch.dispose(); chars.delete(id); dirty = true; } }

  // ── ลูป: เรนเดอร์เมื่อภาพเปลี่ยนเท่านั้น (มีตัวละคร = เรนเดอร์ทุกเฟรม) ──
  let dirty = true, alive = true, raf = 0, last = performance.now();
  const stats = { fps: 0, calls: 0, tris: 0, items: 0, skipped: 0, ms: 0 };
  let fpsAcc = 0, fpsN = 0, fpsT = 0, forceFrames = 0;
  const measure = { on: false, n: 0, sum: 0 };
  function loop(now) {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const k = 1 - Math.pow(0.0008, dt);
    let moving = false;
    for (const [a, b] of [['yaw', 'tYaw'], ['pitch', 'tPitch'], ['zoom', 'tZoom']]) {
      const d = cam[b] - cam[a];
      if (Math.abs(d) > 1e-4) { cam[a] += d * k; moving = true; } else cam[a] = cam[b];
    }
    if (target.distanceToSquared(tTarget) > 1e-6) { target.lerp(tTarget, k); moving = true; }
    if (moving) { placeCamera(); dirty = true; callbacks.onCamChange?.(getCam()); }
    if (chars.size) { for (const ch of chars.values()) ch.update(dt); dirty = true; }
    if (!dirty && forceFrames <= 0 && !measure.on) return;
    if (forceFrames > 0) forceFrames--;
    const t0 = performance.now();
    renderer.render(scene, camera);
    const ms = performance.now() - t0;
    dirty = false;
    stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
    fpsAcc += dt; fpsN++;
    if (now - fpsT > 500) { stats.fps = Math.round(fpsN / Math.max(1e-3, fpsAcc)); stats.ms = +ms.toFixed(1); fpsAcc = 0; fpsN = 0; fpsT = now; callbacks.onStats?.({ ...stats, tier }); }
    if (measure.on) {
      measure.n++; measure.sum += dt;
      if (measure.n >= 90) {
        measure.on = false;
        const avg = measure.sum / measure.n;
        if (avg > 0.026 && tier !== 'fast') setGfx('fast', { auto: true });
        callbacks.onAutoTier?.(tier, Math.round(1 / avg));
      }
    }
  }

  // ── อินพุต ──
  const pts = new Map();
  let pinch = null;
  let unbind = () => {};
  function bindInput() {
    unbind();
    const down = (e) => {
      canvas.setPointerCapture?.(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), z: cam.tZoom, yaw: cam.tYaw };
      }
    };
    const move = (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 1) {
        cam.tYaw -= dx * 0.0085;
        cam.tPitch = Math.min(1.35, Math.max(0.42, cam.tPitch + dy * 0.005));
      } else if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
        cam.tZoom = clampZ(pinch.z * (d / Math.max(20, pinch.d)));
        cam.tYaw = pinch.yaw - (ang - pinch.ang);
      }
    };
    const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
    const wheel = (e) => { e.preventDefault(); cam.tZoom = clampZ(cam.tZoom * (e.deltaY > 0 ? 0.9 : 1.1)); };
    const key = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'q') rotateBy(-45); else if (k === 'e') rotateBy(45);
      else if (k === '+' || k === '=') setZoom(cam.tZoom * 1.15); else if (k === '-') setZoom(cam.tZoom / 1.15);
      else return;
      e.preventDefault();
    };
    const ctx = (e) => e.preventDefault();
    const lost = (e) => { e.preventDefault(); callbacks.onContextLost?.(); };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('keydown', key);
    canvas.addEventListener('contextmenu', ctx);
    canvas.addEventListener('webglcontextlost', lost);
    unbind = () => {
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel); canvas.removeEventListener('keydown', key);
      canvas.removeEventListener('contextmenu', ctx); canvas.removeEventListener('webglcontextlost', lost);
      pts.clear(); pinch = null;
    };
  }
  const clampZ = (z) => Math.min(ZMAX, Math.max(ZMIN, z));

  // ── API ──
  function getCam() { return { zoom: cam.tZoom, angle: ((-cam.tYaw * 180 / Math.PI) % 360 + 360) % 360, pitch: cam.tPitch }; }
  function setZoom(z) { cam.tZoom = clampZ(z); }
  function setAngle(deg) { cam.tYaw = -deg * Math.PI / 180; }
  function rotateBy(deg) { cam.tYaw -= deg * Math.PI / 180; }
  // จอแนวตั้ง (มือถือ) → มองด้านข้างให้ด้านยาวของห้องอยู่แนวตั้ง เห็นของใหญ่ขึ้น
  const homeYaw = () => (camera.aspect < 0.85 && RW > RD ? Math.PI / 2 : 0);
  /** ให้กล้องมองไปที่จุด (x,z) · null = กลางห้อง */
  function setFocus(x, z) { if (x === null || x === undefined) tTarget.copy(home); else tTarget.set(Math.min(RW, Math.max(0, x)), 0.25, Math.min(RD, Math.max(0, z))); }
  function resetCam() { tTarget.copy(home); const h = homeYaw(); cam.tYaw = Math.round((cam.tYaw - h) / (2 * Math.PI)) * 2 * Math.PI + h; cam.tPitch = 0.92; cam.tZoom = 1; }
  function setGfx(t, { auto = false } = {}) {
    if (!GFX[t] || (t === tier && renderer)) return;
    const needNew = !renderer || GFX[t].aa !== GFX[tier].aa;
    tier = t;
    if (!auto) saveGfx(t);
    if (needNew) makeRenderer(); else { renderer.setPixelRatio(Math.min(GFX[t].ratio, window.devicePixelRatio || 1)); resize(); }
    buildBlobs(lastBlobs);
    applyTimeLight();
    for (const ch of chars.values()) ch.setFx(tier !== 'fast');
    dirty = true;
    callbacks.onGfxChange?.(tier);
  }

  makeRenderer();
  cam.yaw = cam.tYaw = homeYaw();
  const ro = new ResizeObserver(() => { if (alive) resize(); });
  ro.observe(container);
  placeCamera();
  applyTimeLight();
  const t0 = performance.now();
  await Promise.all([buildFloor(), buildWalls()]);
  dirty = true;
  callbacks.onProgress?.('shell');
  await buildFurniture();
  stats.buildMs = Math.round(performance.now() - t0);
  raf = requestAnimationFrame(loop);
  if (autoTier) { measure.on = true; measure.n = 0; measure.sum = 0; }
  const clock = setInterval(() => { if (GFX[tier].timeLight) { applyTimeLight(); dirty = true; } }, 60000);

  return {
    THREE, scene, camera, get renderer() { return renderer; }, get canvas() { return canvas; },
    setZoom, setAngle, rotateBy, resetCam, getCam, setFocus,
    setGfx: (t) => setGfx(t), getGfx: () => tier,
    getStats: () => ({ ...stats, tier }),
    requestRender: () => { dirty = true; },
    /** ภาพนิ่งปัจจุบัน (ใช้ทดสอบ/แชร์) */
    snapshot: (type = 'image/jpeg', q = 0.9) => { renderer.render(scene, camera); return renderer.domElement.toDataURL(type, q); },
    /** เปลี่ยนพื้น/ผนัง/หน้าต่าง */
    setRoomStyle: async (patch = {}) => {
      const f = patch.floor_code && patch.floor_code !== room.floor_code;
      const w = (patch.wall_code && patch.wall_code !== room.wall_code) || (patch.window_code && patch.window_code !== room.window_code);
      Object.assign(room, patch);
      if (f) await buildFloor();
      if (w) await buildWalls();
      dirty = true;
    },
    /** วางเฟอร์นิเจอร์ใหม่ทั้งชุด (snapshot จาก room_engine.getLayoutSnapshot().placements) */
    setPlacements: async (list) => { placements = (list || []).map((p) => ({ ...p })); await buildFurniture(); },
    /** ตัวละคร: เพิ่ม/ลบ/หา · ตำแหน่งเป็นหน่วยห้อง (1 ช่อง = 0.5) */
    addCharacter, removeCharacter,
    getCharacter: (id) => chars.get(id) || null,
    setCharacterPos: (id, x, z, facing, y = 0) => { const ch = chars.get(id); if (!ch) return; ch.object3d.position.set(x, y, z); if (facing !== undefined) ch.setFacing(facing); },
    roomSize: () => ({ RW, RD, cols, rows, cell: CELL }),
    destroy: ({ purge = false } = {}) => {
      alive = false;
      cancelAnimationFrame(raf);
      clearInterval(clock);
      ro.disconnect();
      unbind();
      disposeMerged(floorMesh);
      for (const k of Object.keys(walls)) disposeMerged(walls[k]);
      disposeMerged(furnMerged);
      for (const ch of chars.values()) ch.dispose();
      chars.clear();
      if (blobMesh) { blobMesh.geometry.dispose(); blobMesh.material.dispose(); }
      blobTex?.dispose();
      ground.geometry.dispose(); ground.material.dispose();
      for (const m of roomMats) m.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
      canvas.remove();
      if (purge) purgeAssets();
    },
  };
}
