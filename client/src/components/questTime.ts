/**
 * A quest's time in words, for its sheet and its rows (round 4).
 *
 *   minutesLine   "14m focused · 3h 46m left" once time is logged, else "4h" (S4.7)
 *   workLeft      the estimate less what is finished and what is logged on open work
 *   plannedWhen   "Planned Sun 11:00 AM", "Planned today 2:15 PM", "No time planned" (W4.6)
 *   noTimePlanned the plan says it cannot fit and holds nothing for it (S4.6)
 *   finishedLine  "Finished today 12:06 PM · 2h 30m focused" (S4.4)
 *
 * Pure; questTime.test.ts.
 */

import type { FeasibilityIssue, Quest, ScheduleBlock } from '../lib/api';
import { formatMinutes } from '../lib/formatters';
import { WORDS } from '../lib/names';

/** "4h" with nothing logged; "14m focused · 3h 46m left" (or "… · 0m left" said as "14m focused") once there is. */
export function minutesLine({ planned, focused, left }: { planned: number; focused: number; left: number }): string {
  if (focused <= 0) return formatMinutes(planned);
  return left > 0 ? `${formatMinutes(focused)} focused · ${formatMinutes(left)} left` : `${formatMinutes(focused)} focused`;
}

/** What is left: the whole length less the finished steps and the minutes logged on open work. Never below 0. */
export function workLeft({ planned, doneMin = 0, loggedOpen = 0 }: { planned: number; doneMin?: number; loggedOpen?: number }): number {
  return Math.max(0, planned - doneMin - loggedOpen);
}

/** The parts of a step (QuestNode) these read, at every tier. */
export interface StepMinutes {
  id: string;
  status: string;
  actualMinutes?: number | null;
  subQuests?: ReadonlyArray<StepMinutes>;
}

/** Minutes logged on a step tree: on every step (`all`), and on the open ones only (`open`). */
export function treeLogged(nodes: ReadonlyArray<StepMinutes>): { all: number; open: number } {
  let all = 0;
  let open = 0;
  const walk = (list: ReadonlyArray<StepMinutes>) => {
    for (const n of list) {
      const m = n.actualMinutes ?? 0;
      all += m;
      if (n.status !== 'COMPLETE') open += m;
      walk(n.subQuests ?? []);
    }
  };
  walk(nodes);
  return { all, open };
}

/** Every id in a step tree. */
export function treeIds(nodes: ReadonlyArray<Pick<StepMinutes, 'id' | 'subQuests'>>): string[] {
  return nodes.flatMap((n) => [n.id, ...treeIds(n.subQuests ?? [])]);
}

/** The minutes focused on a quest and all its steps (contract 6), or its own when the server did not say. */
export function focusedMinutes(q: Pick<Quest, 'actualMinutes' | 'rolledUpActualMinutes'>): number {
  return q.rolledUpActualMinutes ?? q.actualMinutes ?? 0;
}

/**
 * A quest with its focused minutes rolled up from the steps its sheet has read (decision 4): its own
 * minutes plus every step's. Without that read, the quest as the server sent it.
 */
export function withStepMinutes<Q extends Pick<Quest, 'actualMinutes' | 'rolledUpActualMinutes'>>(q: Q, stepsLoggedAll: number | null | undefined): Q {
  if (stepsLoggedAll == null) return q;
  return { ...q, rolledUpActualMinutes: (q.actualMinutes ?? 0) + stepsLoggedAll };
}

/** One quest row's time: its whole length and the minutes focused on it and its steps (decision 4). */
export function rowMinutesLine(q: Pick<Quest, 'estimatedMinutes' | 'rolledUpMinutes' | 'actualMinutes' | 'rolledUpActualMinutes'>): string {
  const planned = q.rolledUpMinutes ?? q.estimatedMinutes;
  const focused = focusedMinutes(q);
  return minutesLine({ planned, focused, left: workLeft({ planned, loggedOpen: focused }) });
}

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const clock = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** "today", "tomorrow", "Sun" within the week, else "Dec 14". */
function dayWord(d: Date, now: Date): string {
  const days = Math.round((dayStart(d) - dayStart(now)) / 86_400_000);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  if (days > 1 && days < 7) return d.toLocaleDateString(undefined, { weekday: 'short' });
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export interface PlannedWhen {
  /** `now`: a block of it is on now; `today`: later today; `later`: another day; `none`: nothing ahead. */
  kind: 'now' | 'today' | 'later' | 'none';
  text: string;
  /** The task id of the first block ahead (the quest, or one of its steps). */
  taskId: string | null;
}

/** When the plan next holds work on any of `ids`: the first work block that has not ended. */
export function plannedWhen(schedule: ReadonlyArray<ScheduleBlock>, ids: ReadonlySet<string>, now: Date = new Date()): PlannedWhen {
  const t = now.getTime();
  const first = schedule
    .filter((b) => b.type === 'work' && !!b.taskId && ids.has(b.taskId) && new Date(b.end).getTime() > t)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())[0];
  if (!first) return { kind: 'none', text: 'No time planned', taskId: null };
  const start = new Date(first.start);
  if (start.getTime() <= t) return { kind: 'now', text: `On now, until ${clock(new Date(first.end))}`, taskId: first.taskId };
  const today = dayStart(start) === dayStart(now);
  return {
    kind: today ? 'today' : 'later',
    text: `${WORDS.plannedAt} ${dayWord(start, now)} ${clock(start)}`,
    taskId: first.taskId,
  };
}

/** The quest a task belongs to, walking up through the plan's own quests (steps carry `parentQuestId`). */
export function rootOf(taskId: string, quests: Readonly<Record<string, Pick<Quest, 'parentQuestId'> | undefined>>): string {
  let id = taskId;
  for (let i = 0; i < 4; i += 1) {
    const parent = quests[id]?.parentQuestId;
    if (!parent) return id;
    id = parent;
  }
  return id;
}

/**
 * True when the plan says the quest (or a step of it) does not fit and holds
 * no time ahead for that task at all: the "No time planned" chip (S4.6).
 */
export function noTimePlanned(
  questId: string,
  plan: {
    schedule: ReadonlyArray<ScheduleBlock>;
    issues: ReadonlyArray<Pick<FeasibilityIssue, 'taskId'>>;
    quests: Readonly<Record<string, Pick<Quest, 'parentQuestId'> | undefined>>;
  },
  now: Date = new Date(),
): boolean {
  const t = now.getTime();
  return plan.issues.some((issue) => {
    if (issue.taskId !== questId && rootOf(issue.taskId, plan.quests) !== questId) return false;
    return !plan.schedule.some((b) => b.type === 'work' && b.taskId === issue.taskId && new Date(b.end).getTime() > t);
  });
}

/** A finished quest's line: "Finished today 12:06 PM · 2h 30m focused" (or "· 45m estimated"). */
export function finishedLine(
  q: Pick<Quest, 'completedAt' | 'actualMinutes' | 'rolledUpActualMinutes' | 'estimatedMinutes' | 'rolledUpMinutes'>,
  now: Date = new Date(),
): string {
  const parts: string[] = [];
  if (q.completedAt) {
    const at = new Date(q.completedAt);
    parts.push(`Finished ${dayWord(at, now)} ${clock(at)}`);
  } else {
    parts.push('Finished');
  }
  const focused = focusedMinutes(q);
  if (focused > 0) parts.push(`${formatMinutes(focused)} focused`);
  else {
    const est = q.rolledUpMinutes ?? q.estimatedMinutes;
    if (est > 0) parts.push(`${formatMinutes(est)} estimated`);
  }
  return parts.join(' · ');
}
