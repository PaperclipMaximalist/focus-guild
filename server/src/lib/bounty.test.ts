import { describe, expect, it } from 'vitest';
import { BOUNTY_MAX_MIN, BOUNTY_SITTING_MIN, bountyOffers, type BountyQuest } from './bounty.js';

const NOW = Date.UTC(2026, 11, 24, 18);
const DAY = 86_400_000;
const quest = (id: string, over: Partial<BountyQuest> & { ageDays?: number } = {}): BountyQuest => {
  const { ageDays = 0, ...rest } = over;
  return {
    id, title: id, status: 'ACTIVE', parentQuestId: null, isRecurring: false,
    estimatedMinutes: 30, deadline: null, createdAt: new Date(NOW - ageDays * DAY), ...rest,
  };
};
const none = new Map();

describe('the bounty board', () => {
  it('leaves out what nobody has avoided', () => {
    expect(bountyOffers([quest('new'), quest('yesterday', { ageDays: 1 })], none, NOW)).toEqual([]);
  });

  it('puts the most avoided first, at most three, and says why in plain facts', () => {
    const offers = bountyOffers(
      [
        quest('old', { ageDays: 12 }),
        quest('dentist', { ageDays: 9 }),
        quest('late', { ageDays: 1, deadline: new Date(NOW - 2 * DAY) }),
        quest('moved', { ageDays: 2 }),
      ],
      new Map([['dentist', { putOff: 4, pushed: 1 }], ['moved', { putOff: 0, pushed: 2 }]]),
      NOW,
    );
    expect(offers.map((o) => [o.id, o.why])).toEqual([
      ['dentist', 'Put off 4 times'],
      ['moved', 'Deadline moved twice'],
      ['old', 'On your list for 12 days'],
    ]);
  });

  it('respects "Not today", and never offers a routine or an hour log', () => {
    const offers = bountyOffers(
      [
        quest('put off today', { ageDays: 9, status: 'NOT_TODAY' }),
        quest('routine', { ageDays: 9, isRecurring: true }),
        quest('hours', { ageDays: 9, estimatedMinutes: 0 }),
        quest('fits', { ageDays: 9, estimatedMinutes: BOUNTY_MAX_MIN }),
      ],
      none,
      NOW,
    );
    expect(offers.map((o) => o.id)).toEqual(['fits']);
  });

  it('asks for a sitting, not the whole thing, when a quest is too long for one day', () => {
    const offers = bountyOffers([quest('huge', { ageDays: 9, estimatedMinutes: BOUNTY_MAX_MIN + 1 })], none, NOW);
    expect(offers).toEqual([
      { id: 'huge', title: 'huge', minutes: BOUNTY_SITTING_MIN, sitting: true, parentTitle: null, why: 'On your list for 9 days' },
    ]);
  });

  it('offers the next step of a quest with steps, for the whole quest’s reasons', () => {
    const [offer] = bountyOffers(
      [
        quest('essay', { ageDays: 20, estimatedMinutes: 300 }),
        quest('draft', { parentQuestId: 'essay', ageDays: 19, estimatedMinutes: 60 }),
        quest('outline', { parentQuestId: 'essay', ageDays: 20, estimatedMinutes: 25 }),
      ],
      new Map([['essay', { putOff: 1, pushed: 0 }], ['outline', { putOff: 1, pushed: 0 }]]),
      NOW,
    );
    expect(offer).toEqual({ id: 'outline', title: 'outline', minutes: 25, sitting: false, parentTitle: 'essay', why: 'Put off twice' });
  });

  it('gives the same board for the same day, whatever order the quests come in', () => {
    const list = ['a', 'b', 'c', 'd'].map((id) => quest(id, { ageDays: 8 }));
    expect(bountyOffers([...list].reverse(), none, NOW)).toEqual(bountyOffers(list, none, NOW));
  });
});
