// js/views/room3d_selftest.js — 🧪 ทดสอบอัตโนมัติระบบเดิน/ใช้ของ My Room 3D (Phase 4 · #0274)
//   วางของที่กดใช้ได้ทีละชิ้น × 4 ทิศ ในห้องว่าง → ตัวละครเดินจากประตูไปใช้ → ตรวจว่าเข้าที่ถูก/ลุกออกมาไม่ติดของ
//   + ทดสอบจองที่นั่งเต็ม และการยกเลิกกลางทาง · ไม่เรนเดอร์ (ใช้ engine.simulate) จึงเร็ว
//   #0285: + ตรวจของแฟชั่น/ของเคลื่อนไหวทุกชิ้น (Pack D)
//   เรียกจากหน้าต่าง 3D: กด Shift+T · ผลอยู่ใน Console
import { createRoom3D } from './room_engine_3d.js';
import { modelDefOf } from '../core/room_models.js';

const HOUSE = new Set(['furniture', 'rug', 'decor', 'light', 'plant', 'wall_decor']);
const FASHION = new Set(['hair', 'top', 'bottom', 'shoes', 'hat', 'glasses', 'acc', 'back', 'makeup', 'set']);
const near = (a, b, tol) => Math.hypot(a.x - b.x, a.z - b.z) <= tol;

export async function runRoom3DSelfTest(catalog, { onProgress, rots = [0, 1, 2, 3] } = {}) {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:-9999px;top:0;width:320px;height:240px;';
  document.body.appendChild(box);
  const list = (catalog || []).filter((c) => HOUSE.has(c.category) && (modelDefOf(c)?.act || []).length);
  const room = { width: 24, height: 16, floor_code: '', wall_code: '', window_code: '' };
  const eng = await createRoom3D(box, { room, catalog, placements: [] }, {});
  const failures = [];
  let total = 0;
  const fail = (code, rot, why, extra) => failures.push({ code, rot, why, ...(extra || {}) });
  const reset = async (placements, actorsN = 1) => {
    for (let i = 0; i < 6; i++) eng.removeCharacter('t' + i);
    await eng.setPlacements(placements);
    const sp = eng.doorSpawn();
    for (let i = 0; i < actorsN; i++) await eng.addCharacter('t' + i, { mode: i % 2 ? 'human' : 'bunny' }, { x: sp.x + (i - actorsN / 2) * 0.5, z: sp.z, facing: Math.PI });
  };
  try {
    for (const cat of list) {
      const def = modelDefOf(cat);
      const act = def.act[0];
      for (const rot of (cat.rotatable === false ? [0] : rots)) {
        total++;
        const gw = rot % 2 ? cat.grid_h : cat.grid_w, gh = rot % 2 ? cat.grid_w : cat.grid_h;
        const p = { item_code: cat.code, gx: 12 - Math.ceil(gw / 2), gy: 6 - Math.ceil(gh / 2), rot };
        await reset([p]);
        const r = eng.interact('t0', 0);
        if (!r.ok) { fail(cat.code, rot, 'interact:' + r.reason); continue; }
        eng.simulate(14);
        const st = eng.getActor('t0');
        const it = eng.getItems()[0];
        if (act === 'lamp' || act === 'music') {
          if (st.state !== 'idle') fail(cat.code, rot, 'toggle_state:' + st.state);
          if (it.on === (act === 'lamp')) fail(cat.code, rot, 'not_toggled'); // โคมเริ่มเปิด → ต้องปิด · เพลงเริ่มปิด → ต้องเปิด
          continue;
        }
        if (st.state !== 'using') { fail(cat.code, rot, 'not_using:' + st.state, { pos: [st.x, st.z], path: st.path }); continue; }
        const an = it.anchors.find((x) => x.key === st.target?.seat);
        if (an?.seat && an.pose !== 'idle') {
          if (!near(st, an, 0.05)) fail(cat.code, rot, 'off_seat', { pos: [st.x, st.z], seat: [an.x, an.z] });
          if (Math.abs(st.y - an.y) > 0.03) fail(cat.code, rot, 'seat_height', { y: st.y, want: an.y });
          if (an.y < 0.05 || an.y > 0.7) fail(cat.code, rot, 'seat_height_range', { y: an.y });
        }
        eng.standUp('t0');
        eng.simulate(2);
        const s2 = eng.getActor('t0');
        if (s2.state !== 'idle') fail(cat.code, rot, 'not_idle_after_stand:' + s2.state);
        const gx = Math.floor(s2.x / 0.5), gy = Math.floor(s2.z / 0.5);
        if (!eng.isCellFree(gx, gy)) fail(cat.code, rot, 'stuck_in_furniture', { pos: [s2.x, s2.z] });
        if (an?.seat && eng.seatOwner(an.key)) fail(cat.code, rot, 'seat_not_released');
        if (Math.abs(s2.y) > 0.001) fail(cat.code, rot, 'floating_after_stand', { y: s2.y });
      }
      // จองที่นั่ง: เติมคนจนเต็มทุกที่ แล้วคนถัดไปต้องได้ "seat_taken"
      const seatsN = (def.seats || []).length;
      if (seatsN && seatsN < 5 && !['tv', 'lamp', 'music'].includes(act)) {
        total++;
        const gw = cat.grid_w, gh = cat.grid_h;
        await reset([{ item_code: cat.code, gx: 12 - Math.ceil(gw / 2), gy: 6 - Math.ceil(gh / 2), rot: 0 }], seatsN + 1);
        let okAll = true;
        for (let i = 0; i < seatsN; i++) { const r = eng.interact('t' + i, 0); if (!r.ok) okAll = false; }
        const extra = eng.interact('t' + seatsN, 0);
        eng.simulate(16);
        if (!okAll) fail(cat.code, 0, 'reserve_fill_failed');
        if (extra.ok || extra.reason !== 'seat_taken') fail(cat.code, 0, 'overbooked', { got: extra });
        const keys = new Set();
        for (let i = 0; i < seatsN; i++) { const s = eng.getActor('t' + i); if (s.state !== 'using') fail(cat.code, 0, 'multi_not_using:' + s.state, { i }); if (s.target) keys.add(s.target.seat); }
        if (keys.size !== seatsN) fail(cat.code, 0, 'two_on_one_seat', { keys: [...keys] });
      }
      // ยกเลิกกลางทาง: สั่งใช้แล้วเปลี่ยนใจเดินไปที่อื่น
      if (def.seats?.length) {
        total++;
        await reset([{ item_code: cat.code, gx: 12 - Math.ceil(cat.grid_w / 2), gy: 6 - Math.ceil(cat.grid_h / 2), rot: 0 }]);
        eng.interact('t0', 0);
        eng.simulate(0.4);
        eng.walkTo('t0', 1.2, 1.2);
        eng.simulate(14);
        const s = eng.getActor('t0');
        if (s.state !== 'idle' || Math.hypot(s.x - 1.2, s.z - 1.2) > 0.1) fail(cat.code, 0, 'cancel_failed', { state: s.state, pos: [s.x, s.z] });
        if (eng.getItems()[0].anchors.some((a) => eng.seatOwner(a.key))) fail(cat.code, 0, 'cancel_seat_leak');
      }
      onProgress?.(cat.code);
    }
    // ห้องแน่น: ดูทีวีจากโซฟาที่หันหน้าเข้าจอ
    const tv = catalog.find((c) => modelDefOf(c)?.act?.[0] === 'tv');
    const sofa = catalog.find((c) => modelDefOf(c)?.act?.[0] === 'sit' && c.grid_w === 2 && c.grid_h === 1);
    if (tv && sofa) {
      total++;
      await reset([{ item_code: tv.code, gx: 11, gy: 0, rot: 0 }, { item_code: sofa.code, gx: 11, gy: 5, rot: 2 }]);
      eng.interact('t0', 0);
      eng.simulate(14);
      const s = eng.getActor('t0');
      if (s.state !== 'using' || s.pose !== 'sit' || s.target?.seat?.split(':')[0] !== '1') fail(tv.code, 0, 'watch_tv_from_sofa', { s });
      if (!eng.getItems().find((x) => x.index === 0)?.on) fail(tv.code, 0, 'tv_not_on');
    }
    // #0285 (Pack D · D8): สร้างตัวละครใส่ของแฟชั่นทุกชิ้น + ของเคลื่อนไหวทุกชิ้น ต้องไม่ error และต้องมีชิ้นส่วนจริง
    const C = await import('../core/room_char3d.js');
    const P = await import('../core/room3d_preview.js');
    const { buildItem3D } = await import('../core/room3d_assets.js');
    for (const cat of catalog || []) {
      if (FASHION.has(cat.category)) {
        total++;
        try {
          const ch = C.createCharacter3D(P.fashionAvatar(cat), { nick: '', fx: false });
          let n = 0; ch.object3d.traverse((o) => { if (o.isMesh) n++; });
          if (n < 5) fail(cat.code, 0, 'fashion_empty', { n });
          ch.dispose();
        } catch (e) { fail(cat.code, 0, 'fashion_throw:' + e.message); }
      } else if (modelDefOf(cat)?.proc) {
        total++;
        try {
          const g = await buildItem3D(cat);
          const an = g?.userData?.anims || [];
          for (const a of an) a.tick(1.5);
          if (!g) fail(cat.code, 0, 'proc_null');
          else if (cat.asset_meta?.anim && !an.length) fail(cat.code, 0, 'proc_no_anim');
          g?.traverse((o) => { if (o.material?.userData?.own) o.material.dispose(); });
        } catch (e) { fail(cat.code, 0, 'proc_throw:' + e.message); }
      }
      onProgress?.(cat.code);
    }
  } finally {
    eng.destroy();
    box.remove();
  }
  return { total, fail: failures.length, failures };
}
