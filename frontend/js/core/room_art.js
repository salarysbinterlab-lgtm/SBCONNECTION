// js/core/room_art.js — 🎨 Cozy Stardew 2.5D/4D Floor, Wall, Window & Furniture Renderer (My Room Phase 2)
//   วาดพื้น 6 ลาย · ผนัง 6 ลาย · หน้าต่าง 4 แบบ (เปลี่ยนท้องฟ้าตามเวลาจริง) · เฟอร์นิเจอร์/พรม/ของแต่ง 28+ ชนิด
//   รองรับหมุน 4 ทิศ (rot 0..3), เงาตกกระทบ 4D, แสงไฟโคม/ทีวี/ตู้ปลา และสร้างพรีวิวสำหรับร้านค้า/คลังไอเทม

function rrect(c, x, y, w, h, r = 6) {
  const rr = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

/** ── 1) วาดพื้นห้อง (Floor Tiles) ── */
export function drawFloor(c, meta = {}, x, y, cols, rows, tile) {
  const st = meta.style || 'wood_warm';
  const c1 = meta.c1 || '#c98a4b';
  const c2 = meta.c2 || '#b5763a';
  const W = cols * tile, H = rows * tile;

  c.save();
  c.fillStyle = c1;
  c.fillRect(x, y, W, H);

  if (st.startsWith('wood')) {
    // ไม้กระดานแนวตั้งสไตล์ Stardew Valley
    for (let gx = 0; gx < cols; gx++) {
      const px = x + gx * tile;
      c.fillStyle = gx % 2 === 0 ? c1 : c2;
      c.fillRect(px, y, tile, H);
      c.fillStyle = 'rgba(0,0,0,.14)';
      c.fillRect(px, y, 1.5, H);
      c.fillStyle = 'rgba(255,255,255,.08)';
      c.fillRect(px + 2, y, 2, H);
      for (let gy = 0; gy < rows; gy++) {
        if ((gx + gy) % 3 === 0) {
          c.fillStyle = 'rgba(0,0,0,.12)';
          c.fillRect(px + 2, y + gy * tile + (gx % 2 ? tile * 0.5 : 0), tile - 4, 1.5);
        }
      }
    }
  } else if (st === 'checker') {
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        c.fillStyle = (gx + gy) % 2 === 0 ? c1 : c2;
        c.fillRect(x + gx * tile, y + gy * tile, tile, tile);
        c.strokeStyle = 'rgba(0,0,0,.07)';
        c.strokeRect(x + gx * tile, y + gy * tile, tile, tile);
      }
    }
  } else if (st === 'marble') {
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const px = x + gx * tile, py = y + gy * tile;
        c.fillStyle = (gx + gy) % 2 === 0 ? c1 : c2;
        c.fillRect(px, py, tile, tile);
        c.strokeStyle = 'rgba(15,118,110,.15)';
        c.strokeRect(px + 0.5, py + 0.5, tile - 1, tile - 1);
      }
    }
  } else if (st === 'grass') {
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const px = x + gx * tile, py = y + gy * tile;
        c.fillStyle = (gx + gy) % 2 === 0 ? c1 : c2;
        c.fillRect(px, py, tile, tile);
        if ((gx * 7 + gy * 13) % 5 === 0) {
          c.fillStyle = '#bef264';
          c.fillRect(px + tile * 0.3, py + tile * 0.4, 3, 5);
          c.fillRect(px + tile * 0.6, py + tile * 0.65, 2, 4);
        }
      }
    }
  }

  // เงาขอบห้อง (Ambient Occlusion)
  const gTop = c.createLinearGradient(0, y, 0, y + tile * 0.65);
  gTop.addColorStop(0, 'rgba(0,0,0,.28)');
  gTop.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = gTop;
  c.fillRect(x, y, W, tile * 0.65);
  c.restore();
}

/** ── 2) วาดผนังด้านบน (Wall Backdrop) ── */
export function drawWall(c, meta = {}, x, y, w, h) {
  const st = meta.style || 'panel';
  const c1 = meta.c1 || '#f5e6c8';
  const c2 = meta.c2 || '#d4a373';
  c.save();
  c.fillStyle = c1;
  c.fillRect(x, y, w, h);

  if (st === 'panel' || st === 'wood') {
    const step = 22;
    for (let px = x; px < x + w; px += step) {
      c.fillStyle = 'rgba(0,0,0,.07)';
      c.fillRect(px, y, 1.5, h);
    }
    // บัวไม้ด้านล่างสไตล์ Stardew
    c.fillStyle = c2;
    c.fillRect(x, y + h - 18, w, 18);
    c.fillStyle = 'rgba(0,0,0,.22)';
    c.fillRect(x, y + h - 18, w, 2.5);
    c.fillRect(x, y + h - 3, w, 3);
  } else if (st === 'stripe') {
    for (let px = x; px < x + w; px += 28) {
      c.fillStyle = c2;
      c.globalAlpha = 0.28;
      c.fillRect(px, y, 12, h);
    }
    c.globalAlpha = 1;
    c.fillStyle = '#0f766e';
    c.fillRect(x, y + h - 10, w, 10);
  } else if (st === 'brick') {
    const bh = 14, bw = 28;
    for (let row = 0; row * bh < h; row++) {
      const off = (row % 2) * (bw / 2);
      for (let bx = x - bw; bx < x + w; bx += bw) {
        c.fillStyle = (row + Math.floor(bx / bw)) % 2 === 0 ? c1 : c2;
        c.fillRect(bx + off + 1, y + row * bh + 1, bw - 2, bh - 2);
      }
    }
    c.fillStyle = '#451a03';
    c.fillRect(x, y + h - 8, w, 8);
  } else if (st === 'dots') {
    c.fillStyle = c2;
    for (let py = y + 12; py < y + h - 14; py += 20) {
      for (let px = x + 12; px < x + w; px += 24) {
        c.beginPath(); c.arc(px, py, 3, 0, Math.PI * 2); c.fill();
      }
    }
    c.fillStyle = '#f43f5e';
    c.globalAlpha = 0.25;
    c.fillRect(x, y + h - 10, w, 10);
    c.globalAlpha = 1;
  } else if (st === 'starry') {
    const gr = c.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, '#0f172a');
    gr.addColorStop(1, '#312e81');
    c.fillStyle = gr;
    c.fillRect(x, y, w, h);
    c.fillStyle = '#fef08a';
    for (let i = 0; i < 36; i++) {
      const sx = x + ((i * 79) % Math.max(1, w));
      const sy = y + ((i * 37) % Math.max(1, h - 14));
      c.fillRect(sx, sy, i % 3 === 0 ? 2.5 : 1.5, i % 3 === 0 ? 2.5 : 1.5);
    }
    c.fillStyle = '#1e1b4b';
    c.fillRect(x, y + h - 8, w, 8);
  }
  c.restore();
}

/** ── 3) วาดหน้าต่าง (เปลี่ยนท้องฟ้าตามเวลาจริง เช้า/กลางวัน/เย็น/กลางคืน) ── */
export function drawWindow(c, meta = {}, x, y, w, h, hour = new Date().getHours()) {
  const st = meta.style || 'classic';
  const frame = meta.frame || '#8b5a2b';
  const isNight = hour >= 19 || hour < 6;
  const isSunset = hour >= 16 && hour < 19;

  c.save();
  const sky = c.createLinearGradient(0, y, 0, y + h);
  if (isNight) { sky.addColorStop(0, '#0f172a'); sky.addColorStop(1, '#1e3a8a'); }
  else if (isSunset) { sky.addColorStop(0, '#fb923c'); sky.addColorStop(1, '#fde047'); }
  else { sky.addColorStop(0, '#38bdf8'); sky.addColorStop(1, '#bae6fd'); }

  if (st === 'round') {
    const r = Math.min(w, h) / 2;
    const cx = x + w / 2, cy = y + h / 2;
    c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fillStyle = sky; c.fill();
    c.lineWidth = 6; c.strokeStyle = frame; c.stroke();
    c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.45)';
    c.beginPath(); c.moveTo(cx - r + 4, cy); c.lineTo(cx + r - 4, cy); c.stroke();
    c.beginPath(); c.moveTo(cx, cy - r + 4); c.lineTo(cx, cy + r - 4); c.stroke();
  } else {
    rrect(c, x, y, w, h, st === 'arch' ? w / 2.6 : 6);
    c.fillStyle = sky; c.fill();
    // ดวงอาทิตย์ / ดวงจันทร์ + เมฆ
    if (isNight) {
      c.fillStyle = '#fef08a';
      c.beginPath(); c.arc(x + w * 0.72, y + h * 0.34, 6, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff';
      c.fillRect(x + w * 0.24, y + h * 0.28, 2, 2);
      c.fillRect(x + w * 0.45, y + h * 0.52, 2, 2);
    } else {
      c.fillStyle = isSunset ? '#fef08a' : '#fff';
      c.globalAlpha = 0.85;
      c.beginPath(); c.arc(x + w * 0.3, y + h * 0.38, 7, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(x + w * 0.42, y + h * 0.38, 5, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
    }
    // ขอบกรอบหน้าต่าง
    c.lineWidth = 5; c.strokeStyle = frame; c.stroke();
    c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(x + w / 2, y + 2); c.lineTo(x + w / 2, y + h - 2); c.stroke();
    if (st !== 'modern') {
      c.beginPath(); c.moveTo(x + 2, y + h / 2); c.lineTo(x + w - 2, y + h / 2); c.stroke();
    }
    // ขอบล่างหน้าต่าง
    c.fillStyle = frame;
    rrect(c, x - 4, y + h - 3, w + 8, 7, 3); c.fill();
  }
  c.restore();
}

/** ── 4) วาดเฟอร์นิเจอร์ / พรม / ของแต่งทุกชิ้น (รองรับ rot 0..3 + เงา 4D) ── */
export function drawFurniture(c, item, x, y, w, h, rot = 0, opts = {}) {
  const m = item?.asset_meta || {};
  const kind = m.kind || 'table';
  const c1 = m.c1 || '#b45309';
  const c2 = m.c2 || '#fde68a';
  const c3 = m.c3 || '#ffffff';
  const lit = !!opts.lit;

  c.save();
  // เงาตกกระทบพื้น (ยกเว้นพรมและของติดผนัง)
  if (!item?.walkable && !item?.wall_only) {
    c.fillStyle = 'rgba(0,0,0,.22)';
    rrect(c, x + 4, y + h - 10, w - 6, 13, 6);
    c.fill();
  }

  // หมุนภาพอย่างนุ่มนวลสำหรับชิ้นที่หันซ้าย/ขวา (rot 1 หรือ 3)
  const flipX = rot === 3;
  if (flipX) {
    c.translate(x + w, y);
    c.scale(-1, 1);
    x = 0; y = 0;
  }

  if (kind === 'wardrobe') {
    // 🚪 ตู้เสื้อผ้าหลัก (Master Wardrobe — เด่น น่ารัก สไตล์ Stardew + ป้ายแต่งตัว)
    rrect(c, x + 3, y - 16, w - 6, h + 12, 8);
    c.fillStyle = c1; c.fill();
    c.strokeStyle = '#451a03'; c.lineWidth = 2; c.stroke();
    // ประตูคู่
    rrect(c, x + 8, y - 10, (w - 20) / 2, h - 2, 4);
    c.fillStyle = c2; c.fill();
    rrect(c, x + 12 + (w - 20) / 2, y - 10, (w - 20) / 2, h - 2, 4);
    c.fillStyle = c2; c.fill();
    // มือจับทอง
    c.fillStyle = '#f59e0b';
    c.beginPath(); c.arc(x + w / 2 - 5, y + h * 0.35, 3, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x + w / 2 + 5, y + h * 0.35, 3, 0, Math.PI * 2); c.fill();
    // สัญลักษณ์ไม้แขวนเสื้อด้านบน
    c.fillStyle = '#14b8a6';
    rrect(c, x + w / 2 - 14, y - 22, 28, 12, 6); c.fill();
    c.fillStyle = '#fff'; c.font = 'bold 8px sans-serif'; c.textAlign = 'center';
    c.fillText('👔', x + w / 2, y - 13);
  } else if (kind === 'bed') {
    // เตียงนอนอบอุ่น
    rrect(c, x + 3, y + 2, w - 6, h - 6, 8);
    c.fillStyle = c1; c.fill();
    rrect(c, x + 7, y + 8, w - 14, h * 0.35, 6);
    c.fillStyle = c3; c.fill(); // หมอน
    rrect(c, x + 6, y + h * 0.36, w - 12, h * 0.56, 6);
    c.fillStyle = c2; c.fill(); // ผ้าห่ม
    c.fillStyle = 'rgba(255,255,255,.35)';
    c.fillRect(x + 8, y + h * 0.38, w - 16, 6);
  } else if (kind === 'sofa') {
    rrect(c, x + 2, y + 2, w - 4, h - 6, 10);
    c.fillStyle = c2; c.fill();
    rrect(c, x + 6, y + 10, w - 12, h - 18, 7);
    c.fillStyle = c1; c.fill();
    c.fillStyle = 'rgba(0,0,0,.1)';
    c.fillRect(x + w / 2 - 1, y + 12, 2, h - 22);
  } else if (kind === 'chair') {
    rrect(c, x + 8, y + 4, w - 16, h - 10, 6);
    c.fillStyle = c1; c.fill();
    rrect(c, x + 10, y + h * 0.42, w - 20, h * 0.42, 4);
    c.fillStyle = c2; c.fill();
  } else if (kind === 'table') {
    rrect(c, x + 4, y + 6, w - 8, h - 14, 7);
    c.fillStyle = c2; c.fill();
    c.strokeStyle = c1; c.lineWidth = 2.5; c.stroke();
    c.fillStyle = c1;
    c.fillRect(x + 8, y + h - 8, 5, 6);
    c.fillRect(x + w - 13, y + h - 8, 5, 6);
  } else if (kind === 'pc_desk') {
    rrect(c, x + 3, y + 6, w - 6, h - 12, 6);
    c.fillStyle = c1; c.fill();
    // จอเกมมิ่ง RGB
    rrect(c, x + 10, y - 6, w - 20, 20, 4);
    c.fillStyle = '#0f172a'; c.fill();
    c.strokeStyle = c2; c.lineWidth = 2; c.stroke();
    c.fillStyle = c3; c.globalAlpha = 0.65;
    c.fillRect(x + 14, y - 2, w - 28, 12);
    c.globalAlpha = 1;
  } else if (kind === 'kitchen') {
    rrect(c, x + 2, y + 2, w - 4, h - 6, 6);
    c.fillStyle = c1; c.fill();
    c.fillStyle = c2; c.fillRect(x + 4, y + 4, w - 8, h * 0.45);
    // ซิงก์ + เตา
    c.fillStyle = '#64748b'; rrect(c, x + 10, y + 7, 22, 12, 3); c.fill();
    c.fillStyle = '#1e293b';
    c.beginPath(); c.arc(x + w - 28, y + 13, 5, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x + w - 14, y + 13, 5, 0, Math.PI * 2); c.fill();
  } else if (kind === 'fridge') {
    rrect(c, x + 5, y - 16, w - 10, h + 12, 7);
    c.fillStyle = c1; c.fill();
    c.strokeStyle = c2; c.lineWidth = 2; c.stroke();
    c.fillStyle = c2; c.fillRect(x + 6, y + 8, w - 12, 2);
    c.fillRect(x + w - 12, y - 6, 3, 10);
    c.fillRect(x + w - 12, y + 14, 3, 12);
  } else if (kind === 'tv' || kind === 'tv_4k') {
    rrect(c, x + 4, y + 10, w - 8, h - 14, 5);
    c.fillStyle = c1; c.fill();
    rrect(c, x + 10, y - 10, w - 20, 26, 5);
    c.fillStyle = '#0f172a'; c.fill();
    c.fillStyle = lit ? '#38bdf8' : '#334155';
    rrect(c, x + 14, y - 6, w - 28, 18, 3); c.fill();
  } else if (kind === 'bookshelf') {
    rrect(c, x + 3, y - 14, w - 6, h + 10, 6);
    c.fillStyle = c1; c.fill();
    const cols = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#a855f7'];
    for (let row = 0; row < 3; row++) {
      const sy = y - 8 + row * 14;
      for (let i = 0; i < 6; i++) {
        c.fillStyle = cols[(i + row * 2) % cols.length];
        c.fillRect(x + 8 + i * ((w - 16) / 6), sy, (w - 22) / 6, 10);
      }
    }
  } else if (kind === 'bear') {
    // หมีไม้ Stardew สุดคลาสสิก
    c.fillStyle = c1;
    c.beginPath(); c.ellipse(x + w / 2, y + h * 0.62, w * 0.36, h * 0.32, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x + w / 2, y + h * 0.25, w * 0.28, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x + w * 0.28, y + h * 0.1, w * 0.11, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x + w * 0.72, y + h * 0.1, w * 0.11, 0, Math.PI * 2); c.fill();
    c.fillStyle = c2;
    c.beginPath(); c.ellipse(x + w / 2, y + h * 0.28, w * 0.12, h * 0.06, 0, 0, Math.PI * 2); c.fill();
  } else if (kind === 'aquarium') {
    rrect(c, x + 3, y - 6, w - 6, h + 2, 7);
    c.fillStyle = '#0369a1'; c.fill();
    rrect(c, x + 7, y - 2, w - 14, h - 10, 4);
    c.fillStyle = c2; c.fill();
    c.fillStyle = '#fb923c';
    c.beginPath(); c.ellipse(x + w * 0.35, y + h * 0.3, 6, 3.5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fef08a';
    c.beginPath(); c.ellipse(x + w * 0.68, y + h * 0.45, 5, 3, 0, 0, Math.PI * 2); c.fill();
  } else if (kind === 'coffee' || kind === 'piano') {
    rrect(c, x + 3, y - 6, w - 6, h + 2, 6);
    c.fillStyle = c1; c.fill();
    c.fillStyle = c2;
    if (kind === 'piano') {
      c.fillRect(x + 8, y + h * 0.32, w - 16, 11);
      c.fillStyle = '#0f172a';
      for (let i = 0; i < 6; i++) c.fillRect(x + 12 + i * ((w - 24) / 6), y + h * 0.32, 3, 6);
    } else {
      rrect(c, x + 10, y - 1, 18, 16, 4); c.fill();
    }
  } else if (kind.startsWith('rug')) {
    if (kind === 'rug_bunny') {
      c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w * 0.46, h * 0.44, 0, 0, Math.PI * 2);
      c.fillStyle = c1; c.fill(); c.strokeStyle = c2; c.lineWidth = 3; c.stroke();
      c.fillStyle = '#0f172a';
      c.beginPath(); c.arc(x + w * 0.42, y + h * 0.48, 2.5, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(x + w * 0.58, y + h * 0.48, 2.5, 0, Math.PI * 2); c.fill();
    } else {
      rrect(c, x + 3, y + 3, w - 6, h - 6, 8);
      c.fillStyle = c1; c.fill();
      rrect(c, x + 9, y + 9, w - 18, h - 18, 4);
      c.strokeStyle = c2; c.lineWidth = 2; c.stroke();
    }
  } else if (kind === 'plant' || kind === 'monstera') {
    // กระถางต้นไม้
    rrect(c, x + w * 0.28, y + h * 0.52, w * 0.44, h * 0.38, 5);
    c.fillStyle = c2; c.fill();
    c.fillStyle = c1;
    c.beginPath(); c.arc(x + w * 0.5, y + h * 0.36, w * 0.28, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x + w * 0.34, y + h * 0.44, w * 0.18, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x + w * 0.66, y + h * 0.44, w * 0.18, 0, Math.PI * 2); c.fill();
  } else if (kind === 'lamp') {
    c.fillStyle = c2;
    c.fillRect(x + w / 2 - 2.5, y + 6, 5, h - 12);
    c.beginPath(); c.ellipse(x + w / 2, y + h - 6, 10, 4, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = c1;
    c.beginPath(); c.moveTo(x + w / 2 - 12, y + 10); c.lineTo(x + w / 2 + 12, y + 10);
    c.lineTo(x + w / 2 + 8, y - 6); c.lineTo(x + w / 2 - 8, y - 6); c.closePath(); c.fill();
    if (lit) {
      const gl = c.createRadialGradient(x + w / 2, y + 4, 2, x + w / 2, y + 4, 48);
      gl.addColorStop(0, 'rgba(254, 240, 138, .48)');
      gl.addColorStop(1, 'rgba(254, 240, 138, 0)');
      c.fillStyle = gl;
      c.beginPath(); c.arc(x + w / 2, y + 4, 48, 0, Math.PI * 2); c.fill();
    }
  } else if (kind === 'plush') {
    c.fillStyle = c1;
    c.beginPath(); c.ellipse(x + w * 0.38, y + 4, 4, 10, -0.2, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(x + w * 0.62, y + 4, 4, 10, 0.2, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x + w / 2, y + h * 0.52, w * 0.32, 0, Math.PI * 2); c.fill();
    c.fillStyle = c2; rrect(c, x + w * 0.3, y + h * 0.72, w * 0.4, 7, 3); c.fill();
  } else if (kind === 'painting' || kind === 'clock') {
    rrect(c, x + 4, y + 4, w - 8, h - 8, 5);
    c.fillStyle = c1; c.fill();
    c.strokeStyle = '#78350f'; c.lineWidth = 3; c.stroke();
    if (kind === 'painting') {
      c.fillStyle = c2;
      c.beginPath(); c.moveTo(x + 6, y + h - 6); c.lineTo(x + w * 0.42, y + 12); c.lineTo(x + w * 0.72, y + h - 6); c.closePath(); c.fill();
    } else {
      c.strokeStyle = c2; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x + w / 2, y + h / 2); c.lineTo(x + w / 2, y + 10); c.stroke();
      c.beginPath(); c.moveTo(x + w / 2, y + h / 2); c.lineTo(x + w - 10, y + h / 2); c.stroke();
    }
  }

  c.restore();
}

/** ── 5) สร้าง Data URL พรีวิวไอเทม (ใช้ในร้านค้า & โหมดตกแต่ง) ── */
export function renderItemPreview(item, size = 72) {
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const c = cv.getContext('2d');
  const cat = item?.category || 'furniture';
  if (cat === 'floor') drawFloor(c, item.asset_meta, 6, 6, 2, 2, (size - 12) / 2);
  else if (cat === 'wall') drawWall(c, item.asset_meta, 6, 8, size - 12, size - 16);
  else if (cat === 'window') drawWindow(c, item.asset_meta, 10, 12, size - 20, size - 24, 14);
  else if (['hair', 'face', 'top', 'bottom', 'shoes', 'hat'].includes(cat)) {
    const ic = { hair: '💇', face: '😊', top: '👕', bottom: '👖', shoes: '👟', hat: '🎩' }[cat] || '✨';
    c.fillStyle = 'rgba(15,118,110,.14)';
    rrect(c, 6, 6, size - 12, size - 12, 14); c.fill();
    c.font = '32px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(ic, size / 2, size / 2 + 2);
  } else {
    drawFurniture(c, item, 10, 20, size - 20, size - 28, 0, { lit: true });
  }
  return cv.toDataURL();
}
