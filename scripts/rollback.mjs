#!/usr/bin/env node
// scripts/rollback.mjs — ถอยกลับเวอร์ชันก่อน (ROLLBACK.bat)
//   หน้าเว็บ    : Cloudflare กลับไปเวอร์ชันก่อนหน้า (wrangler rollback)  ต้องมี CLOUDFLARE_API_TOKEN
//   Apps Script : deployment เดิมชี้กลับไปเวอร์ชันก่อนหน้า
//   ฐานข้อมูล   : ไม่ถอยอัตโนมัติ (กันข้อมูลหาย) → แก้ด้วย migration ใหม่ หรือกู้จาก _backups
//   node scripts/rollback.mjs [--web] [--gas]   (ไม่ใส่ = ทั้งสอง)
import { P, CLASP, WRANGLER, run, ids, loadEnv, ok, warn, info } from './lib.mjs';
import { addEntry } from './changelog.mjs';

const I = ids();
const env = loadEnv();
const a = process.argv.slice(2);
const doWeb = !a.includes('--gas') || a.includes('--web');
const doGas = !a.includes('--web') || a.includes('--gas');
const did = [];

if (doWeb) {
  if (!env.CLOUDFLARE_API_TOKEN) warn('web: add CLOUDFLARE_API_TOKEN (+ CLOUDFLARE_ACCOUNT_ID) to config\\.env.secret, or use Cloudflare dashboard > Workers > sbconnection > Deployments > Rollback');
  else {
    const r = run('npx', ['-y', WRANGLER, 'rollback', '--message', 'ROLLBACK.bat', '-y'],
      { env: { CLOUDFLARE_API_TOKEN: env.CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID: env.CLOUDFLARE_ACCOUNT_ID || '' } });
    if (r.code === 0) { ok('web rolled back to the previous version'); did.push('web'); } else warn('web rollback failed (see above)');
  }
}

if (doGas) {
  const cwd = P('backend', 'apps_script');
  const v = run('npx', ['-y', CLASP, 'list-versions'], { cwd, capture: true });
  const nums = [...v.out.matchAll(/^\s*(\d+)\s*-/gm)].map((m) => Number(m[1])).sort((x, y) => y - x);
  if (nums.length < 2) warn('Apps Script: no previous version found');
  else {
    const prev = nums[1];
    const r = run('npx', ['-y', CLASP, 'update-deployment', I.apps_script.deployment_id, '-V', String(prev), '-d', `ROLLBACK to v${prev}`], { cwd });
    if (r.code === 0) { ok(`Apps Script deployment → version ${prev}`); did.push(`apps_script v${prev}`); }
    else warn('Apps Script rollback failed: Apps Script > Deploy > Manage deployments > edit > pick the previous version');
  }
}

info('database is never rolled back automatically');
if (did.length) addEntry({ kind: 'deploy', area: 'rollback', by: 'ROLLBACK.bat', what: `ถอยกลับ: ${did.join(', ')}`, rollback: 'PUSH.bat อีกครั้ง' });
