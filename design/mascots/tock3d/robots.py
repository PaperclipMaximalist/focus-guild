"""The guild's robots, one body in four costumes. build(who, pose, face) puts one
in the scene. Every shape is written here; there is no .blend file to keep."""

import math

from shapes import Front, blob, clear_glass, cloth, dome, gear, group, hoop, lathe, mat, oval, patch, smooth_path, soft_disc, spring, star, stroke, tube

FACES = ["idle", "happy", "delighted", "proud", "focused", "sleepy", "worried", "wink"]
# only in the 3D models: open eyes and an open mouth, to swap with idle while he speaks
MODEL_FACES = [*FACES, "talk"]

# The dome: half a superellipsoid standing on its collar, whose middle is at BASE.
DOME, DOME_SZ, BASE = (0.83, 0.79, 1.12), 2.35, -0.50
# The face floats inside the glass, on a curve of its own.
GLASS = Front((0.74, 0.26, 0.74), 2.2, 2.2)


class DomeFront(Front):
    """The outside of the glass, in the head's own coordinates."""

    def __init__(self):
        super().__init__(DOME, 2.0, DOME_SZ)

    def y(self, x, z):
        return super().y(x, max(0.0, z - BASE))


OUTSIDE = DomeFront()

COSTUMES = {
    "tock": dict(shell="#F3EFFF", suit="#4B3BC4", scarf="#FF3D9E", face="#FFB8E0", glow="#FF4DAE", lift="#6FE3FF", metal="#F0B54A", inside="#2A1F78", edge="#C9A2FF", works="#A9743A"),
    "conductor": dict(shell="#F3EFFF", suit="#2E57C9", scarf="#F0B54A", face="#FFE2A0", glow="#FFB63D", lift="#FFC861", metal="#F0B54A", inside="#1B2F78", edge="#9CC8FF", works="#A9743A"),
    "engineer": dict(shell="#FFF3E2", suit="#F28A2E", scarf="#3FC9C0", face="#A9F6EE", glow="#35D6C8", lift="#6FE3FF", metal="#C9CFDC", inside="#4A2A26", edge="#FFC79A", works="#8A90A6"),
    "knight": dict(shell="#D5DBEE", suit="#A62A5C", scarf="#C2264F", face="#FFD9A0", glow="#FF9C3D", lift="#FF7DB9", metal="#F0B54A", inside="#4A1A48", edge="#FF9CC4", works="#8E9AC4"),
}


def add_face(face, c, parent, size=1.12):
    lit = mat(f"face-{c['who']}", c["face"], rough=0.4, coat=0, glow=1.0)
    out = []
    cz = -0.03
    grow = lambda pts: [(p[0] * size, cz + (p[1] - cz) * size) for p in pts]

    def pad(shape):
        shape = grow(shape)
        out.append(patch("mark", GLASS, shape, lit, parent, lift=0.006, dome=0.016, rings=8))

    def line(pts, r=0.026):
        pts, r = grow(pts), r * size
        out.append(stroke("mark", GLASS, pts, r, lit, parent, lift=0.008))

    ex, ez = 0.205, 0.045
    eye = lambda s, w=0.088, h=0.142, t=0: pad(oval(s * ex, ez, w, h, 2.5, t))
    bow = lambda x, z, w, h, r: line([(x - w * math.cos(math.pi * i / 8), z + h * math.sin(math.pi * i / 8)) for i in range(9)], r)
    arch = lambda s, up=1, w=0.10, h=0.105: bow(s * ex, ez - 0.035 * up, w, h * up, 0.032)
    smile = lambda w=0.07, d=0.05, z=-0.165: bow(0, z, w, -d, 0.021)

    def open_smile():
        n, w, top, d = 48, 0.095, -0.145, 0.12
        pad([(w * (1 - 2 * i / n), top) for i in range(n)] + [(-w * math.cos(math.pi * i / n), top - d * math.sin(math.pi * i / n) ** 0.8) for i in range(n)])

    if face == "idle":
        eye(-1), eye(1), smile()
    elif face == "talk":
        eye(-1), eye(1), open_smile()
    elif face == "happy":
        arch(-1), arch(1), open_smile()
    elif face == "delighted":
        pad(star(-ex, ez, 0.185)), pad(star(ex, ez, 0.185)), open_smile()
    elif face == "proud":
        arch(-1, -1, h=0.075), arch(1, -1, h=0.075), smile(0.10, 0.06)
    elif face == "focused":
        # eyes wide open under a level brow: minding the work, not cross
        for s in (-1, 1):
            pad(oval(s * ex, ez - 0.03, 0.09, 0.105, 2.6))
            line([(s * (ex - 0.10), ez + 0.118), (s * ex, ez + 0.128), (s * (ex + 0.10), ez + 0.132)], 0.024)
        line([(-0.055, -0.185), (0.055, -0.185)], 0.021)
    elif face == "sleepy":
        line([(-ex - 0.1, ez), (-ex - 0.05, ez - 0.022), (-ex, ez - 0.03), (-ex + 0.05, ez - 0.022), (-ex + 0.1, ez)], 0.026)
        line([(ex - 0.1, ez), (ex - 0.05, ez - 0.022), (ex, ez - 0.03), (ex + 0.05, ez - 0.022), (ex + 0.1, ez)], 0.026)
        pad(oval(0, -0.19, 0.036, 0.042))
    elif face == "worried":
        for s in (-1, 1):
            pad(oval(s * (ex - 0.01), ez - 0.02, 0.078, 0.112, 2.3))
            line([(s * (ex - 0.095), ez + 0.185), (s * (ex + 0.085), ez + 0.135)], 0.021)
        line([(-0.085, -0.205), (-0.043, -0.175), (0, -0.205), (0.043, -0.175), (0.085, -0.205)], 0.019)
    elif face == "wink":
        eye(-1)
        line([(ex + 0.085, ez + 0.085), (ex - 0.075, ez), (ex + 0.085, ez - 0.075)], 0.028)
        smile(0.085, 0.055)
    return out


def head(c, parent, at, turn):
    """A clock under a glass bell: the face sits in a hollow toothed ring, clockwork behind it."""
    who = c["who"]
    h = group("head", parent, at, turn)
    metal = mat(f"metal-{who}", c["metal"], rough=0.3, metal=0.55, coat=0.3)
    suit = mat(f"suit-{who}", c["suit"], rough=0.42, coat=0.4, sss=0.05)
    glow = mat(f"glow-{who}", c["glow"], coat=0, glow=2.2)
    # the dark inside, open to the front, and the glass over everything
    dome("inside", [v * 0.965 for v in DOME], DOME_SZ, mat(f"inside-{who}", c["inside"], rough=0.8, coat=0, glow=0.22), h, at=(0, 0, BASE), keep=lambda x, y, z: y > -0.10)
    dome("glass", DOME, DOME_SZ, clear_glass(f"glass-{who}", c["edge"]), h, at=(0, 0, BASE))
    # the clockwork: the ring round the face, and two wheels it drives
    works = group("works", h, (0, 0.10, -0.01), (90, 0, 0))
    gear("clock-ring", 0.43, 0.53, 24, 0.07, metal, works, tooth=0.10)
    dim = mat(f"works-{who}", c["works"], rough=0.35, metal=0.7, coat=0.2)
    gear("wheel-a", 0.10, 0.215, 12, 0.05, dim, works, at=(-0.53, -0.33, -0.10), tooth=0.17)
    gear("wheel-b", 0.075, 0.17, 10, 0.05, dim, works, at=(0.53, -0.34, -0.10), tooth=0.18)
    lathe("floor", [(0.0, 0.03), (0.76, 0.03), (0.78, 0.0)], mat(f"inside-{who}", c["inside"]), h, at=(0, 0, BASE))
    # the collar the bell stands on: brass, riveted, with a light at the front
    lathe("collar", [(0.70, 0.06), (0.83, 0.06), (0.875, 0.03), (0.885, -0.03), (0.87, -0.09), (0.82, -0.12), (0.60, -0.125)], metal, h, at=(0, 0, BASE))
    lathe("cup", [(0.80, -0.11), (0.74, -0.17), (0.56, -0.225), (0.30, -0.245), (0.0, -0.245)], suit, h, at=(0, 0, BASE))
    for i in range(16):
        a = 2 * math.pi * (i + 0.5) / 16
        blob("rivet", (0.026, 0.026, 0.026), metal, h, at=(0.878 * math.cos(a), 0.878 * math.sin(a), BASE - 0.03), seg=16, rings=10)
    blob("clasp", (0.105, 0.045, 0.062), suit, h, at=(0, -0.885, BASE - 0.03), square=4, square_z=3.4)
    blob("clasp-light", (0.068, 0.03, 0.030), glow, h, at=(0, -0.922, BASE - 0.03), square=3.4, square_z=3)
    # two panes of light on the glass
    shine = mat("shine", "#EDE8FF", rough=0.5, coat=0, glow=0.8)
    stroke("shine", OUTSIDE, [(-0.66, -0.10), (-0.645, 0.06), (-0.59, 0.21), (-0.49, 0.345)], 0.021, shine, h, lift=0.0)
    stroke("shine", OUTSIDE, [(-0.415, 0.41), (-0.36, 0.445)], 0.021, shine, h, lift=0.0)
    # hollow rings on the sides, on a hub
    for s in (-1, 1):
        g = group("side", h, (s * 0.80, 0.02, -0.20), (0, 90 * s, 0))
        lathe("hub", soft_disc(0.075, 0.16, 0.45), suit, g)
        hoop("side-ring", 0.165, 0.165, 0.036, metal, g, at=(0, 0, 0.045))
        for k in range(3):
            a = math.radians(90 + 120 * k)
            tube("spoke", [(0.05 * math.cos(a), 0.05 * math.sin(a), 0.045), (0.15 * math.cos(a), 0.15 * math.sin(a), 0.045)], 0.016, metal, g, seg=8)
    top = BASE + DOME[2]
    if who == "tock":
        # a pocket watch's crown and bow, with a light hanging in the bow
        k = 0.72 if c.get("short") else 1
        lathe("crown-base", soft_disc(0.15, 0.06, 0.5), metal, h, at=(0, 0, top))
        gear("crown", 0.02, 0.085, 12, 0.08, metal, h, at=(0, 0, top + 0.06), tooth=0.16, bevel=0.008)
        hoop("bow", 0.135 * k, 0.135 * k, 0.03, metal, h, at=(0, 0, top + 0.105 + 0.135 * k), turn=(90, 0, 14))
        blob("bulb", (0.062, 0.062, 0.062), glow, h, at=(0, 0, top + 0.105 + 0.135 * k))
    if who == "conductor":
        cap = mat("cap", "#2446AE", rough=0.5, coat=0.15, sss=0.04)
        g = group("cap", h, (0, 0.02, top - 0.17), (-5, 5, 0))
        blob("crown", (0.56, 0.53, 0.16), cap, g, at=(0, 0, 0.21), square=2.4, square_z=2.6)
        lathe("band", [(0.0, -0.02), (0.46, -0.02), (0.485, 0.0), (0.485, 0.13), (0.46, 0.15), (0, 0.15)], metal, g)
        blob("brim", (0.42, 0.24, 0.035), mat("brim", "#141B45", rough=0.15, coat=1.0), g, at=(0, -0.42, -0.02), turn=(14, 0, 0), square=2.3)
        hoop("cap-badge", 0.085, 0.085, 0.024, metal, g, at=(0, -0.535, 0.20), turn=(80, 0, 0))
        blob("cap-light", (0.045, 0.045, 0.045), glow, g, at=(0, -0.535, 0.20))
    if who == "engineer":
        # goggles pushed up the glass
        g = group("goggles", h, (0, 0, 0.30), (-10, 0, 0))
        pts = [(0.645 * math.cos(2 * math.pi * i / 96), 0.62 * math.sin(2 * math.pi * i / 96), 0) for i in range(96)]
        tube("goggle-strap", pts, 0.042, mat("strap", "#5A4038", rough=0.6, coat=0.1), g, closed=True, flat=1.6)
        lens = mat("lens", "#35D6C8", rough=0.08, coat=1.0, glow=0.25)
        for s in (-1, 1):
            lathe("goggle", [(0.12, 0), (0.175, 0.0), (0.19, 0.03), (0.19, 0.10), (0.17, 0.13), (0.14, 0.13), (0.13, 0.11)], metal, g, at=(s * 0.21, -0.57, 0.05), turn=(66, 0, s * 10))
            blob("lens", (0.14, 0.14, 0.04), lens, g, at=(s * 0.218, -0.665, 0.093), turn=(66, 0, s * 10))
        gear("top-gear", 0.05, 0.17, 10, 0.07, metal, h, at=(0, 0, top + 0.02), tooth=0.18)
    if who == "knight":
        plate = mat("plate", "#8E9AC4", rough=0.24, metal=0.8, coat=0.4)
        # a crest band over the glass, front to back, and a plume
        pts = [(0, -DOME[1] * 1.015 * math.cos(a) ** (2 / DOME_SZ), BASE + DOME[2] * 1.015 * math.sin(a) ** (2 / DOME_SZ)) for a in [math.radians(v) for v in range(46, 90, 3)]]
        pts += [(0, -p[1], p[2]) for p in pts[::-1]]
        tube("crest", pts, 0.075, plate, h, flat=0.5)
        pts = [(DOME[0] * 0.745 * math.cos(a), DOME[1] * 0.745 * math.sin(a), BASE + 0.84) for a in [2 * math.pi * i / 96 for i in range(96)]]
        tube("brow", pts, 0.05, plate, h, closed=True, flat=1.3)
        lathe("plume-cup", soft_disc(0.10, 0.12, 0.45), metal, h, at=(0, 0.02, top + 0.05))
        g = group("plumes", h, (0, 0, top - 0.44))
        g.scale = (0.78, 0.78, 0.78)
        red = mat("plume", "#FF4D7E", rough=0.6, coat=0.05, sss=0.1)
        tube("plume", smooth_path([(0, 0.02, 0.68), (-0.02, 0.06, 0.88), (-0.14, 0.20, 1.02), (-0.34, 0.34, 1.0), (-0.50, 0.42, 0.84)]), lambda t: 0.045 + 0.12 * math.sin(math.pi * t) ** 0.8, red, g)
        tube("plume-2", smooth_path([(0.02, 0.0, 0.68), (0.04, 0.02, 0.82), (-0.01, 0.10, 0.94), (-0.12, 0.16, 0.95)]), lambda t: 0.04 + 0.075 * math.sin(math.pi * t) ** 0.8, mat("plume-2", "#FFB04D", rough=0.6, coat=0.05, sss=0.1), g)
    return h


def mitten(c, parent, at, turn, thumb=1, grip=False):
    """A clockwork glove: a palm, three jointed fingers, a thumb, and a hollow ring floating where the wrist would be."""
    # named for his own side: "hand-right" is on the viewer's left
    g = group("hand-right" if thumb > 0 else "hand-left", parent, at, turn)
    who = c["who"]
    m = mat(f"glove-{who}", c["shell"], rough=0.36, coat=0.45, sss=0.05)
    metal = mat(f"metal-{who}", c["metal"])
    if grip:
        # closed round something upright in front of the palm
        blob("palm", (0.125, 0.085, 0.13), m, g, square=2.8, at=(thumb * -0.03, 0.10, 0))
        for z in (-0.075, 0.0, 0.075):
            pts = [(0.105 * math.cos(a), 0.105 * math.sin(a), z) for a in [math.radians(v) for v in range(20, -201, -20)]]
            tube("finger-tip", [(x * -thumb, y, q) for x, y, q in pts], 0.041, m, g, seg=16)
            blob("knuckle", (0.034, 0.034, 0.034), metal, g, at=(-thumb * 0.135, 0.02, z), seg=20, rings=12)
        hoop("cuff", 0.125, 0.115, 0.030, metal, g, at=(-thumb * 0.05, 0.27, 0), turn=(80, 0, 0))
        blob("cuff-light", (0.045, 0.045, 0.045), mat(f"lift-{who}", c["lift"], coat=0, glow=2.4), g, at=(-thumb * 0.05, 0.25, 0))
        return g
    blob("palm", (0.135, 0.10, 0.115), m, g, square=2.8, at=(0, 0, -0.02))
    for x, lean, l in ((-0.085, -9, 0.105), (0.0, 0, 0.125), (0.085, 9, 0.105)):
        f = group("finger", g, (x, -0.005, 0.085), (12, lean, 0))
        blob("knuckle", (0.040, 0.040, 0.040), metal, f, seg=20, rings=12)
        tube("finger-tip", [(0, 0, 0.045), (0, -0.01, l)], 0.045, m, f, seg=16)
    t = group("thumb", g, (thumb * 0.135, -0.03, -0.01), (0, thumb * 48, 0))
    blob("knuckle", (0.038, 0.038, 0.038), metal, t, seg=20, rings=12)
    tube("thumb-tip", [(0, 0, 0.04), (0, 0, 0.09)], 0.043, m, t, seg=16)
    hoop("cuff", 0.125, 0.115, 0.030, metal, g, at=(0, 0, -0.20), turn=(10, 0, 0))
    blob("cuff-light", (0.045, 0.045, 0.045), mat(f"lift-{who}", c["lift"], coat=0, glow=2.4), g, at=(0, 0, -0.185))
    return g


def seal(c, parent, at, turn, s=1.0):
    """The guild's seal: a fat rubber stamp. Local origin at the grip, face down (-z)."""
    g = group("seal", parent, at, turn)
    g.scale = (s, s, s)
    lac = mat("lacquer", "#C22B62", rough=0.2, coat=1.0)
    metal = mat("metal-tock", "#F0B54A")
    lathe("handle", [(0.0, 0.34), (0.07, 0.335), (0.125, 0.29), (0.14, 0.23), (0.12, 0.165), (0.07, 0.12), (0.06, 0.0), (0.065, -0.10), (0.10, -0.15), (0.0, -0.15)], lac, g)
    lathe("ferrule", soft_disc(0.19, 0.09, 0.5), metal, g, at=(0, 0, -0.18))
    blob("block", (0.27, 0.27, 0.115), mat("seal-block", "#3A2C9E", rough=0.35, coat=0.5), g, at=(0, 0, -0.31), square=4, square_z=3.4)
    blob("seal-face", (0.255, 0.255, 0.05), mat("seal-glow", "#FF4DAE", coat=0, glow=2.6), g, at=(0, 0, -0.42), square=4, square_z=3)
    return g


def slip(c, parent, at, turn, s=1.0):
    """A quest slip: a card with a glowing seal and three lines."""
    g = group("slip", parent, at, turn)
    g.scale = (s, s, s)
    paper = mat("paper", "#FFF6E4", rough=0.6, coat=0.05, sss=0.1)
    ink = mat("paper-ink", "#8A7BD8", rough=0.6, coat=0)
    blob("card", (0.215, 0.022, 0.285), paper, g, square=7, square_z=7)
    lathe("card-seal", soft_disc(0.072, 0.03, 0.5), mat("slip-seal", "#FF4DAE", coat=0.2, glow=0.5), g, at=(0, -0.022, 0.14), turn=(90, 0, 0))
    for z, w in ((-0.01, 0.14), (-0.085, 0.14), (-0.16, 0.085)):
        tube("line", [(-0.14, -0.024, z), (-0.14 + 2 * w, -0.024, z)], 0.017, ink, g, seg=10)
    return g


def lantern(c, parent, at, turn):
    g = group("lantern", parent, at, turn)
    metal = mat(f"metal-{c['who']}", c["metal"])
    tube("bail-grip", [(0, 0, 0.0), (0, 0, 0.27)], 0.07, mat("grip-dark", "#24357F", rough=0.5), g)
    hoop("bail", 0.11, 0.11, 0.018, metal, g, at=(0, 0, -0.03), turn=(90, 0, 0))
    lathe("roof", [(0, 0.0), (0.05, -0.12), (0.17, -0.21), (0.18, -0.24), (0, -0.24)], metal, g)
    blob("flame", (0.125, 0.125, 0.15), mat("lantern-glow", "#FFC861", coat=0, glow=3.2), g, at=(0, 0, -0.38), square=2.6)
    lathe("base", soft_disc(0.17, 0.07, 0.5), metal, g, at=(0, 0, -0.54))
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        tube("bar", [(0.145 * math.cos(a), 0.145 * math.sin(a), -0.22), (0.145 * math.cos(a), 0.145 * math.sin(a), -0.53)], 0.016, metal, g, seg=10)
    return g


def wrench(c, parent, at, turn):
    g = group("wrench", parent, at, turn)
    metal = mat("steel", "#B9C2D6", rough=0.25, metal=0.85)
    tube("shaft", [(0, 0, -0.28), (0, 0, 0.42)], 0.058, metal, g)
    pts = [(0.15 * math.cos(math.radians(a)), 0, 0.56 + 0.15 * math.sin(math.radians(a))) for a in range(135, 406, 9)]
    tube("jaw", pts, 0.068, metal, g, up=(0, 1, 0))
    tube("grip", [(0, 0, -0.30), (0, 0, -0.05)], 0.078, mat("grip", "#3FC9C0", rough=0.5), g)
    return g


def shield(c, parent, at, turn):
    g = group("shield", parent, at, turn)
    def outline(k):
        pts = []
        for i in range(96):
            t = 2 * math.pi * i / 96
            x, z = math.cos(t), math.sin(t)
            w = 0.40 * k * math.copysign(abs(x) ** 0.7, x)
            pts.append((w * (1 if z > 0 else 1 - 0.55 * abs(z) ** 2.2), 0.46 * k * (0.86 * math.copysign(abs(z) ** 0.55, z) if z > 0 else -abs(z) ** 0.9 * 1.08)))
        return pts
    f = Front((1.4, 0.9, 1.6), 2.0)
    base = group("shield-face", g, (0, 0.86, 0))
    patch("shield-rim", f, outline(1.0), mat("metal-knight", "#F0B54A"), base, lift=0.0, dome=0.05, edge=5)
    patch("shield-field", f, outline(0.83), mat("shield-red", "#C2264F", rough=0.3, coat=0.7), base, lift=0.035, dome=0.04, edge=4)
    patch("shield-star", f, star(0, 0.02, 0.21, 0.34), mat("shield-star", "#FFE0A3", glow=0.9), base, lift=0.07, dome=0.02)
    return g


# Poses, in the robot's own space. Its own right hand is on the viewer's left.
# A hand is (place, turn); "far" is that right hand, "near" the one with the seal.
POSES = {
    "hero": dict(lean=(0, 0, 0), head=(6, -5, -8), head_at=(0, 0, 0), up=0,
                 far=((-1.06, -0.26, 0.86), (8, -12, 0)), near=((0.80, -0.30, 0.52), (4, -8, 0))),
    "wave": dict(lean=(0, 3, 0), head=(4, 8, -8), head_at=(0.02, 0, 0), up=0,
                 far=((-1.12, -0.10, 1.16), (0, -16, 0)), near=((0.80, -0.30, 0.52), (4, -8, 0))),
    "windup": dict(lean=(-9, -7, 0), head=(-4, -8, -6), head_at=(-0.02, 0.04, 0.02), up=0.10,
                   far=((-0.96, -0.14, 0.62), (50, -40, 0)), near=((1.10, -0.12, 1.42), (0, 30, 0))),
    "stamp": dict(lean=(14, 10, 0), head=(8, 9, -10), head_at=(0.04, -0.06, -0.05), up=0.0,
                  far=((-1.08, 0.10, 1.10), (0, -40, 0)), near=((1.00, -0.46, 0.36), (0, 0, 0))),
    "cheer": dict(lean=(-4, 0, 0), head=(-6, 4, -8), head_at=(0, 0, 0.03), up=0.10,
                  far=((-1.08, -0.10, 1.34), (0, -20, 0)), near=((1.16, -0.06, 1.36), (0, 20, 0))),
}


def body(c, parent):
    """Hollow rings, floating one under the other round a lit core. Nothing joins them."""
    who = c["who"]
    suit = mat(f"suit-{who}", c["suit"], rough=0.42, coat=0.4, sss=0.05)
    metal = mat(f"metal-{who}", c["metal"], rough=0.3, metal=0.55, coat=0.3)
    core = mat(f"lift-{who}", c["lift"], coat=0, glow=2.4)
    b = group("torso", parent, (0, 0, 0.0))
    # the core: a light in a spring, hung from the neck
    lathe("neck", soft_disc(0.17, 0.12, 0.45), metal, b, at=(0, 0, 0.98))
    tube("core", [(0, 0, 0.90), (0, 0, 0.32)], lambda t: 0.075 - 0.03 * t, core, b)
    spring("spring", 0.125, 0.92, 0.42, 5, 0.017, metal, b)
    # widest at the shoulders; each leans its own way, so the holes show
    r1 = group("ring-1", b, (0, 0, 0.80), (17, -4, 0))
    hoop("ring-band", 0.44, 0.44, 0.092, suit, r1, flat=0.95)
    hoop("ring-line", 0.516, 0.516, 0.026, metal, r1)
    r2 = group("ring-2", b, (0, 0, 0.545), (17, 7, 0))
    gear("ring-gear", 0.25, 0.395, 18, 0.095, metal, r2, tooth=0.13, bevel=0.014)
    r3 = group("ring-3", b, (0, 0, 0.315), (17, -6, 0))
    hoop("ring-small", 0.21, 0.21, 0.062, suit, r3)
    blob("tip", (0.062, 0.062, 0.085), core, b, at=(0, 0, 0.13))
    # the guild's light on the top ring
    hoop("badge", 0.075, 0.075, 0.022, metal, r1, at=(0.14, -0.515, 0.0), turn=(90, 0, 16))
    blob("badge-light", (0.05, 0.03, 0.05), mat(f"glow-{who}", c["glow"]), r1, at=(0.14, -0.515, 0.0), turn=(0, 0, 16))
    return b


def scarf(c, parent, pose):
    who = c["who"]
    s = mat(f"scarf-{who}", c["scarf"], rough=0.62, coat=0.05, sss=0.12)
    g = group("scarf", parent, (0, 0, 1.03))
    hoop("wrap", 0.315, 0.285, 0.115, s, g, flat=0.85, wave=lambda a: 0.018 * math.sin(3 * a + 1), turn=(6, 0, 0))
    if who == "conductor":
        return g
    lift = {"cheer": 0.42, "stamp": 0.30, "windup": -0.05}.get(pose, 0.10)
    w = lambda t: (0.09 + 0.115 * t) * (1 if t < 0.72 else max(0.05, 1 - ((t - 0.72) / 0.28) ** 2) ** 0.5)
    if who == "knight":
        # a short cape instead of tails
        cloth("cape", [(0, 0.24, 0.02), (0, 0.42, -0.20), (0, 0.50, -0.50), (0, 0.62 + lift * 0.3, -0.84)], lambda t: 0.30 + 0.28 * t, s, g, thick=0.02, curl=-0.18, fold=0.03)
        return g
    cloth("tail-1", [(-0.20, 0.20, 0.0), (-0.48, 0.36, -0.10 + lift * 0.2), (-0.80, 0.40, -0.08 + lift * 0.6), (-1.14, 0.42, -0.22 + lift)], w, s, g, thick=0.022, fold=0.035, across=(0.15, 0.35, 1))
    cloth("tail-2", [(-0.16, 0.24, -0.03), (-0.36, 0.42, -0.24 + lift * 0.1), (-0.60, 0.48, -0.40 + lift * 0.4), (-0.90, 0.50, -0.62 + lift * 0.7)], w, s, g, thick=0.022, fold=0.035, across=(0.4, 0.35, 0.9))
    return g


def build(who="tock", pose="hero", yaw=20):
    """Everything but the face. Returns the groups a picture is taken in: far and near are the hands with what they hold."""
    c = dict(COSTUMES[who], who=who)
    p = POSES[pose]
    root = group(f"{who}", None, turn=(0, 0, yaw))
    parts = dict(root=root)
    # it leans from the hips and rises as one piece
    upper = group("upper", root, (0, 0, 0.42 + p["up"]), p["lean"])
    up = group("upper-in", upper, (0, 0, -0.42))
    body(c, up)
    scarf(c, up, pose)
    hx, hy, hz = p["head_at"]
    parts["head"] = head(c, up, (hx, hy - 0.02, 1.80 + hz), p["head"])
    # the hands float beside it, so they are placed from the root
    hand = mitten(c, root, *p["far"], 1)
    w, turn = p["near"]
    if who == "engineer":
        w = (w[0] + 0.20, w[1] - 0.16, w[2] - 0.04)  # clear of the collar: a wrench is long
    nhand = mitten(c, root, w, turn, -1, grip=True)
    held = None
    if who == "tock":
        if pose == "hero":
            slip(c, hand, (-0.02, -0.10, 0.30), (0, 4, -14), 1.05)
        # in the fist, wherever the fist is
        held = seal(c, nhand, (0, 0, 0.0), (0, 0, 0), 1.0)
    elif who == "conductor":
        held = lantern(c, nhand, (0, 0, -0.16), (-4, 8, 0))
    elif who == "engineer":
        held = wrench(c, nhand, (0, 0, 0.18), (0, 14, 0))
    elif who == "knight":
        held = shield(c, root, (w[0] - 0.02, w[1] - 0.20, w[2] + 0.06), (0, 0, 6))
    parts["far"] = [hand]
    parts["near"] = [nhand] + ([held] if held else [])
    parts["costume"] = c
    return parts


def build_mark(who="tock", yaw=12):
    """The head alone, for small sizes: a short stem, so the face gets the room."""
    c = dict(COSTUMES[who], who=who, short=True)
    root = group(who, None, turn=(0, 0, yaw))
    h = head(c, root, (0, 0, 1.26), (3, 0, 0))
    return dict(root=root, head=h, far=[], near=[], costume=c)
