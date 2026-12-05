import { describe, expect, it } from 'vitest';
import type { ScheduleBlock } from '../lib/api';
import { availableText, boardOutcome, firstMovableAhead, mergePastRuns, missedStops, nextStop, pastOutcome, planUnchanged, refusedMoveText, replanNotice, replanReasonOnOpen, rowIds, spellMinutes, workedMinOf } from './routePlan';

// A fixed local "now": 2026-12-03 10:00.
const NOW = new Date(2026, 11, 3, 10, 0).getTime();
const at = (h: number, m = 0, dayOffset = 0) => new Date(2026, 11, 3 + dayOffset, h, m).toISOString();

function block(id: string, taskId: string | null, start: string, end: string, type: ScheduleBlock['type'] = 'work'): ScheduleBlock {
  return { id, taskId, start, end, type, durationMin: Math.round((Date.parse(end) - Date.parse(start)) / 60_000), locked: false, note: null };
}

const q = (title: string, status: 'ACTIVE' | 'COMPLETE' | 'NOT_TODAY' | 'RESCUE' = 'ACTIVE') => ({ title, status });

describe('replanReasonOnOpen (WD7, SV9, WD2)', () => {
  const madeThisMorning = at(9, 0);

  it('does not re-plan when a finished quest only has stops behind it', () => {
    // The old rule re-planned on every visit after the first tick.
    const schedule = [block('a', 'q1', at(9), at(9, 30)), block('b', 'q2', at(11), at(12))];
    const quests = { q1: q('Done one', 'COMPLETE'), q2: q('Next one') };
    expect(replanReasonOnOpen({ schedule, quests, generatedAt: madeThisMorning, now: NOW })).toBeNull();
  });

  it('re-plans when a finished quest still has a stop ahead', () => {
    const schedule = [block('a', 'q1', at(11), at(12))];
    expect(replanReasonOnOpen({ schedule, quests: { q1: q('x', 'COMPLETE') }, generatedAt: madeThisMorning, now: NOW })).toBe('finished');
  });

  it('re-plans when a stop ahead belongs to a deleted quest', () => {
    const schedule = [block('a', 'q1', at(11), at(12)), block('b', 'q2', at(13), at(14))];
    expect(replanReasonOnOpen({ schedule, quests: { q1: q('kept') }, generatedAt: madeThisMorning, now: NOW })).toBe('gone');
  });

  it('cannot call anything gone when the answer carried no quests', () => {
    const schedule = [block('a', 'q1', at(11), at(12))];
    expect(replanReasonOnOpen({ schedule, quests: {}, generatedAt: madeThisMorning, now: NOW })).toBeNull();
  });

  it('re-plans when a quest put off has a stop later today, not when its stop is tomorrow', () => {
    const today = [block('a', 'q1', at(15), at(16))];
    const tomorrow = [block('a', 'q1', at(9, 0, 1), at(10, 0, 1))];
    const quests = { q1: q('Plumber', 'NOT_TODAY') };
    expect(replanReasonOnOpen({ schedule: today, quests, generatedAt: madeThisMorning, now: NOW })).toBe('put-off');
    expect(replanReasonOnOpen({ schedule: tomorrow, quests, generatedAt: madeThisMorning, now: NOW })).toBeNull();
  });

  it('re-plans a plan made on another day, and never an empty one', () => {
    const schedule = [block('a', 'q1', at(11), at(12))];
    const quests = { q1: q('x') };
    expect(replanReasonOnOpen({ schedule, quests, generatedAt: at(17, 0, -1), now: NOW })).toBe('new-day');
    expect(replanReasonOnOpen({ schedule, quests, generatedAt: null, now: NOW })).toBe('new-day');
    expect(replanReasonOnOpen({ schedule: [], quests, generatedAt: null, now: NOW })).toBeNull();
  });
});

describe('nextStop and replanNotice', () => {
  const quests = { q1: q('Prep slides'), q2: q('Budget deck') };

  it('finds the stop on now or next, skipping rounds and past stops', () => {
    const schedule = [
      block('past', 'q1', at(8), at(9)),
      block('round', null, at(10, 30), at(11), 'fixed'),
      block('later', 'q2', at(13), at(14)),
      block('soon', 'q1', at(11), at(12)),
    ];
    expect(nextStop(schedule, NOW)?.id).toBe('soon');
    expect(nextStop([], NOW)).toBeNull();
  });

  it('says which stop is next when it changed', () => {
    const text = replanNotice(block('a', 'q1', at(11), at(12)), block('b', 'q2', at(10, 30), at(11)), quests);
    expect(text).toMatch(/^Plan updated\. Next: Budget deck at /);
  });

  it('says when the same next stop moved by half an hour or more', () => {
    expect(replanNotice(block('a', 'q1', at(11), at(12)), block('b', 'q1', at(13), at(14)), quests)).toMatch(/^Plan updated\. Prep slides moved from .* to /);
    expect(replanNotice(block('a', 'q1', at(11), at(12)), block('b', 'q1', at(11, 10), at(12)), quests)).toBe('Plan updated');
  });
});

describe('pastOutcome and missedStops (WD9)', () => {
  it('a past stop reads Done when its quest is finished and Missed when it is not', () => {
    const b = block('a', 'q1', at(9), at(9, 30));
    expect(pastOutcome(b, q('x', 'COMPLETE'), NOW)).toBe('done');
    expect(pastOutcome(b, q('x'), NOW)).toBe('missed');
    // Not past, a round, or a quest the plan no longer knows: the clock's word stays.
    expect(pastOutcome(block('b', 'q1', at(11), at(12)), q('x'), NOW)).toBeNull();
    expect(pastOutcome(block('c', null, at(8), at(9), 'fixed'), q('x'), NOW)).toBeNull();
    expect(pastOutcome(b, undefined, NOW)).toBeNull();
    // Started with the timer: not missed.
    expect(pastOutcome(b, q('x'), NOW, { startedBlockId: 'a' })).toBeNull();
    expect(pastOutcome(b, q('x'), NOW, { timingQuestId: 'q1' })).toBeNull();
  });

  it('counts today’s missed stops that have no new time yet', () => {
    const schedule = [
      block('m1', 'q1', at(8), at(8, 24)), // missed, nothing ahead
      block('m2', 'q2', at(8, 30), at(9)), // missed, but already refit at 13:00
      block('r2', 'q2', at(13), at(13, 30)),
      block('d', 'q3', at(9), at(9, 30)), // done
      block('y', 'q4', at(9, 0, -1), at(10, 0, -1)), // yesterday
      block('p', 'q5', at(9, 30), at(9, 50)), // put off: not counted
    ];
    const quests = { q1: q('Deck'), q2: q('Slides'), q3: q('CFO', 'COMPLETE'), q4: q('Old'), q5: q('Plumber', 'NOT_TODAY') };
    const m = missedStops(schedule, quests, NOW);
    expect(m.count).toBe(1);
    expect(m.minutes).toBe(24);
    expect(m.blocks.map((b) => b.id)).toEqual(['m1']);
  });
});

describe('worked blocks (S4.3, contract 2)', () => {
  it('a past block with logged minutes reads Worked, not Missed; Done still wins', () => {
    const worked = { ...block('w', 'q1', at(9), at(9, 30)), workedMin: 14 };
    expect(pastOutcome(worked, q('x'), NOW)).toBe('worked');
    expect(pastOutcome(worked, q('x', 'COMPLETE'), NOW)).toBe('done');
    expect(pastOutcome({ ...worked, workedMin: 0 }, q('x'), NOW)).toBe('missed');
    expect(workedMinOf({ workedMin: undefined })).toBe(0);
    expect(workedMinOf({ workedMin: -3 })).toBe(0);
  });

  it('a worked block is not counted missed, so Fit them back in leaves it alone', () => {
    const schedule = [{ ...block('w', 'q1', at(9), at(9, 30)), workedMin: 14 }];
    expect(missedStops(schedule, { q1: q('Data analysis') }, NOW).count).toBe(0);
    expect(boardOutcome(schedule[0]!, q('Data analysis'), NOW, {}, new Set())).toBe('worked');
  });

  it('while this device’s timer runs on the quest, its block is not called missed', () => {
    expect(pastOutcome(block('a', 'q1', at(9), at(9, 30)), q('x'), NOW, { timingQuestId: 'q1' })).toBeNull();
  });
});

describe('past pieces of one quest are one row (X4.3)', () => {
  it('merges consecutive past blocks of the same quest, across breaks, adding planned and worked minutes', () => {
    const rows = mergePastRuns([
      block('a', 'q1', at(8, 10), at(8, 22)),
      block('br', null, at(8, 22), at(8, 23), 'break'),
      { ...block('b', 'q1', at(8, 23), at(8, 28)), workedMin: 4 },
      block('c', 'q2', at(8, 30), at(9)),
      block('d', 'q1', at(9), at(9, 20)),
      block('now', 'q1', at(9, 50), at(10, 20)), // on now: never merged
    ], NOW);
    expect(rows.map((r) => r.id)).toEqual(['a', 'c', 'd', 'now']);
    expect(rows[0]).toMatchObject({ start: at(8, 10), end: at(8, 28), durationMin: 17, workedMin: 4 });
    expect(rowIds(rows[0]!)).toEqual(['a', 'b']);
    expect(rowIds(rows[1]!)).toEqual(['c']);
  });

  it('keeps a break that is not between two pieces, and leaves future blocks alone', () => {
    const rows = mergePastRuns([
      block('a', 'q1', at(8), at(8, 30)),
      block('br', null, at(8, 30), at(8, 45), 'break'),
      block('c', 'q2', at(8, 45), at(9)),
      block('f1', 'q3', at(11), at(11, 30)),
      block('f2', 'q3', at(11, 30), at(12)),
    ], NOW);
    expect(rows.map((r) => r.id)).toEqual(['a', 'br', 'c', 'f1', 'f2']);
  });
});

describe('availableText (SV7, WD3, NV4)', () => {
  it('says how much time the plan now fills, and until when', () => {
    const text = availableText({ minutes: 240, until: new Date(2026, 11, 3, 21, 0).toISOString(), set: true });
    expect(text).toMatch(/^Plan updated: 4h until 9:00/);
    expect(availableText({ minutes: 0, until: null, set: true })).toBe('Plan updated: no time left today');
    expect(availableText(null)).toBe('Plan updated');
  });

  it('spells minutes plainly', () => {
    expect(spellMinutes(90)).toBe('1h 30m');
    expect(spellMinutes(45)).toBe('45m');
    expect(spellMinutes(0)).toBe('None');
  });
});

describe('the rows agree with Fit them back in (W3.7)', () => {
  it('Missed (loud) only for the blocks missedStops counts; re-planned ones are a quiet Missed, never Moved (S4.3); put-off ones Later', () => {
    const schedule = [
      block('m1', 'q1', at(8), at(8, 24)), // missed, nothing ahead
      block('f1', 'q2', at(8, 30), at(8, 32)), // a 2-minute fragment, missed, refit at 13:00
      block('m2', 'q2', at(8, 32), at(9)),
      block('r2', 'q2', at(13), at(13, 30)),
      block('p', 'q5', at(9, 30), at(9, 50)),
    ];
    const quests = { q1: q('Deck'), q2: q('Vendor contracts'), q5: q('Plumber', 'NOT_TODAY') };
    const m = missedStops(schedule, quests, NOW);
    const ids = new Set(m.blocks.map((b) => b.id));
    const words = schedule.map((b) => boardOutcome(b, quests[b.taskId as keyof typeof quests], NOW, {}, ids));
    expect(words).toEqual(['missed', 'refit', 'refit', null, 'later']);
    expect(words.filter((w) => w === 'missed')).toHaveLength(m.count);
  });

  it('keeps Done, and Missed on a day before today', () => {
    expect(boardOutcome(block('d', 'q1', at(8), at(9)), q('x', 'COMPLETE'), NOW, {}, new Set())).toBe('done');
    expect(boardOutcome(block('y', 'q1', at(8, 0, -1), at(9, 0, -1)), q('x'), NOW, {}, new Set())).toBe('missed');
  });
});

describe('moving a block (W3.4)', () => {
  const day = [
    block('a', 'q1', at(9), at(9, 30)), // past
    block('b', 'q2', at(10, 30), at(11)),
    { ...block('meet', null, at(11), at(12), 'calendar'), note: 'Team meeting', source: 'busy', busyId: 'e1' },
    block('c', 'q3', at(12), at(12, 30)),
    { ...block('pin', 'q4', at(13), at(13, 30)), locked: true },
  ];
  const isFixed = (b: ScheduleBlock) => b.source === 'busy' || b.type === 'calendar';
  const title = (b: ScheduleBlock) => b.note ?? 'Busy';

  it('"Do this next" goes before the first quest block ahead that can move', () => {
    expect(firstMovableAhead(day, NOW)?.id).toBe('b');
    expect(firstMovableAhead(day.slice(2), NOW)?.id).toBe('c');
    expect(firstMovableAhead([day[4]!], NOW)).toBeNull();
  });

  it('tells an edit that changed nothing from one that moved a block', () => {
    const moved = day.map((b) => (b.id === 'c' ? { ...b, start: at(10), end: at(10, 30) } : b));
    expect(planUnchanged(day, day.map((b) => ({ ...b, id: `${b.id}-new` })))).toBe(true);
    expect(planUnchanged(day, moved)).toBe(false);
  });

  it('says why it did not move: the server’s reason, else the busy time in the way', () => {
    const base = { dayBlocks: day, isFixed, fixedTitle: title };
    expect(refusedMoveText({ ...base, blockId: 'c', dir: -1, serverMessage: "Can't move it past Lunch." })).toBe("Can't move it past Lunch.");
    expect(refusedMoveText({ ...base, blockId: 'c', dir: -1 })).toBe("Can't move it past Team meeting.");
    expect(refusedMoveText({ ...base, blockId: 'c', dir: 0, serverMessage: '  ' })).toBe("Can't move it past Team meeting.");
    expect(refusedMoveText({ ...base, blockId: 'b', dir: 1 })).toBe("Can't move it past Team meeting.");
    expect(refusedMoveText({ ...base, blockId: 'b', dir: -1 })).toBe("Can't move it earlier.");
  });
});
