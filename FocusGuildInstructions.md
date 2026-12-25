# Focus Guild — Project Bible

## What This App Is
Focus Guild is a gamified ADHD task manager. Tasks are auto-sorted by a
priority score calculated from deadline proximity, estimated time, mental
load, and personal impact. Completing tasks earns XP, builds streaks, and
unlocks achievements. The entire UX is designed around the ADHD brain:
fast capture, minimal visible lists, and immediate dopamine feedback on
every action.

The "Guild" framing means the user is a member leveling up — not a
patient managing symptoms. Language throughout the app should reflect
that: quests, not tasks. Completing, not curing.

## Why It Exists (the owner's story)
Alex, who builds Focus Guild, has ADHD. To stay on task he needs a list, but
the list grows long and messy: he does one item and forgets the rest. Planning
a full day by hand fixes that, but takes about 30 minutes and is draining
before any work starts. Every usual approach fails in its own way:
- Calendar schedules: things only get done at the last moment.
- Fixed plans: one blip makes the whole day feel ruined.
- No plan: never knowing what to prioritize.

The core idea: starting a task is hardest when it runs on willpower alone. An
exact plan of specific, fresh, not-too-repetitive quests lowers that barrier.
So the planner weighs tediousness, task type, difficulty, urgency, deadlines,
time required and ideal session lengths against the exact hours available,
so that everything finishes, and re-plans in one tap when the day slips.

Pitch line: a to-do list tells you what you owe; Focus Guild tells you what
to do now, and cheers when you do it.

## Who It's For
1. People with ADHD, first.
2. Anyone whose day is a mix of varied tasks, especially important work with
   no set time or duration (studying math: useful, but "when and for how
   long?" means it gets put off until the night before the exam). So the
   average student benefits too.

## Where It Stands and the Plan (Dec 2026)
- Live as a website/PWA. The iPhone app is built and waits on the owner's
  steps for the App Store (see `docs/LOOP_HANDOFF.md`).
- New accounts open on a tour that pitches the app, lets them pick a world and
  leaves them with a real plan (2026-12-24, `docs/FIRST_OPEN_TOUR.md`).
- The owner uses it daily, but no real outside user has yet. Simulation labs
  and simulated testers made it stable; they cannot show whether real people
  keep using it.
- Plan, in order:
  1. Feedback first from students and people with ADHD, through local schools
     and ADHD/neurodivergence support organizations, locally and worldwide.
     Ask for testers and honest feedback, not promotion.
  2. Retention: strengthen what keeps people coming back (gamification and
     more), guided by what testers actually do, above all whether they are
     still using it after a week.
  3. Growth: make it spread online as a genuinely useful tool.
- Near-term needs: a tester sign-up page, settling the UNKNOWN rows of
  `docs/PRIVACY_DATA_MAP.md` before the privacy policy is published (testers
  may be teens), anonymous day-1/day-7 retention tracking, the App Store release.
- Outreach lives in `outreach-and-feedback/` (`outreach-tracker.csv` is a copy
  of the owner's Outreach Tracker sheet). Raw tester feedback and contact
  details go only in its gitignored `private/` folder: nothing that identifies
  a tester is ever committed.
- `CHAT_CONTEXT.md` is the same picture written for Claude chats. When the
  status or plan above changes, update both.

## Priority Score Formula
score = (urgency × 0.40) + (mental_load × 0.25) + (time_pressure × 0.25) + (impact × 0.10)

- urgency       = clamp(10 / days_until_due, 0, 10)
- time_pressure = estimated_hours / available_hours_today × 10
- mental_load   = user-rated 1–10
- impact        = user-rated 1–10

Weights live in server/src/lib/priority.ts. Never change them without
updating this file. The score is recalculated on every session load and
any time a task field is edited.

## Mood Modifier
Daily check-in captures energy (1–5) and available hours. On energy ≤ 2,
the mental_load coefficient increases to 0.40 and urgency drops to 0.30,
surfacing easier wins first. Logic lives in server/src/lib/priority.ts
alongside the base formula.

## Tech Stack
- Frontend:  React 19 + TypeScript + Vite + Tailwind v4 + Framer Motion + Zustand + Lucide icons
- Backend:   Node 22 + Hono + Prisma 7 (Neon adapter) + PostgreSQL (Neon serverless)
- Auth:      Clerk
- AI:        Anthropic Claude API (Quest Decomposer, Ask the Guild) + an MCP connector in mcp/
- Deploy:    Vercel (client) + Railway (server)
- Mobile:    installable PWA (manifest + service worker + share target)

## File Structure
focus-guild/
├── client/
│   └── src/
│       ├── components/     ← reusable UI (TaskCard, Timer, XPToast, etc.)
│       ├── pages/          ← route-level views (Today, Quests, Guild, Stats)
│       ├── store/          ← Zustand stores (tasks, user, session)
│       ├── hooks/          ← custom React hooks
│       └── lib/            ← pure utils, no React (formatters, constants)
├── server/
│   └── src/
│       ├── routes/         ← Hono route handlers
│       ├── lib/            ← business logic (priority.ts, xp.ts, streak.ts)
│       └── db/             ← Prisma client + seed script
│       lib/scheduler/      ← the planner (see its README + SCHEDULER_PSEUDOCODE.md)
│       lib/tracker/, lib/calendar/ ← tracker + CAS, ICS in/out
├── server/scripts/         ← scenario-lab.ts (npm run lab), migration helpers
├── mcp/                    ← Claude Desktop / Code connector
├── FocusGuildInstructions.md ← this file (the Project Bible)
├── PLAN.md                 ← roadmap: what's done, what's open
├── WORKLOG.md              ← day-by-day history with hours
├── DEPLOY.md               ← Railway + Vercel setup and gotchas
├── CLAUDE.md               ← start here: where everything lives
├── CHAT_CONTEXT.md         ← the same picture for Claude chats / the Project
├── outreach-and-feedback/  ← outreach list, tester questions, anonymous feedback (private/ gitignored)
└── .env files              ← never committed

## Database Models (Prisma)
- User              — Clerk ID, level, totalXP, currentStreak, multiplier
- Quest             — title, estimatedMinutes, mentalLoad (1–10), impact (1–10),
                      deadline, status, parentQuestId (for sub-quests), tags
- DailyCheckIn      — userId, date, energyLevel (1–5), availableMinutes
- XPEvent           — userId, questId, amount, reason, createdAt
- Achievement       — slug, title, description, icon, xpReward
- UserAchievement   — userId, achievementId, unlockedAt
- ScheduleBlock, RecurringCompletion — persisted plan + daily completions
- TrackerDomain, TrackerItem, Reflection, ParkingLotEntry, DecisionLogEntry,
  CasInterview      — the tracker + CAS lens
- ActivityEntry (activity_log), PermafileVersion — Chronicle + permafile
- CalendarSource, ExternalEvent — ICS feeds and their busy events
- User also carries schedulerSettings / trackerSettings (JSON overrides),
  trackerCodeHighWater, personalTokenHash (SHA-256 of the fgpat_ token) and
  calendarFeedTokenHash (SHA-256 of the fgcal_ token; reads the plan feed only)

## XP Rules
- Base XP per quest = estimatedMinutes / 5 (rounded)
- Multiplied by: mentalLoad / 5 (so load-10 task = 2× base)
- Multiplied by: time_pressure bonus (capped at 1.5×)
- Multiplied by: current streak multiplier (1.0× → 2.5× over 7 days)
- XP logic lives in server/src/lib/xp.ts
- Two flat extras, added to the same completion so one Undo takes it all back:
  +40 for finishing today's bounty (`lib/bounty.ts`; on a quest over 90 minutes,
  for 25 focused minutes on it), and +10 or +5 for calling
  how long a quest will take and landing on it or close (`lib/timeCall.ts`).
  Neither grows with waiting, and missing either costs nothing.

## Streak Rules
- Completing ≥ 1 quest per day increments streak
- Missing a day sets multiplier to 0.75× (not zero — no shame spirals)
- A paused streak of 3 days or more can be brought back: complete a quest two days running, within 14 days of the pause, and the old days are added to the new ones. Once in 14 days, never bought, and no countdown is shown (`server/src/lib/comeback.ts`). It is kept as a 0 XP event, `streak_repair:<days>`, so an Undo works the streak out right
- A day is the member's own day (their midnight, or the end of their session for hours that run past midnight), never the UTC date: `server/src/lib/memberDay.ts`. The streak is updated when a quest is completed; there is no midnight job
- Logic lives in server/src/lib/streak.ts

## Guild Levels & Titles
1   Foggy Brain         (0 XP)
2   Task Apprentice     (500 XP)
3   Focus Wielder       (1500 XP)
4   Deadline Slayer     (3500 XP)
5   Flow Master         (7000 XP)
6   Guild Champion      (13000 XP)
7   Legendary Quester   (25000 XP)
Each level unlocks a visual theme. Defined in client/src/lib/levels.ts.

## Achievements (initial set)
- early-bird          Complete your top quest before 10am, 3 days running
- brain-drain         Finish a mental-load 9+ quest in one session
- zero-overdue-week   End a week with no overdue quests
- time-whisperer      Estimated time within 15% of actual on 5 quests in a row
- chaos-agent         Use Spin the Wheel 10 times
- rescue-ranger       Clear all Rescue Mode quests in a single session
Defined in server/src/db/seed.ts and seeded on first run. The live catalog is
14 achievements (server/src/lib/achievements.ts adds first-blood, dedicated,
centurion, week-warrior, unbreakable, night-owl, marathon, flow-state).

## AI Integration (Anthropic API)
Two features powered by Claude:
1. Quest Decomposer — user pastes a vague goal, Claude returns JSON array
   of subtasks with suggestedMinutes and suggestedMentalLoad for each.
2. What Next Advisor — given current energy, available time, and top quests,
   Claude returns a single recommended quest slug + one-sentence reason.

As built: the Quest Decomposer is POST /quests/:id/decompose; the "what
next" role became **Ask the Guild** (POST /chronicle/ask), which answers from
the user's permafile + tracker + activity log and returns at most three
tap-to-apply suggestions. The client lib is server/src/lib/ai.ts, model in
`AI_MODEL` (claude-opus-5). Both run on the AI the person connected under Advanced → Your AI, else on the server's ANTHROPIC_API_KEY, else 503 cleanly.
Never hardcode API keys.

## Terminology (use consistently everywhere — UI, code, comments)
- Quest      not Task
- Guild      not App
- Stragglers not Overdue (was "Rescue" until 2026-10-08)
- Streak Paused  not Failed Streak
- Member     not User (in UI copy only; variable names use `user`)
- Complete   not Done / Finish / Mark as done

### The route vocabulary (UI labels, agreed 2026-10-08)
A day is a route and the planner reroutes it. These are **labels only**: URLs, API routes, database names and code identifiers keep the old words (`/feed`, `/rescue`, `GuildFeed.tsx`, `useTrackerStore`), so search the code by the old word and the screen by the new one.

| On screen | In code / URL | What it is |
|---|---|---|
| Route | Feed, `/feed` | Today's plan in order |
| Reroute | replan | Refit the plan, keeping what's pinned or done |
| Plot a new route | generate / reflow | Rebuild the plan from scratch |
| Next stop / Now boarding | up next / active block | The block to do next / the one in progress |
| Rest stop | break | A break between blocks |
| Stragglers | Rescue, `/rescue` | Quests past their deadline |
| Expeditions | Tracker, `/tracker` | Long-horizon items |
| Stash | parking lot | Unsorted captures |
| Rounds | daily / recurring quests, routines | Things done every day |
| Fuel check | check-in, `/checkin` | Today's energy and free time |
| Mileage | Stats, `/stats` | Progress |
| Journal | Chronicle, `/chronicle` | What you wrote by hand: journal entries, and hours on an hour log (was "Logbook" for two days; the owner found it confusing) |
| Records | `/advanced/records` | The app's own activity log, the permafile, Ask the Guild, the AI bundle: the Logbook's old tabs, moved out of the way |
| Steps | sub-quests | The parts of a quest, three tiers deep, opened as a dropdown under its row |
| Hour log | a quest with `estimatedMinutes = 0` | Something with no finish line: time is written down, never planned |
| Dealer's choice | spin the wheel | A random pick |
| Jot | quick add | One-line capture |
| Advanced | `/advanced` | Things set up once and then left alone: Quickstart, Connections, Records. One quiet row at the foot of Settings, not in the navigation |
| Quickstart | `/advanced/quickstart` | The two set-up jobs: connect Google Calendar, and bring quests in as a list |
| Manifest | bulk import and export, `/manifest/*` | Many quests as one plain list, steps indented under their quest |

Today, Quests, Settings and Trophy Room are unchanged. The status column uses station words: On time, Boarding, Departed, Due today, Tomorrow, Open (no deadline), Round, and "3d late" (`client/src/lib/departure.ts`, unit-tested: the word must be true of the data).

## Hard UX Rules (never break)
- Default view shows MAX 5 quests. Full list is one tap away but hidden.
- Quick-add requires only a title. All other fields optional, filled later.
- XP toast appears within 200ms of quest completion. Never delayed.
- Mental load input is an emoji slider (😴→🤯), never a raw number field.
- No punishment language anywhere in the UI — see terminology above.
- Completion animation plays every single time. Never skip it.
- "Not Today" is a first-class button on every quest card, not buried in a menu.

## Code Style
- 2-space indentation, no tabs
- Named exports only (no default exports except page-level components)
- Zod schemas for all API request/response validation
- All DB access through Prisma — no raw SQL
- API success: { success: true, data: {...} }
- API error:   { success: false, error: { code: string, message: string } }
- Component files: PascalCase (QuestCard.tsx)
- Utility files:   kebab-case (priority-engine.ts)
- Zustand stores:  camelCase with `use` prefix (useQuestStore.ts)

## Environment Variables
server/.env  →  DATABASE_URL, CLERK_SECRET_KEY, CLIENT_URL (CORS, comma-separated), ANTHROPIC_API_KEY (optional), AI_KEYS_SECRET (optional, recommended), PORT
client/.env  →  VITE_API_URL, VITE_CLERK_PUBLISHABLE_KEY
*.env.local  →  gitignored overrides for account-free local runs (blank Clerk keys, local API URL)
Never commit .env files. Never log API keys.

## Current Build Phase
[Update this at the end of every session. History lives in WORKLOG.md and git; this section is the current state only.]

**As of 2026-11-13: production is `main`, the branch that was `improve-loop`** (this commit; pushed 2026-11-13 at the owner's word, a fast-forward of `08d40fb`), auto-deployed from `main` (Railway server + Vercel client; `GET /health` names the build that is running). That push took three lines of work live at once: `scheduler-coverage`, everything the scheduler gained since 2026-10-11 (filling the time, the five-minute gap, long breaks, the Time available slider, dragging, the crowded-week fixes, rotation, quests in one go, rounds that repeat weekly or every few days); the launch prep of 2026-11-07/08 (dialogs, labels, the welcome guide, honest empty states, ownership and trophy fixes); and the director-and-coders loop of 2026-11-11 (true deadline labels, the member's day instead of the UTC date, one focus timer with Start on every quest, Undo for a mistaken tick, time added in one tap after hours and the planner bug that exposed, a shorter editor and Settings, duplicates noticed). It had one migration (`20261019000000_one_sitting_and_repeat`, additive). Nothing built is waiting to be deployed. What changed and what is still open are in `PLAN.md`; how the loop was run is in `WORKLOG.md`. Rows of the feature map below that say "on `improve-loop`" are live.

**2026-11-13: the iPhone app, branch `ios-app`** (worktree `.claude/worktrees/ios-app`, on top of today's `main`, pushed, not merged, not deployed). The same client inside a Capacitor 8 shell (`client/ios`), signed in through the website with its own device token, built on GitHub's Mac runners (`.github/workflows/ios.yml`; the first simulator build passed). Everything about it is in `docs/IOS_APP_STORE.md` (the gates, what to try on a phone, the owner's steps) and `docs/IOS_RELEASE.md` (shipping from Windows). The app needs this branch's server and website deployed before it can sign in. In a desktop browser, `?native=1&inset=59,34` shows the app's version of the UI. Build further iOS work on `ios-app`. **Since 2026-11-14 (second loop):** the calendar feed token is merged here; the safe-area layout uses the `edge:` variant (app and home-screen website alike); `npm run build:demo` is a demo build (sample data, signed in, no network) that CI walks through every screen in all seven looks on the iPhone simulator (`client/ios/ci/walk-screens.sh`, pictures on branch `ci-shots`); `.github/workflows/ios-signin.yml` drives one real sign-in there with Maestro (evidence on `ci-signin`); `ci/throwaway` is the throwaway-database kit; the Universal Link sign-in is built and off (`docs/UNIVERSAL_LINKS.md`). **A new loop starts from `docs/LOOP_HANDOFF.md` and `docs/LOOP_GRAPH.md`.** **A new loop starts from `docs/LOOP_HANDOFF.md`**: where things are, what waits on the owner, the next goals in order, and the prompt to paste.

### Live
- Client: https://focus-guild-ten.vercel.app · Server: https://focus-guild-production.up.railway.app (`/health`)
- GitHub: PaperclipMaximalist/focus-guild (public: its Actions runs can be read without signing in). Working branch `presets-and-chronicle` is level with `main`, apart from this docs update.
- Real Clerk auth in production (still on Clerk's *development* keys: the sign-in shows "Development mode").
- DB: Neon Postgres. **Local dev uses the same database as production** (no dev branch yet), so local testing writes real rows.

### What exists (feature map → where it lives)
| Area | What | Where |
|---|---|---|
| Quests | CRUD, quick-add grammar (`2h by fri #tag !high`), Not Today (held to tomorrow, revived at the user's midnight), Rescue for overdue, bulk text import (`/quests/import`) **Since 2026-11-11 (on `improve-loop`):** every completion goes through one hook, `client/src/lib/useCompleteQuest.ts` (XP, streak, trophies, level-up, and an **Undo** on the XP toast: `POST /quests/:id/uncomplete` and `/uncomplete-daily`, within ten minutes, reversing the receipt the completion left in its activity-log entry: `server/src/lib/undoCompletion.ts`). `POST /quests/:id/complete` refuses a round. A deadline label counts calendar days (`formatDeadline`); a date picked in the editor is 23:59 of that day and is written as a day, not a moment. The editor opens on title, deadline, how long and priority, with the rest under "More options". The jot box and the importer notice a title that is already on the list (`client/src/lib/duplicates.ts`). | `routes/quests.ts`, `lib/deferral.ts`, `client/src/lib/quickAdd.ts`, `pages/{Today,Quests,QuestImport,Rescue}.tsx` |
| Steps (sub-quests) | Three tiers (`MAX_QUEST_DEPTH`: main quest, step, sub-step), enforced by the route. A parent's count and minutes are its whole subtree; the planner schedules leaves only; completing a parent closes its open steps and bills only unclaimed minutes; deleting one takes its subtree. "Steps" on a quest's row is a dropdown that opens them in place; the editor's "Part of" menu files a quest under another | `lib/questTree.ts`, `GET /quests/:id/subquests` (a tree), `GET /quests/parents`, `components/SubQuestList.tsx`, `QuestCard.tsx`, `QuestModal.tsx` |
| Hour logs | A quest with no estimate (`estimatedMinutes = 0`, no migration): never planned, prioritised or late. Time is written by hand (`1.5`, `1:30`, `90m`, `45`), for today or an earlier day, with an optional note; it earns XP as it is written. Entries are activity-log rows (`quest.hours`); the total is `actualMinutes`, shared with the focus timer | `lib/hourLog.ts`, `GET /quests/hours`, `GET/POST /quests/:id/hours`, `DELETE /quests/:id/hours/:entryId`, `components/HourLogs.tsx` (on the Quests page), `client/src/lib/hours.ts` |
| First-open tour | A brand-new member (no quests, routines, finished quests or XP) gets it over Today, nine short screens: four sourced numbers on where time goes, what that costs them on their own slider, a pile turning into a day, a pick of the seven worlds by mood, then the real thing: their own quests, energy check, plan and one two-minute quest for their first XP. The research behind it, the sources and the lines it does not cross: `docs/FIRST_OPEN_TOUR.md`. Skippable until the last screen, picks up after a reload, and is under Settings ("Take the tour again") and Ctrl+K. Remembered per member on the device (`fg:tour:<id>`), no migration. Someone who skips it still gets the welcome guide on Today | `client/src/tour/` |
| XP & ranks | XP, streaks, 7 ranks, 14 achievements, Trophy Room, rank theming, SFX/haptics, duck mascot, Lucide icons, "devcave" theme | `lib/{xp,streak,achievements,evalAndUnlock}.ts`, `pages/Trophies.tsx`, `components/mascot` |
| Journey, bounty board, time calls | **The journey** (`/journey`, and a panel on Today): every XP a quest earns moves a train 1 km. Each station gives a postcard with a picture, a piece of one story, and the member's own quests that covered the stretch; the next station's picture is in fog that lifts on the way. Sixteen stations are written (2,010 km), then uncharted halts every 200 km. Trophy XP does not move the train; the journey starts at 0 km for every member, old or new, the first time it is loaded. **Bounty board**: up to three quests that keep being put off (Not today, a moved deadline, late, or untouched for days), a step instead of its whole quest; pick one, finish it that day for +40. One longer than 90 minutes is offered as a sitting: 25 focused minutes on it claim the bounty, finished or not, and keep the streak, as time on an hour log does (`claimSitting`, paid by `POST /quests/:id/focus`). **Time calls**: in a timer's first three minutes, tap how long it will really take; after five calls the Journey page says the member's habit. No tables: `journey.started` and `bounty.taken` and `bounty.sitting` are activity-log entries, and calls sit in the completion's entry. Pictures are SVG written in code; the courier's name is one constant, `COURIER` in `client/src/journey/stations.ts`. | `routes/journey.ts`, `lib/{journey,journeyStore,bounty,timeCall}.ts`, `client/src/journey/`, `pages/Journey.tsx`, `store/useJourneyStore.ts` |
| Getting going again | Four things from the research of 2026-12-24 (`docs/MOTIVATION_RESEARCH.md`: what was found, how strong it is, what was left out). **"Can't get started?"** (a quest's sheet, and the door on a taken bounty): say what is in the way, get two small ways in, and the timer starts on that deal; the way that has got this member going before comes first, with its count. Stopping when the deal is up is the plan, not an overrun. **Note for next time**: stopping a session of five minutes or more asks for one line on where to pick up; it shows wherever the quest is started again and is used up once more time is logged. Three skips in a row and it is no longer asked for. **Welcome back**: after three days away, one small quest and one tap that spreads the late ones over the next week (with Undo). **Streak repair**: see the streak rules. **The weekly letter**: from Sunday at five, what the week held, the quest that had waited longest, and up to three patterns, each with the count it rests on; only gains are compared. It makes a picture to share with numbers only, never a quest's name. No tables: `quest.stuck`, `quest.pick_up` and `streak.repaired` are activity-log entries. | `routes/coach.ts`, `lib/{coachStore,stuck,comeback,weekLetter}.ts`, `client/src/coach/`, `store/useCoachStore.ts` |
| Guild Feed | Timeline with live countdown, drag/pin/delete, "why now" reason per block, plan insights (overdue, routines crowding, backlog pace, working-hours suggestion, estimate calibration), energy sparkline | `pages/GuildFeed.tsx`, `components/PlanInsights.tsx`, `routes/schedule.ts` |
| Scheduler | budget → construct → reconcile → reflow; triage when deadlines can't all fit, real sittings, breaks, peak hours and a best-energy window for heavy work, chronotypes, pacing, deadline preemption, calendar + routine fixed blocks (a routine with no hour keeps one time of day and steps aside for a short deadline), a meal gap at midday, self-correcting estimates | `server/src/lib/scheduler/` (see its README + SCHEDULER_PSEUDOCODE.md), `scripts/scenario-lab.ts`, `scripts/population-lab.ts`, `scripts/fuzz-lab.ts` |
| Focus timer | Persists across refresh; logs focused minutes (pauses excluded) on Done / "Stop for now, keep progress" → `actualMinutes` **Since 2026-11-11:** one timer screen for the whole app (`components/FocusTimerHost.tsx`, mounted in the shell; the store's `open` says whether it shows), a chip on every page while a session runs (`components/TimerChip.tsx`: sidebar, or under the phone's top bar), and Start on every quest's sheet. A session remembers whether its quest is a round. After it completes a quest it fires `fg:timer-completed`; an Undo fires `fg:quest-uncompleted`; the Route re-plans on both. | `components/FocusTimer.tsx`, `POST /quests/:id/focus` |
| Tracker + CAS | Long-horizon items with codes, 5 statuses (editable labels), active cap, domains, parking lot, decision log, CAS lens (7×3 matrix, strands, interviews), presets + preset packs (IB Guild / Bad-week minimal / Projects & work), add templates, markdown export/import, "Schedule as quest" | `routes/tracker.ts`, `lib/tracker/*`, `pages/Tracker*.tsx`, `client/src/lib/trackerPacks.ts` |
| Journal | `/chronicle`: a notebook. Today's page to write on (kept on the device as you type), earlier days below in your own words, hours written on an hour log, reword or remove an entry (Undo, no confirm box). Nothing the app wrote itself | `GET/POST /chronicle/journal`, `PATCH/DELETE /chronicle/journal/:id`, `lib/chronicle.ts` (`toJournalItem`), `pages/Chronicle.tsx` |
| Records | `/advanced/records`: the activity log (written as a side effect of real actions), versioned permafile, AI context bundle, Ask the Guild (Claude, tap-to-apply suggestions). Reached from the foot of the Journal, the command palette and the Advanced hub; old `/chronicle?tab=…` links are sent on | `routes/chronicle.ts`, `lib/{activity,chronicle}.ts`, `pages/Records.tsx` |
| Connections | ICS calendar import (Google / Outlook-Teams / iCloud) the planner routes around; personal access token (`fgpat_…`) for the inbox, REST API and MCP; `POST /inbox` → Parking Lot; plan published as `/calendar/<token>.ics`, where the token is the feed's own (`fgcal_…`): it reads the plan and nothing else, is refused as a bearer token, and is made and replaced apart from the personal one (links that held a personal token stopped on the day that shipped; `OldFeedLinkNotice` tells a member whose calendar still asks with one) | `routes/{integrations,inbox,calendarFeed}.ts`, `lib/calendar/*`, `lib/tokens.ts`, `pages/Connections.tsx`, `lib/planFeed.ts`, `components/OldFeedLinkNotice.tsx` |
| Quickstart and the manifest | `/advanced/quickstart`, reached from `/advanced` (a hub linked from the foot of Settings; the Connections card that sat at the top of Settings is a row there now). **Google Calendar**: the same ICS reader as Connections, with the three steps spelled out, a button that opens Google's settings, and the pasted link checked as it is typed (`lib/googleCalendar.ts` tells the secret address from the page address, the embed link, the public address and the calendar ID, the mistakes people make). No Google sign-in: see `PLAN.md` for why. The other direction is the plan feed, with a link that opens Google's own "add this calendar" page. **Manifest** (`docs/QUEST_MANIFEST.md` is the specification): many quests as text, one per line in the quick-add grammar, steps by indent (three tiers), `track:hours` for an hour log, `logged:` for time already spent, `"quoted titles"`, `//` comments; when the text has a code block or the header line, only that part is read, so an AI's reply can be pasted whole. The grammar itself grew: exact dates and times (`by 2026-10-15 21:00`) and every editor setting as `key:value`; a value that cannot be read is dropped with a note, never guessed. The importer (`/quests/import`) previews every line as the quest it would become; `POST /manifest/import` takes the same tree as JSON (`dryRun` to check only) and writes it in one transaction; `GET /manifest/export` gives every unfinished quest back, and the client writes it as text that parses to the same tree. "Copy the guide" is the whole format on one page, dated, to hand to an AI. | `routes/manifest.ts`, `lib/questImport.ts`, `client/src/lib/{manifest,quickAdd,googleCalendar}.ts`, `pages/{Advanced,Quickstart,QuestImport}.tsx` |
| Your AI | `/advanced/ai`: a person plugs in an AI they have an account with, by API key. Eight providers: Claude through Anthropic's SDK; ChatGPT, Gemini, Grok, Mistral, DeepSeek, OpenRouter and "another provider" (any address) through the one chat-completions API they all answer (`lib/aiProviders.ts`: two adapters, no provider special-cased beyond its address). Connecting asks the provider what the key can use, which is the check that the key works; nothing is stored if it fails. A default model is picked from that list by pattern, never hard-coded, and can be changed to anything listed or typed. The key is sealed with AES-256-GCM (`lib/secretBox.ts`) under `AI_KEYS_SECRET`, or `CLERK_SECRET_KEY` when that is not set, and is never sent back: a connection is shown by its last four characters. One connection is "in use"; **Break down, Ask the Guild and the new list writer all call `completeFor` in `lib/ai.ts`**, which uses it, falls back to the server's `ANTHROPIC_API_KEY`, and otherwise answers 503 `AI_NOT_CONFIGURED`. The list writer is on the importer: notes go to the AI with `manifestGuide()` as the system prompt, and what comes back lands in the box for the usual line-by-line preview. | `routes/ai.ts`, `lib/{ai,aiProviders,secretBox}.ts`, table `ai_connections`, `pages/{AiConnections,QuestImport}.tsx` |
| PWA | Installable, offline shell, shortcuts, Android share target → Parking Lot (`/share`) | `client/public/{manifest.webmanifest,sw.js}`, `client/scripts/generate-icons.mjs` |
| MCP | Claude Desktop / Code connector: 6 reads + additive writes | `mcp/` (see its README) |
| Settings | Scheduler weights, working hours (half hours allowed), "sharpest time of day" (chronotype), experience toggles, and at the foot a link to Advanced (`/advanced`: Quickstart, Connections, Records) **Since 2026-11-11:** the eight scheduler weights are folded under "Fine-tune the planner" (closed, with "All at their defaults" or "N changed"); hours are shown in the member's own clock. | `pages/Settings.tsx`, `routes/settings.ts` |

Client routes: `/ /feed /rescue /checkin /quests /quests/import /stats /settings /trophies /journey /tracker /tracker/presets /tracker/markdown /chronicle /advanced/records /connections /share`.
Server routes: `/users /quests /checkin /schedule /settings /tracker /chronicle /integrations /journey` (Clerk or `fgpat_` token), plus token-in-URL `/inbox` (the `fgpat_` token) and `/calendar/<token>.ics` (the `fgcal_` feed token only). The app is assembled in `server/src/app.ts`; `index.ts` only reads the env files and listens. The request log is `lib/requestLog.ts`, not Hono's logger: it prints `[redacted]` for whatever follows `/calendar/` and for any `token` query value, so a new route that takes a secret in its address must be added there.

### UI rules (the shell and `client/src/index.css`)
Rewritten 2026-10-06 after the owner said the app "still screams vibe coded". What made it read that way, and the rule that replaced each:
- **Every item was its own bordered box.** A list is rows in one surface parted by hairlines: `<div className="panel rows">`. `--color-border` is a hairline; `--color-border-strong` is for things you type into.
- **The first screen was a dashboard.** Today opens with the next action, then a short list (top 7). Numbers sit beside or below, never first.
- **Six colours on one card.** Amber means "act here". Other colours only carry status (priority ring on the tick circle, a close deadline), with an icon or label.
- **Chips and buttons on every row.** One tick circle, a title, one quiet line of facts. Edit and Delete live in the detail sheet (and appear on hover for a mouse). Bulk select is a mode, not a checkbox per row.
- **No identity.** The look is **Departures**: the day as a station board on a wet night (chosen by the owner on 2026-10-08 from four mockups; dark only, no light mode). On 2026-10-08 the owner asked for it to be "a bit more futuristic, more techy and escape from reality ish, but subtle in the UI", so the future lives in details: a violet-blue night, cold white text, squared letterforms, one cut corner on the sign and the primary button, and nothing that glows. Night ground, board-white text, one signal yellow for "act here". Three faces with one job each: Saira Condensed for signage (headings, labels, buttons and every number that lines up, `.tnum`), B612 Mono for the status column only (`.status`), Atkinson Hyperlegible for anything read; quest titles are never set in capitals. A board is a yellow sign (`components/BoardSign.tsx`, with a clock whose digits flip when the minute changes) over rows of time, quest and status. Corners are nearly square. The header comment of `index.css` is the source of truth.
- **Lines** (`client/src/lines/`, added 2026-10-09, rebuilt 2026-10-10): the app can run on more than one journey. Layout, words, features and type are identical on all of them; everything else about how the app looks belongs to the line. What they share comes from the owner's reference stills (the "Infinite Journeys" montage): a seat by a window in a small lived-in cabin, a table in front, somewhere else going by outside. Lines are found by folder (`lines/current.ts`), chosen in Settings → Experience (saved on the device as `fg:line`; `?line=<id>` picks one for a visit), and loaded only when chosen. The five: **Night** (`night`, the default: a waiting room on a rainy maglev platform), **Ring** (`orbital`: a compartment in space with a crystal), **Abyssal** (`deep`: a submersible's bridge), **Timber** (`sleeper`: a log-cabin sleeper at dusk), **Salvage** (`dispatch`: a copper dispatch cockpit). Each is built around one still, named in its brief.
- **The first set failed, and why** (owner, 2026-10-10: "it's just a different colorway each time", "I wouldn't be able to tell the theme", "bring the app's vibes to life"): it kept everything dim and put a line's whole character in one small quiet window. The test now is: **a line must be recognisable from any page with the window covered.** A line therefore supplies five things: colours (`tokens.css`); borders made of its cabin's material, such as stitching, pegs, rivets, bolts (`frame.css`); the cabin corner on Today, with a dark wall for the words, a vivid view outside and a table of the cabin's own objects (`scene.ts`); one signature object in the sidebar on every page that follows the day (`charm.ts`); and texture with a few slow specks behind the whole app (`backdrop.ts`). All drawn flat, like a printed comic: stepped colour and stipple, no fades, blur or glow.
- **Ornaments** (`lines/<id>/ornaments.ts`, added 2026-10-10 after the owner said: "I don't need a picture header exactly but I need small elements to be incorporated around the UI … the borders, symbols, small pictures that are unique, maybe borders that aren't a single line and have more style"): each line paints a kit of ten small pieces, and the app wears them on every page without any page knowing. Three nine-slice frames (every panel and hand-built box, the one loud card, the sign), two repeating trims (the sidebar's edge, the phone's two bars), and five small pictures (a badge beside the app's name and in the picker, a mark before every section label, a rule under every page title, a tailpiece at the foot of every page, a picture for empty states). `lines/dress.ts` paints each once to a data URL and sets it as a CSS variable; `data-ornate` on `<html>` lists what the line has; the last block of `index.css` places them. The kits and how to paint one are in `design/lines/ORNAMENTS.md`. To put a line's picture somewhere new, add a class and a rule to that block; do not add per-line CSS.
- **Materials and movement** (2026-10-10/11, after the owner said of the kits: "they all still look kinda the same. I don't want a random image to fill space I want texture and pattern … small animations as well"): the surfaces themselves were the problem, flat near-black boxes in five tints. A line now also supplies `texture.ts` (three seamless tiles: `panel` for every surface-coloured box, `wall` for the sidebar and the phone's bars, `accent` as a pattern over the sign and the Start button) and `wall.ts` (a clear canvas over the whole sidebar for what is alive on it: lights, steam, rain). Any ornament may have `frames` and `seconds` and is then stepped through by CSS (`data-moving` on `<html>`, empty when Scenery is off). The sidebar object (`charm.ts`) and the page tailpiece are gone; `edges.crown` runs along the top of the loud card. Colours have a real hue now: a surface is as dark as cream text needs and no darker. The guide is `design/lines/TEXTURE.md`; the test is whether two lines can be told apart as 300 px thumbnails. **Only the Timber Line is finished to this standard.** Ring and Salvage have their surface tiles (Salvage also its sidebar); Abyssal and Night have none yet and fail `line:check` on the missing pieces.
- **The guild themes, and the painted finish** (2026-10-11, after the owner said of everything so far: "right now it's a pixely video game style … identify one space themed and one fantasy themed UI and really look into the picture … make it have a guild ish design with sci fi/fantasy elements"): two new lines, each from one still, added beside the five (none removed). **Spire Guild** (`lines/spire`, still 21, the cathedral city in green mist): black iron and gold, Cinzel capitals cut from gold, a damask sidebar, the guild's banner with its sun sigil hanging in the sidebar, pennants along the main card, a rope down the sidebar's edge, a shield for a badge, the spire city behind the app. **Star Guild** (`lines/star`, still 4, the orbital lounge): moulded indigo plates with stepped seams and vent holes, Oxanium type, capsule buttons with a rose-to-peach sheen, a glowing light channel, a mission patch for a badge, rank chevrons for marks, the guild flag flying in the sidebar, a nebula behind the app. What makes them not pixel art is `finish: 'painted'` in a line's `index.ts`: such a line may use canvas gradients and glow, blurred shadows and `filter` in `frame.css`, its own `--font-display` and `--font-mono` in `tokens.css`, and may share a painter between its own files. `line:check` allows exactly that for painted lines and nothing more. The two faces are loaded from the same Google Fonts link in `client/index.html` as the others. `frame.css` may now also style `.page-title`, `.section-label`, `.btn-strong`, `.btn-quiet` and `.status`.
- **What the canvases mean** (`lines/engine.ts` runs all three; a line only draws): the same on every line. In the window, the visitor (a train, a shuttle, a whale, a halt, a skiff) comes in and waits while a block is boarding, leaves when a quest is completed (the store fires `fg:departed`), and one goes by a minute or two apart otherwise; the scene's one signal is green with no stragglers and amber with some; one small object appears per quest finished today. Every frame also carries `progress` (how much of today's planned work is behind you), which the charms use. Everything stops when off screen or hidden, holds still under reduced motion, and has one switch in Settings → Experience ("Scenery", `lib/scene.ts`). The backdrop only moves on a wide screen with a mouse.
- **Making or changing a line**: `design/lines/CONTRACT.md` is the rulebook, `design/lines/PIPELINE.md` is how lines get made (a director writes briefs and reviews screenshots; cheaper coder agents each build one line, two at a time), and three tools keep it honest: `npm run line:check <id>` (contrast, dark-only, accent kept clear of the status hues, frame scoped to its hooks, canvases flat and on the engine's clock), `npm run line:shoot <id>` (photographs the real app in every scene state, with close-ups at twice the size, desktop, wide and phone, against `design/lines/fixtures/api.json` and a fixed clock; it never calls the API), and `npm run line:shoot <id> live` (lets it run and reports thrown errors and frame rate, because the posed stills never execute the moving code). Accents avoid red, green and amber on every line, because those are late, on time and attention.
- **A phone layout stretched across a monitor.** `components/BottomNav.tsx` renders a five-tab bar under `lg` and a sidebar (with Rescue, Trophies, Chronicle, Settings, the rank and New quest) from `lg` up. `components/Header.tsx` is the phone's top bar, rendered once in `App.tsx`; pages do not render their own.
- **Things floating over content.** The duck sits in the top bar's left slot (phone) or the foot of the sidebar; its line appears beside it.
- Still true from before: Lucide icons and no emoji (arrows and ticks typed as text count as emoji: use an icon), no gradients or glows, `rounded-full` only for real circles, dark ink on amber fills (never white), modals as bottom sheets on a phone, usable one-handed at 375 px.
- **Dialogs and sheets** call `useDialog(open, onClose)` (`client/src/lib/useDialog.ts`) and put its ref, `role="dialog"`, `aria-modal`, `tabIndex={-1}` and a name on their own box: focus goes in, Tab stays in, Esc closes the top one, focus goes back to the opener. Pages live in `<main id="main">`; a skip link and focus-on-navigation are in `Shell` (`App.tsx`). New members see `components/WelcomeGuide.tsx` on Today until their first XP. `docs/NEW_MEMBER_TESTS.md` is the walk-through to rerun before a release.
- **Focus rings** come from one unlayered `:focus-visible` rule in `index.css`, which outranks Tailwind's utilities layer, so `focus-visible:outline-*` classes do nothing. Inside a box that clips (`overflow-hidden`), add the `focus-inset` class so the ring is drawn inside. A clickable row never wraps another control: put a full-row layer (`absolute inset-0`, `role="button"`, named with the row's sentence) beside the row's buttons instead.
- **Learned 2026-11-11.** The heading rule (`h1, h2, h3` in `index.css`) is unlayered like the focus rule, so utilities cannot undo its capitals or display face: a quest's title inside a heading takes inline styles (see `QuestDetail.tsx`). Text buttons (`.btn-primary`, `.btn-strong`, `.btn-quiet`) are drawn 32 to 40px tall and, on a touch screen, tapped as 44px or more through an invisible `::after`, like `.icon-btn`; do not shrink a button below that by hand. A button repeated down a list is named with its row ("Edit Math problem set 7", "About Energy match"). Complete a quest only through `useCompleteQuest`; start a timer only through `useTimerStore.start`. After hours an empty day offers time in one tap (`components/AddTimeNow.tsx`) before it explains working hours.
- Shared classes, all in `@layer components` so a utility on the same element wins: `.page` (`.page-wide`), `.page-title`, `.section-label`, `.panel`, `.rows`, `.icon-btn`, `.btn-primary`, `.btn-quiet`, `.form-input`, `.tnum`. Use them before inventing a new card.
- The earlier mocked-up looks (Guildhall, Margins, Daybook: https://claude.ai/artifact/MXtsarUz5jmfTAhNQNBo6B) were not built. Margins and Daybook are light and the owner wants dark only. A new look is now a new line, not a new theme system.
- Not yet brought to the new style: Chronicle, Connections, Tracker presets and markdown, quest detail sheet, focus timer, spin wheel, plan insights and the "won't finish" banner (they inherit the tokens but still draw their own boxes).

### Craft checklist (researched 2026-10-08; check any new screen or theme against it)
Sources: Vercel's Web Interface Guidelines (vercel.com/design/guidelines), Rauno Freiberg's interface guidelines (interfaces.rauno.me), Benji Taylor's "Family Values" (benji.org/family-values), *Refactoring UI*, Emil Kowalski on animation, and several write-ups of what makes an interface read as generated.

What makes an interface read as generated is **nobody having decided**: the most common font, palette, radius and card on every block, the same treatment for every section, colour and status marks that mean nothing, and behaviour left at the browser's defaults. A theme is not the fix on its own; these are.
- **Decide once, use everywhere.** One type scale (11, 12, 13, 14, 15, 17 px and the heading sizes; nothing under 11), one spacing rhythm, one easing curve (`--ease`), radii that nest (a child's radius is never larger than its parent's).
- **Emphasis is a budget.** One accent-filled button per view, and it is the thing to do now (Start). Adding a quest is strong but neutral (`.btn-strong`). If everything is emphasised nothing is. Every colour and every dot maps to a real state, with a label.
- **Group with space and type before boxes.** A card is for something you can act on by itself. No cards inside cards, no coloured side bars on rounded cards.
- **Every action answers at once.** Update the screen first and let the server catch up; on failure, put it back and say so. The tick fills the moment it is tapped.
- **Never ask "Are you sure?" in a browser box.** If it can be undone, do it and offer Undo (`removeWithUndo` in `store/useQuestStore.ts`). If it cannot, arm-then-fire: the first tap changes the label, the second runs it (`lib/useArmed.ts`).
- **Design every state**, not only the full one: loading is a skeleton in the shape of what is coming (`.skeleton`), empty invites the first item, errors say what happened and what to do in plain words, and nothing is a dead end.
- **Motion explains, briefly.** Under 200 ms for anything tapped, ease-out, only `transform`/`opacity`/`scale`, never `transition: all`, nothing arrives from a dot (start near 0.95). What is done dozens of times a day gets almost no animation; what is rare (level up, a streak, a trophy) gets the celebration.
- **Touch is not a small mouse.** 44 px targets whatever the icon size (`.icon-btn` and `.quest-check` grow an invisible hit area on touch), hover styles only where there is hover, fields at 16 px so iOS does not zoom, no autofocus that pops the keyboard, no grey tap flash.
- **Small things that show care:** numbers that line up (`.tnum`), a real ellipsis (…) and real apostrophes, the tab title naming the page, the browser chrome matching the page colour, long titles that wrap or truncate instead of breaking a row, focus rings you can see.
- **Words:** sentence case, no exclamation marks, no "please" or "successfully", buttons that say what they do, as few different nouns as possible. A clever name is only clever if it needs no explaining.
- **For ADHD in particular** (practitioner guidance; the research base is thin): always show the single next step, make time visible, keep the screen calm, and never punish: overdue is information, not an alarm.

### How to run, test, ship
- Local: two terminals. `cd server && npm run dev` (port 3000), `cd client && npm run dev` (open **http://127.0.0.1:5173**, not localhost). No Clerk needed: `server/.env.local` and `client/.env.local` switch to dev auth (`dev-member-001`).
- Local, without the production database: `docs/NEW_MEMBER_TESTS.md` → "Running against a throwaway database" (PGlite in memory, the server started with a preload that hands it a Prisma client). It takes one connection at a time, so stop the API before running a script against it; the server has no watch mode there, so restart it (by the PID listening on its port, never by name) after a server edit. This is how every change of 2026-11-07, 11-08 and 11-11 was checked.
- Tests: `cd server && npm test` (558 on `improve-loop`) · `cd client && npm test` (137) · for the scheduler, from `server/`: **`npm run lab`** (hand-written weeks, 3 findings is the baseline), **`npm run lab:pop -- --week --history`** (simulated people living a week, graded against the best possible) and **`npm run lab:fuzz`** (adversarial inputs and edit/replan sequences). Run all three before and after any scheduler change.
- Ship: merge to `main` and push; Railway runs `prisma migrate deploy` on boot. Migrations must be **idempotent** (a failing one takes the server down). The Prisma schema engine can't reach Neon from this Windows machine; the Neon HTTP driver works for reads.
- AI features (Break down, Ask the Guild, the list writer on the importer) run on the AI a person connects under Advanced → Your AI with their own key; a server `ANTHROPIC_API_KEY` is the fallback (model: `AI_MODEL` in `server/src/lib/ai.ts`, `claude-opus-5`); with neither they return 503 `AI_NOT_CONFIGURED`. Stored keys are sealed under `AI_KEYS_SECRET` (falls back to `CLERK_SECRET_KEY`): if that secret changes, saved keys can no longer be read and are pasted again. **None of the eight providers has been called with a real key from this codebase yet** (there was none to test with); the adapters are tested against recorded shapes of each API.

### Gotchas worth knowing
- `PUT /settings` **replaces** the whole override set: merge before saving (PlanInsights does).
- The server's "today" is the member's day. The web client adds `?tz=<getTimezoneOffset()>` to every request (`request()` in `client/src/lib/api.ts`); routes read it with `tzOf(c)` / `memberDay(...)` from `server/src/lib/memberDay.ts`. Never write `setUTCHours(0, 0, 0, 0)` for "today" in a route. It is a query value and not a header on purpose: a new header has to be allowed by the server's CORS list first, and a client deployed a minute before its server would have every request refused.
- Rows keyed by day (`recurring_completions`, `daily_check_ins`) written before 2026-11-11 are keyed by the UTC date: "done today" is decided by when a row was written, not by its key.
- `GET /quests` lists ACTIVE only; RESCUE quests (overdue) show on Rescue.
- The in-app browser can't register service workers; test the PWA on a real phone.
- The dev account has every recurring quest duplicated (test data), which is why its routines take ~7 h/day.
- Python heredocs turn `\b` into a backspace in regexes; use the Edit tool or `chr(92)` for regex edits.
- More in the Claude Code memory file for this project and in `DEPLOY.md`.

### Open work
See `PLAN.md` → "Still open": the no-change replan (fixed on a branch, waiting on a decision about breaks), what is left of routines and the meal gap (a Settings switch), learning the energy curve, plus ops (Neon password rotation, Neon dev branch, Clerk production keys, `ANTHROPIC_API_KEY`). Deploy check: `GET /health` returns the commit that is running.

## Live Daily Schedule Engine ("The Guild Feed")

The crown feature of Focus Guild. A real-time, auto-updating feed that
tells the member exactly what to work on right now and for how long —
like a smart coach planning their day minute by minute. Not a static
schedule; it rebuilds itself dynamically as tasks are completed, skipped,
or time shifts.

### What It Is
A vertical timeline view that shows the optimized work order for today,
broken into blocks. Each block shows: quest name, recommended duration,
a short reason why now ("deadline in 2 days + your energy is high"),
and a start/end time. The feed updates live — complete a block early
and the rest of the day reshuffles instantly.

### The Scheduling Algorithm
> **Original vision, kept for intent.** The implementation has moved on: the
> single-pass scorer below became budget → construct → reflow, calendars come
> in as ICS links rather than OAuth, and there is no WebSocket (the client
> refetches). The source of truth is `server/src/lib/scheduler/README.md` and
> `SCHEDULER_PSEUDOCODE.md`; `npm run lab` checks plans against the promises in
> "What Makes It Novel" below.

Lives in server/src/lib/scheduler/ — pure, deterministic module (no DB,
no I/O). See server/src/lib/scheduler/README.md for the full formula
reference and weight-tuning guide.

Public API (server/src/lib/scheduler/index.ts):
- generateSchedule(tasks, fixedBlocks, config, now) → { schedule, feasibilityReport }
- replan(currentSchedule, tasks, config, now, options?) → { schedule, feasibilityReport }
- applyEdit(schedule, edit) → schedule  (pure)
- scoreTask(task, context, config, now) → { total, breakdown }  (pure)
- explainBlock(blockId, schedule) → string
- suggestPreferredHour(history) → soft-learning suggestions (off by default)

Task model (decoupled from Prisma — Quest→Task adapter is built separately):
  remainingMin, totalMin, deadline, tediousness (0..1), cognitiveLoad (0..1),
  importance (0..1), setupCost (0..1), minChunkMin, maxChunkMin, category,
  preferredHour, dependencies, createdAt, lastWorkedAt, status.

Block model: { id, start, end, type: "work"|"break"|"fixed"|"buffer",
taskId, locked, note }. `locked=true` blocks are never moved by the planner.

Scoring (each sub-score normalized 0..1 before weighting):
  Score = w_urgency·U_eff + w_staleness·S + w_time_fit·T + w_energy_fit·E
        + w_chunk_fit·C − w_adjacency·A − w_switch·X − w_fragmentation·F
  U_eff = importance-modulated quadratic urgency
  S     = log-scaled staleness saturating at ~30d
  T     = gaussian time-of-day fit around preferredHour
  E     = energy-curve fit vs cognitiveLoad
  C     = chunk fit with setupCost bonus (hard exclude if block < minChunk)
  A     = windowed tediousness adjacency penalty (last 3 work blocks)
  X     = category switch penalty
  F     = fragmentation penalty (targets 2 chunks/day)
Default weights: urgency=3.0, staleness=0.4, timeFit=0.8, energyFit=1.0,
chunkFit=1.0, adjacency=1.5, switch=0.5, fragmentation=0.4.

Algorithm phases:
1. Skeleton — working-hour slots, insert fixed + locked blocks, insert
   breaks per breakPolicy.
2. Fill — chronologically pick argmax(Score) for each empty work slot,
   placing chunk = min(maxChunk, remaining, blockDuration). Deterministic
   tie-break: earliest deadline → highest importance → lex taskId.
3. Local swap — up to 10 passes of adjacent non-locked work-block swaps
   if total adjacency+switch penalty drops and constraints hold.
4. Feasibility report — any task whose scheduled minutes < remaining
   before its deadline is surfaced with a shortfall and suggestions.

Replan guarantees:
- Past blocks (end ≤ now) are never altered.
- Locked blocks stay at their exact start/end.
- Idempotent — replanning unchanged input yields the same schedule.

How Quests become Tasks (adapter, separate layer):
- The scheduler module knows nothing about Prisma. A thin adapter maps
  Quest → Task using estimatedMinutes → remainingMin (with mentalLoad/10
  → cognitiveLoad, impact/10 → importance, etc.). User-tunable Task fields
  not present on Quest get defaults.
- Daily recurring "filler" quests are pre-placed as fixed blocks by a
  separate (not-yet-built) recurring module before the scheduler runs.

Prisma ScheduleBlock persistence shape (unchanged from current schema):
{
  questId, startTime, endTime, durationMins, reason,
  blockType: "focus" | "buffer" | "deadline-anchor" | "calendar",
  isFlexible
}
This is the on-disk shape; the in-memory algorithm uses the richer
Block type above. Mapping happens at the route layer.

### Fill the time, five minutes apart, a break every two hours (owner's rules, 2026-10-11 and 12)

"Now it's not routing all the stuff, like the schedule just ends at 8:35. Make the available time a slider that is outside the menu, make it super accessible, and make the scheduler always fill the time available, and always add 5 minutes between each quest." Then: "add in a large 30 minute break every roughly 2 hours but make that appear like a quest slot but in a different color, and make the in-between time and auto-scheduled breaks an adjustable amount of time in the menu … flexible enough to be used for any amount of time over 1.5 hours, and also make the tasks rearrangeable by dragging."

So, for every user (`lib/userConfig.ts`):

- **The plan fills the time.** Today is filled from now to the end of the available time before anything goes on tomorrow, then tomorrow before the day after. Pacing work toward its deadline and levelling the days is off.
- **Rests are fixed, and the user's to set.** Consecutive quests are exactly the gap apart (5 minutes). After about two hours of work with no pause, a 30-minute break goes in: its own row on the Route, the size of a quest's, in the rest colour with diagonal bands. The break policy described above no longer applies. The gap (0 to 30), the break (off, or up to 90) and how often (1 to 4 hours) are steppers in the Route's Menu, under "Rests".
- **Time available** is a slider on the Route and on Today (`components/AvailableTime.tsx`): minutes from now, in quarter hours, up to 24 hours; letting go reroutes; the arrow beside it goes back to the working hours. It may run past the working hours or stop short of them. Once its time has passed there is no more work today, unless it was set before the working hours opened, in which case they still open.
- **Quests are rearranged by dragging** a row onto another (a mouse), or with Earlier and Later in the block's card (a finger, a keyboard). Only the order changes: the day is laid out again in the new order, same gaps, same breaks, and nothing is pinned. A drag cannot make a quest miss its deadline; it is put back ahead of whatever it would have waited behind.

Deadlines, triage, pins, routines, the lunch half hour and the transition after a long fixed block still hold. How it is built is in `server/src/lib/scheduler/README.md`; the scheduler labs do not grade this mode yet.

### Round the quests, in one go, routines that skip days (owner's rules, 2026-10-19)

"Right now it's … giving back to back same things, make it progressively recalculate every chunk so that everything will be somewhat covered, add an option for a task that must be done in one go, add an option for custom/weekly recurring tasks."

- **Rotation** (`rotate`, on for every user in `lib/userConfig.ts`). The plan is picked a block at a time: the next slot goes to whatever has had least of the day so far, never to the quest just placed while another can take it, and a day's time is shared out a sitting per quest per round before any quest gets a second. A quest still follows itself when a deadline that day needs it to, or when nothing else is left. This replaces the "session" rule above (a quest keeping the slot for a few sittings) for the app; the library default and the three labs keep sessions. `npm run lab:week` grades the app's mode; `-- --no-rotate` shows the old one.
- **In one go** (`Quest.oneSitting`, a toggle in the quest editor). All of what is left in one block on one day, never cut by a break, a class or a repair. With no stretch long enough before its deadline it is reported short instead of split. The quest's row says "in one go" beside its time.
- **Repeat** (`Quest.repeat`, the editor's Repeat card). A routine comes round every day (no rule, as before), weekly on chosen days (every 1 to 4 weeks), or every N days, by the user's own calendar (`lib/scheduler/repeat.ts`; the client's copy is `client/src/lib/repeat.ts`). Today's Rounds count only the routines due today; the others are listed after them with the day they next come round.

### Live Rescheduling Triggers
The feed rebuilds automatically when:
- A quest is marked complete (remove it, collapse the gap, pull next up)
- Member hits "Not Today" on a block (drop it, reschedule tomorrow)
- A new quest is added mid-day with a same-day deadline
- Current block runs 10+ min over its estimated time (extend it,
  compress or defer the lowest-priority remaining block)
- A new calendar event is added that overlaps a scheduled block

Rebuilds are fast (in-memory, no DB call) and emit via WebSocket so
the feed updates in real time on the client without a page refresh.

### Calendar Integration
- Google Calendar: OAuth2 via @googleapis/calendar — read events for
  today to block out unavailable time
- Apple Calendar: CalDAV connection (optional, user-configured)
- Events are treated as immovable blocks — scheduler routes around them
- Deadline events on the calendar are detected by keywords ("due",
  "deadline", "submit") and automatically linked to matching quests
- Calendar sync happens at schedule generation time and on any
  calendar webhook event received

Calendar routes live in server/src/routes/calendar.ts
OAuth tokens stored encrypted in the User model (googleCalendarToken field)

### The Feed UI (client/src/pages/GuildFeed.tsx)
- Vertical scrollable timeline for today only — no week view
- Current active block is highlighted and has a live countdown timer
- Completed blocks collapse with a satisfying animation + XP toast
- Upcoming blocks are slightly dimmed
- "Why this?" tooltip on each block shows the scheduling reason
- A slim progress bar at the top shows % of today's planned quests done
- One-tap "Start this now" button jumps to Body Double mode for that quest
- Drag to manually reorder flexible blocks — algorithm respects the
  override for the rest of the day

### What Makes It Novel
Most todo apps give you a list. Focus Guild gives you a director.
The combination of:
  - Real calendar awareness (routes around your actual day)
  - Mental load sequencing (no back-to-back brain-killers)
  - Live rescheduling (not a static plan that breaks by 10am)
  - Deadline anchoring (important things can't silently slip)
  - Energy-aware peak hour matching
  - Self-correcting duration estimates over time

...makes this meaningfully different from any existing ADHD tool.
No other consumer task app does live, energy-aware, calendar-connected
dynamic rescheduling. This is the feature that makes Focus Guild a guild,
not just a list.

### Build Order for This Feature
1. scheduler.ts — pure algorithm, no DB, fully unit testable
2. Calendar OAuth + event fetching (Google first, Apple later)
3. WebSocket setup for live feed updates
4. ScheduleBlock DB model + daily schedule persistence
5. GuildFeed.tsx — timeline UI with live countdown
6. Manual override drag-to-reorder
7. Self-correcting duration estimates (needs 2+ weeks of user data)