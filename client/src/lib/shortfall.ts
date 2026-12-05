/**
 * What the Feed's "won't finish" banner says and offers for one short quest.
 *
 * The banner used to list "<quest> — short 90m" and stop: no word on what
 * the plan did manage, and nothing to tap. Each line now says how much of
 * the quest fits before its deadline and offers the two things a person can
 * actually decide, both of which the app already does through a quest edit:
 * give it another day, or cut it down to what fits. Nothing is applied
 * until tapped.
 *
 * Pure: `now` and the plan are passed in, so it is tested without a clock.
 */

import type { FeasibilityIssue, Quest, ScheduleBlock } from './api';
import { formatMinutes } from './formatters';

const DAY_MS = 24 * 60 * 60_000;

export interface ShortfallChoice {
  kind: 'deadline' | 'estimate';
  /** Button text; says exactly what a tap changes. */
  label: string;
  /** The quest edit a tap sends. */
  fields: { deadline: string } | { estimatedMinutes: number };
}

export interface ShortfallLine {
  taskId: string;
  title: string;
  /** Minutes of the quest the plan placed before its deadline. */
  fitsMin: number;
  /** Minutes it needed there. */
  neededMin: number;
  sentence: string;
  choices: ShortfallChoice[];
}

function dayAndTime(d: Date): string {
  const day = d.toLocaleDateString([], { weekday: 'short' });
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return `${day} ${time}`;
}

export function shortfallLine(
  issue: FeasibilityIssue,
  quest: Quest | undefined,
  schedule: ScheduleBlock[],
  now: number,
): ShortfallLine {
  const deadline = quest?.deadline ? new Date(quest.deadline) : null;
  const fitsMin = schedule
    .filter((b) => b.type === 'work' && b.taskId === issue.taskId)
    .filter((b) => new Date(b.end).getTime() > now && (!deadline || new Date(b.end).getTime() <= deadline.getTime()))
    .reduce((m, b) => m + b.durationMin, 0);
  const neededMin = fitsMin + issue.shortfallMin;
  const before = deadline ? ` before ${dayAndTime(deadline)}` : ' in this plan';
  const sentence = fitsMin > 0
    ? `${formatMinutes(fitsMin)} of ${formatMinutes(neededMin)} fits${before}`
    : `None of its ${formatMinutes(neededMin)} fits${before}`;

  const choices: ShortfallChoice[] = [];
  if (quest && deadline) {
    // A day later, never a deadline already gone: from now if it has passed.
    const later = new Date(Math.max(deadline.getTime(), now) + DAY_MS);
    choices.push({ kind: 'deadline', label: `Due ${dayAndTime(later)} instead`, fields: { deadline: later.toISOString() } });
  }
  // Cutting scope only when something is left to do afterwards.
  const trimmed = quest ? quest.estimatedMinutes - issue.shortfallMin : 0;
  if (quest && fitsMin > 0 && trimmed >= 5) {
    choices.push({ kind: 'estimate', label: `Trim it by ${formatMinutes(issue.shortfallMin)}`, fields: { estimatedMinutes: trimmed } });
  }
  return { taskId: issue.taskId, title: quest?.title ?? 'A quest', fitsMin, neededMin, sentence, choices };
}

// ─── One line per quest, steps folded into it (S4.9) ─────────────────────────

/** A banner line for a quest, with the issues it stands for and their planner suggestions. */
export interface ShortfallGroup extends ShortfallLine {
  /** The issues' own task ids: the quest itself and/or its steps. */
  memberIds: string[];
  /** Every member issue's suggestions (a `work_until:` one among them). */
  suggestions: string[];
  shortfallMin: number;
}

type QuestLookup = Record<string, Quest | undefined>;

/** The quest a step belongs to, through the quests the page already has; the task itself when it is not a step. */
export function rootQuestId(taskId: string, questById: QuestLookup): string {
  let id = taskId;
  for (let depth = 0; depth < 8; depth += 1) {
    const parent = questById[id]?.parentQuestId;
    if (!parent || parent === id) break;
    id = parent;
  }
  return id;
}

/**
 * The planner reports a short step as its own task; a person thinks of the
 * quest. Issues are grouped by their root quest, in the order the planner
 * sent them: one line "Chem lab report: 2h 45m of 4h fits before Sun 9:00 PM"
 * with the quest's own choices (a day more on its deadline). A quest with no
 * steps in the report keeps its single line, Trim included.
 */
export function groupShortfalls(
  issues: FeasibilityIssue[],
  questById: QuestLookup,
  schedule: ScheduleBlock[],
  now: number,
): ShortfallGroup[] {
  const order: string[] = [];
  const byRoot = new Map<string, FeasibilityIssue[]>();
  for (const issue of issues) {
    const root = rootQuestId(issue.taskId, questById);
    if (!byRoot.has(root)) {
      byRoot.set(root, []);
      order.push(root);
    }
    byRoot.get(root)!.push(issue);
  }
  return order.map((root) => {
    const members = byRoot.get(root)!;
    const memberIds = members.map((i) => i.taskId);
    const suggestions = members.flatMap((i) => i.suggestions);
    const shortfallMin = members.reduce((m, i) => m + i.shortfallMin, 0);
    if (members.length === 1 && members[0]!.taskId === root) {
      return { ...shortfallLine(members[0]!, questById[root], schedule, now), memberIds, suggestions, shortfallMin };
    }
    const rootQuest = questById[root];
    const memberQuests = memberIds.map((id) => questById[id]).filter((q): q is Quest => !!q);
    // The quest's deadline, else the earliest of its steps'.
    const deadlines = [rootQuest?.deadline, ...memberQuests.map((q) => q.deadline)]
      .map((d) => (d ? Date.parse(d) : NaN))
      .filter((t) => Number.isFinite(t));
    const deadline = rootQuest?.deadline ? Date.parse(rootQuest.deadline) : deadlines.length ? Math.min(...deadlines) : NaN;
    const hasDeadline = Number.isFinite(deadline);
    const ids = new Set([root, ...memberIds]);
    const fitsMin = schedule
      .filter((b) => b.type === 'work' && b.taskId !== null && ids.has(b.taskId))
      .filter((b) => Date.parse(b.end) > now && (!hasDeadline || Date.parse(b.end) <= deadline))
      .reduce((m, b) => m + b.durationMin, 0);
    const neededMin = fitsMin + shortfallMin;
    const before = hasDeadline ? ` before ${dayAndTime(new Date(deadline))}` : ' in this plan';
    const sentence = fitsMin > 0
      ? `${formatMinutes(fitsMin)} of ${formatMinutes(neededMin)} fits${before}`
      : `None of its ${formatMinutes(neededMin)} fits${before}`;
    const choices: ShortfallChoice[] = [];
    if (rootQuest?.deadline) {
      const later = new Date(Math.max(Date.parse(rootQuest.deadline), now) + DAY_MS);
      choices.push({ kind: 'deadline', label: `Due ${dayAndTime(later)} instead`, fields: { deadline: later.toISOString() } });
    }
    const title = rootQuest?.title ?? memberQuests[0]?.parentTitle ?? 'A quest';
    return { taskId: root, title, fitsMin, neededMin, sentence, choices, memberIds, suggestions, shortfallMin };
  });
}

/** "9:00 PM" today, else "Sun 9:00 PM". */
function dueWords(at: number, now: number): string {
  const d = new Date(at);
  const n = new Date(now);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === n.toDateString() ? time : `${d.toLocaleDateString([], { weekday: 'short' })} ${time}`;
}

/**
 * After "Fit them back in" (W4.11): when a quest that was missed still cannot
 * be done before its deadline, say so once, pointing at the banner's choices:
 * "File timesheet can't be done by 4:55 PM now: see the choices above".
 * Null when every missed quest fits again.
 */
export function cantFitText(
  missedTaskIds: readonly string[],
  issues: FeasibilityIssue[],
  questById: QuestLookup,
  now: number,
): string | null {
  const short = new Set(issues.map((i) => rootQuestId(i.taskId, questById)));
  for (const id of missedTaskIds) {
    const root = rootQuestId(id, questById);
    if (!short.has(root) && !issues.some((i) => i.taskId === id)) continue;
    const q = questById[root] ?? questById[id];
    const deadline = q?.deadline ?? questById[id]?.deadline;
    const title = q?.title ?? 'A quest';
    const by = deadline && Number.isFinite(Date.parse(deadline)) ? ` by ${dueWords(Date.parse(deadline), now)}` : ' in time';
    return `${title} can't be done${by} now: see the choices above`;
  }
  return null;
}

/** A step as the banner needs it: its own fields, and the quest it belongs to. */
type StepNode = Quest & { subQuests?: StepNode[] };

/**
 * The steps beneath some quests, by id, each knowing its parent (id and
 * title). The plan's own quest list only holds quests that have a block, so a
 * short step with no time at all is looked up here, from the quests' step
 * trees, to fold it into its quest (S4.9).
 */
export function indexSteps(trees: Array<{ parent: Pick<Quest, 'id' | 'title'>; subQuests: StepNode[] }>): Record<string, Quest> {
  const out: Record<string, Quest> = {};
  const walk = (nodes: StepNode[], parent: Pick<Quest, 'id' | 'title'>) => {
    for (const n of nodes) {
      const { subQuests, ...rest } = n;
      out[n.id] = { ...rest, parentQuestId: n.parentQuestId ?? parent.id, parentTitle: parent.title };
      if (subQuests?.length) walk(subQuests, n);
    }
  };
  for (const t of trees) walk(t.subQuests, t.parent);
  return out;
}
