// js/views/directory.js — สมุดรายชื่อ (ค้นหา/กรองแผนก) + ผังองค์กร (หัวหน้าเรียงตามระดับตำแหน่ง) · ไม่แสดงเบอร์/อีเมล
import { rpc } from '../core/api.js';
import { L, esc, icon, num, avatar, pick, presenceText, report, empty, stEmoji, $, $$ } from '../core/ui.js';

const dn = (d) => L(d.name_th, d.name_en || d.name_th);
const person = (m, size = 40) => `<div class="list-item" data-person="${esc(m.emp_id)}" style="cursor:pointer">${avatar(m.avatar, m.name, size, m.presence)}
  <div class="grow"><b>${esc(m.name)}</b>${m.nick_th ? ` <span class="muted">(${esc(L(m.nick_th, m.nick_en || m.nick_th))})</span>` : ''} ${stEmoji(m.status)}<br><small class="muted">${esc(pick(m, 'pos') || '')}${m.dept ? ' · ' + esc(m.dept) : ''}</small>
    ${m.phone || m.email ? `<br><small class="dir-contact">${m.phone ? `<a href="tel:${esc(m.phone.replace(/[^\d+]/g, ''))}">${icon('chat', 12)} ${esc(m.phone)}</a>` : ''}${m.email ? ` <a href="mailto:${esc(m.email)}">${icon('send', 12)} ${esc(m.email)}</a>` : ''}</small>` : ''}</div>
  <button class="btn sm ghost" data-dm="${esc(m.emp_id)}" aria-label="${L('แชท', 'Chat')}">${icon('chat', 16)}</button></div>`;

export default async function directory(view, mode) {
  let tab = mode === 'org' ? 'org' : 'list', dept = '', open = new Set();
  view.innerHTML = `<div class="page gc3d-page" style="max-width:1040px">
    <section class="gc3d-hero p3d-hero p3d-team">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in">
        <div class="gc3d-hero-top">
          <span class="sp-live-pill"><i class="sp-live-dot"></i> 🏢 SB DIRECTORY & ORG 3D</span>
          <span class="gc3d-bal" id="tot">…</span>
        </div>
        <h2 class="gc3d-title">${L('สมุดรายชื่อ & ผังองค์กร', 'Directory & Org Chart')}</h2>
        <p class="gc3d-sub" style="margin-bottom:0">${L('ค้นหาเพื่อนร่วมงานตามชื่อ ตำแหน่ง หรือแผนก และดูผังโครงสร้างทีมทั้งหมดของ SB Interlab', 'Find colleagues by name, title or department and browse the org chart')}</p>
      </div>
    </section>
    <div class="tabs" id="tabs"><button data-t="list">${L('รายชื่อ', 'People')}</button><button data-t="org">${L('ผังองค์กร', 'Org chart')}</button></div>
    <div class="row wrap" style="gap:8px;margin-bottom:12px"><input class="input grow" id="q" placeholder="🔍 ${L('ค้นหาชื่อ ชื่อเล่น ตำแหน่ง รหัส', 'Search name, nickname, position, ID')}" autocomplete="off" style="min-width:200px">
      <select class="input" id="dept" style="width:auto;min-width:180px"><option value="">${L('ทุกแผนก', 'All departments')}</option></select></div>
    <div id="body"><div class="skel" style="height:240px"></div></div></div>`;
  const r = await rpc('directory');
  if (!report(r) || !view.isConnected) return;
  const depts = r.data.depts;
  const all = depts.flatMap((d) => d.members.map((m) => ({ ...m, dept: dn(d), dept_id: String(d.id) })));
  $('#tot', view).textContent = L(`${num(all.length)} คน · ${depts.length} แผนก`, `${num(all.length)} people · ${depts.length} departments`);
  $('#dept', view).innerHTML += depts.map((d) => `<option value="${d.id}">${esc(dn(d))} (${d.members.length})</option>`).join('');

  const paint = () => {
    $$('#tabs button', view).forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    const q = $('#q', view).value.trim().toLowerCase();
    const hit = (m) => !q || `${m.name} ${m.nick_th || ''} ${m.nick_en || ''} ${m.pos_th || ''} ${m.pos_en || ''} ${m.emp_id} ${m.dept}`.toLowerCase().includes(q);
    if (tab === 'list') {
      const rows = all.filter((m) => (!dept || m.dept_id === dept) && hit(m)).sort((a, b) => a.name.localeCompare(b.name, 'th'));
      $('#body', view).innerHTML = `<div class="card pad">${rows.length ? rows.slice(0, 300).map((m) => person(m)).join('')
        + (rows.length > 300 ? `<p class="muted small t-center">${L(`แสดง 300 จาก ${num(rows.length)} คน — พิมพ์ค้นหาให้แคบลง`, `Showing 300 of ${num(rows.length)} — refine your search`)}</p>` : '')
        : empty(L('ไม่พบ', 'No match'), 'users')}</div>`;
      return;
    }
    // ผังองค์กร: การ์ดต่อแผนก · หัวหน้า (ระดับ ≥5) อยู่บน · สมาชิกพับไว้
    const ds = depts.filter((d) => (!dept || String(d.id) === dept) && (!q || d.members.some((m) => hit({ ...m, dept: dn(d) }))));
    $('#body', view).innerHTML = ds.length ? `<div class="org-grid">${ds.map((d) => {
      const leads = d.members.filter((m) => m.level >= 5), rest = d.members.filter((m) => m.level < 5);
      const isOpen = open.has(String(d.id)) || !!q || !!dept;
      return `<section class="card pad org-dept"><div class="row"><p class="card-title grow" style="margin:0">${esc(dn(d))}</p><span class="tag">${d.members.length} ${L('คน', 'people')}</span></div>
        ${leads.length ? `<div class="org-leads">${leads.map((m) => `<button class="org-lead" data-person="${esc(m.emp_id)}">${avatar(m.avatar, m.name, 54, m.presence)}<b class="ellipsis">${esc(m.nick_th || m.name)} ${stEmoji(m.status)}</b><small class="muted ellipsis">${esc(pick(m, 'pos') || '')}</small></button>`).join('')}</div>`
          : `<p class="muted small">${L('ยังไม่ระบุหัวหน้า (ดูจากชื่อตำแหน่งใน Sheet)', 'No lead identified (based on position titles)')}</p>`}
        ${rest.length ? `<div class="org-line"></div>${isOpen ? `<div class="org-members">${rest.filter((m) => hit({ ...m, dept: dn(d) })).map((m) => `<span class="org-m" data-person="${esc(m.emp_id)}" title="${esc(m.name)} · ${esc(pick(m, 'pos') || '')}">${avatar(m.avatar, m.name, 34, m.presence)}<small class="ellipsis">${esc(m.nick_th || m.name.split(' ')[0])}</small></span>`).join('')}</div>`
          : `<button class="btn sm ghost block" data-open="${d.id}">${L(`ดูสมาชิก ${rest.length} คน`, `Show ${rest.length} members`)} ${icon('down', 14)}</button>`}` : ''}</section>`;
    }).join('')}</div>` : `<div class="card">${empty(L('ไม่พบ', 'No match'), 'users')}</div>`;
  };
  view.addEventListener('input', (e) => { if (e.target.id === 'q') paint(); });
  view.addEventListener('change', (e) => { if (e.target.id === 'dept') { dept = e.target.value; paint(); } });
  view.addEventListener('click', (e) => {
    const t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; return paint(); }
    const o = e.target.closest('[data-open]'); if (o) { open.add(o.dataset.open); return paint(); }
    const d = e.target.closest('[data-dm]'); if (d) { e.stopPropagation(); location.hash = '#/chat/with/' + encodeURIComponent(d.dataset.dm); }
  }, true);
  paint();
}
