import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page, waitFor } from './test';
import { endTimes, recordTimeline, SPOKEN_PACE, timeline } from './endTimeline';
import { enterPlace, expectScene, openSign, tapDesign, walkToZone, type PlaceId } from './helpers';

/*
 * How long a child waits at the end of a game (founder play-test 2026-12-22: "there's a pause in
 * there and it makes it really uncertain"). Not part of the test run: a measuring tool.
 *
 *   E2E_MEASURE=1 E2E_MEASURE_OUT=<folder> npx playwright test end-of-game.measure.ts
 *   (add E2E_MEASURE_SHOTS=1 for a picture of each ending's cue and star instead of clean times)
 *
 * It plays a spread of games to the end in the recorded voice (real clip lengths) and writes, per
 * game, the time from the last right answer to the cue, the finish sound, the star, the next
 * spoken line and the panel closing, with the last events before them (<folder>/<kind>.json).
 */
test.use({ pinVoice: null });

const OUT = process.env.E2E_MEASURE_OUT ?? 'test-results/end-of-game';

interface Game {
  place: PlaceId;
  kind: string;
  at: { x: number; y: number };
  zones?: string[];
}

const GAMES: Game[] = [
  { place: 'letters', kind: 'rhyme-time', at: { x: 380, y: 700 }, zones: ['world:letters:sprout-patch', 'world:letters:block-bridge', 'world:letters:picture-pond'] },
  { place: 'shore', kind: 'rhyme-basket', at: { x: 272, y: 540 } },
  { place: 'letters', kind: 'find-letter', at: { x: 190, y: 690 } },
  { place: 'numbers', kind: 'count-tap', at: { x: 190, y: 690 } },
  { place: 'woods', kind: 'letter-leaves', at: { x: 272, y: 560 } },
  { place: 'christmas', kind: 'count', at: { x: 540, y: 660 } },
];

async function play(page: Page, kind: string): Promise<void> {
  const game = page.locator('#game');
  for (let i = 0; i < 200; i++) {
    if ((await game.getAttribute('data-activity')) !== `${kind}:play`) break;
    if (await game.getAttribute('data-all-done')) break;
    const target = await game.getAttribute('data-target');
    if (target) {
      const [x, y] = target.split(',').map(Number);
      await tapDesign(page, x!, y!);
    }
    await page.waitForTimeout(450);
  }
  // Pictures of the ending, when asked for (taking one stalls the page a moment, so not in a timed run).
  if (process.env.E2E_MEASURE_SHOTS) {
    mkdirSync(OUT, { recursive: true });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/${kind}-cue.png` });
    await expect(game).toHaveAttribute('data-activity', `${kind}:done`, { timeout: waitFor(45_000) });
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/${kind}-star.png` });
  }
  await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(45_000) });
}

for (const g of GAMES) {
  test(`${g.kind}: the end of the game, timed`, async ({ page }) => {
    test.setTimeout(waitFor(240_000));
    await recordTimeline(page, { speech: SPOKEN_PACE });
    await page.goto('./');
    await expectScene(page, 'hub');
    await enterPlace(page, g.place);
    for (const zone of g.zones ?? []) await walkToZone(page, zone);
    await openSign(page, g.at, g.kind);
    await play(page, g.kind);
    await expect(page.locator('#game')).toHaveAttribute('data-stars', '1', { timeout: waitFor(8_000) });
    const events = await timeline(page);
    const times = endTimes(events, g.kind);
    const tail = events
      .filter((e) => e.t >= times.tap - 50 && !(e.type === 'mark' && /^(guide|fps|walk|camera)/.test(e.key ?? '')))
      .map((e) => `${String(Math.round(e.t - times.tap)).padStart(6)} ${e.type} ${e.key ?? ''} ${e.value ?? ''} ${e.what ?? ''}`.trimEnd());
    mkdirSync(OUT, { recursive: true });
    writeFileSync(`${OUT}/${g.kind}.json`, JSON.stringify({ kind: g.kind, times, tail }, null, 1));
    console.log(`END ${g.kind} ${JSON.stringify(times)}`);
  });
}
