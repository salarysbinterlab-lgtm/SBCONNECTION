/**
 * 10_Core.gs — ตัวช่วยกลาง: ค่าตั้ง, เรียก Supabase, ตอบ JSON, ล็อก
 *
 * ค่าที่ไม่ลับมาจาก 00_Config.gs (สร้างอัตโนมัติจาก config/ids.json — ห้ามแก้มือ)
 * ค่าลับอยู่ใน Script Properties เท่านั้น:
 *   SUPABASE_SECRET_KEY   (sb_secret_...)  Supabase → Project Settings → API Keys → Secret keys
 *   SYS_KEY               กุญแจที่ PUSH.bat ใช้คุยกับสคริปต์นี้ (ค่าเดียวกับใน config\.env.secret)
 */

function prop_(name) {
  return PropertiesService.getScriptProperties().getProperty(name) || '';
}

function setProp_(name, value) {
  PropertiesService.getScriptProperties().setProperty(name, String(value));
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function ok_(data) { return { ok: true, data: data || {} }; }
function fail_(code, th, en) { return { ok: false, code: code, th: th || code, en: en || code }; }

/** เรียกฟังก์ชันใน schema api ของ Supabase ด้วย secret key */
/** คีย์ใหม่ (sb_secret_…) ส่งใน apikey อย่างเดียว · คีย์เก่าแบบ JWT (eyJ…) ส่ง Bearer ด้วยตามเดิม */
function sbHeaders_(key) {
  var h = { apikey: key, 'Content-Profile': CFG.SUPABASE_SCHEMA, 'Accept-Profile': CFG.SUPABASE_SCHEMA };
  if (key.indexOf('eyJ') === 0) h.Authorization = 'Bearer ' + key;
  return h;
}

function sb_(fn, args) {
  var key = prop_('SUPABASE_SECRET_KEY');
  if (!key) throw new Error('E_CONFIG ยังไม่ได้ใส่ Script Property SUPABASE_SECRET_KEY');
  var res = UrlFetchApp.fetch(CFG.SUPABASE_URL + '/rest/v1/rpc/' + fn, {
    method: 'post',
    contentType: 'application/json',
    headers: sbHeaders_(key),
    payload: JSON.stringify(args || {}),
    muteHttpExceptions: true
  });
  var code = res.getResponseCode();
  var text = res.getContentText();
  if (code >= 300) throw new Error('SUPABASE_' + code + ' ' + fn + ': ' + text.slice(0, 300));
  return JSON.parse(text);
}

/** เทียบกุญแจแบบเวลาคงที่ */
function sameKey_(a, b) {
  a = String(a || ''); b = String(b || '');
  if (!a || !b || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function sha256Hex_(text) {
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8);
  return raw.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function ss_() {
  return SpreadsheetApp.openById(CFG.SHEET_ID);
}

function nowText_() {
  return Utilities.formatDate(new Date(), CFG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
}

/** ลายนิ้วมือ ID ที่สคริปต์นี้ใช้อยู่จริง (เทียบกับ config/ids.json ตอน PUSH) */
function idsFingerprint_() {
  return sha256Hex_([CFG.SUPABASE_URL, CFG.SHEET_ID, CFG.ROOT_FOLDER_ID, CFG.APP_URL].join('|')).slice(0, 16);
}
