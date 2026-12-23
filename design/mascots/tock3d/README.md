# Tock and the guild's robots, in 3D

Tock is a small courier robot: a big round white helmet with a dark glass face,
a pink scarf, an indigo body with a bag across it, and the guild's seal in one
hand. He floats, and so do his hands. The owner asked for this on 2026-12-23
("simplify it and make them semi 3d", "maybe can just levitate"); it replaces
the drawn Tock in `../tock/`, which is kept as history.

There is no .blend file. The model is code, so a change is a line you can read.

| File | What it holds |
|---|---|
| `shapes.py` | Rounded solids, tubes, cloth, and marks that lie on the curved glass |
| `robots.py` | The body, eight faces, five poses, and four costumes: `tock`, `conductor`, `engineer`, `knight` |
| `render.py` | The camera and lights, and taking a picture in layers |
| `bake.py` | Everything the app shows: `client/src/components/mascot/art/` and `tockArt.ts` |
| `sheet.py` | Whole pictures of any robot, pose and face (the intro film, a slide) |
| `export_glb.py` | The robots as `.glb` models, for three.js |

## Running it

Python 3.13 and `pip install bpy pillow numpy` (Blender as a library, no
graphics card needed), then from this folder:

    python sheet.py /tmp/out tock:hero:idle knight:wave:happy     # a look, seconds each
    python bake.py                                                # the app's pictures, about 4 minutes

Poses: `hero`, `wave`, `windup`, `stamp`, `cheer`. Faces: `FACES` in `robots.py`;
their order is also the order in every face strip, and a client test holds the
two lists together.

## Rules

- He has to read at 34 pixels. New detail goes where the calm areas are not:
  hands, chest, crown. The helmet and the glass stay plain.
- One colour of light per robot (`glow`), used for the face, the chest and the crown.
- Emission is the only thing that glows. The glow round it is added after the
  render, in `render.py`, because the pictures have a clear background.
- No ears. The owner found the neon ones too loud on the main page, and one Tock
  everywhere is simpler than two.
