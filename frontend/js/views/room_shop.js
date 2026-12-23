// js/views/room_shop.js — 🛒 My Room Detail Pack: ร้านค้า SB House Shop แยก 2 โซนชัดเจน (ของแต่งบ้าน · ของแต่งตัว & บุคลิกภาพ)
//   #0283 (Pack D · D4–D5–D7): ระดับหายาก (Common/Rare/Epic/Legendary) · Limited (คงเหลือ/หมดเขต/ขายหมด) · ชุดเซ็ต · ตัวกรอง/เรียงราคา · 👀 ลองใส่ 3D ก่อนซื้อ
//   #0271 (3D Phase 1): ของแต่งบ้านแสดงรูปพรีวิวจากโมเดล 3D จริง (โหลดตามหลัง · ถ้าเครื่องเปิด 3D ไม่ได้จะใช้รูป 2D เดิม)
import { rpc } from '../core/api.js';
import { L, esc, num, modal, report, toast } from '../core/ui.js';
import { BILL_IMG } from '../core/bucks.js';
import { miniAvatarPreview } from './room_avatar.js';
import { has3DPreview, hydrate3DPreviews, fashionAvatar } from '../core/room3d_preview.js';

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
  ['set',        '🎁 ' + L('ชุดเซ็ตบ้าน', 'Home Sets')],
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
  ['makeup',  '💄 ' + L('เครื่องสำอางพิเศษ', 'Makeup')],
  ['set',     '🎁 ' + L('ชุดเซ็ต', 'Outfit Sets')],
  ['vibe',    '✨ ' + L('บุคลิกภาพ', 'Vibes')],
];
const HOUSE_MULTI = new Set(['furniture', 'rug', 'decor', 'light', 'plant', 'wall_decor']);
const FASHION_CATS = new Set(['hair', 'top', 'bottom', 'shoes', 'hat', 'glasses', 'acc', 'back', 'vibe', 'makeup', 'set']);
const RARITY = () => ({
  common:    { lb: L('ธรรมดา', 'Common'), ic: '⚪' },
  rare:      { lb: L('หายาก', 'Rare'), ic: '🔷' },
  epic:      { lb: L('มหากาพย์', 'Epic'), ic: '💜' },
  legendary: { lb: L('ตำนาน', 'Legendary'), ic: '🌟' },
});
const SHOP_ERR = () => ({
  E_SOLD_OUT: L('😢 สินค้า Limited ชิ้นนี้ขายหมดแล้ว', 'Sold out'),
  E_NOT_ON_SALE: L('⏰ สินค้านี้ยังไม่เปิดขาย หรือหมดเวลาขายแล้ว', 'Not on sale right now'),
  E_ITEM_OWNED: L('✅ คุณมีสินค้านี้ (หรือทุกชิ้นในเซ็ต) แล้ว', 'Already owned'),
  E_BUCKS_LOW: L('💵 ธนบัตรกระต่ายไม่พอ — เล่นเกมเพื่อรับเพิ่มได้!', 'Not enough Bunny Bucks'),
});
const fmtEnd = (iso) => { try { return new Date(iso).toLocaleDateString(L('th-TH', 'en-GB'), { day: 'numeric', month: 'short' }); } catch { return ''; } };

const PREV = new Map();
function prevOf(it) {
  if (PREV.has(it.code)) return PREV.get(it.code);
  let url = '';
  if (FASHION_CATS.has(it.category) && /^(hair|top|bottom|shoes|hat|glasses|acc|back)_(?!m_|x_)/.test(it.code)) {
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

export function openHouseShopModal({ onBought, avatar = null } = {}) {
  let zone = 'house'; // 'house' | 'fashion'
  let tab = 'furniture';
  let sub = '';
  let q = '';
  let balance = 0;
  let allItems = [];
  let byCode = new Map();
  let rar = '';      // ตัวกรองระดับ ('' | common | rare | epic | legendary | limited)
  let sort = '';     // '' | asc | desc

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
          if (it.category === 'set') { if (tab !== 'set' || (it.asset_meta?.zone || 'fashion') !== zone) return false; }
          else if (it.category !== tab) return false;
          if (rar === 'limited' ? !(it.limited || it.stock != null || it.sale_end) : rar && (it.rarity || 'common') !== rar) return false;
          if (zone === 'house' && tab === 'furniture' && sub) return (it.asset_meta?.sub || '') === sub;
          return true;
        });
        if (sort) list.sort((a, b) => (sort === 'asc' ? a.price - b.price : b.price - a.price));
        const R = RARITY();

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
          <div class="rs-filters">
            ${[['', L('ทุกระดับ', 'All')], ...Object.entries(R).map(([k, v]) => [k, v.ic + ' ' + v.lb]), ['limited', '⏳ Limited']].map(([k, lb]) => `<button type="button" class="chip sm ${rar === k ? 'on' : ''}" data-rsrar="${k}">${lb}</button>`).join('')}
            <span class="rs-sep"></span>
            ${[['', L('แนะนำ', 'Featured')], ['asc', L('ราคา ↑', 'Price ↑')], ['desc', L('ราคา ↓', 'Price ↓')]].map(([k, lb]) => `<button type="button" class="chip sm ${sort === k ? 'on' : ''}" data-rssort="${k}">${lb}</button>`).join('')}
            <small class="muted">${num(list.length)} ${L('ชิ้น', 'items')}</small>
          </div>
          <div class="rs-grid">${list.length ? list.map((it) => {
            const multi = HOUSE_MULTI.has(it.category) && !it.protected;
            const boughtLock = it.owned && !multi;
            const cantAfford = balance < it.price;
            const desc = it.category === 'vibe' ? (it.asset_meta?.desc || '') : it.category === 'set' ? L(`รวม ${(it.set_items || []).length} ชิ้น`, `${(it.set_items || []).length} pieces`) : '';
            const rk = R[it.rarity] ? it.rarity : 'common';
            const soldOut = !!it.sold_out, upcoming = !!it.upcoming;
            const limTxt = [it.remaining != null ? L(`เหลือ ${num(it.remaining)}`, `${num(it.remaining)} left`) : '', it.sale_end ? L(`ถึง ${fmtEnd(it.sale_end)}`, `until ${fmtEnd(it.sale_end)}`) : ''].filter(Boolean).join(' · ');
            const canTry = FASHION_CATS.has(it.category) && it.category !== 'vibe';
            return `<div class="rs-card rar-${rk} ${it.owned ? 'owned' : ''} ${soldOut ? 'soldout' : ''}">
              <span class="rs-rar">${R[rk].ic} ${R[rk].lb}</span>
              ${it.limited || limTxt ? `<span class="rs-lim">⏳ ${limTxt || 'Limited'}</span>` : ''}
              <img src="${prevOf(it)}" alt=""${has3DPreview(it) ? ` data-p3d="${esc(it.code)}"` : ''}${canTry ? ` data-rstry="${esc(it.code)}" title="${L('กดเพื่อลองใส่ 3D', 'Tap to try on')}" style="cursor:zoom-in"` : ''}>
              <b class="ellipsis" title="${esc(L(it.name_th, it.name_en))}">${esc(L(it.name_th, it.name_en))}</b>
              ${desc ? `<small class="muted" style="font-size:10.5px;line-height:1.25">${esc(desc)}</small>` : ''}
              <small class="muted">${it.owned ? (multi ? L(`มีแล้ว ×${it.qty}`, `Owned ×${it.qty}`) : '✅ ' + L('มีในคลังแล้ว', 'Owned')) : L('สินค้าใหม่', 'New')}</small>
              ${canTry ? `<button type="button" class="btn xs rs-try" data-rstry="${esc(it.code)}">👀 ${L('ลองใส่', 'Try on')}</button>` : ''}
              ${boughtLock
                ? `<span class="tag ok" style="margin-top:4px">✅ ${L('เป็นเจ้าของแล้ว', 'Owned')}</span>`
                : soldOut ? `<span class="tag" style="margin-top:4px">😢 ${L('ขายหมดแล้ว', 'Sold out')}</span>`
                : upcoming ? `<span class="tag" style="margin-top:4px">⏰ ${L('เร็ว ๆ นี้', 'Coming soon')}</span>`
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
        const rf = e.target.closest('[data-rsrar]');
        if (rf) { rar = rf.dataset.rsrar; paint(); return; }
        const so = e.target.closest('[data-rssort]');
        if (so) { sort = so.dataset.rssort; paint(); return; }
        const tr = e.target.closest('[data-rstry]');
        if (tr) { const it = byCode.get(tr.dataset.rstry); if (it) openTryOn(it, avatar); return; }
        const sb = e.target.closest('[data-rssub]');
        if (sb) { sub = sb.dataset.rssub; paint(); return; }
        const buy = e.target.closest('[data-rsbuy]');
        if (!buy || buy.disabled) return;
        buy.disabled = true;
        buy.textContent = '…';
        const r = await rpc('room_shop_buy', { p_code: buy.dataset.rsbuy });
        const em = !r?.ok && SHOP_ERR()[r?.code || r?.error];
        if (em) { toast(em, 'bad', 4500); await load(); return; }
        if (!report(r, L('🎉 ซื้อสำเร็จ! เข้าคลังพร้อมใช้งานแล้ว', '🎉 Purchased! Added to your inventory'))) {
          paint(); return;
        }
        balance = Number(r.data.balance ?? balance);
        onBought?.({ code: buy.dataset.rsbuy, balance, granted: r.data.granted || [] });
        await load();
      });

      load();
    },
  });
}

/** #0283: 👀 ลองใส่ 3D — ตัวละครของเราใส่สินค้าชิ้นนี้ (หรือทั้งเซ็ต) หมุนดูได้ ก่อนตัดสินใจซื้อ */
function openTryOn(it, avatar) {
  let prev = null;
  const box = document.createElement('div');
  box.className = 'rs-tryon';
  box.style.cssText = 'width:260px;height:300px;border-radius:14px;overflow:hidden;background:linear-gradient(#1e293b,#0f766e);margin:0 auto';
  modal({
    title: '👀 ' + L('ลองใส่', 'Try on') + ' — ' + L(it.name_th, it.name_en),
    body: `<div id="rsTryRoot"></div><p class="muted small t-center" style="margin-top:8px">${L('ยังไม่ได้ซื้อ — แค่ลองดูเท่านั้น · กดหมุนเพื่อดูรอบตัว', 'Preview only — not purchased yet')}</p>
      <div class="row" style="justify-content:center;gap:6px;margin-top:4px"><button type="button" class="btn sm" data-rsturn>⟲ ${L('หมุน', 'Turn')}</button></div>`,
    actions: [{ label: L('ปิด', 'Close'), kind: 'primary', value: true }],
    onOpen: (m) => {
      m.querySelector('#rsTryRoot').append(box);
      m.querySelector('[data-rsturn]')?.addEventListener('click', () => prev?.turn?.());
      import('../core/room_char3d.js').then((C) => {
        if (!box.isConnected) return;
        prev = C.createAvatarPreview3D(box, fashionAvatar(it, avatar), { nick: '', walk: false });
        if (!prev) box.textContent = L('เครื่องนี้แสดงภาพ 3D ไม่ได้', '3D not supported on this device');
      }).catch(() => { box.textContent = L('โหลดภาพ 3D ไม่สำเร็จ', 'Failed to load 3D'); });
    },
  }).finally(() => { prev?.dispose?.(); prev = null; });
}
