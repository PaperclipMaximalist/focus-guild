/**
 * Late quests: planned first, not left out.
 *
 * A quest whose deadline has passed used to be filtered out of the plan
 * altogether (plan() only takes work still due), so a member with two late
 * quests got no blocks for either from /schedule/generate, nothing said so on
 * the plan, and today looked half empty: the late work, usually the most
 * pressing thing they have, was the part the planner never saw.
 *
 * Now a late quest is planned as if due at the end of the first plan day that
 * has room for it: the late quests in the order they went late (oldest
 * first), each taking that much of the days' free time, so today takes as
 * much late work as it can hold and the rest goes to the next days. With
 * deadlines that close, they come before everything that can wait, and only
 * work due even sooner (tonight) is weighed against them. Late work that the
 * whole plan has no room for is due at its last day and reported short, so the
 * plan says it won't fit instead of saying nothing.
 *
 * Pure: depends only on the tasks, the fixed blocks, the config and the clock.
 */

import { buildDayInfo } from './budget.js';
import type { Block, Task, UserConfig } from './types.js';

/**
 * Share of a day's free time counted as room for late work: the rest goes to
 * the gaps between quests and the long break the packing pass will add.
 */
const ROOM_SHARE = 0.8;

const MS_PER_MIN = 60_000;
const MS_PER_DAY = 24 * 60 * MS_PER_MIN;

/**
 * The tasks with every late one (deadline at or before `now`, still open)
 * given a stand-in deadline and `late: true`. Tasks that aren't late, and
 * late ones already given their stand-in, come back unchanged.
 */
export function planLate(tasks: Task[], immovable: Block[], config: UserConfig, now: number): Task[] {
  const late = tasks.filter((t) => t.status !== 'done' && t.remainingMin > 0.5 && t.deadline <= now);
  if (!late.length) return tasks;
  const days = buildDayInfo(config, now, immovable.filter((b) => b.end > now && Number.isFinite(b.start)));
  if (!days.length) return tasks;

  const room = days.map((d) => d.freeMinutes * ROOM_SHARE);
  const order = [...late].sort((a, b) => a.deadline - b.deadline || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  // Work that is not late but must be done by a day's end (due before the
  // next plan day opens) holds that much of the room: a quest due tonight
  // keeps its chance to be on time, and the late work goes after it.
  const held = days.map(() => 0);
  for (const t of tasks) {
    if (t.status === 'done' || t.deadline <= now || t.remainingMin <= 0.5) continue;
    const last = days.findIndex((d, i) => t.deadline <= (days[i + 1]?.workStart ?? Infinity) && d.workStart < t.deadline);
    if (last >= 0) held[last]! += t.remainingMin;
  }
  // Room up to and including each day.
  const upTo: number[] = [];
  room.reduce((sum, r, i) => (upTo[i] = sum + r - held[i]!), 0);
  const dueBy = new Map<string, number>();
  let owed = 0;
  for (const t of order) {
    owed += t.remainingMin;
    // The first day by whose end all the late work so far fits (a big quest
    // spans days), and never before a day it may be worked on (Not Today).
    let day = upTo.findIndex((r) => r + 0.5 >= owed);
    if (day < 0) day = days.length - 1;
    while (day < days.length - 1 && (t.notBefore ?? 0) >= days[day]!.workEnd) day += 1;
    // Due when that day is over (its date's midnight, or the end of a window
    // that runs past it): late work comes before anything that can wait, but
    // a quest still due tonight keeps its chance to be on time.
    dueBy.set(t.id, Math.max(days[day]!.workEnd, days[day]!.midnightUtc + MS_PER_DAY - MS_PER_MIN));
  }

  return tasks.map((t) => {
    const by = dueBy.get(t.id);
    return by === undefined ? t : { ...t, deadline: by, late: true };
  });
}
