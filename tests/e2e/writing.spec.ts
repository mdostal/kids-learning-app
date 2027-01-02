import { expect, test, type Page, waitFor } from './test';
import { readFileSync } from 'node:fs';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { enterPlace, expectScene, holdDesign, passGate, recordSpeech, spoken, SPOTS, tapDesign, tapSpot, walkToZone, openSign, answerGameCard, DESIGN } from './helpers';
import { drag, parse, writeToEnd } from './trace';

/*
 * Doodle Path (stories K6, K7 and K8): six writing activities in Big Letters,
 * five in Little Letters, five cursive ones in Loop Lane and four on Paper Porch. Each plays to its star at the
 * lowest level by drawing along the stroke the game marks in data-trace (one
 * test each), and closing early gives no star.
 */

/** Activity spots (src/core/worlds.ts, writing world). */
const BIG_LETTERS = {
  'warm-up-lines': { x: 190, y: 690 },
  'trace-shapes': { x: 272, y: 520 },
  'print-upper-lines': { x: 560, y: 520 },
  'print-upper-slants': { x: 780, y: 540 },
  'print-upper-curves': { x: 1000, y: 540 },
  'trace-numbers': { x: 930, y: 710 },
} as const;

/** The next zones along the path, and their spots (src/core/worlds.ts). */
const ZONES = {
  'little-letters': {
    'print-lower-c': { x: 290, y: 540 },
    'print-lower-down': { x: 490, y: 520 },
    'print-lower-humps': { x: 690, y: 540 },
    'print-lower-rest': { x: 890, y: 540 },
    'letter-partners': { x: 850, y: 700 },
  },
  'loop-lane': {
    'cursive-warm-up': { x: 290, y: 540 },
    'cursive-lower-1': { x: 490, y: 520 },
    'cursive-lower-2': { x: 690, y: 540 },
    'cursive-upper': { x: 890, y: 540 },
    'cursive-joins': { x: 850, y: 700 },
  },
  'paper-porch': {
    'free-letters': { x: 590, y: 560 },
    'write-words': { x: 280, y: 600 },
    'my-name': { x: 900, y: 600 },
    'greeting-card': { x: 620, y: 730 },
  },
} as const;
type ZoneId = keyof typeof ZONES;

/** Every spot with the zones walked through to reach it. */
const ALL: { kind: string; at: { x: number; y: number }; zones: ZoneId[] }[] = [
  ...Object.entries(BIG_LETTERS).map(([kind, at]) => ({ kind, at, zones: [] as ZoneId[] })),
  ...Object.entries(ZONES['little-letters']).map(([kind, at]) => ({ kind, at, zones: ['little-letters'] as ZoneId[] })),
  ...Object.entries(ZONES['loop-lane']).map(([kind, at]) => ({ kind, at, zones: ['little-letters', 'loop-lane'] as ZoneId[] })),
  ...Object.entries(ZONES['paper-porch']).map(([kind, at]) => ({ kind, at, zones: ['little-letters', 'loop-lane', 'paper-porch'] as ZoneId[] })),
];

/** The arrow sign in the bottom right corner: on to the next zone. */

const said = (id: string): string => {
  const [file, ...rest] = id.split('.');
  return (JSON.parse(readFileSync(`content/lines/${file}.json`, 'utf8')).lines as Record<string, { text: string }>)[rest.join('.')].text;
};

async function enterPath(page: Page): Promise<void> {
  await recordSpeech(page);
  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, 'writing');
  await expectScene(page, 'world:writing');
}

/** Walk along the path to a zone, through the ones before it. */
async function walkTo(page: Page, zones: readonly ZoneId[]): Promise<void> {
  for (const zone of zones) await walkToZone(page, `world:writing:${zone}`);
}

async function open(page: Page, at: { x: number; y: number }, kind: string): Promise<void> {
  await openSign(page, at, kind);
}

test.describe('Doodle Path', () => {
  // Each whole game takes about a minute on the shared box, so they run side by side, one test each.
  test.describe.configure({ mode: 'parallel' });

  test('a stroke started in the wrong place is a gentle hint, not a fail', async ({ page }) => {
    await enterPath(page);
    const game = page.locator('#game');
    await open(page, BIG_LETTERS['print-upper-lines'], 'print-upper-lines');
    await expect(game).not.toHaveAttribute('data-trace', '', { timeout: waitFor(10_000) });
    const due = parse((await game.getAttribute('data-trace'))!);
    // Draw the stroke backwards: from its end to its start.
    await drag(page, [...due].reverse());
    await expect.poll(async () => spoken(page), { timeout: waitFor(8_000) }).toContainEqual(expect.stringMatching(/./));
    const heard = await spoken(page);
    expect(heard.some((t) => [said('writing.trace.again.start'), said('writing.trace.again.direction')].includes(t))).toBe(true);
    await expect(game).toHaveAttribute('data-activity', 'print-upper-lines:play');
  });

  // Founder, 2026-12-23: "let them have a little buffer around the lady bug", and words that still
  // make sense "once they've gotten a little ways in".
  test('the ladybug: a finger beside it gets no hint and can slide on; a finger drawing without it hears where it waits', async ({ page }) => {
    test.setTimeout(waitFor(150_000));
    await enterPath(page);
    const game = page.locator('#game');
    await open(page, BIG_LETTERS['warm-up-lines'], 'warm-up-lines');
    await expect(game).toHaveAttribute('data-trace', /\d/, { timeout: waitFor(10_000) });
    const road = parse((await game.getAttribute('data-trace'))!);
    const [start, end] = [road[0], road[road.length - 1]];
    const along = Math.hypot(end.x - start.x, end.y - start.y);
    const step = { x: (end.x - start.x) / along, y: (end.y - start.y) / along };
    const again = said('writing.warm-up-lines.again');
    expect(again).toMatch(/ladybug/i);
    expect(again).not.toMatch(/green dot/i);
    const target = async () => parse((await game.getAttribute('data-target'))!)[0];
    const before = (await spoken(page)).length;

    // 80 px behind the ladybug: off its picture, inside the room around it. No hint, and it has not moved.
    const beside = { x: start.x - step.x * 80, y: start.y - step.y * 80 };
    const third = { x: start.x + step.x * along * 0.35, y: start.y + step.y * along * 0.35 };
    await drag(page, [beside, { x: beside.x, y: beside.y + 4 }], { up: false });
    await page.waitForTimeout(400);
    await expect(game).not.toHaveAttribute('data-hint', /say|show/);
    expect((await spoken(page)).slice(before)).not.toContain(again);
    expect(await target()).toEqual({ x: Math.round(start.x), y: Math.round(start.y) });

    // Without lifting, the finger slides onto it and pulls it a third of the way.
    await drag(page, [beside, start, third], { down: false, up: false });
    await expect.poll(async () => Math.hypot((await target()).x - start.x, (await target()).y - start.y), { timeout: waitFor(5_000) }).toBeGreaterThan(along * 0.25);
    const waiting = await target();
    expect((await spoken(page)).slice(before)).not.toContain(again);

    // Still down, the finger draws away across the page: the ladybug waits, and the game says where.
    const off = { x: third.x, y: third.y + 170 };
    await drag(page, [third, off, { x: off.x - 140, y: off.y }, { x: off.x + 60, y: off.y }], { down: false, up: false });
    await expect(game).toHaveAttribute('data-hint', 'lost', { timeout: waitFor(5_000) });
    await expect.poll(async () => (await spoken(page)).slice(before), { timeout: waitFor(8_000) }).toContain(again);
    const stayed = await target();
    expect(Math.hypot(stayed.x - waiting.x, stayed.y - waiting.y)).toBeLessThan(70);

    // Back on the ladybug, still without lifting, and home.
    await drag(page, [{ x: off.x + 60, y: off.y }, stayed, end], { down: false });
    await writeToEnd(page, 'warm-up-lines');
    await expect(game).toHaveAttribute('data-stars', '1', { timeout: waitFor(8_000) });
  });

  test('Hard: free writing gets no wrong sound; a miss shows the model, and a good numeral moves on', async ({ page }) => {
    test.setTimeout(waitFor(150_000));
    await enterPath(page);
    const game = page.locator('#game');
    await open(page, BIG_LETTERS['trace-numbers'], 'trace-numbers');
    await tapDesign(page, ACTIVITY_BAR.hard.x, ACTIVITY_BAR.hard.y);
    await expect(game).toHaveAttribute('data-mode', 'hard');
    await expect(game).toHaveAttribute('data-item', /^free:/, { timeout: waitFor(10_000) });
    const first = await game.getAttribute('data-item');
    // No model is on the lines, so the game asks which number: a "fish = ?" note, and Nubbin names it.
    await expect(game).toHaveAttribute('data-count-note', '?');
    const asks = async () => (await spoken(page)).filter((t) => t === said('writing.trace-numbers.write')).length;
    await expect.poll(asks, { timeout: waitFor(15_000) }).toBe(1);
    // A tap on the guide says again which number to write.
    await tapDesign(page, ACTIVITY_BAR.guide.x, ACTIVITY_BAR.guide.y);
    await expect.poll(asks, { timeout: waitFor(8_000) }).toBe(2);
    // A little scribble in the corner is not the numeral.
    await drag(page, [{ x: 900, y: 700 }, { x: 960, y: 720 }, { x: 910, y: 740 }]);
    await expect.poll(async () => (await spoken(page)).includes(said('writing.trace.free.again')), { timeout: waitFor(8_000) }).toBe(true);
    await expect(game).toHaveAttribute('data-hint', /.+/);
    await expect(game).toHaveAttribute('data-activity', 'trace-numbers:play');
    await expect(game).toHaveAttribute('data-item', first!);
    // Now write it well: every stroke of the numeral, in order. Lines drawn while the model still
    // plays are dropped (up to ~4 s, longer on a loaded box), so write it again until it is taken.
    await page.waitForTimeout(2500);
    await expect(async () => {
      for (const stroke of (await game.getAttribute('data-trace'))!.split('|')) await drag(page, parse(stroke));
      await expect.poll(async () => (await spoken(page)).includes(said('writing.trace.free.yes')), { timeout: waitFor(8_000) }).toBe(true);
    }).toPass({ timeout: waitFor(60_000) });
  });

  test('WR-12: three not-yet tries are never a wrong sound; the model writes itself and the letter counts', async ({ page }) => {
    test.setTimeout(waitFor(150_000));
    await enterPath(page);
    await walkTo(page, ['little-letters', 'loop-lane', 'paper-porch']);
    const game = page.locator('#game');
    await open(page, ZONES['paper-porch']['free-letters'], 'free-letters');
    await expect(game).toHaveAttribute('data-item', /^free:/, { timeout: waitFor(10_000) });
    const first = await game.getAttribute('data-item');
    // A tap on the guide says again which letter to write (it used to repeat only the game's opening line).
    const asks = async () => (await spoken(page)).filter((t) => [said('writing.free-letters.ask.big'), said('writing.free-letters.ask.small')].includes(t)).length;
    await expect.poll(asks, { timeout: waitFor(15_000) }).toBe(1);
    await tapDesign(page, ACTIVITY_BAR.guide.x, ACTIVITY_BAR.guide.y);
    await expect.poll(asks, { timeout: waitFor(8_000) }).toBe(2);
    const heard = (id: string) => async () => (await spoken(page)).filter((t) => t === said(id)).length;
    for (let i = 1; i <= 2; i++) {
      // A little scribble in the corner is not the letter; wait out the model each time.
      await drag(page, [{ x: 900, y: 700 }, { x: 960, y: 720 }, { x: 910, y: 740 }]);
      await expect.poll(heard('writing.free-letters.again'), { timeout: waitFor(8_000) }).toBe(i);
      await expect(game).toHaveAttribute('data-item', first!);
      await page.waitForTimeout(4500);
    }
    await drag(page, [{ x: 900, y: 700 }, { x: 960, y: 720 }, { x: 910, y: 740 }]);
    await expect.poll(heard('writing.free-letters.model'), { timeout: waitFor(8_000) }).toBe(1);
    await expect(game).toHaveAttribute('data-hint', 'show');
    // After the model the letter counts and the next one is asked for.
    await expect(game).not.toHaveAttribute('data-item', first!, { timeout: waitFor(15_000) });
    await expect(game).toHaveAttribute('data-activity', 'free-letters:play');
    expect(await spoken(page)).not.toContain(said('writing.trace.again.path'));
  });

  test('WR-19 and WR-20: the name is said but never stored; a kept card holds the child\'s ink, not the word or the name', async ({ page }) => {
    test.setTimeout(waitFor(300_000));
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    await enterPlace(page, 'writing');
    await walkTo(page, ['little-letters', 'loop-lane', 'paper-porch']);
    const game = page.locator('#game');
    await open(page, ZONES['paper-porch']['greeting-card'], 'greeting-card');
    await writeToEnd(page, 'greeting-card');
    await expect(game).toHaveAttribute('data-picture', 'saved');
    const word = (await game.getAttribute('data-word')) ?? '';
    expect(word).not.toBe('');
    const stored = await page.evaluate(() => Object.keys(localStorage).map((k) => localStorage.getItem(k) ?? '').join('\n'));
    const db = await page.evaluate(async () => {
      const names = (await indexedDB.databases()).map((d) => d.name ?? '');
      return names.join(',');
    });
    // The card is stored as strokes and stickers; the word's text appears nowhere in storage.
    expect(stored.toLowerCase()).not.toContain(`"${word.toLowerCase()}"`);
    expect(db).not.toContain(word);
    await open(page, ZONES['paper-porch']['my-name'], 'my-name');
    await writeToEnd(page, 'my-name');
    await expect(game).toHaveAttribute('data-stars', '2', { timeout: waitFor(8_000) });
    // Saving the card as an image is a grown-up action, behind the gate: drawn on the device as a PNG.
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="device"]').click();
    const save = page.locator('#parent .p-card-save');
    await expect(save).toHaveCount(1);
    const [download] = await Promise.all([page.waitForEvent('download'), save.click()]);
    expect(download.suggestedFilename()).toBe('card.png');
    const file = test.info().outputPath('card.png');
    await download.saveAs(file);
    const png = readFileSync(file);
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.length).toBeGreaterThan(5_000);
  });

  for (const { kind, at, zones } of ALL) {
    test(`${kind}: plays to its star in Easy`, async ({ page }) => {
      test.setTimeout(waitFor(240_000));
      await enterPath(page);
      await walkTo(page, zones);
      const game = page.locator('#game');
      await open(page, at, kind);
      await expect(game).toHaveAttribute('data-mode', 'easy');
      await expect(game).toHaveAttribute('data-game', kind);
      await expect(game).toHaveAttribute('data-game-ask', said(`games.ask.${kind}`));
      // The header in the game's corner: the picture of its sign and its name, beside what is asked (W21d).
      await expect(game).toHaveAttribute('data-game-picture', /^(?!none$)[a-z0-9-]+$/); // its sign's sticker art (gameArt, unit-tested)
      await expect(game).toHaveAttribute('data-game-name', said(`games.name.${kind}`).replace(/\.$/, ''));
      await writeToEnd(page, kind);
      await expect(game).toHaveAttribute('data-stars', '1', { timeout: waitFor(8_000) });
      // The spot's picture sign now shows its star as earned.
      await expect(game).toHaveAttribute('data-earned', kind);
      const heard = await spoken(page);
      const zoneLines = zones.map((z) => `writing.zone.${z}`);
      // A print level that traced a real word says so and ends by saying the word; a letters round keeps the set's line.
      const word = kind.startsWith('print-') ? ((await game.getAttribute('data-word')) ?? '') : '';
      const ending = word ? ['writing.print-word.intro', `writing.word.${word.toLowerCase()}`] : [`writing.${kind}.done`];
      // The guide said the game's name on the way to its sign, and the game showed its name plate.
      expect(heard, 'the name').toContain(said(`games.name.${kind}`));
      for (const id of ['worlds.writing.arrive', ...zoneLines, ...ending, ...(kind === 'trace-numbers' ? ['writing.trace-numbers.count', 'numbers.1'] : [])])
        expect(heard, id).toContain(said(id));
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
      expect(saved.children[0].done).toHaveLength(1);
      await tapSpot(page, SPOTS.book);
      await expect(game).toHaveAttribute('data-stickers', '1');
    });
  }

  for (const { kind, at, zones } of ALL) {
    test(`${kind}: closing early gives no star`, async ({ page }) => {
      await enterPath(page);
      await walkTo(page, zones);
      const game = page.locator('#game');
      await open(page, at, kind);
      await page.waitForTimeout(500);
      await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
      await expect(game).toHaveAttribute('data-activity', 'none');
      await page.waitForTimeout(500);
      await expect(game).toHaveAttribute('data-stars', '0');
    });
  }

  test('a sign tapped from where Nubbin already stands: the name card says the name, then Play opens the game with its instruction', async ({ page }) => {
    await enterPath(page);
    const game = page.locator('#game');
    const at = BIG_LETTERS['warm-up-lines'];
    await open(page, at, 'warm-up-lines');
    await page.waitForTimeout(500);
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none');
    await expect(game).toHaveAttribute('data-game', 'none');
    await page.waitForTimeout(700); // the last line ends
    const before = (await spoken(page)).length;
    await tapDesign(page, at.x, at.y); // no walk: the card asks on this very tap
    expect(await answerGameCard(page, 'go')).toBe('Warm-up lines');
    await expect(game).toHaveAttribute('data-activity', 'warm-up-lines:play', { timeout: waitFor(10_000) });
    await expect.poll(async () => (await spoken(page)).slice(before), { timeout: waitFor(8_000) }).toContain(said('writing.warm-up-lines.intro'));
    const heard = (await spoken(page)).slice(before);
    expect(heard[0]).toBe(said('games.name.warm-up-lines'));
    expect(heard.indexOf(said('writing.warm-up-lines.intro'))).toBeGreaterThan(0);
  });

  // Backlog t-102 (2026-12-26): the card opened on the press and the lift of the same finger closed it,
  // every time, so a game could not be opened again from where the guide stood. The test above taps
  // with both events at once and passed all the same, except when a frame fell between them.
  test('a finger that stays down a moment on a sign Nubbin already stands at: the card opens and waits; the lift answers nothing', async ({ page }) => {
    await enterPath(page);
    const game = page.locator('#game');
    const at = BIG_LETTERS['warm-up-lines'];
    await open(page, at, 'warm-up-lines');
    await page.waitForTimeout(500);
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none');
    await page.waitForTimeout(700); // the last line ends
    const before = (await spoken(page)).length;
    for (const hold of [40, 150, 400]) {
      await holdDesign(page, at.x, at.y, hold);
      await expect(game).toHaveAttribute('data-game-card', 'writing/warm-up-lines', { timeout: waitFor(10_000) });
      await page.waitForTimeout(600); // long enough for a lift to have closed it
      await expect(game, `held ${hold} ms`).toHaveAttribute('data-game-card', 'writing/warm-up-lines');
      await expect(game).toHaveAttribute('data-activity', 'none'); // nor did the lift press Play
      // Not now, pressed the same way, still puts the card away.
      const [sx, sy] = ((await game.getAttribute('data-game-card-stay')) ?? '').split(',').map(Number);
      await holdDesign(page, sx!, sy!, hold);
      await expect(game).toHaveAttribute('data-game-card', 'none');
      await page.waitForTimeout(400);
    }
    // "Okay! Let's look around some more." was said three times, once for each Not now, and never for a lift.
    expect((await spoken(page)).slice(before).filter((t) => t === said('lantern.stay'))).toHaveLength(3);
    // Play, pressed the same way, opens the game.
    await holdDesign(page, at.x, at.y, 150);
    await expect(game).toHaveAttribute('data-game-card', 'writing/warm-up-lines', { timeout: waitFor(10_000) });
    const [gx, gy] = ((await game.getAttribute('data-game-card-go')) ?? '').split(',').map(Number);
    await holdDesign(page, gx!, gy!, 150);
    await expect(game).toHaveAttribute('data-activity', 'warm-up-lines:play', { timeout: waitFor(10_000) });
  });

  test('the name card (W21c): it shows the game and says its name; Not now, or a tap beside the card, stays; Play opens the game', async ({ page }) => {
    await enterPath(page);
    const game = page.locator('#game');
    const at = BIG_LETTERS['warm-up-lines'];
    await page.waitForTimeout(700); // the welcome ends
    const before = (await spoken(page)).length;
    await tapDesign(page, at.x, at.y);
    await expect(game).toHaveAttribute('data-game-card', 'writing/warm-up-lines', { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-game-card-name', 'Warm-up lines');
    await expect.poll(async () => (await spoken(page)).slice(before), { timeout: waitFor(8_000) }).toContain(said('games.name.warm-up-lines'));
    // Nothing is on a timer: the card waits, and the game has not opened.
    await page.waitForTimeout(1500);
    await expect(game).not.toHaveAttribute('data-activity', /:play$/);

    // Not now: the card goes, the game stays shut, and the guide says so.
    await answerGameCard(page, 'stay');
    await expect(game).not.toHaveAttribute('data-activity', /:play$/);
    await expect.poll(async () => (await spoken(page)).slice(before), { timeout: waitFor(8_000) }).toContain(said('lantern.stay'));

    // A tap beside the card means Not now too.
    await tapDesign(page, at.x, at.y);
    await expect(game).toHaveAttribute('data-game-card', 'writing/warm-up-lines', { timeout: waitFor(10_000) });
    await page.waitForTimeout(900); // SHADE_QUIET (src/scenes/askCard.ts)
    const go = ((await game.getAttribute('data-game-card-go')) ?? '').split(',').map(Number);
    const side = go[0]! > DESIGN.width / 2 ? 40 : DESIGN.width - 40;
    await tapDesign(page, side, 420);
    await expect(game).toHaveAttribute('data-game-card', 'none');
    await expect(game).not.toHaveAttribute('data-activity', /:play$/);

    // Play opens it.
    await openSign(page, at, 'warm-up-lines');
  });
});
