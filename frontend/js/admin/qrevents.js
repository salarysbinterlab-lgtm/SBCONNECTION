// js/admin/qrevents.js — แอดมินสร้าง QR เช็คอินงานบริษัท / อบรม / Townhall + ดูรายชื่อคนสแกน
import { rpc } from '../core/api.js';
import { CONFIG } from '../core/config.js';
import { L, esc, icon, num, date, report, toast, modal, $ } from '../core/ui.js';
import { head, table } from './common.js';

const CATS = () => [
  ['training', L('อบรม (Training)', 'Training')],
  ['townhall', 'Townhall'],
  ['event', L('งานบริษัท (Event)', 'Company Event')],
  ['activity', L('กิจกรรม (Activity)', 'Activity')],
];

export default async function qrEventsAdmin(view) {
  view.innerHTML = head('target', L('QR เช็คอินงาน / อบรม', 'QR Event Check-in'),
    `<button class="btn primary" id="qrNew">${icon('plus', 16)} ${L('สร้าง QR กิจกรรม', 'New QR event')}</button>`)
    + `<p class="muted small">${L('สร้าง QR ฉายขึ้นจอหน้างานอบรม / Townhall / กิจกรรมบริษัท — พนักงานเปิดบัตรพนักงานกดสแกนหรือกรอกโค้ดรับแต้มทันที', 'Create QR codes for trainings, townhalls, or company events — employees scan via Employee Card to earn points instantly')}</p>
      <div class="card pad" id="qrList"><div class="skel" style="height:180px"></div></div>`;

  let items = [];
  const load = async () => {
    const r = await rpc('adm_qr_list');
    if (!report(r) || !view.isConnected) return;
    items = r.data.items || [];
    const catLbl = Object.fromEntries(CATS());
    $('#qrList', view).innerHTML = table(
      [L('รหัส', 'Code'), L('ชื่องาน / หมวด', 'Event / Category'), L('แต้ม', 'Pts'), L('เช็คอินแล้ว', 'Checked in'), L('สถานะ', 'Status'), ''],
      items.map((x) => [
        `<code><b>${esc(x.code)}</b></code>`,
        `<b>${esc(x.title)}</b><br><small class="muted">${esc(catLbl[x.category] || x.category)}${x.end_at ? ' · ' + L('ถึง', 'until') + ' ' + date(x.end_at, true) : ''}</small>`,
        `+${num(x.points)}`,
        `<button class="tag accent" data-who="${x.id}" title="${L('ดูรายชื่อคนเช็คอิน', 'View attendees')}">${num(x.claims)}${x.max_claims ? '/' + num(x.max_claims) : ''}</button>`,
        `<span class="tag ${x.active ? 'ok' : ''}">${x.active ? L('เปิดรับ', 'Active') : L('ปิดแล้ว', 'Closed')}</span>`,
        `<button class="btn sm primary" data-show="${x.id}" title="${L('แสดง QR ฉายขึ้นจอ', 'Show QR')}">📱 QR</button> <button class="btn sm" data-ed="${x.id}">${icon('edit', 14)}</button>`,
      ]),
      L('ยังไม่มีกิจกรรม QR — กด "สร้าง QR กิจกรรม" เพื่อเริ่ม', 'No QR events yet')
    );
  };

  const openEdit = (x = {}) => {
    modal({
      title: x.id ? L('แก้ไข QR กิจกรรม', 'Edit QR event') : L('สร้าง QR กิจกรรมใหม่', 'New QR event'),
      wide: true,
      body: `<form id="qf" class="stack">
        <label class="f"><span>${L('ชื่อกิจกรรม / หัวข้ออบรม *', 'Event / Training title *')}</span><input class="input" name="title" maxlength="120" value="${esc(x.title || '')}" required></label>
        <div class="row wrap" style="gap:10px">
          <label class="f grow"><span>${L('หมวดหมู่', 'Category')}</span><select class="input" name="category">${CATS().map(([v, t]) => `<option value="${v}" ${x.category === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
          <label class="f grow"><span>${L('แต้มที่แจก', 'Points')}</span><input class="input" type="number" name="points" min="0" max="10000" value="${x.points ?? 10}"></label>
          <label class="f grow"><span>${L('จำกัดจำนวนคน (ว่าง = ไม่จำกัด)', 'Max people (empty = unlimited)')}</span><input class="input" type="number" name="max_claims" min="1" value="${x.max_claims ?? ''}"></label>
        </div>
        ${!x.id ? `<label class="f"><span>${L('รหัสโค้ดเอง (ปล่อยว่างให้ระบบสุ่ม เช่น SB-8K4P2)', 'Custom code (leave empty to auto-generate)')}</span><input class="input" name="code" maxlength="24" placeholder="SB-TOWN26" style="text-transform:uppercase"></label>` : ''}
        <div class="row wrap" style="gap:10px">
          <label class="f grow"><span>${L('เริ่มรับเช็คอิน (ไม่บังคับ)', 'Starts at (optional)')}</span><input class="input" type="datetime-local" name="start_at" value="${x.start_at ? x.start_at.slice(0, 16) : ''}"></label>
          <label class="f grow"><span>${L('ปิดรับเช็คอิน (ไม่บังคับ)', 'Ends at (optional)')}</span><input class="input" type="datetime-local" name="end_at" value="${x.end_at ? x.end_at.slice(0, 16) : ''}"></label>
        </div>
        <label class="check f"><input type="checkbox" name="active" ${x.active !== false ? 'checked' : ''}> ${L('เปิดรับการสแกนเช็คอิน', 'Active for check-in')}</label>
      </form>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost' }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (mm) => {
        const f = mm.querySelector('#qf');
        const d = {
          id: x.id || '', title: f.title.value.trim(), category: f.category.value,
          points: Number(f.points.value || 0), max_claims: f.max_claims.value ? Number(f.max_claims.value) : null,
          code: f.code ? f.code.value.trim() : (x.code || ''),
          start_at: f.start_at.value ? new Date(f.start_at.value).toISOString() : null,
          end_at: f.end_at.value ? new Date(f.end_at.value).toISOString() : null,
          active: f.active.checked,
        };
        if (!d.title) { toast(L('กรุณาใส่ชื่อกิจกรรม', 'Title required'), 'bad'); return false; }
        const r = await rpc('adm_qr_save', { p_data: d });
        if (!report(r, L('บันทึก QR กิจกรรมแล้ว', 'QR event saved'))) return false;
        load();
      } }],
    });
  };

  const showQrModal = (x) => {
    const base = (CONFIG.appUrl || location.origin).replace(/\/+$/, '');
    const url = `${base}/#/qr/${encodeURIComponent(x.code)}`;
    const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=360x360&margin=12&data=${encodeURIComponent(url)}`;
    modal({
      title: '📱 ' + x.title,
      body: `<div class="t-center" style="padding:8px 0">
        <img src="${esc(qrImg)}" alt="QR" style="width:280px;max-width:100%;border-radius:16px;border:1px solid var(--line);background:#fff;padding:8px">
        <h2 style="margin:12px 0 4px;letter-spacing:.08em">${esc(x.code)}</h2>
        <p class="muted small" style="margin:0">${L(`สแกนผ่านบัตรพนักงานใน SB CARE รับ +${num(x.points)} แต้มทันที`, `Scan via SB CARE Employee Card for +${num(x.points)} pts`)}</p>
      </div>`,
      actions: [
        { label: L('คัดลอกลิงก์', 'Copy link'), kind: 'ghost', run: async () => { try { await navigator.clipboard.writeText(url); toast(L('คัดลอกลิงก์แล้ว', 'Link copied')); } catch {} return false; } },
        { label: L('ปิด', 'Close'), kind: 'primary' },
      ],
    });
  };

  const showAttendees = async (x) => {
    const r = await rpc('adm_qr_claims', { p_event_id: x.id });
    if (!report(r)) return;
    const list = r.data.items || [];
    modal({
      title: `👥 ${x.title} (${num(list.length)} ${L('คน', 'people')})`,
      wide: true,
      body: list.length
        ? `<div style="max-height:360px;overflow:auto">${list.map((p) => `<div class="row small" style="padding:6px 0;border-bottom:1px solid var(--line)"><code>${esc(p.emp_id)}</code><b class="grow">${esc(p.name)}</b><span class="muted">${esc(p.dept || '')}</span><small class="muted">${date(p.at, true)}</small></div>`).join('')}</div>`
        : `<p class="muted small t-center" style="padding:20px">${L('ยังไม่มีคนสแกนเช็คอิน', 'No check-ins yet')}</p>`,
      actions: [
        { label: L('คัดลอกไปวาง Excel', 'Copy for Excel'), kind: 'ghost', run: async () => {
          try { await navigator.clipboard.writeText(list.map((p) => `${p.emp_id}\t${p.name}\t${p.dept || ''}\t${p.at}`).join('\n')); toast(L('คัดลอกแล้ว วางใน Excel ได้เลย', 'Copied for Excel')); } catch {}
          return false;
        } },
        { label: L('ปิด', 'Close'), kind: 'primary' },
      ],
    });
  };

  view.addEventListener('click', (e) => {
    if (e.target.closest('#qrNew')) return openEdit();
    const sh = e.target.closest('[data-show]'); if (sh) return showQrModal(items.find((x) => String(x.id) === sh.dataset.show));
    const ed = e.target.closest('[data-ed]'); if (ed) return openEdit(items.find((x) => String(x.id) === ed.dataset.ed));
    const wh = e.target.closest('[data-who]'); if (wh) return showAttendees(items.find((x) => String(x.id) === wh.dataset.who));
  });
  load();
}
