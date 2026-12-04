// js/views/rewards.js — ของรางวัล: แต้มคงเหลือ · แลก (ยืนยัน + กันกดซ้ำ) · ประวัติการแลกของฉัน
import { rpc, requestId } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { L, esc, icon, num, date, pick, report, empty, confirmBox, $, $$ } from '../core/ui.js';

const STATUS = () => ({ pending: [L('รอดำเนินการ', 'Pending'), 'warn'], approved: [L('อนุมัติแล้ว', 'Approved'), 'accent'],
  delivered: [L('ได้รับแล้ว', 'Delivered'), 'ok'], rejected: [L('ไม่อนุมัติ (คืนแต้ม)', 'Rejected (refunded)'), 'bad'], cancelled: [L('ยกเลิก (คืนแต้ม)', 'Cancelled (refunded)'), 'bad'] });

export default async function rewards(view, sub) {
  let tab = sub === 'mine' ? 'mine' : 'shop';
  view.innerHTML = `<div class="page">
    <div class="page-head"><h2>${icon('gift', 26)} ${L('ของรางวัล', 'Rewards')}</h2><img class="head-art" src="img/ui/card-gift.webp" alt="" aria-hidden="true" loading="lazy"><span class="spacer"></span>
      <span class="balance-pill" id="bal">${icon('coin', 18)} …</span></div>
    <div class="tabs" id="tabs"><button data-t="shop">${L('แลกของรางวัล', 'Reward shop')}</button><button data-t="mine">${L('การแลกของฉัน', 'My redemptions')}</button></div>
    <div id="body"></div></div>`;
  let items = [], bal = 0;
  const paintTabs = () => $$('#tabs button', view).forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
  const shop = async () => {
    $('#body', view).innerHTML = `<div class="grid-cards"><div class="skel" style="height:260px"></div></div>`;
    const r = await rpc('reward_list');
    if (!report(r)) return;
    items = r.data.items; bal = r.data.balance; S.balance = bal;
    $('#bal', view).innerHTML = `${icon('coin', 18)} ${num(bal)} ${L('แต้ม', 'pts')}`;
    $('#body', view).innerHTML = items.length ? `<div class="grid-cards">${items.map((w) => {
      const short = w.cost > bal, out = w.stock <= 0;
      return `<div class="card tile"><div class="pic">${w.image ? `<img src="${esc(w.image)}" alt="" loading="lazy">` : icon('gift', 48)}</div>
        <div class="body"><h4>${esc(pick(w, 'name'))}</h4><p class="muted small" style="margin:0">${esc(String(pick(w, 'detail') || '').slice(0, 120))}</p>
          <div class="row"><span class="pts">${num(w.cost)} ${L('แต้ม', 'pts')}</span><span class="grow"></span><span class="muted small">${L('เหลือ', 'Left')} ${num(w.stock)}</span></div>
          ${short && !out ? `<div class="progress"><i style="width:${Math.min(100, Math.round((100 * bal) / w.cost))}%"></i></div><small class="muted">${L(`ขาดอีก ${num(w.cost - bal)} แต้ม`, `${num(w.cost - bal)} pts to go`)}</small>` : ''}</div>
        <div class="foot"><button class="btn ${short || out ? '' : 'primary'} block sm" data-rw="${w.id}" ${short || out ? 'disabled' : ''}>
          ${out ? L('หมดแล้ว', 'Out of stock') : short ? L('แต้มไม่พอ', 'Not enough points') : L('แลกเลย', 'Redeem')}</button></div></div>`;
    }).join('')}</div>` : `<div class="card">${empty(L('ยังไม่มีของรางวัล', 'No rewards yet'), 'gift')}</div>`;
  };
  const mine = async () => {
    $('#body', view).innerHTML = `<div class="card pad"><div class="skel"></div></div>`;
    const [r, b] = await Promise.all([rpc('my_redemptions'), rpc('reward_list')]);
    if (b.ok) $('#bal', view).innerHTML = `${icon('coin', 18)} ${num(b.data.balance)} ${L('แต้ม', 'pts')}`;
    if (!report(r)) return;
    const st = STATUS();
    $('#body', view).innerHTML = `<div class="card pad">${r.data.items.length ? r.data.items.map((d) => `<div class="list-item">
        <span class="av" style="--s:46px;border-radius:12px;background:var(--brand-50);color:var(--brand-text)">${d.image ? `<img src="${esc(d.image)}" alt="" style="border-radius:12px">` : icon('gift', 22)}</span>
        <div class="grow"><b>${esc(pick(d, 'reward'))}</b><br><small class="muted">${date(d.created_at, true)} · ${num(d.cost)} ${L('แต้ม', 'pts')}${d.note ? ' · ' + esc(d.note) : ''}</small></div>
        <span class="tag ${st[d.status]?.[1] || ''}">${st[d.status]?.[0] || esc(d.status)}</span></div>`).join('')
      : empty(L('ยังไม่เคยแลก', 'No redemptions yet'), 'gift')}</div>`;
  };
  const show = () => { paintTabs(); return tab === 'shop' ? shop() : mine(); };
  view.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; return show(); }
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
