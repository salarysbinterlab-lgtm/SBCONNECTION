// js/views/lab_voice.js — 🎙️ Lab Mystery Live WebRTC P2P Voice Chat (ฟรี 100% + Google STUN + แยกเสียงคนเป็น/วิญญาณ)
// กฎเสียง:
//   - คนเป็น (alive = true)  → ได้ยินเฉพาะคนเป็นด้วยกัน · ปิดเสียงคนตาย/วิญญาณอัตโนมัติ (muted = true)
//   - คนตาย/วิญญาณ (alive = false) → ได้ยินทั้งคนเป็น + วิญญาณด้วยกัน และพูดคุยกับวิญญาณคนอื่นได้!
import { rpc } from '../core/api.js';
import { L, toast } from '../core/ui.js';

const ICE_CFG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export function createLabVoice({ gameId, myEmpId, onUpdate } = {}) {
  let localStream = null;
  let micOn = false;
  let speakerOn = true;
  let myAlive = true;
  let lastSigId = 0;
  let pollTimer = null;
  let meterRaf = 0;
  let destroyed = false;
  let audioCtx = null;

  const pcs = new Map();      // empId -> RTCPeerConnection
  const audios = new Map();   // empId -> HTMLAudioElement
  const peerAlive = new Map();// empId -> boolean
  const speaking = new Map(); // empId -> boolean (ไว้โชว์คลื่นเสียงบนหัวกระต่าย!)
  const analysers = new Map();// empId -> { analyser, data }

  const notify = () => {
    onUpdate?.({
      micOn,
      speakerOn,
      myAlive,
      connected: pcs.size,
      speaking,
    });
  };

  // บังคับกฎแยกเสียง "คนเป็น vs วิญญาณ" บน <audio> ของเพื่อนทุกคนทันที
  const applyChannelRules = () => {
    audios.forEach((el, empId) => {
      const pAlive = peerAlive.get(empId) !== false;
      // คนเป็นห้ามได้ยินเสียงคนตายเด็ดขาด! · คนตายได้ยินทุกคน
      const allowHear = speakerOn && (!myAlive || pAlive);
      el.muted = !allowHear;
      el.volume = allowHear ? 1 : 0;
    });
    notify();
  };

  // ตั้งตัววัดระดับเสียง (Speaking Indicator)
  const attachMeter = (empId, stream) => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      const src = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      analysers.set(empId, { analyser, data: new Uint8Array(analyser.frequencyBinCount) });
    } catch { /* ignore */ }
  };

  const meterLoop = () => {
    if (destroyed) return;
    analysers.forEach(({ analyser, data }, empId) => {
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
      const rms = Math.sqrt(sum / data.length);
      const isMe = empId === myEmpId;
      const active = isMe ? (micOn && rms > 0.028) : (rms > 0.025 && (!myAlive || peerAlive.get(empId) !== false));
      speaking.set(empId, active);
    });
    meterRaf = requestAnimationFrame(meterLoop);
  };
  meterRaf = requestAnimationFrame(meterLoop);

  const sendSig = (to, kind, payload = {}) => {
    if (!gameId || destroyed) return;
    rpc('lm_voice_send', { p_game: gameId, p_to: to, p_kind: kind, p_payload: payload }).catch(() => {});
  };

  const closePeer = (empId) => {
    const pc = pcs.get(empId);
    if (pc) { try { pc.close(); } catch { /* */ } pcs.delete(empId); }
    const el = audios.get(empId);
    if (el) { el.srcObject = null; el.remove(); audios.delete(empId); }
    analysers.delete(empId);
    speaking.delete(empId);
    notify();
  };

  const ensurePeer = (empId) => {
    if (pcs.has(empId)) return pcs.get(empId);
    const pc = new RTCPeerConnection(ICE_CFG);
    pcs.set(empId, pc);

    if (localStream) {
      localStream.getTracks().forEach((tr) => pc.addTrack(tr, localStream));
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) sendSig(empId, 'ice', { candidate: e.candidate.toJSON() });
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0];
      if (!stream) return;
      let el = audios.get(empId);
      if (!el) {
        el = document.createElement('audio');
        el.autoplay = true;
        el.playsInline = true;
        el.style.display = 'none';
        document.body.appendChild(el);
        audios.set(empId, el);
      }
      el.srcObject = stream;
      el.play().catch(() => {});
      attachMeter(empId, stream);
      applyChannelRules();
    };

    pc.onconnectionstatechange = () => {
      if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) {
        closePeer(empId);
      } else {
        notify();
      }
    };
    return pc;
  };

  const callPeer = async (empId) => {
    try {
      const pc = ensurePeer(empId);
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      sendSig(empId, 'offer', { sdp: pc.localDescription });
    } catch { /* ignore */ }
  };

  const handleSignal = async (sig) => {
    const from = sig.from;
    if (!from || from === myEmpId) return;
    try {
      if (sig.kind === 'join') {
        // คนที่ emp_id มากกว่าหรือมีไมค์พร้อมจะเป็นฝ่ายส่ง offer (กัน offer ชนกัน)
        if (localStream || String(myEmpId) > String(from)) await callPeer(from);
        return;
      }
      if (sig.kind === 'leave') { closePeer(from); return; }
      if (sig.kind === 'offer' && sig.payload?.sdp) {
        const pc = ensurePeer(from);
        await pc.setRemoteDescription(new RTCSessionDescription(sig.payload.sdp));
        const ans = await pc.createAnswer();
        await pc.setLocalDescription(ans);
        sendSig(from, 'answer', { sdp: pc.localDescription });
        return;
      }
      if (sig.kind === 'answer' && sig.payload?.sdp) {
        const pc = pcs.get(from);
        if (pc && pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(sig.payload.sdp));
        }
        return;
      }
      if (sig.kind === 'ice' && sig.payload?.candidate) {
        const pc = pcs.get(from);
        if (pc) await pc.addIceCandidate(new RTCIceCandidate(sig.payload.candidate)).catch(() => {});
      }
    } catch { /* ignore transient WebRTC race */ }
  };

  const poll = async () => {
    if (destroyed || !gameId) return;
    const r = await rpc('lm_voice_poll', { p_game: gameId, p_after: lastSigId }, { fresh: true }).catch(() => ({ ok: false }));
    if (!r.ok || !r.data || destroyed) return;
    myAlive = r.data.my_alive !== false;
    (r.data.peers || []).forEach((p) => { if (p.emp_id) peerAlive.set(p.emp_id, p.alive !== false); });
    applyChannelRules();
    const sigs = r.data.signals || [];
    for (const s of sigs) {
      lastSigId = Math.max(lastSigId, Number(s.id || 0));
      await handleSignal(s);
    }
  };

  // เริ่มโพลสัญญาณเสียงทันที (เปิดลำโพงฟังเพื่อนได้เลยแม้ยังไม่เปิดไมค์)
  if (gameId && myEmpId) {
    sendSig('*', 'join', { listenOnly: true });
    poll();
    pollTimer = setInterval(poll, 1600);
  }

  // เปิด / ปิดไมค์
  const toggleMic = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast(L('เบราว์เซอร์นี้ไม่รองรับการเปิดไมค์ (ต้องใช้ HTTPS)', 'Microphone not supported on this browser'), 'bad');
      return false;
    }
    if (!localStream) {
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        micOn = true;
        attachMeter(myEmpId, localStream);
        // แนบ audio track ให้ทุก peer ที่เชื่อมอยู่แล้ว และเจรจาใหม่
        for (const [empId, pc] of pcs.entries()) {
          localStream.getTracks().forEach((tr) => pc.addTrack(tr, localStream));
          await callPeer(empId);
        }
        sendSig('*', 'join', { mic: true });
        toast(myAlive
          ? '🎙️ ' + L('เปิดไมค์สดแล้ว! (ช่องคนเป็น — คุยกับเพื่อนที่ยังมีชีวิตได้ทันที)', 'Mic ON! (Alive channel)')
          : '👻 ' + L('เปิดไมค์วิญญาณแล้ว! (เฉพาะวิญญาณด้วยกันที่ได้ยิน คนเป็นไม่ได้ยิน)', 'Ghost Mic ON! (Only ghosts hear you)'));
      } catch {
        toast(L('ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน กรุณากดอนุญาตที่แถบเบราว์เซอร์', 'Microphone permission denied'), 'bad');
        return false;
      }
    } else {
      micOn = !micOn;
      localStream.getAudioTracks().forEach((tr) => { tr.enabled = micOn; });
      toast(micOn ? '🎙️ ' + L('เปิดไมค์แล้ว', 'Mic ON') : '🔇 ' + L('ปิดไมค์ชั่วคราว', 'Mic Muted'), 'info', 1800);
    }
    notify();
    return micOn;
  };

  const toggleSpeaker = () => {
    speakerOn = !speakerOn;
    applyChannelRules();
    toast(speakerOn ? '🔊 ' + L('เปิดเสียงลำโพงแล้ว', 'Speaker ON') : '🔈 ' + L('ปิดเสียงลำโพงแล้ว', 'Speaker Muted'), 'info', 1800);
    return speakerOn;
  };

  const setLocalAlive = (alive, targetEmp = null) => {
    if (!targetEmp || targetEmp === myEmpId) myAlive = !!alive;
    else peerAlive.set(targetEmp, !!alive);
    applyChannelRules();
  };

  const destroy = () => {
    destroyed = true;
    if (pollTimer) clearInterval(pollTimer);
    cancelAnimationFrame(meterRaf);
    if (gameId) sendSig('*', 'leave', {});
    Array.from(pcs.keys()).forEach(closePeer);
    if (localStream) { localStream.getTracks().forEach((tr) => tr.stop()); localStream = null; }
    if (audioCtx) { audioCtx.close().catch(() => {}); audioCtx = null; }
  };

  return {
    toggleMic,
    toggleSpeaker,
    setLocalAlive,
    isSpeaking: (empId) => !!speaking.get(empId),
    getState: () => ({ micOn, speakerOn, myAlive, connected: pcs.size }),
    destroy,
  };
}
