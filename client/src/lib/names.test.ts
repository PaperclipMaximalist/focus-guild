import { describe, expect, it } from 'vitest';
import { CATEGORY_LABEL, ENERGY_WORDS, energyWord } from './names';

describe('energy words (contract 8: one copy)', () => {
  it('are the energy check’s five words, level 1 to 5', () => {
    expect(ENERGY_WORDS).toEqual(['Fried', 'Low', 'Meh', 'Good', 'Peak']);
    expect(energyWord(1)).toBe('Fried');
    expect(energyWord(2)).toBe('Low');
    expect(energyWord(5)).toBe('Peak');
  });
  it('null for a level the check does not have, or none yet', () => {
    expect(energyWord(0)).toBeNull();
    expect(energyWord(6)).toBeNull();
    expect(energyWord(2.5)).toBeNull();
    expect(energyWord(null)).toBeNull();
    expect(energyWord(undefined)).toBeNull();
  });
});

describe('category words (N5.4, contract 5: one copy)', () => {
  it('are Deep work, Messages, Admin and Creative', () => {
    expect(CATEGORY_LABEL).toEqual({ deep_work: 'Deep work', comms: 'Messages', admin: 'Admin', creative: 'Creative' });
  });
});
