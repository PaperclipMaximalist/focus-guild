import { describe, expect, it } from 'vitest';
import { clock, clockText, completeText, discardLabel, pausesText, sittingButton, stopLabel } from './focusTimerText';

describe('the timer clock', () => {
  it('reads mm:ss with no space, rounding up to the next second', () => {
    expect(clockText(4 * 60_000 + 52_000)).toBe('04:52');
    expect(clockText(4 * 60_000 + 51_100)).toBe('04:52');
    expect(clock(65_000)).toEqual({ mm: '01', ss: '05' });
  });
  it('reads 00:00 at or past the end', () => {
    expect(clockText(0)).toBe('00:00');
    expect(clockText(-5_000)).toBe('00:00');
  });
});

describe('the buttons say what they do to the time', () => {
  it('Discard names the minutes it throws away', () => {
    expect(discardLabel(25, false)).toBe('Discard 25 min');
    expect(discardLabel(25, true)).toBe('Tap again to discard 25 min');
    expect(discardLabel(0, false)).toBe('Discard');
  });
  it('Stop for now says the minutes are saved', () => {
    expect(stopLabel(31)).toBe('Stop for now, save 31 min');
    expect(stopLabel(0)).toBe('Stop for now');
    expect(sittingButton(25)).toBe('Save 25 min and stop');
    expect(sittingButton(0)).toBe('Stop for now');
  });
  it('a step says its quest goes on', () => {
    expect(completeText({ isStep: false })).toEqual({ button: 'Complete', note: null });
    expect(completeText({ isStep: true, parentTitle: 'Lab report' })).toEqual({
      button: 'Complete step',
      note: 'A step of Lab report. The quest goes on after it.',
    });
    expect(completeText({ isStep: true }).note).toBe('A step. Its quest goes on after it.');
  });
  it('counts interruptions', () => {
    expect(pausesText(0)).toBeNull();
    expect(pausesText(undefined)).toBeNull();
    expect(pausesText(1)).toBe('Paused once');
    expect(pausesText(2)).toBe('Paused 2 times');
  });
});
