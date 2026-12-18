import { expect, test } from './test';
import { enterPlace, expectScene, recordSpeech, spoken, tapDesign } from './helpers';

test.use({ pinLook: null, viewport: { width: 1024, height: 768 } });
test('Cloud Meadow Glasshouse guides, plays and saves at iPad Mini size', async ({ page }) => {
  await recordSpeech(page);
  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, 'calm');
  await tapDesign(page, 600, 206);
  const studio = page.getByRole('dialog', { name: 'Cloud Meadow Glasshouse' });
  await expect(studio).toBeVisible({ timeout: 15000 });
  const tile = (name: string) => studio.getByRole('button', { name, exact: true });
  await expect.poll(async () => (await spoken(page)).join(' ')).toContain('pebbles');
  await tile('pine').tap();
  await expect(studio).toHaveAttribute('data-goal', 'pebbles');
  for (const piece of ['pebbles', 'soil', 'moss', 'flower', 'cactus', 'pine', 'shell']) {
    await expect(studio).toHaveAttribute('data-goal', piece);
    await tile(piece).tap();
  }
  await expect(studio).toHaveAttribute('data-goal', 'free');
  for (const button of await studio.getByRole('button').all()) {
    const box = (await button.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(88);
  }
  await tile('mushroom').tap();
  await tile('star').dragTo(studio.locator('.dome'));
  await tile('puff').tap();
  await studio.locator('.dome').tap();
  await tile('Close').tap();
  await expect(studio).toHaveCount(0);
  await page.reload();
  await expectScene(page, 'hub');
  await enterPlace(page, 'calm');
  await tapDesign(page, 600, 206);
  await expect(studio).toHaveAttribute('data-goal', 'free', { timeout: 15000 });
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0].globe);
  expect(save.garden.map((i: { piece: string }) => i.piece)).toEqual(['mushroom', 'star', 'puff']);
  await tile('Undo').tap();
  await tile('Switch game').tap();
  await expect(studio).toHaveAttribute('data-goal', 'pebbles');
});
