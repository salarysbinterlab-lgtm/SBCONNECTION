#!/usr/bin/env node
// scripts/check.mjs — ตรวจอย่างเดียว ไม่เปลี่ยนอะไร (CHECK.bat / ขั้นแรกของ PUSH / GitHub Actions)
//   1 ค่าลับหลุด        sb_secret_ / sbp_ / JWT / private key ในไฟล์ที่จะขึ้น GitHub
//   2 ID กระจาย         ID Drive / Apps Script / project ref นอกไฟล์ที่อนุญาต
//   3 .gitignore        กันค่าลับและข้อมูลพนักงาน
//   4 JSON / JS / .gs   อ่านได้ ไม่มี syntax error
//   5 CHANGELOG         มีไฟล์เปลี่ยนแต่ไม่จด → หยุด
//   node scripts/check.mjs [--ci] [--no-changelog]
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { P, ROOT, run, git, ids, ok, bad, info } from './lib.mjs';

const SKIP_DIRS = new Set(['.git', 'node_modules', '_backups', '_inbox', '.wrangler', 'img']);
const TEXT_EXT = /\.(js|mjs|cjs|gs|json|jsonc|html|css|sql|md|txt|bat|yml|yaml|toml|env|example|webmanifest)$|_headers$/i;
// ไฟล์ที่ "อนุญาต" ให้มี ID จริง (ต้นฉบับ + ไฟล์ที่สร้างจากต้นฉบับ)
export const ID_ALLOWED = new Set([
  'config/ids.json',
  'frontend/js/core/config.js',
  'backend/apps_script/00_Config.gs',
  'backend/apps_script/.clasp.json',
  'wrangler.jsonc',
  'frontend/_headers',
]);
export const GENERATED = new Set([...ID_ALLOWED].filter((f) => f !== 'config/ids.json').concat(['frontend/version.json', 'backend/apps_script/.claspignore']));

const SECRET_PATTERNS = [
  ['Supabase secret key', /sb_secret_[A-Za-z0-9_-]{12,}/],
  ['Supabase access token', /sbp_[A-Za-z0-9]{24,}/],
  ['JWT / service_role key', /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/],
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['Cloudflare token', /CLOUDFLARE_API_TOKEN\s*=\s*[A-Za-z0-9_-]{30,}/],
];
const ID_PATTERNS = [
  ['Google Drive/Sheet/Script ID', /(?<![A-Za-z0-9_-])1[A-Za-z0-9_-]{24,60}(?![A-Za-z0-9_-])/g],
  ['Apps Script deployment ID', /AKfycb[A-Za-z0-9_-]{20,}/g],
  ['Supabase publishable key', /sb_publishable_[A-Za-z0-9_-]{10,}/g],
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const rel = (f) => relative(ROOT, f).split('\\').join('/');
const looksLikeId = (s) => /[A-Z]/.test(s) && /[a-z]/.test(s) && /\d/.test(s) && !/^1?[a-z_]+$/i.test(s);

export function runChecks({ ci = false, changelog = true } = {}) {
  const fails = [];
  // project ref อ่านจาก ids.json (ไม่เขียนค่าจริงไว้ในไฟล์นี้)
  const ref = ids().supabase.project_ref;
  const idPatterns = ref ? [...ID_PATTERNS, ['Supabase project ref', new RegExp(ref, 'g')]] : ID_PATTERNS;
  const files = walk(ROOT).filter((f) => TEXT_EXT.test(f) || /\.(gitignore|clasp\.json|claspignore)$/.test(f));
  const tracked = files.filter((f) => !/config[\\/]\.env\.secret$/.test(f));

  // 1 + 2
  let idHits = 0;
  for (const f of tracked) {
    const r = rel(f);
    const text = readFileSync(f, 'utf8');
    for (const [name, re] of SECRET_PATTERNS) if (re.test(text)) fails.push(`secret (${name}) found in ${r}`);
    if (ID_ALLOWED.has(r) || r.endsWith('.example.txt')) continue;
    for (const [name, re] of idPatterns) {
      for (const m of text.match(re) || []) {
        if (name.startsWith('Google') && !looksLikeId(m)) continue;
        fails.push(`${name} written outside config/ids.json: ${r} (${m.slice(0, 8)}...) — move it to config/ids.json`);
        idHits++;
      }
    }
  }
  if (!fails.length) ok(`no secrets, no scattered IDs (${tracked.length} files scanned)`);

  // 3
  const gi = existsSync(P('.gitignore')) ? readFileSync(P('.gitignore'), 'utf8') : '';
  for (const must of ['config/.env.secret', '_inbox/', '_backups/', 'node_modules/', '*.xlsx', '*.csv']) {
    if (!gi.split(/\r?\n/).some((l) => l.trim() === must)) fails.push(`.gitignore must contain: ${must}`);
  }

  // 4
  let nJson = 0, nJs = 0;
  for (const f of tracked.filter((x) => /\.json$/.test(x))) {
    try { JSON.parse(readFileSync(f, 'utf8')); nJson++; } catch (e) { fails.push(`bad JSON: ${rel(f)} (${e.message})`); }
  }
  const tmp = mkdtempSync(join(tmpdir(), 'sbchk_'));
  try {
    for (const f of tracked.filter((x) => /\.(m?js|gs)$/.test(x))) {
      let target = f;
      if (f.endsWith('.gs')) { target = join(tmp, rel(f).replace(/[\\/]/g, '_') + '.cjs'); writeFileSync(target, readFileSync(f, 'utf8')); }
      const r = run(process.execPath, ['--check', target], { capture: true });
      if (r.code !== 0) fails.push(`syntax error in ${rel(f)}: ${(r.err.split('\n').find((l) => /Error/.test(l)) || r.err).slice(0, 200)}`);
      else nJs++;
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  ok(`${nJson} JSON + ${nJs} JS/GS files parse`);

  // 2b: ตัวแปรที่ตั้งชื่อทับฟังก์ชันที่ import มา (#0151)
  //   บั๊กจริงที่เคยเกิด: carrot.js ตั้ง const go = ... ทับ go() จาก router
  //   ทำให้คนที่รับคำท้าเข้าเกมไม่ได้เลย และ parse ผ่านปกติ จับได้แค่ตอนเล่นจริง
  const RISKY = ['go', 'rpc', 'report', 'toast', 'modal', 'avatar', 'icon', 'esc'];
  let shadow = 0;
  for (const f of tracked.filter((x) => /frontend[\\/]js[\\/].+\.js$/.test(x))) {
    const text = readFileSync(f, 'utf8');
    for (const name of RISKY) {
      const imported = new RegExp(`^import \\{[^}]*\\b${name}\\b[^}]*\\} from`, 'm').test(text);
      if (!imported) continue;
      const decl = new RegExp(`(?:^|[;{\\s])(?:const|let|var)\\s+${name}\\s*=`, 'm');
      if (decl.test(text)) { fails.push(`${rel(f)}: ตัวแปรชื่อ '${name}' ทับฟังก์ชันที่ import มา — เปลี่ยนชื่อตัวแปร`); shadow++; }
    }
  }
  if (!shadow) ok('no imported function shadowed by a local variable');

  // 5
  if (changelog && !ci) {
    const inRepo = git('rev-parse', '--verify', 'HEAD').code === 0;
    if (inRepo) {
      const st = git('status', '--porcelain', '--untracked-files=all');
      const changed = st.out.split(/\r?\n/).filter(Boolean).map((l) => l.replace(/^\s*[A-Z?!]{1,2}\s+/, '').replace(/^"|"$/g, '').split(' -> ').pop());
      const real = changed.filter((f) => !GENERATED.has(f) && !f.startsWith('_ai/'));
      if (real.length && !changed.includes('_ai/CHANGELOG.txt')) {
        fails.push(`${real.length} file(s) changed but _ai/CHANGELOG.txt has no new entry. Add one (LOG_CHANGE.bat). First: ${real.slice(0, 3).join(', ')}`);
      } else ok(real.length ? 'CHANGELOG updated for this change' : 'no code changes');
    } else {
      const body = existsSync(P('_ai', 'CHANGELOG.txt')) ? readFileSync(P('_ai', 'CHANGELOG.txt'), 'utf8') : '';
      if (!/=== #\d{4}/.test(body)) fails.push('_ai/CHANGELOG.txt has no entries');
      else info('no git history yet: CHANGELOG present');
    }
  }
  return fails;
}

if (process.argv[1]?.endsWith('check.mjs')) {
  const fails = runChecks({ ci: process.argv.includes('--ci'), changelog: !process.argv.includes('--no-changelog') });
  if (fails.length) { for (const f of fails) bad(f); console.log(`\n${fails.length} problem(s). Nothing was changed.`); process.exit(1); }
  console.log('\nAll checks passed.');
}
