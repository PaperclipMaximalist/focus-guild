/** After a deploy, a stale page's code reloads the tab once, never in a loop (PR5). */

import { describe, expect, it } from 'vitest';
import { CHUNK_RELOAD_GUARD_MS, claimChunkReload, isChunkLoadError } from './chunkReload';

const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('chunk reload', () => {
  it('knows a failed page import in each browser’s words', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/QuestImport-CF07qupX.js'))).toBe(true);
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new TypeError('error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false);
  });

  it('reloads once, then not again within the guard', () => {
    const s = store();
    expect(claimChunkReload(1000, s)).toBe(true);
    expect(claimChunkReload(2000, s)).toBe(false);
    expect(claimChunkReload(1000 + CHUNK_RELOAD_GUARD_MS, s)).toBe(true);
  });

  it('never reloads without somewhere to remember it', () => {
    expect(claimChunkReload(1000, null)).toBe(false);
  });
});
