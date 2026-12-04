import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Block } from './types.js';

type Row = { id: string; userId: string; questId: string | null; startTime: Date; blockType: string };
const store: { rows: Row[]; quests: Array<{ id: string; userId: string }> } = { rows: [], quests: [] };

const matches = (r: Row, w: Record<string, unknown>): boolean => {
  if (w.userId !== undefined && r.userId !== w.userId) return false;
  if ('questId' in w && r.questId !== w.questId) return false;
  if (w.blockType !== undefined && r.blockType !== w.blockType) return false;
  const st = w.startTime as { gt: Date } | undefined;
  if (st && !(r.startTime.getTime() > st.gt.getTime())) return false;
  if (w.OR && !(w.OR as Array<Record<string, unknown>>).some((o) => matches(r, o))) return false;
  return true;
};

vi.mock('../../db/client.js', () => ({
  db: {
    quest: {
      findFirst: async ({ where }: { where: { id: string; userId: string } }) =>
        store.quests.find((q) => q.id === where.id && q.userId === where.userId) ?? null,
    },
    scheduleBlock: {
      deleteMany: async ({ where }: { where: Record<string, unknown> }) => {
        const before = store.rows.length;
        store.rows = store.rows.filter((r) => !matches(r, where));
        return { count: before - store.rows.length };
      },
    },
  },
}));

const { forgetQuestInPlan, getPlanState, resetPlanStates } = await import('./planState.js');

const MIN = 60_000;
const now = Date.UTC(2026, 11, 3, 18, 0);
const blk = (id: string, taskId: string | null, startMin: number, len = 30, type: Block['type'] = 'work'): Block => ({
  id, taskId, start: now + startMin * MIN, end: now + (startMin + len) * MIN, type, locked: false, note: null,
});
const row = (id: string, questId: string | null, startMin: number, blockType = 'WORK', userId = 'u1'): Row => ({
  id, userId, questId, startTime: new Date(now + startMin * MIN), blockType,
});

beforeEach(() => {
  resetPlanStates();
  store.rows = [];
  store.quests = [];
});

describe('forgetQuestInPlan (SV9, WD2)', () => {
  it('takes the quest’s not-yet-started blocks out of memory, and leaves the rest', () => {
    const state = getPlanState('u1');
    state.schedule = [blk('past', 'q1', -90), blk('now', 'q1', -10), blk('later', 'q1', 60), blk('other', 'q2', 120), blk('meds', null, 30, 5, 'fixed')];
    state.feasibilityReport = { ok: false, issues: [{ taskId: 'q1', shortfallMin: 30, suggestions: [] }, { taskId: 'q2', shortfallMin: 10, suggestions: [] }] };
    return forgetQuestInPlan('u1', 'q1', now).then(() => {
      expect(state.schedule.map((b) => b.id)).toEqual(['past', 'now', 'other', 'meds']);
      expect(state.feasibilityReport.issues.map((i) => i.taskId)).toEqual(['q2']);
    });
  });

  it('put off ("Not today"): the quest is still there, so only its own future rows go', async () => {
    store.quests = [{ id: 'q1', userId: 'u1' }];
    store.rows = [row('a', 'q1', 60), row('b', 'q1', -60), row('c', null, 60), row('d', 'q2', 60), row('e', 'q1', 60, 'WORK', 'u2')];
    await forgetQuestInPlan('u1', 'q1', now);
    expect(store.rows.map((r) => r.id).sort()).toEqual(['b', 'c', 'd', 'e']);
  });

  it('deleted: the foreign key has already set its rows to no quest, so future orphan work rows go too', async () => {
    store.rows = [row('orphan', null, 60), row('past-orphan', null, -60), row('routine', null, 60, 'FIXED'), row('other', 'q2', 60)];
    await forgetQuestInPlan('u1', 'gone', now);
    expect(store.rows.map((r) => r.id).sort()).toEqual(['other', 'past-orphan', 'routine']);
  });

  it('a member with no plan in memory is fine', async () => {
    await expect(forgetQuestInPlan('nobody', 'q1', now)).resolves.toBeUndefined();
  });
});
