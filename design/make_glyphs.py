#!/usr/bin/env python3
"""線の座標から、横48×縦33のドット絵を作る。結果は glyphs.json。
文字の線はすべて自作の座標。天気マークは予報どけい(src/ui/weather.ts)と同じ形。"""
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
    """予報どけいの雲と同じ、左・上・右の3つのふくらみと平らな底。粗いドットでも形がわかるよう、くびれを深くする。"""
    lobes = [(-10.8, 7.4, 7.4), (-0.9, 15.3, 10.6), (10.8, 8.0, 8.0)]  # 中心x、底からの高さ、半径
    def inside(x, y):
        u, v = (x - cx) / k, (bottom - y) / k
        return v >= -.01 and (any(math.hypot(u - a, v - h) <= r + .1 for a, h, r in lobes) or (-10.8 <= u <= 10.8 and v <= 8))
    return [(x, y) for x in range(W) for y in range(-5, H) if inside(x, y)
            and not all(inside(x + i, y + j) for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1)))]

RAIN = [(2, 0), (2, 1), (1, 2), (1, 3), (0, 4), (0, 5)]
def drops(*xs): return [(x + a, 26 + b) for x in xs for a, b in RAIN]
def flake(cx, cy):
    return [(cx, cy - 1), (cx - 1, cy), (cx + 1, cy), (cx, cy + 1), (cx, cy)]

def sun():
    cx, cy, d = 24, 16, []
    d += curve([(cx + 7.4 * math.cos(t / 200 * math.pi), cy + 7.4 * math.sin(t / 200 * math.pi)) for t in range(401)], True)
    for i in range(8):
        a = i * math.pi / 4; r0, r1 = (11, 15)
        d += poly([(round(cx + r * math.cos(a)), round(cy + r * math.sin(a))) for r in (r0, r1)])
    return d

MARKS = {
    "clear": sun(),
    "cloudy": cloud(1.15, 24, 30),
    "rain": cloud(.88, 24, 23) + drops(14, 23, 32),
    "snow": cloud(.88, 24, 23) + flake(15, 27) + flake(24, 30) + flake(33, 27),
    "mixed": cloud(.88, 24, 23) + drops(14) + flake(24, 30) + flake(33, 27),
}

def box(x0, y0, x1, y1): return [(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)]
TITLE = [  # 8×14
    [box(0, 2, 2, 10), [(0, 6), (2, 6)], [(2, 13), (3, 12), (4, 9), (4, 0), (7, 0), (7, 13), (6, 13)], [(4, 4), (7, 4)], [(4, 8), (7, 8)]],
    [box(0, 1, 6, 13), [(0, 7), (6, 7)]],
    [[(4, 3), (4, 6), (3, 9), (2, 11), (1, 11), (0, 9), (0, 6), (2, 4), (3, 3), (5, 3), (7, 5), (7, 9), (5, 12)]],
    [[(0, 1), (6, 1)], [(0, 6), (6, 6)], [(3, 1), (3, 7), (2, 10), (0, 13)], [(3, 7), (4, 10), (6, 13)]],
    [[(1, 0), (0, 3)], [(1, 1), (7, 1)], [(2, 4), (6, 4)], [(0, 7), (6, 7), (6, 11), (7, 13)], [(4, 9), (0, 13)], [(0, 9), (4, 13)]],
]
NOCHI = [  # 18×18
    [[(9, 1), (9, 5), (7, 10), (5, 13), (3, 14), (1, 13), (0, 11), (0, 8), (2, 4), (5, 1), (8, 0), (11, 0), (14, 1), (17, 5), (17, 9), (15, 13), (12, 15), (10, 16)]],
    [[(1, 4), (15, 4)], [(7, 0), (6, 5), (4, 11), (7, 9), (11, 8), (14, 9), (16, 11), (16, 13), (14, 15), (11, 17), (5, 17)]],
]
TO = [[(2, 0), (4, 6)], [(9, 3), (3, 7), (1, 9), (1, 11), (3, 14), (9, 14)]]
KI = [[(1, 2), (8, 2)], [(0, 6), (9, 6)], [(4, 0), (8, 9)], [(2, 9), (1, 10), (1, 12), (3, 14), (8, 14)]]
TOKIDOKI = [TO, KI, [TO[0], [(9, 4)] + TO[1][1:]] + [[(7, 0), (8, 1)], [(10, 0), (11, 1)]], KI]
ICHIJI = [
    [[(0, 9), (17, 9)]],
    [box(0, 2, 4, 14), [(0, 8), (4, 8)], [(8, 3), (16, 3)], [(12, 0), (12, 6)], [(7, 6), (18, 6)], [(7, 10), (18, 10)], [(15, 8), (15, 17), (13, 17)], [(9, 13), (10, 14)]],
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
    "明日の天気": text(TITLE, [2, 12, 20, 30, 38], 9),
    "のち": text(NOCHI, [4, 27], 7),
    "ときどき": text(TOKIDOKI, [1, 12, 23, 37], 9),
    "一時": text(ICHIJI, [3, 26], 7),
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
