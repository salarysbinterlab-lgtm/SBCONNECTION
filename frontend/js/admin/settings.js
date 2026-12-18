// js/admin/settings.js — ค่าตั้งค่าระบบ (รอบ 9B): แบ่งตามระบบ · ช่องกรอกปกติ (ไม่ต้องพิมพ์ JSON)
//   ระดับ: 🟢 แอดมินแก้ได้ · 🔒 เฉพาะ dev · ⚙️ ระบบเขียนเอง (ดูอย่างเดียว) · ค่าที่มีหน้าเฉพาะ → ลิงก์ไปแก้ที่หน้านั้น (มีตัวตรวจค่า)
//   ค่าลับ (กุญแจ/hash) ไม่ส่งค่าจริงมาหน้าเว็บ — dev ตั้งค่าใหม่ทับได้อย่างเดียว · รหัสกลางเข้าครั้งแรก = dev
import { rpc } from '../core/api.js';
import { can } from '../core/state.js';
import { L, esc, icon, date, report, modal, $ } from '../core/ui.js';
import { head } from './common.js';

const GROUPS = [
  ['app', '📱', 'แอปและหน้าเข้าสู่ระบบ', 'App & sign-in page', /^(app|ui)\./],
  ['points', '🪙', 'แต้ม', 'Points', /^points\./],
  ['medals', '🏅', 'เหรียญ คำชื่นชม ดาวเด่น', 'Medals, kudos, stars', /^(medals\.enabled|kudos\.|stars\.)/],
  ['fire', '🔥', 'ไฟแชทและน้องกระต่าย', 'Chat fire & bunny', /^(fire|bunny)\./],
  ['games', '🎡', 'เกม', 'Games', /^games?\./],
  ['home', '🏠', 'หน้าแรก', 'Home page', /^home\./],
  ['hr', '🧑‍💼', 'HR และพนักงานใหม่', 'HR & onboarding', /^(hr|onboarding)\./],
  ['chat', '💬', 'แชท', 'Chat', /^chat\./],
  ['auth', '🔐', 'เข้าสู่ระบบ รหัสผ่าน session', 'Sign-in, passwords, sessions', /^(auth|session)\./],
  ['link', '🔗', 'เชื่อมระบบอื่น', 'Integrations', /^servicesit\./],
  ['system', '⚙️', 'ค่าที่ระบบเขียนเอง (ดูอย่างเดียว)', 'System-written (read only)', /./],
];
const PAGE = { fires: L('ไฟแชท', 'Chat fire'), games: L('เกม', 'Games'), homepage: L('จัดหน้าแรก', 'Home page'), hr: 'HR', medals: L('เหรียญและคำชื่นชม', 'Medals & kudos'), online: L('ออนไลน์ / ปิดปรับปรุง', 'Online / maintenance'), settings: L('รหัสเข้าครั้งแรก', 'First-login password') };
const LEVEL = { admin: ['ok', L('แอดมินแก้ได้', 'Admin')], dev: ['warn', L('เฉพาะ dev', 'Dev only')], system: ['', L('ระบบ', 'System')] };
const KEYNAME = { step: L('ไฟต่อ 1 ชุด', 'Fires per set'), sets: L('จำนวนชุด', 'Sets'), enabled: L('เปิดใช้', 'Enabled'), points: L('แต้ม', 'Points'),
  give_points: L('ให้แต้มบริษัท', 'Give company points'), every: L('ชนะครบทุกกี่ครั้ง', 'Every N wins'), daily_cap: L('แต้มสูงสุดต่อวัน', 'Max points per day'),
  same_opp: L('ชนะคนเดิมนับได้ต่อวัน', 'Counted wins vs same player per day'), min_sec: L('ยอมแพ้ก่อนกี่วิ ไม่นับ', 'Early forfeit (sec) not counted') };

const groupOf = (s) => (s.level === 'system' ? GROUPS[GROUPS.length - 1] : GROUPS.find((g) => g[4].test(s.key)) || GROUPS[GROUPS.length - 1]);
const show = (s) => {
  if (s.secret) return s.is_set ? `<span class="muted">•••••• ${L('(ตั้งค่าแล้ว)', '(set)')}</span>` : `<span class="muted">${L('(ยังไม่ตั้ง)', '(not set)')}</span>`;
  const v = s.value;
  if (typeof v === 'boolean') return v ? `<span class="tag ok">${L('เปิด', 'On')}</span>` : `<span class="tag">${L('ปิด', 'Off')}</span>`;
  if (v === null || v === '') return `<span class="muted">${L('(ว่าง)', '(empty)')}</span>`;
  if (typeof v === 'object') return Object.entries(v).map(([k, x]) => `<span class="cfg-kv"><small>${esc(KEYNAME[k] || k)}</small> ${esc(typeof x === 'object' ? JSON.stringify(x) : String(x))}</span>`).join('');
  return `<b>${esc(String(v))}</b>`;
};
// ช่องกรอกตามชนิด
const field = (id, v, label) => {
  const lab = label ? `<span>${esc(label)}</span>` : '';
  if (typeof v === 'boolean') return `<label class="check"><input type="checkbox" data-f="${id}" ${v ? 'checked' : ''}> ${label ? esc(label) : L('เปิดใช้', 'Enabled')}</label>`;
  if (typeof v === 'number') return `<label class="f">${lab}<input class="input" type="number" min="0" step="any" data-f="${id}" value="${esc(String(v))}"></label>`;
  if (typeof v === 'string') return `<label class="f">${lab}${v.length > 80 ? `<textarea class="input" rows="3" data-f="${id}">${esc(v)}</textarea>` : `<input class="input" data-f="${id}" value="${esc(v)}">`}</label>`;
  return `<label class="f">${lab}<textarea class="input" rows="3" data-f="${id}" data-json="1">${esc(JSON.stringify(v))}</textarea></label>`;
};
const readField = (el, orig) => {
  if (el.type === 'checkbox') return el.checked;
  if (typeof orig === 'number') return Number(el.value);
  if (el.dataset.json) return JSON.parse(el.value);
  return el.value;
};

export default async function settings(view) {
  const dev = can('auth.manage');
  view.innerHTML = head('cog', L('ตั้งค่าระบบ', 'System settings'), dev ? `<button class="btn" id="fp">${icon('lock', 16)} ${L('รหัสเข้าครั้งแรก', 'First-login password')}</button>` : '') +
    `<p class="muted small" style="margin:-6px 2px 12px">${L('🟢 แอดมินแก้ได้ · 🔒 เฉพาะ dev · ⚙️ ระบบเขียนเอง · ค่าที่มีหน้าเฉพาะ กดลิงก์ไปแก้ที่หน้านั้น (มีตัวตรวจค่า) · ทุกการแก้ถูกบันทึกในบันทึกกิจกรรม',
      '🟢 admin can edit · 🔒 dev only · ⚙️ system-written · settings with their own page link there · every change is logged')}</p><div id="list"><div class="card pad"><div class="skel"></div></div></div>`;
  let items = [];
  const load = async () => {
    const r = await rpc('adm_settings2');
    if (!report(r) || !view.isConnected) return;
    items = r.data.items;
    const by = new Map(GROUPS.map((g) => [g[0], []]));
    items.forEach((s) => by.get(groupOf(s)[0]).push(s));
    $('#list', view).innerHTML = GROUPS.filter((g) => by.get(g[0]).length).map((g) => `<details class="card pad cfg-group" ${g[0] === 'system' ? '' : 'open'}>
      <summary class="card-title">${g[1]} ${esc(L(g[2], g[3]))} <span class="muted small" style="font-weight:500">${by.get(g[0]).length}</span></summary>
      ${by.get(g[0]).map((s) => `<div class="cfg-row">
        <div class="grow"><div class="cfg-desc">${esc(s.description || s.key)}</div><code class="muted small">${esc(s.key)}</code>
          <span class="tag ${LEVEL[s.level]?.[0] || ''}">${LEVEL[s.level]?.[1] || s.level}</span><small class="muted"> · ${date(s.updated_at)}</small></div>
        <div class="cfg-val">${show(s)}</div>
        <div class="cfg-act">${s.editable ? `<button class="btn sm" data-k="${esc(s.key)}">${icon('edit', 14)} ${L('แก้', 'Edit')}</button>`
          : s.page && PAGE[s.page] ? (s.page === 'settings' ? '' : `<a class="btn sm ghost" href="#/${s.page}">${L('แก้ที่หน้า', 'Edit in')} ${esc(PAGE[s.page])} →</a>`)
          : `<span class="muted small">${icon('lock', 12)} ${s.level === 'system' ? L('ระบบ', 'System') : L('dev', 'Dev')}</span>`}</div></div>`).join('')}</details>`).join('');
  };

  view.addEventListener('click', async (e) => {
    if (e.target.closest('#fp')) {
      const st = await rpc('adm_first_password_stats');
      const info = st.ok ? `<div class="card pad" style="margin-bottom:12px;background:var(--soft)">
        <b>${L('สถานะปัจจุบัน', 'Current status')}</b>: ${st.data.is_set ? L('ตั้งรหัสกลางแล้ว', 'Set') : L('ยังไม่ตั้งรหัสกลาง', 'Not set')}
        · ${L(`รอใช้ First Pass ${st.data.waiting_count} คน`, `${st.data.waiting_count} waiting for First Pass`)}
        · ${L(`ตั้งรหัสเองแล้ว ${st.data.set_count} คน`, `${st.data.set_count} set own password`)}</div>` : '';
      return modal({ title: L('รหัสผ่านเข้าครั้งแรก (รหัสกลาง)', 'First-login password'),
        body: `${info}<p class="muted">${L('ใช้ได้เฉพาะพนักงานที่ยังไม่เคยตั้งรหัสเอง (ยกเว้นบัญชี admin และคนที่ตั้งรหัสผ่านแล้ว) เข้าแล้วต้องตั้งรหัสใหม่ทันที · ระบบเก็บแบบเข้ารหัส อ่านย้อนไม่ได้',
          'Only for employees who never set their own password (excludes admin and users with existing passwords); they must change it right away. Stored hashed.')}</p>
          <label class="f"><span>${L('รหัสใหม่ (6–32 ตัว A–Z a–z 0–9)', 'New password (6–32 A–Z a–z 0–9)')}</span><input class="input" id="v" maxlength="32" autocomplete="off"></label>`,
        actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => report(await rpc('adm_first_password_set', { p_plain: m.querySelector('#v').value.trim() }), L('บันทึกแล้ว', 'Saved')) || false }] });
    }
    const b = e.target.closest('[data-k]'); if (!b) return;
    const s = items.find((x) => x.key === b.dataset.k); if (!s) return;
    const obj = s.value && typeof s.value === 'object' && !Array.isArray(s.value);
    const body = s.secret ? `<label class="f"><span>${L('ค่าใหม่ (ค่าเดิมไม่แสดง)', 'New value (current value hidden)')}</span><input class="input" data-f="v" autocomplete="off" value=""></label>`
      : obj ? Object.entries(s.value).map(([k, v]) => field(k, v, KEYNAME[k] || k)).join('') : field('v', s.value, '');
    await modal({ title: s.description || s.key, body: `<p class="muted small"><code>${esc(s.key)}</code> · <span class="tag ${LEVEL[s.level]?.[0] || ''}">${LEVEL[s.level]?.[1]}</span></p>${body}`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
        let v;
        try {
          if (s.secret) { v = m.querySelector('[data-f="v"]').value.trim(); if (!v) return false; }
          else if (obj) { v = {}; m.querySelectorAll('[data-f]').forEach((el) => { v[el.dataset.f] = readField(el, s.value[el.dataset.f]); }); }
          else v = readField(m.querySelector('[data-f="v"]'), s.value);
        } catch { report({ ok: false, code: 'E_INVALID' }); return false; }
        if (!report(await rpc('adm_setting_save', { p_key: s.key, p_value: v }), L('บันทึกแล้ว', 'Saved'))) return false;
        load(); return true;
      } }] });
  });
  load();
}
