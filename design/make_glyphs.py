#!/usr/bin/env python3
"""線の座標から、横48×縦33のドット絵を作る。結果は glyphs.json。
文字と天気マークの線は、すべて自作の座標。"""
import json, math, sys
W, H = 48, 33

def line(a, b):
    (x0, y0), (x1, y1) = a, b
    n = max(abs(x1 - x0), abs(y1 - y0))
    return [a] if n == 0 else [(math.floor(x0 + (x1 - x0) * i / n + .5), math.floor(y0 + (y1 - y0) * i / n + .5)) for i in range(n + 1)]

def poly(pts):
    out = []
    for a, b in zip(pts, pts[1:]): out += line(a, b)
    return out

def curve(pts, closed=False):
    """細かい点の列を1ドット幅の線にする。角の余分なドットを除く。"""
    c = []
    for x, y in pts:
        p = (math.floor(x + .5), math.floor(y + .5))
        if not c or c[-1] != p: c.append(p)
    if closed and c[0] == c[-1]: c.pop()
    i = 1
    while i < len(c) - 1:
        a, b = c[i - 1], c[i + 1]
        if max(abs(a[0] - b[0]), abs(a[1] - b[1])) == 1: c.pop(i)
        else: i += 1
    return c

def cloud(k, cx, bottom):
    """「雨か雪」の雲。左・上・右の3つのふくらみと平らな底。粗いドットでも形がわかるよう、くびれを深くする。"""
    lobes = [(-10.8, 7.4, 7.4), (-0.9, 15.3, 10.6), (10.8, 8.0, 8.0)]  # 中心x、底からの高さ、半径
    def inside(x, y):
        u, v = (x - cx) / k, (bottom - y) / k
        return v >= -.01 and (any(math.hypot(u - a, v - h) <= r + .1 for a, h, r in lobes) or (-10.8 <= u <= 10.8 and v <= 8))
    return [(x, y) for x in range(W) for y in range(-5, H) if inside(x, y)
            and not all(inside(x + i, y + j) for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1)))]

DROP = [(2, 0), (2, 1), (1, 2), (1, 3), (0, 4), (0, 5)]
def drops(*xs): return [(x + a, 26 + b) for x in xs for a, b in DROP]
def flake(cx, cy):
    return [(cx, cy - 1), (cx - 1, cy), (cx + 1, cy), (cx, cy + 1), (cx, cy)]

def outline(f):
    return [(x, y) for x in range(W) for y in range(H) if f(x, y) and not all(f(x+i, y+j) for i, j in ((1,0),(-1,0),(0,1),(0,-1)))]
def mirror(d): return d + [(48 - x, y) for x, y in d]

def sun():
    """大きめの丸と、長短を交互に並べた16本の光"""
    d = curve([(24 + 8.4*math.cos(t/200*math.pi), 16 + 8.4*math.sin(t/200*math.pi)) for t in range(401)], True)
    for i in range(16):
        a = i*math.pi/8
        r0, r1 = (11, 15.4) if i % 2 == 0 else (11.4, 12.6)
        d += poly([(24 + round(r*math.cos(a)), 16 + round(r*math.sin(a))) for r in (r0, r1)])
    return d

def lobes(cx, bottom, parts):
    """平らな底と、円のふくらみでできた雲の内側かどうか"""
    l, r = parts[0], parts[-1]
    return lambda x, y: y <= bottom and (any(math.hypot(x-cx-a, bottom-y-h) <= q for a, h, q in parts) or (cx+l[0] <= x <= cx+r[0] and 0 <= bottom-y <= min(l[1], r[1])))
def clouds():
    """手前の大きな雲と、右奥からのぞく小さな雲"""
    front = lobes(19, 29, [(-9, 6, 6.2), (0, 11, 8.3), (10, 6.5, 6.7)])
    back = lobes(34, 21, [(-7, 5, 5.2), (0, 10, 7.4), (6, 5, 5.2)])
    return outline(front) + [p for p in outline(back) if not front(*p) and not any(front(p[0]+i, p[1]+j) for i in (-1,0,1) for j in (-1,0,1))]

def umbrella():
    """傘。半円の布、3つの山のすそ、2本の骨、左向きの持ち手、両わきの雨粒"""
    top = curve([(24 + 18*math.cos(t/300*math.pi), 16 - 13*math.sin(t/300*math.pi)) for t in range(301)])
    d = top + [(24, 1), (24, 2)]
    for c in (12, 24, 36):                                       # すそ
        d += curve([(c + 6*math.cos(t/200*math.pi), 16 - 2.6*math.sin(t/200*math.pi)) for t in range(201)])
    d += mirror(curve([(24 - 6*math.sin(t/200*math.pi/2), 16 - 13*math.cos(t/200*math.pi/2)) for t in range(201)]))  # 骨
    d += poly([(24, 14), (24, 28), (23, 30), (21, 30), (20, 28)])  # 柄
    for x, y in ((11, 20), (15, 25), (33, 20), (37, 25)):          # 雨粒
        d += [(x, y), (x, y+1), (x-1, y+2), (x-1, y+3)]
    return d

def snowman():
    """飾りのない雪だるま。2つの円、縦長の目、笑った口、ボタン"""
    head = lambda x, y: math.hypot(x-24, y-8) <= 7.2
    body = lambda x, y: math.hypot(x-24, y-22) <= 9.6
    d = outline(lambda x, y: head(x, y) or body(x, y))
    d += [(x, 14) for x in range(20, 29)]                       # 首の境目
    d += mirror([(21, 6), (21, 7), (22, 10), (23, 11), (24, 11)])  # 目と口
    return d + [(24, 19), (24, 24)]

MARKS = {
    "clear": sun(),
    "cloudy": clouds(),
    "rain": umbrella(),
    "snow": snowman(),
    "mixed": cloud(.88, 24, 23) + drops(14) + flake(24, 30) + flake(33, 27),
}

def box(x0, y0, x1, y1): return [(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)]
TITLE = [  # 14行の高さ
    [box(0, 2, 3, 10), [(0, 6), (3, 6)], [(3, 13), (4, 12), (5, 9), (5, 0), (8, 0), (8, 13), (7, 13)], [(5, 4), (8, 4)], [(5, 8), (8, 8)]],
    [box(0, 1, 5, 13), [(0, 7), (5, 7)]],
    [[(4, 3), (4, 6), (3, 9), (2, 11), (1, 11), (0, 9), (0, 6), (2, 4), (3, 3), (5, 3), (7, 5), (7, 9), (5, 12)]],
    [[(0, 1), (6, 1)], [(0, 6), (6, 6)], [(3, 1), (3, 7), (2, 10), (0, 13)], [(3, 7), (4, 10), (6, 13)]],
    [[(1, 0), (0, 3)], [(1, 1), (7, 1)], [(2, 4), (6, 4)], [(0, 7), (6, 7), (6, 11), (7, 13)], [(4, 9), (0, 13)], [(0, 9), (4, 13)]],
]
NOCHI = [  # 12×12 の小さめの字を、間を空けて並べる
    [[(6, 1), (6, 5), (5, 8), (3, 10), (2, 10), (0, 8), (0, 5), (1, 3), (3, 1), (5, 0), (7, 0), (9, 1), (11, 4), (11, 7), (9, 10), (7, 11)]],
    [[(0, 2), (10, 2)], [(4, 0), (4, 3), (3, 6), (5, 5), (8, 5), (10, 7), (10, 9), (8, 11), (3, 11)]],
]
# 9×12。2文字ずつに分け、中央の間を広く取る
TO = [[(2, 0), (2, 3), (3, 5)], [(8, 2), (3, 5), (0, 8), (0, 9), (2, 11), (8, 11)]]
KI = [[(1, 2), (7, 2)], [(0, 5), (8, 5)], [(4, 0), (4, 3), (7, 7)], [(1, 8), (1, 9), (3, 11), (7, 11)]]
TOKIDOKI = [TO, KI, TO + [[(5, -1), (6, 0)], [(8, -1), (9, 0)]], KI]
ICHIJI = [
    [[(0, 6), (11, 6)]],
    [box(0, 1, 3, 10), [(0, 5), (3, 5)], [(6, 2), (12, 2)], [(9, 0), (9, 4)], [(5, 4), (13, 4)], [(5, 7), (13, 7)], [(11, 6), (11, 12), (9, 12)], [(6, 9), (7, 10)]],
]
CHOSEI = [  # 16×18
    [[(2, 0), (3, 0)], [(0, 2), (5, 2)], [(1, 5), (4, 5)], [(1, 8), (4, 8)], box(1, 11, 4, 15),
     [(6, 17), (7, 14), (7, 1), (15, 1), (15, 17), (14, 17)], [(9, 4), (13, 4)], [(11, 3), (11, 7)], [(9, 7), (13, 7)], box(9, 10, 13, 13)],
    [[(0, 1), (6, 1)], box(0, 3, 6, 5), [(3, 0), (3, 8)], [(2, 7), (0, 8)], [(4, 7), (6, 8)],
     [(9, 0), (8, 3)], [(9, 1), (14, 1)], [(13, 1), (12, 4), (8, 8)], [(9, 3), (14, 8)],
     [(1, 10), (13, 10)], [(7, 10), (7, 17)], [(7, 13), (12, 13)], [(3, 13), (3, 17)], [(0, 17), (14, 17)]],
    [box(0, 4, 12, 11), [(6, 0), (6, 17)]],
]
def text(chars, xs, y):
    return [(px + x, py + y) for strokes, x in zip(chars, xs) for s in strokes for px, py in poly(s)]
TEXTS = {
    "明日の天気": text(TITLE, [1, 12, 20, 30, 39], 9),
    "のち": text(NOCHI, [8, 29], 11),
    "ときどき": text(TOKIDOKI, [3, 13, 26, 36], 11),
    "一時": text(ICHIJI, [8, 27], 11),
    "調整中": text(CHOSEI, [1, 18, 34], 7),
}
def rows(d, name):
    bad = [p for p in d if not (0 <= p[0] < W and 0 <= p[1] < H)]
    if bad: sys.exit(f"{name}: 表示部からはみ出し {bad[:3]}")
    s = set(d)
    return ["".join("#" if (x, y) in s else "." for x in range(W)) for y in range(H)]
out = {"cols": W, "rows": H, "marks": {k: rows(v, k) for k, v in MARKS.items()}, "texts": {k: rows(v, k) for k, v in TEXTS.items()}}
json.dump(out, open("glyphs.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
for g in ("marks", "texts"):
    for k, v in out[g].items(): print(k, sum(r.count("#") for r in v))
