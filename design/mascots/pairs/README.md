# Two mascots: the options (2026-12-24)

Alex asked for two mascots with better names than Tock: a drastically better robot, and a magical adventurers' guild
creature. These are the four candidates, as Python code for Blender (`pip install bpy pillow numpy`). They use the mesh
kit in `../tock3d/shapes.py`. **Not in the app yet: Alex picks first.**

| File | Name | What it is | Moods |
|---|---|---|---|
| `tycho.py` | Tycho | a glass globe in two hollow rings that carry five little worlds, one for each quest on Today | calm, happy, focus, worry, asleep |
| `wick.py` | Wick | a moth in boots with a lantern; the wings are an old map (`wick_wings.py`) with a lit route | calm, happy, drawn, sleepy, brave |
| `quint.py` | Quint | a clockwork jellyfish: a glass bell, and five arms with a tool each | calm, happy, focus, worry, asleep |
| `latch.py` | Latch | a treasure chest that is alive; the tongue is a quest list | calm, peek, fed, grumpy |

    python run.py tycho out.png 600 24 mood=happy
    python pair.py A out.png 1700 32

`kit.py` holds what they share: eyes with lids, fur, worn metal and wood, glass, lights.

What each has to pass: the body shows the job; the black shape alone says who it is; it still reads at 32 px; the face is
made of real parts (eyes with lids), never glowing marks on a dark screen; and the two of a pair are opposites.
