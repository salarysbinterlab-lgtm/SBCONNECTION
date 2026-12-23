// js/admin/myroom.js — 🏡 Admin SB House Shop Console (My Room Phase 7 · #0260 · 3D Phase 1 · #0271)
//   จัดการสินค้าในร้านค้า My House (เพิ่ม / แก้ราคาธนบัตรกระต่าย / เปิด-ปิดสินค้า)
//   #0285 (Pack D · D7): ระดับหายาก · Limited (จำนวน/ขายไปแล้ว) · วันเริ่ม-หมดเขตขาย · รายการในชุดเซ็ต · ปุ่มเปิด/ปิดขายด่วน · ของเคลื่อนไหว (proc)
//   #0271: เลือกโมเดล 3D + ย้อมสีแต่ละส่วนของของแต่งบ้าน พร้อมรูปพรีวิว 3D สด · แสดงสถานะโมเดลของทุกสินค้า
import { rpc } from '../core/api.js';
import { L, esc, icon, num, report, modal, $ } from '../core/ui.js';
import { head, table } from './common.js';
import { M3D, TINT_SLOTS, SLOT_TH, PALETTE, ACT_TH, LEGACY_KIND, modelDefOf, legacyInteract } from '../core/room_models.js';
import { has3DPreview, hydrate3DPreviews, preview3D } from '../core/room3d_preview.js';

const CATS = ['furniture', 'floor', 'wall', 'window', 'rug', 'decor', 'plant', 'light', 'wall_decor', 'hair', 'top', 'bottom', 'shoes', 'hat', 'glasses', 'acc', 'back', 'vibe', 'makeup', 'set'];
const RAR = () => [['common', '⚪ ' + L('ธรรมดา', 'Common')], ['rare', '🔷 ' + L('หายาก', 'Rare')], ['epic', '💜 ' + L('มหากาพย์', 'Epic')], ['legendary', '🌟 ' + L('ตำนาน', 'Legendary')]];
const RAR_HINT = { common: '5,000–15,000', rare: '20,000–60,000', epic: '80,000–200,000', legendary: '250,000–500,000' };
const toLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); if (isNaN(d)) return ''; const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; };
const fromLocal = (v) => { if (!v) return ''; const d = new Date(v); return isNaN(d) ? '' : d.toISOString(); };
const HOUSE = new Set(['furniture', 'rug', 'decor', 'plant', 'light', 'wall_decor']);
const SUBS = ['', 'bedroom', 'living', 'kitchen', 'office', 'bath', 'fun'];
const DEFAULT_SLOT_HEX = { fabric: '#f8a29d', fabric2: '#cb9390', sheet: '#fcffff', wood: '#f3caa7', wood2: '#d6b293', metal: '#dee9ec', dark: '#95a6a6', paint: '#ffffff', plant: '#76e9c6', glass: '#d9eae2', shade: '#fff5c8', fur: '#d1b393', main: '#14b8a6' };

function modelTag(it) {
  const meta = it.asset_meta || {};
  if (meta.retired) return `<span class="tag" title="${esc(L('ปลดออกตอนย้ายเป็น 3D (คืนเงินแล้ว)', 'Retired for 3D (refunded)'))}">🗄️ ${L('ปลดแล้ว', 'Retired')}</span>`;
  if (!HOUSE.has(it.category) && !['floor', 'wall', 'window'].includes(it.category)) return '<span class="muted small">—</span>';
  const def = modelDefOf(it);
  if (!def) return `<span class="tag warn">⚠️ ${L('ไม่มีโมเดล 3D', 'No 3D model')}</span>`;
  const launch = meta.launch === '3d' ? ` <span class="tag">${L('รอห้อง 3D', '3D launch')}</span>` : '';
  return `<code>${esc(meta.m3d || it.category)}</code>${launch}`;
}

export default async function myroomAdmin(view) {
  view.innerHTML = head('home', L('ร้านค้า My House (SB House Shop)', 'My House Shop Catalog'),
    `<button class="btn primary" id="mrAddItem">${icon('plus', 16)} ${L('เพิ่มสินค้าใหม่', 'Add Item')}</button>`)
    + `<p class="muted small">${L('จัดการราคาธนบัตรกระต่าย (💵) เปิด/ปิดสินค้า และเลือกโมเดล 3D + สีของของแต่งบ้าน', 'Manage Bunny Bucks prices, availability, and the 3D model + colours of home items')}</p>
      <div class="row wrap" style="gap:8px;margin-bottom:10px">
        <input class="input sm" id="mrFiltQ" placeholder="🔍 ${L('ค้นหารหัส / ชื่อสินค้า…', 'Search code / name…')}" style="max-width:260px">
        <select class="input sm" id="mrFiltCat" style="width:auto"><option value="">${L('ทุกหมวดหมู่', 'All categories')}</option>${CATS.map((c) => `<option value="${c}">${c}</option>`).join('')}</select>
        <select class="input sm" id="mrFiltSt" style="width:auto">
          <option value="">${L('ทุกสถานะ', 'All status')}</option>
          <option value="on">${L('เปิดขาย', 'Active')}</option>
          <option value="off">${L('ปิดขาย', 'Hidden')}</option>
          <option value="3d">${L('รอห้อง 3D', 'Waiting 3D launch')}</option>
          <option value="retired">${L('ปลดแล้ว', 'Retired')}</option>
          <option value="limited">⏳ Limited</option>
          <option value="soldout">${L('ขายหมด', 'Sold out')}</option>
        </select>
        <select class="input sm" id="mrFiltRar" style="width:auto"><option value="">${L('ทุกระดับ', 'All rarities')}</option>${RAR().map(([k, lb]) => `<option value="${k}">${lb}</option>`).join('')}</select>
      </div>
      <div class="card pad" id="mrCatTbl"><div class="skel" style="height:220px"></div></div>`;

  let items = [];
  let byCode = new Map();
  const paint = () => {
    const q = ($('#mrFiltQ', view)?.value || '').trim().toLowerCase();
    const cat = $('#mrFiltCat', view)?.value || '';
    const st = $('#mrFiltSt', view)?.value || '';
    const rows = items.filter((it) => {
      const m = it.asset_meta || {};
      if (cat && it.category !== cat) return false;
      if (q && !(it.code.includes(q) || (it.name_th || '').toLowerCase().includes(q))) return false;
      if (st === 'on' && !it.active) return false;
      if (st === 'off' && it.active) return false;
      if (st === '3d' && m.launch !== '3d') return false;
      if (st === 'retired' && !m.retired) return false;
      if (st === 'limited' && !(it.limited || it.stock != null || it.sale_end)) return false;
      if (st === 'soldout' && !(it.stock != null && it.sold >= it.stock)) return false;
      const rr = $('#mrFiltRar', view)?.value || '';
      if (rr && (it.rarity || 'common') !== rr) return false;
      return true;
    });
    $('#mrCatTbl', view).innerHTML = table(
      ['', L('รหัส', 'Code'), L('หมวด', 'Category'), L('ชื่อสินค้า', 'Name'), L('โมเดล 3D', '3D Model'), L('ระดับ', 'Rarity'), L('ราคา (💵)', 'Price'), L('Limited', 'Limited'), L('สถานะ', 'Status'), ''],
      rows.map((it) => [
        has3DPreview(it) ? `<img data-p3d="${esc(it.code)}" alt="" width="44" height="44" style="display:block;border-radius:8px;background:var(--surface-2,#f4f1ea)" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">` : '',
        `<code>${esc(it.code)}</code>${it.protected ? ' <span class="tag">🔒</span>' : ''}`,
        `<span class="tag">${esc(it.category)}</span>`,
        `<b>${esc(it.name_th)}</b><br><small class="muted">${esc(it.name_en || '')}</small>`,
        modelTag(it),
        `<span class="tag">${(RAR().find(([k]) => k === (it.rarity || 'common')) || RAR()[0])[1]}</span>`,
        `<b>💵 ${num(it.price)}</b>`,
        it.stock != null || it.sale_end || it.limited
          ? `<small>${it.stock != null ? `${num(it.sold || 0)}/${num(it.stock)}` : '∞'}${it.sale_end ? `<br>⏰ ${esc(toLocal(it.sale_end).replace('T', ' '))}` : ''}</small>`
          : '<span class="muted small">—</span>',
        `<button type="button" class="tag ${it.active ? 'ok' : ''}" data-mrtog="${esc(it.code)}" title="${L('กดเพื่อเปิด/ปิดขายทันที', 'Click to toggle')}" style="cursor:pointer;border:0">${it.active ? '🟢 ' + L('เปิดขาย', 'Active') : '⚫ ' + L('ปิดขาย', 'Hidden')}</button>`,
        `<button class="btn sm" data-mred="${esc(it.code)}">${icon('edit', 13)}</button>`,
      ]),
      L('ไม่พบสินค้า', 'No items found')
    );
    hydrate3DPreviews($('#mrCatTbl', view), byCode, 88);
  };

  const load = async () => {
    const r = await rpc('adm_room_catalog_all');
    if (!report(r) || !view.isConnected) return;
    items = r.data.items || [];
    byCode = new Map(items.map((it) => [it.code, it]));
    paint();
  };

  const modelOptions = (it, cur) => {
    const lockGrid = it.code ? [it.grid_w, it.grid_h] : null;
    return Object.entries(M3D)
      .filter(([, d]) => (d.proc !== 'bunnyPlush') && (!lockGrid || (d.grid[0] === lockGrid[0] && d.grid[1] === lockGrid[1])))
      .map(([id, d]) => `<option value="${id}" ${id === cur ? 'selected' : ''}>${id} · ${d.grid.join('×')}${d.act.length ? ' · ' + d.act.map((a) => ACT_TH[a] || a).join('/') : ''}</option>`)
      .join('');
  };

  const openEdit = (it = {}) => {
    const meta = it.asset_meta || {};
    const state = { m3d: meta.m3d || '', tint: { ...(meta.tint || {}) } };
    let previewTimer = 0;

    const tintFields = () => {
      const def = M3D[state.m3d];
      if (!def) return `<p class="muted small">${L('เลือกโมเดลก่อน แล้วจะย้อมสีได้', 'Pick a model to edit colours')}</p>`;
      return `<div class="row wrap" style="gap:8px">${def.tint.map((sl) => `
        <label class="f" style="width:118px"><span>${esc(L(SLOT_TH[sl] || sl, sl))}</span>
          <input class="input" type="color" data-tint="${sl}" value="${esc(state.tint[sl] || DEFAULT_SLOT_HEX[sl] || '#ffffff')}" style="height:36px;padding:2px">
        </label>`).join('')}</div>
        <div class="row wrap" style="gap:4px;margin-top:6px">${Object.entries(PALETTE).map(([k, hex]) =>
          `<button type="button" class="chip sm" data-pal="${hex}" title="${k}" style="background:${hex};width:22px;height:22px;padding:0;border:1px solid #0002"></button>`).join('')}</div>
        <small class="muted">${L('กดจุดสีเพื่อใส่ในช่องสีที่เลือกล่าสุด', 'Click a swatch to fill the last focused colour slot')}</small>`;
    };

    const houseBlock = HOUSE.has(it.category || 'furniture') ? `
      <fieldset class="card pad" style="gap:10px;display:grid" id="mr3d">
        <legend><b>🧱 ${L('โมเดล 3D และสี', '3D model & colours')}</b></legend>
        <div class="row" style="gap:12px;align-items:flex-start">
          <img id="mrPrev" alt="" width="120" height="120" style="border-radius:12px;background:#f4f1ea;flex:none" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
          <div class="grow stack" style="gap:8px">
            <label class="f"><span>${L('โมเดล', 'Model')}${it.code ? ` <small class="muted">(${L('ขนาดต้องเท่าเดิม', 'same size only')} ${it.grid_w}×${it.grid_h})</small>` : ''}</span>
              <select class="input" name="m3d"><option value="">—</option>${modelOptions(it, state.m3d)}</select></label>
            <label class="f"><span>${L('หมวดย่อย', 'Sub-category')}</span>
              <select class="input" name="sub">${SUBS.map((s) => `<option value="${s}" ${(meta.sub || '') === s ? 'selected' : ''}>${s || '—'}</option>`).join('')}</select></label>
          </div>
        </div>
        <div id="mrTints">${tintFields()}</div>
        <small class="muted" id="mrInfo"></small>
      </fieldset>` : '';

    modal({
      title: it.code ? L(`แก้ไขสินค้า: ${it.code}`, `Edit Item: ${it.code}`) : L('เพิ่มสินค้า My House ใหม่', 'New My House Item'),
      wide: true,
      body: `<form id="mrif" class="stack" style="gap:10px">
        <div class="row wrap" style="gap:10px">
          <label class="f grow"><span>${L('รหัสสินค้า (a-z, 0-9, _) *', 'Code *')}</span><input class="input" name="code" value="${esc(it.code || '')}" ${it.code ? 'readonly' : ''} required></label>
          <label class="f"><span>${L('หมวดหมู่', 'Category')}</span><select class="input" name="category" ${it.code ? 'disabled' : ''}>${CATS.map((c) => `<option value="${c}" ${it.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        </div>
        <label class="f"><span>${L('ชื่อภาษาไทย *', 'Name (TH) *')}</span><input class="input" name="name_th" value="${esc(it.name_th || '')}" required></label>
        <label class="f"><span>${L('ชื่อภาษาอังกฤษ', 'Name (EN)')}</span><input class="input" name="name_en" value="${esc(it.name_en || '')}"></label>
        <div class="row wrap" style="gap:10px">
          <label class="f grow"><span>💵 ${L('ราคาธนบัตรกระต่าย', 'Price (Bunny Bucks)')}</span><input class="input" type="number" name="price" min="0" max="10000000" value="${it.price ?? 5000}"></label>
          <label class="f"><span>${L('ระดับความหายาก', 'Rarity')}</span><select class="input" name="rarity">${RAR().map(([k, lb]) => `<option value="${k}" ${(it.rarity || 'common') === k ? 'selected' : ''}>${lb}</option>`).join('')}</select>
            <small class="muted" id="mrRarHint">${L('ราคาแนะนำ', 'Suggested')}: ${RAR_HINT[it.rarity || 'common']}</small></label>
          <label class="f" style="width:110px"><span>${L('ลำดับเรียง', 'Sort')}</span><input class="input" type="number" name="sort_order" value="${it.sort_order ?? 100}"></label>
        </div>
        <fieldset class="card pad" style="display:grid;gap:8px">
          <legend><b>⏳ ${L('Limited / ช่วงเวลาขาย', 'Limited / sale window')}</b></legend>
          <label class="check f"><input type="checkbox" name="limited" ${it.limited ? 'checked' : ''}> ${L('ติดป้าย Limited', 'Show Limited badge')}</label>
          <div class="row wrap" style="gap:10px">
            <label class="f" style="width:150px"><span>${L('จำนวนทั้งหมด (ว่าง = ไม่จำกัด)', 'Stock (blank = ∞)')}</span><input class="input" type="number" min="0" name="stock" value="${it.stock ?? ''}"></label>
            <label class="f"><span>${L('ขายไปแล้ว', 'Sold')}</span><input class="input" value="${num(it.sold || 0)}" readonly style="width:90px"></label>
            <label class="f grow"><span>${L('เริ่มขาย (ว่าง = ทันที)', 'Sale starts')}</span><input class="input" type="datetime-local" name="sale_start" value="${toLocal(it.sale_start)}"></label>
            <label class="f grow"><span>${L('หมดเขตขาย (ว่าง = ไม่หมดเขต)', 'Sale ends')}</span><input class="input" type="datetime-local" name="sale_end" value="${toLocal(it.sale_end)}"></label>
          </div>
        </fieldset>
        ${(it.category || '') === 'set' || !it.code ? `<label class="f" id="mrSetBox" ${(it.category || '') === 'set' ? '' : 'hidden'}><span>🎁 ${L('รหัสสินค้าในชุดเซ็ต (คั่นด้วย , )', 'Set item codes (comma separated)')}</span>
          <textarea class="input" name="set_items" rows="2">${esc((it.set_items || []).join(', '))}</textarea></label>` : ''}
        ${houseBlock}
        <label class="check f"><input type="checkbox" name="active" ${it.active !== false ? 'checked' : ''}> ${L('เปิดขายในร้านค้า', 'Active in Shop')}</label>
      </form>`,
      onOpen: (m) => {
        m.querySelector('select[name="rarity"]')?.addEventListener('change', (e) => { const h = m.querySelector('#mrRarHint'); if (h) h.textContent = L('ราคาแนะนำ', 'Suggested') + ': ' + RAR_HINT[e.target.value]; });
        m.querySelector('select[name="category"]')?.addEventListener('change', (e) => { const sb = m.querySelector('#mrSetBox'); if (sb) sb.hidden = e.target.value !== 'set'; });
        const box = m.querySelector('#mr3d');
        if (!box) return;
        let lastSlot = null;
        m.querySelector('select[name="category"]')?.addEventListener('change', (e) => { box.hidden = !HOUSE.has(e.target.value); });
        const refresh = () => {
          clearTimeout(previewTimer);
          previewTimer = setTimeout(async () => {
            const def = M3D[state.m3d];
            const info = m.querySelector('#mrInfo');
            if (info) {
              info.textContent = def
                ? `${L('ขนาด', 'Size')} ${def.grid.join('×')} · ${def.act.length ? def.act.map((a) => ACT_TH[a] || a).join(' / ') : L('ของตกแต่ง', 'decor')}`
                  + (LEGACY_KIND[state.m3d] ? '' : ' · ' + L('ชนิดนี้มีเฉพาะในห้อง 3D — จะเปิดขายได้เมื่อห้อง 3D เปิดใช้', '3D-only: sells after the 3D room launches'))
                : '';
            }
            const img = m.querySelector('#mrPrev');
            if (!def || !img) return;
            const fake = { code: '__prev_' + state.m3d, category: it.category || 'furniture', grid_w: def.grid[0], grid_h: def.grid[1], asset_meta: { m3d: state.m3d, tint: { ...state.tint } } };
            const url = await preview3D(fake, 120, true);
            if (url && img.isConnected) img.src = url;
          }, 120);
        };
        box.addEventListener('change', (e) => {
          if (e.target.name === 'm3d') {
            state.m3d = e.target.value;
            const def = M3D[state.m3d];
            if (def) for (const k of Object.keys(state.tint)) if (!def.tint.includes(k)) delete state.tint[k];
            m.querySelector('#mrTints').innerHTML = tintFields();
            refresh();
          }
        });
        box.addEventListener('focusin', (e) => { if (e.target.dataset.tint) lastSlot = e.target.dataset.tint; });
        box.addEventListener('input', (e) => {
          const sl = e.target.dataset.tint;
          if (sl) { state.tint[sl] = e.target.value; lastSlot = sl; refresh(); }
        });
        box.addEventListener('click', (e) => {
          const pal = e.target.closest('[data-pal]');
          if (!pal) return;
          const def = M3D[state.m3d];
          const sl = lastSlot && def?.tint.includes(lastSlot) ? lastSlot : def?.tint[0];
          if (!sl) return;
          state.tint[sl] = pal.dataset.pal;
          const inp = box.querySelector(`[data-tint="${sl}"]`);
          if (inp) inp.value = pal.dataset.pal;
          refresh();
        });
        refresh();
      },
      actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost' }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
        const f = m.querySelector('#mrif');
        const category = it.category || f.category.value;
        const payload = {
          code: f.code.value.trim(),
          category,
          name_th: f.name_th.value.trim(),
          name_en: f.name_en.value.trim(),
          price: Number(f.price.value || 0),
          sort_order: Number(f.sort_order.value || 100),
          active: f.active.checked,
          rarity: f.rarity.value,
          limited: f.limited.checked,
          stock: f.stock.value === '' ? '' : Math.max(0, Number(f.stock.value)),
          sale_start: fromLocal(f.sale_start.value),
          sale_end: fromLocal(f.sale_end.value),
        };
        if (category === 'set' && f.set_items) payload.set_items = f.set_items.value.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
        if (HOUSE.has(category)) {
          const def = M3D[state.m3d];
          if (!def && !it.code) { report({ ok: false, error: 'E_INVALID' }); return false; }
          if (def) {
            const tint = {};
            for (const sl of def.tint) if (state.tint[sl] && (TINT_SLOTS[sl] || sl === 'main')) tint[sl] = state.tint[sl].toLowerCase();
            payload.asset_meta = { m3d: state.m3d, tint };
            const sub = f.sub?.value || '';
            if (sub) payload.asset_meta.sub = sub;
            if (!it.code) {
              payload.grid_w = def.grid[0];
              payload.grid_h = def.grid[1];
              payload.walkable = !!def.flat;
              payload.wall_only = !!def.wall;
              payload.interact = legacyInteract(def);
              const kind = LEGACY_KIND[state.m3d];
              if (kind) {
                payload.asset_meta.kind = kind;
                payload.asset_meta.c1 = tint[def.tint[0]] || DEFAULT_SLOT_HEX[def.tint[0]];
                payload.asset_meta.c2 = tint[def.tint[1]] || payload.asset_meta.c1;
              } // #0285: ห้อง 3D เปิดใช้แล้ว — ของใหม่ทุกชนิดขายได้ทันที
            }
          }
        }
        const r = await rpc('adm_room_item_save', { p_item: payload });
        if (!report(r, L('บันทึกสินค้าแล้ว!', 'Item saved!'))) return false;
        load(); return true;
      } }],
    });
  };

  view.addEventListener('input', (e) => { if (e.target.id === 'mrFiltQ') paint(); });
  view.addEventListener('change', (e) => { if (['mrFiltCat', 'mrFiltSt', 'mrFiltRar'].includes(e.target.id)) paint(); });
  view.addEventListener('click', (e) => {
    if (e.target.closest('#mrAddItem')) return openEdit({});
    const tg = e.target.closest('[data-mrtog]');
    if (tg) {
      const it = items.find((x) => x.code === tg.dataset.mrtog);
      if (!it) return;
      tg.disabled = true;
      rpc('adm_room_item_save', { p_item: { code: it.code, active: !it.active } }).then((r) => { if (report(r, it.active ? L('ปิดขายแล้ว', 'Hidden') : L('เปิดขายแล้ว', 'Now on sale'))) { it.active = !it.active; paint(); } else tg.disabled = false; });
      return;
    }
    const ed = e.target.closest('[data-mred]');
    if (ed) return openEdit(items.find((x) => x.code === ed.dataset.mred));
  });
  load();
}
