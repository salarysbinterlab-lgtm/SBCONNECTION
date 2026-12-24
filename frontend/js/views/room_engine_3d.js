// js/views/room_engine_3d.js — 🧊 My Room 3D Engine (Phase 2 · #0272 · Phase 3 ตัวละคร #0273 · Phase 4 เดิน+ใช้ของ #0275 · Phase 5 โหมดตกแต่ง/Phase 6 ผู้เล่นอื่น #0276 · Phase 7 ปรับกราฟิกอัตโนมัติ+LOD #0277 · เมนูตั้งค่า #0281)
//   ห้อง 3D จากโมเดล Kenney ชุดเดียวกับภาพ 3D-1: พื้น floorFull · ผนัง wall/wallHalf · หน้าต่าง wallWindow* · ประตู wallDoorway
//   • ไม่มีเงาบนตัววัตถุ (ตามที่ตกลง) · ระดับ ⚖️/✨ มีเงาจาง ๆ ใต้ของ (blob) เท่านั้น
//   • ของนิ่งทั้งหมดรวม mesh ตามวัสดุ → draw call ต่ำ · เรนเดอร์เฉพาะตอนภาพเปลี่ยน (ประหยัดแบต)
//   • ผนังด้านที่หันเข้ากล้องซ่อนอัตโนมัติ · หมุน 360° / ซูม / 2 นิ้ว / ล้อเมาส์ / Q E + −
//   • กราฟิก 3 ระดับ: fast ⚡ · balanced ⚖️ · pretty ✨ (เลือกอัตโนมัติครั้งแรกจากความลื่นของเครื่อง)
//   Phase 3 เพิ่มตัวละคร · Phase 4 ระบบใช้ของ · Phase 5 โหมดตกแต่ง — API ด้านล่างออกแบบให้ต่อยอดได้
import { THREE, loadManifest, loadModel, buildItem3D, purgeAssets, mergeByMaterial } from '../core/room3d_assets.js';
import { CELL, SURFACE, FLOOR_PATTERN, WALL_PATTERN, modelDefOf } from '../core/room_models.js';
import * as NAV from '../core/room3d_nav.js';
import { createOutdoor, skyParams } from '../core/room3d_sky.js';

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
  let tier = savedGfx() || 'pretty'; // #0307: เข้าครั้งแรกเป็น ✨ สวยสุด (เครื่องหน่วงจะลดเองถ้าเปิด "ลดกราฟิกอัตโนมัติ")
  // ตัวเลือกจากเมนูตั้งค่า (#0281)
  const opt = { names: 'all', fx: true, blobs: true, autoGfx: true, sky: 'auto', outdoor: true, fpsCap: 60 }; // #0307: fpsCap 0 = ไม่จำกัด // #0288: sky = auto|dawn|day|dusk|night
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
  // #0288 (E1): ท้องฟ้า + วิวนอกบ้าน ตามช่วงเวลา
  const outdoor = createOutdoor(RW, RD);
  scene.add(outdoor.group);
  scene.fog = new THREE.Fog(0xdff3ff, Math.max(RW, RD) * 1.5 + 20, Math.max(RW, RD) * 2 + 90);
  const PHASE_H = { dawn: 7.5, day: 12.5, dusk: 17.6, night: 22.5 };
  let skyNow = null, skyTween = null;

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
    if (renderer) { unbind(); renderer.dispose(); renderer.forceContextLoss?.(); canvas?.remove(); } // ถอด listener ก่อน (ไม่ให้ขึ้นเตือน context lost ตอนสลับกราฟิก)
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
        const alt = pat === 'checker' ? (ix + iz) % 2 : pat === 'plank' ? ix % 2 : pat === 'rows' ? iz % 2 : pat === 'grid' ? (ix % 2 || iz % 2 ? 0 : 1) : 0;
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
  // ข้อมูลต่อชิ้น (Phase 4): กล่องสำหรับแตะเลือก · จุดใช้งาน · ของที่เปิด/ปิดได้ (จอทีวี/แสงโคม/โน้ตเพลง)
  let items = [];            // index ตรงกับ placements
  let grid = NAV.buildGrid({ cols, rows, placements: [], catOf: () => null, defOf: () => null });
  const overlays = new THREE.Group(); overlays.name = 'overlays';
  scene.add(overlays);
  const ray = new THREE.Raycaster();
  // #0284: ของเคลื่อนไหว
  const animGroup = new THREE.Group(); animGroup.name = 'anims';
  scene.add(animGroup);
  let anims = [], animT = 0;
  function clearAnims() {
    for (const a of anims) a.node.traverse((o) => { if (o.material?.userData?.own) o.material.dispose(); });
    animGroup.clear(); anims = [];
  }
  async function buildFurniture() {
    const token = ++buildToken;
    const tmp = new THREE.Group();
    const blobs = [];
    const next = [];
    let n = 0, skipped = 0;
    await Promise.all(placements.map(async (p, idx) => {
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
      pivot.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(pivot);
      // จุดใช้งาน + ปรับความสูงเบาะจากผิวโมเดลจริง (ยิงเส้นลงจากด้านบน)
      const anchors = NAV.anchorsOf(p, idx, cat, def);
      for (const a of anchors) {
        if (!a.seat || a.pose === 'idle') continue;
        ray.set(new THREE.Vector3(a.x, 2, a.z), new THREE.Vector3(0, -1, 0));
        // เลือกผิวที่ใกล้ค่าประมาณในทะเบียนที่สุด (เช่น เตียง 2 ชั้นใช้ชั้นล่าง)
        const hits = ray.intersectObject(pivot, true).filter((h) => h.point.y > 0.04 && h.point.y < 0.75);
        hits.sort((p1, p2) => Math.abs(p1.point.y - a.y) - Math.abs(p2.point.y - a.y));
        if (hits.length && Math.abs(hits[0].point.y - a.y) < 0.2) a.y = hits[0].point.y - (a.pose === 'lie' ? 0.02 : 0.005);
      }
      next[idx] = { idx, p, cat, def, box, anchors, pivotPos: pivot.position.clone(), pivotRot: pivot.rotation.y, g, on: true, ov: null };
      n++;
    }));
    if (token !== buildToken) return; // มีการสร้างใหม่ซ้อน
    // ของที่เปิด/ปิดได้ (สร้างก่อน merge เพราะต้องรู้ตำแหน่งชิ้นส่วน)
    for (const o of overlays.children.slice()) disposeOverlay(o);
    for (const it of next) if (it) buildOverlay(it);
    // #0284: ชิ้นที่ขยับได้ (ตู้ปลา/เตาผิง/ไฟนีออน …) แยกออกก่อนรวม mesh ทั้งห้อง แล้วอัปเดตทุกเฟรม
    clearAnims();
    tmp.updateMatrixWorld(true);
    for (const it of next) for (const a of (it && it.g && it.g.userData.anims) || []) { animGroup.attach(a.node); anims.push(a); }
    disposeMerged(furnMerged);
    furnMerged = mergeByMaterial(tmp, 'furniture_merged');
    furn.add(furnMerged);
    for (const it of next) if (it) it.g = null;
    items = next;
    grid = NAV.buildGrid({ cols, rows, placements, catOf: (c) => catMap.get(c), defOf: modelDefOf });
    buildBlobs(blobs);
    stats.items = n; stats.skipped = skipped;
    // ตัวละครที่ยืนทับของใหม่ → ย้ายไปช่องว่างใกล้สุด · ที่จองไว้กับชิ้นที่หายไปให้ลุก
    for (const a of actors.values()) revalidateActor(a);
    dirty = true;
  }

  // ── จอทีวี / แสงโคม / โน้ตเพลง ──
  const glowTex = (() => { let t = null; return () => { if (t) return t; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,236,170,0.95)'); gr.addColorStop(0.35, 'rgba(255,210,120,0.45)'); gr.addColorStop(1, 'rgba(255,200,100,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }; })();
  function buildOverlay(it) {
    const acts = it.def.act || [];
    const ov = new THREE.Group();
    ov.position.copy(it.pivotPos); ov.rotation.y = it.pivotRot;
    ov.userData = { idx: it.idx };
    let any = false;
    if (acts.includes('tv') && it.def.screen) {
      const part = it.g.children.find((c) => c.userData.part === it.def.screen);
      if (part) {
        const inv = new THREE.Matrix4().copy(it.g.parent.matrixWorld).invert();
        const bb = new THREE.Box3().setFromObject(part).applyMatrix4(inv); // ในพิกัด pivot (ยังไม่หมุน)
        const w = (bb.max.x - bb.min.x) * 0.8, h = (bb.max.y - bb.min.y) * 0.62;
        const m = new THREE.MeshBasicMaterial({ color: '#1f2937' });
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
        scr.position.set((bb.min.x + bb.max.x) / 2, bb.min.y + (bb.max.y - bb.min.y) * 0.56, bb.max.z + 0.004);
        ov.add(scr); ov.userData.screen = scr; any = true;
        it.on = false; // ทีวีเริ่มต้นปิด
      }
    }
    if (acts.includes('lamp')) {
      const top = it.box.max.y;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      sp.scale.set(0.55, 0.55, 1);
      sp.position.set(0, top - 0.06, 0);
      ov.add(sp); ov.userData.glow = sp; any = true;
    }
    if (acts.includes('music')) {
      const notes = [];
      for (let i = 0; i < 3; i++) {
        const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
        x.font = '48px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(i % 2 ? '🎶' : '🎵', 32, 34);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
        sp.scale.set(0.12, 0.12, 1); sp.userData.i = i; ov.add(sp); notes.push(sp);
      }
      ov.userData.notes = notes; any = true;
      it.on = false;
    }
    if (!any) return;
    it.ov = ov;
    overlays.add(ov);
    applyOverlay(it);
  }
  function applyOverlay(it) {
    const ov = it.ov; if (!ov) return;
    if (ov.userData.screen) ov.userData.screen.material.color.set(it.on ? '#7dd3fc' : '#1f2937');
    if (ov.userData.glow) ov.userData.glow.visible = it.on;
    if (ov.userData.notes) for (const n of ov.userData.notes) n.visible = it.on;
    dirty = true;
  }
  function disposeOverlay(o) {
    o.traverse((c) => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } if (c.isSprite) { if (c.material.map && c.material.map !== glowTex()) c.material.map.dispose(); c.material.dispose(); } });
    o.removeFromParent();
  }
  let ovClock = 0;
  function animateOverlays(dt) {
    ovClock += dt;
    let live = false;
    for (const it of items) {
      if (!it?.ov || !it.on) continue;
      const u = it.ov.userData;
      if (u.screen) { u.screen.material.color.setHSL(0.55 + Math.sin(ovClock * 2.3 + it.idx) * 0.06, 0.75, 0.62 + Math.sin(ovClock * 9) * 0.04); live = true; }
      if (u.notes) { for (const n of u.notes) { const ph = (ovClock * 0.5 + n.userData.i / 3) % 1; n.position.set(Math.sin(ph * 6.3 + n.userData.i) * 0.12, it.box.max.y + 0.05 + ph * 0.35, 0); n.material.opacity = 1 - ph; } live = true; }
    }
    return live;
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
    if (!GFX[tier].blobs || !opt.blobs || !list.length) return;
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false });
    blobMesh = new THREE.InstancedMesh(geo, mat, list.length);
    const m = new THREE.Matrix4();
    list.forEach((b, i) => { m.makeScale(b.w * 1.15, 1, b.d * 1.15); m.setPosition(b.x, 0.004, b.z); blobMesh.setMatrixAt(i, m); });
    blobMesh.renderOrder = 1;
    scene.add(blobMesh);
  }

  // ── แสงตามเวลา (✨) ──
  // #0288 (E1): แสง + ท้องฟ้าตามช่วงเวลา (ทุกระดับกราฟิก · เปลี่ยนแค่สี จึงไม่หน่วง) · เลือกช่วงเองแล้วไล่สีนุ่ม ๆ 1.2 วิ
  function skyTarget() {
    const d = new Date(), hNow = d.getHours() + d.getMinutes() / 60;
    const h = opt.sky === 'auto' ? hNow : PHASE_H[opt.sky] ?? hNow;
    return { p: skyParams(opt.sky === 'auto' ? hNow : opt.sky), h };
  }
  function setSky(p, h) {
    sun.color.copy(p.sun); sun.intensity = p.sunI;
    hemi.color.copy(p.hemi); hemi.groundColor.copy(p.gnd); hemi.intensity = p.hemiI;
    const a = h >= 6 && h <= 18 ? ((h - 6) / 12) * Math.PI : 0.5 * Math.PI;
    sun.position.set(RW / 2 + Math.cos(a) * 12, 4 + Math.sin(a) * 9, RD / 2 + 6);
    const on = opt.outdoor !== false;
    outdoor.setDetail(on ? (tier === 'fast' ? 'lite' : 'full') : 'off');
    ground.visible = !on;
    if (on) { outdoor.apply(p, h); scene.background.copy(p.hor); scene.fog.color.copy(p.hor); }
    else { scene.background.set('#e9e4da'); scene.fog.color.set('#e9e4da'); }
    skyNow = { p, h };
    dirty = true;
  }
  function applyTimeLight(smooth = false) {
    const t = skyTarget();
    if (smooth && skyNow) skyTween = { from: skyNow.p, to: t.p, h: t.h, s: 0 };
    else { skyTween = null; setSky(t.p, t.h); }
  }
  function tickSky(dt) {
    if (!skyTween) return;
    skyTween.s = Math.min(1, skyTween.s + dt / 1.2);
    const k = skyTween.s * skyTween.s * (3 - 2 * skyTween.s), o = {};
    for (const key of Object.keys(skyTween.to)) { const A = skyTween.from[key], B = skyTween.to[key]; o[key] = typeof B === 'number' ? A + (B - A) * k : A.clone().lerp(B, k); }
    setSky(o, skyTween.h);
    if (skyTween.s >= 1) skyTween = null;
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
    const ch = charMod.createCharacter3D(av, { nick, isMe, fx: tier !== 'fast' && opt.fx });
    ch.setNameVisible(opt.names === 'all' || (opt.names === 'me' && isMe) || (opt.names === 'others' && !isMe));
    ch.userData = { isMe };
    ch.object3d.position.set(x, y, z);
    ch.setFacing(facing);
    scene.add(ch.object3d);
    chars.set(id, ch);
    const a = addActor(id, ch, x, z, facing);
    a.y = y; placeActor(a);
    dirty = true;
    return ch;
  }
  function removeCharacter(id) {
    const a = actors.get(id); if (a) { releaseSeat(a); actors.delete(id); }
    const ch = chars.get(id); if (ch) { ch.dispose(); chars.delete(id); dirty = true; }
  }

  // ── ตัวละครเดิน/ใช้ของ (Phase 4) ──
  //   state: idle · walk · approach (เดินไปใช้ของ) · enter (เข้าที่นั่ง) · using · leave (ลุกกลับจุดยืน)
  const actors = new Map();
  let follow = null; // id ตัวละครที่กล้องตาม
  const seats = new Map(); // anchor.key -> actor id (จองที่)
  const SPEED = 1.5, ENTER_T = 0.32;
  const ACT_EMOTE = { cook: '🍳', coffee: '☕', fridge: '🧊', sink: '🫧', wash: '🧺', read: '📖', work: '💻', wardrobe: '👕', shower: '🚿', bath: '🛁', music: '🎵', tv: '📺' };
  function actorOf(id) { return actors.get(id) || null; }
  function emit(a, extra = {}) { callbacks.onActorState?.(a.id, { state: a.state, act: a.act || null, x: a.x, z: a.z, yaw: a.yaw, pose: a.pose, ...extra }); }
  function setActorPose(a, pose) { a.pose = pose; a.ch.setMoving(false); a.ch.setPose(pose === 'use' ? 'use' : pose); }
  function placeActor(a) { a.ch.object3d.position.set(a.x, a.y || 0, a.z); a.ch.setFacing(a.yaw); }
  // คืนที่นั่งทุกที่ที่คนนี้จองไว้ (กันจองค้าง)
  function releaseSeat(a) { for (const [k, v] of seats) if (v === a.id) seats.delete(k); }
  function cellFree(x, z) { const c = NAV.cellOf(x, z); return NAV.free(grid, c.gx, c.gy); }
  function actorCell(a) { return NAV.cellOf(a.x, a.z); }
  function startPath(a, toCell) {
    const from = actorCell(a);
    let start = from;
    if (!NAV.free(grid, from.gx, from.gy)) start = NAV.nearestFree(grid, from.gx, from.gy) || from;
    const cells = NAV.findPath(grid, start, toCell);
    if (!cells) return false;
    const pts = NAV.smoothPath(grid, cells).map((c) => NAV.centerOf(c.gx, c.gy));
    if (pts.length && Math.hypot(pts[0].x - a.x, pts[0].z - a.z) < 0.3) pts.shift();
    a.path = pts;
    return true;
  }
  function addActor(id, ch, x, z, yaw) {
    const a = { id, ch, x, z, y: 0, yaw, path: [], state: 'idle', pose: 'idle', act: null, anchor: null, target: null, from: null, t: 0, queued: null, keys: null };
    actors.set(id, a);
    placeActor(a);
    return a;
  }
  /** สั่งเดินไปจุด (x,z) */
  function walkTo(id, x, z) {
    const a = actorOf(id); if (!a) return false;
    if (a.state === 'using' || a.state === 'enter') { leave(a, { type: 'walk', x, z }); return true; }
    if (a.state === 'leave') { a.queued = { type: 'walk', x, z }; return true; }
    if (a.state === 'approach') { releaseSeat(a); a.target = null; a.act = null; }
    let c = NAV.cellOf(x, z);
    if (!NAV.free(grid, c.gx, c.gy)) c = NAV.nearestFree(grid, c.gx, c.gy);
    if (!c || !startPath(a, c)) { callbacks.onActorFail?.(id, 'no_path'); return false; }
    // ปลายทางจริง (ถ้าแตะตรงช่องว่าง ไปให้ตรงจุดที่แตะ)
    const end = NAV.cellOf(x, z);
    if (end.gx === c.gx && end.gy === c.gy && a.path.length) a.path[a.path.length - 1] = { x, z };
    else if (end.gx === c.gx && end.gy === c.gy) a.path = [{ x, z }];
    a.state = 'walk'; a.act = null; a.target = null;
    emit(a);
    return true;
  }
  /** สั่งใช้เฟอร์นิเจอร์ชิ้นที่ idx */
  function interact(id, idx) {
    const a = actorOf(id); const it = items[idx];
    if (!a || !it) return { ok: false, reason: 'none' };
    if (a.state === 'using' || a.state === 'enter') {
      if (a.target?.idx === idx) { leave(a); return { ok: true, action: 'stand' }; } // แตะของเดิมซ้ำ = ลุก
      leave(a, { type: 'use', idx }); return { ok: true, action: 'queued' };
    }
    if (a.state === 'leave') { a.queued = { type: 'use', idx }; return { ok: true, action: 'queued' }; }
    if (a.state === 'approach') { releaseSeat(a); a.target = null; a.act = null; }
    const act = (it.def.act || [])[0];
    if (!act) return { ok: false, reason: 'no_act' };
    let anchor = null, toggle = false, watch = null;
    let tvOff = false;
    if (act === 'tv') { toggle = true; if (it.on) { tvOff = true; anchor = it.anchors[0]; } else { watch = findWatchSeat(it, a); anchor = watch || it.anchors[0]; } }
    else if (act === 'lamp' || act === 'music') { toggle = true; anchor = it.anchors[0]; }
    else {
      const free = it.anchors.filter((x) => !x.seat || !seats.has(x.key) || seats.get(x.key) === id);
      if (!free.length) { callbacks.onActorFail?.(id, 'seat_taken', { idx }); return { ok: false, reason: 'seat_taken' }; }
      free.sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z));
      anchor = free[0];
    }
    if (!anchor) return { ok: false, reason: 'no_anchor' };
    const owner = watch ? items[watch.idx] : it;
    const ap = NAV.approachCell(grid, owner.p, owner.cat, anchor.x, anchor.z, anchor.yaw, NAV.nearestFree(grid, actorCell(a).gx, actorCell(a).gy) || actorCell(a));
    if (!ap) { callbacks.onActorFail?.(id, 'no_path', { idx }); return { ok: false, reason: 'no_path' }; }
    if (!startPath(a, ap)) { callbacks.onActorFail?.(id, 'no_path', { idx }); return { ok: false, reason: 'no_path' }; }
    const apc = NAV.centerOf(ap.gx, ap.gy);
    a.target = { idx, act, anchor: watch || anchor, approach: apc, toggle, tvOff, watchTv: watch ? idx : null, toggleIdx: idx };
    a.path.push({ x: apc.x, z: apc.z });
    a.state = 'approach'; a.act = act;
    if (watch) seats.set(watch.key, id);
    else if (anchor.seat && act !== 'tv') seats.set(anchor.key, id);
    emit(a);
    return { ok: true, action: act };
  }
  /** ที่นั่งว่างที่หันหน้าเข้าหาทีวี (ภายใน 4.5 หน่วย · มุม < 40°) */
  function findWatchSeat(tv, a) {
    const c = tv.pivotPos; let best = null, bestD = Infinity;
    for (const it of items) {
      if (!it || it === tv || !(it.def.act || []).includes('sit')) continue;
      for (const s of it.anchors) {
        if (!s.seat || (seats.has(s.key) && seats.get(s.key) !== a.id)) continue;
        const dx = c.x - s.x, dz = c.z - s.z, d = Math.hypot(dx, dz);
        if (d > 4.5 || d < 0.4) continue;
        const f = NAV.fwd(s.yaw);
        if ((dx * f.x + dz * f.z) / d < Math.cos(40 * Math.PI / 180)) continue;
        if (d < bestD) { bestD = d; best = { ...s, idx: it.idx }; }
      }
    }
    return best;
  }
  function leave(a, queued = null) {
    a.queued = queued;
    if (a.state !== 'using' && a.state !== 'enter') { if (queued) runQueued(a); return; }
    a.ch.setEmote('');
    releaseSeat(a);
    const ap = a.target?.approach || NAV.centerOf(...Object.values(NAV.nearestFree(grid, actorCell(a).gx, actorCell(a).gy) || actorCell(a)));
    a.from = { x: a.x, z: a.z, y: a.y || 0 }; a.to = { x: ap.x, z: ap.z, y: 0 }; a.t = 0;
    a.state = 'leave';
    setActorPose(a, 'idle');
    emit(a);
  }
  function runQueued(a) {
    const q = a.queued; a.queued = null;
    if (!q) return;
    if (q.type === 'walk') walkTo(a.id, q.x, q.z);
    else if (q.type === 'use') interact(a.id, q.idx);
  }
  function standUp(id) { const a = actorOf(id); if (a) leave(a); }
  function arrive(a) {
    const tg = a.target; if (!tg) { a.state = 'idle'; setActorPose(a, 'idle'); emit(a); return; }
    const it = items[tg.toggleIdx];
    if (tg.toggle && it) { it.on = tg.act === 'tv' ? !tg.tvOff : !it.on; applyOverlay(it); callbacks.onItemToggle?.(tg.toggleIdx, it.on); }
    const an = tg.anchor;
    if (tg.act === 'lamp' || tg.act === 'music' || (tg.act === 'tv' && tg.watchTv === null)) {
      // ยืนหันหน้าเข้าหาของ
      a.yaw = an.yaw + Math.PI; placeActor(a);
      if (tg.act === 'tv' && !tg.tvOff) { a.state = 'using'; setActorPose(a, 'idle'); a.ch.setEmote('📺'); }
      else { a.state = 'idle'; a.target = null; a.act = null; setActorPose(a, 'idle'); }
      emit(a);
      return;
    }
    if (!an.seat) {
      // ยืนใช้ของหน้าเฟอร์นิเจอร์
      a.yaw = an.yaw + Math.PI; placeActor(a);
      a.state = 'using'; setActorPose(a, 'use'); a.ch.setEmote(ACT_EMOTE[tg.act] || '✨');
      if (tg.act === 'wardrobe') callbacks.onAct?.(a.id, 'wardrobe', tg.idx);
      emit(a);
      return;
    }
    // เข้าที่นั่ง/นอน/ฝักบัว
    a.from = { x: a.x, z: a.z, y: 0 }; a.to = { x: an.x, z: an.z, y: an.pose === 'idle' ? 0 : an.y }; a.t = 0;
    a.state = 'enter';
    a.yaw = an.yaw; placeActor(a);
    emit(a);
  }
  function revalidateActor(a) {
    if (a.target && (!items[a.target.idx] || (a.target.watchTv !== null && !items[a.target.anchor.idx]))) {
      releaseSeat(a); a.target = null; a.act = null; a.path = []; a.state = 'idle'; a.ch.setEmote(''); setActorPose(a, 'idle'); a.y = 0;
    }
    if (a.state === 'idle' || a.state === 'walk') {
      const c = actorCell(a);
      if (!NAV.free(grid, c.gx, c.gy)) { const f = NAV.nearestFree(grid, c.gx, c.gy); if (f) { const p = NAV.centerOf(f.gx, f.gy); a.x = p.x; a.z = p.z; } a.path = []; a.state = 'idle'; setActorPose(a, 'idle'); }
      placeActor(a);
    }
  }
  /** เดินด้วยปุ่ม/จอย: dx,dz ในพิกัดจอ (−1..1) · คิดตามมุมกล้อง */
  function moveInput(id, dx, dz, run = false) {
    const a = actorOf(id); if (!a) return;
    a.keys = (Math.abs(dx) > 0.05 || Math.abs(dz) > 0.05) ? { dx, dz, run: !!run } : null;
    if (a.keys && (a.state === 'using' || a.state === 'enter')) leave(a);
  }
  const RAD = 0.13;
  function canStand(x, z) {
    if (x < RAD || z < RAD || x > RW - RAD || z > RD - RAD) return false;
    for (const [ox, oz] of [[RAD, RAD], [-RAD, RAD], [RAD, -RAD], [-RAD, -RAD]]) if (!cellFree(x + ox, z + oz)) return false;
    return true;
  }
  function turnTo(a, yaw, dt) {
    let d = yaw - a.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    a.yaw += d * Math.min(1, dt * 14);
  }
  function tickActors(dt) {
    for (const a of actors.values()) {
      if (a.remote) { tickRemote(a, dt); if (a.action) { turnTo(a, a.actYaw, dt); placeActor(a); } continue; }
      // #0289: กำลังเล่นท่าคู่ → ล็อกการเดินจนจบท่า
      if (a.action) { a.keys = null; a.path = []; turnTo(a, a.actYaw, dt); placeActor(a); continue; }
      // ปุ่ม/จอย
      if (a.keys && a.state !== 'leave') {
        if (a.state !== 'idle' && a.state !== 'walk') { a.state = 'idle'; releaseSeat(a); a.target = null; a.act = null; }
        a.path = [];
        const yaw = cam.yaw;
        const vx = (a.keys.dx * Math.cos(yaw) + a.keys.dz * Math.sin(yaw));
        const vz = (-a.keys.dx * Math.sin(yaw) + a.keys.dz * Math.cos(yaw));
        const len = Math.hypot(vx, vz) || 1, sp = SPEED * Math.min(1, Math.hypot(a.keys.dx, a.keys.dz)) * (a.keys.run ? 1.75 : 1);
        const nx = a.x + (vx / len) * sp * dt, nz = a.z + (vz / len) * sp * dt;
        if (canStand(nx, nz)) { a.x = nx; a.z = nz; } else if (canStand(nx, a.z)) a.x = nx; else if (canStand(a.x, nz)) a.z = nz;
        turnTo(a, Math.atan2(vx, vz), dt);
        if (a.state !== 'walk') { a.state = 'walk'; emit(a); }
        a.ch.setMoving(true);
        placeActor(a);
        continue;
      }
      if (a.state === 'walk' && !a.path.length && !a.keys) { a.state = 'idle'; setActorPose(a, 'idle'); emit(a); }
      if ((a.state === 'walk' || a.state === 'approach') && a.path.length) {
        const p = a.path[0];
        const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz);
        const step = SPEED * dt;
        if (d <= step) { a.x = p.x; a.z = p.z; a.path.shift(); }
        else { a.x += (dx / d) * step; a.z += (dz / d) * step; turnTo(a, Math.atan2(dx, dz), dt); }
        a.ch.setMoving(true);
        placeActor(a);
        if (!a.path.length) {
          a.ch.setMoving(false);
          if (a.state === 'approach') arrive(a); else { a.state = 'idle'; setActorPose(a, 'idle'); emit(a); }
        }
        continue;
      }
      if (a.state === 'enter' || a.state === 'leave') {
        a.t = Math.min(1, a.t + dt / ENTER_T);
        const e = a.t * a.t * (3 - 2 * a.t);
        a.x = a.from.x + (a.to.x - a.from.x) * e; a.z = a.from.z + (a.to.z - a.from.z) * e; a.y = a.from.y + (a.to.y - a.from.y) * e;
        placeActor(a);
        if (a.t >= 1) {
          if (a.state === 'enter') {
            const an = a.target.anchor;
            a.state = 'using';
            setActorPose(a, an.pose === 'lie' ? 'lie' : an.pose === 'idle' ? 'idle' : 'sit');
            a.ch.setEmote(a.target.watchTv !== null ? '📺' : (ACT_EMOTE[a.target.act] || ''));
            emit(a);
          } else {
            a.state = 'idle'; a.y = 0; a.target = null; a.act = null; setActorPose(a, 'idle'); placeActor(a); emit(a);
            runQueued(a);
          }
        }
      }
    }
  }


  // ── ผู้เล่นคนอื่น (Phase 6): ตำแหน่ง/ท่ามาจากเซิร์ฟเวอร์ → เลื่อนนุ่ม ๆ + นั่ง/นอนตรงที่จริง + จองที่นั่งไว้ไม่ให้เราทับ ──
  function findItemAt(gx, gy) { return items.find((it) => it && it.p.gx === gx && it.p.gy === gy) || null; }
  /** pose จากคนอื่น: idle · walk · sit@gx,gy,i · lie@gx,gy,i · stand@gx,gy,i · use@gx,gy · tv@gx,gy */
  function setRemoteState(id, { x, z, yaw, pose = 'idle' }) {
    const a = actorOf(id); if (!a) return;
    a.remote = true;
    a.tx = x; a.tz = z; a.tyaw = yaw;
    if (a.rpose === pose) return;
    a.rpose = pose;
    releaseSeat(a);
    a.ranchor = null; a.ch.setEmote('');
    const m = /^(sit|lie|stand|use|tv)@(-?\d+),(-?\d+)(?:,(\d+))?$/.exec(pose || '');
    if (m) {
      const it = findItemAt(+m[2], +m[3]);
      if (it) {
        const act = (it.def.act || [])[0];
        if (m[1] === 'sit' || m[1] === 'lie' || m[1] === 'stand') {
          const an = it.anchors[+(m[4] || 0)] || it.anchors[0];
          if (an) { a.ranchor = an; if (an.seat) seats.set(an.key, id); a.ch.setEmote(ACT_EMOTE[act] && act !== 'sit' && act !== 'bed' ? ACT_EMOTE[act] : ''); }
        } else {
          a.ranchor = { use: m[1], idx: it.idx }; a.ch.setEmote(m[1] === 'tv' ? '📺' : (ACT_EMOTE[act] || '✨'));
        }
      }
    }
  }
  function tickRemote(a, dt) {
    const an = a.ranchor;
    if (an && an.key) {
      // อยู่บนที่นั่ง
      const k = Math.min(1, dt * 8);
      a.x += (an.x - a.x) * k; a.z += (an.z - a.z) * k; a.y = (a.y || 0) + ((an.pose === 'idle' ? 0 : an.y) - (a.y || 0)) * k;
      a.yaw = an.yaw;
      if (a.pose !== an.pose) setActorPose(a, an.pose);
      placeActor(a);
      return;
    }
    const dx = (a.tx ?? a.x) - a.x, dz = (a.tz ?? a.z) - a.z, d = Math.hypot(dx, dz);
    if (d > 4) { a.x = a.tx; a.z = a.tz; }
    else if (d > 0.02) { const st = Math.min(d, Math.max(SPEED, d * 3) * dt); a.x += (dx / d) * st; a.z += (dz / d) * st; turnTo(a, Math.atan2(dx, dz), dt); }
    const moving = d > 0.05;
    a.y = Math.max(0, (a.y || 0) - dt * 2);
    if (moving) { if (a.pose !== 'idle') setActorPose(a, 'idle'); a.ch.setMoving(true); }
    else {
      a.ch.setMoving(false);
      const want = an?.use === 'use' ? 'use' : 'idle';
      if (a.pose !== want) setActorPose(a, want);
      if (an?.idx !== undefined && items[an.idx]) { const f = items[an.idx].pivotPos; turnTo(a, Math.atan2(f.x - a.x, f.z - a.z), dt); }
      else if (a.tyaw !== undefined) turnTo(a, a.tyaw, dt);
    }
    placeActor(a);
  }
  /** pose ของเรา (ส่งให้คนอื่น) */
  function poseCodeOf(id) {
    const a = actorOf(id); if (!a) return 'idle';
    if (a.state === 'walk' || a.state === 'approach' || a.keys) return 'walk';
    if ((a.state === 'using' || a.state === 'enter') && a.target) {
      const it = items[a.target.anchor.idx ?? a.target.idx] || items[a.target.idx];
      const an = a.target.anchor;
      if (an.seat && it) { const i = it.anchors.findIndex((x) => x.key === an.key); return `${an.pose === 'lie' ? 'lie' : an.pose === 'idle' ? 'stand' : 'sit'}@${it.p.gx},${it.p.gy},${Math.max(0, i)}`; }
      const t = items[a.target.idx];
      if (t) return `${a.target.act === 'tv' ? 'tv' : 'use'}@${t.p.gx},${t.p.gy}`;
    }
    return 'idle';
  }

  // ── โหมดตกแต่ง (Phase 5): เส้นกริด · กรอบเลือก · เงาวางของ (เขียว/แดง) ──
  let gridLines = null, selBox = null, ghost = null;
  function setBuildVisuals(on) {
    if (on && !gridLines) {
      const pts = [];
      for (let x = 0; x <= cols; x++) pts.push(x * CELL, 0.012, 0, x * CELL, 0.012, RD);
      for (let z = 0; z <= rows; z++) pts.push(0, 0.012, z * CELL, RW, 0.012, z * CELL);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      gridLines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#0f766e', transparent: true, opacity: 0.35, depthWrite: false }));
      gridLines.renderOrder = 3;
      scene.add(gridLines);
    }
    if (gridLines) gridLines.visible = !!on;
    if (!on) { highlight(null); showGhost(null); }
    dirty = true;
  }
  function boxMesh(color) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false }));
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color }));
    m.add(e); m.renderOrder = 4;
    return m;
  }
  /** กรอบเลือกรอบเฟอร์นิเจอร์ชิ้นที่ idx (null = ไม่เลือก) */
  function highlight(idx) {
    const it = idx === null || idx === undefined ? null : items[idx];
    if (!it) { if (selBox) selBox.visible = false; dirty = true; return; }
    if (!selBox) { selBox = boxMesh('#facc15'); scene.add(selBox); }
    const c = it.box.getCenter(new THREE.Vector3()), sz = it.box.getSize(new THREE.Vector3());
    selBox.position.copy(c); selBox.scale.set(sz.x + 0.04, Math.max(0.05, sz.y) + 0.04, sz.z + 0.04);
    selBox.visible = true; dirty = true;
  }
  /** เงาวางของที่ช่อง (gx,gy) ขนาด gw×gh · ok = เขียว/แดง · null = ซ่อน */
  function showGhost(g) {
    if (!g) { if (ghost) ghost.visible = false; dirty = true; return; }
    if (!ghost) { ghost = boxMesh('#22c55e'); scene.add(ghost); }
    const col = g.ok ? '#22c55e' : '#ef4444';
    ghost.material.color.set(col); ghost.children[0].material.color.set(col);
    ghost.position.set((g.gx + g.gw / 2) * CELL, 0.06, (g.gy + g.gh / 2) * CELL);
    ghost.scale.set(g.gw * CELL - 0.02, 0.12, g.gh * CELL - 0.02);
    ghost.visible = true; dirty = true;
  }
  /** ช่องกริดใต้ตำแหน่งจอ */
  function cellAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(floorPlane, hitV)) return null;
    const gx = Math.floor(hitV.x / CELL), gy = Math.floor(hitV.z / CELL);
    return gx >= 0 && gy >= 0 && gx < cols && gy < rows ? { gx, gy } : null;
  }
  /** แตะเลือกเฟอร์นิเจอร์ทุกชนิด (รวมพรม/ของติดผนัง) สำหรับโหมดตกแต่ง */
  function pickAny(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    let best = null, bestD = Infinity;
    for (const it of items) {
      if (!it) continue;
      if (ray.ray.intersectBox(it.box, hitV)) { const d = hitV.distanceTo(ray.ray.origin) + (it.cat.walkable ? 0.5 : 0); if (d < bestD) { bestD = d; best = it; } }
    }
    return best ? best.idx : null;
  }

  // ── ลูป: เรนเดอร์เมื่อภาพเปลี่ยนเท่านั้น (มีตัวละคร = เรนเดอร์ทุกเฟรม) ──
  let dirty = true, alive = true, raf = 0, last = performance.now();
  const stats = { fps: 0, calls: 0, tris: 0, items: 0, skipped: 0, ms: 0 };
  let fpsAcc = 0, fpsN = 0, fpsT = 0, forceFrames = 0;
  const measure = { on: false, n: 0, sum: 0 };
  let paused = false, lodT = 0;
  const adapt = { sum: 0, n: 0, last: performance.now() };
  let capLast = 0;
  function loop(now) {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    if (paused) { last = now; adapt.sum = 0; adapt.n = 0; return; }
    // #0307: จำกัดเฟรมเรตตามที่ตั้ง (ประหยัดแบต/GPU) — ข้ามรอบนี้ถ้ายังไม่ถึงเวลาเฟรมถัดไป
    if (opt.fpsCap > 0) { const min = 1000 / opt.fpsCap; if (now - capLast < min - 1.5) return; capLast = now; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const k = 1 - Math.pow(0.0008, dt);
    let moving = false;
    for (const [a, b] of [['yaw', 'tYaw'], ['pitch', 'tPitch'], ['zoom', 'tZoom']]) {
      const d = cam[b] - cam[a];
      if (Math.abs(d) > 1e-4) { cam[a] += d * k; moving = true; } else cam[a] = cam[b];
    }
    if (target.distanceToSquared(tTarget) > 1e-6) { target.lerp(tTarget, k); moving = true; }
    if (moving) { placeCamera(); dirty = true; callbacks.onCamChange?.(getCam()); }
    tickSky(dt);
    if (opt.outdoor !== false && outdoor.tick(dt)) dirty = true; // #0288 เมฆ/หิ่งห้อย/ดาว
    if (anims.length && opt.fx !== false) { animT += dt; for (const a of anims) a.tick(animT); dirty = true; } // #0284
    if (actors.size) tickActors(dt);
    if (chars.size) {
      // LOD: คนเยอะ (> 8) ตัวที่ไกลกล้องซ่อนเอฟเฟกต์ · โหมด ⚡ ซ่อนทุกตัว · ตรวจทุก ~0.5 วิ
      lodT += dt;
      if (lodT > 0.5) { lodT = 0; const crowd = chars.size > 8; for (const ch of chars.values()) ch.setFar(tier === 'fast' || (crowd && ch.object3d.position.distanceTo(camera.position) > 9)); }
      for (const ch of chars.values()) ch.update(dt);
      dirty = true;
      // ปรับกราฟิกลงอัตโนมัติถ้าเฟรมเรตต่ำต่อเนื่อง (~32 fps ลงไป 4 วิ) · ลงทีละขั้น ห่างกันอย่างน้อย 20 วิ
      adapt.sum += dt; adapt.n++;
      if (adapt.sum >= 4) {
        const fps = adapt.n / adapt.sum;
        adapt.sum = 0; adapt.n = 0;
        if (opt.autoGfx && fps < Math.min(32, (opt.fpsCap || 60) * 0.85) && tier !== 'fast' && now - adapt.last > 20000 && !document.hidden) {
          adapt.last = now;
          setGfx(tier === 'pretty' ? 'balanced' : 'fast', { auto: true });
          callbacks.onAutoTier?.(tier, Math.round(fps));
        }
      }
    }
    if (animateOverlays(dt)) dirty = true;
    if (follow && actors.get(follow)) { const a = actors.get(follow); const w = Math.min(1, Math.max(0, (cam.zoom - 1.1) / 1.2)); tTarget.set(home.x + (a.x - home.x) * w, 0.25, home.z + (a.z - home.z) * w); }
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
        if (avg > Math.max(0.026, 1.15 / (opt.fpsCap || 60)) && tier !== 'fast') setGfx(tier === 'pretty' ? 'balanced' : 'fast', { auto: true }); // #0307: ลดทีละขั้น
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
    let tap = null;
    const down = (e) => {
      tap = pts.size === 0 ? { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId } : null;
      try { canvas.setPointerCapture?.(e.pointerId); } catch { /* บางเบราว์เซอร์/อีเวนต์จำลองจับ pointer ไม่ได้ — เดิน/หมุนกล้องได้ตามปกติ */ }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), z: cam.tZoom, yaw: cam.tYaw };
      }
    };
    const move = (e) => {
      if (!pts.size && e.pointerType === 'mouse') { callbacks.onHover?.(e.clientX, e.clientY); return; }
      const p = pts.get(e.pointerId); if (!p) return;
      if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) >= 8) tap = null;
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
    const up = (e) => {
      pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
      if (tap && tap.id === e.pointerId && e.type === 'pointerup' && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 8 && performance.now() - tap.t < 450) {
        if (callbacks.onTapRaw?.(e.clientX, e.clientY)) { tap = null; return; }
        const hit = pickAt(e.clientX, e.clientY);
        if (hit) callbacks.onTap?.(hit);
      }
      tap = null;
    };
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
  /** แตะตรงไหน → {type:'item', index, cat} หรือ {type:'floor', x, z} */
  const ndc = new THREE.Vector2(), hitV = new THREE.Vector3(), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function pickAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    let best = null, bestD = Infinity;
    for (const it of items) {
      if (!it || it.cat.walkable || !(it.def.act || []).length) continue;
      if (ray.ray.intersectBox(it.box, hitV)) { const d = hitV.distanceTo(ray.ray.origin); if (d < bestD) { bestD = d; best = it; } }
    }
    // #0289: แตะตัวคนอื่น (ทรงกระบอกรอบตัว) ก่อนเฟอร์นิเจอร์
    let who = null, whoD = Infinity;
    for (const [id, a] of actors) {
      if (id === 'me' || !a.remote) continue;
      const c = new THREE.Vector3(a.x, (a.y || 0) + 0.38, a.z);
      const d = ray.ray.distanceSqToPoint(c);
      if (d < 0.3 * 0.3) { const dc = c.distanceTo(ray.ray.origin); if (dc < whoD) { whoD = dc; who = id; } }
    }
    if (who && (!best || whoD <= bestD + 0.3)) return { type: 'person', id: who, nick: actorOf(who)?.nick || '' };
    if (best) return { type: 'item', index: best.idx, cat: best.cat, act: best.def.act[0] };
    if (ray.ray.intersectPlane(floorPlane, hitV) && hitV.x > 0 && hitV.z > 0 && hitV.x < RW && hitV.z < RD) return { type: 'floor', x: hitV.x, z: hitV.z };
    return null;
  }

  // ── API ──
  function getCam() { return { zoom: cam.tZoom, angle: ((-cam.tYaw * 180 / Math.PI) % 360 + 360) % 360, pitch: cam.tPitch }; }
  function setZoom(z) { cam.tZoom = clampZ(z); }
  function setAngle(deg) { cam.tYaw = -deg * Math.PI / 180; }
  function rotateBy(deg) { cam.tYaw -= deg * Math.PI / 180; }
  function setPitch(rad) { cam.tPitch = Math.min(1.35, Math.max(0.42, rad)); }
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
    for (const ch of chars.values()) ch.setFx(tier !== 'fast' && opt.fx);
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
  if (autoTier && opt.autoGfx) { measure.on = true; measure.n = 0; measure.sum = 0; }
  const clock = setInterval(() => { if (opt.sky === 'auto') applyTimeLight(true); }, 30000); // #0288 ไล่ตามนาฬิกาทุก 30 วิ

  return {
    THREE, scene, camera, get renderer() { return renderer; }, get canvas() { return canvas; },
    setZoom, setAngle, rotateBy, resetCam, getCam, setFocus, setPitch,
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
    // ── Phase 4: เดิน + ใช้ของ ──
    walkTo, interact, standUp, moveInput, pickAt,
    setFollow: (id) => { follow = id || null; if (!follow) tTarget.copy(home); },
    getActor: (id) => { const a = actors.get(id); return a ? { state: a.state, act: a.act, x: a.x, z: a.z, y: a.y, yaw: a.yaw, pose: a.pose, target: a.target ? { idx: a.target.idx, seat: a.target.anchor.key } : null, path: a.path.length } : null; },
    getItems: () => items.filter(Boolean).map((it) => ({ index: it.idx, code: it.cat.code, act: (it.def.act || [])[0] || null, on: it.on, anchors: it.anchors.map((x) => ({ ...x })) })),
    isCellFree: (gx, gy) => NAV.free(grid, gx, gy),
    seatOwner: (key) => seats.get(key) || null,
    toggleItem: (idx, on) => { const it = items[idx]; if (!it?.ov) return; it.on = on === undefined ? !it.on : !!on; applyOverlay(it); },
    /** เดินตรรกะล่วงหน้าโดยไม่เรนเดอร์ (ใช้ทดสอบอัตโนมัติ) */
    simulate: (seconds, step = 1 / 30) => { for (let t = 0; t < seconds; t += step) tickActors(step); },
    // ── Phase 5/6 ──
    /** ตัวเลือกจากเมนูตั้งค่า: names all|others|me|none · fx · blobs · autoGfx */
    setOptions: (o = {}) => {
      Object.assign(opt, o);
      for (const ch of chars.values()) {
        const me = !!ch.userData?.isMe;
        ch.setNameVisible(opt.names === 'all' || (opt.names === 'me' && me) || (opt.names === 'others' && !me));
        if ('fx' in o) ch.setFx(tier !== 'fast' && opt.fx);
      }
      if ('blobs' in o) buildBlobs(lastBlobs);
      if ('autoGfx' in o && !opt.autoGfx) measure.on = false;
      if ('sky' in o || 'outdoor' in o) applyTimeLight(true);
      dirty = true;
    },
    getOptions: () => ({ ...opt }),
    /** #0289: เริ่ม/จบท่าคู่ · หันหน้าเข้าหาอีกคน */
    setActorAction: (id, kind, faceId) => {
      const a = actorOf(id); if (!a) return false;
      const b = faceId ? actorOf(faceId) : null;
      if (kind && (a.state === 'using' || a.state === 'enter')) leave(a);
      a.action = kind || null;
      if (b) a.actYaw = Math.atan2(b.x - a.x, b.z - a.z);
      if (kind) { a.path = []; a.ch.setMoving(false); if (a.state === 'walk' && !a.remote) { a.state = 'idle'; emit(a); } }
      a.ch.setAction(kind || null);
      dirty = true; return true;
    },
    /** #0289: เดินไปยืนหน้าคนอื่น (ห่าง ~0.45) */
    walkNear: (id, targetId) => {
      const a = actorOf(id), b = actorOf(targetId); if (!a || !b) return false;
      const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz) || 1;
      if (d < 0.6) return true;
      return walkTo(id, b.x + (dx / d) * 0.45, b.z + (dz / d) * 0.45);
    },
    distanceBetween: (i1, i2) => { const a = actorOf(i1), b = actorOf(i2); return a && b ? Math.hypot(a.x - b.x, a.z - b.z) : Infinity; },
    setRemoteState, poseCodeOf, setBuildVisuals, highlight, showGhost, cellAt, pickAny,
    getPlacements: () => placements.map((p) => ({ ...p })),
    itemBox: (idx) => items[idx]?.box.clone() || null,
    setPaused: (v) => { paused = !!v; if (!paused) { last = performance.now(); dirty = true; } },
    doorSpawn: () => { const c = NAV.nearestFree(grid, Math.floor(cols / 2), rows - 1) || { gx: Math.floor(cols / 2), gy: rows - 1 }; return NAV.centerOf(c.gx, c.gy); },
    destroy: ({ purge = false } = {}) => {
      alive = false;
      cancelAnimationFrame(raf);
      clearInterval(clock);
      outdoor.dispose();
      ro.disconnect();
      unbind();
      disposeMerged(floorMesh);
      for (const k of Object.keys(walls)) disposeMerged(walls[k]);
      clearAnims(); disposeMerged(furnMerged);
      for (const ch of chars.values()) ch.dispose();
      chars.clear(); actors.clear(); seats.clear();
      for (const o of overlays.children.slice()) disposeOverlay(o);
      for (const o of [gridLines, selBox, ghost]) if (o) o.traverse((c) => { c.geometry?.dispose(); c.material?.dispose(); });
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
