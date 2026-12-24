/**
 * A drag stays where it is dropped, and a swap always lands (force.ts; owner,
 * 2026-12-23). Planned the way the app plans: a gap, breaks, filled days, turns.
 */
import { describe, expect, it } from 'vitest';
import { EditRefused } from './edits.js';
import { dropBlock, swapOptions, swapQuest, type ForceContext } from './force.js';
import { generateSchedule, replan } from './replan.js';
import { getUserConfig } from '../userConfig.js';
import type { Block, Schedule, Task } from './types.js';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const TZ = 480;
/** Saturday 5 Dec 2026 in Los Angeles. */
const la = (h: number, m = 0, day = 0) => Date.UTC(2026, 11, 5 + day, h + 8, m);
const NOW = la(10);
const config = getUserConfig({ schedulerSettings: { workingHours: { startHour: 9, endHour: 18 } } }, TZ);

function task(id: string, min: number, deadline: number, o: Partial<Task> = {}): Task {
  return {
    id, name: id, remainingMin: min, totalMin: min, deadline, tediousness: 0.4, cognitiveLoad: 0.5, importance: 0.5,
    setupCost: 0.3, minChunkMin: 15, maxChunkMin: 50, category: 'deep_work', preferredHour: null, dependencies: [],
    createdAt: NOW - DAY, lastWorkedAt: null, status: 'pending', urgencyMultiplier: 1, ...o,
  };
}
const tasks = (): Task[] => [
  task('math', 90, la(17, 0, 1), { importance: 0.9, urgencyMultiplier: 1.4 }),
  task('english', 120, la(23, 0, 2)),
  task('email', 15, la(20)),
  task('chem', 60, la(23, 0, 3)),
  task('history', 75, la(23, 0, 4)),
  task('photos', 40, la(23, 0, 6), { parentId: 'board' }),
  task('captions', 40, la(23, 0, 6), { parentId: 'board', createdAt: NOW - DAY + MIN }),
];
const ctx = (o: Partial<ForceContext> = {}): ForceContext => ({ tasks: tasks(), now: NOW, gapMin: 5, ...o });
const again = (s: Schedule) => replan(s, tasks(), config, NOW);
const plan = () => generateSchedule(tasks(), [], config, NOW);

const isWork = (b: Block) => b.type === 'work' && !!b.taskId;
const today = (s: Schedule) => s.filter((b) => isWork(b) && b.start > NOW && b.start < la(24)).sort((a, b) => a.start - b.start);
const short = (r: ReturnType<typeof plan>) => r.feasibilityReport.issues.reduce((m, i) => m + i.shortfallMin, 0);
const overlaps = (s: Schedule) => {
  const v = [...s].sort((a, b) => a.start - b.start);
  return v.some((b, i) => i > 0 && b.start < v[i - 1]!.end);
};
/** One of `a`'s blocks directly before one of `b`'s. */
const beside = (s: Schedule, a: string, b: string) => {
  const w = s.filter(isWork).sort((x, y) => x.start - y.start);
  return w.some((x, i) => x.taskId === a && w[i + 1]?.taskId === b);
};

describe('dropBlock', () => {
  it('puts every block of the day where it is dropped, or at that time and says so', () => {
    const { schedule, ...rest } = plan();
    const before = short({ schedule, ...rest });
    const w = today(schedule);
    expect(w.length).toBeGreaterThan(5);
    let asked = 0;
    let tried = 0;
    for (const [i, a] of w.entries()) {
      for (const [j, b] of w.entries()) {
        if (i === j || a.taskId === b.taskId) continue;
        const down = i < j;
        const r = dropBlock(schedule, { blockId: a.id, ...(down ? { afterId: b.id } : { beforeId: b.id }) }, ctx(), again);
        const name = `${a.taskId} ${down ? 'after' : 'before'} ${b.taskId}`;
        tried += 1;
        if (r.asked) {
          asked += 1;
          expect(down ? beside(r.result.schedule, b.taskId!, a.taskId!) : beside(r.result.schedule, a.taskId!, b.taskId!), name).toBe(true);
        }
        if (r.pinned) expect(r.result.schedule.some((x) => x.taskId === a.taskId && x.locked), name).toBe(true);
        expect(short(r.result), name).toBeLessThanOrEqual(before);
        expect(overlaps(r.result.schedule), name).toBe(false);
      }
    }
    expect(asked / tried).toBeGreaterThan(0.85);
  });

  it('moves a pinned block, and the pin goes with it', () => {
    const { schedule } = plan();
    const w = today(schedule);
    const last = w.at(-1)!;
    const pinned = schedule.map((b) => (b.id === last.id ? { ...b, locked: true } : b));
    const r = dropBlock(pinned, { blockId: last.id, beforeId: w[1]!.id }, ctx(), again);
    const held = r.result.schedule.filter((b) => b.locked);
    expect(held).toHaveLength(1);
    expect(held[0]!.taskId).toBe(last.taskId);
    expect(held[0]!.start).toBeLessThan(last.start);
  });

  it('has a pinned block make way when there is no room ahead of it, and says which', () => {
    const { schedule } = plan();
    const w = today(schedule);
    // Pinned right behind what is on now, itself pinned: nothing fits between them.
    const pinned = schedule.map((b) => (b.id === w[0]!.id || (isWork(b) && b.start <= NOW && b.end > NOW) ? { ...b, locked: true } : b));
    const other = w.find((b) => b.taskId !== w[0]!.taskId && b.start > w[0]!.end)!;
    const r = dropBlock(pinned, { blockId: other.id, beforeId: w[0]!.id }, ctx(), again);
    expect(r).toMatchObject({ asked: true, pinned: true, pushed: { taskId: w[0]!.taskId, locked: true } });
    expect(r.pushed!.start).toBeGreaterThan(w[0]!.start);
    expect(beside(r.result.schedule, other.taskId!, w[0]!.taskId!)).toBe(true);
    expect(overlaps(r.result.schedule)).toBe(false);
  });

  it('refuses a block that is gone', () => {
    const { schedule } = plan();
    expect(() => dropBlock(schedule, { blockId: 'nope', afterId: today(schedule)[0]!.id }, ctx(), again)).toThrow(EditRefused);
  });
});

describe('swapOptions', () => {
  it('names each other quest once, and a quest with steps by its next step', () => {
    const { schedule } = plan();
    const math = today(schedule).find((b) => b.taskId === 'math') ?? schedule.find((b) => b.taskId === 'math')!;
    const ids = swapOptions(schedule, math.id, ctx()).map((o) => o.questId);
    expect(ids).not.toContain('math');
    expect(ids).toContain('photos');
    expect(ids).not.toContain('captions');
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('says why a quest cannot go there', () => {
    const { schedule } = plan();
    const late = today(schedule).at(-1)!;
    const t = tasks().map((x) => (x.id === 'email' ? { ...x, deadline: late.start } : x.id === 'chem' ? { ...x, notBefore: la(9, 0, 1) } : x));
    const why = Object.fromEntries(swapOptions(schedule, late.id, ctx({ tasks: t })).map((o) => [o.questId, o.why]));
    expect(why['email']).toBe('Due before this time');
    if (late.taskId !== 'chem') expect(why['chem']).toBe('Put off until later');
  });

  it('refuses the block the timer is running on, and one that has passed', () => {
    const { schedule } = plan();
    const b = today(schedule)[0]!;
    const during = b.start + 5 * MIN;
    expect(() => swapOptions(schedule, b.id, ctx({ now: during, timingQuestId: b.taskId! }))).toThrow(/timer is running/);
    expect(() => swapOptions(schedule, b.id, ctx({ now: b.end + MIN }))).toThrow(/already passed/);
  });
});

describe('swapQuest', () => {
  it('lands every swap at the block, pinned, and the quest it replaces keeps a time', () => {
    const { schedule } = plan();
    let tried = 0;
    for (const b of today(schedule)) {
      for (const o of swapOptions(schedule, b.id, ctx()).filter((x) => !x.why)) {
        const r = again(swapQuest(schedule, { blockId: b.id, questId: o.questId }, ctx()));
        const name = `${o.questId} into ${b.taskId}`;
        const into = r.schedule.find((x) => x.start === b.start && isWork(x));
        expect(into, name).toMatchObject({ taskId: o.questId, locked: true });
        expect((into!.end - into!.start) / MIN, name).toBe(o.minutes);
        expect(r.schedule.some((x) => x.taskId === b.taskId && x.end > NOW), name).toBe(true);
        expect(overlaps(r.schedule), name).toBe(false);
        tried += 1;
      }
    }
    expect(tried).toBeGreaterThan(20);
  });

  it('keeps what was worked in a block under way as its own record', () => {
    const { schedule } = plan();
    const b = today(schedule)[0]!;
    const now = b.start + 10 * MIN;
    const o = swapOptions(schedule, b.id, ctx({ now })).find((x) => !x.why)!;
    const out = swapQuest(schedule, { blockId: b.id, questId: o.questId }, ctx({ now, worked: () => true }));
    expect(out.some((x) => x.taskId === b.taskId && x.start === b.start && x.end === now)).toBe(true);
    expect(out.find((x) => x.id === b.id)).toMatchObject({ taskId: o.questId, start: now, locked: true });
  });

  it('refuses a quest that is not open, or already there', () => {
    const { schedule } = plan();
    const b = today(schedule)[0]!;
    expect(() => swapQuest(schedule, { blockId: b.id, questId: 'gone' }, ctx())).toThrow(/not open/);
    expect(() => swapQuest(schedule, { blockId: b.id, questId: b.taskId! }, ctx())).toThrow(EditRefused);
  });
});
