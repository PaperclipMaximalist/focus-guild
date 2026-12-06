/**
 * One completion, one notice (WD4, WD10): it names the quest, and carries the
 * streak and trophy news that used to come as separate toasts.
 */

import { describe, expect, it } from 'vitest';
import { ApiRequestError, ConnectionError, type CompleteQuestResult, type Quest } from './api';
import { completionNotice, trophyCount, undoFailedText } from './completionNotice';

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
  it('names the quest and its XP, and says the total', () => {
    expect(completionNotice(result())).toEqual({
      title: '+8 XP · Call the plumber',
      sub: '100 XP total',
      streak: undefined,
      trophies: [],
      trophyNotice: null,
    });
  });

  it('puts streak news in the notice, and a trophy in a notice of its own (N3.12)', () => {
    const n = completionNotice(
      result({
        streakEvent: 'started',
        totalXP: 96,
        newlyUnlocked: [{ slug: 'first-steps', title: 'First Steps', description: 'd', xpReward: 25 } as never],
      }),
    );
    expect(n.title).toBe('+8 XP · Call the plumber');
    expect(n.sub).toBe('Streak started · 96 XP total');
    expect(n.trophies).toEqual(['First Steps']);
    expect(n.trophyNotice).toEqual({ title: 'Trophy: First Steps +25 XP', sub: '' });
  });

  it('calls a trophy by the app’s name for it, not the title the server stored (pre-deploy review)', () => {
    // Production's table still says "Rescue Ranger"; the trophy room says "Back on Track".
    const renamed = { slug: 'rescue-ranger', title: 'Rescue Ranger', description: 'd', xpReward: 125 };
    const one = completionNotice(result({ newlyUnlocked: [renamed as never] }));
    expect(one.trophies).toEqual(['Back on Track']);
    expect(one.trophyNotice).toEqual({ title: 'Trophy: Back on Track +125 XP', sub: '' });
    const two = completionNotice(result({ newlyUnlocked: [renamed, { slug: 'night-owl', title: 'Night Owl', description: 'd', xpReward: 60 }] as never }));
    expect(two.trophyNotice).toEqual({ title: '2 trophies +185 XP', sub: 'Back on Track +125 · Night Owl +60' });
  });

  it('names every trophy earned at once, with its XP', () => {
    const n = completionNotice(
      result({
        newlyUnlocked: [
          { title: 'First Steps', xpReward: 25 },
          { title: 'Night Owl', xpReward: 60 },
        ] as never,
      }),
    );
    expect(n.trophyNotice).toEqual({ title: '2 trophies +85 XP', sub: 'First Steps +25 · Night Owl +60' });
    expect(trophyCount(n.trophyNotice!.title)).toBe(2);
    expect(trophyCount('Trophy: First Steps +25 XP')).toBe(1);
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
    expect(n.sub).toBe('Round done · 7-day streak · 100 XP total');
    expect(n.trophies).toEqual(['A', 'B']);
    expect(n.trophyNotice?.title).toBe('2 trophies');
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
