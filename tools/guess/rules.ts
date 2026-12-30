/*
 * The guess sweep, rules part: every made-up child on every game and level, in seconds
 * (docs/dev.md "The guess sweep"). tools/guess/sweep.mjs loads this file through Vite and calls
 * `runRules`; the unit tests (tests/unit/guessSweep.test.ts) call it too.
 *
 * For each game, level and child it measures: do her sittings end, how many rounds a sitting
 * writes, how many of her recorded rounds are right first time, and how often her record moves her
 * up (or down) within a set number of recorded rounds. What the figures are judged against is in
 * tools/guess/checks.ts.
 */

import { seededRng } from '../../src/core/activities/rules';
import { isPuzzleRound } from '../../src/core/puzzleRound';
import { KINDS } from '../../src/core/skills';
import { ACTIVITY_KINDS, allActivities, WORLDS, type ActivityKind } from '../../src/core/worlds';
import { CHILDREN, type ChildKind } from './children';
import { GAMES } from './games';
import { modeAt, runChild, type ChildRun, type Spot } from './play';
import { isDriver, type RoundKind } from './types';

/** Recorded rounds a guessing child is given to move up in (design discussion Rule 5). */
export const GUESS_ROUNDS = 24;
/** Recorded rounds a child who knows it is given: 10, or 15 where a round is a pair of questions. */
export const KNOWS_ROUNDS = { question: 10, pair: 15, puzzle: 10 } as const;
/** Sittings a puzzle child is given (one round a sitting). */
export const PUZZLE_SITTINGS = 10;

export interface ChildFigures {
  children: number;
  /** Recorded rounds each child was given. */
  within: number;
  sittings: number;
  /** Sittings that did not end within the tap cap (tools/guess/play.ts TAP_CAP). */
  unended: number;
  tapsMean: number;
  tapsMax: number;
  /** Rounds one finished sitting wrote: the fewest and the most seen. */
  roundsMin: number;
  roundsMax: number;
  /** Wrong tries in all her sittings. */
  wrongs: number;
  /** Taps where the driver named an answer right and the rules called it wrong: must be 0 (tools/guess/play.ts). */
  faults: number;
  /** Rounds counted, and of 100 of them how many were right first time. */
  recorded: number;
  firstIn100: number;
  /** Of 100 children, how many moved up within `within` recorded rounds, and how many moved down first. */
  upIn100: number;
  downIn100: number;
}

export interface LevelReport {
  /** 1 for the first level. */
  level: number;
  top: boolean;
  round: RoundKind;
  /** The most answers on screen at the start of a sitting. */
  answers: number;
  children: Partial<Record<ChildKind, ChildFigures>>;
}

export interface GameReport {
  game: ActivityKind;
  /** Where the game is found on the map: its record is kept under this name. */
  spot: Spot | null;
  levels: number;
  /** `rules`: played here. Otherwise why not (tools/guess/types.ts NotPlayed). */
  played: 'rules' | 'browser' | 'strokes' | 'free';
  reason?: string;
  rows: LevelReport[];
  /** How long the game took to play, in ms. */
  ms: number;
}

export interface RulesReport {
  children: number;
  seed: number;
  ms: number;
  games: GameReport[];
}

export interface RulesOptions {
  /** Made-up children of each kind (default 300). */
  children?: number;
  /** Only these games. */
  only?: readonly string[];
  /** Only these levels of them (0 for the first): the sweep's workers share a game out by level. */
  levels?: readonly number[];
  seed?: number;
}

/** Every game kind and how many levels it has, in the order the sweep reports them. */
export function gameLevels(): { game: ActivityKind; levels: number }[] {
  return ACTIVITY_KINDS.map((game) => ({ game, levels: KINDS[game].levels }));
}

/** The first spot on the map that opens each game. */
export function spots(): Map<ActivityKind, Spot> {
  const found = new Map<ActivityKind, Spot>();
  for (const w of WORLDS) for (const a of allActivities(w)) if (a.kind && !found.has(a.kind)) found.set(a.kind, { worldId: w.id, activityId: a.id, kind: a.kind });
  return found;
}

function figures(runs: readonly ChildRun[], within: number): ChildFigures {
  const sum = (f: (r: ChildRun) => number) => runs.reduce((n, r) => n + f(r), 0);
  const sittings = sum((r) => r.sittings);
  const recorded = sum((r) => r.recorded);
  const ended = runs.filter((r) => r.minRounds !== Infinity);
  const in100 = (n: number, of: number) => (of === 0 ? 0 : Math.round((1000 * n) / of) / 10);
  return {
    children: runs.length,
    within,
    sittings,
    unended: sum((r) => r.unended),
    tapsMean: sittings === 0 ? 0 : Math.round((10 * sum((r) => r.taps)) / sittings) / 10,
    tapsMax: Math.max(0, ...runs.map((r) => r.maxTaps)),
    roundsMin: ended.length ? Math.min(...ended.map((r) => r.minRounds)) : 0,
    roundsMax: Math.max(0, ...runs.map((r) => r.maxRounds)),
    wrongs: sum((r) => r.wrongs),
    faults: sum((r) => r.faults),
    recorded,
    firstIn100: in100(sum((r) => r.first), recorded),
    upIn100: in100(runs.filter((r) => r.upAt !== null).length, runs.length),
    downIn100: in100(runs.filter((r) => r.downAt !== null).length, runs.length),
  };
}

/** A seed of its own for every game, level, kind of child and child. */
function seedOf(base: number, game: number, level: number, who: number, child: number): number {
  return (((base * 31 + game) * 31 + level) * 31 + who) * 1009 + child;
}

export function runRules(opts: RulesOptions = {}): RulesReport {
  const started = Date.now();
  const children = opts.children ?? 300;
  const seed = opts.seed ?? 1;
  const where = spots();
  const games: GameReport[] = [];
  ACTIVITY_KINDS.forEach((game, g) => {
    if (opts.only && !opts.only.includes(game)) return;
    const entry = GAMES[game];
    const levels = KINDS[game].levels;
    const spot = where.get(game) ?? null;
    const report: GameReport = { game, spot, levels, played: isDriver(entry) ? 'rules' : entry.why, rows: [], ms: 0 };
    games.push(report);
    if (!isDriver(entry)) {
      report.reason = entry.reason;
      return;
    }
    // A game with no spot on the map still has a record of its own.
    const at = spot ?? { worldId: 'guess', activityId: game, kind: game };
    const began = Date.now();
    const puzzle = isPuzzleRound(game);
    for (let level = 0; level < levels; level++) {
      if (opts.levels && !opts.levels.includes(level)) continue;
      const round: RoundKind = entry.round?.(level) ?? (puzzle ? 'puzzle' : 'question');
      const row: LevelReport = { level: level + 1, top: level === levels - 1, round, answers: 0, children: {} };
      report.rows.push(row);
      CHILDREN.forEach((who, w) => {
        const isPuzzleChild = who === 'puzzle-8' || who === 'puzzle-5';
        if (isPuzzleChild !== (round === 'puzzle')) {
          // The puzzle children play the puzzle games, and the knows-it child the others; the guessers play both.
          if (isPuzzleChild || who === 'knows-it') return;
        }
        const within = isPuzzleChild ? PUZZLE_SITTINGS : who === 'knows-it' ? KNOWS_ROUNDS[round] : GUESS_ROUNDS;
        const runs: ChildRun[] = [];
        for (let c = 0; c < children; c++) runs.push(runChild(entry, at, level, who, seedOf(seed, g, level, w, c), within));
        row.children[who] = figures(runs, within);
      });
      row.answers = entry.open(level, modeAt(level, levels), seededRng(seedOf(seed, g, level, 0, 0)), {}).picks().length;
    }
    report.ms = Date.now() - began;
  });
  return { children, seed, ms: Date.now() - started, games };
}
