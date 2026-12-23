"""The guild's robots, one body in four costumes. build(who, pose, face) puts one
in the scene. Every shape is written here; there is no .blend file to keep."""

import math

from shapes import Front, blob, cloth, group, hoop, lathe, mat, oval, patch, smooth_path, soft_disc, star, stroke, tube

FACES = ["idle", "happy", "delighted", "proud", "focused", "sleepy", "worried", "wink"]
# only in the 3D models: open eyes and an open mouth, to swap with idle while he speaks
MODEL_FACES = [*FACES, "talk"]

HEAD = (0.80, 0.70, 0.64)
HEAD_SQ, HEAD_SZ = 2.7, 2.5
FRONT = Front(HEAD, HEAD_SQ, HEAD_SZ)
VISOR = oval(0, -0.02, 0.625, 0.43, square=3.0, n=120)
VISOR_LIFT, VISOR_DOME = 0.012, 0.045


class VisorFront(Front):
    """Marks sit on the visor's own bulge, not the head's."""

    def y(self, x, z):
        k = min(1.0, (abs(x / 0.625) ** 3 + abs((z + 0.02) / 0.43) ** 3) ** (1 / 3))
        return super().y(x, z) - VISOR_LIFT - VISOR_DOME * max(0, 1 - k**2.2) ** 0.5


GLASS = VisorFront(HEAD, HEAD_SQ, HEAD_SZ)

COSTUMES = {
    "tock": dict(shell="#F3EFFF", suit="#4B3BC4", scarf="#FF3D9E", face="#FFB8E0", glow="#FF4DAE", lift="#6FE3FF", metal="#F0B54A"),
    "conductor": dict(shell="#F3EFFF", suit="#2E57C9", scarf="#F0B54A", face="#FFE2A0", glow="#FFB63D", lift="#FFC861", metal="#F0B54A"),
    "engineer": dict(shell="#FFF3E2", suit="#F28A2E", scarf="#3FC9C0", face="#A9F6EE", glow="#35D6C8", lift="#6FE3FF", metal="#C9CFDC"),
    "knight": dict(shell="#D5DBEE", suit="#A62A5C", scarf="#C2264F", face="#FFD9A0", glow="#FF9C3D", lift="#FF7DB9", metal="#F0B54A"),
}


def add_face(face, c, parent, size=1.0):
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

    ex, ez = 0.255, 0.03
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
    who = c["who"]
    h = group("head", parent, at, turn)
    shell = mat(f"shell-{who}", c["shell"], rough=0.32, coat=0.5, sss=0.06)
    metal = mat(f"metal-{who}", c["metal"], rough=0.26, metal=0.85, coat=0.2)
    glow = mat(f"glow-{who}", c["glow"], coat=0, glow=2.2)
    glass = mat("glass", "#0D0826", rough=0.07, coat=1.0)
    blob("skull", HEAD, shell, h, square=HEAD_SQ, square_z=HEAD_SZ, seg=128, rings=72)
    patch("visor", FRONT, VISOR, glass, h, lift=VISOR_LIFT, dome=VISOR_DOME, rings=24)
    rim = [FRONT.at(x, z, 0.006) for x, z in oval(0, -0.02, 0.645, 0.45, 3.0, n=120)]
    tube("visor-rim", rim, 0.026, mat(f"rim-{who}", c["suit"], rough=0.35, coat=0.6), h, closed=True, seg=16, up=(0, 1, 0))
    # two strokes of light on the glass, the way a cartoon draws it
    shine = mat("shine", "#CFC6FF", rough=0.5, coat=0, glow=0.55)
    stroke("shine", GLASS, [(-0.53, 0.02), (-0.525, 0.16), (-0.47, 0.26), (-0.37, 0.305)], 0.017, shine, h, lift=0.0)
    stroke("shine", GLASS, [(-0.27, 0.325), (-0.23, 0.33)], 0.017, shine, h, lift=0.0)
    # the ears of the thing: two round dials, clock wheels on their sides
    for s in (-1, 1):
        lathe("dial", soft_disc(0.21, 0.13, 0.4), metal, h, at=(s * 0.80, 0.03, -0.02), turn=(0, 90 * s, 0))
        lathe("dial-in", soft_disc(0.125, 0.06, 0.4), mat(f"suit-{who}", c["suit"], rough=0.42, coat=0.4, sss=0.05), h, at=(s * 0.865, 0.03, -0.02), turn=(0, 90 * s, 0))
    if who == "tock":
        # a clock hand standing up from the crown, with a light on it
        lathe("stem-base", soft_disc(0.105, 0.09, 0.45), metal, h, at=(0, 0.02, 0.645))
        k = 0.45 if c.get("short") else 1
        tube("stem", smooth_path([(0, 0.02, 0.64), (0.012 * k, 0.02, 0.64 + 0.14 * k), (0.05 * k, 0.02, 0.64 + 0.26 * k)]), 0.026, metal, h)
        blob("bulb", (0.092, 0.092, 0.092) if k == 1 else (0.12, 0.12, 0.12), glow, h, at=(0.066 * k, 0.02, 0.64 + 0.335 * k + (0.04 if k < 1 else 0)))
    if who == "conductor":
        cap = mat("cap", "#2446AE", rough=0.5, coat=0.15, sss=0.04)
        g = group("cap", h, (0, 0.03, 0.55), (-6, 5, 0))
        blob("crown", (0.60, 0.56, 0.17), cap, g, at=(0, 0, 0.20), square=2.4, square_z=2.6)
        lathe("band", [(0.0, -0.02), (0.50, -0.02), (0.525, 0.0), (0.525, 0.13), (0.50, 0.15), (0, 0.15)], metal, g)
        n, pts = 40, []
        brim = mat("brim", "#141B45", rough=0.15, coat=1.0)
        blob("brim", (0.44, 0.25, 0.035), brim, g, at=(0, -0.45, -0.02), turn=(14, 0, 0), square=2.3)
        lathe("cap-badge", soft_disc(0.10, 0.06, 0.45), glow, g, at=(0, -0.565, 0.19), turn=(80, 0, 0))
    if who == "engineer":
        strap = mat("strap", "#5A4038", rough=0.6, coat=0.1)
        ring = [(0.79 * math.cos(a), 0.71 * math.sin(a), 0) for a in [2 * math.pi * i / 96 for i in range(96)]]
        g = group("goggles", h, (0, 0, 0.40), (-6, 0, 0))
        f = Front((0.735, 0.64, 9), 2.7, 9)
        n = 96
        pts = []
        for i in range(n):
            t = 2 * math.pi * i / n
            e = 2 / 2.7
            pts.append((0.735 * math.copysign(abs(math.cos(t)) ** e, math.cos(t)), 0.65 * math.copysign(abs(math.sin(t)) ** e, math.sin(t)), 0))
        tube("goggle-strap", pts, 0.045, strap, g, closed=True, flat=1.6)
        lens = mat("lens", "#35D6C8", rough=0.08, coat=1.0, glow=0.25)
        for s in (-1, 1):
            lathe("goggle", [(0.13, 0), (0.19, 0.0), (0.205, 0.03), (0.205, 0.10), (0.185, 0.13), (0.15, 0.13), (0.14, 0.11)], metal, g, at=(s * 0.225, -0.625, 0.08), turn=(72, 0, s * 8))
            blob("lens", (0.15, 0.15, 0.045), lens, g, at=(s * 0.23, -0.72, 0.115), turn=(72, 0, s * 8))
    if who == "knight":
        plate = mat("plate", "#8E9AC4", rough=0.24, metal=0.8, coat=0.4)
        g = group("helm", h)
        # a raised brow ridge over the visor, and a plume
        ridge = [FRONT.at(x, z, 0.02) for x, z in oval(0, -0.02, 0.70, 0.505, 3.0, n=120)][4:57]
        tube("brow", ridge, lambda t: 0.03 + 0.035 * math.sin(math.pi * t), plate, g, seg=16, up=(0, 1, 0))
        lathe("plume-cup", soft_disc(0.10, 0.12, 0.45), metal, g, at=(0, 0.02, 0.66))
        red = mat("plume", "#FF4D7E", rough=0.6, coat=0.05, sss=0.1)
        tube("plume", smooth_path([(0, 0.02, 0.68), (-0.02, 0.06, 0.88), (-0.14, 0.20, 1.02), (-0.34, 0.34, 1.0), (-0.50, 0.42, 0.84)]), lambda t: 0.045 + 0.12 * math.sin(math.pi * t) ** 0.8, red, g)
        tube("plume-2", smooth_path([(0.02, 0.0, 0.68), (0.04, 0.02, 0.82), (-0.01, 0.10, 0.94), (-0.12, 0.16, 0.95)]), lambda t: 0.04 + 0.075 * math.sin(math.pi * t) ** 0.8, mat("plume-2", "#FFB04D", rough=0.6, coat=0.05, sss=0.1), g)
    return h


def mitten(c, parent, at, turn, thumb=1):
    # named for his own side: "hand-right" is on the viewer's left
    g = group("hand-right" if thumb > 0 else "hand-left", parent, at, turn)
    m = mat(f"glove-{c['who']}", c["shell"], rough=0.4, coat=0.35, sss=0.06)
    blob("palm", (0.15, 0.125, 0.155), m, g, square=2.3)
    blob("thumb", (0.055, 0.055, 0.09), m, g, at=(thumb * 0.14, -0.03, 0.02), turn=(0, thumb * 35, 0))
    lathe("cuff", soft_disc(0.125, 0.075, 0.5), mat(f"metal-{c['who']}", c["metal"]), g, at=(0, 0, -0.135))
    lathe("cuff-light", soft_disc(0.085, 0.05, 0.5), mat(f"lift-{c['who']}", c["lift"], coat=0, glow=2.4), g, at=(0, 0, -0.175))
    return g


def seal(c, parent, at, turn, s=1.0):
    """The guild's seal: a fat rubber stamp. Local origin at the grip, face down (-z)."""
    g = group("seal", parent, at, turn)
    g.scale = (s, s, s)
    lac = mat("lacquer", "#C22B62", rough=0.2, coat=1.0)
    metal = mat("metal-tock", "#F0B54A")
    lathe("handle", [(0.0, 0.30), (0.07, 0.295), (0.125, 0.25), (0.14, 0.19), (0.12, 0.125), (0.065, 0.07), (0.055, 0.0), (0.065, -0.08), (0.10, -0.13), (0.0, -0.13)], lac, g)
    lathe("ferrule", soft_disc(0.19, 0.09, 0.5), metal, g, at=(0, 0, -0.16))
    blob("block", (0.27, 0.27, 0.115), mat("seal-block", "#3A2C9E", rough=0.35, coat=0.5), g, at=(0, 0, -0.29), square=4, square_z=3.4)
    blob("seal-face", (0.255, 0.255, 0.05), mat("seal-glow", "#FF4DAE", coat=0, glow=2.6), g, at=(0, 0, -0.40), square=4, square_z=3)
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
    "hero": dict(lean=(0, 0, 0), head=(4, -5, 6), head_at=(0, 0, 0), up=0,
                 far=((-0.90, -0.26, 1.02), (8, -12, 0)), near=((0.74, -0.26, 0.60), (70, 10, 0))),
    "wave": dict(lean=(0, 3, 0), head=(2, 9, 4), head_at=(0.02, 0, 0), up=0,
                 far=((-1.06, -0.10, 1.32), (0, -16, 0)), near=((0.74, -0.26, 0.60), (70, 10, 0))),
    "windup": dict(lean=(-9, -7, 0), head=(-4, -9, 8), head_at=(-0.02, 0.04, 0.02), up=0.10,
                   far=((-0.90, -0.14, 0.72), (50, -40, 0)), near=((0.98, -0.12, 1.42), (0, 20, 0))),
    "stamp": dict(lean=(15, 11, 0), head=(12, 12, 4), head_at=(0.06, -0.10, -0.07), up=-0.02,
                  far=((-1.00, 0.10, 1.20), (0, -40, 0)), near=((0.98, -0.42, 0.42), (0, 0, 0))),
    "cheer": dict(lean=(-4, 0, 0), head=(-9, 4, 4), head_at=(0, 0, 0.03), up=0.12,
                  far=((-0.98, -0.10, 1.42), (0, -20, 0)), near=((1.10, -0.06, 1.42), (0, 20, 0))),
}


def lift(c, parent):
    """What holds it up: a brass collar under the body and a light below it."""
    who = c["who"]
    metal = mat(f"metal-{who}", c["metal"])
    g = group("lift", parent, (0, 0, 0.20))
    lathe("lift-ring", soft_disc(0.205, 0.10, 0.5), metal, g, at=(0, 0, 0.03))
    lathe("lift-light", [(0.0, 0.0), (0.15, 0.0), (0.155, -0.03), (0.125, -0.09), (0.06, -0.135), (0.0, -0.145)], mat(f"lift-{who}", c["lift"], coat=0, glow=2.4), g)
    return g


def body(c, parent):
    who = c["who"]
    suit = mat(f"suit-{who}", c["suit"], rough=0.42, coat=0.4, sss=0.05)
    metal = mat(f"metal-{who}", c["metal"], rough=0.26, metal=0.85, coat=0.2)
    glow = mat(f"glow-{who}", c["glow"], coat=0, glow=2.2)
    size, drop = (0.45, 0.385, 0.37), (1.42, 0.42)
    f = Front(size, 2.3, 2.4, 0.10, drop)
    b = group("torso", parent, (0, 0, 0.74))
    blob("bean", size, suit, b, square=2.3, square_z=2.4, taper=0.10, drop=drop)
    if who == "conductor":
        patch("shirt", f, oval(0, 0.0, 0.17, 0.33, 3), mat("shirt", "#F3EFFF"), b, lift=0.0, dome=0.03)
        for z in (0.06, -0.10):
            for s in (-1, 1):
                p = f.at(s * 0.215, z, 0.02)
                blob("button", (0.04, 0.03, 0.04), metal, b, at=p)
        p = f.at(0, -0.02, 0.05)
        lathe("watch", soft_disc(0.115, 0.05, 0.5), metal, b, at=p, turn=(88, 0, 0))
        lathe("watch-face", soft_disc(0.08, 0.05, 0.5), glow, b, at=(p.x, p.y - 0.012, p.z), turn=(88, 0, 0))
    elif who == "engineer":
        patch("bib", f, oval(0, -0.05, 0.27, 0.25, 4), mat("bib", "#FFF3E2"), b, lift=0.0, dome=0.03)
        p = f.at(0, -0.04, 0.05)
        lathe("gauge", soft_disc(0.10, 0.05, 0.5), metal, b, at=p, turn=(88, 0, 0))
        lathe("gauge-face", soft_disc(0.07, 0.05, 0.5), glow, b, at=(p.x, p.y - 0.012, p.z), turn=(88, 0, 0))
        hoop("belt", 0.425, 0.375, 0.045, mat("strap", "#5A4038", rough=0.6, coat=0.1), b, at=(0, 0, -0.25), flat=1.5)
    elif who == "knight":
        plate = mat("plate", "#8E9AC4", rough=0.24, metal=0.8, coat=0.4)
        patch("breast", f, oval(0, 0.02, 0.31, 0.29, 2.6), plate, b, lift=0.0, dome=0.05)
        patch("breast-star", f, star(0, 0.0, 0.13, 0.36), glow, b, lift=0.045, dome=0.02)
        hoop("belt", 0.425, 0.375, 0.04, metal, b, at=(0, 0, -0.27), flat=1.4)
        for s in (-1, 1):
            blob("pauldron", (0.21, 0.21, 0.155), plate, b, at=(s * 0.42, 0, 0.24), turn=(0, s * 28, 0), square=2.2)
            hoop("pauldron-rim", 0.195, 0.195, 0.022, metal, b, at=(s * 0.45, 0, 0.195), turn=(0, s * 28, 0))
    else:
        # the courier's strap and bag, and the guild's light on the chest
        strap = mat("strap-tock", "#F0B54A", rough=0.45, coat=0.3)
        pts = [f.at(x, z, 0.012) for x, z in ((-0.30, 0.27), (-0.18, 0.15), (0.0, -0.02), (0.18, -0.17), (0.32, -0.27))]
        tube("strap", smooth_path(pts), 0.036, strap, b, up=(0, 1, 0))
        bag = group("bag", b, (0.45, 0.05, -0.27), (0, -8, 62))
        leather = mat("leather", "#8B4A34", rough=0.5, coat=0.25, sss=0.04)
        blob("bag-body", (0.20, 0.115, 0.165), leather, bag, square=4, square_z=3.6)
        blob("bag-flap", (0.21, 0.125, 0.10), mat("leather-2", "#A85C3F", rough=0.5, coat=0.25), bag, at=(0, -0.012, 0.075), square=4, square_z=3.2)
        blob("bag-clasp", (0.04, 0.03, 0.045), metal, bag, at=(0, -0.13, 0.0), square=3)
        p = f.at(0.155, 0.10, 0.02)
        lathe("chest-ring", soft_disc(0.085, 0.045, 0.5), metal, b, at=p, turn=(80, 0, 16))
        lathe("chest-light", soft_disc(0.056, 0.05, 0.5), glow, b, at=(p.x, p.y - 0.012, p.z), turn=(80, 0, 16))
    return b


def scarf(c, parent, pose):
    who = c["who"]
    s = mat(f"scarf-{who}", c["scarf"], rough=0.62, coat=0.05, sss=0.12)
    g = group("scarf", parent, (0, 0, 1.06))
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
    lift(c, up)
    body(c, up)
    scarf(c, up, pose)
    hx, hy, hz = p["head_at"]
    parts["head"] = head(c, up, (hx, hy - 0.02, 1.70 + hz), p["head"])
    # the hands float beside it, so they are placed from the root
    hand = mitten(c, root, *p["far"], 1)
    w, turn = p["near"]
    nhand = mitten(c, root, w, turn, -1)
    held = None
    if who == "tock":
        if pose == "hero":
            slip(c, hand, (-0.02, -0.10, 0.30), (0, 4, -14), 1.05)
        if pose in ("hero", "wave"):
            held = seal(c, root, (w[0] + 0.01, w[1] - 0.08, w[2] - 0.02), (4, -8, 0), 0.92)
        elif pose == "windup":
            seal(c, nhand, (0.0, -0.02, 0.10), (0, 14, 0), 1.0)
        elif pose == "stamp":
            held = seal(c, root, (w[0], w[1] - 0.05, w[2] + 0.0), (0, 0, 0), 1.05)
        elif pose == "cheer":
            seal(c, nhand, (0.0, -0.03, 0.17), (0, 6, 0), 0.95)
    elif who == "conductor":
        held = lantern(c, root, (w[0], w[1] - 0.10, w[2] - 0.05), (0, 0, 0))
    elif who == "engineer":
        held = wrench(c, root, (w[0] + 0.02, w[1] - 0.10, w[2] + 0.08), (0, 18, 0))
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
