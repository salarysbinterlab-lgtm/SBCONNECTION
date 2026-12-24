// js/views/room3d_settings.js — ⚙️ เมนูตั้งค่าบ้าน 3D (Upgrade Pack D · D1 · #0281)
//   กราฟิก · ปรับลดอัตโนมัติ · ป้ายชื่อ · เอฟเฟกต์บุคลิกภาพ · ฟองแชท · เงาใต้ของ · เสียง · กล้องตามตัว · ฝั่งจอยสติ๊ก · ตัวนับ FPS
//   #0288: ช่วงเวลา (อัตโนมัติ/เช้า/กลางวัน/เย็น/กลางคืน) · วิวนอกบ้าน
//   #0307: เฟรมเรตสูงสุด 30/60/75/120/ไม่จำกัด (ยิ่งสูงยิ่งลื่น แต่กินแบต/GPU) · เข้าครั้งแรกเป็น ✨ สวยสุด · ใช้ร่วมกับบริษัท SB
//   เก็บในเครื่อง (localStorage) · ใช้ได้ทันทีโดยไม่ต้องออกจากบ้าน
import { L, esc, modal } from '../core/ui.js';
import { GFX } from './room_engine_3d.js';

const KEY = 'sbc.room3d.settings';
export const DEFAULT_SETTINGS = {
  autoGfx: true, names: 'all', fx: true, bubbles: true, blobs: true, sfx: true, follow: true, joySide: 'left', fps: false, sky: 'auto', outdoor: true, fpsCap: 60,
};
export const FPS_CAPS = [30, 60, 75, 120, 0]; // 0 = ไม่จำกัด (เต็มที่ตามจอ)

export function loadSettings() {
  try { return { ...DEFAULT_SETTINGS, ...(JSON.parse(localStorage.getItem(KEY) || '{}') || {}) }; } catch { return { ...DEFAULT_SETTINGS }; }
}
export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

const seg = (name, cur, opts) => `<div class="r3s-seg" role="radiogroup">${opts.map(([v, lbl]) =>
  `<button type="button" class="r3s-opt${String(cur) === String(v) ? ' on' : ''}" data-r3s="${name}" data-v="${esc(String(v))}">${lbl}</button>`).join('')}</div>`;
const sw = (name, on) => `<button type="button" class="r3s-sw${on ? ' on' : ''}" data-r3s="${name}" data-v="${on ? '0' : '1'}" role="switch" aria-checked="${on}"><span></span></button>`;

/**
 * เปิดเมนูตั้งค่า
 * @param {{getGfx:()=>string, apply:(s:object, gfx?:string)=>void}} ctx
 */
export function openRoomSettings(ctx) {
  let s = loadSettings();
  let gfx = ctx.getGfx();
  const row = (ic, th, en, ctl, sub = '') => `<div class="r3s-row"><div class="r3s-l"><b>${ic} ${L(th, en)}</b>${sub ? `<small class="muted">${sub}</small>` : ''}</div>${ctl}</div>`;
  const body = () => `<div class="r3s">
    <h4 class="r3s-h">🎨 ${L('ภาพ', 'Display')}</h4>
    ${row('🖥️', 'คุณภาพกราฟิก', 'Graphics', seg('gfx', gfx, Object.entries(GFX).map(([k, g]) => [k, `${g.label} ${L(g.name_th, g.name_en)}`])), L('⚡ ลื่นสุด เหมาะกับมือถือ · ✨ สวยสุด ภาพคมที่สุด', '⚡ smoothest · ✨ prettiest'))}
    ${row('🎞️', 'เฟรมเรตสูงสุด (FPS)', 'Max frame rate', seg('fpsCap', s.fpsCap, FPS_CAPS.map((v) => [v, v ? String(v) : L('ไม่จำกัด', 'Max')])),
      L('ยิ่งสูงยิ่งลื่น แต่กินแบตและ GPU มากขึ้น · ได้สูงสุดเท่าที่จอเครื่องรองรับ (เช่น 60/90/120 Hz) · 30 = ประหยัดแบต', 'Higher = smoother but uses more battery/GPU · limited by your screen refresh rate'))}
    ${row('🌅', 'ช่วงเวลา', 'Time of day', seg('sky', s.sky, [['auto', '🕒 ' + L('ตามนาฬิกา', 'Auto')], ['dawn', '🌅 ' + L('เช้า', 'Morning')], ['day', '☀️ ' + L('กลางวัน', 'Day')], ['dusk', '🌇 ' + L('เย็น', 'Evening')], ['night', '🌙 ' + L('กลางคืน', 'Night')]]), L('ตามนาฬิกา = ฟ้า แสง และวิวนอกบ้านเปลี่ยนเองตามเวลาจริง', 'Auto follows your clock'))}
    ${row('🌳', 'วิวนอกบ้าน (ฟ้า ต้นไม้ เมฆ ดาว)', 'Outdoor scenery', sw('outdoor', s.outdoor))}
    ${row('🤖', 'ลดกราฟิกอัตโนมัติเมื่อเครื่องหน่วง', 'Auto lower graphics when slow', sw('autoGfx', s.autoGfx))}
    ${row('🌑', 'เงาจาง ๆ ใต้เฟอร์นิเจอร์', 'Soft shadows under furniture', sw('blobs', s.blobs))}
    ${row('📈', 'แสดงตัวนับ FPS', 'Show FPS counter', sw('fps', s.fps))}
    <h4 class="r3s-h">🧑‍🤝‍🧑 ${L('ตัวละคร', 'Characters')}</h4>
    ${row('🏷️', 'ป้ายชื่อ', 'Name tags', seg('names', s.names, [['all', L('ทุกคน', 'Everyone')], ['others', L('คนอื่น', 'Others')], ['me', L('ตัวเอง', 'Me')], ['none', L('ไม่แสดง', 'None')]]))}
    ${row('✨', 'เอฟเฟกต์บุคลิกภาพ (ออร่า/อีโมจิลอย)', 'Vibe effects', sw('fx', s.fx))}
    ${row('💬', 'ฟองแชทเหนือหัว', 'Chat bubbles', sw('bubbles', s.bubbles))}
    <h4 class="r3s-h">🎮 ${L('การควบคุม', 'Controls')}</h4>
    ${row('🎯', 'กล้องตามตัวละคร', 'Camera follows me', sw('follow', s.follow))}
    ${row('🕹️', 'ตำแหน่งจอยสติ๊ก (มือถือ)', 'Joystick side', seg('joySide', s.joySide, [['left', L('ซ้าย', 'Left')], ['right', L('ขวา', 'Right')]]))}
    ${row('🔊', 'เสียงเอฟเฟกต์', 'Sound effects', sw('sfx', s.sfx))}
    <div class="r3s-foot"><button type="button" class="btn sm ghost" data-r3s="reset" data-v="1">↺ ${L('คืนค่าเริ่มต้น', 'Reset to default')}</button></div>
  </div>`;
  modal({
    wide: true,
    title: ctx.title || `⚙️ ${L('ตั้งค่าบ้าน 3D', '3D House Settings')}`,
    body: `<div id="r3sBody">${body()}</div>`,
    onOpen: (m) => {
      const host = m.querySelector('#r3sBody');
      host.addEventListener('click', (e) => {
        const b = e.target.closest('[data-r3s]');
        if (!b) return;
        const k = b.dataset.r3s, v = b.dataset.v;
        if (k === 'gfx') gfx = v;
        else if (k === 'reset') { s = { ...DEFAULT_SETTINGS }; gfx = 'pretty'; }
        else if (k === 'names' || k === 'joySide' || k === 'sky') s[k] = v;
        else if (k === 'fpsCap') s[k] = Number(v) || 0;
        else s[k] = v === '1';
        saveSettings(s);
        ctx.apply(s, gfx);
        host.innerHTML = body();
      });
    },
    actions: [{ label: L('เสร็จ', 'Done'), kind: 'primary' }],
  });
}
