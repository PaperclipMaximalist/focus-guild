import { describe, expect, it } from 'vitest';
import { refreshRoutines, isRoutineBlock } from './routinePlan.js';
import { placeDailyFillers, type DailyFiller } from './dailyFiller.js';
import { replan } from './replan.js';
import { questsToTasks } from './adapter.js';
import { getUserConfig } from '../userConfig.js';
import { dayKey } from './tz.js';
import type { Block } from './types.js';

const MIN = 60_000;
const DAY = 86_400_000;
const tz = 480;
const cfg = { workingHours: { startHour: 8, endHour: 20 }, horizonDays: 7, tzOffsetMin: tz };
const now = Date.UTC(2026, 11, 3, 18, 0); // Thu 3 Dec, 10:00 Pacific
const routineDays = (blocks: Block[], name: string) =>
  blocks.filter((b) => b.note === `Daily: ${name}`).map((b) => dayKey(b.start, tz));

const meds: DailyFiller = { id: 'recurring:meds', name: 'Meds', durationMin: 5, preferredHour: 8 };
const piano: DailyFiller = { id: 'recurring:piano', name: 'Piano', durationMin: 30, preferredHour: 17 };
const lecture: DailyFiller = { id: 'recurring:lec', name: 'Lecture', durationMin: 60, preferredHour: 11, repeat: { kind: 'weekly', days: [5] } }; // Fridays

function planWith(fillers: DailyFiller[], at = now): Block[] {
  return placeDailyFillers({ fillers, now: at, horizonDays: cfg.horizonDays, workingHours: cfg.workingHours, existingFixed: [], tzOffsetMin: tz });
}

describe('refreshRoutines: a re-plan lays the routines out on every day (SD5)', () => {
  it('a routine made after the plan appears on its days without a full build', () => {
    const old = planWith([meds, piano]);
    const out = refreshRoutines(old, [meds, piano, lecture], new Set(), cfg, now);
    expect(routineDays(out, 'Lecture')).toEqual(['2026-12-04']);
    // The others are still there, once a day.
    expect(routineDays(out, 'Piano')).toEqual(['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09']);
  });

  it('a deleted routine leaves every day ahead, and today’s block already behind us stays', () => {
    const old = planWith([meds, piano], now - 3 * 60 * MIN); // planned at 07:00, so today's 08:00 meds is in it
    const out = refreshRoutines(old, [piano], new Set(), cfg, now);
    expect(routineDays(out, 'Meds')).toEqual(['2026-12-03']);
    expect(out.find((b) => b.note === 'Daily: Meds')!.start).toBeLessThan(now);
  });

  it('a routine ticked today leaves today only', () => {
    const old = planWith([meds, piano]);
    const out = refreshRoutines(old, [meds, piano], new Set(['recurring:piano']), cfg, now);
    expect(routineDays(out, 'Piano')).toEqual(['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09']);
  });

  it('keeps today’s routine where it is, and does not double it', () => {
    const old = planWith([meds, piano]);
    const out = refreshRoutines(old, [meds, piano], new Set(), cfg, now);
    const todayPiano = (bs: Block[]) => bs.find((b) => b.note === 'Daily: Piano' && dayKey(b.start, tz) === '2026-12-03')!;
    expect(todayPiano(out).start).toBe(todayPiano(old).start);
    expect(out.filter(isRoutineBlock)).toHaveLength(old.filter(isRoutineBlock).length);
  });

  it('later days come out the same whatever the time of the re-plan', () => {
    const old = planWith([meds, piano, lecture]);
    const later = (bs: Block[]) => bs.filter((b) => isRoutineBlock(b) && b.start > now + DAY).map((b) => `${b.note}@${b.start}`).sort();
    const a = refreshRoutines(old, [meds, piano, lecture], new Set(), cfg, now + 30 * MIN);
    const b = refreshRoutines(a, [meds, piano, lecture], new Set(), cfg, now + 3 * 60 * MIN);
    expect(later(b)).toEqual(later(a));
  });

  it('through a real re-plan: work moves off a new routine on a later day', () => {
    const settings = { workingHours: cfg.workingHours };
    const config = getUserConfig({ schedulerSettings: settings }, tz);
    const quests = [{ id: 'essay', title: 'Essay', estimatedMinutes: 600, mentalLoad: 6, impact: 6, deadline: new Date(now + 6 * DAY), status: 'ACTIVE' as const, tags: [], createdAt: new Date(now - DAY), updatedAt: new Date(now - DAY) }];
    const tasks = questsToTasks(quests, {}, now, tz, null, config.workingHours);
    const first = replan(planWith([meds]), tasks, config, now, { routines: [meds] }).schedule;
    const second = replan(refreshRoutines(first, [meds, lecture], new Set(), config, now + MIN), tasks, config, now + MIN, { routines: [meds, lecture] }).schedule;
    const lec = second.filter((b) => b.note === 'Daily: Lecture');
    expect(lec.map((b) => dayKey(b.start, tz))).toEqual(['2026-12-04']);
    const overlapping = second.filter((b) => b.type === 'work' && lec.some((l) => b.start < l.end && l.start < b.end));
    expect(overlapping).toEqual([]);
  });

  it('a routine today that a busy time now covers is placed again around it (S3.1)', () => {
    const old = planWith([meds, piano]);
    const todayPiano = old.find((b) => b.note === 'Daily: Piano' && dayKey(b.start, tz) === '2026-12-03')!;
    // A lecture added after the plan, right over today's piano (17:00 local).
    const lec: Block = { id: 'busy-lec-0', start: todayPiano.start - 30 * MIN, end: todayPiano.end + 60 * MIN, type: 'fixed', taskId: null, locked: true, note: 'Calendar: Lectures PM' };
    const out = refreshRoutines([...old, lec], [meds, piano], new Set(), cfg, now);
    const pianos = out.filter((b) => b.note === 'Daily: Piano' && dayKey(b.start, tz) === '2026-12-03');
    expect(pianos).toHaveLength(1);
    expect(pianos[0]!.start < lec.end && lec.start < pianos[0]!.end).toBe(false);
    // Other days keep theirs.
    expect(routineDays(out, 'Piano')).toHaveLength(7);
  });
});

