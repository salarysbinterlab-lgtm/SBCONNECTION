// js/views/room_avatar.js — 🚪 My Room Phase 5: Layered Paper-Doll 2.5D Avatar Engine & Wardrobe Studio
//   · โหมด 1: 🐰 น้องกระต่าย SB (ค่าเริ่มต้นทุกคน)
//   · โหมด 2: 🧑 ตัวละครคน Cozy 2.5D (ชาย/หญิง/Neutral · ความสูง เตี้ย/ปกติ/สูง · สีผิว · หน้า · ทรงผม+สี · เสื้อ+สี · กางเกง/กระโปรง+สี · รองเท้า · หมวก)
//   · แสดงชื่อเล่น (nick) ลอยบนหัว + รองรับวงแสงไมค์ (Phase 6) + ฟองคำพูด/สติ๊กเกอร์
import { rpc } from '../core/api.js';
import { L, esc, modal, report } from '../core/ui.js';

const SKINS = ['#fde2c8', '#f5cba7', '#e0ac69', '#c68642', '#8d5524'];
const HAIR_COLORS = ['#1e1b18', '#5c3a21', '#b45309', '#f59e0b', '#be123c', '#0f766e', '#6d28d9'];
const CLOTH_COLORS = ['#14b8a6', '#3b82f6', '#ec4899', '#f59e0b', '#8b5cf6', '#ef4444', '#1e293b', '#f8fafc'];
const FACES = [
  ['happy', '😊 ยิ้มสดใส'],
  ['wink', '😉 ขยิบตา'],
  ['cool', '😎 สุดคูล'],
  ['cozy', '😌 ละมุน'],
];
const HEIGHTS = [
  [0.88, 'เตี้ย (0.88×)'],
  [1.00, 'ปกติ (1.00×)'],
  [1.12, 'สูง (1.12×)'],
];

function drawHat(c, hatCode, headY) {
  if (!hatCode) return;
  if (hatCode === 'hat_bunny_ears') {
    c.fillStyle = '#ffffff'; c.strokeStyle = '#cbd5e1'; c.lineWidth = 1.2;
    c.beginPath(); c.ellipse(-6, headY - 14, 3.6, 9, -0.15, 0, Math.PI * 2); c.fill(); c.stroke();
    c.beginPath(); c.ellipse(6, headY - 14, 3.6, 9, 0.15, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#fda4af';
    c.beginPath(); c.ellipse(-6, headY - 13.5, 1.7, 5.5, -0.15, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(6, headY - 13.5, 1.7, 5.5, 0.15, 0, Math.PI * 2); c.fill();
  } else if (hatCode === 'hat_headset') {
    c.strokeStyle = '#1e293b'; c.lineWidth = 3.2;
    c.beginPath(); c.arc(0, headY - 1, 13.5, Math.PI, 0); c.stroke();
    c.fillStyle = '#06b6d4';
    c.beginPath(); c.roundRect(-16, headY - 4, 4.5, 9, 2); c.fill();
    c.beginPath(); c.roundRect(11.5, headY - 4, 4.5, 9, 2); c.fill();
  } else if (hatCode === 'hat_crown_gold') {
    c.fillStyle = '#facc15'; c.strokeStyle = '#a16207'; c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(-9, headY - 9); c.lineTo(-10, headY - 18); c.lineTo(-4, headY - 13);
    c.lineTo(0, headY - 20); c.lineTo(4, headY - 13); c.lineTo(10, headY - 18);
    c.lineTo(9, headY - 9); c.closePath(); c.fill(); c.stroke();
  } else if (hatCode === 'hat_straw') {
    c.fillStyle = '#fde047'; c.strokeStyle = '#ca8a04'; c.lineWidth = 1.3;
    c.beginPath(); c.ellipse(0, headY - 9, 17, 4.5, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.beginPath(); c.arc(0, headY - 10, 9.5, Math.PI, 0); c.fill(); c.stroke();
    c.fillStyle = '#dc2626'; c.fillRect(-9, headY - 12, 18, 2.5);
  }
}

/** วาดตัวละคร (น้องกระต่าย SB หรือ คนแต่งตัว 8 ส่วน) แบบตั้งตรง Billboard พร้อมชื่อเล่นบนหัว */
export function drawRoomCharacter(c, x, y, nick, av = {}, opts = {}) {
  const { walk = 0, facing = 1, pose = 'idle', isMe = false, micOn = false } = opts;
  const mode = av?.mode === 'human' ? 'human' : 'bunny';
  const s = Math.max(0.85, Math.min(1.15, Number(av?.height_scale || 1)));
  const bob = pose === 'walk' ? Math.abs(Math.sin(walk * 10)) * 4.5 : Math.sin(performance.now() / 420) * 1.3;
  const legOff = pose === 'walk' ? Math.sin(walk * 10) * 3.5 : 0;

  c.save();
  c.translate(x, y);

  // วงแสงไมค์ (Phase 6 Voice Indicator)
  if (micOn) {
    c.strokeStyle = 'rgba(16, 185, 129, .85)';
    c.lineWidth = 2.5;
    c.beginPath(); c.ellipse(0, 2, 18 * s + Math.sin(performance.now() / 120) * 2.5, 8 * s, 0, 0, Math.PI * 2); c.stroke();
  }

  // เงาใต้เท้า
  c.fillStyle = 'rgba(0,0,0,.28)';
  c.beginPath(); c.ellipse(0, 2, 13 * s, 5.5 * s, 0, 0, Math.PI * 2); c.fill();

  c.translate(0, -bob);
  c.save();
  c.scale(facing * s, s);

  if (mode === 'bunny') {
    // ── 🐰 โหมดน้องกระต่าย SB ──
    c.fillStyle = '#f8fafc';
    c.beginPath(); c.ellipse(-5, -3 + legOff, 4, 4.5, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(5, -3 - legOff, 4, 4.5, 0, 0, Math.PI * 2); c.fill();

    c.fillStyle = '#ffffff'; c.strokeStyle = '#cbd5e1'; c.lineWidth = 1.4;
    c.beginPath(); c.ellipse(0, -14, 12, 11, 0, 0, Math.PI * 2); c.fill(); c.stroke();

    c.fillStyle = '#14b8a6';
    c.beginPath(); c.ellipse(0, -20, 10.5, 3.8, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#0d9488';
    c.beginPath(); c.moveTo(4, -19); c.lineTo(9, -11); c.lineTo(3, -12); c.closePath(); c.fill();

    const earWig = pose === 'walk' ? Math.sin(walk * 10) * 0.08 : 0;
    c.save(); c.translate(-6, -37); c.rotate(-0.15 + earWig);
    c.fillStyle = '#ffffff'; c.strokeStyle = '#cbd5e1';
    c.beginPath(); c.ellipse(0, 0, 4.2, 10, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#fda4af'; c.beginPath(); c.ellipse(0, 0.5, 2, 6.2, 0, 0, Math.PI * 2); c.fill();
    c.restore();

    c.save(); c.translate(6, -37); c.rotate(0.15 - earWig);
    c.fillStyle = '#ffffff'; c.strokeStyle = '#cbd5e1';
    c.beginPath(); c.ellipse(0, 0, 4.2, 10, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#fda4af'; c.beginPath(); c.ellipse(0, 0.5, 2, 6.2, 0, 0, Math.PI * 2); c.fill();
    c.restore();

    c.fillStyle = '#ffffff'; c.strokeStyle = '#cbd5e1';
    c.beginPath(); c.ellipse(0, -28, 13.5, 11.5, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#0f172a';
    c.beginPath(); c.arc(-4.6, -28.5, 2.2, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(4.6, -28.5, 2.2, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fff';
    c.beginPath(); c.arc(-4, -29.2, 0.8, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(5.2, -29.2, 0.8, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(253, 164, 175, .75)';
    c.beginPath(); c.ellipse(-8.5, -25.5, 2.6, 1.4, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(8.5, -25.5, 2.6, 1.4, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fb7185';
    c.beginPath(); c.ellipse(0, -26.5, 1.5, 1, 0, 0, Math.PI * 2); c.fill();
    if (av?.hat && av.hat !== 'hat_bunny_ears') drawHat(c, av.hat, -30);
  } else {
    // ── 🧑 โหมดตัวละครคน Cozy 2.5D (8 เลเยอร์ครบ) ──
    const skin = av.skin || '#fde2c8';
    const hairCol = av.hair_color || '#2c1e16';
    const topCol = av.top_color || '#14b8a6';
    const botCol = av.bottom_color || '#1e3a8a';
    const hair = av.hair || 'hair_short_neat';
    const top = av.top || 'top_tee_basic';
    const bot = av.bottom || 'bottom_jeans';
    const shoes = av.shoes || 'shoes_sneaker';
    const face = av.face || 'happy';
    const isFem = av.gender === 'female';

    // ผมหลัง (สำหรับผมยาว / แกละคู่)
    if (hair === 'hair_long_wave' || hair === 'hair_twintail') {
      c.fillStyle = hairCol;
      if (hair === 'hair_long_wave') {
        c.beginPath(); c.roundRect(-13, -36, 26, 26, 10); c.fill();
      } else {
        c.beginPath(); c.ellipse(-13, -24, 5, 11, 0.15, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(13, -24, 5, 11, -0.15, 0, Math.PI * 2); c.fill();
      }
    }

    // 1) รองเท้า & ขา
    const shoeCol = shoes === 'shoes_boots' ? '#78350f' : '#f8fafc';
    c.fillStyle = shoeCol; c.strokeStyle = '#1e293b'; c.lineWidth = 1.1;
    c.beginPath(); c.roundRect(-7.5, -5 + legOff, 6, 5.5, 2.5); c.fill(); c.stroke();
    c.beginPath(); c.roundRect(1.5, -5 - legOff, 6, 5.5, 2.5); c.fill(); c.stroke();

    // 2) กางเกง / กระโปรง
    c.fillStyle = botCol;
    if (bot === 'bottom_skirt' || top === 'top_dress_pastel') {
      c.fillStyle = top === 'top_dress_pastel' ? topCol : botCol;
      c.beginPath();
      c.moveTo(-8, -14); c.lineTo(8, -14); c.lineTo(11, -4); c.lineTo(-11, -4); c.closePath();
      c.fill();
    } else if (bot === 'bottom_shorts') {
      c.fillStyle = skin;
      c.fillRect(-6.5, -9 + legOff * 0.5, 4.5, 5);
      c.fillRect(2, -9 - legOff * 0.5, 4.5, 5);
      c.fillStyle = botCol;
      c.beginPath(); c.roundRect(-8, -15, 16, 7.5, 3); c.fill();
    } else {
      c.fillRect(-7, -14 + legOff * 0.4, 5.5, 10);
      c.fillRect(1.5, -14 - legOff * 0.4, 5.5, 10);
    }

    // 3) แขน + เสื้อ
    const bodyW = isFem ? 16 : 18;
    const armSw = pose === 'walk' ? Math.sin(walk * 10) * 2.5 : 0;
    c.fillStyle = skin;
    c.beginPath(); c.roundRect(-bodyW / 2 - 4, -23 - armSw, 4, 11, 2); c.fill();
    c.beginPath(); c.roundRect(bodyW / 2, -23 + armSw, 4, 11, 2); c.fill();

    c.fillStyle = top === 'top_lab_coat' ? '#ffffff' : top === 'top_suit_exec' ? '#1e293b' : topCol;
    c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 1.1;
    c.beginPath(); c.roundRect(-bodyW / 2, -25, bodyW, 13, 4); c.fill(); c.stroke();
    if (top === 'top_lab_coat') {
      c.fillStyle = '#14b8a6'; c.fillRect(-2.5, -24, 5, 11);
    } else if (top === 'top_suit_exec') {
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-3.5, -25); c.lineTo(3.5, -25); c.lineTo(0, -17); c.closePath(); c.fill();
      c.fillStyle = '#ef4444'; c.fillRect(-1, -22, 2, 6);
    } else if (top === 'top_hoodie_cozy') {
      c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.roundRect(-5, -17, 10, 4, 2); c.fill();
    }

    // 4) หัว + สีผิว + ใบหน้า
    c.fillStyle = skin; c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 1.2;
    c.beginPath(); c.arc(0, -33, 11.5, 0, Math.PI * 2); c.fill(); c.stroke();

    // ตา + ปาก
    c.fillStyle = '#0f172a';
    if (face === 'cool') {
      c.fillRect(-8, -35, 6.5, 3.8); c.fillRect(1.5, -35, 6.5, 3.8); c.fillRect(-1.5, -34, 3, 1.4);
    } else if (face === 'cozy') {
      c.strokeStyle = '#0f172a'; c.lineWidth = 1.6;
      c.beginPath(); c.arc(-4.2, -33, 2.2, 0.2, Math.PI - 0.2); c.stroke();
      c.beginPath(); c.arc(4.2, -33, 2.2, 0.2, Math.PI - 0.2); c.stroke();
    } else {
      c.beginPath(); c.arc(-4.2, -33.2, 1.9, 0, Math.PI * 2); c.fill();
      if (face === 'wink') {
        c.strokeStyle = '#0f172a'; c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(2.4, -33.2); c.lineTo(6.2, -33.2); c.stroke();
      } else {
        c.beginPath(); c.arc(4.2, -33.2, 1.9, 0, Math.PI * 2); c.fill();
      }
    }
    if (isFem) {
      c.fillStyle = 'rgba(251, 113, 133, .45)';
      c.beginPath(); c.ellipse(-7, -30.5, 2.2, 1.2, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(7, -30.5, 2.2, 1.2, 0, 0, Math.PI * 2); c.fill();
    }
    c.strokeStyle = '#7c2d12'; c.lineWidth = 1.3;
    c.beginPath(); c.arc(0, -29.5, 2.4, 0.15, Math.PI - 0.15); c.stroke();

    // 5) ทรงผมด้านหน้า
    c.fillStyle = hairCol;
    if (hair === 'hair_spiky_cool') {
      c.beginPath();
      c.moveTo(-12, -35); c.lineTo(-9, -46); c.lineTo(-3, -42); c.lineTo(1, -48);
      c.lineTo(6, -42); c.lineTo(11, -45); c.lineTo(12, -35);
      c.arc(0, -35, 12, 0, Math.PI, true); c.closePath(); c.fill();
    } else if (hair === 'hair_bob_cute') {
      c.beginPath(); c.arc(0, -35, 12.6, Math.PI * 0.92, Math.PI * 0.08); c.fill();
      c.fillRect(-12.5, -36, 4.5, 11); c.fillRect(8, -36, 4.5, 11);
    } else {
      c.beginPath(); c.arc(0, -35.5, 12.2, Math.PI * 0.95, Math.PI * 0.05); c.fill();
      c.beginPath(); c.roundRect(-11.5, -42, 23, 7, 4); c.fill();
    }

    // 6) หมวก / เครื่องประดับ
    drawHat(c, av.hat, -35);
  }
  c.restore();

  // ป้ายชื่อเล่นลอยบนหัว
  if (nick) {
    c.font = '700 11.5px "Noto Sans Thai", system-ui, sans-serif';
    const tw = Math.max(36, c.measureText(nick).width + 14);
    const ty = -55 * s;
    c.fillStyle = isMe ? 'rgba(15, 118, 110, .92)' : 'rgba(15, 23, 42, .82)';
    c.beginPath(); c.roundRect(-tw / 2, ty - 11, tw, 20, 10); c.fill();
    c.strokeStyle = isMe ? 'rgba(253, 224, 71, .8)' : 'rgba(255, 255, 255, .25)';
    c.lineWidth = 1.2; c.stroke();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(nick, 0, ty - 0.5);
  }
  c.restore();
}

/** เปิดหน้าต่าง ตู้เสื้อผ้าหลัก (Wardrobe Avatar Studio) พร้อม Live 2.5D Animated Preview */
export function openWardrobeStudio(data, currentAv, onSaved) {
  const invSet = new Set((data.inventory || []).map((x) => x.item_code));
  const ownedOf = (cat) => (data.catalog || []).filter((c) => c.category === cat && invSet.has(c.code));
  const av = {
    mode: 'bunny', gender: 'neutral', height_scale: 1.0,
    skin: '#fde2c8', face: 'happy', hair: 'hair_short_neat', hair_color: '#2c1e16',
    top: 'top_tee_basic', top_color: '#14b8a6', bottom: 'bottom_jeans', bottom_color: '#1e3a8a',
    shoes: 'shoes_sneaker', hat: '',
    ...(currentAv || {}),
  };
  let raf = 0, alive = true;

  const swatches = (field, list) => `<div class="wd-sw">${list.map((col) =>
    `<button type="button" class="wd-dot ${av[field] === col ? 'on' : ''}" data-wd-set="${field}:${col}" style="background:${col}" aria-label="${col}"></button>`).join('')}</div>`;

  const pills = (field, items, allowNone = false) => `<div class="wd-pills">
    ${allowNone ? `<button type="button" class="chip ${!av[field] ? 'on' : ''}" data-wd-set="${field}:">${L('ไม่ใส่', 'None')}</button>` : ''}
    ${items.map((it) => `<button type="button" class="chip ${av[field] === it.code ? 'on' : ''}" data-wd-set="${field}:${esc(it.code)}">${esc(L(it.name_th, it.name_en))}</button>`).join('')}
  </div>`;

  const bodyHtml = () => `
    <div class="wd-layout">
      <div class="wd-prev-box">
        <canvas id="wdPrevCv" width="190" height="210"></canvas>
        <div class="seg" style="margin-top:8px">
          <button type="button" class="${av.mode === 'bunny' ? 'on' : ''}" data-wd-set="mode:bunny">🐰 ${L('น้องกระต่าย', 'Bunny')}</button>
          <button type="button" class="${av.mode === 'human' ? 'on' : ''}" data-wd-set="mode:human">🧑 ${L('ตัวละครคน', 'Human')}</button>
        </div>
        <div class="wd-pills" style="justify-content:center;margin-top:8px">
          ${HEIGHTS.map(([v, lb]) => `<button type="button" class="chip ${Math.abs(Number(av.height_scale) - v) < 0.03 ? 'on' : ''}" data-wd-num="height_scale:${v}">${lb}</button>`).join('')}
        </div>
      </div>
      <div class="wd-opts">
        ${av.mode === 'human' ? `
          <div class="wd-sec"><label>${L('เพศ / สไตล์', 'Style')}</label><div class="wd-pills">
            ${[['male', '👦 ชาย'], ['female', '👧 หญิง'], ['neutral', '✨ อิสระ']].map(([k, t]) => `<button type="button" class="chip ${av.gender === k ? 'on' : ''}" data-wd-set="gender:${k}">${t}</button>`).join('')}
          </div></div>
          <div class="wd-sec"><label>${L('สีผิว', 'Skin Tone')}</label>${swatches('skin', SKINS)}</div>
          <div class="wd-sec"><label>${L('ใบหน้า', 'Face')}</label><div class="wd-pills">
            ${FACES.map(([k, t]) => `<button type="button" class="chip ${av.face === k ? 'on' : ''}" data-wd-set="face:${k}">${t}</button>`).join('')}
          </div></div>
          <div class="wd-sec"><label>${L('ทรงผม & สีผม', 'Hair')}</label>${pills('hair', ownedOf('hair'))}${swatches('hair_color', HAIR_COLORS)}</div>
          <div class="wd-sec"><label>${L('เสื้อ & สีเสื้อ', 'Top')}</label>${pills('top', ownedOf('top'))}${swatches('top_color', CLOTH_COLORS)}</div>
          <div class="wd-sec"><label>${L('กางเกง / กระโปรง', 'Bottom')}</label>${pills('bottom', ownedOf('bottom'))}${swatches('bottom_color', CLOTH_COLORS)}</div>
          <div class="wd-sec"><label>${L('รองเท้า', 'Shoes')}</label>${pills('shoes', ownedOf('shoes'))}</div>
        ` : `<p class="muted small" style="margin:0 0 10px">${L('คุณกำลังใช้ร่างน้องกระต่าย SB — กดสลับเป็น "🧑 ตัวละครคน" ด้านซ้ายเพื่อแต่งหน้า ทรงผม เสื้อผ้า และปรับความสูงได้เลย!', 'Switch to "🧑 Human" on the left to customize face, hair, outfits, and height!')}</p>`}
        <div class="wd-sec"><label>🎩 ${L('หมวก / เครื่องประดับ (ซื้อเพิ่มได้ในร้านค้า)', 'Hat / Accessory')}</label>${pills('hat', ownedOf('hat'), true)}</div>
      </div>
    </div>`;

  modal({
    title: '🚪 ' + L('ตู้เสื้อผ้าหลัก — แต่งตัว Avatar Studio', 'Master Wardrobe — Avatar Studio'),
    body: `<div id="wdRoot">${bodyHtml()}</div>`,
    actions: [
      { label: L('ยกเลิก', 'Cancel'), value: false },
      {
        label: '💾 ' + L('บันทึกลุคนี้', 'Save Look'),
        kind: 'primary',
        run: async () => {
          const r = await rpc('room_avatar_save', { p_avatar: av });
          if (!report(r, L('✨ เปลี่ยนชุดเรียบร้อยแล้ว!', '✨ Avatar look saved!'))) return false;
          alive = false; cancelAnimationFrame(raf);
          onSaved?.({ ...av });
          return true;
        },
      },
    ],
    onOpen: (m) => {
      const root = m.querySelector('#wdRoot');
      const startLoop = () => {
        cancelAnimationFrame(raf);
        const cv = root.querySelector('#wdPrevCv');
        if (!cv) return;
        const c = cv.getContext('2d');
        const nick = data.me?.nick || data.me?.name || '';
        let t0 = performance.now();
        const tick = (now) => {
          if (!alive || !cv.isConnected) return;
          const dt = (now - t0) / 1000;
          c.clearRect(0, 0, cv.width, cv.height);
          const g = c.createRadialGradient(95, 130, 10, 95, 130, 95);
          g.addColorStop(0, 'rgba(20,184,166,.28)'); g.addColorStop(1, 'rgba(15,23,42,.08)');
          c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
          c.save(); c.translate(95, 168); c.scale(1.65, 1.65);
          drawRoomCharacter(c, 0, 0, nick, av, { walk: dt, pose: 'walk', isMe: true });
          c.restore();
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      };
      root.addEventListener('click', (e) => {
        const s = e.target.closest('[data-wd-set]');
        if (s) {
          const idx = s.dataset.wdSet.indexOf(':');
          av[s.dataset.wdSet.slice(0, idx)] = s.dataset.wdSet.slice(idx + 1);
          root.innerHTML = bodyHtml(); startLoop(); return;
        }
        const n = e.target.closest('[data-wd-num]');
        if (n) {
          const [k, v] = n.dataset.wdNum.split(':');
          av[k] = Number(v);
          root.innerHTML = bodyHtml(); startLoop();
        }
      });
      startLoop();
    },
  }).finally(() => { alive = false; cancelAnimationFrame(raf); });
}
