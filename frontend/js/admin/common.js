// js/admin/common.js — ตัวช่วยหน้าแอดมิน: หัวหน้า ตาราง ฟอร์ม อัปโหลดรูป
import { uploadImage } from '../core/api.js';
import { L, esc, icon, report, shrinkImage } from '../core/ui.js';

export const head = (ic, title, right = '') =>
  `<div class="page-head"><h2>${icon(ic, 24)} ${esc(title)}</h2><span class="spacer"></span>${right}</div>`;

export function table(cols, rows, emptyText = L('ไม่มีข้อมูล', 'No data')) {
  if (!rows.length) return `<div class="empty">${icon('info', 32)}<p>${esc(emptyText)}</p></div>`;
  return `<div class="table-wrap"><table class="t"><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

/** ช่องฟอร์มจาก schema: [{k, label, type: text|textarea|number|bool|datetime|select|image, opts, req}] */
export function fields(schema, data = {}) {
  return schema.map((f) => {
    const v = data[f.k] ?? f.def ?? '';
    const req = f.req ? ' *' : '';
    if (f.type === 'textarea') return `<label class="f"><span>${esc(f.label)}${req}</span><textarea class="input" name="${f.k}" rows="5">${esc(v)}</textarea></label>`;
    if (f.type === 'bool') return `<label class="check f"><input type="checkbox" name="${f.k}" ${v === true || v === 'true' ? 'checked' : ''}> ${esc(f.label)}</label>`;
    if (f.type === 'select') return `<label class="f"><span>${esc(f.label)}${req}</span><select class="input" name="${f.k}">${f.opts.map(([ov, ot]) => `<option value="${esc(ov)}" ${String(v) === String(ov) ? 'selected' : ''}>${esc(ot)}</option>`).join('')}</select></label>`;
    if (f.type === 'datetime') {
      const local = v ? new Date(new Date(v).getTime() + 7 * 3600e3).toISOString().slice(0, 16) : '';
      return `<label class="f"><span>${esc(f.label)}${req}</span><input class="input" type="datetime-local" name="${f.k}" value="${local}"></label>`;
    }
    if (f.type === 'image') return `<div class="f"><span class="small bold">${esc(f.label)}</span>
      <div class="row" style="margin-top:6px"><img class="thumb" data-prev="${f.k}" src="${esc(data[f.k + '_url'] || data.image || '')}" alt="" style="${data.image ? '' : 'display:none'}">
      <button type="button" class="btn sm" data-upload="${f.k}" data-kind="${f.kind}">${icon('upload', 16)} ${L('อัปโหลดรูป', 'Upload')}</button>
      <button type="button" class="btn sm ghost" data-clear="${f.k}">${L('ลบรูป', 'Remove')}</button>
      <input type="hidden" name="${f.k}" value="${esc(v)}"></div></div>`;
    return `<label class="f"><span>${esc(f.label)}${req}</span><input class="input" type="${f.type || 'text'}" name="${f.k}" value="${esc(v)}" ${f.type === 'number' ? 'step="1"' : ''}></label>`;
  }).join('');
}

/** อ่านค่าฟอร์มตาม schema */
export function readFields(box, schema) {
  const o = {};
  for (const f of schema) {
    const el = box.querySelector(`[name="${f.k}"]`);
    if (!el) continue;
    if (f.type === 'bool') o[f.k] = el.checked;
    else if (f.type === 'number') o[f.k] = el.value === '' ? null : Number(el.value);
    else if (f.type === 'datetime') o[f.k] = el.value ? new Date(el.value + ':00+07:00').toISOString() : null;
    else o[f.k] = el.value.trim();
  }
  return o;
}

/** ผูกปุ่มอัปโหลดรูปในฟอร์ม */
export function wireUploads(box) {
  box.addEventListener('click', async (e) => {
    const c = e.target.closest('[data-clear]');
    if (c) { box.querySelector(`[name="${c.dataset.clear}"]`).value = ''; box.querySelector(`[data-prev="${c.dataset.clear}"]`).style.display = 'none'; return; }
    const b = e.target.closest('[data-upload]'); if (!b) return;
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
    inp.onchange = async () => {
      const f = inp.files?.[0]; if (!f) return;
      b.disabled = true; const old = b.innerHTML; b.textContent = L('กำลังอัปโหลด…', 'Uploading…');
      const r = await uploadImage(await shrinkImage(f, 1600), b.dataset.kind);
      b.disabled = false; b.innerHTML = old;
      if (!report(r, L('อัปโหลดแล้ว', 'Uploaded'))) return;
      box.querySelector(`[name="${b.dataset.upload}"]`).value = r.data.file_id;
      const pv = box.querySelector(`[data-prev="${b.dataset.upload}"]`); pv.src = r.data.url; pv.style.display = '';
    };
    inp.click();
  });
}
