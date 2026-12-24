"""Townsfolk parts for the instanced crowd.

  blender --background --python tools/blender/townsfolk.py -- [preview.png]

Writes public/assets/models/townsfolk.glb. Each node is one part of the rig in
src/characters/townsfolk.js, modelled around the joint that moves it. Colours are
near-white: the game multiplies them by each person's own coat, scarf or hair colour.
"""
import os
import sys
import math
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import *  # noqa

OUT = os.path.join(HERE, '..', '..', 'public', 'assets', 'models', 'townsfolk.glb')
reset()

# joints, the same numbers as src/characters/townsfolk.js
HIP = (0.095, 0.86, 0)
KNEE = -0.40
SHOULDER = (0.215, 1.34, 0)
ELBOW = -0.27
NECK = (0, 1.44, 0)
W = (1, 1, 1)
SHADE = (0.62, 0.62, 0.62)
DARK = (0.34, 0.34, 0.34)
parts = {}


# ------------------------------------------------------------------ coats
def coat(sections, folds, name, belt_y, pocket_y, button_y):
    top = sections[-1][0]
    hem = sections[0][0]

    def fold(a, y):
        w = smooth(belt_y, hem, y) * folds
        return w * (math.sin(a * 6 + 0.6) * 0.6 + math.sin(a * 11 + 2.1) * 0.3)

    g = loft(sections, 26, 2.25, W, cap0=False, cap1=True, fold=fold)
    s0 = sections[0]
    # inside of the hem, so the coat reads as cloth and not as a solid
    g.merge(loft([(hem + 0.16, s0[1] * 0.8, s0[2] * 0.8), (hem, s0[1] * 0.93, s0[2] * 0.93)], 26, 2.25, DARK, True, False, fold))
    lip = Geo()
    a, b = ring(0, hem, 0, s0[1], s0[2], 26, 2.25, lambda a: fold(a, hem)), ring(0, hem, 0, s0[1] * 0.93, s0[2] * 0.93, 26, 2.25, lambda a: fold(a, hem))
    lip.add(a + b, [(i, i + 26, (i + 1) % 26 + 26, (i + 1) % 26) for i in range(26)], SHADE)
    g.merge(lip)

    def front(y):
        for p, q in zip(sections, sections[1:]):
            if p[0] <= y <= q[0]:
                t = (y - p[0]) / (q[0] - p[0])
                return lerp(p[2], q[2], t), lerp(p[1], q[1], t)
        return sections[-1][2], sections[-1][1]

    # overlapping front edge
    ys = [hem + 0.004 + (1.33 - hem) * i / 9 for i in range(10)]
    strip_v, strip_f = [], []
    for y in ys:
        z = front(y)[0] * (1 + fold(0, y))
        strip_v += [(-0.012, y, z + 0.001), (0.0, y, z + 0.013), (0.052, y, z * 0.985 + 0.012), (0.062, y, z * 0.97 - 0.004)]
    for j in range(9):
        for k in range(3):
            strip_f.append((j * 4 + k, j * 4 + k + 1, j * 4 + k + 5, j * 4 + k + 4))
    g.merge(Geo().add(strip_v, strip_f, (0.86, 0.86, 0.86)))
    # belt
    z, x = front(belt_y)
    n = 26
    g.merge(loft([(belt_y - 0.026, x * 1.02, z * 1.02), (belt_y - 0.02, x * 1.07, z * 1.08), (belt_y + 0.02, x * 1.07, z * 1.08), (belt_y + 0.026, x * 1.02, z * 1.02)], n, 2.25, (0.5, 0.5, 0.5), False, False))
    # pocket flaps, resting on the curve of the coat
    for s in (1, -1):
        z, x = front(pocket_y)
        a = s * 0.72
        g.merge(block(0.105, 0.05, 0.02, (math.sin(a) * x * 1.03, pocket_y, math.cos(a) * z * 1.05), (0.72, 0.72, 0.72), (0, a * 1.02, s * 0.06), 0.007))
    # turned-up collar with an open front
    col_v, col_f = [], []
    m = 15
    for i in range(m):
        a = math.radians(lerp(22, 338, i / (m - 1)))
        lift = 0.052 + 0.018 * (1 - math.cos(a)) * 0.5
        s, c = math.sin(a), math.cos(a)
        col_v += [(s * 0.12, 1.368, c * 0.106), (s * 0.13, 1.378 + lift * 0.4, c * 0.118), (s * 0.118, 1.372 + lift, c * 0.106), (s * 0.1, 1.368 + lift, c * 0.09), (s * 0.085, 1.365, c * 0.076)]
    for i in range(m - 1):
        for k in range(4):
            col_f.append((i * 5 + k, (i + 1) * 5 + k, (i + 1) * 5 + k + 1, i * 5 + k + 1))
    col_f += [(4, 3, 2, 1, 0), tuple((m - 1) * 5 + k for k in range(5))]
    g.merge(Geo().add(col_v, col_f, (0.9, 0.9, 0.9)))
    parts[name] = make(name, g, smooth_angle=48)

    b = Geo()
    for y in button_y:
        b.merge(ball(0.017, 8, 5, W, (1, 1, 0.55), (0.024, y, front(y)[0] * (1 + fold(0, y)) + 0.017)))
    bz = front(belt_y)[0] * 1.08
    b.merge(tube([(-0.03, belt_y - 0.026, bz + 0.006), (0.034, belt_y - 0.026, bz + 0.006), (0.034, belt_y + 0.026, bz + 0.006), (-0.03, belt_y + 0.026, bz + 0.006)], 0.0065, 5, W, True))
    key = 'buttons' if name == 'coat' else 'buttonsLong'
    parts[key] = make(key, b)


coat([(0.555, 0.262, 0.222), (0.62, 0.258, 0.217), (0.78, 0.236, 0.194), (0.93, 0.212, 0.17), (1.0, 0.208, 0.166), (1.1, 0.219, 0.17), (1.22, 0.234, 0.17), (1.3, 0.238, 0.158), (1.352, 0.224, 0.142), (1.392, 0.176, 0.118), (1.425, 0.1, 0.092)],
     0.035, 'coat', 0.965, 0.83, (1.25, 1.15, 1.05, 0.87, 0.76))
coat([(0.27, 0.33, 0.325), (0.36, 0.318, 0.31), (0.55, 0.283, 0.268), (0.75, 0.24, 0.215), (0.92, 0.196, 0.164), (0.99, 0.183, 0.15), (1.07, 0.194, 0.158), (1.19, 0.213, 0.17), (1.28, 0.22, 0.156), (1.335, 0.21, 0.138), (1.38, 0.16, 0.11), (1.42, 0.088, 0.086)],
     0.07, 'coatLong', 0.985, 0.8, (1.27, 1.18, 1.09, 0.88, 0.76, 0.64))

# ------------------------------------------------------------------ scarf
g = hoop(0.108, 0.052, 22, 8, (0, 1.41, 0.002), 0.96, 0.9, W, lambda a: 0.1 * math.sin(a * 5))
g.merge(hoop(0.12, 0.036, 22, 7, (0, 1.372, 0.004), 0.95, 0.85, (0.86, 0.86, 0.86), lambda a: 0.12 * math.sin(a * 4 + 1)))
for x, y0, ln, tilt in ((0.062, 1.375, 0.34, 0.07), (0.02, 1.37, 0.24, -0.05)):
    v, f = [], []
    n = 7
    for i in range(n):
        t = i / (n - 1)
        y = y0 - ln * t
        z = 0.128 + 0.062 * smooth(0, 0.4, t) - 0.005 * t
        cx = x + math.sin(tilt) * ln * t
        w = 0.04 + 0.006 * t
        v += [(cx - w, y, z), (cx - w * 0.9, y, z + 0.022), (cx + w * 0.9, y, z + 0.022), (cx + w, y, z)]
    for i in range(n - 1):
        for k in range(4):
            f.append((i * 4 + k, i * 4 + (k + 1) % 4, (i + 1) * 4 + (k + 1) % 4, (i + 1) * 4 + k))
    f.append(tuple((n - 1) * 4 + k for k in range(4)))
    g.merge(Geo().add(v, f, lambda p, y1=y0 - ln: (0.55, 0.55, 0.55) if y1 + 0.03 < p.y < y1 + 0.1 else W))
    for k in range(5):  # fringe
        fx = x + math.sin(tilt) * ln - 0.034 + 0.017 * k
        g.merge(tube([(fx, y0 - ln + 0.004, 0.196), (fx + 0.002, y0 - ln - 0.035, 0.196)], [0.0068, 0.004], 4, W))
parts['scarf'] = make('scarf', g)

# ------------------------------------------------------------------ legs and boots
parts['thigh'] = make('thigh', loft([(KNEE - 0.045, 0.045, 0.05), (KNEE - 0.02, 0.064, 0.068), (KNEE + 0.04, 0.071, 0.076), (-0.2, 0.08, 0.086), (-0.04, 0.09, 0.096), (0.03, 0.086, 0.092), (0.06, 0.05, 0.055)], 12, 2.1, W), HIP)
SHIN = (HIP[0], HIP[1] + KNEE, 0)
g = loft([(-0.31, 0.058, 0.062), (-0.2, 0.061, 0.066, 0, -0.004), (-0.1, 0.066, 0.074, 0, -0.008), (0.0, 0.066, 0.072), (0.045, 0.05, 0.052)], 12, 2.1, W)
parts['shin'] = make('shin', g, SHIN)
# boot, measured from the knee: sole at -0.46
g = loft([(-0.40, 0.066, 0.075, 0, 0.0), (-0.33, 0.07, 0.076, 0, -0.004), (-0.25, 0.074, 0.08, 0, -0.004), (-0.215, 0.077, 0.083, 0, -0.004)], 14, 2.1, W, False, False)
g.merge(hoop(0.077, 0.014, 16, 6, (0, -0.212, -0.004), 1.08, 1.1, (0.75, 0.75, 0.75)))
foot = [(-0.115, 0.018, 0.012, -0.405), (-0.1, 0.05, 0.036, -0.4), (-0.05, 0.07, 0.055, -0.385), (0.02, 0.074, 0.062, -0.382), (0.08, 0.077, 0.054, -0.394), (0.135, 0.074, 0.045, -0.406), (0.175, 0.055, 0.032, -0.416), (0.19, 0.02, 0.012, -0.422)]
fv, ff, n = [], [], 12
for z, rx, ry, cy in foot:
    for i in range(n):
        a = i / n * TAU
        fv.append((math.sin(a) * rx, max(-0.445, cy + math.cos(a) * ry), z))
for j in range(len(foot) - 1):
    for i in range(n):
        ff.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
ff += [tuple(range(n)), tuple((len(foot) - 1) * n + i for i in range(n))]
g.merge(Geo().add(fv, ff, W))
sole = [(math.sin(i / 18 * TAU) * (0.079 if math.cos(i / 18 * TAU) > -0.2 else 0.07), 0.038 + math.cos(i / 18 * TAU) * 0.158) for i in range(18)]
g.merge(Geo().add([(x, -0.462, z) for x, z in sole] + [(x, -0.436, z) for x, z in sole], [(i, (i + 1) % 18, (i + 1) % 18 + 18, i + 18) for i in range(18)] + [tuple(range(18)), tuple(range(18, 36))], (0.3, 0.28, 0.26)))
g.merge(hoop(0.074, 0.007, 14, 5, (0, -0.345, 0.004), 1.12, 1, DARK))
parts['boot'] = make('boot', g, SHIN)

# ------------------------------------------------------------------ arms and mittens
g = loft([(ELBOW - 0.04, 0.04, 0.042), (ELBOW - 0.015, 0.056, 0.058), (ELBOW + 0.05, 0.063, 0.066), (-0.12, 0.069, 0.073), (-0.05, 0.073, 0.078), (-0.01, 0.075, 0.08, -0.004, 0), (0.028, 0.068, 0.074, -0.014, 0), (0.05, 0.046, 0.054, -0.028, 0), (0.06, 0.018, 0.022, -0.04, 0)], 14, 2.1, W)
parts['upperArm'] = make('upperArm', g, SHOULDER)
FORE = (SHOULDER[0], SHOULDER[1] + ELBOW, 0)
g = loft([(-0.235, 0.05, 0.054), (-0.24, 0.063, 0.067), (-0.215, 0.067, 0.071), (-0.17, 0.066, 0.07), (-0.165, 0.058, 0.062), (-0.08, 0.06, 0.064), (0.0, 0.059, 0.063), (0.035, 0.045, 0.047)], 12, 2.1, lambda p: (0.7, 0.7, 0.7) if p.y < -0.166 else W)
parts['foreArm'] = make('foreArm', g, FORE)
g = loft([(-0.375, 0.012, 0.018), (-0.368, 0.03, 0.043), (-0.345, 0.041, 0.058), (-0.305, 0.044, 0.062), (-0.265, 0.04, 0.052), (-0.235, 0.038, 0.044)], 12, 2.2, W)
g.merge(hoop(0.043, 0.013, 14, 6, (0, -0.243, 0), 1.12, 1.3, (0.8, 0.8, 0.8)))
g.merge(ball(0.024, 8, 6, W, (0.85, 1.7, 0.95), (0, 0, 0)).move(-0.012, -0.285, 0.056, rx=-0.55))
parts['mitten'] = make('mitten', g, FORE)

# ------------------------------------------------------------------ head: round cheeks, small chin, large soft features
HC = Vector((0, 0.155, 0.012))


def skull(p):
    """unit sphere direction -> head surface"""
    x, y, z = p
    r = 0.158
    w = 1.0 + 0.07 * smooth(0.1, -0.35, y) * smooth(-1.0, -0.35, y)  # cheeks
    w -= 0.2 * smooth(-0.45, -1.0, y)  # narrower chin
    q = Vector((x * r * w, y * r * 1.08, z * r * (0.98 if z > 0 else 1.04)))
    if z > 0:
        q.z += 0.012 * math.exp(-((abs(x) - 0.48) ** 2 + (y + 0.22) ** 2) / 0.05)  # apple cheeks
        q.z -= 0.01 * math.exp(-((abs(x) - 0.33) ** 2 + (y - 0.12) ** 2) / 0.03)  # eye sockets
        q.z += 0.008 * math.exp(-(x ** 2 + (y + 0.72) ** 2) / 0.05)  # chin
    return q + HC


def skin(p):
    """warm cheeks painted into the skin; the game multiplies this by each person's own tone"""
    k = 0.85 * math.exp(-((abs(p.x) - 0.54) ** 2 + (p.y + 0.26) ** 2) / 0.04) if p.z > 0 else 0
    return (1, 1 - 0.3 * k, 1 - 0.32 * k)


g = ball(1, 36, 24, skin)
g.warp(skull)
for s in (1, -1):  # ears
    g.merge(ball(0.034, 9, 7, (0.95, 0.86, 0.84), (0.42, 1, 0.72), (s * 0.158, HC.y - 0.005, HC.z - 0.006)))
    g.merge(ball(0.018, 7, 5, (0.72, 0.58, 0.55), (0.4, 1, 0.7), (s * 0.168, HC.y - 0.004, HC.z + 0.004)))
g.merge(loft([(-0.04, 0.062, 0.062), (0.05, 0.056, 0.056)], 12, 2, (0.85, 0.85, 0.85), False, False))
HEAD = g


def on_face(x, y, out=0.0):
    """point on the front of the head at unit-sphere x, y"""
    z = math.sqrt(max(0, 1 - x * x - y * y))
    q = skull(Vector((x, y, z)))
    return Vector((q.x, q.y, q.z + out))


g = Geo()
ink, white, iris = hexc('#1a120c'), (1, 1, 1), hexc('#4a2f1c')
for s in (1, -1):
    e = on_face(s * 0.33, 0.1)
    g.merge(ball(0.0275, 12, 8, white, (0.92, 1.18, 0.5), (e.x, e.y, e.z + 0.001)))
    g.merge(ball(0.0195, 12, 7, iris, (0.92, 1.12, 0.45), (e.x - s * 0.002, e.y - 0.001, e.z + 0.0075)))
    g.merge(ball(0.0125, 10, 6, ink, (0.92, 1.1, 0.45), (e.x - s * 0.002, e.y - 0.001, e.z + 0.0125)))
    g.merge(ball(0.0056, 7, 5, white, (1, 1, 0.5), (e.x + 0.006, e.y + 0.009, e.z + 0.0168)))
    # upper lid line and brow
    lid = [(e.x + math.sin(a) * 0.027, e.y + math.cos(a) * 0.032, e.z + 0.0095 - abs(a) * 0.0035) for a in [lerp(-1.25, 1.25, i / 6) for i in range(7)]]
    g.merge(tube(lid, [0.0018, 0.0036, 0.0045, 0.005, 0.0045, 0.0036, 0.0018], 5, ink))
    brow = [on_face(s * lerp(0.16, 0.52, i / 5), 0.42 + 0.09 * math.sin(i / 5 * 2.6), 0.004) for i in range(6)]
    g.merge(tube(brow, [0.004, 0.0072, 0.0082, 0.0078, 0.006, 0.003], 6, hexc('#4a3322'), flat=0.75))
n0 = on_face(0, -0.08)
rosy = (1, 0.8, 0.76)
HEAD.merge(ball(0.022, 16, 11, rosy, (1.0, 0.88, 0.8), (0, n0.y - 0.004, n0.z + 0.008)))
parts['head'] = make('head', HEAD, NECK, 80)
smile = [on_face(lerp(-0.26, 0.26, i / 8), -0.42 - 0.085 * math.sin(i / 8 * math.pi), 0.0015) for i in range(9)]
g.merge(tube(smile, [0.0025, 0.005, 0.0062, 0.007, 0.0072, 0.007, 0.0062, 0.005, 0.0025], 6, hexc('#8a2f2c')))
lip = [on_face(lerp(-0.13, 0.13, i / 4), -0.565, 0.0005) for i in range(5)]
g.merge(tube(lip, [0.002, 0.005, 0.0062, 0.005, 0.002], 5, hexc('#e08878')))
parts['face'] = make('face', g, NECK, 80)
# eyelids, shown for a blink; tinted with the skin
g = Geo()
for s in (1, -1):
    e = on_face(s * 0.33, 0.1)
    g.merge(ball(0.031, 12, 8, (0.93, 0.88, 0.86), (0.95, 1.16, 0.66), (e.x, e.y, e.z + 0.002)))
    lash = [(e.x + math.sin(a) * 0.027, e.y - 0.006 - math.cos(a) * 0.012, e.z + 0.0215 - abs(a) * 0.0055) for a in [lerp(-1.2, 1.2, i / 6) for i in range(7)]]
    g.merge(tube(lash, 0.0026, 5, (0.16, 0.12, 0.1)))
parts['lids'] = make('lids', g, NECK, 80)
# open mouth, scaled by how loud the voice is
m0 = on_face(0, -0.47)
g = ball(0.024, 14, 9, hexc('#3a0f12'), (1.15, 0.8, 0.42), (0, m0.y, m0.z + 0.001))
g.merge(ball(0.015, 10, 7, hexc('#c4545a'), (1.15, 0.5, 0.5), (0, m0.y - 0.009, m0.z + 0.006)))
parts['mouth'] = make('mouth', g, NECK, 80)


# ------------------------------------------------------------------ hair
def hair_shell(low, thick, extra=None):
    """a cap over the skull: low(angle) says how far down it reaches (unit-sphere y)"""
    n, m = 26, 9
    v, f, c = [], [], []
    for j in range(m + 1):
        for i in range(n):
            a = i / n * TAU
            y = math.cos(lerp(0.0, math.acos(max(-0.98, low(a))), j / m))
            r = math.sqrt(max(0, 1 - y * y))
            q = skull(Vector((math.sin(a) * r, y, math.cos(a) * r)))
            d = (q - HC).normalized()
            wave = 0.004 * math.sin(a * 9 + j * 0.5) * (j / m)
            q += d * (thick * (1 - 0.55 * (j / m) ** 3) + wave)
            if extra:
                q = extra(q, a, j / m)
            v.append(q)
            k = 0.8 + 0.2 * math.sin(a * 13 + j * 0.7)
            c.append((k, k, k))
    for j in range(m):
        for i in range(n):
            f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    g = Geo().add(v, f)
    g.c = c
    return g


def hairline(front, side, back):
    def low(a):
        c = math.cos(a)  # 1 is the face
        return lerp(side, front, smooth(0.25, 0.9, c)) if c > 0.25 else lerp(back, side, smooth(-0.6, 0.25, c))
    return low


g = hair_shell(hairline(0.6, 0.12, -0.55), 0.02)
for k, (x, z, ln) in enumerate(((0.06, 0.118, 0.12), (0.0, 0.126, 0.14), (-0.05, 0.12, 0.11))):  # swept fringe
    g.merge(tube([(x + 0.03, 0.296, z - 0.075), (x, 0.283, z - 0.014), (x - 0.04, 0.256, z + 0.013), (x - 0.062, 0.232, z + 0.008)], [0.01, 0.02, 0.017, 0.005], 7, (0.88, 0.88, 0.88), flat=0.6))
parts['hair'] = make('hair', g, NECK, 70)


def fall(q, a, t):
    """long hair hangs from the back and sides down to the shoulders"""
    c = math.cos(a)
    w = smooth(0.35, -0.1, c) * smooth(0.72, 1.0, t)
    q.y -= 0.13 * w
    q.x *= 1 + 0.12 * w
    q.z -= 0.02 * w
    return q


g = hair_shell(hairline(0.56, -0.1, -0.72), 0.024, fall)
for s in (1, -1):  # curtains either side of the face
    g.merge(tube([(s * 0.02, 0.318, 0.06), (s * 0.08, 0.285, 0.108), (s * 0.14, 0.2, 0.086), (s * 0.158, 0.1, 0.055), (s * 0.15, 0.02, 0.05)], [0.012, 0.027, 0.028, 0.026, 0.008], 7, (0.9, 0.9, 0.9), flat=0.8))
parts['hairLong'] = make('hairLong', g, NECK, 70)

# ------------------------------------------------------------------ hats
rib = lambda a: 0.07 * math.sin(a * 22)
top = HC.y + 0.086
g = loft([(top - 0.01, 0.172, 0.18, 0, -0.004), (top + 0.045, 0.172, 0.178, 0, -0.006), (top + 0.09, 0.152, 0.156, 0, -0.01), (top + 0.128, 0.11, 0.113, 0, -0.014), (top + 0.15, 0.048, 0.05, 0, -0.017)], 24, 2, lambda p: W if int((p.y - top) / 0.042) % 2 == 0 else (0.8, 0.8, 0.8), False, True, lambda a, y: 0.02 * math.sin(a * 12))
g.merge(hoop(0.168, 0.03, 32, 7, (0, top + 0.004, -0.004), 1.04, 1.35, (0.88, 0.88, 0.88), rib))
g.move(0, 0, HC.z)
parts['beanie'] = make('beanie', g, NECK, 70)
g = ball(0.058, 14, 10, W)
g.warp(lambda p: p * (1 + 0.1 * math.sin(p.x * 210) * math.sin(p.y * 190 + 1) * math.sin(p.z * 200 + 2)))
g.move(0, top + 0.186, HC.z - 0.018)
parts['bobble'] = make('bobble', g, NECK, 80)

base = HC.y + 0.082
g = loft([(base, 0.174, 0.183), (base + 0.05, 0.167, 0.176), (base + 0.105, 0.15, 0.156), (base + 0.128, 0.126, 0.13), (base + 0.124, 0.075, 0.09), (base + 0.106, 0.03, 0.06)], 22, 2.1, W, False, True)
brim_v, brim_f, n = [], [], 26
for i in range(n):
    a = i / n * TAU
    s, c = math.sin(a), math.cos(a)
    up = 0.02 * s * s  # sides curl up
    brim_v += [(s * 0.16, base + 0.012, c * 0.166), (s * 0.252, base + 0.006 + up, c * 0.262), (s * 0.256, base - 0.006 + up, c * 0.266), (s * 0.16, base - 0.006, c * 0.166)]
for i in range(n):
    for k in range(3):
        brim_f.append((i * 4 + k, ((i + 1) % n) * 4 + k, ((i + 1) % n) * 4 + k + 1, i * 4 + k + 1))
g.merge(Geo().add(brim_v, brim_f, W))
g.merge(loft([(base + 0.01, 0.174, 0.183), (base + 0.012, 0.179, 0.188), (base + 0.046, 0.173, 0.182), (base + 0.048, 0.166, 0.175)], 22, 2.1, DARK, False, False))
g.merge(block(0.012, 0.075, 0.03, (0.176, base + 0.062, 0.02), (0.8, 0.8, 0.8), (0.25, 0, -0.12), 0.004))
g.move(0, 0, HC.z)
parts['felt'] = make('felt', g, NECK, 45)

# ------------------------------------------------------------------ walking stick, held in the right mitten
g = tube([(0, -0.31, 0.105), (0, -0.285, 0.1), (0, -0.272, 0.075), (0, -0.276, 0.05), (0, -0.31, 0.036), (0, -0.6, 0.036), (0, -1.03, 0.036)], [0.012, 0.014, 0.0145, 0.0145, 0.0135, 0.0125, 0.0115], 8, W)
g.merge(tube([(0, -1.03, 0.036), (0, -1.065, 0.036)], 0.0165, 8, DARK))
parts['cane'] = make('cane', g, FORE)

# ------------------------------------------------------------------ bake, export
alt = {'coat': 'coatLong', 'buttons': 'buttonsLong', 'hair': 'hairLong', 'beanie': 'felt'}
alt.update({v: k for k, v in alt.items()})
order = list(parts)
head_kit = {'head', 'face', 'lids', 'mouth', 'hair', 'hairLong', 'beanie', 'bobble', 'felt'}


def visible(ob):
    n = ob.name
    out = set(parts) - {alt.get(n)} - {'cane', 'face', 'lids', 'mouth'}
    if n in ('head', 'face', 'hair', 'hairLong'):
        out -= {'beanie', 'bobble', 'felt'}
    if n in ('head', 'face'):
        out -= {'hairLong'}
    if n not in head_kit:
        out -= {'hairLong', 'felt', 'beanie', 'bobble'}
    if n not in ('coatLong', 'buttonsLong'):
        out -= {'coatLong', 'buttonsLong'}
    if n in ('thigh', 'shin', 'boot', 'coatLong'):
        out -= {'coat', 'buttons'}
    # parts that bend against each other must not carry each other's shadow
    if n == 'foreArm':
        out = {'mitten'}
    if n in ('upperArm', 'mitten'):
        out = {'foreArm'} if n == 'mitten' else {'scarf'}
    if n == 'shin':
        out = {'boot'}
    if n == 'thigh':
        out -= {'shin', 'boot'}
    return [parts[k] for k in out if k != n]


bake_ao([parts[k] for k in order if k not in ('face', 'lids', 'mouth', 'cane', 'buttons', 'buttonsLong')], visible)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
export(os.path.abspath(OUT), [parts[k] for k in order])
print('TRIS', {k: tris(parts[k]) for k in order})

# ------------------------------------------------------------------ preview: two people side by side
if '--' in sys.argv and len(sys.argv) > sys.argv.index('--') + 1:
    png = sys.argv[sys.argv.index('--') + 1]
    sc = bpy.context.scene
    tints = {}

    def mat(hexv, rough=0.85):
        if hexv not in tints:
            m = bpy.data.materials.new(hexv)
            m.use_nodes = True
            nt = m.node_tree
            b = nt.nodes['Principled BSDF']
            b.inputs['Roughness'].default_value = rough
            at = nt.nodes.new('ShaderNodeVertexColor')
            at.layer_name = 'Color'
            mx = nt.nodes.new('ShaderNodeMix')
            mx.data_type, mx.blend_type = 'RGBA', 'MULTIPLY'
            mx.inputs[0].default_value = 1
            mx.inputs[7].default_value = (*hexc(hexv), 1)
            nt.links.new(at.outputs[0], mx.inputs[6])
            nt.links.new(mx.outputs[2], b.inputs['Base Color'])
            tints[hexv] = m
        return tints[hexv]

    for o in parts.values():
        o.hide_render = True

    def person(dx, turn, look):
        root = bpy.data.objects.new('p', None)
        sc.collection.objects.link(root)
        for n, colr in look.items():
            for side in ((1, -1) if n in ('thigh', 'shin', 'boot', 'upperArm', 'foreArm', 'mitten') else (1,)):
                o = parts[n].copy()
                o.data = parts[n].data.copy()
                o.data.materials.clear()
                o.data.materials.append(mat(colr))
                o.hide_render = False
                o.location.x *= side
                if n in ('upperArm', 'foreArm', 'mitten'):
                    o.rotation_euler.y = -0.1 * side
                    if n != 'upperArm':
                        o.location.x += side * 0.027
                o.parent = root
                sc.collection.objects.link(o)
        root.location.x = dx
        root.rotation_euler.z = turn

    limbs = lambda coat, legs, boot, mit: {'thigh': legs, 'shin': legs, 'boot': boot, 'upperArm': coat, 'foreArm': coat, 'mitten': mit}
    man = {'coat': '#2f5a7a', 'buttons': '#d9b060', 'scarf': '#b3152c', 'head': '#e8b896', 'face': '#ffffff', 'hair': '#6b4426', 'beanie': '#d9a21b', 'bobble': '#f4f4f4', **limbs('#2f5a7a', '#2b3346', '#3a2a1e', '#b3152c')}
    lady = {'coatLong': '#8a2f4a', 'buttonsLong': '#d9b060', 'scarf': '#e8e2d4', 'head': '#b47a52', 'face': '#ffe8dc', 'hairLong': '#2c1e15', **limbs('#8a2f4a', '#22252d', '#2a1d14', '#2a6b4a')}
    gent = {'coat': '#4a4038', 'buttons': '#d9b060', 'scarf': '#2a6b4a', 'head': '#f3cfb0', 'face': '#ffffff', 'hair': '#c8c6c0', 'felt': '#3a2a3a', **limbs('#4a4038', '#2a2a2e', '#1a1a1e', '#7a2f6a')}
    person(-0.85, 0.35, man)
    person(0, 0, lady)
    person(0.85, -0.45, gent)
    person(1.75, 2.6, man)
    bpy.ops.mesh.primitive_plane_add(size=30)
    cam = bpy.data.cameras.new('c')
    cam.lens = 58
    co = bpy.data.objects.new('c', cam)
    sc.collection.objects.link(co)
    co.location = (0.45, -6.1, 1.5)
    co.rotation_euler = (math.radians(84.5), 0, 0)
    sc.camera = co
    for loc, e, sz in (((-3, -4, 5), 420, 2.5), ((4, -2, 3), 160, 3)):
        l = bpy.data.lights.new('l', 'AREA')
        l.energy, l.size = e, sz
        lo = bpy.data.objects.new('l', l)
        lo.location = loc
        lo.rotation_euler = (Vector((0.4, 0, 1)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(lo)
    sc.render.resolution_x, sc.render.resolution_y = 1300, 800
    sc.cycles.samples = 24
    sc.cycles.use_denoising = True
    sc.render.filepath = png
    bpy.ops.render.render(write_still=True)
