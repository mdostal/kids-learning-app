import { expect, test } from './test';
import { expectScene, recordSpeech, spoken, tapDesign } from './helpers';
import { mapSettled } from './lantern-helpers';
import { TEA_PICNIC_ERRAND } from '../../src/core/lantern/errands';
import { toScreen } from '../../src/core/lantern/homeMap';

test.use({ pinLook: null, viewport: { width: 1024, height: 768 } });

test('host a party from the owl blanket and revisit the saved cloth', async ({ page }) => {
  await recordSpeech(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({
      v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: 'northTrail',
        errands: { 'tea-picnic': { step: 4, done: false } } }],
    }));
  });
  await page.goto('./?look=lantern');
  const game = page.locator('#game');
  const room = page.getByRole('dialog', { name: 'Pine-Needle Picnic Glade' });
  const button = (name: string) => room.getByRole('button', { name, exact: true });
  const blanket = async () => {
    await expectScene(page, 'home');
    await mapSettled(page);
    const at = toScreen(TEA_PICNIC_ERRAND.spots.find(s => s.kind === 'teapot')!.at);
    await tapDesign(page, at.x - Number(await game.getAttribute('data-cam-x')), at.y - 16 - Number(await game.getAttribute('data-cam-y')));
  };
  await blanket();
  await expect(game).toHaveAttribute('data-errands', 'tea-picnic:done');
  await blanket();
  await expect(room).toBeVisible();
  await expect.poll(async () => (await spoken(page)).join(' ')).toContain('one cup');
  // A software WebGL frame can outlast the demo. Observe it in the same click.
  await room.evaluate(el => {
    el.addEventListener('click', () => {
      const cup = el.querySelector('[aria-label="cup"]')!;
      el.dataset.demo = String(cup.getAnimations().length);
    }, { once: true });
  });
  await button('Help').tap();
  await expect(room).toHaveAttribute('data-demo', '1');
  await expect(game).toHaveAttribute('data-muted', '0');
  await button('Free play').tap();
  expect(await room.locator('button').evaluateAll(bs => bs.every(b => {
    const r = b.getBoundingClientRect();
    return r.width >= 88 && r.height >= 88 && r.bottom <= innerHeight && r.right <= innerWidth;
  }))).toBe(true);
  await button('teapot').tap();
  await button('pip').tap();
  await expect(button('pip')).toContainText('♨️');
  await button('tart').dragTo(button('puff'));
  await expect(button('puff')).toContainText('😋');
  await expect.poll(async () => (await spoken(page)).join(' ')).toContain('puff says');
  await button('Tablecloth').tap();
  await button('Guided play').tap();
  await button('cup').dragTo(button('pip'));
  await expect(button('pip')).not.toHaveClass(/hint/);
  await button('Back').tap();
  await expect(game).toHaveAttribute('data-picnic-cloth', 'star');
  await page.reload();
  await blanket();
  await expect(room).toHaveAttribute('data-cloth', 'star');
  await button('Back').tap();
});
