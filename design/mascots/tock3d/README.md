# Tock and the guild's robots, in 3D

**Replaced on 2026-12-25** by `../pairs/tock.py`, which is what the app shows. Kept because `../pairs` uses its mesh kit
(`shapes.py`) and the intro film uses these four robots. The app's bake script moved to `../pairs/bake_app.py`.

Tock is a clock that grew hands: a glass bell on a riveted brass collar, his face
floating inside a hollow toothed ring with clockwork behind it, a pocket watch's
crown and bow on top. Under the collar and a pink scarf, his body is three hollow
rings floating round a lit core. His hands float too, one with a quest slip, one
with the guild's seal. It replaces the drawn Tock in `../tock/`, kept as history.

What the owner asked for, 2026-12-23: "simplify it and make them semi 3d", "maybe
can just levitate"; then, of a first version with a round white helmet and a dark
visor: "make it have hollow rings and keep some parts mechanical and make it's head
a glass dome design like before, this looks too much like many other designs".

There is no .blend file. The model is code, so a change is a line you can read.

| File | What it holds |
|---|---|
| `shapes.py` | Rounded solids, tubes, cloth, gears, glass, and marks that lie on the curved glass |
| `robots.py` | The body, eight faces, five poses, and four costumes: `tock`, `conductor`, `engineer`, `knight` |
| `render.py` | The camera and lights, and taking a picture in layers |
| `sheet.py` | Whole pictures of any robot, pose and face (the intro film, a slide) |
| `export_glb.py` | The robots as `.glb` models, for three.js (plain see-through glass, a talking face) |

## Running it

Python 3.13 and `pip install bpy pillow numpy` (Blender as a library, no
graphics card needed), then from this folder:

    python sheet.py /tmp/out tock:hero:idle knight:wave:happy     # a look, seconds each

Poses: `hero`, `wave`, `windup`, `stamp`, `cheer`. Faces: `FACES` in `robots.py`;
their order is also the order in every face strip, and a client test holds the
two lists together.

## Rules

- He has to read at 34 pixels. The glass in front of the face stays clear; new
  detail goes to the hands, the crown and the collar.
- Not a white helmet with a black visor: that is every other robot mascot. The
  glass bell, the ring round the face and the hollow body are what make him Tock.
- One colour of light per robot (`glow`), used for the face, the chest and the crown.
- Emission is the only thing that glows. The glow round it is added after the
  render, in `render.py`, because the pictures have a clear background.
- No ears. The owner found the neon ones too loud on the main page, and one Tock
  everywhere is simpler than two.
