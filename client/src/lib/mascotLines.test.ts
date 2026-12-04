import { describe, expect, it } from 'vitest';
import { MASCOT_EVENTS, PANEL_LINES, linesFor, panelLine, type MascotEvent, type PanelState } from './mascotLines';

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

  it('says when the plan starts on an early line, or "in the morning"', () => {
    expect(panelLine('early', 0, '9')).toBe('still up? today’s plan starts at 9.');
    expect(panelLine('early', 0, null)).toBe('still up? today’s plan starts in the morning.');
  });

  it('never says it can wait when something is due (nightDue)', () => {
    for (const l of PANEL_LINES.nightDue) expect(l).not.toMatch(/wait/);
    expect(PANEL_LINES.dayoff).toEqual(['day off. i’m charging. you should too.']);
    expect(PANEL_LINES.nothingPlanned).toEqual(['nothing planned today. add one, or enjoy it.']);
    expect(PANEL_LINES.questsDone).toEqual(['every quest delivered. routines left.']);
  });
});
