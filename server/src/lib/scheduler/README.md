# Auto-Scheduler

A pure, deterministic scheduler that turns a list of deadline-driven tasks
into a minute-by-minute plan across a multi-day window — built so the
resulting days feel *varied and well-paced*, not just feasible.

This module is self-contained — no DB, no I/O, no Prisma. `adapter.ts`
maps Focus Guild `Quest`s into the `Task` shape it consumes;
`routes/schedule.ts` persists the resulting blocks.

**Full design doc: [SCHEDULER_PSEUDOCODE.md](./SCHEDULER_PSEUDOCODE.md)** —
pipeline diagram, every formula, every default, tuning guide. This README
is just the orientation page.

## Public API

```ts
import {
  generateSchedule,   // full clean build (Reflow Day, first load)
  replan,             // minimal-perturbation reflow for edits/inserts
  applyEdit,          // pure block-level edit (move/swap/delete/pin)
  explainBlock,       // "why is this block here?" → sentence
  whyFromNote,        // the stored plain-language "why now" of a block
  computeEnergyTrace, // drain-meter samples for the UI sparkline
  questsToTasks,      // Quest → Task (calibration, Not Today)
  placeDailyFillers,  // recurring quests → fixed blocks
  defaultConfig,
} from './scheduler';
// insights.ts: computeInsights, calibrateEstimates, suggestWorkingHours
```

- `generateSchedule(tasks, fixedBlocks, config, now) → { schedule, feasibilityReport }`
- `replan(currentSchedule, tasks, config, now) → { schedule, feasibilityReport }`
  — keeps past + locked + still-valid blocks exactly in place; fills gaps only.
- `applyEdit(schedule, edit) → schedule` — pure
- `explainBlock(blockId, schedule, tasks) → string`

## Architecture (budget → construct → reflow)

```
plan():   eligibility → budget.ts (triage, per-day quotas, cross-day spread)
                      → constructor.ts (focus window, per-day beam search)
                      → reconcile.ts (deadline work gets what really fit)
                      → feasibility report
replan(): reflow.ts   (preserve everything still valid; plan() the gaps)
```

- **`budget.ts`** decides *how much of each task lands on each day*: real
  doses (a quest of up to 90 min on one day, a full sitting of anything
  bigger, never 25 minutes of everything), paced against real deadlines even
  past the horizon, levelled so work that can wait takes a lighter day, and a
  deadline-safety pass that can take time back from later-due work.
- **`constructor.ts`** walks each day's free time in time order and picks
  the best task for each slot via a normalized scoring function
  (energy-fit, slack-gated urgency, mode-aware variety, session sizing).
  A beam (default width 3) keeps alternative partial days alive so one
  bad early pick can't ruin the day. A **variety floor** (default: max 2
  same-mode blocks in a row) is enforced at candidate-selection time; when
  only same-mode work is left and the day has slack, it takes a reset
  break instead. A quest's sittings stay together as a **session** (the
  quest in hand is the only candidate until its session ends), so a day is a
  few sessions, not one quest picked up four times. It also rests per the
  break policy, keeps peak hours for heavy work (peak guard), puts work due
  today ahead of work that can wait, and opens a heavy day with a 25-min
  starter push.
- **`reconcile.ts`** settles the gap between the budget's arithmetic and
  what the constructor could fit: short deadline work takes placed time from
  work due later (or from quests triage gave up on), fills leftover gaps,
  and pays back what it borrowed.
- **`reflow.ts`** handles edits with minimal perturbation: adding one
  quest never shuffles the rest of your day. The exception is deadline
  safety: a quest that would miss can move stable work due later. It also
  repairs what the day did to the plan: a block that began before now keeps
  only what's ahead, a quest never holds more than it has left, the check-in
  cap covers the whole of today, and today doesn't grow (finishing the last
  block isn't answered with more work that could wait).

## Key concepts

- **Mode** `(category, loadTier, tediumTier)` — the variety axis. "Same
  task twice" is too narrow; what matters is same *flavor* of work.
- **Capacity vs drain** — `energyCurve(hour)` is time-of-day ability
  (drives slot selection); the drain meter is cumulative fatigue
  (drives the UI sparkline + over-stack guard). They are not the same
  thing and are kept separate.
- **Breaks are real** — the constructor rests per `breakPolicy` (10 after
  50, 30 after 3 h, a breather after any heavy sitting) and the budget
  reserves that time. Breaks are gaps, not blocks.
- **One job per layer** — the budget decides how much, the constructor
  decides order, the break policy decides rest, reconcile settles the gap.
- **Triage** — when deadlines can't all be met, keep as many on time as
  possible (Moore–Hodgson), giving up LOW before MED before HIGH.
- **Chronotype** — `CHRONOTYPE_CURVES` (standard, lark, afternoon, owl),
  chosen in Settings; light future days are built in their best window.

## Quality guarantees

- Pure + deterministic: same inputs → identical schedule (stable
  tie-breaks, no RNG).
- Tasks are never silently dropped — anything due within the plan that
  can't fully fit appears in `feasibilityReport` with the exact shortfall;
  work due later gets its paced share and is not reported short. Late
  quests (deadline passed) are planned, first (`late.ts`), and reported
  short when there is truly no time; routine crowding and undated backlog
  surface via `insights.ts`.
- `estimatedMinutes` is a constraint, not a weight: placed minutes equal
  `remainingMin` exactly, or the difference is reported.
- Locked + fixed + past blocks are never moved.
- All day-boundary math is in the user's timezone (`tzOffsetMin`).
- Performance: 12-task pool over a 7-day horizon plans in well under
  100 ms (typically < 50 ms).

## Test it like a user would

`npm run lab` (in `server/`) plans realistic weeks through the real pipeline
and grades them against the Project Bible. `npm run lab:pop` generates
thousands of people, grades their plans against an optimal oracle and lives
their weeks (`-- --week`). `npm run lab:fuzz` throws adversarial inputs and edit/replan sequences at it
and checks the hard rules. Run all three before and after any change here — see
the end of SCHEDULER_PSEUDOCODE.md.

## What the app runs with: a fixed gap, long breaks, filled days, available time

The owner's rules (2026-10-11 and 12): "always fill the time available",
"always add 5 minutes between each quest", "a large 30 minute break every
roughly 2 hours", the gap and the break adjustable, the available time on a
slider, and quests rearranged by dragging. They are config fields, off in
`defaultConfig()` (so everything above, and every test and lab but
`fill.test.ts`, describes the library's own default) and **on for every user**
in `lib/userConfig.ts`:

- **`gapMin`** (5) replaces the break policy: the same rest after every block.
- **`breakMin`** (30) and **`breakEveryMin`** (120): a long break once about
  that much work has gone by without a pause that long. It is a block of its
  own (`type: 'break'`), straight after one quest and straight before the
  next, never first or last in a stretch. A routine, lunch or the night
  counts as the pause. All three are per user (`restsFor`), set from the
  Route's menu through `POST /schedule/:id/rests`.
- **`fillDays`** fills each day before the next. Budget pass 3 brings work
  forward; `focusWindow` is off; a replan no longer holds today to its size.
- **`todayEndsAt`** is the slider: today runs from now to that instant
  whatever the working hours say, and is over once it has passed
  (`todayEndInForce`). Set before the working hours open, it is an extra
  stretch and the hours still open after it.
  `POST /schedule/:id/available` stores it in
  `User.schedulerSettings.availableUntil`; the check-in's hours give way to it.

**`pack.ts` is where the timing is decided.** The budget and the constructor
choose what is worked on and in what order; the packing pass then takes every
unpinned work block of the plan, in that order, and lays the lot out again
from the first free minute: gap, break when earned, a block cut where a fixed
thing interrupts it (pieces of 15 minutes or more), the next day's blocks
pulled in while a day has room. The one exception to the order is a block
that would miss its deadline by waiting its turn. `plan()` runs it after
reconcile; a replan runs it twice, once on the blocks it keeps (so a hole a
finished quest or a drag left is closed before the planner can fill it with
something else) and once over the whole result. While the slider sets today,
the first pass takes nothing into today from later days: the time the member
gave is the budget's to share out, work due tonight first, and only what the
planner leaves of it is filled with the next day's blocks by the second pass.

**Dragging** is `reorder_block` (`edits.ts`): the block takes its new
neighbour's start, and the packing pass does the rest. It is not a pin.

**`rotate`** (the owner, 2026-10-19: no "back to back same things"; "recalculate
every chunk so that everything will be somewhat covered") replaces sessions:

- budget pass 3 shares a day out a sitting at a time, round the quests in
  priority order, and a round serves only quests that don't have its helping
  yet (`rotationSitting`);
- the constructor picks again for every slot: no quest in hand, a cost of
  `COVERAGE_PER_HOUR` for each hour a quest has already had today, and never
  the quest it just placed while anything else passes the deadline checks;
- the packing pass doesn't put a block after one of its own quest while
  another fits, unless it is the block running out of room before its deadline.

**`Task.oneGo`** (a quest's "in one go"): `minSitting` and `idealSessionRange` are
the whole of it, so the budget only grants all of it on one day; the
constructor places all of it in one slot or nothing; reconcile never splits it;
packing never cuts it; a replan during its sitting plans nothing more of it.
**Routines** take a `repeat` rule (`repeat.ts`): weekly on chosen days, every N
weeks, or every N days, by the user's calendar.

Still kept in this mode: the lunch half hour (`mealGap`), the transition after
a long fixed block, deadlines, triage, pins and routines. The three labs run
`defaultConfig()` and so do **not** grade this mode; `fill.test.ts` does,
including a randomised day of replans, finishes and drags.

**Held by hand** (`force.ts`, 2026-12-23). The planner's own passes (taking
turns, steps in order) used to move about a third of drops somewhere else.
`reorder_block` with `hold: true`, which is what the Plan's drag sends, lays
the day out in the new order as before and checks that the block ended up
beside the quest it was dropped next to. If not, it is pinned at the time it
was dropped, unless that would leave a deadline shorter of time than it was;
the answer's `outcome` says which of these happened. Dropped right before a
pinned block with no room ahead of it, the pinned one makes way and stays pinned. `swap_quest` puts another
quest in a block's place, pinned, and gives the displaced one the other's next
place. `undo_edit` puts back the plan as it was before the last of these (kept
in memory, so not after a server restart).

## Tuning

Eight `ScoreWeights` knobs (see `config.ts: DEFAULT_SCORE_WEIGHTS`),
all surfaced in the Settings UI with plain-language labels. Each scoring
term is normalized to [0,1] before weighting, so the knobs are relative
importance ratios — no term can swamp the others. The tuning guide
lives in SCHEDULER_PSEUDOCODE.md.

## Round 2 of the live fix (2026-12-03): the time a member has

- **Late quests** (`late.ts`, called by `generateSchedule` and `replan`): a
  quest whose deadline has passed used to be left out of `plan()` entirely
  (it only takes work still due), so two late quests got no blocks and no
  report. Now each gets a stand-in deadline, the end of the first plan day
  with room for the late work so far (oldest first; a big one spans days),
  and `late: true`, so its reasons say "Late". Work still due tonight keeps
  its chance to be on time: it holds its room in that count, triage gives up
  a late quest before an on-time one of the same tier, and the packing pass
  treats "due after today's end but before the next day opens" as due at
  today's end (`lastChance`).
- **The starter push** (constructor) was cut to 25 minutes even when the
  quest's own smallest sitting is 30 or 45 (any heavy quest of an hour or
  more), and then refused as a sliver: a hard quest on its own was never
  planned on any day. It is now never shorter than that sitting.
- **Days off** (`UserConfig.workDays`, 0 = Sunday … 6 = Saturday; unset =
  every day): `buildDayInfo` skips other days, and so do the routines
  (`placeDailyFillers`, `refreshRoutines`). Deadlines still count.
- **Busy times** (`busy.ts`): entries from the planner settings JSON become
  fixed blocks noted `Calendar: <title>` with ids `busy:<entry>:<date>`, so
  everything that handles calendar events handles them.
- **Fill the rest of today** (`ReplanOptions.fillToday`): today's blocks stay;
  the days after it are planned again so their work can come forward into
  today's free time; rests, one-go quests and the longest session still hold.
  `todaySummary.ts` reports how much of today the plan uses (`canFill`).
