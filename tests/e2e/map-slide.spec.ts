import { MAP_ARROW } from '../../src/core/layout';
import { expectScene, holdDesign, mapSpot, openMap, SPOTS, tapMapPlace, tapSpot, welcomed } from './helpers';
import { answerCard } from './lantern-helpers';
import { expect, test, waitFor, type Page } from './test';

/*
 * The picture map goes from stop to stop (ow-16): what needs a browser and a finger. The open land is nine tiles wide
 * (ow-22), so the map has three stops. The rules of stops, pins and drags are in tests/unit/mapStops and
 * mapSlide.
 */
test.use({ pinLook: null });
test.setTimeout(waitFor(120_000));

const middle = (side: 'left' | 'right') => {
  const b = MAP_ARROW.box[side];
  return [(b.left + b.right) / 2, (b.top + b.bottom) / 2] as const;
};
/** Bare land on the west stop, off every pin and the guide. */
const GROUND = { x: 900, y: 690 };

interface Step {
  type: 'start' | 'move' | 'end' | 'cancel';
  /** Which finger. */
  id: number;
  x: number;
  y: number;
  /** Wait this long after it. */
  ms?: number;
}

/** Fingers on the glass, each its own touch (Playwright's own touch is one finger). Design px. */
async function fingers(page: Page, steps: Step[]): Promise<void> {
  await page.evaluate(async (all) => {
    const canvas = document.querySelector<HTMLCanvasElement>('#game canvas')!;
    const w = window as unknown as { __down?: Map<number, Touch>; __fingers?: (list: Step[]) => Promise<void> };
    const down = (w.__down ??= new Map());
    // Kept on the page, for a test that must act in the very frame it waits for.
    w.__fingers = async (list) => { for (const s of list) {
      const r = canvas.getBoundingClientRect();
      const clientX = r.left + (s.x / 1180) * r.width;
      const clientY = r.top + (s.y / 820) * r.height;
      const touch = new Touch({ identifier: s.id, target: canvas, clientX, clientY, pageX: clientX, pageY: clientY });
      if (s.type === 'start' || s.type === 'move') down.set(s.id, touch);
      else down.delete(s.id);
      const touches = [...down.values()];
      canvas.dispatchEvent(new TouchEvent(`touch${s.type}`, { bubbles: true, cancelable: true, changedTouches: [touch], touches, targetTouches: touches }));
      await new Promise((done) => setTimeout(done, s.ms ?? 30));
    } };
    await w.__fingers(all);
  }, steps);
}

/** One finger from a point, `dx` to the side in small steps, and up again (or `end`). */
function drag(id: number, from: { x: number; y: number }, dx: number, end: 'end' | 'cancel' | null = 'end'): Step[] {
  const n = 8;
  const steps: Step[] = [{ type: 'start', id, ...from }];
  for (let i = 1; i <= n; i++) steps.push({ type: 'move', id, x: from.x + (dx * i) / n, y: from.y });
  if (end) steps.push({ type: end, id, x: from.x + dx, y: from.y });
  return steps;
}

const game = (page: Page) => page.locator('#game');
const at = async (page: Page, stop: 'west' | 'east' | 'isles'): Promise<void> => {
  await expect(game(page)).toHaveAttribute('data-map-slide', 'still', { timeout: waitFor(5_000) });
  await expect(game(page)).toHaveAttribute('data-map-stop', { west: 'c-2r-1', east: 'c0r-1', isles: 'c3r-1' }[stop]);
};
const nothingOpened = async (page: Page): Promise<void> => {
  await expect(game(page)).toHaveAttribute('data-map', '1');
  await expect(game(page)).toHaveAttribute('data-map-card', 'none');
};

/** Put the keyboard on a control of the map, once it shows (focus on a hidden button goes nowhere). */
async function focusMirror(page: Page, name: string): Promise<void> {
  const button = page.locator(`#a11y-mirrors button[aria-label^="${name}"]`);
  await expect(button).toBeVisible();
  await button.focus();
  await expect(button).toBeFocused();
}

async function theMap(page: Page, child: { calm?: boolean; homeAt?: string } = {}, hints = '3'): Promise<void> {
  await page.addInitScript(([own, seen]) => {
    (window as unknown as { __klaTapSweep: boolean }).__klaTapSweep = true;
    localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], ...own }] }));
    localStorage.setItem('kla.mapHint', seen);
  }, [child, hints] as const);
  await page.goto('/?look=lantern&quality=lite&swoop=0');
  await expectScene(page, 'home');
  await welcomed(page);
  await openMap(page);
}

test('the arrow takes a child to the land beside it and back, and a pin there opens', async ({ page }) => {
  await theMap(page);
  await at(page, 'west');
  await expect(game(page)).toHaveAttribute('data-map-arrows', /^right\*?:\d+,\d+$/);
  // Painting stands on the west only, Christmas on both.
  expect(await game(page).getAttribute('data-map-pins-shown')).toContain('painting');
  const before = await mapSpot(page, 'christmas');
  await holdDesign(page, ...middle('right'));
  await at(page, 'east');
  await expect(game(page)).toHaveAttribute('data-map-arrows', /^left\*?:\d+,\d+ right\*?:\d+,\d+$/);
  expect(await game(page).getAttribute('data-map-pins-shown')).not.toContain('painting');
  const after = await mapSpot(page, 'christmas');
  expect(Math.abs(before.x - 564 - after.x)).toBeLessThan(40);
  await nothingOpened(page);
  // The pin is where it says: a press opens its card; then the card goes and the arrow is back.
  await page.waitForTimeout(450);
  await holdDesign(page, after.x, after.y);
  await expect(game(page)).toHaveAttribute('data-map-card', 'christmas');
  await expect(game(page)).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(5_000) });
  await tapSpot(page, SPOTS.mapClose);
  await expect(game(page)).toHaveAttribute('data-map-card', 'none');
  await holdDesign(page, ...middle('left'));
  await at(page, 'west');
});

test('a finger drags the land: far enough goes on, a little goes back, and nothing opens from a drag', async ({ page }) => {
  await theMap(page);
  const pin = await mapSpot(page, 'house');
  await fingers(page, drag(1, pin, -100)); // from a pin, and not far enough
  await at(page, 'west');
  await nothingOpened(page);
  await fingers(page, drag(1, GROUND, 200)); // to the end of the land: it gives and comes back
  await at(page, 'west');
  await fingers(page, drag(1, pin, -200));
  await at(page, 'east');
  await nothingOpened(page);
  // There and back in one drag is a change of mind: where the finger lifts is what counts.
  await fingers(page, [...drag(1, { x: 500, y: 690 }, 300, null), { type: 'move', id: 1, x: 560, y: 690 }, { type: 'end', id: 1, x: 560, y: 690 }]);
  await at(page, 'east');
  await nothingOpened(page);
});

test('a palm resting on a pin opens nothing when another finger has dragged the land', async ({ page }) => {
  await theMap(page);
  const palm = await mapSpot(page, 'letters');
  await fingers(page, [{ type: 'start', id: 1, ...palm }, ...drag(2, GROUND, -300, null), { type: 'end', id: 1, ...palm, ms: 100 }]);
  await expect(game(page)).toHaveAttribute('data-map-slide', 'moving');
  await nothingOpened(page);
  await fingers(page, [{ type: 'start', id: 1, x: 700, y: 400 }, { type: 'end', id: 2, x: GROUND.x - 300, y: GROUND.y }]);
  await at(page, 'east');
  await fingers(page, [{ type: 'end', id: 1, x: 700, y: 400, ms: 100 }]);
  await nothingOpened(page);
  // And the next finger is a tap like any other.
  await page.waitForTimeout(450);
  const shore = await mapSpot(page, 'shore');
  await holdDesign(page, shore.x, shore.y);
  await expect(game(page)).toHaveAttribute('data-map-card', 'shore');
});

test('a touch the tablet takes away leaves the land on the nearest stop', async ({ page }) => {
  await theMap(page);
  await fingers(page, drag(1, GROUND, -200, 'cancel')); // past the 140 px of a real lift, but nearer to where it was
  await at(page, 'west');
  await fingers(page, drag(1, GROUND, -400, 'cancel'));
  await at(page, 'east');
  await nothingOpened(page);
});

test('what a child presses while the land moves is not lost: the ground answers, and the map stays', async ({ page }) => {
  await theMap(page);
  const [x, y] = middle('right');
  await fingers(page, [{ type: 'start', id: 1, x, y }, { type: 'end', id: 1, x, y, ms: 40 }, { type: 'start', id: 1, ...GROUND, ms: 20 }, { type: 'end', id: 1, ...GROUND }]);
  await at(page, 'east');
  await expect(game(page)).toHaveAttribute('data-map-answer', `${GROUND.x},${GROUND.y}`);
  await nothingOpened(page);
  // A quick second tap where the arrow was: a ring, not a walk.
  await fingers(page, [{ type: 'start', id: 1, x, y }, { type: 'end', id: 1, x, y }]);
  await nothingOpened(page);
});

test('by keyboard in Calm: the arrow says where it leads, the focus waits on the way back, and nothing slides', async ({ page }) => {
  await theMap(page, { calm: true });
  const arrow = (name: string) => page.locator(`#a11y-mirrors button[aria-label^="${name}"]`);
  await expect(arrow('See the beach side')).toBeVisible();
  // The arrow is made new when its picture has loaded, and its button is hidden for a few frames then: a focus in that gap goes nowhere.
  await expect(async () => {
    await arrow('See the beach side').focus();
    await expect(arrow('See the beach side')).toBeFocused({ timeout: 500 });
  }).toPass({ timeout: waitFor(10_000) });
  await page.evaluate(() => {
    const el = document.getElementById('game')!;
    const seen = ((window as unknown as { __focus: string[] }).__focus = [] as string[]);
    const note = (): void => {
      const now = document.activeElement?.getAttribute('aria-label') ?? 'nothing';
      if (seen[seen.length - 1] !== now) seen.push(now);
      if (el.dataset.mapStop !== 'c0r-1' || el.dataset.mapSlide !== 'still') requestAnimationFrame(note);
    };
    note();
  });
  await page.keyboard.press('Enter');
  await at(page, 'east');
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')).toMatch(/^See the orchard side/);
  // The focus was never anywhere else on the way.
  expect((await page.evaluate(() => (window as unknown as { __focus: string[] }).__focus)).filter((n) => !/^See the (beach|orchard) side/.test(n))).toEqual([]);
  await expect(page.locator('#a11y-mirrors .a11y-status')).toHaveText('The beach side');
  expect(await page.evaluate(() => document.activeElement?.matches(':focus-visible'))).toBe(true);
});

test('the way back wears the child’s own face and the lantern of the day’s place', async ({ page }) => {
  await theMap(page, { homeAt: 'painting' });
  await at(page, 'west');
  // Both are on this stop: nothing on the arrow, and the lantern hangs on the pin, its picture too (it loads after the pin is drawn).
  await expect(game(page)).toHaveAttribute('data-map-arrows', /^right:/);
  const hanging = () =>
    page.evaluate(() => {
      interface Thing { name: string; visible: boolean; list?: Thing[] }
      const scene = (window as unknown as { __klaGame: { scene: { getScene(k: string): { children: { list: Thing[] } } } } }).__klaGame.scene.getScene('map');
      const find = (list: Thing[]): Thing | undefined => {
        for (const t of list) {
          const hit = t.name === 'map-todays-lantern' ? t : t.list && find(t.list);
          if (hit) return hit;
        }
        return undefined;
      };
      return find(scene.children.list)?.list?.length ?? 0;
    });
  await expect.poll(hanging).toBe(2);
  await holdDesign(page, ...middle('right'));
  await at(page, 'east');
  await expect(game(page)).toHaveAttribute('data-map-arrows', /^left\*@:/);
  await expect(page.locator('#a11y-mirrors button[aria-label="See the orchard side, you are there, today\'s place is there"]')).toHaveCount(1);
});

test('the first openings show that the land moves: a nudge, and it is home again', async ({ page }) => {
  await theMap(page, {}, '0');
  const pins = await game(page).getAttribute('data-map-pins');
  const seen = () => page.evaluate(() => localStorage.getItem('kla.mapHint'));
  await expect.poll(seen).toBe('1');
  await page.waitForTimeout(waitFor(1_200));
  await at(page, 'west');
  expect(await game(page).getAttribute('data-map-pins')).toBe(pins);
  // A child who has dragged the land knows it.
  await fingers(page, drag(1, GROUND, -200));
  await at(page, 'east');
  expect(await seen()).toBe('3');
});

test('by keyboard the focus can be seen after a place’s card opens and after it closes', async ({ page }) => {
  await theMap(page);
  await focusMirror(page, 'Christmas');
  const ring = () => page.evaluate(() => !!document.activeElement?.matches('#a11y-mirrors .a11y-mirror:focus-visible'));
  await page.keyboard.press('Enter');
  await expect(game(page)).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(5_000) });
  await expect.poll(ring).toBe(true);
  await focusMirror(page, 'Back to play');
  await page.keyboard.press('Enter');
  await expect(game(page)).toHaveAttribute('data-map-card', 'none');
  await expect.poll(ring).toBe(true);
});

/** Tap the right arrow and, while the land is on its way, put a finger on a pin where it is at that moment; it lifts `ms` later in the same place (`first`: what else happens just before). With `ms` 0 and something to follow, all of it happens without leaving the page, so that the land is still moving on a busy machine too. */
async function pressPassingPin(page: Page, id: string, ms: number, then: Step[] = [], first?: () => Promise<void>): Promise<void> {
  const [x, y] = middle('right');
  await fingers(page, [{ type: 'start', id: 1, x, y }, { type: 'end', id: 1, x, y, ms: 0 }]);
  const spot = await page.evaluate(async ([name, now]) => {
    interface Thing { name: string; x: number; y: number; list?: Thing[] }
    const scene = (window as unknown as { __klaGame: { scene: { getScene(k: string): { children: { list: Thing[] } } } } }).__klaGame.scene.getScene('map');
    const find = (list: Thing[]): Thing | undefined => list.map((t) => (t.name === name ? t : t.list && find(t.list))).find(Boolean);
    const pin = find(scene.children.list)!;
    const from = pin.x;
    while (pin.x > from - 60) await new Promise(requestAnimationFrame); // well on its way
    const canvas = document.querySelector<HTMLCanvasElement>('#game canvas')!;
    const r = canvas.getBoundingClientRect();
    const at = { x: pin.x - 20, y: pin.y };
    const clientX = r.left + (at.x / 1180) * r.width;
    const clientY = r.top + (at.y / 820) * r.height;
    const touch = new Touch({ identifier: 7, target: canvas, clientX, clientY, pageX: clientX, pageY: clientY });
    (window as unknown as { __down: Map<number, Touch> }).__down.set(7, touch); // still on the glass for what comes next (`fingers`)
    canvas.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, changedTouches: [touch], touches: [touch], targetTouches: [touch] }));
    if (now.length) await (window as unknown as { __fingers: (list: Step[]) => Promise<void> }).__fingers([{ type: 'end', id: 7, ...at, ms: 0 }, ...now]);
    return at;
  }, [`map-${id}`, ms === 0 ? then : []] as const);
  if (ms === 0 && then.length) return;
  await page.waitForTimeout(ms);
  await first?.();
  await fingers(page, [{ type: 'end', id: 7, ...spot, ms: then.length ? 60 : 0 }, ...then]);
}

for (const [when, ms] of [['while it still moves', 60], ['after it has come to rest', 900]] as const) {
  test(`a place pressed while the land moves opens, its finger lifted ${when}`, async ({ page }) => {
    await theMap(page);
    await pressPassingPin(page, 'shore', ms);
    await expect(game(page)).toHaveAttribute('data-map-card', 'shore');
    await expect(game(page)).toHaveAttribute('data-map-stop', 'c0r-1');
  });
}

test('a place pressed while the land moves gives way to a place pressed after it, whichever finger lifts first', async ({ page }) => {
  await theMap(page);
  await page.evaluate(() => {
    const el = document.getElementById('game')!;
    const seen = ((window as unknown as { __cards: string[] }).__cards = [] as string[]);
    new MutationObserver(() => seen.push(el.dataset.mapCard!)).observe(el, { attributeFilter: ['data-map-card'] });
  });
  const lifts: Step[] = [];
  await pressPassingPin(page, 'shore', 900, lifts, async () => {
    const later = await mapSpot(page, 'christmas');
    await fingers(page, [{ type: 'start', id: 2, ...later, ms: 60 }]);
    lifts.push({ type: 'end', id: 2, ...later });
  });
  await expect(game(page)).toHaveAttribute('data-map-card', 'christmas');
  expect(await page.evaluate(() => (window as unknown as { __cards: string[] }).__cards)).not.toContain('shore');
});

test('a place pressed while the land moves does not open on a map that is put away', async ({ page }) => {
  await theMap(page);
  await pressPassingPin(page, 'shore', 0, [{ type: 'start', id: 2, ...SPOTS.mapClose, ms: 20 }, { type: 'end', id: 2, ...SPOTS.mapClose }]);
  await expect(game(page)).toHaveAttribute('data-map', '0');
  await page.waitForTimeout(700);
  await expect(game(page)).toHaveAttribute('data-map-card', 'none');
});

test('ground pressed on the way answers with a ring even when the finger lifts at rest, and a palm that was down before does nothing', async ({ page }) => {
  await theMap(page);
  const [x, y] = middle('right');
  await fingers(page, [{ type: 'start', id: 1, x, y }, { type: 'end', id: 1, x, y, ms: 40 }, { type: 'start', id: 1, ...GROUND, ms: 1_000 }, { type: 'end', id: 1, ...GROUND, ms: 100 }]);
  await at(page, 'east');
  await expect(game(page)).toHaveAttribute('data-map-answer', `${GROUND.x},${GROUND.y}`);
  await nothingOpened(page);
  const back = middle('left');
  await fingers(page, [{ type: 'start', id: 3, ...GROUND, ms: 80 }, { type: 'start', id: 1, x: back[0], y: back[1], ms: 80 }, { type: 'end', id: 1, x: back[0], y: back[1], ms: 1_200 }, { type: 'end', id: 3, ...GROUND, ms: 100 }]);
  await at(page, 'west');
  await nothingOpened(page);
});

test('a tap during the first nudge opens its card, and no pin comes back around it', async ({ page }) => {
  await theMap(page, {}, '0');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('kla.mapHint'))).toBe('1');
  const pin = await mapSpot(page, 'maker');
  await fingers(page, [{ type: 'start', id: 1, ...pin, ms: 70 }, { type: 'end', id: 1, ...pin }]);
  await expect(game(page)).toHaveAttribute('data-map-card', 'maker');
  await page.waitForTimeout(500);
  const shown = await page.evaluate(() => {
    interface Thing { name: string; visible: boolean; list?: Thing[] }
    const scene = (window as unknown as { __klaGame: { scene: { getScene(k: string): { children: { list: Thing[] } } } } }).__klaGame.scene.getScene('map');
    const find = (list: Thing[]): Thing | undefined => list.map((t) => (t.name === 'map-marks' ? t : t.list && find(t.list))).find(Boolean);
    return find(scene.children.list)!.list!.filter((t) => t.visible && t.name).map((t) => t.name);
  });
  expect(shown).toEqual([]);
});

test('"Back to play" works while another finger holds the land', async ({ page }) => {
  await theMap(page);
  await fingers(page, [...drag(1, GROUND, -60, null), { type: 'start', id: 2, ...SPOTS.mapClose, ms: 100 }, { type: 'end', id: 2, ...SPOTS.mapClose }]);
  await expect(game(page)).toHaveAttribute('data-map', '0');
});

test('an arrow whose picture arrives under the finger still takes the child there', async ({ page }) => {
  let arrive = (): void => undefined;
  const held = new Promise<void>((done) => (arrive = done));
  await page.route('**/map-arrows*.webp*', async (route) => {
    await held;
    await route.continue();
  });
  await theMap(page);
  const [x, y] = middle('right');
  await fingers(page, [{ type: 'start', id: 1, x, y }]);
  const here = page.waitForResponse((r) => r.url().includes('map-arrows'));
  arrive();
  await here;
  await page.waitForTimeout(400);
  await fingers(page, [{ type: 'end', id: 1, x, y }]);
  await at(page, 'east');
});

test('a touch the tablet takes away from an arrow or a pin is no tap', async ({ page }) => {
  await theMap(page);
  const [x, y] = middle('right');
  const pin = await mapSpot(page, 'house');
  await fingers(page, [{ type: 'start', id: 1, x, y, ms: 100 }, { type: 'cancel', id: 1, x, y, ms: 100 }, { type: 'start', id: 1, ...pin, ms: 100 }, { type: 'cancel', id: 1, ...pin, ms: 100 }]);
  await at(page, 'west');
  await nothingOpened(page);
  // And the keyboard still works after it.
  await focusMirror(page, 'Christmas');
  await page.keyboard.press('Enter');
  await expect(game(page)).toHaveAttribute('data-map-card', 'christmas');
});

test('in Calm a second Enter goes back, and the focus with it', async ({ page }) => {
  await theMap(page, { calm: true });
  await focusMirror(page, 'See the beach side');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label')?.startsWith('See the orchard side'), undefined, { polling: 'raf', timeout: waitFor(5_000) });
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')).toMatch(/^See the beach side/);
  await at(page, 'west');
});

test("a palm that lay on the ground while a card came and went does not send the guide off", async ({ page }) => {
  await page.goto('/?look=lantern&quality=lite&swoop=0');
  await expectScene(page, 'home');
  await welcomed(page);
  await openMap(page);
  const palm = { x: 420, y: 180 };
  const pin = await mapSpot(page, 'shore');
  await fingers(page, [{ type: 'start', id: 1, ...palm, ms: 80 }, { type: 'start', id: 2, ...pin, ms: 80 }, { type: 'end', id: 2, ...pin }]);
  await expect(game(page)).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(5_000) });
  await fingers(page, [{ type: 'start', id: 2, ...SPOTS.mapClose, ms: 80 }, { type: 'end', id: 2, ...SPOTS.mapClose }]);
  await expect(game(page)).toHaveAttribute('data-map-card', 'none');
  await fingers(page, [{ type: 'end', id: 1, ...palm, ms: 100 }]);
  await nothingOpened(page);
});

for (const [what, spot] of [['the ground', () => ({ x: 420, y: 180 })], ['the edge of the screen', () => ({ x: 8, y: 450 })], ['another place', (page: Page) => mapSpot(page, 'house')]] as const) {
  test(`a palm that lay on ${what} and lifts first does not choose, however long the finger on a place stays down`, async ({ page }) => {
    await theMap(page);
    const palm = await spot(page);
    const pin = await mapSpot(page, 'shore');
    await fingers(page, [{ type: 'start', id: 1, ...palm, ms: 1_000 }, { type: 'start', id: 2, ...pin, ms: 80 }, { type: 'end', id: 1, ...palm, ms: 1_200 }, { type: 'end', id: 2, ...pin }]);
    await expect(game(page)).toHaveAttribute('data-map-card', 'shore');
  });
}

test('a place pressed while a tap waits for a resting thumb has the say', async ({ page }) => {
  await theMap(page);
  const thumb = await mapSpot(page, 'shore');
  const pin = await mapSpot(page, 'letters');
  await fingers(page, [
    { type: 'start', id: 1, ...SPOTS.mapClose, ms: 80 }, { type: 'start', id: 2, ...thumb, ms: 80 }, { type: 'end', id: 1, ...SPOTS.mapClose, ms: 500 },
    { type: 'start', id: 3, ...pin, ms: 400 }, { type: 'end', id: 3, ...pin },
  ]);
  await expect(game(page)).toHaveAttribute('data-map-card', 'letters');
});

test("a palm that lifts first gives way to the finger on a place", async ({ page }) => {
  await page.goto('/?look=lantern&quality=lite&swoop=0');
  await expectScene(page, 'home');
  await welcomed(page);
  await openMap(page);
  const palm = { x: 420, y: 180 };
  const pin = await mapSpot(page, 'shore');
  await fingers(page, [{ type: 'start', id: 1, ...palm, ms: 80 }, { type: 'start', id: 2, ...pin, ms: 80 }, { type: 'end', id: 1, ...palm, ms: 100 }]);
  await nothingOpened(page);
  await fingers(page, [{ type: 'end', id: 2, ...pin }]);
  await expect(game(page)).toHaveAttribute('data-map-card', 'shore');
});

for (const [what, rest] of [['a thumb on the edge of the screen', () => ({ x: 8, y: 450 })], ['a palm on a pin', (page: Page) => mapSpot(page, 'shore')]] as const) {
  test(`with ${what}, a tap on the ground still sends the guide there`, async ({ page }) => {
    await page.goto('/?look=lantern&quality=lite&swoop=0');
    await expectScene(page, 'home');
    await welcomed(page);
    await openMap(page);
    const resting = await rest(page);
    const ground = { x: 420, y: 180 };
    const before = await game(page).getAttribute('data-guide-at');
    await fingers(page, [{ type: 'start', id: 1, ...resting, ms: 80 }, { type: 'start', id: 2, ...ground, ms: 80 }, { type: 'end', id: 2, ...ground, ms: 100 }]);
    await expect(game(page)).toHaveAttribute('data-map', '0');
    await expect(game(page)).toHaveAttribute('data-map-card', 'none');
    await expect(game(page)).not.toHaveAttribute('data-guide-at', before ?? '');
  });
}

test('a thumb that rests on the edge of the screen while another finger drags the land does not close the map', async ({ page }) => {
  await theMap(page);
  const edge = { x: 8, y: 450 };
  await fingers(page, [{ type: 'start', id: 2, ...edge, ms: 60 }, ...drag(1, GROUND, -400)]);
  await at(page, 'east');
  await fingers(page, [{ type: 'end', id: 2, ...edge, ms: 100 }]);
  await nothingOpened(page);
});

test('a press on "Back to play" counts although another finger then drags the land', async ({ page }) => {
  await theMap(page);
  await fingers(page, [{ type: 'start', id: 2, ...SPOTS.mapClose, ms: 60 }, ...drag(1, GROUND, -60, null), { type: 'end', id: 2, ...SPOTS.mapClose }]);
  await expect(game(page)).toHaveAttribute('data-map', '0');
});

test('a finger that comes down just as an arrow appears there, before the arrow can be pressed, is answered', async ({ page }) => {
  await theMap(page);
  const [x, y] = middle('right');
  const back = middle('left'); // no arrow there on the first stop
  await fingers(page, [{ type: 'start', id: 1, x, y }, { type: 'end', id: 1, x, y, ms: 0 }]);
  await page.evaluate(async ([bx, by]) => {
    const el = document.getElementById('game')!;
    const still = (): boolean => el.dataset.mapSlide === 'still';
    // Right behind the frame in which the land comes to rest: a new button takes input from the next frame on.
    if (!still()) await new Promise<void>((done) => new MutationObserver((_, o) => void (still() && (o.disconnect(), done()))).observe(el, { attributeFilter: ['data-map-slide'] }));
    await (window as unknown as { __fingers: (list: Step[]) => Promise<void> }).__fingers([{ type: 'start', id: 1, x: bx, y: by, ms: 120 }, { type: 'end', id: 1, x: bx, y: by }]);
  }, back);
  await expect(game(page)).toHaveAttribute('data-map-answer', `${back[0]},${back[1]}`);
  await at(page, 'east');
  await nothingOpened(page);
});

test('opened from inside a place, a quick second tap on the arrow is answered too', async ({ page }) => {
  await theMap(page);
  await tapSpot(page, SPOTS.mapClose);
  await expect(game(page)).toHaveAttribute('data-map', '0');
  await openMap(page);
  await tapMapPlace(page, 'letters');
  await expect(game(page)).toHaveAttribute('data-card', 'letters', { timeout: waitFor(40_000) });
  await answerCard(page, 'go');
  await expect(game(page)).toHaveAttribute('data-scene', /^world:letters/, { timeout: waitFor(30_000) });
  await welcomed(page);
  await openMap(page);
  const [x, y] = middle('right');
  await fingers(page, [{ type: 'start', id: 1, x, y }, { type: 'end', id: 1, x, y, ms: 0 }]);
  await expect(game(page)).toHaveAttribute('data-map-slide', 'moving');
  await page.evaluate(async () => {
    while (document.getElementById('game')!.dataset.mapSlide !== 'still') await new Promise(requestAnimationFrame);
  });
  await fingers(page, [{ type: 'start', id: 1, x, y }, { type: 'end', id: 1, x, y }]);
  await expect(game(page)).toHaveAttribute('data-map-answer', `${x},${y}`);
  await nothingOpened(page);
});

test('"Back to play" gives way to a place pressed after it, whichever finger lifts first', async ({ page }) => {
  await theMap(page);
  const pin = await mapSpot(page, 'shore');
  await fingers(page, [{ type: 'start', id: 1, ...SPOTS.mapClose, ms: 80 }, { type: 'start', id: 2, ...pin, ms: 80 }, { type: 'end', id: 1, ...SPOTS.mapClose, ms: 100 }, { type: 'end', id: 2, ...pin }]);
  await expect(game(page)).toHaveAttribute('data-map-card', 'shore');
  await page.waitForTimeout(900); // and the press that gave way is spent
  await expect(game(page)).toHaveAttribute('data-map', '1');
  await expect(game(page)).toHaveAttribute('data-map-card', 'shore');
});

test('a thumb that comes to rest on a place does not swallow "Back to play"', async ({ page }) => {
  await theMap(page);
  const pin = await mapSpot(page, 'shore');
  await fingers(page, [{ type: 'start', id: 1, ...SPOTS.mapClose, ms: 80 }, { type: 'start', id: 2, ...pin, ms: 80 }, { type: 'end', id: 1, ...SPOTS.mapClose }]);
  await expect(game(page)).toHaveAttribute('data-map', '0', { timeout: waitFor(5_000) });
});

test('a finger that slides off its place and lifts has chosen nothing, and neither has a hand that lay there before', async ({ page }) => {
  await theMap(page);
  const palm = await mapSpot(page, 'shore');
  const pin = await mapSpot(page, 'letters');
  const off = { x: pin.x, y: pin.y - 110 };
  await fingers(page, [{ type: 'start', id: 1, ...palm, ms: 80 }, { type: 'start', id: 2, ...pin, ms: 80 }, { type: 'move', id: 2, ...off, ms: 60 }, { type: 'end', id: 2, ...off, ms: 100 }]);
  await fingers(page, [{ type: 'end', id: 1, ...palm, ms: 100 }]);
  await nothingOpened(page);
});

test('a later touch the tablet takes away does not spend the finger that is still on a place', async ({ page }) => {
  await theMap(page);
  const pin = await mapSpot(page, 'shore');
  const other = await mapSpot(page, 'letters');
  await fingers(page, [{ type: 'start', id: 1, ...pin, ms: 80 }, { type: 'start', id: 2, ...other, ms: 80 }, { type: 'cancel', id: 2, ...other, ms: 100 }, { type: 'end', id: 1, ...pin }]);
  await expect(game(page)).toHaveAttribute('data-map-card', 'shore');
});
