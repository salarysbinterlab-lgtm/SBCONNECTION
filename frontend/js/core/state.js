// js/core/state.js — สถานะผู้ใช้ที่ใช้ทั้งแอป (ข้อมูลตัวเอง สิทธิ์ ตั้งค่า ตัวเลขแจ้งเตือน) + ping ทุก 60 วิ
import { rpc, getToken, setToken } from './api.js';
import { applyTheme, loadLocalPrefs, saveLocalPrefs } from './theme.js';
import { setLang } from './ui.js';

export const S = {
  me: null,          // card ของผู้ใช้
  perms: [],
  balance: 0,
  mustChange: false,
  prefs: loadLocalPrefs(),
  badges: { notifications: 0, chat: 0 },
  info: null,        // app_info (settings สาธารณะ + ข้อความ)
};

const subs = new Set();
export const onChange = (fn) => { subs.add(fn); return () => subs.delete(fn); };
export const emit = (what) => subs.forEach((fn) => { try { fn(what); } catch (e) { console.error(e); } });

export const can = (perm) => S.perms.includes(perm);
export const isAdmin = () => can('admin.view');

/** โหลดข้อมูลตัวเองจาก token ที่เก็บไว้ · คืน 'ok' | 'must_change' | 'login' */
export async function loadMe() {
  if (!getToken()) return 'login';
  const r = await rpc('auth_me');
  if (!r.ok) {
    if (r.code === 'E_SESSION') { setToken(''); return 'login'; }
    if (r.code === 'E_NETWORK') return 'offline';
    return 'login';
  }
  if (!r.ok) {
    if (r.code === 'E_COOLDOWN') { setToken(''); return 'login'; }
  }
  S.me = r.data.user;
  S.perms = r.data.perms || [];
  S.balance = r.data.balance;
  S.mustChange = !!r.data.must_change;
  showSysBanner(r.data.cooldown, r.data.banner);
  return S.mustChange ? 'must_change' : 'ok';
}

// แถบแจ้งเตือน/ปิดปรับปรุง (ล่างจอ นับถอยหลังสด) — ใช้ได้ทั้งแอปพนักงานและแอดมิน
let bannerTimer = null;
export function showSysBanner(cooldown, banner) {
  const b = cooldown || banner, cd = !!cooldown;
  let el = document.getElementById('sys-banner');
  const until = b && b.until ? new Date(b.until) : null;
  if (!until || until <= new Date()) { el?.remove(); clearInterval(bannerTimer); bannerTimer = null; return; }
  if (!el) { el = document.createElement('div'); el.id = 'sys-banner'; document.body.appendChild(el); }
  el.className = 'sys-banner' + (cd ? ' cooldown' : '');
  const msg = b.message || (cd ? 'ระบบกำลังปิดปรับปรุง' : 'ประกาศจากระบบ');
  const update = () => {
    const ms = until - new Date();
    if (ms <= 0) { el.remove(); clearInterval(bannerTimer); bannerTimer = null; return; }
    const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
    el.innerHTML = `<span class="sb-ic"></span><span class="sb-msg"></span><b class="sb-cd">${m}:${String(s).padStart(2, '0')}</b>`;
    el.querySelector('.sb-msg').textContent = msg;
  };
  update(); clearInterval(bannerTimer); bannerTimer = setInterval(update, 1000);
}

export async function loadPrefsFromServer() {
  const r = await rpc('home_extra');
  if (r.ok) {
    S.prefs = { ...S.prefs, ...(r.data.prefs || {}) };
    saveLocalPrefs(S.prefs);
    if (S.prefs.lang) setLang(S.prefs.lang);
    applyTheme(S.prefs);
    S.badges = r.data.badges || S.badges;
    emit('badges');
  }
  return r;
}

export async function savePrefs(patch) {
  S.prefs = { ...S.prefs, ...patch };
  saveLocalPrefs(S.prefs);
  applyTheme(S.prefs);
  if (patch.lang) setLang(patch.lang);
  return rpc('me_prefs_set', { p_prefs: patch });
}

let timer = null;
export function startPing(onSessionLost) {
  stopPing();
  const tick = async () => {
    if (document.hidden) return;
    const r = await rpc('ping');
    if (r.ok) {
      const changed = r.data.notifications !== S.badges.notifications || r.data.chat !== S.badges.chat || r.data.cg_invite?.id !== S.badges.cg_invite?.id || r.data.cg_go !== S.badges.cg_go;
      S.badges = r.data;
      if (changed) emit('badges');
      showSysBanner(r.data.cooldown, r.data.banner);
    } else if (r.code === 'E_SESSION' || r.code === 'E_MUST_CHANGE' || r.code === 'E_COOLDOWN') {
      stopPing();
      showSysBanner(null, null);
      onSessionLost?.(r);
    }
  };
  tick();
  timer = setInterval(tick, 60000);
  document.addEventListener('visibilitychange', onVis);
}
function onVis() { if (!document.hidden) rpc('ping').then((r) => { if (r.ok) { S.badges = r.data; emit('badges'); } }); }
export function stopPing() { clearInterval(timer); timer = null; document.removeEventListener('visibilitychange', onVis); }

export function signOutLocal() {
  stopPing();
  showSysBanner(null, null);
  setToken('');
  S.me = null; S.perms = []; S.mustChange = false;
}
