import { describe, expect, it } from 'vitest';
import { rankWords } from './rankWords';

describe('rankWords', () => {
  it('labels the rank so it does not read as a name', () => {
    expect(rankWords(0).line).toBe('Level 1 · Foggy Brain');
    expect(rankWords(120).hint).toBe('Your rank: Level 1 · Foggy Brain. 380 XP to Level 2, Task Apprentice.');
  });

  it('counts from the rank just reached', () => {
    expect(rankWords(500).line).toBe('Level 2 · Task Apprentice');
    expect(rankWords(500).hint).toContain('1,000 XP to Level 3, Focus Wielder');
  });

  it('says so at the top rank', () => {
    expect(rankWords(30000).hint).toBe('Your rank: Level 7 · Legendary Quester, the top rank.');
  });

  it('treats a missing total as zero', () => {
    expect(rankWords(Number.NaN).line).toBe('Level 1 · Foggy Brain');
  });
});
