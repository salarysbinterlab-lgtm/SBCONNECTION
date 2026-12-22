// js/core/game_return.js — 🧭 Clean Return-Context Layer (My Room Phase 6 · #0259)
//   แยกชั้นเส้นทางกลับหลังจบเกม/ออกจากเกมชัดเจน ไม่ชนกับระบบเดิม:
//   · เล่นเกมจาก Game Center (#/games) → จบ/ออกกลับ #/games
//   · เล่นเกมจากในบ้าน (#/myroom/<owner>) → จบ/ออกกลับเข้าบ้านหลังเดิม #/myroom/<owner>
import { go } from './router.js';

const KEY = 'sbc_game_origin';

export function setGameOrigin(origin) {
  try {
    if (!origin) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, JSON.stringify({ ...origin, at: Date.now() }));
  } catch { /* ignore */ }
}

export function getGameOrigin() {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return { type: 'gamecenter' };
    const o = JSON.parse(raw);
    // หมดอายุหลัง 2 ชม. เพื่อไม่ให้ค้างข้ามวัน
    if (!o || (Date.now() - (o.at || 0)) > 2 * 3600e3) return { type: 'gamecenter' };
    return o;
  } catch { return { type: 'gamecenter' }; }
}

export function returnFromGame() {
  const o = getGameOrigin();
  setGameOrigin(null);
  if (o.type === 'myroom' && o.owner) {
    go('myroom/' + encodeURIComponent(o.owner));
  } else {
    go('games');
  }
}
