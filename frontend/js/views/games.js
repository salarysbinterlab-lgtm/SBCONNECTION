// js/views/games.js — SB Game Center 3D (#0183): 3D Stage + Live Rooms Radar + 3D Tilt Cards + 3D Arcade Wheel & Quiz
import { rpc, requestId } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { go } from '../core/router.js';
import { L, esc, icon, avatar, num, ago, report, empty, toast, modal, $, $$ } from '../core/ui.js';
import { play4DSfx, trigger4D } from '../core/fx4d.js';
import { BILL_IMG, openBucksWalletModal } from '../core/bucks.js';

const lbl = (s) => (S.prefs.lang === 'en' && s.label_en) || s.label_th;
const calm = () => document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;

// SVG วงล้อ 5 ช่อง — ช่องที่ 1 เริ่มที่ด้านบน หมุนตามเข็ม
function wheelSvg(slots) {
  const R = 150, c = 160, n = slots.length || 5, step = 360 / n;
  const pt = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return [c + r * Math.cos(a), c + r * Math.sin(a)]; };
  return `<svg viewBox="0 0 320 320" class="wheel-svg" role="img" aria-label="${L('วงล้อเสี่ยงโชค', 'Lucky wheel')}">
    ${slots.map((s, i) => {
      const [x1, y1] = pt(i * step, R), [x2, y2] = pt((i + 1) * step, R), mid = i * step + step / 2, [tx, ty] = pt(mid, R * 0.6);
      const text = lbl(s), flip = mid > 90 && mid < 270, rot = flip ? mid + 180 : mid;
      const art = s.kind === 'points' ? 'img/game/coin-128.png' : s.kind === 'none' ? 'img/game/no-prize-icon-128.png' : null;
      const em = s.kind === 'reward' ? '🎁' : '🎉', ay = flip ? 6 : -40, ly = flip ? -12 : 20;
      return `<path d="M${c},${c} L${x1.toFixed(1)},${y1.toFixed(1)} A${R},${R} 0 0,1 ${x2.toFixed(1)},${y2.toFixed(1)} Z" fill="${esc(s.color)}" stroke="#fff" stroke-width="3"/>
        <g transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) rotate(${rot})">
          ${art ? `<image href="${art}" x="-17" y="${flip ? 2 : -46}" width="34" height="34"/>` : `<text x="0" y="${ay + 26}" text-anchor="middle" font-size="24">${em}</text>`}
          <text x="0" y="${ly}" text-anchor="middle" font-size="${text.length > 10 ? 12 : 14}" font-weight="700" fill="#fff" style="paint-order:stroke" stroke="rgba(0,0,0,.18)" stroke-width="2">${esc(text.length > 14 ? text.slice(0, 13) + '…' : text)}</text></g>`;
    }).join('')}
    <circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="rgba(255,255,255,.92)" stroke-width="6"/>
  </svg>`;
}

// ผูกเอฟเฟกต์เอียงการ์ด 3 มิติตามเมาส์ (PC เท่านั้น · เคารพ reduced-motion)
function wireTilt(root) {
  if (calm() || matchMedia('(pointer: coarse)').matches) return;
  $$('[data-tilt]', root).forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty('--rx', (-y * 10).toFixed(2) + 'deg');
      card.style.setProperty('--ry', (x * 12).toFixed(2) + 'deg');
      card.style.setProperty('--mx', Math.round((x + 0.5) * 100) + '%');
      card.style.setProperty('--my', Math.round((y + 0.5) * 100) + '%');
    });
    card.addEventListener('pointerleave', () => {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  });
}

export default async function games(view) {
  view.innerHTML = `<div class="page gc3d-page" style="max-width:1100px">
    <section class="gc3d-hero">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-aurora" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in">
        <div class="gc3d-hero-top">
          <div class="row" style="gap:10px;align-items:center">
            <img src="img/brand/sb-icon-en.png" alt="" class="sp-head-logo">
            <span class="sp-live-pill"><i class="sp-live-dot"></i> SB GAME CENTER 3D</span>
          </div>
          <div class="row wrap" style="gap:8px;align-items:center">
            <button type="button" class="gc3d-bal bb-bal-btn" id="gBucksBtn" title="${L('ดูกระเป๋าธนบัตรกระต่าย', 'Open Bunny Bucks Wallet')}">
              <img src="${BILL_IMG}" alt="" class="bb-bill-ic"><b id="gBucksAmt">—</b> <small>${L('ธนบัตรกระต่าย', 'Bucks')}</small>
            </button>
            <div class="gc3d-bal" id="gbal">🪙 <b>${num(S.balance)}</b> <small>${L('แต้ม', 'pts')}</small></div>
          </div>
        </div>
        <h2 class="gc3d-title">${L('ศูนย์รวมเกม 3D · เล่นสดกับเพื่อนร่วมงาน', '3D Game Center · Play Live with Teammates')}</h2>
        <p class="gc3d-sub">${L('สร้างห้องรอเพื่อน ท้าดวลสด 1v1 ตีกอล์ฟสุ่ม 5 ด่าน หรือหมุนวงล้อ/ตอบควิซสะสมแต้มทุกวัน', 'Create live rooms, challenge friends 1v1, play 5 random golf holes, or spin & quiz daily')}</p>
        <div class="gc3d-quick-bar">
          <button type="button" class="btn3d primary" id="gbCreateTop">➕ ${L('สร้างห้องเล่นเกม', 'Create Game Room')}</button>
          <button type="button" class="btn3d orange" id="gbCodeTop">🔑 ${L('เข้าด้วยรหัสห้อง', 'Join by Code')}</button>
          <a class="btn3d emerald" href="#/myroom">🏡 ${L('เข้าบ้านของฉัน (My Room)', 'My Room 4D/5D')}</a>
          <button type="button" class="btn3d glass" id="qGolfSolo">⛳ ${L('สุ่มตีกอล์ฟคนเดียว', 'Solo Golf 5 Holes')}</button>
          <a class="btn3d glass" href="#/carrot/train">🤖 ${L('ซ้อมปาแครอท', 'Practice Carrot')}</a>
        </div>
      </div>
    </section>

    <section class="gc3d-radar gb-hub" id="gRadar">
      <div class="gb-head">
        <div class="gb-head-l">
          <span class="gc3d-ping" aria-hidden="true"></span>
          <div>
            <b>🏟️ ${L('ตารางห้องรวมทุกเกม (Game Lobby)', 'Live Game Room Browser')}</b>
            <small class="muted" id="gbSub">${L('เห็นห้องเปิดทั้งหมดในที่เดียว · กดเข้าร่วมหรือสร้างห้องแล้วไปปรับกติกาในห้องได้เลย', 'See all open rooms in one place · Join or create a room & customize settings inside')}</small>
          </div>
        </div>
        <div class="gb-actions">
          <button type="button" class="btn3d sm primary" id="gbCreate">➕ ${L('สร้างห้อง', 'Create Room')}</button>
          <button type="button" class="btn3d sm glass" id="gbCodeBtn">🔑 ${L('กรอกรหัส', 'Join Code')}</button>
          <button type="button" class="btn3d sm glass" id="gRadarRef" title="${L('รีเฟรชตารางห้อง', 'Refresh rooms')}">↻ ${L('รีเฟรช', 'Refresh')}</button>
        </div>
      </div>
      <div class="gb-tabs" id="gbTabs">
        <button type="button" class="on" data-gbf="">${L('ทั้งหมด', 'All')} <span class="gb-cnt" id="gbc-all">0</span></button>
        <button type="button" data-gbf="uno">🃏 SB UNO <span class="gb-cnt" id="gbc-uno">0</span></button>
        <button type="button" data-gbf="golf">⛳ ${L('มินิกอล์ฟ', 'Mini Golf')} <span class="gb-cnt" id="gbc-golf">0</span></button>
        <button type="button" data-gbf="labmystery">🕵️ Lab Mystery <span class="gb-cnt" id="gbc-labmystery">0</span></button>
        <button type="button" data-gbf="carrot">🥕 ${L('ปาแครอท', 'Carrot')} <span class="gb-cnt" id="gbc-carrot">0</span></button>
      </div>
      <div id="gRadarBody" class="gb-list"><div class="skel" style="height:86px;margin:0"></div></div>
    </section>

    <div class="gc3d-sec-head">
      <h3>✨ ${L('แนะนำเกม Multiplayer 3D', '3D Multiplayer Game Guide')}</h3>
      <small class="muted">${L('เอียงการ์ดได้ · กด "+ สร้างห้อง" ที่ตารางห้องรวมด้านบน แล้วปรับเล่นกับเพื่อนหรือบอทได้ในห้องเลย', 'Hover cards for 3D tilt · Create or join any room from the Lobby above & customize friends/bots inside')}</small>
    </div>
    <section class="gc3d-cards">
      <article class="g3d-card g3d-orange" data-tilt>
        <span class="g3d-glare" aria-hidden="true"></span>
        <div class="g3d-top">
          <span class="g3d-badge">🔥 1v1 LIVE</span>
          <span class="g3d-meta">${L('3 สนาม · 10 ฉาก · 5 ไอเทม', '3 Fields · 10 Scenes · 5 Items')}</span>
        </div>
        <div class="g3d-cover">
          <img src="img/game/gc-carrot-3d.jpg" alt="${L('กระต่ายปาแครอท 3D', 'Bunny Carrot Toss 3D')}" loading="lazy">
        </div>
        <h3>${L('กระต่ายปาแครอท', 'Bunny Carrot Toss')}</h3>
        <p>${L('วัดลม วัดแรง ปาแครอทสู้เพื่อนสด 1v1 ใช้ไอเทมดับเบิ้ล/ลูกไฟ/เติมพลัง พร้อมใส่ชุดน้องกระต่าย', 'Read the wind, throw carrots 1v1 with items & wear your chat bunny outfit')}</p>
        <div class="g3d-specs">
          <div class="g3d-sp-row"><span>👥 ${L('ผู้เล่น', 'Players')}</span><b>${L('1–2 คน (1v1 / บอท)', '1–2 (1v1 / Bot)')}</b></div>
          <div class="g3d-sp-row"><span>✨ ${L('ความสนุก', 'Fun')}</span><span class="g3d-stars fun" aria-label="5/5">${'<i class="g3d-st on">✦</i>'.repeat(5)}</span></div>
          <div class="g3d-sp-row"><span>🎯 ${L('ความยาก', 'Difficulty')}</span><span class="g3d-stars diff" aria-label="3/5">${'<i class="g3d-st on">★</i>'.repeat(3)}${'<i class="g3d-st">★</i>'.repeat(2)}</span></div>
        </div>
      </article>

      <article class="g3d-card g3d-emerald" data-tilt>
        <span class="g3d-glare" aria-hidden="true"></span>
        <div class="g3d-top">
          <span class="g3d-badge">🎲 35 ${L('ด่าน', 'HOLES')}</span>
          <span class="g3d-meta">${L('สุ่ม 5 หลุม · 1–4 คน', 'Random 5 · 1–4 Players')}</span>
        </div>
        <div class="g3d-cover">
          <img src="img/game/gc-golf-3d.jpg" alt="${L('มินิกอล์ฟ SB 3D', 'Mini Golf SB 3D')}" loading="lazy">
        </div>
        <h3>${L('มินิกอล์ฟ SB', 'Mini Golf SB')}</h3>
        <p>${L('ตีลงหลุมให้น้อยครั้งที่สุด สุ่ม 5 ด่านใหม่ทุกตา มีท่อวาร์ป แทรมโพลีน สายพาน และประตูกล', 'Lowest strokes wins · 5 random holes every game with warps, springs & gates')}</p>
        <div class="g3d-specs">
          <div class="g3d-sp-row"><span>👥 ${L('ผู้เล่น', 'Players')}</span><b>${L('1–4 คน (เดี่ยว / ห้อง)', '1–4 (Solo / Room)')}</b></div>
          <div class="g3d-sp-row"><span>✨ ${L('ความสนุก', 'Fun')}</span><span class="g3d-stars fun" aria-label="5/5">${'<i class="g3d-st on">✦</i>'.repeat(5)}</span></div>
          <div class="g3d-sp-row"><span>🎯 ${L('ความยาก', 'Difficulty')}</span><span class="g3d-stars diff" aria-label="3/5">${'<i class="g3d-st on">★</i>'.repeat(3)}${'<i class="g3d-st">★</i>'.repeat(2)}</span></div>
        </div>
      </article>

      <article class="g3d-card g3d-purple" data-tilt>
        <span class="g3d-glare" aria-hidden="true"></span>
        <div class="g3d-top">
          <span class="g3d-badge">🕵️ PLAYABLE 3D</span>
          <span class="g3d-meta">${L('1–10 คน + บอท · เล่นสนุก 0 แต้ม', '1–10 Players + Bots · For Fun')}</span>
        </div>
        <div class="g3d-cover">
          <img src="img/lm/lm-hero-3d.jpg" alt="Lab Mystery 3D" loading="lazy">
        </div>
        <h3>Lab Mystery</h3>
        <p>${L('เกมหาสายลับป่วนห้องแล็บ SB 3D สไตล์ Among Us + การ์ดประชุมโหวต พร้อมทำเนียบสายลับจอมป่วน', '3D Social deduction in SB Lab with Meeting Cards & Top Saboteur Leaderboard')}</p>
        <div class="g3d-specs">
          <div class="g3d-sp-row"><span>👥 ${L('ผู้เล่น', 'Players')}</span><b>${L('1–10 คน + บอท', '1–10 + Bots')}</b></div>
          <div class="g3d-sp-row"><span>✨ ${L('ความสนุก', 'Fun')}</span><span class="g3d-stars fun" aria-label="5/5">${'<i class="g3d-st on">✦</i>'.repeat(5)}</span></div>
          <div class="g3d-sp-row"><span>🎯 ${L('ความยาก', 'Difficulty')}</span><span class="g3d-stars diff" aria-label="4/5">${'<i class="g3d-st on">★</i>'.repeat(4)}${'<i class="g3d-st">★</i>'.repeat(1)}</span></div>
        </div>
      </article>

      <article class="g3d-card g3d-gold" data-tilt>
        <span class="g3d-glare" aria-hidden="true"></span>
        <div class="g3d-top">
          <span class="g3d-badge">🃏 4D LIVE</span>
          <span class="g3d-meta">${L('2–6 คน + บอท · 0 แต้ม', '2–6 Players + Bots · 0 pts')}</span>
        </div>
        <div class="g3d-cover">
          <img src="img/uno/uno-cover-3d.jpg" alt="SB UNO 4D" loading="lazy">
        </div>
        <h3>SB UNO 4D</h3>
        <p>${L('ไพ่สี 108 ใบ + โหมด 6 สี + การ์ดพิเศษ SB · ทับ +2/+4 สะสม, กฎ 7-0, เสียง+สั่น 4D และทำเนียบแชมป์', '108/168-card UNO + SB Wild · +2/+4 Stack, 7-0 Swap, 4D SFX & Haptics')}</p>
        <div class="g3d-specs">
          <div class="g3d-sp-row"><span>👥 ${L('ผู้เล่น', 'Players')}</span><b>${L('2–6 คน + บอท', '2–6 + Bots')}</b></div>
          <div class="g3d-sp-row"><span>✨ ${L('ความสนุก', 'Fun')}</span><span class="g3d-stars fun" aria-label="5/5">${'<i class="g3d-st on">✦</i>'.repeat(5)}</span></div>
          <div class="g3d-sp-row"><span>🎯 ${L('ความยาก', 'Difficulty')}</span><span class="g3d-stars diff" aria-label="2/5">${'<i class="g3d-st on">★</i>'.repeat(2)}${'<i class="g3d-st">★</i>'.repeat(3)}</span></div>
        </div>
      </article>
    </section>

    <div class="gc3d-sec-head" style="margin-top:22px">
      <h3>🎰 ${L('มินิเกมสะสมแต้มประจำวัน (3D Arcade)', 'Daily Point Arcade')}</h3>
      <small class="muted">${L('เล่นได้ทุกวัน · นับเข้ากิจกรรม SB Season Pass อัตโนมัติ', 'Play daily · Counts toward SB Season Pass automatically')}</small>
    </div>
    <div class="games-grid gc3d-arcade-grid">
      <div id="wheel"><div class="card pad gc3d-cab"><div class="skel" style="height:320px"></div></div></div>
      <div id="quiz"><div class="card pad gc3d-cab"><div class="skel" style="height:260px"></div></div></div>
    </div>
  </div>`;

  wireTilt(view);
  const setBal = (b) => { if (b == null) return; S.balance = b; emit('balance'); const el = $('#gbal', view); if (el) el.innerHTML = `🪙 <b>${num(b)}</b> <small>${L('แต้ม', 'pts')}</small>`; };

  // ── Unified Game Room Browser (ตารางห้องรวมทั้ง 4 เกมใน 1 RPC + Auto-Refresh 10 วิ) ──
  const GAME_META = {
    uno:        { ic: '🃏', name: 'SB UNO 4D',    img: 'img/uno/uno-cover-3d.jpg',  cls: 'gold' },
    golf:       { ic: '⛳', name: L('มินิกอล์ฟ SB', 'Mini Golf SB'), img: 'img/game/gc-golf-3d.jpg', cls: 'emerald' },
    labmystery: { ic: '🕵️', name: 'Lab Mystery',  img: 'img/lm/lm-hero-3d.jpg',     cls: 'purple' },
    carrot:     { ic: '🥕', name: L('ปาแครอท', 'Carrot Toss'), img: 'img/game/gc-carrot-3d.jpg', cls: 'orange' },
  };
  let gbFilter = '';
  let gbData = { rooms: [], counts: { all: 0, uno: 0, golf: 0, labmystery: 0, carrot: 0 }, online: 0, carrot_on: true };

  const paintRooms = () => {
    const body = $('#gRadarBody', view);
    if (!body) return;
    const c = gbData.counts || {};
    ['all', 'uno', 'golf', 'labmystery', 'carrot'].forEach((k) => {
      const el = $(`#gbc-${k}`, view);
      if (el) el.textContent = String(c[k] || 0);
    });
    const sub = $('#gbSub', view);
    if (sub) {
      sub.innerHTML = `${L('เห็นห้องเปิดทั้งหมดในที่เดียว', 'All live rooms in one place')} · <b>${gbData.online || 0}</b> ${L('เพื่อนออนไลน์พร้อมเล่น', 'friends online')}`;
    }
    const list = (gbData.rooms || []).filter((r) => !gbFilter || r.game === gbFilter);
    if (!list.length) {
      body.innerHTML = `<div class="gb-empty">
        <div class="gb-empty-ic">🏟️</div>
        <b>${gbFilter ? L('ยังไม่มีห้องเปิดในเกมนี้ตอนนี้', 'No open rooms for this game yet') : L('ยังไม่มีห้องเปิดรออยู่ตอนนี้', 'No open rooms right now')}</b>
        <small class="muted">${L('กด "+ สร้างห้อง" เพื่อเปิดห้องใหม่ให้เพื่อนๆ เห็นในตารางและกดเข้าร่วมได้เลย!', 'Click "+ Create Room" to open a lobby for teammates to join!')}</small>
        <div class="row wrap" style="gap:8px;justify-content:center;margin-top:8px">
          <button type="button" class="btn3d sm primary" id="gbCreateEmpty">➕ ${L('สร้างห้องใหม่เลย', 'Create Room Now')}</button>
        </div>
      </div>`;
      return;
    }
    body.innerHTML = `<div class="gb-table">
      ${list.map((r) => {
        const gm = GAME_META[r.game] || GAME_META.uno;
        const full = !r.mine && r.n >= r.maxp;
        const pct = Math.min(100, Math.round((r.n / Math.max(1, r.maxp)) * 100));
        return `<div class="gb-row ${r.mine ? 'mine' : ''}">
          <div class="gb-thumb">
            <img src="${esc(gm.img)}" alt="${esc(gm.name)}" loading="lazy">
            <span class="gb-gbadge ${gm.cls}">${gm.ic}</span>
          </div>
          <div class="gb-info">
            <div class="gb-title-line">
              <span class="gb-code">#${esc(r.code)}</span>
              <b class="ellipsis">${esc(r.title || gm.name)}</b>
              ${r.locked ? `<span class="gb-lock" title="${L('ต้องใส่รหัสผ่านห้อง', 'Password protected')}">🔒 ${L('ล็อกรหัส', 'PIN')}</span>` : `<span class="gb-open">🌐 ${L('เปิด', 'Open')}</span>`}
              ${r.mine ? `<span class="tag ok">${L('ห้องของฉัน', 'My Room')}</span>` : ''}
            </div>
            <div class="gb-meta-line">
              <span class="gb-host">${avatar(r.host_avatar, r.host_name, 20)} <span>${esc(r.host_name)}</span></span>
              <span class="gb-sep">·</span>
              <span class="gb-gm-name">${esc(gm.name)}</span>
              ${r.meta ? `<span class="gb-sep">·</span><span class="muted">${esc(r.meta)}</span>` : ''}
            </div>
          </div>
          <div class="gb-slots">
            <div class="gb-cnt-line"><b>${r.n}/${r.maxp}</b> <small class="muted">${L('คน', 'pl')}</small></div>
            <div class="gb-bar-mini"><i style="width:${pct}%"></i></div>
            <small class="gb-st ${r.status === 'live' ? 'live' : full ? 'full' : 'wait'}">${r.status === 'live' ? '🔥 ' + L('กำลังเล่น', 'Playing') : full ? '🔴 ' + L('เต็ม', 'Full') : '🟢 ' + L('รอคนเข้า', 'Waiting')}</small>
          </div>
          <div class="gb-act">
            ${r.mine
              ? `<button type="button" class="btn3d sm ${gm.cls}" data-gb-route="${esc(r.route)}">▶ ${L('เข้าห้อง', 'Enter')}</button>`
              : `<button type="button" class="btn3d sm ${gm.cls}" data-gb-join="${esc(r.code)}" data-gb-locked="${r.locked ? '1' : '0'}" data-gb-title="${esc(r.title || gm.name)}" ${full ? 'disabled' : ''}>${r.locked ? '🔒 ' : '⚡ '}${full ? L('เต็ม', 'Full') : L('เข้าร่วม', 'Join')}</button>`}
          </div>
        </div>`;
      }).join('')}
    </div>`;
  };

  const loadRadar = async () => {
    const r = await rpc('gc_room_browser', {}, { fresh: true });
    if (!view.isConnected || !r.ok) return;
    gbData = r.data;
    paintRooms();
  };

  const openCreateModal = async (preGame = '') => {
    let picked = preGame || 'uno';
    const picks = [
      ['uno', '🃏', 'SB UNO 4D', L('2–6 คน · 6 สี · มีบอท', '2–6P · 6 Colors · Bots'), 'img/uno/uno-cover-3d.jpg'],
      ['golf', '⛳', L('มินิกอล์ฟ SB', 'Mini Golf SB'), L('2–4 คน · สุ่ม 5 ด่าน', '2–4P · Random 5 Holes'), 'img/game/gc-golf-3d.jpg'],
      ['labmystery', '🕵️', 'Lab Mystery 3D', L('4–10 คน · หาสายลับ', '4–10P · Deduction'), 'img/lm/lm-hero-3d.jpg'],
      ...(gbData.carrot_on !== false ? [['carrot', '🥕', L('กระต่ายปาแครอท', 'Carrot Toss'), L('1v1 สด · วัดลมวัดแรง', '1v1 Live · Wind & Aim'), 'img/game/gc-carrot-3d.jpg']] : []),
    ];
    await modal({
      title: '➕ ' + L('สร้างห้องเล่นเกมใหม่', 'Create New Game Room'),
      wide: true,
      body: `<div class="gb-pick-grid" id="gbPickGrid">
          ${picks.map(([k, ic, t, sub, img]) => `<button type="button" class="gb-pick-card ${k === picked ? 'on' : ''}" data-pick="${k}">
            <img src="${img}" alt="${esc(t)}">
            <div class="gb-pick-in"><b>${ic} ${esc(t)}</b><small>${esc(sub)}</small></div>
          </button>`).join('')}
        </div>
        <label class="f" style="margin-top:12px"><span>🏷️ ${L('ชื่อห้อง (ไม่บังคับ)', 'Room name (optional)')}</span>
          <input class="input" id="gbTitle" maxlength="60" placeholder="${L('เช่น ห้องแผนก IT มาจอยกัน! / มือใหม่หัดตี', 'e.g. Friday Fun Room')}"></label>
        <div class="row wrap" style="gap:10px;align-items:center;margin-top:8px">
          <label class="check"><input type="checkbox" id="gbLockChk"> 🔒 ${L('ตั้งรหัสผ่านเข้าห้อง (ห้องส่วนตัว)', 'Lock room with password (PIN)')}</label>
          <input class="input" id="gbPinIn" maxlength="12" style="width:160px" placeholder="${L('รหัส เช่น 1234', 'PIN e.g. 1234')}" hidden autocomplete="off">
        </div>
        <p class="muted small" style="margin:8px 0 0">💡 ${L('สร้างห้องแล้วระบบจะพาเข้าห้องรอทันที · Host สามารถปรับจำนวนคน / บอท / กติกาเพิ่มในห้องรอได้', 'You will enter the lobby right away — Host can adjust players, bots & rules inside!')}</p>`,
      onOpen: (m) => {
        m.querySelector('#gbPickGrid').addEventListener('click', (ev) => {
          const b = ev.target.closest('[data-pick]'); if (!b) return;
          picked = b.dataset.pick;
          m.querySelectorAll('[data-pick]').forEach((x) => x.classList.toggle('on', x === b));
        });
        const chk = m.querySelector('#gbLockChk'), pin = m.querySelector('#gbPinIn');
        chk.addEventListener('change', () => { pin.hidden = !chk.checked; if (chk.checked) pin.focus(); else pin.value = ''; });
      },
      actions: [
        { label: L('ยกเลิก', 'Cancel'), kind: 'ghost', value: false },
        { label: '🚀 ' + L('สร้างห้องเลย', 'Create Room'), kind: 'primary', run: async (m) => {
          const title = m.querySelector('#gbTitle').value.trim();
          const lockOn = m.querySelector('#gbLockChk').checked;
          const pin = lockOn ? m.querySelector('#gbPinIn').value.trim() : '';
          if (lockOn && !pin) { toast(L('กรุณากรอกรหัสผ่านห้องก่อน', 'Please enter a room PIN'), 'bad'); return false; }
          const r = await rpc('gc_quick_create', { p_game: picked, p_title: title || null, p_pin: pin || null });
          if (!report(r)) return false;
          toast(L(`สร้างห้อง #${r.data.code} แล้ว!`, `Room #${r.data.code} created!`));
          go(r.data.route);
          return true;
        } },
      ],
    });
  };

  const joinRoomFlow = async (code, locked = false, title = '') => {
    let pin = null;
    if (locked) {
      const entered = await modal({
        title: `🔒 ${L('ใส่รหัสผ่านเข้าห้อง', 'Enter Room Password')} #${esc(code)}`,
        body: `${title ? `<p class="muted small" style="margin:0 0 8px">${esc(title)}</p>` : ''}
          <label class="f"><span>${L('รหัสผ่านห้อง (PIN)', 'Room PIN')}</span>
          <input class="input" id="gbJoinPin" maxlength="12" autocomplete="off" autofocus placeholder="${L('กรอกรหัสที่เจ้าของห้องตั้งไว้', 'Enter room PIN')}"></label>`,
        actions: [
          { label: L('ยกเลิก', 'Cancel'), kind: 'ghost', value: null },
          { label: '⚡ ' + L('เข้าห้อง', 'Join'), kind: 'primary', run: (m) => m.querySelector('#gbJoinPin').value.trim() || '' },
        ],
      });
      if (entered === null) return;
      pin = entered;
    }
    const r = await rpc('gc_join_by_code', { p_code: code, p_pin: pin });
    if (!r.ok) {
      if (r.code === 'E_ROOM_PIN' && !locked) return joinRoomFlow(code, true, title);
      report(r);
      return loadRadar();
    }
    go(r.data.route);
  };

  const openJoinCodeModal = async () => {
    await modal({
      title: '🔑 ' + L('เข้าร่วมห้องด้วยรหัส (ทุกเกม)', 'Join Any Room by Code'),
      body: `<p class="muted small" style="margin:0 0 10px">${L('พิมพ์รหัสห้อง 5 หลัก ระบบจะค้นหาเกมให้อัตโนมัติ (UNO / กอล์ฟ / Lab Mystery / ปาแครอท)', 'Enter a 5-character room code — auto-detects UNO, Golf, Lab Mystery & Carrot')}</p>
        <label class="f"><span>${L('รหัสห้อง *', 'Room Code *')}</span>
          <input class="input" id="gbInCode" maxlength="12" autocapitalize="characters" placeholder="เช่น A7K9P" autofocus></label>
        <label class="f"><span>${L('รหัสผ่านห้อง (ถ้าห้องล็อก)', 'Room PIN (if locked)')}</span>
          <input class="input" id="gbInPin" maxlength="12" placeholder="${L('เว้นว่างได้ถ้าห้องเปิดสาธารณะ', 'Leave blank if open')}"></label>`,
      actions: [
        { label: L('ยกเลิก', 'Cancel'), kind: 'ghost', value: false },
        { label: '⚡ ' + L('เข้าห้องเลย', 'Join Now'), kind: 'primary', run: async (m) => {
          const code = m.querySelector('#gbInCode').value.trim().toUpperCase();
          const pin = m.querySelector('#gbInPin').value.trim();
          if (!code) { toast(L('กรุณากรอกรหัสห้อง', 'Enter room code'), 'bad'); return false; }
          const r = await rpc('gc_join_by_code', { p_code: code, p_pin: pin || null });
          if (!report(r)) return false;
          go(r.data.route);
          return true;
        } },
      ],
    });
  };

  // ── วงล้อเสี่ยงโชค 3D ──────────────────────────────────────────────────────────
  let W = null, rot = 0, spinning = false;
  const wheelInfo = () => W.mode === 'accumulate'
    ? L(`ได้สิทธิ์หมุนวันละ 1 ครั้ง ไม่หมุนเก็บสะสมได้สูงสุด ${W.max_bank} ครั้ง`, `1 spin a day — unused spins bank up to ${W.max_bank}`)
    : L('หมุนได้วันละ 1 ครั้ง · พรุ่งนี้มาใหม่', '1 spin per day · come back tomorrow');
  const paintWheel = () => {
    const box = $('#wheel', view);
    if (!W.enabled) { box.innerHTML = `<div class="card pad gc3d-cab">${empty(L('วงล้อเสี่ยงโชคยังไม่เปิดให้เล่น — รอประกาศจากบริษัทนะ', 'The lucky wheel is not open yet'), 'gift')}</div>`; return; }
    box.innerHTML = `<div class="card pad wheel-card gc3d-cab"><p class="card-title">🎡 ${L('วงล้อเสี่ยงโชค 3D', '3D Lucky Wheel')}<span class="tag ${W.spins ? 'accent' : ''}" id="wspins" style="margin-left:auto">${L('สิทธิ์', 'Spins')} ${W.spins}</span></p>
      <div class="wheel-wrap gc3d-wheel-stage"><div class="wheel-pin" aria-hidden="true"></div><div class="wheel-rot" id="wrot" style="transform:rotate(${rot}deg)">${wheelSvg(W.slots)}</div>
        <button class="wheel-hub" id="wgo" ${W.spins ? '' : 'disabled'}>${W.spins ? L('หมุน!', 'SPIN') : '⏳'}</button></div>
      <div class="gc3d-wheel-base" aria-hidden="true"></div>
      <p class="muted small center" style="margin:8px 0 0">${wheelInfo()}</p>
      <div id="wres" class="wheel-res" aria-live="polite"></div>
      <div id="whist" class="gh-wrap"></div></div>`;
  };

  const deptOf = (x) => (S.prefs.lang === 'en' && x.dept_en) || x.dept_th || '';
  const wheelRow = (x) => `<div class="gh-row">
    ${avatar(x.avatar, x.name, 30, '', x.emp_id)}
    <div class="grow" style="min-width:0"><b class="ellipsis" style="display:block" data-person="${esc(x.emp_id)}">${esc(x.name)}</b>
      <small class="muted">${deptOf(x) ? esc(deptOf(x)) + ' · ' : ''}${ago(x.at)}</small></div>
    <span class="tag ${x.kind === 'none' ? '' : 'accent'}">${esc(x.label)}</span></div>`;
  const quizRow = (x) => `<div class="gh-row">
    ${avatar(x.avatar, x.name, 30, '', x.emp_id)}
    <div class="grow" style="min-width:0"><b class="ellipsis" style="display:block" data-person="${esc(x.emp_id)}">${esc(x.name)}</b>
      <small class="muted">${deptOf(x) ? esc(deptOf(x)) + ' · ' : ''}${ago(x.at)}</small></div>
    <span class="tag ${x.correct ? 'ok' : ''}">${x.correct ? `✓ ${L('ตอบถูก', 'Correct')}${x.points ? ` +${x.points}` : ''}` : `✗ ${L('ยังไม่ถูก', 'Wrong')}`}</span></div>`;

  const paintHistory = (boxId, title, fn, rowHtml, d) => {
    const el = $(boxId, view); if (!el || !d) return;
    if (!d.items.length) { el.innerHTML = `<p class="muted small" style="margin:8px 0 0">${L('ยังไม่มีประวัติการเล่น', 'No history yet')}</p>`; return; }
    el.innerHTML = `<div class="gh-head"><span class="small muted"><b>${title}</b> (${L('5 ลำดับล่าสุด', 'Latest 5')})</span>
      ${d.total > 5 ? `<button type="button" class="btn sm ghost" data-hist="${fn}">${L(`ดูทั้งหมด (${num(d.total)})`, `View all (${num(d.total)})`)}</button>` : ''}</div>
      <div class="gh-list">${d.items.map(rowHtml).join('')}</div>`;
  };
  const openAllHistory = async (fn) => {
    const isW = fn === 'wheel_history', rowHtml = isW ? wheelRow : quizRow;
    let off = 0, list = [];
    const loadPage = async (m) => {
      const r = await rpc(fn, { p_limit: 30, p_offset: off });
      if (!report(r)) return;
      list = list.concat(r.data.items);
      off += r.data.items.length;
      const body = m.querySelector('#ghAll');
      if (body) body.innerHTML = list.length ? `<div class="gh-list">${list.map(rowHtml).join('')}</div>` : empty(L('ยังไม่มีประวัติ', 'No history yet'));
      const more = m.querySelector('#ghMore');
      if (more) { more.hidden = !r.data.has_more; more.disabled = false; }
    };
    modal({
      title: isW ? L('ประวัติผู้หมุนวงล้อทั้งหมด', 'All lucky wheel spins') : L('ประวัติผู้ร่วมตอบควิซทั้งหมด', 'All daily quiz answers'),
      wide: true,
      body: `<div id="ghAll"><div class="skel" style="height:180px"></div></div>
        <div class="t-center" style="margin-top:12px"><button type="button" class="btn sm" id="ghMore" hidden>${L('โหลดเพิ่มเติม', 'Load more')}</button></div>`,
      actions: [{ label: L('ปิด', 'Close'), kind: 'primary' }],
      onOpen: (m) => { loadPage(m); m.querySelector('#ghMore').onclick = (ev) => { ev.currentTarget.disabled = true; loadPage(m); }; },
    });
  };

  const loadWheelHist = async () => { const r = await rpc('wheel_history', { p_limit: 5, p_offset: 0 }); if (r.ok && view.isConnected) paintHistory('#whist', L('ประวัติคนหมุนล่าสุด', 'Recent spins'), 'wheel_history', wheelRow, r.data); };
  const loadQuizHist = async () => { const r = await rpc('quiz_history', { p_limit: 5, p_offset: 0 }); if (r.ok && view.isConnected) paintHistory('#qhist', L('ประวัติคนตอบควิซล่าสุด', 'Recent quiz answers'), 'quiz_history', quizRow, r.data); };
  const loadWheel = async () => { const r = await rpc('wheel_status'); if (!report(r) || !view.isConnected) return; W = r.data; paintWheel(); if (W.enabled) loadWheelHist(); };

  const spin = async () => {
    if (spinning || !W?.spins) return;
    spinning = true; $('#wgo', view).disabled = true; $('#wres', view).innerHTML = '';
    const r = await rpc('wheel_spin');
    if (!r.ok) { spinning = false; report(r); return loadWheel(); }
    const d = r.data, i = W.slots.findIndex((s) => s.slot === d.slot), step = 360 / W.slots.length;
    const jitter = (Math.random() - 0.5) * step * 0.4;
    const target = 360 - (i * step + step / 2) + jitter;
    rot = rot - (rot % 360) + (calm() ? 360 : 360 * 6) + target;
    const wr = $('#wrot', view); wr.style.transition = `transform ${calm() ? 0.6 : 4.2}s cubic-bezier(.17,.67,.16,1)`; wr.style.transform = `rotate(${rot}deg)`;
    setTimeout(() => {
      spinning = false; W.spins = d.spins;
      const win = d.kind !== 'none';
      const msg = d.kind === 'points' ? L(`ได้ +${num(d.points)} แต้ม!`, `You won +${num(d.points)} points!`)
        : d.kind === 'reward' ? L(`ได้ ${esc(lbl(d))}! (ดูในของรางวัล > ของฉัน)`, `You won ${esc(lbl(d))}! (see Rewards > Mine)`)
        : d.kind === 'gift' ? L(`ได้ ${esc(lbl(d))}! ทีมงานจะแจ้งวิธีรับของ`, `You won ${esc(lbl(d))}!`)
        : L(`${esc(lbl(d))} — ไว้ลุ้นใหม่นะ 🍀`, `${esc(lbl(d))} — better luck next time 🍀`);
      $('#wres', view).innerHTML = `<div class="wheel-win ${win ? 'yes' : ''}">${win ? '🎉 ' : ''}${msg}</div>`;
      $('#wspins', view).textContent = `${L('สิทธิ์', 'Spins')} ${d.spins}`;
      const goBtn = $('#wgo', view); goBtn.disabled = !d.spins; goBtn.textContent = d.spins ? L('หมุน!', 'SPIN') : '⏳';
      setBal(d.balance);
      loadWheelHist();
      if (win && !calm()) import('../core/fx.js').then((f) => { const b = $('#wrot', view).getBoundingClientRect(); f.confetti({ count: 80, x: b.left + b.width / 2, y: b.top + b.height / 2 }); }).catch(() => {});
    }, calm() ? 650 : 4300);
  };

  // ── ควิซ 3D V2 + Nano Banana Mascot + ชุดหลายข้อ + ตอบได้ครั้งเดียว + เฉลยสีเขียว/แดงตอนท้าย ──
  let QData = null, QStreak = null, QShowRev = true;
  const quizShareText = () => {
    if (!QData?.all_done) return '';
    const d = new Date(Date.now() + 7 * 3600e3);
    const dd = `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const items = QData.items || [];
    const st = QStreak?.streak || 1;
    const grid = items.map((x) => (x.correct ? '🟩' : '🟥')).join('');
    return `🧪 SB Daily Quiz (${dd})\n${grid} ${L(`ถูก ${QData.total_correct}/${QData.total} ข้อ (+${num(QData.earned_pts || 0)} แต้ม)`, `${QData.total_correct}/${QData.total} correct (+${num(QData.earned_pts || 0)} pts)`)} · 🔥 Streak ${st} ${L('วัน', 'd')}\n#SBCARE #DailyQuiz`;
  };
  const paintQuiz = (Q) => {
    QData = Q;
    const box = $('#quiz', view);
    if (!Q.enabled) {
      box.innerHTML = `<div class="card pad gc3d-cab"><div class="qz3d-hero">
        <div class="qz3d-hero-in"><span class="sp-live-pill">🧠 SB DAILY QUIZ 3D</span>
        <h4>${L('ควิซรายวันยังไม่เปิดในขณะนี้', 'Daily Quiz is currently closed')}</h4>
        <small>${L('รอแอดมินเปิดรอบคำถามใหม่เร็วๆ นี้นะครับ', 'Check back soon for the next quiz round')}</small></div></div></div>`;
      return;
    }
    const items = Array.isArray(Q.items) ? Q.items : [];
    const st = QStreak?.streak || 0;
    const strip = (QStreak?.recent || []).map((x) => `<span title="${esc(x.day)}">${x.correct ? '🟩' : '🟥'}</span>`).join('');

    if (!items.length) {
      const nextTxt = Q.next_at
        ? L(`รอบถัดไปเปิดอัตโนมัติ: ${new Date(Q.next_at).toLocaleString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`,
            `Next round opens: ${new Date(Q.next_at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`)
        : L('ยังไม่มีคำถามในรอบนี้ — แวะมาเช็กใหม่พรุ่งนี้นะครับ', 'No quiz questions right now — check back tomorrow');
      box.innerHTML = `<div class="card pad gc3d-cab quiz-card">
        <div class="qz3d-hero">
          <div class="qz3d-hero-in">
            <span class="sp-live-pill">🧠 SB DAILY QUIZ 3D</span>
            <h4>${L('พักยกควิซชั่วคราว 🐰', 'Quiz Standby 🐰')}</h4>
            <small>⏰ ${esc(nextTxt)}</small>
          </div>
        </div>
        <div id="qhist" class="gh-wrap"></div></div>`;
      return;
    }

    const total = items.length;
    const ansCnt = Number(Q.answered_count || 0);
    const allDone = !!Q.all_done;
    const pct = Math.round((ansCnt / Math.max(1, total)) * 100);

    // ── โหมด A: ตอบครบทุกข้อแล้ว → ขึ้น "ทำสำเร็จแล้ว!" + การ์ดมาสคอต 3D + เฉลยสีเขียว (ถูก) / สีแดง (ที่ตอบผิด) ──
    if (allDone) {
      const okCnt = Number(Q.total_correct || 0);
      const earned = Number(Q.earned_pts || 0);
      box.innerHTML = `<div class="card pad quiz-card gc3d-cab">
        <div class="qz3d-hero done">
          <div class="qz3d-hero-in">
            <div class="row wrap" style="gap:6px">
              <span class="sp-live-pill">✅ ${L('ทำควิซสำเร็จแล้ว!', 'QUIZ COMPLETED!')}</span>
              ${st ? `<span class="tag warn">🔥 ${st} ${L('วันติด', 'd')}</span>` : ''}
            </div>
            <h4>${L(`ตอบถูก ${okCnt} / ${total} ข้อ · รับ +${num(earned)} แต้ม!`, `${okCnt}/${total} Correct · +${num(earned)} pts!`)}</h4>
            <small>${L('🔒 ตอบครบทุกข้อแล้ว (1 สิทธิ์ต่อข้อ) · ดูเฉลยด้านล่างได้เลย', '🔒 Completed (1 try per question) · Full answer key below')}</small>
          </div>
        </div>

        <div class="qz3d-done-card">
          <img class="qz3d-win-img" src="img/ui/quiz-mascot-win.jpg" alt="SB Quiz Mascot">
          <div class="grow">
            <b>${okCnt === total ? L('🏆 เยี่ยมยอด! ตอบถูกครบทุกข้อเลย!', '🏆 Perfect Score!') : okCnt > 0 ? L('🎉 เก่งมาก! ทำควิซรอบนี้สำเร็จแล้ว', '🎉 Great job! Quiz completed') : L('🐰 ทำควิซครบแล้ว! ดูเฉลยไว้แก้มือรอบหน้านะ', '🐰 Completed! Check the answers below')}</b>
            <small class="muted" style="display:block;margin-top:2px">${L('🟢 สีเขียว = คำตอบที่ถูกต้อง · 🔴 สีแดง = ข้อที่คุณตอบผิด', '🟢 Green = Correct answer · 🔴 Red = Your wrong pick')}</small>
            <div class="row wrap qz-share" style="margin-top:8px">
              <button type="button" class="btn3d sm primary" id="qShare">🟩 ${L('แชร์ผลลงแชททีม', 'Share to team')}</button>
              <button type="button" class="btn3d sm glass" id="qCopy">📋 ${L('คัดลอกผล', 'Copy')}</button>
              <button type="button" class="btn3d sm glass" id="qTogRev">${QShowRev ? '🔼 ' + L('ซ่อนเฉลย', 'Hide key') : '🔽 ' + L('ดูเฉลยทั้งหมด', 'Show answers')}</button>
            </div>
          </div>
        </div>

        ${strip ? `<div class="qz-strip"><small class="muted">${L('สถิติล่าสุด:', 'Recent:')}</small> ${strip}</div>` : ''}

        <div class="qz-rev-list" id="qRevList" ${QShowRev ? '' : 'hidden'}>
          ${items.map((it, idx) => `
            <div class="qz-rev-item ${it.correct ? 'ok' : 'bad'}">
              <div class="qz-rev-hd">
                <b>${L(`ข้อที่ ${idx + 1}`, `Q${idx + 1}`)}: ${esc((S.prefs.lang === 'en' && it.question_en) || it.question)}</b>
                <span class="tag ${it.correct ? 'ok' : 'bad'}">${it.correct ? `✓ +${num(it.points)} ${L('แต้ม', 'pts')}` : `✗ 0 ${L('แต้ม', 'pts')}`}</span>
              </div>
              <div class="qz-rev-opts">
                ${(it.choices || []).map((c, ci) => {
                  const isRight = ci === it.answer;
                  const isMyWrong = ci === it.my_choice && !isRight;
                  const cls = isRight ? 'right' : isMyWrong ? 'wrong' : 'dim';
                  return `<div class="qz-rev-opt ${cls}">
                    <span class="quiz-k">${'ABCD'[ci]}</span>
                    <span class="grow">${esc(c)}</span>
                    ${isRight ? `<span class="qz-mark ok">✓ ${ci === it.my_choice ? L('ถูก (ที่คุณตอบ)', 'Correct (Your pick)') : L('เฉลยที่ถูก', 'Correct')}</span>` : ''}
                    ${isMyWrong ? `<span class="qz-mark bad">✗ ${L('ที่คุณตอบผิด', 'Your wrong pick')}</span>` : ''}
                  </div>`;
                }).join('')}
              </div>
              ${it.reason ? `<p class="qz-rev-why">💡 ${esc(it.reason)}</p>` : ''}
              ${it.stats ? `<small class="muted">${L(`ตอบแล้ว ${num(it.stats.n)} คน · ตอบถูก ${num(it.stats.correct)} คน`, `${num(it.stats.n)} answered · ${num(it.stats.correct)} correct`)}</small>` : ''}
            </div>`).join('')}
        </div>
        <div id="qhist" class="gh-wrap"></div></div>`;
      return;
    }

    // ── โหมด B: กำลังทำควิซ (แสดงข้อถัดไปที่ยังไม่ตอบ · ปิดเฉลยไว้จนกว่าจะตอบครบ!) ──
    const curIdx = items.findIndex((it) => !it.answered);
    const cur = items[curIdx >= 0 ? curIdx : 0];
    box.innerHTML = `<div class="card pad quiz-card gc3d-cab">
      <div class="qz3d-hero">
        <div class="qz3d-hero-in">
          <div class="row wrap" style="gap:6px">
            <span class="sp-live-pill"><i class="sp-live-dot"></i> 🧠 SB DAILY QUIZ 3D</span>
            ${st ? `<span class="tag warn">🔥 ${st} ${L('วันติด', 'd')}</span>` : ''}
          </div>
          <h4>${L(`ควิซประจำรอบ (${total} ข้อ · สูงสุด +${num(Q.points)} แต้ม)`, `Quiz Round (${total} Qs · up to +${num(Q.points)} pts)`)}</h4>
          <small>${L('🔒 ตอบได้ข้อละ 1 ครั้งเท่านั้น · เฉลยสีเขียว/แดงพร้อมกันเมื่อตอบครบ!', '🔒 1 try per question · Answers revealed when all done!')}</small>
        </div>
      </div>

      <div class="qz3d-prog-wrap">
        <div class="row between small" style="margin-bottom:4px">
          <b>${L(`คำถามข้อที่ ${curIdx + 1} / ${total}`, `Question ${curIdx + 1} / ${total}`)}</b>
          <span class="tag accent">+${num(cur.points)} ${L('แต้ม', 'pts')}</span>
        </div>
        <div class="qz3d-prog"><i style="width:${Math.max(8, pct)}%"></i></div>
      </div>

      ${strip ? `<div class="qz-strip"><small class="muted">${L('สถิติล่าสุด:', 'Recent:')}</small> ${strip}</div>` : ''}
      <p class="quiz-q">${esc((S.prefs.lang === 'en' && cur.question_en) || cur.question)}</p>
      <div class="quiz-ch">${(cur.choices || []).map((c, i) => `
        <button class="quiz-opt gc3d-qopt" data-qc="${i}" data-qid="${cur.id}">
          <span class="quiz-k">${'ABCD'[i]}</span>
          <span class="grow">${esc(c)}</span>
        </button>`).join('')}</div>
      <p class="muted small" style="margin:10px 0 0">${L('แตะคำตอบที่มั่นใจที่สุด — ตอบแล้วจะไม่สามารถย้อนกลับมาแก้ไขได้ครับ', 'Tap your final answer — once submitted it cannot be changed')}</p>
      <div id="qhist" class="gh-wrap"></div></div>`;
  };
  const loadQuiz = async () => {
    const [r, st] = await Promise.all([rpc('quiz_today'), rpc('quiz_streak')]);
    if (!report(r) || !view.isConnected) return;
    if (st.ok) QStreak = st.data;
    paintQuiz(r.data);
    if (r.data.enabled) loadQuizHist();
  };

  const quickGolfSolo = async (btn) => {
    btn.disabled = true;
    const r = await rpc('mg_start', { p_course: 0 });
    btn.disabled = false;
    if (!r.ok) return toast(r.th || r.code, 'err');
    go('golf/' + r.data.id);
  };

  rpc('bucks_wallet').then((bw) => {
    if (bw.ok && view.isConnected) {
      const el = $('#gBucksAmt', view);
      if (el) el.textContent = num(bw.data.balance);
    }
  }).catch(() => {});

  view.addEventListener('click', async (e) => {
    if (e.target.closest('#gBucksBtn')) return openBucksWalletModal();
    if (e.target.closest('#qGolfSolo') || e.target.closest('#cGolfSolo')) return quickGolfSolo(e.target.closest('button'));
    if (e.target.closest('#gbCreate') || e.target.closest('#gbCreateTop') || e.target.closest('#gbCreateEmpty')) return openCreateModal(gbFilter);
    if (e.target.closest('#gbCodeBtn') || e.target.closest('#gbCodeTop')) return openJoinCodeModal();
    if (e.target.closest('#gRadarRef')) return loadRadar();
    const gbf = e.target.closest('[data-gbf]');
    if (gbf) {
      gbFilter = gbf.dataset.gbf;
      $$('#gbTabs button', view).forEach((b) => b.classList.toggle('on', b === gbf));
      return paintRooms();
    }
    const gbRoute = e.target.closest('[data-gb-route]')?.dataset.gbRoute;
    if (gbRoute) return go(gbRoute);
    const gbJoin = e.target.closest('[data-gb-join]');
    if (gbJoin) {
      gbJoin.disabled = true;
      await joinRoomFlow(gbJoin.dataset.gbJoin, gbJoin.dataset.gbLocked === '1', gbJoin.dataset.gbTitle || '');
      if (gbJoin.isConnected) gbJoin.disabled = false;
      return;
    }
    const h = e.target.closest('[data-hist]')?.dataset.hist;
    if (h) return openAllHistory(h);
    if (e.target.closest('#wgo')) return spin();
    if (e.target.closest('#qCopy')) {
      const txt = quizShareText(); if (!txt) return;
      try { await navigator.clipboard.writeText(txt); toast(L('คัดลอกผลควิซแล้ว!', 'Quiz result copied!')); } catch { toast(L('คัดลอกไม่สำเร็จ', 'Copy failed'), 'bad'); }
      return;
    }
    if (e.target.closest('#qShare')) {
      const b = e.target.closest('#qShare'), txt = quizShareText(); if (!txt) return;
      b.disabled = true;
      const t = await rpc('my_team');
      if (!t.ok || !t.data.room) { b.disabled = false; return toast(L('ยังไม่มีแชทกลุ่มทีม', 'No team chat yet'), 'bad'); }
      const rr = await rpc('chat_send', { p_room: t.data.room, p_body: txt, p_request_id: requestId() });
      b.disabled = false;
      report(rr, L('แชร์ผลควิซลงแชททีมแล้ว!', 'Shared quiz result to team chat!'));
      return;
    }
    if (e.target.closest('#qTogRev')) {
      QShowRev = !QShowRev;
      if (QData) paintQuiz(QData);
      return;
    }
    const o = e.target.closest('[data-qc]');
    if (o && !o.disabled) {
      view.querySelectorAll('[data-qc]').forEach((b) => { b.disabled = true; });
      play4DSfx('putt');
      const r = await rpc('quiz_submit', { p_question_id: Number(o.dataset.qid) || null, p_choice: Number(o.dataset.qc) });
      if (!r.ok) { report(r); return loadQuiz(); }
      const st = await rpc('quiz_streak'); if (st.ok) QStreak = st.data;
      QShowRev = true;
      paintQuiz(r.data); setBal(r.data.balance); loadQuizHist();
      if (r.data.all_done) {
        const okCnt = Number(r.data.total_correct || 0);
        trigger4D(view, okCnt > 0 ? 'win' : 'task', {
          banner: okCnt === r.data.total ? '🏆 PERFECT QUIZ!' : '✅ QUIZ COMPLETED!',
          tone: okCnt > 0 ? 'fx-gold' : 'fx-mint',
          wave: true,
          confetti: !calm() && okCnt > 0 ? 75 : false,
        });
      } else {
        toast(L(`บันทึกคำตอบแล้ว (${r.data.answered_count}/${r.data.total}) — ลุยข้อถัดไป!`, `Saved (${r.data.answered_count}/${r.data.total}) — next!`), 'ok', 1400);
      }
    }
  });

  await Promise.all([loadRadar(), loadWheel(), loadQuiz()]);
  const radarTimer = setInterval(() => { if (view.isConnected && !document.hidden) loadRadar(); }, 10000);
  return () => clearInterval(radarTimer);
}
