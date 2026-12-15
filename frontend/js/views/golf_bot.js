// js/views/golf_bot.js — บอทมินิกอล์ฟสำหรับห้องซ้อม (#G6)
// ใช้ golf_sim ตัวเดียวกับเกมจริง บอทจึงเจอฟิสิกส์แบบเดียวกับคน ไม่ได้โกง
//
// บทเรียนจากตอนออกแบบแผนที่: การเล็ง "ให้เข้าใกล้หลุมที่สุดในตาเดียว" ใช้ไม่ได้กับหลุมที่ต้องอ้อม
// บอทจะไปติดมุมอับที่อยู่ใต้หลุมพอดีแต่มีผนังกั้น แล้วตีวนอยู่ตรงนั้นไม่จบ
// จึงต้องมองล่วงหน้าอีกหนึ่งตาเสมอ: เลือกจุดที่ "ตาต่อไปแล้วจะเข้าใกล้หลุมได้มากที่สุด"
import { sim } from './golf_sim.js';

export const LEVELS = () => [
  { k: 'easy',   th: 'มือใหม่',  en: 'Easy',   jit: 0.075, dirs: 28, look: false },
  { k: 'normal', th: 'ปานกลาง',  en: 'Normal', jit: 0.032, dirs: 44, look: true  },
  { k: 'hard',   th: 'เก่ง',     en: 'Hard',   jit: 0.010, dirs: 64, look: true  },
];
export const levelOf = (k) => LEVELS().find((l) => l.k === k) || LEVELS()[1];

const far = (h, r) => Math.hypot(r.x - h.cup[0], r.y - h.cup[1]);

function candidates(h, x, y, dirs, pows, t0) {
  const out = [];
  for (let i = 0; i < dirs; i++) {
    const a = i / dirs * Math.PI * 2, ux = Math.cos(a), uy = Math.sin(a);
    for (const m of pows) {
      const r = sim(h, x, y, ux * m, uy * m, t0);
      if (r.ok && !r.water) out.push({ dx: ux * m, dy: uy * m, r });
    }
  }
  return out;
}

/** เลือกช็อตของบอท · คืน {dx, dy} ตามที่หน้าเว็บจะส่งให้ sim */
export function botShot(hole, x, y, level = 'normal', t0 = 0) {
  const L = levelOf(level);
  const POWS = [40, 70, 100, 130, 160, 190, 210, 219];
  const first = candidates(hole, x, y, L.dirs, POWS, t0);
  if (!first.length) return { dx: 60, dy: -60 };          // มุมอับจริง ๆ ตีมั่วไปก่อน

  let best = first.find((c) => c.r.holed);
  if (!best) {
    if (!L.look) {
      // มือใหม่: เล็งใกล้หลุมอย่างเดียว ติดกับดักก็ช่างมัน (นั่นแหละที่ทำให้เล่นด้วยสนุก)
      best = first.reduce((a, b) => (far(hole, a.r) <= far(hole, b.r) ? a : b));
    } else {
      const seen = new Map();
      for (const c of first.sort((a, b) => far(hole, a.r) - far(hole, b.r))) {
        const k = Math.round(c.r.x / 45) + ',' + Math.round(c.r.y / 45);
        if (!seen.has(k)) seen.set(k, c);
        if (seen.size >= 22) break;
      }
      for (const c of seen.values()) {
        let look = Infinity;
        for (const c2 of candidates(hole, c.r.x, c.r.y, 30, [70, 120, 170, 210, 219], t0 + c.r.t + 2)) {
          const v = c2.r.holed ? -1e9 : far(hole, c2.r);
          if (v < look) look = v;
        }
        if (!best || look < best.look) best = { ...c, look };
      }
    }
  }
  // ความคลาดเคลื่อนของ "มือ" บอท — ระดับยิ่งง่ายยิ่งเพี้ยนมาก
  const a = Math.atan2(best.dy, best.dx) + (Math.random() * 2 - 1) * L.jit;
  const m = Math.hypot(best.dx, best.dy) * (1 + (Math.random() * 2 - 1) * L.jit * 0.6);
  return { dx: Math.cos(a) * m, dy: Math.sin(a) * m };
}
