// js/views/room_engine.js — 🏡 4D/5D Cozy 360° Room Engine (My Room Phase 3)
//   · ห้องใหญ่ 24×16 ช่อง · Zoom In/Out (0.55×–2.2×) · หมุนมุมกล้อง 360° · โหมดเอียง 5D Diorama Perspective
//   · เดิน 60fps: PC (WASD/Arrows/คลิกพื้น) + มือถือ/Tablet (Virtual Joystick/แตะพื้น/Pinch Zoom)
//   · 4D Atmosphere: ลำแสงแดดตามเวลาจริง + ฝุ่นละอองวิบวับ + เสียงฝีเท้าตามชนิดพื้น (Web Audio)
import { drawFloor, drawWall, drawWindow, drawFurniture } from '../core/room_art.js';
import { drawRoomCharacter } from './room_avatar.js';

const TILE = 44;
const WALL_H = 92;

// ── Web Audio 4D Footstep SFX (ไม่ต้องโหลดไฟล์เสียงภายนอก) ──
let audioCtx = null;
function playFootstep(stepType = 'wood') {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = stepType === 'tile' ? 'triangle' : 'sine';
    const base = stepType === 'tile' ? 320 : stepType === 'rug' ? 120 : 185;
    osc.frequency.setValueAtTime(base + Math.random() * 35, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.055);
    g.gain.setValueAtTime(0.035, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 0.065);
  } catch { /* ignore */ }
}

function playPlacePop(ok = true) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = ok ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(ok ? 420 : 180, now);
    osc.frequency.exponentialRampToValueAtTime(ok ? 660 : 110, now + 0.08);
    g.gain.setValueAtTime(0.05, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 0.1);
  } catch { /* ignore */ }
}

function playDoorKnock() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const now = audioCtx.currentTime;
    // เสียงเคาะประตูไม้ "ก๊อก-ก๊อก-ก๊อก!" 3 จังหวะ
    [0, 0.16, 0.32].forEach((off) => {
      const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195, now + off);
      osc.frequency.exponentialRampToValueAtTime(85, now + off + 0.08);
      g.gain.setValueAtTime(0.14, now + off);
      g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.09);
      osc.connect(g); g.connect(audioCtx.destination);
      osc.start(now + off); osc.stop(now + off + 0.1);
    });
  } catch { /* ignore */ }
}

/** วาดน้องกระต่าย SB 2.5D แบบตั้งตรง (Billboard Upright ไม่ว่าจะหมุนกล้องกี่องศา) */
function drawBunnyChar(c, x, y, nick, opts = {}) {
  const { walk = 0, facing = 1, pose = 'idle', scale = 1, isMe = false } = opts;
  const bob = pose === 'walk' ? Math.abs(Math.sin(walk * 10)) * 5 : Math.sin(performance.now() / 420) * 1.4;
  const s = scale;
  c.save();
  c.translate(x, y);

  // เงาใต้เท้า
  c.fillStyle = 'rgba(0,0,0,.28)';
  c.beginPath(); c.ellipse(0, 2, 13 * s, 5.5 * s, 0, 0, Math.PI * 2); c.fill();

  c.translate(0, -bob);
  c.save();
  c.scale(facing * s, s);

  // ขา + ลำตัวอ้วนกลมน่ารัก
  const legOff = pose === 'walk' ? Math.sin(walk * 10) * 3 : 0;
  c.fillStyle = '#f8fafc';
  c.beginPath(); c.ellipse(-5, -3 + legOff, 4, 4.5, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(5, -3 - legOff, 4, 4.5, 0, 0, Math.PI * 2); c.fill();

  c.fillStyle = '#ffffff';
  c.strokeStyle = '#cbd5e1'; c.lineWidth = 1.4;
  c.beginPath(); c.ellipse(0, -14, 12, 11, 0, 0, Math.PI * 2); c.fill(); c.stroke();

  // ผ้าพันคอเขียวมิ้นต์ SB Interlab
  c.fillStyle = '#14b8a6';
  c.beginPath(); c.ellipse(0, -20, 10.5, 3.8, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#0d9488';
  c.beginPath(); c.moveTo(4, -19); c.lineTo(9, -11); c.lineTo(3, -12); c.closePath(); c.fill();

  // หูกระต่ายคู่
  const earWig = pose === 'walk' ? Math.sin(walk * 10) * 0.08 : 0;
  c.save(); c.translate(-6, -37); c.rotate(-0.15 + earWig);
  c.fillStyle = '#ffffff'; c.strokeStyle = '#cbd5e1';
  c.beginPath(); c.ellipse(0, 0, 4.2, 10, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = '#fda4af';
  c.beginPath(); c.ellipse(0, 0.5, 2, 6.2, 0, 0, Math.PI * 2); c.fill();
  c.restore();

  c.save(); c.translate(6, -37); c.rotate(0.15 - earWig);
  c.fillStyle = '#ffffff'; c.strokeStyle = '#cbd5e1';
  c.beginPath(); c.ellipse(0, 0, 4.2, 10, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = '#fda4af';
  c.beginPath(); c.ellipse(0, 0.5, 2, 6.2, 0, 0, Math.PI * 2); c.fill();
  c.restore();

  // หัว + ตา + แก้มชมพู
  c.fillStyle = '#ffffff'; c.strokeStyle = '#cbd5e1';
  c.beginPath(); c.ellipse(0, -28, 13.5, 11.5, 0, 0, Math.PI * 2); c.fill(); c.stroke();

  c.fillStyle = '#0f172a';
  c.beginPath(); c.arc(-4.6, -28.5, 2.2, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(4.6, -28.5, 2.2, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#fff';
  c.beginPath(); c.arc(-4, -29.2, 0.8, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(5.2, -29.2, 0.8, 0, Math.PI * 2); c.fill();

  c.fillStyle = 'rgba(253, 164, 175, .75)';
  c.beginPath(); c.ellipse(-8.5, -25.5, 2.6, 1.4, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(8.5, -25.5, 2.6, 1.4, 0, 0, Math.PI * 2); c.fill();

  c.fillStyle = '#fb7185';
  c.beginPath(); c.ellipse(0, -26.5, 1.5, 1, 0, 0, Math.PI * 2); c.fill();
  c.restore();

  // ป้ายชื่อเล่นลอยบนหัว
  if (nick) {
    c.font = '700 11.5px "Noto Sans Thai", system-ui, sans-serif';
    const tw = Math.max(36, c.measureText(nick).width + 14);
    const ty = -54 * s;
    c.fillStyle = isMe ? 'rgba(15, 118, 110, .92)' : 'rgba(15, 23, 42, .82)';
    c.beginPath();
    c.roundRect(-tw / 2, ty - 11, tw, 20, 10);
    c.fill();
    c.strokeStyle = isMe ? 'rgba(253, 224, 71, .8)' : 'rgba(255, 255, 255, .25)';
    c.lineWidth = 1.2;
    c.stroke();
    c.fillStyle = '#fff';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(nick, 0, ty - 0.5);
  }
  c.restore();
}

export function createRoomEngine(canvas, data, callbacks = {}) {
  const ctx = canvas.getContext('2d');
  const room = data.room;
  const cols = Number(room.width || 24);
  const rows = Number(room.height || 16);
  const worldW = cols * TILE;
  const worldH = rows * TILE;
  const catMap = new Map((data.catalog || []).map((x) => [x.code, x]));
  const placements = (data.placements || []).map((p) => ({
    ...p,
    cat: catMap.get(p.item_code) || { grid_w: 1, grid_h: 1, walkable: false, asset_meta: {} },
    lit: true,
  }));

  // สถานะกล้อง 4D/5D 360°
  const cam = {
    zoom: 1.0, targetZoom: 1.0,
    angle: 0, targetAngle: 0,           // 0..360 องศา
    tilt5D: true,                       // true = มุมมองเอียง 5D Diorama · false = 2.5D Top-down
    tiltFactor: 0.78,
    cx: (cols / 2) * TILE,
    cy: (rows / 2) * TILE,
  };

  // ผู้เล่นตัวเอง (เริ่มหน้าประตูทางเข้า)
  const me = {
    x: (cols / 2) * TILE,
    y: (rows - 1.5) * TILE,
    tx: null, ty: null,
    facing: 1,
    pose: 'idle',
    walk: 0,
    stepDist: 0,
    nick: data.me?.nick || data.me?.name || 'Me',
    avatar: { ...(data.my_avatar || { mode: 'bunny', height_scale: 1 }) },
  };

  // ฝุ่นละอองวิบวับในลำแสงแดด 4D
  const motes = Array.from({ length: 26 }, () => ({
    x: Math.random() * worldW,
    y: Math.random() * worldH,
    r: 1.2 + Math.random() * 2.2,
    vy: -6 - Math.random() * 10,
    phase: Math.random() * Math.PI * 2,
  }));

  const myEmp = data.me?.emp_id || '';
  const remotes = new Map(); // emp_id -> { x, y, tx, ty, facing, pose, walk, nick, avatar, micOn, liveGame }
  const bubbles = new Map(); // emp_id -> { text, sticker, until }
  let myMicOn = false;
  let doorFlash = 0;

  const drawBubble = (ctx2, text, until) => {
    if (!text || performance.now() > until) return;
    ctx2.save();
    ctx2.font = '700 12px "Noto Sans Thai", system-ui, sans-serif';
    const show = text.length > 28 ? text.slice(0, 27) + '…' : text;
    const tw = Math.min(200, Math.max(46, ctx2.measureText(show).width + 18));
    const by = -86;
    ctx2.fillStyle = 'rgba(255, 255, 255, .96)';
    ctx2.beginPath(); ctx2.roundRect(-tw / 2, by - 14, tw, 26, 12); ctx2.fill();
    ctx2.strokeStyle = 'rgba(15, 118, 110, .45)'; ctx2.lineWidth = 1.5; ctx2.stroke();
    ctx2.fillStyle = '#0f172a'; ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
    ctx2.fillText(show, 0, by - 1);
    ctx2.restore();
  };

  const drawGameTag = (ctx2, lg) => {
    if (!lg || !['wait', 'live'].includes(lg.status)) return;
    const txt = lg.status === 'live' ? `🎮 กำลังเล่น` : `🎮 ชวนเล่น #${lg.code || ''}`;
    ctx2.save();
    ctx2.font = '700 10.5px "Noto Sans Thai", system-ui, sans-serif';
    const tw = Math.max(66, ctx2.measureText(txt).width + 14);
    const by = -72;
    ctx2.fillStyle = lg.status === 'live' ? 'rgba(220, 38, 38, .92)' : 'rgba(245, 158, 11, .94)';
    ctx2.beginPath(); ctx2.roundRect(-tw / 2, by - 9, tw, 18, 9); ctx2.fill();
    ctx2.fillStyle = '#fff'; ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
    ctx2.fillText(txt, 0, by);
    ctx2.restore();
  };

  const keys = new Set();
  const joy = { x: 0, y: 0 };
  let alive = true, raf = 0, lastT = performance.now();
  let paused = false; // #0272: หยุดวาดระหว่างเปิดหน้าต่าง 3D
  let lastNearId = null;

  // ── สถานะโหมดตกแต่งห้อง (Build Mode · Phase 4) ──
  let buildMode = false;
  let selectedId = null;
  let placingCode = null;
  let hoverTile = null;
  let nextTempId = -1;

  const dimsOf = (cat, rot) => ({
    gw: rot % 2 === 1 ? cat.grid_h : cat.grid_w,
    gh: rot % 2 === 1 ? cat.grid_w : cat.grid_h,
  });

  const canPlaceAt = (cat, gx, gy, rot, ignoreId = null) => {
    const { gw, gh } = dimsOf(cat, rot);
    if (gx < 0 || gy < 0 || gx + gw > cols || gy + gh > rows) return false;
    // ห้ามวางของตันขวางหน้าประตูทางเข้า
    if (!cat.walkable && gy + gh >= rows && gx < cols / 2 + 1 && gx + gw > cols / 2 - 1) return false;
    if (cat.walkable) return true;
    for (const p of placements) {
      if (p.id === ignoreId || p.cat.walkable || p.cat.wall_only) continue;
      const d = dimsOf(p.cat, p.rot);
      if (gx < p.gx + d.gw && gx + gw > p.gx && gy < p.gy + d.gh && gy + gh > p.gy) return false;
    }
    return true;
  };

  const hitPlacementAt = (wx, wy) => {
    for (let i = placements.length - 1; i >= 0; i--) {
      const p = placements[i];
      const d = dimsOf(p.cat, p.rot);
      const x0 = p.gx * TILE, y0 = p.gy * TILE;
      if (wx >= x0 && wx <= x0 + d.gw * TILE && wy >= y0 && wy <= y0 + d.gh * TILE) return p;
    }
    return null;
  };

  const handleBuildTap = (wx, wy) => {
    const gx = Math.floor(wx / TILE), gy = Math.floor(wy / TILE);
    if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) return;
    if (placingCode) {
      const cat = catMap.get(placingCode);
      if (!cat) return;
      if (!canPlaceAt(cat, gx, gy, 0)) { playPlacePop(false); callbacks.onBuildWarn?.('cannot_place'); return; }
      const np = { id: nextTempId--, item_code: placingCode, gx, gy, rot: 0, z_layer: cat.walkable ? 0 : 1, state: {}, cat, lit: true };
      placements.push(np);
      selectedId = np.id;
      placingCode = null;
      playPlacePop(true);
      callbacks.onBuildChange?.(np);
      return;
    }
    const hit = hitPlacementAt(wx, wy);
    if (hit) {
      selectedId = hit.id;
      playPlacePop(true);
      callbacks.onBuildChange?.(hit);
      return;
    }
    if (selectedId !== null) {
      const sel = placements.find((x) => x.id === selectedId);
      if (sel && canPlaceAt(sel.cat, gx, gy, sel.rot, sel.id)) {
        sel.gx = gx; sel.gy = gy;
        playPlacePop(true);
        callbacks.onBuildChange?.(sel);
      } else {
        playPlacePop(false);
        callbacks.onBuildWarn?.('cannot_place');
      }
    }
  };

  const floorItem = () => catMap.get(room.floor_code) || { asset_meta: { style: 'wood_warm', step: 'wood' } };
  const wallItem = () => catMap.get(room.wall_code) || { asset_meta: { style: 'panel' } };
  const winItem = () => catMap.get(room.window_code) || { asset_meta: { style: 'classic' } };

  const blockedAt = (px, py) => {
    const pad = 12;
    if (px < pad || py < pad || px > worldW - pad || py > worldH - pad) return true;
    for (const p of placements) {
      if (p.cat.walkable || p.cat.wall_only) continue;
      const gw = (p.rot % 2 === 1 ? p.cat.grid_h : p.cat.grid_w) * TILE;
      const gh = (p.rot % 2 === 1 ? p.cat.grid_w : p.cat.grid_h) * TILE;
      const rx = p.gx * TILE + 5, ry = p.gy * TILE + 6;
      if (px > rx && px < rx + gw - 10 && py > ry && py < ry + gh - 6) return true;
    }
    return false;
  };

  const findNearbyInteract = () => {
    let best = null, bestD = 78;
    for (const p of placements) {
      if (!p.cat.interact) continue;
      const gw = (p.rot % 2 === 1 ? p.cat.grid_h : p.cat.grid_w) * TILE;
      const gh = (p.rot % 2 === 1 ? p.cat.grid_w : p.cat.grid_h) * TILE;
      const cx = p.gx * TILE + gw / 2, cy = p.gy * TILE + gh / 2;
      const d = Math.hypot(me.x - cx, me.y - cy);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  };

  // แปลงพิกัดหน้าจอ (click/tap) → พิกัดในโลก (รองรับทั้ง Zoom + หมุน 360° + 5D Tilt!)
  const screenToWorld = (sx, sy) => {
    const rect = canvas.getBoundingClientRect();
    const vx = sx - rect.left - rect.width / 2;
    const vy = (sy - rect.top - rect.height / 2) / cam.tiltFactor;
    const rad = (-cam.angle * Math.PI) / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const rx = (vx * cos - vy * sin) / cam.zoom;
    const ry = (vx * sin + vy * cos) / cam.zoom;
    return { x: rx + cam.cx, y: ry + cam.cy };
  };

  // ── Input: Keyboard ──
  const onKeyDown = (e) => {
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      keys.add(k); me.tx = null; me.ty = null;
    } else if (k === 'q') setAngle(cam.targetAngle - 45);
    else if (k === 'e') setAngle(cam.targetAngle + 45);
    else if (k === '=' || k === '+') setZoom(cam.targetZoom + 0.18);
    else if (k === '-') setZoom(cam.targetZoom - 0.18);
  };
  const onKeyUp = (e) => keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // ── Input: Mouse Wheel Zoom + Right-Drag 360° Rotate + Click-to-Walk ──
  let rotDrag = false, rotStartX = 0, rotStartAng = 0;
  let pinchDist = 0, pinchZoom = 1, pinchAng = 0, pinchStartCamAng = 0;

  const onWheel = (e) => {
    e.preventDefault();
    setZoom(cam.targetZoom + (e.deltaY < 0 ? 0.14 : -0.14));
  };
  const onMouseDown = (e) => {
    if (e.button === 2 || e.shiftKey) {
      rotDrag = true; rotStartX = e.clientX; rotStartAng = cam.targetAngle;
      canvas.style.cursor = 'grabbing';
      return;
    }
    if (e.button === 0) {
      const w = screenToWorld(e.clientX, e.clientY);
      if (buildMode) { handleBuildTap(w.x, w.y); return; }
      if (w.x >= 0 && w.x <= worldW && w.y >= 0 && w.y <= worldH) {
        me.tx = w.x; me.ty = w.y;
      }
    }
  };
  const onMouseMove = (e) => {
    if (rotDrag) {
      setAngle(rotStartAng + (e.clientX - rotStartX) * 0.55);
      return;
    }
    if (buildMode) {
      const w = screenToWorld(e.clientX, e.clientY);
      const gx = Math.floor(w.x / TILE), gy = Math.floor(w.y / TILE);
      hoverTile = (gx >= 0 && gy >= 0 && gx < cols && gy < rows) ? { gx, gy } : null;
    }
  };
  const onMouseUp = () => { if (rotDrag) { rotDrag = false; canvas.style.cursor = ''; } };
  const onCtxMenu = (e) => e.preventDefault();

  // Touch: 1 นิ้วแตะเดิน · 2 นิ้ว Pinch-to-Zoom + Twist หมุน 360°!
  const onTouchStart = (e) => {
    if (e.touches.length === 2) {
      const [a, b] = e.touches;
      pinchDist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
      pinchZoom = cam.targetZoom;
      pinchAng = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX) * (180 / Math.PI);
      pinchStartCamAng = cam.targetAngle;
    } else if (e.touches.length === 1) {
      const t = e.touches[0];
      const w = screenToWorld(t.clientX, t.clientY);
      if (buildMode) { handleBuildTap(w.x, w.y); return; }
      if (w.x >= 0 && w.x <= worldW && w.y >= 0 && w.y <= worldH) {
        me.tx = w.x; me.ty = w.y;
      }
    }
  };
  const onTouchMove = (e) => {
    if (e.touches.length === 2 && pinchDist > 10) {
      e.preventDefault();
      const [a, b] = e.touches;
      const d = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
      setZoom(pinchZoom * (d / pinchDist));
      const ang = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX) * (180 / Math.PI);
      setAngle(pinchStartCamAng + (ang - pinchAng));
    }
  };

  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', onCtxMenu);
  canvas.addEventListener('touchstart', onTouchStart, { passive: true });
  canvas.addEventListener('touchmove', onTouchMove, { passive: false });

  const resize = () => {
    const r = canvas.parentElement?.getBoundingClientRect();
    if (!r) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(320, Math.floor(r.width * dpr));
    canvas.height = Math.max(260, Math.floor(r.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas.parentElement);
  resize();

  function setZoom(z) {
    cam.targetZoom = Math.max(0.55, Math.min(2.2, z));
    callbacks.onCamChange?.({ zoom: cam.targetZoom, angle: ((cam.targetAngle % 360) + 360) % 360, tilt5D: cam.tilt5D });
  }
  function setAngle(deg) {
    cam.targetAngle = deg;
    callbacks.onCamChange?.({ zoom: cam.targetZoom, angle: ((deg % 360) + 360) % 360, tilt5D: cam.tilt5D });
  }
  function toggleTilt5D() {
    cam.tilt5D = !cam.tilt5D;
    callbacks.onCamChange?.({ zoom: cam.targetZoom, angle: ((cam.targetAngle % 360) + 360) % 360, tilt5D: cam.tilt5D });
  }
  function resetCam() {
    cam.targetZoom = 1.0;
    cam.targetAngle = 0;
    cam.tilt5D = true;
    callbacks.onCamChange?.({ zoom: 1.0, angle: 0, tilt5D: true });
  }

  let standPos = null;
  function standUp() {
    if (me.pose !== 'sit' && me.pose !== 'sleep') return;
    if (standPos && !blockedAt(standPos.x, standPos.y)) {
      me.x = standPos.x; me.y = standPos.y;
    } else {
      // หาช่องว่างรอบๆ ตัวถ้าจุดเดิมถูกบัง
      const dirs = [[0, TILE], [0, -TILE], [TILE, 0], [-TILE, 0], [TILE, TILE], [-TILE, TILE]];
      for (const [dx, dy] of dirs) {
        if (!blockedAt(me.x + dx, me.y + dy)) { me.x += dx; me.y += dy; break; }
      }
    }
    standPos = null;
    me.pose = 'idle';
    callbacks.onPoseChange?.('idle');
  }

  function step(dt) {
    // 1) Input vector (หน้าจอ → แปลงตามมุมกล้อง 360° ให้กดขึ้น = เดินขึ้นจอเสมอ!)
    let sx = joy.x, sy = joy.y;
    if (keys.has('w') || keys.has('arrowup')) sy -= 1;
    if (keys.has('s') || keys.has('arrowdown')) sy += 1;
    if (keys.has('a') || keys.has('arrowleft')) sx -= 1;
    if (keys.has('d') || keys.has('arrowright')) sx += 1;

    let vx = 0, vy = 0;
    const speed = 185;
    if (Math.hypot(sx, sy) > 0.08) {
      const len = Math.hypot(sx, sy);
      const nsx = sx / len, nsy = sy / len;
      const rad = (-cam.angle * Math.PI) / 180;
      vx = (nsx * Math.cos(rad) - nsy * Math.sin(rad)) * speed;
      vy = (nsx * Math.sin(rad) + nsy * Math.cos(rad)) * speed;
      if (Math.abs(nsx) > 0.15) me.facing = nsx >= 0 ? 1 : -1;
    } else if (me.tx !== null && me.ty !== null) {
      const dx = me.tx - me.x, dy = me.ty - me.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 6) { me.tx = null; me.ty = null; }
      else {
        vx = (dx / dist) * speed;
        vy = (dy / dist) * speed;
        if (Math.abs(dx) > 4) me.facing = dx >= 0 ? 1 : -1;
      }
    }

    if (vx || vy) {
      if (me.pose === 'sit' || me.pose === 'sleep') standUp();
      const nx = me.x + vx * dt, ny = me.y + vy * dt;
      if (!blockedAt(nx, me.y)) me.x = nx;
      if (!blockedAt(me.x, ny)) me.y = ny;
      me.pose = 'walk';
      me.walk += dt;
      me.stepDist += Math.hypot(vx * dt, vy * dt);
      if (me.stepDist > 38) {
        me.stepDist = 0;
        playFootstep(floorItem().asset_meta?.step || 'wood');
      }
    } else {
      if (me.pose !== 'sit' && me.pose !== 'sleep') me.pose = 'idle';
    }

    // Smooth camera follow + Zoom + 360° Angle + 5D Tilt
    cam.cx += (me.x - cam.cx) * Math.min(1, dt * 6.5);
    cam.cy += (me.y - cam.cy) * Math.min(1, dt * 6.5);
    cam.zoom += (cam.targetZoom - cam.zoom) * Math.min(1, dt * 10);
    cam.angle += (cam.targetAngle - cam.angle) * Math.min(1, dt * 10);
    const tgtTilt = cam.tilt5D ? 0.76 : 1.0;
    cam.tiltFactor += (tgtTilt - cam.tiltFactor) * Math.min(1, dt * 9);

    // Lerp เพื่อนในห้อง (สูงสุด 14 คน) ให้เดินลื่น 60fps
    for (const p of remotes.values()) {
      const dx = p.tx - p.x, dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 2) {
        p.x += dx * Math.min(1, dt * 8);
        p.y += dy * Math.min(1, dt * 8);
        p.pose = 'walk';
        p.walk += dt;
      } else {
        p.pose = 'idle';
      }
    }
    if (doorFlash > 0) doorFlash = Math.max(0, doorFlash - dt);

    const near = findNearbyInteract();
    const nid = near?.id || null;
    if (nid !== lastNearId) {
      lastNearId = nid;
      callbacks.onNearbyChange?.(near);
    }
  }

  function render() {
    const r = canvas.parentElement?.getBoundingClientRect();
    if (!r) return;
    const W = r.width, H = r.height;
    const hour = new Date().getHours();
    const isNight = hour >= 19 || hour < 6;
    const isSunset = hour >= 16 && hour < 19;

    // พื้นหลังรอบบ้าน 5D Ambient Void
    const bg = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, Math.max(W, H) * 0.75);
    if (isNight) { bg.addColorStop(0, '#1e293b'); bg.addColorStop(1, '#090d16'); }
    else if (isSunset) { bg.addColorStop(0, '#431407'); bg.addColorStop(1, '#1c1917'); }
    else { bg.addColorStop(0, '#1e293b'); bg.addColorStop(1, '#0f172a'); }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(1, cam.tiltFactor);
    ctx.rotate((cam.angle * Math.PI) / 180);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.cx, -cam.cy);

    // ฐานความหนา 5D Diorama Slab ใต้ห้อง
    ctx.fillStyle = '#291a10';
    ctx.beginPath();
    ctx.roundRect(-14, -WALL_H - 10, worldW + 28, worldH + WALL_H + 34, 18);
    ctx.fill();

    // ผนังด้านบน + หน้าต่าง 3 บานสำหรับห้องใหญ่ 24×16
    drawWall(ctx, wallItem().asset_meta, 0, -WALL_H, worldW, WALL_H);
    const wm = winItem().asset_meta;
    drawWindow(ctx, wm, 4 * TILE, -WALL_H + 16, 2.2 * TILE, 54, hour);
    drawWindow(ctx, wm, 11 * TILE, -WALL_H + 16, 2.2 * TILE, 54, hour);
    drawWindow(ctx, wm, 18 * TILE, -WALL_H + 16, 2.2 * TILE, 54, hour);

    // พื้นห้อง 24×16
    drawFloor(ctx, floorItem().asset_meta, 0, 0, cols, rows, TILE);

    // เส้นตาราง Grid เมื่อเปิดโหมดตกแต่งห้อง (Build Mode)
    if (buildMode) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, .22)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= cols; gx++) { ctx.beginPath(); ctx.moveTo(gx * TILE, 0); ctx.lineTo(gx * TILE, worldH); ctx.stroke(); }
      for (let gy = 0; gy <= rows; gy++) { ctx.beginPath(); ctx.moveTo(0, gy * TILE); ctx.lineTo(worldW, gy * TILE); ctx.stroke(); }
      ctx.restore();
    }

    // ประตูทางเข้า (กลางผนังด้านล่าง · สว่างวาบเมื่อเพื่อนเคาะประตูเดินเข้ามา!)
    const doorX = (cols / 2 - 1) * TILE;
    ctx.fillStyle = doorFlash > 0 ? '#f59e0b' : '#78350f';
    ctx.fillRect(doorX, worldH - 6, TILE * 2, 12);
    ctx.fillStyle = doorFlash > 0 ? '#fef08a' : '#fde68a';
    ctx.fillRect(doorX + 6, worldH - 3, TILE * 2 - 12, 5);

    // กรอบขอบห้องไม้ Stardew
    ctx.strokeStyle = '#5c3317';
    ctx.lineWidth = 6;
    ctx.strokeRect(-3, -WALL_H - 3, worldW + 6, worldH + WALL_H + 6);

    // พรม (z_layer = 0)
    for (const p of placements) {
      if (p.z_layer !== 0) continue;
      const gw = (p.rot % 2 === 1 ? p.cat.grid_h : p.cat.grid_w) * TILE;
      const gh = (p.rot % 2 === 1 ? p.cat.grid_w : p.cat.grid_h) * TILE;
      drawFurniture(ctx, p.cat, p.gx * TILE, p.gy * TILE, gw, gh, p.rot, { lit: p.lit });
    }

    // จุดเป้าหมายตอนแตะ/คลิกเดิน
    if (me.tx !== null && me.ty !== null) {
      ctx.strokeStyle = 'rgba(20, 184, 166, .85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(me.tx, me.ty, 9 + Math.sin(performance.now() / 160) * 3, 0, Math.PI * 2); ctx.stroke();
    }

    // Y-Depth Sorting: เฟอร์นิเจอร์ (z_layer = 1) + ตัวละคร
    const drawList = [];
    for (const p of placements) {
      if (p.z_layer === 0) continue;
      const gw = (p.rot % 2 === 1 ? p.cat.grid_h : p.cat.grid_w) * TILE;
      const gh = (p.rot % 2 === 1 ? p.cat.grid_w : p.cat.grid_h) * TILE;
      drawList.push({ sortY: p.gy * TILE + gh, fn: () => drawFurniture(ctx, p.cat, p.gx * TILE, p.gy * TILE, gw, gh, p.rot, { lit: p.lit }) });
    }
    // ตัวละครตัวเอง (Billboard Upright)
    drawList.push({
      sortY: me.y,
      fn: () => {
        ctx.save();
        ctx.translate(me.x, me.y);
        ctx.rotate((-cam.angle * Math.PI) / 180);
        ctx.scale(1, 1 / cam.tiltFactor);
        drawRoomCharacter(ctx, 0, 0, me.nick, me.avatar, { walk: me.walk, facing: me.facing, pose: me.pose, isMe: true, micOn: myMicOn });
        const b = bubbles.get(myEmp);
        if (b) drawBubble(ctx, b.text, b.until);
        ctx.restore();
      },
    });
    // เพื่อนร่วมห้อง (สูงสุด 14 คน Real-time Lerp 60fps)
    for (const [eid, p] of remotes.entries()) {
      drawList.push({
        sortY: p.y,
        fn: () => {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate((-cam.angle * Math.PI) / 180);
          ctx.scale(1, 1 / cam.tiltFactor);
          drawRoomCharacter(ctx, 0, 0, p.nick, p.avatar, { walk: p.walk, facing: p.facing, pose: p.pose, isMe: false, micOn: p.micOn });
          if (p.liveGame) drawGameTag(ctx, p.liveGame);
          const b = bubbles.get(eid);
          if (b) drawBubble(ctx, b.text, b.until);
          ctx.restore();
        },
      });
    }
    drawList.sort((a, b) => a.sortY - b.sortY);
    for (const d of drawList) d.fn();

    // Build Mode Overlay: กรอบสีทองรอบชิ้นที่เลือก + Ghost Preview สีเขียว/แดง
    if (buildMode) {
      if (selectedId !== null) {
        const sel = placements.find((x) => x.id === selectedId);
        if (sel) {
          const d = dimsOf(sel.cat, sel.rot);
          ctx.save();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 3;
          ctx.fillStyle = 'rgba(253, 224, 71, .16)';
          ctx.fillRect(sel.gx * TILE, sel.gy * TILE, d.gw * TILE, d.gh * TILE);
          ctx.strokeRect(sel.gx * TILE + 1.5, sel.gy * TILE + 1.5, d.gw * TILE - 3, d.gh * TILE - 3);
          ctx.restore();
        }
      }
      if (hoverTile && (placingCode || selectedId !== null)) {
        const sel = selectedId !== null ? placements.find((x) => x.id === selectedId) : null;
        const cat = placingCode ? catMap.get(placingCode) : sel?.cat;
        const rot = placingCode ? 0 : (sel?.rot || 0);
        if (cat) {
          const d = dimsOf(cat, rot);
          const ok = canPlaceAt(cat, hoverTile.gx, hoverTile.gy, rot, placingCode ? null : sel?.id);
          ctx.save();
          ctx.fillStyle = ok ? 'rgba(16, 185, 129, .34)' : 'rgba(239, 68, 68, .38)';
          ctx.strokeStyle = ok ? '#34d399' : '#f87171';
          ctx.lineWidth = 2.5;
          ctx.fillRect(hoverTile.gx * TILE, hoverTile.gy * TILE, d.gw * TILE, d.gh * TILE);
          ctx.strokeRect(hoverTile.gx * TILE + 1, hoverTile.gy * TILE + 1, d.gw * TILE - 2, d.gh * TILE - 2);
          ctx.restore();
        }
      }
    }

    // โทนแสงห้องตามเวลา (เอาหิ่งห้อย/screen blend ออกเพื่อให้ลื่น 60fps ไม่แลค · #0264)
    if (isNight) {
      ctx.fillStyle = 'rgba(15, 23, 42, .28)';
      ctx.fillRect(0, -WALL_H, worldW, worldH + WALL_H);
    } else if (isSunset) {
      ctx.fillStyle = 'rgba(251, 146, 60, .07)';
      ctx.fillRect(0, -WALL_H, worldW, worldH + WALL_H);
    }

    ctx.restore();
  }

  function loop(now) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (!paused) { step(dt); render(); }
    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);

  return {
    setZoom, setAngle, toggleTilt5D, resetCam,
    setPaused: (v) => { paused = !!v; keys.clear(); joy.x = 0; joy.y = 0; },
    getCam: () => ({ zoom: cam.targetZoom, angle: ((cam.targetAngle % 360) + 360) % 360, tilt5D: cam.tilt5D }),
    setJoy: (x, y) => { joy.x = x; joy.y = y; if (Math.hypot(x, y) > 0.1) { me.tx = null; me.ty = null; } },
    togglePlacementLit: (id) => { const p = placements.find((x) => x.id === id); if (p) { p.lit = !p.lit; playPlacePop(true); } },
    useFurniture: (p) => {
      if (!p) return;
      if (me.pose === 'sit' || me.pose === 'sleep') { standUp(); playPlacePop(true); return; }
      standPos = { x: me.x, y: me.y };
      const d = dimsOf(p.cat, p.rot);
      const cx = (p.gx + d.gw / 2) * TILE;
      const cy = (p.gy + d.gh / 2) * TILE + 4;
      me.x = cx; me.y = cy; me.tx = null; me.ty = null;
      me.pose = p.cat.interact === 'bed' ? 'sleep' : 'sit';
      callbacks.onPoseChange?.(me.pose);
      playPlacePop(true);
    },
    standUp,
    isSeated: () => me.pose === 'sit' || me.pose === 'sleep',
    setMyAvatar: (av) => { me.avatar = { ...me.avatar, ...(av || {}) }; playPlacePop(true); },
    // ── Real-time 15-Player Sync APIs (Phase 6) ──
    getMePos: () => ({ x: Math.round(me.x * 10) / 10, y: Math.round(me.y * 10) / 10, facing: me.facing, pose: me.pose }),
    setMyMic: (on) => { myMicOn = !!on; },
    triggerDoorKnock: () => { doorFlash = 1.6; playDoorKnock(); },
    pushBubble: (empId, text) => { bubbles.set(empId, { text, until: performance.now() + 5500 }); },
    setRemotePlayers: (list) => {
      const seen = new Set();
      for (const p of list || []) {
        if (!p.emp_id || p.emp_id === myEmp) continue;
        seen.add(p.emp_id);
        const ex = remotes.get(p.emp_id);
        if (ex) {
          ex.tx = Number(p.x ?? ex.tx); ex.ty = Number(p.y ?? ex.ty);
          ex.facing = Number(p.facing || 1); ex.nick = p.nick || ex.nick;
          ex.avatar = p.avatar || ex.avatar; ex.micOn = !!p.mic_on;
          ex.liveGame = p.live_game || null;
        } else {
          // เพื่อนเพิ่งเดินเข้าจากหน้าประตู!
          remotes.set(p.emp_id, {
            x: (cols / 2) * TILE, y: (rows - 0.8) * TILE,
            tx: Number(p.x ?? (cols / 2) * TILE), ty: Number(p.y ?? (rows - 1.5) * TILE),
            facing: Number(p.facing || 1), pose: 'walk', walk: 0,
            nick: p.nick || p.emp_id, avatar: p.avatar || { mode: 'bunny', height_scale: 1 },
            micOn: !!p.mic_on, liveGame: p.live_game || null,
          });
        }
      }
      for (const k of [...remotes.keys()]) if (!seen.has(k)) remotes.delete(k);
    },
    // ── Build Mode APIs (Phase 4) ──
    setBuildMode: (on) => {
      buildMode = !!on;
      if (!buildMode) { selectedId = null; placingCode = null; hoverTile = null; }
      callbacks.onBuildChange?.(null);
    },
    setPlacingCode: (code) => { placingCode = code || null; if (placingCode) selectedId = null; callbacks.onBuildChange?.(null); },
    getSelected: () => placements.find((x) => x.id === selectedId) || null,
    clearSelection: () => { selectedId = null; placingCode = null; callbacks.onBuildChange?.(null); },
    rotateSelected: () => {
      const sel = placements.find((x) => x.id === selectedId);
      if (!sel || !sel.cat.rotatable) return false;
      const nextRot = (sel.rot + 1) & 3;
      if (!canPlaceAt(sel.cat, sel.gx, sel.gy, nextRot, sel.id)) { playPlacePop(false); return false; }
      sel.rot = nextRot;
      playPlacePop(true);
      callbacks.onBuildChange?.(sel);
      return true;
    },
    storeSelected: () => {
      const idx = placements.findIndex((x) => x.id === selectedId);
      if (idx < 0) return 'none';
      if (placements[idx].cat.protected) { playPlacePop(false); return 'protected'; }
      placements.splice(idx, 1);
      selectedId = null;
      playPlacePop(true);
      callbacks.onBuildChange?.(null);
      return 'ok';
    },
    setRoomStyle: (patch) => {
      if (patch.floor_code) room.floor_code = patch.floor_code;
      if (patch.wall_code) room.wall_code = patch.wall_code;
      if (patch.window_code) room.window_code = patch.window_code;
      if (patch.room_name !== undefined) room.room_name = patch.room_name;
      if (patch.privacy !== undefined) room.privacy = patch.privacy;
      playPlacePop(true);
    },
    getLayoutSnapshot: () => ({
      floor_code: room.floor_code,
      wall_code: room.wall_code,
      window_code: room.window_code,
      room_name: room.room_name,
      privacy: room.privacy,
      placements: placements.map((p) => ({ item_code: p.item_code, gx: p.gx, gy: p.gy, rot: p.rot, z_layer: p.z_layer, state: p.state || {} })),
    }),
    restoreLayoutSnapshot: (snap) => {
      if (!snap) return;
      room.floor_code = snap.floor_code;
      room.wall_code = snap.wall_code;
      room.window_code = snap.window_code;
      room.room_name = snap.room_name;
      room.privacy = snap.privacy;
      placements.length = 0;
      snap.placements.forEach((p, idx) => {
        placements.push({ ...p, id: idx + 1, cat: catMap.get(p.item_code) || { grid_w: 1, grid_h: 1, walkable: false, asset_meta: {} }, lit: true });
      });
      selectedId = null; placingCode = null;
      callbacks.onBuildChange?.(null);
    },
    getPlacedCounts: () => {
      const map = new Map();
      for (const p of placements) map.set(p.item_code, (map.get(p.item_code) || 0) + 1);
      return map;
    },
    destroy: () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('mousedown', onMouseDown);
      canvas.removeEventListener('contextmenu', onCtxMenu);
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
    },
  };
}
