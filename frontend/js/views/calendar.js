// js/views/calendar.js — ปฏิทินวันหยุด/กิจกรรมบริษัท: เดือน · สีตามประเภท · นับถอยหลังนัดถัดไป · ส่งออก .ics (เพิ่มลงปฏิทินมือถือ/Outlook)
import { rpc } from '../core/api.js';
import { L, esc, icon, pick, report, toast, lang, foldBtn, wireFold, $ } from '../core/ui.js';
import { bunnySvg } from '../core/bunny.js';

const pad = (n) => String(n).padStart(2, '0');
const thToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const kindColor = (c) => c.color || c.cell_color || (c.kind === 'holiday' ? 'var(--bad)' : 'var(--brand)');
const kindName = (k) => ({ holiday: L('วันหยุด', 'Holiday'), event: L('กิจกรรม/นัดหมาย', 'Event') }[k] || k);
const daysUntil = (day) => Math.round((Date.parse(day + 'T00:00:00Z') - Date.parse(thToday() + 'T00:00:00Z')) / 864e5);
const safeHex = (v) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : '');
const tagBadges = (c) => {
  const out = [];
  if (c.pinned) out.push(`<span class="tag accent">📌 ${L('ปักหมุด', 'Pinned')}</span>`);
  if (c.tagged_me) out.push(`<span class="tag warn">🏷️ ${L('แท็กคุณ', 'Tagged you')}</span>`);
  if (c.tagged_dept) out.push(`<span class="tag ok">👥 ${L('ทีมของคุณ', 'Your team')}</span>`);
  return out.join(' ');
};

/** ไฟล์ .ics (ทั้งวัน · ถ้ามีเวลา "09:00" หรือ "09:00-10:30" ใส่เวลาไทยให้) */
function ics(list) {
  const esc2 = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (m) => '\\' + m);
  const ymd = (d) => d.replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ev = list.map((c) => {
    const m = /(\d{1,2})[:.](\d{2})(?:\s*[-–]\s*(\d{1,2})[:.](\d{2}))?/.exec(c.time || '');
    let when;
    if (m) {
      const s = `${ymd(c.day)}T${pad(m[1])}${m[2]}00`, e = m[3] ? `${ymd(c.day)}T${pad(m[3])}${m[4]}00` : `${ymd(c.day)}T${pad(Math.min(23, +m[1] + 1))}${m[2]}00`;
      when = `DTSTART;TZID=Asia/Bangkok:${s}\r\nDTEND;TZID=Asia/Bangkok:${e}`;
    } else {
      const next = new Date(Date.parse(c.day + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
      when = `DTSTART;VALUE=DATE:${ymd(c.day)}\r\nDTEND;VALUE=DATE:${ymd(next)}`;
    }
    return `BEGIN:VEVENT\r\nUID:sbcare-cal-${c.id}@sbinterlab\r\nDTSTAMP:${stamp}\r\n${when}\r\nSUMMARY:${esc2(pick(c, 'label'))}\r\n${c.note ? `DESCRIPTION:${esc2(c.note)}\r\n` : ''}END:VEVENT`;
  }).join('\r\n');
  return `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//SB Interlab//SB CARE//TH\r\nCALSCALE:GREGORIAN\r\nX-WR-CALNAME:SB CARE\r\n${ev}\r\nEND:VCALENDAR\r\n`;
}
function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default async function calendar(view) {
  const now = new Date(Date.now() + 7 * 3600e3);
  let y = now.getUTCFullYear(), m = now.getUTCMonth(), monthItems = [], upItems = [], pinItems = [];
  view.innerHTML = `<div class="page cal-page gc3d-page" style="max-width:1180px">
    <section class="gc3d-hero p3d-hero p3d-calendar">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in" style="max-width:640px">
        <div class="gc3d-hero-top">
          <span class="sp-live-pill"><i class="sp-live-dot"></i> 📅 SB CALENDAR & EVENTS 3D</span>
          <div class="row" style="gap:6px">
            <button class="btn3d sm glass" id="prev" aria-label="${L('เดือนก่อน', 'Previous month')}">◀</button>
            <button class="btn3d sm primary" id="today">${L('วันนี้', 'Today')}</button>
            <button class="btn3d sm glass" id="next" aria-label="${L('เดือนถัดไป', 'Next month')}">▶</button>
          </div>
        </div>
        <h2 class="gc3d-title" id="title"></h2>
        <p class="gc3d-sub" id="calSub" style="margin-bottom:0"></p>
      </div>
    </section>
    <div id="up"></div>
    <div class="cal-layout">
      <div class="card pad cal-card gc3d-cab" id="body"></div>
      <aside class="cal-pin-side" id="pinnedSide"><div class="card pad gc3d-cab"><div class="skel" style="height:140px"></div></div></aside>
    </div></div>`;

  // แผงวันสำคัญที่ปักหมุดด้านขวา (ไม่หายจนกว่า HR/แอดมินจะแก้หรือเลยวันนั้นไปแล้ว)
  const loadPinned = async () => {
    const r = await rpc('calendar_pinned');
    const box = $('#pinnedSide', view);
    if (!r.ok || !box || !view.isConnected) return;
    pinItems = r.data.items || [];
    box.innerHTML = `<div class="card pad cal-pin-box">
      <p class="card-title" style="margin-bottom:10px">📌 ${L('วันสำคัญที่ปักหมุด', 'Pinned important dates')}${pinItems.length ? ` <span class="tag accent">${pinItems.length}</span>` : ''}<span class="grow"></span>${foldBtn('cal_pin')}</p>
      <div class="fold-body">
      ${pinItems.length ? `<div class="stack" style="gap:10px">${pinItems.map((c) => {
        const n = daysUntil(c.day), cc = safeHex(c.cell_color), nc = safeHex(c.note_color);
        return `<div class="cal-pin-card" style="--k:${kindColor(c)}${cc ? `;--cell:${cc}` : ''}">
          <div class="row wrap" style="gap:6px">
            <b class="cal-pin-when">${n === 0 ? L('วันนี้', 'Today') : n === 1 ? L('พรุ่งนี้', 'Tomorrow') : L(`อีก ${n} วัน`, `in ${n}d`)}</b>
            <small class="muted">${new Date(c.day + 'T00:00:00Z').toLocaleDateString(lang() === 'en' ? 'en-GB' : 'th-TH', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}${c.time ? ' · ' + esc(c.time) : ''}</small>
            <span class="grow"></span>
            <button class="btn sm ghost" data-ics="${c.id}" title="${L('เพิ่มลงปฏิทินของฉัน', 'Add to my calendar')}">${icon('calendar', 13)}</button>
          </div>
          <div class="cal-pin-title">${esc(pick(c, 'label'))}</div>
          ${c.note ? `<div class="cal-note" ${nc ? `style="--nc:${nc}"` : ''}>${esc(c.note)}</div>` : ''}
          <div class="row wrap" style="gap:4px;margin-top:6px">${tagBadges(c)}${!c.tagged_me && !c.tagged_dept ? `<span class="tag">🌐 ${L('ทั้งบริษัท', 'Company-wide')}</span>` : ''}</div>
        </div>`;
      }).join('')}</div>`
      : `<p class="muted small" style="margin:8px 0">${L('ยังไม่มีวันสำคัญที่ปักหมุด', 'No pinned important dates yet')}</p>`}
      <small class="muted" style="display:block;margin-top:10px;font-size:.74rem">${L('หมุดจากแอดมินจะแสดงค้างไว้จนกว่าจะเลยวันหรือมีการแก้ไข', 'Pinned by Admin — stays until the date passes or is edited')}</small>
      </div></div>`;
    wireFold(box);
  };

  // นัดที่กำลังจะมาถึง (60 วัน) — นับถอยหลัง
  const loadUp = async () => {
    const to = new Date(Date.parse(thToday() + 'T00:00:00Z') + 60 * 864e5).toISOString().slice(0, 10);
    const r = await rpc('calendar', { p_from: thToday(), p_to: to });
    if (!r.ok || !view.isConnected) return;
    upItems = r.data.items.slice(0, 4);
    $('#up', view).innerHTML = upItems.length ? `<div class="cal-up">${upItems.map((c) => {
      const n = daysUntil(c.day);
      return `<div class="card cal-up-item" style="--k:${kindColor(c)}"><b class="cal-up-n">${n === 0 ? L('วันนี้', 'Today') : n === 1 ? L('พรุ่งนี้', 'Tomorrow') : L(`อีก ${n} วัน`, `in ${n} days`)}</b>
        <span class="ellipsis"><b>${c.pinned ? '📌 ' : ''}${esc(pick(c, 'label'))}</b></span><small class="muted">${new Date(c.day + 'T00:00:00Z').toLocaleDateString(lang() === 'en' ? 'en-GB' : 'th-TH', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}${c.time ? ' · ' + esc(c.time) : ''}</small>
        <button class="btn sm ghost" data-ics="${c.id}" title="${L('เพิ่มลงปฏิทินของฉัน', 'Add to my calendar')}">${icon('calendar', 14)} .ics</button></div>`;
    }).join('')}</div>` : '';
  };

  const load = async () => {
    const first = `${y}-${pad(m + 1)}-01`;
    const last = `${y}-${pad(m + 1)}-${pad(new Date(Date.UTC(y, m + 1, 0)).getUTCDate())}`;
    $('#title', view).textContent = new Date(Date.UTC(y, m, 1)).toLocaleDateString(lang() === 'en' ? 'en-GB' : 'th-TH', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const r = await rpc('calendar', { p_from: first, p_to: last });
    if (!report(r) || !view.isConnected) return;
    monthItems = r.data.items;
    const byDay = {};
    monthItems.forEach((c) => (byDay[c.day] = byDay[c.day] || []).push(c));
    const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const start = new Date(Date.UTC(y, m, 1)).getUTCDay();
    const head = (lang() === 'en' ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']);
    const today = thToday();
    const kinds = [...new Map(monthItems.map((c) => [c.kind + (c.color || ''), c])).values()];
    let cells = '';
    for (let i = 0; i < start; i++) cells += '<div></div>';
    for (let d = 1; d <= days; d++) {
      const key = `${y}-${pad(m + 1)}-${pad(d)}`;
      const ev = byDay[key] || [];
      const cellHex = ev.map((x) => safeHex(x.cell_color)).find(Boolean) || '';
      cells += `<div class="cal-day ${key === today ? 'today' : ''} ${ev.some((x) => x.kind === 'holiday') ? 'holiday' : ''} ${ev.length ? 'has' : ''} ${cellHex ? 'colored' : ''}"${cellHex ? ` style="--cell:${cellHex}"` : ''}>
        <b class="small">${d}</b>${ev.map((x) => {
          const nc = safeHex(x.note_color);
          return `<div class="cal-ev ${x.kind}" style="--k:${nc || kindColor(x)}">${x.pinned ? '📌 ' : ''}${x.tagged_me || x.tagged_dept ? '🏷️ ' : ''}${x.time ? `<span class="t">${esc(x.time)}</span> ` : ''}${esc(pick(x, 'label'))}</div>`;
        }).join('')}</div>`;
    }
    const sub = $('#calSub', view);
    if (sub) sub.textContent = monthItems.length
      ? L(`เดือนนี้มี ${monthItems.length} รายการ`, `${monthItems.length} entries this month`)
      : L('เดือนนี้ยังไม่มีรายการ', 'Nothing scheduled this month');
    $('#body', view).innerHTML = `${kinds.length ? `<div class="ch-legend" style="margin:0 0 12px">${kinds.map((c) => `<span class="ch-leg"><i style="background:${kindColor(c)}"></i>${esc(kindName(c.kind))}</span>`).join('')}
        <span class="grow"></span><button class="btn sm ghost" id="icsMonth">${icon('down', 14)} ${L('ส่งออกทั้งเดือน (.ics)', 'Export month (.ics)')}</button></div>` : ''}
      <div class="cal-grid">${head.map((h) => `<div class="cal-h">${h}</div>`).join('')}${cells}</div>
      <div class="stack cal-list">${monthItems.map((c) => {
        const nc = safeHex(c.note_color), cc = safeHex(c.cell_color);
        return `<div class="list-item ${c.day === today ? 'today' : ''}"${cc ? ` style="background:color-mix(in srgb,${cc} 28%,var(--card))"` : ''}><span class="tag cal-tag" style="--k:${kindColor(c)}">${Number(c.day.slice(8))}</span>
          <span class="grow"><b>${esc(pick(c, 'label'))}</b>${c.time ? ` <span class="muted small">· ${esc(c.time)}</span>` : ''} ${tagBadges(c)}
          ${c.note ? `<small class="${nc ? 'cal-note' : 'muted'}" style="display:block;white-space:pre-line${nc ? `;--nc:${nc}` : ''}">${esc(c.note)}</small>` : ''}</span>
          ${c.day >= today ? `<button class="btn sm ghost" data-ics="${c.id}" title="${L('เพิ่มลงปฏิทินของฉัน', 'Add to my calendar')}">${icon('calendar', 14)}</button>` : ''}</div>`;
      }).join('')
        || `<p class="muted small t-center">${L('เดือนนี้ยังไม่มีวันหยุดหรือนัดหมาย', 'Nothing this month')}</p>`}</div>`;
  };
  view.addEventListener('click', (e) => {
    if (e.target.closest('#prev')) { m--; if (m < 0) { m = 11; y--; } return load(); }
    if (e.target.closest('#next')) { m++; if (m > 11) { m = 0; y++; } return load(); }
    if (e.target.closest('#today')) { const t = new Date(Date.now() + 7 * 3600e3); y = t.getUTCFullYear(); m = t.getUTCMonth(); return load(); }
    if (e.target.closest('#icsMonth')) { download(`sbcare-${y}-${pad(m + 1)}.ics`, ics(monthItems)); return toast(L('ดาวน์โหลดแล้ว เปิดไฟล์เพื่อเพิ่มลงปฏิทิน', 'Downloaded — open it to add to your calendar')); }
    const b = e.target.closest('[data-ics]');
    if (b) {
      const c = monthItems.concat(upItems, pinItems).find((x) => String(x.id) === b.dataset.ics); if (!c) return;
      download(`sbcare-${c.day}.ics`, ics([c])); toast(L('ดาวน์โหลดแล้ว เปิดไฟล์เพื่อเพิ่มลงปฏิทิน', 'Downloaded — open it to add to your calendar'));
    }
  });
  loadPinned(); loadUp(); load();
}
