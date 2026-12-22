// js/views/inbox.js — แจ้งเตือน: ยังไม่อ่าน/ทั้งหมด/กิจกรรมของฉัน · กรองประเภท · จัดกลุ่มตามวัน · รวมรายการซ้ำ · ตั้งค่าปิดรับบางประเภท
// กิจกรรมของฉัน (#0095) = ทุกอย่างที่ตัวเองทำทุกระบบ (จาก api.my_activity) ไม่มีเลขแดง
import { rpc } from '../core/api.js';
import { S, emit, savePrefs } from '../core/state.js';
import { L, esc, icon, ago, pick, report, empty, modal, $, $$ } from '../core/ui.js';
import { go } from '../core/router.js';
import { toggleBuddy } from '../core/buddy.js';

const KIND_IC = { mission: 'target', redeem: 'gift', admin: 'bell', news: 'news', system: 'info', medal: 'trophy', kudos: 'heart', rank: 'trophy' };
const KIND_NAME = () => ({ admin: L('จากบริษัท', 'Company'), mission: L('ภารกิจ', 'Missions'), redeem: L('ของรางวัล', 'Rewards'), news: L('ข่าว', 'News'),
  medal: L('เหรียญ', 'Medals'), kudos: L('คำชื่นชม', 'Kudos'), system: L('ระบบ', 'System'), rank: L('อันดับ', 'Ranking') });
const MUTABLE = ['mission', 'redeem', 'news', 'medal', 'kudos'];
const TARGET = {
  mission: 'missions', redemption: 'rewards/mine', reward: 'rewards/wish', news: 'news', post: 'news',
  medal: 'medals', profile: 'people', poll: 'polls', suggestion: 'suggest', training: 'training',
  battle: 'ranking/battle', games: 'games', bunny: 'chat', rank: 'ranking', reward_new: 'rewards',
  calendar: 'calendar',
  // กิจกรรม & เกมใหม่ทั้งหมด — กดแจ้งเตือนแล้วพุ่งตรงเข้าหน้ากิจกรรมทันที (#0232, #0239, #0245)
  mbti: 'mbti', ranking_mbti: 'ranking/mbti', stars: 'ranking/stars', quiz: 'games',
  uno: 'uno', labmystery: 'labmystery', golf: 'golf', carrot: 'carrot',
  season: 'season', coop: 'home', kudos_drop: 'home', qr: 'qr', home: 'home',
  routine_checkin: 'home', routine_kudos: 'people', routine_games: 'games', routine_fire: 'chat',
};

/** กลุ่มวัน (เวลาไทย) */
function dayGroup(at) {
  const th = (d) => new Date(new Date(d).getTime() + 7 * 3600e3).toISOString().slice(0, 10);
  const today = th(Date.now()), y = th(Date.now() - 864e5), k = th(at);
  if (k === today) return L('วันนี้', 'Today');
  if (k === y) return L('เมื่อวาน', 'Yesterday');
  if (Date.now() - new Date(at).getTime() < 7 * 864e5) return L('สัปดาห์นี้', 'This week');
  return L('ก่อนหน้านี้', 'Earlier');
}

export default async function inbox(view) {
  let items = [], tab = 'unread', kind = '';
  view.innerHTML = `<div class="page gc3d-page" style="max-width:880px">
    <section class="gc3d-hero p3d-hero p3d-inbox">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in">
        <div class="gc3d-hero-top">
          <span class="sp-live-pill"><i class="sp-live-dot"></i> 🔔 SB INBOX CENTER 3D</span>
          <div class="row" style="gap:8px">
            <button class="btn3d sm glass" id="prefs" title="${L('ตั้งค่าการแจ้งเตือน', 'Notification settings')}">${icon('cog', 15)}</button>
            <button class="btn3d sm primary" id="all">${icon('check', 15)} ${L('อ่านทั้งหมด', 'Mark all read')}</button>
          </div>
        </div>
        <h2 class="gc3d-title">${L('ศูนย์แจ้งเตือน & กิจกรรม', 'Notifications & Activity')}</h2>
        <p class="gc3d-sub" style="margin-bottom:0">${L('รวมแจ้งเตือนภารกิจ คำชื่นชม ของรางวัล เกมชวนเล่น และประวัติกิจกรรมของคุณทั้งหมด', 'All alerts for missions, kudos, rewards, game invites & your activity log')}</p>
      </div>
    </section>
    <div class="tabs" id="tabs"><button data-t="unread" class="on">${L('ยังไม่อ่าน', 'Unread')} <span class="tab-n" id="nU"></span></button><button data-t="all">${L('ทั้งหมด', 'All')}</button><button data-t="mine">${L('กิจกรรมของฉัน', 'My activity')}</button></div>
    <div class="chips-row" id="kinds" style="margin:0 0 12px"></div>
    <div class="card pad gc3d-cab" id="list"><div class="skel"></div></div></div>`;

  // ── กิจกรรมของฉัน ──
  let act = null;
  const ACT_IC = { app: 'check', admin: 'shield', system: 'info', sheet: 'info' };
  const paintMine = async (more = false) => {
    $('#kinds', view).innerHTML = '';
    if (!more) { act = { items: [], before: null, more: true }; $('#list', view).innerHTML = '<div class="skel"></div>'; }
    const r = await rpc('my_activity', { p_before: act.before, p_limit: 40 });
    if (!view.isConnected || tab !== 'mine') return;
    if (!report(r)) return;
    act.items.push(...r.data.items); act.before = r.data.before; act.more = r.data.more;
    if (!act.items.length) { $('#list', view).innerHTML = empty(L('ยังไม่มีกิจกรรม', 'No activity yet'), 'bell'); return; }
    // รวมรายการเดียวกันที่ติดกันในวันเดียว (เช่น เข้าสู่ระบบ ×6)
    const rows = [];
    for (const a of act.items) {
      const prev = rows.at(-1);
      if (prev && prev.code === a.code && !a.points && !prev.points && dayGroup(prev.at) === dayGroup(a.at) && prev.by === a.by && prev.to === a.to) prev.n++;
      else rows.push({ ...a, n: 1 });
    }
    let last = '';
    $('#list', view).innerHTML = `<p class="muted small" style="margin:0 0 6px">${icon('info', 13)} ${L('ทุกอย่างที่คุณทำในแอป · ไม่นับเป็นแจ้งเตือนใหม่', 'Everything you did in the app · not counted as new notifications')}</p>`
      + rows.map((a) => {
        const g = dayGroup(a.at), h = g !== last ? `<p class="inbox-day">${esc(g)}</p>` : ''; last = g;
        const who = a.by_other && a.by ? ` · ${L('โดย', 'by')} ${esc(a.by)}` : a.to ? ` · ${esc(a.to)}` : '';
        return h + `<div class="list-item act-item"><span class="av brand-ic" style="--s:36px">${icon(ACT_IC[a.source] || 'check', 16)}</span>
          <div class="grow"><b>${esc(L(a.label_th, a.label_en || a.label_th))}</b>${a.n > 1 ? ` <span class="tag">×${a.n}</span>` : ''}${a.points ? ` <span class="tag ${a.points > 0 ? 'accent' : 'warn'}">${a.points > 0 ? '+' : ''}${a.points} ${L('แต้ม', 'pts')}</span>` : ''}
            <br><small class="muted">${ago(a.at)}${who}</small></div></div>`;
      }).join('')
      + (act.more ? `<p class="t-center"><button class="btn sm" data-actmore>${L('โหลดเพิ่ม', 'Load more')}</button></p>` : '');
  };
  const paint = () => {
    if (tab === 'mine') return paintMine();
    const unread = items.filter((n) => !n.read).length;
    $('#nU', view).textContent = unread ? unread : '';
    const kinds = [...new Set(items.map((n) => n.kind))];
    $('#kinds', view).innerHTML = kinds.length > 1 ? [`<button class="chip ${kind ? '' : 'on'}" data-k="">${L('ทุกประเภท', 'All types')}</button>`]
      .concat(kinds.map((k) => `<button class="chip ${kind === k ? 'on' : ''}" data-k="${k}">${icon(KIND_IC[k] || 'bell', 13)} ${esc(KIND_NAME()[k] || k)}</button>`)).join('') : '';
    const rows = items.filter((n) => (tab === 'all' || !n.read) && (!kind || n.kind === kind));
    if (!rows.length) {
      $('#list', view).innerHTML = empty(tab === 'unread' ? L('อ่านครบหมดแล้ว 🎉', 'You are all caught up 🎉') : L('ไม่มีแจ้งเตือน', 'No notifications'), 'bell')
        + (tab === 'unread' && items.length ? `<p class="t-center"><button class="btn sm" data-t="all">${L('ดูทั้งหมด', 'See all')}</button></p>` : '');
      return;
    }
    // รวมรายการซ้ำ (ประเภท+หัวข้อเดียวกัน ในกลุ่มวันเดียวกัน) เป็นแถวเดียว ×N
    const groups = [];
    for (const n of rows) {
      const g = dayGroup(n.created_at);
      let G = groups.at(-1); if (!G || G.g !== g) groups.push(G = { g, rows: [] });
      const dup = G.rows.find((x) => x.kind === n.kind && pick(x, 'title') === pick(n, 'title'));
      if (dup) { dup.ids.push(n.id); dup.unread += n.read ? 0 : 1; } else G.rows.push({ ...n, ids: [n.id], unread: n.read ? 0 : 1 });
    }
    $('#list', view).innerHTML = groups.map((G) => `<p class="inbox-day">${esc(G.g)}</p>` + G.rows.map((n) => `<div class="list-item ${n.unread ? 'unread' : ''}" data-n="${n.id}" style="cursor:pointer">
        <span class="av brand-ic" style="--s:40px">${icon(KIND_IC[n.kind] || 'bell', 20)}</span>
        <div class="grow"><b>${esc(pick(n, 'title'))}</b>${n.ids.length > 1 ? ` <span class="tag">×${n.ids.length}</span>` : ''}${n.body ? `<br><span class="small">${esc(pick(n, 'body'))}</span>` : ''}<br><small class="muted">${ago(n.created_at)} · ${esc(KIND_NAME()[n.kind] || '')}</small></div>
        ${n.unread ? '<span class="pdot online" title="new"></span>' : ''}</div>`).join('')).join('');
  };
  const load = async () => {
    const r = await rpc('notifications', { p_limit: 200 });
    if (!report(r) || !view.isConnected) return;
    items = r.data.items;
    if (tab === 'unread' && !items.some((n) => !n.read) && items.length) tab = 'all', $$('#tabs button', view).forEach((b) => b.classList.toggle('on', b.dataset.t === 'all'));
    paint();
  };
  const prefs = () => {
    const mute = new Set(S.prefs.notify_mute || []);
    modal({ title: L('ตั้งค่าการแจ้งเตือน', 'Notification settings'),
      body: `<p class="muted small">${L('เลือกประเภทที่อยากรับ · ประกาศจากบริษัทและระบบรับเสมอ', 'Choose what to receive · company and system notices are always on')}</p>
        ${MUTABLE.map((k) => `<div class="set-row"><span class="av brand-ic" style="--s:34px">${icon(KIND_IC[k], 16)}</span><span class="grow"><b>${esc(KIND_NAME()[k])}</b></span>
          <label class="switch"><input type="checkbox" data-mk="${k}" ${mute.has(k) ? '' : 'checked'} aria-label="${esc(KIND_NAME()[k])}"><span></span></label></div>`).join('')}`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
        const next = [...m.querySelectorAll('[data-mk]')].filter((i) => !i.checked).map((i) => i.dataset.mk);
        if (!report(await savePrefs({ notify_mute: next }), L('บันทึกแล้ว', 'Saved'))) return false;
        load(); return true;
      } }] });
  };

  view.addEventListener('click', async (e) => {
    if (e.target.closest('#prefs')) return prefs();
    if (e.target.closest('#all')) {
      if (report(await rpc('notification_read', { p_id: null }), L('อ่านทั้งหมดแล้ว', 'All marked read'))) { S.badges.notifications = 0; emit('badges'); load(); }
      return;
    }
    if (e.target.closest('[data-actmore]')) return paintMine(true);
    const t = e.target.closest('[data-t]');
    if (t) { tab = t.dataset.t; $$('#tabs button', view).forEach((b) => b.classList.toggle('on', b.dataset.t === tab)); return paint(); }
    const k = e.target.closest('[data-k]'); if (k) { kind = k.dataset.k; return paint(); }
    const row = e.target.closest('[data-n]'); if (!row) return;
    const n = items.find((x) => x.id === Number(row.dataset.n));
    const same = items.filter((x) => !x.read && x.kind === n.kind && pick(x, 'title') === pick(n, 'title') && dayGroup(x.created_at) === dayGroup(n.created_at));
    if (same.length) {
      await Promise.all(same.map((x) => rpc('notification_read', { p_id: x.id })));
      same.forEach((x) => (x.read = true));
      S.badges.notifications = Math.max(0, (S.badges.notifications || 0) - same.length); emit('badges');
    }
    if (n.ref_type === 'suggestion_admin') { location.href = 'admin.html#/suggestions'; return; }
    if (n.ref_type === 'wheel_admin') { location.href = 'admin.html#/games'; return; }
    if (n.ref_type === 'submission_admin') { location.href = 'admin.html#/submissions'; return; }
    if (n.ref_type === 'redemption_admin') { location.href = 'admin.html#/redemptions'; return; }
    if (n.ref_type === 'reward_admin') { location.href = 'admin.html#/rewards'; return; }
    if (n.ref_type === 'training_admin') { location.href = 'admin.html#/trainings'; return; }
    if (n.ref_type === 'coop_admin') { location.href = 'admin.html#/coop'; return; }
    if (n.ref_type === 'routine_birthday') {
      const emp = n.ref_id && String(n.ref_id).includes(':') ? String(n.ref_id).split(':').slice(1).join(':') : '';
      go(emp ? 'people/' + encodeURIComponent(emp) : 'people');
      return;
    }
    if (n.ref_type === 'chat_fire' && n.ref_id) { go('chat/' + encodeURIComponent(n.ref_id)); return; }
    if ((n.ref_type === 'news' || n.ref_type === 'post') && n.ref_id) { go('news/' + encodeURIComponent(n.ref_id)); return; }
    if (n.ref_type === 'profile' && n.ref_id) { go('people/' + encodeURIComponent(n.ref_id)); return; }
    if (n.ref_type === 'game_invite' && n.ref_id) {
      const r = await rpc('game_invite_respond', { p_invite_id: Number(n.ref_id), p_accept: true });
      if (!report(r)) { paint(); return; }
      if (r.data?.route) { go(r.data.route); return; }
      paint(); return;
    }
    if (['uno', 'labmystery', 'golf', 'carrot'].includes(n.ref_type)) {
      go(n.ref_id && /^\d+$/.test(String(n.ref_id)) ? `${n.ref_type}/${n.ref_id}` : n.ref_type);
      return;
    }
    if (n.ref_type === 'buddy') { paint(); toggleBuddy(); return; }
    if (n.ref_type === 'qr' && n.ref_id) { go('qr/' + encodeURIComponent(n.ref_id)); return; }
    if (TARGET[n.ref_type]) go(TARGET[n.ref_type]); else paint();
  });
  load();
}
