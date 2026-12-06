# Round 5: verifier's report

Round 5 of 5, the last one. What is here goes out with round 4 (a67de44) in the next deploy, without another walk.

## Checks (all pass)

From `server/`:
- `npx tsc --noEmit`: clean.
- `npx vitest run`: 80 files, 989 tests, all passed (the timing test in construction.test.ts passed too).

From `client/`, run again after the verifier's two edits:
- `npx tsc -b --noEmit`: clean.
- `npx eslint .`: clean.
- `npx vitest run`: 76 files, 1070 tests, all passed. (The store fixer saw one failure in manifest.test.ts mid-run; it passes now.)
- `npx vite build --outDir …/scratchpad/live/r5/verify-dist --emptyOutDir`: built in 2.4 s. The only warnings are the usual ones: chunk size, and two dynamic imports that do nothing.

The picture tool printed no PROBLEM line in any shot.

## What the verifier changed

Nothing failed between packages: every check was green before any edit. The verifier made two small changes that the seal fixer asked for (R5.1, the answer frame's leftover ~80 ms):
- `client/src/App.tsx` `AuthenticatedApp` used to subscribe to the whole `user` object and used it only as a yes/no. It now reads `useUserStore((s) => s.user !== null)`, and the `if (!user)` check uses that boolean. An XP write no longer redraws the whole app.
- `client/src/pages/Today.tsx` used to subscribe to the whole user store with `const { user } = useUserStore()`. It now uses three selectors: `userId`, `hasUser`, and `noXP` (whether totalXP is 0). The old `const userId = user?.id ?? null` line is gone. There is no change in behaviour.

The verifier did not measure the frame time after these edits. The checks above are green with both in place.

The verifier also ran three read-only git commands (`git status`, `git diff --stat`) while checking what had changed. Nothing was written.

## Fixed this round (from the fixers' reports)

### Planner (server, `lib/scheduler`)
- **W5.1 + contract 1:** a block that began before now and has nothing logged stays where it is while its time runs. Its end is capped at now plus what the quest still owes. After its end it is planned afresh. With `refit: true` it moves whole to now. The round 3 client sends no refit, so it gets the stay-in-place behaviour.
- **Decision 1 / W5.2:** a High or late quest counts as "pressing" and goes before work that can wait on generate, replan and insert. The "due sooner" reason is not given for undated quests.
- **W5.3 / S5.8:** a quest on its last day gets a "last chance" fill before its deadline, in pieces of at least 10 minutes. Rescues go by deadline, then by which was added first.
- **S5.3 (small rule):** a quest due before the next working window counts as due today.
- **W5.4, planner half:** a quest in `addTaskIds` goes first among quests with the same or a later deadline in rescue moves.
- **W5.5:** a late quest is pressing and goes first today.
- **S5.6 / X5.5:** step cuts are snapped so no piece is under 25 minutes, and a block under 25 minutes borrows from a neighbour block of the same quest.
- **Decision 2:** the meal keeps its place: once placed it stays until it ends, and works for planDays with no new state.
- planner.ts is unchanged; git status does not list it.

### Routes (server)
- **X5.1:** round 4's PD1 is gone. A settings body without workDays means every day again, as in round 3.
- **R5.2 / W5.10:** `goalMin` = doneMin + the whole length of today's open work blocks, past, on now or ahead, capped at each quest's remaining minutes. The early after-hours return uses it too.
- **N5.2:** a routine made after its usual time today gets today's next free gap, and keeps it on re-plans. From tomorrow it keeps its usual time.
- **Decision 3 / contract 4:** a plan's `quests` also carry the quests behind feasibility issues and all their ancestors, read one level per query, at most 12 levels.
- **Decision 4 / contract 6:** GET /quests rows carry `rolledUpActualMinutes`.
- **Contract 1:** /replan reads `refit === true`.
- **Note 14:** `limit === 'energy'` can occur, but its reason is false: there is no energy cap. It is the 'held' case when the energy check is 3 or less. A route test covers this, and no feature was built.

### Today (client)
The today fixer handed in no final report: its last message was "waiting for the API". Its files carry code for every item in its brief: S5.1 / W5.11 (due-tonight row rolls up steps and shows partial shortfalls), S5.2 ("Work until" for a missed quest due today), W5.6 (`missedSentence` / `missedTitle` name the quests), W5.8 / N5.1 / X5.2 (`ON_NOW_LEAD_MS = 60_000`, "Open timer", Re-fit calls `replan({ refit: true })`), N5.7 (routines-only heading), decision 10 (the heading counts the ring's total), and R5.1 (selectors on the quest store). All the client tests pass. On screen, the verifier saw: the "Now" card with "50m left in this block"; the due-today row "Essay due at noon is due at 12:00 PM: 1h 45m of it doesn't fit" with Move to tomorrow; and a Today heading of "8 for today · 1 done · 1 late".

### Plan page (client)
- **W5.7 / N5.6:** the on-now row reads "Nm left in this block" with a clock icon. It shows the pink stopwatch, with the timer's own time, only while this device times that quest. `onNowIds` uses the 60-second rule.
- **W5.12:** another day's board has no live clock.
- **S5.4:** while something due today is short, the header reads "4.8h of work today · short 1h 45m" and the bar is empty. The verifier saw this on screen.
- **S5.7:** the banner starts open when a line is due today. The verifier saw this on screen.
- **X5.4:** past rows are not faded by opacity any more (the text measures 8.43:1), ticks are 44 px, a worked row shows its worked minutes, and a worked stub's tick label is "(worked earlier)".
- **Decision 9:** today's chip reads "5.5h left". The verifier saw this on screen.
- **Decision 5:** `markPlanSeen` runs when the Plan mounts.
- **Decision 3, client half:** the step-tree fetch is gone; the banner rolls up through the plan's `quests`.
- **W5.6, Plan half:** `missedCardText` gives "You missed A (due …, now late).", "You missed A, B and N more." Tested in code; not seen on screen.
- **S5.9:** the busy sheet's button names the days ("Save · every Sunday").
- **N5.4, Plan half:** planView uses `CATEGORY_LABEL`.

### Tock (client)
- **R5.4:** only the visible panel draws: exactly one `[data-tock-panel]` on Today, on phone and laptop, for an existing member and a newcomer. The verifier counted this.
- **R5.3:** no Tock stamp on toasts when the mascot is off (unit-tested).
- **R5.6:** the stamp uses the earless proud face.
- **R5.5 / N5.8:** on Today the dock stays quiet for questDone, undo, welcome and greetings, and never repeats the panel's words. On screen the newcomer has no dock bubble beside the panel's hello.
- **R5.7:** Undo takes the seal back from the work ring at once. On screen: "1h of 2h 35m planned work done" at +250 ms after the seal, then "0m of 2h 35m" right after Undo.
- **S5.11:** with no known end, the working day ends at 18:00, and the evening line is held back while something due tonight is short.
- **S5.5:** the ring reads "planned work done".
- **X5.3 / S5.10, ring half:** "No routine time today".
- **Contract 2:** the 60-second on-now rule, plus the timer's quest.

### Seal (client)
- **R5.1:** `layout` is gone from the rows, there are selectors in useCompleteQuest and DailySection, and the list move waits 450 ms after the answer. The tap frame is now 51-97 ms. The answer frame is 97-139 ms in 10 of 12 runs (it was ~500 ms). The fixer traced the rest to App.tsx and Today.tsx subscribing to the whole user; the verifier has now changed both (not measured since).
- **W5.4, client half:** `uncomplete` sends `planInputsChanged('quest-reopened', id)`, so Undo goes through insert. On screen, an Undo at +250 ms kept the quest on the list, and Tock said "taken back".

### Quests (client)
The quests fixer handed in no final report: its last message was "waiting for the API". Its files carry code for: X5.3 / S5.10 (the new `components/routineStatus.ts` gives "No time today" when the plan has no block), N5.4 (`CATEGORY_LABEL` in names.ts), N5.5 (Longest session is empty unless set), N5.10 (capital on hour-log titles), W5.2 toast half (addedWhere says "did not fit" only when true), decision 4 (`focusedMinutes` uses `rolledUpActualMinutes ?? actualMinutes`), decision 6 (Back closes QuestDetail), decision 8 (LevelBadge.tsx deleted), and decision 13 (Progress `max-lg:pb-[9.5rem]`). All tests pass. Nothing of this was photographed except the Quests list itself.

### Store (client)
- **N5.3:** the energy check's label leads with the free figure, the same as Time available.
- **Contract 1:** `replan({ refit })`.
- **Contract 3:** a 'quest-reopened' event with an id calls `insertQuest(id)`.
- **Decision 7:** "Today has no time left: Work until 2:28 PM on the Plan", using the Plan's own `workUntilFor`, with no "…".
- **Decision 11:** Do it today names what moved ("Email Dana moves to Monday").
- **Contracts 4 and 6:** the types.

## The verifier's replay against the API (planner and routes claims)

The verifier used Asia/Kolkata (tz=-330) for every member, on Sunday 6 Dec, about 9:20 to 9:45 AM local. Rounds 3 and 4 were walked at night and on a Saturday morning, and the fixers worked at Tokyo and Sydney noon, so this was a Sunday early morning. The scripts are in `scratchpad/live/r5/verify/` (seed.mjs, routes.mjs, w3.mjs, w45.mjs, w4b.mjs, w51.mjs, r52.mjs).

- **Generate with a dozen quests (v5-ind1, 9:22 AM):** Prep CFO numbers (High, undated) is at 9:30 and Email Dana (undated) at 16:05, so **W5.2 held**. The meal gap is 12:30-13:00, shown on the Plan as a Lunch row (**decision 2**). The Chem lab steps come in pieces of 30/25, 25/25 and 25/25 with nothing under 25 (**S5.6 held**). The routine "Water the plants", made at 9:22 after its 9:00 start, got 9:25 today (**N5.2 held**). The late quest (Lee, 1 h late) is at 13:00, after the High CFO block, the invoice due at 12:21 and a step of a quest due tonight, but before all work that can wait. That fits the rule as written ("pressing" ranks ahead of work that can wait), even if a member may expect an overdue 15-minute task earlier.
- **W5.5 alone (v5-w45):** with a late quest and three undated ones, the late one is first at 9:26. **Held.**
- **W5.4 (v5-w4b), Dana due in 1.6 h:** completing Dana, then uncompleting it and asking for insert, puts Dana back first at 9:26, ahead of the undated work. **Held for the reported case.** With an *undated* Dana (v5-w45), the insert puts it after the two undated quests (12:01). That is still a slot today, not pushed out, but it is not "first among the same deadline" as decision W5.4 words it. This is minor.
- **W5.3 / S5.8 (v5-w3):** an essay of 4 h due at 12:00 gets 9:25-11:50 (2 h 15 m), and the shortfall is 1 h 45 m. **Held.** Reported on the Plan as "Essay due at noon: 2h 15m of 4h fits before Sun 12:00 PM".
- **W5.1 (v5-ind1):** at 9:33, three minutes into the untouched Prep CFO numbers block (9:30-10:15), two replans with `{}` (the round 3 body) kept it at 9:30-10:15, with no shortfall and the meal still at 12:30-13:00. A replan with `{refit: true}` moved it whole to 9:34-10:19, and the next block moved by 4 minutes. **Held.**
- **X5.1 (v5-rt1):** PUT {workDays:[1..5]} gives [1,2,3,4,5]. PUT {} gives no stored workDays, and the defaults are [0..6]. **Held.**
- **Decision 4 (v5-rt1):** Thesis (25 m own), Chapter 1 (40 m) and Draft (30 m, a step of Chapter 1): GET /quests shows Thesis with actualMinutes 25 and rolledUpActualMinutes 95. **Held.**
- **Decision 3 (v5-rt1):** generate answers `quests` with Draft (parentTitle Chapter 1), Chapter 1 (parentTitle Thesis, hasOpenSteps true) and Thesis, although only Draft has a block. **Held.**
- **R5.2 (v5-w45):** at 9:26 the goal was goalMin 155 with plannedMin 154. Between the two reads, the 60-minute Undated B was sealed in the UI (the mascot-off shot). The Lee block (9:26-9:41) passed untouched and was placed again at 9:43. At 9:42 the read gave goalMin 155, doneMin 60 and plannedMin 95. The missed block counted once, and the goal neither shrank nor grew. **Held.**

## Not fixed, and why
- **W5.9** (a 40-minute quest split around another): the planner fixer found that the cause is stability keeping an older split, not the Meh energy check (the server has no Meh "sitting length"). By the decision this goes to left for later.
- **S5.3, the full change** (measuring deadlines in plannable minutes in priorityScore): left for later by decision. Only the small rule is in.
- **R5.1** is not proven under 100 ms: the answer frame was 97-139 ms before the verifier's selector changes, and is unmeasured after them.

## Asks between fixers that remain open
- **The words for `limit === 'energy'`** (routes → today/tock/director): `energyLimitText` in planView.ts still says "Energy Meh: planned 4h of 6h 30m", and addedWhere still has an `energyHeld` branch. The routes fixer showed the energy check does not shorten the plan, so that line blames the wrong cause. Treating 'energy' as 'held' in the wording is the fixer's suggestion. It is a wording decision, so it is left to the director.
- **"Fill the rest of today" offered when it cannot help** (routes, outside its brief): seen on screen for v5-w3. The Plan offers "2h 50m of today is free · Fill the rest of today", but the 1 h 45 m waiting is the essay's part after its noon deadline, which fill cannot place.
- **A past Missed row's tick** has the same name as its quest's later block (plan fixer, outside the brief).
- **Missed-card words:** Today's `missedSentence` ("You missed A, B and 2 more", no full stop; the deadline goes in `missedTitle`) and the Plan's `missedCardText` ("… (due 12:28 PM, now late).") now have the same shape. They are not one function.
- **The 3096 API was down** for about 18:35 to 19:26 PST during the fix phase. Many fixers' pictures could not be taken, and the today and quests fixers never sent a final report. The tock, store and planner fixers' wanted pictures are covered in part by the verifier's shots below. Mascot off (R5.3) is now covered. Not covered: Settings in the work evening (S5.11) and the /checkin label (N5.3).

## Seen on screen
- No console errors in any shot.
- Both Today shots show one Tock panel, studs and no ears on Today, and the Ring Line look.
- **Small clash (tock, by design):** after a seal that also earned the First Steps trophy, the laptop dock bubble says "a trophy! stamping it." and stays up after Undo, while the panel says "taken back. like it never happened." Trophy lines are kept speaking on Today on purpose (R5.5), but for those few seconds the two voices disagree.
- On a phone the Plan page's dock bubble ("morning. one small quest first?") sits in the top bar, as on other non-Today pages. This is the expected behaviour.

## Pictures
All in `C:/Users/User/AppData/Local/Temp/claude/e7ec494adb6af773/29b67bec-f6a0-4878-92d3-8ead24e217dd/scratchpad/live/r5/verify/shots/`:
- today-phone.png, today-laptop.png (v5-ind1, a dozen quests)
- plan-phone.png, plan-laptop.png
- quests-phone.png, quests-laptop.png
- progress-phone.png, progress-laptop.png
- more-phone.png, more-laptop.png
- newcomer-today-phone.png, newcomer-today-laptop.png (v5-new1)
- short-plan-phone.png (390x1400: the S5.4 header, S5.7 open banner, W5.7 on-now row, Lunch row, Fill offer), short-today-laptop.png (v5-w3)
- seal-undo-laptop.png (v5-w45, after a seal and Undo)
- mascot-off-seal-phone.png (v5-w45 with `fg:mascot-enabled` = 0: the XP toast shows the plain star with no Tock stamp (R5.3), and the panel shows the rings only. Undo had already taken back the earlier XP and trophy: the total is still 40, so nothing was counted twice.)

## Round 5B (after the API outage)

The API answered throughout 5B. The verifier's members are `v5b-*`, all in Asia/Kolkata (tz=-330), Sunday 6 Dec, about 10:35 to 10:50 AM local.

### What each fixer did
- **today** (no code change): proved on screen S5.1/W5.11 (one row per stepped quest due tonight, a partial shortfall shows), S5.2 (Work until for a missed quest due today, after hours), W5.6 (the missed card names the quests: one, three, after hours), W5.8/N5.1/X5.2 (the 60-second on-now rule at 43 s and 58 s, "Open timer", Re-fit sends `refit: true` and moves the block whole), N5.7 (routines-only heading), N5.9, decision 10 (the heading total matches Tock's ring), and R5.1's Today half (the answer frame is at or under 91 ms in 9 of 12 runs, over 100 only when the server was slow; Today, UpNextCard and DailySection no longer redraw at the answer, while Header, Sidebar, TockPanel and MascotDock still do). The two-name missed sentence and the 59-second edge are unit-tested only. **The "false seal" it could not repeat** matches the tock fixer's report of a debug-port clash in shoot-ui: the tock fixer's shot drove another agent's browser and ticked "Write the grant summary", then pressed Undo, which is exactly what the today fixer saw on f5b-today-b1. It is not an app bug.
- **quests** (three fixes): X5.3/S5.10 (the Quests routine label missed a saved routine block, which has a new id, no taskId and only its "Daily: <title>" note; fixed in routineStatus.ts), N5.4, N5.5 (placeholder shortened to "Planner decides" with the rest in the line under it, because it was cut off on a laptop: the director may undo), N5.10, W5.2 (the energy branch removed from addedWhere.ts as decided), decision 4 (the finished sheet now rolls up its steps' minutes; fixed in questTime.ts), decisions 6, 8 and 13. All on phone and laptop.
- **plan**: both decisions in (the energy line is gone from the Plan; a past Missed row's tick reads "Complete <title> (missed earlier)"). Proved on screen W5.6 (Plan half), W5.12, X5.4 (contrast 8.43:1 and 12.16:1, 44x44 ticks), S5.9, decision 5 and N5.4. Not seen: the after-hours form of the Plan's missed card.
- **tock**: the decision is in (an Undo takes down the reward bubble its completion raised; 7 new store tests). Proved S5.11, R5.6, S5.5, X5.3/S5.10 (ring half), R5.5/N5.8 on screen. Seal-to-bubble matching is by order and time, so two seals answering out of order could mismatch for a few seconds.
- **routes** (server): decision 1 (`limit` is never 'energy') and decision 2 (a quest due later today whose deadline is still ahead does not count as waiting work) are in, with tests rewritten to the decisions and 3 new ones.

### What the verifier changed
- **Today's routine lines missed saved routine blocks** (the quests fixer's ask A). `isRoutineBlock` in pages/todayPlan.ts now takes the routine's title and also matches a fixed block whose note is "Daily: <title>"; `routineNoTimeText` and `routinesLeftToday` pass it, and so does DailySection.tsx. Without this, Today could say "Stretch 9:50–10:00 AM taken out" and "Stretch · No time today" at once, and the routines-left count was wrong. 2 new tests in todayPlan.test.ts.
- **GET /quests/completed now carries `rolledUpActualMinutes`** (the quests fixer's ask B), worked out the same way as GET /quests (one more query for the member's quest tree). The finished row then shows the same minutes as its sheet. This only adds a field, so the round 3 client is not affected. 1 new test in rolledUpActual.test.ts. Read from the running API: `[ 'Hamlet essay outline', null, 0 ]`.
- Nothing else. The addedWhere energy branch the plan and routes fixers mentioned was already removed by the quests fixer.

### Checks (after the changes)
- server: `tsc --noEmit` clean; vitest **80 files, 993 tests passed** (989 + 3 routes + 1 verifier).
- client: `tsc -b --noEmit` clean; `eslint .` clean; vitest **76 files, 1081 tests passed**; `vite build` passes (only the usual chunk-size and dynamic-import warnings).
- grep in client/src: nothing reads `limit === 'energy'`, `energyLimitText`, `ENERGY_HELD` or `energyHeld`.

### Confirmed against the API and on screen
- **(a) Energy Low, a one-go quest longer than what is left of today** (v5b-energy2: energy 2, "Workshop prep in one go" 540 m, about 444 m left): generate and GET both returned `{"availableMin":444,"plannedMin":0,"openMin":414,"waitingMin":540,"canFill":true,"limit":"held"}`. The limit is 'held', not 'energy', and the Plan shows "Energy today: Low" with no "Energy …: planned …" line, on phone and laptop.
- **(b) Essay of 4 h due in 2.5 h** (v5b-essay1, due 1:06 PM): `{"availableMin":444,"plannedMin":104,"openMin":300,"waitingMin":0,"canFill":false,"limit":null}`. The Plan shows no "Fill the rest of today" card (phone and laptop). An undated quest added next to it is placed today by the server at once (13:00–14:00), so nothing waits. To get undated work waiting (v5b-essay3), it was first pushed to tomorrow by a small Time available and then moved there by hand: `{"plannedMin":99,"openMin":300,"waitingMin":60,"canFill":true,"limit":"held"}`. The essay's short minutes are not counted, and the card is offered ("5h of today is free"). **But Fill then added nothing**, because the moved block is pinned (`locked: true`). See "Still open".

### Still open (for the director)
1. **"Fill the rest of today" offered when it cannot add anything, in two cases decision 2 did not cover.** (i) A one-go quest longer than any open stretch today (v5b-energy2): `smallestSitting` caps the sitting at 25 minutes ("never over MIN_SITTING_MIN"), so the 540-minute one-go quest counts as fillable. The card shows; a fill returned the same summary and placed nothing. A small fix in todaySummary.ts: in the waiting loop, skip a `oneGo` task whose `left` is longer than today's longest open stretch. (ii) A quest the member pinned to a later day counts as waiting (v5b-essay3); a fill does not move a pinned block. Not changed, because this step allows no new rules.
2. **"Your working day ended at 6:00 PM" at 10:37 AM** (v5b-energy2 Plan, phone): the Plan's empty-plan state reads `noTimeToday || !feasibilityReport.ok`. So a member whose only quest fits nowhere this week is told the day ended, with "Work until 7:45 PM" and "Move to tomorrow", while Time available says 7h 22m until 6:00 PM. The condition is already live (2e67b58); only the words are newer.
3. **Planner (seen, not changed):** for v5b-ind1, "Prep CFO numbers" (High, undated) is planned tomorrow 09:05, while the undated normal-priority "Call the bank" and "Email Dana" get today. The round 5 walk saw the High quest first at 9:30. Here today was taken first by work with deadlines (invoice, the late form, Chem lab steps due tonight, slides due tomorrow).
4. Carried over from the fixers: the trophy toast stays after Undo (tock); after 18:00 a member with a shortfall due tonight still hears "last stretch of the work day" (tock); the phone ring reads "planned done", not "planned work done" (tock); "1h 0m left in this block" could read "1h left" (today); "call Sam tomorrow 9am" is read as a 9:00 AM deadline (quests); the N5.5 placeholder change (quests); a late quest planned tomorrow on a day filled by "last chance" work (today); the mascot store matches a reward bubble to its seal by order and time (tock).
5. Not proven in the UI: the after-hours form of the Plan's missed card; the energy-limit toast path (the server no longer sends it); the saved-block form of the routine fix on screen (this server still has its in-memory blocks with `recurring:` ids, so only the tests and the quests fixer's in1 member show the saved form); the finished row's rolled-up minutes on screen (API and test only).

### Seen on screen (verifier)
- No PROBLEM line in any shot. One Tock panel on Today, earless on Today and with ears elsewhere, the Ring Line look.
- N5.3, /checkin: "Time available today: 6h 3m free (1h 15m busy), from now until 6:00 PM", then "The same as Time available on the Plan page: your plan fills this much." It leads with the free figure, as Time available does ("6h 4m free · until 6:00 PM" a minute earlier).
- Today v5b-ind1: "7 for today · 1 done · 1 late", ring "1 of 7 quests today · 30m of 4h 35m planned done · 0 of 2 routines". No "No time today" on any routine; Time available reads "Water the plants 10:45 AM–10:50 AM and 2 more taken out".
- Newcomer (v5b-new1): "Nothing on the list yet", Tock says "i'm tock, the guild courier. hand me your first quest.", and the three-step welcome.

### Pictures
In `C:/Users/User/AppData/Local/Temp/claude/e7ec494adb6af773/29b67bec-f6a0-4878-92d3-8ead24e217dd/scratchpad/live/r5b/verify/shots/`:
- today-, plan-, quests-, progress-, more-, checkin- {phone,laptop}.png (v5b-ind1); newcomer-today-{phone,laptop}.png (v5b-new1)
- a-energy2-plan-{phone,laptop}.png, a-energy2-plan-tall-phone.png (the fill card and the "working day ended" text)
- b-essay-plan-{phone,laptop}.png (no fill card), b-essay-undated-before-phone.png (fill card with waiting undated work), b-essay-undated-fill-laptop.png (after tapping Fill)
- The scripts are in the folder above (a.mjs, b.mjs, c.mjs, e.mjs, f.mjs, seed.mjs, plan.js, fill.js, page.js, gen.mjs).

## The director's check of rounds 5 and 5B (2026-12-05, 21:20 to 21:40)

I read every report, ran every check myself, replayed the open cases against the API and looked at the screens. Four small things were changed, the rest is decided or left with a note.

### Checks (mine, after my changes)
- server: `tsc --noEmit` clean; vitest **80 files, 996 tests passed** (993 + 3 of mine).
- client: `tsc -b --noEmit` clean; `eslint .` clean; vitest **76 files, 1081 tests passed**; `vite build` passes (only the usual chunk-size and dynamic-import warnings).
- Before my changes the same run gave 993 and 1081, as the verifier reported.

### Decided and changed
1. **"Fill the rest of today" is no longer offered when a fill would add nothing** (both cases the verifier left open). In `server/src/lib/scheduler/todaySummary.ts` two more kinds of work do not count as waiting:
   - a quest done in one go that is longer than the longest free stretch left today;
   - minutes pinned to a later day (a block moved there by hand stays there), also when the plan is read back without the quests.
   - Tests: 2 new in `todaySummary.test.ts`; the route test "never 'energy'" in `schedule.round5.test.ts` now expects the new answer for a 4-hour one-go quest with 3 hours left, plus 1 new test beside it.
   - Replayed: v5b-energy2 went from `{"waitingMin":540,"canFill":true,"limit":"held"}` to `{"waitingMin":0,"canFill":false,"limit":null}`; v5b-essay3 (the pinned block) from `canFill:true` to `canFill:false`. The Plan shows no Fill card for either.
2. **"Your working day ended at 6:00 PM" at 10:37 AM is gone.** The Plan's empty state (`client/src/pages/GuildFeed.tsx`) says the day ended only when no time is left in it. With time left and a quest that fits nowhere it now says "Your quests do not fit in the time you have" and "Work later today, or give the quest a later date.", with the same two buttons. Seen on phone and laptop (v5b-energy2).
3. **Wording.**
   - Today's card: a whole hour reads "1h left in this block", not "1h 0m" (`UpNextCard.tsx`).
   - Tock's ring on the phone: "30m done of 4h 35m planned" in place of "30m of 4h 35m planned done" (`tockDay.ts`, test changed). The laptop keeps "planned work done".
   - Today's Energy check card: "Your time and energy for today" in place of "Sets how much today's plan holds". Round 5B showed that the energy level orders the work and only the time sets how much.
4. **The Longest-session placeholder "Planner decides"** (the quests fixer's shortening): kept.

### The High quest planned for tomorrow (v5b-ind1): not a fault
The verifier saw "Prep CFO numbers" (High, no date) planned tomorrow while two normal quests with no date had time today. I rebuilt that member's plan from scratch (POST /generate): the High quest then goes today at 2:50 PM, after the work due today and before everything that can wait, as decision 1 says. The earlier placing came from the way the member was built, one quest at a time: a quest added later takes the first room left and does not push out blocks already planned. Left as it is. For a later round: an added High quest could take the place of planned work that can wait.

### Left open, known
- The trophy toast stays on screen after Undo.
- After 6:00 PM, a member with a shortfall due tonight still hears "last stretch of the work day".
- "call Sam tomorrow 9am" is read as a deadline at 9:00 AM tomorrow.
- A late quest goes to tomorrow when today is filled by last-chance work for a quest due tonight.
- Tock matches a reward bubble to its seal by order and time; two seals answered out of order can mismatch for a few seconds.
- W5.9 and the full S5.3 change, as decided before.
- New, seen in my own picture: after a full replan, a routine whose slot passed without a tick is planned again later the same day, and the Plan lists both rows (the passed one says "Routine", dim; the new one "Now"). Not changed.
- Not proven on screen: the after-hours form of the Plan's missed card; a finished row's rolled-up minutes (API and test only).

### Pictures (mine)
In the scratchpad folder `live/r5b/director/shots/`: energy2-plan-{phone,laptop}.png (the new empty state, no Fill card), essay3-plan-phone.png (no Fill card), ind1-today-phone.png, ind1-plan-laptop.png (the High quest today after the rebuild).
