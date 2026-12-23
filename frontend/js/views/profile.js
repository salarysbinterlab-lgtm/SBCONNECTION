// js/views/profile.js — หน้าโปรไฟล์ (#/people/<รหัส>) : ข้อมูลงาน · เหรียญ · คำชื่นชม · ปุ่มชื่นชม/แชท
import { rpc, uploadImage } from '../core/api.js';
import { cropImage } from '../core/cropper.js';
import { S } from '../core/state.js';
import { L, esc, icon, avatar, num, ago, empty, presenceText, report, toast, modal, shrinkImage, $, stEmoji, stText } from '../core/ui.js';
import { go } from '../core/router.js';
import { medalSvg, medalName, tierName, kudosDialog, TIER_ORDER } from '../core/medal.js';
import { idCardHtml, wireIdCards } from '../core/idcard.js';
import { wireCompanyEntry } from '../core/company_entry.js';
import { openQrScanner, openQrHistory } from '../core/qrscan.js';
import { framedAvatar } from '../core/frame.js';
import { loadCosmetics, styledName, titleBadge, frameClass } from '../core/cosmetic.js';
import { mbtiCardHtml, wireMbtiCards } from '../core/mbti_card.js';

const MONTHS_TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayMonth = (mmdd) => { if (!mmdd) return ''; const [m, d] = mmdd.split('-').map(Number); return `${d} ${L(MONTHS_TH[m - 1], MONTHS_EN[m - 1])}`; };

const COVERS = ['cover-bunny', 'hero-aurora', 'hero-celebrate', 'hero-botanical', 'cover-geo'];
// ปกที่เลือกได้ (ภาพในแอป img/ui) — อัปโหลดเองได้อีกทาง (เก็บ Drive)
export const COVER_PRESETS = ['cover-bunny', 'hero-bunny', 'hero-aurora', 'hero-celebrate', 'hero-botanical', 'cover-geo', 'hero-mint', 'hero-cyber', 'hero-cream', 'medals-banner'];
const coverOf = (id) => COVERS[[...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % COVERS.length];
/** url ปกของคน (ตั้งเอง หรือ ค่าเริ่มต้นตามรหัส) */
export const coverUrl = (p) => p.cover?.kind === 'file' && p.cover.url ? p.cover.url
  : `img/ui/${p.cover?.kind === 'app' && COVER_PRESETS.includes(p.cover.value) ? p.cover.value : coverOf(p.emp_id)}.webp`;

/** เลือก/อัปโหลดรูปปก · คืน true ถ้าเปลี่ยน */
export function coverPicker(p) {
  const cur = p.cover?.kind === 'app' ? p.cover.value : '';
  return modal({
    title: L('เปลี่ยนรูปปก', 'Change cover'), wide: true,
    body: `<div class="cover-pick">${COVER_PRESETS.map((c) => `<button type="button" class="${cur === c ? 'on' : ''}" data-cv="${c}" style="background-image:url('img/ui/${c}.webp')" aria-label="${c}"></button>`).join('')}</div>
      <div class="row wrap" style="margin-top:12px"><button type="button" class="btn" data-up>${icon('upload', 16)} ${L('อัปโหลดรูปเอง', 'Upload my own')}</button>
        <button type="button" class="btn ghost" data-cv="">${L('ใช้ค่าเริ่มต้น', 'Use default')}</button>
        <span class="muted small">${L('อัปโหลดแล้วเลื่อน ย่อขยาย ครอปได้ · รูปเก็บใน Google Drive', 'Drag, zoom & crop before saving · stored in Google Drive')}</span></div>`,
    onOpen: (m, close) => m.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-cv]');
      if (b) { if (report(await rpc('profile_cover_set', { p_preset: b.dataset.cv }), L('เปลี่ยนปกแล้ว', 'Cover updated'))) close(true); return; }
      if (e.target.closest('[data-up]')) {
        const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
        inp.onchange = async () => {
          const f = inp.files?.[0]; if (!f) return;
          // #0147: ให้เลื่อน/ย่อขยาย/ครอปก่อน แล้วค่อยอัปโหลด · กดยกเลิกคือไม่เปลี่ยนอะไร
          const cut = await cropImage(f, { aspect: 2.5, out: 1600, title: L('ปรับรูปปก', 'Adjust your cover') });
          if (!cut) return;
          const btn = m.querySelector('[data-up]'); btn.disabled = true; btn.textContent = L('กำลังอัปโหลด…', 'Uploading…');
          const r = await uploadImage(cut, 'cover');
          btn.disabled = false; btn.textContent = L('อัปโหลดรูปเอง', 'Upload my own');
          if (report(r, L('เปลี่ยนปกแล้ว', 'Cover updated'))) close(true);
        };
        inp.click();
      }
    }),
  });
}
export default async function profile(view, id) {
  const emp = id ? decodeURIComponent(id) : S.me.emp_id;
  view.innerHTML = `<div class="page" style="max-width:1000px"><div class="skel" style="height:320px"></div></div>`;
  const r = await rpc('profile', { p_emp: emp });
  if (!r.ok) { view.innerHTML = `<div class="page"><div class="card">${empty(L('ไม่พบพนักงานคนนี้', 'Person not found'), 'user')}</div></div>`; return; }
  const p = r.data;
  await loadCosmetics([p.emp_id]);
  const fCls = frameClass(p.emp_id);
  const nick = L(p.nick_th, p.nick_en || p.nick_th);
  const tiers = p.medals.reduce((o, m) => (o[m.tier] = (o[m.tier] || 0) + 1, o), {});
  view.innerHTML = `<div class="page prof" style="max-width:1000px">
    <section class="card prof-head">
      <div class="prof-cover" style="background-image:url('${esc(coverUrl(p))}')">${p.me ? `<button class="btn sm cover-btn" id="cv">${icon('image', 16)} ${L('เปลี่ยนรูปปก', 'Change cover')}</button>` : ''}</div>
      <div class="prof-main">
        <span class="${fCls}">${framedAvatar(p.avatar_big || p.avatar, p.name, 116, p.presence, p.frame)}</span>
        <div class="grow">
          <h2>${styledName(p.emp_id, p.name)}${nick ? ` <small class="muted">(${esc(nick)})</small>` : ''} ${stEmoji(p.status)}</h2>${titleBadge(p.emp_id)}${p.status ? `<p class="pf-status">${esc(stText(p.status))}</p>` : ''}
          <p class="muted">${esc(L(p.pos_th, p.pos_en || p.pos_th) || '')}${p.dept_th ? ` · ${esc(L(p.dept_th, p.dept_en || p.dept_th))}` : ''}</p>
          <div class="row wrap prof-tags">
            ${p.presence ? `<span class="tag">${esc(presenceText(p.presence))}</span>` : ''}
            ${p.years != null ? `<span class="tag accent">${icon('calendar', 12)} ${p.years >= 1 ? L(`ทำงานมา ${p.years} ปี`, `${p.years} yrs at SB`) : L('พนักงานใหม่', 'New joiner')}</span>` : ''}
            ${p.birthday ? `<span class="tag">🎂 ${esc(dayMonth(p.birthday))}</span>` : ''}
            ${p.streak > 1 ? `<span class="tag warn">🔥 ${L(`เข้าแอปติดกัน ${p.streak} วัน`, `${p.streak}-day streak`)}</span>` : ''}
          </div>
        </div>
        <div class="prof-act">
          ${p.me ? `<a class="btn" href="#/settings/profile">${icon('edit', 16)} ${L('แก้โปรไฟล์', 'Edit profile')}</a><a class="btn" href="#/myroom"><img src="img/ui/menu-myroom.jpg" alt="" style="width:18px;height:18px;border-radius:5px;object-fit:cover"> ${L('บ้านของฉัน', 'My House')}</a><button type="button" class="btn" data-sb-company><img src="img/ui/sb-hq-bunny.svg" alt="" style="width:18px;height:18px"> ${L('บริษัท SB', 'SB Interlab')}</button><a class="btn primary" href="#/medals">${icon('trophy', 16)} ${L('เหรียญของฉัน', 'My medals')}</a>`
            : `<button class="btn primary" id="kd" ${p.kudos_sent_today ? 'disabled' : ''}>👏 ${p.kudos_sent_today ? L('ชื่นชมแล้ววันนี้', 'Kudos sent today') : L('ชื่นชม', 'Send kudos')}</button>
               <button class="btn" id="dm">${icon('chat', 16)} ${L('แชท', 'Chat')}</button>
               <a class="btn" href="#/myroom/${encodeURIComponent(p.emp_id)}"><img src="img/ui/menu-myroom.jpg" alt="" style="width:18px;height:18px;border-radius:5px;object-fit:cover"> ${L('เยี่ยมบ้าน', 'Visit House')}</a>
               <button class="btn star-btn ${p.starred ? 'on' : ''}" id="star"
                 title="${L('ติดดาวแล้วคนนี้จะอยู่ในทีมของคุณและบนสุดของแชท ไม่ว่าอยู่แผนกไหน',
                            'Starred people join your team and sit at the top of chat, whatever their department')}">
                 ${p.starred ? '★' : '☆'} ${p.starred ? L('ติดดาวแล้ว', 'Starred') : L('ติดดาว', 'Star')}</button>`}
        </div>
      </div>
      <div class="stats prof-stats">
        <div><b>${num(p.medals.length)}</b><span>${L('เหรียญ', 'Medals')}</span></div>
        <div><b>${num(p.kudos_count)}</b><span>${L('คำชื่นชม', 'Kudos')}</span></div>
        <div><b>${num(p.earned_total || 0)}</b><span>${L('แต้มสะสม', 'Points earned')}</span></div>
      </div>
    </section>
    <div class="prof-grid">
      <section class="card pad prof-card-col"><p class="card-title">${icon('user', 18)} ${L('บัตรพนักงาน', 'Employee card')}</p>${idCardHtml(p)}
        ${p.me ? `<div class="idc-qr-bar"><button type="button" class="btn primary block" id="qrScanBtn">📷 ${L('สแกน QR อบรม / เข้างาน', 'Scan Event / Training QR')}</button>
          <button type="button" class="btn sm ghost block" id="qrHistBtn">📋 ${L('ประวัติเช็คอินอบรม / กิจกรรม', 'My QR check-in history')}</button></div>` : ''}</section>
      <div class="stack">
      <section class="card pad" id="pfMbti" hidden></section>
      <section class="card pad">
        <p class="card-title">${icon('trophy', 18)} ${L('เหรียญและความสำเร็จ', 'Medals & achievements')}
          <span class="muted small">${TIER_ORDER.filter((t) => t !== 'legendary').reverse().filter((t) => tiers[t]).map((t) => `${tierName(t)} ${tiers[t]}`).join(' · ')}</span></p>
        ${p.medals.length ? `<div class="medal-grid">${p.medals.map((m) => `<div class="medal-cell" title="${esc(medalName(m))} · ${esc(tierName(m.tier))}">
            ${medalSvg(m, 64)}<small>${esc(medalName(m))}</small></div>`).join('')}</div>`
          : empty(p.me ? L('ยังไม่มีเหรียญ — ทำภารกิจ เช็คอิน ชื่นชมเพื่อน เพื่อปลดล็อก', 'No medals yet — complete missions, check in, send kudos') : L('ยังไม่มีเหรียญ', 'No medals yet'), 'trophy')}
      </section>
      <section class="card pad" id="pfFire" hidden></section>
      <section class="card pad">
        <p class="card-title">👏 ${L('คำชื่นชมล่าสุด', 'Recent kudos')}</p>
        ${p.kudos.length ? `<ul class="kudos-list">${p.kudos.map((k) => `<li>
            <a href="#/people/${encodeURIComponent(k.from.emp_id)}">${avatar(k.from.avatar, k.from.name, 36)}</a>
            <div class="grow"><b>${esc(k.from.name)}</b> <small class="muted">${ago(k.at)}</small><p>${esc(k.message)}</p></div></li>`).join('')}</ul>`
          : empty(p.me ? L('ยังไม่มีคำชื่นชม', 'No kudos yet') : L('ยังไม่มีใครชื่นชม — เป็นคนแรกเลย', 'No kudos yet — be the first'), 'bunny')}
      </section></div>
    </div></div>`;
  wireIdCards(view);
  wireCompanyEntry(view); // #0296 ปุ่มบริษัท SB
  $('#qrScanBtn', view)?.addEventListener('click', () => openQrScanner());
  $('#qrHistBtn', view)?.addEventListener('click', () => openQrHistory());
  paintFirePairs(view, p);
  paintProfileMbti(view, p);
  $('#dm', view)?.addEventListener('click', () => go('chat/with/' + encodeURIComponent(p.emp_id)));
  $('#star', view)?.addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true;
    const r = await rpc('star_toggle', { p_emp: p.emp_id });
    b.disabled = false;
    if (!report(r)) return;
    const on = r.data.starred;
    p.starred = on;
    b.classList.toggle('on', on);
    b.innerHTML = `${on ? '★' : '☆'} ${on ? L('ติดดาวแล้ว', 'Starred') : L('ติดดาว', 'Star')}`;
    toast(on ? L('เพิ่มเข้าทีมของคุณและปักหมุดบนสุดของแชทแล้ว', 'Added to your team and pinned to the top of chat')
             : L('เอาดาวออกแล้ว', 'Star removed'), 'ok');
  });
  $('#cv', view)?.addEventListener('click', async () => { if (await coverPicker(p)) profile(view, id); });
  $('#kd', view)?.addEventListener('click', async () => { if (await kudosDialog(p)) profile(view, id); });
}

// ── คู่ไฟ (ไฟแชทที่ยังติด + ตราคู่) — ทั้งบริษัทเห็น ─────────────────────────────────
async function paintProfileMbti(view, p) {
  const r = await rpc('mbti_get', { p_emp: p.emp_id });
  const box = $('#pfMbti', view);
  if (!box || !view.isConnected || !r.ok) return;
  if (!r.data.has_result && !p.me) return;
  box.hidden = false;
  box.innerHTML = `<p class="card-title">🧠 ${L('การ์ดบุคลิกภาพ SB MBTI', 'SB MBTI Personality Card')}<a href="#/mbti">${L('ดูสถิติทั้งบริษัท', 'Company stats')}</a></p>
    ${mbtiCardHtml(r.data, { compact: false, isMe: p.me, showAxes: true, showPeers: true })}`;
  wireMbtiCards(box, r.data, p.me);
}

async function paintFirePairs(view, p) {
  const [{ flameSvg, pairBadge }, { petArt }, r] = await Promise.all([import('../core/fire.js'), import('../core/pet.js'), rpc('fire_pairs', { p_emp: p.emp_id })]);
  const box = $('#pfFire', view);
  if (!box || !r.ok || (!r.data.items.length && !p.me)) return;
  box.hidden = false;
  box.innerHTML = `<p class="card-title">${flameSvg(null, 18)} ${L('คู่ไฟแชท', 'Chat fire pairs')}<span class="muted small">${L(`ไฟสะสม ${num(r.data.total)} ดวง`, `${num(r.data.total)} fires earned`)}</span></p>
    ${r.data.items.length ? `<div class="fire-pairs">${r.data.items.map((x) => `<a class="fire-pair" href="#/people/${encodeURIComponent(x.emp_id)}">
        ${avatar(x.avatar, x.name, 40)}<span class="grow"><b class="ellipsis">${esc(x.nick_th || x.name)}</b>
        <small style="color:${esc(x.tier?.color || '#ff7a1a')}">${esc(L(x.tier?.name_th || '', x.tier?.name_en || x.tier?.name_th || ''))}</small></span>
        ${x.pet && x.pet.stage !== 'egg' ? `<span class="fire-pair-pet" title="${esc(x.pet.name || L('น้องกระต่ายของคู่', 'Pair bunny'))}">${petArt(x.pet, 30)}</span>` : ''}
        ${pairBadge(x.tier, 26) || flameSvg(x.tier, 22)}<b class="fire-n">${num(x.count)}</b></a>`).join('')}</div>`
      : `<p class="muted small" style="margin:0">${L('ยังไม่มีคู่ไฟ — แชทกับเพื่อนทุกวัน (เว้นวันอาทิตย์) 3 วันติดเพื่อจุดไฟ', 'No fire pairs yet — chat with a friend 3 days in a row (Sundays skipped) to light one')}</p>`}`;
}
