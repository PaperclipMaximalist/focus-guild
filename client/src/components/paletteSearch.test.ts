import { describe, expect, it } from 'vitest';
import { isApplePlatform, matchScore, paletteChord, search } from './paletteSearch';

const commands = [
  { label: 'New quest', keywords: 'add create task todo' },
  { label: 'Today', keywords: 'home' },
  { label: 'Plan', keywords: 'schedule timeline day feed route' },
  { label: 'Progress', keywords: 'stats xp rank streak charts mileage' },
  { label: 'Import quests', keywords: 'paste bulk many text' },
  { label: 'Expeditions: export and import', keywords: 'markdown download backup' },
  { label: 'Energy check', keywords: 'check-in fuel mood time available' },
  { label: 'Turn on rank colours', keywords: 'color theme accent skin' },
];

describe('paletteSearch', () => {
  it('finds a quest by its title before any command (SD11)', () => {
    const quests = [{ label: 'Lab report' }, { label: 'Math homework' }, { label: 'Call the plumber' }];
    expect(search('lab', [...quests, ...commands])[0].label).toBe('Lab report');
    const math = search('math', [...quests, ...commands]);
    expect(math.map((r) => r.label)).toEqual(['Math homework']);
  });

  it('does not match letters scattered in order', () => {
    // m-a-t-h appear in order in "Turn on rank colours: theme" and others; none should match.
    expect(matchScore('math', { label: 'Go to Mileage' })).toBe(0);
    expect(matchScore('mlg', { label: 'Mileage' })).toBe(0);
  });

  it('ranks a label that starts with the text above a word inside it, above a keyword', () => {
    const r = search('pla', [{ label: 'Call the plaster man' }, { label: 'Plan' }, { label: 'Notes', keywords: 'plain' }]);
    expect(r.map((x) => x.label)).toEqual(['Plan', 'Call the plaster man', 'Notes']);
  });

  it('finds a page by its old name through its keywords', () => {
    expect(search('mileage', commands)[0].label).toBe('Progress');
    expect(search('route', commands)[0].label).toBe('Plan');
  });

  it('matches several words in any order, each at a word start', () => {
    expect(search('report lab', [{ label: 'Lab report' }, { label: 'Lab' }]).map((x) => x.label)).toEqual(['Lab report']);
  });

  it('two letters do not reach the hidden keywords', () => {
    const r = search('ma', [{ label: 'Math homework' }, { label: 'Expeditions: export and import', keywords: 'markdown' }]);
    expect(r.map((x) => x.label)).toEqual(['Math homework']);
  });

  it('ignores case, accents and apostrophes', () => {
    expect(matchScore('dealers', { label: 'Dealer’s choice' })).toBeGreaterThan(0);
    expect(matchScore('CAFE', { label: 'Café shift' })).toBeGreaterThan(0);
  });

  it('a short fragment inside a word does not match, a longer one does', () => {
    expect(matchScore('ep', { label: 'Lab report' })).toBe(0);
    expect(matchScore('epor', { label: 'Lab report' })).toBeGreaterThan(0);
  });

  it('lists everything for an empty query, in the given order', () => {
    expect(search('', commands).map((c) => c.label)).toEqual(commands.map((c) => c.label));
  });

  it('says Ctrl K on Windows and Cmd K on a Mac', () => {
    expect(isApplePlatform({ platform: 'Win32' })).toBe(false);
    expect(isApplePlatform({ userAgentData: { platform: 'Windows' } })).toBe(false);
    expect(isApplePlatform({ platform: 'MacIntel' })).toBe(true);
    expect(isApplePlatform({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' })).toBe(true);
    expect(paletteChord(false)).toBe('Ctrl K');
    expect(paletteChord(true)).toBe('⌘ K');
  });
});
