// js/core/api.js — ชั้นเดียวที่คุยกับ Supabase (schema api) และ Apps Script
// ทุกคำตอบ: {ok:true,data} หรือ {ok:false,code,th,en}
import { CONFIG } from './config.js';
import { busyStart, busyEnd } from './fx.js';

// เรียกเบื้องหลังเป็นระยะ — ไม่ต้องโชว์แถบกำลังโหลด
const QUIET = new Set(['ping', 'visit', 'people_search', 'cmdk_search', 'quiz_streak', 'cosmetic_map', 'buddy_today', 'adm_badges', 'gc_room_browser', 'cg_room_state', 'game_invite_pending', 'game_invite_status', 'game_invite_people', 'bucks_wallet', 'bucks_game_reward', 'room_sync', 'room_voice_send', 'room_voice_poll', 'room_directory', 'chat_poll', 'chat_rooms', 'badges', 'notes_feed']);

const TOKEN_KEY = 'sbc_token';
let memToken = '';   // #0247 สำรองในหน่วยความจำ กัน LINE/FB in-app browser หรือ Private mode ที่บล็อก localStorage ทำ token หาย

// จดจำฉัน (#0099): ติ๊ก = localStorage (อยู่ในระบบตามอายุ session) · ไม่ติ๊ก = sessionStorage (ปิดเบราว์เซอร์แล้วออก)
export function getToken() {
  if (memToken) return memToken;
  try {
    memToken = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || '';
    return memToken;
  } catch { return memToken; }
}
export function setToken(t, remember = true) {
  const next = t || '';
  if (getToken() !== next) clearCache(true);   // เปลี่ยนคน/ออกจากระบบ → ล้างข้อมูลที่จำไว้
  memToken = next;
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
  try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
  if (!next) return;
  try {
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, next);
  } catch {
    try { sessionStorage.setItem(TOKEN_KEY, next); } catch { /* fallback memToken */ }
  }
}

// ── แคชข้อมูล (รอบ 10 #0087: ในหน่วยความจำเท่านั้น) ──────────────────────────────────────
//   ttl = จำในหน่วยความจำกี่ ms (สูงสุด 60 วิ) · ไม่เก็บลงเครื่อง (localStorage) · ปิดแท็บ/รีเฟรช = หายหมด
//   คำขออ่านเดียวกันที่ยิงพร้อมกัน → รวมเป็นครั้งเดียว · คืนสำเนา (กันหน้าไหนแก้ข้อมูลในแคช)
//   เรียกฟังก์ชันที่ "เขียน" (นอกรายการนี้ นอก NOCLEAR นอก QUIET) → ล้างแคชทั้งหมดทันที
//   คอลัมน์ที่ 2 (keep) ไม่ใช้แล้ว — คงไว้ให้อ่านง่าย
const S30 = 30e3, M1 = 60e3, M5 = 300e3;
const READ = {
  home: [S30, 1], home_extra: [S30, 1], home_feed: [S30, 1], community_feed: [S30, 1], spotlight: [M1, 1], celebrations: [M5, 1],
  news_list: [S30, 1], news_bookmarks: [S30, 0], mission_list: [S30, 1], reward_list: [S30, 1], my_redemptions: [S30, 0],
  my_points_summary: [S30, 1], my_history: [S30, 0], ranking2: [M1, 1], dept_battle: [M1, 0], streak_board: [M1, 0], monthly_stars: [M5, 0],
  medals_mine: [M1, 1], medals_insights: [M1, 0], profile: [S30, 1], fire_pairs: [S30, 0], directory: [M5, 1], my_team: [M1, 1],
  my_team_stats: [M1, 0], calendar: [M5, 1], calendar_pinned: [M1, 1], documents: [M5, 1], poll_list: [S30, 0], training_list: [M1, 0], hr_info: [M5, 1],
  onboarding: [M1, 0], app_info: [M5, 1], festival_now: [M5, 1], auth_me: [0, 1], bunny_get: [S30, 0],
  rank_board: [S30, 0], pet_list: [S30, 0], pet_context: [M1, 0],
};
const TTL_MAX = 60e3;
// อ่านอย่างเดียว แต่ไม่จำ (ข้อมูลสด) — เรียกแล้วไม่ล้างแคช
const NOCLEAR = new Set(['chat_typing', 'chat_readers', 'news_acks_mine', 'news_open', 'mood_today', 'online_now', 'moments', 'wheel_status', 'wheel_history', 'quiz_today', 'quiz_history', 'notifications', 'chat_fire',
  'chat_share_options', 'bunnies', 'reactions_who', 'comments', 'news_get', 'news_detail', 'my_points', 'servicesit_ticket',
  'chat_rooms', 'chat_messages', 'ping', 'adm_settings2', 'adm_db_stats', 'adm_emp_form', 'adm_first_password_stats', 'feed', 'feed_seen', 'feed_new_count', 'my_activity', 'gifts', 'email_link_status', 'adm_email_link', 'cg_lobby', 'cg_state', 'mg_state', 'mg_lobby', 'mg_courses', 'mg_board', 'gc_read', 'gc_send']);   // gc_* = แชทในเกม เรียกทุก 1.2 วิ ถ้าไม่ใส่จะล้างแคชทั้งแอปรัว ๆ
const MEM = new Map();
const LS = 'sbc_cache:';
// เปิดแคชในหน่วยความจำ (#0087) · ปิด = false (ดึงสดทุกครั้ง)
const CACHE_ON = true;
const INFLIGHT = new Map();
let GEN = 0;   // เพิ่มทุกครั้งที่มีการเขียน → ผลอ่านที่เริ่มก่อนการเขียนไม่ถูกจำ
const keyOf = (fn, params) => fn + JSON.stringify(params, Object.keys(params).sort());
export function clearCache(all = false) {
  MEM.clear();
  if (all) try { Object.keys(localStorage).filter((k) => k.startsWith(LS)).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
}
clearCache(true);   // ล้างสำเนาที่แคชรุ่น 6A+ เคยเก็บลงเครื่อง (ไม่ใช้แล้ว)
const copy = (x) => { try { return structuredClone(x); } catch { return JSON.parse(JSON.stringify(x)); } };
function remember(fn, key, data) {
  const ttl = Math.min(READ[fn][0], TTL_MAX);
  if (ttl) MEM.set(key, { at: Date.now(), ttl, data: copy(data) });
}
function recall(fn, key) {
  const m = MEM.get(key);
  return m && Date.now() - m.at < m.ttl ? copy(m.data) : null;
}

const netErr = (en) => ({ ok: false, code: 'E_NETWORK', th: 'เชื่อมต่อไม่ได้ กรุณาลองใหม่', en });

/** เรียกฟังก์ชัน api.<fn> — ใส่ p_token ให้เองถ้า withToken */
export async function rpc(fn, params = {}, { withToken = true, timeoutMs = 15000, fresh = false } = {}) {
  const read = CACHE_ON && Object.hasOwn(READ, fn), ck = read ? keyOf(fn, params) : '';
  if (read && !fresh) { const hit = recall(fn, ck); if (hit) return hit; }
  if (CACHE_ON && !read && !QUIET.has(fn) && !NOCLEAR.has(fn)) { MEM.clear(); INFLIGHT.clear(); GEN++; }   // เขียนข้อมูล → ข้อมูลที่จำไว้อาจเก่าแล้ว
  if (read && INFLIGHT.has(ck)) return copy(await INFLIGHT.get(ck));   // คำขอเดียวกันกำลังวิ่งอยู่ → รอผลเดียวกัน
  const g = GEN, p = rpcNet(fn, params, { withToken, timeoutMs });
  if (read) INFLIGHT.set(ck, p);
  const res = await p;
  if (read) { if (INFLIGHT.get(ck) === p) INFLIGHT.delete(ck); if (res.ok && g === GEN) remember(fn, ck, res); }
  return res;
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
