import { expect, test, waitFor } from './test';
import { expectScene, openMap, tapDesign, tapMapPlace, walkToZone } from './helpers';
import { answerCard } from './lantern-helpers';
import { CLAY_HUT_OPEN } from '../../src/core/lantern/clay';
import { PAINTED_PLACES } from '../../src/core/lantern/places';

/*
 * The Riverbank Clay Hut is closed until its revamp (founder, 12-22; triage t-073): its sign does not
 * stand in Picture Pond, and a tap where it stood opens nothing. When CLAY_HUT_OPEN goes back to true
 * this file goes, and the hut gets a spec of its own.
 */
test.use({ viewport: { width: 1024, height: 768 } });

/** The painted way back out of a room. */
const archIn = (id: string) => PAINTED_PLACES.find((p) => p.id === id)!.arch!;

test('Picture Pond has no Clay Hut sign, and a tap where it stood opens nothing', async ({ page }) => {
  test.slow();
  expect(CLAY_HUT_OPEN).toBe(false);
  await page.goto('./?look=lantern');
  const game = page.locator('#game');
  await expectScene(page, 'home');
  await openMap(page);
  await tapMapPlace(page, 'words');
  await expect(game).toHaveAttribute('data-card', 'words', { timeout: waitFor(30_000) });
  await answerCard(page, 'go');
  // Picture Pond is behind the schoolhouse's sign, through the small arch in the Word Tree library (ow-06).
  await expectScene(page, 'world:letters:word-tree');
  await expect(game).toHaveAttribute('data-place', 'word-tree-library');
  await walkToZone(page, 'world:letters:picture-pond', archIn('word-tree-library'));
  await expect(game).toHaveAttribute('data-place', 'picture-pond-clearing', { timeout: waitFor(15_000) });
  // Where the sign stood (src/scenes/lantern/studioSigns.ts, `clay`): on the far bank, between the bubble and the lily pad.
  await tapDesign(page, 680, 255);
  await page.waitForTimeout(1500);
  await expect(page.getByRole('dialog', { name: 'Riverbank Clay Hut' })).toHaveCount(0);
  expect(await game.getAttribute('data-studio')).not.toBe('clay');
  await expectScene(page, 'world:letters:picture-pond');
});
