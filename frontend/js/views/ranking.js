// js/views/ranking.js — อันดับ: เดือนนี้ / ปีนี้ / ตลอดกาล · โพเดียม 3 อันดับ · ท็อป 10 · อันดับของฉัน + คนรอบตัว · อันดับแผนก
// ไม่แสดงทั้งตาราง (ลดแรงกดดันคนอันดับท้าย) — ตามแผนพัฒนา
import { rpc } from '../core/api.js';
import { S } from '../core/state.js';
import { L, esc, icon, num, avatar, report, empty, $, $$ } from '../core/ui.js';

const PERIODS = () => [['month', L('เดือนนี้', 'This month')], ['year', L('ปีนี้', 'This year')], ['all', L('ตลอดกาล', 'All-time')]];
const dname = (x) => (S.prefs.lang === 'en' && x.dept_en) || x.dept_th || '';
const move = (m) => m === null ? `<span class="rk-mv up" title="${L('เพิ่งเข้ามาในสัปดาห์นี้', 'New this week')}">${L('ใหม่', 'new')}</span>`
  : !m ? '<span class="rk-mv flat" title="—">–</span>'
  : `<span class="rk-mv ${m > 0 ? 'up' : 'down'}" title="${L('เทียบ 7 วันก่อน', 'vs 7 days ago')}">${m > 0 ? '▲' : '▼'}${Math.abs(m)}</span>`;
const row = (x) => `<div class="rank-row ${x.me ? 'me' : ''}" data-person="${esc(x.emp_id)}" style="cursor:pointer">
  <span class="rank-no top${x.rank}">${x.rank}</span>${move(x.move)}${avatar(x.avatar, x.name, 38)}
  <div class="grow"><b class="ellipsis" style="display:block">${esc(x.name)}${x.nick_th ? ` (${esc(x.nick_th)})` : ''}${x.me ? ` <span class="tag accent">${L('คุณ', 'You')}</span>` : ''}</b><small class="muted">${esc(dname(x))}</small></div>
  <span class="pts">${num(x.score)}</span></div>`;

export default async function ranking(view) {
  let period = 'month', mode = 'people', dept = null, deptList = [];
  view.innerHTML = `<div class="page" style="max-width:900px">
    <div class="page-head"><h2>${icon('trophy', 26)} ${L('อันดับแต้ม', 'Points ranking')}</h2><img class="head-art" src="img/ui/rank-trophy.webp" alt="" aria-hidden="true" loading="lazy"><span class="spacer"></span><span id="mine"></span></div>
    <div class="row wrap" style="gap:10px;margin-bottom:14px">
      <div class="seg" id="per">${PERIODS().map(([v, t]) => `<button data-p="${v}" class="${v === period ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="seg" id="mode"><button data-m="people" class="on">${L('รายคน', 'People')}</button><button data-m="dept">${L('รายแผนก', 'Departments')}</button></div>
      <span class="grow"></span><select class="input" id="dsel" style="width:auto;min-width:180px;height:36px"><option value="">${L('ทุกแผนก', 'All departments')}</option></select></div>
    <div id="stars"></div>
    <div id="body"><div class="card pad"><div class="skel" style="height:160px"></div></div></div></div>`;
  rpc('monthly_stars').then((st) => {
    const mo = st.ok && st.data.months[0]; if (!mo || !view.isConnected) return;
    $('#stars', view).innerHTML = `<div class="card pad stars-strip"><b>⭐ ${L('ดาวเด่นเดือน', 'Stars of')} ${esc(new Date(mo.month).toLocaleDateString(L('th-TH', 'en-GB'), { month: 'long', year: 'numeric' }))}</b>
      ${mo.items.map((x) => `<span class="star-chip" data-person="${esc(x.emp_id)}">${x.rank === 1 ? '🥇' : x.rank === 2 ? '🥈' : '🥉'} ${avatar(x.avatar, x.name, 26)} ${esc(x.nick_th || x.name)} <small class="muted">${num(x.points)}</small></span>`).join('')}</div>`;
  });

  const load = async () => {
    const r = await rpc('ranking2', { p_period: period, p_dept: dept });
    if (!report(r) || !view.isConnected) return;
    const d = r.data, me = d.me;
    if (!dept && d.depts.length) {
      deptList = d.depts;
      $('#dsel', view).innerHTML = `<option value="">${L('ทุกแผนก', 'All departments')}</option>` + deptList.slice()
        .sort((a, b) => String(a.name_th).localeCompare(String(b.name_th), 'th'))
        .map((x) => `<option value="${x.dept_id}">${esc((S.prefs.lang === 'en' && x.name_en) || x.name_th)}</option>`).join('');
    }
    $('#dsel', view).value = dept ?? '';
    $('#dsel', view).hidden = mode === 'dept';
    $('#mine', view).innerHTML = me && me.score > 0 ? `<span class="balance-pill">#${me.rank} · ${num(me.score)} ${L('แต้ม', 'pts')}</span>` : '';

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
      <div class="card pad"><div class="podium has-stage">${p(top[1], 'p2')}${p(top[0], 'p1')}${p(top[2], 'p3')}</div></div>
      ${top.length > 3 ? `<div class="card pad" style="margin-top:var(--gap)"><p class="card-title">${icon('trophy', 14)} ${L('ท็อป 10', 'Top 10')}
        <span class="muted small" style="font-weight:500"> · ${num(d.participants)} ${L('คนมีแต้มในช่วงนี้', 'people earned points')}</span></p>${top.slice(3).map(row).join('')}</div>` : ''}
      ${mineBlock}`
      : `<div class="card pad">${empty(L('ยังไม่มีใครได้แต้มในช่วงนี้ — มาเป็นคนแรกกัน!', 'Nobody has earned points yet — be the first!'), 'trophy')}</div>`;
  };

  view.addEventListener('click', (e) => {
    const b = e.target.closest('#per [data-p]');
    if (b) { period = b.dataset.p; $$('#per button', view).forEach((x) => x.classList.toggle('on', x === b)); return load(); }
    const m = e.target.closest('#mode [data-m]');
    if (m) { mode = m.dataset.m; dept = null; $$('#mode button', view).forEach((x) => x.classList.toggle('on', x === m)); return load(); }
  });
  view.addEventListener('change', (e) => { if (e.target.id === 'dsel') { dept = e.target.value ? Number(e.target.value) : null; load(); } });
  load();
}
