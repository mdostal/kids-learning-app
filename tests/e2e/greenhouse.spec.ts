import { expect, test, waitFor, type Page } from './test';
import { expectScene, openMap, recordSpeech, spoken, tapDesign, tapMapPlace, welcomed } from './helpers';
import { answerCard } from './lantern-helpers';
import { paintedPlace } from '../../src/core/lantern/places';

/*
 * PANT-2834 (docs/plan/garden-greenhouse.md): the Garden Greenhouse & Pollinator Patch opens
 * from the Sunny South Greenhouse sign on the Sprout Patch potting shed's wall. Guided Light
 * (grow a seed to a bloom by counting drops and sunbeams, then find the stages by name),
 * Guided Deeper (sun or shade, wet or dry soil, for each pollinator's flower), then a free
 * garden that is kept for the child.
 */
test.use({ viewport: { width: 1024, height: 768 } });

async function openGreenhouse(page: Page) {
  const game = page.locator('#game');
  await expectScene(page, 'home');
  await openMap(page);
  await tapMapPlace(page, 'letters');
  await expect(game).toHaveAttribute('data-card', 'letters', { timeout: waitFor(30_000) });
  await answerCard(page, 'go');
  await expectScene(page, 'world:letters');
  await welcomed(page);
  // Lantern uses the Reading Cabin archway instead of the standard next arrow.
  const arch = paintedPlace('letters', 'main')!.wayOn!;
  await tapDesign(page, arch.x, arch.y);
  await expectScene(page, 'world:letters:sprout-patch');
  await welcomed(page);
  await expect(game).toHaveAttribute('data-place', 'sprout-patch-shed');
  const greenhouse = page.getByRole('dialog', { name: 'Garden Greenhouse' });
  // A tap that lands while the guide is still walking in is ignored: tap until the greenhouse opens.
  await expect(async () => {
    if (!(await greenhouse.isVisible())) await tapDesign(page, 560, 170);
    await expect(greenhouse).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: waitFor(20_000) });
  return greenhouse;
}

test('grow a seed to a bloom, name the stages, bring each pollinator, then garden freely', async ({ page }) => {
  test.slow();
  await recordSpeech(page);
  await page.goto('./?look=lantern');
  const greenhouse = await openGreenhouse(page);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-studio', 'greenhouse');
  const button = (name: string) => greenhouse.getByRole('button', { name, exact: true });
  const heard = async (words: string) => expect.poll(async () => (await spoken(page)).join(' '), { timeout: waitFor(15_000) }).toContain(words);
  await heard('Drop the seed into the pot');
  await expect(greenhouse).toHaveAttribute('data-stage', 'light');

  // Guided Light: the seed goes in by drag, then the drops and sunbeams are counted out loud.
  await button('seed packet').dragTo(button('pot 1'));
  await expect(greenhouse).toHaveAttribute('data-lesson', '1');
  // A wrong tool only repeats the cue.
  await button('sunbeam').tap();
  await expect(greenhouse).toHaveAttribute('data-lesson', '1');
  for (let i = 0; i < 3; i++) await button('watering can').tap();
  await heard('three!');
  await expect(greenhouse).toHaveAttribute('data-lesson', '2');
  for (const [tool, count] of [['sunbeam', 2], ['watering can', 2], ['sunbeam', 4]] as const)
    for (let i = 0; i < count; i++) await button(tool).tap();
  await heard('Seed, sprout, stem, bud, and bloom');
  await expect(greenhouse.locator('.pot:visible .visitor')).toHaveAttribute('data-who', 'bumblebee');
  await expect(greenhouse).toHaveAttribute('data-lesson', '5');
  await greenhouse.evaluate(el => {
    el.addEventListener('click', () => {
      el.dataset.demo = String(el.querySelector('[aria-label="sprout"]')!.getAnimations().length);
    }, { once: true });
  });
  await button('Help').tap();
  await expect(greenhouse).toHaveAttribute('data-demo', '1');
  for (const stage of ['sprout', 'bud', 'seed']) await button(stage).tap();
  await expect(greenhouse).toHaveAttribute('data-stage', 'free');
  await heard('Now the garden is yours');

  // Guided Deeper: sun or shade first, then wet or dry soil, and the flower's visitor comes.
  await button('Guided play').tap();
  await expect(greenhouse).toHaveAttribute('data-stage', 'deeper');
  await button('shady corner').tap();
  await expect(greenhouse).toHaveAttribute('data-light', '');
  for (const [light, soil] of [['sunny shelf', 'dry soil'], ['shady corner', 'wet soil'], ['sunny shelf', 'wet soil']]) {
    await button(light).tap();
    await button(soil).tap();
  }
  await expect(greenhouse).toHaveAttribute('data-stage', 'free');
  await heard('An orange butterfly came to visit');
  await heard('Every friend found its flower');

  // Free play: every button fits the tablet and is big enough for a small finger.
  expect(await greenhouse.locator('button:not([hidden])').evaluateAll(bs => bs.every(b => {
    const r = b.getBoundingClientRect();
    return r.width >= 88 && r.height >= 88 && r.bottom <= innerHeight && r.right <= innerWidth;
  }))).toBe(true);
  await button('moonflower seeds').dragTo(button('pot 2'));
  for (let i = 0; i < 4; i++) await button(i % 2 ? 'sunbeam' : 'watering can').dragTo(greenhouse.locator('.pot').nth(1));
  await expect(greenhouse.locator('.pot').nth(1)).toHaveAttribute('data-plant', 'moonflower');
  await expect(greenhouse.locator('.pot').nth(1)).toHaveAttribute('data-stage', 'bloom');
  await heard('a soft little moth came to visit');
  await button('paint').tap();
  await greenhouse.locator('.pot').nth(2).tap();
  await expect(greenhouse.locator('.pot').nth(2)).toHaveAttribute('data-paint', 'pink');
  await button('Back').tap();
  await expect(greenhouse).toBeHidden();
  await expect(game).toHaveAttribute('data-studio', 'none');

  // The garden is kept for this child.
  await page.reload();
  const again = await openGreenhouse(page);
  await expect(again).toHaveAttribute('data-stage', 'deeper');
  await again.getByRole('button', { name: 'Free play', exact: true }).tap();
  await expect(again.locator('.pot').nth(1)).toHaveAttribute('data-plant', 'moonflower');
  await expect(again.locator('.pot').nth(2)).toHaveAttribute('data-paint', 'pink');
});
