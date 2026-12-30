import { readFileSync } from 'node:fs';
import { expect, test, waitFor } from './test';
import { expectScene, passGate, SPOTS, tapSpot } from './helpers';

const PLAYTEST_ENABLED = process.env.VITE_PLAYTEST_TOOLS === '1';

test.describe('release build kid-safety gate (playtest & view tools unreachable)', () => {
  test.skip(PLAYTEST_ENABLED, 'Release-build gate check runs when VITE_PLAYTEST_TOOLS is unset');

  test('?debug=1, ?feedback=1, ?tools=1 and Grown-ups feedback toggle are all disabled in release builds', async ({ page }) => {
    await page.goto('./?debug=1&feedback=1&tools=1');
    await expectScene(page, 'hub');
    await expect(page.locator('#game')).toHaveAttribute('data-feedback', 'off');
    await expect(page.locator('#feedback-ui')).toHaveCount(0);
    await expect(page.locator('#view-tools')).toHaveCount(0);

    // Grown-ups' area must not expose the Feedback & playtest section in release builds.
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="device"]').click();
    await expect(page.locator('#parent .p-feedback')).toHaveCount(0);
    await page.locator('#parent .p-close').click();
  });
});

test.describe('production hostname', () => {
  test.use({ serviceWorkers: 'block' });

  test('even a playtest build ignores tool switches and old preferences on the kids’ site', async ({ page, baseURL }) => {
    // Serve only local files, with the same hostname check as a deployment.
    const site = 'https://kids-learning-app-jade.vercel.app/';
    await page.route(site + '**', async (route) => {
      const { pathname, search } = new URL(route.request().url());
      await route.fulfill({ response: await route.fetch({ url: new URL(pathname + search, baseURL).href }) });
    });
    await page.goto(site + '?tools=1&debug=1&feedback=1');
    await expectScene(page, 'hub');
    const tools = page.locator('#feedback-ui, #view-tools');
    await expect(tools).toHaveCount(0);
    const saved = await page.evaluate(() => [localStorage.getItem('kla.tools.v1'), localStorage.getItem('kla.feedback.v1')]);
    expect(saved).toEqual([null, null]);
    await page.evaluate(() => {
      localStorage.setItem('kla.tools.v1', '1');
      localStorage.setItem('kla.feedback.v1', '1');
    });
    await page.goto(site);
    await expectScene(page, 'hub');
    await expect(tools).toHaveCount(0);
  });
});

test.describe('debug / playtest feedback mode', () => {
  test.skip(!PLAYTEST_ENABLED, 'Playtest feedback mode requires VITE_PLAYTEST_TOOLS=1');
  test('stays hidden by default; ?debug=1 enables it, snaps real mini screenshots, annotates, persists, and exports individual & batch issues', async ({ page }) => {
    // 1. Default launch: hidden for kids.
    await page.goto('./');
    await expectScene(page, 'hub');
    await expect(page.locator('#game')).toHaveAttribute('data-feedback', 'off');
    await expect(page.locator('#feedback-ui .fb-hud')).toBeHidden();

    // 2. Enable via ?debug=1 and verify floating HUD shows.
    await page.goto('./?debug=1');
    await expectScene(page, 'hub');
    await expect(page.locator('#game')).toHaveAttribute('data-feedback', 'on');
    await expect(page.locator('#feedback-ui .fb-hud')).toBeVisible();
    await expect(page.locator('[data-fb="badge"]')).toBeHidden();

    // 3. Snap a mini-screenshot, draw a red circle on it, pick Bug + Major, and save.
    await page.locator('[data-fb="snap"]').click();
    await expect(page.locator('[data-fb="composer"]')).toBeVisible({ timeout: waitFor(8_000) });

    const canvas = page.locator('[data-fb="canvas"]');
    await expect(canvas).toBeVisible();
    const metrics = await canvas.evaluate((el) => {
      const c = el as HTMLCanvasElement;
      const r = c.getBoundingClientRect();
      return { w: c.width, h: c.height, rw: r.width, rh: r.height };
    });
    expect(metrics.rw).toBeGreaterThan(100);
    // Canvas CSS box must match its bitmap aspect ratio with zero object-fit letterbox drift.
    expect(Math.abs(metrics.rw / metrics.rh - metrics.w / metrics.h)).toBeLessThan(0.03);

    // Expand to full-screen draw mode over the game, verify it enlarges cleanly, draw, and return.
    await page.locator('[data-fb="expand-draw"]').click();
    await expect(page.locator('[data-fb="composer"]')).toHaveClass(/fb-annotating/);
    const fullBox = (await canvas.boundingBox())!;
    expect(fullBox.width).toBeGreaterThan(metrics.rw * 1.15);
    expect(Math.abs(fullBox.width / fullBox.height - metrics.w / metrics.h)).toBeLessThan(0.03);
    await page.mouse.move(fullBox.x + fullBox.width * 0.35, fullBox.y + fullBox.height * 0.35);
    await page.mouse.down();
    await page.mouse.move(fullBox.x + fullBox.width * 0.55, fullBox.y + fullBox.height * 0.55, { steps: 5 });
    await page.mouse.up();
    await page.locator('[data-fb="expand-draw"]').click();
    await expect(page.locator('[data-fb="composer"]')).not.toHaveClass(/fb-annotating/);

    await page.locator('[data-fb-cat="bug"]').click();
    await page.locator('[data-fb-sev="major"]').click();
    await page.locator('[data-fb="comment"]').fill('Door spacing looks tight on hub');
    await page.locator('[data-fb="save"]').click();

    await expect(page.locator('[data-fb="composer"]')).toBeHidden();
    await expect(page.locator('[data-fb="badge"]')).toHaveText('1');

    // 4. Reload without ?debug=1 -> preference AND IndexedDB feedback item both persist.
    await page.goto('./');
    await expectScene(page, 'hub');
    await expect(page.locator('#feedback-ui .fb-hud')).toBeVisible();
    await expect(page.locator('[data-fb="badge"]')).toHaveText('1');

    // 5. Snap a second item via Shift+F keyboard shortcut.
    await page.keyboard.press('Shift+F');
    await expect(page.locator('[data-fb="composer"]')).toBeVisible({ timeout: waitFor(8_000) });
    await page.locator('[data-fb-cat="visual"]').click();
    await page.locator('[data-fb-sev="blocker"]').click();
    await page.locator('[data-fb="comment"]').fill('Second playtest issue');
    await page.locator('[data-fb="save"]').click();
    await expect(page.locator('[data-fb="badge"]')).toHaveText('2');

    // 6. Open Tray, send 1 individual issue, verify valid JSON + real non-blank JPEG screenshot.
    await page.locator('[data-fb="tray"]').click();
    await expect(page.locator('[data-fb="drawer"]')).toBeVisible();
    await expect(page.locator('#feedback-ui .fb-item')).toHaveCount(2);

    const [singleDl] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#feedback-ui .fb-item').first().locator('[data-fb-action="send-one"]').click(),
    ]);
    expect(singleDl.suggestedFilename()).toMatch(/^ramble-hollow-issue-.*\.json$/);
    const singlePath = (await singleDl.path())!;
    const singleBundle = JSON.parse(readFileSync(singlePath, 'utf8')) as {
      version: number;
      count: number;
      items: { comment: string; screenshot: string; category: string; severity: string; context: { scene: string } }[];
    };
    expect(singleBundle.version).toBe(1);
    expect(singleBundle.count).toBe(1);
    expect(singleBundle.items[0]!.comment).toBe('Second playtest issue');
    expect(singleBundle.items[0]!.screenshot).toMatch(/^data:image\/jpeg;base64,/);
    expect(singleBundle.items[0]!.screenshot.length).toBeGreaterThan(2000);
    expect(singleBundle.items[0]!.context.scene).toBe('hub');

    // Badge drops to 1 unsent after sending the first individual issue.
    await expect(page.locator('[data-fb="badge"]')).toHaveText('1');

    // 7. Export remaining unsent batch JSON + Visual HTML report.
    const [batchDl] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-fb="export-unsent"]').click(),
    ]);
    const batchBundle = JSON.parse(readFileSync((await batchDl.path())!, 'utf8')) as {
      count: number;
      items: { comment: string; annotated: boolean; screenshot: string }[];
    };
    expect(batchBundle.count).toBe(1);
    expect(batchBundle.items[0]!.comment).toBe('Door spacing looks tight on hub');
    expect(batchBundle.items[0]!.annotated).toBe(true);
    expect(batchBundle.items[0]!.screenshot.length).toBeGreaterThan(2000);
    await expect(page.locator('[data-fb="badge"]')).toBeHidden();

    // Switch filter to All and export Visual HTML report.
    await page.locator('[data-fb-filter="all"]').click();
    await expect(page.locator('#feedback-ui .fb-item')).toHaveCount(2);
    const [htmlDl] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-fb="export-html"]').click(),
    ]);
    expect(htmlDl.suggestedFilename()).toMatch(/\.html$/);
    const htmlText = readFileSync((await htmlDl.path())!, 'utf8');
    expect(htmlText).toContain('Door spacing looks tight on hub');
    expect(htmlText).toContain('data:image/jpeg;base64,');

    // 8. Close tray, unlock Grown-ups' area, and turn the floating button off cleanly.
    await page.locator('[data-fb="close-drawer"]').click();
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="device"]').click();
    await page.locator('#parent .p-feedback [data-feedback="off"]').click();
    await page.locator('#parent .p-close').click();
    await expect(page.locator('#game')).toHaveAttribute('data-feedback', 'off');
    await expect(page.locator('#feedback-ui .fb-hud')).toBeHidden();
  });
});

test.describe('feedback mode in painted Lantern world', () => {
  test.skip(!PLAYTEST_ENABLED, 'Playtest feedback mode requires VITE_PLAYTEST_TOOLS=1');
  test.use({ pinLook: null });

  test('captures a real non-blank JPEG screenshot with Lantern home context', async ({ page }) => {
    await page.goto('./?debug=1');
    await expectScene(page, 'home');
    await expect(page.locator('#feedback-ui .fb-hud')).toBeVisible();

    await page.locator('[data-fb="snap"]').click();
    await expect(page.locator('[data-fb="composer"]')).toBeVisible({ timeout: waitFor(8_000) });
    await page.locator('[data-fb="comment"]').fill('Lantern home screenshot check');
    await page.locator('[data-fb="save"]').click();

    await page.locator('[data-fb="tray"]').click();
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#feedback-ui .fb-item').first().locator('[data-fb-action="send-one"]').click(),
    ]);
    const bundle = JSON.parse(readFileSync((await dl.path())!, 'utf8')) as {
      items: { screenshot: string; context: { scene: string; look: string } }[];
    };
    expect(bundle.items[0]!.context.scene).toBe('home');
    expect(bundle.items[0]!.context.look).toBe('lantern');
    expect(bundle.items[0]!.screenshot).toMatch(/^data:image\/jpeg;base64,/);
    expect(bundle.items[0]!.screenshot.length).toBeGreaterThan(5000);
  });
});
