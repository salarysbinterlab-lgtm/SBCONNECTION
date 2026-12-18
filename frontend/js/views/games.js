// js/views/games.js — เกม: วงล้อเสี่ยงโชค (5 ช่อง แอดมินตั้งรางวัล) · ควิซรายวัน
// ทั้งสองเกมปิดไว้เป็นค่าเริ่ม — แอดมินเปิดที่ แอดมิน > เกม · ปิดอยู่ = หน้านี้บอกว่ายังไม่เปิด
import { rpc, requestId } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { L, esc, icon, avatar, num, ago, report, empty, toast, modal, $ } from '../core/ui.js';

const lbl = (s) => (S.prefs.lang === 'en' && s.label_en) || s.label_th;
const calm = () => document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;

// SVG วงล้อ 5 ช่อง — ช่องที่ 1 เริ่มที่ด้านบน หมุนตามเข็ม (ช่อง i อยู่กึ่งกลางที่มุม i*72+36)
function wheelSvg(slots) {
  const R = 150, c = 160, n = slots.length || 5, step = 360 / n;
  const pt = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return [c + r * Math.cos(a), c + r * Math.sin(a)]; };
  return `<svg viewBox="0 0 320 320" class="wheel-svg" role="img" aria-label="${L('วงล้อเสี่ยงโชค', 'Lucky wheel')}">
    ${slots.map((s, i) => {
      const [x1, y1] = pt(i * step, R), [x2, y2] = pt((i + 1) * step, R), mid = i * step + step / 2, [tx, ty] = pt(mid, R * 0.6);
      const text = lbl(s), flip = mid > 90 && mid < 270, rot = flip ? mid + 180 : mid;          // ครึ่งล่างพลิก 180° ไม่ให้ตัวหนังสือกลับหัว
      const art = s.kind === 'points' ? 'img/game/coin-128.png' : s.kind === 'none' ? 'img/game/no-prize-icon-128.png' : null;
      const em = s.kind === 'reward' ? '🎁' : '🎉', ay = flip ? 6 : -40, ly = flip ? -12 : 20;    // รูป/อีโมจิอยู่ฝั่งขอบนอกเสมอ
      return `<path d="M${c},${c} L${x1.toFixed(1)},${y1.toFixed(1)} A${R},${R} 0 0,1 ${x2.toFixed(1)},${y2.toFixed(1)} Z" fill="${esc(s.color)}" stroke="#fff" stroke-width="3"/>
        <g transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) rotate(${rot})">
          ${art ? `<image href="${art}" x="-17" y="${flip ? 2 : -46}" width="34" height="34"/>` : `<text x="0" y="${ay + 26}" text-anchor="middle" font-size="24">${em}</text>`}
          <text x="0" y="${ly}" text-anchor="middle" font-size="${text.length > 10 ? 12 : 14}" font-weight="700" fill="#fff" style="paint-order:stroke" stroke="rgba(0,0,0,.18)" stroke-width="2">${esc(text.length > 14 ? text.slice(0, 13) + '…' : text)}</text></g>`;
    }).join('')}
    <circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="rgba(255,255,255,.9)" stroke-width="6"/>
  </svg>`;
}

export default async function games(view) {
  view.innerHTML = `<div class="page" style="max-width:980px">
    <div class="page-head"><h2>🎮 ${L('เกม', 'Games')}</h2><span class="spacer"></span><span class="balance-pill" id="gbal">${num(S.balance)} ${L('แต้ม', 'pts')}</span></div>
    <a class="card pad cg-promo" href="#/carrot"><span class="cg-promo-ic" aria-hidden="true">🥕🐰</span>
      <span class="grow"><b>${L('กระต่ายปาแครอท', 'Bunny carrot toss')}</b><small class="muted">${L('ท้าเพื่อนที่ออนไลน์อยู่ · เล่นสด 2 คน · มีอันดับในเกม', 'Challenge an online friend · live 1-on-1 · mini-game leaderboard')}</small></span>
      <span class="tag accent">${L('เล่นเลย', 'Play')}</span></a>
    <a class="card pad cg-promo" href="#/golf"><span class="cg-promo-ic" aria-hidden="true">⛳</span>
      <span class="grow"><b>${L('มินิกอล์ฟ SB', 'Mini Golf SB')}</b><small class="muted">${L('ตีให้ลงหลุมด้วยจำนวนครั้งน้อยที่สุด · สกอร์รวมน้อยสุดชนะ เหมือนกอล์ฟจริง', 'Sink it in as few strokes as you can · lowest total wins, like real golf')}</small></span>
      <span class="tag accent">${L('เล่นเลย', 'Play')}</span></a>
    <div class="games-grid"><div id="wheel"><div class="card pad"><div class="skel" style="height:320px"></div></div></div><div id="quiz"><div class="card pad"><div class="skel" style="height:220px"></div></div></div></div></div>`;
  const setBal = (b) => { if (b == null) return; S.balance = b; emit('balance'); $('#gbal', view).textContent = `${num(b)} ${L('แต้ม', 'pts')}`; };

  // ── วงล้อ ────────────────────────────────────────────────────────────────────
  let W = null, rot = 0, spinning = false;
  const wheelInfo = () => W.mode === 'accumulate'
    ? L(`ได้สิทธิ์หมุนวันละ 1 ครั้ง ไม่หมุนเก็บสะสมได้สูงสุด ${W.max_bank} ครั้ง`, `1 spin a day — unused spins bank up to ${W.max_bank}`)
    : L('หมุนได้วันละ 1 ครั้ง · พรุ่งนี้มาใหม่', '1 spin per day · come back tomorrow');
  const paintWheel = () => {
    const box = $('#wheel', view);
    if (!W.enabled) { box.innerHTML = `<div class="card pad">${empty(L('วงล้อเสี่ยงโชคยังไม่เปิดให้เล่น — รอประกาศจากฝ่ายบุคคลนะ', 'The lucky wheel is not open yet — watch for an announcement'), 'gift')}</div>`; return; }
    box.innerHTML = `<div class="card pad wheel-card"><p class="card-title">🎡 ${L('วงล้อเสี่ยงโชค', 'Lucky wheel')}<span class="tag ${W.spins ? 'accent' : ''}" id="wspins" style="margin-left:auto">${L('สิทธิ์', 'Spins')} ${W.spins}</span></p>
      <div class="wheel-wrap"><div class="wheel-pin" aria-hidden="true"></div><div class="wheel-rot" id="wrot" style="transform:rotate(${rot}deg)">${wheelSvg(W.slots)}</div>
        <button class="wheel-hub" id="wgo" ${W.spins ? '' : 'disabled'}>${W.spins ? L('หมุน!', 'SPIN') : '⏳'}</button></div>
      <p class="muted small center" style="margin:10px 0 0">${wheelInfo()}</p>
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
    const isW = fn === 'wheel_history';
    const rowHtml = isW ? wheelRow : quizRow;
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
      onOpen: (m) => {
        loadPage(m);
        m.querySelector('#ghMore').onclick = (ev) => { ev.currentTarget.disabled = true; loadPage(m); };
      },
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
    const target = 360 - (i * step + step / 2) + jitter;                         // ให้กึ่งกลางช่องมาอยู่ใต้หมุด (ด้านบน)
    rot = rot - (rot % 360) + (calm() ? 360 : 360 * 6) + target;
    const wr = $('#wrot', view); wr.style.transition = `transform ${calm() ? 0.6 : 4.2}s cubic-bezier(.17,.67,.16,1)`; wr.style.transform = `rotate(${rot}deg)`;
    setTimeout(() => {
      spinning = false; W.spins = d.spins;
      const win = d.kind !== 'none';
      const msg = d.kind === 'points' ? L(`ได้ +${num(d.points)} แต้ม!`, `You won +${num(d.points)} points!`)
        : d.kind === 'reward' ? L(`ได้ ${esc(lbl(d))}! ฝ่ายบุคคลจะติดต่อให้ไปรับ (ดูในของรางวัล > ของฉัน)`, `You won ${esc(lbl(d))}! HR will arrange it (see Rewards > Mine)`)
        : d.kind === 'gift' ? L(`ได้ ${esc(lbl(d))}! ฝ่ายบุคคลจะแจ้งวิธีรับของ`, `You won ${esc(lbl(d))}! HR will tell you how to collect it`)
        : L(`${esc(lbl(d))} — ไว้ลุ้นใหม่นะ 🍀`, `${esc(lbl(d))} — better luck next time 🍀`);
      $('#wres', view).innerHTML = `<div class="wheel-win ${win ? 'yes' : ''}">${win ? '🎉 ' : ''}${msg}</div>`;
      $('#wspins', view).textContent = `${L('สิทธิ์', 'Spins')} ${d.spins}`;
      const go = $('#wgo', view); go.disabled = !d.spins; go.textContent = d.spins ? L('หมุน!', 'SPIN') : '⏳';
      setBal(d.balance);
      loadWheelHist();
      if (win && !calm()) import('../core/fx.js').then((f) => { const b = $('#wrot', view).getBoundingClientRect(); f.confetti({ count: 80, x: b.left + b.width / 2, y: b.top + b.height / 2 }); }).catch(() => {});
    }, calm() ? 650 : 4300);
  };

  // ── ควิซ + Streak + แชร์ผลแบบ Wordle (🟩⬜ ไม่สปอยล์คำตอบ) ──────────────────────
  let QData = null, QStreak = null;
  const quizShareText = () => {
    if (!QData?.answered) return '';
    const d = new Date(Date.now() + 7 * 3600e3);
    const dd = `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const ok = QData.mine?.correct;
    const st = QStreak?.streak || 1;
    const rec = (QStreak?.recent || []).map((x) => (x.correct ? '🟩' : '🟥')).join('') || (ok ? '🟩' : '🟥');
    return `🧪 SB Daily Quiz (${dd})\n${ok ? `🟩 ${L(`ตอบถูก! (+${num(QData.points)} แต้ม)`, `Correct! (+${num(QData.points)} pts)`)}` : `🟥 ${L('ไว้แก้มือพรุ่งนี้!', 'Try again tomorrow!')}`} · 🔥 Streak ${st} ${L('วัน', 'd')}\n${L('7 วันล่าสุด', 'Last 7d')}: ${rec}\n#SBCARE #DailyQuiz`;
  };
  const paintQuiz = (Q) => {
    QData = Q;
    const box = $('#quiz', view);
    if (!Q.enabled) { box.innerHTML = `<div class="card pad">${empty(L('ควิซรายวันยังไม่เปิด', 'The daily quiz is not open yet'), 'book')}</div>`; return; }
    if (!Q.question) { box.innerHTML = `<div class="card pad">${empty(L('วันนี้ยังไม่มีคำถาม — พรุ่งนี้มาลองใหม่นะ', 'No question today — try tomorrow'), 'book')}</div>`; return; }
    const q = Q.question, done = Q.answered;
    const st = QStreak?.streak || 0;
    const strip = (QStreak?.recent || []).map((x) => `<span title="${esc(x.day)}">${x.correct ? '🟩' : '🟥'}</span>`).join('');
    box.innerHTML = `<div class="card pad quiz-card"><p class="card-title">🧠 ${L('ควิซประจำวัน', 'Daily quiz')}${st ? ` <span class="tag warn qz-streak">🔥 ${st} ${L('วันติด', 'd streak')}</span>` : ''}<span class="tag accent" style="margin-left:auto">+${num(Q.points)} ${L('แต้ม', 'pts')}</span></p>
      ${strip ? `<div class="qz-strip"><small class="muted">${L('สถิติล่าสุด:', 'Recent:')}</small> ${strip}</div>` : ''}
      <p class="quiz-q">${esc((S.prefs.lang === 'en' && q.question_en) || q.question)}</p>
      <div class="quiz-ch">${q.choices.map((c, i) => {
        const cls = !done ? '' : i === Q.answer ? 'right' : (Q.mine.choice === i ? 'wrong' : 'dim');
        return `<button class="quiz-opt ${cls}" data-qc="${i}" ${done ? 'disabled' : ''}><span class="quiz-k">${'ABCD'[i]}</span><span class="grow">${esc(c)}</span>${done && i === Q.answer ? '✓' : done && Q.mine.choice === i ? '✗' : ''}</button>`;
      }).join('')}</div>
      ${done ? `<div class="quiz-res ${Q.mine.correct ? 'yes' : ''}">${Q.mine.correct ? L(`ถูกต้อง! ได้ +${num(Q.points)} แต้ม 🎉`, `Correct! +${num(Q.points)} points 🎉`) : L('ยังไม่ถูก ไม่เป็นไร พรุ่งนี้มีข้อใหม่', 'Not this time — new question tomorrow')}
        ${Q.reason ? `<p class="small" style="margin:6px 0 0">${esc(Q.reason)}</p>` : ''}
        ${Q.stats ? `<p class="muted small" style="margin:6px 0 0">${L(`วันนี้ตอบแล้ว ${num(Q.stats.n)} คน · ถูก ${num(Q.stats.correct)} คน`, `${num(Q.stats.n)} answered today · ${num(Q.stats.correct)} correct`)}</p>` : ''}
        <div class="row wrap qz-share"><button type="button" class="btn sm primary" id="qShare">🟩 ${L('แชร์ผลลงแชททีม (ไม่สปอยล์)', 'Share to team chat')}</button>
          <button type="button" class="btn sm ghost" id="qCopy">📋 ${L('คัดลอกผล', 'Copy result')}</button></div></div>`
        : `<p class="muted small" style="margin:10px 0 0">${L('ตอบได้ครั้งเดียว เลือกให้ดีนะ', 'One try only — choose wisely')}</p>`}
      <div id="qhist" class="gh-wrap"></div></div>`;
  };
  const loadQuiz = async () => {
    const [r, st] = await Promise.all([rpc('quiz_today'), rpc('quiz_streak')]);
    if (!report(r) || !view.isConnected) return;
    if (st.ok) QStreak = st.data;
    paintQuiz(r.data);
    if (r.data.enabled) loadQuizHist();
  };

  view.addEventListener('click', async (e) => {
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
    const o = e.target.closest('[data-qc]');
    if (o && !o.disabled) {
      view.querySelectorAll('[data-qc]').forEach((b) => { b.disabled = true; });
      const r = await rpc('quiz_answer', { p_choice: Number(o.dataset.qc) });
      if (!r.ok) { report(r); return loadQuiz(); }
      const st = await rpc('quiz_streak'); if (st.ok) QStreak = st.data;
      paintQuiz(r.data); setBal(r.data.balance); loadQuizHist();
      if (r.data.mine?.correct) { toast(L('ตอบถูก!', 'Correct!')); if (!calm()) import('../core/fx.js').then((f) => f.confetti({ count: 60 })).catch(() => {}); }
    }
  });
  await Promise.all([loadWheel(), loadQuiz()]);
}
