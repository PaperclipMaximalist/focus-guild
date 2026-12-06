/**
 * Rolled-up logged minutes on GET /quests (round 5, contract 6): the quest's
 * own actualMinutes plus all its steps', at any depth, from one query.
 */
import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import { rolledUpActualMinutes } from './rolledUpActual.js';

type Row = Record<string, unknown>;
const rows = vi.hoisted(() => ({ quest: [] as Row[], queries: 0 }));

function matches(row: Row, where: Row | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([key, cond]) => {
    const v = row[key];
    if (cond !== null && typeof cond === 'object') {
      const c = cond as Record<string, unknown>;
      if ('in' in c) return (c.in as unknown[]).includes(v);
      if ('gt' in c) return typeof v === 'number' && v > (c.gt as number);
      return true;
    }
    return v === cond;
  });
}

vi.mock('../db/client.js', () => ({
  db: {
    quest: {
      findMany: async (q: { where?: Row; select?: Record<string, boolean> } = {}) => {
        rows.queries += 1;
        const found = rows.quest.filter((r) => matches(r, q.where));
        return q.select ? found.map((r) => Object.fromEntries(Object.keys(q.select!).map((k) => [k, r[k]]))) : found;
      },
    },
  },
}));
vi.mock('../lib/memberDayStore.js', () => ({ todaysCheckIn: async () => null, roundsDoneToday: async () => new Set<string>() }));
vi.mock('../lib/deferral.js', () => ({ reviveDeferred: async () => undefined }));

const { quests } = await import('./quests.js');

const q = (id: string, parentQuestId: string | null, actualMinutes: number | null, over: Row = {}): Row => ({
  id, userId: 'u1', title: id, parentQuestId, actualMinutes, estimatedMinutes: 30, mentalLoad: 5, impact: 5, deadline: null,
  status: 'ACTIVE', isRecurring: false, createdAt: new Date(0), ...over,
});

describe('rolledUpActualMinutes', () => {
  it('adds the quest and every descendant at any depth, whatever their status; null counts 0', () => {
    const tree = [
      q('root', null, 10), q('s1', 'root', 20), q('s2', 'root', null), q('s2a', 's2', 15), q('s2a1', 's2a', 5, { status: 'COMPLETE' }),
      q('lone', null, null), q('other', null, 7), q('o1', 'other', 3),
    ] as unknown as Array<{ id: string; parentQuestId: string | null; actualMinutes: number | null }>;
    const out = rolledUpActualMinutes(tree, ['root', 'lone', 'other', 'gone']);
    expect(Object.fromEntries(out)).toEqual({ root: 50, lone: 0, other: 10, gone: 0 });
  });

  it('a cycle in bad data does not loop', () => {
    const tree = [{ id: 'a', parentQuestId: 'b', actualMinutes: 1 }, { id: 'b', parentQuestId: 'a', actualMinutes: 2 }];
    expect(rolledUpActualMinutes(tree, ['a']).get('a')).toBe(3);
  });
});

describe('GET /quests carries rolledUpActualMinutes (contract 6)', () => {
  it('on every row, without one query per quest', async () => {
    rows.quest = [
      q('thesis', null, 25), q('ch1', 'thesis', 40), q('ch1a', 'ch1', 30, { status: 'COMPLETE' }),
      q('email', null, null), q('essay', null, 12),
    ];
    const app = new Hono();
    app.use('*', async (c, next) => {
      c.set('user' as never, { id: 'u1', schedulerSettings: null } as never);
      await next();
    });
    app.route('/quests', quests);
    rows.queries = 0;
    const res = await app.request('/quests');
    expect(res.status).toBe(200);
    const data = (await res.json()).data as Array<Record<string, unknown>>;
    const by = Object.fromEntries(data.map((r) => [r.id, r]));
    expect(Object.keys(by).sort()).toEqual(['email', 'essay', 'thesis']);
    expect(by.thesis).toMatchObject({ actualMinutes: 25, rolledUpActualMinutes: 95 });
    expect(by.email).toMatchObject({ actualMinutes: null, rolledUpActualMinutes: 0 });
    expect(by.essay).toMatchObject({ rolledUpActualMinutes: 12 });
    // The open quests and the member's quest tree: two reads, not one per row.
    expect(rows.queries).toBe(2);
  });
});

describe('GET /quests/completed carries rolledUpActualMinutes (5B, decision 4)', () => {
  it('a finished quest counts its steps\' minutes, in two reads', async () => {
    rows.quest = [
      q('lab', null, 20, { status: 'COMPLETE' }), q('lab1', 'lab', 35, { status: 'COMPLETE' }),
      q('solo', null, null, { status: 'COMPLETE' }), q('open', null, 9),
    ];
    const app = new Hono();
    app.use('*', async (c, next) => {
      c.set('user' as never, { id: 'u1', schedulerSettings: null } as never);
      await next();
    });
    app.route('/quests', quests);
    rows.queries = 0;
    const res = await app.request('/quests/completed');
    expect(res.status).toBe(200);
    const data = (await res.json()).data as Array<Record<string, unknown>>;
    const by = Object.fromEntries(data.map((r) => [r.id, r]));
    expect(Object.keys(by).sort()).toEqual(['lab', 'lab1', 'solo']);
    expect(by.lab).toMatchObject({ actualMinutes: 20, rolledUpActualMinutes: 55 });
    expect(by.lab1).toMatchObject({ rolledUpActualMinutes: 35 });
    expect(by.solo).toMatchObject({ actualMinutes: null, rolledUpActualMinutes: 0 });
    expect(rows.queries).toBe(2);
  });
});
