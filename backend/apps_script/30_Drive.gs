/**
 * 30_Drive.gs — โฟลเดอร์และไฟล์ใน Drive
 * หาโฟลเดอร์ย่อยจาก "ชื่อ" ใต้โฟลเดอร์หลัก (CFG.FOLDERS) → ไม่ต้องจด ID โฟลเดอร์ย่อยที่ไหนอีก
 */

var UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
var UPLOAD_MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
// ประเภทไฟล์ → สิทธิ์ที่ต้องมี (ว่าง = พนักงานทุกคนอัปของตัวเองได้)
var UPLOAD_KIND_PERM = { profile: '', cover: '', chatbg: '', evidence: '', cert: '', news: 'news.manage', mission: 'missions.manage', reward: 'rewards.manage', ui: 'home.manage' };
// ประเภทที่รับ PDF ได้ด้วย (ใบเซอร์อบรมมักเป็น PDF)
var UPLOAD_PDF_KINDS = { cert: true };
// รูปประจำตัวบุคคล: 1 คน = 1 ไฟล์ ชื่อไฟล์ = รหัสพนักงาน (เช่น img_profile/1374.jpg) · เปิดดูได้ทุกคน (สาธารณะ)
// อัปใหม่ = แทนที่ของเดิม (ไฟล์เก่าของคนนั้นในโฟลเดอร์เดียวกันลงถังขยะ เหลือไฟล์เดียวเสมอ)
var PERSON_KINDS = { profile: true, cover: true };
// รูปพื้นหลังห้องแชท: 1 ห้อง = 1 ไฟล์ (ใครอัปใหม่เขียนทับ/ลงถังขยะไฟล์เก่าของห้องนั้น ไม่กินพื้นที่)
var ROOM_KINDS = { chatbg: true };

function folder_(kind) {
  var name = CFG.FOLDERS[kind];
  if (!name) throw new Error('E_INVALID ไม่รู้จักโฟลเดอร์ ' + kind);
  var cacheKey = 'FOLDER_' + kind.toUpperCase();
  var cached = prop_(cacheKey);
  if (cached) {
    try {
      var f = DriveApp.getFolderById(cached);
      if (!f.isTrashed() && f.getName() === name) return f;
    } catch (err) { /* หาใหม่ */ }
  }
  var root = DriveApp.getFolderById(CFG.ROOT_FOLDER_ID);
  var it = root.getFoldersByName(name);
  var folder = it.hasNext() ? it.next() : root.createFolder(name);
  setProp_(cacheKey, folder.getId());
  return folder;
}

function ensureFolders_() {
  var out = {};
  Object.keys(CFG.FOLDERS).forEach(function (k) {
    var root = DriveApp.getFolderById(CFG.ROOT_FOLDER_ID);
    var existed = root.getFoldersByName(CFG.FOLDERS[k]).hasNext();
    folder_(k);
    out[CFG.FOLDERS[k]] = existed ? 'มีอยู่แล้ว' : 'สร้างใหม่';
  });
  return out;
}

/** body: {action:'upload', token, kind, name, mime, base64, ref_type?, ref_id?} */
function handleUpload_(body) {
  var kind = String(body.kind || '');
  if (!(kind in UPLOAD_KIND_PERM)) return fail_('E_INVALID', 'ประเภทไฟล์ไม่ถูกต้อง', 'Invalid file kind');
  var mime = String(body.mime || '').toLowerCase();
  var isPdf = mime === 'application/pdf' && UPLOAD_PDF_KINDS[kind] === true;
  if (!UPLOAD_MIME[mime] && !isPdf) return fail_('E_INVALID', UPLOAD_PDF_KINDS[kind] ? 'รองรับรูป JPG PNG WEBP GIF หรือ PDF' : 'รองรับเฉพาะรูป JPG PNG WEBP GIF', UPLOAD_PDF_KINDS[kind] ? 'Images or PDF only' : 'Only JPG PNG WEBP GIF images');
  var ext = isPdf ? 'pdf' : UPLOAD_MIME[mime];
  var b64 = String(body.base64 || '').replace(/^data:[^,]+,/, '').replace(/\s/g, '');
  if (!b64 || b64.length > Math.ceil(UPLOAD_MAX_BYTES * 4 / 3) + 8) return fail_('E_INVALID', 'ไฟล์ใหญ่เกิน 5 MB', 'File larger than 5 MB');

  var s = sb_('sys_session', { p_token: String(body.token || '') });
  if (!s.ok) return s;
  var emp = s.data.emp_id;
  var need = UPLOAD_KIND_PERM[kind];
  if (need && (s.data.perms || []).indexOf(need) < 0) return fail_('E_FORBIDDEN', 'ไม่มีสิทธิ์', 'Forbidden');

  var bytes = Utilities.base64Decode(b64);
  if (bytes.length > UPLOAD_MAX_BYTES) return fail_('E_INVALID', 'ไฟล์ใหญ่เกิน 5 MB', 'File larger than 5 MB');
  var folderKind = kind === 'evidence' ? 'evidence' : kind;
  var stamp = Utilities.formatDate(new Date(), CFG.TIMEZONE, 'yyyyMMdd_HHmmss');
  var person = PERSON_KINDS[kind] === true;
  var isRoom = ROOM_KINDS[kind] === true;
  var roomKey = isRoom ? String(body.ref_id || '').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) : '';
  if (isRoom && !roomKey) return fail_('E_INVALID', 'ไม่ระบุห้องแชท', 'Missing chat room');
  var fileName = person ? emp + '.' + ext : isRoom ? 'chatbg_' + roomKey + '.' + ext : kind + '_' + emp + '_' + stamp + '.' + ext;
  var folder = folder_(folderKind);
  var file = folder.createFile(Utilities.newBlob(bytes, mime, fileName));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  var reg = sb_('sys_file_register', {
    p_file_id: file.getId(), p_kind: kind, p_owner: emp,
    p_ref_type: body.ref_type || null, p_ref_id: body.ref_id ? String(body.ref_id) : null,
    p_name: String(body.name || fileName).slice(0, 200), p_mime: mime, p_bytes: bytes.length
  });
  if (!reg.ok) {
    file.setTrashed(true);
    return reg;
  }
  // ลงทะเบียนสำเร็จแล้วค่อยเก็บกวาดของเดิม (ถ้าพังกลางทาง รูปเดิมยังอยู่)
  if (person) replacePersonFiles_(folder, kind, emp, file.getId(), reg.data.old_file_id);
  if (isRoom) replaceRoomFiles_(folder, 'chatbg_' + roomKey, file.getId());
  return ok_({ file_id: file.getId(), url: reg.data.url });
}

function replaceRoomFiles_(folder, prefix, keepId) {
  Object.keys(UPLOAD_MIME).forEach(function (m) {
    var it = folder.getFilesByName(prefix + '.' + UPLOAD_MIME[m]);
    while (it.hasNext()) {
      var f = it.next();
      try { if (f.getId() !== keepId && !f.isTrashed()) f.setTrashed(true); } catch (err) { /* ข้าม */ }
    }
  });
}

/** ไฟล์รูปเก่าของคนนี้ในโฟลเดอร์เดียวกัน → ถังขยะ: ชื่อรหัส (นามสกุลอื่น), ชื่อแบบเก่า <kind>_<รหัส>_<เวลา>, และไฟล์ที่ฐานจำไว้ */
function replacePersonFiles_(folder, kind, emp, keepId, oldId) {
  var trash = function (f) {
    try { if (f.getId() !== keepId && !f.isTrashed()) f.setTrashed(true); } catch (err) { /* ข้าม */ }
  };
  Object.keys(UPLOAD_MIME).forEach(function (m) {
    var it = folder.getFilesByName(emp + '.' + UPLOAD_MIME[m]);
    while (it.hasNext()) trash(it.next());
  });
  var q = "title contains '" + (kind + '_' + emp + '_').replace(/['\\]/g, '') + "' and trashed = false";
  var it2 = folder.searchFiles(q);
  while (it2.hasNext()) {
    var f2 = it2.next();
    if (f2.getName().indexOf(kind + '_' + emp + '_') === 0) trash(f2);
  }
  if (oldId) {
    try {
      var old = DriveApp.getFileById(oldId);
      if (old.getParents().hasNext() && old.getParents().next().getId() === folder.getId()) trash(old);
    } catch (err) { /* ไฟล์เก่าอยู่ที่อื่น (ระบบเดิม) ไม่แตะ */ }
  }
}

/** body: {action:'sys_backup', key, name, base64} → โฟลเดอร์ backup (เก็บ 20 ไฟล์ล่าสุด) */
function saveBackup_(body) {
  var name = String(body.name || ('code_' + Date.now() + '.zip')).replace(/[^\w.\-]/g, '_');
  var bytes = Utilities.base64Decode(String(body.base64 || ''));
  var f = folder_('backup');
  var file = f.createFile(Utilities.newBlob(bytes, 'application/zip', name));
  var files = [];
  var it = f.getFiles();
  while (it.hasNext()) files.push(it.next());
  files.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  files.slice(20).forEach(function (x) { x.setTrashed(true); });
  return { file_id: file.getId(), name: name, bytes: bytes.length, kept: Math.min(files.length, 20) };
}

// ── เจนภาพด้วย Gemini (การ์ดหน้าแรก / แบนเนอร์) ───────────────────────────────────
// ตั้งค่าใน Project Settings > Script Properties:
//   GEMINI_API_KEY      = คีย์จาก Google AI Studio (ห้ามใส่ในหน้าเว็บ/ไฟล์/แชท)
//   GEMINI_IMAGE_MODEL  = (ไม่บังคับ) ค่าเริ่มต้น gemini-3.1-flash-image
// body: {action:'ai_image', token, prompt, aspect:'16:9'|'21:9'|'4:3'|'1:1', use:'feature'|'hero'}
var AI_ASPECTS = { '16:9': 1, '21:9': 1, '4:3': 1, '1:1': 1, '3:2': 1 };
var AI_STYLE = 'Polished, modern illustration or photo-style image for the internal employee app of SB Interlab, '
  + 'a Thai cosmetics manufacturer. Clean, bright, friendly, professional. Colour palette leaning on teal (#00c3b3), '
  + 'deep navy (#111821), white and warm cream. Leave calm empty space for a text overlay. '
  + 'Do NOT put any words, letters, numbers, logos or watermarks in the image.';

function handleAiImage_(body) {
  var s = sb_('sys_session', { p_token: String(body.token || '') });
  if (!s.ok) return s;
  if ((s.data.perms || []).indexOf('home.manage') < 0) return fail_('E_FORBIDDEN', 'ไม่มีสิทธิ์', 'Forbidden');
  var key = prop_('GEMINI_API_KEY');
  if (!key) return fail_('E_AI_OFF', 'ยังไม่ได้ใส่ GEMINI_API_KEY ใน Script Properties ของ Apps Script', 'GEMINI_API_KEY is not set in Apps Script Script Properties');
  var prompt = String(body.prompt || '').replace(/\s+/g, ' ').trim().slice(0, 800);
  if (prompt.length < 3) return fail_('E_INVALID', 'พิมพ์คำอธิบายภาพก่อน', 'Describe the image first');
  var aspect = AI_ASPECTS[body.aspect] ? body.aspect : '16:9';
  var model = prop_('GEMINI_IMAGE_MODEL') || 'gemini-3.1-flash-image';

  var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-goog-api-key': key },
    payload: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: AI_STYLE + '\n\nImage: ' + prompt }] }],
      generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: aspect } }
    })
  });
  var code = res.getResponseCode();
  var json = {};
  try { json = JSON.parse(res.getContentText()); } catch (e) { /* ข้อความไม่ใช่ JSON */ }
  if (code !== 200) {
    var msg = (json.error && json.error.message) || ('HTTP ' + code);
    console.error('gemini', code, msg);
    return fail_('E_AI', 'สร้างภาพไม่สำเร็จ: ' + String(msg).slice(0, 160), 'Image generation failed: ' + String(msg).slice(0, 160));
  }
  var part = null;
  ((json.candidates || [])[0] || { content: { parts: [] } }).content.parts.forEach(function (p) {
    var d = p.inlineData || p.inline_data;
    if (!part && d && d.data) part = d;
  });
  if (!part) return fail_('E_AI', 'AI ไม่ได้ส่งภาพกลับมา ลองเปลี่ยนคำอธิบาย', 'No image returned, try another description');

  var mime = String(part.mimeType || part.mime_type || 'image/png').toLowerCase();
  var ext = UPLOAD_MIME[mime] || 'png';
  var bytes = Utilities.base64Decode(part.data);
  var stamp = Utilities.formatDate(new Date(), CFG.TIMEZONE, 'yyyyMMdd_HHmmss');
  var file = folder_('ui').createFile(Utilities.newBlob(bytes, mime, 'ai_' + (body.use === 'hero' ? 'hero' : 'feature') + '_' + stamp + '.' + ext));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  file.setDescription('AI (' + model + '): ' + prompt);
  var reg = sb_('sys_file_register', { p_file_id: file.getId(), p_kind: 'ui', p_owner: s.data.emp_id, p_ref_type: 'ai',
    p_ref_id: null, p_name: file.getName(), p_mime: mime, p_bytes: bytes.length });
  if (!reg.ok) { file.setTrashed(true); return reg; }
  sb_('sys_ai_image_log', { p_emp: s.data.emp_id, p_file_id: file.getId(), p_prompt: prompt, p_model: model });
  return ok_({ file_id: file.getId(), url: reg.data.url, model: model });
}

// ── ดึงภาพตัวอย่างและข้อความ OpenGraph จากลิงก์ภายนอก (Facebook / TikTok / YouTube / Web) ──
function handleLinkPreview_(body) {
  var s = sb_('sys_session', { p_token: String(body.token || '') });
  if (!s.ok) return s;
  var perms = s.data.perms || [];
  if (perms.indexOf('news.manage') < 0 && perms.indexOf('missions.manage') < 0) return fail_('E_FORBIDDEN', 'ไม่มีสิทธิ์', 'Forbidden');
  var url = String(body.url || '').trim();
  if (!/^https?:\/\/[^/\s]+/i.test(url) || url.length > 1000) return fail_('E_INVALID', 'ลิงก์ไม่ถูกต้อง', 'Invalid URL');
  if (/^https?:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/i.test(url)) {
    return fail_('E_INVALID', 'ไม่อนุญาตลิงก์ภายใน', 'Local URLs are not allowed');
  }
  try {
    var res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true,
      followRedirects: true,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SBCarePreview/1.0)', 'Accept-Language': 'th,en;q=0.8' }
    });
    var html = String(res.getContentText() || '').slice(0, 120000);
    var meta = function (prop) {
      var r1 = new RegExp('<meta[^>]+(?:property|name)=["\']' + prop + '["\'][^>]+content=["\']([^"\']*)["\']', 'i');
      var r2 = new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]+(?:property|name)=["\']' + prop + '["\']', 'i');
      var m = html.match(r1) || html.match(r2);
      return m ? decodeHtml_(m[1]).trim() : '';
    };
    var tm = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    var title = meta('og:title') || meta('twitter:title') || (tm ? decodeHtml_(tm[1]).trim() : '');
    var desc = meta('og:description') || meta('twitter:description') || meta('description') || '';
    var image = meta('og:image') || meta('twitter:image') || '';
    var site = meta('og:site_name') || (url.match(/^https?:\/\/(?:www\.)?([^\/]+)/i) || ['', ''])[1];
    return ok_({
      url: url,
      title: title.slice(0, 160),
      desc: desc.slice(0, 280),
      image: /^https?:\/\//i.test(image) ? image.slice(0, 600) : '',
      site: String(site || '').slice(0, 60)
    });
  } catch (err) {
    return fail_('E_SERVER', 'ดึงตัวอย่างลิงก์ไม่ได้ (แพลตฟอร์มอาจบล็อก) แต่ยังบันทึกลิงก์ได้ตามปกติ', 'Could not fetch preview');
  }
}

function decodeHtml_(s) {
  return String(s || '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'");
}
