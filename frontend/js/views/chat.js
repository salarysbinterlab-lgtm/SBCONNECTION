// js/views/chat.js — แชทข้อความล้วน: ห้องทีม (แผนก) + คุยสองคน
// ดึงข้อความใหม่ทุก 4 วิ (เฉพาะห้องที่เปิด) · รายการห้องทุก 15 วิ · ข้อความในแอปเก็บ 3 วัน (ย้อนหลังทั้งหมดอยู่ใน Sheet)
import { rpc, requestId } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { L, esc, icon, avatar, time, date, ago, presenceText, report, empty, $ } from '../core/ui.js';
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

  view.innerHTML = `<div class="page" style="padding-bottom:0"><div class="card chat ${room ? 'in-room' : ''}" id="chat">
    <div class="rooms"><div class="search"><a class="btn block sm" href="#/team/search">${icon('plus', 16)} ${L('เริ่มแชทใหม่', 'New chat')}</a></div><div id="rooms"><div class="skel" style="margin:12px"></div></div></div>
    <div class="thread" id="thread">${room ? '' : `<div class="empty" style="margin:auto">${icon('chat', 40)}<p>${L('เลือกห้องแชททางซ้าย', 'Pick a conversation')}</p></div>`}</div>
  </div></div>`;

  const paintRooms = () => {
    $('#rooms', view).innerHTML = rooms.length ? rooms.map((r) => `<div class="room ${r.room === room ? 'on' : ''}" data-room="${esc(r.room)}">
        ${r.kind === 'team' ? `<span class="av brand-ic" style="--s:44px">${icon('users', 22)}</span>` : avatar(r.avatar, r.title, 44, r.presence)}
        <div class="grow"><div class="row"><b class="ellipsis grow">${esc(r.kind === 'team' ? L('ทีม ', 'Team ') + (S.prefs.lang === 'en' && r.title_en ? r.title_en : r.title || '') : r.title)}</b>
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
    const same = prev && prev.sender === m.sender && (new Date(m.at) - new Date(prev.at)) < 5 * 60e3 && !sep;
    return `${sep}<div class="msg ${m.me ? 'me' : ''}" data-id="${m.id}">${m.me ? '' : same ? '<span style="width:30px"></span>' : avatar(m.avatar, m.name, 30)}
      <div>${!m.me && !same && room?.startsWith('dept:') ? `<div class="meta">${esc(m.nick_th || m.name)}</div>` : ''}
      <div class="bubble">${esc(m.body).replace(/#\/news\/(\d+)/g, (_, id) => `<a href="#/news/${id}" class="chat-link">${L('เปิดอ่านข่าว', 'Open news')} →</a>`)}</div><div class="meta" style="${m.me ? 'text-align:right' : ''}">${time(m.at)}</div></div></div>`;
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
    if (!room || busy || document.hidden) return;
    busy = true;
    const r = await rpc('chat_messages', { p_room: room, p_after_id: lastId || null });
    busy = false;
    if (r.ok && view.isConnected) append(r.data.items.filter((m) => m.id > lastId));
  };

  const openRoom = async () => {
    let saved = {}; try { saved = JSON.parse(sessionStorage.getItem('sbc_room_' + room) || '{}'); } catch {}
    const info = rooms.find((r) => r.room === room) || saved;
    const title = info.kind === 'team' || room.startsWith('dept:') ? L('ทีม ', 'Team ') + (info.title || '') : info.title || L('แชท', 'Chat');
    $('#thread', view).innerHTML = `<div class="thread-head">
        <a class="icon-btn" href="#/chat" aria-label="back">${icon('left')}</a>
        ${room.startsWith('dept:') ? `<span class="av brand-ic" style="--s:40px">${icon('users', 20)}</span>` : avatar(info.avatar, info.title || '?', 40, info.presence)}
        <div class="grow"><b>${esc(title)}</b><br><small class="muted">${room.startsWith('dept:') ? L('ทุกคนในแผนก', 'Everyone in your department') : presenceText(info.presence)}</small></div></div>
      <div class="msgs" id="msgs"><div class="view-loading" style="min-height:120px"><div class="spinner"></div></div></div>
      <div class="chat-note">${L('ข้อความในแอปแสดงย้อนหลัง 3 วัน', 'Messages are kept in the app for 3 days')}</div>
      <form class="composer-bar" id="send"><textarea class="input" id="txt" maxlength="1000" rows="1" placeholder="${L('พิมพ์ข้อความ…', 'Type a message…')}"></textarea>
        <button class="btn primary" aria-label="send" style="width:46px;padding:0">${icon('send', 18)}</button></form>`;
    msgs = []; lastId = 0;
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
      await poll();
      loadRooms();
    });
    S.badges.chat = Math.max(0, (S.badges.chat || 0) - (info.unread || 0)); emit('badges');
  };

  view.addEventListener('click', (e) => {
    const r = e.target.closest('[data-room]');
    if (r) go('chat/' + encodeURIComponent(r.dataset.room));
  });

  await loadRooms();
  if (room) await openRoom();
  timers.push(setInterval(poll, 4000), setInterval(loadRooms, 15000));
  return () => timers.forEach(clearInterval);
}
