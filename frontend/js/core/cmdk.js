// js/core/cmdk.js — ⌘ Command Palette (Ctrl+K / Cmd+K) ค้นหาและวาร์ปได้ทั้งแอป (เมนู · เพื่อน · ข่าว · ภารกิจ · รางวัล · เกม)
import { rpc } from './api.js';
import { isAdmin } from './state.js';
import { L, esc, avatar, num } from './ui.js';
import { go } from './router.js';

const PAGES = () => [
  { k: 'home', ic: '🏠', th: 'หน้าแรก', en: 'Home', kw: 'home feed ฟีด โน้ต notes' },
  { k: 'news', ic: '📰', th: 'ข่าวสาร (NEWS)', en: 'News', kw: 'news ประกาศ ข่าว' },
  { k: 'missions', ic: '🎯', th: 'ภารกิจ', en: 'Missions', kw: 'mission ภารกิจ แต้ม' },
  { k: 'rewards', ic: '🎁', th: 'ของรางวัล', en: 'Rewards', kw: 'reward รางวัล แลกแต้ม' },
  { k: 'season', ic: '🏆', th: 'SB Season Pass & Wrapped', en: 'SB Season Pass & Wrapped', kw: 'season pass battle wrapped ฉายา กรอบ' },
  { k: 'games', ic: '🎡', th: 'วงล้อ & ควิซประจำวัน', en: 'Lucky Wheel & Daily Quiz', kw: 'wheel quiz game วงล้อ ควิซ เกม' },
  { k: 'carrot', ic: '🥕', th: 'เกมกระต่ายปาแครอท', en: 'Bunny Carrot Toss', kw: 'carrot game แครอท ปาแครอท เกม' },
  { k: 'golf', ic: '⛳', th: 'เกมมินิกอล์ฟ SB (สุ่ม 5 ด่าน)', en: 'Mini Golf SB', kw: 'golf minigolf กอล์ฟ มินิกอล์ฟ เกม' },
  { k: 'chat', ic: '💬', th: 'แชท', en: 'Chat', kw: 'chat dm แชท ข้อความ' },
  { k: 'calendar', ic: '📅', th: 'ปฏิทินบริษัท', en: 'Calendar', kw: 'calendar วันหยุด ปฏิทิน' },
  { k: 'qr', ic: '📷', th: 'สแกน QR เช็คอินอบรม / งานบริษัท', en: 'Scan QR Event / Training', kw: 'qr scan camera อบรม เช็คอิน สแกน' },
  { k: 'team', ic: '👥', th: 'ทีมของฉัน & ค้นหาคน', en: 'My team & Directory', kw: 'team people ทีม พนักงาน' },
  { k: 'ranking', ic: '🏆', th: 'อันดับแต้ม', en: 'Ranking', kw: 'rank leaderboard อันดับ' },
  { k: 'medals', ic: '🏅', th: 'เหรียญและคำชื่นชม', en: 'Medals & Kudos', kw: 'medal kudos เหรียญ ชื่นชม' },
  { k: 'inbox', ic: '🔔', th: 'การแจ้งเตือน', en: 'Notifications', kw: 'inbox notify แจ้งเตือน' },
  { k: 'settings', ic: '⚙️', th: 'ตั้งค่า & โปรไฟล์', en: 'Settings', kw: 'settings theme ธีม รหัสผ่าน ตั้งค่า' },
  ...(isAdmin() ? [{ k: '__admin', ic: '🛡️', th: 'ระบบแอดมิน (Admin Console)', en: 'Admin Console', kw: 'admin แอดมิน หลังบ้าน' }] : []),
];

let openEl = null;

export function openCmdK() {
  if (openEl) { openEl.querySelector('#cmdkIn')?.focus(); return; }
  const bg = document.createElement('div');
  bg.className = 'cmdk-bg';
  bg.innerHTML = `<div class="cmdk-box" role="dialog" aria-modal="true" aria-label="${L('ค้นหาด่วน', 'Quick command')}">
    <div class="cmdk-top"><span>⌘</span><input id="cmdkIn" class="cmdk-in" placeholder="${L('พิมพ์ชื่อเพื่อน เมนู ข่าว ภารกิจ รางวัล หรือเกม…', 'Search people, pages, news, missions, rewards, games…')}" autocomplete="off">
      <kbd class="cmdk-kbd">ESC</kbd></div>
    <div class="cmdk-list" id="cmdkList"></div>
    <div class="cmdk-foot"><small class="muted">↑↓ ${L('เลื่อน', 'Move')} · Enter ${L('เปิด', 'Open')} · Esc ${L('ปิด', 'Close')}</small></div>
  </div>`;
  document.body.appendChild(bg);
  openEl = bg;

  const inp = bg.querySelector('#cmdkIn'), listEl = bg.querySelector('#cmdkList');
  let items = [], idx = 0, tm = null, reqSeq = 0;

  const close = () => {
    clearTimeout(tm);
    document.removeEventListener('keydown', onKey);
    bg.remove();
    openEl = null;
  };
  const runItem = (it) => {
    if (!it) return;
    close();
    if (it.to === '__admin') { location.href = 'admin.html#/dashboard'; return; }
    go(it.to);
  };
  const paint = () => {
    if (idx >= items.length) idx = Math.max(0, items.length - 1);
    if (!items.length) { listEl.innerHTML = `<p class="muted small t-center" style="padding:20px">${L('ไม่พบรายการที่ตรงกัน', 'No matching results')}</p>`; return; }
    let html = '', lastGrp = '';
    items.forEach((it, i) => {
      if (it.grp !== lastGrp) { lastGrp = it.grp; html += `<div class="cmdk-grp">${esc(lastGrp)}</div>`; }
      html += `<button type="button" class="cmdk-item ${i === idx ? 'on' : ''}" data-ci="${i}">
        <span class="cmdk-ic">${it.av ? avatar(it.av, it.t, 26) : it.ic}</span>
        <span class="grow ellipsis"><b>${esc(it.t)}</b>${it.sub ? ` <small class="muted">${esc(it.sub)}</small>` : ''}</span>
        <span class="muted small">↵</span></button>`;
    });
    listEl.innerHTML = html;
    listEl.querySelector('.cmdk-item.on')?.scrollIntoView({ block: 'nearest' });
  };

  const buildLocal = (q) => {
    const s = q.trim().toLowerCase();
    return PAGES().filter((p) => !s || `${p.th} ${p.en} ${p.kw}`.toLowerCase().includes(s))
      .slice(0, s ? 6 : 10)
      .map((p) => ({ grp: L('เมนู & เกม', 'Pages & Games'), ic: p.ic, t: L(p.th, p.en), to: p.k }));
  };

  const search = (q) => {
    const local = buildLocal(q);
    items = local; idx = 0; paint();
    clearTimeout(tm);
    const s = q.trim();
    if (!s) return;
    const seq = ++reqSeq;
    tm = setTimeout(async () => {
      const r = await rpc('cmdk_search', { p_q: s });
      if (!openEl || seq !== reqSeq || !r.ok) return;
      const d = r.data, remote = [];
      (d.people || []).forEach((p) => remote.push({ grp: L('เพื่อนร่วมงาน', 'People'), av: p.avatar, t: p.name + (p.nick ? ` (${p.nick})` : ''), sub: p.dept || p.emp_id, to: 'people/' + encodeURIComponent(p.emp_id) }));
      (d.news || []).forEach((n) => remote.push({ grp: L('ข่าวสาร', 'News'), ic: '📰', t: n.title, sub: n.points ? `+${num(n.points)} pts` : '', to: 'news/' + n.id }));
      (d.missions || []).forEach((m) => remote.push({ grp: L('ภารกิจ', 'Missions'), ic: '🎯', t: m.title, sub: `+${num(m.points)} pts`, to: 'missions' }));
      (d.rewards || []).forEach((w) => remote.push({ grp: L('ของรางวัล', 'Rewards'), ic: '🎁', t: w.name, sub: `${num(w.cost)} pts`, to: 'rewards' }));
      items = [...remote, ...local];
      idx = 0;
      paint();
    }, 180);
  };

  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); return close(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); if (items.length) { idx = (idx + 1) % items.length; paint(); } }
    if (e.key === 'ArrowUp') { e.preventDefault(); if (items.length) { idx = (idx - 1 + items.length) % items.length; paint(); } }
    if (e.key === 'Enter' && items[idx]) { e.preventDefault(); runItem(items[idx]); }
  };

  document.addEventListener('keydown', onKey);
  bg.addEventListener('click', (e) => {
    if (e.target === bg) return close();
    const b = e.target.closest('[data-ci]');
    if (b) runItem(items[Number(b.dataset.ci)]);
  });
  inp.addEventListener('input', () => search(inp.value));
  search('');
  setTimeout(() => inp.focus(), 20);
}

let wired = false;
export function initCmdK() {
  if (wired) return;
  wired = true;
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openCmdK();
    }
  });
}
