/*
 * The guess sweep's made-up children (docs/dev.md "The guess sweep"; design discussion section 2).
 *
 *   blind         taps any answer on screen at random. A wrong answer stays on screen in every game
 *                 (no view takes it away), so she may tap it again.
 *   one-side      always taps the same place: the answer nearest her spot. When the game lights the
 *                 answer she taps the lit one, and after six taps in a row that got her nowhere she
 *                 tries one other place; then she goes back to her own. (Without that she would sit
 *                 on a wrong answer for ever, and a sitting that never ends writes nothing.)
 *   each-in-turn  tries every answer once, in the order they are on screen, until one is right. In
 *                 a row of answers that finds it; in a maze it does not, so she too taps an answer
 *                 the game lights.
 *   knows-it      takes the right answer 8 times in 10, on every pick, and a wrong one otherwise.
 *   puzzle-8,     the puzzle child: places a piece right 8 times in 10, or half the time. Played
 *   puzzle-5      only on the games whose round is the whole piece (src/core/puzzleRound.ts).
 *
 * Each child is seeded, so a run can be repeated.
 */

import type { Rng } from '../../src/core/activities/rules';
import type { Pick } from './types';

export const CHILDREN = ['blind', 'one-side', 'each-in-turn', 'knows-it', 'puzzle-8', 'puzzle-5'] as const;
export type ChildKind = (typeof CHILDREN)[number];

/** How often the child who knows it is right on a pick. */
export const KNOWS = 0.8;

/** A one-side child with no answer lit tries somewhere else, once, after this many taps in a row that were not right. */
const STUCK_AFTER = 6;

export interface Child {
  /** A new sitting begins. */
  sit(): void;
  /** Which of the picks she taps. `lit`: the game is showing the answer now. */
  choose(picks: readonly Pick[], lit: boolean): number;
  /** What her last tap was: right, wrong, or (null) not judged at all (a card turned over, a tap that did nothing). */
  told(right: boolean | null): void;
}

const rightOnes = (picks: readonly Pick[]) => picks.map((p, i) => (p.right ? i : -1)).filter((i) => i >= 0);
const wrongOnes = (picks: readonly Pick[]) => picks.map((p, i) => (p.right ? -1 : i)).filter((i) => i >= 0);
const any = (rng: Rng, from: readonly number[]) => from[Math.floor(rng() * from.length)];

/** The picks in the order a child reads a screen: a row as it is; things lying about a field, top row first, left to right. */
function readingOrder(picks: readonly Pick[]): number[] {
  const all = picks.map((_, i) => i);
  if (!picks.every((p) => p.at)) return all;
  return all.sort((a, b) => picks[a].at!.y - picks[b].at!.y || picks[a].at!.x - picks[b].at!.x);
}

function knows(rng: Rng, share: number): Child {
  return {
    sit() {},
    choose(picks) {
      const right = rightOnes(picks);
      const wrong = wrongOnes(picks);
      if (wrong.length === 0 || (right.length > 0 && rng() < share)) return any(rng, right);
      return any(rng, wrong);
    },
    told() {},
  };
}

export function makeChild(kind: ChildKind, rng: Rng): Child {
  if (kind === 'knows-it' || kind === 'puzzle-8') return knows(rng, KNOWS);
  if (kind === 'puzzle-5') return knows(rng, 0.5);
  if (kind === 'blind') {
    return { sit() {}, choose: (picks) => Math.floor(rng() * picks.length), told() {} };
  }
  if (kind === 'each-in-turn') {
    let next = 0;
    return {
      sit: () => void (next = 0),
      choose(picks, lit) {
        if (lit) return rightOnes(picks)[0] ?? 0;
        if (next >= picks.length) next = 0;
        return readingOrder(picks)[next];
      },
      told: (right) => void (next = right === true ? 0 : next + 1),
    };
  }
  // one-side: a spot of her own, as a share of the row (and of the field's height).
  const spot = { x: rng(), y: rng() };
  let stuck = 0;
  return {
    sit: () => void (stuck = 0),
    choose(picks, lit) {
      if (lit) return rightOnes(picks)[0] ?? 0;
      if (stuck >= STUCK_AFTER) {
        stuck = 0;
        return Math.floor(rng() * picks.length);
      }
      if (!picks.every((p) => p.at)) return Math.min(picks.length - 1, Math.floor(spot.x * picks.length));
      // Things lying about a field: the one nearest her spot.
      const xs = picks.map((p) => p.at!.x);
      const ys = picks.map((p) => p.at!.y);
      const x = Math.min(...xs) + spot.x * (Math.max(...xs) - Math.min(...xs));
      const y = Math.min(...ys) + spot.y * (Math.max(...ys) - Math.min(...ys));
      let best = 0;
      picks.forEach((p, i) => {
        if (Math.hypot(p.at!.x - x, p.at!.y - y) < Math.hypot(picks[best].at!.x - x, picks[best].at!.y - y)) best = i;
      });
      return best;
    },
    told: (right) => void (stuck = right === true ? 0 : stuck + 1),
  };
}
