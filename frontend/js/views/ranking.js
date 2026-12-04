// js/views/ranking.js — อันดับ: โพเดียม 3 อันดับแรก · กรองตามแผนก · อันดับของฉัน
import { rpc } from '../core/api.js';
import { S } from '../core/state.js';
import { L, esc, icon, num, avatar, report, empty, $ } from '../core/ui.js';
import { go } from '../core/router.js';

export default async function ranking(view) {
  view.innerHTML = `<div class="page" style="max-width:900px">
    <div class="page-head"><h2>${icon('trophy', 26)} ${L('อันดับแต้ม', 'Points ranking')}</h2><img class="head-art" src="img/ui/rank-trophy.webp" alt="" aria-hidden="true" loading="lazy"><span class="spacer"></span><span id="mine"></span></div>
    <div class="card pad" id="pod"><div class="skel" style="height:160px"></div></div>
    <div class="row wrap" id="depts" style="margin:16px 0"></div>
    <div class="card pad" id="list"><div class="skel"></div></div></div>`;
  const r = await rpc('ranking', { p_limit: 500 });
  if (!report(r)) return;
  const all = r.data.items;
  const me = all.find((x) => x.me);
  $('#mine', view).innerHTML = me ? `<span class="balance-pill">#${me.rank} · ${num(me.balance)} ${L('แต้ม', 'pts')}</span>` : '';
  const top = all.slice(0, 3);
  const p = (x, cls) => x ? `<div class="p ${cls}" data-person="${esc(x.emp_id)}"><span class="pod-av">${avatar(x.avatar, x.name, cls === 'p1' ? 76 : 60)}<img class="pod-frame" src="img/ui/rank-${cls.slice(1)}.webp" alt="" aria-hidden="true"></span><b class="ellipsis" style="max-width:100%">${esc(x.nick_th || x.name)}</b>
      <span class="pts">${num(x.balance)}</span><div class="stand">${x.rank}</div></div>` : '<div></div>';
  $('#pod', view).innerHTML = top.length ? `<div class="podium has-stage">${p(top[1], 'p2')}${p(top[0], 'p1')}${p(top[2], 'p3')}</div>` : empty(L('ยังไม่มีข้อมูล', 'No data yet'), 'trophy');
  const depts = [...new Set(all.map((x) => (S.prefs.lang === 'en' && x.dept_en) || x.dept_th).filter(Boolean))].sort();
  let dept = '';
  const paint = () => {
    const rows = all.filter((x) => !dept || ((S.prefs.lang === 'en' && x.dept_en) || x.dept_th) === dept);
    $('#depts', view).innerHTML = [`<button class="chip ${dept ? '' : 'on'}" data-d="">${L('ทุกแผนก', 'All departments')}</button>`]
      .concat(depts.map((d) => `<button class="chip ${dept === d ? 'on' : ''}" data-d="${esc(d)}">${esc(d)}</button>`)).join('');
    $('#list', view).innerHTML = rows.length ? rows.map((x) => `<div class="rank-row ${x.me ? 'me' : ''}" data-person="${esc(x.emp_id)}" style="cursor:pointer">
        <span class="rank-no top${x.rank}">${x.rank}</span>${avatar(x.avatar, x.name, 38)}
        <div class="grow"><b class="ellipsis" style="display:block">${esc(x.name)}${x.nick_th ? ` (${esc(x.nick_th)})` : ''}</b><small class="muted">${esc((S.prefs.lang === 'en' && x.dept_en) || x.dept_th || '')}</small></div>
        <span class="pts">${num(x.balance)}</span></div>`).join('') : empty(L('ไม่มีข้อมูล', 'No data'));
  };
  view.addEventListener('click', (e) => {
    const d = e.target.closest('[data-d]'); if (d) { dept = d.dataset.d; return paint(); }
  });
  paint();
}
