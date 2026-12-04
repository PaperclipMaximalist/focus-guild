# Round 2: what is being built, and the contracts

Round 1 fixed the bugs (commit eaa7e9a). Round 2 takes what round 1 left for
later, the loose ends between fixers, and the mascot. Then the testers walk a
busy day again.

## Names (director's decision; one place: client/src/lib/names.ts)

The navigation used journey words (Route, Mileage, Stragglers, Fuel check).
Testers could not tell what they meant, and the owner called the site
confusing to navigate. From now on a page has one plain name, used for its
tab, its title, the browser tab and every link to it: Today, Plan, Quests,
Progress, More; Late quests, Expeditions, Journal, Trophies, Energy check,
Settings, Advanced. Inside pages: Routine (not round or daily), plan (not
route), Re-plan (not Reroute), Now / Next / Done / Missed (not Boarding or
Departed), Busy, Late, Later. Addresses do not change. The owner chose the
journey words on 2026-10-08; this reverses that for clarity and is easy to
reverse again (names.ts).

Phone tabs: Today, Plan, Quests, Progress, More. "More" is a page listing Late
quests (with a count), Expeditions, Journal, Trophies, Energy check, Settings,
Advanced. The desktop sidebar shows them all.

## Busy entries (meetings, classes, shifts)

A member can say "I am busy 10:00 to 11:00" once, or every Monday and Wednesday.
- Stored in the member's planner settings JSON as `busy`: a list of
  `{ id, title, startMin, endMin, date?: 'YYYY-MM-DD', days?: number[] }`
  (minutes from the member's local midnight; `days` 0 = Sunday to 6 = Saturday;
  exactly one of `date` and `days`). No new table, no migration. Saving or
  resetting settings must keep `busy`.
- API: `GET /busy` returns `{ entries }`; `POST /busy` with
  `{ title, startMin, endMin, date }` or `{ title, startMin, endMin, days }`
  returns the entry; `DELETE /busy/:id`.
- The planner treats each as a fixed block nothing is planned over, on every
  day of the horizon it falls on. `GET /schedule` returns them as blocks of
  type `calendar` with `source: 'busy'` and the entry's `busyId`, so the Plan
  can show them and offer Remove.
- After a change the server re-plans that member (`replanMember`), and the
  client calls `planInputsChanged('calendar')`.

## Days off

Planner setting `workDays: number[]` (0 = Sunday to 6 = Saturday), default all
seven (today's behaviour). The planner plans no work on other days; routines
set to "every day" still show on their list but are not planned on a day off.

## Tock

`client/src/components/mascot/TockPanel.tsx` (default export, no props) is the
mascot with the day's three rings; Today mounts it. It reads the stores itself.

## Small contracts

- `POST /quests/:id/uncomplete` works for a completion made on the member's
  current day (was 10 minutes).
- A plan block whose quest has `hasOpenSteps` is "the rest of <title>": it can
  be started, and finishing it does not finish the whole quest.
- The planner's "won't fit" answer may carry a suggestion `work_until:<ISO>`.
