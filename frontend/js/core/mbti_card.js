// js/core/mbti_card.js — 🃏 การ์ดบุคลิกภาพ 3D SB MBTI (แยกกรอบ -A ทอง vs -T โฮโลแกรม + % ความหายากโลก & บริษัท)
import { MBTI_GROUPS, MBTI_TYPES, MBTI_VARIANTS } from './mbti_data.js';
import { L, esc, avatar, modal } from './ui.js';

const FALLBACK_IMG = 'img/ui/hero-bunny.webp';

/** แปลงแถบคะแนน 5 แกนเป็น HTML */
export function mbtiAxesHtml(scores = {}) {
  const rows = [
    ['E', 'I', L('เปิดเผย (E)', 'Extraverted'), L('เก็บตัว (I)', 'Introverted'), Number(scores.e ?? 50), '#00c3b3'],
    ['S', 'N', L('เน้นความจริง (S)', 'Observant'), L('เน้นไอเดีย (N)', 'Intuitive'), Number(scores.s ?? 50), '#0ea5e9'],
    ['T', 'F', L('ใช้เหตุผล (T)', 'Thinking'), L('ใช้ความรู้สึก (F)', 'Feeling'), Number(scores.t ?? 50), '#8b5cf6'],
    ['J', 'P', L('วางแผนเป๊ะ (J)', 'Judging'), L('ยืดหยุ่น (P)', 'Prospecting'), Number(scores.j ?? 50), '#f59e0b'],
    ['A', 'T', L('มั่นใจใจเย็น (-A)', 'Assertive'), L('เป๊ะพัฒนาตัว (-T)', 'Turbulent'), Number(scores.a ?? 50), '#ec4899'],
  ];
  return `<div class="mbti-axes">${rows.map(([lCode, rCode, lLbl, rLbl, lPct, col]) => {
    const p = Math.max(1, Math.min(99, Math.round(lPct)));
    const r = 100 - p;
    const leftWin = p >= 50;
    return `<div class="mbti-ax">
      <div class="mbti-ax-lbl">
        <span class="${leftWin ? 'win' : ''}">${esc(lLbl)} <b>${p}%</b></span>
        <span class="${!leftWin ? 'win' : ''}"><b>${r}%</b> ${esc(rLbl)}</span>
      </div>
      <div class="mbti-ax-track" style="--ax-c:${col}">
        <i style="width:${leftWin ? p : r}%;${leftWin ? 'left:0' : 'right:0'}"></i>
        <b class="mbti-ax-dot" style="left:${p}%">${leftWin ? lCode : rCode}</b>
      </div>
    </div>`;
  }).join('')}</div>`;
}

/** การ์ดชวนทำแบบทดสอบ (เมื่อยังไม่มีผล MBTI) */
export function mbtiCtaHtml({ compact = false, isMe = true } = {}) {
  if (!isMe) {
    return `<div class="mbti-empty muted small">🧠 ${L('เพื่อนคนนี้ยังไม่ได้ทำแบบทดสอบ SB MBTI', 'Has not taken the SB MBTI test yet')}</div>`;
  }
  if (compact) {
    return `<a class="mbti-home-cta" href="#/mbti">
      <div class="mbti-home-cta-art"><img src="${FALLBACK_IMG}" alt="SB MBTI" loading="lazy"></div>
      <div class="grow">
        <span class="mbti-pill-new">✨ NEW · 32 TYPES</span>
        <b>${L('คุณเป็นน้องกระต่ายสายไหน?', 'Which SB Bunny type are you?')}</b>
        <small class="muted">${L('ทำแบบทดสอบ MBTI 2 นาที รับการ์ด 3D ประจำตัว', '2-min MBTI test · Unlock your 3D Mascot Card')}</small>
      </div>
      <span class="btn sm primary">${L('เริ่มเลย', 'Start')}</span>
    </a>`;
  }
  return `<div class="mbti-cta-box">
    <img class="mbti-cta-img" src="${FALLBACK_IMG}" alt="SB MBTI" loading="lazy">
    <div class="grow">
      <span class="mbti-pill-new">🧠 SB MBTI · 32 TYPES</span>
      <h3>${L('ค้นหาบุคลิกภาพและรับการ์ดมาสคอต 3D ของคุณ!', 'Discover your personality & unlock your 3D Bunny Card!')}</h3>
      <p class="muted small">${L('ตอบคำถาม 33 ข้อ (2 นาที) รู้ทั้งไทป์ -A/-T, % ความหายากระดับโลก & ในบริษัท SB Interlab, ข้อดี-ข้อควรระวัง พร้อมขึ้นโชว์บนโปรไฟล์และหน้าแรก', '33 quick questions (2 mins) revealing your -A/-T subtype, global & SB Interlab rarity %, strengths, and 3D card on your profile & home.')}</p>
      <a class="btn primary" href="#/mbti/test">✨ ${L('เริ่มทำแบบทดสอบเลย', 'Take the MBTI Test')}</a>
    </div>
  </div>`;
}

/** การ์ด 3D MBTI Mascot (โหมดเต็มสำหรับ Profile/#mbti หรือโหมดกะทัดรัดสำหรับ Home) */
export function mbtiCardHtml(data, { compact = false, isMe = false, showAxes = true, showPeers = true } = {}) {
  if (!data || !data.has_result || !MBTI_TYPES[data.base_type]) {
    return mbtiCtaHtml({ compact, isMe });
  }
  const info = MBTI_TYPES[data.base_type];
  const grp = MBTI_GROUPS[info.group] || MBTI_GROUPS.diplomats;
  const vKey = data.variant === 'T' ? 'T' : 'A';
  const vInfo = MBTI_VARIANTS[vKey];
  const full = `${info.code}-${vKey}`;
  const vCls = vKey === 'T' ? 'mbti-var-t' : 'mbti-var-a';
  const comp = data.company || {};
  const compTxt = comp.total > 0
    ? L(`ใน SB: ${comp.pct}% (${comp.same}/${comp.total} คน)`, `In SB: ${comp.pct}% (${comp.same}/${comp.total})`)
    : L('คนแรกใน SB!', 'First in SB!');

  if (compact) {
    return `<div class="mbti-3d-mini ${vCls}" data-mbti-open style="--mbti-c:${info.color};--mbti-bg:${grp.bg}" role="button" tabindex="0">
      <div class="mbti-mini-glow" aria-hidden="true"></div>
      <div class="mbti-mini-art">
        <img class="mbti-art" src="${esc(info.img)}" alt="${esc(full)}" loading="lazy">
        <span class="mbti-var-chip">${vKey === 'A' ? '👑 -A' : '⚡ -T'}</span>
      </div>
      <div class="mbti-mini-body">
        <div class="mbti-mini-top">
          <span class="mbti-code-badge">${esc(full)}</span>
          <span class="mbti-rarity-chip">${esc(info.tier)} · ${info.rarity}%</span>
        </div>
        <b class="mbti-mini-title">${esc(L(info.th, info.en))}</b>
        <small class="mbti-mini-sub">${esc(L(info.summary_th, info.summary_en))}</small>
        <div class="mbti-mini-foot">
          <span class="mbti-sb-chip">🏢 ${esc(compTxt)}</span>
          <span class="mbti-tap-hint">${L('แตะดูการ์ดเต็ม ›', 'View full card ›')}</span>
        </div>
      </div>
    </div>`;
  }

  const peers = (comp.peers || []).slice(0, 6);
  return `<div class="mbti-card-shell ${vCls}" style="--mbti-c:${info.color};--mbti-bg:${grp.bg}">
    <div class="mbti-card-3d" data-mbti-tilt>
      <div class="mbti-card-shine" aria-hidden="true"></div>
      <div class="mbti-card-top">
        <span class="mbti-grp-pill">${esc(L(grp.th, grp.en))}</span>
        <span class="mbti-var-pill">${vKey === 'A' ? '👑 ' : '⚡ '}${esc(L(vInfo.th, vInfo.en))}</span>
      </div>

      <div class="mbti-card-hero">
        <div class="mbti-art-wrap">
          <img class="mbti-art" src="${esc(info.img)}" alt="${esc(full)}" loading="lazy">
        </div>
        <div class="mbti-hero-info">
          <div class="mbti-code-big">${esc(full)}</div>
          <h3 class="mbti-title-big">${esc(L(info.th, info.en))}</h3>
          <div class="mbti-en-sub">${esc(info.en)}</div>
          <div class="mbti-rarity-row">
            <span class="mbti-r-pill world">🌍 ${L(`โลก ${info.rarity}%`, `Global ${info.rarity}%`)} · ${esc(info.tier)}</span>
            <span class="mbti-r-pill sb">🏢 ${esc(compTxt)}</span>
          </div>
        </div>
      </div>

      <p class="mbti-summary">${esc(L(info.summary_th, info.summary_en))}</p>

      <div class="mbti-traits">
        <div class="mbti-trait-col pros">
          <b>✨ ${L('จุดเด่นของคุณ', 'Strengths')}</b>
          <ul>${info.pros_th.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
        </div>
        <div class="mbti-trait-col cons">
          <b>💡 ${L('มุมที่ควรระวัง', 'Watch-outs')}</b>
          <ul>${info.cons_th.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
        </div>
      </div>

      ${showAxes && data.scores && Object.keys(data.scores).length ? `<div class="mbti-sec-box">
        <b class="mbti-sec-hd">📊 ${L('สัดส่วนบุคลิกภาพ 5 มิติ', '5-Axis Personality Breakdown')}</b>
        ${mbtiAxesHtml(data.scores)}
      </div>` : ''}

      <div class="mbti-card-foot">
        <div class="mbti-match-row">
          <span class="muted small">🤝 ${L('คู่หูในออฟฟิศที่เข้ากันสุด:', 'Best office partners:')}</span>
          ${(info.match || []).map((mc) => {
            const mi = MBTI_TYPES[mc];
            return mi ? `<span class="mbti-match-pill" style="--mc:${mi.color}">${esc(mc)} · ${esc(L(mi.th, mi.en))}</span>` : '';
          }).join('')}
        </div>
        ${showPeers && peers.length ? `<div class="mbti-peers-row">
          <span class="muted small">🐰 ${L('เพื่อน SB ไทป์เดียวกัน:', 'SB teammates with same type:')}</span>
          <div class="mbti-peers-list">${peers.map((pr) => `<a class="mbti-peer" href="#/people/${encodeURIComponent(pr.emp_id)}" title="${esc(pr.name)} (${esc(pr.full_type)})">
            ${avatar(pr.avatar, pr.name, 26)}<span>${esc(pr.name)}</span></a>`).join('')}</div>
        </div>` : ''}
      </div>
    </div>

    ${isMe ? `<div class="mbti-card-actions">
      <span class="tag">🔒 ${L('ทำแบบทดสอบแล้ว (แจ้งแอดมินหากต้องการรีเซ็ต)', 'Completed (ask admin to reset)')}</span>
      <a class="btn sm ghost" href="#/mbti">📊 ${L('ดูสถิติทั้งบริษัท', 'Company stats')}</a>
    </div>` : ''}
  </div>`;
}

/** เปิด Modal ดูการ์ดเต็ม 3D (ใช้เมื่อกดจากการ์ดย่อหน้า Home หรือดูตัวอย่างไทป์อื่น) */
export function openMbtiDetailModal(data, isMe = false) {
  if (!data || !data.base_type || !MBTI_TYPES[data.base_type]) return;
  const info = MBTI_TYPES[data.base_type];
  const full = `${info.code}-${data.variant === 'T' ? 'T' : 'A'}`;
  modal({
    title: `🧠 ${full} · ${L(info.th, info.en)}`,
    wide: true,
    body: mbtiCardHtml({ ...data, has_result: true }, { compact: false, isMe, showAxes: !!(data.scores && Object.keys(data.scores).length), showPeers: true }),
    onOpen: (m) => wireMbtiCards(m, data, isMe),
  });
}

/** ผูก 3D Tilt + Fallback รูปภาพ (ปลอดภัยตาม CSP) + คลิกเปิด Modal */
export function wireMbtiCards(root, data = null, isMe = false) {
  if (!root) return;
  // 1) รูปสำรอง (ไม่ใช้ inline onerror เพื่อผ่าน CSP + กันกรณีรูปโหลดพลาดก่อนผูก listener)
  root.querySelectorAll('img.mbti-art').forEach((img) => {
    if (img.dataset.mbtiFb) return;
    img.dataset.mbtiFb = '1';
    const useFb = () => {
      if (img.src.includes(FALLBACK_IMG)) return;
      img.src = FALLBACK_IMG;
      img.classList.add('is-fallback');
    };
    img.addEventListener('error', useFb);
    if (img.complete && img.naturalWidth === 0) useFb();
  });

  // 2) กดการ์ดย่อหน้า Home → เปิด Modal การ์ดเต็ม
  root.querySelectorAll('[data-mbti-open]').forEach((el) => {
    if (el.dataset.mbtiWired) return;
    el.dataset.mbtiWired = '1';
    const open = () => { if (data) openMbtiDetailModal(data, isMe); };
    el.addEventListener('click', open);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  });

  // 3) 3D Pointer Tilt บนจอคอม (เบาๆ ลื่นๆ ไม่กิน CPU)
  if (window.matchMedia && window.matchMedia('(hover: hover)').matches) {
    root.querySelectorAll('[data-mbti-tilt]').forEach((card) => {
      if (card.dataset.tiltWired) return;
      card.dataset.tiltWired = '1';
      card.addEventListener('mousemove', (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `perspective(1000px) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg)`;
        card.style.setProperty('--mx', `${Math.round((x + 0.5) * 100)}%`);
        card.style.setProperty('--my', `${Math.round((y + 0.5) * 100)}%`);
      });
      card.addEventListener('mouseleave', () => {
        card.style.transform = '';
      });
    });
  }
}
