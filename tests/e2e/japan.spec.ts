import { expect, test } from './test';
import { GEO, geoDots } from '../../src/core/geography';
import { JAPAN_SPOTS, JAPAN_VILLAGE } from '../../src/core/villages/japan';
import { expectScene, openMap, recordSpeech, spoken, tapDesign } from './helpers';

test('opens the Japanese village from Japan on the real-world map and explores landmarks and traditions', async ({ page }) => {
  await recordSpeech(page);
  await page.goto('./?globe=1');
  await expectScene(page, 'hub');
  await openMap(page);
  await tapDesign(page, GEO.open.x, GEO.open.y);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-geo', '1');

  const japan = geoDots().find((d) => d.id === 'japan');
  if (!japan) throw new Error('japan missing');
  await tapDesign(page, japan.x, japan.y);
  await expect(game).toHaveAttribute('data-geo-place', 'japan');

  await tapDesign(page, GEO.visit.x, GEO.visit.y);
  await expect(game).toHaveAttribute('data-village', 'japan');
  await expect.poll(() => spoken(page)).toContain('Konnichiwa! Welcome to Japan! Here is the flag, and a warm rice ball.');

  const shrine = JAPAN_SPOTS.find((s) => s.id === 'shrine');
  if (!shrine) throw new Error('shrine missing');
  await tapDesign(page, shrine.x, shrine.y);
  await expect(game).toHaveAttribute('data-village-spot', 'shrine');
  await expect.poll(() => spoken(page)).toContain('A Shinto shrine has a red torii gate. People come here to pause and give thanks.');

  const greetings = JAPAN_SPOTS.find((s) => s.id === 'greetings');
  if (!greetings) throw new Error('greetings missing');
  await tapDesign(page, greetings.x, greetings.y);
  await expect(game).toHaveAttribute('data-village-spot', 'greetings');
  await expect.poll(() => spoken(page)).toContain('In Japan, people often bow gently and say Konnichiwa to greet each other.');

  await tapDesign(page, JAPAN_VILLAGE.close.x, JAPAN_VILLAGE.close.y);
  await expect(game).toHaveAttribute('data-village', 'none');
  await expect(game).toHaveAttribute('data-geo', '1');
});
