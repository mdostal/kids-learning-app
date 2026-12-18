import { expect, test, waitFor } from './test';
import { expectScene, recordSpeech, spoken, tapDesign } from './helpers';
import { answerCard, tapSign } from './lantern-helpers';

test.use({ pinLook: null, viewport: { width: 1024, height: 768 } });

test('Meadow Care Cottage speaks, accepts taps and drops, and saves a star', async ({ page }) => {
  await recordSpeech(page);
  await page.addInitScript(() => {
    localStorage.setItem('kla.progress', JSON.stringify({
      v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: 'house' }],
    }));
  });
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await tapSign(page, 'house');
  await answerCard(page, 'go');
  await expectScene(page, 'world:house');
  const room = page.getByRole('dialog', { name: 'Meadow Care Cottage' });
  await expect(async () => {
    if (!(await room.isVisible())) await tapDesign(page, 160, 157);
    await expect(room).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: waitFor(10000) });
  const button = (name: string) => room.getByRole('button', { name, exact: true });
  await expect.poll(async () => (await spoken(page)).join(' ')).toContain('thermometer');
  expect(await room.locator('button').evaluateAll(bs => bs.every(b => b.getBoundingClientRect().width >= 88 && b.getBoundingClientRect().height >= 88))).toBe(true);
  await button('Help').tap();
  await button('Free play').tap();
  await button('Guided play').tap();
  await button('temperature').tap();
  await expect(button('blanket')).toHaveClass(/hint/);
  await button('blanket').dragTo(button('Hear clue'));
  await expect(button('Guided play')).toBeVisible();
  await button('star').tap();
  await expect(room.locator('.patch')).toHaveText('⭐');
  await button('Guided play').tap();
  await expect(button('thread')).toHaveClass(/hint/);
  await button('Back').tap();
  await expect(room).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0].clinicPatch)).toBe('star');
});
