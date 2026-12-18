// js/core/buddy.js — 🐰 น้อง SB Buddy (ปุ่มบน Top Nav Bar → สไลด์ Drawer ด้านขวา · รีเซ็ตแชททุก 00:00 น. + เก็บ Q&A เรียนรู้)
import { rpc, gas } from './api.js';
import { L, esc, toast } from './ui.js';

let drawerEl = null;

const QUICK_QS = () => [
  L('สะสมแต้มใน SB CARE ได้จากอะไรบ้าง?', 'How do I earn points?'),
  L('สแกน QR เช็คอินอบรมตรงไหน?', 'Where to scan training QR?'),
  L('SB Season Pass อัปเลเวลยังไง?', 'How does SB Season Pass work?'),
  L('ลืมรหัสผ่านทำยังไง?', 'How to reset password?'),
];

export async function toggleBuddy() {
  if (drawerEl) { closeBuddy(); return; }
  const bg = document.createElement('div');
  bg.className = 'buddy-bg';
  bg.innerHTML = `<aside class="buddy-drawer" role="dialog" aria-label="SB Buddy">
    <div class="buddy-head">
      <span class="buddy-av"><img src="img/ui/sb-buddy-cool.jpg" alt="SB Buddy"></span>
      <div class="grow"><b>${L('น้อง SB Buddy', 'SB Buddy')}</b><small class="muted">${L('ผู้ช่วย AI · แชทรีเซ็ตทุก 00:00 น.', 'AI Helper · resets daily at 00:00')}</small></div>
      <button type="button" class="icon-btn" id="bdClose" aria-label="${L('ปิด', 'Close')}">✕</button>
    </div>
    <div class="buddy-msgs" id="bdMsgs"><div class="skel" style="height:80px"></div></div>
    <div class="buddy-chips" id="bdChips">${QUICK_QS().map((q) => `<button type="button" class="chip" data-bq="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <form class="buddy-form" id="bdForm">
      <input class="input grow" id="bdIn" maxlength="500" placeholder="${L('ถามน้อง SB Buddy ได้เลย…', 'Ask SB Buddy anything…')}" autocomplete="off">
      <button type="submit" class="btn primary sm" id="bdSend">${L('ส่ง', 'Send')}</button>
    </form>
  </aside>`;
  document.body.appendChild(bg);
  drawerEl = bg;

  const msgsEl = bg.querySelector('#bdMsgs'), inp = bg.querySelector('#bdIn'), sendBtn = bg.querySelector('#bdSend');
  let items = [], busy = false;

  const paint = () => {
    if (!items.length) {
      msgsEl.innerHTML = `<div class="buddy-welcome"><img class="buddy-welcome-av" src="img/ui/sb-buddy-cool.jpg" alt="SB Buddy"><p><b>${L('สวัสดีครับ! น้อง SB Buddy ยินดีช่วย', 'Hi! SB Buddy is here to help')}</b><br>
        <small class="muted">${L('ถามเรื่องแต้ม สวัสดิการ บัตรพนักงาน หรือวิธีใช้แอปได้เลยครับ (ประวัติแชทฝั่งคุณจะล้างทุกเที่ยงคืนอัตโนมัติ)', 'Ask about points, benefits, employee card, or app guides (your chat resets daily at 00:00)')}</small></p></div>`;
      return;
    }
    msgsEl.innerHTML = items.map((m) => `
      <div class="bd-row me"><div class="bd-bub">${esc(m.q)}</div></div>
      <div class="bd-row bot"><div class="bd-bub">${esc(m.a).replace(/\n/g, '<br>')}
        ${m.id ? `<div class="bd-fb" data-fb-id="${m.id}">
          <button type="button" class="${m.helpful === true ? 'on' : ''}" data-fb="1" title="${L('คำตอบมีประโยชน์', 'Helpful')}">👍</button>
          <button type="button" class="${m.helpful === false ? 'on' : ''}" data-fb="0" title="${L('ควรปรับปรุง', 'Needs improvement')}">👎</button></div>` : ''}
      </div></div>`).join('');
    msgsEl.scrollTop = msgsEl.scrollHeight;
  };

  const ask = async (text) => {
    const q = String(text || '').trim();
    if (!q || busy) return;
    busy = true; sendBtn.disabled = true; inp.value = '';
    items.push({ id: null, q, a: L('กำลังคิดคำตอบ…', 'Thinking…'), helpful: null });
    paint();
    const r = await gas('ai_buddy', { question: q });
    busy = false; sendBtn.disabled = false;
    if (!drawerEl) return;
    if (!r.ok) {
      items[items.length - 1].a = L(r.th, r.en) || L('ขออภัย ระบบขัดข้องชั่วคราว', 'Sorry, something went wrong');
    } else {
      items[items.length - 1] = { id: r.data.id, q, a: r.data.answer, helpful: null };
    }
    paint();
    inp.focus();
  };

  bg.querySelector('#bdClose').onclick = closeBuddy;
  bg.addEventListener('click', async (e) => {
    if (e.target === bg) return closeBuddy();
    const bq = e.target.closest('[data-bq]');
    if (bq) return ask(bq.dataset.bq);
    const fb = e.target.closest('[data-fb]');
    if (fb) {
      const id = Number(fb.closest('[data-fb-id]').dataset.fbId);
      const ok = fb.dataset.fb === '1';
      await rpc('buddy_feedback', { p_id: id, p_helpful: ok });
      const hit = items.find((x) => x.id === id);
      if (hit) hit.helpful = ok;
      paint();
      toast(ok ? L('ขอบคุณครับ! น้องจะจำไว้ใช้ช่วยคนอื่นต่อ', 'Thanks! Saved for learning') : L('รับทราบครับ แอดมินจะนำไปปรับปรุงคำตอบ', 'Noted — admin will improve this'));
    }
  });
  bg.querySelector('#bdForm').onsubmit = (e) => { e.preventDefault(); ask(inp.value); };

  const r = await rpc('buddy_today');
  if (drawerEl && r.ok) items = r.data.items || [];
  if (drawerEl) { paint(); setTimeout(() => inp.focus(), 40); }
}

export function closeBuddy() {
  if (!drawerEl) return;
  drawerEl.remove();
  drawerEl = null;
}
