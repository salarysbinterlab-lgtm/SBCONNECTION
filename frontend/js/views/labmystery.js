// js/views/labmystery.js — 🕵️ Lab Mystery (3D Studio UI: Phase 1–4 Assets & 3D Menu/Waiting Room → Phase 5 Full Engine)
import { S } from '../core/state.js';
import { L, esc, avatar, toast, $, $$ } from '../core/ui.js';

const PLAYER_COLORS = [
  { id: 'mint',   hex: '#00c3b3', th: 'มิ้นต์ SB', en: 'SB Mint' },
  { id: 'cyan',   hex: '#0ea5e9', th: 'ไซแอน', en: 'Cyan' },
  { id: 'purple', hex: '#8b5cf6', th: 'ม่วงนีออน', en: 'Neon Purple' },
  { id: 'gold',   hex: '#f59e0b', th: 'ทองแชมป์', en: 'Gold' },
  { id: 'rose',   hex: '#f43f5e', th: 'โรสเรด', en: 'Rose' },
  { id: 'lime',   hex: '#22c55e', th: 'เขียวมะนาว', en: 'Lime' },
  { id: 'orange', hex: '#f97316', th: 'ส้มแครอท', en: 'Carrot' },
  { id: 'pink',   hex: '#ec4899', th: 'ชมพูซากุระ', en: 'Sakura' },
  { id: 'indigo', hex: '#6366f1', th: 'ครามแล็บ', en: 'Indigo' },
  { id: 'white',  hex: '#e2e8f0', th: 'ขาวบริสุทธิ์', en: 'Lab White' },
];

export default async function labmystery(view) {
  let myColor = PLAYER_COLORS[0].hex;
  let maxP = 6, impostors = 1, fillBots = true, inWait = false;

  const paint = () => {
    const me = S.me || { name: 'Player' };
    if (inWait) {
      const slots = Array.from({ length: maxP }, (_, idx) => {
        if (idx === 0) return { joined: true, host: true, name: me.name, av: me.avatar, color: myColor, bot: false };
        if (fillBots && idx < Math.min(maxP, 4)) return { joined: true, host: false, name: `SB-Bot #${idx}`, av: null, color: PLAYER_COLORS[(idx + 1) % PLAYER_COLORS.length].hex, bot: true };
        return { joined: false };
      });
      view.innerHTML = `<div class="page gc3d-page" style="max-width:1080px">
        <section class="lm-wait-stage">
          <div class="gc3d-grid-floor" aria-hidden="true"></div>
          <div class="sp-sheen" aria-hidden="true"></div>
          <div class="lm-wait-in">
            <div class="gc3d-hero-top">
              <span class="sp-live-pill"><i class="sp-live-dot"></i> 🕵️ LAB MYSTERY · 3D WAITING HALL</span>
              <button type="button" class="btn3d sm glass" id="lmBackMenu">← ${L('กลับหน้าเมนู', 'Back to Menu')}</button>
            </div>
            <div class="w3d-head" style="margin:8px 0 16px">
              <div class="w3d-radar-ic" aria-hidden="true"><span></span><b>🕵️</b></div>
              <div class="grow" style="text-align:left">
                <h2 class="gc3d-title" style="margin:0 0 2px">${L('Waiting player join with me…', 'Waiting player join with me…')}</h2>
                <p class="gc3d-sub" style="margin:0">${L(`ห้อง 3D พรีวิว (Phase 1) · สูงสุด ${maxP} คน · สายลับ ${impostors} คน · ระบบเชื่อมต่อห้องจริงจะเปิดใน LM Phase 5`, `3D Lobby Preview (Phase 1) · Max ${maxP} players · ${impostors} Saboteur(s) · Live engine arrives in LM Phase 5`)}</p>
              </div>
              <button type="button" class="w3d-code" id="lmCode"><small>${L('รหัสห้อง', 'ROOM')}</small><b>LAB3D</b></button>
            </div>

            <div class="lm-podiums">${slots.map((s, i) => s.joined ? `
              <div class="w3d-slot joined lm-slot" style="--sc:${s.color}">
                <span class="lm-pod-ring"></span>
                ${s.bot ? `<span class="w3d-ball">🤖</span>` : avatar(s.av, s.name, 46)}
                <b class="ellipsis">${esc(s.name)}</b>
                <span class="w3d-st">${s.host ? '👑 ' + L('เจ้าของห้อง', 'Host') : s.bot ? '🤖 AI BOT' : '✅ READY'}</span>
              </div>` : `
              <div class="w3d-slot empty lm-slot">
                <span class="w3d-spin-ring"></span>
                <b>${L(`ช่องที่ ${i + 1}`, `Slot ${i + 1}`)}</b>
                <span class="w3d-st">⏳ Waiting…</span>
              </div>`).join('')}</div>

            <div class="lm-color-bar">
              <small style="color:#cbd5e1;font-weight:700">🎨 ${L('เลือกสีชุดกระต่ายของคุณ:', 'Pick your suit color:')}</small>
              <div class="row wrap" style="gap:7px">${PLAYER_COLORS.map((c) => `
                <button type="button" class="lm-col-dot ${myColor === c.hex ? 'on' : ''}" data-col="${c.hex}" title="${esc(L(c.th, c.en))}" style="background:${c.hex}"></button>`).join('')}</div>
            </div>

            <div class="row wrap between" style="margin-top:16px;gap:10px">
              <label class="check" style="color:#e2e8f0"><input type="checkbox" id="lmBots" ${fillBots ? 'checked' : ''}>
                <span>🤖 ${L('เติมบอทอัจฉริยะให้ครบห้อง', 'Auto-fill with Smart AI Bots')}</span></label>
              <div class="row wrap" style="gap:10px">
                <button type="button" class="btn3d purple" id="lmStartPreview">🚀 ${L('ทดสอบ 3D Launch (Phase 5)', 'Start Game (Phase 5)')}</button>
              </div>
            </div>
          </div>
        </section>
      </div>`;
      return;
    }

    view.innerHTML = `<div class="page gc3d-page" style="max-width:1100px">
      <section class="gc3d-hero lm-hero-3d">
        <div class="gc3d-grid-floor" aria-hidden="true"></div>
        <div class="sp-aurora" aria-hidden="true"></div>
        <div class="sp-sheen" aria-hidden="true"></div>
        <div class="gc3d-hero-in" style="max-width:610px">
          <div class="gc3d-hero-top">
            <span class="sp-live-pill"><i class="sp-live-dot"></i> 🕵️ LAB MYSTERY · 3D EDITION</span>
            <a class="btn3d sm glass" href="#/games">← ${L('กลับ Game Center', 'Game Center')}</a>
          </div>
          <h2 class="gc3d-title">${L('Lab Mystery · สายลับในห้องแล็บ SB', 'Lab Mystery · Saboteur in SB Lab')}</h2>
          <p class="gc3d-sub">${L('เกมสืบสวนปาร์ตี้ 1–10 คน + บอทอัจฉริยะ · เดินทำภารกิจ 7 ห้องแล็บ จับผิดสายลับด้วย Meeting Cards 3D', '1–10 player social deduction + Smart Bots · 7 lab rooms, 5 mini-tasks & 3D Meeting Cards')}</p>
          <div class="gc3d-quick-bar">
            <button type="button" class="btn3d purple" id="lmOpenWait">🚀 ${L('สร้างห้อง 3D (เข้าห้องรอ)', 'Create 3D Room')}</button>
            <button type="button" class="btn3d primary" id="lmQuickBot">🤖 ${L('ซ้อมกับบอท 6 คน', 'Quick 6-Player Bots')}</button>
          </div>
        </div>
      </section>

      <section class="g3d-modes" style="margin-bottom:16px">
        <div class="card pad gc3d-cab">
          <p class="card-title">⚙️ ${L('ตั้งค่าห้อง 3D ก่อนสร้าง', '3D Room Setup')}</p>
          <div class="form-grid">
            <label class="f"><span>👥 ${L('จำนวนผู้เล่นสูงสุด', 'Max Players')}</span>
              <select class="input" id="lmMaxP">${[4, 6, 8, 10].map((n) => `<option value="${n}" ${maxP === n ? 'selected' : ''}>${n} ${L('คน', 'Players')}</option>`).join('')}</select></label>
            <label class="f"><span>🕵️ ${L('จำนวนสายลับ', 'Saboteurs')}</span>
              <select class="input" id="lmImp"><option value="1" ${impostors === 1 ? 'selected' : ''}>1 ${L('คน', 'Saboteur')}</option><option value="2" ${impostors === 2 ? 'selected' : ''}>2 ${L('คน (ห้อง 8–10 คน)', 'Saboteurs (8–10p)')}</option></select></label>
          </div>
          <label class="check" style="margin-top:6px"><input type="checkbox" id="lmBots0" ${fillBots ? 'checked' : ''}>
            <span class="small">🤖 ${L('เปิดโหมดเติมบอทอัจฉริยะ (เล่นคนเดียวหรือเพื่อนไม่ครบได้ทันที)', 'Enable Smart AI Bots (play solo or fill empty slots)')}</span></label>
        </div>

        <div class="card pad gc3d-cab">
          <p class="card-title">🎬 ${L('ความคืบหน้า Studio 5 Phases', 'Studio 5-Phase Roadmap')}</p>
          <div class="stack small">
            <div class="row between"><span>🎨 Phase 1: 3D Menu, Lobby & Waiting Hall</span><span class="tag ok">✓ Ready</span></div>
            <div class="row between"><span>🐰 Phase 2: 3D Characters, Roles & Ghost Art</span><span class="tag accent">Next</span></div>
            <div class="row between"><span>🗺️ Phase 3: 3D Lab Map (7 ห้อง) & Rooms</span><span class="tag">Planned</span></div>
            <div class="row between"><span>🧪 Phase 4: 3D Items, 5 Mini-Tasks & Meeting Cards</span><span class="tag">Planned</span></div>
            <div class="row between"><span>⚙️ Phase 5: Deep Game Engine & SQL Backend</span><span class="tag">Planned</span></div>
          </div>
        </div>
      </section>

      <div id="lmShowcase"></div>
    </div>`;
  };

  view.addEventListener('change', (e) => {
    if (e.target.id === 'lmMaxP') maxP = Number(e.target.value);
    if (e.target.id === 'lmImp') impostors = Number(e.target.value);
    if (e.target.id === 'lmBots0' || e.target.id === 'lmBots') { fillBots = e.target.checked; if (inWait) paint(); }
  });
  view.addEventListener('click', (e) => {
    if (e.target.closest('#lmOpenWait') || e.target.closest('#lmQuickBot')) { inWait = true; paint(); return; }
    if (e.target.closest('#lmBackMenu')) { inWait = false; paint(); return; }
    const col = e.target.closest('[data-col]');
    if (col) { myColor = col.dataset.col; paint(); return; }
    if (e.target.closest('#lmCode')) { navigator.clipboard?.writeText('LAB3D').catch(() => {}); toast(L('คัดลอกรหัสห้องตัวอย่างแล้ว!', 'Preview room code copied!')); return; }
    if (e.target.closest('#lmStartPreview')) { toast(L('ระบบ 3D Lobby & Assets กำลังสร้างใน Phase 1–4 · ปุ่มเริ่มเกมจริงจะเปิดใน LM Phase 5 ครับ!', '3D Assets Phases 1–4 in progress — live match engine unlocks in LM Phase 5!'), 'info'); }
  });

  paint();
}
