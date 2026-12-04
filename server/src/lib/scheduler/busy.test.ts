/**
 * Busy times (round 2; SD3, WD6): "I am busy 10:00 to 11:00", once or every
 * Monday and Wednesday. They become fixed blocks in the member's own time,
 * and nothing is planned over them.
 */
import { describe, expect, it } from 'vitest';
import { busyBlocks, busyIdOf, readBusy, readWorkDays, withoutPast, type BusyEntry } from './busy.js';
import { blockToRow, rowToBlock } from './persistence.js';
import { generateSchedule, replan } from './replan.js';
import { placeDailyFillers, type DailyFiller } from './dailyFiller.js';
import { refreshRoutines } from './routinePlan.js';
import { questsToTasks, type QuestLike } from './adapter.js';
import { getUserConfig } from '../userConfig.js';
import { dayKey, userHourOf } from './tz.js';
import { isCalendarBlock } from '../calendar/ics.js';
import type { Block } from './types.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const weekly: BusyEntry = { id: 'lec', title: 'Lecture', startMin: 10 * 60, endMin: 11 * 60, days: [1, 3] }; // Mon, Wed 10–11
const weekdayOf = (t: number, tz: number) => new Date(t - tz * MIN).getUTCDay();

describe('busyBlocks: a weekly entry lands on the right days, in the member\'s time', () => {
  // Thursday 3 December 2026, 09:00 local, for a member west and one east of UTC.
  for (const [name, tz] of [['Pacific (west of UTC)', 480], ['Tokyo (east of UTC)', -540], ['UTC', 0]] as const) {
    it(`Mondays and Wednesdays 10:00–11:00 local, ${name}`, () => {
      const now = Date.UTC(2026, 11, 3, 9) + tz * MIN;
      const blocks = busyBlocks([weekly], now, 7, tz);
      // Mon 7 and Wed 9 December, nothing else within the week.
      expect(blocks.map((b) => dayKey(b.start, tz))).toEqual(['2026-12-07', '2026-12-09']);
      for (const b of blocks) {
        expect([1, 3]).toContain(weekdayOf(b.start, tz));
        expect(userHourOf(b.start, tz)).toBe(10);
        expect(b.end - b.start).toBe(HOUR);
        expect(b).toMatchObject({ type: 'fixed', locked: true, taskId: null, note: 'Calendar: Lecture' });
        // To the planner and the plan feed it is a calendar block.
        expect(isCalendarBlock(b)).toBe(true);
        expect(busyIdOf(b.id)).toBe('lec');
      }
    });
  }

  it('a one-off entry is on its own date only; one already over is left out', () => {
    const tz = 300;
    const now = Date.UTC(2026, 11, 3, 15) + tz * MIN; // Thu 15:00 local
    const today: BusyEntry = { id: 'm1', title: 'Dentist', startMin: 16 * 60, endMin: 17 * 60, date: '2026-12-03' };
    const gone: BusyEntry = { id: 'm2', title: 'Standup', startMin: 9 * 60, endMin: 9 * 60 + 15, date: '2026-12-03' };
    const blocks = busyBlocks([today, gone], now, 7, tz);
    expect(blocks.map((b) => b.id)).toEqual(['busy:m1:2026-12-03']);
    expect(userHourOf(blocks[0]!.start, tz)).toBe(16);
  });

  it('the same inputs give the same ids, so a re-plan finds the same blocks', () => {
    const now = Date.UTC(2026, 11, 3, 17);
    expect(busyBlocks([weekly], now, 7, 480)).toEqual(busyBlocks([weekly], now + 5 * MIN, 7, 480));
  });
});

describe('reading the stored list', () => {
  it('keeps sound entries, drops broken ones, names an unnamed one "Busy"', () => {
    const stored = {
      busy: [
        { id: 'a', title: '  ', startMin: 60, endMin: 120, date: '2026-12-04' },
        { id: 'b', title: 'Both', startMin: 60, endMin: 120, date: '2026-12-04', days: [1] },
        { id: 'c', title: 'Backwards', startMin: 120, endMin: 60, days: [1] },
        { id: 'd', title: 'No day', startMin: 60, endMin: 120 },
        { id: 'e', title: 'Bad date', startMin: 60, endMin: 120, date: '2026-02-31' },
        { id: 'f', title: 'Shift', startMin: 0, endMin: 1440, days: [6, 6, 0] },
      ],
    };
    expect(readBusy(stored)).toEqual([
      { id: 'a', title: 'Busy', startMin: 60, endMin: 120, date: '2026-12-04' },
      { id: 'f', title: 'Shift', startMin: 0, endMin: 1440, days: [0, 6] },
    ]);
    expect(readBusy(null)).toEqual([]);
    expect(readBusy({ busy: 'nope' })).toEqual([]);
  });

  it('dated entries whose day is gone are dropped on the next write', () => {
    const list: BusyEntry[] = [
      { id: 'old', title: 'Old', startMin: 60, endMin: 120, date: '2026-12-01' },
      { id: 'now', title: 'Now', startMin: 60, endMin: 120, date: '2026-12-03' },
      weekly,
    ];
    expect(withoutPast(list, '2026-12-03').map((e) => e.id)).toEqual(['now', 'lec']);
  });

  it('workDays: unset or all seven is every day; anything else is those days', () => {
    expect(readWorkDays({})).toBeUndefined();
    expect(readWorkDays({ workDays: [0, 1, 2, 3, 4, 5, 6] })).toBeUndefined();
    expect(readWorkDays({ workDays: [5, 1, 2, 3, 4, 9, 1] })).toEqual([1, 2, 3, 4, 5]);
  });

  it('a busy block keeps its id through the database (Remove still works after a restart)', () => {
    const [b] = busyBlocks([weekly], Date.UTC(2026, 11, 3, 17), 7, 480);
    const row = blockToRow(b!, 'u1', () => false);
    const back = rowToBlock({ ...row, id: 'cuid-from-db' });
    expect(back.id).toBe(b!.id);
    expect(busyIdOf(back.id)).toBe('lec');
    // Any other block keeps the database's id, as before.
    const work: Block = { id: 'blk-1', start: b!.start, end: b!.end, type: 'work', taskId: 'q', locked: false, note: '{"why":"x"}' };
    expect(rowToBlock({ ...blockToRow(work, 'u1', () => true), id: 'cuid-2' }).id).toBe('cuid-2');
  });
});

describe('the planner works around busy times', () => {
  const tz = 480; // Pacific
  const local = (h: number, day = 0) => Date.UTC(2026, 11, 7, h) + tz * MIN + day * DAY; // Mon 7 Dec
  const now = local(9);
  const quest = (id: string, est: number, dueDays: number, load = 5): QuestLike => ({
    id, title: id, estimatedMinutes: est, mentalLoad: load, impact: 5, deadline: new Date(now + dueDays * DAY),
    status: 'ACTIVE', tags: [], createdAt: new Date(now - DAY), updatedAt: new Date(now - DAY),
  });
  const quests = [quest('essay', 240, 3, 7), quest('slides', 120, 2), quest('email', 20, 1, 2), quest('reading', 90, 5), quest('forms', 45, 4, 2)];
  const meetings: BusyEntry[] = [
    { id: 'standup', title: 'Standup', startMin: 9 * 60 + 30, endMin: 10 * 60, days: [1, 2, 3, 4, 5] },
    { id: 'lec', title: 'Lecture', startMin: 11 * 60, endMin: 13 * 60, days: [1, 3] },
    { id: 'dentist', title: 'Dentist', startMin: 15 * 60, endMin: 16 * 60, date: '2026-12-08' },
  ];
  const overlaps = (a: Block, b: Block) => a.start < b.end && b.start < a.end;

  for (const settings of [{}, { availableUntil: new Date(local(17)).toISOString() }]) {
    it(`no work is planned over a busy block, built or re-planned (${JSON.stringify(settings)})`, () => {
      const cfg = getUserConfig({ schedulerSettings: settings }, tz);
      const tasks = questsToTasks(quests, {}, now, tz, null, cfg.workingHours);
      const busy = busyBlocks(meetings, now, cfg.horizonDays, tz);
      expect(busy.length).toBeGreaterThan(5);
      const built = generateSchedule(tasks, busy, cfg, now).schedule;
      const later = now + 47 * MIN;
      const again = replan(built, tasks, cfg, later).schedule;
      for (const plan of [built, again]) {
        const work = plan.filter((b) => b.type === 'work' || b.type === 'break');
        expect(work.length).toBeGreaterThan(4);
        for (const w of work) for (const b of busy) expect(overlaps(w, b), `${w.taskId} ${new Date(w.start).toISOString()} over ${b.note}`).toBe(false);
        // The busy blocks themselves are in the plan, unchanged.
        for (const b of busy) expect(plan.some((x) => x.id === b.id && x.start === b.start && x.end === b.end)).toBe(true);
      }
    });
  }

  it('a busy time added after the plan was made moves the work off it on the next re-plan', () => {
    const cfg = getUserConfig({ schedulerSettings: {} }, tz);
    const tasks = questsToTasks(quests, {}, now, tz, null, cfg.workingHours);
    const built = generateSchedule(tasks, [], cfg, now).schedule;
    const first = built.find((b) => b.type === 'work' && b.start > now + 30 * MIN)!;
    const entry: BusyEntry = { id: 'call', title: 'Call', startMin: Math.round((first.start - local(0)) / MIN), endMin: Math.round((first.start - local(0)) / MIN) + 45, date: '2026-12-07' };
    const busy = busyBlocks([entry], now, cfg.horizonDays, tz);
    const again = replan([...built, ...busy], tasks, cfg, now).schedule;
    for (const w of again.filter((b) => b.type === 'work')) expect(overlaps(w, busy[0]!)).toBe(false);
  });

  it('a routine whose hour falls inside a busy block moves out of it', () => {
    const cfg = getUserConfig({ schedulerSettings: {} }, tz);
    // Reading at 11:00, but Monday and Wednesday's lecture runs 11–13.
    const reading: DailyFiller = { id: 'recurring:read', name: 'Reading', durationMin: 30, preferredHour: 11 };
    const busy = busyBlocks(meetings, now, cfg.horizonDays, tz);
    const fresh = placeDailyFillers({ fillers: [reading], now, horizonDays: 7, workingHours: cfg.workingHours, existingFixed: busy, tzOffsetMin: tz });
    // And on a re-plan, which lays the routines out again around what can't move.
    const refreshed = refreshRoutines(busy, [reading], new Set(), cfg, now).filter((b) => b.note === 'Daily: Reading');
    for (const placed of [fresh, refreshed]) {
      expect(placed.length).toBe(7);
      for (const r of placed) for (const b of busy) expect(overlaps(r, b), `${dayKey(r.start, tz)} ${userHourOf(r.start, tz)}:00`).toBe(false);
      // On lecture days it is beside the lecture, not dropped; on the others at 11:00.
      const monday = placed.find((r) => dayKey(r.start, tz) === '2026-12-07')!;
      expect(monday.end <= local(11) || monday.start >= local(13)).toBe(true);
      const tuesday = placed.find((r) => dayKey(r.start, tz) === '2026-12-08')!;
      expect(userHourOf(tuesday.start, tz)).toBe(11);
    }
  });
});
