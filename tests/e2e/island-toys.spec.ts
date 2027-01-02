import { toyFreq } from '../../src/core/lantern/foleyToys';
import { HOME_MAP, restNode, toScreen, trailBetween, TRAIL_EDGES, TRAIL_NODES, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { STAGE_SEATS } from '../../src/core/lantern/islandThings';
import { OLIVE_TREES } from '../../src/core/lantern/oliveTrees';
import { STONE_CROSSINGS } from '../../src/core/lantern/stoneNotes';
import { WORLD_TREASURES } from '../../src/core/lantern/worldTreasures';
import { BOOK } from '../../src/core/layout';
import { DESIGN, expectScene, holdDesign, notes, recordNotes, SPOTS, tapDesign, tapSpot, toMyStickers } from './helpers';
import { expectGuideAtOrBeside, mapSettled } from './lantern-helpers';
import { expect, test, waitFor, type Page } from './test';

/*
 * More to touch on the islands (ow-23): the olive trees, the rows of the round stage, the stones over the sea, and what is
 * found on the far shores. What the lists say is in tests/unit/islandToys.test.ts.
 */
test.use({ pinLook: null });
test.setTimeout(waitFor(300_000));

const game = (page: Page) => page.locator('#game');
const num = async (page: Page, name: string): Promise<number> => Number(await game(page).getAttribute(name));

/** A child whose guide was left at this junction, and the map at rest. */
async function wakeAt(page: Page, node: TrailNode, calm = false): Promise<void> {
  const json = JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: node, ...(calm ? { calm } : {}) }] });
  if (page.url() === 'about:blank') await page.addInitScript((j) => { if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', j); }, json);
  else await page.evaluate((j) => localStorage.setItem('kla.progress', j), json);
  await page.goto('./');
  await expectScene(page, 'home');
  await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES[node]), waitFor(40_000));
  await mapSettled(page);
}

/** A point of the painting, on the screen now. */
async function onScreen(page: Page, p: Pt): Promise<Pt> {
  const at = toScreen(p);
  return { x: at.x - (await num(page, 'data-cam-x')), y: at.y - (await num(page, 'data-cam-y')) };
}
/** A thing that is marked at a place of the map: "id:x,y". */
async function marked(page: Page, attribute: string, id: string): Promise<Pt> {
  const mark = ((await game(page).getAttribute(attribute)) ?? '').split(' ').find((m) => m.startsWith(`${id}:`));
  expect(mark, `${id} is on the map`).toBeDefined();
  const [x, y] = mark!.slice(id.length + 1).split(',').map(Number);
  const at = { x: x! - (await num(page, 'data-cam-x')), y: y! - (await num(page, 'data-cam-y')) };
  expect(at.x > 40 && at.x < DESIGN.width - 40 && at.y > 130 && at.y < DESIGN.height - 30, `${id} is in view at ${at.x},${at.y}`).toBe(true);
  return at;
}

/** A point of the map that the guide, standing here, hides from a finger: a tap there is a tap on him. */
const behindHim = (p: Pt, feet: Pt): boolean => Math.abs(p.x - feet.x) < 90 && p.y - feet.y > -230 && p.y - feet.y < 60;

/** Along the path to a junction, as a child goes: a tap as far on as the screen shows, again and again. */
async function walkTo(page: Page, goal: TrailNode): Promise<void> {
  const there = async (): Promise<boolean> => {
    const [x, y] = (await game(page).getAttribute('data-guide-at'))!.split(',').map(Number);
    const end = toScreen(TRAIL_NODES[goal]);
    return Math.hypot(x! - end.x, y! - end.y) < 130;
  };
  for (let i = 0; i < 14 && !(await there()); i++) {
    const [x, y] = (await game(page).getAttribute('data-guide-at'))!.split(',').map((v) => Number(v) / HOME_MAP.scale);
    let next: Pt | null = null;
    for (const id of trailBetween(restNode({ x: x!, y: y! }), goal).slice(1)) {
      const at = await onScreen(page, TRAIL_NODES[id]);
      if (behindHim(toScreen(TRAIL_NODES[id]), toScreen({ x: x!, y: y! }))) continue;
      if (at.x < 1060 && at.x > 120 && at.y > 150 && at.y < 700) next = at;
    }
    expect(next, 'the path goes on, on the screen').not.toBeNull();
    await tapDesign(page, next!.x, next!.y);
    await mapSettled(page);
  }
  expect(await there(), `he came to ${goal}`).toBe(true);
}

/** The stones that sounded, in order, of one crossing. */
const stones = async (page: Page, crossing: string): Promise<number[]> =>
  ((await game(page).getAttribute('data-toy-notes')) ?? '').split(' ').filter((n) => n.startsWith(`stones-${crossing}:`)).map((n) => Number(n.split(':')[1]));

/** Watches the page's own picture from before a tap: where olives are seen, and how light one point of the canvas is. */
async function watch(page: Page, at: Pt): Promise<() => Promise<{ olives: { seen: number; fell: number }; light: number[] }>> {
  await page.evaluate((p) => {
    type Olive = { name: string; y: number; alpha: number };
    const w = window as unknown as { __klaGame: { scene: { getScene(k: string): { children: { list: Olive[] } } } }; __watch: { on: boolean; olives: Map<Olive, [number, number]>; light: number[] } };
    const src = document.querySelector<HTMLCanvasElement>('#game canvas')!;
    const dot = document.createElement('canvas');
    dot.width = dot.height = 1;
    const ctx = dot.getContext('2d', { willReadFrequently: true })!;
    const k = src.width / 1180;
    const me = (w.__watch = { on: true, olives: new Map<Olive, [number, number]>(), light: [] as number[] });
    const look = (): void => {
      if (!me.on) return;
      requestAnimationFrame(look);
      for (const o of w.__klaGame.scene.getScene('hub').children.list) {
        if (o.name !== 'fallen-olive' || o.alpha < 0.5) continue;
        const [low, high] = me.olives.get(o) ?? [o.y, o.y];
        me.olives.set(o, [Math.min(low, o.y), Math.max(high, o.y)]);
      }
      ctx.drawImage(src, (p.x - 3) * k, (p.y - 3) * k, 6 * k, 6 * k, 0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      if (d[0]! + d[1]! + d[2]! > 0) me.light.push((d[0]! + d[1]!) / 2); // all black: looked at while WebGL wiped it
    };
    requestAnimationFrame(look);
  }, at);
  await page.waitForFunction(() => (window as unknown as { __watch: { light: number[] } }).__watch.light.length > 0);
  return () =>
    page.evaluate(() => {
      const me = (window as unknown as { __watch: { on: boolean; olives: Map<unknown, [number, number]>; light: number[] } }).__watch;
      me.on = false;
      const went = [...me.olives.values()].map(([low, high]) => high - low);
      return { olives: { seen: went.length, fell: went.filter((v) => v > 30).length }, light: me.light };
    });
}

/** In view from a junction: under the top bar, or between its buttons. */
const shown = (p: Pt): boolean => p.x > 40 && p.x < 1140 && p.y < 790 && (p.y > 118 || (p.y > 40 && p.x > 290 && p.x < 950));

/** Each junction opens the app again, so each has its own test: they run side by side. */
const OLIVE_NODES = [...new Set(OLIVE_TREES.map((t) => t.node))];
for (const calm of [false, true])
  for (const node of OLIVE_NODES)
    test(`the olive trees at ${node} ${calm ? 'stand still in Calm and show their olives' : 'shake and olives fall'}; the guide stays (AC1)`, async ({ page }) => {
      await page.addInitScript(() => void ((window as unknown as { __klaTapSweep: boolean }).__klaTapSweep = true));
      await wakeAt(page, node, calm);
      const stood = await game(page).getAttribute('data-guide-at');
      for (const tree of OLIVE_TREES.filter((t) => t.node === node)) {
        await test.step(tree.id, async () => {
          const at = await onScreen(page, tree.parts[0]!.at);
          expect(shown(at), `${tree.id} is in view at ${at.x},${at.y}`).toBe(true);
          const end = await watch(page, at);
          await holdDesign(page, at.x, at.y);
          await expect(game(page)).toHaveAttribute('data-thing-moved', new RegExp(`^${tree.id}/crown:`), { timeout: waitFor(15_000) });
          const turned = Number.parseFloat((await game(page).getAttribute('data-thing-moved'))!.split(':')[1]!);
          if (calm) expect(turned, 'degrees').toBe(0);
          else expect(turned, 'degrees').toBeGreaterThan(1.5);
          await expect(game(page)).toHaveAttribute('data-things-moving', 'none', { timeout: waitFor(15_000) });
          await page.waitForTimeout(calm ? 300 : 700); // the last olives lie in the grass a moment longer than the tree sways
          const { olives } = await end();
          expect(olives.seen, 'olives seen').toBeGreaterThanOrEqual(4);
          expect(olives.fell, 'olives that fell').toBe(calm ? 0 : olives.seen);
          expect(await game(page).getAttribute('data-guide-at')).toBe(stood);
        });
      }
    });

test('each row of the stage plays its own note wherever it is touched, higher and higher from the floor up (AC1)', async ({ page }) => {
  await recordNotes(page);
  await page.addInitScript(() => void ((window as unknown as { __klaTapSweep: boolean }).__klaTapSweep = true));
  await wakeAt(page, STAGE_SEATS.node);
  for (const part of STAGE_SEATS.parts) {
    const at = await onScreen(page, part.at);
    expect(at.y, `${part.id} is under the top bar`).toBeGreaterThan(118);
    const before = (await notes(page)).length;
    const end = await watch(page, at);
    await holdDesign(page, at.x, at.y);
    await expect(game(page)).toHaveAttribute('data-toy-notes', new RegExp(`(^| )stage-seats/${part.id}:${part.note}$`), { timeout: waitFor(10_000) });
    await expect(game(page)).toHaveAttribute('data-thing-moved', new RegExp(`^stage-seats/${part.id}:`), { timeout: waitFor(10_000) });
    await expect(game(page)).toHaveAttribute('data-things-moving', 'none', { timeout: waitFor(10_000) });
    const { light } = await end();
    expect(Math.max(...light) - light[0]!, `${part.id}: its seats light up`).toBeGreaterThan(20);
    expect(Math.abs(light.at(-1)! - light[0]!), `${part.id}: and go out`).toBeLessThan(6);
    // The knock of the wood sounds first; the row's own note is in what follows.
    const heard = (await notes(page)).slice(before);
    const rows = [...new Set(STAGE_SEATS.parts.map((p) => p.note!))];
    expect(rows.filter((n) => heard.some((f) => Math.abs(f - toyFreq(n)) < 0.5)), `the note of ${part.id}`).toEqual([part.note]);
  }
});

const WALKS: { id: string; from: TrailNode; to: TrailNode }[] = [
  { id: 'first', from: 'skipStones', to: 'islandOne' },
  { id: 'second', from: 'islandHouses', to: 'islandTwo' },
  { id: 'hamlet', from: 'islandTwo', to: 'hamlet' },
];
for (const { id, from, to } of WALKS) {
  test(`the stones of the crossing "${id}" sound under his feet, each higher than the last (AC2)`, async ({ page }) => {
    await wakeAt(page, from);
    await walkTo(page, to);
    const heard = await stones(page, id);
    expect(heard).toEqual(Array.from({ length: STONE_CROSSINGS.find((c) => c.id === id)!.notes }, (_, i) => i));
  });
}

for (const [how, calm] of [['in Calm', true], ['with the sound off', false]] as const) {
  test(`${how} the stones are silent and he walks over them as ever (AC2)`, async ({ page }) => {
    if (!calm) await page.addInitScript(() => localStorage.setItem('kla.muted', '1'));
    await recordNotes(page);
    await wakeAt(page, 'skipStones', calm);
    await walkTo(page, 'islandOne');
    if (calm) expect(await stones(page, 'first')).toEqual([]);
    else expect(await notes(page)).toEqual([]);
  });
}

test('the stones do not hold him up: he crosses as fast as in Calm, where they are silent (AC2)', async ({ page }) => {
  await page.addInitScript(() => void ((window as unknown as { __klaTapSweep: boolean }).__klaTapSweep = true));
  /** From his first step to his last, in ms of the game's own clock: a busy machine draws fewer pictures, and its clock waits with it. */
  const crossing = async (calm: boolean): Promise<number> => {
    await wakeAt(page, 'skipStones', calm);
    await page.evaluate(() => {
      const w = window as unknown as { __klaGame: { loop: { delta: number } }; __feet: [number, string][]; __feetOn: boolean };
      w.__feet = [];
      w.__feetOn = true;
      let clock = 0;
      const look = (): void => {
        if (!w.__feetOn) return;
        clock += Math.min(50, w.__klaGame.loop.delta); // the map never moves him by more than that in one picture
        w.__feet.push([clock, document.querySelector<HTMLElement>('#game')!.dataset.guideAt ?? '']);
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    const goal = await onScreen(page, TRAIL_NODES.s61p7);
    await tapDesign(page, goal.x, goal.y);
    await mapSettled(page);
    const feet = await page.evaluate(() => {
      const w = window as unknown as { __feet: [number, string][]; __feetOn: boolean };
      w.__feetOn = false;
      return w.__feet;
    });
    const moves = feet.filter(([, at], i) => i > 0 && at !== feet[i - 1]![1]).map(([t]) => t);
    expect(moves.length, 'he walks').toBeGreaterThan(5);
    return moves.at(-1)! - moves[0]!;
  };
  const [loud, silent] = [await crossing(false), await crossing(true)];
  expect(loud, `${loud} ms with notes, ${silent} ms without`).toBeLessThan(silent * 1.2);
});

test('a treasure on each island and in the hamlet is found, kept, and shown in the book (AC3)', async ({ page }) => {
  for (const id of ['treasure-coin-first-island', 'treasure-star-second-island', 'treasure-ring-hamlet']) {
    await test.step(id, async () => {
      await wakeAt(page, WORLD_TREASURES.find((t) => t.id === id)!.node);
      const at = await marked(page, 'data-home-treasure', id);
      await tapDesign(page, at.x, at.y);
      await expect(game(page)).not.toHaveAttribute('data-home-treasure', new RegExp(id), { timeout: waitFor(30_000) });
      await expect(game(page)).toHaveAttribute('data-treasures', '1');
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0].treasures)).toContain(id);
    });
  }
  await tapSpot(page, SPOTS.book);
  await expect(game(page)).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
  await toMyStickers(page);
  await tapDesign(page, BOOK.findsTab.x, BOOK.findsTab.y);
  await expect(game(page)).toHaveAttribute('data-book-page', 'finds', { timeout: waitFor(5_000) });
  for (let i = 0; i < 10 && (await game(page).getAttribute('data-book-kind')) !== 'treasures'; i++) await tapDesign(page, BOOK.next.x, BOOK.next.y);
  await expect(game(page)).toHaveAttribute('data-treasure-page', /treasure-ring-hamlet/);
});

test('a shy critter on each island is found and kept (AC3)', async ({ page }) => {
  for (const [id, node] of [['critter-numbers-hop-dock', 'islandHouses'], ['critter-numbers-main', 'islandTwo']] as const) {
    await test.step(id, async () => {
      await wakeAt(page, node);
      const at = await marked(page, 'data-home-critter', id);
      await holdDesign(page, at.x, at.y);
      await expect(game(page)).not.toHaveAttribute('data-home-critter', new RegExp(`${id}:`), { timeout: waitFor(30_000) });
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0].finds)).toContain(id);
    });
  }
});

// One tree for each junction; the two by the low house are both next to the path.
const BESIDE = [...OLIVE_TREES.filter((t, i, all) => t.id === 'olive-grass' || all.findIndex((o) => o.node === t.node) === i), STAGE_SEATS];
for (const thing of BESIDE)
  test(`a tap on the path beside ${thing.id} walks the guide and moves nothing (AC4)`, async ({ page }) => {
    await wakeAt(page, thing.node);
    const at = toScreen(TRAIL_NODES[thing.node]);
    const cam = { x: await num(page, 'data-cam-x'), y: await num(page, 'data-cam-y') };
    // The point of a path nearest to the thing that is in view, clear of the buttons and of where the guide stands.
    const beside = TRAIL_EDGES.flatMap(([a, b]) => Array.from({ length: 11 }, (_, i): Pt => ({
      x: TRAIL_NODES[a].x + ((TRAIL_NODES[b].x - TRAIL_NODES[a].x) * i) / 10,
      y: TRAIL_NODES[a].y + ((TRAIL_NODES[b].y - TRAIL_NODES[a].y) * i) / 10,
    })))
      .filter((p) => {
        const s = toScreen(p);
        return Math.hypot(s.x - at.x, s.y - at.y) > 130 && !behindHim(s, at) && s.x - cam.x > 60 && s.x - cam.x < DESIGN.width - 60 && s.y - cam.y > 140 && s.y - cam.y < DESIGN.height - 130;
      })
      .sort((p, q) => Math.hypot(p.x - thing.area.x, p.y - thing.area.y) - Math.hypot(q.x - thing.area.x, q.y - thing.area.y))[0];
    expect(beside, 'a path in view').toBeDefined();
    const stood = await game(page).getAttribute('data-guide-at');
    const tap = await onScreen(page, beside!);
    await holdDesign(page, tap.x, tap.y);
    await expect.poll(() => game(page).getAttribute('data-guide-at'), { message: 'he walks' }).not.toBe(stood);
    expect(await game(page).getAttribute('data-things-tapped')).toBe('none');
  });

test('two fingers at once: both olive trees answer, two rows both sound, and nothing stays stuck (AC4)', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  const both = async (one: Pt, two: Pt): Promise<void> => {
    const canvas = (await page.locator('#game canvas').boundingBox())!;
    const finger = (p: Pt, id: number) => ({ x: canvas.x + (p.x / DESIGN.width) * canvas.width, y: canvas.y + (p.y / DESIGN.height) * canvas.height, id });
    const send = async (type: 'touchStart' | 'touchEnd', touchPoints: ReturnType<typeof finger>[]): Promise<void> => {
      await cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      await page.waitForTimeout(120);
    };
    await send('touchStart', [finger(one, 1)]);
    await send('touchStart', [finger(one, 1), finger(two, 2)]);
    await send('touchEnd', [finger(two, 2)]); // the fingers that lift
    await send('touchEnd', [finger(one, 1)]);
  };
  const still = () => expect(game(page)).toHaveAttribute('data-things-moving', 'none', { timeout: waitFor(15_000) });

  const [steps, grass] = ['olive-steps', 'olive-grass'].map((id) => OLIVE_TREES.find((t) => t.id === id)!);
  await wakeAt(page, steps!.node);
  const [a, b] = [await onScreen(page, steps!.parts[0]!.at), await onScreen(page, grass!.parts[0]!.at)];
  await both(a, b);
  await expect(game(page)).toHaveAttribute('data-things-tapped', 'olive-grass/crown olive-steps/crown');
  await still();
  await holdDesign(page, a.x, a.y);
  await expect(game(page), 'the next tap is an ordinary one').toHaveAttribute('data-things-moving', 'olive-steps/crown');
  await still();

  await wakeAt(page, STAGE_SEATS.node);
  const [low, high] = ['row-1-middle', 'row-4-middle'].map((id) => STAGE_SEATS.parts.find((p) => p.id === id)!);
  await both(await onScreen(page, low!.at), await onScreen(page, high!.at));
  await expect(game(page)).toHaveAttribute('data-toy-notes', `stage-seats/${high!.id}:${high!.note} stage-seats/${low!.id}:${low!.note}`);
  await still();
});
