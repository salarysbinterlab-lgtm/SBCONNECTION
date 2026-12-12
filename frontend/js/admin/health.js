// js/admin/health.js — สุขภาพระบบ: หน้าเว็บ / ฐานข้อมูล / Apps Script ต่อกันครบ และใช้ ID ชุดเดียวกัน
import { CONFIG } from '../core/config.js';
import { rpc } from '../core/api.js';
import { can } from '../core/state.js';
import { L, esc, icon, num, $ } from '../core/ui.js';
import { head } from './common.js';

const row = (ok, t, d) => `<div class="set-row"><span class="tag ${ok ? 'ok' : 'bad'}">${ok ? 'OK' : L('มีปัญหา', 'Problem')}</span><div class="grow"><h4>${esc(t)}</h4><p>${d}</p></div></div>`;

export default async function health(view) {
  view.innerHTML = head('shield', L('สุขภาพระบบ', 'System health'), `<button class="btn" id="re">${icon('refresh', 16)} ${L('ตรวจใหม่', 'Re-check')}</button>`) + '<div class="card pad" id="b"><div class="skel"></div></div>' + (can('settings.manage') ? '<div class="card pad" id="dbs" style="margin-top:var(--gap)"></div>' : '');
  const run = async () => {
    $('#b', view).innerHTML = '<div class="skel"></div>';
    let ver = {}, gas = null;
    try { ver = await (await fetch('version.json', { cache: 'no-store' })).json(); } catch {}
    const db = await rpc('app_info', {}, { withToken: false });
    try { gas = await (await fetch(CONFIG.gasUrl)).json(); } catch { gas = null; }
    const same = gas?.ok && ver.ids_fingerprint && gas.data.ids_fingerprint === ver.ids_fingerprint;
    $('#b', view).innerHTML =
      row(true, L('หน้าเว็บ', 'Web app'), `${L('เวอร์ชัน', 'Version')} ${esc(ver.version || CONFIG.version)} · git ${esc(ver.git || '-')}`) +
      row(db.ok, L('ฐานข้อมูล (Supabase)', 'Database (Supabase)'), db.ok ? L('เชื่อมต่อได้', 'Connected') : esc(db.th || db.code)) +
      row(!!gas?.ok, 'Apps Script', gas?.ok ? `${L('เวอร์ชัน', 'Version')} ${esc(gas.data.version)} · ${gas.data.configured.supabase_key ? 'SUPABASE_SECRET_KEY ✓' : 'SUPABASE_SECRET_KEY ✗'} · ${gas.data.configured.sys_key ? 'SYS_KEY ✓' : 'SYS_KEY ✗'}` : L('ติดต่อไม่ได้', 'Unreachable')) +
      row(!!same, L('ID ตรงกันทุกระบบ', 'IDs match everywhere'), same ? L('หน้าเว็บกับ Apps Script ใช้ ID ชุดเดียวกัน', 'Web and Apps Script use the same IDs') : L('ลายนิ้วมือ ID ไม่ตรง — รัน PUSH.bat ใหม่', 'ID fingerprint mismatch — run PUSH.bat again'));
    if (can('settings.manage')) dbStats();
  };
  // สถิติฐานข้อมูล (dev): ขนาด + ตารางใหญ่สุด + คำสั่งที่ใช้เวลามากสุด (ถ้า Supabase เปิด pg_stat_statements)
  const dbStats = async () => {
    const box = $('#dbs', view); if (!box) return;
    const r = await rpc('adm_db_stats'); if (!r.ok || !view.isConnected) { box.hidden = true; return; }
    const d = r.data;
    box.innerHTML = `<p class="card-title">${icon('grid', 16)} ${L('ฐานข้อมูล', 'Database')} <span class="muted small" style="font-weight:500">${esc(d.db_size)}</span></p>
      <div class="table-wrap"><table class="t"><thead><tr><th>${L('ตาราง', 'Table')}</th><th>${L('แถว (ประมาณ)', 'Rows (approx.)')}</th><th>${L('ขนาด', 'Size')}</th></tr></thead>
      <tbody>${d.tables.map((t) => `<tr><td><code>${esc(t.table)}</code></td><td>${num(t.rows)}</td><td>${esc(t.size)}</td></tr>`).join('')}</tbody></table></div>
      ${d.statements ? `<p class="card-title" style="margin-top:14px">${L('คำสั่งที่ใช้เวลารวมมากสุด', 'Most expensive queries')}</p>
        <div class="table-wrap"><table class="t"><thead><tr><th>${L('คำสั่ง', 'Query')}</th><th>${L('ครั้ง', 'Calls')}</th><th>ms ${L('เฉลี่ย', 'avg')}</th><th>ms ${L('รวม', 'total')}</th></tr></thead>
        <tbody>${d.statements.map((q) => `<tr><td><code class="small">${esc(q.query)}</code></td><td>${num(q.calls)}</td><td>${q.mean_ms}</td><td>${num(Math.round(q.total_ms))}</td></tr>`).join('')}</tbody></table></div>`
        : `<p class="muted small">${L('ยังไม่เปิด pg_stat_statements ใน Supabase — เปิดได้ที่ Database → Extensions ถ้าอยากเห็นคำสั่งที่ช้า', 'pg_stat_statements is off — enable it in Supabase Database → Extensions to see slow queries')}</p>`}`;
  };
  view.addEventListener('click', (e) => { if (e.target.closest('#re')) run(); });
  run();
}
