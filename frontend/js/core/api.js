// js/core/api.js — ชั้นเดียวที่คุยกับ Supabase (schema api) และ Apps Script
// ทุกคำตอบ: {ok:true,data} หรือ {ok:false,code,th,en}
import { CONFIG } from './config.js';
import { busyStart, busyEnd } from './fx.js';

// เรียกเบื้องหลังเป็นระยะ — ไม่ต้องโชว์แถบกำลังโหลด
const QUIET = new Set(['ping', 'visit', 'people_search', 'chat_poll', 'chat_rooms', 'badges', 'notes_feed']);

const TOKEN_KEY = 'sbc_token';

export function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } }
export function setToken(t) {
  if ((getToken() || '') !== (t || '')) clearCache(true);   // เปลี่ยนคน/ออกจากระบบ → ล้างข้อมูลที่จำไว้
  try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* private mode */ }
}

// ── แคชข้อมูล (ให้สลับหน้าลื่น + เน็ตหลุดยังเห็นข้อมูลล่าสุด) ─────────────────────────────
//   ttl = จำในหน่วยความจำกี่ ms (เปิดหน้าเดิมซ้ำภายในเวลานี้ = ทันที ไม่เรียกเซิร์ฟเวอร์)
//   keep = เก็บลงเครื่อง (localStorage) ใช้ตอนเน็ตหลุดเท่านั้น
//   เรียกฟังก์ชันที่ "เขียน" (นอกรายการนี้และนอก QUIET) → ล้างแคชในหน่วยความจำทั้งหมดทันที
const S30 = 30e3, M1 = 60e3, M5 = 300e3;
const READ = {
  home: [S30, 1], home_extra: [S30, 1], home_feed: [S30, 1], community_feed: [S30, 1], spotlight: [M1, 1], celebrations: [M5, 1],
  news_list: [S30, 1], news_bookmarks: [S30, 0], mission_list: [S30, 1], reward_list: [S30, 1], my_redemptions: [S30, 0],
  my_points_summary: [S30, 1], my_history: [S30, 0], ranking2: [M1, 1], dept_battle: [M1, 0], streak_board: [M1, 0], monthly_stars: [M5, 0],
  medals_mine: [M1, 1], medals_insights: [M1, 0], profile: [S30, 1], fire_pairs: [S30, 0], directory: [M5, 1], my_team: [M1, 1],
  my_team_stats: [M1, 0], calendar: [M5, 1], documents: [M5, 1], poll_list: [S30, 0], training_list: [M1, 0], hr_info: [M5, 1],
  onboarding: [M1, 0], app_info: [M5, 1], festival_now: [M5, 1], auth_me: [0, 1], bunny_get: [S30, 0],
};
// อ่านอย่างเดียว แต่ไม่จำ (ข้อมูลสด) — เรียกแล้วไม่ล้างแคช
const NOCLEAR = new Set(['news_acks_mine', 'mood_today', 'online_now', 'moments', 'wheel_status', 'quiz_today', 'notifications', 'chat_fire',
  'chat_share_options', 'bunnies', 'reactions_who', 'comments', 'news_get', 'news_detail', 'my_points', 'servicesit_ticket']);
const MEM = new Map();
const LS = 'sbc_cache:';
// ปิดแคชข้อมูล (#0074 ผู้ใช้สั่ง "เอาแคชออก"): ทุกครั้งดึงสดจากเซิร์ฟเวอร์ · ล้างของที่เคยเก็บในเครื่อง · เปิดคืน = true
const CACHE_ON = false;
const keyOf = (fn, params) => fn + JSON.stringify(params, Object.keys(params).sort());
export function clearCache(all = false) {
  MEM.clear();
  if (all) try { Object.keys(localStorage).filter((k) => k.startsWith(LS)).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
}
if (!CACHE_ON) clearCache(true);
function remember(fn, key, data) {
  const [ttl, keep] = READ[fn];
  if (ttl) MEM.set(key, { at: Date.now(), data });
  if (keep) try { const v = JSON.stringify(data); if (v.length < 250e3) localStorage.setItem(LS + key, v); } catch { /* เต็ม/โหมดส่วนตัว */ }
}
function recall(fn, key) {
  const [ttl] = READ[fn], m = MEM.get(key);
  return ttl && m && Date.now() - m.at < ttl ? m.data : null;
}
function offlineCopy(key) {
  try { const v = localStorage.getItem(LS + key); return v ? { ...JSON.parse(v), stale: true } : null; } catch { return null; }
}

const netErr = (en) => ({ ok: false, code: 'E_NETWORK', th: 'เชื่อมต่อไม่ได้ กรุณาลองใหม่', en });

/** เรียกฟังก์ชัน api.<fn> — ใส่ p_token ให้เองถ้า withToken */
export async function rpc(fn, params = {}, { withToken = true, timeoutMs = 15000, fresh = false } = {}) {
  const read = CACHE_ON && Object.hasOwn(READ, fn), ck = read ? keyOf(fn, params) : '';
  if (read && !fresh) { const hit = recall(fn, ck); if (hit) return hit; }
  if (CACHE_ON && !read && !QUIET.has(fn) && !NOCLEAR.has(fn)) MEM.clear();   // เขียนข้อมูล → ข้อมูลที่จำไว้อาจเก่าแล้ว
  const res = await rpcNet(fn, params, { withToken, timeoutMs });
  if (read) {
    if (res.ok) remember(fn, ck, res);
    else if (res.code === 'E_NETWORK') { const off = offlineCopy(ck); if (off) { offlineNotice(); return off; } }
  }
  return res;
}
let offlineShown = 0;
function offlineNotice() {
  if (Date.now() - offlineShown < 60e3) return;
  offlineShown = Date.now();
  import('./ui.js').then((u) => u.toast(u.L('ออฟไลน์อยู่ — แสดงข้อมูลล่าสุดที่เคยโหลด', 'Offline — showing the last data you loaded'), 'bad')).catch(() => {});
}

async function rpcNet(fn, params, { withToken, timeoutMs }) {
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
