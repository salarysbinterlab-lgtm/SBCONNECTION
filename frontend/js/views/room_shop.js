// js/views/room_shop.js — 🛒 My Room Detail Pack: ร้านค้า SB House Shop แยก 2 โซนชัดเจน (ของแต่งบ้าน · ของแต่งตัว & บุคลิกภาพ)
//   #0271 (3D Phase 1): ของแต่งบ้านแสดงรูปพรีวิวจากโมเดล 3D จริง (โหลดตามหลัง · ถ้าเครื่องเปิด 3D ไม่ได้จะใช้รูป 2D เดิม)
import { rpc } from '../core/api.js';
import { L, esc, num, modal, report } from '../core/ui.js';
import { BILL_IMG } from '../core/bucks.js';
import { miniAvatarPreview } from './room_avatar.js';
import { has3DPreview, hydrate3DPreviews } from '../core/room3d_preview.js';

const HOUSE_TABS = () => [
  ['furniture',  '🛋️ ' + L('เฟอร์นิเจอร์', 'Furniture')],
  ['floor',      '🪵 ' + L('พื้น', 'Floors')],
  ['wall',       '🎨 ' + L('ผนัง', 'Walls')],
  ['window',     '🪟 ' + L('หน้าต่าง', 'Windows')],
  ['rug',        '🧶 ' + L('พรม', 'Rugs')],
  ['plant',      '🌿 ' + L('ต้นไม้', 'Plants')],
  ['light',      '💡 ' + L('แสงไฟ', 'Lights')],
  ['wall_decor', '🖼️ ' + L('ติดผนัง', 'Wall Art')],
  ['decor',      '🧸 ' + L('ของตกแต่ง', 'Decor')],
];
const FURN_SUBS = () => [
  ['',        L('ทั้งหมด', 'All')],
  ['bedroom', '🛏️ ' + L('ห้องนอน', 'Bedroom')],
  ['living',  '🛋️ ' + L('นั่งเล่น', 'Living')],
  ['kitchen', '🍳 ' + L('ครัว', 'Kitchen')],
  ['office',  '💻 ' + L('ทำงาน/แล็บ', 'Office')],
  ['bath',    '🛁 ' + L('ห้องน้ำ', 'Bath')],
  ['fun',     '🎮 ' + L('บันเทิง', 'Fun')],
];
const FASHION_TABS = () => [
  ['hair',    '💇 ' + L('ทรงผม', 'Hair')],
  ['top',     '👕 ' + L('เสื้อ', 'Tops')],
  ['bottom',  '👖 ' + L('กางเกง/กระโปรง', 'Bottoms')],
  ['shoes',   '👟 ' + L('รองเท้า', 'Shoes')],
  ['hat',     '🎩 ' + L('หมวก', 'Hats')],
  ['glasses', '👓 ' + L('แว่นตา', 'Glasses')],
  ['acc',     '🎀 ' + L('เครื่องประดับคอ', 'Neck')],
  ['back',    '🎒 ' + L('ของหลัง/ปีก', 'Back')],
  ['vibe',    '✨ ' + L('บุคลิกภาพ', 'Vibes')],
];
const HOUSE_MULTI = new Set(['furniture', 'rug', 'decor', 'light', 'plant', 'wall_decor']);
const FASHION_CATS = new Set(['hair', 'top', 'bottom', 'shoes', 'hat', 'glasses', 'acc', 'back', 'vibe']);

const PREV = new Map();
function prevOf(it) {
  if (PREV.has(it.code)) return PREV.get(it.code);
  let url = '';
  if (FASHION_CATS.has(it.category) && it.category !== 'vibe') {
    const field = it.category;
    const mode = ['hair', 'top', 'bottom', 'shoes'].includes(field) ? 'human' : 'bunny';
    url = miniAvatarPreview({ mode, [field]: it.code, vibe: 'vibe_cheerful' }, 68);
  } else {
    // #0276: ห้อง 2.5D เลิกใช้แล้ว → ระหว่างรอพรีวิว 3D แสดงไอคอนหมวด (บุคลิกภาพใช้อีโมจิของตัวเอง)
    const IC = { furniture: '🛋️', rug: '🧶', decor: '🧸', plant: '🌿', light: '💡', wall_decor: '🖼️', floor: '🪵', wall: '🎨', window: '🪟' };
    url = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 68 68"><text x="34" y="46" font-size="34" text-anchor="middle">${it.asset_meta?.ic || IC[it.category] || '📦'}</text></svg>`)}`;
  }
  PREV.set(it.code, url);
  return url;
}

export function openHouseShopModal({ onBought } = {}) {
  let zone = 'house'; // 'house' | 'fashion'
  let tab = 'furniture';
  let sub = '';
  let q = '';
  let balance = 0;
  let allItems = [];
  let byCode = new Map();

  modal({
    title: '🛒 ' + L('ร้านค้า SB House Shop — ของแต่งบ้าน & แฟชั่น (ใช้ธนบัตรกระต่าย 💵)', 'SB House Shop — Decor & Fashion (Bunny Bucks)'),
    wide: true,
    body: `<div id="rsRoot"><div class="skel" style="height:280px"></div></div>`,
    actions: [{ label: L('ปิดร้านค้า', 'Close'), kind: 'primary', value: true }],
    onOpen: (m) => {
      const root = m.querySelector('#rsRoot');

      const paint = () => {
        const tabs = zone === 'house' ? HOUSE_TABS() : FASHION_TABS();
        const ql = q.trim().toLowerCase();
        const list = allItems.filter((it) => {
          if (ql) {
            const inZone = zone === 'house' ? !FASHION_CATS.has(it.category) : FASHION_CATS.has(it.category);
            return inZone && ((it.name_th || '').toLowerCase().includes(ql) || (it.name_en || '').toLowerCase().includes(ql));
          }
          if (it.category !== tab) return false;
          if (zone === 'house' && tab === 'furniture' && sub) return (it.asset_meta?.sub || '') === sub;
          return true;
        });

        root.innerHTML = `
          <div class="rs-top">
            <div class="row" style="gap:8px;align-items:center">
              <img src="${BILL_IMG}" alt="" style="width:36px;height:22px;object-fit:contain">
              <div><small class="muted">${L('ธนบัตรกระต่ายของคุณ', 'Your Bunny Bucks')}</small><b class="rs-bal">${num(balance)}</b></div>
            </div>
            <div class="seg">
              <button type="button" class="${zone === 'house' ? 'on' : ''}" data-rszone="house">🏡 ${L('ของตกแต่งบ้าน', 'Home Decor')}</button>
              <button type="button" class="${zone === 'fashion' ? 'on' : ''}" data-rszone="fashion">👗 ${L('ของแต่งตัว & บุคลิกภาพ', 'Fashion & Vibes')}</button>
            </div>
            <input class="input sm" id="rsSearch" placeholder="🔍 ${L('ค้นหาสินค้า…', 'Search…')}" value="${esc(q)}" style="max-width:170px">
          </div>
          <div class="rs-tabs">${tabs.map(([k, lb]) => `<button type="button" class="chip ${!ql && tab === k ? 'on' : ''}" data-rstab="${k}">${lb}</button>`).join('')}</div>
          ${zone === 'house' && tab === 'furniture' && !ql
            ? `<div class="rs-subs">${FURN_SUBS().map(([k, lb]) => `<button type="button" class="chip sm ${sub === k ? 'on' : ''}" data-rssub="${k}">${lb}</button>`).join('')}</div>`
            : ''}
          <div class="rs-grid">${list.length ? list.map((it) => {
            const multi = HOUSE_MULTI.has(it.category) && !it.protected;
            const boughtLock = it.owned && !multi;
            const cantAfford = balance < it.price;
            const desc = it.category === 'vibe' ? (it.asset_meta?.desc || '') : '';
            return `<div class="rs-card ${it.owned ? 'owned' : ''}">
              <img src="${prevOf(it)}" alt=""${!FASHION_CATS.has(it.category) && has3DPreview(it) ? ` data-p3d="${esc(it.code)}"` : ''}>
              <b class="ellipsis" title="${esc(L(it.name_th, it.name_en))}">${esc(L(it.name_th, it.name_en))}</b>
              ${desc ? `<small class="muted" style="font-size:10.5px;line-height:1.25">${esc(desc)}</small>` : ''}
              <small class="muted">${it.owned ? (multi ? L(`มีแล้ว ×${it.qty}`, `Owned ×${it.qty}`) : '✅ ' + L('มีในคลังแล้ว', 'Owned')) : L('สินค้าใหม่', 'New')}</small>
              ${boughtLock
                ? `<span class="tag ok" style="margin-top:4px">✅ ${L('เป็นเจ้าของแล้ว', 'Owned')}</span>`
                : `<button type="button" class="btn sm ${cantAfford ? '' : 'primary'} rs-buy" data-rsbuy="${esc(it.code)}" ${cantAfford ? 'disabled' : ''}>
                    💵 ${it.price > 0 ? num(it.price) : L('ฟรี', 'Free')}
                  </button>`}
            </div>`;
          }).join('') : `<p class="muted small t-center" style="grid-column:1/-1;padding:24px 0">${L('ไม่พบสินค้าในหมวดนี้', 'No items found')}</p>`}</div>`;
        hydrate3DPreviews(root, byCode, 96);
      };

      const load = async () => {
        const r = await rpc('room_shop_list', { p_category: null });
        if (!m.isConnected) return;
        if (!report(r)) return;
        balance = Number(r.data.balance || 0);
        allItems = r.data.items || [];
        byCode = new Map(allItems.map((it) => [it.code, it]));
        paint();
      };

      root.addEventListener('input', (e) => {
        if (e.target.id === 'rsSearch') { q = e.target.value; paint(); const inp = root.querySelector('#rsSearch'); inp?.focus(); inp?.setSelectionRange(q.length, q.length); }
      });
      root.addEventListener('click', async (e) => {
        const zn = e.target.closest('[data-rszone]');
        if (zn) {
          zone = zn.dataset.rszone;
          tab = zone === 'house' ? 'furniture' : 'hair';
          sub = ''; q = '';
          paint(); return;
        }
        const tb = e.target.closest('[data-rstab]');
        if (tb) { tab = tb.dataset.rstab; sub = ''; q = ''; paint(); return; }
        const sb = e.target.closest('[data-rssub]');
        if (sb) { sub = sb.dataset.rssub; paint(); return; }
        const buy = e.target.closest('[data-rsbuy]');
        if (!buy || buy.disabled) return;
        buy.disabled = true;
        buy.textContent = '…';
        const r = await rpc('room_shop_buy', { p_code: buy.dataset.rsbuy });
        if (!report(r, L('🎉 ซื้อสำเร็จ! เข้าคลังพร้อมใช้งานแล้ว', '🎉 Purchased! Added to your inventory'))) {
          paint(); return;
        }
        balance = Number(r.data.balance ?? balance);
        onBought?.({ code: buy.dataset.rsbuy, balance });
        await load();
      });

      load();
    },
  });
}
