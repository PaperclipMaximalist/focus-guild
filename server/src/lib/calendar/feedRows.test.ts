import { describe, expect, it } from 'vitest';
import { feedBlocksFromRows, plainReason, type FeedRow } from './feedRows.js';
import { buildIcsFeed } from './publish.js';

const json = JSON.stringify({ term: 'energy', sign: '+', total: 0.9, why: 'This finishes it · easy start' });
const t = (h: number) => new Date(Date.UTC(2026, 11, 3, h));
const row = (over: Partial<FeedRow>): FeedRow => ({
  id: 'r1', startTime: t(9), endTime: t(10), blockType: 'WORK', note: json, reason: json, quest: { title: 'Write essay draft', status: 'ACTIVE' }, ...over,
});

describe('plainReason', () => {
  it('takes the why out of the planner JSON', () => expect(plainReason(json)).toBe('This finishes it · easy start'));
  it('keeps plain text and drops broken or empty JSON', () => {
    expect(plainReason('Calendar: Chem')).toBe('Calendar: Chem');
    expect(plainReason('{"term":')).toBeNull();
    expect(plainReason('{"term":"energy"}')).toBeNull();
    expect(plainReason(null)).toBeNull();
  });
});

describe('feedBlocksFromRows', () => {
  it('publishes the quest title and the readable reason, never the JSON', () => {
    const [b] = feedBlocksFromRows([row({})]);
    expect(b).toMatchObject({ title: 'Write essay draft', reason: 'This finishes it · easy start', type: 'work' });
    const ics = buildIcsFeed([b!], { calendarName: 'x', now: t(0) });
    expect(ics).not.toContain('"term"');
    expect(ics).toContain('DESCRIPTION:This finishes it · easy start. Planned by Focus Guild.');
  });
  it('leaves out work whose quest is gone or complete', () => {
    const out = feedBlocksFromRows([row({ id: 'gone', quest: null }), row({ id: 'done', quest: { title: 'x', status: 'COMPLETE' } }), row({ id: 'ok' })]);
    expect(out.map((b) => b.id)).toEqual(['ok']);
  });
  it('keeps calendar and routine blocks under their label', () => {
    const [b] = feedBlocksFromRows([row({ blockType: 'FIXED', quest: null, note: 'Calendar: Chem HL', reason: 'Calendar: Chem HL' })]);
    expect(b).toMatchObject({ type: 'fixed', title: 'Calendar: Chem HL' });
  });
});
