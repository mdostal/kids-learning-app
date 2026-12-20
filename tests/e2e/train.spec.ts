import { expect, test, waitFor, type Page } from './test';
import { expectScene, openMap, recordSpeech, spoken, tapDesign, tapMapPlace } from './helpers';
import { answerCard } from './lantern-helpers';

/*
 * PANT-2831 (docs/plan/train-table.md): the Meadow Overlook train table opens from the sign at
 * the top left of Cloud Meadow. The loop lesson, the three-stop route with its switch, then a
 * free table that is kept for the child.
 */
test.use({ viewport: { width: 1024, height: 768 } });

async function openTable(page: Page) {
  const game = page.locator('#game');
  await expectScene(page, 'home');
  await openMap(page);
  await tapMapPlace(page, 'calm');
  await expect(game).toHaveAttribute('data-card', 'calm', { timeout: waitFor(30_000) });
  await answerCard(page, 'go');
  await expectScene(page, 'world:calm');
  await expect(game).toHaveAttribute('data-place', 'cloud-meadow-sky');
  await tapDesign(page, 200, 230);
  const table = page.getByRole('dialog', { name: 'Meadow Overlook Train Table' });
  await expect(table).toBeVisible({ timeout: waitFor(15_000) });
  return table;
}

test('lay the loop, route the train through the switch, then build freely', async ({ page }) => {
  test.slow();
  await recordSpeech(page);
  await page.goto('./?look=lantern');
  const table = await openTable(page);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-studio', 'train');
  const button = (name: string) => table.getByRole('button', { name, exact: true });
  const heard = async (words: string) => expect.poll(async () => (await spoken(page)).join(' '), { timeout: waitFor(15_000) }).toContain(words);
  await heard('straight piece');

  // The wrong piece only repeats the cue.
  await button('curve').tap();
  await button('grass 3 1').tap();
  await expect(button('grass 3 1')).toBeVisible();
  await expect(button('grass 3 1')).toHaveClass(/hint/);
  await button('straight').tap();
  await button('grass 3 1').tap();
  await expect(button('straight 3 1')).toBeVisible();
  await heard('turns right');
  await table.evaluate(el => {
    el.addEventListener('click', () => {
      // The hint also glows. Only the Help gesture moves the piece toward its gap.
      const animations = el.querySelector('[aria-label="curve"]')!.getAnimations();
      el.dataset.demo = String(animations.filter(({ effect }) =>
        effect instanceof KeyframeEffect && effect.getKeyframes().some(frame => 'translate' in frame)
      ).length);
    }, { once: true });
  });
  await button('Help').tap();
  await expect(table).toHaveAttribute('data-demo', '1');
  await button('curve').dragTo(button('grass 6 1'));
  await expect(button('curve 6 1')).toBeVisible();
  await heard('over the water');
  await button('bridge').tap();
  await button('river 4 3').tap();
  await heard('through the hill');
  await button('tunnel').tap();
  await button('hill 1 2').tap();
  await heard('loop is closed');

  // The route: Bakery to Reading Cabin, the switch, then Shell Shore.
  await heard('Reading Cabin');
  await expect(button('bakery 1 2')).toBeVisible();
  await button('straight').tap();
  await button('grass 2 2').tap();
  await button('straight').tap();
  await button('grass 3 2').tap();
  await heard('dead end');
  await button('switch 5 2').tap();
  await heard('turns to Shell Shore');
  await button('curve').tap();
  await button('grass 5 1').tap();
  await heard('no dead ends');
  await heard('Build your own railway');
  await expect(button('Guided play')).toBeVisible();

  // Free play: every control is a big target on the tablet.
  expect(await table.locator('button:not([hidden])').evaluateAll(bs => bs.every(b => {
    const r = b.getBoundingClientRect();
    return r.width >= 88 && r.height >= 88 && r.bottom <= innerHeight && r.right <= innerWidth;
  }))).toBe(true);
  await button('chime').tap();
  await button('grass 2 2').tap();
  await expect(button('chime 2 2')).toBeVisible();
  await button('Passenger').tap();
  await button('Whistle').tap();
  await heard('Here comes the train');
  await expect(table.locator('.engine')).toContainText('🧸');
  await button('Back').tap();
  await expect(table).toBeHidden();
  await expect(game).toHaveAttribute('data-studio', 'none');
  await expect(game).toHaveAttribute('data-muted', '0');

  // The table is kept for this child.
  await page.reload();
  const again = await openTable(page);
  await expect(again.getByRole('button', { name: 'chime 2 2', exact: true })).toBeVisible();
});
