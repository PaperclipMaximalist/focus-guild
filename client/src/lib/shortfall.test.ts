/**
 * The "won't finish" banner's lines: what fits, and what a tap would change.
 * `now` is injected; times are compared as instants, so these are
 * timezone-stable (only the weekday/time wording is local).
 */
import { describe, expect, it } from 'vitest';
import { cantFitText, dueTodayShortMin, groupShortfalls, rootQuestId, shortfallLine } from './shortfall';
import type { Quest, ScheduleBlock } from './api';

const MIN = 60_000;
const HOUR = 60 * MIN;
const NOW = Date.UTC(2026, 9, 5, 9, 0, 0);

const quest = (over: Partial<Quest> = {}): Quest => ({
  id: 'q1', userId: 'u', title: 'Chem IA', estimatedMinutes: 240, mentalLoad: 8, impact: 5,
  deadline: new Date(NOW + 30 * HOUR).toISOString(), status: 'ACTIVE', tags: [], completedAt: null,
  createdAt: new Date(NOW).toISOString(), ...over,
} as Quest);

const block = (id: string, startH: number, min: number, taskId = 'q1'): ScheduleBlock => ({
  id, start: new Date(NOW + startH * HOUR).toISOString(), end: new Date(NOW + startH * HOUR + min * MIN).toISOString(),
  durationMin: min, type: 'work', taskId, locked: false, note: null,
});

const issue = { taskId: 'q1', shortfallMin: 100, suggestions: ['extend_deadline_by:100m'] };

describe('shortfallLine', () => {
  it('says how much fits before the deadline, counting only this quest before it', () => {
    const plan = [block('a', 1, 90), block('b', 4, 50), block('late', 40, 60), block('other', 2, 60, 'q2')];
    const line = shortfallLine(issue, quest(), plan, NOW);
    expect(line.fitsMin).toBe(140);
    expect(line.neededMin).toBe(240);
    expect(line.sentence).toMatch(/^2h 20m of 4h fits before /);
    expect(line.sentence).not.toMatch(/extend_deadline|100m$/);
  });

  it('offers a day more and a trim, each as the exact quest edit', () => {
    const line = shortfallLine(issue, quest(), [block('a', 1, 140)], NOW);
    expect(line.choices.map((c) => c.kind)).toEqual(['deadline', 'estimate']);
    const [later, trim] = line.choices;
    expect(new Date((later!.fields as { deadline: string }).deadline).getTime()).toBe(NOW + 54 * HOUR);
    expect(later!.label).toMatch(/^Due .+ instead$/);
    expect(trim!.fields).toEqual({ estimatedMinutes: 140 });
    expect(trim!.label).toBe('Trim it by 1h 40m');
  });

  it('a quest that got nothing says so and cannot be trimmed to nothing', () => {
    const line = shortfallLine({ ...issue, shortfallMin: 240 }, quest(), [], NOW);
    expect(line.sentence).toMatch(/^None of its 4h fits before /);
    expect(line.choices.map((c) => c.kind)).toEqual(['deadline']);
  });

  it('an unknown quest still gets a sentence and no actions', () => {
    const line = shortfallLine(issue, undefined, [block('a', 1, 30)], NOW);
    expect(line.sentence).toBe('30m of 2h 10m fits in this plan');
    expect(line.choices).toEqual([]);
  });
});

describe('one line per quest, steps folded in (S4.9)', () => {
  const parent = quest({ id: 'lab', title: 'Chem lab report', estimatedMinutes: 240, deadline: new Date(NOW + 12 * HOUR).toISOString() });
  const step1 = quest({ id: 's1', title: 'Results and graphs', estimatedMinutes: 75, parentQuestId: 'lab', parentTitle: 'Chem lab report', deadline: null });
  const step2 = quest({ id: 's2', title: 'Discussion and references', estimatedMinutes: 60, parentQuestId: 'lab', parentTitle: 'Chem lab report', deadline: null });
  const other = quest({ id: 'q2', title: 'Problem set', estimatedMinutes: 60 });
  const byId = { lab: parent, s1: step1, s2: step2, q2: other };
  const issues = [
    { taskId: 's1', shortfallMin: 60, suggestions: [] },
    { taskId: 's2', shortfallMin: 15, suggestions: ['work_until:' + new Date(NOW + 12 * HOUR).toISOString()] },
    { taskId: 'q2', shortfallMin: 30, suggestions: [] },
  ];

  it('maps a step to its quest through the quests on the page', () => {
    expect(rootQuestId('s1', byId)).toBe('lab');
    expect(rootQuestId('q2', byId)).toBe('q2');
    expect(rootQuestId('unknown', byId)).toBe('unknown');
  });

  it('groups the steps under the quest, summing what fits and what is short, with the quest’s deadline choice', () => {
    const plan = [block('a', 1, 15, 's1'), block('b', 2, 45, 's2'), block('c', 3, 30, 'q2')];
    const groups = groupShortfalls(issues, byId, plan, NOW);
    expect(groups.map((g) => g.taskId)).toEqual(['lab', 'q2']);
    const lab = groups[0]!;
    expect(lab.title).toBe('Chem lab report');
    expect(lab.memberIds).toEqual(['s1', 's2']);
    expect(lab.fitsMin).toBe(60);
    expect(lab.shortfallMin).toBe(75);
    expect(lab.sentence).toMatch(/^1h of 2h 15m fits before /);
    expect(lab.choices.map((c) => c.kind)).toEqual(['deadline']);
    expect(lab.suggestions.some((x) => x.startsWith('work_until:'))).toBe(true);
    // A quest with no steps keeps its own line, Trim included.
    expect(groups[1]!.choices.map((c) => c.kind)).toEqual(['deadline', 'estimate']);
  });
});

describe('after Fit them back in (W4.11)', () => {
  it('says a missed quest still can’t be done by its deadline', () => {
    const due = new Date(NOW + 30 * 60_000).toISOString();
    const sheet = quest({ id: 't', title: 'File timesheet', deadline: due });
    const text = cantFitText(['t'], [{ taskId: 't', shortfallMin: 8, suggestions: [] }], { t: sheet }, NOW);
    expect(text).toMatch(/^File timesheet can't be done by .+ now: see the choices above$/);
  });

  it('says nothing when every missed quest fits again', () => {
    expect(cantFitText(['t'], [{ taskId: 'x', shortfallMin: 8, suggestions: [] }], {}, NOW)).toBeNull();
    expect(cantFitText([], [], {}, NOW)).toBeNull();
  });

  it('a missed step counts for its quest', () => {
    const lab = quest({ id: 'lab', title: 'Chem lab report' });
    const step = quest({ id: 's1', title: 'Results', parentQuestId: 'lab', deadline: null });
    expect(cantFitText(['s1'], [{ taskId: 'lab', shortfallMin: 30, suggestions: [] }], { lab, s1: step }, NOW)).toMatch(/^Chem lab report can't be done by /);
  });
});

describe('steps the plan has no block for (S4.9, contract 4)', () => {
  // From round 5 the schedule's `quests` carry every issue quest and its
  // ancestors, each with its parentQuestId: no step-tree fetch is needed.
  it('a step two levels down with no block folds into its top quest through the plan’s quests', () => {
    const lab = quest({ id: 'lab', title: 'Chem lab report', deadline: new Date(NOW + 10 * HOUR).toISOString() });
    const s2 = quest({ id: 's2', title: 'Discussion', parentQuestId: 'lab', parentTitle: 'Chem lab report', deadline: null });
    const s2a = quest({ id: 's2a', title: 'References', parentQuestId: 's2', parentTitle: 'Discussion', deadline: null });
    const byId = { lab, s2, s2a };
    expect(rootQuestId('s2a', byId)).toBe('lab');
    const groups = groupShortfalls(
      [{ taskId: 's2a', shortfallMin: 20, suggestions: [] }, { taskId: 's2', shortfallMin: 40, suggestions: [] }],
      byId,
      [],
      NOW,
    );
    expect(groups.map((g) => g.taskId)).toEqual(['lab']);
    expect(groups[0]!.title).toBe('Chem lab report');
    expect(groups[0]!.shortfallMin).toBe(60);
  });
});

describe('short on quests due today (S5.4)', () => {
  // Local noon, so "today" is the same date in every zone the tests run in.
  const noon = new Date(2026, 11, 5, 12, 0).getTime();
  const at = (h: number) => new Date(2026, 11, 5, h, 0).toISOString();
  it('adds up the shortfalls of quests due today, a step going by its quest’s deadline', () => {
    const report = quest({ id: 'r', title: 'Lab report', deadline: at(23) });
    const step = quest({ id: 'st', title: 'Graphs', parentQuestId: 'r', deadline: null });
    const tomorrow = quest({ id: 't', title: 'Essay', deadline: new Date(2026, 11, 6, 17, 0).toISOString() });
    const none = quest({ id: 'n', title: 'Someday', deadline: null });
    const issues = [
      { taskId: 'r', shortfallMin: 180, suggestions: [] },
      { taskId: 'st', shortfallMin: 60, suggestions: [] },
      { taskId: 't', shortfallMin: 90, suggestions: [] },
      { taskId: 'n', shortfallMin: 30, suggestions: [] },
    ];
    expect(dueTodayShortMin(issues, { r: report, st: step, t: tomorrow, n: none }, noon)).toBe(240);
  });
  it('is zero when nothing due today is short', () => {
    expect(dueTodayShortMin([], {}, noon)).toBe(0);
    expect(dueTodayShortMin([{ taskId: 'x', shortfallMin: 60, suggestions: [] }], {}, noon)).toBe(0);
  });
});
