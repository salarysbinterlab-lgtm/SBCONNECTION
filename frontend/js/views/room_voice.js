// js/views/room_voice.js — 🎤 My Room Phase 6: WebRTC P2P Live Voice ภายในบ้าน (ฟรี 100% ผ่าน Google STUN + Supabase Signaling)
import { rpc } from '../core/api.js';

const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];

export function createRoomVoice(roomOwner, myEmp) {
  let localStream = null;
  let micOn = false;
  let lastSigId = 0;
  let pollTm = null;
  let alive = true;
  const peers = new Map(); // emp_id -> { pc, audio }

  const ensurePeer = (otherEmp) => {
    if (peers.has(otherEmp)) return peers.get(otherEmp);
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const audio = document.createElement('audio');
    audio.autoplay = true;
    audio.playsInline = true;
    pc.ontrack = (e) => {
      if (e.streams?.[0]) { audio.srcObject = e.streams[0]; audio.play().catch(() => {}); }
    };
    pc.onicecandidate = (e) => {
      if (e.candidate && alive) {
        rpc('room_voice_send', { p_owner: roomOwner, p_to: otherEmp, p_payload: { type: 'ice', candidate: e.candidate } }).catch(() => {});
      }
    };
    if (localStream) localStream.getTracks().forEach((tr) => pc.addTrack(tr, localStream));
    const entry = { pc, audio };
    peers.set(otherEmp, entry);
    return entry;
  };

  async function callPeer(otherEmp) {
    if (!micOn || !localStream || otherEmp === myEmp || myEmp > otherEmp) return;
    const { pc } = ensurePeer(otherEmp);
    if (pc.signalingState !== 'stable') return;
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await rpc('room_voice_send', { p_owner: roomOwner, p_to: otherEmp, p_payload: { type: 'offer', sdp: offer } });
    } catch { /* ignore */ }
  }

  async function pollSignals() {
    if (!alive || !micOn) return;
    const r = await rpc('room_voice_poll', { p_owner: roomOwner, p_after: lastSigId }).catch(() => null);
    if (!r?.ok || !alive) return;
    for (const s of r.data?.items || []) {
      lastSigId = Math.max(lastSigId, s.id);
      const p = s.payload || {};
      const { pc } = ensurePeer(s.from_emp);
      try {
        if (p.type === 'offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(p.sdp));
          const ans = await pc.createAnswer();
          await pc.setLocalDescription(ans);
          await rpc('room_voice_send', { p_owner: roomOwner, p_to: s.from_emp, p_payload: { type: 'answer', sdp: ans } });
        } else if (p.type === 'answer') {
          await pc.setRemoteDescription(new RTCSessionDescription(p.sdp));
        } else if (p.type === 'ice' && p.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(p.candidate));
        }
      } catch { /* ignore race */ }
    }
  }

  async function toggleMic() {
    if (micOn) {
      stopMic();
      return false;
    }
    try {
      localStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      micOn = true;
      pollTm = setInterval(() => pollSignals().catch(() => {}), 1500);
      return true;
    } catch {
      micOn = false;
      return null; // ผู้ใช้ไม่อนุญาตหรือไม่มีไมค์
    }
  }

  function syncPeers(people) {
    if (!micOn) return;
    const active = new Set((people || []).filter((p) => p.mic_on && p.emp_id !== myEmp).map((p) => p.emp_id));
    for (const emp of active) {
      if (!peers.has(emp)) callPeer(emp);
    }
    for (const [emp, entry] of [...peers.entries()]) {
      if (!active.has(emp)) {
        try { entry.pc.close(); } catch { /* */ }
        peers.delete(emp);
      }
    }
  }

  function stopMic() {
    micOn = false;
    clearInterval(pollTm); pollTm = null;
    if (localStream) { localStream.getTracks().forEach((t) => t.stop()); localStream = null; }
    for (const entry of peers.values()) { try { entry.pc.close(); } catch { /* */ } }
    peers.clear();
  }

  return {
    toggleMic,
    isMicOn: () => micOn,
    syncPeers,
    destroy: () => { alive = false; stopMic(); },
  };
}
