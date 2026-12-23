// js/core/room3d_sky.js — 🌅 ช่วงเวลา + วิวนอกบ้าน ของ My Room 3D (#0288 · คิว E1)
//   เช้า · กลางวัน · เย็น · กลางคืน — ตามนาฬิกาเครื่อง (ไล่สีนุ่ม ๆ) หรือเลือกเองในเมนูตั้งค่า
//   นอกบ้าน: ท้องฟ้าไล่สี · พื้นหญ้า · ต้นไม้/พุ่มไม้รอบบ้าน · พระอาทิตย์/พระจันทร์ · ดาว · เมฆลอย · หิ่งห้อยกลางคืน
//   ไม่หน่วง: ของนิ่งรวม mesh ตามวัสดุ (~10 draw call) · ดาว/หิ่งห้อยเป็น Points 1 ชิ้น · เปลี่ยนช่วงเวลา = เปลี่ยนแค่สี ไม่สร้างใหม่
import { THREE, mergeByMaterial } from './room3d_assets.js';

/** ค่าสีของแต่ละช่วง (h = ชั่วโมงที่เป็นตัวแทน) */
const KEYS = {
  night: { top: '#070b1f', hor: '#1e2a4a', ground: '#1d3527', tree: '#163a2a', trunk: '#3b2a1e', sun: '#a5b4fc', sunI: 0.55, hemi: '#9fb0d6', hemiI: 1.05, gnd: '#3b4a6b', stars: 1, cloud: '#334155', cloudO: 0.35, fire: 1, orb: '#e2e8f0' },
  dawn:  { top: '#8ec5ff', hor: '#fdba8c', ground: '#86a85a', tree: '#4d7c3a', trunk: '#6b4a2b', sun: '#ffd9a8', sunI: 1.25, hemi: '#ffe8d6', hemiI: 1.3, gnd: '#a08870', stars: 0, cloud: '#ffe4e6', cloudO: 0.9, fire: 0, orb: '#fde68a' },
  day:   { top: '#38a8f5', hor: '#dff3ff', ground: '#7cb342', tree: '#3f8a3a', trunk: '#7a5230', sun: '#ffffff', sunI: 1.7, hemi: '#ffffff', hemiI: 1.45, gnd: '#8899aa', stars: 0, cloud: '#ffffff', cloudO: 0.95, fire: 0, orb: '#fff7c2' },
  dusk:  { top: '#5b3fa8', hor: '#fb923c', ground: '#62783a', tree: '#36602e', trunk: '#5a3a22', sun: '#ffb37a', sunI: 1.1, hemi: '#ffd2b8', hemiI: 1.2, gnd: '#7a6a8a', stars: 0.3, cloud: '#fda4af', cloudO: 0.85, fire: 0.3, orb: '#fb923c' },
};
export const SKY_PHASES = ['dawn', 'day', 'dusk', 'night'];
// ไทม์ไลน์ตามชั่วโมง (ไล่ระหว่างจุด)
const LINE = [[0, 'night'], [5, 'night'], [6.5, 'dawn'], [9, 'day'], [16, 'day'], [18, 'dusk'], [19.5, 'night'], [24, 'night']];

const _a = new THREE.Color(), _b = new THREE.Color();
function mixHex(h1, h2, t, out) { _a.set(h1); _b.set(h2); return out.copy(_a).lerp(_b, t); }
function blend(k1, k2, t) {
  const o = {};
  for (const k of Object.keys(k1)) o[k] = typeof k1[k] === 'number' ? k1[k] + (k2[k] - k1[k]) * t : mixHex(k1[k], k2[k], t, new THREE.Color());
  return o;
}
/** ค่าที่ชั่วโมง h (0–24) หรือช่วงที่เลือกเอง */
export function skyParams(phaseOrHour) {
  if (typeof phaseOrHour === 'string' && KEYS[phaseOrHour]) return blend(KEYS[phaseOrHour], KEYS[phaseOrHour], 0);
  const h = ((Number(phaseOrHour) % 24) + 24) % 24;
  for (let i = 0; i < LINE.length - 1; i++) {
    const [h1, p1] = LINE[i], [h2, p2] = LINE[i + 1];
    if (h >= h1 && h <= h2) return blend(KEYS[p1], KEYS[p2], h2 === h1 ? 0 : (h - h1) / (h2 - h1));
  }
  return blend(KEYS.night, KEYS.night, 0);
}
/** ชื่อช่วงเวลาปัจจุบัน (ใช้แสดงผล) */
export function phaseOfHour(h) { return h >= 19.5 || h < 5.5 ? 'night' : h < 9 ? 'dawn' : h < 16.5 ? 'day' : 'dusk'; }
/** มุมดวงอาทิตย์/จันทร์บนฟ้า (0 = ขอบฟ้าตะวันออก · π = ตะวันตก) */
function orbAngle(h) {
  if (h >= 6 && h <= 18) return ((h - 6) / 12) * Math.PI;
  const n = h > 18 ? h - 18 : h + 6; return (n / 12) * Math.PI; // พระจันทร์
}

/**
 * สร้างฉากนอกบ้านรอบห้องขนาด RW×RD (หน่วยเดียวกับเอนจิน)
 * @returns {{ group, apply(p, h), tick(dt), setDetail(level), dispose }}
 */
export function createOutdoor(RW, RD) {
  const group = new THREE.Group(); group.name = 'outdoor';
  const cx = RW / 2, cz = RD / 2, R = Math.max(RW, RD) * 0.5 + 18;
  const own = [];
  const lam = (hex) => { const m = new THREE.MeshLambertMaterial({ color: new THREE.Color(hex), flatShading: true }); own.push(m); return m; };
  const bas = (hex, o = {}) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex), ...o }); own.push(m); return m; };

  // ท้องฟ้า (โดมไล่สีด้วยสีจุดยอด)
  const skyGeo = new THREE.SphereGeometry(R * 2.2, 24, 12);
  const skyCol = new Float32Array(skyGeo.attributes.position.count * 3);
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyCol, 3));
  const sky = new THREE.Mesh(skyGeo, bas('#ffffff', { side: THREE.BackSide, vertexColors: true, depthWrite: false, fog: false }));
  sky.position.set(cx, 0, cz); sky.renderOrder = -10;
  group.add(sky);

  // พื้นหญ้า (วงกว้าง) — ใต้ห้องพอดี ไม่ทับพื้นบ้าน
  const groundMat = lam('#7cb342');
  const ground = new THREE.Mesh(new THREE.CircleGeometry(R * 2, 40), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.position.set(cx, -0.07, cz);
  group.add(ground);

  // ต้นไม้/พุ่มไม้รอบบ้าน (รวม mesh)
  const treeMat = lam('#3f8a3a'), trunkMat = lam('#7a5230'), bushMat = lam('#4d8a3a'), pathMat = lam('#d6c7a8'), fenceMat = lam('#f1e7d6');
  const deco = new THREE.Group();
  const cone = new THREE.ConeGeometry(0.5, 1, 7), cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 6), ico = new THREE.IcosahedronGeometry(0.5, 0), box = new THREE.BoxGeometry(1, 1, 1);
  const put = (g, m, x, y, z, sx, sy, sz, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.y = ry; deco.add(o); };
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const margin = 2.2;
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2, d = 1 + rnd() * 0.9;
    const x = cx + Math.cos(a) * (RW / 2 + margin) * d * 1.15, z = cz + Math.sin(a) * (RD / 2 + margin) * d * 1.15;
    if (Math.abs(x - cx) < RW / 2 + 1.2 && Math.abs(z - cz) < RD / 2 + 1.2) continue;
    const s = 0.8 + rnd() * 1.1;
    if (rnd() < 0.62) { put(cyl, trunkMat, x, 0.35 * s, z, 0.16 * s, 0.7 * s, 0.16 * s); put(cone, treeMat, x, 1.05 * s, z, 1.0 * s, 1.3 * s, 1.0 * s, rnd() * 3); put(cone, treeMat, x, 1.55 * s, z, 0.75 * s, 1.0 * s, 0.75 * s, rnd() * 3); }
    else put(ico, bushMat, x, 0.25 * s, z, 0.9 * s, 0.55 * s, 0.9 * s, rnd() * 3);
  }
  // ทางเดินหน้าประตู + รั้วเตี้ย
  put(box, pathMat, cx, -0.055, RD + 2.2, 1.1, 0.02, 4.4);
  for (let x = -1; x <= RW + 1; x += 1.6) for (const z of [-1.4, RD + 1.4]) if (!(z > RD && Math.abs(x - cx) < 1.2)) put(box, fenceMat, x, 0.22, z, 0.08, 0.44, 0.08);
  deco.updateMatrixWorld(true);
  const decoMerged = mergeByMaterial(deco, 'outdoor_deco');
  group.add(decoMerged);

  // พระอาทิตย์ / พระจันทร์
  const orbMat = bas('#fff7c2', { fog: false });
  const orb = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), orbMat);
  orb.scale.setScalar(2.2);
  group.add(orb);

  // ดาว + หิ่งห้อย (Points ชิ้นเดียวต่อชนิด)
  const starPos = [];
  for (let i = 0; i < 260; i++) { const t = rnd() * Math.PI * 2, u = 0.15 + rnd() * 0.8; const r = R * 2; starPos.push(cx + Math.cos(t) * r * Math.cos(u * Math.PI / 2), Math.sin(u * Math.PI / 2) * r * 0.9, cz + Math.sin(t) * r * Math.cos(u * Math.PI / 2)); }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }); own.push(starMat);
  const stars = new THREE.Points(starGeo, starMat);
  group.add(stars);
  const ffN = 40, ffBase = [], ffPos = new Float32Array(ffN * 3);
  for (let i = 0; i < ffN; i++) { const a = rnd() * Math.PI * 2, d = 1.1 + rnd() * 0.8; ffBase.push([cx + Math.cos(a) * (RW / 2 + 2) * d, 0.3 + rnd() * 0.9, cz + Math.sin(a) * (RD / 2 + 2) * d, rnd() * 6]); }
  const ffGeo = new THREE.BufferGeometry(); ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  const ffMat = new THREE.PointsMaterial({ color: 0xd9f99d, size: 4, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false }); own.push(ffMat);
  const flies = new THREE.Points(ffGeo, ffMat);
  group.add(flies);

  // เมฆ (กลุ่มเดียว ลอยช้า ๆ)
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, flatShading: true, depthWrite: false }); own.push(cloudMat);
  const clouds = new THREE.Group();
  const cl = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rnd(), r = R * (0.9 + rnd() * 0.6), y = 9 + rnd() * 6;
    for (let k = 0; k < 3; k++) { const o = new THREE.Mesh(ico, cloudMat); o.position.set(Math.cos(a) * r + (k - 1) * 1.6, y + (k === 1 ? 0.5 : 0), Math.sin(a) * r); o.scale.set(3 + rnd() * 2, 1.6 + rnd(), 2.4 + rnd()); cl.add(o); }
  }
  cl.updateMatrixWorld(true);
  clouds.add(mergeByMaterial(cl, 'clouds'));
  clouds.position.set(cx, 0, cz);
  group.add(clouds);

  let t = 0, detail = 'full', fireOn = 0;
  const topC = new THREE.Color(), horC = new THREE.Color();
  function paintSky() {
    const P = skyGeo.attributes.position, rr = R * 2.2;
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i) / rr; // -1..1
      const k = Math.min(1, Math.max(0, y * 1.6));
      _a.copy(horC).lerp(topC, k);
      skyCol[i * 3] = _a.r; skyCol[i * 3 + 1] = _a.g; skyCol[i * 3 + 2] = _a.b;
    }
    skyGeo.attributes.color.needsUpdate = true;
  }
  return {
    group,
    /** ใส่สีตามค่า p (จาก skyParams) · h = ชั่วโมง (ตำแหน่งดวงอาทิตย์/จันทร์) */
    apply(p, h) {
      topC.copy(p.top); horC.copy(p.hor); paintSky();
      groundMat.color.copy(p.ground); treeMat.color.copy(p.tree); bushMat.color.copy(p.tree).offsetHSL(0, 0, 0.04); trunkMat.color.copy(p.trunk);
      pathMat.color.set('#d6c7a8').lerp(p.ground, 0.25).multiplyScalar(0.55 + 0.45 * Math.min(1, p.sunI / 1.7));
      fenceMat.color.set('#f1e7d6').multiplyScalar(0.5 + 0.5 * Math.min(1, p.sunI / 1.7));
      const a = orbAngle(h);
      orb.position.set(cx + Math.cos(a) * R * 1.6, Math.sin(a) * R * 0.9 + 2, cz - R * 0.9);
      orbMat.color.copy(p.orb);
      starMat.opacity = p.stars; stars.visible = p.stars > 0.02;
      cloudMat.color.copy(p.cloud); cloudMat.opacity = p.cloudO;
      fireOn = p.fire; ffMat.opacity = p.fire * 0.9; flies.visible = p.fire > 0.05 && detail === 'full';
      return { sky: horC.clone() };
    },
    /** ขยับเมฆ/หิ่งห้อย/ดาวกะพริบ — คืน true ถ้าต้องวาดใหม่ */
    tick(dt) {
      if (detail === 'off') return false;
      t += dt;
      clouds.rotation.y = t * 0.004;
      if (flies.visible) {
        for (let i = 0; i < ffN; i++) { const [x, y, z, ph] = ffBase[i]; ffPos[i * 3] = x + Math.sin(t * 0.5 + ph) * 0.6; ffPos[i * 3 + 1] = y + Math.sin(t * 0.9 + ph * 2) * 0.25; ffPos[i * 3 + 2] = z + Math.cos(t * 0.4 + ph) * 0.6; }
        ffGeo.attributes.position.needsUpdate = true;
        ffMat.opacity = fireOn * (0.55 + 0.35 * Math.sin(t * 2.2));
      }
      if (stars.visible) starMat.size = 2 + 0.4 * Math.sin(t * 1.3);
      return true;
    },
    /** 'full' | 'lite' (ไม่มีหิ่งห้อย) | 'off' (ซ่อนนอกบ้าน ใช้พื้นหลังสีเรียบ) */
    setDetail(level) {
      detail = level;
      group.visible = level !== 'off';
      flies.visible = level === 'full' && fireOn > 0.05;
    },
    dispose() {
      group.traverse((o) => { if (o.isMesh || o.isPoints) o.geometry?.dispose?.(); });
      for (const m of own) m.dispose();
      for (const g of [cone, cyl, ico, box]) g.dispose();
    },
  };
}
