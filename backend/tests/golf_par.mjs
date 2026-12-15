import { MAP1 } from './golf_map1.mjs';
import { grid, sim, DRAG } from '../../frontend/js/views/golf_sim.js';
const DIRS = 64, POWS = [45,70,95,120,145,170,195,215,220];
function shots(g, x, y) {
  const out = [];
  for (let d = 0; d < DIRS; d++) {
    const a = d / DIRS * Math.PI * 2, ux = Math.cos(a), uy = Math.sin(a);
    for (const m of POWS) {
      const r = sim(g, x, y, ux * m, uy * m);
      if (!r.ok || r.water) continue;
      out.push(r);
    }
  }
  return out;
}
console.log('หลุม'.padEnd(12), 'พาร์', 'ตีน้อยสุดที่หาได้', 'หมายเหตุ');
for (const h of MAP1) {
  const g = grid(h);
  let frontier = [[g.tee[0], g.tee[1]]], best = null;
  for (let depth = 1; depth <= h.par + 2 && !best; depth++) {
    const seen = new Map();
    for (const [x, y] of frontier) {
      for (const r of shots(g, x, y)) {
        if (r.holed) { best = depth; break; }
        const key = (Math.round(r.x / 30)) + ',' + (Math.round(r.y / 30));
        if (!seen.has(key)) seen.set(key, [r.x, r.y]);
      }
      if (best) break;
    }
    if (best) break;
    // คัดเฉพาะจุดที่เข้าใกล้หลุมที่สุด 220 จุด
    frontier = [...seen.values()]
      .sort((a, b) => Math.hypot(a[0]-g.cup[0],a[1]-g.cup[1]) - Math.hypot(b[0]-g.cup[0],b[1]-g.cup[1]))
      .slice(0, 220);
    if (!frontier.length) break;
  }
  const note = best === null ? '⚠ เล่นไม่จบ!' : best === h.par ? 'พอดีพาร์' :
               best < h.par ? 'เบอร์ดี้ได้ ' + (h.par - best) : '⚠ ยากเกินพาร์';
  console.log(h.n.padEnd(12), String(h.par).padStart(3), String(best).padStart(14), ' ', note);
}
