import { expect, test, waitFor, type Page } from './test';
import { DESIGN, expectScene, openMap, recordSpeech, spoken, SPOTS, tapDesign, tapMapPlace, tapSpot } from './helpers';
import { nearestNode, toScreen, trailBetween, TRAIL_NODES, type Pt } from '../../src/core/lantern/homeMap';
import { COCOA_STOP } from '../../src/core/layout';
import { FRIEND_SPOTS } from '../../src/core/lantern/friends';
import { bakedAt } from '../../src/core/lantern/bakedProps';
import { answerCard, mapSettled, signOnScreen, walkTrail } from './lantern-helpers';

/*
 * src/core/lantern/cocoa.ts reads worldSnow.json without an import attribute, which the test runner cannot load,
 * so the cocoa places come from the bake here, the way cocoa.ts places them (`bakedSpot`).
 */

/**
 * The kettle's junction: the founder moved the kettle from Sled Hill to the south of the plaza
 * (Dev Mode, 12-19 and 12-20), so its junction is the nearest one there, where a child sees it and taps it.
 */
const KETTLE_AT = nearestNode(bakedAt('cocoa-kettle', TRAIL_NODES.sledHill));

/** `GUIDE_REACH` in cocoa.ts: the guide hands the cocoa over from this close (painting px). */
const GUIDE_REACH = 160;

/** Where a home friend stands (painting px). */
const homeSpot = (id: string): Pt => {
  const f = FRIEND_SPOTS.find((s) => s.id === id);
  if (!f || f.where !== 'home') throw new Error(`no home friend ${id}`);
  return f.at;
};

/** The child's saved record, as the app keeps it. */
const me = (page: import('@playwright/test').Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children[0] as {
    homeAt?: string;
    delivery?: { rider: string; to: string };
    wallet?: { hearts: number; bonusStars: number; delivered?: string[] };
  });

test.describe('tandem sled cocoa delivery (PANT-2641)', () => {
  test('tapping the kettle starts a delivery that survives reload and a map round trip while direct signs still remind', async ({ page }) => {
    await recordSpeech(page);
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    // Keep the recipient away from the Letters route regardless of the day.
    await page.evaluate((homeAt) => {
      localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt, metFriends: ['pipkin'] }] }));
    }, KETTLE_AT);
    await page.reload();
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await mapSettled(page);
    const kettle = (await game.getAttribute('data-cocoa-kettle'))!.split(',').map(Number);
    await tapDesign(page, kettle[0]! - Number(await game.getAttribute('data-cam-x')), kettle[1]! - Number(await game.getAttribute('data-cam-y')));
    await expect(game).toHaveAttribute('data-delivery', 'nubbin>pipkin');
    const delivery = await game.getAttribute('data-delivery');
    await page.reload();
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-delivery', delivery!);

    const pending = (await me(page)).delivery;
    expect(pending).toBeDefined();
    await mapSettled(page);
    await openMap(page);
    await tapMapPlace(page, 'letters');
    await expect(game).toHaveAttribute('data-card', 'letters');
    await answerCard(page, 'go');
    await expectScene(page, 'world:letters:sprout-patch');
    expect((await me(page)).delivery).toEqual(pending);
    await page.waitForTimeout(600); // Let the world fade in before tapping Home.
    await tapSpot(page, SPOTS.homeDoor);
    await expectScene(page, 'home');
    await mapSettled(page);
    await expect(game).toHaveAttribute('data-delivery', delivery!);
    expect((await me(page)).delivery).toEqual(pending);

    const sign = await signOnScreen(page, 'letters');
    expect(sign).not.toBeNull();
    const before = (await spoken(page)).length;
    await tapSpot(page, sign!);
    await expect.poll(async () => (await spoken(page)).slice(before)).toContain("Let's bring the cocoa first!");
    await expect(game).toHaveAttribute('data-card', 'none');
    await expect(game).toHaveAttribute('data-delivery', delivery!);
  });

  test('a delivery carries on after a reload: the sled is towed past the cold friend, the cocoa pays three hearts and a first-time star', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    // A delivery to Wick was under way when the app closed, with the guide at the south-west of the plaza.
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
      saved.children[0].homeAt = 'plazaSW';
      saved.children[0].delivery = { rider: 'nubbin', to: 'wick' };
      localStorage.setItem('kla.progress', JSON.stringify(saved));
    });
    await page.reload();
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const at = toScreen(TRAIL_NODES.plazaSW);
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(at.x)},${Math.round(at.y)}`, { timeout: waitFor(5_000) });
    await expect(game).toHaveAttribute('data-delivery', 'nubbin>wick', { timeout: waitFor(5_000) });
    await mapSettled(page);

    // Walk down his south-west path to the bend: Wick stands beside the Letters path just past it (the founder
    // moved Wick there in Dev Mode, 12-20), so the sled follows the path and the guide passes within reach.
    const wick = homeSpot('wick');
    const bendAt = TRAIL_NODES.southWestBend;
    expect(Math.hypot(wick.x - bendAt.x, wick.y - bendAt.y)).toBeLessThan(GUIDE_REACH);
    // From the plaza the bend lies under the put-the-sled-back button in the bottom left corner, so first walk
    // halfway down the path (the sled in tow, still out of Wick's reach): then the bend is in the middle of the screen.
    const down = trailBetween('plazaSW', 'southWestBend');
    const half = down[Math.floor(down.length / 2)]!;
    expect(Math.hypot(wick.x - TRAIL_NODES[half].x, wick.y - TRAIL_NODES[half].y)).toBeGreaterThan(GUIDE_REACH);
    const halfAt = toScreen(TRAIL_NODES[half]);
    await tapDesign(page, halfAt.x - Number(await game.getAttribute('data-cam-x')), halfAt.y - Number(await game.getAttribute('data-cam-y')));
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(halfAt.x)},${Math.round(halfAt.y)}`, { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-delivery', 'nubbin>wick');
    await mapSettled(page);
    // Tap the trail itself by the bend (a tap on Wick would greet them first, a met-friend heart on top of the cocoa's three).
    const past = toScreen({ x: bendAt.x - 15, y: bendAt.y + 7 });
    const camX = Number(await game.getAttribute('data-cam-x'));
    const camY = Number(await game.getAttribute('data-cam-y'));
    const p = { x: past.x - camX, y: past.y - camY };
    expect(p.x > 40 && p.x < 1140 && p.y > 130 && p.y < 790, `trail by the south-west bend on screen at ${p.x},${p.y}`).toBe(true);
    // Keep the older child's finger down while a sibling pops the cove drift
    // and taps open snow. Single-touch touchscreen.tap would lift both fingers.
    const drift = toScreen(bakedAt('sled-drift-cove', { x: 320, y: 717 }));
    await page.locator('#game canvas').evaluate((canvas, { p, drift, design }) => {
      const box = canvas.getBoundingClientRect();
      const finger = (identifier: number, x: number, y: number) => {
        const clientX = box.left + x * box.width / design.width;
        const clientY = box.top + y * box.height / design.height;
        // Phaser reads page coordinates for movement and client coordinates for hit testing.
        return new Touch({ identifier, target: canvas, clientX, clientY, pageX: clientX + window.scrollX, pageY: clientY + window.scrollY });
      };
      const send = (type: string, changed: Touch, touches: Touch[]) =>
        canvas.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, changedTouches: [changed], touches, targetTouches: touches }));
      const start = finger(1, p.x + 5, p.y);
      const lead = finger(1, p.x, p.y);
      send('touchstart', start, [start]);
      send('touchmove', lead, [lead]);
      for (let i = 0; i < 10; i++) {
        const other = i === 0 ? finger(2, drift.x, drift.y) : finger(2, 850, 350);
        send('touchstart', other, [lead, other]);
        send('touchend', other, [lead]);
      }
      send('touchend', lead, []);
    }, { p, drift: { x: drift.x - camX, y: drift.y - camY }, design: DESIGN });
    await expect(game).toHaveAttribute('data-sled-toys-popped', /drift-cove/);
    // The older child's finger walks: the guide heads down the trail to the bend, and the sibling's taps on open snow
    // never take the walk over.
    const route = trailBetween(half, 'southWestBend').map((n) => {
      const at = toScreen(TRAIL_NODES[n]);
      return `${Math.round(at.x)},${Math.round(at.y)}`;
    });
    await expect.poll(async () => route.includes((await game.getAttribute('data-walk-target')) ?? 'none')).toBe(true);

    await expect(game).toHaveAttribute('data-delivery', 'none', { timeout: waitFor(20_000) });
    await expect.poll(async () => (await me(page)).delivery, { timeout: waitFor(5_000) }).toBeUndefined();
    const after = await me(page);
    expect(after.wallet?.hearts).toBe(3);
    expect(after.wallet?.bonusStars).toBe(1);
    expect(after.wallet?.delivered).toEqual(['wick']);
    expect(errors).toEqual([]);
  });

  test.describe('one cocoa at a time, delivered or put back (triage t-036)', () => {
    /** A fresh child standing at `homeAt`, with anything else given, on the home map. */
    const startAt = async (page: Page, child: Record<string, unknown>) => {
      await page.goto('./?look=lantern');
      await expectScene(page, 'home');
      await page.evaluate((c) => {
        localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], ...c }] }));
      }, child);
      await page.reload();
      await expectScene(page, 'home');
      await mapSettled(page);
    };
    /** A world point (screen px of the map) as it is on screen now. */
    const onScreen = async (page: Page, w: Pt): Promise<Pt> => {
      const game = page.locator('#game');
      return { x: w.x - Number(await game.getAttribute('data-cam-x')), y: w.y - Number(await game.getAttribute('data-cam-y')) };
    };
    /** Where to tap a home friend: the middle of its body, above its feet. */
    const friendBody = (id: string): Pt => {
      const at = homeSpot(id);
      return toScreen({ x: at.x, y: at.y - 60 });
    };
    const tapKettle = async (page: Page) => {
      const [x, y] = (await page.locator('#game').getAttribute('data-cocoa-kettle'))!.split(',').map(Number);
      const at = await onScreen(page, { x: x!, y: y! });
      await tapDesign(page, at.x, at.y);
    };

    test('start, the kettle again only reminds, then the put-the-sled-back button stops it with no penalty', async ({ page }) => {
      await startAt(page, { homeAt: KETTLE_AT });
      const game = page.locator('#game');
      await expect(game).toHaveAttribute('data-cocoa-stop', 'none');
      await tapKettle(page);
      await expect(game).toHaveAttribute('data-delivery', /^nubbin>.+/);
      const delivery = (await game.getAttribute('data-delivery'))!;
      await expect(game).toHaveAttribute('data-cocoa-sled', 'hooked', { timeout: waitFor(10_000) });
      await expect(game).toHaveAttribute('data-cocoa-stop', `${COCOA_STOP.x},${COCOA_STOP.y}`);
      await expect(game).toHaveAttribute('data-cocoa-waiting', new RegExp(`^${delivery.split('>')[1]}:`));

      // The kettle again: a reminder, never a second cocoa or a new friend.
      await mapSettled(page);
      await tapKettle(page);
      await expect(game).toHaveAttribute('data-cocoa-event', /^carrying#/);
      await expect(game).toHaveAttribute('data-delivery', delivery);

      // Put the sled back: the delivery ends, the sled and the mug bubble go, nothing is paid or taken.
      await tapDesign(page, COCOA_STOP.x, COCOA_STOP.y);
      await expect(game).toHaveAttribute('data-delivery', 'none');
      await expect(game).toHaveAttribute('data-cocoa-event', /^stop#/);
      await expect(game).toHaveAttribute('data-cocoa-sled', 'none');
      await expect(game).toHaveAttribute('data-cocoa-stop', 'none');
      await expect(game).toHaveAttribute('data-cocoa-waiting', 'none');
      const after = await me(page);
      expect(after.delivery).toBeUndefined();
      expect(after.wallet?.hearts ?? 0).toBe(0);
      expect(await game.getAttribute('data-buddy')).toBe('');

      // The kettle is ready for another go.
      await mapSettled(page);
      await tapKettle(page);
      await expect(game).toHaveAttribute('data-delivery', /^nubbin>.+/);
    });

    test('start, then tap a chilly friend: the guide pulls the sled over and delivers, and nobody swaps in as buddy', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await startAt(page, { homeAt: KETTLE_AT });
      const game = page.locator('#game');
      await tapKettle(page);
      await expect(game).toHaveAttribute('data-cocoa-sled', 'hooked', { timeout: waitFor(10_000) });
      // Wick stands by the Letters path, past the south-west bend (the founder's 12-20 layout): tow the sled down
      // the trail toward Wick until Wick is in view, then the child taps Wick.
      const wickBody = friendBody('wick');
      const wickInView = async () => {
        const at = await onScreen(page, wickBody);
        return at.x > 40 && at.x < 1140 && at.y > 130 && at.y < 790;
      };
      await walkTrail(page, nearestNode(homeSpot('wick')), wickInView);
      await mapSettled(page);
      const wick = await onScreen(page, wickBody);
      expect(wick.x > 40 && wick.x < 1140 && wick.y > 130 && wick.y < 790, `Wick on screen at ${wick.x},${wick.y}`).toBe(true);
      await tapDesign(page, wick.x, wick.y);
      await expect(game).toHaveAttribute('data-cocoa-event', /^(deliver|arrive):wick#/);
      // The child chose Wick: the cocoa goes to Wick, and Wick does not start following the guide.
      await expect(game).toHaveAttribute('data-buddy', '');
      await expect(game).toHaveAttribute('data-delivery', 'none', { timeout: waitFor(20_000) });
      await expect.poll(async () => (await me(page)).wallet?.delivered, { timeout: waitFor(5_000) }).toEqual(['wick']);
      expect((await me(page)).wallet?.hearts ?? 0).toBeGreaterThanOrEqual(3);
      expect(await game.getAttribute('data-buddy')).toBe('');
      await expect(game).toHaveAttribute('data-cocoa-stop', 'none');
      expect(errors).toEqual([]);
    });

    test('a friend who is not chilly only waves, and the mug bubble shows the way to the one waiting off screen', async ({ page }) => {
      // The guide stands at the Counting stop, with Ember in view up the market path (Ember stepped off the market
      // spokes, 12-20, and is no longer in view from the Maker Barn; at the junction beside Ember, the guide's own
      // touch area covers Ember).
      await startAt(page, { homeAt: 'numbers', delivery: { rider: 'nubbin', to: 'glim' } });
      const game = page.locator('#game');
      await expect(game).toHaveAttribute('data-cocoa-sled', 'hooked', { timeout: waitFor(10_000) });
      const ember = await onScreen(page, friendBody('ember'));
      expect(ember.x > 40 && ember.x < 1140 && ember.y > 130 && ember.y < 790, `Ember on screen at ${ember.x},${ember.y}`).toBe(true);
      await tapDesign(page, ember.x, ember.y);
      await expect(game).toHaveAttribute('data-cocoa-event', /^wave:ember#/);
      await expect(game).toHaveAttribute('data-delivery', 'nubbin>glim');
      expect(await game.getAttribute('data-buddy')).toBe('');

      // Glim stands far off: the mug bubble waits at the screen edge, and tapping it heads there.
      const [, xy] = (await game.getAttribute('data-cocoa-waiting'))!.split(':');
      const [bx, by] = xy!.split(',').map(Number);
      const bubble = await onScreen(page, { x: bx!, y: by! });
      expect(bubble.x >= 0 && bubble.x <= 1180 && bubble.y >= 120 && bubble.y <= 820, `bubble on screen at ${bubble.x},${bubble.y}`).toBe(true);
      await tapDesign(page, bubble.x, bubble.y);
      await expect(game).toHaveAttribute('data-cocoa-event', /^deliver:glim#/);
      await expect(game).not.toHaveAttribute('data-walk-target', 'none');
    });

    test('walking off before reaching the sled still hooks it on, so a delivery never sits without one', async ({ page }) => {
      await startAt(page, { homeAt: 'plazaSW' });
      const game = page.locator('#game');
      await tapKettle(page);
      await expect(game).toHaveAttribute('data-delivery', /^nubbin>.+/);
      await tapDesign(page, 900, 600);
      await expect(game).toHaveAttribute('data-cocoa-sled', 'hooked', { timeout: waitFor(10_000) });
      await expect(game).toHaveAttribute('data-cocoa-stop', `${COCOA_STOP.x},${COCOA_STOP.y}`);
    });
  });
});
