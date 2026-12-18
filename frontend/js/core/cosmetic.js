// js/core/cosmetic.js — แสดงผลของแต่งจาก SB Season Pass (ฉายาใต้ชื่อ, ชื่อสีไล่เฉด, กรอบโปรไฟล์ลิมิเต็ด)
import { rpc } from './api.js';
import { L, esc } from './ui.js';

let itemMeta = {}, userCos = {};

export async function loadCosmetics(empIds = []) {
  const clean = [...new Set(empIds.filter(Boolean))];
  if (!clean.length) return;
  const r = await rpc('cosmetic_map', { p_emps: clean });
  if (!r.ok) return;
  itemMeta = { ...itemMeta, ...(r.data.items || {}) };
  userCos = { ...userCos, ...(r.data.users || {}) };
}

export function cosOf(empId) {
  const u = userCos[empId];
  if (!u) return { title: null, name_fx: null, frame: null };
  return {
    title: u.title ? itemMeta[u.title] || null : null,
    name_fx: u.name_fx ? itemMeta[u.name_fx] || null : null,
    frame: u.frame ? itemMeta[u.frame] || null : null,
  };
}

export function styledName(empId, nameText) {
  const c = cosOf(empId);
  const cls = c.name_fx?.style ? ` class="${esc(c.name_fx.style)}"` : '';
  return `<span${cls}>${esc(nameText)}</span>`;
}

export function titleBadge(empId) {
  const t = cosOf(empId).title;
  if (!t) return '';
  return `<span class="cos-title ${esc(t.style || '')}">${esc(t.icon || '')} ${esc(L(t.label_th, t.label_en || t.label_th))}</span>`;
}

export function frameClass(empId) {
  return cosOf(empId).frame?.style || '';
}
