// js/core/room3d_preview.js — 🖼️ รูปพรีวิว 3D ของสินค้า My Room (Phase 1 · #0271)
//   ใช้ WebGL context เดียวเรนเดอร์ทีละชิ้นเป็นรูปเล็ก → เก็บแคชเป็น data URL
//   #0283: ของแต่งตัว (ผม/เสื้อ/…/เครื่องสำอาง/ชุดเซ็ต) เรนเดอร์จากตัวละคร 3D ที่ใส่ชิ้นนั้นจริง
//   โหลด three.js เฉพาะตอนต้องใช้ (dynamic import) · เครื่องที่เปิด WebGL ไม่ได้จะคืน null ให้ใช้รูป 2D เดิม
import { modelDefOf } from './room_models.js';

const cache = new Map(); // key -> Promise<string|null>
let ctxP = null;
const jobs = [];   // คิวงานเรนเดอร์ (งานด่วนแทรกหน้า)
let pumping = false;
let idleTimer = 0;
let io = null;
let failed = false;

function keyOf(it, size) {
  return `${it.code}|${size}|${(it.set_items || []).join(',')}|${JSON.stringify(it.asset_meta?.tint || {})}|${it.asset_meta?.m3d || ''}|${it.asset_meta?.c1 || ''}|${it.asset_meta?.c2 || ''}|${it.asset_meta?.frame || ''}`;
}

/** สินค้านี้มีพรีวิว 3D ได้ไหม */
const FASH = new Set(['hair', 'top', 'bottom', 'shoes', 'hat', 'glasses', 'acc', 'back', 'makeup', 'set']);
const HEADCAT = new Set(['hair', 'hat', 'glasses', 'makeup']);
const FIELD_OF = (code) => (/^makeup_/.test(code) ? 'makeup' : (code.match(/^(hair|top|bottom|shoes|hat|glasses|acc|back)_/) || [])[1]);
/** ตัวละครตัวอย่างที่ใส่สินค้าชิ้นนี้ (ใช้ทั้งรูปพรีวิวและลองใส่) */
export function fashionAvatar(it, base = null) {
  const m = it.asset_meta || {};
  const av = base ? JSON.parse(JSON.stringify(base)) : { mode: 'human', gender: m.g === 'female' ? 'female' : 'neutral', hair: 'hair_bob_cute', top: 'top_tee_basic', top_color: '#f8fafc', bottom: 'bottom_jeans', eyes: 'round', mouth: 'smile', extra: {} };
  av.mode = 'human'; av.extra = av.extra || {};
  if (m.g === 'female' && !base) av.gender = 'female';
  const put = (code) => {
    const f = FIELD_OF(code);
    if (!f) return;
    if (f === 'makeup') { av.extra.makeup = code; av.extra.face = { ...(av.extra.face || {}), lashes: true }; return; }
    av[f] = code;
  };
  if (it.category === 'set') (it.set_items || []).forEach(put);
  else put(it.code);
  if (!base && m.col) { if (it.category === 'hair') av.hair_color = m.col; if (it.category === 'top') av.top_color = m.col; if (it.category === 'bottom') av.bottom_color = m.col; }
  if (!base && it.category === 'hair') av.top_color = '#e2e8f0';
  return av;
}

export function has3DPreview(it) {
  if (it && FASH.has(it.category)) return it.category !== 'set' || (Array.isArray(it.set_items) && it.set_items.length > 0);
  const def = modelDefOf(it);
  return !!def && (def.surface || def.proc || def.parts?.length > 0);
}

async function ctx() {
  if (!ctxP) {
    ctxP = (async () => {
      const A = await import('./room3d_assets.js');
      const { THREE } = A;
      const canvas = document.createElement('canvas');
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(1);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.5));
      const sun = new THREE.DirectionalLight(0xffffff, 1.7);
      sun.position.set(4, 8, 6);
      scene.add(sun);
      const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
      return { A, THREE, renderer, scene, cam };
    })();
    ctxP.catch(() => { failed = true; ctxP = null; });
  }
  return ctxP;
}

function scheduleRelease() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(async () => {
    if (!ctxP) return;
    const c = await ctxP.catch(() => null);
    ctxP = null;
    if (!c) return;
    c.renderer.dispose();
    c.renderer.forceContextLoss?.();
  }, 45000);
}

async function renderOne(it, size) {
  const c = await ctx();
  const { A, THREE, renderer, scene, cam } = c;
  const fash = FASH.has(it.category);
  let ch = null;
  const def = fash ? {} : modelDefOf(it);
  let obj;
  if (fash) {
    const C = await import('./room_char3d.js');
    ch = C.createCharacter3D(fashionAvatar(it), { nick: '', fx: false });
    ch.update?.(0.25);
    obj = ch.object3d;
  } else obj = def.surface ? await A.buildSurfacePreview(it) : await A.buildItem3D(it);
  if (!obj) return null;
  renderer.setSize(size, size, false);
  scene.add(obj);
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  let ctr = box.getCenter(new THREE.Vector3());
  const sz = box.getSize(new THREE.Vector3());
  let rad = Math.max(0.12, sz.length() / 2);
  if (fash && it.category === 'hair') { ctr = new THREE.Vector3(0, box.max.y - sz.y * 0.3, 0); rad = sz.y * 0.38; }
  else if (fash && HEADCAT.has(it.category)) { ctr = new THREE.Vector3(0, box.max.y - sz.y * 0.2, 0); rad = sz.y * 0.29; }
  else if (fash && it.category === 'shoes') { ctr = new THREE.Vector3(0, box.min.y + sz.y * 0.16, 0); rad = sz.y * 0.3; }
  else if (fash) rad = sz.y * 0.42;
  const dir = fash ? (it.category === 'back' ? new THREE.Vector3(0.7, 0.25, -1) : new THREE.Vector3(0.45, 0.22, 1)) : def.surface === 'wall' || def.surface === 'window' || def.wall
    ? new THREE.Vector3(0.35, 0.25, 1)
    : new THREE.Vector3(0.9, 0.85, 1.25);
  dir.normalize();
  const dist = rad / Math.sin((cam.fov * Math.PI) / 360) * 1.05;
  cam.position.copy(ctr).addScaledVector(dir, dist);
  cam.near = dist / 50; cam.far = dist * 4;
  cam.updateProjectionMatrix();
  cam.lookAt(ctr);
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL('image/png');
  scene.remove(obj);
  ch?.dispose?.();
  return url;
}

async function pump() {
  if (pumping) return;
  pumping = true;
  clearTimeout(idleTimer);
  while (jobs.length) {
    const j = jobs.shift();
    await new Promise((res) => requestAnimationFrame(res)); // เรนเดอร์ไม่เกิน 1 ชิ้นต่อเฟรม ไม่แย่งหน้าจอ
    try { j.res(await renderOne(j.it, j.size)); } catch { j.res(null); }
  }
  pumping = false;
  scheduleRelease();
}

/** ขอรูปพรีวิว 3D (Promise<dataURL|null>) · urgent = แทรกหน้าคิว (เช่น พรีวิวสดในหน้าแก้ไข) */
export function preview3D(it, size = 96, urgent = false) {
  if (failed || !has3DPreview(it)) return Promise.resolve(null);
  const key = keyOf(it, size);
  let pr = cache.get(key);
  if (!pr) {
    pr = new Promise((res) => { const j = { it, size, res }; if (urgent) jobs.unshift(j); else jobs.push(j); });
    cache.set(key, pr);
    pr.then((u) => { if (!u) cache.delete(key); });
    pump();
  }
  return pr;
}

function load(img, it, size) {
  preview3D(it, size).then((url) => {
    if (url && img.isConnected && img.dataset.p3d === it.code) { img.src = url; img.classList.add('p3d'); }
  });
}

/** เปลี่ยน <img data-p3d="code"> ในกล่องให้เป็นรูป 3D — เรนเดอร์เฉพาะรูปที่กำลังจะเห็นบนจอ (ถ้าไม่สำเร็จจะคงรูปเดิมไว้) */
export function hydrate3DPreviews(root, itemsByCode, size = 96) {
  if (!root) return;
  const imgs = [...root.querySelectorAll('img[data-p3d]')];
  if (!('IntersectionObserver' in window)) { imgs.forEach((img) => { const it = itemsByCode.get(img.dataset.p3d); if (it) load(img, it, size); }); return; }
  if (!io) {
    io = new IntersectionObserver((ents) => {
      for (const e of ents) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        const { it, size: sz } = e.target.__p3d || {};
        if (it) load(e.target, it, sz);
      }
    }, { rootMargin: '240px' });
  }
  for (const img of imgs) {
    const it = itemsByCode.get(img.dataset.p3d);
    if (!it) continue;
    img.__p3d = { it, size };
    io.observe(img);
  }
}
