/**
 * Finding pairs: the rules every game shares that lays cards face down and turns them two at a time
 * (memory match CA-09, word memory SP-13, sound memory in CA-06). Backlog t-118.
 *
 * Founder, 2026-12-26, after watching a child play the 12 cards: "there's a good chance you go three
 * times without hitting the same ones. They shouldn't just start getting random matches across the
 * entire board for having missed three ... not really help them unless they've failed 20 plus times,
 * because realistically, they would need to at least have been able to do each one once".
 *
 * A term, once: a **miss** is a turn whose two cards do not match. The **look** is the moment both
 * stay face up after a miss (LOOK_MS) before they flip back together.
 *
 * - A miss is looking, not a wrong answer. It is not judged: no hint, no wait on the next tap, no
 *   step on the three-wrongs ladder (rules.ts), and nothing in the child's record.
 * - No press is lost. A press on a third face-down card during the look flips the two back at once
 *   and turns the third as the first card of a new turn. A press on a card that is face up (matched,
 *   or one of the two showing) does nothing. So two fingers down at once are a turn, and there are
 *   never more than two unmatched cards face up.
 * - Help comes late and by the size of the board. Misses are counted since the last match. Help is
 *   due when the count has reached `helpThreshold(cards still face down)` AND every card still face
 *   down has been turned at least once: before that she is still finding out what is there.
 * - The help has two steps, a teaching hint and then the answer. First **the look-help**: every
 *   face-down card she has already turned shows together for HELP_LOOK_MS, then all flip back; taps
 *   wait while it shows, and the count starts again. If the count reaches the threshold again with
 *   no match in between, **the glow**: the partner of each first card she turns glows, until she
 *   finds a pair. A match resets everything.
 *
 * Plain TypeScript, no Phaser. The views time the looks (src/scenes/activities/pairLooks.ts).
 */

import type { RoundResult } from '../skills';

/** How long two cards that do not match stay face up (a sound card at least as long as its sound). */
export const LOOK_MS = 1200;

/** How long the look-help shows every card she has turned. */
export const HELP_LOOK_MS = 2500;

/** Misses since the last match, per card still face down, before help is due; and the fewest it ever is. */
export const HELP_PER_CARD = 1.75;
export const HELP_LEAST = 6;

/**
 * How many misses since the last match before help is due, for this many cards still face down:
 * 11 for 6 cards, 21 for 12, 28 for 16, 35 for 20. One function of the cards left: no board size is
 * the biggest.
 */
export function helpThreshold(cardsLeft: number): number {
  return Math.max(HELP_LEAST, Math.round(HELP_PER_CARD * cardsLeft));
}

/** The help a press brings: with a miss the look-help, with a first card its partner's glow. */
export type PairHelp = 'look' | 'glow' | null;

/** What one press on a card did. */
export interface Press {
  /** `none`: nothing (a face-up card, a card off the board, the game over, or the look-help showing). */
  readonly kind: 'none' | 'first' | 'miss' | 'match';
  /** The two cards of the miss before, flipped back at once by this press (the third-card rule). */
  readonly closed: readonly number[];
  readonly help: PairHelp;
}

const NONE: Press = { kind: 'none', closed: [], help: null };

/**
 * What a help writes for the pair found after it, in the child's record (src/core/sitting.ts): the
 * look-help was a hint, the glow showed the answer. A pair found with no help is right first time.
 */
export function helpNote(help: PairHelp): RoundResult | null {
  return help === 'look' ? 'hint' : help === 'glow' ? 'glow' : null;
}

export class PairBoard {
  readonly matched = new Set<number>();
  /** The cards of the turn being played: one, or the two of a miss that are still showing. */
  open: number[] = [];
  /** Every card that has been turned at least once. */
  readonly seen = new Set<number>();
  /** Misses since the last match, or since the look-help. */
  misses = 0;
  /** Helps given since the last match: 0, then 1 (the look-help), then 2 (the glow, until a match). */
  helps: 0 | 1 | 2 = 0;
  /** The cards the look-help is showing, besides the two of the miss. Empty when it is not showing. */
  looking: number[] = [];

  /**
   * `size`: how many cards. `partner`: the other card of card i's pair (every card has exactly one).
   */
  constructor(
    readonly size: number,
    readonly partner: (i: number) => number,
  ) {}

  get done(): boolean {
    return this.matched.size >= this.size;
  }

  /** Cards not yet matched: the ones still face down, counting the one or two of the turn being played. */
  get left(): number {
    return this.size - this.matched.size;
  }

  /** How many misses since the last match bring help, for the cards left now. */
  get helpAt(): number {
    return helpThreshold(this.left);
  }

  /** Two cards that do not match are showing (they flip back next). */
  get missShowing(): boolean {
    return this.open.length === 2;
  }

  /** The look-help is showing: taps wait. */
  get helpShowing(): boolean {
    return this.looking.length > 0;
  }

  faceUp(i: number): boolean {
    return this.matched.has(i) || this.open.includes(i) || this.looking.includes(i);
  }

  /** Every card still face down has been turned at least once. */
  private get allSeen(): boolean {
    for (let i = 0; i < this.size; i++) if (!this.matched.has(i) && !this.seen.has(i)) return false;
    return true;
  }

  /** A finger went down on card i. */
  press(i: number): Press {
    if (this.done || this.helpShowing || !Number.isInteger(i) || i < 0 || i >= this.size || this.faceUp(i)) return NONE;
    // A third card during the look: the two flip back at once, and this one starts a new turn.
    const closed = this.missShowing ? this.open : [];
    if (closed.length) this.open = [];
    this.seen.add(i);
    if (this.open.length === 0) {
      this.open = [i];
      return { kind: 'first', closed, help: this.helps >= 2 ? 'glow' : null };
    }
    const first = this.open[0]!;
    if (this.partner(first) === i) {
      this.open = [];
      this.matched.add(first).add(i);
      this.misses = 0;
      this.helps = 0;
      return { kind: 'match', closed, help: null };
    }
    this.open = [first, i];
    this.misses++;
    if (this.helps >= 2 || this.misses < this.helpAt || !this.allSeen) return { kind: 'miss', closed, help: null };
    this.misses = 0;
    if (this.helps === 1) {
      // The threshold again with no match in between: from the next first card on, its partner glows.
      this.helps = 2;
      return { kind: 'miss', closed, help: null };
    }
    this.helps = 1;
    this.looking = [];
    for (let j = 0; j < this.size; j++) if (!this.matched.has(j) && !this.open.includes(j) && this.seen.has(j)) this.looking.push(j);
    return { kind: 'miss', closed, help: this.looking.length ? 'look' : null };
  }

  /** The look is over: the two cards that did not match flip back, and so does everything the look-help showed. */
  endLook(): void {
    if (this.missShowing) this.open = [];
    this.looking = [];
  }
}
