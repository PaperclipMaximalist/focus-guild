import { describe, expect, it } from 'vitest';
import { multiplierText } from './progressWords';

describe('multiplierText (N4.11)', () => {
  it('names the multiplier', () => {
    expect(multiplierText(1)).toBe('XP multiplier 1.00×');
    expect(multiplierText(1.25)).toBe('XP multiplier 1.25×');
  });
});
