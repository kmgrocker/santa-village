"""Santa's sleigh and the Snow Imp.

  blender --background --python tools/blender/props.py -- [preview.png]

Writes public/assets/models/sleigh.glb and imp.glb. A node name starts with the material
the game gives it (lacquer_, gold_, velvet_, ...), see src/game/sleigh.js and src/characters/imps.js.
"""
import os
import sys
import math
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import *  # noqa

MODELS = os.path.abspath(os.path.join(HERE, '..', '..', 'public', 'assets', 'models'))
reset()
W = (1, 1, 1)


def curve(pts, n, closed=False):
    """Catmull-Rom through points"""
    P = [Vector(p) for p in pts]
    out = []
    m = len(P)
    seg = m if closed else m - 1
    for i in range(n + (0 if closed else 1)):
        t = i / n * seg
        k = min(int(t), seg - 1)
        u = t - k
        g = (lambda j: P[j % m]) if closed else (lambda j: P[max(0, min(m - 1, j))])
        a, b, c, d = g(k - 1), g(k), g(k + 1), g(k + 2)
        out.append(0.5 * ((2 * b) + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return out


def spline(table, x):
    """smooth lookup in [(x, value...)]"""
    for p, q in zip(table, table[1:]):
        if x <= q[0]:
            t = smooth(p[0], q[0], x)
            return [lerp(a, b, t) for a, b in zip(p[1:], q[1:])]
    return list(table[-1][1:])


# ==================================================================== sleigh, front towards +z
# z: floor height, rim height, half width
HULL = [(-1.62, 0.95, 1.62, 0.6), (-1.45, 0.52, 1.66, 0.69), (-1.15, 0.38, 1.5, 0.74), (-0.6, 0.35, 1.1, 0.77), (0.1, 0.35, 0.94, 0.78), (0.75, 0.37, 0.98, 0.76), (1.2, 0.47, 1.16, 0.7), (1.5, 0.74, 1.42, 0.62), (1.66, 1.1, 1.62, 0.53)]
ST, PR = 34, 18  # stations along z, points round the U


def section(z, inset):
    fl, rim, w = spline(HULL, z)
    fl, w = fl + inset, w - inset
    pts = []
    for i in range(PR + 1):
        a = lerp(-1, 1, i / PR)
        s = math.copysign(min(1, abs(a) * 1.9) ** 0.8, a)  # flat floor, then up the sides
        up = smooth(0.42, 1.0, abs(a))
        bulge = 1 + 0.07 * math.sin(up * math.pi)
        pts.append(Vector((s * w * lerp(0.84, 1.0, up) * bulge, fl + (rim - fl) * max(0, (abs(a) - 0.42) / 0.58) ** 1.12, z)))
    return pts


zs = [lerp(HULL[0][0], HULL[-1][0], i / ST) for i in range(ST + 1)]
outer, inner = [section(z, 0) for z in zs], [section(z, 0.045) for z in zs]
v, f = [], []
for lay in (outer, inner):
    for s in lay:
        v += s
n = PR + 1
off = (ST + 1) * n
for j in range(ST):
    for i in range(PR):
        a = j * n + i
        f += [(a, a + 1, a + n + 1, a + n), (off + a, off + a + n, off + a + n + 1, off + a + 1)]
    for i in (0, PR):  # rim
        a = j * n + i
        f.append((a, a + n, off + a + n, off + a))
for j in (0, ST):  # front and back boards
    a = j * n
    f.append(tuple(a + i for i in range(n)))
    f.append(tuple(off + a + i for i in range(n)))
hull = Geo().add(v, f, lambda p: W)
parts = {'lacquer_hull': make('lacquer_hull', hull, smooth_angle=42)}

gold = Geo()
for i in (0, PR):  # rim rails
    gold.merge(tube([(outer[j][i] + inner[j][i]) / 2 + Vector((0, 0.012, 0)) for j in range(ST + 1)], 0.034, 7))
for j in (0, ST):  # and across the ends, scalloped
    a, b = outer[j][0], outer[j][PR]
    gold.merge(tube([a.lerp(b, t / 12) + Vector((0, 0.012 + (0.1 if j == 0 else 0.13) * math.sin(t / 12 * math.pi), 0)) for t in range(13)], 0.034, 7))
board = Geo()  # raised end boards under the scallops
for j, h in ((0, 0.1), (ST, 0.13)):
    a, b = outer[j][0], outer[j][PR]
    for dz in (0,):
        lo = [a.lerp(b, t / 12) for t in range(13)]
        hi = [p + Vector((0, h * math.sin(t / 12 * math.pi) + 0.004, 0)) for t, p in enumerate(lo)]
        th = Vector((0, 0, 0.04 if j == 0 else -0.04))
        vv = lo + hi + [p + th for p in lo] + [p + th for p in hi]
        ff = []
        for t in range(12):
            ff += [(t, t + 1, 13 + t + 1, 13 + t), (26 + t, 39 + t, 39 + t + 1, 26 + t + 1), (13 + t, 13 + t + 1, 39 + t + 1, 39 + t)]
        board.add(vv, ff)
parts['lacquer_boards'] = make('lacquer_boards', board)
for s in (1, -1):
    # runner: a long ski that curls up and over at the front
    run = curve([(s * 0.6, 0.3, -1.95), (s * 0.6, 0.1, -1.72), (s * 0.6, 0.035, -1.3), (s * 0.6, 0.03, 0.4), (s * 0.6, 0.05, 1.35), (s * 0.6, 0.2, 1.85), (s * 0.6, 0.55, 2.15), (s * 0.6, 0.95, 2.14), (s * 0.6, 1.16, 1.9), (s * 0.6, 1.08, 1.68), (s * 0.6, 0.93, 1.72), (s * 0.6, 0.92, 1.86)], 54)
    gold.merge(tube(run, [0.02 if i in (0, 54) else lerp(0.046, 0.024, smooth(40, 54, i)) for i in range(55)], 7))
    gold.merge(ball(0.05, 10, 7, W, at=(s * 0.6, 0.945, 1.87)))
    for z in (-1.15, -0.1, 0.95):  # double-curved struts
        for d in (1, -1):
            gold.merge(tube(curve([(s * 0.6, 0.04, z + d * 0.21), (s * 0.63, 0.16, z + d * 0.17), (s * 0.62, 0.26, z + d * 0.05), (s * 0.58, 0.4, z + d * 0.1)], 9), 0.021, 6))
        gold.merge(ball(0.036, 8, 6, W, at=(s * 0.625, 0.235, z)))
    # scrollwork on the side panels
    def side(z, t):  # t 0 floor .. 1 rim, just outside the hull
        fl, rim, w = spline(HULL, z)
        up = smooth(0.42, 1.0, 0.42 + 0.58 * t)
        return Vector((s * (w * lerp(0.84, 1, up) * (1 + 0.07 * math.sin(up * math.pi)) + 0.012), fl + (rim - fl) * t ** 1.12, z))
    for z0, d, sc in ((-0.72, -1, 1.0), (0.78, 1, 0.86)):
        sp = []
        for i in range(30):
            a = i / 29 * TAU * 1.35
            r = lerp(0.2, 0.03, i / 29) * sc
            sp.append(side(z0 + d * (math.cos(a) * r), 0.56 + math.sin(a) * r * 1.35))
        gold.merge(tube(sp, [lerp(0.02, 0.012, i / 29) for i in range(30)], 6))
        gold.merge(tube([side(lerp(z0 + d * 0.2 * sc, 0.03, i / 12), 0.56 - 0.24 * math.sin(i / 12 * math.pi)) for i in range(13)], [0.013 + 0.006 * math.sin(i / 12 * math.pi) for i in range(13)], 6))
    star = Geo()  # a star in the middle of each side
    c = side(0.03, 0.58)
    vv = [c + Vector((s * 0.03, 0, 0))]
    for i in range(10):
        r = 0.125 if i % 2 == 0 else 0.052
        vv.append(Vector((c.x + s * 0.004, c.y + math.cos(i / 10 * TAU) * r, c.z + math.sin(i / 10 * TAU) * r)))
    star.add(vv, [(0, 1 + i, 1 + (i + 1) % 10) for i in range(10)])
    gold.merge(star)
    # lantern bracket
    gold.merge(tube(curve([(s * 0.5, 1.6, 1.62), (s * 0.55, 1.86, 1.72), (s * 0.55, 1.98, 1.86), (s * 0.55, 1.93, 1.95)], 10), 0.014, 6))
    gold.merge(loft([(1.86, 0.075, 0.075, s * 0.55, 1.95), (1.89, 0.05, 0.05, s * 0.55, 1.95), (1.93, 0.012, 0.012, s * 0.55, 1.95)], 8))
    gold.merge(loft([(1.655, 0.06, 0.06, s * 0.55, 1.95), (1.675, 0.065, 0.065, s * 0.55, 1.95)], 8))
parts['gold_trim'] = make('gold_trim', gold, smooth_angle=60)
lamp = Geo()
for s in (1, -1):
    lamp.merge(loft([(1.675, 0.045, 0.045, s * 0.55, 1.95), (1.72, 0.056, 0.056, s * 0.55, 1.95), (1.82, 0.056, 0.056, s * 0.55, 1.95), (1.862, 0.045, 0.045, s * 0.55, 1.95)], 8))
parts['lamp_glass'] = make('lamp_glass', lamp)


def cushion(w, h, d, nx, ny, puff):
    """buttoned upholstery: a slab whose front face swells between the buttons"""
    N, M = nx * 6, ny * 6
    v, f, c = [], [], []
    for j in range(M + 1):
        for i in range(N + 1):
            x, y = i / N, j / M
            b = abs(math.sin(x * nx * math.pi)) * abs(math.sin(y * ny * math.pi))
            edge = min(1, 9 * min(x, 1 - x, y, 1 - y)) ** 0.5
            v.append(((x - 0.5) * w, (y - 0.5) * h, d / 2 * edge + puff * b ** 0.55))
            k = 0.5 + 0.5 * b ** 0.4
            c.append((k, k, k))
    o = len(v)
    v += [((x - 0.5) * w, (y - 0.5) * h, -d / 2) for x, y in ((0, 0), (1, 0), (1, 1), (0, 1))]
    c += [(0.6,) * 3] * 4
    for j in range(M):
        for i in range(N):
            a = j * (N + 1) + i
            f.append((a, a + 1, a + N + 2, a + N + 1))
    bot, topr = list(range(N + 1)), [M * (N + 1) + i for i in range(N + 1)]
    lef, rig = [j * (N + 1) for j in range(M + 1)], [j * (N + 1) + N for j in range(M + 1)]
    f += [tuple(bot[::-1] + [o, o + 1]), tuple(topr + [o + 2, o + 3]), tuple(lef + [o + 3, o]), tuple(rig[::-1] + [o + 1, o + 2]), (o, o + 3, o + 2, o + 1)]
    g = Geo().add(v, f)
    g.c = c
    return g


velvet = Geo()
velvet.merge(cushion(1.36, 0.62, 0.2, 5, 1, 0.055).move(0, 0.98, -0.5, rx=-math.pi / 2))
velvet.merge(cushion(1.3, 0.78, 0.16, 5, 3, 0.05).move(0, 1.4, -0.9, rx=-0.2))
velvet.merge(tube([(-0.64, 1.77, -0.99), (0.64, 1.77, -0.99)], 0.085, 12))
parts['velvet_seat'] = make('velvet_seat', velvet, smooth_angle=70)
wood = block(1.2, 0.46, 0.5, (0, 0.67, -0.52), (0.8, 0.8, 0.8), bevel=0.02)
wood.merge(block(1.0, 0.03, 1.2, (0, 0.425, 0.3), (0.7, 0.7, 0.7)))
parts['wood_frame'] = make('wood_frame', wood)

# ==================================================================== Snow Imp
A = lambda *p: Vector(p)
imp = {}
sn = lambda k=1.0: (k, k, k)
g = loft([(0.06, 0.12, 0.12), (0.1, 0.22, 0.21), (0.2, 0.285, 0.27, 0, 0.01), (0.32, 0.275, 0.262, 0, 0.012), (0.43, 0.215, 0.205), (0.52, 0.14, 0.135), (0.57, 0.09, 0.09)], 20, 2, W, fold=lambda a, y: 0.02 * math.sin(a * 5 + y * 20))
for s in (1, -1):
    foot = loft([(0.0, 0.07, 0.11, s * 0.13, 0.06), (0.035, 0.085, 0.13, s * 0.13, 0.065), (0.08, 0.07, 0.1, s * 0.13, 0.05), (0.13, 0.05, 0.06, s * 0.12, 0.02)], 12, 2, W)
    g.merge(foot)
    # arms thrown up to carry the stolen gift overhead
    g.merge(tube(curve([(s * 0.17, 0.44, 0), (s * 0.31, 0.5, 0.02), (s * 0.385, 0.66, 0.03), (s * 0.34, 0.83, 0.03)], 10), [0.062, 0.062, 0.058, 0.054, 0.05, 0.047, 0.045, 0.044, 0.043, 0.044, 0.045], 9))
    g.merge(ball(0.066, 10, 7, W, at=(s * 0.33, 0.87, 0.035)))
    for k in range(3):
        g.merge(tube([(s * 0.33 + (k - 1) * 0.036, 0.9, 0.04), (s * 0.325 + (k - 1) * 0.052, 0.97, 0.055)], [0.022, 0.014], 6))
imp['snow_body'] = g
belly = [(0, 0.2, 0.284), (0, 0.29, 0.281), (0, 0.38, 0.25)]
g = Geo()
for p in belly:
    g.merge(ball(0.022, 8, 6, W, (1, 1, 0.6), p))
imp['dark_body'] = g
g = hoop(0.13, 0.042, 20, 7, (0, 0.545, 0), 1, 0.9, W, lambda a: 0.14 * math.sin(a * 6))
g.merge(tube(curve([(0.07, 0.54, -0.12), (0.12, 0.5, -0.24), (0.08, 0.47, -0.37), (0.15, 0.42, -0.46)], 10), [0.03] * 9 + [0.034, 0.02], 7, flat=0.55))
imp['scarf_body'] = g
# head, around its own pivot at y 0.7
g = ball(0.225, 22, 14, W)
g.warp(lambda p: (p.x * (1 + 0.16 * smooth(0.02, -0.14, p.y)), p.y * 0.94, p.z + 0.012 * smooth(-0.02, -0.12, p.y) * (p.z > 0)))
g.merge(ball(0.03, 8, 6, W, (1.1, 0.9, 1.2), (0, -0.012, 0.232)))
imp['snow_head'] = g
g = Geo()
for s in (1, -1):  # long icy ears
    pts = curve([(s * 0.16, 0.07, -0.01), (s * 0.29, 0.17, -0.02), (s * 0.4, 0.21, -0.05), (s * 0.49, 0.32, -0.08)], 10)
    g.merge(tube(pts, [0.03, 0.05, 0.062, 0.066, 0.063, 0.056, 0.047, 0.037, 0.026, 0.014, 0.004], 7, flat=0.5))
for i, (x, z, h, lx, lz) in enumerate(((0, 0.02, 0.24, 0.02, -0.08), (0.075, 0.0, 0.18, 0.07, -0.05), (-0.075, 0.0, 0.19, -0.06, -0.06), (0.03, -0.09, 0.17, 0.03, -0.12), (-0.05, -0.1, 0.16, -0.05, -0.12), (0.0, 0.1, 0.12, 0.03, 0.02))):
    y0 = 0.16 if abs(z) < 0.08 else 0.15
    g.merge(tube(curve([(x, y0, z), (x + lx * 0.3, y0 + h * 0.6, z + lz * 0.3), (x + lx, y0 + h, z + lz)], 5), [0.042, 0.038, 0.03, 0.02, 0.011, 0.002], 6))  # icicle quiff
imp['ice_head'] = g
eye, dark, teeth = Geo(), Geo(), Geo()
for s in (1, -1):
    eye.merge(ball(0.047, 12, 8, W, (0.9, 1.15, 0.5), (s * 0.083, 0.045, 0.196)))
    dark.merge(ball(0.018, 8, 6, W, (0.75, 1.35, 0.5), (s * 0.076, 0.042, 0.216)))
    dark.merge(tube(curve([(s * 0.03, 0.088, 0.216), (s * 0.085, 0.117, 0.204), (s * 0.145, 0.142, 0.165)], 6), [0.006, 0.013, 0.016, 0.016, 0.013, 0.009, 0.003], 6))  # wicked brows
mz = lambda x, y: math.sqrt(max(0, 0.235 ** 2 - (x * 0.86) ** 2 - (y * 1.06) ** 2)) + 0.014
xs = [lerp(-0.125, 0.125, i / 12) for i in range(13)]
up = [(x, -0.062 + 2.6 * x * x) for x in xs]
lo = [(x, -0.062 + 2.6 * x * x - 0.055 * (1 - (x / 0.125) ** 2) ** 0.7) for x in xs]
vv = [(x, y, mz(x, y)) for x, y in up] + [(x, y, mz(x, y)) for x, y in lo]
dark.add(vv, [(i, i + 1, 14 + i, 13 + i) for i in range(12)])
for i in range(-3, 4):  # little fangs along the top of the grin
    x = i * 0.029
    y = -0.063 + 2.6 * x * x
    h = 0.033 if abs(i) == 2 else 0.018
    teeth.add([(x - 0.012, y, mz(x, y) + 0.004), (x + 0.012, y, mz(x, y) + 0.004), (x, y - h, mz(x, y - h) + 0.007)], [(0, 1, 2)])
imp['eye_head'], imp['dark_head'], imp['teeth_head'] = eye, dark, teeth
for k in list(imp):
    imp[k] = make(k, imp[k], (0, 0.7, 0) if k.endswith('_head') else (0, 0, 0), 65)

sl, im = list(parts.values()), list(imp.values())
bake_ao([parts[k] for k in ('lacquer_hull', 'velvet_seat', 'wood_frame', 'lacquer_boards')], lambda o: [x for x in sl if x != o and x.name != 'gold_trim'], 0.4, 0.5)
bake_ao([imp[k] for k in ('snow_body', 'snow_head', 'scarf_body')], lambda o: [x for x in im if x != o], 0.5, 0.25)
export(os.path.join(MODELS, 'sleigh.glb'), sl)
export(os.path.join(MODELS, 'imp.glb'), im)
print('TRIS sleigh', sum(map(tris, sl)), 'imp', sum(map(tris, im)))

if '--' in sys.argv and len(sys.argv) > sys.argv.index('--') + 1:
    sc = bpy.context.scene
    look = {'lacquer': ('#9a0f24', 0.25, 0), 'gold': ('#f0c062', 0.25, 1), 'velvet': ('#1d5a38', 0.8, 0), 'lamp': ('#ffd890', 0.3, 0), 'wood': ('#5c4232', 0.7, 0), 'snow': ('#e8f0ff', 0.5, 0), 'ice': ('#8cc4ff', 0.1, 0), 'eye': ('#8ff4ff', 0.3, 0), 'dark': ('#16203a', 0.5, 0), 'teeth': ('#ffffff', 0.4, 0), 'scarf': ('#7a2f6a', 0.9, 0)}
    for o in sl + im:
        hx, ro, me = look[o.name.split('_')[0]]
        m = bpy.data.materials.new(o.name)
        m.use_nodes = True
        nt = m.node_tree
        b = nt.nodes['Principled BSDF']
        b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = ro, me
        at, mx = nt.nodes.new('ShaderNodeVertexColor'), nt.nodes.new('ShaderNodeMix')
        at.layer_name = 'Color'
        mx.data_type, mx.blend_type = 'RGBA', 'MULTIPLY'
        mx.inputs[0].default_value = 1
        mx.inputs[7].default_value = (*hexc(hx), 1)
        nt.links.new(at.outputs[0], mx.inputs[6])
        nt.links.new(mx.outputs[2], b.inputs['Base Color'])
        o.data.materials.clear()
        o.data.materials.append(m)
    for o in im:
        o.scale = (1.6, 1.6, 1.6)
        o.location = (o.location.x * 1.6 + 2.35, o.location.y * 1.6 - 1.3, o.location.z * 1.6)
        o.rotation_euler.z = -0.3
    for o in sl:
        o.rotation_euler.z = 0.95
    bpy.ops.mesh.primitive_plane_add(size=40)
    cam = bpy.data.cameras.new('c')
    cam.lens = 50
    co = bpy.data.objects.new('c', cam)
    sc.collection.objects.link(co)
    co.location = (0.75, -7.6, 2.5)
    co.rotation_euler = (math.radians(78), 0, 0)
    sc.camera = co
    for loc, e, sz in (((-4, -5, 6), 700, 3), ((5, -3, 4), 300, 3), ((0, 5, 4), 300, 3)):
        l = bpy.data.lights.new('l', 'AREA')
        l.energy, l.size = e, sz
        lo_ = bpy.data.objects.new('l', l)
        lo_.location = loc
        lo_.rotation_euler = (Vector((0.4, 0, 1)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(lo_)
    sc.render.resolution_x, sc.render.resolution_y = 1300, 800
    sc.cycles.samples, sc.cycles.use_denoising = 32, True
    sc.render.filepath = sys.argv[sys.argv.index('--') + 1]
    bpy.ops.render.render(write_still=True)
