# Overnight checklist: where it stands

This file is the single source of truth for the overnight run that started on
2026-12-03. Every restart reads it first and updates it at every milestone.
Keep it short and true.

## What the owner asked (their words)

2026-12-03: "The site is still confusing and bugging out, multiple different
quest types aren't available, stuff isn't connecting properly as well, their
are a lot of these bugs, also make the robot glowy, and have detail, stop with
the overly simplistic designs, make it cooler, maybe think about the sprites in
arknights, how they have complex character designs chibified down but still
with style, these are plain and boring. 1. debug quests not showing 2. debug
deploying process and stuff not saving, 3. fix these ugly and uncreative
mascots, 4. the website as of now is still a bit confusing to use, navigate and
use the site through a possible human worker/students time line for a random
maybe busy day try using it, and see what wastes time, feels confusing etc. fix
through 5 iterations then deploy fixed version."

Later the same day: "continue til the entire checklist is done, start back up
by yourself if the token limit is reached, make sure progress continues
throughout the night for 3 more token resets."

So: deploying the fixed version is asked for, after five walk-and-fix rounds.

2026-12-04 22:28 (after the restart): "continue and finish the aforementioned
plan first and add a feature where we have a distinct layout for laptop from
the phone so both layouts have UI that makes sense in terms of sizing because
the phone on on laptop is really skinny whilst laptop doesn't fit at all on
phone."

So: the plan (rounds 4 and 5, final checks, deploy) comes first. Then the
layouts feature: a laptop layout that is not a skinny phone column, a phone
layout where everything fits. Its deploy was not asked for in so many words:
ask before pushing it.

2026-12-05, interrupting the run: "wait which layout are we using, I always
preffered the space one, why is it back, did you not deploy the changes?" and
then: "you need to deploy the previous rounds of changes, with the new mascot
and major bug fixes into the actual website first".

So: THE ORDER CHANGED. Rounds 1 to 3 (the bug fixes and Tock) go to the live
site now, before anything else. Rounds 4 and 5 follow and get a second deploy;
the layouts feature after that (ask before pushing it). Still open with the
owner: which look "the space one" is (the Star Guild or Ring Line theme in the
app, or the Starlight mockup in the gallery).

## The checklist

- [x] 1. Quests not showing: diagnosed (round 1, 88 findings: `round1-findings.json`, decisions: `round1-decisions.md`).
- [x] 2. Deploy process: healthy (GitHub shows Vercel and Railway deployed 4c265c7; live `/health` reports it). The redesign never showed because it was never pushed.
- [x] Round 1 fixes (wave 1, twelve fixers): done and committed as `eaa7e9a` (server 733 tests, client 557, typecheck, lint, production build all pass; looked at Today, Quests, the Route, the editor in pictures).
- [x] Round 2 build: done and committed as `7ae6b17` (plain names and navigation, busy times, days off, Tock in the app; server 815 tests, client 689, typecheck, lint, build pass). Known gaps: `round2-leftovers.md`.
- [x] Round 3 (the walk of the round 2 build, triage, eight fixers, verifier): done and committed as `34ca15f` (67 findings in `round3-findings.json`, decisions in `round3-decisions.md`, the verifier and the director in `round3-report.md`; server 882 tests, client 842, typecheck, lint, build pass). This was one round, not two: the old list had it on two lines.
- [x] Deploy 1, ordered by the owner on 2026-12-05: rounds 1 to 3 plus one fix from the pre-deploy review (PD2, below) pushed to `main` as `210db67` at 10:57. LIVE at 10:59: `/health` answers `210db67`, the page serves the new bundle (`index-BpPKxxmM.js`, service worker `fg-v2`). Not checked by me: anything behind sign-in on the live site (I do not sign in there); the owner's own look at Today, Quests and the Plan is the last check.
- [ ] Round 4: walk, fix, commit. Same script (`live-fix-iteration`), args `{round: 4, leftovers: "docs/live-fix/round3-report.md"}`; its testers live at daytime hours through the picture tool's `tz` option. After it: read `round4-report.md`, run the checks myself, look in pictures, commit.
- [ ] Round 5: walk, fix, commit. Args `{round: 5, leftovers: "docs/live-fix/round4-report.md"}`. Five iterations in all: the round 1 audit and fixes, the round 2 build, and the walks of rounds 3, 4 and 5.
- [x] 3. The robot: built in (round 2) and improved in round 3 (phone first screen, honest rings, the seal moment); it stays under test in rounds 4 and 5. CHOSEN 2026-12-03 22:00: the guild courier, working name Tock (four concepts each had two critique rounds; the owner had not picked). Source and pictures: `design/mascots/tock/` (`courier.js` draws it as one SVG string: face, pose hero/cheer/stamp, rings [0..1 x3], light, headOnly; `notes.md` says how it is built and what moves; the other three finals are in `alternatives/`). STILL TO DO, after fix wave 1 is committed (MascotDock.tsx is in a fixer's hands until then): build it into the app in place of the duck (a component with moods mapped to its faces, the head-only mark below 48px, the three day rings fed by real numbers on Today, the stamp pose on a completion, reduced motion), check in pictures.
- [ ] Final checks: server tests, client tests, typecheck, lint, production build, the data migration tried on a throwaway database, and one last regression sweep of the production build (round 5's fixes get no walk of their own otherwise).
- [ ] Deploy 2 (rounds 4 and 5): fast-forward `main` to `live-fix` and push; confirm `/health` reports the new commit and the live site loads; update DEPLOY.md, WORKLOG.md, PLAN.md and the memory notes.
- [ ] Layouts, AFTER the deploy above (the owner: "finish the aforementioned plan first"): distinct phone and laptop layouts. Cause found: `.page` in `client/src/index.css` caps every page at 46rem (only Today is wider), and there is one switch at 1024px (`lg:`), which most pages do not even use. Step 1, read-only and already running beside round 4: survey at eight sizes, three designs, one settled plan: run `wf_69d645ee-344`, script `.../workflows/scripts/layouts-survey-and-plan-wf_69d645ee-344.js`; it writes `layouts-survey.md` and `layouts-plan.md` here. Step 2, after the deploy: build package 0 (shared pieces and the shell) alone, then the page packages at the same time; a verifier measures every page at 320, 390, 430, 768, 1024, 1280, 1440 and 1920. Step 3: checks, commit, then ASK the owner before pushing.
- [x] Afterwards (secondary): the design-directions gallery is published, private to the owner (2026-12-04 01:22): https://claude.ai/artifact/QyPh6oY4FHNXBYDi93Ex5e (slug `c221d309-39ef-470a-88f0-cc0d9bce7031`, source in the scratchpad `d3/gallery/`). Four looks (Clear, Starlight, Daybreak, Carriage), Tock and the three robots that lost, the tells table, the guild ideas. The owner has not answered yet which look they want. Update its robot note ("on the list for this round of fixes") once Tock's stamp and phone placement are fixed.

## How to carry on after a restart

1. Read this file, then `round1-decisions.md`. Look at `git log --oneline -8` and `git status --short` in this worktree.
2. Check whether background work is still alive: look at the newest files under
   `C:/Users/User/.claude/projects/C--Users-User-projects-focus-guild/29b67bec-f6a0-4878-92d3-8ead24e217dd/subagents/workflows/<run id>/`.
   A stopped workflow is resumed with the Workflow tool: `scriptPath` + `resumeFromRunId` (finished agents come back from cache).
   - Fix wave 1: run `wf_7392778f-509`, script `.../workflows/scripts/live-fix-wave-1-wf_7392778f-509.js`.
   - Robot: run `wf_d207a63f-c32`, script `.../workflows/scripts/mascot-chibi-robot-wf_d207a63f-c32.js`; pictures in scratchpad `d3/mascot2/<courier|knight|conductor|engineer>/out/`.
3. Check the test stack answers: API `http://127.0.0.1:3096/health`, client `http://127.0.0.1:5196/`. If not, start them again (from this worktree):
   - database: `cd ci/throwaway && node db.mjs ../../server/prisma/migrations 54342`
   - API (reloads on change): `cd server && env -u CLERK_SECRET_KEY LOCAL_PG_URL=postgresql://postgres@127.0.0.1:54342/postgres PORT=3096 CLIENT_URL=http://127.0.0.1:5196 npx tsx watch --clear-screen=false --import "$(node -p 'require("url").pathToFileURL("../ci/throwaway/preload.mjs").href')" src/index.ts`
   - client: `cd client && VITE_API_URL=http://127.0.0.1:3096 VITE_CLERK_PUBLISHABLE_KEY= npx vite --port 5196 --strictPort --host 127.0.0.1`
   A fresh database is empty: testers make their own members with `?member=<id>`.
4. Carry on from the first unticked item above. Tick items here as they are done, with the commit.

## Rules for this run

- Work only in this worktree (`.claude/worktrees/live-fix`, branch `live-fix`, from live `main` 4c265c7). Never touch the other worktrees or the main checkout's uncommitted files.
- Fixers and testers are subagents run with the Workflow tool: one package of files each, no git, pictures required. The director reads every report, looks at the result, runs the tests, and commits by explicit path.
- The only push allowed is `live-fix` to `origin main`: once now for rounds 1 to 3 (the owner's order of 2026-12-05), once more after rounds 4 and 5 and the final checks. Nothing else is pushed, and no other branch is merged in. The layouts feature is asked about before it is pushed.
- The Guildhall redesign (`guild-ui` branch) is NOT part of this deploy.
- The scratchpad for this run: `C:/Users/User/AppData/Local/Temp/claude/e7ec494adb6af773/29b67bec-f6a0-4878-92d3-8ead24e217dd/scratchpad/` (`live/` for the site, `d3/` for designs and the robot).

## Log

- 2026-12-03 16:30 audit round 1 launched; 19:40 back: 88 findings.
- 2026-12-03 21:15 fix wave 1 and the robot's critique rounds launched (after a usage-limit pause).
- 2026-12-03 22:00 robot rounds finished; the courier (Tock) chosen and saved to design/mascots/tock/.
- 2026-12-03 22:05 round 1 committed (eaa7e9a); 22:10 round 2 build launched (five builders).
- 2026-12-03 22:40 round 2 committed (7ae6b17, 18b78a2). 22:43 round 3 launched: run `wf_88fac437-83c`, script `.../workflows/scripts/live-fix-iteration-wf_88fac437-83c.js`, args `{round: 3, leftovers: "docs/live-fix/round2-leftovers.md"}`. It paused at the usage limit and started its testers again by itself at 00:51. At 01:17 three of five testers were back (newcomer, student, robot); worker and sweep still walking. For rounds 4 and 5: the same script with args `{round: 4, leftovers: "docs/live-fix/round3-report.md"}` and so on.
- 2026-12-04 02:47 round 3 workflow back; 03:00 checked and committed (34ca15f). `client/scripts/shoot-ui.mjs` now takes `tz` (a timezone id) so testers can be at another time of day; the API reads the zone from `?tz=<minutes, as Date.getTimezoneOffset gives>`.
- 2026-12-04 02:50 round 4 launched: run `wf_77312bfa-def`, script `.../workflows/scripts/live-fix-iteration-v2.js` (the round 3 script plus timezones for the testers), args saved in the scratchpad `live/r4/args.json` (resume needs the same args). Beside it, read-only: the pre-deploy review, run `wf_137dd050-4a7`, script `.../workflows/scripts/live-fix-predeploy-review-wf_137dd050-4a7.js` (server safety, existing data and mixed old/new versions, the client rollout; each finding checked by a second reader). Its confirmed findings go into round 5's leftovers, or are fixed by the director between rounds when no fixer is working.
- 2026-12-04 03:05 final check done early: the data migration `20261203100000_rebuild_logged_minutes` tried on a private in-memory Postgres (PGlite) with rows as the old code wrote them (NULL and 0 totals, a correct total, no rows, unusable minutes: strings, negative, over a day, missing; another member's rows; a quest deleted long ago; 2000 rows on one quest). Every total came out as expected, and a second run changed nothing. Script: scratchpad `live/final/migration-trial.mjs` (run with the worktree path as its argument). Run it again only if the migration file changes.
- 2026-12-04 about 02:55: THE COMPUTER RESTARTED (Windows went from build 26200 to 26300, so an update) and took everything down: the test stack, round 4 (run `wf_77312bfa-def`, five minutes into its walk, nothing finished) and the pre-deploy review (run `wf_137dd050-4a7`, nothing finished). Nothing was lost in the code: the tree was clean at `8532d77`. The session came back only when the owner wrote "Try again" at 22:03 the same day. (The times in the two entries above this one are about fifteen minutes late: round 4 was launched at 02:48 and the migration trial ran at 02:52.)
- 2026-12-04 22:07 started again: database, client and API as in "How to carry on after a restart"; round 4 launched afresh as run `wf_d88e2ced-a78` (same script `live-fix-iteration-v2.js`; new args, because the zones depend on the hour: saved in the scratchpad `live/r4/args.json`); the pre-deploy review as run `wf_53164b70-bfb`. A new timer re-prompts at :17 and :47 (job `62b8b1ee`; it dies with the app, like the first one). If the computer restarts again: the same steps, and for a round cut off in its WALK phase launch it afresh with zones that are working hours at that moment; for one cut off in its FIX phase, resume it with the same args (`resumeFromRunId`), since the fixers' half-done edits are in the tree.
- 2026-12-04 22:28 the owner asked for distinct laptop and phone layouts, after the plan. 22:40 the layouts survey-and-plan (read-only) launched beside round 4 and the pre-deploy review.
- 2026-12-04 22:57 the usage limit stopped everything again (round 4 run `wf_d88e2ced-a78`: only the robot tester finished; pre-deploy review run `wf_53164b70-bfb`: the data area finished and was second-read, server and client not; layouts survey run `wf_69d645ee-344`: nothing finished). The servers stayed up. The session came back on 2026-12-05 at 10:44.
- 2026-12-05 10:50 PAUSED ON THE OWNER'S WORD. They interrupted with: "wait which layout are we using, I always preffered the space one, why is it back, did you not deploy the changes?" Answered: nothing is deployed (live is still 4c265c7); test pictures show the default theme (Night Line) because test browsers have no saved choice. Asked: deploy the three finished rounds now or wait for all five; and whether "the space one" is the Star Guild / Ring Line theme in the app or the Starlight mockup. UNTIL THEY ANSWER: start nothing (no round 4 relaunch, no layouts work, no push). A timer check-in during this pause answers in one line that the run is waiting for the owner.
- 2026-12-05 10:52 THE OWNER ANSWERED: deploy the finished rounds first (their words are at the top). The three stalled workflows were stopped (round 4 `wf_d88e2ced-a78`, pre-deploy review `wf_53164b70-bfb`, layouts survey `wf_69d645ee-344`). Lesson kept: three workflows at once used the whole allowance in fifty minutes and stalled twelve hours; from here one job at a time.
- 2026-12-05 10:55 the pre-deploy review's one finished area (existing data, mixed old and new versions; every finding second-read) found no blocker. PD2 (major) FIXED before the push: logged minutes are not the whole of the work, so a quest timed for 25 of its 60 minutes made the next plans shorter than the member's own estimates (down to 0.6 times); the floor is now 1 (`server/src/lib/scheduler/insights.ts` CLAMP, with a test). LEFT FOR ROUND 4, all minor and all needing an old open tab or two devices in the same instant: PD1 (a Settings save from a tab opened before the deploy erases days off; fix: carry `workDays` over in PUT /settings and have the client always send it), PD3 (an old tab's energy check moves today's end of work), PD6 (a busy time and a Settings save within milliseconds can overwrite each other; fix: one shared per-member queue for every write of `schedulerSettings`). PD4 is the intended repair (late quests are back on the list and planned first). PD5 is the watch list for this push: if `/health` stays at 4c265c7, read the Railway log; on P3009 mark `20261203100000_rebuild_logged_minutes` rolled back and redeploy (the SQL is safe to run twice). The server and client areas of that review never ran; the director checked their seams by hand: every new route sits behind the global `requireUser` (`server/src/app.ts`), `server/src/lib/auth.ts` is unchanged, the `?member=` seam in `client/src/main.tsx` is compiled out of production builds, the service worker went to `fg-v2` and stores only real pages and assets. The full findings: `.../subagents/workflows/wf_53164b70-bfb/journal.jsonl`.
- 2026-12-05 10:57 PUSHED `live-fix` to `origin main` (`4c265c7..210db67`, a fast-forward, 17 commits). Checks at that commit: server tsc clean and 883 tests, client tsc and eslint clean and 842 tests, production build passes and holds no dev sign-in seam. 10:58 Vercel served the new client; 10:59:45 Railway answered `/health` with `210db67`, so the data migration ran at start without trouble. Seen from outside: the live page opens on the sign-in screen with no console error; `/quests`, `/busy` and `/settings` answer 401 without a session, also with the dev header and the dev query; the preflight from the live site is allowed; a missing file under `/assets/` is now a 404, not the page. The docs after this line are local until deploy 2.
- 2026-12-05 11:05 for the owner's question about "the space one": three pictures of Today (Night Line, the default; Star Guild; Ring Line) sent to them. A member's look is kept on their own device (`fg:line`) and a deploy does not change it. Asked which look they mean and whether it should be the default for new devices (`DEFAULT_LINE` in `client/src/lines/current.ts`). Round 4 starts now, alone (one job at a time): script `live-fix-iteration-v3.js`, the robot tester's nine findings from the cut-off attempt carried in (`live/r4/robot-result.json`), the other four testers walk at real daytime hours in American zones; the review's PD1, PD3 and PD6 are in `round3-report.md` for the triage.
- 2026-12-05 11:06 ROUND 4 LAUNCHED, alone: run `wf_943646fb-cfc`, script `.../workflows/scripts/live-fix-iteration-v3.js` (v2 plus: `skip` leaves a tester out, `carried` gives the triager a finished tester's saved findings, and the agents are told rounds 1 to 3 are live), args saved in the scratchpad `live/r4/args-v3.json` (a resume needs the same args). Four testers walk (worker in Los Angeles at 11:05, student in Denver at 12:05, newcomer in Noronha at 17:05 then Helsinki in the evening, the sweep in Los Angeles with Kolkata, Moscow at night and Auckland); new member ids start with r4wb-, r4sb-, r4nb-, r4xb-. If it is cut off in its WALK: launch afresh with zones for that hour. If cut off in FIX or later: resume with `resumeFromRunId` and the same args. When it is back: read `round4-report.md`, run every check myself, look at the pictures, commit by path, tick round 4, then round 5 with `{round: 5, leftovers: "docs/live-fix/round4-report.md"}` and fresh zones.
- 2026-12-05 11:10 THE OWNER CHOSE: "the magical looking, ring line, also make the mascot not have those overly attention catching ears on the default page cuz it looks like a catgirl and is kinda out of place, it's good just not for the main page". Done by the director while round 4's testers were still only walking (no fixer had started, so the tree held nothing else): the Ring Line is the look for a device with no saved choice (`client/src/lines/current.ts`), and Tock goes without his neon ears on Today, both the figure in the panel and the small head mark there (the `ears` option of `courier()` and `tockMark()`; other pages keep the ears). Seen in pictures on a phone and a laptop: scratchpad `live/ears/`. Written into `round3-report.md` so round 4's triage and fixers keep both.
- 2026-12-05 11:23 the two owner changes are committed (`4716cda` Ring Line default, `9732869` no ears on Today, notes `1cbf63c`) and NOT PUSHED: the owner asked for the changes but did not say "deploy" for them, and the push was refused without that. Checked at that content: client tsc and eslint clean, 845 tests, production build passes (the server is untouched since `210db67`). ASKED the owner whether to deploy them now or with rounds 4 and 5. If they say now: `git push origin 1cbf63c:main` (by commit, so round 4's fixers' half-done files in the tree cannot ride along), then confirm the live bundle changed and `/health` names `1cbf63c`.
- 2026-12-05 11:34 THE OWNER SAID "Deploy now": pushed `210db67..2e67b58` to `origin main` (the Ring Line default, no ears on Today, and docs; client only). LIVE at 11:35: `/health` answers `2e67b58`, the page serves `index-BX6VuTpz.js` whose default look is `orbital`, the figure's chunk holds the ears switch, the live sign-in page opens in the Ring Line with no console error, and `/quests` still answers 401 without a session. Not seen by me: Today behind sign-in on the live site. So the standing rule from here: a change the owner asks for is committed and then pushed only on their word for that change (the push was refused without it); rounds 4 and 5 keep their own deploy, already ordered ("fix through 5 iterations then deploy fixed version").
