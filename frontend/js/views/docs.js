// js/views/docs.js — เอกสารบริษัท: ค้นหา · หมวด · เปิดลิงก์ (ระบบนับการเปิด) · เอกสารเฉพาะแผนก
import { rpc } from '../core/api.js';
import { L, esc, icon, date, pick, report, empty, $, $$ } from '../core/ui.js';

export default async function docs(view) {
  view.innerHTML = `<div class="page gc3d-page" style="max-width:960px">
    <section class="gc3d-hero p3d-hero p3d-docs">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in">
        <div class="gc3d-hero-top"><span class="sp-live-pill"><i class="sp-live-dot"></i> 📚 SB KNOWLEDGE HUB 3D</span></div>
        <h2 class="gc3d-title">${L('เอกสารและคู่มือบริษัท', 'Company Documents & Guides')}</h2>
        <p class="gc3d-sub" style="margin-bottom:0">${L('รวมคู่มือการทำงาน ระเบียบ ประกาศ และเอกสารเฉพาะแผนก ค้นหาและเปิดอ่านได้ทันที', 'Company handbooks, SOPs, announcements & team resources in one place')}</p>
      </div>
    </section>
    <div class="card pad gc3d-cab" style="margin-bottom:var(--gap)"><input class="input" id="q" placeholder="🔍 ${L('ค้นหาเอกสาร…', 'Search documents…')}" autocomplete="off">
      <div class="chips-row" id="cats" style="margin-top:10px"></div></div>
    <div id="list"><div class="skel" style="height:200px"></div></div></div>`;
  const r = await rpc('documents');
  if (!report(r) || !view.isConnected) return;
  const items = r.data.items;
  const cats = [...new Set(items.map((d) => d.category))];
  let cat = '';
  const paint = () => {
    const q = $('#q', view).value.trim().toLowerCase();
    $('#cats', view).innerHTML = cats.length > 1 ? [`<button class="chip ${cat ? '' : 'on'}" data-c="">${L('ทุกหมวด', 'All')}</button>`].concat(cats.map((c) => `<button class="chip ${cat === c ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`)).join('') : '';
    const rows = items.filter((d) => (!cat || d.category === cat) && (!q || `${d.title} ${d.title_en || ''} ${d.detail || ''} ${d.category}`.toLowerCase().includes(q)));
    if (!rows.length) { $('#list', view).innerHTML = `<div class="card">${empty(items.length ? L('ไม่พบเอกสาร', 'No matching documents') : L('ยังไม่มีเอกสาร', 'No documents yet'), 'archive')}</div>`; return; }
    const groups = {}; rows.forEach((d) => (groups[d.category] = groups[d.category] || []).push(d));
    $('#list', view).innerHTML = Object.entries(groups).map(([c, ds]) => `<p class="card-title" style="margin:14px 4px 8px">${esc(c)}</p><div class="card" style="padding:6px">
      ${ds.map((d) => `<button class="dd-link doc-row" data-doc="${d.id}"><span class="av brand-ic" style="--s:38px">${icon(d.pinned ? 'pin' : 'archive', 18)}</span>
        <span class="grow" style="text-align:left"><b>${esc(pick(d, 'title'))}</b>${d.team ? ` <span class="tag ok">${L('ทีม', 'Team')}</span>` : ''}${d.opened ? '' : ` <span class="tag warn">${L('ยังไม่เปิด', 'New')}</span>`}
          ${d.detail ? `<small class="muted" style="display:block">${esc(d.detail)}</small>` : ''}<small class="muted" style="display:block">${L('อัปเดต', 'Updated')} ${date(d.updated_at)}</small></span>${icon('link', 16)}</button>`).join('')}</div>`).join('');
  };
  view.addEventListener('input', (e) => { if (e.target.id === 'q') paint(); });
  view.addEventListener('click', async (e) => {
    const c = e.target.closest('[data-c]'); if (c) { cat = c.dataset.c; return paint(); }
    const d = e.target.closest('[data-doc]'); if (!d) return;
    // เปิดแท็บไว้ก่อน (กันเบราว์เซอร์บล็อก popup) แล้วค่อยใส่ลิงก์
    const w = window.open('about:blank', '_blank');
    const o = await rpc('doc_open', { p_id: Number(d.dataset.doc) });
    if (!report(o)) { w?.close(); return; }
    if (w) { w.opener = null; w.location.href = o.data.url; } else location.href = o.data.url;
    const it = items.find((x) => x.id === Number(d.dataset.doc)); if (it && !it.opened) { it.opened = true; paint(); }
  });
  paint();
}
