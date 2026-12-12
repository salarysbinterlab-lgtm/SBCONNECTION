// js/admin/fires.js — ไฟแชท: ระดับไฟ (เพิ่มได้ไม่จำกัด) · ตั้งค่าเตือน/โบนัส/เริ่มเห็นไฟ · คู่ไฟสูงสุด
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, report, toast, $, $$ } from '../core/ui.js';
import { head } from './common.js';
import { flameSvg } from '../core/fire.js';

export default async function firesAdmin(view) {
  let D = null; const del = [];
  view.innerHTML = head('star', L('ไฟแชท', 'Chat fire'))
    + `<p class="muted small" style="margin:-6px 2px 12px">${L('แชทส่วนตัวหากันทุกวัน (เว้นอาทิตย์) = +1 ดวง · แชร์ข่าว/ภารกิจแล้วเพื่อนเปิด/ส่งงาน = โบนัส (วันละครั้งต่อคู่) · ขาดวัน = กดกู้ได้ภายในวันนับถัดไป (โควต้าต่อคู่ต่อเดือน) ไม่กู้ = ดับ ตราคู่หาย น้องกระต่ายของคู่กลับเป็นไข่',
      'Both chat every day (Sundays skipped) = +1 · share news/missions and the friend opens/submits = bonus (once a day per pair) · miss a day = restore it by the next counted day (monthly quota per pair) or it goes out and the pair bunny turns back into an egg')}</p>
    <div id="box"><div class="card pad"><div class="skel"></div></div></div>`;

  const row = (t) => `<tr data-tid="${t.id ?? ''}">
    <td class="center">${flameSvg(t, 30, false)}</td>
    <td><input class="input" type="number" name="min_count" min="1" value="${t.min_count ?? ''}" style="width:96px"></td>
    <td><input class="input" name="name_th" maxlength="40" value="${esc(t.name_th || '')}" style="min-width:120px"></td>
    <td><input class="input" name="name_en" maxlength="40" value="${esc(t.name_en || '')}" style="min-width:110px"></td>
    <td><input class="input" type="color" name="color" value="${esc(t.color || '#ff7a1a')}" style="padding:2px;height:38px;width:52px">
        <input class="input" type="color" name="color2" value="${esc(t.color2 || '#ffd23f')}" style="padding:2px;height:38px;width:52px"></td>
    <td class="center"><label class="switch"><input type="checkbox" name="legend" ${t.legend ? 'checked' : ''}><span></span></label></td>
    <td class="center"><label class="switch"><input type="checkbox" name="badge" ${t.badge !== false ? 'checked' : ''}><span></span></label></td>
    <td class="center"><label class="switch"><input type="checkbox" name="active" ${t.active !== false ? 'checked' : ''}><span></span></label></td>
    <td class="small">${t.pairs != null ? num(t.pairs) : ''}</td>
    <td><button class="btn sm ghost" data-del title="${L('ลบ', 'Delete')}">${icon('trash', 14)}</button></td></tr>`;

  const paint = () => {
    const c = D.config || {};
    $('#box', view).innerHTML = `<div class="card pad"><p class="card-title">⚙️ ${L('ตั้งค่า', 'Settings')}<span class="spacer"></span><span class="muted small" style="font-weight:500">${L('คู่ที่ไฟติดตอนนี้', 'Pairs on fire now')} ${num(D.alive)} · ${L('น้องที่ฟักแล้ว', 'Hatched bunnies')} ${num(D.pets || 0)} · ${L('กู้ไฟเดือนนี้', 'Restores this month')} ${num(D.restores_month || 0)}</span></p>
        <div class="row wrap" style="gap:16px;align-items:end">
          <label class="f" style="width:170px"><span>${L('เริ่มเห็นไฟที่ (ดวง)', 'Show fire from')}</span><input class="input" type="number" min="1" max="30" id="cMin" value="${c.min_show ?? 3}"></label>
          <label class="f" style="width:170px"><span>${L('ไฟโบนัสจากการแชร์', 'Share bonus')}</span><input class="input" type="number" min="0" max="10" id="cBonus" value="${c.bonus ?? 2}"></label>
          <label class="f" style="width:190px"><span>${L('เตือนไฟใกล้ดับ ตั้งแต่ (โมง)', 'Remind from (hour)')}</span><input class="input" type="number" min="8" max="18" id="cHour" value="${c.remind_hour ?? 15}"></label>
          <label class="f" style="width:190px"><span>${L('กู้ไฟได้ (ครั้ง/คู่/เดือน)', 'Restores per pair / month')}</span><input class="input" type="number" min="0" max="10" id="cRest" value="${c.restores ?? 3}"></label></div></div>
      <div class="card pad" style="margin-top:var(--gap)"><p class="card-title">🔥 ${L('ระดับไฟ', 'Fire tiers')}<span class="spacer"></span><button class="btn sm" id="add">${icon('plus', 14)} ${L('เพิ่มระดับ', 'Add tier')}</button></p>
        <div class="table-wrap"><table class="t"><thead><tr><th></th><th>${L('ตั้งแต่ (ดวง)', 'From')}</th><th>${L('ชื่อ (ไทย)', 'Name (TH)')}</th><th>EN</th><th>${L('สีนอก / ใน', 'Colours')}</th>
          <th>Legend</th><th>${L('ตราคู่', 'Badge')}</th><th>${L('ใช้', 'On')}</th><th>${L('คู่', 'Pairs')}</th><th></th></tr></thead>
          <tbody id="tb">${D.tiers.map(row).join('')}</tbody></table></div>
        <p class="muted small" style="margin:8px 2px">${L('Legend = มีวงประกาย + ตรา SB · ตราคู่ = ขึ้นระดับแล้วทั้งคู่ได้ตรา (โชว์ในโปรไฟล์ทั้งบริษัทเห็น)', 'Legend = sparkle ring + SB mark · Badge = both get a pair badge shown on profiles')}</p>
        <button class="btn primary" id="save">${icon('check', 16)} ${L('บันทึก', 'Save')}</button></div>
      ${D.top.length ? `<div class="card pad" style="margin-top:var(--gap)"><p class="card-title">🏆 ${L('คู่ไฟสูงสุดตอนนี้', 'Top fire pairs')}</p>
        <div class="table-wrap"><table class="t"><tbody>${D.top.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.a)} ↔ ${esc(x.b)}</td><td><b>${num(x.count)}</b> ${L('ดวง', '')}</td><td class="small muted">${L('เริ่ม', 'since')} ${date(x.started_on)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
  };
  const load = async () => { const r = await rpc('adm_fire'); if (!report(r) || !view.isConnected) return; D = r.data; del.length = 0; paint(); };

  view.addEventListener('input', (e) => {
    const tr = e.target.closest('tr[data-tid]'); if (!tr) return;
    const v = (n) => $(`[name=${n}]`, tr);
    tr.cells[0].innerHTML = flameSvg({ color: v('color').value, color2: v('color2').value, legend: v('legend').checked }, 30);
  });
  view.addEventListener('change', (e) => { if (e.target.name === 'legend') e.target.dispatchEvent(new Event('input', { bubbles: true })); });
  view.addEventListener('click', async (e) => {
    if (e.target.closest('#add')) { $('#tb', view).insertAdjacentHTML('beforeend', row({ name_th: '', color: '#ef4444', color2: '#fecaca', badge: true, active: true })); return; }
    const d = e.target.closest('[data-del]');
    if (d) { const tr = d.closest('tr'); if (tr.dataset.tid) del.push(Number(tr.dataset.tid)); tr.remove(); return; }
    if (e.target.closest('#save')) {
      const tiers = $$('tr[data-tid]', view).map((tr) => {
        const v = (n) => $(`[name=${n}]`, tr);
        return { id: tr.dataset.tid || null, min_count: Number(v('min_count').value), name_th: v('name_th').value, name_en: v('name_en').value,
          color: v('color').value, color2: v('color2').value, legend: v('legend').checked, badge: v('badge').checked, active: v('active').checked };
      });
      if (tiers.some((t) => !t.min_count || !t.name_th.trim())) return toast(L('ใส่จำนวนดวงและชื่อให้ครบทุกระดับ', 'Every tier needs a count and a name'), 'err');
      if (new Set(tiers.map((t) => t.min_count)).size !== tiers.length) return toast(L('จำนวนดวงซ้ำกัน', 'Duplicate counts'), 'err');
      const r = await rpc('adm_fire_save', { p_data: { config: { min_show: Number($('#cMin', view).value), bonus: Number($('#cBonus', view).value), remind_hour: Number($('#cHour', view).value), restores: Number($('#cRest', view).value) }, tiers, delete: del } });
      if (report(r, L('บันทึกแล้ว', 'Saved'))) load();
    }
  });
  load();
}
