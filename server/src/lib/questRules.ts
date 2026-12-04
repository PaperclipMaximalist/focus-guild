/**
 * The quest rules the routes share, kept pure so they are tested directly.
 *
 * Late is worked out, never stored. A quest is late when it is open and its
 * deadline has passed. `GET /quests/rescue` used to write status RESCUE onto
 * every overdue quest each time it was read, and `GET /quests` listed only
 * ACTIVE quests, so a quest left every list the moment it went late (QT2,
 * NV1, SD6), and one given a new deadline afterwards was on no list at all
 * (QT3). A stored RESCUE (from before) now means the same as ACTIVE.
 */

import type { FieldRules } from './humanError.js';

export type QuestStatusName = 'ACTIVE' | 'COMPLETE' | 'NOT_TODAY' | 'RESCUE';

/** Statuses of a quest that is still to do: on the lists, in the plan. */
export const OPEN_STATUSES = ['ACTIVE', 'RESCUE', 'NOT_TODAY'] as const satisfies readonly QuestStatusName[];

/** Open and not put off: what can be picked, spun or planned today. */
export const CURRENT_STATUSES = ['ACTIVE', 'RESCUE'] as const satisfies readonly QuestStatusName[];

const isOpen = (status: string) => (OPEN_STATUSES as readonly string[]).includes(status);

/** Open, and its deadline has passed. */
export function isLate(q: { status: string; deadline: Date | null }, now: number): boolean {
  return isOpen(q.status) && q.deadline !== null && q.deadline.getTime() < now;
}

/**
 * The status a member is shown: NOT_TODAY and COMPLETE as stored; any other
 * open quest is RESCUE when late and ACTIVE when not, whatever was stored.
 */
export function shownStatus(q: { status: string; deadline: Date | null }, now: number): QuestStatusName {
  if (q.status === 'NOT_TODAY' || q.status === 'COMPLETE') return q.status;
  return isLate(q, now) ? 'RESCUE' : 'ACTIVE';
}

/**
 * The status to write when a quest's deadline is edited, or undefined to
 * leave it. A stored RESCUE whose deadline moves into the future (or is
 * cleared) goes back to ACTIVE (QT3). Nothing is ever set to RESCUE.
 */
export function statusAfterDeadlineEdit(
  status: string,
  deadline: Date | null | undefined,
  now: number,
): 'ACTIVE' | undefined {
  if (deadline === undefined || status !== 'RESCUE') return undefined;
  return deadline === null || deadline.getTime() >= now ? 'ACTIVE' : undefined;
}

/**
 * "Push the deadline N days" (Stragglers). A late quest (or one with no
 * deadline) counts from the end of the member's today, so pushing a quest
 * that is a week late by 3 days really puts it 3 days ahead (QT12); it used
 * to count from the old deadline and could land in the past. A quest that is
 * not late yet keeps its time of day and moves N days on from its deadline.
 *
 * `todayEnds` is when the member's day ends (memberDay().end); the new
 * deadline sits a minute before that, the way a "by Friday" deadline does.
 */
export function pushedDeadline(old: Date | null, days: number, now: number, todayEnds: number): Date {
  const n = Math.max(1, Math.min(60, Math.round(days) || 1));
  const DAY = 86_400_000;
  if (old && old.getTime() >= now) return new Date(old.getTime() + n * DAY);
  return new Date(todayEnds - 60_000 + n * DAY);
}

/**
 * Why a quest may not become a routine, or null when it may. A routine is
 * ticked every day it comes round: it has no steps, and it is not a step.
 * The editor used to turn a quest with steps into a routine without a word,
 * and its steps vanished from every screen while still being planned (QT7).
 */
export function routineProblem(q: { hasSteps: boolean; isStep: boolean }): string | null {
  if (q.hasSteps) return 'A quest with steps cannot repeat. Finish its steps or move them to another quest first.';
  if (q.isStep) return 'A step cannot repeat. Make it a main quest first, then turn on Repeat.';
  return null;
}

// ─── What a member calls each field, for validation messages (SV11) ──────────

export const QUEST_FIELDS: FieldRules = {
  title: { label: 'Title', rule: 'between 1 and 280 characters' },
  estimatedMinutes: { label: 'Length', rule: 'a whole number of minutes, at least 1' },
  mentalLoad: { label: 'Mental load', rule: 'a whole number from 1 to 10' },
  impact: { label: 'Impact', rule: 'a whole number from 1 to 10' },
  deadline: { label: 'Deadline', rule: 'a date and time, or empty' },
  tags: { label: 'Tags', rule: 'a list of words' },
  parentQuestId: { label: 'Part of', rule: 'a quest from the list, or none' },
  openEnded: { label: 'Hour log', rule: 'on or off' },
  tediousness: { label: 'Tediousness', rule: 'a number from 0 to 1' },
  category: { label: 'Category', rule: 'a word' },
  preferredHour: { label: 'Preferred hour', rule: 'a whole number from 0 to 23' },
  minChunkMin: { label: 'Shortest session', rule: 'a whole number between 5 and 480' },
  maxChunkMin: { label: 'Longest session', rule: 'a whole number between 5 and 480' },
  setupCost: { label: 'Warm-up', rule: 'a number from 0 to 1' },
  urgencyMult: { label: 'Urgency', rule: 'a number from 0 to 5' },
  isRecurring: { label: 'Repeat', rule: 'on or off' },
  priorityTier: { label: 'Priority', rule: 'high, medium or low' },
  oneSitting: { label: 'One sitting', rule: 'on or off' },
  repeat: { label: 'Repeat days', rule: 'one of the repeat choices' },
};

export const HOURS_FIELDS: FieldRules = {
  minutes: { label: 'Time', rule: 'a whole number of minutes between 1 and 1440' },
  note: { label: 'Note', rule: 'at most 500 characters' },
  date: { label: 'Day', rule: 'a date such as 2026-12-03' },
  tz: { label: 'Time zone', rule: 'a whole number of minutes' },
};

export const FOCUS_FIELDS: FieldRules = {
  minutes: { label: 'Focus time', rule: 'a whole number of minutes between 1 and 600' },
};

export const IMPORT_FIELDS: FieldRules = {
  quests: { label: 'The list', rule: 'between 1 and 100 quests' },
};

export const IMPORT_LINE_FIELDS: FieldRules = {
  title: { label: 'Title', rule: 'between 1 and 280 characters' },
  estimatedMinutes: { label: 'Length', rule: 'a whole number of minutes between 1 and 1440' },
  deadline: { label: 'Deadline', rule: 'a date and time, or empty' },
  priorityTier: { label: 'Priority', rule: 'high, medium or low' },
  tags: { label: 'Tags', rule: 'up to 10 words of at most 40 characters' },
};

export const SCHEDULE_FIELDS: FieldRules = {
  estimatedMinutes: { label: 'Length', rule: 'a whole number of minutes between 5 and 600' },
};
