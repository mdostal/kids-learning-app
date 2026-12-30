/*
 * The made-up children of the table check (docs/dev.md "The table check").
 *
 *   table-tapper  never takes a tool in hand: presses squares at random.
 *   row-layer     takes the piece a line is laid with and presses a row from one end to the other,
 *                 then the next row, then presses the button that sets things going.
 *   coverer       takes one piece and presses every square; then another piece on what is left;
 *                 then presses the button that sets things going. (What a real child of four did.)
 *                 The coverers are not made up by chance: between them they take every piece
 *                 that makes a path, in every order (coverers()), so a few of them ask it all.
 *   blind         presses anything: half the time a square, half the time a button or a tool.
 *                 She never presses the button that leaves; the check does that when she is done.
 *
 * Each is seeded, so the same seed plays the same child. A child knows nothing of the game: she is
 * handed the things on screen (types.ts Thing) and says which she presses next.
 */
import { pick, type Rng } from './rng';
import type { TableState, Thing } from './types';

export const CHILDREN = ['table-tapper', 'row-layer', 'coverer', 'blind'] as const;
export type ChildKind = (typeof CHILDREN)[number];

export interface Child {
  /** The thing she presses next, or null when she is done. */
  next(things: readonly Thing[], state: TableState): string | null;
  /** A few words on what this child chose (the coverer's piece), for the failure line. */
  readonly chose?: string;
  /** The way she went over the squares (the coverer's order), in words, for the failure line. */
  readonly how?: string;
}

const squaresOf = (things: readonly Thing[]) => things.filter((t) => t.role === 'square');
const ORDERS = ['rows', 'columns', 'snake'] as const;
const ORDER_WORDS = { rows: 'by rows', columns: 'by columns', snake: 'back and forth' } as const;
const pathTools = (things: readonly Thing[]) => things.filter((t) => t.role === 'tool' && t.tags.includes('path'));

/** How many coverers it takes to cover the table in every piece that makes a path, in every order. */
export const coverers = (things: readonly Thing[]): number => pathTools(things).length * ORDERS.length;
const tagged = (things: readonly Thing[], tag: string) => things.filter((t) => t.tags.includes(tag));

/** Runs a list of steps one after another; a step that has nothing to press is passed over. */
function inTurn(steps: ((things: readonly Thing[], state: TableState) => string | null)[]): Child['next'] {
  let at = 0;
  return (things, state) => {
    while (at < steps.length) {
      const id = steps[at++](things, state);
      if (id) return id;
    }
    return null;
  };
}

/** `nth`: which child of her kind she is, from 1 (the coverer's piece and order go by it). */
export function makeChild(kind: ChildKind, rng: Rng, presses: number, nth = 1): Child {
  if (kind === 'table-tapper') {
    let n = 0;
    return {
      next(things) {
        const squares = squaresOf(things);
        return n++ < presses && squares.length ? pick(rng, squares).id : null;
      },
    };
  }

  if (kind === 'blind') {
    let n = 0;
    return {
      next(things) {
        if (n++ >= presses) return null;
        const squares = squaresOf(things);
        const others = things.filter((t) => t.role === 'tool' || t.role === 'control');
        const from = others.length && (rng() < 0.5 || !squares.length) ? others : squares;
        return from.length ? pick(rng, from).id : null;
      },
    };
  }

  if (kind === 'row-layer') {
    let plan: Child['next'] | undefined;
    return {
      next(things, state) {
        if (!plan) {
          const squares = squaresOf(things);
          const rows = [...new Set(squares.map((s) => s.row ?? 0))].sort((a, b) => a - b);
          const first = Math.floor(rng() * rows.length);
          const count = 1 + Math.floor(rng() * rows.length);
          const steps: ((things: readonly Thing[]) => string | null)[] = [(now) => tagged(now, 'line')[0]?.id ?? null];
          for (let k = 0; k < count; k++) {
            const row = rows[(first + k) % rows.length];
            const along = squares.filter((s) => s.row === row).sort((a, b) => (a.col ?? 0) - (b.col ?? 0));
            // Most rows are laid left to right; now and then she starts from the other end.
            if (rng() < 0.15) along.reverse();
            for (const square of along) steps.push(() => square.id);
          }
          steps.push((now) => tagged(now, 'go')[0]?.id ?? null);
          plan = inTurn(steps);
        }
        return plan(things, state);
      },
    };
  }

  // The coverer.
  let plan: Child['next'] | undefined;
  let chose: string | undefined;
  return {
    get chose() {
      return chose;
    },
    how: ORDER_WORDS[ORDERS[(nth - 1) % ORDERS.length]],
    next(things, state) {
      if (!plan) {
        const squares = squaresOf(things);
        const tools = things.filter((t) => t.role === 'tool');
        const paths = pathTools(things);
        const first = paths.length ? paths[Math.floor((nth - 1) / ORDERS.length) % paths.length] : undefined;
        chose = first?.id;
        const others = tools.filter((t) => t !== first && !t.tags.includes('eraser'));
        const second = others.length ? pick(rng, others) : undefined;
        const order = ORDERS[(nth - 1) % ORDERS.length];
        const sorted = [...squares].sort((a, b) => {
          const [ar, ac, br, bc] = [a.row ?? 0, a.col ?? 0, b.row ?? 0, b.col ?? 0];
          if (order === 'columns') return ac - bc || ar - br;
          if (order === 'snake') return ar - br || (ar % 2 ? bc - ac : ac - bc);
          return ar - br || ac - bc;
        });
        const steps: ((things: readonly Thing[], state: TableState) => string | null)[] = [() => first?.id ?? null];
        for (const square of sorted) steps.push(() => square.id);
        steps.push(() => second?.id ?? null);
        // What is left: the squares that are still empty when she comes to them.
        for (const square of sorted) steps.push((_, now) => (now.squares[square.at ?? -1]?.kind === '' ? square.id : null));
        steps.push((now) => tagged(now, 'go')[0]?.id ?? null);
        plan = inTurn(steps);
      }
      return plan(things, state);
    },
  };
}
