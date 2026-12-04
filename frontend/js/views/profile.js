// js/views/profile.js — หน้าโปรไฟล์ (#/people/<รหัส>) : ข้อมูลงาน · เหรียญ · คำชื่นชม · ปุ่มชื่นชม/แชท
import { rpc } from '../core/api.js';
import { S } from '../core/state.js';
import { L, esc, icon, avatar, num, ago, empty, presenceText, $ } from '../core/ui.js';
import { go } from '../core/router.js';
import { medalSvg, medalName, tierName, kudosDialog } from '../core/medal.js';

const MONTHS_TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayMonth = (mmdd) => { if (!mmdd) return ''; const [m, d] = mmdd.split('-').map(Number); return `${d} ${L(MONTHS_TH[m - 1], MONTHS_EN[m - 1])}`; };

const COVERS = ['cover-bunny', 'hero-aurora', 'hero-celebrate', 'hero-botanical', 'cover-geo'];
const coverOf = (id) => COVERS[[...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % COVERS.length];
// กรอบรูปตามเหรียญสูงสุด: ยังไม่มี = หูกระต่าย · บรอนซ์/ซิลเวอร์ = พวงใบไม้ · โกลด์ = ขวดมิ้นต์ · แพลทินัม/ไดมอนด์ = VIP
const frameOf = (medals) => {
  const t = medals[0]?.tier;
  return !t ? 'frame-bunny' : t === 'diamond' || t === 'platinum' ? 'frame-vip' : t === 'gold' ? 'frame-flask' : 'frame-wreath';
};

export default async function profile(view, id) {
  const emp = id ? decodeURIComponent(id) : S.me.emp_id;
  view.innerHTML = `<div class="page" style="max-width:1000px"><div class="skel" style="height:320px"></div></div>`;
  const r = await rpc('profile', { p_emp: emp });
  if (!r.ok) { view.innerHTML = `<div class="page"><div class="card">${empty(L('ไม่พบพนักงานคนนี้', 'Person not found'), 'user')}</div></div>`; return; }
  const p = r.data;
  const nick = L(p.nick_th, p.nick_en || p.nick_th);
  const tiers = p.medals.reduce((o, m) => (o[m.tier] = (o[m.tier] || 0) + 1, o), {});
  view.innerHTML = `<div class="page prof" style="max-width:1000px">
    <section class="card prof-head">
      <div class="prof-cover" style="background-image:url('img/ui/${coverOf(p.emp_id)}.webp')"></div>
      <div class="prof-main">
        <span class="prof-av">${avatar(p.avatar_big || p.avatar, p.name, 116, p.presence)}<img class="prof-frame" src="img/ui/${frameOf(p.medals)}.webp" alt="" aria-hidden="true"></span>
        <div class="grow">
          <h2>${esc(p.name)}${nick ? ` <small class="muted">(${esc(nick)})</small>` : ''}</h2>
          <p class="muted">${esc(L(p.pos_th, p.pos_en || p.pos_th) || '')}${p.dept_th ? ` · ${esc(L(p.dept_th, p.dept_en || p.dept_th))}` : ''}</p>
          <div class="row wrap prof-tags">
            ${p.presence ? `<span class="tag">${esc(presenceText(p.presence))}</span>` : ''}
            ${p.years != null ? `<span class="tag accent">${icon('calendar', 12)} ${p.years >= 1 ? L(`ทำงานมา ${p.years} ปี`, `${p.years} yrs at SB`) : L('พนักงานใหม่', 'New joiner')}</span>` : ''}
            ${p.birthday ? `<span class="tag">🎂 ${esc(dayMonth(p.birthday))}</span>` : ''}
            ${p.streak > 1 ? `<span class="tag warn">🔥 ${L(`เข้าแอปติดกัน ${p.streak} วัน`, `${p.streak}-day streak`)}</span>` : ''}
          </div>
        </div>
        <div class="prof-act">
          ${p.me ? `<a class="btn" href="#/settings/profile">${icon('edit', 16)} ${L('แก้โปรไฟล์', 'Edit profile')}</a><a class="btn primary" href="#/medals">${icon('trophy', 16)} ${L('เหรียญของฉัน', 'My medals')}</a>`
            : `<button class="btn primary" id="kd" ${p.kudos_sent_today ? 'disabled' : ''}>👏 ${p.kudos_sent_today ? L('ชื่นชมแล้ววันนี้', 'Kudos sent today') : L('ชื่นชม', 'Send kudos')}</button>
               <button class="btn" id="dm">${icon('chat', 16)} ${L('แชท', 'Chat')}</button>`}
        </div>
      </div>
      <div class="stats prof-stats">
        <div><b>${num(p.medals.length)}</b><span>${L('เหรียญ', 'Medals')}</span></div>
        <div><b>${num(p.kudos_count)}</b><span>${L('คำชื่นชม', 'Kudos')}</span></div>
        <div><b>${num(p.earned_total || 0)}</b><span>${L('แต้มสะสม', 'Points earned')}</span></div>
      </div>
    </section>
    <div class="prof-grid">
      <section class="card pad">
        <p class="card-title">${icon('trophy', 18)} ${L('เหรียญและความสำเร็จ', 'Medals & achievements')}
          <span class="muted small">${['diamond', 'platinum', 'gold', 'silver', 'bronze'].filter((t) => tiers[t]).map((t) => `${tierName(t)} ${tiers[t]}`).join(' · ')}</span></p>
        ${p.medals.length ? `<div class="medal-grid">${p.medals.map((m) => `<div class="medal-cell" title="${esc(medalName(m))} · ${esc(tierName(m.tier))}">
            ${medalSvg(m, 64)}<small>${esc(medalName(m))}</small></div>`).join('')}</div>`
          : empty(p.me ? L('ยังไม่มีเหรียญ — ทำภารกิจ เช็คอิน ชื่นชมเพื่อน เพื่อปลดล็อก', 'No medals yet — complete missions, check in, send kudos') : L('ยังไม่มีเหรียญ', 'No medals yet'), 'trophy')}
      </section>
      <section class="card pad">
        <p class="card-title">👏 ${L('คำชื่นชมล่าสุด', 'Recent kudos')}</p>
        ${p.kudos.length ? `<ul class="kudos-list">${p.kudos.map((k) => `<li>
            <a href="#/people/${encodeURIComponent(k.from.emp_id)}">${avatar(k.from.avatar, k.from.name, 36)}</a>
            <div class="grow"><b>${esc(k.from.name)}</b> <small class="muted">${ago(k.at)}</small><p>${esc(k.message)}</p></div></li>`).join('')}</ul>`
          : empty(p.me ? L('ยังไม่มีคำชื่นชม', 'No kudos yet') : L('ยังไม่มีใครชื่นชม — เป็นคนแรกเลย', 'No kudos yet — be the first'), 'bunny')}
      </section>
    </div></div>`;
  $('#dm', view)?.addEventListener('click', () => go('chat/with/' + encodeURIComponent(p.emp_id)));
  $('#kd', view)?.addEventListener('click', async () => { if (await kudosDialog(p)) profile(view, id); });
}
