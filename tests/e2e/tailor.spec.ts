import { expect, test, waitFor } from './test';
import { expectScene, recordSpeech, spoken, tapDesign, welcomed } from './helpers';
import { answerCard, tapSign } from './lantern-helpers';
import { paintedPlace } from '../../src/core/lantern/places';

test.use({ pinLook: null, viewport: { width: 1024, height: 768 } });

test('the toy box teaches two orders then a free buddy follows on reload', async ({ page }) => {
  test.slow();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await recordSpeech(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({
      v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: 'house' }],
    }));
  });
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await tapSign(page, 'house');
  await answerCard(page, 'go');
  await expectScene(page, 'world:house');
  await welcomed(page);
  const box = paintedPlace('house', 'main')!.props!['toy-box'];
  const room = page.locator('.tailor');
  const tap = (name: string) => room.getByLabel(name, { exact: true }).tap();
  await tapDesign(page, box.x, box.y);
  await expect(room).toHaveAttribute('data-mode', 'light', { timeout: waitFor(15000) });
  expect(await room.locator('button').evaluateAll(nodes => nodes.every(n => {
    const b = n.getBoundingClientRect();
    return b.width >= 88 && b.height >= 88 && b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth;
  }))).toBe(true);
  await tap('Help');
  await expect(room.locator('[data-guide]')).toBeVisible();
  await tap('Free play');
  await expect(room).toHaveAttribute('data-mode', 'free');
  await tap('Free play');
  await tap('Stitch');
  await expect(room).toHaveAttribute('data-mode', 'light');
  await room.getByLabel('bunny').dragTo(room.locator('section > canvas'));
  await tap('cross');
  await tap('Stitch');
  await expect(room).toHaveAttribute('data-mode', 'deep');
  expect((await spoken(page)).join(' ')).toContain('green fleece, leaf ears and a spotted belly');
  for (const name of ['spots','leaf','fleece','Stitch']) await tap(name);
  await expect(room).toHaveAttribute('data-mode', 'free');
  for (const name of ['tall','felt','fox','stripes','flower','cherry','Stitch']) await tap(name);
  const speech = (await spoken(page)).join(' ');
  expect(speech).toContain('Two matching fox ears.');
  expect(speech).toContain('A wooden heart made of cherry.');
  await tap('Back');
  await expect(page.locator('#game')).toHaveAttribute('data-buddy', 'tailored');
  await page.reload();
  await expectScene(page, 'home');
  await expect(page.locator('#game')).toHaveAttribute('data-buddy', 'tailored');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0].tailor)).toEqual({
    pattern: { body: 'tall', fur: 'felt', ears: 'fox', belly: 'stripes', cheeks: 'flower', heart: 'cherry' },
    following: true, goals: 2,
  });
  expect(errors).toEqual([]);
});
