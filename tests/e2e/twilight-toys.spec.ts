import { readFileSync } from 'node:fs';
import { expect, test, waitFor, type Page } from './test';
import { expectScene, tapDesign } from './helpers';
import { answerCard, mapSettled, tapSign } from './lantern-helpers';
import type { DevPropEdit } from '../../src/core/lantern/devMapEditor';
import { placePart, poseOf, type DevPose } from '../../src/core/lantern/devMapOps';
import { BRIDGE_ANCHOR, DECK, deckLocal, onDeck } from '../../src/core/lantern/footbridge';
import { nearestNode, toScreen, trailBetween, TRAIL_NODES, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { TEST_GAME_GLOBAL } from '../../src/core/look';
import { ACORN_XYLOPHONE, CHIME_BRIDGE, DIAL_BELL } from '../../src/core/lantern/worldThings';
import { TOY_VOICES } from '../../src/core/lantern/foleyToys';
import { TWILIGHT_MS } from '../../src/core/lantern/twilight';

/** Open the home map with the guide resting at `node`, on a tier when given (plan §7, PANT-2651). */
async function openAt(page: Page, node: keyof typeof TRAIL_NODES, quality?: 'rich' | 'lite'): Promise<void> {
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await page.evaluate((at) => {
    const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
    saved.children[0].homeAt = at;
    localStorage.setItem('kla.progress', JSON.stringify(saved));
  }, node);
  await page.goto(quality ? `./?look=lantern&quality=${quality}` : './?look=lantern');
  await expectScene(page, 'home');
  const at = toScreen(TRAIL_NODES[node]);
  await expect(page.locator('#game')).toHaveAttribute('data-guide-at', `${Math.round(at.x)},${Math.round(at.y)}`, { timeout: waitFor(5_000) });
  await mapSettled(page);
}

/** The footbridge's baked pose, read from the file `npm run devmap:apply` writes (its place, size and turn on the ground). */
function bakedBridge(): DevPose {
  const baked = JSON.parse(readFileSync('src/core/lantern/devMapBaked.json', 'utf8')) as { props: Record<string, DevPropEdit> };
  return poseOf(baked.props[CHIME_BRIDGE.id]!);
}

/** Tap a point of the map (painting px), which must be on screen. */
async function tapMap(page: Page, pt: Pt, what: string): Promise<void> {
  const game = page.locator('#game');
  const at = toScreen(pt);
  const x = at.x - Number(await game.getAttribute('data-cam-x'));
  const y = at.y - Number(await game.getAttribute('data-cam-y'));
  expect(x > 40 && x < 1140 && y > 130 && y < 790, `${what} on screen at ${x},${y}`).toBe(true);
  await tapDesign(page, x, y);
}

/** Tap open snow over a trail junction: the guide walks there along the trails. */
const tapNode = (page: Page, node: TrailNode): Promise<void> => tapMap(page, TRAIL_NODES[node], node);

/** Where a part of a world thing is on screen now. */
async function partOnScreen(page: Page, key: string): Promise<{ x: number; y: number }> {
  const game = page.locator('#game');
  const entry = ((await game.getAttribute('data-world-things')) ?? '').split(' ').find((e) => e.startsWith(`${key}:`));
  expect(entry, `${key} is listed`).toBeDefined();
  const [x, y] = entry!.split(':')[1]!.split(',').map(Number);
  const p = { x: x! - Number(await game.getAttribute('data-cam-x')), y: y! - Number(await game.getAttribute('data-cam-y')) };
  expect(p.x > 40 && p.x < 1140 && p.y > 130 && p.y < 790, `${key} on screen at ${p.x},${p.y}`).toBe(true);
  return p;
}

/** Where an errand spot waiting for a tap is on screen now (`data-errand-spots`, world screen px). */
async function errandSpotOnScreen(page: Page, id: string): Promise<{ x: number; y: number }> {
  const game = page.locator('#game');
  const entry = ((await game.getAttribute('data-errand-spots')) ?? '').split(' ').find((e) => e.startsWith(`${id}:`));
  expect(entry, `${id} is waiting`).toBeDefined();
  const [x, y] = entry!.split(':')[1]!.split(',').map(Number);
  const p = { x: x! - Number(await game.getAttribute('data-cam-x')), y: y! - Number(await game.getAttribute('data-cam-y')) };
  expect(p.x > 40 && p.x < 1140 && p.y > 130 && p.y < 790, `${id} on screen at ${p.x},${p.y}`).toBe(true);
  return p;
}

/** The firefly walk's saved progress for the current child. */
async function savedErrand(page: Page): Promise<unknown> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children?.[0]?.errands?.['firefly-lantern'] ?? null);
}

test.describe('bedtime twilight and the musical props (PANT-2651)', () => {
  for (const quality of ['rich', 'lite'] as const) {
    test(`the sun-and-moon bell drifts the map into dusk and back (${quality})`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await openAt(page, DIAL_BELL.node, quality);
      const game = page.locator('#game');
      await expect(game).toHaveAttribute('data-twilight', '0.00');
      await expect(game).toHaveAttribute('data-dusk-fx', quality === 'rich' ? 'full' : 'flat');
      const bell = await partOnScreen(page, `${DIAL_BELL.id}/${DIAL_BELL.parts[0]!.id}`);
      await tapDesign(page, bell.x, bell.y);
      await expect(game).toHaveAttribute('data-dusk-music', 'dusk');
      // A drift, never a cut: part-way first, then full dusk after 4 s. The eased drift only reads
      // 0.00/1.00 in its last ~0.2 s, so allow the full drift plus slack for a busy machine.
      await expect(game).not.toHaveAttribute('data-twilight', /^(0\.00|1\.00)$/, { timeout: waitFor(2_000) });
      await expect(game).toHaveAttribute('data-twilight', '1.00', { timeout: waitFor(TWILIGHT_MS + 2_000) });
      const objects = Number(await game.getAttribute('data-dusk-objects'));
      expect(objects).toBeGreaterThan(0);
      if (quality === 'lite') expect(objects).toBeLessThanOrEqual(22);
      // The guide stays and nothing opens.
      await expect(game).toHaveAttribute('data-card', 'none');
      await tapDesign(page, bell.x, bell.y);
      await expect(game).toHaveAttribute('data-dusk-music', 'day');
      await expect(game).toHaveAttribute('data-twilight', '0.00', { timeout: waitFor(TWILIGHT_MS + 2_000) });
      await expect(game).toHaveAttribute('data-dusk-objects', '0');
      expect(errors).toEqual([]);
    });
  }

  test('30 quick taps on the xylophone never ring more voices than the budget', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openAt(page, ACORN_XYLOPHONE.node, 'rich');
    const game = page.locator('#game');
    const logs = ACORN_XYLOPHONE.parts.filter((p) => p.note !== undefined);
    const spots = [];
    for (const log of logs) spots.push(await partOnScreen(page, `${ACORN_XYLOPHONE.id}/${log.id}`));
    let peak = 0;
    for (let i = 0; i < 30; i++) {
      const p = spots[i % spots.length]!;
      await tapDesign(page, p.x, p.y);
      if (i % 5 === 4) peak = Math.max(peak, Number(await game.getAttribute('data-voices')));
    }
    expect(peak).toBeLessThanOrEqual(TOY_VOICES.rich);
    const notes = ((await game.getAttribute('data-toy-notes')) ?? '').split(' ');
    expect(notes.length).toBeGreaterThan(0);
    for (const n of notes) expect(n).toMatch(new RegExp(`^${ACORN_XYLOPHONE.id}/log-[0-7]:[0-7]$`));
    // The basket drops an acorn that plays 7, 5, 4, 2, 0 down the logs.
    const basket = await partOnScreen(page, `${ACORN_XYLOPHONE.id}/basket`);
    await page.waitForTimeout(400); // let the drummed notes ring out so the run has voices
    await tapDesign(page, basket.x, basket.y);
    await expect(game).toHaveAttribute('data-toy-notes', /log-7:7 \S*log-5:5 \S*log-4:4 \S*log-2:2 \S*log-0:0$/, { timeout: waitFor(3_000) });
    expect(errors).toEqual([]);
  });

  test('walking over the chime footbridge plays the planks in order, and the beaver pops up', async ({ page }) => {
    test.setTimeout(waitFor(90_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // The footbridge lies on the cabin's lawn along the trail from Sled Hill to the west of the plaza ring, turned there
    // on the ground (Dev Map 12-22): its west end (plank 0, the low note) is the Sled Hill end.
    expect(trailBetween('sledHill', 'plazaNW')).toEqual(['sledHill', 'plazaW', 'plazaNW']);
    await openAt(page, 'sledHill', 'rich');
    const game = page.locator('#game');
    const planks = CHIME_BRIDGE.parts.filter((p) => p.id.startsWith('plank-'));
    const east = planks.map((p) => `${CHIME_BRIDGE.id}/${p.id}:${p.note}`).join(' ');
    const west = [...planks].reverse().map((p) => `${CHIME_BRIDGE.id}/${p.id}:${p.note}`).join(' ');
    // Tap the ring's north-west junction, past the bridge: the guide walks east over it, up the scale.
    await tapNode(page, 'plazaNW');
    await expect(game).toHaveAttribute('data-toy-notes', new RegExp(`${east}$`), { timeout: waitFor(15_000) });
    await expect(game).toHaveAttribute('data-beaver', '1', { timeout: waitFor(2_000) });
    const there = toScreen(TRAIL_NODES.plazaNW);
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(there.x)},${Math.round(there.y)}`, { timeout: waitFor(15_000) });
    // And back to Sled Hill: west over it, down the scale.
    await mapSettled(page);
    await tapNode(page, 'sledHill');
    await expect(game).toHaveAttribute('data-toy-notes', new RegExp(`${west}$`), { timeout: waitFor(20_000) });
    expect(errors).toEqual([]);
  });

  test('every plank and icicle of the footbridge plays its own note under a tap where it is drawn', async ({ page }) => {
    test.setTimeout(waitFor(90_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // The test reads where each icicle's picture hangs from the game itself (the page global the tap sweep uses).
    await page.addInitScript((name) => {
      (window as unknown as Record<string, unknown>)[name] = true;
    }, TEST_GAME_GLOBAL);
    await openAt(page, 'sledHill', 'rich');
    const game = page.locator('#game');
    const pose = bakedBridge();
    const onMap = (p: Pt): Pt => placePart(p, BRIDGE_ANCHOR, pose, DECK.centre);
    const camX = Number(await game.getAttribute('data-cam-x'));
    const camY = Number(await game.getAttribute('data-cam-y'));
    const things = ((await game.getAttribute('data-world-things')) ?? '').split(' ');
    const home = toScreen(TRAIL_NODES.sledHill);
    /** Tap a point of the world (screen px): one more note is played, and it is this part's. */
    const tapPlays = async (at: Pt, part: (typeof CHIME_BRIDGE.parts)[number], what: string): Promise<void> => {
      const x = at.x - camX;
      const y = at.y - camY;
      expect(x > 40 && x < 1140 && y > 130 && y < 790, `${what} on screen at ${x},${y}`).toBe(true);
      // The game keeps the last 16 notes played: a new one changes the list, whatever the note before it was.
      const heard = async (): Promise<string> => (await game.getAttribute('data-toy-notes')) ?? '';
      const before = await heard();
      await tapDesign(page, x, y);
      await expect.poll(heard, { message: `${what}: a note plays`, timeout: waitFor(5_000) }).not.toBe(before);
      expect((await heard()).split(' ').at(-1), what).toBe(`${CHIME_BRIDGE.id}/${part.id}:${part.note}`);
      // The tap was the bridge's alone: no card opened and the guide has not set off (the taps below rely on the map staying put).
      await expect(game).toHaveAttribute('data-card', 'none');
      await expect(game).toHaveAttribute('data-guide-at', `${Math.round(home.x)},${Math.round(home.y)}`);
      // Let the note ring out, so the voice budget has room for the next.
      await page.waitForTimeout(350);
    };
    for (const part of CHIME_BRIDGE.parts) {
      const at = toScreen(onMap(part.at));
      // The game lists the part where the baked pose (with its turn on the ground) draws it...
      expect(things).toContain(`${CHIME_BRIDGE.id}/${part.id}:${Math.round(at.x)},${Math.round(at.y)}`);
      // ...and a tap there plays it.
      await tapPlays(at, part, `${part.id} at its middle`);
      if (part.id.startsWith('plank-')) {
        // A plank is as long as the deck is wide (21 px either side of its middle, as drawn): towards either rail it is
        // still that plank. (Not the last few px by the back rail: there the Christmas signpost's own touch box, which
        // reaches 15 px under its foot, lies over the two west planks, and a sign answers before anything under it.)
        const along = deckLocal(part.at).along;
        await tapPlays(toScreen(onMap(onDeck(along, -11))), part, `${part.id} towards the back rail`);
        await tapPlays(toScreen(onMap(onDeck(along, 16))), part, `${part.id} towards the front rail`);
      } else {
        // An icicle hangs straight down from the beam, whichever way the deck is turned: its body is that icicle too.
        const body = await page.evaluate((name) => {
          type Pic = { x: number; y: number; displayHeight: number; parentContainer: unknown };
          const game = (window as unknown as { __klaGame: { scene: { getScene(k: string): { children: { getByName(n: string): Pic | null } } } } }).__klaGame;
          const pic = game.scene.getScene('hub').children.getByName(name)!;
          return { x: pic.x, top: pic.y, height: pic.displayHeight, held: Boolean(pic.parentContainer) };
        }, `toy-${CHIME_BRIDGE.id}-${part.id}`);
        expect(body.held).toBe(false);
        expect(body.x).toBeCloseTo(at.x, 3);
        expect(body.top).toBeCloseTo(at.y, 3);
        expect(body.height).toBeGreaterThan(20);
        await tapPlays({ x: body.x, y: body.top + body.height / 2 }, part, `${part.id} at the middle of its body`);
        await tapPlays({ x: body.x, y: body.top + body.height * 0.85 }, part, `${part.id} near its tip`);
      }
    }
    expect(errors).toEqual([]);
  });

  test("the footbridge's tap area keeps to the bridge: the ring, the cabin door and the Christmas sign beside it answer as before", async ({ page }) => {
    test.setTimeout(waitFor(120_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openAt(page, 'plazaNW', 'rich');
    const game = page.locator('#game');
    const guideAt = async (node: TrailNode): Promise<void> => {
      const at = toScreen(TRAIL_NODES[node]);
      await expect(game, `the guide walks to ${node}`).toHaveAttribute('data-guide-at', `${Math.round(at.x)},${Math.round(at.y)}`, { timeout: waitFor(20_000) });
      await mapSettled(page);
    };
    // No note of any toy has played: the game marks that 'none'.
    const notes = async (): Promise<string> => (await game.getAttribute('data-toy-notes')) ?? 'none';
    // The ring's south-west junction, 130 px from the deck: a tap there walks the guide to it, and no plank sounds.
    await tapNode(page, 'plazaSW');
    await guideAt('plazaSW');
    expect(await notes()).toBe('none');
    // Open snow by the cabin's door spot, just north of the deck's east end: the guide walks to the door spot.
    const byDoor = { x: TRAIL_NODES.christmas.x + 8, y: TRAIL_NODES.christmas.y - 14 };
    expect(nearestNode(byDoor)).toBe('christmas');
    await tapMap(page, byDoor, 'the snow by the cabin door spot');
    await guideAt('christmas');
    expect(await notes()).toBe('none');
    // The Christmas signpost, off the deck's west end: its card opens.
    await tapSign(page, 'christmas');
    await answerCard(page, 'stay');
    expect(await notes()).toBe('none');
    // The bridge's picture is wider than its deck. Its south-east corner, turned, lies on the snow between the deck
    // and the ring, further from every plank and icicle than a tap reaches: a tap there walks the guide to the ring.
    const pose = bakedBridge();
    const { x, y, width, height } = CHIME_BRIDGE.area;
    const corner = placePart({ x: x + width / 2 - 6, y: y + height / 2 - 6 }, BRIDGE_ANCHOR, pose, DECK.centre);
    expect(nearestNode(corner)).toBe('plazaSW');
    // The card has closed and the camera has come back to the guide: the tap lands where it is aimed.
    await mapSettled(page);
    await tapMap(page, corner, "the snow under the bridge picture's south-east corner");
    await guideAt('plazaSW');
    expect(await notes()).toBe('none');
    expect(errors).toEqual([]);
  });

  test('at dusk three fireflies light the hedgehog\'s lantern, and the walk ends in goodnight', async ({ page }) => {
    test.setTimeout(waitFor(90_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openAt(page, DIAL_BELL.node, 'rich');
    const game = page.locator('#game');
    // By day there is no errand on the map.
    await expect(game).toHaveAttribute('data-errands', 'none');
    await expect(game).toHaveAttribute('data-errand-spots', 'none');
    const bell = await partOnScreen(page, `${DIAL_BELL.id}/${DIAL_BELL.parts[0]!.id}`);
    const toDusk = async (): Promise<void> => {
      await tapDesign(page, bell.x, bell.y);
      await expect(game).toHaveAttribute('data-twilight', '1.00', { timeout: waitFor(6_000) });
      await expect(game).toHaveAttribute('data-errand-spots', /hedgehog:/);
    };
    await toDusk();
    for (const [i, id] of ['firefly-a', 'firefly-b'].entries()) {
      const fly = await errandSpotOnScreen(page, id);
      await tapDesign(page, fly.x, fly.y);
      await expect(game).toHaveAttribute('data-errands', `firefly-lantern:${i + 1}`, { timeout: waitFor(4_000) });
    }
    // The dial back to day mid-errand: it all fades, and the step reached is kept.
    await tapDesign(page, bell.x, bell.y);
    await expect(game).toHaveAttribute('data-twilight', '0.00', { timeout: waitFor(6_000) });
    await expect(game).toHaveAttribute('data-errand-spots', 'none');
    await expect(game).toHaveAttribute('data-errands', 'firefly-lantern:2');
    expect(await savedErrand(page)).toEqual({ step: 2, done: false });
    // Dusk again: the two caught fireflies stay in the lantern.
    await toDusk();
    const waiting = ((await game.getAttribute('data-errand-spots')) ?? '').split(' ').map((e) => e.split(':')[0]);
    expect(waiting.sort()).toEqual(['firefly-c', 'hedgehog']);
    const last = await errandSpotOnScreen(page, 'firefly-c');
    await tapDesign(page, last.x, last.y);
    await expect(game).toHaveAttribute('data-errands', 'firefly-lantern:3', { timeout: waitFor(4_000) });
    const hog = await errandSpotOnScreen(page, 'hedgehog');
    await tapDesign(page, hog.x, hog.y);
    await expect(game).toHaveAttribute('data-errands', 'firefly-lantern:done', { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-dusk-music', 'hush');
    // The keepsake is saved for the sticker book's Stories page, and the music comes back up.
    expect(await savedErrand(page)).toEqual({ step: 4, done: true });
    await expect(game).toHaveAttribute('data-dusk-music', 'dusk', { timeout: waitFor(10_000) });
    expect(errors).toEqual([]);
  });
});
