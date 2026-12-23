// js/views/company_sync.js — 🏢 บริษัท SB · ซิงก์เซิร์ฟเวอร์แมพ (#0297 · M3 · #0300: ชั้น + สถานะของใช้ได้ + ชวนเข้าบ้าน)
//   map_join → map_sync ทุก ~1.3 วิ (คนรอบตัว · แชทรอบตัว · ท่าคู่) · ขอรายชื่อทั้งเซิร์ฟเวอร์ทุก ~5 วิ · ออก = map_leave
//   ถ้าหลุด (E_NOT_JOINED) → เข้าใหม่อัตโนมัติ · เต็ม (E_SERVER_FULL) → onFull
import { rpc } from '../core/api.js';

export function createCompanySync(mapId, server, { getMe, onPeople, onRoster, onCount, onMessages, onActions, onObjects, onFull, onError } = {}) {
  let alive = true, busy = false, tm = 0, lastChatId = -1, lastRoster = -Infinity, fails = 0, objVer = 0;
  const me = () => getMe?.() || { x: 46.5, y: 87.5, facing: 0, pose: 'idle', mic: false };

  async function join() {
    const p = me();
    const r = await rpc('map_join', { p_map: mapId, p_server: server, p_x: p.x, p_y: p.y }).catch(() => null);
    if (!alive) return false;
    if (r?.ok) { onCount?.(r.data.count, r.data.cap); return true; }
    if (r?.code === 'E_SERVER_FULL') { alive = false; onFull?.(); return false; }
    onError?.(r); return false;
  }

  async function tick() {
    if (!alive || busy) return;
    busy = true;
    const p = me(), now = performance.now();
    const wantRoster = now - lastRoster > 5000;
    const r = await rpc('map_sync', {
      p_map: mapId, p_server: server, p_x: p.x, p_y: p.y, p_facing: Math.round(p.facing || 0), p_pose: p.pose || 'idle',
      p_mic_on: !!p.mic, p_after_chat_id: lastChatId, p_roster: wantRoster, p_floor: p.floor === 2 ? 2 : 1, p_obj_ver: objVer,
    }, { timeoutMs: 8000 }).catch(() => null);
    busy = false;
    if (!alive) return;
    if (!r?.ok) {
      if (r?.code === 'E_NOT_JOINED') { await join(); return; }
      if (++fails === 3) onError?.(r);
      return;
    }
    fails = 0;
    const d = r.data;
    if (d.chat_cursor != null) lastChatId = Math.max(lastChatId, Number(d.chat_cursor) || 0);
    for (const m of d.msgs || []) lastChatId = Math.max(lastChatId, m.id);
    onCount?.(d.count, d.cap);
    onPeople?.(d.people || []);
    if (d.msgs?.length) onMessages?.(d.msgs);
    onActions?.(d.actions || []);
    if (Array.isArray(d.objs) && d.objs.length) onObjects?.(d.objs);
    if (d.obj_ver != null) objVer = Math.max(objVer, Number(d.obj_ver) || 0);
    if (wantRoster && Array.isArray(d.roster)) { lastRoster = now; onRoster?.(d.roster); }
  }

  const start = (async () => {
    if (!(await join())) return;
    tick();
    tm = setInterval(tick, 1300);
  })();

  return {
    ready: start,
    kick: () => { lastRoster = -Infinity; tick(); },
    say: (body, kind = 'chat') => rpc('map_chat_send', { p_map: mapId, p_server: server, p_body: body, p_kind: kind }),
    requestAction: (to, kind) => rpc('map_action_request', { p_to: to, p_kind: kind }),
    respondAction: (id, accept) => rpc('map_action_respond', { p_id: id, p_accept: !!accept }),
    setObject: (oid, state) => rpc('map_object_set', { p_obj: oid, p_state: state }),
    stop: () => {
      if (!alive && !tm) return;
      alive = false; clearInterval(tm); tm = 0;
      rpc('map_leave', {}).catch(() => {});
    },
  };
}
