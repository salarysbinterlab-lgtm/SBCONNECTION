// js/views/medals.js — เหรียญของฉัน: ทุกหมวด ได้แล้ว/ยังไม่ได้ + ความคืบหน้าไปเหรียญถัดไป
import { rpc } from '../core/api.js';
import { S } from '../core/state.js';
import { L, esc, icon, num, date, avatar, report, toast, $ } from '../core/ui.js';
import { medalSvg, medalName, tierName, TIERS } from '../core/medal.js';

export default async function medals(view) {
  view.innerHTML = `<div class="page" style="max-width:1100px"><div class="skel" style="height:300px"></div></div>`;
  const [r, ins] = await Promise.all([rpc('medals_mine'), rpc('medals_insights')]);
  if (!report(r) || !view.isConnected) return;
  const d = r.data, I = ins.ok ? ins.data : null;
  // ใกล้ได้: เหรียญถัดไปของแต่ละหมวด เรียงจากใกล้สุด
  const near = d.kinds.filter((k) => k.value != null).map((k) => {
    const nx = k.medals.find((m) => !m.earned && m.tier !== 'legendary');
    return nx && { k, m: nx, left: Math.max(nx.threshold - k.value, 0), ratio: k.value / Math.max(nx.threshold, 1) };
  }).filter(Boolean).sort((a, b) => b.ratio - a.ratio).slice(0, 3);
  const pct = d.total ? Math.round((100 * d.earned) / d.total) : 0;
  view.innerHTML = `<div class="page gc3d-page" style="max-width:1100px">
    <section class="gc3d-hero p3d-hero p3d-medals">
      <div class="gc3d-grid-floor" aria-hidden="true"></div>
      <div class="sp-sheen" aria-hidden="true"></div>
      <div class="gc3d-hero-in">
        <div class="gc3d-hero-top">
          <span class="sp-live-pill"><i class="sp-live-dot"></i> 🏅 SB TROPHY VAULT 3D</span>
          <a class="btn3d sm glass" href="#/people/${encodeURIComponent(S.me.emp_id)}">${icon('user', 15)} ${L('โปรไฟล์ของฉัน', 'My profile')}</a>
        </div>
        <h2 class="gc3d-title">${L('ตู้เหรียญเกียรติยศของฉัน', 'My Medal Trophy Vault')}</h2>
        <p class="gc3d-sub" style="margin-bottom:0">${L(`สะสมแล้ว ${num(d.earned)} จาก ${num(d.total)} เหรียญ (${pct}%) · เช็กอินติดกัน ${num(d.streak)} วัน`, `Collected ${num(d.earned)} of ${num(d.total)} medals (${pct}%) · ${num(d.streak)}-day streak`)}</p>
      </div>
    </section>
    <section class="card pad medal-sum gc3d-cab">
      <div><b>${num(d.earned)}</b><span>${L(`จาก ${num(d.total)} เหรียญ`, `of ${num(d.total)} medals`)}</span></div>
      <div class="grow"><div class="progress big"><i style="width:${pct}%"></i></div>
        <small class="muted">${L(`สะสมแล้ว ${pct}%`, `${pct}% collected`)}</small></div>
      <div><b>🔥 ${num(d.streak)}</b><span>${L(`วันติดกัน (สูงสุด ${d.best_streak})`, `day streak (best ${d.best_streak})`)}</span></div>
      <button class="btn3d sm primary" id="share">${icon('send', 14)} ${L('แชร์', 'Share')}</button>
    </section>
    ${near.length ? `<section class="card pad"><p class="card-title">${icon('target', 14)} ${L('ใกล้ได้แล้ว', 'Almost there')}</p><div class="near-grid">${near.map(({ k, m, left, ratio }) => `<div class="near-cell">
        ${medalSvg(m, 54, true)}<div class="grow"><b>${esc(medalName(m))}</b><div class="progress"><i style="width:${Math.min(100, Math.round(ratio * 100))}%"></i></div>
        <small class="muted">${L(`อีก ${num(left)} ${k.unit_th}`, `${num(left)} ${k.unit_en} to go`)}${m.points ? ` · +${m.points} ${L('แต้ม', 'pts')}` : ''}</small></div></div>`).join('')}</div></section>` : ''}
    ${I ? `<section class="medal-ins">
      <div class="card pad"><p class="card-title">${icon('users', 14)} ${L('เทียบกับเพื่อน', 'Compared with others')}</p>
        ${[[L('คุณ', 'You'), I.mine, 'var(--brand)'], [L(`เฉลี่ยแผนก${I.dept_th ? ' ' + I.dept_th : ''}`, `Dept. average`), Number(I.dept_avg || 0), '#f59e0b'], [L('เฉลี่ยทั้งบริษัท', 'Company average'), Number(I.company_avg || 0), '#64748b']]
          .map(([t, v, c], _, all) => `<div class="hbar-row" style="margin:10px 0"><span class="hbar-lbl ellipsis" style="width:130px" title="${esc(t)}">${esc(t)}</span>
            <span class="hbar-track"><i style="width:${(100 * v) / Math.max(1, ...all.map((a) => a[1]))}%;background:${c}"></i></span><b class="hbar-val" style="width:40px">${v}</b></div>`).join('')}
        <p class="muted small" style="margin:4px 0 0">${I.mine > Number(I.dept_avg || 0) ? L('มากกว่าค่าเฉลี่ยแผนก เยี่ยมมาก 👏', 'Above your department average 👏') : L('สะสมต่ออีกนิด แซงค่าเฉลี่ยแผนกได้แน่', 'Keep going — you can pass the department average')}</p></div>
      ${I.stars?.[0] ? `<div class="card pad"><p class="card-title">⭐ ${L('ดาวเด่นเดือน', 'Stars of')} ${esc(new Date(I.stars[0].month).toLocaleDateString(L('th-TH', 'en-GB'), { month: 'long', year: 'numeric' }))}</p>
        ${I.stars[0].items.map((x) => `<div class="list-item" data-person="${esc(x.emp_id)}" style="cursor:pointer"><span class="rank-no top${x.rank}">${x.rank}</span>${avatar(x.avatar, x.name, 34)}
          <div class="grow"><b>${esc(x.nick_th || x.name)}</b></div><span class="pts">${num(x.points)}</span></div>`).join('')}</div>` : ''}
      ${I.timeline.length ? `<div class="card pad medal-tl"><p class="card-title">${icon('history', 14)} ${L('เส้นทางเหรียญของฉัน', 'My medal timeline')}</p>
        ${I.timeline.slice(0, 12).map((m) => `<div class="tl-item">${medalSvg(m, 34)}<div class="grow"><b>${esc(medalName(m))}</b><br><small class="muted">${date(m.awarded_at)} · ${esc(tierName(m.tier))}</small></div></div>`).join('')}</div>` : ''}
    </section>` : ''}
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
          <small class="muted">${esc(L(`อีก ${num(Math.max(next.threshold - val, 0))} ${k.unit_th} ได้ "${next.name_th}"`, `${num(Math.max(next.threshold - val, 0))} ${k.unit_en} to "${next.name_en || next.name_th}"`))}${next.points ? ` · +${next.points} ${L('แต้ม', 'pts')}` : ''}</small></div>` : ''}
        <div class="medal-grid">${k.medals.filter((m) => m.tier !== 'legendary').map((m) => `<div class="medal-cell ${m.earned ? '' : 'off'}" title="${esc(medalName(m))} · ${esc(tierName(m.tier))}${m.points ? ` · +${m.points}` : ''}">
          ${medalSvg(m, 60, !m.earned)}<small>${esc(medalName(m))}</small>
          <small class="muted">${m.earned ? date(m.awarded_at) : (k.kind === 'manual' ? L('แอดมินมอบ', 'By admin') : `${num(m.threshold)} ${esc(L(k.unit_th, k.unit_en))}`)}</small></div>`).join('')}</div>
      </section>`;
    }).join('')}
    <section class="card pad soon-card">${icon('star', 22)} <div class="grow"><b>${L('เกม', 'Games')}</b><p class="muted small">${L('เล่นเกมสะสมแต้มและเหรียญ — เร็วๆ นี้', 'Play to earn points and medals — coming soon')}</p></div><span class="tag">${L('เร็วๆ นี้', 'Soon')}</span></section>
  </div>`;
  $('#share', view)?.addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}#/people/${encodeURIComponent(S.me.emp_id)}`;
    const text = L(`ฉันสะสมเหรียญใน SB CARE ได้ ${d.earned} จาก ${d.total} เหรียญแล้ว 🏅`, `I've collected ${d.earned} of ${d.total} medals on SB CARE 🏅`);
    try { if (navigator.share) { await navigator.share({ title: 'SB CARE', text, url }); return; } } catch { return; }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); toast(L('คัดลอกข้อความแล้ว วางในแชทได้เลย', 'Copied — paste it in a chat')); } catch { toast(url); }
  });
}
