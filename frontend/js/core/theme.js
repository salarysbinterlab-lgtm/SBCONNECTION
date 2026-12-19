// js/core/theme.js — ธีม เฉดสี 2 สี (Dual-Tone Custom) สไตล์ 3D Glass ความหนาแน่น ขนาดตัวอักษร
export const ACCENTS = [
  { id: 'sb',     color: '#00c3b3', color2: '#0ea5e9', th: 'SB Mint-Cyan (ตามโลโก้)', en: 'SB Mint-Cyan (logo)' },
  { id: 'violet', color: '#6d3df5', color2: '#ec4899', th: 'ม่วงไซเบอร์', en: 'Cyber Violet' },
  { id: 'blue',   color: '#2563eb', color2: '#06b6d4', th: 'น้ำเงินโอเชียน', en: 'Ocean Blue' },
  { id: 'pink',   color: '#db2777', color2: '#a855f7', th: 'ชมพูเบอร์รี', en: 'Sakura Berry' },
  { id: 'orange', color: '#ea580c', color2: '#f59e0b', th: 'ส้มซันเซ็ต', en: 'Sunset Gold' },
  { id: 'green',  color: '#10b981', color2: '#0d9488', th: 'เขียวมรกต', en: 'Emerald' },
  { id: 'slate',  color: '#334155', color2: '#0ea5e9', th: 'เทาออบซิเดียน', en: 'Obsidian' },
];
export const DEFAULT_PREFS = { theme: 'light', accent: 'sb', accent2: '', surface: 'glass', density: 'comfortable', font: 'm', lang: 'th', motion: 'full' };

export function loadLocalPrefs() {
  try { return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem('sbc_prefs') || '{}') }; } catch { return { ...DEFAULT_PREFS }; }
}
export function saveLocalPrefs(p) { try { localStorage.setItem('sbc_prefs', JSON.stringify(p)); } catch {} }

export function resolvedColors(p = loadLocalPrefs()) {
  const hit = ACCENTS.find((a) => a.id === p.accent);
  const c1 = hit?.color || (/^#[0-9a-f]{6}$/i.test(p.accent || '') ? p.accent : ACCENTS[0].color);
  const c2 = (/^#[0-9a-f]{6}$/i.test(p.accent2 || '') ? p.accent2 : '') || hit?.color2 || ACCENTS[0].color2;
  return [c1, c2];
}

export function applyTheme(p = loadLocalPrefs()) {
  const root = document.documentElement;
  const [c1, c2] = resolvedColors(p);
  root.style.setProperty('--brand', c1);
  root.style.setProperty('--brand2', c2);
  root.style.setProperty('--on-brand', readableOn(c1));
  const dark = p.theme === 'dark' || (p.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.surface = p.surface === 'clean' ? 'clean' : 'glass';
  root.dataset.density = p.density === 'compact' ? 'compact' : 'comfortable';
  root.style.fontSize = { s: '14px', m: '15px', l: '17px', xl: '19px' }[p.font] || '15px';
  root.dataset.motion = p.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduce' : 'full';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#070a0e' : '#ffffff');
}

/** สีตัวอักษรบนพื้นสีที่เลือก: สีอ่อน → กรมท่า (สีโลโก้) · สีเข้ม → ขาว */
function readableOn(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const Lum = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return Lum > 0.3 ? '#111821' : '#ffffff';
}
