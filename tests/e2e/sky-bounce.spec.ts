import { expect, test, waitFor, type Page } from './test';
import { CLOUD_MEADOW_SKY } from '../../src/core/lantern/places';
import { expectScene, openMap, tapDesign, tapMapPlace } from './helpers';
import { answerCard } from './lantern-helpers';

/*
 * PANT-2656 (plan docs/plan/cloud-meadow-sky-archipelago.md §3.5): in the sky
 * archipelago preview a tuft tap walks the guide on and bounces it three times,
 * rising; a tap on the next tuft hops across; a walk asked for mid-bounce waits
 * for the touchdown. Every touchdown leaves a cotton puff.
 */
const tufts = CLOUD_MEADOW_SKY.tufts!;
const left = tufts['tuft-left']!;
const middle = tufts['tuft-middle']!;
const right = tufts['tuft-right']!;

async function visitSky(page: Page, query = '') {
  const game = page.locator('#game');
  await page.goto(`./?look=lantern${query ? `&${query}` : ''}`);
  await expectScene(page, 'home');
  await openMap(page);
  await tapMapPlace(page, 'calm');
  await expect(game).toHaveAttribute('data-card', 'calm', { timeout: waitFor(30_000) });
  await answerCard(page, 'go');
  await expectScene(page, 'world:calm');
  await expect(game).toHaveAttribute('data-place', 'cloud-meadow-sky');
  await expect(game).toHaveAttribute('data-bounce', 'idle');
}

test('reduced motion gives one gentle float on the sky deck', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visitSky(page);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-bounce-profile', 'calm');
  await tapDesign(page, middle.x, middle.y);
  await expect(game).toHaveAttribute('data-bounce-landings', '1', { timeout: waitFor(15_000) });
  await expect(game).toHaveAttribute('data-bounce', 'idle');
  const peak = Number(await game.getAttribute('data-bounce-peak'));
  expect(peak).toBeGreaterThan(0);
  expect(peak).toBeLessThanOrEqual(45);
});

test.describe('sky archipelago bounce & Tumbled Star story (PANT-2656)', () => {
  test('a tuft bounces the guide, the next tuft hops, and a walk waits for the landing', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const game = page.locator('#game');
    await visitSky(page);

    // Walk onto the middle tuft and bounce: three rising bounces, highest one well up.
    await tapDesign(page, middle.x, middle.y);
    await expect(game).toHaveAttribute('data-bounce-landings', '3', { timeout: waitFor(30_000) });
    await expect(game).toHaveAttribute('data-bounce', 'idle');
    await expect(game).toHaveAttribute('data-guide-at', `${middle.standAt.x},${middle.standAt.y}`);
    expect(Number(await game.getAttribute('data-bounce-peak'))).toBeGreaterThan(100);
    expect(Number(await game.getAttribute('data-cloud-prints'))).toBeGreaterThanOrEqual(3);

    // On a tuft, the next tuft along is one hop across.
    await tapDesign(page, right.x, right.y);
    await expect(game).toHaveAttribute('data-bounce-landings', '4', { timeout: waitFor(30_000) });
    await expect(game).toHaveAttribute('data-bounce-tuft', 'tuft-right');
    await expect(game).toHaveAttribute('data-guide-at', `${right.standAt.x},${right.standAt.y}`);

    // Bounce again and ask for a walk to the left tuft's foot mid-air: the guide lands first, then walks.
    await tapDesign(page, right.x, right.y);
    await expect(game).toHaveAttribute('data-bounce', 'air', { timeout: waitFor(10_000) });
    await tapDesign(page, left.standAt.x, 770);
    await expect(game).toHaveAttribute('data-bounce', 'idle', { timeout: waitFor(30_000) });
    await expect
      .poll(async () => Number(((await game.getAttribute('data-guide-at')) ?? '0,0').split(',')[0]), { timeout: waitFor(30_000) })
      .toBeLessThan(right.standAt.x - 100);
    // The walk cut the run at its next touchdown: fewer than the full three bounces were added.
    expect(Number(await game.getAttribute('data-bounce-landings'))).toBeLessThan(7);
    expect(errors).toEqual([]);
  });

  test('plays Story 5 (The Tumbled Star) end-to-end and earns keepsake', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const game = page.locator('#game');
    await visitSky(page);
    await expect(game).toHaveAttribute('data-story-star', '0/5');

    const spots = CLOUD_MEADOW_SKY.storySpots!;
    // Beat 1: tap Cloud Puff by the hammock.
    await tapDesign(page, spots.puff!.x, spots.puff!.y);
    await expect(game).toHaveAttribute('data-story-star', '1/5');

    // Beat 2: three bounces on tuft-right pop the star onto the deck.
    await tapDesign(page, right.x, right.y);
    await expect(game).toHaveAttribute('data-story-star', '2/5', { timeout: waitFor(30_000) });

    // Beat 3: pick up the fallen star.
    await tapDesign(page, spots['star-drop']!.x, spots['star-drop']!.y);
    await expect(game).toHaveAttribute('data-story-star', '3/5');
    await expect(game).toHaveAttribute('data-story-carry', 'lantern.story.star');

    // Beat 4: send the star back up on the rainbow kite tether.
    await tapDesign(page, spots['rainbow-kite']!.x, spots['rainbow-kite']!.y);
    await expect(game).toHaveAttribute('data-story-star', '4/5');
    await expect(game).toHaveAttribute('data-story-carry', '');

    // Beat 5: return to Puff for twinkle thank-you + keepsake sticker.
    await tapDesign(page, spots.puff!.x, spots.puff!.y);
    await expect(game).toHaveAttribute('data-story-star', '5/5:kept');
    expect(errors).toEqual([]);
  });
});
