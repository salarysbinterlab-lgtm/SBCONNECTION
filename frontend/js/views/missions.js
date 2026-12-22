// js/views/missions.js — ภารกิจ: ดูรายการ ส่งหลักฐาน (รูป) รอแอดมินอนุมัติ/อนุมัติอัตโนมัติ
import { rpc, uploadImage, requestId } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { L, esc, icon, num, date, pick, report, empty, modal, shrinkImage, nl2br, layoutToggle, wireLayout, $ } from '../core/ui.js';
import { linkPreviewHtml } from './home.js';

export default async function missions(view) {
  view.innerHTML = `<div class="page gc3d-page" style="max-width:1080px">
    <section class="gc3d-hero p3d-hero p3d-missions">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in">
        <div class="gc3d-hero-top">
          <span class="sp-live-pill"><i class="sp-live-dot"></i> 🎯 SB MISSIONS BOARD 3D</span>
          ${layoutToggle('missions', 'grid')}
        </div>
        <h2 class="gc3d-title">${L('ภารกิจสะสมแต้ม', 'Missions & Quests')}</h2>
        <p class="gc3d-sub" style="margin-bottom:0">${L('ทำภารกิจรายวัน/รายสัปดาห์ ส่งหลักฐานรับแต้มบริษัท และอัปเลเวล SB Season Pass อัตโนมัติ', 'Complete daily/weekly quests to earn company points & level up your SB Season Pass')}</p>
      </div>
    </section>
    <div id="grid" class="grid-cards"><div class="skel" style="height:260px"></div><div class="skel" style="height:260px"></div></div></div>`;
  wireLayout(view, 'missions', '#grid', 'grid');
  let items = [];
  const load = async () => {
    const r = await rpc('mission_list');
    if (!report(r)) return;
    items = r.data.items;
    $('#grid', view).innerHTML = items.length ? items.map(tile).join('') : `<div class="card" style="grid-column:1/-1">${empty(L('ยังไม่มีภารกิจตอนนี้', 'No missions right now'), 'target')}</div>`;
  };
  view.addEventListener('click', (e) => {
    if (e.target.closest('a[data-ext-link]')) return;
    const b = e.target.closest('[data-m]');
    if (b) submit(items.find((m) => m.id === Number(b.dataset.m)), load);
  });
  load();
}

const PERIOD = () => ({ daily: L('รายวัน', 'Daily'), weekly: L('รายสัปดาห์', 'Weekly'), monthly: L('รายเดือน', 'Monthly') });
/** เหลือเวลา: < 3 วันขึ้นป้ายเตือน */
function left(end) {
  const ms = new Date(end) - Date.now(); if (ms <= 0 || ms > 3 * 864e5) return '';
  const h = Math.floor(ms / 36e5);
  return `<span class="tag bad">${icon('clock', 12)} ${h >= 24 ? L(`เหลือ ${Math.floor(h / 24)} วัน`, `${Math.floor(h / 24)}d left`) : h >= 1 ? L(`เหลือ ${h} ชม.`, `${h}h left`) : L('ใกล้หมดเวลา', 'Ending soon')}</span>`;
}

function tile(m) {
  const full = m.done + m.pending >= m.max_per_user;
  const per = PERIOD()[m.period];
  const instant = !m.needs_evidence && !m.needs_approval;
  return `<div class="card tile rw3d-tile">
    <div class="pic">${m.image ? `<img src="${esc(m.image)}" alt="" loading="lazy">` : icon('target', 48)}</div>
    <div class="body"><div class="row wrap" style="gap:6px"><span class="tag accent">+${num(m.points)} ${L('แต้ม', 'pts')}</span>${instant ? `<span class="tag ok">⚡ ${L('รับแต้มทันที', 'Instant')}</span>` : ''}${per ? `<span class="tag">${icon('refresh', 12)} ${per}</span>` : ''}${m.team ? `<span class="tag ok">${icon('users', 12)} ${L('ภารกิจทีม', 'Team')}</span>` : ''}${left(m.end_at)}${m.end_at && !left(m.end_at) ? `<span class="muted small">${L('ถึง', 'until')} ${date(m.end_at)}</span>` : ''}</div>
      <h4>${esc(pick(m, 'title'))}</h4>
      <p class="muted small" style="margin:0">${esc(String(pick(m, 'detail') || '').slice(0, 140))}</p>
      ${m.link_url ? `<div style="margin-top:8px">${linkPreviewHtml(m.link_url, m.link_preview, pick(m, 'title'))}</div>` : ''}
      ${m.team && m.team_size ? `<div class="progress team"><i style="width:${Math.round((100 * m.team_done) / m.team_size)}%"></i></div><small class="muted">${L(`ทีมทำแล้ว ${m.team_done}/${m.team_size} คน`, `${m.team_done}/${m.team_size} teammates done`)}${per ? ' · ' + L('รอบนี้', 'this round') : ''}</small>` : ''}
      ${per && full && m.resets_at ? `<small class="muted" style="display:block">${L('ทำได้อีกครั้ง', 'Available again')} ${date(m.resets_at, true)}</small>` : ''}
      ${m.max_per_user > 1 ? `<div class="progress"><i style="width:${Math.round((100 * m.done) / m.max_per_user)}%"></i></div><small class="muted">${L(`ทำแล้ว ${m.done}/${m.max_per_user}`, `${m.done}/${m.max_per_user} done`)}</small>` : ''}
    </div>
    <div class="foot">
      ${m.pending ? `<span class="tag warn">${L('รอตรวจ', 'Pending review')}</span>` : ''}
      ${m.done && full ? `<span class="tag ok">${icon('check', 12)} ${L('สำเร็จ', 'Done')}</span>` : ''}
      <span class="grow"></span>
      <button class="btn3d sm ${full ? 'glass' : 'primary'}" data-m="${m.id}" ${full ? 'disabled' : ''}>${full ? (per ? L('ครบรอบนี้แล้ว', 'Done this round') : L('ครบแล้ว', 'Completed')) : (instant ? '⚡ ' + L('ทำภารกิจ', 'Do mission') : '🚀 ' + L('ส่งภารกิจ', 'Submit'))}</button>
    </div></div>`;
}

async function submit(m, reload) {
  if (!m) return;
  let fileId = null;
  const txt = `${m.title || ''} ${m.detail || ''} ${m.title_en || ''} ${m.detail_en || ''}`;
  const isShare = !!m.link_url || /แชร์|share|facebook|fb\.|tiktok|instagram|ig|โพส|เพจ|ลิงก์|ลิ้ง/i.test(txt);
  const shareGuide = `<details class="mis-guide" ${isShare ? 'open' : ''}>
    <summary>📌 ${L('วิธีคัดลอก "ลิงก์โพสที่แชร์ของตัวเอง" (ไม่ใช่ลิงก์เพจเดิม)', 'How to copy YOUR shared post link (not the original page link)')}</summary>
    <ol>
      <li>${L('กดแชร์โพสจากเพจบริษัทไปยัง<b>หน้าโปรไฟล์ของคุณเอง</b> (แนะนำตั้งค่าเป็น <b>สาธารณะ 🌍</b> เพื่อให้แอดมินเปิดตรวจได้)', 'Share the company post to <b>your own profile</b> (set visibility to <b>Public 🌍</b> so admin can verify).')}</li>
      <li>${L('เข้าไปที่<b>หน้าโปรไฟล์ของคุณ</b> แล้วเลื่อนหา<b>โพสที่เราเพิ่งแชร์</b> (จะเป็นโพสแชร์ในชื่อของเราเอง)', 'Go to <b>your own profile</b> and locate <b>your newly shared post</b>.')}</li>
      <li>${L('กดปุ่ม <b>⋯</b> มุมขวาบนของโพสที่เราแชร์ (หรือปุ่ม <b>แชร์</b>) → เลือก <b>คัดลอกลิงก์ (Copy Link)</b>', 'Tap <b>⋯</b> at the top-right of your shared post (or <b>Share</b>) → select <b>Copy Link</b>.')}</li>
      <li>${L('นำลิงก์นั้นมาวางในช่อง <b>🔗 ลิงก์โพสที่แชร์ *</b> ด้านล่าง (พร้อมแนบภาพแคปหน้าจอเป็นหลักฐาน)', 'Paste that link into <b>🔗 Shared Post Link *</b> below (along with your screenshot evidence).')}</li>
    </ol>
    <p class="mis-guide-tip">💡 ${L('หากตั้งโพสเป็น "เฉพาะเพื่อน" แอดมินอาจมองไม่เห็นเนื้อหาโพส แต่ขอให้แนบลิงก์โพสแชร์มาด้วยทุกครั้งเพื่อยืนยันหลักฐานการแชร์จริงครับ', 'If set to "Friends only", admin may not see full content — please still attach your shared post link as proof.')}</p>
  </details>`;
  await modal({
    title: pick(m, 'title'), wide: true,
    body: `${m.image ? `<img src="${esc(m.image)}" alt="" style="width:100%;max-height:240px;object-fit:cover;border-radius:12px;margin-bottom:12px">` : ''}
      <div style="margin-bottom:12px">${nl2br(pick(m, 'detail'))}</div>
      ${m.link_url ? `<div style="margin-bottom:12px">${linkPreviewHtml(m.link_url, m.link_preview, pick(m, 'title'))}</div>` : ''}
      ${m.needs_evidence ? `<label class="f"><span>${L('หลักฐาน (รูปแคปหน้าจอ)', 'Evidence (screenshot)')} <b class="mis-star">*</b></span>
        <div class="row"><button type="button" class="btn" id="pick">${icon('image', 18)} ${L('เลือกรูป', 'Choose photo')}</button><span id="fname" class="muted small"></span></div>
        <img id="prev" alt="" style="display:none;max-height:200px;border-radius:10px;margin-top:10px"></label>` : ''}
      <label class="f"><span>🔗 ${L('ลิงก์โพสที่แชร์ / ลิงก์หลักฐาน', 'Shared post link / proof URL')} <b class="mis-star">*</b> <small class="muted">(${L('แนะนำแนบสำหรับภารกิจแชร์ เพื่อให้แอดมินกดตรวจว่าแชร์สาธารณะจริง · ไม่บังคับกรอก', 'Recommended for share missions so admin can verify · optional')})</small></span>
        <input class="input" type="url" id="proofUrl" maxlength="1000" placeholder="https://www.facebook.com/..."></label>
      ${shareGuide}
      <label class="f"><span>${L('หมายเหตุเพิ่มเติม (ไม่บังคับ)', 'Additional note (optional)')}</span><textarea class="input" id="note" maxlength="1000"></textarea></label>
      <p class="muted small">${m.needs_approval ? L('ส่งแล้วรอแอดมินตรวจ ได้แต้มเมื่ออนุมัติ', 'Admin will review before points are given') : L('⚡ ส่งแล้วได้แต้มทันที (กดเปิดลิงก์ด้านบนแล้วกดยืนยัน)', '⚡ Instant points (open the link above, then confirm)')}</p>`,
    onOpen: (box) => {
      const pickBtn = box.querySelector('#pick');
      if (!pickBtn) return;
      pickBtn.onclick = async () => {
        const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
        inp.onchange = async () => {
          const f = inp.files?.[0]; if (!f) return;
          pickBtn.disabled = true; box.querySelector('#fname').textContent = L('กำลังอัปโหลด…', 'Uploading…');
          const small = await shrinkImage(f);
          const r = await uploadImage(small, 'evidence', { ref_type: 'mission', ref_id: m.id });
          pickBtn.disabled = false;
          if (!report(r)) { box.querySelector('#fname').textContent = ''; return; }
          fileId = r.data.file_id;
          box.querySelector('#fname').textContent = f.name;
          const pv = box.querySelector('#prev'); pv.src = URL.createObjectURL(small); pv.style.display = 'block';
        };
        inp.click();
      };
    },
    actions: [
      { label: L('ยกเลิก', 'Cancel'), value: false },
      { label: !m.needs_evidence && !m.needs_approval ? L('ยืนยันรับแต้ม', 'Confirm & claim') : L('ส่งภารกิจ', 'Submit'), kind: 'primary', run: async (box) => {
        if (m.needs_evidence && !fileId) { report({ ok: false, code: 'E_EVIDENCE', th: 'กรุณาแนบหลักฐาน', en: 'Please attach evidence' }); return false; }
        let proofUrl = (box.querySelector('#proofUrl')?.value || '').trim();
        if (proofUrl && !/^https?:\/\//i.test(proofUrl) && /^(www\.|m\.|fb\.|facebook\.|tiktok\.|vt\.|instagram\.|youtu\.?be|line\.me)/i.test(proofUrl)) {
          proofUrl = 'https://' + proofUrl;
        }
        if (proofUrl && !/^https?:\/\/\S+\.\S+/i.test(proofUrl)) {
          report({ ok: false, code: 'E_INVALID', th: 'รูปแบบลิงก์ไม่ถูกต้อง กรุณาวางลิงก์ที่ขึ้นต้นด้วย https://', en: 'Invalid URL format — please paste a valid https:// link' });
          return false;
        }
        const r = await rpc('mission_submit', {
          p_mission_id: m.id,
          p_evidence_file: fileId,
          p_note: box.querySelector('#note').value.trim() || null,
          p_request_id: requestId(),
          p_proof_url: proofUrl || null,
        });
        if (!report(r, r.ok && r.data.status === 'approved' ? L(`สำเร็จ +${r.data.points} แต้ม`, `Done +${r.data.points} pts`) : L('ส่งแล้ว รอตรวจ', 'Submitted for review'))) return false;
        if (r.ok && r.data.balance != null) { S.balance = r.data.balance; emit('balance'); }
        reload();
        return true;
      } },
    ],
  });
}
