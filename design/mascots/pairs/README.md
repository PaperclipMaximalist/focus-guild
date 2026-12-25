# Two mascots (2026-12-24)

Alex asked for two mascots with better names than Tock: a drastically better robot, and a magical adventurers' guild
creature. These are Python code for Blender (`pip install bpy pillow numpy`) and use the mesh kit in
`../tock3d/shapes.py`. **Not in the app yet.**

## Where it stands
Alex chose **Latch** ("I love Latch"), turned down Wick ("the 3d fuzz makes it look a bit annoying"), and asked for the
idea of Tycho to be merged into the original Tock, whose "unique vibes" fit the sci-fi themes better. That is `tock.py`:
the courier's dome, LED cat face, neon ears, brass collar, poncho, seal and boots from `../tock/`, with Tycho's hollow
ring behind the head as a clock halo. Its five worlds light up, one per finished quest on Today.

Options: `mood=calm|happy|delighted|focus|worry|asleep|wink`, `lit=0..5` worlds lit, `ears=0|1`, `face=led|lens` (Tycho's
eyes in the dome), `sky=halo|gyro` (one ring or two), `part=head` for icons. The LED face and one ring won side by side:
the lens eyes hide the character and a second ring crosses the ears. `tock_skin.py` draws the print on the poncho.

    python run.py tock out.png 620 24 mood=happy lit=4 ears=1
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
