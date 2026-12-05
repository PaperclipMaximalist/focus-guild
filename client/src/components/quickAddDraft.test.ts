import { describe, expect, it } from 'vitest';
import { clearQuickDraft, QUICK_DRAFT_KEY, readQuickDraft, writeQuickDraft } from './quickAddDraft';

const memory = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  };
};

describe('the one-line box keeps its text (W4.13)', () => {
  it('keeps what is typed, so a new box reads it back', () => {
    const s = memory();
    writeQuickDraft('file timesheet 15m by 4:55pm', s);
    expect(readQuickDraft(s)).toBe('file timesheet 15m by 4:55pm');
  });

  it('an emptied box, or an add, leaves nothing behind', () => {
    const s = memory();
    writeQuickDraft('buy milk', s);
    writeQuickDraft('   ', s);
    expect(s.m.has(QUICK_DRAFT_KEY)).toBe(false);
    writeQuickDraft('buy milk', s);
    clearQuickDraft(s);
    expect(readQuickDraft(s)).toBe('');
  });

  it('works with no storage, or storage that throws', () => {
    expect(readQuickDraft(null)).toBe('');
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } };
    expect(readQuickDraft(broken)).toBe('');
    expect(() => writeQuickDraft('x', broken)).not.toThrow();
  });
});
