// js/admin/mbti.js — 🧠 เมนูแอดมิน: จัดการผล SB MBTI พนักงาน (กรองชื่อ/สถานะ · ดูไทป์ · รีเซ็ตให้ทำใหม่ได้) (#0222)
import { rpc } from '../core/api.js';
import { L, esc, avatar, num, date, confirmBox, toast, report, $ } from '../core/ui.js';
import { head } from './common.js';
import { MBTI_GROUPS, MBTI_TYPES } from '../core/mbti_data.js';

export default async function adminMbti(view) {
  let q = '';
  let status = 'all'; // 'all' | 'tested' | 'pending'
  let timer = null;

  view.innerHTML = head('sparkle', L('บุคลิกภาพ SB MBTI พนักงาน', 'Employee SB MBTI'),
    `<a class="btn sm ghost" href="#/dashboard">📊 ${L('ดูภาพรวมแดชบอร์ด', 'Dashboard insights')}</a>`)
    + `<div class="stack">
      <div class="ud-stats" id="mbtiKpi">${'<div class="skel" style="height:82px"></div>'.repeat(3)}</div>
      <div class="card pad">
        <div class="row wrap between" style="gap:10px;margin-bottom:12px">
          <input class="input grow" id="mbtiQ" style="min-width:220px;max-width:420px" placeholder="🔍 ${L('ค้นหาชื่อ · ชื่อเล่น · รหัส · แผนก · ไทป์ (เช่น INFJ)…', 'Search name, ID, dept, or MBTI type…')}">
          <div class="seg" id="mbtiSt">
            <button type="button" data-st="all" class="on">${L('ทั้งหมด', 'All')}</button>
            <button type="button" data-st="tested">✅ ${L('ทำแล้ว', 'Tested')}</button>
            <button type="button" data-st="pending">⏳ ${L('ยังไม่ทำ', 'Pending')}</button>
          </div>
        </div>
        <div id="mbtiList"><div class="skel" style="height:220px"></div></div>
      </div>
    </div>`;

  const load = async () => {
    const r = await rpc('adm_mbti_list', { p_q: q || null, p_status: status }, { fresh: true });
    if (!view.isConnected || !report(r)) return;
    const d = r.data;
    const cov = d.total_emp > 0 ? Math.round((100 * d.tested) / d.total_emp) : 0;

    $('#mbtiKpi', view).innerHTML = `
      <div class="ud-stat"><span class="ud-stat-ic">👥</span><b>${num(d.total_emp)}</b><small>${L('พนักงานทั้งหมด', 'Active employees')}</small></div>
      <div class="ud-stat"><span class="ud-stat-ic">✅</span><b style="color:#00c3b3">${num(d.tested)}</b><small>${L(`ทำแล้ว (${cov}%)`, `Completed (${cov}%)`)}</small></div>
      <div class="ud-stat"><span class="ud-stat-ic">⏳</span><b>${num(d.pending)}</b><small>${L('ยังไม่ทำ', 'Not yet tested')}</small></div>`;

    const items = d.items || [];
    const listBox = $('#mbtiList', view);
    if (!items.length) {
      listBox.innerHTML = `<p class="muted center" style="padding:28px 0">${L('ไม่พบรายชื่อที่ตรงกับเงื่อนไข', 'No matching employees found')}</p>`;
      return;
    }

    listBox.innerHTML = `<div class="tbl-wrap"><table class="tbl">
      <thead><tr>
        <th>${L('พนักงาน', 'Employee')}</th>
        <th>${L('แผนก', 'Department')}</th>
        <th>${L('สถานะ', 'Status')}</th>
        <th>${L('ไทป์ MBTI', 'MBTI Type')}</th>
        <th>${L('วันที่ทำ', 'Date')}</th>
        <th style="text-align:right">${L('จัดการ', 'Action')}</th>
      </tr></thead>
      <tbody>${items.map((x) => {
        const info = x.base_type ? MBTI_TYPES[x.base_type] : null;
        const grp = info ? MBTI_GROUPS[info.group] : null;
        return `<tr>
          <td>
            <div class="row" style="gap:9px">
              ${avatar(x.avatar, x.name, 34)}
              <div style="min-width:0">
                <b class="ellipsis" style="display:block">${esc(x.name)}${x.nick_th ? ` <small class="muted">(${esc(x.nick_th)})</small>` : ''}</b>
                <small class="muted">${esc(x.emp_id)}${x.pos_th ? ` · ${esc(x.pos_th)}` : ''}</small>
              </div>
            </div>
          </td>
          <td><span class="small">${esc(x.dept_th || '—')}</span></td>
          <td>${x.tested
            ? `<span class="tag ok">✅ ${L('ทำแล้ว', 'Tested')}</span>`
            : `<span class="tag">⏳ ${L('ยังไม่ทำ', 'Pending')}</span>`}</td>
          <td>${x.tested && info
            ? `<div class="row" style="gap:7px">
                <img src="${esc(info.img)}" alt="" style="width:30px;height:30px;border-radius:8px;object-fit:cover;border:1.5px solid ${info.color}">
                <div>
                  <b style="color:${info.color}">${esc(x.full_type)}</b>
                  <small class="muted" style="display:block">${esc(L(info.th, info.en))} · ${esc(grp ? L(grp.th, grp.en) : '')}</small>
                </div>
              </div>`
            : `<span class="muted small">—</span>`}</td>
          <td><span class="small muted">${x.updated_at ? esc(date(x.updated_at)) : '—'}</span></td>
          <td style="text-align:right">
            ${x.tested
              ? `<button type="button" class="btn sm danger" data-reset-emp="${esc(x.emp_id)}" data-reset-nm="${esc(x.name)}" data-reset-tp="${esc(x.full_type)}">🔄 ${L('รีเซ็ต', 'Reset')}</button>`
              : `<span class="muted small">—</span>`}
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>`;
  };

  $('#mbtiQ', view).addEventListener('input', (e) => {
    q = e.target.value.trim();
    clearTimeout(timer);
    timer = setTimeout(load, 220);
  });

  $('#mbtiSt', view).addEventListener('click', (e) => {
    const b = e.target.closest('[data-st]'); if (!b) return;
    status = b.dataset.st;
    view.querySelectorAll('#mbtiSt button').forEach((x) => x.classList.toggle('on', x === b));
    load();
  });

  view.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-reset-emp]'); if (!b) return;
    const emp = b.dataset.resetEmp;
    const nm = b.dataset.resetNm;
    const tp = b.dataset.resetTp;
    const ok = await confirmBox(
      L(`รีเซ็ตผล MBTI ของ ${nm}?`, `Reset MBTI for ${nm}?`),
      L(`ผลเดิมคือ ${tp} — หลังกดตกลง พนักงานคนนี้จะสามารถเข้าไปทำแบบทดสอบ MBTI ใหม่ได้ 1 ครั้ง`, `Current result is ${tp}. After confirming, this employee can retake the MBTI test once.`),
      L('ตกลง รีเซ็ตเลย', 'Confirm Reset'),
      true,
    );
    if (!ok) return;
    b.disabled = true;
    const r = await rpc('adm_mbti_reset', { p_emp: emp });
    b.disabled = false;
    if (report(r, L(`รีเซ็ตผล MBTI ของ ${nm} เรียบร้อยแล้ว`, `Reset MBTI for ${nm}`))) {
      load();
    }
  });

  load();
}
