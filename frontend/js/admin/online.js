// js/admin/online.js — ใครออนไลน์ + แจ้งเตือนทุกคน + Cooldown ปิดปรับปรุง
import { rpc } from '../core/api.js';
import { L, esc, icon, avatar, ago, report, modal, confirmBox, toast, $ } from '../core/ui.js';
import { head } from './common.js';

const fmt = (t) => new Date(t).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

export default async function online(view) {
  let tab = 'now', timer;
  view.innerHTML = head('bell', L('ออนไลน์ / ปิดปรับปรุง', 'Online / maintenance')) + `
    <div id="cdbar"></div>
    <div class="on-top">
      <div class="on-counts" id="counts"></div>
      <span class="grow"></span>
      <button class="btn" id="bc">${icon('send', 16)} ${L('แจ้งเตือนทุกคน', 'Broadcast')}</button>
      <button class="btn danger" id="cool" hidden>${icon('clock', 16)} ${L('Cooldown ปิดระบบ', 'Cooldown')}</button>
    </div>
    <div class="tabs" id="tabs"><button data-t="now" class="on">${L('ใช้งานอยู่', 'Active now')}</button>
      <button data-t="old">${L('แอปเก่า', 'Old app')}</button></div>
    <div class="card pad" id="list"><div class="skel"></div></div>`;

  const paint = (d) => {
    const cd = d.cooldown;
    $('#cdbar', view).innerHTML = cd ? `<div class="cd-banner">${icon('clock', 18)}
      <div class="grow"><b>${L('ระบบกำลังปิดปรับปรุง', 'System is in maintenance')}</b>
        <small>${L('ถึงเวลา', 'Until')} ${fmt(cd.until)}${cd.message ? ' · ' + esc(cd.message) : ''}</small></div>
      ${d.can_cooldown ? `<button class="btn sm" id="opensys">${L('เปิดระบบเลย', 'Open now')}</button>` : ''}</div>` : '';
    $('#counts', view).innerHTML = `<span class="on-pill ok"><i></i> ${d.online_count} ${L('ออนไลน์', 'online')}</span>
      <span class="on-pill away"><i></i> ${d.away_count} ${L('เพิ่งใช้งาน', 'away')}</span>`;
    $('#cool', view).hidden = !d.can_cooldown;
    const people = tab === 'now' ? d.people : d.old;
    $('#list', view).innerHTML = people.length ? `<div class="on-list">${people.map((u) => rowOf(u, tab)).join('')}</div>`
      : `<div class="ch-empty">${tab === 'now' ? L('ยังไม่มีใครออนไลน์', 'Nobody online') : L('ไม่มีใครค้างในแอปเก่า', 'Nobody on the old app')}</div>`;
  };
  const rowOf = (u, t) => t === 'old'
    ? `<div class="on-row"><div class="row">${avatar(null, u.name || u.emp_id, 34)}<div><b>${esc(u.name || u.emp_id)}</b><br><small class="muted">${esc(u.dept_th || u.emp_id)}</small></div></div>
        <span class="muted small">${u.seen ? ago(u.seen) : ''}</span></div>`
    : `<a class="on-row" href="#/user/${esc(u.emp_id)}"><div class="row">${avatar(u.avatar, u.name, 34, u.presence)}
        <div><b>${esc(u.name)}</b><br><small class="muted">${esc(u.dept_th || '-')} · ${esc(u.role)}</small></div></div>
        <span class="on-dev">${icon(u.device === 'mobile' ? 'bell' : 'grid', 14)} ${u.device === 'mobile' ? L('มือถือ', 'Mobile') : L('คอม', 'Desktop')}
          <br><small class="muted">${ago(u.seen)}</small></span></a>`;

  const load = async () => {
    const r = await rpc('adm_online'); if (!r.ok || !view.isConnected) return;
    paint(r.data);
  };
  view.addEventListener('click', async (e) => {
    const tb = e.target.closest('[data-t]');
    if (tb) { tab = tb.dataset.t; $('#tabs button', view); view.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab)); return load(); }
    if (e.target.closest('#bc')) return broadcast(load);
    if (e.target.closest('#cool')) return cooldown(load);
    if (e.target.closest('#opensys')) {
      if (report(await rpc('adm_cooldown_set', { p_minutes: 0 }), L('เปิดระบบแล้ว', 'System opened'))) load();
    }
  });
  await load();
  timer = setInterval(() => { if (view.isConnected) load(); else clearInterval(timer); }, 15000);
  return () => clearInterval(timer);
}

async function broadcast(reload) {
  await modal({
    title: L('แจ้งเตือนทุกคนที่ออนไลน์', 'Broadcast to everyone'), wide: true,
    body: `<p class="muted small">${L('ข้อความจะเด้งเป็นแถบด้านบนจอทุกคน พร้อมนับถอยหลัง', 'Shows as a top banner with a countdown for everyone')}</p>
      <label class="f"><span>${L('ข้อความ', 'Message')}</span><input class="input" id="msg" maxlength="300" placeholder="${L('เช่น ระบบจะปิดปรับปรุงใน 10 นาที กรุณาบันทึกงาน', 'e.g. Maintenance in 10 min, please save your work')}"></label>
      <label class="f"><span>${L('แสดงกี่นาที', 'Show for (minutes)')}</span><input class="input" id="min" type="number" value="10" min="1" max="120" style="width:120px"></label>`,
    actions: [{ label: L('ยกเลิก', 'Cancel') }, { label: L('ส่งแจ้งเตือน', 'Send'), kind: 'primary', run: async (box) => {
      const msg = box.querySelector('#msg').value.trim(); if (!msg) { toast(L('ใส่ข้อความ', 'Enter a message'), 'bad'); return false; }
      if (!report(await rpc('adm_broadcast', { p_message: msg, p_minutes: Number(box.querySelector('#min').value) || 10 }), L('ส่งแล้ว', 'Sent'))) return false;
      reload();
    } }],
  });
}

async function cooldown(reload) {
  await modal({
    title: L('Cooldown — ปิดระบบทั้งหมด', 'Cooldown — close the whole system'), wide: true,
    body: `<div class="cd-warn">${icon('shield', 18)} ${L('ทุกคนที่ไม่ใช่ admin/dev จะถูกให้ออกจากระบบทันที และเข้าใหม่ไม่ได้จนกว่าจะครบเวลา (หรือกดเปิดระบบ) · admin/dev ยังเข้าได้', 'Everyone except admin/dev is signed out immediately and cannot sign in until the time ends (or you reopen). admin/dev keep access.')}</div>
      <label class="f"><span>${L('ปิดนานกี่นาที', 'Close for (minutes)')}</span>
        <select class="input" id="min" style="width:200px"><option value="15">15 ${L('นาที', 'min')}</option><option value="30">30 ${L('นาที', 'min')}</option><option value="60">60 ${L('นาที', 'min')}</option><option value="120">2 ${L('ชั่วโมง', 'hours')}</option></select></label>
      <label class="f"><span>${L('ข้อความถึงผู้ใช้ (ไม่บังคับ)', 'Message to users (optional)')}</span><input class="input" id="msg" maxlength="300" placeholder="${L('เช่น ปรับปรุงระบบ กลับมาใหม่ 16:30', 'e.g. Maintenance, back at 4:30 PM')}"></label>
      <label class="f"><span>${L('พิมพ์ CLOSE เพื่อยืนยัน', 'Type CLOSE to confirm')}</span><input class="input" id="confirm" placeholder="CLOSE"></label>`,
    actions: [{ label: L('ยกเลิก', 'Cancel') }, { label: L('ปิดระบบ', 'Close system'), kind: 'danger', run: async (box) => {
      if (box.querySelector('#confirm').value.trim().toUpperCase() !== 'CLOSE') { toast(L('พิมพ์ CLOSE เพื่อยืนยัน', 'Type CLOSE'), 'bad'); return false; }
      const r = await rpc('adm_cooldown_set', { p_minutes: Number(box.querySelector('#min').value), p_message: box.querySelector('#msg').value.trim() || null });
      if (!report(r, L('ปิดระบบแล้ว', 'System closed'))) return false;
      toast(L(`ให้ออกจากระบบ ${r.data.kicked} คน`, `Signed out ${r.data.kicked} people`));
      reload();
    } }],
  });
}
