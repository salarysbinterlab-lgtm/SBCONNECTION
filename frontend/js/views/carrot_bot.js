// js/views/carrot_bot.js — บอทสำหรับห้องซ้อม "กระต่ายปาแครอท" (#0125)
// บอทไม่มีฟิสิกส์ของตัวเอง: มันค้นหาค่าแรงจาก sim() ตัวเดียวกับเกมจริง (binary search)
// จึงเข้าใจลม/ขนาดสนาม/ไอเทมโดยอัตโนมัติ แล้วค่อยใส่ความคลาดเคลื่อนตามระดับความเก่ง
// บอทไม่โกง: เห็นลมค่าเดียวกับที่ผู้เล่นเห็นบนจอ และไม่รู้ว่ารอบหน้าลมเท่าไร
import { sim, fieldOf } from './carrot.js';

export const LEVELS = ['easy', 'normal', 'hard'];
// err = คลาดเคลื่อนของ "ค่าแรง" (ไม่ใช่ระยะ) จึงพลาดแบบสมจริง คือตกสั้นหรือเลยไป
const CFG = {
  easy: { err: 0.14, think: 1800, whiff: 0.25, items: 0 },
  normal: { err: 0.06, think: 1200, whiff: 0, items: 0.35 },
  hard: { err: 0.02, think: 800, whiff: 0, items: 1 },
};
export const botCfg = (lv) => CFG[lv] || CFG.normal;

const clamp01 = (v) => Math.min(1, Math.max(0, v));

// แรงที่ "พอดีเป้า" สำหรับลม/สนาม/ไอเทม/องศานั้น
export function perfectPower(side, wind, size, item, ang = 52) {
  const F = fieldOf(size), tx = side === 'a' ? F.bx : F.ax;
  const big = item === 'logo', fire = item === 'fire';
  let lo = 0, hi = 1;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2, r = sim(side, mid, wind, big, size, fire, ang);
    // เลยเป้าไปแล้ว = ลดแรง · ยังไม่ถึง (รวมกรณีชนกำแพง) = เพิ่มแรง
    if (side === 'a' ? r.x > tx : r.x < tx) hi = mid; else lo = mid;
  }
  return clamp01((lo + hi) / 2);
}

// องศาที่บอทจะเลือก (#0138)
//   วัดไว้แล้วว่ามุมแบน 30-40 ช่วงแรงที่โดนกว้างที่สุด = ทนความคลาดเคลื่อนได้ดีที่สุด
//   ยาก = เกาะมุมดี · ปกติ = สุ่มทั้งช่วงที่ใช้ได้ · ง่าย = สุ่มเลยไปถึงมุมที่ใช้ไม่ได้ด้วย จึงพลาดเองเป็น
const ANG = { easy: [24, 70], normal: [30, 60], hard: [32, 45] };
export function botAngle(level) {
  const [lo, hi] = ANG[level] || ANG.normal;
  return Math.round((lo + Math.random() * (hi - lo)) * 10) / 10;
}

// แรงที่บอทจะปาจริง (ใส่ความคลาดเคลื่อน + โอกาสพลาดแบบตั้งใจของระดับง่าย)
export function botAim(side, wind, size, level, item, memo) {
  const c = botCfg(level);
  // ระดับยาก: ถ้าเคยปาโดนตอนลมใกล้เคียงกัน ใช้ทั้งองศาและแรงเดิมเป็นฐาน (#0138 บอทก็จำค่าเก่าเหมือนคน)
  const reuse = level === 'hard' && memo && Math.abs(memo.wind - wind) <= 1 && memo.item === item;
  const ang = reuse && memo.ang != null ? memo.ang : botAngle(level);
  const base = reuse ? memo.power : perfectPower(side, wind, size, item, ang);
  const pw = c.whiff && Math.random() < c.whiff
    ? clamp01(base * (Math.random() < 0.5 ? 0.82 : 1.16))
    : clamp01(base * (1 + (Math.random() * 2 - 1) * c.err));
  return { power: pw, ang };
}

// ไอเทมที่บอทจะใช้ตานี้ (null = ปาแครอทเปล่า)
export function botItem(level, bag, me, opp, wind) {
  const c = botCfg(level), has = (k) => bag.includes(k);
  if (!c.items || !bag.length) return null;
  if (level === 'hard') {
    if (has('heal') && me <= 40) return 'heal';
    if (has('bottle') && opp <= 30) return 'bottle';
    if (has('fire') && Math.abs(wind) >= 7) return 'fire';     // ลูกไฟตัดลม
    if (has('logo') && Math.abs(wind) >= 4) return 'logo';     // ลูกใหญ่ กันลมพัดพลาด
    if (has('double') && Math.abs(wind) <= 3) return 'double'; // ลมสงบ ยิงรัวคุ้มสุด
    return null;
  }
  return Math.random() < c.items ? bag[Math.floor(Math.random() * bag.length)] : null;
}
