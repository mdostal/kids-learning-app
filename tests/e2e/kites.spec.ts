import { expect, test, waitFor, type Page } from './test';
import { expectScene, openMap, recordSpeech, spoken, tapDesign, tapMapPlace } from './helpers';
import { answerCard } from './lantern-helpers';
import { studioOpen } from '../../src/core/lantern/studios';

/*
 * PANT-2846 (docs/plan/kites.md): the Kite & Wind-Spinner Workshop opens from the sign on
 * Cloud Meadow's Breeze Ridge. The shapes lesson, then free play: build a dragon kite, fly it
 * and catch a bell. The free-play kite is kept for the child.
 */
// Closed until its hands-on revamp (src/core/lantern/studios.ts): this spec runs again when the studio opens.
test.skip(!studioOpen('kites'), 'studio closed until its hands-on revamp');
test.use({ viewport: { width: 1024, height: 768 } });

async function openWorkshop(page: Page) {
  const game = page.locator('#game');
  await expectScene(page, 'home');
  await openMap(page);
  await tapMapPlace(page, 'calm');
  await expect(game).toHaveAttribute('data-card', 'calm', { timeout: waitFor(30_000) });
  await answerCard(page, 'go');
  await expectScene(page, 'world:calm');
  await expect(game).toHaveAttribute('data-place', 'cloud-meadow-sky');
  await tapDesign(page, 900, 175);
  const workshop = page.getByRole('dialog', { name: 'Kite Workshop' });
  await expect(workshop).toBeVisible({ timeout: waitFor(15_000) });
  return workshop;
}

test('name the kite shapes, then build a dragon kite, fly it and catch a bell', async ({ page }) => {
  test.slow();
  await recordSpeech(page);
  await page.goto('./?look=lantern');
  const workshop = await openWorkshop(page);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-studio', 'kites');
  const button = (name: string) => workshop.getByRole('button', { name, exact: true });
  const heard = async (words: string) => expect.poll(async () => (await spoken(page)).join(' '), { timeout: waitFor(15_000) }).toContain(words);
  await heard('Find the diamond kite');

  // A wrong shape only repeats the cue; the right ones each get a little fact.
  await button('box').tap();
  await button('diamond').tap();
  await heard('four corners');
  await button('box').tap();
  await button('dragon').tap();
  await heard('Give it 2 bows');
  await button('bow').tap();
  await button('bow').tap();
  await heard('Give it 4 bows');

  // Free play: every control is a big target on the tablet.
  await button('Free play').tap();
  await heard('Free play!');
  async function checkTargets(count: number) {
    const controls = workshop.getByRole('button');
    await expect(controls).toHaveCount(count);
    for (const viewport of [{ width: 1180, height: 820 }, { width: 1024, height: 768 }]) {
      await page.setViewportSize(viewport);
      const failures = await controls.evaluateAll(buttons => buttons.flatMap(button => {
        const r = button.getBoundingClientRect();
        return r.width >= 88 && r.height >= 88 && r.top >= 0 && r.left >= 0
          && r.bottom <= innerHeight && r.right <= innerWidth
          ? [] : [{ name: button.ariaLabel, rect: r.toJSON() }];
      }));
      expect(failures, `Controls at ${viewport.width}×${viewport.height}`).toEqual([]);
    }
  }
  await checkTargets(18); // Five header buttons, two wings and eleven tools.
  await button('dragon').tap();
  await button('green').tap();
  await button('left wing').tap();
  await button('right wing').tap();
  await button('ribbon').tap();
  await button('bow').tap();
  await button('bow').tap();
  await expect(workshop.locator('.kite')).toHaveAttribute('data-flight', 'steady');
  await button('Fly').tap();
  await heard('Tap the sky');
  await checkTargets(20); // Four header buttons, fifteen cells and Land.
  await button('sky 2').tap();
  await heard('You caught a bell');
  await button('Land').tap();
  await button('Back').tap();
  await expect(workshop).toBeHidden();
  await expect(game).toHaveAttribute('data-studio', 'none');

  // The kite is kept for this child.
  await page.reload();
  const again = await openWorkshop(page);
  await again.getByRole('button', { name: 'Free play', exact: true }).tap();
  await expect(again.locator('.kite')).toHaveAttribute('data-shape', 'dragon');
  await expect(again.locator('.tail')).toHaveCount(2);
});
