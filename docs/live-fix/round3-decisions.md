# Round 3: what was found and what is being fixed

Five testers walked the round 2 build (7ae6b17) on 2026-12-04, from about
00:50 to 01:50 Los Angeles time: a worker's busy day (W), a student's day (S),
a newcomer's first fifteen minutes (N), the robot (R) and a regression sweep
(X). Their 67 findings are in `round3-findings.json`, as given. Every finding
that named a file and line was opened and checked; each cause was real. None
was dropped as wrong.

## What the testers agree on

What works now: quests stay visible in every state, busy times save and are
planned around (round 2's "GET /busy is empty" is fixed), Undo, Not done and
Bring back work, the names on tabs are plain, days off work, pins survive a
re-plan, the timer survives a reload, and Tock looks detailed and glowy.

What is still wrong is mostly **time**, and it is what the owner meant by
"stuff isn't connecting properly":

1. **The energy check moves the day into the night** (W3.1, N3.2, X3.1). The
   page shows the working-hours window (9h, until 6 PM) but saves the number
   as "minutes from now". Saved at 1 AM, work is planned from 1 AM.
2. **"N of today is free" is false** (S3.2, X3.2, part of W3.1). The Plan
   counts the night as free time and ignores the server's own summary, then
   offers a Fill that does nothing.
3. **A plan never hears about changes made elsewhere** (X3.3, S3.3, S3.7).
   Quests added on another device, by import or MCP, or in a tab that never
   loaded the plan, are not planned until a manual Re-plan; Settings even says
   "Plan updated" when nothing was re-planned.
4. **The plan does not follow what the member says** (W3.2, W3.5, W3.6, S3.1,
   S3.4): "urgent" lands after work due next week, "by fri" on a Friday means
   next week, a meeting typed in the box becomes work, a routine stays inside
   a lecture, steps are planned out of order.
5. **Tock is where nobody looks** (R3.1): on a phone the panel is 1345 px
   down, so the seal plays unseen. The focus ring counts estimates, not time
   focused (R3.2, S3.5), routines can close "every ring" alone (R3.3), and the
   night line says "the rest can wait for tomorrow" at 1 AM with work due today
   (S3.8, R3.7, N3.7).

## Decisions where testers or earlier rounds disagree

- **The time available (W3.1 / N3.2 / X3.1).** Round 1 made the energy check
  and the slider one value, "minutes from now". That stays one value, but the
  window now starts at `max(now, today's work start)` while it is before the
  working day, and at now during or after it (an evening session is a real
  choice). An untouched slider saves no time at all: the energy level only,
  the working hours stay. The label and the saved value come from one place:
  the server returns `available.from`.
- **"urgent" / "asap" (W3.2).** The worker asked for both a deadline of
  today's end and a placement bonus. We give only the bonus: an invented
  deadline would turn the quest "Late" at 17:00 for no reason the member
  gave. HIGH now beats MED quests with no near deadline within a day, and
  "Why this?" says so when a High quest still sits late.
- **Busy blocks come back as type `fixed`** (round 2 leftover). The planner
  relies on `fixed` internally. The contract is amended instead of the code:
  a busy entry's block is recognised by `source: 'busy'` (and `busyId`); its
  type may be `fixed` or `calendar`. The Plan checks `source`.
- **Where Tock sits on Today.** Round 2's tock builder asked to keep the panel
  in the side column "so the first screen stays free". The robot tester and
  this round's rules overrule that: on a phone a compact Tock row (figure,
  three rings with numbers, one line) sits right after the masthead; the full
  panel stays in the side column on wide screens.
- **The Energy strip on the Plan (W3.8, N3.6).** Not fed from the check-in
  (a model change); it is renamed "Focus through the day" and the Plan shows
  the level the member chose ("Energy today: Low, from your check").
- **Expeditions in the sidebar (N3.9).** Round 2 said the sidebar shows every
  page. It still does, but Expeditions moves below the main pages with the
  other More pages, so phone and laptop group it the same way.
- **Re-planning after changes elsewhere (X3.3).** Rather than re-plan on every
  write route, `GET /schedule` re-plans when the stored plan is older than any
  change to the member's quests (one place catches other devices, import, MCP
  and steps). Settings saves re-plan on the server, as busy entries already do.

## The packages (eight fixers at once; no file is in two)

### A. Planner core (server) — `planner`
Files: `server/src/lib/scheduler/**` except `available.ts`, `todaySummary.ts`
and their tests.
- W3.2: an additive HIGH placement bonus that does not depend on the
  deadline; "Why this?" (explain.ts) names priority when a High quest sits late.
- S3.1: refreshRoutines drops a kept routine block for today that overlaps a
  fixed or busy block, so it is placed again; routinesAside keeps moved
  routines inside the working window.
- S3.4: steps of one quest are planned in list order (a post-pass that
  hands the siblings' time slots out in order is enough); "this finishes it"
  only on the last open step's last block.
- W3.4: reorder_block can move a block into a free slot before a fixed or busy
  block; when an edit cannot change the plan it says why (an error the client
  can show).
- W3.7: no blocks shorter than 5 minutes when re-planning at a minute boundary.
- N3.3 and the round 2 leftover: the "past its deadline" insight only for late
  quests with no block in the plan, and it says "Late quests", not Stragglers.

### B. Routes, time window, staleness (server) — `routes`
Files: `server/src/routes/schedule.ts`, `checkin.ts`, `settings.ts`
(and their tests), `server/src/lib/scheduler/available.ts`,
`server/src/lib/scheduler/todaySummary.ts` (and tests), `server/src/app.ts`,
`server/src/index.ts`, `server/src/lib/userConfig.ts`.
- W3.1 / N3.2 / X3.1: the window rule above, in `/available`, `/checkin` and
  the `available` the schedule returns; `POST /checkin` accepts
  `availableMinutes: null` (keep the working hours). summary.today counts the
  same window.
- X3.3 / S3.3: GET /schedule re-plans (keeping pins, as replanMember does) when
  any quest of the member was created or changed after the stored plan was
  made; PUT /settings re-plans and says so.
- S3.7: after an insert that leaves a feasibility issue, a full re-plan.
- R3.2 (server half): summary.today.loggedMin.
- Round 2 leftovers: mount `/busy` in app.ts; getUserConfig sets workDays.

### C. Energy check, Settings, the plan store, api types — `checkin`
Files: `client/src/pages/CheckIn.tsx`, `client/src/pages/checkInTime.ts` (+
test), `client/src/store/useScheduleStore.ts`, `client/src/lib/planEvents.ts`,
`client/src/lib/api.ts`, `client/src/pages/Settings.tsx`,
`client/src/pages/settingsForm.ts`, `client/src/lines/*/index.ts`.
- W3.1 / N3.2 / X3.1 client half; N3.6: the check starts with nothing chosen.
- S3.3: a change with no plan in the store reads the plan (the server re-plans
  if stale); Settings says "Plan updated" only when a re-plan answered.
- The store keeps `summary` and `days`; `whenPlanned()` for the one-line box.
- R3.5 / N3.4: the Settings switch is "Tock"; scenery hints lose "boarding".
- X3.9: the sticky Settings bar no longer covers a card.
- Round 2 leftovers: api types for `days`, `summary`, `replan(fillToday)`;
  `idempotencyKey` on focus and hours calls.

### D. The Plan page — `plan`
Files: `client/src/pages/GuildFeed.tsx`, `client/src/pages/planView.ts` (+
test), `client/src/store/routePlan.ts` (+ test), `client/src/components/
PlanInsights.tsx`, `client/src/components/MiniCalendar.tsx`,
`client/src/components/BusySheet.tsx`, `client/src/lib/departure.ts`.
- S3.2 / X3.2: the free-time card and the Fill notice from summary.today.
- W3.4 client half: tell the member when Earlier cannot move; "Do this next".
- W3.7 Plan half: "Fit them back in" whenever missed rows show.
- W3.8 / N3.6: strip renamed; the chosen energy level shown.
- W3.11: titles wrap on phones. W3.12: Pin toast with Undo, "back Monday",
  days off on the tabs. S3.6: one tab per horizon day, deadline dots on the
  calendar, no "Past date" tooltip. S3.13: Busy sheet defaults to work hours.
- N3.3 link label; N3.4 departure.ts labels; busy blocks by `source`.

### E. Adding things — `adding`
Files: `client/src/components/QuickAddBar.tsx`, `client/src/lib/quickAdd.ts`
(+ test), `client/src/lib/questForm.ts` (+ test),
`client/src/components/QuestModal.tsx`, `client/src/lib/questEditor.ts`,
`client/src/components/FAB.tsx`, `client/src/components/QuestOpenHost.tsx`.
- W3.3: the notice says where the quest went, after the plan has it.
- W3.5 / N3.15: "fri" on a Friday is today while 17:00 is ahead.
- W3.6: a meeting, call, class or shift typed with a time becomes a busy entry.
- N3.1: the editor opens over the page you are on.
- N3.13: the new-quest draft survives a reload.
- N3.4 / X3.5 / W3.10: Rounds and "a round" become Routines / "a routine".
- S3.14: a placeholder that fits a phone.

### F. Today, lists and the quest store — `today`
Files: `client/src/pages/Today.tsx`, `client/src/pages/todayPlan.ts` (+
test), `client/src/pages/Quests.tsx`, `client/src/pages/questGroups.ts` (+
test), `client/src/components/DailySection.tsx`,
`client/src/components/DeepStatsPanel.tsx`,
`client/src/components/BadgesPanel.tsx`, `client/src/components/QuestDetail.tsx`,
`client/src/components/HourLogs.tsx`, `client/src/store/useQuestStore.ts` (+
test), `client/src/lib/achievementCatalog.ts`, `client/src/lib/names.ts`.
- R3.1 (Today half): mount the compact Tock row after the masthead on phones.
- W3.7 Today half: Today uses the Plan's missed-block rule.
- W3.2 client half: High first on Today's Top quests and in Quests "By
  priority". W3.9 / N3.14: one count, plainly named. W3.10 / N3.10: plain
  words on Today and the quest sheet. W3.12: "back Monday". N3.11 / S3.14:
  the scene stays at the top; room for the +. S3.5: the Done list shows real
  minutes. S3.9: steps count updates. X3.4: hour-log load errors. S3.12 /
  N3.4: trophy texts. R3.4 (store half): the seal event fires at the tap.
- Round 2 leftovers: put-off routines shown as put off; notToday and bringBack
  update routines.

### G. Other pages, timer, import, app lifecycle — `pages`
Files: `client/src/components/Header.tsx`, `client/src/components/navModel.ts`,
`client/src/components/KeyboardShortcuts.tsx`,
`client/src/components/CommandPalette.tsx`, `client/src/pages/Rescue.tsx`,
`client/src/pages/Tracker.tsx`, `client/src/components/tracker/
TrackerItemCard.tsx`, `client/src/components/FocusTimer.tsx`,
`client/src/components/FocusTimerHost.tsx`, `client/src/store/useTimerStore.ts`,
`client/src/lib/manifest.ts` (+ test), `client/src/pages/QuestImport.tsx`,
`docs/QUEST_MANIFEST.md`, `client/src/lib/webResume.ts` (+ test),
`client/src/native/shell.ts`, `client/src/lib/accountDeletion.test.ts`,
`client/src/native/auth.test.ts`, `client/src/native/notify.test.ts`.
- N3.8 rank label; N3.9 Expeditions words and sidebar group; S3.12 G P for
  Plan and "Pick one for me" in the help; R3.5 palette entry; S3.10 steps and
  hour logs in the palette; N3.5 Late quests buttons; S3.9 (timer half);
  R3.2 (timer half); X3.8 flaky tests; X3.11 app lifecycle.
- Round 2 leftovers: a "Rest of" block's Complete only logs time;
  TrackerItemCard uses isCurrent || isPutOff; idempotency keys sent; import
  keeps `repeat`, `oneSitting`, `line`, and the doc says so.

### T. Tock — `tock`
Files: `client/src/components/mascot/**`, `client/src/lib/mascotLines.ts` (+
test), `client/src/store/useMascotStore.ts` (+ test), `client/src/lib/sfx.ts`,
`client/src/App.tsx`, `client/src/pages/NotFound.tsx` (new),
`client/src/hooks/useCompleteQuest.ts`, `client/src/lib/completionNotice.ts`
(+ test), `client/src/components/Toasts.tsx`.
- R3.1: the compact variant; the dock head nods on a seal.
- R3.2 / R3.3 / S3.5 (ring half) / N3.7: the focus ring counts real minutes,
  routines move only the routines ring, "every ring" needs a quest.
- R3.4: the seal is an animated beat that starts at the tap, with a sound.
- R3.6 / X3.6 / N3.5 (bubble) / R3.12: the bubble never covers a title and
  stays in the sidebar on a laptop.
- R3.7 / S3.8 / X3.7 / R3.9 and the round 2 leftover: honest lines, new states
  (early, day off, nothing planned, quests done), no garbled lines.
- R3.8: a newcomer is greeted and told who Tock is; the greeting fires in dev.
- R3.10, R3.11, R3.13 / X3.10, R3.14, R3.15 (not-found page), N3.12 (the
  reward toast shows trophies plainly), leftover sfxSqueak.

## Contracts between packages

1. **Time window (B → C, F, D).** `available` in every schedule response:
   `{ minutes, until, from }`, `from` an ISO time = the window start
   (`max(now, today's work start)` before the day starts, else now; for the
   working hours, the work start or now). `POST /schedule/:id/available
   { minutes }` sets `until = from + minutes`. `POST /checkin` takes
   `availableMinutes: number | null`; null leaves the time alone. C adds
   `from?: string` to `AvailableTime` in api.ts.
2. **Summary (B → C → D, T).** `ScheduleResponse.summary.today`:
   `{ dayOff, availableMin, plannedMin, openMin, usedShare, waitingMin,
   canFill, loggedMin }` (`loggedMin`: minutes of focus and hours logged today
   in the member's day). `ScheduleResponse.days: { date, dayOff }[]`. C types
   them and keeps both in the store as `summary` (or null) and `days` ([]).
3. **Settings (B → C).** `PUT /settings` re-plans and returns
   `replanned: boolean` in its data. Staleness lives in `GET /schedule`.
4. **whenPlanned (C → E).** `useScheduleStore.getState().whenPlanned():
   Promise<void>` resolves once no re-plan is waiting or in flight (at most
   about 5 s).
5. **Seal event (F → T).** `useQuestStore.complete` dispatches
   `fg:departed` (detail `{ id }`) before awaiting the server, and
   `fg:departed-failed` (detail `{ id }`) if the call fails.
6. **Focus logged (G, F → T).** After a focus session or an hour entry is
   saved: `window.dispatchEvent(new CustomEvent('fg:focus-logged',
   { detail: { minutes } }))`. T adds it to the ring until the next plan read.
7. **Compact Tock (T → F).** `TockPanel` takes `variant?: 'full' | 'compact'`
   (default full). F renders `<TockPanel variant="compact" />` inside a
   `lg:hidden` wrapper right after the masthead and the side-column copy inside
   `hidden lg:block`.
8. **Missed blocks (D → F).** `missedStops(schedule, questById, now,
   outcomeOpts)` in `store/routePlan.ts` keeps that signature; Today calls it.
9. **Idempotency (C → G, F).** `api.quests.focus(id, minutes,
   idempotencyKey?)` and `api.quests.logHours(id, input)` with
   `input.idempotencyKey?`; the caller makes one `crypto.randomUUID()` per
   session or entry.
10. **One name (F → G).** F adds `WORDS.pickOne = 'Pick one for me'` to
    names.ts; G uses it in the keyboard help.
11. **Edit refused (A → D).** When `reorder_block` cannot move a block, the
    edit route answers with an error whose message names the reason (for
    example "Can't move it past Team meeting."); D shows it.

## Left for later, and why

- Progress hours, focus time, tag split and trophy progress (S3.11, part of
  S3.5); timer sessions in the Journal: new features, not false data.
- A "Busy" choice in the + editor (part of W3.6): the one-line box and the
  Plan's +Busy cover it this round.
- A "low after lunch" energy option (part of W3.8): a new feature.
- Tock in the focus timer and on empty pages beyond not-found: nice, not
  needed for the owner's asks this round.
- An end-of-day "what got done today" view (worker): a new feature.
- The "duck" comments in files no fixer holds (BottomNav, lines walls):
  invisible.
- The double-tap guard (newcomer: not something a person hits) and the one
  cold-start "Can't reach the guild" (not reproduced).
- The site's look: a separate track the owner will choose.
- Anything needing the owner's accounts (Clerk production instance, Railway,
  Vercel): unchanged.
