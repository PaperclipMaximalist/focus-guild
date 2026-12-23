"""The studio: camera, lights, and taking a picture in layers.

A picture is taken in passes (body, each hand, each face, and a glow round what
is lit), so the app can move the hands and change the face without a new drawing.
"""

import math
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

from PIL import Image, ImageFilter

import robots

CAM = dict(target=(0.0, 0.0, 1.26), dist=14.6, up=11.0, lens=100)


def scene(size, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import shapes

    shapes._mats.clear()
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 6
    s.render.use_persistent_data = True
    s.render.film_transparent = True
    s.render.resolution_x, s.render.resolution_y = size
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    s.view_settings.view_transform = "Khronos PBR Neutral"
    w = bpy.data.worlds.new("w")
    s.world = w
    if hasattr(w, "use_nodes"):
        w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.50, 0.46, 0.85, 1)
    bg.inputs[1].default_value = 0.42
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    s.collection.objects.link(cam)
    s.camera = cam
    cam.data.lens = CAM["lens"]
    cam.data.sensor_fit = "VERTICAL"
    t = Vector(CAM["target"])
    e = math.radians(CAM["up"])
    cam.location = t + Vector((0, -math.cos(e), math.sin(e))) * CAM["dist"]
    cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()

    def light(name, at, power, colour, sz, mirror=True):
        l = bpy.data.lights.new(name, "AREA")
        l.energy, l.color, l.size = power, colour, sz
        o = bpy.data.objects.new(name, l)
        s.collection.objects.link(o)
        o.location = at
        o.visible_glossy = mirror
        o.rotation_euler = (Vector((0, 0, 1.1)) - o.location).to_track_quat("-Z", "Y").to_euler()

    light("key", (-3.2, -4.2, 5.2), 420, (1.0, 0.95, 0.90), 2.4, mirror=False)
    light("spark", (-2.6, -2.6, 6.2), 45, (1, 1, 1), 0.9, mirror=False)
    light("fill", (4.0, -4.0, 1.6), 90, (0.72, 0.74, 1.0), 3.5, mirror=False)
    light("rim-pink", (3.4, 3.0, 2.8), 420, (1.0, 0.36, 0.72), 1.6)
    light("rim-cyan", (-3.6, 2.8, 2.2), 330, (0.35, 0.80, 1.0), 1.6)
    light("floor", (0, -0.8, -2.2), 55, (0.45, 0.80, 1.0), 2.5, mirror=False)
    return s


def family(obs):
    out = []
    for o in obs:
        out += [o, *o.children_recursive]
    return [o for o in out if o.type == "MESH"]


def shoot(s, only):
    """Only these objects are seen; the rest still light and shade them."""
    keep = set(only)
    for o in s.objects:
        if o.type == "MESH":
            o.visible_camera = o in keep
    path = os.path.join(tempfile.gettempdir(), f"tock-{os.getpid()}.png")
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    im = Image.open(path).convert("RGBA")
    im.load()
    os.remove(path)
    return im


def is_lit(o):
    m = o.data.materials[0] if o.data.materials else None
    b = m and next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    return bool(b) and b.inputs["Emission Strength"].default_value >= 1


def halo(im, colour, radius, strength):
    """A soft light in one colour behind a lit shape."""
    a = im.getchannel("A")
    k = radius * im.height / 600
    small = (max(1, im.width // 2), max(1, im.height // 2))
    wide = a.resize(small).filter(ImageFilter.GaussianBlur(k / 2)).resize(im.size)
    near = a.filter(ImageFilter.GaussianBlur(k * 0.3))
    alpha = np.clip((np.asarray(wide, np.float32) * 0.9 + np.asarray(near, np.float32) * 0.5) * strength, 0, 235).astype(np.uint8)
    out = Image.new("RGBA", im.size, colour)
    out.putalpha(Image.fromarray(alpha))
    return out


def layers(s, parts, faces, samples, face_size=1.12):
    """{body, far, near, faces: {name: picture}}, all the size of the frame."""
    c = parts["costume"]
    far, near = family(parts["far"]), family(parts["near"])
    rest = [o for o in family([parts["root"]]) if o not in far and o not in near]
    out = {"faces": {}}

    def lit(objs, im):
        glows = [o for o in objs if is_lit(o)]
        if not glows:
            return im
        s.cycles.samples = 8
        for m in {o.data.materials[0].name for o in glows}:
            same = [o for o in glows if o.data.materials[0].name == m]
            colour = tuple(round(255 * v) for v in _display(same[0]))
            g = shoot(s, same)
            base = Image.new("RGBA", im.size)
            base.alpha_composite(halo(g, colour, 16, 0.55))
            base.alpha_composite(im)
            # and a breath of it over the front, so the light sits in the air
            base.alpha_composite(halo(g, colour, 9, 0.16))
            im = base
        return im

    for name, objs in (("body", rest), ("far", far), ("near", near)):
        if objs:
            s.cycles.samples = samples
            out[name] = lit(objs, shoot(s, objs))
    for f in faces:
        marks = robots.add_face(f, c, parts["head"], face_size)
        bpy.context.view_layer.update()
        s.cycles.samples = 16
        im = shoot(s, marks)
        base = halo(im, c["glow"], 13, 0.62)
        base.alpha_composite(im)
        out["faces"][f] = base
        for o in marks:
            bpy.data.objects.remove(o, do_unlink=True)
    return out


def _display(o):
    b = next(n for n in o.data.materials[0].node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    c = b.inputs["Base Color"].default_value
    return [12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055 for v in c[:3]]


def flat(l, face):
    im = l["body"].copy()
    im.alpha_composite(l["faces"][face])
    for k in ("far", "near"):
        if k in l:
            im.alpha_composite(l[k])
    return im


def on_screen(s, p):
    """A point in the scene as (x, y) in the frame, 0 to 1 from the top left."""
    v = world_to_camera_view(s, s.camera, Vector(p))
    return round(v.x, 4), round(1 - v.y, 4)
