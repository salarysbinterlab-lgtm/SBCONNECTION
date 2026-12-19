// js/views/history.js — ประวัติแต้มของฉัน: สรุปเดือนนี้ · กราฟ 6 เดือน · ได้จากอะไรมากสุด · กรองได้/ใช้ · ส่งออก CSV
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, pick, report, empty, toast, $, $$ } from '../core/ui.js';
import { pointsChart, hbarList, wireCharts } from '../admin/charts.js';

export default async function history(view) {
  wireCharts();
  view.innerHTML = `<div class="page gc3d-page" style="max-width:960px">
    <section class="gc3d-hero p3d-hero p3d-hist">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in">
        <div class="gc3d-hero-top">
          <span class="sp-live-pill"><i class="sp-live-dot"></i> 📜 SB POINTS WALLET 3D</span>
          <button class="btn3d sm glass" id="csv">${icon('down', 15)} ${L('ส่งออก CSV', 'Export CSV')}</button>
        </div>
        <h2 class="gc3d-title">${L('กระเป๋า & ประวัติแต้มของฉัน', 'My Points Wallet & History')}</h2>
        <p class="gc3d-sub" style="margin-bottom:0">${L('สรุปยอดรับ-ใช้รายเดือน กราฟย้อนหลัง 6 เดือน และรายการแต้มทั้งหมดแบบโปร่งใส', 'Monthly summary, 6-month chart & complete transparent point ledger')}</p>
      </div>
    </section>
    <div id="sum"><div class="ud-stats">${'<div class="skel" style="height:90px"></div>'.repeat(4)}</div></div>
    <div class="card pad gc3d-cab"><div class="row wrap" style="gap:8px;margin-bottom:8px">
      <div class="seg" id="flt"><button data-f="all" class="on">${L('ทั้งหมด', 'All')}</button><button data-f="in">${L('ได้รับ', 'Earned')}</button><button data-f="out">${L('ใช้ไป', 'Spent')}</button></div></div>
      <div id="list"><div class="skel"></div></div><div id="more" style="text-align:center;margin-top:12px"></div></div></div>`;
  let items = [], filter = 'all', lastPage = 0;

  // ── สรุปด้านบน ──
  rpc('my_points_summary').then((s) => {
    if (!s.ok || !view.isConnected) return;
    const d = s.data, m = d.month;
    $('#sum', view).innerHTML = `<div class="ud-stats">
        <div class="ud-stat"><span class="ud-stat-ic">${icon('coin', 18)}</span><b>${num(d.balance)}</b><small>${L('แต้มคงเหลือ', 'Balance')}</small></div>
        <div class="ud-stat"><span class="ud-stat-ic">${icon('plus', 18)}</span><b style="color:var(--ok)">+${num(m.earned)}</b><small>${L('ได้เดือนนี้', 'Earned this month')}</small></div>
        <div class="ud-stat"><span class="ud-stat-ic">${icon('gift', 18)}</span><b style="color:var(--bad)">-${num(m.spent)}</b><small>${L('ใช้เดือนนี้', 'Spent this month')}</small></div>
        <div class="ud-stat"><span class="ud-stat-ic">${icon('star', 18)}</span><b>${num(d.earned_total)}</b><small>${L('สะสมตลอดกาล', 'Earned all-time')}</small></div></div>
      <div class="ud-charts" style="margin-bottom:var(--gap)">
        <div class="card pad ud-chart"><p class="card-title">${icon('history', 14)} ${L('6 เดือนล่าสุด', 'Last 6 months')}</p>${pointsChart(d.months, [L('ได้', 'Earned'), L('ใช้', 'Spent')])}</div>
        <div class="card pad ud-chart"><p class="card-title">${icon('sparkle', 14)} ${L('เดือนนี้ได้แต้มจาก', 'This month you earned from')}</p>
          <div class="hb-wide">${hbarList(d.sources.map((x) => ({ k: pick(x, 'label'), n: x.pts })), (v) => '+' + num(v), 'var(--ok)')}</div></div></div>`;
  });

  // ── รายการ ──
  const paint = () => {
    const rows = items.filter((x) => filter === 'all' || (filter === 'in' ? x.delta > 0 : x.delta < 0));
    $('#list', view).innerHTML = rows.length ? rows.map((x) => `<div class="list-item">
        <span class="av" style="--s:38px;--c:${x.delta > 0 ? 'var(--ok)' : 'var(--bad)'}">${icon(x.delta > 0 ? 'plus' : 'gift', 18)}</span>
        <div class="grow"><b>${esc(pick(x, 'label'))}</b>${x.note ? `<br><span class="small muted">${esc(x.note)}</span>` : ''}<br><small class="muted">${date(x.at, true)}</small></div>
        <div style="text-align:right"><b style="color:${x.delta > 0 ? 'var(--ok)' : 'var(--bad)'}">${x.delta > 0 ? '+' : ''}${num(x.delta)}</b><br><small class="muted">${L('คงเหลือ', 'Bal.')} ${num(x.balance)}</small></div></div>`).join('')
      : empty(items.length ? L('ไม่มีรายการในตัวกรองนี้', 'Nothing matches this filter') : L('ยังไม่มีรายการแต้ม', 'No points activity yet'), 'coin');
    $('#more', view).innerHTML = lastPage === 50 ? `<button class="btn" id="m">${L('โหลดเพิ่ม', 'Load more')}</button>` : '';
  };
  const page = (before) => rpc('my_history', { p_limit: 50, p_before_id: before || null });
  const load = async (before) => {
    const r = await page(before);
    if (!report(r) || !view.isConnected) return;
    lastPage = r.data.items.length;
    items = before ? items.concat(r.data.items) : r.data.items;
    paint();
  };

  // CSV: ดึงต่อจนครบ (สูงสุด 2,000 รายการ) แล้วดาวน์โหลด · BOM ให้ Excel อ่านไทยได้
  const exportCsv = async (btn) => {
    btn.disabled = true;
    let all = items.slice(), more = lastPage === 50;
    while (more && all.length < 2000) {
      const r = await page(all.at(-1)?.id);
      if (!r.ok) break;
      all = all.concat(r.data.items); more = r.data.items.length === 50;
    }
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [[L('วันเวลา', 'Date'), L('รายการ', 'Item'), L('หมายเหตุ', 'Note'), L('แต้ม', 'Points'), L('คงเหลือ', 'Balance')].map(q).join(',')]
      .concat(all.map((x) => [date(x.at, true), pick(x, 'label'), x.note, x.delta, x.balance].map(q).join(',')));
    const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `points-history-${new Date().toISOString().slice(0, 10)}.csv` });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast(L(`ส่งออก ${num(all.length)} รายการ`, `Exported ${num(all.length)} rows`));
    btn.disabled = false;
  };

  view.addEventListener('click', (e) => {
    if (e.target.closest('#m')) return load(items.at(-1)?.id);
    const f = e.target.closest('#flt [data-f]');
    if (f) { filter = f.dataset.f; $$('#flt button', view).forEach((b) => b.classList.toggle('on', b === f)); return paint(); }
    const c = e.target.closest('#csv'); if (c) exportCsv(c);
  });
  load();
}
