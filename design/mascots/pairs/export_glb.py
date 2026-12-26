"""Tock as a 3D model for three.js and the like: python export_glb.py OUT.glb, then
npx @gltf-transform/cli optimize OUT.glb SMALL.glb --compress quantize --flatten false --join false --instance false --palette false --simplify false
makes it a quarter smaller, and three.js still opens it without a decoder.

He faces +z and stands on nothing (he levitates). What can be moved is a node of its own, with its origin at its joint:
  tock > orbit > ring, world-1 .. world-5       turn a world about its own y to send it round the ring
       > head > skull, face-idle, face-happy, ...  show one face (face-talk is calm eyes with an open mouth)
       > body > cape
              > arm-right > hand-right > slip   shoulder, elbow, the paper slip
              > arm-left > hand-left > seal     shoulder, elbow, the guild's seal
              > leg-right, leg-left             hips; hide them when the ball is shut
              > ball > shell-front, shell-back  the open cup under him, hinged on x
              > ball-shut                       the folded legs in one piece: show this instead of legs and ball
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit, shapes, tock
from kit import *

FACES = dict(idle='calm', happy='happy', focused='focus', proud='proud', delighted='delighted', sleepy='asleep', worried='worry', wink='wink')
KEEP = .07                                                                                     # the pictures need finer shapes than a scene does
NAMES = {'brass': 'metal-brass', 'glass': 'glass-tock', 'poncho': 'scarf-print', 'cloth': 'scarf-hood', 'lining': 'scarf-lining', 'star': 'shine-stars',
         tock.PINK: 'glow-pink', tock.CYAN: 'glow-cyan', '#FF9AD2': 'face-pink', '#FFE3F3': 'face-white', '#FFA51E': 'glow-gold'}

def plain(name, colour, colour2=None, rough=.5, metal=0, coat=0, glow=0, sss=0, **_):
    """The film's noise does not travel in a .glb: one colour between the two."""
    mix = lambda a, b: '#' + ''.join('%02X' % round(int(a[i:i + 2], 16) * .6 + int(b[i:i + 2], 16) * .4) for i in (1, 3, 5))
    return mat(name, mix(colour, colour2) if colour2 else colour, rough=rough, metal=metal, coat=coat, glow=glow)

def lamp_row(name, pts, radius, material, parent=None, **kw):
    """The face is some four hundred tiny lamps: three rings each are enough."""
    if name == 'led': pts, kw = pts[::3], dict(kw, seg=5, caps=False)
    return shapes.tube(name, pts, radius, material, parent, **kw)

def start():
    bpy.ops.wm.read_factory_settings(use_empty=True); shapes._mats.clear()

def baked(objs):
    """The shapes as plain data, in the world's own space: [verts, normals are remade, faces, uvs, material]."""
    out = []
    for x in objs:
        if base(x) == 'st': x.location = (x.location - Vector((0, 0, tock.BASE))) * .982 + Vector((0, 0, tock.BASE))     # the film's camera comes closer: no star through the glass
        n = len(x.data.polygons)
        if n > 200:
            m = x.modifiers.new('lighter', 'DECIMATE'); m.ratio = max(KEEP, 150 / n, .25 * (base(x) in ('glass', 'night', 'lining', 'orb', 'front', 'back', 'cup')), .6 * (base(x) == 'poncho'))
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    for x in objs:
        me = x.evaluated_get(dg).to_mesh(); uv = me.uv_layers.active
        out.append(([x.matrix_world @ v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons], [tuple(min(max(v, .0005), .9995) for v in uv.data[i].uv) for p in me.polygons for i in p.loop_indices] if uv and base(x) == 'poncho' else None, x.data.materials[0]))
    return out

def joined(name, data, parent, at=None):
    """One node from many shapes. at = its origin, in the world's space (the parent must be in place already)."""
    bpy.context.view_layer.update(); g = group(name, parent)
    if at is not None: g.location = (parent.matrix_world.inverted() if parent else Matrix()) @ Vector(at)
    bpy.context.view_layer.update()
    if not data: return g
    inv = g.matrix_world.inverted(); V, F, S, U, mats = [], [], [], [], []
    for verts, faces, uv, m in data:
        if m not in mats: mats.append(m)
        k = len(V); V += [inv @ v for v in verts]; F += [tuple(i + k for i in f) for f in faces]; S += [mats.index(m)] * len(faces); U += uv or [(0, 0)] * sum(map(len, faces))
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], F)
    for m in mats: me.materials.append(m)
    for p, s in zip(me.polygons, S): p.material_index = s; p.use_smooth = True
    if any(d[2] for d in data):
        layer = me.uv_layers.new(name='uv')
        for l, u in zip(layer.data, U): l.uv = u
    ob = bpy.data.objects.new(name + '-shape', me); bpy.context.scene.collection.objects.link(ob); ob.parent = g
    return g

def shapes_of(part, legs=0):
    """The mesh objects of one layer of him, as tock.build sorts them."""
    start(); tock.build(dict(mood='calm', part=part, legs=str(legs), hands='slip')); bpy.context.view_layer.update()
    return [x for x in bpy.data.objects if x.type == 'MESH' and x.visible_camera and not x.is_holdout]

base = lambda x: x.name.split('.')[0]
def under(x, name):
    while x:
        if base(x) == name: return True
        x = x.parent
    return False

def collect():
    """Every part, baked. Each comes from its own build, so a part never drags another along."""
    P, at = {}, {}
    legs = shapes_of('legs'); body = next(x for x in bpy.data.objects if base(x) == 'body').matrix_world.copy(); head = next(x for x in bpy.data.objects if base(x) == 'head').matrix_world.copy()
    root = next(x for x in bpy.data.objects if base(x) == 'root').matrix_world.copy(); hip = lambda sx: body @ Vector((sx * .15, 0, -.46)); BC = body @ Vector((0, 0, -.50))
    side = lambda x: sum((x.matrix_world @ v.co).x - (body @ Vector((0, 0, 0))).x for v in x.data.vertices)
    limb = [x for x in legs if base(x) in ('leg', 'rib') or under(x, 'boot')]; shell = lambda n: [x for x in legs if base(x) == n]
    P['leg-right'], P['leg-left'] = baked([x for x in limb if side(x) < 0]), baked([x for x in limb if side(x) > 0])
    P['shell-front'], P['shell-back'] = baked(shell('front')), baked(shell('back')); P['ball'] = baked([x for x in legs if x not in limb and base(x) not in ('front', 'back')])
    P['ball-shut'] = baked(shapes_of('legs', 1))
    far = shapes_of('far'); fore = lambda x: base(x) in ('fore', 'band', 'elbow') or under(x, 'glove')
    slip = [x for x in far if under(x, 'slip')]; P['slip'] = baked(slip); P['hand-right'] = baked([x for x in far if fore(x) and x not in slip]); P['arm-right'] = baked([x for x in far if not fore(x)])
    near = shapes_of('near'); seal = [x for x in near if under(x, 'seal')]; hand = [x for x in near if base(x) in ('fore', 'band', 'elbow') or under(x, 'fist')]
    P['seal'] = baked(seal); P['hand-left'] = baked(hand); P['arm-left'] = baked([x for x in near if x not in seal and x not in hand])
    P['body'] = baked(shapes_of('cape')); P['head'] = baked(shapes_of('skull'))
    start(); shape = lambda: [x for x in bpy.data.objects if x.type == 'MESH']
    brass = kit.stuff('brass', '#F2C262', '#C98F3C', rough=.24, metal=1); r = group('root', turn=(0, 4, 0)); tock.orbit_ring(r, 'all', brass, None); bpy.context.view_layer.update(); P['ring'] = baked(shape())
    for k in range(5): start(); brass = kit.stuff('brass', '#F2C262', '#C98F3C', rough=.24, metal=1); r = group('root', turn=(0, 4, 0)); tock.world(r, k, tock.on_ring(2 * math.pi * k / 5), True, brass); bpy.context.view_layer.update(); P['world-%d' % (k + 1)] = baked(shape())
    for name, mood in FACES.items():
        start(); h = group('head'); h.matrix_world = head; tock.led_face(h, mood); bpy.context.view_layer.update(); P['face-' + name] = baked(shape())
    start(); h = group('head'); h.matrix_world = head; tock.led_face(h, 'calm'); eyes = [x for x in shape() if x.get('eyes')]; had = set(shape()); tock.led_face(h, 'happy'); mouth = [x for x in shape() if x not in had and not x.get('eyes')]
    P['face-talk'] = baked(eyes + mouth)                                                       # calm eyes, open mouth
    at = {'arm-right': body @ Vector((-.50, -.06, -.10)), 'hand-right': body @ Vector((-.90, -.20, -.26)), 'slip': body @ Vector((-1.04, -.44, .18)),
          'arm-left': body @ Vector((.46, -.04, -.06)), 'hand-left': body @ Vector((.90, -.10, -.30)), 'seal': body @ Vector((1.06, -.42, -.60)), 'leg-right': hip(-1), 'leg-left': hip(1), 'ball': BC, 'shell-front': BC, 'shell-back': BC, 'ball-shut': body @ Vector((.03, -.03, -.80))}
    return P, at, root, body, head

def assemble(P, at, root, body, head):
    """The tree, in an empty scene."""
    for x in list(bpy.data.objects): bpy.data.objects.remove(x, do_unlink=True)
    top = group('tock'); orbit = group('orbit', top); orbit.matrix_world = root @ Matrix.Translation(tock.ORBIT) @ Euler([R(v) for v in tock.TILT]).to_matrix().to_4x4()
    joined('ring', P['ring'], orbit)
    for k in range(5): joined('world-%d' % (k + 1), P['world-%d' % (k + 1)], orbit)
    bpy.context.view_layer.update(); H = group('head', top); H.matrix_world = head; B = group('body', top); B.matrix_world = body; bpy.context.view_layer.update()
    joined('skull', P['head'], H); joined('cape', P['body'], B)
    for n in P:
        if n.startswith('face-'): joined(n, P[n], H)
    J = {'body': B}
    for n, up in (('arm-right', 'body'), ('hand-right', 'arm-right'), ('slip', 'hand-right'), ('arm-left', 'body'), ('hand-left', 'arm-left'), ('seal', 'hand-left'), ('leg-right', 'body'), ('leg-left', 'body'), ('ball', 'body'), ('shell-front', 'ball'), ('shell-back', 'ball'), ('ball-shut', 'body')): J[n] = joined(n, P[n], J[up], at[n])

if __name__ == '__main__':
    out = os.path.abspath(sys.argv[1]); shapes.FOR_MODEL = True
    kit.stuff = tock.stuff = plain; tock.tube = lamp_row
    # the build empties the scene between parts; the materials have to outlive that
    made = {}; real = bpy.ops.wm.read_factory_settings; real(use_empty=True)
    def start():
        for x in list(bpy.data.objects): bpy.data.objects.remove(x, do_unlink=True)
    tock.picture = lambda name, path, **kw: made.setdefault(name, None) or made.__setitem__(name, kit.picture(name, small(path), rough=.85, bump=0)) or made[name]
    def small(path):
        from PIL import Image
        p = path.replace('.png', '-small.jpg'); Image.open(path).resize((1024, 512), Image.LANCZOS).save(p, quality=86); return p
    parts = collect(); assemble(*parts)
    for m in list(bpy.data.materials):
        n = m.name.split('.')[0] if m.name[0] != 'n' or m.name == 'night' else m.name.replace('neon', '')
        for k, v in NAMES.items():
            if n == k or (k[0] == '#' and n.startswith(k)): m.name = v; break
        else: m.name = 'world-%d' % (1 + tock.COLS.index(n[1:8])) if n[1:8] in tock.COLS and n[0] == 'w' else n + '-tock'
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_animations=False, export_apply=True)
    print(out, os.path.getsize(out), sorted(m.name for m in bpy.data.materials if m.users))
