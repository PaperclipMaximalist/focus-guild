import { describe, expect, it } from 'vitest';
import { bulkMoveArmed, bulkMoveLabel, bulkMovedNotice } from './rescueWords';

describe('Late quests bulk button words', () => {
  it('one quest: no "all 1"', () => {
    expect(bulkMoveLabel(1, 'Fri, Dec 11')).toBe('Move to Fri, Dec 11');
    expect(bulkMoveArmed(1)).toBe('Tap again to move it');
    expect(bulkMovedNotice(1, 'Fri, Dec 11').title).toBe('Moved to Fri, Dec 11');
  });

  it('several: names the count', () => {
    expect(bulkMoveLabel(3, 'Fri, Dec 11')).toBe('Move all 3 to Fri, Dec 11');
    expect(bulkMoveArmed(3)).toBe('Tap again to move all 3');
    expect(bulkMovedNotice(3, 'Fri, Dec 11')).toEqual({ title: 'Moved all 3', sub: 'All 3 moved to Fri, Dec 11.' });
  });
});
