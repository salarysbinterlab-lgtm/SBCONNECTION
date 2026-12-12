// js/views/chat.js — แชทข้อความล้วน: ห้องทีม (แผนก) + คุยสองคน · ไฟแชท + น้องกระต่ายประจำคู่ (คุยสองคน) · แชร์ข่าว/ภารกิจ (+ไฟโบนัส)
// ดึงข้อความใหม่ทุก 4 วิ (เฉพาะห้องที่เปิด) เงียบนานค่อยๆ ห่างเป็น 6 → 10 วิ มีข้อความใหม่กลับมา 4 วิ · รายการห้องทุก 60 วิ · แอปอยู่เบื้องหลัง = หยุด · ข้อความในแอปเก็บ 3 วัน (ย้อนหลังทั้งหมดอยู่ใน Sheet)
import { rpc, requestId } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { L, esc, icon, avatar, time, date, ago, presenceText, report, empty, toast, modal, $ } from '../core/ui.js';
import { fireChip, fireInfo, flameSvg } from '../core/fire.js';
import { mountPet, petLineHtml, petArt } from '../core/pet.js';
import { go } from '../core/router.js';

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

  view.innerHTML = `<div class="page" style="padding-bottom:0"><div class="card chat ${room ? 'in-room' : ''}" id="chat">
    <div class="rooms"><div class="search"><a class="btn block sm" href="#/team/search">${icon('plus', 16)} ${L('เริ่มแชทใหม่', 'New chat')}</a></div><div id="rooms"><div class="skel" style="margin:12px"></div></div></div>
    <div class="thread" id="thread">${room ? '' : `<div class="empty" style="margin:auto">${icon('chat', 40)}<p>${L('เลือกห้องแชททางซ้าย', 'Pick a conversation')}</p></div>`}</div>
  </div></div>`;

  const paintRooms = () => {
    $('#rooms', view).innerHTML = rooms.length ? rooms.map((r) => `<div class="room ${r.room === room ? 'on' : ''}" data-room="${esc(r.room)}">
        ${r.kind === 'team' ? `<span class="av brand-ic" style="--s:44px">${icon('users', 22)}</span>` : avatar(r.avatar, r.title, 44, r.presence)}
        <div class="grow"><div class="row"><b class="ellipsis grow">${esc(r.kind === 'team' ? L('ทีม ', 'Team ') + (S.prefs.lang === 'en' && r.title_en ? r.title_en : r.title || '') : r.title)}</b>${fireChip(r.fire)}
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

  const msgHtml = (m, prev) => {
    const day = new Date(m.at).toDateString();
    const sep = !prev || new Date(prev.at).toDateString() !== day ? `<div class="day-sep">${date(m.at)}</div>` : '';
    if (m.kind === 'pet') return sep + petLineHtml(m);   // บรรทัดระบบของน้อง (ทั้งคู่เห็นเหมือนกัน)
    const same = prev && prev.kind !== 'pet' && prev.sender === m.sender && (new Date(m.at) - new Date(prev.at)) < 5 * 60e3 && !sep;
    return `${sep}<div class="msg ${m.me ? 'me' : ''}" data-id="${m.id}">${m.me ? '' : same ? '<span style="width:30px"></span>' : avatar(m.avatar, m.name, 30)}
      <div>${!m.me && !same && room?.startsWith('dept:') ? `<div class="meta">${esc(m.nick_th || m.name)}</div>` : ''}
      ${m.share ? shareCard(m) : `<div class="bubble">${esc(m.body).replace(/#\/news\/(\d+)/g, (_, id) => `<a href="#/news/${id}" class="chat-link">${L('เปิดอ่านข่าว', 'Open news')} →</a>`)}</div>`}<div class="meta" style="${m.me ? 'text-align:right' : ''}">${time(m.at)}</div></div></div>`;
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
    if (atBottom || items.some((m) => m.me)) box.scrollTop = box.scrollHeight;
  };
  const poll = async () => {
    if (!room || busy || document.hidden) return false;
    busy = true;
    const r = await rpc('chat_messages', { p_room: room, p_after_id: lastId || null });
    busy = false;
    if (!r.ok || !view.isConnected) return false;
    const nw = r.data.items.filter((m) => m.id > lastId); append(nw);
    if (nw.some((m) => !m.me || m.kind === 'pet')) { loadFire(); loadRooms(); }
    return nw.length > 0;
  };
  // ความถี่ปรับเอง: มีข้อความ = 4 วิ · เงียบ ~25 วิ = 6 วิ · เงียบ ~1 นาที = 10 วิ
  let quiet = 0, pollT = 0, alive = true;
  const nextDelay = () => (quiet < 6 ? 4000 : quiet < 12 ? 6000 : 10000);
  const loop = async () => {
    if (!alive) return;
    const got = await poll().catch(() => false);
    quiet = got ? 0 : quiet + 1;
    if (alive) pollT = setTimeout(loop, nextDelay());
  };
  const kick = () => { quiet = 0; clearTimeout(pollT); if (alive) pollT = setTimeout(loop, 300); };
  const onVis = () => { if (!document.hidden) { kick(); loadRooms(); } };
  document.addEventListener('visibilitychange', onVis);

  const openRoom = async () => {
    let saved = {}; try { saved = JSON.parse(sessionStorage.getItem('sbc_room_' + room) || '{}'); } catch {}
    const info = rooms.find((r) => r.room === room) || saved;
    const title = info.kind === 'team' || room.startsWith('dept:') ? L('ทีม ', 'Team ') + (info.title || '') : info.title || L('แชท', 'Chat');
    $('#thread', view).innerHTML = `<div class="thread-head">
        <a class="icon-btn" href="#/chat" aria-label="back">${icon('left')}</a>
        ${room.startsWith('dept:') ? `<span class="av brand-ic" style="--s:40px">${icon('users', 20)}</span>` : avatar(info.avatar, info.title || '?', 40, info.presence)}
        <div class="grow"><b>${esc(title)}</b><br><small class="muted">${room.startsWith('dept:') ? L('ทุกคนในแผนก', 'Everyone in your department') : presenceText(info.presence)}</small></div>
        ${room.startsWith('dm:') ? `<button class="fire-head" id="fireHead" data-fire aria-label="${L('ไฟแชท', 'Chat fire')}"></button>` : ''}</div>
      <div class="msgs" id="msgs"><div class="view-loading" style="min-height:120px"><div class="spinner"></div></div></div>
      <div class="chat-note">${L('ข้อความในแอปแสดงย้อนหลัง 3 วัน', 'Messages are kept in the app for 3 days')}</div>
      <form class="composer-bar" id="send">${room.startsWith('dm:') ? `<button type="button" class="icon-btn share-open" id="shareBtn" title="${L('แชร์ข่าว/ภารกิจ ให้เพื่อน (+ไฟโบนัส)', 'Share news / a mission (+bonus fire)')}" aria-label="${L('แชร์', 'Share')}">${icon('plus', 20)}</button>` : ''}<textarea class="input" id="txt" maxlength="1000" rows="1" placeholder="${L('พิมพ์ข้อความ…', 'Type a message…')}"></textarea>
        <button class="btn primary" aria-label="send" style="width:46px;padding:0">${icon('send', 18)}</button></form>`;
    msgs = []; lastId = 0; fire = null; paintFire();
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
    box.scrollTop = box.scrollHeight;
    const txt = $('#txt', view);
    if (!txt) return;
    txt.focus();
    txt.addEventListener('input', () => { txt.style.height = 'auto'; txt.style.height = Math.min(140, txt.scrollHeight) + 'px'; });
    txt.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#send', view).requestSubmit(); } });
    $('#send', view).addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = txt.value.trim();
      if (!body) return;
      const btn = e.target.querySelector('button'); btn.disabled = true;
      const s = await rpc('chat_send', { p_room: room, p_body: body, p_request_id: requestId() });
      btn.disabled = false;
      if (!report(s)) return;
      txt.value = ''; txt.style.height = '';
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
    const sh = e.target.closest('[data-share]'); if (sh) return openShare(sh);
    if (e.target.closest('#shareBtn')) return sharePick();
    if (e.target.closest('[data-fire]')) { if (fire) openFire(); return; }
    const r = e.target.closest('[data-room]');
    if (r) go('chat/' + encodeURIComponent(r.dataset.room));
  });

  await loadRooms();
  if (room) await openRoom();
  pollT = setTimeout(loop, 4000);
  timers.push(setInterval(() => { if (!document.hidden) loadRooms(); }, 60000));
  return () => { alive = false; clearTimeout(pollT); document.removeEventListener('visibilitychange', onVis); timers.forEach(clearInterval); pet?.destroy(); };
}
