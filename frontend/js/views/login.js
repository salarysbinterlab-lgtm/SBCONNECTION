// js/views/login.js — หน้าเข้าสู่ระบบ / ตั้งรหัสผ่านใหม่ / ลืมรหัสผ่าน (เรียบ มืออาชีพ ไม่มีเอฟเฟกต์)
// ความปลอดภัยอยู่ที่ฐานข้อมูล (จำกัดครั้ง, hash, session จำกัด) — หน้านี้แค่ช่วยให้กรอกถูก
import { CONFIG } from '../core/config.js';
import { rpc, gas, setToken, errText } from '../core/api.js';
import { L, lang, setLang, esc, icon, $, modal, toast } from '../core/ui.js';
import { S } from '../core/state.js';

const PW_RULES = [
  { test: (p) => p.length >= 6 && p.length <= 32, th: 'ยาว 6–32 ตัว', en: '6–32 characters' },
  { test: (p) => /^[A-Za-z0-9]*$/.test(p) && p.length > 0, th: 'ใช้ได้เฉพาะ A–Z a–z 0–9', en: 'Only A–Z a–z 0–9' },
  { test: (p) => p.length > 0 && !/^(.)\1+$/.test(p) && !/^(123456|1234567|12345678|123456789|654321|111111|abc123|password|qwerty)/i.test(p), th: 'ไม่ใช่รหัสที่เดาง่าย', en: 'Not easy to guess' },
];

function shell(inner) {
  return `<div class="login">
    <aside class="login-side">
      <div class="brand-l"><span class="logo"><img src="img/brand/sb-icon-en.png" alt=""></span>${esc(CONFIG.appName)}</div>
      <div class="pitch">
        <h1>${L('พื้นที่ของชาว<br>SB Interlab', 'Where SB Interlab<br>comes together')}</h1>
        <p>${L('ข่าวสาร ภารกิจ แต้มสะสม และทีมของคุณ ในที่เดียว', 'News, missions, points and your team — all in one place')}</p>
        <div class="feats">
          <div>${icon('news', 22)}<span>${L('ข่าวและประกาศจากบริษัท', 'Company news and announcements')}</span></div>
          <div>${icon('trophy', 22)}<span>${L('สะสมแต้ม แลกของรางวัล', 'Earn points, redeem rewards')}</span></div>
          <div>${icon('users', 22)}<span>${L('คุยกับทีมได้ทันที', 'Chat with your team')}</span></div>
        </div>
      </div>
      <footer>© ${new Date().getFullYear()} SB Interlab · ${L('สำหรับพนักงานเท่านั้น', 'Employees only')}</footer>
    </aside>
    <section class="login-main" style="position:relative">
      <div class="lang-switch seg">
        <button data-lang="th" class="${lang() === 'th' ? 'on' : ''}">ไทย</button><button data-lang="en" class="${lang() === 'en' ? 'on' : ''}">EN</button>
      </div>
      <div class="login-box">${inner}</div>
    </section>
  </div>`;
}

const errBox = '<div class="form-err" role="alert">' + icon('info', 18) + '<span></span></div>';
function showErr(root, msg) { const b = $('.form-err', root); b.querySelector('span').textContent = msg; b.classList.toggle('show', !!msg); }

function pwField(id, label, auto) {
  return `<label class="f"><span>${label}</span>
    <div class="pw-wrap"><input class="input" id="${id}" type="password" autocomplete="${auto}" maxlength="32" required>
    <button type="button" class="icon-btn eye" data-eye="${id}" aria-label="${L('แสดงรหัส', 'Show password')}">${icon('eye', 18)}</button></div>
    <div class="caps" data-caps="${id}">${icon('info', 14)} ${L('เปิด Caps Lock อยู่', 'Caps Lock is on')}</div></label>`;
}

function wireCommon(root, rerender) {
  root.addEventListener('click', (e) => {
    const l = e.target.closest('[data-lang]');
    if (l) { setLang(l.dataset.lang); rerender(); return; }
    const eye = e.target.closest('[data-eye]');
    if (eye) { const i = $('#' + eye.dataset.eye, root); i.type = i.type === 'password' ? 'text' : 'password'; i.focus(); }
  });
  root.addEventListener('keyup', (e) => {
    if (e.target.type !== 'password' && !e.target.dataset?.pw) return;
    const c = $(`[data-caps="${e.target.id}"]`, root);
    if (c && e.getModifierState) c.classList.toggle('show', e.getModifierState('CapsLock'));
  });
}

/** หน้าเข้าสู่ระบบ · onDone(result) เรียกเมื่อสำเร็จ */
export function renderLogin(root, onDone) {
  const draw = () => {
    root.innerHTML = shell(`
      <img class="login-logo care" src="img/brand/sbcare-full.png" alt="SB CARE เพราะเราใส่ใจ">
      <h2>${L('เข้าสู่ระบบ', 'Sign in')}</h2>
      <p class="sub">${L('ใช้รหัสพนักงานและรหัสผ่านของคุณ', 'Use your employee ID and password')}</p>
      <div id="cd-notice"></div>
      ${errBox}
      <form id="f" novalidate>
        <label class="f"><span>${L('รหัสพนักงาน', 'Employee ID')}</span>
          <input class="input" id="emp" autocomplete="username" autocapitalize="characters" spellcheck="false" maxlength="30" required autofocus></label>
        ${pwField('pw', L('รหัสผ่าน', 'Password'), 'current-password')}
        <button class="btn primary block" id="go" type="submit" style="height:46px;margin-top:6px">${L('เข้าสู่ระบบ', 'Sign in')}</button>
      </form>
      <p style="text-align:center;margin-top:16px"><a href="#" id="forgot">${L('ลืมรหัสผ่าน?', 'Forgot password?')}</a></p>
      <p class="muted small" style="text-align:center">${L('เข้าครั้งแรก: ใช้รหัสผ่านเริ่มต้นที่ฝ่ายบุคคล/IT แจ้ง แล้วตั้งรหัสใหม่', 'First time: use the starter password from HR/IT, then set your own')}</p>
      <div class="secure-note">${icon('shield', 16)} ${L('การเชื่อมต่อเข้ารหัส · ลองผิด 5 ครั้งระบบพัก 15 นาที', 'Encrypted · 5 failed tries locks for 15 minutes')}</div>`);
    wireCommon(root, draw);
    const form = $('#f', root);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const emp = $('#emp', root).value.trim();
      const pw = $('#pw', root).value;
      if (!emp || !pw) return showErr(root, L('กรอกรหัสพนักงานและรหัสผ่าน', 'Enter your employee ID and password'));
      const btn = $('#go', root);
      btn.disabled = true; btn.innerHTML = `<span class="spinner" style="width:18px;height:18px;border-width:2px"></span>`;
      const r = await rpc('auth_login', { p_emp_id: emp, p_password: pw, p_user_agent: navigator.userAgent.slice(0, 200) }, { withToken: false });
      btn.disabled = false; btn.textContent = L('เข้าสู่ระบบ', 'Sign in');
      if (!r.ok) { showErr(root, errText(r, lang())); $('#pw', root).select(); return; }
      setToken(r.data.token);
      $('#pw', root).value = '';
      onDone(r.data);
    });
    $('#forgot', root).addEventListener('click', (e) => { e.preventDefault(); forgot($('#emp', root).value.trim()); });
    rpc('app_info', {}, { withToken: false }).then((r) => {
      const cd = r.ok && r.data.cooldown, box = $('#cd-notice', root);
      if (!cd || !box) return;
      const until = new Date(cd.until).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
      box.innerHTML = `<div class="cd-banner" style="margin-bottom:14px">${icon('clock', 18)}
        <div class="grow"><b>${L('ระบบปิดปรับปรุงชั่วคราว', 'System under maintenance')}</b>
          <small>${L('เปิดอีกครั้งประมาณ', 'Back around')} ${until}${cd.message ? ' · ' + esc(cd.message) : ''}</small></div></div>`;
    });
  };
  draw();
}

async function forgot(prefill) {
  await modal({
    title: L('ลืมรหัสผ่าน', 'Forgot password'),
    body: `<p class="muted">${L('ระบบจะส่งรหัสชั่วคราวไปที่อีเมลบริษัทของคุณ (ใช้ได้ 1 ชั่วโมง) ถ้าไม่มีอีเมลในระบบ กรุณาติดต่อฝ่าย IT',
      'We will email a temporary password to your company email (valid 1 hour). No email on file? Contact IT.')}</p>
      <label class="f"><span>${L('รหัสพนักงาน', 'Employee ID')}</span><input class="input" id="fe" value="${esc(prefill)}" maxlength="30" autofocus></label>`,
    actions: [
      { label: L('ยกเลิก', 'Cancel'), value: false },
      { label: L('ส่งรหัสทางอีเมล', 'Email me a code'), kind: 'primary', run: async (m) => {
        const emp = m.querySelector('#fe').value.trim();
        if (!emp) return false;
        const r = await gas('forgot', { emp_id: emp });
        if (r.ok) toast(L('ถ้ารหัสพนักงานถูกต้อง ระบบส่งอีเมลแล้ว กรุณาตรวจกล่องจดหมาย', 'If the ID is valid, an email is on its way'), 'ok', 6000);
        else toast(errText(r, lang()), 'bad', 6000);
        return true;
      } },
    ],
  });
}

/** บังคับตั้งรหัสใหม่ (เข้าด้วยรหัสเริ่มต้น / รหัสชั่วคราว) */
export function renderSetPassword(root, onDone, onCancel) {
  const draw = () => {
    root.innerHTML = shell(`
      <h2>${L('ตั้งรหัสผ่านใหม่', 'Set a new password')}</h2>
      <p class="sub">${L(`สวัสดี ${esc(S.me?.nick_th || S.me?.first_th || S.me?.name || '')} — ตั้งรหัสของคุณเองก่อนเริ่มใช้งาน`, `Hi ${esc(S.me?.first_en || S.me?.name || '')} — please set your own password to continue`)}</p>
      ${errBox}
      <form id="f" novalidate>
        ${pwField('n1', L('รหัสผ่านใหม่', 'New password'), 'new-password')}
        <ul class="rules" id="rules">${PW_RULES.map((r) => `<li>${icon('check', 14)} ${L(r.th, r.en)}</li>`).join('')}</ul>
        ${pwField('n2', L('ยืนยันรหัสผ่านใหม่', 'Confirm new password'), 'new-password')}
        <button class="btn primary block" id="go" type="submit" style="height:46px">${L('บันทึกและเริ่มใช้งาน', 'Save and continue')}</button>
      </form>
      <p style="text-align:center;margin-top:14px"><a href="#" id="cancel">${L('ออกจากระบบ', 'Sign out')}</a></p>`);
    wireCommon(root, draw);
    const n1 = $('#n1', root);
    n1.addEventListener('input', () => {
      [...$('#rules', root).children].forEach((li, i) => li.classList.toggle('ok', PW_RULES[i].test(n1.value)));
    });
    $('#f', root).addEventListener('submit', async (e) => {
      e.preventDefault();
      const a = n1.value, b = $('#n2', root).value;
      if (!PW_RULES.every((r) => r.test(a))) return showErr(root, L('รหัสผ่านยังไม่ตรงเงื่อนไข', 'Password does not meet the rules'));
      if (a !== b) return showErr(root, L('ยืนยันรหัสผ่านไม่ตรงกัน', 'Passwords do not match'));
      const btn = $('#go', root); btn.disabled = true;
      const r = await rpc('auth_change_password', { p_old: null, p_new: a });
      btn.disabled = false;
      if (!r.ok) return showErr(root, errText(r, lang()));
      toast(L('ตั้งรหัสผ่านแล้ว', 'Password saved'));
      onDone();
    });
    $('#cancel', root).addEventListener('click', (e) => { e.preventDefault(); onCancel(); });
  };
  draw();
}
