// js/admin/userdetail.js — หน้าสรุปพนักงานรายคน (การ์ด + กราฟ 4 แบบ + จัดการบัญชี)
import { rpc, requestId } from '../core/api.js';
import { can, S } from '../core/state.js';
import { L, esc, icon, avatar, num, ago, date, report, modal, confirmBox, toast, $ } from '../core/ui.js';
import { pointsChart, donut, missionBars, dayStrip, wireCharts } from './charts.js';

const ROLES = [['user', 'พนักงาน / Employee'], ['manager', 'หัวหน้า / Manager'], ['exec', 'ผู้บริหาร / Executive'],
  ['hr', 'ฝ่ายบุคคล / HR'], ['admin', 'แอดมิน / Admin'], ['admin_it', 'IT Admin'], ['dev', 'Dev / Owner']];
const TIER_NAMES = ['', 'ทดลองงาน', 'จูเนียร์', 'มิดเลเวล', 'ซีเนียร์', 'ลีด', 'ผู้จัดการ', 'ผู้อำนวยการ/กรรมการ', 'รองประธาน', 'C-Level', 'Exclusive', 'ประธาน/CEO'];
const PRESENCE = { online: ['ออนไลน์', '#16a34a'], away: ['ไม่อยู่ชั่วคราว', '#f59e0b'], offline: ['ออฟไลน์', '#94a3b8'] };

export default async function userDetail(view, empId) {
  if (!empId) { location.hash = '#/users'; return; }
  view.innerHTML = `<a class="back-link" href="#/users">${icon('left', 18)} ${L('กลับรายชื่อ', 'Back to list')}</a>
    <div class="card pad"><div class="skel" style="height:120px"></div></div>`;
  const r = await rpc('adm_user_detail', { p_emp_id: empId });
  if (!report(r) || !view.isConnected) return;
  render(view, r.data, empId);
  wireCharts();
}

function statCard(ic, label, value, sub) {
  return `<div class="ud-stat"><span class="ud-stat-ic">${icon(ic, 18)}</span>
    <b>${value}</b><small>${esc(label)}</small>${sub ? `<i class="muted">${esc(sub)}</i>` : ''}</div>`;
}
function chartCard(title, ic, body) {
  return `<div class="card pad ud-chart"><p class="card-title">${icon(ic, 14)} ${esc(title)}</p>${body}</div>`;
}

function render(view, d, empId) {
  const p = d.profile, s = d.stats, sens = d.can_sensitive;
  // แอดมินแก้ได้ทุกบัญชี ยกเว้นบัญชี dev (เฉพาะ dev) · ปิดบัญชีตัวเองไม่ได้
  const isDev = S.me?.role === 'dev', self = S.me?.emp_id === p.emp_id;
  const mng = can('users.manage') && (p.role !== 'dev' || isDev), active = p.status === 'active';
  const [pTxt, pClr] = PRESENCE[p.presence] || PRESENCE.offline;
  view.innerHTML = `
    <a class="back-link" href="#/users">${icon('left', 18)} ${L('กลับรายชื่อ', 'Back to list')}</a>

    <div class="card pad ud-head">
      <div class="ud-head-main">${avatar(p.avatar, p.name, 72, p.presence)}
        <div><h2>${esc(p.name)} ${p.nick_th ? `<small class="muted">(${esc(p.nick_th)})</small>` : ''}</h2>
          <p class="muted">${esc(p.emp_id)} · ${esc(p.dept_th || '-')}${p.pos_th ? ' · ' + esc(p.pos_th) : ''}</p>
          <p class="small"><span class="tag accent">${esc(p.role)}</span>
            <span class="tag" style="background:color-mix(in srgb,${pClr} 16%,transparent);color:${pClr}">● ${pTxt}</span>
            ${p.locked ? `<span class="tag bad">${L('ล็อก', 'Locked')}</span>` : ''}
            ${p.status !== 'active' ? `<span class="tag warn">${L('พ้นสภาพ', 'Inactive')}</span>` : ''}</p></div>
      </div>
      <div class="ud-head-side">
        <small class="muted">${L('เข้าใช้ล่าสุด', 'Last active')}</small>
        <b>${p.last_seen ? ago(p.last_seen) : (p.last_login ? ago(p.last_login) : L('ไม่เคย', 'Never'))}</b>
        <small class="muted">${L('อีเมล', 'Email')}: ${esc(p.email || '-')}</small>
        <small class="muted">${L('เริ่มงาน', 'Joined')}: ${p.start_date ? date(p.start_date) : '-'}</small>
      </div>
    </div>

    <div class="ud-stats">
      ${statCard('coin', L('แต้มคงเหลือ', 'Balance'), num(s.balance))}
      ${statCard('star', L('แต้มสะสมรวม', 'Earned total'), num(s.earned_total))}
      ${statCard('flame', L('เข้าติดกัน', 'Streak'), s.streak + ' ' + L('วัน', 'd'))}
      ${statCard('calendar', L('เข้าแอป 30 วัน', 'Active 30d'), s.visits_30 + ' ' + L('วัน', 'd'))}
      ${statCard('target', L('ภารกิจผ่าน', 'Missions'), num(s.missions_ok))}
      ${statCard('gift', L('แลกรางวัล', 'Redeems'), num(s.redeems))}
      ${statCard('heart', L('คำชื่นชมที่ได้รับ', 'Kudos'), num(s.kudos_in))}
      ${statCard('trophy', L('เหรียญ', 'Medals'), num(s.medals))}
    </div>

    <div class="ud-charts">
      ${chartCard(L('แต้มได้/ใช้ 12 สัปดาห์', 'Points 12 weeks'), 'star', pointsChart(d.points_weeks))}
      ${chartCard(L('กิจกรรมแยกประเภท (90 วัน)', 'Activity (90d)'), 'grid', donut(d.activity))}
      ${chartCard(L('ภารกิจ', 'Missions'), 'target', missionBars(d.missions))}
      ${chartCard(L('เข้าใช้แอป 30 วันล่าสุด', 'App use (30d)'), 'calendar', dayStrip(d.days_30))}
    </div>

    <div class="ud-grid2">
      <div class="card pad">
        <p class="card-title">${icon('history', 14)} ${L('กิจกรรมล่าสุด', 'Recent activity')}</p>
        ${d.recent.length ? `<div class="ud-timeline">${d.recent.map((x) => `<div class="ud-ev">
          <span class="ud-ev-dot"></span>
          <div><b>${esc(lang_lbl(x))}</b>${x.points ? ` <span class="tag ${x.points > 0 ? 'ok' : 'bad'}">${x.points > 0 ? '+' : ''}${x.points}</span>` : ''}
            <br><small class="muted">${date(x.at, true)}${x.ref ? ' · ' + esc(x.ref) : ''}</small></div></div>`).join('')}</div>`
          : `<div class="ch-empty">${L('ยังไม่มีกิจกรรม', 'No activity yet')}</div>`}
      </div>

      <div class="card pad">
        <p class="card-title">${icon('cog', 14)} ${L('จัดการบัญชี', 'Manage account')}</p>
        <div class="ud-actions">
          <button class="btn" data-a="card">${icon('user', 16)} ${L('ดูบัตรพนักงาน', 'Employee card')}</button>
          ${mng ? `
          <button class="btn" data-a="edit">${icon('edit', 16)} ${L('แก้ไขข้อมูล', 'Edit details')}</button>
          ${active ? `<button class="btn" data-a="temp">${icon('lock', 16)} ${L('ออกรหัสชั่วคราว', 'Issue temp password')}</button>` : ''}
          ${self ? '' : `<button class="btn ${active ? 'danger' : ''}" data-a="status">${icon(active ? 'ban' : 'check', 16)} ${active ? L('ตั้งเป็นพ้นสภาพ', 'Set inactive') : L('เปิดใช้งานอีกครั้ง', 'Reactivate')}</button>`}
          ${can('users.role') ? `<div class="ud-act-row"><select class="input" id="role">${ROLES.map(([v, t]) => `<option value="${v}" ${p.role === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
            <button class="btn" data-a="role">${L('เปลี่ยน Role', 'Set role')}</button></div>` : ''}
          ${can('users.sensitive') ? `<div class="ud-act-row"><select class="input" id="frame"><option>${L('กำลังโหลด…', 'Loading…')}</option></select>
            <button class="btn" data-a="frame">${L('ตั้งกรอบ', 'Set frame')}</button></div>` : ''}` : ''}
          ${can('points.adjust') ? `<div class="ud-act-row"><input class="input" type="number" id="pd" placeholder="+10 / -5" style="width:96px">
            <input class="input" id="pn" placeholder="${L('เหตุผล', 'Reason')}"><button class="btn" data-a="pts">${L('ปรับแต้ม', 'Adjust')}</button></div>` : ''}
          ${sens ? `<hr class="ud-hr"><p class="muted small">${icon('shield', 13)} ${L('เฉพาะ Dev (การกระทำที่กระทบตัวบุคคล)', 'Dev only — sensitive')}</p>
          ${p.avatar ? `<button class="btn danger" data-a="avatar">${icon('image', 16)} ${L('ลบรูปโปรไฟล์', 'Remove profile photo')}</button>` : ''}
          <button class="btn ${p.locked ? '' : 'danger'}" data-a="lock">${icon(p.locked ? 'unlock' : 'ban', 16)} ${p.locked ? L('ปลดล็อกบัญชี', 'Unlock account') : L('ล็อก/แบนบัญชี', 'Lock / ban account')}</button>`
          : (can('users.manage') ? `<p class="muted small">${icon('info', 13)} ${p.role === 'dev'
            ? L('บัญชี Dev แก้ได้เฉพาะ Dev', 'Only Dev can change the Dev account')
            : L('ตั้งกรอบ ล็อก/แบนบัญชี ลบรูป และปรับแต้ม ทำได้เฉพาะ Dev', 'Frames, lock/ban, photo removal and point adjustments are Dev only')}</p>` : '')}
        </div>
      </div>
    </div>`;

  // onclick (ไม่ใช่ addEventListener) — โหลดหน้าใหม่หลังบันทึกจะไม่ซ้อน handler
  view.onclick = async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    const reload = () => userDetail(view, empId);
    if (a === 'card') {
      const [{ idCardHtml, wireIdCards }, pr] = await Promise.all([import('../core/idcard.js'), rpc('profile', { p_emp: empId })]);
      if (!report(pr)) return;
      return modal({ title: L('บัตรพนักงาน', 'Employee card'), body: idCardHtml(pr.data), onOpen: (m) => wireIdCards(m) });
    }
    if (a === 'edit') {
      const { openEmpForm } = await import('./empform.js');
      if (await openEmpForm(empId)) reload();
      return;
    }
    if (a === 'status') {
      if (active && !(await confirmBox(L('ตั้งเป็นพ้นสภาพ?', 'Set as inactive?'),
        p.name + L(' จะออกจากระบบทุกเครื่องและเข้าไม่ได้ · ข้อมูลและแต้มยังอยู่ครบ เปิดกลับได้', ' will be signed out and blocked. Data and points are kept; you can reactivate later.'),
        L('พ้นสภาพ', 'Set inactive'), 'danger'))) return;
      if (report(await rpc('adm_emp_status', { p_emp_id: empId, p_active: !active }), active ? L('ตั้งเป็นพ้นสภาพแล้ว', 'Set inactive') : L('เปิดใช้งานแล้ว', 'Reactivated'))) reload();
      return;
    }
    if (a === 'temp') {
      if (!(await confirmBox(L('ออกรหัสชั่วคราว?', 'Issue temporary password?'), L('ผู้ใช้จะถูกออกจากระบบทุกเครื่อง', 'User will be signed out everywhere')))) return;
      const r = await rpc('adm_user_issue_temp', { p_emp_id: empId }); if (!report(r)) return;
      modal({ title: L('รหัสชั่วคราว', 'Temporary password'),
        body: `<p>${L('แจ้งรหัสนี้ให้พนักงานโดยตรง (แสดงครั้งเดียว)', 'Give this to the employee directly (shown once)')}</p>
          <div class="card pad" style="font-size:1.6rem;font-weight:800;letter-spacing:.08em;text-align:center;user-select:all">${esc(r.data.temp_password)}</div>
          <p class="muted small" style="margin-top:10px">${L(`ใช้ได้ ${r.data.hours} ชั่วโมง · พนักงานต้องตั้งรหัสใหม่ทันทีที่เข้า · ทุกเครื่องที่ค้างอยู่ถูกออกจากระบบแล้ว`, `Valid for ${r.data.hours} hours · the employee must set a new password on sign-in · all existing sessions were signed out`)}</p>`,
        actions: [{ label: L('คัดลอก', 'Copy'), run: async () => { await navigator.clipboard?.writeText(r.data.temp_password); toast(L('คัดลอกแล้ว', 'Copied')); return false; } }, { label: L('ปิด', 'Close'), kind: 'primary' }] });
    }
    if (a === 'role') {
      if (report(await rpc('adm_user_set_role', { p_emp_id: empId, p_role: $('#role', view).value }), L('เปลี่ยน role แล้ว', 'Role updated'))) reload();
    }
    if (a === 'frame') {
      const v = $('#frame', view).value;
      if (report(await rpc('adm_user_set_frame', { p_emp_id: empId, p_tier: v === 'auto' ? null : Number(v) }), L('ตั้งกรอบแล้ว', 'Frame set'))) loadFrame(view, empId);
    }
    if (a === 'pts') {
      const dv = Number($('#pd', view).value), n = $('#pn', view).value.trim();
      if (!dv || !n) return toast(L('ใส่จำนวนและเหตุผล', 'Enter amount and reason'), 'bad');
      if (report(await rpc('adm_points_adjust', { p_emp_id: empId, p_delta: dv, p_note: n, p_request_id: requestId() }), L('ปรับแต้มแล้ว', 'Points adjusted'))) reload();
    }
    if (a === 'avatar') {
      if (!(await confirmBox(L('ลบรูปโปรไฟล์?', 'Remove profile photo?'), L('รูปจะถูกลบออก พนักงานตั้งใหม่ได้เอง', 'The photo will be removed; the user can set a new one'), L('ลบ', 'Remove'), 'danger'))) return;
      if (report(await rpc('adm_user_avatar_clear', { p_emp_id: empId }), L('ลบรูปแล้ว', 'Photo removed'))) reload();
    }
    if (a === 'lock') {
      if (!p.locked && !(await confirmBox(L('ล็อก/แบนบัญชีนี้?', 'Lock / ban this account?'), p.name + L(' จะเข้าระบบไม่ได้ทันที', ' will be signed out and blocked'), L('ล็อก', 'Lock'), 'danger'))) return;
      if (report(await rpc('adm_user_lock', { p_emp_id: empId, p_locked: !p.locked }), L('บันทึกแล้ว', 'Saved'))) reload();
    }
  };
  if (can('users.sensitive')) loadFrame(view, empId);
  if (mng) loadEmailLink(view, empId);
}

async function loadFrame(view, empId) {
  const sel = $('#frame', view); if (!sel) return;
  const r = await rpc('adm_user_frame', { p_emp_id: empId });
  if (!r.ok || !sel.isConnected) return;
  const f = r.data, autoName = TIER_NAMES[f.auto] || '';
  sel.innerHTML = `<option value="auto" ${f.override == null ? 'selected' : ''}>${L('อัตโนมัติ', 'Auto')} — ${L('ขั้น', 'tier')} ${f.auto} ${autoName}</option>`
    + Array.from({ length: 11 }, (_, i) => i + 1).map((t) =>
      `<option value="${t}" ${f.override === t ? 'selected' : ''}>${L('ขั้น', 'Tier')} ${t} — ${TIER_NAMES[t]}</option>`).join('');
}

const lang_lbl = (x) => (document.documentElement.lang === 'en' ? x.label_en : x.label_th) || x.code;

// สถานะเชื่อมอีเมล (#0101) + ปุ่มยกเลิกการเชื่อม
async function loadEmailLink(view, empId) {
  const act = view.querySelector('.ud-actions'); if (!act) return;
  const box = document.createElement('div'); box.className = 'ud-email muted small'; act.appendChild(box);
  const paint = (d) => {
    box.innerHTML = `${icon('mail', 14)} ${d.verified ? L('เชื่อมอีเมลแล้ว', 'Email linked') + (d.google ? ' · Google' : '') : L('ยังไม่ได้เชื่อมอีเมล', 'Email not linked')}
      ${d.verified ? ` <button class="btn sm ghost" data-unlink>${L('ยกเลิกการเชื่อม', 'Unlink')}</button>` : ''}`;
    const b = box.querySelector('[data-unlink]');
    if (b) b.onclick = async () => { const r = await rpc('adm_email_link', { p_emp_id: empId, p_action: 'unlink' }); if (report(r, L('ยกเลิกการเชื่อมแล้ว', 'Unlinked'))) paint(r.data); };
  };
  const r = await rpc('adm_email_link', { p_emp_id: empId, p_action: 'status' });
  if (r.ok && box.isConnected) paint(r.data);
}
