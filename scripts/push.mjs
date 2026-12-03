#!/usr/bin/env node
// =============================================================================
// scripts/push.mjs — "ดัน" คำสั่งเดียว อัปเดตทุกระบบ (เรียกผ่าน PUSH.bat)
//
//   PUSH.bat                    ดันทั้งหมด → GitHub branch v3 → เว็บ preview (เว็บจริงยังเป็นตัวเดิม)
//   PUSH.bat --live             ดันทั้งหมด + ขึ้นเว็บจริง (v3 → main)  *ใช้ตอนสลับระบบ*
//   PUSH.bat --check            ตรวจอย่างเดียว ไม่เปลี่ยนอะไร (เหมือน CHECK.bat + ดู SQL ที่รอรัน)
//   PUSH.bat -m "ข้อความ"        ข้อความ commit
//   PUSH.bat --skip-db / --skip-gas / --skip-git / --skip-backup
//
// ลำดับ (หยุดทันทีถ้าขั้นไหนพัง ขั้นถัดไปไม่รัน)
//   1 ตรวจ        ค่าลับไม่หลุด · ID ไม่กระจาย · syntax · CHANGELOG ถูกจด
//   2 config      สร้าง config ทุกไฟล์จาก config/ids.json + เวอร์ชันใหม่
//   3 Supabase    สำรอง → เปิด schema api → รัน migration ที่ใหม่/เปลี่ยน → ตรวจ v3_verify → จดเวอร์ชัน
//   4 Apps Script clasp push → deployment เดิม (URL เดิม) → ตรวจ ID ตรงกัน → ตั้งโฟลเดอร์/แท็บ → ซิงก์ Sheet
//   5 GitHub      commit + push branch v3 (และ main ถ้า --live)
//   6 Cloudflare  GitHub Actions deploy → รอจนเว็บตอบเวอร์ชันใหม่
//   7 สำรอง       zip โค้ด → Drive backup + เครื่อง + server
//   8 บันทึก      CHANGELOG (deploy) + Sheet DEPLOY
// =============================================================================
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  P, ROOT, CLASP, IS_WIN, run, openUrl, git, has, loadEnv, ids, appCfg, supabase, gas, execUrl, sha, idsFingerprint,
  step, ok, warn, info, bad, stop, Stop, setTotal, stamp, ensureSecretFile as ensureSecretFileLib,
} from './lib.mjs';
import { runChecks } from './check.mjs';
import { genConfig } from './gen-config.mjs';
import { parseChangelog, addEntry } from './changelog.mjs';
import { backupCode, backupDb } from './backup.mjs';
import { buildMap } from './build-map.mjs';

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const CHECK_ONLY = flag('--check');
const LIVE = flag('--live');
const SKIP = { db: flag('--skip-db'), gas: flag('--skip-gas'), git: flag('--skip-git'), backup: flag('--skip-backup') };
const mi = args.findIndex((a) => a === '-m' || a === '--message');
let MSG = mi >= 0 ? args[mi + 1] : '';

const I = ids();
const A = appCfg();
const done = [];
let VERSION = '';

// ── 0 ค่าลับครั้งแรก ─────────────────────────────────────────────────────────
/** schema api เปิดผ่าน Data API แล้วหรือยัง — ลองเรียกฟังก์ชันที่ไม่มีจริง: เปิดแล้ว=PGRST202, ยังไม่เปิด=PGRST106 */
let exposedHint = '';
async function apiSchemaExposed() {
  for (let i = 0; i < 4; i++) {           // หลังกด Save ฝั่ง Supabase อาจใช้เวลาโหลดค่าใหม่ไม่กี่วินาที
    try {
      const r = await fetch(`https://${I.supabase.project_ref}.supabase.co/rest/v1/rpc/__sbc_probe`, {
        method: 'POST', body: '{}',
        headers: { apikey: I.supabase.publishable_key, 'Content-Type': 'application/json', 'Content-Profile': I.supabase.api_schema },
      });
      const t = await r.text();
      if (!/PGRST106/.test(t)) return true;
      try { exposedHint = JSON.parse(t).hint || ''; } catch { exposedHint = ''; }
    } catch { return true; }
    if (i < 3) await new Promise((res) => setTimeout(res, 5000));
  }
  return false;
}
const exposeHelp = (why) => `${why}. The database part is done (schema "${I.supabase.api_schema}" now exists). Once, by hand:`
  + ` https://supabase.com/dashboard/project/${I.supabase.project_ref}/integrations/data_api/settings`
  + ` > Exposed schemas > tick "${I.supabase.api_schema}" only (keep public + graphql_public, NOT sbc) > press Save and wait for "saved". Then run PUSH.bat again.`;

/** รอผู้ใช้กด Enter (ใช้เฉพาะตอนต้องให้คนทำบนเว็บ เช่น กดอนุญาตสิทธิ์ Apps Script) */
function waitEnter(q) {
  return new Promise((res) => {
    process.stdout.write(`   > ${q} `);
    process.stdin.resume();
    process.stdin.once('data', () => { process.stdin.pause(); res(); });
  });
}

function ensureSecretFile() {
  const made = ensureSecretFileLib();
  if (!made) return;
  warn('created config\\.env.secret' + (made.copiedToken ? ' (copied SUPABASE_ACCESS_TOKEN from the old app)' : ''));
  warn('Put the same SYS_KEY into Apps Script > Project Settings > Script Properties > SYS_KEY  (or run SETUP.bat)');
}

// ── 3 Supabase ───────────────────────────────────────────────────────────────
const MIG_DIR = P('backend', 'supabase', 'migrations');
const VERIFY = P('backend', 'supabase', 'verify', 'v3_verify.sql');

async function stepSupabase(env) {
  step('Supabase: backup, expose api, migrate, verify');
  if (SKIP.db) return info('skipped (--skip-db)');
  if (!env.SUPABASE_ACCESS_TOKEN) {
    if (CHECK_ONLY) return warn('SUPABASE_ACCESS_TOKEN empty in config\\.env.secret: database not checked');
    stop('SUPABASE_ACCESS_TOKEN is empty in config\\.env.secret (supabase.com > Account > Access Tokens)');
  }
  const sb = supabase(I, env);

  const hasTable = (await sb.sql(`select to_regclass('sbc.migrations') is not null as yes`))[0]?.yes;
  const applied = new Map(hasTable ? (await sb.sql('select name, checksum from sbc.migrations')).map((r) => [r.name, r.checksum]) : []);
  const files = readdirSync(MIG_DIR).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
  const GRANTS = '008_grants.sql';
  // สิทธิ์ (008) รันท้ายสุดเสมอ เพื่อครอบฟังก์ชันจากไฟล์ที่ใหม่กว่า
  const todo = files.filter((f) => f !== GRANTS && applied.get(f.replace(/\.sql$/, '')) !== sha(readFileSync(join(MIG_DIR, f), 'utf8')));
  if (todo.length || applied.get('008_grants') !== sha(readFileSync(join(MIG_DIR, GRANTS), 'utf8'))) todo.push(GRANTS);
  if (todo.length) info(`to run: ${todo.join(', ')}`); else ok('no new or changed SQL');
  if (CHECK_ONLY) return info('--check: nothing applied');

  if (todo.length) await backupDb(sb, 'before-migrate');

  for (const f of todo) {
    const body = readFileSync(join(MIG_DIR, f), 'utf8');
    const res = await sb.sql(body, { allowError: true });
    if (res?.error) stop(`${f} failed: ${String(res.error).slice(0, 600)}`);
    const name = f.replace(/\.sql$/, '');
    await sb.sql(`insert into sbc.migrations(name, checksum) values ('${name}', '${sha(body)}')
                  on conflict (name) do update set checksum = excluded.checksum, applied_at = now()`);
    ok(`ran ${f}`);
  }

  // ให้ PostgREST มองเห็น schema api (ทำครั้งเดียว) — หลัง migrate เพราะ schema api ต้องมีอยู่ก่อนถึงจะเลือกได้
  const pg = await sb.get('/postgrest', { allowError: true });
  if (pg && !pg.error && typeof pg.db_schema === 'string') {
    const schemas = pg.db_schema.split(',').map((s) => s.trim()).filter(Boolean);
    if (!schemas.includes(I.supabase.api_schema)) {
      const r = await sb.patch('/postgrest', { db_schema: [...schemas, I.supabase.api_schema].join(',') }, { allowError: true });
      if (r?.error) stop(exposeHelp(`token cannot change Data API settings (${r.status})`));
      ok(`PostgREST now exposes schema "${I.supabase.api_schema}"`);
    }
  } else if (!(await apiSchemaExposed())) {
    // token แบบจำกัดสิทธิ์อ่านค่า Data API ไม่ได้ → ไม่เดาแก้ (กันรายการ schema เดิมหาย) ให้เพิ่มเองครั้งเดียว
    stop(exposeHelp(`Data API does not expose "${I.supabase.api_schema}" yet${exposedHint ? ` (Supabase says: ${exposedHint})` : ''}`));
  }


  const v = await sb.sql(readFileSync(VERIFY, 'utf8'));
  const fails = (Array.isArray(v) ? v : []).filter((r) => r.result !== 'ok');
  if (fails.length) stop(`v3_verify failed: ${fails.map((r) => r.name).join(', ')}`);
  ok(`v3_verify: ${v.length} checks ok`);

  if (env.FIRST_LOGIN_PASSWORD) {
    const lit = env.FIRST_LOGIN_PASSWORD.replace(/'/g, "''");
    const r = await sb.sql(`select api.sys_first_password_set('${lit}') as r`);
    const d = r?.[0]?.r;
    if (!d?.ok) stop('FIRST_LOGIN_PASSWORD in config\\.env.secret must be 6-32 letters/digits');
    info(d.data.changed ? 'first-login password updated (stored as hash only)' : 'first-login password unchanged');
  }
  await sb.sql(`select api.sys_setting_put('sys.version', to_jsonb('${VERSION}'::text));
                select api.sys_setting_put('cfg.ids_fingerprint', to_jsonb('${idsFingerprint(I)}'::text));
                select api.sys_housekeeping();`);
  const rows = parseChangelog().map((e) => ({ no: e.no, at: e.at, kind: e.kind, area: e.area, title: e.title, body: e.body }));
  if (rows.length) {
    const lit = JSON.stringify(rows).replace(/'/g, "''");
    const r = await sb.sql(`select api.sys_change_log_put('${lit}'::jsonb) as r`);
    info(`change_log in database: up to #${r?.[0]?.r?.data?.max_no ?? '?'}`);
  }
  done.push('supabase');
}

// ── 4 Apps Script ────────────────────────────────────────────────────────────
const GAS_DIR = P('backend', 'apps_script');
const clasp = (a) => run('npx', ['-y', CLASP, ...a], { cwd: GAS_DIR });

async function stepAppsScript(env) {
  step('Apps Script: push, same deployment, folders + Sheet');
  if (SKIP.gas) return info('skipped (--skip-gas)');
  info(`files: ${readdirSync(GAS_DIR).filter((f) => /\.gs$|appsscript\.json$/.test(f)).join(', ')}`);
  if (CHECK_ONLY) return info('--check: nothing pushed');

  if (clasp(['push', '-f']).code !== 0) stop(`clasp push failed. Run once:  npx ${CLASP} login   and turn on https://script.google.com/home/usersettings (Apps Script API)`);
  ok('code pushed');
  if (clasp(['update-deployment', I.apps_script.deployment_id, '-d', `${I.app.name} ${VERSION}`]).code !== 0) {
    stop('clasp update-deployment failed: code is pushed but the web app URL still runs the old version. Check apps_script.deployment_id in config/ids.json');
  }
  ok('web app updated (same URL)');

  let h = await gas(I, null, { tries: 4 });
  if (!h.ok && process.stdin.isTTY) {
    // ครั้งแรก / เพิ่มสิทธิ์ใหม่: เจ้าของต้องกดอนุญาตสิทธิ์ของสคริปต์ 1 ครั้ง (Google บังคับ ทำแทนไม่ได้)
    warn(`web app did not answer (${(h.en || h.code || '').slice(0, 120)})`);
    warn('Usually the first time: Google needs the owner to allow the script once.');
    info(`The Apps Script editor opens: choose function SB_SETUP at the top > Run > Review permissions > ${I.google.account} > Allow`);
    const editor = `https://script.google.com/home/projects/${I.apps_script.script_id}/edit`;
    openUrl(editor); info(editor);
    await waitEnter('Press Enter after you clicked Allow and SB_SETUP finished...');
    h = await gas(I, null, { tries: 4 });
  }
  if (!h.ok) stop(`web app did not answer: ${h.en || h.code}. Open ${execUrl(I)} in a browser to see the error. First time? In the Apps Script editor run SB_SETUP once and click Allow`);
  if (h.data.ids_fingerprint !== idsFingerprint(I)) stop('Apps Script is running with different IDs than config/ids.json (fingerprint mismatch)');
  ok(`web app answers ${h.data.version}, IDs match`);
  if (!h.data.configured.supabase_key) stop('Script Property SUPABASE_SECRET_KEY is missing (Apps Script > Project Settings > Script Properties)');
  if (!h.data.configured.sys_key || !env.SYS_KEY) {
    warn('SYS_KEY not set on both sides: folders/Sheet setup skipped. Put config\\.env.secret SYS_KEY into Script Properties > SYS_KEY');
    done.push('apps_script(code only)');
    return;
  }
  const s = await gas(I, { action: 'sys_setup', key: env.SYS_KEY });
  if (!s.ok) stop(`sys_setup failed: ${s.th || s.code}  (wrong SYS_KEY?)`);
  for (const [k, v] of Object.entries(s.data.folders || {})) info(`folder ${k}: ${v}`);
  for (const [k, v] of Object.entries(s.data.tabs || {})) info(`tab ${k}: ${v}`);
  ok('Drive folders + Sheet tabs ready');

  // ซิงก์ตามเวลา (ทุก 10 นาที) อาจทำงานพร้อมกันอยู่ → รอแล้วลองใหม่ ไม่ต้องหยุดทั้ง PUSH
  let y = { ok: false };
  for (let i = 0; i < 4; i++) {
    y = await gas(I, { action: 'sys_sync', key: env.SYS_KEY }, { tries: 1 });
    if (y.ok || y.code !== 'E_BUSY') break;
    info('Sheet sync busy (the 10-minute timer is running): waiting 20 s...');
    await new Promise((r) => setTimeout(r, 20000));
  }
  if (!y.ok && y.code === 'E_BUSY') warn('Sheet sync still busy: the 10-minute timer is doing the same sync, continuing');
  else if (!y.ok) stop(`Sheet sync failed: ${y.th || y.code} (${y.code}). Details: Apps Script > Executions (newest doPost)`);
  const yd = (y.ok && y.data) || {};
  const sent = (yd.in || []).reduce((a, x) => a + (x.sent || 0), 0);
  const err = (yd.in || []).reduce((a, x) => a + (x.err || 0), 0);
  if (y.ok) ok(`Sheet → DB ${sent} row(s)${err ? `, ${err} with errors (see sync_note column)` : ''} · DB → Sheet ${yd.out?.logs?.rows ?? 0} log row(s)`);

  const rows = parseChangelog().map((e) => ({ no: e.no, at: e.at.slice(0, 16), kind: e.kind, area: e.area, title: e.title, body: e.body }));
  const c = await gas(I, { action: 'sys_changelog', key: env.SYS_KEY, rows });
  if (c.ok) info(`Sheet CHANGELOG +${c.data.added}`);
  done.push('apps_script', 'sheet', 'drive');
}

// ── 5 GitHub ─────────────────────────────────────────────────────────────────
async function stepGit() {
  step(`GitHub: ${I.github.work_branch}${LIVE ? ` + ${I.github.live_branch} (LIVE)` : ''}`);
  if (SKIP.git) return info('skipped (--skip-git)');
  if (!has('git')) stop('git is not installed (https://git-scm.com)');
  const url = `https://github.com/${I.github.repo}.git`;
  const W = I.github.work_branch;

  if (!existsSync(P('.git'))) {
    if (CHECK_ONLY) return info('--check: git not initialised yet (first PUSH will do it)');
    git('init');
    git('remote', 'add', 'origin', url);
    if (git('fetch', 'origin').code !== 0) stop(`cannot reach ${url} (login to GitHub on this PC first)`);
    // ต่อประวัติจาก v3 ถ้ามี ไม่งั้นต่อจาก main — ไม่แตะไฟล์ในโฟลเดอร์
    const base = git('rev-parse', '--verify', `origin/${W}`).code === 0 ? `origin/${W}` : `origin/${I.github.live_branch}`;
    git('symbolic-ref', 'HEAD', `refs/heads/${W}`);
    if (git('reset', base).code !== 0) stop(`git reset ${base} failed`);
    ok(`git ready on branch ${W} (history from ${base})`);
  } else {
    const remote = git('remote', 'get-url', 'origin');
    if (remote.code !== 0) git('remote', 'add', 'origin', url);
    else if (!remote.out.includes(I.github.repo)) stop(`origin is ${remote.out}, expected ${I.github.repo}`);
    const br = git('rev-parse', '--abbrev-ref', 'HEAD').out;
    if (br !== W) stop(`on branch "${br}", expected "${W}"`);
  }
  if (CHECK_ONLY) return info('--check: nothing committed');

  // GitHub Actions workflow: ต้นฉบับอยู่ ci/deploy.yml → คัดลอกไปที่ที่ GitHub อ่าน
  const wf = P('.github', 'workflows', 'deploy.yml');
  const src = readFileSync(P('ci', 'deploy.yml'), 'utf8');
  if (!existsSync(wf) || readFileSync(wf, 'utf8') !== src) {
    mkdirSync(P('.github', 'workflows'), { recursive: true });
    writeFileSync(wf, src);
    info('GitHub workflow updated from ci/deploy.yml');
  }

  git('add', '-A');
  const staged = git('diff', '--cached', '--name-only').out.split(/\r?\n/).filter(Boolean);
  const leak = staged.filter((f) => /(^|\/)\.env\.secret$|^_inbox\/|^_backups\/|\.(xlsx?|csv)$/i.test(f));
  if (leak.length) { git('reset', '-q'); stop(`refusing to commit private files: ${leak.join(', ')}`); }
  if (staged.length) {
    if (!MSG) { const last = parseChangelog().pop(); MSG = last ? `#${last.no} ${last.kind}: ${last.area}` : `update ${VERSION}`; }
    if (git('commit', '-q', '-m', `${MSG}\n\nversion ${VERSION}`).code !== 0) stop('git commit failed');
    ok(`committed ${staged.length} file(s): ${MSG}`);
  } else info('nothing new to commit');

  const gp = gitPush(['push', '-u', 'origin', W]);
  if (gp.code !== 0) stop(`git push ${W} failed: ${pushHint(gp.err)}`);
  ok(`pushed ${W}`);
  if (LIVE) {
    const lp = gitPush(['push', 'origin', `${W}:${I.github.live_branch}`]);
    if (lp.code !== 0) {
      stop(`push to ${I.github.live_branch} rejected (not a fast-forward). Nothing went live.`);
    }
    ok(`pushed ${W} → ${I.github.live_branch} (LIVE)`);
  }
  done.push('github');
}

/** git push: แสดงข้อความของ git และแปลสาเหตุที่พบบ่อยเป็นวิธีแก้ (ยังให้หน้าต่างล็อกอิน GitHub เด้งได้ตามปกติ) */
function gitPush(args) {
  const r = spawnSync('git', args, { cwd: ROOT, stdio: ['inherit', 'inherit', 'pipe'], encoding: 'utf8', windowsHide: false });
  const err = (r.stderr || '').trim();
  if (err) console.log(err.split(/\r?\n/).map((l) => '   git: ' + l).join('\n'));
  return { code: r.status ?? 1, err };
}
function pushHint(e) {
  if (/workflow.*scope|without `workflow` scope/i.test(e)) return 'your GitHub login cannot change workflow files. Fix: Windows "Credential Manager" > Windows Credentials > remove git:https://github.com > run PUSH.bat again and sign in through the browser window (it asks for workflow access)';
  if (/push protection|GH013|secret/i.test(e)) return 'GitHub blocked the push because it looks like it contains a secret. Send the git: lines above to Claude';
  if (/non-fast-forward|fetch first|rejected/i.test(e)) return `GitHub has newer commits on ${W}. Send the git: lines above to Claude (do not force-push)`;
  if (/Authentication failed|could not read Username|403|denied|not found/i.test(e)) return 'GitHub login on this PC has no write access to the repo. Sign in as the repo owner (Windows Credential Manager > remove git:https://github.com, then run again)';
  if (/Could not resolve host|timed out|unable to access/i.test(e)) return 'cannot reach github.com (network / proxy)';
  return 'see the git: lines above';
}

// ── 6 Cloudflare ─────────────────────────────────────────────────────────────
function siteUrl() {
  if (LIVE) return I.app.url;
  const u = new URL(I.app.url);
  return `${u.protocol}//${I.app.preview_alias}-${u.host}`;
}

async function stepCloudflare() {
  step(`Cloudflare: wait for ${LIVE ? 'live site' : 'preview'}`);
  if (SKIP.git || CHECK_ONLY) return info('skipped');
  const url = `${siteUrl()}/version.json`;
  info(`GitHub Actions builds and deploys. Watching ${url}`);
  const until = Date.now() + 6 * 60e3;
  while (Date.now() < until) {
    try {
      const r = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
      if (r.ok && (await r.json()).version === VERSION) { ok(`${siteUrl()} serves ${VERSION}`); done.push('cloudflare'); return; }
    } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 10000));
  }
  warn(`site did not show ${VERSION} within 6 minutes. Check GitHub > Actions. Everything else is done.`);
}

// ── main ─────────────────────────────────────────────────────────────────────
async function main() {
  setTotal(8);
  if (!CHECK_ONLY) ensureSecretFile();
  const env = loadEnv();

  step('Check: secrets, IDs, syntax, CHANGELOG');
  if (!CHECK_ONLY) { const m = buildMap(); info(`_ai/APP_MAP.txt refreshed (${m.tables} tables, ${m.functions} api functions)`); }
  const fails = runChecks({});
  if (fails.length) { for (const f of fails) bad(f); stop(`${fails.length} problem(s), nothing was pushed`); }

  step('Config from config/ids.json');
  VERSION = CHECK_ONLY ? A.version : `${A.version}+${new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 16).replace(/[-:T]/g, '')}`;
  if (CHECK_ONLY) { info('--check: config not regenerated'); } else {
    const g = await genConfig({ version: VERSION });
    ok(`version ${VERSION} · IDs fingerprint ${g.fingerprint}`);
  }

  await stepSupabase(env);
  await stepAppsScript(env);
  await stepGit();
  await stepCloudflare();

  step('Backup');
  if (CHECK_ONLY || SKIP.backup) info('skipped');
  else { await backupCode(I, env, VERSION); done.push('backup'); }

  step('Record');
  if (CHECK_ONLY) { info('--check: nothing recorded'); console.log('\nCheck finished. Nothing was changed.'); return; }
  const no = addEntry({ kind: 'deploy', area: LIVE ? 'live' : 'preview', by: 'PUSH.bat', files: '-',
    what: `ดันเวอร์ชัน ${VERSION} (${done.join(', ')})`, impact: LIVE ? 'เว็บจริง' : 'เว็บ preview',
    rollback: 'ROLLBACK.bat' });
  ok(`_ai/CHANGELOG.txt #${no}`);
  if (env.SYS_KEY && !SKIP.gas) {
    await gas(I, { action: 'sys_deploy_log', key: env.SYS_KEY,
      row: { version: VERSION, git: git('rev-parse', '--short', 'HEAD').out, result: 'OK', steps: done.join(', '), note: LIVE ? 'LIVE' : 'preview' } });
  }
  console.log(`\n Done. ${LIVE ? 'Live' : 'Preview'}: ${siteUrl()}/`);
}

main().catch(async (e) => {
  const msg = e instanceof Stop ? e.message : (e.stack || String(e));
  console.log(`\n   \x1b[31mSTOP\x1b[0m  ${msg}`);
  try {
    const env = loadEnv();
    if (!CHECK_ONLY && env.SYS_KEY && VERSION) {
      await gas(I, { action: 'sys_deploy_log', key: env.SYS_KEY,
        row: { version: VERSION, result: 'STOPPED', steps: done.join(', '), note: msg.slice(0, 300) } }, { tries: 1 });
    }
  } catch { /* ignore */ }
  process.exit(1);
});
