import { expect, test } from './test';
import { GEO, geoDots } from '../../src/core/geography';
import { ITALY_SPOTS, ITALY_VILLAGE } from '../../src/core/villages/italy';
import { expectScene, openMap, recordSpeech, spoken, tapDesign } from './helpers';

test('opens the Italian and Sicilian village from Italy on the real-world map and explores landmarks and customs', async ({ page }) => {
  await recordSpeech(page);
  await page.goto('./?globe=1');
  await expectScene(page, 'hub');
  await openMap(page);
  await tapDesign(page, GEO.open.x, GEO.open.y);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-geo', '1');

  const italy = geoDots().find((d) => d.id === 'italy');
  if (!italy) throw new Error('italy missing');
  await tapDesign(page, italy.x, italy.y);
  await expect(game).toHaveAttribute('data-geo-place', 'italy');

  // Visit the Italian & Sicilian village via the glowing portal button
  await tapDesign(page, GEO.visit.x, GEO.visit.y);
  await expect(game).toHaveAttribute('data-village', 'italy');
  await expect.poll(() => spoken(page)).toContain('Ciao! Welcome to Italy and the island of Sicily! Here is the flag and warm pizza.');

  // Tap a mainland Italy landmark (Colosseum)
  const colosseum = ITALY_SPOTS.find((s) => s.id === 'colosseum');
  if (!colosseum) throw new Error('colosseum missing');
  await tapDesign(page, colosseum.x, colosseum.y);
  await expect(game).toHaveAttribute('data-village-spot', 'colosseum');
  await expect.poll(() => spoken(page)).toContain('This is the Colosseum in Rome, a giant round stone arena built nearly two thousand years ago.');

  // Tap a Sicily landmark (Mount Etna)
  const etna = ITALY_SPOTS.find((s) => s.id === 'etna');
  if (!etna) throw new Error('etna missing');
  await tapDesign(page, etna.x, etna.y);
  await expect(game).toHaveAttribute('data-village-spot', 'etna');
  await expect.poll(() => spoken(page)).toContain('On the island of Sicily rises Mount Etna, one of the tallest active volcanoes in Europe.');

  // Tap a Sicilian tradition (carretto)
  const carretto = ITALY_SPOTS.find((s) => s.id === 'carretto');
  if (!carretto) throw new Error('carretto missing');
  await tapDesign(page, carretto.x, carretto.y);
  await expect(game).toHaveAttribute('data-village-spot', 'carretto');
  await expect.poll(() => spoken(page)).toContain('In Sicily, artists paint wooden carts called carretti in bright colors with flowers and stories.');

  // Close back to the real-world map
  await tapDesign(page, ITALY_VILLAGE.close.x, ITALY_VILLAGE.close.y);
  await expect(game).toHaveAttribute('data-village', 'none');
  await expect(game).toHaveAttribute('data-geo', '1');
});
