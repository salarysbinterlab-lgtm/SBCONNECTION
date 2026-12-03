// js/views/home.js — หน้าแรก: แบนเนอร์ · โปรไฟล์ · App launcher · ทีมของฉัน · ฟีดข่าว · สปอตไลต์
import { rpc } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { L, esc, icon, navIc, avatar, num, ago, date, pick, toast, report, presenceText, $ } from '../core/ui.js';
import { go } from '../core/router.js';

export async function doCheckin(btn) {
  if (btn) btn.disabled = true;
  const r = await rpc('checkin');
  if (btn) btn.disabled = false;
  if (r.ok) {
    S.balance = r.data.balance;
    toast(L(`เช็คอินสำเร็จ +${r.data.points} แต้ม`, `Checked in +${r.data.points} pts`));
    emit('balance');
    if (location.hash.startsWith('#/home') || location.hash === '') go('home');
    return true;
  }
  if (r.code === 'E_ALREADY') toast(L('วันนี้เช็คอินแล้ว', 'Already checked in today'), 'info');
  else report(r);
  return false;
}

export default async function home(view) {
  const me = S.me;
  const nick = me.nick_th || me.first_th || me.name;
  view.innerHTML = `
    <section class="hero">
      <h1>${esc(L(`สวัสดี ${nick}!`, `Hey ${me.first_en || nick}!`))}</h1>
      <p>${esc(greeting())}</p>
    </section>
    <div class="home-grid">
      <div class="col left">
        <div class="card profile-card" id="profile"><div class="cover"></div><div class="skel" style="margin:16px"></div></div>
        <div class="launcher">
          <h3>${L('แอปลัด', 'App<br>Launcher')}</h3>
          <div class="apps">
            ${[['checkin', 'check', 'เช็คอิน', 'Check-in'], ['missions', 'target', 'ภารกิจ', 'Missions'], ['rewards', 'gift', 'รางวัล', 'Rewards'],
               ['ranking', 'trophy', 'อันดับ', 'Ranking'], ['calendar', 'calendar', 'ปฏิทิน', 'Calendar'], ['chat', 'chat', 'แชท', 'Chat'],
               ['it', 'shield', 'แจ้ง IT', 'IT desk'], ['settings', 'cog', 'ตั้งค่า', 'Settings']]
              .map(([k, ic, th, en]) => `<button class="app" data-app="${k}">${navIc(k, ic, 22, 30)}<span>${L(th, en)}</span></button>`).join('')}
          </div>
        </div>
        <div class="card pad" id="team"><p class="card-title">${L('ทีมของฉัน', 'My team')}<a href="#/team">${L('ทั้งหมด', 'All')}</a></p><div class="skel"></div></div>
      </div>

      <div class="col center">
        <div class="card notes" id="notes"><div class="skel" style="height:96px"></div></div>
        <div id="feature"></div>
        <div id="feed" class="stack"><div class="skel" style="height:220px"></div></div>
      </div>

      <div class="col right" id="spot"><div class="card pad"><div class="skel"></div></div></div>
    </div>`;

  view.addEventListener('click', onClick);
  const [h, x, team, news, spot, mis] = await Promise.all([
    rpc('home'), rpc('home_extra'), rpc('my_team'), rpc('news_list', { p_limit: 10 }), rpc('spotlight'), rpc('mission_list'),
  ]);
  loadNotes(view);
  if (!view.isConnected) return;
  if (h.ok) S.balance = h.data.balance;

  // โปรไฟล์
  $('#profile', view).innerHTML = h.ok ? `<div class="cover"></div>
    <div class="who">${avatar(me.avatar, me.name, 84)}<div class="grow"><h3>${esc(me.name)}</h3>
      <p>${esc(pick(me, 'pos') || '')}${pick(me, 'dept') ? ' · ' + esc(pick(me, 'dept')) : ''}</p></div></div>
    <div class="stats">
      <div><b>${num(h.data.balance)}</b><span>${L('แต้ม', 'Points')}</span></div>
      <div><b>#${num(h.data.rank)}</b><span>${L('อันดับ', 'Rank')}</span></div>
      <div><b>${num(x.ok ? x.data.checkins : 0)}</b><span>${L('เช็คอิน', 'Check-ins')}</span></div>
    </div>
    <div class="actions">
      ${h.data.checked_in_today
        ? `<button class="btn block" disabled>${icon('check')} ${L('เช็คอินวันนี้แล้ว', 'Checked in today')}${x.ok && x.data.streak > 1 ? ` · ${L(`ต่อเนื่อง ${x.data.streak} วัน`, `${x.data.streak}-day streak`)}` : ''}</button>`
        : `<button class="btn primary block" data-app="checkin">${icon('check')} ${L(`เช็คอินวันนี้ +${h.data.checkin_points} แต้ม`, `Check in today +${h.data.checkin_points} pts`)}</button>`}
    </div>` : `<div class="pad">${esc(h.th || '')}</div>`;

  // ทีม
  const members = team.ok ? team.data.members.filter((m) => !m.me) : [];
  $('#team', view).innerHTML = `<p class="card-title">${L('ทีมของฉัน', 'My team')}${team.ok && team.data.dept_th ? ` · ${esc(pick(team.data, 'dept'))}` : ''}<a href="#/team">${L('ทั้งหมด', 'All')}</a></p>
    ${members.length ? `<ul class="team-list">${members.slice(0, 8).map((m) => `<li data-dm="${esc(m.emp_id)}" title="${L('แชทกับ', 'Chat with')} ${esc(m.name)}">
        ${avatar(m.avatar, m.name, 30)}<span class="nm ellipsis">${esc(m.name)}${m.nick_th ? ` (${esc(m.nick_th)})` : ''}<small>${esc(pick(m, 'pos') || '')}</small></span>
        <span class="pdot ${m.presence}" title="${presenceText(m.presence)}"></span></li>`).join('')}</ul>
      ${team.ok && team.data.room ? `<button class="btn sm block" style="margin-top:10px" data-room="${esc(team.data.room)}">${icon('chat', 16)} ${L('แชทกลุ่มทีม', 'Team chat')}</button>` : ''}`
      : `<p class="muted small">${L('ยังไม่มีเพื่อนในแผนกเดียวกัน', 'No teammates yet')}</p>`}`;

  // การ์ดเด่น: ภารกิจที่ยังทำได้
  const open = mis.ok ? mis.data.items.filter((m) => m.done + m.pending < m.max_per_user) : [];
  const f = open[0];
  $('#feature', view).innerHTML = f ? `<div class="feature" data-go="missions">
      <div class="title">${L('ภารกิจแนะนำ', 'Featured mission')}</div>
      <div class="glass"><span class="ico">${icon('target', 22)}</span>
        <div class="grow"><b class="ellipsis" style="display:block">${esc(pick(f, 'title'))}</b>
          <div class="progress"><i style="width:${Math.round(100 * (f.done / f.max_per_user))}%"></i></div>
          <small class="muted">${L(`ทำแล้ว ${f.done}/${f.max_per_user}`, `Done ${f.done}/${f.max_per_user}`)} · +${num(f.points)} ${L('แต้ม', 'pts')}${open.length > 1 ? ` · ${L(`อีก ${open.length - 1} ภารกิจ`, `${open.length - 1} more`)}` : ''}</small></div>
        <button class="btn primary sm">${L('เริ่ม', 'Start')}</button></div></div>` : '';

  // ฟีดข่าว
  const items = news.ok ? news.data.items : [];
  $('#feed', view).innerHTML = items.length ? items.map(postCard).join('') + `<a class="btn block" href="#/news">${L('ดูข่าวทั้งหมด', 'All news')}</a>`
    : `<div class="card">${emptyFeed()}</div>`;

  // สปอตไลต์
  $('#spot', view).innerHTML = spotlightHtml(spot, x);
}

const greeting = () => {
  const h = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'Asia/Bangkok' }));
  return h < 12 ? L('อรุณสวัสดิ์ ขอให้เป็นวันที่ดี', 'Good morning, have a great day')
    : h < 17 ? L('สู้ๆ นะ บ่ายนี้ก็ทำได้', 'Good afternoon, keep it up') : L('เหนื่อยไหม พักผ่อนบ้างนะ', 'Good evening, take a rest');
};

const emptyFeed = () => `<div class="empty">${icon('news', 36)}<p>${L('ยังไม่มีข่าว', 'No news yet')}</p></div>`;

export function postCard(n) {
  return `<article class="card post" data-news="${n.id}">
    <div class="post-head">${avatar('img/brand/sb-icon-en.png', 'SB', 42)}
      <div class="grow"><span class="nm">SB Interlab</span> ${L('โพสต์ข่าว', 'posted news')}
      <small>${n.pinned ? `${icon('pin', 12)} ${L('ปักหมุด', 'Pinned')} · ` : ''}${ago(n.publish_at)}${n.points ? ` · ${L(`อ่านรับ ${n.points} แต้ม`, `Read for ${n.points} pts`)}` : ''}</small></div></div>
    <div class="post-body"><b>${esc(pick(n, 'title'))}</b>${n.body ? `<div class="clamp post-body" style="padding:4px 0 0">${esc(pick(n, 'body'))}</div>` : ''}</div>
    ${n.image ? `<img class="post-img" src="${esc(n.image)}" alt="" loading="lazy">` : ''}
    <div class="post-foot">${n.read ? `<span class="react">${icon('check', 14)} ${L('อ่านแล้ว', 'Read')}</span>` : `<span class="react">${icon('coin', 14)} ${n.points ? `+${n.points}` : L('ใหม่', 'New')}</span>`}
      <span class="grow"></span><span>${L('อ่านต่อ', 'Read more')} ${icon('right', 14)}</span></div>
  </article>`;
}

function spotlightHtml(spot, x) {
  if (!spot.ok) return `<div class="card pad">${esc(spot.th || '')}</div>`;
  const d = spot.data;
  const up = x.ok ? x.data.upcoming : [];
  return `
    <div class="card pad"><p class="card-title">${icon('star', 16)} ${L('แต้มเดือนนี้ของฉัน', 'My points this month')}</p>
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
