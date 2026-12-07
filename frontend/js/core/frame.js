// js/core/frame.js — กรอบโปรไฟล์ตามขั้นอาวุโส 1–11 (ครอบรอบรูป · ของตกแต่งอยู่นอกวงรูป)
//   ขั้น 1–8 กรอบ 1.39× ของรูป · ขั้น 9–11 กรอบใหญ่ 1.85× · legendary = ประกายทองเพิ่ม
import { avatar } from './ui.js';

const scaleOf = (tier) => (tier <= 8 ? 1.39 : 1.85);

/** ครอบกรอบรอบรูป — ใช้กับรูปใหญ่ (โปรไฟล์/หน้าแรก) เท่านั้น */
export function framedAvatar(url, name, size, presence, frame) {
  const av = avatar(url, name, size, presence);
  const tier = frame && frame.tier;
  if (!tier) return `<span class="prof-av">${av}</span>`;
  const fw = Math.round(size * scaleOf(tier));
  const leg = frame.legendary && tier < 10 ? '<i class="frame-leg" aria-hidden="true"></i>' : '';
  return `<span class="prof-av frame-t${tier}" style="--fw:${fw}px">${leg}${av}
    <img class="prof-frame" src="img/ui/frame-t${tier}.webp" alt="" aria-hidden="true"></span>`;
}
