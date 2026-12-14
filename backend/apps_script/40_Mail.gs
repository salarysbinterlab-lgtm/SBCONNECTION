/**
 * 40_Mail.gs — ลืมรหัสผ่าน: ขอรหัสชั่วคราวจากฐาน แล้วส่งอีเมล (ไทย + อังกฤษ)
 * ตอบผู้ใช้แบบกลางๆ เสมอ (ไม่บอกว่ารหัสพนักงานมีจริงไหม) ยกเว้นกรณีไม่มีอีเมล / ขอเกินจำนวน
 */

function handleForgot_(body) {
  var empId = String(body.emp_id || '').trim();
  var email = String(body.email || '').trim().slice(0, 120);
  var neutral = ok_({ sent: true });
  if (!/^[A-Za-z0-9._-]{1,30}$/.test(empId) || email.indexOf('@') < 1) return neutral;

  // รหัสพนักงาน + อีเมลต้องตรงกับในฐาน (#0101) · ไม่ตรง = ตอบกลางๆ
  var r = sb_('sys_reset_issue', { p_emp_id: empId, p_email: email });
  if (!r.ok) {
    if (r.code === 'E_NO_EMAIL' || r.code === 'E_RESET_LIMIT') return r;
    return neutral;
  }
  var d = r.data;
  var subject = CFG.APP_NAME + ' — รหัสผ่านชั่วคราว / Temporary password';
  var text =
    'เรียน ' + d.name + '\n\n' +
    'รหัสผ่านชั่วคราวของคุณคือ: ' + d.code + '\n' +
    'ใช้ได้ภายใน ' + d.hours + ' ชั่วโมง เข้าสู่ระบบด้วยรหัสพนักงาน ' + d.emp_id + ' แล้วระบบจะให้ตั้งรหัสใหม่\n' +
    'ถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร รหัสเดิมยังใช้ได้\n\n' +
    '----\n' +
    'Your temporary password: ' + d.code + '\n' +
    'Valid for ' + d.hours + ' hour(s). Sign in with employee ID ' + d.emp_id + ' and set a new password.\n' +
    'If you did not request this, ignore this email.\n\n' + CFG.APP_URL;
  MailApp.sendEmail({ to: d.email, subject: subject, body: text, name: CFG.APP_NAME });
  return neutral;
}


/** รหัส 6 หลักยืนยันอีเมล (#0101) — ฐานตรวจ session + อีเมลต้องตรงกับในฐาน/ไม่ซ้ำคนอื่น แล้วคืนรหัสให้ส่งเมล */
function handleEmailCode_(body) {
  var r = sb_('sys_email_code_issue', { p_token: String(body.token || ''), p_email: String(body.email || '').trim().slice(0, 120) });
  if (!r.ok) return r;
  var d = r.data;
  MailApp.sendEmail({
    to: d.email, name: CFG.APP_NAME,
    subject: CFG.APP_NAME + ' — รหัสยืนยันอีเมล ' + d.code + ' / Email verification code',
    body: 'เรียน ' + d.name + '\n\nรหัสยืนยันอีเมลของคุณคือ: ' + d.code + '\nใช้ได้ ' + d.minutes + ' นาที ใส่รหัสนี้ในหน้า ตั้งค่า → เชื่อมต่ออีเมล\n' +
      'ถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร\n\n----\nYour verification code: ' + d.code + ' (valid ' + d.minutes + ' minutes).\n' +
      'Enter it in Settings → Link email. If you did not request this, ignore this email.\n\n' + CFG.APP_URL
  });
  return ok_({ sent: true, email: d.email });
}

/** Google Sign-In (#0101): ตรวจ id_token กับ Google ก่อน แล้วให้ฐานตัดสิน (client id · อีเมลตรงในฐาน · ผูกแล้วหรือยัง) */
function handleGoogleAuth_(body) {
  var mode = String(body.mode || '');
  if (['link', 'login', 'reset'].indexOf(mode) < 0) return fail_('E_INVALID', 'ข้อมูลไม่ถูกต้อง', 'Invalid request');
  var idt = String(body.id_token || '');
  if (!/^[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+$/.test(idt) || idt.length > 4096) return fail_('E_GOOGLE_BAD', 'ยืนยันกับ Google ไม่สำเร็จ', 'Google verification failed');
  var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idt), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return fail_('E_GOOGLE_BAD', 'ยืนยันกับ Google ไม่สำเร็จ', 'Google verification failed');
  var t = JSON.parse(res.getContentText() || '{}');
  var iss = String(t.iss || '');
  if ((iss !== 'accounts.google.com' && iss !== 'https://accounts.google.com') || Number(t.exp || 0) * 1000 < Date.now()) {
    return fail_('E_GOOGLE_BAD', 'ยืนยันกับ Google ไม่สำเร็จ', 'Google verification failed');
  }
  return sb_('sys_google_auth', {
    p_mode: mode, p_session: mode === 'link' ? String(body.token || '') : null,
    p_aud: String(t.aud || ''), p_email: String(t.email || ''), p_email_verified: String(t.email_verified) === 'true',
    p_sub: String(t.sub || ''), p_user_agent: String(body.ua || '').slice(0, 200)
  });
}
