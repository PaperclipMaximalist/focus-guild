import { describe, expect, it } from 'vitest';
import { ACHIEVEMENT_CATALOG, achievementName } from './achievementCatalog';

describe('achievement catalog (round 4 contract 11)', () => {
  it('calls rescue-ranger "Back on Track", keeping its slug', () => {
    const t = ACHIEVEMENT_CATALOG.find((a) => a.slug === 'rescue-ranger');
    expect(t?.name).toBe('Back on Track');
    expect(ACHIEVEMENT_CATALOG.some((a) => a.name === 'Rescue Ranger')).toBe(false);
  });

  // Pre-deploy review of rounds 4 and 5: the server's table keeps the old title
  // until it is seeded again, so the notice said "Rescue Ranger" and the trophy
  // room "Back on Track". The app's own name for the slug wins.
  it('names a trophy by its slug, whatever title the server stored', () => {
    expect(achievementName({ slug: 'rescue-ranger', title: 'Rescue Ranger' })).toBe('Back on Track');
    expect(achievementName({ slug: 'first-blood', title: 'First Blood' })).toBe('First Steps');
  });

  it('keeps the server title for a trophy this build does not know', () => {
    expect(achievementName({ slug: 'from-a-newer-server', title: 'Moon Shot' })).toBe('Moon Shot');
  });
});
