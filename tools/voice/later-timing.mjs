#!/usr/bin/env node
/**
 * How long a fresh web install takes to have the later voice download, on a slow connection.
 *
 *   node tools/voice/later-timing.mjs [--dist dist] [--mbit 10] [--band c] [--port 4393] [--runs 1] [--out <file.json>]
 *
 * The first download has a size limit, so some voice lines come with a later download
 * (content/voice-later.json). Until it lands, a child who meets one of those lines offline or on a
 * slow connection hears the device's voice. This tool measures how long that is.
 *
 * What it does: serves a built `dist` from this machine with every byte of every answer counted
 * against one shared limit (--mbit, megabits a second, for all connections together), opens the game
 * in a fresh headless browser with the child set to --band, and times, from the first paint:
 *   - when the first download is done (the service worker is in charge of the page),
 *   - when each later pack is saved, and so when the "home" packs (the lines of games on the home
 *     map, fetched first: scripts/pack-voice.mjs) are all there,
 *   - when the later download is complete (its index is saved last).
 * Text files are sent gzipped, as the real site sends them; pictures, sound and packs are not.
 *
 * It needs `npm run build` first. Nothing is written but --out. No window opens.
 */
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.pack': 'application/octet-stream',
};
const GZIP = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg']);
const CHUNK = 16 * 1024;
/** The later packs that hold the lines of games on the home map (scripts/pack-voice.mjs HOME_PACK). */
const HOME_PACK = 'home-';

/**
 * One limit for every connection together: `take(n)` resolves when `n` more bytes may be sent.
 * Callers are served in the order they ask, so the total never goes over `bytesPerSecond`.
 */
export function sharedLimit(bytesPerSecond, now = () => performance.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms))) {
  let free = 0;
  let sent = 0;
  return {
    get sent() {
      return sent;
    },
    async take(n) {
      const t = now();
      const start = Math.max(t, free);
      free = start + (n / bytesPerSecond) * 1000;
      sent += n;
      // Wait until this chunk's share of the line is over, so a lone chunk is not sent early.
      if (free > t) await sleep(free - t);
    },
  };
}

/** A static server for `dist` whose answers all share `limit`. Returns the node server. */
export function slowServer(dist, limit) {
  const zipped = new Map();
  return createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let file = normalize(join(dist, path));
      if (!file.startsWith(dist)) return void res.writeHead(403).end();
      if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
      if (!existsSync(file)) return void res.writeHead(404).end();
      const ext = extname(file);
      const head = { 'Content-Type': TYPES[ext] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' };
      if (GZIP.has(ext) && String(req.headers['accept-encoding'] ?? '').includes('gzip')) {
        if (!zipped.has(file)) zipped.set(file, gzipSync(readFileSync(file)));
        const body = zipped.get(file);
        res.writeHead(200, { ...head, 'Content-Encoding': 'gzip', 'Content-Length': body.length });
        for (let at = 0; at < body.length; at += CHUNK) {
          const part = body.subarray(at, at + CHUNK);
          await limit.take(part.length);
          if (!res.write(part)) await new Promise((r) => res.once('drain', r));
        }
        return void res.end();
      }
      const size = statSync(file).size;
      const m = String(req.headers.range ?? '').match(/^bytes=(\d+)-(\d*)$/);
      const first = m ? Number(m[1]) : 0;
      const last = m && m[2] !== '' ? Math.min(Number(m[2]), size - 1) : size - 1;
      if (m && first > last) return void res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
      res.writeHead(m ? 206 : 200, { ...head, 'Accept-Ranges': 'bytes', 'Content-Length': last - first + 1, ...(m ? { 'Content-Range': `bytes ${first}-${last}/${size}` } : {}) });
      if (last < first) return void res.end();
      for await (const part of createReadStream(file, { start: first, end: last, highWaterMark: CHUNK })) {
        await limit.take(part.length);
        if (res.destroyed) return;
        if (!res.write(part)) await new Promise((r) => res.once('drain', r));
      }
      res.end();
    } catch {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });
}

/** One fresh install, timed. Times are seconds after the first paint. */
async function oneRun({ dist, mbit, band, port }) {
  const limit = sharedLimit((mbit * 1_000_000) / 8);
  const server = slowServer(dist, limit);
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  // Asked for here, so a unit test can read this file without starting a browser library.
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ args: ['--disable-gpu', '--disable-3d-apis', '--mute-audio'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, serviceWorkers: 'allow' });
    const page = await ctx.newPage();
    await page.addInitScript((band) => {
      try {
        if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', band, done: [] }] }));
      } catch {
        // No storage: the game starts a child of its own (band A).
      }
    }, band);
    const base = `http://127.0.0.1:${port}/`;
    const laterIndex = JSON.parse(readFileSync(join(dist, 'audio/voice/leda-later.packs/index.json'), 'utf8'));
    await page.goto(base, { waitUntil: 'commit' });
    const state = () =>
      page.evaluate(async (base) => {
        const paint = performance.getEntriesByName('first-paint')[0]?.startTime ?? null;
        const cache = (await caches.has('kla-v2-voice-leda-later')) ? await caches.open('kla-v2-voice-leda-later') : null;
        const keys = cache ? (await cache.keys()).map((k) => k.url.slice(base.length)) : [];
        const game = document.getElementById('game');
        return {
          now: performance.now(),
          paint,
          scene: game?.dataset.scene ?? '',
          band: JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children?.[0]?.band ?? null,
          active: !!(await navigator.serviceWorker.getRegistration())?.active,
          later: keys,
        };
      }, base);
    const seen = { paint: null, scene: null, firstDownload: null, packs: {}, laterDone: null, band: null };
    const dir = 'audio/voice/leda-later.packs/';
    const started = Date.now();
    for (;;) {
      const s = await state().catch(() => null);
      if (s) {
        seen.paint ??= s.paint;
        seen.band ??= s.band;
        if (s.scene && seen.scene === null) seen.scene = s.now;
        if (s.active && seen.firstDownload === null) seen.firstDownload = s.now;
        for (const k of s.later) if (k.startsWith(dir) && !(k.slice(dir.length) in seen.packs)) seen.packs[k.slice(dir.length)] = s.now;
        // Complete: every pack the index names is saved, and the index too.
        if ('index.json' in seen.packs && laterIndex.packs.every((p) => p in seen.packs)) {
          seen.laterDone = Math.max(...Object.values(seen.packs));
          break;
        }
      }
      if (Date.now() - started > 15 * 60_000) throw new Error('the later download did not finish in 15 minutes');
      await new Promise((r) => setTimeout(r, 200));
    }
    const after = (t) => (t === null || seen.paint === null ? null : Math.round((t - seen.paint) / 100) / 10);
    const home = laterIndex.packs.filter((p) => p.startsWith(HOME_PACK));
    return {
      mbit,
      band: seen.band,
      firstPaintMs: Math.round(seen.paint ?? 0),
      firstScreenS: after(seen.scene),
      firstDownloadDoneS: after(seen.firstDownload),
      homePacks: home.length,
      // With no home packs in this build the home lines land with the whole later download.
      homeLinesDoneS: home.length ? after(Math.max(...home.map((p) => seen.packs[p]))) : after(seen.laterDone),
      laterDoneS: after(seen.laterDone),
      laterPacks: laterIndex.packs.length,
      laterClips: Object.keys(laterIndex.clips).length,
      laterBytes: Object.values(laterIndex.clips).reduce((n, c) => n + c[2], 0),
      bytesSent: limit.sent,
    };
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
}

async function main() {
  const arg = (name, fallback) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 ? process.argv[i + 1] : fallback;
  };
  const dist = resolve(arg('dist', fileURLToPath(new URL('../../dist', import.meta.url))));
  if (!existsSync(join(dist, 'sw.js'))) throw new Error(`${dist} has no sw.js: run npm run build first`);
  const opts = { dist, mbit: Number(arg('mbit', '10')), band: arg('band', 'c'), port: Number(arg('port', '4393')) };
  const runs = [];
  for (let i = 0; i < Number(arg('runs', '1')); i++) {
    const r = await oneRun(opts);
    runs.push(r);
    console.log(
      `run ${i + 1}: at ${r.mbit} Mbit/s, band ${String(r.band).toUpperCase()}: first screen ${r.firstScreenS} s, first download done ${r.firstDownloadDoneS} s, ` +
        `home lines ${r.homeLinesDoneS} s (${r.homePacks} packs), later download complete ${r.laterDoneS} s after first paint ` +
        `(${r.laterClips} clips, ${(r.laterBytes / 1048576).toFixed(2)} MB; ${(r.bytesSent / 1048576).toFixed(1)} MB sent in all)`,
    );
  }
  const out = arg('out', null);
  if (out) writeFileSync(out, `${JSON.stringify({ runs }, null, 1)}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
