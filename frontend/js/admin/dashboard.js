// js/admin/dashboard.js — แดชบอร์ดแอดมิน: เลือกช่วง 7/30/90 วัน · ตัวเลขเทียบช่วงก่อน · กราฟ · แผนก · ต้องดูด่วน
import { rpc } from '../core/api.js';
import { can } from '../core/state.js';
import { L, esc, icon, num, avatar, report, $ } from '../core/ui.js';
import { head } from './common.js';
import { areaChart, pointsChart, donut, hbarList, wireCharts } from './charts.js';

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
    <div class="card pad" style="margin-top:var(--gap)" id="moodTrend"><p class="card-title">${icon('heart', 14)} ${L('อารมณ์ทีมรายวัน (เฉลี่ย 1–5 · ไม่ระบุตัวตน)', 'Daily team mood (avg 1–5 · anonymous)')}</p><div class="skel" style="height:120px"></div></div>`;
  const mt = await rpc('adm_mood_trend', { p_days: Math.max(d.days, 14) });
  const moodBox = $('#moodTrend', view);
  if (moodBox && mt.ok) {
    const pts = mt.data.items.filter((x) => x.avg != null).map((x) => ({ t: x.t, v: Number(x.avg) }));
    const td = mt.data.today;
    moodBox.innerHTML = `<p class="card-title">${icon('heart', 14)} ${L('อารมณ์ทีมรายวัน (เฉลี่ย 1–5 · ไม่ระบุตัวตน)', 'Daily team mood (avg 1–5 · anonymous)')}
        <span class="muted small" style="font-weight:500"> · ${L(`วันนี้ตอบ ${num(td.n)} คน`, `${num(td.n)} answers today`)}${td.n >= 5 ? ` · ${L('เฉลี่ย', 'avg')} ${td.avg}` : ''}</span></p>
      ${pts.length ? areaChart(pts, L('คะแนน', 'score')) : `<div class="ch-empty">${L('ยังไม่มีวันที่ตอบครบ 5 คน (วันที่ตอบน้อยกว่า 5 คนไม่แสดง เพื่อไม่ให้เดาตัวคนได้)', 'No day with 5+ answers yet (smaller days are hidden to protect anonymity)')}</div>`}`;
  }
}
