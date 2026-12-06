import { describe, expect, it } from 'vitest';
import { CLOSED_FEW, MASCOT_EVENTS, PANEL_LINES, PANEL_LINES_WITH, greetingFor, linesFor, panelLine, type MascotEvent, type PanelState } from './mascotLines';

const events = Object.keys(MASCOT_EVENTS) as MascotEvent[];
const panelStates = Object.keys(PANEL_LINES) as PanelState[];
const everyLine = () => [
  ...events.flatMap((e) => [...linesFor(e, 1), ...linesFor(e, 5)]),
  ...panelStates.flatMap((s) => PANEL_LINES[s]),
];

describe('mascot lines', () => {
  it.each([1, 5])('leaves no {n} placeholder behind for n = %i', (n) => {
    for (const event of events) {
      for (const line of linesFor(event, n)) expect(line).not.toContain('{n}');
    }
  });

  it('counts correctly for one', () => {
    for (const event of events) {
      for (const line of linesFor(event, 1)) {
        expect(line).not.toMatch(/\b1 (stragglers|days|late ones|late quests|quests)\b/);
      }
    }
  });

  // The wording changed with round 2's names: late quests, not stragglers.
  it('uses the plural wording for other counts', () => {
    expect(linesFor('overdue', 5)).toContain('5 late quests. we sort them, we don’t panic.');
    expect(linesFor('overdue', 1)).toContain('1 late quest. we sort it, we don’t panic.');
  });

  it('never says overdue', () => {
    for (const line of everyLine()) expect(line).not.toMatch(/overdue/i);
  });

  it('is Tock speaking, not the old duck', () => {
    for (const line of everyLine()) expect(line).not.toMatch(/\b(duck|ducks|quack|pond|bread|squeak)\b/i);
  });

  it('keeps every line short enough for a phone', () => {
    for (const line of everyLine()) expect(line.length).toBeLessThanOrEqual(64);
  });

  it('gives every panel state a line, steady for a seed', () => {
    for (const state of panelStates) {
      expect(PANEL_LINES[state].length).toBeGreaterThan(0);
      expect(panelLine(state, 7)).toBe(panelLine(state, 7));
      expect(PANEL_LINES[state]).toContain(panelLine(state, -3));
    }
  });

  it('tells a member with no quests what to do first', () => {
    for (const line of PANEL_LINES.empty) expect(line).toMatch(/quest/);
  });

  it('reads cleanly at night and never reuses "late" for the hour (R3.9, X3.7)', () => {
    expect(linesFor('greetNight', undefined)).toEqual([
      'up past midnight? i’ll keep the clock quiet.',
      'it’s late. future you says thanks for sleeping.',
    ]);
  });

  it('offers what the Late page offers: move it, finish it or delete it', () => {
    expect(linesFor('overdue', 3)).toContain('3 late ones. move one, finish one, or delete one. all fine.');
    expect(linesFor('overdue', 1)).toContain('one late one. move it, finish it or delete it. all fine.');
    for (const n of [1, 3]) for (const l of linesFor('overdue', n)) expect(l).not.toMatch(/drop|new date/);
  });

  it('counts trophies, and reads as one without a count', () => {
    expect(linesFor('achievement', 1)).toContain('a trophy! stamping it.');
    expect(linesFor('achievement', 2)).toContain('2 trophies. stamping them all.');
    expect(linesFor('achievement', undefined)).toContain('a trophy! stamping it.');
    for (const l of linesFor('achievement', 2)) expect(l).not.toMatch(/twice/);
  });

  it('keeps the lower-case voice', () => {
    for (const l of linesFor('levelUp', undefined)) expect(l).toBe(l.toLowerCase());
  });

  it('introduces Tock to a newcomer', () => {
    expect(linesFor('welcome', undefined)).toEqual(['i’m tock, the guild courier. hand me your first quest.']);
    expect(PANEL_LINES.welcome[0]).toMatch(/tock/);
  });

  it('says "still up?" only before dawn, and a morning line before the working day (R4.4)', () => {
    expect(panelLine('preDawn', 0, '9 am')).toBe('still up? today’s plan starts at 9 am.');
    expect(panelLine('preDawn', 0, null)).toBe('still up? today’s plan starts in the morning.');
    expect(panelLine('beforeWork', 0, { t: '9 am', hour: 6 })).toBe('morning. the plan starts at 9 am. coffee first?');
    expect(panelLine('beforeWork', 0, { hour: 6 })).toBe('morning. your plan starts soon. coffee first?');
    // a working day that starts after noon is not greeted with "morning"
    expect(panelLine('beforeWork', 0, { t: '4 pm', hour: 14 })).toBe('your plan starts at 4 pm. a quiet start first?');
    for (const l of [...PANEL_LINES.beforeWork, PANEL_LINES_WITH.beforeWork!]) expect(l).not.toMatch(/still up/);
  });

  it('names the plan’s next quest to start with, and the one on now (R4.9, W4.4)', () => {
    expect(panelLine('start', 0, { title: 'Draft lab notes' })).toBe('first up: Draft lab notes. i’ve got the stamp.');
    for (const l of PANEL_LINES.start) expect(l).not.toMatch(/easy one/);
    expect(panelLine('blockOn', 0, { title: 'Prep slides' })).toBe('on now: Prep slides. start when you’re ready.');
    // only a running timer gets "i'm keeping the time"
    for (const s of panelStates.filter((x) => x !== 'timing')) for (const l of PANEL_LINES[s]) expect(l).not.toMatch(/keeping the time/);
    expect(PANEL_LINES.timing).toEqual(['steady work. i’m keeping the time.']);
    expect(PANEL_LINES.goingFocus).toEqual(['time logged. the rings are filling.']);
    for (const l of PANEL_LINES.goingFocus) expect(l).not.toMatch(/stamp/);
  });

  it('keeps the lines with a quest’s title short enough', () => {
    const title = 'x'.repeat(28);
    for (const s of ['start', 'blockOn'] as const) expect(panelLine(s, 0, { title }).length).toBeLessThanOrEqual(64);
  });

  it('never repeats night’s words when something is due (R4.9)', () => {
    for (const l of PANEL_LINES.nightDue) expect(PANEL_LINES.night).not.toContain(l);
  });

  it('never says it can wait when something is due (nightDue)', () => {
    for (const l of PANEL_LINES.nightDue) expect(l).not.toMatch(/wait/);
    expect(PANEL_LINES.dayoff).toEqual(['day off. i’m charging. you should too.']);
    expect(PANEL_LINES.nothingPlanned).toEqual(['nothing planned today. add one, or enjoy it.']);
    expect(PANEL_LINES.questsDone).toEqual(['every quest delivered. routines left.']);
  });
});

describe('the greeting fits the day (X4.5, N4.12)', () => {
  it('says "nothing late yet" only when nothing is late', () => {
    expect(greetingFor(11, { late: 1 })).toBe('greetMorning');
    expect(greetingFor(11)).toBe('greetMorning');
    for (const l of linesFor('greetMorning', undefined)) expect(l).not.toMatch(/nothing late/);
    expect(greetingFor(11, { late: 0 })).toBe('greetMorningClear');
    expect(linesFor('greetMorningClear', undefined)).toContain('fresh day, nothing late yet. good start.');
  });

  it('says "past midnight" only from midnight to 5', () => {
    expect(greetingFor(0)).toBe('greetNight');
    expect(greetingFor(4)).toBe('greetNight');
    expect(greetingFor(22)).toBe('greetLateEvening');
    expect(greetingFor(23)).toBe('greetLateEvening');
    for (const l of linesFor('greetLateEvening', undefined)) expect(l).not.toMatch(/midnight/);
  });

  it('keeps the evening lines for after the working day, and "one tiny thing" for when it fits', () => {
    const now = new Date(2026, 11, 5, 17, 10).getTime();
    const workEnd = new Date(2026, 11, 5, 18, 0).getTime();
    expect(greetingFor(17, { now, workEnd })).toBe('greetWorkEvening');
    for (const l of linesFor('greetWorkEvening', undefined)) expect(l).not.toMatch(/evening shift|winding down/);
    const later = new Date(2026, 11, 5, 18, 30).getTime();
    expect(greetingFor(18, { now: later, workEnd })).toBe('greetEvening');
    expect(linesFor('greetEvening', undefined).join(' ')).not.toMatch(/tiny thing/);
    expect(greetingFor(18, { now: later, workEnd, smallLeft: true })).toBe('greetEveningTiny');
    // the end not known: the clock decides, with 18:00 as the end (S5.11)
    expect(greetingFor(18)).toBe('greetEvening');
    expect(greetingFor(14, { now, workEnd })).toBe('greetAfternoon');
  });

  it('does not end the working day at 17:00 when the end is not known, nor say "keep it light" in a crunch (S5.11)', () => {
    const at1740 = new Date(2026, 11, 5, 17, 40).getTime();
    expect(greetingFor(17)).toBe('greetWorkEvening');
    expect(greetingFor(17, { now: at1740, workEnd: null })).toBe('greetWorkEvening');
    expect(greetingFor(17, { now: at1740, workEnd: null, smallLeft: true })).toBe('greetWorkEvening');
    // a later working day still counts (Work until 11:59 PM)
    const late = new Date(2026, 11, 5, 23, 59).getTime();
    expect(greetingFor(19, { now: new Date(2026, 11, 5, 19, 0).getTime(), workEnd: late })).toBe('greetWorkEvening');
    // after the end, with a quest due tonight still short: not the evening's "keep it light"
    const after = new Date(2026, 11, 5, 19, 0).getTime();
    const end = new Date(2026, 11, 5, 18, 0).getTime();
    expect(greetingFor(19, { now: after, workEnd: end, dueTonightShort: true })).toBe('greetWorkEvening');
    expect(greetingFor(19, { now: after, workEnd: end, dueTonightShort: true, smallLeft: true })).toBe('greetWorkEvening');
    expect(greetingFor(19, { now: after, workEnd: end, dueTonightShort: false })).toBe('greetEvening');
    for (const l of linesFor('greetWorkEvening', undefined)) expect(l).not.toMatch(/keep it light/);
  });
});

describe('time logged has its own lines (S4.13)', () => {
  it('says the time, and never says sealed', () => {
    expect(linesFor('timeLogged', 75)).toContain('1h 15m in. nice.');
    expect(linesFor('timeLogged', 30)).toContain('30m logged. the rings are filling.');
    expect(linesFor('timeLogged', undefined)).toContain('time logged. nice.');
    for (const n of [undefined, 1, 45, 600]) for (const l of linesFor('timeLogged', n)) expect(l).not.toMatch(/seal|stamp|\{/);
    expect(MASCOT_EVENTS.timeLogged.priority).toBe(MASCOT_EVENTS.questDone.priority);
  });
});

describe('the closed line', () => {
  it('says "all three rings" only when all three rings asked something', () => {
    for (let seed = 0; seed < 4; seed++) {
      expect(PANEL_LINES.closed).toContain(panelLine('closed', seed, { asked: 3 }));
      expect(PANEL_LINES.closed).toContain(panelLine('closed', seed));
      for (const asked of [1, 2]) {
        const line = panelLine('closed', seed, { asked });
        expect(CLOSED_FEW).toContain(line);
        expect(line).not.toMatch(/three/);
      }
    }
  });
});
