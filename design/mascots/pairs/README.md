# Two mascots (2026-12-24)

Alex asked for two mascots with better names than Tock: a drastically better robot, and a magical adventurers' guild
creature. These are Python code for Blender (`pip install bpy pillow numpy`) and use the mesh kit in
`../tock3d/shapes.py`. **Not in the app yet.**

## Where it stands
Alex chose **Latch** ("I love Latch"), turned down Wick ("the 3d fuzz makes it look a bit annoying"), and asked for the
idea of Tycho to be merged into the original Tock. That is `tock.py`: the courier's dome, LED face, brass collar, poncho,
seal and boots from `../tock/`, inside one of Tycho's hollow rings. On 2026-12-25 Alex asked for three changes, all in:

- **The worlds orbit Tock.** Five of them, one per quest on Today, lit when it is complete; they pass behind and in front.
- **The legs fold away.** The boots swing up under a cup and two shells close round them into a ball (`legs=0..1`).
- **No cat ears.** `ears=1` still brings them back.

The options are listed at the top of `tock.py`. `tock_skin.py` draws the print on the poncho. `anim.py` draws the moving
loop in layers (ring behind, low body, head, hand, ring in front, worlds), about 100 small pictures and 10 minutes on four
cores; the app can use the same layers.

    python run.py tock out.png 620 24 mood=happy lit=4 legs=1 phase=.2
    python anim.py render DIR 0 2 & python anim.py render DIR 1 2; python anim.py film DIR out.mp4
    python pair.py C out.png 1800 40

## All five models

| File | Name | What it is | Moods |
|---|---|---|---|
| `tock.py` | open | the original Tock with Tycho's ring and worlds: **the robot now** | calm, happy, delighted, focus, worry, asleep, wink |
| `tycho.py` | Tycho | a glass globe in two hollow rings that carry five little worlds, one for each quest on Today | calm, happy, focus, worry, asleep |
| `wick.py` | Wick | a moth in boots with a lantern; the wings are an old map (`wick_wings.py`) with a lit route | calm, happy, drawn, sleepy, brave |
| `quint.py` | Quint | a clockwork jellyfish: a glass bell, and five arms with a tool each | calm, happy, focus, worry, asleep |
| `latch.py` | Latch | **chosen.** A treasure chest that is alive; the tongue is a quest list | calm, peek, fed, grumpy |

    python run.py tycho out.png 600 24 mood=happy
    python pair.py A out.png 1700 32

`kit.py` holds what they share: eyes with lids, fur, worn metal and wood, glass, lights, and `bloom`, the glow in the air round lit parts.

What each has to pass: the body shows the job; the black shape alone says who it is; it still reads at 32 px; and the two of a pair are opposites.
