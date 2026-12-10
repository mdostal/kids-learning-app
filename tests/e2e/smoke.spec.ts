import { expect, test, waitFor } from './test';
import { readFileSync } from 'node:fs';
import { textHash } from '../../src/core/voicePack';
import { audioContexts, countAudioContexts, earnStar, endSpeech, expectScene, recordSpeech, spoken, SPOTS, tapDesign, enterPlace } from './helpers';

const guideLines = JSON.parse(readFileSync('content/lines/guide.json', 'utf8')).lines;
const worldLines = JSON.parse(readFileSync('content/lines/worlds.json', 'utf8')).lines;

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
    // A loaded suite can still be on the loading scene well past the usual 10s; mute is set once the hub is up.
    await expect(page.locator('#game')).toHaveAttribute('data-scene', 'hub', { timeout: waitFor(45_000) });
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

    await enterPlace(page, 'letters');
    await expect.poll(() => spoken(page)).toEqual([guideLines.welcome.text, guideLines['map.open'].text, guideLines['door.go'].text, worldLines['letters.arrive'].text]);

    await tapDesign(page, 1116, 64); // mute
    await expect(page.locator('#game')).toHaveAttribute('data-muted', '1');
    const before = (await spoken(page)).length;
    await tapDesign(page, SPOTS.star1.x, SPOTS.star1.y); // opening an activity would speak
    await page.waitForTimeout(1500);
    expect((await spoken(page)).length).toBe(before);
  });

  test('installable manifest: landscape, icons present', async ({ page, request }) => {
    await page.goto('./');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBeTruthy();
    const manifest = await (await request.get(href!)).json();
    expect(manifest.orientation).toBe('landscape');
    expect(manifest.display).toBe('fullscreen');
    for (const icon of manifest.icons as { src: string; sizes: string }[]) {
      const res = await request.get(icon.src);
      expect(res.ok(), icon.src).toBe(true);
    }
    expect((manifest.icons as { sizes: string }[]).map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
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
    await expect(page.locator('#game')).toHaveAttribute('data-stars', '1');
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
    const clips = () => page.evaluate(() => (window as unknown as { __clips: string[] }).__clips);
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
