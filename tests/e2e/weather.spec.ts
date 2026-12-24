import { expect, test, waitFor, type Page } from './test';
import { expectScene, openMap, recordSpeech, spoken, tapDesign, tapMapPlace } from './helpers';
import { answerCard } from './lantern-helpers';
import { studioOpen } from '../../src/core/lantern/studios';

/*
 * PANT-2844 (docs/plan/weather-conductor.md): the Sky Deck weather conductor opens from the
 * rainbow sign at the top middle of Cloud Meadow. The sky words, sun and rain make a
 * rainbow, then a free sky that is kept for the child.
 */
// Closed until its hands-on revamp (src/core/lantern/studios.ts): this spec runs again when the studio opens.
test.skip(!studioOpen('weather'), 'studio closed until its hands-on revamp');
test.use({ viewport: { width: 1024, height: 768 } });

async function openDeck(page: Page) {
  const game = page.locator('#game');
  await expectScene(page, 'home');
  await openMap(page);
  await tapMapPlace(page, 'calm');
  await expect(game).toHaveAttribute('data-card', 'calm', { timeout: waitFor(30_000) });
  await answerCard(page, 'go');
  await expectScene(page, 'world:calm');
  await expect(game).toHaveAttribute('data-place', 'cloud-meadow-sky');
  await tapDesign(page, 600, 195);
  const deck = page.getByRole('dialog', { name: 'Sky Deck Weather Conductor' });
  await expect(deck).toBeVisible({ timeout: waitFor(15_000) });
  return deck;
}

test('name the sky words, make a rainbow, then paint a free sky', async ({ page }) => {
  test.slow();
  await recordSpeech(page);
  await page.goto('./?look=lantern');
  const deck = await openDeck(page);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-studio', 'weather');
  const button = (name: string) => deck.getByRole('button', { name, exact: true });
  const sky = button('Sky');
  const heard = async (words: string) => expect.poll(async () => (await spoken(page)).join(' '), { timeout: waitFor(15_000) }).toContain(words);
  await heard('cumulus cloud');

  // The wrong word only repeats the cue; Help wiggles the right one.
  await button('sun').tap();
  await expect(deck).toHaveAttribute('data-lesson', 'words');
  await button('Help').tap();
  await expect(button('cumulus')).toHaveClass(/hint/);
  for (const w of ['cumulus', 'drizzle', 'flurry', 'breeze', 'aurora', 'sun']) await button(w).tap();

  // Cause and effect: sun and rain make a rainbow.
  await heard('Add the sun');
  await button('sun').tap();
  await expect(sky).toHaveAttribute('data-rainbow', 'true');
  await heard('make a rainbow');
  await button('breeze').tap();
  await button('flurry').tap();
  await heard('whole sky is yours');
  await expect(deck).toHaveAttribute('data-lesson', 'free');

  // Free play: every control is a big target on the tablet.
  expect(await deck.locator('button:not([hidden])').evaluateAll(bs => bs.every(b => {
    const r = b.getBoundingClientRect();
    return r.width >= 88 && r.height >= 88 && r.bottom <= innerHeight && r.right <= innerWidth;
  }))).toBe(true);
  await button('flurry').tap();
  await button('heart cloud').tap();
  await button('frost').tap();
  await sky.tap({ position: { x: 120, y: 60 } });
  await expect(sky.locator('.sparks i')).toHaveCount(1);
  await button('Sky show').tap();
  await heard('sky show');
  await button('Back').tap();
  await expect(deck).toBeHidden();
  await expect(game).toHaveAttribute('data-studio', 'none');
  await expect(game).toHaveAttribute('data-muted', '0');

  // The sky is kept for this child.
  await page.reload();
  const again = await openDeck(page);
  await again.getByRole('button', { name: 'Free play', exact: true }).tap();
  await expect(again.getByRole('button', { name: 'Sky', exact: true }).locator('.sparks i')).toHaveCount(1);
});
