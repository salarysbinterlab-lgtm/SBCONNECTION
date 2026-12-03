// js/core/router.js — เส้นทางแบบ #/หน้า/พารามิเตอร์ (ไม่ต้องตั้งค่าเซิร์ฟเวอร์)
const routes = new Map();
let current = null;     // { name, cleanup }
let onAfter = null;

export const route = (name, loader) => routes.set(name, loader);
export const go = (path) => { if (location.hash !== '#/' + path) location.hash = '#/' + path; else render(); };
export const parse = () => {
  const [name = 'home', ...rest] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  return { name: name || 'home', params: rest };
};
export const afterRender = (fn) => { onAfter = fn; };

export async function render(target = document.getElementById('view')) {
  const { name, params } = parse();
  const loader = routes.get(name) || routes.get('home');
  try { current?.cleanup?.(); } catch {}
  current = { name };
  // กล่องใหม่ทุกครั้ง: listener ของหน้าก่อนหายไปด้วย ไม่สะสม
  if (target) { const fresh = target.cloneNode(false); target.replaceWith(fresh); target = fresh; }
  target.scrollTop = 0;
  window.scrollTo(0, 0);
  target.innerHTML = '<div class="view-loading"><div class="spinner"></div></div>';
  try {
    const mod = await loader();
    if (current.name !== name) return;      // ผู้ใช้กดไปหน้าอื่นแล้ว
    const cleanup = await mod.default(target, ...params);
    current.cleanup = cleanup;
  } catch (e) {
    console.error(e);
    target.innerHTML = `<div class="card pad"><h3>เปิดหน้านี้ไม่ได้ / Cannot open this page</h3><p class="muted">${String(e.message || e).replace(/[<>&]/g, '')}</p></div>`;
  }
  onAfter?.(name);
}

let started = false;
export function startRouter() {
  if (!started) { started = true; window.addEventListener('hashchange', () => render()); }
  render();
}
