// js/views/login.js — หน้าเข้าสู่ระบบ / ตั้งรหัสผ่านใหม่ / ลืมรหัสผ่าน (เรียบ มืออาชีพ ไม่มีเอฟเฟกต์)
// ความปลอดภัยอยู่ที่ฐานข้อมูล (จำกัดครั้ง, hash, session จำกัด) — หน้านี้แค่ช่วยให้กรอกถูก
import { CONFIG } from '../core/config.js';
import { rpc, gas, setToken, errText } from '../core/api.js';
import { L, lang, setLang, esc, icon, $, modal, toast } from '../core/ui.js';
import { S } from '../core/state.js';
import { mascotSvg, wireMascot } from '../core/mascot.js';
import { loadLocalPrefs, saveLocalPrefs, applyTheme } from '../core/theme.js';

export const PW_RULES = [
  { test: (p) => p.length >= 6 && p.length <= 32, th: 'ยาว 6 ตัวขึ้นไป (6–32 ตัว)', en: '6–32 characters' },
  { test: (p) => /[A-Za-z]/.test(p) && /\d/.test(p), th: 'มีทั้งภาษาอังกฤษ (A–Z / a–z) และตัวเลข (0–9)', en: 'Contains both English letters (A–Z/a–z) and digits (0–9)' },
  { test: (p) => /^[A-Za-z0-9]+$/.test(p), th: 'ใช้เฉพาะภาษาอังกฤษและตัวเลขเท่านั้น (ไม่มีอักขระพิเศษ)', en: 'English letters & digits only (no symbols/spaces)' },
  { test: (p) => p.length > 0 && !/^(.)\1+$/.test(p) && !/^(abc123|abcd1234|qwerty123|password1|admin123)$/i.test(p), th: 'ไม่ใช่รหัสที่เดาง่าย', en: 'Not easy to guess' },
];

// ── ฉากซ้าย: เกลียว DNA แก้ว + ลายหกเหลี่ยม + เส้นแสง (วาดเอง SVG · หมุนช้า · หยุดเมื่อปิดการเคลื่อนไหว) ──
function dnaSvg() {
  return `<svg class="lg-dna" viewBox="0 0 400 620" aria-hidden="true">
    <defs>
      <linearGradient id="lgS1" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#7ff5e8"/><stop offset="1" stop-color="#00c3b3"/></linearGradient>
      <linearGradient id="lgS2" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffb27a"/><stop offset="1" stop-color="#ff7a1a"/></linearGradient>
      <filter id="lgGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      <radialGradient id="lgCap" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".6" stop-color="#00c3b3" stop-opacity=".06"/><stop offset="1" stop-color="#00c3b3" stop-opacity=".16"/></radialGradient>
    </defs>
    <ellipse cx="200" cy="310" rx="120" ry="292" fill="url(#lgCap)" stroke="rgba(127,245,232,.35)" stroke-width="1.5"/>
    <ellipse cx="160" cy="150" rx="26" ry="70" fill="rgba(255,255,255,.08)"/>
    <g class="lg-rungs"></g>
    <path class="lg-s1" fill="none" stroke="url(#lgS1)" stroke-width="5" stroke-linecap="round" filter="url(#lgGlow)"/>
    <path class="lg-s2" fill="none" stroke="url(#lgS2)" stroke-width="4" stroke-linecap="round" filter="url(#lgGlow)" opacity=".85"/>
  </svg>`;
}
function startDna(root) {
  const svg = root.querySelector('.lg-dna'); if (!svg) return;
  const s1 = svg.querySelector('.lg-s1'), s2 = svg.querySelector('.lg-s2'), rg = svg.querySelector('.lg-rungs');
  const N = 26, top = 40, h = 540, amp = 78, cx = 200;
  rg.innerHTML = Array.from({ length: N }, () => '<line stroke-linecap="round"/>').join('');
  const lines = [...rg.children];
  let ph = 0, last = 0, raf = 0;
  const draw = (t) => {
    if (!svg.isConnected) return cancelAnimationFrame(raf);
    raf = requestAnimationFrame(draw);
    if (t - last < 33) return;   // ~30 fps
    last = t;
    if (document.documentElement.dataset.motion !== 'reduce') ph += 0.018;
    let a = '', b = '';
    for (let i = 0; i <= 60; i++) {
      const y = top + (i / 60) * h, k = (i / 60) * Math.PI * 4 + ph;
      a += `${i ? 'L' : 'M'}${(cx + Math.sin(k) * amp).toFixed(1)} ${y.toFixed(1)}`;
      b += `${i ? 'L' : 'M'}${(cx - Math.sin(k) * amp).toFixed(1)} ${y.toFixed(1)}`;
    }
    s1.setAttribute('d', a); s2.setAttribute('d', b);
    lines.forEach((l, i) => {
      const y = top + ((i + 0.5) / N) * h, k = ((i + 0.5) / N) * Math.PI * 4 + ph, x = Math.sin(k) * amp, depth = (Math.cos(k) + 1) / 2;
      l.setAttribute('x1', (cx + x).toFixed(1)); l.setAttribute('x2', (cx - x).toFixed(1)); l.setAttribute('y1', y.toFixed(1)); l.setAttribute('y2', y.toFixed(1));
      l.setAttribute('stroke', `rgba(127,245,232,${(0.18 + depth * 0.55).toFixed(2)})`); l.setAttribute('stroke-width', (1.5 + depth * 2.5).toFixed(1));
    });
  };
  raf = requestAnimationFrame(draw);
}

function shell(inner, { mascot = true } = {}) {
  const dark = document.documentElement.dataset.theme === 'dark';
  return `<div class="login lg2">
    <aside class="login-side lg-side">
      <svg class="lg-hex" aria-hidden="true"><defs><pattern id="lgHex" width="56" height="97" patternUnits="userSpaceOnUse" patternTransform="scale(.9)">
        <path d="M28 0l28 16v32L28 64 0 48V16zM28 64v33" fill="none" stroke="rgba(127,245,232,.09)" stroke-width="1.2"/></pattern></defs><rect width="100%" height="100%" fill="url(#lgHex)"/></svg>
      <svg class="lg-streak" viewBox="0 0 800 700" preserveAspectRatio="none" aria-hidden="true">
        <path d="M-40 520C160 420 300 600 520 470S760 260 860 300" fill="none" stroke="rgba(0,195,179,.45)" stroke-width="2"/>
        <path d="M-40 560C200 470 330 640 540 520S780 330 860 360" fill="none" stroke="rgba(0,195,179,.2)" stroke-width="10"/>
        <path d="M420 -20C380 140 520 260 470 420S560 640 520 720" fill="none" stroke="rgba(255,122,26,.55)" stroke-width="2.4"/>
      </svg>
      ${dnaSvg()}
      <div class="brand-l"><img src="img/brand/sb-icon-en.png" alt=""><span><b>SB CARE</b><small>SB INTERLAB PORTAL</small></span></div>
      <div class="pitch">
        <h1>${L('พื้นที่ของชาว<br>SB Interlab', 'Where SB Interlab<br>comes together')}</h1>
        <p>${L('ข่าวสาร ภารกิจ แต้มสะสม และทีมของคุณ ในที่เดียว', 'News, missions, points and your team — all in one place')}</p>
        <div class="lg-cards">
          <div class="lg-gc"><span class="lg-ic">${icon('news', 18)}</span><span class="lg-new">NEW</span><b>${L('ข่าวสารและประกาศจากบริษัท', 'Company news & announcements')}</b></div>
          <div class="lg-gc"><span class="lg-ic">${icon('gift', 18)}</span><span class="lg-mini"><i>★</i><s></s><s></s></span><b>${L('สะสมแต้ม แลกของรางวัล', 'Earn points, redeem rewards')}</b></div>
          <div class="lg-gc"><span class="lg-ic">${icon('chat', 18)}</span><b>${L('คุยกับทีมได้ทันที', 'Chat with your team')}</b>
            <span class="lg-on"><span class="lg-avs"><i></i><i></i><i></i></span><em>● Online</em></span></div>
        </div>
      </div>
      <footer><span>© ${new Date().getFullYear()} SB Interlab · ${L('สำหรับพนักงานเท่านั้น', 'Employees only')} · <a href="/privacy.html" target="_blank" rel="noopener">${L('นโยบายความเป็นส่วนตัว', 'Privacy')}</a></span><span>${icon('shield', 14)} Secure SSL</span></footer>
    </aside>
    <section class="login-main lg-main">
      <div class="lg-top">
        <div class="lang-switch seg"><button data-lang="th" class="${lang() === 'th' ? 'on' : ''}">ไทย</button><button data-lang="en" class="${lang() === 'en' ? 'on' : ''}">EN</button></div>
        <button class="lg-tbtn" data-theme-t title="${L('สลับโหมดมืด/สว่าง', 'Toggle dark mode')}" aria-label="${L('สลับโหมดมืด', 'Toggle dark mode')}">${dark ? '☀' : '☾'}</button>
        <button class="lg-tbtn" data-help title="${L('ช่วยเหลือ', 'Help')}" aria-label="${L('ช่วยเหลือ', 'Help')}">?</button>
      </div>
      <div class="lg-card">${mascot ? `<div class="lg-mascot">${mascotSvg()}</div>` : ''}<div class="login-box">${inner}</div></div>
    </section>
  </div>`;
}

const errBox = '<div class="form-err" role="alert">' + icon('info', 18) + '<span></span></div>';
function showErr(root, msg) { const b = $('.form-err', root); b.querySelector('span').textContent = msg; b.classList.toggle('show', !!msg); }

function pwField(id, label, auto, extra = '') {
  return `<label class="f"><span class="lg-lbl">${label}${extra}</span>
    <div class="pw-wrap lg-in">${icon('lock', 17)}<input class="input" id="${id}" type="password" data-pw="1" autocomplete="${auto}" maxlength="32" required>
    <button type="button" class="icon-btn eye" data-eye="${id}" aria-label="${L('แสดงรหัส', 'Show password')}">${icon('eye', 18)}</button></div>
    <div class="caps" data-caps="${id}">${icon('info', 14)} ${L('เปิด Caps Lock อยู่', 'Caps Lock is on')}</div></label>`;
}

function wireCommon(root, rerender) {
  // #0247 ยกเลิก listener เก่าก่อนผูกใหม่เสมอ — แก้บั๊กกดปุ่มเปิด/ปิดตา (eye) หักล้างกันเองเมื่อเปลี่ยนหน้า Login → ตั้งรหัสใหม่
  root._lgAbort?.abort();
  const ac = new AbortController();
  root._lgAbort = ac;
  const sig = { signal: ac.signal };

  root.addEventListener('click', (e) => {
    const l = e.target.closest('[data-lang]');
    if (l) { setLang(l.dataset.lang); rerender(); return; }
    if (e.target.closest('[data-theme-t]')) {
      const p = loadLocalPrefs(); p.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      saveLocalPrefs(p); applyTheme(p); rerender(); return;
    }
    if (e.target.closest('[data-help]')) { help(); return; }
    const eye = e.target.closest('[data-eye]');
    if (eye) {
      e.preventDefault();
      const i = $('#' + eye.dataset.eye, root);
      if (!i) return;
      const show = i.type === 'password';
      i.type = show ? 'text' : 'password';
      eye.classList.toggle('on', show);
      eye.setAttribute('aria-pressed', show ? 'true' : 'false');
      eye.setAttribute('aria-label', show ? L('ซ่อนรหัส', 'Hide password') : L('แสดงรหัส', 'Show password'));
      i.focus();
      root._mascot?.refresh(i);
    }
  }, sig);
  root.addEventListener('keyup', (e) => {
    if (e.target.type !== 'password' && !e.target.dataset?.pw) return;
    const c = $(`[data-caps="${e.target.id}"]`, root);
    if (c && e.getModifierState) c.classList.toggle('show', e.getModifierState('CapsLock'));
  }, sig);
}

const REM_KEY = 'sbc_remember';   // #0128 เลิกใช้ sbc_login_mode: หน้าเข้าสู่ระบบเหลือหน้าต่างเดียว
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private */ } };

/** หน้าเข้าสู่ระบบ · onDone(result) เรียกเมื่อสำเร็จ */
export function renderLogin(root, onDone) {
  const draw = () => {
    const remember = lsGet(REM_KEY) !== '0';
    root.innerHTML = shell(`
      <img class="login-logo care" src="img/brand/sbcare-full.png" alt="SB CARE เพราะเราใส่ใจ">
      <h2>${L('เข้าสู่ระบบ', 'Sign in')}</h2>
      <p class="sub">${L('ใช้รหัสพนักงานและรหัสผ่านของคุณเพื่อเริ่มต้น', 'Use your employee ID and password to get started')}</p>
      <div id="cd-notice"></div>
      ${errBox}
      <form id="f" novalidate>
        <label class="f"><span class="lg-lbl">${L('รหัสพนักงาน (Employee ID)', 'Employee ID')}</span>
          <div class="lg-in">${icon('user', 17)}<input class="input" id="emp" autocomplete="username" autocapitalize="characters" spellcheck="false" maxlength="30"
            placeholder="${L('เช่น SB001', 'e.g. SB001')}" required autofocus></div></label>
        ${pwField('pw', L('รหัสผ่าน (Password)', 'Password'), 'current-password', `<a href="#" id="forgot">${L('ลืมรหัสผ่าน?', 'Forgot password?')}</a>`)}
        <label class="check lg-rem"><input type="checkbox" id="rem" ${remember ? 'checked' : ''}> ${L('จดจำฉัน', 'Remember me')}</label>
        <button class="btn block lg-go" id="go" type="submit">${L('เข้าสู่ระบบ', 'Sign in')} <span aria-hidden="true">→</span></button>
      </form>
      <p class="muted small t-center lg-first">${L('เข้าครั้งแรก? ใช้รหัสผ่านเริ่มต้นที่ฝ่ายบุคคล/IT แจ้ง แล้วตั้งรหัสใหม่', 'First time? Use the starter password from HR/IT, then set your own')}</p>
      <div class="secure-note">${icon('lock', 14)} ${L('การเชื่อมต่อปลอดภัย · จดจำการเข้าสู่ระบบจนกว่าจะกดออกจากระบบ', 'Secure connection · stays signed in until you sign out')}</div>
      <div id="altLogin"></div>`);
    wireCommon(root, draw);
    const form = $('#f', root);
    root._mascot = wireMascot($('.lg-mascot', root), form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const emp = $('#emp', root).value.trim();
      const pw = $('#pw', root).value;
      if (!emp || !pw) { root._mascot.sad(); return showErr(root, L('กรอกรหัสพนักงานและรหัสผ่าน', 'Enter your employee ID and password')); }
      const btn = $('#go', root), rem = $('#rem', root).checked;
      btn.disabled = true; btn.innerHTML = `<span class="spinner" style="width:18px;height:18px;border-width:2px"></span>`;
      const r = await rpc('auth_login', { p_emp_id: emp, p_password: pw, p_user_agent: navigator.userAgent.slice(0, 200) }, { withToken: false });
      btn.disabled = false; btn.innerHTML = `${L('เข้าสู่ระบบ', 'Sign in')} <span aria-hidden="true">→</span>`;
      if (!r.ok) { root._mascot.sad(); showErr(root, errText(r, lang())); $('#pw', root).select(); return; }
      lsSet(REM_KEY, rem ? null : '0');
      root._mascot.happy();
      setToken(r.data.token, rem);
      $('#pw', root).value = '';
      setTimeout(() => onDone(r.data), document.documentElement.dataset.motion === 'reduce' ? 0 : 450);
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
    startDna(root);
    // เข้าสู่ระบบด้วย Google (เฉพาะคนที่เชื่อมแล้ว · #0101)
    import('../core/google.js').then(async ({ googleClientId, googleButton, googleAuth }) => {
      const alt = $('#altLogin', root);
      if (!alt || !(await googleClientId())) return;
      alt.innerHTML = `<div class="lg-or"><span>${L('หรือ', 'or')}</span></div><div class="lg-gbtn" id="gLogin"></div>
        <p class="muted small t-center">${L('สำหรับคนที่เชื่อมบัญชี Google ไว้ในหน้าตั้งค่าแล้ว', 'For staff who linked Google in Settings')}</p>`;
      googleButton($('#gLogin', root), async (idt) => {
        const r = await googleAuth('login', idt);
        if (!r.ok) { root._mascot?.sad(); return showErr(root, errText(r, lang())); }
        const rem = $('#rem', root)?.checked !== false;
        lsSet(REM_KEY, rem ? null : '0');
        root._mascot?.happy(); setToken(r.data.token, rem); onDone(r.data);
      });
    }).catch(() => {});
  };
  draw();
}

function help() {
  modal({
    title: L('ช่วยเหลือการเข้าสู่ระบบ', 'Sign-in help'),
    body: `<ul class="lg-help">
      <li><b>${L('รหัสพนักงาน', 'Employee ID')}</b> — ${L('รหัสเดียวกับบัตรพนักงาน เช่น SB001', 'Same as your staff card, e.g. SB001')}</li>
      <li><b>${L('เข้าครั้งแรก', 'First time')}</b> — ${L('ใช้รหัสผ่านเริ่มต้นจากฝ่ายบุคคล/IT แล้วระบบจะให้ตั้งรหัสใหม่', 'Use the starter password from HR/IT, then set your own')}</li>
      <li><b>${L('ลืมรหัสผ่าน', 'Forgot password')}</b> — ${L('ผู้ที่ผูกอีเมล/Google แล้วสามารถกด "ลืมรหัสผ่าน?" เพื่อตั้งรหัสใหม่ได้เอง · หากยังไม่ผูก ติดต่อ Admin/Dev ให้ออกรหัสชั่วคราวให้', 'If you linked email/Google, tap "Forgot password?" to reset yourself · otherwise ask Admin/Dev for a temporary password')}</li>
      <li><b>${L('จดจำฉัน', 'Remember me')}</b> — ${L('ระบบจะจำการเข้าสู่ระบบไว้จนกว่าจะกดออกจากระบบเอง · ไม่ติ๊กเมื่อใช้เครื่องส่วนกลาง', 'Stays signed in until you sign out · untick on shared devices')}</li>
    </ul>
    <p class="muted small"><a href="/privacy.html" target="_blank" rel="noopener">${L('นโยบายความเป็นส่วนตัว', 'Privacy policy')}</a> — ${L('ข้อมูลที่เก็บ และการเชื่อมบัญชี Google', 'what we keep and how Google linking works')}</p>`,
    actions: [{ label: L('เข้าใจแล้ว', 'Got it'), kind: 'primary' }],
  });
}

async function forgot(prefill) {
  await modal({
    title: L('ลืมรหัสผ่าน', 'Forgot password'),
    body: `<p class="muted">${L('ใส่รหัสพนักงานและอีเมลที่บริษัทบันทึกไว้ ถ้าตรงกัน ระบบจะส่งรหัสชั่วคราวไปที่อีเมลนั้น (ใช้ได้ 1 ชั่วโมง)',
      'Enter your employee ID and the email on file. If they match, we will email you a temporary password (valid 1 hour).')}</p>
      <label class="f"><span>${L('รหัสพนักงาน', 'Employee ID')}</span><input class="input" id="fe" value="${esc(prefill)}" maxlength="30" autofocus></label>
      <label class="f"><span>${L('อีเมล', 'Email')}</span><input class="input" id="fm" type="email" maxlength="120" placeholder="name@example.com"></label>
      <div id="fG"></div>
      <p class="muted small">${L('ไม่มีอีเมลในระบบ หรือจำไม่ได้? ติดต่อแอดมิน/ฝ่าย IT ให้ออกรหัสชั่วคราวให้', 'No email on file? Ask an admin/IT for a temporary password')}</p>`,
    onOpen: (m) => import('../core/google.js').then(async ({ googleClientId, googleButton, googleAuth }) => {
      const box = m.querySelector('#fG');
      if (!box || !(await googleClientId())) return;
      box.innerHTML = `<div class="lg-or"><span>${L('หรือยืนยันตัวตนด้วย Google แล้วตั้งรหัสใหม่', 'or confirm with Google and set a new password')}</span></div><div class="lg-gbtn" id="fGb"></div>`;
      googleButton(box.querySelector('#fGb'), async (idt) => {
        const r = await googleAuth('reset', idt);
        if (!r.ok) return toast(errText(r, lang()), 'bad', 7000);
        setToken(r.data.token, true);
        location.reload();   // เปิดใหม่ → หน้าตั้งรหัสใหม่ (session จำกัด)
      }, { text: 'continue_with' });
    }).catch(() => {}),
    actions: [
      { label: L('ยกเลิก', 'Cancel'), value: false },
      { label: L('ส่งรหัสทางอีเมล', 'Email me a code'), kind: 'primary', run: async (m) => {
        const emp = m.querySelector('#fe').value.trim(), email = m.querySelector('#fm').value.trim();
        if (!emp || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast(L('ใส่รหัสพนักงานและอีเมลให้ครบ', 'Enter your employee ID and email'), 'bad'); return false; }
        const r = await gas('forgot', { emp_id: emp, email });
        if (r.ok) toast(L('ถ้ารหัสพนักงานและอีเมลตรงกับในระบบ เราส่งรหัสชั่วคราวไปแล้ว กรุณาตรวจกล่องจดหมาย', 'If your ID and email match our records, a temporary password is on its way'), 'ok', 7000);
        else toast(errText(r, lang()), 'bad', 6000);
        return true;
      } },
    ],
  });
}

// รหัสสุ่มที่ผ่านกฎเดิม (A–Z a–z 0–9 · 12 ตัว · มีครบพิมพ์ใหญ่/เล็ก/ตัวเลข)
function genPassword() {
  const U = 'ABCDEFGHJKLMNPQRSTUVWXYZ', W = 'abcdefghijkmnopqrstuvwxyz', D = '23456789', A = U + W + D;
  const r = (n) => { const b = new Uint32Array(1); crypto.getRandomValues(b); return b[0] % n; };
  const out = [U[r(U.length)], W[r(W.length)], D[r(D.length)], ...Array.from({ length: 9 }, () => A[r(A.length)])];
  for (let i = out.length - 1; i > 0; i--) { const j = r(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out.join('');
}
// ความแข็งแรง (แนะนำ ไม่บังคับ): ยาว ≥8 · ≥12 · พิมพ์ใหญ่ · พิมพ์เล็ก · ตัวเลข
function strength(p) {
  if (!PW_RULES.every((r) => r.test(p))) return 0;
  return [p.length >= 8, p.length >= 12, /[A-Z]/.test(p), /[a-z]/.test(p), /\d/.test(p)].filter(Boolean).length;
}

/** บังคับตั้งรหัสใหม่ (เข้าด้วยรหัสเริ่มต้น / รหัสชั่วคราว) */
export function renderSetPassword(root, onDone, onCancel) {
  const draw = () => {
    root.innerHTML = shell(`
      <h2>${L('ตั้งรหัสผ่านใหม่', 'Set a new password')}</h2>
      <p class="sub">${L(`สวัสดี ${esc(S.me?.nick_th || S.me?.first_th || S.me?.name || '')} — ตั้งรหัสของคุณเองก่อนเริ่มใช้งาน`, `Hi ${esc(S.me?.nick_en || S.me?.first_en || S.me?.name || '')} — set your own password to continue`)}</p>
      ${errBox}
      <form id="f" novalidate>
        ${pwField('n1', L('รหัสผ่านใหม่', 'New password'), 'new-password', `<button type="button" class="lg-gen" id="gen">${icon('refresh', 13)} ${L('สุ่มรหัสให้', 'Generate')}</button>`)}
        <div class="lg-meter" id="meter"><i></i><i></i><i></i><i></i><i></i><span></span></div>
        <ul class="rules" id="rules">${PW_RULES.map((r) => `<li>${icon('check', 14)} ${L(r.th, r.en)}</li>`).join('')}
          <li class="tip">${icon('info', 14)} ${L('คำแนะนำ (ไม่บังคับ): 8 ตัวขึ้นไป ผสมพิมพ์ใหญ่ พิมพ์เล็ก และตัวเลข', 'Optional tip: 8+ characters mixing upper, lower case and digits')}</li></ul>
        ${pwField('n2', L('ยืนยันรหัสผ่านใหม่', 'Confirm new password'), 'new-password')}
        <button class="btn block lg-go" id="go" type="submit">${L('บันทึกและเริ่มใช้งาน', 'Save and continue')} <span aria-hidden="true">→</span></button>
      </form>
      <p class="t-center" style="margin-top:14px"><a href="#" id="cancel">${L('ออกจากระบบ', 'Sign out')}</a></p>`);
    wireCommon(root, draw);
    const form = $('#f', root), n1 = $('#n1', root), n2 = $('#n2', root);
    root._mascot = wireMascot($('.lg-mascot', root), form);
    const paint = () => {
      [...$('#rules', root).children].forEach((li, i) => { if (PW_RULES[i]) li.classList.toggle('ok', PW_RULES[i].test(n1.value)); });
      const sc = strength(n1.value), m = $('#meter', root);
      m.dataset.s = sc; [...m.querySelectorAll('i')].forEach((x, i) => x.classList.toggle('on', i < sc));
      m.querySelector('span').textContent = !n1.value ? '' : sc <= 1 ? L('อ่อน', 'Weak') : sc <= 3 ? L('พอใช้', 'Fair') : L('แข็งแรง', 'Strong');
    };
    n1.addEventListener('input', paint);
    $('#gen', root).addEventListener('click', () => {
      const p = genPassword();
      n1.value = p; n2.value = p; n1.type = 'text'; n2.type = 'text';
      root.querySelectorAll('[data-eye]').forEach((b) => { b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); });
      root._mascot.refresh(n1); paint();
      navigator.clipboard?.writeText(p).then(() => toast(L('สุ่มรหัสแล้ว และคัดลอกไว้ให้ — จดเก็บไว้ด้วยนะ', 'Generated and copied — keep it somewhere safe'), 'ok', 5000)).catch(() => {});
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const a = n1.value, b = n2.value;
      if (!PW_RULES.every((r) => r.test(a))) { root._mascot.sad(); return showErr(root, L('รหัสผ่านต้องยาว 6 ตัวขึ้นไป และมีทั้งภาษาอังกฤษ + ตัวเลข', 'Password must be 6+ chars with both English letters & digits')); }
      if (a !== b) { root._mascot.sad(); return showErr(root, L('ยืนยันรหัสผ่านไม่ตรงกัน', 'Passwords do not match')); }
      const btn = $('#go', root); btn.disabled = true;
      const r = await rpc('auth_change_password', { p_old: null, p_new: a });
      btn.disabled = false;
      if (!r.ok) {
        root._mascot.sad();
        if (r.code === 'E_SESSION') {
          toast(L('เซสชันหมดอายุหรือถูกออกรหัสชั่วคราวใหม่ กรุณาเข้าสู่ระบบด้วยรหัสล่าสุดอีกครั้ง', 'Session expired — please sign in again with your latest temporary password'), 'bad', 5000);
          return onCancel();
        }
        return showErr(root, errText(r, lang()));
      }
      root._mascot.happy();
      toast(L('ตั้งรหัสผ่านแล้ว', 'Password saved'));
      onDone();
    });
    $('#cancel', root).addEventListener('click', (e) => { e.preventDefault(); onCancel(); });
    startDna(root);
  };
  draw();
}
