import { describe, expect, it, vi } from 'vitest';

vi.mock('../../db/client.js', () => ({ db: {} }));
const { friendlyStatus } = await import('./sync.js');

describe('friendlyStatus', () => {
  it('says what to do about a Google address that was refused, without a status code', () => {
    const m = friendlyStatus(404, 'https://calendar.google.com/calendar/ical/x/private-1/basic.ics');
    expect(m).toBe('Google did not recognise this address. It may have been reset: copy the secret address in iCal format again.');
    expect(friendlyStatus(403, 'https://calendar.google.com/a.ics')).toBe(m);
  });
  it('is plain for other hosts and for server trouble', () => {
    expect(friendlyStatus(404, 'https://example.org/a.ics')).toMatch(/did not accept this address/);
    expect(friendlyStatus(500, 'https://example.org/a.ics')).toMatch(/Try again/);
    for (const s of [401, 404, 429, 500, 503]) expect(friendlyStatus(s, 'https://example.org/a.ics')).not.toMatch(/\d{3}/);
  });
});
