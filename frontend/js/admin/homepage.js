// js/admin/homepage.js — จัดหน้าแรก: แบนเนอร์ใหญ่ / การ์ดเด่น (รูปอัปโหลด · เจนด้วย AI · ลายเริ่มต้น) / ดูแลคอมเมนต์
// รูปทุกแบบเก็บใน Google Drive (โฟลเดอร์ ui) · ฐานข้อมูลเก็บแค่ file id
import { rpc, gas, uploadImage } from '../core/api.js';
import { CONFIG } from '../core/config.js';
import { S, can } from '../core/state.js';
import { L, esc, icon, report, toast, modal, confirmBox, shrinkImage, ago, $, $$ } from '../core/ui.js';
import { ARTS, artUrl } from '../core/art.js';
import { paintHero, featureCard } from '../views/home.js';
import { head, table } from './common.js';

const THEMES = [['brand', L('เขียว SB', 'SB teal')], ['navy', L('กรมท่า', 'Navy')], ['cream', L('ครีม', 'Cream')], ['image', L('รูปภาพ', 'Image')]];
const LINKS = [['none', L('ไม่ลิงก์', 'No link')], ['mission', L('ภารกิจ', 'Mission')], ['news', L('ข่าว (ใส่เลขข่าว)', 'News (id)')],
  ['reward', L('ของรางวัล', 'Rewards')], ['page', L('หน้าในแอป (เช่น ranking)', 'App page (e.g. ranking)')], ['url', L('เว็บภายนอก https://', 'External https://')]];
let aiOn = null;

export default async function homepage(view) {
  view.innerHTML = head('layout', L('จัดหน้าแรก', 'Home page'))
    + `<div class="tabs" id="hpTabs"><button data-t="hero" class="on">${L('แบนเนอร์', 'Banner')}</button>
       <button data-t="cards">${L('การ์ดเด่น', 'Feature cards')}</button>
       ${can('news.manage') ? `<button data-t="cmt">${L('ความคิดเห็น', 'Comments')}</button>` : ''}</div>
       <div id="hpBody"><div class="skel" style="height:260px"></div></div>`;
  if (aiOn === null) {
    try { const g = await (await fetch(CONFIG.gasUrl)).json(); aiOn = !!g?.data?.configured?.gemini || !!g?.configured?.gemini; } catch { aiOn = false; }
  }
  const show = (t) => {
    $$('#hpTabs button', view).forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    const body = $('#hpBody', view);
    if (t === 'hero') return heroTab(body);
    if (t === 'cards') return cardsTab(body);
    return commentsTab(body);
  };
  $('#hpTabs', view).onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) show(b.dataset.t); };
  show('hero');
}

// ── ตัวเลือกรูป: อัปโหลด / AI / ไม่มีรูป (ลายเริ่มต้น) ──────────────────────────────
function imagePicker(state, use) {
  return `<div class="img-pick">
    <div class="row wrap">
      <button type="button" class="btn sm" data-img="upload">${icon('upload', 16)} ${L('อัปโหลดรูป', 'Upload')}</button>
      <button type="button" class="btn sm" data-img="ai" ${aiOn ? '' : 'disabled'} title="${aiOn ? '' : L('ใส่ GEMINI_API_KEY ใน Script Properties ก่อน', 'Set GEMINI_API_KEY first')}">${icon('sparkle', 16)} ${L('สร้างด้วย AI', 'Generate with AI')}</button>
      <button type="button" class="btn sm ghost" data-img="none">${L('ไม่ใช้รูป', 'No image')}</button>
      <span class="muted small">${state.image_file ? (state.image_source === 'ai' ? L('ใช้ภาพจาก AI', 'AI image') : L('ใช้รูปที่อัปโหลด', 'Uploaded image')) : L('ใช้ลายเริ่มต้นของแอป', 'Using default art')}</span>
    </div>
    ${aiOn ? '' : `<p class="muted small" style="margin:6px 0 0">${icon('info', 14)} ${L('ปุ่ม AI จะใช้ได้เมื่อใส่ GEMINI_API_KEY ใน Script Properties ของ Apps Script', 'AI needs GEMINI_API_KEY in Apps Script Script Properties')}</p>`}
    <div class="art-row" ${state.image_file ? 'hidden' : ''}>${ARTS.map((a) => `<button type="button" class="art-sw ${state.art === a.id ? 'on' : ''}" data-art="${a.id}"
      style="background-image:${artUrl(a.id, use === 'hero' ? 'brand' : 'navy')}" title="${L(a.th, a.en)}"><span>${L(a.th, a.en)}</span></button>`).join('')}</div>
  </div>`;
}

/** ผูกปุ่มรูป · onChange() เรียกหลังค่าเปลี่ยนเพื่อวาดตัวอย่างใหม่ */
function wireImage(box, state, use, onChange) {
  box.addEventListener('click', async (e) => {
    const art = e.target.closest('[data-art]');
    if (art) { state.art = art.dataset.art; onChange(); return; }
    const b = e.target.closest('[data-img]'); if (!b) return;
    if (b.dataset.img === 'none') { Object.assign(state, { image_file: null, image: null, image_source: 'none' }); if (use === 'hero' && state.theme === 'image') state.theme = 'brand'; onChange(); return; }
    if (b.dataset.img === 'upload') {
      const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
      inp.onchange = async () => {
        const f = inp.files?.[0]; if (!f) return;
        b.disabled = true; b.textContent = L('กำลังอัปโหลด…', 'Uploading…');
        const r = await uploadImage(await shrinkImage(f, 2000, 0.86), 'ui');
        if (!report(r, L('อัปโหลดแล้ว', 'Uploaded'))) { onChange(); return; }
        Object.assign(state, { image_file: r.data.file_id, image: r.data.url, image_source: 'upload' });
        if (use === 'hero') state.theme = 'image';
        onChange();
      };
      inp.click();
      return;
    }
    if (b.dataset.img === 'ai') aiDialog(use).then((r) => {
      if (!r) return;
      Object.assign(state, { image_file: r.file_id, image: r.url, image_source: 'ai' });
      if (use === 'hero') state.theme = 'image';
      onChange();
    });
  });
}

function aiDialog(use) {
  return new Promise((resolve) => {
    let done = false; let closeIt = null;
    modal({
      title: L('สร้างภาพด้วย AI (Gemini)', 'Generate image (Gemini)'), wide: true,
      body: `<label class="f"><span>${L('อธิบายภาพที่อยากได้', 'Describe the image')}</span>
          <textarea class="input" id="aiP" rows="3" maxlength="800" placeholder="${L('เช่น ห้องแล็บสะอาดสว่าง ขวดทดลองสีเขียวน้ำทะเล ทีมงานยิ้ม แสงเช้า', 'e.g. bright clean lab, teal glassware, morning light')}"></textarea></label>
        <label class="f"><span>${L('สัดส่วน', 'Aspect')}</span><select class="input" id="aiA">
          ${(use === 'hero' ? ['21:9', '16:9'] : ['16:9', '4:3', '3:2', '1:1']).map((a) => `<option>${a}</option>`).join('')}</select></label>
        <p class="muted small">${L('ระบบใส่โทนสี SB (เขียวน้ำทะเล/กรมท่า/ครีม) และห้ามมีตัวหนังสือ/โลโก้ในภาพให้อัตโนมัติ · ภาพเก็บใน Google Drive', 'SB colour style is added automatically, no text/logos · saved to Google Drive')}</p>
        <div id="aiOut" class="ai-out"></div>`,
      actions: [
        { label: L('ยกเลิก', 'Cancel'), kind: 'ghost' },
        { label: L('สร้างภาพ', 'Generate'), kind: 'primary', run: async (m) => {
          const prompt = m.querySelector('#aiP').value.trim();
          if (prompt.length < 3) { toast(L('พิมพ์คำอธิบายก่อน', 'Describe it first'), 'bad'); return false; }
          const out = m.querySelector('#aiOut');
          out.innerHTML = `<div class="skel" style="height:220px"></div><p class="muted small">${L('กำลังสร้าง… ประมาณ 10-30 วินาที', 'Generating… 10-30s')}</p>`;
          const r = await gas('ai_image', { prompt, aspect: m.querySelector('#aiA').value, use });
          if (!r.ok) { out.innerHTML = `<p class="tag bad">${esc(L(r.th, r.en) || r.code)}</p>`; return false; }
          out.innerHTML = `<img src="${esc(r.data.url)}" alt="" style="width:100%;border-radius:12px">
            <div class="row" style="margin-top:8px"><button class="btn primary" data-use-ai>${icon('check', 16)} ${L('ใช้ภาพนี้', 'Use this image')}</button>
            <span class="muted small">${L('ไม่ชอบ? แก้คำอธิบายแล้วกดสร้างใหม่', 'Not right? Edit and generate again')}</span></div>`;
          out.querySelector('[data-use-ai]').onclick = () => { done = true; resolve(r.data); closeIt?.(true); };
          return false;
        } },
      ],
      onOpen: (_m, close) => { closeIt = close; },
    }).then(() => { if (!done) resolve(null); });
  });
}

// ── แท็บแบนเนอร์ ──────────────────────────────────────────────────────────────
async function heroTab(body) {
  const r = await rpc('adm_features', { p_status: 'active' });
  if (!report(r)) return;
  const st = { ...r.data.hero };
  st.image_source = st.image_file ? 'upload' : 'none';
  const nick = S.me?.nick_th || S.me?.first_th || S.me?.name || '';
  body.innerHTML = `<div class="hp-grid">
    <div class="card pad"><form id="hf" class="stack">
      <label class="f"><span>${L('หัวข้อใหญ่ (ไทย) *', 'Headline (TH) *')} <small class="muted">${L('{nick} = ชื่อเล่นคนที่ดู · ≤40 ตัว', '{nick} = viewer nickname · ≤40')}</small></span>
        <input class="input" name="title_th" maxlength="40" value="${esc(st.title_th)}"></label>
      <label class="f"><span>${L('หัวข้อใหญ่ (อังกฤษ)', 'Headline (EN)')}</span><input class="input" name="title_en" maxlength="40" value="${esc(st.title_en)}"></label>
      <label class="f"><span>${L('ข้อความรอง (ไทย)', 'Subtitle (TH)')}</span><input class="input" name="sub_th" maxlength="90" value="${esc(st.sub_th)}"></label>
      <label class="f"><span>${L('ข้อความรอง (อังกฤษ)', 'Subtitle (EN)')}</span><input class="input" name="sub_en" maxlength="90" value="${esc(st.sub_en)}"></label>
      <div class="f"><span class="small bold">${L('ธีม', 'Theme')}</span><div class="row wrap" id="thm">${THEMES.map(([k, t]) => `<button type="button" class="chip ${st.theme === k ? 'on' : ''}" data-thm="${k}">${t}</button>`).join('')}</div></div>
      <div class="f"><span class="small bold">${L('รูปพื้นหลัง', 'Background')}</span><div id="hImg"></div></div>
      <div class="row"><span class="grow"></span><button class="btn primary" type="submit">${icon('check', 16)} ${L('บันทึก — ทุกคนเห็นทันที', 'Save — live for everyone')}</button></div>
    </form></div>
    <div><p class="small bold">${L('ตัวอย่าง', 'Preview')}</p><section class="hero" id="hPrev" style="height:220px;border-radius:16px"></section></div></div>`;
  const form = $('#hf', body);
  const read = () => ['title_th', 'title_en', 'sub_th', 'sub_en'].forEach((k) => { st[k] = form.querySelector(`[name="${k}"]`).value; });
  const draw = () => {
    read();
    $('#hImg', body).innerHTML = imagePicker(st, 'hero');
    $$('#thm .chip', body).forEach((c) => c.classList.toggle('on', c.dataset.thm === st.theme));
    paintHero($('#hPrev', body), st, nick);
  };
  wireImage($('#hImg', body), st, 'hero', draw);
  form.addEventListener('input', () => { read(); paintHero($('#hPrev', body), st, nick); });
  $('#thm', body).onclick = (e) => {
    const c = e.target.closest('[data-thm]'); if (!c) return;
    if (c.dataset.thm === 'image' && !st.image_file) { toast(L('อัปโหลดหรือสร้างภาพก่อน', 'Upload or generate an image first'), 'bad'); return; }
    st.theme = c.dataset.thm; draw();
  };
  form.onsubmit = async (e) => {
    e.preventDefault(); read();
    if (!st.title_th.trim()) { toast(L('ใส่หัวข้อภาษาไทย', 'Thai headline required'), 'bad'); return; }
    const rr = await rpc('adm_hero_set', { p_value: { title_th: st.title_th, title_en: st.title_en, sub_th: st.sub_th, sub_en: st.sub_en, theme: st.theme, art: st.art, image_file: st.image_file || '' } });
    report(rr, L('บันทึกแล้ว — พนักงานทุกคนเห็นแบนเนอร์ใหม่', 'Saved — everyone sees the new banner'));
  };
  draw();
}

// ── แท็บการ์ดเด่น ─────────────────────────────────────────────────────────────
async function cardsTab(body, status = 'active') {
  const r = await rpc('adm_features', { p_status: status });
  if (!report(r)) return;
  const items = r.data.items;
  body.innerHTML = `<div class="row" style="margin-bottom:12px">
      <div class="tabs sm" id="fSt"><button data-s="active" class="${status === 'active' ? 'on' : ''}">${L('ใช้งาน', 'Active')}</button><button data-s="archived" class="${status === 'archived' ? 'on' : ''}">${L('เก็บแล้ว', 'Archived')}</button></div>
      <span class="grow"></span><button class="btn primary" id="fNew">${icon('plus', 16)} ${L('เพิ่มการ์ด', 'New card')}</button></div>
    <p class="muted small">${L('การ์ดเด่นโชว์กลางหน้าแรก (หลายใบ = เลื่อนข้างได้) · ถ้าไม่มีเลย ระบบโชว์ภารกิจแนะนำแทน', 'Shown mid home page; when none, a featured mission is shown')}</p>
    <div class="fc-list">${items.map((f) => `<div class="fc-item">${featureCard(f)}
      <div class="row" style="margin-top:8px"><small class="muted grow">#${f.id} · ${L('ลำดับ', 'Sort')} ${f.sort}${f.end_at ? ` · ${L('ถึง', 'until')} ${new Date(f.end_at).toLocaleDateString('th-TH')}` : ''}</small>
        <button class="btn sm" data-edit="${f.id}">${icon('edit', 14)} ${L('แก้ไข', 'Edit')}</button>
        ${f.status === 'active' ? `<button class="btn sm ghost" data-arc="${f.id}">${icon('archive', 14)}</button>` : ''}</div></div>`).join('')
      || `<div class="empty">${icon('layout', 32)}<p>${L('ยังไม่มีการ์ด', 'No cards yet')}</p></div>`}</div>`;
  body.onclick = async (e) => {
    const s = e.target.closest('[data-s]'); if (s) return cardsTab(body, s.dataset.s);
    if (e.target.closest('#fNew')) return editCard({ art: 'waves', link_kind: 'none', sort: 0 }, () => cardsTab(body, status));
    const ed = e.target.closest('[data-edit]'); if (ed) return editCard(items.find((x) => String(x.id) === ed.dataset.edit), () => cardsTab(body, status));
    const ar = e.target.closest('[data-arc]');
    if (ar && await confirmBox(L('เก็บการ์ดนี้?', 'Archive this card?'), L('การ์ดจะไม่แสดงบนหน้าแรกอีก', 'It will no longer show on home'))) {
      if (report(await rpc('adm_feature_archive', { p_id: Number(ar.dataset.arc) }), L('เก็บแล้ว', 'Archived'))) cardsTab(body, status);
    }
  };
}

function editCard(f, after) {
  const st = { ...f, image_source: f.image_file ? f.image_source || 'upload' : 'none' };
  const loc = (v) => (v ? new Date(new Date(v).getTime() + 7 * 3600e3).toISOString().slice(0, 16) : '');
  modal({
    title: f.id ? L('แก้ไขการ์ดเด่น', 'Edit feature card') : L('การ์ดเด่นใหม่', 'New feature card'), wide: true,
    body: `<div class="hp-grid"><form id="cf" class="stack">
      <label class="f"><span>${L('หัวข้อ (ไทย) *', 'Title (TH) *')}</span><input class="input" name="title_th" maxlength="80" value="${esc(st.title_th)}"></label>
      <label class="f"><span>${L('หัวข้อ (อังกฤษ)', 'Title (EN)')}</span><input class="input" name="title_en" maxlength="80" value="${esc(st.title_en)}"></label>
      <label class="f"><span>${L('ข้อความรอง (ไทย)', 'Subtitle (TH)')}</span><input class="input" name="sub_th" maxlength="140" value="${esc(st.sub_th)}"></label>
      <label class="f"><span>${L('ข้อความรอง (อังกฤษ)', 'Subtitle (EN)')}</span><input class="input" name="sub_en" maxlength="140" value="${esc(st.sub_en)}"></label>
      <div class="row"><label class="f grow"><span>${L('ลิงก์ไป', 'Links to')}</span><select class="input" name="link_kind">${LINKS.map(([k, t]) => `<option value="${k}" ${st.link_kind === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="f grow"><span>${L('ค่าลิงก์', 'Link value')}</span><input class="input" name="link_ref" maxlength="300" value="${esc(st.link_ref)}" placeholder="${L('เลขภารกิจ/ข่าว หรือ https://', 'id or https://')}"></label></div>
      <div class="row"><label class="f grow"><span>${L('ปุ่ม (ไทย)', 'Button (TH)')}</span><input class="input" name="cta_th" maxlength="24" value="${esc(st.cta_th)}" placeholder="${L('เปิดดู', 'Open')}"></label>
        <label class="f grow"><span>${L('ปุ่ม (อังกฤษ)', 'Button (EN)')}</span><input class="input" name="cta_en" maxlength="24" value="${esc(st.cta_en)}"></label>
        <label class="f" style="width:90px"><span>${L('ลำดับ', 'Sort')}</span><input class="input" type="number" name="sort" value="${esc(st.sort ?? 0)}"></label></div>
      <div class="row"><label class="f grow"><span>${L('เริ่มแสดง', 'Start')}</span><input class="input" type="datetime-local" name="start_at" value="${loc(st.start_at)}"></label>
        <label class="f grow"><span>${L('หยุดแสดง', 'End')}</span><input class="input" type="datetime-local" name="end_at" value="${loc(st.end_at)}"></label></div>
      <div class="f"><span class="small bold">${L('รูปการ์ด', 'Card image')}</span><div id="cImg"></div></div>
    </form><div><p class="small bold">${L('ตัวอย่าง', 'Preview')}</p><div id="cPrev"></div></div></div>`,
    actions: [
      { label: L('ยกเลิก', 'Cancel'), kind: 'ghost' },
      { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
        read(m);
        const iso = (v) => (v ? new Date(v + ':00+07:00').toISOString() : '');
        const data = { ...st, id: f.id || '', status: f.status || 'active', start_at: iso(st.start_at_l), end_at: iso(st.end_at_l), image_file: st.image_file || '' };
        if (!data.title_th?.trim()) { toast(L('ใส่หัวข้อภาษาไทย', 'Thai title required'), 'bad'); return false; }
        if (data.link_kind === 'url' && !/^https:\/\//.test(data.link_ref || '')) { toast(L('ลิงก์ภายนอกต้องขึ้นต้นด้วย https://', 'External link must start with https://'), 'bad'); return false; }
        const r = await rpc('adm_feature_save', { p_data: data });
        if (!report(r, L('บันทึกแล้ว', 'Saved'))) return false;
        after();
      } },
    ],
    onOpen: (m) => {
      const draw = () => { read(m); m.querySelector('#cImg').innerHTML = imagePicker(st, 'feature'); m.querySelector('#cPrev').innerHTML = featureCard(st); };
      wireImage(m.querySelector('#cImg'), st, 'feature', draw);
      m.querySelector('#cf').addEventListener('input', () => { read(m); m.querySelector('#cPrev').innerHTML = featureCard(st); });
      draw();
    },
  });
  function read(m) {
    const fm = m.querySelector('#cf'); if (!fm) return;
    for (const k of ['title_th', 'title_en', 'sub_th', 'sub_en', 'link_kind', 'link_ref', 'cta_th', 'cta_en']) st[k] = fm.querySelector(`[name="${k}"]`).value.trim();
    st.sort = Number(fm.querySelector('[name="sort"]').value || 0);
    st.start_at_l = fm.querySelector('[name="start_at"]').value; st.end_at_l = fm.querySelector('[name="end_at"]').value;
  }
}

// ── แท็บความคิดเห็น (ดูแล/ลบ) ───────────────────────────────────────────────────
async function commentsTab(body) {
  const r = await rpc('adm_comments', { p_limit: 200 });
  if (!report(r)) return;
  body.innerHTML = `<div class="card">${table([L('เมื่อ', 'When'), L('ผู้เขียน', 'Author'), L('ในข่าว', 'On'), L('ข้อความ', 'Comment'), ''],
    r.data.items.map((c) => [esc(ago(c.at)), `${esc(c.name)}<br><small class="muted">${esc(c.emp_id)}</small>`, esc(c.target_title || `#${c.target_id}`),
      `<span style="white-space:pre-line">${esc(c.body)}</span>`, `<button class="btn sm ghost" data-del="${c.id}">${icon('trash', 14)} ${L('ลบ', 'Delete')}</button>`]),
    L('ยังไม่มีความคิดเห็น', 'No comments yet'))}</div>`;
  body.onclick = async (e) => {
    const d = e.target.closest('[data-del]'); if (!d) return;
    if (!await confirmBox(L('ลบความคิดเห็นนี้?', 'Delete this comment?'), L('ลบแล้วจะหายจากหน้าแอป (มีบันทึกไว้ใน log)', 'It disappears from the app (kept in the log)'))) return;
    if (report(await rpc('comment_delete', { p_comment_id: Number(d.dataset.del) }), L('ลบแล้ว', 'Deleted'))) commentsTab(body);
  };
}
