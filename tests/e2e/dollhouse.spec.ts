import { expect, test, waitFor } from './test';
import { expectScene, recordSpeech, spoken, tapDesign } from './helpers';
import { answerCard, tapSign } from './lantern-helpers';

test.use({ pinLook: null, viewport: { width: 1024, height: 768 } });

test('Dollhouse Decorator: guided sorting and spatial words, free play opens, the house is kept', async ({ page }) => {
  test.setTimeout(waitFor(180_000)); // walks in, two guided goals, free play and two more goals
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
  const house = page.getByRole('dialog', { name: 'Dollhouse' });
  await expect(async () => {
    if (!(await house.isVisible())) await tapDesign(page, 645, 240);
    await expect(house).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: waitFor(15000) });
  await expect(page.locator('#game')).toHaveAttribute('data-dollhouse', 'open');
  const said = async () => (await spoken(page)).join(' ');
  const button = (name: string) => house.getByRole('button', { name, exact: true });
  const cell = (room: string, row: string, slot: number) => house.locator(`.cell[data-room="${room}"][data-row="${row}"][data-slot="${slot}"]`);
  const piece = (id: string) => house.locator(`.rack button[data-piece="${id}"]`);

  await expect.poll(said, { timeout: waitFor(10000) }).toContain('Find the room for sleeping');
  // No printed words: every visible control is a picture, and at least 88 CSS px.
  expect(await house.locator('button:visible').evaluateAll((bs) => bs.every((b) => {
    const r = b.getBoundingClientRect();
    return r.width >= 88 && r.height >= 88 && !/[a-z]{2}/i.test(b.textContent ?? '');
  }))).toBe(true);

  // A tap on the dialog stays in it: the game's mute button under Help must not hear it (the voice keeps talking).
  await button('Help').tap();
  await expect.poll(said).toContain('Watch! Pick a thing');
  await expect(piece('bed')).toHaveClass(/hint/);
  // Another piece names itself and goes back; no fail screen.
  await piece('lamp').tap();
  await cell('sleep', 'floor', 0).tap();
  await expect.poll(said).toContain('A lamp.');
  await expect(cell('sleep', 'floor', 0)).toHaveAttribute('data-filled', '');
  // The bed in the eating room bounces back and the sleeping room glows.
  await piece('bed').tap();
  await cell('eat', 'floor', 1).tap();
  await expect(house.locator('.room[data-room="sleep"]')).toHaveClass(/glow/);
  // A drag snaps to the slot under it.
  await piece('bed').dragTo(cell('sleep', 'floor', 1));
  await expect(cell('sleep', 'floor', 1)).toHaveAttribute('data-filled', 'bed');
  await expect.poll(said, { timeout: waitFor(5000) }).toContain('Where do the books go');
  await piece('bookshelf').tap();
  await button('read room').tap();
  // Two goals open free play by itself.
  await expect.poll(said, { timeout: waitFor(5000) }).toContain('Free play is open');
  await expect(button('Guided play')).toBeVisible();

  // Free play: anything anywhere, plush guests, wallpaper, day and night.
  await piece('bed').tap();
  await cell('sleep', 'floor', 0).tap();
  await house.locator('.rack button[data-friend="pip"]').dragTo(cell('sleep', 'floor', 0));
  await expect(cell('sleep', 'floor', 0)).toHaveAttribute('data-filled', 'bed pip');
  await expect.poll(said).toContain('nap time');
  await house.locator('.rack button[data-paper="checks"]').tap();
  await button('read room').tap();
  await expect(house.locator('.room[data-room="read"]')).toHaveClass(/paper-checks/);
  await button('Night').tap();
  await expect(house).toHaveClass(/night/);
  await button('Day').tap();

  // Back to guided: the next goal waits (the teapot), then a spatial word.
  await button('Guided play').tap();
  await expect(piece('teapot')).toHaveClass(/hint/);
  await piece('teapot').dragTo(button('eat room'));
  await expect.poll(said, { timeout: waitFor(5000) }).toContain('rug under the bed');
  await expect(cell('sleep', 'floor', 1)).toHaveClass(/locked/);
  await piece('rug').tap();
  await cell('sleep', 'floor', 0).tap();
  await expect(cell('sleep', 'floor', 1)).toHaveClass(/glow/);
  await cell('sleep', 'floor', 1).tap();
  await expect(cell('sleep', 'floor', 1)).toHaveAttribute('data-filled', 'rug bed');

  await button('Back').tap();
  await expect(house).toHaveCount(0);
  await expect(page.locator('#game')).toHaveAttribute('data-dollhouse', 'closed');
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0].dollhouse);
  expect(kept.sleep.floor[0]).toBe('bed');
  expect(kept.sleep.guest[0]).toBe('pip');
  expect(kept.read.paper).toBe('checks');
});

test('Dollhouse Decorator in calm mode: no motion, help still glows the way', async ({ page }) => {
  await recordSpeech(page);
  await page.addInitScript(() => {
    localStorage.setItem('kla.progress', JSON.stringify({
      v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: 'house', calm: true }],
    }));
  });
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await tapSign(page, 'house');
  await answerCard(page, 'go');
  await expectScene(page, 'world:house');
  const house = page.getByRole('dialog', { name: 'Dollhouse' });
  await expect(async () => {
    if (!(await house.isVisible())) await tapDesign(page, 645, 240);
    await expect(house).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: waitFor(15000) });
  await house.getByRole('button', { name: 'Help', exact: true }).tap();
  await expect(house.locator('.rack button[data-piece="bed"]')).toHaveClass(/hint/);
  await expect(house.locator('.room[data-room="sleep"]')).toHaveClass(/glow/);
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
  await house.getByRole('button', { name: 'Back', exact: true }).tap();
  await expect(house).toHaveCount(0);
});
