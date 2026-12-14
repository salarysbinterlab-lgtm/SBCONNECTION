// js/core/pulse.js — ชีพจรบริษัทบนหน้าแรก: ออนไลน์ตอนนี้ · เช็กอารมณ์วันนี้ · โมเมนต์ฉลองทั้งบริษัท
import { rpc } from './api.js';
import { L, esc, icon, avatar, num, report, modal, stEmoji } from './ui.js';
import { go } from './router.js';
import { S } from './state.js';

// ── ออนไลน์ตอนนี้ ─────────────────────────────────────────────────────────────────
let onlineTimer = null;
export async function mountOnline(el) {
  clearInterval(onlineTimer);
  const paint = async () => {
    if (!el.isConnected) { clearInterval(onlineTimer); return; }
    const r = await rpc('online_now');
    if (!r.ok || !el.isConnected) return;
    const d = r.data, others = d.items.filter((x) => !x.me);
    if (!others.length) { el.innerHTML = ''; return; }
    el.innerHTML = `<button class="card online-strip" data-online-all>
      <span class="on-dot"></span><b>${L(`ออนไลน์ตอนนี้ ${num(d.count)} คน`, `${num(d.count)} online now`)}</b>
      <span class="on-avs">${others.slice(0, 10).map((x) => `<span title="${esc(x.name)}">${avatar(x.avatar, x.name, 30)}</span>`).join('')}</span>
      ${others.length > 10 ? `<small class="muted">+${others.length - 10}</small>` : ''}<span class="grow"></span>${icon('right', 16)}</button>`;
    el.querySelector('[data-online-all]').onclick = () => modal({ title: L(`ออนไลน์ตอนนี้ ${num(d.count)} คน`, `${num(d.count)} online now`),
      body: `<div style="max-height:60vh;overflow:auto">${others.map((x) => `<div class="list-item">
          <span class="av-wrap">${avatar(x.avatar, x.name, 38, 'online')}</span>
          <div class="grow"><b>${esc(x.name)}</b> ${stEmoji(x.status)}${x.same_dept ? ` <span class="tag ok">${L('ทีมเดียวกัน', 'Your team')}</span>` : ''}<br><small class="muted">${esc(x.dept_th || '')}</small></div>
          <button class="btn sm" data-chat="${esc(x.emp_id)}">${icon('chat', 14)} ${L('ทักแชท', 'Say hi')}</button></div>`).join('')}</div>`,
      actions: [{ label: L('ปิด', 'Close'), kind: 'primary' }],
      onOpen: (m) => m.addEventListener('click', (e) => { const c = e.target.closest('[data-chat]'); if (c) { m.closest('.modal-bg')?.remove(); go('chat/with/' + encodeURIComponent(c.dataset.chat)); } }) });
  };
  await paint();
  onlineTimer = setInterval(paint, 90000);
}

// ── เช็กอารมณ์วันนี้ (ไม่ระบุตัวตน — เห็นแค่ภาพรวม) ─────────────────────────────────────
const MOODS = () => [[5, '😄', L('ดีมาก', 'Great')], [4, '🙂', L('ดี', 'Good')], [3, '😐', L('เฉยๆ', 'Okay')], [2, '😕', L('ไม่ค่อยดี', 'Meh')], [1, '😫', L('แย่', 'Rough')]];
const vibe = (avg) => avg >= 4.2 ? ['🔥', L('บรรยากาศดีมาก', 'Amazing vibe')] : avg >= 3.5 ? ['☀️', L('สดใส', 'Bright')] : avg >= 2.8 ? ['⛅', L('กลางๆ', 'So-so')] : ['🌧️', L('เหนื่อยกันหน่อย ดูแลกันนะ', 'Tough day — look out for each other')];
function bars(dist, n) {
  return `<div class="mood-bars">${MOODS().map(([v, e]) => { const c = dist[v - 1] || 0, pct = n ? Math.round((100 * c) / n) : 0;
    return `<div class="mood-bar" title="${e} ${c}"><i style="height:${Math.max(pct, 3)}%"></i><span>${e}</span></div>`; }).join('')}</div>`;
}
export async function mountMood(el) {
  const paint = (d) => {
    const voted = d.mine != null, c = d.company;
    el.innerHTML = `<div class="card pad mood-card"><p class="card-title">${icon('heart', 16)} ${L('วันนี้รู้สึกยังไง?', 'How are you today?')}<span class="muted small">${L('ไม่ระบุตัวตน', 'Anonymous')}</span></p>
      <div class="mood-pick">${MOODS().map(([v, e, t]) => `<button class="${d.mine === v ? 'on' : ''}" data-mood="${v}" title="${t}" aria-label="${t}">${e}</button>`).join('')}</div>
      ${voted && c.n && !c.dist ? `<p class="muted small" style="margin:8px 0 0">${L(`บันทึกแล้ว · วันนี้ตอบ ${num(c.n)} คน — ภาพรวมจะโชว์เมื่อครบ 5 คน (กันเดาคำตอบกันได้)`, `Saved · ${num(c.n)} answered today — the overview appears at 5 answers`)}</p>`
        : voted && c.n ? `<div class="mood-sum"><div class="mood-vibe"><b>${vibe(Number(c.avg))[0]}</b><div><b>${esc(vibe(Number(c.avg))[1])}</b><br>
          <small class="muted">${L(`ทั้งบริษัท ${num(c.n)} คนตอบวันนี้`, `${num(c.n)} people today`)}</small></div></div>${bars(c.dist, c.n)}
        ${d.team ? `<p class="small" style="margin:8px 0 0">${L('ทีมของคุณ', 'Your team')}: <b>${vibe(Number(d.team.avg))[0]} ${esc(vibe(Number(d.team.avg))[1])}</b></p>`
          : `<p class="muted small" style="margin:8px 0 0">${L('ภาพรวมทีมจะโชว์เมื่อตอบครบ 5 คน', 'Team view appears after 5 answers')}</p>`}</div>`
        : `<p class="muted small" style="margin:6px 0 0">${L('กดเลือกแล้วจะเห็นบรรยากาศของทั้งบริษัทวันนี้ · ไม่มีใครเห็นว่าคุณเลือกอะไร', 'Pick one to see today\'s company vibe · nobody sees your answer')}</p>`}</div>`;
  };
  const r = await rpc('mood_today'); if (!r.ok || !el.isConnected) return;
  paint(r.data);
  el.onclick = async (e) => {
    const b = e.target.closest('[data-mood]'); if (!b) return;
    const x = await rpc('mood_set', { p_mood: Number(b.dataset.mood) });
    if (report(x)) paint(x.data);
  };
}

// ── โมเมนต์ฉลองทั้งบริษัท (โชว์ทีละเรื่อง · เรื่องละครั้ง) ───────────────────────────────
const SEEN = 'sbc_moments_seen';
const seen = () => { try { return JSON.parse(localStorage.getItem(SEEN) || '[]'); } catch { return []; } };
const markSeen = (id) => { try { localStorage.setItem(SEEN, JSON.stringify([id, ...seen().filter((x) => x !== id)].slice(0, 80))); } catch {} };
export async function mountMoments(el) {
  const r = await rpc('moments'); if (!r.ok || !el.isConnected) return;
  const queue = r.data.items.filter((m) => !seen().includes(m.id));
  const show = () => {
    const m = queue.shift();
    if (!m) { el.innerHTML = ''; return; }
    let body, cta = '';
    if (m.type === 'medal') {
      body = `<b>${m.me ? L('คุณ', 'You') : esc(m.who.nick_th || m.who.name)}</b> ${L('ได้เหรียญ', 'earned')} <b>${esc(L(m.medal.name_th, m.medal.name_en || m.medal.name_th))}</b> 🏅`;
      // ยินดีได้ที่หน้าโปรไฟล์ (#0095)
      if (!m.me) cta = `<a class="btn sm primary" href="#/people/${encodeURIComponent(m.who.emp_id)}">${L('ไปยินดี', 'Congratulate')}</a>`;
    } else if (m.type === 'rank') {
      // ขึ้นท็อป 3 / แซงในท็อป 3 ของเดือนนี้ (#0095)
      const nm = (arr) => (arr || []).map((p) => `<b>${esc(p.nick_th || p.name)}</b>`).join(' & ');
      const board = { points: L('แต้มเดือนนี้', 'monthly points'), fire: L('คู่ไฟแชท', 'chat fire pairs'), missions: L('ภารกิจสำเร็จ', 'missions'), news: L('นักอ่านข่าว', 'news readers') }[m.board] || '';
      const ic = { points: '🏆', fire: '🔥', missions: '🎯', news: '📰' }[m.board] || '🏆';
      body = `${ic} ${m.me ? L('คุณ', 'You') + (m.board === 'fire' ? ' & ' + nm(m.who.filter((p) => p.emp_id !== S.me?.emp_id)) : '') : nm(m.who)} ${L(`ขึ้นอันดับ ${m.rank}`, `moved to #${m.rank}`)} ${esc(board)}`
        + (m.prev?.length ? ` <small class="muted">${L('แซง', 'passing')} ${nm(m.prev)}</small>` : '');
      cta = `<a class="btn sm" href="#/ranking">${L('ดูอันดับ', 'Ranking')}</a>`;
    } else if (m.type === 'anniversary') {
      body = `<b>${m.me ? L('คุณ', 'You') : esc(m.who.nick_th || m.who.name)}</b> ${L(`ครบ ${m.years} ปีกับ SB วันนี้`, `${m.years} years at SB today`)} 🎉`;
      if (!m.me) cta = `<button class="btn sm primary" data-cheer>${L('อวยพร', 'Cheer')}</button>`;
    } else {
      const mo = new Date(m.month).toLocaleDateString(L('th-TH', 'en-GB'), { month: 'long' });
      body = `⭐ ${L(`ดาวเด่นเดือน${mo}`, `Stars of ${mo}`)}: ${m.items.map((x) => `<b>${esc(x.who.nick_th || x.who.name)}</b>`).join(' · ')}`;
      cta = `<a class="btn sm" href="#/ranking">${L('ดูอันดับ', 'Ranking')}</a>`;
    }
    const who = Array.isArray(m.who) ? m.who[0] : m.who || m.items?.[0]?.who;
    el.innerHTML = `<div class="moment card ${m.type}"><span class="moment-av">${who ? avatar(who.avatar, who.name, 46) : ''}<span class="moment-badge">${m.type === 'star' ? '⭐' : m.type === 'medal' ? '🏅' : m.type === 'rank' ? m.rank : '🎉'}</span></span>
      <div class="grow">${body}${queue.length ? ` <small class="muted">· ${L(`อีก ${queue.length} เรื่อง`, `${queue.length} more`)}</small>` : ''}</div>${cta}
      <button class="moment-x" aria-label="${L('ปิด', 'Close')}">×</button></div>`;
    if (document.documentElement.dataset.motion !== 'reduce') import('./fx.js').then((f) => { const b = el.getBoundingClientRect(); f.confetti({ count: 40, x: b.left + b.width / 2, y: b.top + 30 }); }).catch(() => {});
    el.querySelector('.moment-x').onclick = () => { markSeen(m.id); show(); };
    const ch = el.querySelector('[data-cheer]');
    if (ch) ch.onclick = async () => {
      const { kudosDialog } = await import('./medal.js');
      markSeen(m.id);
      kudosDialog(m.who, m.type === 'anniversary' ? L(`ยินดีด้วยครบ ${m.years} ปี 🎉`, `Congrats on ${m.years} years 🎉`) : L('ยินดีด้วยนะ ได้เหรียญใหม่ 🏅', 'Congrats on the new medal 🏅'));
      show();
    };
  };
  show();
}

// ── การ์ดเกมบนหน้าแรก: โชว์เฉพาะตอนแอดมินเปิดเกม และยังมีอะไรให้เล่นวันนี้ ───────────────
export async function mountGames(el) {
  const [w, q] = await Promise.all([rpc('wheel_status'), rpc('quiz_today')]);
  if (!el.isConnected) return;
  const spins = w.ok && w.data.enabled ? w.data.spins : 0;
  const quiz = q.ok && q.data.enabled && q.data.question && !q.data.answered;
  if (!spins && !quiz) { el.innerHTML = ''; return; }
  el.innerHTML = `<a class="card pad games-cta" href="#games">
    <span class="games-cta-ic" aria-hidden="true">${spins ? '🎡' : '🧠'}</span>
    <span class="grow"><b>${L('เกมวันนี้', "Today's games")}</b>
      <small class="muted" style="display:block">${[spins ? L(`หมุนวงล้อได้ ${spins} ครั้ง`, `${spins} wheel spin${spins > 1 ? 's' : ''}`) : '',
        quiz ? L(`ควิซวันนี้ +${q.data.points} แต้ม`, `Daily quiz +${q.data.points} pts`) : ''].filter(Boolean).join(' · ')}</small></span>
    <span class="tag accent">${L('เล่นเลย', 'Play')}</span></a>`;
}

// ── การ์ดน้องกระต่ายประจำคู่ (หน้าแรก · รอบ 7): คู่ไหนรอกู้ไฟ / ยังไม่เติมไฟวันนี้ → กดเข้าแชทนั้น ──────────
export async function mountBunny(el) {
  const [{ petArt }, r] = await Promise.all([import('./pet.js'), rpc('pet_list')]);
  if (!el.isConnected || !r.ok) return;
  const items = r.data.items, first = items[0];
  const name = (x) => esc(x.other.nick_th || x.other.name);
  const msg = !first ? L('แชทกับเพื่อนครบ 3 วัน เพื่อฟักน้องกระต่ายของคู่', 'Chat with a friend 3 days in a row to hatch a pair bunny')
    : first.fire.status === 'pending' ? L(`น้องของคุณกับ ${name(first)} รอกู้ไฟ! 🛟`, `Your bunny with ${name(first)} needs a restore! 🛟`)
    : first.fire.pet.stage === 'sleep' ? L(`น้องกับ ${name(first)} ยังหลับ — เติมไฟวันนี้กัน`, `Your bunny with ${name(first)} is asleep — chat today`)
    : first.fire.pet.stage === 'egg' ? L(`ไข่กับ ${name(first)} อีก ${Math.max(1, (first.fire.pet.hatch_at || 3) - first.fire.count)} วันฟัก`, `Egg with ${name(first)} hatches in ${Math.max(1, (first.fire.pet.hatch_at || 3) - first.fire.count)} day(s)`)
    : L('น้องทุกคู่ตื่นแล้ว เติมไฟครบวันนี้ 😊', 'Every pair bunny is awake today 😊');
  const href = first ? '#/chat/' + encodeURIComponent(first.room) : '#/chat';
  el.innerHTML = `<a class="card pad bunny-cta ${first?.fire.status === 'pending' ? 'pend' : ''}" href="${href}">
    <span class="bunny-cta-art pets">${items.slice(0, 3).map((x) => `<span class="pet-mini-cta">${petArt(x.fire.pet, 40)}</span>`).join('') || petArt({ stage: 'egg' }, 52)}</span>
    <span class="grow"><b>${L('น้องกระต่ายประจำคู่', 'Pair bunnies')}</b><small class="muted" style="display:block">${msg}</small></span>
    <span class="tag accent">${first ? L('ไปแชท', 'Open chat') : L('เริ่มแชท', 'Start')}</span></a>`;
}
