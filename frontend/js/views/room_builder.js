// js/views/room_builder.js — 🔨 My Room Phase 4: โหมดตกแต่งห้อง (Build Mode)
//   · แสดงเส้นตาราง Grid เขียว/แดง · แตะเลือกเฟอร์นิเจอร์เพื่อย้าย / หมุน 90° (4 ทิศ) / เก็บเข้าคลัง (ล็อกตู้เสื้อผ้าหลักห้ามลบ)
//   · สลับพื้น / ผนัง / หน้าต่าง / ชื่อบ้าน / เปิด-ปิดรับแขก สดๆ แล้วกดบันทึกผ่าน api.room_save_layout
//   · #0276: ทำงานกับห้อง 3D (กรอบเลือกเหลือง · เงาวางเขียว/แดง · ของติดผนังแถวผนังหลัง) + พรีวิว 3D
import { rpc } from '../core/api.js';
import { L, esc, report, toast } from '../core/ui.js';
import { has3DPreview, hydrate3DPreviews } from '../core/room3d_preview.js';

// #0276: รูปในแถบตกแต่งเป็นพรีวิว 3D (โหลดตามหลัง · ระหว่างรอแสดงไอคอนหมวด)
const CAT_IC = { furniture: '🛋️', rug: '🧶', decor: '🧸', plant: '🌿', light: '💡', wall_decor: '🖼️', floor: '🪵', wall: '🎨', window: '🪟' };
const placeholder = (item) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60"><text x="30" y="40" font-size="30" text-anchor="middle">${CAT_IC[item.category] || '📦'}</text></svg>`)}`;
const previewOf = (item) => placeholder(item);
const p3d = (item) => (has3DPreview(item) ? ` data-p3d="${esc(item.code)}"` : '');

export function createRoomBuilder(stageEl, data, eng, { onClose, onSaved } = {}) {
  const invMap = new Map((data.inventory || []).map((x) => [x.item_code, Number(x.qty || 1)]));
  const ownedCatalog = (data.catalog || []).filter((c) => invMap.has(c.code));
  const byCode = new Map((data.catalog || []).map((c) => [c.code, c]));
  const backup = eng.getLayoutSnapshot();
  let tab = 'furniture';
  let activePlaceCode = null;

  const panel = document.createElement('div');
  panel.className = 'mrb-wrap';
  stageEl.appendChild(panel);
  eng.setBuildMode(true);

  const paint = () => {
    const sel = eng.getSelected();
    const placedMap = eng.getPlacedCounts();
    const snap = eng.getLayoutSnapshot();

    const listHtml = () => {
      if (tab === 'info') {
        return `<div class="mrb-info">
          <label class="f" style="flex:1;min-width:180px"><span>🏡 ${L('ชื่อบ้านของคุณ', 'House Name')}</span>
            <input class="input sm" id="mrbName" maxlength="50" value="${esc(snap.room_name || '')}"></label>
          <label class="f" style="min-width:160px"><span>🔓 ${L('การรับแขก', 'Privacy')}</span>
            <select class="input sm" id="mrbPriv">
              <option value="public" ${snap.privacy !== 'closed' ? 'selected' : ''}>🌐 ${L('เปิดให้เพื่อนเยี่ยมชมได้', 'Open to teammates')}</option>
              <option value="closed" ${snap.privacy === 'closed' ? 'selected' : ''}>🔒 ${L('ปิดรับแขกชั่วคราว', 'Private (Closed)')}</option>
            </select></label>
        </div>`;
      }
      const cats = tab === 'furniture' ? ['furniture', 'rug', 'decor', 'plant', 'light', 'wall_decor'] : [tab];
      const items = ownedCatalog.filter((c) => cats.includes(c.category));
      if (!items.length) {
        return `<p class="muted small" style="padding:10px 6px;margin:0">${L('ยังไม่มีไอเทมในหมวดนี้ — ซื้อเพิ่มได้จากร้านค้าด้วยธนบัตรกระต่าย 💵', 'No items in this category yet — buy more in the Shop!')}</p>`;
      }
      return `<div class="mrb-strip">${items.map((it) => {
        if (tab === 'furniture') {
          const total = invMap.get(it.code) || 1;
          const used = placedMap.get(it.code) || 0;
          const avail = Math.max(0, total - used);
          const isPick = activePlaceCode === it.code;
          return `<button type="button" class="mrb-item ${isPick ? 'on' : ''}" data-mrb-place="${esc(it.code)}" ${avail <= 0 ? 'disabled' : ''}>
            <img src="${previewOf(it)}" alt=""${p3d(it)}>
            <b class="ellipsis">${esc(L(it.name_th, it.name_en))}</b>
            <small>${avail > 0 ? L(`เหลือ ${avail}`, `${avail} left`) : L('วางครบแล้ว', 'All placed')}</small>
          </button>`;
        }
        const cur = tab === 'floor' ? snap.floor_code : tab === 'wall' ? snap.wall_code : snap.window_code;
        const on = cur === it.code;
        return `<button type="button" class="mrb-item ${on ? 'on' : ''}" data-mrb-style="${esc(tab)}:${esc(it.code)}">
          <img src="${previewOf(it)}" alt=""${p3d(it)}>
          <b class="ellipsis">${esc(L(it.name_th, it.name_en))}</b>
          <small>${on ? '✅ ' + L('ใช้อยู่', 'Active') : L('แตะเปลี่ยน', 'Apply')}</small>
        </button>`;
      }).join('')}</div>`;
    };

    panel.innerHTML = `
      ${sel ? `<div class="mrb-selbar">
        <span>📌 <b>${esc(L(sel.cat.name_th, sel.cat.name_en))}</b> · <small>${L('แตะช่องว่างเพื่อย้าย', 'Tap floor to move')}</small></span>
        <div class="row" style="gap:6px">
          ${sel.cat.rotatable ? `<button type="button" class="btn sm" id="mrbRot">🔄 ${L('หมุน', 'Rotate')}</button>` : ''}
          ${sel.cat.protected
            ? `<span class="tag">🔒 ${L('ตู้หลักห้ามลบ', 'Protected')}</span>`
            : `<button type="button" class="btn sm danger" id="mrbStore">📦 ${L('เก็บเข้าคลัง', 'Store')}</button>`}
          <button type="button" class="btn sm ghost" id="mrbDoneSel">✓</button>
        </div>
      </div>` : ''}
      <div class="mrb-box">
        <div class="mrb-head">
          <div class="mrb-tabs">
            <button type="button" class="${tab === 'furniture' ? 'on' : ''}" data-mrb-tab="furniture">🛋️ ${L('เฟอร์นิเจอร์', 'Items')}</button>
            <button type="button" class="${tab === 'floor' ? 'on' : ''}" data-mrb-tab="floor">🪵 ${L('พื้น', 'Floor')}</button>
            <button type="button" class="${tab === 'wall' ? 'on' : ''}" data-mrb-tab="wall">🎨 ${L('ผนัง', 'Wall')}</button>
            <button type="button" class="${tab === 'window' ? 'on' : ''}" data-mrb-tab="window">🪟 ${L('หน้าต่าง', 'Window')}</button>
            <button type="button" class="${tab === 'info' ? 'on' : ''}" data-mrb-tab="info">⚙️ ${L('ตั้งชื่อบ้าน', 'House')}</button>
          </div>
          <div class="row" style="gap:6px">
            <button type="button" class="btn sm ghost" id="mrbCancel">✕ ${L('ยกเลิก', 'Cancel')}</button>
            <button type="button" class="btn sm primary" id="mrbSave">💾 ${L('บันทึกห้อง', 'Save')}</button>
          </div>
        </div>
        ${listHtml()}
      </div>`;
    hydrate3DPreviews(panel, byCode, 80);
  };

  panel.addEventListener('click', async (e) => {
    const tb = e.target.closest('[data-mrb-tab]');
    if (tb) { tab = tb.dataset.mrbTab; activePlaceCode = null; eng.setPlacingCode(null); paint(); return; }

    const pl = e.target.closest('[data-mrb-place]');
    if (pl && !pl.disabled) {
      const code = pl.dataset.mrbPlace;
      activePlaceCode = activePlaceCode === code ? null : code;
      eng.setPlacingCode(activePlaceCode);
      if (activePlaceCode) toast(`✨ ${L('แตะช่องสีเขียวบนพื้นเพื่อวางไอเทม', 'Tap a green grid tile to place')}`, 'info', 2000);
      paint();
      return;
    }

    const st = e.target.closest('[data-mrb-style]');
    if (st) {
      const [kind, code] = st.dataset.mrbStyle.split(':');
      eng.setRoomStyle({ [`${kind}_code`]: code });
      paint();
      return;
    }

    if (e.target.closest('#mrbRot')) {
      if (!eng.rotateSelected()) toast(L('หมุนไม่ได้ พื้นที่ติดขอบหรือชนของอื่น', 'Cannot rotate here (blocked)'), 'bad', 1800);
      paint();
      return;
    }
    if (e.target.closest('#mrbStore')) {
      const res = eng.storeSelected();
      if (res === 'protected') toast(L('ตู้เสื้อผ้าหลักห้ามลบออกจากห้อง (ย้าย/หมุนได้)', 'Master Wardrobe cannot be removed'), 'bad');
      paint();
      return;
    }
    if (e.target.closest('#mrbDoneSel')) { eng.clearSelection(); paint(); return; }

    if (e.target.closest('#mrbCancel')) {
      eng.restoreLayoutSnapshot(backup);
      destroy();
      onClose?.();
      return;
    }
    if (e.target.closest('#mrbSave')) {
      const btn = e.target.closest('#mrbSave');
      btn.disabled = true;
      const snap = eng.getLayoutSnapshot();
      const r = await rpc('room_save_layout', {
        p_floor: snap.floor_code,
        p_wall: snap.wall_code,
        p_window: snap.window_code,
        p_room_name: snap.room_name,
        p_privacy: snap.privacy,
        p_items: snap.placements,
      });
      btn.disabled = false;
      if (!report(r, L('💾 บันทึกการตกแต่งบ้านเรียบร้อยแล้ว!', '💾 House layout saved!'))) return;
      destroy();
      onSaved?.(snap);
      onClose?.();
    }
  });

  panel.addEventListener('input', (e) => {
    if (e.target.id === 'mrbName') eng.setRoomStyle({ room_name: e.target.value });
  });
  panel.addEventListener('change', (e) => {
    if (e.target.id === 'mrbPriv') eng.setRoomStyle({ privacy: e.target.value });
  });

  function destroy() {
    eng.setBuildMode(false);
    panel.remove();
  }

  paint();
  return { refresh: paint, destroy };
}
