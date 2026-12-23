// js/core/room_models.js — 🧱 ทะเบียนโมเดล 3D ของ My Room (Phase 1 · #0271)
//   ที่เดียวที่บอกว่าสินค้าแต่ละชิ้น (asset_meta.m3d) สร้างจากโมเดล Kenney ชิ้นไหน วางตรงไหน
//   ย้อมสีส่วนไหนได้ (asset_meta.tint) จุดนั่ง/นอน/ใช้งานอยู่ตรงไหน และกดทำอะไรได้บ้าง
//   ไฟล์นี้ไม่ import three.js — ใช้ได้ทั้งในเกม หน้าร้าน หน้าแอดมิน และสคริปต์ตรวจ
//
// ระบบพิกัด (หน่วย = 1 แผ่นพื้น Kenney · 1 ช่องในเกม = 0.5 หน่วย)
//   footprint ของสินค้า = grid_w × grid_h ช่อง → กว้าง W = grid_w*0.5 (แกน x) ลึก D = grid_h*0.5 (แกน z)
//   ด้านหน้าของเฟอร์นิเจอร์หันไป +z (ทิศคนเดินเข้ามาใช้) · ด้านหลังชิดผนังอยู่ที่ z = 0
//   part: { m: ชื่อโมเดล, u,v: ตำแหน่งกึ่งกลางของโมเดลเป็นสัดส่วนใน footprint (0..1), y: ความสูงฐาน,
//           s: สเกล, r: หมุนรอบแกน y ทีละ 90° (0..3), back: ชิดด้านหลัง, front: ชิดด้านหน้า }
//   seat:  { u, v, y, face, pose } — face = ทิศที่ตัวละครหันหน้า (0 = +z หน้า, 1 = +x, 2 = −z, 3 = −x)
//          ค่า y ของจุดนั่งเป็นค่าประมาณ จะตรวจเทียบภาพจริงใน Phase 4

export const CELL = 0.5;
export const MODEL_DIR = 'models/room/';

/** ช่องย้อมสี → ชื่อวัสดุในไฟล์ .glb ของ Kenney */
export const TINT_SLOTS = {
  fabric: ['carpet', 'carpetBlue'],
  fabric2: ['carpetDarker'],
  sheet: ['carpetWhite'],
  wood: ['wood'],
  wood2: ['woodDark'],
  metal: ['metal', 'metalMedium', 'metalLight'],
  dark: ['metalDark'],
  paint: ['_defaultMat'],
  plant: ['plant'],
  glass: ['glass'],
  shade: ['lamp'],
  fur: ['fur'],
};
export const SLOT_TH = {
  fabric: 'ผ้า/เบาะ', fabric2: 'ลายผ้า', sheet: 'ผ้าปู/ผิวขาว', wood: 'ไม้', wood2: 'ไม้เข้ม',
  metal: 'โลหะ', dark: 'ขอบ/ฐานเข้ม', paint: 'สีทา', plant: 'ใบไม้', glass: 'กระจก', shade: 'โคมไฟ', fur: 'ขน', main: 'สีหลัก',
};

/** สีที่ตั้งชื่อไว้ใช้ทั้งระบบ (แคตตาล็อก + ตัวเลือกสีแอดมิน) */
export const PALETTE = {
  rose: '#f8a29d', coral: '#fb7185', peach: '#fdba8c', sun: '#fcd34d', mint: '#7fd8be', sage: '#a3b18a',
  teal: '#14b8a6', sky: '#8ec5ff', navy: '#3b4a6b', lavender: '#c4b5fd', plum: '#9d4edd', cream: '#f3e7d3',
  white: '#f8fafc', charcoal: '#4b5563', black: '#27272a', red: '#ef4444',
  pine: '#f3caa7', oak: '#d4a373', walnut: '#8b5e3c', birch: '#f4f1ea', ebony: '#3f3f46',
};

const p = (m, o = {}) => ({ m, u: 0.5, v: 0.5, y: 0, s: 1, r: 0, ...o });
const seat = (u, v, y, face = 0, pose = 'sit') => ({ u, v, y, face, pose });

/**
 * นิยามโมเดลของสินค้า (asset_meta.m3d → def)
 *   grid: ขนาดที่ออกแบบไว้ [w,h] ช่อง · parts: ชิ้นโมเดล · seats: จุดใช้งาน · act: สิ่งที่กดทำได้
 *   tint: ช่องสีที่ย้อมได้ (สีเริ่มต้นมาจาก asset_meta.tint ของสินค้า)
 *   act ที่รองรับ: sit · bed · tv · lamp · wardrobe · cook · fridge · coffee · work · read · music · shower · bath · wash · sink
 */
export const M3D = {
  // ── 🛏️ ห้องนอน ──
  bed_double:     { grid: [2, 2], parts: [p('bedDouble', { s: 0.89 })], seats: [seat(0.3, 0.55, 0.24, 0, 'lie'), seat(0.7, 0.55, 0.24, 0, 'lie')], act: ['bed'], tint: ['sheet', 'fabric', 'wood'] },
  bed_single:     { grid: [2, 2], parts: [p('bedSingle', { s: 0.89 })], seats: [seat(0.5, 0.55, 0.24, 0, 'lie')], act: ['bed'], tint: ['sheet', 'fabric', 'wood'] },
  bed_bunk:       { grid: [2, 2], parts: [p('bedBunk', { s: 0.9 })], seats: [seat(0.5, 0.55, 0.14, 0, 'lie')], act: ['bed'], tint: ['sheet', 'fabric', 'wood'] },
  wardrobe:       { grid: [2, 1], parts: [p('bookcaseClosedDoors', { u: 0.3, back: true }), p('bookcaseClosedDoors', { u: 0.7, back: true })], act: ['wardrobe'], tint: ['wood', 'metal'] },
  nightstand:     { grid: [1, 1], parts: [p('cabinetBedDrawerTable', { s: 1.4 }), p('lampRoundTable', { y: 0.36, s: 0.9 })], act: ['lamp'], tint: ['wood', 'shade'] },
  dresser:        { grid: [2, 1], parts: [p('sideTableDrawers', { s: 1.5, back: true })], act: [], tint: ['wood', 'paint'] },
  vanity:         { grid: [2, 1], parts: [p('sideTableDrawers', { s: 1.3, back: true }), p('bathroomMirror', { y: 0.5, back: true }), p('lampRoundTable', { u: 0.2, y: 0.5, s: 0.8 })], act: ['lamp'], tint: ['wood', 'shade'] },
  coat_rack:      { grid: [1, 1], parts: [p('coatRackStanding', { s: 1.1 })], act: [], tint: ['wood'] },

  // ── 🛋️ ห้องนั่งเล่น ──
  sofa_lounge:    { grid: [2, 1], parts: [p('loungeSofa', { back: true })], seats: [seat(0.3, 0.6, 0.2), seat(0.7, 0.6, 0.2)], act: ['sit'], tint: ['fabric', 'wood'] },
  sofa_design:    { grid: [3, 1], parts: [p('loungeDesignSofa', { back: true, s: 1.2 })], seats: [seat(0.25, 0.6, 0.2), seat(0.5, 0.6, 0.2), seat(0.75, 0.6, 0.2)], act: ['sit'], tint: ['fabric', 'metal'] },
  sofa_corner:    { grid: [2, 2], parts: [p('loungeSofaCorner')], seats: [seat(0.3, 0.75, 0.2), seat(0.7, 0.75, 0.2), seat(0.25, 0.3, 0.2, 1)], act: ['sit'], tint: ['fabric', 'wood'] },
  sofa_design_corner: { grid: [3, 3], parts: [p('loungeDesignSofaCorner')], seats: [seat(0.3, 0.8, 0.2), seat(0.65, 0.8, 0.2), seat(0.18, 0.4, 0.2, 1)], act: ['sit'], tint: ['fabric', 'metal'] },
  armchair:       { grid: [1, 1], parts: [p('loungeChair', { s: 0.95 })], seats: [seat(0.5, 0.6, 0.2)], act: ['sit'], tint: ['fabric', 'wood'] },
  armchair_design: { grid: [2, 1], parts: [p('loungeDesignChair', { back: true })], seats: [seat(0.5, 0.6, 0.2)], act: ['sit'], tint: ['fabric', 'metal'] },
  recliner:       { grid: [1, 2], parts: [p('loungeChairRelax', { s: 0.95 })], seats: [seat(0.5, 0.55, 0.22, 0, 'lie')], act: ['sit'], tint: ['fabric', 'wood', 'metal'] },
  pouf:           { grid: [1, 1], parts: [p('loungeSofaOttoman', { s: 1.05 })], seats: [seat(0.5, 0.5, 0.2)], act: ['sit'], tint: ['fabric', 'wood'] },
  bench:          { grid: [2, 1], parts: [p('benchCushion', { s: 1.8 })], seats: [seat(0.3, 0.5, 0.2), seat(0.7, 0.5, 0.2)], act: ['sit'], tint: ['fabric', 'wood'] },
  table_coffee:   { grid: [2, 1], parts: [p('tableCoffee', { s: 1.2 })], act: [], tint: ['wood'] },
  table_coffee_glass: { grid: [2, 1], parts: [p('tableCoffeeGlass', { s: 1.2 })], act: [], tint: ['metal', 'glass'] },
  tv_retro:       { grid: [2, 1], parts: [p('cabinetTelevision', { back: true }), p('televisionVintage', { y: 0.31, back: true })], act: ['tv'], screen: 'televisionVintage', tint: ['wood', 'metal'] },
  tv_modern:      { grid: [2, 1], parts: [p('cabinetTelevisionDoors', { back: true }), p('televisionModern', { y: 0.31, back: true })], act: ['tv'], screen: 'televisionModern', tint: ['wood', 'dark'] },
  speaker:        { grid: [1, 1], parts: [p('speaker', { s: 1.2 })], act: ['music'], tint: ['wood', 'metal'] },
  radio:          { grid: [1, 1], parts: [p('sideTable', { s: 0.9 }), p('radio', { y: 0.34, s: 1.1 })], act: ['music'], tint: ['wood', 'metal'] },
  bookshelf:      { grid: [2, 1], parts: [p('bookcaseOpen', { u: 0.3, back: true }), p('bookcaseOpen', { u: 0.7, back: true }), p('books', { u: 0.25, y: 0.3, back: true }), p('books', { u: 0.72, y: 0.55, back: true })], act: ['read'], tint: ['wood'] },
  bookcase_closed: { grid: [2, 1], parts: [p('bookcaseClosedWide', { back: true })], act: [], tint: ['wood'] },
  bookcase_low:   { grid: [1, 1], parts: [p('bookcaseOpenLow', { back: true }), p('books', { y: 0.2, back: true })], act: ['read'], tint: ['wood'] },

  // ── 🍽️ ครัว ──
  kitchen_set:    { grid: [3, 1], parts: [p('kitchenCabinetDrawer', { u: 0.2, back: true }), p('kitchenSink', { u: 0.5, back: true }), p('kitchenStove', { u: 0.8, back: true })], act: ['cook'], tint: ['wood', 'wood2', 'metal'] },
  kitchen_island: { grid: [2, 1], parts: [p('kitchenBar', { u: 0.28 }), p('kitchenBar', { u: 0.72 })], act: [], tint: ['wood', 'wood2'] },
  stove:          { grid: [1, 1], parts: [p('kitchenStove', { back: true })], act: ['cook'], tint: ['metal', 'wood'] },
  fridge:         { grid: [1, 1], parts: [p('kitchenFridge', { back: true })], act: ['fridge'], tint: ['metal', 'dark'] },
  fridge_large:   { grid: [2, 1], parts: [p('kitchenFridgeLarge', { back: true })], act: ['fridge'], tint: ['metal'] },
  coffee_bar:     { grid: [2, 1], parts: [p('kitchenCabinet', { u: 0.28, back: true }), p('kitchenCabinetDrawer', { u: 0.72, back: true }), p('kitchenCoffeeMachine', { u: 0.25, y: 0.45, back: true }), p('kitchenBlender', { u: 0.72, y: 0.45, back: true })], act: ['coffee'], tint: ['wood', 'wood2', 'metal'] },
  microwave_cab:  { grid: [1, 1], parts: [p('kitchenCabinet', { back: true }), p('kitchenMicrowave', { y: 0.45, back: true })], act: ['cook'], tint: ['wood', 'metal'] },
  dining_4:       { grid: [2, 2], parts: [p('tableCloth', { s: 0.95 }), p('chairCushion', { u: 0.3, v: 0.12, r: 2 }), p('chairCushion', { u: 0.7, v: 0.12, r: 2 }), p('chairCushion', { u: 0.3, v: 0.88 }), p('chairCushion', { u: 0.7, v: 0.88 })], seats: [seat(0.3, 0.12, 0.2, 2), seat(0.7, 0.12, 0.2, 2), seat(0.3, 0.88, 0.2, 0), seat(0.7, 0.88, 0.2, 0)], act: ['sit'], tint: ['wood', 'fabric'] },
  table_round:    { grid: [2, 2], parts: [p('tableRound', { s: 1.1 })], act: [], tint: ['wood'] },
  table_cross:    { grid: [2, 1], parts: [p('tableCross', { s: 1.1 })], act: [], tint: ['wood'] },
  stool_bar:      { grid: [1, 1], parts: [p('stoolBar', { s: 1.3 })], seats: [seat(0.5, 0.5, 0.42)], act: ['sit'], tint: ['wood', 'fabric'] },

  // ── 💻 ทำงาน ──
  desk_study:     { grid: [2, 1], parts: [p('desk', { s: 1.25, back: true }), p('lampRoundTable', { u: 0.15, y: 0.48, back: true, s: 0.9 }), p('books', { u: 0.8, y: 0.48, back: true })], act: ['work'], tint: ['wood', 'shade'] },
  desk_pc:        { grid: [2, 1], parts: [p('desk', { s: 1.25, back: true }), p('computerScreen', { y: 0.48, back: true }), p('computerKeyboard', { y: 0.48, v: 0.62 }), p('computerMouse', { u: 0.72, y: 0.48, v: 0.62 })], act: ['work'], tint: ['wood', 'dark'] },
  desk_corner:    { grid: [2, 2], parts: [p('deskCorner'), p('laptop', { u: 0.25, v: 0.25, y: 0.38 })], act: ['work'], tint: ['wood', 'dark'] },
  chair_wood:     { grid: [1, 1], parts: [p('chair', { s: 1.3 })], seats: [seat(0.5, 0.5, 0.26)], act: ['sit'], tint: ['wood'] },
  chair_cushion:  { grid: [1, 1], parts: [p('chairCushion', { s: 1.3 })], seats: [seat(0.5, 0.5, 0.26)], act: ['sit'], tint: ['wood', 'fabric'] },
  chair_modern:   { grid: [1, 1], parts: [p('chairModernCushion', { s: 1.3 })], seats: [seat(0.5, 0.5, 0.26)], act: ['sit'], tint: ['metal', 'fabric'] },
  chair_rounded:  { grid: [1, 1], parts: [p('chairRounded', { s: 1.3 })], seats: [seat(0.5, 0.5, 0.26)], act: ['sit'], tint: ['wood'] },
  chair_office:   { grid: [1, 1], parts: [p('chairDesk', { s: 1.1 })], seats: [seat(0.5, 0.5, 0.3)], act: ['sit'], tint: ['fabric', 'metal'] },
  side_table:     { grid: [2, 1], parts: [p('table', { s: 1.1 })], act: [], tint: ['wood'] },
  side_table_low: { grid: [1, 1], parts: [p('sideTable', { s: 0.9 })], act: [], tint: ['wood', 'paint'] },
  trashcan:       { grid: [1, 1], parts: [p('trashcan', { s: 1.2 })], act: [], tint: ['metal', 'dark'] },

  // ── 🛁 ห้องน้ำ/ซักล้าง ──
  bathtub:        { grid: [2, 1], parts: [p('bathtub', { s: 0.84, back: true })], seats: [seat(0.5, 0.5, 0.12, 1, 'lie')], act: ['bath'], tint: ['sheet', 'metal'] },
  shower:         { grid: [1, 1], parts: [p('showerRound', { s: 0.88 })], seats: [seat(0.5, 0.5, 0.02, 0, 'stand')], act: ['shower'], tint: ['sheet', 'glass'] },
  bath_sink:      { grid: [1, 1], parts: [p('bathroomSinkSquare', { back: true }), p('bathroomMirror', { y: 0.62, back: true, s: 0.9 })], act: ['sink'], tint: ['sheet', 'wood'] },
  bath_cabinet:   { grid: [1, 1], parts: [p('bathroomCabinetDrawer', { back: true })], act: [], tint: ['wood', 'sheet'] },
  toilet:         { grid: [1, 1], parts: [p('toiletSquare', { back: true })], act: [], tint: ['sheet'] },
  washer:         { grid: [1, 1], parts: [p('washer', { back: true })], act: ['wash'], tint: ['metal'] },
  dryer:          { grid: [1, 1], parts: [p('dryer', { back: true })], act: ['wash'], tint: ['metal'] },
  washer_stack:   { grid: [1, 1], parts: [p('washerDryerStacked', { back: true })], act: ['wash'], tint: ['metal'] },

  // ── 💡 แสงไฟ ──
  lamp_floor_round:  { grid: [1, 1], parts: [p('lampRoundFloor', { s: 1.1 })], act: ['lamp'], tint: ['shade', 'metal'] },
  lamp_floor_square: { grid: [1, 1], parts: [p('lampSquareFloor', { s: 1.1 })], act: ['lamp'], tint: ['shade', 'metal'] },
  lamp_table_square: { grid: [1, 1], parts: [p('sideTable', { s: 0.9 }), p('lampSquareTable', { y: 0.34 })], act: ['lamp'], tint: ['shade', 'wood'] },
  lamp_wall:      { grid: [1, 1], wall: true, parts: [p('lampWall', { y: 0.75, back: true, s: 1.3 })], act: ['lamp'], tint: ['shade', 'metal'] },

  // ── 🌿 ต้นไม้ ──
  plant_potted:   { grid: [1, 1], parts: [p('pottedPlant', { s: 1.0 })], act: [], tint: ['plant', 'wood'] },
  plant_big:      { grid: [1, 1], parts: [p('pottedPlant', { s: 1.35 })], act: [], tint: ['plant', 'wood'] },
  plant_tree:     { grid: [1, 2], parts: [p('pottedPlant', { s: 1.7 })], act: [], tint: ['plant', 'wood'] },
  plant_small_a:  { grid: [1, 1], parts: [p('plantSmall1', { s: 3 })], act: [], tint: ['plant', 'wood'] },
  plant_small_b:  { grid: [1, 1], parts: [p('plantSmall2', { s: 3 })], act: [], tint: ['plant', 'wood'] },
  plant_small_c:  { grid: [1, 1], parts: [p('plantSmall3', { s: 3 })], act: [], tint: ['plant', 'wood'] },
  plant_shelf:    { grid: [2, 1], parts: [p('bookcaseOpenLow', { u: 0.5, s: 1.1, back: true, r: 0 }), p('plantSmall1', { u: 0.38, y: 0.44, s: 1.6, back: true }), p('plantSmall2', { u: 0.5, y: 0.44, s: 1.6, back: true }), p('plantSmall3', { u: 0.62, y: 0.44, s: 1.6, back: true })], act: [], tint: ['plant', 'wood'] },

  // ── 🧶 พรม (เดินทับได้) ──
  rug_mat:        { grid: [2, 1], flat: true, parts: [p('rugDoormat', { s: 1.9 })], act: [], tint: ['wood'] },
  rug_round:      { grid: [2, 2], flat: true, parts: [p('rugRound', { s: 1.05 })], act: [], tint: ['fabric', 'fabric2'] },
  rug_square:     { grid: [2, 2], flat: true, parts: [p('rugSquare', { s: 1.05 })], act: [], tint: ['fabric', 'fabric2'] },
  rug_rect:       { grid: [3, 2], flat: true, parts: [p('rugRectangle', { s: 0.95 })], act: [], tint: ['fabric', 'fabric2'] },
  rug_rounded:    { grid: [3, 2], flat: true, parts: [p('rugRounded', { s: 0.95 })], act: [], tint: ['fabric', 'fabric2'] },

  // ── 🧸 ของตกแต่ง ──
  gift_pile:      { grid: [1, 1], parts: [p('cardboardBoxClosed', { u: 0.35, v: 0.6, s: 1.1 }), p('cardboardBoxClosed', { u: 0.68, v: 0.45, s: 0.85, r: 1 }), p('cardboardBoxClosed', { u: 0.4, v: 0.58, y: 0.3, s: 0.7, r: 1 })], act: [], tint: ['wood', 'wood2'] },
  box_open:       { grid: [1, 1], parts: [p('cardboardBoxOpen', { s: 1.1 })], act: [], tint: ['wood', 'wood2'] },
  pillow_pile:    { grid: [1, 1], flat: true, parts: [p('pillowLong', { v: 0.6 }), p('pillow', { u: 0.4, v: 0.5, y: 0.08, r: 1 })], act: [], tint: ['fabric'] },
  bear_plaque:    { grid: [1, 1], wall: true, parts: [p('bear', { y: 0.55, back: true, s: 1.1 })], act: [], tint: ['fur', 'wood'] },
  wall_mirror:    { grid: [1, 1], wall: true, parts: [p('bathroomMirror', { y: 0.45, back: true, s: 1.3 })], act: [], tint: ['wood', 'glass'] },
  wall_shelf:     { grid: [2, 1], wall: true, parts: [p('kitchenCabinetUpperLow', { u: 0.3, y: 0.7, back: true }), p('kitchenCabinetUpperLow', { u: 0.7, y: 0.7, back: true })], act: [], tint: ['wood', 'wood2'] },
  wall_cabinet:   { grid: [1, 1], wall: true, parts: [p('bathroomCabinet', { y: 0.6, back: true, s: 1.4 })], act: [], tint: ['wood', 'wood2'] },
  wall_coat_hook: { grid: [1, 1], wall: true, parts: [p('coatRack', { y: 0.75, back: true })], act: [], tint: ['wood', 'metal'] },
  wall_panel:     { grid: [1, 1], wall: true, parts: [p('paneling', { back: true })], act: [], tint: ['wood'] },

  // ── 🐰 ชิ้นที่สร้างด้วยโค้ดชุดเดียวกับตัวละคร (Phase 3) ──
  bunny_plush:    { grid: [1, 1], proc: 'bunnyPlush', parts: [], act: [], tint: ['fur'] },

  // ── ✨ #0284 (Pack D · D6): ของเคลื่อนไหว / เรืองแสง (สร้างด้วยโค้ด · สีหลักจาก asset_meta.tint.main) ──
  aquarium:       { grid: [2, 1], proc: 'aquarium', parts: [], act: [], tint: ['main'] },
  fireplace:      { grid: [2, 1], proc: 'fireplace', parts: [], act: [], tint: ['main'] },
  fan:            { grid: [1, 1], proc: 'fan', parts: [], act: [], tint: ['main'] },
  disco:          { grid: [1, 1], proc: 'disco', parts: [], act: [], tint: ['main'] },
  clock:          { grid: [1, 1], wall: true, proc: 'clock', parts: [], act: [], tint: ['main'] },
  xmas_tree:      { grid: [1, 1], proc: 'xmas_tree', parts: [], act: [], tint: ['main'] },
  neon:           { grid: [2, 1], wall: true, proc: 'neon', parts: [], act: [], tint: ['main'] },
  light_strip:    { grid: [2, 1], wall: true, proc: 'light_strip', parts: [], act: [], tint: ['main'] },
  lava_lamp:      { grid: [1, 1], proc: 'lava_lamp', parts: [], act: [], tint: ['main'] },
  hologram:       { grid: [1, 1], proc: 'hologram', parts: [], act: [], tint: ['main'] },
  fountain:       { grid: [2, 2], proc: 'fountain', parts: [], act: [], tint: ['main'] },
  arcade:         { grid: [1, 1], proc: 'arcade', parts: [], act: [], tint: ['main'] },
  galaxy:         { grid: [1, 1], proc: 'galaxy', parts: [], act: [], tint: ['main'] },
};

/** พื้น · ผนัง · หน้าต่าง — ห้องสร้างจากโมเดล floorFull / wall / wallWindow แล้วย้อมสีตาม asset_meta.c1/c2/frame */
export const SURFACE = {
  floor:  { model: 'floorFull', slot: 'wood' },
  wall:   { model: 'wall', corner: 'wallCorner', door: 'wallDoorway', slots: { paint: 'c1', wood: 'c2' } },
  window: { classic: 'wallWindow', modern: 'wallWindowSlide', bay: 'wallWindow', slot: 'wood' },
};
/** ลายพื้นตาม style เดิม → วิธีสลับสี c1/c2 ระหว่างแผ่น */
export const FLOOR_PATTERN = {
  rows: 'rows', grid: 'grid', diamond: 'checker', parquet: 'plank', terrazzo: 'solid', velvet: 'solid', // #0284
  checker: 'checker', marble: 'checker', stone: 'checker', tatami: 'checker',
  wood_warm: 'plank', wood_dark: 'plank', wood_cherry: 'plank', herringbone: 'plank',
  carpet: 'solid', grass: 'solid',
};
/** ลายผนังตาม style เดิม → panel = ล่างไม้บนสี · stripe = สลับแผ่น · solid */
export const WALL_PATTERN = {
  panel: 'panel', wood: 'solid', brick: 'solid', stripe: 'stripe', dots: 'stripe', floral: 'stripe',
  ocean: 'stripe', sakura: 'stripe', tech: 'stripe', starry: 'solid',
  pastel: 'stripe', wainscot: 'panel', plain: 'solid', candy: 'stripe', // #0284
};

/** ชนิดภาพ 2.5D เดิม (asset_meta.kind) ที่ใกล้เคียงแต่ละโมเดล — ใช้ตอนแอดมินสร้างสินค้าใหม่ ระหว่างที่ห้อง 2.5D ยังเปิดใช้ (ลบทิ้งใน Phase 6) */
export const LEGACY_KIND = {
  bed_double: 'bed', bed_single: 'bed', bed_bunk: 'bunk', wardrobe: 'wardrobe', nightstand: 'nightstand', dresser: 'dresser', vanity: 'vanity',
  sofa_lounge: 'sofa', sofa_design: 'sofa', sofa_corner: 'sofa', sofa_design_corner: 'sofa', armchair: 'armchair', armchair_design: 'armchair',
  recliner: 'armchair', pouf: 'beanbag', bench: 'sofa', table_coffee: 'coffee_table', table_coffee_glass: 'coffee_table', tv_retro: 'tv', tv_modern: 'tv_4k',
  speaker: 'jukebox', radio: 'record', bookshelf: 'bookshelf', bookcase_closed: 'bookshelf', bookcase_low: 'bookshelf', kitchen_set: 'kitchen',
  kitchen_island: 'island', stove: 'stove', fridge: 'fridge', fridge_large: 'fridge', coffee_bar: 'coffee', microwave_cab: 'kitchen', dining_4: 'dining',
  table_round: 'table', table_cross: 'table', stool_bar: 'chair', desk_study: 'desk', desk_pc: 'pc_desk', desk_corner: 'desk', chair_wood: 'chair',
  chair_cushion: 'chair', chair_modern: 'chair', chair_rounded: 'chair', chair_office: 'office_chair', side_table: 'table', side_table_low: 'table',
  bathtub: 'bathtub', shower: 'shower', bath_sink: 'bath_sink', lamp_floor_round: 'lamp', lamp_floor_square: 'lamp', lamp_table_square: 'lantern',
  plant_potted: 'plant', plant_big: 'monstera', plant_tree: 'lemon_tree', plant_small_a: 'cactus', plant_small_b: 'bonsai', plant_small_c: 'tulips',
  plant_shelf: 'succulents', rug_mat: 'rug', rug_round: 'rug_bunny', rug_square: 'rug_checker', rug_rect: 'rug_woven', rug_rounded: 'rug_cloud',
  gift_pile: 'gifts', wall_mirror: 'mirror', wall_shelf: 'wall_shelf',
};
/** act ของโมเดล → ค่า interact เดิมในฐานข้อมูล (ที่ห้อง 2.5D เข้าใจ) */
export function legacyInteract(def) {
  const a = def?.act || [];
  for (const k of ['wardrobe', 'bed', 'tv', 'lamp', 'sit']) if (a.includes(k)) return k;
  return a[0] || null;
}

export const ACT_TH = {
  sit: 'นั่ง', bed: 'นอน', tv: 'ดูทีวี', lamp: 'เปิด/ปิดไฟ', wardrobe: 'แต่งตัว', cook: 'ทำอาหาร', fridge: 'เปิดตู้เย็น',
  coffee: 'ชงกาแฟ', work: 'ทำงาน', read: 'อ่านหนังสือ', music: 'เปิดเพลง', shower: 'อาบน้ำ', bath: 'แช่อ่าง', wash: 'ซักผ้า', sink: 'ล้างมือ',
};

const HOUSE_CATS = new Set(['furniture', 'rug', 'decor', 'light', 'plant', 'wall_decor']);

/** คืนนิยาม 3D ของสินค้า (null = ไม่มีโมเดล → ไม่แสดงใน 3D) */
export function modelDefOf(item) {
  if (!item) return null;
  const meta = item.asset_meta || {};
  if (item.category === 'floor' || item.category === 'wall' || item.category === 'window') return { surface: item.category };
  return M3D[meta.m3d] || null;
}

/** สีที่ใช้จริงของแต่ละช่อง (asset_meta.tint) — คืน { ชื่อวัสดุ: '#hex' } */
export function materialTints(item) {
  const meta = item?.asset_meta || {};
  const t = meta.tint || {};
  const out = {};
  for (const [slot, hex] of Object.entries(t)) {
    if (!/^#[0-9a-f]{6}$/i.test(String(hex))) continue;
    for (const mat of TINT_SLOTS[slot] || []) out[mat] = String(hex).toLowerCase();
  }
  return out;
}

/** ชื่อโมเดล .glb ทั้งหมดที่สินค้าชิ้นนี้ต้องโหลด */
export function modelNamesOf(item) {
  const def = modelDefOf(item);
  if (!def) return [];
  if (def.surface === 'floor') return [SURFACE.floor.model];
  if (def.surface === 'wall') return [SURFACE.wall.model];
  if (def.surface === 'window') return [SURFACE.window[item.asset_meta?.style] || SURFACE.window.classic];
  return [...new Set(def.parts.map((x) => x.m))];
}

/** ตรวจความถูกต้องของทะเบียนกับขนาดโมเดลจริง (manifest.json) — คืนรายการปัญหา */
export function validateRegistry(manifest, catalog = []) {
  const models = manifest?.models || {};
  const bad = [];
  for (const [id, def] of Object.entries(M3D)) {
    const W = def.grid[0] * CELL, D = def.grid[1] * CELL;
    for (const part of def.parts) {
      const mm = models[part.m];
      if (!mm) { bad.push(`${id}: ไม่มีโมเดล ${part.m}`); continue; }
      const sx = (part.r % 2 ? mm.size[2] : mm.size[0]) * part.s;
      const sz = (part.r % 2 ? mm.size[0] : mm.size[2]) * part.s;
      if (sx > W + 0.06 || sz > D + 0.06) bad.push(`${id}: ${part.m} ใหญ่เกิน footprint (${sx.toFixed(2)}×${sz.toFixed(2)} > ${W}×${D})`);
    }
    for (const sl of def.tint) if (!TINT_SLOTS[sl]) bad.push(`${id}: ช่องสี ${sl} ไม่รู้จัก`);
  }
  for (const it of catalog) {
    if (!HOUSE_CATS.has(it.category) || it.active === false) continue;
    const def = modelDefOf(it);
    if (!def) { bad.push(`${it.code}: ยังไม่ผูกโมเดล 3D`); continue; }
    if (def.grid && (def.grid[0] !== it.grid_w || def.grid[1] !== it.grid_h)) bad.push(`${it.code}: grid ${it.grid_w}×${it.grid_h} ≠ โมเดล ${def.grid.join('×')}`);
  }
  return bad;
}
