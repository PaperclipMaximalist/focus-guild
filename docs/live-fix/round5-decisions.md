# Round 5 (the last round): triage decisions

Written by the triager on Saturday 2026-12-05. The findings are in
`round5-findings.json`. There are five testers and 46 findings:
- worker: W5.1 to W5.12;
- student: S5.1 to S5.11;
- robot: R5.1 to R5.7;
- newcomer: N5.1 to N5.10;
- sweep: X5.1 to X5.6.

The robot, newcomer and sweep findings come from the earlier attempt that was cut off. They are treated like the rest.

This round is deployed together with round 4, and nobody walks it again first. So every fix below is the smallest change that makes the thing true, and it is proven by a test or a picture.

## What the testers found

Every tester says the app is better than the round 3 and 4 notes describe:
- quick add reads people's phrasing;
- the session flow is clear;
- the crunch flow works on the Plan;
- the look holds (Ring Line, no Night Line colours);
- Tock looks like the sheet: glowing, detailed, earless on Today with studs, ears elsewhere;
- the round 3 client works against this server in every call but one.

What is still wrong falls into five groups.

1. **The planner does not follow what the user says** (worker, student):
   - a block nobody timed slides under someone who is working without the timer, until a false "won't finish" appears (W5.1);
   - High work still lands tomorrow on the first plan and on insert (W5.2, which is the director's decision 1);
   - a deadline quest that cannot fit whole gets nothing instead of the time that is there (W5.3, S5.8);
   - Undo pushes out the quest that was just taken back (W5.4);
   - a late quest is put last (W5.5);
   - dateless chores take crunch time (S5.3);
   - steps are cut into 5 to 10 minute slivers (S5.6, X5.5).
2. **Today does not tell the deadline story the Plan tells.** The due-tonight warning goes as soon as a quest has steps or part of it fits (S5.1, W5.11). After hours, Today offers "Do it tomorrow" for work due tonight (S5.2).
3. **Numbers that move or flatter:**
   - Tock's work goal shrinks with the clock and grows nearer to full when a block is missed (R5.2, W5.10);
   - "97% done" shows above a 4h shortfall (S5.4);
   - estimates are called "work" (S5.5);
   - the energy check's time is not the Time available it claims to be (N5.3).
4. **"NEXT · in 1m" for a block that is on now** (W5.8, N5.1, X5.2), and a stopwatch on the Plan when no timer runs (W5.7, N5.6).
5. **The seal and Tock:**
   - the seal's 500 ms frozen frame swallows the pop (R5.1, the director's decision 12);
   - two whole Tock figures are mounted on every Today (R5.4);
   - two Tocks speak at once (R5.5, N5.8);
   - the XP toast shows Tock with the mascot off, and with a flat face (R5.3, R5.6);
   - the work ring lags after Undo (R5.7);
   - the evening line comes too early (S5.11).

The sweep found one real break against the round 3 client: X5.1, where a Settings save that turns every day back on is ignored.

## Decisions where findings disagree, or touch earlier decisions

- **W5.1 refines round 4's rule "a block nobody started moves whole to now".** Round 4 made that rule so that no stubs would be left behind, no 10 + 5 splits, and no "Moved" rows. W5.1 keeps all of that: the block stays whole where it is while it is on now, and only after its planned end has passed does it move whole to now.
  - Today's "Nm left" then really counts down.
  - The deadline check counts the block as placed.
  - The round 4 tests that expect the move during the block's own time change to the new rule; their worked-span cases stay.
  - "Re-fit" (W4.4) keeps its meaning: it now sends `refit: true`, which moves the block whole to now on request (contract 1).
- **"NEXT in 1m" is fixed on the client, not in the planner** (W5.8, N5.1, X5.2; the director's note 14).
  - Turning the planner's whole-minute rounding (`Math.ceil` in planner.ts, reflow.ts and replan.ts) into floor would touch many boundary tests in the last round.
  - Instead, every place that decides "on now" counts a work block that starts less than 60 seconds ahead as on now: Today's card, the Plan row and Tock's line (contract 2).
- **W5.7 against N5.6 (what the Plan row says for the block on now).** We take Today's words, "Nm left in this block", with a clock icon. The ticking mm:ss stopwatch shows only while this device's timer runs on that quest.
- **X5.1 against round 4's PD1.**
  - PD1 kept the stored days off when a body had no `workDays`. It was meant for tabs from before days off existed.
  - The round 3 client (live now) leaves `workDays` out exactly when all seven days are on (`diffFromDefault` at 2e67b58). So with PD1, turning the days back on is lost.
  - Round 4 believed "the round 3 client sends workDays", which is true only when a day is off.
  - Decision: PD1 goes. A body without `workDays` means every day, as in round 3.
  - The round 4 client always sends `workDays`. PlanInsights spreads the stored overrides, which carry `workDays` whenever any day is off.
- **S5.3 (plannable minutes).** The full change, measuring every deadline in plannable minutes in `priorityScore` and `urgencyFit`, is a scoring rewrite. It goes to left for later.
  - The smaller, sure rule is taken: a quest whose deadline comes before the next working window after today opens ranks as due today.
  - Together with W5.3's "due today first, partly if needed, ahead of dateless work", this gives the student's evening its right order.
- **W5.4 (Undo).** It is fixed through the insert path, not a new "old slot" memory.
  - The block of a ticked quest is gone from the plan, so there is no old slot to keep.
  - On Undo the client asks for `insert` of that quest (contract 3).
  - The planner puts a quest named for insert ahead of quests with the same or a later deadline and ahead of dateless work: whole if it fits, partly if not.
- **N5.2, X5.3 and S5.10 (a routine added after its usual time).** Fixed at the cause: on the day it is made, a routine gets the next free gap today (server). The labels then agree: Quests says "No time today" when the plan has no block for it, and Tock's empty ring says the same, not "No routines today".
- **Category names (N5.4).** One map, `CATEGORY_LABEL`, goes in `client/src/lib/names.ts` (contract 5). The words are "Deep work", "Messages", "Admin" and "Creative". "Calls and messages" is too long for a Plan row.
- **Tock on Today** (the robot's "where else Tock should appear").
  - The compact row is already on a phone's first screen in every state. Newcomers already get the wave and "hand me your first quest". The seal already reacts.
  - What is missing is that the seal plays: R5.1 (seal package) and R5.4 (Tock package) take that.
  - Tock on the focus timer, on an empty Quests page, and as a 200 px welcome figure are new features: left for later.
- **W5.9 (a 40-minute quest split around another).** It is taken only if the cause is not deliberate. If the split comes from the Meh energy check's shorter sittings, the pieces stay but are kept next to each other (only a rest between them). Otherwise the planner fixer reports it, and it goes to left for later.

## The packages (eight fixers at once; no file is in two)

### P. Planner (server) — `planner`
Files: `server/src/lib/scheduler/**`, except `todaySummary.ts`, `available.ts`, `planState.ts`, `dailyFiller.ts` and their tests.

- **W5.1:** a begun, unworked block stays in place while it is on now. It moves whole to now after its end, or with `refit`.
- **Decision 1 / W5.2:** a High quest with no date goes before work that can wait on every path (generate, replan, insert, fill). There is a test for generate. The reason text says "due sooner" only when it is true.
- **W5.3 / S5.8:** a quest due today that cannot fit whole gets the minutes before its deadline, ahead of dateless and later work. A deadline quest keeps its place unless an earlier deadline needs it.
- **S5.3 (small rule):** "due before the next working window" counts as due today.
- **W5.4 (planner half):** quests in `addTaskIds` go first among the same or later deadlines.
- **W5.5:** a late quest ranks as due now.
- **S5.6 / X5.5:** no step slivers under 25 minutes, and no 5-minute step crumb on another day.
- **Decision 2:** the meal keeps its place once it has one.
- **W5.9:** only if the cause is not deliberate.

### R. Routes and summary (server) — `routes`
Files: `server/src/routes/**`, plus `server/src/lib/scheduler/todaySummary.ts`, `available.ts`, `planState.ts`, `dailyFiller.ts` and their tests.

- **X5.1:** PD1 goes.
- **R5.2 / W5.10:** `goalMin` counts today's open blocks whole, past or on now. It no longer shrinks with the clock or when a block is missed.
- **Decision 3:** the plan's `quests` also carry the quests behind feasibility issues, and every ancestor of those (contract 4).
- **Decision 4:** `rolledUpActualMinutes` on GET /quests (contract 6).
- **N5.2:** a routine made after its usual time today gets today's next free gap.
- **Contract 1:** /replan reads `refit`.
- **Decision 14:** say whether the energy line can occur, with a test.

### T. Today (client) — `today`
Files: `client/src/pages/Today.tsx`, `pages/todayPlan.ts` (+ test), `components/UpNextCard.tsx`.

- **S5.1 / W5.11:** the due-tonight row rolls steps up to their quest, and shows partial shortfalls too.
- **S5.2:** a missed block of a quest due today offers "Work until <deadline>", never "Do it tomorrow".
- **W5.6:** the missed card names the quests.
- **W5.8 / N5.1 / X5.2:** the 60-second "on now" rule, "Open timer" while a timer runs, and Re-fit sends `refit`.
- **N5.7:** the heading says when only routines are left.
- **N5.9:** a shorter Energy check line.
- **Decision 10:** the heading's first number is the ring's total.
- **R5.1 (Today half):** selectors on the quest store.

### L. Plan page (client) — `plan`
Files: `client/src/pages/GuildFeed.tsx`, `pages/planView.ts` (+ test), `lib/shortfall.ts` (+ test), `components/BusySheet.tsx`, `components/busyDefaults.ts` (+ test), `lib/blockDetail.ts` (+ test).

- **W5.7 / N5.6:** the on-now row's words, and the 60-second rule.
- **W5.12:** no live clock on other days.
- **S5.4:** no "% done" while something due today is short.
- **S5.7:** the banner opens when a line is due today.
- **X5.4:** contrast, the 44 px ticks, and the worked row's length.
- **Decision 9:** "2.6h left" on today's chip.
- **Decision 5:** `markPlanSeen` when the Plan mounts.
- **Decision 3 (client half):** the step-tree fetch is removed.
- **W5.6 (Plan half):** the missed card names the quests.
- **S5.9:** the busy sheet names the days.
- **N5.4 (Plan half):** planView uses `CATEGORY_LABEL`.

### K. Tock (client) — `tock`
Files: `client/src/components/mascot/**`, `lib/mascotLines.ts` (+ test), `store/useMascotStore.ts` (+ test), `components/Toasts.tsx`, `components/toastStore.ts` (+ test).

- **R5.3:** no Tock stamp with the mascot off.
- **R5.4:** only the visible panel mounts.
- **R5.5 / N5.8:** one Tock speaks on Today.
- **R5.6:** a proud face on the stamp.
- **R5.7:** the work ring follows Undo at once.
- **S5.11:** no evening line before the working day ends.
- **S5.5:** "planned work done" wording.
- **X5.3 / S5.10 (ring half):** the empty-ring words.
- **The 60-second "on now" rule** in Tock's line.

### S. The seal's frame (client) — `seal`
Files: `client/src/store/useQuestStore.ts` (+ test), `lib/useCompleteQuest.ts`, `components/QuestCard.tsx`, `components/DailySection.tsx`.

- **R5.1 / decision 12:** drop `layout` from the rows; selectors in useCompleteQuest and DailySection; delay the post-response write if the frame is still long. Prove it with no long frame over 100 ms between 0 and 700 ms.
- **W5.4 (client half):** `planInputsChanged('quest-reopened', id)`.

### Q. Quests, adding and names (client) — `quests`
Files: `client/src/components/QuestListRows.tsx`, `pages/Quests.tsx`, `components/QuestDetail.tsx`, `components/QuestModal.tsx`, `lib/questForm.ts` (+ test), `lib/quickAdd.ts` (+ test), `lib/addedWhere.ts` (+ test), `lib/questEditor.ts` (+ test), `components/questTime.ts` (+ test), `lib/names.ts` (+ test), `pages/Stats.tsx`, `components/LevelBadge.tsx` (delete).

- **X5.3 / S5.10:** the routine label follows the plan.
- **N5.4:** `CATEGORY_LABEL`.
- **N5.5:** "Longest session" is empty unless set.
- **N5.10:** capitals on hour log titles.
- **W5.2 (toast half):** "did not fit today" only when true.
- **Decision 4 (client half):** rows show the rolled-up minutes.
- **Decision 6:** Back closes the quest sheet.
- **Decision 8:** dead code goes.
- **Decision 13:** room for the + on Progress.

### G. Plan store, api and the energy check (client) — `store`
Files: `client/src/lib/api.ts` (+ test), `store/useScheduleStore.ts` (+ test), `lib/planEvents.ts`, `pages/CheckIn.tsx`, `pages/checkInTime.ts` (+ test).

- **Contract 1:** `replan({ refit })`.
- **Contract 3:** insert on a reopened quest.
- **Decision 7:** `NO_TIME_TODAY_TEXT` without the "…".
- **Decision 11:** Do it today says what moved.
- **N5.3:** the energy check leads with the free time.
- **Types** for contracts 4 and 6.

## Contracts between packages

1. **Re-fit.** The planner adds `ReplanOptions.refit?: boolean`: when it is true, a begun, unworked block moves whole to now (round 4's behaviour). Routes reads `refit === true` from the raw POST /schedule/:id/replan body, leniently, as it does for `fillToday`, and passes it on. The store adds `refit?: boolean` to `api.schedule.replan(opts)` (body `refit: true`) and to `useScheduleStore.replan(opts)`. UpNextCard's Re-fit calls `replan({ refit: true })`. The round 3 client never sends it.
2. **"On now".** A work block counts as on now when `start - now < 60_000` and `end > now`, or when this device's timer runs on its quest. Today (UpNextCard, todayPlan), the Plan (GuildFeed rows) and Tock (tockDay's line) each apply it in their own code. There is no shared import.
3. **Undo re-plans by insert.** `planInputsChanged(reason, questId?)` gets an optional second argument, carried in the event detail as `questId` (store package, planEvents.ts). The seal package calls `planInputsChanged('quest-reopened', id)` in useQuestStore.uncomplete. The store's listener: for 'quest-reopened' with a questId, it calls `insertQuest(questId)` (not debounced away; any other pending reasons still re-plan once). Otherwise it re-plans as now. The planner puts `addTaskIds` quests first among the same or later deadlines.
4. **The quests behind issues.** The `quests` array of every schedule response (built by `blockQuests` in routes/schedule.ts) also holds each quest named by `feasibilityReport.issues[].taskId`, and every ancestor of each block or issue quest up to its top-level quest. Each entry keeps its `parentQuestId` and `parentTitle`. This is additive; the round 3 client uses the array only as a lookup by id. The Plan removes its step-tree fetch, and Today looks issues up in `blockQuests` plus `quests`. Both roll up to the root through `parentQuestId` (`rootQuestId` / `topQuestId`).
5. **Category words.** The quests package exports `CATEGORY_LABEL: Record<'deep_work' | 'comms' | 'admin' | 'creative', string>` = Deep work / Messages / Admin / Creative from `client/src/lib/names.ts`. quickAdd's `CATEGORY_CHIP` labels, QuestModal, QuestDetail and Stats use it. The Plan's `planView.ts` sets `CATEGORY_NAME` from it.
6. **Rolled-up minutes.** GET /quests rows carry `rolledUpActualMinutes: number`: the quest's own `actualMinutes` plus those of all its steps, at any depth. The store adds `rolledUpActualMinutes?: number` to the `Quest` type in api.ts. The quests package shows `q.rolledUpActualMinutes ?? q.actualMinutes` on rows.

## How the round 3 client keeps working

- **X5.1** gives back round 3's own meaning: a body without `workDays` means every day.
- **goalMin** is a round 4 field. The round 3 client does not read it (checked in 2e67b58's api.ts).
- **The extra `quests` entries** are only looked up by id.
- **`rolledUpActualMinutes`** is a new optional field.
- **`refit`** is never sent by the round 3 client. Its plain /replan now keeps an unworked block on now in place, which reads better in its own Now card.
- **The insert route is unchanged**; only the planner's order changed.
- **The routine placed today** is a new block in the same shape.
- **No database change. No address change.**

## Left for later, and why

- S5.3's full version (all deadline pressure in plannable minutes) is a scoring rewrite; the small rule is in P.
- The robot's new places for Tock (the focus timer, an empty Quests page, a 200 px welcome figure) are new features. This round makes the seal itself play.
- S5.9's preselection of Mon to Fri for "Every week" on a weekend is taste. Naming the days is in L.
- S5.10's optional part, an untimed daily routine using an extended evening, is a new rule.
- X5.6 is the test setup, not app code:
  - stop the round 4 preview process (PID 32476);
  - build a production preview with VITE_API_URL set to a same-origin proxy, or add its port to the throwaway API's CORS list;
  - `?member=` stays dev-only, by design.
- Round 4 ask 7 (`stamp: 'tock'` in useCompleteQuest's push) needs nothing: the star icon already gives the stamp.
- The robot's nit "still here, still on your side." as the first afternoon hello is taste.
- The earless head at 34 px looks more like a plain dome. That is the owner's decision; not a finding.
- The first read after a deploy moves every unworked block that is on now: accepted in round 4. With W5.1 it now stays in place instead.
- W5.9 is left for later if its cause is the deliberate Meh energy sitting length (see P).
- X4.6's focus ring cannot be seen in headless Chrome.
- No finding was dropped as wrong. Every file and line cited in a finding that this triage opened matched the code:
  - reflow.ts:252-260
  - todayPlan.ts:296-312
  - settings.ts:165-176
  - todaySummary.ts:178
  - addedWhere.ts:89
  - TockPanel.tsx:179
  - Toasts.tsx:28-33
  - QuestCard.tsx:128
  - the ceil at planner.ts:596, reflow.ts:133 and replan.ts:166
  - dailyFiller.ts:163
  - GuildFeed.tsx:872, 401
  - UpNextCard.tsx:110, 294
  - QuestListRows.tsx:66-68
  - quickAdd.ts:194
  - mascotLines.ts:283
