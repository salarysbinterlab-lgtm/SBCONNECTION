// js/app.js — แอปพนักงาน: เข้าสู่ระบบ → โครงหน้าจอ (แถบบน, แถบไอคอนซ้าย, มือถือ) → เส้นทางแต่ละหน้า
import { CONFIG } from './core/config.js';
import { watchUpdates } from './core/update.js';
import { rpc } from './core/api.js';
import { S, loadMe, loadPrefsFromServer, startPing, signOutLocal, onChange, isAdmin, savePrefs } from './core/state.js';
import { applyTheme } from './core/theme.js';
import { L, esc, icon, navIc, avatar, $, $$, comingSoon, setLang, lang, toast, presenceText, modal } from './core/ui.js';
import { route, startRouter, go, afterRender, render } from './core/router.js';
import { renderLogin, renderSetPassword } from './views/login.js';
import { setCommunity, hasCommunity, openCommunity } from './core/links.js';
import { initCmdK, openCmdK } from './core/cmdk.js';
import { toggleBuddy } from './core/buddy.js';
import { startGameInvitePoll, stopGameInvitePoll } from './core/gameinvite.js';

const root = document.getElementById('root');
applyTheme();
setLang(S.prefs.lang || lang());

// ── เมนู (ตัวที่ยังไม่มีระบบ = soon → แสดงไว้ กดแล้วบอก "เร็วๆ นี้") ────────────────
export const MENUS = () => [
  { id: 'explore', th: 'สำรวจ', en: 'Explore', items: [
    { to: 'home', ic: 'home', th: 'หน้าแรก', en: 'Home', sub: L('ฟีดและสปอตไลต์', 'Feed and spotlight') },
    { to: 'news', ic: 'news', th: 'ข่าวสาร', en: 'News', sub: L('ประกาศ อ่านข่าว รับแต้ม', 'Announcements, read and earn') },
    { to: 'missions', ic: 'target', th: 'ภารกิจ', en: 'Missions', sub: L('ทำภารกิจ สะสมแต้ม', 'Complete and earn') },
    { to: 'polls', ic: 'grid', th: 'โพลและแบบสำรวจ', en: 'Polls & surveys', sub: L('ร่วมโหวต บอกความเห็น', 'Vote and share your view') },
    { to: 'calendar', ic: 'calendar', th: 'ปฏิทิน / วันหยุด', en: 'Calendar / holidays', sub: L('วันหยุดและนัดหมาย', 'Holidays and events') },
    { to: 'mbti', ic: 'sparkle', th: 'บุคลิกภาพ SB MBTI', en: 'SB MBTI Card', sub: L('แบบทดสอบ 32 ไทป์ + การ์ดมาสคอต 3D', '32-type test + 3D Mascot Card') },
  ] },
  { id: 'rewards', th: 'แต้มและรางวัล', en: 'Points & rewards', items: [
    { to: 'rewards', ic: 'gift', th: 'ของรางวัล', en: 'Rewards', sub: L('แลกแต้มเป็นของรางวัล', 'Redeem your points') },
    { to: 'season', ic: 'trophy', th: 'SB Season Pass & Wrapped', en: 'SB Season Pass & Wrapped', sub: L('เก็บเวล 1–100 ปลดล็อกของแต่ง + สรุปรายเดือน', 'Lv.1–100 rewards + monthly recap') },
    { to: 'ranking', ic: 'trophy', th: 'อันดับ', en: 'Ranking', sub: L('ใครแต้มสูงสุด', 'Top point earners') },
    { to: 'medals', ic: 'trophy', th: 'เหรียญของฉัน', en: 'My medals', sub: L('สะสมเหรียญ ปลดล็อกระดับ', 'Collect and level up') },
    { to: 'history', ic: 'history', th: 'ประวัติแต้ม', en: 'Points history', sub: L('ได้-ใช้แต้มจากอะไร', 'Where points came and went') },
    { to: 'games', ic: 'star', th: 'เกม', en: 'Games', sub: L('วงล้อเสี่ยงโชค · ควิซรายวัน', 'Lucky wheel · daily quiz') },
    { to: 'myroom', ic: 'home', th: 'บ้านของฉัน (My Room)', en: 'My Room 4D/5D', sub: L('ตกแต่งบ้าน 360° · เยี่ยมบ้านเพื่อน', 'Cozy 360° house · visit friends') },
  ] },
  { id: 'people', th: 'คนและทีม', en: 'People', items: [
    { to: 'team', ic: 'users', th: 'ทีมของฉัน', en: 'My team', sub: L('คนในแผนก สถิติทีม', 'Your department and team stats') },
    { to: 'directory', ic: 'users', th: 'สมุดรายชื่อ / ผังองค์กร', en: 'Directory / org chart', sub: L('หาเพื่อนร่วมงานทั้งบริษัท', 'Find anyone in the company') },
    { to: 'chat', ic: 'chat', th: 'แชท', en: 'Chat', sub: L('คุยกับทีมและเพื่อนร่วมงาน', 'Talk to your team') },
    { to: 'inbox', ic: 'bell', th: 'แจ้งเตือน', en: 'Notifications' },
    { to: 'onboarding', ic: 'rocket', th: 'เริ่มงานกับเรา', en: 'Getting started', sub: L('เช็กลิสต์พนักงานใหม่', 'New-joiner checklist') },
  ] },
  { id: 'services', th: 'บริการ', en: 'Services', items: [
    { to: 'docs', ic: 'archive', th: 'เอกสารบริษัท', en: 'Company documents', sub: L('ระเบียบ แบบฟอร์ม คู่มือ', 'Policies, forms, manuals') },
    { to: 'hr', ic: 'shield', th: 'สิทธิ์วันลาและสวัสดิการ', en: 'Leave & benefits', sub: L('สิทธิ์ของฉัน · ขอหนังสือรับรอง', 'My entitlements · letters') },
    { to: 'training', ic: 'book', th: 'อบรมและใบเซอร์', en: 'Training & certificates', sub: L('เรียนออนไลน์ แนบใบเซอร์ ได้เหรียญ', 'Learn, attach, earn medals') },
    { to: 'suggest', ic: 'sparkle', th: 'กล่องข้อเสนอแนะ', en: 'Suggestion box', sub: L('ส่งได้แบบไม่ระบุตัวตน', 'Anonymous if you like') },
    { ext: 'servicesit', ic: 'shield', th: 'แจ้งปัญหา IT', en: 'IT service desk' },
  ] },
];
const RAIL = [
  ['home', 'home', 'หน้าแรก', 'Home'], ['news', 'news', 'ข่าวสาร', 'News'], ['missions', 'target', 'ภารกิจ', 'Missions'],
  ['rewards', 'gift', 'ของรางวัล', 'Rewards'], ['ranking', 'trophy', 'อันดับ', 'Ranking'], '-',
  ['team', 'users', 'ทีมของฉัน', 'My team'], ['chat', 'chat', 'แชท', 'Chat'], ['inbox', 'bell', 'แจ้งเตือน', 'Notifications'], '-',
  ['history', 'history', 'ประวัติแต้ม', 'Points history'], ['calendar', 'calendar', 'ปฏิทิน', 'Calendar'],
];
let servicesItUrl = '';
let wired = false;

route('home', () => import('./views/home.js'));
route('news', () => import('./views/news.js'));
route('missions', () => import('./views/missions.js'));
route('rewards', () => import('./views/rewards.js'));
route('season', () => import('./views/season.js'));
route('ranking', () => import('./views/ranking.js'));
route('games', () => import('./views/games.js'));
route('myroom', () => import('./views/myroom.js'));
route('company', () => import('./views/company.js'));     // 🏢 บริษัท SB แมพโรงงาน (#0296 · M2)          // 🏡 SB My Room 4D/5D 360° (#0256)
route('labmystery', () => import('./views/labmystery.js'));
route('uno', () => import('./views/uno.js'));           // 🃏 SB UNO 3D/4D (#0211)
route('carrot', () => import('./views/carrot.js'));   // มินิเกมกระต่ายปาแครอท (#0102)
route('golf', () => import('./views/golf.js'));       // มินิกอล์ฟ SB (#0130 เฟส G3)
route('bunny', () => import('./views/bunny.js'));   // ลิงก์เก่า → แชท (น้องย้ายไปอยู่ในแชทแต่ละคู่ รอบ 7)
route('team', () => import('./views/team.js'));
route('chat', () => import('./views/chat.js'));
route('inbox', () => import('./views/inbox.js'));
route('history', () => import('./views/history.js'));
route('calendar', () => import('./views/calendar.js'));
route('qr', () => Promise.resolve({ default: async (v, code) => { const { openQrScanner } = await import('./core/qrscan.js'); go('home'); openQrScanner(code ? decodeURIComponent(code) : ''); } }));
route('settings', () => import('./views/settings.js'));
route('more', () => import('./views/more.js'));
route('people', () => import('./views/profile.js'));
route('medals', () => import('./views/medals.js'));
route('polls', () => import('./views/polls.js'));
route('docs', () => import('./views/docs.js'));
route('directory', () => import('./views/directory.js'));
route('suggest', () => import('./views/suggest.js'));
route('hr', () => import('./views/hr.js'));
route('training', () => import('./views/training.js'));
route('onboarding', () => import('./views/onboarding.js'));
route('mbti', () => import('./views/mbti.js'));           // 🧠 SB MBTI 32-Type Personality Card (#0219)

// ── เริ่ม ─────────────────────────────────────────────────────────────────────
// บัญชีแอดมิน (admin / admin_it / dev) → หลังเข้าสู่ระบบไปหน้าแอดมินเลย · พนักงานทั่วไป (รหัสพนักงาน) และหัวหน้า/HR/ผู้บริหาร อยู่หน้าแอปตามเดิม
const ADMIN_ROLES = ['admin', 'admin_it', 'dev'];
// #0128: หน้าเข้าสู่ระบบเหลือหน้าต่างเดียว · บัญชีแอดมินไปหน้าแอดมินเสมอ ไม่มีฝั่งโปรไฟล์ให้แอดมิน
// manager / exec มี admin.view เหมือนกัน แต่ไม่ได้อยู่ใน ADMIN_ROLES → ยังอยู่ฝั่งโปรไฟล์และมีลิงก์เข้าหน้าแอดมินตามเดิม
// ใช้ role อย่างเดียวในการตัดสินว่าไปฝั่งไหน ไม่พึ่ง perms: บัญชีที่รหัสผ่านยังเป็นรหัสชั่วคราวจะยังไม่มี perms
// (ตั้งรหัสใหม่เสร็จแล้ว boot() รอบถัดไปจะพาไปหน้าแอดมินเอง) · สิทธิ์จริงยังถูกตรวจที่ฐานข้อมูลทุกครั้งอยู่แล้ว
const toAdmin = () => ADMIN_ROLES.includes(S.me?.role);
async function boot(fromLogin = false) {
  const st = await loadMe();
  if (st === 'login') return renderLogin(root, afterLogin);
  if (st === 'offline') {
    root.innerHTML = `<div class="page"><div class="card pad" style="max-width:480px;margin:10vh auto;text-align:center">${icon('refresh', 36)}
      <h3>${L('เชื่อมต่อไม่ได้', 'Cannot connect')}</h3><p class="muted">${L('ตรวจอินเทอร์เน็ตแล้วลองใหม่', 'Check your connection and try again')}</p>
      <button class="btn primary" id="retry">${L('ลองใหม่', 'Retry')}</button></div></div>`;
    $('#retry').onclick = boot;
    return;
  }
  if (st === 'must_change') return renderSetPassword(root, () => boot(fromLogin), logout);
  if (toAdmin()) { location.replace('admin.html#/dashboard'); return; }   // #0128 ไม่ว่าจะเพิ่งล็อกอินหรือเปิดหน้านี้ค้างไว้
  await mountShell();
}
async function afterLogin(d) {
  S.me = d.user;
  if (d.must_change) { S.mustChange = true; return renderSetPassword(root, () => boot(true), logout); }
  boot(true);
}

export async function logout(everywhere = false) {
  stopGameInvitePoll();
  if (everywhere) await rpc('auth_logout_all'); else await rpc('auth_logout');
  signOutLocal();
  location.hash = '';
  renderLogin(root, afterLogin);
}

// ── โครงหน้าจอ ────────────────────────────────────────────────────────────────
async function mountShell() {
  const me = S.me;
  const extra = await loadPrefsFromServer();
  servicesItUrl = (extra.ok && typeof extra.data.servicesit_url === 'string') ? extra.data.servicesit_url : '';
  setCommunity(extra.ok ? extra.data.community : []);   // #0129 เมนูชุมชน
  const nm = me.nick_th || me.first_th || me.name;
  root.innerHTML = `
  <header class="topbar">
    <button class="icon-btn" id="burger" aria-label="${L('เมนูทั้งหมด', 'All menus')}" aria-controls="drawer" aria-expanded="false">${icon('menu', 22)}</button>
    <a class="brand" href="#/home"><span class="logo"><img src="img/brand/sb-icon-en.png" alt=""></span><span>${esc(CONFIG.appName)}<small>by SB Interlab</small></span></a>
    <nav class="nav">${MENUS().map((m) => `<div class="nav-item" data-menu="${m.id}"><button>${L(m.th, m.en)} ${icon('down', 14)}</button>
      <div class="dropdown">${m.items.map(menuLink).join('')}</div></div>`).join('')}</nav>
    <div class="top-search"><span>${icon('search', 18)}</span><input id="q" placeholder="${L('ค้นหาเพื่อนร่วมงาน…', 'Search people…')}" autocomplete="off"><button type="button" class="cmdk-trigger" id="cmdkBtn" title="${L('ค้นหาด่วนทั้งแอป (Ctrl+K)', 'Quick command (Ctrl+K)')}">⌘K</button><div class="search-pop" id="qpop"></div></div>
    <div class="top-actions">
      <button type="button" class="btn sm topbar-buddy" id="buddyBtn" title="${L('คุยกับน้อง SB Buddy (AI ผู้ช่วย)', 'Chat with SB Buddy AI')}"><img class="buddy-ic" src="img/ui/sb-buddy-cool.jpg" alt=""><span>SB Buddy</span></button>
      <a class="icon-btn" href="#/chat" title="${L('แชท', 'Chat')}">${icon('chat', 21)}<span class="badge hide" data-badge="chat"></span></a>
      <a class="icon-btn" href="#/inbox" title="${L('แจ้งเตือน', 'Notifications')}">${icon('bell', 21)}<span class="badge hide" data-badge="notifications"></span></a>
      <div class="menu-wrap" id="meMenu"><button class="me-btn" aria-label="account">${avatar(me.avatar, me.name, 36)}</button>
        <div class="dropdown" style="min-width:250px">
          <div class="row" style="padding:10px 12px">${avatar(me.avatar, me.name, 40)}<div class="grow"><b class="ellipsis" style="display:block">${esc(me.name)}</b><small class="muted">${esc(me.emp_id)}</small></div></div>
          <a class="dd-link" href="#/settings">${icon('cog')} ${L('ตั้งค่า', 'Settings')}</a>
          <button class="dd-link" data-act="theme">${icon(S.prefs.theme === 'dark' ? 'sun' : 'moon')} ${S.prefs.theme === 'dark' ? L('โหมดสว่าง', 'Light mode') : L('โหมดมืด', 'Dark mode')}</button>
          <button class="dd-link" data-act="lang">${icon('link')} ${lang() === 'th' ? 'English' : 'ภาษาไทย'}</button>
          ${isAdmin() && !toAdmin() ? `<a class="dd-link" href="admin.html">${icon('shield')} ${L('ระบบแอดมิน', 'Admin console')}</a>` : ''}
          <button class="dd-link" data-act="logout">${icon('logout')} ${L('ออกจากระบบ', 'Sign out')}</button>
        </div></div>
    </div>
  </header>

  <div class="drawer-bg" id="drawerBg" data-drawer-close></div>
  <aside class="drawer" id="drawer" aria-label="${L('เมนูทั้งหมด', 'All menus')}" aria-hidden="true" inert>
    <div class="drawer-head">
      <button class="icon-btn drawer-x" data-drawer-close aria-label="${L('ปิดเมนู', 'Close menu')}">${icon('x', 20)}</button>
      <a class="drawer-me" href="#/people/${encodeURIComponent(me.emp_id)}">${avatar(me.avatar, me.name, 52)}
        <span><b class="ellipsis">${esc(me.name)}</b><small>${esc(me.emp_id)}${me.dept_th ? ' · ' + esc(L(me.dept_th, me.dept_en || me.dept_th)) : ''}</small></span></a>
    </div>
    <nav class="drawer-nav">
      <a class="dd-link" href="#/home">${navIc('home', 'home', 20, 32)}<span>${L('หน้าแรก', 'Home')}</span></a>
      ${MENUS().map((m) => `<p class="drawer-sec">${L(m.th, m.en)}</p>${m.items.map(menuLink).join('')}`).join('')}
      <p class="drawer-sec">${L('บัญชี', 'Account')}</p>
      ${hasCommunity() ? `<button class="dd-link" data-act="community">${icon('share')}<span>${L('ชุมชนของเรา', 'Our community')}</span></button>` : ''}
      <a class="dd-link" href="#/settings">${icon('cog')}<span>${L('ตั้งค่า', 'Settings')}</span></a>
      <button class="dd-link" data-act="theme">${icon(S.prefs.theme === 'dark' ? 'sun' : 'moon')}<span>${S.prefs.theme === 'dark' ? L('โหมดสว่าง', 'Light mode') : L('โหมดมืด', 'Dark mode')}</span></button>
      <button class="dd-link" data-act="lang">${icon('link')}<span>${lang() === 'th' ? 'English' : 'ภาษาไทย'}</span></button>
      ${isAdmin() && !toAdmin() ? `<a class="dd-link" href="admin.html">${icon('shield')}<span>${L('ระบบแอดมิน', 'Admin console')}</span></a>` : ''}
      <button class="dd-link" data-act="logout">${icon('logout')}<span>${L('ออกจากระบบ', 'Sign out')}</span></button>
    </nav>
  </aside>

  <header class="m-head">
    <a href="#/settings" class="me-btn">${avatar(me.avatar, me.name, 38)}</a>
    <div class="title"><span class="logo"><img src="img/brand/sb-icon-en.png" alt=""></span>${esc(CONFIG.appName)}</div>
    <button class="round" id="mPlus" aria-label="${L('สร้าง', 'Create')}">${icon('plus', 22)}</button>
    <button type="button" class="round buddy-m-btn" id="mBuddy" aria-label="SB Buddy" title="SB Buddy"><img class="buddy-ic-m" src="img/ui/sb-buddy-cool.jpg" alt=""></button>
    <button type="button" class="round" id="mSearch" aria-label="${L('ค้นหาด่วน', 'Quick search')}">${icon('search', 20)}</button>
  </header>
  <div class="m-tabs" id="mTabs"><button data-tab="feed" class="on">${L('ฟีด', 'Feed')}</button><button data-tab="spot">${L('สปอตไลต์', 'Spotlight')}</button></div>

  <div class="layout">
    <aside class="rail">
      ${RAIL.map((r) => r === '-' ? '<span class="sep"></span>' : `<a href="#/${r[0]}" data-r="${r[0]}">${navIc(r[0], r[1], 21, 36)}<span class="tip">${L(r[2], r[3])}</span>${r[0] === 'chat' || r[0] === 'inbox' ? `<span class="badge hide" data-badge="${r[0] === 'chat' ? 'chat' : 'notifications'}"></span>` : ''}</a>`).join('')}
      ${hasCommunity() ? `<button type="button" class="cm-open" data-act="community" aria-label="${L('ชุมชนของเรา', 'Our community')}">${icon('share', 21)}<span class="tip">${L('ชุมชนของเรา', 'Our community')}</span></button>` : ''}
      <a class="bottom" href="#/settings" data-r="settings">${icon('cog', 21)}<span class="tip">${L('ตั้งค่า', 'Settings')}</span></a>
      ${isAdmin() && !toAdmin() ? `<a href="admin.html">${icon('shield', 21)}<span class="tip">${L('แอดมิน', 'Admin')}</span></a>` : ''}
    </aside>
    <main id="view"></main>
  </div>

  <nav class="bottom-nav nb" aria-label="${L('เมนูหลัก', 'Main menu')}"><span class="nb-beam" aria-hidden="true"></span>
    <a href="#/home" data-b="home" data-i="0">${icon('home', 23)}<span>${L('หน้าแรก', 'Home')}</span></a>
    <a href="#/chat" data-b="chat" data-i="1">${icon('chat', 23)}<span>${L('แชท', 'Chat')}</span><span class="badge hide" data-badge="chat"></span></a>
    <button type="button" class="nb-plus" id="nbPlus" aria-label="${L('สร้าง', 'Create')}">${icon('plus', 24)}</button>
    <a href="#/inbox" data-b="inbox" data-i="3">${icon('bell', 23)}<span>${L('แจ้งเตือน', 'Inbox')}</span><span class="badge hide" data-badge="notifications"></span></a>
    <a href="#/more" data-b="more" data-i="4">${icon('menu', 23)}<span>${L('เพิ่มเติม', 'More')}</span></a>
  </nav>`;

  if (!wired) { wired = true; wireShell(); initCmdK(); onChange((w) => { if (w === 'badges') { paintBadges(); cgInvitePopup(); cgGo(); } }); afterRender(markActive); }
  else { $('#mPlus').onclick = quickActions; $('#nbPlus').onclick = quickActions; wireLocal(); }
  $('#cmdkBtn').onclick = openCmdK;
  $('#mSearch').onclick = openCmdK;
  $('#buddyBtn').onclick = toggleBuddy;
  $('#mBuddy').onclick = toggleBuddy;
  paintBadges();
  startPing(() => { toast(L('หมดเวลาการใช้งาน กรุณาเข้าสู่ระบบใหม่', 'Session ended, please sign in again'), 'info'); logout(); });
  startGameInvitePoll();
  startRouter();
  import('./core/medal.js').then((m) => m.visitOnce()).catch(() => {});
  loadFestival();
  document.title = `${CONFIG.appName} · ${nm}`;
}

function menuLink(i) {
  const label = L(i.th, i.en);
  if (i.soon) return `<button class="dd-link" data-soon="${esc(label)}">${icon(i.ic)}<span>${esc(label)}</span><span class="soon">${L('เร็วๆ นี้', 'Soon')}</span></button>`;
  if (i.ext) return `<button class="dd-link" data-ext="${i.ext}">${icon(i.ic)}<span>${esc(label)}</span></button>`;
  return `<a class="dd-link" href="#/${i.to}">${navIc(i.to, i.ic, 20, 32)}<span>${esc(label)}${i.sub ? `<small>${esc(i.sub)}</small>` : ''}</span></a>`;
}

// เปิดระบบภายนอก (ServicesIT) ใน "แท็บเดิม" ตั้งใจให้ประวัติเบราว์เซอร์เป็นเส้นเดียว
// → ผู้ใช้กดย้อนกลับจนสุดของระบบนั้น จะกลับเข้า SB CARE หน้าเดิมเอง (ไม่ต้องสลับแท็บ)
// แนบ "ตั๋ว" ที่เซ็นลายเซ็นไว้ไปด้วย (อายุ 2 นาที ใช้ครั้งเดียว) ServicesIT ตรวจแล้วให้
// พนักงานทั่วไปเข้าได้เลยไม่ต้องกรอกรหัสซ้ำ · ส่งทาง # เพราะไม่ติดไปกับ referer และไม่ขึ้น log ของเซิร์ฟเวอร์
export async function openExternal(kind) {
  if (kind !== 'servicesit' || !servicesItUrl) return comingSoon(L('แจ้งปัญหา IT', 'IT service desk'));
  let url = servicesItUrl;
  try {
    const r = await rpc('servicesit_ticket');
    if (r && r.ok && r.data && r.data.ticket) url += (url.includes('#') ? '&' : '#') + 'sso=' + encodeURIComponent(r.data.ticket);
  } catch (e) { /* ขอตั๋วไม่ได้ (ยังไม่ตั้งกุญแจ/เน็ตสะดุด) → เข้าเว็บแล้วล็อกอินเองตามปกติ */ }
  location.assign(url);
}

// เมนูสไลด์ (ปุ่ม 3 ขีด) — ซ้อนทับหน้า ไม่ไปบีบโครงหน้า
function drawer(open) {
  const d = $('#drawer'); if (!d) return;
  if (d.classList.contains('open') === open) return;
  d.classList.toggle('open', open);
  $('#drawerBg')?.classList.toggle('show', open);
  d.setAttribute('aria-hidden', String(!open));
  d.toggleAttribute('inert', !open);
  $('#burger')?.setAttribute('aria-expanded', String(open));
  document.documentElement.classList.toggle('no-scroll', open);
  if (open) setTimeout(() => d.querySelector('.drawer-x')?.focus(), 50);
}

function wireShell() {
  const closeAll = () => { $$('.nav-item.open, .menu-wrap.open').forEach((x) => x.classList.remove('open')); drawer(false); };
  document.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.closest('#burger')) { const open = !$('#drawer')?.classList.contains('open'); closeAll(); return drawer(open); }
    if (t.closest('[data-drawer-close]')) return drawer(false);
    const navBtn = t.closest('.nav-item > button');
    if (navBtn) { const it = navBtn.parentElement; const was = it.classList.contains('open'); closeAll(); it.classList.toggle('open', !was); return; }
    if (t.closest('#meMenu .me-btn')) { const w = $('#meMenu'); const was = w.classList.contains('open'); closeAll(); w.classList.toggle('open', !was); return; }
    const soon = t.closest('[data-soon]'); if (soon) { closeAll(); return comingSoon(soon.dataset.soon); }
    const per = t.closest('[data-person]'); if (per && !t.closest('#qpop')) { closeAll(); e.preventDefault(); return go('people/' + encodeURIComponent(per.dataset.person)); }
    const ext = t.closest('[data-ext]'); if (ext) { closeAll(); return openExternal(ext.dataset.ext); }
    const act = t.closest('[data-act]');
    if (act) {
      closeAll();
      if (act.dataset.act === 'community') return openCommunity();
      if (act.dataset.act === 'logout') return logout();
      if (act.dataset.act === 'theme') { await savePrefs({ theme: S.prefs.theme === 'dark' ? 'light' : 'dark' }); return mountShell(); }
      if (act.dataset.act === 'lang') { await savePrefs({ lang: lang() === 'th' ? 'en' : 'th' }); return mountShell(); }
    }
    if (!t.closest('.nav-item, .menu-wrap')) closeAll();
    if (!t.closest('.top-search')) $('#qpop')?.classList.remove('show');
    if (t.closest('.dd-link[href], .drawer-me')) closeAll();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#drawer')?.classList.contains('open')) { drawer(false); $('#burger')?.focus(); } });
  wireLocal();
}

// ผูกกับ element ในโครงหน้าจอ (สร้างใหม่ทุกครั้งที่ mountShell)
function wireLocal() {
  $('#mPlus').onclick = quickActions;
  $('#nbPlus').onclick = quickActions;
  $('#mTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]'); if (!b) return;
    $$('#mTabs button').forEach((x) => x.classList.toggle('on', x === b));
    document.querySelector('.home-grid')?.classList.toggle('spot', b.dataset.tab === 'spot');
  });
  // ค้นหาคน
  let tm;
  $('#q').addEventListener('input', (e) => {
    clearTimeout(tm);
    const q = e.target.value.trim();
    const pop = $('#qpop');
    if (!q) { pop.classList.remove('show'); return; }
    tm = setTimeout(async () => {
      const r = await rpc('people_search', { p_q: q, p_limit: 8 });
      const items = r.ok ? r.data.items : [];
      pop.innerHTML = items.length ? items.map((p) => `<button class="dd-link" data-person="${esc(p.emp_id)}">${avatar(p.avatar, p.name, 34, p.presence)}
          <span class="grow"><b>${esc(p.name)}</b>${p.nick_th ? ` (${esc(p.nick_th)})` : ''}<small>${esc(lang() === 'en' && p.dept_en ? p.dept_en : p.dept_th || '')} · ${presenceText(p.presence)}</small></span>${icon('user', 18)}</button>`).join('')
        : `<div class="empty small">${L('ไม่พบ', 'No match')}</div>`;
      pop.classList.add('show');
    }, 250);
  });
  $('#qpop').addEventListener('click', (e) => {
    const b = e.target.closest('[data-person]'); if (!b) return;
    $('#qpop').classList.remove('show'); $('#q').value = '';
    go('people/' + encodeURIComponent(b.dataset.person));
  });
}

async function quickActions() {
  const { modal } = await import('./core/ui.js');
  modal({
    title: L('ทำอะไรดี', 'Quick actions'),
    body: `<div class="stack" style="--gap:8px">
      <button class="dd-link" data-q="checkin">${icon('check')} ${L('เช็คอินวันนี้', 'Check in today')}</button>
      <a class="dd-link" href="#/missions">${icon('target')} ${L('ส่งภารกิจ', 'Submit a mission')}</a>
      <a class="dd-link" href="#/rewards">${icon('gift')} ${L('แลกของรางวัล', 'Redeem a reward')}</a>
      <a class="dd-link" href="#/chat">${icon('chat')} ${L('เริ่มแชท', 'Start a chat')}</a>
      <button class="dd-link" data-q="note">${icon('edit')} ${L('เขียนโน้ต (คิดอะไรอยู่?)', "Write a note (what's on your mind?)")}</button></div>`,
    onOpen: (m, close) => m.addEventListener('click', async (e) => {
      if (e.target.closest('a')) return close();
      if (e.target.closest('[data-q="checkin"]')) { close(); const { doCheckin } = await import('./views/home.js'); doCheckin(); }
      if (e.target.closest('[data-q="note"]')) { close(); const { editNote } = await import('./views/home.js'); editNote(); }
    }),
  });
}

function paintBadges() {
  $$('[data-badge]').forEach((b) => {
    const n = S.badges?.[b.dataset.badge] || 0;
    b.textContent = n > 99 ? '99+' : n;
    b.classList.toggle('hide', !n);
  });
}

function markActive(name) {
  drawer(false);
  $$('.rail a[data-r]').forEach((a) => a.classList.toggle('on', a.dataset.r === name));
  $$('.bottom-nav a').forEach((a) => a.classList.toggle('on', a.dataset.b === name || (a.dataset.b === 'more' && !['home', 'chat', 'inbox'].includes(name))));
  // ลำแสงสปอตไลต์เลื่อนไปปุ่มที่เลือก (#0100)
  const nb = $('.bottom-nav'), on = $('.bottom-nav a.on');
  if (nb && on) { nb.style.setProperty('--i', on.dataset.i); nb.classList.add('lit'); }
  const tabs = $('#mTabs');
  if (tabs) tabs.style.display = name === 'home' ? '' : 'none';
  $$('#mTabs button').forEach((x, i) => x.classList.toggle('on', i === 0));
}

// ให้หน้าอื่นเรียก re-render ได้ (เช่น หลังเปลี่ยนภาษา)
export const rerender = () => render();
export { mountShell };

// ปิดแคช (#0074): ไม่ลงทะเบียน sw.js แล้ว · ถอดตัวที่ค้างในเครื่อง + ลบแคชเก่า
if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
if (self.caches) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k))).catch(() => {});
watchUpdates();
boot();



/** ธีมเทศกาล (พื้นสีอ่อน + เอฟเฟกต์ + ทักทาย) — ปิดได้ในตั้งค่า */
export async function loadFestival() {
  try {
    const [{ applyFestival }, r] = await Promise.all([import('./core/festive.js'), rpc('festival_now')]);
    if (!r.ok) return;
    const me = S.me || {};
    applyFestival(r.data.festival, { enabled: S.prefs.festive !== false, nick: L(me.nick_th || me.first_th || '', me.nick_en || me.first_en || me.nick_th || '') });
  } catch { /* ไม่มีธีมก็ใช้งานได้ปกติ */ }
}

// คนชวน: เพื่อนรับคำท้า (จากแชท) แล้ว → เด้งเข้าเกมจากหน้าไหนก็ได้ (#0117 · ping.cg_go · ครั้งเดียวต่อเกม)
let cgWent = 0;
function cgGo() {
  const g = S.badges?.cg_go;
  if (!g || g === cgWent || location.hash.startsWith('#/carrot/' + g)) return;
  cgWent = g; toast(L('🥕 เพื่อนรับคำท้าแล้ว! เข้าเกม…', '🥕 Challenge accepted! Entering…'), 'ok'); (() => { try { sessionStorage.setItem('cg_from', location.hash); } catch { /* */ } })(); go('carrot/' + g);
}
// คำท้ามินิเกมปาแครอท (#0102) — มาทาง ping (ทุก ~60 วิ) · เด้งครั้งเดียวต่อคำท้า · อยู่หน้าเกมอยู่แล้วไม่ต้องเด้ง (ล็อบบี้โชว์เอง)
let cgShown = 0;
async function cgInvitePopup() {
  const inv = S.badges?.cg_invite;
  if (!inv || inv.id === cgShown || location.hash.startsWith('#/carrot')) return;
  if (inv.room && decodeURIComponent(location.hash).startsWith('#/chat/' + inv.room)) return;   // อยู่ในห้องแชทนั้นอยู่แล้ว (การ์ดมีปุ่มรับ)
  cgShown = inv.id;
  const ok = await modal({ title: L('🥕 มีคนท้าคุณปาแครอท!', '🥕 Carrot toss challenge!'),
    body: `<div class="cg-pop">${avatar(inv.from.avatar, inv.from.name, 56)}<p><b>${esc(inv.from.name)}</b> ${L('ท้าคุณเล่นมินิเกมกระต่ายปาแครอท', 'challenges you to a carrot toss')}</p></div>`,
    actions: [{ label: L('ไม่รับ', 'Decline'), value: 'no' }, { label: L('รับคำท้า', 'Accept'), kind: 'primary', value: 'yes' }] });
  if (!ok) return;
  const r = await rpc('cg_invite_answer', { p_id: inv.id, p_accept: ok === 'yes' });
  if (!r.ok) return toast(r.th || r.code, 'bad');
  if (r.data.accepted) { try { sessionStorage.setItem('cg_from', location.hash); } catch { /* */ } go('carrot/' + r.data.game); }
}
