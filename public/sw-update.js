/**
 * Part of the service worker (pulled in by `importScripts`, see vite.config.ts).
 *
 * A new version that has been fetched waits until a page tells it to take over: the page shows the
 * "new version" bar and sends the word on a tap (src/pwa.ts). Pages saved from builds before
 * 2026-12-12 have no bar and never send it, so a new version waited until every tab was closed, and
 * a reload kept showing the old build (what the founder met). This closes that hole: while it is
 * being fetched, the new version asks every open page whether it has the bar. If none answers, it
 * takes over by itself, and those older pages reload themselves into it.
 */
const ASK = 'KLA_HAS_UPDATE_BAR';
const ANSWER_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // The first copy on a device: nothing to take over from.
      if (!self.registration.active) return;
      const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const answers = await Promise.all(
        pages.map(
          (page) =>
            new Promise((done) => {
              const line = new MessageChannel();
              const giveUp = setTimeout(() => done(false), ANSWER_MS);
              line.port1.onmessage = () => {
                clearTimeout(giveUp);
                done(true);
              };
              page.postMessage({ type: ASK }, [line.port2]);
            }),
        ),
      );
      if (!answers.some(Boolean)) await self.skipWaiting();
    })(),
  );
});
