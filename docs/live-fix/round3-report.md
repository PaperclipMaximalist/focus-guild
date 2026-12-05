# Round 3: verifier's report

Verified 2026-12-04, about 02:30 to 02:45 Los Angeles time (a Friday, before
the working day), on the uncommitted round 3 work in this worktree. Eight
fixers (planner, routes, checkin, plan, adding, today, pages, tock) worked
from `round3-decisions.md`. Their findings came from `round3-findings.json`.

## Checks (all pass)

| Check | Result |
| --- | --- |
| server `npx tsc --noEmit` | clean |
| server `npx vitest run` | 75 files, 882 tests passed |
| client `npx tsc -b --noEmit` | clean |
| client `npx eslint .` | clean |
| client `npx vitest run` | 66 files, 842 tests passed |
| client `npx vite build` | built; only the usual warnings (main chunk over 500 kB; the @capacitor/app import is both dynamic and static) |
| shoot-ui | 18 shots, no PROBLEM lines |

Everything passed on the first run, before the verifier changed anything, and
again after the changes below.

## What the verifier changed (small hand-offs the fixers asked for)

- `client/src/store/useCheckInStore.ts`: `submit` now takes
  `availableMinutes: number | null`. `pages/CheckIn.tsx` loses its cast and the
  unused `CheckInRow` import (checkin, item 1).
- `client/src/lines/sleeper|spire|star/index.ts`: the hint now says "while a
  block is on" instead of "while a block is boarding" (checkin, item 2).
- `client/src/components/HourLogs.tsx`: takes `takeHourLogRequest()` when it
  mounts and on `OPEN_HOUR_LOG_EVENT`. Pressing Enter on an hour log in the
  palette now opens its sheet. Tried in the UI: `palette-hourlog-laptop.png`,
  where the page returned `/quests` with the "HOUR LOG Japanese self-study"
  dialog open (pages, item 1).
- `client/src/components/BottomNav.tsx`: the sidebar foot reads "Level 1 ·
  Foggy Brain", with `rankWords().hint` as its tooltip. The line under it is
  just "89 / 500 XP", so "Level 1" is not said twice (pages, item 3).
- `client/src/pages/QuestImport.tsx`: after an import it calls
  `planInputsChanged('quest-added')`, and its words no longer say "until you
  press Re-plan". They say the Plan gives the new quests a time. X3.3 made the
  old line false (pages, item 4).
- `client/src/components/SpinWheel.tsx`: its heading is now `WORDS.pickOne`
  instead of "Dealer's choice". In `CommandPalette.tsx` and
  `KeyboardShortcuts.tsx`, the loose `(WORDS as {pickOne?})` reads became
  `WORDS.pickOne`, since names.ts now has it (today: SpinWheel, CommandPalette).
- `client/src/components/QuestListRows.tsx`: `LaterRow` takes a `back` prop
  (default "tomorrow"). `pages/Quests.tsx` passes `backDay(planDays)`, so a
  row agrees with its group's "Back Monday" note (today's "no owner" item).
- `pages/Today.tsx`: the `TockPanel as ComponentType<…>` cast is gone, since
  TockPanel declares `variant` (tock, item for F). In `Today.tsx`, `Quests.tsx`
  and `QuestDetail.tsx`, the `days` reads no longer need the
  `as unknown as {days?}` cast, since the store has `days`.

Tried and put back: the routes fixer asked for the planner's `buildDayInfo`
to start today at `max(now, window.start)` while the slider's end is in
force. This broke two tests that pin down intended behaviour:
`fill.test.ts` "can run past working hours, and start before them" and
`todaySummary.test.ts` "without the window start the night would be
counted". The change is therefore not small and clear, so it was reverted.
Routes' `holdUntilWindow` (each quest's `notBefore` moved to the window
start) already keeps the night empty on every plan path.

## Fixed this round (from the fixers' reports)

**Planner (server/src/lib/scheduler):**
- W3.2: High priority goes first. This covers placement (`tierCost`), budget
  (no waiting for a lighter day), re-plan and insert, and the "why" text.
- S3.1: a routine no longer sits on top of a lecture or busy time.
- S3.4: steps are planned in list order (`steps.ts`, `orderSteps`).
- W3.4: "Earlier" now moves a block past a meeting, or refuses with
  `EDIT_REFUSED` "Can't move it past Team meeting."
- W3.7 (server): no more blocks under 5 minutes.
- N3.3: the late note counts only late quests that have no time in the plan.
  It uses the new wording and no longer says "Stragglers".

**Routes:**
- W3.1, X3.1, N3.2 (server): the time window starts at the work start.
  `available.from` is in every answer. `POST /checkin` accepts
  `availableMinutes: null`.
- X3.3: a GET of a stale plan re-plans it, with pins kept.
- S3.3 (server): saving or resetting Settings re-plans and returns
  `replanned`.
- S3.7: an insert that leaves a shortfall falls back to a full re-plan.
- R3.2 (server): the summary has `loggedMin`.
- Contract 11: the route answers `EDIT_REFUSED` with code 400.
- Round 2 leftovers: `/busy` is mounted in app.ts, and the config reads
  `workDays`.

**Checkin:**
- W3.1, N3.2, X3.1 (client): the window label is "9h, 9:00 AM to 6:00 PM".
  Saving with the slider untouched sends null. The false "From now." line is
  gone.
- N3.6: no energy level is picked until you pick one.
- X3.9: the Settings bar no longer covers the last card.
- R3.5 (Settings) and N3.4: the switch is named "Tock", and the hints say
  "while a block is on".
- S3.3 (client): "Plan updated" shows only when the plan really was updated.
- Store and API: `summary`, `days`, `whenPlanned()`, `replan({fillToday})`
  and idempotency keys.

**Plan:**
- S3.2, X3.2: the free-time card is honest, and Fill sends `fillToday`.
- W3.4 (client): a refused move shows a toast, and the block sheet has "Do
  this next".
- W3.7 (Plan): the Missed, Moved and Later rows agree with "Fit them back in".
- W3.8, N3.6: the strip is "Focus through the day", with the energy level or
  a link to the check beside it.
- W3.11: rows wrap on phones.
- W3.12: Pin can be undone, Not today names the day it comes back, and day
  tabs show OFF.
- S3.6: one tab per day, and the calendar gets "Due" marks with no "Past
  date" warning.
- S3.13: a new busy time defaults to the working hours.
- N3.4: departure words.

**Adding:**
- W3.3: the notice after adding says where the quest landed, for example
  "Planned today 9:00 AM".
- W3.5, N3.15: "fri" typed on a Friday means today.
- W3.6: meetings typed in the box become busy times.
- N3.1: + opens the editor over the current page.
- N3.13: the new-quest draft survives a reload.
- N3.4, X3.5, W3.10: routine wording in the editor.
- S3.14: the placeholder is shorter.

**Today:**
- R3.1 (Today): Tock's compact row sits above Next on phones.
- R3.4 (store): `fg:departed` fires before the server answers.
- W3.7 (Today): uses the Plan's missed rule.
- W3.2 (client): High is listed first.
- W3.9, N3.14: one count line.
- W3.10, N3.10: plain words. "Pick one for me" and "None due today" replace
  the old wording, and the AI nag in the quest sheet is gone.
- W3.12 (QuestDetail): uses `backDay`.
- N3.11, S3.14: the scene shows only at the top, with room for the +.
- S3.5: the Done list shows minutes focused.
- S3.9 (store): finishing a step reloads the list.
- X3.4: Hour logs show a failed state and retry.
- S3.12 and N3.4: trophy texts.
- Round 2 leftovers: put-off routines.

**Pages:**
- N3.8: the rank in the header says "Level 1 · Foggy Brain".
- N3.9: Expeditions is in plain words, and the sidebar follows the phone tabs.
- S3.12 (keys): new G letters, and ? lists them by their plain names.
- R3.5 (palette): Hide or Show Tock.
- S3.10: steps and hour logs show up in the palette.
- N3.5: the Late quests buttons.
- S3.9 (timer): "Complete step" reloads the list.
- Contracts 6 and 9 (timer): the timer sends idempotency keys.
- Round 2 leftovers: the timer says "Done for now" on a quest with open steps
  ("Rest of"), TrackerItemCard counts linked quests, and import keeps the
  repeat, oneSitting and line.
- X3.8: the flaky tests are steady.
- X3.11: the iPhone app's pause and resume.

**Tock:**
- R3.1: compact variant, and the dock nods on a seal.
- R3.2, S3.5 (ring): the focus ring shows real minutes.
- R3.3: the ring rules are honest.
- R3.4: the seal moment: lunge, flash, bloom, ring pulse and sound, with a
  quiet face-only version for reduced motion.
- R3.6, X3.6, N3.5, R3.12: where the bubble sits.
- R3.7, S3.8, N3.7, X3.7, R3.9: the day states and lines.
- R3.8: the greeting, including a welcome for a new member.
- R3.10: one resting face for the panel and the dock head.
- R3.11: the cheer pose is no longer cropped.
- R3.13, X3.10: head detail.
- R3.14: copying text no longer picks up the art.
- R3.15: a not-found page.
- N3.12: XP and trophy toasts.

## Not fixed, and why

- S3.11 (Progress hours, focus time, tag split, trophy progress) was left for
  later in `round3-decisions.md` as a new feature. Also left there: timer
  sessions in the Journal, a "Busy" choice in the + editor, an energy option
  for "low after lunch", Tock in the timer, and an end-of-day view.
- N3.12: the optional 24 px Tock head in the toast was not done, because the
  toast's icon slot takes only a lucide icon.
- Some fixes were proven only by unit tests:
  - the free-time card's "shown" state and the Missed rows on the Plan
    (missed blocks need real time to pass);
  - TrackerItemCard's linked-quest count;
  - the app's pause and resume (not tried on a device).
- The planner's own night start (above): it stays covered by routes' quest
  hold, and the planner itself is not changed.

## Asks between fixers that remain open

1. **The Tock bubble covers the header rank on phones.** It does this for the
   first seconds, every time it speaks (`today-phone.png`: "up past
   midnight?…" over "Level 1 · Foggy Brain"). Tock placed it there on
   purpose. Pages asked for it to move. Someone needs to decide.
2. **On phones, toasts cover the floating +.** Seen in
   `quickadd-notice-phone.png` and `seal-phone.png`. This is Toasts.tsx
   placement (asked by adding).
3. **The FAB covers the bottom-right of the Plan's month calendar on phones.**
   This was already there before round 3 (reported by plan).
4. **The "Why this?" sheet does not lead with the server's reason.**
   `client/src/lib/blockDetail.ts` belongs to no package. The server's "High
   priority, after "X"" reason shows on the tile only (planner).
5. **Leftover code that nothing uses:**
   - Today's `takePendingNewQuest()` call (adding);
   - `DoneRow` in QuestListRows.tsx (today).
6. **Tock fixer's seal3 race** (quests number reading 1 of 3 and then 0 of 3
   again at 450 ms): not reproduced. In `seal-phone.png` the number read
   1 of 8 at 150 ms and 2 of 8 from 450 ms to 3000 ms, with no step back.
   Still worth watching.
7. **HourLogs builds its log input through a widened type.** The
   `Parameters<…> & {idempotencyKey?}` variable is harmless, because api.ts
   now has the field.
8. **The Plan keeps its own copy of the energy labels.** `ENERGY_WORDS` in
   planView.ts copies CheckIn's private labels, and "Moved" is a local
   constant. Both need changing together if the words change (plan).

## Seen on screen (clashes to look at in round 4)

- **Two different "8"s on Today.** The heading says "8 on today's list · 1
  late · 2 done today", and Tock's ring says "2 of 8 quests today". The
  heading's 8 counts every active quest. Problem set 3, the Chem lab report
  and a to-do planned for tomorrow are counted, though they have no time
  today. Tock's 8 counts the quests planned for today. Seen in
  `seal-phone.png`. Quests' heading uses the same "on today's list" words for
  the whole Active group (`quests-phone-tall.png`).
- **A short to-do went to tomorrow on a packed day.** "email Dana re budget
  15m", added at 2:40 AM, was planned for tomorrow at 1:55 PM. Today has
  60 free minutes, but only in gaps of 10 to 20 minutes around the meeting
  and the lecture (summary: openMin 0, canFill false). This is correct by the
  rules, and the notice says so honestly. Still, a worker may wonder why a
  15-minute job does not fit.
- Nothing visibly broken otherwise:
  - Today, Plan, Quests, Progress and More render at both sizes.
  - The new-member Today shows Tock's welcome line.
  - The Plan shows both busy times, routines around them, High first, the
    late quest with its "1d late" mark, and day tabs from Today to Thu.
  - Time available reads "9h until 6:00 PM" at 2:40 AM.

## Pictures

All are in
`C:/Users/User/AppData/Local/Temp/claude/e7ec494adb6af773/29b67bec-f6a0-4878-92d3-8ead24e217dd/scratchpad/live/r3/verify/shots/`.

Member v3-busy has 13 quests:
- 9 active quests, one of them late and one High;
- a quest with 3 steps;
- an hour log;
- 2 routines;
- 1 done;
- 2 busy times today.

It was seeded by `../seed.mjs`. v3-new1 and v3-new2 are brand-new members.

- today-phone.png, today-laptop.png, today-phone-tall.png
- plan-phone.png, plan-laptop.png, plan-phone-tall.png
- quests-phone.png, quests-laptop.png, quests-phone-tall.png
- progress-phone.png, progress-laptop.png
- more-phone.png, more-laptop.png
- today-new-phone.png, today-new-laptop.png
- palette-hourlog-laptop.png (palette, then Enter on an hour log, opens its
  sheet)
- quickadd-notice-phone.png (the notice after adding: "Planned tomorrow
  1:55 PM")
- seal-phone.png (the seal: ring counts over time, the XP toast)

Specs: spec1.json, spec2.json (mk2.js), spec3.json (mk3.js) in the folder
above.

## Director's notes for round 4 (2026-12-04 03:00)

Checked by the director after the verifier: server tsc clean, 882 tests;
client tsc and eslint clean, 842 tests; production build passes. Committed as
`34ca15f` (and `fe736c1` for the manifest doc).

Decisions on the open asks above, for round 4's triage:

1. Tock's bubble over the header rank on phones: accepted as it is. The bubble
   may cover the rank for its few seconds; it must never cover a page title or
   a control. A tap on the bubble closes it.
2. Toasts over the floating + on phones: fix. While a toast shows, the + moves
   up above it (or the toast sits above the +); neither covers the other, and
   neither covers the tab bar.
3. The + over the Plan's month calendar on phones: fix with bottom room for
   the +, as Today got.
4. "Why this?" should lead with the server's reason: fix
   (`client/src/lib/blockDetail.ts` goes into a package).
5. Unused code (`takePendingNewQuest()` in Today, `DoneRow` in
   QuestListRows.tsx): remove.
8. One place for the energy words: move them to `lib/names.ts`.

Seen by the director in pictures:

- The two "8"s on Today: the heading must count the same thing as Tock's ring
  or use different words. Decision: the heading says how many are planned for
  today ("6 planned today · 1 late · 2 done"), and Quests keeps its own count
  of every open quest with words that say so ("8 open").
- The Plan labels every quest row "Deep work", also a ten-minute phone call.
  Either the label is true (comes from the quest's load) or it goes.
- A member who changes timezone (opened with the picture tool's new `tz`
  option: a plan made in Los Angeles, read in London at 10:44): the plan keeps
  its old instants, so the day's work shows from 5:00 PM and "Next" is six
  hours away while the card says 5h 45m of today is free. The plan should be
  re-made when the zone it was planned in is not the zone it is read in.
- Every round 3 walk happened between midnight and 3 AM local time, so the
  daytime paths (a block that is on now, a missed block, late in the
  afternoon, the evening) have not been walked. Round 4's testers use the
  `tz` option to live at other times of day.

## Added by the director on 2026-12-05, before round 4's walk

**Rounds 1 to 3 are live.** The owner ordered it on 2026-12-05 ("you need to
deploy the previous rounds of changes, with the new mascot and major bug fixes
into the actual website first"), so `main` is now this branch at `210db67`.
Round 4 and round 5 get a second deploy. From here on, real members' open tabs
run the round 3 client: a change to what the API accepts or returns must still
serve that client.

**From the pre-deploy review** (existing data and mixed old and new versions;
every finding was reproduced by a second reader). One was fixed before the push
(logged time can no longer plan a quest shorter than its estimate:
`server/src/lib/scheduler/insights.ts`, the lower bound of CLAMP is 1). These
three are settled as "fix in round 4":

- PD1. A Settings save from a client that does not know `workDays` erases the
  member's days off: `server/src/routes/settings.ts` keeps `ROUTE_OWNED_KEYS`
  across a save and `workDays` is not among them. Fix: in PUT /settings, when
  the body has no `workDays` key, carry the stored `workDays` over; and the
  client always sends `workDays` (all seven days when none is off:
  `client/src/pages/Settings.tsx` near line 169, `settingsForm.ts` line 85)
  so days off can still be cleared.
- PD3. The energy check treats any number for `availableMinutes` as the member
  moving the time-available slider, and moves today's end of work
  (`server/src/routes/checkin.ts` lines 54-55). A client that always sends a
  number (every tab from before round 2) moves it without being asked. Fix: the
  client sends `setAvailable: true` with a deliberate value
  (`client/src/lib/api.ts` checkin.submit, `client/src/pages/CheckIn.tsx`
  near line 67), and the server writes `availableUntil` only when it is true.
  The round 3 client, now live, sends null for an untouched slider and a
  number for a deliberate one without the marker: keep serving it correctly
  (a number WITH no marker from a client that sends `tz` and null-when-untouched
  cannot be told from an old tab, so decide: the marker is required, and the
  round 3 client's deliberate value still reaches the plan through its own
  POST /schedule/:id/available right after, `CheckIn.tsx` line 80).
- PD6. Every write of the settings JSON except the busy routes writes the whole
  JSON from the copy read at the start of the request, so a busy time and a
  Settings save (or the energy check, rests, the slider) within a few
  milliseconds overwrite each other; reproduced in both directions (7 of 80
  pairs lost the busy time, 41 of 80 lost the Settings save). Fix: move
  `oneAtATime` and `storedSettings` out of `server/src/routes/busy.ts`
  (lines 62-77) into a shared module (for example
  `server/src/lib/settingsStore.ts`) and run every write of
  `schedulerSettings` through it, reading the stored value inside the queue:
  settings.ts PUT and DELETE, checkin.ts, schedule.ts `/rests` and
  `/available`. Keep it apart from schedule.ts's own plan queue, and re-plan
  after the queued write, not inside it. The reviewer's script:
  scratchpad `live/predeploy/race.mjs`.

**From round 4's first attempt** (2026-12-04 22:10, cut off by the usage
limit): only the robot tester finished. Its nine findings (R4.1 to R4.9) are
carried into this walk's triage as they are; the robot is not walked again.
The most damaging: R4.1, a member at UTC+13 or +14 (New Zealand in summer) is
refused "Add time now" and new busy times, and "Fill the rest of today" is
silently ignored, because the timezone bound in five schemas stops at 12 hours.

## Two decisions by the owner, 2026-12-05 11:10 (settled; made by the director during round 4's walk)

The owner, after seeing the live version in three looks: "the magical looking,
ring line, also make the mascot not have those overly attention catching ears
on the default page cuz it looks like a catgirl and is kinda out of place, it's
good just not for the main page".

1. **The Ring Line is the default look.** A device with no saved choice gets it
   (`DEFAULT_LINE` in `client/src/lines/current.ts`); a saved choice is kept.
   Pictures taken with a fresh browser changed from the Night Line to the Ring
   Line part-way through round 4's walk: that is this change, not a bug.
2. **On the main page (Today) Tock has no neon ears**: the figure in the panel
   (`TockPanel.tsx` passes `ears={false}`) and the small head mark while the
   page is Today (`MascotDock.tsx`). Each mount carries a small dark sensor
   stud with one cyan light instead. Every other page keeps the ears (the
   not-found page's figure, the head mark elsewhere). The switch is the
   `ears` option of `courier()` and `tockMark()`, default on. Fixes to
   Tock in this round keep it: do not put the ears back on Today, and any new
   place Tock appears ON Today goes without them.

Both decisions went live on 2026-12-05 at 11:35 (`main` = `2e67b58`). Seen
on the live sign-in page afterwards, for this round's triage (polish, minor):
the sign-in widget's main button is still the Night Line's yellow, because
`client/src/main.tsx` gives Clerk a fixed `colorPrimary: '#F2B33D'`. It
should take the current look's accent (the Ring Line's is pink), and follow a
change of look.
