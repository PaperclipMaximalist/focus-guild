# Live site, round 1: what was found and what is being fixed

The owner (2026-12-03): "The site is still confusing and bugging out, multiple
different quest types aren't available, stuff isn't connecting properly ...
1. debug quests not showing 2. debug deploying process and stuff not saving ...
4. ... navigate and use the site through a possible human worker/students time
line for a random maybe busy day ... fix through 5 iterations then deploy fixed
version."

Seven investigators used an exact copy of the live code (commit 4c265c7) with a
throwaway database. Their 88 findings, each reproduced or proved from the code,
are in `round1-findings.json` (full) and `round1-findings-short.txt`. Ids:
QT quest types, SV saving, CN connecting, PR production-only, WD a worker's day,
SD a student's day, NV navigation.

The deploy pipeline itself is healthy: GitHub shows Vercel and Railway deployed
4c265c7, the live API reports that commit and the live bundle matches it.

## Why quests "do not show"

1. `GET /quests` lists only ACTIVE quests, and `GET /quests/rescue` (called on
   every page change) rewrites every quest past its deadline to RESCUE. So a
   quest that goes late, or is put off with "Not today", leaves Today, Quests
   and search (QT2, QT3, NV1, SD6, QT11).
2. When a list request fails or is slow, pages show "you have nothing" instead
   of an error, and never fetch again until a manual reload (PR1, PR3, PR4, WD1).
3. Weekly and every-N-days routines are planned every day, because the server's
   day key is not zero-padded (QT1).
4. The Quests page has no place for routines, put-off quests or finished ones
   (QT4, SD7).

## Why things "do not save"

1. The quest editor swallows a failed save (QT5, SV1).
2. A delete is only sent 8.5 seconds later from a page timer (QT6, SV2, SV3).
3. Settings compares the form with the defaults, not with what is saved (NV2, SV4).
4. Logged hours never add up: an increment on a NULL column (SD1).
5. The energy check, "Not today", a delete and a settings change never re-plan
   (SV7, WD2, WD3, NV4, SD5, SV9). The Route rebuilds the whole plan when its
   first read fails, losing pins (PR2).
6. After every deploy an open tab breaks on the next lazily loaded page (PR5).

## The contracts the fixes share

### Server (quests)
- `GET /quests` returns every open, top-level, non-routine quest: status
  ACTIVE, RESCUE and NOT_TODAY, each with its `status`.
- Late is derived, never written by a read: a quest is late when its deadline
  is in the past. `GET /quests/rescue` returns the late open quests and changes
  nothing. A stored RESCUE means the same as ACTIVE. A PATCH that moves the
  deadline into the future (or clears it) sets a RESCUE quest back to ACTIVE.
- `POST /quests/:id/bring-back` sets a NOT_TODAY quest back to ACTIVE and
  returns it.
- Delete and not-today call `forgetQuestInPlan(userId, questId)`.
- Logged time adds up (`actualMinutes` is never NULL after a log).
- `POST /quests/:id/uncomplete` reverses that quest's own completion even when
  later completions exist.
- An error's `message` is one plain sentence, never raw validation JSON.

### Server (planner)
- `forgetQuestInPlan` (lib/scheduler/planState.ts) removes a quest's
  not-yet-started blocks from the stored plan.
- Saving the energy check also sets "time available today" (the value the
  slider writes): one value, not two.
- `/schedule/generate` keeps pinned blocks. A re-plan rebuilds routine blocks
  on every day of the horizon.
- A step inherits the earliest deadline and the highest priority among itself
  and its ancestors; a quest with steps is planned for the larger of its own
  length and its steps' total.

### Client
- `useQuestStore`: `loaded` (true once a list load has succeeded), `loading`,
  `error` (plain text). `quests` holds every open quest. `lib/questState.ts`
  exports `isLate(q)`, `isPutOff(q)`, `isCurrent(q)`. Actions `notToday(id)`,
  `bringBack(id)`. `lib/api.ts` exports `errorText(err)`.
- `lib/planEvents.ts`: whoever changes an input of the plan calls
  `planInputsChanged(reason)`; `useScheduleStore` listens and re-plans.
- A page never shows an empty state until a load has succeeded.

## Left for the next rounds

Navigation and names (NV7, NV9, WD11), fixed-time "busy" entries for meetings
and lectures (SD3, WD6), days off (WD12), the timer across devices (SD8), quest
search in the command palette (SD11), the new mascot.

## For the owner, not code

- The live site runs Clerk on a development instance (CN5). Before moving to a
  production instance: set `AI_KEYS_SECRET` in Railway to the current
  `CLERK_SECRET_KEY` value, and plan how existing members keep their accounts.
- Plan-feed links made before 19 November stopped working with that deploy
  (CN4): make a new link under Connections and subscribe the calendar again.
