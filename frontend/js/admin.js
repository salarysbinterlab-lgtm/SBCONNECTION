// js/admin.js — ระบบแอดมิน: โครงเดียวกับแอปพนักงาน แต่เรียบ สะอาด เมนูตามสิทธิ์ (ฐานตรวจซ้ำทุกครั้ง)
import { CONFIG } from './core/config.js';
import { watchUpdates } from './core/update.js';
import { rpc } from './core/api.js';
import { S, loadMe, loadPrefsFromServer, can, signOutLocal, savePrefs } from './core/state.js';
import { applyTheme } from './core/theme.js';
import { L, esc, icon, avatar, $, $$, setLang, lang } from './core/ui.js';
import { route, startRouter, afterRender } from './core/router.js';

applyTheme();
setLang(S.prefs.lang || lang());

export const SECTIONS = () => [
  { h: L('ภาพรวม', 'Overview') },
  { to: 'dashboard', ic: 'grid', t: L('แดชบอร์ด', 'Dashboard'), perm: 'admin.view' },
  { to: 'social', ic: 'sparkle', t: L('Social Engagement & Report', 'Social Engagement & Report'), perm: 'admin.view' },
  { h: L('คน', 'People') },
  { to: 'users', ic: 'users', t: L('พนักงานและบัญชี', 'Employees & accounts'), perm: 'users.view' },
  { to: 'mbti', ic: 'sparkle', t: L('บุคลิกภาพ MBTI', 'MBTI Personality'), perm: 'users.view' },
  { to: 'suggestions', ic: 'sparkle', t: L('กล่องข้อเสนอแนะ', 'Suggestion box'), perm: 'suggestions.manage' },
  { to: 'hr', ic: 'shield', t: L('HR: วันลา สวัสดิการ เริ่มงาน', 'HR: leave, benefits, onboarding'), perm: 'hr.manage' },
  { to: 'trainings', ic: 'book', t: L('อบรมและใบเซอร์', 'Training & certificates'), perm: 'hr.manage' },
  { h: L('เนื้อหา', 'Content') },
  { to: 'homepage', ic: 'layout', t: L('จัดหน้าแรก', 'Home page'), perm: 'home.manage' },
  { to: 'festivals', ic: 'star', t: L('ธีมเทศกาล', 'Festival themes'), perm: 'home.manage' },
  { to: 'games', ic: 'gift', t: L('เกม (วงล้อ/ควิซ)', 'Games (wheel/quiz)'), perm: 'rewards.manage' },
  { to: 'golfbot', ic: 'star', t: L('ซ้อมมินิกอล์ฟ (บอท)', 'Mini golf practice (bot)'), perm: 'rewards.manage' },
  { to: 'fires', ic: 'star', t: L('ไฟแชท', 'Chat fire'), perm: 'rewards.manage' },
  { to: 'posts', ic: 'pin', t: L('โพสหน้าแรก (เพจ)', 'Home Posts'), perm: 'news.manage' },
  { to: 'news', ic: 'news', t: L('ข่าวสาร (NEWS)', 'News'), perm: 'news.manage' },
  { to: 'polls', ic: 'grid', t: L('โพลและแบบสำรวจ', 'Polls & surveys'), perm: 'news.manage' },
  { to: 'documents', ic: 'archive', t: L('เอกสารบริษัท', 'Company documents'), perm: 'news.manage' },
  { to: 'missions', ic: 'target', t: L('ภารกิจ', 'Missions'), perm: 'missions.manage' },
  { to: 'coop', ic: 'sparkle', t: L('ภารกิจทีม (Co-op Quest)', 'Co-op Team Quests'), perm: 'missions.manage' },
  { to: 'qrevents', ic: 'target', t: L('QR เช็คอินงาน/อบรม', 'QR Event Check-in'), perm: 'missions.manage' },
  { to: 'submissions', ic: 'check', t: L('ตรวจภารกิจ', 'Review submissions'), perm: 'missions.review' },
  { to: 'rewards', ic: 'gift', t: L('ของรางวัล', 'Rewards'), perm: 'rewards.manage' },
  { to: 'season', ic: 'trophy', t: L('SB Season Pass (Lv.1–100)', 'SB Season Pass'), perm: 'rewards.manage' },
  { to: 'myroom', ic: 'home', t: L('ร้านค้า My House (💵)', 'My House Shop'), perm: 'rewards.manage' },
  { to: 'medals', ic: 'trophy', t: L('เหรียญและคำชื่นชม', 'Medals & kudos'), perm: 'medals.manage' },
  { to: 'redemptions', ic: 'coin', t: L('การแลกรางวัล', 'Redemptions'), perm: 'redemptions.manage' },
  { to: 'calendar', ic: 'calendar', t: L('ปฏิทินและนัดหมาย', 'Calendar & events'), perm: 'news.manage' },
  { to: 'notify', ic: 'bell', t: L('ส่งแจ้งเตือน', 'Send notification'), perm: 'news.manage' },
  { to: 'buddy', ic: 'sparkle', t: L('น้อง SB Buddy (AI Q&A)', 'SB Buddy AI Q&A'), perm: 'news.manage' },
  { h: L('ระบบ', 'System') },
  { to: 'online', ic: 'bell', t: L('ออนไลน์ / ปิดปรับปรุง', 'Online / maintenance'), perm: 'users.view' },
  { to: 'logs', ic: 'history', t: L('บันทึกกิจกรรม', 'Activity log'), perm: 'logs.view' },
  { to: 'health', ic: 'shield', t: L('สุขภาพระบบ', 'System health'), perm: 'health.view' },
  { to: 'settings', ic: 'cog', t: L('ตั้งค่าระบบ', 'System settings'), perm: 'settings.view' },
];

route('dashboard', () => import('./admin/dashboard.js'));
route('social', () => import('./admin/social.js'));
route('home', () => import('./admin/dashboard.js'));
route('users', () => import('./admin/users.js'));
route('mbti', () => import('./admin/mbti.js'));
route('user', () => import('./admin/userdetail.js'));
route('online', () => import('./admin/online.js'));
route('homepage', () => import('./admin/homepage.js'));
route('festivals', () => import('./admin/festivals.js'));
route('games', () => import('./admin/games.js'));
route('golfbot', () => import('./admin/golfbot.js'));   // ห้องซ้อมมินิกอล์ฟกับบอท (#0134 เฟส G6)
route('fires', () => import('./admin/fires.js'));
route('medals', () => import('./admin/medals.js'));
route('calendar', () => import('./admin/calendar.js'));
route('posts', () => import('./admin/content.js').then((m) => ({ default: (v, ...a) => m.default(v, 'post', ...a) })));
route('news', () => import('./admin/content.js').then((m) => ({ default: (v, ...a) => m.default(v, 'news', ...a) })));
route('missions', () => import('./admin/content.js').then((m) => ({ default: (v, ...a) => m.default(v, 'mission', ...a) })));
route('coop', () => import('./admin/coop.js'));
route('qrevents', () => import('./admin/qrevents.js'));
route('rewards', () => import('./admin/content.js').then((m) => ({ default: (v, ...a) => m.default(v, 'reward', ...a) })));
route('season', () => import('./admin/season.js'));
route('myroom', () => import('./admin/myroom.js'));
route('submissions', () => import('./admin/review.js').then((m) => ({ default: m.submissions })));
route('redemptions', () => import('./admin/review.js').then((m) => ({ default: m.redemptions })));
route('notify', () => import('./admin/notify.js'));
route('buddy', () => import('./admin/buddy.js'));
route('polls', () => import('./admin/polls.js'));
route('documents', () => import('./admin/documents.js'));
route('suggestions', () => import('./admin/suggestions.js'));
route('hr', () => import('./admin/hr.js'));
route('trainings', () => import('./admin/trainings.js'));
route('logs', () => import('./admin/logs.js'));
route('health', () => import('./admin/health.js'));
route('settings', () => import('./admin/settings.js'));

const root = document.getElementById('root');

async function boot() {
  const st = await loadMe();
  if (st !== 'ok' || !can('admin.view')) { location.replace('./#/home'); return; }
  await loadPrefsFromServer();
  const me = S.me;
  root.innerHTML = `
  <header class="topbar admin">
    <a class="brand" href="admin.html#/dashboard"><span class="logo"><img src="img/brand/sb-icon-en.png" alt=""></span><span>${esc(CONFIG.appName)}<small>Admin console</small></span><span class="admin-tag" id="admTotalTag">ADMIN</span></a>
    <span style="flex:1"></span>
    <a class="btn sm" href="./#/home" style="background:transparent;color:#fff;border-color:#3a3550">${icon('home', 16)} ${L('กลับหน้าแอป', 'Back to app')}</a>
    <div class="menu-wrap" id="meMenu"><button class="me-btn">${avatar(me.avatar, me.name, 34)}</button>
      <div class="dropdown" style="min-width:230px">
        <div class="row" style="padding:10px 12px"><b class="ellipsis">${esc(me.name)}</b></div>
        <button class="dd-link" data-act="theme">${icon(S.prefs.theme === 'dark' ? 'sun' : 'moon')} ${S.prefs.theme === 'dark' ? L('โหมดสว่าง', 'Light mode') : L('โหมดมืด', 'Dark mode')}</button>
        <button class="dd-link" data-act="lang">${icon('link')} ${lang() === 'th' ? 'English' : 'ภาษาไทย'}</button>
        <button class="dd-link" data-act="logout">${icon('logout')} ${L('ออกจากระบบ', 'Sign out')}</button></div></div>
  </header>
  <div class="admin-layout">
    <nav class="admin-side">${SECTIONS().filter((s) => s.h || can(s.perm)).map((s, i, arr) =>
      s.h ? (arr[i + 1] && !arr[i + 1].h ? `<h5>${esc(s.h)}</h5>` : '') : `<a href="#/${s.to}" data-r="${s.to}"><span class="adm-ic-w">${icon(s.ic, 18)}<i class="adm-ic-dot" data-dot="${s.to}" hidden></i></span><span class="grow">${esc(s.t)}</span><span class="adm-nb" data-badge="${s.to}" hidden></span></a>`).join('')}</nav>
    <main id="view" class="admin-main"></main>
  </div>`;
  const BADGE_WARN = new Set(['rewards', 'buddy']);
  const refreshBadges = async () => {
    const r = await rpc('adm_badges');
    if (!r.ok || !r.data) return;
    const d = r.data;
    $$('[data-badge]').forEach((el) => {
      const k = el.dataset.badge;
      const n = Number(d[k] || 0);
      el.hidden = n <= 0;
      el.textContent = n > 99 ? '99+' : String(n);
      el.classList.toggle('warn', BADGE_WARN.has(k));
    });
    $$('[data-dot]').forEach((el) => {
      const k = el.dataset.dot;
      const n = Number(d[k] || 0);
      el.hidden = n <= 0;
      el.textContent = n > 9 ? '9+' : String(n);
      el.classList.toggle('warn', BADGE_WARN.has(k));
    });
    const tot = Number(d.total || 0);
    const tag = $('#admTotalTag');
    if (tag) tag.textContent = tot > 0 ? `ADMIN · ${tot}` : 'ADMIN';
    document.title = tot > 0 ? `(${tot}) ${CONFIG.appName} · Admin` : `${CONFIG.appName} · Admin`;
  };
  if (!booted) {
    booted = true;
    document.addEventListener('click', async (e) => {
      const mb = e.target.closest('#meMenu .me-btn');
      if (mb) return $('#meMenu').classList.toggle('open');
      if (!e.target.closest('#meMenu')) $('#meMenu')?.classList.remove('open');
      const a = e.target.closest('[data-act]'); if (!a) return;
      if (a.dataset.act === 'logout') { await rpc('auth_logout'); signOutLocal(); location.replace('./'); }
      if (a.dataset.act === 'theme') { await savePrefs({ theme: S.prefs.theme === 'dark' ? 'light' : 'dark' }); boot(); }
      if (a.dataset.act === 'lang') { await savePrefs({ lang: lang() === 'th' ? 'en' : 'th' }); boot(); }
    });
    afterRender((name) => {
      $$('.admin-side a').forEach((x) => x.classList.toggle('on', x.dataset.r === (name === 'home' ? 'dashboard' : name)));
      refreshBadges();
    });
    setInterval(() => { if (!document.hidden) refreshBadges(); }, 30000);
    window.addEventListener('adm:badges', () => refreshBadges());
  }
  document.title = `${CONFIG.appName} · Admin`;
  startRouter();
  refreshBadges();
}
let booted = false;
// ปิดแคช (#0074): ไม่ลงทะเบียน sw.js แล้ว · ถอดตัวที่ค้างในเครื่อง + ลบแคชเก่า
if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
if (self.caches) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k))).catch(() => {});
watchUpdates();
boot();
