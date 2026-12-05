# Round 4: what was found and what is being fixed

Rounds 1 to 3 are live (deployed 2026-12-05). This round and round 5 get a
second deploy. Members' open tabs keep running the round 3 client for a while
after that deploy, so every route change below must still serve it. No fix
here needs a database change.

Five testers walked the build at real daytime hours on Saturday 2026-12-05:

- **worker (W):** Sam's working day, Los Angeles 11:04 to 11:57, plus members in Cape Verde and Sao Paulo for the end of the day.
- **student (S):** Mai's Saturday, Denver 12:05 to 13:00.
- **newcomer (N):** Noronha 17:05 to 18:04 and Helsinki 21:31 to 21:46.
- **sweep (X):** regression checks in Los Angeles, Kolkata, Moscow and Auckland.
- **robot (R):** Tock. Its findings come from the first attempt at round 4, which was cut off. They are carried in unchanged.

There are 57 findings in `round4-findings.json`. The first four testers' entries are copied as given, and the robot's entry was added from its saved result. I opened every finding that names a file and line, and the cause was real in each case. One claim is wrong and is dropped (below).

## What the testers agree on

What works now: adding through the one-line box, busy times, the energy
check, the timer through a reload, Tick and Undo, Not today, Missed rows, the
newcomer's welcome, Tock's compact row on a phone's first screen, the cheer
pose, and every round 1 to 3 claim the sweep re-checked.

What is still wrong is the daytime, which round 3 never walked:

1. **The plan does not follow urgency** (W4.1, W4.7). A High quest typed
   mid-morning goes to tomorrow as soon as any quest is due today
   (`reflow.ts` "High first" needs `necessary.size === 0`). The energy cap
   cuts High quests first because they have no deadline. A quest with no
   deadline becomes the "easy start" ahead of late work.
2. **The block that is on now is mishandled** (W4.2, N4.1, N4.9, X4.3,
   S4.3). A re-plan treats any block that began before now as under way. It
   shrinks to "now to its old end", it can sit on top of a busy time just
   added, and every re-plan leaves a "Moved" stub behind. Meanwhile a block
   the member really worked on is also called Moved.
3. **Start runs past the block** (S4.2, W4.4). `UpNextCard` starts the timer
   with the block's whole length, even 18 minutes into the block, so it runs
   into the lecture.
4. **Numbers that say something false** (W4.3, N4.3, S4.5, N4.8, R4.2, X4.4,
   W4.5): "% done" counts passed time, "Time available" counts lectures as
   free, Tock's focus goal shrinks on each reopen, "Fill the rest of today"
   is offered when it can add nothing and hidden when two hours are free.
5. **After hours** (N4.2, N4.6, N4.7, W4.12, N4.14): the Plan loops on "No
   plan yet / Make my plan", Tock says "every quest delivered" while a quest
   due tonight has no time, and "Fit them back in" is offered with no time
   left.
6. **Timezones** (X4.1, X4.2 = R4.1): a member who changes zone sees the old
   instants (work at 12:45 AM), and at UTC+13 or +14 the server refuses "Add
   time now" and busy times because five schemas have the bound backwards.

## Decisions where findings disagree or contradict earlier rounds

- **A block that began before now (W4.2 vs N4.9 vs X4.3 vs N4.1).** W4.2
  wants an unstarted block moved whole to now. N4.9 wants its start kept and
  its end trimmed. Decision: it depends on whether work happened. The server
  does not know about a running timer, so the routes package tells the
  planner where work happened (contract 1):
  - **Not worked** (no focus or hours logged on that quest since the block
    began, and no timer reported): the block is not started. It moves whole
    to now, starting exactly at now and not one gap later, so Today reads NOW
    and not "NEXT in 1m". It keeps its length and is laid out around busy
    times. No elapsed stub is left behind.
  - **Worked:** it keeps its start. The part behind now stays as the worked
    stub. The part ahead is clipped at the next fixed, busy or pinned block
    (minus the gap), and the cut minutes go back to the quest's need.

  We put W4.2 first because the deadline maths (planned minutes add up to the
  estimate) matters more than a start label that stays the same. N4.9's
  real complaint, that the Now block turns into "NEXT in 1m" and shrinks, is
  fixed either way.
- **How long Start runs (S4.2 vs W4.4).** Start runs until the block's end
  (at least 5 minutes), and never longer than the work left on the quest. The
  card's "Nm left in this block" uses the same number. When the block began
  10 or more minutes ago with no timer, Today first shows "Started 18 min ago
  without you: re-fit?" with a one-tap re-plan, which moves it whole to now
  (above).
- **Lunch (S4.8 vs W4.8).** S4.8 says the meal-gap rule is not on this
  branch. That is wrong: `budget.ts` `keepMealFree` and
  `config.ts` `DEFAULT_MEAL_GAP` are here (`mealGap.test.ts`). The claim is
  dropped. Its other half stays: a 15-minute crumb squeezed between Gym and a
  lecture, labelled "Back to it after a break". W4.8 is accepted: the server
  says where the meal is (contract 3) and the Plan draws a dim "Lunch" row.
- **The energy cap and Fill (W4.5).** Round 1 made the energy check and the
  slider one value. That stays. When the member presses "Fill the rest of
  today", the energy cap no longer holds today back. Pressing Fill means "I
  want more". When the cap is what keeps today short, the Plan says so
  ("Energy Meh: planned 4h of 6h 30m").
- **"Time available" with busy times (S4.5, N4.8).** `available.minutes`
  keeps its meaning, the window, because the round 3 client sets
  `until = from + minutes` from it. Changing it would move live members'
  days. The busy minutes inside the window are sent beside it (`busyMin`),
  and the new client shows "3h 45m free · until 6:00 PM".
- **What "% done" and Tock's focus goal count (W4.3, N4.3, R4.2, R4.8).**
  The server works out one pair of numbers:
  - `doneMin`: quests finished today at their estimate (or their logged
    minutes, if more), plus minutes logged today on open quests.
  - `goalMin`: `doneMin` plus the work planned ahead today.

  Passed time never counts. The Plan shows "N% done" as `doneMin / goalMin`.
  Tock's second ring uses the same pair, so ticking quests without the timer
  also closes it, and the cheer can come. A routines-only day can cheer too.
- **The two counts on Today (director's round 3 note).** Tock's quest ring
  will now also count late quests, and quests due today that have no time
  (W4.12, N4.6). The heading and the ring use one function
  (`dayQuestIds`, contract 7), so they always agree: "6 for today · 1 late ·
  2 done". Quests says "8 open" for everything open.
- **A past meeting typed in the box (W4.10).** A one-off busy time with no
  day word whose end has already passed today is saved as today, already
  over, with a toast that says so and Undo. We did not ask a question,
  because that is one more tap on a busy day.
- **"by dec 1" on Dec 5 (N4.5).** A month and day less than 60 days in the
  past stays in this year and shows the existing "already passed" warning.
  Older dates still roll to next year ("jan 10" typed in December).
- **The welcome guide (N4.4).** It stays until the energy check is done and
  the Plan has been opened (or a block started), or until the member closes
  it. Ticked steps show as done.
- **The trophy "Rescue Ranger" (N4.12)** becomes "Back on Track" in both the
  server's and the client's catalogue. The slug stays the same.
- **Tock (owner's ask).** Tock is already on the first screen of Today on a
  phone and greets a newcomer (the robot confirms both). What is missing is
  the seal reaction. It stutters (R4.3: the 71 kB figure is rebuilt for every
  face change), and the ring only moves after the server answers (R4.6). Both
  are fixed. The compact figure grows to about 140 px and stands out of the
  panel's top edge (R4.7), and on a seal it pops up in size with CSS only.
  The XP toast gets a small Tock head stamp instead of the star (the robot's
  idea 1, without ears, so it is right on Today too). The owner's settled
  rules hold: no neon ears anywhere on Today, ears elsewhere.

## The packages (eight fixers at once; no file is in two)

### A. Planner core (server) — `planner`
Files: `server/src/lib/scheduler/**` except `todaySummary.ts`,
`available.ts`, `planState.ts` and their tests.

- W4.1: High first whether or not other quests are due today. The energy cap
  trims by priority, then deadline.
- W4.2, N4.1, N4.9, X4.3: the under-way rule above, using `ReplanOptions.worked`.
- W4.7: no "easy start" ahead of a late or High quest.
- W4.11: the 5-minute floor on every path. S4.1: steps get their full
  remaining length in list order, with pieces merged.
- S4.8: no crumb between two fixed blocks, and a routine is not "a break".
- S4.9: the reason text works at the quest level for steps.
- W4.5: Fill ignores the energy cap.
- `DayInfo.meal` (contract 3).

### B. Routes (server) — `routes`
Files: `server/src/routes/schedule.ts`, `busy.ts`, `checkin.ts`,
`settings.ts`, `chronicle.ts` (and their tests),
`server/src/lib/scheduler/todaySummary.ts`, `available.ts`, `planState.ts`
(and their tests), `server/src/lib/settingsStore.ts` (new),
`server/src/lib/memberDay.ts` (+ test), `server/src/lib/achievements.ts`.

- X4.2 / R4.1: one shared timezone schema (±840). `/replan` reads
  `fillToday` from the raw body.
- X4.1: re-plan when the zone changes (`planTz`).
- The worked spans (contract 1), `workedMin` on blocks (contract 2), the new
  summary fields (contract 3) and the timing hint (contract 4).
- X4.4 / W4.5: an honest `canFill` and `limit`.
- PD1, PD3, PD6 from the pre-deploy review.
- The trophy title.

### C. The Plan page — `plan`
Files: `client/src/pages/GuildFeed.tsx`, `pages/planView.ts` (+ test),
`store/routePlan.ts` (+ test), `components/PlanInsights.tsx`,
`components/MiniCalendar.tsx`, `components/BusySheet.tsx`,
`components/busyDefaults.ts` (+ test), `components/insightKind.ts` (+ test),
`lib/blockDetail.ts` (+ test), `lib/departure.ts` (+ test),
`lib/shortfall.ts` (+ test).

- W4.3 / N4.3: % done.
- W4.5: why today is shorter. X4.4: hide Fill after a fill that did nothing.
- W4.6: Do it today, and "First thing <day>" with a toast.
- W4.8: the Lunch row. W4.11: a toast when it cannot fit.
- N4.2: the after-hours state replaces the "No plan yet" loop.
- N4.7: missed blocks after hours.
- S4.3 / X4.3: Worked rows, never Moved for an unworked block.
- S4.9: one shortfall line per quest. S4.11: the deadline first in row meta.
- X4.6 / X4.7: the busy sheet.
- The director's items: "Deep work" only when true, "Why this?" leads with
  the server's reason, room for the + under the month calendar, energy words
  from names.ts.

### D. Today — `today`
Files: `client/src/pages/Today.tsx`, `pages/todayPlan.ts` (+ test),
`components/UpNextCard.tsx`, `components/WelcomeGuide.tsx`,
`components/AvailableTime.tsx`, `components/AddTimeNow.tsx`,
`components/DeepStatsPanel.tsx`, `components/BadgesPanel.tsx`,
`components/StatsRow.tsx`, `components/DailySection.tsx`, `lib/names.ts`,
`lib/welcome.ts`.

- S4.2 / W4.4: Start length, and "started without you: re-fit?".
- N4.4 / W4.13: the welcome guide stays, and its box is mounted once.
- N4.6: a deadline warning row on Today. N4.7: the missed banner after hours.
- N4.2: no "Make my plan" card once a plan exists.
- N4.8 / S4.5: one time formatter, and free minutes shown.
- N4.14: routines with no time today.
- N4.13 / S4.10: empty and loading states.
- N4.11: "Hours still to do". X4.7: START, SEE THE PLAN and LATE QUESTS sizes.
- The director's items: the heading count, removing `takePendingNewQuest`,
  `ENERGY_WORDS` in names.ts.

### E. Quest sheet, rows and the quest store — `quests`
Files: `client/src/components/QuestDetail.tsx`, `SubQuestList.tsx`,
`QuestListRows.tsx`, `QuestCard.tsx`, `questSheet.ts`, `stepLength.ts`
(+ test), `questWords.ts` (+ test), `client/src/pages/Quests.tsx`,
`pages/questGroups.ts` (+ test), `pages/QuestsDoneRow.tsx`,
`store/useQuestStore.ts` (+ test), `lib/achievementCatalog.ts`.

- S4.4: a finished quest's sheet. W4.6: the planned time and "Do it today" on
  the sheet.
- S4.7: minutes focused on steps and quests.
- S4.6: a "No time planned" chip.
- X4.7: a 44 px Complete hit area.
- N4.11: Hour logs naming on Quests. N4.12: the trophy name.
- The director's items: Quests says "N open", and `DoneRow` is removed.

### F. Adding, the editor, the + and toasts — `adding`
Files: `client/src/components/QuickAddBar.tsx`, `lib/quickAdd.ts` (+ test),
`components/quickAddNotice.ts` (+ test), `lib/addedWhere.ts` (+ test),
`components/QuestModal.tsx`, `lib/questEditor.ts` (+ test),
`lib/questForm.ts` (+ test), `components/FAB.tsx`, `components/fabOwner.ts`
(+ test), `components/Toasts.tsx`, `components/toastStore.ts` (+ test),
`components/QuestOpenHost.tsx`.

- W4.9: titles. W4.10: a past meeting. N4.5: "dec 1".
- S4.6 and W4.1: true notices.
- W4.13: the box keeps its text.
- N4.10: Back closes the editor. N4.11: editor words. X4.7: editor touch sizes.
- X4.8 / S4.11: the + over the box and the energy row.
- The director's decision 2: toasts and the + never overlap.
- The Tock head stamp in the XP toast.

### T. Tock — `tock`
Files: `client/src/components/mascot/**`, `client/src/lib/mascotLines.ts`
(+ test), `client/src/store/useMascotStore.ts` (+ test), `client/src/lib/sfx.ts`.

- R4.2 to R4.9.
- W4.4: a line for a block that is on with no timer.
- W4.12 / N4.6 / N4.14: honest rings and states.
- N4.2: no "nothing planned" line while a quest is due today.
- N4.12 / X4.5: lines that fit the time of day.
- S4.13: a time-logged line.
- The `dayQuestIds` export (contract 7).

### G. Plan store, api, energy check, Settings and other pages — `store`
Files: `client/src/store/useScheduleStore.ts` (+ test), `lib/api.ts`
(+ test), `lib/planEvents.ts`, `pages/CheckIn.tsx`, `pages/checkInTime.ts`
(+ test), `store/useCheckInStore.ts` (+ test), `pages/Settings.tsx`,
`pages/settingsForm.ts` (+ test), `client/src/main.tsx`,
`components/Header.tsx`, `pages/Records.tsx`, `pages/Tracker.tsx`,
`pages/Advanced.tsx`, `pages/Stats.tsx`, `components/StreakHeatmap.tsx`,
`components/HourLogs.tsx`, `components/FocusTimer.tsx`.

- Types for every new field. The timing hint. `doToday` (contract 6).
- PD1 and PD3, client half.
- N4.8: the energy check's time.
- The Clerk button colour follows the look.
- N4.11: words on Settings, Records, Expeditions, Advanced and Progress.
- N4.13: the Progress empty state. S4.12: the heatmap. X4.7: header icon
  sizes. S4.13: the event name in HourLogs.

## Contracts between packages

1. **Worked spans (B → A).** `ReplanOptions.worked?: ReadonlyArray<{
   taskId: string; start: number; end: number }>` (epoch ms) is added by A in
   `server/src/lib/scheduler/types.ts`. B fills it on every reflow call path
   (replanNow, replanFor, replanMember, insert, edit, available, the stale
   GET). The spans come from today's activity_log rows of kind `focus` and
   `quest.hours` for that member (span = [createdAt − minutes, createdAt]).
   When the request carries a timing hint (contract 4), B adds
   `{ taskId, start: now − 60 000, end: now }`. A block "was worked" when a
   span of its task (or of a step whose root is that task) overlaps
   [block.start, now]. If `worked` is absent, A treats nothing as worked.
2. **`workedMin` on blocks (B → G → C).** A work block in a schedule response
   may carry `workedMin?: number`, the minutes of its task's worked spans
   inside the block, for past and elapsed blocks. G adds it to
   `ScheduleBlock` in api.ts. C's `pastOutcome` returns `'worked'` when it is
   above 0, and the row reads "Worked 14m".
3. **Summary and days (A, B → G → C, D, T).** All new fields are optional and
   additive:
   - `summary.today`: `busyMin` (busy, calendar and fixed minutes inside
     [from, to]); `doneMin` and `goalMin` (defined above); `limit: 'energy' |
     'held' | null` (why today holds fewer minutes than its free time).
   - `available.busyMin`: the same as `summary.today.busyMin`.
   - `days[i].meal?: { start: string; end: string } | null` (ISO).
   - Producing the meal span: A adds `meal?: { start: number; end: number }`
     to the day info `buildDayInfo` returns, whenever `keepMealFree` keeps a
     span. B maps it into `days[]`.
   - `availableMin`, `openMin`, `canFill` and `available.minutes` keep their
     meaning. `openMin` and `canFill` only become honest: they count free
     intervals long enough for the smallest block the planner places, with
     rests on both sides.
4. **The timing hint (G → B).** While this device's timer runs:
   - `GET /schedule/:id?tz=…&timing=<questId>`;
   - the bodies of `/replan`, `/generate`, `/insert/:questId`, `/edit` and
     `/available` carry `timingQuestId?: string`.

   The round 3 client sends neither. B then uses logged time only.
5. **One timezone schema (B).** `TZ_OFFSET = z.number().int().min(-840).max(840)`,
   exported from `server/src/lib/memberDay.ts` next to `parseTz`. It is used
   by `busy.ts`, `schedule.ts` (four schemas) and `chronicle.ts`.
6. **`doToday` (G → C, E).** `useScheduleStore.getState().doToday(questId:
   string): Promise<{ ok: boolean; message: string }>`. It moves the quest's
   first future block to the front of what is left today: `reorder_block`
   before `firstMovableAhead(todayBlocks, now)`, which is an existing export
   of `store/routePlan.ts`, used read-only. If there is none, it goes after
   today's last block. If today has no time, it returns `ok: false` with a
   plain message ("Today has no time left: Work until … on the Plan"). C and E
   show `message` in a toast.
7. **`dayQuestIds` (T → D).** `client/src/components/mascot/tockDay.ts`
   exports `dayQuestIds(quests: Quest[], schedule: ScheduleBlock[], now:
   number): Set<string>`. It returns the open, current (not put off),
   non-routine quests that have a work block starting today (local), are
   late, or are due before today ends. Tock's quest ring total is its size
   plus the quests sealed today. D's heading is "`N` for today · `L` late ·
   `D` done", with N = its size.
8. **Energy words (D → C, G).** `client/src/lib/names.ts` exports
   `ENERGY_WORDS = ['Fried', 'Low', 'Meh', 'Good', 'Peak'] as const` and
   `energyWord(level: number): string | null`. C's planView.ts and G's
   CheckIn.tsx import them, and planView drops its own copy.
9. **Time logged (T → G).** `MascotEvent` in useMascotStore gains
   `'timeLogged'` with its own lines. HourLogs.tsx (and FocusTimer.tsx, if it
   reacts after a session that did not complete a quest) calls
   `duckReact('timeLogged')` instead of `'questDone'`.
10. **After hours, missed (C, D).** When `summary.today.availableMin` is 0 (or
    `available.minutes` is 0), the missed banner on both pages reads "You
    missed <title>." with two actions: "Do it tomorrow" (`useQuestStore`
    `notToday(id)`) and "Work until <X>" (the same handler as the Plan's
    shortfall action). "Fit them back in" and Today's "Open the Plan to plan
    the day" are hidden then.
11. **The trophy name (B, E).** Slug `rescue-ranger`, display name "Back on
    Track", in `server/src/lib/achievements.ts` and
    `client/src/lib/achievementCatalog.ts`.

## How the round 3 client keeps working (routes)

- The wider timezone bounds accept everything they accepted before.
- The zone-change re-plan runs on the GET the round 3 client already sends
  with `tz`.
- The new fields are all optional and additive.
- `available.minutes`, `availableMin`, `openMin` and `canFill` keep their
  meaning.
- With no timing hint from a round 3 tab, a running timer's block is moved
  whole to now on the next re-plan. The tab still shows it as Now and its
  timer keeps running.
- PD1: a body with no `workDays` keeps the stored days. The round 3 client
  sends `workDays`.
- PD3: as the director settled it, the round 3 client's deliberate time still
  reaches the plan through its own POST `/available`.
- PD6 is internal.
- The trophy rename changes the title only.

## Left for later, and why

- The robot's other places for Tock: the focus timer, empty Quests and Plan
  pages, a 200 px welcome figure, the Late quests page and an end-of-day card.
  These are new features. This round makes the seal itself the moment.
- S3.11 (Progress hours, focus and tags), timer sessions in the Journal, a
  "Busy" choice in the editor, "low after lunch", and an end-of-day view. All
  stay left from round 3.
- S4.8's claim that the meal gap is missing on this branch is wrong (it is in
  `budget.ts`), so it is dropped. Its crumb half is in A.
- S4.11's day strip scrolling sideways on a phone is intended (the sweep
  agrees).
- Load speed (3 to 9 s to leave the skeleton): the dev server; the API
  answers in under 50 ms. The production build's CORS on port 5203 comes from
  the test setup.
- The double tap on Add, the timer across devices, and a real phone or iPhone
  walk.
- Tock's bubble over the header rank: settled by the director (accepted).
- The laptop's narrow column: the separate layouts track after deploy 2.
- The site's look: the owner chose the Ring Line. Anything needing Clerk,
  Railway, Vercel or Google accounts is untouched.
