// js/views/medals.js — เหรียญของฉัน: ทุกหมวด ได้แล้ว/ยังไม่ได้ + ความคืบหน้าไปเหรียญถัดไป
import { rpc } from '../core/api.js';
import { S } from '../core/state.js';
import { L, esc, icon, num, date, report, $ } from '../core/ui.js';
import { medalSvg, medalName, tierName, TIERS } from '../core/medal.js';

export default async function medals(view) {
  view.innerHTML = `<div class="page" style="max-width:1100px"><div class="skel" style="height:300px"></div></div>`;
  const r = await rpc('medals_mine');
  if (!report(r)) return;
  const d = r.data;
  const pct = d.total ? Math.round((100 * d.earned) / d.total) : 0;
  view.innerHTML = `<div class="page" style="max-width:1100px">
    <div class="page-head"><h2>${icon('trophy', 26)} ${L('เหรียญของฉัน', 'My medals')}</h2><span class="spacer"></span>
      <a class="btn" href="#/people/${encodeURIComponent(S.me.emp_id)}">${icon('user', 16)} ${L('โปรไฟล์ของฉัน', 'My profile')}</a></div>
    <div class="medals-banner" aria-hidden="true"></div>
    <section class="card pad medal-sum">
      <div><b>${num(d.earned)}</b><span>${L(`จาก ${num(d.total)} เหรียญ`, `of ${num(d.total)} medals`)}</span></div>
      <div class="grow"><div class="progress big"><i style="width:${pct}%"></i></div>
        <small class="muted">${L(`สะสมแล้ว ${pct}%`, `${pct}% collected`)}</small></div>
      <div><b>🔥 ${num(d.streak)}</b><span>${L(`วันติดกัน (สูงสุด ${d.best_streak})`, `day streak (best ${d.best_streak})`)}</span></div>
    </section>
    ${(() => {
      const lg = d.kinds.flatMap((k) => k.medals.filter((m) => m.tier === 'legendary').map((m) => ({ ...m, unit: L(k.unit_th, k.unit_en), value: k.value, kindName: L(k.label_th, k.label_en) })));
      return lg.length ? `<section class="card pad legend-hall"><div class="row"><p class="card-title grow" style="margin:0">👑 ${L('หอเกียรติยศ — ระดับตำนาน', 'Hall of fame — Legendary')}</p>
        <span class="tag">${L(`ได้แล้ว ${lg.filter((m) => m.earned).length}/${lg.length}`, `${lg.filter((m) => m.earned).length}/${lg.length} earned`)}</span></div>
        <p class="muted small">${L('เหรียญที่ยากและใช้เวลานานที่สุด · ปีกทองขยับเมื่อได้แล้ว', 'The hardest, longest goals — wings flap once earned')}</p>
        <div class="legend-grid">${lg.map((m) => `<div class="legend-cell ${m.earned ? 'on' : ''}" title="${esc(m.desc_th || '')}">${medalSvg(m, 78, !m.earned)}
          <b>${esc(medalName(m))}</b><small class="muted">${m.kind === 'manual' ? (m.yearly ? L('HR มอบ · เฉพาะปีนั้น', 'By HR · valid that year') : L('แอดมินมอบ', 'By admin'))
            : `${num(m.threshold)} ${esc(m.unit)}${m.value != null && !m.earned ? ` · ${L('ตอนนี้', 'now')} ${num(m.value)}` : ''}`}</small></div>`).join('')}</div></section>` : '';
    })()}
    <div class="tier-legend">${Object.keys(TIERS).map((t) => `<span>${medalSvg({ tier: t, emblem: 'medal' }, 26)} ${esc(tierName(t))}</span>`).join('')}</div>
    ${d.kinds.map((k) => {
      const next = k.medals.find((m) => !m.earned && m.tier !== 'legendary') || k.medals.find((m) => !m.earned);
      const val = k.value;
      return `<section class="card pad medal-kind">
        <div class="row"><p class="card-title grow" style="margin:0">${esc(L(k.label_th, k.label_en))}</p>
          ${val != null ? `<span class="tag accent">${L('ตอนนี้', 'Now')} ${num(val)} ${esc(L(k.unit_th, k.unit_en))}</span>` : ''}</div>
        ${next && val != null ? `<div class="medal-next"><div class="progress"><i style="width:${Math.min(100, Math.round(100 * val / Math.max(next.threshold, 1)))}%"></i></div>
          <small class="muted">${L(`อีก ${num(Math.max(next.threshold - val, 0))} ${k.unit_th} ได้ "${next.name_th}"`, `${num(Math.max(next.threshold - val, 0))} ${k.unit_en} to "${next.name_en || next.name_th}"`)}${next.points ? ` · +${next.points} ${L('แต้ม', 'pts')}` : ''}</small></div>` : ''}
        <div class="medal-grid">${k.medals.filter((m) => m.tier !== 'legendary').map((m) => `<div class="medal-cell ${m.earned ? '' : 'off'}" title="${esc(medalName(m))} · ${esc(tierName(m.tier))}${m.points ? ` · +${m.points}` : ''}">
          ${medalSvg(m, 60, !m.earned)}<small>${esc(medalName(m))}</small>
          <small class="muted">${m.earned ? date(m.awarded_at) : (k.kind === 'manual' ? L('แอดมินมอบ', 'By admin') : `${num(m.threshold)} ${esc(L(k.unit_th, k.unit_en))}`)}</small></div>`).join('')}</div>
      </section>`;
    }).join('')}
    <section class="card pad soon-card">${icon('star', 22)} <div class="grow"><b>${L('เกม', 'Games')}</b><p class="muted small">${L('เล่นเกมสะสมแต้มและเหรียญ — เร็วๆ นี้', 'Play to earn points and medals — coming soon')}</p></div><span class="tag">${L('เร็วๆ นี้', 'Soon')}</span></section>
  </div>`;
}
