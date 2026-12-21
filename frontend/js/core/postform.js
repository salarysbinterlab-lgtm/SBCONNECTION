// js/core/postform.js — 🗳️ โหมดโหวต / ให้คะแนนดาว 1–5 / Google Form ใต้โพสแอดมิน (#0230)
import { rpc } from './api.js';
import { L, esc, num, report, toast } from './ui.js';

/** โหลดและติดกล่องโหวต/ให้ดาว/แบบฟอร์มสไตล์ Google Form ใต้โพสแอดมิน */
export async function mountPostForm(host, newsId) {
  if (!host || !newsId) return;
  const r = await rpc('post_form_get', { p_news_id: Number(newsId) }, { fresh: true });
  if (!host.isConnected || !r.ok || !r.data?.has_form || !r.data.form?.enabled) {
    host.innerHTML = '';
    return;
  }

  let data = r.data;
  const picks = new Set();
  const stars = {};
  const texts = {};
  let busy = false;

  const paint = () => {
    if (!host.isConnected) return;
    const f = data.form;
    const items = Array.isArray(f.items) ? f.items : [];
    if (!items.length) { host.innerHTML = ''; return; }

    const submitted = !!data.submitted;
    const closed = !!f.closed;
    const locked = submitted || closed;
    const st = data.stats || { total_voters: 0, picks: {}, stars: {} };
    const totalV = Number(st.total_voters || 0);
    const maxPick = Math.max(1, Number(f.max_pick || 1));

    const choiceItems = items.filter((it) => (f.mode === 'vote') || (f.mode === 'form' && (it.kind || 'choice') === 'choice'));
    const starItems   = items.filter((it) => (f.mode === 'rating') || (f.mode === 'form' && it.kind === 'stars'));
    const textItems   = items.filter((it) => f.mode === 'form' && it.kind === 'text');

    const myPicks = new Set(Array.isArray(data.my_answers?.picks) ? data.my_answers.picks : []);
    const myStars = data.my_answers?.stars || {};
    const myTexts = data.my_answers?.texts || {};

    const modeBadge = f.mode === 'vote'
      ? `🗳️ ${L(`โหวตเลือกได้ ${maxPick} ข้อ`, `Vote up to ${maxPick}`)}`
      : f.mode === 'rating'
        ? `⭐ ${L('ให้คะแนนดาว 1–5', 'Star Rating 1–5')}`
        : `📝 ${L('แบบฟอร์มโต้ตอบ', 'Interactive Form')}`;

    // ถ้าส่งแล้วและเปิดให้ดูผล → แสดงแถบผลคะแนนสด + อันดับ
    const showLiveBars = (submitted || closed) && data.can_see_res;
    const totalPickVotes = Object.values(st.picks || {}).reduce((a, b) => a + Number(b || 0), 0);

    // เรียงอันดับเมื่อแสดงผลโหวต
    const sortedChoices = showLiveBars
      ? [...choiceItems].sort((a, b) => Number(st.picks?.[b.id] || 0) - Number(st.picks?.[a.id] || 0))
      : choiceItems;

    host.innerHTML = `<div class="pf-box ${locked ? 'is-done' : ''}">
      <div class="pf-head">
        <div class="grow">
          <div class="pf-badges">
            <span class="pf-mode-pill">${modeBadge}</span>
            ${closed ? `<span class="tag warn">🔒 ${L('ปิดรับโหวตแล้ว', 'Closed')}</span>` : ''}
            ${submitted ? `<span class="tag ok">✅ ${L('ส่งคำตอบแล้ว', 'Voted')}</span>` : ''}
          </div>
          <h4 class="pf-title">${esc(f.title || L('ร่วมโหวต / ให้คะแนน', 'Vote & Rate'))}</h4>
        </div>
        <span class="pf-cnt">👥 <b>${num(totalV)}</b> ${L('คนร่วมแล้ว', 'voted')}</span>
      </div>

      ${choiceItems.length ? `<div class="pf-sec">
        ${!locked ? `<small class="muted pf-hint">${maxPick === 1 ? L('แตะเลือก 1 ตัวเลือกที่ถูกใจที่สุด', 'Tap to select 1 option') : L(`แตะเลือกได้สูงสุด ${maxPick} ตัวเลือก (เลือกแล้ว ${picks.size}/${maxPick})`, `Select up to ${maxPick} (${picks.size}/${maxPick})`)}</small>` : ''}
        <div class="pf-choices">${sortedChoices.map((it, idx) => {
          const cnt = Number(st.picks?.[it.id] || 0);
          const pct = totalPickVotes > 0 ? Math.round((100 * cnt) / totalPickVotes) : 0;
          const isMine = locked ? myPicks.has(it.id) : picks.has(it.id);
          const medal = showLiveBars && cnt > 0 && idx < 3 ? ['🥇', '🥈', '🥉'][idx] : '';
          return `<button type="button" class="pf-choice ${isMine ? 'on' : ''} ${showLiveBars ? 'res' : ''}" data-pf-pick="${esc(it.id)}" ${locked ? 'disabled' : ''}>
            ${showLiveBars ? `<i class="pf-bar" style="width:${pct}%"></i>` : ''}
            <span class="pf-chk">${isMine ? '✓' : ''}</span>
            <span class="pf-clbl grow">${medal ? `${medal} ` : ''}${esc(it.label)}</span>
            ${showLiveBars ? `<span class="pf-cval"><b>${num(cnt)}</b> <small>(${pct}%)</small></span>` : ''}
          </button>`;
        }).join('')}</div>
      </div>` : ''}

      ${starItems.length ? `<div class="pf-sec">
        <div class="pf-stars-list">${starItems.map((it) => {
          const cur = locked ? Number(myStars[it.id] || 0) : Number(stars[it.id] || 0);
          const info = st.stars?.[it.id];
          return `<div class="pf-star-row">
            <div class="pf-star-lbl">
              <b>${esc(it.label)}</b>
              ${showLiveBars && info ? `<span class="pf-avg-pill">⭐ ${Number(info.avg).toFixed(1)} <small>(${num(info.count)})</small></span>` : ''}
            </div>
            <div class="pf-star-btns">${[1, 2, 3, 4, 5].map((n) => `
              <button type="button" class="pf-star ${cur >= n ? 'on' : ''}" data-pf-star="${esc(it.id)}" data-pf-val="${n}" ${locked ? 'disabled' : ''} aria-label="${n} stars">★</button>
            `).join('')}</div>
          </div>`;
        }).join('')}</div>
      </div>` : ''}

      ${textItems.length ? `<div class="pf-sec">
        ${textItems.map((it) => `<label class="pf-txt-f">
          <span>${esc(it.label)}</span>
          <input class="input" data-pf-txt="${esc(it.id)}" maxlength="300" value="${esc(locked ? (myTexts[it.id] || '') : (texts[it.id] || ''))}" ${locked ? 'disabled' : ''} placeholder="${L('พิมพ์คำตอบของคุณ…', 'Type your answer…')}">
        </label>`).join('')}
      </div>` : ''}

      <div class="pf-foot">
        ${!locked
          ? `<button type="button" class="btn primary pf-sub-btn" id="pfSubmit" ${busy ? 'disabled' : ''}>${busy ? L('กำลังบันทึก…', 'Submitting…') : (f.mode === 'vote' ? '🗳️ ' + L('ส่งผลโหวตเลย!', 'Submit Vote!') : f.mode === 'rating' ? '⭐ ' + L('ส่งคะแนนดาวเลย!', 'Submit Rating!') : '📩 ' + L('ส่งคำตอบเลย!', 'Submit Form!'))}</button>`
          : `<small class="muted">${submitted ? (data.can_see_res ? L('ขอบคุณที่ร่วมโหวต! แสดงผลคะแนนเรียลไทม์ด้านบน', 'Thanks for voting! Live results shown above.') : L('บันทึกผลโหวตเรียบร้อยแล้ว · รอแอดมินประกาศผลอย่างเป็นทางการ', 'Vote recorded! Waiting for official announcement.')) : L('ปิดรับการโหวตสำหรับโพสนี้แล้ว', 'Voting is closed for this post.')}</small>`}
      </div>
    </div>`;

    host.querySelectorAll('[data-pf-pick]').forEach((b) => {
      b.addEventListener('click', () => {
        if (locked) return;
        const id = b.dataset.pfPick;
        if (picks.has(id)) {
          picks.delete(id);
        } else {
          if (maxPick === 1) picks.clear();
          else if (picks.size >= maxPick) return toast(L(`เลือกได้สูงสุด ${maxPick} ตัวเลือกครับ`, `Max ${maxPick} selections`), 'info');
          picks.add(id);
        }
        paint();
      });
    });

    host.querySelectorAll('[data-pf-star]').forEach((b) => {
      b.addEventListener('click', () => {
        if (locked) return;
        stars[b.dataset.pfStar] = Number(b.dataset.pfVal);
        paint();
      });
    });

    host.querySelectorAll('[data-pf-txt]').forEach((inp) => {
      inp.addEventListener('input', () => { texts[inp.dataset.pfTxt] = inp.value; });
    });

    host.querySelector('#pfSubmit')?.addEventListener('click', async () => {
      if (busy || locked) return;
      if (choiceItems.length && picks.size === 0) return toast(L('กรุณาเลือกอย่างน้อย 1 ตัวเลือกก่อนส่งครับ', 'Please choose at least 1 option'), 'bad');
      if (starItems.length && Object.keys(stars).length === 0) return toast(L('กรุณาให้คะแนนดาวอย่างน้อย 1 หัวข้อครับ', 'Please rate at least 1 item'), 'bad');
      busy = true;
      paint();
      const sv = await rpc('post_form_submit', {
        p_news_id: Number(newsId),
        p_answers: { picks: [...picks], stars, texts },
      });
      busy = false;
      if (!report(sv, L('บันทึกผลโหวตเรียบร้อยแล้ว!', 'Your vote has been saved!'))) { paint(); return; }
      data = sv.data;
      paint();
      import('./fx.js').then((fx) => fx.confetti({ count: 36 })).catch(() => {});
    });
  };

  paint();
}
