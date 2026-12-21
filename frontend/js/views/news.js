// js/views/news.js — ข่าวสาร: รายการ (ทั้งหมด/ยังไม่อ่าน/ปักหมุด) + หน้าอ่าน (เปิดอ่านครั้งแรกได้แต้ม)
import { rpc, requestId } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { L, esc, icon, num, date, pick, toast, report, nl2br, empty, modal, layoutToggle, wireLayout, $, $$ } from '../core/ui.js';
import { go } from '../core/router.js';
import { postCard, collageHtml, linkPreviewHtml, openNewsPopup } from './home.js';
import { socialBar, initSocial, openMarked } from '../core/social.js';

export default async function news(view, id) {
  initSocial();
  if (id) return detail(view, Number(id));
  let tab = 'all';
  view.innerHTML = `<div class="page gc3d-page" style="max-width:960px">
    <section class="gc3d-hero p3d-hero p3d-news">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in">
        <div class="gc3d-hero-top">
          <span class="sp-live-pill"><i class="sp-live-dot"></i> 📰 SB NEWS STUDIO 3D</span>
          ${layoutToggle('news', 'list')}
        </div>
        <h2 class="gc3d-title">${L('ข่าวสารและประกาศบริษัท', 'Company News & Updates')}</h2>
        <p class="gc3d-sub" style="margin-bottom:0">${L('ติดตามข่าวสำคัญ อ่านครบเวลาที่กำหนดรับแต้มทันที และสะสมเข้า SB Season Pass', 'Stay up to date with company announcements and earn points for reading')}</p>
      </div>
    </section>
    <div class="tabs" id="tabs">
      <button data-t="all" class="on">${L('ทั้งหมด', 'All')}</button><button data-t="unread">${L('ยังไม่อ่าน', 'Unread')}</button><button data-t="pinned">${L('ปักหมุด', 'Pinned')}</button><button data-t="saved">${icon('archive', 14)} ${L('บันทึกไว้', 'Saved')}</button>
    </div><div id="ackBanner"></div><div id="list" class="stack news-list"><div class="skel" style="height:200px"></div></div>
    <div id="moreWrap" style="text-align:center;margin-top:16px"></div></div>`;
  wireLayout(view, 'news', '#list', 'list');
  let items = [], saved = new Set();
  rpc('news_bookmarks').then((b) => { if (b.ok) saved = new Set(b.data.ids); });
  rpc('news_acks_mine').then((a) => {
    if (!a.ok || !view.isConnected) return;
    const pend = a.data.required.filter((id) => !a.data.acked.includes(id));
    if (!pend.length) return;
    const t = (id) => esc(pick(items.find((n) => n.id === id) || { title: L('ประกาศ', 'Announcement') + ' #' + id }, 'title'));
    $('#ackBanner', view).innerHTML = `<div class="card pad ack-banner">${icon('pin', 18)} <div class="grow"><b>${L(`ประกาศที่ต้องกดรับทราบ ${pend.length} เรื่อง`, `${pend.length} announcement(s) need your acknowledgement`)}</b>
      ${pend.slice(0, 5).map((id) => `<a class="ack-link" href="#/news/${id}">${t(id)}</a>`).join('')}</div></div>`;
  });
  const load = async (before) => {
    const r = await rpc('news_list', { p_limit: 20, p_before_id: before || null });
    if (!report(r)) return;
    items = before ? items.concat(r.data.items) : r.data.items;
    paint(r.data.items.length === 20);
  };
  const paint = (hasMore) => {
    const show = items.filter((n) => !n.pinned && (tab === 'all' || (tab === 'unread' && !n.read) || (tab === 'saved' && saved.has(n.id))));
    $('#list', view).innerHTML = show.length ? show.map(postCard).join('') : `<div class="card">${empty(tab === 'saved' ? L('ยังไม่ได้บันทึกข่าว — กด "บันทึก" ในหน้าอ่านข่าว', 'No saved news yet — tap "Save" when reading') : L('ไม่มีข่าวในหมวดนี้', 'Nothing here'), tab === 'saved' ? 'archive' : 'news')}</div>`;
    $('#moreWrap', view).innerHTML = hasMore ? `<button class="btn" id="more">${L('โหลดเพิ่ม', 'Load more')}</button>` : '';
  };
  view.addEventListener('click', (e) => {
    if (e.target.closest('a[data-ext-link]')) return;
    const t = e.target.closest('[data-t]');
    if (t) { tab = t.dataset.t; $$('#tabs button', view).forEach((b) => b.classList.toggle('on', b === t)); paint(false); return; }
    if (e.target.closest('#more')) return load(items.at(-1)?.id);
    const n = e.target.closest('[data-news]');
    if (n) {
      const hit = items.find((x) => String(x.id) === n.dataset.news);
      if (hit) return openNewsPopup(hit, () => paint(false));
      go('news/' + n.dataset.news);
    }
  });
  load();
}

async function detail(view, id) {
  view.innerHTML = `<div class="page" style="max-width:760px"><div class="skel" style="height:320px"></div></div>`;
  const [r, bm, ak] = await Promise.all([rpc('news_list', { p_limit: 50 }), rpc('news_bookmarks'), rpc('news_acks_mine')]);
  const needAck = ak.ok && ak.data.required.includes(id), acked = ak.ok && ak.data.acked.includes(id);
  const n = r.ok ? r.data.items.find((x) => x.id === id) : null;
  let isSaved = bm.ok && bm.data.ids.includes(id);
  const body = String(pick(n || {}, 'body') || '');
  const mins = Math.max(1, Math.round(body.length / 700));            // ~700 ตัวอักษรไทย/นาที
  const related = r.ok ? r.data.items.filter((x) => x.id !== id).sort((a, b) => (a.read - b.read) || (b.id - a.id)).slice(0, 3) : [];
  if (!n) { view.innerHTML = `<div class="page"><div class="card">${empty(L('ไม่พบข่าวนี้', 'News not found'), 'news')}</div></div>`; return; }
  const imgs = Array.isArray(n.images) && n.images.length ? n.images : (n.image ? [n.image] : []);
  const readSec = Number(n.read_sec ?? 20);
  const mediaHtml = imgs.length > 1 || (n.layout && n.layout !== 'auto')
    ? collageHtml(imgs, n.layout)
    : imgs[0] ? `<img class="post-img" src="${esc(imgs[0].replace(/sz=w\d+/, 'sz=w1600'))}" alt="" data-lb="${esc(imgs[0].replace(/sz=w\d+/, 'sz=w1600'))}" style="width:100%;max-height:520px;object-fit:contain;background:color-mix(in srgb,var(--ink,#0f172a) 6%,var(--bg));cursor:zoom-in">` : '';
  view.innerHTML = `<div class="read-prog" aria-hidden="true"><i></i></div><div class="page" style="max-width:760px">
    <div class="row wrap" style="gap:8px"><a href="#/news" class="btn ghost sm">${icon('left', 16)} ${L('ข่าวทั้งหมด', 'All news')}</a><span class="grow"></span>
      <button class="btn sm ${isSaved ? 'primary' : ''}" id="save" aria-pressed="${isSaved}">${icon('archive', 14)} <span>${isSaved ? L('บันทึกแล้ว', 'Saved') : L('บันทึก', 'Save')}</span></button>
      <button class="btn sm" id="shareTeam">${icon('chat', 14)} ${L('แชร์ในแชททีม', 'Share to team chat')}</button></div>
    <article class="card ${n.pinned ? 'admin-page-post' : ''}" style="margin-top:12px;overflow:hidden">
      ${mediaHtml}
      <div class="pad">
        <div class="row wrap">${n.pinned ? `<span class="tag accent">${icon('pin', 12)} ${L('โพสแอดมิน', 'Admin Post')}</span>` : ''}<span class="muted small">${date(n.publish_at, true)} · ${L(`อ่าน ${mins} นาที`, `${mins} min read`)}</span>
          <span class="grow"></span><span id="pts">${n.points ? `<span class="tag ${n.read ? 'ok' : 'warn'}">${n.read ? L('รับแต้มแล้ว', 'Points received') : `+${num(n.points)} ${L('แต้ม', 'pts')}`}</span>` : ''}</span></div>
        ${!n.read && n.points > 0 ? `<div class="read-timer" id="readTimer"></div>` : ''}
        <h2 style="margin-top:10px">${esc(pick(n, 'title'))}</h2>
        <div style="font-size:1.05em;line-height:1.75">${nl2br(pick(n, 'body'))}</div>
        ${n.link_url ? `<div style="margin-top:16px">${linkPreviewHtml(n.link_url, n.link_preview, pick(n, 'title'))}</div>` : ''}
        ${needAck ? `<div class="ack-box ${acked ? 'done' : ''}" id="ackBox">${acked ? `${icon('check', 18)} <b>${L('คุณรับทราบประกาศนี้แล้ว', 'You have acknowledged this')}</b>`
          : `<div class="grow"><b>${L('ประกาศนี้ต้องกดรับทราบ', 'This announcement needs acknowledgement')}</b><br><small class="muted">${L('อ่านจนจบแล้วกดปุ่มเพื่อยืนยันว่าคุณรับทราบ', 'Read it through, then confirm below')}</small></div>
            <button class="btn primary" id="ack">${icon('check', 16)} ${L('รับทราบ', 'Acknowledge')}</button>`}</div>` : ''}
      </div>
      <div class="pf-slot" data-post-form="${n.id}"></div>
      ${socialBar('news', n.id, n.social, true)}</article>
    ${related.length ? `<p class="card-title" style="margin:22px 4px 10px">${icon('news', 14)} ${L('ข่าวอื่นที่น่าอ่าน', 'More to read')}</p>
      <div class="related-grid">${related.map((x) => `<a class="card related" href="#/news/${x.id}">${x.image ? `<img src="${esc(x.image)}" alt="" loading="lazy">` : `<span class="related-ic">${icon('news', 28)}</span>`}
        <div class="pad-s"><b>${esc(pick(x, 'title'))}</b>${x.read ? '' : `<br><span class="tag warn">${L('ยังไม่อ่าน', 'Unread')}</span>`}</div></a>`).join('')}</div>` : ''}</div>`;
  openMarked(view);
  // ติดโหมดโหวต / ดาว Rating / Google Form ใต้โพสให้เหมือนหน้าแรก 100% (กดจากแจ้งเตือนเจอหน้าโหวตทันที!)
  const pfSlot = $(`[data-post-form="${n.id}"]`, view);
  if (pfSlot) import('../core/postform.js').then((m) => m.mountPostForm(pfSlot, n.id)).catch(() => {});
  // Lightbox สำหรับกดดูภาพขยาย
  view.addEventListener('click', (e) => {
    const lb = e.target.closest('[data-lb]');
    if (lb) {
      modal({
        title: pick(n, 'title'), wide: true,
        body: `<img class="lb-img" src="${esc(lb.dataset.lb)}" alt="">`,
        actions: [{ label: L('ปิด', 'Close'), kind: 'primary' }],
      });
    }
  });
  // แถบความคืบหน้าการอ่าน (ไม่ขึ้นกับว่าใครเป็นตัวเลื่อนหน้า)
  const art = $('article', view), bar = $('.read-prog i', view);
  const onScroll = () => {
    if (!view.isConnected) { document.removeEventListener('scroll', onScroll, true); return; }
    const rc = art.getBoundingClientRect(), vh = innerHeight;
    bar.style.width = Math.max(0, Math.min(100, ((vh * 0.35 - rc.top) / Math.max(1, rc.height - vh * 0.5)) * 100)) + '%';
  };
  document.addEventListener('scroll', onScroll, { capture: true, passive: true }); onScroll();
  $('#ack', view)?.addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    const rr = await rpc('news_ack', { p_news_id: id });
    if (!report(rr, L('รับทราบแล้ว ขอบคุณครับ', 'Acknowledged — thank you'))) { e.currentTarget.disabled = false; return; }
    const b = $('#ackBox', view); b.classList.add('done'); b.innerHTML = `${icon('check', 18)} <b>${L('คุณรับทราบประกาศนี้แล้ว', 'You have acknowledged this')}</b>`;
  });
  $('#save', view).addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true;
    const rr = await rpc('news_bookmark_toggle', { p_news_id: id }); b.disabled = false;
    if (!report(rr)) return;
    isSaved = rr.data.saved; b.classList.toggle('primary', isSaved); b.setAttribute('aria-pressed', isSaved);
    b.querySelector('span').textContent = isSaved ? L('บันทึกแล้ว', 'Saved') : L('บันทึก', 'Save');
    toast(isSaved ? L('บันทึกไว้แล้ว ดูได้ที่แท็บ "บันทึกไว้"', 'Saved — find it in the "Saved" tab') : L('เอาออกจากที่บันทึกแล้ว', 'Removed from saved'));
  });
  $('#shareTeam', view).addEventListener('click', async (e) => {
    const b = e.currentTarget, t = await rpc('my_team');
    if (!t.ok || !t.data.room) return toast(L('ยังไม่มีแชทกลุ่มทีม', 'No team chat yet'), 'bad');
    b.disabled = true;
    const rr = await rpc('chat_send', { p_room: t.data.room, p_body: `📰 ${pick(n, 'title')}\n#/news/${id}`, p_request_id: requestId() });
    b.disabled = false;
    report(rr, L('แชร์ในแชททีมแล้ว', 'Shared to team chat'));
  });

  // ระบบรับแต้มอ่านข่าว: ถ้ามีลิงก์ภายนอก -> กดลิงก์ได้แต้มทันที | ถ้าเป็นข่าวปกติ -> จับเวลา read_sec
  let timer = null, claimed = false;
  const claimRead = async () => {
    if (claimed) return;
    claimed = true;
    const rr = await rpc('news_read', { p_news_id: id });
    if (rr.ok) {
      if (rr.data.points > 0) {
        S.balance = rr.data.balance; emit('balance');
        toast(L(`อ่านข่าวรับ +${rr.data.points} แต้ม`, `+${rr.data.points} pts for reading`));
      }
      const p = $('#pts', view); if (p && n.points) p.innerHTML = `<span class="tag ok">${L('รับแต้มแล้ว', 'Points received')}</span>`;
      const tm = $('#readTimer', view); if (tm) tm.remove();
    } else {
      claimed = false;
    }
  };
  if (!n.read) {
    if (n.points > 0 && n.link_url) {
      const tm = $('#readTimer', view);
      if (tm) tm.innerHTML = `<span>🔗 ${L(`กดเปิดลิงก์ด้านล่างเพื่อรับ +${num(n.points)} แต้มทันที`, `Open the link below to earn +${num(n.points)} pts instantly`)}</span>`;
      view.addEventListener('click', (e) => { if (e.target.closest('a[data-ext-link]')) claimRead(); });
    } else if (n.points > 0 && readSec > 0) {
      rpc('news_open', { p_news_id: id });
      let left = readSec;
      const paintTimer = () => {
        const tm = $('#readTimer', view); if (!tm) return;
        const pct = Math.min(100, Math.round(((readSec - left) / readSec) * 100));
        tm.innerHTML = `<span>⏱️ ${L(`อ่านต่ออีก ${left} วิ เพื่อรับ +${num(n.points)} แต้ม`, `Read ${left}s more for +${num(n.points)} pts`)}</span><div class="progress"><i style="width:${pct}%"></i></div>`;
      };
      paintTimer();
      timer = setInterval(() => {
        if (!view.isConnected) { clearInterval(timer); return; }
        if (document.hidden) return;
        left = Math.max(0, left - 1);
        paintTimer();
        if (left <= 0) { clearInterval(timer); claimRead(); }
      }, 1000);
    } else {
      claimRead();
    }
  }
  return () => { clearInterval(timer); document.removeEventListener('scroll', onScroll, true); };
}
