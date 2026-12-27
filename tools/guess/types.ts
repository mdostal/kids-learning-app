/*
 * The guess sweep: what a game's driver gives the made-up children (docs/dev.md "The guess sweep").
 *
 * A driver opens one sitting of a game on its real rules (src/core/activities) and says, at every
 * moment, what a child could tap and what the game answers. It holds no rule of its own: it only
 * names the rule's own answers, in the order the view puts them on screen, and passes a tap on.
 * What the view then hands to the panel (ActivityScene.feedback, react, noteRound, endRound, glow)
 * comes back as marks, and the sweep writes them in the sitting book (src/core/sitting.ts) as the
 * panel does.
 */

import type { Feedback } from '../../src/core/activity';
import type { PairHelp } from '../../src/core/activities/pairs';
import type { Outcome, Rng } from '../../src/core/activities/rules';
import type { Mode } from '../../src/core/progress';
import type { RoundResult } from '../../src/core/skills';
import type { ActivityKind } from '../../src/core/worlds';

/** One thing the view tells the panel after a tap. */
export type Mark =
  /** ActivityScene.feedback(out): the shared path. `more`: the rules ended a part of the game, not the game. */
  | { via: 'answer'; out: Outcome; more?: boolean }
  /** ActivityScene.react(fb): the games that report a Feedback. */
  | { via: 'react'; fb: Feedback; more?: boolean }
  /** ActivityScene.noteRound(result): a view that judges by itself. */
  | { via: 'note'; result: RoundResult }
  /** ActivityScene.endRound(). */
  | { via: 'end' }
  /** ActivityScene.glow(): the view lights the answer by itself, with no Outcome that said "show". */
  | { via: 'shown' }
  /** The view calls finish with no answer that said "done" (a done button, the last free step). */
  | { via: 'finish' };

/** One thing she can tap now. */
export interface Pick {
  /** The answer the game wants now. */
  right: boolean;
  /** Where it is on screen, in design px, when things lie about a field and not in a row. */
  at?: { x: number; y: number };
  /** Tap it. */
  tap(): Mark[];
}

/** One opening of a game. */
export interface Seat {
  /**
   * What she can tap now, in the order it is on screen (left to right, then down). Things that are
   * not judged (a crab to count, an apple to pick up) are not picks: the driver does them for her.
   * Empty when the game is over.
   */
  picks(): Pick[];
}

/**
 * What a level's round is (games deep dive, design discussion section 2): one question; a pair of
 * two-sided questions, right first time only when both were; or, in a puzzle, the whole piece.
 * No level is a pair today: story 09 of the deep dive makes them, and names them here.
 */
export type RoundKind = 'question' | 'pair' | 'puzzle';

export interface Driver {
  /** A level's round, when it is not one question (default: by the game, src/core/puzzleRound.ts). */
  round?(level: number): RoundKind;
  /**
   * Open the game at a level (0-based) in the way of playing the panel would give it. `kept` is
   * what one child's device keeps between her sittings besides the level (the reading path's
   * ladder): empty at her first sitting, and the driver may put things in it.
   */
  open(level: number, mode: Mode, rng: Rng, kept: Kept): Seat;
}

/** What a child's device keeps from one sitting to the next, for the games that keep something. */
export type Kept = Record<string, unknown>;

/** A game the rules part cannot play, and why. Never skipped silently: the report lists it. */
export interface NotPlayed {
  /**
   * `browser`: its rules cannot be driven without the scene.
   * `strokes`: she draws, and a line has no set of answers to pick from; the scribble sweep judges it.
   * `free`: nothing in the game is ever wrong, at any level.
   */
  why: 'browser' | 'strokes' | 'free';
  reason: string;
}

export type Entry = Driver | NotPlayed;
export type Registry = Record<ActivityKind, Entry>;

export function isDriver(e: Entry): e is Driver {
  return 'open' in e;
}

/** A tap the rules answered with an Outcome. */
export function answer(out: Outcome, more = false): Mark[] {
  return [more ? { via: 'answer', out, more } : { via: 'answer', out }];
}

/**
 * A tap in a view that judges by itself (the drum, the xylophone, the sound pairs): a wrong try is
 * noted as a hint, or as shown once the rules say "show"; a right one is noted first, ends the
 * round when the rules say so, and finishes the game on the last. `lights`: the view lights the
 * answer on "show".
 */
export function noted(out: Outcome, lights: boolean): Mark[] {
  if (out.verdict === 'ignored') return [];
  if (out.verdict === 'wrong') {
    const marks: Mark[] = [{ via: 'note', result: out.hint === 'show' ? 'glow' : 'hint' }];
    if (lights && out.hint === 'show') marks.push({ via: 'shown' });
    return marks;
  }
  const marks: Mark[] = [{ via: 'note', result: 'first' }];
  if (out.roundDone) marks.push({ via: 'end' });
  if (out.done) marks.push({ via: 'finish' });
  return marks;
}

/** A tap the rules answered with a Feedback. */
export function react(fb: Feedback, more = false): Mark[] {
  return [more ? { via: 'react', fb, more } : { via: 'react', fb }];
}

/**
 * Picks for a row of answers: `values` in the order on screen, `want` the right one (or a test),
 * `tap` the rule's own method.
 */
export function row<T>(values: readonly T[], want: T | ((v: T) => boolean), tap: (v: T) => Outcome): Pick[] {
  const is = typeof want === 'function' ? (want as (v: T) => boolean) : (v: T) => v === want;
  return values.map((v) => ({ right: is(v), tap: () => answer(tap(v)) }));
}

/**
 * Picks for cards lying face down, two to a turn. One pick is one whole turn: a first card and a
 * second. The first card of a turn only flips over (nobody judges it), so a child cannot be asked
 * which single card is "right"; which turn is. `down`: the cards still face down, in the order on
 * screen; `turned`: she has turned this card before; `turn`: the rule's own method, called for the
 * first card and then the second, whose answer is the turn's answer.
 *
 * Every two cards are two picks, one for each order, because the order says something
 * (src/core/activities/pairs.ts): a card she had turned before and then one she never had is a
 * guess, not something she knew. So the right picks, the ones the child who knows it takes, are the
 * pairs in an order that is not a guess. The picks in screen order come first and the same turns the
 * other way round after them, so the child who tries each in turn meets every two cards once before
 * she meets any twice.
 */
export function pairPicks(down: readonly number[], partner: (i: number) => number, turned: (i: number) => boolean, turn: (i: number) => Mark[]): Pick[] {
  const pick = (first: number, second: number): Pick => ({
    right: partner(first) === second && !(turned(first) && !turned(second)),
    // Both cards' marks: a first card can bring one of its own (its partner glows).
    tap: () => [...turn(first), ...turn(second)],
  });
  const picks: Pick[] = [];
  for (let a = 0; a < down.length; a++) for (let b = a + 1; b < down.length; b++) picks.push(pick(down[a]!, down[b]!));
  for (let a = 0; a < down.length; a++) for (let b = a + 1; b < down.length; b++) picks.push(pick(down[b]!, down[a]!));
  return picks;
}

/**
 * A press in a game of finding pairs (src/core/activities/pairs.ts), as its view hands it to the panel
 * (PairLooks): the glow is lit, a pair found is noted as the rules wrote it ("first"; "hint" when
 * she forgot a card, guessed, or the look-help came, and for the last pair; or "glow") and goes the
 * shared way, and a first card or a miss is not judged at all.
 */
export function pairPress(press: { out: Outcome; help: PairHelp; result: RoundResult | null }): Mark[] {
  const marks: Mark[] = [];
  if (press.help === 'glow') marks.push({ via: 'shown' });
  if (press.result) marks.push({ via: 'note', result: press.result });
  if (press.out.verdict !== 'ignored') marks.push(...answer(press.out));
  return marks;
}

/** A seat from a function that lists the picks; no picks once `over()` says so. */
export function seat(over: () => boolean, picks: () => Pick[]): Seat {
  return { picks: () => (over() ? [] : picks()) };
}
