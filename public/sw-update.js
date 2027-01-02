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

/**
 * Voice clips out of packs.
 *
 * The install copy holds the recorded voice as a few pack files, not one file per spoken line
 * (scripts/pack-voice.mjs), so a first visit asks the server for tens of files and not thousands.
 * The game still asks for `audio/voice/<voice>/<clip>.ogg`; this cuts those bytes out of the saved
 * pack. Anything that goes wrong (pack not saved yet, a clip the index does not know) sends the
 * request to the server as before, where the single clips still are.
 *
 * Later clips. The first download has a size limit, so a voice's newer clips are in packs of their
 * own, `audio/voice/<voice>-later.packs/`, outside the install (scripts/pack-voice.mjs,
 * content/voice-later.json). The page asks for them once the game is saved (`KLA_SAVE_VOICE` with
 * `<voice>-later`, src/core/voiceDownload.ts fetchLaterClips); they go into their own cache like a
 * second voice does (saveVoice below) and a clip is then cut out of them the same way. Until they
 * have arrived, a later clip is asked from the server, but only waited for CLIP_WAIT_MS: after that
 * the request fails, and the game speaks the line with the device's voice (src/core/lines.ts
 * ClipVoice), so play never waits on the network.
 */
const CLIP_URL = /\/audio\/voice\/([a-z0-9_-]+)\/([0-9a-f]{8})\.ogg$/;
/** scripts/voice-sets.mjs LATER_SUFFIX. */
const LATER = '-later';
const CLIP_WAIT_MS = 1500;
const packIndexes = new Map();

const saved = (path) => caches.match(new URL(path, self.registration.scope).href, { ignoreSearch: true });

async function packIndex(voice) {
  if (packIndexes.has(voice)) return packIndexes.get(voice);
  const res = await saved(`audio/voice/${voice}.packs/index.json`);
  if (!res) return null;
  const index = await res.json();
  packIndexes.set(voice, index);
  return index;
}

/** `bytes=a-b`, `bytes=a-` or `bytes=-n` against a clip of `size` bytes: [first, last], or null. */
function byteRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!m || (m[1] === '' && m[2] === '')) return null;
  let first = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1]);
  let last = m[1] === '' || m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (first > last || first >= size) return null;
  return [first, last];
}

/** `voice` is the name the packs are under: a voice set, or `<voice>-later` for its later clips. */
async function clipFromPack(request, voice, clip) {
  const index = await packIndex(voice);
  const where = index?.clips?.[clip];
  if (!where) return null;
  const [pack, offset, size] = where;
  const res = await saved(`audio/voice/${voice}.packs/${index.packs[pack]}`);
  if (!res) {
    // The index is from a version whose packs are gone: read it again next time.
    packIndexes.delete(voice);
    return null;
  }
  const blob = await res.blob();
  const headers = { 'Content-Type': 'audio/ogg', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
  const asked = request.headers.get('range');
  const range = byteRange(asked, size);
  if (asked && !range) {
    return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } });
  }
  const [first, last] = range ?? [0, size - 1];
  const body = blob.slice(offset + first, offset + last + 1, 'audio/ogg');
  return new Response(body, {
    status: range ? 206 : 200,
    headers: {
      ...headers,
      'Content-Length': String(last - first + 1),
      ...(range ? { 'Content-Range': `bytes ${first}-${last}/${size}` } : {}),
    },
  });
}

/**
 * The arrival clip (assets/lantern/arrival/*.mp4).
 *
 * iOS asks for `<video>` bytes with `Range:` and will not play a plain 200 from the service worker,
 * so the precached copy is served in ranges here, the same way as the voice clips. Not saved yet:
 * the request goes to the server as usual.
 */
const ARRIVAL_URL = /\/assets\/lantern\/arrival\/[a-z0-9_-]+\.mp4$/;

async function ranged(request, path) {
  const res = await saved(path);
  if (!res) return null;
  const blob = await res.blob();
  const size = blob.size;
  const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes' };
  const asked = request.headers.get('range');
  const range = byteRange(asked, size);
  if (asked && !range) {
    return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } });
  }
  const [first, last] = range ?? [0, size - 1];
  return new Response(blob.slice(first, last + 1, 'video/mp4'), {
    status: range ? 206 : 200,
    headers: {
      ...headers,
      'Content-Length': String(last - first + 1),
      ...(range ? { 'Content-Range': `bytes ${first}-${last}/${size}` } : {}),
    },
  });
}

/**
 * Background packs (src/core/packs.ts, .pHive/epics/open-world/docs/packs-design.md): the map tiles outside the first download.
 *
 * They are not in the install. The page asks for them one at a time, by content: `<file>.webp?h=<start of its
 * sha256>`. The bytes are checked against that hash before they are kept, so a file that was cut short, or one
 * the server already has in a newer version, is never on the tablet. Two requests for one file (two tabs) share
 * one fetch. The page names what it has a use for, and the rest is deleted; nothing here decides by itself.
 *
 * A picture asked for by its hash is answered from here only: gone from the tablet means a 404, never the
 * server, so "Keep the download small" (src/core/packs.ts) holds.
 */
const PACKS_CACHE = `${CACHE_PREFIX}packs`;
const PACK_ROOT = 'assets/lantern/';
const PACK_ADDRESS = /^[a-z0-9][a-z0-9_/-]*\.webp\?h=([0-9a-f]{16})$/;
/** The fetches under way, by address. */
const packFetches = new Map();
/** Counts the times the packs were dropped: a file on its way then is not kept. */
let packsDropped = 0;

const packUrl = (address) => new URL(PACK_ROOT + address, self.registration.scope).href;

async function packsHere() {
  if (!(await caches.has(PACKS_CACHE))) return [];
  const root = packUrl('');
  return (await (await caches.open(PACKS_CACHE)).keys()).map((request) => request.url.slice(root.length));
}

/** Fetches one file and keeps it if it is the right one. `why` it failed: 'offline', 'wrong' (another version, cut short) or 'room'. */
async function fetchPackFile(address) {
  const url = packUrl(address);
  if (await caches.match(url)) return { ok: true };
  const dropped = packsDropped;
  let body;
  try {
    // no-store: a second copy in the browser's own cache would only take room.
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return { ok: false, why: 'wrong' };
    body = await res.arrayBuffer();
  } catch {
    return { ok: false, why: 'offline' };
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', body));
  const hash = Array.from(digest.subarray(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
  if (hash !== PACK_ADDRESS.exec(address)[1]) return { ok: false, why: 'wrong' };
  if (dropped !== packsDropped) return { ok: false, why: 'room' };
  try {
    await (await caches.open(PACKS_CACHE)).put(url, new Response(body, { headers: { 'Content-Type': 'image/webp', 'Content-Length': String(body.byteLength) } }));
    return { ok: true };
  } catch {
    return { ok: false, why: 'room' };
  }
}

function getPackFile(address) {
  if (!packFetches.has(address)) packFetches.set(address, fetchPackFile(address).finally(() => packFetches.delete(address)));
  return packFetches.get(address);
}

/** The page's questions (PACK_MESSAGE in src/core/packs.ts), each with its answer. */
const PACK_ANSWERS = {
  KLA_PACK_HAVE: async () => ({ have: await packsHere() }),
  KLA_PACK_GET: async ({ address }) => (PACK_ADDRESS.test(String(address)) ? getPackFile(address) : { ok: false, why: 'wrong' }),
  KLA_PACK_TIDY: async ({ keep }) => {
    if (!Array.isArray(keep)) return { ok: false };
    const cache = await caches.open(PACKS_CACHE);
    for (const address of await packsHere()) if (!keep.includes(address)) await cache.delete(packUrl(address));
    return { ok: true };
  },
  // An update that found no room (src/pwa.ts).
  KLA_PACK_DROP: async () => {
    packsDropped++;
    await caches.delete(PACKS_CACHE);
    return { ok: true };
  },
};

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  const scope = new URL(self.registration.scope).pathname;
  if (url.pathname.startsWith(scope + PACK_ROOT) && PACK_ADDRESS.test(url.pathname.slice((scope + PACK_ROOT).length) + url.search)) {
    event.respondWith(
      caches
        .match(url.href)
        .catch(() => undefined)
        .then((res) => res ?? new Response(null, { status: 404 })),
    );
    return;
  }
  if (ARRIVAL_URL.test(url.pathname) && url.pathname.startsWith(scope)) {
    event.respondWith(
      ranged(event.request, url.pathname.slice(scope.length))
        .catch(() => null)
        .then((res) => res ?? fetch(event.request)),
    );
    return;
  }
  const m = CLIP_URL.exec(url.pathname);
  if (!m) return;
  event.respondWith(
    clipFromPack(event.request, m[1], m[2])
      .then((res) => res ?? clipFromPack(event.request, m[1] + LATER, m[2]))
      .catch(() => null)
      .then((res) => res ?? clipFromServer(event.request, m[1])),
  );
});

/**
 * A clip that is not on the device. For a voice in the install that is a later clip whose pack has
 * not arrived: the server is given CLIP_WAIT_MS to start answering. Any other voice (one that is
 * only on the server, auditioned on a preview) is asked as before, with no limit.
 */
async function clipFromServer(request, voice) {
  const installed = await packIndex(voice).catch(() => null);
  if (!installed || typeof AbortController === 'undefined') return fetch(request);
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), CLIP_WAIT_MS);
  try {
    return await fetch(request, { signal: stop.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Saving a second voice for offline (src/core/voiceDownload.ts; switched off unless the founder
 * turns it on). A grown-up, behind the gate, asks for a confirmed voice that is not in the install:
 * the page posts `KLA_SAVE_VOICE` with a port, and this downloads that voice's packs from this same
 * site into its own cache (`kla-v2-voice-<name>`, kept across updates like the precache) and says
 * how far it got. The index goes in last, so a half-finished save is never read: `clipFromPack`
 * above finds the packs with `caches.match`, and the voice then plays offline.
 *
 * The default voice's later clips are saved the same way, without a grown-up's tap (they are part
 * of the voice every child hears): the page asks at each launch, a pack already saved is not
 * fetched again, and packs an update no longer names are dropped.
 */
const VOICE_NAME = /^[a-z0-9_-]{1,32}$/;

async function saveVoice(voice, tell) {
  const base = new URL(`audio/voice/${voice}.packs/`, self.registration.scope);
  const indexUrl = new URL('index.json', base).href;
  const res = await fetch(indexUrl, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`index ${res.status}`);
  const index = await res.clone().json();
  const packs = Array.isArray(index.packs) ? index.packs : [];
  const cache = await caches.open(`${CACHE_PREFIX}voice-${voice}`);
  let done = 0;
  tell({ type: 'progress', done, total: packs.length });
  for (const name of packs) {
    const url = new URL(name, base).href;
    if (!(await cache.match(url))) {
      const pack = await fetch(url);
      if (!pack.ok) throw new Error(`${name} ${pack.status}`);
      await cache.put(url, pack);
    }
    done++;
    tell({ type: 'progress', done, total: packs.length });
  }
  await cache.put(indexUrl, res);
  // Packs of an earlier version (a pack's name changes with its clips) are not in the index any more.
  const keep = new Set([indexUrl, ...packs.map((name) => new URL(name, base).href)]);
  for (const old of await cache.keys()) {
    const at = typeof old === 'string' ? old : old.url;
    if (!keep.has(at)) await cache.delete(old);
  }
  packIndexes.delete(voice);
}

self.addEventListener('message', (event) => {
  const data = event.data;
  const packAnswer = data && String(data.type).startsWith('KLA_PACK_') && PACK_ANSWERS[data.type];
  if (packAnswer) {
    const answer = packAnswer(data).catch(() => ({ ok: false }));
    event.waitUntil(answer.then((said) => event.ports[0]?.postMessage(said)));
    return;
  }
  if (!data || data.type !== 'KLA_SAVE_VOICE' || !VOICE_NAME.test(String(data.voice))) return;
  const port = event.ports && event.ports[0];
  const tell = (m) => {
    try {
      if (port) port.postMessage(m);
    } catch {
      // The page went away; the save carries on.
    }
  };
  event.waitUntil(
    saveVoice(String(data.voice), tell).then(
      () => tell({ type: 'done', ok: true }),
      (err) => tell({ type: 'done', ok: false, error: String(err && err.message ? err.message : err) }),
    ),
  );
});
