/**
 * SD12: a block's "Due today / tomorrow / in N days" must count days from the
 * block's own date to the quest's stored deadline, in the member's time. West
 * of UTC late in the day, the plan's layout pass moved blocks from tomorrow
 * into tonight after their reasons were written, and they kept tomorrow's
 * label ("Due today" on Thursday night for a quest due Friday 17:00).
 */
import { describe, it, expect } from 'vitest';
import { generateSchedule, replan } from './replan.js';
import { getUserConfig } from '../userConfig.js';
import { questsToTasks } from './adapter.js';
import { userMidnightUtc } from './tz.js';
const MIN = 60_000, DAY = 86400000;
function rng(seed: number) { return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648); }
describe('due labels for a UTC-8 member planning after 16:00 (SD12)', () => {
it('every "due" clause matches the stored deadline, in a first plan and a replan', () => {
  const tz = 480;
  let bad = 0, total = 0; const ex: string[] = [];
  for (let seed = 1; seed < 60; seed++) {
    const r = rng(seed);
    const now = Date.UTC(2026, 11, 4, 0, 0) + Math.floor(r() * 6 * 60) * MIN; // Thu 16:00-22:00 PST
    const quests = Array.from({ length: 3 + Math.floor(r() * 5) }, (_, i) => ({ id: `q${i}`, title: `q${i}`, estimatedMinutes: 30 + Math.floor(r() * 8) * 30, mentalLoad: 1 + Math.floor(r() * 9), impact: 5, deadline: new Date(now + Math.floor((2 + r() * 70)) * 3600000), status: 'ACTIVE' as const, tags: [], createdAt: new Date(now - DAY), updatedAt: new Date(now - DAY) }));
    const wh = r() < 0.5 ? { startHour: 9, endHour: 18 } : { startHour: 8, endHour: 22 };
    const settings: any = { workingHours: wh };
    if (r() < 0.6) settings.availableUntil = new Date(userMidnightUtc(now, tz) + DAY - MIN).toISOString();
    const cfg = getUserConfig({ schedulerSettings: settings }, tz);
    const tasks = questsToTasks(quests, {}, now, tz, null, wh);
    const g = generateSchedule(tasks, [], cfg, now);
    const rp = replan(g.schedule, tasks, cfg, now + 7 * MIN);
    for (const s of [g.schedule, rp.schedule]) for (const b of s.filter((b) => b.type === 'work')) {
      const why = (JSON.parse(b.note!).why ?? '') as string;
      const t = tasks.find((x) => x.id === b.taskId)!;
      const days = Math.round((userMidnightUtc(t.deadline, tz) - userMidnightUtc(b.start, tz)) / DAY);
      const m = /due (today|tomorrow|in (\d+) days)/i.exec(why);
      if (!m) continue; total++;
      const said = m[1]!.toLowerCase() === 'today' ? 0 : m[1]!.toLowerCase() === 'tomorrow' ? 1 : Number(m[2]);
      if (said !== days) { bad++; if (ex.length < 5) ex.push(`${seed} ${new Date(b.start - tz*MIN).toISOString()} ${b.taskId} due ${new Date(t.deadline - tz*MIN).toISOString()} said ${why}`); }
    }
  }
  expect(total).toBeGreaterThan(500);
  expect(ex).toEqual([]);
  expect(bad).toBe(0);
}, 60_000);
});
