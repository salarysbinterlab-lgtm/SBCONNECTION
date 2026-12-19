/**
 * 20_Router.gs — ทางเข้าเดียวของ Web App
 *
 * GET  /exec                      → health (ไม่มีค่าลับ)
 * POST /exec  {action, ...}
 *   หน้าเว็บ (ใช้ token ของผู้ใช้):
 *     upload           อัปโหลดรูป (profile / evidence / news / mission / reward)
 *     forgot           ลืมรหัสผ่าน (รหัสพนักงาน + อีเมลต้องตรงกับในฐาน) → ส่งรหัสชั่วคราวทางอีเมล
 *     email_code       ขอรหัส 6 หลักยืนยันอีเมล (ต้องล็อกอินอยู่) → ส่งทางอีเมล
 *     google_auth      ตรวจ id_token กับ Google → เชื่อมบัญชี / เข้าสู่ระบบ / ลืมรหัส (#0101)
 *   PUSH.bat (ใช้ SYS_KEY):
 *     sys_setup        สร้าง/ตรวจโฟลเดอร์ + แท็บ Sheet + trigger
 *     ai_image         เจนภาพด้วย Gemini (แอดมินสิทธิ์ home.manage) → Drive img_ui
 *     sys_sync         ซิงก์ Sheet ↔ Supabase ทันที
 *     sys_changelog    ส่งรายการ CHANGELOG ลงแท็บ CHANGELOG
 *     sys_deploy_log   จดการดันลงแท็บ DEPLOY
 *     sys_backup       รับไฟล์ zip โค้ด → โฟลเดอร์ backup
 *     sys_health       health แบบละเอียด
 *
 * หมายเหตุ: หน้าเว็บส่งแบบ text/plain (เลี่ยง CORS preflight) แล้วเราแปลง JSON เอง
 */

function doGet() {
  return json_(ok_({
    service: CFG.APP_NAME + ' v3 Apps Script',
    version: CFG.VERSION,
    ids_fingerprint: idsFingerprint_(),
    configured: { supabase_key: !!prop_('SUPABASE_SECRET_KEY'), sys_key: !!prop_('SYS_KEY'), gemini: !!prop_('GEMINI_API_KEY'), facebook: !!(prop_('FB_PAGE_ID') && prop_('FB_PAGE_TOKEN')), instagram: !!(prop_('IG_USER_ID') && prop_('FB_PAGE_TOKEN')) },
    time: nowText_()
  }));
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_(fail_('E_INVALID', 'ข้อมูลไม่ถูกต้อง', 'Invalid request'));
  }
  var action = String(body.action || '');
  try {
    if (action === 'upload') return json_(handleUpload_(body));
    if (action === 'forgot') return json_(handleForgot_(body));
    if (action === 'email_code') return json_(handleEmailCode_(body));
    if (action === 'google_auth') return json_(handleGoogleAuth_(body));
    if (action === 'ai_image') return json_(handleAiImage_(body));
    if (action === 'ai_buddy') return json_(handleAiBuddy_(body));
    if (action === 'ai_draft') return json_(handleAiDraft_(body));
    if (action === 'social_sync') return json_(handleSocialSync_(body));
    if (action === 'link_preview') return json_(handleLinkPreview_(body));

    if (action.indexOf('sys_') === 0) {
      if (!sameKey_(body.key, prop_('SYS_KEY'))) return json_(fail_('E_FORBIDDEN', 'ไม่มีสิทธิ์', 'Forbidden'));
      // งานระบบทำทีละงาน (ซิงก์ตามเวลา 10 นาทีอาจกำลังทำอยู่) — รอได้ไม่เกิน 45 วิ แล้วตอบ E_BUSY ให้ลองใหม่
      var lock = LockService.getScriptLock();
      if (!lock.tryLock(45000)) return json_(fail_('E_BUSY', 'ระบบกำลังซิงก์อยู่ ลองใหม่อีกครั้ง', 'A sync is already running, try again'));
      try {
        if (action === 'sys_setup')      return json_(ok_(setupAll_()));
        if (action === 'sys_sync')       return json_(ok_(syncAll_()));
        if (action === 'sys_changelog')  return json_(ok_(appendChangelog_(body.rows || [])));
        if (action === 'sys_deploy_log') return json_(ok_(appendDeploy_(body.row || {})));
        if (action === 'sys_backup')     return json_(ok_(saveBackup_(body)));
        if (action === 'sys_health')     return json_(ok_(healthDetail_()));
      } finally {
        lock.releaseLock();
      }
    }
    return json_(fail_('E_INVALID', 'ไม่รู้จักคำสั่ง', 'Unknown action'));
  } catch (err) {
    console.error(action, err && err.stack || err);
    var msg = String(err && err.message || err);
    var code = /^E_[A-Z_]+/.test(msg) ? msg.match(/^E_[A-Z_]+/)[0] : 'E_SERVER';
    return json_(fail_(code, 'ระบบขัดข้อง กรุณาลองใหม่', 'Something went wrong'));
  }
}

function healthDetail_() {
  var out = { version: CFG.VERSION, ids_fingerprint: idsFingerprint_(), folders: {}, tabs: [], supabase: null };
  var root = DriveApp.getFolderById(CFG.ROOT_FOLDER_ID);
  Object.keys(CFG.FOLDERS).forEach(function (k) {
    out.folders[k] = root.getFoldersByName(CFG.FOLDERS[k]).hasNext();
  });
  out.tabs = ss_().getSheets().map(function (s) { return s.getName(); });
  try { out.supabase = sb_('sys_health', {}); } catch (err) { out.supabase = String(err.message || err); }
  return out;
}
