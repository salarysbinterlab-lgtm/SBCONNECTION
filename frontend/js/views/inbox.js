// js/views/inbox.js — แจ้งเตือน: อ่านทีละรายการ / อ่านทั้งหมด · กดแล้วไปหน้าที่เกี่ยวข้อง
import { rpc } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { L, esc, icon, ago, pick, report, empty, $ } from '../core/ui.js';
import { go } from '../core/router.js';

const KIND_IC = { mission: 'target', redeem: 'gift', admin: 'bell', news: 'news', system: 'info', medal: 'trophy', kudos: 'heart' };
const TARGET = { mission: 'missions', redemption: 'rewards/mine', news: 'news', medal: 'medals', profile: 'people' };

export default async function inbox(view) {
  view.innerHTML = `<div class="page" style="max-width:820px">
    <div class="page-head"><h2>${icon('bell', 26)} ${L('แจ้งเตือน', 'Notifications')}</h2><img class="head-art" src="img/ui/deco-badge.webp" alt="" aria-hidden="true" loading="lazy"><span class="spacer"></span>
      <button class="btn sm" id="all">${icon('check', 16)} ${L('อ่านทั้งหมด', 'Mark all read')}</button></div>
    <div class="card pad" id="list"><div class="skel"></div></div></div>`;
  let items = [];
  const load = async () => {
    const r = await rpc('notifications', { p_limit: 100 });
    if (!report(r) || !view.isConnected) return;
    items = r.data.items;
    $('#list', view).innerHTML = items.length ? items.map((n) => `<div class="list-item ${n.read ? '' : 'unread'}" data-n="${n.id}" style="cursor:pointer">
        <span class="av brand-ic" style="--s:40px">${icon(KIND_IC[n.kind] || 'bell', 20)}</span>
        <div class="grow"><b>${esc(pick(n, 'title'))}</b>${n.body ? `<br><span class="small">${esc(pick(n, 'body'))}</span>` : ''}<br><small class="muted">${ago(n.created_at)}</small></div>
        ${n.read ? '' : '<span class="pdot online" title="new"></span>'}</div>`).join('')
      : empty(L('ไม่มีแจ้งเตือน', 'You are all caught up'), 'bell');
  };
  view.addEventListener('click', async (e) => {
    if (e.target.closest('#all')) {
      if (report(await rpc('notification_read', { p_id: null }), L('อ่านทั้งหมดแล้ว', 'All marked read'))) { S.badges.notifications = 0; emit('badges'); load(); }
      return;
    }
    const row = e.target.closest('[data-n]'); if (!row) return;
    const n = items.find((x) => x.id === Number(row.dataset.n));
    if (!n.read) { await rpc('notification_read', { p_id: n.id }); S.badges.notifications = Math.max(0, S.badges.notifications - 1); emit('badges'); }
    if (TARGET[n.ref_type]) go(n.ref_type === 'news' ? 'news/' + n.ref_id : n.ref_type === 'profile' ? 'people/' + encodeURIComponent(n.ref_id) : TARGET[n.ref_type]); else load();
  });
  load();
}
