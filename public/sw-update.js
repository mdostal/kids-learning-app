/**
 * Part of the service worker (pulled in by `importScripts`, see vite.config.ts).
 *
 * A new version that has been fetched waits until a page tells it to take over: the page shows the
 * "new version" bar and sends the word on a tap (src/pwa.ts). Pages saved from builds before
 * 2026-12-12 have no bar and never send it, so a new version waited until every tab was closed, and
 * a reload kept showing the old build (what the founder met). This closes that hole: while it is
 * being fetched, the new version asks every open page whether it has the bar. If none answers, it
 * takes over by itself, and those older pages reload themselves into it.
 *
 * On activation, this script also purges any pre-`kla-v2-` Cache Storage buckets (whose precache
 * entries had `revision: null` on `assets/lantern/**`) and claims open clients.
 */
const ASK = 'KLA_HAS_UPDATE_BAR';
const PROBE_EVERY_MS = 500;
const PROBE_TRIES = 7; // 3.5 s total so a reloading page has time to attach its listener.
const CACHE_PREFIX = 'kla-v2-';

function askPage(page, timeoutMs) {
  return new Promise((done) => {
    const line = new MessageChannel();
    const giveUp = setTimeout(() => done(false), timeoutMs);
    line.port1.onmessage = () => {
      clearTimeout(giveUp);
      done(true);
    };
    try {
      page.postMessage({ type: ASK }, [line.port2]);
    } catch {
      clearTimeout(giveUp);
      done(false);
    }
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // The first copy on a device: nothing to take over from.
      if (!self.registration.active) return;
      let sawPages = false;
      for (let i = 0; i < PROBE_TRIES; i++) {
        const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        if (pages.length > 0) {
          sawPages = true;
          const answers = await Promise.all(pages.map((page) => askPage(page, PROBE_EVERY_MS)));
          if (answers.some(Boolean)) return;
        } else {
          await new Promise((r) => setTimeout(r, PROBE_EVERY_MS));
        }
      }
      if (sawPages) await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => !name.startsWith(CACHE_PREFIX))
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});
