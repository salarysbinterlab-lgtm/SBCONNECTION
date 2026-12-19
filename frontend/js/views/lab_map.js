// js/views/lab_map.js — 🗺️ แผนที่ Mega Lab SB Interlab ขนาดมหึมา (4600 × 3000 · 11 ห้องแล็บ · 16 ทางเดินยาว · 9 ท่อแอร์มุดข้ามฟาก!)
// ออกแบบให้เดินไกล มีทางวนหลายเส้นทาง และท่อ Vent มุดข้ามฟากแผนที่ได้ไกลสุดมันส์ (#0206)

export const MAP_W = 4600;
export const MAP_H = 3000;

export const ROOMS = [
  // ปีกกลาง (Center Wing)
  { id: 'lobby',     th: 'โถงกลาง (ปุ่มฉุกเฉิน)', en: 'Central Hall',     ic: '🔔', x: 1960, y: 1180, w: 680, h: 540, color: '#00c3b3', floor: '#0f2838' },
  { id: 'reactor',   th: 'ห้องเครื่องปฏิกรณ์',     en: 'Energy Reactor',   ic: '☢️', x: 140,  y: 1200, w: 600, h: 520, color: '#ec4899', floor: '#2a1226' },
  { id: 'medbay',    th: 'ห้องพยาบาล & สแกน',      en: 'MedBay Scan',      ic: '🩺', x: 3860, y: 1200, w: 600, h: 520, color: '#22c55e', floor: '#0e2a20' },

  // ปีกเหนือ (North Wing)
  { id: 'rnd',       th: 'ห้องแล็บ R&D หลัก',     en: 'Main R&D Lab',     ic: '🧪', x: 140,  y: 140,  w: 620, h: 460, color: '#8b5cf6', floor: '#191936' },
  { id: 'bio',       th: 'ห้องเพาะเชื้อชีวภาพ',    en: 'Bio-Lab',          ic: '🧬', x: 1180, y: 120,  w: 580, h: 420, color: '#14b8a6', floor: '#0e2b2a' },
  { id: 'qc',        th: 'ห้อง QC ตรวจสอบสูตร',    en: 'QC Testing Lab',   ic: '🔬', x: 2180, y: 120,  w: 620, h: 420, color: '#0ea5e9', floor: '#0e243a' },
  { id: 'admin',     th: 'ห้องควบคุมส่วนกลาง',     en: 'Control Admin',    ic: '🖥️', x: 3220, y: 120,  w: 560, h: 420, color: '#6366f1', floor: '#161b38' },
  { id: 'pantry',    th: 'มุมกาแฟ & กล้อง CCTV',   en: 'Pantry & CCTV',    ic: '☕', x: 3920, y: 180,  w: 560, h: 460, color: '#f59e0b', floor: '#282014' },

  // ปีกใต้ (South Wing)
  { id: 'server',    th: 'ห้อง IT & Server หลัก',  en: 'IT Server Room',   ic: '⚡', x: 140,  y: 2340, w: 640, h: 500, color: '#06b6d4', floor: '#0c2330' },
  { id: 'cold',      th: 'ห้องเก็บความเย็น -20°C', en: 'Cryo Storage',     ic: '❄️', x: 1980, y: 2380, w: 640, h: 460, color: '#38bdf8', floor: '#0c2238' },
  { id: 'warehouse', th: 'คลังวัตถุดิบขนาดใหญ่',   en: 'Mega Warehouse',   ic: '📦', x: 3820, y: 2340, w: 640, h: 500, color: '#10b981', floor: '#0e2922' },
];

// 16 ทางเดินยาวเชื่อมครบทุกปีก (กว้าง 140px · ซ้อนขอบห้อง ≥ 40px เดินผ่านลื่นไม่ติดขอบ!)
export const CORRIDORS = [
  // แนวนอนปีกเหนือ
  { x: 720,  y: 270,  w: 500,  h: 140 }, // R&D ↔ Bio
  { x: 1720, y: 270,  w: 500,  h: 140 }, // Bio ↔ QC
  { x: 2760, y: 270,  w: 500,  h: 140 }, // QC ↔ Admin
  { x: 3740, y: 290,  w: 220,  h: 140 }, // Admin ↔ Pantry
  // แนวตั้งฝั่งตะวันตก (เดินไกลมาก!)
  { x: 360,  y: 560,  w: 140,  h: 680 }, // R&D ↔ Reactor
  { x: 360,  y: 1680, w: 140,  h: 700 }, // Reactor ↔ Server
  // แนวตั้งฝั่งตะวันออก (เดินไกลมาก!)
  { x: 4100, y: 600,  w: 140,  h: 640 }, // Pantry ↔ MedBay
  { x: 4100, y: 1680, w: 140,  h: 700 }, // MedBay ↔ Warehouse
  // ทางด่วนกากบาทเข้าโถงกลาง (ยาวสะใจ 1,300px!)
  { x: 700,  y: 1380, w: 1300, h: 140 }, // Reactor ↔ Lobby
  { x: 2600, y: 1380, w: 1300, h: 140 }, // Lobby ↔ MedBay
  { x: 2230, y: 500,  w: 140,  h: 720 }, // QC ↔ Lobby
  { x: 2230, y: 1680, w: 140,  h: 740 }, // Lobby ↔ Cold
  // แนวนอนปีกใต้ (ยาว 1,280px!)
  { x: 740,  y: 2540, w: 1280, h: 140 }, // Server ↔ Cold
  { x: 2580, y: 2540, w: 1280, h: 140 }, // Cold ↔ Warehouse
  // ทางเชื่อมลัดฝั่งเหนือลงทางด่วนกลาง
  { x: 1400, y: 500,  w: 140,  h: 920 }, // Bio ↔ West Highway
  { x: 3420, y: 500,  w: 140,  h: 920 }, // Admin ↔ East Highway
];

// 9 ท่อแอร์ Vent ระยะไกลพิเศษ (มุดข้ามฟากแผนที่ 3,000–4,200px เพื่อสร้างหลักฐานที่อยู่!)
export const VENTS = [
  { id: 'v_rnd',     room: 'rnd',       x: 220,  y: 230,  to: ['v_warehouse', 'v_server', 'v_bio'] },
  { id: 'v_bio',     room: 'bio',       x: 1660, y: 200,  to: ['v_rnd', 'v_admin', 'v_cold'] },
  { id: 'v_admin',   room: 'admin',     x: 3320, y: 200,  to: ['v_bio', 'v_pantry', 'v_server'] },
  { id: 'v_pantry',  room: 'pantry',    x: 4380, y: 260,  to: ['v_reactor', 'v_medbay', 'v_admin'] },
  { id: 'v_reactor', room: 'reactor',   x: 230,  y: 1610, to: ['v_pantry', 'v_server', 'v_rnd'] },
  { id: 'v_medbay',  room: 'medbay',    x: 4360, y: 1610, to: ['v_pantry', 'v_warehouse', 'v_cold'] },
  { id: 'v_server',  room: 'server',    x: 230,  y: 2740, to: ['v_rnd', 'v_warehouse', 'v_admin'] },
  { id: 'v_cold',    room: 'cold',      x: 2300, y: 2740, to: ['v_bio', 'v_medbay', 'v_reactor'] },
  { id: 'v_warehouse', room: 'warehouse', x: 4360, y: 2740, to: ['v_rnd', 'v_server', 'v_medbay'] },
];

// 7 จุดภารกิจกระจายทั่วทั้ง 4 ทิศของ Mega Lab (ใช้ 5 มินิเกม 3D ครบทุกแบบ)
export const TASK_SPOTS = [
  { id: 'mix',   task: 'mix',   room: 'rnd',       x: 440,  y: 350,  ic: '🧪', th: 'ผสมสารสูตรลับ (R&D)',       en: 'Mix Lab Formula (R&D)' },
  { id: 'bio',   task: 'scan',  room: 'bio',       x: 1470, y: 310,  ic: '🧬', th: 'สแกนตัวอย่างชีวภาพ',        en: 'Bio-Sample Scan' },
  { id: 'scan',  task: 'scan',  room: 'qc',        x: 2490, y: 300,  ic: '🔬', th: 'ตรวจสอบคุณภาพ QC',          en: 'QC Quality Scan' },
  { id: 'react', task: 'wires', room: 'reactor',   x: 430,  y: 1440, ic: '☢️', th: 'ปรับสายไฟปฏิกรณ์',          en: 'Reactor Power Wires' },
  { id: 'med',   task: 'mix',   room: 'medbay',    x: 4150, y: 1440, ic: '🩺', th: 'เตรียมเซรั่มห้องพยาบาล',     en: 'Prepare MedBay Serum' },
  { id: 'wires', task: 'wires', room: 'server',    x: 450,  y: 2580, ic: '⚡', th: 'ต่อสายไฟเซิร์ฟเวอร์ IT',     en: 'Connect IT Server Wires' },
  { id: 'temp',  task: 'temp',  room: 'cold',      x: 2300, y: 2580, ic: '❄️', th: 'ปรับอุณหภูมิห้องเย็น -20°C', en: 'Calibrate Cryo Temp' },
  { id: 'sort',  task: 'sort',  room: 'warehouse', x: 4140, y: 2580, ic: '📦', th: 'เรียงขวดวัตถุดิบคลังสินค้า', en: 'Sort Warehouse Vials' },
];

export const EMERGENCY_BTN = { room: 'lobby', x: 2300, y: 1450, r: 66 };
export const CCTV_SPOT = { room: 'pantry', x: 4180, y: 380, r: 48 };
export const SABOTAGE_FIX = {
  lights: { room: 'server', x: 640, y: 2480, th: 'ซ่อมไฟดับ (ห้อง IT Server)', en: 'Fix Lights (IT Server)' },
  leak:   { room: 'reactor', x: 560, y: 1340, th: 'ปิดวาล์วปฏิกรณ์ (Reactor)', en: 'Seal Reactor (Reactor)' },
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
  return { x: Math.round(EMERGENCY_BTN.x + Math.cos(ang) * 165), y: Math.round(EMERGENCY_BTN.y + Math.sin(ang) * 135) };
}
