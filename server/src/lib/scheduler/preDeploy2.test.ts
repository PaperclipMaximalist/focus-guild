/**
 * The pre-deploy review of rounds 4 and 5 (2026-12-05, run wf_b04265a4-a06):
 * three faults that were new in those rounds and right in production.
 *   P1  a late quest's blocks all carried the name of its first step
 *   D1  a block dragged onto the one on now sat at the same time as it
 *   the "borrow" between two blocks of a quest grew a block over what lay
 *   between them (another quest's block, a break)
 * The plans are made the way the app makes them (getUserConfig).
 */
import { describe, expect, it } from 'vitest';
import { generateSchedule, replan } from './replan.js';
import { getUserConfig } from '../userConfig.js';
import { applyEdit } from './edits.js';
import { orderSteps } from './steps.js';
import type { Block, Task, UserConfig } from './types.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Saturday 5 Dec 2026 in Los Angeles. */
const LA = 480;
const la = (h: number, m = 0, day = 0) => Date.UTC(2026, 11, 5 + day, h + 8, m);
const app = (settings: Record<string, unknown> = {}): UserConfig => getUserConfig({ schedulerSettings: settings }, LA);

function task(id: string, o: Partial<Task> = {}): Task {
  return {
    id, name: id, remainingMin: 30, totalMin: o.remainingMin ?? 30, deadline: la(9, 0, 14), undated: true,
    tediousness: 0.4, cognitiveLoad: 0.5, importance: 0.5, setupCost: 0.3, minChunkMin: 15, maxChunkMin: 50,
    category: 'deep_work', preferredHour: null, dependencies: [], createdAt: la(8) - DAY, lastWorkedAt: null,
    status: 'pending', urgencyMultiplier: 1, ...o,
  };
}
const isWork = (b: Block) => b.type === 'work' && !!b.taskId;
const mins = (b: Block) => (b.end - b.start) / MIN;
const workOf = (s: Block[]) => s.filter(isWork).sort((a, b) => a.start - b.start);
const work = (id: string, taskId: string, start: number, min: number): Block => ({ id, start, end: start + min * MIN, type: 'work', taskId, locked: false, note: null });
const minutesOf = (s: Block[], id: string) => workOf(s).filter((b) => b.taskId === id).reduce((m, b) => m + mins(b), 0);
/** Pairs of blocks ahead of `now` that hold the same minute (work on work, or work inside a break or fixed time). */
const clashes = (s: Block[], now: number) => {
  const ahead = s.filter((b) => b.end > now).sort((a, b) => a.start - b.start);
  const out: string[] = [];
  for (let i = 0; i < ahead.length; i += 1) {
    for (let j = i + 1; j < ahead.length; j += 1) {
      const a = ahead[i]!;
      const b = ahead[j]!;
      if (b.start >= a.end) break;
      if (isWork(a) || isWork(b)) out.push(`${a.taskId ?? a.type} ${new Date(a.start).toISOString()}-${new Date(a.end).toISOString()} x ${b.taskId ?? b.type} ${new Date(b.start).toISOString()}`);
    }
  }
  return out;
};

describe('P1: a late quest with steps is cut into its steps, like one that is on time', () => {
  // "Late essay", due three days ago: Outline 20, Draft 300, Edit 10.
  const steps = (deadline: number): Task[] =>
    ([['Outline', 20], ['Draft', 300], ['Edit', 10]] as Array<[string, number]>).map(([id, m], i) =>
      task(id, { remainingMin: m, totalMin: m, parentId: 'essay', deadline, undated: false, minChunkMin: Math.min(25, m), createdAt: la(8) - 5 * DAY + i * 1000 }),
    );
  const now = la(9, 30);

  it('the first plan gives the Draft its time: not five and a half hours of "Outline"', () => {
    const { schedule } = generateSchedule(steps(la(17, 0, -3)), [], app(), now);
    expect(minutesOf(schedule, 'Outline') + minutesOf(schedule, 'Draft') + minutesOf(schedule, 'Edit')).toBe(330);
    // The cut may move a step's end by up to 25 minutes (S5.6); never the whole quest under one step.
    expect(minutesOf(schedule, 'Outline')).toBeLessThanOrEqual(45);
    expect(minutesOf(schedule, 'Draft')).toBeGreaterThanOrEqual(275);
    // In list order: no Draft block before the Outline's.
    const order = workOf(schedule).map((b) => b.taskId);
    expect(order.indexOf('Outline')).toBe(0);
    expect(clashes(schedule, now)).toEqual([]);
  });

  it('the same as the quest due in three days, step for step', () => {
    const late = generateSchedule(steps(la(17, 0, -3)), [], app(), now).schedule;
    const onTime = generateSchedule(steps(la(17, 0, 3)), [], app(), now).schedule;
    for (const id of ['Outline', 'Draft', 'Edit']) expect(minutesOf(late, id), id).toBe(minutesOf(onTime, id));
  });

  it('a re-plan and a re-fit keep the steps', () => {
    const tasks = steps(la(17, 0, -3));
    const first = generateSchedule(tasks, [], app(), now).schedule;
    for (const options of [{}, { refit: true }]) {
      const { schedule } = replan(first, tasks, app(), now + 2 * MIN, options);
      expect(minutesOf(schedule, 'Draft'), JSON.stringify(options)).toBeGreaterThanOrEqual(275);
      expect(minutesOf(schedule, 'Outline'), JSON.stringify(options)).toBeLessThanOrEqual(45);
    }
  });

  it('with the first step ticked, the blocks are the Draft\'s, then the Edit\'s', () => {
    const tasks = steps(la(17, 0, -3)).map((t) => (t.id === 'Outline' ? { ...t, status: 'done' as const, remainingMin: 0 } : t));
    const { schedule } = generateSchedule(tasks, [], app(), now);
    expect(minutesOf(schedule, 'Outline')).toBe(0);
    expect(minutesOf(schedule, 'Draft')).toBeGreaterThanOrEqual(275);
  });
});

describe('D1: a block dragged onto the one that is on now does not sit at the same time as it', () => {
  // 11:16: Read chapter 11:17-12:02 (begun, nobody timed it), Email Dana 12:07-12:22.
  const tasks = () => [task('read', { remainingMin: 45, totalMin: 45 }), task('email', { remainingMin: 15, totalMin: 15 })];
  const planned = () => [work('blk-1', 'read', la(11, 17), 45), work('blk-2', 'email', la(12, 7), 15)];
  const now = la(11, 18);

  it('the drag puts the email first and the chapter after it, one after the other', () => {
    const dragged = applyEdit(planned(), { kind: 'reorder_block', blockId: 'blk-2', beforeId: 'blk-1' }, now);
    const { schedule } = replan(dragged, tasks(), app(), now);
    expect(clashes(schedule, now)).toEqual([]);
    const [a, b] = workOf(schedule);
    expect(a!.taskId).toBe('email');
    expect(b!.taskId).toBe('read');
    expect(b!.start).toBeGreaterThanOrEqual(a!.end);
    expect(minutesOf(schedule, 'read')).toBe(45);
    expect(minutesOf(schedule, 'email')).toBe(15);
    // The next re-plan, two minutes on, keeps them apart.
    const again = replan(schedule, tasks(), app(), now + 2 * MIN).schedule;
    expect(clashes(again, now + 2 * MIN)).toEqual([]);
    expect(workOf(again).map((x) => x.taskId)).toEqual(['email', 'read']);
  });

  it('with no drag the block on now still keeps its place (W5.1)', () => {
    const { schedule } = replan(planned(), tasks(), app(), now);
    const read = workOf(schedule).find((b) => b.taskId === 'read')!;
    expect([read.start, read.end]).toEqual([la(11, 17), la(12, 2)]);
    expect(clashes(schedule, now)).toEqual([]);
  });

  // The check of the fixes (run wf_acfc2f24-a2d, L1): the same drag while the block on now is
  // being timed, was timed, or is pinned. The dragged block is not kept "on now" on top of it:
  // it moves whole to now and is laid out after the sitting or the pin.
  describe('the block on now is being timed, was timed, or is pinned', () => {
    const at = la(11, 23); // six minutes into the chapter
    /** The route hands the running timer over as the last minute worked; a stopped timer as its logged span. */
    const spans = {
      timed: (now: number) => ({ worked: [{ taskId: 'read', start: now - MIN, end: now }] }),
      logged: (now: number) => ({ worked: [{ taskId: 'read', start: la(11, 17), end: now }] }),
      pinned: () => ({}),
    };
    const plannedWith = (pin: boolean) => planned().map((b) => (pin && b.id === 'blk-1' ? { ...b, locked: true } : b));

    for (const mode of ['timed', 'logged', 'pinned'] as const) {
      for (const where of ['beforeId', 'afterId'] as const) {
        it(`${mode}, the email dropped ${where === 'beforeId' ? 'before' : 'after'} it: no two blocks at one time, the email whole after it`, () => {
          const dragged = applyEdit(plannedWith(mode === 'pinned'), { kind: 'reorder_block', blockId: 'blk-2', [where]: 'blk-1' } as Parameters<typeof applyEdit>[1], at);
          let { schedule } = replan(dragged, tasks(), app(), at, spans[mode](at));
          expect(clashes(schedule, at)).toEqual([]);
          const ahead = workOf(schedule).filter((b) => b.end > at);
          const email = ahead.filter((b) => b.taskId === 'email');
          // All of the email is ahead of now, in one piece, after the block the member is in.
          expect(email.map(mins)).toEqual([15]);
          expect(email[0]!.start).toBeGreaterThanOrEqual(at);
          expect(ahead[0]!.taskId).toBe('read');
          // The next re-plans, three and nine minutes on, keep them apart.
          for (const later of [at + 3 * MIN, at + 9 * MIN]) {
            schedule = replan(schedule, tasks(), app(), later, spans[mode](later)).schedule;
            expect(clashes(schedule, later), `re-plan at +${(later - at) / MIN}`).toEqual([]);
            expect(workOf(schedule).filter((b) => b.end > later && b.taskId === 'email').map(mins)).toEqual([15]);
          }
        });
      }
    }

    it('a sitting under way with no drag is cut to now, as before', () => {
      const { schedule } = replan(planned(), tasks(), app(), at, spans.timed(at));
      const read = workOf(schedule).filter((b) => b.taskId === 'read' && b.end > at);
      // From now to its old end; the six minutes behind now, which nobody logged, are planned again later.
      expect([read[0]!.start, read[0]!.end]).toEqual([at, la(12, 2)]);
      expect(read.reduce((m, b) => m + mins(b), 0)).toBe(45);
      expect(clashes(schedule, at)).toEqual([]);
    });
  });
});

describe('the borrow between two blocks of a quest leaves alone what lies between them', () => {
  // Steps a (60) and b (15) of one quest: a block of 60 at 12:15 and one of 15 at 13:30,
  // 15 minutes apart. The short one borrows 10 minutes from the long one (so it is 25),
  // which moves its start to 13:20.
  const t = (id: string, rem: number, at: number) => task(id, { remainingMin: rem, totalMin: rem, parentId: 'p', createdAt: at, deadline: la(23), undated: false });
  const steps = () => [t('a', 60, 1), t('b', 15, 2)];
  const mine = () => [work('x1', 'a', la(12, 15), 60), work('x2', 'a', la(13, 30), 15)];
  const mint = () => {
    let n = 0;
    return (p: Omit<Block, 'id'>): Block => ({ ...p, id: `m${(n += 1)}` });
  };
  const over = (blocks: Block[], other: Block) => blocks.filter((b) => b.start < other.end && b.end > other.start);

  it('with nothing between them the short block borrows, as before', () => {
    const out = orderSteps(mine(), steps(), la(12), mint());
    expect(out.reduce((m, b) => m + mins(b), 0)).toBe(75);
    expect(out.some((b) => b.start === la(13, 20))).toBe(true);
  });

  it('a 5-minute quest in the gap: nothing grows over it', () => {
    const water = work('w', 'water', la(13, 20), 5);
    // The old call (the quest's own blocks only) grew a block over it.
    expect(over(orderSteps(mine(), steps(), la(12), mint()), water).length).toBeGreaterThan(0);
    const out = orderSteps(mine(), steps(), la(12), mint(), undefined, undefined, [...mine(), water]);
    expect(over(out, water)).toEqual([]);
    expect(out.reduce((m, b) => m + mins(b), 0)).toBe(75);
  });

  it('a break in the gap: no work inside it', () => {
    const rest: Block = { id: 'br', start: la(13, 15), end: la(13, 30), type: 'break', taskId: null, locked: false, note: null };
    const out = orderSteps(mine(), steps(), la(12), mint(), undefined, undefined, [...mine(), rest]);
    expect(over(out, rest)).toEqual([]);
  });

  it('whole plans with steps, small quests and short breaks hold no two blocks at one time', () => {
    // The reviewer's two members: default rests with 5-minute quests, and a 15-minute long break.
    const now = la(9, 5);
    const slides = ([['Outline', 60], ['Build', 60], ['Rehearse', 20]] as Array<[string, number]>).map(([id, m], i) =>
      task(id, { remainingMin: m, totalMin: m, parentId: 'slides', deadline: la(18), undated: false, minChunkMin: Math.min(25, m), createdAt: la(8) - DAY + i * 1000 }),
    );
    const small = [
      task('Call bank', { remainingMin: 5, totalMin: 5 }),
      task('Water plants', { remainingMin: 5, totalMin: 5 }),
      task('Budget', { remainingMin: 60, totalMin: 60 }),
      task('Reading', { remainingMin: 45, totalMin: 45 }),
    ];
    for (const settings of [{}, { breakMin: 15 }, { breakMin: 10 }, { gapMin: 10 }]) {
      for (const at of [now, la(11, 40), la(13, 10)]) {
        const cfg = app(settings);
        const first = generateSchedule([...slides, ...small], [], cfg, at).schedule;
        expect(clashes(first, at), `${JSON.stringify(settings)} first plan at ${new Date(at).toISOString()}`).toEqual([]);
        const again = replan(first, [...slides, ...small], cfg, at + 3 * MIN).schedule;
        expect(clashes(again, at + 3 * MIN), `${JSON.stringify(settings)} re-plan`).toEqual([]);
      }
    }
  });
});
