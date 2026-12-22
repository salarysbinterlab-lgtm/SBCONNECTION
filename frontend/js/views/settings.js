// js/views/settings.js — ตั้งค่าทั้งหมดรวมที่เดียว: โปรไฟล์ · ความปลอดภัย · ธีม/สี · ภาษา · เกี่ยวกับ
import { CONFIG } from '../core/config.js';
import { rpc, gas, uploadImage, errText } from '../core/api.js';
import { cropImage } from '../core/cropper.js';
import { S, savePrefs, isAdmin } from '../core/state.js';
import { ACCENTS, resolvedColors, applyTheme } from '../core/theme.js';
import { L, esc, icon, avatar, pick, report, toast, modal, shrinkImage, lang, $, $$ } from '../core/ui.js';
import { go } from '../core/router.js';
import { PW_RULES } from './login.js';

const SECTIONS = () => [
  ['profile', 'user', L('โปรไฟล์', 'Profile')],
  ['security', 'lock', L('รหัสผ่านและความปลอดภัย', 'Password & security')],
  ['email', 'mail', L('เชื่อมต่ออีเมล', 'Link email')],
  ['appearance', 'palette', L('ธีมและการแสดงผล', 'Theme & display')],
  ['language', 'link', L('ภาษา', 'Language')],
  ['about', 'info', L('เกี่ยวกับ', 'About')],
];

export default async function settings(view, sec = 'profile') {
  view.innerHTML = `<div class="page gc3d-page" style="max-width:1100px">
    <section class="gc3d-hero p3d-hero p3d-hist">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in">
        <div class="gc3d-hero-top"><span class="sp-live-pill"><i class="sp-live-dot"></i> ⚙️ SB SETTINGS 3D</span></div>
        <h2 class="gc3d-title">${L('ตั้งค่าบัญชี & ธีมแอป', 'Account & App Settings')}</h2>
        <p class="gc3d-sub" style="margin-bottom:0">${L('จัดการรูปโปรไฟล์ ความปลอดภัย อีเมล โหมดมืด/สว่าง สีธีม และภาษาของแอป', 'Manage profile, security, email, dark/light theme, accent colors & language')}</p>
      </div>
    </section>
    <div class="settings-grid">
      <nav class="card side-menu gc3d-cab">${SECTIONS().map(([k, ic, t]) => `<a href="#/settings/${k}" class="${k === sec ? 'on' : ''}">${icon(ic, 18)} ${esc(t)}</a>`).join('')}
        ${isAdmin() ? `<a href="admin.html">${icon('shield', 18)} ${L('ระบบแอดมิน', 'Admin console')}</a>` : ''}
        <a href="#" data-logout>${icon('logout', 18)} ${L('ออกจากระบบ', 'Sign out')}</a></nav>
      <section class="card pad gc3d-cab" id="sec"></section></div></div>`;
  view.addEventListener('click', async (e) => {
    if (e.target.closest('[data-logout]')) { e.preventDefault(); const { logout } = await import('../app.js'); logout(); }
  });
  const box = $('#sec', view);
  ({ profile, security, email: emailLink, appearance, language, about }[sec] || profile)(box);
}

function profile(box) {
  const me = S.me;
  box.innerHTML = `<h3>${L('โปรไฟล์', 'Profile')}</h3>
    <div class="set-row">${avatar(me.avatar, me.name, 84)}
      <div class="grow"><h4>${esc(me.name)}</h4><p>${esc(me.emp_id)} · ${esc(pick(me, 'pos') || '')} ${pick(me, 'dept') ? '· ' + esc(pick(me, 'dept')) : ''}</p></div>
      <div class="row wrap" style="gap:8px"><button class="btn" id="up">${icon('upload', 18)} ${L('เปลี่ยนรูปโปรไฟล์', 'Change photo')}</button>
        <button class="btn ghost" id="upCov">${icon('image', 18)} ${L('เปลี่ยนรูปหน้าปก', 'Change cover')}</button></div></div>
    <div class="set-row"><div class="grow"><h4>${L('ชื่อ (ไทย)', 'Name (Thai)')}</h4><p>${esc([me.first_th, me.last_th].filter(Boolean).join(' ') || '-')}${me.nick_th ? ` (${esc(me.nick_th)})` : ''}</p></div></div>
    <div class="set-row"><div class="grow"><h4>${L('ชื่อ (อังกฤษ)', 'Name (English)')}</h4><p>${esc([me.first_en, me.last_en].filter(Boolean).join(' ') || '-')}${me.nick_en ? ` (${esc(me.nick_en)})` : ''}</p></div></div>
    <div class="set-row"><div class="grow"><h4>${L('แสดงวันเกิดให้เพื่อนเห็น', 'Show my birthday to colleagues')}</h4>
      <p>${L('แสดงแค่วันและเดือน ไม่แสดงปีเกิด · ปิดแล้วจะไม่ขึ้นในโปรไฟล์และ "วันนี้มีอะไร"', 'Day and month only · when off it is hidden from your profile and celebrations')}</p></div>
      <label class="switch"><input type="checkbox" id="bday" ${S.prefs.show_birthday === false ? '' : 'checked'}><span></span></label></div>
    <div class="set-row"><div class="grow"><h4>${L('แสดงเบอร์โทรและอีเมลในสมุดรายชื่อ', 'Show my phone and email in the directory')}</h4>
      <p>${L('ค่าเริ่มต้นปิดไว้ · เปิดแล้วเพื่อนร่วมงานเห็นเบอร์/อีเมลที่ HR บันทึกไว้', 'Off by default · when on, colleagues see the phone/email HR has on file')}</p></div>
      <label class="switch"><input type="checkbox" id="contact" ${S.prefs.show_contact === true ? 'checked' : ''}><span></span></label></div>
    <div class="set-row"><div class="grow"><h4>${L('หน้าโปรไฟล์ของฉัน', 'My profile page')}</h4><p>${L('ดูว่าเพื่อนเห็นอะไร: เหรียญ คำชื่นชม อายุงาน', 'See what colleagues see: medals, kudos, years')}</p></div>
      <a class="btn" href="#/people/${encodeURIComponent(me.emp_id)}">${icon('eye', 16)} ${L('เปิดดู', 'View')}</a></div>
    <p class="muted small" style="margin-top:14px">${icon('info', 14)} ${L('ชื่อ แผนก ตำแหน่ง อีเมล มาจากฝ่ายบุคคล ถ้าไม่ถูกต้องแจ้งฝ่ายบุคคลให้แก้ใน Sheet ระบบจะอัปเดตเอง', 'Name, department, position and email come from HR. Ask HR to fix them in the Sheet if wrong.')}</p>`;
  $('#bday', box).onchange = async (e) => {
    const r = await savePrefs({ show_birthday: e.target.checked });
    report(r, e.target.checked ? L('เพื่อนเห็นวันเกิดแล้ว', 'Birthday visible') : L('ซ่อนวันเกิดแล้ว', 'Birthday hidden'));
  };
  $('#contact', box).onchange = async (e) => {
    const r = await savePrefs({ show_contact: e.target.checked });
    report(r, e.target.checked ? L('เพื่อนเห็นเบอร์/อีเมลในสมุดรายชื่อแล้ว', 'Contact details visible') : L('ซ่อนเบอร์/อีเมลแล้ว', 'Contact details hidden'));
  };
  $('#upCov', box).onclick = async () => {
    const [{ coverPicker }, pr] = await Promise.all([import('./profile.js'), rpc('profile', { p_emp: me.emp_id })]);
    if (pr.ok) await coverPicker(pr.data);
  };
  $('#up', box).onclick = () => {
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
    inp.onchange = async () => {
      const f = inp.files?.[0]; if (!f) return;
      // #0147: ครอปเป็นวงกลม 1:1 ก่อน รูปโปรไฟล์จะได้ไม่โดนตัดหัวตอนแสดงผล
      const cut = await cropImage(f, { aspect: 1, out: 600, round: true, title: L('ปรับรูปโปรไฟล์', 'Adjust your photo') });
      if (!cut) return;
      const btn = $('#up', box); btn.disabled = true; btn.textContent = L('กำลังอัปโหลด…', 'Uploading…');
      const r = await uploadImage(cut, 'profile');
      btn.disabled = false;
      if (report(r, L('เปลี่ยนรูปแล้ว', 'Photo updated'))) {
        S.me.avatar = r.data.url;
        const { mountShell } = await import('../app.js');
        await mountShell(); go('settings/profile');
      } else btn.innerHTML = `${icon('upload', 18)} ${L('เปลี่ยนรูปโปรไฟล์', 'Change photo')}`;
    };
    inp.click();
  };
}

function security(box) {
  const pwIn = (id, label, auto, max = 32) => `<label class="f"><span>${label}</span>
    <div class="pw-wrap"><input class="input" type="password" id="${id}" autocomplete="${auto}" maxlength="${max}" required>
    <button type="button" class="icon-btn eye" data-seye="${id}" aria-label="${L('แสดงรหัส', 'Show password')}">${icon('eye', 18)}</button></div></label>`;
  box.innerHTML = `<h3>${L('รหัสผ่านและความปลอดภัย', 'Password & security')}</h3>
    <form id="pw" style="max-width:440px" novalidate>
      ${pwIn('o', L('รหัสผ่านปัจจุบัน', 'Current password'), 'current-password', 72)}
      ${pwIn('n1', L('รหัสผ่านใหม่', 'New password'), 'new-password', 32)}
      <ul class="rules" id="sRules" style="margin:6px 0 12px">${PW_RULES.map((r) => `<li>${icon('check', 14)} ${L(r.th, r.en)}</li>`).join('')}
        <li class="tip">${icon('info', 14)} ${L('คำแนะนำ (ไม่บังคับ): 8 ตัวขึ้นไป ผสมพิมพ์ใหญ่ พิมพ์เล็ก และตัวเลข', 'Optional tip: 8+ characters mixing upper, lower case and digits')}</li></ul>
      ${pwIn('n2', L('ยืนยันรหัสผ่านใหม่', 'Confirm new password'), 'new-password', 32)}
      <button class="btn primary">${L('เปลี่ยนรหัสผ่าน', 'Change password')}</button></form>
    <div class="set-row" style="margin-top:24px"><div class="grow"><h4>${L('ออกจากระบบทุกเครื่อง', 'Sign out everywhere')}</h4>
      <p>${L('ใช้เมื่อลืมออกจากระบบที่เครื่องอื่น หรือสงสัยว่ามีคนใช้บัญชี', 'Use if you forgot to sign out somewhere or suspect misuse')}</p></div>
      <button class="btn danger" id="all">${icon('logout', 18)} ${L('ออกทุกเครื่อง', 'Sign out all')}</button></div>`;
  const form = $('#pw', box), n1 = $('#n1', box);
  const paintRules = () => [...$('#sRules', box).children].forEach((li, i) => { if (PW_RULES[i]) li.classList.toggle('ok', PW_RULES[i].test(n1.value)); });
  n1.addEventListener('input', paintRules);
  form.addEventListener('click', (e) => {
    const eye = e.target.closest('[data-seye]');
    if (!eye) return;
    e.preventDefault();
    const i = $('#' + eye.dataset.seye, box);
    if (!i) return;
    const show = i.type === 'password';
    i.type = show ? 'text' : 'password';
    eye.classList.toggle('on', show);
    eye.setAttribute('aria-pressed', show ? 'true' : 'false');
    i.focus();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const o = $('#o', box).value, a = n1.value, b = $('#n2', box).value;
    if (!PW_RULES.every((r) => r.test(a))) return toast(L('รหัสผ่านต้องยาว 6 ตัวขึ้นไป และมีทั้งภาษาอังกฤษ + ตัวเลข', 'Password must be 6+ chars with both English letters & digits'), 'bad');
    if (a !== b) return toast(L('ยืนยันรหัสผ่านไม่ตรงกัน', 'Passwords do not match'), 'bad');
    const r = await rpc('auth_change_password', { p_old: o, p_new: a });
    if (report(r, L('เปลี่ยนรหัสผ่านแล้ว เครื่องอื่นจะถูกออกจากระบบ', 'Password changed. Other devices were signed out.'))) {
      e.target.reset();
      paintRules();
    }
  });
  $('#all', box).onclick = async () => {
    const ok = await modal({ title: L('ออกจากระบบทุกเครื่อง?', 'Sign out everywhere?'), body: `<p>${L('รวมเครื่องนี้ด้วย ต้องเข้าสู่ระบบใหม่', 'Including this device. You will need to sign in again.')}</p>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('ออกทุกเครื่อง', 'Sign out all'), kind: 'danger', value: true }] });
    if (ok) { const { logout } = await import('../app.js'); logout(true); }
  };
}

// ── เชื่อมต่ออีเมล (#0101): ไม่บังคับ · Google หรือรหัส 6 หลักทางเมล · ใช้กับ "ลืมรหัสผ่าน" ──
async function emailLink(box) {
  box.innerHTML = '<div class="skel"></div>';
  const r = await rpc('email_link_status');
  if (!box.isConnected || !report(r)) return;
  const d = r.data, has = !!d.email;
  box.innerHTML = `<h3>${L('เชื่อมต่ออีเมล', 'Link email')}</h3>
    <p class="muted">${L('ไม่บังคับ · เชื่อมแล้วใช้ "ลืมรหัสผ่าน" ตั้งรหัสใหม่เองได้ (ใส่รหัสพนักงาน + อีเมลนี้) หรือกดยืนยันด้วย Google · ไม่เชื่อมก็ให้แอดมินออกรหัสให้ได้เหมือนเดิม',
      'Optional · once linked you can reset your own password ("Forgot password" with your employee ID + this email) or confirm with Google · admins can still issue a temporary password')} · <a href="/privacy.html" target="_blank" rel="noopener">${L('นโยบายความเป็นส่วนตัว', 'Privacy policy')}</a></p>
    <div class="em-status ${d.verified ? 'ok' : ''}">${icon(d.verified ? 'check' : 'mail', 20)}
      <div class="grow"><b>${d.verified ? L('ยืนยันอีเมลแล้ว', 'Email verified') : has ? L('ยังไม่ได้ยืนยันอีเมล', 'Email not verified yet') : L('ยังไม่มีอีเมลในระบบ', 'No email on file')}</b>
        <small class="muted">${has ? esc(d.email) : L('เชื่อมอีเมลของคุณเองได้เลย', 'You can link your own email')}${d.google ? ' · Google ✓' : ''}</small></div></div>
    ${d.google_enabled ? `<div class="em-block"><h4>${L('เชื่อมกับ Google', 'Link with Google')}</h4>
        <p class="muted small">${has ? L('ใช้บัญชี Google ที่เป็นอีเมลเดียวกับในระบบ', 'Use the Google account with the same email as on file') : L('อีเมลของบัญชี Google จะถูกบันทึกเป็นอีเมลของคุณ', 'Your Google account email will be saved as your email')}</p>
        ${d.google ? `<button class="btn" id="unG">${icon('x', 16)} ${L('ยกเลิกการเชื่อม Google', 'Unlink Google')}</button>` : '<div id="gBtn" class="em-gbtn"></div>'}</div>` : ''}
    ${d.verified ? '' : `<div class="em-block"><h4>${L('ยืนยันด้วยรหัสทางอีเมล', 'Verify with an email code')}</h4>
      <form id="ec" class="em-row" novalidate>
        <input class="input" id="em" type="email" maxlength="120" value="${esc(d.email || '')}" ${has ? 'readonly' : ''} placeholder="name@example.com">
        <button class="btn primary" id="send">${L('ส่งรหัส', 'Send code')}</button></form>
      ${has ? `<p class="muted small">${L('อยากเปลี่ยนอีเมล? ให้แอดมินแก้ในระบบก่อน', 'Need a different email? Ask an admin to update it first')}</p>` : ''}
      <form id="vc" class="em-row" novalidate ${d.pending ? '' : 'hidden'}>
        <input class="input" id="code" inputmode="numeric" maxlength="6" placeholder="${L('รหัส 6 หลัก', '6-digit code')}" autocomplete="one-time-code">
        <button class="btn primary">${L('ยืนยัน', 'Verify')}</button></form></div>`}`;
  const reload = () => emailLink(box);
  if (!d.verified) $('#ec', box).addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#send', box); btn.disabled = true;
    const x = await gas('email_code', { email: $('#em', box).value.trim() });
    btn.disabled = false;
    if (!x.ok) return toast(errText(x, lang()), 'bad', 6000);
    toast(L(`ส่งรหัสไปที่ ${x.data.email} แล้ว (ใช้ได้ 15 นาที)`, `Code sent to ${x.data.email} (valid 15 min)`), 'ok', 6000);
    $('#vc', box).hidden = false; $('#code', box).focus();
  });
  if (!d.verified) $('#vc', box).addEventListener('submit', async (e) => {
    e.preventDefault();
    if (report(await rpc('email_code_verify', { p_code: $('#code', box).value.trim() }), L('ยืนยันอีเมลแล้ว', 'Email verified'))) reload();
  });
  const un = $('#unG', box);
  if (un) un.onclick = async () => { if (report(await rpc('email_unlink_google'), L('ยกเลิกการเชื่อม Google แล้ว', 'Google unlinked'))) reload(); };
  const g = $('#gBtn', box);
  if (g) {
    const { googleButton, googleAuth } = await import('../core/google.js');
    googleButton(g, async (idt) => {
      const x = await googleAuth('link', idt);
      if (!x.ok) return toast(errText(x, lang()), 'bad', 7000);
      toast(L('เชื่อมกับ Google แล้ว', 'Linked with Google')); reload();
    }, { text: 'continue_with' });
  }
}

function appearance(box) {
  const p = S.prefs;
  const [c1, c2] = resolvedColors(p);
  const cur = (key, def) => key === 'festive' ? (p.festive === false ? 'off' : 'on') : (p[key] || def);
  const seg = (key, opts) => `<div class="seg" data-key="${key}">${opts.map(([v, t]) => `<button data-v="${v}" class="${cur(key, opts[0][0]) === v ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>`;
  box.innerHTML = `<h3>${L('ธีม เฉดสี & 3D Glass', 'Theme, Custom Shades & 3D Glass')}</h3>
    <div class="set-row"><div class="grow"><h4>${L('โหมด', 'Mode')}</h4><p>${L('สว่าง มืด หรือตามเครื่อง', 'Light, dark or follow device')}</p></div>
      ${seg('theme', [['light', L('สว่าง', 'Light')], ['dark', L('มืด', 'Dark')], ['auto', L('ตามเครื่อง', 'Auto')]])}</div>
    <div class="set-row"><div class="grow"><h4>${L('สไตล์พื้นผิวทั้งแอป', 'App Surface Style')}</h4><p>${L('3D Glass โปร่งแสงตัดสีชัดเจน หรือ เรียบใส', '3D Frosted Glass with depth or clean flat')}</p></div>
      ${seg('surface', [['glass', '✨ 3D Glass'], ['clean', L('เรียบใส', 'Clean')]])}</div>
    <div class="set-row" style="align-items:flex-start"><div class="grow">
      <h4>${L('ชุดเฉดสีสำเร็จรูป', 'Gradient Shade Presets')}</h4>
      <p>${L('เปลี่ยนเฉดสีปุ่ม 3D แอปลัด การ์ด Glass และไฮไลต์ทั้งแอปพร้อมกัน', 'Updates 3D buttons, quick apps, glass cards & highlights across every page')}</p>
      <div class="swatches" style="margin-top:8px">${ACCENTS.map((a) => `<button class="swatch ${p.accent === a.id && !p.accent2 ? 'on' : ''}" data-accent="${a.id}" title="${esc(L(a.th, a.en))}" style="background:linear-gradient(135deg,${a.color},${a.color2})"></button>`).join('')}</div>
    </div></div>
    <div class="set-row" style="align-items:flex-start"><div class="grow">
      <h4>🎨 ${L('ตั้งเฉดสีเอง (Dual-Tone Custom)', 'Custom Dual-Tone Shades')}</h4>
      <p>${L('เลือกสีหลัก + สีรองไล่เฉดได้อิสระตามใจชอบ ระบบจำค่าไว้ให้ทุกเครื่อง', 'Pick any primary + secondary gradient color — synced to your account')}</p>
      <div class="row wrap" style="gap:10px;margin-top:10px;align-items:center">
        <label class="row" style="gap:6px;padding:6px 10px;border-radius:12px;border:1px solid var(--line);background:var(--bg);cursor:pointer">
          <input type="color" id="custom1" value="${esc(c1)}" style="width:28px;height:28px;border:0;background:none;cursor:pointer">
          <span class="small"><b>${L('สีหลัก', 'Primary')}</b> <code id="c1Hex">${esc(c1)}</code></span>
        </label>
        <label class="row" style="gap:6px;padding:6px 10px;border-radius:12px;border:1px solid var(--line);background:var(--bg);cursor:pointer">
          <input type="color" id="custom2" value="${esc(c2)}" style="width:28px;height:28px;border:0;background:none;cursor:pointer">
          <span class="small"><b>${L('สีรองไล่เฉด', 'Gradient 2')}</b> <code id="c2Hex">${esc(c2)}</code></span>
        </label>
        <button type="button" class="btn3d sm primary" id="saveShade">✨ ${L('ใช้เฉดสีนี้ทั้งแอป', 'Apply Shade')}</button>
        <button type="button" class="btn sm ghost" id="resetShade">${L('ค่าเริ่มต้น SB', 'Reset SB')}</button>
      </div>
    </div></div>
    <div class="set-row"><div class="grow"><h4>${L('ความหนาแน่น', 'Density')}</h4><p>${L('ระยะห่างระหว่างการ์ด', 'Spacing between cards')}</p></div>
      ${seg('density', [['comfortable', L('สบายตา', 'Comfortable')], ['compact', L('กระชับ', 'Compact')]])}</div>
    <div class="set-row"><div class="grow"><h4>${L('ขนาดตัวอักษร', 'Text size')}</h4></div>
      ${seg('font', [['s', 'A-'], ['m', 'A'], ['l', 'A+'], ['xl', 'A++']])}</div>
    <div class="set-row"><div class="grow"><h4>${L('เอฟเฟกต์เทศกาล', 'Festival effects')}</h4><p>${L('หิมะ กลีบดอก โคมลอย และการ์ดทักทายช่วงเทศกาล (พื้นสีอ่อนยังอยู่)', 'Snow, petals, lanterns and greetings during festivals (the soft background stays)')}</p></div>
      ${seg('festive', [['on', L('เปิด', 'On')], ['off', L('ปิด', 'Off')]])}</div>
    <div class="set-row"><div class="grow"><h4>${L('ลดการเคลื่อนไหว', 'Reduce motion')}</h4><p>${L('ปิดแอนิเมชัน พลุ และการเลื่อนหน้าแบบนุ่ม — สบายตา และเร็วขึ้นบนเครื่องรุ่นเก่า', 'Turn off animations, confetti and smooth transitions — easier on the eyes and faster on older phones')}</p></div>
      ${seg('motion', [['full', L('ปกติ', 'Normal')], ['reduce', L('ลด', 'Reduce')]])}</div>`;
  const i1 = $('#custom1', box), i2 = $('#custom2', box);
  const livePrev = () => {
    $('#c1Hex', box).textContent = i1.value;
    $('#c2Hex', box).textContent = i2.value;
    applyTheme({ ...S.prefs, accent: i1.value, accent2: i2.value });
  };
  i1.addEventListener('input', livePrev);
  i2.addEventListener('input', livePrev);
  box.onclick = async (e) => {
    const b = e.target.closest('.seg button');
    if (b) {
      const key = b.parentElement.dataset.key;
      if (key === 'festive') {
        await savePrefs({ festive: b.dataset.v === 'on' });
        import('../app.js').then((m) => m.loadFestival());
        return appearance(box);
      }
      await savePrefs({ [key]: b.dataset.v });
      if (key === 'motion') import('../app.js').then((m) => m.loadFestival());
      return appearance(box);
    }
    const a = e.target.closest('[data-accent]');
    if (a) { await savePrefs({ accent: a.dataset.accent, accent2: '' }); return appearance(box); }
    if (e.target.closest('#saveShade')) {
      await savePrefs({ accent: i1.value, accent2: i2.value });
      toast(L('บันทึกเฉดสีของคุณทั้งแอปแล้ว! ✨', 'Custom shades saved across the app! ✨'));
      return appearance(box);
    }
    if (e.target.closest('#resetShade')) {
      await savePrefs({ accent: 'sb', accent2: '' });
      toast(L('กลับเป็นเฉดสี SB Interlab แล้ว', 'Reset to SB Interlab shades'));
      return appearance(box);
    }
  };
}

function language(box) {
  box.innerHTML = `<h3>${L('ภาษา', 'Language')}</h3>
    <div class="set-row"><div class="grow"><h4>${L('ภาษาที่แสดง', 'Display language')}</h4><p>${L('เมนูและข้อความของระบบ (ข่าว/รางวัลแสดงภาษาอังกฤษถ้ามี)', 'Menus and system text (news/rewards show English when available)')}</p></div>
      <div class="seg"><button data-l="th" class="${lang() === 'th' ? 'on' : ''}">ไทย</button><button data-l="en" class="${lang() === 'en' ? 'on' : ''}">English</button></div></div>`;
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-l]'); if (!b) return;
    await savePrefs({ lang: b.dataset.l });
    const { mountShell } = await import('../app.js');
    await mountShell(); go('settings/language');
  });
}

async function about(box) {
  let v = {};
  try { v = await (await fetch('version.json', { cache: 'no-store' })).json(); } catch {}
  box.innerHTML = `<h3>${L('เกี่ยวกับ', 'About')}</h3>
    <div class="set-row about-logos"><img class="login-logo" src="img/brand/sbcare-full.png" alt="SB CARE" style="height:72px;margin:0"><img class="login-logo" src="img/brand/sb-logo-en-th.png" alt="SB INTERLAB" style="height:36px;margin:0"></div>
    <div class="set-row"><div class="grow"><h4>${esc(CONFIG.appName)}</h4><p>${L('เวอร์ชัน', 'Version')} ${esc(v.version || CONFIG.version)}</p></div></div>
    <div class="set-row"><div class="grow"><h4>${L('ข้อมูลส่วนตัว', 'Privacy')}</h4>
      <p>${L('แชทเก็บในแอป 3 วัน และสำรองไว้ในระบบบันทึกของบริษัท · รหัสผ่านเข้ารหัสแบบอ่านย้อนไม่ได้', 'Chats stay in the app for 3 days and are archived in the company log · Passwords are one-way hashed')}</p></div></div>`;
}
