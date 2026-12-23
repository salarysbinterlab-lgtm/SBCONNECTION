// js/admin/myroom.js — 🏡 Admin SB House Shop Console (My Room Phase 7 · #0260)
//   จัดการสินค้าในร้านค้า My House (เพิ่ม / แก้ราคาธนบัตรกระต่าย / เปิด-ปิดสินค้า)
import { rpc } from '../core/api.js';
import { L, esc, icon, num, report, modal, $ } from '../core/ui.js';
import { head, table } from './common.js';

const CATS = ['furniture', 'floor', 'wall', 'window', 'rug', 'decor', 'plant', 'light', 'wall_decor', 'hair', 'top', 'bottom', 'shoes', 'hat', 'glasses', 'acc', 'back', 'vibe'];

export default async function myroomAdmin(view) {
  view.innerHTML = head('home', L('ร้านค้า My House (SB House Shop)', 'My House Shop Catalog'),
    `<button class="btn primary" id="mrAddItem">${icon('plus', 16)} ${L('เพิ่มสินค้าใหม่', 'Add Item')}</button>`)
    + `<p class="muted small">${L('จัดการราคาธนบัตรกระต่าย (💵) และเปิด/ปิดสินค้าแต่งบ้านและแฟชั่นแต่งตัวทั้งหมดใน My Room', 'Manage Bunny Bucks prices and toggle availability for all My Room furniture & fashion items')}</p>
      <div class="row wrap" style="gap:8px;margin-bottom:10px">
        <input class="input sm" id="mrFiltQ" placeholder="🔍 ${L('ค้นหารหัส / ชื่อสินค้า…', 'Search code / name…')}" style="max-width:260px">
        <select class="input sm" id="mrFiltCat" style="width:auto"><option value="">${L('ทุกหมวดหมู่', 'All categories')}</option>${CATS.map((c) => `<option value="${c}">${c}</option>`).join('')}</select>
      </div>
      <div class="card pad" id="mrCatTbl"><div class="skel" style="height:220px"></div></div>`;

  let items = [];
  const paint = () => {
    const q = ($('#mrFiltQ', view)?.value || '').trim().toLowerCase();
    const cat = $('#mrFiltCat', view)?.value || '';
    const rows = items.filter((it) => (!cat || it.category === cat) && (!q || it.code.includes(q) || (it.name_th || '').toLowerCase().includes(q)));
    $('#mrCatTbl', view).innerHTML = table(
      [L('รหัส', 'Code'), L('หมวด', 'Category'), L('ชื่อสินค้า', 'Name'), L('ราคา (💵)', 'Price'), L('สถานะ', 'Status'), ''],
      rows.map((it) => [
        `<code>${esc(it.code)}</code>${it.protected ? ' <span class="tag">🔒</span>' : ''}`,
        `<span class="tag">${esc(it.category)}</span>`,
        `<b>${esc(it.name_th)}</b><br><small class="muted">${esc(it.name_en || '')}</small>`,
        `<b>💵 ${num(it.price)}</b>`,
        `<span class="tag ${it.active ? 'ok' : ''}">${it.active ? L('เปิดขาย', 'Active') : L('ปิดขาย', 'Hidden')}</span>`,
        `<button class="btn sm" data-mred="${esc(it.code)}">${icon('edit', 13)}</button>`,
      ]),
      L('ไม่พบสินค้า', 'No items found')
    );
  };

  const load = async () => {
    const r = await rpc('adm_room_catalog_all');
    if (!report(r) || !view.isConnected) return;
    items = r.data.items || [];
    paint();
  };

  const openEdit = (it = {}) => {
    modal({
      title: it.code ? L(`แก้ไขสินค้า: ${it.code}`, `Edit Item: ${it.code}`) : L('เพิ่มสินค้า My House ใหม่', 'New My House Item'),
      body: `<form id="mrif" class="stack" style="gap:10px">
        <div class="row wrap" style="gap:10px">
          <label class="f grow"><span>${L('รหัสสินค้า (a-z, 0-9, _) *', 'Code *')}</span><input class="input" name="code" value="${esc(it.code || '')}" ${it.code ? 'readonly' : ''} required></label>
          <label class="f"><span>${L('หมวดหมู่', 'Category')}</span><select class="input" name="category" ${it.code ? 'disabled' : ''}>${CATS.map((c) => `<option value="${c}" ${it.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        </div>
        <label class="f"><span>${L('ชื่อภาษาไทย *', 'Name (TH) *')}</span><input class="input" name="name_th" value="${esc(it.name_th || '')}" required></label>
        <label class="f"><span>${L('ชื่อภาษาอังกฤษ', 'Name (EN)')}</span><input class="input" name="name_en" value="${esc(it.name_en || '')}"></label>
        <div class="row wrap" style="gap:10px">
          <label class="f grow"><span>💵 ${L('ราคาธนบัตรกระต่าย', 'Price (Bunny Bucks)')}</span><input class="input" type="number" name="price" min="0" max="100000" value="${it.price ?? 200}"></label>
          <label class="f" style="width:110px"><span>${L('ลำดับเรียง', 'Sort')}</span><input class="input" type="number" name="sort_order" value="${it.sort_order ?? 100}"></label>
        </div>
        <label class="check f"><input type="checkbox" name="active" ${it.active !== false ? 'checked' : ''}> ${L('เปิดขายในร้านค้า', 'Active in Shop')}</label>
      </form>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost' }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
        const f = m.querySelector('#mrif');
        const payload = {
          code: f.code.value.trim(),
          category: it.category || f.category.value,
          name_th: f.name_th.value.trim(),
          name_en: f.name_en.value.trim(),
          price: Number(f.price.value || 0),
          sort_order: Number(f.sort_order.value || 100),
          active: f.active.checked,
        };
        const r = await rpc('adm_room_item_save', { p_item: payload });
        if (!report(r, L('บันทึกสินค้าแล้ว!', 'Item saved!'))) return false;
        load(); return true;
      } }],
    });
  };

  view.addEventListener('input', (e) => { if (e.target.id === 'mrFiltQ') paint(); });
  view.addEventListener('change', (e) => { if (e.target.id === 'mrFiltCat') paint(); });
  view.addEventListener('click', (e) => {
    if (e.target.closest('#mrAddItem')) return openEdit({});
    const ed = e.target.closest('[data-mred]');
    if (ed) return openEdit(items.find((x) => x.code === ed.dataset.mred));
  });
  load();
}
