// js/views/suggest.js — กล่องข้อเสนอแนะ: ส่งแบบไม่ระบุตัวตนได้ · ติดตามคำตอบด้วยรหัส (เครื่องนี้จำรหัสไว้ให้)
import { rpc } from '../core/api.js';
import { L, esc, icon, date, report, empty, toast, $ } from '../core/ui.js';

const CATS = () => [L('สวัสดิการ', 'Welfare'), L('สภาพแวดล้อมการทำงาน', 'Workplace'), L('ความปลอดภัย', 'Safety'), L('กระบวนการทำงาน', 'Process'), L('ระบบ/แอป', 'Systems/app'), L('อื่นๆ', 'Other')];
const ST = () => ({ new: [L('ส่งแล้ว', 'Sent'), ''], reviewing: [L('กำลังพิจารณา', 'Under review'), 'warn'], done: [L('ดำเนินการแล้ว', 'Done'), 'ok'], declined: [L('ไม่ดำเนินการ', 'Declined'), 'bad'] });
const KEY = 'sbc_suggest_codes';
const codes = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const keep = (c) => { try { localStorage.setItem(KEY, JSON.stringify([c, ...codes().filter((x) => x !== c)].slice(0, 50))); } catch {} };

export default async function suggest(view) {
  view.innerHTML = `<div class="page gc3d-page" style="max-width:860px">
    <section class="gc3d-hero p3d-hero p3d-docs">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in">
        <div class="gc3d-hero-top"><span class="sp-live-pill"><i class="sp-live-dot"></i> 💡 SB IDEA BOX 3D</span></div>
        <h2 class="gc3d-title">${L('กล่องข้อเสนอแนะ & ไอเดีย', 'Suggestion & Idea Box')}</h2>
        <p class="gc3d-sub" style="margin-bottom:0">${L('ส่งไอเดียหรือข้อเสนอแนะแบบไม่ระบุตัวตนได้ 100% พร้อมรหัสติดตามคำตอบจากทีมงาน', 'Share ideas anonymously with a private tracking code for replies')}</p>
      </div>
    </section>
    <form class="card pad gc3d-cab" id="f">
      <p class="muted small" style="margin-top:0">${L('ทุกความเห็นช่วยให้ที่ทำงานดีขึ้น — ผู้บริหารและฝ่ายบุคคลอ่านทุกเรื่อง', 'Every idea helps — management and HR read them all')}</p>
      <label class="f"><span>${L('หมวด', 'Category')}</span><select class="input" id="cat">${CATS().map((c) => `<option>${esc(c)}</option>`).join('')}</select></label>
      <label class="f"><span>${L('ข้อเสนอแนะ', 'Your suggestion')} *</span><textarea class="input" id="body" rows="5" maxlength="2000" placeholder="${L('เล่าปัญหาและสิ่งที่อยากให้ปรับ…', 'Describe the issue and what could be better…')}"></textarea></label>
      <label class="check f"><input type="checkbox" id="anon" checked> ${L('ไม่ระบุตัวตน', 'Send anonymously')}</label>
      <p class="muted small" id="anonNote"></p>
      <button class="btn3d primary">${icon('send', 16)} ${L('ส่งข้อเสนอแนะ', 'Send')}</button></form>
    <p class="card-title" style="margin:22px 4px 8px">${L('ที่ฉันส่งไป', 'My suggestions')}</p>
    <div class="card pad gc3d-cab" id="mine"><div class="skel"></div></div>
    <div class="row" style="margin-top:10px;gap:8px"><input class="input grow" id="code" placeholder="${L('มีรหัสติดตามจากเครื่องอื่น? ใส่ที่นี่', 'Have a tracking code from another device? Enter it')}" maxlength="10"><button class="btn3d sm primary" id="addCode">${L('ติดตาม', 'Track')}</button></div></div>`;
  const note = () => { $('#anonNote', view).textContent = $('#anon', view).checked
    ? L('ระบบไม่เก็บรหัสพนักงานของคุณกับข้อความนี้ · คุณจะได้ "รหัสติดตาม" ไว้ดูคำตอบ (เครื่องนี้จำให้)', 'Your employee ID is not stored with this message · you get a tracking code to see replies (saved on this device)')
    : L('แสดงชื่อคุณให้ผู้ดูแลเห็น และคุณจะได้รับแจ้งเตือนเมื่อมีคำตอบ', 'Your name is shown to reviewers and you get notified of replies'); };
  const load = async () => {
    const r = await rpc('suggestion_mine', { p_codes: codes() });
    if (!report(r) || !view.isConnected) return;
    const st = ST();
    $('#mine', view).innerHTML = r.data.items.length ? r.data.items.map((s) => `<div class="list-item" style="align-items:flex-start">
        <div class="grow"><div class="row wrap" style="gap:6px"><span class="tag ${st[s.status]?.[1] || ''}">${st[s.status]?.[0] || esc(s.status)}</span><span class="tag">${esc(s.category)}</span>
          ${s.anonymous ? `<span class="tag">${icon('lock', 12)} ${L('ไม่ระบุตัวตน', 'Anonymous')} · ${esc(s.code)}</span>` : ''}<small class="muted">${date(s.created_at)}</small></div>
          <p style="margin:6px 0;white-space:pre-line">${esc(s.body)}</p>
          ${s.reply ? `<div class="sug-reply"><b>${L('คำตอบ', 'Reply')}</b> <small class="muted">${date(s.replied_at)}</small><br>${esc(s.reply)}</div>` : ''}</div></div>`).join('')
      : empty(L('ยังไม่เคยส่ง', 'Nothing sent yet'), 'sparkle');
  };
  view.addEventListener('change', (e) => { if (e.target.id === 'anon') note(); });
  view.addEventListener('click', (e) => {
    if (!e.target.closest('#addCode')) return;
    const c = $('#code', view).value.trim().toUpperCase();
    if (!/^[0-9A-F]{10}$/.test(c)) return toast(L('รหัสไม่ถูกต้อง', 'Invalid code'), 'bad');
    keep(c); $('#code', view).value = ''; load();
  });
  $('#f', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = $('#body', view).value.trim();
    if (body.length < 5) return toast(L('เขียนอย่างน้อย 5 ตัวอักษร', 'Write at least 5 characters'), 'bad');
    const btn = e.target.querySelector('button'); btn.disabled = true;
    const anon = $('#anon', view).checked;
    const r = await rpc('suggestion_send', { p_category: $('#cat', view).value, p_body: body, p_anonymous: anon });
    btn.disabled = false;
    if (!report(r, anon ? L(`ส่งแล้ว · รหัสติดตาม ${r.data?.code}`, `Sent · tracking code ${r.data?.code}`) : L('ส่งแล้ว ขอบคุณครับ', 'Sent — thank you'))) return;
    if (anon) keep(r.data.code);
    $('#body', view).value = ''; load();
  });
  note(); load();
}
