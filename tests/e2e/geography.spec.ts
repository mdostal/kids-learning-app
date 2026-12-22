import { expect, test } from './test';
import { GEO, geoDots } from '../../src/core/geography';
import { expectScene, openMap, recordSpeech, spoken, tapDesign } from './helpers';

test('the real-world map opens from the picture map and names a country', async ({ page }) => {
  await recordSpeech(page);
  await page.goto('./?globe=1');
  await expectScene(page, 'hub');
  await openMap(page);
  await tapDesign(page, GEO.open.x, GEO.open.y);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-geo', '1');
  await expect.poll(() => spoken(page)).toContain('This is the real world. Tap a country!');
  const japan = geoDots().find((d) => d.id === 'japan');
  if (!japan) throw new Error('japan missing');
  await tapDesign(page, japan.x, japan.y);
  await expect(game).toHaveAttribute('data-geo-place', 'japan');
  await expect.poll(() => spoken(page)).toContain('Japan is a country of islands in East Asia.');
  await tapDesign(page, GEO.close.x, GEO.close.y);
  await expect(game).toHaveAttribute('data-geo', '0');
  await expect(game).toHaveAttribute('data-map', '1');
});
