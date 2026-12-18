import { expect, test } from './test';
import { GEO, geoDots } from '../../src/core/geography';
import { DIWALI_GAME_LAYOUT, DIWALI_SPOTS, DIWALI_VILLAGE } from '../../src/core/villages/diwali';
import { expectScene, openMap, recordSpeech, spoken, tapDesign } from './helpers';

test('opens the Diwali place from India and plays the lamp count', async ({ page }) => {
  await recordSpeech(page);
  await page.goto('./?globe=1');
  await expectScene(page, 'hub');
  await openMap(page);
  await tapDesign(page, GEO.open.x, GEO.open.y);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-geo', '1');

  const india = geoDots().find((d) => d.id === 'india');
  if (!india) throw new Error('india missing');
  await tapDesign(page, india.x, india.y);
  await expect(game).toHaveAttribute('data-geo-place', 'india');
  await tapDesign(page, GEO.visit.x, GEO.visit.y);
  await expect(game).toHaveAttribute('data-village', 'diwali');
  await expect.poll(() => spoken(page)).toContain('Welcome to Diwali, the festival of lights! People light little clay lamps.');

  const mandir = DIWALI_SPOTS.find((s) => s.id === 'mandir');
  if (!mandir) throw new Error('mandir missing');
  await tapDesign(page, mandir.x, mandir.y);
  await expect(game).toHaveAttribute('data-village-spot', 'mandir');
  await expect.poll(() => spoken(page)).toContain('This is a mandir, a Hindu temple. People come here to pray.');

  const count = DIWALI_SPOTS.find((s) => s.id === 'count');
  if (!count) throw new Error('count missing');
  await tapDesign(page, count.x, count.y);
  await expect(game).toHaveAttribute('data-village-game', 'count');
  const three = DIWALI_GAME_LAYOUT.count.find((c) => c.n === 3);
  if (!three) throw new Error('three missing');
  await tapDesign(page, three.x, three.y);
  await expect(game).toHaveAttribute('data-village-game', 'done');
  await expect.poll(() => spoken(page)).toContain('Three lamps! A row of lights.');

  await tapDesign(page, DIWALI_VILLAGE.close.x, DIWALI_VILLAGE.close.y);
  await expect(game).toHaveAttribute('data-village', 'none');
  await expect(game).toHaveAttribute('data-geo', '1');
});
