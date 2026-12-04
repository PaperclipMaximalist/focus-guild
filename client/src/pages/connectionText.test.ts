import { describe, expect, it } from 'vitest';
import { calendarProblem, canStoreKeys, planUpdatedText, plainMessage } from './connectionText';

describe('plainMessage', () => {
  it('drops a code prefix and an Error label', () => {
    expect(plainMessage('Error: AI_NOT_CONFIGURED: No AI is connected.')).toBe('No AI is connected.');
    expect(plainMessage(null)).toBe('');
  });
});

describe('calendarProblem', () => {
  it('turns a 404 or 403 into what to do', () => {
    for (const code of ['404', '403']) {
      const said = calendarProblem(`The calendar server answered ${code}.`);
      expect(said).not.toMatch(/\d{3}/);
      expect(said).toMatch(/Copy the secret link again/);
    }
  });
  it('keeps other plain sentences and fills an empty one', () => {
    expect(calendarProblem('The calendar took too long to respond.')).toBe('The calendar took too long to respond.');
    expect(calendarProblem('')).toMatch(/could not be read/);
    expect(calendarProblem('The calendar server answered 503.')).toMatch(/own server had a problem/);
  });
});

describe('planUpdatedText', () => {
  it('counts busy times', () => {
    expect(planUpdatedText(0)).toBe('Plan updated around 0 busy times');
    expect(planUpdatedText(1)).toBe('Plan updated around 1 busy time');
    expect(planUpdatedText(12)).toBe('Plan updated around 12 busy times');
  });
});

describe('canStoreKeys', () => {
  it('says no only when the server says no', () => {
    expect(canStoreKeys({ canStore: false })).toBe(false);
    expect(canStoreKeys({ canStore: true })).toBe(true);
    expect(canStoreKeys({})).toBe(true);
  });
});
