import { describe, expect, it } from 'vitest';
import type { Quest, ScheduleBlock } from './api';
import {
  addedNotice,
  blankForm,
  changedFields,
  checkForm,
  createFields,
  draftText,
  formFromQuest,
  isBlankForm,
  kindOf,
  MAX_CHUNK_EMPTY_HINT,
  MAX_CHUNK_PLACEHOLDER,
  plannedStart,
  questBody,
  readDraft,
  saveProblem,
  savedNotice,
  timeOfDeadline,
  whenLabel,
  withTime,
  type QuestForm,
} from './questForm';

// A Wednesday, local noon.
const NOW = new Date(2026, 8, 16, 12, 0, 0);

const quest = (over: Partial<Quest> = {}): Quest => ({
  id: 'q1',
  userId: 'u1',
  title: 'Bio lab',
  estimatedMinutes: 90,
  mentalLoad: 5,
  impact: 5,
  deadline: null,
  status: 'ACTIVE',
  tags: [],
  completedAt: null,
  createdAt: NOW.toISOString(),
  tediousness: null,
  category: null,
  preferredHour: null,
  minChunkMin: null,
  maxChunkMin: null,
  setupCost: null,
  urgencyMult: null,
  isRecurring: false,
  repeat: null,
  oneSitting: false,
  priorityTier: 'MED',
  parentQuestId: null,
  ...over,
});

/** What the editor sends when `edit` is applied to the form for `q`. */
const editDiff = (q: Quest, edit: (f: QuestForm) => QuestForm) => {
  const before = formFromQuest(q, NOW);
  return changedFields(questBody(before, q.repeat ?? null, NOW), questBody(edit(before), q.repeat ?? null, NOW));
};

describe('editing sends only what changed (SV12)', () => {
  it('sends nothing for a save with no change, even with an odd load and hints left to the planner', () => {
    expect(editDiff(quest(), (f) => f)).toEqual({});
  });

  it('sends the title alone when only the title changed', () => {
    expect(editDiff(quest(), (f) => ({ ...f, title: 'Bio lab write-up' }))).toEqual({ title: 'Bio lab write-up' });
  });

  it('keeps mentalLoad 5 and null hints when other fields change', () => {
    const sent = editDiff(quest(), (f) => ({ ...f, priorityTier: 'HIGH', hours: '2' }));
    expect(sent).toEqual({ priorityTier: 'HIGH', estimatedMinutes: 120 });
    expect(sent).not.toHaveProperty('mentalLoad');
    expect(sent).not.toHaveProperty('tediousness');
    expect(sent).not.toHaveProperty('minChunkMin');
  });

  it('sends a load the member picked', () => {
    expect(editDiff(quest(), (f) => ({ ...f, load5: 5 }))).toEqual({ mentalLoad: 10 });
  });

  it('turns a to-do into a routine: rule on, deadline off', () => {
    const q = quest({ deadline: new Date(2026, 8, 20, 23, 59).toISOString() });
    const sent = editDiff(q, (f) => ({ ...f, kind: 'routine', repeatKind: 'weekly', repeatDays: [1, 4] }));
    expect(sent).toEqual({ isRecurring: true, repeat: { kind: 'weekly', days: [1, 4] }, deadline: null });
  });

  it('turns a routine back into a to-do', () => {
    const q = quest({ isRecurring: true, repeat: { kind: 'interval', every: 3, from: '2026-09-01' } });
    expect(editDiff(q, (f) => ({ ...f, kind: 'todo' }))).toEqual({ isRecurring: false, repeat: null });
  });

  it('keeps a routine\'s start date while its rhythm is unchanged', () => {
    const q = quest({ isRecurring: true, repeat: { kind: 'interval', every: 3, from: '2026-09-01' } });
    expect(editDiff(q, (f) => ({ ...f, title: 'Laundry' }))).toEqual({ title: 'Laundry' });
    expect(editDiff(q, (f) => ({ ...f, repeatEvery: '4' }))).toEqual({ repeat: { kind: 'interval', every: 4, from: '2026-09-16' } });
  });

  it('turns a to-do into an hour log and back', () => {
    expect(editDiff(quest({ oneSitting: true }), (f) => ({ ...f, kind: 'log' }))).toEqual({ openEnded: true, oneSitting: false });
    const log = quest({ estimatedMinutes: 0 });
    expect(kindOf(log)).toBe('log');
    expect(editDiff(log, (f) => ({ ...f, kind: 'todo', hours: '1' }))).toEqual({ openEnded: false, estimatedMinutes: 60 });
  });

  it('never sends an estimate for an hour log that stays one', () => {
    expect(editDiff(quest({ estimatedMinutes: 0 }), (f) => ({ ...f, title: 'Piano' }))).toEqual({ title: 'Piano' });
  });
});

describe('a new quest sends what was set, and the kind', () => {
  it('sends only the title for a blank to-do', () => {
    expect(createFields({ ...blankForm(NOW), title: '  Lab report ' }, NOW)).toEqual({ title: 'Lab report' });
  });

  it('sends a routine with its rule', () => {
    const f: QuestForm = { ...blankForm(NOW), kind: 'routine', title: 'Gym', hours: '0.75', repeatKind: 'interval', repeatEvery: '3' };
    expect(createFields(f, NOW)).toEqual({ title: 'Gym', estimatedMinutes: 45, isRecurring: true, repeat: { kind: 'interval', every: 3, from: '2026-09-16' } });
  });

  it('sends an hour log with no estimate, whatever was typed before switching', () => {
    expect(createFields({ ...blankForm(NOW), kind: 'log', title: 'Piano', hours: '2' }, NOW)).toEqual({ title: 'Piano', openEnded: true });
  });

  it('sends one sitting and the longest session for a to-do', () => {
    expect(createFields({ ...blankForm(NOW), title: 'Mock exam', hours: '3', oneSitting: true }, NOW)).toEqual({ title: 'Mock exam', estimatedMinutes: 180, oneSitting: true });
    expect(createFields({ ...blankForm(NOW), title: 'Essay', maxChunk: '30' }, NOW)).toEqual({ title: 'Essay', maxChunkMin: 30 });
  });

  it('sends a deadline with its time', () => {
    const day = withTime(new Date(2026, 8, 17), '09:00');
    expect(createFields({ ...blankForm(NOW), title: 'Exam', deadline: day }, NOW)).toEqual({ title: 'Exam', deadline: day.toISOString() });
  });
});

describe('Longest session is empty unless set (N5.5)', () => {
  it('opens empty on a quest with no limit of its own, and on a blank form', () => {
    expect(formFromQuest(quest({ maxChunkMin: null }), NOW).maxChunk).toBe('');
    expect(blankForm(NOW).maxChunk).toBe('');
    // Round 5B: the placeholder is short enough to be read whole in the laptop editor's half-width
    // field; "up to your Longest single block" moved to the line under it while the field is empty.
    expect(MAX_CHUNK_PLACEHOLDER).toBe('Planner decides');
    // What the planner does with an empty field: pieces of about 50 minutes, shorter where the member's Longest single block is shorter.
    expect(MAX_CHUNK_EMPTY_HINT).toBe('Empty: pieces of about 50 minutes, or shorter if your Longest single block is shorter.');
  });

  it('an empty field sends null, never 50', () => {
    expect(questBody(blankForm(NOW)).maxChunkMin).toBeNull();
    expect(createFields({ ...blankForm(NOW), title: 'Essay' }, NOW)).toEqual({ title: 'Essay' });
    // Saving an unrelated change leaves the limit unset.
    expect(editDiff(quest(), (f) => ({ ...f, title: 'Lab report' }))).toEqual({ title: 'Lab report' });
  });

  it('keeps a value the member typed, and clears one they emptied', () => {
    expect(formFromQuest(quest({ maxChunkMin: 50 }), NOW).maxChunk).toBe('50');
    expect(editDiff(quest(), (f) => ({ ...f, maxChunk: '50' }))).toEqual({ maxChunkMin: 50 });
    expect(editDiff(quest({ maxChunkMin: 40 }), (f) => ({ ...f, maxChunk: '' }))).toEqual({ maxChunkMin: null });
  });

  it('an empty field is not a problem, and the shortest is not compared with it', () => {
    expect(checkForm({ ...blankForm(NOW), title: 'Essay', minChunk: '120' })).toEqual({});
  });
});

describe('checked before sending (SV1)', () => {
  const f = (over: Partial<QuestForm>) => ({ ...blankForm(NOW), title: 'Lab report draft', ...over });

  it('passes an ordinary form', () => {
    expect(checkForm(f({}))).toEqual({});
  });

  it('asks for a name, and a short enough one', () => {
    expect(checkForm(f({ title: '  ' })).title).toMatch(/name/);
    expect(checkForm(f({ title: 'x'.repeat(281) })).title).toMatch(/280 characters.*281/);
  });

  it('refuses a length that is not a positive number of hours, or too many', () => {
    expect(checkForm(f({ hours: '0' })).hours).toMatch(/hours/);
    expect(checkForm(f({ hours: '-1' })).hours).toMatch(/hours/);
    expect(checkForm(f({ hours: '0.001' })).hours).toMatch(/hours/);
    expect(checkForm(f({ hours: '150' })).hours).toMatch(/100 hours/);
    expect(checkForm(f({ hours: '1,5' }))).toEqual({});
  });

  it('refuses a session under 5 minutes, a decimal one, and a shortest above the longest', () => {
    expect(checkForm(f({ minChunk: '3' })).minChunk).toMatch(/5 to 480/);
    expect(checkForm(f({ maxChunk: '45.5' })).maxChunk).toMatch(/whole number/);
    expect(checkForm(f({ minChunk: '60', maxChunk: '30' })).minChunk).toMatch(/longer than the longest/);
  });

  it('does not check sessions a routine or an hour log does not have', () => {
    expect(checkForm(f({ kind: 'routine', minChunk: '3' }))).toEqual({});
    expect(checkForm(f({ kind: 'log', hours: '-4' }))).toEqual({});
  });

  it('refuses a routine every 1 or 100 days', () => {
    expect(checkForm(f({ kind: 'routine', repeatKind: 'interval', repeatEvery: '1' })).repeatEvery).toMatch(/2 to 90/);
    expect(checkForm(f({ kind: 'routine', repeatKind: 'interval', repeatEvery: '100' })).repeatEvery).toMatch(/2 to 90/);
  });
});

describe('a failed save says why in plain words (QT5, SV1)', () => {
  const refused = (code: string, detail: string) => Object.assign(new Error(`${code}: ${detail}`), { name: 'ApiRequestError', code, detail });

  it('passes on a plain server sentence', () => {
    expect(saveProblem(refused('BAD_HOUR_LOG', 'An hour log cannot be a step, have steps, or be a daily routine.'))).toBe(
      'An hour log cannot be a step, have steps, or be a daily routine.',
    );
  });

  it('never shows raw validation JSON', () => {
    const msg = saveProblem(refused('VALIDATION_ERROR', '[{"code":"too_small","minimum":5,"path":["minChunkMin"]}]'));
    expect(msg).toBe('Something in the form is out of range. Check the numbers and try again.');
    expect(msg).not.toMatch(/[{[]/);
  });

  it('uses its own words when the server sentence is not readable', () => {
    expect(saveProblem(refused('MAX_DEPTH', '{"depth":4}'))).toMatch(/three tiers/);
  });

  it('says a connection failure, and that the form is kept', () => {
    const offline = Object.assign(new Error('Could not reach the Focus Guild server'), { name: 'ConnectionError' });
    expect(saveProblem(offline)).toBe('Could not reach the Focus Guild server. Your changes are still here.');
    expect(saveProblem(new TypeError('Failed to fetch'))).toMatch(/connection/);
  });

  it('has a plain fallback for anything else', () => {
    expect(saveProblem(undefined)).toBe('The quest was not saved. Try again in a moment.');
    expect(saveProblem(new Error('boom'))).toBe('The quest was not saved. Try again in a moment.');
  });
});

describe('after a save, the notice says where it went (QT4)', () => {
  const block = (taskId: string, start: Date, type: ScheduleBlock['type'] = 'work'): ScheduleBlock => ({
    id: `b-${start.getTime()}`,
    start: start.toISOString(),
    end: new Date(start.getTime() + 30 * 60_000).toISOString(),
    durationMin: 30,
    type,
    taskId,
    locked: false,
    note: null,
  });

  it('names Routines, Hour logs, the quest a step went under, or the planned time', () => {
    expect(addedNotice({ kind: 'routine' })).toBe('Added to Routines');
    expect(addedNotice({ kind: 'log' })).toBe('Added to Hour logs');
    expect(addedNotice({ kind: 'todo', parentTitle: 'Trip' })).toBe('Added as a step of “Trip”');
    expect(addedNotice({ kind: 'todo', planned: new Date(2026, 8, 18, 9, 0), now: NOW })).toBe('Added, planned for Fri 9:00');
    expect(addedNotice({ kind: 'todo' })).toBe('Added');
  });

  it('finds the first piece still to come', () => {
    const blocks = [block('q1', new Date(2026, 8, 17, 14, 0)), block('q1', new Date(2026, 8, 16, 15, 30)), block('q2', new Date(2026, 8, 16, 13, 0)), block('q1', new Date(2026, 8, 16, 9, 0))];
    expect(plannedStart(blocks, 'q1', NOW)).toEqual(new Date(2026, 8, 16, 15, 30));
    expect(plannedStart(blocks, 'q3', NOW)).toBeNull();
  });

  it('writes the day as today, tomorrow or its name', () => {
    expect(whenLabel(new Date(2026, 8, 16, 15, 5), NOW)).toBe('today 15:05');
    expect(whenLabel(new Date(2026, 8, 17, 9, 0), NOW)).toBe('tomorrow 9:00');
    expect(whenLabel(new Date(2026, 8, 21, 9, 0), NOW)).toBe('Mon 9:00');
  });

  it('says where an edited quest is when its kind changed', () => {
    expect(savedNotice('todo', 'todo')).toBe('Changes saved');
    expect(savedNotice('todo', 'routine')).toBe('Saved. It is under Routines now');
    expect(savedNotice('routine', 'log')).toMatch(/Hour logs/);
  });
});

describe('a deadline can have a time (QT15)', () => {
  it('is the end of the day unless a time is set', () => {
    const day = new Date(2026, 8, 17, 23, 59);
    expect(timeOfDeadline(day)).toBe('');
    expect(timeOfDeadline(withTime(day, '09:00'))).toBe('09:00');
    expect(withTime(new Date(2026, 8, 17, 9, 0), '')).toEqual(day);
    expect(timeOfDeadline(null)).toBe('');
  });
});

describe('the new-quest draft (N3.13)', () => {
  it('a blank form is not a draft; a title or any choice is', () => {
    expect(isBlankForm(blankForm(NOW), NOW)).toBe(true);
    expect(isBlankForm({ ...blankForm(NOW), title: 'Email professor' }, NOW)).toBe(false);
    expect(isBlankForm({ ...blankForm(NOW), kind: 'routine' }, NOW)).toBe(false);
    expect(isBlankForm({ ...blankForm(NOW), title: '   ' }, NOW)).toBe(true);
  });

  it('comes back as it was typed, deadline included', () => {
    const f: QuestForm = { ...blankForm(NOW), title: 'Email professor about extension', hours: '0.5', priorityTier: 'HIGH', deadline: new Date(2026, 8, 18, 17, 0), tags: ['uni'] };
    expect(readDraft(draftText(f), NOW)).toEqual(f);
  });

  it('offers nothing for an empty, broken or blank draft', () => {
    expect(readDraft(null, NOW)).toBeNull();
    expect(readDraft('{not json', NOW)).toBeNull();
    expect(readDraft('42', NOW)).toBeNull();
    expect(readDraft(draftText(blankForm(NOW)), NOW)).toBeNull();
  });

  it('a field of the wrong type takes the blank value', () => {
    const d = readDraft(JSON.stringify({ title: 'Read', kind: 'party', hours: 3, tags: 'x', deadline: 'never' }), NOW)!;
    expect(d).toEqual({ ...blankForm(NOW), title: 'Read' });
  });
});
