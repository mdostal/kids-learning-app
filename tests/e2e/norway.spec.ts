import { expect, test } from './test';
import { GEO, geoDots } from '../../src/core/geography';
import { NORWAY_SPOTS, NORWAY_VILLAGE } from '../../src/core/villages/norway';
import { expectScene, openMap, recordSpeech, spoken, tapDesign } from './helpers';

test('opens the Norwegian village from Norway on the real-world map', async ({ page }) => {
  await recordSpeech(page);
  await page.goto('./?globe=1');
  await expectScene(page, 'hub');
  await openMap(page);
  await tapDesign(page, GEO.open.x, GEO.open.y);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-geo', '1');

  const norway = geoDots().find((d) => d.id === 'norway');
  if (!norway) throw new Error('norway missing');
  await tapDesign(page, norway.x, norway.y);
  await expect(game).toHaveAttribute('data-geo-place', 'norway');

  await tapDesign(page, GEO.visit.x, GEO.visit.y);
  await expect(game).toHaveAttribute('data-village', 'norway');
  await expect.poll(() => spoken(page)).toContain('Welcome to Norway! Here is the flag, and a waffle for the national day.');

  const stave = NORWAY_SPOTS.find((s) => s.id === 'stave');
  if (!stave) throw new Error('stave missing');
  await tapDesign(page, stave.x, stave.y);
  await expect(game).toHaveAttribute('data-village-spot', 'stave');
  await expect
    .poll(() => spoken(page))
    .toContain('Urnes Stave Church is a wooden church by the Sognefjord. People still come for some weddings.');

  const may = NORWAY_SPOTS.find((s) => s.id === 'may17');
  if (!may) throw new Error('may17 missing');
  await tapDesign(page, may.x, may.y);
  await expect(game).toHaveAttribute('data-village-spot', 'may17');
  await expect
    .poll(() => spoken(page))
    .toContain("On 17 May, Norway's Constitution Day, children walk in parades through their towns.");

  await tapDesign(page, NORWAY_VILLAGE.close.x, NORWAY_VILLAGE.close.y);
  await expect(game).toHaveAttribute('data-village', 'none');
  await expect(game).toHaveAttribute('data-geo', '1');
});
