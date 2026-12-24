/**
 * The stations: their names, what the courier writes home from each, and the hint
 * that shows while the next one is still in fog.
 *
 * One story runs through the sixteen: a sealed letter with nobody's name on
 * it, getting heavier. The last card opens it (letterText), and what is
 * inside is the member's own record. Past them the line goes on with
 * uncharted halts, which have a picture and the member's quests but no story;
 * their names are put together here.
 *
 * How far each is, is the server's business (server/src/lib/journey.ts).
 */

/** Who carries the letter and signs the cards. The stories are in the first person and never say the name. */
export const COURIER = 'Tock';

export interface Station {
  name: string;
  /** Shown under the fog, before arrival. */
  hint: string;
  /** The courier's words on the back of the card. */
  story: string;
}

export const STATIONS: readonly Station[] = [
  {
    name: 'Lanternfen',
    hint: 'Something is glowing over the marsh.',
    story:
      'The lamplighter here lights one lamp for every thing somebody finally starts. I showed her the letter in my bag. No name, no address, no stamp. She held it up to a flame and said, “Whoever this is for has already begun.” Then she pointed down the line.',
  },
  {
    name: 'Saltglass Pier',
    hint: 'You can smell the sea before you see it.',
    story:
      'The pier is so long that people change their minds halfway and come back braver. The keeper of the light sniffed the envelope. Pencil shavings, she said, and cold tea. Somebody wrote this at a desk, over a lot of evenings.',
  },
  {
    name: 'The Listening Hills',
    hint: 'The hills are pointed at something.',
    story:
      'Everything here is built to hear one very quiet thing. They let me put the letter in the big dish. It hums. Not a tune, more the sound a person makes when they are concentrating and do not know they are doing it.',
  },
  {
    name: 'Umberwood',
    hint: 'There is a door in one of these trees.',
    story:
      'The post office is inside the oldest tree. The postmaster has sorted every letter on this line for sixty years, and he put his glasses on twice for ours. The postmark is real, he says. It is only that the date has not happened yet.',
  },
  {
    name: 'Clockmere',
    hint: 'Something is ticking under the water.',
    story:
      'A whole town of clocks went into the lake, and every one still runs, and no two agree. Nobody here has been late in a hundred years. I asked which one was right. “Whichever one you start by,” they said. The letter is a little heavier today.',
  },
  {
    name: 'Thistledown Halt',
    hint: 'The parcels here do not need carrying.',
    story:
      'They send the post by seed. You tie on your parcel, let go, and trust it. I tried the letter on the smallest one and it would not lift. At Lanternfen it weighed as much as a feather. It has been putting on weight every time you finish something.',
  },
  {
    name: 'Kiln Row',
    hint: 'All the chimneys are lit.',
    story:
      'The seal was made here. A potter knew it at once and showed me the mould: a tiny tick, the kind you put beside a thing that is done. She has only ever made one like it. She would not say who ordered it. She did say they were nervous.',
  },
  {
    name: 'The Long Bridge',
    hint: 'After this one, there is a lot of sky.',
    story:
      'Halfway. The wind took the letter clean out of my bag and over the edge. I had time to think of what I would say to you. Then it came back up, turned around twice, and got into my bag by itself. I do not think it is lost. I think it knows exactly where it is going.',
  },
  {
    name: 'Frostlight',
    hint: 'The sky is moving.',
    story:
      'The astronomer let me hold the envelope up to the green. You can nearly see through it. There is no “once upon a time” in there, no paragraphs at all. It is short lines, one under another, all the way down. It is a list.',
  },
  {
    name: 'Paperbark Market',
    hint: 'You can hear it three stops away.',
    story:
      'There is a stall that reads handwriting by touch. She ran a thumb over the front and laughed. “They press hardest on the ones they did not want to do.” I bought a lantern. I do not have anywhere to put a lantern.',
  },
  {
    name: 'Tidewell',
    hint: 'The moon is much too close.',
    story:
      'The stationmaster has seen a letter like this before. It came through years ago, for someone else, and it was a different letter. “Everybody who rides this far has one,” he said. “Hardly anybody knows it is being written.”',
  },
  {
    name: 'Emberpeak',
    hint: 'It is only grumbling. Probably.',
    story:
      'It was so warm that the seal went soft. I want it on record that I did not open it. I want it on record that one corner opened a little by itself, and that I happened to be holding a lantern. The first word is “Dear”.',
  },
  {
    name: 'The Quiet Stacks',
    hint: 'Somebody has been keeping everything.',
    story:
      'Every letter ever sent on this line has a card in the drawers here. Ours has one too. Under “sender” it gives an address, and the address is this train. Carriage one, by the window. That is the seat across from mine.',
  },
  {
    name: 'Moth Orchard',
    hint: 'The fruit is awake.',
    story:
      'I sat up all night under the trees and thought about it. Carriage one, by the window. Pencil shavings and cold tea. Somebody who starts things, and hums, and presses hard on the difficult ones. I looked across at the seat. It is yours.',
  },
  {
    name: 'Last Signal',
    hint: 'One light, and a very long way to see it from.',
    story:
      'There is one signal and one signaller, and she has been holding the line clear for us. I asked if I should have told you sooner. “No,” she said. “They would have said it could not be about them.” Then she set it to green.',
  },
  {
    name: 'Homeward',
    hint: 'Someone has left a light on.',
    story: 'This is the address. It took me the whole line to read it, because it was never written on the front. Here. It is for you.',
  },
];

export interface LetterFacts {
  finished: number;
  first: { title: string; at: string } | null;
}

/** The letter itself: only things the member really did, counted from the day the journey began. */
export function letterText({ finished, first }: LetterFacts, startedAt: string): string[] {
  const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
  const lines = ['Dear you,'];
  lines.push(
    `This is the list of what you have finished since ${day(startedAt)}. It is ${finished.toLocaleString()} ${finished === 1 ? 'thing' : 'things'} long, which is why it got so heavy.`,
  );
  if (first) lines.push(`The first line says “${first.title}”. You may have forgotten that one. It counted anyway.`);
  lines.push('People remember what is left to do. Somebody ought to carry the other list, so I did.', 'It is in your handwriting.');
  return lines;
}

// ─── Past the last written station ───────────────────────────────────────────

const FIRST = ['Amber', 'Hollow', 'Quill', 'Marrow', 'Sable', 'Copper', 'Wren', 'Thimble', 'Ashen', 'Cinder', 'Velvet', 'Juniper', 'Otter', 'Pewter', 'Saffron', 'Willow', 'Bramble', 'Indigo', 'Gable'];
const SECOND = ['Halt', 'Crossing', 'Reach', 'Hollow', 'Ferry', 'Gate', 'Moor', 'Cutting', 'Sidings', 'Point', 'Weir', 'Fold', 'Landing'];

export interface Place extends Station {
  /** Which picture (scenes.ts). */
  scene: number;
  /** Uncharted halts reuse a picture with its colours turned, so no two in a row look alike. */
  hue: number;
  mirrored: boolean;
  charted: boolean;
}

/** Station `index` on the line, however far: written, or put together the same way every time. */
export function placeAt(index: number): Place {
  const written = STATIONS[index];
  if (written) return { ...written, scene: index, hue: 0, mirrored: false, charted: true };
  const n = index - STATIONS.length;
  // 19 × 13 names, and steps that share no factor with either, so none repeats for 247 halts.
  let first = FIRST[(n * 7 + 3) % FIRST.length]!;
  const second = SECOND[(n * 5 + 2) % SECOND.length]!;
  if (first === second) first = 'Lesser';
  return {
    name: `${first} ${second}`,
    hint: 'Nobody has drawn this part of the map.',
    story: 'Uncharted. There was no station here until you arrived, so I put up a sign.',
    scene: (n * 5 + 6) % STATIONS.length,
    hue: 50 + ((n * 67) % 230),
    mirrored: n % 2 === 0,
    charted: false,
  };
}
