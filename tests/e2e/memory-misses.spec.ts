import { mkdirSync, readFileSync } from 'node:fs';
import { helpAnyway, helpThreshold } from '../../src/core/activities/pairs';
import { endSpeech, expectScene, recordSpeech, spoken, tapDesign, DESIGN } from './helpers';
import { expect, test, waitFor, type Page } from './test';

/*
 * A miss in a memory game is looking, not a wrong answer (backlog t-118; founder, 2026-12-26, after
 * watching a child play the 12 cards: "They shouldn't just start getting random matches across the
 * entire board for having missed three ... not really help them unless they've failed 20 plus times
 * ... there's some interactivity and timing that needs to be tested so that it's just cleaner").
 *
 * Made-up children play the three games that turn cards two at a time (memory match, word memory,
 * sound memory) with real touches, and with listening ON as on a tablet:
 *
 *   - the opening is held as in every game: the first hearing to its end; in a later sitting the
 *     first tap cuts the explanation short and turns no card, and the next tap turns one. Nothing
 *     else holds a tap but the look-help;
 *   - a fast tapper: no tap on a face-down card is lost, the board is never in a state that cannot
 *     be, and the round can still be finished;
 *   - a third card during the look, a double tap, two fingers at once, a tap during the flip back;
 *   - a careful child finishes every board size, and every pair is written "first";
 *   - a child who misses 30 times on 12 cards: the look-help comes at 21 and not before, and the
 *     glow only when the count has reached 21 again;
 *   - a child stuck on four of the twelve cards: the look-help comes at 32, and shows every card;
 *   - a fast tapper in sight word memory: every word that starts is heard to its end.
 *
 * The game marks its board on #game (src/scenes/activities/pairLooks.ts). MEMORY_SHOTS=<folder>
 * saves pictures of the look, the look-help and the glow there.
 */
test.use({ pinListen: null });

const SHOTS = process.env.MEMORY_SHOTS;
const LINES = JSON.parse(readFileSync('content/lines/calm.json', 'utf8')) as { lines: Record<string, { text: string }> };
const NOT_A_MATCH = LINES.lines['memory.again']!.text;

type Hooks = {
  __klaGame: {
    registry: { get(k: string): { sound: { setMuted(m: boolean): void; unlock(): void }; progress: { childId: string; updateChild(id: string, s: { calm: boolean }): void; setLevel(w: string, a: string, k: string, l: number): void } } };
    scene: { getScene(k: string): { children: { list: { name: string; x: number; y: number }[] } } };
  };
  __klaGames(): { worldId: string; activityId: string; kind: string }[];
  __klaOpenGame(w: string, a: string): boolean;
  __held: SpeechSynthesisUtterance[];
};
type Spot = { x: number; y: number };

/** What the game says of its board. */
interface Board {
  cards: number;
  open: number[];
  matched: number;
  /** Every card face up by the rules: matched, open, or shown by the look-help. */
  up: number[];
  /** Every card whose face is drawn now. */
  drawn: number[];
  turning: number;
  misses: number;
  forgot: number;
  helpAt: number;
  helpAnywayAt: number;
  help: string;
  looks: number;
  glows: number;
  presses: number;
  lost: number;
  heldTaps: number;
  openingCut: number;
  wordsWaited: number;
  listen: string;
  target: string;
  allDone: string;
  hint: string;
  slowDown: number;
}

async function board(page: Page): Promise<Board> {
  return page.evaluate(() => {
    const d = document.getElementById('game')!.dataset;
    const list = (v: string | undefined): number[] => (v ? v.split(',').map(Number) : []);
    const n = (v: string | undefined): number => Number(v ?? 0);
    return {
      cards: n(d.cards),
      open: list(d.open),
      matched: n(d.matched),
      up: list(d.up),
      drawn: list(d.drawn),
      turning: n(d.turning),
      misses: n(d.misses),
      forgot: n(d.forgot),
      helpAt: n(d.helpAt),
      helpAnywayAt: n(d.helpAnywayAt),
      help: d.help ?? '',
      looks: n(d.looks),
      glows: n(d.glows),
      presses: n(d.presses),
      lost: n(d.lost),
      heldTaps: n(d.heldTaps),
      openingCut: n(d.openingCut),
      wordsWaited: n(d.wordsWaited),
      listen: d.listen ?? '',
      target: d.target ?? '',
      allDone: d.allDone ?? '',
      hint: d.hint ?? '',
      slowDown: n(d.slowDown),
    };
  });
}

/** What cannot be, in words: more than two unmatched cards up outside the look-help, or a press that was lost. */
function impossible(b: Board): string | null {
  if (b.lost !== 0) return `${b.lost} presses on a face-down card turned nothing`;
  if (b.open.length > 2) return `${b.open.length} cards open`;
  if (b.matched % 2 !== 0 || b.matched > b.cards) return `${b.matched} cards matched`;
  const unmatchedUp = b.up.length - b.matched;
  if (b.help !== 'look' && unmatchedUp !== b.open.length) return `${unmatchedUp} unmatched cards face up, ${b.open.length} open`;
  return null;
}

async function start(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).__klaTapSweep = true;
  });
  await recordSpeech(page, { hold: true });
  await page.goto('./');
  await expectScene(page, 'hub');
  // What is said ends by itself after a moment, except while a test holds it (the first hearing).
  await page.evaluate(() => {
    const w = window as unknown as Hooks & { __holdSpeech: boolean };
    w.__holdSpeech = false;
    setInterval(() => {
      if (!w.__holdSpeech) w.__held.splice(0).forEach((u) => u.onend?.(new Event('end') as SpeechSynthesisEvent));
    }, 300);
  });
  return errors;
}

const holdSpeech = (page: Page, on: boolean): Promise<void> =>
  page.evaluate((v) => {
    (window as unknown as { __holdSpeech: boolean }).__holdSpeech = v;
  }, on);

/** Open a game by the sweeps' own hook (src/main.ts) at a level (counted from 0), sound on. Returns its key in the child's record. */
async function openGame(page: Page, kind: string, level: number): Promise<string> {
  await holdSpeech(page, true);
  const key = await page.evaluate(
    ([k, l]) => {
      const w = window as unknown as Hooks;
      const svc = w.__klaGame.registry.get('services');
      svc.sound.setMuted(false);
      svc.sound.unlock();
      const g = w.__klaGames().find((x) => x.kind === k);
      if (!g) return null;
      svc.progress.setLevel(g.worldId, g.activityId, g.kind, l as number);
      return w.__klaOpenGame(g.worldId, g.activityId) ? `${g.worldId}/${g.activityId}` : null;
    },
    [kind, level] as const,
  );
  expect(key, `the game "${kind}" opens`).not.toBeNull();
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-activity', `${kind}:play`, { timeout: waitFor(20_000) });
  await expect(game).toHaveAttribute('data-level', String(level + 1), { timeout: waitFor(20_000) });
  return key!;
}

/** Where each card is, in design px, by its number. */
async function spots(page: Page): Promise<Spot[]> {
  const named = await page.evaluate(() =>
    (window as unknown as Hooks).__klaGame.scene
      .getScene('activity')
      .children.list.filter((o) => typeof o.name === 'string' && o.name.startsWith('card-'))
      .map((o) => ({ name: o.name, x: o.x, y: o.y })),
  );
  const out: Spot[] = [];
  for (const c of named) out[Number(c.name.slice('card-'.length))] = { x: c.x, y: c.y };
  return out;
}

const tap = (page: Page, at: Spot): Promise<void> => tapDesign(page, at.x, at.y);

/** Two fingers down at the same moment, then both lift. */
async function twoFingers(page: Page, a: Spot, b: Spot): Promise<void> {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('canvas not found');
  const px = (p: Spot, id: number) => ({ x: box.x + (p.x / DESIGN.width) * box.width, y: box.y + (p.y / DESIGN.height) * box.height, id });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [px(a, 0), px(b, 1)] });
  await page.waitForTimeout(80);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

/**
 * The first time a child opens the game its opening is heard to the end: a tap on a card waits (it
 * gets the listening cue and turns nothing). Then the voice ends and taps are open.
 */
async function hearOpening(page: Page, kind: string, card: Spot): Promise<void> {
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-first-hearing', 'yes');
  await expect(game).toHaveAttribute('data-listen', 'hold');
  const before = await board(page);
  await tap(page, card);
  await expect(game).toHaveAttribute('data-held-taps', String(before.heldTaps + 1));
  expect((await board(page)).presses).toBe(before.presses);
  await expect(async () => {
    await endSpeech(page);
    expect(await game.getAttribute('data-listen')).toBe('open');
  }).toPass({ timeout: waitFor(40_000), intervals: [250] });
  await expect(game).toHaveAttribute('data-heard', kind);
  await holdSpeech(page, false);
}

/**
 * A later sitting (she has heard this opening): the opening is held as in every game, the first tap
 * on a card cuts the explanation short and turns no card, and the next tap turns one.
 */
async function cutOpening(page: Page, card: Spot, what: string): Promise<void> {
  const game = page.locator('#game');
  await expect(game, what).toHaveAttribute('data-first-hearing', 'no');
  await expect(game, what).toHaveAttribute('data-listen', 'hold');
  await expect(game, what).toHaveAttribute('data-hold-kind', 'opening');
  const before = await board(page);
  await tap(page, card);
  await expect(game, what).toHaveAttribute('data-opening-cut', String(before.openingCut + 1));
  let b = await board(page);
  expect(b, `${what}: the tap that cut the opening turned no card`).toMatchObject({ presses: before.presses, open: [], up: [], lost: 0 });
  // The explanation is over (where the view speaks for itself, once its line has gone quiet).
  await holdSpeech(page, false);
  await expect(game, what).toHaveAttribute('data-listen', 'open', { timeout: waitFor(15_000) });
  // The next tap turns a card, though the short question may still be being said.
  await tap(page, card);
  await expect(game, what).toHaveAttribute('data-presses', String(before.presses + 1));
  b = await board(page);
  expect(b.open, what).toHaveLength(1);
  expect(b, what).toMatchObject({ lost: 0, heldTaps: before.heldTaps });
}

/** A later sitting, for a test about something else: let the opening be said out, then taps are open. */
async function openingOver(page: Page): Promise<void> {
  await holdSpeech(page, false);
  await expect(page.locator('#game')).toHaveAttribute('data-listen', 'open', { timeout: waitFor(20_000) });
}

/** Wait until no card is in the middle of a flip and no look is showing; then what is drawn is what the rules say. */
async function settled(page: Page, flips = true): Promise<Board> {
  let b = await board(page);
  await expect(async () => {
    b = await board(page);
    expect(b.turning).toBe(0);
    expect(b.open.length).toBeLessThan(2);
    expect(b.help === 'look').toBe(false);
  }).toPass({ timeout: waitFor(15_000), intervals: [100] });
  if (flips) expect(b.drawn, 'the cards drawn face up are the cards face up by the rules').toEqual(b.up);
  expect(impossible(b)).toBeNull();
  return b;
}

/** A careful child: turn the card the game points at, and then its partner, until every pair is found. */
async function finish(page: Page): Promise<void> {
  for (let n = 0; n < 400; n++) {
    const b = await board(page);
    expect(impossible(b)).toBeNull();
    if (b.matched === b.cards) return;
    // Two that did not match are showing, or the look-help: they flip back by themselves.
    if (!b.target || b.help === 'look') {
      await page.waitForTimeout(150);
      continue;
    }
    const [x, y] = b.target.split(',').map(Number);
    await tapDesign(page, x!, y!);
    await expect.poll(async () => (await board(page)).presses, { timeout: waitFor(10_000), intervals: [50] }).toBeGreaterThan(b.presses);
  }
  throw new Error('the board was not finished in 400 turns');
}

const rounds = (page: Page, key: string): Promise<string[]> =>
  page.evaluate((k) => ((JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children?.[0]?.skills?.[k]?.rounds as string[] | undefined) ?? []), key);

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** A small seeded random generator, so a run can be played again. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The card the game points at (the open card's partner), by its number. */
function cardAtTarget(b: Board, at: Spot[]): number {
  const [x, y] = b.target.split(',').map(Number);
  return at.findIndex((p) => Math.abs(p.x - x!) <= 1 && Math.abs(p.y - y!) <= 1);
}

/**
 * A child who turns two cards that do not match, taking cards she has not turned yet first, so that
 * she has turned every card as soon as can be. She does not wait for the two to flip back: her
 * next card flips them. Each call is one miss and returns the board after it. (For a board with no
 * pair found yet.)
 */
function misser(page: Page, at: Spot[]): () => Promise<Board> {
  const game = page.locator('#game');
  const turned = new Set<number>();
  let from = 0;
  /** The cards she may turn now, in her order: the ones not turned yet, then round the board from where she is. */
  const order = (not: number[]): number[] => {
    const round = at.map((_, k) => (from + k) % at.length).filter((i) => !not.includes(i));
    return [...round.filter((i) => !turned.has(i)), ...round.filter((i) => turned.has(i))];
  };
  return async () => {
    let b = await board(page);
    // A card that is face down by the rules: not one of the two still showing from the miss before.
    const a = order(b.up)[0]!;
    await tap(page, at[a]!);
    await expect(game).toHaveAttribute('data-open', String(a), { timeout: waitFor(5_000) });
    b = await board(page);
    const c = order([a, cardAtTarget(b, at)])[0]!;
    await tap(page, at[c]!);
    await expect(game).toHaveAttribute('data-open', `${a},${c}`, { timeout: waitFor(5_000) });
    turned.add(a).add(c);
    from = (c + 1) % at.length;
    return board(page);
  };
}

test.describe('a miss in a memory game is looking, not a wrong answer', () => {
  test.setTimeout(waitFor(420_000));

  test('a fast tapper on the 12 cards: no tap on a face-down card is lost, the board is never impossible, and the round can be finished', async ({ page }) => {
    const errors = await start(page);
    await openGame(page, 'memory', 1);
    const at = await spots(page);
    expect(at).toHaveLength(12);
    await hearOpening(page, 'memory', at[0]!);

    const rng = seeded(20261226);
    const before = await board(page);
    let sent = 0;
    let last = 0;
    let most = 0;
    let done = false;
    // 20 seconds of it, and on a slow machine (where a tap takes longer to send) at least 45 taps.
    const until = Date.now() + 20_000;
    const latest = Date.now() + waitFor(120_000);
    while ((Date.now() < until || sent < 45) && Date.now() < latest && !done) {
      // Any card, and now and then the same one again (a double tap).
      const i = rng() < 0.15 ? last : Math.floor(rng() * at.length);
      last = i;
      await tap(page, at[i]!);
      sent++;
      const b = await board(page);
      expect(impossible(b), `after tap ${sent}`).toBeNull();
      most = Math.max(most, b.up.length - b.matched);
      done = b.matched === b.cards;
      await page.waitForTimeout(100 + Math.floor(rng() * 50));
    }
    // Every tap reached a card, or (during the look-help) got the listening cue: none went nowhere.
    await expect
      .poll(async () => {
        const b = await board(page);
        return b.presses - before.presses + (b.heldTaps - before.heldTaps);
      }, { timeout: waitFor(10_000) })
      .toBe(sent);
    expect(sent).toBeGreaterThan(40);
    const after = await board(page);
    expect(after.lost).toBe(0);
    // Nothing was judged: no hint, no "Slow down. Listen first.", and no hint line.
    expect(after.hint).toBe('none');
    expect(after.slowDown).toBe(0);
    if (after.looks === 0) expect(most).toBeLessThanOrEqual(2);
    expect((await spoken(page)).filter((s) => /slow down/i.test(s))).toEqual([]);
    expect((await spoken(page)).filter((s) => s === NOT_A_MATCH).length).toBe(after.looks);

    // Whatever she tapped, the round can be finished.
    if (!done) {
      await settled(page);
      await finish(page);
    }
    await expect(page.locator('#game')).toHaveAttribute('data-all-done', 'memory', { timeout: waitFor(10_000) });
    expect((await board(page)).lost).toBe(0);
    expect(errors).toEqual([]);
  });

  test('a double tap, a third card during the look, two fingers at once, a tap during the flip back, a tap on a matched card', async ({ page }) => {
    const errors = await start(page);
    await openGame(page, 'memory', 1);
    const at = await spots(page);
    await hearOpening(page, 'memory', at[0]!);
    const game = page.locator('#game');

    // A double tap: the card turns once, and the second tap does nothing.
    await tap(page, at[0]!);
    await tap(page, at[0]!);
    await expect(game).toHaveAttribute('data-presses', '2');
    let b = await board(page);
    expect(b.open).toEqual([0]);
    expect(b.lost).toBe(0);

    // A second card that does not match: both stay up for the look.
    const partner = cardAtTarget(b, at);
    expect(partner).toBeGreaterThan(0);
    const second = [1, 2, 3].find((i) => i !== partner)!;
    await tap(page, at[second]!);
    await expect(game).toHaveAttribute('data-open', `0,${second}`);
    b = await board(page);
    expect(b.misses).toBe(1);
    expect(b.hint).toBe('none');
    expect(b.listen).toBe('open');
    await expect(game).toHaveAttribute('data-turning', '0', { timeout: waitFor(5_000) });
    await shot(page, '12-cards-mid-look');

    // A third card during the look: the two flip back at once and it is the first card of a new turn.
    const third = [4, 5, 6].find((i) => i !== partner)!;
    await tap(page, at[third]!);
    await expect(game).toHaveAttribute('data-open', String(third), { timeout: 1_000 });
    b = await settled(page);
    expect(b.up).toEqual([third]);
    expect(b.misses).toBe(1);

    // Its partner: a pair. Then a tap on a matched card does nothing.
    const pair = cardAtTarget(b, at);
    await tap(page, at[pair]!);
    await expect(game).toHaveAttribute('data-matched', '2');
    b = await settled(page);
    expect(b.misses).toBe(0);
    const pressesBefore = b.presses;
    await tap(page, at[pair]!);
    await expect(game).toHaveAttribute('data-presses', String(pressesBefore + 1));
    b = await board(page);
    expect(b.open).toEqual([]);
    expect(b.matched).toBe(2);
    expect(b.lost).toBe(0);

    // Two fingers down at once on two face-down cards are a turn: a miss (both showing) or a pair.
    const down = at.map((_, i) => i).filter((i) => !b.up.includes(i));
    const [d, e] = [down[0]!, down[1]!];
    await twoFingers(page, at[d]!, at[e]!);
    await expect(game).toHaveAttribute('data-presses', String(pressesBefore + 3));
    b = await board(page);
    expect(b.lost).toBe(0);
    expect(impossible(b)).toBeNull();
    const wasPair = b.matched === 4;
    if (!wasPair) expect(b.open).toEqual([d, e]);

    // A tap during the flip back: the card is face down by the rules, whatever is drawn, so it turns.
    if (wasPair) {
      // Make a miss to have a flip back to tap into.
      const rest = at.map((_, i) => i).filter((i) => !b.up.includes(i));
      await tap(page, at[rest[0]!]!);
      const p = cardAtTarget(await board(page), at);
      await tap(page, at[rest.slice(1).find((i) => i !== p)!]!);
    }
    await expect.poll(async () => (await board(page)).open.length, { timeout: waitFor(5_000), intervals: [25] }).toBe(2);
    const showing = (await board(page)).open;
    // The look ends by itself after 1.2 s: the moment the two are face down by the rules, tap one.
    await page.waitForFunction(() => document.getElementById('game')!.dataset.open === '', undefined, { timeout: waitFor(10_000), polling: 'raf' });
    await tap(page, at[showing[0]!]!);
    await expect(game).toHaveAttribute('data-open', String(showing[0]), { timeout: 1_000 });
    b = await settled(page);
    expect(b.up.filter((i) => i === showing[0])).toHaveLength(1);
    expect(b.lost).toBe(0);

    await finish(page);
    await expect(game).toHaveAttribute('data-all-done', 'memory', { timeout: waitFor(10_000) });
    expect(errors).toEqual([]);
  });

  test('a careful child finishes every board size of the three games; every pair is written "first"; a later sitting\'s first tap cuts the opening and turns no card', async ({ page }) => {
    const errors = await start(page);
    const game = page.locator('#game');
    const boards: [kind: string, level: number, cards: number][] = [
      ['memory', 0, 6],
      ['memory', 1, 12],
      ['memory', 2, 16],
      ['sight-memory', 0, 8],
      ['sight-memory', 1, 12],
      ['sound-match', 2, 6],
    ];
    const heard = new Set<string>();
    for (const [kind, level, cards] of boards) {
      const key = await openGame(page, kind, level);
      const what = `${kind}, ${cards} cards`;
      await expect(game, what).toHaveAttribute('data-cards', String(cards));
      const at = await spots(page);
      expect(at, what).toHaveLength(cards);
      expect((await board(page)).helpAt, what).toBe(helpThreshold(cards));
      if (!heard.has(kind)) {
        await hearOpening(page, kind, at[0]!);
        heard.add(kind);
      } else {
        // She has heard this opening: her first tap cuts it short and is not a turn; her next one turns a card.
        await cutOpening(page, at[0]!, what);
      }
      await finish(page);
      expect(await board(page), what).toMatchObject({ matched: cards, lost: 0, looks: 0, glows: 0 });
      await expect(game, what).toHaveAttribute('data-all-done', kind, { timeout: waitFor(15_000) });
      // Every pair is a round, right first time (the record keeps the last few rounds only).
      const saved = await rounds(page, key);
      const mine = saved.slice(-Math.min(cards / 2, saved.length));
      expect(mine.length, what).toBeGreaterThan(0);
      expect(mine.every((r) => r === 'first'), `${what}: ${mine.join(' ')}`).toBe(true);
      await expect(game, what).toHaveAttribute('data-activity', 'none', { timeout: waitFor(40_000) });
    }
    expect(errors).toEqual([]);
  });

  test('a child who misses 30 times on the 12 cards: the look-help comes at the 21st miss and not before; the glow only at 21 again', async ({ page }) => {
    const errors = await start(page);
    const key = await openGame(page, 'memory', 1);
    const at = await spots(page);
    await hearOpening(page, 'memory', at[0]!);
    const game = page.locator('#game');
    expect((await board(page)).helpAt).toBe(21);

    const miss = misser(page, at);

    for (let k = 1; k <= 20; k++) {
      const b = await miss();
      expect(b, `miss ${k}`).toMatchObject({ misses: k, looks: 0, glows: 0, help: 'none', hint: 'none', slowDown: 0, listen: 'open', lost: 0, matched: 0 });
      expect(impossible(b), `miss ${k}`).toBeNull();
    }
    expect((await spoken(page)).filter((s) => s === NOT_A_MATCH)).toEqual([]);

    // The 21st: every card she has turned shows, taps wait, and a tap gets the listening cue.
    let b = await miss();
    expect(b).toMatchObject({ looks: 1, misses: 0, glows: 0, lost: 0 });
    await expect(game).toHaveAttribute('data-help', 'look');
    await expect(game).toHaveAttribute('data-listen', 'hold');
    b = await board(page);
    expect(b.up).toHaveLength(12);
    const held = b.heldTaps;
    const presses = b.presses;
    await tap(page, at[5]!);
    await expect(game).toHaveAttribute('data-held-taps', String(held + 1));
    expect((await board(page)).presses).toBe(presses);
    await expect(game).toHaveAttribute('data-turning', '0', { timeout: waitFor(5_000) });
    await shot(page, '12-cards-look-help');
    // After 2.5 s they all flip back and taps are open again.
    await expect(game).toHaveAttribute('data-help', 'none', { timeout: waitFor(15_000) });
    await expect(game).toHaveAttribute('data-listen', 'open', { timeout: waitFor(15_000) });
    b = await settled(page);
    expect(b.up).toEqual([]);
    // The one line that fits it is said with the look-help, once: not a hint at every miss.
    expect((await spoken(page)).filter((s) => s === NOT_A_MATCH)).toHaveLength(1);

    // Misses 22 to 30: the count started again, and nothing more comes.
    for (let k = 22; k <= 30; k++) {
      b = await miss();
      expect(b, `miss ${k}`).toMatchObject({ misses: k - 21, looks: 1, glows: 0, help: 'none', hint: 'none', slowDown: 0, lost: 0, matched: 0 });
    }
    // Nothing was written to her record: a miss is not a round.
    expect(await rounds(page, key)).toEqual([]);

    // Misses 31 to 41: still nothing. The 42nd reaches 21 again with no pair in between.
    for (let k = 31; k <= 41; k++) expect((await miss()).help, `miss ${k}`).toBe('none');
    b = await miss();
    expect(b).toMatchObject({ help: 'glow', looks: 1, glows: 0, lost: 0 });
    // No second look: the partner of the next first card glows.
    b = await settled(page);
    expect(b.up).toEqual([]);
    await tap(page, at[0]!);
    await expect(game).toHaveAttribute('data-glows', '1');
    await expect(game).toHaveAttribute('data-open', '0');
    await expect(game).toHaveAttribute('data-turning', '0', { timeout: waitFor(5_000) });
    await shot(page, '12-cards-glow');
    b = await board(page);
    await tap(page, at[cardAtTarget(b, at)]!);
    await expect(game).toHaveAttribute('data-matched', '2');
    // A match resets everything; the pair found with the answer shown is written "glow".
    await expect(game).toHaveAttribute('data-help', 'none');
    expect(await rounds(page, key)).toEqual(['glow']);
    b = await settled(page);
    expect(b).toMatchObject({ misses: 0, helpAt: helpThreshold(10), lost: 0 });
    expect((await spoken(page)).filter((s) => /slow down/i.test(s))).toEqual([]);

    await finish(page);
    await expect(game).toHaveAttribute('data-all-done', 'memory', { timeout: waitFor(10_000) });
    expect(await rounds(page, key)).toEqual(['glow', 'first', 'first', 'first', 'first', 'first']);
    expect(errors).toEqual([]);
  });

  test('a child stuck on four of the twelve cards: no help at 21, the look-help at the 32nd miss, and it shows every card', async ({ page }) => {
    const errors = await start(page);
    const key = await openGame(page, 'memory', 1);
    const at = await spots(page);
    await hearOpening(page, 'memory', at[0]!);
    const game = page.locator('#game');
    expect(await board(page)).toMatchObject({ helpAt: 21, helpAnywayAt: helpAnyway(12) });
    expect(helpAnyway(12)).toBe(32);

    /** Turn card a, then card c (which is not its partner): one miss. Returns the board, and a's partner. */
    const miss = async (a: number, c: (partner: number) => number): Promise<{ b: Board; partner: number; second: number }> => {
      await tap(page, at[a]!);
      await expect(game).toHaveAttribute('data-open', String(a), { timeout: waitFor(5_000) });
      const partner = cardAtTarget(await board(page), at);
      const second = c(partner);
      await tap(page, at[second]!);
      await expect(game).toHaveAttribute('data-open', `${a},${second}`, { timeout: waitFor(5_000) });
      return { b: await board(page), partner, second };
    };
    const lowest = (not: number[]): number => at.findIndex((_, i) => !not.includes(i));

    // Her four cards are two couples that do not match: 0 and c1, c2 and c3. She turns one couple,
    // then the other (her next card flips the two showing back), and never any other card.
    const one = await miss(0, (p) => lowest([0, p]));
    const c1 = one.second;
    const c2 = lowest([0, c1]);
    const two = await miss(c2, (p) => lowest([0, c1, c2, p]));
    const c3 = two.second;
    expect(two.b).toMatchObject({ misses: 2, looks: 0, lost: 0, matched: 0 });

    // The same four, over and over: misses 3 to 31. At 21 nothing comes: she has not turned every card.
    for (let k = 3; k <= 31; k++) {
      const { b } = k % 2 === 0 ? await miss(c2, () => c3) : await miss(0, () => c1);
      expect(b, `miss ${k}`).toMatchObject({ misses: k, looks: 0, glows: 0, help: 'none', hint: 'none', slowDown: 0, listen: 'open', lost: 0, matched: 0 });
      expect(impossible(b), `miss ${k}`).toBeNull();
    }

    // The 32nd: the look-help comes anyway, and shows every card, turned before or not.
    const { b: at32 } = await miss(c2, () => c3);
    expect(at32).toMatchObject({ looks: 1, misses: 0, glows: 0, lost: 0 });
    await expect(game).toHaveAttribute('data-help', 'look');
    await expect(game).toHaveAttribute('data-listen', 'hold');
    expect((await board(page)).up).toHaveLength(12);
    await expect(game).toHaveAttribute('data-turning', '0', { timeout: waitFor(5_000) });
    expect((await board(page)).drawn).toHaveLength(12);
    await shot(page, '12-cards-look-help-stuck-on-four');
    await expect(game).toHaveAttribute('data-help', 'none', { timeout: waitFor(15_000) });
    await expect(game).toHaveAttribute('data-listen', 'open', { timeout: waitFor(15_000) });
    expect((await settled(page)).up).toEqual([]);
    expect(await rounds(page, key)).toEqual([]);

    // She finishes. The pair after the look-help is "hint"; the rest she finds with no miss: "first".
    await finish(page);
    await expect(game).toHaveAttribute('data-all-done', 'memory', { timeout: waitFor(10_000) });
    expect(await rounds(page, key)).toEqual(['hint', 'first', 'first', 'first', 'first', 'first']);
    expect(errors).toEqual([]);
  });

  test('a fast tapper in sight word memory hears whole words: a word waits for the word before it, and none is cut', async ({ page }) => {
    const errors = await start(page);
    // A voice whose every line lasts 700 ms, and which writes down a line that was cut before its end.
    await page.addInitScript(() => {
      const w = window as unknown as { __said: Said[]; __lineMs: number };
      type Said = { text: string; at: number; ended?: number; cut?: number };
      w.__said = [];
      w.__lineMs = 700;
      let live: { said: Said; timer: number } | null = null;
      const stop = (): void => {
        if (!live) return;
        clearTimeout(live.timer);
        live.said.cut = performance.now();
        live = null;
      };
      const synth = {
        speak(u: SpeechSynthesisUtterance) {
          stop();
          const said: Said = { text: u.text, at: performance.now() };
          w.__said.push(said);
          const timer = window.setTimeout(() => {
            said.ended = performance.now();
            live = null;
            u.onend?.(new Event('end') as SpeechSynthesisEvent);
          }, w.__lineMs);
          live = { said, timer };
        },
        cancel: stop,
      };
      Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    });
    await page.reload();
    await expectScene(page, 'hub');
    type Said = { text: string; at: number; ended?: number; cut?: number };
    const said = (): Promise<Said[]> => page.evaluate(() => (window as unknown as { __said: Said[] }).__said);

    // Level 1: 8 cards, and each card says its word as it turns.
    await openGame(page, 'sight-memory', 0);
    const game = page.locator('#game');
    const at = await spots(page);
    expect(at).toHaveLength(8);
    // The first hearing: the opening is heard to its end.
    await expect(game).toHaveAttribute('data-heard', 'sight-memory', { timeout: waitFor(30_000) });
    await expect(game).toHaveAttribute('data-listen', 'open');
    const opening = (await said()).length;

    const rng = seeded(1226);
    let sent = 0;
    let last = 0;
    let done = false;
    // 15 seconds of it, and on a slow machine at least 30 taps.
    const until = Date.now() + 15_000;
    const latest = Date.now() + waitFor(90_000);
    while ((Date.now() < until || sent < 30) && Date.now() < latest && !done) {
      const i = rng() < 0.15 ? last : Math.floor(rng() * at.length);
      last = i;
      await tap(page, at[i]!);
      sent++;
      const b = await board(page);
      expect(impossible(b), `after tap ${sent}`).toBeNull();
      done = b.matched === b.cards;
      await page.waitForTimeout(100 + Math.floor(rng() * 50));
    }
    expect(sent).toBeGreaterThan(20);
    if (!done) {
      await settled(page);
      await finish(page);
    }
    await expect(game).toHaveAttribute('data-all-done', 'sight-memory', { timeout: waitFor(15_000) });
    const b = await board(page);
    expect(b.lost).toBe(0);
    // Words did have to wait for the word before them: she taps faster than a word is long.
    expect(b.wordsWaited).toBeGreaterThan(3);

    // Everything said from the first card on, up to the game's last line ("You found every pair!"):
    // each line that started was heard to its end.
    const DONE = /^You found every pair/;
    const played = async (): Promise<Said[]> => {
      const all = (await said()).slice(opening);
      const end = all.findIndex((s) => DONE.test(s.text));
      return end < 0 ? all : all.slice(0, end);
    };
    await expect.poll(async () => (await said()).some((s) => DONE.test(s.text)), { timeout: waitFor(15_000) }).toBe(true);
    const lines = await played();
    expect(lines.length).toBeGreaterThan(5);
    const cuts = lines.flatMap((s, k) => (s.cut === undefined ? [] : [`"${s.text}" cut after ${Math.round(s.cut - s.at)} ms by "${lines[k + 1]?.text ?? 'a stop'}"`]));
    expect(cuts, 'lines cut before their end').toEqual([]);
    // And a whole word is its full length.
    for (const s of lines) expect(s.ended! - s.at, s.text).toBeGreaterThanOrEqual(650);
    // The words of this board were among them ("Said.", "The."): one word and a full stop.
    expect(lines.filter((s) => /^[A-Z][a-z]*\.$/.test(s.text)).length).toBeGreaterThan(5);
    expect(errors).toEqual([]);
  });

  test('in Calm Mode and with reduced motion the look-help is a fade, and it ends with every card face down', async ({ page }) => {
    const errors = await start(page);
    const game = page.locator('#game');
    for (const way of ['reduced motion', 'Calm Mode'] as const) {
      if (way === 'reduced motion') await page.emulateMedia({ reducedMotion: 'reduce' });
      else {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.evaluate(() => {
          const { progress } = (window as unknown as Hooks).__klaGame.registry.get('services');
          progress.updateChild(progress.childId, { calm: true });
        });
      }
      await openGame(page, 'memory', 0);
      const at = await spots(page);
      expect(at, way).toHaveLength(6);
      if (way === 'reduced motion') await hearOpening(page, 'memory', at[0]!);
      else await openingOver(page);
      // The look-help fades; an ordinary turn flips, or in Calm Mode changes at once, as before.
      await expect(game, way).toHaveAttribute('data-look-how', 'fade');
      await expect(game, way).toHaveAttribute('data-turn-how', way === 'Calm Mode' ? 'now' : 'flip');
      // Six cards: the look-help at the 11th miss.
      const miss = misser(page, at);
      for (let k = 1; k <= 10; k++) expect(await miss(), `${way}, miss ${k}`).toMatchObject({ misses: k, looks: 0, lost: 0 });
      expect(await miss(), way).toMatchObject({ looks: 1, misses: 0, lost: 0 });
      await expect(game, way).toHaveAttribute('data-help', 'look');
      expect((await board(page)).up, way).toHaveLength(6);
      await expect(game, way).toHaveAttribute('data-turning', '0', { timeout: waitFor(5_000) });
      expect((await board(page)).drawn, way).toHaveLength(6);
      await shot(page, `6-cards-look-help-${way === 'Calm Mode' ? 'calm' : 'reduced-motion'}`);
      await expect(game, way).toHaveAttribute('data-help', 'none', { timeout: waitFor(15_000) });
      expect((await settled(page)).up, way).toEqual([]);
      await finish(page);
      await expect(game, way).toHaveAttribute('data-all-done', 'memory', { timeout: waitFor(10_000) });
      await expect(game, way).toHaveAttribute('data-activity', 'none', { timeout: waitFor(40_000) });
    }
    expect(errors).toEqual([]);
  });
});
