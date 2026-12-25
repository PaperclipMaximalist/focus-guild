/** When the note for next time is asked for, and what uses one up. */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
});
vi.stubGlobal('window', new EventTarget());

const leaveNote = vi.fn((_id: string, text: string) => Promise.resolve(text ? { text, at: '2026-12-24T10:00:00Z' } : null));
vi.mock('../lib/api', () => ({ api: { coach: { leaveNote: (id: string, text: string) => leaveNote(id, text), note: () => Promise.resolve(null) } } }));
vi.mock('../native/notify', () => ({ scheduleTimerEnd: () => Promise.resolve(), cancelTimerEnd: () => Promise.resolve() }));

const { useCoachStore } = await import('./useCoachStore');
const { FOCUS_LOGGED_EVENT, useTimerStore } = await import('./useTimerStore');

const s = () => useCoachStore.getState();
const essay = { id: 'q', title: 'Essay' };

beforeEach(() => {
  mem.clear();
  useCoachStore.setState({ noting: null, notes: {} });
});

describe('the note for next time', () => {
  it('is not asked for after a few minutes', () => {
    expect(s().askNote(essay, 4)).toBe(false);
    expect(s().noting).toBeNull();
    expect(s().askNote(essay, 5)).toBe(true);
    expect(s().noting).toEqual({ ...essay, saved: 5 });
  });

  it('stops being asked for after three skips in a row, and can still be opened by hand', () => {
    for (let i = 0; i < 3; i += 1) {
      expect(s().askNote(essay, 20)).toBe(true);
      s().skipNote();
    }
    expect(s().askNote(essay, 20)).toBe(false);
    s().openNote(essay);
    expect(s().noting?.saved).toBe(0);
  });

  it('starts counting again once one is left, and closing one opened by hand is no skip', async () => {
    s().askNote(essay, 20);
    s().skipNote();
    s().openNote(essay);
    s().skipNote();
    expect(mem.get('fg:note-skips')).toBe('1');
    s().askNote(essay, 20);
    await s().saveNote('Second paragraph');
    expect(mem.get('fg:note-skips')).toBe('0');
    expect(s().notes.q?.text).toBe('Second paragraph');
    expect(s().noting).toBeNull();
  });

  it('is used up when time is logged on its quest', async () => {
    s().openNote(essay);
    await s().saveNote('Second paragraph');
    useTimerStore.getState().start({ questId: 'other', questTitle: 'Other', durationMin: 25 });
    window.dispatchEvent(new Event(FOCUS_LOGGED_EVENT));
    expect(s().notes.q).not.toBeNull();
    useTimerStore.getState().start({ questId: 'q', questTitle: 'Essay', durationMin: 10, deal: { line: 'Only ten minutes.', partial: true } });
    expect(useTimerStore.getState().active?.deal?.partial).toBe(true);
    window.dispatchEvent(new Event(FOCUS_LOGGED_EVENT));
    expect(s().notes.q).toBeNull();
  });
});
