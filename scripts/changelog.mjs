#!/usr/bin/env node
// scripts/changelog.mjs — อ่าน/เพิ่มรายการใน _ai/CHANGELOG.txt (ต่อท้ายอย่างเดียว)
//   node scripts/changelog.mjs add      ถามทีละช่องแล้วต่อท้าย (LOG_CHANGE.bat)
//   node scripts/changelog.mjs list     แสดง 10 รายการล่าสุด
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { P, stamp } from './lib.mjs';

export const FILE = P('_ai', 'CHANGELOG.txt');
export const KINDS = ['เพิ่ม', 'ลบ', 'แก้', 'เปลี่ยน', 'ย้าย', 'ฐานข้อมูล', 'ตั้งค่า', 'ID', 'deploy', 'ซิงก์'];
const HEAD = /^=== #(\d{4,}) \| (\d{4}-\d{2}-\d{2} \d{2}:\d{2}) \| ([^|]+?) \| ([^=]+?) ===\s*$/;

export function parseChangelog() {
  if (!existsSync(FILE)) return [];
  const out = [];
  let cur = null;
  for (const line of readFileSync(FILE, 'utf8').split(/\r?\n/)) {
    const m = line.match(HEAD);
    if (m) {
      if (cur) out.push(cur);
      cur = { no: Number(m[1]), at: m[2] + ':00+07:00', kind: m[3].trim(), area: m[4].trim(), title: '', body: '' };
      continue;
    }
    if (!cur) continue;
    cur.body += line + '\n';
    const t = line.match(/^อะไร\s*:\s*(.+)$/);
    if (t && !cur.title) cur.title = t[1].trim();
  }
  if (cur) out.push(cur);
  for (const e of out) { e.body = e.body.trim(); if (!e.title) e.title = e.body.split('\n')[0] || e.kind; }
  return out;
}

export const nextNo = () => parseChangelog().reduce((m, e) => Math.max(m, e.no), 0) + 1;

export function addEntry({ kind, area, by = 'ผู้ใช้', files = '-', what, why = '-', impact = '-', rollback = '-' }) {
  const no = String(nextNo()).padStart(4, '0');
  const text = `\n=== #${no} | ${stamp()} | ${kind} | ${area} ===\n` +
    `โดย     : ${by}\nไฟล์    : ${files}\nอะไร    : ${what}\nทำไม    : ${why}\nกระทบ   : ${impact}\nย้อนกลับ : ${rollback}\n`;
  appendFileSync(FILE, text);
  return Number(no);
}

async function cli() {
  const cmd = process.argv[2] || 'list';
  if (cmd === 'list') {
    for (const e of parseChangelog().slice(-10)) console.log(`#${e.no} ${e.at.slice(0, 16)} [${e.kind}] ${e.area}: ${e.title}`);
    return;
  }
  if (cmd === 'add') {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    console.log('Kinds: ' + KINDS.join(' / '));
    const kind = (await rl.question('kind (ประเภท): ')).trim() || 'แก้';
    const area = (await rl.question('area (frontend/backend/sheet/drive/config/...): ')).trim() || '-';
    const what = (await rl.question('what (อะไร): ')).trim();
    if (!what) { rl.close(); console.log('cancelled'); return; }
    const files = (await rl.question('files (ไฟล์, คั่นด้วย ,): ')).trim() || '-';
    const why = (await rl.question('why (ทำไม): ')).trim() || '-';
    const rollback = (await rl.question('rollback (ย้อนกลับยังไง): ')).trim() || '-';
    rl.close();
    console.log('added #' + addEntry({ kind, area, what, files, why, rollback, by: 'ผู้ใช้ (LOG_CHANGE.bat)' }));
  }
}

if (process.argv[1]?.endsWith('changelog.mjs')) cli().catch((e) => { console.error(e); process.exit(1); });
