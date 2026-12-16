// js/core/cropper.js — เลือกรูปแล้วเลื่อน/ย่อขยาย/ครอปก่อนบันทึก (#0147 เฟส 3)
//   ผู้ใช้สั่ง: "โปรไฟล์ และภาพหน้าปก พอกดเลือกรูปแล้วสามารถ เลื่อนรูป ย่อขยาย ครอปได้ ก่อนกดบันทึก"
//
// ใช้ร่วมกันทั้งรูปโปรไฟล์ (วงกลม 1:1) และรูปปก (3:1) โดยบอกสัดส่วนกับขนาดที่ต้องการ
// คืนค่าเป็น File พร้อมอัปโหลด จึงเสียบแทน shrinkImage() ได้เลยโดยไม่ต้องแก้ทางอัปโหลดเดิม
//
// วาดด้วย canvas ล้วน ไม่มีไลบรารีภายนอก และไม่แตะไฟล์ต้นฉบับของผู้ใช้
import { L, icon } from './ui.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * เปิดหน้าต่างครอปรูป
 * @param {File} file        ไฟล์ที่ผู้ใช้เลือก
 * @param {object} opt
 *   aspect  สัดส่วนกรอบ (กว้าง/สูง) · 1 = จัตุรัส · 3 = ปกแนวนอน
 *   out     ความกว้างของรูปที่ส่งออก (สูงคำนวณจาก aspect)
 *   round   true = โชว์กรอบเป็นวงกลม (รูปโปรไฟล์)
 *   title   หัวข้อหน้าต่าง
 * @returns {Promise<File|null>} ไฟล์ที่ครอปแล้ว หรือ null ถ้ายกเลิก
 */
export async function cropImage(file, { aspect = 1, out = 600, round = false, title = '' } = {}) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;   // ชนิดที่ครอปไม่ได้ ส่งผ่านไปเลย
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) return file;

  return new Promise((resolve) => {
    const bg = document.createElement('div');
    bg.className = 'modal-bg crop-bg';
    bg.innerHTML = `<div class="crop-win" role="dialog" aria-modal="true">
      <h3>${title || L('ปรับรูปก่อนบันทึก', 'Adjust your photo')}</h3>
      <div class="crop-stage"><canvas id="crpC"></canvas>
        <div class="crop-mask ${round ? 'round' : ''}" id="crpMask"></div></div>
      <div class="crop-tools">
        <button class="btn sm ghost" id="crpOut" aria-label="${L('ย่อ', 'Zoom out')}">−</button>
        <input type="range" id="crpZ" min="100" max="400" value="100" aria-label="${L('ย่อขยาย', 'Zoom')}">
        <button class="btn sm ghost" id="crpIn" aria-label="${L('ขยาย', 'Zoom in')}">+</button>
        <button class="btn sm ghost" id="crpRot" title="${L('หมุน 90°', 'Rotate 90°')}">↻</button>
      </div>
      <p class="muted small">${L('ลากรูปเพื่อเลื่อน · เลื่อนแถบหรือใช้สองนิ้วเพื่อย่อขยาย',
                                 'Drag to move · use the slider or pinch to zoom')}</p>
      <div class="crop-btns">
        <button class="btn ghost" id="crpX">${L('ยกเลิก', 'Cancel')}</button>
        <button class="btn primary" id="crpOk">${icon('check', 16)} ${L('ใช้รูปนี้', 'Use this photo')}</button>
      </div></div>`;
    document.body.appendChild(bg);

    const cv = bg.querySelector('#crpC'), ctx = cv.getContext('2d');
    const stage = bg.querySelector('.crop-stage'), mask = bg.querySelector('#crpMask');
    const zr = bg.querySelector('#crpZ');

    // กรอบครอปในพิกัดจอ — คำนวณใหม่ทุกครั้งที่ขนาดเวทีเปลี่ยน
    let box = { x: 0, y: 0, w: 10, h: 10 };
    let rot = 0;                       // 0/90/180/270 องศา
    let zoom = 1, ox = 0, oy = 0;      // ox/oy = จุดกึ่งกลางรูปเทียบกับกึ่งกลางกรอบ
    let minZoom = 1;

    const srcSize = () => (rot % 180 === 0 ? { w: img.width, h: img.height } : { w: img.height, h: img.width });

    function layout() {
      const r = stage.getBoundingClientRect();
      const dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // กรอบใหญ่สุดที่ยังอยู่ในเวที เว้นขอบไว้นิดหน่อย
      const pad = 18;
      let w = r.width - pad * 2, h = w / aspect;
      if (h > r.height - pad * 2) { h = r.height - pad * 2; w = h * aspect; }
      box = { x: (r.width - w) / 2, y: (r.height - h) / 2, w, h };
      mask.style.left = box.x + 'px'; mask.style.top = box.y + 'px';
      mask.style.width = w + 'px'; mask.style.height = h + 'px';
      // ซูมต่ำสุด = พอดีกรอบ รูปจึงไม่มีทางมีขอบว่าง
      const s = srcSize();
      minZoom = Math.max(box.w / s.w, box.h / s.h);
      zoom = Math.max(zoom, minZoom);
      zr.min = Math.round(minZoom * 100); zr.max = Math.round(minZoom * 100 * 4);
      clampPan(); draw();
    }

    function clampPan() {
      const s = srcSize();
      const dw = s.w * zoom, dh = s.h * zoom;
      const lx = Math.max(0, (dw - box.w) / 2), ly = Math.max(0, (dh - box.h) / 2);
      ox = clamp(ox, -lx, lx); oy = clamp(oy, -ly, ly);
    }

    function draw() {
      const r = stage.getBoundingClientRect();
      ctx.clearRect(0, 0, r.width, r.height);
      const cx = box.x + box.w / 2 + ox, cy = box.y + box.h / 2 + oy;
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(rot * Math.PI / 180);
      ctx.drawImage(img, -img.width * zoom / 2, -img.height * zoom / 2, img.width * zoom, img.height * zoom);
      ctx.restore();
      // มืดรอบนอกกรอบ ให้เห็นชัดว่าส่วนไหนจะถูกเก็บ
      ctx.save();
      ctx.fillStyle = 'rgba(8,20,26,.62)';
      ctx.beginPath();
      ctx.rect(0, 0, r.width, r.height);
      // ต้อง moveTo ก่อนเริ่มรูปใน ไม่งั้น arc/rect จะลากเส้นต่อจากมุมของสี่เหลี่ยมนอก
      // แล้วได้พื้นที่มืดเป็นสามเหลี่ยมแทนที่จะเป็นรูโหว่ตรงกรอบ
      const cx2 = box.x + box.w / 2, cy2 = box.y + box.h / 2;
      if (round) { ctx.moveTo(cx2 + box.w / 2, cy2); ctx.arc(cx2, cy2, box.w / 2, 0, Math.PI * 2); }
      else { ctx.moveTo(box.x, box.y); ctx.lineTo(box.x, box.y + box.h);
             ctx.lineTo(box.x + box.w, box.y + box.h); ctx.lineTo(box.x + box.w, box.y); ctx.closePath(); }
      ctx.fill('evenodd');
      ctx.restore();
      zr.value = Math.round(zoom * 100);
    }

    const setZoom = (z) => { zoom = clamp(z, minZoom, minZoom * 4); clampPan(); draw(); };

    // ── ลากเลื่อน + สองนิ้วย่อขยาย ──
    const PT = new Map(); let base = null;
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); PT.set(e.pointerId, e); base = null; });
    cv.addEventListener('pointermove', (e) => {
      if (!PT.has(e.pointerId)) return;
      const prev = PT.get(e.pointerId); PT.set(e.pointerId, e);
      if (PT.size === 1) { ox += e.clientX - prev.clientX; oy += e.clientY - prev.clientY; clampPan(); draw(); return; }
      if (PT.size === 2) {
        const [a, b] = [...PT.values()];
        const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (base) setZoom(zoom * (d / base));
        base = d;
      }
    });
    const up = (e) => { PT.delete(e.pointerId); base = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12)); }, { passive: false });

    zr.addEventListener('input', () => setZoom(Number(zr.value) / 100));
    bg.querySelector('#crpIn').onclick = () => setZoom(zoom * 1.2);
    bg.querySelector('#crpOut').onclick = () => setZoom(zoom / 1.2);
    bg.querySelector('#crpRot').onclick = () => { rot = (rot + 90) % 360; ox = 0; oy = 0; layout(); };

    const done = (f) => { ro.disconnect(); removeEventListener('keydown', esc); bg.remove(); resolve(f); };
    const esc = (e) => { if (e.key === 'Escape') done(null); };
    addEventListener('keydown', esc);
    bg.querySelector('#crpX').onclick = () => done(null);
    bg.addEventListener('click', (e) => { if (e.target === bg) done(null); });

    bg.querySelector('#crpOk').onclick = async () => {
      // วาดเฉพาะส่วนในกรอบ ลงผืนขนาดที่ต้องการ (ครอปจริงตรงนี้ ไม่ใช่แค่ซ่อนด้วย CSS)
      const ow = out, oh = Math.round(out / aspect);
      const o = Object.assign(document.createElement('canvas'), { width: ow, height: oh });
      const g = o.getContext('2d');
      const k = ow / box.w;                       // จอ → รูปส่งออก
      g.save();
      g.translate(ow / 2 + ox * k, oh / 2 + oy * k);
      g.rotate(rot * Math.PI / 180);
      const dw = img.width * zoom * k, dh = img.height * zoom * k;
      g.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      g.restore();
      const blob = await new Promise((r2) => o.toBlob(r2, 'image/jpeg', 0.88));
      done(new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }));
    };

    const ro = new ResizeObserver(() => layout());
    ro.observe(stage);
    layout();
  });
}
