// js/views/team.js — ทีมของฉัน (คนในแผนก + สถานะออนไลน์) และค้นหาเพื่อนร่วมงานทั้งบริษัท
import { rpc } from '../core/api.js';
import { L, esc, icon, avatar, num, pick, presenceText, report, toast, empty, stEmoji, stText, layoutToggle, wireLayout, foldBtn, wireFold, $ } from '../core/ui.js';
import { go } from '../core/router.js';
import { kudosDialog } from '../core/medal.js';

const card = (m) => `<div class="list-item ${m.starred ? 'starred' : ''}" data-person="${esc(m.emp_id)}" style="cursor:pointer">${avatar(m.avatar, m.name, 44, m.presence)}
  <div class="grow"><b>${m.starred ? '<span class="team-star">★</span>' : ''}${esc(m.name)}</b>${m.nick_th ? ` <span class="muted">(${esc(m.nick_th)})</span>` : ''} ${stEmoji(m.status)}<br>
  <small class="muted">${esc(pick(m, 'pos') || '')}${m.dept_th ? ' · ' + esc(pick(m, 'dept')) : ''} · ${m.status ? esc(stText(m.status)) : presenceText(m.presence)}</small></div>
  <button class="btn sm ghost" data-kd="${esc(m.emp_id)}" data-nm="${esc(m.nick_th || m.name)}" title="${L('ชื่นชม', 'Kudos')}" aria-label="${L('ชื่นชม', 'Kudos')}">${icon('heart', 16)}</button>
  <button class="btn sm ghost star-btn ${m.starred ? 'on' : ''}" data-star="${esc(m.emp_id)}"
    title="${m.starred ? L('เอาดาวออก', 'Remove star') : L('ติดดาว — เข้าทีมคุณและปักหมุดบนสุดของแชท', 'Star — joins your team and pins to the top of chat')}"
    aria-label="${L('ติดดาว', 'Star')}">${m.starred ? '★' : '☆'}</button>
  <button class="btn sm" data-dm="${esc(m.emp_id)}">${icon('chat', 16)} ${L('แชท', 'Chat')}</button></div>`;

/** การ์ดสถิติแผนก + วันเกิด/ครบรอบเดือนนี้ + หัวหน้าในแผนก */
function statsHtml(s) {
  const cel = s.celebrate || [];
  return `<div class="ud-stats team-stats">
      <div class="ud-stat"><span class="ud-stat-ic">${icon('users', 18)}</span><b>${num(s.members)}</b><small>${L('คนในแผนก', 'People')}</small><i class="up">● ${num(s.online)} ${L('ออนไลน์', 'online')}</i></div>
      <div class="ud-stat"><span class="ud-stat-ic">${icon('coin', 18)}</span><b>${num(s.points_month)}</b><small>${L('แต้มที่ทีมได้เดือนนี้', 'Team points this month')}</small></div>
      <div class="ud-stat"><span class="ud-stat-ic">${icon('target', 18)}</span><b>${num(s.missions_month)}</b><small>${L('ภารกิจที่ทีมทำเดือนนี้', 'Team missions this month')}</small></div>
      <div class="ud-stat"><span class="ud-stat-ic">${icon('trophy', 18)}</span><b>${s.dept_rank ? '#' + s.dept_rank : '—'}</b><small>${L(`อันดับแผนก (จาก ${s.dept_count})`, `Dept. rank (of ${s.dept_count})`)}</small><i class="muted">${L('แต้มเฉลี่ยต่อคน', 'avg. per person')}</i></div></div>
    ${cel.length ? `<div class="card pad" style="margin-bottom:var(--gap)"><p class="card-title">${icon('sparkle', 14)} ${L('เดือนนี้ในทีม', 'This month in the team')}</p>
      ${cel.map((c) => `<div class="list-item" data-person="${esc(c.emp_id)}" style="cursor:pointer">${avatar(c.avatar, c.name, 38)}
        <div class="grow"><b>${esc(c.nick_th || c.name)}</b><br><small class="muted">${c.kind === 'birthday' ? '🎂 ' + L(`วันเกิด ${c.day}`, `Birthday on the ${c.day}`) : '🎉 ' + L(`ครบ ${c.years} ปีที่ SB วันที่ ${c.day}`, `${c.years} years at SB on the ${c.day}`)}</small></div>
        <button class="btn sm" data-kd="${esc(c.emp_id)}" data-nm="${esc(c.nick_th || c.name)}" data-pre="${c.kind}">${icon('heart', 16)} ${L('อวยพร', 'Send wishes')}</button></div>`).join('')}</div>` : ''}
    ${s.leads?.length ? `<div class="card pad" style="margin-bottom:var(--gap)"><p class="card-title">${icon('star', 14)} ${L('หัวหน้าในแผนก', 'Leads in the department')}</p>
      <div class="team-leads">${s.leads.map((m) => `<button class="team-lead" data-person="${esc(m.emp_id)}">${avatar(m.avatar, m.name, 52, m.presence)}
        <b class="ellipsis">${esc(m.nick_th || m.name)}</b><small class="muted ellipsis">${esc(pick(m, 'pos') || '')}</small></button>`).join('')}</div></div>` : ''}`;
}

export default async function team(view, mode) {
  view.innerHTML = `<div class="page gc3d-page" style="max-width:1020px">
    <section class="gc3d-hero p3d-hero p3d-team">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in">
        <div class="gc3d-hero-top">
          <span class="sp-live-pill"><i class="sp-live-dot"></i> 👥 SB TEAM LOUNGE 3D</span>
          <div class="row" style="gap:8px">${layoutToggle('team', 'list')}<span id="room"></span></div>
        </div>
        <h2 class="gc3d-title">${L('ทีมของฉัน & เพื่อนร่วมงาน', 'My Team & Colleagues')}</h2>
        <p class="gc3d-sub" style="margin-bottom:0">${L('ดูเพื่อนในแผนก สถานะออนไลน์ ติดดาวคนสนิท ส่งคำชื่นชม หรือทักแชทได้ทันที', 'Connect with teammates, check online presence, star favorites & send kudos')}</p>
      </div>
    </section>
    <div class="card pad gc3d-cab" style="margin-bottom:var(--gap)">
      <label class="f" style="margin:0"><span>🔍 ${L('ค้นหาเพื่อนร่วมงานทั้งบริษัท', 'Search everyone in the company')}</span>
      <input class="input" id="q" placeholder="${L('ชื่อ ชื่อเล่น รหัส หรือแผนก', 'Name, nickname, ID or department')}" autocomplete="off" ${mode === 'search' ? 'autofocus' : ''}></label>
      <div id="res"></div></div>
    <div id="stats"></div>
    <div class="card pad gc3d-cab"><p class="card-title"><span id="dept">${L('คนในแผนก', 'Department')}</span><span class="grow"></span>${foldBtn('team_dept')}</p><div id="list" class="fold-body team-cards"><div class="skel"></div></div></div></div>`;
  wireLayout(view, 'team', '#list', 'list');
  wireFold(view);
  if (mode === 'search') setTimeout(() => $('#q', view)?.focus(), 50);
  let tm;
  $('#q', view).addEventListener('input', (e) => {
    clearTimeout(tm);
    const q = e.target.value.trim();
    if (!q) { $('#res', view).innerHTML = ''; return; }
    tm = setTimeout(async () => {
      const r = await rpc('people_search', { p_q: q, p_limit: 30 });
      if (!view.isConnected) return;
      $('#res', view).innerHTML = r.ok && r.data.items.length ? r.data.items.map(card).join('') : `<p class="muted small" style="margin-top:10px">${L('ไม่พบ', 'No match')}</p>`;
    }, 250);
  });
  view.addEventListener('click', (e) => {
    const r = e.target.closest('[data-room]'); if (r) return go('chat/' + encodeURIComponent(r.dataset.room));
    const d = e.target.closest('[data-dm]'); if (d) { e.stopPropagation(); return go('chat/with/' + encodeURIComponent(d.dataset.dm)); }
    const sbt = e.target.closest('[data-star]');
    if (sbt) {   // #0147 ติด/ปลดดาวจากหน้าทีมได้เลย ไม่ต้องเข้าโปรไฟล์
      e.stopPropagation(); e.preventDefault();
      sbt.disabled = true;
      rpc('star_toggle', { p_emp: sbt.dataset.star }).then((r) => {
        sbt.disabled = false;
        if (!report(r)) return;
        toast(r.data.starred ? L('ติดดาวแล้ว · อยู่ในทีมคุณและบนสุดของแชท', 'Starred · in your team and top of chat')
                             : L('เอาดาวออกแล้ว', 'Star removed'), 'ok');
        team(view, mode);     // โหลดใหม่ให้กลุ่มจัดเรียงถูก
      });
      return;
    }
    const k = e.target.closest('[data-kd]');
    if (k) {
      e.stopPropagation(); e.preventDefault();
      const pre = k.dataset.pre === 'birthday' ? L('สุขสันต์วันเกิดนะ 🎂', 'Happy birthday 🎂') : k.dataset.pre === 'anniversary' ? L('ยินดีด้วยครบรอบงาน 🎉', 'Happy work anniversary 🎉') : '';
      kudosDialog({ emp_id: k.dataset.kd, name: k.dataset.nm }, pre);
    }
  }, true);
  rpc('my_team_stats').then((s) => { if (s.ok && s.data.dept && view.isConnected) $('#stats', view).innerHTML = statsHtml(s.data); });
  const t = await rpc('my_team');
  if (!report(t) || !view.isConnected) return;
  $('#dept', view).textContent = `${L('คนในแผนก', 'Department')} ${pick(t.data, 'dept') || ''} · ${t.data.members.length} ${L('คน', 'people')}`;
  if (t.data.room) $('#room', view).innerHTML = `<button class="btn primary" data-room="${esc(t.data.room)}">${icon('chat', 18)} ${L('แชทกลุ่มทีม', 'Team chat')}</button>`;
  const others = t.data.members.filter((m) => !m.me);
  const star = others.filter((m) => m.starred), rest = others.filter((m) => !m.starred);
  // #0147 คนที่ติดดาวไว้แยกกลุ่มบนสุด ไม่ว่าอยู่แผนกไหน
  $('#list', view).innerHTML = others.length
    ? (star.length ? `<p class="card-title">★ ${L(`ติดดาวไว้ ${star.length} คน`, `${star.length} starred`)}</p>${star.map(card).join('')}
         ${rest.length ? `<p class="card-title">${L('คนในแผนกเดียวกัน', 'My department')}</p>` : ''}` : '') + rest.map(card).join('')
    : empty(L('ยังไม่มีเพื่อนในแผนกเดียวกัน (แผนกมาจาก Sheet)', 'No teammates yet'), 'users');
}
