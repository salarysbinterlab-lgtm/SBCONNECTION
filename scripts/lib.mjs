// scripts/lib.mjs — ตัวช่วยร่วมของสคริปต์ทั้งหมด (ไม่มี dependency ภายนอก ใช้ Node 20+)
// ข้อความบนหน้าจอเป็นอังกฤษ: cmd.exe บางเครื่องแสดงไทยเพี้ยน
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const P = (...p) => join(ROOT, ...p);
export const IS_WIN = process.platform === 'win32';
export const CLASP = '@google/clasp@3.4.1';
export const WRANGLER = 'wrangler@4';

// ---------- output ----------
const C = { g: '\x1b[32m', r: '\x1b[31m', y: '\x1b[33m', c: '\x1b[36m', d: '\x1b[2m', x: '\x1b[0m' };
let stepNo = 0;
export let TOTAL = 0;
export const setTotal = (n) => { TOTAL = n; stepNo = 0; };
export const step = (t) => console.log(`\n${C.c}[${++stepNo}/${TOTAL}] ${t}${C.x}`);
export const ok = (t) => console.log(`   ${C.g}OK${C.x}    ${t}`);
export const warn = (t) => console.log(`   ${C.y}WARN${C.x}  ${t}`);
export const info = (t) => console.log(`   ${C.d}${t}${C.x}`);
export const bad = (t) => console.log(`   ${C.r}FAIL${C.x}  ${t}`);
export class Stop extends Error {}
export const stop = (t) => { throw new Stop(t); };

// ---------- process ----------
// Windows: npx/npm เป็นไฟล์ .cmd ต้องรันผ่าน cmd → ต่อคำสั่งเองพร้อมใส่ "..." ให้ทุกค่าที่มีช่องว่าง/อักขระพิเศษ
// (โฟลเดอร์ชื่อ "NEW APP" มีช่องว่าง) · โปรแกรมอื่น (git, node, notepad, tar, gh, clip) รันตรงไม่ผ่าน shell → ค่าถูกส่งครบทุกตัว
const NEEDS_CMD = /^(npx|npm|pnpm|yarn)$/i;
const cmdQuote = (a) => {
  const s = String(a);
  if (/[\r\n]/.test(s)) throw new Error('newline not allowed in a cmd.exe argument');
  return s === '' ? '""' : /[\s"&|<>^%()!,;=]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function run(cmd, args = [], opts = {}) {
  const viaCmd = IS_WIN && NEEDS_CMD.test(cmd);
  const common = {
    cwd: opts.cwd || ROOT,
    stdio: opts.capture ? [opts.input != null ? 'pipe' : 'ignore', 'pipe', 'pipe'] : (opts.input != null ? ['pipe', 'inherit', 'inherit'] : 'inherit'),
    encoding: 'utf8',
    env: { ...process.env, ...(opts.env || {}) },
    input: opts.input,
    windowsHide: true,
  };
  let r;
  try {
    r = viaCmd
      ? spawnSync([cmd, ...args].map(cmdQuote).join(' '), { ...common, shell: true })
      : spawnSync(cmd, args, { ...common, shell: false });
  } catch (e) { return { code: 1, out: '', err: String(e.message || e) }; }
  if (r.error) return { code: 1, out: '', err: String(r.error.message) };
  return { code: r.status ?? 1, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}
/** เปิดลิงก์ในเบราว์เซอร์หลักของเครื่อง */
export const openUrl = (url) => (IS_WIN ? run('explorer', [url]) : run('xdg-open', [url], { capture: true }));
export const has = (cmd) => run(IS_WIN ? 'where' : 'which', [cmd], { capture: true }).code === 0;
export const git = (...a) => run('git', a, { capture: true });

// ---------- files ----------
export const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
export function writeIfChanged(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  if (existsSync(path) && readFileSync(path, 'utf8') === text) return false;
  writeFileSync(path, text);
  return true;
}
export const sha = (s, n = 16) => createHash('sha256').update(s).digest('hex').slice(0, n);

export function loadEnv(path = P('config', '.env.secret')) {
  const out = {};
  if (!existsSync(path)) return out;
  for (const raw of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 0) continue;
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

/** สร้าง config\.env.secret ครั้งแรก (คัดลอก token จากแอปเก่าถ้ามี + สุ่ม SYS_KEY แบบปลอดภัย) · คืน true ถ้าเพิ่งสร้าง */
export function ensureSecretFile() {
  const path = P('config', '.env.secret');
  if (existsSync(path)) return false;
  const tpl = readFileSync(P('config', 'env.secret.example.txt'), 'utf8');
  const old = loadEnv(join(ROOT, '..', 'Projectsbconnect_app_Old', '.env.secret'));
  const text = tpl
    .replace(/^SUPABASE_ACCESS_TOKEN=.*$/m, `SUPABASE_ACCESS_TOKEN=${old.SUPABASE_ACCESS_TOKEN || ''}`)
    .replace(/^SUPABASE_DB_PASSWORD=.*$/m, `SUPABASE_DB_PASSWORD=${old.SUPABASE_DB_PASSWORD || ''}`)
    .replace(/^SYS_KEY=.*$/m, `SYS_KEY=${randomBytes(24).toString('hex')}`);
  writeFileSync(path, text);
  return { copiedToken: !!old.SUPABASE_ACCESS_TOKEN };
}

export const ids = () => readJson(P('config', 'ids.json'));
export const appCfg = () => readJson(P('config', 'app.json'));

/** ลายนิ้วมือ ID ชุดเดียวกับที่ Apps Script คำนวณ (10_Core.gs idsFingerprint_) */
export function idsFingerprint(I = ids()) {
  return sha([I.supabase.url, I.google.sheet_id, I.google.drive_root_folder_id, I.app.url].join('|'), 16);
}

// ---------- Supabase Management API ----------
export function supabase(I, env) {
  const base = process.env.SB_API_BASE || 'https://api.supabase.com';
  const ref = I.supabase.project_ref;
  const token = env.SUPABASE_ACCESS_TOKEN;
  async function call(method, path, body, { allowError = false } = {}) {
    if (!token) stop('SUPABASE_ACCESS_TOKEN is empty in config\\.env.secret');
    const res = await fetch(`${base}/v1/projects/${ref}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    if (!res.ok) {
      if (allowError) return { error: text, status: res.status };
      if (res.status === 401 || res.status === 403) stop('Supabase rejected SUPABASE_ACCESS_TOKEN (expired / wrong account). Make a new one: supabase.com > Account > Access Tokens');
      stop(`Supabase ${method} ${path} failed (${res.status}): ${text.slice(0, 500)}`);
    }
    try { return JSON.parse(text); } catch { return text; }
  }
  return {
    sql: (query, o) => call('POST', '/database/query', { query }, o),
    get: (path, o) => call('GET', path, null, o),
    patch: (path, body, o) => call('PATCH', path, body, o),
  };
}

// ---------- Apps Script web app ----------
export function execUrl(I) {
  return `https://script.google.com/macros/s/${I.apps_script.deployment_id}/exec`;
}
export async function gas(I, payload, { tries = 2 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = payload
        ? await fetch(execUrl(I), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), redirect: 'follow' })
        : await fetch(execUrl(I), { redirect: 'follow' });
      const text = await res.text();
      try { return JSON.parse(text); } catch { last = `not JSON (${res.status}): ${text.slice(0, 160)}`; }
    } catch (e) { last = String(e.message || e); }
    await new Promise((r) => setTimeout(r, 3000));
  }
  return { ok: false, code: 'E_GAS', th: last, en: last };
}

export function stamp() {
  const d = new Date(Date.now() + 7 * 3600e3); // Asia/Bangkok
  return d.toISOString().replace('T', ' ').slice(0, 16);
}
