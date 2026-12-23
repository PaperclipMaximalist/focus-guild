# The guild courier (Tock)

> **Replaced on 2026-12-23** by the 3D Tock in `../tock3d/`. This drawing is no longer in the app; it is kept as history.

## Concept
A small robot runner who carries quests across the guild hall: it holds a fresh quest slip up to the member in one glove and carries the guild's seal at its hip like a lantern, ready to stamp. The head is the brand: a dark glass dome with a pink LED cat face behind the glass, neon outline cat ears (one tip bent over) and a brass headset mic, because a courier takes calls. The body is chibi street gear (a hooded poncho with magenta lining, a cross-body harness, a satchel of slips, cargo shorts, chunky high-tops with glowing soles); it floats on the member's three day rings, and a clock ring behind its head says it keeps the time.

## Design elements (67, in three clusters)
- **Big shapes (10):** glass dome, left ear, right ear with a bent tip, clock halo, poncho (one cloth mass), the guild seal, the pair of chunky boots, ring 1, ring 2, ring 3.
- **Medium shapes (25):**
  - Head and collar: the LED screen behind the glass, the collar, the hood roll, the mic boom.
  - Body: the torso, the chest plate, the shorts, the belt, the harness, the satchel with its flap, the hip pouch, the pauldron, the magenta lining band on both poncho edges.
  - Arms: two ribbed brass upper arms, two elbow caps (counted once), two gauntlet forearms, the gripping glove, the open glove, the quest slip.
  - Legs: the front leg and the back leg.
  - The seal: the maroon knob and handle, and the seal block.
- **Small accents (32):**
  - Ears and head: a brass clip ring on the left ear, the fold shadow, brass ear mounts, inner ear tubes, the mic's lit tip, the mic's brass hub with a pip.
  - Glass: the neck block and dim core seen through it, reflected hall lamps, two warm window reflections, a panel seam.
  - Collar: the clasp and its light, vents and bolts, the guild glyph stamped into the brass.
  - Chest and belt: the chest emblem, the printed "07", the harness buckle, the belt buckle, the belt tag.
  - Legs and boots: the lavender cuffs on the shorts, magenta leg piping, a knee wrap, boot straps with buckles, magenta pull tabs, tread blocks and glowing sole strips.
  - Poncho, satchel and pauldron: the satchel clasp light, the poncho patch, the "GUILD·RUN 07" print, the pauldron hazard stripe.
  - Seal: the seal's ring plate, its magenta ribbon.
  - Halo, rings and face: the halo node and hand, the ring tick marks, blush marks.
- **Clusters:** the face, ears and mic; the chest, harness and belt; the seal with its gripping glove and gauntlet. The calm areas between them are the dome glass, the poncho body, the shorts and the boots' white uppers.

## Palette and jobs
| Colour | Job |
|---|---|
| #120D36 indigo night | the deepest dark: belt, harness, soles, shade |
| #2F2479 courier indigo (shade #1C1552, lit edge #7A68E0) | main: poncho, hood, satchel, seal block |
| #251C55 suit | undersuit and torso; the legs and shorts are one step lighter (#3A2D82) |
| #EFEBFD lavender white | secondary: boots, slips, trim. One step down (#D9D1F7) on gloves, gauntlets and plates, so they do not out-shine the face |
| #E9B24F guild brass (shade #A86F2A, light #FFE7A8) | metal: collar, ear mounts, mic boom and hub, ribbed upper arms, elbows, seal ferrule and rim, buckles |
| #FF3DA8 seal magenta | glow 1: ears, face glow, seal face, poncho lining, piping, ribbon |
| #FFC4E6 LED pink | the face marks themselves, with white catch-lights |
| #79E4FF ring blue-white | glow 2: ring 1, the halo, the soles, rim light |
| #A68DFF ring violet | ring 2 only, so the three rings stay distinct |
| #5B2340 lacquer maroon | the seal's knob and handle only (a nod to the maroon bodies in the reference) |
| #0B0722 ink | line work |

## How it is built
- **The generator.**
  - `courier.js` is one function: `Courier({ pid, face, pose, rings:[a,b,c], sil, light, headOnly, simple, ringsOnly, vb })`. It returns the SVG (viewBox 0 0 512 512).
  - `bake.js` writes `hero.svg`, then `hero.html` with that SVG inline and static, then `sheet.html` with the function inline.
- **Poses are data.**
  - Each pose sets the head position and tilt, the torso lean and turn, and the hip, knee and ankle points of each leg.
  - The arms are set by three points each (shoulder, elbow, wrist): a ribbed brass upper arm, an elbow cap, then a white gauntlet into the glove.
  - The pose also sets the seal's angle and its offset from the fist, and picks one of three poncho shapes (trail, billow, fly).
- **Rendering.**
  - **Cel shading:** two tones with a hard edge. Each block is drawn in shade, then again in base, shifted toward the key light at upper left and clipped to its own shape.
  - **Line:** an feMorphology dilate on the body group gives the heavy silhouette line, and inner lines are thinner.
  - **Materials each get their own treatment:**
    - Brass: a dark reflected edge, ribs and one hard specular band.
    - Cloth: fold core shadows with a lit ridge beside them.
    - Lacquer knob: a soft sheen and a pin highlight.
    - Glass: as below.
- **The glass.**
  - Inside: a gradient body, the LED screen plate, the neck block and core, a magenta spill from the face onto the lower dome and the collar's inner rim, and reflected hall lamps.
  - On top: a two-pane window reflection at upper left, two warm window reflections on the far curve, a fresnel edge (violet on the left, magenta on the right), a panel seam and crisp highlights.
- **Glow.**
  - Each emissive part has blurred copies (9 and 3.6 px) under its crisp core, with a screen blend. The parts are the ears, face, collar light, seal face, piping, lining, chest emblem, soles, rings and halo.
  - The light lands on what is near it:
    - a cyan wash from the rings, masked to the shins, boots, poncho and satchel;
    - cyan rims on the boot toes and the front shin;
    - the face's spill inside the dome and on the collar;
    - the seal's magenta bloom below the fist.
  - `light:true` is the white-ground build: no wide blur and normal blending.
- **Ids for animation.**
  - Parts: `head` (holding `hood`, `ears`, `boom` and `face`), `face-core`, `torso`, `harness`, `pauldron`, `pouch`, `satchel`, `cape`, `cape-front`, `arm-near-upper`, `arm-near`, `arm-far`, `gear` (the seal), `legs`, `halo`, and `rings` with `ring-1`, `ring-2` and `ring-3`.
  - Glow layers, kept apart from the crisp ones: `glow-back`, `glow-rings` and `glow-front`.
- **Weight.**
  - The hero SVG is 68.4 kB raw and 10.5 kB gzipped. It uses 3 blur filters and one morphology pass.
  - In long lists, use a cached PNG or the head-only mark. `simple:true` is the stripped mark for 48 px and below.
- **Rings.** Each ring is an ellipse with pathLength 100: a dim track with tick dots, and a bright arc whose dash length is its fill, with a dot at the leading end. Each ring takes one number.

## What would move in the app
- **Idle:**
  - a 3 s bob on the rings (the body moves 3 px and the rings stay put);
  - the poncho hem swaying, and the seal swinging 3 degrees from the fist like a lantern, with its ribbon trailing;
  - a blink every 4 to 6 s;
  - the ear glow breathing, the mic tip blinking, and the halo hand ticking round.
- **Reactions:**
  - **Quest sealed:** the stamp pose. The courier lunges, the glove drives the seal down face first onto a slip, a magenta flash and rays fire on the impact frame, and the face goes from focused to proud.
  - **All three rings closed:** the cheer pose. It jumps, the poncho billows, the seal goes up high, slips fly, the rings burst with rays, and the face shows stars.
  - **Other moods:** worried when a quest is overdue, sleepy when it is late, a wink on the first quest of the day.
- **Rings filling:** each ring's dash tweens to its new value over 600 ms with ease-out, and the dot rides along. When a ring closes it flashes and its glow pulses once.

## Name
**Tock**: a courier that keeps the time, with the clock ring behind its head. It is short, cute and easy to say ("Tock's got a quest for you").
Alternates: **Postie** (the guild's postal runner) and **Sigil** (for the seal it carries).

## What is still weakest
1. **The rendering is clean vector, not painted.** Line weight is heavier on the silhouette and thin inside. Each material has its own treatment. But it is still crisp SVG: no tapered brush lines and no painted gradients inside the cel shapes. Next to a hand-drawn sprite it reads as tidy vector art.
2. **The legs are short and plain.** The standing leg shows only a short stretch of shin between the shorts and the big boot. The shorts are a dark calm block with one fold, a cuff and a pouch. That is right for a chibi, but it is the least designed area.
3. **Small sizes and the poses.**
   - At 64 px the costume turns to texture. The ears, face, seal and rings carry it, so use the head-only mark at 48 px and below.
   - The cheer and stamp poses still share one torso drawing, shifted by a "turn" offset rather than redrawn.

## What changed in refinement pass 2
The critic's biggest change was the middle of the body, from collar to belt, rebuilt as three separate, readable things: poncho, arms and stamp. All of it was done by redrawing. The previous state is kept in `prev2/` (before this pass) and `prev3/` (the half-way state this pass started from).

- **Stamp (C1).**
  - It is now a squat rubber stamp seen from the side: a maroon lacquer knob and short handle that look nothing like the arm, a brass ferrule, a flared indigo block with the guild-ring plate, a brass base rim, and a glowing seal face underneath.
  - It hangs from the near fist like a lantern, knob above the knuckles and face down. The glove is closed round the handle. The stray brass crescent is gone.
  - A small magenta ribbon is knotted round the ferrule for charm and movement.
  - The glow pass for the seal face was drawing in black (no fill) and so showed nothing. It now glows and casts a bloom below.
- **Poncho (C2).**
  - It is one cloth mass from the hood over the far shoulder to a scalloped, lavender-trimmed hem, with fold core shadows and lit ridges.
  - The magenta lining shows as a band turning over along both edges, the front opening and the outer edge. The lip-shaped lifted corner is redrawn in all three poncho shapes. The satchel tucks under the poncho.
- **Arms (C4).**
  - Each arm is now a ribbed brass upper arm, a brass elbow cap with a dark hub, and a short, chunky white gauntlet with an indigo band and a magenta light strip, going into the glove.
  - The near arm bends at the side, and its forearm points forward to the fist that carries the seal. Arm, handle and hose no longer blur into one noodle.
  - In the stamp pose the fist drives down on top of the knob, and the seal face hits the slip at the moment of impact.
- **Far-side knot (C3).** The gloves, gauntlets and chest plate are one value step down (#D9D1F7). The slip is smaller and held up and away. The hazard tag is gone from the satchel.
- **Rendering (C5).**
  - Dashed stitching is cut from the soles (now tread blocks with a lit edge) and from the satchel (now one solid seam). The patch keeps its stitches.
  - Brass, cloth, lacquer and glass each get their own treatment, as listed above.
- **Glass and light (C6).**
  - The two-pane window reflection is brighter, and two warm hall-window reflections are added on the far curve, like the reference domes.
  - The cyan wash from the rings is stronger. Its mask now starts below the shorts, so it no longer lights the shorts through the cloth.
- **Legs (C7).**
  - The legs are a lighter indigo.
  - The magenta piping now starts at the shorts hem; before, it glowed through the shorts.
  - The cyan rim sits on the back edge of the shin, above the boot, instead of crossing the cuff like a scratch.
- **Ears (C8).** Each ear has a dark body inside its neon trim, with brass mounts at the base. The bent tip is a small soft flap with its own shadow, and it is no longer flooded by the wide glow.
- **Silhouette (C9).**
  - The near arm and the seal now stand clear of the torso, with negative space between them, and the silhouette shows the slip arm, the ears and the seal.
  - The 48 px, 32 px and app-icon marks use the `simple` build: fat ear tubes, big eyes, and no blush or small parts.
- **Stamp pose (C10).** The flying poncho streams low behind the body, below head height, with the lining band instead of the claw-shaped corner.
- **Fin (C11).** The crest fin is gone, and the crown of the dome is a calm area. The guild glyph is stamped into the collar instead. In its place, new gear that says what the courier does: a brass headset mic boom on the near side, with a lit tip.

The pass took eleven rounds of photograph, look and fix on the hero (full frame plus 2x crops of the head, mid-body and seal), then rounds on the two poses and the sheet.

## 2026-12-05: the ears are off on the main page

The owner, on seeing Tock live on Today: "make the mascot not have those overly
attention catching ears on the default page cuz it looks like a catgirl and is
kinda out of place, it's good just not for the main page". The app's copy of
the drawing (`client/src/components/mascot/courier.ts`, `tockMark.ts`) has
an `ears` option, default on. Today turns it off for the figure and for the
small head mark: each ear mount then carries a low dark sensor stud with one
cyan light, and the magenta ear glow is left out. The sheet here and every
other page keep the ears. `courier.js` in this folder does not have the
option; add it there too if the sheet is ever re-baked.
