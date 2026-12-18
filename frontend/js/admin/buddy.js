// js/admin/buddy.js — แอดมินวิเคราะห์คำถาม-คำตอบ SB Buddy และสอนคลังความรู้เพิ่มเติม
import { rpc } from '../core/api.js';
import { L, esc, icon, date, report, toast, modal, confirmBox, $ } from '../core/ui.js';
import { head, table } from './common.js';

export default async function buddyAdmin(view) {
  view.innerHTML = head('sparkle', L('น้อง SB Buddy (Q&A & คลังความรู้)', 'SB Buddy (Q&A & Knowledge Base)'),
    `<button class="btn primary" id="kbNew">${icon('plus', 16)} ${L('เพิ่มคลังความรู้', 'Add Q&A')}</button>`)
    + `<p class="muted small">${L('แชทฝั่งพนักงานจะล้างทุก 00:00 น. แต่ประวัติคำถาม-คำตอบทั้งหมดถูกเก็บไว้ที่นี่เพื่อวิเคราะห์และสอนให้น้อง SB Buddy ตอบเก่งขึ้น', 'User chats reset daily at 00:00, while all Q&A logs are kept here to analyze and teach SB Buddy')}</p>
      <div class="tabs" id="bdTabs"><button data-t="logs" class="on">${L('ประวัติการถาม-ตอบทั้งหมด', 'All Q&A Logs')}</button><button data-t="kb">${L('คลังความรู้ที่สอนไว้ (KB)', 'Knowledge Base')}</button></div>
      <div class="card pad" id="bdBody"><div class="skel" style="height:200px"></div></div>`;

  let tab = 'logs', data = { logs: [], kb: [] };
  const load = async () => {
    const r = await rpc('adm_buddy_logs', { p_limit: 100 });
    if (!report(r) || !view.isConnected) return;
    data = r.data;
    paint();
  };

  const paint = () => {
    const body = $('#bdBody', view);
    if (tab === 'logs') {
      body.innerHTML = table(
        [L('วัน/เวลา', 'Time'), L('พนักงาน', 'Employee'), L('คำถาม / คำตอบ', 'Question / Answer'), L('ผลประเมิน', 'Rating'), ''],
        (data.logs || []).map((l) => [
          `<small>${date(l.at, true)}</small>`,
          `<b>${esc(l.name)}</b><br><small class="muted">${esc(l.emp_id)}</small>`,
          `<b>Q:</b> ${esc(l.q)}<br><small class="muted"><b>A (${esc(l.source)}):</b> ${esc(String(l.a).slice(0, 160))}</small>`,
          l.helpful === true ? '<span class="tag ok">👍</span>' : l.helpful === false ? '<span class="tag bad">👎</span>' : '<span class="muted small">—</span>',
          `<button class="btn sm ghost" data-teach="${l.id}" title="${L('นำเข้าคลังความรู้เพื่อสอนน้อง', 'Save to KB')}">✨ ${L('สอนน้อง', 'Teach')}</button>`,
        ]),
        L('ยังไม่มีประวัติคำถาม', 'No Q&A logs yet')
      );
    } else {
      body.innerHTML = table(
        [L('คำสำคัญ', 'Keywords'), L('คำถาม / คำตอบที่สอนไว้', 'Q / A'), L('ถูกใช้', 'Hits'), ''],
        (data.kb || []).map((k) => [
          `<small>${esc(k.keywords || '-')}</small>`,
          `<b>${esc(k.question)}</b><br><small class="muted">${esc(String(k.answer).slice(0, 180))}</small>`,
          String(k.hits || 0),
          `<button class="btn sm" data-ed="${k.id}">${icon('edit', 14)}</button> <button class="btn sm ghost" data-del="${k.id}">${icon('trash', 14)}</button>`,
        ]),
        L('ยังไม่มีคลังความรู้', 'No KB items yet')
      );
    }
  };

  const openKb = (k = {}) => {
    modal({
      title: k.id ? L('แก้ไขคลังความรู้', 'Edit KB') : L('สอนคลังความรู้ให้น้อง SB Buddy', 'Teach SB Buddy'),
      wide: true,
      body: `<form id="kbf" class="stack">
        <label class="f"><span>${L('คำสำคัญ (คั่นด้วยเว้นวรรค เช่น ลาพักร้อน สวัสดิการ เบิก)', 'Keywords (space separated)')}</span><input class="input" name="keywords" value="${esc(k.keywords || '')}"></label>
        <label class="f"><span>${L('คำถามตัวอย่าง *', 'Sample question *')}</span><input class="input" name="question" value="${esc(k.question || '')}" required></label>
        <label class="f"><span>${L('คำตอบที่ถูกต้อง *', 'Correct answer *')}</span><textarea class="input" name="answer" rows="4" required>${esc(k.answer || '')}</textarea></label>
      </form>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost' }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (mm) => {
        const f = mm.querySelector('#kbf');
        const r = await rpc('adm_buddy_kb_save', { p_data: { id: k.id || '', keywords: f.keywords.value.trim(), question: f.question.value.trim(), answer: f.answer.value.trim(), active: true } });
        if (!report(r, L('บันทึกเข้าคลังความรู้แล้ว!', 'Saved to KB!'))) return false;
        load();
      } }],
    });
  };

  view.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-t]');
    if (t) { tab = t.dataset.t; view.querySelectorAll('#bdTabs button').forEach((b) => b.classList.toggle('on', b === t)); return paint(); }
    if (e.target.closest('#kbNew')) return openKb();
    const te = e.target.closest('[data-teach]');
    if (te) { const l = data.logs.find((x) => String(x.id) === te.dataset.teach); if (l) return openKb({ question: l.q, answer: l.a }); }
    const ed = e.target.closest('[data-ed]');
    if (ed) { const k = data.kb.find((x) => String(x.id) === ed.dataset.ed); if (k) return openKb(k); }
    const dl = e.target.closest('[data-del]');
    if (dl && await confirmBox(L('ลบรายการความรู้นี้?', 'Delete this KB entry?'))) {
      if (report(await rpc('adm_buddy_kb_delete', { p_id: Number(dl.dataset.del) }), L('ลบแล้ว', 'Deleted'))) load();
    }
  });
  load();
}
