// js/admin/content.js — จัดการ ข่าว / ภารกิจ / ของรางวัล (ฟอร์มเดียวกัน ต่างแค่ช่อง)
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, report, modal, confirmBox, $ } from '../core/ui.js';
import { head, table, fields, readFields, wireUploads } from './common.js';

const STATUS = () => [['active', L('เผยแพร่', 'Active')], ['draft', L('ฉบับร่าง', 'Draft')], ['archived', L('เก็บแล้ว', 'Archived')]];
const SCHEMA = {
  news: () => [
    { k: 'title', label: L('หัวข้อ (ไทย)', 'Title (Thai)'), req: true }, { k: 'title_en', label: L('หัวข้อ (อังกฤษ)', 'Title (English)') },
    { k: 'body', label: L('เนื้อหา (ไทย)', 'Body (Thai)'), type: 'textarea' }, { k: 'body_en', label: L('เนื้อหา (อังกฤษ)', 'Body (English)'), type: 'textarea' },
    { k: 'image_file', label: L('รูปประกอบ', 'Image'), type: 'image', kind: 'news' },
    { k: 'points', label: L('แต้มเมื่ออ่าน (0 = ประกาศทั่วไป ขึ้นป้าย "ประกาศ")', 'Points for reading (0 = plain announcement)'), type: 'number', def: 0 },
    { k: 'pinned', label: L('ปักหมุดไว้บนสุด', 'Pin to top'), type: 'bool' },
    { k: 'publish_at', label: L('เผยแพร่เมื่อ', 'Publish at'), type: 'datetime' }, { k: 'expire_at', label: L('หมดอายุ (ไม่บังคับ)', 'Expires (optional)'), type: 'datetime' },
    { k: 'status', label: L('สถานะ', 'Status'), type: 'select', opts: STATUS(), def: 'active' },
  ],
  mission: () => [
    { k: 'title', label: L('ชื่อภารกิจ (ไทย)', 'Title (Thai)'), req: true }, { k: 'title_en', label: L('ชื่อภารกิจ (อังกฤษ)', 'Title (English)') },
    { k: 'detail', label: L('รายละเอียด (ไทย)', 'Details (Thai)'), type: 'textarea' }, { k: 'detail_en', label: L('รายละเอียด (อังกฤษ)', 'Details (English)'), type: 'textarea' },
    { k: 'image_file', label: L('รูปประกอบ', 'Image'), type: 'image', kind: 'mission' },
    { k: 'link_url', label: L('ลิงก์ (ไม่บังคับ)', 'Link (optional)') },
    { k: 'points', label: L('แต้มที่ได้', 'Points'), type: 'number', def: 10, req: true },
    { k: 'max_per_user', label: L('ทำได้กี่ครั้ง/คน', 'Times per person'), type: 'number', def: 1 },
    { k: 'needs_evidence', label: L('ต้องแนบรูปหลักฐาน', 'Requires photo evidence'), type: 'bool', def: true },
    { k: 'needs_approval', label: L('ต้องให้แอดมินอนุมัติ', 'Requires admin approval'), type: 'bool', def: true },
    { k: 'start_at', label: L('เริ่ม (ไม่บังคับ)', 'Starts (optional)'), type: 'datetime' }, { k: 'end_at', label: L('สิ้นสุด (ไม่บังคับ)', 'Ends (optional)'), type: 'datetime' },
    { k: 'status', label: L('สถานะ', 'Status'), type: 'select', opts: STATUS(), def: 'active' },
  ],
  reward: () => [
    { k: 'name', label: L('ชื่อของรางวัล (ไทย)', 'Name (Thai)'), req: true }, { k: 'name_en', label: L('ชื่อของรางวัล (อังกฤษ)', 'Name (English)') },
    { k: 'detail', label: L('รายละเอียด (ไทย)', 'Details (Thai)'), type: 'textarea' }, { k: 'detail_en', label: L('รายละเอียด (อังกฤษ)', 'Details (English)'), type: 'textarea' },
    { k: 'image_file', label: L('รูปของรางวัล', 'Image'), type: 'image', kind: 'reward' },
    { k: 'cost', label: L('ใช้แต้ม', 'Cost (points)'), type: 'number', req: true }, { k: 'stock', label: L('จำนวนคงเหลือ', 'Stock'), type: 'number', def: 0 },
    { k: 'sort', label: L('ลำดับแสดง', 'Sort order'), type: 'number', def: 0 },
    { k: 'status', label: L('สถานะ', 'Status'), type: 'select', opts: STATUS(), def: 'active' },
  ],
};
const TITLE = () => ({ news: [L('ข่าวสารและประกาศ', 'News & announcements'), 'news'], mission: [L('ภารกิจ', 'Missions'), 'target'], reward: [L('ของรางวัล', 'Rewards'), 'gift'] });

export default async function content(view, kind) {
  const [title, ic] = TITLE()[kind];
  view.innerHTML = head(ic, title, `<button class="btn primary" id="add">${icon('plus', 18)} ${L('เพิ่มใหม่', 'Add new')}</button>`) + `
    <div class="toolbar"><select class="input" id="st"><option value="">${L('ทุกสถานะ', 'All statuses')}</option>${STATUS().map(([v, t]) => `<option value="${v}" ${v === 'active' ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="card pad" id="list"><div class="skel"></div></div>`;
  let items = [];
  const load = async () => {
    const r = await rpc('adm_content_list', { p_kind: kind, p_status: $('#st', view).value || null });
    if (!report(r) || !view.isConnected) return;
    items = r.data.items;
    const tag = (s) => `<span class="tag ${s === 'active' ? 'ok' : s === 'draft' ? 'warn' : ''}">${esc(STATUS().find((x) => x[0] === s)?.[1] || s)}</span>`;
    const img = (x) => x.image ? `<img class="thumb" src="${esc(x.image)}" alt="">` : `<span class="thumb" style="display:inline-grid;place-items:center">${icon(ic, 18)}</span>`;
    const act = (x) => `<button class="btn sm" data-e="${x.id}">${icon('edit', 14)}</button>${x.status !== 'archived' ? ` <button class="btn sm ghost" data-x="${x.id}" title="${L('เก็บ', 'Archive')}">${icon('archive', 14)}</button>` : ''}`;
    $('#list', view).innerHTML =
      kind === 'news' ? table(['', L('หัวข้อ', 'Title'), L('แต้ม', 'Pts'), L('คนอ่าน', 'Reads'), L('เผยแพร่', 'Published'), L('สถานะ', 'Status'), ''],
        items.map((x) => [img(x), `${x.pinned ? icon('pin', 14) + ' ' : ''}<b>${esc(x.title)}</b>`, num(x.points), num(x.reads), date(x.publish_at), tag(x.status), act(x)]))
      : kind === 'mission' ? table(['', L('ภารกิจ', 'Mission'), L('แต้ม', 'Pts'), L('สำเร็จ', 'Done'), L('รอตรวจ', 'Pending'), L('สิ้นสุด', 'Ends'), L('สถานะ', 'Status'), ''],
        items.map((x) => [img(x), `<b>${esc(x.title)}</b>`, num(x.points), num(x.approved), x.pending ? `<a href="#/submissions" class="tag warn">${num(x.pending)}</a>` : '0', x.end_at ? date(x.end_at) : '-', tag(x.status), act(x)]))
      : table(['', L('ของรางวัล', 'Reward'), L('แต้ม', 'Cost'), L('คงเหลือ', 'Stock'), L('แลกแล้ว', 'Redeemed'), L('สถานะ', 'Status'), ''],
        items.map((x) => [img(x), `<b>${esc(x.name)}</b>`, num(x.cost), num(x.stock), num(x.redeemed), tag(x.status), act(x)]));
  };
  const edit = async (x) => {
    const schema = SCHEMA[kind]();
    await modal({
      title: x ? L('แก้ไข', 'Edit') : L('เพิ่มใหม่', 'Add new'), wide: true,
      body: `<form id="cf">${fields(schema, x || {})}</form>`,
      onOpen: (box) => wireUploads(box),
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (box) => {
        const data = readFields(box, schema);
        if (x) data.id = x.id;
        const r = await rpc('adm_content_save', { p_kind: kind, p_data: data });
        if (!report(r, L('บันทึกแล้ว', 'Saved'))) return false;
        load(); return true;
      } }],
    });
  };
  view.addEventListener('change', (e) => { if (e.target.id === 'st') load(); });
  view.addEventListener('click', async (e) => {
    if (e.target.closest('#add')) return edit(null);
    const eb = e.target.closest('[data-e]'); if (eb) return edit(items.find((x) => x.id === Number(eb.dataset.e)));
    const xb = e.target.closest('[data-x]');
    if (xb && await confirmBox(L('เก็บรายการนี้?', 'Archive this item?'), L('ผู้ใช้จะไม่เห็นอีก แต่ประวัติยังอยู่ครบ', 'Users will no longer see it; history is kept'), L('เก็บ', 'Archive'))) {
      if (report(await rpc('adm_content_archive', { p_kind: kind, p_id: Number(xb.dataset.x) }), L('เก็บแล้ว', 'Archived'))) load();
    }
  });
  load();
}
