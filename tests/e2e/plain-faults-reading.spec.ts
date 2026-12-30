import { expect, test, waitFor, type Page } from './test';
import { readFileSync } from 'node:fs';
import { ACTIVITY_BAR, QUESTION_NOTE } from '../../src/core/layout';
import { expectScene, recordSpeech, spoken, tapDesign } from './helpers';

/*
 * Plain faults of the reading, number and hunt games (games deep dive, story 04, 2026-12-26).
 *
 * 1. Story Book and Slide Sled: one touch on the last letter counted as sliding the whole word. Here
 *    that touch gets a soft bob and nothing else, and a wobbly slide over every letter still reads.
 * 2. Look and find: only the first thing to find was said. Here every thing is said as it becomes the
 *    one wanted, and again on a tap of its picture in the list.
 * 3. More or less, measuring and the balance each had one hint line, and it pointed at the wrong answer
 *    when "fewer", "shorter" or "lighter" was asked. Here a wrong tap is made on each and the line heard.
 * 4. The balance's picture card copied the real tilt, so its hand sat on the answer's side. Here the
 *    hand's place is read on every round of a first level.
 */

type Named = { name: string; x: number; y: number };
type Hooks = {
  __klaOpenGame(world: string, id: string): boolean;
  __klaGame: { scene: { getScene(k: string): { children: { list: Named[] }; svc?: { progress: { setLevel(w: string, a: string, k: string, l: number): void } } } } };
};

const said = (id: string): string => {
  const [file, ...rest] = id.split('.');
  return (JSON.parse(readFileSync(`content/lines/${file}.json`, 'utf8')).lines as Record<string, { text: string }>)[rest.join('.')].text;
};

const thrown = new WeakMap<Page, string[]>();

async function start(page: Page): Promise<void> {
  const errors: string[] = [];
  thrown.set(page, errors);
  page.on('pageerror', (e) => errors.push(e.message));
  await recordSpeech(page);
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).__klaTapSweep = true;
  });
  await page.goto('./');
  await expectScene(page, 'hub');
  // Nothing is said until the first touch (src/main.ts firstTap). A touch that lands on nothing lets the
  // home map say its hello now, so that every line after this belongs to the game under test.
  await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown')));
  await expect.poll(async () => (await spoken(page)).length, { timeout: waitFor(15_000) }).toBeGreaterThan(0);
  await quiet(page);
}

/** Open a game over the home map, at the child's saved level. */
async function open(page: Page, world: string, id: string, kind: string = id): Promise<void> {
  expect(await page.evaluate(([w, a]) => (window as unknown as Hooks).__klaOpenGame(w, a), [world, id])).toBe(true);
  await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: waitFor(15_000) });
}

/** Put the child's record of a game on a level (counted from 0) and open the game again there. */
async function openAt(page: Page, world: string, id: string, level: number): Promise<void> {
  await open(page, world, id);
  await page.evaluate(([w, a, l]) => (window as unknown as Hooks).__klaGame.scene.getScene('activity').svc!.progress.setLevel(w as string, a as string, a as string, l as number), [world, id, level]);
  await open(page, world, id);
  await expect(page.locator('#game')).toHaveAttribute('data-level', String(level + 1), { timeout: waitFor(15_000) });
}

/** The game's things by name, read from the game itself. */
async function things(page: Page, prefix: string): Promise<Named[]> {
  return page.evaluate((p) => {
    return (window as unknown as Hooks).__klaGame.scene
      .getScene('activity')
      .children.list.filter((o) => typeof o.name === 'string' && o.name.startsWith(p))
      .map((o) => ({ name: o.name, x: o.x, y: o.y }));
  }, prefix);
}

const attr = (page: Page, key: string): Promise<string | null> => page.locator('#game').getAttribute(`data-${key}`);
const num = async (page: Page, key: string): Promise<number> => Number((await attr(page, key)) ?? 0);
const target = async (page: Page): Promise<{ x: number; y: number }> => {
  const [x, y] = ((await attr(page, 'target')) ?? '').split(',').map(Number);
  return { x: x!, y: y! };
};

/** Wait until the guide has gone quiet (nothing new said for a second), and return how many lines there have been. */
async function quiet(page: Page): Promise<number> {
  let last = -1;
  await expect(async () => {
    const n = (await spoken(page)).length;
    const same = n === last;
    last = n;
    expect(same).toBe(true);
  }).toPass({ timeout: waitFor(30_000), intervals: [1000] });
  return last;
}

/** The slide track on screen: its first tile, how many tiles, and the step between them (layout.ts SLIDE_TILE). */
async function track(page: Page): Promise<{ first: { x: number; y: number }; tiles: number; last: number }> {
  const row = (await things(page, 'slide-track'))[0]!;
  const first = await target(page);
  const tiles = Math.round((2 * (row.x - first.x)) / 150) + 1;
  return { first, tiles, last: first.x + (tiles - 1) * 150 };
}

/**
 * A small hand sliding along the word: it starts left of the first letter, wanders up and down, and now
 * and then slips back a little before going on. Every letter is crossed, in order.
 */
async function wobblySlide(page: Page, t: { first: { x: number; y: number }; last: number }): Promise<void> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = (x: number, y: number): [number, number] => [box.x + (x / 1180) * box.width, box.y + (y / 820) * box.height];
  const y = (x: number) => t.first.y + 10 + 40 * Math.sin(x / 38);
  let x = t.first.x - 90;
  await page.mouse.move(...at(x, y(x)));
  await page.mouse.down();
  for (let step = 0; x < t.last + 80; step++) {
    x += 22;
    await page.mouse.move(...at(x, y(x)));
    if (step % 5 === 4) {
      await page.mouse.move(...at(x - 34, y(x - 34)));
      await page.mouse.move(...at(x, y(x)));
    }
  }
  await page.mouse.up();
}

test.describe('a slide has to cross every letter', () => {
  test.setTimeout(waitFor(180_000));

  test('story book: a touch on the last letter alone is a soft bob and nothing more; a wobbly slide over every letter reads the page', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await open(page, 'letters', 'read-reveal');
    await expect(game).toHaveAttribute('data-word', /.+/);
    const word = (await attr(page, 'word'))!;
    const t = await track(page);
    expect(t.tiles).toBeGreaterThanOrEqual(3);
    const before = await quiet(page);

    // The last letter, three times: it bobs each time; no sound is said, nothing lights, no picture.
    for (let k = 1; k <= 3; k++) {
      await tapDesign(page, t.last, t.first.y);
      await expect(game).toHaveAttribute('data-tap-nudge', /^slide-track-ahead:\d+$/);
      await page.waitForTimeout(250);
    }
    await page.waitForTimeout(waitFor(1200));
    expect(await num(page, 'slid')).toBe(0);
    expect(await attr(page, 'painted')).toBeNull();
    expect(await attr(page, 'points')).toBe('0');
    expect(await attr(page, 'word')).toBe(word);
    expect((await spoken(page)).slice(before), 'nothing is said for a touch on the last letter').toEqual([]);

    // Now a real slide, as a small hand does it.
    await wobblySlide(page, t);
    await expect(game).toHaveAttribute('data-painted', /.+/, { timeout: waitFor(10_000) });
    expect(await num(page, 'slid')).toBe(t.tiles);
    await expect.poll(async () => (await spoken(page)).length - before, { timeout: waitFor(20_000) }).toBeGreaterThanOrEqual(t.tiles + 1);
    const heard = (await spoken(page)).slice(before, before + t.tiles + 1);
    expect(heard[t.tiles]!.toLowerCase(), `each sound, then the word: ${heard.join(' | ')}`).toContain(word.toLowerCase());
    await expect(game).toHaveAttribute('data-points', '1');
    expect(thrown.get(page)).toEqual([]);
  });

  test('slide sled: a touch on the last letter is not a ride, so the pictures still wait; a wobbly ride over every letter opens them', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await open(page, 'letters', 'slide-sled');
    await expect(game).toHaveAttribute('data-word', /.+/);
    const word = (await attr(page, 'word'))!;
    const t = await track(page);
    expect(t.tiles).toBeGreaterThanOrEqual(3);
    const before = await quiet(page);
    const sled = async (): Promise<number> => (await things(page, 'rider-slide-track'))[0]!.x;
    const parked = await sled();
    expect(parked).toBeLessThan(t.first.x);

    for (let k = 1; k <= 3; k++) {
      await tapDesign(page, t.last, t.first.y);
      await expect(game).toHaveAttribute('data-tap-nudge', /^slide-track-ahead:\d+$/);
      await page.waitForTimeout(250);
    }
    expect(await num(page, 'slid')).toBe(0);
    // The sled has not gone anywhere: it does not wait under the last letter as if the ride were made.
    expect(await sled()).toBe(parked);
    // The right picture, tapped now, is not an answer: the ride has not been made.
    const answer = (await things(page, `sled-${word}`))[0]!;
    await tapDesign(page, answer.x, answer.y);
    await page.waitForTimeout(waitFor(1200));
    await expect(game).toHaveAttribute('data-points', '0');
    expect(await attr(page, 'word')).toBe(word);
    const sounds = (await spoken(page)).slice(before).filter((line) => line.toLowerCase().includes(word.toLowerCase()));
    expect(sounds, 'the word is not said for a touch on the last letter').toEqual([]);

    await wobblySlide(page, t);
    expect(await num(page, 'slid')).toBe(t.tiles);
    expect(await sled(), 'the sled rode to the end with the finger').toBeGreaterThanOrEqual(t.last);
    // The sounds and the word are said, then the picture counts.
    await expect(async () => {
      if ((await attr(page, 'points')) === '0') await tapDesign(page, answer.x, answer.y);
      await expect(game).toHaveAttribute('data-points', '1', { timeout: 1500 });
    }).toPass({ timeout: waitFor(30_000) });
    expect((await spoken(page)).slice(before).some((line) => line.toLowerCase().includes(word.toLowerCase()))).toBe(true);
    expect(thrown.get(page)).toEqual([]);
  });
});

test.describe('look and find says every thing it asks for', () => {
  test.setTimeout(waitFor(180_000));

  test('each thing is said when it becomes the one wanted, and again on a tap of its picture in the list', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await open(page, 'letters', 'look-find');
    await expect(game).toHaveAttribute('data-want', /.+/);
    const n = await num(page, 'things');
    expect(n).toBe(4);
    const ask = said('letters.lookfind.ask');
    /** How many times "Can you find the" was followed by this name, from line `from` on. */
    const asked = async (name: string, from: number): Promise<number> => {
      const lines = (await spoken(page)).slice(from);
      return lines.filter((line, i) => line === said(`words.${name}`) && lines[i - 1] === ask).length;
    };

    let mark = 0;
    const wanted: string[] = [];
    for (let k = 0; k < n; k++) {
      const want = (await attr(page, 'want'))!;
      wanted.push(want);
      // Said as it becomes the one wanted: the first with the opening, the others after the find before.
      await expect.poll(() => asked(want, mark), { message: `thing ${k + 1} (${want}) is asked for aloud`, timeout: waitFor(15_000) }).toBe(1);
      await quiet(page);
      // Its picture in the list says it again.
      const picture = (await things(page, `look-list-${want}`))[0]!;
      await tapDesign(page, picture.x, picture.y);
      await expect.poll(() => asked(want, mark), { message: `the list says ${want} again`, timeout: waitFor(15_000) }).toBe(2);
      await quiet(page);
      mark = (await spoken(page)).length;
      const at = await target(page);
      await tapDesign(page, at.x, at.y);
      await expect(game).toHaveAttribute('data-found', String(k + 1), { timeout: waitFor(10_000) });
    }
    expect(new Set(wanted).size).toBe(n);
    await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(40_000) });
    expect(thrown.get(page)).toEqual([]);
  });
});

test.describe('a hint that fits the word asked', () => {
  test.setTimeout(waitFor(240_000));

  /** Play rounds until one asks `word`; make one wrong tap there and return what was said for it. Other rounds are answered right. */
  async function wrongOn(page: Page, word: string, wrongTap: () => Promise<void>, rounds: number): Promise<string[]> {
    const game = page.locator('#game');
    for (let k = 0; k < rounds; k++) {
      await expect(game).toHaveAttribute('data-points', String(k), { timeout: waitFor(15_000) });
      await quiet(page);
      const asking = (await attr(page, 'ask-card')) ?? '';
      if (asking === word) {
        const from = (await spoken(page)).length;
        await wrongTap();
        await expect(game).toHaveAttribute('data-hint', 'say', { timeout: waitFor(10_000) });
        await expect.poll(async () => (await spoken(page)).length, { timeout: waitFor(10_000) }).toBeGreaterThan(from);
        return (await spoken(page)).slice(from);
      }
      const at = await target(page);
      await tapDesign(page, at.x, at.y);
    }
    throw new Error(`no round asked "${word}" in ${rounds} rounds`);
  }

  test('more or less, "fewer": the line asks which side stops first, not which has fish left over', async ({ page }) => {
    await start(page);
    // "Fewer" is asked at the third level.
    await openAt(page, 'numbers', 'more-or-less', 2);
    const heard = await wrongOn(
      page,
      'fewer',
      async () => {
        const at = await target(page);
        const nets = await things(page, 'net-zone-');
        // A net that is not the answer (the answer may be a net, or "the same" in the middle).
        const wrong = nets.find((net) => Math.abs(net.x - at.x) > 50) ?? nets[0]!;
        await tapDesign(page, wrong.x, wrong.y);
      },
      4,
    );
    expect(heard).toContain(said('cove.more-or-less.again.fewer'));
    expect(heard).not.toContain(said('cove.more-or-less.again'));
    expect(thrown.get(page)).toEqual([]);
  });

  test('measuring, "shorter": the line asks which one stops first, not which goes farther', async ({ page }) => {
    await start(page);
    await open(page, 'numbers', 'measure');
    const heard = await wrongOn(
      page,
      'shorter',
      async () => {
        const at = await target(page);
        const ribbons = await things(page, 'ribbon-');
        const wrong = ribbons.find((r) => Math.abs(r.y - at.y) > 20)!;
        await tapDesign(page, wrong.x, wrong.y);
      },
      4,
    );
    expect(heard).toContain(said('cove.measure.again.shorter'));
    expect(heard).not.toContain(said('cove.measure.again'));
    expect(thrown.get(page)).toEqual([]);
  });

  test('the balance, "lighter": the line asks which is easier to lift; and the card never shows which side', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await open(page, 'numbers', 'balance');
    const middle = QUESTION_NOTE.barAt.x;
    const seen: { ask: string; hand: 'left' | 'right'; answer: 'left' | 'right' }[] = [];
    let heard: string[] | null = null;
    for (let k = 0; k < 4; k++) {
      await expect(game).toHaveAttribute('data-points', String(k), { timeout: waitFor(15_000) });
      await expect(game).toHaveAttribute('data-ask-card', /^(heavier|lighter)$/);
      await quiet(page);
      const ask = (await attr(page, 'ask-card'))!;
      const hand = (await things(page, 'ask-hand'))[0]!;
      const at = await target(page);
      const pans = await things(page, 'pan-');
      const answer = pans.reduce((a, b) => (Math.abs(a.x - at.x) < Math.abs(b.x - at.x) ? a : b));
      const other = pans.find((p) => p !== answer)!;
      seen.push({ ask, hand: hand.x < middle ? 'left' : 'right', answer: answer.x < other.x ? 'left' : 'right' });
      if (ask === 'lighter' && !heard) {
        const from = (await spoken(page)).length;
        await tapDesign(page, other.x, other.y);
        await expect(game).toHaveAttribute('data-hint', 'say', { timeout: waitFor(10_000) });
        await expect.poll(async () => (await spoken(page)).length, { timeout: waitFor(10_000) }).toBeGreaterThan(from);
        heard = (await spoken(page)).slice(from);
      }
      await tapDesign(page, at.x, at.y);
    }
    // The little balance is tipped one way in every round: the hand is over the low pan (left) for
    // heavier and the high pan (right) for lighter, wherever the answer is on the big balance.
    for (const round of seen) expect(round.hand, JSON.stringify(seen)).toBe(round.ask === 'heavier' ? 'left' : 'right');
    expect(new Set(seen.map((r) => r.ask)), 'a first level asks both ways').toEqual(new Set(['heavier', 'lighter']));
    expect(heard).toContain(said('cove.balance.again.lighter'));
    expect(heard).not.toContain(said('cove.balance.again'));
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    expect(thrown.get(page)).toEqual([]);
  });
});
