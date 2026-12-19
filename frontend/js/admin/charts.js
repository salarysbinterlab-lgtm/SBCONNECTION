// js/admin/charts.js — กราฟ SVG เบาๆ สำหรับหน้าแอดมิน (ไม่มี lib ภายนอก · CSP ปลอดภัย)
// ทุกกราฟคืน string SVG · hover ขึ้น tooltip ด้วย wireCharts(root) (ไม่มี inline handler)
import { esc } from '../core/ui.js';

const PALETTE = ['#00c3b3', '#2b7fff', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#64748b', '#c39a6a'];
const money = (n) => (n || 0).toLocaleString();
const tip = (t) => `data-tip="${esc(String(t))}"`;

/** กราฟ 1 — แท่งคู่: แต้มได้ (เขียว) / แต้มใช้ (ทอง) · labels = [ป้ายได้, ป้ายใช้] */
export function pointsChart(weeks, labels = ['แต้มได้', 'แต้มใช้']) {
  if (!weeks.length) return empty();
  const W = 520, H = 180, pad = 26, bw = (W - pad * 2) / weeks.length;
  const max = Math.max(1, ...weeks.map((w) => Math.max(w.earned, w.spent)));
  const y = (v) => H - pad - (v / max) * (H - pad * 2);
  const step = Math.max(1, Math.ceil(weeks.length / 8));
  let bars = '', axis = '';
  weeks.forEach((w, i) => {
    const x = pad + i * bw, g = bw * 0.26;
    bars += `<rect x="${x + g}" y="${y(w.earned)}" width="${Math.max(1, bw / 2 - g)}" height="${H - pad - y(w.earned)}" rx="2.5" fill="#00c3b3" ${tip(`${w.t} · ${labels[0]} +${money(w.earned)}`)}/>`;
    bars += `<rect x="${x + bw / 2}" y="${y(w.spent)}" width="${Math.max(1, bw / 2 - g)}" height="${H - pad - y(w.spent)}" rx="2.5" fill="#c39a6a" ${tip(`${w.t} · ${labels[1]} -${money(w.spent)}`)}/>`;
    if (i % step === 0) axis += `<text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle" class="ch-ax">${esc(w.t)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" preserveAspectRatio="xMidYMid meet">
    <line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" class="ch-base"/>${bars}${axis}</svg>
    ${legend([[labels[0], '#00c3b3'], [labels[1], '#c39a6a']])}`;
}

/** กราฟ 2 — โดนัท: กิจกรรมแยกประเภท */
export function donut(items) {
  const data = items.filter((d) => d.n > 0);
  if (!data.length) return empty();
  const total = data.reduce((a, d) => a + d.n, 0), R = 70, r = 42, C = 90;
  let a0 = -Math.PI / 2, arcs = '';
  data.forEach((d, i) => {
    const a1 = a0 + (d.n / total) * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0;
    const p = (ang, rad) => [C + rad * Math.cos(ang), C + rad * Math.sin(ang)];
    const [x0, y0] = p(a0, R), [x1, y1] = p(a1, R), [x2, y2] = p(a1, r), [x3, y3] = p(a0, r);
    arcs += `<path d="M${x0} ${y0}A${R} ${R} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${r} ${r} 0 ${big} 0 ${x3} ${y3}Z" fill="${PALETTE[i % PALETTE.length]}" ${tip(`${d.k} · ${money(d.n)} ครั้ง (${Math.round(d.n / total * 100)}%)`)}/>`;
    a0 = a1;
  });
  return `<div class="donut-wrap"><svg viewBox="0 0 180 180" class="chart donut" preserveAspectRatio="xMidYMid meet">${arcs}
    <text x="90" y="86" text-anchor="middle" class="ch-big">${money(total)}</text>
    <text x="90" y="104" text-anchor="middle" class="ch-ax">ครั้ง</text></svg>
    ${legend(data.map((d, i) => [`${d.k} (${d.n})`, PALETTE[i % PALETTE.length]]))}</div>`;
}

/** กราฟ 3 — แท่งแนวนอน: ภารกิจ ผ่าน/รอ/ไม่ผ่าน */
export function missionBars(m) {
  const rows = [['ผ่าน', m.approved, '#16a34a'], ['รอตรวจ', m.pending, '#f59e0b'], ['ไม่ผ่าน', m.rejected, '#dc2626']];
  const max = Math.max(1, m.approved, m.pending, m.rejected);
  if (!(m.approved + m.pending + m.rejected)) return empty();
  return `<div class="hbars">${rows.map(([lbl, v, c]) => `<div class="hbar-row">
    <span class="hbar-lbl">${lbl}</span>
    <span class="hbar-track"><i style="width:${(v / max) * 100}%;background:${c}" ${tip(`${lbl} · ${v}`)}></i></span>
    <b class="hbar-val">${v}</b></div>`).join('')}</div>`;
}

/** กราฟ 4 — แถบ 30 วัน: เข้าแอป (เขียว) / ไม่เข้า (จาง) */
export function dayStrip(days) {
  if (!days.length) return empty();
  const n = days.filter((d) => d.v).length;
  return `<div class="daystrip-wrap"><div class="daystrip">${days.map((d) =>
    `<i class="dcell ${d.v ? 'on' : ''}" ${tip(`${d.d} · ${d.v ? 'เข้าใช้' : 'ไม่เข้า'}`)}></i>`).join('')}</div>
    <p class="muted small" style="margin:8px 2px 0">เข้าใช้ ${n} จาก 30 วัน</p></div>`;
}

/** กราฟ 5 — เส้น + พื้นจาง: ค่าเดียวตามเวลา (เช่น คนเข้าใช้รายวัน) · pts = [{t, v}] */
export function areaChart(pts, unit = '') {
  if (!pts.length || !pts.some((p) => p.v)) return empty();
  const W = 520, H = 170, pad = 26, n = pts.length;
  const max = Math.max(1, ...pts.map((p) => p.v));
  const x = (i) => pad + (n === 1 ? (W - pad * 2) / 2 : (i * (W - pad * 2)) / (n - 1));
  const y = (v) => H - pad - (v / max) * (H - pad * 2);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
  const step = Math.max(1, Math.ceil(n / 8));
  const dots = pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="${n > 40 ? 2 : 3.2}" class="ch-dot" ${tip(`${p.t} · ${money(p.v)} ${unit}`)}/>`).join('');
  const axis = pts.map((p, i) => i % step === 0 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="ch-ax">${esc(p.t)}</text>` : '').join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" preserveAspectRatio="xMidYMid meet">
    <line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" class="ch-base"/>
    <text x="${pad}" y="${pad - 8}" class="ch-ax">สูงสุด ${money(max)}</text>
    <path d="${line}L${x(n - 1)} ${H - pad}L${x(0)} ${H - pad}Z" class="ch-area"/><path d="${line}" class="ch-line"/>${dots}${axis}</svg>`;
}

/** กราฟ 6 — รายการแท่งแนวนอน (เรียงมาก→น้อย) · rows = [{k, n, sub?, href?}] · fmt แปลงค่าเป็นข้อความ */
export function hbarList(rows, fmt = (v) => money(v), color = 'var(--brand)') {
  if (!rows.length) return empty();
  const max = Math.max(1, ...rows.map((r) => r.n));
  return `<div class="hbars">${rows.map((r) => `<div class="hbar-row">
    <span class="hbar-lbl ellipsis" title="${esc(r.k)}">${esc(r.k)}</span>
    <span class="hbar-track"><i style="width:${(r.n / max) * 100}%;background:${color}" ${tip(`${r.k} · ${fmt(r.n)}${r.sub ? ' · ' + r.sub : ''}`)}></i></span>
    <b class="hbar-val">${esc(fmt(r.n))}</b></div>`).join('')}</div>`;
}

/** กราฟ 7 — เส้นคู่เปรียบเทียบ 2 ค่า (normalized scale · hover เห็นค่าจริงทั้งคู่) · pts = [{t, a, b}] */
export function dualTrendChart(pts, labels = ['Social Engagement', 'กิจกรรม SB CARE']) {
  if (!pts.length || !pts.some((p) => p.a || p.b)) return empty();
  const W = 540, H = 190, pad = 28, n = pts.length;
  const maxA = Math.max(1, ...pts.map((p) => p.a || 0));
  const maxB = Math.max(1, ...pts.map((p) => p.b || 0));
  const x = (i) => pad + (n === 1 ? (W - pad * 2) / 2 : (i * (W - pad * 2)) / (n - 1));
  const yA = (v) => H - pad - ((v || 0) / maxA) * (H - pad * 2);
  const yB = (v) => H - pad - ((v || 0) / maxB) * (H - pad * 2);
  const lineA = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${yA(p.a).toFixed(1)}`).join('');
  const lineB = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${yB(p.b).toFixed(1)}`).join('');
  const step = Math.max(1, Math.ceil(n / 8));
  const dotsA = pts.map((p, i) => `<circle cx="${x(i)}" cy="${yA(p.a)}" r="${n > 40 ? 2.2 : 3.4}" fill="#00c3b3" ${tip(`${p.t} · ${labels[0]}: ${money(p.a)} · ${labels[1]}: ${money(p.b)}`)}/>`).join('');
  const dotsB = pts.map((p, i) => `<circle cx="${x(i)}" cy="${yB(p.b)}" r="${n > 40 ? 2 : 3}" fill="#f59e0b" ${tip(`${p.t} · ${labels[1]}: ${money(p.b)} · ${labels[0]}: ${money(p.a)}`)}/>`).join('');
  const axis = pts.map((p, i) => i % step === 0 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="ch-ax">${esc(p.t)}</text>` : '').join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" preserveAspectRatio="xMidYMid meet">
    <line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" class="ch-base"/>
    <path d="${lineA}L${x(n - 1)} ${H - pad}L${x(0)} ${H - pad}Z" fill="rgba(0,195,179,.13)"/>
    <path d="${lineA}" fill="none" stroke="#00c3b3" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="${lineB}" fill="none" stroke="#f59e0b" stroke-width="2.2" stroke-dasharray="5 3" stroke-linejoin="round"/>
    ${dotsA}${dotsB}${axis}</svg>
    ${legend([[`${labels[0]} (สูงสุด ${money(maxA)})`, '#00c3b3'], [`${labels[1]} (สูงสุด ${money(maxB)})`, '#f59e0b']])}`;
}

function legend(items) {
  return `<div class="ch-legend">${items.map(([t, c]) =>
    `<span class="ch-leg"><i style="background:${c}"></i>${esc(t)}</span>`).join('')}</div>`;
}
function empty() { return `<div class="ch-empty">ยังไม่มีข้อมูล</div>`; }

/** tooltip ร่วม — เรียกครั้งเดียวต่อหน้า */
let wired = false;
export function wireCharts() {
  if (wired) return; wired = true;
  const el = document.createElement('div'); el.className = 'ch-tip'; el.style.display = 'none';
  document.body.appendChild(el);
  document.addEventListener('mouseover', (e) => {
    const t = e.target.closest('[data-tip]'); if (!t) return;
    el.textContent = t.getAttribute('data-tip'); el.style.display = 'block';
  });
  document.addEventListener('mousemove', (e) => {
    if (el.style.display === 'none') return;
    el.style.left = Math.min(e.clientX + 14, innerWidth - el.offsetWidth - 8) + 'px';
    el.style.top = (e.clientY + 16) + 'px';
  });
  document.addEventListener('mouseout', (e) => {
    if (e.target.closest('[data-tip]')) el.style.display = 'none';
  });
}
