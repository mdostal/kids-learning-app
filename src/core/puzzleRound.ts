/**
 * Puzzle rounds (games deep dive, story 03; design discussion Rule 5).
 *
 * In most games a round is one question. In a jigsaw, a maze, a quilt, a colouring page and the
 * Christmas tree the round is the whole thing she makes: one sitting writes one round to her skill
 * record. Before 2026-12-26 every piece wrote a round of its own, so eight clean jigsaw pieces took
 * a new child from the 4-piece puzzle to the 16-piece one with no outline, in two sittings.
 *
 * What the one round says goes by the wrong tries of the whole sitting, not by the worst piece:
 *
 * - "first" when the wrong tries are at most a quarter of the pieces (and one is always allowed);
 * - "glow" when they are more than half the pieces;
 * - "hint" between the two.
 *
 * A sitting with no wrong try at all is "first". A piece is a right answer: a jigsaw piece placed,
 * an ornament hung, a square painted, a part coloured, a maze square drawn.
 *
 * The bar for moving up stays 4 of the last 5 rounds "first" (src/core/skills.ts). With it, a child
 * who places a piece right 8 times in 10 moves up within 10 sittings in 89 to 97 runs of 100, and
 * one who is right half the time in 12 or fewer (tests/unit/puzzle-round.test.ts works it for each
 * game's real sizes). The tree on Easy has only 3 ornaments, too few for the quarter to tell the
 * two children apart; the test says what it does there.
 *
 * Plain TypeScript, no Phaser: the panel (ActivityScene) hands every judged answer to `note`.
 */

import type { Outcome } from './activities/rules';
import type { RoundResult } from './skills';
import type { ActivityKind } from './worlds';

/** The games whose sitting is one round. */
export const PUZZLE_ROUND_KINDS: readonly ActivityKind[] = ['pattern-quilt', 'jigsaw', 'calm-maze', 'calm-coloring', 'decorate'];

export function isPuzzleRound(kind: ActivityKind): boolean {
  return PUZZLE_ROUND_KINDS.includes(kind);
}

/** How many wrong tries a sitting of this many pieces may have and still be "first". */
export function wrongTriesAllowed(pieces: number): number {
  return Math.max(1, Math.floor(pieces / 4));
}

/** What a finished sitting writes to the skill record. */
export function puzzleRound(wrongTries: number, pieces: number): RoundResult {
  if (wrongTries <= 0 || wrongTries <= wrongTriesAllowed(pieces)) return 'first';
  return wrongTries > pieces / 2 ? 'glow' : 'hint';
}

/** One sitting of a puzzle game: counts its pieces and wrong tries. */
export class PuzzleSitting {
  /** Right answers so far. */
  pieces = 0;
  wrongTries = 0;

  /**
   * A judged answer. Returns the round to save when this answer finished the game, and null
   * otherwise. A sitting she leaves early writes nothing.
   */
  note(out: Outcome): RoundResult | null {
    if (out.verdict === 'wrong') this.wrongTries++;
    if (out.verdict !== 'right') return null;
    this.pieces++;
    return out.done ? puzzleRound(this.wrongTries, this.pieces) : null;
  }
}
