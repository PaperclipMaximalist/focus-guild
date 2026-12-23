# The intro film

A story of three minutes that is both the pitch and the front door of the
website. A student with ADHD makes a list, plans the day by hand, watches it fall
over, puts his head down on his laptop and is pulled through a hole that opens under it. New world, same
problem; then a little door, a guild room, and somebody who says "put them in the
crystal". Inside it, Tock labels every quest, works out what comes first, and the
focus machine lays the day out. Then he wakes up and does the same with his real
list. Whatever the visitor typed first ("What have you been putting off?") is in
the film, and becomes its first quest.

**How it is drawn.** His own world is light pencil on dark paper: first flat drawings
(`flat.ts`), then the same desk with depth, seen from behind him (`set-fall.ts`). The
hole is the only colour there. The new world is dark pencil on grey paper with no
colour at all, except him, faded, and the slimes: whatever has a `stain` keeps that
much of its own. All of it is the 3D set put through a pencil pass (`inkpass.ts`),
stepped at twelve drawings a second. Colour comes in through the open door, and going
through it is where the pencil ends. In the guild it is one
painted 3D style (`toon.ts`). The first cut, with the crystal castle and four flat
robots, is commit `c42db78`; the second, on cream paper and with voices, is `7a63270`;
the third, before the machine was one that works, is `f7a7c1c`.

**The plan in it is real.** The times, the order and the reasons on the board, before
and after the meeting runs over, are what the app's planner answered for those
quests; the numbers and the setup are noted above `plan()` in `overlay.ts`. The XP is
`computeXP`'s. The screens near the end are the real app (Night line) with a real
plan. If the planner changes its mind, change the film.

**The machine in it works.** Every wheel in `engine.ts` turns at the speed its teeth
give it, off one shaft (`gears.ts`, unit-tested): the escapement lets half a tooth by
each time the balance swings, a Geneva drive moves the belt one place and rests, and a
cam lifts the hammer while the belt moves and drops it on the beat. `score.py` puts
its sounds at the same moments, so change the two together.

## Where things are

| | |
|---|---|
| `client/src/intro/timeline.ts` | Every cue and every line, with its time. Start here. |
| `client/src/intro/flat.ts` | The flat world: the desk, the list, the day that topples |
| `client/src/intro/set-fall.ts` | The laptop, the hole that opens in it, and how it takes him. `HOLE` in `toon.ts` is what makes it a real hole |
| `client/src/intro/world.ts` | The camera, shot by shot, and which set is showing |
| `client/src/intro/set-{vista,room,ball,desk}.ts` | The four sets: the ledge and the door, the guild room, inside the crystal, his desk at night |
| `client/src/intro/{hall,engine,graph}.ts` | The room itself, the focus machine, the graph of quests |
| `client/src/intro/gears.ts`, `metal.ts` | How the machine moves; brass, steel and cut stone, which reflect a painted room (`guildRoom`, `crystalRoom`) |
| `client/src/intro/lake.ts`, `spell.ts` | The mirror floor inside the crystal; the rune circle of the levitation exam |
| `client/src/intro/orbit.ts` | His quests going round the crystal: the cards are picked off them, then they fly out into the graph |
| `client/src/intro/people.ts`, `tock3d.ts` | The people, and Tock (`art/tock.glb`, the model from the mascot redesign: replace the file to change him) |
| `client/src/intro/lens.ts` | The air and the glass in front of the set: window beams, lamp glow, shade where things touch, and a lens that is sharp at one distance |
| `client/src/intro/dressing.ts` | What fills the room: lanterns, pennants, ivy, the counter's clutter. All stamped out many at a time |
| `client/src/intro/inkpass.ts`, `toon.ts`, `light.ts`, `parts.ts` | The pencil, the paint, the light, and the box of shapes everything is built from |
| `client/src/intro/overlay.ts`, `icons.ts` | Bubbles, what people say, the labels, the organizer, the app's screens, the title |
| `client/src/intro/film.ts` | Draws the film at any time `t`. The website and the video file both use it. |
| `client/src/intro/Intro.tsx`, `Player.tsx`, `sound.ts`, `seen.ts` | The website: the question, the player, when it opens by itself |
| `design/intro/voices.py`, `score.py` | The music, the effects and the mix; and the voices, kept but not used |
| `client/scripts/render-intro.mjs` | The video file, and the check on the words |

## Rules it keeps

- Nobody speaks aloud. Every line is written on screen, so it works with the sound off.
- It opens by itself once, for a signed-out visitor at `/`. `/?intro` always opens it.
  Never in the iPhone app, an installed app, or part-way through a sign-in.
- The sign-in page carries only the question. three.js, the drawings and the sound
  are fetched when somebody presses Begin.
- What is typed stays on the device: it is drawn, and kept in the quick-add box's
  draft for this tab, so it is waiting on Today if they sign up.
- Asked for less motion, it plays as still pictures. Without WebGL it says so and
  offers the sign-in.
- Claims are the pitch kit's: free (never "free forever"), no medical or outcome claims.

## Changing it

1. A line: change it in `timeline.ts`; `dur` is how long it takes to write itself out.
   Then run `score.py <out>`, because some sounds follow the lines.
2. The site's sound: `ffmpeg -i <out>/film.wav -b:a 128k client/src/intro/art/film.mp3`.
3. Look at the words on a laptop and a phone:
   `node scripts/render-intro.mjs --check --size 640x360` and `--size 390x844`.
4. The video: `node scripts/render-intro.mjs --audio <out>/film.wav --out intro.mp4`.
5. The organizer on its own is 1:52.8 to 2:40.8 of the film: it starts and ends on a
   bar line, so it can be cut out of the video as it is.

The film had voices until its third cut. Alex found them "robotic and off" and asked
to drop them and leave what is there: `voices.py` still makes them (Kokoro, open
licence), and `score.py <out> <voices>` mixes them into a separate file. A person's
recordings could go in the same way. The music and effects are arithmetic in `score.py`. Nothing in the film is sampled or licensed from anyone.

## What makes a shot look finished

Learned on 2026-12-23 from a film Alex sent (an oak tree, also made in code). The
second cut was well built and still looked clunky, because every surface was lit the
same, everything was in focus, and big shapes were bare. What fixed it, in order:

1. **One reason for the light.** The room is dark; light comes from four windows and
   from lamps you can see. `Mood.indoors` lets the sun in by the windows only.
2. **Few colours.** Honey where it is lit, plum where it is not, one accent.
3. **One thing in focus.** Every shot in `world.ts` names what is `sharp` and how
   `open` the lens is. Words on screen are drawn afterwards, so they never blur.
4. **Small things, many times.** Instanced: a thousand of something costs one draw.
5. **Close and low.** If a shot looks empty, move in before adding anything.
6. **Metal needs something to reflect.** Painted shading made the brass look like plastic;
   a small painted room, mirrored in it, is what made it metal (fourth cut).
7. **Size.** The empty horizon was filled with four very large wheels, not many small things.
