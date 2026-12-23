# map/build_decor.py — 🏢 บริษัท SB · รอบ N: พื้นตามชนิดห้อง + ของตกแต่ง/ของใช้ได้ + ชั้น 2 (#0300)
#   อ่าน frontend/maps/sb_factory.json → เขียน frontend/maps/sb_factory_decor.json (+ map/sb_decor_check.png)
#   ใช้: python map/build_decor.py   (รันจากโฟลเดอร์โปรเจกต์ · ต้องมี pillow)
import json, math, random, collections, copy, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'frontend', 'maps', 'sb_factory.json')
OUT = os.path.join(ROOT, 'frontend', 'maps', 'sb_factory_decor.json')
PNG = os.path.join(ROOT, 'map', 'sb_decor_check.png')
if len(sys.argv) > 1: SRC, OUT, PNG = sys.argv[1], sys.argv[2], sys.argv[3]
random.seed(20261223)
m = json.load(open(SRC, encoding='utf-8'))
W, H = m['w'], m['h']

# ── ชนิดของ: กว้าง × ยาว (ช่อง) · ทึบ · การใช้งาน ──────────────────────────
#   act: sit · work · lab · use · drink · coffee · scan · clock · board · toggle · box · photo · tv · read · wash · ''
K = {
  # สำนักงาน
  'office_desk': (2, 2, 1, 'work'), 'file_cabinet': (2, 1, 1, ''), 'bookshelf': (2, 1, 1, 'read'), 'printer': (1, 1, 1, 'use'),
  'water_cooler': (1, 1, 1, 'drink'), 'coffee_bar': (2, 1, 1, 'coffee'), 'fan_stand': (1, 1, 1, 'toggle'), 'whiteboard': (2, 1, 1, 'board'),
  'plant_big': (1, 1, 1, ''), 'plant_tree': (1, 1, 1, ''), 'trashcan': (1, 1, 1, ''), 'lamp_floor': (1, 1, 1, 'toggle'),
  'sofa': (2, 1, 1, 'sit'), 'table_coffee': (2, 1, 1, ''), 'tv_board': (2, 1, 1, 'tv'), 'meeting_table': (3, 2, 1, ''), 'chair': (1, 1, 1, 'sit'),
  # แล็บ
  'lab_bench': (2, 1, 1, 'lab'), 'fume_hood': (2, 1, 1, 'lab'), 'microscope': (2, 1, 1, 'lab'), 'scale_bench': (1, 1, 1, 'lab'),
  'lab_fridge': (1, 1, 1, 'use'), 'sink': (1, 1, 1, 'wash'), 'stool': (1, 1, 1, 'sit'), 'chem_shelf': (2, 1, 1, ''),
  # ผลิต
  'filler': (2, 2, 1, 'toggle'), 'steel_table': (2, 1, 1, 'use'), 'crates': (1, 1, 1, ''), 'box': (1, 1, 1, 'box'),
  'mixer': (2, 2, 1, 'toggle'), 'tank': (2, 2, 1, ''), 'drum': (1, 1, 1, ''), 'valve_panel': (1, 1, 1, 'toggle'),
  'conveyor': (1, 1, 1, 'toggle'),
  # คลัง
  'rack': (3, 1, 1, ''), 'pallet': (2, 2, 1, 'box'), 'hand_truck': (1, 1, 1, ''), 'forklift': (2, 3, 1, ''),
  # ห้องน้ำ/เปลี่ยนชุด/Air lock
  'toilet': (1, 1, 1, ''), 'locker': (2, 1, 1, 'use'), 'shoe_rack': (2, 1, 1, ''), 'bench': (2, 1, 1, 'sit'), 'air_shower': (2, 1, 1, 'use'),
  # ระบบ
  'boiler': (3, 2, 1, 'toggle'), 'gas_tank': (1, 1, 1, ''), 'pump': (1, 1, 1, 'toggle'), 'elec_panel': (2, 1, 1, 'toggle'),
  'fire_ext': (1, 1, 1, ''),
  # ส่วนกลาง / นอกอาคาร
  'reception': (4, 2, 1, 'use'), 'logo_wall': (6, 1, 1, 'photo'), 'mascot': (2, 2, 1, 'photo'), 'scanner': (1, 1, 1, 'scan'),
  'time_clock': (1, 1, 1, 'clock'), 'notice': (2, 1, 1, 'board'), 'rug': (3, 2, 0, ''), 'photo_frame': (3, 1, 1, 'photo'),
  'tree': (1, 1, 1, ''), 'lamp_post': (1, 1, 1, 'toggle'), 'flower_bed': (2, 1, 1, ''), 'park_bench': (2, 1, 1, 'sit'),
  'stairs': (5, 2, 0, ''), 'rail': (1, 1, 1, ''),
}

# ── ผังกำแพง (+ ปิดช่องประตูชั่วคราวเพื่อแบ่งห้อง) ──────────────────────────
def walls_of(mm, Wd, Hd):
    vw = [[0] * (Wd + 1) for _ in range(Hd)]; hw = [[0] * Wd for _ in range(Hd + 1)]
    for x, y, n, k in mm['wall_v']:
        for i in range(n):
            if y + i < Hd: vw[y + i][x] = k
    for x, y, n, k in mm['wall_h']:
        for i in range(n):
            if x + i < Wd: hw[y][x + i] = k
    return vw, hw
vw, hw = walls_of(m, W, H)
solid = [[0] * W for _ in range(H)]
for x, y, w, h in m['blocks']:
    for j in range(h):
        for i in range(w): solid[y + j][x + i] = 1
GAP = 4
svw, shw = copy.deepcopy(vw), copy.deepcopy(hw)   # ผังสำหรับแบ่งห้อง (ช่องว่าง ≤ 4 = ประตู)
for x in range(W + 1):
    y = 0
    while y < H:
        if vw[y][x] == 0:
            y2 = y
            while y2 < H and vw[y2][x] == 0: y2 += 1
            if y > 0 and y2 < H and y2 - y <= GAP:
                for yy in range(y, y2): svw[yy][x] = 9
            y = y2
        else: y += 1
for y in range(H + 1):
    x = 0
    while x < W:
        if hw[y][x] == 0:
            x2 = x
            while x2 < W and hw[y][x2] == 0: x2 += 1
            if x > 0 and x2 < W and x2 - x <= GAP:
                for xx in range(x, x2): shw[y][xx] = 9
            x = x2
        else: x += 1

def passable(vv, hh, x, y, dx, dy):
    if dx == 1: return not vv[y][x + 1]
    if dx == -1: return not vv[y][x]
    if dy == 1: return not hh[y + 1][x]
    return not hh[y][x]

reg = [[-1] * W for _ in range(H)]; regs = []
for sy in range(H):
    for sx in range(W):
        if reg[sy][sx] >= 0: continue
        rid = len(regs); q = [(sx, sy)]; reg[sy][sx] = rid; cells = []
        while q:
            x, y = q.pop(); cells.append((x, y))
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and 0 <= ny < H and reg[ny][nx] < 0 and passable(svw, shw, x, y, dx, dy):
                    reg[ny][nx] = rid; q.append((nx, ny))
        regs.append(cells)

# ── ชนิดห้องจากชื่อป้าย ────────────────────────────────────────────────
def type_of(t):
    s = t.lower()
    rules = [
        ('lab', ['r&d', 'qc', 'ชั่ง']), ('conveyor', ['สายพาน']), ('airlock', ['air lock']),
        ('wc', ['ห้องน้ำ', 'เปลี่ยน', 'รองเท้า', 'ห้องล้าง']), ('pack', ['ห้องบรรจุ', 'package', 'ผ่านการตรวจ']),
        ('mix', ['mixing', 'stock bulk', 'ro di', 'ล้างถัง', 'คว่ำแห้ง', 'น้ำหอม', 'กล่องโหล']),
        ('util', ['boiler', 'gas', 'air pump', 'บำบัด', 'mdb', 'maintenance', 'ลิฟต์']),
        ('office', ['สำนักงาน', 'ฝ่าย', 'document', 'manager', 'วางแผน', 'part']),
        ('lawn', ['สนามหญ้า']), ('store', ['คลัง', 'ห้องเก็บ', 'fg', 'อาคารเก็บ', 'ถ่ายสินค้า', 'ห้อง']),
    ]
    for tp, keys in rules:
        if any(k in s for k in keys): return tp
    return 'store'
FLOOR = {'office': 'w', 'lab': 't', 'pack': 'e', 'conveyor': 'g', 'mix': 'b', 'store': 'c', 'wc': 'k', 'airlock': 't',
         'util': 'c', 'hall': 'h', 'yard': 'a', 'lawn': 'l', 'center': 'm', 'room': 'c'}

labels = m['labels']
zone = [[None] * W for _ in range(H)]   # (ชนิด, รหัสโซน)
zones = {}
CENTER_REG = reg[int(m['spawn']['y'])][int(m['spawn']['x'])]
for rid, cells in enumerate(regs):
    labs = [(i, l) for i, l in enumerate(labels) if reg[int(l['y'])][int(l['x'])] == rid]
    xs = [c[0] for c in cells]; ys = [c[1] for c in cells]
    bw, bh = max(xs) - min(xs) + 1, max(ys) - min(ys) + 1
    for (x, y) in cells:
        if rid == CENTER_REG: key = ('center', 'c%d' % rid)
        elif rid == 0:
            best = None
            for i, l in labs:
                d = math.hypot(l['x'] - x - .5, l['y'] - y - .5)
                if d < 7 and (best is None or d < best[0]): best = (d, i, l)
            key = ('lawn', 'L%d' % best[1]) if best and type_of(best[2]['t']) == 'lawn' else ('yard', 'yard')
        elif labs:
            d, i, l = min(((math.hypot(l['x'] - x - .5, l['y'] - y - .5), i, l) for i, l in labs), key=lambda q: q[0])
            key = (type_of(l['t']), 'L%d' % i)
        else:
            key = ('hall', 'r%d' % rid) if min(bw, bh) <= 4 or len(cells) < 0.45 * bw * bh else ('room', 'r%d' % rid)
        zone[y][x] = key
        zones.setdefault(key, []).append((x, y))

# ── ชั้น 2 (เหนือส่วนขวาของล็อบบี้) ────────────────────────────────────
L2 = {'x': 60, 'y': 80, 'w': 20, 'h': 11, 'elev': 1.3}
STAIRS = {'x': 55, 'y': 82, 'w': 5, 'h': 2, 'dir': 'e', 'l1_exit': [53.5, 83.0], 'l2_exit': [61.5, 83.0]}

# ── วางของชั้น 1 ───────────────────────────────────────────────────────
occ = [[solid[y][x] for x in range(W)] for y in range(H)]
reserved = [[0] * W for _ in range(H)]
def reserve(x, y, r=1):
    for j in range(-r, r + 1):
        for i in range(-r, r + 1):
            if 0 <= x + i < W and 0 <= y + j < H: reserved[y + j][x + i] = 1
# ช่องประตู/ช่องว่างระหว่างห้อง + จุดเกิด + ป้าย ต้องว่างเสมอ
for y in range(H):
    for x in range(W):
        if svw[y][x] == 9 or svw[y][x + 1] == 9 or shw[y][x] == 9 or shw[y + 1][x] == 9: reserve(x, y, 1)
for d in m['doors']: reserve(d['x'], d['y'], 1)
SPAWN = [44.5, 84.5]
reserve(int(SPAWN[0]), int(SPAWN[1]), 1)
reserve(int(m['assembly']['x']), int(m['assembly']['y']), 1)
for yy in range(STAIRS['y'] - 1, STAIRS['y'] + STAIRS['h'] + 1):
    for xx in range(STAIRS['x'] - 3, STAIRS['x'] + STAIRS['w']):
        if 0 <= xx < W: reserved[yy][xx] = 1
items = []    # [kind, gx, gy, r] (+ w, h สำหรับสายพาน)

def dims(k, r):
    w, h = K[k][0], K[k][1]
    return (h, w) if r % 2 else (w, h)
def front_cell(k, gx, gy, r):
    w, h = dims(k, r)
    cx, cy = gx + w // 2, gy + h // 2
    if r == 0: return (gx + (w - 1) // 2, gy + h)
    if r == 2: return (gx + (w - 1) // 2, gy - 1)
    if r == 1: return (gx - 1, gy + (h - 1) // 2)
    return (gx + w, gy + (h - 1) // 2)
def inside_ok(x, y): return 0 <= x < W and 0 <= y < H
def cells_of(k, gx, gy, r):
    w, h = dims(k, r)
    return [(gx + i, gy + j) for j in range(h) for i in range(w)]
def edges_clear(cells):
    # ห้ามมีกำแพงจริงผ่ากลางชิ้น
    s = set(cells)
    for (x, y) in cells:
        if (x + 1, y) in s and vw[y][x + 1]: return False
        if (x, y + 1) in s and hw[y + 1][x]: return False
    return True
def can_place(k, gx, gy, r, zkey, need_front=True):
    cs = cells_of(k, gx, gy, r)
    for (x, y) in cs:
        if not inside_ok(x, y) or zone[y][x] != zkey: return False
        if K[k][2] and (occ[y][x] or reserved[y][x]): return False
    if not edges_clear(cs): return False
    if need_front and K[k][3]:
        fx, fy = front_cell(k, gx, gy, r)
        if not inside_ok(fx, fy) or occ[fy][fx] or zone[fy][fx] != zkey: return False
    return True
def zone_connected(zkey):
    cells = [c for c in zones[zkey] if not occ[c[1]][c[0]]]
    if not cells: return True
    s = set(cells); start = cells[0]; seen = {start}; q = [start]
    while q:
        x, y = q.pop()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (x + dx, y + dy)
            if n in s and n not in seen and passable(vw, hw, x, y, dx, dy): seen.add(n); q.append(n)
    # ทุกช่องว่างในโซนต้องเดินถึงกัน (ยกเว้นซอกเล็ก ≤ 2 ช่อง)
    return len(seen) >= len(s) - 2
def place(k, gx, gy, r, zkey, extra=None, need_front=True, check=True):
    if not can_place(k, gx, gy, r, zkey, need_front): return False
    cs = cells_of(k, gx, gy, r)
    if K[k][2]:
        for (x, y) in cs: occ[y][x] = 1
        if check and not zone_connected(zkey):
            for (x, y) in cs: occ[y][x] = 0
            return False
    if K[k][3] and need_front:
        fx, fy = front_cell(k, gx, gy, r)
        if inside_ok(fx, fy): reserved[fy][fx] = 1
    items.append([k, gx, gy, r] + (extra or []))
    return True

def wall_slots(zkey):
    """ช่องติดกำแพงจริง → [(x, y, r)] r = ทิศที่ของหันหน้า"""
    out = []
    for (x, y) in zones[zkey]:
        if hw[y][x]: out.append((x, y, 0))
        if hw[y + 1][x]: out.append((x, y, 2))
        if vw[y][x]: out.append((x, y, 3))
        if vw[y][x + 1]: out.append((x, y, 1))
    random.shuffle(out)
    return out
def along_walls(zkey, kinds, n):
    placed = 0
    for (x, y, r) in wall_slots(zkey):
        if placed >= n: break
        k = kinds[placed % len(kinds)]
        w, h = dims(k, r)
        gx = x if r in (0, 2, 3) else x - w + 1
        gy = y if r in (0, 1, 3) else y - h + 1
        if r in (1, 3): gy = y
        if r == 2: gy = y - h + 1
        if r == 1: gx = x - w + 1
        if place(k, gx, gy, r, zkey): placed += 1
    return placed
def interior(zkey, k, sx, sy, r=0, maxn=99, margin=1):
    cells = zones[zkey]
    x0 = min(c[0] for c in cells) + margin; y0 = min(c[1] for c in cells) + margin
    x1 = max(c[0] for c in cells) - margin; y1 = max(c[1] for c in cells) - margin
    n = 0
    for gy in range(y0, y1 + 1, sy):
        for gx in range(x0, x1 + 1, sx):
            if n >= maxn: return n
            if place(k, gx, gy, r, zkey): n += 1
    return n

# สายพานเดิม (blocks) = ของใช้ได้ (เปิด/ปิดสายพาน)
for x, y, w, h in m['blocks']:
    items.append(['conveyor', x, y, 0, w, h])

order = sorted(zones.keys(), key=lambda k: (k[0] != 'center', -len(zones[k])))
for zkey in order:
    tp = zkey[0]; area = len(zones[zkey])
    if tp == 'office':
        interior(zkey, 'office_desk', 3, 3, 0)
        along_walls(zkey, ['file_cabinet', 'plant_big', 'printer', 'bookshelf', 'water_cooler', 'fan_stand', 'whiteboard', 'lamp_floor', 'trashcan'], max(3, area // 10))
        if area > 60: along_walls(zkey, ['coffee_bar'], 1)
    elif tp == 'lab':
        interior(zkey, 'lab_bench', 3, 3, 0)
        along_walls(zkey, ['fume_hood', 'sink', 'microscope', 'lab_fridge', 'scale_bench', 'chem_shelf', 'fire_ext'], max(3, area // 8))
    elif tp == 'pack':
        interior(zkey, 'filler', 4, 4, 0, maxn=max(1, area // 30))
        interior(zkey, 'steel_table', 3, 3, 0, maxn=2)
        along_walls(zkey, ['crates', 'box', 'fan_stand', 'trashcan', 'box'], max(3, area // 10))
    elif tp == 'conveyor':
        along_walls(zkey, ['box', 'crates'], 1)
    elif tp == 'mix':
        interior(zkey, 'mixer', 4, 4, 0, maxn=max(1, area // 20))
        along_walls(zkey, ['tank', 'drum', 'valve_panel', 'drum', 'elec_panel'], max(3, area // 10))
    elif tp in ('store', 'room'):
        along_walls(zkey, ['rack', 'rack', 'box', 'crates'], max(3, area // 6))
        interior(zkey, 'pallet', 4, 4, 0, maxn=max(1, area // 25))
        interior(zkey, 'hand_truck', 7, 7, 0, maxn=1)
        if area > 300: interior(zkey, 'forklift', 9, 6, 0, maxn=1)
    elif tp == 'wc':
        lbl = labels[int(zkey[1][1:])]['t'] if zkey[1].startswith('L') else ''
        if 'เปลี่ยน' in lbl: along_walls(zkey, ['locker', 'locker', 'bench'], max(2, area // 5))
        elif 'รองเท้า' in lbl: along_walls(zkey, ['shoe_rack', 'bench'], max(2, area // 6))
        elif 'ล้าง' in lbl: along_walls(zkey, ['sink', 'steel_table', 'drum'], max(2, area // 8))
        else: along_walls(zkey, ['toilet', 'sink', 'toilet'], max(2, area // 5))
    elif tp == 'airlock':
        along_walls(zkey, ['air_shower'], 1)
    elif tp == 'util':
        lbl = labels[int(zkey[1][1:])]['t'] if zkey[1].startswith('L') else ''
        if 'Boiler' in lbl: interior(zkey, 'boiler', 4, 4, 0, maxn=1)
        if 'Gas' in lbl: along_walls(zkey, ['gas_tank'] * 4, 4)
        along_walls(zkey, ['elec_panel', 'pump', 'drum', 'fire_ext'], max(2, area // 12))
    elif tp == 'hall':
        along_walls(zkey, ['fire_ext', 'plant_big', 'trashcan'], max(1, area // 40))
    elif tp == 'lawn':
        interior(zkey, 'tree', 3, 3, 0, maxn=12)
        interior(zkey, 'park_bench', 5, 4, 0, maxn=4)
    elif tp == 'yard':
        pass  # ทำด้านล่าง (รอบอาคาร)

# ── ส่วนกลาง (ล็อบบี้) — วางเอง ──────────────────────────────────────
CZ = ('center', 'c%d' % CENTER_REG)
def C(k, gx, gy, r=0, nf=None):
    need = K[k][3] not in ('sit',) if nf is None else not nf
    if not place(k, gx, gy, r, CZ, need_front=need, check=False):
        print('  ! center skip', k, gx, gy, r)
# ประตูสแกนหน้า 3 ตู้ ที่ทางเข้าฝั่งตะวันตก (เดินผ่านช่อง y=83 / 85) + เครื่องตอกบัตร
for y in (82, 84, 86): C('scanner', 41, y, 1, nf=True)
C('time_clock', 39, 81, 3)
C('logo_wall', 44, 80, 0, nf=True); C('reception', 45, 81, 0); C('mascot', 42, 87, 0)
C('rug', 49, 82, 0); C('sofa', 50, 81, 0); C('table_coffee', 50, 83, 0); C('sofa', 50, 85, 2)
C('plant_tree', 49, 81); C('plant_tree', 60, 82); C('plant_big', 53, 85); C('lamp_floor', 49, 85)
C('tv_board', 56, 80, 0); C('notice', 58, 80, 0)
C('water_cooler', 55, 85, 2); C('coffee_bar', 57, 85, 2)
C('photo_frame', 61, 80, 0)
# ท่าเรือส่งของ (ช่องระหว่างผนังสั้นด้านล่าง)
for x in (45, 47, 50, 52): C('pallet', x, 87, 0, nf=True)
C('hand_truck', 49, 88, 0); C('box', 56, 88); C('box', 57, 89); C('crates', 56, 90)
# ใต้ชั้น 2 (ฝั่งขวา): มุมประชุม + มุมรับรอง
C('meeting_table', 65, 83, 0)
for (x, y, r) in ((65, 82, 0), (66, 82, 0), (67, 82, 0), (65, 85, 2), (66, 85, 2), (67, 85, 2)): C('chair', x, y, r)
C('rug', 71, 82, 0); C('sofa', 71, 81, 0); C('sofa', 74, 81, 0); C('table_coffee', 72, 83, 0)
C('plant_tree', 78, 81); C('plant_tree', 78, 89); C('plant_big', 64, 80)
C('coffee_bar', 70, 90, 2); C('water_cooler', 74, 90, 2); C('notice', 62, 90, 2)
C('fan_stand', 64, 89); C('lamp_floor', 70, 86); C('trashcan', 60, 89); C('park_bench', 66, 89, 2); C('park_bench', 75, 87, 0)
items.append(['stairs', STAIRS['x'], STAIRS['y'], 0])

# ── นอกอาคาร: ต้นไม้ริมกำแพงโรงงาน + โคมไฟ ───────────────────────────
YZ = ('yard', 'yard')
yard_wall = [(x, y, r) for (x, y, r) in wall_slots(YZ)]
yard_wall.sort(key=lambda s: (s[1], s[0]))
n = 0
for i, (x, y, r) in enumerate(yard_wall):
    if i % 5 == 0 and place('tree', x, y, r, YZ): n += 1
    elif i % 11 == 3 and place('lamp_post', x, y, r, YZ): n += 1
print('yard items', n)

# ── ตรวจว่ายังเดินถึงทุกป้าย/จุด ──────────────────────────────────────
def reach_from(sx, sy, occg, vv, hh, Wd, Hd):
    seen = {(sx, sy)}; q = [(sx, sy)]
    while q:
        x, y = q.pop()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < Wd and 0 <= ny < Hd and (nx, ny) not in seen and not occg[ny][nx] and passable(vv, hh, x, y, dx, dy):
                seen.add((nx, ny)); q.append((nx, ny))
    return seen
R1 = reach_from(int(SPAWN[0]), int(SPAWN[1]), occ, vw, hw, W, H)
miss = []
for l in labels:
    x, y = int(l['x']), int(l['y'])
    if (x, y) in R1: continue
    if not any((x + dx, y + dy) in R1 for dx in range(-2, 3) for dy in range(-2, 3)): miss.append(l['t'])
print('labels unreachable:', miss)
# ของที่ใช้ได้ต้องมีจุดยืนเดินถึง
bad = 0
for it in items:
    k = it[0]
    if K[k][3] and k not in ('conveyor', 'stairs'):
        fx, fy = front_cell(k, it[1], it[2], it[3])
        if (fx, fy) not in R1: bad += 1
print('items', len(items), 'use-spot unreachable', bad)
def usable(it):
    k = it[0]
    if not K[k][3] or k in ('conveyor', 'stairs') or K[k][3] == 'sit': return True
    return front_cell(k, it[1], it[2], it[3]) in R1
items[:] = [it for it in items if usable(it) or it[0] in ('scanner',)]
print('items after drop', len(items))

# ── ชั้น 2: R&D · QCM · HR · จัดซื้อ + โถงบันได ──────────────────────
X0, Y0, LW, LH = L2['x'], L2['y'], L2['w'], L2['h']
wv2, wh2 = [], []
def V(x, y, n, k=1): wv2.append([x, y, n, k])
def Hh(x, y, n, k=1): wh2.append([x, y, n, k])
# ขอบชั้น (ราวกระจก = 3)
Hh(X0, Y0, LW, 3); Hh(X0, Y0 + LH, LW, 3); V(X0 + LW, Y0, LH, 3)
V(X0, Y0, 2, 3); V(X0, Y0 + 4, LH - 4, 3)          # ช่องว่างแถว y=82..83 = ทางขึ้นบันได
# ห้องแถวบน (y 80..84): R&D x63..72 · QCM x73..79 · โถง x60..62 · ทางเดิน y85..86 · แถวล่าง y87..90: HR x63..70 · จัดซื้อ x71..79
V(63, 80, 5); V(73, 80, 5)
Hh(63, 85, 3); Hh(68, 85, 5); Hh(73, 85, 2); Hh(77, 85, 3)      # ประตู R&D x66–67 · QCM x75–76
Hh(63, 87, 3); Hh(68, 87, 3); Hh(71, 87, 3); Hh(76, 87, 4)      # ประตู HR x66–67 · จัดซื้อ x74–75
V(63, 87, 4); V(71, 87, 4)
lab2 = [{'x': 68.0, 'y': 82.5, 't': 'แล็บ R&D'}, {'x': 76.5, 'y': 82.5, 't': 'ห้อง QCM'}, {'x': 67.0, 'y': 89.0, 't': 'ห้อง HR'},
        {'x': 75.5, 'y': 89.0, 't': 'ห้องจัดซื้อ'}, {'x': 61.5, 'y': 86.5, 't': 'โถงบันได ชั้น 2'}]
vw2, hw2 = walls_of({'wall_v': wv2, 'wall_h': wh2}, W, H)
occ2 = [[0 if (X0 <= x < X0 + LW and Y0 <= y < Y0 + LH) or (STAIRS['x'] <= x < STAIRS['x'] + STAIRS['w'] and STAIRS['y'] <= y < STAIRS['y'] + STAIRS['h']) else 1
         for x in range(W)] for y in range(H)]
items2 = []
def zone2(x, y):
    if not (X0 <= x < X0 + LW and Y0 <= y < Y0 + LH): return None
    if x < X0 + 3: return 'hall'
    if y < Y0 + 5: return 'lab' if x < 73 else 'qcm'
    if y < Y0 + 7: return 'hall'
    return 'hr' if x < 71 else 'buy'
floor2 = {'lab': 't', 'qcm': 't', 'hr': 'w', 'buy': 'w', 'hall': 'p'}
def P2(k, gx, gy, r=0):
    cs = cells_of(k, gx, gy, r)
    z = zone2(*cs[0])
    for (x, y) in cs:
        if occ2[y][x] or zone2(x, y) != z: print('  ! L2 skip', k, gx, gy); return
    s = set(cs)
    for (x, y) in cs:
        if (x + 1, y) in s and vw2[y][x + 1]: print('  ! L2 wall', k, gx, gy); return
        if (x, y + 1) in s and hw2[y + 1][x]: print('  ! L2 wall', k, gx, gy); return
    if K[k][2]:
        for (x, y) in cs: occ2[y][x] = 1
    items2.append([k, gx, gy, r])
# R&D (x63..72, y80..84)
P2('fume_hood', 63, 80, 0); P2('fume_hood', 65, 80, 0); P2('chem_shelf', 67, 80, 0); P2('lab_fridge', 69, 80, 0); P2('sink', 70, 80, 0); P2('microscope', 71, 80, 0)
P2('lab_bench', 64, 82, 0); P2('lab_bench', 68, 82, 0); P2('stool', 64, 83, 2); P2('stool', 68, 83, 2); P2('scale_bench', 72, 83, 1)
# QCM (x73..79)
P2('lab_bench', 74, 80, 0); P2('microscope', 77, 80, 0); P2('scale_bench', 79, 82, 1); P2('lab_bench', 74, 83, 2); P2('chem_shelf', 77, 84, 2)
# HR (x63..70, y87..90)
P2('office_desk', 64, 88, 0); P2('office_desk', 67, 88, 0); P2('file_cabinet', 69, 87, 1); P2('plant_big', 63, 90); P2('water_cooler', 70, 90); P2('notice', 66, 90, 2) if False else None
# จัดซื้อ (x71..79)
P2('office_desk', 72, 88, 0); P2('office_desk', 75, 88, 0); P2('bookshelf', 78, 87, 1); P2('printer', 79, 90); P2('plant_big', 71, 90)
# โถง
P2('plant_tree', 60, 80); P2('sofa', 60, 88, 3); P2('water_cooler', 60, 90); P2('notice', 61, 80, 0) if False else None
R2 = reach_from(61, 83, occ2, vw2, hw2, W, H)
miss2 = [l['t'] for l in lab2 if (int(l['x']), int(l['y'])) not in R2 and not any((int(l['x']) + dx, int(l['y']) + dy) in R2 for dx in (-1, 0, 1) for dy in (-1, 0, 1))]
print('L2 items', len(items2), 'unreachable', miss2)

def rle_rows(get):
    out = []
    for y in range(H):
        s, run, prev = '', 0, None
        for x in range(W):
            c = get(x, y)
            if c == prev: run += 1
            else:
                if prev is not None: s += f'{run}{prev}'
                prev, run = c, 1
        s += f'{run}{prev}'
        out.append(s)
    return out
floor1 = rle_rows(lambda x, y: FLOOR.get(zone[y][x][0], 'c'))
floor2r = rle_rows(lambda x, y: floor2.get(zone2(x, y), 'o') if zone2(x, y) else ('p' if not occ2[y][x] else 'o'))
counts = collections.Counter(i[0] for i in items)
out = {
    'v': 1, 'src': 'sb_factory', 'kinds': {k: {'g': [v[0], v[1]], 's': v[2], 'a': v[3]} for k, v in K.items()},
    'floor_kinds': {'w': 'ไม้', 't': 'กระเบื้องขาว', 'e': 'อีพ็อกซีเขียว', 'g': 'อีพ็อกซีเทา', 'b': 'อีพ็อกซีฟ้า', 'c': 'คอนกรีตขัดมัน',
                    'k': 'กระเบื้องห้องน้ำ', 'h': 'ทางเดิน', 'a': 'ลานนอกอาคาร', 'l': 'หญ้า', 'm': 'หินอ่อนล็อบบี้', 'p': 'พื้นโถง', 'o': 'ไม่มีพื้น'},
    'center': {'x': 47.5, 'y': 84.5, 't': '🏢 ล็อบบี้ SB (ส่วนกลาง)'}, 'spawn': {'x': SPAWN[0], 'y': SPAWN[1]},
    'stairs': STAIRS,
    'levels': [
        {'id': 1, 'elev': 0, 'floor': floor1, 'items': items},
        {'id': 2, 'elev': L2['elev'], 'rect': [X0, Y0, LW, LH], 'floor': floor2r, 'wall_v': wv2, 'wall_h': wh2, 'labels': lab2, 'items': items2},
    ],
    'stats': {'items1': len(items), 'items2': len(items2), 'kinds_used': len(counts), 'top': counts.most_common(12)},
}
json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('wrote', OUT, os.path.getsize(OUT), 'bytes', out['stats'])

# ── ภาพตรวจ ─────────────────────────────────────────────────────────
try:
    from PIL import Image, ImageDraw
    k = 8
    FC = {'w': (214, 178, 130), 't': (235, 240, 245), 'e': (170, 214, 190), 'g': (190, 196, 204), 'b': (176, 200, 222), 'c': (205, 205, 200),
          'k': (200, 225, 235), 'h': (225, 225, 218), 'a': (160, 160, 165), 'l': (130, 190, 110), 'm': (240, 230, 214)}
    im = Image.new('RGB', (W * k * 2 + 20, H * k), 'white'); d = ImageDraw.Draw(im)
    for y in range(H):
        for x in range(W):
            d.rectangle([x * k, y * k, x * k + k - 1, y * k + k - 1], fill=FC.get(FLOOR.get(zone[y][x][0], 'c')))
    for x, y, n, kk in m['wall_v']: d.line([x * k, y * k, x * k, (y + n) * k], fill='black', width=1 if kk == 1 else 3)
    for x, y, n, kk in m['wall_h']: d.line([x * k, y * k, (x + n) * k, y * k], fill='black', width=1 if kk == 1 else 3)
    def draw_items(lst, ox):
        for it in lst:
            kd, gx, gy, r = it[:4]
            w, h = (it[4], it[5]) if kd == 'conveyor' else dims(kd, r)
            col = (60, 60, 60) if K[kd][2] else (120, 120, 255)
            if K[kd][3]: col = (230, 80, 60) if kd != 'conveyor' else (90, 90, 90)
            d.rectangle([ox + gx * k + 1, gy * k + 1, ox + (gx + w) * k - 2, (gy + h) * k - 2], outline=col, width=2)
    draw_items(items, 0)
    ox = W * k + 20
    for y in range(H):
        for x in range(W):
            z = zone2(x, y)
            if z: d.rectangle([ox + x * k, y * k, ox + x * k + k - 1, y * k + k - 1], fill=FC.get(floor2[z]))
    for x, y, n, kk in wv2: d.line([ox + x * k, y * k, ox + x * k, (y + n) * k], fill='black', width=2)
    for x, y, n, kk in wh2: d.line([ox + x * k, y * k, ox + (x + n) * k, y * k], fill='black', width=2)
    draw_items(items2, ox)
    im.save(PNG)
except ImportError:
    pass
