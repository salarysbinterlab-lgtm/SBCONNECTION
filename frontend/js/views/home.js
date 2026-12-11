// js/views/home.js — หน้าแรก: แบนเนอร์ · โปรไฟล์ · App launcher · ทีมของฉัน · ฟีดข่าว · สปอตไลต์
import { rpc } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { L, esc, icon, navIc, avatar, num, ago, date, pick, toast, report, presenceText, empty, $ } from '../core/ui.js';
import { go } from '../core/router.js';
import { artUrl } from '../core/art.js';
import { socialBar, initSocial } from '../core/social.js';

export async function doCheckin(btn) {
  if (btn) btn.disabled = true;
  const r = await rpc('checkin');
  if (btn) btn.disabled = false;
  if (r.ok) {
    S.balance = r.data.balance;
    import('../core/fx.js').then((f) => f.pop('success', L('เช็คอินสำเร็จ!', 'Checked in!'), L(`+${r.data.points} แต้ม`, `+${r.data.points} pts`), { burst: true }));
    emit('balance');
    if (location.hash.startsWith('#/home') || location.hash === '') go('home');
    return true;
  }
  if (r.code === 'E_ALREADY') import('../core/fx.js').then((f) => f.pop('wait', L('วันนี้เช็คอินแล้ว', 'Already checked in'), L('พรุ่งนี้มาใหม่นะ', 'See you tomorrow')));
  else report(r);
  return false;
}

/** การ์ด "รอคุณอยู่": onboarding พนักงานใหม่ · ประกาศที่ต้องรับทราบ · โพลที่ยังไม่ตอบ (โชว์เฉพาะที่มีจริง) */
async function todoCard(view) {
  const [ob, ak, pl] = await Promise.all([rpc('onboarding'), rpc('news_acks_mine'), rpc('poll_list')]);
  const box = $('#todo', view); if (!box || !view.isConnected) return;
  const rows = [];
  if (ob.ok && ob.data.show_home) rows.push(['#/onboarding', 'star', L(`เริ่มงานกับเรา — ทำแล้ว ${ob.data.done}/${ob.data.total} ขั้นตอน`, `Getting started — ${ob.data.done}/${ob.data.total} steps done`),
    `<div class="progress"><i style="width:${Math.round((100 * ob.data.done) / Math.max(1, ob.data.total))}%"></i></div>`]);
  const pend = ak.ok ? ak.data.required.filter((id) => !ak.data.acked.includes(id)) : [];
  if (pend.length) rows.push([`#/news/${pend[0]}`, 'pin', L(`ประกาศที่ต้องกดรับทราบ ${pend.length} เรื่อง`, `${pend.length} announcement(s) to acknowledge`), '']);
  const open = pl.ok ? pl.data.items.filter((p) => p.open && !p.voted) : [];
  if (open.length) rows.push(['#/polls', 'grid', L(`โพลรอคำตอบจากคุณ ${open.length} เรื่อง`, `${open.length} poll(s) waiting for you`), open.some((p) => p.points) ? `<small class="muted">${L('บางโพลได้แต้ม', 'Some give points')}</small>` : '']);
  box.innerHTML = rows.length ? `<div class="card pad todo-card"><p class="card-title">${icon('bell', 14)} ${L('รอคุณอยู่', 'Waiting for you')}</p>
    ${rows.map(([href, ic, t, extra]) => `<a class="list-item ud-rowlink" href="${href}"><span class="av brand-ic" style="--s:36px">${icon(ic, 18)}</span><div class="grow"><b>${esc(t)}</b>${extra}</div>${icon('right', 16)}</a>`).join('')}</div>` : '';
}

export default async function home(view) {
  todoCard(view).catch(() => {});
  const me = S.me;
  const nick = me.nick_th || me.first_th || me.name;
  view.innerHTML = `
    <section class="hero t-brand" id="hero" style="background-image:${artUrl('bunny')}">
      <div class="hero-in"><h1>${esc(L(`สวัสดี ${nick}!`, `Hey ${me.first_en || nick}!`))}</h1><p>${esc(greeting())}</p></div>
    </section>
    <div class="home-grid">
      <div class="col left">
        <div class="card profile-card" id="profile"><div class="cover"></div><div class="skel" style="margin:16px"></div></div>
        <div class="launcher">
          <h3>${L('แอปลัด', 'App<br>Launcher')}</h3>
          <div class="apps">
            ${[['checkin', 'check', 'เช็คอิน', 'Check-in'], ['missions', 'target', 'ภารกิจ', 'Missions'], ['rewards', 'gift', 'รางวัล', 'Rewards'],
               ['ranking', 'trophy', 'อันดับ', 'Ranking'], ['calendar', 'calendar', 'ปฏิทิน', 'Calendar'], ['chat', 'chat', 'แชท', 'Chat'],
               ['it', 'shield', 'แจ้ง IT', 'IT desk'], ['medals', 'trophy', 'เหรียญ', 'Medals']]
              .map(([k, ic, th, en]) => `<button class="app" data-app="${k}">${navIc(k, ic, 22, 30)}<span>${L(th, en)}</span></button>`).join('')}
          </div>
        </div>
        <div class="card pad" id="team"><p class="card-title">${L('ทีมของฉัน', 'My team')}<a href="#/team">${L('ทั้งหมด', 'All')}</a></p><div class="skel"></div></div>
      </div>

      <div class="col center">
        <div id="todo"></div>
        <div class="card notes" id="notes"><div class="skel" style="height:96px"></div></div>
        <div id="feature"></div>
        <div class="feed-divider" aria-hidden="true"><span>${L('ฟีดล่าสุด', 'Latest')}</span></div>
        <div id="feed" class="stack"><div class="skel" style="height:220px"></div></div>
        <section id="community" class="community"></section>
      </div>

      <div class="col right" id="spot"><div class="card pad"><div class="skel"></div></div></div>
    </div>`;

  view.addEventListener('click', onClick);
  initSocial();
  const [h, x, team, news, spot, mis, hf] = await Promise.all([
    rpc('home'), rpc('home_extra'), rpc('my_team'), rpc('news_list', { p_limit: 6 }), rpc('spotlight'), rpc('mission_list'), rpc('home_feed'),
  ]);
  loadNotes(view);
  if (!view.isConnected) return;
  if (h.ok) { S.balance = h.data.balance; import('../core/fx.js').then((f) => f.checkRankUp(me.emp_id, h.data.rank)); }
  if (hf.ok) paintHero($('#hero', view), hf.data.hero, L(nick, me.nick_en || me.first_en || nick));

  // โปรไฟล์
  $('#profile', view).innerHTML = h.ok ? `<div class="cover" style="background-image:url('img/ui/home-cover.webp')"></div>
    <div class="who"><a href="#/people/${encodeURIComponent(me.emp_id)}" title="${L('โปรไฟล์ของฉัน', 'My profile')}">${avatar(me.avatar, me.name, 84)}</a><div class="grow"><h3>${esc(me.name)}</h3>
      <p>${esc(pick(me, 'pos') || '')}${pick(me, 'dept') ? ' · ' + esc(pick(me, 'dept')) : ''}</p></div></div>
    <div class="stats">
      <div><b>${num(h.data.balance)}</b><span>${L('แต้ม', 'Points')}</span></div>
      <div><b>#${num(h.data.rank)}</b><span>${L('อันดับ', 'Rank')}</span></div>
      <div><b>${num(x.ok ? x.data.checkins : 0)}</b><span>${L('เช็คอิน', 'Check-ins')}</span></div>
    </div>
    <a class="mini-medals" id="miniMedals" href="#/medals"></a>
    <div class="actions">
      ${h.data.checked_in_today
        ? `<button class="btn block" disabled>${icon('check')} ${L('เช็คอินวันนี้แล้ว', 'Checked in today')}${x.ok && x.data.streak > 1 ? ` · ${L(`ต่อเนื่อง ${x.data.streak} วัน`, `${x.data.streak}-day streak`)}` : ''}</button>`
        : `<button class="btn primary block" data-app="checkin">${icon('check')} ${L(`เช็คอินวันนี้ +${h.data.checkin_points} แต้ม`, `Check in today +${h.data.checkin_points} pts`)}</button>`}
    </div>` : `<div class="pad">${esc(h.th || '')}</div>`;

  // ทีม
  const members = team.ok ? team.data.members.filter((m) => !m.me) : [];
  $('#team', view).innerHTML = `<p class="card-title">${L('ทีมของฉัน', 'My team')}${team.ok && team.data.dept_th ? ` · ${esc(pick(team.data, 'dept'))}` : ''}<a href="#/team">${L('ทั้งหมด', 'All')}</a></p>
    ${members.length ? `<ul class="team-list">${members.slice(0, 8).map((m) => `<li data-person="${esc(m.emp_id)}" title="${L('ดูโปรไฟล์', 'View profile')} ${esc(m.name)}">
        ${avatar(m.avatar, m.name, 30)}<span class="nm ellipsis">${esc(m.name)}${m.nick_th ? ` (${esc(m.nick_th)})` : ''}<small>${esc(pick(m, 'pos') || '')}</small></span>
        <span class="pdot ${m.presence}" title="${presenceText(m.presence)}"></span></li>`).join('')}</ul>
      ${team.ok && team.data.room ? `<button class="btn sm block" style="margin-top:10px" data-room="${esc(team.data.room)}">${icon('chat', 16)} ${L('แชทกลุ่มทีม', 'Team chat')}</button>` : ''}`
      : `<p class="muted small">${L('ยังไม่มีเพื่อนในแผนกเดียวกัน', 'No teammates yet')}</p>`}`;

  // การ์ดเด่น: การ์ดที่แอดมินตั้ง + ภารกิจที่ยังทำได้ (ถ้าแอดมินไม่ได้ตั้งการ์ดเลย)
  const open = mis.ok ? mis.data.items.filter((m) => m.done + m.pending < m.max_per_user) : [];
  let cards = hf.ok ? hf.data.features : [];
  if (!cards.length && open[0]) {
    const m = open[0];
    cards = [{ id: 'm' + m.id, title_th: m.title, title_en: m.title_en, sub_th: L('ภารกิจแนะนำ', 'Featured mission'), cta_th: 'เริ่ม', cta_en: 'Start',
      link_kind: 'mission', link_ref: String(m.id), art: 'mission', image: m.image, progress: { done: m.done, max: m.max_per_user, points: m.points } }];
  }
  $('#feature', view).innerHTML = cards.length ? `<div class="features ${cards.length > 1 ? 'multi' : ''}">${cards.map(featureCard).join('')}</div>` : '';

  // ฟีดข่าว
  const items = news.ok ? news.data.items : [];
  $('#feed', view).innerHTML = items.length ? items.map(postCard).join('') + `<a class="btn block" href="#/news">${L('ดูข่าวทั้งหมด', 'All news')}</a>`
    : `<div class="card">${emptyFeed()}</div>`;
  import('../core/community.js').then((m) => { const c = $('#community', view); if (c) m.mountCommunity(c); });

  // สปอตไลต์
  $('#spot', view).innerHTML = `<div id="celeb"></div>` + spotlightHtml(spot, x);
  paintExtras(view, me);
}

// ── เหรียญล่าสุดในการ์ดโปรไฟล์ + "วันนี้มีอะไร" (วันเกิด / ครบรอบงาน / คนใหม่) ──────────────
async function paintExtras(view, me) {
  const [{ medalSvg, medalName, kudosDialog }, { dayMonth, coverUrl }] = await Promise.all([import('../core/medal.js'), import('./profile.js')]);
  const [p, c] = await Promise.all([rpc('profile', { p_emp: me.emp_id }), rpc('celebrations', { p_days: 7 })]);
  if (!view.isConnected) return;
  if (p.ok && p.data.cover) { const cv = $('#profile .cover', view); if (cv) cv.style.backgroundImage = `url('${coverUrl(p.data)}')`; }
  const mm = $('#miniMedals', view);
  if (mm && p.ok) {
    const top = p.data.medals.slice(0, 5);
    mm.innerHTML = top.length ? `${top.map((m) => `<span title="${esc(medalName(m))}">${medalSvg(m, 30)}</span>`).join('')}
        <small>${L(`${p.data.medals.length} เหรียญ`, `${p.data.medals.length} medals`)} ${icon('right', 12)}</small>`
      : `<small>${icon('trophy', 14)} ${L('สะสมเหรียญแรกของคุณ', 'Earn your first medal')} ${icon('right', 12)}</small>`;
  }
  const box = $('#celeb', view);
  if (!box || !c.ok) return;
  const items = c.data.items;
  if (!items.length) { box.innerHTML = ''; return; }
  const label = (i) => i.type === 'birthday' ? (i.in_days ? L(`วันเกิด ${dayMonth(i.date)}`, `Birthday ${dayMonth(i.date)}`) : L('วันเกิดวันนี้', 'Birthday today'))
    : i.type === 'anniversary' ? (i.in_days ? L(`ครบ ${i.years} ปี ${dayMonth(i.date)}`, `${i.years} yrs on ${dayMonth(i.date)}`) : L(`ครบรอบงาน ${i.years} ปีวันนี้`, `${i.years}-year anniversary today`))
    : L('พนักงานใหม่ ยินดีต้อนรับ', 'New joiner — say hi');
  const preset = (i) => i.type === 'birthday' ? L('สุขสันต์วันเกิดนะ 🎂', 'Happy birthday 🎂') : i.type === 'anniversary' ? L(`ยินดีด้วยครบ ${i.years} ปี 🎉`, `Congrats on ${i.years} years 🎉`) : L('ยินดีต้อนรับสู่ทีม 👋', 'Welcome to the team 👋');
  box.innerHTML = `<div class="card pad celeb"><p class="card-title">${L('วันนี้มีอะไร', 'Celebrations')}<span class="muted small">${L('7 วันนี้', 'Next 7 days')}</span></p>
    <ul class="celeb-list">${items.slice(0, 8).map((i, k) => `<li class="${i.in_days === 0 ? 'today' : ''}">
      <a class="celeb-av" href="#/people/${encodeURIComponent(i.emp_id)}">${avatar(i.avatar, i.name, 38)}<img src="img/ui/ic-${i.type === 'birthday' ? 'birthday' : i.type === 'anniversary' ? 'anniversary' : 'welcome'}.webp" width="20" height="20" alt="" loading="lazy"></a>
      <div class="grow"><b class="ellipsis" style="display:block">${esc(i.name)}${i.me ? ` · ${L('คุณ', 'You')}` : ''}</b><small class="muted">${esc(label(i))}</small></div>
      ${i.me ? '' : `<button class="btn sm" data-cel="${k}">${L('อวยพร', 'Cheer')}</button>`}</li>`).join('')}</ul></div>`;
  box.onclick = (e) => {
    const b = e.target.closest('[data-cel]'); if (!b) return;
    e.stopPropagation();
    const i = items[Number(b.dataset.cel)];
    kudosDialog(i, preset(i));
  };
}

/** แบนเนอร์จากค่าที่แอดมินตั้ง ({nick} = ชื่อคนที่ดู) */
export function paintHero(el, hero, nick) {
  if (!el || !hero) return;
  const t = (v) => String(v || '').replaceAll('{nick}', nick || '');
  const theme = hero.theme === 'image' && hero.image ? 'image' : (hero.theme === 'image' ? 'brand' : hero.theme || 'brand');
  el.className = `hero t-${theme}`;
  el.style.backgroundImage = theme === 'image' ? `url('${String(hero.image).replace(/'/g, '%27')}')` : artUrl(hero.art || 'flask', theme);
  el.innerHTML = `<div class="hero-in"><h1>${esc(t(L(hero.title_th, hero.title_en || hero.title_th)))}</h1>
    <p>${esc(t(L(hero.sub_th, hero.sub_en || hero.sub_th)) || greeting())}</p></div>`;
}

/** การ์ดเด่นแบบภาพ (รูปจากแอดมิน/AI หรือ ลายเริ่มต้น) + แถบกระจก + ความคืบหน้า */
export function featureCard(f) {
  const bg = f.image ? `url('${esc(f.image)}')` : artUrl(f.art || 'waves', 'navy');
  const p = f.progress;
  const pct = p && p.max ? Math.min(100, Math.round(100 * p.done / p.max)) : null;
  const go = f.link_kind === 'mission' ? 'missions' : f.link_kind === 'news' && f.link_ref ? 'news/' + f.link_ref
    : f.link_kind === 'reward' ? 'rewards' : f.link_kind === 'page' ? f.link_ref : '';
  const href = f.link_kind === 'url' ? f.link_ref : '';
  return `<div class="feature" style="background-image:${bg}" ${go ? `data-go="${esc(go)}"` : ''} ${href ? `data-href="${esc(href)}"` : ''}>
    <div class="glass"><span class="ico">${icon(f.link_kind === 'mission' ? 'target' : f.link_kind === 'reward' ? 'gift' : f.link_kind === 'news' ? 'news' : 'star', 22)}</span>
      <div class="grow"><b class="ellipsis" style="display:block">${esc(L(f.title_th, f.title_en || f.title_th))}</b>
        ${pct !== null ? `<div class="progress"><i style="width:${pct}%"></i></div>
          <small class="muted">${L(`ทำแล้ว ${p.done}/${p.max}`, `Done ${p.done}/${p.max}`)}${p.points ? ` · +${num(p.points)} ${L('แต้ม', 'pts')}` : ''}</small>`
          : (f.sub_th ? `<small class="muted ellipsis" style="display:block">${esc(L(f.sub_th, f.sub_en || f.sub_th))}</small>` : '')}</div>
      ${go || href ? `<button class="btn primary sm">${esc(L(f.cta_th || 'เปิดดู', f.cta_en || f.cta_th || 'Open'))}</button>` : ''}</div></div>`;
}

const greeting = () => {
  const h = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'Asia/Bangkok' }));
  return h < 12 ? L('อรุณสวัสดิ์ ขอให้เป็นวันที่ดี', 'Good morning, have a great day')
    : h < 17 ? L('สู้ๆ นะ บ่ายนี้ก็ทำได้', 'Good afternoon, keep it up') : L('เหนื่อยไหม พักผ่อนบ้างนะ', 'Good evening, take a rest');
};

const emptyFeed = () => empty(L('ยังไม่มีข่าว แวะมาใหม่นะ', 'No news yet — check back soon'), 'bunny');

export function postCard(n) {
  const au = n.author;
  const ann = !n.points;   // แต้ม 0 = ประกาศ HR/แอดมิน
  return `<article class="card post ${ann ? 'announce' : ''}" data-news="${n.id}">
    <div class="post-head">${au ? avatar(au.avatar, au.name, 42) : avatar('img/brand/sb-icon-en.png', 'SB', 42)}
      <div class="grow"><span class="nm">${esc(au ? au.name : 'SB Interlab')}</span> ${ann ? L('โพสต์ประกาศ', 'posted an announcement') : L('โพสต์ข่าว', 'posted news')}
      <small>${n.pinned ? `${icon('pin', 12)} ${L('ปักหมุด', 'Pinned')} · ` : ''}${ago(n.publish_at)}${n.points ? ` · ${n.read ? L('รับแต้มแล้ว', 'Points received') : L(`อ่านรับ ${n.points} แต้ม`, `Read for ${n.points} pts`)}` : ''}</small></div>
      ${ann ? `<span class="tag accent">📢 ${L('ประกาศ', 'Notice')}</span>` : ''}${!n.read ? ` <span class="tag warn">${L('ใหม่', 'New')}</span>` : ''}</div>
    <div class="post-body"><b class="post-title">${esc(pick(n, 'title'))}</b>${n.body ? `<div class="clamp">${esc(pick(n, 'body'))}</div>` : ''}</div>
    ${n.image ? `<img class="post-img" src="${esc(n.image)}" alt="" loading="lazy">` : ''}
    ${socialBar('news', n.id, n.social)}
  </article>`;
}

function spotlightHtml(spot, x) {
  if (!spot.ok) return `<div class="card pad">${esc(spot.th || '')}</div>`;
  const d = spot.data;
  const up = x.ok ? x.data.upcoming : [];
  return `
    <div class="card pad points-card"><p class="card-title">${icon('star', 16)} ${L('แต้มเดือนนี้ของฉัน', 'My points this month')}</p>
      <div class="row"><b style="font-size:2rem;color:var(--brand-text)">+${num(d.my_month)}</b><span class="grow"></span><a class="btn sm" href="#/history">${L('ประวัติ', 'History')}</a></div></div>
    <div class="card pad"><p class="card-title">${icon('trophy', 16)} ${L('อันดับสูงสุด', 'Top ranking')}<a href="#/ranking">${L('ทั้งหมด', 'All')}</a></p>
      ${d.top.slice(0, 5).map((p) => `<div class="rank-row ${p.emp_id === S.me.emp_id ? 'me' : ''}"><span class="rank-no top${p.rank}">${p.rank}</span>${avatar(p.avatar, p.name, 32)}
        <span class="grow ellipsis">${esc(p.nick_th || p.name)}</span><span class="pts">${num(p.balance)}</span></div>`).join('') || `<p class="muted small">${L('ยังไม่มีข้อมูล', 'No data yet')}</p>`}</div>
    <div class="card pad"><p class="card-title">${icon('heart', 16)} ${L('ความสำเร็จล่าสุด', 'Recent highlights')}</p>
      ${d.highlights.slice(0, 6).map((h) => `<div class="list-item">${avatar(h.avatar, h.name, 32)}<div class="grow small"><b>${esc(h.nick_th || h.name)}</b> ${esc(pick(h, 'label'))}
        <span class="pts">+${num(h.points)}</span><br><span class="muted">${ago(h.at)}</span></div></div>`).join('') || `<p class="muted small">${L('สัปดาห์นี้ยังไม่มี มาเป็นคนแรกกัน!', 'Nothing yet this week — be the first!')}</p>`}</div>
    <div class="card pad"><p class="card-title">${icon('calendar', 16)} ${L('วันสำคัญที่จะถึง', 'Upcoming')}<a href="#/calendar">${L('ปฏิทิน', 'Calendar')}</a></p>
      ${up.map((c) => `<div class="list-item"><span class="tag ${c.kind === 'holiday' ? 'bad' : 'accent'}">${date(c.day)}</span><span class="grow small">${esc(pick(c, 'label'))}</span></div>`).join('') || `<p class="muted small">${L('ไม่มีรายการ', 'Nothing scheduled')}</p>`}</div>`;
}

async function onClick(e) {
  const t = e.target;
  if (t.closest('[data-note-me]')) return editNote();
  const app = t.closest('[data-app]');
  if (app) {
    const k = app.dataset.app;
    if (k === 'checkin') return doCheckin(app);
    if (k === 'it') { const { openExternal } = await import('../app.js'); return openExternal('servicesit'); }
    return go(k);
  }
  const dm = t.closest('[data-dm]'); if (dm) return go('chat/with/' + encodeURIComponent(dm.dataset.dm));
  const room = t.closest('[data-room]'); if (room) return go('chat/' + encodeURIComponent(room.dataset.room));
  const n = t.closest('[data-news]'); if (n) return go('news/' + n.dataset.news);
  const g = t.closest('[data-go]'); if (g) return go(g.dataset.go);
  const hr = t.closest('[data-href]'); if (hr) return window.open(hr.dataset.href, '_blank', 'noopener');
}

// ── โน้ต "กำลังคิดอะไรอยู่" (แบบ Notes ของ Facebook) — สั้น ≤ 60 ตัว หายเองใน 24 ชม. ──────
let myNote = null;
const bubble = (txt, empty) => `<span class="note-bubble ${empty ? 'empty' : ''}">${esc(txt)}</span>`;

async function loadNotes(view) {
  const box = $('#notes', view); if (!box) return;
  const r = await rpc('notes_feed');
  if (!box.isConnected) return;
  if (!r.ok) { box.innerHTML = ''; box.hidden = true; return; }
  const me = S.me; myNote = r.data.mine;
  const others = r.data.items;
  box.innerHTML = `<p class="card-title">${L('โน้ต', 'Notes')}<span class="muted small">${L('หายเองใน 24 ชม.', 'Disappear after 24h')}</span></p>
    <div class="notes-row">
      <button class="note-item" data-note-me title="${L('เขียนโน้ต', 'Write a note')}">
        ${myNote ? bubble(myNote.body) : bubble(L('คิดอะไรอยู่?', "What's on your mind?"), true)}
        <span class="note-av">${avatar(me.avatar, me.name, 56)}${myNote ? '' : `<span class="note-plus">${icon('plus', 14)}</span>`}</span>
        <span class="note-nm">${L('โน้ตของคุณ', 'Your note')}</span></button>
      ${others.map((n) => `<button class="note-item" data-dm="${esc(n.emp_id)}" title="${L('ตอบกลับทางแชท', 'Reply in chat')} · ${esc(ago(n.at))}">
        ${bubble(n.body)}<span class="note-av">${avatar(n.avatar, n.name, 56, n.presence)}</span>
        <span class="note-nm">${esc(n.name.split(' ')[0])}</span></button>`).join('')}
      ${others.length ? '' : `<p class="muted small notes-empty">${L('ยังไม่มีโน้ตจากเพื่อน — เขียนของคุณเป็นคนแรก', 'No notes from colleagues yet — be the first')}</p>`}
    </div>`;
}

export async function editNote() {
  const { modal } = await import('../core/ui.js');
  const cur = myNote?.body || '';
  const actions = [];
  if (myNote) actions.push({ label: L('ลบโน้ต', 'Delete note'), kind: 'ghost', run: () => saveNote('') });
  actions.push({ label: L('แชร์', 'Share'), kind: 'primary', run: (m) => saveNote(m.querySelector('#nt').value) });
  modal({
    title: L('โน้ตของคุณ', 'Your note'),
    body: `<div class="note-edit">
        <span class="note-bubble big"><textarea id="nt" maxlength="60" rows="2" placeholder="${L('คิดอะไรอยู่? เช่น ประชุมทั้งวัน, WFH วันนี้', "What's on your mind? e.g. In meetings all day")}">${esc(cur)}</textarea></span>
        ${avatar(S.me.avatar, S.me.name, 64)}
        <p class="muted small"><span id="ntc">${[...cur].length}</span>/60 · ${L('เพื่อนร่วมงานเห็นได้ หายเองใน 24 ชม.', 'Visible to colleagues · disappears after 24h')}</p></div>`,
    actions,
    onOpen: (m) => { const t = m.querySelector('#nt'); t.addEventListener('input', () => { m.querySelector('#ntc').textContent = [...t.value].length; }); },
  });
}

async function saveNote(text) {
  const r = await rpc('note_set', { p_body: text });
  if (!report(r)) return false;
  myNote = r.data.note;
  toast(myNote ? L('แชร์โน้ตแล้ว', 'Note shared') : L('ลบโน้ตแล้ว', 'Note deleted'));
  const v = document.getElementById('view');
  if (v && document.getElementById('notes')) loadNotes(v); else go('home');
  return true;
}
