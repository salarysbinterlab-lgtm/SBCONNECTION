// js/views/mbti.js — 🧠 หน้าทำแบบทดสอบ SB MBTI 33 ข้อ (32 ไทป์ -A/-T) + สถิติความหายากทั้งบริษัท SB Interlab
import { rpc } from '../core/api.js';
import { S } from '../core/state.js';
import { L, esc, icon, toast, report, $ } from '../core/ui.js';
import { go } from '../core/router.js';
import { MBTI_GROUPS, MBTI_TYPES, MBTI_QUESTIONS, scoreMbti } from '../core/mbti_data.js';
import { mbtiCardHtml, openMbtiDetailModal, wireMbtiCards } from '../core/mbti_card.js';

const CHOICES = [
  { v:  2, th: 'เห็นด้วยมาก',     en: 'Strongly Agree',    cls: 'c-p2' },
  { v:  1, th: 'เห็นด้วย',        en: 'Agree',             cls: 'c-p1' },
  { v:  0, th: 'กลางๆ / ไม่แน่ใจ', en: 'Neutral',           cls: 'c-0'  },
  { v: -1, th: 'ไม่เห็นด้วย',     en: 'Disagree',          cls: 'c-m1' },
  { v: -2, th: 'ไม่เห็นด้วยมาก',  en: 'Strongly Disagree', cls: 'c-m2' },
];

const AXIS_LABEL = {
  EI: ['⚡ พลังงาน (E / I)', 'Energy (E / I)'],
  SN: ['🔭 มุมมอง (S / N)', 'Mind (S / N)'],
  TF: ['🧭 การตัดสินใจ (T / F)', 'Nature (T / F)'],
  JP: ['📋 สไตล์การทำงาน (J / P)', 'Tactics (J / P)'],
  AT: ['💎 ตัวตน & ความนิ่ง (-A / -T)', 'Identity (-A / -T)'],
};

export default async function mbti(view, sub) {
  view.innerHTML = `<div class="page mbti-page" style="max-width:960px"><div class="skel" style="height:280px"></div></div>`;
  const [myRes, stRes] = await Promise.all([rpc('mbti_get'), rpc('mbti_stats')]);
  if (!view.isConnected) return;

  let mine = myRes.ok ? myRes.data : { has_result: false };
  let stats = stRes.ok ? stRes.data : { total: 0, dist: [] };
  let mode = (sub === 'test' && !mine.has_result) ? 'quiz' : 'overview';
  if (sub === 'test' && mine.has_result) {
    toast(L('คุณทำแบบทดสอบ MBTI ไปแล้ว (หากต้องการทำใหม่ กรุณาแจ้งแอดมินรีเซ็ตให้ครับ)', 'You already completed MBTI (ask an admin to reset it)'), 'info', 3400);
  }
  let qIdx = 0;
  let answers = {};
  let saving = false;

  const paint = () => {
    if (!view.isConnected) return;
    if (mode === 'quiz') return paintQuiz();
    if (mode === 'reveal') return paintReveal();
    paintOverview();
  };

  // ── 1) หน้าภาพรวม + การ์ดของฉัน + สถิติทั้งบริษัท + สารานุกรม 16 ไทป์ ──
  const paintOverview = () => {
    const distMap = Object.fromEntries((stats.dist || []).map((d) => [d.type, d]));
    const maxCnt = Math.max(1, ...(stats.dist || []).map((d) => d.count));

    view.innerHTML = `<div class="page mbti-page" style="max-width:960px">
      <div class="mbti-top-bar">
        <div>
          <h2>🧠 ${L('SB MBTI · 32 ไทป์บุคลิกภาพ', 'SB MBTI · 32 Personality Types')}</h2>
          <p class="muted small">${L('ค้นหาตัวตนฉบับมาสคอตกระต่าย 3D พร้อมเทียบความหายากระดับโลก & ชาว SB Interlab', 'Discover your 3D Mascot Bunny type with global & SB Interlab rarity stats')}</p>
        </div>
        <div class="row wrap">
          ${mine.has_result
            ? `<span class="tag ok">🔒 ${L('ทำแบบทดสอบแล้ว · แจ้งแอดมินหากต้องการรีเซ็ต', 'Test completed · Ask admin to reset')}</span>`
            : `<button class="btn primary" id="startQuizBtn">✨ ${L('เริ่มทำแบบทดสอบ (2 นาที)', 'Start Test (2 mins)')}</button>`}
          <a class="btn ghost" href="#/people/${encodeURIComponent(S.me.emp_id)}">${icon('user', 16)} ${L('โปรไฟล์ของฉัน', 'My Profile')}</a>
        </div>
      </div>

      <section class="mbti-my-sec">
        ${mbtiCardHtml(mine, { compact: false, isMe: true, showAxes: true, showPeers: true })}
      </section>

      <section class="card pad mbti-stats-card">
        <div class="mbti-stats-hd">
          <div>
            <h3>📊 ${L('อันดับไทป์ยอดฮิตใน SB Interlab', 'SB Interlab MBTI Distribution')}</h3>
            <small class="muted">${L(`มีชาว SB ทำแบบทดสอบแล้วทั้งหมด ${stats.total} คน`, `${stats.total} SB teammates tested so far`)}</small>
          </div>
          ${stats.total ? `<span class="tag accent">🏢 ${stats.total} ${L('คน', 'people')}</span>` : ''}
        </div>
        ${(stats.dist || []).length ? `<div class="mbti-dist-list">${stats.dist.map((d, i) => {
          const info = MBTI_TYPES[d.type];
          if (!info) return '';
          const w = Math.max(6, Math.round((d.count / maxCnt) * 100));
          return `<div class="mbti-dist-row" data-preview="${esc(d.type)}" role="button" tabindex="0">
            <span class="mbti-dist-rk">#${i + 1}</span>
            <img class="mbti-art mbti-dist-img" src="${esc(info.img)}" alt="${esc(d.type)}" loading="lazy">
            <div class="grow">
              <div class="mbti-dist-meta">
                <b>${esc(d.type)} · ${esc(L(info.th, info.en))}</b>
                <span class="muted small">${d.count} ${L('คน', '')} (${d.pct}%) · 🌍 ${info.rarity}%</span>
              </div>
              <div class="mbti-dist-bar"><i style="width:${w}%;background:${info.color}"></i></div>
            </div>
          </div>`;
        }).join('')}</div>` : `<p class="muted small" style="margin:8px 0 0">${L('ยังไม่มีข้อมูลสถิติบริษัท — มาเป็นคนแรกที่ทำแบบทดสอบกันเลย!', 'No company data yet — be the first to take the test!')}</p>`}
      </section>

      <section class="card pad mbti-enc-card">
        <h3>🐰 ${L('คลังบุคลิกภาพทั้ง 16 ไทป์ (แตะเพื่อดูรายละเอียด)', 'All 16 Personality Types (Tap to explore)')}</h3>
        <p class="muted small" style="margin:0 0 14px">${L('แต่ละไทป์แบ่งย่อยอีก 2 สาย คือ -A (กรอบทอง · มั่นใจใจเย็น) และ -T (กรอบโฮโลแกรม · เป๊ะพัฒนาตัวตลอด) รวมเป็น 32 ไทป์ย่อย', 'Each type splits into -A (Gold frame · Assertive) and -T (Holo frame · Turbulent) for 32 subtypes.')}</p>
        ${Object.entries(MBTI_GROUPS).map(([gKey, g]) => {
          const list = Object.values(MBTI_TYPES).filter((t) => t.group === gKey);
          return `<div class="mbti-enc-grp">
            <div class="mbti-enc-gtitle" style="color:${g.color}">${esc(L(g.th, g.en))}</div>
            <div class="mbti-enc-grid">${list.map((t) => {
              const sd = distMap[t.code];
              return `<button type="button" class="mbti-enc-item ${mine.base_type === t.code ? 'is-me' : ''}" data-preview="${esc(t.code)}" style="--mbti-c:${t.color}">
                <img class="mbti-art" src="${esc(t.img)}" alt="${esc(t.code)}" loading="lazy">
                <b>${esc(t.code)}</b>
                <span>${esc(L(t.th, t.en))}</span>
                <small>🌍 ${t.rarity}%${sd ? ` · 🏢 ${sd.count}` : ''}</small>
              </button>`;
            }).join('')}</div>
          </div>`;
        }).join('')}
      </section>
    </div>`;

    wireMbtiCards(view, mine, true);
    $('#startQuizBtn', view)?.addEventListener('click', () => {
      answers = {};
      qIdx = 0;
      mode = 'quiz';
      paint();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    view.querySelectorAll('[data-preview]').forEach((el) => {
      el.addEventListener('click', () => {
        const code = el.dataset.preview;
        const sd = distMap[code];
        openMbtiDetailModal({
          has_result: true,
          base_type: code,
          variant: mine.base_type === code ? mine.variant : 'A',
          scores: mine.base_type === code ? mine.scores : {},
          company: { total: stats.total, same: sd ? sd.count : 0, pct: sd ? sd.pct : 0, peers: [] },
        }, false);
      });
    });
  };

  // ── 2) หน้าทำแบบทดสอบ 33 ข้อ ──
  const paintQuiz = () => {
    const total = MBTI_QUESTIONS.length;
    const q = MBTI_QUESTIONS[qIdx];
    const doneCount = Object.keys(answers).length;
    const pct = Math.round(((qIdx + (answers[q.id] !== undefined ? 1 : 0)) / total) * 100);
    const curVal = answers[q.id];
    const axLbl = AXIS_LABEL[q.axis] || AXIS_LABEL.EI;

    view.innerHTML = `<div class="page mbti-page" style="max-width:720px">
      <div class="mbti-quiz-card card pad">
        <div class="mbti-q-top">
          <button type="button" class="btn sm ghost" id="qExit">← ${L('กลับ', 'Back')}</button>
          <span class="mbti-q-axis">${esc(L(axLbl[0], axLbl[1]))}</span>
          <span class="mbti-q-cnt"><b>${qIdx + 1}</b> / ${total}</span>
        </div>
        <div class="mbti-q-prog"><i style="width:${pct}%"></i></div>

        <div class="mbti-q-body">
          <div class="mbti-q-num">${L(`คำถามข้อที่ ${qIdx + 1}`, `Question ${qIdx + 1}`)}</div>
          <h3 class="mbti-q-text">${esc(L(q.th, q.en))}</h3>
          <div class="mbti-choices">
            ${CHOICES.map((c) => `<button type="button" class="mbti-choice ${c.cls} ${curVal === c.v ? 'on' : ''}" data-val="${c.v}">
              <span class="mbti-choice-dot"></span>
              <span class="grow">${esc(L(c.th, c.en))}</span>
              ${curVal === c.v ? '<span>✓</span>' : ''}
            </button>`).join('')}
          </div>
        </div>

        <div class="mbti-q-nav">
          <button type="button" class="btn ghost" id="qPrev" ${qIdx === 0 ? 'disabled' : ''}>← ${L('ข้อก่อนหน้า', 'Previous')}</button>
          ${qIdx < total - 1
            ? `<button type="button" class="btn" id="qNext" ${curVal === undefined ? 'disabled' : ''}>${L('ข้อถัดไป', 'Next')} →</button>`
            : `<button type="button" class="btn primary" id="qFinish" ${doneCount < total || saving ? 'disabled' : ''}>✨ ${saving ? L('กำลังวิเคราะห์…', 'Analyzing…') : L('ดูผลลัพธ์ & รับการ์ด 3D!', 'Reveal My 3D Card!')}</button>`}
        </div>
      </div>
    </div>`;

    $('#qExit', view).onclick = () => { mode = 'overview'; paint(); };
    $('#qPrev', view).onclick = () => { if (qIdx > 0) { qIdx--; paintQuiz(); } };
    $('#qNext', view)?.addEventListener('click', () => { if (qIdx < total - 1) { qIdx++; paintQuiz(); } });

    view.querySelectorAll('[data-val]').forEach((btn) => {
      btn.addEventListener('click', () => {
        answers[q.id] = Number(btn.dataset.val);
        if (qIdx < total - 1) {
          qIdx++;
          paintQuiz();
        } else {
          paintQuiz();
        }
      });
    });

    $('#qFinish', view)?.addEventListener('click', async () => {
      if (saving) return;
      saving = true;
      paintQuiz();
      const res = scoreMbti(answers);
      const sv = await rpc('mbti_save', { p_base: res.base_type, p_variant: res.variant, p_scores: res.scores });
      saving = false;
      if (!report(sv)) { paintQuiz(); return; }
      mine = sv.data;
      const st2 = await rpc('mbti_stats');
      if (st2.ok) stats = st2.data;
      mode = 'reveal';
      paint();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      const info = MBTI_TYPES[mine.base_type];
      import('../core/fx.js').then((f) => f.pop('success', `🎉 ${mine.full_type} · ${L(info.th, info.en)}`, L('บันทึกการ์ด 3D ขึ้นหน้าแรกและโปรไฟล์แล้ว!', 'Your 3D Card is now on Home & Profile!'), { burst: true })).catch(() => {});
    });
  };

  // ── 3) หน้าเฉลยการ์ด 3D ──
  const paintReveal = () => {
    view.innerHTML = `<div class="page mbti-page mbti-reveal" style="max-width:860px">
      <div class="mbti-reveal-hd">
        <span class="mbti-pill-new">🎉 UNLOCKED · SB MBTI 3D CARD</span>
        <h2>${L('นี่คือบุคลิกภาพที่แท้จริงของคุณ!', 'Here is your true SB Personality!')}</h2>
        <p class="muted small">${L('การ์ด 3D ใบนี้ถูกติดไว้บนหน้าแรกและหน้าโปรไฟล์ของคุณเรียบร้อยแล้ว', 'This 3D card is now displayed on your Home & Profile pages.')}</p>
      </div>
      <div class="mbti-reveal-pop">
        ${mbtiCardHtml(mine, { compact: false, isMe: false, showAxes: true, showPeers: true })}
      </div>
      <div class="row wrap center" style="justify-content:center;gap:10px;margin-top:16px">
        <a class="btn primary" href="#/people/${encodeURIComponent(S.me.emp_id)}">👤 ${L('ไปดูการ์ดบนโปรไฟล์', 'View on My Profile')}</a>
        <a class="btn" href="#/home">🏠 ${L('กลับหน้าแรก', 'Back to Home')}</a>
        <button type="button" class="btn ghost" id="toOverview">📊 ${L('ดูสถิติทั้งบริษัท', 'Company Stats')}</button>
      </div>
    </div>`;
    wireMbtiCards(view, mine, true);
    $('#toOverview', view).onclick = () => { mode = 'overview'; paint(); };
  };

  paint();
}
