"""Small mesh kit for the guild's robots: rounded solids, tubes, and marks that
lie on a curved visor. Blender's z is up and a robot faces -y."""

import math

import bpy
from mathutils import Vector


def srgb(hex_colour):
    h = hex_colour.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i : i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


_mats = {}


def mat(name, colour, rough=0.38, metal=0.0, coat=0.35, glow=0.0, sss=0.0):
    """A plain Principled material, so the same model also exports to glTF."""
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    if hasattr(m, "use_nodes"):
        m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    c = srgb(colour)
    b.inputs["Base Color"].default_value = c
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.12
    if sss:
        b.inputs["Subsurface Weight"].default_value = sss
        b.inputs["Subsurface Radius"].default_value = (0.12, 0.08, 0.12)
        b.inputs["Subsurface Scale"].default_value = 0.4
    if glow:
        b.inputs["Emission Color"].default_value = c
        b.inputs["Emission Strength"].default_value = glow
    _mats[name] = m
    return m


def mesh(name, verts, faces, material, parent=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate()
    me.update()
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if material:
        me.materials.append(material)
    if parent:
        ob.parent = parent
    return ob


def group(name, parent=None, at=(0, 0, 0), turn=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location = at
    e.rotation_euler = [math.radians(a) for a in turn]
    if parent:
        e.parent = parent
    return e


def _pw(v, e):
    return math.copysign(abs(v) ** e, v)


def girth(s, taper=0.0, drop=None):
    """How wide a solid is at height s (-1 to 1), before its own rounding."""
    return (1 - taper * s) * (1 - drop[1] * s * s if drop and s < 0 else 1)


def blob(name, size, material, parent=None, at=(0, 0, 0), turn=(0, 0, 0), square=2.0, square_z=None, taper=0.0, drop=None, seg=72, rings=40):
    """A superellipsoid. square 2 is an ellipsoid; 3 to 5 a soft box. taper > 0 narrows the top.
    drop=(longer, narrower) pulls the lower half out into a drop."""
    ez = 2 / (square_z or square)
    exy = 2 / square
    rx, ry, rz = size
    verts, faces = [], []
    for i in range(rings + 1):
        a = -math.pi / 2 + math.pi * i / rings
        cz, sz = _pw(math.cos(a), ez), _pw(math.sin(a), ez)
        k = girth(sz, taper, drop)
        for j in range(seg):
            t = 2 * math.pi * j / seg
            verts.append((rx * k * cz * _pw(math.cos(t), exy), ry * k * cz * _pw(math.sin(t), exy), rz * sz * (drop[0] if drop and sz < 0 else 1)))
    for i in range(rings):
        for j in range(seg):
            a, b = i * seg + j, i * seg + (j + 1) % seg
            faces.append((a, b, b + seg, a + seg))
    ob = mesh(name, verts, faces, material, parent)
    ob.location = at
    ob.rotation_euler = [math.radians(a) for a in turn]
    return ob


def smooth_path(pts, n=40):
    """Catmull-Rom through the points."""
    p = [Vector(q) for q in pts]
    p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]
    out = []
    spans = len(p) - 3
    for s in range(spans):
        a, b, c, d = p[s : s + 4]
        steps = max(4, n // spans)
        for i in range(steps + (s == spans - 1)):
            t = i / steps
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    return out


def tube(name, pts, radius, material, parent=None, seg=20, caps=True, flat=1.0, closed=False, up=(0, 0, 1)):
    """A round tube along points. radius: a number or a function of 0..1. flat squashes it along `up`."""
    pts = [Vector(p) for p in pts]
    n = len(pts)
    rad = radius if callable(radius) else (lambda _t: radius)
    rows = []

    def ring(c, tan, r):
        u = Vector(up)
        side = tan.cross(u)
        if side.length < 1e-4:
            side = tan.cross(Vector((0, 1, 0)))
        side.normalize()
        nrm = side.cross(tan).normalized()
        return [c + side * (math.cos(2 * math.pi * j / seg) * r) + nrm * (math.sin(2 * math.pi * j / seg) * r * flat) for j in range(seg)]

    for i, c in enumerate(pts):
        if closed:
            tan = (pts[(i + 1) % n] - pts[i - 1]).normalized()
        else:
            tan = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        r = rad(i / max(1, n - 1))
        if caps and not closed and i == 0:
            for k in range(6, 0, -1):
                a = math.pi / 2 * k / 6
                rows.append(ring(c - tan * (math.sin(a) * r), tan, max(1e-4, math.cos(a) * r)))
        rows.append(ring(c, tan, r))
        if caps and not closed and i == n - 1:
            for k in range(1, 7):
                a = math.pi / 2 * k / 6
                rows.append(ring(c + tan * (math.sin(a) * r), tan, max(1e-4, math.cos(a) * r)))
    verts = [v for row in rows for v in row]
    faces = []
    m = len(rows)
    for i in range(m if closed else m - 1):
        for j in range(seg):
            a, b = i * seg + j, i * seg + (j + 1) % seg
            c, d = ((i + 1) % m) * seg + (j + 1) % seg, ((i + 1) % m) * seg + j
            faces.append((a, b, c, d))
    return mesh(name, verts, faces, material, parent)


def hoop(name, rx, ry, r, material, parent=None, at=(0, 0, 0), turn=(0, 0, 0), flat=1.0, wave=None, seg=24):
    pts = []
    for i in range(96):
        a = 2 * math.pi * i / 96
        pts.append((rx * math.cos(a), ry * math.sin(a), wave(a) if wave else 0))
    ob = tube(name, pts, r, material, parent, closed=True, flat=flat, seg=seg)
    ob.location = at
    ob.rotation_euler = [math.radians(a) for a in turn]
    return ob


def lathe(name, profile, material, parent=None, at=(0, 0, 0), turn=(0, 0, 0), seg=64):
    """Turn a (radius, z) outline round the z axis."""
    verts, faces = [], []
    for r, z in profile:
        for j in range(seg):
            t = 2 * math.pi * j / seg
            verts.append((max(r, 1e-4) * math.cos(t), max(r, 1e-4) * math.sin(t), z))
    for i in range(len(profile) - 1):
        for j in range(seg):
            a, b = i * seg + j, i * seg + (j + 1) % seg
            faces.append((a, b, b + seg, a + seg))
    ob = mesh(name, verts, faces, material, parent)
    ob.location = at
    ob.rotation_euler = [math.radians(a) for a in turn]
    return ob


def soft_disc(r, h, bevel=0.35, n=8):
    """A coin's outline with rounded edges, for lathe()."""
    b = min(h / 2, r) * min(1, bevel * 2)
    pts = [(0, -h / 2)]
    for i in range(n + 1):
        a = -math.pi / 2 + math.pi / 2 * i / n
        pts.append((r - b + b * math.cos(a), -h / 2 + b + b * math.sin(a)))
    for i in range(n + 1):
        a = math.pi / 2 * i / n
        pts.append((r - b + b * math.cos(a), h / 2 - b + b * math.sin(a)))
    pts.append((0, h / 2))
    return pts


def cloth(name, centre, width, material, parent=None, thick=0.03, across=(1, 0, 0), curl=0.0, fold=0.0, n=48, w_n=18):
    """A strip of cloth: a centre line, a width along it (function of 0..1), a little thickness."""
    c = smooth_path(centre, n)
    m = len(c)
    ax = Vector(across).normalized()
    verts, faces = [], []
    for side in (1, -1):
        for i, p in enumerate(c):
            t = i / (m - 1)
            tan = (c[min(i + 1, m - 1)] - c[max(i - 1, 0)]).normalized()
            s = (ax - tan * ax.dot(tan)).normalized()
            nrm = s.cross(tan).normalized()
            w = width(t)
            for j in range(w_n + 1):
                k = j / w_n * 2 - 1
                edge = math.sqrt(max(0, 1 - abs(k) ** 6)) * (1 if t < 0.94 else math.sqrt(max(0, 1 - ((t - 0.94) / 0.06) ** 2)))
                verts.append(p + s * (k * w) + nrm * (side * thick * edge + curl * k * k * w + fold * t * math.sin(3.2 * k + 5 * t)))
    row = w_n + 1
    for s in (0, 1):
        o = s * m * row
        for i in range(m - 1):
            for j in range(w_n):
                q = (o + i * row + j, o + i * row + j + 1, o + (i + 1) * row + j + 1, o + (i + 1) * row + j)
                faces.append(q if s == 0 else q[::-1])
    o = m * row
    for i in range(m - 1):
        for j in (0, w_n):
            q = (i * row + j, (i + 1) * row + j, o + (i + 1) * row + j, o + i * row + j)
            faces.append(q)
    for j in range(w_n):
        for i in (0, m - 1):
            faces.append((i * row + j, i * row + j + 1, o + i * row + j + 1, o + i * row + j))
    return mesh(name, verts, faces, material, parent)


# ── Marks on a curved front ──────────────────────────────────────────────────


class Front:
    """The front (-y) of a superellipsoid, as a surface marks can be laid on."""

    def __init__(self, size, square, square_z=None, taper=0.0, drop=None):
        self.size, self.sq, self.sz = size, square, square_z or square
        self.taper, self.drop = taper, drop

    def y(self, x, z):
        rx, ry, rz = self.size
        s = z / (rz * (self.drop[0] if self.drop and z < 0 else 1))
        k = (1 - min(0.9999, abs(s)) ** self.sz) ** (1 / self.sz) * girth(s, self.taper, self.drop)
        b = max(1e-5, 1 - min(0.9999, abs(x / (rx * k))) ** self.sq)
        return -ry * k * b ** (1 / self.sq)

    def at(self, x, z, lift=0.0):
        e = 1e-3
        p = Vector((x, self.y(x, z), z))
        dx = Vector((x + e, self.y(x + e, z), z)) - p
        dz = Vector((x, self.y(x, z + e), z + e)) - p
        return p + dx.cross(dz).normalized() * lift


def patch(name, front, outline, material, parent=None, lift=0.01, dome=0.02, edge=2.2, rings=14):
    """A pad on the front inside a closed (x, z) outline, highest in the middle, rounded at its edge."""
    n = len(outline)
    cx, cz = sum(p[0] for p in outline) / n, sum(p[1] for p in outline) / n
    verts, faces = [front.at(cx, cz, lift + dome)], []
    for i in range(1, rings + 1):
        k = math.sin(math.pi / 2 * i / rings)
        h = lift + dome * max(0, 1 - k**edge) ** (1 / 2)
        for x, z in outline:
            verts.append(front.at(cx + (x - cx) * k, cz + (z - cz) * k, h))
    # tuck the edge under, so no gap shows
    for x, z in outline:
        verts.append(front.at(x, z, -0.02))
    for j in range(n):
        faces.append((0, 1 + j, 1 + (j + 1) % n))
    for i in range(rings):
        for j in range(n):
            a, b = 1 + i * n + j, 1 + i * n + (j + 1) % n
            faces.append((a, a + n, b + n, b))
    return mesh(name, verts, faces, material, parent)


def oval(x, z, w, h, square=2.0, turn=0.0, n=64):
    out = []
    a = math.radians(turn)
    for i in range(n):
        t = 2 * math.pi * i / n
        px, pz = w * _pw(math.cos(t), 2 / square), h * _pw(math.sin(t), 2 / square)
        out.append((x + px * math.cos(a) - pz * math.sin(a), z + px * math.sin(a) + pz * math.cos(a)))
    return out


def star(x, z, r, waist=0.40, points=4, n=96, turn=0.0):
    out = []
    for i in range(n):
        t = 2 * math.pi * i / n
        k = abs((points * t / (2 * math.pi)) % 1 * 2 - 1)
        q = r * waist / (waist + (1 - waist) * (1 - k ** 1.15) ** 0.75)
        a = t + math.pi / 2 + math.radians(turn)
        out.append((x + q * math.cos(a), z + q * math.sin(a)))
    return out


def stroke(name, front, pts, r, material, parent=None, lift=0.012, n=28):
    """A round-ended line drawn on the front through (x, z) points."""
    flat = smooth_path([(p[0], p[1], 0) for p in pts], n)
    return tube(name, [front.at(p.x, p.y, lift) for p in flat], r, material, parent, seg=12, up=(0, 1, 0))


# ── Clockwork and glass ──────────────────────────────────────────────────────


def gear(name, r_in, r_out, teeth, thick, material, parent=None, at=(0, 0, 0), turn=(0, 0, 0), tooth=0.12, bevel=0.012, wide=0.5):
    """A hollow toothed wheel, flat in xy. tooth is a tooth's height as a share of r_out."""
    steps = 8
    outline = []
    for i in range(teeth):
        for j in range(steps):
            t = j / steps
            up = 0 if t < (1 - wide) / 2 or t > 1 - (1 - wide) / 2 else 1
            outline.append((2 * math.pi * (i + t) / teeth, r_out * (1 - tooth * (1 - up))))
    n = len(outline)
    verts = []
    for z in (-thick / 2, thick / 2):
        verts += [(r * math.cos(a), r * math.sin(a), z) for a, r in outline]
        verts += [(r_in * math.cos(a), r_in * math.sin(a), z) for a, _ in outline]
    faces = []
    for j in range(n):
        k = (j + 1) % n
        faces.append((2 * n + j, 2 * n + k, 3 * n + k, 3 * n + j)[::-1])
        faces.append((j, k, n + k, n + j))
        faces.append((j, k, 2 * n + k, 2 * n + j)[::-1])
        faces.append((n + j, n + k, 3 * n + k, 3 * n + j))
    ob = mesh(name, verts, faces, material, parent)
    b = ob.modifiers.new("edge", "BEVEL")
    b.width, b.segments, b.limit_method, b.angle_limit = bevel, 2, "ANGLE", 0.6
    for p in ob.data.polygons:
        p.use_smooth = False
    ob.location = at
    ob.rotation_euler = [math.radians(a) for a in turn]
    return ob


def spring(name, r, z0, z1, turns, wire, material, parent=None):
    n = turns * 28
    pts = [(r * math.cos(2 * math.pi * i / 28), r * math.sin(2 * math.pi * i / 28), z0 + (z1 - z0) * i / n) for i in range(n + 1)]
    return tube(name, pts, wire, material, parent, seg=10)


# The .glb files need a plain see-through material; the pictures get drawn glass.
FOR_MODEL = False


def clear_glass(name, edge):
    """Clear in the middle, mirror-like and tinted with light toward its edge, the way a cartoon draws a dome."""
    if name in _mats:
        return _mats[name]
    if FOR_MODEL:
        m = mat(name, edge, rough=0.05, coat=1.0)
        b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        b.inputs["Alpha"].default_value = 0.16
        return m
    m = bpy.data.materials.new(name)
    t = m.node_tree
    t.nodes.clear()
    new = t.nodes.new
    out, facing = new("ShaderNodeOutputMaterial"), new("ShaderNodeLayerWeight")
    facing.inputs["Blend"].default_value = 0.5
    rim = new("ShaderNodeMath")
    rim.operation, rim.inputs[1].default_value = "POWER", 3.4
    t.links.new(facing.outputs["Facing"], rim.inputs[0])
    rim_k = new("ShaderNodeMath")
    rim_k.operation, rim_k.inputs[1].default_value = "MULTIPLY", 0.8
    t.links.new(rim.outputs[0], rim_k.inputs[0])
    clear, shine, light = new("ShaderNodeBsdfTransparent"), new("ShaderNodeBsdfAnisotropic"), new("ShaderNodeEmission")
    shine.inputs["Roughness"].default_value = 0.05
    light.inputs["Color"].default_value = srgb(edge)
    light.inputs["Strength"].default_value = 0.95
    fres = new("ShaderNodeFresnel")
    fres.inputs["IOR"].default_value = 1.35
    a, b = new("ShaderNodeMixShader"), new("ShaderNodeMixShader")
    t.links.new(fres.outputs[0], a.inputs[0])
    t.links.new(clear.outputs[0], a.inputs[1])
    t.links.new(shine.outputs[0], a.inputs[2])
    t.links.new(rim_k.outputs[0], b.inputs[0])
    t.links.new(a.outputs[0], b.inputs[1])
    t.links.new(light.outputs[0], b.inputs[2])
    t.links.new(b.outputs[0], out.inputs["Surface"])
    _mats[name] = m
    return m


def dome(name, size, square_z, material, parent=None, at=(0, 0, 0), keep=None, seg=112, rings=48):
    """The upper half of a superellipsoid. keep(x, y, z) says which of its faces stay."""
    rx, ry, rz = size
    e = 2 / square_z
    verts, faces = [], []
    for i in range(rings + 1):
        a = math.pi / 2 * i / rings
        c, s = _pw(math.cos(a), e), _pw(math.sin(a), e)
        verts += [(rx * c * math.cos(2 * math.pi * j / seg), ry * c * math.sin(2 * math.pi * j / seg), rz * s) for j in range(seg)]
    for i in range(rings):
        for j in range(seg):
            q = (i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j)
            mid = [sum(verts[v][k] for v in q) / 4 for k in range(3)]
            if keep is None or keep(*mid):
                faces.append(q)
    ob = mesh(name, verts, faces, material, parent)
    ob.location = at
    return ob
