// js/core/company_entry.js — 🏢 ทางเข้า "บริษัท SB" (แมพโรงงาน 3D จุดศูนย์กลาง) · #0296 (M2)
//   • การ์ดตึกกระต่าย (มาสคอต SB Interlab) บนการ์ดโปรไฟล์หน้า Home + ปุ่มบนหน้าโปรไฟล์ของฉัน
//   • หน้าต่างเลือก Server 1 / 2 (สูงสุด Server ละ 100 คน · เต็ม = กดไม่ได้) → #/company/<server>
//   • จำนวนคนมาจาก api.map_servers (มาใน M3) — ยังไม่มีจะแสดง "—/100" และเข้าได้ตามปกติ
import { rpc } from './api.js';
import { L, esc, modal } from './ui.js';
import { go } from './router.js';

export const MAP_ID = 'sb_factory';
export const SERVER_CAP = 100;
export const SERVERS = [1, 2];
const HQ_IMG = 'img/ui/sb-hq-bunny.svg';

/** การ์ดเล็กวางในการ์ดโปรไฟล์ (หน้า Home) */
export function companyCardHtml() {
  return `<button type="button" class="sbhq-card" data-sb-company>
    <img src="${HQ_IMG}" alt="" width="64" height="64" loading="lazy">
    <span class="sbhq-txt"><b>🏢 ${L('เข้าบริษัท SB', 'Enter SB Interlab')}</b><small>${L('จุดนัดพบของทุกคน · เดินเล่น คุย ทำท่ากับเพื่อน', 'Meet everyone · walk, chat, emote')}</small></span>
    <span class="sbhq-go" aria-hidden="true">➜</span>
  </button>`;
}

/** ผูกปุ่ม [data-sb-company] ในกล่องนี้ (เรียกครั้งเดียวต่อหน้า) */
export function wireCompanyEntry(root) {
  root?.addEventListener('click', (e) => {
    if (e.target.closest('[data-sb-company]')) { e.preventDefault(); openCompanyEntry(); }
  });
}

async function fetchServers() {
  const r = await rpc('map_servers', { p_map: MAP_ID }).catch(() => null);
  const list = r?.ok && Array.isArray(r.data?.servers) ? r.data.servers : [];
  return SERVERS.map((s) => {
    const x = list.find((v) => Number(v.server) === s);
    return { server: s, count: x ? Number(x.count) || 0 : null, cap: x ? Number(x.cap) || SERVER_CAP : SERVER_CAP };
  });
}

function serverBtn(s) {
  const known = s.count != null;
  const full = known && s.count >= s.cap;
  const pct = known ? Math.min(100, Math.round((s.count / s.cap) * 100)) : 0;
  const lvl = !known ? '' : full ? 'full' : pct >= 80 ? 'busy' : pct >= 40 ? 'mid' : 'free';
  return `<button type="button" class="sbhq-srv ${lvl}" data-srv="${s.server}" ${full ? 'disabled' : ''}>
    <span class="sbhq-srv-n">🖥️ ${L('เซิร์ฟเวอร์', 'Server')} ${s.server}</span>
    <span class="sbhq-srv-c"><b>${known ? s.count : '—'}</b>/${s.cap} ${L('คน', 'people')}</span>
    <span class="sbhq-bar"><i style="width:${pct}%"></i></span>
    <small>${full ? L('เต็มแล้ว — ลองอีกเซิร์ฟเวอร์', 'Full — try the other server') : known ? (pct >= 80 ? L('ใกล้เต็ม', 'Almost full') : L('เข้าได้', 'Open')) : L('พร้อมเข้า', 'Ready')}</small>
  </button>`;
}

/** หน้าต่างเลือก Server */
export async function openCompanyEntry() {
  let servers = SERVERS.map((s) => ({ server: s, count: null, cap: SERVER_CAP }));
  let refresh = 0;
  const pick = await modal({
    title: L('🏢 บริษัท เอสบี อินเตอร์แลบ', '🏢 SB Interlab'),
    body: `<div class="sbhq-pick">
      <img class="sbhq-hero" src="${HQ_IMG}" alt="" width="132" height="132">
      <p class="muted small t-center">${L('จุดศูนย์กลางของทุกคน — เดินไปห้องไหนก็ได้ คุยกัน ทำท่ากับเพื่อน', 'Everyone’s meeting place — explore, chat and emote together')}</p>
      <p class="sbhq-q">${L('เลือกเซิร์ฟเวอร์ (สูงสุดเซิร์ฟเวอร์ละ 100 คน)', 'Pick a server (max 100 each)')}</p>
      <div class="sbhq-srvs" id="sbhqSrvs">${servers.map(serverBtn).join('')}</div>
    </div>`,
    onOpen: (m, close) => {
      const box = m.querySelector('#sbhqSrvs');
      const paint = async () => { servers = await fetchServers(); if (box?.isConnected) box.innerHTML = servers.map(serverBtn).join(''); };
      paint();
      refresh = setInterval(() => { if (!box?.isConnected) { clearInterval(refresh); return; } paint(); }, 5000);
      m.addEventListener('click', (e) => {
        const b = e.target.closest('[data-srv]');
        if (b && !b.disabled) close(Number(b.dataset.srv));
      });
    },
  });
  clearInterval(refresh);
  if (pick) go(`company/${pick}`);
}
