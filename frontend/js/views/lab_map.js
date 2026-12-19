// js/views/lab_map.js — 🗺️ แผนที่ห้องแล็บ SB Interlab 7 ห้อง (พิกัดจริงสำหรับ Canvas 60fps Engine ใน LM Phase 5)
// ขนาดโลก: 2000 × 1300 · ห้อง 7 ห้อง + ทางเดินเชื่อม + 4 ท่อแอร์ Vent + 5 จุดภารกิจ + ปุ่มฉุกเฉิน + กล้อง CCTV

export const MAP_W = 2000;
export const MAP_H = 1300;

export const ROOMS = [
  { id: 'lobby',     th: 'โถงกลาง (ปุ่มฉุกเฉิน)', en: 'Central Hall',   ic: '🔔', x: 760,  y: 450, w: 480, h: 380, color: '#00c3b3', floor: '#0f2838' },
  { id: 'rnd',       th: 'ห้องแล็บ R&D',          en: 'R&D Lab',        ic: '🧪', x: 120,  y: 100, w: 460, h: 360, color: '#8b5cf6', floor: '#191936' },
  { id: 'qc',        th: 'ห้อง QC ตรวจสอบ',       en: 'QC Lab',         ic: '🔬', x: 780,  y: 60,  w: 440, h: 270, color: '#0ea5e9', floor: '#0e243a' },
  { id: 'pantry',    th: 'มุมกาแฟ & CCTV',        en: 'Pantry & CCTV',  ic: '☕', x: 1420, y: 100, w: 460, h: 360, color: '#f59e0b', floor: '#282014' },
  { id: 'server',    th: 'ห้อง IT & Server',      en: 'IT Server Room', ic: '⚡', x: 120,  y: 800, w: 460, h: 380, color: '#06b6d4', floor: '#0c2330' },
  { id: 'cold',      th: 'ห้องเก็บความเย็น',       en: 'Cold Storage',   ic: '❄️', x: 780,  y: 950, w: 440, h: 280, color: '#38bdf8', floor: '#0c2238' },
  { id: 'warehouse', th: 'คลังวัตถุดิบ',           en: 'Warehouse',      ic: '📦', x: 1420, y: 800, w: 460, h: 380, color: '#10b981', floor: '#0e2922' },
];

// ทางเดินเชื่อมห้องทั้งหมด (กว้าง 120–140px เดินสวนกันสบาย)
export const CORRIDORS = [
  { x: 560,  y: 230, w: 240, h: 110 }, // R&D ↔ QC
  { x: 1200, y: 230, w: 240, h: 110 }, // QC ↔ Pantry
  { x: 940,  y: 310, w: 120, h: 160 }, // QC ↔ Lobby
  { x: 290,  y: 440, w: 120, h: 380 }, // R&D ↔ Server
  { x: 1590, y: 440, w: 120, h: 380 }, // Pantry ↔ Warehouse
  { x: 560,  y: 590, w: 220, h: 110 }, // West Corridor ↔ Lobby
  { x: 380,  y: 590, w: 200, h: 110 }, // West Junction
  { x: 1220, y: 590, w: 220, h: 110 }, // Lobby ↔ East Corridor
  { x: 1420, y: 590, w: 200, h: 110 }, // East Junction
  { x: 940,  y: 810, w: 120, h: 160 }, // Lobby ↔ Cold
  { x: 560,  y: 1010, w: 240, h: 110 }, // Server ↔ Cold
  { x: 1200, y: 1010, w: 240, h: 110 }, // Cold ↔ Warehouse
];

// ท่อแอร์ (Vent) 4 จุด เชื่อมเป็นวงจรสำหรับสายลับมุดข้ามห้อง
export const VENTS = [
  { id: 'v_rnd',    room: 'rnd',       x: 195,  y: 170, to: ['v_server', 'v_qc'] },
  { id: 'v_qc',     room: 'qc',        x: 1150, y: 130, to: ['v_rnd', 'v_pantry'] },
  { id: 'v_pantry', room: 'pantry',    x: 1805, y: 175, to: ['v_qc', 'v_ware'] },
  { id: 'v_ware',   room: 'warehouse', x: 1805, y: 1105, to: ['v_pantry', 'v_server'] },
  { id: 'v_server', room: 'server',    x: 195,  y: 1105, to: ['v_rnd', 'v_ware'] },
];

// 5 จุดทำภารกิจหลัก (Mini-Tasks) + ปุ่มฉุกเฉิน + กล้อง CCTV
export const TASK_SPOTS = [
  { id: 'mix',   room: 'rnd',       x: 340,  y: 260, ic: '🧪', th: 'ผสมสารสูตรลับ',     en: 'Mix Lab Formula' },
  { id: 'scan',  room: 'qc',        x: 1000, y: 175, ic: '🔬', th: 'สแกนตัวอย่าง QC',    en: 'QC Sample Scan' },
  { id: 'wires', room: 'server',    x: 350,  y: 990, ic: '⚡', th: 'ต่อสายไฟเซิร์ฟเวอร์', en: 'Connect Server Wires' },
  { id: 'temp',  room: 'cold',      x: 1000, y: 1100, ic: '❄️', th: 'ปรับอุณหภูมิห้องเย็น', en: 'Calibrate Cold Temp' },
  { id: 'sort',  room: 'warehouse', x: 1650, y: 980, ic: '📦', th: 'เรียงขวดวัตถุดิบ',    en: 'Sort Lab Vials' },
];

export const EMERGENCY_BTN = { room: 'lobby', x: 1000, y: 640, r: 58 };
export const CCTV_SPOT = { room: 'pantry', x: 1650, y: 240, r: 44 };
export const SABOTAGE_FIX = {
  lights: { room: 'server', x: 480, y: 880, th: 'ซ่อมไฟดับ (ห้อง IT)', en: 'Fix Lights (IT Server)' },
  leak:   { room: 'cold',   x: 860, y: 1030, th: 'ปิดวาล์วสารรั่ว (ห้องเย็น)', en: 'Seal Lab Leak (Cold Room)' },
};

const WALK_BOXES = [...ROOMS, ...CORRIDORS];

/** ตรวจว่าจุด (x, y) พร้อมรัศมี r อยู่ในพื้นที่เดินได้หรือไม่ */
export function canWalk(x, y, r = 18) {
  const pts = [[x, y], [x - r, y], [x + r, y], [x, y - r], [x, y + r]];
  return pts.every(([px, py]) =>
    WALK_BOXES.some((b) => px >= b.x + 8 && px <= b.x + b.w - 8 && py >= b.y + 8 && py <= b.y + b.h - 8));
}

/** คืนข้อมูลห้องที่ตำแหน่ง (x, y) ยืนอยู่ (หรือ null ถ้าอยู่ตรงทางเดิน) */
export function roomAt(x, y) {
  return ROOMS.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) || null;
}

/** จุดเกิดผู้เล่นรอบโต๊ะประชุมโถงกลาง (1–10 คน) */
export function spawnPos(index, total = 6) {
  const ang = (Math.PI * 2 * index) / Math.max(1, total) - Math.PI / 2;
  return { x: Math.round(EMERGENCY_BTN.x + Math.cos(ang) * 135), y: Math.round(EMERGENCY_BTN.y + Math.sin(ang) * 115) };
}
