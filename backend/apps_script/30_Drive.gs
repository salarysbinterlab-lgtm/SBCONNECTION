/**
 * 30_Drive.gs — โฟลเดอร์และไฟล์ใน Drive
 * หาโฟลเดอร์ย่อยจาก "ชื่อ" ใต้โฟลเดอร์หลัก (CFG.FOLDERS) → ไม่ต้องจด ID โฟลเดอร์ย่อยที่ไหนอีก
 */

var UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
var UPLOAD_MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
// ประเภทไฟล์ → สิทธิ์ที่ต้องมี (ว่าง = พนักงานทุกคนอัปของตัวเองได้)
var UPLOAD_KIND_PERM = { profile: '', evidence: '', news: 'news.manage', mission: 'missions.manage', reward: 'rewards.manage' };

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
  if (!UPLOAD_MIME[mime]) return fail_('E_INVALID', 'รองรับเฉพาะรูป JPG PNG WEBP GIF', 'Only JPG PNG WEBP GIF images');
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
  var fileName = kind + '_' + emp + '_' + stamp + '.' + UPLOAD_MIME[mime];
  var file = folder_(folderKind).createFile(Utilities.newBlob(bytes, mime, fileName));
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
  // รูปโปรไฟล์เก่า → ถังขยะ (เฉพาะไฟล์ในโฟลเดอร์ img_profile ของระบบใหม่)
  if (kind === 'profile' && reg.data.old_file_id) {
    try {
      var old = DriveApp.getFileById(reg.data.old_file_id);
      if (old.getParents().hasNext() && old.getParents().next().getId() === folder_('profile').getId()) old.setTrashed(true);
    } catch (err) { /* ไฟล์เก่าอยู่ที่อื่น ไม่แตะ */ }
  }
  return ok_({ file_id: file.getId(), url: reg.data.url });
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
