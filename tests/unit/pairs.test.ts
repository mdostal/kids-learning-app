import { describe, expect, it } from 'vitest';
import { MemoryMatch } from '../../src/core/activities/calm/memory';
import { SoundMatch } from '../../src/core/activities/calm/soundMatch';
import { SightMemory } from '../../src/core/activities/letters/sight-memory';
import { forgotAllowed, HELP_LOOK_MS, helpAnyway, helpThreshold, LOOK_MS, PairBoard, SCORING, type Press } from '../../src/core/activities/pairs';
import { IGNORED, seededRng, shuffle, type Outcome } from '../../src/core/activities/rules';
import { LearningSessionStore } from '../../src/core/learningSession';
import { newChild } from '../../src/core/progress';
import { SittingBook } from '../../src/core/sitting';
import { adapt, type RoundResult } from '../../src/core/skills';
import { BOARDS, measureMemory, playMemory } from '../../tools/guess/memory';
import { runRules } from '../../tools/guess/rules';
import { pairPicks } from '../../tools/guess/types';

/*
 * Finding pairs (backlog t-118; founder, 2026-12-26, after watching a child play the 12 cards):
 * "there's a good chance you go three times without hitting the same ones. They shouldn't just start
 * getting random matches across the entire board for having missed three ... not really help them
 * unless they've failed 20 plus times, because realistically, they would need to at least have been
 * able to do each one once".
 *
 * The rules of the three games that turn cards two at a time (memory match, word memory, sound
 * memory) are one board: src/core/activities/pairs.ts.
 */

/** A board whose card i pairs with card i + n/2: cards next to each other never match (for n of 4 or more). */
const plain = (n: number): PairBoard => new PairBoard(n, (i) => (i + n / 2) % n);

/** A board laid out by a seed, as the games lay theirs. */
function seeded(n: number, seed: number): PairBoard {
  const faces = shuffle(seededRng(seed), Array.from({ length: n }, (_, i) => i >> 1));
  return new PairBoard(n, (i) => faces.findIndex((f, j) => j !== i && f === faces[i]));
}

/** Turn two cards that do not match, and let the look end. Returns what the second press did. */
function miss(b: PairBoard, a: number, c: number): Press {
  expect(b.press(a).kind).toBe('first');
  const second = b.press(c);
  expect(second.kind).toBe('miss');
  b.endLook();
  return second;
}

/** The k-th miss of a child who goes round the whole plain board: every card is turned once in each n/2 misses. */
function round(b: PairBoard, k: number): Press {
  const a = (2 * k) % b.size;
  return miss(b, a, a + 1);
}

describe('when help comes: late, and by the size of the board', () => {
  it('the threshold is max(6, round(1.75 x the cards still face down)): 21 for 12 cards, 28 for 16, 11 for 6, 35 for 20', () => {
    expect(helpThreshold(12)).toBe(21);
    expect(helpThreshold(16)).toBe(28);
    expect(helpThreshold(6)).toBe(11);
    expect(helpThreshold(20)).toBe(35);
    // Word memory's first level has 8 cards.
    expect(helpThreshold(8)).toBe(14);
    // A pair found on the 12: ten cards are left, and the bar comes down with them.
    expect(helpThreshold(10)).toBe(18);
    // Never fewer than six, however few cards are left.
    expect(helpThreshold(4)).toBe(7);
    expect(helpThreshold(2)).toBe(6);
    expect(helpThreshold(0)).toBe(6);
    // Nothing in it knows a biggest board.
    for (let n = 2; n <= 60; n += 2) expect(helpThreshold(n + 2)).toBeGreaterThanOrEqual(helpThreshold(n));
    expect(helpThreshold(40)).toBe(70);
  });

  it('the look times: two cards that do not match show for 1.2 s, the help shows for 2.5 s', () => {
    expect(LOOK_MS).toBe(1200);
    expect(HELP_LOOK_MS).toBe(2500);
  });

  it('the board says the threshold for the cards left on it', () => {
    const b = plain(12);
    expect(b.left).toBe(12);
    expect(b.helpAt).toBe(21);
    b.press(0);
    expect(b.press(6).kind).toBe('match');
    expect(b.left).toBe(10);
    expect(b.helpAt).toBe(18);
  });

  it('no help at the threshold before every card still face down was turned once', () => {
    const b = plain(12);
    // 25 misses on cards 0 to 9: cards 10 and 11 were never turned.
    for (let k = 0; k < 25; k++) expect(miss(b, (2 * k) % 10, ((2 * k) % 10) + 1).help, `miss ${k + 1}`).toBeNull();
    expect(b.misses).toBe(25);
    expect(b.helpShowing).toBe(false);
    // Card 10 is turned: one card is still unseen.
    expect(miss(b, 10, 0).help).toBeNull();
    // Card 11 is turned: now she has seen each one once, and the help comes with this miss.
    b.press(11);
    expect(b.press(1)).toMatchObject({ kind: 'miss', help: 'look' });
  });

  it('first help, a look: at the 21st miss on 12 cards, not before; every card she turned shows; taps wait; the count starts again', () => {
    const b = plain(12);
    for (let k = 0; k < 20; k++) expect(round(b, k).help, `miss ${k + 1}`).toBeNull();
    expect(b.misses).toBe(20);
    b.press(4);
    const press = b.press(5);
    expect(press).toMatchObject({ kind: 'miss', help: 'look' });
    expect(b.helpShowing).toBe(true);
    expect(b.open).toEqual([4, 5]);
    expect([...b.looking].sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 6, 7, 8, 9, 10, 11]);
    for (let i = 0; i < 12; i++) expect(b.faceUp(i)).toBe(true);
    // Taps wait while it shows: no press does anything.
    for (let i = 0; i < 12; i++) expect(b.press(i).kind).toBe('none');
    expect(b.open).toEqual([4, 5]);
    b.endLook();
    expect(b.helpShowing).toBe(false);
    for (let i = 0; i < 12; i++) expect(b.faceUp(i)).toBe(false);
    expect(b.misses).toBe(0);
    expect(b.matched.size).toBe(0);
  });

  it('the look-help shows every card still face down', () => {
    const b = plain(6);
    // Six cards: help at 11.
    for (let k = 0; k < 10; k++) expect(round(b, k).help).toBeNull();
    b.press(0);
    expect(b.press(1).help).toBe('look');
    expect([...b.looking].sort((x, y) => x - y)).toEqual([2, 3, 4, 5]);
  });

  it('second help: the threshold reached again with no match in between, and the partner of each next first card glows until a pair is found', () => {
    const b = plain(12);
    for (let k = 0; k < 21; k++) round(b, k);
    expect(b.helps).toBe(1);
    // 20 more misses: nothing, and no glow on a first card.
    for (let k = 0; k < 20; k++) {
      const a = (2 * k) % 12;
      expect(b.press(a).help, `first card of miss ${k + 22}`).toBeNull();
      expect(b.press(a + 1).help).toBeNull();
      b.endLook();
    }
    // The 21st since the look: no second look.
    expect(round(b, 20).help).toBeNull();
    expect(b.helpShowing).toBe(false);
    expect(b.helps).toBe(2);
    // From now the partner of the first card glows.
    expect(b.press(3)).toMatchObject({ kind: 'first', help: 'glow' });
    expect(b.partner(3)).toBe(9);
    // She misses all the same: the next first card's partner glows too.
    expect(b.press(4).kind).toBe('miss');
    b.endLook();
    expect(b.press(7)).toMatchObject({ kind: 'first', help: 'glow' });
    expect(b.press(1)).toMatchObject({ kind: 'match', help: null });
    // A match resets everything: no glow, and the count is at nothing.
    expect(b.helps).toBe(0);
    expect(b.misses).toBe(0);
    expect(b.press(0)).toMatchObject({ kind: 'first', help: null });
  });

  it('a match resets everything: after it the first help is the look again, at the threshold of the cards left', () => {
    const b = plain(12);
    for (let k = 0; k < 21; k++) round(b, k);
    for (let k = 0; k < 10; k++) round(b, k);
    expect(b.misses).toBe(10);
    b.press(0);
    expect(b.press(6).kind).toBe('match');
    expect(b.misses).toBe(0);
    expect(b.helps).toBe(0);
    // Ten cards left: 1, 2, 3, 4, 5 and 7, 8, 9, 10, 11. Help at 18.
    const left = [1, 2, 3, 4, 5, 7, 8, 9, 10, 11];
    for (let k = 0; k < 17; k++) expect(miss(b, left[k % 5]!, left[((k + 1) % 5)]!).help, `miss ${k + 1}`).toBeNull();
    b.press(1);
    expect(b.press(2)).toMatchObject({ kind: 'miss', help: 'look' });
  });

  it('a child stuck on a few cards: help comes anyway at round(1.5 x the threshold): 17 for 6 cards, 21 for 8, 32 for 12, 42 for 16', () => {
    expect(helpAnyway(6)).toBe(17);
    expect(helpAnyway(8)).toBe(21);
    expect(helpAnyway(12)).toBe(32);
    expect(helpAnyway(16)).toBe(42);
    expect(helpAnyway(20)).toBe(53);
    for (let n = 2; n <= 60; n += 2) expect(helpAnyway(n)).toBeGreaterThan(helpThreshold(n));
    expect(plain(12).helpAnywayAt).toBe(32);
  });

  it('a child who only ever turns the same four of twelve cards gets the look-help at the 32nd miss, not before, and it shows every face-down card', () => {
    const b = plain(12);
    // Cards 0 to 3, over and over: none of them pair (0 goes with 6, 1 with 7, 2 with 8, 3 with 9).
    const four = (k: number): Press => (k % 2 === 0 ? miss(b, 0, 1) : miss(b, 2, 3));
    for (let k = 0; k < 31; k++) expect(four(k).help, `miss ${k + 1}`).toBeNull();
    expect(b.misses).toBe(31);
    expect([...b.seen].sort((x, y) => x - y)).toEqual([0, 1, 2, 3]);
    b.press(2);
    expect(b.press(3)).toMatchObject({ kind: 'miss', help: 'look' });
    // Every face-down card shows, turned before or not.
    expect([...b.looking].sort((x, y) => x - y)).toEqual([0, 1, 4, 5, 6, 7, 8, 9, 10, 11]);
    for (let i = 0; i < 12; i++) expect(b.faceUp(i)).toBe(true);
    // Now she has seen them all.
    expect(b.seen.size).toBe(12);
    b.endLook();
    expect(b.misses).toBe(0);
    expect(b.helps).toBe(1);
    // So the second help, the glow, is due at the threshold: 21 more misses on her four cards.
    for (let k = 0; k < 21; k++) expect(four(k).help).toBeNull();
    expect(b.helps).toBe(2);
    expect(b.press(0)).toMatchObject({ kind: 'first', help: 'glow' });
  });

  it('a child who has turned every card gets the look-help at the threshold, not at one and a half times it', () => {
    for (const n of [6, 8, 12, 16]) {
      const b = plain(n);
      const at = helpThreshold(n);
      for (let k = 0; k < at - 1; k++) expect(round(b, k).help, `${n} cards, miss ${k + 1}`).toBeNull();
      expect(round(b, at - 1).help, `${n} cards, miss ${at}`).toBe('look');
    }
  });
});

describe('moving up takes memory, not luck: how a pair is written', () => {
  /** Turn a card and its partner. Returns what the pair was written as. */
  const pair = (b: PairBoard, i: number): RoundResult | null => {
    b.endLook();
    expect(b.press(i).kind).toBe('first');
    const second = b.press(b.partner(i));
    expect(second.kind).toBe('match');
    return second.result;
  };

  it('the games allow no forgot-miss: the allowance measured best (docs/decisions.md, 2026-12-26)', () => {
    for (const left of [2, 4, 6, 8, 12, 16, 20]) expect(forgotAllowed(left)).toBe(0);
  });

  it('a clean miss: neither card, nor the first card\'s partner, had been turned before; it never counts against her', () => {
    const b = plain(12);
    // Cards 0 and 1, then 2 and 3, then 4 and 5: all new, and no partner seen (they are 6 to 11).
    for (const a of [0, 2, 4]) expect(miss(b, a, a + 1)).toMatchObject({ kind: 'miss', forgot: false });
    expect(b.forgot).toBe(0);
    // A card she turned before as the FIRST card, its partner not seen, and a new second card: still clean.
    expect(miss(b, 0, 10)).toMatchObject({ forgot: false });
    expect(b.forgot).toBe(0);
    // Then a pair: right first time, whatever the count of misses. (Card 6 is new; its partner 0 she has seen.)
    expect(b.misses).toBe(4);
    expect(pair(b, 6)).toBe('first');
  });

  it('a guessed pair is "hint": her first card one she had turned before, her second one she never had', () => {
    const b = plain(12);
    miss(b, 0, 1);
    // She turns card 0 again, which she knows, and guesses where its partner is. It is there: luck.
    expect(pair(b, 0)).toBe('hint');
    // The other way round is memory: a new card, then its partner she had seen.
    expect(pair(b, 7)).toBe('first');
    // Both cards turned before: she knew the pair.
    miss(b, 2, 3);
    miss(b, 4, 8);
    expect(b.forgot).toBe(0);
    expect(pair(b, 2)).toBe('first');
    // Both cards new to her: she is still finding out what is there, as a child who remembers does too.
    expect(pair(b, 5)).toBe('first');
    expect(SCORING).toMatchObject({ guessed: 'hint', luck: 'first' });
  });

  it('the first press on a new board that finds a pair is "first": nothing was there to remember', () => {
    for (const n of [6, 8, 12, 16]) expect(pair(plain(n), 0)).toBe('first');
  });

  it('a forgot-miss: the second card had already been turned before this turn', () => {
    const b = plain(12);
    miss(b, 0, 1);
    expect(miss(b, 2, 1)).toMatchObject({ kind: 'miss', forgot: true });
    expect(b.forgot).toBe(1);
    expect(pair(b, 3)).toBe('hint');
    // The count is since the last pair: the next pair starts clean.
    expect(b.forgot).toBe(0);
    expect(pair(b, 4)).toBe('first');
  });

  it('a forgot-miss: the first card\'s partner had already been turned before this turn', () => {
    const b = plain(12);
    miss(b, 6, 1);
    // Card 0 pairs with 6, which she has seen; she turns a new card instead.
    expect(miss(b, 0, 2)).toMatchObject({ kind: 'miss', forgot: true });
    expect(pair(b, 0)).toBe('hint');
  });

  it('"before this turn": a card turned as the first card of this turn is not one she had seen', () => {
    const b = plain(12);
    // First card 0, new; second card 1, new: clean, though both are "seen" once pressed.
    expect(miss(b, 0, 1).forgot).toBe(false);
    // A third card during the look starts a new turn: card 2 is new, and so is card 3.
    b.press(4);
    b.press(5);
    expect(b.press(2).kind).toBe('first');
    expect(b.press(3)).toMatchObject({ kind: 'miss', forgot: false });
  });

  it('a pair found after the look-help is "hint", after the glow "glow", whatever the forgot-misses', () => {
    const b = plain(6);
    for (let k = 0; k < 11; k++) round(b, k);
    expect(b.helps).toBe(1);
    expect(pair(b, 0)).toBe('hint');
    // Four cards left (1, 2, 4, 5): the look at 7, then the glow from 14.
    for (let k = 0; k < 14; k++) miss(b, k % 2 ? 4 : 1, k % 2 ? 5 : 2);
    expect(b.helps).toBe(2);
    expect(pair(b, 1)).toBe('glow');
  });

  it('the last pair cannot be missed: it is neutral ("hint", and free), never "first", never a copy of the pair before it', () => {
    /** Find the pair of card i; what the press said. */
    const found = (b: PairBoard, i: number): Press => {
      b.endLook();
      b.press(i);
      return b.press(b.partner(i));
    };
    // A child who never misses: every pair "first" but the last.
    const c = plain(6);
    expect(found(c, 0)).toMatchObject({ kind: 'match', result: 'first', free: false });
    expect(found(c, 1)).toMatchObject({ kind: 'match', result: 'first', free: false });
    expect(c.left).toBe(2);
    expect(found(c, 2)).toMatchObject({ kind: 'match', result: 'hint', free: true });
    expect(c.done).toBe(true);
    // After a pair written "hint" it is "hint" all the same, and free: not help she needed.
    const b = plain(6);
    expect(pair(b, 0)).toBe('first');
    miss(b, 1, 2);
    miss(b, 1, 2);
    expect(found(b, 1)).toMatchObject({ result: 'hint', free: false });
    expect(found(b, 2)).toMatchObject({ result: 'hint', free: true });
    // After the glow it is not a glow: nothing was shown for it.
    const d = plain(6);
    for (let k = 0; k < 11; k++) round(d, k);
    expect(pair(d, 0)).toBe('hint');
    for (let k = 0; k < 14; k++) miss(d, k % 2 ? 4 : 1, k % 2 ? 5 : 2);
    expect(found(d, 1)).toMatchObject({ result: 'glow', free: false });
    expect(found(d, 2)).toMatchObject({ result: 'hint', free: true });
    // On every board the games have, and only the last pair is free.
    for (const n of BOARDS) {
      const e = plain(n);
      for (let i = 0; i < n / 2; i++) expect(found(e, i).free, `${n} cards, pair ${i}`).toBe(i === n / 2 - 1);
    }
  });

  it('a pair after the look-help is "hint" whatever forgot-misses the scoring allows', () => {
    // With no forgot-miss allowed, the look-help's "hint" could hide behind the forgot-misses before it. Not here.
    const allows = (n: number): PairBoard => new PairBoard(6, (i) => (i + 3) % 6, { ...SCORING, allowed: () => n });
    const kind = allows(5);
    miss(kind, 0, 1);
    expect(miss(kind, 2, 1).forgot).toBe(true);
    // One forgot-miss of five allowed: "first" (a new card, then its partner she had seen).
    expect(pair(kind, 4)).toBe('first');
    // The look-help, on a board that allows more forgot-misses than she can make.
    const c = allows(99);
    for (let k = 0; k < 11; k++) round(c, k);
    expect(c.helps).toBe(1);
    expect(c.forgot).toBeGreaterThan(0);
    c.endLook();
    c.press(3);
    expect(c.press(0)).toMatchObject({ kind: 'match', result: 'hint', free: false });
  });

  it('"hint" blocks moving up and never moves down: a board found by trying around stays at its level', () => {
    const tried: RoundResult[] = ['hint', 'hint', 'first', 'hint', 'hint', 'first', 'hint', 'hint'];
    for (let n = 1; n <= tried.length; n++) expect(adapt(tried.slice(0, n), 1, 3)).toBeNull();
    expect(adapt(['first', 'first', 'hint', 'first', 'first'], 1, 3)).toBe('up');
  });

  it('the made-up children (tools/guess/memory.ts): the one who remembers moves up, the one who guesses seldom does', () => {
    const cells = measureMemory({ children: 150 }).filter((c) => c.scoring === 'the rule');
    expect(cells.length).toBe(16);
    for (const board of BOARDS) {
      const of = (child: string) => cells.find((c) => c.board === board && c.child === child)!;
      const where = `${board} cards`;
      for (const c of cells.filter((x) => x.board === board)) expect(c.unended, where).toBe(0);
      // Perfect memory: every pair that could be missed is "first", and she always moves up within 24 rounds.
      expect(of('perfect').firstIn100, where).toBeCloseTo((100 * (board / 2 - 1)) / (board / 2), 0);
      expect(of('perfect').upIn100, where).toBe(100);
      expect(of('perfect').struggleIn100, where).toBe(0);
      // The child who knows a card 3 times in 4 moves up too (measured 97.9 on six cards, more on the others).
      expect(of('forgetful').upIn100, where).toBeGreaterThanOrEqual(90);
      // The blind child seldom does (measured 11.2 on six cards; the guess sweep fails a game at 25), and she is the lowest.
      expect(of('blind').upIn100, where).toBeLessThan(20);
      for (const child of ['perfect', 'forgetful', 'very-forgetful']) expect(of('blind').upIn100, `${where}, ${child}`).toBeLessThan(of(child).upIn100);
    }
  });

  it('a sitting of the made-up children writes one round a pair, by the game\'s own rules; the last is neutral and not judged', () => {
    for (const n of BOARDS) {
      const sitting = playMemory(n, 'forgetful', SCORING, seededRng(n));
      expect(sitting?.rounds.length).toBe(n / 2);
      expect(sitting?.rounds.at(-1)).toBe('hint');
      expect(sitting?.judged).toEqual(sitting?.rounds.slice(0, -1));
    }
  });
});

describe('the guess sweep in a pair game (tools/guess/types.ts pairPicks)', () => {
  it('a pick is a turn, first card then second; every two cards are two picks, screen order first', () => {
    const pressed: number[] = [];
    const picks = pairPicks([0, 1, 2, 3], (i) => (i + 2) % 4, () => false, (i) => (pressed.push(i), []));
    expect(picks.length).toBe(12);
    picks.forEach((p) => p.tap());
    const turns = Array.from({ length: 12 }, (_, k) => `${pressed[2 * k]}-${pressed[2 * k + 1]}`);
    expect(turns).toEqual(['0-1', '0-2', '0-3', '1-2', '1-3', '2-3', '1-0', '2-0', '3-0', '2-1', '3-1', '3-2']);
    // Nothing turned yet: a pair is right in either order.
    expect(picks.map((p) => p.right)).toEqual([false, true, false, false, true, false, false, true, false, false, true, false]);
  });

  it('the right picks are what a child who knows takes: never a card she had turned and then one she never had', () => {
    // She has turned cards 0 and 1. Pairs: 0 with 2, 1 with 3.
    const turned = (i: number): boolean => i < 2;
    const picks = pairPicks([0, 1, 2, 3], (i) => (i + 2) % 4, turned, () => []);
    const right = (first: number, second: number): boolean => {
      const order = ['0-1', '0-2', '0-3', '1-2', '1-3', '2-3', '1-0', '2-0', '3-0', '2-1', '3-1', '3-2'];
      return picks[order.indexOf(`${first}-${second}`)]!.right;
    };
    expect(right(0, 2)).toBe(false);
    expect(right(2, 0)).toBe(true);
    expect(right(1, 3)).toBe(false);
    expect(right(3, 1)).toBe(true);
    // And the rules agree: the right order is written "first", the guess "hint".
    const guess = new PairBoard(6, (i) => (i + 3) % 6);
    miss(guess, 0, 1);
    guess.press(0);
    expect(guess.press(3).result).toBe('hint');
    const knew = new PairBoard(6, (i) => (i + 3) % 6);
    miss(knew, 0, 1);
    knew.press(3);
    expect(knew.press(0).result).toBe('first');
  });

  it('on the six cards the child who guesses seldom moves up and the child who knows it does', () => {
    const row = runRules({ children: 80, only: ['memory'], levels: [0] }).games[0]!.rows[0]!;
    expect(row.children.blind!.upIn100).toBeLessThan(25);
    expect(row.children['one-side']!.upIn100).toBeLessThan(25);
    expect(row.children['knows-it']!.upIn100).toBeGreaterThanOrEqual(75);
    for (const c of Object.values(row.children)) expect(c.faults).toBe(0);
  }, 60_000);
});

describe('taps wait while the look-help shows', () => {
  it('the board itself refuses every press while the look-help shows (no shield over it here), and takes them again after', () => {
    const b = plain(6);
    let last = round(b, 0);
    for (let k = 1; k < 11; k++) {
      b.endLook();
      b.press((2 * k) % 6);
      last = b.press(((2 * k) % 6) + 1);
    }
    expect(last.help).toBe('look');
    expect(b.helpShowing).toBe(true);
    const before = { open: [...b.open], looking: [...b.looking], misses: b.misses, helps: b.helps, forgot: b.forgot, seen: b.seen.size, matched: b.matched.size };
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < 6; i++) expect(b.press(i), `card ${i}`).toMatchObject({ kind: 'none', closed: [], help: null, result: null });
    expect({ open: [...b.open], looking: [...b.looking], misses: b.misses, helps: b.helps, forgot: b.forgot, seen: b.seen.size, matched: b.matched.size }).toEqual(before);
    // The help over: every card is face down again and the next press is a first card.
    b.endLook();
    expect(b.helpShowing).toBe(false);
    for (let i = 0; i < 6; i++) expect(b.faceUp(i)).toBe(false);
    expect(b.press(0).kind).toBe('first');
  });
});

describe('no press is lost', () => {
  it('a third card during the look flips the two back at once and is the first card of a new turn', () => {
    const b = plain(12);
    b.press(0);
    expect(b.press(1).kind).toBe('miss');
    expect(b.missShowing).toBe(true);
    const third = b.press(2);
    expect(third).toMatchObject({ kind: 'first', closed: [0, 1] });
    expect(b.open).toEqual([2]);
    expect(b.faceUp(0)).toBe(false);
    expect(b.faceUp(1)).toBe(false);
    // The timer of the look that was cut ends later: it must not flip the new card back.
    b.endLook();
    expect(b.open).toEqual([2]);
    // And the new turn is a turn like any other.
    expect(b.press(8)).toMatchObject({ kind: 'match', closed: [] });
  });

  it('a press on a card that is face up does nothing: one of the two showing, a matched card, the same card twice', () => {
    const b = plain(12);
    expect(b.press(0).kind).toBe('first');
    expect(b.press(0).kind).toBe('none'); // a double tap
    expect(b.open).toEqual([0]);
    expect(b.press(6).kind).toBe('match');
    expect(b.press(0).kind).toBe('none');
    expect(b.press(6).kind).toBe('none');
    b.press(1);
    b.press(2);
    expect(b.press(1).kind).toBe('none');
    expect(b.press(2).kind).toBe('none');
    expect(b.open).toEqual([1, 2]);
    expect(b.misses).toBe(1);
    // Off the board: nothing.
    expect(b.press(-1).kind).toBe('none');
    expect(b.press(12).kind).toBe('none');
    expect(b.press(1.5).kind).toBe('none');
  });

  it('two fingers down on two face-down cards at once are a turn', () => {
    const b = plain(12);
    // Both presses arrive in one frame: nothing runs between them.
    expect([b.press(3).kind, b.press(9).kind]).toEqual(['first', 'match']);
    expect([b.press(4).kind, b.press(5).kind]).toEqual(['first', 'miss']);
    // Two more fingers while those two show: the look ends at once and the two new cards are a turn.
    expect([b.press(7).kind, b.press(1).kind]).toEqual(['first', 'match']);
    expect(b.open).toEqual([]);
    expect(b.matched.size).toBe(4);
  });

  it('a miss counts a card as seen, and a card turned alone counts too', () => {
    const b = plain(6);
    b.press(0);
    expect([...b.seen]).toEqual([0]);
    b.press(1);
    b.press(2);
    expect([...b.seen].sort()).toEqual([0, 1, 2]);
  });

  /** The state of a board that cannot be, in words; null when it is sound. (Plain checks: 1.2 million presses.) */
  function impossible(b: PairBoard): string | null {
    if (b.open.length > 2) return 'more than two cards open';
    if (b.open.length === 2 && (b.open[0] === b.open[1] || b.partner(b.open[0]!) === b.open[1])) return 'the two open cards are one card, or a pair';
    for (const i of b.open) if (b.matched.has(i)) return 'an open card is matched';
    for (const i of b.matched) if (!b.matched.has(b.partner(i))) return 'half a pair is matched';
    let up = 0;
    for (let i = 0; i < b.size; i++) if (b.faceUp(i) && !b.matched.has(i)) up++;
    if (b.helpShowing) {
      if (b.open.length !== 2) return 'the look-help shows without a miss';
      for (const i of b.looking) if (b.matched.has(i) || b.open.includes(i) || !b.seen.has(i)) return 'the look-help shows a card it should not';
      return null;
    }
    if (up !== b.open.length || up > 2) return `${up} unmatched cards face up`;
    return null;
  }
  const state = (b: PairBoard): string => `${b.open.join(',')}|${b.matched.size}|${b.looking.length}|${b.misses}|${b.helps}`;

  for (const n of [6, 12, 16, 20])
    it(`${n} cards, 5,000 seeded tap sequences: never more than two unmatched cards face up, no press on a face-down card lost, and the board can always be finished`, () => {
      const faults: string[] = [];
      const fault = (seed: number, step: number, what: string): void => void (faults.length < 5 && faults.push(`seed ${seed}, step ${step}: ${what}`));
      let helped = 0;
      for (let seed = 1; seed <= 5000; seed++) {
        const rng = seededRng(seed * 7919 + n);
        const b = seeded(n, seed);
        const pick = () => Math.floor(rng() * n);
        let last = pick();
        for (let step = 0; step < 80 && !b.done; step++) {
          const r = rng();
          if (r < 0.12) {
            // The look's timer ends (or one that was already cut does).
            b.endLook();
            if (b.open.length === 2 || b.helpShowing) fault(seed, step, 'the look did not end');
          } else {
            // A double tap, a tap on a card already face up, or any card; and sometimes a second finger with it.
            const i = r < 0.3 ? last : r < 0.4 && b.open.length ? b.open[0]! : pick();
            last = i;
            const wasUp = b.faceUp(i);
            const waiting = b.helpShowing;
            const before = state(b);
            const press = b.press(i);
            if (waiting || wasUp) {
              // Taps wait during the look-help, and a face-up card does nothing.
              if (press.kind !== 'none' || state(b) !== before) fault(seed, step, `a press that should do nothing did: ${press.kind}`);
            } else if (press.kind === 'none' || !b.faceUp(i)) fault(seed, step, 'a press on a face-down card was lost');
            if (press.help === 'look') helped++;
            if (r > 0.9) b.press(pick());
          }
          const wrong = impossible(b);
          if (wrong) fault(seed, step, wrong);
        }
        // Whatever was tapped, a careful child can finish from here.
        b.endLook();
        for (let i = 0; i < n; i++) {
          if (b.matched.has(i)) continue;
          if (b.open.length === 1 && b.open[0] !== i) {
            // A card was left open: its partner ends that turn.
            if (b.press(b.partner(b.open[0]!)).kind !== 'match') fault(seed, -1, 'the open card and its partner were not a pair');
            if (b.matched.has(i)) continue;
          }
          if (b.open.length === 0 && b.press(i).kind !== 'first') fault(seed, -1, 'a face-down card did not turn');
          if (b.press(b.partner(i)).kind !== 'match') fault(seed, -1, 'a card and its partner were not a pair');
        }
        if (!b.done || b.matched.size !== n) fault(seed, -1, 'the board could not be finished');
      }
      expect(faults).toEqual([]);
      // The sequences are long enough to meet the look-help on the small boards (taps wait during it).
      if (n === 6) expect(helped).toBeGreaterThan(50);
    }, 120_000);
});

describe('a miss is looking, not a wrong answer: in all three games', () => {
  /** What the panel writes for a sitting (ActivityScene.feedback and noteRound), from the rules' own answers. */
  function sitting(): { book: SittingBook; saved: RoundResult[]; take(press: { out: Outcome; result: RoundResult | null; free: boolean }): void } {
    const saved: RoundResult[] = [];
    const book = new SittingBook((r) => {
      saved.push(r);
      return null;
    });
    return {
      book,
      saved,
      take(press) {
        // A pair's result is noted as it is found (the views do so before the shared feedback).
        if (press.result) book.note(press.result);
        if (press.free) book.unmissable();
        book.answer(press.out);
      },
    };
  }

  type Game = MemoryMatch | SightMemory | SoundMatch;
  const games: [string, () => Game][] = [
    ['memory match, 12 cards', () => new MemoryMatch('easy', seededRng(4), 2)],
    ['memory match, 16 cards', () => new MemoryMatch('hard', seededRng(5), 3)],
    ['word memory, 12 cards', () => new SightMemory('easy', seededRng(3), 2)],
    ['sound memory, 6 cards', () => new SoundMatch('hard', seededRng(5), 3)],
  ];

  /** Two cards still face down that do not match: cards she has not turned yet first, then from card `from` on. */
  function apart(g: Game, from: number): [number, number] {
    const n = g.cards.length;
    const down = Array.from({ length: n }, (_, k) => (from + k) % n).filter((i) => !g.board.faceUp(i));
    const order = [...down.filter((i) => !g.board.seen.has(i)), ...down.filter((i) => g.board.seen.has(i))];
    const a = order[0]!;
    return [a, order.find((i) => i !== a && g.partner(a) !== i)!];
  }

  for (const [name, make] of games)
    it(`${name}: a miss is not judged, moves no ladder, and writes nothing to her record`, () => {
      const g = make();
      const s = sitting();
      const under = helpThreshold(g.cards.length) - 1;
      for (let m = 0; m < under; m++) {
        const [a, b] = apart(g, m * 2);
        s.take(g.press(a));
        const second = g.press(b);
        expect(second.kind).toBe('miss');
        // Not a wrong answer: the shared wrong-try path is never taken.
        expect(second.out).toBe(IGNORED);
        expect(second.help).toBeNull();
        s.take(second);
        expect(g.board.missShowing).toBe(true);
        g.hideMiss();
      }
      expect(g.board.misses).toBe(under);
      expect(g.hints.tries).toBe(0);
      expect(g.points).toBe(0);
      expect(s.book.current).toBeNull();
      expect(s.saved).toEqual([]);
      // Then she finds every pair. The first comes after misses on cards she had turned: "hint", which
      // moves her nowhere. Every pair after it is found with no miss: "first". The last is neutral.
      while (!g.done) {
        const a = g.cards.findIndex((_, i) => !g.board.matched.has(i));
        s.take(g.press(a));
        const second = g.press(g.partner(a));
        expect(second.out.verdict).toBe('right');
        s.take(second);
      }
      expect(g.star).toBe(true);
      const pairs = g.cards.length / 2;
      expect(s.saved).toEqual(Array.from({ length: pairs }, (_, k) => (k === 0 || k === pairs - 1 ? 'hint' : 'first')));
      expect(s.book.judged).toEqual(s.saved.slice(0, -1));
    });

  for (const [name, make] of games)
    it(`${name}: a child who never misses a card she has seen has every pair written "first" but the last, which is not judged`, () => {
      const g = make();
      const s = sitting();
      while (!g.done) {
        g.hideMiss();
        const down = g.cards.map((_, i) => i).filter((i) => !g.board.matched.has(i));
        const seen = (i: number): boolean => g.board.seen.has(i);
        // A pair she knows, else a new card; its partner when she has seen it, else another new card.
        const a = down.find((i) => seen(i) && seen(g.partner(i))) ?? down.find((i) => !seen(i))!;
        const knew = seen(g.partner(a));
        s.take(g.press(a));
        s.take(g.press(knew ? g.partner(a) : down.find((i) => i !== a && !seen(i))!));
      }
      const pairs = g.cards.length / 2;
      expect(s.saved).toEqual(Array.from({ length: pairs }, (_, k) => (k === pairs - 1 ? 'hint' : 'first')));
      // What the learning engine hears: every pair that could be missed, all right first time.
      expect(s.book.judged).toEqual(Array.from({ length: pairs - 1 }, () => 'first'));
    });

  it('the learning engine: a 12-card sitting with 20 misses is no struggle (before t-118 its pairs were written "glow")', () => {
    const g = new MemoryMatch('easy', seededRng(9), 2);
    const s = sitting();
    for (let m = 0; m < 20; m++) {
      const [a, b] = apart(g, m * 2);
      s.take(g.press(a));
      s.take(g.press(b));
      g.hideMiss();
    }
    while (!g.done) {
      const a = g.cards.findIndex((_, i) => !g.board.matched.has(i));
      s.take(g.press(a));
      s.take(g.press(g.partner(a)));
    }
    const rounds = s.book.judged;
    expect(rounds.length).toBe(5);
    const closed = (r: RoundResult[]) => ({
      worldId: 'calm',
      activityId: 'memory',
      kind: 'memory' as const,
      earned: true,
      durationMs: 90_000,
      rounds: r,
      firstCount: r.filter((x) => x === 'first').length,
      hintCount: r.filter((x) => x === 'hint').length,
      glowCount: r.filter((x) => x === 'glow').length,
    });
    const child = newChild('c1', 'fox', { band: 'b' });
    expect(new LearningSessionStore(null).recordClosed(child, closed(rounds), undefined, false, 1_700_000_000_000).struggled).toBe(false);
    // What the same sitting wrote before: a pair found after two misses or more was "glow".
    const before: RoundResult[] = ['glow', 'glow', 'glow', 'hint', 'first', 'first'];
    expect(new LearningSessionStore(null).recordClosed(child, closed(before), undefined, false, 1_700_000_000_000).struggled).toBe(true);
  });

  it('the learning engine counts only the pairs that could be missed: the last pair is never help she needed', () => {
    // Six cards: one pair right first time, one after she forgot a card, and the last. Half of the two that
    // measure her were right first time: no struggle. Were the last pair counted it would be one of three.
    const g = new MemoryMatch('easy', seededRng(4), 1);
    const s = sitting();
    const find = (a: number): void => {
      g.hideMiss();
      s.take(g.press(a));
      s.take(g.press(g.partner(a)));
    };
    const a = 0;
    find(a);
    const left = g.cards.map((_, i) => i).filter((i) => !g.board.matched.has(i));
    const b = left[0]!;
    const other = left.find((i) => i !== b && i !== g.partner(b))!;
    // Two misses on the same two cards: the second is a forgot-miss.
    for (let k = 0; k < 2; k++) {
      g.hideMiss();
      s.take(g.press(b));
      s.take(g.press(other));
    }
    find(g.partner(b));
    find(other);
    expect(g.done).toBe(true);
    expect(s.saved).toEqual(['first', 'hint', 'hint']);
    expect(s.book.judged).toEqual(['first', 'hint']);
    const closed = (r: RoundResult[]) => ({
      worldId: 'calm',
      activityId: 'memory',
      kind: 'memory' as const,
      earned: true,
      durationMs: 60_000,
      rounds: r,
      firstCount: r.filter((x) => x === 'first').length,
      hintCount: r.filter((x) => x === 'hint').length,
      glowCount: r.filter((x) => x === 'glow').length,
    });
    const child = newChild('c1', 'fox', { band: 'b' });
    expect(new LearningSessionStore(null).recordClosed(child, closed(s.book.judged), undefined, false, 1_700_000_000_000).struggled).toBe(false);
    expect(new LearningSessionStore(null).recordClosed(child, closed(s.saved), undefined, false, 1_700_000_000_000).struggled).toBe(true);
  });

  it('a pair found after the look is written "hint", after the glow "glow", and the last pair "hint" and not judged', () => {
    const g = new MemoryMatch('easy', seededRng(4), 1);
    const s = sitting();
    const missOnce = (m: number): Press['help'] => {
      const [a, b] = apart(g, m * 2);
      s.take(g.press(a));
      const second = g.press(b);
      s.take(second);
      g.hideMiss();
      return second.help;
    };
    // Six cards: the look at the 11th miss.
    for (let m = 0; m < 10; m++) expect(missOnce(m)).toBeNull();
    expect(missOnce(10)).toBe('look');
    const a = g.cards.findIndex((_, i) => !g.board.matched.has(i));
    s.take(g.press(a));
    s.take(g.press(g.partner(a)));
    expect(s.saved).toEqual(['hint']);
    // Four cards left: the look at 7, then the glow from 14.
    for (let m = 0; m < 14; m++) missOnce(m);
    const c = g.cards.findIndex((_, i) => !g.board.matched.has(i));
    const first = g.press(c);
    expect(first.help).toBe('glow');
    s.take(first);
    s.take(g.press(g.partner(c)));
    expect(s.saved).toEqual(['hint', 'glow']);
    const d = g.cards.findIndex((_, i) => !g.board.matched.has(i));
    s.take(g.press(d));
    s.take(g.press(g.partner(d)));
    expect(s.saved).toEqual(['hint', 'glow', 'hint']);
    expect(s.book.judged).toEqual(['hint', 'glow']);
    expect(g.done).toBe(true);
  });
});
