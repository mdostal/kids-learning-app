import { MAP_ARROW } from '../../src/core/layout';
import { expectScene, holdDesign, mapSpot, openMap, SPOTS, tapSpot, welcomed } from './helpers';
import { expect, test, waitFor, type Page } from './test';

/*
 * The picture map goes from stop to stop (ow-16): what needs a browser and a finger. `?map=wide` shows the map with the
 * coast, two columns more than today's open land, so it has two stops; the picture of the new columns is not in the
 * build, which is how the map looks while it loads. The rules of stops, pins and drags are in tests/unit/mapStops and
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
  await page.evaluate(async (list) => {
    const canvas = document.querySelector<HTMLCanvasElement>('#game canvas')!;
    const w = window as unknown as { __down?: Map<number, Touch> };
    const down = (w.__down ??= new Map());
    for (const s of list) {
      const r = canvas.getBoundingClientRect();
      const clientX = r.left + (s.x / 1180) * r.width;
      const clientY = r.top + (s.y / 820) * r.height;
      const touch = new Touch({ identifier: s.id, target: canvas, clientX, clientY, pageX: clientX, pageY: clientY });
      if (s.type === 'start' || s.type === 'move') down.set(s.id, touch);
      else down.delete(s.id);
      const touches = [...down.values()];
      canvas.dispatchEvent(new TouchEvent(`touch${s.type}`, { bubbles: true, cancelable: true, changedTouches: [touch], touches, targetTouches: touches }));
      await new Promise((done) => setTimeout(done, s.ms ?? 30));
    }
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
const at = async (page: Page, stop: 'west' | 'east'): Promise<void> => {
  await expect(game(page)).toHaveAttribute('data-map-slide', 'still', { timeout: waitFor(5_000) });
  await expect(game(page)).toHaveAttribute('data-map-stop', stop === 'west' ? 'c-2r-1' : 'c0r-1');
};
const nothingOpened = async (page: Page): Promise<void> => {
  await expect(game(page)).toHaveAttribute('data-map', '1');
  await expect(game(page)).toHaveAttribute('data-map-card', 'none');
};

async function wideMap(page: Page, child: { calm?: boolean; homeAt?: string } = {}, hints = '3'): Promise<void> {
  await page.addInitScript(([own, seen]) => {
    (window as unknown as { __klaTapSweep: boolean }).__klaTapSweep = true;
    localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], ...own }] }));
    localStorage.setItem('kla.mapHint', seen);
  }, [child, hints] as const);
  await page.goto('/?look=lantern&quality=lite&map=wide&swoop=0');
  await expectScene(page, 'home');
  await welcomed(page);
  await openMap(page);
}

test('the arrow takes a child to the land beside it and back, and a pin there opens', async ({ page }) => {
  await wideMap(page);
  await at(page, 'west');
  await expect(game(page)).toHaveAttribute('data-map-arrows', /^right\*?:\d+,\d+$/);
  // Painting stands on the west only, Christmas on both.
  expect(await game(page).getAttribute('data-map-pins-shown')).toContain('painting');
  const before = await mapSpot(page, 'christmas');
  await holdDesign(page, ...middle('right'));
  await at(page, 'east');
  await expect(game(page)).toHaveAttribute('data-map-arrows', /^left\*?:\d+,\d+$/);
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
  await wideMap(page);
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
  await wideMap(page);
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
  await wideMap(page);
  await fingers(page, drag(1, GROUND, -200, 'cancel')); // past the 140 px of a real lift, but nearer to where it was
  await at(page, 'west');
  await fingers(page, drag(1, GROUND, -400, 'cancel'));
  await at(page, 'east');
  await nothingOpened(page);
});

test('what a child presses while the land moves is not lost: the ground answers, and the map stays', async ({ page }) => {
  await wideMap(page);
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
  await wideMap(page, { calm: true });
  const arrow = (name: string) => page.locator(`#a11y-mirrors button[aria-label^="${name}"]`);
  await expect(arrow('See the beach side')).toBeVisible();
  await arrow('See the beach side').focus();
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
  await wideMap(page, { homeAt: 'painting' });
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
  await wideMap(page, {}, '0');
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
  await wideMap(page);
  await page.locator('#a11y-mirrors button[aria-label^="Christmas"]').focus();
  const ring = () => page.evaluate(() => !!document.activeElement?.matches('#a11y-mirrors .a11y-mirror:focus-visible'));
  await page.keyboard.press('Enter');
  await expect(game(page)).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(5_000) });
  await expect.poll(ring).toBe(true);
  await page.locator('#a11y-mirrors button[aria-label="Back to play"]').focus();
  await page.keyboard.press('Enter');
  await expect(game(page)).toHaveAttribute('data-map-card', 'none');
  await expect.poll(ring).toBe(true);
});

test("today's map has one stop: no arrow, and a drag moves nothing", async ({ page }) => {
  await page.goto('/?look=lantern&quality=lite&swoop=0');
  await expectScene(page, 'home');
  await welcomed(page);
  await openMap(page);
  const pins = await game(page).getAttribute('data-map-pins');
  await fingers(page, drag(1, await mapSpot(page, 'shore'), -300));
  expect(await game(page).getAttribute('data-map-arrows')).toBeNull();
  expect(await game(page).getAttribute('data-map-pins')).toBe(pins);
  await nothingOpened(page);
});
