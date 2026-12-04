/**
 * W3.7: re-planning a minute or two into a block leaves no sliver behind.
 * Re-planned at 1:09 a block begun at 1:07 was kept as a 2-minute block of
 * its own (the part behind now) beside the rest of the sitting, and the Plan
 * showed both as missed.
 */
import { describe, it, expect } from 'vitest';
import { generateSchedule, replan } from './replan.js';
import { defaultConfig } from './config.js';
import type { Task, UserConfig } from './types.js';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const NOW = Date.UTC(2026, 4, 18, 9, 0, 0, 0);

const task = (id: string, o: Partial<Task> = {}): Task => ({
  id, name: id, remainingMin: 60, totalMin: 60, deadline: NOW + 5 * DAY,
  tediousness: 0.4, cognitiveLoad: 0.5, importance: 0.5, setupCost: 0.3,
  minChunkMin: 15, maxChunkMin: 50, category: 'deep_work', preferredHour: null,
  dependencies: [], createdAt: NOW - DAY, lastWorkedAt: null, status: 'pending', urgencyMultiplier: 1, ...o,
});
const configs: Array<[string, UserConfig]> = [
  ['packed (gaps and filled days)', { ...defaultConfig(), tzOffsetMin: 0, gapMin: 5, fillDays: true, mealGap: undefined }],
  ['plain', { ...defaultConfig(), tzOffsetMin: 0 }],
];

describe('no work block under 5 minutes after a re-plan at a minute boundary (W3.7)', () => {
  for (const [name, config] of configs) {
    for (const into of [1, 2, 3, 4]) {
      it(`${name}: re-planned ${into} min and some seconds into the first block`, () => {
        const tasks = [task('contracts', { remainingMin: 35, totalMin: 35 }), task('memo', { remainingMin: 45, totalMin: 45 }), task('email', { remainingMin: 20, totalMin: 20 })];
        const first = generateSchedule(tasks, [], config, NOW).schedule;
        const opening = first.filter((b) => b.type === 'work').sort((a, b) => a.start - b.start)[0]!;
        const clock = opening.start + into * MIN + 20_000;
        const { schedule } = replan(first, tasks, config, clock);
        const short = schedule.filter((b) => b.type === 'work' && b.end - b.start < 5 * MIN);
        expect(short).toEqual([]);
      });
    }
  }
});
