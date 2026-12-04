/**
 * One completion, one notice (WD4, WD10): it names the quest, and carries the
 * streak and trophy news that used to come as separate toasts.
 */

import { describe, expect, it } from 'vitest';
import { ApiRequestError, ConnectionError, type CompleteQuestResult, type Quest } from './api';
import { completionNotice, undoFailedText } from './completionNotice';

const result = (over: Partial<CompleteQuestResult> = {}): CompleteQuestResult => ({
  quest: { id: 'q1', title: 'Call the plumber' } as Quest,
  xpAwarded: 8,
  streakEvent: 'unchanged',
  newStreak: 1,
  newMultiplier: 1,
  totalXP: 100,
  ...over,
});

describe('completionNotice', () => {
  it('names the quest and its XP', () => {
    expect(completionNotice(result())).toEqual({ title: '+8 XP · Call the plumber', sub: '', streak: undefined, trophies: [] });
  });

  it('puts streak and trophy news in the same notice', () => {
    const n = completionNotice(
      result({
        streakEvent: 'started',
        newlyUnlocked: [{ slug: 'first-steps', title: 'First Steps', description: 'd', xpReward: 10 } as never],
      }),
    );
    expect(n.title).toBe('+8 XP · Call the plumber');
    expect(n.sub).toBe('Streak started · Trophy: First Steps');
    expect(n.trophies).toEqual(['First Steps']);
  });

  it('keeps the caller’s context first, and counts several trophies', () => {
    const n = completionNotice(
      result({
        streakEvent: 'extended',
        newStreak: 7,
        newlyUnlocked: [{ title: 'A' }, { title: 'B' }] as never,
      }),
      'Round done',
    );
    expect(n.sub).toBe('Round done · 7-day streak · 2 trophies');
  });

  it('a streak day that is not a milestone is not news', () => {
    expect(completionNotice(result({ streakEvent: 'extended', newStreak: 4 })).streak).toBeUndefined();
  });

  it('a quest with a blank title still reads', () => {
    expect(completionNotice(result({ quest: { title: '  ' } as Quest })).title).toBe('+8 XP · Quest');
  });
});

describe('undoFailedText', () => {
  it('says the quest stays done and where to reopen it', () => {
    expect(undoFailedText(new ApiRequestError('TOO_LATE', 'x'), 'Call the plumber')).toBe(
      'Call the plumber stays done. You can reopen it from Completed on Today.',
    );
    expect(undoFailedText(new ApiRequestError('SUPERSEDED', 'x'), 'Water plants', true)).toBe('Water plants stays done.');
  });

  it('gives a plain reason for anything else, never a code', () => {
    const text = undoFailedText(new ConnectionError('Could not reach Focus Guild. Check your connection and try again.'), 'Call the plumber');
    expect(text).toBe('Call the plumber stays done. Could not reach Focus Guild. Check your connection and try again.');
    expect(undoFailedText(new ApiRequestError('INTERNAL', '{"x":1}'), 'Q')).not.toMatch(/INTERNAL|\{/);
  });
});
