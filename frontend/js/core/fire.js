// js/core/fire.js — ไฟแชท: วาดเปลวไฟตามระดับ (สีจากแอดมิน) · ชิปไฟ · หน้าต่างกติกา
import { L, esc, num, modal } from './ui.js';

const FL = 'M2,-46 C4,-36 12,-30 16,-24 C18,-30 18,-34 16,-39 C25,-30 27,-16 24,-3 C21,12 12,22 0,22 C-12,22 -22,12 -22,-2 C-22,-14 -15,-22 -10,-30 C-10,-22 -6,-18 -2,-18 C-6,-28 -4,-38 2,-46 Z';
const FI = 'M2,-15 C8,-8 12,-2 11,6 C10,13 5,16 0,16 C-6,16 -11,12 -11,5 C-11,-1 -7,-5 -4,-9 C-4,-3 -1,0 2,-1 C0,-6 0,-11 2,-15 Z';
const ORANGE = { color: '#ff7a1a', color2: '#ffd23f' };

/** เปลวไฟ SVG · tier = {color,color2,legend} · dim = วันนี้ยังไม่ครบ (สีเทา) */
export function flameSvg(tier, size = 18, dim = false) {
  const t = tier || ORANGE, c1 = dim ? '#b8c0c8' : t.color, c2 = dim ? '#e6eaee' : t.color2, lg = !dim && t.legend;
  return `<svg class="flame ${lg ? 'legend' : ''}" width="${size}" height="${size}" viewBox="-48 -52 96 96" aria-hidden="true">
    ${lg ? `<circle r="42" fill="none" stroke="${c1}" stroke-width="4" stroke-dasharray="4 7"/>` : ''}
    <path d="${FL}" fill="${c1}"/><path d="${FI}" fill="${c2}"/>
    ${lg ? `<circle cy="12" r="11" fill="#111821"/><text y="16.5" text-anchor="middle" font-size="12" font-weight="800" fill="#fff" font-family="system-ui,sans-serif">SB</text>` : ''}
  </svg>`;
}

/** ชิปไฟ (ข้างชื่อในรายการแชท/หัวห้อง) — โชว์เมื่อถึงขั้นเห็นไฟ */
export function fireChip(f, size = 16) {
  if (!f || !f.show) return '';
  const dim = f.today === 'wait_me' || f.today === 'wait_other' || f.today === 'none';
  return `<span class="fire-chip ${dim ? 'dim' : ''} ${f.tier?.legend ? 'legend' : ''}" title="${esc(L(`ไฟแชท ${f.count} ดวง`, `${f.count}-day chat fire`))}">${flameSvg(f.tier, size, dim && f.at_risk)}<b>${num(f.count)}</b></span>`;
}

/** ตราคู่ (ระดับที่ badge=true) */
export function pairBadge(tier, size = 22) {
  if (!tier || !tier.badge) return '';
  return `<span class="pair-badge" style="--c:${esc(tier.color)};--c2:${esc(tier.color2)}" title="${esc(L(tier.name_th, tier.name_en || tier.name_th))}">${flameSvg(tier, size)}</span>`;
}

const todayText = (s) => ({
  done: L('วันนี้ไฟติดแล้ว ✓', 'Lit for today ✓'),
  wait_me: L('เพื่อนส่งแล้ว — ตาคุณส่งข้อความวันนี้', 'Your friend sent one — your turn today'),
  wait_other: L('คุณส่งแล้ว — รอเพื่อนส่งกลับวันนี้', 'You sent one — waiting for your friend'),
  none: L('วันนี้ยังไม่มีใครส่ง', 'Nobody has sent anything today'),
  sunday: L('วันอาทิตย์ ไฟพัก ไม่นับ ไม่ดับ', 'Sunday — fire rests, no count, no risk'),
}[s] || '');

/** หน้าต่างรายละเอียดไฟของห้อง + กติกา + ระดับทั้งหมด */
export function fireInfo(f, partner, petHtml = '') {
  const tiers = f.tiers || [];
  const next = f.next, pct = next ? Math.min(100, Math.round((100 * f.count) / next.min)) : 100;
  modal({ title: L(`ไฟแชทกับ ${partner}`, `Chat fire with ${partner}`), body: `
    ${petHtml ? `<div class="fire-duo">${petHtml}<span class="fire-duo-mid">${flameSvg(f.tier || ORANGE, 64, !f.show)}</span></div>` : ''}
    <div class="fire-hero">${petHtml ? '' : flameSvg(f.tier || ORANGE, 72, !f.show)}<div><b class="fire-big">${num(f.count)}</b> ${L('ดวง', 'fires')}
      <div class="muted small">${f.tier ? esc(L(f.tier.name_th, f.tier.name_en || f.tier.name_th)) : L('ยังไม่ติดไฟ', 'No fire yet')} · ${L('สูงสุด', 'best')} ${num(f.best)}</div>
      <div class="small" style="margin-top:4px">${todayText(f.today)}</div></div></div>
    ${next ? `<div class="fire-next"><div class="row small"><span class="grow">${L(`อีก ${num(next.min - f.count)} ดวง → ${esc(next.name_th)}`, `${num(next.min - f.count)} to ${esc(next.name_en || next.name_th)}`)}</span>${flameSvg(next, 18)}</div>
      <div class="fire-bar"><i style="width:${pct}%;background:${esc(next.color)}"></i></div></div>` : ''}
    <ul class="fire-rules small">
      <li>${L('ส่งข้อความหากันทั้งสองฝั่ง วันละอย่างน้อยคนละ 1 ข้อความ = +1 ดวง', 'Both of you send at least one message a day = +1')}</li>
      <li>${L(`แชร์ข่าวบริษัท/ภารกิจให้เพื่อน แล้วเพื่อนเปิดอ่าน/ส่งงาน = +${f.bonus || 2} ดวง (วันละครั้ง ต้องแชทกันในวันนั้นด้วย)`, `Share company news / a mission and your friend reads / submits it = +${f.bonus || 2} (once a day, you must also chat that day)`)}</li>
      <li>${L('วันอาทิตย์ไม่นับและไม่ดับ · วันหยุดนักขัตฤกษ์นับปกติ', 'Sundays don\'t count and can\'t break it · public holidays count')}</li>
      <li>${L(`ขาดวันไหน กดกู้ไฟได้ภายในวันนับถัดไป (คู่ละ ${f.restore?.max ?? 3} ครั้ง/เดือน) ไม่กู้ = ไฟดับ ตราคู่หาย`, `Miss a day? Restore it by the end of the next counted day (${f.restore?.max ?? 3} per pair per month) — otherwise the fire goes out and the pair badge disappears`)}</li>
      <li>${L('น้องกระต่ายของคู่: 🥚 ไข่ → ฟักเมื่อไฟครบ 3 วัน · 😴 หลับเมื่อวันนี้ยังไม่คุยกัน · ไฟดับ = กลับเป็นไข่ (ล้างชื่อ ถอดชุด) · ทุก 100 ไฟปลดชุดใหม่', 'Your pair bunny: 🥚 hatches at 3 days · 😴 sleeps until you both chat today · fire out = back to an egg (name and outfit reset) · every 100 fires unlocks a new outfit set')}</li></ul>
    <div class="fire-tiers">${tiers.map((t) => `<div class="fire-tier ${f.count >= t.min ? 'got' : ''}">${flameSvg(t, 30, f.count < t.min)}<b>${num(t.min)}</b><small>${esc(L(t.name_th, t.name_en || t.name_th))}</small></div>`).join('')}</div>`,
    actions: [{ label: L('ปิด', 'Close') }] });
}
