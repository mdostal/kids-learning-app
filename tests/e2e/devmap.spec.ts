import { readFileSync } from 'node:fs';
import { expect, test, waitFor, type Page } from './test';
import { expectScene, tapDesign } from './helpers';
import { mapSettled } from './lantern-helpers';
import { DEFAULT_VILLAGE_TREES, DEV_MAP_STORAGE_KEY, type DevPropEdit } from '../../src/core/lantern/devMapEditor';
import { groundTurn, normalizeRotation, placePart, poseOf, poseStep, rotateAbout, type DevPose } from '../../src/core/lantern/devMapOps';
import { ART_SCALE, BRIDGE_ANCHOR, DECK, DECK_AXIS } from '../../src/core/lantern/footbridge';
import { HOME_MAP, toScreen, TRAIL_NODES, type Pt } from '../../src/core/lantern/homeMap';
import { TEST_GAME_GLOBAL } from '../../src/core/look';
import { CHIME_BRIDGE } from '../../src/core/lantern/worldThings';
import type { DevMapTestHook } from '../../src/scenes/lantern/devMapOverlay';

/**
 * Dev Mode's map editor (t-033/t-034): move a whole prop, turn it, undo and redo, export it for
 * `npm run devmap:apply`, and find it where it was left after a reload. And the founder's own
 * browser patch, loaded over the layout it was baked into, is no change at all.
 *
 * And the turn on the ground (founder, 12-22: the turn spun the footbridge "from a really weird spot",
 * so it looked "like it's trying to go up instead of down"): the bridge is aimed another way across the
 * snow about the middle of its deck, drawn squashed as the painting squashes the ground, and its
 * planks still chime where they are drawn.
 *
 * Since 12-22 the map itself bakes the bridge turned on the ground (on the cabin's lawn, along the trail
 * from the west of the plaza ring to Sled Hill), so every step here starts from that baked turn.
 */

/** The footbridge as the map bakes it (the file `npm run devmap:apply` writes): its place, size and turn on the ground. */
const BRIDGE = poseOf((JSON.parse(readFileSync('src/core/lantern/devMapBaked.json', 'utf8')) as { props: Record<string, DevPropEdit> }).props['chime-bridge']!);
const BRIDGE_GROUND = BRIDGE.ground ?? 0;

type Hooked = Window & { __rambleDevMap?: DevMapTestHook };

async function openDevMode(page: Page): Promise<void> {
  await page.goto('./?look=lantern&devEdit=1&swoop=0');
  await expectScene(page, 'home');
  await page.waitForFunction(() => (window as Hooked).__rambleDevMap?.active === true, null, { timeout: waitFor(30_000) });
}

const object = (page: Page, id: string) => page.evaluate((i) => (window as Hooked).__rambleDevMap!.object(i), id);
const changes = (page: Page) => page.evaluate(() => (window as Hooked).__rambleDevMap!.changes());
const screenOf = (page: Page, pt: Pt) => page.evaluate((p) => (window as Hooked).__rambleDevMap!.screenOf(p), pt);

/** How the footbridge's deck picture is drawn now: where its middle is and its two sides (world screen px), and whether it sits in ground holders. */
async function deckDrawn(page: Page): Promise<{ held: boolean; tx: number; ty: number; a: number; b: number; c: number; d: number }> {
  return page.evaluate(() => {
    type Matrix = { a: number; b: number; c: number; d: number; tx: number; ty: number };
    type Obj = { name: string; list?: Obj[]; getWorldTransformMatrix(): Matrix };
    const game = (window as unknown as { __klaGame: { scene: { getScene(k: string): { children: { getByName(n: string): Obj | null } } } } }).__klaGame;
    const scene = game.scene.getScene('hub');
    const bare = scene.children.getByName('toy-chime-bridge-deck');
    const deck = bare ?? scene.children.getByName('toy-chime-bridge-deck-ground')!.list![0]!.list![0]!;
    const m = deck.getWorldTransformMatrix();
    return { held: !bare, tx: m.tx, ty: m.ty, a: m.a, b: m.b, c: m.c, d: m.d };
  });
}

/** How the deck picture should be drawn for a pose: its middle on the deck's middle, its sides turned on the ground and spun. */
function deckWanted(pose: DevPose): { tx: number; ty: number; a: number; b: number; c: number; d: number } {
  const mid = toScreen(placePart(DECK.centre, BRIDGE_ANCHOR, pose, DECK.centre));
  const size = ART_SCALE * HOME_MAP.scale * pose.scale;
  const side = (v: Pt): Pt => rotateAbout(groundTurn(rotateAbout(v, { x: 0, y: 0 }, DECK.angle), pose.ground ?? 0), { x: 0, y: 0 }, pose.rotation);
  const x = side({ x: size, y: 0 });
  const y = side({ x: 0, y: size });
  return { tx: mid.x, ty: mid.y, a: x.x, b: x.y, c: y.x, d: y.y };
}

function expectDeck(got: Awaited<ReturnType<typeof deckDrawn>>, pose: DevPose): void {
  const want = deckWanted(pose);
  for (const k of ['tx', 'ty', 'a', 'b', 'c', 'd'] as const) expect(got[k], `deck ${k} at ground ${pose.ground ?? 0}`).toBeCloseTo(want[k], 3);
  expect(got.held).toBe(Boolean(pose.ground));
}

test.describe('Dev Mode map editor', () => {
  test.setTimeout(waitFor(120_000));

  test('moves and turns the whole chime footbridge, undoes and redoes, exports it, and keeps it after a reload', async ({ page }) => {
    // A clean editor the first time only: the reload below must find what was saved.
    await page.addInitScript((key) => {
      if (!sessionStorage.getItem('devmap-spec')) {
        sessionStorage.setItem('devmap-spec', '1');
        localStorage.removeItem(key);
      }
    }, DEV_MAP_STORAGE_KEY);
    await openDevMode(page);
    await expect(page.locator('#ramble-dev-map-toolbar')).toBeVisible();

    // The bridge stands where the founder put it (12-22): on the cabin's lawn, turned on the ground along the trail
    // from the west of the plaza ring to Sled Hill, a size bigger.
    const baked = (await object(page, 'chime-bridge'))!;
    expect(baked.pt).toEqual({ x: 451, y: 496 });
    expect(baked.pose).toEqual({ rotation: 0, scale: 1.1, ground: -33 });
    expect(BRIDGE).toEqual({ ...baked.pt, ...baked.pose });
    expect(await changes(page)).toEqual([]);

    // Drag it: the whole prop moves, with no snapping.
    await page.evaluate((pt) => (window as Hooked).__rambleDevMap!.focus(pt), baked.pt);
    await page.waitForTimeout(400);
    const from = await page.evaluate((pt) => (window as Hooked).__rambleDevMap!.screenOf(pt), baked.pt);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 37, from.y + 23, { steps: 8 });
    await page.mouse.up();
    const moved = (await object(page, 'chime-bridge'))!;
    expect(moved.pt.x).toBeGreaterThan(baked.pt.x + 20);
    expect(moved.pt.y).toBeGreaterThan(baked.pt.y + 10);
    // A move keeps its size and its turn on the ground.
    expect(moved.pose).toEqual(baked.pose);

    // Spin it twice and make it bigger, from the inspector.
    await page.click('#dev-rot-cw');
    await page.click('#dev-rot-cw');
    await page.click('#dev-size-up');
    await expect.poll(async () => (await object(page, 'chime-bridge'))!.pose).toEqual({ rotation: 30, scale: 1.21, ground: BRIDGE_GROUND });
    await expect(page.locator('#dev-rot-angle')).toHaveText('30°');

    // "What changed" lists just the bridge.
    await page.click('#dev-changes');
    await expect(page.locator('#ramble-dev-map-changes .dev-change')).toHaveCount(1);
    await expect(page.locator('#ramble-dev-map-changes .dev-change')).toHaveAttribute('data-id', 'chime-bridge');

    // Undo the resize and one turn, redo the turn.
    await page.click('#dev-undo');
    await page.click('#dev-undo');
    await expect.poll(async () => (await object(page, 'chime-bridge'))!.pose).toEqual({ rotation: 15, scale: 1.1, ground: BRIDGE_GROUND });
    await page.click('#dev-redo');
    await expect.poll(async () => (await object(page, 'chime-bridge'))!.pose).toEqual({ rotation: 30, scale: 1.1, ground: BRIDGE_GROUND });
    const placed = (await object(page, 'chime-bridge'))!;

    // Export: the file devmap:apply reads has the bridge's place, its spin, and the turn on the ground it was baked with.
    await page.click('#dev-tool-export');
    await expect(page.locator('#dev-export-code')).toContainText('chime-bridge');
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#dev-export-download')]);
    const exported = JSON.parse(readFileSync((await download.path())!, 'utf8')) as { props: Record<string, unknown> };
    expect(exported.props['chime-bridge']).toEqual({ x: placed.pt.x, y: placed.pt.y, rotation: 30, scale: 1.1, ground: BRIDGE_GROUND });

    // A reload draws it where it was left.
    await page.keyboard.press('Escape');
    await openDevMode(page);
    const again = (await object(page, 'chime-bridge'))!;
    expect(again.pt).toEqual(placed.pt);
    expect(again.pose).toEqual({ rotation: 30, scale: 1.1, ground: BRIDGE_GROUND });
    expect(await changes(page)).toEqual([expect.stringContaining('chime-bridge')]);
  });

  test('turns the chime footbridge on the ground about the middle of its deck, by the buttons and the aim knob, and its planks still chime in play', async ({ page }) => {
    test.setTimeout(waitFor(180_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // The test reads how the deck picture is drawn from the game itself (the page global the tap sweep uses).
    await page.addInitScript((name) => {
      (window as unknown as Record<string, unknown>)[name] = true;
    }, TEST_GAME_GLOBAL);
    // A clean editor the first time only, and the guide resting by the bridge: the reloads below must find what was saved.
    await page.addInitScript((key) => {
      if (sessionStorage.getItem('devmap-ground-spec')) return;
      sessionStorage.setItem('devmap-ground-spec', '1');
      localStorage.removeItem(key);
      localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: 'sledHill' }] }));
    }, DEV_MAP_STORAGE_KEY);
    await openDevMode(page);
    // Where the founder put it (12-22), as the first test checks: turned on the ground along its trail, a size bigger.
    const baked = BRIDGE;
    const flat: DevPose = { ...baked, ground: 0 };
    expect(BRIDGE_GROUND).not.toBe(0);
    // The same clicks as ever (two 15° steps and a 5° step round), from the baked turn.
    const stepped = normalizeRotation(BRIDGE_GROUND + 35);
    const first = (await object(page, 'chime-bridge'))!;
    expect(first.pose).toEqual({ rotation: 0, scale: baked.scale, ground: BRIDGE_GROUND });
    // Its handle is on the middle of the deck, not on the point 11 px north of it the pose is stored by.
    const mid = placePart(DECK.centre, BRIDGE_ANCHOR, baked, DECK.centre);
    expect(first.middle.x).toBeCloseTo(mid.x, 6);
    expect(first.middle.y).toBeCloseTo(mid.y, 6);
    expect(first.pt).toEqual({ x: baked.x, y: baked.y });
    // Untouched, the picture is drawn as the map bakes it: turned in the ground plane, about the middle of the deck.
    expectDeck(await deckDrawn(page), baked);

    // Tap it: the inspector shows the turn on the ground first, with its angle, and the spin on the screen after it.
    await page.evaluate((pt) => (window as Hooked).__rambleDevMap!.focus(pt), mid);
    await page.waitForTimeout(400);
    const at = await screenOf(page, mid);
    await page.mouse.click(at.x, at.y);
    await expect(page.locator('#dev-ground-angle')).toHaveText(`${BRIDGE_GROUND}°`);
    await expect(page.locator('#dev-rot-angle')).toHaveText('0°');
    expect(await changes(page)).toEqual([]);

    // Two 15° steps and one 5° step round on the ground.
    await page.click('#dev-ground-cw');
    await page.click('#dev-ground-cw');
    await page.click('#dev-ground-cw-5');
    await expect.poll(async () => (await object(page, 'chime-bridge'))!.pose).toEqual({ rotation: 0, scale: 1.1, ground: stepped });
    await expect(page.locator('#dev-ground-angle')).toHaveText(`${stepped}°`);
    const turned = (await object(page, 'chime-bridge'))!;
    // It turned about the middle of its deck: the middle has not moved, and nor has the stored place.
    expect(turned.middle.x).toBeCloseTo(mid.x, 6);
    expect(turned.middle.y).toBeCloseTo(mid.y, 6);
    expect(turned.pt).toEqual(first.pt);
    // The picture is drawn turned in the ground plane and squashed as the map squashes the ground.
    expectDeck(await deckDrawn(page), { ...baked, ground: stepped });
    expect(await changes(page)).toEqual([`Prop chime-bridge → (${baked.x}, ${baked.y}) · turned ${stepped}° on the ground · ×1.1`]);
    // The same steps back round: it lies as the map bakes it again, and no change is left. Undo them: turned again.
    await page.click('#dev-ground-ccw-5');
    await page.click('#dev-ground-ccw');
    await page.click('#dev-ground-ccw');
    await expect.poll(async () => (await object(page, 'chime-bridge'))!.pose).toEqual({ rotation: 0, scale: 1.1, ground: BRIDGE_GROUND });
    expectDeck(await deckDrawn(page), baked);
    expect(await changes(page)).toEqual([]);
    for (let i = 0; i < 3; i++) await page.click('#dev-undo');
    await expect.poll(async () => (await object(page, 'chime-bridge'))!.pose).toEqual({ rotation: 0, scale: 1.1, ground: stepped });

    // Drag the aim knob: the deck's long side follows the pointer round the ground.
    const knob = (await page.evaluate(() => (window as Hooked).__rambleDevMap!.aimKnob('chime-bridge')))!;
    const from = await screenOf(page, knob);
    const aim = poseStep({ x: DECK_AXIS.x * 94, y: DECK_AXIS.y * 94 }, { rotation: 0, scale: 1, ground: 120 });
    const to = await screenOf(page, { x: mid.x + aim.x, y: mid.y + aim.y });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2 + 30, { steps: 6 });
    await page.mouse.move(to.x, to.y, { steps: 6 });
    await page.mouse.up();
    const aimed = (await object(page, 'chime-bridge'))!;
    expect(Math.abs(aimed.pose!.ground! - 120)).toBeLessThanOrEqual(2);
    expect(aimed.middle.x).toBeCloseTo(mid.x, 6);
    expect(aimed.middle.y).toBeCloseTo(mid.y, 6);
    expectDeck(await deckDrawn(page), { ...baked, ground: aimed.pose!.ground! });
    await expect(page.locator('#dev-ground-angle')).toHaveText(`${aimed.pose!.ground!}°`);
    // Past a quarter turn the painted view shows its back: one tap gives the same aim, front side showing.
    await page.click('#dev-ground-front');
    await expect.poll(async () => (await object(page, 'chime-bridge'))!.pose!.ground).toBe(aimed.pose!.ground! - 180);
    await expect(page.locator('#dev-ground-front')).toHaveCount(0);
    await page.click('#dev-undo');
    await expect.poll(async () => (await object(page, 'chime-bridge'))!.pose!.ground).toBe(aimed.pose!.ground!);

    // Reset: flat as drawn again and the holders gone. The map bakes it turned, so lying flat is itself a change.
    // Undo twice: back to the stepped turn.
    await page.click('#dev-ground-reset');
    await expect.poll(async () => (await object(page, 'chime-bridge'))!.pose).toEqual({ rotation: 0, scale: 1.1, ground: 0 });
    expectDeck(await deckDrawn(page), flat);
    expect(await changes(page)).toEqual([`Prop chime-bridge → (${baked.x}, ${baked.y}) · ×1.1`]);
    await page.click('#dev-undo');
    await page.click('#dev-undo');
    await expect.poll(async () => (await object(page, 'chime-bridge'))!.pose).toEqual({ rotation: 0, scale: 1.1, ground: stepped });
    expectDeck(await deckDrawn(page), { ...baked, ground: stepped });

    // Export: the file devmap:apply reads has the ground turn, and no spin.
    await page.click('#dev-tool-export');
    await expect(page.locator('#dev-export-code')).toContainText(`ground: ${stepped}`);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#dev-export-download')]);
    const exported = JSON.parse(readFileSync((await download.path())!, 'utf8')) as { props: Record<string, unknown> };
    expect(exported.props['chime-bridge']).toEqual({ x: baked.x, y: baked.y, scale: 1.1, ground: stepped });
    await page.keyboard.press('Escape');

    // In play (Dev Mode off, this browser's edit still on the map): drawn the same, and a plank takes a tap where it is drawn.
    await page.goto('./?look=lantern&swoop=0');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const guide = toScreen(TRAIL_NODES.sledHill);
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(guide.x)},${Math.round(guide.y)}`, { timeout: waitFor(10_000) });
    await mapSettled(page);
    const pose = { ...baked, ground: stepped };
    expectDeck(await deckDrawn(page), pose);
    const camX = Number(await game.getAttribute('data-cam-x'));
    const camY = Number(await game.getAttribute('data-cam-y'));
    const things = (await game.getAttribute('data-world-things')) ?? '';
    // (Not the two west planks: turned to this angle they lie under the Christmas signpost's touch box, and a sign answers first.)
    for (const id of ['plank-2', 'plank-5', 'icicle-2']) {
      const part = CHIME_BRIDGE.parts.find((p) => p.id === id)!;
      const want = toScreen(placePart(part.at, BRIDGE_ANCHOR, pose, DECK.centre));
      // The game lists the part where the picture's plank is drawn...
      expect(things.split(' ')).toContain(`${CHIME_BRIDGE.id}/${id}:${Math.round(want.x)},${Math.round(want.y)}`);
      // ...and a tap there plays it.
      await tapDesign(page, want.x - camX, want.y - camY);
      await expect(game).toHaveAttribute('data-toy-notes', new RegExp(`${CHIME_BRIDGE.id}/${id}:${part.note}$`), { timeout: waitFor(5_000) });
      await page.waitForTimeout(250);
    }
    expect(errors).toEqual([]);
  });

  test("the founder's 12-19 patch, still in his browser, loads over the baked map as no change and draws no tree twice", async ({ page }) => {
    const exportText = readFileSync('content/devmap/exports/2026-12-19.json', 'utf8');
    await page.addInitScript(([key, text]) => localStorage.setItem(key!, text!), [DEV_MAP_STORAGE_KEY, exportText]);
    await openDevMode(page);
    expect(await changes(page)).toEqual([]);
    const trees = await page.evaluate(() => (window as Hooked).__rambleDevMap!.objects().filter((o) => o.kind === 'tree' && !o.hidden));
    // Every tree once: the trees he added are baked now, and his patch moves them where they already stand.
    expect(new Set(trees.map((t) => t.id)).size).toBe(trees.length);
    expect(trees.map((t) => t.id).sort()).toEqual(DEFAULT_VILLAGE_TREES.map((t) => t.id).sort());
  });
});
