// golf_sim.js — ฟิสิกส์มินิกอล์ฟฝั่งหน้าเว็บ (#G1)
//
// ⚠⚠ ไฟล์นี้ต้องตรงกับ sbc.mg_sim ใน 048_minigolf_core.sql ทุกบรรทัด ทุกค่าคงที่ ทุกลำดับการคำนวณ
//     ถ้าแก้ที่นี่ต้องแก้ที่ SQL ด้วย แล้วรัน parity test ก่อน PUSH
//
// ทำไมถึงตรงกันได้จริง:
//   - SQL ใช้ float8 = double ของ JS (IEEE 754) บวกลบคูณหารและ sqrt จึงได้ผลเท่ากันบิตต่อบิต
//   - ไม่มี sin/cos ที่ไหนเลย เพราะมาตรฐาน IEEE ไม่ได้บังคับให้ตรีโกณปัดเศษเหมือนกันทุกเครื่อง
//     รับเวกเตอร์ลาก (dx,dy) แล้ว normalize ด้วย sqrt แทน

export const DT = 1 / 240;
export const R = 7;          // รัศมีลูก
export const V0 = 1300;      // ความเร็วเต็มแรง หน่วย/วินาที (#0135 เพิ่มจาก 900 ตามที่ผู้ใช้สั่ง 'ตีได้แรงมากๆ')
export const DRAG = 220;     // ลากยาวเท่านี้ = เต็มแรง
const STOP = 12;             // ช้ากว่านี้ถือว่าหยุด
const CR = 14;               // เข้าใกล้หลุมเท่านี้ถึงจะลง
const CV = 420;              // เร็วกว่านี้กระเด้งข้ามหลุม
const WE = 0.78;             // ผนังดูดแรง
const BE = 1.25;             // ยางกันกระแทกดีดแรงขึ้น
const MAXN = 1920;           // 8 วินาที

const F_GRASS = 0.99546930;
const F_ROUGH = 0.98595695;
const F_ICE   = 0.99849661;
const F_SAND  = 0.97669811;

const r2 = (v) => Math.round(v * 100) / 100;

// สร้างตารางค้นผนังแบบเดียวกับ sbc.mg_grid — ใช้ตอนซ้อม/ทดสอบที่ไม่ได้ดึงจาก DB
export function grid(hole) {
  const gs = 100;
  const gw = Math.max(1, Math.ceil(hole.w / gs));
  const gh = Math.max(1, Math.ceil(hole.h / gs));
  const bags = Array.from({ length: gw * gh }, () => []);
  const wl = hole.walls || [];
  for (let k = 0; k < wl.length; k++) {
    const [x1, y1, x2, y2] = wl[k];
    const ca = Math.max(0, Math.floor((Math.min(x1, x2) - 8) / gs));
    const cb = Math.min(gw - 1, Math.floor((Math.max(x1, x2) + 8) / gs));
    const ra = Math.max(0, Math.floor((Math.min(y1, y2) - 8) / gs));
    const rb = Math.min(gh - 1, Math.floor((Math.max(y1, y2) + 8) / gs));
    for (let j = ra; j <= rb; j++) for (let i = ca; i <= cb; i++) bags[i + j * gw].push(k);
  }
  const goff = [0]; const gidx = []; let p = 0;
  for (let c = 0; c < gw * gh; c++) { for (const k of bags[c]) { gidx.push(k); p++; } goff.push(p); }
  return { ...hole, gs, gw, gh, goff, gidx };
}

// ตีลูก: ปล่อยจาก (x,y) ด้วยเวกเตอร์ลาก (dx,dy)
// t0 = เวลาเริ่มช็อต (วินาที) ใช้คำนวณตำแหน่งประตูเลื่อน — ฐานเป็นคนกำหนด หน้าเว็บห้ามเดาเอง
// คืน {ok,x,y,n,t,t0,holed,water,path:[x0,y0,x1,y1,...]}
export function sim(hole, x, y, dx, dy, t0 = 0) {
  const w = hole.w, h = hole.h;
  const cux = hole.cup[0], cuy = hole.cup[1];
  const gs = hole.gs, gw = hole.gw, gh = hole.gh;
  const goff = hole.goff, gidx = hole.gidx;
  const W = hole.walls || [];
  const Z = hole.zones || [], S = hole.slopes || [], B = hole.bumps || [];
  const PI = hole.pipes || [], BO = hole.boost || [], GA = hole.gates || [];

  const len = Math.sqrt(dx * dx + dy * dy);
  if (!(len > 0)) return { ok: false, err: 'E_ZERO' };
  let pw = len / DRAG; if (pw > 1) pw = 1;
  let vx = dx / len * V0 * pw;
  let vy = dy / len * V0 * pw;

  let n = 0, holed = false, water = false, cool = 0, inbo = -1;
  const path = [r2(x), r2(y)];

  while (n < MAXN) {
    n++;

    // 1) พื้นผิว
    let fr = F_GRASS;
    for (let i = 0; i < Z.length; i++) {
      const z = Z[i], r = z.r;
      if (x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]) {
        if (z.t === 'rough') fr = F_ROUGH;
        else if (z.t === 'ice') fr = F_ICE;
        else if (z.t === 'sand') fr = F_SAND;
        else water = true;
        break;
      }
    }
    if (water) break;

    // 2) ทางลาด
    for (let i = 0; i < S.length; i++) {
      const r = S[i].r;
      if (x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]) {
        vx = vx + S[i].a[0] * DT; vy = vy + S[i].a[1] * DT; break;
      }
    }

    // 3) เสียดทาน
    vx = vx * fr; vy = vy * fr;

    // 4) ขยับ
    let nx = x + vx * DT, ny = y + vy * DT;

    // 5) ชนผนัง — ดูเฉพาะผนังในช่อง grid ที่ลูกไปอยู่
    let hits = 0;
    let cx = Math.floor(nx / gs); if (cx < 0) cx = 0; else if (cx > gw - 1) cx = gw - 1;
    let cy = Math.floor(ny / gs); if (cy < 0) cy = 0; else if (cy > gh - 1) cy = gh - 1;
    const c = cx + cy * gw;
    for (let i = goff[c]; i <= goff[c + 1] - 1; i++) {
      const seg = W[gidx[i]];
      const ax = seg[0], ay = seg[1], bx = seg[2], by = seg[3];
      const ex = bx - ax, ey = by - ay;
      let d = ex * ex + ey * ey, tt;
      if (d > 0) { tt = ((nx - ax) * ex + (ny - ay) * ey) / d; if (tt < 0) tt = 0; else if (tt > 1) tt = 1; }
      else tt = 0;
      const px = ax + ex * tt, py = ay + ey * tt;
      let ddx = nx - px, ddy = ny - py;
      d = Math.sqrt(ddx * ddx + ddy * ddy);
      if (d < R) {
        if (d > 0) { ddx = ddx / d; ddy = ddy / d; } else { ddx = 0; ddy = -1; }
        nx = px + ddx * R; ny = py + ddy * R;
        const vn = vx * ddx + vy * ddy;
        vx = (vx - 2 * vn * ddx) * WE; vy = (vy - 2 * vn * ddy) * WE;
        hits++;
        if (hits >= 3) break;
      }
    }

    // 5.5) ประตูเลื่อน: ตำแหน่งคิดจากเวลา เป็นคลื่นสามเหลี่ยม (ไม่ใช้ตรีโกณ จะได้ตรงกันทุกเครื่อง)
    for (let i = 0; i < GA.length; i++) {
      const g0 = GA[i], per = g0.p ?? 4;
      let ph = (t0 + n * DT) / per;
      ph = ph - Math.floor(ph);
      const u = ph < 0.5 ? ph * 2 : 2 - ph * 2;
      const ox = g0.d[0] * u, oy = g0.d[1] * u;
      const ax = g0.a[0] + ox, ay = g0.a[1] + oy, bx = g0.a[2] + ox, by = g0.a[3] + oy;
      const ex = bx - ax, ey = by - ay;
      let d = ex * ex + ey * ey, tt;
      if (d > 0) { tt = ((nx - ax) * ex + (ny - ay) * ey) / d; if (tt < 0) tt = 0; else if (tt > 1) tt = 1; }
      else tt = 0;
      const px = ax + ex * tt, py = ay + ey * tt;
      let ddx = nx - px, ddy = ny - py;
      d = Math.sqrt(ddx * ddx + ddy * ddy);
      if (d < R) {
        if (d > 0) { ddx = ddx / d; ddy = ddy / d; } else { ddx = 0; ddy = -1; }
        nx = px + ddx * R; ny = py + ddy * R;
        const vn = vx * ddx + vy * ddy;
        vx = (vx - 2 * vn * ddx) * WE; vy = (vy - 2 * vn * ddy) * WE;
      }
    }

    // 6) ยางกันกระแทก
    for (let i = 0; i < B.length; i++) {
      let ddx = nx - B[i][0], ddy = ny - B[i][1];
      const d = Math.sqrt(ddx * ddx + ddy * ddy);
      if (d < B[i][2] + R) {
        if (d > 0) { ddx = ddx / d; ddy = ddy / d; } else { ddx = 0; ddy = -1; }
        nx = B[i][0] + ddx * (B[i][2] + R); ny = B[i][1] + ddy * (B[i][2] + R);
        const vn = vx * ddx + vy * ddy;
        vx = (vx - 2 * vn * ddx) * BE; vy = (vy - 2 * vn * ddy) * BE;
        break;
      }
    }

    // 6.5) แทรมโพลีน: คิดครั้งเดียวตอนเหยียบเข้าไป ไม่ใช่ทุกสเต็ปที่ยังอยู่บนนั้น
    let nowbo = -1;
    for (let i = 0; i < BO.length; i++) {
      const r = BO[i].r;
      if (nx >= r[0] && nx <= r[0] + r[2] && ny >= r[1] && ny <= r[1] + r[3]) { nowbo = i; break; }
    }
    if (nowbo >= 0 && nowbo !== inbo) { const k = BO[nowbo].k ?? 1.25; vx = vx * k; vy = vy * k; }
    inbo = nowbo;

    // 6.6) ท่อเทเลพอร์ต (cool = กันเด้งกลับเข้าท่อเดิมทันที)
    if (cool > 0) cool--;
    else {
      for (let i = 0; i < PI.length; i++) {
        const q = PI[i], rr = q.r ?? 24;
        if (Math.sqrt((nx - q.a[0]) * (nx - q.a[0]) + (ny - q.a[1]) * (ny - q.a[1])) < rr) {
          nx = q.b[0]; ny = q.b[1]; vx = vx * 0.8; vy = vy * 0.8; cool = 40; break;
        } else if (Math.sqrt((nx - q.b[0]) * (nx - q.b[0]) + (ny - q.b[1]) * (ny - q.b[1])) < rr) {
          nx = q.a[0]; ny = q.a[1]; vx = vx * 0.8; vy = vy * 0.8; cool = 40; break;
        }
      }
    }

    // 7) นอกสนาม = ตกน้ำ
    if (nx < 0 || nx > w || ny < 0 || ny > h) { water = true; break; }

    x = nx; y = ny;

    // 8) ลงหลุม
    const ddx = x - cux, ddy = y - cuy;
    const sp = Math.sqrt(vx * vx + vy * vy);
    if (Math.sqrt(ddx * ddx + ddy * ddy) < CR && sp < CV) {
      holed = true; path.push(r2(x), r2(y)); break;
    }
    if (n % 8 === 0) path.push(r2(x), r2(y));
    if (sp < STOP) break;
  }

  if (!holed && !water && n % 8 !== 0) path.push(r2(x), r2(y));

  return { ok: true, x, y, n, t: Math.round(n * DT * 10000) / 10000, t0, holed, water, path };
}
