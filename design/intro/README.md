# The intro film

A two-minute-nineteen story that is both the pitch and the front door of the
website. A student with ADHD makes a list, plans the day by hand, watches it fall
over, and goes through a portal into the Guild, where the robots sort out groceries,
a levitation exam and a slime farm. Whatever the visitor typed first ("What have
you been putting off?") is in the film, and becomes its first quest.

The look is two of the app's own lines together: **Star Guild** (the robots, the
panels, rose to peach) and **Ring** (the magenta crystals). The three robots beside
Tock are designs that were already in `design/mascots/tock/alternatives/`.

## Where things are

| | |
|---|---|
| `client/src/intro/timeline.ts` | Every cue and every line, with its time. Start here. |
| `client/src/intro/flat.ts` | The ink world: the desk, the list, the day that topples |
| `client/src/intro/world.ts`, `materials.ts`, `sprites.ts` | The crystal world and the guild hall (three.js), and the characters standing in it |
| `client/src/intro/overlay.ts`, `icons.ts` | Bubbles, the robots talking, the plan, the dragon, the title |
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

The voices are made by a program (Kokoro, open licence), the music and effects by
arithmetic in `score.py`. Nothing in the film is sampled or licensed from anyone.
