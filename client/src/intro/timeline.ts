/**
 * When everything happens, in seconds. The sound track (assets/intro/film.mp3)
 * was mixed to these numbers and the pictures are drawn from them, so a cue
 * moved here has to be moved in the mix as well (design/intro/README.md).
 *
 * The music runs at 100 beats a minute: a bar is 2.4 s, and every big moment
 * in CUE sits on a bar line.
 */

export type Speaker = 'me' | 'tock' | 'guild';

export interface Line {
  id: string;
  who: Speaker;
  text: string;
  /** When the voice starts, and how long it speaks. */
  at: number;
  dur: number;
}

export const DURATION = 180;

export const CUE = {
  list: 5.0,
  planner: 9.8,
  topple: 18.3,
  rubble: 20.4,
  /** At the desk again, seen from behind him: his head goes down on the laptop twice. */
  laptop: 23.4,
  bang: 25.2,
  crack: 26.4,
  /** The third time a hole opens under it, he hangs on, it pulls him in, and we go in after him. */
  tear: 27.6,
  pull: 28.4,
  through: 29.4,
  vista: 31.2,
  /** The camera comes round to the adventurer's face. */
  face: 40.2,
  pile: 56.7,
  buried: 64.8,
  /** A small door draws itself in front of him, and opens. */
  door: 67.8,
  open: 70.2,
  room: 74.4,
  touch: 86.4,
  /** Inside the crystal ball. */
  ball: 88.8,
  labels: 93.6,
  forward: 98.4,
  graph: 103.2,
  engine: 112.8,
  board: 120.0,
  split: 127.2,
  first: 133.2,
  start: 139.2,
  /** Doing it: the letter, the exam, the book. */
  exam: 142.8,
  book: 145.2,
  /** The council runs over. */
  late: 147.6,
  replan: 153.6,
  /** Back at the desk, awake. */
  desk: 160.8,
  screen: 164.4,
  route: 168.0,
  title: 172.8,
  credit: 176.4,
} as const;

export { MAX_QUEST_LENGTH, SAMPLE_QUEST, cleanQuest } from './quest';

export const LINES: readonly Line[] = [
  { id: 'a1', who: 'me', text: 'I have ADHD. So I make lists.', at: 1.6, dur: 2.58 },
  { id: 'a2', who: 'me', text: 'But the list keeps growing. I finish one thing, and forget the other nine.', at: 5.1, dur: 4.31 },
  { id: 'a3', who: 'me', text: 'So I plan the whole day by hand. Thirty minutes, gone, before I’ve even started.', at: 10.2, dur: 5.14 },
  { id: 'a4', who: 'me', text: 'Then one thing runs late, and the whole day falls over.', at: 16.2, dur: 3.48 },
  { id: 'a5', who: 'me', text: 'I didn’t need a longer list. I needed somewhere to start.', at: 21.1, dur: 3.64 },
  { id: 'b1', who: 'me', text: 'Okay. New world. Same to-do list.', at: 37.2, dur: 2.28 },
  { id: 'b2', who: 'me', text: 'Groceries. Moon cheese, two phoenix eggs, normal bread.', at: 41.0, dur: 3.61 },
  { id: 'b3', who: 'me', text: 'Levitation exam. Tomorrow. I have not left the ground.', at: 45.2, dur: 3.54 },
  { id: 'b4', who: 'me', text: 'Group project. The slime farm. The slimes are multiplying.', at: 49.3, dur: 4.10 },
  { id: 'b5', who: 'me', text: 'Library book. Due tomorrow. It bites now.', at: 53.9, dur: 2.69 },
  { id: 'c1', who: 'me', text: 'Laundry, before the socks organize.', at: 56.7, dur: 1.98 },
  { id: 'c2', who: 'me', text: 'Dragon’s birthday. What do you even get a dragon?', at: 58.0, dur: 2.59 },
  { id: 'c3', who: 'me', text: 'Fix the wand. Don’t point the wand.', at: 59.7, dur: 1.80 },
  { id: 'c4', who: 'me', text: 'Water the mandrake. Wear earplugs.', at: 60.8, dur: 1.92 },
  { id: 'c5', who: 'me', text: 'That thing I’ve been putting off.', at: 61.9, dur: 1.42 },
  { id: 'c6', who: 'me', text: 'Was there a fifth thing? There was a fifth thing.', at: 62.6, dur: 2.21 },
  { id: 'b6', who: 'me', text: 'Where do I even start?', at: 65.7, dur: 1.57 },
  { id: 'r0', who: 'guild', text: 'It’s open! Come in, come in.', at: 70.5, dur: 1.67 },
  { id: 'r1', who: 'guild', text: 'Welcome to the Adventurers’ Guild!', at: 74.9, dur: 1.92 },
  { id: 'r2', who: 'guild', text: 'Oh. That’s a lot of quests for one person.', at: 77.6, dur: 2.36 },
  { id: 'r3', who: 'guild', text: 'Don’t carry them. Put them in the crystal.', at: 81.0, dur: 2.22 },
  { id: 't1', who: 'tock', text: 'Hi! I’m Tock. Let’s see what you’ve got.', at: 89.8, dur: 2.38 },
  { id: 't2', who: 'tock', text: 'When is it due? How heavy is it? How long will it really take?', at: 93.7, dur: 3.37 },
  { id: 'b7', who: 'me', text: 'That’s the one I keep putting off.', at: 98.6, dur: 1.82 },
  { id: 't3', who: 'tock', text: 'Ten minutes. Due today. High priority.', at: 100.7, dur: 2.66 },
  { id: 't4', who: 'tock', text: 'Now, what has to come first?', at: 103.8, dur: 1.72 },
  { id: 't5', who: 'tock', text: 'The focus machine fits it all into the time you have.', at: 113.4, dur: 3.09 },
  { id: 't6', who: 'tock', text: 'You have four hours. So we plan four hours.', at: 120.4, dur: 2.65 },
  { id: 't7', who: 'tock', text: 'Your meeting stays put. Everything else fits around it.', at: 123.8, dur: 2.99 },
  { id: 't8', who: 'tock', text: 'The slime farm is too big. So it comes in steps. What can wait, waits until tomorrow.', at: 127.5, dur: 5.46 },
  { id: 't9', who: 'tock', text: 'And the one you keep putting off? Ten minutes. It goes first.', at: 133.8, dur: 3.43 },
  { id: 'b8', who: 'me', text: 'Oh no. Not again.', at: 150.0, dur: 1.21 },
  { id: 't10', who: 'tock', text: 'Day went sideways? Watch.', at: 151.6, dur: 1.94 },
  { id: 'b9', who: 'me', text: 'That’s it?', at: 156.2, dur: 0.83 },
  { id: 't11', who: 'tock', text: 'That’s it. What’s done stays done.', at: 157.4, dur: 1.98 },
  { id: 'b10', who: 'me', text: 'Okay. For real this time.', at: 162.4, dur: 1.82 },
  { id: 'f1', who: 'me', text: 'A to-do list tells you what you owe.', at: 170.2, dur: 1.92 },
  { id: 'f2', who: 'me', text: 'Focus Guild tells you what to do now.', at: 173.3, dur: 2.37 },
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
  { from: CUE.door, show: 69.2 },
  { from: CUE.room, show: 76.4 },
  { from: CUE.ball, show: 89.7 },
  { from: 106.8, show: 111.3 },
  { from: CUE.start, show: 141.6 },
  { from: CUE.exam, show: 144.6 },
  { from: CUE.book, show: 147.0 },
  { from: CUE.late, show: 149.2 },
  { from: CUE.replan, show: 155.4 },
  { from: CUE.desk, show: 162.2 },
  { from: CUE.screen, show: 167.2 },
  { from: CUE.route, show: 169.8 },
  { from: CUE.credit, show: 178.2 },
].sort((a, b) => a.from - b.from);

export function stillAt(t: number): number {
  let show = STILLS[0]!.show;
  for (const s of STILLS) {
    if (s.from > t) break;
    show = s.show;
  }
  return show;
}
