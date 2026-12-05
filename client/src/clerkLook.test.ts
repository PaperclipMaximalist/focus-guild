import { describe, expect, it } from 'vitest';
import { clerkColours, FALLBACK_ON_PRIMARY, FALLBACK_PRIMARY } from './clerkLook';

describe('clerkColours: Clerk follows the look (round 3 director note)', () => {
  it('takes the current line’s accent and its text colour', () => {
    const ring: Record<string, string> = { '--color-primary': ' #FF6FB1', '--color-on-primary': '#2A0A1A ' };
    expect(clerkColours((n) => ring[n] ?? '')).toEqual({ colorPrimary: '#FF6FB1', colorTextOnPrimaryBackground: '#2A0A1A' });
  });

  it('falls back to the Night Line when a variable cannot be read', () => {
    expect(clerkColours(() => '')).toEqual({ colorPrimary: FALLBACK_PRIMARY, colorTextOnPrimaryBackground: FALLBACK_ON_PRIMARY });
  });
});
