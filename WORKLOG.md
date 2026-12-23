# Focus Guild — Work Log

Rebuilt on 2026-09-13 from three sources, because the repo has no changelog:

1. **Git history.** 33 commits, 2026-05-23 → 2026-09-13.
2. **Claude Code session transcripts** (`~/.claude/projects/...focus-guild/*.jsonl`). These have real timestamps for every prompt, tool call and reply. They only survive from **2026-05-31 14:58** onward. Claude Code deletes transcripts after ~30 days of inactivity, so the May 17–23 sessions are gone.
3. **File modification times** plus the phase log in `FocusGuildInstructions.md`. These are used to rebuild the days before git and before the surviving transcripts.

All times are Pacific (Vancouver).

---

## Totals at a glance

| | |
|---|---|
| Calendar span | 2026-05-17 → 2026-09-13 (**119 days**, ~17 weeks) |
| Working days / sittings | **16** (plus 2 tiny blips: a 1am approval click on Jun 7 and an interrupted prompt on Jun 13) |
| Commits | **52** by 2026-09-25, all on `main` and live (33 when this log was first written on Sep 13) |
| Lines added / removed | **+29,400 / −3,780** (lockfiles excluded; +36,185 / −3,793 including them) |
| Codebase now | ~21,700 lines of TS/TSX across 123 files, 16 test files (192 tests), 7 DB migrations, 11 pages, 38 components |
| Prompts sent (surviving transcripts) | **~57** (plus an unknown number in the deleted May sessions) |
| **Hours, measured in-session** (May 31 pm → Sep 13) | **8.8 h** (7.3–11.0 h depending on idle threshold, see method) |
| **Hours, reconstructed** (May 17 → May 31 am) | **~15–16 h** |
| **Total hours in sessions** | **≈ 24–25 h** |
| **Human time directing + designing** | **≈ 37 h** (range ~25–55 h), see "The human side" at the bottom |
| **Whole project, wall clock** | **≈ 47 h** (24 h in sessions + ~23 h of human work outside them) |

### Hours by day

| Date | Day | Time window(s) | Hours | Source | Headline |
|---|---|---|---|---|---|
| 2026-05-17 | Sat | ~13:00 – 19:00 | ~6.0 | file times | Prototype → full-stack foundation, Phases 2–6 |
| 2026-05-18 | Sun | ~12:30 – 15:30 | ~3.0 | file times | Phases 7–9: persistence, achievements, auth, timer, Rescue |
| 2026-05-23 | Sat | ~12:00 – 18:05 (gappy) | ~3.5 | file times + git | First commits, sub-quests, Settings, AI scaffold |
| 2026-05-31 | Sun | ~11:30 – 14:58 | ~3.0 | file times + git | Railway deploy fight, real Clerk auth |
| 2026-05-31 | Sun | 14:58–15:33, 18:47–20:25, 21:41 | 2.2 | transcript | Feed redesigns, broken prod, scheduler rewrites #1 + #2 |
| 2026-06-03 | Wed | 21:10 – 21:31 | 0.35 | transcript | "What next" → cleanup refactor |
| 2026-06-04 | Thu | 15:59–16:15, 22:35–23:20 | 1.0 | transcript | Real-world testing → timezone fix; safety checkpoint |
| 2026-06-06 | Sat | 13:51 – 14:08 | 0.3 | transcript | Scheduler rewrite Phase A |
| 2026-06-08 | Mon | 09:31 – 09:38 | 0.1 | transcript | Phase B |
| 2026-06-12 | Fri | 06:57 – 07:35 | 0.65 | transcript | Phase C |
| 2026-06-16 | Tue | 13:09 – 13:24 | 0.25 | transcript | "Use all your brainpower" → juice/theming/palette/trophies |
| 2026-07-01 | Wed | 17:16 – 17:36 | 0.3 | transcript | Audit + scheduler fixes, commits of Jun 16 work |
| 2026-07-12 | Sun | 00:31 – 02:15 | 0.3 | transcript | Algorithm math deep-dive, Up Next, quick-add NL |
| 2026-07-14 | Tue | 12:08 – 12:42 | 0.55 | transcript | Handoff doc, visual QA session |
| 2026-08-16/17 | Sun→Mon | 23:26 – 00:46 | 0.7 | transcript | Local no-account version; discovered server was down |
| 2026-09-12 | Sat | 03:37 – 05:26 (+06:31) | 1.8 | transcript | Railway billing restore, Tracker + CAS, server and client |
| 2026-09-13 | Sun | 04:08 – 04:21 | 0.2 | transcript | Migration applied, docs; vision write-up + this log |
| | | | **≈ 24.3** | | *(totals above stop here; the rows below are an addendum)* |
| 2026-09-13 | Sun | ~17:30 – 19:50 | ~2.3 | commit times | Plan written; launch (scheduler revamp live); presets, Chronicle, calendars + inbox |
| 2026-09-18/19 | Thu→Fri | ~23:30 – 01:10, ~19:30 – 19:50 | ~2.0 | commit times | Ask the Guild, MCP, PWA, plan feed; second deploy; quest import |
| 2026-09-24 | Thu | ~20:30 – 22:45 | ~2.3 | commit times | Scenario lab; scheduler overhaul; Not Today fix |
| 2026-09-25 | Fri | ~12:00 – 13:35 | ~1.5 | commit times | Plan insights, self-correcting estimates; third deploy |
| 2026-09-26 | Sat | short | ~0.3 | — | Docs brought up to date for a new chat |
| 2026-09-26 | Sat | ~12:15 – 14:30 | ~2.2 | tool timestamps | Population lab; scheduler deadline-safety fixes |

**By month (in-session):** May ≈ 17.7 h · June ≈ 2.7 h · July ≈ 1.2 h · August ≈ 0.7 h · September ≈ 2.0 h.
Most of the hours went into May, the "build it" month. After that the pattern changes to short, high-leverage sessions: a big spec gets pasted, Claude builds, you review and test.

---

## Day-by-day log

### Sat 2026-05-17 — Day 1: from prototype to full stack (~6 h)
Rebuilt from file timestamps; the phase log lists Phases 2–6 as done this day.
- **13:18** `FocusQuest.html` saved into the project: the hand-built "FocusQuest — ADHD Productivity RPG" prototype, 60 KB, with the dark purple/gold look. (It may have been made earlier and copied in at this point.)
- **14:15** Vite + React client scaffolded. **14:27** Prisma server set up.
- **15:29** First version of the spec, `FocusGuildInstructions.md` (12 KB, "Project Bible"), written in the parent folder.
- **15:05 – 16:06** Phase 2 core logic, each with tests: `priority.ts` (priority score + mood modifier), `xp.ts`, `streak.ts`.
- **16:47** First DB migration (`init`) against Neon. **16:53** achievements seed.
- **17:00 – 17:27** Phases 3–4, client plus the UI port from the prototype: user/check-in stores, CheckIn page, LevelBadge, `levels.ts` (Foggy Brain → Legendary Quester), StatsRow, FAB, WeekChart, DeepStatsPanel, CompletedSection, confetti, LevelUpSplash.
- **18:22 – 18:54** Phases 5–6, the first auto-scheduler: pure module (edits, preferences, planner), Quest→Task adapter, daily filler, tests. Schedule REST API, first Guild Feed timeline.
- End of day: ~97 server tests passing.

### Sun 2026-05-18 — Phases 7–9 (~3 h)
- **~13:39** Migration: scheduler fields on Quest (tediousness, category, preferredHour, chunk sizes, setupCost, urgency multiplier) plus recurring quests. MiniCalendar, QuestModal rewrite with an "Advanced" section, drag-and-drop in the feed.
- **14:58** Migration: schedule block persistence, so restarts stop wiping the schedule. **15:07** `persistence.ts` + tests.
- **15:11 – 15:18** Achievement unlock pipeline (`evalAndUnlock`), achievements store, badge toasts, DailySection for recurring quests.
- **15:21** Migration: `spinCount` → Spin the Wheel + Chaos Agent.
- **15:23 – 15:24** Focus Timer (persists across refresh, pause/resume, overrun mode) and Rescue Mode page.
- Auth middleware (Clerk token or dev fallback).
- End of day: 112 server tests.

### Sat 2026-05-23 — Into git (~3.5 h, gappy)
- **12:09** InfoTip component. **15:38** End-of-day reflection banner.
- **16:41** `1f51d58` **Initial commit: Focus Guild — gamified ADHD task manager** (110 files, ~20k lines incl. lockfiles).
- **17:06** Migration: per-user scheduler settings.
- **17:10 – 17:48** QuestCard/QuestDetail updates, AI decomposer (`ai.ts`), `vercel.json`.
- **18:02** `c8b053f` Sub-quests, Settings page, AI Decomposer scaffold, deploy config (+1,823 lines).

### Sun 2026-05-31 — Deploy day, broken prod, and two scheduler rewrites (~5.2 h, biggest single day)
**Morning (rebuilt from git and files, ~3 h)**
- **11:49** `DEPLOY.md` written.
- **12:18 → 12:51** Four commits in 33 minutes fighting Railway's builder over Node 22 / Prisma 7: `engines` field ignored → `nixpacks.toml` ignored → `.nvmrc` ignored → gave up and **switched to a Dockerfile**, which worked.
- **14:31** `e0a54a8` **Real Clerk sign-in/sign-up** + XP-over-time chart on Stats. **14:33** script to move the dev account's data to your real Clerk user.

**Afternoon/evening (transcript, 2.2 h)**
- **14:58** Asked for a cleaner, shorter Guild Feed UI with a dropdown. Asked how to log back into the dev account, then asked for a set of test tasks.
- **15:18** Asked for a paste-in bulk import of formatted test quests. **15:27** Redeploy.
- **18:47 – 19:30 🔥 Production broke** after the bulk-import feature: active quests disappeared, and new accounts couldn't add a single quest. Hard refreshes and redeploys didn't help, and there was confusion between two Railway services ("gregarious creativity" was the working one, "lucky motivation" kept crashing). Import removed, working again by 19:38.
- **19:11** `cf60fcc` compact card UI, planning modes, priority tiers. **19:19** `dbf3b2b` null-deadline fix.
- **19:38 – 19:53** Feed UI redesigned twice. "That version looks horrendous to me," so you asked for something attention-catching, colourful, with blocks proportional to their length → `51eef24` time-grid timeline, then `1aaa588` stacked vibrant timeline with break dividers + now pill.
- **19:56** "Look into the math and generate a true feed creation algorithm" → **20:03** `628981e` scheduler rewrite #1, task-first greedy allocator.
- **20:09** "Don't even have any hard coded breaks": empty feed, generated live. **20:16** Min/max sitting time (no session under 20 min or over 3 h).
- **21:41** `6c401b7` scheduler rewrite #2: insertion-based planner, energy meter, drop "crush mode".
- 12 commits this day.

### Wed 2026-06-03 (0.35 h)
- **21:10** "What next to improve" → **21:31** `c7a7ab3` refactor: consolidated calendar components, deduped date helpers, removed dead scoring code (−573 lines).

### Thu 2026-06-04 — Dogfooding (1.0 h)
- **15:59** *"I tried the app myself and 2 glaring issues came up"*: there was nowhere to set working hours, and it couldn't generate a schedule for the same day.
- **16:07** `2486ca5` timezone-aware day boundaries (day math was running in server time, not yours) + round-robin variety.
- **16:13** Asked for a write-up of what the scheduler should achieve, to plan big revisions.
- **22:35 – 23:20** **Safety checkpoint** before the rewrite: tag `pre-revamp` at `2486ca5`, branch `scheduler-revamp`.

### Sat 2026-06-06 — Scheduler revamp Phase A (0.3 h)
- **13:51** Pasted a long spec, "rewrite the Focus Guild scheduler for variety + energy-aware pacing" (drafted outside Claude Code). **13:55** "try to make the perfect scheduler system."
- **14:01** `455acba` Phase A: rebuilt `placementScore` with proper normalization.
- (Jun 7, 01:11: a one-minute approval click.)

### Mon 2026-06-08 — Phase B (0.1 h)
- **09:30** `030c5c8` budget → construct pipeline; round-robin replaced with **beam search**.

### Fri 2026-06-12 — Phase C (0.65 h)
- **06:58** "Hello Fable 5, I want you to design, think and revamp the new, stronger, perfect autoscheduler."
- **07:30** `817669e` Phase C: minimal-perturbation reflow, explain wiring, config cleanup (+920 / −826).

### Sat 2026-06-13 (blip)
- **15:56** Sent "Use all your brainpower… fix the website UI and add anything awesome", then interrupted it.

### Tue 2026-06-16 — The juice pass (0.25 h)
- **13:09** Re-sent the "use all your brainpower" prompt. 14 files written in this window: synthesized SFX + haptics, rank-driven theming, Ctrl+K command palette, Trophy Room, streak heatmap. (Committed on Jul 1.)

### Wed 2026-07-01 (0.3 h)
- **17:16** "Look into all of these aforementioned problems… and the imperfect algorithm."
- **17:19** `87df514` juice engine, rank theming, command palette, trophy room, heatmap (+1,069).
- **17:35** `be67ea7` gap-aware adjacency, urgency bounds, explain variety, live check-in.

### Sun 2026-07-12 — Late-night math pass (0.3 h in session, 00:31 → 02:15 wall clock)
- **00:31** "Look into all the details from the mathematical algorithms base…"
- **01:20** `f5ab149` budget capacity math (kills phantom shortfalls), `preferredHour` restored as a real term, **Up Next card**, **natural-language quick-add**.
- **02:08** "Make the UI perfect."

### Tue 2026-07-14 — Handoff + QA (0.55 h)
- **12:09** Updated the markdown so a new chat could pick up; generated the opening prompt for it.
- **12:15** New session: visual QA + planned deploy of `scheduler-revamp`.

### Sun 2026-08-16 → Mon 08-17 — Local mode + outage discovered (0.7 h)
- **23:26** Asked for a local version "with everything I have but without accounts and website hosting."
- **00:09** Discovered the hosted server was down because a free trial had expired.

### Sat 2026-09-12 — Service restore + Tracker/CAS (1.8 h in session, 03:37 → 06:31)
- **03:37** Worked out what had expired (Railway free trial). **03:48 – 04:03** Upgraded to Railway Hobby and fought the numeric-only postal-code field (Canadian code). A placeholder got past it, and the real address went on the next page. Server back up.
- **04:09** `eef511a` nested-button fix + quest tags typing. `e26a3a3` `.env.local` override for account-free local runs.
- **04:15** Pasted the four-part build spec: Tracker page, editable presets, CAS mode, markdown download.
- **04:27** `ad17644` tracker data model, presets, markdown interchange (+1,465).
- **04:32** `c7a9f46` CAS projections + tracker API (+1,164).
- **04:46** `50e1533` docs.
- **04:54** Asked for an improved handoff prompt. **04:59** New parallel session for the client build.
- **05:02** `48aa112` tracker next action → scheduled Quest.
- **05:25 – 05:26** `83cffb4`, `16a9cad`, `95723b0`, `8e2a26c`: the whole tracker/CAS client (API layer, page, parking lot, decision log, coverage matrix, balance, reflections, interviews, presets editor, markdown export/import). About +3,800 lines.
- 11 commits, the most productive hour-for-hour day of the project.

### Sun 2026-09-13 (0.2 h)
- **04:09** "continue" → migration applied to live Neon via the HTTP driver. **04:10** `22342fd` docs.
- **04:17** Vision write-up, then this work log.

---

### Sun 2026-09-13 (evening) — Plan, launch, Phases 1–3 (~2.3 h)
- Asked for a plan: strong tracker presets, what hadn't launched, bringing in Google Calendar / Teams, an AI-readable log and a "permafile". → `PLAN.md`.
- **Launch.** 22 commits had sat unmerged since June (16 never pushed). Fixed tracker codes being reused after deletes, moved AI to `claude-opus-5`, merged, deployed (`32a8e38`).
- Phase 1 `748a591`: preset packs and add templates. Phase 2 `ec5d8b9`: Chronicle, permafile and AI bundle, plus a real security fix (any user could edit or delete anyone's quest by id). Phase 3 `37a0987`: ICS calendars and the `/inbox`, with a reflow bug found by its test (meetings synced after planning sat under work).
- A parallel session did Lucide icons, the duck mascot and the "devcave" theme.

### Thu–Fri 2026-09-18/19 — Phases 4–5, PWA, second deploy, import (~2 h)
- `6a80606` Ask the Guild; the inbox token became one personal access token. `e298035` MCP connector. `870ecb0` PWA (icons drawn by a script). `a1c00eb` plan published as an ICS feed.
- Deploy #2: all seven commits live, migrations applied cleanly on Railway.
- `084890f` quest import from pasted text (verified live, test data cleaned up). `95daa53` first client tests; inbox limiter leak fixed.

### Thu 2026-09-24 — "Does it feel like the vision?" (~2.3 h)
- Built `server/scripts/scenario-lab.ts` (`npm run lab`): realistic IB-student weeks through the real pipeline, graded against the Bible. **16 findings.**
- The big ones: work shredded into 3–17 min slivers; the beam preferred empty evenings to chores (14 chores → 53 of 205 min placed, falsely infeasible); `breakPolicy` never used (4 h straight was normal); an email due tomorrow lost its slot to an essay due in 12 days; false shortfalls for anything due past the 7-day window; reasons unrelated to the facts, and raw JSON in the Feed; heavy work pushed to 20:00; **"Not Today" permanently hid quests.**
- Fixed in `4e7de29` + `d3f3e50`. Lab: 16 → 4 defensible findings; 233 tests.

### Fri 2026-09-25 — Insights and real estimates, third deploy (~1.5 h)
- `5688211`: the Feed now says what the plan couldn't (overdue quests, routines crowding out quests, undated backlog pace, a working-hours suggestion from the calendar). The focus timer finally records real time, and finished quests calibrate future estimates.
- Deploy #3: everything live. 242 server + 10 client tests.

### Sat 2026-09-26 — Handover
- Bible "Current Build Phase" rewritten as a current-state page; PLAN.md rewritten as the living roadmap; scheduler README and design doc updated to the overhaul; DEPLOY.md and memory refreshed.

### Sat 2026-09-26 (afternoon) — Population lab (~2.2 h)
- "Stress test the algorithm with many simulated people and their lives." Built `server/scripts/population-lab.ts`: seeded people across 11 archetypes and 15 timezones, each plan graded against an EDF / Moore–Hodgson oracle, then each person lives a week with skips, overruns and surprise quests; a perfect-follower run separates planner misses from human ones.
- Found (old code, 2 000 people): free time left idle while a deadline was short for 35% of people; a hopeless quest taking a finishable one's slot; replans unable to move later work after a skip; quests that overran their estimate vanishing from the plan; the check-in cap landing on tomorrow when opened after hours; routines clipped to 60 min, forced into quest hours ("morning meds" at 15:20) and lost when their slot was taken; HIGH quests lending their time and never getting it back; light days always starting at the first free minute (night owls working at 13:30); the Feed never replanning on a new day.
- Fixed: triage, reconcile (swap / fill / payback), replan deadline release, overrun floor, today-only check-in cap, long breaks in capacity, sliver folding, EDF guard for intra-day deadlines, focus window, chronotype setting (Settings), routines at their own hour and full length with nearest-slot placement, routine top-up on replan, Feed replans on the first open of a day.
- Result: deadlines met 43.0% → 57.4%; a perfect follower gets 89.3% of the best possible (was 68.4%; 97.5% with exact estimates). 256 server + 10 client tests (11 new, 5 of which fail on the old code). Not deployed yet.

### Sat–Tue 2026-10-03 → 10-06 — The agent team (hours not measured; most of it was agents running in the background)
- "Make a director agent, multiple coder agents and multiple tester agents, and test until the scheduler is really improved." The main session directed; each coder worked in its own git worktree; every branch was merged one at a time and re-measured before the next.
- The first launch (seven agents at once) hit the usage limit within the hour; so did the second batch of three. What worked: two at a time, a tight brief, commit after every step, resume from the saved worktree. One network drop and one stalled agent were recovered the same way.
- Tester 2 (the user's advocate) read ~20 people's weeks in full and found what the metrics missed: days made of 25-minute fragments, a "first push" label on every replanned block, reasons that were false in a quarter to a half of plans, the reason line invisible on tiles (it needed a 70-minute block), and no way to act on the "won't finish" banner. Tester 1 built a fuzz lab: 31 000 planning calls, no crash, ten real bugs with minimal repros.
- Merged: hours past midnight; estimates learned from the first finished quest; quest sessions and whole sittings; replans that survive a day; reasons written from the finished plan; the banner with tap-to-apply choices; fuzz fixes (unique ids, late and orphan pins, NaN moves). The director fixed the tile, a pace measure for work not due this week (to check that a 14% drop in hours worked was only the "never done for today" extra), a planner crash found by the final check on a fresh seed, and the fuzz judge.
- Result on seed 7 (1 000 people, returning users): deadlines met 59.0% → 64.2%; a perfect follower at 94.4% of the best possible (was 90.1%); same quest picked up 3+ times a day 33% → 6%; 8+ switches a day 19% → 5%; finishing the last block adds more work 45% → 1.5%; false reasons ~50% → 0. Night-shift workers: an empty plan → 70% of deadlines met. Tests: 332 server (+1 expected fail) and 16 client. Checked in a browser at phone width (Settings picker, Feed tiles with reasons), then deployed.
- Not finished, parked on branches: max-session cap, untimed routines and meals, learning the energy curve, and the no-change replan (cause known). See PLAN.md.

### Tue–Thu 2026-10-06 → 10-08 — Follow-up round (one session, no agents; hours not measured)
- Worked the handover list in order, each step through all three labs before and after.
- **Max session**: the parked fix held in the labs (population lab unchanged; fuzz 7.4% → 1.1% of cases) and was merged. Its whole-minute clock had two side effects the fuzz lab caught: a quest due later the same minute lost its warning (fixed), and the judge counted the last seconds of a block in progress (judge aligned).
- **No-change replan**: instrumented both labs to tally what a second replan adds. Not one cause but two: rests after kept blocks, and a budget that hands long-term work one more sitting per pass. Four variants measured. The one that works (rests kept, breaks yield to a meetable deadline, passes repeat until stable) takes the invariants to 0 and `no-break after a replan` from 55% to 16%, and costs half a point of deadlines met, because the lab's people don't tire. Over the limit, so it is parked on `replan-keeps-breaks` for the owner to decide.
- **Routines**: one time of day for a routine with no hour; it steps aside for a deadline the plan is short on. Deadlines met 64.2% → 65.2%.
- **Meal gap**: 30 minutes kept free at midday. `no-meal-gap` (new lab check) 16.9% → 0.2% of people; deadlines met 65.2% → 65.0%.
- `/health` reports the running commit. The planner crash of `e8809fd` reduced to a two-quest repro: any quest with a fractional number of minutes left (every learned estimate) and a later-due quest on the same day.
- Result on seed 7 (1 000 people): deadlines met 64.2% → 65.0%; a perfect follower 77.5% → 79.1%, 94.4% → 95.0% of the best possible. Fresh seeds, never used for tuning: seed 88 (600 returning users) 64.1% → 65.3%, seed 41 (600 new users) 57.2% → 58.4%, night-shift workers 69.9% → 71.3%; no crashes. Tests: 348 server, 16 client. Not deployed.
- Another session was editing the same checkout (quick-add grammar, quest import). Its files were left alone; commits here are by explicit path.

### Tue 2026-10-06 (evening) — UI refresh (≈2 h, one session, branch `ui-refresh`)
- "This website UI still sucks and screams vibe coded." Screenshotted every page at phone width and Today at desktop width, critiqued them against Things, Todoist, Linear and Structured, then rebuilt the parts every screen shares.
- What was wrong: every item its own bordered box; Today opened with five stat tiles of zeros; six colours and five controls on each quest card; monospace page titles; six bottom tabs stretched across a 1280 px monitor; a header on three pages and none on the rest; the duck and the add button floating over content.
- What changed: sidebar on wide screens and five tabs on phones; one slim top bar with the duck in it; Today leads with the next action and a short list; quests, routines, completed and overdue as rows in one surface; the Feed as a time rail with capped heights and outlined routines; the quest editor as a bottom sheet with one-tap deadlines and a three-button priority; softer borders, larger radii, headings in the reading face; arrow and tick glyphs replaced with icons. Rules written into the Bible.
- Done in a separate worktree because a second session was committing scheduler work in the main checkout at the same time.

### Thu 2026-10-08 — Design research, then the craft pass (≈2 h, branch `ui-refresh`)
- The owner rejected the refresh too ("looks horrible and vibe coded") and asked for research on what good app design is before any new look. Read Vercel's and Rauno Freiberg's interface guidelines, "Family Values", Refactoring UI, Emil Kowalski on motion, and write-ups of the tells of generated interfaces. The finding that mattered: the tells are not a colour, they are undecided defaults and missing behaviour.
- Audited the client against that list: 19 font sizes with 31 uses under 11 px; 11 browser `confirm()` boxes; "Loading…" as plain text on six screens; several accent-filled buttons per view; hover styles and 22–32 px targets on touch; `transition: all` in eight places; a pop-in that grew from a dot; a can't-connect screen that told the user to run `npm run dev`.
- Fixed all of it: one type scale; delete with Undo and arm-then-fire instead of confirm boxes (unit-tested); skeletons; a plain-language error screen with Try again; one accent per view; the tick answers instantly; touch targets, tap and hover behaviour; one easing curve; page titles per route. The rules are in the Bible → "Craft checklist".
- Four candidate looks were mocked up first (Daybook, Departures, Guildhall, Margins); the owner liked the last three. They come next, built on this pass.
- Later the same day the owner chose: dark only, Departures, "some train in the rainy night animations", and yes to the new words. Built: the Departures theme (navy, board white, signal yellow; Barlow Condensed, B612 Mono, Atkinson); Route and quest lists as board rows with a true status word (On time, Boarding, 3d late), unit-tested; a yellow sign with a clock that flips on the minute; the night platform on Today, where a train waits while a block is boarding and leaves when a quest is completed, with an off switch; and the route vocabulary across every label (Feed → Route, Replan → Reroute, Rescue → Stragglers, Tracker → Expeditions, Check-in → Fuel check, Stats → Mileage, Chronicle → Logbook…), labels only.

### Fri 2026-10-09 — Lines: five journeys from the owner's reference stills (≈4 h, branch `ui-refresh`)

- The owner brought 25 stills from the "Infinite Journeys" montage, each described by Gemini (palette, borders, mascot, what to drop), and asked for "one smarter executive officer agent" directing several Sonnet coders in batches.
- What the stills share became the rule: a seat by a window, a table in front, somewhere else going by outside. Grouped by the world outside the window into five lines rather than 25 near-identical palettes.
- Built first, by the director: the engine (`client/src/lines/`: the scene's canvas, pausing, reduced motion and the visitor's comings and goings are shared; a line only draws), a picker in Settings, the contract, a checker (`npm run line:check`), and a screenshot harness (`npm run line:shoot`) that drives headless Chrome over its debugging port, answers the API from fixed sample data and pins the clock, so coders can see their own work and nothing touches the database. The Night Line is the old look moved into that shape.
- Then four Sonnet coders, two at a time, one line each, four files each, in their own folders. Each got a written brief with the decisions made; each was sent back once with numbered corrections from the pictures (the first whale read as an eel, the first shuttle as a railway carriage, a "quests done" row as carousel dots, a 5 px mark before section labels as a stray character in thirty places).
- All five pass the checker; typecheck, lint on the new code, the 26 client tests and a production build are clean. Reviewed as posed stills and a short live run each; not watched in motion for long, and not on a real phone. Gallery for the owner to choose from: https://claude.ai/artifact/KWThCeaU1vBQwErydtjx9f
- Found on the way: the local API server had lost its database connection after a day of running, which is what made the harness answer from sample data instead.

### Sat 2026-10-10 — Lines deployed, rejected as recolours, rebuilt (≈5 h, branch `ui-refresh`)

- Morning: the owner said "just deploy these to start". `ui-refresh` was merged with main's scheduler round and pushed (`91edada`); server and client verified live.
- The owner's verdict on seeing it: "I don't want it to be this plain … it's just a different colorway each time … bring the app's vibes to life". Looking again at the stills at full size settled why: they are dark cabins around bright, colourful views with the cabin's own things in front, and the first contract had asked for dim, empty views.
- Rewrote the contract around one test (name the line with the window covered) and extended the engine: scenes in four layers (two painted once, so texture is free), a charm in the sidebar, a backdrop behind the page, and new border hooks. Rewrote all five briefs, each around a single still.
- Five Sonnet coders, two at a time. Both of the first pair were cut off by the account's usage limit an hour in; their scene files were on disk, so they were resumed with what was left to do. Every line passed review on its first full report, with small fixes: this time the briefs named the colours, the objects and the composition instead of asking for restraint.
- Added `npm run line:shoot <id> live` after noticing the posed stills never run the moving code: all five run with no errors at full frame rate.
- A backspace character had got into one of the checker's patterns from a Python heredoc (the trap already noted in this log); found when a coder reported a note that could not be true.
- The owner on the cabins: "I don't need a picture header exactly but I need small elements to be incorporated around the UI, I mean the borders, symbols, small pictures that are unique, maybe borders that aren't a single line and have more style." So a third pass the same day: `ornaments.ts` per line (three nine-slice frames, two trims, five small pictures), painted on small canvases, turned into CSS variables by `lines/dress.ts` and placed by one block of `index.css`, so every page wears them. Five more coder runs, two at a time, each to a written kit in `design/lines/ORNAMENTS.md`; all five passed on their first report. A `kit-2x` sheet in the screenshot tool shows every piece at twice its size. Hand-built boxes on older pages get the same frame through one selector, so no page had to be edited.
- The owner on the kits: "they all still look kinda the same. I don't want a random image to fill space I want texture and pattern, look back at the inspiration images and see what they had, small animations as well." Looking at the stills again, at full size: every surface in them is a material, and ours were flat boxes in five tints. Fourth pass: `texture.ts` (tiles for panels, the sidebar and the accent), `wall.ts` (a live canvas over the sidebar, replacing the object that stood there), frames-and-seconds on any ornament, and bolder colours and backdrops. The director built the shared layer and the whole Timber Line first (boards on a log wall, a buttoned red bench, fairy lights that twinkle, a leaf that turns), then briefed two coders for Ring and Salvage. Both hit the usage limit after their surface tiles. The owner asked for what existed to be deployed as it stood.
- Every element filled with the surface colour takes the panel tile, whether by `.panel`, a utility class or an inline style; the last needs `!important`, and the sidebar's own tile needs it too in order to outrank that.
- 2026-10-11. The owner, after the deploy: "right now it's a pixely video game style instead, don't remove these ones, but identify one space themed and one fantasy themed UI and really look into the picture in the doc to capture the style and create a space guild theme and a fantasy guild theme. Since the thing is called focus guild, make it have a guild ish design with sci fi/fantasy elements." The pixel look came from the rule "drawn, not rendered" (flat colour, stipple, half-pixel rects), which I had written; the stills are soft, lit and glossy. So a line can now declare `finish: 'painted'` and use gradients, glow and its own display face. Chose still 21 (cathedral city, banners) for fantasy because it is already dark and already has banners, and still 4 (orbital lounge) for space because it has patches, a flag and the most distinctive surfaces. Wrote both lines directly rather than through coders: Spire Guild and Star Guild, about 2,300 lines. Guild pieces in each: a badge (shield, mission patch), a banner or flag with the guild's device, alive in the sidebar, and rank-like marks.
- Same day. Two bugs from the owner's screenshot: Route rows showing a dash (the planner places steps and stragglers, the client only knew open main quests; the plan response now carries its blocks' quests) and the block card running the full window under the sidebar (a phone sheet at every width; now a centred card on wide screens). Deployed with the guild themes as `504a615`.
- Same day. "Now it's not routing all the stuff, like the schedule just ends at 8:35 … make the available time a slider … always fill the time available … always add 5 minutes between each quest." The scheduler paced work across days and rested by a policy, on purpose; both are now off for every user through three config fields (`gapMin`, `fillDays`, `todayEndsAt`), with a packing pass (`pack.ts`) that makes the gap and the fill exact, and a slider on the Route and Today. Kept as config rather than new defaults so the library's 206 existing tests and three labs still describe the paced mode; the cost is that the labs do not grade what the app now runs. A randomised test found two real faults in the first packing pass (a block left outside its stretch was packed over; two blocks arriving touching kept no gap), both fixed before anything shipped.
- 2026-10-12. "Add in a large 30 minute break every roughly 2 hours but make that appear like a quest slot but in a different color and make the in-between time and auto-scheduled breaks an adjustable amount of time in the menu, make the scheduler flexible enough to be used for any amount of time over 1.5 hours, and also make the tasks rearrangeable by dragging, then check for bugs." The packing pass became the place timing is decided: it lays every unpinned block out again in order, with the gap, the break when earned, cuts at fixed blocks, and carry-over. That made dragging a matter of changing the order. What the checking found, all fixed before commit: a break left with no quest after it when the next block could not be cut; a break measured from now instead of from the work already done; a four-minute crumb block after a replan; available time set after midnight cancelling that day's working hours; a break starting a gap late after a sitting under way; a dragged block that ran past the end of a short day being dropped and replanned somewhere else; and, found only by driving the real page, another quest being pulled into the hole a drag left before the day was laid out again.

### Sat 2026-10-10: Steps as a dropdown, hour logs, and a journal (one session; hours not measured)
- The owner's words: the sub-quest UI was wrong and should be a dropdown; a tracker "where I can simply log my hours without an estimated total"; the Logbook was confusing, wanted "the human, by hand tracker", "more journal style", with the Logbook's features moved "somewhere more obscure as an advanced and generally not important setting".
- Built on `main` @ `91edada` (the Departures UI another session had deployed that day) in its own worktree, branch `quests-hours-journal`. An earlier version of the sub-quest work sat uncommitted in the old-UI checkout; its server half (`lib/questTree.ts`) was carried over, its tree-in-a-sheet UI was dropped.
- **Steps**: `QuestCard` gained one quiet control in its line of facts, "Steps" (or `2/6` once there are some), which opens `SubQuestList` under the row; a step with steps of its own opens the same way. Three tiers, closed by default at each. The editor's "Part of" menu files a quest under another; the server checks the fit, including the steps a quest brings with it.
- **Hour logs**: no new tables. A log is a quest with `estimatedMinutes = 0`; every reader of that column was checked (the planner, the priority list and Dealer's choice skip it; calibration and the estimate achievements already ignored a zero). Entries are activity-log rows, the total is `actualMinutes`. One field reads the time the way people write it.
- **Journal**: `/chronicle` shows only what was written by hand. The activity log, permafile, Ask and bundle are `pages/Records.tsx` at `/advanced/records` (the hub at `/advanced` is the parallel session's, branch `quickstart-connections`).
- Checked by clicking through the real client against a stand-in API fed by the line fixtures (nothing written to the shared database), at 1280 and 375 px; and the new read routes and every refusal path against the real database, read-only.
- Tests: 386 server (38 new), 34 client (8 new). The scheduler labs were not rerun: the one planner change is the list `routes/schedule.ts` hands over, and the labs load `lib/scheduler/*` only.

### Sat 2026-10-10: Quickstart, and a format for moving quests in bulk (one session; hours not measured)
- The owner's words: "under advanced features create a focus guild quickstart and connection feature": "firstly be able to connect to google calender, 2ndly have a clearly defined syntax for moving information around and porting quests which will be later used to let AI quickstart a lot of quests rather than the human inputting each one by one".
- Built on `main` @ `91edada` in its own worktree, branch `quickstart-connections`, beside the session doing steps, hour logs and the journal (`quests-hours-journal`). The two agreed by message who owns which file; a trial merge of the two is clean.
- **Advanced** (`/advanced`): one quiet row at the foot of Settings opens a hub with Quickstart, Connections and (from the other branch) Records. The Connections card that sat at the top of Settings moved there.
- **Google Calendar**: it could already be connected, as a pasted ICS link among Outlook and iCloud on Connections, which is why it did not feel like it could. Quickstart gives it its own three steps, opens Google's settings page, and checks the link while it is typed: Google shows four addresses that look alike and the browser's address bar is a fifth, and each wrong one now gets its own sentence. Decided against Google sign-in for now (reasons in `PLAN.md`).
- **Manifest**: the uncommitted grammar work of 2026-10-06 (exact dates, every setting as `key:value`, warnings instead of guesses) was carried over, and the page around the lines was added: steps by indent to three tiers, `track:hours`, `logged:`, quoted titles, comments, and reading only the code block of a pasted AI reply. A writer that quotes a title only when it would not survive bare. The server takes the tree (`POST /manifest/import`, strict keys so a fourth tier is an error and not a quiet loss) and gives it back (`GET /manifest/export`). Written up in `docs/QUEST_MANIFEST.md`.
- Found by looking and by real data, not by the tests: an AI's "Here is your manifest:" was imported as a quest; the app's mono face draws `load:hard` as `load: hard`, which teaches a spelling that does not parse (manifests are now set in a plain system mono); a wrapped line in the box looked like an unindented one (wrapping is off); and one real quest lost its shortest session on the way out and back.
- Checked: photographed at 1280 and 375 px against sample data (nothing sent to a server); the export read from the real dev account (78 quests) and sent back as a dry run, which writes nothing; that export written as text and parsed again gives the same 78 quests. Not exercised against the database: a real import, because local dev shares production's database. Its rows are built by a pure function that is tested, and written by the same transaction call the old import used.
- Tests: 360 server (12 in `questImport.test.ts`), 77 client (30 for the manifest, 7 for the Google link, 24 for the grammar).

### Sun 2026-10-11: Your AI, and getting Quickstart out (one session; hours not measured)
- The owner's words: "now set up some way for the popular AIs to be API connected into the app by the user. deploy this is complete". Read as: let a person plug their own AI account into the app with an API key, then deploy.
- First the Quickstart branch was committed and merged with `main`, which had moved on by twenty commits (steps and hour logs, the rebuilt lines, ornaments). One conflict, this file. A third session was about to build indented-step import a second time; it was pointed at this branch and dropped its own. It also spotted that rows written in one transaction share a timestamp, so imported steps could come back in any order: fixed (each row stamped a millisecond after the last).
- **Your AI** (`/advanced/ai`): one row per AI by the name people know it by. Opening one says where to get a key and that a chat subscription is not an API key. Connect asks the provider what the key can use (the check; nothing is stored on failure), picks a model from that list, then asks the AI one question so "connected" means key, model and billing all work.
- Two adapters cover eight providers: Anthropic's SDK for Claude, and the chat-completions API for everyone else, sent with no sampling settings and no token cap because current models reject one or the other. Model names are read from the provider, not written into the code, since they go stale within months.
- Keys are sealed with AES-256-GCM under a secret the database does not hold, opened only for the length of a request, and never returned; the page shows the last four characters. If the secret changes the key reads as gone and is pasted again.
- Break down and Ask the Guild had been off in production for want of a server key. They now use whatever the person connects, and the importer gained a box that turns notes into a manifest with it.
- Checked: 51 new server tests, among them the routes run end to end against a stand-in database, asserting that a key is never stored as typed and never appears in a response; the migration compared line for line with what Prisma generates for the schema; the screens photographed at 1280 and 375 px against sample answers. **Not checked: a real call to any provider.** There was no key to test with.
- Tests: 449 server, 86 client.

### Mon 2026-10-19: A New quest button again, then rotation, one-go quests and weekly routines (one session; hours not measured)
- "I have no idea where the add normal quests button went … add that and deploy." The Quests page had "New log" for hour logs and nothing for a quest; on a wide screen the round + is hidden, and N and the command palette's New quest did nothing off Today. Added a New quest button to the Quests page and one way of opening the editor from anywhere (`client/src/lib/questEditor.ts`). Deployed: `main` @ `08d40fb`.
- "Right now it's … giving back to back same things, make it progressively recalculate every chunk so that everything will be somewhat covered, add an option for a task that must be done in one go, add an option for custom/weekly recurring tasks." The repeats came from two deliberate rules: the constructor kept a quest for a "session" of sittings, and the budget gave a day a few quests in big doses. Built on `ui-refresh`'s scheduler (never deployed) plus the 2026-10-15 crowded-week work, which the "UI upgrade" session had left uncommitted when it hit its usage limit; committed as found (489 tests passing) before anything else.
- **Rotation** (`rotate`, on for users): budget pass 3 goes round the quests a sitting at a time, and a round only serves quests without that round's helping yet (the first version gave two quests a second sitting before a seventh had any). The constructor drops sessions, charges a quest for each hour it has already had today, and never places the quest it just placed while anything else can go there without costing a deadline. Packing keeps the order, and never overrides a deadline pick: the first version did, and a two-hour fix due at noon lost 15 minutes to an essay. Crowded week, three seeds: the same quest straight after itself 28-30 times a week before, 8-14 after; deadlines met 18/19, 20/18, 18/18 (rotate/sessions).
- **In one go**: a quest's whole remaining time in one block on one day, or reported short. Guarded in the budget's repairs, the constructor, reconcile and packing. The random test found one more: a replan during the sitting kept the part ahead and planned the minutes already behind it as a 5-minute block; a sitting under way now covers the quest.
- **Repeat**: weekly on chosen days, every N weeks, or every N days, by the user's calendar. Today's Rounds show only the routines due today.
- Checked: 506 server and 92 client tests; the rotation random test at 800 seeds and the fill test at 600; the editor, the Rounds list and the request bodies in the browser against a stand-in API (no database); the three default-config labs before and after. **Not checked: the real database** (the migration is applied by the deploy) **and the owner's own week.**

### Sat 2026-11-07: Before others try it: a new member's first ten minutes (one session; hours not measured)
- The owner's words: "check what should be committed and simulate a normal person using the website by creating test cases and basically create and run of loop of making the website more accessible and simple to use, I want to launch it for others to try soon!"
- What should be committed: nothing new. Every local branch is level with or behind `main` except `scheduler-coverage` (7 ahead, waiting on the owner's go) and `replan-keeps-breaks` (parked). The `ui-refresh` worktree's uncommitted scheduler files are already `9ab389a` on `scheduler-coverage`; the main checkout's are the abandoned old-UI sub-quest work; `agent-aaaf…` holds an unfinished chronotype experiment from September. One stray change was worth keeping: an ownership check on quest completion, sitting uncommitted in `nifty-cohen-89a1d5` since October 6. It is in this branch.
- Test cases written down in `docs/NEW_MEMBER_TESTS.md` (four visitors, twelve cases), run against a throwaway Postgres (PGlite with the migrations, handed to the server through `globalThis.prisma`, so nothing reached Neon), fixed, run again. The list of what was found and fixed is in that file.
- Biggest: a new member now gets a three-step guide on Today; every dialog handles focus (`lib/useDialog.ts`); quests open from the keyboard; "Not today" is back; Settings and the editor are labelled; two server holes closed (completing anyone's quest; `POST /users` open and returning a member's whole record).
- Tests: 449 server, 86 client. Lint: no new problems (24 old ones in the touched files).

### Sun 2026-11-08: The improvement loop (one session, nine rounds; hours not measured)
- The owner's words: "I want you to run a loop to keep improving the website by youself". Committed the 11-07 work as `7be2841`, then one fix per round, each committed on its own on `claude/website-accessibility-usability-1658f6`; nothing pushed. Each round's finding is in `docs/NEW_MEMBER_TESTS.md` under Results.
- 1 `3e5f680` sign-in screen says what the app is. 2 `cc6ec4b` server down: plain words, Try again always works (a failed background refresh used to swap the whole app for a dead-end error page). 3 `c8495f9` 200 % zoom: nothing Tab lands on hides under a bar; tall dialogs scroll. 4 `53d7a89` trophies: unseeded rows created on first earn, no week trophy on day one, Night Owl on the member's clock. 5 `8e73bfe` an evening route says when the next stop is. 6 `832ed03` a quest ticked on Today leaves the route. 7 `4145f0a` Route stops: visible focus ring, no button inside a button. 8 `08443f4` Expeditions fields named; command palette is a combobox and keeps keys typed after Ctrl+K. 9 `2ce8208` contrast passes in all seven lines; spinning Dealer's choice no longer earns completion trophies.
- Stopped when the sweeps (axe at 375 and 1280 px on every page and dialog, contrast in every line) came back clean. Left for a person: a real screen reader, a real phone, reduced motion in a real browser.
- Tests: 457 server, 91 client.


### Wed 2026-11-11: A director and a team of coders (one session; hours not measured)
- The owner's words: "look into the web apps progress and find ways to improve it, any painpoints, annoyances, features that would make it better just implement them, run a loop where you direct what's next on the app and how to make it better while prompting other models to do the code, eg sonnet for basic codes opus 5.5 to debug. create a loop set your own goals/end condition".
- How it ran. The director (the main session) ran the real app on a throwaway database as a student with a week of deadlines, wrote down what got in the way, and gave each piece to a coder as a brief with the decisions already made: Sonnet for building (seven jobs), Opus for the merge, the two bugs and Undo (four jobs), two or three at a time. Coders worked in one shared worktree on the files named in their brief and ran no git; the director read each diff, reran the tests, looked at the result in the browser, fixed what was small, and committed by path.
- Goals set at the start: one branch holding everything undeployed; nothing on screen contradicting anything else on it; any quest startable in one action; a mis-tap recoverable; the first screen of a form being the short version; a next action after working hours. End condition: every goal checked in the browser at 1280 and 375 px with the suites green, and a last pass over the changed screens that finds nothing new a member would meet.
- Round 0, the merge (`6009517`, `f71442e`): `scheduler-coverage` into the launch-prep branch, as branch `improve-loop`. Five conflicted files, both sides kept; every lab identical to `scheduler-coverage`.
- What the audit found, and what was built (each its own commit on `improve-loop`):
  - `1f531f0` Deadline labels counted 24-hour periods: a quest due at 9 pm read "due tomorrow" beside a status saying "Due today". Calendar days now ("due today 9:00 PM", "due Fri"); the quest sheet shows the exact date, and the title as it was typed.
  - `5019bdf` Settings: the eight scheduler weights fold under "Fine-tune the planner"; hours in the member's own clock. The duck said "1 stragglers". Stragglers says Complete.
  - `603f641`, `d1a1838` The jot box and the importer notice a quest that is already there (the owner's account has every round twice, from pasting one list in two times).
  - `05df4fe` The editor's first screen is title, deadline, how long and priority; the rest is under "More options". Found on the way: a date picked in the editor was 00:00 at the START of that day, so a quest "due tomorrow" was planned to finish today and read as late all of tomorrow. A date is now the end of its day.
  - `5d6f75d` Completing a quest was written six times, each a little different. One hook now (`client/src/lib/useCompleteQuest.ts`).
  - `9aee557` "Today" was the UTC date. In Pacific time every round un-ticked itself at 4 pm and a round ticked in the evening read as done the next morning; streak days and the fuel check had the same fault (`server/src/lib/memberDay.ts`). `8bd3fc2` a small quest could earn "+0 XP".
  - `5e71631` One focus timer for the whole app: Start on any quest's sheet, and a chip on every page while a session runs.
  - `ded3857` After hours, "Have time now?" with 30 min / 1 hour / 2 hours on the empty Route and on Today.
  - `21bd313` Undo on the XP toast, for quests and rounds. A completion leaves a receipt and the undo reverses exactly that.
  - `e3b5d74` The 30-minute button exposed a planner bug: the added time went to a quest due in two days while a 10-minute email due that night was reported impossible. Three causes, in the replan's first layout pass and in triage; `lab:week` 18/24 to 19/24 deadlines.
  - `6ab674c`, `a5bee2b`, `cfbb4a5`, `806857d` Names for repeated buttons, a 44px tap area for text buttons, the reflection card, smaller wording.
- What the director's review caught that a coder's own checks did not: a title still in capitals (an unlayered CSS rule beats utilities; only the browser showed it); a footer that wrapped its main button onto a second row; a new request header that would have locked out a client deployed a minute before its server (it is a query value now); a timer finished on a page that had not loaded the rounds would have closed a round for good (the session remembers now, and the server refuses). And one of the director's own: a wording change committed without rerunning the server tests broke an assertion, found on the next run.
- Checked: every round in the browser at 1280 and 375 px on the throwaway database; the timezone and Undo routes against a database with planted rows; the planner fix on the real endpoints and in all four labs, rerun by the director. A hand-written check (unnamed or nested controls, duplicate ids, dangling references, heading count, sideways scroll, touch targets) on Today, Quests, Route, Settings, Stragglers and the importer at both widths. axe was NOT run this time: loading it from a CDN is not allowed in the session's permission mode, and it is not a dependency of the project.
- Tests: 558 server, 137 client (457 and 91 on the launch-prep branch; 514 and 97 after the merge). Client lint 40 problems, one fewer than before and all older than this loop. Nothing pushed or deployed that day.
- **Fri 2026-11-13, deployed.** The owner asked to try it first; the throwaway app was brought back up, and after trying it they said "deploy". Before the push: 558 server and 137 client tests, both production builds, the push a fast-forward of `origin/main` (41 commits), the migration additive and safe to rerun. `improve-loop` was pushed to `main`.

### Fri 2026-11-13: The web app becomes an iPhone app (one session; hours not measured)
- The owner's words: "Run a loop with the end condition of successfully converting the entire focus guild web app into an apple app store ready app. you as fable 5.2 will create the loop, and manage everything as the one making executive decisions while sonnet will do the simpler coding tasks and Opus will do the more important more difficult ones."
- What "App Store ready" was taken to mean: twenty gates in `docs/IOS_APP_STORE.md`, each with how it is checked. End condition: every gate verified, or only the owner's steps left. It ended the second way.
- Decisions the director made: Capacitor 8 (the built client inside a native shell, `client/ios`, Swift Package Manager), not a rewrite; iPhone only, upright; sign-in in a browser sheet on the website, then the app's own revocable device token (PKCE), because Clerk does not run inside a WebView and Google refuses sign-in there; every compile on GitHub's Mac runners, because this machine is Windows.
- How it ran: as on 11-11. Eleven coder jobs (six Opus, five Sonnet), two or three at a time, one shared worktree, each brief naming the only files that coder may edit and no git; the director read each diff, reran the suites, looked in the browser, fixed what was small and committed by path. One Opus job stalled before writing anything and one was cut off by a network error; both were resumed and finished.
- Built, each its own commit on `ios-app` (branched from `improve-loop`):
  - `26b8818` The Capacitor shell and the gates. `2fbacf0` The app icon and launch image from the icon script. `9780205` The store listing text.
  - `3ee9321` Server: `/devices/link`, `/devices/token`, device tokens in `requireUser`, list and revoke, `DELETE /users/me`, CORS for `capacitor://localhost`. One migration, `20261113000000_device_sessions`.
  - `bc484e9` Fonts ship in the bundle; the page no longer asks Google for them.
  - `41616f2` The app's sign-in screen, the website's `/app-link` page, the token in the Keychain, Sign out.
  - `02a880d` `.github/workflows/ios.yml` (simulator build and launch on every push, a TestFlight job, a listing-text job), the privacy manifest, the shared scheme, `docs/IOS_RELEASE.md`.
  - `27bd4fb` A local notification when the focus timer ends; the iPhone's haptics.
  - `5c914ce` Safe areas on every fixed and full-screen surface, status bar, launch hand-off, keyboard, links, no web leftovers in the app.
  - `2538766` The Guild Master's instructions told the AI provider the member has ADHD, for every member. Removed.
  - `531e950` A privacy policy, terms and a support page, written from a map of what the code stores and sends (`docs/PRIVACY_DATA_MAP.md`).
  - `ef92033` Seven App Store screenshots from a script.
  - `23c9df6` Settings, Account on the website and in the app: signed-in iPhones, Delete account, the legal links; a question before any text goes to an AI provider; device sign-ins that end after 180 days unused.
- What the director's review caught that a coder's own checks did not: the notification code awaited Capacitor's plugin object, which answers every property (`then` included) and so never settles, so on a phone no notification would ever have been set (the tests used a plain object; the browser showed the stray errors); the skip link sat at the top of the screen once it was moved below the status bar; the timer's notification had been hidden while the app is open, where nothing else makes a sound at zero; two identical Sign out buttons; a "you were signed out" notice drawn as an error; GitHub's Run button only exists for a workflow on `main`, so the TestFlight job also starts from a tag `ios-v1.0.0`; a visit to a new static page would have replaced the website's offline shell. And one of the director's own: the first store notes promised a Delete account screen and an AI prompt that did not exist yet, which the privacy coder caught.
- Checked: every piece in a browser in app mode (`?native=1&inset=59,34`) against the real server code on a throwaway database: sign-in, a device signed out from the website, a forged link, Sign out, Delete account (the member, their quest and their device gone from the server), the AI prompt and Not now, the timer, safe areas on six pages. **The first Mac build passed on its first run** (Xcode 26.6: compiled, launched in the simulator, still running after 20 s) and its screenshot shows the app's sign-in screen with the bundled fonts and light status bar text.
- Not checked: anything on a real iPhone (the list is in `docs/IOS_APP_STORE.md`); the TestFlight job (needs the Apple account); `/app-link` and Delete account with Clerk on; pressing Send on the AI prompt.
- Tests: 612 server, 219 client (558 and 137 before). Client lint 40 problems, the same forty as before, none in a file this work added or changed. `ios-app` is pushed (the owner's word, for the Mac build); nothing merged to `main`, nothing deployed.

### Sat 2026-11-14: The second iPhone loop: the simulator shows every screen (one session; hours not measured)
- The owner's words, after the first loop stopped early and left one piece to a separate session: "a single in chat loop that keeps repeating until meaningful goals are achieved and then afterwards it can save all necessary info to start a new loop." This loop started from `docs/LOOP_HANDOFF.md` and took its six goals in order.
- How it ran: one chat, the director deciding and checking; seven coder jobs (four Opus, three Sonnet), up to four at once in the one worktree, each brief naming the only files that coder may edit and no git; the director read every diff, reran the suites, looked in a browser or at the Mac's pictures, fixed what was small and committed by path. Before each push the exact commit was checked in a second, clean checkout, because the shared folder held other coders' half-finished edits.
- Done, each its own commit on `ios-app`:
  - `ff3926a` **The calendar feed token, reviewed and merged** (built on 2026-11-14 by a separate session). All three commits read; both suites rerun; tried with curl on a throwaway database: the feed token opens the feed and nothing else, a link that still holds a personal token answers the same 404 as a made-up one and is noted for the member, and neither token appears in the request log.
  - `48bea1a` **The website on a home screen keeps clear of the notch.** The safe-area layout was written for the app only. A second variant, `edge:`, applies in the app and on the website opened from a home screen; in a browser tab the insets are zero and nothing changes.
  - `60e1e37` **A demo build, and a walk through every screen on the Mac.** `npm run build:demo` is the app with sample data, signed in, needing no network, steered from outside by one file; none of it is in the website or the real app (both builds are grepped). On every push the Mac runner swaps the demo bundle into the built app and photographs 17 screens in each of the seven looks. **It worked on its first run: 119 of 119 screens confirmed in the iPhone's own WebView** (iPhone 17 Pro Max simulator, iOS 26.5), and the pictures are on the branch `ci-shots`.
  - `0e2d656`, `eb38659` **One real sign-in on the Mac** (`.github/workflows/ios-signin.yml`): a throwaway database, the API and the website on the runner, a build of the app pointed at them, and Maestro 2.12.1 (pinned, checksum checked) pressing Sign in, Connect this iPhone, and checking the app comes back signed in and stays so after a relaunch. The throwaway database is a kit in the repository now (`ci/throwaway`). The server's half was run on this machine. The first push was refused by GitHub before any job started (the runner's temp folder named at job level); fixed.
  - `7729d97` **The sign-in can return by Universal Link** (off until switched on): the API's host serves the association file and the return page, so no custom domain is needed, only the Apple team ID. `docs/UNIVERSAL_LINKS.md`. And a stray `focusguild://` link with the wrong state no longer ends a sign-in in progress.
  - `8769de7` **Lint is clean**: forty problems to none, one suppression with its reason. Mostly effects that only copied a prop into state, now set while rendering. **Mileage's bars**: every bar of "Last 7 days" was drawn 4px high whatever its count; fixed.
  - `13e2319` A probe in the demo build, for the one thing the Mac's pictures showed wrong (next line).
- What looking caught that tests and a desktop browser did not: on Today, in the iPhone's WebView, the Now boarding and Time available cards lose their drawn frames, in every look, though the same card keeps its frame on the Route; Mileage's flat bars (seen in the demo's own pictures); an old dialog left in the page by the hidden browser pane, which first made the editor look broken when it was not; a test run that "failed" because the computer went to sleep in the middle of it.
- Not done by a coder's report alone: the lint diff (45 files) was read line by line and the editor, the quest sheet and ten pages were driven on a throwaway database; the walk script has a self-test that runs its three modes against a fake `xcrun`.
- **Results read 2026-11-19** (the runs finished on the 14th while the chat was idle):
  - **The sign-in hand-off works in the iPhone simulator** (`ci-signin`, run for `eb38659`): Sign in, the browser sheet, Connect this iPhone, `focusguild://` back into the app, `POST /devices/token 200`, one device listed, the signed-in Today. **The relaunch check failed**: started again, the app is signed out. Likeliest cause: an unsigned simulator build cannot write the Keychain; the other candidate is the first-install marker not yet on disk.
  - **The frame probe** (`ci-shots`, run for `13e2319`, 154 of 154 screens): WebKit computes the frame as Chrome does; with Scenery off every panel keeps its frame; a layer on the two cards brings theirs back and takes the frames off the panels below. So the moving scene window disturbs WebKit's painting of `border-image`: a compositing fault, not a CSS mistake. Fix candidates are in `docs/LOOP_HANDOFF.md`.
- At the owner's request ("think about how good programmers use AI using self improving loops and graphs"), `docs/LOOP_GRAPH.md`: the habits behind loops that improve themselves, the loop as a state machine, the oracle ladder from unit tests to a real phone, how a lesson climbs from incident to rule to automation (with this project's lessons and their rung), and the next loop's goals as a dependency graph. The hand-off, the gates, the plan and the memory notes were brought up to date for a cold start.
- Tests at the end: 654 server, 231 client, lint 0. `ios-app` pushed; nothing merged to `main`, nothing deployed.

### Thu 2026-11-19: The third iPhone loop: the last code goals (one session; hours not measured)
- Started from `docs/LOOP_HANDOFF.md` and `docs/LOOP_GRAPH.md` after the owner condensed the chat; the owner asked how far from finished (answer: one loop on the code; the rest is the owner's Apple and account steps and Apple's waits), then "finish everything you can, save the ios focused changes on a separate file from the other stuff".
- Done, each its own commit on `ios-app`:
  - `b768bc5` **The session survives a relaunch**: the sign-in job signs the simulator build to run locally. Next run (`1b7d9fc`): the whole flow passed, relaunch included. So the cause was the unsigned build's Keychain, not the app. Also: round 2 of the frame probe, and `ci/workflow-check` (parses every workflow before a push; it reports the file GitHub refused on 2026-11-14).
  - `1b7d9fc` **Sliders** drawn in each look's colours by one style (WebKit had shown a white pill); `lib/rangeFill.ts` with tests. Review caught a selector list mixing `-webkit-` and `-moz-` pseudo-elements, which every browser drops whole.
  - `eecd9d0` **Today's frames in WebKit**: `contain: paint` on the scene window. The probe tried four fixes in one Mac run: a layer per frame took every frame on the page away; containing the scene window brought all of them back with the scene still moving. Probe and rows removed. **Vercel** had been building every pushed branch (the evidence branches failed): `client/vercel.json` and a `vercel.json` on each evidence branch turn that off; the next pushes showed no Vercel status at all. Production was never touched.
  - `921a7fa` Sample data: the stored level matches the XP.
  - **Separate iPhone record**: `docs/IOS_CHANGELOG.md` lists only the iPhone work (and which of it also shows on the website); `DEPLOY.md` "What else ships with ios-app" lists the website and server changes that share the branch.
- The last two sign-in runs (`eecd9d0`, `794c0bb`) failed the same way although the app had signed in each time (server: token traded, one device; end screen: the signed-in Today): Maestro's driver stops during the switch from the browser sheet back to the app. The check is now two flows, and `run.sh` goes on from the signed-in app when the server shows the code was traded, saying so in the summary. Trophy room: the sample member (Level 3) had the Level 5 trophy unlocked; now Chaos Agent, totals unchanged. Store pictures copied from the walk for `794c0bb` (119 of 119 screens).
- What looking caught: the sign-in run for `eecd9d0` failed although the app had signed in (the end screen is the signed-in Today and the server traded the token): Maestro's driver died while an optional step looked for an "Open" prompt that iOS never shows. The step was removed.

### Tue 2026-12-22 to Wed 2026-12-23: The intro film (one project thread; hours not measured)
- Alex turned down the slide pitch ("ugly and boring") and asked for something video-like that is both the pitch and the website's intro, for an interview first, and for a small loop with verifiable end goals. The first build was stopped because it began before the interview was finished; the answers then set the story, the look (Star Guild and Ring) and the length.
- Built on `claude/project-thread-awzylp`: a film drawn live from code (`client/src/intro/`), its voices, music and effects (`design/intro/`), the website's front door around it, and a script that saves it as a video. Eight finish lines decided when to stop.
- What looking caught: flashes that read as grey fog, a visitor's quest buried under the pile a moment after it appeared, controls sitting on the plan's header, words going soft when a slow device lowers the picture's size (they are now drawn apart from it).
- Not done by a person yet: nobody has listened to the voices critically, and it has only run on software graphics, not on a real phone.
- Second cut, same day, from Alex's notes on the first ("the last 25 seconds ish is just plain goofy", no castle, no town, one Tock, "just a little magical door", "a 2d hand sketched artstyle can be cool"): the first 1:10 kept and redrawn in pencil, the nine seconds after it grown to twenty-one, everything from there new. A whole town was modelled and thrown away on the way. The plan, the re-plan and the XP on screen were run through the real planner and `computeXP` instead of being written by hand.
- **Later on Dec 23:** Alex sent a film made in code as the quality to aim for ("comparable quality", not its realism). The solid half was relit and dressed to match: window beams and lamps, shade where things touch, one thing in focus per shot, thousands of small things, and the machine rebuilt darker and denser. Tock's glass-dome model went in.
- **Third cut, same night:** Alex wanted the first cut's dark opening back ("not the lined paper"), the fall seen from behind him through a portal that "sucks the character in", his tasks as nodes going round the crystal, and no more voices ("robotic and off"; the sound effects stay). On colour he asked for more and then changed his mind: the colourless world stays, a little darker, with only him ("very muted") and the slimes in colour. The hole in the laptop is a real one in the 3D set, not a picture on a disc.
- **Fourth cut, evening of Dec 23:** Alex: "make parts of the video cooler in general, the visuals aren't as stunning, it's fine if some machinery is a bit more realistic working". The focus machine was rebuilt as a mechanism that works (gears that mesh, an escapement, a Geneva-driven belt, a trip hammer on the beat) in metal that reflects the room, with one more bar of screen time and sounds at the moments things strike. Inside the crystal: black water that mirrors everything, toothed brass hoops, a cut stone. Smaller lifts: giant sunken wheels on the horizon, sunbeams in the guild room, a rune circle for the levitation exam. On phones, two labels that were cut short now fit.


## Phases, as named in the project's own log

| Phase | What | When |
|---|---|---|
| 1–2 | Schema, priority/XP/streak logic, routes, 48 tests | May 17 |
| 3 | Client API layer, stores, pages | May 17 |
| 4 | UI port from FocusQuest.html | May 17 |
| 5 | Pure auto-scheduler module | May 17 |
| 6 | Scheduler MVP wired to API + Guild Feed | May 17 |
| 7 | Scheduler fields, recurring quests, drag-drop | May 18 |
| 8 | Schedule persistence + achievements pipeline | May 18 |
| 9 | Auth, Focus Timer, Spin the Wheel, Rescue Mode | May 18 (+ May 31 XP chart) |
| — | Deploy (Railway + Vercel) + real Clerk | May 23 – May 31 |
| — | Feed redesigns + scheduler rewrites #1/#2 | May 31 |
| Revamp A/B/C | Normalized scoring → budget/beam search → reflow | Jun 6 – Jun 12 |
| — | Juice engine, theming, palette, trophies | Jun 16 – Jul 1 |
| — | Core math fixes, Up Next, quick-add | Jul 12 |
| — | Local mode, outage, Railway Hobby | Aug 16 – Sep 12 |
| 11 | Long-horizon Tracker + CAS lens | Sep 12 – Sep 13 |
| 12 | Launch + presets, Chronicle, calendars/inbox, Ask the Guild, MCP, PWA | Sep 13 – Sep 19 |
| 13 | Scenario lab, scheduler overhaul, insights, self-correcting estimates | Sep 24 – Sep 25 |
| 14 | Population lab; triage, reconcile, focus window, chronotypes | Sep 26 |
| 15 | Agent team: night hours, estimates, quest sessions, replans, honest reasons, fuzz lab | Oct 3 – Oct 6 |
| 16 | Follow-up: max session, routines, meal gap, the replan decision | Oct 6 – Oct 8 |
| 17 | UI refresh: app shell, list rows, calmer theme | Oct 6 |
| 18 | Design research and craft pass; Departures theme, night platform, route vocabulary | Oct 8 |
| 19 | Lines: theme engine, checker, screenshot harness, four new lines by a director-and-coders pipeline | Oct 9 |
| 20 | Lines deployed, then rebuilt as cabins: layered scenes, sidebar charm, backdrop, patterned borders | Oct 10 |

---

## How the hours were counted (read before quoting the numbers)

- **Measured hours (8.8 h).** Every transcript event from every session was merged onto one timeline and deduplicated. Two transcript files are forks of other sessions, and on Sep 12 two sessions ran in parallel, so naive summing would double-count. Events are grouped into sittings, and a gap of more than **30 min** starts a new sitting. Each sitting counts from its first event to its last. Changing that threshold gives: 10 min → 7.3 h, 15 min → 7.7 h, 30 min → 8.8 h, 45 min → 10.2 h, 60 min → 11.0 h. The answer is stable either way.
- **Gaps really were idle.** Most long gaps are Claude sitting on a pending tool call waiting for your approval. One gap runs 11 hours overnight, from Jun 6 14:08 to Jun 7 01:11. Those count as waiting, not working.
- **Reconstructed hours (~15–16 h).** For May 17, 18, 23 and the morning of May 31 there are no transcripts, only the last-modified time of each file plus commit times. A file's time only shows its *last* edit, so these windows are lower bounds on activity, rounded to sensible sitting lengths.
- **What no source captures.** Testing the live site yourself, the hosting dashboards, drafting specs in other chats, and thinking between sessions. These are estimated separately in the next section. (An earlier draft of this log used a flat +25–40% for them and got ≈ 30–35 h. That undercounted, because it left out the concept/prototype work and the two big specs.)

---

## The human side: directing the build and creating the ideas

Session hours measure how long a session was open. They don't separate time you spent on the project from time Claude spent working while you were elsewhere, and they miss everything you did outside Claude Code. This section estimates **your** time only.

### Evidence from the transcripts (May 31 → Sep 13)

| Measure | Value |
|---|---|
| Prompts you sent | 60 |
| Words **typed conversationally** (short directing prompts) | **~1,750** |
| Words of **design specs pasted in** (drafted elsewhere) | **~2,840**: scheduler spec (2,224, Jun 6) + Tracker/CAS spec (614, Sep 12) |
| Words that weren't really yours | ~1,450: two handoff prompts Claude wrote for you to paste back (240 + 796), a `/simplify` skill expansion (414), auto "continue" messages |
| Words of Claude replies you had to read | ~33,000 (≈ 2.2 h at full reading speed; realistically skimmed) |
| Screenshots you sent | 1 (plus described ones: "before it looked like this") |
| Claude tool calls those prompts triggered | ~1,240 |
| **Leverage** | roughly **6–7 lines of shipped code per word of direction** (~29,400 lines ÷ ~4,600 words) |

The gaps between Claude's reply and your next prompt show a lot of off-session work:
- **May 31, 15:33 → 18:47 (3 h 14 m).** You said "I will make the test cases elsewhere", went off, tested, and came back with "the entire system is bugged".
- **Jun 4, 16:13 → 22:35 (6 h 20 m) and on to Jun 6.** You asked for the scheduler context "so I can figure some big changes… in some other chat", and came back two days later with a 2,224-word rewrite spec.
- **Jun 4, 15:59.** "I tried the app myself and 2 glaring issues came up" (then listed 3). That's real use and QA.
- **Sep 12, 04:15.** The four-part Tracker/CAS spec arrived fully formed, only 5 minutes after the Railway billing was fixed, so it was written beforehand.

### Estimate by activity

| Activity | Low | **Likely** | High | Basis |
|---|---|---|---|---|
| **1. Original concept, prototype, Project Bible.** The idea itself, `FocusQuest.html` (60 KB), the first spec: priority formula, XP/streak rules, 7 ranks, achievements, terminology, 7 hard UX rules, the Guild Feed "director" concept | 4 | **6** | 12 | Prototype saved 13:18 May 17; spec v1 written 15:29. How much design came before May 17 is unknown. |
| **2. Directing inside sessions.** Writing prompts, reading replies, approving commands, reacting, judging UI | 12 | **15** | 18 | ~60–80% of the 17.7 h May sittings (very interactive, many approvals), ~40–60% of the 6.6 h June–Sep sittings (mostly "full freedom, don't consult me" delegation). Includes ~1 h typing and ~1.5–2 h reading. |
| **3. Specs written outside Claude Code.** Scheduler rewrite spec, Tracker/CAS spec, checkpoint and handoff prompts | 4 | **6** | 9 | The scheduler spec took shape over ~2 days in another chat (diagnosis, invariants, architecture, acceptance tests). The tracker spec packs about 40 product decisions plus IB CAS domain knowledge into 614 words. |
| **4. Testing and dogfooding off-session.** Making test data, trying the live app, checking deploys, screenshots, local-mode runs | 2 | **4** | 6 | May 31 3 h gap; Jun 4 real-use report; Sep 12–13 checks. |
| **5. Ops and accounts not already counted.** Railway/Vercel/Clerk/Neon setup, env vars, domain/port, auto-deploy toggles, service mix-ups, billing | 1.5 | **3** | 5 | `DEPLOY.md` + 4 build-fix commits; the "gregarious creativity" vs "lucky motivation" confusion; Hobby upgrade. |
| **6. Unlogged thinking.** Deciding what's next between sessions, noticing what's broken in daily use | 1 | **3** | 6 | Pure guess. The later prompts are short and delegating, so less of this was needed after June. |
| **Total human time** | **~25** | **~37** | **~56** | |

**How that splits:** about **15 h of steering inside sessions**, about **16 h of designing ideas** (items 1, 3, 6), and about **7 h of testing and ops** (items 4, 5).

### Whose ideas were whose

There's a pattern in the prompts. **The product thinking is yours: what the app should do, why, and what's wrong with it.** Claude mostly supplied implementation, plus a round of "add anything awesome" features where you handed over the creative freedom on purpose.

**Clearly yours (in your own words in the prompts, or in your specs):**
- The whole premise: gamified ADHD quest manager, the Guild framing, no-shame language, streaks that pause instead of breaking, XP, ranks, themes per level, the hard UX rules (Project Bible, May 17).
- **May 31:** feed coloured by type/difficulty and collapsible. A "plan at a tiredness rate vs get everything done" mode. A notice when the day is impossible (became the feasibility banner). A 3-tier priority dragger. Colourful blocks sized to their duration, draggable.
- **May 31, the algorithm critique:** assign tasks one by one instead of spreading a hard-coded amount; *estimated time must decide whether a task can make its deadline*; no hard-coded breaks, generate the feed live; simpler weighted stats instead of confusing sub-weights; min/max sitting time (20 min – 3 h); *"brainstorm me some ideas before ever even touching the code."*
- **Jun 4:** a working-hours setting; same-day scheduling; the key diagnosis that the scheduler "will have the exact same block be put for many hours in a row" (the variety problem the whole revamp was built to fix); making a safety checkpoint before a big change.
- **Jun 6 spec:** budget → construct → reflow, variety measured by *mode* rather than by task, capacity vs drain as separate concepts, the hard invariants, "generation beats repair", explainability to build trust, momentum-first days, building for any user. *(The wording and algorithmic detail suggest it was polished with another AI chat, but it grew out of your own May 31 and Jun 4 critiques, and you drove it.)*
- **Aug 16:** an account-free local version for easy testing.
- **Sep 12 spec, the Tracker + CAS design:** active cap with no override, next action as a *physical first step*, parking lot, append-only decision log, everything editable, CAS as a lens not a list, the 7×3 matrix, coursework double-count warning, recency-based balance with no hour counter, three interviews, four markdown depths with character budgets, delta export, import that never deletes, mobile-first and one-handed, no priority field (the scheduler owns that), one-tap drop.

**Mostly Claude's, under your "full freedom" prompts (Jun 16, Jul 1, Jul 12):**
- Synthesized sound effects and haptics, Ctrl+K command palette, Trophy Room + 8 extra achievements, streak heatmap, Up Next card, natural-language parsing in quick-add, and the scheduler maths fixes (capacity-aware budgets, gap-aware adjacency, reviving `preferredHour`). Rank theming was *your* idea from the Bible; Claude built it.
- Implementation-level design calls inside your specs: status labels editable while the statuses stay fixed in the DB, "a field missing from an import means not asserted", ↑/↓ reordering instead of drag, the tracker → quest scheduling hand-off being an explicit button.

### Bottom line

About **37 hours of your own time** (realistically 25–55) produced a ~21,700-line full-stack app with an energy-aware beam-search scheduler, a gamification layer, and a long-horizon tracker. **Less than half of that was steering Claude live.** The bigger share went into ideas, specs and testing: working out what the app should be and noticing what was wrong with it. Those are the parts that don't show up in git.
