import { expect, test, waitFor, type Page } from './test';
import { expectScene } from './helpers';

/*
 * A first load that does not come (t-130; tools/boot/boot.js, src/scenes/firstLoad.ts): the loading screen offers one
 * big button, asks whether the site answers before it loads the page again, and the map never opens with holes.
 */
const SCRIPT = /\/assets\/index-[^/]*\.js$/;
const again = (page: Page) => page.locator('#boot-again');
/** How often the page itself was opened. */
const visits = async (page: Page): Promise<() => number> => {
  let n = 0;
  page.on('framenavigated', (f) => f === page.mainFrame() && n++);
  return () => n;
};
/** Requests for these files fail while the returned switch is on, as they do with no network. */
async function cut(page: Page, what: RegExp): Promise<{ off: boolean }> {
  const net = { off: true };
  await page.route(what, (r) => (net.off ? r.abort('internetdisconnected') : r.fallback()));
  return net;
}

test.use({ pinLook: null, serviceWorkers: 'block' });

test('with no script the button shows; a press with no network keeps the screen, and with the network back it opens the game (AC1, AC4)', async ({ page }) => {
  const opened = await visits(page);
  const script = await cut(page, SCRIPT);
  await page.goto('./');
  await expect(again(page)).toBeVisible({ timeout: waitFor(2_000) });
  const site = await cut(page, /\/(\?.*)?$/); // the site itself does not answer
  await page.waitForTimeout(700); // the button has come to rest
  await again(page).click();
  await expect(page.locator('#boot')).toHaveClass(/boot-try/);
  await expect(page.locator('#boot')).not.toHaveClass(/boot-try/, { timeout: waitFor(8_000) });
  await expect(again(page)).toBeVisible();
  expect(opened(), 'the page was not loaded again into nothing').toBe(1);
  site.off = script.off = false;
  await again(page).click();
  await expectScene(page, 'home');
  await expect(again(page)).toBeHidden();
});

test('when the network comes back the game loads by itself, but only once a visit (AC4, AC5)', async ({ page }) => {
  const opened = await visits(page);
  await cut(page, SCRIPT); // gone for good
  await page.goto('./');
  await expect.poll(opened, { timeout: waitFor(12_000) }).toBe(2);
  await expect(again(page)).toBeVisible({ timeout: waitFor(2_000) });
  await page.waitForTimeout(11_000); // two more looks
  expect(opened()).toBe(2);
});

for (const [name, what] of [['the ground', /\/worlds\//], ['every picture', /\.(webp|png|jpg)$/], ['the buttons of the top bar', /\/ui\/hud\//], ['one sheet of the guide', /\/plush\/lantern[^/]*\.webp$/]] as const) {
  test(`without ${name} the map does not open: the button shows (AC3)`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => sessionStorage.setItem('kla.boot-again', '1')); // it has loaded again by itself already
    const net = await cut(page, what);
    await page.goto('./');
    await expect(again(page)).toBeVisible({ timeout: waitFor(20_000) });
    await expect(page.locator('#game')).toHaveAttribute('data-scene', 'loading');
    expect(errors).toEqual([]);
    net.off = false;
    await page.waitForTimeout(700);
    await again(page).click();
    await expectScene(page, 'home');
  });
}

test('one small picture that is gone for good keeps nobody out (AC5)', async ({ page }) => {
  const opened = await visits(page);
  await cut(page, /\/story\/star\.webp$/);
  await page.goto('./');
  await expectScene(page, 'home');
  expect(opened(), 'it tried once more first').toBe(2);
});

test('a load that comes to a standstill shows the button, and when it goes on the button goes and the game opens (AC2)', async ({ page }) => {
  await page.clock.install();
  const held: (() => void)[] = [];
  let hold = true;
  await page.route(/\/worlds\//, (r) => (hold ? void held.push(() => void r.continue()) : r.continue()));
  await page.goto('./');
  await expect.poll(() => held.length).toBeGreaterThan(0);
  await page.clock.runFor(15_000);
  await expect(again(page)).toBeHidden();
  await page.clock.runFor(10_000);
  await expect(again(page)).toBeVisible();
  hold = false;
  held.forEach((go) => go());
  await page.clock.resume();
  await expectScene(page, 'home');
  await expect(again(page)).toBeHidden();
});
