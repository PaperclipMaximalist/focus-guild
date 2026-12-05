/**
 * The Quests page's groups: everything a member owns, in one place.
 *
 *   Late      open quests past their deadline, most late first
 *   Active    the rest of the open quests, in the chosen order
 *   Routines  the quests that come round (the store's recurring list)
 *   Later     quests put off with "Not today", back tomorrow (a routine put
 *             off today is here too, marked `isRecurring`, with Bring back)
 *   Done      finished quests, by the day they were finished
 *
 * Every open quest is in exactly one of the first four, so the counts add up.
 * One search and one tag filter apply to all five. Pure, so it is tested
 * (questGroups.test.ts); the page only draws what this returns.
 */

import type { Quest } from '../lib/api';
import { formatMinutes } from '../lib/formatters';
import { isLate, isPutOff } from '../lib/questState';
import { describeRepeat, nextLabel, repeatsOn, todayKey, type RepeatRule } from '../lib/repeat';
import { byTierThenDeadline } from './todayPlan';

export type Sort = 'priority' | 'deadline' | 'created' | 'title';

export interface DoneDay {
  /** Local "YYYY-MM-DD" of the day the quests were finished. */
  key: string;
  /** "Today", "Yesterday", or "Mon, Nov 30". */
  label: string;
  quests: Quest[];
}

export interface QuestGroups {
  late: Quest[];
  active: Quest[];
  routines: Quest[];
  later: Quest[];
  done: DoneDay[];
  /** How many are shown in each group after the filters. */
  shown: { late: number; active: number; routines: number; later: number; done: number; open: number; all: number };
  /** How many there are in each group with no filter. */
  total: { late: number; active: number; routines: number; later: number; done: number; open: number; all: number };
}

export interface QuestFilter {
  search: string;
  tags: ReadonlySet<string>;
  sort: Sort;
}

const time = (iso: string | null | undefined, fallback: number) => (iso ? new Date(iso).getTime() : fallback);

/** True when the quest's title (or one of its tags) holds the search text and it has every chosen tag. */
export function matchesFilter(q: Pick<Quest, 'title' | 'tags'>, search: string, tags: ReadonlySet<string>): boolean {
  const needle = search.trim().toLowerCase();
  const own = q.tags ?? [];
  if (needle) {
    const word = needle.replace(/^#/, '');
    const inTitle = q.title.toLowerCase().includes(needle);
    const inTags = word.length > 0 && own.some((t) => t.toLowerCase().includes(word));
    if (!inTitle && !inTags) return false;
  }
  for (const t of tags) if (!own.includes(t)) return false;
  return true;
}

export function sortQuests(list: Quest[], sort: Sort): Quest[] {
  return [...list].sort((a, b) => {
    switch (sort) {
      case 'deadline':
        return time(a.deadline, Infinity) - time(b.deadline, Infinity);
      case 'created':
        return time(b.createdAt, 0) - time(a.createdAt, 0);
      case 'title':
        return a.title.localeCompare(b.title);
      case 'priority':
      default:
        // High first, then the nearest deadline, then the planner's score (W3.2).
        return byTierThenDeadline(a, b) || (b.priorityScore ?? 0) - (a.priorityScore ?? 0);
    }
  });
}

/** Local "YYYY-MM-DD". */
export function localDayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "Today", "Yesterday", or "Mon, Nov 30" (with the year when it is not this one). */
export function dayLabel(d: Date, now: Date = new Date()): string {
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(now) - start(d)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
}

/** Finished quests under the day they were finished, newest day first and newest first within it. */
export function groupDoneByDay(done: Quest[], now: Date = new Date()): DoneDay[] {
  const sorted = [...done].sort((a, b) => time(b.completedAt, 0) - time(a.completedAt, 0));
  const days = new Map<string, DoneDay>();
  for (const q of sorted) {
    const at = new Date(q.completedAt ?? q.createdAt);
    const key = localDayKey(at);
    let day = days.get(key);
    if (!day) {
      day = { key, label: dayLabel(at, now), quests: [] };
      days.set(key, day);
    }
    day.quests.push(q);
  }
  return [...days.values()];
}

/** Which group an open quest belongs in. Put off wins over late: it was moved on purpose. */
export function openGroup(q: Quest): 'later' | 'late' | 'active' {
  if (isPutOff(q)) return 'later';
  if (isLate(q)) return 'late';
  return 'active';
}

export function groupQuests(
  source: { quests: Quest[]; recurring: Quest[]; completed: Quest[] },
  filter: QuestFilter,
  now: Date = new Date(),
): QuestGroups {
  const late: Quest[] = [];
  const active: Quest[] = [];
  const later: Quest[] = [];
  // Routines are listed under Routines only, even if a list carries one by mistake.
  const open = source.quests.filter((q) => !q.isRecurring && !q.parentQuestId);
  for (const q of open) {
    const g = openGroup(q);
    (g === 'later' ? later : g === 'late' ? late : active).push(q);
  }
  // A routine put off today waits under Later, with Bring back, like any put-off quest.
  const routines = source.recurring.filter((q) => !isPutOff(q));
  later.push(...source.recurring.filter(isPutOff));
  // A step is part of its quest: the quest is what a member looks for.
  const done = source.completed.filter((q) => !q.parentQuestId);

  const keep = (q: Quest) => matchesFilter(q, filter.search, filter.tags);
  const lateShown = late.filter(keep).sort((a, b) => time(a.deadline, Infinity) - time(b.deadline, Infinity));
  const activeShown = sortQuests(active.filter(keep), filter.sort);
  const routinesShown = routines.filter(keep);
  const laterShown = later.filter(keep).sort((a, b) => a.title.localeCompare(b.title));
  const doneShown = done.filter(keep);

  const count = (l: number, a: number, r: number, la: number, d: number) => ({
    late: l,
    active: a,
    routines: r,
    later: la,
    done: d,
    open: l + a + r + la,
    all: l + a + r + la + d,
  });

  return {
    late: lateShown,
    active: activeShown,
    routines: routinesShown,
    later: laterShown,
    done: groupDoneByDay(doneShown, now),
    shown: count(lateShown.length, activeShown.length, routinesShown.length, laterShown.length, doneShown.length),
    total: count(late.length, active.length, routines.length, later.length, done.length),
  };
}

/** Distinct tags across every list, most used first. */
export function tagCounts(lists: Quest[][]): Array<[string, number]> {
  const m = new Map<string, number>();
  for (const list of lists) for (const q of list) for (const t of q.tags ?? []) m.set(t, (m.get(t) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

/**
 * The Quests heading: every open quest, then its parts by name
 * ("8 open · 2 late · 1 later · 1 routine · 3 done"). "Open" counts every
 * quest not finished (late and put off included, routines apart), so it is
 * never mistaken for Today's "for today" count, which is a different set
 * (round 4, the two counts).
 */
export function questsCountLine(total: QuestGroups['total']): string {
  const open = total.active + total.late + total.later;
  const parts = [open === 0 ? 'Nothing open' : `${open} open`];
  if (total.late) parts.push(`${total.late} late`);
  if (total.later) parts.push(`${total.later} later`);
  if (total.routines) parts.push(`${total.routines} ${total.routines === 1 ? 'routine' : 'routines'}`);
  if (total.done) parts.push(`${total.done} done`);
  return parts.join(' · ');
}

/** A finished quest's time: what was focused when known ("40m focused"), else the estimate, said as such. */
export function doneMinutesLabel(q: Pick<Quest, 'actualMinutes' | 'estimatedMinutes' | 'rolledUpMinutes'>): string | null {
  if (q.actualMinutes != null && q.actualMinutes > 0) return `${formatMinutes(q.actualMinutes)} focused`;
  const est = q.rolledUpMinutes ?? q.estimatedMinutes;
  return est > 0 ? `${formatMinutes(est)} estimated` : null;
}

/** Today's routines, split: due today (to tick), done today, not due today, and put off today. */
export interface RoutineDay {
  undone: Quest[];
  done: Quest[];
  /** Not due today: each with when it next comes round. */
  later: Quest[];
  /** Put off today with Not today: left out of the counts, with Bring back. */
  putOff: Quest[];
  /** Due today, put-off ones left out: the "x of y done" counts. */
  dueCount: number;
  doneCount: number;
}

export function routineDay(recurring: Quest[], today: string = todayKey()): RoutineDay {
  const putOff = recurring.filter((q) => isPutOff(q) && !q.doneToday);
  const rest = recurring.filter((q) => !putOff.includes(q));
  const due = rest.filter((q) => q.doneToday || repeatsOn(q.repeat, today));
  const undone = due.filter((q) => !q.doneToday);
  const done = due.filter((q) => q.doneToday);
  return {
    undone,
    done,
    later: rest.filter((q) => !due.includes(q)),
    putOff,
    dueCount: due.length,
    doneCount: done.length,
  };
}

/** Routines' heading count: "1 of 2 done", or "None due today" when nothing is due. */
export function routineCountLabel(day: Pick<RoutineDay, 'dueCount' | 'doneCount'>): string {
  return day.dueCount === 0 ? 'None due today' : `${day.doneCount} of ${day.dueCount} done`;
}

/**
 * When a routine not due today comes next: "Next: Mon" when its rule already
 * names that day ("Mon, Thu"), else "Next: Tomorrow (Mon, Thu)". Never the
 * same day twice.
 */
export function routineNextText(rule: RepeatRule | null | undefined, today: string = todayKey()): string {
  const next = nextLabel(rule, today);
  if (!next) return describeRepeat(rule);
  const words = describeRepeat(rule);
  const named = words === next || words.split(/[\s,:]+/).includes(next);
  return named ? `Next: ${next}` : `Next: ${next} (${words})`;
}
