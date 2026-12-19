// js/views/training.js — อบรมและใบเซอร์: เปิดคอร์ส (ลิงก์ที่ HR หามา) → แนบใบเซอร์ (รูปหรือ PDF เก็บ Drive) → HR อนุมัติ = แต้ม + เหรียญ
import { rpc, uploadImage } from '../core/api.js';
import { L, esc, icon, num, date, pick, report, empty, modal, shrinkImage, toast, $ } from '../core/ui.js';
import { medalSvg } from '../core/medal.js';

const ST = () => ({ pending: [L('รอ HR ตรวจ', 'Pending review'), 'warn'], approved: [L('ได้รับอนุมัติแล้ว', 'Approved'), 'ok'], rejected: [L('ยังไม่ผ่าน — แนบใหม่ได้', 'Not approved — resubmit'), 'bad'] });

export default async function training(view) {
  view.innerHTML = `<div class="page gc3d-page" style="max-width:1040px">
    <section class="gc3d-hero p3d-hero p3d-hr">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in">
        <div class="gc3d-hero-top">
          <span class="sp-live-pill"><i class="sp-live-dot"></i> 🎓 SB ACADEMY 3D</span>
          <span id="cnt"></span>
        </div>
        <h2 class="gc3d-title">${L('อบรม & ใบเซอร์พัฒนาทักษะ', 'Training & Certificates')}</h2>
        <p class="gc3d-sub" style="margin-bottom:0">${L('1) เปิดคอร์สเรียนออนไลน์ 2) เรียนจบรับใบเซอร์ 3) แนบใบเซอร์รับแต้มและเหรียญเกียรติยศ', '1) Open course 2) Complete & get certificate 3) Upload to earn points & medals')}</p>
      </div>
    </section>
    <div id="grid" class="grid-cards"><div class="skel" style="height:240px"></div></div></div>`;
  let items = [];
  const load = async () => {
    const r = await rpc('training_list'); if (!report(r) || !view.isConnected) return;
    items = r.data.items; const st = ST();
    $('#cnt', view).innerHTML = `<span class="gc3d-bal">🎓 <b>${num(r.data.approved)}</b> <small>${L('ใบเซอร์', 'certs')}</small></span>`;
    $('#grid', view).innerHTML = items.length ? items.map((t) => {
      const m = t.mine, can = !m || m.status === 'rejected';
      return `<div class="card tile rw3d-tile"><div class="pic train-pic">${t.medal ? medalSvg(t.medal, 72, !(m && m.status === 'approved')) : icon('archive', 48)}</div>
        <div class="body"><div class="row wrap" style="gap:6px">${t.points ? `<span class="tag accent">+${num(t.points)} ${L('แต้ม', 'pts')}</span>` : ''}<span class="tag">${esc(t.category)}</span>
          ${t.hours ? `<span class="tag">${num(t.hours)} ${L('ชม.', 'h')}</span>` : ''}${t.team ? `<span class="tag ok">${L('เฉพาะทีม', 'Team')}</span>` : ''}</div>
          <h4>${esc(pick(t, 'title'))}</h4>${t.provider ? `<small class="muted">${esc(t.provider)}</small>` : ''}
          ${t.detail ? `<p class="muted small" style="margin:4px 0 0;white-space:pre-line">${esc(String(t.detail).slice(0, 220))}</p>` : ''}
          ${m ? `<div style="margin-top:8px"><span class="tag ${st[m.status][1]}">${st[m.status][0]}</span>${m.review_note ? `<br><small class="muted">${esc(m.review_note)}</small>` : ''}</div>` : ''}
          ${t.closes_at ? `<small class="muted" style="display:block;margin-top:4px">${L('ส่งได้ถึง', 'Submit by')} ${date(t.closes_at)}</small>` : ''}</div>
        <div class="foot">${t.url ? `<a class="btn sm" href="${esc(t.url)}" target="_blank" rel="noopener">${icon('link', 14)} ${L('เปิดคอร์ส', 'Open course')}</a>` : ''}<span class="grow"></span>
          ${can ? `<button class="btn3d primary sm" data-up="${t.id}">${icon('upload', 14)} ${L('แนบใบเซอร์', 'Attach certificate')}</button>` : ''}</div></div>`;
    }).join('') : `<div class="card" style="grid-column:1/-1">${empty(L('ยังไม่มีคอร์สอบรม', 'No courses yet'), 'archive')}</div>`;
  };
  const submit = async (t) => {
    let fileId = null;
    await modal({ title: L('แนบใบเซอร์', 'Attach certificate') + ' · ' + pick(t, 'title'),
      body: `<p class="muted small">${L('รองรับรูป (JPG/PNG) หรือ PDF ไม่เกิน 5 MB · ไฟล์เก็บใน Drive ของบริษัท', 'Image (JPG/PNG) or PDF up to 5 MB · stored in the company Drive')}</p>
        <div class="row"><button type="button" class="btn" id="pick">${icon('upload', 16)} ${L('เลือกไฟล์', 'Choose file')}</button><span id="fname" class="muted small"></span></div>
        <img id="prev" alt="" style="display:none;max-height:220px;border-radius:10px;margin-top:10px">
        <label class="f" style="margin-top:12px"><span>${L('หมายเหตุ (ไม่บังคับ)', 'Note (optional)')}</span><input class="input" id="note" maxlength="500"></label>`,
      onOpen: (box) => {
        box.querySelector('#pick').onclick = () => {
          const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/jpeg,image/png,image/webp,application/pdf' });
          inp.onchange = async () => {
            const f = inp.files?.[0]; if (!f) return;
            if (f.type === 'application/pdf' && f.size > 5 * 1024 * 1024) return toast(L('ไฟล์ใหญ่เกิน 5 MB', 'File larger than 5 MB'), 'bad');
            const btn = box.querySelector('#pick'); btn.disabled = true; box.querySelector('#fname').textContent = L('กำลังอัปโหลด…', 'Uploading…');
            const up = f.type === 'application/pdf' ? f : await shrinkImage(f, 1800, 0.9);
            const r = await uploadImage(up, 'cert', { ref_type: 'training', ref_id: t.id });
            btn.disabled = false;
            if (!report(r)) { box.querySelector('#fname').textContent = ''; return; }
            fileId = r.data.file_id; box.querySelector('#fname').textContent = '✓ ' + f.name;
            if (f.type !== 'application/pdf') { const pv = box.querySelector('#prev'); pv.src = URL.createObjectURL(up); pv.style.display = 'block'; }
          };
          inp.click();
        };
      },
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('ส่งให้ HR ตรวจ', 'Send for review'), kind: 'primary', run: async (box) => {
        if (!fileId) { toast(L('แนบไฟล์ก่อน', 'Attach a file first'), 'bad'); return false; }
        const r = await rpc('cert_submit', { p_training_id: t.id, p_file_id: fileId, p_note: box.querySelector('#note').value.trim() || null });
        if (!report(r, L('ส่งแล้ว รอ HR ตรวจ', 'Sent — waiting for HR'))) return false;
        load(); return true;
      } }] });
  };
  view.addEventListener('click', (e) => { const b = e.target.closest('[data-up]'); if (b) submit(items.find((x) => x.id === Number(b.dataset.up))); });
  load();
}
