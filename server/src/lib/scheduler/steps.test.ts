import { describe, it, expect } from 'vitest';
import { generateSchedule, replan } from './replan.js';
import { defaultConfig } from './config.js';
import { orderSteps } from './steps.js';
import { questToTask } from './adapter.js';
import type { Block, Task, UserConfig } from './types.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 4, 9, 0, 0, 0);

function step(id: string, minutes: number, order: number, o: Partial<Task> = {}): Task {
  return {
    id, name: id, remainingMin: minutes, totalMin: minutes, deadline: NOW + 2 * DAY,
    tediousness: 0.4, cognitiveLoad: 0.6, importance: 0.5, setupCost: 0.3,
    minChunkMin: 15, maxChunkMin: 50, category: 'deep_work', preferredHour: null,
    dependencies: [], createdAt: NOW - DAY + order * MIN, lastWorkedAt: null, status: 'pending',
    urgencyMultiplier: 1, parentId: 'lab', ...o,
  };
}
const cfg = (): UserConfig => ({ ...defaultConfig(), horizonDays: 3 });
const lab = () => [
  step('analyse', 60, 1),
  step('methods', 45, 2, { cognitiveLoad: 0.4 }),
  step('results', 90, 3, { cognitiveLoad: 0.8 }),
  step('proofread', 45, 4, { cognitiveLoad: 0.3 }),
];
const rank = ['analyse', 'methods', 'results', 'proofread'];
const work = (s: Block[]) => s.filter((b) => b.type === 'work' && !!b.taskId).sort((a, b) => a.start - b.start);
const why = (b: Block) => (JSON.parse(b.note!) as { why?: string }).why ?? '';
const minutesOf = (s: Block[], id: string) => s.filter((b) => b.taskId === id).reduce((m, b) => m + (b.end - b.start) / MIN, 0);

function expectInOrder(s: Block[]) {
  const seq = work(s).map((b) => rank.indexOf(b.taskId!));
  for (let i = 1; i < seq.length; i += 1) expect(seq[i]).toBeGreaterThanOrEqual(seq[i - 1]!);
}

describe('S3.4 steps of one quest are planned in list order', () => {
  it('a fresh plan puts the steps in list order and keeps each one’s minutes', () => {
    const { schedule } = generateSchedule(lab(), [], cfg(), NOW);
    expectInOrder(schedule);
    expect(minutesOf(schedule, 'analyse')).toBe(60);
    expect(minutesOf(schedule, 'methods')).toBe(45);
    expect(minutesOf(schedule, 'results')).toBe(90);
    expect(minutesOf(schedule, 'proofread')).toBe(45);
  });

  it('"this finishes it" only on the last block of the last step', () => {
    const { schedule } = generateSchedule(lab(), [], cfg(), NOW);
    const w = work(schedule);
    const finishing = w.filter((b) => /this finishes it/i.test(why(b)));
    expect(finishing.map((b) => b.id)).toEqual([w[w.length - 1]!.id]);
    expect(w[w.length - 1]!.taskId).toBe('proofread');
  });

  it('a re-plan after the first step is done keeps the rest in order', () => {
    const first = generateSchedule(lab(), [], cfg(), NOW).schedule;
    const later = NOW + 2 * HOUR;
    const tasks = lab().map((t) => (t.id === 'analyse' ? { ...t, status: 'done' as const, remainingMin: 0 } : t));
    const { schedule } = replan(first, tasks, cfg(), later);
    expectInOrder(schedule.filter((b) => b.start >= later));
    expect(minutesOf(schedule.filter((b) => b.start >= later), 'results')).toBe(90);
  });

  it('orderSteps hands the slots out in order, splitting a slot where a step ends', () => {
    const blk = (id: string, taskId: string, h: number, min: number): Block => ({
      id, taskId, start: NOW + h * HOUR, end: NOW + h * HOUR + min * MIN, type: 'work', locked: false, note: null,
    });
    const tasks = [step('a', 30, 1), step('b', 60, 2)];
    // b first (60), then a (30): a should take the first 30 of the first slot.
    const out = orderSteps([blk('x', 'b', 0, 60), blk('y', 'a', 2, 30)], tasks, NOW, (p) => ({ ...p, id: `new-${p.start}` }));
    expect(out.map((b) => [b.taskId, (b.start - NOW) / MIN, (b.end - NOW) / MIN])).toEqual([
      ['a', 0, 30], ['b', 30, 60], ['b', 120, 150],
    ]);
  });

  it('leaves a quest alone when the new order would put a step past its own deadline', () => {
    const blk = (id: string, taskId: string, h: number, min: number): Block => ({
      id, taskId, start: NOW + h * HOUR, end: NOW + h * HOUR + min * MIN, type: 'work', locked: false, note: null,
    });
    const tasks = [step('a', 30, 1), step('b', 30, 2, { deadline: NOW + HOUR })];
    const input = [blk('x', 'b', 0, 30), blk('y', 'a', 2, 30)];
    expect(orderSteps(input, tasks, NOW, (p) => ({ ...p, id: 'n' }))).toBe(input);
  });

  it('the adapter carries the step’s quest', () => {
    const t = questToTask({
      id: 's', title: 's', estimatedMinutes: 30, mentalLoad: 5, impact: 5, deadline: null, status: 'ACTIVE',
      tags: [], createdAt: new Date(NOW), updatedAt: new Date(NOW), parentQuestId: 'lab',
    }, {}, NOW);
    expect(t.parentId).toBe('lab');
  });
});
