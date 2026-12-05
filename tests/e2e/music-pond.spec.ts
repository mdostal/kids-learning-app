import { expect, test, type Page, waitFor } from './test';
import { readFileSync } from 'node:fs';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { enterPlace, expectScene, playToEnd, recordSpeech, spoken, SPOTS, tapDesign, tapSpot, welcomed } from './helpers';

/*
 * Music Pond (story K18, PANT-1671): the calm world's second zone, with the
 * rainbow xylophone, sound match, rhythm drums and the breathing buddy. Each
 * plays to its star at the lowest level by tapping what the game marks in
 * data-target; closing early gives no star; the hub's cloud button opens the
 * breathing buddy straight away.
 */

/** Activity spots (src/core/worlds.ts, calm world, Music Pond zone). */
const MUSIC_POND = {
  xylophone: { x: 470, y: 640 },
  'sound-match': { x: 820, y: 620 },
  rhythm: { x: 640, y: 500 },
  breathing: { x: 940, y: 720 },
} as const;

/** The arrow sign to the next zone (src/core/layout.ts ZONE_SIGN). */
const NEXT_SIGN = { x: 1110, y: 795 };
/** The hub's cloud button (src/core/layout.ts HUD.breathe). */
const BREATHE_BUTTON = { x: 470, y: 70 };

const said = (id: string): string => {
  const [file, ...rest] = id.split('.');
  return (JSON.parse(readFileSync(`content/lines/${file}.json`, 'utf8')).lines as Record<string, { text: string }>)[rest.join('.')].text;
};

async function enterPond(page: Page): Promise<void> {
  await recordSpeech(page);
  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, 'calm');
  await expectScene(page, 'world:calm');
  await expect(async () => {
    await tapDesign(page, NEXT_SIGN.x, NEXT_SIGN.y);
    await expectScene(page, 'world:calm:music-pond');
  }).toPass({ timeout: waitFor(20_000) });
  await welcomed(page);
}

async function open(page: Page, at: { x: number; y: number }, kind: string): Promise<void> {
  // Tap the star until the panel opens (taps wait while Nubbin is still walking in).
  await expect(async () => {
    await tapDesign(page, at.x, at.y);
    await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: 3_000 });
  }).toPass({ timeout: waitFor(20_000) });
}

test.describe('Music Pond', () => {
  test('all four activities play to their star in Easy; each gives a sticker', async ({ page }) => {
    test.setTimeout(waitFor(600_000)); // four whole games (five slow breaths among them) on a shared, often loaded box
    await enterPond(page);
    const game = page.locator('#game');
    let stars = 0;
    for (const [kind, at] of Object.entries(MUSIC_POND)) {
      await open(page, at, kind);
      await expect(game).toHaveAttribute('data-mode', 'easy');
      // Breathing has nothing to tap after the first tap: the loop just waits out the breaths.
      await playToEnd(page, kind, kind === 'breathing' ? 400 : 200);
      stars++;
      await expect(game).toHaveAttribute('data-stars', String(stars), { timeout: waitFor(8_000) });
    }
    const heard = await spoken(page);
    for (const id of ['calm.zone.music-pond', 'calm.music.done', 'calm.sound.done', 'calm.rhythm.done', 'calm.breathe.in', 'calm.breathe.out', 'calm.breathe.done'])
      expect(heard, id).toContain(said(id));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
    expect(saved.children[0].done).toHaveLength(4);
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-stickers', '4');
  });

  test('the cloud button on the hub opens the breathing buddy', async ({ page }) => {
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');
    await expect(async () => {
      await tapDesign(page, BREATHE_BUTTON.x, BREATHE_BUTTON.y);
      await expect(game).toHaveAttribute('data-activity', 'breathing:play', { timeout: 3_000 });
    }).toPass({ timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-breaths', '5');
    await expect(game).toHaveAttribute('data-breath', 'wait');
    // Closing it leaves the child in Music Pond, with no star.
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none');
    await expectScene(page, 'world:calm:music-pond');
    await expect(game).toHaveAttribute('data-stars', '0');
  });

  for (const [kind, at] of Object.entries(MUSIC_POND)) {
    test(`${kind}: closing early gives no star`, async ({ page }) => {
      await enterPond(page);
      const game = page.locator('#game');
      await open(page, at, kind);
      await page.waitForTimeout(500);
      await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
      await expect(game).toHaveAttribute('data-activity', 'none');
      await page.waitForTimeout(500);
      await expect(game).toHaveAttribute('data-stars', '0');
    });
  }
});
