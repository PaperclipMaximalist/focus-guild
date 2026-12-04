import { describe, expect, it } from 'vitest';
import {
  MAX_IMPORT,
  ManifestSchema,
  countQuests,
  describeIssues,
  exportTree,
  manifestRows,
  type ExportRow,
  type ManifestQuest,
} from './questImport.js';

const parse = (quests: unknown[]) => ManifestSchema.safeParse({ quests });
const ids = () => {
  let n = 0;
  return () => `id${(n += 1)}`;
};
const NOW = new Date('2026-10-11T12:00:00.000Z');
const at = (ms: number) => new Date(NOW.getTime() + ms);
const rowsOf = (quests: unknown[]) => {
  const r = parse(quests);
  if (!r.success) throw new Error(describeIssues(r.error));
  return manifestRows('u1', r.data.quests, ids(), NOW);
};

describe('a manifest coming in', () => {
  it('needs nothing but a title, and leaves the rest to the defaults', () => {
    expect(rowsOf([{ title: '  Email the coordinator  ' }]).rows).toEqual([
      { id: 'id1', userId: 'u1', title: 'Email the coordinator', estimatedMinutes: 30, deadline: null, tags: [], status: 'ACTIVE', parentQuestId: null, createdAt: NOW },
    ]);
  });

  it('carries every setting a line can give', () => {
    const line = {
      title: 'Finish IA',
      estimatedMinutes: 90,
      deadline: '2026-10-15T21:00:00.000Z',
      priorityTier: 'HIGH',
      tags: ['chem'],
      mentalLoad: 8,
      impact: 9,
      category: 'deep_work',
      preferredHour: 16,
      minChunkMin: 20,
      maxChunkMin: 45,
      tediousness: 0.7,
      setupCost: 0.1,
      urgencyMult: 1.5,
    };
    expect(rowsOf([line]).rows[0]).toEqual({
      ...line,
      id: 'id1',
      userId: 'u1',
      status: 'ACTIVE',
      parentQuestId: null,
      createdAt: NOW,
      deadline: new Date('2026-10-15T21:00:00.000Z'),
    });
  });

  it('stamps each row a millisecond after the last, so the order written is the order read', () => {
    const { rows } = rowsOf([{ title: 'a', steps: [{ title: 'a1' }, { title: 'a2' }] }, { title: 'b' }]);
    expect(rows.map((r) => [r.title, r['createdAt']])).toEqual([['a', at(0)], ['a1', at(1)], ['a2', at(2)], ['b', at(3)]]);
  });

  it('turns away values the editor could not have made', () => {
    expect(parse([{ title: 'x', mentalLoad: 11 }]).success).toBe(false);
    expect(parse([{ title: 'x', category: 'gym' }]).success).toBe(false);
    expect(parse([{ title: 'x', preferredHour: 24 }]).success).toBe(false);
    expect(parse([{ title: 'x', minChunkMin: 60, maxChunkMin: 30 }]).success).toBe(false);
    expect(parse([{ title: 'x', deadline: 'next friday' }]).success).toBe(false);
    expect(parse([{ title: 'x', colour: 'blue' }]).success).toBe(false);
  });

  it('links steps to their parent, parents first, three tiers deep', () => {
    const { rows, counts } = rowsOf([
      { title: 'Essay', steps: [{ title: 'Outline', steps: [{ title: 'Thesis' }] }, { title: 'Draft', estimatedMinutes: 120 }] },
      { title: 'Other' },
    ]);
    expect(rows.map((r) => [r.id, r.title, r.parentQuestId])).toEqual([
      ['id1', 'Essay', null],
      ['id2', 'Outline', 'id1'],
      ['id3', 'Thesis', 'id2'],
      ['id4', 'Draft', 'id1'],
      ['id5', 'Other', null],
    ]);
    expect(counts).toEqual({ quests: 2, steps: 3, hourLogs: 0, routines: 0 });
  });

  it('refuses a fourth tier instead of dropping it', () => {
    const deep = [{ title: 'a', steps: [{ title: 'b', steps: [{ title: 'c', steps: [{ title: 'd' }] }] }] }];
    const r = parse(deep);
    expect(r.success).toBe(false);
    // Was the JSON path ("quests[0].steps[0].steps[0]: ..."); now the quest's number in reading order.
    expect(describeIssues(r.error!)).toBe('Quest 3 (c): Steps go 3 tiers deep at most, and this one has steps of its own.');
  });

  it('makes an hour log a quest with no estimate, its time so far in the total', () => {
    const { rows, counts } = rowsOf([{ title: 'Piano', trackHours: true, loggedMinutes: 750, tags: ['music'] }]);
    expect(rows[0]).toEqual({ id: 'id1', userId: 'u1', title: 'Piano', estimatedMinutes: 0, actualMinutes: 750, deadline: null, tags: ['music'], status: 'ACTIVE', parentQuestId: null, createdAt: NOW });
    expect(counts).toEqual({ quests: 0, steps: 0, hourLogs: 1, routines: 0 });
  });

  it('keeps time already spent on an ordinary quest as progress', () => {
    expect(rowsOf([{ title: 'Report', estimatedMinutes: 240, loggedMinutes: 60 }]).rows[0]).toMatchObject({ estimatedMinutes: 240, actualMinutes: 60 });
  });

  it('holds an hour log and a daily round to standing alone', () => {
    const said = (quests: unknown[]) => {
      const r = parse(quests);
      return r.success ? '' : describeIssues(r.error);
    };
    // The wording was "a daily round ..." after a JSON path; now plain, by number.
    expect(said([{ title: 'x', trackHours: true, estimatedMinutes: 30 }])).toContain('An hour log has no length');
    expect(said([{ title: 'x', trackHours: true, isRecurring: true }])).toContain('An hour log cannot also repeat.');
    expect(said([{ title: 'x', trackHours: true, steps: [{ title: 'y' }] }])).toContain('An hour log cannot have steps.');
    expect(said([{ title: 'x', steps: [{ title: 'y', trackHours: true }] }])).toContain('Quest 2 (y): An hour log cannot be a step of another quest.');
    expect(said([{ title: 'x', isRecurring: true, steps: [{ title: 'y' }] }])).toContain('Quest 1 (x): A routine cannot have steps.');
    expect(said([{ title: 'x', steps: [{ title: 'y', isRecurring: true }] }])).toContain('Quest 2 (y): A routine cannot be a step of another quest.');
    expect(rowsOf([{ title: 'Stretch', isRecurring: true }]).counts.routines).toBe(1);
  });

  it('counts steps towards the cap and refuses an empty list', () => {
    expect(parse([]).success).toBe(false);
    const flat = Array.from({ length: MAX_IMPORT }, (_, i) => ({ title: `q${i}` }));
    expect(parse(flat).success).toBe(true);
    const nested = [{ title: 'p', steps: Array.from({ length: MAX_IMPORT }, (_, i) => ({ title: `s${i}` })) }];
    expect(countQuests(nested as ManifestQuest[])).toBe(MAX_IMPORT + 1);
    expect(parse(nested).success).toBe(false);
  });
});

describe('repeat days and one sitting, as POST /quests takes them', () => {
  it('makes a weekly routine (Monday and Wednesday)', () => {
    const { rows, counts } = rowsOf([{ title: 'Gym', isRecurring: true, repeat: { kind: 'weekly', days: [1, 3] } }]);
    expect(rows[0]).toMatchObject({ isRecurring: true, repeat: { kind: 'weekly', days: [1, 3] } });
    expect(counts.routines).toBe(1);
  });

  it('makes an every-N-weeks routine', () => {
    const rule = { kind: 'weekly', days: [6], every: 2, from: '2026-12-05' };
    expect(rowsOf([{ title: 'Laundry', isRecurring: true, repeat: rule }]).rows[0]).toMatchObject({ repeat: rule });
  });

  it('makes an every-N-days routine', () => {
    const rule = { kind: 'interval', every: 3, from: '2026-12-03' };
    expect(rowsOf([{ title: 'Water plants', isRecurring: true, repeat: rule }]).rows[0]).toMatchObject({ isRecurring: true, repeat: rule });
  });

  it('repeat days alone make it a routine', () => {
    const { rows, counts } = rowsOf([{ title: 'Gym', repeat: { kind: 'weekly', days: [2, 4] } }]);
    expect(rows[0]).toMatchObject({ isRecurring: true, repeat: { kind: 'weekly', days: [2, 4] } });
    expect(counts).toMatchObject({ routines: 1, quests: 0 });
  });

  it('a rule that means every day is stored as none, as POST /quests does', () => {
    const row = rowsOf([{ title: 'Stretch', isRecurring: true, repeat: { kind: 'weekly', days: [0, 1, 2, 3, 4, 5, 6] } }]).rows[0]!;
    expect(row['isRecurring']).toBe(true);
    expect(row).not.toHaveProperty('repeat');
    expect(rowsOf([{ title: 'Stretch', isRecurring: true, repeat: null }]).rows[0]).not.toHaveProperty('repeat');
  });

  it('carries one sitting', () => {
    expect(rowsOf([{ title: 'Exam', estimatedMinutes: 120, oneSitting: true }]).rows[0]).toMatchObject({ oneSitting: true });
  });

  it('does not store the line number', () => {
    expect(rowsOf([{ title: 'a', line: 4 }]).rows[0]).not.toHaveProperty('line');
  });

  it('refuses repeat days the editor could not make, saying which line and what to do', () => {
    const said = (quests: unknown[]) => {
      const r = parse(quests);
      return r.success ? '' : describeIssues(r.error);
    };
    const want = 'The repeat days must be some days of the week (every N weeks), or every N days from a date.';
    expect(said([{ title: 'Gym', repeat: { kind: 'weekly', days: [7] } }])).toBe(`Quest 1 (Gym): ${want}`);
    expect(said([{ title: 'a' }, { title: 'Gym', line: 5, repeat: { kind: 'interval', every: 1, from: '2026-12-03' } }])).toBe(`Line 5 (Gym): ${want}`);
    expect(said([{ title: 'Gym', repeat: { kind: 'monthly' } }])).toBe(`Quest 1 (Gym): ${want}`);
    expect(said([{ title: 'Gym', isRecurring: false, repeat: { kind: 'weekly', days: [1] } }])).toBe('Quest 1 (Gym): It has repeat days but is set not to repeat.');
    expect(said([{ title: 'Essay', steps: [{ title: 'Gym', repeat: { kind: 'weekly', days: [1] } }] }])).toBe(
      'Quest 2 (Gym): A routine cannot be a step of another quest.',
    );
    expect(said([{ title: 'x', oneSitting: 'yes' }])).toBe('Quest 1 (x): One sitting must be on or off.');
  });
});

describe('a line that cannot be read is named by its number, in a plain sentence', () => {
  const said = (body: unknown) => {
    const r = ManifestSchema.safeParse(body);
    return r.success ? '' : describeIssues(r.error);
  };

  it('uses the line the client sent, or the quest’s place in reading order', () => {
    expect(said({ quests: [{ title: 'ok' }, { title: 'Read ch. 3', estimatedMinutes: 0 }] })).toBe(
      'Quest 2 (Read ch. 3): The length must be a whole number of minutes between 1 and 6000.',
    );
    expect(said({ quests: [{ title: 'ok', line: 2 }, { title: 'Read ch. 3', line: 4, estimatedMinutes: 0 }] })).toBe(
      'Line 4 (Read ch. 3): The length must be a whole number of minutes between 1 and 6000.',
    );
    // A step counts in reading order: the parent is 1, its steps 2 and 3, the next quest 4.
    expect(said({ quests: [{ title: 'p', steps: [{ title: 's1' }, { title: 's2', deadline: 'friday' }] }, { title: 'q' }] })).toBe(
      'Quest 3 (s2): The deadline must be a date and time.',
    );
  });

  it('never shows a JSON path or zod’s words', () => {
    const msg = said({ quests: [{ title: '', mentalLoad: 11, colour: 'blue', tags: ['x'.repeat(41)] }] });
    expect(msg).not.toMatch(/quests\[|\{|"expected"|invalid_type/);
    expect(msg).toContain('Quest 1: The title must be between 1 and 280 characters.');
    expect(msg).toContain('The mental load must be a whole number from 1 to 10.');
    expect(msg).toContain('It has a setting this app does not know (colour).');
  });

  it('a body that is not a list, an empty list, and one too long', () => {
    expect(said('nonsense')).toBe('The request could not be read. Reload the page and try again.');
    expect(said({ quests: [] })).toBe('The list is empty. Write at least one quest.');
    expect(said({ quests: Array.from({ length: MAX_IMPORT + 1 }, (_, i) => ({ title: `q${i}` })) })).toBe(
      `This list has ${MAX_IMPORT + 1} quests and steps, and one import takes at most ${MAX_IMPORT}. Split it in two.`,
    );
  });

  it('names at most five problems, then a count', () => {
    const quests = Array.from({ length: 8 }, (_, i) => ({ title: `q${i}`, impact: 99 }));
    expect(said({ quests })).toMatch(/^Quest 1 \(q0\): The impact .*And 3 more things to fix\.$/);
  });
});

describe('a manifest going out', () => {
  const at = (n: number) => new Date(Date.UTC(2026, 9, 1, 12, n));
  const row = (over: Partial<ExportRow> & { id: string }): ExportRow => ({
    parentQuestId: null,
    title: over.id,
    estimatedMinutes: 30,
    actualMinutes: null,
    deadline: null,
    priorityTier: 'MED',
    tags: [],
    mentalLoad: 5,
    impact: 5,
    category: null,
    preferredHour: null,
    minChunkMin: null,
    maxChunkMin: null,
    tediousness: null,
    setupCost: null,
    urgencyMult: 1,
    isRecurring: false,
    createdAt: at(0),
    ...over,
  });

  it('writes a routine’s days and one sitting, and they come back in', () => {
    const tree = exportTree([
      row({ id: 'g', title: 'Gym', isRecurring: true, repeat: { kind: 'weekly', days: [1, 3] } }),
      row({ id: 'e', title: 'Exam', estimatedMinutes: 120, oneSitting: true, createdAt: at(1) }),
      row({ id: 'w', title: 'Not a routine', repeat: { kind: 'weekly', days: [1] }, createdAt: at(2) }),
    ]);
    expect(tree).toEqual([
      { title: 'Gym', isRecurring: true, repeat: { kind: 'weekly', days: [1, 3] } },
      { title: 'Exam', estimatedMinutes: 120, oneSitting: true },
      { title: 'Not a routine' },
    ]);
    expect(rowsOf(tree).rows[0]).toMatchObject({ isRecurring: true, repeat: { kind: 'weekly', days: [1, 3] } });
  });

  it('says only what differs from a quest made with a bare title', () => {
    expect(exportTree([row({ id: 'a', title: 'Plain' })])).toEqual([{ title: 'Plain' }]);
  });

  it('nests steps under their parent, oldest first, and stops at three tiers', () => {
    const tree = exportTree([
      row({ id: 'b', title: 'Second', createdAt: at(5) }),
      row({ id: 'a', title: 'First', createdAt: at(1) }),
      row({ id: 'a2', title: 'Later step', parentQuestId: 'a', createdAt: at(4) }),
      row({ id: 'a1', title: 'Step', parentQuestId: 'a', createdAt: at(2) }),
      row({ id: 'a1x', title: 'Sub-step', parentQuestId: 'a1', createdAt: at(3) }),
      row({ id: 'a1xy', title: 'Too deep', parentQuestId: 'a1x', createdAt: at(3) }),
      row({ id: 'lost', title: 'Step of a finished quest', parentQuestId: 'gone' }),
    ]);
    expect(tree).toEqual([
      { title: 'First', steps: [{ title: 'Step', steps: [{ title: 'Sub-step' }] }, { title: 'Later step' }] },
      { title: 'Second' },
    ]);
  });

  it('comes back in as the same quests', () => {
    const stored = [
      row({
        id: 'a',
        title: 'Finish IA',
        estimatedMinutes: 360,
        actualMinutes: 45,
        deadline: new Date('2026-10-15T21:00:00.000Z'),
        priorityTier: 'HIGH',
        tags: ['chem'],
        mentalLoad: 8,
        impact: 9,
        category: 'deep_work',
        preferredHour: 16,
        minChunkMin: 20,
        maxChunkMin: 45,
        tediousness: 0.7,
        setupCost: 0.1,
        urgencyMult: 1.5,
      }),
      row({ id: 'a1', title: 'Analyse', parentQuestId: 'a', estimatedMinutes: 120, createdAt: at(1) }),
      row({ id: 'p', title: 'Piano', estimatedMinutes: 0, actualMinutes: 750, createdAt: at(2) }),
      row({ id: 's', title: 'Stretch', estimatedMinutes: 10, isRecurring: true, preferredHour: 7, createdAt: at(3) }),
    ];
    const tree = exportTree(stored);
    expect(tree[1]).toEqual({ title: 'Piano', trackHours: true, loggedMinutes: 750 });
    const { rows } = rowsOf(tree);
    const want = (r: ExportRow) => ({
      title: r.title,
      estimatedMinutes: r.estimatedMinutes,
      actualMinutes: r.actualMinutes ?? undefined,
      deadline: r.deadline,
      isRecurring: r.isRecurring || undefined,
      preferredHour: r.preferredHour ?? undefined,
    });
    expect(rows.map((r) => ({
      title: r.title,
      estimatedMinutes: r.estimatedMinutes,
      actualMinutes: r['actualMinutes'],
      deadline: r['deadline'],
      isRecurring: r['isRecurring'],
      preferredHour: r['preferredHour'],
    }))).toEqual(stored.map(want));
    expect(rows[1]!.parentQuestId).toBe(rows[0]!.id);
    expect(rows[0]).toMatchObject({ priorityTier: 'HIGH', tags: ['chem'], mentalLoad: 8, impact: 9, category: 'deep_work', minChunkMin: 20, maxChunkMin: 45, tediousness: 0.7, setupCost: 0.1, urgencyMult: 1.5 });
  });
});
