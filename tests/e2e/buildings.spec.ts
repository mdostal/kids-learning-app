import { findSpot, toScreen, TRAIL_NODES, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { DESIGN, expectScene, tapDesign } from './helpers';
import { answerCard, expectGuideAtOrBeside, mapSettled } from './lantern-helpers';
import { expect, test, waitFor, type Page } from './test';

/** ow-15 (triage t-142): a painted building answers like its sign, and a finger that walked the guide opens nothing. */
test.use({ pinLook: null });
test.setTimeout(waitFor(150_000));

async function startAt(page: Page, node: TrailNode): Promise<void> {
  await page.addInitScript((json) => {
    if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', json);
  }, JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: node }] }));
  await page.goto('./');
  await expectScene(page, 'home');
  await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES[node]));
  await mapSettled(page);
}

/** A painted point of the land, where it is on the screen now. */
async function onScreen(page: Page, p: Pt): Promise<Pt> {
  const game = page.locator('#game');
  const s = toScreen(p);
  const at = { x: s.x - Number(await game.getAttribute('data-cam-x')), y: s.y - Number(await game.getAttribute('data-cam-y')) };
  expect(at.x > 20 && at.x < 1160 && at.y > 105 && at.y < 800, `${p.x},${p.y} shows at ${Math.round(at.x)},${Math.round(at.y)}`).toBe(true);
  return at;
}

// Painting px, seen from the sign's own stop. Each list is the building and what on it looks like something to press.
for (const [sign, points] of [
  ['sounds', { 'the window of the book house': [-1084, 1203], 'its big book': [-880, 1180] }],
  ['writing', { 'the bookshelf': [-520, 560], 'the little door by the big books': [-868, 640] }],
  ['mail', { 'the letter box': [-142, 800] }],
  ['letters', { 'the red block': [-440, 1240], 'the green block': [-230, 1210] }],
  ['numbers', { 'the wooden market shop': [1000, 950] }],
  ['woods', { 'the hollow log': [330, -490] }],
  ['house', { 'the far wall of the cottage': [2640, 1380], 'the door of the cottage beside it': [2525, 1112] }],
  ['shapes', { 'the blank wooden sign': [882, 1905] }],
] as [TrailNode, Record<string, [number, number]>][]) {
  test(`${sign}: a tap on ${Object.keys(points).join(', on ')} opens the card of its sign`, async ({ page }) => {
    await startAt(page, findSpot(sign)!.id);
    const game = page.locator('#game');
    for (const [x, y] of Object.values(points)) {
      await mapSettled(page);
      const at = await onScreen(page, { x, y });
      await tapDesign(page, at.x, at.y);
      await expect(game, `${x},${y}`).toHaveAttribute('data-card', sign, { timeout: waitFor(30_000) });
      await answerCard(page, 'stay');
    }
  });
}

test('mail: a tap on the shop by the letter box, seen from the path, walks the guide over and opens the card', async ({ page }) => {
  await startAt(page, 's4p0');
  const at = await onScreen(page, { x: -290, y: 620 });
  await tapDesign(page, at.x, at.y);
  await expect(page.locator('#game')).toHaveAttribute('data-card', 'mail', { timeout: waitFor(30_000) });
});

test('a toy on a building keeps its own tap: the yellow block answers, and no card opens', async ({ page }) => {
  await startAt(page, 'letters');
  const at = await onScreen(page, { x: -300, y: 1120 });
  await tapDesign(page, at.x, at.y);
  await expect(page.locator('#game')).toHaveAttribute('data-toy-tapped', /block-yellow/);
  await page.waitForTimeout(1200);
  await expect(page.locator('#game')).toHaveAttribute('data-card', 'none');
});

test('a finger that came down on open ground and lifts over a building, a sign or a haystack opens and starts nothing', async ({ page }) => {
  await startAt(page, 's40p11');
  const game = page.locator('#game');
  const box = (await page.locator('#game canvas').boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const finger = (p: Pt) => ({ x: box.x + (p.x / DESIGN.width) * box.width, y: box.y + (p.y / DESIGN.height) * box.height });
  for (const [what, to] of [['haystack', { x: 1010, y: 1620 }], ['blank sign', { x: 880, y: 1905 }], ['sign', { x: 745, y: 1930 }]] as [string, Pt][]) {
    await mapSettled(page);
    const ground = finger(await onScreen(page, { x: 1130, y: 1850 }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [ground] });
    let last: Pt = { x: 0, y: 0 };
    // The guide follows the finger and the land slides under it: aim again until the finger rests on the thing.
    for (let i = 0; i < 4; i++) {
      const s = toScreen(to);
      const at = { x: s.x - Number(await game.getAttribute('data-cam-x')), y: s.y - Number(await game.getAttribute('data-cam-y')) };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [finger(at)] });
      last = at;
      await mapSettled(page);
    }
    const now = await onScreen(page, to);
    expect(Math.hypot(now.x - last.x, now.y - last.y), `the finger rests on the ${what}`).toBeLessThan(25);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(2500); // long enough for a walk over and a card
    await expect(game, what).toHaveAttribute('data-card', 'none');
    await expect(game, what).toHaveAttribute('data-things-tapped', 'none');
  }
});

test('the same haystack is heard when a finger taps it', async ({ page }) => {
  await startAt(page, 's40p11');
  const hay = await onScreen(page, { x: 1010, y: 1620 });
  await tapDesign(page, hay.x, hay.y);
  await expect(page.locator('#game')).toHaveAttribute('data-things-tapped', 'haystacks/stack-tall');
});
