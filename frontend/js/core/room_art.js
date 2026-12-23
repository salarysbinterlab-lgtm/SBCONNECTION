// js/core/room_art.js — 🎨 Cozy Stardew 2.5D/4D + Kenney 3D Isometric Sprite Renderer (#0265)
//   วาดพื้น 10 ลาย · ผนัง 10 ลาย · หน้าต่าง 7 แบบ · เฟอร์นิเจอร์ Kenney 3D ครบ 4 ทิศ (SE/SW/NW/NE) + ชิ้นพิเศษ SB

const KENNEY_DIRS = ['SE', 'SW', 'NW', 'NE'];
const KENNEY_MAP = {
  wardrobe: 'bookcaseClosedDoors',
  bed: 'bedDouble',
  bunk: 'bedBunk',
  canopy: 'bedSingle',
  nightstand: 'cabinetBedDrawerTable',
  dresser: 'cabinetBedDrawer',
  vanity: 'sideTableDrawers',
  sofa: 'loungeSofa',
  armchair: 'loungeChairRelax',
  beanbag: 'loungeSofaOttoman',
  chair: 'chairCushion',
  office_chair: 'chairDesk',
  gaming_chair: 'chairModernFrameCushion',
  table: 'tableRound',
  coffee_table: 'tableCoffeeGlass',
  desk: 'desk',
  pc_desk: 'deskCorner',
  dining: 'tableCloth',
  kitchen: 'kitchenSink',
  island: 'kitchenBar',
  stove: 'kitchenStove',
  fridge: 'kitchenFridgeLarge',
  coffee: 'kitchenCoffeeMachine',
  bathtub: 'bathtub',
  bath_sink: 'bathroomSink',
  shower: 'shower',
  tv: 'televisionVintage',
  tv_4k: 'televisionModern',
  bookshelf: 'bookcaseOpen',
  bear: 'bear',
  lamp: 'lampRoundFloor',
  lantern: 'lampSquareTable',
  candles: 'lampRoundTable',
  plant: 'pottedPlant',
  monstera: 'plantSmall1',
  cactus: 'plantSmall2',
  tulips: 'plantSmall3',
  mirror: 'bathroomMirror',
  rug: 'rugDoormat',
  rug_woven: 'rugRectangle',
  rug_bunny: 'rugRound',
  rug_checker: 'rugSquare',
  record: 'radio',
  gifts: 'cardboardBoxClosed',
  jukebox: 'speaker',
  wall_shelf: 'kitchenCabinetUpper',
};

const K_IMG = new Map();
function getKenneySprite(kind, rot = 0) {
  const base = KENNEY_MAP[kind];
  if (!base) return null;
  const dir = KENNEY_DIRS[((rot % 4) + 4) % 4];
  const src = `img/room/k/${base}_${dir}.png`;
  let img = K_IMG.get(src);
  if (!img) {
    img = new Image();
    img.src = src;
    K_IMG.set(src, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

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

function glow(c, cx, cy, r, rgba) {
  const g = c.createRadialGradient(cx, cy, 2, cx, cy, r);
  g.addColorStop(0, rgba);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
}

/** ── 1) วาดพื้นห้อง (10 ลาย) ── */
export function drawFloor(c, meta = {}, x, y, cols, rows, tile) {
  const st = meta.style || 'wood_warm';
  const c1 = meta.c1 || '#c98a4b';
  const c2 = meta.c2 || '#b5763a';
  const W = cols * tile, H = rows * tile;

  c.save();
  c.fillStyle = c1;
  c.fillRect(x, y, W, H);

  if (st.startsWith('wood')) {
    for (let gx = 0; gx < cols; gx++) {
      const px = x + gx * tile;
      c.fillStyle = gx % 2 === 0 ? c1 : c2;
      c.fillRect(px, y, tile, H);
      c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(px, y, 1.5, H);
      c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(px + 2, y, 2, H);
      for (let gy = 0; gy < rows; gy++) {
        if ((gx + gy) % 3 === 0) {
          c.fillStyle = 'rgba(0,0,0,.12)';
          c.fillRect(px + 2, y + gy * tile + (gx % 2 ? tile * 0.5 : 0), tile - 4, 1.5);
        }
      }
    }
  } else if (st === 'herringbone') {
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const px = x + gx * tile, py = y + gy * tile;
        c.fillStyle = (gx + gy) % 2 === 0 ? c1 : c2;
        c.fillRect(px, py, tile, tile);
        c.strokeStyle = 'rgba(0,0,0,.13)'; c.lineWidth = 1;
        c.beginPath();
        if ((gx + gy) % 2 === 0) { c.moveTo(px, py + tile / 2); c.lineTo(px + tile, py + tile / 2); }
        else { c.moveTo(px + tile / 2, py); c.lineTo(px + tile / 2, py + tile); }
        c.stroke();
      }
    }
  } else if (st === 'tatami') {
    for (let gy = 0; gy < rows; gy += 2) {
      for (let gx = 0; gx < cols; gx += 2) {
        const px = x + gx * tile, py = y + gy * tile;
        c.fillStyle = c1; c.fillRect(px, py, tile * 2, tile * 2);
        c.strokeStyle = c2; c.lineWidth = 3; c.strokeRect(px + 1.5, py + 1.5, tile * 2 - 3, tile * 2 - 3);
        c.strokeStyle = 'rgba(0,0,0,.06)'; c.lineWidth = 1;
        for (let k = 6; k < tile * 2 - 4; k += 6) { c.beginPath(); c.moveTo(px + 4, py + k); c.lineTo(px + tile * 2 - 4, py + k); c.stroke(); }
      }
    }
  } else if (st === 'carpet') {
    c.fillStyle = c1; c.fillRect(x, y, W, H);
    c.fillStyle = c2; c.globalAlpha = 0.25;
    for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++) {
      if ((gx + gy) % 2 === 0) c.fillRect(x + gx * tile + 4, y + gy * tile + 4, tile - 8, tile - 8);
    }
    c.globalAlpha = 1;
  } else if (st === 'stone') {
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const px = x + gx * tile, py = y + gy * tile;
        c.fillStyle = (gx * 3 + gy * 5) % 2 === 0 ? c1 : c2;
        rrect(c, px + 2, py + 2, tile - 4, tile - 4, 6); c.fill();
        c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 1; c.stroke();
      }
    }
  } else if (st === 'checker' || st === 'marble') {
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const px = x + gx * tile, py = y + gy * tile;
        c.fillStyle = (gx + gy) % 2 === 0 ? c1 : c2;
        c.fillRect(px, py, tile, tile);
        c.strokeStyle = st === 'marble' ? 'rgba(15,118,110,.15)' : 'rgba(0,0,0,.07)';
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

  const gTop = c.createLinearGradient(0, y, 0, y + tile * 0.85);
  gTop.addColorStop(0, 'rgba(0,0,0,.34)');
  gTop.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = gTop;
  c.fillRect(x, y, W, tile * 0.85);
  // ขอบแสง 3D Bevel รอบพื้นสไตล์ Kenney
  c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 2;
  c.strokeRect(x + 1, y + 1, W - 2, H - 2);
  c.restore();
}

/** ── 2) วาดผนังด้านบน (10 ลาย) ── */
export function drawWall(c, meta = {}, x, y, w, h) {
  const st = meta.style || 'panel';
  const c1 = meta.c1 || '#f5e6c8';
  const c2 = meta.c2 || '#d4a373';
  c.save();
  c.fillStyle = c1;
  c.fillRect(x, y, w, h);

  if (st === 'panel' || st === 'wood') {
    for (let px = x; px < x + w; px += 22) { c.fillStyle = 'rgba(0,0,0,.07)'; c.fillRect(px, y, 1.5, h); }
    c.fillStyle = c2; c.fillRect(x, y + h - 18, w, 18);
    c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(x, y + h - 18, w, 2.5); c.fillRect(x, y + h - 3, w, 3);
  } else if (st === 'stripe') {
    for (let px = x; px < x + w; px += 28) { c.fillStyle = c2; c.globalAlpha = 0.28; c.fillRect(px, y, 12, h); }
    c.globalAlpha = 1; c.fillStyle = '#0f766e'; c.fillRect(x, y + h - 10, w, 10);
  } else if (st === 'brick') {
    const bh = 14, bw = 28;
    for (let row = 0; row * bh < h; row++) {
      const off = (row % 2) * (bw / 2);
      for (let bx = x - bw; bx < x + w; bx += bw) {
        c.fillStyle = (row + Math.floor(bx / bw)) % 2 === 0 ? c1 : c2;
        c.fillRect(bx + off + 1, y + row * bh + 1, bw - 2, bh - 2);
      }
    }
    c.fillStyle = '#451a03'; c.fillRect(x, y + h - 8, w, 8);
  } else if (st === 'dots' || st === 'floral' || st === 'sakura') {
    for (let py = y + 14; py < y + h - 14; py += 22) {
      for (let px = x + 14; px < x + w; px += 28) {
        c.fillStyle = c2;
        c.beginPath(); c.arc(px, py, st === 'dots' ? 3 : 4.2, 0, Math.PI * 2); c.fill();
        if (st !== 'dots') {
          c.fillStyle = '#fef08a'; c.beginPath(); c.arc(px, py, 1.5, 0, Math.PI * 2); c.fill();
        }
      }
    }
    c.fillStyle = c2; c.globalAlpha = 0.35; c.fillRect(x, y + h - 10, w, 10); c.globalAlpha = 1;
  } else if (st === 'ocean') {
    const gr = c.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, '#0284c7'); gr.addColorStop(1, '#0369a1');
    c.fillStyle = gr; c.fillRect(x, y, w, h);
    c.strokeStyle = 'rgba(186,230,253,.3)'; c.lineWidth = 1.5;
    for (let px = x + 18; px < x + w; px += 46) { c.beginPath(); c.arc(px, y + 26 + (px % 24), 4, 0, Math.PI * 2); c.stroke(); }
    c.fillStyle = '#0c4a6e'; c.fillRect(x, y + h - 10, w, 10);
  } else if (st === 'tech') {
    c.fillStyle = '#0f172a'; c.fillRect(x, y, w, h);
    c.strokeStyle = 'rgba(45, 212, 191, .28)'; c.lineWidth = 1.2;
    for (let px = x; px < x + w; px += 40) { c.beginPath(); c.moveTo(px, y); c.lineTo(px, y + h); c.stroke(); }
    c.fillStyle = '#14b8a6'; c.fillRect(x, y + h - 4, w, 4);
  } else if (st === 'starry') {
    const gr = c.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, '#0f172a'); gr.addColorStop(1, '#312e81');
    c.fillStyle = gr; c.fillRect(x, y, w, h);
    c.fillStyle = '#fef08a';
    for (let i = 0; i < 36; i++) {
      const sx = x + ((i * 79) % Math.max(1, w)), sy = y + ((i * 37) % Math.max(1, h - 14));
      c.fillRect(sx, sy, i % 3 === 0 ? 2.5 : 1.5, i % 3 === 0 ? 2.5 : 1.5);
    }
    c.fillStyle = '#1e1b4b'; c.fillRect(x, y + h - 8, w, 8);
  }
  // คานขอบผนังด้านบน 3D (Wall Top Cap สไตล์ Kenney) + เงาใต้คาน
  c.fillStyle = '#e7d5bc';
  c.fillRect(x, y, w, 9);
  c.fillStyle = 'rgba(0,0,0,.22)';
  c.fillRect(x, y + 9, w, 4);
  const wShade = c.createLinearGradient(0, y, 0, y + h);
  wShade.addColorStop(0, 'rgba(255,255,255,.12)');
  wShade.addColorStop(1, 'rgba(0,0,0,.14)');
  c.fillStyle = wShade;
  c.fillRect(x, y + 9, w, h - 9);
  c.restore();
}
/** ── 3) วาดหน้าต่าง (7 แบบ · กรอบ 3D ลึก + เปลี่ยนท้องฟ้าตามเวลาจริง) ── */
export function drawWindow(c, meta = {}, x, y, w, h, hour = new Date().getHours()) {
  const st = meta.style || 'classic';
  const frame = meta.frame || '#8b5a2b';
  const isNight = hour >= 19 || hour < 6;
  const isSunset = hour >= 16 && hour < 19;

  c.save();
  // เงาตกกระทบผนังใต้หน้าต่าง 3D
  c.fillStyle = 'rgba(0,0,0,.24)';
  rrect(c, x - 3, y + 6, w + 6, h + 4, 8);
  c.fill();
  const sky = c.createLinearGradient(0, y, 0, y + h);
  if (isNight) { sky.addColorStop(0, '#0f172a'); sky.addColorStop(1, '#1e3a8a'); }
  else if (isSunset) { sky.addColorStop(0, '#fb923c'); sky.addColorStop(1, '#fde047'); }
  else { sky.addColorStop(0, '#38bdf8'); sky.addColorStop(1, '#bae6fd'); }

  if (st === 'round') {
    const r = Math.min(w, h) / 2, cx = x + w / 2, cy = y + h / 2;
    c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fillStyle = sky; c.fill();
    c.lineWidth = 6; c.strokeStyle = frame; c.stroke();
    c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.45)';
    c.beginPath(); c.moveTo(cx - r + 4, cy); c.lineTo(cx + r - 4, cy); c.moveTo(cx, cy - r + 4); c.lineTo(cx, cy + r - 4); c.stroke();
  } else if (st === 'heart') {
    const cx = x + w / 2, cy = y + h * 0.56, r = Math.min(w, h) * 0.45;
    c.beginPath();
    c.moveTo(cx, cy + r * 0.75);
    c.bezierCurveTo(cx - r * 1.4, cy - r * 0.2, cx - r * 0.7, cy - r * 1.2, cx, cy - r * 0.35);
    c.bezierCurveTo(cx + r * 0.7, cy - r * 1.2, cx + r * 1.4, cy - r * 0.2, cx, cy + r * 0.75);
    c.fillStyle = sky; c.fill(); c.lineWidth = 5; c.strokeStyle = frame; c.stroke();
  } else {
    rrect(c, x, y, w, h, st === 'arch' || st === 'stained' ? w / 2.6 : 6);
    c.fillStyle = sky; c.fill();
    if (st === 'stained') {
      c.globalAlpha = 0.45;
      c.fillStyle = '#f43f5e'; c.fillRect(x + 4, y + 6, w / 2 - 4, h / 2 - 6);
      c.fillStyle = '#a855f7'; c.fillRect(x + w / 2, y + 6, w / 2 - 4, h / 2 - 6);
      c.fillStyle = '#facc15'; c.fillRect(x + 4, y + h / 2, w / 2 - 4, h / 2 - 4);
      c.fillStyle = '#2dd4bf'; c.fillRect(x + w / 2, y + h / 2, w / 2 - 4, h / 2 - 4);
      c.globalAlpha = 1;
    } else if (isNight) {
      c.fillStyle = '#fef08a'; c.beginPath(); c.arc(x + w * 0.72, y + h * 0.34, 6, 0, Math.PI * 2); c.fill();
    } else {
      c.fillStyle = isSunset ? '#fef08a' : '#fff'; c.globalAlpha = 0.85;
      c.beginPath(); c.arc(x + w * 0.3, y + h * 0.38, 7, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(x + w * 0.42, y + h * 0.38, 5, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
    }
    if (st === 'bay') {
      c.fillStyle = meta.curtain || '#bae6fd';
      c.fillRect(x + 2, y + 2, 10, h - 4); c.fillRect(x + w - 12, y + 2, 10, h - 4);
      c.fillStyle = '#16a34a'; c.beginPath(); c.arc(x + w * 0.5, y + h - 8, 6, 0, Math.PI * 2); c.fill();
    }
    c.lineWidth = 5; c.strokeStyle = frame; c.stroke();
    c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(x + w / 2, y + 2); c.lineTo(x + w / 2, y + h - 2); c.stroke();
    if (st !== 'modern') { c.beginPath(); c.moveTo(x + 2, y + h / 2); c.lineTo(x + w - 2, y + h / 2); c.stroke(); }
    c.fillStyle = frame; rrect(c, x - 4, y + h - 3, w + 8, 7, 3); c.fill();
  }
  c.restore();
}

/** ── 4) วาดเฟอร์นิเจอร์ / ต้นไม้ / ไฟ / พรม / ของแต่งทุกชนิด (80+ แบบ) ── */
export function drawFurniture(c, item, x, y, w, h, rot = 0, opts = {}) {
  const m = item?.asset_meta || {};
  const kind = m.kind || 'table';
  const c1 = m.c1 || '#b45309';
  const c2 = m.c2 || '#fde68a';
  const c3 = m.c3 || '#ffffff';
  const lit = !!opts.lit;

  c.save();
  const kImg = getKenneySprite(kind, rot);
  if (kImg) {
    // วาดภาพ 3D Kenney Isometric (ครบ 4 ทิศแท้ตาม rot 0..3)
    const padX = w * 0.16;
    const drawW = w + padX * 2;
    const ratio = kImg.naturalHeight / kImg.naturalWidth;
    const drawH = Math.max(h, drawW * ratio);
    const drawX = x - padX;
    const drawY = y + h - drawH + (item?.walkable ? 4 : 8);
    if (!item?.walkable && !item?.wall_only) {
      c.fillStyle = 'rgba(0,0,0,.18)';
      c.beginPath(); c.ellipse(x + w / 2, y + h - 4, w * 0.44, Math.max(6, h * 0.18), 0, 0, Math.PI * 2); c.fill();
    }
    c.drawImage(kImg, drawX, drawY, drawW, drawH);
    // ป้ายสัญลักษณ์แต่งตัวเหนือตู้เสื้อผ้าหลัก
    if (kind === 'wardrobe') {
      c.fillStyle = '#0f766e';
      rrect(c, x + w / 2 - 14, drawY - 4, 28, 14, 7); c.fill();
      c.fillStyle = '#fff'; c.font = 'bold 9px sans-serif'; c.textAlign = 'center';
      c.fillText('👔', x + w / 2, drawY + 6);
    }
    // รัศมีแสงไฟอุ่นสำหรับโคมไฟตอนเปิด
    if (lit && ['lamp', 'lantern', 'candles', 'nightstand', 'vanity'].includes(kind)) {
      glow(c, x + w / 2, drawY + drawH * 0.35, 44, 'rgba(254,240,138,.42)');
    }
    c.restore();
    return;
  }

  if (!item?.walkable && !item?.wall_only) {
    c.fillStyle = 'rgba(0,0,0,.22)';
    rrect(c, x + 4, y + h - 10, w - 6, 13, 6);
    c.fill();
  }
  if (rot === 3) { c.translate(x + w, y); c.scale(-1, 1); x = 0; y = 0; }

  switch (kind) {
    case 'wardrobe':
      rrect(c, x + 3, y - 16, w - 6, h + 12, 8); c.fillStyle = c1; c.fill(); c.strokeStyle = '#451a03'; c.lineWidth = 2; c.stroke();
      rrect(c, x + 8, y - 10, (w - 20) / 2, h - 2, 4); c.fillStyle = c2; c.fill();
      rrect(c, x + 12 + (w - 20) / 2, y - 10, (w - 20) / 2, h - 2, 4); c.fillStyle = c2; c.fill();
      c.fillStyle = '#f59e0b';
      c.beginPath(); c.arc(x + w / 2 - 5, y + h * 0.35, 3, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(x + w / 2 + 5, y + h * 0.35, 3, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#14b8a6'; rrect(c, x + w / 2 - 14, y - 22, 28, 12, 6); c.fill();
      c.fillStyle = '#fff'; c.font = 'bold 8px sans-serif'; c.textAlign = 'center'; c.fillText('👔', x + w / 2, y - 13);
      break;
    case 'bed': case 'bunk': case 'canopy':
      rrect(c, x + 3, y + 2, w - 6, h - 6, 8); c.fillStyle = c1; c.fill();
      rrect(c, x + 7, y + 8, w - 14, h * 0.35, 6); c.fillStyle = c3; c.fill();
      rrect(c, x + 6, y + h * 0.36, w - 12, h * 0.56, 6); c.fillStyle = c2; c.fill();
      c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x + 8, y + h * 0.38, w - 16, 6);
      if (kind === 'bunk') {
        c.fillStyle = '#78350f'; c.fillRect(x + w - 12, y + 4, 4, h - 10); c.fillRect(x + w - 20, y + 4, 4, h - 10);
        for (let ry = y + 14; ry < y + h - 12; ry += 12) c.fillRect(x + w - 20, ry, 12, 3);
      } else if (kind === 'canopy') {
        c.fillStyle = c3; c.globalAlpha = 0.7;
        c.fillRect(x + 4, y - 14, 7, h + 6); c.fillRect(x + w - 11, y - 14, 7, h + 6);
        rrect(c, x + 2, y - 18, w - 4, 12, 6); c.fill(); c.globalAlpha = 1;
      }
      break;
    case 'nightstand': case 'dresser': case 'vanity':
      rrect(c, x + 4, y + 2, w - 8, h - 6, 6); c.fillStyle = c1; c.fill();
      c.fillStyle = 'rgba(0,0,0,.15)'; c.fillRect(x + 8, y + h * 0.45, w - 16, 2);
      c.fillStyle = c2;
      c.beginPath(); c.arc(x + w / 2, y + h * 0.3, 2.5, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(x + w / 2, y + h * 0.68, 2.5, 0, Math.PI * 2); c.fill();
      if (kind === 'vanity') {
        c.fillStyle = '#e0f2fe'; c.strokeStyle = c2; c.lineWidth = 3;
        c.beginPath(); c.ellipse(x + w / 2, y - 10, w * 0.32, 14, 0, 0, Math.PI * 2); c.fill(); c.stroke();
        if (lit) glow(c, x + w / 2, y - 10, 34, 'rgba(254,240,138,.36)');
      } else if (kind === 'nightstand' && lit) {
        c.fillStyle = '#fef08a'; c.beginPath(); c.arc(x + w / 2, y - 4, 6, 0, Math.PI * 2); c.fill();
        glow(c, x + w / 2, y - 4, 28, 'rgba(254,240,138,.4)');
      }
      break;
    case 'sofa': case 'armchair':
      rrect(c, x + 2, y + 2, w - 4, h - 6, 10); c.fillStyle = c2; c.fill();
      rrect(c, x + 6, y + 10, w - 12, h - 18, 7); c.fillStyle = c1; c.fill();
      if (kind === 'sofa') { c.fillStyle = 'rgba(0,0,0,.1)'; c.fillRect(x + w / 2 - 1, y + 12, 2, h - 22); }
      break;
    case 'beanbag':
      c.fillStyle = c1; c.beginPath(); c.ellipse(x + w / 2, y + h * 0.56, w * 0.42, h * 0.38, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = c2; c.beginPath(); c.ellipse(x + w * 0.44, y + h * 0.46, w * 0.2, h * 0.14, -0.3, 0, Math.PI * 2); c.fill();
      break;
    case 'chair': case 'office_chair': case 'gaming_chair':
      rrect(c, x + 8, y + (kind === 'chair' ? 4 : -4), w - 16, h - (kind === 'chair' ? 10 : 2), 6); c.fillStyle = c1; c.fill();
      rrect(c, x + 10, y + h * 0.42, w - 20, h * 0.42, 4); c.fillStyle = c2; c.fill();
      if (kind === 'gaming_chair') { c.strokeStyle = c2; c.lineWidth = 2; c.strokeRect(x + 11, y - 1, w - 22, 16); }
      break;
    case 'table': case 'coffee_table': case 'desk': case 'dining':
      rrect(c, x + 4, y + 6, w - 8, h - 14, 7); c.fillStyle = c2; c.fill(); c.strokeStyle = c1; c.lineWidth = 2.5; c.stroke();
      c.fillStyle = c1; c.fillRect(x + 8, y + h - 8, 5, 6); c.fillRect(x + w - 13, y + h - 8, 5, 6);
      if (kind === 'dining') {
        c.fillStyle = '#fff'; c.beginPath(); c.arc(x + w * 0.32, y + h * 0.44, 6, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.arc(x + w * 0.68, y + h * 0.44, 6, 0, Math.PI * 2); c.fill();
      }
      break;
    case 'fireplace':
      rrect(c, x + 2, y - 12, w - 4, h + 8, 6); c.fillStyle = c1; c.fill();
      rrect(c, x + w * 0.24, y + 6, w * 0.52, h - 10, 12); c.fillStyle = '#1c1917'; c.fill();
      if (lit) {
        c.fillStyle = c2; c.beginPath(); c.arc(x + w / 2, y + h - 10, 10, Math.PI, 0); c.fill();
        c.fillStyle = '#fde047'; c.beginPath(); c.arc(x + w / 2, y + h - 10, 5.5, Math.PI, 0); c.fill();
        glow(c, x + w / 2, y + h - 12, 56, 'rgba(251,146,60,.45)');
      }
      break;
    case 'pc_desk': case 'lab_bench':
      rrect(c, x + 3, y + 6, w - 6, h - 12, 6); c.fillStyle = c1; c.fill();
      if (kind === 'pc_desk') {
        rrect(c, x + 10, y - 6, w - 20, 20, 4); c.fillStyle = '#0f172a'; c.fill(); c.strokeStyle = c2; c.lineWidth = 2; c.stroke();
        c.fillStyle = c3; c.globalAlpha = 0.65; c.fillRect(x + 14, y - 2, w - 28, 12); c.globalAlpha = 1;
      } else {
        // โต๊ะแล็บ SB Interlab พร้อมขวดทดลองเรืองแสง
        c.fillStyle = c2; rrect(c, x + 12, y - 6, 10, 18, 4); c.fill();
        c.fillStyle = c3; rrect(c, x + 28, y - 10, 12, 22, 4); c.fill();
        c.fillStyle = '#fde047'; c.beginPath(); c.arc(x + w - 18, y + 4, 7, 0, Math.PI * 2); c.fill();
        if (lit) glow(c, x + w / 2, y, 42, 'rgba(45,212,191,.35)');
      }
      break;
    case 'whiteboard':
      rrect(c, x + 4, y - 18, w - 8, h + 10, 5); c.fillStyle = c1; c.fill(); c.strokeStyle = c2; c.lineWidth = 3; c.stroke();
      c.fillStyle = '#ef4444'; c.fillRect(x + 12, y - 10, 14, 10);
      c.fillStyle = '#3b82f6'; c.fillRect(x + 30, y - 8, 22, 4);
      c.fillStyle = '#10b981'; c.fillRect(x + 30, y, 18, 4);
      break;
    case 'kitchen': case 'island': case 'stove':
      rrect(c, x + 2, y + 2, w - 4, h - 6, 6); c.fillStyle = c1; c.fill();
      c.fillStyle = c2; c.fillRect(x + 4, y + 4, w - 8, h * 0.45);
      if (kind === 'kitchen' || kind === 'stove') {
        c.fillStyle = '#1e293b';
        c.beginPath(); c.arc(x + w * 0.34, y + 13, 5, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.arc(x + w * 0.68, y + 13, 5, 0, Math.PI * 2); c.fill();
      }
      break;
    case 'fridge':
      rrect(c, x + 5, y - 16, w - 10, h + 12, 7); c.fillStyle = c1; c.fill(); c.strokeStyle = c2; c.lineWidth = 2; c.stroke();
      c.fillStyle = c2; c.fillRect(x + 6, y + 8, w - 12, 2); c.fillRect(x + w - 12, y - 6, 3, 10); c.fillRect(x + w - 12, y + 14, 3, 12);
      break;
    case 'bathtub': case 'bath_sink': case 'shower':
      rrect(c, x + 3, y + 2, w - 6, h - 6, 14); c.fillStyle = c1; c.fill(); c.strokeStyle = '#cbd5e1'; c.lineWidth = 2; c.stroke();
      rrect(c, x + 8, y + 7, w - 16, h - 16, 10); c.fillStyle = c2; c.fill();
      c.fillStyle = 'rgba(255,255,255,.75)';
      c.beginPath(); c.arc(x + w * 0.35, y + h * 0.45, 5, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(x + w * 0.55, y + h * 0.52, 4, 0, Math.PI * 2); c.fill();
      break;
    case 'tv': case 'tv_4k': case 'arcade': case 'jukebox':
      rrect(c, x + 4, y + (kind === 'tv' || kind === 'tv_4k' ? 10 : -14), w - 8, h + (kind === 'tv' || kind === 'tv_4k' ? -14 : 10), 6);
      c.fillStyle = c1; c.fill();
      rrect(c, x + 10, y - 10, w - 20, 24, 5); c.fillStyle = '#0f172a'; c.fill();
      c.fillStyle = lit ? c2 : '#334155'; rrect(c, x + 13, y - 7, w - 26, 18, 3); c.fill();
      if (lit && (kind === 'arcade' || kind === 'jukebox')) glow(c, x + w / 2, y, 40, 'rgba(168,85,247,.38)');
      break;
    case 'bookshelf': case 'hutch':
      rrect(c, x + 3, y - 14, w - 6, h + 10, 6); c.fillStyle = c1; c.fill();
      if (kind === 'bookshelf') {
        const cols = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#a855f7'];
        for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
          c.fillStyle = cols[(i + row * 2) % cols.length]; c.fillRect(x + 8 + i * ((w - 16) / 6), y - 8 + row * 14, (w - 22) / 6, 10);
        }
      } else {
        rrect(c, x + 10, y - 4, w - 20, h - 8, 5); c.fillStyle = c2; c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(x + w / 2, y + h * 0.45, 7, 0, Math.PI * 2); c.fill();
      }
      break;
    case 'drums':
      c.fillStyle = c1; c.beginPath(); c.arc(x + w * 0.5, y + h * 0.55, 14, 0, Math.PI * 2); c.fill();
      c.fillStyle = c2; c.beginPath(); c.arc(x + w * 0.5, y + h * 0.55, 10, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#facc15';
      c.beginPath(); c.ellipse(x + w * 0.22, y + h * 0.3, 10, 4, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(x + w * 0.78, y + h * 0.3, 10, 4, 0, 0, Math.PI * 2); c.fill();
      break;
    case 'bear': case 'teddy': case 'gold_bunny':
      c.fillStyle = c1;
      c.beginPath(); c.ellipse(x + w / 2, y + h * 0.62, w * 0.34, h * 0.3, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(x + w / 2, y + h * 0.28, w * 0.26, 0, Math.PI * 2); c.fill();
      if (kind === 'gold_bunny') {
        c.beginPath(); c.ellipse(x + w * 0.38, y + 2, 4, 10, -0.15, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(x + w * 0.62, y + 2, 4, 10, 0.15, 0, Math.PI * 2); c.fill();
        glow(c, x + w / 2, y + h / 2, 34, 'rgba(250,204,21,.4)');
      } else {
        c.beginPath(); c.arc(x + w * 0.28, y + h * 0.14, w * 0.1, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.arc(x + w * 0.72, y + h * 0.14, w * 0.1, 0, Math.PI * 2); c.fill();
        c.fillStyle = c2; c.beginPath(); c.arc(x + w / 2, y + h * 0.45, 4, 0, Math.PI * 2); c.fill();
      }
      break;
    case 'aquarium': case 'fishbowl':
      rrect(c, x + 3, y - 4, w - 6, h, kind === 'fishbowl' ? 20 : 7); c.fillStyle = '#0369a1'; c.fill();
      rrect(c, x + 7, y, w - 14, h - 10, kind === 'fishbowl' ? 16 : 4); c.fillStyle = c2; c.fill();
      c.fillStyle = '#fb923c'; c.beginPath(); c.ellipse(x + w * 0.45, y + h * 0.35, 5.5, 3, 0, 0, Math.PI * 2); c.fill();
      break;
    case 'coffee': case 'piano': case 'record':
      rrect(c, x + 3, y - 4, w - 6, h, 6); c.fillStyle = c1; c.fill();
      if (kind === 'piano') {
        c.fillStyle = c2; c.fillRect(x + 8, y + h * 0.32, w - 16, 11);
        c.fillStyle = '#0f172a'; for (let i = 0; i < 6; i++) c.fillRect(x + 12 + i * ((w - 24) / 6), y + h * 0.32, 3, 6);
      } else if (kind === 'record') {
        c.fillStyle = c2; c.beginPath(); c.arc(x + w / 2, y + h * 0.48, 12, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#ef4444'; c.beginPath(); c.arc(x + w / 2, y + h * 0.48, 4, 0, Math.PI * 2); c.fill();
      } else { c.fillStyle = c2; rrect(c, x + 10, y, 18, 16, 4); c.fill(); }
      break;
    case 'rug': case 'rug_bunny': case 'rug_woven': case 'rug_galaxy': case 'rug_checker': case 'rug_heart': case 'rug_cloud':
      if (kind === 'rug_bunny' || kind === 'rug_cloud') {
        c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w * 0.46, h * 0.44, 0, 0, Math.PI * 2);
        c.fillStyle = c1; c.fill(); c.strokeStyle = c2; c.lineWidth = 3; c.stroke();
      } else if (kind === 'rug_heart') {
        const cx = x + w / 2, cy = y + h * 0.56, r = Math.min(w, h) * 0.44;
        c.beginPath(); c.moveTo(cx, cy + r * 0.8);
        c.bezierCurveTo(cx - r * 1.4, cy - r * 0.2, cx - r * 0.7, cy - r * 1.2, cx, cy - r * 0.35);
        c.bezierCurveTo(cx + r * 0.7, cy - r * 1.2, cx + r * 1.4, cy - r * 0.2, cx, cy + r * 0.8);
        c.fillStyle = c1; c.fill(); c.strokeStyle = c2; c.lineWidth = 3; c.stroke();
      } else {
        rrect(c, x + 3, y + 3, w - 6, h - 6, 8); c.fillStyle = c1; c.fill();
        rrect(c, x + 9, y + 9, w - 18, h - 18, 4); c.strokeStyle = c2; c.lineWidth = 2; c.stroke();
      }
      break;
    case 'plant': case 'monstera': case 'cactus': case 'tulips': case 'sunflower': case 'hanging': case 'bonsai': case 'succulents': case 'lemon_tree': case 'xmas_tree':
      rrect(c, x + w * 0.28, y + h * 0.56, w * 0.44, h * 0.34, 5); c.fillStyle = '#b45309'; c.fill();
      c.fillStyle = c1;
      if (kind === 'xmas_tree') {
        c.beginPath(); c.moveTo(x + w / 2, y - 6); c.lineTo(x + w - 4, y + h * 0.62); c.lineTo(x + 4, y + h * 0.62); c.closePath(); c.fill();
        c.fillStyle = c2; c.beginPath(); c.arc(x + w / 2, y - 6, 4.5, 0, Math.PI * 2); c.fill();
        if (lit) glow(c, x + w / 2, y + h * 0.3, 46, 'rgba(250,204,21,.4)');
      } else {
        c.beginPath(); c.arc(x + w * 0.5, y + h * 0.36, Math.min(w, h) * 0.3, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.arc(x + w * 0.34, y + h * 0.45, Math.min(w, h) * 0.2, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.arc(x + w * 0.66, y + h * 0.45, Math.min(w, h) * 0.2, 0, Math.PI * 2); c.fill();
        if (['cactus', 'tulips', 'sunflower', 'lemon_tree'].includes(kind)) {
          c.fillStyle = c2;
          c.beginPath(); c.arc(x + w * 0.5, y + h * 0.26, 4.5, 0, Math.PI * 2); c.fill();
          c.beginPath(); c.arc(x + w * 0.36, y + h * 0.42, 3.5, 0, Math.PI * 2); c.fill();
        }
      }
      break;
    case 'lamp': case 'candles': case 'lantern': case 'fairy_lights': case 'moon_lamp': case 'neon_sign': case 'disco':
      if (kind === 'fairy_lights') {
        c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 1.5;
        c.beginPath(); c.moveTo(x + 4, y + h / 2); c.quadraticCurveTo(x + w / 2, y + h, x + w - 4, y + h / 2); c.stroke();
        for (let i = 0; i < 6; i++) {
          const lx = x + 10 + i * ((w - 20) / 5);
          c.fillStyle = i % 2 === 0 ? c1 : c2; c.beginPath(); c.arc(lx, y + h * 0.64, 3.5, 0, Math.PI * 2); c.fill();
          if (lit) glow(c, lx, y + h * 0.64, 18, 'rgba(254,240,138,.4)');
        }
      } else if (kind === 'neon_sign') {
        rrect(c, x + 4, y + 6, w - 8, h - 14, 8); c.fillStyle = '#0f172a'; c.fill();
        c.strokeStyle = lit ? c1 : '#475569'; c.lineWidth = 2.5; c.stroke();
        c.fillStyle = lit ? c2 : '#64748b'; c.font = '900 13px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('SB LAB', x + w / 2, y + h / 2);
        if (lit) glow(c, x + w / 2, y + h / 2, 48, 'rgba(45,212,191,.42)');
      } else if (kind === 'moon_lamp' || kind === 'disco') {
        c.fillStyle = c1; c.beginPath(); c.arc(x + w / 2, y + h * 0.45, 13, 0, Math.PI * 2); c.fill();
        c.fillStyle = c2; c.beginPath(); c.arc(x + w * 0.42, y + h * 0.38, 3, 0, Math.PI * 2); c.fill();
        if (lit) glow(c, x + w / 2, y + h * 0.45, 52, kind === 'disco' ? 'rgba(168,85,247,.48)' : 'rgba(254,249,195,.48)');
      } else {
        c.fillStyle = c2; c.fillRect(x + w / 2 - 2.5, y + 8, 5, h - 14);
        c.fillStyle = c1; c.beginPath(); c.arc(x + w / 2, y + 8, 9, 0, Math.PI * 2); c.fill();
        if (lit) glow(c, x + w / 2, y + 8, 48, 'rgba(254,240,138,.48)');
      }
      break;
    case 'plush':
      c.fillStyle = c1;
      c.beginPath(); c.ellipse(x + w * 0.38, y + 4, 4, 10, -0.2, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(x + w * 0.62, y + 4, 4, 10, 0.2, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(x + w / 2, y + h * 0.52, w * 0.32, 0, Math.PI * 2); c.fill();
      c.fillStyle = c2; rrect(c, x + w * 0.3, y + h * 0.72, w * 0.4, 7, 3); c.fill();
      break;
    case 'gifts': case 'globe': case 'trophy':
      rrect(c, x + 8, y + 8, w - 16, h - 14, 6); c.fillStyle = c1; c.fill();
      c.fillStyle = c2; c.fillRect(x + w / 2 - 3, y + 8, 6, h - 14);
      break;
    case 'painting': case 'clock': case 'calendar': case 'poster': case 'certificate': case 'dartboard': case 'wall_shelf': case 'mirror': case 'world_map':
      rrect(c, x + 4, y + 4, w - 8, h - 8, kind === 'dartboard' ? 20 : 5);
      c.fillStyle = c1; c.fill(); c.strokeStyle = '#78350f'; c.lineWidth = 2.5; c.stroke();
      c.fillStyle = c2;
      if (kind === 'dartboard') { c.beginPath(); c.arc(x + w / 2, y + h / 2, 7, 0, Math.PI * 2); c.fill(); }
      else if (kind === 'mirror') { c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(x + 10, y + 8, 4, h - 18); }
      else { c.fillRect(x + 10, y + 10, w - 20, h * 0.35); }
      break;
    default:
      rrect(c, x + 4, y + 6, w - 8, h - 12, 6); c.fillStyle = c1; c.fill();
      break;
  }
  c.restore();
}

/** ── 5) สร้าง Data URL พรีวิวไอเทม (ใช้ในร้านค้า & โหมดตกแต่ง) ── */
export function renderItemPreview(item, size = 72) {
  const kind = item?.asset_meta?.kind;
  if (kind && KENNEY_MAP[kind]) return `img/room/k/${KENNEY_MAP[kind]}_SE.png`;
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const c = cv.getContext('2d');
  const cat = item?.category || 'furniture';
  if (cat === 'floor') drawFloor(c, item.asset_meta, 6, 6, 2, 2, (size - 12) / 2);
  else if (cat === 'wall') drawWall(c, item.asset_meta, 6, 8, size - 12, size - 16);
  else if (cat === 'window') drawWindow(c, item.asset_meta, 10, 12, size - 20, size - 24, 14);
  else if (['hair', 'face', 'top', 'bottom', 'shoes', 'hat', 'glasses', 'acc', 'back', 'vibe'].includes(cat)) {
    const ic = item?.asset_meta?.ic || { hair: '💇', face: '😊', top: '👕', bottom: '👖', shoes: '👟', hat: '🎩', glasses: '👓', acc: '🎀', back: '🎒', vibe: '✨' }[cat] || '✨';
    c.fillStyle = 'rgba(15,118,110,.14)';
    rrect(c, 6, 6, size - 12, size - 12, 14); c.fill();
    c.font = '32px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(ic, size / 2, size / 2 + 2);
  } else {
    drawFurniture(c, item, 10, 20, size - 20, size - 28, 0, { lit: true });
  }
  return cv.toDataURL();
}
