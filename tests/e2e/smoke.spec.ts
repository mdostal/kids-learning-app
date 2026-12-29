import { expect, test, waitFor } from './test';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { textHash } from '../../src/core/voicePack';
import { BUDGET, mb } from '../../scripts/budget.mjs';
import { audioContexts, countAudioContexts, earnStar, endSpeech, expectScene, recordSpeech, spoken, SPOTS, tapDesign, enterPlace } from './helpers';

const guideLines = JSON.parse(readFileSync('content/lines/guide.json', 'utf8')).lines;
const worldLines = JSON.parse(readFileSync('content/lines/worlds.json', 'utf8')).lines;
const lanternLines = JSON.parse(readFileSync('content/lines/lantern.json', 'utf8')).lines;

test.describe('smoke', () => {
  test('loads the hub with no errors and no sound before a tap', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await countAudioContexts(page);

    await page.goto('./');
    await expectScene(page, 'hub');
    await expect(page.locator('#game canvas')).toBeVisible();
    await page.waitForTimeout(500);
    expect(await audioContexts(page)).toBe(0);
    expect(errors).toEqual([]);
  });

  test('first tap unlocks sound; mute button toggles', async ({ page }) => {
    await countAudioContexts(page);
    await page.goto('./');
    await expectScene(page, 'hub');

    await tapDesign(page, 400, 700); // open ground
    await expect.poll(() => audioContexts(page)).toBe(1);

    await expect(page.locator('#game')).toHaveAttribute('data-muted', '0');
    await tapDesign(page, 1116, 64); // mute button, top right
    await expect(page.locator('#game')).toHaveAttribute('data-muted', '1');
    await page.reload();
    await expectScene(page, 'hub');
    await expect(page.locator('#game')).toHaveAttribute('data-muted', '1'); // remembered on the device
    await tapDesign(page, 1116, 64);
    await expect(page.locator('#game')).toHaveAttribute('data-muted', '0');
  });

  test('walk through the door into the Letter Garden and back home', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    await enterPlace(page, 'letters');
    await tapDesign(page, 140, 540); // the home door
    await expectScene(page, 'hub');
  });

  test('the guide speaks lines from content/lines, only after the first tap, and never while muted', async ({ page }) => {
    await recordSpeech(page, { hold: true });
    await page.goto('./');
    await expectScene(page, 'hub');
    await page.waitForTimeout(500);
    expect(await spoken(page)).toEqual([]);

    await tapDesign(page, 400, 700); // first tap: welcome
    await expect.poll(() => spoken(page)).toEqual([guideLines.welcome.text]);
    await expect(page.locator('#game')).toHaveAttribute('data-speaking', '1');
    await endSpeech(page);
    await expect(page.locator('#game')).toHaveAttribute('data-speaking', '0');

    // The map's place card says where the pin goes before the go button is tapped (ui-redo slice 3).
    await enterPlace(page, 'letters');
    await expect
      .poll(() => spoken(page))
      .toEqual([guideLines.welcome.text, guideLines['map.open'].text, lanternLines['ask.letters'].text, guideLines['door.go'].text, worldLines['letters.arrive'].text]);

    await tapDesign(page, 1116, 64); // mute
    await expect(page.locator('#game')).toHaveAttribute('data-muted', '1');
    const before = (await spoken(page)).length;
    await tapDesign(page, SPOTS.star1.x, SPOTS.star1.y); // opening an activity would speak
    await page.waitForTimeout(1500);
    expect((await spoken(page)).length).toBe(before);
  });

  test('installable manifest: Ramble Hollow branding, favicon.ico, Apple touch, standard + maskable icons, and OG share card', async ({ page, request }) => {
    await page.goto('./');
    await expect(page).toHaveTitle('Ramble Hollow: free learning games for ages 3 to 7');

    // 1. Multi-resolution favicon.ico (ICO header magic: 00 00 01 00)
    const fav = await request.get('favicon.ico');
    expect(fav.ok(), 'favicon.ico').toBe(true);
    const favBuf = await fav.body();
    expect(favBuf.subarray(0, 4).toString('hex')).toBe('00000100');
    expect(favBuf.readUInt16LE(4)).toBeGreaterThanOrEqual(2); // multiple icon sizes packed

    // 2. Apple Touch Icon (180x180 valid PNG for iOS/iPadOS Home Screen)
    const appleHref = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
    expect(appleHref).toBeTruthy();
    const appleRes = await request.get(appleHref!);
    expect(appleRes.ok(), appleHref!).toBe(true);
    const appleBuf = await appleRes.body();
    expect(appleBuf.subarray(0, 4).toString('hex')).toBe('89504e47');
    expect({ w: appleBuf.readUInt32BE(16), h: appleBuf.readUInt32BE(20) }).toEqual({ w: 180, h: 180 });

    // 3. Web App Manifest (Chrome/Edge/Android/iOS PWA installability)
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBeTruthy();
    const manifest = await (await request.get(href!)).json();
    expect(manifest.name).toBe('Ramble Hollow');
    expect(manifest.short_name).toBe('Ramble Hollow');
    expect(manifest.orientation).toBe('landscape');
    expect(manifest.display).toBe('fullscreen');
    expect(manifest.id).toBeTruthy();

    const icons = manifest.icons as { src: string; sizes: string; purpose?: string }[];
    for (const icon of icons) {
      const res = await request.get(icon.src);
      expect(res.ok(), icon.src).toBe(true);
      const buf = await res.body();
      expect(buf.subarray(0, 4).toString('hex'), `${icon.src} PNG header`).toBe('89504e47');
      const [wantW, wantH] = icon.sizes.split('x').map(Number);
      expect({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }, icon.src).toEqual({ w: wantW, h: wantH });
    }
    expect(icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect(icons.some((i) => i.purpose?.includes('maskable'))).toBe(true);

    // 4. Open Graph social share card (iMessage / WhatsApp / X link preview)
    // The tag names the picture's full public address (a link preview needs that); the picture
    // itself is fetched from this build, not from the live site.
    const ogImg = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(ogImg).toBe('https://ramblehollow.app/icons/og-share.jpg');
    const ogRes = await request.get('icons/og-share.jpg');
    expect(ogRes.ok(), 'icons/og-share.jpg').toBe(true);
    const ogBuf = await ogRes.body();
    expect(ogBuf.subarray(0, 2).toString('hex')).toBe('ffd8'); // JPEG
  });

  test('runs offline after the first visit', async ({ page, context }) => {
    test.slow();
    await page.goto('./');
    await expectScene(page, 'hub');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    // Reload once so the page is controlled by the service worker.
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

    await context.setOffline(true);
    await page.reload();
    await expectScene(page, 'hub');
    await enterPlace(page, 'letters');
    // Earning a star and saving it needs no network either.
    await earnStar(page, SPOTS.star1);
    await expect(page.locator('#game')).toHaveAttribute('data-stars', '1', { timeout: waitFor(8_000) });
    await page.reload();
    await expectScene(page, 'hub');
    await expect(page.locator('#game')).toHaveAttribute('data-stars', '1');
    await context.setOffline(false);
  });
});

/**
 * What a first visit downloads (founder, 2026-12-12: the host counted tens of thousands of requests).
 * The install list is every file a new device fetches once; this is the one place its limits are set.
 */
// Current launch copy (2026-12-14): 500 files / ~48.5 MB (voice packs + 24 painted interiors + 9 launch 1x/2x tiles).
// The byte limit is scripts/budget.mjs's (55 MiB, 57,671,680 bytes), so the build check and this test can't disagree.
const INSTALL_BUDGET = { files: 550, bytes: BUDGET.maxBytes };

test.describe('the install copy stays small in requests', () => {
  test('the install list is within the budget, and holds the voice as packs, not one file per line', async ({ request }) => {
    const sw = await (await request.get('sw.js')).text();
    const urls = [...sw.matchAll(/url:"([^"]+)"/g)].map((m) => m[1]);
    expect(urls.length).toBeGreaterThan(50);
    // The icons and the web manifest are listed twice with one revision; a device fetches each once (scripts/budget.mjs counts so too).
    expect(new Set(urls).size, 'files in the install list').toBeLessThanOrEqual(INSTALL_BUDGET.files);
    expect(urls.filter((u) => /audio\/voice\/[^/]+\/[0-9a-f]{8}\.ogg$/.test(u))).toEqual([]);
    const packs = urls.filter((u) => u.endsWith('.pack'));
    expect(packs.length).toBeGreaterThan(0);
    // At most 16 packs per recorded voice (Leda, and the founder's once imported: tools/voice/import-takes.mjs).
    const voices = new Set(packs.map((u) => /audio\/voice\/([^/]+)\.packs\//.exec(u)?.[1]));
    expect(packs.length).toBeLessThanOrEqual(16 * voices.size);
    expect(urls).toContain('audio/voice/leda.packs/index.json');
    // The size on disk of the build the test server is serving (playwright.config.ts builds `dist`).
    const bytes = [...new Set(urls)].reduce((n, u) => n + statSync(join('dist', u)).size, 0);
    expect(bytes, `bytes in the install list (${mb(bytes)} of ${mb(INSTALL_BUDGET.bytes)})`).toBeLessThanOrEqual(INSTALL_BUDGET.bytes);
  });

  test('offline, a spoken line plays from its pack: the same bytes as the clip on the server, whole and in part', async ({ page, context, request }) => {
    test.slow();
    const index = (await (await request.get('audio/voice/leda.packs/index.json')).json()) as { clips: Record<string, [number, number, number]> };
    const picks = [Object.keys(index.clips)[0], Object.keys(index.clips)[900], Object.keys(index.clips).at(-1)!];
    const real = new Map<string, Buffer>();
    for (const clip of picks) real.set(clip, await (await request.get(`audio/voice/leda/${clip}.ogg`)).body());

    await page.goto('./');
    await expectScene(page, 'hub');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await context.setOffline(true);

    for (const clip of picks) {
      const got = await page.evaluate(async (url) => {
        const whole = await fetch(url);
        const part = await fetch(url, { headers: { Range: 'bytes=100-299' } });
        const hex = async (r: Response) => [...new Uint8Array(await r.arrayBuffer())].map((b) => b.toString(16).padStart(2, '0')).join('');
        return { status: whole.status, type: whole.headers.get('content-type'), whole: await hex(whole), partStatus: part.status, range: part.headers.get('content-range'), part: await hex(part) };
      }, `audio/voice/leda/${clip}.ogg`);
      const want = real.get(clip)!;
      expect(got.status, clip).toBe(200);
      expect(got.type).toBe('audio/ogg');
      expect(got.whole === want.toString('hex'), `${clip} whole`).toBe(true);
      expect(got.partStatus).toBe(206);
      expect(got.range).toBe(`bytes 100-299/${want.length}`);
      expect(got.part === want.subarray(100, 300).toString('hex'), `${clip} part`).toBe(true);
    }

    // And a real media element plays one, offline.
    const played = await page.evaluate(
      (url) =>
        new Promise<string>((done) => {
          const a = new Audio(url);
          a.addEventListener('loadedmetadata', () => done(`ok ${a.duration > 0}`));
          a.addEventListener('error', () => done('error'));
          setTimeout(() => done('timeout'), 15000);
        }),
      `audio/voice/leda/${picks[1]}.ogg`,
    );
    expect(played).toBe('ok true');
    await context.setOffline(false);
  });
});

test.describe('recorded voice', () => {
  test.use({ pinVoice: null });

  test('a fresh device hears the guide in the recorded voice (a clip from the install, not device speech); ?voice=device switches to device speech and is remembered', async ({ page, request }) => {
    await recordSpeech(page);
    await page.addInitScript(() => {
      const w = window as unknown as { __clips: string[]; Audio: typeof Audio };
      w.__clips = [];
      const Real = w.Audio;
      w.Audio = class extends Real {
        constructor(src?: string) {
          super(src);
          if (src) w.__clips.push(src);
        }
      };
    });
    // Voice clips only: the background music is an Audio element too (tests/e2e/music.spec.ts).
    const clips = () => page.evaluate(() => (window as unknown as { __clips: string[] }).__clips.filter((c) => c.includes('audio/voice/')));
    const welcome = `audio/voice/leda/${textHash(guideLines.welcome.text.trim())}.ogg`;

    await page.goto('./');
    await expectScene(page, 'hub');
    await page.waitForTimeout(500);
    await tapDesign(page, 400, 700); // first tap: welcome
    await expect.poll(clips, { timeout: waitFor(5_000) }).toContain(welcome);
    expect(await spoken(page)).not.toContain(guideLines.welcome.text);
    const res = await request.get(welcome);
    expect(res.ok(), welcome).toBe(true);
    expect((await res.body()).subarray(0, 4).toString()).toBe('OggS');

    await page.goto('./?voice=device');
    await expectScene(page, 'hub');
    await page.waitForTimeout(500);
    await tapDesign(page, 400, 700);
    await expect.poll(() => spoken(page), { timeout: waitFor(5_000) }).toContain(guideLines.welcome.text);
    expect(await clips()).toEqual([]);
    await page.goto('./');
    await expectScene(page, 'hub');
    expect(await page.evaluate(() => localStorage.getItem('kla.voice.v1'))).toBe('device');
  });
});

/**
 * Later clips (content/voice-later.json): the Leda clips made after the install reached its size limit.
 * They are not in the install list; the saved game fetches their packs by itself, and then they play offline.
 */
test.describe('later voice clips', () => {
  test.use({ pinVoice: null });

  const later = (JSON.parse(readFileSync('content/voice-later.json', 'utf8')) as { leda: string[] }).leda;
  const linesOf = (file: string) => JSON.parse(readFileSync(`content/lines/${file}.json`, 'utf8')).lines as Record<string, { text: string }>;
  /** Two lines from each studio, two sticker names and two home map lines: [line id, words]. */
  const picks = ['shop', 'greenhouse', 'salon', 'craft', 'band', 'clay', 'clinic', 'train', 'stickers', 'lantern'].flatMap((file) => {
    const mine = Object.entries(linesOf(file)).filter(([, l]) => !l.text.includes('{') && later.includes(textHash(l.text.trim())));
    return [mine[0], mine.at(-1)!].map(([key, l]) => [`${file}.${key}`, l.text.trim()] as const);
  });

  test('are outside the install list, arrive by themselves once the game is saved, and then each line plays its clip offline, not device speech', async ({ page, context, request }) => {
    test.slow();
    expect(picks).toHaveLength(20);
    const sw = await (await request.get('sw.js')).text();
    expect(sw).not.toContain('leda-later');
    const install = (await (await request.get('audio/voice/leda.packs/index.json')).json()) as { clips: Record<string, unknown> };
    const packed = (await (await request.get('audio/voice/leda-later.packs/index.json')).json()) as { clips: Record<string, unknown> };
    expect(Object.keys(packed.clips).sort()).toEqual([...later].sort());
    expect(later.filter((h) => h in install.clips)).toEqual([]);

    await recordSpeech(page);
    await page.addInitScript(() => {
      const w = window as unknown as { __clipLog: string[]; Audio: typeof Audio };
      w.__clipLog = [];
      const Real = w.Audio;
      w.Audio = class extends Real {
        constructor(src?: string) {
          super(src);
          if (!src?.includes('audio/voice/')) return;
          for (const what of ['playing', 'ended', 'error']) this.addEventListener(what, () => w.__clipLog.push(`${what} ${src}`));
        }
      };
    });
    await page.goto('./');
    await expectScene(page, 'hub');
    // Nobody taps anything: the saved game asks its service worker, which fetches the later packs (index last).
    const arrived = () => page.evaluate(async () => !!(await caches.match(new URL('audio/voice/leda-later.packs/index.json', document.baseURI).href)));
    await expect.poll(arrived, { timeout: waitFor(60_000) }).toBe(true);
    expect(await page.evaluate(async () => (await caches.keys()).filter((k) => k.includes('voice')))).toEqual(['kla-v2-voice-leda-later']);

    await page.reload();
    await expectScene(page, 'hub');
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await context.setOffline(true);
    await page.waitForTimeout(500);
    await tapDesign(page, 400, 700); // the first tap lets sound play
    const log = () => page.evaluate(() => (window as unknown as { __clipLog: string[] }).__clipLog);
    for (const [id, text] of picks) {
      const clip = `audio/voice/leda/${textHash(text)}.ogg`;
      expect(await page.evaluate((line) => (window as unknown as { __klaSay: (id: string) => boolean }).__klaSay(line), id), id).toBe(true);
      await expect.poll(log, { timeout: waitFor(20_000), message: `${id} plays ${clip} to its end` }).toContain(`ended ${clip}`);
      expect(await log(), id).not.toContain(`error ${clip}`);
      // What played is the clip in the repo, byte for byte (the one whose words were checked), cut out of its later pack.
      const served = await page.evaluate(async (url) => [...new Uint8Array(await (await fetch(url)).arrayBuffer())].map((b) => b.toString(16).padStart(2, '0')).join(''), clip);
      expect(served === readFileSync(join('public', clip)).toString('hex'), `${id}: the bytes of ${clip}`).toBe(true);
    }
    const said = await spoken(page);
    for (const [id, text] of picks) expect(said, `${id} is not spoken by the device`).not.toContain(text);

    // Had the later packs not arrived (here they are taken away), the offline device speaks the line itself.
    expect(await page.evaluate(() => caches.delete('kla-v2-voice-leda-later'))).toBe(true);
    const [lostId, lostText] = picks[0];
    await page.evaluate((line) => (window as unknown as { __klaSay: (id: string) => boolean }).__klaSay(line), lostId);
    await expect.poll(() => spoken(page), { timeout: waitFor(10_000), message: `${lostId} falls back to device speech` }).toContain(lostText);
    await context.setOffline(false);
  });
});

test.describe('offline in the look a child opens', () => {
  test.use({ pinLook: null, pinVoice: null });

  test('after the first visit the Lantern village, its eight tiles and the recorded voice all work with no network', async ({ page, context }) => {
    test.slow();
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'home');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

    await context.setOffline(true);
    await page.reload();
    await expectScene(page, 'home');
    const round = ['c-1r-1', 'c-1r0', 'c-1r1', 'c0r-1', 'c0r1', 'c1r-1', 'c1r0', 'c1r1', 'home'].join(' ');
    await expect(page.locator('#game')).toHaveAttribute('data-world-tiles', round, { timeout: waitFor(15_000) });
    // The welcome clip comes from the install, not the network.
    const welcome = `audio/voice/leda/${textHash(guideLines.welcome.text.trim())}.ogg`;
    const head = await page.evaluate(async (src) => {
      const r = await fetch(src);
      return r.ok ? new TextDecoder().decode((await r.arrayBuffer()).slice(0, 4)) : `HTTP ${r.status}`;
    }, welcome);
    expect(head).toBe('OggS');
    await context.setOffline(false);
  });
});
