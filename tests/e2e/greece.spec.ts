import { expect, test } from './test';
import { GEO, geoDots } from '../../src/core/geography';
import { GREECE_SPOTS, GREECE_VILLAGE } from '../../src/core/villages/greece';
import { expectScene, openMap, recordSpeech, spoken, tapDesign } from './helpers';

test('opens the Greek village from Greece on the real-world map and explores landmarks and traditions', async ({ page }) => {
  await recordSpeech(page);
  await page.goto('./?globe=1');
  await expectScene(page, 'hub');
  await openMap(page);
  await tapDesign(page, GEO.open.x, GEO.open.y);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-geo', '1');

  const greece = geoDots().find((d) => d.id === 'greece');
  if (!greece) throw new Error('greece missing');
  await tapDesign(page, greece.x, greece.y);
  await expect(game).toHaveAttribute('data-geo-place', 'greece');

  // Visit the Greek village via the glowing portal button
  await tapDesign(page, GEO.visit.x, GEO.visit.y);
  await expect(game).toHaveAttribute('data-village', 'greece');
  await expect.poll(() => spoken(page)).toContain('Yassas! Welcome to Greece by the blue sea! Here is the flag and warm spanakopita.');

  // Tap the Greek Orthodox church landmark
  const church = GREECE_SPOTS.find((s) => s.id === 'orthodox-church');
  if (!church) throw new Error('orthodox-church missing');
  await tapDesign(page, church.x, church.y);
  await expect(game).toHaveAttribute('data-village-spot', 'orthodox-church');
  await expect.poll(() => spoken(page)).toContain('This is a Greek Orthodox church. People come here to light a candle, sing hymns, and pray.');

  // Tap the Pascha tradition
  const pascha = GREECE_SPOTS.find((s) => s.id === 'pascha');
  if (!pascha) throw new Error('pascha missing');
  await tapDesign(page, pascha.x, pascha.y);
  await expect(game).toHaveAttribute('data-village-spot', 'pascha');
  await expect.poll(() => spoken(page)).toContain('At Greek Orthodox Easter, called Pascha, families dye eggs red and gently tap them together.');

  // Close back to the real-world map
  await tapDesign(page, GREECE_VILLAGE.close.x, GREECE_VILLAGE.close.y);
  await expect(game).toHaveAttribute('data-village', 'none');
  await expect(game).toHaveAttribute('data-geo', '1');
});
