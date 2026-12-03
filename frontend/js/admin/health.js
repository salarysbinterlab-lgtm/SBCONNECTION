// js/admin/health.js — สุขภาพระบบ: หน้าเว็บ / ฐานข้อมูล / Apps Script ต่อกันครบ และใช้ ID ชุดเดียวกัน
import { CONFIG } from '../core/config.js';
import { rpc } from '../core/api.js';
import { L, esc, icon, $ } from '../core/ui.js';
import { head } from './common.js';

const row = (ok, t, d) => `<div class="set-row"><span class="tag ${ok ? 'ok' : 'bad'}">${ok ? 'OK' : L('มีปัญหา', 'Problem')}</span><div class="grow"><h4>${esc(t)}</h4><p>${d}</p></div></div>`;

export default async function health(view) {
  view.innerHTML = head('shield', L('สุขภาพระบบ', 'System health'), `<button class="btn" id="re">${icon('refresh', 16)} ${L('ตรวจใหม่', 'Re-check')}</button>`) + '<div class="card pad" id="b"><div class="skel"></div></div>';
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
  };
  view.addEventListener('click', (e) => { if (e.target.closest('#re')) run(); });
  run();
}
