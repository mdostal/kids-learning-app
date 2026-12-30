#!/usr/bin/env node
/**
 * A fresh install, played offline: does every first-level line of ten games come in the recorded voice?
 *
 *   node tools/voice/first-level-offline.mjs [--dist dist | --url https://<preview>/] [--before-later] [--port 4394] [--out <file.json>]
 *
 * With --dist (the default) it serves the build from this machine; with --url it opens a deployed
 * copy (a preview). It opens the game in a fresh headless browser and waits until the first download
 * is saved. Then one of two tablets:
 *   - the default: it waits until the later voice download has arrived by itself (nobody taps), then
 *     cuts the connection. Every line must play.
 *   - --before-later: it throws away whatever the later download has brought, then cuts the
 *     connection. This is the tablet that went offline in its first minute. A line whose clip is in the
 *     later download (content/voice-later.json) is listed as waiting; every other line must play.
 * For every first-level line of each of the ten games below that has a clip, it asks the saved game
 * for the clip and compares its bytes with the clip in the repo. It also plays the first and the last
 * of each game's lines through the game's own voice and listens: the clip must play to its end and
 * the device's own speech must stay silent.
 *
 * A game's first-level lines are: its name, what it asks and what you do (content/lines/games.json),
 * every line its screen names one by one, and every family line its rules can deal at level 1
 * (src/core/lineLevels.ts). A line with a {slot} or with no clip at all is listed, not checked.
 *
 * Environment: VERCEL_AUTOMATION_BYPASS_SECRET for a preview behind Vercel's sign-in (as
 * scripts/deploy-check.mjs). Without it such a preview stops the tool with exit 2.
 *
 * Exits 1 when a line fails. No window opens; nothing is written but --out.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sharedLimit, slowServer } from './later-timing.mjs';
import { loadGameModule } from './missing-lines.mjs';

/** The ten games: each has lines that are only said above its first level, so the split matters to it. */
export const TEN_GAMES = [
  { game: 'spin-blocks', screen: 'letters/SpinBlocksView.ts' },
  { game: 'sight-pop', screen: 'letters/SightPopView.ts' },
  { game: 'syllable-clap', screen: 'letters/SyllableClapView.ts' },
  { game: 'sentence-builder', screen: 'letters/SentenceBuilderView.ts' },
  { game: 'spelling-bee', screen: 'letters/SpellingBeeView.ts' },
  { game: 'print-upper-lines', screen: 'writing/PrintLettersView.ts' },
  { game: 'trace-numbers', screen: 'writing/TraceNumbersView.ts' },
  { game: 'ten-frame', screen: 'numbers/TenFrameView.ts' },
  { game: 'number-line', screen: 'numbers/NumberLineView.ts' },
  { game: 'firefly-numbers', screen: 'WoodsShoreViews.ts' },
];

const readJsonDir = (dir, prefix) =>
  Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => [`${prefix}/${f}`, JSON.parse(readFileSync(join(dir, f), 'utf8'))]));

/**
 * Each of the ten games with its first-level lines: `[{ game, lines: [{ id, text, audio? }] }]`.
 * `mods` is `{ lines, voicePack, model }` when the caller has the game's modules already (a unit test).
 */
export async function firstLevelLines(repo, mods) {
  const { lines, voicePack, model } = mods ?? Object.fromEntries(await Promise.all(Object.entries({ lines: 'src/core/lines.ts', voicePack: 'src/core/voicePack.ts', model: 'src/core/lineLevels.ts' }).map(async ([k, p]) => [k, await loadGameModule(repo, p)])));
  const catalog = lines.buildCatalog(readJsonDir(join(repo, 'content', 'lines'), 'content/lines'));
  const voiced = voicePack.withVoicePacks(catalog, voicePack.defaultLayers(voicePack.voiceLayers(readJsonDir(join(repo, 'content', 'voice'), 'content/voice'))));
  return TEN_GAMES.map(({ game, screen }) => {
    const sayer = model.SAYERS.find((s) => s.game === game);
    const src = readFileSync(join(repo, 'src', 'scenes', 'activities', screen), 'utf8');
    const named = [...src.matchAll(/\bline\(\s*'([a-z0-9][a-z0-9.-]*)'\s*\)/g)].map((m) => m[1]);
    const ids = new Set([`games.name.${game}`, `games.ask.${game}`, `games.do.${game}`, ...named, ...model.familyLinesAt(sayer, 0)]);
    return { game, lines: [...ids].filter((id) => voiced.has(id)).sort().map((id) => voiced.get(id)) };
  });
}

/** Asks the page again and again until `check` (it may be async) says yes. */
async function until(page, check, what, timeoutMs = 600_000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    if (await page.evaluate(check).catch(() => false)) return;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await page.waitForTimeout(500);
  }
}

async function main() {
  const arg = (name, fallback) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 ? process.argv[i + 1] : fallback;
  };
  const repo = resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const games = await firstLevelLines(repo);
  const beforeLater = process.argv.includes('--before-later');
  const later = new Set(JSON.parse(readFileSync(join(repo, 'content', 'voice-later.json'), 'utf8')).leda);
  const isLater = (l) => later.has(l.audio.slice(l.audio.lastIndexOf('/') + 1, -4)) && l.audio.startsWith('audio/voice/leda/');
  const url = arg('url', null);
  const dist = resolve(arg('dist', join(repo, 'dist')));
  const port = Number(arg('port', '4394'));
  // A local copy is served at full speed: this check is about what is saved, not how fast it arrives.
  const server = url ? null : slowServer(dist, sharedLimit(1e12));
  if (server) await new Promise((r) => server.listen(port, '127.0.0.1', r));
  const base = url ?? `http://127.0.0.1:${port}/`;
  // A protected preview answers with a redirect to Vercel's sign-in; that page proves nothing.
  const secret = url ? process.env.VERCEL_AUTOMATION_BYPASS_SECRET : undefined;
  if (url) {
    const probe = await fetch(url, { redirect: 'manual', headers: secret ? { 'x-vercel-protection-bypass': secret } : {} }).catch((e) => e);
    const where = probe instanceof Error ? '' : (probe.headers.get('location') ?? '');
    if (probe instanceof Error || (probe.status >= 300 && probe.status < 400 && (where.includes('vercel.com/sso') || where.includes('vercel.com/login')))) {
      console.error(probe instanceof Error ? `cannot reach ${url}: ${probe.message}` : `${url} is behind Vercel's sign-in; set VERCEL_AUTOMATION_BYPASS_SECRET (docs/dev.md, "Environment")`);
      process.exit(2);
    }
  }
  // Asked for here, so a unit test can read this file without starting a browser library.
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ args: ['--disable-gpu', '--disable-3d-apis', '--mute-audio'] });
  const report = { base, tablet: beforeLater ? 'offline before the later download' : 'offline after the later download', games: [], waiting: [], failed: [] };
  try {
    const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, serviceWorkers: 'allow', extraHTTPHeaders: secret ? { 'x-vercel-protection-bypass': secret, 'x-vercel-set-bypass-cookie': 'true' } : {} });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      // A child is already picked, so the game opens on the home map.
      try {
        if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', band: 'a', done: [] }] }));
      } catch {
        /* no storage: the game opens its first-run screens */
      }
      // Hear what speaks: the clips that play, and anything the device's own speech is asked to say.
      window.__heard = { clips: [], device: [] };
      const Real = window.Audio;
      window.Audio = class extends Real {
        constructor(src) {
          super(src);
          if (!src || !String(src).includes('audio/voice/')) return;
          for (const what of ['playing', 'ended', 'error']) this.addEventListener(what, () => window.__heard.clips.push(`${what} ${src}`));
        }
      };
      if (window.speechSynthesis) {
        const speak = window.speechSynthesis.speak.bind(window.speechSynthesis);
        window.speechSynthesis.speak = (u) => {
          window.__heard.device.push(u.text);
          return speak(u);
        };
      }
    });
    await page.goto(base);
    await until(page, () => !!document.getElementById('game')?.dataset.scene, 'the game to open');
    // The first download is saved once the service worker is in charge of the page.
    await until(page, async () => !!(await navigator.serviceWorker.getRegistration())?.active, 'the first download to be saved');
    await page.reload();
    await until(page, () => !!navigator.serviceWorker.controller && !!document.getElementById('game')?.dataset.scene, 'the saved game to open');
    if (beforeLater) {
      await ctx.setOffline(true);
      // Whatever the later download brought is thrown away: this is the tablet before it lands.
      await page.evaluate(() => caches.delete('kla-v2-voice-leda-later'));
    } else {
      // The saved game asks for the later download by itself; its list of clips is saved last.
      await until(page, async () => !!(await caches.match(new URL('audio/voice/leda-later.packs/index.json', document.baseURI).href)), 'the later voice download');
      await ctx.setOffline(true);
    }
    await page.waitForTimeout(500);
    await page.mouse.click(590, 700); // the first tap lets sound play

    for (const { game, lines } of games) {
      const withClip = lines.filter((l) => l.audio);
      const noClip = lines.filter((l) => !l.audio).map((l) => ({ id: l.id, why: l.text.includes('{') ? 'has a {slot}' : 'no clip' }));
      const bad = [];
      const waiting = [];
      for (const l of withClip) {
        const got = await page.evaluate(async (path) => {
          try {
            const res = await fetch(path);
            if (!res.ok) return { status: res.status };
            return { status: res.status, hex: [...new Uint8Array(await res.arrayBuffer())].map((b) => b.toString(16).padStart(2, '0')).join('') };
          } catch (e) {
            return { status: 0, error: String(e) };
          }
        }, l.audio);
        if (got.hex === readFileSync(join(repo, 'public', l.audio)).toString('hex')) continue;
        if (beforeLater && isLater(l)) waiting.push(l);
        else bad.push(`${l.id}: ${l.audio} did not come whole from the saved game (status ${got.status})`);
      }
      // By ear: the first and the last line, through the game's own voice.
      const played = [];
      const playable = withClip.filter((l) => !waiting.includes(l));
      for (const l of [...new Set([playable[0], playable.at(-1)])].filter(Boolean)) {
        await page.evaluate(() => {
          window.__heard.clips.length = 0;
          window.__heard.device.length = 0;
        });
        const said = await page.evaluate((id) => window.__klaSay(id), l.id);
        const ended = await page.waitForFunction((clip) => window.__heard.clips.some((c) => c === `ended ${clip}` || c === `error ${clip}`) || window.__heard.device.length > 0, l.audio, { timeout: 60_000 }).then(
          () => true,
          () => false,
        );
        const heard = await page.evaluate(() => window.__heard);
        const ok = said && ended && heard.clips.includes(`ended ${l.audio}`) && heard.device.length === 0;
        played.push({ id: l.id, ok });
        if (!ok) bad.push(`${l.id}: did not play its clip to the end (clips: ${heard.clips.join(', ') || 'none'}; device speech: ${heard.device.join(' | ') || 'none'})`);
      }
      report.games.push({ game, lines: lines.length, clips: withClip.length, recorded: playable.length, waiting: waiting.map((l) => l.id), played, notChecked: noClip });
      report.waiting.push(...waiting.map((l) => ({ game, id: l.id, text: l.text })));
      report.failed.push(...bad.map((b) => `${game}: ${b}`));
      console.log(`${game.padEnd(18)} ${String(playable.length).padStart(3)} of ${String(withClip.length).padStart(3)} first-level lines in the recorded voice${waiting.length ? `; ${waiting.length} wait for the later download (${waiting.map((l) => l.id).join(', ')})` : ''}${noClip.length ? `; ${noClip.length} not checked (${noClip.map((n) => `${n.id}: ${n.why}`).join(', ')})` : ''}${bad.length ? `; ${bad.length} FAILED` : ''}`);
    }
  } finally {
    await browser.close();
    if (server) await new Promise((r) => server.close(r));
  }
  for (const f of report.failed) console.error(`fail: ${f}`);
  const total = report.games.reduce((n, g) => n + g.clips, 0);
  const recorded = report.games.reduce((n, g) => n + g.recorded, 0);
  console.log(`${report.failed.length ? 'FAILED' : 'ok'}: ${report.tablet}, ${recorded} of ${total} first-level lines of ${report.games.length} games in the recorded voice${report.waiting.length ? `, ${report.waiting.length} wait for the later download` : ''}, at ${report.base}`);
  const out = arg('out', null);
  if (out) writeFileSync(out, `${JSON.stringify(report, null, 1)}\n`);
  if (report.failed.length) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
