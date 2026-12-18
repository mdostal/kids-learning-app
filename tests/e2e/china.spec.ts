import { expect, test } from './test';
import { GEO, geoDots } from '../../src/core/geography';
import { CHINA_SPOTS, CHINA_VILLAGE } from '../../src/core/villages/china';
import { expectScene, openMap, recordSpeech, spoken, tapDesign } from './helpers';

test('opens the Chinese village from China on the real-world map and explores landmarks and traditions', async ({ page }) => {
  await recordSpeech(page);
  await page.goto('./?globe=1');
  await expectScene(page, 'hub');
  await openMap(page);
  await tapDesign(page, GEO.open.x, GEO.open.y);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-geo', '1');

  const china = geoDots().find((d) => d.id === 'china');
  if (!china) throw new Error('china missing');
  await tapDesign(page, china.x, china.y);
  await expect(game).toHaveAttribute('data-geo-place', 'china');

  await tapDesign(page, GEO.visit.x, GEO.visit.y);
  await expect(game).toHaveAttribute('data-village', 'china');
  await expect.poll(() => spoken(page)).toContain('Welcome to China! Here is the flag, and a bowl of rice.');

  const temple = CHINA_SPOTS.find((s) => s.id === 'temple-of-heaven');
  if (!temple) throw new Error('temple-of-heaven missing');
  await tapDesign(page, temple.x, temple.y);
  await expect(game).toHaveAttribute('data-village-spot', 'temple-of-heaven');
  await expect.poll(() => spoken(page)).toContain('The Temple of Heaven is in Beijing. Emperors came here to pray for a good harvest.');

  const harvest = CHINA_SPOTS.find((s) => s.id === 'harvest');
  if (!harvest) throw new Error('harvest missing');
  await tapDesign(page, harvest.x, harvest.y);
  await expect(game).toHaveAttribute('data-village-spot', 'harvest');
  await expect.poll(() => spoken(page)).toContain('At the Temple of Heaven, an emperor prayed to heaven for a good harvest.');

  await tapDesign(page, CHINA_VILLAGE.close.x, CHINA_VILLAGE.close.y);
  await expect(game).toHaveAttribute('data-village', 'none');
  await expect(game).toHaveAttribute('data-geo', '1');
});
