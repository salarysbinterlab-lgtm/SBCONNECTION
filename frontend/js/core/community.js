// js/core/community.js — ฟีดหน้าแรกแบบเฟซบุ๊ก (#0095 · api.feed) · ข่าวปักหมุดอยู่บน
// ยังไม่เห็นขึ้นก่อน · การ์ดที่โผล่บนจอ ≥1 วิ = เห็นแล้ว (จำตามบัญชี) → รีเฟรชครั้งหน้าหายไป · ดูย้อนหลังได้ท้ายฟีด
// คนหลายคนเรื่องเดียวกันวันเดียว = การ์ดรวม · ของบริษัทมาก่อน · ชนิดเดียวกันติดกันไม่เกิน 2 · คำชมไม่ขึ้นฟีด (อยู่ในแจ้งเตือน)
// ปุ่ม "มี N อัปเดตใหม่" เช็กทุก 90 วิ · มือถือดึงลงเพื่อรีเฟรช
import { rpc } from './api.js';
import { L, esc, icon, avatar, ago, num, pick, empty, stEmoji, $ } from './ui.js';
import { socialBar, initSocial } from './social.js';
import { medalSvg, medalName, tierName, kudosDialog } from './medal.js';

const MONTHS_TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dateTile = (iso) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return `<div class="date-tile"><small>${L(MONTHS_TH[m - 1], MONTHS_EN[m - 1])}</small><b>${d}</b><small>${lang543(y)}</small></div>`;
};
const lang543 = (y) => L(String(y + 543), String(y));
const who = (p, me) => `<a class="c-who" href="#/people/${encodeURIComponent(p.emp_id)}">${avatar(p.avatar, p.name, 40)}</a>
  <div class="grow"><a class="c-name" href="#/people/${encodeURIComponent(p.emp_id)}">${esc(p.name)}</a> ${stEmoji(p.status)}${me ? ` <span class="tag">${L('คุณ', 'You')}</span>` : ''}`;
let postCardFn = null;   // จาก views/home.js (โหลดตอน mount)

function card(i) {
  const t = i.type;
  if (t === 'news') return postCardFn ? postCardFn({ ...i, publish_at: i.at }) : '';
  if (t === 'poll') {
    return `<article class="card c-card c-poll"><div class="c-row"><span class="c-ic">🗳️</span>
        <div class="grow"><p class="c-kicker">${i.team ? L('โพลใหม่ของทีม', 'New team poll') : L('โพลใหม่', 'New poll')}${i.points ? ` · <span class="tag accent">+${num(i.points)} ${L('แต้ม', 'pts')}</span>` : ''}</p>
          <p class="c-title">${esc(L(i.question, i.question_en || i.question))}</p>
          <small class="muted">${L(`ตอบแล้ว ${num(i.total)} คน`, `${num(i.total)} responses`)} · ${ago(i.at)}</small></div>
        <a class="btn ${i.open && !i.voted ? 'primary' : ''} sm" href="#/polls">${i.voted ? L('ดูผล', 'Results') : i.open ? L('ร่วมโหวต', 'Vote') : L('ปิดแล้ว', 'Closed')}</a></div>
      ${socialBar('poll', i.id, i.social, false, false)}</article>`;
  }
  if (t === 'reward') {
    return `<article class="card c-card c-reward"><div class="c-row">
        <span class="c-reward-pic">${i.image ? `<img src="${esc(i.image)}" alt="" loading="lazy">` : icon('gift', 30)}</span>
        <div class="grow"><p class="c-kicker">🎁 ${L('ของรางวัลใหม่มาแล้ว!', 'New reward just landed!')}</p>
          <p class="c-title">${esc(L(i.name, i.name_en || i.name))}</p>
          <small class="muted">${num(i.cost)} ${L('แต้ม', 'pts')} · ${L('เหลือ', 'left')} ${num(i.stock)} · ${ago(i.at)}</small></div>
        <a class="btn sm" href="#/rewards">${L('ดูของรางวัล', 'View')}</a></div>
      ${socialBar('reward', i.id, i.social, false, false)}</article>`;
  }
  if (t === 'star') {
    const mo = new Date(i.month).toLocaleDateString(L('th-TH', 'en-GB'), { month: 'long', year: 'numeric' });
    return `<article class="card c-card c-star"><p class="c-kicker">⭐ ${L('ดาวเด่นประจำเดือน', 'Stars of the month')} · ${esc(mo)}</p>
      <div class="c-stars">${i.items.map((x) => `<a class="c-star-p r${x.rank}" href="#/people/${encodeURIComponent(x.who.emp_id)}">
          <span class="c-star-medal">${['🥇', '🥈', '🥉'][x.rank - 1]}</span>${avatar(x.who.avatar, x.who.name, x.rank === 1 ? 64 : 52)}
          <b class="ellipsis">${esc(x.who.nick_th || x.who.name)}</b><small class="muted">${num(x.points)} ${L('แต้ม', 'pts')}</small></a>`).join('')}</div>
      ${socialBar('star', i.id, i.social, false, false)}</article>`;
  }
  if (t === 'cert') {
    return `<article class="card c-card c-cert"><div class="c-row">${who(i.who, i.me)}
        <p class="c-line">🎓 ${L('ผ่านการอบรม', 'completed')} <b>${esc(L(i.training, i.training_en || i.training))}</b></p>
        <small class="muted">${i.provider ? esc(i.provider) + ' · ' : ''}${ago(i.at)}</small></div></div>
      ${socialBar('cert', i.id, i.social, false, false)}</article>`;
  }
  if (t === 'medal') {
    const m = i.medal;
    return `<article class="card c-card c-medal tier-${esc(m.tier)}">
      <div class="c-congrats"><div class="c-medal-art">${medalSvg(m, 92)}</div>
        <div class="grow"><p class="c-kicker">${L('ยินดีด้วย!', 'Congratulations!')}</p>
          <p class="c-line"><a href="#/people/${encodeURIComponent(i.who.emp_id)}"><b>${esc(i.who.name)}</b></a> ${L('ได้เหรียญ', 'earned')}
            <b class="c-medal-name">${esc(medalName(m))}</b></p>
          <small class="muted">${esc(tierName(m.tier))} · ${ago(i.at)}</small>
          ${i.me ? '' : `<a class="link c-prof" href="#/people/${encodeURIComponent(i.who.emp_id)}">${L('ไปยินดีที่โปรไฟล์', 'Congratulate on profile')} ${icon('right', 12)}</a>`}</div>
        <a class="c-av-big" href="#/people/${encodeURIComponent(i.who.emp_id)}">${avatar(i.who.avatar, i.who.name, 64)}</a></div></article>`;
  }
  if (t === 'group') return groupCard(i);
  if (t === 'mission') {
    return `<article class="card c-card c-mission"><div class="c-row">
        <span class="c-reward-pic">${i.image ? `<img src="${esc(i.image)}" alt="" loading="lazy">` : icon('target', 30)}</span>
        <div class="grow"><p class="c-kicker">🎯 ${i.team ? L('ภารกิจใหม่ของทีม', 'New team mission') : L('ภารกิจใหม่', 'New mission')}${i.points ? ` · <span class="tag accent">+${num(i.points)} ${L('แต้ม', 'pts')}</span>` : ''}</p>
          <p class="c-title">${esc(L(i.title, i.title_en || i.title))}</p>
          <small class="muted">${i.end_at ? L('ถึง ', 'Until ') + new Date(i.end_at).toLocaleDateString(L('th-TH', 'en-GB'), { day: 'numeric', month: 'short' }) + ' · ' : ''}${ago(i.at)}</small></div>
        <a class="btn primary sm" href="#/missions">${L('ทำภารกิจ', 'Start')}</a></div></article>`;
  }
  if (t === 'training') {
    return `<article class="card c-card c-training"><div class="c-row"><span class="c-ic">🎓</span>
        <div class="grow"><p class="c-kicker">${i.team ? L('อบรมใหม่ของทีม', 'New team training') : L('อบรมใหม่', 'New training')}${i.points ? ` · <span class="tag accent">+${num(i.points)} ${L('แต้ม', 'pts')}</span>` : ''}</p>
          <p class="c-title">${esc(L(i.title, i.title_en || i.title))}</p>
          <small class="muted">${i.provider ? esc(i.provider) + ' · ' : ''}${i.hours ? num(i.hours) + L(' ชม.', ' h') + ' · ' : ''}${ago(i.at)}</small></div>
        <a class="btn sm" href="#/training">${L('ดูรายละเอียด', 'Details')}</a></div></article>`;
  }
  if (t === 'announce') {
    return `<article class="card c-card c-announce"><div class="c-row"><span class="c-ic">📣</span>
        <div class="grow"><p class="c-kicker">${L('ประกาศจากบริษัท', 'Company announcement')}${i.by ? ` · ${esc(i.by.name)}` : ''}</p>
          <p class="c-title">${esc(L(i.title, i.title_en || i.title))}</p>
          ${i.body ? `<p class="c-note">${esc(L(i.body, i.body_en || i.body))}</p>` : ''}
          <small class="muted">${ago(i.at)}</small></div></div></article>`;
  }
  if (t === 'note') {
    return `<article class="card c-card c-note"><div class="c-row">${who(i.who, i.me)}
        <small class="muted"> · ${L('อัปโน้ต', 'shared a note')} · ${ago(i.at)}</small>
        <p class="c-bubble">${esc(i.body)}</p></div></div>
      ${socialBar('note', i.id, i.social, false, false)}</article>`;
  }
  if (t === 'calendar') {
    return `<article class="card c-card c-cal ${i.kind === 'holiday' ? 'holiday' : ''}"><div class="c-row">${dateTile(i.day)}
        <div class="grow"><p class="c-kicker">${i.kind === 'holiday' ? L('วันหยุด', 'Holiday') : L('นัดหมาย / กิจกรรม', 'Event')}${i.by ? ` · ${esc(i.by.name)}` : ''}</p>
          <p class="c-title">${esc(L(i.label_th, i.label_en || i.label_th))}</p>
          ${i.time ? `<p class="c-meta">${icon('clock', 14)} ${esc(i.time)}</p>` : ''}
          ${i.note ? `<p class="c-note">${esc(i.note)}</p>` : ''}
          <a class="link" href="#/calendar">${L('ดูในปฏิทิน', 'Open calendar')} ${icon('right', 12)}</a></div></div>
      ${socialBar('calendar', i.id, i.social, false, false)}</article>`;
  }
  // วันเกิด / ครบรอบ / คนใหม่ → การ์ดฉลอง + ปุ่มอวยพร
  const ic = t === 'birthday' ? 'birthday' : t === 'anniversary' ? 'anniversary' : 'welcome';
  const line = t === 'birthday' ? L('วันนี้วันเกิด 🎂', 'Birthday today 🎂')
    : t === 'anniversary' ? L(`ครบรอบทำงาน ${i.years} ปีวันนี้ 🎉`, `${i.years}-year work anniversary today 🎉`)
    : L('พนักงานใหม่ ยินดีต้อนรับสู่ทีม 👋', 'New joiner — welcome to the team 👋');
  return `<article class="card c-card c-celeb c-${t}"><div class="c-row">
      <span class="c-celeb-av">${avatar(i.who.avatar, i.who.name, 56)}<img src="img/ui/ic-${ic}.webp" width="26" height="26" alt=""></span>
      <div class="grow"><a class="c-name" href="#/people/${encodeURIComponent(i.who.emp_id)}">${esc(i.who.name)}</a>
        <p class="c-line">${line}</p></div>
      ${i.me ? '' : `<button class="btn primary sm" data-cheer='${esc(JSON.stringify({ emp_id: i.who.emp_id, name: i.who.name, t, years: i.years || 0 }))}'>${L('อวยพร', 'Cheer')}</button>`}</div></article>`;
}

function todayStrip(list) {
  if (!list?.length) return '';
  return `<div class="card pad c-today"><p class="card-title">${icon('calendar', 16)} ${L('วันนี้ในปฏิทิน', 'Today on the calendar')}</p>
    <ul>${list.map((c) => `<li class="${c.kind}"><b>${esc(L(c.label_th, c.label_en || c.label_th))}</b>${c.time ? ` <span class="muted">· ${esc(c.time)}</span>` : ''}
      ${c.note ? `<small class="muted" style="display:block">${esc(c.note)}</small>` : ''}</li>`).join('')}</ul></div>`;
}

// ── การ์ดรวม (หลายคน เรื่องเดียวกัน วันเดียวกัน) ───────────────────────────────────────
function dayText(d) {
  const th = (x) => new Date(new Date(x).getTime() + 7 * 3600e3).toISOString().slice(0, 10);
  if (d === th(Date.now())) return L('วันนี้', 'Today');
  if (d === th(Date.now() - 864e5)) return L('เมื่อวาน', 'Yesterday');
  const [, m, dd] = d.split('-').map(Number);
  return `${dd} ${L(MONTHS_TH[m - 1], MONTHS_EN[m - 1])}`;
}
function groupCard(g) {
  const d = dayText(g.day), n = g.count;
  const head = {
    medal: ['🏅', L(`${d} ${n} คนได้เหรียญใหม่`, `${d}: ${n} people earned medals`)],
    cert: ['🎓', L(`${d} ${n} คนผ่านการอบรม`, `${d}: ${n} people completed training`)],
    birthday: ['🎂', L(`วันนี้วันเกิด ${n} คน`, `${n} birthdays today`)],
    anniversary: ['🎉', L(`วันนี้ครบรอบทำงาน ${n} คน`, `${n} work anniversaries today`)],
    newcomer: ['👋', L(`พนักงานใหม่ ${n} คน ยินดีต้อนรับ`, `${n} new joiners — welcome`)],
  }[g.sub] || ['✨', `${n}`];
  const people = g.items.map((x) => {
    const p = x.who, sub = g.sub === 'medal' ? `<span class="cg-medal">${medalSvg(x.medal, 26)}</span>` : '';
    const line = g.sub === 'medal' ? esc(medalName(x.medal)) : g.sub === 'cert' ? esc(L(x.training, x.training_en || x.training))
      : g.sub === 'anniversary' ? L(`${x.years} ปี`, `${x.years} yrs`) : esc(pick(p, 'pos') || '');
    return `<a class="cg-p" href="#/people/${encodeURIComponent(p.emp_id)}" title="${esc(p.name)}">
      <span class="cg-av">${avatar(p.avatar, p.name, 48)}${sub}</span><b class="ellipsis">${esc(p.nick_th || p.name)}</b><small class="muted ellipsis">${line}</small></a>`;
  }).join('');
  return `<article class="card c-card c-group c-g-${esc(g.sub)}"><p class="c-kicker">${head[0]} ${head[1]}</p>
    <div class="cg-row">${people}${n > g.items.length ? `<span class="cg-more">+${num(n - g.items.length)}</span>` : ''}</div>
    <small class="muted">${L('กดที่รูปเพื่อไปยินดี/อวยพรในโปรไฟล์', 'Tap a photo to cheer them on their profile')}</small></article>`;
}

/** วางฟีดลงใน el */
export async function mountCommunity(el) {
  initSocial();
  if (!postCardFn) postCardFn = (await import('../views/home.js')).postCard;
  let scope = 'all', items = [], shown = 0, busy = false, loadedAt = null, hist = null, histBusy = false;
  const PAGE = 12;
  el.innerHTML = `<div class="c-head"><h3>${L('ฟีด', 'Feed')}</h3>
      <div class="tabs sm" role="tablist"><button data-scope="all" class="on">${L('ทั้งบริษัท', 'Everyone')}</button><button data-scope="team">${L('ทีมของฉัน', 'My team')}</button></div></div>
    <button class="c-newpill" id="cNew" hidden></button><div class="c-ptr" id="cPtr" aria-hidden="true">${icon('refresh', 18)}</div>
    <div id="cPinned" class="stack"></div><div id="cToday"></div><div id="cList" class="stack"></div><div id="cMore" class="c-more"></div>
    <div id="cHist" class="stack"></div><div id="cHistMore" class="c-more"></div>`;
  const list = $('#cList', el), moreEl = $('#cMore', el), pill = $('#cNew', el), histEl = $('#cHist', el), histMore = $('#cHistMore', el);

  // ── เห็นแล้ว: โผล่บนจอ ≥60% นาน ≥1 วิ → จำ (ส่งเป็นชุดทุก 4 วิ / ตอนออกจากหน้า) ──
  const pend = new Set(), timers = new Map(), done = new Set();
  const flush = () => {
    if (!pend.size) return;
    const keys = [...pend]; pend.clear();
    rpc('feed_seen', { p_keys: keys }).catch(() => keys.forEach((k) => pend.add(k)));
  };
  const seenObs = 'IntersectionObserver' in window ? new IntersectionObserver((es) => {
    for (const e of es) {
      const keys = e.target.dataset.keys; if (!keys) continue;
      if (e.isIntersecting) {
        if (!timers.has(e.target)) timers.set(e.target, setTimeout(() => {
          timers.delete(e.target); seenObs.unobserve(e.target);
          JSON.parse(keys).forEach((k) => { if (!done.has(k)) { done.add(k); pend.add(k); } });
        }, 1000));
      } else if (timers.has(e.target)) { clearTimeout(timers.get(e.target)); timers.delete(e.target); }
    }
  }, { threshold: 0.6 }) : null;
  const flushT = setInterval(() => { if (!el.isConnected) return stop(); flush(); }, 4000);
  const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', flush);

  const watch = (root) => root.querySelectorAll(':scope > [data-keys]').forEach((n) => seenObs?.observe(n));
  const cardWithKeys = (i) => {
    const h = card(i); if (!h) return '';
    const keys = JSON.stringify(i.keys || [i.k]);
    return h.replace(/^(\s*<article\b)/, `$1 data-keys='${esc(keys)}'`);
  };

  // ── ยังไม่เห็น ──
  const paintMore = () => {
    const next = items.slice(shown, shown + PAGE); shown += next.length;
    const box = document.createElement('div'); box.innerHTML = next.map(cardWithKeys).join('');
    const nodes = [...box.children]; nodes.forEach((n) => list.appendChild(n)); nodes.forEach((n) => n.dataset.keys && seenObs?.observe(n));
    if (shown < items.length) moreEl.innerHTML = `<div class="c-sentinel"></div>`;
    else moreEl.innerHTML = `<div class="c-caught">${items.length ? `<p>🎉 ${L('ดูครบแล้ว', "You're all caught up")}</p>` : empty(L('ยังไม่มีเรื่องใหม่', 'Nothing new right now'), 'bunny')}
        ${hist ? '' : `<button class="btn sm" data-hist>${icon('history', 16)} ${L('ดูย้อนหลัง', 'See earlier posts')}</button>`}</div>`;
    const sen = $('.c-sentinel', moreEl); if (sen) moreObs?.observe(sen);
  };
  const moreObs = 'IntersectionObserver' in window ? new IntersectionObserver((es) => {
    if (es.some((x) => x.isIntersecting)) { moreObs.disconnect(); paintMore(); }
  }, { rootMargin: '500px' }) : null;

  const load = async () => {
    if (busy) return; busy = true;
    flush();
    pill.hidden = true; hist = null; histEl.innerHTML = ''; histMore.innerHTML = '';
    list.innerHTML = '<div class="skel" style="height:120px"></div>'; moreEl.innerHTML = '';
    const r = await rpc('feed', { p_scope: scope, p_mode: 'new', p_limit: 15 });
    busy = false;
    if (!el.isConnected) return;
    if (!r.ok) { list.innerHTML = ''; return; }
    items = r.data.items; shown = 0; loadedAt = r.data.loaded_at;
    list.innerHTML = '';
    $('#cToday', el).innerHTML = todayStrip(r.data.today);
    $('#cPinned', el).innerHTML = (r.data.pinned || []).map((n) => postCardFn ? postCardFn(n) : '').join('');
    paintMore();
    if (!moreObs) while (shown < items.length) paintMore();
  };

  // ── ย้อนหลัง (ตามเวลา รวมที่เห็นแล้ว) ──
  const loadHist = async () => {
    if (histBusy || hist?.end) return; histBusy = true;
    if (!hist) { hist = { before: null, end: false }; histEl.innerHTML = `<p class="c-hist-h">${icon('history', 16)} ${L('ย้อนหลัง', 'Earlier')}</p>`; $('[data-hist]', moreEl)?.remove(); }
    histMore.innerHTML = '<div class="skel" style="height:60px"></div>';
    const r = await rpc('feed', { p_scope: scope, p_mode: 'history', p_before: hist.before, p_limit: 15 });
    histBusy = false;
    if (!el.isConnected || !r.ok) { histMore.innerHTML = ''; return; }
    histEl.insertAdjacentHTML('beforeend', r.data.items.map(card).join(''));
    hist.before = r.data.next_before; hist.end = !r.data.next_before;
    histMore.innerHTML = hist.end ? `<p class="muted t-center small">${L('สุดทางแล้ว (60 วันล่าสุด)', 'That’s everything from the last 60 days')}</p>`
      : `<button class="btn block" data-hist>${L('โหลดเพิ่ม', 'Load more')}</button>`;
  };

  // ── มีอัปเดตใหม่ (ทุก 90 วิ ตอนเปิดหน้าอยู่) ──
  const poll = setInterval(async () => {
    if (!el.isConnected) return stop();
    if (document.visibilityState !== 'visible' || !loadedAt || busy) return;
    const r = await rpc('feed_new_count', { p_since: loadedAt });
    if (!r.ok || !el.isConnected) return;
    if (r.data.n > 0) { pill.hidden = false; pill.innerHTML = `↑ ${L(`มี ${r.data.n} อัปเดตใหม่`, `${r.data.n} new update${r.data.n > 1 ? 's' : ''}`)}`; }
  }, 90000);
  const refresh = () => { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); load(); };

  // ── ดึงลงเพื่อรีเฟรช (มือถือ) ──
  const ptr = $('#cPtr', el); let y0 = null, dy = 0;
  const ts = (e) => { y0 = window.scrollY <= 0 && e.touches.length === 1 ? e.touches[0].clientY : null; dy = 0; };
  const tm = (e) => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); ptr.style.setProperty('--d', Math.min(dy, 90) + 'px'); ptr.classList.toggle('on', dy > 8); ptr.classList.toggle('go', dy > 70); };
  const te = () => { if (y0 != null && dy > 70) load(); y0 = null; dy = 0; ptr.classList.remove('on', 'go'); ptr.style.removeProperty('--d'); };
  window.addEventListener('touchstart', ts, { passive: true }); window.addEventListener('touchmove', tm, { passive: true }); window.addEventListener('touchend', te);

  function stop() {
    clearInterval(poll); clearInterval(flushT); flush();
    seenObs?.disconnect(); moreObs?.disconnect(); timers.forEach(clearTimeout);
    document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', flush);
    window.removeEventListener('touchstart', ts); window.removeEventListener('touchmove', tm); window.removeEventListener('touchend', te);
  }

  el.addEventListener('click', (e) => {
    const s = e.target.closest('[data-scope]');
    if (s) { $$t(el).forEach((b) => b.classList.toggle('on', b === s)); scope = s.dataset.scope; return load(); }
    if (e.target.closest('#cNew')) return refresh();
    if (e.target.closest('[data-hist]')) return loadHist();
    const ch = e.target.closest('[data-cheer]');
    if (ch) {
      e.stopPropagation();
      const p = JSON.parse(ch.dataset.cheer);
      kudosDialog(p, p.t === 'birthday' ? L('สุขสันต์วันเกิดนะ 🎂', 'Happy birthday 🎂')
        : p.t === 'anniversary' ? L(`ยินดีด้วยครบ ${p.years} ปี 🎉`, `Congrats on ${p.years} years 🎉`) : L('ยินดีต้อนรับสู่ทีม 👋', 'Welcome to the team 👋'));
    }
  });
  load();
  return stop;
}
const $$t = (el) => [...el.querySelectorAll('[data-scope]')];
