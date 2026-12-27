import type { CDPSession } from '@playwright/test';
import { expect, test, waitFor, type Page } from './test';
import { expectScene, passGate, SPOTS, tapDesign, tapSpot } from './helpers';
import { answerCard, mapSettled, tapSign } from './lantern-helpers';
import { TEST_GAME_GLOBAL } from '../../src/core/look';
import { TEA_PICNIC_ERRAND } from '../../src/core/lantern/errands';
import { toScreen } from '../../src/core/lantern/homeMap';
import { paintedPlace } from '../../src/core/lantern/places';
import { openStudios } from '../../src/core/lantern/studioList';

/*
 * No dialog leaves a finger down in the game (found 12-27, docs/decisions.md).
 *
 * The game hears every touch on the page, also one on a dialog laid over it, and counts three
 * fingers at most. A finger it heard land and never heard lift it counts as down for good; after
 * three it answers no finger at all. The greenhouse's rack refused a touch's lift and not its
 * landing: three taps on its tools, and all three of the game's fingers were down.
 *
 * Every studio a child can open (the one list, src/core/lantern/studioList.ts: a new studio is
 * tested here without anyone adding it) and every other dialog on the page is opened, touched on
 * each of its buttons with real touches (taps, and one press held 800 ms), and closed. Then: none
 * of the game's fingers is down, the game's way out (src/core/lostFingers.ts) never had to act,
 * and the game under the dialog answers a tap. The way out has its own test at the end.
 */
test.use({ pinLook: null, viewport: { width: 1024, height: 768 } });

type Game = { input: { pointers: { active: boolean; isDown: boolean }[] } };

test.beforeEach(async ({ page }) => {
  // The game itself, for reading its fingers (only a test browser has it: TEST_GAME_GLOBAL).
  await page.addInitScript((key) => {
    (window as unknown as Record<string, unknown>)[key] = true;
  }, TEST_GAME_GLOBAL);
});

/** The game's touch fingers that are down (1 to 3), and how many it has had to let go by its way out. */
async function fingers(page: Page): Promise<{ down: number[]; lost: number }> {
  return page.evaluate(() => {
    const game = (window as unknown as { __klaGame: Game }).__klaGame;
    const down = game.input.pointers.flatMap((p, i) => (i > 0 && (p.active || p.isDown) ? [i] : []));
    return { down, lost: Number(document.getElementById('game')!.dataset.lostFingers ?? 0) };
  });
}

/**
 * Each touch has a number of its own, never used again, as on an iPad. (Chrome on Android gives the
 * next touch the number of the last, and the game then takes that touch's lift for the stuck finger's:
 * it limps on with one finger. On an iPad nothing lets a stuck finger go.)
 */
let touchNumber = 100;

/** A real touch at a point of the page: it lands, stays `holdMs`, and lifts. */
async function touch(cdp: CDPSession, page: Page, at: { x: number; y: number }, holdMs = 0): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y, id: touchNumber++ }] });
  if (holdMs) await page.waitForTimeout(holdMs);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

type Button = { name: string; x: number; y: number };

/** The buttons of `root` a finger can reach now: shown, on the screen, with nothing over their middle. */
async function buttons(page: Page, root: string): Promise<Button[]> {
  return page.evaluate((sel) => {
    const found: { name: string; x: number; y: number }[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(`${sel} button, ${sel} [role="button"]`)) {
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2;
      const y = r.y + r.height / 2;
      if (!r.width || !r.height || x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
      const top = document.elementFromPoint(x, y);
      if (!top || !(el.contains(top) || top.contains(el))) continue;
      const data = Object.entries(el.dataset).map(([k, v]) => `${k}=${v}`).join(' ');
      found.push({ name: [el.ariaLabel ?? el.textContent?.trim().slice(0, 40) ?? '', el.className, data].filter(Boolean).join(' | '), x, y });
    }
    return found;
  }, root);
}

/**
 * Touch every button of the dialog `root` but the ones that `leave` it: each one tapped, twice round
 * (a tap can bring new buttons), then the first of them pressed and held 800 ms. Returns what went
 * wrong, each with the button's name: a finger left down in the game, or one its way out let go.
 */
async function touchAll(page: Page, root: string, leave: RegExp): Promise<string[]> {
  const cdp = await page.context().newCDPSession(page);
  const faults: string[] = [];
  const tapped = new Set<string>();
  let { down, lost } = await fingers(page);
  // Only what a touch added is written against it: a finger left down by an earlier button is that button's.
  const check = async (what: string): Promise<void> => {
    const now = await fingers(page);
    const more = now.down.filter((f) => !down.includes(f));
    if (more.length) faults.push(`${what}: the game still counts finger ${more.join(' and ')} as down`);
    if (now.lost > lost) faults.push(`${what}: the game lost its lift (the way out let ${now.lost - lost} go)`);
    ({ down, lost } = now);
  };
  try {
    for (let round = 0; round < 2; round++) {
      const list = (await buttons(page, root)).filter((b) => !leave.test(b.name) && !tapped.has(b.name));
      for (const b of list.slice(0, 40)) {
        tapped.add(b.name);
        await touch(cdp, page, b);
        await check(`${root}, a tap on "${b.name}"`);
      }
    }
    expect(tapped.size, `${root}: buttons to touch`).toBeGreaterThan(0);
    const held = (await buttons(page, root)).find((b) => !leave.test(b.name));
    if (held) {
      await touch(cdp, page, held, 800);
      await check(`${root}, "${held.name}" held 800 ms`);
    }
  } finally {
    await cdp.detach();
  }
  return faults;
}

/** Close the dialog by a press on `button` that stays down a moment, as a finger does. */
async function leaveBy(page: Page, root: string, button: RegExp): Promise<void> {
  const way = (await buttons(page, root)).find((b) => button.test(b.name));
  if (!way) throw new Error(`${root}: no button to leave by (${button}); give this test the dialog's way out`);
  const cdp = await page.context().newCDPSession(page);
  await touch(cdp, page, way, 300);
  await cdp.detach();
}

/** After a dialog: no finger down, the way out never used, and the game answers a tap (the map opens and closes). */
async function gameAnswers(page: Page, faults: string[]): Promise<void> {
  const game = page.locator('#game');
  expect(faults).toEqual([]);
  expect(await fingers(page)).toEqual({ down: [], lost: 0 });
  await expect(async () => {
    if ((await game.getAttribute('data-map')) !== '1') await tapSpot(page, SPOTS.map);
    await expect(game).toHaveAttribute('data-map', '1', { timeout: 3_000 });
  }).toPass({ timeout: waitFor(15_000) });
  await expect(game).toHaveAttribute('data-map-sheet', 'open', { timeout: waitFor(10_000) });
  await tapSpot(page, SPOTS.mapClose);
  await expect(game).toHaveAttribute('data-map', '0', { timeout: waitFor(10_000) });
  expect(await fingers(page)).toEqual({ down: [], lost: 0 });
}

/** Open a studio from the home map: by the hook the tools use, or, in a build without it, from the grown-ups' Jump list. */
async function openStudio(page: Page, id: string): Promise<void> {
  const opened = await page.evaluate((id) => (window as unknown as { __klaOpenStudio?(id: string): boolean }).__klaOpenStudio?.(id), id);
  if (opened === undefined) {
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="jump"]').click();
    await page.locator('#parent .p-jump-search').fill(openStudios().find((s) => s.id === id)!.name);
    await page.locator(`#parent .p-jump-studio[data-studio="${id}"]`).click();
  } else expect(opened, 'the studio opens').toBe(true);
  await expect(page.locator('dialog[open]')).toBeVisible({ timeout: waitFor(15_000) });
}

/** A studio's Back button, by its spoken name. */
const BACK = /^Back( \||$)/;
/** For a dialog whose every button is touched: no name is empty. */
const NONE = /^$/;

test.describe('no dialog leaves a finger down in the game', () => {
  for (const studio of openStudios()) {
    test(`studio: ${studio.name}`, async ({ page }) => {
      test.slow();
      await page.goto('./?look=lantern');
      const game = page.locator('#game');
      await expectScene(page, 'home');
      await openStudio(page, studio.id);
      await expect(page.locator('dialog[open]')).toBeVisible();
      await expect(game).toHaveAttribute('data-studio', studio.id);
      const faults = await touchAll(page, 'dialog[open]', BACK);
      await leaveBy(page, 'dialog[open]', BACK);
      await expect(page.locator('dialog[open]')).toHaveCount(0);
      await expect(game).toHaveAttribute('data-studio', 'none');
      await gameAnswers(page, faults);
    });
  }

  test('the Dress-Up House: the Plushie Salon and the Plushie Clinic', async ({ page }) => {
    test.slow();
    await page.addInitScript(() => {
      if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: 'house' }] }));
    });
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await tapSign(page, 'house');
    await answerCard(page, 'go');
    await expectScene(page, 'world:house');
    const salon = paintedPlace('house', 'main')!.props!.salon!;
    const faults: string[] = [];
    for (const at of [salon, { x: 873, y: 172 }]) {
      // The guide walks to the mirror (or the kit) first: tap until the room opens.
      await expect(async () => {
        if (!(await page.locator('dialog[open]').isVisible())) await tapDesign(page, at.x, at.y);
        await expect(page.locator('dialog[open]')).toBeVisible({ timeout: 8_000 });
      }).toPass({ timeout: waitFor(45_000) });
      faults.push(...(await touchAll(page, 'dialog[open]', BACK)));
      await leaveBy(page, 'dialog[open]', BACK);
      await expect(page.locator('dialog[open]')).toHaveCount(0);
    }
    await gameAnswers(page, faults);
  });

  test('the picnic on the home map', async ({ page }) => {
    test.slow();
    await page.addInitScript(() => {
      if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: 'northTrail', errands: { 'tea-picnic': { step: 4, done: false } } }] }));
    });
    await page.goto('./?look=lantern');
    const game = page.locator('#game');
    const blanket = async () => {
      await expectScene(page, 'home');
      await mapSettled(page);
      const at = toScreen(TEA_PICNIC_ERRAND.spots.find((s) => s.kind === 'teapot')!.at);
      await tapDesign(page, at.x - Number(await game.getAttribute('data-cam-x')), at.y - 16 - Number(await game.getAttribute('data-cam-y')));
    };
    await blanket();
    await expect(game).toHaveAttribute('data-errands', 'tea-picnic:done');
    await blanket();
    await expect(page.locator('dialog[open]')).toBeVisible();
    const faults = await touchAll(page, 'dialog[open]', BACK);
    await leaveBy(page, 'dialog[open]', BACK);
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await gameAnswers(page, faults);
  });

  test("the grown-ups' gate, and the grown-ups' area behind it", async ({ page }) => {
    test.slow();
    await page.goto('./?look=lantern');
    const game = page.locator('#game');
    await expectScene(page, 'home');
    // The gate, as a child meets it: every button touched (the hold button held 800 ms is not the 3 s it asks for).
    await tapSpot(page, SPOTS.grownUp);
    await expect(game).toHaveAttribute('data-parent', 'gate');
    const faults = await touchAll(page, '#parent', /Back to play/);
    await expect(game).toHaveAttribute('data-parent', 'gate');
    await leaveBy(page, '#parent', /Back to play/);
    await expect(game).toHaveAttribute('data-parent', 'closed');
    await gameAnswers(page, faults);

    // Behind the gate: its tabs touched one by one (the buttons inside them change the app and the child, so they are left alone).
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    const more = await touchAll(page, '#parent [role="tablist"]', NONE);
    await page.getByRole('button', { name: 'Back to play' }).tap();
    await expect(game).toHaveAttribute('data-parent', 'closed');
    await gameAnswers(page, more);
  });

  test("today's path", async ({ page }) => {
    test.slow();
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await tapSpot(page, SPOTS.pathLantern);
    await expect(page.locator('#learning-trail')).toBeVisible({ timeout: waitFor(10_000) });
    // Play starts a game; everything else on the sheet is touched.
    const leave = /Back to play|trailPlay=|^Play /;
    const faults = await touchAll(page, '#learning-trail', leave);
    await leaveBy(page, '#learning-trail', /Back to play/);
    await expect(page.locator('#learning-trail')).toBeHidden();
    await gameAnswers(page, faults);
  });

  test('the "new version" bar', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    // No new version is on its way in a test, so the bar is shown by hand; its button then does nothing.
    await page.evaluate(() => {
      const bar = document.getElementById('update-bar')!;
      bar.hidden = false;
      bar.dataset.state = 'ready';
      bar.querySelector('.ub-say')!.textContent = 'New version ready';
      bar.querySelector('.ub-btn')!.textContent = 'Update';
    });
    await expect(page.locator('#update-bar .ub-btn')).toBeVisible();
    const faults = await touchAll(page, '#update-bar', NONE);
    await page.evaluate(() => (document.getElementById('update-bar')!.hidden = true));
    await gameAnswers(page, faults);
  });

  test('the play-test tools: the feedback panel and the view tools (never on a child\'s device)', async ({ page }) => {
    // They are in a play-test build only (src/core/playtestGate.ts): VITE_PLAYTEST_TOOLS=1 npx playwright test tests/e2e/stuck-fingers.spec.ts
    test.skip(process.env.VITE_PLAYTEST_TOOLS !== '1', 'the play-test tools are not in a release build');
    test.slow();
    await page.goto('./?look=lantern&debug=1&tools=1');
    await expectScene(page, 'home');
    await expect(page.locator('#feedback-ui .fb-hud')).toBeVisible();
    // The view tools: the button that opens them, then zoom and tilt; the held press moves the view, so it is put back.
    const faults = await touchAll(page, '#view-tools', NONE);
    await page.locator('#view-tools [data-vt="reset"]').tap();
    // The feedback tray, then the note card a snap opens: every button but the ones that save, send or wipe.
    const cdp = await page.context().newCDPSession(page);
    const at = async (sel: string) => {
      const box = (await page.locator(sel).boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    await touch(cdp, page, await at('[data-fb="tray"]'));
    await expect(page.locator('[data-fb="drawer"]')).toBeVisible({ timeout: waitFor(8_000) });
    const keep = /fb=(export|clear-sent|drawer-snap|close-drawer|save|cancel|retake)|fbAction=/;
    faults.push(...(await touchAll(page, '[data-fb="drawer"]', keep)));
    await touch(cdp, page, await at('[data-fb="close-drawer"]'), 300);
    await expect(page.locator('[data-fb="drawer"]')).toBeHidden();
    await touch(cdp, page, await at('[data-fb="snap"]'));
    await expect(page.locator('[data-fb="composer"]')).toBeVisible({ timeout: waitFor(8_000) });
    faults.push(...(await touchAll(page, '[data-fb="composer"]', /fb=(save|cancel|retake|expand-draw)/)));
    await touch(cdp, page, await at('[data-fb="cancel"]'), 300);
    await expect(page.locator('[data-fb="composer"]')).toBeHidden();
    await cdp.detach();
    await gameAnswers(page, faults);
  });
});

test.describe('the greenhouse rack', () => {
  test('three taps on a tool leave no finger down, and the lift of a held press does not answer the question that appears under it', async ({ page }) => {
    test.slow();
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await openStudio(page, 'greenhouse');
    const greenhouse = page.getByRole('dialog', { name: 'Garden Greenhouse' });
    await expect(greenhouse).toHaveAttribute('data-lesson', '0');
    const button = (name: string) => greenhouse.getByRole('button', { name, exact: true });
    // Every click that reaches a stage card is written down: none may come from a touch on a tool.
    await greenhouse.evaluate((el) => {
      el.dataset.cardClicks = '';
      el.addEventListener('click', (e) => {
        const key = (e.target as HTMLElement).closest<HTMLElement>('button')?.dataset.key ?? '';
        if (key.startsWith('stage-')) el.dataset.cardClicks += key + ' ';
      }, true);
    });

    // The seed, then three drops: the taps that left all three of the game's fingers down.
    await button('seed packet').tap();
    await expect(greenhouse).toHaveAttribute('data-lesson', '1');
    for (let i = 0; i < 3; i++) await button('watering can').tap();
    await expect(greenhouse).toHaveAttribute('data-lesson', '2');
    expect(await fingers(page)).toEqual({ down: [], lost: 0 });

    // On to the bloom. The last sunbeam is pressed as a finger presses: down, held 800 ms, lifted.
    for (const [tool, count] of [['sunbeam', 2], ['watering can', 2], ['sunbeam', 3]] as const) for (let i = 0; i < count; i++) await button(tool).tap();
    await expect(greenhouse).toHaveAttribute('data-lesson', '4');
    const box = (await button('sunbeam').boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    await touch(cdp, page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, 800);
    await cdp.detach();
    // The tools are gone and the stage cards lie where they were: one is under the finger that just lifted.
    await expect(greenhouse).toHaveAttribute('data-lesson', '5');
    await expect(button('sunbeam')).toBeHidden();
    const under = await page.evaluate(([x, y]) => (document.elementFromPoint(x!, y!) as HTMLElement | null)?.closest<HTMLElement>('button')?.dataset.key ?? '', [box.x + box.width / 2, box.y + box.height / 2]);
    expect(under, 'a stage card lies under the lifted finger').toMatch(/^stage-/);
    await page.waitForTimeout(600);
    await expect(greenhouse).toHaveAttribute('data-card-clicks', '');
    await expect(greenhouse).toHaveAttribute('data-lesson', '5');
    expect(await fingers(page)).toEqual({ down: [], lost: 0 });

    // A card still answers her own tap.
    await button('sprout').tap();
    await expect(greenhouse).toHaveAttribute('data-card-clicks', 'stage-sprout ');
  });
});

test.describe('the way out: the game lets go of a finger that is no longer on the glass', () => {
  test('a dialog that refuses lifts (the old greenhouse rule) no longer costs the game its fingers', async ({ page }) => {
    await page.goto('./?look=lantern');
    const game = page.locator('#game');
    await expectScene(page, 'home');
    // A button over the game with the fault itself: it refuses a touch's lift and not its landing.
    await page.evaluate(() => {
      const bad = document.createElement('button');
      bad.id = 'refuses-lifts';
      bad.style.cssText = 'position:fixed;left:40%;top:45%;width:120px;height:120px;z-index:50';
      bad.addEventListener('touchend', (e) => e.preventDefault(), { passive: false });
      document.body.append(bad);
    });
    for (let i = 1; i <= 4; i++) {
      await page.locator('#refuses-lifts').tap();
      // Each lost lift is made good a moment after it (once the game has had its own turn to hear it): none is down, and the count says how many there were.
      await expect.poll(() => fingers(page), { timeout: waitFor(5_000) }).toEqual({ down: [], lost: i });
    }
    await page.evaluate(() => document.getElementById('refuses-lifts')!.remove());
    await tapSpot(page, SPOTS.map);
    await expect(game).toHaveAttribute('data-map', '1', { timeout: waitFor(10_000) });
  });

  test('a finger held on the game is not let go by other fingers coming and going on a dialog', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await page.evaluate(() => {
      const bad = document.createElement('button');
      bad.id = 'refuses-lifts';
      bad.style.cssText = 'position:fixed;left:40%;top:45%;width:120px;height:120px;z-index:50';
      bad.addEventListener('touchend', (e) => e.preventDefault(), { passive: false });
      document.body.append(bad);
    });
    const canvas = (await page.locator('#game canvas').boundingBox())!;
    const held = { x: canvas.x + canvas.width * 0.5, y: canvas.y + canvas.height * 0.85, id: 1 };
    const bad = (await page.locator('#refuses-lifts').boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    // When the game's first finger went down: the same press all the way through, if it is never let go.
    const pressed = () => page.evaluate(() => (window as unknown as { __klaGame: { input: { pointers: { downTime: number; isDown: boolean }[] } } }).__klaGame.input.pointers[1]!).then((p) => (p.isDown ? p.downTime : -1));
    // One finger rests on the game, and stays.
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [held] });
    expect((await fingers(page)).down).toEqual([1]);
    const since = await pressed();
    expect(since).toBeGreaterThan(0);
    // A second finger taps the faulty button three times (a lift that names a point lifts that point alone).
    for (let i = 1; i <= 3; i++) {
      const other = { x: bad.x + 60, y: bad.y + 60, id: 1 + i };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [held, other] });
      expect((await fingers(page)).down).toEqual([1, 2]);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [other] });
      await page.waitForTimeout(150);
      expect(await pressed()).toBe(since);
    }
    // A finger is still on the glass, so a lost lift is made good only when the next finger lands: two of the three so far.
    expect(await fingers(page)).toEqual({ down: [1, 2], lost: 2 });
    // The resting finger lifts: the page has no finger on it, and the game none either.
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    await expect.poll(() => fingers(page), { timeout: waitFor(5_000) }).toEqual({ down: [], lost: 3 });
  });

  test('a lift the page is never told of (the pressed thing is taken off the page) is made good when the next finger lands', async ({ page }) => {
    await page.goto('./?look=lantern');
    const game = page.locator('#game');
    await expectScene(page, 'home');
    await page.evaluate(() => {
      const gone = document.createElement('button');
      gone.id = 'goes-when-pressed';
      gone.style.cssText = 'position:fixed;left:40%;top:45%;width:120px;height:120px;z-index:50';
      gone.addEventListener('pointerdown', () => setTimeout(() => gone.remove(), 50));
      document.body.append(gone);
    });
    const box = (await page.locator('#goes-when-pressed').boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    await touch(cdp, page, { x: box.x + 60, y: box.y + 60 }, 400);
    await cdp.detach();
    await expect(page.locator('#goes-when-pressed')).toHaveCount(0);
    // The browser sent that lift to the button, which is on no page: the game still counts the finger.
    expect(await fingers(page)).toEqual({ down: [1], lost: 0 });
    // The next finger to land: the lost one is let go first, and this one is heard.
    await tapSpot(page, SPOTS.map);
    await expect(game).toHaveAttribute('data-map', '1', { timeout: waitFor(10_000) });
    expect(await fingers(page)).toEqual({ down: [], lost: 1 });
  });
});
