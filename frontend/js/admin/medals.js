// js/admin/medals.js — เหรียญและคำชื่นชม: ตั้งเกณฑ์/ระดับ/ตรา/แต้ม · มอบ/ถอนเหรียญ · ตั้งค่าชื่นชม · ดูแลคำชื่นชม
import { rpc } from '../core/api.js';
import { L, esc, icon, num, ago, report, toast, modal, confirmBox, avatar, $, $$ } from '../core/ui.js';
import { medalSvg, TIERS, EMBLEMS, tierName } from '../core/medal.js';
import { head, table } from './common.js';

let D = null;

export default async function medalsAdmin(view) {
  view.innerHTML = head('trophy', L('เหรียญและคำชื่นชม', 'Medals & kudos'),
    `<button class="btn" id="mRun">${icon('refresh', 16)} ${L('ตรวจเหรียญทุกคนตอนนี้', 'Check everyone now')}</button>
     <button class="btn primary" id="mNew">${icon('plus', 16)} ${L('เพิ่มเหรียญ', 'New medal')}</button>`)
    + `<div class="tabs" id="mTabs"><button data-t="list" class="on">${L('เหรียญ', 'Medals')}</button><button data-t="set">${L('ตั้งค่า', 'Settings')}</button>
       <button data-t="kudos">${L('คำชื่นชม', 'Kudos')}</button><button data-t="recent">${L('มอบล่าสุด', 'Recent awards')}</button><button data-t="stars">⭐ ${L('ดาวเด่นประจำเดือน', 'Stars of the month')}</button></div>
       <div id="mBody"><div class="skel" style="height:300px"></div></div>`;
  const show = async (t) => {
    $$('#mTabs button', view).forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    const body = $('#mBody', view);
    if (t === 'kudos') return kudosTab(body);
    if (t === 'stars') return starsTab(body);
    const r = await rpc('adm_medals'); if (!report(r)) return; D = r.data;
    if (t === 'set') return settingsTab(body);
    if (t === 'recent') return recentTab(body);
    return listTab(body, () => show('list'));
  };
  $('#mTabs', view).onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) show(b.dataset.t); };
  $('#mNew', view).onclick = () => editMedal({ kind: 'missions_done', tier: 'bronze', emblem: 'medal', threshold: 10, points: 10, active: true }, () => show('list'));
  $('#mRun', view).onclick = async (e) => {
    e.target.disabled = true;
    const r = await rpc('adm_medals_run'); e.target.disabled = false;
    if (report(r)) toast(L(`มอบเพิ่ม ${r.data.medals} เหรียญ ให้ ${r.data.people} คน`, `${r.data.medals} medals to ${r.data.people} people`));
  };
  show('list');
}

const kindLabel = (k) => { const x = D.kinds.find((y) => y.kind === k); return x ? L(x.label_th, x.label_en) : k; };
const unit = (k) => { const x = D.kinds.find((y) => y.kind === k); return x ? L(x.unit_th, x.unit_en) : ''; };

function listTab(body, reload) {
  const groups = D.kinds.map((k) => ({ k, items: D.items.filter((m) => m.kind === k.kind) })).filter((g) => g.items.length);
  body.innerHTML = `<p class="muted small">${L('เหรียญอัตโนมัติ: ระบบมอบให้เองเมื่อถึงเกณฑ์ (ตอนเปิดแอป · ตอนชื่นชม · ทุกชั่วโมง) · แบบ "แอดมินมอบให้" ใช้กับใบเซอร์/งานพิเศษ',
    'Automatic medals are awarded when the goal is reached; "Awarded by admin" medals are given manually.')}</p>`
    + groups.map((g) => `<section class="card pad" style="margin-top:14px"><p class="card-title">${esc(L(g.k.label_th, g.k.label_en))}</p>
      <div class="adm-medals">${g.items.map((m) => `<div class="adm-medal ${m.active ? '' : 'off'}">
        ${medalSvg(m, 54, !m.active)}
        <div class="grow"><b>${esc(m.name_th)}</b>${m.active ? '' : ` <span class="tag">${L('ปิด', 'Off')}</span>`}
          <small class="muted" style="display:block">${esc(tierName(m.tier))} · ${m.kind === 'manual' ? L('แอดมินมอบ', 'manual') : `${num(m.threshold)} ${esc(unit(m.kind))}`} · +${num(m.points)} ${L('แต้ม', 'pts')}</small>
          <small class="muted">${L(`มี ${num(m.holders)} คน`, `${num(m.holders)} holders`)}</small></div>
        <div class="col-btns"><button class="btn sm" data-edit="${m.id}">${icon('edit', 14)}</button>
          <button class="btn sm ghost" data-hold="${m.id}" title="${L('คนที่ได้ / มอบ', 'Holders / award')}">${icon('users', 14)}</button></div></div>`).join('')}</div></section>`).join('');
  body.onclick = (e) => {
    const ed = e.target.closest('[data-edit]'); if (ed) return editMedal(D.items.find((m) => String(m.id) === ed.dataset.edit), reload);
    const h = e.target.closest('[data-hold]'); if (h) return holders(D.items.find((m) => String(m.id) === h.dataset.hold), reload);
  };
}

function editMedal(m, after) {
  const st = { ...m };
  const isNew = !m.id;
  modal({
    title: isNew ? L('เหรียญใหม่', 'New medal') : L('แก้ไขเหรียญ', 'Edit medal'), wide: true,
    body: `<div class="hp-grid"><form id="mf" class="stack">
      <label class="f"><span>${L('ชื่อ (ไทย) *', 'Name (TH) *')}</span><input class="input" name="name_th" maxlength="60" value="${esc(st.name_th)}"></label>
      <label class="f"><span>${L('ชื่อ (อังกฤษ)', 'Name (EN)')}</span><input class="input" name="name_en" maxlength="60" value="${esc(st.name_en)}"></label>
      <label class="f"><span>${L('ได้เมื่อ', 'Earned when')}</span><select class="input" name="kind">${D.kinds.map((k) => `<option value="${k.kind}" ${st.kind === k.kind ? 'selected' : ''}>${esc(L(k.label_th, k.label_en))}</option>`).join('')}</select></label>
      <div class="row"><label class="f grow"><span>${L('เกณฑ์ (ถึงกี่', 'Goal (')}<b id="un">${esc(unit(st.kind))}</b>)</span><input class="input" type="number" min="0" name="threshold" value="${esc(st.threshold ?? 1)}"></label>
        <label class="f grow"><span>${L('แต้มที่ได้', 'Points')}</span><input class="input" type="number" min="0" name="points" value="${esc(st.points ?? 0)}"></label>
        <label class="f" style="width:90px"><span>${L('ลำดับ', 'Sort')}</span><input class="input" type="number" name="sort" value="${esc(st.sort ?? 0)}"></label></div>
      <div class="f"><span class="small bold">${L('ระดับ', 'Tier')}</span><div class="row wrap" id="tierPick">${Object.keys(TIERS).map((t) => `<button type="button" class="chip ${st.tier === t ? 'on' : ''}" data-tier="${t}">${esc(tierName(t))}</button>`).join('')}</div></div>
      <div class="f"><span class="small bold">${L('ตรา', 'Emblem')}</span><div class="emblem-pick" id="emPick">${Object.keys(EMBLEMS).map((k) => `<button type="button" class="${st.emblem === k ? 'on' : ''}" data-em="${k}" title="${k}">${medalSvg({ tier: st.tier, emblem: k }, 34)}</button>`).join('')}</div></div>
      <label class="check f"><input type="checkbox" name="active" ${st.active !== false ? 'checked' : ''}> ${L('เปิดใช้', 'Active')}</label>
      <label class="check f"><input type="checkbox" name="yearly" ${st.yearly ? 'checked' : ''}> ${L('เหรียญรายปี (มอบแล้วหมดอายุสิ้นปี เช่น ไม่ขาดไม่ลา)', 'Yearly (expires at year end, e.g. perfect attendance)')}</label>
      ${isNew ? `<label class="check f"><input type="checkbox" name="retro_points"> ${L('คนที่ถึงเกณฑ์อยู่แล้ว ให้แต้มด้วย (ไม่ติ๊ก = ได้เหรียญ แต่ไม่ได้แต้มย้อนหลัง)', 'Give points to people who already qualify')}</label>` : ''}
    </form><div class="t-center"><p class="small bold">${L('ตัวอย่าง', 'Preview')}</p><div id="mPrev" class="medal-prev"></div></div></div>`,
    actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost' }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (mm) => {
      read(mm);
      if (!st.name_th) { toast(L('ใส่ชื่อเหรียญ', 'Name required'), 'bad'); return false; }
      const r = await rpc('adm_medal_save', { p_data: { ...st, id: st.id || '' } });
      if (!report(r)) return false;
      toast(r.data.awarded_now ? L(`บันทึกแล้ว · มอบให้คนที่ถึงเกณฑ์ ${r.data.awarded_now} คน`, `Saved · awarded to ${r.data.awarded_now}`) : L('บันทึกแล้ว', 'Saved'));
      after();
    } }],
    onOpen: (mm) => {
      const draw = () => {
        read(mm);
        mm.querySelector('#mPrev').innerHTML = `${medalSvg(st, 120, st.active === false)}<b>${esc(st.name_th || '')}</b><small class="muted">${esc(tierName(st.tier))} · +${num(st.points || 0)}</small>`;
        mm.querySelector('#un').textContent = unit(st.kind);
        $$('#tierPick .chip', mm).forEach((c) => c.classList.toggle('on', c.dataset.tier === st.tier));
        $$('#emPick button', mm).forEach((b) => { b.classList.toggle('on', b.dataset.em === st.emblem); b.innerHTML = medalSvg({ tier: st.tier, emblem: b.dataset.em }, 34); });
      };
      mm.querySelector('#mf').addEventListener('input', draw);
      mm.querySelector('#tierPick').onclick = (e) => { const c = e.target.closest('[data-tier]'); if (c) { st.tier = c.dataset.tier; draw(); } };
      mm.querySelector('#emPick').onclick = (e) => { const c = e.target.closest('[data-em]'); if (c) { st.emblem = c.dataset.em; draw(); } };
      draw();
    },
  });
  function read(mm) {
    const f = mm.querySelector('#mf'); if (!f) return;
    for (const k of ['name_th', 'name_en', 'kind']) st[k] = f.querySelector(`[name="${k}"]`).value.trim();
    for (const k of ['threshold', 'points', 'sort']) st[k] = Number(f.querySelector(`[name="${k}"]`).value || 0);
    st.active = f.querySelector('[name="active"]').checked;
    st.yearly = f.querySelector('[name="yearly"]').checked;
    const rp = f.querySelector('[name="retro_points"]'); if (rp) st.retro_points = rp.checked;
  }
}

async function holders(m, after) {
  const r = await rpc('adm_medal_holders', { p_medal_id: m.id });
  if (!report(r)) return;
  const SRC = { auto: L('อัตโนมัติ', 'auto'), backfill: L('ย้อนหลัง (ไม่มีแต้ม)', 'backfill'), admin: L('แอดมินมอบ', 'admin') };
  modal({
    title: `${m.name_th} · ${L(`${r.data.items.length} คน`, `${r.data.items.length} people`)}`, wide: true,
    body: `<form class="row" id="aw" style="margin-bottom:12px"><input class="input grow" name="emp" placeholder="${L('รหัสพนักงาน', 'Employee ID')}" required>
        <input class="input grow" name="note" maxlength="200" placeholder="${L('หมายเหตุ เช่น ผ่านอบรม GMP', 'Note')}">
        <button class="btn primary" type="submit">${icon('trophy', 16)} ${L('มอบเหรียญ', 'Award')}</button></form>
      ${table([L('พนักงาน', 'Employee'), L('เมื่อ', 'When'), L('ได้จาก', 'Source'), L('แต้ม', 'Pts'), ''],
        r.data.items.map((x) => [`<span class="row">${avatar(x.avatar, x.name, 28)} ${esc(x.name)} <small class="muted">${esc(x.emp_id)}</small></span>`,
          esc(ago(x.awarded_at)), esc(SRC[x.source] || x.source) + (x.note ? `<br><small class="muted">${esc(x.note)}</small>` : ''), num(x.points),
          `<button class="btn sm ghost" data-rv="${esc(x.emp_id)}">${L('ถอน', 'Revoke')}</button>`]), L('ยังไม่มีใครได้', 'Nobody yet'))}`,
    onOpen: (mm, close) => {
      mm.querySelector('#aw').onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target;
        const rr = await rpc('adm_medal_award', { p_emp: f.emp.value.trim(), p_medal_id: m.id, p_note: f.note.value.trim() || null });
        if (report(rr, L('มอบแล้ว', 'Awarded'))) { close(); after(); }
      };
      mm.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-rv]'); if (!b) return;
        if (!await confirmBox(L('ถอนเหรียญ?', 'Revoke medal?'), L('แต้มที่ได้ไปแล้วจะไม่ถูกหักคืน (ถ้าต้องหัก ใช้ปรับแต้มในหน้าพนักงาน)', 'Points already given are not taken back'))) return;
        if (report(await rpc('adm_medal_revoke', { p_emp: b.dataset.rv, p_medal_id: m.id }), L('ถอนแล้ว', 'Revoked'))) { close(); after(); }
      });
    },
  });
}

function settingsTab(body) {
  const s = D.settings;
  body.innerHTML = `<div class="card pad" style="max-width:640px"><form id="sf" class="stack">
    <label class="check f"><input type="checkbox" name="medals_enabled" ${s.medals_enabled !== false ? 'checked' : ''}> ${L('เปิดระบบเหรียญ (ปิด = หยุดมอบเหรียญใหม่ เหรียญเดิมยังแสดง)', 'Medals on (off = stop awarding)')}</label>
    <label class="f"><span>${L('ชื่นชมเพื่อนได้กี่ครั้งต่อวัน (ต่อคน · คนเดิมวันละ 1 ครั้ง)', 'Kudos per person per day')}</span><input class="input" type="number" min="1" max="50" name="kudos_daily_limit" value="${esc(s.kudos_daily_limit)}"></label>
    <label class="f"><span>${L('แต้มที่ผู้ถูกชื่นชมได้ต่อครั้ง (0 = ไม่ให้แต้ม นับเหรียญอย่างเดียว)', 'Points per kudos received (0 = none)')}</span><input class="input" type="number" min="0" max="1000" name="kudos_points" value="${esc(s.kudos_points)}"></label>
    <p class="muted small">${icon('info', 14)} ${L('ถ้าให้แต้มกับคำชื่นชม ควรจำกัดครั้งต่อวันให้น้อย กันการชื่นชมกันไปมาเพื่อปั่นแต้ม', 'If kudos give points, keep the daily limit low to avoid point farming')}</p>
    <div class="row"><span class="grow"></span><button class="btn primary" type="submit">${icon('check', 16)} ${L('บันทึก', 'Save')}</button></div></form></div>`;
  $('#sf', body).onsubmit = async (e) => {
    e.preventDefault(); const f = e.target;
    report(await rpc('adm_medal_settings', { p_value: { medals_enabled: f.medals_enabled.checked, kudos_daily_limit: Number(f.kudos_daily_limit.value), kudos_points: Number(f.kudos_points.value) } }), L('บันทึกแล้ว', 'Saved'));
  };
}

function recentTab(body) {
  body.innerHTML = `<div class="card">${table([L('เมื่อ', 'When'), L('พนักงาน', 'Employee'), L('เหรียญ', 'Medal'), L('แต้ม', 'Pts')],
    D.recent.map((x) => [esc(ago(x.at)), `<span class="row">${avatar(x.emp.avatar, x.emp.name, 28)} ${esc(x.emp.name)}</span>`,
      `<span class="row">${medalSvg({ tier: x.tier, emblem: x.emblem }, 26)} ${esc(x.medal)}</span>`, num(x.points)]), L('ยังไม่มี', 'None yet'))}</div>`;
}

async function kudosTab(body) {
  const r = await rpc('adm_kudos', { p_limit: 200 });
  if (!report(r)) return;
  body.innerHTML = `<div class="card">${table([L('เมื่อ', 'When'), L('จาก', 'From'), L('ถึง', 'To'), L('ข้อความ', 'Message'), ''],
    r.data.items.map((k) => [esc(ago(k.at)), esc(k.from.name), esc(k.to.name), `<span style="white-space:pre-line">${esc(k.message)}</span>`,
      `<button class="btn sm ghost" data-del="${k.id}">${icon('trash', 14)} ${L('ลบ', 'Delete')}</button>`]), L('ยังไม่มีคำชื่นชม', 'No kudos yet'))}</div>`;
  body.onclick = async (e) => {
    const d = e.target.closest('[data-del]'); if (!d) return;
    if (!await confirmBox(L('ลบคำชื่นชมนี้?', 'Delete this kudos?'), L('จะหายจากโปรไฟล์ของผู้รับ (มีบันทึกใน log)', 'Removed from the profile (kept in the log)'))) return;
    if (report(await rpc('adm_kudos_delete', { p_id: Number(d.dataset.del) }), L('ลบแล้ว', 'Deleted'))) kudosTab(body);
  };
}

/** ดาวเด่นประจำเดือน: แอดมินกำหนดแต้มรางวัลเอง (0 = แจ้งเตือนอย่างเดียว) + มอบย้อนหลังรายคน */
async function starsTab(body) {
  const r = await rpc('adm_stars'); if (!report(r)) return;
  const d = r.data, rw = d.reward || {};
  body.innerHTML = `<div class="card pad" style="max-width:720px">
      <p class="card-title">${L('รางวัลอัตโนมัติ', 'Automatic reward')}</p>
      <p class="muted small">${L('ทุกวันที่ 1 ระบบเลือกท็อป 3 แต้มของเดือนก่อน (เฉพาะพนักงานทั่วไป) แล้วแจ้งเตือน · ใส่ 0 = แจ้งเตือนอย่างเดียว ไม่แจกแต้ม',
        'On the 1st, the top 3 earners of last month (regular staff) are picked and notified · 0 = notify only, no points')}</p>
      <div class="row wrap" style="gap:12px">${[1, 2, 3].map((k) => `<label class="f" style="margin:0;width:140px"><span>${['🥇', '🥈', '🥉'][k - 1]} ${L('อันดับ', 'Rank')} ${k}</span>
        <input class="input" type="number" min="0" max="10000" step="1" id="rw${k}" value="${Number(rw[k] || 0)}"></label>`).join('')}
        <button class="btn primary" id="rwSave" style="align-self:flex-end">${L('บันทึก', 'Save')}</button></div></div>
    <div class="card pad" style="margin-top:var(--gap)"><p class="card-title">${L('ดาวเด่นที่ผ่านมา', 'Past stars')}</p>
      ${d.months.length ? d.months.map((m) => `<p class="inbox-day">${esc(new Date(m.month).toLocaleDateString(L('th-TH', 'en-GB'), { month: 'long', year: 'numeric' }))}</p>
        ${m.items.map((x) => `<div class="list-item"><span class="rank-no top${x.rank}">${x.rank}</span>${avatar(x.avatar, x.name, 34)}
          <div class="grow"><a href="#/user/${encodeURIComponent(x.emp_id)}" class="ud-rowlink"><b>${esc(x.name)}</b></a><br><small class="muted">${esc(x.dept_th || '')} · ${num(x.points)} ${L('แต้มในเดือนนั้น', 'pts that month')}</small></div>
          ${x.awarded_points ? `<span class="tag ok">+${num(x.awarded_points)} ${L('มอบแล้ว', 'awarded')}</span>`
            : `<input class="input" type="number" min="1" max="10000" style="width:96px;height:34px" data-pts="${m.month}|${x.rank}" placeholder="${L('แต้ม', 'pts')}"><button class="btn sm" data-award="${m.month}|${x.rank}">${L('มอบแต้ม', 'Award')}</button>`}</div>`).join('')}`).join('')
        : `<div class="ch-empty">${L('ยังไม่มีดาวเด่น (คำนวณครั้งแรกวันที่ 1 ของเดือนหน้า)', 'No stars yet (first run on the 1st of next month)')}</div>`}</div>`;
  body.onclick = async (e) => {
    if (e.target.closest('#rwSave')) {
      const v = { 1: Number($('#rw1', body).value) || 0, 2: Number($('#rw2', body).value) || 0, 3: Number($('#rw3', body).value) || 0 };
      if (report(await rpc('adm_stars_reward_set', { p_value: v }), L('บันทึกแล้ว — ใช้กับเดือนถัดไป', 'Saved — applies from next month'))) starsTab(body);
      return;
    }
    const b = e.target.closest('[data-award]'); if (!b) return;
    const [month, rank] = b.dataset.award.split('|');
    const pts = Number(body.querySelector(`[data-pts="${b.dataset.award}"]`).value);
    if (!(pts >= 1 && pts <= 10000)) return toast(L('ใส่แต้ม 1–10,000', 'Enter 1–10,000 points'), 'bad');
    if (!(await confirmBox(L('มอบแต้มดาวเด่น?', 'Award star points?'), L(`+${pts} แต้ม (มอบได้ครั้งเดียว)`, `+${pts} pts (one time only)`), L('มอบ', 'Award')))) return;
    if (report(await rpc('adm_star_award', { p_month: month, p_rank: Number(rank), p_points: pts }), L('มอบแล้ว', 'Awarded'))) starsTab(body);
  };
}
