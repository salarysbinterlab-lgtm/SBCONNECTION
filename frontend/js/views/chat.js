// js/views/chat.js — แชทข้อความล้วน: ห้องทีม (แผนก) + คุยสองคน · ไฟแชท + น้องกระต่ายประจำคู่ (คุยสองคน) · แชร์ข่าว/ภารกิจ (+ไฟโบนัส)
// ดึงข้อความใหม่ทุก 4 วิ (เฉพาะห้องที่เปิด) เงียบนานค่อยๆ ห่างเป็น 6 → 10 วิ มีข้อความใหม่กลับมา 4 วิ · รายการห้องทุก 60 วิ · แอปอยู่เบื้องหลัง = หยุด · ข้อความในแอปเก็บ 3 วัน (ย้อนหลังทั้งหมดอยู่ใน Sheet)
import { rpc, requestId, uploadImage } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { L, esc, icon, avatar, time, date, ago, presenceText, report, empty, toast, modal, confirmBox, shrinkImage, $ } from '../core/ui.js';
import { fireChip, fireInfo, flameSvg } from '../core/fire.js';
import { mountPet, petLineHtml, petArt } from '../core/pet.js';
import { go } from '../core/router.js';
import { STICKERS, stickerSvg, deptColor } from '../core/stickers.js';
import { pickGame } from '../core/gamepick.js';
// #0117: ปุ่ม 🎮 ชวนเล่นเกม → การ์ดคำท้าในแชท (สถานะสด · รับแล้วเข้าเกมทั้งคู่)

// #0113: อ่านแล้ว · กำลังพิมพ์… · ธีมแชทต่อห้อง 10 แบบ (ทั้งห้องเห็น) · อีโมจิ · สติกเกอร์น้องกระต่าย SB · กล่องพิมพ์ไม่มีแถบเลื่อนจนกว่าจะยาว
// ชื่อธีมต้องตรงกับ sbc.chat_theme_name (043) · [ไทย, อังกฤษ, สีตัวอย่าง (พื้น, กรอบข้อความของเรา)]
export const CHAT_THEMES = () => [
  [L('SB มิ้นต์', 'SB mint'), '#eef6f6', '#00c3b3'], [L('กรมท่า', 'Navy'), '#111821', '#00c3b3'], [L('ส้มพระอาทิตย์', 'Sunset'), '#ffe7cf', '#ff7a1a'],
  [L('ซากุระ', 'Sakura'), '#ffeaf3', '#ec4899'], [L('ทะเล', 'Ocean'), '#d9f3ff', '#0284c7'], [L('ป่าสน', 'Pine'), '#e6f4e8', '#15803d'],
  [L('ลาเวนเดอร์', 'Lavender'), '#f1ecff', '#7c3aed'], [L('ลายแล็บ', 'Lab'), '#eefaf8', '#0f766e'], [L('กลางคืนดาวระยิบ', 'Starry night'), '#0b1026', '#6366f1'],
  [L('ลายน้องกระต่าย', 'Bunny'), '#f3fffc', '#14b8a6'],
];
const EMOJI = () => [
  ['😊', L('หน้ายิ้ม', 'Smileys'), '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 🤗 🤭 🤫 🤔 😐 😑 😶 🙄 😏 😴 😪 😮 😲 😳 🥺 😢 😭 😤 😡 🤯 😱 🥳 😎 🤓 🫡 🤝'],
  ['👍', L('มือ', 'Hands'), '👍 👎 👌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🖐️ 👋 🤚 👏 🙌 👐 🤲 🙏 💪 ✍️ 🫶'],
  ['❤️', L('หัวใจ', 'Hearts'), '❤️ 🧡 💛 💚 💙 💜 🤍 🖤 🤎 💕 💞 💓 💗 💖 💘 💝 💯 ✨ ⭐ 🌟 🔥 🎉 🎊 🏆 🥇 🎁'],
  ['🍜', L('อาหาร', 'Food'), '☕ 🧋 🍵 🥤 🍜 🍲 🍛 🍣 🍱 🍙 🍚 🍞 🥐 🍕 🍔 🍟 🌭 🍗 🥗 🍰 🎂 🍩 🍪 🍫 🍦 🍉 🍓 🍌 🥭 🥕'],
  ['🧪', L('งาน/แล็บ', 'Work & lab'), '🧪 🧫 🧬 🔬 🥼 🧯 💊 🩺 📊 📈 📉 📋 📌 📎 📝 📁 📅 ⏰ ⌛ 💻 🖥️ 📱 ☎️ 📧 ✅ ❌ ⚠️ ❓ 💡 🔔'],
  ['🐰', L('สัตว์', 'Animals'), '🐰 🐇 🐶 🐱 🐭 🐹 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🐤 🦄 🐝 🦋 🐢 🐙 🐬 🐳'],
];
const RECENT_KEY = 'sbc_emoji_recent';
const recentEmoji = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; } };
const pushRecent = (e) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([e, ...recentEmoji().filter((x) => x !== e)].slice(0, 24))); } catch { /* */ } };

export default async function chat(view, a, b) {
  // #/chat/with/<emp> → เปิดห้อง DM แล้วเปลี่ยนเส้นทาง
  if (a === 'with' && b) {
    const r = await rpc('chat_open', { p_with: b });
    if (report(r)) { try { sessionStorage.setItem('sbc_room_' + r.data.room, JSON.stringify(r.data)); } catch {} location.replace('#/chat/' + encodeURIComponent(r.data.room)); } else go('chat');
    return;
  }
  let room = a || null;
  let rooms = [];
  let lastId = 0;
  let timers = [];
  let busy = false;
  let pet = null;   // น้องกระต่ายประจำคู่ (เฉพาะห้องคุยสองคน)
  let theme = 0, bgUrl = '', typingNames = [], seen = null, typingSent = 0, panelTab = 'emoji', emoCat = 0;
  const inv = new Map(); let invGo = 0;   // สถานะการ์ดคำท้า (id → ข้อมูล)

  // #0120: มือถือเปิดห้องแชท = เต็มจอแบบ Messenger (ไม่มีหัวแอป/แถบเมนูล่างบัง · กล่องพิมพ์ติดล่าง · ขยับตามคีย์บอร์ด)
  const fullOn = () => {
    if (!room) return;
    document.body.classList.add('chat-full');
    const vv = window.visualViewport;
    // iOS: คีย์บอร์ดขึ้น/ลง = จอเตี้ยลง → ถ้าเดิมอยู่ข้อความล่าสุด ให้คงอยู่ข้อความล่าสุด (ไม่ไหลขึ้น) · #0123
    const nearEnd = () => { const b = $('#msgs', view); return !b || b.scrollHeight - b.scrollTop - b.clientHeight < 120; };
    const toEnd = () => { const b = $('#msgs', view); if (b) b.scrollTop = b.scrollHeight; };
    const fit = () => {
      const stick = nearEnd(), h = vv ? vv.height : innerHeight, top = vv ? vv.offsetTop : 0;
      document.documentElement.style.setProperty('--chat-h', h + 'px'); document.documentElement.style.setProperty('--chat-top', top + 'px');
      if (stick) { toEnd(); requestAnimationFrame(toEnd); }
    };
    // แตะช่องพิมพ์: iOS เลื่อนหน้าเองระหว่างคีย์บอร์ดเด้ง → ดึงกลับไปข้อความล่าสุดหลังคีย์บอร์ดขึ้นเสร็จ
    const onFocus = (e) => { if (e.target?.id !== 'txt' || !nearEnd()) return; [60, 250, 500].forEach((ms) => setTimeout(() => { window.scrollTo(0, 0); toEnd(); }, ms)); };
    view.addEventListener('focusin', onFocus);
    fit(); vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit); addEventListener('resize', fit);
    fullOff = () => { view.removeEventListener('focusin', onFocus); document.body.classList.remove('chat-full'); vv?.removeEventListener('resize', fit); vv?.removeEventListener('scroll', fit); removeEventListener('resize', fit); };
  };
  let fullOff = () => {};
  view.innerHTML = `<div class="page" style="padding-bottom:0"><div class="card chat ${room ? 'in-room' : ''}" id="chat">
    <div class="rooms"><div class="search"><a class="btn block sm" href="#/team/search">${icon('plus', 16)} ${L('เริ่มแชทใหม่', 'New chat')}</a></div><div id="rooms"><div class="skel" style="margin:12px"></div></div></div>
    <div class="thread" id="thread">${room ? '' : `<div class="empty" style="margin:auto">${icon('chat', 40)}<p>${L('เลือกห้องแชททางซ้าย', 'Pick a conversation')}</p></div>`}</div>
  </div></div>`;

  const paintRooms = () => {
    $('#rooms', view).innerHTML = rooms.length ? rooms.map((r) => `<div class="room ${r.room === room ? 'on' : ''} ${r.starred ? 'starred' : ''}" data-room="${esc(r.room)}">
        ${r.kind === 'team' ? `<span class="av brand-ic" style="--s:44px">${icon('users', 22)}</span>` : avatar(r.avatar, r.title, 44, r.presence)}
        <div class="grow"><div class="row">${r.starred ? `<span class="room-star" title="${L('ปักหมุดไว้', 'Pinned')}">★</span>` : ''}<b class="ellipsis grow">${esc(r.kind === 'team' ? L('ทีม ', 'Team ') + (S.prefs.lang === 'en' && r.title_en ? r.title_en : r.title || '') : r.title)}</b>${fireChip(r.fire)}
          <small class="muted">${r.last_at ? ago(r.last_at) : ''}</small></div>
          <div class="row"><span class="last ellipsis grow">${r.last_body ? esc((r.last_sender === S.me.emp_id ? L('คุณ: ', 'You: ') : '') + r.last_body) : L('ยังไม่มีข้อความ', 'No messages yet')}</span>
          ${r.unread ? `<span class="badge inline">${r.unread}</span>` : ''}</div></div></div>`).join('')
      : empty(L('ยังไม่มีห้องแชท', 'No chats yet'), 'chat');
  };
  const loadRooms = async () => {
    const r = await rpc('chat_rooms');
    if (!r.ok || !view.isConnected) return;
    rooms = r.data.items;
    paintRooms();
  };

  const bubbleInner = (m) => {
    if (m.deleted) return `<div class="bubble unsent">🚫 ${L('ยกเลิกข้อความแล้ว', 'Message unsent')}</div>`;
    if (m.share) return shareCard(m);
    if (m.meta?.sticker) return `<div class="sticker" title="${esc(m.body)}">${stickerSvg(m.meta.sticker, { scarf: deptColor(m), size: 128 })}</div>`;
    return `<div class="bubble">${esc(m.body).replace(/#\/news\/(\d+)/g, (_, id) => `<a href="#/news/${id}" class="chat-link">${L('เปิดอ่านข่าว', 'Open news')} →</a>`)}${m.edited_at ? `<span class="msg-ed">(${L('แก้ไขแล้ว', 'edited')})</span>` : ''}</div>`;
  };
  const msgActions = (m) => {
    if (!m.me || m.kind !== 'text' || m.deleted) return '';
    const canEdit = !m.share && !m.meta?.sticker;
    return `<span class="msg-acts">${canEdit ? `<button type="button" class="msg-ab" data-medit="${m.id}" title="${L('แก้ไขข้อความ', 'Edit')}">✎</button>` : ''}<button type="button" class="msg-ab" data-muns="${m.id}" title="${L('ยกเลิกข้อความ', 'Unsend')}">↶</button></span>`;
  };
  const msgHtml = (m, prev) => {
    const day = new Date(m.at).toDateString();
    const sep = !prev || new Date(prev.at).toDateString() !== day ? `<div class="day-sep">${date(m.at)}</div>` : '';
    if (m.kind === 'pet' && m.meta?.ev === 'cg_invite') return sep + cgCardHtml(m);
    if (m.kind === 'pet' && m.meta?.ev === 'mg_invite') return sep + mgCardHtml(m);
    if (m.kind === 'pet' && m.meta?.ev === 'game_invite') return sep + giCardHtml(m);
    if (m.kind === 'pet') return sep + petLineHtml(m);   // บรรทัดระบบของน้อง (ทั้งคู่เห็นเหมือนกัน)
    const same = prev && prev.kind !== 'pet' && prev.sender === m.sender && (new Date(m.at) - new Date(prev.at)) < 5 * 60e3 && !sep;
    return `${sep}<div class="msg ${m.me ? 'me' : ''}" data-id="${m.id}">${m.me ? '' : same ? '<span style="width:30px"></span>' : avatar(m.avatar, m.name, 30, '', m.sender)}
      <div>${!m.me && !same && room?.startsWith('dept:') ? `<div class="meta" data-person="${esc(m.sender)}" style="cursor:pointer">${esc(m.nick_th || m.name)}</div>` : ''}
      <div class="msg-body">${bubbleInner(m)}</div><div class="meta" style="${m.me ? 'text-align:right' : ''}">${msgActions(m)}${time(m.at)}</div></div></div>`;
  };
  // การ์ดข่าว/ภารกิจที่แชร์ · ฝั่งรับเห็น "+ไฟ" ถ้ายังไม่เปิดและเป็นของวันนี้
  const shareCard = (m) => {
    const sh = m.share, isNews = sh.kind === 'news', can = !m.me && !sh.opened && sh.today;
    return `<button class="share-card ${sh.kind}" data-share="${sh.id}" data-kind="${sh.kind}" data-ref="${sh.ref_id}">
      <span class="share-ic">${icon(isNews ? 'news' : 'target', 20)}</span>
      <span class="grow"><small>${isNews ? L('แชร์ข่าวบริษัท', 'Shared company news') : L('ชวนทำภารกิจ', 'Mission invite')}</small><b>${esc(sh.title || '')}</b>
        <em>${m.me ? (sh.opened ? L('เพื่อนเปิดแล้ว ✓', 'Opened ✓') : L('รอเพื่อนเปิด', 'Not opened yet'))
          : can ? (isNews ? L(`เปิดอ่าน รับไฟโบนัส`, 'Read for a bonus fire') : L('ส่งงานวันนี้ รับไฟโบนัส', 'Submit today for a bonus fire')) : L('เปิดดู', 'Open')}</em></span>
      ${can ? `<span class="share-bonus">${flameSvg(null, 16)}+</span>` : icon('right', 16)}</button>`;
  };
  let fire = null;
  const paintFire = () => {
    const box = $('#fireHead', view); if (!box) return;
    box.innerHTML = fire && fire.show ? fireChip(fire, 20) : fire && fire.count ? `<span class="fire-chip dim">${flameSvg(null, 18, true)}<b>${fire.count}</b></span>` : `<span class="fire-chip ghost">${flameSvg(null, 18, true)}</span>`;
    box.title = L('ไฟแชท — กดดูกติกา', 'Chat fire — tap for rules');
  };
  const loadFire = async () => {
    if (!room?.startsWith('dm:')) return;
    const r = await rpc('chat_fire', { p_room: room });
    if (r.ok && view.isConnected) { fire = r.data; paintFire(); pet?.update(fire); }
  };
  let msgs = [];
  const append = (items) => {
    const box = $('#msgs', view); if (!box) return;
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    const html = items.map((m, i) => msgHtml(m, i ? items[i - 1] : msgs[msgs.length - 1])).join('');
    msgs = msgs.concat(items);
    if (items.length) { lastId = items[items.length - 1].id; box.querySelector('.empty')?.remove(); box.insertAdjacentHTML('beforeend', html); }
    if (items.some((m) => m.meta?.ev === 'cg_invite')) refreshInv();
    if (items.some((m) => m.meta?.ev === 'mg_invite')) refreshMg();
    if (items.some((m) => m.meta?.ev === 'game_invite')) refreshGi();
    if (atBottom || items.some((m) => m.me)) box.scrollTop = box.scrollHeight;
  };
  const poll = async () => {
    if (!room || busy || document.hidden) return false;
    busy = true;
    const r = await rpc('chat_messages', { p_room: room, p_after_id: lastId || null });
    busy = false;
    if (!r.ok || !view.isConnected) return false;
    const nw = r.data.items.filter((m) => m.id > lastId); append(nw);
    extras(r.data);
    if ([...inv.values()].some((x) => x.status === 'pending')) refreshInv();
    if (nw.some((m) => !m.me || m.kind === 'pet')) { loadFire(); loadRooms(); }
    return nw.length > 0;
  };
  // ความถี่ปรับเอง: มีข้อความ = 4 วิ · เงียบ ~25 วิ = 6 วิ · เงียบ ~1 นาที = 10 วิ
  let quiet = 0, pollT = 0, alive = true;
  const nextDelay = () => (typingNames.length || Date.now() - typingSent < 8000 ? 2000 : quiet < 6 ? 3000 : quiet < 12 ? 6000 : 10000);
  const loop = async () => {
    if (!alive) return;
    const got = await poll().catch(() => false);
    quiet = got ? 0 : quiet + 1;
    if (alive) pollT = setTimeout(loop, nextDelay());
  };
  const kick = () => { quiet = 0; clearTimeout(pollT); if (alive) pollT = setTimeout(loop, 300); };
  const onVis = () => { if (!document.hidden) { kick(); loadRooms(); } };
  document.addEventListener('visibilitychange', onVis);

  const joinGolf = async (btn) => {
    btn.disabled = true;
    const r = await rpc('mg_join', { p_code: btn.dataset.mgjoin });
    if (!r.ok) { btn.disabled = false; return toast(r.th || r.code, 'err'); }
    location.hash = '#/golf/' + r.data.id;
  };

  // ── การ์ดชวนเล่นมินิกอล์ฟ (#0136) ──
  // ต่างจากการ์ดแครอทตรงที่ไม่มีสถานะรอตอบ/ปฏิเสธ เพราะกอล์ฟมี "ห้อง" อยู่จริงแล้ว
  // การ์ดเป็นแค่ทางลัดเข้าห้อง ใครกดก็เข้า ถ้าเต็มก็บอกว่าเต็ม
  const mgCardHtml = (m) => `<div class="mg-cinv" data-mginv="${m.meta.game}"><div class="mg-cinv-in">
      <span class="mg-cinv-ic">⛳</span><div class="grow"><b>${esc(m.meta.name || m.name)}</b> ${L('ชวนเล่นมินิกอล์ฟ SB', 'invites you to Mini Golf SB')}
      <small class="muted">${esc(m.meta.course || '')} · ${L('รหัส', 'code')} ${esc(m.meta.code || '')} · ${time(m.at)}</small>
      <div class="mg-cinv-st"><span class="muted small">…</span></div></div></div></div>`;
  const paintMg = (x) => {
    const el = $(`[data-mginv="${x.game}"] .mg-cinv-st`, view); if (!el) return;
    el.innerHTML = x.mine ? `<a class="btn sm primary" href="#/golf/${x.game}">${L('กลับเข้าห้อง', 'Back to room')} →</a>`
      : x.status === 'wait' && x.n < x.maxp ? `<button class="btn sm primary" data-mgjoin="${esc(x.code)}">⛳ ${L('เข้าร่วม', 'Join')} (${x.n}/${x.maxp})</button>`
      : x.status === 'wait' ? `<span class="tag warn">${L('ห้องเต็มแล้ว', 'Room full')} (${x.n}/${x.maxp})</span>`
      : x.status === 'live' ? `<span class="tag">${L('เริ่มเล่นไปแล้ว', 'Already started')}</span>`
      : `<span class="tag">${L('ห้องปิดแล้ว', 'Room closed')}</span>`;
  };
  const refreshMg = async () => {
    const ids = [...view.querySelectorAll('[data-mginv]')].map((x) => Number(x.dataset.mginv));
    if (!ids.length) return;
    const r = await rpc('mg_room_status', { p_ids: ids }, { fresh: true });
    if (!r.ok || !view.isConnected) return;
    r.data.items.forEach(paintMg);
  };

  // ── การ์ดเชิญเล่นเกมรวมศูนย์ทั้ง 4 เกม (#0250 Game Hub Phase 3) ──
  const GI_IC = { uno: '🃏', golf: '⛳', labmystery: '🕵️', carrot: '🥕' };
  const GI_NM = { uno: 'SB UNO 4D', golf: 'มินิกอล์ฟ SB', labmystery: 'Lab Mystery 3D', carrot: 'กระต่ายปาแครอท' };
  const giCardHtml = (m) => {
    const g = m.meta.game || 'uno';
    return `<div class="gi-cinv gi-${esc(g)}" data-giinv="${m.meta.invite_id}"><div class="gi-cinv-in">
      <span class="gi-cinv-ic">${GI_IC[g] || '🎮'}</span><div class="grow">
        <b>${esc(m.meta.name || m.name)}</b> ${L('ชวนเล่น', 'invites you to')} <b>${esc(GI_NM[g] || g)}</b>
        <small class="muted">${esc(m.meta.title || '')} · #${esc(m.meta.code || '')} · ${time(m.at)}</small>
        <div class="gi-cinv-st"><span class="muted small">…</span></div>
      </div></div></div>`;
  };
  const paintGi = (x) => {
    const el = $(`[data-giinv="${x.id}"] .gi-cinv-st`, view); if (!el) return;
    const mins = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    el.innerHTML = x.mine && x.route
      ? `<a class="btn sm primary" href="#/${esc(x.route)}">${L('กลับเข้าห้อง', 'Back to room')} (${x.n}/${x.maxp}) →</a>`
      : x.can_accept
        ? `<button class="btn sm primary" data-giacc="${x.id}">🚀 ${L('เข้าร่วมห้อง', 'Join')} (${x.n}/${x.maxp})</button>${x.open ? '' : `<button class="btn sm" data-gidec="${x.id}">${L('ไม่รับ', 'Decline')}</button>`}`
        : x.status === 'pending' && x.n >= x.maxp ? `<span class="tag warn">${L('ห้องเต็มแล้ว', 'Room full')} (${x.n}/${x.maxp})</span>`
        : x.status === 'pending' ? `<span class="tag warn">⏳ ${L('รอเพื่อนเข้าห้อง', 'Waiting')} ${mins(x.left)} (${x.n}/${x.maxp})</span>`
        : x.status === 'accepted' ? `<span class="tag ok">✅ ${L('เข้าร่วมแล้ว', 'Joined')}</span>`
        : x.status === 'declined' ? `<span class="tag bad">❌ ${L('ไม่รับคำเชิญ', 'Declined')}</span>`
        : x.status === 'live' ? `<span class="tag">${L('เริ่มเกมไปแล้ว', 'Already started')}</span>`
        : `<span class="tag">⌛ ${L('ห้องปิดหรือหมดเวลาแล้ว', 'Closed / Expired')}</span>`;
  };
  const refreshGi = async () => {
    const ids = [...view.querySelectorAll('[data-giinv]')].map((x) => Number(x.dataset.giinv)).filter(Boolean);
    if (!ids.length) return;
    const r = await rpc('game_invite_status', { p_ids: ids });
    if (!r.ok || !view.isConnected) return;
    (r.data?.items || []).forEach(paintGi);
  };

  // ── การ์ดคำท้าเกม ──
  const cgSizeTxt = (sz) => (Number(sz) === 1 ? L('สนามกลาง 🔥', 'Medium 🔥') : Number(sz) === 2 ? L('สนามใหญ่ 🔥', 'Large 🔥') : L('สนามปกติ', 'Normal'));
  const cgCardHtml = (m) => `<div class="cg-cinv ${m.me ? 'me' : ''}" data-cginv="${m.meta.invite}"><div class="cg-cinv-in">
      <span class="cg-cinv-ic">🥕</span><div class="grow"><b>${esc(m.meta.name || m.name)}</b> ${m.meta.open ? L('สร้างห้องกระต่ายปาแครอท!', 'created a Carrot Toss room!') : L('ชวนเล่นกระต่ายปาแครอท!', 'invites you to Carrot Toss!')}
      <small class="muted">${esc(cgSizeTxt(m.meta.size))} · ${time(m.at)}</small><div class="cg-cinv-st"><span class="muted small">…</span></div></div></div></div>`;
  const paintInv = (x) => {
    const el = $(`[data-cginv="${x.id}"] .cg-cinv-st`, view); if (!el) return;
    const mins = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    el.innerHTML = x.status === 'pending'
      ? (x.can_accept ? `<button class="btn sm primary" data-cgacc="${x.id}">🥕 ${L('เข้าร่วมห้อง', 'Join room')}</button>${x.open ? '' : `<button class="btn sm" data-cgdec="${x.id}">${L('ไม่รับ', 'Decline')}</button>`}`
        : x.mine ? `<span class="tag warn">⏳ ${L('Waiting player join', 'Waiting')} ${mins(x.left)}</span><button class="btn sm ghost" data-cgcan="${x.id}">${L('ยกเลิก', 'Cancel')}</button>` : `<span class="tag warn">⏳ ${mins(x.left)}</span>`)
      : x.status === 'accepted' ? `<span class="tag ok">✅ ${x.to ? L(`${x.to.nick || x.to.name} เข้าร่วมแล้ว`, `${x.to.nick || x.to.name} joined`) : L('เข้าร่วมแล้ว', 'Joined')}</span>${x.game ? `<a class="btn sm primary" href="#/carrot/${x.game}">${L('เข้าเกม', 'Enter game')} →</a>` : ''}`
      : x.status === 'declined' ? `<span class="tag bad">❌ ${L('ไม่รับ', 'Declined')}</span>`
      : x.status === 'cancelled' ? `<span class="tag">🚫 ${L('ยกเลิกแล้ว', 'Cancelled')}</span>` : `<span class="tag">⌛ ${L('หมดเวลา', 'Expired')}</span>`;
  };
  const refreshInv = async (force = false) => {
    const ids = [...view.querySelectorAll('[data-cginv]')].map((x) => Number(x.dataset.cginv)).filter((id) => force || !inv.has(id) || inv.get(id).status === 'pending' || (inv.get(id).status === 'accepted' && inv.get(id).game));
    if (!ids.length) return;
    const r = await rpc('cg_invite_status', { p_ids: ids }); if (!r.ok || !view.isConnected) return;
    r.data.items.forEach((x) => {
      const old = inv.get(x.id); inv.set(x.id, x); paintInv(x);
      // คนชวน: เพื่อนรับแล้ว → เข้าเกมเลย (ครั้งเดียว)
      if (x.mine && x.status === 'accepted' && x.game && old?.status === 'pending' && invGo !== x.game) { invGo = x.game; toast(L('เพื่อนเข้าร่วมแล้ว! เข้าเกม…', 'Player joined! Entering…'), 'ok'); (() => { try { sessionStorage.setItem('cg_from', location.hash); } catch { /* */ } })(); go('carrot/' + x.game); }
    });
  };
  // หน้าต่าง Waiting player join with me สำหรับกระต่ายปาแครอท (รอเพื่อนกดเข้าร่วมจากแชท)
  const waitCarrotJoin = (invId, size, vsName) => {
    const w = document.createElement('div');
    w.className = 'cg-wait';
    w.innerHTML = `<div class="cg-wait-box">
      <div class="cg-spin">🥕</div>
      <h3>${L('Waiting player join with me…', 'Waiting player join with me…')}</h3>
      <p class="muted small">${L(`รอ ${vsName} กดเข้าร่วมจากห้องแชท`, `Waiting for ${vsName} to join from chat`)} · <b>${esc(cgSizeTxt(size))}</b></p>
      <b id="cgWl">5:00</b>
      <div class="row" style="gap:8px;margin-top:8px">
        <button type="button" class="btn sm ghost" id="cgWHide">${L('พับลงไปคุยแชทต่อ', 'Hide to chat')}</button>
        <button type="button" class="btn sm" id="cgWCan">${L('ยกเลิกห้อง', 'Cancel room')}</button>
      </div></div>`;
    document.body.appendChild(w);
    let tm = null;
    const close = () => { clearInterval(tm); w.remove(); };
    w.querySelector('#cgWHide').onclick = close;
    w.querySelector('#cgWCan').onclick = async () => {
      await rpc('cg_invite_cancel', { p_id: invId });
      close(); refreshInv(true);
      toast(L('ยกเลิกห้องแล้ว', 'Room cancelled'));
    };
    const tickWait = async () => {
      if (!w.isConnected || !view.isConnected) return close();
      const r = await rpc('cg_invite_status', { p_ids: [invId] });
      const x = r.ok ? r.data.items?.[0] : null;
      if (!x) return;
      const el = w.querySelector('#cgWl');
      if (el) el.textContent = `${Math.floor(x.left / 60)}:${String(x.left % 60).padStart(2, '0')}`;
      if (x.status === 'accepted' && x.game) {
        close();
        if (invGo !== x.game) {
          invGo = x.game;
          toast(L('เพื่อนเข้าร่วมแล้ว! เข้าเกม…', 'Player joined! Entering…'), 'ok');
          try { sessionStorage.setItem('cg_from', location.hash); } catch { /* */ }
          go('carrot/' + x.game);
        }
      } else if (x.status !== 'pending') {
        close(); refreshInv(true);
        toast(x.status === 'declined' ? L('เพื่อนไม่สะดวกเล่นตอนนี้', 'Declined') : L('หมดเวลารอแล้ว', 'Timed out'));
      }
    };
    tm = setInterval(tickWait, 1200);
    tickWait();
  };
  const inviteGame = async () => {
    const info = rooms.find((r) => r.room === room) || {};
    const vsName = room.startsWith('dm:') ? info.title || '' : L('เพื่อนในห้อง', 'your team');
    let record = null;
    if (room.startsWith('dm:') && info.other) { const h = await rpc('cg_history', { p_opp: info.other }); if (h.ok) record = { wins: h.data.wins, losses: h.data.losses }; }
    const g = await pickGame({ vs: vsName, open: room.startsWith('dept:'), record });
    if (!g) return;
    if (g === 'carrot') {
      let sz = 0;
      const okCreate = await modal({
        title: '🥕 ' + L('สร้างห้องกระต่ายปาแครอท — เลือกด่าน', 'Create Carrot Toss Room — Pick Stage'),
        body: `<p class="muted small" style="margin:0 0 10px">${L('เลือกขนาดสนามก่อนสร้างห้อง แล้วส่งคำเชิญลงแชท', 'Choose field size before creating room and inviting in chat')}</p>
          <div class="stack" id="cgSzPick" style="gap:8px">
            <button type="button" class="btn primary" data-sz="0">🌿 ${L('สนามปกติ (ใกล้ · ไอเทมพื้นฐาน 4 ชิ้น)', 'Normal Field (Classic · 4 items)')}</button>
            <button type="button" class="btn" data-sz="1">🔥 ${L('สนามกลาง (กว้างขึ้น + ลูกไฟทะลุลม)', 'Medium Field (Wider + Fireball)')}</button>
            <button type="button" class="btn" data-sz="2">🏔️ ${L('สนามใหญ่ (ระยะไกลสุด + ลูกไฟทะลุลม)', 'Large Field (Longest + Fireball)')}</button>
          </div>`,
        onOpen: (mm) => mm.querySelector('#cgSzPick').addEventListener('click', (e) => {
          const b = e.target.closest('[data-sz]'); if (!b) return;
          sz = Number(b.dataset.sz);
          mm.querySelectorAll('[data-sz]').forEach((x) => x.classList.toggle('primary', x === b));
        }),
        actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('สร้างห้อง & ชวนเล่น', 'Create Room & Invite'), kind: 'primary', value: true }],
      });
      if (!okCreate) return;
      const r = await rpc('cg_chat_invite', { p_room: room, p_size: sz });
      if (!report(r, L('สร้างห้องแล้ว — รอเพื่อนเข้าร่วม', 'Room created — waiting for player'))) return;
      await poll(); kick();
      waitCarrotJoin(r.data.id, sz, vsName);
      return;
    }
    if (g === 'golf') {
      let maxp = room.startsWith('dm:') ? 2 : 4, tsec = 25;
      const okGolf = await modal({
        title: '⛳ ' + L('สร้างห้องมินิกอล์ฟ SB (สุ่ม 5 ด่าน)', 'Create Mini Golf Room (Random 5 Holes)'),
        body: `<p class="muted small" style="margin:0 0 10px">🎲 ${L('ระบบจะสุ่ม 5 ด่านไม่ซ้ำจากทุกสนาม (ปนกันทั้งง่ายและท้าทาย) แล้วส่งการ์ดชวนลงแชท', 'Deals 5 random holes from all stages mixed together and posts an invite in chat')}</p>
          <div class="row" style="gap:10px">
            <label class="f grow"><span>${L('จำนวนผู้เล่นสูงสุด', 'Max players')}</span>
              <select class="input" id="mgP"><option value="2" ${maxp === 2 ? 'selected' : ''}>2 ${L('คน', 'players')}</option><option value="3">3 ${L('คน', 'players')}</option><option value="4" ${maxp === 4 ? 'selected' : ''}>4 ${L('คน', 'players')}</option></select></label>
            <label class="f grow"><span>${L('เวลาต่อตา', 'Turn timer')}</span>
              <select class="input" id="mgT"><option value="15">15 ${L('วิ', 's')}</option><option value="25" selected>25 ${L('วิ', 's')}</option><option value="40">40 ${L('วิ', 's')}</option></select></label>
          </div>`,
        actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: '🎲 ' + L('สร้างห้อง & ชวนในแชท', 'Create Room & Invite'), kind: 'primary', run: (mm) => {
          maxp = Number(mm.querySelector('#mgP').value);
          tsec = Number(mm.querySelector('#mgT').value);
          return true;
        } }],
      });
      if (!okGolf) return;
      const cr = await rpc('mg_create', { p_course: 0, p_max: maxp, p_sec: tsec });
      if (!report(cr)) return;
      const invR = await rpc('game_invite_send', {
        p_game: 'golf', p_game_id: cr.data.id,
        p_to_emp: room.startsWith('dm:') && info.other ? info.other : null,
        p_chat_room: room,
      });
      if (!report(invR, L('สร้างห้องและส่งคำชวนแล้ว (แชท + แจ้งเตือน + Pop-up)!', 'Room created & invited!'))) return;
      try { sessionStorage.setItem('mg_from', location.hash); } catch { /* */ }
      go('golf/' + cr.data.id);
      return;
    }
    if (g === 'mystery') {
      const cr = await rpc('lm_create', { p_max: room.startsWith('dm:') ? 6 : 8, p_imp: 1, p_bots: true });
      if (!report(cr)) return;
      await rpc('game_invite_send', {
        p_game: 'labmystery', p_game_id: cr.data.id,
        p_to_emp: room.startsWith('dm:') && info.other ? info.other : null,
        p_chat_room: room,
      });
      toast(L(`สร้างห้อง Lab Mystery #${cr.data.code} และส่งคำเชิญแล้ว!`, `Lab Mystery #${cr.data.code} created & invited!`), 'ok');
      go('labmystery/' + cr.data.id);
      return;
    }
    if (g === 'uno') {
      const cr = await rpc('uno_create', { p_max: room.startsWith('dm:') ? 2 : 4, p_bots: true, p_stack: true, p_r70: false, p_sb_wild: true, p_sec: 20 });
      if (!report(cr)) return;
      await rpc('game_invite_send', {
        p_game: 'uno', p_game_id: cr.data.id,
        p_to_emp: room.startsWith('dm:') && info.other ? info.other : null,
        p_chat_room: room,
      });
      toast(L(`สร้างห้อง SB UNO #${cr.data.code} และส่งคำเชิญแล้ว!`, `SB UNO #${cr.data.code} created & invited!`), 'ok');
      go('uno/' + cr.data.id);
    }
  };

  // ── ธีม + ภาพพื้นหลังห้อง · กำลังพิมพ์ · อ่านแล้ว ──
  const applyTheme = () => {
    const th = $('#thread', view); if (!th) return;
    th.className = th.className.replace(/\bcth-\d\b/g, '').trim() + ` cth-${theme}`;
    th.classList.toggle('cth-dark', theme === 1 || theme === 8);
    th.classList.toggle('has-bg', !!bgUrl);
    const ms = $('#msgs', view);
    if (ms) ms.style.backgroundImage = bgUrl ? `url('${String(bgUrl).replace(/'/g, '%27')}')` : '';
  };
  const patchUpdates = (list) => {
    if (!list?.length) return;
    const box = $('#msgs', view); if (!box) return;
    list.forEach((u) => {
      const m = msgs.find((x) => x.id === u.id); if (!m) return;
      if (m.deleted === u.deleted && m.body === u.body && m.edited_at === u.edited_at) return;
      m.deleted = u.deleted; m.body = u.body; m.edited_at = u.edited_at;
      const el = box.querySelector(`.msg[data-id="${m.id}"]`); if (!el) return;
      const b = el.querySelector('.msg-body'); if (b) b.innerHTML = bubbleInner(m);
      if (m.deleted) el.querySelector('.msg-acts')?.remove();
    });
  };
  const paintTyping = () => {
    const el = $('#typing', view); if (!el) return;
    el.hidden = !typingNames.length;
    el.innerHTML = typingNames.length ? `<span class="tdots"><i></i><i></i><i></i></span> ${esc(typingNames.slice(0, 3).join(', '))}${typingNames.length > 3 ? ' +' + (typingNames.length - 3) : ''} ${L('กำลังพิมพ์…', typingNames.length > 1 ? 'are typing…' : 'is typing…')}` : '';
  };
  const paintSeen = () => {
    const box = $('#msgs', view); if (!box) return;
    box.querySelectorAll('.seen').forEach((x) => x.remove());
    if (!seen) return;
    if (room.startsWith('dm:')) {
      const mine = msgs.filter((m) => m.me && m.kind === 'text' && m.id <= (seen.upto || 0));
      const last = mine[mine.length - 1]; if (!last) return;
      box.querySelector(`.msg[data-id="${last.id}"] > div`)?.insertAdjacentHTML('beforeend', `<div class="seen">✓✓ ${L('อ่านแล้ว', 'Seen')} ${seen.at ? time(seen.at) : ''}</div>`);
    } else if (seen.msg && seen.count) {
      box.querySelector(`.msg[data-id="${seen.msg}"] > div`)?.insertAdjacentHTML('beforeend', `<button class="seen link" data-readers="${seen.msg}">✓✓ ${L(`อ่านแล้ว ${seen.count} คน`, `Seen by ${seen.count}`)}</button>`);
    }
  };
  function extras(d) {
    let dirty = false;
    if (typeof d.theme === 'number' && d.theme !== theme) { theme = d.theme; dirty = true; }
    const nextBg = d.bg || '';
    if (nextBg !== bgUrl) { bgUrl = nextBg; dirty = true; }
    if (dirty) applyTheme();
    patchUpdates(d.updates);
    typingNames = d.typing || []; paintTyping();
    seen = d.seen || null; paintSeen();
  }
  const sendTyping = () => { if (Date.now() - typingSent < 3000) return; typingSent = Date.now(); rpc('chat_typing', { p_room: room }); kick(); };
  const fitTxt = (t) => { if (!t.value) { t.style.height = ''; t.style.overflowY = 'hidden'; return; } t.style.height = 'auto'; const h = Math.min(140, t.scrollHeight); t.style.height = h + 'px'; t.style.overflowY = t.scrollHeight > 140 ? 'auto' : 'hidden'; };
  const insertAt = (t, str) => { const a = t.selectionStart ?? t.value.length, b = t.selectionEnd ?? t.value.length; t.value = t.value.slice(0, a) + str + t.value.slice(b); t.selectionStart = t.selectionEnd = a + str.length; fitTxt(t); t.focus(); };
  const panelHtml = () => {
    if (panelTab === 'sticker') return `<div class="ce-stickers">${STICKERS.map(([c, th, en]) => `<button type="button" class="ce-st" data-st="${c}" title="${esc(L(th, en))}">${stickerSvg(c, { scarf: deptColor(S.me), size: 78 })}</button>`).join('')}</div>`;
    const rec = recentEmoji(), cats = EMOJI();
    const list = emoCat === -1 ? rec : cats[emoCat][2].split(' ');
    return `<div class="ce-cats">${rec.length ? `<button type="button" data-ec="-1" class="${emoCat === -1 ? 'on' : ''}" title="${L('ใช้บ่อย', 'Recent')}">🕘</button>` : ''}${cats.map(([ic, nm], i) => `<button type="button" data-ec="${i}" class="${emoCat === i ? 'on' : ''}" title="${esc(nm)}">${ic}</button>`).join('')}</div>
      <div class="ce-grid">${list.map((e) => `<button type="button" data-emo="${e}">${e}</button>`).join('')}</div>`;
  };
  const togglePanel = (tab) => {
    const pn = $('#cePanel', view); if (!pn) return;
    if (!pn.hidden && panelTab === tab) { pn.hidden = true; return; }
    panelTab = tab; if (emoCat === -1 && !recentEmoji().length) emoCat = 0;
    pn.hidden = false; pn.querySelector('.ce-body').innerHTML = panelHtml();
    pn.querySelectorAll('[data-ptab]').forEach((b) => b.classList.toggle('on', b.dataset.ptab === panelTab));
  };
  const pickTheme = async () => {
    if (room.startsWith('dept:') && (S.me.role || 'user') === 'user') return toast(L('ธีมห้องแผนก เปลี่ยนได้เฉพาะหัวหน้า/HR/แอดมิน', 'Only leads/HR/admins can change the team room theme'), 'info');
    await modal({ title: L('🎨 ธีมและภาพพื้นหลังแชท (ทั้งห้องเห็น)', '🎨 Chat theme & wallpaper (shared)'), wide: true,
      body: `<div class="cth-bg-bar">
          <button type="button" class="btn sm primary" id="bgUp">${icon('upload', 15)} ${L('อัปโหลดภาพพื้นหลังแชท', 'Upload wallpaper')}</button>
          ${bgUrl ? `<button type="button" class="btn sm ghost" id="bgDel">${L('ลบภาพพื้นหลัง', 'Remove wallpaper')}</button>` : ''}
          <small class="muted">${L('1 ห้อง 1 ไฟล์ · อัปใหม่จะเขียนทับภาพเดิม ไม่กินพื้นที่', '1 file per room · new upload replaces the old one')}</small>
        </div>
        <div class="cth-grid">${CHAT_THEMES().map(([nm, bg, me], i) => `<button type="button" class="cth-pick cth-${i} ${i === theme ? 'on' : ''}" data-th="${i}">
          <span class="cth-prev"><i class="o"></i><i class="m" style="background:${me}"></i></span><b>${esc(nm)}</b></button>`).join('')}</div>`,
      actions: [{ label: L('ปิด', 'Close'), value: null }],
      onOpen: (m) => m.addEventListener('click', async (e) => {
        if (e.target.closest('#bgUp')) {
          const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
          inp.onchange = async () => {
            const f = inp.files?.[0]; if (!f) return;
            const btn = m.querySelector('#bgUp'); btn.disabled = true; btn.textContent = L('กำลังอัปโหลด…', 'Uploading…');
            const small = await shrinkImage(f, 1400, 0.82);
            const up = await uploadImage(small, 'chatbg', { ref_type: 'chat_room', ref_id: room });
            if (!report(up)) { btn.disabled = false; btn.textContent = L('อัปโหลดภาพพื้นหลังแชท', 'Upload wallpaper'); return; }
            const sr = await rpc('chat_bg_set', { p_room: room, p_file_id: up.data.file_id });
            btn.disabled = false;
            if (!report(sr, L('เปลี่ยนภาพพื้นหลังแล้ว — ทั้งห้องเห็น', 'Wallpaper updated for everyone'))) return;
            bgUrl = sr.data.bg || up.data.url || ''; applyTheme(); m.querySelector('[data-x]')?.click(); await poll(); kick();
          };
          inp.click(); return;
        }
        if (e.target.closest('#bgDel')) {
          const sr = await rpc('chat_bg_set', { p_room: room, p_file_id: null });
          if (!report(sr, L('ลบภาพพื้นหลังแล้ว', 'Wallpaper removed'))) return;
          bgUrl = ''; applyTheme(); m.querySelector('[data-x]')?.click(); await poll(); kick(); return;
        }
        const b = e.target.closest('[data-th]'); if (!b || b.disabled) return;
        b.disabled = true;
        const r = await rpc('chat_theme_set', { p_room: room, p_theme: Number(b.dataset.th) });
        b.disabled = false;
        if (!report(r, L('เปลี่ยนธีมแล้ว — ทั้งห้องเห็น', 'Theme changed for everyone'))) return;
        theme = r.data.theme; applyTheme(); m.querySelector('[data-x]')?.click(); await poll(); kick();
      }) });
  };

  const openRoom = async () => {
    let saved = {}; try { saved = JSON.parse(sessionStorage.getItem('sbc_room_' + room) || '{}'); } catch {}
    const info = rooms.find((r) => r.room === room) || saved;
    const title = info.kind === 'team' || room.startsWith('dept:') ? L('ทีม ', 'Team ') + (info.title || '') : info.title || L('แชท', 'Chat');
    const dmOther = room.startsWith('dm:') ? (info.other || room.split(':').slice(1).find((x) => x !== S.me.emp_id) || '') : '';
    $('#thread', view).innerHTML = `<div class="thread-head">
        <a class="icon-btn" href="#/chat" aria-label="back">${icon('left')}</a>
        ${room.startsWith('dept:') ? `<span class="av brand-ic" style="--s:40px">${icon('users', 20)}</span>` : avatar(info.avatar, info.title || '?', 40, info.presence, dmOther)}
        <div class="grow" ${dmOther ? `data-person="${esc(dmOther)}" style="cursor:pointer"` : ''}><b>${esc(title)}</b><br><small class="muted">${room.startsWith('dept:') ? L('ทุกคนในแผนก', 'Everyone in your department') : presenceText(info.presence)}</small></div>
        <button class="icon-btn cth-btn" id="thBtn" title="${L('ธีมและภาพพื้นหลังแชท', 'Chat theme & wallpaper')}" aria-label="${L('ธีมแชท', 'Chat theme')}">🎨</button>
        ${room.startsWith('dm:') ? `<button class="fire-head" id="fireHead" data-fire aria-label="${L('ไฟแชท', 'Chat fire')}"></button>` : ''}</div>
      <div class="msgs" id="msgs"><div class="view-loading" style="min-height:120px"><div class="spinner"></div></div></div>
      <div class="typing" id="typing" hidden></div>
      <div class="chat-note">${L('ข้อความในแอปแสดงย้อนหลัง 3 วัน', 'Messages are kept in the app for 3 days')}</div>
      <div class="ce-panel" id="cePanel" hidden><div class="ce-tabs"><button type="button" data-ptab="emoji">😊 ${L('อีโมจิ', 'Emoji')}</button><button type="button" data-ptab="sticker">🐰 ${L('สติกเกอร์', 'Stickers')}</button></div><div class="ce-body"></div></div>
      <form class="composer-bar" id="send">${room.startsWith('dm:') ? `<button type="button" class="icon-btn share-open" id="shareBtn" title="${L('แชร์ข่าว/ภารกิจ ให้เพื่อน (+ไฟโบนัส)', 'Share news / a mission (+bonus fire)')}" aria-label="${L('แชร์', 'Share')}">${icon('plus', 20)}</button>` : ''}<button type="button" class="icon-btn ce-open" data-panel="emoji" title="${L('อีโมจิ', 'Emoji')}" aria-label="${L('อีโมจิ', 'Emoji')}">😊</button><button type="button" class="icon-btn ce-open" id="cgBtn" title="${L('ชวนเล่นเกม', 'Play a game')}" aria-label="${L('ชวนเล่นเกม', 'Play a game')}">🎮</button><button type="button" class="icon-btn ce-open" data-panel="sticker" title="${L('สติกเกอร์', 'Stickers')}" aria-label="${L('สติกเกอร์', 'Stickers')}">🐰</button><textarea class="input" id="txt" maxlength="1000" rows="1" placeholder="${L('พิมพ์ข้อความ…', 'Type a message…')}"></textarea>
        <button class="btn primary" aria-label="send" style="width:46px;padding:0">${icon('send', 18)}</button></form>`;
    msgs = []; lastId = 0; fire = null; paintFire(); inv.clear(); theme = 0; bgUrl = ''; typingNames = []; seen = null; applyTheme();
    pet?.destroy(); pet = null;
    if (room.startsWith('dm:')) {
      pet = mountPet($('#thread', view), $('#msgs', view), { room, partner: info.title || '', onChange: () => { loadFire(); poll(); } });
      pet.el.hidden = true;   // รอข้อมูลไฟก่อนค่อยโผล่
    }
    loadFire();
    const r = await rpc('chat_messages', { p_room: room });
    if (!view.isConnected) return;
    if (!r.ok) { report(r); return go('chat'); }
    const box = $('#msgs', view);
    if (!box) return;
    box.innerHTML = r.data.items.length ? '' : empty(L('เริ่มคุยกันเลย', 'Say hello!'), 'chat');
    append(r.data.items);
    extras(r.data);
    box.scrollTop = box.scrollHeight;
    const txt = $('#txt', view);
    if (!txt) return;
    txt.focus();
    fitTxt(txt);
    txt.addEventListener('input', () => { fitTxt(txt); if (txt.value.trim()) sendTyping(); });
    txt.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#send', view).requestSubmit(); } });
    $('#send', view).addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = txt.value.trim();
      if (!body) return;
      const btn = e.target.querySelector('button'); btn.disabled = true;
      const s = await rpc('chat_send', { p_room: room, p_body: body, p_request_id: requestId() });
      btn.disabled = false;
      if (!report(s)) return;
      txt.value = ''; fitTxt(txt); typingSent = 0; $('#cePanel', view).hidden = true;
      await poll(); kick();
      loadRooms(); loadFire();
    });
    S.badges.chat = Math.max(0, (S.badges.chat || 0) - (info.unread || 0)); emit('badges');
  };

  // แชร์ข่าว/ภารกิจ (เฉพาะคุยสองคน)
  const sharePick = async () => {
    const o = await rpc('chat_share_options'); if (!report(o)) return;
    const row = (k, x) => `<button class="pick-row" data-pk="${k}" data-pid="${x.id}">${icon(k === 'news' ? 'news' : 'target', 18)}<span class="grow ellipsis">${esc(S.prefs.lang === 'en' && x.title_en ? x.title_en : x.title)}</span>${k === 'mission' && x.points ? `<small class="muted">+${x.points}</small>` : x.at ? `<small class="muted">${ago(x.at)}</small>` : ''}</button>`;
    let done = false;
    await modal({ title: L('แชร์ให้เพื่อน', 'Share with your friend'), body: `<p class="muted small" style="margin:0 0 10px">${L(`เพื่อนเปิดอ่านข่าว หรือส่งงานภารกิจวันนี้ = ไฟโบนัส +${fire?.bonus || 2} (วันละครั้งต่อคู่)`, `Friend reads it / submits the mission today = +${fire?.bonus || 2} bonus fire (once a day)`)}</p>
      <p class="card-title">${icon('news', 16)} ${L('ข่าวบริษัท', 'Company news')}</p><div class="pick-list">${o.data.news.map((x) => row('news', x)).join('') || `<p class="muted small">${L('ยังไม่มีข่าว', 'No news')}</p>`}</div>
      <p class="card-title" style="margin-top:12px">${icon('target', 16)} ${L('ภารกิจ', 'Missions')}</p><div class="pick-list">${o.data.missions.map((x) => row('mission', x)).join('') || `<p class="muted small">${L('ไม่มีภารกิจที่เปิดอยู่', 'No open missions')}</p>`}</div>`,
      onOpen: (m) => m.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-pk]'); if (!b || done) return;
        done = true; b.disabled = true;
        const r = await rpc('chat_share', { p_room: room, p_kind: b.dataset.pk, p_ref: Number(b.dataset.pid) });
        if (report(r, L('แชร์แล้ว', 'Shared'))) { m.querySelector('[data-x]')?.click(); await poll(); loadRooms(); } else done = false;
      }) });
  };
  const openShare = async (b) => {
    const r = await rpc('chat_share_open', { p_id: Number(b.dataset.share) });
    if (!report(r)) return;
    const d = r.data;
    if (d.result === 'added') toast(L(`ได้ไฟโบนัส +${fire?.bonus || 2} 🔥`, `Bonus fire +${fire?.bonus || 2} 🔥`));
    else if (d.result === 'pending') toast(L('ไฟโบนัสรออยู่ — ส่งข้อความหาเพื่อนวันนี้ด้วยนะ', 'Bonus waiting — send your friend a message today too'));
    else if (d.result === 'mission') toast(L('ส่งงานภารกิจนี้วันนี้ เพื่อรับไฟโบนัส', 'Submit this mission today for a bonus fire'));
    go(d.kind === 'news' ? 'news/' + d.ref_id : 'missions');
  };
  // หน้าต่างไฟ: น้องกระต่ายของคู่นี้ยืนข้างไฟ
  const openFire = () => {
    const info = rooms.find((x) => x.room === room) || {};
    fireInfo(fire, info.title || '', petArt(fire.pet, 78));
  };
  view.addEventListener('click', (e) => {
    const meEdit = e.target.closest('[data-medit]');
    if (meEdit) {
      const mid = Number(meEdit.dataset.medit), m = msgs.find((x) => x.id === mid);
      if (!m || m.deleted) return;
      modal({
        title: L('แก้ไขข้อความ', 'Edit message'),
        body: `<textarea class="input" id="edMsg" rows="3" maxlength="1000">${esc(m.body)}</textarea>`,
        actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (el) => {
          const nb = el.querySelector('#edMsg').value.trim();
          if (!nb) { toast(L('ข้อความว่างไม่ได้', 'Message cannot be empty'), 'bad'); return false; }
          const r = await rpc('chat_edit', { p_msg_id: mid, p_body: nb });
          if (!report(r, L('แก้ไขข้อความแล้ว', 'Message edited'))) return false;
          patchUpdates([{ id: mid, body: r.data.body, edited_at: r.data.edited_at, deleted: false }]);
          return true;
        } }],
      });
      return;
    }
    const meUns = e.target.closest('[data-muns]');
    if (meUns) {
      const mid = Number(meUns.dataset.muns);
      confirmBox(L('ยกเลิกข้อความนี้?', 'Unsend this message?'), L('ข้อความจะหายไปจากหน้าแชทของทุกคน', 'This message will be removed for everyone in the chat'), L('ยกเลิกข้อความ', 'Unsend'), 'danger').then(async (ok) => {
        if (!ok) return;
        const r = await rpc('chat_unsend', { p_msg_id: mid });
        if (!report(r, L('ยกเลิกข้อความแล้ว', 'Message unsent'))) return;
        patchUpdates([{ id: mid, body: '', edited_at: null, deleted: true }]);
      });
      return;
    }
    const sh = e.target.closest('[data-share]'); if (sh) return openShare(sh);
    if (e.target.closest('#thBtn')) return pickTheme();
    const mgj = e.target.closest('[data-mgjoin]');
    if (mgj) { joinGolf(mgj); return; }
    const gia = e.target.closest('[data-giacc]'), gid = e.target.closest('[data-gidec]');
    if (gia || gid) {
      const btn = gia || gid;
      btn.disabled = true;
      rpc('game_invite_respond', { p_invite_id: Number(btn.dataset.giacc || btn.dataset.gidec), p_accept: !!gia }).then((r) => {
        if (!report(r)) { refreshGi(); return; }
        if (r.data?.accepted && r.data?.route) go(r.data.route);
        else refreshGi();
      });
      return;
    }
    if (e.target.closest('#cgBtn')) return inviteGame();
    const ca = e.target.closest('[data-cgacc]'), cd = e.target.closest('[data-cgdec]'), cc = e.target.closest('[data-cgcan]');
    if (ca || cd) {
      (ca || cd).disabled = true;
      rpc('cg_invite_answer', { p_id: Number((ca || cd).dataset.cgacc || (ca || cd).dataset.cgdec), p_accept: !!ca }).then((r) => {
        if (!report(r)) { refreshInv(true); return; }
        if (r.data.accepted) { try { sessionStorage.setItem('cg_from', location.hash); } catch { /* */ } go('carrot/' + r.data.game); } else refreshInv(true);
      });
      return;
    }
    if (cc) { cc.disabled = true; rpc('cg_invite_cancel', { p_id: Number(cc.dataset.cgcan) }).then(() => refreshInv(true)); return; }
    const po = e.target.closest('[data-panel]'); if (po) return togglePanel(po.dataset.panel);
    const pt = e.target.closest('[data-ptab]'); if (pt) { panelTab = pt.dataset.ptab; const pn = $('#cePanel', view); pn.querySelector('.ce-body').innerHTML = panelHtml(); pn.querySelectorAll('[data-ptab]').forEach((b) => b.classList.toggle('on', b === pt)); return; }
    const ec = e.target.closest('[data-ec]'); if (ec) { emoCat = Number(ec.dataset.ec); $('#cePanel .ce-body', view).innerHTML = panelHtml(); return; }
    const em = e.target.closest('[data-emo]'); if (em) { pushRecent(em.dataset.emo); insertAt($('#txt', view), em.dataset.emo); return; }
    const stb = e.target.closest('[data-st]');
    if (stb) {
      stb.disabled = true;
      rpc('chat_sticker', { p_room: room, p_code: stb.dataset.st, p_request_id: requestId() }).then(async (s) => {
        stb.disabled = false; if (!report(s)) return;
        $('#cePanel', view).hidden = true; typingSent = 0; await poll(); kick(); loadRooms(); loadFire();
      });
      return;
    }
    const rd = e.target.closest('[data-readers]');
    if (rd) {
      rpc('chat_readers', { p_room: room, p_msg_id: Number(rd.dataset.readers) }).then((x) => { if (!report(x)) return;
        modal({ title: L(`อ่านแล้ว ${x.data.items.length} คน`, `Seen by ${x.data.items.length}`), body: `<div class="readers">${x.data.items.map((p) => `<div class="row" style="gap:10px;padding:6px 0">${avatar(p.avatar, p.name, 32)}<b class="grow">${esc(p.name)}</b><small class="muted">${p.at ? time(p.at) : ''}</small></div>`).join('')}</div>`,
          actions: [{ label: L('ปิด', 'Close'), value: null }] }); });
      return;
    }
    if (e.target.closest('#shareBtn')) return sharePick();
    if (e.target.closest('[data-fire]')) { if (fire) openFire(); return; }
    const r = e.target.closest('[data-room]');
    if (r) go('chat/' + encodeURIComponent(r.dataset.room));
  });

  await loadRooms();
  if (room) await openRoom();
  pollT = setTimeout(loop, 4000);
  timers.push(setInterval(() => { if (!document.hidden) loadRooms(); }, 60000));
  fullOn();
  return () => { fullOff(); alive = false; clearTimeout(pollT); document.removeEventListener('visibilitychange', onVis); timers.forEach(clearInterval); pet?.destroy(); };
}
