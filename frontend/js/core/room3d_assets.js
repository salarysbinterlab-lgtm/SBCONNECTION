// js/core/room3d_assets.js — 📦 โหลด/ประกอบ/ย้อมสีโมเดล 3D ของ My Room (Phase 1 · #0271 · #0273 mergeByMaterial + ชิ้น proc)
//   ใช้ร่วมกันทั้งพรีวิวหน้าร้าน หน้าแอดมิน และเอนจินห้อง 3D (Phase 2)
//   • โหลด .glb ครั้งเดียวต่อโมเดล แล้ว clone (ใช้ geometry ร่วมกัน ไม่กินหน่วยความจำซ้ำ)
//   • วัสดุทุกชิ้นเป็น MeshLambertMaterial สีเรียบแบบภาพ 3D-1 · แชร์วัสดุตามคู่ (ชื่อวัสดุ, สี) ลด draw state
//   • ไม่เปิด castShadow บนวัตถุ (ตามที่ตกลง: ไม่เพิ่มเงาบนตัวของ)
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { CELL, MODEL_DIR, SURFACE, FLOOR_PATTERN, WALL_PATTERN, modelDefOf, materialTints } from './room_models.js';

export { THREE };

let manifestP = null;
const gltfCache = new Map(); // name -> Promise<Object3D template>
const matCache = new Map();  // `${name}|${hex}` -> MeshLambertMaterial
const loader = new GLTFLoader();
const QUARTER = Math.PI / 2;

/** manifest.json (ขนาด/จุดต่ำสุดของทุกโมเดล) */
export function loadManifest() {
  if (!manifestP) {
    manifestP = fetch(MODEL_DIR + 'manifest.json', { cache: 'force-cache' })
      .then((r) => { if (!r.ok) throw new Error('manifest ' + r.status); return r.json(); })
      .catch((e) => { manifestP = null; throw e; });
  }
  return manifestP;
}

function lambert(name, hex) {
  const key = name + '|' + hex;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color: new THREE.Color(hex) });
    m.name = name;
    matCache.set(key, m);
  }
  return m;
}

/** โหลดโมเดลต้นแบบ (แปลงวัสดุ unlit ของ Kenney → Lambert ครั้งเดียว) */
export function loadModel(name) {
  let pr = gltfCache.get(name);
  if (!pr) {
    pr = loader.loadAsync(MODEL_DIR + name + '.glb').then((g) => {
      const root = g.scene;
      root.traverse((o) => {
        if (!o.isMesh) return;
        const old = o.material;
        const nm = old.name || '_defaultMat';
        o.material = lambert(nm, '#' + old.color.getHexString());
        o.userData.mat = nm;
        o.castShadow = false;
        o.receiveShadow = false;
        old.map?.dispose?.();
        old.dispose();
      });
      return root;
    });
    pr.catch(() => gltfCache.delete(name));
    gltfCache.set(name, pr);
  }
  return pr;
}

/** clone โมเดลแล้วย้อมสีตาม { ชื่อวัสดุ: '#hex' } */
async function tintedClone(name, tints) {
  const tpl = await loadModel(name);
  const o = tpl.clone(true);
  o.traverse((m) => {
    if (!m.isMesh) return;
    const hex = tints[m.userData.mat];
    if (hex) m.material = lambert(m.userData.mat, hex);
  });
  return o;
}

/** กล่องขอบเขตของโมเดลหลังหมุน r×90° และสเกล s (คำนวณจาก manifest ไม่ต้องวัดใหม่) */
function rotatedBox(mm, r, s) {
  const [x0, y0, z0] = mm.min, [sx, sy, sz] = mm.size;
  const xs = [x0, x0 + sx], zs = [z0, z0 + sz];
  const c = Math.cos(r * QUARTER), n = Math.sin(r * QUARTER);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const x of xs) for (const z of zs) {
    const rx = x * c + z * n, rz = -x * n + z * c; // หมุนรอบแกน y ตาม three.js
    minX = Math.min(minX, rx); maxX = Math.max(maxX, rx); minZ = Math.min(minZ, rz); maxZ = Math.max(maxZ, rz);
  }
  return { minX: minX * s, maxX: maxX * s, minZ: minZ * s, maxZ: maxZ * s, minY: y0 * s, sizeY: sy * s };
}

/**
 * ประกอบสินค้า 1 ชิ้นเป็น THREE.Group ในพิกัด footprint (x: 0..W, z: 0..D, ด้านหน้า +z)
 * เอนจินห้องนำไปวางที่ตำแหน่งกริดและหมุนรอบจุดกลาง footprint เอง
 * คืน null ถ้าสินค้าไม่มีโมเดล (หรือเป็นชิ้น proc ที่จะทำใน Phase 3)
 */
export async function buildItem3D(item) {
  const def = modelDefOf(item);
  if (!def || def.surface) return null;
  if (def.proc) {
    // ชิ้นที่สร้างด้วยโค้ดชุดเดียวกับตัวละคร (เช่น ตุ๊กตากระต่าย) · โหลดตอนต้องใช้ กัน import วนกัน
    const { buildProcItem } = await import('./room_char3d.js');
    const W = (item.grid_w || def.grid[0]) * CELL, D = (item.grid_h || def.grid[1]) * CELL;
    const g = buildProcItem(def.proc, item, W, D);
    if (g) g.userData = { ...g.userData, code: item.code, def, W, D }; // #0284: คง userData.anims ไว้
    return g;
  }
  if (!def.parts.length) return null;
  const manifest = await loadManifest();
  const tints = materialTints(item);
  const W = (item.grid_w || def.grid[0]) * CELL;
  const D = (item.grid_h || def.grid[1]) * CELL;
  const g = new THREE.Group();
  g.name = item.code || item.asset_meta?.m3d || 'item';
  const objs = await Promise.all(def.parts.map((pt) => tintedClone(pt.m, tints)));
  def.parts.forEach((pt, i) => {
    const mm = manifest.models[pt.m];
    if (!mm) return;
    const o = objs[i];
    o.scale.setScalar(pt.s);
    o.rotation.y = pt.r * QUARTER;
    const b = rotatedBox(mm, pt.r, pt.s);
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    let z = pt.v * D - cz;
    if (pt.back) z = 0.02 - b.minZ;
    else if (pt.front) z = D - 0.02 - b.maxZ;
    o.position.set(pt.u * W - cx, pt.y - b.minY, z);
    o.userData.part = pt.m;
    g.add(o);
  });
  g.userData = { code: item.code, def, W, D };
  return g;
}

/** พรีวิวพื้น/ผนัง/หน้าต่าง (ใช้ในร้าน · เอนจินห้องจะสร้างทั้งห้องเองใน Phase 2) */
export async function buildSurfacePreview(item) {
  const meta = item.asset_meta || {};
  const g = new THREE.Group();
  if (item.category === 'floor') {
    const pat = FLOOR_PATTERN[meta.style] || 'solid';
    const c1 = meta.c1 || '#d4a373', c2 = meta.c2 || c1;
    for (let x = 0; x < 3; x++) for (let z = 0; z < 3; z++) {
      const alt = pat === 'checker' ? (x + z) % 2 : pat === 'plank' ? x % 2 : 0;
      const o = await tintedClone(SURFACE.floor.model, { wood: alt ? c2 : c1 });
      o.position.set(x, 0, z + 1);
      g.add(o);
    }
  } else if (item.category === 'wall') {
    const pat = WALL_PATTERN[meta.style] || 'solid';
    for (let x = 0; x < 2; x++) {
      const paint = pat === 'stripe' && x % 2 ? (meta.c2 || meta.c1) : (meta.c1 || '#f5e6c8');
      const trim = pat === 'panel' ? (meta.c2 || '#d4a373') : (meta.c2 || '#d4a373');
      const o = await tintedClone(SURFACE.wall.model, { _defaultMat: paint, wood: trim });
      o.position.set(x, 0, 0);
      g.add(o);
    }
  } else if (item.category === 'window') {
    const name = SURFACE.window[meta.style] || SURFACE.window.classic;
    const o = await tintedClone(name, { wood: meta.frame || '#8b5a2b', _defaultMat: '#f5e6c8' });
    g.add(o);
  }
  return g;
}

/** รวม mesh ลูกทั้งหมดของ root เป็น 1 mesh ต่อวัสดุ (position + normal + index) */
export function mergeByMaterial(root, name) {
  root.updateMatrixWorld(true);
  const buckets = new Map(); // material -> [{geo, m}]
  root.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const arr = buckets.get(o.material) || [];
    arr.push({ geo: o.geometry, m: o.matrixWorld });
    buckets.set(o.material, arr);
  });
  const out = new THREE.Group();
  out.name = name;
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  for (const [mat, list] of buckets) {
    let nv = 0, ni = 0;
    for (const { geo } of list) { nv += geo.attributes.position.count; ni += geo.index ? geo.index.count : geo.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let ov = 0, oi = 0;
    for (const { geo, m } of list) {
      const P = geo.attributes.position, N = geo.attributes.normal;
      nm.getNormalMatrix(m);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m);
        pos[(ov + i) * 3] = v.x; pos[(ov + i) * 3 + 1] = v.y; pos[(ov + i) * 3 + 2] = v.z;
        if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[(ov + i) * 3] = v.x; nor[(ov + i) * 3 + 1] = v.y; nor[(ov + i) * 3 + 2] = v.z; }
      }
      if (geo.index) { const I = geo.index.array; for (let i = 0; i < I.length; i++) idx[oi + i] = I[i] + ov; oi += I.length; }
      else { for (let i = 0; i < P.count; i++) idx[oi + i] = ov + i; oi += P.count; }
      ov += P.count;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, mat);
    mesh.matrixAutoUpdate = false;
    out.add(mesh);
  }
  return out;
}

/** คืนหน่วยความจำของ group ที่ไม่ใช้แล้ว (geometry/วัสดุเป็นของกลาง จึงแค่ถอดออกจากฉาก) */
export function releaseItem3D(g) {
  g?.removeFromParent?.();
}

/** ล้างแคชทั้งหมด (เรียกตอนออกจากบ้าน/ปิดร้านนาน ๆ) */
export async function purgeAssets() {
  const tpls = await Promise.allSettled([...gltfCache.values()]);
  for (const t of tpls) if (t.status === 'fulfilled') t.value.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  for (const m of matCache.values()) m.dispose();
  gltfCache.clear();
  matCache.clear();
}
