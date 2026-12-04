/**
 * After a deploy, a tab opened on the old version asks for page code
 * (`/assets/Page-<oldhash>.js`) that is no longer there: the server answers
 * 404 (client/vercel.json keeps missing assets from being answered with the
 * page). Vite reports that as `vite:preloadError`; the cure is to reload onto
 * the new version. At most once a minute, so a broken build can never loop:
 * after that the error reaches components/ErrorBoundary.tsx, which offers
 * Reload.
 */

const KEY = 'fg:chunk-reload-at';
/** No second automatic reload within this long of the first. */
export const CHUNK_RELOAD_GUARD_MS = 60 * 1000;

/** The import of a page's code failed: a new version is out (or the connection dropped). */
export function isChunkLoadError(err: unknown): boolean {
  const text = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  return /dynamically imported module|importing a module script failed|error loading dynamically|ChunkLoadError|Unable to preload CSS/i.test(
    text,
  );
}

/** True (and remembered) when an automatic reload may happen now. */
export function claimChunkReload(now: number = Date.now(), storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeSession()): boolean {
  if (!storage) return false;
  const raw = storage.getItem(KEY);
  const last = raw == null ? NaN : Number(raw);
  if (Number.isFinite(last) && now - last < CHUNK_RELOAD_GUARD_MS) return false;
  try {
    storage.setItem(KEY, String(now));
  } catch {
    return false;
  }
  return true;
}

function safeSession(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** main.tsx calls this once: a stale page's code reloads the tab onto the new version. */
export function reloadOnStaleChunks(): void {
  window.addEventListener('vite:preloadError', (event) => {
    if (!claimChunkReload()) return; // let it reach the error boundary
    event.preventDefault();
    window.location.reload();
  });
}
