# Focus Guild — Plan

The living roadmap: what's done, what's open, in priority order. Current
state and how to run everything: `FocusGuildInstructions.md` → "Current
Build Phase". History with hours: `WORKLOG.md`.

**Status 2026-12-24:** `main` gained the first-open tour for new accounts, at the
owner's word ("afterwards just deploy it"): a pitch with sourced numbers, a pick
of the seven worlds, and a set-up done with the member's own quests. Client
only, no migration. `docs/FIRST_OPEN_TOUR.md`. Open: whether real new people
finish it, a try on a real phone, and the mascot's new name and look
(`client/src/tour/guide.tsx`).

**Status 2026-12-23, the intro film:** built on branch `claude/project-thread-awzylp`
(draft pull request, not merged, not deployed). A film of 3:00 that is the pitch and
the website's first screen for a signed-out visitor; their own words become its first
quest. This is the fourth cut. The third answered Alex's notes on the second: the opening is light pencil
on dark paper again, a hole opens in the laptop and pulls him in, the new world has no
colour but his (faded) and the slimes', his quests go round the crystal, and nobody speaks
aloud any more (music, sound effects and written lines). The fourth, after "make parts of the video cooler", has a focus machine
that really works, a mirror floor and brass rings inside the crystal, and giant wheels on
the horizon. No server, database or
deploy-setting change. Open: Alex's verdict on it, and a try on a real phone. Everything
about it: `design/intro/README.md`.

**Status 2026-12-05:** `main` moved again, at the owner's word ("you need to deploy
the previous rounds of changes, with the new mascot and major bug fixes into the
actual website first"). It is the branch `live-fix` (worktree
`.claude/worktrees/live-fix`), a fast-forward of `4c265c7`: three rounds of an
audit-and-fix run that began on 2026-12-03. Round 1 repaired what hid or lost
things (late and put-off quests back on the list and in the plan, logged time
that adds up, saves that say when they fail); round 2 gave the app plain names
and navigation, busy times, days off, and Tock, the guild courier robot, in the
duck's place; round 3 fixed what five testers living a busy day found (67
findings). One migration, data only (`20261203100000_rebuild_logged_minutes`).
Rounds 4 and 5 and distinct phone and laptop layouts are still to come on the
same branch. The whole record: `docs/live-fix/PROGRESS.md`.

**Status 2026-11-13:** production is `main`, pushed on 2026-11-13 at the owner's
word ("deploy") after they had tried it on a throwaway database. It is the
branch that was `improve-loop`: this commit, a fast-forward of `08d40fb`
(`GET /health` on the server names the build that is running). That push
carried October's scheduler work (fill the time, breaks, the slider, dragging,
rotation, quests in one go, rounds that repeat weekly), the launch prep of
2026-11-07/08, and the director-and-coders loop of 2026-11-11 (last row of the
table below), with one migration (`20261019000000_one_sitting_and_repeat`,
additive). The only thing built and not yet out is the iPhone app (next
paragraph); one other piece of work waits on a decision (see "Parked branches").

**Status 2026-11-20, the iPhone app:** branch `ios-app` (worktree `.claude/worktrees/ios-app`,
on top of `main`, pushed, not merged) turns the client into an iPhone app. Everything that
can be built and checked without the owner is done: every screen seen in the iPhone
simulator in all seven looks on every push, a real sign-in end to end there (restart
included), clean lint, store pictures from the simulator. What is left is the owner's:
the Apple Developer account and secrets, the public pages' three details, Clerk, the word
to deploy, a real iPhone, the submission. The iPhone changes alone: `docs/IOS_CHANGELOG.md`;
the website and server changes that share the branch: `DEPLOY.md`, "What else ships with
ios-app". The gates and the steps: `docs/IOS_APP_STORE.md`; the next loop:
`docs/LOOP_HANDOFF.md` and `docs/LOOP_GRAPH.md`. Two migrations wait for the deploy
(`20261113000000_device_sessions`, `20261113120000_calendar_feed_token`).

---

## Done (September 2026)

| Phase | What | Commits |
|---|---|---|
| 0 · Launch | Shipped the scheduler revamp, juice pass and tracker/CAS, which had sat unmerged since June. Fixed tracker codes being reused after deletes. | `32a8e38` |
| 1 · Presets | Tracker preset packs (IB Guild, Bad-week minimal, Projects & work) and new-item templates, plus last-domain memory | `748a591` |
| 2 · Chronicle | Activity log, versioned permafile, AI context bundle. Fixed quests editable/deletable by any signed-in user (IDOR). | `ec5d8b9` |
| 3 · Connections | ICS calendars the planner routes around; `/inbox` capture into the Parking Lot | `37a0987` |
| 4 · Ask the Guild | Claude over permafile + tracker + log, with tap-to-apply suggestions; one personal access token (`fgpat_`) for everything | `6a80606` |
| 5 · MCP | Claude Desktop / Code connector in `mcp/` | `e298035` |
| + PWA | Installable app, offline shell, share target | `870ecb0` |
| + Plan feed | Plan published as a subscribable ICS feed | `a1c00eb` |
| + Import | Bulk quest import from pasted text; client test runner | `084890f`, `95daa53` |
| + Scheduler overhaul | Scenario lab (`npm run lab`). Real sittings, real breaks, deadline preemption, pacing past the horizon, idempotent replan, honest "why now", peak hours for heavy work, starter push, load levelling, time hints for dailies. **Fixed "Not Today" deleting quests.** | `4e7de29`, `d3f3e50` |
| + Insights | Feed notes for overdue quests, routines crowding out quests, undated backlog pace; working-hours suggestion; self-correcting estimates from logged focus time; half-hour working hours | `5688211` |
| + Population lab | `npm run lab:pop`: thousands of simulated people plan and live a week, graded against an optimal oracle. Fixes: triage (keep the most deadlines, LOW before MED before HIGH), reconcile (deadline work gets what really fit), replans can move later work for a deadline, overrunning quests stay in the plan, check-in cap on today only (was landing on tomorrow), long breaks counted, focus window for light days, chronotype setting, routines at their own time and full length, routine top-up on replan, Feed replans on a new day. Deadlines met 43% → 57%; 68% → 89% of the best possible | `8e501f7` |
| + Agent team round | A director plus coder and tester agents, each coder in its own worktree, merged one at a time behind the labs. Hours past midnight (22–06). Estimates learned from the first finished quest. Quest sessions (a quest's sittings stay together; quests up to 90 min in one sitting; due-today work first). Replans that survive a day (no growth after the last block, check-in cap all day, nothing left behind `now`). Reasons written from the finished plan and shown on normal tiles; a "won't finish" banner with tap-to-apply choices. Fuzz lab (`npm run lab:fuzz`) and its fixes (unique block ids, late and orphan pins, NaN moves). A planner crash fixed. Deadlines met 59% → 64%; 90% → 94% of the best possible; same-quest-picked-up-3-times 33% → 6% | `6618096` … `e8809fd` |
| + Quickstart, manifest | Asked for by the owner on 2026-10-10: "under advanced features", connect Google Calendar and "a clearly defined syntax for moving information around and porting quests", for an AI to write later. **Advanced** (`/advanced`): a hub at the foot of Settings. **Quickstart** (`/advanced/quickstart`): Google Calendar connected by its secret iCal address, with the steps on the page and the pasted link checked as it is typed; the plan feed with an "Add to Google Calendar" link. **Manifest**: the quick-add grammar (now with exact dates and every editor setting) plus steps by indent, hour logs, quoted titles and comments; importer with a line-by-line preview, `POST /manifest/import` (one transaction, `dryRun`), `GET /manifest/export`, and a dated guide to hand to an AI. Specified in `docs/QUEST_MANIFEST.md`. No migration. The grammar work of 2026-10-06 that sat uncommitted in the main checkout is folded in. Goes out together with "Steps, hour logs, journal": `track:hours` and the Records row on the hub need that branch. | branch `quickstart-connections`, deployed 2026-10-11 |
| + Your AI | Asked for by the owner on 2026-10-11: "some way for the popular AIs to be API connected into the app by the user". `/advanced/ai`: Claude, ChatGPT, Gemini, Grok, Mistral, DeepSeek, OpenRouter or any OpenAI-compatible address, connected with the person's own API key. The key is checked with the provider before it is stored, sealed (AES-256-GCM), and never sent back. Break down, Ask the Guild and a new list writer on the importer (notes in, manifest out, previewed before anything is made) run on the one marked in use, with the server's own key as the fallback. Migration `20261011000000_ai_connections` (one new table, idempotent). Not yet called with a real key for any provider. | branch `quickstart-connections` |
| + Follow-up round | A quest's max session is honoured (a "max 15" quest got one 45-minute block); plans are made in whole minutes. Routines with no hour keep one time of day and step aside for a deadline the plan is short on. Half an hour is kept free for a meal on a day worked through midday. `GET /health` reports the commit that is running. A unit test for the planner crash of `e8809fd`. Deadlines met 64.2% → 65.0%; 94.4% → 95.0% of the best possible; routine in front of a short deadline 18% → 7% of people; no pause at midday 17% → 0.2% | `6aa20b3` … `b2e43c5`, deployed 2026-10-09 |
| + Steps, hour logs, journal | Asked for by the owner on 2026-10-10. **Steps**: sub-quests nest three tiers and count towards the main quest (rollups over the subtree, planner schedules leaves only, completing or deleting a parent takes its steps along); on a quest's row "Steps" is a dropdown, and the editor has a "Part of" menu. **Hour logs**: quests with no estimate, where time is written down by hand and adds up; never planned or late. **Journal**: `/chronicle` is a plain notebook of what was written by hand; the Logbook's four tabs moved to `/advanced/records`. No migration. | branch `quests-hours-journal`, deployed 2026-10-10 |
| + Director-and-coders loop | Asked for by the owner on 2026-11-11: find what gets in the way and fix it, directing cheaper coders. **True labels**: deadlines in calendar days with the time when it matters; a date picked in the editor means the end of that day (it was the start, so "due tomorrow" read late all of tomorrow). **The member's day**: rounds, streaks and the fuel check turn over at the member's midnight, not at UTC's (4 pm in Pacific time). **Start anywhere**: Start on every quest's sheet, one focus timer for the app, a chip on every page while it runs. **Undo** for a mistaken tick, quests and rounds, exact (a completion leaves a receipt). **After hours**: "Have time now?" 30 min / 1 hour / 2 hours, and the planner bug it exposed fixed (added time went to work due later while a quest due that night was called impossible). **Shorter forms**: the editor's first screen is title, deadline, how long, priority; Settings shows the scheduler's eight weights only on request. **Duplicates** noticed by the jot box and left out by the importer. One completion path (`useCompleteQuest`) instead of six. Names and 44px tap areas for buttons. Tests 558 server, 137 client; `lab:week` 18/24 to 19/24 deadlines. | branch `improve-loop`, `6009517` … `e3b5d74`, deployed 2026-11-13 |

---

## Still open

### Scheduler, in priority order (measured by the labs)
1. **A replan with nothing changed still adds work: fixed on a branch, waiting on a decision.** Two causes were found. (a) Generate reserves a rest after a block; a replan sees kept blocks as walls with no rest and fills the rests. (b) The budget gives a long-term quest one sitting per day per pass, so every pass finds another light day. Branch `replan-keeps-breaks` fixes both: kept blocks carry their rests, breaks give way only to a deadline that can still be met, and generate and replan repeat until a pass changes nothing. On seed 7 (1 000 people): `replan twice differs` 43.8% → 0, `no-change replan changed the plan` 30.5% → 0, `no-break after a replan` 54.8% → 15.9%; **deadlines met 64.2% → 63.7%**, over the 0.3-point limit, so it is not merged. The loss is the breaks themselves: the lab's people don't tire, so work planned into a break counts as work done (see Design decisions). Open on that branch before any merge: `reason-false` 0 → 15.1% (reasons written before the last pass), `tiny-block` 4.0% → 8.0%. What does not work, measured: making the budget count kept work per day (−2.0 points), repeating passes without the rests (first plans lose their breaks: `no-break` 0.7% → 20%), letting breaks give way to quests that can't make it anyway (−1.0).
2. **Routines, what is left.** A routine missing from a day with room rose 0.9% → 2.6% of people (an untimed routine is now skipped today once its time is two hours gone, and the time it is judged by can differ from where a crowded day put it). Today's routine off its usual time: 12.9% (most are routines that stepped aside on purpose; the check doesn't tell them apart yet). Routines only step aside on generate and on the plain replan, not after an edit or an insert. Still in front of a short deadline: 6.9%, mostly where moving it frees less than a sitting.
3. **Meal gap, what is left.** On by default (`config.mealGap`, 30 min between 11:30 and 14:00) with no switch in Settings and no way to say "I eat at 1". Nothing for hours that run past midnight. Add both to Settings.
4. **Learn the energy curve** from behaviour and offer it as a one-tap suggestion (33% of night owls who never open Settings still get heavy work in their slump). Started, parked.
5. **Fragments that remain:** `fragment-dose` 20% of people, `week: snowball` 12%, `interleaved` 7%, `fewer-on-time` 12%.
6. **Estimates in the first week:** new users reach 87% of the best possible against 94% for returning ones; knowing each person's factor would give ~94.5%, so the rest is first-week learning speed.
7. **After hours:** opened after quest hours with something small due tonight, the Feed is empty plus a banner. Add an insight with a "Start now" action. Working hours stay a hard wall for planning.
8. **Banner:** "move the deadline" is +1 day and may need a second tap; compute the first date it fits (additive field on the issue).
9. Smaller: night-shift users — the Feed groups by calendar date, `planner.meterAt` resets at midnight, the check-in lookup uses the UTC date; daylight-saving changes shift blocks an hour (single `tzOffsetMin`); generate at 200 quests × 30 days takes ~240 ms and grows faster than linearly; on compact Feed tiles the delete button overlaps the load dots; fuzz: `minutes:over-planned, kept blocks not trimmed` 3% of cases, one ui-tier case of a block longer than its quest's max session (`npm run lab:fuzz -- --show 1431`).

10. Found 2026-11-11, in fill mode: a quest that cannot make its deadline gets no leftover time (work that is not dropped always takes the slack first); room under 15 minutes after a short quest stays empty; the randomised fill test fails on one seed in 2000 (`SEEDS = 2000`, seed 1609, a 4-minute block), before and after that day's fix. On the Route: the stop sheet's buttons are about 30px tall, Earlier/Later lose keyboard focus when they turn disabled, and the slider's reset button disappears under the finger.

### UI, after the 2026-10-06 refresh (rules are in the Bible → "UI rules" and "Craft checklist")
- **Departures is built** (2026-10-08; deployed 2026-10-10 with the lines): theme, board rows with a status column on Route and the quest lists, the yellow sign with a flip clock, the night platform scene, and the route vocabulary. Not yet in board style: Stragglers, Expeditions, Mileage, Logbook, Settings, the block drawer and the quest editor wear the colours and type but keep their earlier layouts.
- **Lines, first set** (2026-10-09; deployed 2026-10-10 at the owner's word, with the Night Line as the default): the theme engine, a picker in Settings, and five lines made from the owner's 25 reference stills by the director-and-coders pipeline in `design/lines/PIPELINE.md`. The owner's verdict the same day: "just a different colorway each time".
- **Lines, second and third pass** (2026-10-10, branch `ui-refresh`, **not deployed**): all five rebuilt around one still each, as cabin corners with their own objects, a signature object in the sidebar, and a textured backdrop; then, because the owner wanted "small elements … borders, symbols, small pictures" more than a picture header, a painted ornament kit per line (frames, trims, badge, label mark, title rule, tailpiece, empty-state picture) worn by every page. Gallery of real screenshots: https://claude.ai/artifact/KWThCeaU1vBQwErydtjx9f. **Waiting on the owner:** whether the kits are what was meant, which line is the default, and whether to deploy.
- **Lines, fourth pass: materials and movement** (2026-10-11, **deployed** at the owner's word, unfinished): textured surfaces, a live sidebar, stepped animation for small pieces. Timber is done. **Still to do**, each from its kit in `design/lines/TEXTURE.md` with `CODER_PROMPT_TEXTURE.md`: Ring (leaf-print sidebar tile, `wall.ts`, bold backdrop, crown, moving mark and rule), Salvage (copper sidebar tile, bold backdrop, crown, moving mark and rule), Abyssal (everything), Night (everything). Both coders were stopped by the usage limit part-way; their files on disk were kept. After that: a new gallery, and the owner's verdict.
- **Guild themes and the Route fixes** (2026-10-11): deployed as `504a615`. Spire Guild and Star Guild sit beside the five older lines; Night is still the default. Steps and stragglers show their names on the Route; the block card fits a wide screen. Still open: whether the older lines are redone in the painted finish or retired.
- **Fill the time, fixed rests, long breaks, the Time available slider, drag to rearrange** (2026-10-11 and 12, branch `ui-refresh`, **not deployed**): see the Bible section "Fill the time, five minutes apart, a break every two hours". Checked: 483 server tests (34 in `fill.test.ts`, one a randomised day of replans, finishes and drags, also run over 2,000 seeds); every endpoint, the slider, the menu's steppers, a drag and the Earlier and Later buttons against a local server on the test account. **Not checked:** the three scheduler labs do not run this mode; the owner's own data; a real touch screen. **Open:** the lunch half hour is still kept (the one exception to "always fill"); the check-in page still asks for hours, which the slider overrides; "Plot a new route" does not know how long you have already worked, so the first break after it is measured from now.
- Open on lines: not tried on a real phone, only at phone width in a headless browser; each line has run live for about fifteen seconds without errors but has not been watched for long; on a phone the window opening is only about 70 px tall; the sidebar object is desktop-only; Expeditions, Mileage, Trophies and Records were not photographed with the kits on (the sample data does not cover their API calls), so their hand-built boxes are framed by a rule that has only been seen on Settings; the owner may want the picture header smaller or optional now that the kits carry the theme.
- Ideas the owner may want next: a sound for the departing visitor; the window on the sign-in screen; a line per season.
- Still to do from the craft audit: filters, sort and the Feed's selected day in the URL; arrow-key movement through lists. (Focus trapped in sheets and returned on close: done 2026-11-07, `lib/useDialog.ts`.)
- Before launch, from `docs/NEW_MEMBER_TESTS.md`: try a real screen reader and a real phone. (Done 2026-11-08: the sign-in screen says what the app is; case 12, server down, passes.)
- Bring the remaining screens to the list style: Chronicle, Connections, Tracker presets / markdown, the quest detail sheet, focus timer, spin wheel, plan insights and the "won't finish" banner.
- The quest editor is still one long form: put title, priority, deadline and estimate first and fold the rest under "More".
- Client lint has ~30 `react-hooks` errors that predate the refresh (set-state-in-effect, purity); none block the build.
- The dev account's duplicated quests make every screenshot look broken; see Duplicate detection below.

### Product
- **Duplicates, what is left.** The jot box says when a title is already on the list and the importer leaves such quests out (2026-11-11). Not done: the copies already in the dev account are still there (nothing merges or removes them), and the quest editor does not check.
- **Small quests earn almost nothing.** XP is minutes / 5 times load / 5, so a ten-minute easy quest is +1 XP (it could be +0 until 2026-11-11). The things ADHD makes hardest, an email or a phone call, are the least rewarded. The formula is the owner's (the Bible's "XP Rules"): a floor of about 5, or a flat bonus for finishing anything, is the owner's call.
- **A member's timezone is not stored.** The web client sends it on every request; a caller with no browser (a personal access token, the MCP connector) gets UTC days, as before. Keep the last offset seen on the member. Also: a day is always 24 hours, so the two daylight-saving days are an hour off; and `applyMidnightRollover` in `lib/streak.ts` is never called (a streak pauses at the next completion, not at midnight).
- **The editor has no time of day for a deadline.** The jot box does ("by fri 9pm"). A date picked in the editor is the end of that day, and changing the date of a quest timed by jot drops its time.
- **Undo, what is left.** The Route re-plans after an Undo; Today's Next stop card does not until the next reroute. An Undo is refused when anything was completed after it (undo that first), and after ten minutes.
- **Importing a list that adds steps to a quest already on the list** leaves the whole quest out, or (box unticked) makes a second copy. See "Importing never updates" below.
- **Before other people use it:** there is no "export everything" or "delete my account"; axe should be rerun on every page (make `axe-core` a dev dependency so it can run without a CDN); the phone's New quest button still floats over content, against the UI rules; Mileage is a page of zeros for a new member.
- **Overdue quests** surface via insights and Rescue; consider a one-tap "move all to tomorrow".
- **Tracker one-line quick-add** (deferred from Phase 1): reuse the markdown line grammar, e.g. `EE intro > write one ugly paragraph @EE due:fri cas:c`.
- **Google sign-in for calendars: not built, on purpose.** Quickstart connects Google Calendar by its secret iCal address. A "Sign in with Google" button needs the owner to create a Google Cloud project and OAuth client (and put its id and secret on Railway), a table for refresh tokens, and either Google's verification of the app (the calendar scope is a sensitive one) or "testing" mode, where the sign-in lapses every 7 days. For one person that is more work and less reliable than a link that never expires. Worth doing only if other people are going to use the app.
- **An AI that fills the Guild from outside.** Inside the app this exists now (Your AI, and the list writer on the importer). What is still missing is the other direction: an `import_quests` tool in `mcp/`, so a chat in Claude Desktop can create quests. It would be the connector's first write that lands in the active list, so decide whether it asks first. `POST /manifest/import` has a `dryRun` for it.
- **Your AI, what is left.** (a) Try each provider with a real key; the adapters are tested against the documented shapes only, and Gemini's OpenAI-compatible endpoint is the likeliest to differ. (b) Set `AI_KEYS_SECRET` on Railway so saved keys survive a change of Clerk keys. (c) Answers arrive whole; long ones (Ask the Guild on a slow model) would feel better streamed. (d) No per-day spending cap: each press is one request on the person's own account, and nothing runs unasked, but a cap would be a kindness. (e) Claude calls do not use the server-side refusal fallback, because the installed SDK (0.96) does not have it; a refusal is reported as one.
- **The manifest is parsed in the browser.** The line grammar lives in `client/src/lib/`; the server takes the parsed tree. Text posted straight to the API (from the inbox, say) would need the parser on the server too: move `quickAdd.ts` and `manifest.ts` somewhere both can import, without the icons.
- **Importing never updates.** An export imported again makes copies. Updating in place needs ids in the manifest and a diff screen like the tracker's markdown import.
- **Calendar write-back via OAuth** (Google / Microsoft) and **Google Classroom** assignments, only if ICS links and the inbox aren't enough.
- **Gemini Spark / other agents:** the MCP connector in `mcp/` is local (stdio). A hosted (HTTP) version would let cloud agents read the plan and add to the Parking Lot.

### Parked branches (local worktrees under `.claude/worktrees/`, not pushed)
| Branch | What is there | State |
|---|---|---|
| `calendar-feed-token` (worktree `.claude/worktrees/calendar-feed-token`) | 2026-11-14, cut from `ios-app`. The plan feed has its own read-only token (`fgcal_…`, `users.calendarFeedTokenHash`); `/calendar/<token>.ics` takes only that; `requireUser` refuses it as a bearer token; the request log hides the feed token and the inbox's `?token=` (`lib/requestLog.ts`); Connections and Quickstart make, show and replace the feed link apart from the personal token; privacy, support, terms and the data map say so. The app is built in `server/src/app.ts` now and `index.ts` only listens, so `server/src/app.test.ts` can walk every route. | **Merged into `ios-app` on 2026-11-14** after the director read its three commits, reran both suites and tried it with curl on a throwaway database; it ships when `ios-app` is deployed (one migration, `20261113120000_calendar_feed_token`). Old feed links stop the moment it is live: see `DEPLOY.md` → "The calendar feed token". The worktree and branch can be removed. |
| `scheduler-coverage` (worktree `.claude/worktrees/scheduler-coverage`) | Everything the scheduler gained since 2026-10-11, never deployed: fill the time, the gap, long breaks, the slider, dragging (`ui-refresh`), the crowded-week fixes (2026-10-15), and rotation, quests in one go and routines that repeat weekly or every few days (2026-10-19). Merged with `main` @ `08d40fb`. Has a migration. | Merged into `improve-loop` on 2026-11-11 and deployed with it on 2026-11-13; the worktree and branch can be removed. |
| `improve-loop` (worktree `.claude/worktrees/improve-loop`) | The release candidate of 2026-11-11: the launch prep of 2026-11-07/08, all of `scheduler-coverage`, and the director-and-coders loop. | **Deployed 2026-11-13: it is `main` now.** Branch new work from `main`; this worktree and branch can be removed. |
| `improve-loop-a` (worktree `.claude/worktrees/improve-loop-a`) | Three coder rounds made while the merge was running. | Merged into `improve-loop`; the worktree and branch can be removed. |
| `replan-keeps-breaks` @ `b14e997` (worktree `agent-abaaa678aca7b13f9`) | Scheduler item 1: rests after kept blocks, breaks give way to a meetable deadline, passes repeat until stable. Branched from `9f8087a`. | Works and is measured (numbers in its commit message). **Needs the owner's call**: keep breaks in replans at about half a point of simulated deadlines, or leave replans as they are. Then fix `reason-false` and `tiny-block`, and merge the current branch into it. |
| `worktree-agent-aaaf4994560cafbaa` (uncommitted) | Start of `suggestChronotype` in `insights.ts` plus lab changes | Early; based on `8e501f7`, so it needs a merge of the current branch first. |
All other agent worktrees are merged and can be removed (`git worktree remove <path>`).

### Ops, needs the owner
- Set `ANTHROPIC_API_KEY` on Railway (Ask the Guild, Quest Decomposer).
- Rotate the Neon password (exposed in a screenshot in May).
- Create a Neon **dev branch** and point `server/.env.local` at it. Local testing currently writes to the production database, and auto mode blocks schema changes there.
- Switch Clerk to production keys (the sign-in shows "Development mode").
- On a phone: install the PWA, share into it, connect a school calendar, subscribe to the plan feed.
- **The iPhone app** (the eight steps in `docs/IOS_APP_STORE.md`): join the Apple Developer Program and add the four secrets; fill in the operator name, contact address and province on the three public pages and read them; check Clerk's sign-in methods (Sign in with Apple if any social sign-in is on); deploy `ios-app`; run the TestFlight job; go through the phone checklist; submit.
- **The calendar feed token** (built 2026-11-14, merged into `ios-app`, so it goes live with that deploy): afterwards, on the live site, make a new plan link (Connections or Quickstart), add it to your calendar, remove the old Focus Guild calendar there, and make a new personal token (Connections, Inbox), giving it to the inbox automations and the Claude connector. The old link held the personal token and has been written to the host's logs on every fetch, so the old token should not stay valid. Steps in `DEPLOY.md` → "The calendar feed token".

---

## Design decisions worth not re-litigating
- The scheduler's layers have one job each: **the budget decides how much** per day, **the constructor decides the order**, **the break policy decides rest**.
- Suggestions from AI are **tap-to-apply**, never silent writes; the same goes for "Schedule as quest" in the tracker.
- Captured items (inbox, share, MCP) land in the **Parking Lot**, never the active list.
- Markdown import treats a missing field as "not asserted", never "clear it", and never deletes items.
- When deadlines can't all be met, the plan keeps **as many on time as possible**, and gives up LOW before MED before HIGH. Hopeless quests still get leftover time; they don't take a finishable quest's slot.
- **Deadline safety beats stability** on replan, but only for quests that can still make it.
- Routines are personal time: they keep their own hour even outside quest hours.
- **Finishing today's plan means done for today.** A replan after a session never adds non-urgent work to today; deadline work that became necessary is the exception.
- A quest's sittings stay together (a session), and a quest of up to 90 minutes is done in one sitting on one day.
- Reasons are written once, from the finished plan (`explainPlan`), and every clause must be checkable against it. Say less rather than something that might be false.
- Working hours that end before they start run past midnight; a person's day ends when their session does.
- **The population lab's people don't tire.** Each planned block is done with a fixed probability, whatever came before it, so minutes planned into break time count as minutes worked and "deadlines met" goes up when a plan has no breaks. Read a small loss there next to `no-break` before calling a change worse; the 0.3-point merge limit assumes the loss is real.
- A routine with no hour of its own has one time of day, the same every day, and is treated like a routine with a time: skipped today once it is two hours gone, never dropped on "now". It may step aside for a deadline the plan is short on (later the same day); a routine with an hour never moves.
- A meal is free time, not a block: nothing shows in the Feed, the half hour is simply never planned. Nothing is taken when a class, a lunch date or a routine already breaks the span.
- A quest due later this very minute is still reported short: plans are made in whole minutes, but which quests are due is read from the real clock.
- How to run a team of agents on this repo: one job per agent, each coder in its own worktree, at most two or three at once, each told to commit after every step; the director merges one branch at a time and reruns `npm test`, `npm run lab`, `npm run lab:pop` and `npm run lab:fuzz` after each merge. The grader is a judge: checks may be added, never weakened.
- Migrations are **idempotent**, because Railway runs `migrate deploy` on boot and a failing migration takes the server down.
