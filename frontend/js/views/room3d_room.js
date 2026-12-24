// js/views/room3d_room.js — 🏡 ห้อง My Room แบบ 3D เต็มตัว (Phase 5–6 · #0276 · เมนูตั้งค่า #0281)
//   ตัวเชื่อมระหว่าง myroom.js / room_builder.js / room_sync.js กับเอนจิน 3D (room_engine_3d.js)
//   ให้ API ชุดเดียวกับเอนจิน 2.5D เดิมทุกฟังก์ชัน → HUD · ร้าน · 15 คน · แชท/สติ๊กเกอร์ · ไมค์ · เคาะประตู · เกมในบ้าน ใช้ต่อได้ทันที
//   • เล่น: แตะพื้นเดิน · แตะของใช้ · จอย/WASD · ปุ่มโต้ตอบเมื่อเดินใกล้ของ
//   • ตกแต่ง (Phase 5): แตะของเพื่อเลือก (กรอบเหลือง) · แตะพื้นเพื่อย้าย · เงาเขียว/แดงบอกวางได้ไหม · หมุน · เก็บ · ของติดผนังวางได้แถวผนังหลังเท่านั้น
//   • ผู้เล่นอื่น (Phase 6): ตำแหน่ง/ท่า/ที่นั่ง sync ผ่าน api.room_sync เดิม (ไม่ต้องแก้ฐานข้อมูล)
//       x,y = พิกเซลแบบ 2.5D เดิม (TILE 44) · facing = องศา 0–359 · pose = idle | walk | sit@gx,gy,i | lie@gx,gy,i | stand@gx,gy,i | use@gx,gy | tv@gx,gy
import { createRoom3D, supportsWebGL, GFX } from './room_engine_3d.js';
import { modelDefOf, CELL } from '../core/room_models.js';
import * as NAV from '../core/room3d_nav.js';

const TILE = 44; // ขนาดช่องของห้อง 2.5D เดิม (ใช้แปลงตำแหน่งที่ส่งผ่าน room_sync ให้เข้ากันกับข้อมูลเดิม)
const toPx = (u) => Math.round((u / CELL) * TILE * 10) / 10;
const toU = (px) => (Number(px) / TILE) * CELL;
const PITCH_TILT = 0.92, PITCH_TOP = 1.3;

export { supportsWebGL, GFX };

function audio() {
  try { const C = window.AudioContext || window.webkitAudioContext; return C ? (audio.ctx = audio.ctx || new C()) : null; } catch { return null; }
}
function tone(freq, dur, type = 'sine', vol = 0.08, delay = 0) {
  const ac = audio(); if (!ac) return;
  try {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch { /* ignore */ }
}
let SFX_ON = true;
const sfxPop = (ok = true) => (!SFX_ON ? null : ok ? (tone(660, 0.08, 'triangle', 0.06), tone(990, 0.1, 'triangle', 0.05, 0.06)) : tone(180, 0.18, 'square', 0.05));
const sfxKnock = () => { if (!SFX_ON) return; tone(120, 0.09, 'square', 0.12); tone(110, 0.09, 'square', 0.12, 0.18); };

/**
 * สร้างห้อง 3D ใน container — คืน Promise<engine API แบบเดียวกับ createRoomEngine (2.5D)>
 * โยน Error('E_NO_WEBGL') ถ้าเครื่องเปิด 3D ไม่ได้
 */
export async function createRoomEngine3D(container, data, callbacks = {}) {
  const room = { ...data.room };
  const catMap = new Map((data.catalog || []).map((x) => [x.code, x]));
  const myEmp = data.me?.emp_id || '';
  let placements = (data.placements || []).map((p) => ({ item_code: p.item_code, gx: p.gx, gy: p.gy, rot: Number(p.rot) & 3, z_layer: p.z_layer ?? 1, state: p.state || {} }));
  let buildMode = false, selected = null, placingCode = null, tilt = true;
  let nearIdx = null, seated = false, myMic = false, bubblesOn = true;
  const remotes = new Map(); // emp_id -> { avKey }
  const pendingAdd = new Set();
  // #0289: สถานะท่าคู่ (id → { phase: approach|play|done, a, b, kind, t0, end })
  const ACT_DUR = { wave: 2600, fistbump: 2400, highfive: 2400, handshake: 2800, hug: 3600, kiss: 3000, dance: 5200, bow: 2800 };
  const actState = new Map();
  let actTimer = 0;
  function stepActions() {
    const now = performance.now();
    let live = 0;
    for (const s of actState.values()) {
      if (s.phase === 'done') continue;
      live++;
      if (s.phase === 'approach') {
        const d = eng.distanceBetween(s.a, s.b);
        if (d === Infinity) { s.phase = 'done'; continue; }
        if (d < 0.8 || now - s.t0 > 4500) {
          s.phase = 'play'; s.end = now + (ACT_DUR[s.kind] || 3000);
          eng.setActorAction(s.a, s.kind, s.b); eng.setActorAction(s.b, s.kind, s.a);
          if (s.mine) callbacks.onActionPlay?.(s.kind, true);
        }
      } else if (s.phase === 'play' && now > s.end) {
        s.phase = 'done';
        eng.setActorAction(s.a, null); eng.setActorAction(s.b, null);
        if (s.mine) callbacks.onActionPlay?.(s.kind, false);
      }
    }
    if (!live) { clearInterval(actTimer); actTimer = 0; }
    if (actState.size > 60) for (const [k, s] of actState) if (s.phase === 'done') { actState.delete(k); if (actState.size <= 40) break; }
  }

  const eng = await createRoom3D(container, { room, catalog: data.catalog || [], placements }, {
    onCamChange: () => callbacks.onCamChange?.(getCam()),
    onTapRaw: (x, y) => { if (!buildMode) return false; buildTap(x, y); return true; },
    onHover: (x, y) => { if (buildMode) buildHover(x, y); },
    onTap: (hit) => {
      if (hit.type === 'person') { callbacks.onPersonTap?.(hit.id, remotes.get(hit.id)?.nick || ''); return; }
      if (hit.type === 'floor') eng.walkTo('me', hit.x, hit.z);
      else if (hit.type === 'item') eng.interact('me', hit.index);
    },
    onActorState: (id, st) => {
      if (id !== 'me') return;
      const s = st.state === 'using' || st.state === 'enter';
      if (s !== seated) { seated = s; callbacks.onPoseChange?.(s ? (st.pose === 'lie' ? 'sleep' : 'sit') : 'idle'); }
    },
    onActorFail: (id, why) => { if (id === 'me') callbacks.onActFail?.(why); },
    onAct: (id, act) => { if (id === 'me') callbacks.onAct?.(act); },
    onGfxChange: (t) => callbacks.onGfxChange?.(t),
    onAutoTier: (t) => callbacks.onAutoTier?.(t),
    onStats: (s) => callbacks.onStats?.(s),
    onContextLost: () => callbacks.onContextLost?.(),
  });

  // ตัวเรา (เข้าจากประตู)
  const sp = eng.doorSpawn();
  await eng.addCharacter('me', data.my_avatar || { mode: 'bunny' }, { x: sp.x, z: sp.z, facing: Math.PI, nick: data.me?.nick || data.me?.name || '', isMe: true });
  eng.setFollow('me');

  // ── ปุ่มโต้ตอบเมื่อเดินใกล้ของ (แบบเดิม) ──
  const nearTimer = setInterval(() => {
    if (buildMode) return;
    const me = eng.getActor('me'); if (!me) return;
    let best = null, bestD = 0.85;
    for (const it of eng.getItems()) {
      if (!it.act) continue;
      const b = eng.itemBox(it.index); if (!b) continue;
      const dx = Math.max(b.min.x - me.x, 0, me.x - b.max.x), dz = Math.max(b.min.z - me.z, 0, me.z - b.max.z);
      const d = Math.hypot(dx, dz);
      if (d < bestD) { bestD = d; best = it.index; }
    }
    if (best !== nearIdx) {
      nearIdx = best;
      callbacks.onNearbyChange?.(best === null ? null : { id: best, cat: catMap.get(placements[best]?.item_code) || {}, act: modelDefOf(catMap.get(placements[best]?.item_code))?.act?.[0] || null });
    }
  }, 220);

  // ── คีย์บอร์ด (ไม่รับตอนพิมพ์แชท) ──
  const held = new Set();
  // #0286 (E3): อ่านตำแหน่งปุ่ม (e.code) แทนตัวอักษร → ใช้ได้แม้คีย์บอร์ดเป็นภาษาไทย (ไ ห ฟ ก) · Shift = วิ่ง
  const MOVE = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ArrowUp: 'arrowup', ArrowDown: 'arrowdown', ArrowLeft: 'arrowleft', ArrowRight: 'arrowright' };
  let running = false;
  const typing = () => { const t = document.activeElement; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); };
  const pushMove = () => {
    const dx = (held.has('d') || held.has('arrowright') ? 1 : 0) - (held.has('a') || held.has('arrowleft') ? 1 : 0);
    const dz = (held.has('s') || held.has('arrowdown') ? 1 : 0) - (held.has('w') || held.has('arrowup') ? 1 : 0);
    eng.moveInput('me', dx, dz, running);
  };
  const releaseAll = () => { if (!held.size && !running) return; held.clear(); running = false; eng.moveInput('me', 0, 0); };
  const onKeyDown = (e) => {
    if (typing() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { if (!running) { running = true; if (held.size) pushMove(); } return; }
    const mv = MOVE[e.code];
    if (mv && !buildMode) { held.add(mv); pushMove(); e.preventDefault(); return; }
    const k = e.code === 'KeyQ' ? 'q' : e.code === 'KeyE' ? 'e' : e.code === 'KeyT' ? 't' : e.key.toLowerCase();
    if (k === 'q') { setAngle(getCam().angle - 45); e.preventDefault(); }
    else if (k === 'e') { setAngle(getCam().angle + 45); e.preventDefault(); }
    else if (k === 't' && e.shiftKey) { e.preventDefault(); runSelfTest(); }
  };
  const onKeyUp = (e) => {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { running = false; if (held.size) pushMove(); return; }
    const mv = MOVE[e.code]; if (mv) { held.delete(mv); pushMove(); }
  };
  const onVis = () => { if (document.hidden) releaseAll(); };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', releaseAll); // สลับหน้าต่างแล้วปุ่มไม่ค้าง (ตัวละครไม่เดินเอง)
  document.addEventListener('visibilitychange', onVis);

  async function runSelfTest() {
    const { runRoom3DSelfTest } = await import('./room3d_selftest.js');
    callbacks.onSelfTest?.('start');
    const rep = await runRoom3DSelfTest(data.catalog || []);
    console.log('[room3d selftest]', rep);
    callbacks.onSelfTest?.('done', rep);
  }

  // ── กล้อง ──
  function getCam() { const c = eng.getCam(); return { zoom: c.zoom, angle: c.angle, tilt5D: tilt }; }
  function setZoom(z) { eng.setZoom(Math.min(4.5, Math.max(0.55, z))); }
  function setAngle(deg) { eng.setAngle(deg); }

  // ── โหมดตกแต่ง ──
  const catOf = (p) => catMap.get(p.item_code) || { grid_w: 1, grid_h: 1, walkable: false, asset_meta: {} };
  const isWall = (cat) => !!(cat.wall_only || modelDefOf(cat)?.wall);
  const isSolidCat = (cat) => NAV.isSolid(cat, modelDefOf(cat));
  function canPlaceAt(cat, gx, gy, rot, ignore = null) {
    const { gw, gh } = NAV.dimsOf(cat, rot);
    const cols = room.width || 24, rows = room.height || 16;
    if (gx < 0 || gy < 0 || gx + gw > cols || gy + gh > rows) return false;
    if (isWall(cat)) {
      if (gy !== 0 || rot !== 0) return false; // ของติดผนัง: แถวผนังหลังเท่านั้น
      return !placements.some((p, i) => i !== ignore && isWall(catOf(p)) && p.gy === 0 && gx < p.gx + NAV.dimsOf(catOf(p), p.rot).gw && gx + gw > p.gx);
    }
    // ห้ามวางของตันขวางประตู (กลางผนังหน้า)
    if (isSolidCat(cat) && gy + gh >= rows && gx < cols / 2 + 1 && gx + gw > cols / 2 - 1) return false;
    for (let i = 0; i < placements.length; i++) {
      if (i === ignore) continue;
      const pc = catOf(placements[i]);
      if (isWall(pc)) continue;
      const bothFlat = cat.walkable && pc.walkable;
      if (!bothFlat && (cat.walkable || pc.walkable)) continue; // พรมวางใต้ของได้
      const d = NAV.dimsOf(pc, placements[i].rot), p = placements[i];
      if (gx < p.gx + d.gw && gx + gw > p.gx && gy < p.gy + d.gh && gy + gh > p.gy) return false;
    }
    return true;
  }
  let rebuildP = Promise.resolve();
  function rebuild() {
    rebuildP = rebuildP.then(() => eng.setPlacements(placements)).then(() => { eng.highlight(buildMode ? selected : null); callbacks.onBuildChange?.(getSelected()); });
    return rebuildP;
  }
  function getSelected() { return selected === null || !placements[selected] ? null : { id: selected, ...placements[selected], cat: catOf(placements[selected]) }; }
  function buildTap(x, y) {
    const cell = eng.cellAt(x, y);
    if (placingCode) {
      const cat = catMap.get(placingCode);
      if (!cat || !cell) return;
      const gy = isWall(cat) ? 0 : cell.gy;
      if (!canPlaceAt(cat, cell.gx, gy, 0)) { sfxPop(false); callbacks.onBuildWarn?.('cannot_place'); return; }
      placements.push({ item_code: placingCode, gx: cell.gx, gy, rot: 0, z_layer: cat.walkable ? 0 : 1, state: {} });
      selected = placements.length - 1; placingCode = null; eng.showGhost(null);
      sfxPop(true); rebuild();
      return;
    }
    const hit = eng.pickAny(x, y);
    if (hit !== null && hit !== selected) { selected = hit; sfxPop(true); eng.highlight(selected); callbacks.onBuildChange?.(getSelected()); return; }
    if (selected !== null && cell) {
      const p = placements[selected], cat = catOf(p);
      const gy = isWall(cat) ? 0 : cell.gy;
      if (canPlaceAt(cat, cell.gx, gy, p.rot, selected)) { p.gx = cell.gx; p.gy = gy; sfxPop(true); eng.showGhost(null); rebuild(); }
      else { sfxPop(false); callbacks.onBuildWarn?.('cannot_place'); }
    }
  }
  function buildHover(x, y) {
    const cell = eng.cellAt(x, y);
    const code = placingCode || (selected !== null ? placements[selected]?.item_code : null);
    if (!cell || !code) { eng.showGhost(null); return; }
    const cat = catMap.get(code); if (!cat) return;
    const rot = placingCode ? 0 : placements[selected].rot;
    const gy = isWall(cat) ? 0 : cell.gy;
    const { gw, gh } = NAV.dimsOf(cat, rot);
    eng.showGhost({ gx: cell.gx, gy, gw, gh, ok: canPlaceAt(cat, cell.gx, gy, rot, placingCode ? null : selected) });
  }

  // ── ผู้เล่นคนอื่น ──
  function setRemotePlayers(list) {
    const seen = new Set();
    for (const p of list || []) {
      if (!p.emp_id || p.emp_id === myEmp) continue;
      seen.add(p.emp_id);
      const f = Number(p.facing || 0);
      const yaw = Math.abs(f) <= 1 ? (f < 0 ? -Math.PI / 2 : Math.PI / 2) : (f * Math.PI) / 180;
      const st = { x: toU(p.x), z: toU(p.y), yaw, pose: String(p.pose || 'idle') };
      const avKey = JSON.stringify(p.avatar || {});
      const ex = remotes.get(p.emp_id);
      if (ex) {
        eng.setRemoteState(p.emp_id, st);
        const ch = eng.getCharacter(p.emp_id);
        if (ch) {
          if (ex.avKey !== avKey) { ex.avKey = avKey; ch.setAvatar(p.avatar || { mode: 'bunny' }); }
          if (ex.nick !== p.nick) { ex.nick = p.nick; ch.setNick(p.nick || ''); }
          ch.setMic(!!p.mic_on);
          const lg = p.live_game && ['wait', 'live'].includes(p.live_game.status);
          if (lg !== ex.lg) { ex.lg = lg; if (lg) ch.setBubble(p.live_game.status === 'live' ? '🎮 กำลังเล่นเกม' : `🎮 ชวนเล่น #${p.live_game.code || ''}`, 60000); else ch.setBubble(''); }
        }
      } else if (!pendingAdd.has(p.emp_id)) {
        pendingAdd.add(p.emp_id);
        const door = eng.doorSpawn();
        eng.addCharacter(p.emp_id, p.avatar || { mode: 'bunny' }, { x: door.x, z: door.z, facing: Math.PI, nick: p.nick || p.emp_id }).then((ch) => {
          pendingAdd.delete(p.emp_id);
          if (!remotes.has(p.emp_id) && seenNow.has(p.emp_id)) {
            remotes.set(p.emp_id, { avKey, nick: p.nick, lg: false });
            eng.setRemoteState(p.emp_id, st);
            ch.setMic(!!p.mic_on);
          } else if (!seenNow.has(p.emp_id)) eng.removeCharacter(p.emp_id);
        });
      }
    }
    seenNow = seen;
    for (const k of [...remotes.keys()]) if (!seen.has(k)) { remotes.delete(k); eng.removeCharacter(k); }
  }
  let seenNow = new Set();

  return {
    is3D: true,
    engine3d: eng,
    // กล้อง
    setZoom, setAngle,
    toggleTilt5D: () => { tilt = !tilt; eng.setPitch(tilt ? PITCH_TILT : PITCH_TOP); callbacks.onCamChange?.(getCam()); },
    resetCam: () => { tilt = true; eng.resetCam(); callbacks.onCamChange?.(getCam()); },
    getCam,
    setGfx: (t) => eng.setGfx(t), getGfx: () => eng.getGfx(),
    setPaused: (v) => eng.setPaused(v),
    /** ใช้ค่าจากเมนูตั้งค่า (room3d_settings.js) */
    applySettings: (st, gfx) => {
      if (gfx && gfx !== eng.getGfx()) eng.setGfx(gfx);
      eng.setOptions({ names: st.names, fx: st.fx, blobs: st.blobs, autoGfx: st.autoGfx, sky: st.sky || 'auto', outdoor: st.outdoor !== false, fpsCap: Number.isFinite(+st.fpsCap) ? +st.fpsCap : 60 });
      eng.setFollow(st.follow ? 'me' : null);
      bubblesOn = st.bubbles !== false;
      SFX_ON = st.sfx !== false;
    },
    // เดิน/ใช้ของ
    /** #0289: ท่าคู่จาก room_sync (data.actions) — คนขอเดินเข้าหา แล้วทั้งคู่เล่นท่าจนจบ (ทุกเครื่องในบ้านเห็นเหมือนกัน) */
    applyActions: (list, myEmp) => {
      const now = performance.now();
      for (const x of list || []) {
        if (x.status !== 'accepted' || actState.has(x.id)) continue;
        if ((x.ago_ms ?? 0) > 9000) { actState.set(x.id, { phase: 'done' }); continue; }
        const a = x.from_emp === myEmp ? 'me' : x.from_emp, b = x.to_emp === myEmp ? 'me' : x.to_emp;
        actState.set(x.id, { phase: 'approach', a, b, kind: x.kind, t0: now - (x.ago_ms || 0), mine: a === 'me' || b === 'me' });
        if (a === 'me') { eng.standUp('me'); eng.walkNear('me', b); }
      }
      if (!actTimer && [...actState.values()].some((s) => s.phase !== 'done')) actTimer = setInterval(stepActions, 120);
    },
    isActing: () => [...actState.values()].some((s) => s.phase === 'play' && s.mine),
    setJoy: (x, y) => { if (!buildMode) eng.moveInput('me', x, y); },
    useFurniture: (p) => { if (p) eng.interact('me', p.id); },
    togglePlacementLit: (id) => eng.interact('me', id),
    standUp: () => eng.standUp('me'),
    isSeated: () => seated,
    setMyAvatar: (av) => { eng.getCharacter('me')?.setAvatar(av); sfxPop(true); },
    // sync
    getMePos: () => { const a = eng.getActor('me') || { x: 0, z: 0, yaw: 0 }; return { x: toPx(a.x), y: toPx(a.z), facing: ((Math.round((a.yaw * 180) / Math.PI) % 360) + 360) % 360, pose: eng.poseCodeOf('me') }; },
    setMyMic: (on) => { myMic = !!on; eng.getCharacter('me')?.setMic(myMic); },
    triggerDoorKnock: () => sfxKnock(),
    pushBubble: (empId, text) => { if (!bubblesOn) return; const ch = eng.getCharacter(empId === myEmp ? 'me' : empId); ch?.setBubble(text); },
    setRemotePlayers,
    // ตกแต่ง
    setBuildMode: (on) => {
      buildMode = !!on;
      if (buildMode) { eng.standUp('me'); held.clear(); eng.moveInput('me', 0, 0); }
      selected = null; placingCode = null;
      eng.setBuildVisuals(buildMode);
      callbacks.onBuildChange?.(null);
    },
    setPlacingCode: (code) => { placingCode = code || null; if (placingCode) { selected = null; eng.highlight(null); } callbacks.onBuildChange?.(null); },
    getSelected,
    clearSelection: () => { selected = null; placingCode = null; eng.highlight(null); eng.showGhost(null); callbacks.onBuildChange?.(null); },
    rotateSelected: () => {
      const s = getSelected(); if (!s || s.cat.rotatable === false || isWall(s.cat)) return false;
      const next = (s.rot + 1) & 3;
      if (!canPlaceAt(s.cat, s.gx, s.gy, next, selected)) { sfxPop(false); return false; }
      placements[selected].rot = next; sfxPop(true); rebuild();
      return true;
    },
    storeSelected: () => {
      const s = getSelected(); if (!s) return 'none';
      if (s.cat.protected) { sfxPop(false); return 'protected'; }
      placements.splice(selected, 1); selected = null; sfxPop(true); rebuild();
      return 'ok';
    },
    setRoomStyle: (patch) => {
      if (patch.room_name !== undefined) room.room_name = patch.room_name;
      if (patch.privacy !== undefined) room.privacy = patch.privacy;
      const st = {};
      for (const k of ['floor_code', 'wall_code', 'window_code']) if (patch[k]) { room[k] = patch[k]; st[k] = patch[k]; }
      if (Object.keys(st).length) { eng.setRoomStyle(st); sfxPop(true); }
    },
    getLayoutSnapshot: () => ({
      floor_code: room.floor_code, wall_code: room.wall_code, window_code: room.window_code,
      room_name: room.room_name, privacy: room.privacy,
      placements: placements.map((p) => ({ item_code: p.item_code, gx: p.gx, gy: p.gy, rot: p.rot, z_layer: p.z_layer ?? 1, state: p.state || {} })),
    }),
    restoreLayoutSnapshot: (snap) => {
      if (!snap) return;
      for (const k of ['floor_code', 'wall_code', 'window_code', 'room_name', 'privacy']) room[k] = snap[k];
      eng.setRoomStyle({ floor_code: snap.floor_code, wall_code: snap.wall_code, window_code: snap.window_code });
      placements = snap.placements.map((p) => ({ ...p }));
      selected = null; placingCode = null;
      rebuild();
    },
    getPlacedCounts: () => { const m = new Map(); for (const p of placements) m.set(p.item_code, (m.get(p.item_code) || 0) + 1); return m; },
    destroy: () => {
      clearInterval(nearTimer);
      clearInterval(actTimer);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', releaseAll); document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('keyup', onKeyUp);
      eng.destroy({ purge: true });
    },
  };
}
