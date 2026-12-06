/**
 * The quick-add grammar is now load-bearing twice over: the Today bar and
 * bulk import both parse with it, so a change here silently changes what an
 * import creates. `now` is injected, so these are timezone-stable.
 */

import { describe, expect, it } from 'vitest';
import { busySpan, capitalFirst, clockLabel, parseBusy, parseQuickAdd, questFields } from './quickAdd';

// A Wednesday, local noon.
const NOW = new Date(2026, 8, 16, 12, 0, 0);

const parse = (s: string) => parseQuickAdd(s, NOW);

describe('title', () => {
  it('strips every recognised token out of the title', () => {
    const r = parse('Write report 2h by fri #work !high');
    expect(r.title).toBe('Write report');
  });

  it('keeps a plain line intact', () => {
    const r = parse('Email the CAS coordinator');
    expect(r.title).toBe('Email the CAS coordinator');
    expect(r.estimatedMinutes).toBeUndefined();
    expect(r.deadline).toBeUndefined();
    expect(r.tags).toEqual([]);
  });

  it('leaves nothing behind when the line is only shorthand', () => {
    // Bulk import relies on this to flag a line as unusable instead of
    // creating a quest with an empty title.
    expect(parse('!high').title).toBe('');
    expect(parse('#tag 2h').title).toBe('');
  });
});

describe('duration', () => {
  it('reads hours, fractional hours and minutes', () => {
    expect(parse('Essay 2h').estimatedMinutes).toBe(120);
    expect(parse('Essay 1.5h').estimatedMinutes).toBe(90);
    expect(parse('Essay 90m').estimatedMinutes).toBe(90);
    expect(parse('Essay 45 min').estimatedMinutes).toBe(45);
  });

  it('does not mistake a number in the title for a duration', () => {
    const r = parse('Read chapter 7');
    expect(r.estimatedMinutes).toBeUndefined();
    expect(r.title).toBe('Read chapter 7');
  });
});

describe('deadline', () => {
  const day = (iso?: string) => (iso ? new Date(iso).getDay() : null);

  it('understands tomorrow and named weekdays', () => {
    expect(new Date(parse('Thing by tomorrow').deadline!).getDate()).toBe(17);
    expect(day(parse('Thing by fri').deadline)).toBe(5);
    expect(day(parse('Thing by monday').deadline)).toBe(1);
  });

  it('picks the next occurrence, not one in the past', () => {
    // Parsed on a Wednesday: "by mon" must land after now.
    const d = new Date(parse('Thing by mon').deadline!);
    expect(d.getTime()).toBeGreaterThan(NOW.getTime());
  });
});

describe('priority and tags', () => {
  it('reads both spellings of priority', () => {
    expect(parse('Thing !high').priorityTier).toBe('HIGH');
    expect(parse('Thing !h').priorityTier).toBe('HIGH');
    expect(parse('Thing !low').priorityTier).toBe('LOW');
    expect(parse('Thing').priorityTier).toBeUndefined();
  });

  it('collects repeated tags', () => {
    expect(parse('Thing #chem #ia').tags).toEqual(['chem', 'ia']);
  });
});

describe('preview chips', () => {
  it('describes everything it recognised, so the preview cannot lie', () => {
    const r = parse('Write report 2h by fri #work !high');
    const labels = r.chips.map((c) => c.label);
    expect(labels).toHaveLength(4);
    expect(labels).toContain('2h');
    expect(labels).toContain('high');
    expect(labels).toContain('#work');
  });
});

describe('exact deadlines', () => {
  const local = (iso?: string) => {
    const d = new Date(iso!);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()];
  };

  it('reads a full date, at 17:00 unless a time is given', () => {
    expect(local(parse('Essay by 2026-10-15').deadline)).toEqual([2026, 10, 15, 17, 0]);
    expect(local(parse('Essay by 2026-10-15 9pm').deadline)).toEqual([2026, 10, 15, 21, 0]);
    expect(local(parse('Essay due 2026-10-15T21:30').deadline)).toEqual([2026, 10, 15, 21, 30]);
    expect(local(parse('Essay due:2026-10-15').deadline)).toEqual([2026, 10, 15, 17, 0]);
  });

  it('reads a month and a day either way round, with or without a year', () => {
    expect(local(parse('Essay by oct 15').deadline)).toEqual([2026, 10, 15, 17, 0]);
    expect(local(parse('Essay by 15 October').deadline)).toEqual([2026, 10, 15, 17, 0]);
    expect(local(parse('Essay by Oct 15th, 2027 at 8:30am').deadline)).toEqual([2027, 10, 15, 8, 30]);
  });

  it('takes a date with no year as the next time it comes round', () => {
    // Parsed on 16 September: 3 March has gone this year.
    expect(local(parse('Essay by mar 3').deadline)).toEqual([2027, 3, 3, 17, 0]);
  });

  it('adds a time to the words it already knew', () => {
    expect(local(parse('Essay by fri 9pm').deadline)).toEqual([2026, 9, 18, 21, 0]);
    expect(local(parse('Essay by tomorrow 08:00').deadline)).toEqual([2026, 9, 17, 8, 0]);
    expect(local(parse('Essay by 9pm').deadline)).toEqual([2026, 9, 16, 21, 0]);
    // 9am has gone by noon, so it is tomorrow's.
    expect(local(parse('Essay by 9am').deadline)).toEqual([2026, 9, 17, 9, 0]);
  });

  it('strips the whole phrase from the title and nothing more', () => {
    expect(parse('Essay by 2026-10-15 9pm draft two').title).toBe('Essay draft two');
    expect(parse('Read by fri 3 chapters').title).toBe('Read 3 chapters');
    expect(parse('Stand by 15 pages').title).toBe('Stand by 15 pages');
    expect(parse('Book by Orwell').deadline).toBeUndefined();
  });

  it('does not guess at a date it cannot read', () => {
    const slash = parse('Essay by 10/15');
    expect(slash.deadline).toBeUndefined();
    expect(slash.title).toBe('Essay');
    expect(slash.warnings[0]).toMatch(/10\/15/);

    const never = parse('Essay by feb 30');
    expect(never.deadline).toBeUndefined();
    expect(never.warnings[0]).toMatch(/isn't a real date/);
  });

  it('keeps a date that has passed, and says so', () => {
    const r = parse('Essay by 2026-09-01');
    expect(local(r.deadline)).toEqual([2026, 9, 1, 17, 0]);
    expect(r.warnings[0]).toMatch(/already passed/);
  });
});

describe('settings', () => {
  it('reads every setting on one line, in any order', () => {
    const r = parse(
      'load:hard Finish IA 1h30m impact:9 cat:comms hour:7pm min:20 max:45m tedious:70% setup:10 urgency:1.5x repeat:daily !med #chem by oct 15',
    );
    expect(r.title).toBe('Finish IA');
    // A routine has no deadline (the editor never gave it one), so the date is
    // dropped and said. (This test used to expect a routine with a deadline.)
    expect(r.warnings).toEqual(['A routine has no deadline, so "oct 15" was left out']);
    expect(r.deadline).toBeUndefined();
    expect(r).toMatchObject({
      estimatedMinutes: 90,
      mentalLoad: 8,
      impact: 9,
      category: 'comms',
      preferredHour: 19,
      minChunkMin: 20,
      maxChunkMin: 45,
      tediousness: 0.7,
      setupCost: 0.1,
      urgencyMult: 1.5,
      isRecurring: true,
      priorityTier: 'MED',
      tags: ['chem'],
    });
  });

  it('leaves out what the line did not say, so the defaults apply', () => {
    // "Email …" would guess comms (see "category" below), so this line starts with a word that guesses nothing.
    const fields = questFields(parse('Read the CAS handbook'));
    expect(fields).toEqual({ title: 'Read the CAS handbook' });
  });

  it('sends exactly what was typed', () => {
    expect(questFields(parse('Past paper 2h load:4 max:1h'))).toEqual({
      title: 'Past paper',
      estimatedMinutes: 120,
      mentalLoad: 8,
      maxChunkMin: 60,
    });
  });

  it('drops a value it cannot use and says why', () => {
    const r = parse('Essay load:9 impact:high cat:gym hour:25 max:2 urgency:9');
    expect(r.title).toBe('Essay');
    expect(questFields(r)).toEqual({ title: 'Essay' });
    expect(r.warnings).toHaveLength(6);
    expect(r.warnings[0]).toMatch(/load:9/);
  });

  it('refuses a shortest session longer than the longest', () => {
    const r = parse('Essay min:60');
    expect(r.minChunkMin).toBeUndefined();
    expect(r.warnings[0]).toMatch(/60m.*50m/);
    expect(parse('Essay min:60 max:90').minChunkMin).toBe(60);
  });

  it('leaves a word with a colon in the title, and mentions it', () => {
    const typo = parse('Essay laod:4');
    expect(typo.title).toBe('Essay laod:4');
    expect(typo.warnings[0]).toMatch(/laod:4/);
    // Punctuation and links are not settings.
    expect(parse('Chem: revise unit 3').warnings).toEqual([]);
    expect(parse('Read https://example.com/page').warnings).toEqual([]);
    expect(parse('Meeting at 10:30').title).toBe('Meeting at 10:30');
  });

  it('gives each recognised setting a chip', () => {
    const labels = parse('Essay load:hard max:45 repeat:daily').chips.map((c) => c.label);
    expect(labels).toEqual(['daily', 'load hard', 'sessions up to 45m']);
  });
});

// ── What people actually type (live-fix round 1: WD5, NV6, QT9, WD16) ──

const at = (iso?: string) => {
  if (!iso) return null;
  const d = new Date(iso);
  return [d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()];
};

describe('a day with no "by"', () => {
  it.each([
    ['expense report fri', 'expense report', [9, 18, 17, 0]],
    ['1:1 with Priya notes 15m mon 9am', '1:1 with Priya notes', [9, 21, 9, 0]],
    ['call the bank tomorrow 9am', 'call the bank', [9, 17, 9, 0]],
    ['tomorrow 9am call the bank', 'call the bank', [9, 17, 9, 0]],
    ['send invoice today 5pm', 'send invoice', [9, 16, 17, 0]],
    ['Submit form dec 12', 'Submit form', [12, 12, 17, 0]],
    ['Submit form 12 dec', 'Submit form', [12, 12, 17, 0]],
    ['Dentist on thu', 'Dentist', [9, 17, 17, 0]],
    ['Review notes next mon', 'Review notes', [9, 21, 17, 0]],
    ['Finish slides FRI', 'Finish slides', [9, 18, 17, 0]],
    ['Wrap up sprint Friday 4pm', 'Wrap up sprint', [9, 18, 16, 0]],
    ['Water plants tonight', 'Water plants', [9, 16, 21, 0]],
    ['Essay 2026-10-01', 'Essay', [10, 1, 17, 0]],
    // Typed on a Wednesday at noon: today, while 17:00 is still ahead (W3.5).
    ['Stand-up prep wed', 'Stand-up prep', [9, 16, 17, 0]],
  ])('%s', (line, title, when) => {
    const r = parse(line);
    expect(r.title).toBe(title);
    expect(at(r.deadline)).toEqual(when);
  });

  it.each([
    ["read May's report", "read May's report"],
    ['call Sun Li', 'call Sun Li'],
    ['call Li Sun', 'call Li Sun'],
    ['study for the sat', 'study for the sat'],
    ['SAT prep', 'SAT prep'],
    ['notes for mon meeting', 'notes for mon meeting'],
    ['Plan the today show segment', 'Plan the today show segment'],
    ["Plan today's tasks", "Plan today's tasks"],
    ['Read chapter 7', 'Read chapter 7'],
  ])('does not read a date in "%s"', (line, title) => {
    const r = parse(line);
    expect(r.deadline).toBeUndefined();
    expect(r.title).toBe(title);
  });

  it('flags a deadline that has already passed, by or bare', () => {
    const late = parse('Essay draft 2h by yesterday');
    expect(late.title).toBe('Essay draft');
    expect(at(late.deadline)).toEqual([9, 15, 17, 0]);
    expect(late.pastDeadline).toBe(true);
    expect(late.warnings).toContain('The deadline "yesterday" has already passed');
    const morning = parse('Stand-up notes today 9am');
    expect(morning.pastDeadline).toBe(true);
    expect(parse('Essay by fri').pastDeadline).toBeUndefined();
  });

  it('reads a time before the day after "by"', () => {
    const r = parse('finish budget deck by 5pm today 2h urgent');
    expect(r.title).toBe('finish budget deck');
    expect(at(r.deadline)).toEqual([9, 16, 17, 0]);
    expect(r.estimatedMinutes).toBe(120);
    expect(r.priorityTier).toBe('HIGH');
  });

  it('reads "before" like "by", and leaves a plain "before" alone', () => {
    expect(at(parse('Stretch before 3pm').deadline)).toEqual([9, 16, 15, 0]);
    expect(parse('Read before class').title).toBe('Read before class');
  });

  it('takes the meeting time in "for 2pm meeting" as the deadline and keeps it in the name', () => {
    const r = parse('prep slides for 2pm meeting 45m');
    expect(r.title).toBe('prep slides for 2pm meeting');
    expect(at(r.deadline)).toEqual([9, 16, 14, 0]);
    expect(r.estimatedMinutes).toBe(45);
    expect(r.unread).toEqual([]);
  });

  it('lets "by" win over a day later in the line', () => {
    const r = parse('Report by mon draft fri');
    expect(at(r.deadline)).toEqual([9, 21, 17, 0]);
    expect(r.title).toBe('Report draft fri');
    expect(r.unread).toEqual(['fri']);
  });
});

describe('lengths in words', () => {
  it.each([
    ['reply to client emails half an hour', 'reply to client emails', 30],
    ['Gym an hour', 'Gym', 60],
    ['Gym 1 hour', 'Gym', 60],
    ['Revise 2 hours', 'Revise', 120],
    ['Revise two hours', 'Revise', 120],
    ['Read 90 min', 'Read', 90],
    ['Read 90 minutes', 'Read', 90],
    ['Read 45 mins', 'Read', 45],
    ['Paper an hour and a half', 'Paper', 90],
    ['Paper 2 and a half hours', 'Paper', 150],
    ['Tidy a quarter of an hour', 'Tidy', 15],
    ['Tidy for twenty minutes', 'Tidy', 20],
    ['Practice for 30m', 'Practice', 30],
    ['Essay 1h30', 'Essay', 90],
    ['Essay 1.5 hrs', 'Essay', 90],
  ])('%s', (line, title, minutes) => {
    const r = parse(line);
    expect(r.title).toBe(title);
    expect(r.estimatedMinutes).toBe(minutes);
  });

  it('does not make a five-minute quest out of "0m"', () => {
    const r = parse('Practice piano 0m');
    expect(r.estimatedMinutes).toBeUndefined();
    expect(r.title).toBe('Practice piano');
    expect(r.warnings[0]).toMatch(/isn't a length of time/);
  });

  it('keeps a number with a word after it in the title', () => {
    expect(parse('Read 2h 3 chapters').title).toBe('Read 3 chapters');
    expect(parse('Read 2h 3 chapters').estimatedMinutes).toBe(120);
  });
});

describe('priority in words', () => {
  it.each([
    ['Fix the leak urgent', 'HIGH', 'Fix the leak'],
    ['URGENT: call the bank', 'HIGH', 'call the bank'],
    ['Send forms asap', 'HIGH', 'Send forms'],
    ['Send forms ASAP', 'HIGH', 'Send forms'],
    ['Send forms !urgent', 'HIGH', 'Send forms'],
    ['Tidy desk low priority', 'LOW', 'Tidy desk'],
    ['Tidy desk !low', 'LOW', 'Tidy desk'],
    ['Taxes high priority', 'HIGH', 'Taxes'],
  ])('%s', (line, tier, title) => {
    const r = parse(line);
    expect(r.priorityTier).toBe(tier);
    expect(r.title).toBe(title);
  });
});

describe('routines', () => {
  it.each([
    ['Gym 30m daily', 'Gym', null],
    ['update project tracker 30m daily', 'update project tracker', null],
    ['Stretch every day', 'Stretch', null],
    ['Stretch everyday', 'Stretch', null],
    ['Water plants every mon,thu', 'Water plants', { kind: 'weekly', days: [1, 4] }],
    ['Water plants every mon and thu', 'Water plants', { kind: 'weekly', days: [1, 4] }],
    ['Water plants every Monday, Wednesday and Friday', 'Water plants', { kind: 'weekly', days: [1, 3, 5] }],
    ['Laundry every 3 days', 'Laundry', { kind: 'interval', every: 3, from: '2026-09-16' }],
    ['Laundry every other day', 'Laundry', { kind: 'interval', every: 2, from: '2026-09-16' }],
    ['Bins every 2 weeks on thu', 'Bins', { kind: 'weekly', days: [4], every: 2, from: '2026-09-16' }],
    ['Bins every other week', 'Bins', { kind: 'weekly', days: [3], every: 2, from: '2026-09-16' }],
    ['Review weekly', 'Review', { kind: 'weekly', days: [3] }],
    ['Review every week on fri', 'Review', { kind: 'weekly', days: [5] }],
    ['Stand-up every weekday', 'Stand-up', { kind: 'weekly', days: [1, 2, 3, 4, 5] }],
    ['Long run weekends', 'Long run', { kind: 'weekly', days: [0, 6] }],
    ['Gym 1h repeat:weekly', 'Gym', { kind: 'weekly', days: [3] }],
    ['Water plants repeat:mon,thu', 'Water plants', { kind: 'weekly', days: [1, 4] }],
    ['Laundry 30m every:3', 'Laundry', { kind: 'interval', every: 3, from: '2026-09-16' }],
    ['Laundry repeat:3d', 'Laundry', { kind: 'interval', every: 3, from: '2026-09-16' }],
    ['Bins repeat:2w:thu', 'Bins', { kind: 'weekly', days: [4], every: 2, from: '2026-09-16' }],
  ])('%s', (line, title, rule) => {
    const r = parse(line);
    expect(r.title).toBe(title);
    expect(r.isRecurring).toBe(true);
    expect(r.repeat).toEqual(rule);
    expect(r.warnings).toEqual([]);
  });

  it('keeps "Daily" in the name when it starts the line', () => {
    const r = parse('Daily journaling 10m');
    expect(r.title).toBe('Daily journaling');
    expect(r.isRecurring).toBe(true);
  });

  it('takes a time after the rhythm as the hour it is planned around', () => {
    const r = parse('Stand-up every mon 9am');
    expect(r.repeat).toEqual({ kind: 'weekly', days: [1] });
    expect(r.preferredHour).toBe(9);
    expect(r.deadline).toBeUndefined();
    expect(parse('Run daily at 7am').preferredHour).toBe(7);
  });

  it('sends the rule with the routine, and nothing for every day', () => {
    expect(questFields(parse('Water plants every mon,thu'))).toEqual({ title: 'Water plants', isRecurring: true, repeat: { kind: 'weekly', days: [1, 4] } });
    expect(questFields(parse('Gym daily'))).toEqual({ title: 'Gym', isRecurring: true });
  });

  it('no longer claims daily is the only repeat, and names what is accepted', () => {
    const r = parse('Gym repeat:fortnightly');
    expect(r.isRecurring).toBeUndefined();
    expect(r.warnings[0]).toMatch(/weekly/);
    expect(r.warnings[0]).not.toMatch(/the only repeat/);
  });

  it('refuses a rhythm the editor cannot hold', () => {
    const r = parse('Deep clean every 6 weeks');
    expect(r.isRecurring).toBeUndefined();
    expect(r.warnings[0]).toMatch(/every 1 to 4 weeks/);
  });

  it('drops a deadline from a routine and says so', () => {
    const r = parse('Write essay 2h by fri repeat:mon');
    expect(r.deadline).toBeUndefined();
    expect(r.warnings).toEqual(['A routine has no deadline, so "fri" was left out']);
  });

  it('does not read "every" in an ordinary title', () => {
    const r = parse('Read every chapter');
    expect(r.isRecurring).toBeUndefined();
    expect(r.title).toBe('Read every chapter');
    expect(r.unread).toEqual([]);
  });
});

describe('hour logs and one sitting', () => {
  it.each([
    ['Guitar practice track:hours', 'Guitar practice'],
    ['Piano track:hours #music', 'Piano'],
    ['log piano', 'Piano'],
    ['Log guitar practice', 'Guitar practice'],
    ['log guitar practice', 'Guitar practice'],
    ['Reading log hours', 'Reading'],
  ])('%s is an hour log', (line, title) => {
    const r = parse(line);
    expect(r.openEnded).toBe(true);
    expect(r.title).toBe(title);
    expect(questFields(r)).toMatchObject({ openEnded: true });
  });

  it('capitalises an hour log title only when it starts with a small letter (N5.10)', () => {
    expect(parse('log guitar practice tomorrow 30m').title).toBe('Guitar practice');
    expect(parse('log 5k runs').title).toBe('5k runs');
    expect(parse('log iPhone repairs').title).toBe('iPhone repairs');
    expect(parse('log German').title).toBe('German');
    expect(parse('log éclair baking').title).toBe('Éclair baking');
    // Other quests keep the title as typed.
    expect(parse('call the plumber').title).toBe('call the plumber');
    expect(capitalFirst('')).toBe('');
    // An import makes what the line says.
    expect(parseQuickAdd('log guitar practice', new Date(), { guessCategory: false }).title).toBe('guitar practice');
  });

  it('leaves "log in" and a log in the middle alone', () => {
    expect(parse('log in to the bank').openEnded).toBeUndefined();
    expect(parse('check the server log').openEnded).toBeUndefined();
    expect(parse('check the server log').title).toBe('check the server log');
  });

  it('drops what an hour log cannot have, and says so', () => {
    const r = parse('log piano 2h by fri daily');
    expect(r.estimatedMinutes).toBeUndefined();
    expect(r.deadline).toBeUndefined();
    expect(r.isRecurring).toBeUndefined();
    expect(r.warnings).toHaveLength(3);
  });

  it.each([
    ['Mock exam 3h in one go', 'Mock exam'],
    ['Mock exam 3h in one sitting', 'Mock exam'],
    ['Mock exam 3h once', 'Mock exam'],
    ['Mock exam nosplit 3h', 'Mock exam'],
  ])('%s is done in one sitting', (line, title) => {
    const r = parse(line);
    expect(r.oneSitting).toBe(true);
    expect(r.title).toBe(title);
    expect(questFields(r)).toMatchObject({ oneSitting: true, estimatedMinutes: 180 });
  });

  it('keeps "once" in the middle of a title', () => {
    expect(parse('once more through the notes').oneSitting).toBeUndefined();
  });
});

describe('category from the first word', () => {
  it.each([
    ['call the plumber', 'comms'],
    ['Email Dana', 'comms'],
    ['reply to client emails', 'comms'],
    ['message the group', 'comms'],
    ['Book the room', 'admin'],
    ['pay rent', 'admin'],
    ['file taxes', 'admin'],
    ['pick up parcel', 'admin'],
    ['expense report fri', 'admin'],
  ])('%s', (line, category) => {
    const r = parse(line);
    expect(r.category).toBe(category);
    expect(r.categoryGuessed).toBe(true);
    expect(r.chips.find((c) => c.key === 'category')?.label).toBe(category);
  });

  it('guesses nothing for other words, a lone word, or when cat: is given', () => {
    expect(parse('Write essay').category).toBeUndefined();
    expect(parse('Call').category).toBeUndefined();
    const typed = parse('call mum cat:creative');
    expect(typed.category).toBe('creative');
    expect(typed.categoryGuessed).toBeUndefined();
  });

  it('can be turned off, as the importer does', () => {
    expect(parseQuickAdd('call the plumber', NOW, { guessCategory: false }).category).toBeUndefined();
  });
});

describe('what was not understood', () => {
  it('names words that look like the grammar but were not read', () => {
    expect(parse('Plan trip !someday').unread).toEqual(['!someday']);
    expect(parse('Meeting at 10:30').unread).toEqual(['10:30']);
    expect(parse('Pay rent every month').unread).toEqual(['every month']);
  });

  it('names nothing on a plain line', () => {
    expect(parse('Email the CAS coordinator').unread).toEqual([]);
    expect(parse('call Sun Li').unread).toEqual([]);
  });
});

describe('the examples on the page', () => {
  it('reads every example the box shows', async () => {
    const { QUICK_EXAMPLES } = await import('./quickAdd');
    for (const line of QUICK_EXAMPLES) {
      const r = parse(line);
      expect(r.warnings).toEqual([]);
      expect(r.unread).toEqual([]);
      expect(r.chips.length).toBeGreaterThan(0);
    }
  });

  it('reads the busy-day lines from the investigation, mixed order and capitals', () => {
    const r = parse('URGENT finish budget deck 2H BY 5PM TODAY #work');
    expect(r).toMatchObject({ title: 'finish budget deck', estimatedMinutes: 120, priorityTier: 'HIGH', tags: ['work'] });
    expect(at(r.deadline)).toEqual([9, 16, 17, 0]);
    const s = parse('#gym DAILY 45 MIN Leg day');
    expect(s).toMatchObject({ title: 'Leg day', estimatedMinutes: 45, isRecurring: true, tags: ['gym'] });
  });
});

describe("today's own weekday (W3.5, N3.15)", () => {
  // Friday 4 December 2026.
  const FRI_10AM = new Date(2026, 11, 4, 10, 0);
  const FRI_6PM = new Date(2026, 11, 4, 18, 0);
  const when = (line: string, now: Date) => at(parseQuickAdd(line, now).deadline);

  it('"fri" on a Friday morning is today at 17:00, and the chip says so', () => {
    const r = parseQuickAdd('expense report fri', FRI_10AM);
    expect(r.title).toBe('expense report');
    expect(at(r.deadline)).toEqual([12, 4, 17, 0]);
    expect(r.chips.find((c) => c.key === 'deadline')?.label).toBe('today 5 PM');
    expect(when('Biology reading ch 4 45m by fri', FRI_10AM)).toEqual([12, 4, 17, 0]);
    expect(when('expense report by friday', FRI_10AM)).toEqual([12, 4, 17, 0]);
  });

  it('once its time has gone, it is next week', () => {
    expect(when('expense report fri', FRI_6PM)).toEqual([12, 11, 17, 0]);
    expect(when('expense report by fri 9am', FRI_10AM)).toEqual([12, 11, 9, 0]);
    expect(when('expense report by fri 9pm', FRI_10AM)).toEqual([12, 4, 21, 0]);
  });

  it('"next fri" is always a week on', () => {
    const r = parseQuickAdd('expense report next fri', FRI_10AM);
    expect(r.title).toBe('expense report');
    expect(at(r.deadline)).toEqual([12, 11, 17, 0]);
    const s = parseQuickAdd('expense report by next fri', FRI_10AM);
    expect(s.title).toBe('expense report');
    expect(at(s.deadline)).toEqual([12, 11, 17, 0]);
  });

  it('another weekday is still the next one', () => {
    expect(when('expense report mon', FRI_10AM)).toEqual([12, 7, 17, 0]);
    expect(when('expense report next mon', FRI_10AM)).toEqual([12, 7, 17, 0]);
  });
});

describe('busy times typed in the box (W3.6)', () => {
  // Friday 4 December 2026, 10:00.
  const NOW_FRI = new Date(2026, 11, 4, 10, 0);
  const busy = (line: string, now = NOW_FRI) => parseBusy(line, now);

  it.each([
    ['meeting at 2pm 1h', 'meeting', 14 * 60, 15 * 60],
    ['meeting at 2pm', 'meeting', 14 * 60, 15 * 60],
    ['Team meeting 14:00 30m', 'Team meeting', 14 * 60, 14 * 60 + 30],
    ['lunch w/ Dana 12:30', 'lunch w/ Dana', 12 * 60 + 30, 13 * 60 + 30],
    ['lunch with Dana at 12:30', 'lunch with Dana', 12 * 60 + 30, 13 * 60 + 30],
    ['lecture 10-11am', 'lecture', 10 * 60, 11 * 60],
    ['shift 2pm-3pm', 'shift', 14 * 60, 15 * 60],
    ['class 2-3:30pm', 'class', 14 * 60, 15 * 60 + 30],
    ['dentist appointment 11-1pm', 'dentist appointment', 11 * 60, 13 * 60],
    ['client call at 4pm for 90 min', 'client call', 16 * 60, 17 * 60 + 30],
    ['call with Priya at 3', 'call with Priya', 15 * 60, 16 * 60],
  ])('%s', (line, title, startMin, endMin) => {
    expect(busy(line)).toMatchObject({ title, startMin, endMin, date: '2026-12-04', dayLabel: 'today' });
  });

  it('takes a day: tomorrow, a weekday, next week', () => {
    expect(busy('meeting at 2pm tomorrow')).toMatchObject({ title: 'meeting', date: '2026-12-05', dayLabel: 'tomorrow' });
    expect(busy('tomorrow 9am standup 15m')).toMatchObject({ title: 'standup', startMin: 9 * 60, endMin: 9 * 60 + 15, date: '2026-12-05' });
    expect(busy('meeting on mon at 10am')).toMatchObject({ title: 'meeting', date: '2026-12-07' });
    expect(busy('meeting fri 2pm')).toMatchObject({ date: '2026-12-04', dayLabel: 'today' });
    expect(busy('meeting next fri 2pm')).toMatchObject({ date: '2026-12-11' });
  });

  it('a time already over today, with no day said, stays today and is marked over (W4.10)', () => {
    // Saturday 5 December, 11:07: the morning's meeting, typed after it.
    const late = new Date(2026, 11, 5, 11, 7);
    expect(busy('team meeting 10-11am', late)).toEqual({ title: 'team meeting', startMin: 600, endMin: 660, date: '2026-12-05', dayLabel: 'today', over: true });
    expect(busy('meeting at 9am', new Date(2026, 11, 4, 15, 0))).toMatchObject({ date: '2026-12-04', dayLabel: 'today', over: true });
    // Under way or still ahead: today, not over.
    expect(busy('team meeting 11am-12pm', late)).not.toHaveProperty('over');
    expect(busy('meeting at 2pm', late)).toMatchObject({ date: '2026-12-05', dayLabel: 'today' });
    expect(busy('meeting at 2pm', late)).not.toHaveProperty('over');
    // A day said keeps its own day: "tomorrow" is never over.
    expect(busy('meeting 10-11am tomorrow', late)).toMatchObject({ date: '2026-12-06', dayLabel: 'tomorrow' });
    expect(busy('meeting 10-11am tomorrow', late)).not.toHaveProperty('over');
  });

  it('takes a weekly rhythm', () => {
    expect(busy('lecture every mon, wed 10-11am')).toEqual({ title: 'lecture', startMin: 600, endMin: 660, days: [1, 3], dayLabel: 'every Mon, Wed' });
  });

  it('is not a busy time without a meeting word, a time, or when the line is work about a meeting', () => {
    expect(busy('call Sam tomorrow 9am')).toBeNull();
    expect(busy('call Sam 9am 15m')).toBeNull();
    expect(busy('meeting notes')).toBeNull();
    expect(busy('essay 2h by fri')).toBeNull();
    expect(busy('prep slides for 2pm meeting 45m')).toBeNull();
    expect(busy('agenda for meeting at 2pm')).toBeNull();
    expect(busy('read class notes ch 2-3')).toBeNull();
    expect(busy('send meeting recap by 5pm')).toBeNull();
  });

  it('only the one-line box asks for it: an import or a step stays a quest', () => {
    expect(parseQuickAdd('meeting at 2pm 1h', NOW_FRI).busy).toBeUndefined();
    expect(parseQuickAdd('meeting at 2pm 1h', NOW_FRI, { busy: true }).busy).toMatchObject({ startMin: 840, endMin: 900 });
  });

  it('says the span plainly', () => {
    expect(busySpan(14 * 60, 15 * 60)).toBe('2:00 to 3:00 PM');
    expect(busySpan(11 * 60 + 30, 13 * 60)).toBe('11:30 AM to 1:00 PM');
    expect(clockLabel(17 * 60)).toBe('5 PM');
    expect(clockLabel(9 * 60 + 30)).toBe('9:30 AM');
    expect(clockLabel(0)).toBe('12 AM');
  });
});

describe('titles keep no leftover words (W4.9)', () => {
  // Saturday 5 December 2026, 11:19.
  const SAT = new Date(2026, 11, 5, 11, 19);
  const p = (line: string) => parseQuickAdd(line, SAT);

  it('cuts every urgency word once the priority is set', () => {
    const r = p('urgent: fix invoice error for client 20m asap');
    expect(r.title).toBe('fix invoice error for client');
    expect(r.priorityTier).toBe('HIGH');
    expect(r.estimatedMinutes).toBe(20);
    expect(p('Send forms !high asap').title).toBe('Send forms');
    expect(p('ASAP: renew passport urgent').title).toBe('renew passport');
    expect(p('Taxes high priority asap').title).toBe('Taxes');
  });

  it('a word that only looks like one stays when no priority was set', () => {
    expect(p('read urgently').title).toBe('read urgently');
  });

  it('cuts the little word before a day that was taken', () => {
    const lunch = p('order team lunch for tuesday');
    expect(lunch.title).toBe('order team lunch');
    expect(new Date(lunch.deadline!).getDay()).toBe(2);
    expect(p('call mum for next mon').title).toBe('call mum');
    expect(p('send the deck on fri').title).toBe('send the deck');
    expect(p('pay rent this fri').title).toBe('pay rent');
  });

  it('keeps "for" when the day was not taken, or the time stays in the title', () => {
    // "sat" after "for" may be the SAT: not a day, so nothing is cut.
    expect(p('study for sat').title).toBe('study for sat');
    expect(p('slides for 2pm meeting').title).toBe('slides for 2pm meeting');
  });
});

describe('a month and day just gone (N4.5)', () => {
  // Saturday 5 December 2026, 17:30.
  const DEC5 = new Date(2026, 11, 5, 17, 30);
  const local = (iso?: string) => {
    const d = new Date(iso!);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()];
  };

  it('a date less than 60 days back stays this year and says it has passed', () => {
    const r = parseQuickAdd('Pay phone bill 15m by dec 1', DEC5);
    expect(local(r.deadline)).toEqual([2026, 12, 1]);
    expect(r.pastDeadline).toBe(true);
    expect(r.warnings).toContain('The deadline "dec 1" has already passed');
    expect(r.title).toBe('Pay phone bill');
    expect(local(parseQuickAdd('Essay by 20 oct', DEC5).deadline)).toEqual([2026, 10, 20]);
  });

  it('an older date is next year', () => {
    const r = parseQuickAdd('Renew insurance by jan 10', DEC5);
    expect(local(r.deadline)).toEqual([2027, 1, 10]);
    expect(r.pastDeadline).toBeUndefined();
    expect(local(parseQuickAdd('Essay by oct 1', DEC5).deadline)).toEqual([2027, 10, 1]);
  });

  it('today and later this year are as before', () => {
    expect(local(parseQuickAdd('Wrap gifts by dec 20', DEC5).deadline)).toEqual([2026, 12, 20]);
    expect(parseQuickAdd('Wrap gifts by dec 20', DEC5).pastDeadline).toBeUndefined();
  });
});
