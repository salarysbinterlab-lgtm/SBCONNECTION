// js/core/voice_mesh.js — 🎤 เสียงคุยสด P2P (WebRTC) ใช้ร่วมกัน: My Room + บริษัท SB (#0304)
//   • เปิดไมค์ = ส่งเสียง · ปิดไมค์ก็ยัง "ได้ยิน" คนที่เปิดไมค์อยู่ (รับอย่างเดียว)
//   • ปิดเสียง (ลำโพง) / ปรับความดัง 0–100% · จำค่าไว้ในเครื่อง (localStorage 'sbc.voice')
//   • ในแมพ: ได้ยินเฉพาะคนใกล้ (ส่ง dist มา) · ยิ่งไกลยิ่งเบา · ต่อพร้อมกันไม่เกิน maxPeers คน
//   ส่งสัญญาณผ่าน send(to, payload) / poll(after) ของแต่ละที่ (บ้าน = room_voice_* · แมพ = map_voice_*)
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
const KEY = 'sbc.voice';

export function loadVoicePrefs() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return { vol: Number.isFinite(v.vol) ? Math.min(1, Math.max(0, v.vol)) : 0.8, muted: !!v.muted }; } catch { return { vol: 0.8, muted: false }; }
}
function savePrefs(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ไม่เป็นไร */ } }

export function createVoiceMesh({ myEmp, send, poll, maxPeers = 8, hearDist = 14, pollMs = 1500, startAfter = 0 } = {}) {
  const prefs = loadVoicePrefs();
  let stream = null, micOn = false, alive = true, lastSig = startAfter, pollTm = 0, polling = false, people = [];
  let ctx = null;
  const peers = new Map(); // emp → { pc, sid, key, audio, gain, ice[], dist }
  const sidNew = () => Math.random().toString(36).slice(2, 10);

  function audioCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch { ctx = null; }
    return ctx;
  }
  /** ต้องเรียกจากการแตะของผู้ใช้ (เบราว์เซอร์ให้เล่นเสียงหลังแตะเท่านั้น) */
  function unlock() { const c = audioCtx(); if (c && c.state === 'suspended') c.resume().catch(() => {}); for (const p of peers.values()) p.audio?.play?.().catch(() => {}); }

  const distGain = (d) => (d == null ? 1 : Math.max(0, Math.min(1, 1.15 - d / hearDist)));
  function applyVolume(p) {
    const v = prefs.muted ? 0 : prefs.vol * distGain(p.dist);
    if (p.gain) p.gain.gain.value = v; else if (p.audio) { p.audio.muted = v <= 0.001; try { p.audio.volume = Math.min(1, v); } catch { /* iOS อ่านอย่างเดียว */ } }
  }
  function closePeer(emp) {
    const p = peers.get(emp); if (!p) return;
    try { p.pc.close(); } catch { /* */ }
    try { p.src?.disconnect(); p.gain?.disconnect(); } catch { /* */ }
    if (p.audio) { p.audio.srcObject = null; p.audio.remove(); }
    peers.delete(emp);
  }
  function makePeer(emp, sid, key) {
    closePeer(emp);
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const p = { pc, sid, key, t0: performance.now(), audio: null, gain: null, src: null, ice: [], dist: people.find((x) => x.emp_id === emp)?.dist };
    pc.ontrack = (e) => {
      const st = e.streams?.[0] || new MediaStream([e.track]);
      if (!p.audio) { p.audio = document.createElement('audio'); p.audio.autoplay = true; p.audio.playsInline = true; p.audio.style.display = 'none'; document.body.appendChild(p.audio); }
      p.audio.srcObject = st;
      const c = audioCtx();
      if (c && !p.gain) {
        try { p.src = c.createMediaStreamSource(st); p.gain = c.createGain(); p.src.connect(p.gain); p.gain.connect(c.destination); p.audio.muted = true; } catch { p.gain = null; }
      }
      applyVolume(p);
      p.audio.play().catch(() => {});
    };
    pc.onicecandidate = (e) => { if (e.candidate && alive) send(emp, { t: 'ice', sid, c: e.candidate }).catch(() => {}); };
    if (micOn && stream) stream.getTracks().forEach((tr) => pc.addTrack(tr, stream));
    else pc.addTransceiver('audio', { direction: 'recvonly' });
    peers.set(emp, p);
    return p;
  }
  const keyOf = (p) => `${p.mic_on ? 1 : 0}${micOn ? 1 : 0}`;
  const iStart = (p) => (micOn && p.mic_on ? myEmp < p.emp_id : micOn);
  async function call(person) {
    const p = makePeer(person.emp_id, sidNew(), keyOf(person));
    try {
      const offer = await p.pc.createOffer();
      await p.pc.setLocalDescription(offer);
      await send(person.emp_id, { t: 'offer', sid: p.sid, sdp: offer });
    } catch { closePeer(person.emp_id); }
  }
  async function onSignal(s) {
    const m = s.payload || {}, from = s.from_emp;
    try {
      if (m.t === 'offer') {
        const who = people.find((x) => x.emp_id === from);
        if (!who && !micOn) return;
        const p = makePeer(from, m.sid, who ? keyOf(who) : '1' + (micOn ? 1 : 0));
        await p.pc.setRemoteDescription(new RTCSessionDescription(m.sdp));
        for (const c of p.ice.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
        const ans = await p.pc.createAnswer();
        await p.pc.setLocalDescription(ans);
        await send(from, { t: 'answer', sid: m.sid, sdp: ans });
      } else if (m.t === 'answer') {
        const p = peers.get(from); if (!p || p.sid !== m.sid) return;
        await p.pc.setRemoteDescription(new RTCSessionDescription(m.sdp));
        for (const c of p.ice.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
      } else if (m.t === 'ice' && m.c) {
        const p = peers.get(from); if (!p || p.sid !== m.sid) return;
        const c = new RTCIceCandidate(m.c);
        if (p.pc.remoteDescription) await p.pc.addIceCandidate(c).catch(() => {}); else p.ice.push(c);
      }
    } catch { /* แข่งกันส่งพร้อมกัน — รอบหน้าจะต่อใหม่เอง */ }
  }
  const active = () => micOn || people.some((p) => p.mic_on);
  async function pollOnce() {
    if (!alive || polling || !active()) return;
    polling = true;
    const r = await poll(lastSig).catch(() => null);
    polling = false;
    if (!alive || !r?.ok) return;
    if (r.data?.cursor != null) lastSig = Math.max(lastSig, Number(r.data.cursor) || 0);
    for (const s of r.data?.items || []) { lastSig = Math.max(lastSig, Number(s.id) || 0); await onSignal(s); }
  }
  function ensurePolling() { if (active() && !pollTm) { pollTm = setInterval(() => pollOnce(), pollMs); pollOnce(); } else if (!active() && pollTm) { clearInterval(pollTm); pollTm = 0; } }

  /** คนรอบตัว [{ emp_id, mic_on, dist? }] — เรียกทุกครั้งที่ซิงก์ */
  function setPeople(list) {
    people = (list || []).filter((p) => p.emp_id && p.emp_id !== myEmp && (p.dist == null || p.dist <= hearDist));
    const want = people.filter((p) => p.mic_on || micOn).sort((a, b) => (a.dist ?? 0) - (b.dist ?? 0)).slice(0, maxPeers);
    const wantSet = new Set(want.map((p) => p.emp_id));
    for (const emp of [...peers.keys()]) if (!wantSet.has(emp)) closePeer(emp);
    for (const p of want) {
      const cur = peers.get(p.emp_id);
      if (cur) {
        cur.dist = p.dist; applyVolume(cur);
        const bad = ['failed', 'closed'].includes(cur.pc.connectionState) || (cur.pc.connectionState !== 'connected' && performance.now() - cur.t0 > 9000);
        if (cur.key === keyOf(p) && !bad) continue;
        closePeer(p.emp_id);
      }
      if (iStart(p)) call(p);
    }
    ensurePolling();
  }
  async function setMic(on) {
    unlock();
    if (on === micOn) return micOn;
    if (on) {
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
      catch { return null; }
      micOn = true;
    } else { micOn = false; stream?.getTracks().forEach((t) => t.stop()); stream = null; }
    for (const emp of [...peers.keys()]) closePeer(emp); // ต่อใหม่ทั้งหมดด้วยสถานะไมค์ใหม่
    setPeople(people.map((p) => ({ ...p })));
    return micOn;
  }
  return {
    toggleMic: () => setMic(!micOn),
    setMic,
    isMicOn: () => micOn,
    setPeople,
    syncPeers: setPeople,
    setMuted: (v) => { prefs.muted = !!v; savePrefs(prefs); unlock(); for (const p of peers.values()) applyVolume(p); },
    isMuted: () => prefs.muted,
    setVolume: (v) => { prefs.vol = Math.min(1, Math.max(0, Number(v) || 0)); if (prefs.vol > 0 && prefs.muted) prefs.muted = false; savePrefs(prefs); for (const p of peers.values()) applyVolume(p); },
    getVolume: () => prefs.vol,
    unlock,
    talkers: () => people.filter((p) => p.mic_on).length,
    destroy: () => { alive = false; clearInterval(pollTm); pollTm = 0; micOn = false; stream?.getTracks().forEach((t) => t.stop()); stream = null; for (const emp of [...peers.keys()]) closePeer(emp); try { ctx?.close(); } catch { /* */ } },
  };
}

/** แถบเสียง: 🎤 ไมค์ · 🔊 เปิด/ปิดเสียง · หลอดความดัง */
export function voiceBarHtml(L, prefix) {
  const p = loadVoicePrefs();
  return `<div class="vb" id="${prefix}Vb">
    <button type="button" class="mr-dbtn vb-mic" id="${prefix}Mic" aria-pressed="false" title="${L('เปิด/ปิดไมค์', 'Mic on/off')}"><i>🎤</i><span>${L('ไมค์ปิด', 'Mic off')}</span></button>
    <div class="vb-vol">
      <button type="button" class="vb-spk" id="${prefix}Spk" aria-pressed="${p.muted}" title="${L('เปิด/ปิดเสียง', 'Sound on/off')}">${p.muted ? '🔇' : '🔊'}</button>
      <input type="range" class="vb-range" id="${prefix}Vol" min="0" max="100" step="5" value="${Math.round(p.vol * 100)}" aria-label="${L('ความดังเสียงเพื่อน', 'Voice volume')}">
      <b class="vb-pct" id="${prefix}Pct">${p.muted ? L('ปิด', 'off') : Math.round(p.vol * 100) + '%'}</b>
    </div>
  </div>`;
}
/** ผูกแถบเสียงกับ voice · onMic(state) หลังเปิด/ปิดไมค์ */
export function wireVoiceBar(root, prefix, voice, { L, toast, onMic } = {}) {
  const mic = root.querySelector(`#${prefix}Mic`), spk = root.querySelector(`#${prefix}Spk`), vol = root.querySelector(`#${prefix}Vol`), pct = root.querySelector(`#${prefix}Pct`);
  const paint = () => {
    const on = voice.isMicOn(), m = voice.isMuted(), v = Math.round(voice.getVolume() * 100);
    mic.classList.toggle('accent', on); mic.setAttribute('aria-pressed', String(on)); mic.querySelector('span').textContent = on ? L('ไมค์เปิด', 'Mic on') : L('ไมค์ปิด', 'Mic off');
    mic.querySelector('i').textContent = on ? '🎙️' : '🎤';
    spk.textContent = m || v === 0 ? '🔇' : v < 40 ? '🔈' : '🔊'; spk.setAttribute('aria-pressed', String(m));
    vol.value = String(v); vol.classList.toggle('off', m); pct.textContent = m ? L('ปิด', 'off') : v + '%';
    vol.style.setProperty('--p', (m ? 0 : v) + '%');
  };
  mic.addEventListener('click', async () => {
    const st = await voice.toggleMic();
    if (st === null) { toast?.(L('เข้าถึงไมโครโฟนไม่ได้ — อนุญาตไมค์ในเบราว์เซอร์ก่อนนะ', 'Microphone permission denied'), 'bad', 3000); paint(); return; }
    toast?.(st ? `🎙️ ${L('เปิดไมค์แล้ว — คนใกล้ ๆ ได้ยินเสียงเรา', 'Mic on')}` : `🎤 ${L('ปิดไมค์แล้ว (ยังได้ยินเพื่อน)', 'Mic off — you can still hear others')}`, 'info', 1800);
    paint(); onMic?.(st);
  });
  spk.addEventListener('click', () => { voice.setMuted(!voice.isMuted()); paint(); toast?.(voice.isMuted() ? `🔇 ${L('ปิดเสียงเพื่อนแล้ว', 'Sound off')}` : `🔊 ${L('เปิดเสียงเพื่อนแล้ว', 'Sound on')}`, 'info', 1300); });
  vol.addEventListener('input', () => { voice.setVolume(Number(vol.value) / 100); voice.unlock(); paint(); });
  for (const el of [vol, spk, mic]) el.addEventListener('pointerdown', (e) => e.stopPropagation());
  paint();
  return { paint };
}
