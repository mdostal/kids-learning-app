import { expect, test, waitFor, type Page } from './test';
import { expectScene, recordSpeech, spoken, tapDesign } from './helpers';
import { answerCard, tapSign } from './lantern-helpers';
import { paintedPlace } from '../../src/core/lantern/places';

/*
 * The Plushie Salon (PANT-2832): opened from its mirror on the Dress-up House wall. The first
 * lesson teaches the grooming words, free play paints any nail, and the free-play look is
 * saved for the next visit.
 */

test.use({ pinLook: null, viewport: { width: 1024, height: 768 } });

async function intoHouse(page: Page): Promise<void> {
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await tapSign(page, 'house');
  await answerCard(page, 'go');
  await expectScene(page, 'world:house');
  await expect(page.locator('#game')).toHaveAttribute('data-place', 'dress-up-house');
}

/** Tap the salon mirror (the guide walks to it first) until the salon opens. */
async function openSalon(page: Page): Promise<void> {
  const at = paintedPlace('house', 'main')!.props!.salon!;
  const room = page.getByRole('dialog', { name: 'Plushie Salon' });
  await expect(async () => {
    if (!(await room.isVisible())) await tapDesign(page, at.x, at.y);
    await expect(room).toBeVisible({ timeout: 8_000 });
  }).toPass({ timeout: waitFor(45_000) });
}

test('learn the grooming words, paint in free play and find the look saved', async ({ page }) => {
  await recordSpeech(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({
      v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: 'house' }],
    }));
  });
  await intoHouse(page);
  await openSalon(page);
  const room = page.getByRole('dialog', { name: 'Plushie Salon' });
  const button = (name: string) => room.getByRole('button', { name, exact: true });
  await expect(room).toHaveAttribute('data-request', 'words');
  await expect.poll(async () => (await spoken(page)).join(' ')).toContain('Find the comb');
  expect(await room.locator('button:visible').evaluateAll(bs => bs.every(b => {
    const r = b.getBoundingClientRect();
    return r.width >= 64 && r.height >= 64 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1;
  }))).toBe(true);

  // The wrong tool does nothing; the right ones, dragged or tapped, teach each word in turn.
  await button('glitter').tap();
  await expect(room.locator('.hair')).toHaveAttribute('data-style', 'fluffy');
  await button('comb').dragTo(button('pip'));
  await expect(room.locator('.hair')).toHaveAttribute('data-style', 'combed');
  await button('braid').tap();
  await button('curl').tap();
  await button('polish').tap();
  await button('clip').tap();
  await expect(room).toHaveAttribute('data-request', 'pattern');
  await expect(room.getByRole('button', { name: 'left paw nail 5' })).toHaveClass(/hint/);

  await button('Free play').tap();
  await expect(room).toHaveAttribute('data-request', 'free');
  await button('Polka dots').tap();
  await button('green').tap();
  await button('right paw nail 1').tap();
  await expect(button('right paw nail 1')).toHaveAttribute('data-color', 'green');
  await expect(button('right paw nail 1')).toHaveAttribute('data-art', 'dots');
  await button('sticker').tap();
  await button('Photo').tap();
  await expect(room).toHaveAttribute('data-photo', 'pip');
  await button('Back').tap();
  await expect(room).toBeHidden();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0].salon);
  expect(saved).toMatchObject({ step: 1, look: { friend: 'pip', cheeks: 1 } });
  expect(saved.look.paws[1][0]).toEqual({ color: 'green', art: 'dots' });

  await intoHouse(page);
  await openSalon(page);
  await expect(room).toHaveAttribute('data-request', 'pattern');
  await button('Free play').tap();
  await expect(button('right paw nail 1')).toHaveAttribute('data-color', 'green');
  await button('Back').tap();
});
