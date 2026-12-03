// scripts/setup.mjs — SETUP.bat: ตั้งค่าครั้งแรกแบบพาทำทีละขั้น (รันซ้ำได้ ขั้นที่เสร็จแล้วจะข้าม)
// เปิดหน้าเว็บที่ต้องใช้ให้เอง · คัดลอก SYS_KEY ใส่คลิปบอร์ดให้วาง · ตรวจผลทุกขั้น
// ค่าลับอยู่แค่ในเครื่องนี้ (config\.env.secret) + Script Properties — ไม่พิมพ์ค่าลับออกจอ
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import readline from 'node:readline';
import {
  P, IS_WIN, CLASP, run, has, openUrl, loadEnv, ids, gas, execUrl, idsFingerprint, ensureSecretFile,
  step, ok, warn, info, bad, setTotal,
} from './lib.mjs';

const I = ids();
const GAS_DIR = P('backend', 'apps_script');
const SECRET = P('config', '.env.secret');
// อ่านทีละบรรทัดจากคิว (กดแค่ Enter ก็ได้ · ถ้า input ปิดไปแล้ว ถือว่า Enter)
const rl = readline.createInterface({ input: process.stdin });
const lines = []; const waiters = []; let closed = false;
rl.on('line', (l) => (waiters.length ? waiters.shift()(l) : lines.push(l)));
rl.on('close', () => { closed = true; while (waiters.length) waiters.shift()(''); });
const ask = (q) => { process.stdout.write(`   > ${q} `); return lines.length ? Promise.resolve(lines.shift()) : closed ? Promise.resolve('') : new Promise((r) => waiters.push(r)); };
const pause = () => ask('Press Enter when done...');
const open = (url) => openUrl(url);
const editSecret = () => (IS_WIN ? run('notepad', [SECRET]) : info(`edit ${SECRET}`));
// clip อ่านจาก stdin: ต้องส่งข้อความผ่าน pipe (ไม่งั้นค้างรอคีย์บอร์ด)
const toClipboard = (text) => IS_WIN && spawnSync('clip', { input: text, stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true }).status === 0;
const results = [];
const mark = (name, good, note = '') => { results.push([name, good, note]); (good ? ok : bad)(`${name}${note ? ' — ' + note : ''}`); };

setTotal(7);

// 1 เครื่องมือในเครื่อง
step('Tools on this computer');
const nodeMajor = Number(process.versions.node.split('.')[0]);
mark('Node.js ' + process.versions.node, nodeMajor >= 20, nodeMajor >= 20 ? '' : 'need 20 or newer: https://nodejs.org');
mark('Git', has('git'), has('git') ? '' : 'install from https://git-scm.com');

// 2 ไฟล์ค่าลับ
step('Secret file config\\.env.secret');
const made = ensureSecretFile();
if (made) warn('created now' + (made.copiedToken ? ' (SUPABASE_ACCESS_TOKEN copied from the old app)' : ''));
let env = loadEnv();
mark('SYS_KEY', /^[0-9a-f]{32,}$/i.test(env.SYS_KEY || ''), 'random key, already filled');

// 3 Supabase token
step('Supabase access token');
// ตรวจด้วยสิ่งที่ PUSH ใช้จริง (รัน SQL) — token แบบกำหนดขอบเขต (scoped) อาจอ่านข้อมูลโปรเจกต์ไม่ได้แต่รัน SQL ได้
let tokenNote = '';
async function sqlRows(query) {
  const r = await fetch(`${process.env.SB_API_BASE || 'https://api.supabase.com'}/v1/projects/${I.supabase.project_ref}/database/query`, {
    method: 'POST', headers: { Authorization: `Bearer ${loadEnv().SUPABASE_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  return r.ok ? r.json() : null;
}
async function tokenOk() {
  env = loadEnv();
  if (!env.SUPABASE_ACCESS_TOKEN) { tokenNote = 'empty'; return false; }
  try {
    const r = await fetch(`${process.env.SB_API_BASE || 'https://api.supabase.com'}/v1/projects/${I.supabase.project_ref}/database/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'select 1 as ok' }),
    });
    tokenNote = r.ok ? 'can run SQL on project ' + I.supabase.project_ref
      : r.status === 401 ? 'rejected (401): token expired or wrong'
      : r.status === 403 ? 'not allowed (403): token scope must include this project + database access'
      : `HTTP ${r.status}: ${(await r.text()).slice(0, 120)}`;
    return r.ok;
  } catch (e) { tokenNote = 'network error: ' + String(e.cause?.code || e.message || e); return false; }
}
if (!(await tokenOk())) {
  warn('SUPABASE_ACCESS_TOKEN is empty or not accepted.');
  info('1) A page opens: Generate new token (name: SB CARE push) and copy it (starts with sbp_)');
  info('2) Notepad opens config\\.env.secret: paste after SUPABASE_ACCESS_TOKEN=  then Save and close Notepad');
  open('https://supabase.com/dashboard/account/tokens');
  editSecret();
  await pause();
}
{ const good = await tokenOk(); mark('SUPABASE_ACCESS_TOKEN', good, tokenNote); }

// 4 รหัสกลางเข้าครั้งแรก
step('First-login password (shared, for people who never set a password)');
const fpOk = () => /^[A-Za-z0-9]{6,32}$/.test(loadEnv().FIRST_LOGIN_PASSWORD || '');
// ว่างได้ ถ้าฐานมีรหัสกลางอยู่แล้ว (แอปเก่า หรือ v3 ที่ดันไปแล้ว) — PUSH นำเข้าเป็น hash ให้ · ไม่ดึงค่าออกมาดู แค่เช็คว่ามี
async function dbHasFirstPw() {
  try {
    const t = (await sqlRows(`select to_regclass('sbc.settings') is not null as v3, to_regclass('public.app_settings') is not null as old`))?.[0] || {};
    if (t.v3 && (await sqlRows(`select 1 from sbc.settings where key = 'auth.first_password_hash' and coalesce(value #>> '{}', '') <> ''`))?.length) return true;
    if (t.old && (await sqlRows(`select 1 from public.app_settings where key = 'first_login_password' and coalesce(value::text, '') ~ '^"?[A-Za-z0-9]{6,32}"?$'`))?.length) return true;
    return false;
  } catch { return false; }
}
let fpFromDb = !fpOk() && await dbHasFirstPw();
if (!fpOk() && !fpFromDb) {
  warn('FIRST_LOGIN_PASSWORD is empty or invalid (6-32 letters/digits).');
  info('Notepad opens config\\.env.secret: fill FIRST_LOGIN_PASSWORD=  then Save and close Notepad');
  info('(Leave empty only if the old app already has one: PUSH imports it as a hash.)');
  editSecret();
  await pause();
}
if (!fpOk() && !fpFromDb) fpFromDb = await dbHasFirstPw();
mark('FIRST_LOGIN_PASSWORD', fpOk() || fpFromDb,
  fpOk() ? 'set (stored in the database as a hash only)'
  : fpFromDb ? 'empty here, but the database already has one (old app): PUSH keeps it as a hash'
  : 'empty: fill FIRST_LOGIN_PASSWORD= in config\\.env.secret (6-32 letters/digits)');

// 5 clasp login + Apps Script API
step('Apps Script: clasp login + Apps Script API');
const loggedIn = () => existsSync(join(homedir(), '.clasprc.json'));
if (!loggedIn()) {
  info(`A browser opens: sign in as ${I.google.account} and Allow.`);
  run('npx', ['-y', CLASP, 'login'], { cwd: GAS_DIR });
}
mark('clasp login', loggedIn());
const apiProbe = () => run('npx', ['-y', CLASP, 'list-versions'], { cwd: GAS_DIR, capture: true });
let probe = loggedIn() ? apiProbe() : { code: 1, out: '', err: 'not logged in' };
if (probe.code !== 0 && /Apps Script API/i.test(probe.out + probe.err)) {
  warn('Apps Script API is off for this Google account.');
  info('A page opens: switch "Google Apps Script API" to On.');
  open('https://script.google.com/home/usersettings');
  await pause();
  probe = apiProbe();
}
mark('Apps Script API', probe.code === 0, probe.code === 0 ? 'project reachable' : (probe.err || probe.out).split('\n').pop().slice(0, 160));

// 6 Script Properties (ตรวจผ่าน web app — ใช้ได้หลัง PUSH ครั้งแรกอัปโค้ด v3 แล้ว)
step('Apps Script: Script Properties (SUPABASE_SECRET_KEY, SYS_KEY)');
const h = await gas(I, null, { tries: 1 });
const v3 = h.ok && h.data && h.data.configured;
if (!v3) {
  warn('Web app is not running the v3 code yet: this is checked again during PUSH.');
}
const needProps = !v3 || !h.data.configured.supabase_key || !h.data.configured.sys_key;
if (needProps) {
  const copied = toClipboard(loadEnv().SYS_KEY || '');
  info('A page opens: Apps Script > Project Settings > Script Properties > Add script property:');
  info('   SYS_KEY              = ' + (copied ? '(already in your clipboard: press Ctrl+V)' : 'the SYS_KEY value from config\\.env.secret'));
  info('   SUPABASE_SECRET_KEY  = Supabase > Project Settings > API Keys > Secret keys (sb_secret_...)');
  info('Click "Save script properties". Never paste these keys in chat / LINE / email.');
  open(`https://script.google.com/home/projects/${I.apps_script.script_id}/settings`);
  await pause();
  if (copied) toClipboard(' '); // ล้างคลิปบอร์ด
}
const h2 = v3 ? await gas(I, null, { tries: 1 }) : h;
if (h2.ok && h2.data && h2.data.configured) {
  mark('IDs match', h2.data.ids_fingerprint === idsFingerprint(I));
  mark('SUPABASE_SECRET_KEY in Script Properties', !!h2.data.configured.supabase_key);
  mark('SYS_KEY in Script Properties', !!h2.data.configured.sys_key);
} else {
  results.push(['Script Properties', true, 'checked by PUSH after the v3 code is uploaded']);
  info('Script Properties: checked by PUSH after the v3 code is uploaded (' + execUrl(I) + ')');
}

// 7 GitHub (Cloudflare secrets อยู่ใน GitHub Actions)
step('GitHub: Cloudflare secrets for auto-deploy');
if (has('gh')) {
  const s = run('gh', ['secret', 'list', '-R', I.github.repo], { capture: true });
  if (s.code === 0) {
    mark('CLOUDFLARE_API_TOKEN', /CLOUDFLARE_API_TOKEN/.test(s.out));
    mark('CLOUDFLARE_ACCOUNT_ID', /CLOUDFLARE_ACCOUNT_ID/.test(s.out));
  } else warn('gh could not read repo secrets (run: gh auth login). Check by hand: GitHub repo > Settings > Secrets > Actions');
} else {
  info(`gh not installed: check by hand that ${I.github.repo} > Settings > Secrets and variables > Actions`);
  info('has CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID (the old app already used them)');
}

// สรุป
const fails = results.filter((r) => !r[1]);
console.log('');
if (fails.length) {
  bad(`${fails.length} item(s) still need attention: ${fails.map((f) => f[0]).join(', ')}. Run SETUP.bat again after fixing.`);
} else {
  ok('Setup complete. Next: double-click PUSH.bat');
  const a = (await ask('Run PUSH.bat now? (y/N)')).trim().toLowerCase();
  if (a === 'y') { rl.close(); process.exit(run(process.execPath, [P('scripts', 'push.mjs')]).code); }
}
rl.close();
