// js/views/hr.js — สิทธิ์วันลา · สวัสดิการ · ขอหนังสือรับรอง (ดูอย่างเดียว · HR/แอดมินเป็นคนตั้ง)
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, pick, report, empty, comingSoon, $, $$ } from '../core/ui.js';

const tenure = (d) => d == null ? '' : d >= 365 ? L(`${Math.floor(d / 365)} ปี ${Math.floor((d % 365) / 30)} เดือน`, `${Math.floor(d / 365)}y ${Math.floor((d % 365) / 30)}m`) : L(`${Math.floor(d / 30)} เดือน ${d % 30} วัน`, `${Math.floor(d / 30)}m ${d % 30}d`);
const cond = (p) => p.min_tenure_days ? L(`ทำงานครบ ${p.min_tenure_days >= 365 && p.min_tenure_days % 365 === 0 ? (p.min_tenure_days / 365) + ' ปี' : p.min_tenure_days >= 30 && p.min_tenure_days % 30 === 0 ? (p.min_tenure_days / 30) + ' เดือน' : p.min_tenure_days + ' วัน'}`,
  `After ${p.min_tenure_days} days of service`) : L('ได้ตั้งแต่วันแรก', 'From day one');
const badge = (p) => p.eligible === true ? `<span class="tag ok">${icon('check', 12)} ${L('คุณมีสิทธิ์แล้ว', 'You are eligible')}</span>`
  : p.eligible === false ? `<span class="tag warn">${L(`อีก ${num(p.days_left)} วัน`, `${num(p.days_left)} days to go`)}</span>` : '';

export default async function hr(view, tab0) {
  let tab = ['welfare', 'cert'].includes(tab0) ? tab0 : 'leave';
  view.innerHTML = `<div class="page gc3d-page" style="max-width:960px">
    <section class="gc3d-hero p3d-hero p3d-hr">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in">
        <div class="gc3d-hero-top">
          <span class="sp-live-pill"><i class="sp-live-dot"></i> 💼 SB HR & BENEFITS 3D</span>
          <span id="ten" class="gc3d-bal" style="font-size:.78rem"></span>
        </div>
        <h2 class="gc3d-title">${L('สิทธิ์วันลา & สวัสดิการ', 'Leave & Employee Benefits')}</h2>
        <p class="gc3d-sub" style="margin-bottom:0">${L('ตรวจสอบสิทธิ์วันลา สวัสดิการตามอายุงาน และขอหนังสือรับรองการทำงานได้ในที่เดียว', 'Check your leave entitlements, tenure benefits & employment letter requests')}</p>
      </div>
    </section>
    <div class="tabs" id="tabs"><button data-t="leave">${L('สิทธิ์วันลา', 'Leave')}</button><button data-t="welfare">${L('สวัสดิการ', 'Benefits')}</button><button data-t="cert">${L('ขอหนังสือรับรอง', 'Employment letter')}</button></div>
    <div id="body"><div class="skel" style="height:200px"></div></div></div>`;
  const r = await rpc('hr_info');
  if (!report(r) || !view.isConnected) return;
  const d = r.data;
  if (d.tenure_days != null) $('#ten', view).innerHTML = `${L('อายุงานของคุณ', 'Your service')}: <b>${esc(tenure(d.tenure_days))}</b>${d.start_date ? ` · ${L('เริ่มงาน', 'since')} ${date(d.start_date)}` : ''}`;
  const paint = () => {
    $$('#tabs button', view).forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    const note = d.note ? `<p class="muted small" style="margin:12px 4px;white-space:pre-line">${icon('info', 13)} ${esc(d.note)}</p>` : '';
    if (tab === 'cert') {
      $('#body', view).innerHTML = `<div class="card pad hr-cert">${icon('archive', 40)}<h3>${L('ขอหนังสือรับรองการทำงาน / เงินเดือน', 'Request an employment / salary letter')}</h3>
        ${d.cert_request_url ? `<p class="muted">${L('กรอกแบบฟอร์มแล้ว HR จะติดต่อกลับเมื่อเอกสารพร้อม', 'Fill in the form and HR will contact you when it is ready')}</p>
          <a class="btn primary" href="${esc(d.cert_request_url)}" target="_blank" rel="noopener">${icon('link', 16)} ${L('เปิดแบบฟอร์มขอหนังสือรับรอง', 'Open the request form')}</a>`
          : `<p class="muted">${L('ระบบขอหนังสือรับรองออนไลน์ — เร็วๆ นี้ ตอนนี้ติดต่อฝ่ายบุคคลโดยตรง', 'Online requests are coming soon — please contact HR directly for now')}</p><span class="tag">${L('เร็วๆ นี้', 'Coming soon')}</span>`}</div>`;
      return;
    }
    const rows = d.items.filter((p) => p.kind === tab);
    if (!rows.length) { $('#body', view).innerHTML = `<div class="card">${empty(L('HR ยังไม่ได้ใส่ข้อมูลส่วนนี้', 'HR has not added this yet'), tab === 'leave' ? 'calendar' : 'gift')}</div>`; return; }
    $('#body', view).innerHTML = tab === 'leave'
      ? `<div class="card pad"><div class="table-wrap"><table class="t hr-t"><thead><tr><th>${L('ประเภทการลา', 'Leave type')}</th><th>${L('สิทธิ์', 'Entitlement')}</th><th>${L('เงื่อนไข', 'Condition')}</th><th></th></tr></thead><tbody>
          ${rows.map((p) => `<tr><td><b>${esc(pick(p, 'title'))}</b>${pick(p, 'detail') ? `<br><small class="muted" style="white-space:pre-line">${esc(pick(p, 'detail'))}</small>` : ''}</td>
            <td><b class="hr-amt">${esc(p.amount || '-')}</b></td><td class="small">${esc(cond(p))}</td><td>${badge(p)}</td></tr>`).join('')}</tbody></table></div></div>${note}`
      : `<div class="hr-grid">${rows.map((p) => `<div class="card pad hr-card"><div class="row" style="gap:8px"><span class="av brand-ic" style="--s:40px">${icon('gift', 20)}</span><b class="grow">${esc(pick(p, 'title'))}</b></div>
          ${p.amount ? `<p class="hr-amt" style="margin:10px 0 4px">${esc(p.amount)}</p>` : ''}${pick(p, 'detail') ? `<p class="muted small" style="white-space:pre-line;margin:4px 0">${esc(pick(p, 'detail'))}</p>` : ''}
          <div class="row wrap" style="gap:6px;margin-top:8px"><small class="muted grow">${esc(cond(p))}</small>${badge(p)}</div></div>`).join('')}</div>${note}`;
  };
  view.addEventListener('click', (e) => { const t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; paint(); } });
  paint();
}
