"""Tock, with Tycho in him: the guild courier's glass dome, LED face, poncho, seal and boots, inside a hollow ring that
the day's five worlds travel along. Options: mood; lit = worlds done; phase = how far round they are (0 to 1);
legs = 0 standing, 1 folded into the ball; sway = the cloth (0 to 1); wide = how open the eyes are; hands = slip keeps
the slip up in every mood; face = led|lens; ears = 1 brings the old neon ears back;
far = slip|open and near = hold|up|down are the two hands;
part = all|body, or one layer (see the end of build); alone = 1 is the head by itself, for icons. anim.py makes the moving loop."""
from kit import *
import tock_skin
CAM = dict(target=(0, 0, 1.52), dist=16.4, up=5)
SKY = dict(warm='#FFEFC4', cool='#6A4BE0', dark='#0B0722')
DOME, SZ, BASE = (.86, .80, 1.16), 2.5, -.46
PINK, CYAN, VIOLET = '#FF3DA8', '#58DCFF', '#9A7BFF'

def neon(c, k=None):
    k = k or (.95 if c == PINK else 1.3); return mat('neon%s%s' % (c, k), c, rough=.4, coat=0, glow=k)

# ── the LED face: every mark is a stack of little lamps ──
def rrect(w, h, sq=3.2): return lambda x, z: abs(x / w) ** sq + abs(z / h) ** sq < 1
def arch(w, h, t, up=1):
    def f(x, z):
        r = math.hypot(x / w, (z * up + h * .45) / h); return 1 - t < r < 1 and z * up > -h * .45
    return f
def starry(r): return lambda x, z: (abs(x) / r) ** .55 + (abs(z) / (r * 1.15)) ** .55 < 1
def lamps(front, cx, cz, inside, w, h, m, parent, pitch=.030, gap=.72, lift=0):
    n = int(2 * h / pitch)
    for i in range(n + 1):
        z = -h + i * pitch; xs = [x for x in np.linspace(-w, w, 81) if inside(x, z)]
        if not xs: continue
        runs, a = [], xs[0]
        for p, q in zip(xs, xs[1:] + [99]):
            if q - p > 2 * w / 80 * 1.5: runs.append((a, p)); a = q
        for a, b in runs:
            if b - a < .012: a, b = a - .008, b + .008
            tube('led', [front.at(cx + a + (b - a) * k / 6, cz + z, lift) for k in range(7)], pitch * gap / 2, m, parent, seg=6, up=(0, 1, 0))
def led_face(h, mood, wide=1.0):
    before = set(bpy.data.objects); draw_face(h, mood, wide)
    for x in set(bpy.data.objects) - before: x['face'] = 1
def draw_face(h, mood, wide):
    f = Front((.75, .66, 1.02), 2.2, 2.4); m = neon('#FF9AD2', 1.75); hot = neon('#FFE3F3', 2.2); z0 = .10
    for sx in (-1, 1):
        s = {'calm': (rrect(.125, .195), .125, .195), 'focus': (lambda x, z, sx=sx: rrect(.135, .16)(x, z) and z < .045, .135, .16), 'happy': (arch(.175, .20, .42), .175, .20),
             'delighted': (starry(.21), .21, .24), 'asleep': (arch(.165, .13, .50, -1), .165, .13), 'proud': (arch(.17, .15, .44, -1), .17, .15), 'worry': (rrect(.105, .135), .105, .135), 'wink': (rrect(.125, .195), .125, .195) if sx < 0 else (arch(.16, .15, .45, -1), .16, .15)}[mood]
        if wide < 1: s = ((lambda x, z, q=s[0]: q(x, z / wide)), s[1], s[2] * wide)
        was = set(bpy.data.objects); lamps(f, sx * .30, z0, *s, m, h)
        if wide > .4 and (mood in ('calm', 'worry') or (mood == 'wink' and sx < 0)): blob('catch', (.036, .012, .050), hot, h, f.at(sx * .30 - .045, z0 + s[2] * .45, .02), square=3)
        for x in set(bpy.data.objects) - was: x['eyes'] = 1
        if mood in ('calm', 'happy', 'delighted', 'wink', 'proud'):
            for k in range(3): stroke('blush', f, [(sx * .50 - .035 + k * .045 - .012, -.165), (sx * .50 - .035 + k * .045 + .012, -.105)], .009, neon(PINK), h)
        if mood == 'worry': stroke('brow', f, [(sx * .20, z0 + .27), (sx * .38, z0 + .20)], .015, m, h)
    if mood in ('delighted', 'happy', 'proud') and mood != 'proud': lamps(f, 0, -.17, lambda x, z: z < .045 and (x / .10) ** 2 + ((z - .045) / .13) ** 2 < 1, .10, .10, m, h, pitch=.026)
    elif mood == 'worry': stroke('m', f, [(-.09, -.17), (-.045, -.14), (0, -.17), (.045, -.14), (.09, -.17)], .015, m, h)
    elif mood == 'asleep': stroke('m', f, [(-.03, -.16), (.03, -.16)], .017, m, h)
    elif mood == 'proud': stroke('m', f, [(-.10, -.115), (-.055, -.16), (0, -.175), (.055, -.16), (.10, -.115)], .018, m, h)
    elif mood == 'focus': stroke('m', f, [(-.06, -.16), (.06, -.15)], .015, m, h)
    else: stroke('m', f, [(-.10, -.115), (-.085, -.155), (-.045, -.165), (0, -.12), (.045, -.165), (.085, -.155), (.10, -.115)], .017, m, h)
def lens_face(h, mood, brass, enamel, o):
    U, L, T, look = {'calm': (58, 70, 0, (0, -3)), 'happy': (66, 34, -6, (0, 3)), 'delighted': (80, 62, 0, (0, 6)), 'focus': (16, 44, 16, (0, -8)), 'asleep': (-22, 42, 0, (0, 0)), 'worry': (44, 60, -22, (0, 10))}.get(mood, (58, 70, 0, (0, -3)))
    for sx in (-1, 1):
        g = group('scope', h, (sx * .325, -.40, .07), (0, 0, sx * 11))
        lathe('barrel', [(.255, 0), (.315, .0), (.325, .10), (.345, .12), (.345, .17), (.30, .18), (.275, .16), (.255, 0)], brass, g, (0, .16, 0), (90, 0, 0)); lathe('b2', [(.29, 0), (.22, -.18), (.12, -.30)], enamel, g, (0, .16, 0), (90, 0, 0))
        hoop('glow', .335, .335, .013, neon(PINK), g, (0, -.015, 0), (90, 0, 0))
        eye(g, (0, .02, 0), .265, '#FF5FB6', '#7A35FF', white='#F1EAFF', look=(-sx * 9 + look[0] + float(o.get('lx', 0)), look[1] + float(o.get('ly', 0))), pupil=21, size=52, glow=.8)
        lid('lid', .27, enamel, g, U, sx * T, thick=.03).location = (0, .02, 0); lid('lid2', .27, enamel, g, L, 0, lower=True, thick=.03).location = (0, .02, 0)
    f = Front((.75, .66, 1.02), 2.2, 2.4); stroke('m', f, [(-.09, -.245), (-.07, -.28), (-.035, -.285), (0, -.25), (.035, -.285), (.07, -.28), (.09, -.245)], .015, neon('#FF9AD2', 1.75), h)

# ── the orbit ──
ORBIT, RAD, TILT = Vector((0, 0, 1.62)), 1.58, (36, -13, 0)
COLS = ['#FF3D98', '#38C8F8', '#FFA51E', '#8A66FF', '#35CF8C']; MIX = ['#FFC0DC', '#E6FAFF', '#FFE79A', '#DCCBFF', '#D8FFE9']; SIZE = [.165, .125, .185, .14, .155]
def on_ring(a, r=1.0): return ORBIT + Euler([R(v) for v in TILT]).to_matrix() @ Vector((RAD * r * math.cos(a), RAD * r * math.sin(a), 0))
def orbit(k, phase):
    """Where world k is, `phase` turns into its trip, and how much bigger it looks for being near."""
    a = 2 * math.pi * (phase + k / 5 + .06); p = on_ring(a); return p, 1 - .20 * math.sin(a)
def orbit_ring(root, part, brass, enamel):
    n = 240; rng_ = {'all': (0, 360), 'back': (0, 180), 'front': (180, 360)}[part]; A = [R(rng_[0] + (rng_[1] - rng_[0]) * i / n) for i in range(n + (part != 'all'))]; shut = part == 'all'
    for r, w, m in ((.972, .017, brass), (1.028, .017, brass), (1.0, .010, neon(CYAN, 1.5))): tube('orb', [on_ring(a, r) for a in A], w, m, root, closed=shut, seg=10)
    for i in range(60):
        a = R(i * 6 + 3)
        if rng_[0] <= i * 6 + 3 < rng_[1]: tube('tie', [on_ring(a, .972), on_ring(a, 1.028)], .008, brass, root, seg=6)
def world(root, k, p, on, brass, f=1.0, spin=0):
    r = SIZE[k] * f; c = COLS[k]; g = group('world', root, p, (12, -14, 0))
    ball = sphere('world', r, stuff('w' + c + str(on), c if on else '#4A4190', MIX[k] if on else '#2F2479', rough=.35, coat=.4, scale=5, stretch=(1, 1, 1) if k % 2 else (1, 1, 3.5), glow=.30 if on else 0, contrast=(.40, .80)), g); ball.rotation_euler = (0, 0, spin)
    if k == 2: hoop('sat', r * 1.65, r * 1.65, .020 * f, neon(c, 1.3) if on else brass, g, (0, 0, 0), (22, 0, 0), flat=.4)
    elif k == 4: hoop('sat', r * 1.35, r * 1.35, .012 * f, brass, g, (0, 0, 0), (62, 20, 0))
    return g

def build(o):
    mood = o.get('mood', 'calm'); lit = int(o.get('lit', 3))
    brass = stuff('brass', '#F2C262', '#C98F3C', rough=.24, rough2=.42, metal=1, scale=3, bump=.05, bscale=30); enamel = stuff('enamel', '#2F2479', '#1C1552', rough=.32, coat=.5, scale=2.5)
    shell = stuff('shell', '#F1ECFF', '#CFC6F0', rough=.42, coat=.25, scale=2.2, contrast=(.4, .8)); suit = stuff('suit', '#241B55', '#1A1340', rough=.7, scale=6, bump=.2); sole = neon(CYAN, 1.5)
    root = group('root', turn=(0, 4, 0)); part = o.get('part', 'all'); fold = float(o.get('legs', 0)); sway = 2 * math.pi * float(o.get('sway', 0))    # legs: 0 out, 1 folded into the ball
    # ── the sky: one of Tycho's hollow rings, all the way round Tock, and five worlds that travel along it ──
    if part in ('all', 'back', 'front'): orbit_ring(root, part, brass, enamel)
    if part in ('back', 'front'): return
    if part == 'all':
        for k in range(5): p, f = orbit(k, float(o.get('phase', 0))); world(root, k, p, k < lit, brass, f)
    # ── head ──
    h = group('head', root, (0, -.02, 1.98), (4, 7, -4))
    dome('glass', DOME, SZ, glass(rim='#B79BFF', rimk=.6), h, at=(0, 0, BASE))
    dome('night', [v * .955 for v in DOME], SZ, stuff('night', '#0E0830', '#3B1A78', rough=.9, scale=1.5, glow=.16, contrast=(.42, .72)), h, at=(0, 0, BASE), keep=lambda x, y, z: y > -.02)
    lathe('floor', [(0, .02), (.80, .02), (.82, 0)], stuff('floor', '#1B1048', rough=.6), h, at=(0, 0, BASE))
    rng = random.Random(7); st = mat('star', '#DCD2FF', glow=2.6)
    for _ in range(70):
        a, b = rng.uniform(-75, 75), rng.uniform(-5, 78); v = Euler((R(b), 0, R(a))).to_matrix() @ Vector((0, 1, 0)); k = (abs(v.x / .78) ** 2.2 + abs(v.y / .72) ** 2.2 + abs(v.z / 1.06) ** 2.5) ** (-1 / 2.3)
        sphere('st', rng.choice([.005, .007, .011]), st, h, v * k + Vector((0, 0, BASE + .12)), seg=8, rings=6)
    (led_face(h, mood, float(o.get('wide', 1))) if o.get('face', 'led') == 'led' else lens_face(h, mood, brass, enamel, o))
    lathe('collar', [(.72, .06), (.85, .06), (.90, .03), (.915, -.03), (.90, -.11), (.84, -.15), (.60, -.16)], brass, h, at=(0, 0, BASE)); hoop('lip', .855, .80, .017, neon(PINK), h, (0, 0, BASE + .075))
    lathe('cup', [(.82, -.14), (.72, -.20), (.50, -.24), (0, -.24)], enamel, h, at=(0, 0, BASE))
    for i in range(18):
        a = 2 * math.pi * (i + .5) / 18; blob('rivet', (.024,) * 3, brass, h, at=(.905 * math.cos(a), .905 * math.sin(a), BASE - .05), seg=14, rings=8)
    blob('clasp', (.13, .05, .085), enamel, h, (.16, -.905, BASE - .045), (0, 0, 10), square=4); blob('claspl', (.075, .03, .026), neon(PINK), h, (.163, -.935, BASE - .045), (0, 0, 10), square=5)
    # comms: a hub on one side, a mic on a boom
    for sx in (-1, 1): g = group('hub', h, (sx * .845, .02, -.02), (0, sx * 90, 0)); lathe('hb', [(.17, -.03), (.17, .04), (.13, .08), (.07, .085), (.07, .06), (0, .06)], brass, g); lathe('hl', soft_disc(.062, .04), neon(PINK if sx > 0 else CYAN), g, (0, 0, .07))
    tube('boom', smooth_path([(.90, -.05, -.05), (.93, -.34, -.22), (.76, -.66, -.31), (.52, -.80, -.31)], 24), .024, brass, h, seg=12); blob('mic', (.075, .05, .05), enamel, h, (.50, -.81, -.31), (0, 0, 20)); sphere('micl', .026, neon(PINK), h, (.455, -.845, -.31))
    if o.get('ears') == '1':
        for sx in (-1, 1):
            e = group('ear', h, (sx * .53, .06, .47), (0, sx * 37, sx * 6)); up = mood in ('happy', 'delighted'); low = mood in ('asleep', 'worry'); e.rotation_euler.y += R(sx * (22 if low else -4 if up else 0))
            tip = (sx * .02, 0, .74 if sx > 0 else .68); fold = sx > 0 and not up
            def loop(P, k=1, r=.10):                                                          # a closed outline with rounded corners
                P = [Vector(p) for p in P]; c = sum(P, Vector()) / len(P); P = [c + (p - c) * k for p in P]; out = []; n = len(P)
                for i in range(n):
                    A, B, C = P[i - 1], P[i], P[(i + 1) % n]; u, v = (A - B).normalized() * r * k, (C - B).normalized() * r * k
                    out += [(B + u) * (1 - t) ** 2 + B * 2 * t * (1 - t) + (B + v) * t * t for t in (0, .2, .4, .6, .8, 1)]
                return [p.lerp(q, t / 6) for p, q in zip(out, out[1:] + out[:1]) for t in range(6)]
            whole = [(-.27, 0, .02), tip, (.27, 0, .02)]; cut = [(-.27, 0, .02), (-.10, 0, .43), (.125, 0, .43), (.27, 0, .02)]; P = cut if fold else whole
            tube('ear', loop(P, 1, .06 if fold else .10), .042, neon(PINK), e, closed=True, seg=14, up=(0, 1, 0)); tube('ear2', loop(P, .52, .06), .017, neon('#FF9AD2', 1.75), e, closed=True, seg=10, up=(0, 1, 0))
            if fold:                                                                           # the tip has flopped over
                F = [Vector(p) for p in ((-.12, -.03, .45), (.145, -.03, .45), (.27, -.15, .20))]; tube('flap', loop(F, 1, .05), .030, neon(PINK), e, closed=True, seg=12, up=(0, 1, 0)); mesh('flapf', F, [(0, 1, 2)], stuff('flapc', '#B0257A', '#7A1A66', rough=.5, glow=.35), e)
            for x in (-.27, .27): lathe('mount', [(.075, -.10), (.085, -.02), (.070, .035), (.045, .05)], brass, e, (x * .93, 0, -.01), (0, -x * 40, 0), seg=64)
            if sx < 0: hoop('clip', .075, .075, .022, brass, e, (-.17, 0, .28), (0, 68, 0), seg=10)
    if o.get('alone') == '1': return
    # ── body: a courier's poncho over a small chassis ──
    b = group('body', root, (0, .02, 1.27))
    lathe('chassis', [(0, .10), (.34, .10), (.42, .02), (.43, -.20), (.36, -.38), (.33, -.46)], shell, b); pass
    hoop('belt', .365, .365, .045, enamel, b, (0, 0, -.24), flat=1.5) if 0 else None; blob('buckle', (.075, .03, .06), brass, b, (.14, -.40, -.34), (0, 0, 18), square=5); blob('bk2', (.04, .03, .03), enamel, b, (.143, -.418, -.34), (0, 0, 18), square=5)
    blob('pouch', (.13, .09, .12), enamel, b, (.33, -.24, -.53), (0, 0, 52), square=4); blob('flap', (.14, .10, .045), stuff('flap', '#4335A0', '#33278A', rough=.6), b, (.335, -.245, -.455), (0, 0, 52), square=4); sphere('pin', .022, brass, b, (.40, -.335, -.50))
    hoop('hood', .47, .43, .125, stuff('cloth', '#2F2479', '#261D66', rough=.85, scale=14, bump=.3), b, (0, .05, .05), (-6, 0, 0), flat=.8)
    path = os.path.join(WORK, 'poncho-%d.png' % os.getpid()); tock_skin.draw(path); pm = picture('poncho', path, rough=.85, bump=.35); lining = stuff('lining', PINK, '#D1207F', rough=.7, scale=6, glow=.35)
    seg, rows, A0, A1 = 160, 34, R(34), R(281)                                                # slung over one shoulder: open at the front right
    def cape(a, t, inset=0):
        side = math.cos(a); front = -math.sin(a); left = max(0, -side)
        low = .50 + .26 * left + .05 * max(0, front) + .06 * max(0, -front) - .16 * max(0, side); fold = ((abs(math.sin(4.5 * a + .5)) - .55) * .150 + math.sin(15 * a + 1) * .018) * t ** 1.15
        r = .43 + .30 * t ** .7 * (1 + .25 * left) + fold - inset
        lift = .10 * left * t ** 3 + .045 * math.sin(9 * a + 1.0) * t ** 2 + .035 * t * t * math.sin(sway - 2.2 * a)
        return Vector((r * 1.06 * side - (.20 + .05 * math.sin(sway)) * t * t * left, r * .95 * math.sin(a), .11 - low * 1.10 * t - .05 * t * t + lift))
    for inset, m, n in ((0, pm, 'poncho'), (.024, lining, 'lining')):
        V, F, UV = [], [], []
        for i in range(rows + 1):
            for j in range(seg + 1): a = A0 + (A1 - A0) * j / seg; V.append(cape(a, i / rows, inset)); UV.append(((a / (2 * math.pi) - .25) % 1.0, 1 - i / rows))
        for i in range(rows):
            for j in range(seg): q = i * (seg + 1) + j; F.append((q, q + 1, q + seg + 2, q + seg + 1) if not inset else (q, q + seg + 1, q + seg + 2, q + 1))
        ob = mesh(n, V, F, m, b); uv = ob.data.uv_layers.new(name='uv')
        for l in ob.data.loops: uv.data[l.index].uv = UV[l.vertex_index]
    tube('hem', [cape(A0 + (A1 - A0) * j / 160, 1, .012) for j in range(161)], .021, shell, b, seg=10)
    for a in (A0, A1): tube('edge', [cape(a, t / 24, .012) for t in range(25)], .022, neon(PINK, 1.3), b, seg=10)
    # emblem: two linked rings, on the chest
    em = group('emblem', b, (.235, -.385, -.13), (80, 0, 31)); blob('pl', (.125, .085, .025), enamel, em, square=4); hoop('e1', .045, .045, .012, neon(CYAN), em, (-.032, 0, .022)); hoop('e2', .045, .045, .012, neon(PINK), em, (.032, 0, .026))
    # ── arms ──
    seen = set(bpy.data.objects)
    def glove(at, turn, grip):
        g = group('glove', b, at, turn); blob('palm', (.115, .085, .115), shell, g, square=2.8); lathe('cuff', [(.09, -.05), (.125, -.06), (.135, -.12), (.10, -.15)], shell, g); hoop('cl', .118, .118, .014, neon(PINK), g, (0, 0, -.09))
        if grip:
            for k in range(4): tube('f', smooth_path([(-.085 + k * .056, -.05, .05), (-.085 + k * .056, -.15, .03), (-.085 + k * .056, -.13, -.06), (-.085 + k * .056, -.06, -.07)], 12), .034, shell, g, seg=12)
        else:
            for k, (x, l) in enumerate(((-.085, .15), (-.03, .19), (.03, .18), (.085, .13))): tube('f', smooth_path([(x, 0, .07), (x * 1.25, -.02, .07 + l * .6), (x * 1.35, -.045, .07 + l)], 10), .035, shell, g, seg=12)
        tube('th', smooth_path([(.09, -.02, -.01), (.17, -.05, .04), (.18, -.07, .11)], 10), .036, shell, g, seg=12); return g
    def arm(s, e, w, glv):
        s, e, w = map(Vector, (s, e, w)); c = smooth_path([s, (s + e) / 2 + Vector((0, 0, -.02)), e], 14); tube('up', c, .062, suit, b, seg=16)
        for i in range(2, len(c) - 1, 2): d = (c[i + 1] - c[i - 1]).normalized(); hp = hoop('rib', .068, .068, .018, brass, b, c[i], seg=8); hp.rotation_mode = 'QUATERNION'; hp.rotation_quaternion = d.to_track_quat('Z', 'Y')
        sphere('elbow', .092, brass, b, e); tube('fore', [e, e + (w - e) * .5, w], lambda t: .072 + .030 * t, shell, b, seg=20); m = e + (w - e) * .45; d = (w - e).normalized(); hp = hoop('band', .092, .092, .018, enamel, b, m, seg=8); hp.rotation_mode = 'QUATERNION'; hp.rotation_quaternion = d.to_track_quat('Z', 'Y'); return glv
    up = mood in ('happy', 'delighted') and o.get('hands') != 'slip'
    if o.get('far', 'open' if up else 'slip') == 'open': up = True; arm((-.52, -.10, -.10), (-.92, -.16, -.02), (-1.10, -.26, .34), 0); gl = glove((-1.13, -.29, .47), (6, -12, 6), False)
    else: up = False; arm((-.50, -.06, -.10), (-.90, -.20, -.26), (-1.02, -.40, .06), 0); gl = glove((-1.04, -.44, .18), (10, -8, 8), True)
    paper = stuff('paper', '#F6EEFF', '#DCD0F4', rough=.75, scale=5)
    if not up:
        s = blob('slip', (.185, .012, .265), paper, gl, (-.01, -.03, .30), (-4, -8, 0), square=7)
        for j in range(3): blob('ln', (.120 - .045 * (j == 2), .006, .015), enamel, s, (-.045 * (j == 2), -.013, .045 - .075 * j), square=5)
        blob('sq', (.050, .008, .042), neon(PINK), s, (-.07, -.013, .155), square=5)
    far = set(bpy.data.objects) - seen; near = {x for x in far if x.name.split('.')[0] not in ('up', 'rib', 'elbow')}; seen = set(bpy.data.objects)
    elbow, wrist, fist = {'hold': ((.90, -.10, -.30), (1.02, -.30, -.52), (1.06, -.42, -.60)), 'up': ((.98, -.14, .06), (1.18, -.30, .50), (1.22, -.42, .62)), 'down': ((.94, -.26, -.42), (.92, -.52, -.58), (.94, -.66, -.66))}[o.get('near', 'hold')]
    arm((.46, -.04, -.06), elbow, wrist, 0)
    g2 = group('fist', b, fist, (4, -6, 14)); blob('palm', (.115, .10, .125), shell, g2, square=2.8)
    for k in range(4): tube('f', smooth_path([(-.10, -.02, .085 - k * .056), (-.070, -.100, .085 - k * .056), (.03, -.118, .085 - k * .056), (.095, -.085, .085 - k * .056)], 12), .032, shell, g2, seg=12)
    tube('th', smooth_path([(.10, -.03, .06), (.06, -.12, .12), (-.03, -.13, .12)], 10), .034, shell, g2, seg=12)
    sphere('should', .155, shell, b, (.50, -.05, -.05)); hoop('sl', .150, .150, .014, neon(PINK), b, (.525, -.055, -.10), (0, 52, 0))
    # the guild's seal, carried like a lantern
    sl = group('seal', b, tuple(Vector(fist) + Vector((-.01, -.08, -.04))), (0, -7 + 5 * math.sin(sway + .6), -10)); sphere('knob', .125, stuff('lac', '#7A2350', '#5B1A3C', rough=.18, coat=1), sl, (0, .07, .27)); lathe('hd', [(.045, .10), (.040, -.10), (.09, -.16), (.17, -.20), (.18, -.24)], brass, sl)
    blob('blk', (.235, .20, .125), enamel, sl, (0, 0, -.34), square=5); blob('rim', (.26, .225, .040), brass, sl, (0, 0, -.46), square=5); blob('face', (.225, .19, .035), neon(PINK, 1.9), sl, (0, 0, -.50), square=5)
    hoop('e1', .042, .042, .010, neon(CYAN), sl, (-.028, -.205, -.34), (90, 0, 0)); hoop('e2', .042, .042, .010, neon(PINK), sl, (.028, -.208, -.34), (90, 0, 0)); lamp((0, -.02, -.66), 9, (1, .25, .62), .12, sl)
    seal = set(bpy.data.objects) - seen; seen = set(bpy.data.objects)
    # ── legs that fold away: the boots swing up under a cup, and two shells close round them into one ball ──
    ez = lambda x: (lambda v: v * v * (3 - 2 * v))(max(0, min(1, x))); up_, shut = ez(fold / .62), ez((fold - .38) / .62); BC, BR = Vector((.03 * up_, -.03 * up_, -.50 - .30 * ez(fold / .8))), .43 + .05 * up_
    def lune(name, r, a0, a1, m, th=.022):                                                     # a slice of a hollow ball, hinged left to right
        V, F, n, q = [], [], 40, 24
        for rr in (r, r - th):
            for i in range(q + 1):
                a = R(a0 + (a1 - a0) * i / q)
                for j in range(n + 1): t = math.pi * j / n; V.append(BC + Vector((-rr * math.cos(t), -rr * math.sin(t) * math.cos(a), rr * math.sin(t) * math.sin(a))))
        w = n + 1; k0 = (q + 1) * w
        for i in range(q):
            for j in range(n): p = i * w + j; F += [(p, p + 1, p + w + 1, p + w), (k0 + p, k0 + p + w, k0 + p + w + 1, k0 + p + 1)]
        for j in range(n): F += [(j, k0 + j, k0 + j + 1, j + 1), (q * w + j, q * w + j + 1, k0 + q * w + j + 1, k0 + q * w + j)]
        return mesh(name, V, F, m, b)
    def rib_at(r, a, w, m): return tube('seam', [BC + Vector((-r * math.cos(t), -r * math.sin(t) * math.cos(R(a)), r * math.sin(t) * math.sin(R(a)))) for t in [math.pi * i / 40 for i in range(41)]], w, m, b, seg=10)
    lune('cup', BR, -4, 184, enamel); hoop('rim', BR, BR, .026, brass, b, BC + Vector((0, 0, -.03)))
    for sx in (-1, 1): lathe('hinge', [(.10, -.03), (.10, .03), (.06, .055), (0, .055)], brass, b, BC + Vector((sx * BR, 0, 0)), (0, sx * 90, 0)); lathe('hl', soft_disc(.040, .03), neon(CYAN), b, BC + Vector((sx * (BR + .05), 0, 0)), (0, sx * 90, 0))
    d = -52 * shut; e = 128 * shut; lune('front', BR - .022, 4 + d, 54 + d, shell); lune('back', BR - .048, 52 + e, 176 + e, shell)
    if shut > .05: rib_at(BR - .018, 4 + d, .022, neon(CYAN, 1.6)); rib_at(BR - .016, 27 + d, .008, enamel)
    if shut > .98: lamp(BC + Vector((0, 0, -BR - .16)), 7, (.35, .85, 1), .12, b)
    if fold < .97:
        for sx, knee, foot, tr in ((-1, (-.21, -.12, -.80), (-.24, -.12, -1.05), (6, -4, -14)), (1, (.24, -.18, -.78), (.36, .02, -1.00), (32, 10, 16))):
            knee, foot = Vector(knee).lerp(Vector((sx * .14, -.08, -.02)) + BC, up_), Vector(foot).lerp(Vector((sx * .13, .03, .02)) + BC, up_); tr = [v + (w - v) * up_ for v, w in zip(tr, (58, 0, 0))]; sz = 1 - .42 * up_
            c = smooth_path([(sx * .15, 0, -.46), knee, foot], 14); tube('leg', c, .088 * sz, suit, b, seg=16)
            for i in range(3, len(c), 3): d = (c[min(i + 1, len(c) - 1)] - c[i - 1]).normalized(); hp = hoop('rib', .092 * sz, .092 * sz, .014, brass, b, c[i], seg=8); hp.rotation_mode = 'QUATERNION'; hp.rotation_quaternion = d.to_track_quat('Z', 'Y')
            k = group('boot', b, foot, tr); k.scale = (sz,) * 3; lathe('shaft', [(.12, .10), (.165, .09), (.165, -.12), (.14, -.16), (0, -.16)], shell, k); hoop('cuff', .145, .145, .034, enamel, k, (0, 0, .09))
            blob('toe', (.165, .27, .125), shell, k, (0, -.12, -.17), square=2.7); blob('cap', (.168, .13, .10), enamel, k, (0, -.275, -.185), square=2.6); hoop('strap', .168, .168, .026, enamel, k, (0, 0, -.03), flat=1.6); blob('buck', (.045, .022, .04), brass, k, (0, -.178, -.03), square=5)
            blob('sole', (.185, .30, .052), enamel, k, (0, -.12, -.285), square=3.2); blob('lightline', (.192, .307, .020), sole, k, (0, -.12, -.315), square=3.2)
            if up_ < .6: lamp((0, -.12, -.42), 3.5 * (1 - up_), (.35, .85, 1), .1, k)
    legs = set(bpy.data.objects) - seen
    # what is lit inside
    lamp((0, -.30, -.15), 7, (1, .35, .75), .12, h)
    if o.get('rings', '0') == '1':
        for r, c, fill, z in ((.42, PINK, .55, -.10), (.60, VIOLET, .40, -.13), (.80, CYAN, .72, -.16)):
            n = 128; m = int(n * fill); full = [(r * 1.25 * math.sin(2 * math.pi * i / n), -r * .95 * math.cos(2 * math.pi * i / n), z) for i in range(n)]; tube('track', full, .008, mat('trk' + c, c, glow=.18), root, closed=True, seg=8); tube('arc', full[:m], .017, neon(c, 1.8), root, seg=10); sphere('dot', .038, neon('#FFFFFF', 2), root, full[m - 1])
    top = set(h.children_recursive); face = {x for x in top if x.get('face')}; eyes = {x for x in face if x.get('eyes')}; body = set(b.children_recursive) - far - seal - legs
    show, cut = {'head': (top, ()), 'hand': (near, ()), 'low': (set(b.children_recursive) - near, ()),                     # the three layers of the film
        'skull': (top - face, ()), 'eyes': (eyes, ()), 'mouth': (face - eyes, ()), 'cape': (body, ()), 'legs': (legs, ()),        # and the finer ones of the app
        'far': (far, body | top), 'near': (seal, body)}.get(part, (None, ()))
    if show is not None:                                                                       # the rest still casts its light and shade; what is in front cuts its shape out
        for x in bpy.data.objects:
            if x.type != 'MESH' or x in show: continue
            if x in cut: x.is_holdout = True
            else: x.visible_camera = False
