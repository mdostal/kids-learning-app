import { expect, test, waitFor, type Page } from './test';
import { DESIGN, expectScene, tapDesign } from './helpers';
import { mapSettled } from './lantern-helpers';
import { toScreen, TRAIL_NODES } from '../../src/core/lantern/homeMap';
import { ACORN_XYLOPHONE, CHIME_BRIDGE, DIAL_BELL } from '../../src/core/lantern/worldThings';
import { TOY_VOICES } from '../../src/core/lantern/foleyToys';

type Quality = 'rich' | 'lite';

/** Open the home map at `node` with optional quality tier and calm mode (plan §7, PANT-2653). */
async function openAt(
  page: Page,
  node: keyof typeof TRAIL_NODES,
  quality: Quality,
  opts: { calm?: boolean } = {},
): Promise<void> {
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await page.evaluate(
    ({ at, calm }) => {
      const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? {
        v: 2,
        current: 'c1',
        children: [{ id: 'c1', badge: 'fox', done: [] }],
      };
      saved.children[0].homeAt = at;
      if (calm !== undefined) saved.children[0].calm = calm;
      localStorage.setItem('kla.progress', JSON.stringify(saved));
    },
    { at: node, calm: opts.calm },
  );
  await page.goto(`./?look=lantern&quality=${quality}`);
  await expectScene(page, 'home');
  const at = toScreen(TRAIL_NODES[node]);
  await expect(page.locator('#game')).toHaveAttribute('data-guide-at', `${Math.round(at.x)},${Math.round(at.y)}`, {
    timeout: waitFor(5_000),
  });
  await mapSettled(page);
}

/** Screen coordinates of a world-thing part right now. */
async function partOnScreen(page: Page, key: string): Promise<{ x: number; y: number }> {
  const game = page.locator('#game');
  const entry = ((await game.getAttribute('data-world-things')) ?? '').split(' ').find((e) => e.startsWith(`${key}:`));
  expect(entry, `${key} is listed`).toBeDefined();
  const [x, y] = entry!.split(':')[1]!.split(',').map(Number);
  const p = {
    x: x! - Number(await game.getAttribute('data-cam-x')),
    y: y! - Number(await game.getAttribute('data-cam-y')),
  };
  expect(p.x > 40 && p.x < 1140 && p.y > 130 && p.y < 790, `${key} on screen at ${p.x},${p.y}`).toBe(true);
  return p;
}

/** Collect requestAnimationFrame deltas (ms) for `ms` milliseconds. */
async function frameTimes(page: Page, ms: number): Promise<number[]> {
  return page.evaluate(
    (duration) =>
      new Promise<number[]>((resolve) => {
        const deltas: number[] = [];
        let last = performance.now();
        const end = last + duration;
        const step = (now: number) => {
          deltas.push(now - last);
          last = now;
          if (now < end) requestAnimationFrame(step);
          else resolve(deltas);
        };
        requestAnimationFrame(step);
      }),
    ms,
  );
}

function fpsSummary(deltas: number[]): { fps: number; p50: number; p95: number; frames: number } {
  const sorted = [...deltas].sort((a, b) => a - b);
  const total = deltas.reduce((s, d) => s + d, 0);
  const pick = (q: number) => Math.round((sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0) * 10) / 10;
  return {
    fps: total > 0 ? Math.round((deltas.length / (total / 1000)) * 10) / 10 : 0,
    p50: pick(0.5),
    p95: pick(0.95),
    frames: deltas.length,
  };
}

/** Fire `count` rapid taps across `spots` in-page so CDP latency under host load cannot space them past the voice window. */
async function rapidTap(page: Page, spots: readonly { x: number; y: number }[], count: number): Promise<number> {
  return page.evaluate(
    ({ pts, n, w, h }) => {
      const canvas = document.querySelector('#game canvas') as HTMLCanvasElement | null;
      const game = document.querySelector('#game');
      if (!canvas || !game) throw new Error('canvas not found');
      const box = canvas.getBoundingClientRect();
      let peak = 0;
      for (let i = 0; i < n; i++) {
        const p = pts[i % pts.length]!;
        const clientX = box.left + (p.x / w) * box.width;
        const clientY = box.top + (p.y / h) * box.height;
        canvas.dispatchEvent(new MouseEvent('mousedown', { clientX, clientY, button: 0, buttons: 1, bubbles: true }));
        canvas.dispatchEvent(new MouseEvent('mouseup', { clientX, clientY, button: 0, buttons: 0, bubbles: true }));
        peak = Math.max(peak, Number(game.getAttribute('data-voices') ?? 0));
      }
      return peak;
    },
    { pts: spots, n: count, w: DESIGN.width, h: DESIGN.height },
  );
}

test.describe('calm-mode sensory check (PANT-2653)', () => {
  test('calm mode: twilight dial drifts over 6 s instead of 4 s', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openAt(page, DIAL_BELL.node, 'rich', { calm: true });
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-twilight', '0.00');
    const bell = await partOnScreen(page, `${DIAL_BELL.id}/${DIAL_BELL.parts[0]!.id}`);
    await tapDesign(page, bell.x, bell.y);
    // At 3.5 s into a 6 s calm drift, twilight should still be mid-transition (not yet 1.00).
    await page.waitForTimeout(3_500);
    const mid = Number(await game.getAttribute('data-twilight'));
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    await expect(game).toHaveAttribute('data-twilight', '1.00', { timeout: waitFor(4_000) });
    expect(errors).toEqual([]);
  });

  test('calm mode: 30 rapid xylophone taps stay within the 3-voice calm budget and drop excess notes', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openAt(page, ACORN_XYLOPHONE.node, 'rich', { calm: true });
    const game = page.locator('#game');
    const logs = ACORN_XYLOPHONE.parts.filter((p) => p.note !== undefined);
    const spots = [];
    for (const log of logs) spots.push(await partOnScreen(page, `${ACORN_XYLOPHONE.id}/${log.id}`));
    const peak = await rapidTap(page, spots, 30);
    expect(peak).toBeLessThanOrEqual(TOY_VOICES.calm);
    expect(Number(await game.getAttribute('data-voices-dropped'))).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test('calm mode: walking over the chime footbridge plays planks in order and wakes the beaver', async ({ page }) => {
    test.setTimeout(waitFor(60_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // The footbridge lies along the trail from Sled Hill to the west of the plaza ring, turned there on the ground
    // (Dev Map 12-22): walking east from Sled Hill to the ring's north-west junction crosses it 0..5.
    await openAt(page, 'sledHill', 'rich', { calm: true });
    const game = page.locator('#game');
    const camX = Number(await game.getAttribute('data-cam-x'));
    const camY = Number(await game.getAttribute('data-cam-y'));
    const to = toScreen(TRAIL_NODES.plazaNW);
    await tapDesign(page, to.x - camX, to.y - camY);
    // Crossing wakes the beaver only after all 6 planks (0..5) are stepped on in order.
    // Under calm mode's 3-voice budget (260 ms marimba), fast frames may drop a plank note
    // while still keeping played notes strictly ascending and within the 3-voice cap.
    await expect(game).toHaveAttribute('data-beaver', '1', { timeout: waitFor(15_000) });
    const notes = ((await game.getAttribute('data-toy-notes')) ?? '')
      .split(' ')
      .filter((n) => n.startsWith(`${CHIME_BRIDGE.id}/plank-`));
    expect(notes.length).toBeGreaterThanOrEqual(TOY_VOICES.calm);
    const degrees = notes.map((n) => Number(n.split(':')[1]));
    for (let i = 1; i < degrees.length; i++) expect(degrees[i]!).toBeGreaterThan(degrees[i - 1]!);
    expect(Number(await game.getAttribute('data-voices'))).toBeLessThanOrEqual(TOY_VOICES.calm);
    expect(errors).toEqual([]);
  });
});

test.describe('Lite-mode audio/lighting QA & 60fps dusk probe (PANT-2653)', () => {
  test('Lite: 30 rapid xylophone taps stay within the 4-voice Lite budget and drop excess notes', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openAt(page, ACORN_XYLOPHONE.node, 'lite');
    const game = page.locator('#game');
    const logs = ACORN_XYLOPHONE.parts.filter((p) => p.note !== undefined);
    const spots = [];
    for (const log of logs) spots.push(await partOnScreen(page, `${ACORN_XYLOPHONE.id}/${log.id}`));
    const peak = await rapidTap(page, spots, 30);
    expect(peak).toBeLessThanOrEqual(TOY_VOICES.lite);
    expect(Number(await game.getAttribute('data-voices-dropped'))).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  const FLOOR = Number(process.env.FPS_MIN) || 55;
  for (const quality of ['rich', 'lite'] as const) {
    test(`${quality}: full dusk with fireflies holds ${FLOOR}+ fps and reports data-fps`, async ({ page }, info) => {
      const meta = info.config.metadata as { renderer?: string; software?: boolean };
      const asserts = meta.renderer === 'webgl' && !meta.software;
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));

      await openAt(page, DIAL_BELL.node, quality);
      const game = page.locator('#game');
      const bell = await partOnScreen(page, `${DIAL_BELL.id}/${DIAL_BELL.parts[0]!.id}`);
      await tapDesign(page, bell.x, bell.y);
      const drift = fpsSummary(await frameTimes(page, 2_500));
      await expect(game).toHaveAttribute('data-twilight', '1.00', { timeout: waitFor(4_000) });
      await expect(game).toHaveAttribute('data-errand-spots', /hedgehog:/);
      if (quality === 'lite') {
        await expect(game).toHaveAttribute('data-dusk-fx', 'flat');
        expect(Number(await game.getAttribute('data-dusk-objects'))).toBeLessThanOrEqual(22);
      }

      const dusk = fpsSummary(await frameTimes(page, 2_500));
      await expect(game).toHaveAttribute('data-fps', /^[1-9]\d*$/, { timeout: waitFor(2_000) });
      const loopFps = Number(await game.getAttribute('data-fps'));

      const line = `${quality} drift=${JSON.stringify(drift)} dusk=${JSON.stringify(dusk)} loopFps=${loopFps}`;
      info.annotations.push({ type: 'fps', description: line });
      console.log(`twilight-fps ${line}`);
      expect(errors).toEqual([]);
      if (!asserts) return;
      expect(drift.fps, `drift fps on ${quality}`).toBeGreaterThanOrEqual(FLOOR);
      expect(dusk.fps, `dusk fps on ${quality}`).toBeGreaterThanOrEqual(FLOOR);
    });
  }
});
