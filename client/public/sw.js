/**
 * Focus Guild service worker.
 *
 * Deliberately hand-written and small: no build plugin, no precache manifest
 * to keep in sync with Vite's hashed filenames.
 *
 * Strategy:
 *   - navigations: network first, falling back to the cached shell, so a dead
 *     connection opens the app instead of the browser's error page
 *   - hashed build assets: cache first (the hash changes when they do), and
 *     only a real script, style sheet, font or picture is kept: after a deploy a missing
 *     old file must never be stored as the page (or as an error page)
 *   - everything else, including every API call: straight to the network,
 *     because stale quests and schedules would be worse than none
 */

// v2: v1 could have stored the page under a missing script's address.
const VERSION = 'fg-v2';
const SHELL = `${VERSION}-shell`;
const ASSETS = `${VERSION}-assets`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(['/', '/icon-192.png']))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // API and fonts: untouched

  if (request.mode === 'navigate') {
    // The standalone pages (privacy, terms, support) are not the app. They go
    // straight to the network and are never stored as the shell, or the
    // offline app would open on the privacy policy.
    if (url.pathname.endsWith('.html')) return;
    event.respondWith(
      fetch(request)
        .then((res) => {
          // Only a good page becomes the offline shell, never an error page.
          if (res.ok && isType(res, 'text/html')) {
            const copy = res.clone();
            caches.open(SHELL).then((c) => c.put('/', copy));
          }
          return res;
        })
        .catch(async () => (await caches.match('/')) ?? Response.error()),
    );
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          (hit && isAsset(hit) ? hit : null) ??
          fetch(request).then((res) => {
            if (res.ok && isAsset(res)) {
              const copy = res.clone();
              caches.open(ASSETS).then((c) => c.put(request, copy));
            }
            return res;
          }),
      ),
    );
  }
});

function isType(res, type) {
  return (res.headers.get('content-type') || '').toLowerCase().includes(type);
}

/** A script, style sheet, font or picture: what /assets/ is for. Never the page sent in place of a missing file. */
function isAsset(res) {
  return ['javascript', 'text/css', 'font/', 'image/', 'application/wasm'].some((t) => isType(res, t));
}
