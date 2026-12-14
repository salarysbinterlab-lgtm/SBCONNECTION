// js/core/gift.js — กล่องของขวัญ (#0098 · เฟส 1): เหรียญใหม่ + ของรางวัลที่อนุมัติ → แตะกล่องเพื่อเปิด
// กล่อง 3 มิติ CSS ล้วน · การ์ดย่อส่วนนอนในกล่อง (หันเข้ากล้อง) → ฝาเปิด แสงลอด → การ์ดลอยขึ้นเต็มขนาด + เศษกระดาษ
import { rpc } from './api.js';
import { L, esc, icon, num } from './ui.js';
import { medalSvg, medalName, tierName } from './medal.js';

const reduce = () => document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;

function cardInner(g) {
  if (g.kind === 'medal') {
    const m = g.medal;
    return `<p class="gf-kick">${L('เหรียญใหม่ของคุณ', 'Your new medal')}</p>
      <div class="gf-art">${medalSvg(m, 120)}</div>
      <h3>${esc(medalName(m))}</h3><p class="muted">${esc(tierName(m.tier))}${m.points ? ` · +${num(m.points)} ${L('แต้ม', 'pts')}` : ''}</p>`;
  }
  const r = g.reward;
  return `<p class="gf-kick">${g.status === 'delivered' ? L('ของรางวัลส่งมอบแล้ว', 'Reward delivered') : L('ของรางวัลได้รับอนุมัติ', 'Reward approved')}</p>
    <div class="gf-art">${r.image ? `<img src="${esc(r.image)}" alt="" loading="lazy">` : icon('gift', 72)}</div>
    <h3>${esc(L(r.name, r.name_en || r.name))}</h3><p class="muted">${num(r.cost)} ${L('แต้ม', 'pts')}</p>`;
}

/** เปิดกล่องทีละชิ้นต่อกันจนหมดรายการ · onDone() เมื่อปิด */
export function openGifts(list, onDone) {
  let i = 0;
  const ov = document.createElement('div');
  ov.className = 'gf-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
  document.body.appendChild(ov);
  const close = () => { ov.classList.add('out'); setTimeout(() => ov.remove(), 250); document.removeEventListener('keydown', onKey); onDone?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);

  const draw = () => {
    const g = list[i];
    ov.innerHTML = `<button class="gf-x" aria-label="${L('ปิด', 'Close')}">${icon('x', 20)}</button>
      <div class="gf-stage">
        <div class="gf-scene">
          <div class="gf-box">
            <div class="gf-glow"></div>
            <div class="gf-mini"><div class="gf-card">${cardInner(g)}</div></div>
            <div class="gf-side gf-front"><span class="gf-ribbon-v"></span></div><div class="gf-side gf-back"></div>
            <div class="gf-side gf-left"></div><div class="gf-side gf-right"><span class="gf-ribbon-v"></span></div>
            <div class="gf-lid"><span class="gf-ribbon-h"></span><span class="gf-bow"></span></div>
          </div>
        </div>
        <p class="gf-hint">${L('แตะกล่องเพื่อเปิด', 'Tap the box to open')} ${list.length > 1 ? `<small>(${i + 1}/${list.length})</small>` : ''}</p>
        <div class="gf-acts"></div>
      </div>`;
    ov.querySelector('.gf-x').onclick = close;
    const box = ov.querySelector('.gf-box');
    let opened = false;
    const open = async () => {
      if (opened) return; opened = true;
      ov.classList.add('opening');
      rpc('gift_open', { p_kind: g.kind, p_id: g.id }).catch(() => {});
      if (!reduce()) setTimeout(() => import('./fx.js').then((f) => { const b = box.getBoundingClientRect(); f.confetti({ count: 90, x: b.left + b.width / 2, y: b.top }); }).catch(() => {}), 450);
      setTimeout(() => {
        ov.classList.add('risen');
        ov.querySelector('.gf-hint').textContent = '';
        const more = i < list.length - 1;
        ov.querySelector('.gf-acts').innerHTML = `${g.kind === 'medal' ? `<a class="btn" href="#/medals">${L('ดูเหรียญของฉัน', 'My medals')}</a>` : `<a class="btn" href="#/rewards/mine">${L('ของรางวัลของฉัน', 'My rewards')}</a>`}
          <button class="btn primary" data-next>${more ? L(`เปิดชิ้นถัดไป (${list.length - i - 1})`, `Next gift (${list.length - i - 1})`) : L('เยี่ยมเลย!', 'Awesome!')}</button>`;
        ov.querySelector('[data-next]').onclick = () => { if (more) { i++; ov.classList.remove('opening', 'risen'); draw(); } else close(); };
        ov.querySelectorAll('.gf-acts a').forEach((a) => a.addEventListener('click', close));
      }, reduce() ? 50 : 900);
    };
    box.onclick = open;
    box.tabIndex = 0; box.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
    box.focus({ preventScroll: true });
  };
  draw();
}

/** แถบ "มีของขวัญรอเปิด" บนหน้าแรก */
export async function mountGifts(el) {
  const r = await rpc('gifts');
  if (!el.isConnected || !r.ok) return;
  const items = r.data.items;
  if (!items.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<button class="card gf-strip" type="button">
    <span class="gf-strip-box" aria-hidden="true">🎁</span>
    <span class="grow"><b>${L(`มีของขวัญรอเปิด ${items.length} ชิ้น`, `${items.length} gift${items.length > 1 ? 's' : ''} waiting`)}</b>
      <small class="muted">${L('เหรียญใหม่และของรางวัลของคุณ · แตะเพื่อเปิด', 'Your new medals and rewards · tap to open')}</small></span>
    <span class="tag accent">${L('เปิดเลย', 'Open')}</span></button>`;
  el.querySelector('.gf-strip').onclick = () => openGifts(items, () => mountGifts(el));
}
