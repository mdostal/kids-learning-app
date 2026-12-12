import { expect, test } from './test';
import { expectScene, tapDesign } from './helpers';
import { mapSettled } from './lantern-helpers';

// Background music (src/core/music.ts): data-music is the piece for this screen, with `:silent` while nothing may sound.
test('music: silent until the first tap, then the home piece; the mute button silences it and brings it back', async ({ page }) => {
  // Every audio element the page makes, and whether it was asked to play.
  await page.addInitScript(() => {
    const w = window as unknown as { __music: string[]; __played: string[]; Audio: typeof Audio };
    w.__music = [];
    w.__played = [];
    const Real = w.Audio;
    w.Audio = class extends Real {
      constructor(src?: string) {
        super(src);
        if (src?.includes('audio/music/')) w.__music.push(src);
      }
      play(): Promise<void> {
        if (this.src.includes('audio/music/')) w.__played.push(this.src.split('/').pop()!);
        return super.play().catch(() => {});
      }
    };
  });
  const played = () => page.evaluate(() => (window as unknown as { __played: string[] }).__played);
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await mapSettled(page);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-music', 'home:silent');
  // No audio element plays before a tap.
  expect(await played()).toEqual([]);

  await tapDesign(page, 590, 700); // open snow: the first tap
  await expect(game).toHaveAttribute('data-music', 'home');
  await expect.poll(played).toEqual(['home.ogg']);

  await tapDesign(page, 1116, 64); // mute
  await expect(game).toHaveAttribute('data-muted', '1');
  await expect(game).toHaveAttribute('data-music', 'home:silent');
  await tapDesign(page, 1116, 64);
  await expect(game).toHaveAttribute('data-music', 'home');
  await expect.poll(async () => (await played()).length).toBeGreaterThanOrEqual(2); // it started again
});
