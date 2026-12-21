// js/admin/dashboard.js — แดชบอร์ดแอดมิน: เลือกช่วง 7/30/90 วัน · ตัวเลขเทียบช่วงก่อน · กราฟ · แผนก · ต้องดูด่วน
import { rpc } from '../core/api.js';
import { can } from '../core/state.js';
import { L, esc, icon, num, avatar, report, $ } from '../core/ui.js';
import { head } from './common.js';
import { areaChart, pointsChart, donut, hbarList, wireCharts } from './charts.js';
import { MBTI_GROUPS, MBTI_TYPES } from '../core/mbti_data.js';

let days = 30;

/** ลูกศรเปลี่ยนแปลงเทียบช่วงก่อน (+12% เขียว / -8% แดง) */
function delta(now, prev) {
  if (!prev && !now) return `<i class="muted">—</i>`;
  if (!prev) return `<i class="up">▲ ${L('ใหม่', 'new')}</i>`;
  const p = Math.round(((now - prev) / prev) * 100);
  if (p === 0) return `<i class="muted">${L('เท่าเดิม', 'same')}</i>`;
  return `<i class="${p > 0 ? 'up' : 'down'}">${p > 0 ? '▲' : '▼'} ${Math.abs(p)}%</i>`;
}
const stat = (ic, title, k, sub) => `<div class="ud-stat"><span class="ud-stat-ic">${icon(ic, 18)}</span>
  <b>${num(k.now ?? k)}</b><small>${title}</small>${k.prev !== undefined ? delta(k.now, k.prev) : `<i class="muted">${sub || ''}</i>`}</div>`;
const box = (ic, title, body, extra = '') => `<div class="card pad ud-chart"${extra}><p class="card-title">${icon(ic, 14)} ${esc(title)}</p>${body}</div>`;

export default async function dashboard(view) {
  wireCharts();
  view.innerHTML = head('grid', L('แดชบอร์ด', 'Dashboard'), `<div class="seg" id="rng">${[7, 30, 90].map((d) =>
      `<button data-d="${d}" class="${d === days ? 'on' : ''}">${d} ${L('วัน', 'days')}</button>`).join('')}</div>`)
    + `<div id="dash"><div class="ud-stats">${'<div class="skel" style="height:96px"></div>'.repeat(4)}</div><div class="card pad"><div class="skel" style="height:180px"></div></div></div>`;
  view.addEventListener('click', (e) => {
    const b = e.target.closest('#rng [data-d]'); if (!b) return;
    days = Number(b.dataset.d);
    view.querySelectorAll('#rng button').forEach((x) => x.classList.toggle('on', x === b));
    load(view);
  });
  load(view);
}

async function load(view) {
  const r = await rpc('adm_dashboard2', { p_days: days });
  if (!report(r) || !view.isConnected) return;
  const d = r.data, k = d.kpi, u = d.urgent;
  const per = L(`เทียบ ${d.days} วันก่อนหน้า`, `vs previous ${d.days} days`);

  // ต้องดูด่วน — โชว์เฉพาะเรื่องที่มีจริง
  const urg = [
    can('missions.review') && u.missions_pending && [`#/submissions`, 'target', L(`ภารกิจรอตรวจ ${num(u.missions_pending)} รายการ`, `${num(u.missions_pending)} submissions to review`),
      u.missions_stale ? L(`ค้างเกิน 7 วัน ${num(u.missions_stale)}`, `${num(u.missions_stale)} older than 7 days`) : '', u.missions_stale ? 'bad' : 'warn'],
    can('redemptions.manage') && u.redemptions_pending && [`#/redemptions`, 'gift', L(`การแลกรอดำเนินการ ${num(u.redemptions_pending)} รายการ`, `${num(u.redemptions_pending)} redemptions pending`), '', 'warn'],
    can('rewards.manage') && u.rewards_low.length && [`#/rewards`, 'gift', L(`ของรางวัลใกล้หมด ${u.rewards_low.length} รายการ`, `${u.rewards_low.length} rewards low on stock`),
      u.rewards_low.slice(0, 3).map((x) => `${x.name} (${x.stock})`).join(' · '), 'warn'],
    can('users.view') && u.inactive_30 && [`#/users`, 'user', L(`ไม่ได้เข้าใช้เกิน 30 วัน ${num(u.inactive_30)} คน`, `${num(u.inactive_30)} inactive for 30+ days`), '', ''],
    can('users.view') && u.no_password && [`#/users`, 'shield', L(`ยังไม่ตั้งรหัสผ่าน ${num(u.no_password)} คน`, `${num(u.no_password)} without a password`), '', ''],
  ].filter(Boolean);

  $('#dash', view).innerHTML = `
    <div class="ud-stats dash-stats">
      ${stat('users', L(`คนที่เข้าใช้ (จาก ${num(k.employees)})`, `Active users (of ${num(k.employees)})`), k.active)}
      ${stat('eye', L('ครั้งที่เข้าใช้ (คน-วัน)', 'Visits (person-days)'), k.visits)}
      ${stat('check', L('เช็คอิน', 'Check-ins'), k.checkins)}
      ${stat('coin', L('แต้มที่แจก', 'Points given'), k.given)}
      ${stat('gift', L('แต้มที่ถูกแลก', 'Points redeemed'), k.redeemed)}
      ${stat('target', L('ภารกิจที่ผ่าน', 'Missions approved'), k.missions)}
      ${stat('heart', L('คำชื่นชม', 'Kudos'), k.kudos)}
      ${stat('news', L('การอ่านข่าว', 'News reads'), k.reads)}
    </div>
    <p class="muted small" style="margin:-6px 2px 14px">${per} · ${L('แต้มคงค้างทั้งระบบ', 'Points outstanding')} <b>${num(k.outstanding)}</b></p>
    ${urg.length ? `<div class="card pad dash-urgent"><p class="card-title">${icon('bell', 14)} ${L('ต้องดูด่วน', 'Needs attention')}</p>
      ${urg.map(([href, ic, t, sub, tone]) => `<a class="list-item ud-rowlink" href="${href}"><span class="av dash-ic ${tone}" style="--s:36px">${icon(ic, 18)}</span>
        <div class="grow"><b>${esc(t)}</b>${sub ? `<br><small class="muted">${esc(sub)}</small>` : ''}</div>${icon('right', 18)}</a>`).join('')}</div>` : ''}
    <div class="ud-charts" style="margin-top:var(--gap)">
      ${box('users', d.weekly ? L('คนเข้าใช้รายสัปดาห์', 'Active users per week') : L('คนเข้าใช้รายวัน', 'Active users per day'), areaChart(d.series_active, L('คน', 'people')))}
      ${box('coin', L('แต้มแจก / แต้มแลก', 'Points given / redeemed'), pointsChart(d.series_points, [L('แจก', 'Given'), L('แลก', 'Redeemed')]))}
    </div>
    <div class="ud-grid2">
      ${box('grid', L('คนเข้ามาทำอะไร', 'What people do'), donut(d.activity))}
      ${box('trophy', L('ได้แต้มมากสุดในช่วงนี้', 'Top earners this period'), d.top.length ? d.top.map((x, i) => `<a class="list-item ud-rowlink" href="#/user/${encodeURIComponent(x.emp_id)}">
          <span class="rank-no top${i + 1}">${i + 1}</span>${avatar(x.avatar, x.name, 34)}<div class="grow"><b>${esc(x.name)}</b></div><b class="pts">+${num(x.pts)}</b></a>`).join('')
        : `<div class="ch-empty">${L('ยังไม่มีข้อมูล', 'No data yet')}</div>`)}
    </div>
    <div class="card pad" style="margin-top:var(--gap)"><p class="card-title">${icon('layout', 14)} ${L('สัดส่วนคนเข้าใช้ตามแผนก', 'Usage rate by department')}
      <span class="muted small" style="font-weight:500"> · ${L('แผนกที่มี 2 คนขึ้นไป', 'departments with 2+ people')}</span></p>
      <div class="dash-depts">${hbarList(d.depts.map((x) => ({ k: x.name, n: Number(x.rate), sub: `${x.active}/${x.members} ${L('คน', 'people')}` })), (v) => v + '%')}</div></div>
    <div class="card pad" style="margin-top:var(--gap)" id="moodTrend"><p class="card-title">${icon('heart', 14)} ${L('อารมณ์ทีมรายวัน (เฉลี่ย 1–5 · ไม่ระบุตัวตน)', 'Daily team mood (avg 1–5 · anonymous)')}</p><div class="skel" style="height:120px"></div></div>
    <div class="card pad" style="margin-top:var(--gap)" id="mbtiInsight"><p class="card-title">🧠 ${L('แนวโน้มบุคลิกภาพบุคลากรในบริษัท (SB MBTI Insights)', 'Company Personality Trends (SB MBTI Insights)')}</p><div class="skel" style="height:140px"></div></div>`;
  const [mt, mb, mc] = await Promise.all([
    rpc('adm_mood_trend', { p_days: Math.max(d.days, 14) }),
    rpc('adm_mbti_overview'),
    rpc('mbti_community'),
  ]);
  const moodBox = $('#moodTrend', view);
  if (moodBox && mt.ok) {
    const pts = mt.data.items.filter((x) => x.avg != null).map((x) => ({ t: x.t, v: Number(x.avg) }));
    const td = mt.data.today;
    moodBox.innerHTML = `<p class="card-title">${icon('heart', 14)} ${L('อารมณ์ทีมรายวัน (เฉลี่ย 1–5 · ไม่ระบุตัวตน)', 'Daily team mood (avg 1–5 · anonymous)')}
        <span class="muted small" style="font-weight:500"> · ${L(`วันนี้ตอบ ${num(td.n)} คน`, `${num(td.n)} answers today`)}${td.n >= 5 ? ` · ${L('เฉลี่ย', 'avg')} ${td.avg}` : ''}</span></p>
      ${pts.length ? areaChart(pts, L('คะแนน', 'score')) : `<div class="ch-empty">${L('ยังไม่มีวันที่ตอบครบ 5 คน (วันที่ตอบน้อยกว่า 5 คนไม่แสดง เพื่อไม่ให้เดาตัวคนได้)', 'No day with 5+ answers yet (smaller days are hidden to protect anonymity)')}</div>`}`;
  }
  const mbBox = $('#mbtiInsight', view);
  if (mbBox && mb.ok) paintMbtiDashboard(mbBox, mb.data, mc.ok ? (mc.data.members || []) : []);
}

function paintMbtiDashboard(box, d, members = []) {
  const hd = `<div class="row wrap between" style="gap:8px;margin-bottom:12px">
    <p class="card-title" style="margin:0">🧠 ${L('แนวโน้มบุคลิกภาพบุคลากรในบริษัท (SB MBTI Interactive)', 'Company Personality Trends (SB MBTI Interactive)')}
      <span class="muted small" style="font-weight:500"> · ${L(`ทำแล้ว ${num(d.tested)}/${num(d.total_emp)} คน (${d.coverage_pct}%)`, `${num(d.tested)}/${num(d.total_emp)} tested (${d.coverage_pct}%)`)}</span></p>
    ${can('users.view') ? `<a class="btn sm ghost" href="#/mbti">${L('จัดการ / รีเซ็ต MBTI', 'Manage / Reset MBTI')} ›</a>` : ''}
  </div>`;

  if (!d.tested) {
    box.innerHTML = hd + `<div class="ch-empty">${L('ยังไม่มีพนักงานทำแบบทดสอบ MBTI — เมื่อเริ่มมีคนทำ แนวโน้มองค์กรจะขึ้นอัตโนมัติที่นี่', 'No MBTI results yet — company trends will appear here automatically.')}</div>`;
    return;
  }

  const ax = d.axes || { e: 50, s: 50, t: 50, j: 50, a: 50 };
  const topGrp = (d.groups || [])[0];
  const topGrpInfo = topGrp ? MBTI_GROUPS[topGrp.group] : null;
  const trendSummary = L(
    `ภาพรวมบุคลากรโน้มเอียงไปทางกลุ่ม <b>${esc(topGrpInfo ? topGrpInfo.th : '')}</b> (${topGrp?.pct || 0}%) · `
    + `สไตล์งานหลัก: <b>${ax.e >= 50 ? 'เปิดเผยสื่อสารเก่ง (E)' : 'โฟกัสลึกทำงานนิ่ง (I)'}</b> · `
    + `<b>${ax.s >= 50 ? 'เน้นข้อมูลจริงปฏิบัติเป๊ะ (S)' : 'เน้นไอเดียและภาพอนาคต (N)'}</b> · `
    + `<b>${ax.t >= 50 ? 'ตัดสินใจด้วยเหตุผล (T)' : 'ใส่ใจทีมและความรู้สึก (F)'}</b> · `
    + `<b>${ax.j >= 50 ? 'วางแผนเป็นระบบ (J)' : 'ยืดหยุ่นปรับตัวไว (P)'}</b> · `
    + `<b>${ax.a >= 50 ? 'มั่นใจนิ่งรับแรงกดดันดี (-A)' : 'ละเอียดเป๊ะพัฒนาตัวเองตลอด (-T)'}</b>`,
    `Workforce leans <b>${esc(topGrpInfo ? topGrpInfo.en : '')}</b> (${topGrp?.pct || 0}%) · `
    + `${ax.e >= 50 ? 'Extraverted (E)' : 'Introverted (I)'}, ${ax.s >= 50 ? 'Observant (S)' : 'Intuitive (N)'}, `
    + `${ax.t >= 50 ? 'Thinking (T)' : 'Feeling (F)'}, ${ax.j >= 50 ? 'Judging (J)' : 'Prospecting (P)'}, ${ax.a >= 50 ? 'Assertive (-A)' : 'Turbulent (-T)'}.`
  );

  const grpMap = Object.fromEntries((d.groups || []).map((g) => [g.group, g]));
  const typeMap = Object.fromEntries((d.top_types || []).map((t) => [t.type, t]));
  const axDefs = [
    ['E', 'I', L('เปิดเผย (E)', 'E'), L('เก็บตัว (I)', 'I'), Number(ax.e), '#00c3b3'],
    ['S', 'N', L('ปฏิบัติจริง (S)', 'S'), L('ไอเดีย (N)', 'N'), Number(ax.s), '#0ea5e9'],
    ['T', 'F', L('เหตุผล (T)', 'T'), L('ความรู้สึก (F)', 'F'), Number(ax.t), '#8b5cf6'],
    ['J', 'P', L('วางแผน (J)', 'J'), L('ยืดหยุ่น (P)', 'P'), Number(ax.j), '#f59e0b'],
    ['-A', '-T', L('มั่นใจ (-A)', '-A'), L('เป๊ะพัฒนาตัว (-T)', '-T'), Number(ax.a), '#ec4899'],
  ];
  const axHtml = axDefs.map(([, , ll, rl, p, col]) => {
    const lp = Math.round(p), rp = 100 - lp;
    const lw = lp >= 50;
    return `<div style="margin-bottom:7px">
      <div class="row between small" style="margin-bottom:2px">
        <span style="${lw ? 'font-weight:700' : 'opacity:.7'}">${esc(ll)} ${lp}%</span>
        <span style="${!lw ? 'font-weight:700' : 'opacity:.7'}">${rp}% ${esc(rl)}</span>
      </div>
      <div style="position:relative;height:7px;border-radius:999px;background:rgba(148,163,184,.2)">
        <i style="position:absolute;top:0;bottom:0;${lw ? 'left:0' : 'right:0'};width:${lw ? lp : rp}%;background:${col};border-radius:999px"></i>
      </div>
    </div>`;
  }).join('');

  let selGroup = 'all';
  let selType = null;
  let q = '';

  const renderInteractive = () => {
    const typeKeys = Object.keys(MBTI_TYPES).filter((k) => selGroup === 'all' || MBTI_TYPES[k].group === selGroup);
    const filtered = members.filter((m) => {
      const info = MBTI_TYPES[m.base_type];
      if (selGroup !== 'all' && info?.group !== selGroup) return false;
      if (selType && m.base_type !== selType) return false;
      if (q) {
        const hay = `${m.name} ${m.nick_th || ''} ${m.emp_id} ${m.full_type}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      return true;
    });

    box.innerHTML = `${hd}
      <div style="padding:10px 13px;border-radius:12px;background:rgba(0,195,179,.1);border:1px solid rgba(0,195,179,.28);font-size:13px;line-height:1.55;margin-bottom:14px">
        💡 ${trendSummary}
      </div>

      <div style="margin-bottom:14px">
        <b class="small" style="display:block;margin-bottom:6px">🧭 ${L('แนวโน้ม 5 มิติขององค์กร', '5-Axis Workforce Direction')}</b>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px 18px">${axHtml}</div>
      </div>

      <div class="row wrap between" style="gap:8px;margin-bottom:8px">
        <b class="small">🎨 ${L('แยกตาม 4 กลุ่มบุคลิกภาพ (คลิกเพื่อกรองดูรายชื่อ)', 'Filter by 4 Personality Groups')}</b>
        ${(selGroup !== 'all' || selType) ? `<button type="button" class="btn sm ghost" id="admMbtiAll">✕ ${L('แสดงทุกกลุ่ม', 'Show all groups')}</button>` : ''}
      </div>
      <div class="rk-mbti-groups" style="margin-top:0;margin-bottom:14px">
        ${Object.entries(MBTI_GROUPS).map(([gk, g]) => {
          const gs = grpMap[gk] || { count: 0, pct: 0 };
          const on = selGroup === gk && !selType;
          return `<button type="button" class="rk-mgrp ${on ? 'on' : ''}" data-amgrp="${gk}" style="--gc:${g.color};--gbg:${g.bg}">
            <div class="rk-mgrp-top">
              <b>${esc(L(g.th, g.en))}</b>
              <span class="rk-mgrp-pct">${gs.pct}%</span>
            </div>
            <div class="rk-mgrp-bar"><i style="width:${Math.max(gs.count ? 5 : 0, gs.pct)}%"></i></div>
            <div class="rk-mgrp-foot"><span>👥 ${num(gs.count)} ${L('คน', 'people')}</span></div>
          </button>`;
        }).join('')}
      </div>

      <div class="row wrap between" style="gap:8px;margin-bottom:8px">
        <b class="small">🐰 ${L('แยกตามไทป์ MBTI ทั้งหมด (คลิกไทป์เพื่อดูว่ามีใครบ้าง)', 'Filter by MBTI Type (Tap to see members)')}</b>
        ${selType ? `<button type="button" class="btn sm ghost" id="admMbtiClrT">✕ ${L('ล้างไทป์', 'Clear type')} (${esc(selType)})</button>` : ''}
      </div>
      <div class="rk-mtype-grid" style="margin-bottom:14px">${typeKeys.map((code) => {
        const info = MBTI_TYPES[code];
        const ts = typeMap[code] || { count: 0, pct: 0 };
        const on = selType === code;
        return `<button type="button" class="rk-mtype ${on ? 'on' : ''} ${ts.count === 0 ? 'zero' : ''}" data-amtype="${code}" style="--tc:${info.color}">
          <div class="rk-mtype-img">
            <img src="${esc(info.img)}" alt="${esc(code)}" loading="lazy">
            <span class="rk-mtype-pct">${ts.pct}%</span>
          </div>
          <b style="color:${info.color}">${esc(code)}</b>
          <span class="ellipsis">${esc(L(info.th, info.en))}</span>
          <small>${num(ts.count)} ${L('คน', 'p')}</small>
        </button>`;
      }).join('')}</div>

      <div class="row wrap between" style="gap:8px;margin-bottom:10px">
        <b class="small">👥 ${selType
          ? `${L('รายชื่อบุคลากรไทป์', 'Members with')} ${esc(selType)} · ${esc(L(MBTI_TYPES[selType].th, MBTI_TYPES[selType].en))}`
          : selGroup !== 'all'
            ? `${L('รายชื่อบุคลากรกลุ่ม', 'Members in')} ${esc(L(MBTI_GROUPS[selGroup].th, MBTI_GROUPS[selGroup].en))}`
            : L('รายชื่อบุคลากรทั้งหมดแยกตามไทป์', 'All Tested Employees by Type')}
          <span class="tag accent" style="margin-left:6px">${num(filtered.length)} ${L('คน', 'people')}</span></b>
        <input class="input" id="admMbtiQ" value="${esc(q)}" style="width:210px;height:34px" placeholder="🔍 ${L('ค้นหาชื่อ / ไทป์…', 'Search name / type…')}">
      </div>
      ${filtered.length ? `<div class="rk-mmem-grid">${filtered.map((m) => {
        const info = MBTI_TYPES[m.base_type] || MBTI_TYPES.INFJ;
        const isT = m.variant === 'T';
        return `<a class="rk-mmem-card ${isT ? 'var-t' : 'var-a'}" href="#/user/${encodeURIComponent(m.emp_id)}" style="--tc:${info.color}">
          <div class="rk-mmem-avs">
            ${avatar(m.avatar, m.name, 44)}
            <img class="rk-mmem-bunny" src="${esc(info.img)}" alt="${esc(m.base_type)}" loading="lazy">
          </div>
          <div class="grow" style="min-width:0">
            <b class="ellipsis" style="display:block;font-size:13.5px">${esc(m.name)}${m.nick_th ? ` (${esc(m.nick_th)})` : ''}</b>
            <small class="muted ellipsis" style="display:block;font-size:11.5px">${esc(m.emp_id)}${m.pos_th ? ` · ${esc(m.pos_th)}` : ''}</small>
            <div class="rk-mmem-badges">
              <span class="rk-mmem-code">${esc(m.full_type)}</span>
              <span class="rk-mmem-title ellipsis">${esc(L(info.th, info.en))}</span>
            </div>
          </div>
        </a>`;
      }).join('')}</div>`
        : `<div class="ch-empty">${L('ยังไม่มีบุคลากรในกลุ่มหรือไทป์นี้', 'No employees in this group/type yet')}</div>`}`;

    $('#admMbtiAll', box)?.addEventListener('click', () => { selGroup = 'all'; selType = null; q = ''; renderInteractive(); });
    $('#admMbtiClrT', box)?.addEventListener('click', () => { selType = null; renderInteractive(); });
    box.querySelectorAll('[data-amgrp]').forEach((b) => {
      b.addEventListener('click', () => {
        const g = b.dataset.amgrp;
        selGroup = (selGroup === g && !selType) ? 'all' : g;
        selType = null;
        renderInteractive();
      });
    });
    box.querySelectorAll('[data-amtype]').forEach((b) => {
      b.addEventListener('click', () => {
        const c = b.dataset.amtype;
        selType = selType === c ? null : c;
        renderInteractive();
      });
    });
    const qi = $('#admMbtiQ', box);
    if (qi) {
      qi.addEventListener('input', (e) => {
        q = e.target.value;
        const pos = e.target.selectionStart;
        renderInteractive();
        const ni = $('#admMbtiQ', box);
        if (ni) { ni.focus(); ni.setSelectionRange(pos, pos); }
      });
    }
  };

  renderInteractive();
}
