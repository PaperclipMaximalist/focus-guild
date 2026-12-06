/**
 * The summary of today (round 3): the same window as the time available, so
 * the night before the working day is never "free" (W3.1, S3.2, X3.2), and
 * the minutes logged today (R3.2, contract 2).
 */
import { describe, expect, it } from 'vitest';
import { getUserConfig } from '../userConfig.js';
import { windowStart } from './available.js';
import { doneMinutes, loggedMinutes, minutesInside, smallestSitting, todaySummary } from './todaySummary.js';
import type { Block, Task } from './types.js';

const TZ = 480;
/** Friday 4 December 2026 at `h` o'clock in Los Angeles, as UTC ms. */
const la = (h: number, m = 0) => Date.UTC(2026, 11, 4, h + 8, m);

const task = (id: string, over: Partial<Task> = {}): Task => ({
  id, name: id, remainingMin: 600, totalMin: 600, deadline: la(24 * 4), tediousness: 0.4, cognitiveLoad: 0.5, importance: 0.5,
  setupCost: 0.3, minChunkMin: 15, maxChunkMin: 50, category: 'deep_work', preferredHour: null, dependencies: [],
  createdAt: la(0), lastWorkedAt: null, status: 'pending', urgencyMultiplier: 1, ...over,
});
const block = (taskId: string, start: number, end: number): Block => ({ id: `${taskId}@${start}`, start, end, type: 'work', taskId, locked: false, note: null });

const hours = { workingHours: { startHour: 9, endHour: 18 } };

describe('summary.today counts the window that starts at the working day (W3.1)', () => {
  it('at 01:00 with the slider set to 12:00, only 09:00 to 12:00 counts: the night is not open time', () => {
    const cfg = getUserConfig({ schedulerSettings: { ...hours, availableUntil: new Date(la(12)).toISOString() } }, TZ);
    const now = la(1);
    const from = windowStart(now, TZ, cfg.workingHours);
    const plan = [block('a', la(9), la(10)), block('a', la(10, 5), la(11))];
    const s = todaySummary(plan, [task('a')], cfg, now, { from });
    expect(s.availableMin).toBe(180);
    expect(s.plannedMin).toBe(115);
    // 11:00 to 12:00 is open (less the gap after the last block), never 01:00 to 09:00.
    expect(s.openMin).toBeLessThanOrEqual(60);
    expect(s.openMin).toBeGreaterThan(0);
  });

  it('without the window start the night would be counted: that was the bug', () => {
    const cfg = getUserConfig({ schedulerSettings: { ...hours, availableUntil: new Date(la(12)).toISOString() } }, TZ);
    const s = todaySummary([], [task('a')], cfg, la(1));
    expect(s.availableMin).toBe(11 * 60);
  });

  it('with no slider at 01:00 it is the working hours, 9 hours', () => {
    const cfg = getUserConfig({ schedulerSettings: hours }, TZ);
    const s = todaySummary([], [task('a')], cfg, la(1), { from: windowStart(la(1), TZ, cfg.workingHours) });
    expect(s).toMatchObject({ availableMin: 540, plannedMin: 0, canFill: true, loggedMin: 0 });
    // All of it open, less the meal the planner keeps free.
    expect(s.openMin).toBeGreaterThan(420);
    expect(s.openMin).toBeLessThanOrEqual(540);
  });

  it('a busy night block before 9:00 does not count as planned or open', () => {
    const cfg = getUserConfig({ schedulerSettings: { ...hours, availableUntil: new Date(la(12)).toISOString() } }, TZ);
    const s = todaySummary([block('a', la(2), la(3))], [task('a')], cfg, la(1), { from: la(9) });
    expect(s.plannedMin).toBe(0);
    expect(s.availableMin).toBe(180);
  });

  it('carries loggedMin, also on a day off, and the old boolean form still works', () => {
    const cfg = getUserConfig({ schedulerSettings: hours }, TZ);
    expect(todaySummary([], [], cfg, la(10), { dayOff: true, loggedMin: 25 })).toMatchObject({ dayOff: true, availableMin: 0, loggedMin: 25 });
    expect(todaySummary([], [], cfg, la(10), true)).toMatchObject({ dayOff: true, loggedMin: 0 });
    expect(todaySummary([], [task('a')], cfg, la(10), { loggedMin: 40.4 }).loggedMin).toBe(40);
  });
});

describe('loggedMinutes: the minutes in focus and hour rows', () => {
  it('adds data.minutes, skipping what cannot be read', () => {
    expect(loggedMinutes([{ data: { minutes: 25 } }, { data: { minutes: 40, note: 'x' } }, { data: null }, { data: { minutes: 'x' } }, { data: { minutes: -5 } }, { data: 3 }])).toBe(65);
    expect(loggedMinutes([])).toBe(0);
  });
});

const fixed = (id: string, start: number, end: number): Block => ({ id, start, end, type: 'fixed', taskId: null, locked: false, note: 'Busy: Lecture' });

describe('round 4: open time is time the planner would really fill (X4.4, W4.5)', () => {
  it('a 20-minute hole before a lecture is not offered, so the fill card does not promise what it cannot add', async () => {
    // 11:32 with the day planned to 12:40, a lecture 13:00-18:00: 20 minutes left before it.
    const cfg = getUserConfig({ schedulerSettings: hours }, TZ);
    const now = la(11, 32);
    const plan = [block('a', la(11, 35), la(12, 35)), fixed('lec', la(13), la(18))];
    const s = todaySummary(plan, [task('a'), task('b', { remainingMin: 300 })], cfg, now);
    expect(s.waitingMin).toBeGreaterThan(15);
    expect(s.openMin).toBe(0);
    expect(s.canFill).toBe(false);
    expect(s.limit).toBeNull();
  });

  it('two free hours and waiting High quests: open, canFill, and the reason the plan left them open', async () => {
    const cfg = getUserConfig({ schedulerSettings: hours }, TZ);
    const now = la(11);
    // Planned 11:00-14:00 (lunch left alone by the planner), free 14:05-16:00, a lecture 16:00-18:00.
    const plan = [block('a', la(11), la(14)), fixed('lec', la(16), la(18))];
    const waiting = [task('a', { remainingMin: 180 }), task('h', { remainingMin: 120, priorityTier: 'HIGH' } as Partial<Task>)];
    const s = todaySummary(plan, waiting, cfg, now, { energyLevel: 4 });
    expect(s.openMin).toBeGreaterThanOrEqual(100);
    expect(s.canFill).toBe(true);
    expect(s.limit).toBe('held');
    // Round 5B: the energy check never limits today, so a low one reads 'held' too.
    expect(todaySummary(plan, waiting, cfg, now, { energyLevel: 3 }).limit).toBe('held');
    expect(todaySummary(plan, waiting, cfg, now, { energyLevel: 1 }).limit).toBe('held');
    expect(todaySummary(plan, waiting, cfg, now, {}).limit).toBe('held');
    // Nothing waiting: room, but no reason to say anything.
    expect(todaySummary(plan, [task('a', { remainingMin: 180 })], cfg, now, { energyLevel: 2 })).toMatchObject({ canFill: false, limit: null });
  });

  it('an interval counts only when it holds the smallest sitting with a rest either side', () => {
    const cfg = getUserConfig({ schedulerSettings: { ...hours, gapMin: 10 } }, TZ);
    const now = la(15);
    // Free 15:00-15:40 (40 min) then a lecture to the end of the day.
    const plan = [fixed('lec', la(15, 40), la(18))];
    // 25 + 2 x 10 = 45 > 40: not open.
    expect(todaySummary(plan, [task('a')], cfg, now).openMin).toBe(0);
    // A 15-minute quest goes in whole: 15 + 20 = 35 <= 40.
    expect(todaySummary(plan, [task('s', { remainingMin: 15, totalMin: 15 })], cfg, now).openMin).toBe(40);
    expect(smallestSitting([])).toBe(25);
    expect(smallestSitting([{ task: task('s', { remainingMin: 8 }), left: 8 }])).toBe(15);
  });
});

describe('round 4: busy, done and goal minutes (contract 3, S4.5, N4.8, W4.3)', () => {
  it('busyMin is the fixed time inside the window, overlaps once, nothing outside it', () => {
    const cfg = getUserConfig({ schedulerSettings: hours }, TZ);
    const plan = [fixed('lec', la(13), la(15)), fixed('meet', la(14), la(15, 30)), fixed('eve', la(19), la(20)), block('a', la(10), la(11))];
    const s = todaySummary(plan, [task('a')], cfg, la(10));
    expect(s.busyMin).toBe(150);
    expect(s.availableMin).toBe(480);
    expect(minutesInside([{ start: 0, end: 10 * 60_000 }], 5 * 60_000, 20 * 60_000)).toBe(5);
  });

  it('goalMin is doneMin plus the open work of today at its whole length (round 5); passed time never counts as done', () => {
    const cfg = getUserConfig({ schedulerSettings: hours }, TZ);
    const plan = [block('a', la(9), la(10)), block('a', la(12), la(13)), block('b', la(14), la(14, 30))];
    const s = todaySummary(plan, [task('a'), task('b')], cfg, la(11), { doneMin: 40 });
    // plannedMin keeps its meaning: the work ahead.
    expect(s.plannedMin).toBe(90);
    // The 9:00 block of the open quest a was missed: it stays in the goal (R5.2).
    expect(s).toMatchObject({ doneMin: 40, goalMin: 40 + 60 + 60 + 30 });
    // After hours and on a day off the pair still answers.
    expect(todaySummary(plan, [], cfg, la(20), { doneMin: 40 })).toMatchObject({ doneMin: 40, goalMin: 40 });
    expect(todaySummary(plan, [], cfg, la(12), { dayOff: true, doneMin: 25 })).toMatchObject({ doneMin: 25, goalMin: 25, busyMin: 0, limit: null });
  });

  it('doneMinutes: estimate or logged time, whichever is more; a step inside its finished quest; loose time on open quests', () => {
    const rows = [
      { id: 'email', parentId: null, estimatedMinutes: 30, completedToday: true },
      { id: 'slides', parentId: null, estimatedMinutes: 30, completedToday: true },
      { id: 'essay', parentId: null, estimatedMinutes: 120, completedToday: false },
      { id: 'report', parentId: null, estimatedMinutes: 90, completedToday: true },
      { id: 'report-s1', parentId: 'report', estimatedMinutes: 30, completedToday: true },
      { id: 'thesis', parentId: null, estimatedMinutes: 300, completedToday: false },
      { id: 'thesis-s1', parentId: 'thesis', estimatedMinutes: 40, completedToday: true },
      { id: 'piano', parentId: null, estimatedMinutes: 0, completedToday: false },
    ];
    const logged = new Map([['slides', 45], ['essay', 20], ['report-s1', 50], ['report', 50], ['thesis-s1', 10], ['piano', 30], ['gone', 5]]);
    // email 30 + slides 45 + report max(90, 100) + thesis step 40 + essay 20 + piano 30 + gone 5
    expect(doneMinutes(rows, logged)).toBe(30 + 45 + 100 + 40 + 20 + 30 + 5);
    expect(doneMinutes([], new Map())).toBe(0);
    // A routine ticked today counts at its length.
    expect(doneMinutes([{ id: 'walk', parentId: null, estimatedMinutes: 20, completedToday: true }], new Map())).toBe(20);
  });
});

describe('round 5: the work goal does not shrink with the clock or a missed block (R5.2, W5.10)', () => {
  const cfg = getUserConfig({ schedulerSettings: hours }, TZ);
  const tasks = () => [task('invoice', { remainingMin: 20 }), task('email', { remainingMin: 30 }), task('essay', { remainingMin: 120 })];
  // 14:06-14:26 invoice, 14:30-15:00 email, 15:10-16:10 essay; 30 minutes done today.
  const plan = () => [block('invoice', la(14, 6), la(14, 26)), block('email', la(14, 30), la(15)), block('essay', la(15, 10), la(16, 10))];

  it('a missed, unworked block keeps goalMin', () => {
    const at14 = todaySummary(plan(), tasks(), cfg, la(14, 5), { doneMin: 30 });
    expect(at14.goalMin).toBe(30 + 20 + 30 + 60);
    const later = todaySummary(plan(), tasks(), cfg, la(14, 37), { doneMin: 30 });
    expect(later.goalMin).toBe(at14.goalMin);
    // Passed time still never counts as done, and plannedMin is the work ahead.
    expect(later.doneMin).toBe(30);
    expect(later.plannedMin).toBe(23 + 60);
    // Also after hours: the day does not end with the missed work forgotten.
    expect(todaySummary(plan(), tasks(), cfg, la(20), { doneMin: 30 }).goalMin).toBe(at14.goalMin);
  });

  it('goalMin is the same at 14:34 and 14:35, with a block on now and unstarted', () => {
    const a = todaySummary(plan(), tasks(), cfg, la(14, 34), { doneMin: 30 });
    const b = todaySummary(plan(), tasks(), cfg, la(14, 35), { doneMin: 30 });
    expect(a.plannedMin).toBe(b.plannedMin + 1);
    expect(a.goalMin).toBe(b.goalMin);
    expect(a.goalMin).toBe(140);
  });

  it('a block moved whole to now gives the same goal; a missed block placed again counts once', () => {
    const before = todaySummary(plan(), tasks(), cfg, la(14, 34), { doneMin: 30 }).goalMin;
    // The email block (14:30-15:00) moved whole to 14:34.
    const moved = [block('invoice', la(14, 6), la(14, 26)), block('email', la(14, 34), la(15, 4)), block('essay', la(15, 14), la(16, 14))];
    expect(todaySummary(moved, tasks(), cfg, la(14, 34), { doneMin: 30 }).goalMin).toBe(before);
    // The missed invoice block stays in the plan and a re-plan placed it again at 16:20.
    const again = [...moved, block('invoice', la(16, 20), la(16, 40))];
    expect(todaySummary(again, tasks(), cfg, la(14, 34), { doneMin: 30 }).goalMin).toBe(before);
  });

  it('logged minutes are not counted twice; done quests and other days are left out', () => {
    // 10 minutes of the email were worked (in doneMin): its quest has 20 left,
    // its worked part stays behind as a block of its own and 20 are ahead.
    const worked = [block('email', la(14, 30), la(14, 40)), block('email', la(14, 40), la(15)), block('essay', la(15, 10), la(16, 10))];
    const s = todaySummary(worked, [task('email', { remainingMin: 20 }), task('essay', { remainingMin: 120 })], cfg, la(14, 40), { doneMin: 10 });
    expect(s.goalMin).toBe(10 + 20 + 60);
    const withDone = todaySummary(plan(), [task('invoice', { status: 'done' }), task('email', { remainingMin: 30 }), task('essay', { remainingMin: 120 })], cfg, la(14, 5), { doneMin: 50 });
    expect(withDone.goalMin).toBe(50 + 30 + 60);
    const tomorrow = [...plan(), block('essay', la(24 + 9), la(24 + 10))];
    expect(todaySummary(tomorrow, tasks(), cfg, la(14, 5), { doneMin: 30 }).goalMin).toBe(140);
  });
});

describe('round 5B: never "energy"; a fill is offered only when it would add work', () => {
  const cfg = getUserConfig({ schedulerSettings: hours }, TZ);
  // At 09:25 an essay of 4 hours due at 12:00: 2h 15m placed before noon, 1h 45m short.
  const now = la(9, 25);
  const essay = (over: Partial<Task> = {}) => task('essay', { remainingMin: 240, totalMin: 240, deadline: la(12), ...over });
  const plan = () => [block('essay', la(9, 25), la(10, 15)), block('essay', la(10, 20), la(11, 45))];

  it('the part of a quest due later today that does not fit before its deadline is a shortfall, not waiting work', () => {
    const s = todaySummary(plan(), [essay()], cfg, now, { energyLevel: 2 });
    expect(s.plannedMin).toBe(135);
    expect(s.openMin).toBeGreaterThan(100);
    expect(s).toMatchObject({ waitingMin: 0, canFill: false, limit: null });
    // Due tonight, after the working hours: still today, still nowhere to put it.
    expect(todaySummary(plan(), [essay({ deadline: la(21) })], cfg, now)).toMatchObject({ waitingMin: 0, canFill: false });
  });

  it('once the deadline has passed the quest is late and its minutes wait again, so a fill can add them', () => {
    // 12:05, nothing ahead of now: the late 1h 45m counts.
    const late = todaySummary([], [essay({ remainingMin: 105 })], cfg, la(12, 5));
    expect(late).toMatchObject({ waitingMin: 105, canFill: true, limit: 'held' });
    // The planner's own late stand-in (deadline moved to the end of today, `late`) counts the same.
    const standIn = todaySummary([], [essay({ remainingMin: 105, deadline: la(18), late: true })], cfg, la(12, 5));
    expect(standIn).toMatchObject({ waitingMin: 105, canFill: true });
  });

  it('other waiting work counts as before: a quest with no date and one due tomorrow', () => {
    const undated = task('reading', { remainingMin: 60, totalMin: 60, undated: true });
    const tomorrow = task('report', { remainingMin: 90, totalMin: 90, deadline: la(24 + 17) });
    const s = todaySummary(plan(), [essay(), undated, tomorrow], cfg, now, { energyLevel: 2 });
    expect(s).toMatchObject({ waitingMin: 150, canFill: true, limit: 'held' });
  });

  it('a quest done in one go that is longer than any free stretch left today does not wait: a fill could not place it', () => {
    // 10:38, nothing planned: 7h 22m to 18:00. A 9-hour quest in one go fits nowhere today.
    const at = la(10, 38);
    const long = task('thesis', { remainingMin: 540, totalMin: 540, oneGo: true, undated: true });
    expect(todaySummary([], [long], cfg, at)).toMatchObject({ waitingMin: 0, canFill: false, limit: null });
    // One that fits the stretch still waits, and so does other work next to the long one.
    const fits = task('call', { remainingMin: 120, totalMin: 120, oneGo: true, undated: true });
    expect(todaySummary([], [fits], cfg, at)).toMatchObject({ waitingMin: 120, canFill: true, limit: 'held' });
    const other = task('reading', { remainingMin: 60, totalMin: 60, undated: true });
    expect(todaySummary([], [long, other], cfg, at)).toMatchObject({ waitingMin: 60, canFill: true });
    // Split work of the same length waits as before: a part of it fits.
    expect(todaySummary([], [task('thesis', { remainingMin: 540, totalMin: 540, undated: true })], cfg, at)).toMatchObject({ waitingMin: 540, canFill: true });
  });

  it('a block that has begun counts whole: the minutes behind it are not work waiting (pre-deploy review, M1)', () => {
    // Read chapter 11:24-12:09, nobody timed it; the planner keeps it whole (W5.1). At 11:39, 15 minutes in:
    const read = task('read', { remainingMin: 45, totalMin: 45, undated: true });
    const plan = [block('read', la(11, 24), la(12, 9))];
    for (const at of [la(11, 31), la(11, 39), la(11, 55)]) {
      expect(todaySummary(plan, [read], cfg, at), String(at)).toMatchObject({ waitingMin: 0, canFill: false, limit: null });
    }
    // What is planned from now on is still only the part ahead.
    expect(todaySummary(plan, [read], cfg, la(11, 39)).plannedMin).toBe(30);
    // A quest with more left than the block holds still waits for the rest.
    const long = task('read', { remainingMin: 105, totalMin: 105, undated: true });
    expect(todaySummary(plan, [long], cfg, la(11, 39))).toMatchObject({ waitingMin: 60, canFill: true });
  });

  it('minutes pinned to a later day do not wait: a fill leaves a pinned block where it is', () => {
    const at = la(10, 38);
    const reading = task('reading', { remainingMin: 60, totalMin: 60, undated: true });
    const tomorrow = block('reading', la(24 + 9), la(24 + 10));
    expect(todaySummary([{ ...tomorrow, locked: true }], [reading], cfg, at)).toMatchObject({ waitingMin: 0, canFill: false, limit: null });
    // The same block not pinned can come into today.
    expect(todaySummary([tomorrow], [reading], cfg, at)).toMatchObject({ waitingMin: 60, canFill: true, limit: 'held' });
    // Only the pinned part is left out.
    const more = task('reading', { remainingMin: 90, totalMin: 90, undated: true });
    expect(todaySummary([{ ...tomorrow, locked: true }], [more], cfg, at)).toMatchObject({ waitingMin: 30, canFill: true });
    // Read back without the quests: the pinned block is not counted either.
    expect(todaySummary([{ ...tomorrow, locked: true }], [], cfg, at).waitingMin).toBe(0);
    expect(todaySummary([tomorrow], [], cfg, at).waitingMin).toBe(60);
  });
});
