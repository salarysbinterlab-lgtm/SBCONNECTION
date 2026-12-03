/**
 * 40_Mail.gs — ลืมรหัสผ่าน: ขอรหัสชั่วคราวจากฐาน แล้วส่งอีเมล (ไทย + อังกฤษ)
 * ตอบผู้ใช้แบบกลางๆ เสมอ (ไม่บอกว่ารหัสพนักงานมีจริงไหม) ยกเว้นกรณีไม่มีอีเมล / ขอเกินจำนวน
 */

function handleForgot_(body) {
  var empId = String(body.emp_id || '').trim();
  var neutral = ok_({ sent: true });
  if (!/^[A-Za-z0-9._-]{1,30}$/.test(empId)) return neutral;

  var r = sb_('sys_reset_issue', { p_emp_id: empId });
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
