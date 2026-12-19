import { expect, test, type Page, waitFor } from './test';
import { MAX_WRONG } from '../../src/core/gate';
import { expectScene, passGate, signWordsOn, SPOTS, tapSpot } from './helpers';

/**
 * Today's path and the grown-ups' gate (ui-redo slice 4). The path is a sheet
 * of pictures: today's stops (varied places, triage t-035), one play button
 * and a chevron, with no grown-up words; tapping the lantern starts nothing
 * by itself. The gate is a 3 s hold, then a two-step sum typed on a number
 * pad, and after three wrong answers it rests for half a minute, even across
 * closing it.
 */

async function holdGate(page: Page): Promise<void> {
  const box = (await page.locator('#parent .p-hold').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.locator('#parent .p-sum')).toBeVisible({ timeout: waitFor(6_000) });
  await page.mouse.up();
}

async function typeWrong(page: Page): Promise<void> {
  const [, a, b, c] = /What is (\d+) \+ (\d+) \+ (\d+)\?/.exec((await page.locator('#parent .p-sum').textContent())!)!;
  for (const d of String(Number(a) + Number(b) + Number(c) + 1)) {
    await page.locator('#parent .p-num-key', { hasText: new RegExp(`^${d}$`) }).click();
  }
}

test.describe("today's path and the gate (ui-redo slice 4)", () => {
  test.setTimeout(waitFor(120_000));

  test("today's path: pictures, one play button, no grown-up words; the chevron goes back and play starts the game", async ({ page }) => {
    await signWordsOn(page); // the word labels are off by default (sign-words.spec.ts); this test is about hiding them
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    // A path the child hasn't opened yet: the lantern glows.
    await expect(game).toHaveAttribute('data-path-lantern-glow', 'on');
    await tapSpot(page, SPOTS.pathLantern);
    await expect(game).toHaveAttribute('data-trail', 'open');
    const sheet = page.getByRole('dialog', { name: "Today's path" });
    await expect(sheet).toBeVisible();
    await expect(sheet).not.toContainText(/min left|Auto-Mix|Learning Trail|More Reading|More Math|Village/i);
    // The guide says what this is, the first time.
    await expect(game).toHaveAttribute('data-trail-said', 'lantern.path.hello');
    await expect(sheet.getByRole('button', { name: 'Hear it again' })).toBeVisible();

    const view = page.viewportSize()!;
    const play = (await sheet.getByRole('button', { name: 'Play', exact: true }).boundingBox())!;
    expect(play.height).toBeGreaterThanOrEqual(64);
    const back = (await sheet.getByRole('button', { name: 'Back to play' }).boundingBox())!;
    expect(back.width).toBeGreaterThanOrEqual(64);
    // The chevron is in thumb reach: in the lower part of the screen, on the right for a right-handed child.
    expect(back.y + back.height).toBeLessThanOrEqual(view.height);
    expect(back.y).toBeGreaterThan(view.height / 2);
    expect(back.x).toBeGreaterThan(view.width / 2);
    // Today's stops: a picture each, big enough for a small finger, at different places.
    const stops = sheet.locator('[data-trail-stop]');
    await expect(stops).toHaveCount(4);
    for (const box of await Promise.all((await stops.all()).map((b) => b.boundingBox()))) {
      expect(box!.width).toBeGreaterThanOrEqual(64);
      expect(box!.height).toBeGreaterThanOrEqual(64);
    }
    const places = await stops.evaluateAll((bs) => bs.map((b) => (b as HTMLElement).dataset.trailPlace));
    expect(new Set(places).size).toBeGreaterThanOrEqual(3);

    // The home map's word labels hide while the path is over it, so none peeks over the sheet's rim.
    await expect(game).toHaveAttribute('data-labels-shown', '0');
    await sheet.getByRole('button', { name: 'Back to play' }).click();
    await expect(game).toHaveAttribute('data-trail', 'closed');
    await expect(game).toHaveAttribute('data-labels-shown', '1');
    // The same over the grown-ups' gate, and back after.
    await tapSpot(page, SPOTS.grownUp);
    await expect(game).toHaveAttribute('data-parent', 'gate');
    await expect(game).toHaveAttribute('data-labels-shown', '0');
    await page.getByRole('button', { name: 'Back to play' }).click();
    await expect(game).toHaveAttribute('data-parent', 'closed');
    await expect(game).toHaveAttribute('data-labels-shown', '1');

    await tapSpot(page, SPOTS.pathLantern);
    await expect(game).toHaveAttribute('data-trail', 'open');
    // Seen now: the lantern stops glowing.
    await expect(game).toHaveAttribute('data-path-lantern-glow', 'off', { timeout: waitFor(5_000) });
    await sheet.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(game).toHaveAttribute('data-trail', 'playing');
    // The game opens over the home map (the lantern look), so the scene stays home and the game marks itself.
    await expect(game).toHaveAttribute('data-activity', /:play$/, { timeout: waitFor(30_000) });
  });

  test('tapping the lantern never starts a game by itself; picking a stop, then play, opens that stop', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await tapSpot(page, SPOTS.pathLantern);
    await expect(game).toHaveAttribute('data-trail', 'open');
    const sheet = page.getByRole('dialog', { name: "Today's path" });
    // Left alone, the sheet just waits: no game opens.
    await page.waitForTimeout(2_000);
    await expect(game).toHaveAttribute('data-trail', 'open');
    expect((await game.getAttribute('data-activity')) ?? 'none').not.toMatch(/:play$/);

    const keys = (await game.getAttribute('data-trail-stops'))!.split(' ');
    expect(keys.length).toBe(4);
    expect(new Set(keys).size).toBe(4);
    expect(keys.filter((k) => k.startsWith('letters/')).length).toBeLessThanOrEqual(1);
    // Pick the third stop: it is named and ringed, and still nothing starts.
    const pick = keys[2]!;
    await sheet.locator(`[data-trail-stop="${pick}"]`).click();
    await expect(game).toHaveAttribute('data-trail-pick', pick);
    await expect(game).toHaveAttribute('data-trail-said', /^games\.name\./);
    await expect(sheet.locator(`[data-trail-stop="${pick}"]`)).toHaveAttribute('aria-pressed', 'true');
    await expect(game).toHaveAttribute('data-trail', 'open');
    const kind = await sheet.locator(`[data-trail-stop="${pick}"]`).getAttribute('data-trail-kind');
    await sheet.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(game).toHaveAttribute('data-trail', 'playing');
    // That stop's game opens (the game marks its kind).
    await expect(game).toHaveAttribute('data-activity', `${kind}:play`, { timeout: waitFor(30_000) });
  });

  test('the gate: pictures say it is for grown-ups; a hold, then a typed sum opens it', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    await tapSpot(page, SPOTS.grownUp);
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-gate', 'hold');
    await expect(page.locator('#parent .p-gate-badge svg')).toBeVisible();
    await expect(page.locator('#parent .p-protects li')).toHaveCount(4);
    await passGate(page);
    await expect(page.locator('#parent .p-settings')).toBeVisible();
    await expect(page.locator('#parent')).toContainText('Show words when the guide talks');
  });

  test('three wrong answers rest the gate, and closing it does not skip the rest', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');
    await tapSpot(page, SPOTS.grownUp);
    await holdGate(page);
    await expect(game).toHaveAttribute('data-gate', 'sum');
    for (let i = 0; i < MAX_WRONG; i++) await typeWrong(page);
    await expect(game).toHaveAttribute('data-gate', 'resting');
    await expect(page.locator('#parent .p-hold')).toBeDisabled();

    await page.getByRole('button', { name: 'Back to play' }).click();
    await expect(game).toHaveAttribute('data-parent', 'closed');
    await tapSpot(page, SPOTS.grownUp);
    await expect(game).toHaveAttribute('data-gate', 'resting');
    await expect(page.locator('#parent .p-hold')).toBeDisabled();
  });
});
