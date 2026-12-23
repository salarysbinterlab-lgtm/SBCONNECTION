#!/usr/bin/env python3
# map/build_map.py — แปลง "SB_Lay Out.xlsx" → frontend/maps/sb_factory.json (+ รูปตรวจทาน)  · #0292 (บริษัท SB · M1)
#   ใช้: pip install openpyxl pillow   แล้ว   python map/build_map.py
#   กติกา (ตกลงกับผู้ใช้ 2026-12-23):
#     • 1 ช่องในไฟล์ = 0.5 ม. (ระยะเสา 6 ม. = 12 ช่อง) → ย่อครึ่ง: 1 ช่องเกม = 1 ม. (2×2 ช่องในไฟล์)
#     • กรอบดำนอก (คอลัมน์ 2–187 × แถว 3–184) = กำแพงโรงงาน
#     • พื้น: เขียว / เหลือง / เขียวอ่อน ตามไฟล์ · ที่เหลือ = เทาอ่อน · ไม่มีห้องล็อก (เดินได้ทุกห้อง)
#     • ห้องที่ไฟล์ไม่ได้วาดประตู → เจาะประตูอัตโนมัติ 1 ช่อง กลางผนังที่ติดพื้นที่เดินถึงยาวที่สุด
import json, sys, collections, os
from collections import deque
import openpyxl

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'SB_Lay Out.xlsx')
OUT = os.path.join(HERE, '..', 'frontend', 'maps', 'sb_factory.json')
PNG = os.path.join(HERE, 'sb_factory_check.png')
C0, R0, C1, R1 = 2, 3, 187, 184            # เส้นกำแพงโรงงาน (ขอบซ้าย/บน/ขวา/ล่าง ของช่องในไฟล์)
FLOOR = {'FF00B050': 'g', 'FFFFFF00': 'y', 'FF66FF99': 'm', 'FF99FF99': 'm'}
SKIP_TXT = {'6 m.', '1 :', 'มาตราส่วน', 'Ground Floor', 'พื้นที่สะอาด'}

ws = openpyxl.load_workbook(SRC).worksheets[0]
FW, FH = C1 - C0, R1 - R0
V = [[0] * (FW + 1) for _ in range(FH)]
H = [[0] * FW for _ in range(FH + 1)]
F = [[None] * FW for _ in range(FH)]
labels_raw = []
for row in ws.iter_rows(min_row=1, max_row=ws.max_row):
    for c in row:
        cc, rr, b = c.column - C0, c.row - R0, c.border
        if 0 <= rr < FH:
            if b.left.style and 0 <= cc <= FW: V[rr][cc] = 1
            if b.right.style and 0 <= cc + 1 <= FW: V[rr][cc + 1] = 1
        if 0 <= cc < FW:
            if b.top.style and 0 <= rr <= FH: H[rr][cc] = 1
            if b.bottom.style and 0 <= rr + 1 <= FH: H[rr + 1][cc] = 1
        if 0 <= rr < FH and 0 <= cc < FW and c.fill.fill_type == 'solid':
            rgb = c.fill.fgColor.rgb
            F[rr][cc] = FLOOR.get(rgb, 'w' if rgb == 'FFFFFFFF' else 'n') if isinstance(rgb, str) else 'w'  # สีธีม (กล่องข้อความ) = ใช้สีรอบ ๆ
        v = c.value
        if v is not None and not isinstance(v, (int, float)):
            t = str(v).strip()
            if t and t not in SKIP_TXT and 0 <= rr < FH and 0 <= cc < FW:
                labels_raw.append([cc, rr, t])

# ── ย่อครึ่ง ──
W, Hh = (FW + 1) // 2, (FH + 1) // 2
cV = [[0] * (W + 1) for _ in range(Hh)]
cH = [[0] * W for _ in range(Hh + 1)]
for r in range(Hh):
    for c in range(W + 1):
        fc = min(2 * c, FW)
        rows = [fr for fr in (2 * r, 2 * r + 1) if fr < FH]
        cV[r][c] = 1 if sum(V[fr][fc] for fr in rows) >= len(rows) else 0
for r in range(Hh + 1):
    for c in range(W):
        fr = min(2 * r, FH)
        cols = [fc for fc in (2 * c, 2 * c + 1) if fc < FW]
        cH[r][c] = 1 if sum(H[fr][fc] for fc in cols) >= len(cols) else 0
for r in range(Hh): cV[r][0] = cV[r][W] = 2          # 2 = กำแพงโรงงาน
for c in range(W): cH[0][c] = cH[Hh][c] = 2

floor = [['n'] * W for _ in range(Hh)]
for r in range(Hh):
    for c in range(W):
        cnt = collections.Counter(F[fr][fc] for fr in (2 * r, 2 * r + 1) for fc in (2 * c, 2 * c + 1) if fr < FH and fc < FW)
        cnt.pop(None, None); w = cnt.pop('w', 0)
        floor[r][c] = cnt.most_common(1)[0][0] if cnt else ('w' if w else 'n')
# ช่องสีขาว (กล่องข้อความ) → ใช้สีพื้นรอบ ๆ
for _ in range(4):
    for r in range(Hh):
        for c in range(W):
            if floor[r][c] == 'w':
                nb = collections.Counter(floor[r + dr][c + dc] for dr, dc in ((0, 1), (0, -1), (1, 0), (-1, 0)) if 0 <= r + dr < Hh and 0 <= c + dc < W and floor[r + dr][c + dc] not in ('w',))
                floor[r][c] = nb.most_common(1)[0][0] if nb else 'w'
for r in range(Hh):
    for c in range(W):
        if floor[r][c] == 'w': floor[r][c] = 'n'

# กล่องข้อความไม่มีสีพื้น (หย่อมเทาเล็ก ≤ 24 ช่อง ล้อมด้วยสีเดียว) → ใช้สีห้องนั้น
_done = set()
for r in range(Hh):
    for c in range(W):
        if floor[r][c] != 'n' or (r, c) in _done: continue
        blob, q, edge = {(r, c)}, deque([(r, c)]), collections.Counter()
        while q:
            y, x = q.popleft()
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                ny, nx = y + dy, x + dx
                if not (0 <= ny < Hh and 0 <= nx < W): edge['out'] += 1; continue
                if floor[ny][nx] == 'n':
                    if (ny, nx) not in blob: blob.add((ny, nx)); q.append((ny, nx))
                else: edge[floor[ny][nx]] += 1
            if len(blob) > 24: break
        _done |= blob
        if len(blob) <= 24 and len(edge) == 1 and 'out' not in edge:
            col = next(iter(edge))
            for y, x in blob: floor[y][x] = col
def nbrs(r, c):
    if c + 1 < W and not cV[r][c + 1]: yield r, c + 1
    if c - 1 >= 0 and not cV[r][c]: yield r, c - 1
    if r + 1 < Hh and not cH[r + 1][c]: yield r + 1, c
    if r - 1 >= 0 and not cH[r][c]: yield r - 1, c
def flood(start):
    seen = {start}; q = deque([start])
    while q:
        p = q.popleft()
        for n in nbrs(*p):
            if n not in seen: seen.add(n); q.append(n)
    return seen

SPAWN = (Hh - 4, 46)                     # ลานหน้าอาคาร (ใกล้ประตูใหญ่ด้านล่าง)
ASSEMBLY = (37, 2)                       # ป้ายจุดรวมพล (ในไฟล์อยู่ริมกำแพงซ้าย)
reach = flood(SPAWN)
# ห้องปิดที่แคบมาก (กว้าง ≤ 1 ช่อง หรือพื้นที่ ≤ 4 ช่อง) = เครื่องจักร/สายพาน/ตู้ → เป็นบล็อกทึบ ไม่เจาะประตู
solid = set()
_left = {(r, c) for r in range(Hh) for c in range(W)} - reach
while _left:
    reg = flood(next(iter(_left))); _left -= reg
    rs = [p[0] for p in reg]; cs = [p[1] for p in reg]
    if min(max(rs) - min(rs), max(cs) - min(cs)) + 1 <= 1 or len(reg) <= 4: solid |= reg
doors = []
for it in range(200):
    allc = {(r, c) for r in range(Hh) for c in range(W)}
    left = allc - reach - solid
    if not left: break
    progress = False
    seen_regions = set()
    for s in sorted(left):
        if s in seen_regions: continue
        region = flood(s); seen_regions |= region
        # ขอบที่ติดพื้นที่เดินถึง: ('v', r, c) = เส้นแนวตั้งซ้ายของช่อง c · ('h', r, c) = เส้นแนวนอนบนของช่อง r
        edges = []
        for (r, c) in region:
            if c + 1 < W and (r, c + 1) in reach and cV[r][c + 1] == 1: edges.append(('v', c + 1, r))
            if c - 1 >= 0 and (r, c - 1) in reach and cV[r][c] == 1: edges.append(('v', c, r))
            if r + 1 < Hh and (r + 1, c) in reach and cH[r + 1][c] == 1: edges.append(('h', r + 1, c))
            if r - 1 >= 0 and (r - 1, c) in reach and cH[r][c] == 1: edges.append(('h', r, c))
        if not edges: continue
        # รวมเป็นช่วงต่อเนื่องบนเส้นเดียวกัน แล้วเลือกช่วงที่ยาวที่สุด → เปิดกลางช่วง
        runs = collections.defaultdict(list)
        for k, line, pos in edges: runs[(k, line)].append(pos)
        best = None
        for (k, line), ps in runs.items():
            ps = sorted(set(ps)); run = [ps[0]]
            for p in ps[1:] + [None]:
                if p is not None and p == run[-1] + 1: run.append(p); continue
                if best is None or len(run) > len(best[2]): best = (k, line, run)
                if p is not None: run = [p]
        k, line, run = best
        mid = run[len(run) // 2]
        if k == 'v': cV[mid][line] = 0; doors.append({'x': line, 'y': mid, 'd': 'v', 'auto': True})
        else: cH[line][mid] = 0; doors.append({'x': mid, 'y': line, 'd': 'h', 'auto': True})
        reach = flood(SPAWN); progress = True
        break
    if not progress: break

unreached = W * Hh - len(reach) - len(solid)
# บล็อกทึบแยกเป็นสี่เหลี่ยม (แต่ละก้อน) ให้เอนจินวาดเป็นเครื่องจักร
blocks = []
_s = set(solid)
while _s:
    reg = flood(next(iter(_s))); _s -= reg
    rs = [p[0] for p in reg]; cs = [p[1] for p in reg]
    blocks.append([min(cs), min(rs), max(cs) - min(cs) + 1, max(rs) - min(rs) + 1])

# ── ป้ายชื่อ: รวมบรรทัดที่อยู่ติดกัน (คอลัมน์ใกล้กัน · แถวห่าง ≤ 3) ──
labels_raw.sort(key=lambda t: (t[0], t[1]))
used = [False] * len(labels_raw); labels = []
for i, (cc, rr, t) in enumerate(labels_raw):
    if used[i]: continue
    txt, last = [t], rr; used[i] = True
    for j in range(i + 1, len(labels_raw)):
        c2, r2, t2 = labels_raw[j]
        if not used[j] and abs(c2 - cc) <= 3 and 0 < r2 - last <= 3:
            txt.append(t2); last = r2; used[j] = True
    labels.append({'x': round(cc / 2 + 1.5, 1), 'y': round((rr + last) / 4 + 0.5, 1), 't': ' '.join(txt)})

# ── เขียน JSON (กะทัดรัด: พื้น = RLE ต่อแถว · กำแพง = ช่วงต่อเนื่อง) ──
def rle(s):
    out, i = [], 0
    while i < len(s):
        j = i
        while j < len(s) and s[j] == s[i]: j += 1
        out.append(f'{j - i}{s[i]}'); i = j
    return ''.join(out)
def runs_v():
    out = []
    for c in range(W + 1):
        r = 0
        while r < Hh:
            if cV[r][c]:
                k, s = cV[r][c], r
                while r < Hh and cV[r][c] == k: r += 1
                out.append([c, s, r - s, k])
            else: r += 1
    return out
def runs_h():
    out = []
    for r in range(Hh + 1):
        c = 0
        while c < W:
            if cH[r][c]:
                k, s = cH[r][c], c
                while c < W and cH[r][c] == k: c += 1
                out.append([s, r, c - s, k])
            else: c += 1
    return out
data = {
    'v': 1, 'id': 'sb_factory', 'name_th': 'บริษัท เอสบี อินเตอร์แลบ', 'name_en': 'SB Interlab',
    'w': W, 'h': Hh, 'cell_m': 1, 'source': 'map/SB_Lay Out.xlsx (1 ช่องไฟล์ = 0.5 ม. · ย่อ 2×2)',
    'palette': {'g': '#4ade80', 'y': '#fde68a', 'm': '#a7f3d0', 'n': '#e5e7eb'},
    'floor': [rle(''.join(row)) for row in floor],
    'wall_v': runs_v(), 'wall_h': runs_h(),   # [x, y, ยาว, ชนิด 1=ผนัง 2=กำแพงโรงงาน]
    'doors': doors, 'blocks': blocks, 'labels': labels,   # blocks = [x, y, กว้าง, ยาว] เครื่องจักร/สายพาน (เดินผ่านไม่ได้)
    'spawn': {'x': SPAWN[1] + 0.5, 'y': SPAWN[0] + 0.5}, 'assembly': {'x': ASSEMBLY[1] + 0.5, 'y': ASSEMBLY[0] + 0.5},
    'stats': {'cells': W * Hh, 'reachable': len(reach), 'solid': len(solid), 'blocks': len(blocks), 'auto_doors': len(doors), 'labels': len(labels)},
}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w', encoding='utf-8') as f: json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
print(json.dumps(data['stats'], ensure_ascii=False), 'unreached', unreached, 'bytes', os.path.getsize(OUT))

# ── รูปตรวจทาน ──
try:
    from PIL import Image, ImageDraw, ImageFont
    S = 12
    im = Image.new('RGB', (W * S + 1, Hh * S + 1), '#ffffff'); d = ImageDraw.Draw(im)
    for r in range(Hh):
        for c in range(W):
            col = '#64748b' if (r, c) in solid else data['palette'][floor[r][c]] if (r, c) in reach else '#fca5a5'
            d.rectangle([c * S, r * S, c * S + S, r * S + S], fill=col)
    for x, y, n, k in data['wall_v']: d.line([x * S, y * S, x * S, (y + n) * S], fill='#000' if k == 2 else '#334155', width=5 if k == 2 else 2)
    for x, y, n, k in data['wall_h']: d.line([x * S, y * S, (x + n) * S, y * S], fill='#000' if k == 2 else '#334155', width=5 if k == 2 else 2)
    for dr in doors:
        x, y = dr['x'] * S, dr['y'] * S
        if dr['d'] == 'v': d.line([x, y, x, y + S], fill='#ef4444', width=4)
        else: d.line([x, y, x + S, y], fill='#ef4444', width=4)
    for p, col in ((data['spawn'], '#2563eb'), (data['assembly'], '#16a34a')):
        d.ellipse([p['x'] * S - 7, p['y'] * S - 7, p['x'] * S + 7, p['y'] * S + 7], fill=col, outline='#fff', width=2)
    fonts = []
    for pth in ('/root/.fonts/prompt-thai-500.ttf', '/root/.fonts/prompt-latin-500.ttf'):
        try: fonts.append(ImageFont.truetype(pth, 11))
        except Exception: fonts.append(ImageFont.load_default())
    for lb in labels:
        x, y = lb['x'] * S, lb['y'] * S - 6
        for ch in lb['t']:
            f = fonts[0] if '\u0e00' <= ch <= '\u0e7f' else fonts[1]
            d.text((x, y), ch, fill='#7f1d1d', font=f)
            if not ('\u0e31' == ch or '\u0e34' <= ch <= '\u0e3a' or '\u0e47' <= ch <= '\u0e4e'): x += d.textlength(ch, font=f)
    im.save(PNG); print('png', PNG)
except ImportError:
    pass
