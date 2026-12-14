// js/core/google.js — ปุ่ม Google (Google Identity Services) · #0101
// หน้าเว็บได้ id_token → ส่งให้ Apps Script ตรวจกับ Google → ฐานตัดสิน (client id · อีเมลตรงในฐาน · ผูกแล้วหรือยัง)
// Client ID = ตั้งค่า auth.google_client_id (ไม่ใช่ค่าลับ · dev ใส่ในหน้าตั้งค่าระบบ) · ว่าง = ไม่มีปุ่ม
import { rpc, gas } from './api.js';
import { lang } from './ui.js';

let gisP = null, cidP = null;
export function googleClientId() {
  cidP ||= rpc('app_info', {}, { withToken: false }).then((r) => (r.ok && String(r.data.settings?.['auth.google_client_id'] || '')) || '').catch(() => '');
  return cidP;
}
function loadGis() {
  gisP ||= new Promise((ok, fail) => {
    if (window.google?.accounts?.id) return ok();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => ok(); s.onerror = () => { gisP = null; fail(new Error('gis')); };
    document.head.appendChild(s);
  });
  return gisP;
}

/** วาดปุ่ม Google ลงใน el · onToken(id_token) · คืน false ถ้ายังไม่เปิดใช้ */
export async function googleButton(el, onToken, { text = 'signin_with' } = {}) {
  const cid = await googleClientId();
  if (!cid || !el?.isConnected) return false;
  try { await loadGis(); } catch { return false; }
  if (!el.isConnected) return false;
  window.google.accounts.id.initialize({ client_id: cid, callback: (r) => r?.credential && onToken(r.credential), ux_mode: 'popup', auto_select: false, cancel_on_tap_outside: true });
  window.google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', shape: 'pill', text, width: Math.max(220, Math.min(el.clientWidth || 320, 400)), locale: lang() === 'en' ? 'en' : 'th' });
  return true;
}

/** ส่ง id_token ให้ Apps Script ตรวจ · mode = link | login | reset */
export const googleAuth = (mode, idToken) => gas('google_auth', { mode, id_token: idToken, ua: navigator.userAgent.slice(0, 200) });
