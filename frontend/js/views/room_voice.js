// js/views/room_voice.js — 🎤 My Room: เสียงคุยสดในบ้าน (WebRTC P2P · ส่งสัญญาณผ่าน Supabase)
//   #0304: ใช้ core/voice_mesh.js ร่วมกับบริษัท SB — ปิดไมค์ก็ยังได้ยินเพื่อน · ปิดเสียง/ปรับความดังได้
import { rpc } from '../core/api.js';
import { createVoiceMesh } from '../core/voice_mesh.js';

export function createRoomVoice(roomOwner, myEmp) {
  return createVoiceMesh({
    myEmp,
    maxPeers: 14,
    send: (to, payload) => rpc('room_voice_send', { p_owner: roomOwner, p_to: to, p_payload: payload }),
    poll: (after) => rpc('room_voice_poll', { p_owner: roomOwner, p_after: after }),
  });
}
