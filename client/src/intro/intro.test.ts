import { describe, expect, it } from 'vitest';

import { MAX_QUEST_LENGTH, SAMPLE_QUEST, cleanQuest } from './quest';
import { wantsIntro } from './seen';
import { CUE, DURATION, LINES, lineAt, stillAt } from './timeline';

describe('the visitor’s quest', () => {
  it('uses the sample when nothing was typed', () => {
    for (const raw of [undefined, null, '', '   ', '\n\t']) expect(cleanQuest(raw)).toBe(SAMPLE_QUEST);
  });
  it('is one tidy line of a sensible length', () => {
    expect(cleanQuest('  email \n  Ms. K\u0007 ')).toBe('email Ms. K');
    const long = cleanQuest('x'.repeat(200));
    expect(Array.from(long)).toHaveLength(MAX_QUEST_LENGTH);
    expect(long.endsWith('…')).toBe(true);
  });
  it('never cuts an emoji in half', () => {
    expect(cleanQuest('🧪'.repeat(80))).toBe(`${'🧪'.repeat(MAX_QUEST_LENGTH - 1)}…`);
  });
});

describe('the timeline', () => {
  it('keeps every cue and line in order and inside the film', () => {
    const cues = Object.values(CUE);
    expect([...cues].sort((a, b) => a - b)).toEqual(cues);
    LINES.forEach((l, i) => {
      expect(l.at).toBeGreaterThanOrEqual(i ? LINES[i - 1]!.at : 0);
      expect(l.at + l.dur).toBeLessThan(DURATION);
    });
  });
  it('leaves every line up long enough to read, at 20 characters a second or slower', () => {
    LINES.forEach((l, i) => {
      // In the pile-up the thoughts talk over each other, but each bubble stays until the door opens.
      const until = /^[bc]\d$/.test(l.id) && l.at < CUE.door ? CUE.door : Math.min(l.at + l.dur + 0.7, LINES[i + 1]?.at ?? DURATION);
      expect(l.text.length / (until - l.at), l.id).toBeLessThanOrEqual(20);
    });
  });
  it('knows whose words are on screen', () => {
    expect(lineAt(0)).toBeNull();
    expect(lineAt(LINES[0]!.at + 0.1)?.id).toBe('a1');
    expect(lineAt(CUE.crack + 0.9)).toBeNull();
  });
  it('has a still picture for every line, and none in the middle of a flash', () => {
    for (const l of LINES) expect(stillAt(l.at)).toBeCloseTo(l.at + l.dur);
    for (let t = 0; t < DURATION; t += 0.1) {
      const s = stillAt(t);
      expect(s >= CUE.tear && s < CUE.vista + 1).toBe(false);
      expect(s >= CUE.room - 0.3 && s < CUE.room + 0.5).toBe(false);
    }
  });
});

describe('when the intro opens by itself', () => {
  const home = { pathname: '/', search: '', hash: '' };
  it('opens once, at the front door', () => {
    expect(wantsIntro(home, false)).toBe(true);
    expect(wantsIntro(home, true)).toBe(false);
    expect(wantsIntro({ ...home, pathname: '/quests' }, false)).toBe(false);
  });
  it('stays out of the way of a sign-in and of the installed app', () => {
    expect(wantsIntro({ ...home, hash: '#/factor-one' }, false)).toBe(false);
    expect(wantsIntro(home, false, true)).toBe(false);
  });
  it('opens again for a link that asks', () => {
    expect(wantsIntro({ ...home, search: '?intro' }, true)).toBe(true);
  });
});
