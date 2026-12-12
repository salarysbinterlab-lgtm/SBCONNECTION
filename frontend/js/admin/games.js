// js/admin/games.js — เกม: วงล้อเสี่ยงโชค (เปิด/ปิด · โหมดวันละครั้ง/สะสม · 5 ช่องรางวัล + โอกาส) · ของที่ต้องมอบ · ควิซรายวัน (เปิด/ปิด · แต้ม · คลังคำถาม)
// ค่าเริ่มต้น: ปิดทั้งสองเกม — เปิดเมื่อพร้อม
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, ago, report, modal, toast, confirmBox, $, $$ } from '../core/ui.js';
import { head } from './common.js';

const KINDS = () => [['points', L('แต้ม', 'Points')], ['reward', L('ของรางวัลในร้าน (ตัดสต็อก)', 'Shop reward (uses stock)')], ['gift', L('ของจาก HR (มอบเอง)', 'HR gift (hand over)')], ['none', L('ไม่ได้อะไร (ลุ้นใหม่)', 'Nothing (try again)')]];
const opt = (list, v) => list.map(([k, t]) => `<option value="${esc(k)}" ${String(v ?? '') === String(k) ? 'selected' : ''}>${esc(t)}</option>`).join('');

export default async function gamesAdmin(view) {
  let D = null;
  view.innerHTML = head('star', L('เกม', 'Games'))
    + `<p class="muted small" style="margin:-6px 2px 12px">${L('ทั้งสองเกมปิดไว้เป็นค่าเริ่ม พนักงานจะเห็นการ์ด "เกมวันนี้" บนหน้าแรกเมื่อเปิดอย่างน้อย 1 เกม', 'Both games start off. Employees see a "Today\'s games" card on home once at least one is on')}</p>
    <div id="wheel"><div class="card pad"><div class="skel"></div></div></div>
    <div id="gifts" style="margin-top:var(--gap)"></div>
    <div id="quiz" style="margin-top:var(--gap)"></div>`;

  const load = async () => {
    const r = await rpc('adm_games'); if (!report(r) || !view.isConnected) return;
    D = r.data; paintWheel(); paintGifts(); paintQuiz();
  };

  // ── วงล้อ ───────────────────────────────────────────────────────────────────
  const pct = () => {
    const rows = $$('[data-slot]', view).map((tr) => Number($('[name=weight]', tr).value) || 0);
    const t = rows.reduce((a, b) => a + b, 0) || 1;
    $$('[data-slot]', view).forEach((tr, i) => { $('.w-pct', tr).textContent = `${(100 * rows[i] / t).toFixed(1)}%`; });
  };
  const kindUi = (tr) => {
    const k = $('[name=kind]', tr).value;
    $('[name=points]', tr).hidden = k !== 'points'; $('[name=reward_id]', tr).hidden = k !== 'reward';
  };
  const paintWheel = () => {
    const w = D.wheel || {};
    $('#wheel', view).innerHTML = `<div class="card pad"><p class="card-title">🎡 ${L('วงล้อเสี่ยงโชค', 'Lucky wheel')}<span class="spacer"></span>
        <span class="muted small" style="font-weight:500">${L('หมุนวันนี้', 'Spins today')} ${num(D.spins_today)}</span></p>
      <div class="row wrap" style="gap:16px;align-items:end;margin-bottom:12px">
        <label class="row" style="gap:8px"><label class="switch"><input type="checkbox" id="wOn" ${w.enabled ? 'checked' : ''}><span></span></label><b>${L('เปิดให้เล่น', 'Open to play')}</b></label>
        <label class="f"><span>${L('สิทธิ์หมุน', 'Spins')}</span><select class="input" id="wMode">${opt([['daily', L('วันละครั้ง (ไม่สะสม)', 'Once a day (no banking)')], ['accumulate', L('วันละครั้ง สะสมได้', 'Once a day, can bank')]], w.mode || 'daily')}</select></label>
        <label class="f" style="width:150px" id="wMaxBox"><span>${L('สะสมสูงสุด (ครั้ง)', 'Max banked')}</span><input class="input" type="number" min="1" max="30" id="wMax" value="${w.max_bank ?? 7}"></label></div>
      <div class="table-wrap"><table class="t"><thead><tr><th>#</th><th>${L('ชื่อช่อง (ไทย)', 'Label (Thai)')}</th><th>${L('อังกฤษ', 'English')}</th><th>${L('ประเภท', 'Type')}</th><th>${L('รางวัล', 'Prize')}</th>
        <th>${L('น้ำหนักโอกาส', 'Weight')}</th><th>${L('โอกาส', 'Chance')}</th><th>${L('สี', 'Colour')}</th></tr></thead><tbody>
        ${D.slots.map((s) => `<tr data-slot="${s.slot}"><td><b>${s.slot}</b></td>
          <td><input class="input" name="label_th" maxlength="40" value="${esc(s.label_th)}" style="min-width:130px"></td>
          <td><input class="input" name="label_en" maxlength="40" value="${esc(s.label_en || '')}" style="min-width:100px"></td>
          <td><select class="input" name="kind">${opt(KINDS(), s.kind)}</select></td>
          <td><input class="input" type="number" name="points" min="0" max="10000" value="${s.points}" style="width:100px" title="${L('แต้ม', 'Points')}">
            <select class="input" name="reward_id" style="min-width:150px"><option value="">${L('— เลือกของ —', '— pick —')}</option>${D.rewards.map((r) => `<option value="${r.id}" ${r.id === s.reward_id ? 'selected' : ''}>${esc(r.name)} (${L('เหลือ', 'stock')} ${r.stock})</option>`).join('')}</select></td>
          <td><input class="input" type="number" name="weight" min="0" max="1000" value="${s.weight}" style="width:90px"></td>
          <td class="w-pct small"></td>
          <td><input class="input" type="color" name="color" value="${esc(s.color)}" style="padding:2px;height:38px;width:56px"></td></tr>`).join('')}
      </tbody></table></div>
      <p class="muted small" style="margin:8px 2px">${L('โอกาส = น้ำหนักช่อง ÷ น้ำหนักรวม · ใส่ 0 = ไม่มีวันออก · ของในร้านที่สต็อกหมดจะไม่ถูกสุ่มอัตโนมัติ · ของในร้าน = สร้างรายการแลก (0 แต้ม) ให้ HR ดำเนินการเหมือนแลกปกติ · ของจาก HR = แจ้งเตือนผู้ดูแลของรางวัล แล้วกด "มอบแล้ว" ด้านล่าง',
        'Chance = weight ÷ total · 0 = never · out-of-stock shop items are skipped · shop reward creates a 0-point redemption for HR · HR gift notifies reward admins; mark it handed over below')}</p>
      <button class="btn primary" id="wSave">${icon('check', 16)} ${L('บันทึกวงล้อ', 'Save wheel')}</button></div>`;
    $$('[data-slot]', view).forEach(kindUi); pct();
    $('#wMaxBox', view).hidden = $('#wMode', view).value !== 'accumulate';
  };
  const saveWheel = async () => {
    const slots = $$('[data-slot]', view).map((tr) => ({ slot: Number(tr.dataset.slot), label_th: $('[name=label_th]', tr).value, label_en: $('[name=label_en]', tr).value,
      kind: $('[name=kind]', tr).value, points: Number($('[name=points]', tr).value) || 0, reward_id: $('[name=reward_id]', tr).value, weight: Number($('[name=weight]', tr).value) || 0, color: $('[name=color]', tr).value }));
    const on = $('#wOn', view).checked;
    if (on && !slots.some((s) => s.weight > 0)) return toast(L('ต้องมีอย่างน้อย 1 ช่องที่น้ำหนักมากกว่า 0', 'At least one slot needs weight > 0'), 'err');
    const r = await rpc('adm_wheel_save', { p_data: { enabled: on, mode: $('#wMode', view).value, max_bank: Number($('#wMax', view).value) || 7, slots } });
    if (report(r, on ? L('บันทึกแล้ว — วงล้อเปิดให้เล่น', 'Saved — wheel is open') : L('บันทึกแล้ว (วงล้อปิดอยู่)', 'Saved (wheel is off)'))) load();
  };

  // ── ของจาก HR ที่ต้องมอบ ─────────────────────────────────────────────────────────
  const paintGifts = () => {
    const g = D.gifts, wait = g.filter((x) => !x.fulfilled_at);
    $('#gifts', view).innerHTML = g.length ? `<div class="card pad"><p class="card-title">🎁 ${L('ของจาก HR ที่ได้จากวงล้อ', 'HR gifts won on the wheel')}
        ${wait.length ? `<span class="tag warn">${L('รอมอบ', 'To hand over')} ${wait.length}</span>` : ''}</p>
      <div class="table-wrap"><table class="t"><thead><tr><th>${L('พนักงาน', 'Employee')}</th><th>${L('ได้', 'Prize')}</th><th>${L('เมื่อ', 'When')}</th><th></th></tr></thead><tbody>
      ${g.map((x) => `<tr class="${x.fulfilled_at ? 'muted' : ''}"><td><b>${esc(x.name)}</b> <small class="muted">${esc(x.emp_id)} · ${esc(x.dept || '')}</small></td><td>${esc(x.label)}</td><td class="small">${ago(x.at)}</td>
        <td>${x.fulfilled_at ? `<span class="tag ok">${L('มอบแล้ว', 'Handed over')} ${date(x.fulfilled_at)}</span>` : `<button class="btn sm" data-ful="${x.id}">${icon('check', 14)} ${L('มอบแล้ว', 'Mark handed over')}</button>`}</td></tr>`).join('')}
      </tbody></table></div></div>` : '';
  };

  // ── ควิซ ────────────────────────────────────────────────────────────────────
  const paintQuiz = () => {
    const q = D.quiz || {}, today = D.today_question;
    $('#quiz', view).innerHTML = `<div class="card pad"><p class="card-title">🧠 ${L('ควิซรายวัน', 'Daily quiz')}</p>
      <div class="row wrap" style="gap:16px;align-items:end;margin-bottom:12px">
        <label class="row" style="gap:8px"><label class="switch"><input type="checkbox" id="qOn" ${q.enabled ? 'checked' : ''}><span></span></label><b>${L('เปิดให้เล่น', 'Open to play')}</b></label>
        <label class="f" style="width:160px"><span>${L('แต้มเมื่อตอบถูก', 'Points if correct')}</span><input class="input" type="number" min="0" max="1000" id="qPts" value="${q.points ?? 5}"></label>
        <button class="btn primary" id="qSave">${icon('check', 16)} ${L('บันทึก', 'Save')}</button><span class="spacer"></span>
        <button class="btn" id="qAdd">${icon('plus', 16)} ${L('เพิ่มคำถาม', 'Add question')}</button></div>
      <p class="muted small" style="margin:0 2px 8px">${L('คำถามที่ตั้งวันไว้จะขึ้นวันนั้น · ไม่ตั้งวัน = อยู่ในคลัง ระบบสุ่มให้ทั้งบริษัทได้ข้อเดียวกันในแต่ละวัน · ทุกคนตอบได้วันละครั้ง',
        'Dated questions show on that day · undated ones form a pool picked daily (same for everyone) · one answer per person per day')}</p>
      ${D.questions.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>${L('คำถาม', 'Question')}</th><th>${L('คำตอบ', 'Answer')}</th><th>${L('วัน', 'Day')}</th><th>${L('ตอบ/ถูก', 'Answers/correct')}</th><th></th></tr></thead><tbody>
        ${D.questions.map((x) => `<tr><td>${x.id === today ? `<span class="tag accent">${L('วันนี้', 'Today')}</span> ` : ''}${esc(x.question)}</td><td class="small">${esc(x.choices[x.answer])}</td>
          <td class="small">${x.day ? date(x.day) : `<span class="muted">${L('คลังสุ่ม', 'Pool')}</span>`}</td><td class="small">${num(x.answers)} / ${num(x.correct)}</td>
          <td style="white-space:nowrap"><button class="btn sm" data-qe="${x.id}">${icon('edit', 14)}</button> <button class="btn sm ghost" data-qx="${x.id}" title="${L('เก็บเข้าคลัง (ไม่ใช้แล้ว)', 'Archive')}">${icon('archive', 14)}</button></td></tr>`).join('')}
      </tbody></table></div>` : `<p class="muted small">${L('ยังไม่มีคำถาม — เพิ่มอย่างน้อย 1 ข้อก่อนเปิด', 'No questions yet — add at least one before opening')}</p>`}</div>`;
  };
  const saveQ = (x) => rpc('adm_quiz_question_save', { p_data: x });
  const editQ = (x) => modal({ title: x ? L('แก้ไขคำถาม', 'Edit question') : L('เพิ่มคำถาม', 'Add question'), wide: true,
    body: `<form id="qf">
      <label class="f"><span>${L('คำถาม', 'Question')} *</span><textarea class="input" name="question" rows="2" maxlength="300">${esc(x?.question || '')}</textarea></label>
      <label class="f"><span>${L('คำถาม (อังกฤษ)', 'Question (English)')}</span><input class="input" name="question_en" maxlength="300" value="${esc(x?.question_en || '')}"></label>
      <p class="card-title" style="margin:8px 0 4px">${L('ตัวเลือก (2–4 ข้อ) · กดวงกลมหน้าข้อที่ถูก', 'Choices (2–4) · tick the correct one')}</p>
      ${[0, 1, 2, 3].map((i) => `<div class="row" style="gap:8px;margin-bottom:6px"><input type="radio" name="answer" value="${i}" ${(x?.answer ?? 0) === i ? 'checked' : ''} aria-label="${L('ข้อถูก', 'Correct')} ${'ABCD'[i]}">
        <b>${'ABCD'[i]}</b><input class="input grow" name="c${i}" maxlength="120" value="${esc(x?.choices?.[i] || '')}" placeholder="${i < 2 ? L('จำเป็น', 'Required') : L('ไม่ใส่ก็ได้', 'Optional')}"></div>`).join('')}
      <label class="f"><span>${L('เฉลย/อธิบายสั้นๆ (โชว์หลังตอบ)', 'Explanation (shown after answering)')}</span><input class="input" name="reason" maxlength="300" value="${esc(x?.reason || '')}"></label>
      <label class="f" style="width:220px"><span>${L('ขึ้นวันที่ (ว่าง = คลังสุ่ม)', 'Show on (blank = pool)')}</span><input class="input" type="date" name="day" value="${esc(x?.day || '')}"></label></form>`,
    actions: [{ label: L('ยกเลิก', 'Cancel') }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
      const f = $('#qf', m);
      const ch = [0, 1, 2, 3].map((i) => f[`c${i}`].value.trim());
      let ans = Number(f.querySelector('[name=answer]:checked')?.value ?? 0);
      if (!ch[ans]) return toast(L('ข้อที่ติ๊กว่าถูกต้องมีข้อความ', 'The ticked choice needs text'), 'err'), false;
      const kept = ch.map((c, i) => [c, i]).filter(([c]) => c);
      ans = kept.findIndex(([, i]) => i === ans);
      const r = await saveQ({ id: x?.id, question: f.question.value, question_en: f.question_en.value, choices: kept.map(([c]) => c), answer: ans, reason: f.reason.value, day: f.day.value });
      if (!report(r, L('บันทึกแล้ว', 'Saved'))) return false; load();
    } }] });

  view.addEventListener('input', (e) => { if (e.target.name === 'weight') pct(); });
  view.addEventListener('change', (e) => {
    if (e.target.name === 'kind') kindUi(e.target.closest('tr'));
    if (e.target.id === 'wMode') $('#wMaxBox', view).hidden = e.target.value !== 'accumulate';
  });
  view.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.closest('#wSave')) return saveWheel();
    const f = t.closest('[data-ful]');
    if (f) { const r = await rpc('adm_wheel_fulfill', { p_id: Number(f.dataset.ful) }); if (report(r, L('บันทึกว่ามอบแล้ว', 'Marked as handed over'))) load(); return; }
    if (t.closest('#qSave')) {
      const on = $('#qOn', view).checked;
      if (on && !D.questions.length) return toast(L('เพิ่มคำถามก่อนเปิดควิซ', 'Add a question before opening the quiz'), 'err');
      const r = await rpc('adm_quiz_save', { p_data: { enabled: on, points: Number($('#qPts', view).value) || 0 } });
      if (report(r, on ? L('บันทึกแล้ว — ควิซเปิดให้เล่น', 'Saved — quiz is open') : L('บันทึกแล้ว (ควิซปิดอยู่)', 'Saved (quiz is off)'))) load();
      return;
    }
    if (t.closest('#qAdd')) return editQ(null);
    const qe = t.closest('[data-qe]'); if (qe) return editQ(D.questions.find((x) => x.id === Number(qe.dataset.qe)));
    const qx = t.closest('[data-qx]');
    if (qx) {
      const x = D.questions.find((q) => q.id === Number(qx.dataset.qx));
      if (!(await confirmBox(L('เก็บคำถามนี้?', 'Archive this question?'), L('คำถามจะไม่ถูกสุ่มอีก ประวัติคำตอบยังอยู่', 'It will no longer be picked; past answers stay')))) return;
      const r = await saveQ({ ...x, status: 'archived' }); if (report(r, L('เก็บแล้ว', 'Archived'))) load();
    }
  });
  load();
}
