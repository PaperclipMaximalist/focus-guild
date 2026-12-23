# The intro film

A story of two minutes fifty-nine that is both the pitch and the front door of the
website. A student with ADHD makes a list, plans the day by hand, watches it fall
over, puts his head down on his laptop and falls through it. New world, same
problem; then a little door, a guild room, and somebody who says "put them in the
crystal". Inside it, Tock labels every quest, works out what comes first, and the
focus machine lays the day out. Then he wakes up and does the same with his real
list. Whatever the visitor typed first ("What have you been putting off?") is in
the film, and becomes its first quest.

**How it is drawn.** Until the door opens, everything is pencil on paper: first flat
drawings (`flat.ts`), then the 3D world itself put through a pencil pass
(`inkpass.ts`), stepped at twelve drawings a second. Colour comes in through the
open door, and going through it is where the pencil ends. In the guild it is one
painted 3D style (`toon.ts`). The first cut, with the crystal castle and four flat
robots, is commit `c42db78`.

**The plan in it is real.** The times, the order and the reasons on the board, before
and after the meeting runs over, are what the app's planner answered for those
quests; the numbers and the setup are noted above `plan()` in `overlay.ts`. The XP is
`computeXP`'s. The screens near the end are the real app (Night line) with a real
plan. If the planner changes its mind, change the film.

## Where things are

| | |
|---|---|
| `client/src/intro/timeline.ts` | Every cue and every line, with its time. Start here. |
| `client/src/intro/flat.ts` | The paper world: the desk, the list, the day that topples, the laptop |
| `client/src/intro/world.ts` | The camera, shot by shot, and which set is showing |
| `client/src/intro/set-{vista,room,ball,desk}.ts` | The four sets: the ledge and the door, the guild room, inside the crystal, his desk at night |
| `client/src/intro/{hall,engine,graph}.ts` | The room itself, the focus machine, the graph of quests |
| `client/src/intro/people.ts`, `tock3d.ts` | The people, and Tock (`art/tock.glb`, the model from the mascot redesign: replace the file to change him) |
| `client/src/intro/lens.ts` | The air and the glass in front of the set: window beams, lamp glow, shade where things touch, and a lens that is sharp at one distance |
| `client/src/intro/dressing.ts` | What fills the room: lanterns, pennants, ivy, the counter's clutter. All stamped out many at a time |
| `client/src/intro/inkpass.ts`, `toon.ts`, `light.ts`, `parts.ts` | The pencil, the paint, the light, and the box of shapes everything is built from |
| `client/src/intro/overlay.ts`, `icons.ts` | Bubbles, what people say, the labels, the organizer, the app's screens, the title |
| `client/src/intro/film.ts` | Draws the film at any time `t`. The website and the video file both use it. |
| `client/src/intro/Intro.tsx`, `Player.tsx`, `sound.ts`, `seen.ts` | The website: the question, the player, when it opens by itself |
| `design/intro/voices.py`, `score.py` | The voices, then the music, effects and mix |
| `client/scripts/render-intro.mjs` | The video file, and the check on the words |

## Rules it keeps

- Every spoken line is also written on screen, so it works with the sound off.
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

1. A line: change it in `timeline.ts`, run `voices.py`, copy the length it prints
   into `dur`, then run `score.py <voices> <out>`. To use a person's voice, save
   their WAV over the generated one and run only `score.py`.
2. The site's sound: `ffmpeg -i <out>/film.wav -b:a 128k client/src/intro/art/film.mp3`.
   `novoice.wav` is the same film without the voices.
3. Look at the words on a laptop and a phone:
   `node scripts/render-intro.mjs --check --size 640x360` and `--size 390x844`.
4. The video: `node scripts/render-intro.mjs --audio <out>/film.wav --out intro.mp4`.
5. The organizer on its own is 1:52.8 to 2:38.4 of the film: it starts and ends on a
   bar line, so it can be cut out of the video as it is.

The voices are made by a program (Kokoro, open licence), the music and effects by
arithmetic in `score.py`. Nothing in the film is sampled or licensed from anyone.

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
