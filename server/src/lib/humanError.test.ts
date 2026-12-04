import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { UNREADABLE, fieldSentence, validationMessage } from './humanError.js';
import { IMPORT_FIELDS, IMPORT_LINE_FIELDS, QUEST_FIELDS } from './questRules.js';

// The same rules the quest editor's body is checked against (routes/quests.ts).
const Quest = z.object({
  title: z.string().min(1).max(280).optional(),
  estimatedMinutes: z.number().int().min(1).optional(),
  mentalLoad: z.number().int().min(1).max(10).optional(),
  maxChunkMin: z.number().int().min(5).max(480).nullable().optional(),
  deadline: z.string().datetime({ offset: true }).nullable().optional(),
  priorityTier: z.enum(['HIGH', 'MED', 'LOW']).optional(),
});

const msg = (body: unknown) => {
  const r = Quest.safeParse(body);
  if (r.success) throw new Error('expected a failure');
  return validationMessage(r.error, QUEST_FIELDS);
};

describe('validationMessage (SV11)', () => {
  it('says what is wrong with a field in one plain sentence, never JSON', () => {
    expect(msg({ maxChunkMin: 2.5 })).toBe('Longest session must be a whole number between 5 and 480.');
    expect(msg({ maxChunkMin: 900 })).toBe('Longest session must be a whole number between 5 and 480.');
    expect(msg({ title: '' })).toBe('Title must be between 1 and 280 characters.');
    expect(msg({ deadline: 'friday' })).toBe('Deadline must be a date and time, or empty.');
    expect(msg({ priorityTier: 'URGENT' })).toBe('Priority must be high, medium or low.');
  });

  it('one sentence per field, in order', () => {
    expect(msg({ mentalLoad: 0, estimatedMinutes: 'ten' })).toBe(
      'Length must be a whole number of minutes, at least 1. Mental load must be a whole number from 1 to 10.',
    );
  });

  it('a body that is not an object at all', () => {
    expect(msg(undefined)).toBe(UNREADABLE);
    expect(msg('hello')).toBe(UNREADABLE);
  });

  it('a field nobody named still gets a sentence from the kind of problem', () => {
    const r = z.object({ horizonDays: z.number().int().min(1).max(30) }).safeParse({ horizonDays: 2.5 });
    expect(r.success).toBe(false);
    if (!r.success) expect(validationMessage(r.error, {})).toBe('Horizon days must be a whole number.');
    const big = z.object({ horizonDays: z.number().int().max(30) }).safeParse({ horizonDays: 31 });
    if (!big.success) expect(validationMessage(big.error, {})).toBe('Horizon days must be at most 30.');
  });

  it('names the line of an import that is wrong', () => {
    const Import = z.object({
      quests: z.array(z.object({ title: z.string().trim().min(1).max(280), estimatedMinutes: z.number().int().min(1).max(1440).optional() })).min(1).max(100),
    });
    const r = Import.safeParse({ quests: [{ title: 'ok' }, { title: ' ' }, { title: 'x', estimatedMinutes: 5000 }] });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(validationMessage(r.error, IMPORT_FIELDS, IMPORT_LINE_FIELDS)).toBe(
        'Line 2: Title must be between 1 and 280 characters. Line 3: Length must be a whole number of minutes between 1 and 1440.',
      );
    }
    const empty = Import.safeParse({ quests: [] });
    if (!empty.success) expect(validationMessage(empty.error, IMPORT_FIELDS, IMPORT_LINE_FIELDS)).toBe('The list must be between 1 and 100 quests.');
  });

  it('a long list of problems is cut to three and a count', () => {
    const r = Quest.safeParse({ title: '', estimatedMinutes: 0, mentalLoad: 99, maxChunkMin: 1, deadline: 'x' });
    expect(r.success).toBe(false);
    if (!r.success) expect(validationMessage(r.error, QUEST_FIELDS)).toMatch(/ And 2 more things to fix\.$/);
  });
});

describe('fieldSentence', () => {
  it('uses the field’s rule when it has one, and the kind of problem when not', () => {
    const fields = { minutes: { label: 'Time', rule: 'a whole number of minutes' }, note: { label: 'Note' } };
    expect(fieldSentence('minutes', { code: 'too_small', path: ['minutes'], minimum: 1 }, fields)).toBe(
      'Time must be a whole number of minutes.',
    );
    expect(fieldSentence('note', { code: 'too_big', path: ['note'], origin: 'string', maximum: 500 }, fields)).toBe(
      'Note must be at most 500 characters.',
    );
    expect(fieldSentence('idempotencyKey', { code: 'invalid_type', path: ['idempotencyKey'], expected: 'string' }, fields)).toBe(
      'Idempotency key must be text.',
    );
  });
});
