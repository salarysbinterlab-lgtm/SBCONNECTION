// js/views/home.js — หน้าแรก: แบนเนอร์ · โปรไฟล์ · App launcher · ทีมของฉัน · ฟีดข่าว · สปอตไลต์
import { rpc } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { L, esc, icon, navIc, avatar, num, ago, date, pick, toast, report, presenceText, empty, stEmoji, stText, STATUSES, getLayout, layoutToggle, wireLayout, foldBtn, wireFold, $ } from '../core/ui.js';
import { go } from '../core/router.js';
import { artUrl } from '../core/art.js';
import { companyCardHtml, wireCompanyEntry } from '../core/company_entry.js';
import { socialBar, initSocial } from '../core/social.js';
import { loadCosmetics, styledName, titleBadge, frameClass } from '../core/cosmetic.js';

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
    <div class="bento-wrap">
      <div class="bento-r1">
        <section class="hero t-brand bento-hero" id="hero" style="background-image:${artUrl('bunny')}">
          <div class="hero-scrim" aria-hidden="true"></div>
          <div class="hero-in">
            <h1>${esc(L(`สวัสดี ${nick}!`, `Hey ${me.first_en || nick}!`))}</h1>
            <p>${esc(greeting())}</p>
            <div id="moodWeatherStrip"></div>
          </div>
        </section>
        <div class="card profile-card bento-profile" id="profile"><div class="cover"></div><div class="skel" style="margin:16px"></div></div>
      </div>

      <div class="bento-r2">
        <div class="card pad bento-card" id="coopQuest"><div class="skel" style="height:120px"></div></div>
        <div class="card bento-card bento-notes-box">
          <div class="notes" id="notes"><div class="skel" style="height:96px"></div></div>
          <div id="online" class="bento-online"></div>
        </div>
        <div class="card pad bento-card bento-mood-box">
          <div id="mood"></div>
          <div id="moodGauge"></div>
        </div>
      </div>

      <div class="bento-r3">
        <div class="bento-stack">
          <div id="bunnyCta"></div>
          <div id="gamesCta"></div>
        </div>
        <div class="card pad bento-card launcher bento-launcher">
          <p class="card-title">🎛️ ${L('แอปลัด (Quick Apps)', 'Quick Apps')}</p>
          <div class="apps">
            ${[['checkin', 'check', 'เช็คอิน', 'Check-in'], ['missions', 'target', 'ภารกิจ', 'Missions'], ['games', 'star', 'เกม 3D', '3D Games'],
               ['season', 'trophy', 'Season Pass', 'Season Pass'], ['rewards', 'gift', 'รางวัล', 'Rewards'], ['calendar', 'calendar', 'ปฏิทิน', 'Calendar'],
               ['chat', 'chat', 'แชท', 'Chat'], ['it', 'shield', 'แจ้ง IT', 'IT desk']]
              .map(([k, ic, th, en]) => `<button class="app" data-app="${k}">${navIc(k, ic, 22, 28)}<span>${L(th, en)}</span></button>`).join('')}
          </div>
        </div>
        <div class="card pad bento-card bento-kudos-box">
          <div id="kudosDrop"></div>
          <div id="celeb"></div>
        </div>
      </div>
    </div>

    <div class="home-grid bento-split">
      <div class="col center">
        <div id="homeMbti"></div>
        <div id="gifts"></div>
        <div id="moment"></div>
        <div id="todo"></div>
        <div id="mFun"></div>
        <div id="adminPost"></div>
        <div id="homeNews"></div>
        <div id="homeMissions"></div>
        <div id="feature"></div>
        <section id="community" class="community"><div class="skel" style="height:220px"></div></section>
      </div>

      <div class="col right bento-side">
        <div class="card pad" id="team"><p class="card-title">${L('ทีมของฉัน', 'My team')}<a href="#/team">${L('ทั้งหมด', 'All')}</a></p><div class="skel"></div></div>
        <div id="spot"><div class="card pad"><div class="skel"></div></div></div>
      </div>
    </div>`;

  view.addEventListener('click', onClick);
  wireCompanyEntry(view); // #0296 การ์ดตึกกระต่าย → เลือก Server
  initSocial();
  const [h, x, team, spot, mis, hf, nl] = await Promise.all([
    rpc('home'), rpc('home_extra'), rpc('my_team'), rpc('spotlight'), rpc('mission_list'), rpc('home_feed'), rpc('news_list', { p_limit: 50 }),
  ]);
  const cosIds = [me.emp_id, ...((spot.ok ? spot.data.top : []) || []).slice(0, 5).map((p) => p.emp_id)];
  await loadCosmetics(cosIds);
  loadNotes(view);
  if (!view.isConnected) return;
  if (h.ok) { S.balance = h.data.balance; import('../core/fx.js').then((f) => f.checkRankUp(me.emp_id, h.data.rank)); }
  if (hf.ok) paintHero($('#hero', view), hf.data.hero, L(nick, me.nick_en || me.first_en || nick));

  // โปรไฟล์
  const myFr = frameClass(me.emp_id);
  $('#profile', view).innerHTML = h.ok ? `<div class="cover" style="background-image:url('img/ui/home-cover.webp')"></div>
    <div class="who"><a href="#/people/${encodeURIComponent(me.emp_id)}" title="${L('โปรไฟล์ของฉัน', 'My profile')}"><span class="${myFr}">${avatar(me.avatar, me.name, 84)}</span></a><div class="grow"><h3>${styledName(me.emp_id, me.name)}</h3>${titleBadge(me.emp_id)}
      <p>${esc(pick(me, 'pos') || '')}${pick(me, 'dept') ? ' · ' + esc(pick(me, 'dept')) : ''}</p></div></div>
    <div class="stats">
      <div><b>${num(h.data.balance)}</b><span>${L('แต้ม', 'Points')}</span></div>
      <div><b>#${num(h.data.rank)}</b><span>${L('อันดับ', 'Rank')}</span></div>
      <div><b>${num(x.ok ? x.data.checkins : 0)}</b><span>${L('เช็คอิน', 'Check-ins')}</span></div>
    </div>
    <a class="mini-medals" id="miniMedals" href="#/medals"></a>
    ${companyCardHtml()}
    <div class="actions">
      ${h.data.checked_in_today
        ? `<button class="btn block" disabled>${icon('check')} ${L('เช็คอินวันนี้แล้ว', 'Checked in today')}${x.ok && x.data.streak > 1 ? ` · ${L(`ต่อเนื่อง ${x.data.streak} วัน`, `${x.data.streak}-day streak`)}` : ''}</button>`
        : `<button class="btn primary block" data-app="checkin">${icon('check')} ${L(`เช็คอินวันนี้ +${h.data.checkin_points} แต้ม`, `Check in today +${h.data.checkin_points} pts`)}</button>`}
    </div>` : `<div class="pad">${esc(h.th || '')}</div>`;

  // ทีม
  const members = team.ok ? team.data.members.filter((m) => !m.me) : [];
  $('#team', view).innerHTML = `<p class="card-title">${L('ทีมของฉัน', 'My team')}${team.ok && team.data.dept_th ? ` · ${esc(pick(team.data, 'dept'))}` : ''}<span class="grow"></span><a href="#/team">${L('ทั้งหมด', 'All')}</a>${foldBtn('home_team')}</p>
    <div class="fold-body">${members.length ? `<ul class="team-list">${members.slice(0, 8).map((m) => `<li data-person="${esc(m.emp_id)}" title="${L('ดูโปรไฟล์', 'View profile')} ${esc(m.name)}">
        ${avatar(m.avatar, m.name, 30, '', m.emp_id)}<span class="nm ellipsis">${m.starred ? '<span class="team-star" title="ติดดาวไว้">★</span>' : ''}${esc(m.name)}${m.nick_th ? ` (${esc(m.nick_th)})` : ''} ${stEmoji(m.status)}<small>${esc(pick(m, 'pos') || '')}</small></span>
        <span class="pdot ${m.presence}" title="${presenceText(m.presence)}"></span></li>`).join('')}</ul>
      ${team.ok && team.data.room ? `<button class="btn sm block" style="margin-top:10px" data-room="${esc(team.data.room)}">${icon('chat', 16)} ${L('แชทกลุ่มทีม', 'Team chat')}</button>` : ''}`
      : `<p class="muted small">${L('ยังไม่มีเพื่อนในแผนกเดียวกัน', 'No teammates yet')}</p>`}</div>`;

  // ── 1) โพสแอดมินบนสุด (1 โพสล่าสุดสไตล์เพจ · รูปเรียงได้ 2×6 สูงสุด 12 รูป · กด React ได้ · ไม่ใช่ข่าวอ่าน) ──
  const allNews = nl.ok ? (nl.data.items || []) : [];
  homeNewsCache = allNews;
  const topPost = allNews.find((n) => n.pinned) || null;
  $('#adminPost', view).innerHTML = topPost ? adminPagePostCard(topPost) : '';
  if (topPost) {
    const pfSlot = $(`[data-post-form="${topPost.id}"]`, view);
    if (pfSlot) import('../core/postform.js').then((m) => m.mountPostForm(pfSlot, topPost.id)).catch(() => {});
  }

  // ── 2) บ็อก NEWS (อยู่เหนือภารกิจ · กดแล้วเปิด Pop-up นับเวลา 20 วิ · พับ/สลับ Grid-List ได้) ──
  const paintNewsBox = () => {
    const boxNews = homeNewsCache.filter((n) => !n.pinned && (!n.read || n.read_today))
      .sort((a, b) => Number(a.read) - Number(b.read));
    const el = $('#homeNews', view);
    if (el) { el.innerHTML = homeNewsBox(boxNews); wireFold(el); }
  };
  paintNewsBox();
  view.__paintNewsBox = paintNewsBox;

  // ── 3) บ็อกภารกิจ (แสดงทั้งหมดแบบเดียวกับ NEWS · พับ/สลับ Grid-List ได้) ──
  const allMis = mis.ok ? (mis.data.items || []) : [];
  const boxMis = allMis.filter((m) => (m.done < m.max_per_user) || m.approved_today)
    .sort((a, b) => Number(a.done >= a.max_per_user) - Number(b.done >= b.max_per_user));
  $('#homeMissions', view).innerHTML = homeMissionsBox(boxMis);
  wireLayout(view, 'home_news', '#homeNews .hbox-list', 'list');
  wireLayout(view, 'home_mis', '#homeMissions .hbox-list', 'list');
  wireFold(view);

  // การ์ดเด่นที่แอดมินตั้งไว้เอง (ถ้ามี)
  const cards = hf.ok ? hf.data.features : [];
  $('#feature', view).innerHTML = cards.length ? `<div class="features ${cards.length > 1 ? 'multi' : ''}">${cards.map(featureCard).join('')}</div>` : '';

  // ฟีดรวม (ข่าว + ความเคลื่อนไหว) — ข่าวปักหมุดอยู่บนสุด
  import('../core/community.js').then((m) => { const c = $('#community', view); if (c) m.mountCommunity(c); });

  // สปอตไลต์ (แต้มเดือนนี้ + อันดับสูงสุด ใน Sticky Sidebar ด้านขวา)
  $('#spot', view).innerHTML = spotlightHtml(spot, x);
  import('../core/gift.js').then((m) => { const g = $('#gifts', view); if (g) m.mountGifts(g); }).catch(() => {});
  import('../core/pulse.js').then((m) => {
    if (!view.isConnected) return;
    const mo = $('#mood', view), on = $('#online', view), mt = $('#moment', view), gm = $('#gamesCta', view), bn = $('#bunnyCta', view);
    if (mo) m.mountMood(mo); if (on) m.mountOnline(on); if (mt) m.mountMoments(mt); if (gm) m.mountGames(gm); if (bn) m.mountBunny(bn);
  }).catch(() => {});
  paintBentoV4(view);
  paintHomeMbti(view);
  paintExtras(view, me);
}

async function paintHomeMbti(view) {
  const box = $('#homeMbti', view);
  if (!box) return;
  const [{ mbtiCardHtml, wireMbtiCards }, r] = await Promise.all([import('../core/mbti_card.js'), rpc('mbti_get')]);
  if (!view.isConnected || !r.ok) return;
  box.innerHTML = mbtiCardHtml(r.data, { compact: true, isMe: true });
  wireMbtiCards(box, r.data, true);
}

// ── V4.0 Bento Widgets: Co-op Quest + Mood Weather Gauge + Kudos Drop 16:30 น. ──────────
async function paintBentoV4(view) {
  const [cq, mw, kd] = await Promise.all([rpc('coop_active'), rpc('mood_weather'), rpc('kudos_drop_status')]);
  if (!view.isConnected) return;

  // 1) Co-op Team Quest Card
  const cqBox = $('#coopQuest', view);
  if (cqBox) {
    const q = cq.ok ? cq.data.quest : null;
    if (q) {
      const pct = Math.min(100, Math.round((100 * q.approved) / Math.max(1, q.target_count)));
      const avs = (q.avatars || []).slice(0, 5);
      const mine = q.mine;
      const btnHtml = q.rewarded_at
        ? `<span class="tag ok">🎉 ${L('ครบเป้าแล้ว! แจกโบนัสแล้ว', 'Completed! Bonus awarded')}</span>`
        : mine?.status === 'approved'
          ? `<span class="tag ok">✓ ${L('คุณร่วมทำแล้ว', 'Joined')}</span>`
          : mine?.status === 'pending'
            ? `<span class="tag warn">⏳ ${L('รอแอดมินอนุมัติ', 'Pending review')}</span>`
            : `<button type="button" class="btn sm primary" id="coopJoinBtn">${esc(q.action_label || L('ร่วมทำเควสต์', 'Join Quest'))}</button>`;
      cqBox.innerHTML = `<p class="card-title">🚀 ${L('ภารกิจทีม (Co-op Quest)', 'Co-op Team Quest')}<span class="grow"></span><span class="tag accent">+${num(q.bonus_points)} ${L('แต้ม', 'pts')}</span></p>
        <b class="bento-cq-title">${esc(L(q.title_th, q.title_en || q.title_th))}</b>
        ${q.detail_th ? `<small class="muted" style="display:block;margin:3px 0 8px">${esc(q.detail_th)}</small>` : ''}
        <div class="row between small" style="margin-top:6px"><span class="muted">${L('ความคืบหน้ารวม', 'Team progress')}</span><b>${num(q.approved)} / ${num(q.target_count)}</b></div>
        <div class="bento-cq-bar"><i style="width:${pct}%"></i></div>
        <div class="bento-cq-bonus">🎁 ${q.reward_scope === 'all' ? L(`ครบเป้าแจกโบนัส +${num(q.bonus_points)} แต้มให้ทุกคน!`, `Hit goal: +${num(q.bonus_points)} pts for everyone!`) : L(`ครบเป้าแจก +${num(q.bonus_points)} แต้มให้ผู้ร่วมทำ`, `+${num(q.bonus_points)} pts for participants`)}</div>
        <div class="row between wrap" style="margin-top:auto;padding-top:10px;gap:8px">
          <div class="bento-avs">${avs.map((a) => avatar(a.avatar, a.name, 26)).join('')}${q.approved > avs.length ? `<span class="bento-av-more">+${q.approved - avs.length}</span>` : ''}</div>
          ${btnHtml}
        </div>`;
      const jb = $('#coopJoinBtn', cqBox);
      if (jb) jb.onclick = () => openCoopJoinModal(q, () => paintBentoV4(view));
    } else {
      cqBox.innerHTML = `<p class="card-title">🚀 ${L('ภารกิจทีม & ซีซันพาส', 'Co-op & Season Pass')}</p>
        <b style="display:block;margin-bottom:4px">🎁 ${L('SB Season Pass ซีซัน 1 เปิดแล้ว!', 'SB Season Pass Season 1 is Live!')}</b>
        <small class="muted">${L('สะสมกิจกรรมประจำวัน (เช็กอิน / อ่านข่าว / ภารกิจ / ชื่นชม) อัปเลเวล 1–100 ปลดล็อกแต้มและของแต่งลิมิเต็ด', 'Complete daily activities to level up Lv.1–100 and unlock limited cosmetics!')}</small>
        <div class="row wrap" style="margin-top:auto;padding-top:12px;gap:8px">
          <a class="btn sm primary" href="#/season">🎁 ${L('ดู Season Pass', 'Season Pass')}</a>
          <a class="btn sm ghost" href="#/games">🎮 ${L('เข้า Game Center 3D', '3D Games')}</a>
        </div>`;
    }
  }

  // 2) Office Mood Weather Strip (บน Hero) + Gauge Meter (ในการ์ดอารมณ์)
  const w = mw.ok ? mw.data : null;
  const strip = $('#moodWeatherStrip', view);
  if (strip) {
    if (w && w.enabled) {
      strip.innerHTML = `<div class="bento-weather-pill">
        <span class="bento-w-ic">${esc(w.icon || '🌤️')}</span>
        <span><b>${L('สภาพอากาศ SB Interlab วันนี้:', 'SB Interlab Mood Today:')}</b> ${esc(L(w.label_th, w.label_en))} · <b>${L('พลังงานบวก', 'Positive')} ${w.positive_pct}%</b></span>
      </div>`;
      $('#hero', view)?.classList.add('mw-' + (w.sky || 'sunny'));
    } else {
      strip.innerHTML = '';
    }
  }
  const gauge = $('#moodGauge', view);
  if (gauge && w && w.enabled) {
    const p = Math.max(0, Math.min(100, Number(w.positive_pct || 80)));
    const ang = -90 + (p / 100) * 180;
    gauge.innerHTML = `<div class="bento-gauge">
      <div class="grow"><small class="muted">${L('อารมณ์รวมของออฟฟิศวันนี้', 'Office mood today')}</small><b>${esc(L(w.label_th, w.label_en))}</b></div>
      <svg viewBox="0 0 84 48" width="76" height="44" aria-hidden="true">
        <path d="M10 42 A32 32 0 0 1 74 42" fill="none" stroke="rgba(148,163,184,.25)" stroke-width="8" stroke-linecap="round"/>
        <path d="M10 42 A32 32 0 0 1 74 42" fill="none" stroke="url(#mgGrad)" stroke-width="8" stroke-linecap="round" stroke-dasharray="101" stroke-dashoffset="${Math.round(101 - (101 * p) / 100)}"/>
        <defs><linearGradient id="mgGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#ef4444"/><stop offset="50%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#00c3b3"/></linearGradient></defs>
        <g transform="translate(42 42) rotate(${ang})"><line x1="0" y1="0" x2="0" y2="-24" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round"/><circle r="3.5" fill="var(--brand)"/></g>
      </svg>
    </div>`;
  }

  // 3) Kudos Drop 16:30 น. Box
  const kdBox = $('#kudosDrop', view);
  if (kdBox && kd.ok) {
    const d = kd.data;
    kdBox.innerHTML = `<div class="bento-kdrop ${d.ready ? 'ready' : ''}">
      <span class="bento-kdrop-ic">🎁</span>
      <div class="grow">
        <b>Kudos Drop · 16:30 น.</b>
        <small class="muted" style="display:block">${d.ready
          ? L(`มี ${d.ready} กล่องพร้อมเปิดแล้ว!`, `${d.ready} box(es) ready to open!`)
          : d.waiting
            ? L(`มี ${d.waiting} กล่องรอเปิดพร้อมกันตอน 16:30 น.`, `${d.waiting} box(es) waiting for 16:30`)
            : L('ส่งคำชื่นชมแบบห่อของขวัญให้เพื่อนเปิดพร้อมกัน 16:30 น.', 'Wrap kudos to open together at 16:30')}</small>
      </div>
      ${d.ready ? `<button type="button" class="btn sm primary" id="openKudosDrop">✨ ${L('เปิดกล่อง!', 'Open!')}</button>` : ''}
    </div>`;
    const ob = $('#openKudosDrop', kdBox);
    if (ob) ob.onclick = async () => { const { openKudosDropModal } = await import('../core/medal.js'); openKudosDropModal(() => paintBentoV4(view)); };
  }
}

async function openCoopJoinModal(q, onDone) {
  const { modal } = await import('../core/ui.js');
  const { uploadImage } = await import('../core/api.js');
  let proofUrl = '';
  modal({
    title: '🚀 ' + esc(L(q.title_th, q.title_en || q.title_th)),
    body: `<div class="stack">
      ${q.detail_th ? `<p class="small">${esc(q.detail_th)}</p>` : ''}
      ${q.action_url ? `<a class="btn primary block" href="${esc(q.action_url)}" target="_blank" rel="noopener">🔗 ${L('เปิดโพสต์เพื่อแชร์ / คอมเมนต์', 'Open target post')}</a>` : ''}
      <label class="f"><span>${L('แนบรูปแคปหน้าจอหลักฐาน (ถ้ามี)', 'Upload screenshot proof (optional)')}</span>
        <input class="input" type="file" id="cqFile" accept="image/*">
        <small class="muted" id="cqFileSt"></small></label>
      <label class="f"><span>${L('หมายเหตุ / ลิงก์เพิ่มเติม', 'Note / link')}</span>
        <input class="input" id="cqNote" maxlength="250" placeholder="${L('เช่น แชร์และคอมเมนต์เรียบร้อยครับ', 'e.g. Shared & commented!')}"></label>
    </div>`,
    onOpen: (m) => {
      const fi = m.querySelector('#cqFile'), st = m.querySelector('#cqFileSt');
      fi.onchange = async () => {
        const f = fi.files?.[0]; if (!f) return;
        st.textContent = L('กำลังอัปโหลดรูป…', 'Uploading…');
        const ur = await uploadImage(f, 'evidence');
        if (ur.ok && ur.data?.url) { proofUrl = ur.data.url; st.textContent = '✅ ' + L('อัปโหลดหลักฐานแล้ว', 'Uploaded!'); }
        else st.textContent = L('อัปโหลดไม่สำเร็จ ลองใหม่', 'Upload failed');
      };
    },
    actions: [
      { label: L('ส่งเข้าร่วมภารกิจทีม', 'Submit Entry'), kind: 'primary', run: async (m) => {
        const r = await rpc('coop_join', { p_quest_id: q.id, p_proof_url: proofUrl || null, p_note: m.querySelector('#cqNote').value.trim() || null });
        if (!report(r, r.data?.rewarded ? L('ครบเป้าหมายแล้ว! รับโบนัสทั้งบริษัท 🎉', 'Goal reached! Bonus awarded 🎉')
          : r.data?.status === 'approved' ? L('เข้าร่วมสำเร็จ!', 'Joined!') : L('ส่งหลักฐานแล้ว รอแอดมินอนุมัติ ⏳', 'Submitted for admin approval ⏳'))) return false;
        onDone?.();
        return true;
      } },
      { label: L('ปิด', 'Close'), kind: 'ghost' },
    ],
  });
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
  // ชื่อ dest ไม่ใช่ go — กัน shadow ฟังก์ชัน go() ที่ import มา (บทเรียนจากบั๊กใน carrot.js #0137)
  const dest = f.link_kind === 'mission' ? 'missions' : f.link_kind === 'news' && f.link_ref ? 'news/' + f.link_ref
    : f.link_kind === 'reward' ? 'rewards' : f.link_kind === 'page' ? f.link_ref : '';
  const href = f.link_kind === 'url' ? f.link_ref : '';
  return `<div class="feature" style="background-image:${bg}" ${dest ? `data-go="${esc(dest)}"` : ''} ${href ? `data-href="${esc(href)}"` : ''}>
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


export function collageHtml(images, layout = 'auto') {
  const list = (Array.isArray(images) ? images : []).filter(Boolean).slice(0, 12);
  if (!list.length) return '';
  const lay = layout && layout !== 'auto' ? layout : (list.length === 1 ? 'single' : list.length === 2 ? 'grid2' : list.length === 3 ? 'grid3' : list.length <= 4 ? 'grid4' : list.length <= 8 ? 'grid44' : 'grid26');
  return `<div class="collage col-${esc(lay)} n-${list.length}">${list.map((u, idx) =>
    `<img src="${esc(u)}" alt="" loading="lazy" data-lb="${esc(u.replace(/sz=w\d+/, 'sz=w1600'))}" data-lb-i="${idx}">`).join('')}</div>`;
}

/** โพสแอดมินบนสุดใต้โน้ต (1 โพสล่าสุด · สไตล์เพจเฟซบุ๊ก · รูปเรียงได้ 2×6 สูงสุด 12 รูป · กด React/คอมเมนต์ได้) */
function adminPagePostCard(n) {
  const au = n.author;
  const imgs = Array.isArray(n.images) && n.images.length ? n.images : (n.image ? [n.image] : []);
  const lay = n.layout && n.layout !== 'auto' ? n.layout : (imgs.length > 8 ? 'grid26' : 'auto');
  return `<article class="card post admin-page-post is-pinned">
    <div class="post-head">${au ? avatar(au.avatar, au.name, 42, '', au.emp_id) : avatar('img/brand/sb-icon-en.png', 'SB', 42)}
      <div class="grow"><span class="nm">${esc(au ? au.name : 'SB Interlab')}</span> <span class="tag accent">📌 ${L('โพสแอดมิน', 'Admin Post')}</span>
        <small>${ago(n.publish_at)}</small></div></div>
    <div class="post-body"><b class="post-title">${esc(pick(n, 'title'))}</b>${n.body ? `<div style="white-space:pre-line;line-height:1.65;margin-top:4px">${esc(pick(n, 'body'))}</div>` : ''}</div>
    ${imgs.length > 1 || (n.layout && n.layout !== 'auto') ? collageHtml(imgs, lay) : imgs[0] ? `<img class="post-img" src="${esc(imgs[0])}" data-lb="${esc(imgs[0].replace(/sz=w\d+/, 'sz=w1600'))}" alt="" loading="lazy" style="cursor:zoom-in">` : ''}
    ${n.link_url ? `<div style="padding:0 16px 12px">${linkPreviewHtml(n.link_url, n.link_preview, pick(n, 'title'))}</div>` : ''}
    <div class="pf-slot" data-post-form="${n.id}"></div>
    ${socialBar('news', n.id, n.social)}
  </article>`;
}

/** บ็อก NEWS หน้าแรก: กดแล้วเปิด Pop-up ดูรูป+ข้อมูล 20 วิ (ปิดก่อนไม่ได้แต้ม) · อ่านวันนี้แล้ว = ย่อ 1 บรรทัด · สูงสุด 5 รายการ */
function homeNewsBox(list) {
  if (!list.length) return '';
  const show = list.slice(0, 5);
  const unreadCnt = list.filter((n) => !n.read).length;
  return `<section class="card pad hbox">
    <p class="card-title">${icon('news', 15)} ${L('ข่าวสาร (NEWS)', 'NEWS')}${unreadCnt ? ` <span class="tag warn">${unreadCnt} ${L('ยังไม่อ่าน', 'unread')}</span>` : ''}<span class="grow"></span>
      ${layoutToggle('home_news', 'list')}<a href="#/news">${L('ทั้งหมด', 'All')}</a>${foldBtn('home_news')}</p>
    <div class="fold-body"><div class="hbox-list mode-${getLayout('home_news', 'list')}">${show.map((n) => {
      if (n.read) {
        return `<button type="button" class="hbox-done" data-news-pop="${n.id}"><span class="hbox-chk">✅</span><span class="grow ellipsis" style="text-align:left">${esc(pick(n, 'title'))}</span><span class="tag ok">${L('อ่านข่าวสำเร็จแล้ว', 'Read')}</span></button>`;
      }
      const bg = n.image ? `url('${esc(n.image)}')` : artUrl('waves', 'navy');
      const sec = Number(n.read_sec ?? 20);
      return `<div class="feature" style="background-image:${bg}" data-news-pop="${n.id}">
        <div class="glass"><span class="ico">${icon('news', 22)}</span>
          <div class="grow"><b class="ellipsis" style="display:block">${esc(pick(n, 'title'))}</b>
            <small class="muted ellipsis" style="display:block">${n.points ? `+${num(n.points)} ${L('แต้ม', 'pts')} · ${n.link_url ? L('กดดูลิงก์รับแต้มทันที', 'Open link for instant pts') : L(`อ่าน ${sec} วิ`, `Read ${sec}s`)}` : L('ประกาศบริษัท', 'Announcement')}</small></div>
          <button type="button" class="btn primary sm">${L('อ่านข่าว', 'Read')}</button></div></div>`;
    }).join('')}</div>
    ${list.length > 5 ? `<div class="hbox-more"><a class="btn sm ghost block" href="#/news">${L(`อ่านข่าวทั้งหมด (${list.length} รายการ)`, `Read all news (${list.length})`)} →</a></div>` : ''}</div>
  </section>`;
}

/** Pop-up อ่านข่าวแบบต้องดู 20 วิ (เหมือนภารกิจ · กดปิดก่อนไม่ได้แต้ม) */
export async function openNewsPopup(n, onDone) {
  if (!n) return;
  const { modal, nl2br } = await import('../core/ui.js');
  const imgs = Array.isArray(n.images) && n.images.length ? n.images : (n.image ? [n.image] : []);
  const readSec = Number(n.read_sec ?? 20);
  const mediaHtml = imgs.length > 1 || (n.layout && n.layout !== 'auto')
    ? collageHtml(imgs, n.layout)
    : imgs[0] ? `<img src="${esc(imgs[0].replace(/sz=w\d+/, 'sz=w1600'))}" alt="" data-lb="${esc(imgs[0].replace(/sz=w\d+/, 'sz=w1600'))}" style="width:100%;max-height:340px;object-fit:cover;border-radius:12px;margin-bottom:12px;cursor:zoom-in">` : '';
  let timer = null, claimed = !!n.read;
  await modal({
    title: '📰 ' + pick(n, 'title'),
    wide: true,
    body: `<div class="np-wrap">
      ${!n.read && n.points > 0 ? `<div class="read-timer" id="npTimer" style="margin:0 0 12px"></div>` : n.read ? `<div class="row" style="margin-bottom:10px"><span class="tag ok">✅ ${L('อ่านข่าวสำเร็จแล้ว', 'Already read')}</span></div>` : ''}
      ${mediaHtml}
      <div style="font-size:1rem;line-height:1.7">${nl2br(pick(n, 'body'))}</div>
      ${n.link_url ? `<div style="margin-top:14px">${linkPreviewHtml(n.link_url, n.link_preview, pick(n, 'title'))}</div>` : ''}
    </div>`,
    actions: [{ label: L('ปิด', 'Close'), kind: 'primary', value: false }],
    onOpen: (box) => {
      const tmEl = box.querySelector('#npTimer');
      const claim = async () => {
        if (claimed) return;
        claimed = true;
        const rr = await rpc('news_read', { p_news_id: n.id });
        if (rr.ok) {
          n.read = true; n.read_today = true;
          if (rr.data.points > 0) {
            S.balance = rr.data.balance; emit('balance');
            toast(L(`อ่านข่าวสำเร็จ +${rr.data.points} แต้ม!`, `News read +${rr.data.points} pts!`));
          }
          if (tmEl) tmEl.innerHTML = `<span style="color:var(--ok)">✅ ${L(`อ่านข่าวสำเร็จแล้ว${rr.data.points ? ` (+${rr.data.points} แต้ม)` : ''}`, `Read complete${rr.data.points ? ` (+${rr.data.points} pts)` : ''}`)}</span>`;
          if (onDone) onDone();
        } else {
          claimed = false;
        }
      };
      if (!n.read) {
        if (n.points > 0 && n.link_url) {
          if (tmEl) tmEl.innerHTML = `<span>🔗 ${L(`กดเปิดลิงก์ด้านล่างเพื่อรับ +${num(n.points)} แต้มทันที`, `Open the link below for +${num(n.points)} pts`)}</span>`;
          box.addEventListener('click', (e) => { if (e.target.closest('a[data-ext-link]')) claim(); });
        } else if (n.points > 0 && readSec > 0) {
          rpc('news_open', { p_news_id: n.id });
          let left = readSec;
          const paint = () => {
            if (!tmEl) return;
            const pct = Math.min(100, Math.round(((readSec - left) / readSec) * 100));
            tmEl.innerHTML = `<span>⏱️ ${L(`อ่านต่ออีก ${left} วิ เพื่อรับ +${num(n.points)} แต้ม (ปิดก่อนไม่ได้แต้ม)`, `Read ${left}s more for +${num(n.points)} pts (closing early gives 0 pts)`)}</span><div class="progress"><i style="width:${pct}%"></i></div>`;
          };
          paint();
          timer = setInterval(() => {
            if (!box.isConnected) { clearInterval(timer); return; }
            if (document.hidden) return;
            left = Math.max(0, left - 1);
            paint();
            if (left <= 0) { clearInterval(timer); claim(); }
          }, 1000);
        } else {
          claim();
        }
      }
    },
  });
  clearInterval(timer);
}

/** บ็อกภารกิจหน้าแรก: ยังไม่ผ่าน = การ์ดเต็มแบบภาพตัวอย่าง · แอดมินอนุมัติวันนี้แล้ว = ย่อ 1 บรรทัด · สูงสุด 5 รายการ */
function homeMissionsBox(list) {
  if (!list.length) return '';
  const show = list.slice(0, 5);
  const openCnt = list.filter((m) => m.done < m.max_per_user).length;
  return `<section class="card pad hbox">
    <p class="card-title">${icon('target', 15)} ${L('ภารกิจ', 'Missions')}${openCnt ? ` <span class="tag accent">${openCnt}</span>` : ''}<span class="grow"></span>
      ${layoutToggle('home_mis', 'list')}<a href="#/missions">${L('ทั้งหมด', 'All')}</a>${foldBtn('home_mis')}</p>
    <div class="fold-body"><div class="hbox-list mode-${getLayout('home_mis', 'list')}">${show.map((m) => {
      if (m.done >= m.max_per_user) {
        return `<a class="hbox-done" href="#/missions"><span class="hbox-chk">✅</span><span class="grow ellipsis">${esc(pick(m, 'title'))}</span><span class="tag ok">${L('ทำภารกิจสำเร็จแล้ว', 'Completed')} +${num(m.points)}</span></a>`;
      }
      const bg = m.image ? `url('${esc(m.image)}')` : artUrl('mission', 'navy');
      const pct = m.max_per_user ? Math.min(100, Math.round((100 * m.done) / m.max_per_user)) : 0;
      return `<div class="feature" style="background-image:${bg}" data-go="missions">
        <div class="glass"><span class="ico">${icon('target', 22)}</span>
          <div class="grow"><b class="ellipsis" style="display:block">${esc(pick(m, 'title'))}</b>
            <div class="progress"><i style="width:${pct}%"></i></div>
            <small class="muted">${L(`ทำแล้ว ${m.done}/${m.max_per_user}`, `Done ${m.done}/${m.max_per_user}`)} · +${num(m.points)} ${L('แต้ม', 'pts')}${m.pending ? ` · ⏳ ${L('รอแอดมินอนุมัติ', 'Pending approval')}` : ''}</small></div>
          <button class="btn ${m.pending ? '' : 'primary'} sm">${m.pending ? L('รอตรวจ', 'Pending') : L('เริ่ม', 'Start')}</button></div></div>`;
    }).join('')}</div>
    ${list.length > 5 ? `<div class="hbox-more"><a class="btn sm ghost block" href="#/missions">${L(`ดูภารกิจทั้งหมด (${list.length} รายการ)`, `View all missions (${list.length})`)} →</a></div>` : ''}</div>
  </section>`;
}

export function linkPreviewHtml(url, pv, label = '') {
  if (!url) return '';
  const p = pv && typeof pv === 'object' ? pv : {};
  const host = p.site || (() => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  return `<a class="og-card" href="${esc(url)}" target="_blank" rel="noopener" data-ext-link="${esc(url)}">
    ${p.image ? `<div class="og-pic"><img src="${esc(p.image)}" alt="" loading="lazy"></div>` : ''}
    <div class="og-body"><small class="muted">🔗 ${esc(host || L('ลิงก์ภายนอก', 'External link'))}</small>
      <b>${esc(p.title || label || url)}</b>
      ${p.desc ? `<p class="muted small">${esc(p.desc)}</p>` : ''}</div></a>`;
}

export function postCard(n) {
  const au = n.author;
  const ann = !n.points;   // แต้ม 0 = ประกาศ HR/แอดมิน
  const imgs = Array.isArray(n.images) && n.images.length ? n.images : (n.image ? [n.image] : []);
  return `<article class="card post ${ann ? 'announce' : ''} ${n.pinned ? 'is-pinned' : ''}" data-news="${n.id}">
    <div class="post-head">${au ? avatar(au.avatar, au.name, 42, '', au.emp_id) : avatar('img/brand/sb-icon-en.png', 'SB', 42)}
      <div class="grow"><span class="nm">${esc(au ? au.name : 'SB Interlab')}</span> ${ann ? L('โพสต์ประกาศ', 'posted an announcement') : L('โพสต์ข่าว', 'posted news')}
      <small>${n.pinned ? `${icon('pin', 12)} ${L('ปักหมุดตลอด', 'Pinned')} · ` : ''}${ago(n.publish_at)}${n.points ? ` · ${n.read ? L('รับแต้มแล้ว', 'Points received') : n.link_url ? L(`กดดูลิงก์รับ ${n.points} แต้ม`, `Open link for ${n.points} pts`) : L(`อ่าน ${n.read_sec || 25} วิ รับ ${n.points} แต้ม`, `Read ${n.read_sec || 25}s for ${n.points} pts`)}` : ''}</small></div>
      ${n.pinned ? `<span class="tag accent">📌 ${L('ปักหมุด', 'Pinned')}</span>` : ann ? `<span class="tag accent">📢 ${L('ประกาศ', 'Notice')}</span>` : ''}${n.requires_ack ? ` <span class="tag warn">📌 ${L('ต้องรับทราบ', 'Acknowledge')}</span>` : ''}${!n.read ? ` <span class="tag warn">${L('ใหม่', 'New')}</span>` : ''}</div>
    <div class="post-body"><b class="post-title">${esc(pick(n, 'title'))}</b>${n.body ? `<div class="clamp">${esc(pick(n, 'body'))}</div>` : ''}</div>
    ${imgs.length > 1 || (n.layout && n.layout !== 'auto') ? collageHtml(imgs, n.layout) : imgs[0] ? `<img class="post-img" src="${esc(imgs[0])}" alt="" loading="lazy">` : ''}
    ${n.link_url ? `<div style="padding:0 16px 12px">${linkPreviewHtml(n.link_url, n.link_preview, pick(n, 'title'))}</div>` : ''}
    <div class="pf-slot" data-post-form="${n.id}"></div>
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
    <div class="card pad"><p class="card-title">${icon('trophy', 16)} ${L('อันดับสูงสุด', 'Top ranking')}<span class="grow"></span><a href="#/ranking">${L('ทั้งหมด', 'All')}</a>${foldBtn('spot_rank')}</p>
      <div class="fold-body">${d.top.slice(0, 5).map((p) => `<div class="rank-row ${p.emp_id === S.me.emp_id ? 'me' : ''}"><span class="rank-no top${p.rank}">${p.rank}</span><span class="${frameClass(p.emp_id)}">${avatar(p.avatar, p.name, 32, '', p.emp_id)}</span>
        <span class="grow ellipsis">${styledName(p.emp_id, p.nick_th || p.name)}</span><span class="pts">${num(p.balance)}</span></div>`).join('') || `<p class="muted small">${L('ยังไม่มีข้อมูล', 'No data yet')}</p>`}</div></div>
    <div class="card pad"><p class="card-title">${icon('heart', 16)} ${L('ความสำเร็จล่าสุด', 'Recent highlights')}<span class="grow"></span>${foldBtn('spot_hi')}</p>
      <div class="fold-body">${d.highlights.slice(0, 6).map((h) => `<div class="list-item">${avatar(h.avatar, h.name, 32, '', h.emp_id)}<div class="grow small"><b>${esc(h.nick_th || h.name)}</b> ${esc(pick(h, 'label'))}
        <span class="pts">+${num(h.points)}</span><br><span class="muted">${ago(h.at)}</span></div></div>`).join('') || `<p class="muted small">${L('สัปดาห์นี้ยังไม่มี มาเป็นคนแรกกัน!', 'Nothing yet this week — be the first!')}</p>`}</div></div>
    <div class="card pad"><p class="card-title">${icon('calendar', 16)} ${L('วันสำคัญที่จะถึง', 'Upcoming')}<span class="grow"></span><a href="#/calendar">${L('ปฏิทิน', 'Calendar')}</a>${foldBtn('spot_cal')}</p>
      <div class="fold-body">${up.map((c) => `<div class="list-item"><span class="tag ${c.kind === 'holiday' ? 'bad' : 'accent'}">${date(c.day)}</span><span class="grow small">${esc(pick(c, 'label'))}</span></div>`).join('') || `<p class="muted small">${L('ไม่มีรายการ', 'Nothing scheduled')}</p>`}</div></div>`;
}

async function onClick(e) {
  const t = e.target;
  if (t.closest('[data-note-me]')) {
    if (myNote) return openNoteViewer({ ...myNote, emp_id: S.me.emp_id, name: S.me.name, nick_th: S.me.nick_th, avatar: S.me.avatar, presence: 'on', me: true });
    return editNote();
  }
  const app = t.closest('[data-app]');
  if (app) {
    const k = app.dataset.app;
    if (k === 'checkin') return doCheckin(app);
    if (k === 'it') { const { openExternal } = await import('../app.js'); return openExternal('servicesit'); }
    return go(k);
  }
  // กดที่รูป = ไปโปรไฟล์ (#0147) · กดที่กล่องข้อความโน้ต = เปิดอ่านโน้ตยาวทั้งหมด (#0159)
  if (t.closest('[data-person]')) return;    // ปล่อยให้ตัวจัดการกลางที่ app.js พาไปโปรไฟล์
  const nopen = t.closest('[data-note-open]');
  if (nopen) { const emp = nopen.dataset.noteOpen; const hit = allNotes.find((x) => x.emp_id === emp); if (hit) return openNoteViewer(hit); }
  const dm = t.closest('[data-dm]'); if (dm) return go('chat/with/' + encodeURIComponent(dm.dataset.dm));
  const room = t.closest('[data-room]'); if (room) return go('chat/' + encodeURIComponent(room.dataset.room));
  if (t.closest('a[data-ext-link]')) {
    const nCard = t.closest('[data-news]');
    if (nCard) rpc('news_read', { p_news_id: Number(nCard.dataset.news) }).then((rr) => {
      if (rr.ok && rr.data.points > 0) { S.balance = rr.data.balance; emit('balance'); toast(L(`รับ +${rr.data.points} แต้ม`, `+${rr.data.points} pts`)); }
    });
    return;
  }
  const lb = t.closest('[data-lb]');
  if (lb) {
    const { modal } = await import('../core/ui.js');
    modal({ title: L('ดูรูปภาพ', 'Photo'), wide: true, body: `<img class="lb-img" src="${esc(lb.dataset.lb)}" alt="">`, actions: [{ label: L('ปิด', 'Close'), kind: 'primary' }] });
    return;
  }
  const npop = t.closest('[data-news-pop]');
  if (npop) {
    const hit = homeNewsCache.find((x) => String(x.id) === npop.dataset.newsPop);
    if (hit) openNewsPopup(hit, () => document.getElementById('view')?.__paintNewsBox?.());
    return;
  }
  const n = t.closest('[data-news]'); if (n) return go('news/' + n.dataset.news);
  const g = t.closest('[data-go]'); if (g) return go(g.dataset.go);
  const hr = t.closest('[data-href]'); if (hr) return window.open(hr.dataset.href, '_blank', 'noopener');
}

// ── โน้ต "กำลังคิดอะไรอยู่" + สถานะอีโมจิ + สี Two-Tone + เพลง YouTube Highlight (#0159) ─────────
let myNote = null, allNotes = [], homeNewsCache = [];
const ROW_MAX = 20;
const NOTE_BGS = [
  ['', L('ปกติ', 'Default')],
  ['mint', L('มิ้นต์', 'Mint')],
  ['sunset', L('ซันเซ็ต', 'Sunset')],
  ['berry', L('เบอร์รี', 'Berry')],
  ['ocean', L('โอเชียน', 'Ocean')],
  ['lavender', L('ลาเวนเดอร์', 'Lavender')],
  ['gold', L('โกลด์', 'Gold')],
  ['navy', L('กรมท่า', 'Navy')],
  ['forest', L('ฟอเรสต์', 'Forest')],
  ['rose', L('โรส', 'Rose')],
  ['cyber', L('ไซเบอร์', 'Cyber')],
];
const parseYtId = (raw) => {
  const s = String(raw || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(/(?:youtube\.com\/(?:watch\?.*v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
};
const parseSec = (raw) => {
  const s = String(raw || '').trim();
  if (!s) return 0;
  if (/^\d+:\d{1,2}$/.test(s)) { const [m, sc] = s.split(':').map(Number); return m * 60 + sc; }
  return Math.max(0, Math.floor(Number(s) || 0));
};
const fmtSec = (sec) => {
  const n = Math.max(0, Math.floor(Number(sec) || 0));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
};
let ytApiProm = null;
function loadYtApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (ytApiProm) return ytApiProm;
  ytApiProm = new Promise((res) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) try { prev(); } catch {} res(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => res(null);
    document.head.appendChild(s);
    setTimeout(() => res(window.YT?.Player ? window.YT : null), 6000);
  });
  return ytApiProm;
}
async function fetchYtTitle(ytId) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + ytId)}&format=json`);
    if (!r.ok) return '';
    const d = await r.json();
    return String(d.title || '').slice(0, 80);
  } catch { return ''; }
}
const bubble = (txt, empty, st, bg = '', music = null) => `<span class="note-bubble ${empty ? 'empty' : ''} ${bg ? 'nb-bg-' + esc(bg) : ''}">${st ? `<b class="note-st">${stEmoji(st)}</b>` : ''}<span class="nb-txt">${esc(txt)}</span>${music?.yt_id ? `<span class="nb-mus">🎵 ${esc(music.title || 'Music')}</span>` : ''}</span>`;
const noteItem = (n) => `<div class="note-item" role="group">
  ${n.body || n.status || n.music ? `<button type="button" class="note-bub-btn" data-note-open="${esc(n.emp_id)}" title="${L('แตะเพื่ออ่านโน้ตเต็ม', 'Tap to read full note')} · ${esc(ago(n.at))}">${bubble(n.body || (n.status ? stText(n.status).replace(/^\S+\s/, '') : ''), false, n.status, n.bg, n.music)}</button>` : ''}
  <span class="note-av">${avatar(n.avatar, n.name, 56, n.presence, n.emp_id)}</span>
  <button type="button" class="note-nm" data-note-open="${esc(n.emp_id)}">${esc(n.nick_th || n.name.split(' ')[0])}</button></div>`;

async function openNoteViewer(n) {
  const { modal } = await import('../core/ui.js');
  const isMe = !!(n.me || n.emp_id === S.me?.emp_id);
  const m = n.music && n.music.yt_id ? n.music : null;
  const embedUrl = m ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(m.yt_id)}?start=${Number(m.start) || 0}&autoplay=1&rel=0` : '';
  const actions = isMe
    ? [
        { label: '🗑️ ' + L('ลบโน้ต', 'Delete note'), kind: 'ghost', run: () => saveNote('', '', 1, '', null) },
        { label: '✏️ ' + L('เขียนโน้ตใหม่ / แก้ไข', 'Edit / new note'), kind: 'primary', run: () => { setTimeout(() => editNote(), 0); return true; } },
        { label: L('ปิด', 'Close'), value: false },
      ]
    : [
        { label: L('ตอบกลับทางแชท', 'Reply in chat'), kind: 'primary', run: () => { go('chat/with/' + encodeURIComponent(n.emp_id)); return true; } },
        { label: L('ปิด', 'Close'), value: false },
      ];
  modal({
    title: isMe ? L('โน้ตของคุณ', 'Your note') : `${esc(n.nick_th || n.name)} · ${L('โน้ต', 'Note')}`,
    body: `<div class="nv-wrap">
      <div class="nv-head">${avatar(n.avatar, n.name, 46, n.presence, n.emp_id)}
        <div class="grow"><b>${esc(n.name)}</b><br><small class="muted">${n.at ? ago(n.at) : L('โน้ตปัจจุบัน', 'Current note')}${n.status ? ' · ' + esc(stText(n.status)) : ''}</small></div>
        <button type="button" class="btn sm ghost" data-nv-prof="${esc(n.emp_id)}">${L('ดูโปรไฟล์', 'Profile')}</button></div>
      <div class="nv-card ${n.bg ? 'nb-bg-' + esc(n.bg) : ''}">
        ${n.status ? `<div class="nv-st">${stEmoji(n.status)} ${esc(stText(n.status).replace(/^\S+\s/, ''))}</div>` : ''}
        ${n.body ? `<p class="nv-body">${esc(n.body).replace(/\n/g, '<br>')}</p>` : ''}
        ${m ? `<div class="nv-music"><div class="row" style="gap:10px;align-items:center">
            <img class="nv-mthumb" src="https://i.ytimg.com/vi/${encodeURIComponent(m.yt_id)}/mqdefault.jpg" alt="">
            <div class="grow" style="min-width:0"><b class="ellipsis" style="display:block">🎵 ${esc(m.title || 'YouTube')}</b>
              <small class="muted">${fmtSec(m.start || 0)} – ${fmtSec((m.start || 0) + (m.dur || 30))} (${m.dur || 30}s)</small></div>
            <button type="button" class="btn sm primary" id="nvPlay">⏹ ${L('หยุดเพลง', 'Stop')}</button></div>
            <div id="nvYt" class="nv-yt-hid" aria-hidden="true"></div></div>` : ''}
      </div></div>`,
    actions,
    onOpen: (el) => {
      el.querySelector('[data-nv-prof]')?.addEventListener('click', () => { el.closest('.modal-bg')?.remove(); go('people/' + encodeURIComponent(n.emp_id)); });
      const pb = el.querySelector('#nvPlay'), yt = el.querySelector('#nvYt');
      if (pb && yt && m) {
        let playing = false, player = null, loopTm = null;
        const startS = Number(m.start) || 0, durS = Number(m.dur) || 30;
        const stopPlay = () => {
          playing = false;
          clearInterval(loopTm); loopTm = null;
          if (player) { try { player.destroy(); } catch {} player = null; }
          yt.innerHTML = '';
          pb.textContent = '▶ ' + L('เล่นเพลง', 'Play');
        };
        const startPlay = async () => {
          if (playing) return;
          playing = true;
          pb.textContent = '⏹ ' + L('หยุดเพลง', 'Stop');
          const YT = await loadYtApi();
          if (!el.isConnected || !playing) return stopPlay();
          if (YT && YT.Player) {
            yt.innerHTML = '<div id="nvYtHost"></div>';
            player = new YT.Player(yt.querySelector('#nvYtHost'), {
              host: 'https://www.youtube-nocookie.com',
              width: 200, height: 200,
              videoId: m.yt_id,
              playerVars: { start: startS, autoplay: 1, rel: 0, modestbranding: 1, playsinline: 1 },
              events: {
                onReady: (ev) => { try { ev.target.seekTo(startS, true); ev.target.playVideo(); } catch {} },
              },
            });
            loopTm = setInterval(() => {
              if (!el.isConnected) return stopPlay();
              try {
                const curT = player.getCurrentTime?.();
                if (typeof curT === 'number' && curT >= startS + durS) player.seekTo(startS, true);
              } catch {}
            }, 500);
          } else {
            yt.innerHTML = `<iframe src="${embedUrl}" title="YouTube" allow="autoplay; encrypted-media"></iframe>`;
          }
        };
        pb.onclick = () => (playing ? stopPlay() : startPlay());
        startPlay();
      }
    },
  });
}

async function loadNotes(view) {
  const box = $('#notes', view); if (!box) return;
  const r = await rpc('notes_feed', { p_limit: 300 });
  if (!box.isConnected) return;
  if (!r.ok) { box.innerHTML = ''; box.hidden = true; return; }
  const me = S.me; myNote = r.data.mine; allNotes = r.data.items;
  const row = allNotes.slice(0, ROW_MAX), rest = allNotes.length - row.length;
  box.innerHTML = `<p class="card-title">${L('โน้ต', 'Notes')}<span class="muted small">${L('คนที่คุณคุยด้วยบ่อยขึ้นก่อน', 'People you talk to most come first')}</span>
      ${allNotes.length > 6 ? `<button class="link small" data-notes-all>${L(`ดูทั้งหมด ${allNotes.length}`, `See all ${allNotes.length}`)}</button>` : ''}</p>
    <div class="notes-wrap">
      <button class="notes-arrow left" data-nscroll="-1" aria-label="${L('เลื่อนซ้าย', 'Scroll left')}" hidden>${icon('left', 18)}</button>
      <div class="notes-row" id="notesRow">
        <button class="note-item" data-note-me title="${myNote ? L('ดูโน้ตของคุณ / ฟังเพลง / ลบโน้ต', 'View your note / play music / delete') : L('เขียนโน้ต / ตั้งสถานะ', 'Write a note / set status')}">
          ${myNote ? bubble(myNote.body || (myNote.status ? stText(myNote.status).replace(/^\S+\s/, '') : ''), false, myNote.status, myNote.bg, myNote.music) : bubble(L('คิดอะไรอยู่?', "What's on your mind?"), true)}
          <span class="note-av">${avatar(me.avatar, me.name, 56)}${myNote ? '' : `<span class="note-plus">${icon('plus', 14)}</span>`}</span>
          <span class="note-nm">${L('โน้ตของคุณ', 'Your note')}</span></button>
        ${row.map(noteItem).join('')}
        ${rest > 0 ? `<button class="note-item note-more" data-notes-all><span class="note-av"><span class="av" style="--s:56px;--c:var(--brand)"><span>+${rest}</span></span></span><span class="note-nm">${L('ดูทั้งหมด', 'See all')}</span></button>` : ''}
        ${allNotes.length ? '' : `<p class="muted small notes-empty">${L('ยังไม่มีโน้ตจากเพื่อน — เขียนของคุณเป็นคนแรก', 'No notes from colleagues yet — be the first')}</p>`}
      </div>
      <button class="notes-arrow right" data-nscroll="1" aria-label="${L('เลื่อนขวา', 'Scroll right')}" hidden>${icon('right', 18)}</button>
    </div>`;
  const rowEl = $('#notesRow', box);
  const arrows = () => {
    const l = box.querySelector('.notes-arrow.left'), rr = box.querySelector('.notes-arrow.right');
    if (!l || !rr) return;
    l.hidden = rowEl.scrollLeft < 8;
    rr.hidden = rowEl.scrollLeft + rowEl.clientWidth >= rowEl.scrollWidth - 8;
  };
  rowEl.addEventListener('scroll', arrows, { passive: true });
  box.onclick = (e) => {
    const a = e.target.closest('[data-nscroll]');
    if (a) { e.stopPropagation(); rowEl.scrollBy({ left: Number(a.dataset.nscroll) * rowEl.clientWidth * 0.8, behavior: 'smooth' }); }
    if (e.target.closest('[data-notes-all]')) { e.stopPropagation(); notesAll(); }
  };
  requestAnimationFrame(arrows);
}

/** หน้าต่างรวมโน้ตทุกคน (ค้นหาชื่อได้) */
async function notesAll() {
  const { modal } = await import('../core/ui.js');
  modal({ title: L(`โน้ตทั้งหมด (${allNotes.length})`, `All notes (${allNotes.length})`), wide: true,
    body: `<input class="input" id="nq" placeholder="${L('ค้นหาชื่อ…', 'Search name…')}" autocomplete="off" style="margin-bottom:12px">
      <div class="notes-grid" id="ng">${allNotes.map(noteItem).join('')}</div>`,
    actions: [{ label: L('ปิด', 'Close'), kind: 'primary' }],
    onOpen: (m) => {
      m.querySelector('#nq').addEventListener('input', (e) => {
        const q = e.target.value.trim().toLowerCase();
        m.querySelector('#ng').innerHTML = allNotes.filter((n) => !q || `${n.name} ${n.nick_th || ''} ${n.body}`.toLowerCase().includes(q)).map(noteItem).join('')
          || `<p class="muted small">${L('ไม่พบ', 'No match')}</p>`;
      });
      m.addEventListener('click', (e) => {
        const no = e.target.closest('[data-note-open]');
        if (no) { const hit = allNotes.find((x) => x.emp_id === no.dataset.noteOpen); if (hit) { m.closest('.modal-bg')?.remove(); openNoteViewer(hit); } return; }
        const d = e.target.closest('[data-dm]'); if (d) { m.closest('.modal-bg')?.remove(); go('chat/with/' + encodeURIComponent(d.dataset.dm)); }
      });
    } });
}

export async function editNote() {
  const { modal } = await import('../core/ui.js');
  const cur = myNote?.body || '';
  let st = myNote?.status || '', days = 1, bg = myNote?.bg || '';
  const curM = myNote?.music || null;
  const curYt = curM?.yt_id ? `https://youtu.be/${curM.yt_id}` : '';
  const curStart = curM?.start ? `${Math.floor(curM.start / 60)}:${String(curM.start % 60).padStart(2, '0')}` : '';
  const actions = [];
  if (myNote) actions.push({ label: L('ลบโน้ต', 'Delete note'), kind: 'ghost', run: () => saveNote('', '', 1, '', null) });
  actions.push({ label: L('แชร์', 'Share'), kind: 'primary', run: (m) => {
    const ytRaw = m.querySelector('#nyt').value.trim();
    const ytId = parseYtId(ytRaw);
    if (ytRaw && !ytId) { toast(L('ลิงก์ YouTube ไม่ถูกต้อง', 'Invalid YouTube link'), 'bad'); return false; }
    const music = ytId ? { yt_id: ytId, title: m.querySelector('#nytt').value.trim() || 'YouTube Music', start: parseSec(m.querySelector('#nyts').value), dur: 30 } : null;
    return saveNote(m.querySelector('#nt').value, st, days, bg, music);
  } });
  modal({
    title: L('โน้ตและสถานะของคุณ', 'Your note & status'),
    body: `<div class="note-edit">
        <span class="note-bubble big ${bg ? 'nb-bg-' + esc(bg) : ''}" id="ntPrev"><textarea id="nt" maxlength="300" rows="3" placeholder="${L('คิดอะไรอยู่? พิมพ์ได้ยาวถึง 300 ตัวอักษร (กดอ่านเต็มได้)', "What's on your mind? Up to 300 characters")}">${esc(cur)}</textarea></span>
        ${avatar(S.me.avatar, S.me.name, 64)}
        <p class="muted small"><span id="ntc">${[...cur].length}</span>/300</p></div>
      <p class="card-title" style="margin:10px 0 6px">🎨 ${L('สีพื้นหลังโน้ต (Two-Tone)', 'Note color (Two-Tone)')}</p>
      <div class="nb-pick" id="bgp">${NOTE_BGS.map(([k, nm]) => `<button type="button" class="nb-sw ${k ? 'nb-bg-' + k : ''} ${bg === k ? 'on' : ''}" data-bg="${k}" title="${esc(nm)}">${k ? '' : 'Aa'}</button>`).join('')}</div>
      <p class="card-title" style="margin:12px 0 6px">🎵 ${L('เพลง Highlight จาก YouTube (วางลิงก์แล้วเลือกท่อนได้เลย)', 'YouTube Highlight Music (paste link & pick clip)')}</p>
      <div class="stack" style="gap:8px">
        <input class="input" id="nyt" value="${esc(curYt)}" placeholder="${L('วางลิงก์ YouTube เช่น https://youtu.be/...', 'Paste YouTube link e.g. https://youtu.be/...')}">
        <div class="ny-box" id="nyBox" hidden>
          <div class="ny-top">
            <img class="ny-thumb" id="nyThumb" alt="">
            <div class="grow" style="min-width:0">
              <input class="input sm" id="nytt" maxlength="80" value="${esc(curM?.title || '')}" placeholder="${L('ชื่อเพลง / ศิลปิน', 'Song title / artist')}">
              <div class="row wrap" style="gap:6px;margin-top:6px;align-items:center">
                <button type="button" class="btn sm primary" id="nyPlay">⏹ ${L('หยุด', 'Stop')}</button>
                <span class="tag accent" id="nyWin">0:00 – 0:30</span>
                <input class="input sm" id="nyts" style="width:74px;text-align:center" value="${esc(curStart || '0:00')}" placeholder="0:45" title="${L('พิมพ์เวลาเริ่ม เช่น 0:45', 'Start time e.g. 0:45')}">
              </div>
            </div>
          </div>
          <div class="ny-scrub">
            <input type="range" id="nyRange" min="0" max="300" step="1" value="${Number(curM?.start) || 0}">
            <div class="row" style="justify-content:space-between"><small class="muted">0:00</small><small class="muted" id="nyHint">${L('ลากหรือพิมพ์เวลาเริ่มท่อนฮุก (เล่นเสียงอัตโนมัติ · ไม่แสดง MV)', 'Drag or type start time (auto-plays audio only)')}</small><small class="muted" id="nyMax">5:00</small></div>
          </div>
          <div class="nv-yt-hid" id="nyYt" aria-hidden="true"></div>
        </div>
      </div>
      <p class="card-title" style="margin:12px 0 6px">${L('สถานะข้างชื่อ', 'Status next to your name')}</p>
      <div class="st-pick" id="stp">${STATUSES.map(([k, e, th, en]) => `<button type="button" class="chip ${st === k ? 'on' : ''}" data-st="${k}">${e} ${L(th, en)}</button>`).join('')}</div>
      <p class="card-title" style="margin:12px 0 6px">${L('แสดงนาน', 'Show for')}</p>
      <div class="seg" id="dyp">${[[1, L('1 วัน', '1 day')], [3, L('3 วัน', '3 days')], [7, L('7 วัน', '7 days')]].map(([v, t]) => `<button type="button" data-dy="${v}" class="${v === 1 ? 'on' : ''}">${t}</button>`).join('')}</div>`,
    actions,
    onOpen: (m) => {
      const t = m.querySelector('#nt'), prev = m.querySelector('#ntPrev');
      t.addEventListener('input', () => { m.querySelector('#ntc').textContent = [...t.value].length; });
      m.querySelector('#bgp').onclick = (e) => {
        const b = e.target.closest('[data-bg]'); if (!b) return;
        bg = b.dataset.bg;
        prev.className = 'note-bubble big' + (bg ? ' nb-bg-' + bg : '');
        m.querySelectorAll('[data-bg]').forEach((x) => x.classList.toggle('on', x.dataset.bg === bg));
      };
      m.querySelector('#stp').onclick = (e) => { const b = e.target.closest('[data-st]'); if (!b) return; st = st === b.dataset.st ? '' : b.dataset.st;
        m.querySelectorAll('[data-st]').forEach((x) => x.classList.toggle('on', x.dataset.st === st)); };
      m.querySelector('#dyp').onclick = (e) => { const b = e.target.closest('[data-dy]'); if (!b) return; days = Number(b.dataset.dy);
        m.querySelectorAll('[data-dy]').forEach((x) => x.classList.toggle('on', x === b)); };

      // ── ตัวเลือกเพลงแบบ IG: วางลิงก์ปุ๊บโผล่ตัวเล่น + ดึงชื่อเพลง + สไลเดอร์เลือกท่อน 30 วิ ──
      const ytIn = m.querySelector('#nyt'), nyBox = m.querySelector('#nyBox'), nyThumb = m.querySelector('#nyThumb');
      const nyTitle = m.querySelector('#nytt'), nyPlay = m.querySelector('#nyPlay'), nyWin = m.querySelector('#nyWin');
      const nyRange = m.querySelector('#nyRange'), nyTs = m.querySelector('#nyts'), nyMax = m.querySelector('#nyMax'), nyYt = m.querySelector('#nyYt');
      let curVid = '', edPlayer = null, edPlaying = false, edLoop = null;
      const stopEd = () => {
        edPlaying = false; clearInterval(edLoop); edLoop = null;
        if (edPlayer) { try { edPlayer.destroy(); } catch {} edPlayer = null; }
        nyYt.innerHTML = '';
        nyPlay.textContent = '▶ ' + L('เล่นเพลง', 'Play');
      };
      const syncWin = () => {
        const s = Number(nyRange.value) || 0;
        nyTs.value = fmtSec(s);
        nyWin.textContent = `${fmtSec(s)} – ${fmtSec(s + 30)}`;
      };
      const startPreview = async (autoPlay = true) => {
        if (!curVid) return;
        const s = Number(nyRange.value) || 0;
        if (edPlayer && edPlayer.seekTo) {
          try { edPlayer.seekTo(s, true); if (autoPlay) edPlayer.playVideo(); } catch {}
          edPlaying = true; nyPlay.textContent = '⏹ ' + L('หยุด', 'Stop');
          return;
        }
        edPlaying = true; nyPlay.textContent = '⏹ ' + L('หยุด', 'Stop');
        const YT = await loadYtApi();
        if (!m.isConnected || !curVid) return stopEd();
        if (YT && YT.Player) {
          nyYt.innerHTML = '<div id="edYtHost"></div>';
          edPlayer = new YT.Player(nyYt.querySelector('#edYtHost'), {
            host: 'https://www.youtube-nocookie.com',
            width: 200, height: 200,
            videoId: curVid,
            playerVars: { start: s, autoplay: autoPlay ? 1 : 0, rel: 0, modestbranding: 1, playsinline: 1 },
            events: {
              onReady: (ev) => {
                try {
                  const total = Math.floor(ev.target.getDuration?.() || 0);
                  if (total > 30) {
                    nyRange.max = String(Math.max(30, total - 30));
                    nyMax.textContent = fmtSec(total);
                    if (Number(nyRange.value) > total - 30) { nyRange.value = '0'; syncWin(); }
                  }
                  ev.target.seekTo(Number(nyRange.value) || 0, true);
                  if (autoPlay) ev.target.playVideo();
                } catch {}
              },
            },
          });
          edLoop = setInterval(() => {
            if (!m.isConnected) return stopEd();
            try {
              const st0 = Number(nyRange.value) || 0, ct = edPlayer.getCurrentTime?.();
              if (typeof ct === 'number' && ct >= st0 + 30) edPlayer.seekTo(st0, true);
            } catch {}
          }, 500);
        } else {
          nyYt.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(curVid)}?start=${s}&autoplay=1&rel=0" title="YouTube" allow="autoplay; encrypted-media"></iframe>`;
        }
      };
      const onUrl = async (isInit = false) => {
        const vid = parseYtId(ytIn.value);
        if (!vid) { curVid = ''; stopEd(); nyBox.hidden = true; return; }
        nyBox.hidden = false;
        if (vid !== curVid) {
          curVid = vid;
          stopEd();
          nyThumb.src = `https://i.ytimg.com/vi/${encodeURIComponent(vid)}/mqdefault.jpg`;
          if (!isInit) {
            nyRange.value = '0'; nyRange.max = '300'; nyMax.textContent = '5:00'; syncWin();
            const ttl = await fetchYtTitle(vid);
            if (ttl && m.isConnected && curVid === vid) nyTitle.value = ttl;
            startPreview(true);
          } else {
            syncWin();
            if (!nyTitle.value.trim()) { const ttl = await fetchYtTitle(vid); if (ttl && m.isConnected) nyTitle.value = ttl; }
          }
        }
      };
      ytIn.addEventListener('input', () => onUrl(false));
      ytIn.addEventListener('paste', () => setTimeout(() => onUrl(false), 30));
      nyRange.addEventListener('input', () => { syncWin(); if (edPlayer && edPlayer.seekTo) { try { edPlayer.seekTo(Number(nyRange.value) || 0, true); } catch {} } });
      nyRange.addEventListener('change', () => { syncWin(); startPreview(true); });
      nyTs.addEventListener('change', () => {
        const s = parseSec(nyTs.value);
        if (s > Number(nyRange.max)) nyRange.max = String(s + 30);
        nyRange.value = String(s); syncWin(); startPreview(true);
      });
      nyPlay.onclick = () => (edPlaying ? stopEd() : startPreview(true));
      if (curYt) onUrl(true);
    },
  });
}

async function saveNote(text, st, days, bg = '', music = null) {
  if (!String(text || '').trim() && !st && !music && myNote === null) { toast(L('ใส่ข้อความ สถานะ หรือเพลงอย่างน้อย 1 อย่าง', 'Write a note, pick a status, or add music'), 'bad'); return false; }
  const r = await rpc('note_set', { p_body: text, p_status: st || null, p_days: days || 1, p_bg: bg || null, p_music: music });
  if (!report(r)) return false;
  myNote = r.data.note;
  toast(myNote ? L('แชร์แล้ว', 'Shared') : L('ลบโน้ตแล้ว', 'Note deleted'));
  const v = document.getElementById('view');
  if (v && document.getElementById('notes')) loadNotes(v); else go('home');
  return true;
}
