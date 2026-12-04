// js/views/news.js — ข่าวสาร: รายการ (ทั้งหมด/ยังไม่อ่าน/ปักหมุด) + หน้าอ่าน (เปิดอ่านครั้งแรกได้แต้ม)
import { rpc } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { L, esc, icon, num, date, pick, toast, report, nl2br, empty, $, $$ } from '../core/ui.js';
import { go } from '../core/router.js';
import { postCard } from './home.js';
import { socialBar, initSocial, openMarked } from '../core/social.js';

export default async function news(view, id) {
  initSocial();
  if (id) return detail(view, Number(id));
  let tab = 'all';
  view.innerHTML = `<div class="page" style="max-width:860px">
    <div class="page-head"><h2>${icon('news', 26)} ${L('ข่าวสาร', 'News')}</h2><img class="head-art" src="img/ui/st-news.webp" alt="" aria-hidden="true" loading="lazy"><span class="spacer"></span></div>
    <div class="tabs" id="tabs">
      <button data-t="all" class="on">${L('ทั้งหมด', 'All')}</button><button data-t="unread">${L('ยังไม่อ่าน', 'Unread')}</button><button data-t="pinned">${L('ปักหมุด', 'Pinned')}</button>
    </div><div id="list" class="stack"><div class="skel" style="height:200px"></div></div>
    <div id="moreWrap" style="text-align:center;margin-top:16px"></div></div>`;
  let items = [];
  const load = async (before) => {
    const r = await rpc('news_list', { p_limit: 20, p_before_id: before || null });
    if (!report(r)) return;
    items = before ? items.concat(r.data.items) : r.data.items;
    paint(r.data.items.length === 20);
  };
  const paint = (hasMore) => {
    const show = items.filter((n) => tab === 'all' || (tab === 'unread' && !n.read) || (tab === 'pinned' && n.pinned));
    $('#list', view).innerHTML = show.length ? show.map(postCard).join('') : `<div class="card">${empty(L('ไม่มีข่าวในหมวดนี้', 'Nothing here'), 'news')}</div>`;
    $('#moreWrap', view).innerHTML = hasMore ? `<button class="btn" id="more">${L('โหลดเพิ่ม', 'Load more')}</button>` : '';
  };
  view.addEventListener('click', (e) => {
    const t = e.target.closest('[data-t]');
    if (t) { tab = t.dataset.t; $$('#tabs button', view).forEach((b) => b.classList.toggle('on', b === t)); paint(false); return; }
    if (e.target.closest('#more')) return load(items.at(-1)?.id);
    const n = e.target.closest('[data-news]'); if (n) go('news/' + n.dataset.news);
  });
  load();
}

async function detail(view, id) {
  view.innerHTML = `<div class="page" style="max-width:760px"><div class="skel" style="height:320px"></div></div>`;
  const r = await rpc('news_list', { p_limit: 50 });
  const n = r.ok ? r.data.items.find((x) => x.id === id) : null;
  if (!n) { view.innerHTML = `<div class="page"><div class="card">${empty(L('ไม่พบข่าวนี้', 'News not found'), 'news')}</div></div>`; return; }
  view.innerHTML = `<div class="page" style="max-width:760px">
    <a href="#/news" class="btn ghost sm">${icon('left', 16)} ${L('ข่าวทั้งหมด', 'All news')}</a>
    <article class="card" style="margin-top:12px;overflow:hidden">
      ${n.image ? `<img src="${esc(n.image.replace(/sz=w\d+/, 'sz=w1600'))}" alt="" style="width:100%;max-height:460px;object-fit:cover">` : ''}
      <div class="pad">
        <div class="row wrap">${n.pinned ? `<span class="tag accent">${icon('pin', 12)} ${L('ปักหมุด', 'Pinned')}</span>` : ''}<span class="muted small">${date(n.publish_at, true)}</span>
          <span class="grow"></span><span id="pts">${n.points ? `<span class="tag ${n.read ? 'ok' : 'warn'}">${n.read ? L('รับแต้มแล้ว', 'Points received') : `+${num(n.points)} ${L('แต้ม', 'pts')}`}</span>` : ''}</span></div>
        <h2 style="margin-top:10px">${esc(pick(n, 'title'))}</h2>
        <div style="font-size:1.05em;line-height:1.75">${nl2br(pick(n, 'body'))}</div>
      </div>${socialBar('news', n.id, n.social, true)}</article></div>`;
  openMarked(view);
  if (!n.read) {
    const rr = await rpc('news_read', { p_news_id: id });
    if (rr.ok && rr.data.points > 0) {
      S.balance = rr.data.balance; emit('balance');
      toast(L(`อ่านข่าวรับ +${rr.data.points} แต้ม`, `+${rr.data.points} pts for reading`));
      const p = $('#pts', view); if (p) p.innerHTML = `<span class="tag ok">${L('รับแต้มแล้ว', 'Points received')}</span>`;
    }
  }
}
