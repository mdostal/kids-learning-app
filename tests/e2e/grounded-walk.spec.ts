import { expect, test, waitFor, type Page } from './test';
import { expectScene, tapDesign } from './helpers';
import { mapSettled, tapSign } from './lantern-helpers';
import { toScreen, trailBetween, TRAIL_NODES, type TrailNode } from '../../src/core/lantern/homeMap';
import { PLUSH_SKINS } from '../../src/core/lantern/plushSprites';
import { SLED, SLED_RIDE } from '../../src/core/lantern/worldThings';

/*
 * Verify for the grounded walk, canopy peek-a-boo and sled rig (PANT-2633; plan §6 in
 * docs/plan/grounded-walk-footprints-occlusion-sled.md). Runs on both renderers; the frame-rate
 * checks only count on the WebGL run with a real GPU (`npm run test:webgl`, dragon).
 *
 * Pictures of the walk-behind and of the ride are attached to each test (and kept in its output
 * folder) so a person can look at them: the data attributes say the canopy faded, not that the
 * plushie can be seen through it.
 */
test.use({ pinLook: null });

type Quality = 'rich' | 'lite';

/** Open the home map with the guide resting at `node`, a walker skin and a buddy. */
async function openAt(page: Page, node: TrailNode, quality: Quality, who: { walker?: string; buddy?: string } = {}): Promise<void> {
  await page.goto(`./?look=lantern&quality=${quality}`);
  await expectScene(page, 'home');
  await page.evaluate(
    ({ node, who }) => {
      const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
      const child = saved.children[0];
      child.homeAt = node;
      child.metFriends = [who.walker, who.buddy].filter((f) => f && f !== 'lantern');
      if (who.walker && who.walker !== 'lantern') child.walker = who.walker;
      else delete child.walker;
      if (who.buddy) child.buddy = who.buddy;
      else delete child.buddy;
      localStorage.setItem('kla.progress', JSON.stringify(saved));
    },
    { node, who },
  );
  await page.goto(`./?quality=${quality}`);
  await expectScene(page, 'home');
  const at = toScreen(TRAIL_NODES[node]);
  await expect(page.locator('#game')).toHaveAttribute('data-guide-at', `${Math.round(at.x)},${Math.round(at.y)}`, { timeout: waitFor(10_000) });
  await expect(page.locator('#game')).toHaveAttribute('data-quality', quality);
  await mapSettled(page);
}

/** Record every change of the given data attributes (and the guide's spot) from now on. */
async function record(page: Page, attrs: string[]): Promise<void> {
  await page.evaluate((attrs) => {
    const g = document.getElementById('game')!;
    const log: { t: number; attr: string; value: string; at: string }[] = [];
    (window as unknown as { __verifyLog: typeof log }).__verifyLog = log;
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.attributeName && attrs.includes(m.attributeName)) log.push({ t: performance.now(), attr: m.attributeName, value: g.getAttribute(m.attributeName) ?? '', at: g.dataset.guideAt ?? '' });
      }
    }).observe(g, { attributes: true });
  }, attrs);
}

async function recorded(page: Page): Promise<{ t: number; attr: string; value: string; at: string }[]> {
  return page.evaluate(() => (window as unknown as { __verifyLog: { t: number; attr: string; value: string; at: string }[] }).__verifyLog);
}

/** How often each tree went from clear to faded in the recorded `data-canopy-faded` changes. */
function fadesOf(log: { attr: string; value: string }[], tree: string): { fades: number; clears: number } {
  let on = false;
  let fades = 0;
  let clears = 0;
  for (const e of log) {
    if (e.attr !== 'data-canopy-faded') continue;
    const now = e.value.split(' ').includes(tree);
    if (now && !on) fades++;
    if (!now && on) clears++;
    on = now;
  }
  return { fades, clears };
}

/** Tap open snow over a trail junction; the guide walks there along the trails. */
async function walkTo(page: Page, node: TrailNode): Promise<void> {
  const game = page.locator('#game');
  const p = toScreen(TRAIL_NODES[node]);
  const x = p.x - Number(await game.getAttribute('data-cam-x'));
  const y = p.y - Number(await game.getAttribute('data-cam-y'));
  expect(x > 40 && x < 1140 && y > 130 && y < 790, `${node} on screen at ${x},${y}`).toBe(true);
  await tapDesign(page, x, y);
}

/** Frame times (ms) from requestAnimationFrame over `ms` milliseconds, starting now. */
async function frameTimes(page: Page, ms: number): Promise<number[]> {
  return page.evaluate(
    (ms) =>
      new Promise<number[]>((done) => {
        const t: number[] = [];
        const tick = (now: number): void => {
          t.push(now);
          if (now - t[0]! < ms) requestAnimationFrame(tick);
          else done(t.slice(1).map((v, i) => v - t[i]!));
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );
}

function fpsSummary(d: number[]): { fps: number; p50: number; p95: number } {
  const sorted = [...d].sort((a, b) => a - b);
  const total = d.reduce((a, b) => a + b, 0);
  return { fps: Math.round((d.length / total) * 1000 * 10) / 10, p50: sorted[sorted.length >> 1]!, p95: sorted[Math.floor(sorted.length * 0.95)]! };
}

async function snap(page: Page, info: import('@playwright/test').TestInfo, name: string): Promise<void> {
  const path = info.outputPath(`${name}.png`);
  await page.locator('#game canvas').screenshot({ path });
  await info.attach(name, { path, contentType: 'image/png' });
}

test.describe('canopy peek-a-boo (plan §4, §6.3)', () => {
  // The founder moved tree-sled-fir off the sled run on 12-19 (Dev Mode export), so the guide now rests
  // behind a canopy in the west meadow: tree-west-spruce-2 is the only tree that hides that junction.
  test('Rich: resting in the west meadow behind the spruce fades only that canopy to 0.35; the trees round it stay solid', async ({ page }, info) => {
    await openAt(page, 'westMeadow', 'rich');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-canopy-faded', 'tree-west-spruce-2');
    await expect(game).toHaveAttribute('data-canopy-alpha', 'tree-west-spruce-2:0.35', { timeout: waitFor(5_000) });
    await snap(page, info, 'west-meadow-behind-spruce');
  });

  for (const still of [false, true]) {
    test(`a tree the guide brushes past ${still ? 'stands still on a device that asks for less motion (t-149)' : 'sways'}`, async ({ page }) => {
      if (still) await page.emulateMedia({ reducedMotion: 'reduce' });
      await openAt(page, 'westMeadow', 'rich');
      const game = page.locator('#game');
      await expect(game).toHaveAttribute('data-tree-swayed', /^tree-west-spruce-2:/, { timeout: waitFor(10_000) });
      const degrees = Number.parseFloat((await game.getAttribute('data-tree-swayed'))!.split(':')[1]!);
      if (still) expect(degrees).toBe(0);
      else expect(degrees).toBeGreaterThan(1);
    });
  }

  test('Rich: walking past tree-north-fir and tree-se-fir fades each canopy once and clears it once (no edge flicker)', async ({ page }, info) => {
    const game = page.locator('#game');
    // North: from the pine gate down past tree-north-fir to the Christmas cabin (the cabin covers the
    // plaza ring's north-west junction, so the walk goes to its sign).
    await openAt(page, 'pineGate', 'rich');
    await record(page, ['data-canopy-faded', 'data-canopy-alpha']);
    const toCabin = tapSign(page, 'christmas');
    await expect.poll(async () => fadesOf(await recorded(page), 'tree-north-fir').fades, { timeout: waitFor(10_000) }).toBe(1);
    await snap(page, info, 'behind-north-fir');
    await toCabin;
    await expect(game).toHaveAttribute('data-canopy-alpha', 'none', { timeout: waitFor(5_000) });
    expect(fadesOf(await recorded(page), 'tree-north-fir')).toEqual({ fades: 1, clears: 1 });

    // South-east: from the shore bend along the founder's shore path (his stroke s10, 12-20), which runs behind
    // tree-se-fir, to the third walk point on it, past the tree. (His south-west path from the plaza now runs in
    // front of tree-sw-spruce, so no trail passes behind that one.)
    await openAt(page, 'shoreBend', 'rich');
    await record(page, ['data-canopy-faded', 'data-canopy-alpha']);
    const pastFir = trailBetween('shoreBend', 'shore')[3]!;
    await walkTo(page, pastFir);
    await expect.poll(async () => fadesOf(await recorded(page), 'tree-se-fir').fades, { timeout: waitFor(10_000) }).toBe(1);
    await snap(page, info, 'behind-se-fir');
    const end = toScreen(TRAIL_NODES[pastFir]);
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(end.x)},${Math.round(end.y)}`, { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-canopy-alpha', 'none', { timeout: waitFor(5_000) });
    expect(fadesOf(await recorded(page), 'tree-se-fir')).toEqual({ fades: 1, clears: 1 });
  });

  test('Lite: the foreground pines are not drawn, so nothing fades', async ({ page }) => {
    await openAt(page, 'sledHill', 'lite');
    await page.waitForTimeout(1_000);
    const faded = await page.locator('#game').getAttribute('data-canopy-faded');
    expect(faded === null || faded === 'none', `canopy faded on Lite: ${faded}`).toBe(true);
  });
});

/** The sled ride with `walker` as hero; pictures at 0.3, 0.9 and 1.5 s into the ride. */
async function ride(page: Page, info: import('@playwright/test').TestInfo, quality: Quality, walker: string, buddy?: string): Promise<{ t: number; attr: string; value: string }[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openAt(page, SLED.node as TrailNode, quality, { walker, buddy });
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-walker', walker);
  if (buddy) await expect(game).toHaveAttribute('data-buddy', buddy);
  const entry = ((await game.getAttribute('data-world-things')) ?? '').split(' ').find((e) => e.startsWith('sled/sled:'));
  const [x, y] = entry!.split(':')[1]!.split(',').map(Number);
  await record(page, ['data-sled-ride', 'data-canopy-faded']);
  await tapDesign(page, x! - Number(await game.getAttribute('data-cam-x')), y! - Number(await game.getAttribute('data-cam-y')));
  const start = Date.now();
  for (const at of [300, 900, 1500]) {
    await page.waitForTimeout(Math.max(0, at - (Date.now() - start)));
    await snap(page, info, `${walker}-${quality}-${at}ms`);
  }
  // The riders hop off at the bottom; the empty sled is back at the crest by itself, and only then is it free again.
  await expect(game).toHaveAttribute('data-sled-ride', 'back', { timeout: waitFor(10_000) });
  await expect(game).toHaveAttribute('data-things-moving', 'none', { timeout: waitFor(10_000) });
  expect(errors).toEqual([]);
  return recorded(page);
}

/** The ride's states in order: climb on, ride, hop off at the bottom, the empty sled back at the crest. */
const RIDE_STATES = ['mount', 'riding', 'dismount', 'back'];

test.describe('sled ride (plan §5, §6.4)', () => {
  // Story 1: the guide rides in front with Nubbin behind.
  // The founder moved tree-sled-fir off the run on 12-19, so no canopy hides the riders any more.
  test('Story 1: the guide and Nubbin mount, ride and step off', async ({ page }, info) => {
    const log = await ride(page, info, 'rich', 'lantern', 'nubbin');
    expect(log.filter((e) => e.attr === 'data-sled-ride').map((e) => e.value)).toEqual(RIDE_STATES);
  });

  for (const { skin } of PLUSH_SKINS) {
    test(`${skin} as hero rides the sled on Rich`, async ({ page }, info) => {
      const buddy = skin === 'nubbin' ? 'wick' : 'nubbin';
      const log = await ride(page, info, 'rich', skin, buddy);
      expect(log.filter((e) => e.attr === 'data-sled-ride').map((e) => e.value)).toEqual(RIDE_STATES);
    });
  }

  // t-045 (verify 12-20): tapped from s33p3, ~1000 px off, both riders glided to the sled in ~55 ms and never walked.
  test('t-045: tapped from far away, the guide and its buddy walk the trails to the sled, then climb on', async ({ page }) => {
    await page.addInitScript(() => ((window as unknown as Record<string, unknown>).__klaTapSweep = true));
    await openAt(page, 's33p3', 'rich', { walker: 'lantern', buddy: 'nubbin' });
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-buddy', 'nubbin');
    const entry = ((await game.getAttribute('data-world-things')) ?? '').split(' ').find((e) => e.startsWith('sled/sled:'));
    const [sx, sy] = entry!.split(':')[1]!.split(',').map(Number) as [number, number];
    // Every frame from now on: where the guide and the buddy stand, and the ride's state.
    await page.evaluate(() => {
      type Pos = { x: number; y: number };
      const g = (window as unknown as { __klaGame: { scene: { getScene(k: string): { children: { getByName(n: string): Pos | null } } } } }).__klaGame;
      const scene = g.scene.getScene('hub');
      const track: { t: number; hx: number; hy: number; bx: number; by: number; ride: string }[] = [];
      (window as unknown as { __sledTrack: typeof track }).__sledTrack = track;
      const tick = (): void => {
        const hero = scene.children.getByName('guide');
        const buddy = scene.children.getByName('buddy');
        if (hero && buddy) track.push({ t: performance.now(), hx: hero.x, hy: hero.y, bx: buddy.x, by: buddy.y, ride: document.getElementById('game')!.dataset.sledRide ?? '' });
        if (track.length < 20_000) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await tapDesign(page, sx - Number(await game.getAttribute('data-cam-x')), sy - Number(await game.getAttribute('data-cam-y')));
    await expect(game).toHaveAttribute('data-sled-ride', 'dismount', { timeout: waitFor(30_000) });
    const track = await page.evaluate(() => (window as unknown as { __sledTrack: { t: number; hx: number; hy: number; bx: number; by: number; ride: string }[] }).__sledTrack);
    const mount = track.findIndex((f) => f.ride === 'mount');
    expect(mount, 'the ride starts').toBeGreaterThan(0);
    const before = track.slice(0, mount);
    const at = track[mount]!;
    const crest = toScreen(SLED.parts[0]!.at);
    // They climb on from beside the sled, not from where they stood.
    expect(Math.hypot(at.hx - crest.x, at.hy - crest.y), 'the guide is by the sled when it climbs on').toBeLessThan(160);
    expect(Math.hypot(at.bx - crest.x, at.by - crest.y), 'the buddy is by the sled when it climbs on').toBeLessThan(160);
    // On foot: no frame moves either of them more than a walking step (a stalled frame still walks only 1/20 s).
    let heroStep = 0;
    let buddyStep = 0;
    for (let i = 1; i < before.length; i++) {
      heroStep = Math.max(heroStep, Math.hypot(before[i]!.hx - before[i - 1]!.hx, before[i]!.hy - before[i - 1]!.hy));
      buddyStep = Math.max(buddyStep, Math.hypot(before[i]!.bx - before[i - 1]!.bx, before[i]!.by - before[i - 1]!.by));
    }
    expect(heroStep, 'the guide walks, never glides').toBeLessThan(40);
    expect(buddyStep, 'the buddy walks, never glides').toBeLessThan(40);
    // Along the trails: the guide passes the junctions between s33p3 and the sled.
    for (const node of ['s33p6', 's33p9', 's33p11'] as const) {
      const p = toScreen(TRAIL_NODES[node]);
      const near = Math.min(...before.map((f) => Math.hypot(f.hx - p.x, f.hy - p.y)));
      expect(near, `the guide walks by ${node}`).toBeLessThan(30);
    }
    // At walking pace: the trail there is ~380 painting px, over 470 screen px, so close to two seconds.
    const off = before.find((f) => Math.hypot(f.hx - before[0]!.hx, f.hy - before[0]!.hy) > 1) ?? at;
    expect(at.t - off.t, 'the walk takes walking time').toBeGreaterThan(1_200);
  });

  // The founder (12-21): the sled was a small painted one swapped for a much bigger cut, and after the ride the
  // riders trudged up the hill with it and then walked all the way back to where they had been.
  test('the sled is a prop that grows no more than 1.15x, the riders sit on its deck, it comes home by itself and the guide walks straight back from the bottom', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => ((window as unknown as Record<string, unknown>).__klaTapSweep = true));
    // Below the hill, on the trail the sled lands by: the way home from the bottom never leads back up the slope.
    await openAt(page, 's1p18', 'rich', { walker: 'lantern', buddy: 'nubbin' });
    const game = page.locator('#game');
    const home = toScreen(TRAIL_NODES.s1p18);
    const crest = toScreen(SLED.parts[0]!.at);
    const bottom = toScreen(SLED_RIDE.at(-1)!);
    type Frame = { hx: number; hy: number; bx: number; by: number; sx: number; sy: number; scale: number; angle: number; alpha: number; shown: boolean; w: number; ride: string };
    await page.evaluate(() => {
      type Obj = { x: number; y: number; scaleX: number; rotation: number; alpha: number; visible: boolean; width: number };
      const g = (window as unknown as { __klaGame: { scene: { getScene(k: string): { children: { getByName(n: string): Obj | null } } } } }).__klaGame;
      const scene = g.scene.getScene('hub');
      const track: unknown[] = [];
      (window as unknown as { __sledTrack: unknown[] }).__sledTrack = track;
      const tick = (): void => {
        const hero = scene.children.getByName('guide');
        const buddy = scene.children.getByName('buddy');
        const sled = scene.children.getByName('sled');
        if (hero && buddy && sled)
          track.push({ hx: hero.x, hy: hero.y, bx: buddy.x, by: buddy.y, sx: sled.x, sy: sled.y, scale: sled.scaleX, angle: sled.rotation, alpha: sled.alpha, shown: sled.visible, w: sled.width, ride: document.getElementById('game')!.dataset.sledRide ?? '' });
        if (track.length < 20_000) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const entry = ((await game.getAttribute('data-world-things')) ?? '').split(' ').find((e) => e.startsWith('sled/sled:'));
    const [sx, sy] = entry!.split(':')[1]!.split(',').map(Number) as [number, number];
    const at = { x: sx - Number(await game.getAttribute('data-cam-x')), y: sy - Number(await game.getAttribute('data-cam-y')) };
    // From down here the sled is in the top left corner of the screen: tap the part of it clear of the buttons there.
    const tap = { x: Math.max(at.x, 60), y: Math.max(at.y, 150) };
    expect(Math.hypot(tap.x - at.x, tap.y - at.y), `the sled can be tapped from s1p18 (it is at ${at.x},${at.y})`).toBeLessThan(70);
    await tapDesign(page, tap.x, tap.y);
    await expect(game).toHaveAttribute('data-sled-ride', 'back', { timeout: waitFor(40_000) });
    await expect(game).toHaveAttribute('data-things-moving', 'none', { timeout: waitFor(5_000) });
    // The guide is back where it stood when the sled was tapped.
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(home.x)},${Math.round(home.y)}`, { timeout: waitFor(15_000) });
    await page.waitForTimeout(500);
    const track = await page.evaluate(() => (window as unknown as { __sledTrack: Frame[] }).__sledTrack);
    const first = (state: string): number => track.findIndex((f) => f.ride === state);
    const [mount, riding, dismount, back] = RIDE_STATES.map(first) as [number, number, number, number];
    expect(mount, 'the ride starts').toBeGreaterThan(0);
    expect(riding > mount && dismount > riding && back > dismount, `states in order: ${mount} ${riding} ${dismount} ${back}`).toBe(true);

    // 1. One sled all along: it rests at the crest, shown, before anyone climbs on.
    const rest = track[0]!;
    expect(rest.shown && rest.alpha === 1, 'the sled is on the hill before the ride').toBe(true);
    expect(Math.hypot(rest.sx - crest.x, rest.sy - crest.y), 'it rests at the crest').toBeLessThan(1.5);

    // 2. It grows only a little when the riders climb on (it used to jump to 2.3x the painted one).
    const grow = Math.max(...track.map((f) => f.scale)) / rest.scale;
    expect(grow, 'growth when the riders climb on').toBeLessThanOrEqual(1.15);
    expect(grow, 'it still pops a little').toBeGreaterThan(1.02);

    // 3. The riders sit on the deck: fixed to the sled picture all the way down, the buddy behind the guide.
    const seated = track.slice(riding + 1, dismount).map((f) => {
      const local = (x: number, y: number): { x: number; y: number } => {
        const dx = (x - f.sx) / f.scale;
        const dy = (y - f.sy) / f.scale;
        return { x: dx * Math.cos(-f.angle) - dy * Math.sin(-f.angle), y: dx * Math.sin(-f.angle) + dy * Math.cos(-f.angle) };
      };
      return { hero: local(f.hx, f.hy), buddy: local(f.bx, f.by), half: f.w / 2 };
    });
    expect(seated.length, 'frames of the ride').toBeGreaterThan(10);
    const span = (v: number[]): number => Math.max(...v) - Math.min(...v);
    for (const who of ['hero', 'buddy'] as const) {
      expect(span(seated.map((f) => f[who].x)), `${who} keeps its seat (x)`).toBeLessThan(3);
      expect(span(seated.map((f) => f[who].y)), `${who} keeps its seat (y)`).toBeLessThan(3);
      // On the deck: its seat is on the deck's near edge, between the backrest and the front corner (the deck
      // spans the middle three quarters of the picture), not off an end or down by the runners.
      const seat = seated[0]![who];
      expect(Math.abs(seat.x), `${who} sits over the deck (x ${seat.x})`).toBeLessThan(seated[0]!.half * 0.75);
      expect(seat.y > -seated[0]!.half * 0.45 && seat.y < seated[0]!.half * 0.4, `${who} sits on the deck (y ${seat.y})`).toBe(true);
    }
    expect(seated[0]!.hero.x - seated[0]!.buddy.x, 'the buddy sits behind the guide').toBeGreaterThan(60);

    // 4. The empty sled is not carried up the hill: after the hop off it is at the bottom, then at the crest, nowhere between.
    for (const f of track.slice(dismount)) {
      const where = Math.min(Math.hypot(f.sx - bottom.x, f.sy - bottom.y), Math.hypot(f.sx - crest.x, f.sy - crest.y));
      expect(where, `the sled is at the bottom or at the crest (${f.sx},${f.sy})`).toBeLessThan(30);
    }
    const last = track[track.length - 1]!;
    expect(Math.hypot(last.sx - crest.x, last.sy - crest.y), 'the sled is back at the crest').toBeLessThan(1.5);
    expect(last.shown && last.alpha === 1, 'and shown').toBe(true);
    expect(last.scale, 'at its resting size').toBeCloseTo(rest.scale, 4);
    expect(last.angle, 'level').toBeCloseTo(0, 4);

    // 5. Nobody trudges up the slope: from the hop off on, the guide and the buddy stay down the hill, never more
    // than the sled's own length (the back seat is that much nearer the crest) back up the run.
    const after = track.slice(dismount);
    const run = Math.hypot(bottom.x - crest.x, bottom.y - crest.y) - 60;
    expect(Math.min(...after.map((f) => Math.hypot(f.hx - crest.x, f.hy - crest.y))), 'the guide stays down the hill').toBeGreaterThan(run - 60);
    expect(Math.min(...after.map((f) => Math.hypot(f.bx - crest.x, f.by - crest.y))), 'the buddy stays down the hill').toBeGreaterThan(run - 60);
    expect(Math.hypot(last.hx - home.x, last.hy - home.y), 'the guide ends where it started').toBeLessThan(2);
    expect(errors).toEqual([]);
  });

  test('a tap elsewhere while the guide walks back from the bottom is obeyed, and the sled is free again', async ({ page }) => {
    await openAt(page, SLED.node as TrailNode, 'rich');
    const game = page.locator('#game');
    const entry = ((await game.getAttribute('data-world-things')) ?? '').split(' ').find((e) => e.startsWith('sled/sled:'));
    const [x, y] = entry!.split(':')[1]!.split(',').map(Number);
    await tapDesign(page, x! - Number(await game.getAttribute('data-cam-x')), y! - Number(await game.getAttribute('data-cam-y')));
    await expect(game).toHaveAttribute('data-sled-ride', 'back', { timeout: waitFor(15_000) });
    await expect(game).toHaveAttribute('data-things-moving', 'none');
    // The guide has just set off for the crest junction it came from: send it to the plaza instead.
    await walkTo(page, 'plazaSW');
    const there = toScreen(TRAIL_NODES.plazaSW);
    const guideAt = async (): Promise<number> => {
      const [gx, gy] = ((await game.getAttribute('data-guide-at')) ?? '').split(',').map(Number) as [number, number];
      return Math.hypot(gx - there.x, gy - there.y);
    };
    // (The map is still sliding when the tap lands, so the guide stops within a few steps of the junction.)
    await expect.poll(guideAt, { timeout: waitFor(15_000) }).toBeLessThan(40);
    await page.waitForTimeout(1_500);
    expect(await guideAt(), 'the guide stays at the plaza: it does not go on to the crest').toBeLessThan(40);
  });

  test('Story 1 on Lite rides the same way', async ({ page }, info) => {
    const log = await ride(page, info, 'lite', 'lantern', 'nubbin');
    expect(log.filter((e) => e.attr === 'data-sled-ride').map((e) => e.value)).toEqual(RIDE_STATES);
  });
});

test.describe('frame rate (plan §6.5)', () => {
  /*
   * 60 frames a second on Rich and Lite, measured on the gate machine (dragon, real GPU). Only
   * the WebGL run on a real GPU asserts; elsewhere the numbers are attached for reading. FPS_MIN
   * sets the floor (default 55: a 60 Hz display with the odd dropped frame).
   */
  const FLOOR = Number(process.env.FPS_MIN) || 55;
  for (const quality of ['rich', 'lite'] as const) {
    test(`${quality}: a walk past the trees and a sled ride hold ${FLOOR}+ fps`, async ({ page }, info) => {
      const meta = info.config.metadata as { renderer?: string; software?: boolean };
      const asserts = meta.renderer === 'webgl' && !meta.software;

      await openAt(page, 'pineGate', quality);
      const toCabin = tapSign(page, 'christmas');
      const walk = fpsSummary(await frameTimes(page, 3_000));
      await toCabin;

      await openAt(page, SLED.node as TrailNode, quality, { buddy: 'nubbin' });
      const game = page.locator('#game');
      const entry = ((await game.getAttribute('data-world-things')) ?? '').split(' ').find((e) => e.startsWith('sled/sled:'));
      const [x, y] = entry!.split(':')[1]!.split(',').map(Number);
      await tapDesign(page, x! - Number(await game.getAttribute('data-cam-x')), y! - Number(await game.getAttribute('data-cam-y')));
      const sled = fpsSummary(await frameTimes(page, 2_500));

      const line = `${quality} walk ${JSON.stringify(walk)} sled ${JSON.stringify(sled)}`;
      info.annotations.push({ type: 'fps', description: line });
      console.log(`fps ${line}`);
      if (!asserts) return;
      expect(walk.fps, `walk fps on ${quality}`).toBeGreaterThanOrEqual(FLOOR);
      expect(sled.fps, `sled fps on ${quality}`).toBeGreaterThanOrEqual(FLOOR);
    });
  }
});
