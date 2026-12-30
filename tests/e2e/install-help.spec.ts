import { expect, test, waitFor, type Page } from './test';
import { expectScene, passGate, SPOTS, tapSpot } from './helpers';

/*
 * "On this tablet" in the grown-ups area (triage t-025, src/core/installHelp.ts): whether the game
 * runs as an installed app, whether it is saved for offline play, and the install steps for the
 * device in hand. Most tests fake the device (its user agent, display mode and service worker) so
 * each status is certain; the last one lets the real service worker save the game and reads it.
 */

const IPAD = 'Mozilla/5.0 (iPad; CPU OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
const ANDROID_TABLET = 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Safari/537.36';

interface FakeDevice {
  /** What the service worker registration and Cache Storage say. */
  sw: 'ready' | 'saving';
  /** A display mode the page reports as running in (an installed app is `fullscreen` here). */
  displayMode?: string;
}

/** Answer the browser questions "On this tablet" asks, before the page's own scripts run. */
async function fakeDevice(page: Page, device: FakeDevice): Promise<void> {
  await page.addInitScript((d: FakeDevice) => {
    const reg = d.sw === 'ready' ? { active: { state: 'activated' }, installing: null, waiting: null } : { active: null, installing: { state: 'installing' }, waiting: null };
    const getRegistration = async () => reg;
    if (navigator.serviceWorker) Object.defineProperty(navigator.serviceWorker, 'getRegistration', { value: getRegistration, configurable: true });
    const keys = d.sw === 'ready' ? ['kla-v2-precache-v2-test/'] : [];
    Object.defineProperty(window.caches, 'keys', { value: async () => keys, configurable: true });
    if (d.displayMode) {
      const real = window.matchMedia.bind(window);
      const want = `(display-mode: ${d.displayMode})`;
      window.matchMedia = (query: string) => (query === want ? ({ matches: true, media: query, addEventListener() {}, removeEventListener() {} } as unknown as MediaQueryList) : real(query));
    }
  }, device);
}

/** Through the gate to the Device tab, where "On this tablet" is. */
async function openOnThisTablet(page: Page): Promise<void> {
  await page.goto('./');
  await expectScene(page, 'hub');
  await tapSpot(page, SPOTS.grownUp);
  await passGate(page);
  await page.locator('#parent [data-tab="device"]').click();
  await expect(page.locator('#parent .p-install h2')).toHaveText('On this tablet');
}

const appLine = (page: Page) => page.locator('#parent .p-install [data-installed]');
const offlineLine = (page: Page) => page.locator('#parent .p-install [data-offline]');
const help = (page: Page) => page.locator('#parent .p-install-help');
const steps = (page: Page) => page.locator('#parent .p-install-steps li');

test.describe('the grown-ups area: On this tablet', () => {
  test.setTimeout(waitFor(90_000));

  test.describe('on an iPad in Safari', () => {
    test.use({ userAgent: IPAD, serviceWorkers: 'block' });

    test('says it is in the browser and saved for offline, with Share and Add to Home Screen drawn out', async ({ page }) => {
      await fakeDevice(page, { sw: 'ready' });
      await openOnThisTablet(page);
      await expect(appLine(page)).toHaveText('Open in the browser');
      await expect(offlineLine(page)).toHaveText('Ready to play offline');
      await expect(help(page)).toHaveAttribute('data-platform', 'ios');
      await expect(steps(page)).toHaveCount(3);
      await expect(steps(page).nth(0)).toContainText('Share');
      await expect(steps(page).nth(1)).toContainText('Add to Home Screen');
      await expect(page.locator('#parent .p-install-steps svg')).toHaveCount(3);
      await expect(page.locator('#parent .p-install-go')).toHaveCount(0);
      // Nothing here leads off the device.
      await expect(page.locator('#parent .p-install a')).toHaveCount(0);
    });

    test('opened from the home screen: says installed, and shows no steps', async ({ page }) => {
      await fakeDevice(page, { sw: 'ready', displayMode: 'fullscreen' });
      await openOnThisTablet(page);
      await expect(appLine(page)).toHaveText('Installed as an app');
      await expect(offlineLine(page)).toHaveText('Ready to play offline');
      await expect(help(page)).toHaveAttribute('data-steps', 'none');
      await expect(steps(page)).toHaveCount(0);
    });
  });

  test.describe('on an Android tablet in Chrome', () => {
    test.use({ userAgent: ANDROID_TABLET, serviceWorkers: 'block' });

    test('while saving says so honestly; the menu steps turn into an Install button when Chrome offers it', async ({ page }) => {
      await fakeDevice(page, { sw: 'saving' });
      await openOnThisTablet(page);
      await expect(appLine(page)).toHaveText('Open in the browser');
      await expect(offlineLine(page)).toHaveText('Saving for offline… (keep this page open)');
      await expect(help(page)).toHaveAttribute('data-platform', 'android');
      await expect(steps(page).nth(0)).toContainText('menu ⋮');
      await expect(steps(page).nth(1)).toContainText('Install app');

      // Before Chrome offers anything the Install button is already there. A tap says plainly why nothing installs
      // (a managed browser, such as a child's supervised profile, never offers), and the button stays.
      const go = page.locator('#parent .p-install-go');
      await expect(go).toHaveText('Install');
      await expect(page.locator('#parent .p-install-none')).toBeHidden();
      await go.click();
      await expect(page.locator('#parent .p-install-none')).toContainText('managed');
      await expect(page.locator('#parent .p-install-none')).toContainText('still plays');
      await expect(go).toBeEnabled();

      // Chrome offers to install: the app keeps the offer and the grown-up gets one button for it.
      await page.evaluate(() => {
        const w = window as unknown as { __prompted: number };
        w.__prompted = 0;
        const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
          prompt: async () => void w.__prompted++,
          userChoice: Promise.resolve({ outcome: 'accepted' }),
        });
        window.dispatchEvent(offer);
      });
      await expect(help(page)).toHaveAttribute('data-steps', 'button');
      await page.locator('#parent .p-install-go').click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { __prompted: number }).__prompted)).toBe(1);

      // The grown-up said yes in Chrome's box: open it from its new icon (no steps again).
      await expect(page.locator('#parent .p-install-lead')).toContainText('Open Ramble Hollow from its new icon');
      await expect(page.locator('#parent .p-install-go')).toHaveCount(0);
      await expect(steps(page)).toHaveCount(0);
      // Chrome then reports the app installed; it still says so.
      await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
      await expect(page.locator('#parent .p-install-lead')).toContainText('Open Ramble Hollow from its new icon');
    });
  });

  test('with the real service worker: once it has saved the game, says ready to play offline', async ({ page }) => {
    test.slow();
    await page.goto('./');
    await expectScene(page, 'hub');
    // The first worker becomes active only once every file of the game is saved.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="device"]').click();
    await expect(offlineLine(page)).toHaveText('Ready to play offline', { timeout: waitFor(15_000) });
    await expect(appLine(page)).toHaveText('Open in the browser');
  });
});
