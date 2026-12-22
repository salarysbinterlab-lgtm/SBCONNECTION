// js/views/ranking.js — อันดับ: เดือนนี้ / ปีนี้ / ตลอดกาล · โพเดียม 3 อันดับ · ท็อป 10 · อันดับของฉัน + คนรอบตัว · อันดับแผนก · แผนกปะทะ · streak
// + รอบ 8: 🔥 คู่ไฟ · 🎯 ภารกิจที่สำเร็จ · 📰 อ่านข่าว (api.rank_board) — โพเดียม + ท็อป 10 + อันดับของฉัน + ปุ่ม "ดูทั้งหมด"
// ไม่แสดงทั้งตาราง (ลดแรงกดดันคนอันดับท้าย) — ตามแผนพัฒนา
import { rpc } from '../core/api.js';
import { S } from '../core/state.js';
import { L, esc, icon, num, avatar, report, empty, modal, $, $$ } from '../core/ui.js';
import { flameSvg } from '../core/fire.js';
import { petArt } from '../core/pet.js';
import { loadCosmetics, styledName, titleBadge, frameClass } from '../core/cosmetic.js';
import { MBTI_GROUPS, MBTI_TYPES } from '../core/mbti_data.js';

// ตลอดกาลมาก่อน เพราะเป็นยอดรวมสะสมจริงของแต่ละคน · เดือน/ปี เป็นมุมมองย่อยถัดไป (#0128)
const PERIODS = () => [['all', L('ตลอดกาล', 'All-time')], ['month', L('เดือนนี้', 'This month')], ['year', L('ปีนี้', 'This year')]];
const dname = (x) => (S.prefs.lang === 'en' && x.dept_en) || x.dept_th || '';
const move = (m) => m === null ? `<span class="rk-mv up" title="${L('เพิ่งเข้ามาในสัปดาห์นี้', 'New this week')}">${L('ใหม่', 'new')}</span>`
  : !m ? '<span class="rk-mv flat" title="—">–</span>'
  : `<span class="rk-mv ${m > 0 ? 'up' : 'down'}" title="${L('เทียบ 7 วันก่อน', 'vs 7 days ago')}">${m > 0 ? '▲' : '▼'}${Math.abs(m)}</span>`;
const row = (x) => `<div class="rank-row ${x.me ? 'me' : ''}" data-person="${esc(x.emp_id)}" style="cursor:pointer">
  <span class="rank-no top${x.rank}">${x.rank}</span>${move(x.move)}<span class="${frameClass(x.emp_id)}">${avatar(x.avatar, x.name, 38)}</span>
  <div class="grow"><b class="ellipsis" style="display:block">${styledName(x.emp_id, x.name)}${x.nick_th ? ` (${esc(x.nick_th)})` : ''}${x.me ? ` <span class="tag accent">${L('คุณ', 'You')}</span>` : ''}</b>${titleBadge(x.emp_id)}<small class="muted" style="display:block">${esc(dname(x))}</small></div>
  <span class="pts">${num(x.score)}</span></div>`;

export default async function ranking(view, tab) {
  let period = 'all', mode = ['dept', 'battle', 'streak', 'pairs', 'missions', 'news', 'mbti', 'stars'].includes(tab) ? tab : 'people', dept = null, deptList = [];
  view.innerHTML = `<div class="page gc3d-page" style="max-width:980px">
    <section class="gc3d-hero p3d-hero p3d-ranking">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in">
        <div class="gc3d-hero-top">
          <span class="sp-live-pill"><i class="sp-live-dot"></i> 🏆 SB CHAMPION ARENA 3D</span>
          <span id="mine"></span>
        </div>
        <h2 class="gc3d-title">${L('อันดับแต้ม & โพเดียมแชมป์', 'Points Ranking & Podium')}</h2>
        <p class="gc3d-sub" style="margin-bottom:0">${L('รวมดาวเด่นประจำเดือน อันดับรายคน รายแผนก ศึกแผนกปะทะ และคู่ไฟสุดฮอต', 'Monthly stars, individual & department rankings, battles & fire streaks')}</p>
      </div>
    </section>
    <div class="row wrap" style="gap:10px;margin-bottom:14px">
      <div class="seg" id="per">${PERIODS().map(([v, t]) => `<button data-p="${v}" class="${v === period ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="seg-nav-wrap" id="modeWrap">
        <button type="button" class="seg-arrow left" id="modePrev" aria-label="${L('เลื่อนซ้าย', 'Scroll left')}" hidden>‹</button>
        <div class="seg seg-scroll" id="mode">${[['people', L('รายคน', 'People')], ['stars', '⭐ ' + L('ดาวเด่น', 'Stars')], ['mbti', '🧠 ' + L('แดชบอร์ด MBTI', 'MBTI Board')], ['dept', L('รายแผนก', 'Departments')], ['battle', '🔥 ' + L('แผนกปะทะ', 'Dept battle')], ['streak', '⚡ Streak'], ['pairs', '💞 ' + L('คู่ไฟ', 'Fire pairs')], ['missions', '🎯 ' + L('ภารกิจ', 'Missions')], ['news', '📰 ' + L('อ่านข่าว', 'News readers')]]
          .map(([v, t]) => `<button data-m="${v}" class="${v === mode ? 'on' : ''}">${t}</button>`).join('')}</div>
        <button type="button" class="seg-arrow right" id="modeNext" aria-label="${L('เลื่อนขวา', 'Scroll right')}" hidden>›</button>
      </div>
      <span class="grow"></span><select class="input" id="dsel" style="width:auto;min-width:180px;height:36px"><option value="">${L('ทุกแผนก', 'All departments')}</option></select></div>
    <div id="body"><div class="card pad"><div class="skel" style="height:160px"></div></div></div></div>`;

  const load = async () => {
    const extra = mode === 'battle' || mode === 'streak' || mode === 'pairs' || mode === 'mbti' || mode === 'stars';
    $('#per', view).hidden = extra; $('#dsel', view).hidden = extra || mode === 'dept' || BOARD[mode];
    if (mode === 'stars') return drawStars(view);
    if (mode === 'mbti') return mbtiBoard(view);
    if (BOARD[mode]) return board(view, BOARD[mode], period);
    if (mode === 'battle') return battle(view);
    if (mode === 'streak') return streaks(view);
    const r = await rpc('ranking2', { p_period: period, p_dept: dept });
    if (!report(r) || !view.isConnected) return;
    const d = r.data, me = d.me;
    await loadCosmetics([...(d.top || []), ...(d.around || []), ...(me ? [me] : [])].map((x) => x.emp_id));
    if (!dept && d.depts.length) {
      deptList = d.depts;
      $('#dsel', view).innerHTML = `<option value="">${L('ทุกแผนก', 'All departments')}</option>` + deptList.slice()
        .sort((a, b) => String(a.name_th).localeCompare(String(b.name_th), 'th'))
        .map((x) => `<option value="${x.dept_id}">${esc((S.prefs.lang === 'en' && x.name_en) || x.name_th)}</option>`).join('');
    }
    $('#dsel', view).value = dept ?? '';
    $('#mine', view).innerHTML = me && me.score > 0 ? `<span class="gc3d-bal">🏆 <b>#${me.rank}</b> · ${num(me.score)} <small>${L('แต้ม', 'pts')}</small></span>` : '';

    if (mode === 'dept') {
      const rows = d.depts;
      $('#body', view).innerHTML = `<div class="card pad"><p class="muted small" style="margin:0 0 8px">${L('เรียงตามแต้มเฉลี่ยต่อคน (ยุติธรรมกับแผนกเล็ก) · แผนกที่มี 2 คนขึ้นไป', 'Sorted by average points per person (fair to small teams) · departments with 2+ people')}</p>
        ${rows.length ? rows.map((x) => `<div class="rank-row ${x.mine ? 'me' : ''}"><span class="rank-no top${x.rank}">${x.rank}</span>
          <span class="av" style="--s:38px;background:var(--brand-50);color:var(--brand-text)">${icon('users', 18)}</span>
          <div class="grow"><b class="ellipsis" style="display:block">${esc((S.prefs.lang === 'en' && x.name_en) || x.name_th)}${x.mine ? ` <span class="tag accent">${L('แผนกคุณ', 'Yours')}</span>` : ''}</b>
          <small class="muted">${num(x.members)} ${L('คน', 'people')} · ${L('รวม', 'total')} ${num(x.total)}</small></div>
          <span class="pts">${num(x.avg)}<small class="muted" style="font-weight:500">/${L('คน', 'p')}</small></span></div>`).join('') : empty(L('ยังไม่มีข้อมูล', 'No data yet'), 'trophy')}</div>`;
      return;
    }

    const top = d.top, p = (x, cls) => x ? `<div class="p ${cls}" data-person="${esc(x.emp_id)}"><span class="pod-av">${avatar(x.avatar, x.name, cls === 'p1' ? 76 : 60)}<img class="pod-frame" src="img/ui/rank-${cls.slice(1)}.webp" alt="" aria-hidden="true"></span><b class="ellipsis" style="max-width:100%">${esc(x.nick_th || x.name)}</b>
      <span class="pts">${num(x.score)}</span><div class="stand">${x.rank}</div></div>` : '<div></div>';
    const mineBlock = me && me.rank > 10 ? `<div class="card pad" style="margin-top:var(--gap)"><p class="card-title">${icon('user', 14)} ${L('อันดับของคุณ', 'Your position')}</p>
      ${d.around.map(row).join('')}
      ${top.length >= 10 && me.score >= 0 ? `<p class="muted small" style="margin:10px 2px 0">${me.score > 0
        ? L(`อีก ${num(Math.max(1, top[9].score - me.score + 1))} แต้มจะติดท็อป 10`, `${num(Math.max(1, top[9].score - me.score + 1))} more points to reach the top 10`)
        : L('ทำภารกิจ เช็คอิน หรืออ่านข่าว เพื่อเริ่มสะสมแต้มในช่วงนี้', 'Check in, read news or finish missions to start earning this period')}</p>` : ''}</div>` : '';
    $('#body', view).innerHTML = top.length ? `
      <div class="card pad gc3d-cab rk3d-stage"><div class="podium has-stage">${p(top[1], 'p2')}${p(top[0], 'p1')}${p(top[2], 'p3')}</div></div>
      ${top.length > 3 ? `<div class="card pad gc3d-cab" style="margin-top:var(--gap)"><p class="card-title">${icon('trophy', 14)} ${L('ท็อป 10', 'Top 10')}
        <span class="muted small" style="font-weight:500"> · ${num(d.participants)} ${L('คนมีแต้มในช่วงนี้', 'people earned points')}</span></p>${top.slice(3).map(row).join('')}</div>` : ''}
      ${mineBlock}`
      : `<div class="card pad">${empty(L('ยังไม่มีใครได้แต้มในช่วงนี้ — มาเป็นคนแรกกัน!', 'Nobody has earned points yet — be the first!'), 'trophy')}</div>`;
  };

  // ── แถบแท็บโหมด: ปุ่มลูกศรซ้าย/ขวา + ลากเมาส์ + ล้อเมาส์เลื่อนแนวนอนบน PC (#0253) ──
  const modeEl = $('#mode', view), prevBtn = $('#modePrev', view), nextBtn = $('#modeNext', view);
  const syncArrows = () => {
    if (!modeEl || !prevBtn || !nextBtn) return;
    const maxScroll = modeEl.scrollWidth - modeEl.clientWidth;
    prevBtn.hidden = modeEl.scrollLeft <= 4;
    nextBtn.hidden = maxScroll <= 4 || modeEl.scrollLeft >= maxScroll - 4;
  };
  prevBtn?.addEventListener('click', () => modeEl.scrollBy({ left: -240, behavior: 'smooth' }));
  nextBtn?.addEventListener('click', () => modeEl.scrollBy({ left: 240, behavior: 'smooth' }));
  modeEl?.addEventListener('scroll', syncArrows, { passive: true });
  modeEl?.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && modeEl.scrollWidth > modeEl.clientWidth) {
      e.preventDefault();
      modeEl.scrollLeft += e.deltaY;
    }
  }, { passive: false });
  let dragX = 0, dragStart = 0, dragged = false, down = false;
  const onMove = (e) => {
    if (!down || !view.isConnected) return;
    const dx = e.pageX - dragX;
    if (Math.abs(dx) > 5) dragged = true;
    modeEl.scrollLeft = dragStart - dx;
  };
  const onUp = () => { if (down) { down = false; modeEl?.classList.remove('dragging'); } };
  modeEl?.addEventListener('mousedown', (e) => { down = true; dragged = false; dragX = e.pageX; dragStart = modeEl.scrollLeft; modeEl.classList.add('dragging'); });
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  const ro = new ResizeObserver(syncArrows);
  if (modeEl) ro.observe(modeEl);
  requestAnimationFrame(() => {
    modeEl?.querySelector('button.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    syncArrows();
  });

  view.addEventListener('click', (e) => {
    if (dragged && e.target.closest('#mode')) { dragged = false; return; }
    const b = e.target.closest('#per [data-p]');
    if (b) { period = b.dataset.p; $$('#per button', view).forEach((x) => x.classList.toggle('on', x === b)); return load(); }
    const m = e.target.closest('#mode [data-m]');
    if (m) { mode = m.dataset.m; dept = null; $$('#mode button', view).forEach((x) => x.classList.toggle('on', x === m)); m.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' }); return load(); }
  });
  view.addEventListener('change', (e) => { if (e.target.id === 'dsel') { dept = e.target.value ? Number(e.target.value) : null; load(); } });
  load();
  return () => { ro.disconnect(); window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
}

// ข้อความสถานะแผนกของฉัน: ต้นเดือนยังไม่มีแต้ม · นำ · เสมอ · ตามหลัง
function battleMsg(it, mi, nm) {
  const mine = it[mi], top = Number(it[0].avg);
  if (!top) return L('🏁 เดือนใหม่เริ่มแล้ว ทุกแผนกเริ่มที่ 0 — ทำภารกิจ/ชื่นชมเพื่อนให้แผนกออกตัวก่อน!', '🏁 New month — every team starts at 0. Get your team off the line first!');
  const above = it.slice(0, mi).reverse().find((x) => Number(x.avg) > Number(mine.avg));
  const tied = it.filter((x) => x !== mine && Number(x.avg) === Number(mine.avg));
  if (!above) return tied.length ? L(`🤝 แผนกคุณเสมออันดับ 1 กับ ${esc(nm(tied[0]))} — แต้มเดียวก็แซงได้!`, `🤝 Tied for #1 with ${esc(nm(tied[0]))} — one point breaks it!`)
    : L('🏆 แผนกคุณนำอยู่! รักษาไว้จนสิ้นเดือน', '🏆 Your team is leading — hold it till month-end!');
  const gap = (Number(above.avg) - Number(mine.avg)).toFixed(1);
  return L(`แผนกคุณอันดับ ${mine.rank} · อีก ${gap} แต้ม/คน จะแซง ${esc(nm(above))}`, `Your team is #${mine.rank} · ${gap} pts/person to pass ${esc(nm(above))}`);
}

// ── แผนกปะทะแผนก (เดือนนี้): แต้มเฉลี่ย/คน · อัตราการมีส่วนร่วม · ห่างจากแผนกข้างบน · แชมป์เดือนก่อน ──────────
async function battle(view) {
  const r = await rpc('dept_battle'); if (!report(r) || !view.isConnected) return;
  const d = r.data, it = d.items, nm = (x) => (S.prefs.lang === 'en' && x.name_en) || x.name_th;
  const max = Math.max(1, ...it.map((x) => Number(x.avg)));
  const mi = it.findIndex((x) => x.mine), mine = it[mi];
  const months = [...new Set(d.champs.map((c) => c.month))];
  $('#mine', view).innerHTML = mine ? `<span class="balance-pill">#${mine.rank} · ${esc(nm(mine))}</span>` : '';
  $('#body', view).innerHTML = `<div class="card pad battle">
      <p class="card-title">🔥 ${L('แผนกปะทะแผนก — เดือนนี้', 'Department battle — this month')}<span class="spacer"></span><span class="tag">${L(`เหลือ ${d.days_left} วัน`, `${d.days_left} days left`)}</span></p>
      <p class="muted small" style="margin:0 0 10px">${L('วัดจากแต้มเฉลี่ยต่อคน (ยุติธรรมกับแผนกเล็ก) · แถบสีอ่อน = % คนในแผนกที่เข้าแอปเดือนนี้ · ปิดเดือนแผนกที่ 1 ได้ประกาศเป็นแชมป์',
        'Average points per person (fair to small teams) · light bar = % of the team active this month · #1 at month-end is champion')}</p>
      ${mine ? `<div class="battle-me">${battleMsg(it, mi, nm)}</div>` : ''}
      ${it.length ? it.map((x) => `<div class="battle-row ${x.mine ? 'me' : ''}">
        <span class="rank-no top${x.rank}">${x.rank}</span>
        <div class="grow"><div class="row" style="gap:8px"><b class="ellipsis grow">${esc(nm(x))}${x.mine ? ` <span class="tag accent">${L('แผนกคุณ', 'Yours')}</span>` : ''}</b>
          <span class="pts">${num(x.avg)}<small class="muted" style="font-weight:500">/${L('คน', 'p')}</small></span></div>
          <div class="battle-bar"><i style="width:${(100 * x.avg / max).toFixed(1)}%"></i></div>
          <small class="muted">${num(x.members)} ${L('คน', 'people')} · ${L('เข้าแอป', 'active')} ${x.rate}% · ${L('รวม', 'total')} ${num(x.total)}</small>
          <div class="battle-rate"><i style="width:${x.rate}%"></i></div></div></div>`).join('') : empty(L('ยังไม่มีข้อมูลเดือนนี้', 'No data this month yet'), 'trophy')}
    </div>
    ${months.length ? `<div class="card pad" style="margin-top:var(--gap)"><p class="card-title">🏆 ${L('แชมป์ย้อนหลัง', 'Past champions')}</p>
      ${months.map((m) => `<div class="row wrap small" style="gap:10px;padding:6px 0;border-top:1px solid var(--line)"><b style="min-width:110px">${esc(new Date(m).toLocaleDateString(L('th-TH', 'en-GB'), { month: 'long', year: 'numeric' }))}</b>
        ${d.champs.filter((c) => c.month === m).map((c) => `<span class="${c.mine ? 'tag accent' : ''}">${['🥇', '🥈', '🥉'][c.rank - 1]} ${esc(nm(c))} <span class="muted">${num(c.avg)}</span></span>`).join('')}</div>`).join('')}</div>` : ''}`;
}

// ── กระดาน streak: เข้าแอปติดต่อกันนานสุดตอนนี้ · สถิติสูงสุดตลอดกาล ────────────────────────────
async function streaks(view) {
  const r = await rpc('streak_board'); if (!report(r) || !view.isConnected) return;
  const d = r.data;
  $('#mine', view).innerHTML = `<span class="balance-pill">⚡ ${num(d.mine.current)} ${L('วันติด', 'day streak')}</span>`;
  const list = (rows, unit) => rows.length ? rows.map((x, i) => `<div class="rank-row ${x.me ? 'me' : ''}" data-person="${esc(x.emp_id)}" style="cursor:pointer">
      <span class="rank-no top${i + 1}">${i + 1}</span>${avatar(x.avatar, x.name, 36)}
      <div class="grow"><b class="ellipsis" style="display:block">${esc(x.nick_th || x.name)}${x.me ? ` <span class="tag accent">${L('คุณ', 'You')}</span>` : ''}</b><small class="muted">${esc(x.dept_th || '')}</small></div>
      <span class="pts">${i < 3 ? '🔥' : ''}${num(x.n)} <small class="muted" style="font-weight:500">${unit}</small></span></div>`).join('')
    : empty(L('ยังไม่มีใครติดต่อกันหลายวัน — เข้าแอปทุกวันเพื่อขึ้นกระดาน', 'No streaks yet — open the app daily to get on the board'), 'trophy');
  $('#body', view).innerHTML = `<div class="card pad streak-me"><div class="streak-flame" aria-hidden="true">⚡</div>
      <div class="grow"><b style="font-size:1.25rem">${L(`เข้าแอปติดต่อกัน ${num(d.mine.current)} วัน`, `${num(d.mine.current)}-day streak`)}</b>
      <small class="muted" style="display:block">${L(`สถิติสูงสุดของคุณ ${num(d.mine.best)} วัน · เข้าทุกวันเพื่อไม่ให้ขาด (วันหยุดก็นับ)`, `Your best: ${num(d.mine.best)} days · open daily to keep it going`)}</small></div></div>
    <div class="streak-grid">
      <div class="card pad"><p class="card-title">🔥 ${L('ติดต่อกันตอนนี้', 'Current streaks')}</p>${list(d.current, L('วัน', 'd'))}</div>
      <div class="card pad"><p class="card-title">🏅 ${L('สถิติสูงสุดตลอดกาล', 'All-time best')}</p>${list(d.best, L('วัน', 'd'))}</div></div>`;
}

// ── กระดานเพิ่ม (รอบ 8): คู่ไฟ / ภารกิจที่สำเร็จ / อ่านข่าว ───────────────────────────────────
const BOARD = { pairs: 'fire', missions: 'missions', news: 'news' };
const unitOf = (k) => ({ fire: L('ดวง', 'fires'), missions: L('ภารกิจ', 'missions'), news: L('ข่าว', 'news') })[k];
const nm = (x) => esc(x.nick_th || x.name);
const youTag = () => ` <span class="tag accent">${L('คุณ', 'You')}</span>`;
const pairAvs = (x, s) => `<span class="pair-avs">${avatar(x.a.avatar, x.a.name, s)}${avatar(x.b.avatar, x.b.name, s)}</span>`;
const partnerOf = (x) => (x.a.emp_id === S.me?.emp_id ? x.b.emp_id : x.a.emp_id);
const tierLabel = (t) => (t ? esc(L(t.name_th, t.name_en || t.name_th)) : '');

function boardRow(k, x) {
  if (k === 'fire') return `<div class="rank-row ${x.me ? 'me' : ''}" data-person="${esc(partnerOf(x))}" style="cursor:pointer">
    <span class="rank-no top${x.rank}">${x.rank}</span>${pairAvs(x, 34)}
    <div class="grow"><b class="ellipsis" style="display:block">${nm(x.a)} &amp; ${nm(x.b)}${x.me ? youTag() : ''}</b>
      <small style="color:${esc(x.tier?.color || '#ff7a1a')};font-weight:600">${tierLabel(x.tier)}${x.pet?.name ? ` <span class="muted">· 🐰 ${esc(x.pet.name)}</span>` : ''}</small></div>
    ${x.pet && x.pet.stage !== 'egg' ? `<span class="fire-pair-pet">${petArt(x.pet, 26)}</span>` : ''}
    <span class="pts rk-fire">${flameSvg(x.tier, 18)}${num(x.score)}</span></div>`;
  return `<div class="rank-row ${x.me ? 'me' : ''}" data-person="${esc(x.emp_id)}" style="cursor:pointer">
    <span class="rank-no top${x.rank}">${x.rank}</span>${avatar(x.avatar, x.name, 38)}
    <div class="grow"><b class="ellipsis" style="display:block">${esc(x.name)}${x.nick_th ? ` (${esc(x.nick_th)})` : ''}${x.me ? youTag() : ''}</b><small class="muted">${esc((S.prefs.lang === 'en' && x.dept_en) || x.dept_th || '')}</small></div>
    <span class="pts">${num(x.score)} <small class="muted" style="font-weight:500">${unitOf(k)}</small></span></div>`;
}
function boardPod(k, x, cls) {
  if (!x) return '<div></div>';
  const big = cls === 'p1';
  if (k === 'fire') return `<div class="p ${cls}" data-person="${esc(partnerOf(x))}"><span class="pod-av pod-pair">${pairAvs(x, big ? 58 : 46)}
      ${x.pet && x.pet.stage !== 'egg' ? `<span class="pod-pet">${petArt(x.pet, big ? 34 : 28)}</span>` : ''}</span>
    <b class="ellipsis" style="max-width:100%">${nm(x.a)} &amp; ${nm(x.b)}</b><span class="pts rk-fire">${flameSvg(x.tier, 18)}${num(x.score)}</span><div class="stand">${x.rank}</div></div>`;
  return `<div class="p ${cls}" data-person="${esc(x.emp_id)}"><span class="pod-av">${avatar(x.avatar, x.name, big ? 76 : 60)}<img class="pod-frame" src="img/ui/rank-${cls.slice(1)}.webp" alt="" aria-hidden="true"></span>
    <b class="ellipsis" style="max-width:100%">${nm(x)}</b><span class="pts">${num(x.score)} <small class="muted" style="font-weight:500">${unitOf(k)}</small></span><div class="stand">${x.rank}</div></div>`;
}
const boardNote = (k) => ({
  fire: L('คู่แชทที่ไฟยังติด (หรือรอกู้) ตั้งแต่ 3 วัน · เรียงตามไฟตอนนี้ · กดที่แถวเพื่อดูโปรไฟล์', 'Chat pairs with a live (or restorable) fire of 3+ days · sorted by current fire'),
  missions: L('นับภารกิจที่อนุมัติแล้ว · เท่ากันดูแต้มจากภารกิจ แล้วดูว่าใครทำครบก่อน', 'Approved missions · ties go to mission points, then who got there first'),
  news: L('นับข่าวบริษัทที่เปิดอ่าน · เท่ากันดูว่าใครอ่านถึงก่อน', 'Company news read · ties go to who got there first'),
})[k];
const boardEmpty = (k) => ({
  fire: L('ยังไม่มีคู่ไฟ — แชทกับเพื่อนครบ 3 วันเพื่อขึ้นกระดาน', 'No fire pairs yet — chat with a friend 3 days in a row'),
  missions: L('ยังไม่มีใครทำภารกิจสำเร็จในช่วงนี้ — มาเป็นคนแรกกัน!', 'No completed missions yet — be the first!'),
  news: L('ยังไม่มีใครอ่านข่าวในช่วงนี้ — ไปอ่านข่าวกัน!', 'Nobody has read news this period — go read!'),
})[k];

async function board(view, k, period) {
  const r = await rpc('rank_board', { p_kind: k, p_period: period, p_offset: 0, p_limit: 10 });
  if (!report(r) || !view.isConnected) return;
  const d = r.data, top = d.items, me = d.me;
  $('#mine', view).innerHTML = me ? `<span class="balance-pill">#${me.rank} · ${num(me.score)} ${unitOf(k)}</span>` : '';
  if (!top.length) { $('#body', view).innerHTML = `<div class="card pad">${empty(boardEmpty(k), 'trophy')}</div>`; return; }
  const gap = top.length >= 10 && me ? Math.max(1, top[9].score - me.score + 1) : 0;
  const mineBlock = me && me.rank > 10 ? `<div class="card pad" style="margin-top:var(--gap)"><p class="card-title">${icon('user', 14)} ${k === 'fire' ? L('คู่ของคุณ', 'Your best pair') : L('อันดับของคุณ', 'Your position')}</p>
      ${boardRow(k, me)}<p class="muted small" style="margin:10px 2px 0">${L(`อีก ${num(gap)} ${unitOf(k)}จะติดท็อป 10`, `${num(gap)} more ${unitOf(k)} to reach the top 10`)}</p></div>` : '';
  $('#body', view).innerHTML = `
    <div class="card pad"><p class="muted small" style="margin:0 0 6px">${boardNote(k)}</p>
      <div class="podium has-stage">${boardPod(k, top[1], 'p2')}${boardPod(k, top[0], 'p1')}${boardPod(k, top[2], 'p3')}</div></div>
    ${top.length > 3 ? `<div class="card pad" style="margin-top:var(--gap)"><p class="card-title">${icon('trophy', 14)} ${L('ท็อป 10', 'Top 10')}
      <span class="muted small" style="font-weight:500"> · ${num(d.participants)} ${k === 'fire' ? L('คู่', 'pairs') : L('คน', 'people')}</span></p>${top.slice(3).map((x) => boardRow(k, x)).join('')}</div>` : ''}
    ${d.participants > top.length ? `<button class="btn block" id="rkAll" style="margin-top:var(--gap)">${icon('grid', 16)} ${L(`ดูทั้งหมด (${num(d.participants)})`, `See all (${num(d.participants)})`)}</button>` : ''}
    ${mineBlock}`;
  $('#rkAll', view)?.addEventListener('click', () => boardAll(k, period, d.participants));
}

// รายการทั้งหมด (โหลดทีละ 50)
async function boardAll(k, period, total) {
  let off = 0, busy = false;
  const title = { fire: L('อันดับคู่ไฟทั้งหมด', 'All fire pairs'), missions: L('อันดับภารกิจทั้งหมด', 'All mission ranks'), news: L('อันดับอ่านข่าวทั้งหมด', 'All news readers') }[k];
  await modal({ title, wide: true, body: `<div class="rk-all" id="rkList"><div class="skel" style="height:120px"></div></div>
      <button class="btn block ghost" id="rkMore" hidden style="margin-top:10px">${L('โหลดเพิ่ม', 'Load more')}</button>`,
    actions: [{ label: L('ปิด', 'Close') }],
    onOpen: (m, close) => {
      const list = m.querySelector('#rkList'), more = m.querySelector('#rkMore');
      const next = async () => {
        if (busy) return; busy = true; more.disabled = true;
        const r = await rpc('rank_board', { p_kind: k, p_period: period, p_offset: off, p_limit: 50 });
        busy = false; more.disabled = false;
        if (!r.ok) return report(r);
        if (!off) list.innerHTML = '';
        list.insertAdjacentHTML('beforeend', r.data.items.map((x) => boardRow(k, x)).join(''));
        off += r.data.items.length;
        more.hidden = off >= (r.data.participants || total) || !r.data.items.length;
      };
      more.addEventListener('click', next);
      list.addEventListener('click', (e) => { if (e.target.closest('[data-person]')) close(null); });
      next();
    } });
}

// ── ดาวเด่นประจำเดือน (#0128) ────────────────────────────────────────────────
// เดิมเรียงจากแต้มอย่างเดียว · ใหม่ = คะแนนกิจกรรมรวม 100 เต็ม จาก 4 ด้าน
// โชว์ที่มาของคะแนนให้เห็นชัด ทุกคนจะได้รู้ว่าต้องทำอะไรถึงจะขึ้นอันดับ ไม่ใช่เดาเอง
const ACT_PARTS = () => [
  ['points', '⭐', L('แต้มที่ได้', 'Points earned')],
  ['mission', '🎯', L('ภารกิจที่ผ่าน', 'Missions done')],
  ['news', '📰', L('ข่าวที่อ่าน', 'News read')],
  ['redeem', '🎁', L('รางวัลที่แลก', 'Rewards claimed')],
];
const actBars = (act) => !act ? '' : `<div class="st-bars">${ACT_PARTS().map(([k, ic, lb]) => {
  const a = act[k] || {}, w = Number(a.w) || 0, sc = Number(a.sc) || 0, pct = w ? Math.round((sc / w) * 100) : 0;
  return `<div class="st-bar" title="${esc(lb)} ${num(a.raw || 0)} / ${num(a.cap || 0)} → ${sc} ${L('คะแนน', 'pts')}">
    <span class="st-ic">${ic}</span><i><b style="width:${pct}%"></b></i>
    <small>${num(a.raw || 0)}</small></div>`;
}).join('')}</div>`;

async function drawStars(view) {
  const box = $('#body', view); if (!box) return;
  box.innerHTML = `<div class="card pad"><div class="skel" style="height:180px"></div></div>`;
  const [st, lv] = await Promise.all([rpc('monthly_stars'), rpc('stars_live')]);
  if (!view.isConnected) return;
  const mo = st.ok && st.data.months[0];
  const d = lv.ok ? lv.data : null;
  $('#mine', view).innerHTML = d?.me ? `<span class="gc3d-bal">⭐ <b>${num(d.me.total)}</b><small>/100</small></span>` : '';
  const chip = (x, showScore) => `<span class="star-chip" data-person="${esc(x.emp_id)}">${x.rank === 1 ? '🥇' : x.rank === 2 ? '🥈' : '🥉'}
    ${avatar(x.avatar, x.name, 26)} ${esc(x.nick_th || x.name)}
    <small class="muted">${showScore && x.score != null ? `${num(x.score)}/100` : num(x.points)}</small></span>`;
  const html = `
    ${mo ? `<div class="card pad stars-strip"><b>⭐ ${L('ดาวเด่นเดือน', 'Stars of')} ${esc(new Date(mo.month).toLocaleDateString(L('th-TH', 'en-GB'), { month: 'long', year: 'numeric' }))}</b>
      ${mo.items.map((x) => chip(x, true)).join('')}
      ${mo.items[0]?.act ? `<div class="st-why">${mo.items.map((x) => `<div class="st-row"><span class="st-nm">${x.rank === 1 ? '🥇' : x.rank === 2 ? '🥈' : '🥉'} ${esc(x.nick_th || x.name)}</span>${actBars(x.act)}</div>`).join('')}</div>` : ''}</div>` : ''}
    ${d && d.top.length ? `<div class="card pad stars-live" ${mo ? 'style="margin-top:var(--gap)"' : ''}>
      <p class="card-title">🌟 ${L('ดาวเด่นเดือนนี้ กำลังแข่งอยู่', 'The race this month')}<span class="spacer"></span>
        <span class="tag">${L(`เหลือ ${d.days_left} วัน`, `${d.days_left} days left`)}</span></p>
      <p class="muted small">${L('ไม่ได้วัดกันที่แต้มอย่างเดียว — คะแนนรวม 100 เต็ม มาจากแต้ม 40 · ภารกิจ 25 · อ่านข่าว 20 · แลกรางวัล 15 ใครทำครบทุกด้านจะได้เปรียบ',
        'Not points alone — 100 total: points 40 · missions 25 · news 20 · rewards 15. Breadth wins')}</p>
      ${d.top.map((x, i) => `<div class="st-row ${x.mine ? 'mine' : ''}" data-person="${esc(x.emp_id)}">
        <span class="st-nm">${['🥇', '🥈', '🥉', '4.', '5.'][i]} ${avatar(x.avatar, x.name, 24)} ${esc(x.nick_th || x.name)}
          <b class="st-sc">${num(x.score)}</b></span>${actBars(x.act)}</div>`).join('')}
      ${d.me ? `<div class="st-me"><b>${L('ของคุณเดือนนี้', 'You this month')} <span class="st-sc">${num(d.me.total)}/100</span></b>${actBars(d.me)}
        <small class="muted">${L('อยากขึ้นอันดับ ให้ดูแท่งที่ยังสั้นที่สุดแล้วเติมด้านนั้น', 'To climb, fill in your shortest bar')}</small></div>` : ''}</div>` : ''}`;
  box.innerHTML = html.trim() ? html : `<div class="card pad">${empty(L('ยังไม่มีข้อมูลดาวเด่นประจำเดือนนี้', 'No monthly stars data yet'), 'star')}</div>`;
}


// ── แดชบอร์ดบุคลิกภาพ MBTI แบบ Interactive แยกกลุ่ม · แยก 16 ไทป์ (%) · คลิกดูการ์ดเพื่อนร่วมไทป์ (#0223) ──
async function mbtiBoard(view) {
  const body = $('#body', view);
  body.innerHTML = `<div class="card pad"><div class="skel" style="height:260px"></div></div>`;
  const r = await rpc('mbti_community', {}, { fresh: true });
  if (!report(r) || !view.isConnected) return;
  const d = r.data;
  const members = d.members || [];
  const grpMap = Object.fromEntries((d.groups || []).map((g) => [g.group, g]));
  const typeMap = Object.fromEntries((d.types || []).map((t) => [t.type, t]));
  const myType = d.mine?.base_type || null;
  const myFull = d.mine?.full_type || null;
  const myGroup = myType && MBTI_TYPES[myType] ? MBTI_TYPES[myType].group : null;

  $('#mine', view).innerHTML = myFull
    ? `<span class="gc3d-bal">🧠 <b>${esc(myFull)}</b> · ${esc(L(MBTI_TYPES[myType]?.th || '', MBTI_TYPES[myType]?.en || ''))}</span>`
    : `<a class="btn3d sm gold" href="#/mbti/test">✨ ${L('ทำแบบทดสอบ MBTI', 'Take MBTI Test')}</a>`;

  let selGroup = 'all'; // 'all' | 'analysts' | 'diplomats' | 'sentinels' | 'explorers'
  let selType = null;   // null | 'INTJ' ...
  let q = '';

  const paintDash = () => {
    const typeKeys = Object.keys(MBTI_TYPES).filter((k) => selGroup === 'all' || MBTI_TYPES[k].group === selGroup);
    const filtered = members.filter((m) => {
      const info = MBTI_TYPES[m.base_type];
      if (selGroup !== 'all' && info?.group !== selGroup) return false;
      if (selType && m.base_type !== selType) return false;
      if (q) {
        const hay = `${m.name} ${m.nick_th || ''} ${m.dept_th || ''} ${m.full_type}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      return true;
    });

    const myPeersCnt = myType ? members.filter((m) => m.base_type === myType && !m.me).length : 0;

    body.innerHTML = `<div class="rk-mbti-dash">
      <div class="card pad gc3d-cab rk-mbti-banner">
        <div class="row wrap between" style="gap:10px">
          <div>
            <p class="card-title" style="margin:0">🧠 ${L('แดชบอร์ดบุคลิกภาพชาว SB Interlab', 'SB Interlab MBTI Interactive Dashboard')}</p>
            <small class="muted">${L(`มีเพื่อนร่วมงานทำแบบทดสอบแล้ว ${num(d.total_tested)} จาก ${num(d.total_emp)} คน · คลิกที่กลุ่มหรือไทป์เพื่อดูเพื่อนร่วมแก๊ง`, `${num(d.total_tested)} of ${num(d.total_emp)} teammates tested · Tap any group or type to see teammates`)}</small>
          </div>
          <div class="row wrap" style="gap:6px">
            ${myType ? `<button type="button" class="btn sm primary" id="rkMyTypeBtn">🐰 ${L(`เพื่อนไทป์เดียวกับฉัน (${myType})`, `My Type (${myType})`)} · ${myPeersCnt}</button>` : `<a class="btn sm primary" href="#/mbti/test">✨ ${L('ทำแบบทดสอบเลย', 'Take Test')}</a>`}
            <button type="button" class="btn sm ghost" id="rkAllBtn">${L('ดูทั้งหมด', 'Show All')}</button>
          </div>
        </div>

        <div class="rk-mbti-groups">
          ${Object.entries(MBTI_GROUPS).map(([gk, g]) => {
            const gs = grpMap[gk] || { count: 0, pct: 0 };
            const on = selGroup === gk && !selType;
            return `<button type="button" class="rk-mgrp ${on ? 'on' : ''} ${myGroup === gk ? 'mine' : ''}" data-mgrp="${gk}" style="--gc:${g.color};--gbg:${g.bg}">
              <div class="rk-mgrp-top">
                <b>${esc(L(g.th, g.en))}</b>
                <span class="rk-mgrp-pct">${gs.pct}%</span>
              </div>
              <div class="rk-mgrp-bar"><i style="width:${Math.max(gs.count ? 5 : 0, gs.pct)}%"></i></div>
              <div class="rk-mgrp-foot">
                <span>👥 ${num(gs.count)} ${L('คน', 'people')}</span>
                ${myGroup === gk ? `<span class="rk-mgrp-me">⭐ ${L('กลุ่มคุณ', 'Your group')}</span>` : ''}
              </div>
            </button>`;
          }).join('')}
        </div>
      </div>

      <div class="card pad gc3d-cab">
        <div class="row wrap between" style="gap:8px;margin-bottom:10px">
          <p class="card-title" style="margin:0">🎨 ${selGroup === 'all'
            ? L('ภาพมาสคอต & สัดส่วน % ทั้ง 16 ไทป์ (คลิกไทป์เพื่อดูเพื่อน)', 'All 16 Types & Percentages (Tap a type to filter)')
            : `${esc(L(MBTI_GROUPS[selGroup].th, MBTI_GROUPS[selGroup].en))} · ${L('คลิกไทป์เพื่อดูเพื่อน', 'Tap a type')}`}</p>
          ${selType ? `<button type="button" class="btn sm ghost" id="rkClrType">✕ ${L('ล้างตัวกรองไทป์', 'Clear type filter')} (${esc(selType)})</button>` : ''}
        </div>
        <div class="rk-mtype-grid">${typeKeys.map((code) => {
          const info = MBTI_TYPES[code];
          const ts = typeMap[code] || { count: 0, pct: 0 };
          const on = selType === code;
          return `<button type="button" class="rk-mtype ${on ? 'on' : ''} ${myType === code ? 'mine' : ''} ${ts.count === 0 ? 'zero' : ''}" data-mtype="${code}" style="--tc:${info.color}">
            <div class="rk-mtype-img">
              <img src="${esc(info.img)}" alt="${esc(code)}" loading="lazy">
              <span class="rk-mtype-pct">${ts.pct}%</span>
              ${myType === code ? `<span class="rk-mtype-star" title="${L('ไทป์ของคุณ', 'Your type')}">★</span>` : ''}
            </div>
            <b style="color:${info.color}">${esc(code)}</b>
            <span class="ellipsis">${esc(L(info.th, info.en))}</span>
            <small>${num(ts.count)} ${L('คน', 'p')}</small>
          </button>`;
        }).join('')}</div>
      </div>

      <div class="card pad gc3d-cab" id="rkMbtiPeople">
        <div class="row wrap between" style="gap:10px;margin-bottom:12px">
          <div>
            <p class="card-title" style="margin:0">👥 ${selType
              ? `${L('เพื่อนร่วมงานไทป์', 'Teammates with')} ${esc(selType)} · ${esc(L(MBTI_TYPES[selType].th, MBTI_TYPES[selType].en))}`
              : selGroup !== 'all'
                ? `${L('เพื่อนร่วมงานกลุ่ม', 'Teammates in')} ${esc(L(MBTI_GROUPS[selGroup].th, MBTI_GROUPS[selGroup].en))}`
                : L('เพื่อนร่วมงานทุกคนที่ทำแบบทดสอบแล้ว', 'All Tested Teammates')}
              <span class="tag accent" style="margin-left:6px">${num(filtered.length)} ${L('คน', 'people')}</span></p>
            <small class="muted">${L('คลิกที่การ์ดเพื่อนเพื่อเปิดดูโปรไฟล์และการ์ด MBTI 3D เต็มใบ', 'Tap any card to open their profile & full 3D MBTI card')}</small>
          </div>
          <input class="input" id="rkMbtiQ" value="${esc(q)}" style="width:210px;height:34px" placeholder="🔍 ${L('ค้นหาชื่อ / แผนก…', 'Search name / dept…')}">
        </div>
        ${filtered.length ? `<div class="rk-mmem-grid">${filtered.map((m) => {
          const info = MBTI_TYPES[m.base_type] || MBTI_TYPES.INFJ;
          const isT = m.variant === 'T';
          return `<a class="rk-mmem-card ${m.me ? 'me' : ''} ${isT ? 'var-t' : 'var-a'}" href="#/people/${encodeURIComponent(m.emp_id)}" style="--tc:${info.color}">
            <div class="rk-mmem-avs">
              ${avatar(m.avatar, m.name, 44)}
              <img class="rk-mmem-bunny" src="${esc(info.img)}" alt="${esc(m.base_type)}" loading="lazy">
            </div>
            <div class="grow" style="min-width:0">
              <div class="row" style="gap:5px">
                <b class="ellipsis" style="font-size:13.5px">${esc(m.nick_th || m.name)}</b>
                ${m.me ? `<span class="tag accent" style="font-size:10px;padding:1px 6px">${L('คุณ', 'You')}</span>` : ''}
              </div>
              <small class="muted ellipsis" style="display:block;font-size:11.5px">${esc(dname(m) || m.pos_th || '')}</small>
              <div class="rk-mmem-badges">
                <span class="rk-mmem-code">${esc(m.full_type)}</span>
                <span class="rk-mmem-title ellipsis">${esc(L(info.th, info.en))}</span>
              </div>
            </div>
          </a>`;
        }).join('')}</div>`
          : `<div class="center muted small" style="padding:26px 0">${L('ยังไม่มีเพื่อนในกลุ่มหรือไทป์นี้ — ลองเลือกดูกลุ่มอื่นได้เลย!', 'No teammates in this group/type yet — try another filter!')}</div>`}
      </div>
    </div>`;

    $('#rkMyTypeBtn', body)?.addEventListener('click', () => {
      selGroup = myGroup || 'all';
      selType = myType;
      paintDash();
      $('#rkMbtiPeople', body)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    $('#rkAllBtn', body)?.addEventListener('click', () => { selGroup = 'all'; selType = null; q = ''; paintDash(); });
    $('#rkClrType', body)?.addEventListener('click', () => { selType = null; paintDash(); });
    body.querySelectorAll('[data-mgrp]').forEach((b) => {
      b.addEventListener('click', () => {
        const g = b.dataset.mgrp;
        selGroup = (selGroup === g && !selType) ? 'all' : g;
        selType = null;
        paintDash();
      });
    });
    body.querySelectorAll('[data-mtype]').forEach((b) => {
      b.addEventListener('click', () => {
        const c = b.dataset.mtype;
        selType = selType === c ? null : c;
        paintDash();
        if (selType) $('#rkMbtiPeople', body)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });
    const qi = $('#rkMbtiQ', body);
    if (qi) {
      qi.addEventListener('input', (e) => {
        q = e.target.value;
        const pos = e.target.selectionStart;
        paintDash();
        const ni = $('#rkMbtiQ', body);
        if (ni) { ni.focus(); ni.setSelectionRange(pos, pos); }
      });
    }
  };

  paintDash();
}
