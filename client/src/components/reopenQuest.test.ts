/**
 * "Not done" on Today's completed list: the quest goes back on the list, the
 * XP and trophies come off, and a failure says why in plain words.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('../lib/api')>();
  return {
    ...real,
    api: {
      quests: {
        uncomplete: vi.fn(),
        list: vi.fn(() => Promise.resolve([])),
        completed: vi.fn(() => Promise.resolve([])),
        recurring: vi.fn(() => Promise.resolve([])),
        delete: vi.fn(() => Promise.resolve(null)),
      },
    },
  };
});

import { api, ApiRequestError, type Quest, type User } from '../lib/api';
import { useQuestStore } from '../store/useQuestStore';
import { useUserStore } from '../store/useUserStore';
import { useAchievementsStore } from '../store/useAchievementsStore';
import { useToastStore } from './toastStore';
import { reopenQuest } from './reopenQuest';

const done = { id: 'q1', title: 'Call the plumber', status: 'COMPLETE', completedAt: new Date().toISOString() } as Quest;

beforeEach(() => {
  vi.mocked(api.quests.uncomplete).mockReset();
  vi.mocked(api.quests.list).mockResolvedValue([{ ...done, status: 'ACTIVE', completedAt: null }]);
  useToastStore.setState({ toasts: [] });
  useQuestStore.setState({ quests: [], completed: [done] });
  useUserStore.setState({ user: { id: 'u', totalXP: 40, currentStreak: 2, multiplier: 1.1 } as User });
  useAchievementsStore.setState({
    unlocked: [{ slug: 'first-quest', title: 'First', description: '', xpReward: 5, unlockedAt: '' }],
  } as never);
});

describe('reopenQuest', () => {
  it('puts the quest back on the list and takes back its XP and trophies', async () => {
    vi.mocked(api.quests.uncomplete).mockResolvedValue({
      quest: { ...done, status: 'ACTIVE' },
      totalXP: 32,
      currentStreak: 1,
      multiplier: 1,
      relockedAchievements: ['first-quest'],
    });

    expect(await reopenQuest('q1', done.title)).toBe(true);

    expect(api.quests.uncomplete).toHaveBeenCalledWith('q1');
    expect(useQuestStore.getState().completed).toEqual([]);
    expect(useQuestStore.getState().quests.map((q) => q.id)).toEqual(['q1']);
    expect(useUserStore.getState().user?.totalXP).toBe(32);
    expect(useAchievementsStore.getState().unlocked).toEqual([]);
    expect(useToastStore.getState().toasts.at(-1)).toMatchObject({ title: 'Back on your list', sub: 'Call the plumber' });
  });

  it('a refusal leaves everything as it was and says why, with no code on screen', async () => {
    vi.mocked(api.quests.uncomplete).mockRejectedValue(
      new ApiRequestError('TOO_LATE', 'This completion can no longer be taken back.'),
    );

    expect(await reopenQuest('q1', done.title)).toBe(false);

    expect(useQuestStore.getState().completed).toEqual([done]);
    expect(useUserStore.getState().user?.totalXP).toBe(40);
    const t = useToastStore.getState().toasts.at(-1)!;
    expect(t.variant).toBe('error');
    expect(t.title).toBe("Couldn't reopen Call the plumber");
    expect(t.sub).not.toMatch(/TOO_LATE|\{/);
  });
});
