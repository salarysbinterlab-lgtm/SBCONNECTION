// js/views/onboarding.js — เริ่มงานกับเรา: เช็กลิสต์พนักงานใหม่ (HR กำหนด) · กดทำแล้ว (บางขั้นได้แต้ม)
import { rpc } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { L, esc, icon, num, pick, report, empty, $ } from '../core/ui.js';
import { go } from '../core/router.js';

export default async function onboarding(view) {
  view.innerHTML = `<div class="page gc3d-page" style="max-width:860px">
    <section class="gc3d-hero p3d-hero p3d-hr">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in">
        <div class="gc3d-hero-top"><span class="sp-live-pill"><i class="sp-live-dot"></i> 🚀 SB ONBOARDING 3D</span></div>
        <h2 class="gc3d-title">${L('เริ่มงานกับ SB Interlab', 'Welcome to SB Interlab')}</h2>
        <p class="gc3d-sub" style="margin-bottom:0">${L('เช็กลิสต์เริ่มต้นสำหรับสมาชิกใหม่ ทำครบรับแต้มต้อนรับทันที!', 'New-joiner checklist — complete steps to earn welcome points!')}</p>
      </div>
    </section>
    <div id="body"><div class="skel" style="height:240px"></div></div></div>`;
  const load = async () => {
    const r = await rpc('onboarding'); if (!report(r) || !view.isConnected) return;
    const d = r.data, pct = d.total ? Math.round((100 * d.done) / d.total) : 0;
    $('#body', view).innerHTML = d.total ? `<div class="card pad">
        <p style="margin-top:0">${L(`ยินดีต้อนรับ ${S.me.nick_th || S.me.first_th || ''}! ทำตามขั้นตอนนี้เพื่อรู้จักบริษัทและแอปให้เร็วที่สุด`, `Welcome! Follow these steps to get to know the company and the app`)}</p>
        <div class="row"><div class="progress big grow"><i style="width:${pct}%"></i></div><b>${d.done}/${d.total}</b></div>
        ${d.done === d.total ? `<p class="ack-box done">${icon('check', 18)} <b>${L('ครบทุกขั้นตอนแล้ว เยี่ยมมาก!', 'All done — great job!')}</b></p>` : ''}</div>
      <div class="card" style="padding:6px;margin-top:var(--gap)">${d.steps.map((s, i) => `<div class="ob-step ${s.done ? 'done' : ''}">
        <span class="ob-n">${s.done ? icon('check', 16) : i + 1}</span>
        <div class="grow"><b>${esc(pick(s, 'title'))}</b>${s.points ? ` <span class="tag accent">+${num(s.points)}</span>` : ''}${pick(s, 'detail') ? `<br><small class="muted" style="white-space:pre-line">${esc(pick(s, 'detail'))}</small>` : ''}
          ${s.url ? `<br><a class="small" href="${esc(s.url)}" ${s.url.startsWith('#') ? '' : 'target="_blank" rel="noopener"'} data-open="${s.id}">${icon('link', 13)} ${s.url.startsWith('#') ? L('เปิดหน้า', 'Open page') : L('เปิดลิงก์', 'Open link')}</a>` : ''}</div>
        ${s.done ? `<span class="muted small">${L('ทำแล้ว', 'Done')}</span>` : `<button class="btn sm" data-done="${s.id}">${L('ทำแล้ว', 'Mark done')}</button>`}</div>`).join('')}</div>`
      : `<div class="card">${empty(L('HR ยังไม่ได้ตั้งขั้นตอนเริ่มงาน', 'No onboarding steps yet'), 'star')}</div>`;
  };
  view.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-done]'); if (!b) return;
    b.disabled = true;
    const r = await rpc('onboarding_done', { p_step_id: Number(b.dataset.done) });
    if (!report(r, r.ok && r.data.points ? L(`+${r.data.points} แต้ม`, `+${r.data.points} pts`) : L('เยี่ยม!', 'Nice!'))) { b.disabled = false; return; }
    if (r.data.balance != null) { S.balance = r.data.balance; emit('balance'); }
    load();
  });
  load();
}
