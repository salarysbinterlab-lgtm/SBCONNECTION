// js/privacy.js — สลับภาษาในหน้านโยบายความเป็นส่วนตัว (#0109) · CSP ห้ามสคริปต์ในหน้า จึงแยกไฟล์
(() => {
  const set = (en) => {
    document.body.classList.toggle('en', en);
    document.documentElement.lang = en ? 'en' : 'th';
    document.getElementById('lth').classList.toggle('on', !en);
    document.getElementById('len').classList.toggle('on', en);
  };
  let pref = '';
  try { pref = localStorage.getItem('sbc_lang') || ''; } catch { /* storage ปิดอยู่ */ }
  set(location.hash === '#en' || (location.hash !== '#th' && pref === 'en'));
  addEventListener('hashchange', () => set(location.hash === '#en'));
})();
