#!/usr/bin/env node
// scripts/backup.mjs — สำรอง (BACKUP.bat / ขั้น 7 ของ PUSH)
//   โค้ด  : zip (ไม่รวมค่าลับ / _inbox / รูปใน frontend/img ที่อยู่บน Drive แล้ว)
//           → _backups\  + Drive โฟลเดอร์ backup (ผ่าน Apps Script) + server (ถ้าตั้ง SERVER_BACKUP_DIR)
//   ฐาน   : JSON ทุกตาราง sbc + public → _backups\db_*  + server เท่านั้น
//           (มีข้อมูลพนักงาน → ไม่ขึ้น Drive / GitHub)
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, cpSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { P, ROOT, run, ids, loadEnv, supabase, gas, ok, warn, info, IS_WIN } from './lib.mjs';

const OUT = P('_backups');
const tag = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 16).replace(/[-:T]/g, '');

function keepLast(prefix, n) {
  if (!existsSync(OUT)) return;
  const items = readdirSync(OUT).filter((f) => f.startsWith(prefix)).sort();
  for (const f of items.slice(0, Math.max(0, items.length - n))) rmSync(join(OUT, f), { recursive: true, force: true });
}

function toServer(env, src) {
  const dir = env.SERVER_BACKUP_DIR;
  if (!dir) return;
  try {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const name = src.split(/[\\/]/).pop();
    cpSync(src, join(dir, name), { recursive: true });
    ok(`server copy: ${join(dir, name)}`);
  } catch (e) { warn(`server backup skipped (${e.code || e.message}) — usually: not on the office network`); }
}

export async function backupDb(sb, why = 'manual') {
  const dir = join(OUT, `db_${tag()}_${why}`);
  mkdirSync(dir, { recursive: true });
  const tables = await sb.sql(`select table_schema s, table_name t from information_schema.tables
                               where table_schema in ('sbc','public') and table_type = 'BASE TABLE' order by 1, 2`);
  let rows = 0;
  for (const { s, t } of tables) {
    const r = await sb.sql(`select coalesce(json_agg(x), '[]'::json) as data from "${s}"."${t.replace(/"/g, '""')}" x`, { allowError: true });
    if (r.error) { warn(`skip ${s}.${t}`); continue; }
    const data = r[0]?.data ?? [];
    rows += data.length;
    writeFileSync(join(dir, `${s}.${t}.json`), JSON.stringify(data));
  }
  const fns = await sb.sql(`select p.oid::regprocedure::text sig, pg_get_functiondef(p.oid) def from pg_proc p
                            where p.pronamespace in ('api'::regnamespace, 'sbc'::regnamespace) and p.prokind = 'f' order by 1`, { allowError: true });
  if (Array.isArray(fns)) writeFileSync(join(dir, '_functions.sql'), fns.map((f) => `-- ${f.sig}\n${f.def};\n`).join('\n'));
  ok(`database backup: ${tables.length} tables, ${rows} rows → _backups\\${dir.split(/[\\/]/).pop()} (local only)`);
  keepLast('db_', 30);
  return dir;
}

export async function backupCode(I, env, version = 'manual') {
  mkdirSync(OUT, { recursive: true });
  const name = `code_${tag()}_${String(version).replace(/[^\w.-]/g, '_')}.zip`;
  const zip = join(OUT, name);
  const ex = ['./.git', './node_modules', './_backups', './_inbox', './frontend/img', './config/.env.secret', './.wrangler'];
  // Windows 10+ มี tar (bsdtar) ทำ zip ได้ด้วย -a
  const r = run('tar', ['-a', '-c', '-f', zip, ...ex.flatMap((e) => ['--exclude', e]), '.'], { capture: true });
  if (r.code !== 0 || !existsSync(zip)) {
    const z = IS_WIN ? r : run('zip', ['-qr', zip, '.', ...ex.flatMap((e) => ['-x', `${e.slice(2)}/*`, '-x', e.slice(2)])], { capture: true });
    if (!existsSync(zip)) return warn(`zip failed: ${(r.err || z.err || '').slice(0, 200)}`);
  }
  const bytes = statSync(zip).size;
  ok(`code zip ${(bytes / 1024).toFixed(0)} KB → _backups\\${name}`);
  keepLast('code_', 20);

  if (env.SYS_KEY && bytes < 30 * 1024 * 1024) {
    const res = await gas(I, { action: 'sys_backup', key: env.SYS_KEY, name, base64: readFileSync(zip).toString('base64') }, { tries: 1 });
    if (res.ok) ok(`Drive backup folder: ${name}`); else warn(`Drive backup skipped: ${res.th || res.code}`);
  } else if (!env.SYS_KEY) warn('Drive backup skipped: SYS_KEY not set');
  toServer(env, zip);
}

async function cli() {
  const I = ids();
  const env = loadEnv();
  console.log('Backup: code + database');
  await backupCode(I, env, 'manual');
  if (env.SUPABASE_ACCESS_TOKEN) {
    const dir = await backupDb(supabase(I, env), 'manual');
    toServer(env, dir);
    // dump แบบเต็ม (กู้ได้ทั้งฐาน) ถ้ามี pg_dump + รหัสฐาน
    if (env.SUPABASE_DB_PASSWORD && run(IS_WIN ? 'where' : 'which', ['pg_dump'], { capture: true }).code === 0) {
      const file = join(OUT, `pgdump_${tag()}.dump`);
      const d = run('pg_dump', ['-Fc', '-f', file, '-h', `db.${I.supabase.project_ref}.supabase.co`, '-U', 'postgres', '-d', 'postgres', '--schema=sbc', '--schema=public'],
        { env: { PGPASSWORD: env.SUPABASE_DB_PASSWORD, PGSSLMODE: 'require' }, capture: true });
      if (d.code === 0) { ok(`pg_dump → _backups\\${file.split(/[\\/]/).pop()}`); toServer(env, file); keepLast('pgdump_', 10); }
      else warn(`pg_dump failed: ${d.err.slice(0, 200)}`);
    } else info('pg_dump not used (needs SUPABASE_DB_PASSWORD + PostgreSQL client tools)');
  } else warn('database backup skipped: SUPABASE_ACCESS_TOKEN empty');
}

if (process.argv[1]?.endsWith('backup.mjs')) cli().catch((e) => { console.error(e.message || e); process.exit(1); });
