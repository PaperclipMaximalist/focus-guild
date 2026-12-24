import { describe, expect, it } from 'vitest';
import { CARD_H, CARD_W, SCENE_COUNT, sceneUrl } from './scenes';
import { STATIONS, letterText, placeAt } from './stations';

describe('the stations', () => {
  it('has a picture for every written station, each a picture of its own', () => {
    expect(SCENE_COUNT).toBe(STATIONS.length);
    const urls = STATIONS.map((_, i) => sceneUrl(i));
    expect(new Set(urls).size).toBe(STATIONS.length);
    for (const url of urls) {
      const svg = decodeURIComponent(url.slice(url.indexOf(',') + 1));
      expect(svg).toContain(`viewBox="0 0 ${CARD_W} ${CARD_H}"`);
      expect(svg).not.toMatch(/NaN|undefined|Infinity/);
      // Every gradient that is used is defined.
      const used = [...svg.matchAll(/url\(#(\w+)\)/g)].map((m) => m[1]);
      for (const id of used) expect(svg).toContain(`id="${id}"`);
    }
  });

  it('goes on past the last one with halts that do not repeat and are the same every time', () => {
    const halts = Array.from({ length: 200 }, (_, i) => placeAt(STATIONS.length + i));
    expect(new Set(halts.map((h) => h.name)).size).toBeGreaterThan(190);
    expect(halts.every((h) => !h.charted && h.scene < SCENE_COUNT)).toBe(true);
    expect(halts.slice(1).every((h, i) => h.scene !== halts[i]!.scene)).toBe(true);
    expect(placeAt(40)).toEqual(placeAt(40));
  });

  it('never uses words that scold', () => {
    for (const s of STATIONS) expect(`${s.name} ${s.hint} ${s.story}`).not.toMatch(/overdue|fail|lazy|should have done/i);
  });
});

describe('the letter', () => {
  const started = '2026-12-01T12:00:00';
  it('says only what happened', () => {
    const text = letterText({ finished: 142, first: { title: 'Call the dentist', at: started } }, started).join(' ');
    expect(text).toContain('142 things');
    expect(text).toContain('“Call the dentist”');
  });
  it('leaves out the first quest when its title is gone', () => {
    const text = letterText({ finished: 1, first: null }, started).join(' ');
    expect(text).toContain('1 thing long');
    expect(text).not.toContain('first line');
  });
});
