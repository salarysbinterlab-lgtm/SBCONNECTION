/**
 * 90_Setup.gs — ตั้งค่า / เมนู / trigger
 *
 * ครั้งแรก (ทำครั้งเดียวใน Apps Script editor):
 *   1) Project Settings → Script Properties → เพิ่ม SUPABASE_SECRET_KEY = sb_secret_...
 *   2) เลือกฟังก์ชัน SB_SETUP → Run → อนุญาตสิทธิ์ (PUSH.bat เปิดหน้านี้ให้ตอนครั้งแรก)
 *      SYS_KEY ใส่จาก config\.env.secret (SETUP.bat คัดลอกให้) — สคริปต์ไม่สุ่มเอง
 * ครั้งต่อไป PUSH.bat เรียก sys_setup ให้เองทุกครั้ง (รันซ้ำได้ ไม่ทับข้อมูล)
 */

function SB_SETUP() {
  // SYS_KEY ต้นฉบับอยู่ที่ config\\.env.secret (SETUP.bat คัดลอกใส่คลิปบอร์ดให้) — ไม่สุ่มเองที่นี่ เพื่อไม่ให้สองฝั่งไม่ตรงกัน
  if (!prop_('SYS_KEY')) console.log('ยังไม่มี SYS_KEY: วางค่าจาก config\\.env.secret ที่ Project Settings → Script Properties (SETUP.bat ช่วยได้)');
  var r = setupAll_();
  console.log(JSON.stringify(r, null, 2));
  return r;
}

function SB_SYNC_NOW() {
  var r = syncAll_();
  console.log(JSON.stringify(r, null, 2));
  return r;
}

function SB_SHOW_CONFIG() {
  console.log(JSON.stringify({
    version: CFG.VERSION, ids_fingerprint: idsFingerprint_(), sheet: CFG.SHEET_ID, root: CFG.ROOT_FOLDER_ID,
    supabase: CFG.SUPABASE_URL, has_secret_key: !!prop_('SUPABASE_SECRET_KEY'), has_sys_key: !!prop_('SYS_KEY'),
    log_last_id: prop_('LOG_LAST_ID')
  }, null, 2));
}

function setupAll_() {
  if (!prop_('SUPABASE_SECRET_KEY')) throw new Error('E_CONFIG ยังไม่ได้ใส่ Script Property SUPABASE_SECRET_KEY');
  return {
    folders: ensureFolders_(),
    tabs: setupTabs_(),
    triggers: ensureTriggers_(),
    ids_fingerprint: idsFingerprint_(),
    version: CFG.VERSION
  };
}

function ensureTriggers_() {
  var want = { sbTimer_: true };
  var have = {};
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var fn = t.getHandlerFunction();
    if (want[fn] && !have[fn]) have[fn] = true;
    else if (want[fn] || /^(sb|SB)/.test(fn)) ScriptApp.deleteTrigger(t); // ซ้ำ/ของเก่า
  });
  if (!have.sbTimer_) ScriptApp.newTrigger('sbTimer_').timeBased().everyMinutes(10).create();
  return 'sync ทุก 10 นาที';
}

/** ตัวตั้งเวลา: ซิงก์ทั้งหมด (กันรันซ้อนด้วย lock) */
function sbTimer_() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try { syncAll_(); } catch (err) { console.error('sync', err && err.stack || err); }
  finally { lock.releaseLock(); }
}

/** เมนูใน Sheet (ทำงานเมื่อสคริปต์ผูกกับ Sheet นี้) */
function onOpen() {
  SpreadsheetApp.getUi().createMenu(CFG.APP_NAME)
    .addItem('ส่งข้อมูลเข้าระบบ + ดึง log ตอนนี้', 'menuSync_')
    .addSeparator()
    .addItem('ตั้งค่า / ซ่อมแท็บ', 'menuSetup_')
    .addToUi();
}

function menuSync_() {
  var r = syncAll_();
  var sent = r.in.reduce(function (a, x) { return a + (x.sent || 0); }, 0);
  var err = r.in.reduce(function (a, x) { return a + (x.err || 0); }, 0);
  SpreadsheetApp.getUi().alert('ส่งเข้าระบบ ' + sent + ' แถว' + (err ? ' (ผิด ' + err + ' แถว ดูคอลัมน์ sync_note)' : '') +
                               '\nดึง log ใหม่ ' + r.out.logs.rows + ' แถว');
}

function menuSetup_() {
  SpreadsheetApp.getUi().alert(JSON.stringify(SB_SETUP().tabs, null, 1));
}
