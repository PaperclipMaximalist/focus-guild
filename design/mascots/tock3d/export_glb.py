"""The robots as 3D models for three.js and the like.

  python export_glb.py OUT_DIR [--pose hero]

One file per robot. The hands and the head are groups of their own, so they can
be moved; the faces are groups named face-<name>, of which one should be shown.
"""

import argparse
import os

import render
import robots
import shapes

a = argparse.ArgumentParser()
a.add_argument("out")
a.add_argument("--pose", default="hero")
o = a.parse_args()
os.makedirs(o.out, exist_ok=True)
bpy = render.bpy
shapes.FOR_MODEL = True
for who in robots.COSTUMES:
    s = render.scene((64, 64), 1)
    for ob in list(s.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    parts = robots.build(who, o.pose, yaw=0)
    for f in robots.MODEL_FACES:
        robots.add_face(f, parts["costume"], robots.group(f"face-{f}", parts["head"]))
    # the pictures need finer shapes than a scene seen from across a room
    for ob in s.objects:
        if ob.type == "MESH" and len(ob.data.polygons) > 300:
            m = ob.modifiers.new("lighter", "DECIMATE")
            m.ratio = max(0.12, 420 / len(ob.data.polygons))
    path = os.path.join(o.out, f"{who}.glb")
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(path), export_format="GLB", export_apply=True, export_yup=True, export_animations=False)
    print(path, os.path.getsize(path))
