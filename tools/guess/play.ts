/*
 * The guess sweep: a made-up child plays sittings of one game at one level, on the real rules,
 * through the sitting book and into a real record (docs/dev.md "The guess sweep").
 *
 * One sitting is played the way the panel plays it (ActivityScene): every mark a tap gives goes to
 * the book by the same door, the game is over on the answer that says so, and finishing saves the
 * round still open and closes the book. The level is the child's own record (Progress), so the
 * rule that moves her up or down is the game's rule, not a copy.
 */

import { seededRng, type Rng } from '../../src/core/activities/rules';
import { Progress, type Mode } from '../../src/core/progress';
import { isPuzzleRound, PuzzleSitting } from '../../src/core/puzzleRound';
import { SittingBook } from '../../src/core/sitting';
import { KINDS, type RoundResult } from '../../src/core/skills';
import type { ActivityKind } from '../../src/core/worlds';
import { makeChild, type Child, type ChildKind } from './children';
import type { Driver, Kept } from './types';

/** A sitting that takes more taps than this did not end: at a tap a second it is 25 minutes. (A blind child on a board of 26 letters needs about 500.) */
export const TAP_CAP = 1500;
/** A child whose sittings do not end stops opening the game after this many. */
export const GIVES_UP_AFTER = 2;

/** The way of playing the panel gives a level: Easy at the first, Hard at the top, the child's own (Easy) between. */
export function modeAt(level: number, levels: number): Mode {
  if (level <= 0) return 'easy';
  return level >= levels - 1 ? 'hard' : 'easy';
}

export interface Spot {
  worldId: string;
  activityId: string;
  kind: ActivityKind;
}

export interface SittingResult {
  /** The game said "done" (or the view finished it) before the tap cap. */
  ended: boolean;
  taps: number;
  wrongs: number;
  /** Taps on a pick the driver named right that the rules called wrong: the driver is out of step with the rules. */
  faults: number;
  /** Rounds saved in this sitting, oldest first. */
  rounds: RoundResult[];
}

/** One sitting. `save` writes a round to the record. */
export function playSitting(driver: Driver, kind: ActivityKind, level: number, child: Child, rng: Rng, save: (r: RoundResult) => 'up' | 'down' | null, kept: Kept = {}): SittingResult {
  const seatNow = driver.open(level, modeAt(level, KINDS[kind].levels), rng, kept);
  const puzzle = isPuzzleRound(kind) ? new PuzzleSitting() : null;
  const book = new SittingBook(save, puzzle !== null);
  child.sit();
  let taps = 0;
  let wrongs = 0;
  let faults = 0;
  let lit = false;
  let over = false;
  while (!over && taps < TAP_CAP) {
    const picks = seatNow.picks();
    if (picks.length === 0) {
      over = true;
      break;
    }
    const pick = picks[child.choose(picks, lit)];
    const marks = pick.tap();
    taps++;
    let right: boolean | null = null;
    for (const m of marks) {
      if (m.via === 'answer') {
        if (m.out.verdict === 'ignored') continue;
        book.answer(m.out, puzzle?.note(m.out));
        right = m.out.verdict === 'right';
        if (!right && m.out.hint === 'show') lit = true;
        if (right && m.out.done && !m.more) over = true;
      } else if (m.via === 'react') {
        if (m.fb.kind === 'ignored') continue;
        const told = book.react(m.fb);
        right = m.fb.kind !== 'wrong';
        if (told.point) lit = true;
        if (m.fb.kind === 'done' && !m.more) over = true;
      } else if (m.via === 'note') {
        book.note(m.result);
        if (right === null) right = m.result === 'first';
      } else if (m.via === 'end') book.endRound();
      else if (m.via === 'shown') {
        book.shown();
        lit = true;
      } else over = true;
    }
    if (right) lit = false;
    else if (right === false) {
      wrongs++;
      if (pick.right) faults++;
    }
    child.told(right);
  }
  // ActivityScene.finish: the round still open is saved, then nothing more is.
  if (over) book.endRound();
  book.close();
  return { ended: over, taps, wrongs, faults, rounds: book.rounds };
}

export interface ChildRun {
  sittings: number;
  /** Sittings that did not end within the tap cap. */
  unended: number;
  taps: number;
  maxTaps: number;
  wrongs: number;
  faults: number;
  /** Rounds saved in a sitting that ended: the fewest and the most. */
  minRounds: number;
  maxRounds: number;
  /** Rounds counted (up to the limit), and how many of them were right first time. */
  recorded: number;
  first: number;
  /** The recorded round on which she moved up, counted from 1; null if she did not (or moved down first). */
  upAt: number | null;
  downAt: number | null;
}

/**
 * One child, at one level, until `limit` rounds are in her record (or `limit` sittings, for a game
 * that writes none). Her level is put back after a move, so every round counted is a round at this
 * level; the first move is what is reported.
 */
export function runChild(driver: Driver, spot: Spot, level: number, who: ChildKind, seed: number, limit: number): ChildRun {
  const rng = seededRng(seed);
  const child = makeChild(who, rng);
  const progress = new Progress(null);
  const { worldId, activityId, kind } = spot;
  const pin = () => progress.setLevel(worldId, activityId, kind, level);
  // A new child is in band A: her record is made at the first level, then set to the level played.
  pin();
  const kept: Kept = {};
  const run: ChildRun = { sittings: 0, unended: 0, taps: 0, maxTaps: 0, wrongs: 0, faults: 0, minRounds: Infinity, maxRounds: 0, recorded: 0, first: 0, upAt: null, downAt: null };
  const save = (r: RoundResult) => {
    const step = progress.recordRound(worldId, activityId, kind, r);
    if (run.recorded < limit) {
      run.recorded++;
      if (r === 'first') run.first++;
      if (step === 'up' && run.upAt === null && run.downAt === null) run.upAt = run.recorded;
      if (step === 'down' && run.upAt === null && run.downAt === null) run.downAt = run.recorded;
    }
    if (step) pin();
    return step;
  };
  while (run.recorded < limit && run.sittings < limit && run.unended < GIVES_UP_AFTER) {
    const s = playSitting(driver, kind, level, child, rng, save, kept);
    run.sittings++;
    run.taps += s.taps;
    run.maxTaps = Math.max(run.maxTaps, s.taps);
    run.wrongs += s.wrongs;
    run.faults += s.faults;
    if (!s.ended) run.unended++;
    else {
      run.minRounds = Math.min(run.minRounds, s.rounds.length);
      run.maxRounds = Math.max(run.maxRounds, s.rounds.length);
    }
  }
  return run;
}
