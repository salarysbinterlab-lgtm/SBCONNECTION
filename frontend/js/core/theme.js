// js/core/theme.js — ธีม สี ความหนาแน่น ขนาดตัวอักษร (ตั้งค่าในหน้า "ตั้งค่า")
export const ACCENTS = [
  { id: 'sb',     color: '#00c3b3', th: 'SB Interlab (ตามโลโก้)', en: 'SB Interlab (logo)' },
  { id: 'violet', color: '#6d3df5', th: 'ม่วง', en: 'Violet' },
  { id: 'blue',   color: '#2563eb', th: 'น้ำเงิน', en: 'Blue' },
  { id: 'pink',   color: '#db2777', th: 'ชมพู', en: 'Pink' },
  { id: 'orange', color: '#ea580c', th: 'ส้ม', en: 'Orange' },
  { id: 'green',  color: '#16a34a', th: 'เขียว', en: 'Green' },
  { id: 'slate',  color: '#334155', th: 'เทาเข้ม', en: 'Slate' },
];
export const DEFAULT_PREFS = { theme: 'light', accent: 'sb', density: 'comfortable', font: 'm', lang: 'th', motion: 'full' };

export function loadLocalPrefs() {
  try { return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem('sbc_prefs') || '{}') }; } catch { return { ...DEFAULT_PREFS }; }
}
export function saveLocalPrefs(p) { try { localStorage.setItem('sbc_prefs', JSON.stringify(p)); } catch {} }

export function applyTheme(p = loadLocalPrefs()) {
  const root = document.documentElement;
  const acc = ACCENTS.find((a) => a.id === p.accent)?.color || (/^#[0-9a-f]{6}$/i.test(p.accent || '') ? p.accent : ACCENTS[0].color);
  root.style.setProperty('--brand', acc);
  root.style.setProperty('--on-brand', readableOn(acc));
  const dark = p.theme === 'dark' || (p.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.density = p.density === 'compact' ? 'compact' : 'comfortable';
  root.style.fontSize = { s: '14px', m: '15px', l: '17px', xl: '19px' }[p.font] || '15px';
  // ลดการเคลื่อนไหว: ตั้งเองในแอป หรือเครื่องตั้งไว้ (prefers-reduced-motion) ก็ลดตาม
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
