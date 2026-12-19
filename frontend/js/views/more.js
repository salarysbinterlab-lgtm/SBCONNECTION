// js/views/more.js — เมนู "เพิ่มเติม" บนมือถือ (รวมทุกเมนูจากแถบบนของ desktop)
import { S, isAdmin } from '../core/state.js';
import { L, esc, icon, navIc, avatar, num, comingSoon } from '../core/ui.js';

export default async function more(view) {
  const { MENUS, openExternal, logout } = await import('../app.js');
  const me = S.me;
  view.innerHTML = `<div class="page gc3d-page">
    <a class="card pad row gc3d-cab" href="#/settings/profile" style="color:inherit;margin-bottom:8px">${avatar(me.avatar, me.name, 56)}
      <div class="grow"><b>${esc(me.name)}</b><br><small class="muted">${esc(me.emp_id)} · 🪙 ${num(S.balance)} ${L('แต้ม', 'pts')}</small></div>${icon('right')}</a>
    ${MENUS().map((m) => `<p class="card-title" style="margin:18px 4px 8px">${L(m.th, m.en)}</p><div class="card gc3d-cab" style="padding:6px">
      ${m.items.map((i) => i.soon ? `<button class="dd-link" data-soon="${esc(L(i.th, i.en))}">${icon(i.ic)}<span>${L(i.th, i.en)}</span><span class="soon">${L('เร็วๆ นี้', 'Soon')}</span></button>`
        : i.ext ? `<button class="dd-link" data-ext="${i.ext}">${icon(i.ic)}<span>${L(i.th, i.en)}</span></button>`
        : `<a class="dd-link" href="#/${i.to}">${navIc(i.to, i.ic, 20, 32)}<span>${L(i.th, i.en)}</span></a>`).join('')}</div>`).join('')}
    <p class="card-title" style="margin:18px 4px 8px">${L('บัญชี', 'Account')}</p>
    <div class="card gc3d-cab" style="padding:6px">
      <a class="dd-link" href="#/settings">${icon('cog')}<span>${L('ตั้งค่า', 'Settings')}</span></a>
      <a class="dd-link" href="#/settings/appearance">${icon('palette')}<span>${L('ธีมและสี', 'Theme & colors')}</span></a>
      ${isAdmin() ? `<a class="dd-link" href="admin.html">${icon('shield')}<span>${L('ระบบแอดมิน', 'Admin console')}</span></a>` : ''}
      <button class="dd-link" data-out>${icon('logout')}<span>${L('ออกจากระบบ', 'Sign out')}</span></button></div></div>`;
  view.addEventListener('click', (e) => {
    const s = e.target.closest('[data-soon]'); if (s) return comingSoon(s.dataset.soon);
    const x = e.target.closest('[data-ext]'); if (x) return openExternal(x.dataset.ext);
    if (e.target.closest('[data-out]')) logout();
  });
}
