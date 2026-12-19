// js/views/lab_avatar.js — 🐰 Multi-Layer Pixar 3D Mascot Bunny Renderer (แยก Layer: Aura → Body/Color Tint → Hat → Nameplate)
// ใช้ร่วมกันทั้งห้องรอ Dropship (labmystery.js) และในสนาม 3.5D (lab_engine.js)

export const PLAYER_COLORS = [
  { id: 'mint',   hex: '#00c3b3', th: 'มิ้นต์ SB',   en: 'SB Mint' },
  { id: 'cyan',   hex: '#0ea5e9', th: 'ไซแอน',      en: 'Cyan' },
  { id: 'purple', hex: '#8b5cf6', th: 'ม่วงนีออน',  en: 'Neon Purple' },
  { id: 'gold',   hex: '#f59e0b', th: 'ทองแชมป์',   en: 'Gold' },
  { id: 'rose',   hex: '#f43f5e', th: 'โรสเรด',     en: 'Rose' },
  { id: 'lime',   hex: '#22c55e', th: 'เขียวมะนาว', en: 'Lime' },
  { id: 'orange', hex: '#f97316', th: 'ส้มแครอท',   en: 'Carrot' },
  { id: 'pink',   hex: '#ec4899', th: 'ชมพูซากุระ', en: 'Sakura' },
  { id: 'indigo', hex: '#6366f1', th: 'ครามแล็บ',   en: 'Indigo' },
  { id: 'white',  hex: '#e2e8f0', th: 'ขาวบริสุทธิ์', en: 'Lab White' },
];

export const PLAYER_HATS = [
  { id: 'none',    ic: '✨', th: 'ไม่ใส่หมวก', en: 'None' },
  { id: 'crown',   ic: '👑', th: 'มงกุฎทอง',   en: 'Crown' },
  { id: 'goggles', ic: '🥽', th: 'แว่นแล็บ',    en: 'Goggles' },
  { id: 'shades',  ic: '😎', th: 'แว่นดำคูล',   en: 'Shades' },
  { id: 'sprout',  ic: '🌱', th: 'ต้นอ่อน',     en: 'Sprout' },
  { id: 'halo',    ic: '😇', th: 'วงแหวนฟ้า',   en: 'Halo' },
  { id: 'beanie',  ic: '🧢', th: 'หมวกแก๊ป',    en: 'Cap' },
  { id: 'chef',    ic: '👨‍🍳', th: 'หมวกเชฟ',    en: 'Chef' },
];

export const PLAYER_AURAS = [
  { id: 'ring',    ic: '⭕', th: 'วงแหวนสี',   en: 'Ring' },
  { id: 'sparkle', ic: '✨', th: 'ประกายดาว',  en: 'Sparkle' },
  { id: 'fire',    ic: '🔥', th: 'ไฟสปีด',     en: 'Flame' },
  { id: 'frost',   ic: '❄️', th: 'น้ำแข็ง',    en: 'Frost' },
  { id: 'neon',    ic: '💜', th: 'คลื่นนีออน', en: 'Neon' },
];

// โหลด Sprite Pixar 3D Mascot แชร์ร่วมกันทั่วแอป
const sprites = { crew: null, imp: null, ghost: null };
export function getMascotSprites() {
  if (!sprites.crew) {
    const mk = (src) => { const img = new Image(); const o = { img, ok: false }; img.onload = () => { o.ok = true; }; img.src = src; return o; };
    sprites.crew = mk('img/lm/sprite-bunny-crew.png');
    sprites.imp = mk('img/lm/sprite-bunny-imp.png');
    sprites.ghost = mk('img/lm/sprite-bunny-ghost.png');
  }
  return sprites;
}

const tintCache = new Map();
function hexToRgb(hex) {
  const h = String(hex || '#00c3b3').replace('#', '');
  return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 195, parseInt(h.slice(4, 6), 16) || 179];
}

/** Layer 1 Tint: ย้อมสีผ้าพันคอ + ขอบเสื้อแล็บตามสีประจำตัว 10 สี (ขนกระต่ายขาวฟูคงเดิม 100%) */
export function getColoredCrewSprite(baseImg, hex) {
  const key = String(hex || '#00c3b3').toLowerCase();
  if (key === '#00c3b3') return baseImg;
  if (tintCache.has(key)) return tintCache.get(key);
  try {
    const w = baseImg.naturalWidth || 256, h = baseImg.naturalHeight || 256;
    const oc = document.createElement('canvas'); oc.width = w; oc.height = h;
    const octx = oc.getContext('2d');
    octx.drawImage(baseImg, 0, 0, w, h);
    const id = octx.getImageData(0, 0, w, h), d = id.data;
    const [tr, tg, tb] = hexToRgb(key);
    const yStart = Math.floor(h * 0.48);
    for (let y = yStart; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] < 20) continue;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (g > r + 15 && b > r + 5) {
          const lum = (0.30 * r + 0.59 * g + 0.11 * b) / 182;
          d[i] = Math.min(255, Math.round(tr * lum));
          d[i + 1] = Math.min(255, Math.round(tg * lum));
          d[i + 2] = Math.min(255, Math.round(tb * lum));
        }
      }
    }
    octx.putImageData(id, 0, 0);
    tintCache.set(key, oc);
    return oc;
  } catch { return baseImg; }
}

/** Layer 0: วาดออร่าใต้เท้า (Aura Layer) */
function drawAuraLayer(ctx, aura, suit, now, isMe) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.58)';
  ctx.beginPath(); ctx.ellipse(0, 23, 21, 7.5, 0, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = suit; ctx.lineWidth = isMe ? 3 : 2.2;
  ctx.beginPath(); ctx.ellipse(0, 23, 24, 9, 0, 0, Math.PI * 2); ctx.stroke();

  if (aura === 'sparkle') {
    for (let i = 0; i < 4; i++) {
      const a = now / 450 + i * 1.57;
      const sx = Math.cos(a) * 28, sy = 16 + Math.sin(a) * 10;
      ctx.fillStyle = i % 2 ? '#fde047' : '#ffffff';
      ctx.beginPath(); ctx.arc(sx, sy, 2.8, 0, Math.PI * 2); ctx.fill();
    }
  } else if (aura === 'fire') {
    for (let i = 0; i < 5; i++) {
      const a = now / 280 + i * 1.25;
      ctx.fillStyle = i % 2 ? 'rgba(249,115,22,.72)' : 'rgba(250,204,21,.75)';
      ctx.beginPath(); ctx.arc(Math.cos(a) * 22, 18 - ((now / 18 + i * 7) % 14), 3.6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (aura === 'frost') {
    ctx.strokeStyle = 'rgba(125,211,252,.78)'; ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.ellipse(0, 23, 29 + Math.sin(now / 260) * 2, 11, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (aura === 'neon') {
    const r = 24 + ((now / 18) % 14);
    ctx.strokeStyle = suit; ctx.globalAlpha = Math.max(0, 1 - (r - 24) / 14); ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(0, 23, r, r * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

/** Layer 2: วาดหมวก/แว่นแยก Layer บนหัวกระต่าย (ขยับเอียงและเด้งตามหัวอัตโนมัติ!) */
function drawHatLayer(ctx, hat, suit, now) {
  if (!hat || hat === 'none') return;
  ctx.save();
  if (hat === 'crown') {
    ctx.translate(0, -56);
    ctx.fillStyle = '#fbbf24'; ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-13, 6); ctx.lineTo(-15, -7); ctx.lineTo(-6, 0); ctx.lineTo(0, -10); ctx.lineTo(6, 0); ctx.lineTo(15, -7); ctx.lineTo(13, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(0, 1, 2.4, 0, Math.PI * 2); ctx.fill();
  } else if (hat === 'goggles') {
    ctx.translate(1, -48);
    ctx.fillStyle = 'rgba(56, 189, 248, .55)'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.roundRect(-14, -5, 13, 10, 4); ctx.roundRect(1, -5, 13, 10, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(-11, -3, 4, 2.5); ctx.fillRect(4, -3, 4, 2.5);
  } else if (hat === 'shades') {
    ctx.translate(2, -39);
    ctx.fillStyle = '#09111f'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(-15, -4, 13, 8, 2.5); ctx.roundRect(1, -4, 13, 8, 2.5); ctx.fill(); ctx.stroke();
    ctx.fillRect(-2, -2, 3, 2);
  } else if (hat === 'sprout') {
    ctx.translate(0, -56);
    const sway = Math.sin(now / 260) * 0.14;
    ctx.rotate(sway);
    ctx.strokeStyle = '#15803d'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.quadraticCurveTo(2, -4, 0, -10); ctx.stroke();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath(); ctx.ellipse(-7, -9, 7, 4, -0.4, 0, Math.PI * 2); ctx.ellipse(7, -10, 7, 4, 0.4, 0, Math.PI * 2); ctx.fill();
  } else if (hat === 'halo') {
    ctx.translate(0, -68 + Math.sin(now / 280) * 2.5);
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3.2;
    ctx.shadowColor = '#facc15'; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 4.5, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (hat === 'beanie') {
    ctx.translate(0, -54);
    ctx.fillStyle = suit; ctx.strokeStyle = '#09111f'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 4, 15, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.roundRect(2, 1, 16, 4.5, 2); ctx.fill();
  } else if (hat === 'chef') {
    ctx.translate(0, -56);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(-8, -5, 7, 0, Math.PI * 2); ctx.arc(0, -9, 8.5, 0, Math.PI * 2); ctx.arc(8, -5, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillRect(-11, -3, 22, 9); ctx.strokeRect(-11, -3, 22, 9);
  }
  ctx.restore();
}

/** เรนเดอร์ตัวละคร SB Mascot ครบทุก Layer (0: Aura, 1: Pixar 3D Mascot+Tint, 2: Hat, 3: Nameplate+Mic) */
export function drawLayeredMascot(ctx, p, { now, dt = 0.016, size = 78, showImpArt = false, talking = false, isImpView = false, prefix = '' } = {}) {
  const sp = getMascotSprites();
  const suit = p.color || '#00c3b3';
  const speed = Math.hypot(p.vx || 0, p.vy || 0);
  const moving = speed > 10;
  const stride = moving ? Math.sin(p.walkPhase || now / 80) : 0;
  const breathe = Math.sin(now / 340 + (p.slot || 0) * 1.1);
  const targetLean = moving ? Math.max(-0.15, Math.min(0.15, (p.vx || 0) / 300 * 0.11 + stride * 0.06)) : breathe * 0.02;
  p.lean = (p.lean || 0) + (targetLean - (p.lean || 0)) * Math.min(1, dt * 11);

  const sx = moving ? 1 + Math.abs(stride) * 0.065 : 1 + breathe * 0.024;
  const sy = moving ? 1 - Math.abs(stride) * 0.055 : 1 - breathe * 0.02;
  const hopY = p.alive !== false ? (moving ? -Math.abs(stride) * 6.2 : 0) : Math.sin(now / 210 + (p.slot || 0)) * 6.5;

  ctx.save();
  ctx.translate(p.x, p.y);

  // คลื่นเสียงไมค์สด
  if (talking) {
    const wr = 26 + ((now / 14) % 20);
    ctx.strokeStyle = p.alive !== false ? `rgba(16, 185, 129, ${(1 - (wr - 26) / 20).toFixed(2)})` : `rgba(168, 85, 247, ${(1 - (wr - 26) / 20).toFixed(2)})`;
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.ellipse(0, 22, wr, wr * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
  }

  // Layer 0: Aura & Shadow
  drawAuraLayer(ctx, p.aura || 'ring', suit, now, !!p.me);

  // Layer 1 + Layer 2 (Transform ร่วมกันให้หมวกเด้งและเอียงติดหัวเนียนกริบ!)
  const useImp = showImpArt && sp.imp.ok;
  const spr = p.alive === false && sp.ghost.ok
    ? sp.ghost.img
    : useImp
      ? sp.imp.img
      : sp.crew.ok
        ? getColoredCrewSprite(sp.crew.img, suit)
        : null;

  ctx.save();
  ctx.translate(0, 22 + hopY);
  ctx.rotate(p.lean);
  const dirFlip = useImp ? -(p.face || 1) : (p.face || 1);
  ctx.scale(sx * dirFlip, sy);
  if (p.alive === false) ctx.globalAlpha = 0.74;

  if (spr) ctx.drawImage(spr, -size / 2, -size + 4, size, size);
  else { ctx.fillStyle = suit; ctx.beginPath(); ctx.arc(0, -24, 18, 0, Math.PI * 2); ctx.fill(); }

  // Layer 2: หมวก/ของแต่งหัว (ไม่ทับแว่นของร่างสายลับหรือวงแหวนของร่างผี)
  if (p.alive !== false && !(useImp && (p.hat === 'shades' || p.hat === 'goggles'))) {
    drawHatLayer(ctx, p.hat, suit, now);
  }
  ctx.restore();

  // Layer 3: ป้ายชื่อ 3.5D + จุดสีประจำตัวบนหัว (สายลับเห็นชื่อกันเองเป็นสีแดงสด #ff3b5c!)
  const isRedImp = p.role === 'imp' && isImpView;
  ctx.font = '800 12.5px Prompt, sans-serif'; ctx.textAlign = 'center';
  const label = (talking ? '🎙️ ' : '') + (isRedImp ? '🕵️ ' : '') + prefix + p.name;
  const tw = ctx.measureText(label).width + 26;
  const ny = p.hat && p.hat !== 'none' ? -82 : -74;
  ctx.fillStyle = talking ? 'rgba(6, 78, 59, .88)' : (isRedImp ? 'rgba(69, 10, 26, .88)' : 'rgba(7, 15, 28, .82)');
  ctx.beginPath(); ctx.roundRect(-tw / 2, ny, tw, 22, 11); ctx.fill();
  ctx.strokeStyle = talking ? '#34d399' : (isRedImp ? '#ff3b5c' : suit);
  ctx.lineWidth = isRedImp ? 2 : 1.6; ctx.stroke();
  ctx.fillStyle = isRedImp ? '#ff3b5c' : suit;
  ctx.beginPath(); ctx.arc(-tw / 2 + 10, ny + 11, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = isRedImp ? '#ff3b5c' : '#f8fafc';
  ctx.fillText(label, 5, ny + 15);
  ctx.restore();
}
