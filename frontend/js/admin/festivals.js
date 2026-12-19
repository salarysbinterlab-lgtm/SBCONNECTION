// js/admin/festivals.js — ธีมเทศกาล: เปิด/ปิดทีละงาน · แก้วัน/ช่วงก่อนวัน/เอฟเฟกต์/สีพื้น/มาสคอต/คำทักทาย · วันรายปี (จันทรคติ) · ดูตัวอย่าง
import { rpc } from '../core/api.js';
import { L, esc, icon, date, report, modal, toast, $ } from '../core/ui.js';
import { head } from './common.js';
import { applyFestival, clearFestival } from '../core/festive.js';

const EFFECTS = () => [['none', L('ไม่มี (พื้นสีอย่างเดียว)', 'None (tint only)')], ['snow', L('หิมะตก ❄', 'Snow ❄')], ['petals', L('กลีบดอกไม้', 'Petals')],
  ['hearts', L('หัวใจ ❤', 'Hearts ❤')], ['water', L('หยดน้ำ 💧', 'Water drops 💧')], ['lanterns', L('โคมลอย 🏮', 'Lanterns 🏮')],
  ['fireworks', L('พลุ 🎆', 'Fireworks 🎆')], ['leaves', L('ใบไม้ร่วง 🍂', 'Leaves 🍂')], ['confetti', L('กระดาษสี 🎊', 'Confetti 🎊')], ['stars', L('ดาวระยิบ ✨', 'Twinkling stars ✨')]];
const RULES = () => [['fixed', L('วันที่เดิมทุกปี', 'Same date every year')], ['nth_weekday', L('วันในสัปดาห์ที่ N ของเดือน', 'Nth weekday of month')], ['yearly', L('ตามจันทรคติ (ใส่วันรายปี)', 'Lunar (set per year)')]];
const WD = () => [L('อาทิตย์', 'Sun'), L('จันทร์', 'Mon'), L('อังคาร', 'Tue'), L('พุธ', 'Wed'), L('พฤหัสฯ', 'Thu'), L('ศุกร์', 'Fri'), L('เสาร์', 'Sat')];
const opt = (list, v) => list.map(([k, t]) => `<option value="${k}" ${String(v ?? '') === String(k) ? 'selected' : ''}>${esc(t)}</option>`).join('');
const nums = (a, b, v) => Array.from({ length: b - a + 1 }, (_, i) => a + i).map((n) => `<option value="${n}" ${Number(v) === n ? 'selected' : ''}>${n}</option>`).join('');

export default async function festivalsAdmin(view) {
  let D = null;
  view.innerHTML = head('star', L('ธีมเทศกาล', 'Festival themes'))
    + `<p class="muted small" style="margin:-6px 2px 12px">${L('ช่วงก่อนถึงวัน แอปจะเปลี่ยนพื้นเป็นสีอ่อนของเทศกาล มีของลอยบางๆ และมาสคอตทักทาย พอหมดเทศกาลกลับปกติเอง · วันสำคัญทางศาสนา/ราชพิธีไม่มีของลอย · ช่วงทับกัน ลำดับน้อยกว่าชนะ',
      'Before each festival the app gets a soft tint, light effects and a greeting, then returns to normal · religious/royal days have no effects · when periods overlap, lower order wins')}</p>
    <div id="mwCard"></div><div id="now"></div><div class="card pad" id="list"><div class="skel"></div></div>`;

  const span = (x) => x ? (x.start === x.end ? date(x.start) : `${date(x.start)} – ${date(x.end)}`) : `<span class="tag warn">${L('ยังไม่มีวัน', 'No date')}</span>`;
  const load = async () => {
    const [r, mw] = await Promise.all([rpc('adm_festivals'), rpc('mood_weather')]);
    if (!report(r) || !view.isConnected) return;
    D = r.data;
    const w = mw.ok ? mw.data : { setting_on: true, enabled: false };
    const wOn = w.setting_on !== false;
    $('#mwCard', view).innerHTML = `<div class="card pad" style="margin-bottom:12px;border-left:4px solid var(--brand)">
      <div class="row wrap between" style="gap:10px">
        <div class="grow">
          <b>🌤️ ${L('ระบบสภาพอากาศรวมของบริษัท (Office Mood Weather)', 'Office Mood Weather Banner')}</b>
          <div class="small muted" style="margin-top:2px">${D.now
            ? `🎉 ${L('ขณะนี้มีธีมเทศกาลทำงานอยู่ — ระบบสภาพอากาศจะปิดอัตโนมัติและสลับกลับมาเมื่อหมดเทศกาล', 'Festival theme is active — Mood Weather auto-pauses until the festival ends')}`
            : wOn ? `${esc(w.icon || '🌤️')} ${esc(L(w.label_th || '', w.label_en || ''))} · ${L('พลังงานบวก', 'Positive')} <b>${w.positive_pct ?? 85}%</b>`
            : L('ปิดใช้งานอยู่ (แบนเนอร์จะแสดงแบบปกติ)', 'Disabled (normal banner)')}</div>
        </div>
        <label class="switch"><input type="checkbox" id="mwToggle" ${wOn ? 'checked' : ''} aria-label="Mood Weather"><span></span></label>
      </div>
    </div>`;
    $('#now', view).innerHTML = D.now ? `<div class="card pad fest-now" style="--fest:${esc(D.now.tint)}"><b>${esc(D.now.mascot || '')}</b> ${L('ตอนนี้แอปอยู่ในธีม', 'Now showing')}: <b>${esc(L(D.now.name_th, D.now.name_en || D.now.name_th))}</b>
        <span class="muted small">· ${esc(L(D.now.text_th, D.now.text_en || D.now.text_th))}</span></div>` : `<div class="card pad muted small">${L('ตอนนี้ไม่มีเทศกาล — แอปแสดงแบบปกติ', 'No festival right now — normal look')}</div>`;
    $('#list', view).innerHTML = `<div class="table-wrap"><table class="t"><thead><tr><th>${L('เทศกาล', 'Festival')}</th><th>${L('ปีนี้', 'This year')}</th><th>${L('ปีหน้า', 'Next year')}</th>
        <th>${L('เริ่มก่อน', 'Lead')}</th><th>${L('เอฟเฟกต์', 'Effect')}</th><th>${L('ลำดับ', 'Order')}</th><th>${L('เปิด', 'On')}</th><th></th></tr></thead><tbody>
      ${D.items.map((f) => `<tr class="${f.active ? '' : 'muted'}"><td><span class="fest-sw" style="background:${esc(f.tint)}"></span> <b>${esc(f.mascot || '')} ${esc(f.name_th)}</b>${f.solemn ? ` <span class="tag">${L('สงบ', 'Solemn')}</span>` : ''}</td>
        <td class="small">${span(f.this_year)}</td><td class="small">${span(f.next_year)}</td><td>${f.lead_days} ${L('วัน', 'd')}</td>
        <td class="small">${esc((EFFECTS().find((e) => e[0] === f.effect) || [, f.effect])[1])}</td><td>${f.sort}</td>
        <td><label class="switch"><input type="checkbox" data-on="${f.id}" ${f.active ? 'checked' : ''} aria-label="${esc(f.name_th)}"><span></span></label></td>
        <td style="white-space:nowrap"><button class="btn sm ghost" data-pv="${f.id}" title="${L('ดูตัวอย่าง', 'Preview')}">${icon('eye', 14)}</button> <button class="btn sm" data-e="${f.id}">${icon('edit', 14)}</button></td></tr>`).join('')}
      </tbody></table></div>
      <button class="btn" id="add" style="margin-top:12px">${icon('plus', 16)} ${L('เพิ่มวันสำคัญของบริษัท', 'Add a company day')}</button>`;
  };
  const save = (f, patch = {}) => rpc('adm_festival_save', { p_data: { ...f, ...patch } });

  const edit = (f) => modal({ title: f ? L('แก้ไขเทศกาล', 'Edit festival') : L('เพิ่มวันสำคัญ', 'Add a day'), wide: true,
    body: `<form id="ff">
      <div class="row wrap" style="gap:12px"><label class="f grow"><span>${L('ชื่อ (ไทย)', 'Name (Thai)')} *</span><input class="input" name="name_th" value="${esc(f?.name_th || '')}" placeholder="${L('เช่น วันครบรอบบริษัท', 'e.g. Company anniversary')}"></label>
        <label class="f grow"><span>${L('ชื่อ (อังกฤษ)', 'Name (English)')}</span><input class="input" name="name_en" value="${esc(f?.name_en || '')}"></label></div>
      <div class="row wrap" style="gap:12px"><label class="f grow"><span>${L('กำหนดวัน', 'Date rule')}</span><select class="input" name="rule">${opt(RULES(), f?.rule || 'fixed')}</select></label>
        <label class="f" style="width:110px"><span>${L('เดือน', 'Month')}</span><select class="input" name="month"><option value=""></option>${nums(1, 12, f?.month)}</select></label>
        <label class="f" style="width:100px" data-r="fixed"><span>${L('วันที่', 'Day')}</span><select class="input" name="day"><option value=""></option>${nums(1, 31, f?.day)}</select></label>
        <label class="f" style="width:130px" data-r="nth_weekday"><span>${L('วัน', 'Weekday')}</span><select class="input" name="weekday"><option value=""></option>${WD().map((w, i) => `<option value="${i}" ${f?.weekday === i ? 'selected' : ''}>${w}</option>`).join('')}</select></label>
        <label class="f" style="width:100px" data-r="nth_weekday"><span>${L('ที่ (1–5)', 'Nth')}</span><select class="input" name="nth"><option value=""></option>${nums(1, 5, f?.nth)}</select></label></div>
      <div class="row wrap" style="gap:12px" data-r="fixed"><label class="f" style="width:150px"><span>${L('ถึงเดือน (ถ้าหลายวัน)', 'Until month')}</span><select class="input" name="end_month"><option value=""></option>${nums(1, 12, f?.end_month)}</select></label>
        <label class="f" style="width:130px"><span>${L('ถึงวันที่', 'Until day')}</span><select class="input" name="end_day"><option value=""></option>${nums(1, 31, f?.end_day)}</select></label></div>
      <div data-r="yearly"><p class="card-title" style="margin:6px 0">${L('วันรายปี (ตามจันทรคติ)', 'Dates per year (lunar)')}</p>
        <div id="yd">${(f?.dates || []).map((d) => `<div class="row small" style="gap:8px;margin-bottom:4px"><b>${d.year}</b> ${date(d.start)}${d.end !== d.start ? ' – ' + date(d.end) : ''}
          <button type="button" class="btn sm ghost" data-ydel="${d.year}">${icon('x', 12)}</button></div>`).join('') || `<p class="muted small">${L('ยังไม่มี', 'None yet')}</p>`}</div>
        ${f ? `<div class="row wrap" style="gap:8px"><input class="input" type="number" id="yy" min="2024" max="2100" value="${new Date().getFullYear() + 1}" style="width:100px">
          <input class="input" type="date" id="ys" style="width:auto"><input class="input" type="date" id="ye" style="width:auto"><button type="button" class="btn sm" id="yadd">${L('บันทึกปีนี้', 'Save year')}</button></div>`
          : `<p class="muted small">${L('บันทึกเทศกาลก่อน แล้วค่อยใส่วันรายปี', 'Save first, then add yearly dates')}</p>`}</div>
      <div class="row wrap" style="gap:12px;margin-top:8px">
        <label class="f" style="width:150px"><span>${L('เริ่มธีมก่อนวันจริง (วัน)', 'Start before (days)')}</span><input class="input" type="number" min="0" max="60" name="lead_days" value="${f?.lead_days ?? 7}"></label>
        <label class="f grow"><span>${L('เอฟเฟกต์', 'Effect')}</span><select class="input" name="effect">${opt(EFFECTS(), f?.effect || 'none')}</select></label>
        <label class="f" style="width:120px"><span>${L('สีพื้น', 'Tint')}</span><input class="input" type="color" name="tint" value="${esc(f?.tint || '#e0f2fe')}" style="padding:2px;height:40px"></label>
        <label class="f" style="width:130px"><span>${L('มาสคอต (อีโมจิ)', 'Mascot (emoji)')}</span><input class="input" name="mascot" maxlength="16" value="${esc(f?.mascot || '')}" placeholder="🎅⛄"></label></div>
      <label class="f"><span>${L('ข้อความวันจริง (ไทย)', 'Greeting on the day (Thai)')}</span><input class="input" name="greet_th" value="${esc(f?.greet_th || '')}"></label>
      <label class="f"><span>${L('ข้อความวันจริง (อังกฤษ)', 'Greeting on the day (English)')}</span><input class="input" name="greet_en" value="${esc(f?.greet_en || '')}"></label>
      <label class="f"><span>${L('ข้อความก่อนถึงวัน (ไทย · ใช้ {n} แทนจำนวนวัน)', 'Before the day (Thai · {n} = days left)')}</span><input class="input" name="soon_th" value="${esc(f?.soon_th || '')}" placeholder="${L('อีก {n} วันจะถึง...', '{n} days to...')}"></label>
      <label class="f"><span>${L('ข้อความก่อนถึงวัน (อังกฤษ)', 'Before the day (English)')}</span><input class="input" name="soon_en" value="${esc(f?.soon_en || '')}"></label>
      <div class="row wrap" style="gap:14px"><label class="check f"><input type="checkbox" name="solemn" ${f?.solemn ? 'checked' : ''}> ${L('วันสงบ (ศาสนา/ราชพิธี: ไม่มีของลอย ไม่มีพลุ)', 'Solemn day (no effects, no confetti)')}</label>
        <label class="f" style="width:120px"><span>${L('ลำดับ', 'Order')}</span><input class="input" type="number" name="sort" value="${f?.sort ?? 50}"></label></div></form>`,
    onOpen: (m) => {
      const ruleSel = m.querySelector('[name=rule]');
      const sync = () => m.querySelectorAll('[data-r]').forEach((x) => { x.hidden = x.dataset.r !== ruleSel.value; });
      ruleSel.onchange = sync; sync();
      m.addEventListener('click', async (e) => {
        if (e.target.closest('#yadd')) {
          const y = Number(m.querySelector('#yy').value), s = m.querySelector('#ys').value, en = m.querySelector('#ye').value || s;
          if (!s) return toast(L('เลือกวันเริ่ม', 'Pick a start date'), 'bad');
          if (report(await rpc('adm_festival_date_set', { p_id: f.id, p_year: y, p_start: s, p_end: en }), L('บันทึกแล้ว', 'Saved'))) { m.closest('.modal-bg')?.remove(); await load(); edit(D.items.find((x) => x.id === f.id)); }
        }
        const yd = e.target.closest('[data-ydel]');
        if (yd && report(await rpc('adm_festival_date_set', { p_id: f.id, p_year: Number(yd.dataset.ydel), p_start: null }), L('ลบแล้ว', 'Removed'))) { m.closest('.modal-bg')?.remove(); await load(); edit(D.items.find((x) => x.id === f.id)); }
      });
    },
    actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
      const fm = m.querySelector('#ff'), g = (n) => fm.elements[n];
      const data = { id: f?.id, key: f?.key, active: f ? f.active : true };
      ['name_th', 'name_en', 'rule', 'month', 'day', 'end_month', 'end_day', 'weekday', 'nth', 'lead_days', 'effect', 'tint', 'mascot', 'greet_th', 'greet_en', 'soon_th', 'soon_en', 'sort']
        .forEach((k) => { data[k] = g(k).value; });
      data.solemn = g('solemn').checked;
      if (!data.name_th.trim()) { toast(L('ใส่ชื่อ', 'Enter a name'), 'bad'); return false; }
      if (data.rule === 'fixed' && (!data.month || !data.day)) { toast(L('เลือกเดือนและวันที่', 'Pick month and day'), 'bad'); return false; }
      if (data.rule === 'nth_weekday' && (!data.month || data.weekday === '' || !data.nth)) { toast(L('เลือกเดือน วัน และลำดับ', 'Pick month, weekday and nth'), 'bad'); return false; }
      if (!report(await save(data), L('บันทึกแล้ว', 'Saved'))) return false;
      load(); return true;
    } }] });

  view.addEventListener('change', async (e) => {
    if (e.target.id === 'mwToggle') {
      const ok = e.target.checked;
      if (!report(await rpc('adm_mood_weather_set', { p_enabled: ok }), ok ? L('เปิดระบบสภาพอากาศแล้ว (ปิดอัตโนมัติในวันเทศกาล)', 'Mood Weather enabled') : L('ปิดระบบสภาพอากาศแล้ว', 'Mood Weather disabled'))) e.target.checked = !ok;
      else load();
      return;
    }
    const on = e.target.closest('[data-on]'); if (!on) return;
    const f = D.items.find((x) => x.id === Number(on.dataset.on));
    if (!report(await save(f, { active: on.checked }), on.checked ? L('เปิดแล้ว', 'Enabled') : L('ปิดแล้ว', 'Disabled'))) on.checked = !on.checked;
    else load();
  });
  view.addEventListener('click', (e) => {
    if (e.target.closest('#add')) return edit(null);
    const ed = e.target.closest('[data-e]'); if (ed) return edit(D.items.find((x) => x.id === Number(ed.dataset.e)));
    const pv = e.target.closest('[data-pv]');
    if (pv) {
      const f = D.items.find((x) => x.id === Number(pv.dataset.pv));
      applyFestival({ key: f.key, name_th: f.name_th, name_en: f.name_en, effect: f.solemn ? 'none' : f.effect, tint: f.tint, mascot: f.mascot, solemn: f.solemn,
        phase: 'day', text_th: f.greet_th || f.name_th, text_en: f.greet_en || f.name_en }, { preview: true, nick: 'Preview' });
      toast(L('กำลังแสดงตัวอย่าง 10 วินาที', 'Previewing for 10 seconds'));
      setTimeout(clearFestival, 10000);
    }
  });
  load();
}
