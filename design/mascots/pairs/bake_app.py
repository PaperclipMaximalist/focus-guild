"""The pictures the app shows of Tock and Latch, and where each one sits.

    python bake_app.py render DIR WORKER WORKERS     draws every layer as a PNG (two workers: about 5 minutes on 4 cores)
    python bake_app.py write DIR                     cuts them, writes client/src/components/mascot/art/*.webp, tockArt.ts and tock-orbit.css
"""
import os, sys, math, json, glob; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
OUT = os.path.join(HERE, '../../../client/src/components/mascot'); W, H = 704, 608; CAM = dict(target=(0, 0, 1.22), dist=16.4, up=5, lens=126.3)
FACES = dict(idle='calm', happy='happy', delighted='delighted', proud='proud', focused='focus', sleepy='asleep', worried='worry', wink='wink')      # the app's names, in the app's order
FOLD, TILE, TW, STEPS = 12, 192, 128, 36
LW, LH, LCAM = 460, 500, dict(target=(0, 0, 1.36), dist=15.6, up=9)
JOBS = {'ring-back': dict(part='back'), 'ring-front': dict(part='front'), 'body': dict(part='cape'), 'head': dict(part='skull'), 'far-slip': dict(part='far', far='slip'), 'far-open': dict(part='far', far='open'),
        **{f'near-{k}': dict(part='near', near=k) for k in ('hold', 'up', 'down')}, **{f'legs-{i:02d}': dict(part='legs', legs=i / (FOLD - 1)) for i in range(FOLD)},
        **{f'{p}-{n}': dict(part=p, mood=m) for n, m in FACES.items() for p in ('eyes', 'mouth')}}
def render(d, me, of):
    import kit, tock, latch; from kit import Vector
    os.makedirs(d, exist_ok=True)
    def save(s, p): kit.shot(s, p + '.t.png'); kit.bloom(s, p + '.t.png'); os.rename(p + '.t.png', p)
    if me == 0:
        from bpy_extras.object_utils import world_to_camera_view as view
        s = kit.studio((W, H), 4, **CAM); kit.bpy.context.view_layer.update(); tilt = kit.Euler((0, kit.R(4), 0)).to_matrix(); P = []
        for i in range(STEPS): p, f = tock.orbit(0, i / STEPS - .06); v = view(s, s.camera, tilt @ p); P.append([v.x, 1 - v.y, f])
        json.dump(P, open(d + '/path.json', 'w'))
    for i, (n, o) in enumerate(JOBS.items()):
        p = f'{d}/{n}.png'
        if i % of != me or os.path.exists(p): continue
        s = kit.studio((W, H), 40, **CAM); kit.reflections(**tock.SKY); tock.build({k: str(v) for k, v in o.items()}); save(s, p)
    for i, m in enumerate(('peek', 'calm', 'fed')):
        p = f'{d}/latch-{m}.png'
        if i % of != me or os.path.exists(p): continue
        s = kit.studio((LW, LH), 48, **LCAM); kit.reflections(); latch.build(dict(mood=m)); save(s, p)
    if me == of - 1 and not os.path.exists(d + '/worlds.png'):
        s = kit.studio((TILE * 5, TILE * 2), 48, **dict(CAM, target=(0, 0, 0), lens=CAM['lens'] * H / (TILE * 2))); kit.reflections(**tock.SKY); brass = kit.stuff('brass', '#F2C262', '#C98F3C', rough=.24, rough2=.42, metal=1, scale=3); step = TILE * CAM['dist'] * 24 / CAM['lens'] / H
        for k in range(5):
            for row, on in enumerate((False, True)): tock.world(None, k, Vector(((k - 2) * step, 0, (.5 - row) * step)), on, brass)
        save(s, d + '/worlds.png')
def write(d):
    from PIL import Image, ImageChops
    def L(n):   # a glow that runs into the top or the bottom of the drawing fades out there, not in a straight line
        im = Image.open(f'{d}/{n}.png').convert('RGBA')
        if im.size == (W, H):
            ramp = Image.new('L', (1, H)); ramp.putdata([round(255 * min(1, y / 12, (H - 1 - y) / 12)) for y in range(H)])
            im.putalpha(ImageChops.multiply(im.getchannel('A'), ramp.resize((W, H))))
        return im
    art = OUT + '/art'; os.makedirs(art, exist_ok=True); [os.remove(f) for f in glob.glob(art + '/*.webp')]
    def box(ims, cut=5, pad=2):
        B = [i.getchannel('A').point(lambda v: 255 if v > cut else 0).getbbox() for i in ims]; w, h = ims[0].size; return max(0, min(b[0] for b in B) - pad), max(0, min(b[1] for b in B) - pad), min(w, max(b[2] for b in B) + pad), min(h, max(b[3] for b in B) + pad)
    def at(b, o=(0, 0, W, H)): w, h = o[2] - o[0], o[3] - o[1]; return [round(100 * v, 2) for v in ((b[0] - o[0]) / w, (b[1] - o[1]) / h, (b[2] - b[0]) / w, (b[3] - b[1]) / h)]
    # The files are a little smaller than the drawings: the largest Tock on a page is 250 px tall, Latch 104, the mark 40.
    small = lambda im, k: im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    def put(im, n, q=80, k=1): im = small(im, k) if k != 1 else im; im.save(f'{art}/{n}.webp', quality=q, alpha_quality=90, method=6)
    def strip(ims, b, k=1): ims = [small(i.crop(b), k) for i in ims]; w, h = ims[0].size; s = Image.new('RGBA', (w * len(ims), h)); [s.paste(i, (j * w, 0)) for j, i in enumerate(ims)]; return s
    one = ['ring-back', 'ring-front', 'body', 'head', 'far-slip', 'far-open', 'near-hold', 'near-up', 'near-down']; A = {}
    for n in one: im = L(n); b = box([im]); put(im.crop(b), n, k=.8); A[n] = at(b)
    legs = [L(f'legs-{i:02d}') for i in range(FOLD)]; b = box(legs); put(strip(legs, b, .72), 'legs', 76); A['legs'] = at(b)
    for p in ('eyes', 'mouth'): ims = [L(f'{p}-{n}') for n in FACES]; b = box(ims); put(strip(ims, b, .72), p, 76); A[p] = at(b)
    put(L('worlds').resize((TW * 5, TW * 2), Image.LANCZOS), 'worlds', k=.8)
    m = box([L('head')], 90, 3); k = 120 / (m[3] - m[1]); mw = round((m[2] - m[0]) * k); fit = lambda im: im.crop(m).resize((mw, 120), Image.LANCZOS); put(fit(L('head')), 'mark', 86); M = {}
    for p in ('eyes', 'mouth'): ims = [fit(L(f'{p}-{n}')) for n in FACES]; b = box(ims); put(strip(ims, b), f'mark-{p}', 74); M[p] = at(b, (0, 0, mw, 120))
    la = [L(f'latch-{n}') for n in ('peek', 'calm', 'fed')]; b = box(la, 12); [put(i.crop(b), f'latch-{n}', k=.58) for n, i in zip(('peek', 'calm', 'fed'), la)]
    P = json.load(open(d + '/path.json')); names = one + ['legs', 'eyes', 'mouth', 'worlds', 'mark', 'mark-eyes', 'mark-mouth', 'latch-peek', 'latch-calm', 'latch-fed']; v = lambda n: ''.join(w if i == 0 else w.capitalize() for i, w in enumerate(n.split('-')))
    T = ['/**', " * Written by design/mascots/pairs/bake_app.py: Tock's and Latch's pictures, and where", ' * each one sits. Do not edit; change the model and bake again.', ' */', ''] + [f"import {v(n)} from './art/{n}.webp?no-inline';" for n in names]
    T += ['', '/** Left, top, width, height, in percent of the frame. */', 'export type Box = readonly [number, number, number, number];', 'export interface ArtPiece {', '  src: string;', '  at: Box;', '}', '', "/** Tock's frame, in the pictures' own pixels. */", f'export const FRAME = {{ w: {W}, h: {H} }} as const;', '', '/** The layers, each cut from the frame. */', 'export const ART = {'] + [f"  {v(n)}: {{ src: {v(n)}, at: {json.dumps(A[n])} }}," for n in one + ['legs', 'eyes', 'mouth']] + ['} as const satisfies Record<string, ArtPiece>;', '', '/** How many pictures the legs take to fold into the ball, side by side in one strip. */', f'export const FOLD_STEPS = {FOLD};', '', '/** The five worlds in one sheet: unlit above, lit below. `size` is one of them, in percent of the frame. */', f'export const WORLDS = {{ src: worlds, size: [{100 * TILE / W:.2f}, {100 * TILE / H:.2f}] }} as const;', '', '/** The small head mark, and its eyes and mouth in it. */', f'export const MARK = {{ w: {mw}, h: 120, src: mark, eyes: {{ src: markEyes, at: {json.dumps(M["eyes"])} }}, mouth: {{ src: markMouth, at: {json.dumps(M["mouth"])} }} }} as const;', '', "/** Latch, the guild's chest: peeking out, lid up, and fed. */", f'export const LATCH = {{ w: {b[2] - b[0]}, h: {b[3] - b[1]}, peek: latchPeek, calm: latchCalm, fed: latchFed }} as const;', '']
    open(OUT + '/tockArt.ts', 'w').write('\n'.join(T))
    C = ['/* Written by design/mascots/pairs/bake_app.py: one trip round the ring, as the camera sees it, in shares of a world\'s own box. Do not edit. */', '@keyframes tock-orbit {'] + [f'  {100 * i / STEPS:.2f}% {{ transform: translate({(100 * P[i % STEPS][0] - 50) * W / TILE:.2f}%, {(100 * P[i % STEPS][1] - 50) * H / TILE:.2f}%) scale({P[i % STEPS][2]:.3f}); }}' for i in range(STEPS + 1)] + ['}', '']
    open(OUT + '/tock-orbit.css', 'w').write('\n'.join(C)); print({n: os.path.getsize(f'{art}/{n}.webp') for n in names}, sum(os.path.getsize(f) for f in glob.glob(art + '/*.webp')))
if __name__ == '__main__': render(sys.argv[2], int(sys.argv[3]), int(sys.argv[4])) if sys.argv[1] == 'render' else write(sys.argv[2])
