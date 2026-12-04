// js/core/community.js — ฟีดชุมชน (ต่อจากข่าวในหน้าแรก)
// การ์ด: เพื่อนได้เหรียญ · ได้รับคำชม · โน้ต · นัดในปฏิทิน · วันเกิด/ครบรอบ/คนใหม่ · แท็บ ทั้งบริษัท / ทีมของฉัน · เลื่อนแล้วโหลดเพิ่ม
import { rpc } from './api.js';
import { L, esc, icon, avatar, ago, empty, $ } from './ui.js';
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
  <div class="grow"><a class="c-name" href="#/people/${encodeURIComponent(p.emp_id)}">${esc(p.name)}</a>${me ? ` <span class="tag">${L('คุณ', 'You')}</span>` : ''}`;

function card(i) {
  const t = i.type;
  if (t === 'medal') {
    const m = i.medal;
    return `<article class="card c-card c-medal tier-${esc(m.tier)}">
      <div class="c-congrats"><div class="c-medal-art">${medalSvg(m, 92)}</div>
        <div class="grow"><p class="c-kicker">${L('ยินดีด้วย!', 'Congratulations!')}</p>
          <p class="c-line"><a href="#/people/${encodeURIComponent(i.who.emp_id)}"><b>${esc(i.who.name)}</b></a> ${L('ได้เหรียญ', 'earned')}
            <b class="c-medal-name">${esc(medalName(m))}</b></p>
          <small class="muted">${esc(tierName(m.tier))} · ${ago(i.at)}</small></div>
        <a class="c-av-big" href="#/people/${encodeURIComponent(i.who.emp_id)}">${avatar(i.who.avatar, i.who.name, 64)}</a></div>
      ${socialBar('medal', i.id, i.social, false, false)}</article>`;
  }
  if (t === 'kudos') {
    return `<article class="card c-card c-kudos"><div class="c-row">${who(i.who, i.me)}
        <p class="c-line">${L('ได้รับคำชมจาก', 'received kudos from')} <a href="#/people/${encodeURIComponent(i.from.emp_id)}"><b>${esc(i.from.name)}</b></a> 👏</p>
        <small class="muted">${ago(i.at)} · ${L('ข้อความอยู่ในหน้าโปรไฟล์', 'Message on their profile')}</small></div>
        <img class="c-sticker" src="img/ui/st-hello.webp" width="64" height="64" alt="" loading="lazy"></div>
      ${socialBar('kudos', i.id, i.social, false, false)}</article>`;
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

/** วางฟีดชุมชนลงใน el (ต่อจากข่าว) */
export function mountCommunity(el) {
  initSocial();
  let scope = 'all'; let cursor = null; let busy = false; let more = true; let obs = null;
  el.innerHTML = `<div class="c-head"><h3>${L('ความเคลื่อนไหวของเพื่อนๆ', 'Community')}</h3>
      <div class="tabs sm" role="tablist"><button data-scope="all" class="on">${L('ทั้งบริษัท', 'Everyone')}</button><button data-scope="team">${L('ทีมของฉัน', 'My team')}</button></div></div>
    <div id="cToday"></div><div id="cList" class="stack"></div><div id="cMore" class="c-more"></div>`;
  const list = $('#cList', el); const moreEl = $('#cMore', el);
  const load = async (reset) => {
    if (busy || (!reset && !more)) return;
    busy = true;
    if (reset) { cursor = null; more = true; list.innerHTML = '<div class="skel" style="height:120px"></div>'; }
    moreEl.innerHTML = reset ? '' : '<div class="skel" style="height:60px"></div>';
    const r = await rpc('community_feed', { p_scope: scope, p_before: cursor, p_limit: 15 });
    busy = false;
    if (!el.isConnected) return;
    if (!r.ok) { moreEl.innerHTML = ''; if (reset) list.innerHTML = ''; return; }
    if (reset) { list.innerHTML = ''; $('#cToday', el).innerHTML = todayStrip(r.data.today); }
    const items = r.data.items;
    list.insertAdjacentHTML('beforeend', items.map(card).join(''));
    more = !!r.data.more && items.length > 0;
    if (items.length) cursor = items[items.length - 1].at;
    moreEl.innerHTML = more ? `<button class="btn block" data-more>${L('โหลดเพิ่ม', 'Load more')}</button>`
      : (list.children.length ? `<p class="muted t-center small">${L('ดูครบแล้ว', "You're all caught up")}</p>` : empty(L('ยังไม่มีความเคลื่อนไหว', 'Nothing yet'), 'bunny'));
  };
  el.addEventListener('click', (e) => {
    const s = e.target.closest('[data-scope]');
    if (s) { $$t(el).forEach((b) => b.classList.toggle('on', b === s)); scope = s.dataset.scope; return load(true); }
    if (e.target.closest('[data-more]')) return load(false);
    const ch = e.target.closest('[data-cheer]');
    if (ch) {
      e.stopPropagation();
      const p = JSON.parse(ch.dataset.cheer);
      kudosDialog(p, p.t === 'birthday' ? L('สุขสันต์วันเกิดนะ 🎂', 'Happy birthday 🎂')
        : p.t === 'anniversary' ? L(`ยินดีด้วยครบ ${p.years} ปี 🎉`, `Congrats on ${p.years} years 🎉`) : L('ยินดีต้อนรับสู่ทีม 👋', 'Welcome to the team 👋'));
    }
  });
  // เลื่อนถึงท้ายแล้วโหลดต่อเอง
  if ('IntersectionObserver' in window) {
    obs = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting) && more && cursor) load(false); }, { rootMargin: '400px' });
    obs.observe(moreEl);
  }
  load(true);
}
const $$t = (el) => [...el.querySelectorAll('[data-scope]')];
