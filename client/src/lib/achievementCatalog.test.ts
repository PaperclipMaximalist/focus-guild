import { describe, expect, it } from 'vitest';
import { ACHIEVEMENT_CATALOG } from './achievementCatalog';

describe('achievement catalog (round 4 contract 11)', () => {
  it('calls rescue-ranger "Back on Track", keeping its slug', () => {
    const t = ACHIEVEMENT_CATALOG.find((a) => a.slug === 'rescue-ranger');
    expect(t?.name).toBe('Back on Track');
    expect(ACHIEVEMENT_CATALOG.some((a) => a.name === 'Rescue Ranger')).toBe(false);
  });
});
