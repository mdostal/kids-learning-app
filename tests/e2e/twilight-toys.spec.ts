import { expect, test, waitFor, type Page } from './test';
import { expectScene, tapDesign } from './helpers';
import { mapSettled } from './lantern-helpers';
import { toScreen, TRAIL_NODES } from '../../src/core/lantern/homeMap';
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
    test.setTimeout(waitFor(60_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // The footbridge lies on the plaza's south spoke, turned a quarter so its planks cross the walk (Dev Map 12-19):
    // its west end (plank 0, the low note) is to the north.
    await openAt(page, 'plaza', 'rich');
    const game = page.locator('#game');
    const planks = CHIME_BRIDGE.parts.filter((p) => p.id.startsWith('plank-'));
    const south = planks.map((p) => `${CHIME_BRIDGE.id}/${p.id}:${p.note}`).join(' ');
    // Tap the south junction: the guide walks south over the bridge, up the scale.
    const camX = Number(await game.getAttribute('data-cam-x'));
    const camY = Number(await game.getAttribute('data-cam-y'));
    const to = toScreen(TRAIL_NODES.plazaS);
    await tapDesign(page, to.x - camX, to.y - camY);
    await expect(game).toHaveAttribute('data-toy-notes', new RegExp(`${south}$`), { timeout: waitFor(15_000) });
    await expect(game).toHaveAttribute('data-beaver', '1', { timeout: waitFor(2_000) });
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
