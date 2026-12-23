"""Small modelling kit shared by the build scripts.

Everything is written in GAME coordinates (x right, y up, z towards the viewer, metres)
and converted to Blender's axes when a mesh is made, so numbers here match the game code.
"""
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

TAU = math.tau
G2B = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))  # game -> blender


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def hexc(h):
    """sRGB hex to linear rgb"""
    h = h.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


class Geo:
    """A pile of quads and triangles with one colour per vertex."""

    def __init__(self):
        self.v, self.f, self.c = [], [], []

    def add(self, verts, faces, color=(1, 1, 1)):
        o = len(self.v)
        self.v += [Vector(p) for p in verts]
        self.f += [tuple(i + o for i in f) for f in faces]
        self.c += [color(Vector(p)) if callable(color) else color for p in verts]
        return self

    def merge(self, *others):
        for g in others:
            o = len(self.v)
            self.v += g.v
            self.f += [tuple(i + o for i in f) for f in g.f]
            self.c += g.c
        return self

    def move(self, x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
        sc = Vector((s, s, s)) if isinstance(s, (int, float)) else Vector(s)
        m = Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz), 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((*sc, 1))
        self.v = [m @ p for p in self.v]
        return self

    def warp(self, fn):
        self.v = [Vector(fn(p)) for p in self.v]
        return self


def ring(cx, cy, cz, rx, rz, n, power=2.0, fold=None):
    """horizontal superellipse; power 2 is an ellipse, higher is boxier"""
    out = []
    for i in range(n):
        a = i / n * TAU
        s, c = math.sin(a), math.cos(a)
        k = (abs(s) ** power + abs(c) ** power) ** (-1 / power)
        if fold:
            k *= 1 + fold(a)
        out.append((cx + s * k * rx, cy, cz + c * k * rz))
    return out


def loft(sections, n=16, power=2.0, color=(1, 1, 1), cap0=True, cap1=True, fold=None):
    """sections: (y, rx, rz[, cx, cz]) from bottom to top"""
    v, f = [], []
    for s in sections:
        y, rx, rz = s[:3]
        cx, cz = s[3:5] if len(s) > 3 else (0, 0)
        v += ring(cx, y, cz, rx, rz, n, power, (lambda a, y=y: fold(a, y)) if fold else None)
    m = len(sections)
    for j in range(m - 1):
        for i in range(n):
            k = (i + 1) % n
            f.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
    for cap, j, flip in ((cap0, 0, True), (cap1, m - 1, False)):
        if cap:
            s = sections[j]
            cx, cz = s[3:5] if len(s) > 3 else (0, 0)
            v.append((cx, s[0], cz))
            o = len(v) - 1
            for i in range(n):
                k = (i + 1) % n
                f.append((o, j * n + k, j * n + i) if flip else (o, j * n + i, j * n + k))
    return Geo().add(v, f, color)


def ball(r=1.0, n=14, m=9, color=(1, 1, 1), s=(1, 1, 1), at=(0, 0, 0)):
    secs = []
    for j in range(1, m):
        a = -math.pi / 2 + math.pi * j / m
        secs.append((math.sin(a) * r, math.cos(a) * r, math.cos(a) * r))
    g = loft(secs, n, color=color, cap0=True, cap1=True)
    g.v[-2].y, g.v[-1].y = -r, r
    return g.move(*at, s=s)


def tube(pts, r, n=8, color=(1, 1, 1), closed=False, flat=1.0):
    """pipe through points; r is a number or one per point; flat squashes it"""
    P = [Vector(p) for p in pts]
    R = r if isinstance(r, (list, tuple)) else [r] * len(P)
    v, f = [], []
    side = None
    for i, p in enumerate(P):
        a = P[i - 1] if (i or closed) else P[i]
        b = P[(i + 1) % len(P)] if (i < len(P) - 1 or closed) else P[i]
        t = (b - a).normalized()
        # carry the frame along the pipe, so it never flips on a vertical stretch
        if side is None:
            side = t.cross(Vector((0, 1, 0)))
            if side.length < 1e-3:
                side = Vector((1, 0, 0))
        side = (side - t * side.dot(t)).normalized()
        nrm = side.cross(t).normalized()
        for k in range(n):
            q = k / n * TAU
            v.append(p + side * math.cos(q) * R[i] + nrm * math.sin(q) * R[i] * flat)
    m = len(P)
    for j in range(m if closed else m - 1):
        for k in range(n):
            q, j2 = (k + 1) % n, (j + 1) % m
            f.append((j * n + k, j * n + q, j2 * n + q, j2 * n + k))
    if not closed:
        f.append(tuple(range(n - 1, -1, -1)))
        f.append(tuple((m - 1) * n + k for k in range(n)))
    return Geo().add(v, f, color)


def hoop(r, thick, n=24, k=8, at=(0, 0, 0), sz=1.0, sy=1.0, color=(1, 1, 1), wobble=None):
    v, f = [], []
    for i in range(n):
        a = i / n * TAU
        t = thick * (1 + (wobble(a) if wobble else 0))
        for j in range(k):
            b = j / k * TAU
            rr = r + math.cos(b) * t
            v.append((math.sin(a) * rr + at[0], math.sin(b) * t * sy + at[1], math.cos(a) * rr * sz + at[2]))
    for i in range(n):
        for j in range(k):
            f.append((i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + (j + 1) % k, i * k + (j + 1) % k))
    return Geo().add(v, f, color)


def block(w, h, d, at=(0, 0, 0), color=(1, 1, 1), rot=(0, 0, 0), bevel=0.0):
    v = [(x * w / 2, y * h / 2, z * d / 2) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    g = Geo().add(v, f, color)
    if bevel:
        bm = bmesh.new()
        vs = [bm.verts.new(p) for p in g.v]
        for q in g.f:
            bm.faces.new([vs[i] for i in q])
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES', profile=0.5)
        bm.verts.index_update()
        g = Geo().add([p.co.copy() for p in bm.verts], [tuple(p.index for p in q.verts) for q in bm.faces], color)
        bm.free()
    return g.move(*at, rx=rot[0], ry=rot[1], rz=rot[2])


def make(name, geo, pivot=(0, 0, 0), smooth_angle=50, material=None, uv=2.0, subdiv=0):
    """Geo in game space (relative to the pivot) -> Blender object with colour and UVs"""
    me = bpy.data.meshes.new(name)
    me.from_pydata([G2B @ p for p in geo.v], [], geo.f)
    col = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for i, c in enumerate(geo.c):
        col.data[i].color = (*c, 1)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = G2B @ Vector(pivot)
    if material:
        me.materials.append(material)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    if subdiv:
        mod = ob.modifiers.new('s', 'SUBSURF')
        mod.levels = subdiv
        bpy.ops.object.modifier_apply(modifier='s')
        me = ob.data
    # cylindrical UVs in roughly even density, unwrapped per face so there is no smeared seam
    lay = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        uvs = []
        for li in p.loop_indices:
            q = me.vertices[me.loops[li].vertex_index].co
            uvs.append([math.atan2(q.x, -q.y) / TAU * uv, q.z * uv])
        for q in uvs[1:]:
            while q[0] - uvs[0][0] > uv / 2:
                q[0] -= uv
            while q[0] - uvs[0][0] < -uv / 2:
                q[0] += uv
        for li, q in zip(p.loop_indices, uvs):
            lay.data[li].uv = q
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth_angle))
    return ob


def bake_ao(obs, visible, floor=0.42, distance=0.35, samples=48):
    """multiply ambient occlusion into the vertex colours; visible(ob) lists what else casts it"""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.render.bake.target = 'VERTEX_COLORS'
    if not sc.world:
        sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = distance
    everything = [o for o in sc.objects if o.type == 'MESH']
    for ob in obs:
        seen = set(visible(ob)) | {ob}
        for o in everything:
            o.hide_render = o not in seen
        me = ob.data
        ao = me.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
        me.color_attributes.active_color = ao
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        if not me.materials:
            me.materials.append(bpy.data.materials.new('tmp'))
        bpy.ops.object.bake(type='AO')
        ao, col = me.color_attributes['AO'], me.color_attributes['Color']
        for a, c in zip(ao.data, col.data):
            k = lerp(floor, 1.0, min(1.0, a.color[0]) ** 0.8)
            c.color = (c.color[0] * k, c.color[1] * k, c.color[2] * k, 1)
        me.color_attributes.remove(ao)
        me.color_attributes.active_color = me.color_attributes['Color']
    for o in everything:
        o.hide_render = False


def export(path, obs, origin=True):
    """one node per object; origin=True drops the pivot offset, the game places the part itself"""
    keep = {o: o.location.copy() for o in obs}
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        if origin:
            o.location = (0, 0, 0)
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                              export_materials='NONE' if origin else 'EXPORT', export_vertex_color='ACTIVE',
                              export_all_vertex_colors=False, export_animations=False)
    for o, p in keep.items():
        o.location = p


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)
