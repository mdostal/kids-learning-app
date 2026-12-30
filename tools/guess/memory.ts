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
 * Each child plays one board until 24 rounds are in her record (the guess sweep's measure, check
 * c: eight sittings of 6 cards, three of 16). Her rounds are carried from sitting to sitting, and the
 * game's own level rule (`adapt`, src/core/skills.ts: 4 of the last 5 right first time) says when
 * she would move up. The last pair of a board cannot be missed: it is written "hint" and is not
 * one of the pairs the learning engine judges (src/core/sitting.ts `judged`).
 */

import { PairBoard, SCORING, type PairScoring } from '../../src/core/activities/pairs';
import { seededRng, shuffle, type Rng } from '../../src/core/activities/rules';
import { SittingBook } from '../../src/core/sitting';
import { adapt, type RoundResult } from '../../src/core/skills';

export const MEMORY_CHILDREN = ['blind', 'perfect', 'forgetful', 'very-forgetful'] as const;
export type MemoryChild = (typeof MEMORY_CHILDREN)[number];

/** How often she knows a card she has turned; null: she does not look at what she turned. */
export const RECALLS: Record<MemoryChild, number | null> = { blind: null, perfect: 1, forgetful: 0.75, 'very-forgetful': 0.5 };

/**
 * The ways of writing a pair that are tried. The first is the games' own (`SCORING`): no
 * forgot-miss allowed, a guessed pair "hint", the last pair neutral. The others change one thing each.
 */
export const SCORINGS: Record<string, PairScoring> = {
  'the rule': SCORING,
  'a guessed pair first': { ...SCORING, guessed: 'first' },
  'a lucky pair neutral too': { ...SCORING, luck: 'hint' },
  'one forgot-miss allowed': { ...SCORING, allowed: () => 1 },
};

/** The boards the games have: 6 and 12 and 16 pictures, 8 and 12 words, 6 sounds. */
export const BOARDS = [6, 8, 12, 16] as const;

/** The rounds in her record within which she moves up or does not (the guess sweep's check c). */
export const ROUNDS = 24;
/** A sitting that takes more turns than this did not end. */
const TURN_CAP = 2000;

const any = <T>(rng: Rng, from: readonly T[]): T => from[Math.floor(rng() * from.length)]!;

export interface MemorySitting {
  /** Every round the sitting wrote, oldest first. */
  rounds: RoundResult[];
  /** The rounds that measure her: without the last pair. */
  judged: RoundResult[];
}

/** One sitting on a new board, or null when it did not end. */
export function playMemory(size: number, child: MemoryChild, scoring: PairScoring, rng: Rng): MemorySitting | null {
  // A layout from the seed: cards 0..size-1, two to a face.
  const faces = shuffle(rng, Array.from({ length: size }, (_, i) => i >> 1));
  const partner = (i: number): number => faces.findIndex((f, j) => j !== i && f === faces[i]);
  const board = new PairBoard(size, partner, scoring);
  const book = new SittingBook(() => null);
  const recall = RECALLS[child];
  const press = (i: number): ReturnType<PairBoard['press']> => {
    const p = board.press(i);
    // As the view hands a pair to the panel: its result is noted, and the pair is a round.
    if (p.result) {
      book.note(p.result);
      if (p.free) book.unmissable();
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
  return { rounds: book.rounds, judged: book.judged };
}

export interface MemoryCell {
  scoring: string;
  board: number;
  child: MemoryChild;
  children: number;
  /** Recorded rounds written "first", in 100 (the last pair is a round, and never "first"). */
  firstIn100: number;
  /** Children who moved up within 24 recorded rounds, in 100. */
  upIn100: number;
  /** Children who moved up within their first three sittings, in 100. */
  upOfThreeIn100: number;
  /**
   * Sittings the learning engine would read as a struggle, in 100 (src/core/learningSession.ts:
   * fewer than half its judged rounds right first time, or 4 in 10 with the answer shown).
   */
  struggleIn100: number;
  unended: number;
}

const in100 = (n: number, of: number): number => (of === 0 ? 0 : Math.round((1000 * n) / of) / 10);

/** Every scoring on every board for every child. `children`: how many of each. */
export function measureMemory(o: { children?: number; seed?: number; scorings?: Record<string, PairScoring> } = {}): MemoryCell[] {
  const children = o.children ?? 2000;
  const cells: MemoryCell[] = [];
  let cell = 0;
  for (const [scoring, how] of Object.entries(o.scorings ?? SCORINGS)) {
    for (const board of BOARDS) {
      for (const child of MEMORY_CHILDREN) {
        // Each cell its own seed, so a cell's figures do not depend on the ones before it.
        const rng = seededRng((o.seed ?? 1) * 1000 + cell++);
        let recorded = 0;
        let first = 0;
        let movers = 0;
        let earlyMovers = 0;
        let sittings = 0;
        let struggles = 0;
        let unended = 0;
        for (let c = 0; c < children; c++) {
          // Her record: the rounds at this level since she came to it.
          const since: RoundResult[] = [];
          let upAt: number | null = null;
          let upSitting: number | null = null;
          for (let s = 0; since.length < ROUNDS; s++) {
            const sitting = playMemory(board, child, how, rng);
            if (!sitting) {
              unended++;
              break;
            }
            sittings++;
            const firsts = sitting.judged.filter((r) => r === 'first').length;
            const glows = sitting.judged.filter((r) => r === 'glow').length;
            if (firsts / sitting.judged.length < 0.5 || glows / sitting.judged.length >= 0.4) struggles++;
            for (const r of sitting.rounds) {
              if (since.length >= ROUNDS) break;
              since.push(r);
              recorded++;
              if (r === 'first') first++;
              // The first of three levels: there is one above, none below. Her first move is what counts.
              if (upAt === null && adapt(since, 0, 3) === 'up') {
                upAt = since.length;
                upSitting = s;
              }
            }
          }
          if (upAt !== null) movers++;
          if (upSitting !== null && upSitting < 3) earlyMovers++;
        }
        cells.push({ scoring, board, child, children, firstIn100: in100(first, recorded), upIn100: in100(movers, children), upOfThreeIn100: in100(earlyMovers, children), struggleIn100: in100(struggles, sittings), unended });
      }
    }
  }
  return cells;
}

/** The cells as a table in Markdown: one row a board and child, four figures for each scoring. */
export function memoryTable(cells: readonly MemoryCell[]): string {
  const names = [...new Set(cells.map((c) => c.scoring))];
  const head = ['cards', 'child', ...names.map((n) => `${n}: first / up in 24 rounds / up in three sittings / struggle`)];
  const rows = [`| ${head.join(' | ')} |`, `|${head.map(() => ' --- ').join('|')}|`];
  for (const board of BOARDS)
    for (const child of MEMORY_CHILDREN) {
      const figures = names.map((n) => {
        const c = cells.find((x) => x.scoring === n && x.board === board && x.child === child)!;
        return `${c.firstIn100} / ${c.upIn100} / ${c.upOfThreeIn100} / ${c.struggleIn100}`;
      });
      rows.push(`| ${board} | ${child} | ${figures.join(' | ')} |`);
    }
  return rows.join('\n');
}
