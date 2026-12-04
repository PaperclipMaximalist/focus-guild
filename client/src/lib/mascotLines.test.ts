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
});
