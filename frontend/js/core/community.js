// js/core/community.js — ฟีดรวมหน้าแรก (ข่าว + ความเคลื่อนไหว) · ข่าวปักหมุดอยู่บน
// การ์ด: ข่าว · เพื่อนได้เหรียญ · ได้รับคำชม · โน้ต (แท็บทีม) · นัดในปฏิทิน · โพลใหม่ · ของรางวัลใหม่ · ดาวเด่นประจำเดือน · ผ่านอบรม
//        วันเกิด/ครบรอบ/คนใหม่ · แท็บ ทั้งบริษัท / ทีมของฉัน · เลื่อนถึงท้ายแล้วโหลดต่อเอง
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

/** วางฟีดรวมลงใน el */
export async function mountCommunity(el) {
  initSocial();
  if (!postCardFn) postCardFn = (await import('../views/home.js')).postCard;
  let scope = 'all'; let cursor = null; let busy = false; let more = true; let obs = null;
  el.innerHTML = `<div class="c-head"><h3>${L('ฟีด', 'Feed')}</h3>
      <div class="tabs sm" role="tablist"><button data-scope="all" class="on">${L('ทั้งบริษัท', 'Everyone')}</button><button data-scope="team">${L('ทีมของฉัน', 'My team')}</button></div></div>
    <div id="cPinned" class="stack"></div><div id="cToday"></div><div id="cList" class="stack"></div><div id="cMore" class="c-more"></div>`;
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
    if (reset) {
      list.innerHTML = ''; $('#cToday', el).innerHTML = todayStrip(r.data.today);
      $('#cPinned', el).innerHTML = (r.data.pinned || []).map((n) => postCardFn ? postCardFn(n) : '').join('');
    }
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
