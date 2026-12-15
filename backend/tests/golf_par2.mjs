// ตัวแก้ปัญหาแบบมองทั้งหลุม (beam search) — หลุมที่ต้องเดินอ้อมออกห่างหลุมก่อน
// ตัวที่มองล่วงหน้าตาเดียวแก้ไม่ได้ ต้องใช้แบบนี้ (เหมือนที่ใช้กับแผนที่ 1 หลุม 5)
import { MAP2 } from './golf_map2.mjs';
import { grid, sim } from '../../frontend/js/views/golf_sim.js';
const DIRS = 44, POWS = [45,75,105,140,170,195,212,219];
function solve(h, maxd) {
  const g = grid(h);
  let fr = [[g.tee[0], g.tee[1], 0]];
  for (let depth = 1; depth <= maxd; depth++) {
    const seen = new Map();
    for (const [x, y, t] of fr) {
      for (let d = 0; d < DIRS; d++) {
        const a = d / DIRS * Math.PI * 2, ux = Math.cos(a), uy = Math.sin(a);
        for (const m of POWS) {
          const r = sim(g, x, y, ux * m, uy * m, t);
          if (!r.ok || r.water) continue;
          if (r.holed) return depth;
          const k = Math.round(r.x / 35) + ',' + Math.round(r.y / 35);
          if (!seen.has(k)) seen.set(k, [r.x, r.y, t + r.t + 2.5]);
        }
      }
    }
    // ห้ามคัดเหลือแต่จุดที่ใกล้หลุมอย่างเดียว ไม่งั้นจะทิ้งเส้นทางที่ต้องอ้อมออกห่างก่อน
    // (หลุมเขาวงกตต้องวิ่งไปทางขวาสุดก่อนถึงจะขึ้นได้ ซึ่งไกลหลุมกว่าเดิม)
    const all = [...seen.values()];
    all.sort((p, q) => Math.hypot(p[0]-g.cup[0], p[1]-g.cup[1]) - Math.hypot(q[0]-g.cup[0], q[1]-g.cup[1]));
    const near = all.slice(0, 55);
    const rest = all.slice(55);
    // ที่เหลือเลือกให้กระจายทั่วสนาม ช่องละจุด
    const spread = new Map();
    for (const p of rest) {
      const k = Math.round(p[0] / 220) + ',' + Math.round(p[1] / 220);
      if (!spread.has(k)) spread.set(k, []);
      if (spread.get(k).length < 9) spread.get(k).push(p);
    }
    fr = near.concat([...spread.values()].flat()).slice(0, 180);
    if (!fr.length) return null;
  }
  return null;
}
console.log('หลุม             พาร์  ตีน้อยสุดที่หาได้  ประเมิน');
for (const h of MAP2) {
  const best = solve(h, h.par + 1);
  const note = best === null ? '⚠ หาไม่เจอใน ' + (h.par+1) + ' ตี'
    : best === h.par - 1 ? 'พอดี (เบอร์ดี้ได้ 1)'
    : best < h.par - 1 ? '⚠ ง่ายไป ควรลดพาร์เหลือ ' + (best + 1)
    : '⚠ ยากไป ควรเพิ่มพาร์เป็น ' + (best + 1);
  console.log(h.n.padEnd(16), String(h.par).padStart(3), String(best).padStart(16), '  ' + note);
}
