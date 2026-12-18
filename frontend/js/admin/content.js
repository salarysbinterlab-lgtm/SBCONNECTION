// js/admin/content.js — จัดการ ข่าว / ภารกิจ / ของรางวัล (ฟอร์มเดียวกัน ต่างแค่ช่อง)
import { rpc, gas, uploadImage } from '../core/api.js';
import { L, esc, icon, num, date, report, modal, confirmBox, toast, shrinkImage, $ } from '../core/ui.js';
import { head, table, fields, readFields, wireUploads } from './common.js';

const STATUS = () => [['active', L('เผยแพร่', 'Active')], ['draft', L('ฉบับร่าง', 'Draft')], ['archived', L('เก็บแล้ว', 'Archived')]];
const LAYOUTS = () => [
  ['auto', L('อัตโนมัติ (ตามจำนวนรูป)', 'Auto (by count)')],
  ['single', L('รูปเดี่ยวเต็มความกว้าง', 'Single full width')],
  ['grid2', L('2 คอลัมน์ (คู่)', '2-column grid')],
  ['grid3', L('3 คอลัมน์', '3-column grid')],
  ['grid4', L('2x2 (4 รูป)', '2x2 grid (4)')],
  ['grid44', L('4/4 บน-ล่าง (สูงสุด 8 รูป)', '4/4 two-row (up to 8)')],
  ['grid26', L('2×6 โพสเพจแอดมิน (สูงสุด 12 รูป)', '2×6 Admin page post (up to 12)')],
  ['hero', L('รูปใหญ่บน + แถวล่าง', 'Hero top + strip')],
  ['mosaic', L('โมเสก (ซ้ายใหญ่ + ขวาเรียง)', 'Mosaic (left feature)')],
];
const imgThumb = (fid) => !fid ? '' : /^(https?:|img\/)/.test(fid) ? fid : `https://drive.google.com/thumbnail?id=${encodeURIComponent(fid)}&sz=w300`;
const SCHEMA = {
  post: () => [
    { k: 'title', label: L('หัวข้อโพส (ไทย)', 'Post title (Thai)'), req: true }, { k: 'title_en', label: L('หัวข้อโพส (อังกฤษ)', 'Post title (English)') },
    { k: 'body', label: L('ข้อความโพส (เช่น วันนี้คือภาพกิจกรรมเรานะคะ...)', 'Post text'), type: 'textarea' }, { k: 'body_en', label: L('ข้อความโพส (อังกฤษ)', 'Post text (English)'), type: 'textarea' },
    { k: 'image_file', label: L('รูปปกหลัก (กรณีมีรูปเดียว)', 'Cover image'), type: 'image', kind: 'news' },
    { k: 'layout', label: L('รูปแบบจัดวางรูปภาพ (แนะนำ 2×6 สำหรับหลายรูป)', 'Photo layout (2×6 recommended)'), type: 'select', opts: LAYOUTS(), def: 'grid26', extra: true },
    { k: 'link_url', label: L('ลิงก์แนบ (ไม่บังคับ)', 'Attached link (optional)'), extra: true },
    { k: 'publish_at', label: L('เผยแพร่เมื่อ', 'Publish at'), type: 'datetime' }, { k: 'expire_at', label: L('หมดอายุ (ไม่บังคับ)', 'Expires (optional)'), type: 'datetime' },
    { k: 'status', label: L('สถานะ', 'Status'), type: 'select', opts: STATUS(), def: 'active' },
  ],
  news: () => [
    { k: 'title', label: L('หัวข้อข่าว (ไทย)', 'Title (Thai)'), req: true }, { k: 'title_en', label: L('หัวข้อข่าว (อังกฤษ)', 'Title (English)') },
    { k: 'body', label: L('เนื้อหาข่าว (ไทย)', 'Body (Thai)'), type: 'textarea' }, { k: 'body_en', label: L('เนื้อหาข่าว (อังกฤษ)', 'Body (English)'), type: 'textarea' },
    { k: 'image_file', label: L('รูปปกข่าว', 'Cover image'), type: 'image', kind: 'news' },
    { k: 'layout', label: L('รูปแบบการจัดวางภาพ (กรณีหลายรูป)', 'Image layout (multi-photo)'), type: 'select', opts: LAYOUTS(), def: 'auto', extra: true },
    { k: 'link_url', label: L('ลิงก์ภายนอก (กดเปิดลิงก์รับแต้มทันที)', 'External link (instant points on click)'), extra: true },
    { k: 'points', label: L('แต้มเมื่ออ่านครบเวลา', 'Points for reading'), type: 'number', def: 5 },
    { k: 'read_sec', label: L('เวลาอ่านขั้นต่ำก่อนได้แต้ม (วินาที · ค่าเริ่ม 20 วิ)', 'Min read seconds (default 20s)'), type: 'number', def: 20, extra: true },
    { k: 'requires_ack', label: L('ต้องให้พนักงานกด "รับทราบ" (เปิดครั้งแรกจะแจ้งเตือนทุกคน)', 'Require "Acknowledge" (turning it on notifies everyone)'), type: 'bool' },
    { k: 'publish_at', label: L('เผยแพร่เมื่อ', 'Publish at'), type: 'datetime' }, { k: 'expire_at', label: L('หมดอายุ (ไม่บังคับ)', 'Expires (optional)'), type: 'datetime' },
    { k: 'status', label: L('สถานะ', 'Status'), type: 'select', opts: STATUS(), def: 'active' },
  ],
  mission: () => [
    { k: 'title', label: L('ชื่อภารกิจ (ไทย)', 'Title (Thai)'), req: true }, { k: 'title_en', label: L('ชื่อภารกิจ (อังกฤษ)', 'Title (English)') },
    { k: 'detail', label: L('รายละเอียด (ไทย)', 'Details (Thai)'), type: 'textarea' }, { k: 'detail_en', label: L('รายละเอียด (อังกฤษ)', 'Details (English)'), type: 'textarea' },
    { k: 'image_file', label: L('รูปประกอบ', 'Image'), type: 'image', kind: 'mission' },
    { k: 'link_url', label: L('ลิงก์ (ไม่บังคับ)', 'Link (optional)') },
    { k: 'points', label: L('แต้มที่ได้', 'Points'), type: 'number', def: 10, req: true },
    { k: 'max_per_user', label: L('ทำได้กี่ครั้ง/คน (ต่อรอบ)', 'Times per person (per round)'), type: 'number', def: 1 },
    { k: 'period', label: L('รอบทำซ้ำ', 'Repeats'), type: 'select', def: 'once', extra: true,
      opts: [['once', L('ครั้งเดียว (ไม่รีเซ็ต)', 'Once (no reset)')], ['daily', L('รายวัน (รีเซ็ตเที่ยงคืน)', 'Daily (resets at midnight)')], ['weekly', L('รายสัปดาห์ (รีเซ็ตวันจันทร์)', 'Weekly (resets Monday)')], ['monthly', L('รายเดือน (รีเซ็ตวันที่ 1)', 'Monthly (resets on the 1st)')]] },
    { k: 'dept_id', label: L('ภารกิจทีม: เฉพาะแผนก (ว่าง = ทุกคน)', 'Team mission: department only (empty = everyone)'), type: 'select', def: '', extra: true, opts: [] },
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
const TITLE = () => ({ post: [L('โพสหน้าแรก (สไตล์เพจ · แสดง 1 โพสล่าสุดบนสุด)', 'Home Page Posts (latest 1 shown on top)'), 'pin'], news: [L('ข่าวสาร (NEWS)', 'News'), 'news'], mission: [L('ภารกิจ', 'Missions'), 'target'], reward: [L('ของรางวัล', 'Rewards'), 'gift'] });

export default async function content(view, kind) {
  const [title, ic] = TITLE()[kind];
  const apiKind = kind === 'post' ? 'news' : kind;
  view.innerHTML = head(ic, title, `<button class="btn primary" id="add">${icon('plus', 18)} ${kind === 'post' ? L('สร้างโพสใหม่', 'New post') : L('เพิ่มใหม่', 'Add new')}</button>`) + `
    ${kind === 'post' ? `<p class="muted small" style="margin:-4px 0 10px">${L('โพสล่าสุดที่สถานะ "เผยแพร่" จะแสดง 1 โพสบนสุดใต้โน้ตหน้าแรก (รองรับรูปสูงสุด 12 รูป เรียง 2×6 และกด React ได้)', 'The latest Active post appears at the very top under Notes (up to 12 photos in 2×6 grid + reactions)')}</p>` : ''}
    <div class="toolbar"><select class="input" id="st"><option value="">${L('ทุกสถานะ', 'All statuses')}</option>${STATUS().map(([v, t]) => `<option value="${v}" ${v === 'active' ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="card pad" id="list"><div class="skel"></div></div>`;
  let items = [];
  const load = async () => {
    const r = await rpc('adm_content_list', { p_kind: apiKind, p_status: $('#st', view).value || null });
    if (!report(r) || !view.isConnected) return;
    items = kind === 'post' ? r.data.items.filter((x) => x.pinned)
          : kind === 'news' ? r.data.items.filter((x) => !x.pinned)
          : r.data.items;
    const tag = (s) => `<span class="tag ${s === 'active' ? 'ok' : s === 'draft' ? 'warn' : ''}">${esc(STATUS().find((x) => x[0] === s)?.[1] || s)}</span>`;
    const img = (x) => x.image ? `<img class="thumb" src="${esc(x.image)}" alt="">` : `<span class="thumb" style="display:inline-grid;place-items:center">${icon(ic, 18)}</span>`;
    const act = (x) => `<button class="btn sm" data-e="${x.id}">${icon('edit', 14)}</button>${x.status !== 'archived' ? ` <button class="btn sm ghost" data-x="${x.id}" title="${L('เก็บ', 'Archive')}">${icon('archive', 14)}</button>` : ''}`;
    $('#list', view).innerHTML =
      kind === 'post' ? table(['', L('โพส', 'Post'), L('รูปภาพ / Layout', 'Photos / Layout'), L('เผยแพร่', 'Published'), L('สถานะ', 'Status'), ''],
        items.map((x, idx) => [img(x), `${idx === 0 && x.status === 'active' ? `<span class="tag accent">📌 ${L('กำลังแสดงบนสุด', 'Showing on top')}</span> ` : ''}<b>${esc(x.title)}</b>${x.body ? `<br><small class="muted">${esc(String(x.body).slice(0, 80))}</small>` : ''}`,
          `${Array.isArray(x.images) ? x.images.length : (x.image_file ? 1 : 0)} ${L('รูป', 'pics')} · <code>${esc(x.layout || 'grid26')}</code>`, date(x.publish_at), tag(x.status), act(x)]))
      : kind === 'news' ? table(['', L('หัวข้อ', 'Title'), L('แต้ม / เวลาอ่าน', 'Pts / Time'), L('คนอ่าน', 'Reads'), L('เผยแพร่', 'Published'), L('สถานะ', 'Status'), ''],
        items.map((x) => [img(x), `<b>${esc(x.title)}</b>${x.requires_ack ? ` <button class="tag warn" data-ack="${x.id}" title="${L('ดูคนที่รับทราบแล้ว/ยัง', 'Acknowledgement report')}">${icon('check', 11)} ${L('รับทราบ', 'Ack')}</button>` : ''}`, `${num(x.points)} · ${x.read_sec ?? 20}s`, num(x.reads), date(x.publish_at), tag(x.status), act(x)]))
      : kind === 'mission' ? table(['', L('ภารกิจ', 'Mission'), L('แต้ม', 'Pts'), L('สำเร็จ', 'Done'), L('รอตรวจ', 'Pending'), L('สิ้นสุด', 'Ends'), L('สถานะ', 'Status'), ''],
        items.map((x) => [img(x), `<b>${esc(x.title)}</b>${x.period && x.period !== 'once' ? ` <span class="tag">${esc({ daily: L('รายวัน', 'Daily'), weekly: L('รายสัปดาห์', 'Weekly'), monthly: L('รายเดือน', 'Monthly') }[x.period])}</span>` : ''}${x.dept_id ? ` <span class="tag ok">${L('ทีม', 'Team')}</span>` : ''}`, num(x.points), num(x.approved), x.pending ? `<a href="#/submissions" class="tag warn">${num(x.pending)}</a>` : '0', x.end_at ? date(x.end_at) : '-', tag(x.status), act(x)]))
      : table(['', L('ของรางวัล', 'Reward'), L('แต้ม', 'Cost'), L('คงเหลือ', 'Stock'), L('แลกแล้ว', 'Redeemed'), L('สถานะ', 'Status'), ''],
        items.map((x) => [img(x), `<b>${esc(x.name)}</b>`, num(x.cost), num(x.stock), num(x.redeemed), tag(x.status), act(x)]));
  };
  let depts = null;
  const edit = async (x) => {
    const schema = SCHEMA[kind]();
    if (kind === 'mission') {
      if (!depts) { const d = await rpc('adm_departments'); depts = d.ok ? d.data.items : []; }
      schema.find((f) => f.k === 'dept_id').opts = [['', L('— ทุกคน —', '— everyone —')]].concat(depts.map((d) => [String(d.id), `${L(d.name_th, d.name_en || d.name_th)} (${d.n})`]));
    }
    const multiImgs = (kind === 'news' || kind === 'post') && Array.isArray(x?.images) ? [...x.images] : [];
    let linkPv = (kind === 'news' || kind === 'post' || kind === 'mission') && x?.link_preview ? { ...x.link_preview } : null;
    const extraHtml = (kind === 'news' || kind === 'post' ? `<div class="f"><div class="row wrap" style="gap:8px"><button type="button" class="btn sm" id="aiDraft">✨ ${L('AI ช่วยร่างหัวข้อ+เนื้อหา (ไทย/อังกฤษ)', 'AI draft title & body (TH/EN)')}</button><small class="muted">${L('พิมพ์หัวข้อสั้นๆ ด้านบนก่อนกด', 'Type a short title above first')}</small></div></div>`
        + `<div class="f"><span>${L('รูปภาพเพิ่มเติม (สูงสุด 12 รูป · แนะนำ Layout 2×6 สำหรับโพสเพจแอดมิน)', 'Additional photos (up to 12 · use 2×6 for Admin Page Post)')}</span>
        <div class="adm-multi" id="multiList"></div>
        <div class="row" style="gap:8px;margin-top:6px"><button type="button" class="btn sm" id="addMulti">${icon('image', 15)} ${L('เพิ่มรูป', 'Add photos')}</button><small class="muted" id="multiCnt"></small></div></div>` : '')
      + (kind === 'news' || kind === 'post' || kind === 'mission' ? `<div class="f"><div class="row" style="gap:8px"><button type="button" class="btn sm" id="fetchOg">🔍 ${L('ดึงตัวอย่างลิงก์ (OG Preview)', 'Fetch link preview')}</button><button type="button" class="btn sm ghost" id="clearOg">${L('ล้างตัวอย่าง', 'Clear')}</button></div>
        <div id="ogPrev" style="margin-top:8px"></div></div>` : '');
    await modal({
      title: x ? L('แก้ไข', 'Edit') : L('เพิ่มใหม่', 'Add new'), wide: true,
      body: `<form id="cf">${fields(schema, x || {})}${extraHtml}</form>`,
      onOpen: (box) => {
        wireUploads(box);
        const paintMulti = () => {
          const ml = box.querySelector('#multiList'), mc = box.querySelector('#multiCnt');
          if (!ml) return;
          ml.innerHTML = multiImgs.map((fid, i) => `<div class="adm-multi-item"><img src="${esc(imgThumb(fid))}" alt=""><button type="button" data-rm="${i}" title="${L('ลบ', 'Remove')}">✕</button></div>`).join('');
          if (mc) mc.textContent = `${multiImgs.length}/12`;
        };
        const paintOg = () => {
          const op = box.querySelector('#ogPrev'); if (!op) return;
          op.innerHTML = linkPv && (linkPv.title || linkPv.image || linkPv.desc)
            ? `<div class="og-card" style="pointer-events:none">${linkPv.image ? `<div class="og-pic"><img src="${esc(linkPv.image)}" alt=""></div>` : ''}<div class="og-body"><small class="muted">🔗 ${esc(linkPv.site || '')}</small><b>${esc(linkPv.title || '')}</b>${linkPv.desc ? `<p class="muted small">${esc(linkPv.desc)}</p>` : ''}</div></div>`
            : `<small class="muted">${L('ยังไม่มีตัวอย่างลิงก์ — ใส่ลิงก์แล้วกด "ดึงตัวอย่างลิงก์"', 'No preview yet — enter URL and click Fetch')}</small>`;
        };
        paintMulti(); paintOg();
        box.querySelector('#multiList')?.addEventListener('click', (e) => {
          const rm = e.target.closest('[data-rm]'); if (!rm) return;
          multiImgs.splice(Number(rm.dataset.rm), 1); paintMulti();
        });
        box.querySelector('#addMulti')?.addEventListener('click', () => {
          if (multiImgs.length >= 12) return toast(L('ครบ 12 รูปแล้ว', 'Max 12 photos'), 'bad');
          const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true });
          inp.onchange = async () => {
            const btn = box.querySelector('#addMulti'); btn.disabled = true;
            for (const f of Array.from(inp.files || []).slice(0, 12 - multiImgs.length)) {
              const small = await shrinkImage(f, 1400, 0.85);
              const r = await uploadImage(small, 'news');
              if (r.ok && r.data?.file_id) { multiImgs.push(r.data.file_id); paintMulti(); }
              else report(r);
            }
            btn.disabled = false;
          };
          inp.click();
        });
        box.querySelector('#fetchOg')?.addEventListener('click', async (e) => {
          const u = box.querySelector('[name="link_url"]')?.value.trim();
          if (!u) return toast(L('กรุณาใส่ลิงก์ก่อน', 'Enter a link first'), 'bad');
          const b = e.currentTarget; b.disabled = true;
          const r = await gas('link_preview', { url: u });
          b.disabled = false;
          if (!report(r)) return;
          linkPv = r.data; paintOg();
          toast(L('ดึงตัวอย่างลิงก์แล้ว', 'Link preview fetched'));
        });
        box.querySelector('#clearOg')?.addEventListener('click', () => { linkPv = null; paintOg(); });
        box.querySelector('#aiDraft')?.addEventListener('click', async (e) => {
          const topic = box.querySelector('[name="title"]')?.value.trim();
          if (!topic) return toast(L('พิมพ์หัวข้อหรือคีย์เวิร์ดในช่องหัวข้อก่อนกด', 'Enter a topic in Title first'), 'bad');
          const b = e.currentTarget; b.disabled = true; b.textContent = '✨ ' + L('กำลังร่าง…', 'Drafting…');
          const r = await gas('ai_draft', { topic, kind });
          b.disabled = false; b.textContent = '✨ ' + L('AI ช่วยร่างหัวข้อ+เนื้อหา (ไทย/อังกฤษ)', 'AI draft title & body (TH/EN)');
          if (!report(r)) return;
          if (r.data.title_th) box.querySelector('[name="title"]').value = r.data.title_th;
          if (r.data.title_en && box.querySelector('[name="title_en"]')) box.querySelector('[name="title_en"]').value = r.data.title_en;
          if (r.data.body_th && box.querySelector('[name="body"]')) box.querySelector('[name="body"]').value = r.data.body_th;
          if (r.data.body_en && box.querySelector('[name="body_en"]')) box.querySelector('[name="body_en"]').value = r.data.body_en;
          toast(L('AI ร่างข้อความให้แล้ว ตรวจทานก่อนบันทึกได้เลย!', 'AI draft ready — review before saving!'));
        });
      },
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (box) => {
        const data = readFields(box, schema);
        if (x) data.id = x.id;
        if (kind === 'post') { data.pinned = true; data.points = 0; }
        if (kind === 'news') { data.pinned = false; }
        const r = await rpc('adm_content_save', { p_kind: apiKind, p_data: data });
        if ((kind === 'news' || kind === 'post') && r.ok) {
          const [ex, ex2] = await Promise.all([
            rpc('adm_news_extra', { p_id: r.data.id, p_requires_ack: kind === 'news' ? !!data.requires_ack : false }),
            rpc('adm_news_v2_extra', {
              p_id: r.data.id,
              p_images: multiImgs,
              p_layout: data.layout || (kind === 'post' ? 'grid26' : 'auto'),
              p_link_url: data.link_url || null,
              p_link_preview: data.link_url ? linkPv : null,
              p_read_sec: kind === 'post' ? 0 : Number(data.read_sec ?? 20),
            }),
          ]);
          if (!report(ex) || !report(ex2)) return false;
        }
        if (kind === 'mission' && r.ok) {
          const [ex, ex2] = await Promise.all([
            rpc('adm_mission_extra', { p_id: r.data.id, p_period: data.period || 'once', p_dept_id: data.dept_id ? Number(data.dept_id) : null }),
            rpc('adm_mission_preview', { p_id: r.data.id, p_preview: data.link_url ? linkPv : null }),
          ]);
          if (!report(ex) || !report(ex2)) return false;
        }
        if (!report(r, L('บันทึกแล้ว', 'Saved'))) return false;
        load(); return true;
      } }],
    });
  };
  view.addEventListener('change', (e) => { if (e.target.id === 'st') load(); });
  view.addEventListener('click', async (e) => {
    if (e.target.closest('#add')) return edit(null);
    const ak = e.target.closest('[data-ack]');
    if (ak) {
      const r = await rpc('adm_news_ack_report', { p_news_id: Number(ak.dataset.ack) }); if (!report(r)) return;
      const d = r.data, pct = d.total ? Math.round((100 * d.acked) / d.total) : 0;
      return modal({ title: L('รายงานการรับทราบ', 'Acknowledgement report'), wide: true,
        body: `<p><b>${esc(d.title)}</b></p><div class="poll-bar"><i style="width:${pct}%"></i><span>${L('รับทราบแล้ว', 'Acknowledged')}</span><b>${num(d.acked)}/${num(d.total)} · ${pct}%</b></div>
          <p class="card-title" style="margin-top:14px">${L('แยกแผนก (น้อยสุดก่อน)', 'By department (lowest first)')}</p>
          ${d.by_dept.map((x) => `<div class="row small"><span class="grow">${esc(x.dept)}</span>${num(x.acked)}/${num(x.members)}</div>`).join('')}
          <p class="card-title" style="margin-top:14px">${L(`ยังไม่รับทราบ ${num(d.pending.length)} คน`, `${num(d.pending.length)} not yet`)}</p>
          <div style="max-height:220px;overflow:auto">${d.pending.map((x) => `<div class="row small"><span class="grow">${esc(x.name)}</span><span class="muted">${esc(x.dept || '')}</span></div>`).join('')}</div>`,
        actions: [{ label: L('คัดลอกรายชื่อที่ยังไม่รับทราบ', 'Copy pending list'), kind: 'ghost', run: async () => {
          try { await navigator.clipboard.writeText(d.pending.map((x) => `${x.emp_id}\t${x.name}\t${x.dept || ''}`).join('\n')); toast(L('คัดลอกแล้ว วางใน Excel ได้', 'Copied — paste into Excel')); } catch {}
          return false; } }, { label: L('ปิด', 'Close'), kind: 'primary' }] });
    }
    const eb = e.target.closest('[data-e]'); if (eb) return edit(items.find((x) => x.id === Number(eb.dataset.e)));
    const xb = e.target.closest('[data-x]');
    if (xb && await confirmBox(L('เก็บรายการนี้?', 'Archive this item?'), L('ผู้ใช้จะไม่เห็นอีก แต่ประวัติยังอยู่ครบ', 'Users will no longer see it; history is kept'), L('เก็บ', 'Archive'))) {
      if (report(await rpc('adm_content_archive', { p_kind: apiKind, p_id: Number(xb.dataset.x) }), L('เก็บแล้ว', 'Archived'))) load();
    }
  });
  load();
}
