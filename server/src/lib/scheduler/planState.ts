/**
 * What the rest of the server may ask of a member's stored plan without
 * knowing how the plan is kept.
 *
 *   forgetQuestInPlan   a quest was deleted, put off until tomorrow or
 *                       finished: take its not-yet-started blocks out of the
 *                       stored plan (memory and database), so the Route, the
 *                       calendar feed and the member's other devices stop
 *                       showing it. It does not re-plan; the client asks for
 *                       that, or the next plan read does.
 *
 * The plan lives in two places: a per-member copy in this process's memory
 * (what the schedule routes read and change) and the schedule_blocks rows
 * (what survives a restart and what the calendar feed reads). Both are kept
 * here, so a route outside schedule.ts can change the plan without reaching
 * into that file.
 */

import { db } from '../../db/client.js';
import type { DailyFiller } from './dailyFiller.js';
import type { PlanInsights } from './insights.js';
import type { QuestSchedulerOverrides } from './adapter.js';
import type { Schedule, SchedulerResult, Task } from './types.js';

export interface UserScheduleState {
  schedule: Schedule;
  feasibilityReport: SchedulerResult['feasibilityReport'];
  fillers: DailyFiller[];
  overrides: Record<string, QuestSchedulerOverrides>;
  lastGeneratedAt: number;
  /** What the plan can't say by itself; recomputed with every plan. */
  insights?: PlanInsights;
  /** The quests as last planned, for the plan's summary of today ("Fill the rest of today"). */
  tasks?: Task[];
  /**
   * The clock offset (`getTimezoneOffset()`) the plan was made in (X4.1,
   * round 4). A member who opens the app in another zone gets a plan made
   * again for that zone's day. Unknown (a plan read back after a restart)
   * counts as made in another zone.
   */
  planTz?: number;
  /** The plan before the last drag or swap, for its Undo. In memory only: gone after a restart. */
  undo?: { schedule: Schedule; report: SchedulerResult['feasibilityReport']; at: number; /** What the move made of it: once the plan is another one, Undo lays the old one out again. */ made: Schedule };
}

const stateByUserId = new Map<string, UserScheduleState>();

/** The member's plan in memory, made empty on first use. */
export function getPlanState(userId: string): UserScheduleState {
  let s = stateByUserId.get(userId);
  if (!s) {
    s = {
      schedule: [],
      feasibilityReport: { ok: true, issues: [] },
      fillers: [],
      overrides: {},
      lastGeneratedAt: 0,
    };
    stateByUserId.set(userId, s);
  }
  return s;
}

/** Tests only: forget every member's plan in memory. */
export function resetPlanStates(): void {
  stateByUserId.clear();
}

/**
 * Take one quest's blocks that have not started yet out of the stored plan.
 * A block under way stays (the member is in it); past blocks stay as the
 * record of the day. The quest's feasibility issue goes too, so the Route
 * stops saying a deleted quest "won't fit".
 *
 * In the database: rows still linked to the quest, and, when the quest has
 * been deleted (the link is then set to null by the foreign key), future work
 * rows with no quest at all, which can only be what the delete orphaned.
 */
export async function forgetQuestInPlan(userId: string, questId: string, now: number = Date.now()): Promise<void> {
  const state = stateByUserId.get(userId);
  if (state) {
    state.schedule = state.schedule.filter((b) => !(b.taskId === questId && b.start > now));
    const issues = state.feasibilityReport.issues.filter((i) => i.taskId !== questId);
    if (issues.length !== state.feasibilityReport.issues.length) {
      state.feasibilityReport = { ok: issues.length === 0, issues };
    }
  }

  const future = { gt: new Date(now) };
  const stillThere = await db.quest.findFirst({ where: { id: questId, userId }, select: { id: true } });
  await db.scheduleBlock.deleteMany({
    where: stillThere
      ? { userId, questId, startTime: future }
      : { userId, OR: [{ questId }, { questId: null, blockType: 'WORK' }], startTime: future },
  });
}
