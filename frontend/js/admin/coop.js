// js/admin/coop.js — 🚀 จัดการภารกิจทีม (Co-op Quest): เปิด/ปิด, ตั้งเป้าหมาย, โบนัส และตรวจอนุมัติหลักฐาน
import { rpc } from '../core/api.js';
import { L, esc, num, ago, avatar, report, toast, modal, empty, $ } from '../core/ui.js';

export default async function coop(view) {
  view.innerHTML = `<div class="page" style="max-width:1080px">
    <div class="page-head">
      <div>
        <h2 style="margin:0">🚀 ${L('ภารกิจทีม (Co-op Quest)', 'Co-op Team Quests')}</h2>
        <small class="muted">${L('ภารกิจรวมทั้งบริษัท (เช่น ช่วยกันแชร์/คอมเมนต์โพสต์จริง) ครบเป้าแจกโบนัสทุกคนอัตโนมัติ', 'Company-wide team quests — hitting the target auto-rewards everyone')}</small>
      </div>
      <span class="spacer"></span>
      <button type="button" class="btn primary sm" id="cqNew">+ ${L('สร้างภารกิจทีมใหม่', 'New Co-op Quest')}</button>
    </div>
    <div id="cqBody"><div class="skel" style="height:260px"></div></div>
  </div>`;

  let data = null;
  const load = async () => {
    const r = await rpc('adm_coop_list');
    if (!report(r) || !view.isConnected) return;
    data = r.data;
    paint();
  };

  const openForm = (q = null) => {
    modal({
      title: q ? L('แก้ไขภารกิจทีม', 'Edit Co-op Quest') : '🚀 ' + L('สร้างภารกิจทีมใหม่', 'New Co-op Quest'),
      wide: true,
      body: `<div class="stack">
        <label class="f"><span>${L('ชื่อภารกิจทีม (ไทย) *', 'Quest Title (TH) *')}</span>
          <input class="input" id="cqTitle" value="${esc(q?.title_th || '')}" placeholder="เช่น แชร์โพสต์สินค้าใหม่ SB Interlab ครบ 30 คน"></label>
        <label class="f"><span>${L('รายละเอียด / กติกา', 'Details / Rules')}</span>
          <textarea class="input" id="cqDet" rows="2" placeholder="แชร์โพสต์เป็นสาธารณะหรือคอมเมนต์ให้กำลังใจ แล้วแคปหน้าจอส่งเป็นหลักฐาน">${esc(q?.detail_th || '')}</textarea></label>
        <div class="form-grid">
          <label class="f"><span>${L('ลิงก์โพสต์ Facebook / IG / TikTok', 'Target Post URL')}</span>
            <input class="input" id="cqUrl" value="${esc(q?.action_url || '')}" placeholder="https://facebook.com/..."></label>
          <label class="f"><span>${L('ข้อความปุ่มกด', 'Action Button Label')}</span>
            <input class="input" id="cqBtn" value="${esc(q?.action_label || 'ร่วมแชร์โพสต์')}"></label>
          <label class="f"><span>${L('เป้าหมาย (จำนวนคน)', 'Target Count')}</span>
            <input class="input" type="number" id="cqTarget" min="1" max="5000" value="${q?.target_count ?? 30}"></label>
          <label class="f"><span>${L('โบนัสเมื่อครบเป้า (แต้ม)', 'Bonus Points')}</span>
            <input class="input" type="number" id="cqPts" min="0" max="500" value="${q?.bonus_points ?? 5}"></label>
          <label class="f"><span>${L('แจกโบนัสให้ใคร?', 'Reward Scope')}</span>
            <select class="input" id="cqScope">
              <option value="all" ${q?.reward_scope !== 'participants' ? 'selected' : ''}>🌐 ${L('ทุกคนในบริษัท (ปลดล็อกพร้อมกัน)', 'Everyone in company')}</option>
              <option value="participants" ${q?.reward_scope === 'participants' ? 'selected' : ''}>👥 ${L('เฉพาะคนที่ร่วมทำภารกิจ', 'Participants only')}</option>
            </select></label>
          <label class="f"><span>${L('วันสิ้นสุด (ไม่บังคับ)', 'Ends At (optional)')}</span>
            <input class="input" type="date" id="cqEnd" value="${q?.ends_at ? String(q.ends_at).slice(0, 10) : ''}"></label>
        </div>
        <label class="check"><input type="checkbox" id="cqApp" ${q ? (q.require_approval ? 'checked' : '') : 'checked'}>
          <span>${L('ต้องให้แอดมินอนุมัติหลักฐานก่อนนับยอด (แนะนำสำหรับแชร์/คอมเมนต์จริง)', 'Require admin approval before counting')}</span></label>
        <label class="check"><input type="checkbox" id="cqAct" ${q ? (q.active ? 'checked' : '') : 'checked'}>
          <span>${L('เปิดใช้งานแสดงบนหน้าแรกทันที', 'Active on Home Bento Grid')}</span></label>
      </div>`,
      actions: [
        { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
          const endD = m.querySelector('#cqEnd').value;
          const r = await rpc('adm_coop_save', {
            p_data: {
              id: q?.id || null,
              title_th: m.querySelector('#cqTitle').value.trim(),
              detail_th: m.querySelector('#cqDet').value.trim(),
              action_url: m.querySelector('#cqUrl').value.trim(),
              action_label: m.querySelector('#cqBtn').value.trim(),
              target_count: Number(m.querySelector('#cqTarget').value || 30),
              bonus_points: Number(m.querySelector('#cqPts').value || 5),
              reward_scope: m.querySelector('#cqScope').value,
              require_approval: m.querySelector('#cqApp').checked,
              active: m.querySelector('#cqAct').checked,
              ends_at: endD ? endD + 'T23:59:59+07:00' : null,
            },
          });
          if (!report(r, L('บันทึกภารกิจทีมเรียบร้อย!', 'Saved!'))) return false;
          load();
          return true;
        } },
        { label: L('ยกเลิก', 'Cancel'), kind: 'ghost' },
      ],
    });
  };

  const paint = () => {
    const qs = data.quests || [], pend = data.pending || [];
    $('#cqBody', view).innerHTML = `
      ${pend.length ? `<section class="card pad" style="margin-bottom:16px;border-color:var(--warn)">
        <p class="card-title">⏳ ${L('หลักฐานรอแอดมินอนุมัติ', 'Pending Approvals')}<span class="tag warn">${pend.length}</span></p>
        <div class="stack">${pend.map((p) => `<div class="row wrap between" style="padding:10px;border:1px solid var(--line);border-radius:12px;gap:10px">
          <div class="row" style="gap:10px">
            ${avatar(p.avatar, p.name, 38)}
            <div><b>${esc(p.name)}</b> <small class="muted">· ${ago(p.created_at)}</small>
              <div class="small">🚀 ${esc(p.quest_title)}</div>
              ${p.note ? `<div class="small muted">"${esc(p.note)}"</div>` : ''}</div>
          </div>
          <div class="row" style="gap:6px">
            ${p.proof_url ? `<a class="btn sm ghost" href="${esc(p.proof_url)}" target="_blank" rel="noopener">🖼️ ${L('ดูหลักฐาน', 'View proof')}</a>` : ''}
            <button type="button" class="btn sm primary" data-rev="${p.quest_id}:${esc(p.emp_id)}:1">✓ ${L('อนุมัติ', 'Approve')}</button>
            <button type="button" class="btn sm ghost" data-rev="${p.quest_id}:${esc(p.emp_id)}:0">✕ ${L('ไม่ผ่าน', 'Reject')}</button>
          </div>
        </div>`).join('')}</div>
      </section>` : ''}

      <section class="card pad">
        <p class="card-title">📋 ${L('รายการภารกิจทีมทั้งหมด', 'All Co-op Quests')}<span class="muted small">${qs.length} ${L('รายการ', 'items')}</span></p>
        ${qs.length ? `<div class="stack">${qs.map((q) => {
          const pct = Math.min(100, Math.round((100 * q.approved) / Math.max(1, q.target_count)));
          return `<div class="card pad" style="background:var(--bg);box-shadow:none">
            <div class="row wrap between" style="gap:10px">
              <div class="grow">
                <div class="row wrap" style="gap:6px;margin-bottom:4px">
                  <span class="tag ${q.active ? 'ok' : ''}">${q.active ? L('เปิดใช้งาน', 'Active') : L('ปิดอยู่', 'Off')}</span>
                  ${q.rewarded_at ? `<span class="tag accent">🎉 ${L('แจกโบนัสแล้ว', 'Rewarded')}</span>` : ''}
                  <span class="tag">+${num(q.bonus_points)} ${L('แต้ม', 'pts')} · ${q.reward_scope === 'all' ? L('ทั้งบริษัท', 'All staff') : L('คนร่วมทำ', 'Participants')}</span>
                </div>
                <b>${esc(q.title_th)}</b>
                ${q.detail_th ? `<p class="small muted" style="margin:2px 0 6px">${esc(q.detail_th)}</p>` : ''}
                <div class="progress" style="max-width:420px;margin:6px 0 4px"><i style="width:${pct}%"></i></div>
                <small class="muted">${L(`อนุมัติแล้ว ${num(q.approved)} / ${num(q.target_count)} คน (${pct}%)`, `${num(q.approved)} / ${num(q.target_count)} approved (${pct}%)`)}${q.pending ? ` · ${L(`รอตรวจ ${q.pending}`, `${q.pending} pending`)}` : ''}</small>
              </div>
              <div class="row" style="gap:6px">
                <button type="button" class="btn sm ${q.active ? 'ghost' : 'primary'}" data-tog="${q.id}">${q.active ? L('ปิด', 'Disable') : L('เปิด', 'Enable')}</button>
                <button type="button" class="btn sm" data-ed="${q.id}">${L('แก้ไข', 'Edit')}</button>
              </div>
            </div>
          </div>`;
        }).join('')}</div>`
        : empty(L('ยังไม่มีภารกิจทีม — กด "+ สร้างภารกิจทีมใหม่" เพื่อเริ่มแคมเปญช่วยกันแชร์/คอมเมนต์ได้เลย!', 'No Co-op Quests yet — click "+ New Co-op Quest" to start!'), 'target')}
      </section>`;
  };

  view.addEventListener('click', async (e) => {
    if (e.target.closest('#cqNew')) return openForm();
    const ed = e.target.closest('[data-ed]')?.dataset.ed;
    if (ed) { const q = (data.quests || []).find((x) => String(x.id) === ed); if (q) openForm(q); return; }
    const tog = e.target.closest('[data-tog]')?.dataset.tog;
    if (tog) {
      const q = (data.quests || []).find((x) => String(x.id) === tog); if (!q) return;
      const r = await rpc('adm_coop_save', { p_data: { ...q, active: !q.active } });
      if (report(r, !q.active ? L('เปิดภารกิจทีมแล้ว', 'Enabled') : L('ปิดภารกิจทีมแล้ว', 'Disabled'))) load();
      return;
    }
    const rev = e.target.closest('[data-rev]')?.dataset.rev;
    if (rev) {
      const [qid, emp, ok] = rev.split(':');
      const r = await rpc('adm_coop_review', { p_quest_id: Number(qid), p_emp_id: emp, p_approve: ok === '1' });
      if (report(r, r.data?.rewarded ? L('อนุมัติแล้ว — ครบเป้าหมาย! แจกโบนัสทุกคนอัตโนมัติเรียบร้อย 🎉', 'Approved — Target reached! Bonus distributed 🎉') : L('บันทึกผลตรวจแล้ว', 'Reviewed'))) load();
    }
  });

  await load();
}
