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
 *   down has been turned at least once: before that she is still finding out what is there. A child
 *   stuck on a few cards still gets it: at `helpAnyway` (one and a half times the threshold) help is
 *   due whether or not every card has been turned.
 * - The help has two steps, a teaching hint and then the answer. First **the look-help**: every
 *   face-down card shows together for HELP_LOOK_MS (all of them have been turned, except when it
 *   came for a stuck child), then all flip back; taps wait while it shows, and the count starts
 *   again. If help is due again with no match in between, **the glow**: the partner of each first
 *   card she turns glows, until she finds a pair. A match resets everything.
 * - Moving up takes memory, not luck (ruling M9). A **forgot-miss** is a miss where she could have
 *   known better: the first card's partner had already been turned before this turn, or the second
 *   card had already been turned before this turn. A miss where neither is true is a **clean miss**
 *   (she is still finding out what is there) and never counts against her. A pair is written
 *   "first" when the forgot-misses since the last pair are at most `forgotAllowed`, else "hint";
 *   "hint" after the look-help and "glow" after the glow. The last pair cannot be missed, so it
 *   takes the result of the pair found before it.
 * - Taps wait for the opening the way every game holds it (src/core/listen.ts) and for the
 *   look-help, and for nothing else: not after a miss, not between pairs, not for a card's word.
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

/** A child stuck on a few cards: help is due anyway at this many times the threshold. */
export const HELP_ANYWAY = 1.5;

/**
 * How many misses since the last match bring help whether or not every card has been turned:
 * 17 for 6 cards, 21 for 8, 32 for 12, 42 for 16.
 */
export function helpAnyway(cardsLeft: number): number {
  return Math.round(HELP_ANYWAY * helpThreshold(cardsLeft));
}

/** How many forgot-misses since the last pair still leave a pair "first", for this many cards still face down. */
export type ForgotAllowance = (cardsLeft: number) => number;

/**
 * The allowance the games use. Chosen by measuring made-up children on every board
 * (`npm run guess:memory`, tools/guess/memory.ts; the table is in docs/decisions.md, 2026-12-26).
 */
export const forgotAllowed: ForgotAllowance = () => 0;

/** The help a press brings: with a miss the look-help, with a first card its partner's glow. */
export type PairHelp = 'look' | 'glow' | null;

/** What one press on a card did. */
export interface Press {
  /** `none`: nothing (a face-up card, a card off the board, the game over, or the look-help showing). */
  readonly kind: 'none' | 'first' | 'miss' | 'match';
  /** The two cards of the miss before, flipped back at once by this press (the third-card rule). */
  readonly closed: readonly number[];
  readonly help: PairHelp;
  /** A miss: she could have known better (a forgot-miss). False for a clean miss and for every other press. */
  readonly forgot: boolean;
  /** A match: how this pair is written in the child's record (src/core/sitting.ts). Null for every other press. */
  readonly result: RoundResult | null;
}

const NONE: Press = { kind: 'none', closed: [], help: null, forgot: false, result: null };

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
  /** Forgot-misses since the last match. */
  forgot = 0;
  /** How the pair found last was written; null before the first. */
  last: RoundResult | null = null;
  /** The first card's partner had already been turned before this turn began. */
  private partnerSeen = false;

  /**
   * `size`: how many cards. `partner`: the other card of card i's pair (every card has exactly one).
   * `allowed`: the forgot-misses that still leave a pair "first" (the measuring tool tries others).
   */
  constructor(
    readonly size: number,
    readonly partner: (i: number) => number,
    private readonly allowed: ForgotAllowance = forgotAllowed,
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

  /** How many misses since the last match bring help even when not every card has been turned. */
  get helpAnywayAt(): number {
    return helpAnyway(this.left);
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
    const turnedBefore = this.seen.has(i);
    this.seen.add(i);
    if (this.open.length === 0) {
      this.open = [i];
      this.partnerSeen = this.seen.has(this.partner(i));
      return { ...NONE, kind: 'first', closed, help: this.helps >= 2 ? 'glow' : null };
    }
    const first = this.open[0]!;
    if (this.partner(first) === i) {
      const result = this.result();
      this.open = [];
      this.matched.add(first).add(i);
      this.misses = 0;
      this.helps = 0;
      this.forgot = 0;
      this.last = result;
      return { ...NONE, kind: 'match', closed, result };
    }
    this.open = [first, i];
    this.misses++;
    // She could have known better: she had seen where the first card's partner is, or what this card is.
    const forgot = this.partnerSeen || turnedBefore;
    if (forgot) this.forgot++;
    const miss: Press = { ...NONE, kind: 'miss', closed, forgot };
    const due = (this.misses >= this.helpAt && this.allSeen) || this.misses >= this.helpAnywayAt;
    if (this.helps >= 2 || !due) return miss;
    this.misses = 0;
    if (this.helps === 1) {
      // Help due again with no match in between: from the next first card on, its partner glows.
      this.helps = 2;
      return miss;
    }
    this.helps = 1;
    // Every face-down card shows. For a stuck child that is more than she has turned: now she has seen them all.
    this.looking = [];
    for (let j = 0; j < this.size; j++) {
      if (this.matched.has(j) || this.open.includes(j)) continue;
      this.looking.push(j);
      this.seen.add(j);
    }
    return this.looking.length ? { ...miss, help: 'look' } : miss;
  }

  /** How the pair being found now is written (asked before the board takes it). */
  private result(): RoundResult {
    // The last pair cannot be missed: it is not a free "first", it goes as the pair before it went.
    if (this.left === 2 && this.last) return this.last;
    if (this.helps >= 2) return 'glow';
    if (this.helps === 1) return 'hint';
    return this.forgot <= this.allowed(this.left) ? 'first' : 'hint';
  }

  /** The look is over: the two cards that did not match flip back, and so does everything the look-help showed. */
  endLook(): void {
    if (this.missShowing) this.open = [];
    this.looking = [];
  }
}
