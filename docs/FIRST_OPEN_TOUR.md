# The first-open tour: what it does and why

Asked for by the owner on 2026-12-24: a tutorial for new accounts that is
"more animated and dynamic", works in every look, has a page to "pick which
world you want to focus in off vibes", and opens by pitching the app with "those
scary stats of how much time is wasted", using marketing psychology. The code
is `client/src/tour/`; the walk-through to rerun is case 1b of
`docs/NEW_MEMBER_TESTS.md`.

## The screens

| Screen | What happens | Why it is there |
|---|---|---|
| `pitch` | Four published numbers turn over and count up | The problem, in facts |
| `cost` | The member slides to what slips away a day; a year goes dark from January 1, and what half an hour a day would win back glows | The problem, in their own number, with the way out already in the picture |
| `hello` | A messy pile sorts itself into a day; the mascot arrives | The turn: not a flaw in them, a missing plan |
| `world` | The seven lines, picked by mood; the app changes at the tap | A choice of their own, and an easy first step |
| `jot`, `energy`, `plan`, `win` | Their real quests, energy check, plan and first finished quest | Doing it, not reading about it |
| `done` | XP, rank, where things live | An ending worth remembering |

## What the research says, and what we did with it

| Finding | Source | Here |
|---|---|---|
| Frightening messages work better with a doable way out (d 0.43 with one, 0.21 without) and when they ask for a one-time action | Tannenbaum et al. 2015, a meta-analysis ([PMC5789790](https://pmc.ncbi.nlm.nih.gov/articles/PMC5789790)) | Each cost is followed at once by what to do; the ask is one small thing now |
| Committing to a specific plan for an unfinished goal frees the mind of it | Masicampo & Baumeister 2011 ([PubMed](https://pubmed.ncbi.nlm.nih.gov/21688924/)) | The one claim about plans on `hello` |
| People finish more when they have already been moved along | Nunes & Drèze 2006, endowed progress | "1 of 5" starts with a step that takes one tap |
| Having a choice raises motivation | Patall, Cooper & Robinson 2008 ([PubMed](https://pubmed.ncbi.nlm.nih.gov/18298272/)) | The worlds; one is already on, so nobody has to choose |
| People value what they helped make | Norton, Mochon & Ariely, "the IKEA effect" | The plan is made from their own quests |

The last three were taken from titles and summaries, not read in full. That a
cost you work out yourself lands harder than a statistic is our judgement, not
one of these findings.

## The numbers on the first screen

Worded no wider than the source. `client/src/tour/pitch.ts` holds them.

- **8h 15m**: median daily screen time for entertainment, ages 13 to 17 (Common Sense Media census, 2026).
- **47 sec**: average time on one screen before switching (Gloria Mark, UC Irvine). It was about two and a half minutes in her first study.
- **25 min**: about 25 and a half minutes to pick an interrupted project back up (the same interview).
- **33%+**: students report that procrastination takes over a third of their daily activities (Pychyl et al. 2000, cited in Steel 2007). Self-reported.
- **Waking days a year** is arithmetic: minutes a day × 365 ÷ 60 ÷ 16 hours awake.

## Lines it does not cross

New members may be teens with ADHD, so: no invented user counts or
testimonials, no countdowns, no promise that the app wins back a given number
of hours, no blame, the slider's number is not stored or sent, and Skip is on
every screen until the last. Nobody outside has tried this yet: whether it
hooks anyone is for testers to show.

## Changing it

- **The mascot**: name and drawing are in `guide.tsx` only.
- **A new line** is offered by itself, under its own name; give it a mood in `worlds.ts`.
- **Movement** is in `tour.css`, on the line's colour tokens only, and stops under reduced motion.
