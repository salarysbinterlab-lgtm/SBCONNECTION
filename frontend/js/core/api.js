// js/core/api.js — ชั้นเดียวที่คุยกับ Supabase (schema api) และ Apps Script
// ทุกคำตอบ: {ok:true,data} หรือ {ok:false,code,th,en}
import { CONFIG } from './config.js';
import { busyStart, busyEnd } from './fx.js';

// เรียกเบื้องหลังเป็นระยะ — ไม่ต้องโชว์แถบกำลังโหลด
const QUIET = new Set(['ping', 'visit', 'people_search', 'chat_poll', 'chat_rooms', 'badges', 'notes_feed']);

const TOKEN_KEY = 'sbc_token';

export function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } }
export function setToken(t) { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* private mode */ } }

const netErr = (en) => ({ ok: false, code: 'E_NETWORK', th: 'เชื่อมต่อไม่ได้ กรุณาลองใหม่', en });

/** เรียกฟังก์ชัน api.<fn> — ใส่ p_token ให้เองถ้า withToken */
export async function rpc(fn, params = {}, { withToken = true, timeoutMs = 15000 } = {}) {
  const body = withToken ? { p_token: getToken(), ...params } : params;
  const quiet = QUIET.has(fn);
  if (!quiet) busyStart();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {
        apikey: CONFIG.supabaseKey,
        'Content-Type': 'application/json',
        'Content-Profile': CONFIG.apiSchema,
        'Accept-Profile': CONFIG.apiSchema,
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) return netErr(`HTTP ${res.status}`);
    if (!data.ok && (data.code === 'E_SESSION')) setToken('');
    return data;
  } catch (e) {
    return netErr(e.name === 'AbortError' ? 'timeout' : String(e.message || e));
  } finally {
    clearTimeout(timer);
    if (!quiet) busyEnd();
  }
}

/** รหัสกันกดซ้ำสำหรับการเขียนที่มีแต้ม (แลกรางวัล ส่งภารกิจ ฯลฯ) */
export const requestId = () => crypto.randomUUID();

/** ส่งไปยัง Apps Script (อัปโหลดรูป / ลืมรหัส) — text/plain เลี่ยง CORS preflight */
export async function gas(action, payload = {}) {
  try {
    const res = await fetch(CONFIG.gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token: getToken(), ...payload }),
    });
    return await res.json();
  } catch (e) {
    return netErr(String(e.message || e));
  }
}

/** อัปโหลดรูป: kind = profile | evidence | news | mission | reward */
export async function uploadImage(file, kind, extra = {}) {
  const base64 = await new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(r.error);
    r.readAsDataURL(file);
  });
  return gas('upload', { kind, name: file.name, mime: file.type, base64, ...extra });
}

/** ข้อความ error ตามภาษา */
export const errText = (r, lang = CONFIG.defaultLang) => (lang === 'en' ? r.en : r.th) || r.code;
