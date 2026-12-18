import { expect, test } from './test';
import { GEO, geoDots } from '../../src/core/geography';
import { KOREA_SPOTS, KOREA_VILLAGE } from '../../src/core/villages/korea';
import { expectScene, openMap, recordSpeech, spoken, tapDesign } from './helpers';

test('opens the Korean village from Korea on the real-world map and explores landmarks and traditions', async ({ page }) => {
  await recordSpeech(page);
  await page.goto('./?globe=1');
  await expectScene(page, 'hub');
  await openMap(page);
  await tapDesign(page, GEO.open.x, GEO.open.y);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-geo', '1');

  const korea = geoDots().find((d) => d.id === 'korea');
  if (!korea) throw new Error('korea missing');
  await tapDesign(page, korea.x, korea.y);
  await expect(game).toHaveAttribute('data-geo-place', 'korea');

  await tapDesign(page, GEO.visit.x, GEO.visit.y);
  await expect(game).toHaveAttribute('data-village', 'korea');
  await expect.poll(() => spoken(page)).toContain('Welcome to Korea! Here is the flag, and a bowl of kimchi.');

  const bulguksa = KOREA_SPOTS.find((s) => s.id === 'bulguksa');
  if (!bulguksa) throw new Error('bulguksa missing');
  await tapDesign(page, bulguksa.x, bulguksa.y);
  await expect(game).toHaveAttribute('data-village-spot', 'bulguksa');
  await expect.poll(() => spoken(page)).toContain('Bulguksa is a mountain temple in Gyeongju. People come here to pray and enjoy the quiet.');

  const hangul = KOREA_SPOTS.find((s) => s.id === 'hangul');
  if (!hangul) throw new Error('hangul missing');
  await tapDesign(page, hangul.x, hangul.y);
  await expect(game).toHaveAttribute('data-village-spot', 'hangul');
  await expect.poll(() => spoken(page)).toContain('Hangul is the Korean alphabet. King Sejong helped make it so everyone could learn to read.');

  await tapDesign(page, KOREA_VILLAGE.close.x, KOREA_VILLAGE.close.y);
  await expect(game).toHaveAttribute('data-village', 'none');
  await expect(game).toHaveAttribute('data-geo', '1');
});
