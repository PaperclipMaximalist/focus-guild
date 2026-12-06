import { describe, expect, it } from 'vitest';
import type { ScheduleBlock } from '../lib/api';
import { routineStatus } from './routineStatus';

// Saturday 5 December 2026, 3:30 PM local.
const NOW = new Date(2026, 11, 5, 15, 30);
const at = (h: number, m = 0, dayOffset = 0) => new Date(2026, 11, 5 + dayOffset, h, m).toISOString();
const fixed = (id: string, start: string, end: string, extra: Partial<ScheduleBlock> = {}): ScheduleBlock => ({
  id,
  start,
  end,
  durationMin: Math.round((Date.parse(end) - Date.parse(start)) / 60_000),
  type: 'fixed',
  taskId: null,
  locked: false,
  note: 'Daily: Stretch',
  ...extra,
});
const other = fixed('b-other', at(16), at(17), { type: 'work', taskId: 'essay', note: null });
const tomorrow = fixed('filler-1-recurring:stretch-1-1', at(9, 0, 1), at(9, 10, 1));
const daily = { id: 'stretch', title: 'Stretch', repeat: null, doneToday: false };

describe('a routine row says what today’s plan says (X5.3, S5.10)', () => {
  it('"No time today" when it repeats today but today’s plan has no block for it', () => {
    // The sweep: a daily Stretch made at 2:10 PM, its 9:00 gone; the plan has one tomorrow only.
    expect(routineStatus(daily, [other, tomorrow], NOW)).toBe('No time today');
    expect(routineStatus(daily, [other], NOW)).toBe('No time today');
  });

  it('"Today" when today’s plan has a block for it: by the routine in its id, or as its taskId, even one already past', () => {
    expect(routineStatus(daily, [other, fixed('filler-1-recurring:stretch-0-0', at(17), at(17, 10)), tomorrow], NOW)).toBe('Today');
    expect(routineStatus(daily, [fixed('x', at(8), at(8, 10), { taskId: 'stretch' })], NOW)).toBe('Today');
  });

  it('"Today" for today’s block once the plan is saved and read back: a new id, no taskId, only its "Daily: <title>" note (round 5B)', () => {
    // GET /schedule after a generate: today's block is a stored row (cuid id, taskId null).
    const saved = fixed('cmxbc06ia00ciykvfm1gdiufw', at(9, 50), at(10), { note: 'Daily: Stretch' });
    expect(routineStatus(daily, [saved, other, tomorrow], NOW)).toBe('Today');
    // Another routine's saved block is not this one's.
    const water = fixed('cmxbc06ia00cjykvfy0xsd9f7', at(9, 0), at(9, 5), { note: 'Daily: Water the plants' });
    expect(routineStatus(daily, [water, other, tomorrow], NOW)).toBe('No time today');
    // A busy time with the same words is not a routine block unless it is a fixed "Daily: " one.
    expect(routineStatus(daily, [fixed('b1', at(11), at(11, 10), { note: 'Busy: Stretch' })], NOW)).toBe('No time today');
  });

  it('"Today" while no plan has been read', () => {
    expect(routineStatus(daily, [], NOW)).toBe('Today');
  });

  it('done today and another day stay as they were', () => {
    expect(routineStatus({ ...daily, doneToday: true }, [other], NOW)).toBe('Done today');
    // Mondays only, seen on a Saturday.
    expect(routineStatus({ id: 'gym', title: 'Gym', repeat: { kind: 'weekly', days: [1] }, doneToday: false }, [other], NOW)).toBe('Next Mon');
  });
});
