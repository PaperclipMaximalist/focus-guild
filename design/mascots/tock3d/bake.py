"""Everything the app shows of Tock: the pictures, and where each one sits.

  python bake.py [--samples 64]      writes client/src/components/mascot/art/*.webp and tockArt.ts
"""

import argparse
import json
import os

from PIL import Image

import render
import robots

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "../../../client/src/components/mascot")
ART = os.path.join(OUT, "art")
FRAME = (528, 600)
MARK = (168, 144)
# The day's rings, under him: radius and height, widest and lowest first.
RINGS = [(0.98, -0.30), (0.78, -0.19), (0.58, -0.08)]

a = argparse.ArgumentParser()
a.add_argument("--samples", type=int, default=64)
o = a.parse_args()
os.makedirs(ART, exist_ok=True)


def box_of(ims, pad=2):
    w, h = ims[0].size
    bs = [i.getchannel("A").point(lambda v: 255 if v > 3 else 0).getbbox() for i in ims]
    l, t = min(b[0] for b in bs) - pad, min(b[1] for b in bs) - pad
    r, b = max(b[2] for b in bs) + pad, max(b[3] for b in bs) + pad
    return max(0, l), max(0, t), min(w, r), min(h, b)


def place(box, size):
    w, h = size
    pc = lambda v, of: round(100 * v / of, 2)
    return [pc(box[0], w), pc(box[1], h), pc(box[2] - box[0], w), pc(box[3] - box[1], h)]


def save(im, name, q=84):
    im.save(os.path.join(ART, name), quality=q, alpha_quality=90, method=6)


def strip(faces, box):
    w, h = box[2] - box[0], box[3] - box[1]
    im = Image.new("RGBA", (w * len(robots.FACES), h))
    for i, f in enumerate(robots.FACES):
        im.paste(faces[f].crop(box), (i * w, 0))
    return im


info = {"poses": {}, "mark": {}}
for pose in robots.POSES:
    s = render.scene(FRAME, o.samples)
    parts = robots.build("tock", pose)
    render.bpy.context.view_layer.update()
    l = render.layers(s, parts, robots.FACES, o.samples)
    at = {}
    for k in ("body", "far", "near"):
        b = box_of([l[k]])
        save(l[k].crop(b), f"{pose}-{k}.webp")
        at[k] = place(b, FRAME)
    b = box_of(list(l["faces"].values()))
    save(strip(l["faces"], b), f"{pose}-face.webp", 74)
    at["face"] = place(b, FRAME)
    info["poses"][pose] = at
    if "rings" not in info:
        rings = []
        for r, z in RINGS:
            cx, cy = render.on_screen(s, (0, 0, z))
            right = render.on_screen(s, (r, 0, z))[0]
            back, front = render.on_screen(s, (0, r, z))[1], render.on_screen(s, (0, -r, z))[1]
            rings.append([round(v, 1) for v in (cx * FRAME[0], (back + front) / 2 * FRAME[1], (right - cx) * FRAME[0], (front - back) / 2 * FRAME[1])])
        info["rings"] = rings

s = render.scene(MARK, o.samples * 2)
s.camera.data.lens = 196
s.camera.location.z += 0.06
parts = robots.build_mark()
render.bpy.context.view_layer.update()
l = render.layers(s, parts, robots.FACES, o.samples * 2, 1.36)
save(l["body"], "mark.webp", 88)
b = box_of(list(l["faces"].values()), 1)
save(strip(l["faces"], b), "mark-face.webp", 88)
info["mark"] = {"face": place(b, MARK)}

poses = list(robots.POSES)
var = lambda p, k: p + k.capitalize()
ts = ["/**", " * Written by design/mascots/tock3d/bake.py: where each of Tock's pictures sits in", " * his frame. Do not edit; change the model and bake again.", " */", ""]
for p in poses:
    for k in ("body", "far", "near", "face"):
        ts.append(f"import {var(p, k)} from './art/{p}-{k}.webp?no-inline';")
ts += [
    "",
    "/** A picture and its box: left, top, width, height, in percent of the frame. */",
    "export interface ArtPiece {",
    "  src: string;",
    "  at: readonly [number, number, number, number];",
    "}",
    "export type ArtPart = 'body' | 'far' | 'near' | 'face';",
    "",
    "/** The frame every pose is drawn in, in the pictures' own pixels. */",
    f"export const FRAME = {{ w: {FRAME[0]}, h: {FRAME[1]} }} as const;",
    "",
    "/** The day's three rings under him: centre x, centre y, radius x, radius y. */",
    f"export const RING_AT = {json.dumps(info['rings'])} as const;",
    "",
    "/** `face` is a strip of every face, in the order of TOCK_FACES. */",
    "export const ART: Record<" + " | ".join(f"'{p}'" for p in poses) + ", Record<ArtPart, ArtPiece>> = {",
]
for p in poses:
    ts.append(f"  {p}: {{")
    for k in ("body", "far", "near", "face"):
        ts.append(f"    {k}: {{ src: {var(p, k)}, at: {json.dumps(info['poses'][p][k])} }},")
    ts.append("  },")
ts += [
    "};",
    "",
    "/** The small head mark's frame, and its face's box in it. */",
    f"export const MARK = {{ w: {MARK[0]}, h: {MARK[1]}, face: {json.dumps(info['mark']['face'])} as const }} as const;",
    "",
]
open(os.path.join(OUT, "tockArt.ts"), "w").write("\n".join(ts))
print(json.dumps(info))
