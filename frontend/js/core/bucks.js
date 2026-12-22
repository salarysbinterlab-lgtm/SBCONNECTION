// js/core/bucks.js — 💵 SB Bunny Bucks Wallet & End-Game Reward Banner (My Room Phase 1)
//   สกุลเงินธนบัตรกระต่าย แยกขาดจากแต้มบริษัท 100% — ใช้ซื้อเฟอร์นิเจอร์ & แฟชั่นใน My House เท่านั้น
import { rpc } from './api.js';
import { L, esc, num, ago, toast, modal } from './ui.js';

export const BILL_IMG = 'img/room/bunny-bill.svg';

/** ดึงยอดธนบัตรกระต่ายที่เพิ่งได้จากแมตช์ที่จบ แล้วโชว์ Toast/Banner สุดน่ารัก */
export async function showGameBucksReward(game, refId) {
  if (!game || !refId) return null;
  try {
    const r = await rpc('bucks_game_reward', { p_game: game, p_ref: String(refId) });
    if (!r.ok || !r.data) return null;
    const d = r.data;
    if (d.earned > 0) {
      const multTxt = Number(d.mult) > 1 ? ` · 🔥 ${L('แชมป์ติดกัน', 'Streak')} ${d.streak} (×${Number(d.mult).toFixed(2).replace(/\.?0+$/, '')})` : '';
      toast(`💵 +${num(d.earned)} ${L('ธนบัตรกระต่าย!', 'Bunny Bucks!')}${multTxt}`, 'ok', 4200);
    }
    return d;
  } catch { return null; }
}

/** เปิดหน้าต่างกระเป๋าธนบัตรกระต่าย (ยอดคงเหลือ · Win Streak · เรทแต่ละเกม · ประวัติล่าสุด) */
export async function openBucksWalletModal() {
  const r = await rpc('bucks_wallet');
  if (!r.ok) return toast(r.th || r.code || L('โหลดกระเป๋าไม่สำเร็จ', 'Failed to load wallet'), 'bad');
  const d = r.data;
  const rates = d.rates || [];
  const ledger = d.ledger || [];

  modal({
    title: L('กระเป๋าธนบัตรกระต่าย (SB Bunny Bucks)', 'SB Bunny Bucks Wallet'),
    body: `
      <div class="bb-hero">
        <img src="${BILL_IMG}" alt="SB Bunny Bucks" class="bb-bill-lg">
        <div class="grow">
          <small style="opacity:.85">${L('ธนบัตรกระต่ายคงเหลือ (ใช้ซื้อของแต่ง My House เท่านั้น)', 'Available Bunny Bucks (for My House Shop only)')}</small>
          <div class="bb-amt">${num(d.balance)} <small>${L('บาทกระต่าย', 'Bucks')}</small></div>
          <div class="row wrap" style="gap:6px;margin-top:6px">
            <span class="tag ok">🔥 ${L('ชนะต่อเนื่อง', 'Win Streak')}: ${num(d.win_streak)}</span>
            <span class="tag">${L('สะสมรวม', 'Total Earned')}: ${num(d.total_earned)}</span>
          </div>
        </div>
      </div>
      <p class="card-title" style="margin:12px 0 6px">🎮 ${L('เรทรับธนบัตรกระต่ายแต่ละเกม (ตั้งค่าได้โดยแอดมิน)', 'Reward Rates by Game')}</p>
      <div class="bb-rates">
        ${rates.map((rt) => `<div class="bb-rate-row ${rt.enabled ? '' : 'off'}">
          <b>${esc(L(rt.label_th, rt.label_en))}</b>
          <span>${rt.enabled
            ? `🏆 +${num(rt.win_bucks)} · 🎮 +${num(rt.play_bucks)}${rt.streak_step_pct > 0 ? ` · 🔥 ×${Number(rt.streak_max_mult).toFixed(1)}` : ''}`
            : L('ปิดชั่วคราว', 'Paused')}</span>
        </div>`).join('')}
      </div>
      <p class="card-title" style="margin:12px 0 6px">📜 ${L('ประวัติรับ-จ่ายล่าสุด', 'Recent Activity')}</p>
      <div class="bb-ledger">
        ${ledger.length ? ledger.map((x) => `<div class="bb-lrow">
          <div class="grow"><b>${esc(x.note || x.kind)}</b><br><small class="muted">${ago(x.created_at)}</small></div>
          <span class="tag ${x.amount >= 0 ? 'ok' : 'bad'}">${x.amount >= 0 ? '+' : ''}${num(x.amount)}</span>
        </div>`).join('') : `<p class="muted small t-center" style="margin:10px 0">${L('ยังไม่มีประวัติ — เล่นเกมใดก็ได้เพื่อเริ่มรับธนบัตรกระต่าย!', 'No activity yet — play any game to earn Bunny Bucks!')}</p>`}
      </div>`,
    actions: [{ label: L('ปิด', 'Close'), kind: 'primary', value: true }],
  });
}
