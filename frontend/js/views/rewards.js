// js/views/rewards.js — ของรางวัล: แต้มคงเหลือ · แลก (ยืนยัน + กันกดซ้ำ) · ประวัติการแลกของฉัน
import { rpc, requestId } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { L, esc, icon, num, date, pick, report, empty, confirmBox, getLayout, layoutToggle, wireLayout, $, $$ } from '../core/ui.js';

const STATUS = () => ({ pending: [L('รอดำเนินการ', 'Pending'), 'warn'], approved: [L('อนุมัติแล้ว', 'Approved'), 'accent'],
  delivered: [L('ได้รับแล้ว', 'Delivered'), 'ok'], rejected: [L('ไม่อนุมัติ (คืนแต้ม)', 'Rejected (refunded)'), 'bad'], cancelled: [L('ยกเลิก (คืนแต้ม)', 'Cancelled (refunded)'), 'bad'] });

export default async function rewards(view, sub) {
  let tab = ['mine', 'wish'].includes(sub) ? sub : 'shop';
  view.innerHTML = `<div class="page gc3d-page" style="max-width:1080px">
    <section class="gc3d-hero p3d-hero p3d-rewards">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in">
        <div class="gc3d-hero-top">
          <span class="sp-live-pill"><i class="sp-live-dot"></i> 🎁 SB REWARDS BOUTIQUE 3D</span>
          <div class="gc3d-bal" id="bal">🪙 <b>…</b></div>
        </div>
        <h2 class="gc3d-title">${L('แลกของรางวัล SB CARE', 'SB CARE Rewards Shop')}</h2>
        <p class="gc3d-sub" style="margin-bottom:14px">${L('นำแต้มสะสมจากการเช็กอิน ภารกิจ อ่านข่าว และเล่นเกม มาแลกของรางวัลสุดพิเศษได้เลย', 'Redeem your points from check-ins, missions, news & games for exclusive rewards')}</p>
        <div class="row wrap" style="gap:10px;align-items:center">
          <a class="btn3d sm gold" href="#/season">✨ ${L('SB Season Pass', 'SB Season Pass')}</a>
          <a class="btn3d sm glass" href="#/history">📜 ${L('ประวัติแต้ม', 'Point history')}</a>
          ${layoutToggle('rewards', 'grid')}
        </div>
      </div>
    </section>
    <div class="tabs" id="tabs"><button data-t="shop">🛍️ ${L('แลกของรางวัล', 'Reward shop')}</button><button data-t="wish">❤️ ${L('อยากได้', 'Wishlist')}</button><button data-t="mine">📦 ${L('การแลกของฉัน', 'My redemptions')}</button></div>
    <div id="body"></div></div>`;
  wireLayout(view, 'rewards', '.grid-cards', 'grid');
  let items = [], bal = 0;
  const paintTabs = () => $$('#tabs button', view).forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
  const shop = async () => {
    $('#body', view).innerHTML = `<div class="grid-cards"><div class="skel" style="height:260px"></div></div>`;
    const r = await rpc('reward_list');
    if (!report(r)) return;
    items = r.data.items; bal = r.data.balance; S.balance = bal;
    $('#bal', view).innerHTML = `🪙 <b>${num(bal)}</b> <small>${L('แต้ม', 'pts')}</small>`;
    const list = tab === 'wish' ? items.filter((w) => w.wished) : items;
    $('#body', view).innerHTML = (tab === 'wish' ? `<p class="muted small" style="margin:0 2px 12px">${L('กด ♥ ที่ของรางวัลเพื่อเก็บไว้ที่นี่ — เมื่อแต้มพอ ระบบจะแจ้งเตือนให้', 'Tap ♥ on a reward to keep it here — we\'ll notify you when you have enough points')}</p>` : '')
      + (list.length ? `<div class="grid-cards mode-${getLayout('rewards', 'grid')}">${list.map((w) => {
      const short = w.cost > bal, out = w.stock <= 0;
      const badges = [out && [L('หมด', 'Out'), 'out'], !out && w.low && [L(`เหลือ ${w.stock}`, `${w.stock} left`), 'low'], w.popular && [L('ยอดนิยม', 'Popular'), 'hot'], w.is_new && [L('ใหม่', 'New'), '']].filter(Boolean);
      return `<div class="card tile rw3d-tile"><div class="pic">${w.image ? `<img src="${esc(w.image)}" alt="" loading="lazy">` : icon('gift', 48)}
          ${badges.length ? `<span class="rw-badges">${badges.map(([t, c]) => `<span class="rw-badge ${c}">${esc(t)}</span>`).join('')}</span>` : ''}
          <button class="rw-wish ${w.wished ? 'on' : ''}" data-wish="${w.id}" aria-pressed="${w.wished}" title="${L('อยากได้', 'Wishlist')}" aria-label="${L('อยากได้', 'Wishlist')}">${icon('heart', 18)}</button></div>
        <div class="body"><h4>${esc(pick(w, 'name'))}</h4><p class="muted small" style="margin:0">${esc(String(pick(w, 'detail') || '').slice(0, 120))}</p>
          <div class="row"><span class="pts">${num(w.cost)} ${L('แต้ม', 'pts')}</span><span class="grow"></span><span class="muted small">${L('เหลือ', 'Left')} ${num(w.stock)}${w.redeemed_30 ? ` · ${L(`แลกไป ${num(w.redeemed_30)} ใน 30 วัน`, `${num(w.redeemed_30)} redeemed in 30d`)}` : ''}</span></div>
          ${short && !out ? `<div class="progress"><i style="width:${Math.min(100, Math.round((100 * bal) / w.cost))}%"></i></div><small class="muted">${L(`ขาดอีก ${num(w.cost - bal)} แต้ม`, `${num(w.cost - bal)} pts to go`)}</small>` : ''}</div>
        <div class="foot"><button class="btn3d sm ${short || out ? 'glass' : 'primary'}" style="width:100%" data-rw="${w.id}" ${short || out ? 'disabled' : ''}>
          ${out ? L('หมดแล้ว', 'Out of stock') : short ? L('แต้มไม่พอ', 'Not enough points') : '🎁 ' + L('แลกเลย', 'Redeem')}</button></div></div>`;
    }).join('')}</div>` : `<div class="card">${tab === 'wish' ? empty(L('ยังไม่ได้กดอยากได้ชิ้นไหน', 'Your wishlist is empty'), 'heart') : empty(L('ยังไม่มีของรางวัล', 'No rewards yet'), 'gift')}</div>`);
  };
  const mine = async () => {
    $('#body', view).innerHTML = `<div class="card pad"><div class="skel"></div></div>`;
    const [r, b] = await Promise.all([rpc('my_redemptions'), rpc('reward_list')]);
    if (b.ok) $('#bal', view).innerHTML = `🪙 <b>${num(b.data.balance)}</b> <small>${L('แต้ม', 'pts')}</small>`;
    if (!report(r)) return;
    const st = STATUS();
    $('#body', view).innerHTML = `<div class="card pad">${r.data.items.length ? r.data.items.map((d) => `<div class="list-item">
        <span class="av" style="--s:46px;border-radius:12px;background:var(--brand-50);color:var(--brand-text)">${d.image ? `<img src="${esc(d.image)}" alt="" style="border-radius:12px">` : icon('gift', 22)}</span>
        <div class="grow"><b>${esc(pick(d, 'reward'))}</b><br><small class="muted">${date(d.created_at, true)} · ${num(d.cost)} ${L('แต้ม', 'pts')}${d.note ? ' · ' + esc(d.note) : ''}</small></div>
        <span class="tag ${st[d.status]?.[1] || ''}">${st[d.status]?.[0] || esc(d.status)}</span></div>`).join('')
      : empty(L('ยังไม่เคยแลก', 'No redemptions yet'), 'gift')}</div>`;
  };
  const show = () => { paintTabs(); return tab === 'mine' ? mine() : shop(); };
  view.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; return show(); }
    const h = e.target.closest('[data-wish]');
    if (h) {
      h.disabled = true;
      const r = await rpc('wishlist_toggle', { p_reward_id: Number(h.dataset.wish) });
      h.disabled = false;
      if (!report(r)) return;
      const w = items.find((x) => x.id === Number(h.dataset.wish)); if (w) w.wished = r.data.wished;
      if (tab === 'wish' && !r.data.wished) return show();
      h.classList.toggle('on', r.data.wished); h.setAttribute('aria-pressed', r.data.wished);
      if (r.data.wished) import('../core/ui.js').then((u) => u.toast(w && w.cost > bal ? L('เก็บไว้แล้ว — แต้มพอเมื่อไรจะแจ้งเตือน', 'Saved — we\'ll tell you when you can redeem it') : L('เก็บไว้ในอยากได้แล้ว', 'Added to wishlist')));
      return;
    }
    const b = e.target.closest("[data-rw]"); if (!b) return;
    const w = items.find((x) => x.id === Number(b.dataset.rw));
    const ok = await confirmBox(L('ยืนยันการแลก', 'Confirm redemption'),
      L(`แลก "${pick(w, 'name')}" ใช้ ${num(w.cost)} แต้ม (คงเหลือ ${num(bal - w.cost)} แต้ม)`, `Redeem "${pick(w, 'name')}" for ${num(w.cost)} pts (balance after: ${num(bal - w.cost)})`), L('แลกเลย', 'Redeem'));
    if (!ok) return;
    b.disabled = true;
    const r = await rpc('reward_redeem', { p_reward_id: w.id, p_request_id: requestId() });
    if (report(r, L('แลกสำเร็จ รอฝ่ายบุคคลดำเนินการ', 'Redeemed! HR will process it'))) { S.balance = r.data.balance; emit('balance'); tab = 'mine'; show(); }
    else b.disabled = false;
  });
  show();
}
