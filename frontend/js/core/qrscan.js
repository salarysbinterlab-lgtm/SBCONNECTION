// js/core/qrscan.js — สแกน QR เช็คอินงานบริษัท / อบรม / Townhall (ขอสิทธิ์กล้อง + กรอกโค้ดสำรอง)
import { rpc } from './api.js';
import { S, emit } from './state.js';
import { L, esc, num, date, report, toast, modal } from './ui.js';

const CAT_NAME = () => ({
  training: L('อบรม', 'Training'),
  townhall: 'Townhall',
  event: L('งานบริษัท', 'Company Event'),
  activity: L('กิจกรรม', 'Activity'),
});

export async function openQrScanner(initialCode = '') {
  let stream = null, scanTm = null, claiming = false;
  const stopCam = () => {
    clearInterval(scanTm); scanTm = null;
    if (stream) { try { stream.getTracks().forEach((t) => t.stop()); } catch {} stream = null; }
  };

  await modal({
    title: '📷 ' + L('สแกน QR เช็คอินงาน / อบรม', 'Scan QR Event / Training Check-in'),
    body: `<div class="qr-wrap">
      <div class="qr-cam-box" id="qrCamBox">
        <video id="qrVid" playsinline muted hidden></video>
        <div class="qr-frame" id="qrFrame" hidden></div>
        <div class="qr-idle" id="qrIdle">
          <div style="font-size:2.2rem">📷</div>
          <p class="muted small" style="margin:4px 0 10px">${L('กดเปิดกล้องเพื่อสแกน QR หน้างานอบรม / Townhall / กิจกรรมบริษัท', 'Allow camera access to scan training / event QR codes')}</p>
          <button type="button" class="btn primary" id="qrStart">📷 ${L('เปิดกล้องสแกน QR', 'Open camera scanner')}</button>
        </div>
      </div>
      <div class="qr-manual">
        <label class="f" style="margin:0"><span>${L('หรือกรอกรหัสกิจกรรม', 'Or enter event code')}</span>
          <div class="row" style="gap:8px"><input class="input grow" id="qrCode" value="${esc(initialCode)}" placeholder="${L('เช่น SB-8K4P2', 'e.g. SB-8K4P2')}" autocomplete="off" style="text-transform:uppercase">
            <button type="button" class="btn primary" id="qrGo">${L('เช็คอิน', 'Check in')}</button></div></label>
      </div>
      <div id="qrRes"></div>
    </div>`,
    actions: [{ label: L('ปิด', 'Close'), kind: 'ghost', value: false }],
    onOpen: (box, close) => {
      const vid = box.querySelector('#qrVid'), frame = box.querySelector('#qrFrame'), idle = box.querySelector('#qrIdle');
      const startBtn = box.querySelector('#qrStart'), codeIn = box.querySelector('#qrCode'), goBtn = box.querySelector('#qrGo'), resEl = box.querySelector('#qrRes');

      const submitCode = async (raw) => {
        const code = String(raw || '').trim();
        if (!code || claiming) return;
        claiming = true; goBtn.disabled = true;
        const r = await rpc('qr_claim', { p_code: code });
        claiming = false; goBtn.disabled = false;
        if (!r.ok) {
          resEl.innerHTML = `<div class="qr-msg bad">❌ ${esc(L(r.th, r.en) || r.code)}</div>`;
          return;
        }
        stopCam();
        if (r.data.balance != null) { S.balance = r.data.balance; emit('balance'); }
        const ev = r.data.event;
        resEl.innerHTML = `<div class="qr-msg ok">🎉 <b>${L('เช็คอินสำเร็จ!', 'Checked in!')}</b><br>${esc(ev.title)}${r.data.points > 0 ? ` · <b>+${num(r.data.points)} ${L('แต้ม', 'pts')}</b>` : ''}</div>`;
        toast(L(`เช็คอิน "${ev.title}" สำเร็จ${r.data.points ? ` +${r.data.points} แต้ม` : ''}`, `Checked in to "${ev.title}"!`));
        import('./fx.js').then((f) => f.confetti({ count: 70 })).catch(() => {});
        setTimeout(() => close(true), 1600);
      };

      const startCamera = async () => {
        if (!navigator.mediaDevices?.getUserMedia) {
          resEl.innerHTML = `<div class="qr-msg bad">${L('เบราว์เซอร์นี้ไม่รองรับการเปิดกล้อง กรุณากรอกรหัสกิจกรรมด้านล่าง', 'Camera not supported — please enter the code below')}</div>`;
          return;
        }
        startBtn.disabled = true;
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
          if (!box.isConnected) return stopCam();
          vid.srcObject = stream;
          await vid.play();
          idle.hidden = true; vid.hidden = false; frame.hidden = false;
          if ('BarcodeDetector' in window) {
            const det = new window.BarcodeDetector({ formats: ['qr_code'] });
            scanTm = setInterval(async () => {
              if (!box.isConnected) return stopCam();
              if (claiming || vid.readyState < 2) return;
              try {
                const codes = await det.detect(vid);
                if (codes.length && codes[0].rawValue) {
                  codeIn.value = codes[0].rawValue;
                  submitCode(codes[0].rawValue);
                }
              } catch {}
            }, 280);
          } else {
            resEl.innerHTML = `<div class="qr-msg">${L('กล้องเปิดแล้ว · หากอุปกรณ์นี้ไม่สแกนอัตโนมัติ ให้พิมพ์รหัสใต้ QR ด้านล่างได้เลย', 'Camera active · if auto-scan is unavailable on this browser, type the code below')}</div>`;
          }
        } catch {
          startBtn.disabled = false;
          resEl.innerHTML = `<div class="qr-msg bad">${L('ไม่ได้รับอนุญาตเข้าถึงกล้อง กรุณากดอนุญาตกล้องหรือกรอกรหัสกิจกรรมด้านล่าง', 'Camera permission denied — please allow camera or type the code below')}</div>`;
        }
      };

      startBtn.onclick = startCamera;
      goBtn.onclick = () => submitCode(codeIn.value);
      codeIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submitCode(codeIn.value); } });
      if (initialCode) submitCode(initialCode);
    },
  });
  stopCam();
}

export async function openQrHistory() {
  const r = await rpc('qr_my_history');
  if (!report(r)) return;
  const items = r.data.items || [], cats = CAT_NAME();
  modal({
    title: '📋 ' + L('ประวัติเช็คอินอบรม / กิจกรรมของฉัน', 'My QR Event & Training Check-ins'),
    wide: true,
    body: items.length
      ? `<div class="stack" style="gap:8px">${items.map((x) => `<div class="list-item"><span class="tag accent">${esc(cats[x.category] || x.category)}</span>
          <div class="grow"><b>${esc(x.title)}</b><br><small class="muted">${date(x.at, true)} · <code>${esc(x.code)}</code></small></div>
          ${x.points ? `<span class="tag ok">+${num(x.points)}</span>` : ''}</div>`).join('')}</div>`
      : `<p class="muted small t-center" style="padding:24px">${L('ยังไม่มีประวัติการสแกนเช็คอินอบรมหรืองานบริษัท', 'No QR check-ins yet')}</p>`,
    actions: [{ label: L('ปิด', 'Close'), kind: 'primary' }],
  });
}
