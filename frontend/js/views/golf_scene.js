// js/views/golf_scene.js — ฉากมินิกอล์ฟ มุมสามส่วนสี่ (#G3)
// วาดด้วย canvas ล้วน ไม่มีไฟล์ภาพเลย เหมือนฉากเกมปาแครอท
//
// "3 มิติแต่เป็น 2D" ทำได้จาก 3 อย่าง ไม่ได้เรนเดอร์ 3D จริง
//   1) บีบแกน Y ลง 0.60 เท่า → สนามดูเหมือนวางราบแล้วมองจากมุมเฉียง
//   2) ผนังวาด 2 ส่วน ด้านข้างสีเข้มอยู่ล่าง ด้านบนสีอ่อนยกขึ้น 16px → เห็นความหนา
//   3) ทุกอย่างมีเงาทอดลงพื้น และของที่อยู่ใกล้จอวาดทับของที่อยู่ไกล
//
// พิกัดที่รับเข้ามาเป็นพิกัดโลก (เหมือนที่ sbc.mg_sim ใช้) ฟังก์ชันนี้แปลงเป็นพิกัดจอเอง

export const SQUASH = 0.60;        // บีบแกน Y
export const WALL_H = 20;          // ความสูงผนังบนจอ
const WALL_W = 9;                  // ครึ่งความหนาผนัง (พิกัดโลก) — ต้องกว้างกว่ารัศมีลูก 7 นิดหน่อย
const Y = (y) => y * SQUASH;

// สุ่มแบบคงที่ ทุกเฟรมได้ค่าเดิม (ไม่เก็บ state ไม่กระพริบ)
const rnd = (i, k = 1) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

const PAL = {
  out1: '#0b141a', out2: '#111821',
  grass1: '#2f9d5b', grass2: '#2a9153',
  rough: '#1d7a46', roughTuft: '#156036',
  sand: '#e6cd93', sandDot: '#d3b979',
  ice: '#cdeef8', iceLine: '#ffffff',
  water: '#1b7fb6', waterTop: '#2a9ad0',
  wallTop: '#f1fbfa', wallSide: '#55707a', wallSide2: '#3d5661', wallEdge: '#00c3b3',
  cup: '#0a1a21', pole: '#f6fbfb', flag: '#ff7a1a',
  ball: '#ffffff', ballShade: '#c8d6da',
  slope: '#ff7a1a',
};
function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

// ── พื้นสนาม: ไล่เฉดเขียว + แถบรอยเครื่องตัดหญ้า ──
function ground(ctx, h) {
  const g = ctx.createLinearGradient(0, 0, 0, Y(h.h));
  g.addColorStop(0, '#36ab66'); g.addColorStop(1, '#258a4d');
  ctx.fillStyle = g;
  roundRectPath(ctx, 0, 0, h.w, Y(h.h), 10); ctx.fill();
  // แถบตัดหญ้าสลับอ่อนเข้ม
  ctx.save(); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,.075)';
  for (let y = 0; y < h.h; y += 120) ctx.fillRect(0, Y(y), h.w, Y(60));
  ctx.restore();
}

// ── โซนพื้นผิว ──
function zones(ctx, h) {
  for (const z of h.zones || []) {
    const [x, y, w, hh] = z.r, yy = Y(y), hy = Y(hh);
    if (z.t === 'water') {
      const g = ctx.createLinearGradient(0, yy, 0, yy + hy);
      g.addColorStop(0, PAL.waterTop); g.addColorStop(1, PAL.water);
      ctx.fillStyle = g; roundRectPath(ctx, x, yy, w, hy, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 5; i++) {
        const ly = yy + hy * (0.18 + i * 0.17);
        ctx.beginPath();
        for (let px = x + 6; px < x + w - 6; px += 10) ctx.lineTo(px, ly + Math.sin(px * 0.09 + i) * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(8,40,60,.5)'; ctx.lineWidth = 2;
      roundRectPath(ctx, x, yy, w, hy, 8); ctx.stroke();
    } else if (z.t === 'sand') {
      ctx.fillStyle = PAL.sand; roundRectPath(ctx, x, yy, w, hy, 14); ctx.fill();
      ctx.fillStyle = PAL.sandDot;
      for (let i = 0; i < 60; i++) ctx.fillRect(x + rnd(i, 1) * w, yy + rnd(i, 2) * hy, 2, 1.4);
      ctx.strokeStyle = 'rgba(160,130,80,.6)'; ctx.lineWidth = 1.5;
      roundRectPath(ctx, x, yy, w, hy, 14); ctx.stroke();
    } else if (z.t === 'ice') {
      ctx.fillStyle = PAL.ice; ctx.fillRect(x, yy, w, hy);
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3;
      for (let px = x - hy; px < x + w; px += 26) { ctx.beginPath(); ctx.moveTo(px, yy + hy); ctx.lineTo(px + hy, yy); ctx.stroke(); }
    } else {                                        // rough
      ctx.fillStyle = PAL.rough; ctx.fillRect(x, yy, w, hy);
      ctx.strokeStyle = PAL.roughTuft; ctx.lineWidth = 1.6;
      for (let i = 0; i < 90; i++) {
        const px = x + rnd(i, 3) * w, py = yy + rnd(i, 4) * hy;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 2, py - 4); ctx.stroke();
      }
    }
  }
}

// ── ทางลาด: ไล่สี + ลูกศรชี้ทางที่ลูกจะไหลลง ──
// สำคัญมาก ถ้าไม่วาดให้เห็น ผู้เล่นจะไม่รู้ว่าทำไมลูกไหลกลับ
function slopes(ctx, h) {
  for (const s of h.slopes || []) {
    if (s.kind === 'conv') continue;        // สายพานวาดสดทุกเฟรม (ลายเลื่อน) ไม่เอาลงพื้นหลัง
    const [x, y, w, hh] = s.r, [ax, ay] = s.a;
    const yy = Y(y), hy = Y(hh);
    const len = Math.hypot(ax, ay) || 1, ux = ax / len, uy = ay / len;
    const g = ctx.createLinearGradient(x - ux * w / 2, yy + hy / 2 - uy * hy / 2, x + w / 2 + ux * w / 2, yy + hy / 2 + uy * hy / 2);
    g.addColorStop(0, 'rgba(255,255,255,.20)'); g.addColorStop(1, 'rgba(0,0,0,.20)');
    ctx.fillStyle = g; ctx.fillRect(x, yy, w, hy);
    ctx.strokeStyle = 'rgba(255,122,26,.55)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (let cx = x + 60; cx < x + w - 20; cx += 130) {
      for (let k = 0; k < 3; k++) {
        const cy = yy + hy * (0.26 + k * 0.24);
        ctx.beginPath();
        ctx.moveTo(cx - 13, cy - uy * 7); ctx.lineTo(cx, cy + uy * 7); ctx.lineTo(cx + 13, cy - uy * 7);
        ctx.stroke();
      }
    }
    ctx.lineCap = 'butt';
  }
}

// ── หลุมและธง ──
function cup(ctx, h, t) {
  const [cx, cy] = h.cup, yy = Y(cy);
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath(); ctx.ellipse(cx, yy + 2, 15, 15 * SQUASH + 1.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = PAL.cup;
  ctx.beginPath(); ctx.ellipse(cx, yy, 14, 14 * SQUASH, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(cx, yy, 14, 14 * SQUASH, 0, 0, 7); ctx.stroke();
  // เสาธง เอนตามลมเล็กน้อยให้ดูมีชีวิต
  const sway = Math.sin(t / 620) * 2;
  ctx.strokeStyle = PAL.pole; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(cx, yy); ctx.lineTo(cx + sway, yy - 62); ctx.stroke();
  ctx.fillStyle = PAL.flag;
  ctx.beginPath();
  ctx.moveTo(cx + sway, yy - 62); ctx.lineTo(cx + sway + 30, yy - 54 + sway * 0.6); ctx.lineTo(cx + sway, yy - 44);
  ctx.closePath(); ctx.fill();
}

// ── ผนัง: ด้านข้างเข้ม + ด้านบนอ่อน + เส้นขอบ teal ──
function wall(ctx, seg, sideCol, topCol) {
  const [x1, y1, x2, y2] = seg;
  const a1 = Y(y1), a2 = Y(y2);
  const dx = x2 - x1, dy = a2 - a1, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len * WALL_W, ny = dx / len * WALL_W;
  const quad = (oy, fill) => {
    ctx.fillStyle = fill; ctx.beginPath();
    ctx.moveTo(x1 + nx, a1 + ny + oy); ctx.lineTo(x2 + nx, a2 + ny + oy);
    ctx.lineTo(x2 - nx, a2 - ny + oy); ctx.lineTo(x1 - nx, a1 - ny + oy);
    ctx.closePath(); ctx.fill();
  };
  quad(5, 'rgba(0,0,0,.32)');            // เงาทอดลงพื้น
  quad(0, sideCol || PAL.wallSide2);     // ด้านข้างส่วนล่าง เข้มกว่า
  quad(-6, sideCol || PAL.wallSide);     // ด้านข้างส่วนบน
  quad(-WALL_H, topCol || PAL.wallTop);  // ด้านบน ยกขึ้น = เห็นความหนา
  ctx.strokeStyle = PAL.wallEdge; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x1 + nx, a1 + ny - WALL_H); ctx.lineTo(x2 + nx, a2 + ny - WALL_H);
  ctx.lineTo(x2 - nx, a2 - ny - WALL_H); ctx.lineTo(x1 - nx, a1 - ny - WALL_H);
  ctx.closePath(); ctx.stroke();
}

// ── ยางกันกระแทก: ทรงกระบอก ──
function bumper(ctx, b) {
  const [bx, by, r] = b, yy = Y(by), ry = r * SQUASH;
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath(); ctx.ellipse(bx, yy + 4, r, ry, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#b4472a'; ctx.fillRect(bx - r, yy - 14, r * 2, 14);
  ctx.beginPath(); ctx.ellipse(bx, yy, r, ry, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#e4603a';
  ctx.beginPath(); ctx.ellipse(bx, yy - 14, r, ry, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  ctx.beginPath(); ctx.ellipse(bx - r * 0.3, yy - 17, r * 0.4, ry * 0.4, 0, 0, 7); ctx.fill();
}

// ── ลูกกอล์ฟ: เงาทอดพื้น + ตัวลูกยกขึ้นนิดหน่อย ──
// ห้องหลายคน: ลูกของเราขาว คนอื่นสีประจำตัว (ลูกขาวหาง่ายกว่า จึงให้เจ้าของจอเสมอ)
export const BALL_COLORS = ['#ffffff', '#ff9d5c', '#7fd4ff', '#c9a7ff'];
// sink 0..1 = กำลังตกลงไปในหลุม (1 = หายไปแล้ว) · ลูกจะเล็กลง จมลง แล้วจางหาย
function ball(ctx, x, y, lift = 0, color = '#ffffff', dim = false, label = '', sink = 0) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  if (sink >= 1) return;                       // ลงไปสุดแล้ว ไม่ต้องวาด
  const yy = Y(y);
  ctx.globalAlpha = (dim ? 0.55 : 1) * (1 - sink * 0.85);
  if (sink < 0.6) {
    ctx.fillStyle = `rgba(0,0,0,${0.30 * (1 - sink / 0.6)})`;
    ctx.beginPath(); ctx.ellipse(x, yy + 1, 7.5, 7.5 * SQUASH, 0, 0, 7); ctx.fill();
  }
  const rr = 7 * (1 - sink * 0.55);
  const cy = yy - 4 - lift + sink * 9;          // จมลงไปในหลุม
  const g = ctx.createRadialGradient(x - 2.5, cy - 2.5, 1, x, cy, 8);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, color === '#ffffff' ? PAL.ballShade : color);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, cy, rr, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(60,80,90,.45)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(x, cy, rr, 0, 7); ctx.stroke();
  if (label) {
    ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,20,26,.85)';
    ctx.strokeText(label, x, cy - 13); ctx.fillStyle = '#fff'; ctx.fillText(label, x, cy - 13);
    ctx.textAlign = 'start';
  }
  ctx.globalAlpha = 1;
}

// ── แท่นตี ──
function tee(ctx, h) {
  const [tx, ty] = h.tee, yy = Y(ty);
  ctx.fillStyle = 'rgba(255,255,255,.18)';
  ctx.beginPath(); ctx.ellipse(tx, yy, 26, 26 * SQUASH, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(tx, yy, 26, 26 * SQUASH, 0, 0, 7); ctx.stroke();
  ctx.setLineDash([]);
}



// ── สายพาน: ฐานโลหะ + ลายลูกศรเลื่อนตามทิศ (ลายเลื่อนเป็นภาพ ฟิสิกส์ไม่เกี่ยว) ──
function conveyors(ctx, h, t) {
  for (const s of h.slopes || []) {
    if (s.kind !== 'conv') continue;
    const [x, y, w, hh] = s.r, dir = s.a[0] >= 0 ? 1 : -1;
    const yy = Y(y), hy = Y(hh);
    const g = ctx.createLinearGradient(0, yy, 0, yy + hy);
    g.addColorStop(0, '#4b5b63'); g.addColorStop(0.5, '#64777f'); g.addColorStop(1, '#3e4c53');
    ctx.fillStyle = g; ctx.fillRect(x, yy, w, hy);
    ctx.save(); ctx.beginPath(); ctx.rect(x, yy, w, hy); ctx.clip();
    const off = ((t / 1000) * 90 * dir) % 70;
    ctx.strokeStyle = 'rgba(0,195,179,.75)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let px = x - 70; px < x + w + 70; px += 70) {
      const cx = px + off;
      for (let k = 0; k < 2; k++) {
        const cy = yy + hy * (0.32 + k * 0.36);
        ctx.beginPath();
        ctx.moveTo(cx - 11 * dir, cy - 8); ctx.lineTo(cx + 11 * dir, cy); ctx.lineTo(cx - 11 * dir, cy + 8);
        ctx.stroke();
      }
    }
    ctx.restore(); ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2;
    ctx.strokeRect(x, yy, w, hy);
  }
}

// ── ท่อเทเลพอร์ต: ปากท่อสองฝั่งสีเดียวกัน จะได้รู้ว่าคู่ไหนไปไหน ──
const PIPE_C = ['#8b5cf6', '#06b6d4', '#f59e0b', '#ec4899'];
function pipes(ctx, h, t) {
  (h.pipes || []).forEach((q, i) => {
    const col = PIPE_C[i % 4];
    for (const [px, py] of [q.a, q.b]) {
      const r = q.r ?? 24, yy = Y(py);
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.beginPath(); ctx.ellipse(px, yy + 3, r, r * SQUASH, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#101c22';
      ctx.beginPath(); ctx.ellipse(px, yy, r, r * SQUASH, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.ellipse(px, yy, r - 2, (r - 2) * SQUASH, 0, 0, 7); ctx.stroke();
      // วงในหมุน ๆ ให้รู้ว่ามีชีวิต
      const k = (t / 700 + i) % 1;
      ctx.globalAlpha = 1 - k; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(px, yy, (r - 4) * k, (r - 4) * k * SQUASH, 0, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  });
}

// ── แทรมโพลีน ──
function boosts(ctx, h, t) {
  for (const b of h.boost || []) {
    const [x, y, w, hh] = b.r, yy = Y(y), hy = Y(hh);
    const pulse = 0.5 + 0.5 * Math.abs(((t / 900) % 2) - 1);
    ctx.fillStyle = '#1f2937';
    roundRectPath(ctx, x, yy, w, hy, 10); ctx.fill();
    ctx.fillStyle = `rgba(255,122,26,${0.55 + pulse * 0.35})`;
    roundRectPath(ctx, x + 5, yy + 3, w - 10, hy - 6, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(x + 8, yy + hy * i / 4); ctx.lineTo(x + w - 8, yy + hy * i / 4); ctx.stroke();
    }
  }
}

// ── ประตูเลื่อน: ตำแหน่งต้องคิดจากเวลาเกม (gt) ให้ตรงกับที่ฐานคำนวณ ──
// ห้ามใช้เวลาเครื่องตัวเอง ไม่งั้นภาพที่เห็นจะไม่ตรงกับผลที่ฐานตัดสิน
export function gateAt(g0, gt) {
  const per = g0.p ?? 4;
  let ph = (gt) / per; ph = ph - Math.floor(ph);
  const u = ph < 0.5 ? ph * 2 : 2 - ph * 2;
  return [g0.a[0] + g0.d[0] * u, g0.a[1] + g0.d[1] * u,
          g0.a[2] + g0.d[0] * u, g0.a[3] + g0.d[1] * u];
}
function gates(ctx, h, gt) {
  for (const g0 of h.gates || []) {
    const seg = gateAt(g0, gt);
    wall(ctx, seg, '#c2550a', '#ff9d5c');
  }
}

// ══════════════ พื้นที่ที่เล่นได้จริง ══════════════
// หลุมมีแต่ "เส้นผนัง" ไม่มีรูปร่างของสนาม ถ้าวาดหญ้าเต็มสี่เหลี่ยมไปเลย
// ผู้เล่นจะแยกไม่ออกว่าตรงไหนเข้าไปไม่ได้ (เห็นชัดมากในหลุมหักศอกกับหลุมที่มีประตู)
// จึงไล่ระบายสีจากแท่นตีออกไปตามช่อง 8 หน่วย ช่องไหนไปไม่ถึง = นอกสนาม วาดเป็นพื้นมืด
// ใช้ผนังชุดเดียวกับฟิสิกส์ รูปร่างที่เห็นจึงตรงกับที่ลูกวิ่งได้จริงเสมอ
const CELL = 8;
function reachable(h) {
  const gw = Math.ceil(h.w / CELL), gh = Math.ceil(h.h / CELL);
  const blocked = new Uint8Array(gw * gh);
  const near = WALL_W + 3;
  for (const [ax, ay, bx, by] of h.walls || []) {
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - near) / CELL));
    const x1 = Math.min(gw - 1, Math.floor((Math.max(ax, bx) + near) / CELL));
    const y0 = Math.max(0, Math.floor((Math.min(ay, by) - near) / CELL));
    const y1 = Math.min(gh - 1, Math.floor((Math.max(ay, by) + near) / CELL));
    const ex = bx - ax, ey = by - ay, dd = ex * ex + ey * ey;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const cx = i * CELL + CELL / 2, cy = j * CELL + CELL / 2;
      let t = dd > 0 ? ((cx - ax) * ex + (cy - ay) * ey) / dd : 0;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const px = ax + ex * t, py = ay + ey * t;
      if (Math.hypot(cx - px, cy - py) < near) blocked[i + j * gw] = 1;
    }
  }
  const reach = new Uint8Array(gw * gh);
  // เริ่มไล่จากแท่นตี และจากปากท่อทุกปาก
  // ไม่งั้นฝั่งที่ไปถึงได้ด้วยท่ออย่างเดียวจะถูกวาดเป็นพื้นมืด ทั้งที่เล่นได้จริง
  const q = [];
  const seed = (sx, sy) => {
    const i = Math.min(gw - 1, Math.max(0, Math.floor(sx / CELL)));
    const j = Math.min(gh - 1, Math.max(0, Math.floor(sy / CELL)));
    const c = i + j * gw;
    if (!reach[c]) { reach[c] = 1; q.push(c); }
  };
  seed(h.tee[0], h.tee[1]);
  for (const p of h.pipes || []) { seed(p.a[0], p.a[1]); seed(p.b[0], p.b[1]); }
  for (let p = 0; p < q.length; p++) {
    const c = q[p], i = c % gw, j = (c - i) / gw;
    if (i > 0 && !reach[c - 1] && !blocked[c - 1]) { reach[c - 1] = 1; q.push(c - 1); }
    if (i < gw - 1 && !reach[c + 1] && !blocked[c + 1]) { reach[c + 1] = 1; q.push(c + 1); }
    if (j > 0 && !reach[c - gw] && !blocked[c - gw]) { reach[c - gw] = 1; q.push(c - gw); }
    if (j < gh - 1 && !reach[c + gw] && !blocked[c + gw]) { reach[c + gw] = 1; q.push(c + gw); }
  }
  return { gw, gh, reach, blocked };
}

// ══════════════ พื้นหลังนิ่ง วาดครั้งเดียวต่อหลุม ══════════════
// หญ้า โซน ทางลาด แท่นตี และพื้นที่นอกสนาม ไม่ขยับเลย
// วาดลง canvas ลับไว้ครั้งเดียว แล้วแต่ละเฟรมแค่ copy มาวาง → ได้ 60fps สบายบนมือถือ
function background(h) {
  const W = Math.ceil(h.w), H = Math.ceil(Y(h.h));
  const off = document.createElement('canvas');
  off.width = W + 40; off.height = H + 40;
  const c = off.getContext('2d');
  c.translate(20, 20);
  ground(c, h);
  // ตัดให้อยู่ในกรอบสนาม ไม่งั้นโซนที่ชิดขอบจะล้นไปทับผนัง
  c.save();
  roundRectPath(c, 0, 0, h.w, Y(h.h), 10); c.clip();
  zones(c, h);
  slopes(c, h);
  c.restore();
  // ลบพื้นที่ที่เข้าไม่ได้ออก แล้ววาดเป็นพื้นมืดแทน
  const m = reachable(h);
  c.save();
  c.globalCompositeOperation = 'destination-out';
  for (let j = 0; j < m.gh; j++) {
    let run = -1;
    for (let i = 0; i <= m.gw; i++) {
      const out = i < m.gw && !m.reach[i + j * m.gw];
      if (out && run < 0) run = i;
      if (!out && run >= 0) { c.fillRect(run * CELL, Y(j * CELL), (i - run) * CELL, Y(CELL) + 1); run = -1; }
    }
  }
  c.restore();
  tee(c, h);
  return { img: off, ox: -20, oy: -20 };
}

export function prepHole(h) {
  if (!h.__bg) h.__bg = background(h);
  return h;
}

/** วาดทั้งฉาก
 *  cam = { x, y, scale } พิกัดโลกที่อยู่กลางจอ
 *  ballPos = { x, y } · trail = [x0,y0,x1,y1,...] เส้นทางที่เพิ่งตีไป (ไว้ดูย้อน)
 */
export function drawScene(ctx, cv, h, cam, balls, t, { trail = null, gt = 0 } = {}) {
  const list = Array.isArray(balls) ? balls.filter(Boolean) : (balls ? [balls] : []);
  const dpr = cv.__dpr || 1;
  const w = cv.width / dpr, hh = cv.height / dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // นอกสนาม
  const og = ctx.createLinearGradient(0, 0, 0, hh);
  og.addColorStop(0, PAL.out2); og.addColorStop(1, PAL.out1);
  ctx.fillStyle = og; ctx.fillRect(0, 0, w, hh);

  ctx.save();
  ctx.translate(w / 2, hh / 2);
  ctx.scale(cam.scale, cam.scale);
  ctx.translate(-cam.x, -Y(cam.y));

  const bg = (h.__bg || (h.__bg = background(h)));
  ctx.drawImage(bg.img, bg.ox, bg.oy);
  conveyors(ctx, h, t);
  boosts(ctx, h, t);
  pipes(ctx, h, t);
  cup(ctx, h, t);

  // เส้นทางที่เพิ่งตีไป
  if (trail && trail.length >= 4) {
    ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 2; ctx.setLineDash([7, 6]);
    ctx.beginPath(); ctx.moveTo(trail[0], Y(trail[1]));
    for (let i = 2; i < trail.length; i += 2) ctx.lineTo(trail[i], Y(trail[i + 1]));
    ctx.stroke(); ctx.setLineDash([]);
  }

  // ผนังที่อยู่ไกลกว่าลูก วาดก่อน · ที่อยู่ใกล้กว่า วาดทับลูกทีหลัง
  // ลูกที่อยู่ไกลวาดก่อน ลูกที่อยู่ใกล้จอวาดทับ · ผนังก็เรียงเทียบกับลูกที่อยู่หน้าสุด
  const W = h.walls || [], near = [];
  const sorted = list.slice().sort((a, b) => a.y - b.y);
  const by = sorted.length ? sorted[sorted.length - 1].y : 1e9;
  for (const seg of W) { if (Math.max(seg[1], seg[3]) > by) near.push(seg); else wall(ctx, seg); }
  for (const b of h.bumps || []) if (b[1] <= by) bumper(ctx, b);

  for (const p of sorted) ball(ctx, p.x, p.y, p.lift || 0, p.color || '#ffffff', p.dim, p.label || '', p.sink || 0);

  for (const b of h.bumps || []) if (b[1] > by) bumper(ctx, b);
  for (const seg of near) wall(ctx, seg);
  gates(ctx, h, gt);

  ctx.restore();
}

/** เส้นเล็ง: ลูกศรไปข้างหน้า + แนวสะท้อนผนังแรกแบบเส้นประ
 *  โชว์แค่การสะท้อนครั้งเดียว ถ้าโชว์ทั้งเส้นทางเกมจะง่ายเกินไป
 */
export function drawAim(ctx, cv, h, cam, from, dir, power, hit) {
  const dpr = cv.__dpr || 1;
  const w = cv.width / dpr, hh = cv.height / dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.save();
  ctx.translate(w / 2, hh / 2); ctx.scale(cam.scale, cam.scale); ctx.translate(-cam.x, -Y(cam.y));

  const reach = 110 + 300 * power;
  const ex = from.x + dir.x * reach, ey = from.y + dir.y * reach;
  const grd = ctx.createLinearGradient(from.x, Y(from.y), ex, Y(ey));
  grd.addColorStop(0, 'rgba(255,255,255,.25)');
  grd.addColorStop(1, power > 0.86 ? 'rgba(255,90,40,.95)' : 'rgba(0,195,179,.95)');
  ctx.strokeStyle = grd; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(from.x, Y(from.y) - 4); ctx.lineTo(ex, Y(ey) - 4); ctx.stroke();
  // หัวลูกศร
  const a = Math.atan2(Y(ey) - Y(from.y), ex - from.x);
  ctx.fillStyle = power > 0.86 ? '#ff5a28' : '#00c3b3';
  ctx.save(); ctx.translate(ex, Y(ey) - 4); ctx.rotate(a);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-15, -7); ctx.lineTo(-15, 7); ctx.closePath(); ctx.fill();
  ctx.restore();
  // แนวสะท้อนผนังแรก
  if (hit) {
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2.5; ctx.setLineDash([8, 7]);
    ctx.beginPath(); ctx.moveTo(hit.x, Y(hit.y) - 4);
    ctx.lineTo(hit.x + hit.rx * 150, Y(hit.y + hit.ry * 150) - 4); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.beginPath(); ctx.arc(hit.x, Y(hit.y) - 4, 3.5, 0, 7); ctx.fill();
  }
  ctx.lineCap = 'butt';
  ctx.restore();
}

/** หาจุดที่เส้นเล็งชนผนังแรก (ใช้วาดเส้นประเท่านั้น ไม่เกี่ยวกับฟิสิกส์จริง) */
export function firstHit(h, x, y, dx, dy, maxLen = 1400) {
  let best = null;
  for (const [ax, ay, bx, by] of h.walls || []) {
    const ex = bx - ax, ey = by - ay;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((ax - x) * ey - (ay - y) * ex) / den;
    const u = ((ax - x) * dy - (ay - y) * dx) / den;
    if (t <= 1 || t > maxLen || u < 0 || u > 1) continue;
    if (!best || t < best.t) {
      const nl = Math.hypot(ey, -ex) || 1;
      let nx = ey / nl, ny = -ex / nl;
      if (nx * dx + ny * dy > 0) { nx = -nx; ny = -ny; }
      const vn = dx * nx + dy * ny;
      best = { t, x: x + dx * t, y: y + dy * t, rx: dx - 2 * vn * nx, ry: dy - 2 * vn * ny };
    }
  }
  return best;
}

/** ขนาดกล้องที่ทำให้เห็นทั้งหลุมพอดี */
export function fitScale(h, vw, vh, pad = 28) {
  return Math.min((vw - pad * 2) / h.w, (vh - pad * 2) / (h.h * SQUASH));
}
