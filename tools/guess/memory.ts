/*
 * The memory children: made-up children who play a game of finding pairs on its real rules
 * (src/core/activities/pairs.ts), to measure how a pair should be written in her record
 * (docs/dev.md "The memory children"; ruling M9 of backlog t-118, docs/decisions.md 2026-12-26).
 *
 * The guess sweep's children pick among answers; a memory game has no single answer, it has
 * what she remembers. So these four remember, or do not:
 *
 *   blind            turns any two face-down cards at random.
 *   perfect          remembers every card she has turned. She takes a pair she knows; else she
 *                    turns a card she has not turned, takes its partner if she knows where it is,
 *                    and otherwise turns another card she has not turned.
 *   forgetful        the same, but at each turn she knows a turned card 3 times in 4; a card she
 *                    does not know now she picks as if she had not seen it.
 *   very-forgetful   the same, 1 time in 2.
 *
 * A child who remembers takes the partner the game lights (the glow). The blind child does not.
 *
 * Each child plays three sittings of one board. Her rounds are carried from sitting to sitting,
 * and the game's own level rule (`adapt`, src/core/skills.ts: 4 of the last 5 right first time)
 * says when she would move up; a move starts the count again, as in her record.
 */

import { PairBoard, type ForgotAllowance } from '../../src/core/activities/pairs';
import { seededRng, shuffle, type Rng } from '../../src/core/activities/rules';
import { SittingBook } from '../../src/core/sitting';
import { adapt, type RoundResult } from '../../src/core/skills';

export const MEMORY_CHILDREN = ['blind', 'perfect', 'forgetful', 'very-forgetful'] as const;
export type MemoryChild = (typeof MEMORY_CHILDREN)[number];

/** How often she knows a card she has turned; null: she does not look at what she turned. */
export const RECALLS: Record<MemoryChild, number | null> = { blind: null, perfect: 1, forgetful: 0.75, 'very-forgetful': 0.5 };

/** The allowances tried: how many forgot-misses since the last pair still leave a pair "first". */
export const ALLOWANCES: Record<string, ForgotAllowance> = {
  '0': () => 0,
  '1': () => 1,
  '1 while more than 4 cards are left, else 0': (left) => (left > 4 ? 1 : 0),
};

/** The boards the games have: 6 and 12 and 16 pictures, 8 and 12 words, 6 sounds. */
export const BOARDS = [6, 8, 12, 16] as const;

export const SITTINGS = 3;
/** A sitting that takes more turns than this did not end. */
const TURN_CAP = 2000;

const any = <T>(rng: Rng, from: readonly T[]): T => from[Math.floor(rng() * from.length)]!;

/** One sitting on a new board. Returns the rounds it wrote, oldest first, or null when it did not end. */
export function playMemory(size: number, child: MemoryChild, allowed: ForgotAllowance, rng: Rng): RoundResult[] | null {
  // A layout from the seed: cards 0..size-1, two to a face.
  const faces = shuffle(rng, Array.from({ length: size }, (_, i) => i >> 1));
  const partner = (i: number): number => faces.findIndex((f, j) => j !== i && f === faces[i]);
  const board = new PairBoard(size, partner, allowed);
  const book = new SittingBook(() => null);
  const recall = RECALLS[child];
  const press = (i: number): ReturnType<PairBoard['press']> => {
    const p = board.press(i);
    // As the view hands a pair to the panel: its result is noted, and the pair is a round.
    if (p.result) {
      book.note(p.result);
      book.endRound();
    }
    return p;
  };
  for (let turns = 0; !board.done; turns++) {
    if (turns >= TURN_CAP) return null;
    // A careful child: the look (and the look-help) is over before her next turn.
    board.endLook();
    const down: number[] = [];
    for (let i = 0; i < size; i++) if (!board.matched.has(i)) down.push(i);
    if (recall === null) {
      const a = any(rng, down);
      press(a);
      press(any(rng, down.filter((i) => i !== a)));
      continue;
    }
    // What she knows at this turn: each card she has turned, as often as she remembers.
    const known = new Set(down.filter((i) => board.seen.has(i) && rng() < recall));
    const pair = down.find((i) => known.has(i) && known.has(partner(i)));
    if (pair !== undefined) {
      press(pair);
      press(partner(pair));
      continue;
    }
    const fresh = down.filter((i) => !known.has(i));
    const a = any(rng, fresh);
    const first = press(a);
    if (first.help === 'glow' || known.has(partner(a))) press(partner(a));
    else press(any(rng, fresh.filter((i) => i !== a)));
  }
  return book.rounds;
}

export interface MemoryCell {
  allowance: string;
  board: number;
  child: MemoryChild;
  sittings: number;
  /** Pairs written "first", in 100. */
  firstIn100: number;
  /** Sittings in which she moved up, in 100. */
  upIn100: number;
  /** Children who moved up at least once in their three sittings, in 100. */
  upOfThreeIn100: number;
  /**
   * Sittings the learning engine would read as a struggle, in 100 (src/core/learningSession.ts:
   * fewer than half its rounds right first time, or 4 in 10 with the answer shown).
   */
  struggleIn100: number;
  unended: number;
}

const in100 = (n: number, of: number): number => (of === 0 ? 0 : Math.round((1000 * n) / of) / 10);

/** Every allowance on every board for every child. `children`: how many of each (three sittings each). */
export function measureMemory(o: { children?: number; seed?: number } = {}): MemoryCell[] {
  const children = o.children ?? 2000;
  const cells: MemoryCell[] = [];
  let cell = 0;
  for (const [allowance, allowed] of Object.entries(ALLOWANCES)) {
    for (const board of BOARDS) {
      for (const child of MEMORY_CHILDREN) {
        // Each cell its own seed, so a cell's figures do not depend on the ones before it.
        const rng = seededRng((o.seed ?? 1) * 1000 + cell++);
        let pairs = 0;
        let first = 0;
        let ups = 0;
        let movers = 0;
        let struggles = 0;
        let unended = 0;
        for (let c = 0; c < children; c++) {
          // Her record: the rounds at this level since she came to it.
          let since: RoundResult[] = [];
          let moved = false;
          for (let s = 0; s < SITTINGS; s++) {
            const rounds = playMemory(board, child, allowed, rng);
            if (!rounds) {
              unended++;
              continue;
            }
            const firsts = rounds.filter((r) => r === 'first').length;
            const glows = rounds.filter((r) => r === 'glow').length;
            if (firsts / rounds.length < 0.5 || glows / rounds.length >= 0.4) struggles++;
            let up = false;
            for (const r of rounds) {
              pairs++;
              if (r === 'first') first++;
              since.push(r);
              // The first of three levels: there is one above, none below.
              if (adapt(since, 0, 3) === 'up') {
                up = true;
                since = [];
              }
            }
            if (up) ups++;
            moved ||= up;
          }
          if (moved) movers++;
        }
        cells.push({ allowance, board, child, sittings: children * SITTINGS, firstIn100: in100(first, pairs), upIn100: in100(ups, children * SITTINGS), upOfThreeIn100: in100(movers, children), struggleIn100: in100(struggles, children * SITTINGS), unended });
      }
    }
  }
  return cells;
}

/** The cells as a table in Markdown: one row a board and child, four figures for each allowance. */
export function memoryTable(cells: readonly MemoryCell[]): string {
  const names = Object.keys(ALLOWANCES);
  const head = ['cards', 'child', ...names.map((n) => `allowance ${n}: first / up a sitting / up in three / struggle`)];
  const rows = [`| ${head.join(' | ')} |`, `|${head.map(() => ' --- ').join('|')}|`];
  for (const board of BOARDS)
    for (const child of MEMORY_CHILDREN) {
      const figures = names.map((n) => {
        const c = cells.find((x) => x.allowance === n && x.board === board && x.child === child)!;
        return `${c.firstIn100} / ${c.upIn100} / ${c.upOfThreeIn100} / ${c.struggleIn100}`;
      });
      rows.push(`| ${board} | ${child} | ${figures.join(' | ')} |`);
    }
  return rows.join('\n');
}
