import { expect, test } from './test';
import { GEO, geoDots } from '../../src/core/geography';
import { FINLAND_SPOTS, FINLAND_VILLAGE } from '../../src/core/villages/finland';
import { expectScene, openMap, recordSpeech, spoken, tapDesign } from './helpers';

test('opens the Finnish village from Finland on the real-world map', async ({ page }) => {
  await recordSpeech(page);
  await page.goto('./?globe=1');
  await expectScene(page, 'hub');
  await openMap(page);
  await tapDesign(page, GEO.open.x, GEO.open.y);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-geo', '1');

  const finland = geoDots().find((d) => d.id === 'finland');
  if (!finland) throw new Error('finland missing');
  await tapDesign(page, finland.x, finland.y);
  await expect(game).toHaveAttribute('data-geo-place', 'finland');

  await tapDesign(page, GEO.visit.x, GEO.visit.y);
  await expect(game).toHaveAttribute('data-village', 'finland');
  await expect
    .poll(() => spoken(page))
    .toContain('Welcome to Finland! Here is the flag, blue like the lakes and white like the snow, and a Karelian pasty.');

  const church = FINLAND_SPOTS.find((s) => s.id === 'church');
  if (!church) throw new Error('church missing');
  await tapDesign(page, church.x, church.y);
  await expect(game).toHaveAttribute('data-village-spot', 'church');
  await expect
    .poll(() => spoken(page))
    .toContain('Petäjävesi Old Church is a wooden church in central Finland, built of logs. People come here in the summer.');

  const mid = FINLAND_SPOTS.find((s) => s.id === 'juhannus');
  if (!mid) throw new Error('juhannus missing');
  await tapDesign(page, mid.x, mid.y);
  await expect(game).toHaveAttribute('data-village-spot', 'juhannus');
  await expect.poll(() => spoken(page)).toContain('At Juhannus, midsummer, people light a bonfire by the water.');

  await tapDesign(page, FINLAND_VILLAGE.close.x, FINLAND_VILLAGE.close.y);
  await expect(game).toHaveAttribute('data-village', 'none');
  await expect(game).toHaveAttribute('data-geo', '1');
});
