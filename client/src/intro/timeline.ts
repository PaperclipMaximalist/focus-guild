/**
 * When everything happens, in seconds. The sound track (assets/intro/film.mp3)
 * was mixed to these numbers and the pictures are drawn from them, so a cue
 * moved here has to be moved in the mix as well (design/intro/README.md).
 *
 * The music runs at 100 beats a minute: a bar is 2.4 s, and every big moment
 * in CUE sits on a bar line.
 */

export type Speaker = 'me' | 'tock' | 'conductor' | 'knight' | 'engineer';

export interface Line {
  id: string;
  who: Speaker;
  text: string;
  /** When the voice starts, and how long it speaks. */
  at: number;
  dur: number;
}

export const DURATION = 139.2;

export const CUE = {
  list: 5.0,
  planner: 9.8,
  topple: 18.3,
  rubble: 20.4,
  glow: 23.9,
  tear: 26.4,
  vista: 31.2,
  /** The camera comes round to the adventurer's face. */
  face: 40.2,
  pile: 56.7,
  buried: 64.8,
  door: 67.8,
  hall: 72.0,
  sort: 78.6,
  first: 97.2,
  start: 103.2,
  float: 105.6,
  slimes: 108.0,
  level: 110.4,
  dragon: 112.2,
  shatter: 115.2,
  replan: 120.0,
  screen: 125.4,
  title: 129.6,
  credit: 133.0,
} as const;

export { MAX_QUEST_LENGTH, SAMPLE_QUEST, cleanQuest } from './quest';

export const LINES: readonly Line[] = [
  { id: 'a1', who: 'me', text: 'I have ADHD. So I make lists.', at: 1.6, dur: 2.58 },
  { id: 'a2', who: 'me', text: 'But the list keeps growing. I finish one thing, and forget the other nine.', at: 5.1, dur: 4.31 },
  { id: 'a3', who: 'me', text: 'So I plan the whole day by hand. Thirty minutes, gone, before I’ve even started.', at: 10.2, dur: 5.14 },
  { id: 'a4', who: 'me', text: 'Then one thing runs late, and the whole day falls over.', at: 16.2, dur: 3.48 },
  { id: 'a5', who: 'me', text: 'I didn’t need a longer list. I needed somewhere to start.', at: 21.5, dur: 3.64 },
  { id: 'b1', who: 'me', text: 'Okay. New world. Same to-do list.', at: 37.2, dur: 2.28 },
  { id: 'b2', who: 'me', text: 'Groceries. Moon cheese, two phoenix eggs, normal bread.', at: 41.0, dur: 3.61 },
  { id: 'b3', who: 'me', text: 'Levitation exam. Tomorrow. I have not left the ground.', at: 45.2, dur: 3.54 },
  { id: 'b4', who: 'me', text: 'Group project. The slime farm. The slimes are multiplying.', at: 49.3, dur: 4.1 },
  { id: 'b5', who: 'me', text: 'Library book. Overdue. It bites now.', at: 53.9, dur: 2.48 },
  { id: 'c1', who: 'me', text: 'Laundry, before the socks organize.', at: 56.7, dur: 1.98 },
  { id: 'c2', who: 'me', text: 'Dragon’s birthday. What do you even get a dragon?', at: 58.0, dur: 2.59 },
  { id: 'c3', who: 'me', text: 'Fix the wand. Don’t point the wand.', at: 59.7, dur: 1.8 },
  { id: 'c4', who: 'me', text: 'Water the mandrake. Wear earplugs.', at: 60.8, dur: 1.92 },
  { id: 'c5', who: 'me', text: 'That thing I’ve been putting off.', at: 61.9, dur: 1.42 },
  { id: 'c6', who: 'me', text: 'Was there a fifth thing? There was a fifth thing.', at: 62.6, dur: 2.21 },
  { id: 'b6', who: 'me', text: 'Where do I even start?', at: 65.7, dur: 1.57 },
  { id: 't1', who: 'tock', text: 'Hey. That looks heavy. Put it down.', at: 68.9, dur: 2.22 },
  { id: 't2', who: 'tock', text: 'Welcome to the Guild! I’m Tock. We’ll sort it.', at: 75.0, dur: 2.67 },
  { id: 'd1', who: 'conductor', text: 'How long have you got today? Four hours? Then we plan four hours.', at: 79.6, dur: 4.23 },
  { id: 'k1', who: 'knight', text: 'The exam is tomorrow. That goes early, while your head is sharp.', at: 84.6, dur: 3.51 },
  { id: 'e1', who: 'engineer', text: 'This slime farm is too big. Let’s cut it into steps!', at: 88.8, dur: 2.82 },
  { id: 'd2', who: 'conductor', text: 'Groceries at five. And breaks. Breaks are not optional.', at: 92.5, dur: 3.76 },
  { id: 't3', who: 'tock', text: 'And this one. The one you keep putting off. Ten minutes. We start here.', at: 97.7, dur: 4.26 },
  { id: 'b7', who: 'me', text: 'Oh no. Not again.', at: 116.3, dur: 1.21 },
  { id: 't4', who: 'tock', text: 'Day went sideways? Watch.', at: 118.0, dur: 1.94 },
  { id: 'b8', who: 'me', text: 'That’s it?', at: 122.0, dur: 0.83 },
  { id: 't5', who: 'tock', text: 'That’s it. What’s done stays done.', at: 123.1, dur: 1.98 },
  { id: 'f1', who: 'me', text: 'A to-do list tells you what you owe.', at: 126.9, dur: 1.92 },
  { id: 'f2', who: 'me', text: 'Focus Guild tells you what to do now.', at: 130.1, dur: 2.37 },
  { id: 't6', who: 'tock', text: 'So. What’s first?', at: 135.6, dur: 1.23 },
];

const HOLD = 0.7;
const byId = new Map(LINES.map((l) => [l.id, l]));

export function line(id: string): Line {
  const l = byId.get(id);
  if (!l) throw new Error(`No line called ${id}`);
  return l;
}

/** The line whose words belong on screen at `t`: from its first sound until a beat after its last, or the next line. */
export function lineAt(t: number): Line | null {
  let now: Line | null = null;
  for (const l of LINES) {
    if (l.at > t) break;
    now = l;
  }
  return now && t < now.at + now.dur + HOLD ? now : null;
}

/**
 * For someone who has asked their device for less movement: the film as a set
 * of still pictures, one a line, each held until the next. Every picture is a
 * moment when the words have finished arriving and nothing is flashing.
 */
const STILLS: readonly { from: number; show: number }[] = [
  ...LINES.map((l) => ({ from: l.at, show: l.at + l.dur })),
  { from: 0, show: 1.5 },
  { from: CUE.vista, show: 35 },
  { from: CUE.door, show: 68.7 },
  { from: CUE.hall, show: 74.4 },
  { from: CUE.start, show: 104.6 },
  { from: CUE.float, show: 107.8 },
  { from: CUE.slimes, show: 110.2 },
  { from: CUE.level, show: 111.8 },
  { from: CUE.dragon, show: 113.6 },
  { from: CUE.replan, show: 121.5 },
].sort((a, b) => a.from - b.from);

export function stillAt(t: number): number {
  let show = STILLS[0]!.show;
  for (const s of STILLS) {
    if (s.from > t) break;
    show = s.show;
  }
  return show;
}
