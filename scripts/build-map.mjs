#!/usr/bin/env node
// scripts/build-map.mjs — สร้างส่วน AUTO ของ _ai/APP_MAP.txt จากโค้ดจริง (ไม่มีค่า ID / ค่าลับ)
// ส่วนที่คนเขียน (นอกเครื่องหมาย AUTO) ไม่ถูกแตะ
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { P, ROOT, ids } from './lib.mjs';

const START = '### AUTO START (scripts/build-map.mjs — อย่าแก้ส่วนนี้ด้วยมือ)';
const END = '### AUTO END';
const SKIP = new Set(['.git', 'node_modules', '_backups', '.wrangler', '_done']);

function tree(dir, depth = 0, out = []) {
  const items = readdirSync(dir).filter((n) => !SKIP.has(n) && n !== '.env.secret').sort();
  for (const n of items) {
    const full = join(dir, n);
    const isDir = statSync(full).isDirectory();
    if (isDir && n === 'img') {
      const count = readdirSync(full, { recursive: true }).filter((f) => /\.\w+$/.test(String(f))).length;
      out.push(`${'  '.repeat(depth)}${n}/  (${count} รูป)`);
      continue;
    }
    out.push(`${'  '.repeat(depth)}${n}${isDir ? '/' : ''}`);
    if (isDir && depth < 3) tree(full, depth + 1, out);
  }
  return out;
}

export function buildMap() {
  const mig = P('backend', 'supabase', 'migrations');
  const fns = [];
  for (const f of readdirSync(mig).filter((x) => x.endsWith('.sql')).sort()) {
    const sql = readFileSync(join(mig, f), 'utf8');
    for (const m of sql.matchAll(/create or replace function api\.(\w+)\(([\s\S]*?)\)\s*returns/gi)) {
      const params = m[2].replace(/\s+/g, ' ').replace(/ default [^,]+/gi, '?').replace(/\b(text|bigint|int|integer|boolean|jsonb|uuid|date)\b/g, '').replace(/\s+/g, ' ').trim();
      fns.push(`  api.${m[1]}(${params})  [${f.slice(0, 3)}]`);
    }
  }
  const tables = [];
  for (const f of readdirSync(mig).filter((x) => x.endsWith('.sql')).sort())
    for (const m of readFileSync(join(mig, f), 'utf8').matchAll(/create table if not exists sbc\.(\w+)/g)) tables.push(m[1]);

  const gasDir = P('backend', 'apps_script');
  const gs = readdirSync(gasDir).filter((f) => f.endsWith('.gs')).sort().map((f) => {
    const names = [...readFileSync(join(gasDir, f), 'utf8').matchAll(/^function (\w+)/gm)].map((m) => m[1]);
    return `  ${f}: ${names.join(', ')}`;
  });
  const sheetSrc = readFileSync(join(gasDir, '50_Sheet.gs'), 'utf8');
  const tabs = [...sheetSrc.matchAll(/^\s{2}([A-Z_]+):\s*[{[]/gm)].map((m) => m[1]);

  const I = ids();
  const keys = (o, p = '') => Object.entries(o).filter(([k]) => !k.startsWith('_'))
    .flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]));

  const pages = (d) => existsSync(P('frontend', d)) ? readdirSync(P('frontend', d)).filter((f) => f.endsWith('.html')) : [];
  const body = [
    START,
    `อัปเดต: ${new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')}`,
    '',
    '[ID ที่ระบบใช้ — ค่าจริงอยู่ใน config/ids.json เท่านั้น]',
    ...keys(I).map((k) => '  ' + k),
    '',
    `[ตารางฐานข้อมูล sbc — ${tables.length} ตาราง]`,
    '  ' + tables.join(', '),
    '',
    `[ฟังก์ชันที่เรียกได้ api.* — ${fns.length} ตัว]  (sys_* = Apps Script / PUSH เท่านั้น)`,
    ...fns,
    '',
    '[Apps Script]',
    ...gs,
    '',
    '[แท็บ Google Sheet]',
    '  ' + tabs.join(', ') + ', LOG_YYYY_MM',
    '',
    '[หน้าเว็บ]',
    '  frontend/: ' + (pages('.').join(', ') || '-'),
    '  pages/: ' + (pages('pages').join(', ') || '(ยังไม่ทำ)'),
    '  admin/: ' + (pages('admin').join(', ') || '(ยังไม่ทำ)'),
    '',
    '[โครงไฟล์]',
    ...tree(ROOT).map((l) => '  ' + l),
    END,
  ].join('\n');

  const file = P('_ai', 'APP_MAP.txt');
  const cur = existsSync(file) ? readFileSync(file, 'utf8') : `${START}\n${END}\n`;
  const i = cur.indexOf(START), j = cur.indexOf(END);
  const next = i >= 0 && j > i ? cur.slice(0, i) + body + cur.slice(j + END.length) : cur + '\n' + body + '\n';
  if (next !== cur) writeFileSync(file, next);
  return { functions: fns.length, tables: tables.length };
}

if (process.argv[1]?.endsWith('build-map.mjs')) console.log(buildMap());
