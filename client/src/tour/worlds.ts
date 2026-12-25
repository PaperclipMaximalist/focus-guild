/**
 * The worlds as moods, for the tour's "pick your world". The worlds
 * themselves are the lines (src/lines); this only says how each one feels. A
 * line with no entry here is still offered, by its own name and journey.
 */

import type { Line } from '../lines/types';

const MOODS: Record<string, { mood: string; feel: string }> = {
  orbital: { mood: 'Dreamy', feel: 'A slow train through space, with a crystal for company.' },
  spire: { mood: 'Epic', feel: 'An airship over a cathedral city, banners up, gold on black iron.' },
  star: { mood: 'Bold', feel: 'A guild lounge in orbit, a violet nebula outside the glass.' },
  sleeper: { mood: 'Cosy', feel: 'A log cabin on rails, fairy lights, something hot on the table.' },
  night: { mood: 'Quiet', feel: 'Rain on the platform at the blue hour, and nobody else around.' },
  deep: { mood: 'Still', feel: 'Deep green water, brass and glass, a whale going by.' },
  dispatch: { mood: 'Gritty', feel: 'A copper cockpit over a scrapyard in the dust.' },
};

export interface World {
  id: string;
  name: string;
  mood: string;
  feel: string;
  line: Line;
}

/** Every world on offer: the ones with a mood in the order above, then any other. */
export function worldsOf(lines: readonly Line[]): World[] {
  const order = Object.keys(MOODS);
  const place = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
  return [...lines]
    .sort((a, b) => place(a.id) - place(b.id) || a.order - b.order)
    .map((line) => ({ id: line.id, name: line.name, mood: MOODS[line.id]?.mood ?? line.name, feel: MOODS[line.id]?.feel ?? line.journey, line }));
}
