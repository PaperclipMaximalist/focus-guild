# Two mascots (2026-12-24)

Alex asked for two mascots: a drastically better robot, and a magical adventurers' guild creature. The robot kept the
name Tock. These are Python code for Blender (`pip install bpy pillow numpy`) and use the mesh kit in
`../tock3d/shapes.py`. **Tock and Latch are in the app.**

## Where it stands
Alex chose **Latch** ("I love Latch"), turned down Wick ("the 3d fuzz makes it look a bit annoying"), and asked for the
idea of Tycho to be merged into the original Tock. That is `tock.py`: the courier's dome, LED face, brass collar, poncho,
seal and boots from `../tock/`, inside one of Tycho's hollow rings. On 2026-12-25 Alex asked for three changes, all in:

- **The worlds orbit Tock.** Five of them, one per quest on Today, lit when it is complete; they pass behind and in front.
- **The legs fold away.** The boots swing up under a cup and two shells close round them into a ball (`legs=0..1`).
- **No cat ears.** `ears=1` still brings them back.

The options are listed at the top of `tock.py`. `tock_skin.py` draws the print on the poncho. `anim.py` draws the moving
loop in layers (ring behind, low body, head, hand, ring in front, worlds), about 100 small pictures and 10 minutes on four
cores.

## In the app
`bake_app.py` draws every layer (about 7 minutes on four cores) and writes `client/src/components/mascot/art/` and
`tockArt.ts`. Never edit those two by hand. `Tock.tsx` puts the layers together, `drift.ts` moves him at rest (floating,
hands, blink, the worlds on the ring) and `tock.css` plays the seal, the cheer and the ball; the legs are a strip of
twelve pictures. Keep endless CSS transforms away from him: each one became a layer of its own on the iPhone. `Latch.tsx` has three pictures and a hop.

    python bake_app.py render DIR 0 2 & python bake_app.py render DIR 1 2; wait; python bake_app.py write DIR

    python run.py tock out.png 620 24 mood=happy lit=4 legs=1 phase=.2
    python anim.py render DIR 0 2 & python anim.py render DIR 1 2; python anim.py film DIR out.mp4
    python pair.py C out.png 1800 40

`export_glb.py` writes Tock as a 3D model for three.js (about 1.5 MB), with every part that can move as a node of its own;
the tree of nodes and the second, shrinking command are at the top of the file.

## All five models

| File | Name | What it is | Moods |
|---|---|---|---|
| `tock.py` | Tock | the original Tock with Tycho's ring and worlds: **chosen** | calm, happy, delighted, focus, worry, asleep, wink |
| `tycho.py` | Tycho | a glass globe in two hollow rings that carry five little worlds, one for each quest on Today | calm, happy, focus, worry, asleep |
| `wick.py` | Wick | a moth in boots with a lantern; the wings are an old map (`wick_wings.py`) with a lit route | calm, happy, drawn, sleepy, brave |
| `quint.py` | Quint | a clockwork jellyfish: a glass bell, and five arms with a tool each | calm, happy, focus, worry, asleep |
| `latch.py` | Latch | **chosen.** A treasure chest that is alive; the tongue is a quest list | calm, peek, fed, grumpy |

    python run.py tycho out.png 600 24 mood=happy
    python pair.py A out.png 1700 32

`kit.py` holds what they share: eyes with lids, fur, worn metal and wood, glass, lights, and `bloom`, the glow in the air round lit parts.

What each has to pass: the body shows the job; the black shape alone says who it is; it still reads at 32 px; and the two of a pair are opposites.
