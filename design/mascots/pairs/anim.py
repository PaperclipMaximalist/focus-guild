"""Tock moving: python anim.py render DIR WORKER WORKERS [width] draws the layers, python anim.py film DIR OUT.mp4 joins them.
The body (low, head, hand), the two halves of the ring and the worlds are separate pictures, so the worlds really pass behind and in front."""
import os, sys, math, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
FPS, LONG, SWAY = 24, 240, 60                                                                  # one loop, in frames
STEP, SPINS = 4, 24
def state(f):
    """What the body is doing on frame f."""
    fold = lambda a, n=18: max(0, min(1, (f - a) / n)); legs = round(fold(74) - fold(172), 4)
    mood = 'happy' if 84 <= f < 176 else 'calm'; wide = {28: .5, 29: .12, 30: .12, 31: .5, 82: .4, 83: .12, 176: .12, 177: .4, 214: .5, 215: .12, 216: .12, 217: .5}.get(f, 1)
    return dict(legs=legs, mood=mood, wide=wide, sway=(f % SWAY) / SWAY)
def pics(f):
    """The layers of frame f, back to front, each as pictures with weights: slow cloth is blended between every fourth frame."""
    s = state(f); a = f % SWAY // STEP * STEP; t = f % STEP / STEP; low = lambda sway: ('low_%03d_%02d' % (round(s['legs'] * 100), sway), dict(part='low', legs=s['legs'], sway=sway / SWAY))
    L = [(low(a), 1 - t)] + ([(low((a + STEP) % SWAY), t)] if t else []) if s['legs'] in (0, 1) else [(low(f % SWAY), 1)]
    return [L, [(('head_%s_%03d' % (s['mood'], round(s['wide'] * 100)), dict(part='head', mood=s['mood'], wide=s['wide'])), 1)], [(('hand', dict(part='hand')), 1)]]
def render(d, me, of, w):
    from kit import Vector
    import kit, tock, shapes
    os.makedirs(d, exist_ok=True); jobs = dict(sorted({n: o for f in range(LONG) for layer in pics(f) for (n, o), _ in layer}.items())); jobs.update(back=dict(part='back'), front=dict(part='front'))
    size = (w, w); view_ = dict(tock.CAM, dist=17.2, target=(0, 0, 1.40))
    if me == 0:
        from bpy_extras.object_utils import world_to_camera_view as view
        s = kit.studio(size, 4, **view_); kit.bpy.context.view_layer.update(); tilt = kit.Euler((0, kit.R(4), 0)).to_matrix(); P = []
        for i in range(LONG): v = view(s, s.camera, tilt @ tock.orbit(0, i / LONG)[0]); P.append((v.x, 1 - v.y, tock.orbit(0, i / LONG)[1], math.sin(2 * math.pi * (i / LONG + .06)) > 0))
        json.dump(P, open(d + '/path.json', 'w'))
    for i, (n, o) in enumerate(jobs.items()):
        p = f'{d}/{n}.png'
        if i % of != me or os.path.exists(p): continue
        s = kit.studio(size, 20, **view_); kit.reflections(**tock.SKY); tock.build({k: v if isinstance(v, str) else str(v) for k, v in dict(o, hands='slip').items()})
        if o['part'] in ('low', 'head', 'hand'): b = s.render; b.use_border = True; b.border_min_x, b.border_max_x, b.border_min_y, b.border_max_y = {'low': (.12, .88, 0, .64), 'head': (.15, .85, .36, 1), 'hand': (.10, .42, .30, .80)}[o['part']]
        kit.shot(s, p + '.t.png'); kit.bloom(s, p + '.t.png'); os.rename(p + '.t.png', p)
    for j in range(SPINS):
        p = f'{d}/w_{j:02d}.png'
        if j % of != me or os.path.exists(p): continue
        t = w // 4; s = kit.studio((t * 5, t * 2), 20, target=(0, 0, 0), dist=17.2, up=5); kit.reflections(**tock.SKY); s.camera.data.lens *= w / (t * 2); brass = kit.stuff('brass', '#F2C262', '#C98F3C', rough=.24, rough2=.42, metal=1, scale=3)
        pitch = 17.2 * 24 / s.camera.data.lens * t / (t * 2)
        for k in range(5):
            for row, on in enumerate((True, False)): tock.world(None, k, Vector(((k - 2) * pitch, 0, (.5 - row) * pitch)), on, brass, spin=2 * math.pi * j / SPINS)
        kit.shot(s, p + '.t.png'); kit.bloom(s, p + '.t.png'); os.rename(p + '.t.png', p)
def film(d, out, lit=4):
    from PIL import Image, ImageDraw, ImageFilter
    import subprocess, random
    P = json.load(open(d + '/path.json')); L = lambda n: Image.open(f'{d}/{n}.png').convert('RGBA'); back, front = L('back'), L('front'); W, H = back.size; t = W // 4; X, W2, H2 = W // 20, (W + W // 20 * 2) // 2 * 2, H // 2 * 2    # a little air left and right
    bg = Image.new('RGB', (W // 8, H // 8), '#0F0B26'); m = Image.new('L', bg.size); ImageDraw.Draw(m).ellipse([W * .012, H * .015, W * .113, H * .11], fill=235); bg.paste(Image.new('RGB', bg.size, '#2B1C72'), (0, 0), m.filter(ImageFilter.GaussianBlur(W / 60))); bg = bg.resize((W2, H), Image.BICUBIC); r = random.Random(4); q = ImageDraw.Draw(bg)
    for _ in range(60): x, y, k = r.randint(0, W2), r.randint(0, H), r.choice([0, 1, 1, 2]); q.ellipse([x - k, y - k, x + k, y + k], fill=r.choice(['#6A5CB8', '#8F82D8', '#4A3E90']))
    bg = bg.convert('RGBA'); spins = [L(f'w_{j:02d}') for j in range(SPINS)]; cache = {}
    def pic(parts):
        for (n, _), _ in parts: cache[n] = cache.get(n) or L(n)
        a = cache[parts[0][0][0]]; return a if len(parts) == 1 else Image.blend(a, cache[parts[1][0][0]], parts[1][1])
    ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W2}x{H2}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
    for f in range(LONG):
        fr = bg.copy(); ws = []
        for k in range(5):
            x, y, size, far = P[(f + k * LONG // 5) % LONG]; u = (f / 120 * SPINS + k * 5) % SPINS; box = (k * t, 0 if k < lit else t, k * t + t, t if k < lit else 2 * t); a = spins[int(u)].crop(box); b = spins[(int(u) + 1) % SPINS].crop(box); g = Image.blend(a, b, u % 1); n = round(t * size); ws.append((size, far, g.resize((n, n), Image.BICUBIC), round(X + x * W - n / 2), round(y * H - n / 2)))
        def put(im, x, y): fr.alpha_composite(im, (max(0, x), max(0, y)), (max(0, -x), max(0, -y))) if x < W2 and y < H else None
        fr.alpha_composite(back, (X, 0)); [put(*w[2:]) for w in sorted(ws, key=lambda w: w[0]) if w[1]]
        hop = lambda a, n, h: h * math.sin(math.pi * (f - a) / n) if a <= f < a + n else 0
        dy = .006 * H * math.sin(2 * math.pi * f / SWAY) + H * (hop(74, 14, .012) - hop(90, 16, .030) + hop(106, 10, .008) - hop(128, 22, .045) + hop(150, 12, .010) - hop(172, 18, .022) + hop(190, 10, .010))
        for layer in pics(f): put(pic(layer), X, round(dy))
        fr.alpha_composite(front, (X, 0)); [put(*w[2:]) for w in sorted(ws, key=lambda w: w[0]) if not w[1]]
        ff.stdin.write(fr.convert('RGB').crop((0, 0, W2, H2)).tobytes())
    ff.stdin.close(); ff.wait()
if __name__ == '__main__':
    if sys.argv[1] == 'render': render(sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]) if len(sys.argv) > 5 else 800)
    elif sys.argv[1] == 'count': print(len({n for f in range(LONG) for l in pics(f) for (n, _), _ in l}))
    else: film(sys.argv[2], sys.argv[3])
