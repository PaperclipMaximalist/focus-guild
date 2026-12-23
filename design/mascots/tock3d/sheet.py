"""Flat pictures of any robot, for looking at and for the intro film.

  python sheet.py OUT_DIR tock:hero:idle knight:wave:happy ... [--height 1364] [--samples 96] [--yaw 20]
"""

import argparse
import itertools
import os

import render
import robots

a = argparse.ArgumentParser()
a.add_argument("out")
a.add_argument("shots", nargs="+")
a.add_argument("--height", type=int, default=600)
a.add_argument("--samples", type=int, default=32)
a.add_argument("--yaw", type=float, default=20)
o = a.parse_args()
os.makedirs(o.out, exist_ok=True)
shots = [x.split(":") for x in o.shots]
for (who, pose), g in itertools.groupby(shots, key=lambda x: (x[0], x[1])):
    faces = [x[2] for x in g]
    s = render.scene((round(o.height * 0.88), o.height), o.samples)
    parts = robots.build(who, pose, o.yaw)
    render.bpy.context.view_layer.update()
    l = render.layers(s, parts, faces, o.samples)
    for f in faces:
        render.flat(l, f).save(os.path.join(o.out, f"{who}-{pose}-{f}.png"))
