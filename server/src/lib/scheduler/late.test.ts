/**
 * Late quests are planned, first (round 2). Two late quests used to get no
 * blocks at all from /schedule/generate: plan() only took work still due,
 * and nothing said so.
 */
import { describe, expect, it } from 'vitest';
import { planLate } from './late.js';
import { generateSchedule, replan } from './replan.js';
import { whyFromNote } from './explain.js';
import { questsToTasks, type QuestLike } from './adapter.js';
import { getUserConfig } from '../userConfig.js';
import type { Block } from './types.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const tz = 480; // Pacific
const local = (h: number, m = 0, day = 0) => Date.UTC(2026, 11, 3, h, m) + tz * MIN + day * DAY; // Thu 3 Dec

const quest = (id: string, est: number, due: number | null, extra: Partial<QuestLike> = {}): QuestLike => ({
  id, title: id, estimatedMinutes: est, mentalLoad: 5, impact: 5, deadline: due === null ? null : new Date(due),
  status: 'ACTIVE', tags: [], createdAt: new Date(local(9) - 5 * DAY), updatedAt: new Date(local(9) - 5 * DAY), ...extra,
});
const work = (s: Block[]) => s.filter((b) => b.type === 'work' && b.taskId).sort((a, b) => a.start - b.start);
const minutes = (s: Block[], id: string, before = Infinity) =>
  work(s).filter((b) => b.taskId === id && b.end <= before).reduce((m, b) => m + (b.end - b.start) / MIN, 0);

describe('late quests', () => {
  const now = local(14);
  const quests = [
    quest('late report', 60, local(17, 0, -1)), // due yesterday
    quest('late invoice', 45, local(9, 0, -2)), // due two days ago
    quest('essay', 120, local(17, 0, 3)),
    quest('slides', 90, local(17, 0, 4)),
    quest('reading', 60, null),
  ];

  for (const settings of [{}, { availableUntil: new Date(local(18)).toISOString() }]) {
    it(`are planned, today, before the work that can wait (${JSON.stringify(settings)})`, () => {
      const cfg = getUserConfig({ schedulerSettings: settings }, tz);
      const tasks = questsToTasks(quests, {}, now, tz, null, cfg.workingHours);
      const { schedule, feasibilityReport } = generateSchedule(tasks, [], cfg, now);
      // Both late quests in full, today.
      expect(minutes(schedule, 'late report', local(18) + 1)).toBe(60);
      expect(minutes(schedule, 'late invoice', local(18) + 1)).toBe(45);
      // First: the oldest first, ahead of everything else.
      expect(work(schedule).slice(0, 2).map((b) => b.taskId).sort()).toEqual(['late invoice', 'late report']);
      expect(feasibilityReport.issues).toEqual([]);
      // A re-plan with nothing changed keeps them where they are.
      const again = replan(schedule, tasks, cfg, now).schedule;
      expect(work(again).map((b) => `${b.taskId}@${b.start}`)).toEqual(work(schedule).map((b) => `${b.taskId}@${b.start}`));
      // The reason says late, not "due today".
      const why = whyFromNote(work(schedule)[0]!.note);
      expect(why).toMatch(/^Late/);
      expect(why).not.toMatch(/due today/i);
    });
  }

  it('a quest still due tonight keeps its chance to be on time', () => {
    const cfg = getUserConfig({ schedulerSettings: { availableUntil: new Date(local(16)).toISOString() } }, tz);
    // Two hours today: the email due at 21:00 (60 min) and an hour of late work.
    const tasks = questsToTasks([quest('email', 60, local(21)), quest('late report', 60, local(17, 0, -1))], {}, now, tz, null, cfg.workingHours);
    const { schedule, feasibilityReport } = generateSchedule(tasks, [], cfg, now);
    expect(minutes(schedule, 'email', local(21))).toBe(60);
    expect(feasibilityReport.issues.map((i) => i.taskId)).not.toContain('email');
    // The late work that didn't fit today goes to tomorrow, not nowhere.
    expect(minutes(schedule, 'late report')).toBe(60);
  });

  it('more late work than today holds spills to the next days, oldest first', () => {
    const cfg = getUserConfig({ schedulerSettings: { availableUntil: new Date(local(16)).toISOString() } }, tz);
    const tasks = questsToTasks(
      [quest('a', 90, local(9, 0, -3)), quest('b', 90, local(9, 0, -2)), quest('c', 90, local(9, 0, -1))],
      {}, now, tz, null, cfg.workingHours,
    );
    const marked = planLate(tasks, [], cfg, now);
    expect(marked.every((t) => t.late && t.deadline > now)).toBe(true);
    const due = Object.fromEntries(marked.map((t) => [t.id, t.deadline]));
    expect(due.a).toBeLessThanOrEqual(due.b!);
    expect(due.b).toBeLessThanOrEqual(due.c!);
    expect(due.a).toBeLessThan(local(0, 0, 1)); // today
    const { schedule } = generateSchedule(tasks, [], cfg, now);
    for (const id of ['a', 'b', 'c']) expect(minutes(schedule, id)).toBe(90);
  });

  it('late work with truly no time for it is reported short, not left out in silence', () => {
    const cfg = { ...getUserConfig({ schedulerSettings: {} }, tz), horizonDays: 1 };
    const tasks = questsToTasks([quest('huge late thing', 900, local(9, 0, -1))], {}, local(16), tz, null, cfg.workingHours);
    const { feasibilityReport } = generateSchedule(tasks, [], cfg, local(16));
    expect(feasibilityReport.issues.map((i) => i.taskId)).toContain('huge late thing');
  });

  it('planLate leaves tasks that are not late untouched, and is idempotent', () => {
    const cfg = getUserConfig({ schedulerSettings: {} }, tz);
    const tasks = questsToTasks(quests, {}, now, tz, null, cfg.workingHours);
    const once = planLate(tasks, [], cfg, now);
    expect(once.filter((t) => !t.late)).toEqual(tasks.filter((t) => t.deadline > now));
    expect(planLate(once, [], cfg, now)).toEqual(once);
  });
});
