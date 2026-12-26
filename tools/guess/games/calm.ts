/*
 * Guess sweep drivers: the Cloud Meadow games (src/core/activities/calm).
 * Each names the rule's answers in the order the view lays them out, and passes a tap to the rule.
 */

import { BreathingBuddy } from '../../../src/core/activities/calm/breathing';
import { DotToDot } from '../../../src/core/activities/calm/dots';
import { Jigsaw, JIGSAW_LEVELS } from '../../../src/core/activities/calm/jigsaw';
import { MemoryMatch } from '../../../src/core/activities/calm/memory';
import { RhythmDrums } from '../../../src/core/activities/calm/rhythm';
import { SoundMatch } from '../../../src/core/activities/calm/soundMatch';
import { MazeTrace } from '../../../src/core/activities/calm/trace';
import { Xylophone } from '../../../src/core/activities/calm/xylophone';
import type { Cell, MazeGrid } from '../../../src/core/activities/maze';
import type { Outcome } from '../../../src/core/activities/rules';
import { BARS, beatTimes, type Beat } from '../../../src/core/tune';
import { answer, noted, pairPicks, row, seat, type Driver, type Mark, type NotPlayed } from '../types';

/** The level tables of content/calm/levels.json count from 1. */
const lv = (level: number) => level + 1;

/** The cards of a pairs game that are still face down. Two that did not match turn back by themselves first. */
function faceDown(g: { cards: readonly unknown[]; open: number[]; matched: Set<number>; hideMiss(): void }): number[] {
  g.hideMiss();
  return g.cards.map((_, i) => i).filter((i) => !g.matched.has(i));
}

export const memory: Driver = {
  open(level, mode, rng) {
    const g = new MemoryMatch(mode, rng, lv(level));
    return seat(() => g.done, () => pairPicks(faceDown(g), (i) => g.partner(i), (i) => answer(g.turn(i))));
  },
};

export const soundMatch: Driver = {
  // The top level is pairs of sounds to turn over; the others ask "which one made that sound?".
  open(level, mode, rng) {
    const g = new SoundMatch(mode, rng, lv(level));
    if (!g.pairs) return seat(() => g.done, () => row(g.choices, g.answer, (id) => g.pick(id)));
    // A pair that does not match is noted by the view itself (SoundMatchView); a match goes the shared way.
    return seat(() => g.done, () =>
      pairPicks(faceDown(g), (i) => g.partner(i), (i) => {
        const out = g.turn(i);
        return out.verdict === 'right' ? answer(out) : noted(out, true);
      }),
    );
  },
};

export const xylophone: Driver = {
  open(level, mode, rng) {
    const g = new Xylophone(mode, rng, lv(level));
    const bars = Array.from({ length: BARS }, (_, b) => b);
    return seat(() => g.done, () => {
      // The free level: every bar not played yet is a right one.
      if (g.free) return bars.filter((b) => !g.played.has(b)).map((b) => ({ right: true, tap: () => noted(g.tap(b), true) }));
      return bars.map((b) => ({ right: b === g.target, tap: () => noted(g.tap(b), true) }));
    });
  },
};

/** Every rhythm of short and long gaps for this many taps: all short first. */
function rhythms(taps: number): Beat[][] {
  let all: Beat[][] = [[]];
  for (let i = 1; i < taps; i++) all = all.flatMap((r) => [[...r, 1 as Beat], [...r, 2 as Beat]]);
  // The last beat's length is not heard.
  return all.map((r) => [...r, 1 as Beat]);
}

export const rhythm: Driver = {
  open(level, mode, rng) {
    const g = new RhythmDrums(mode, rng, 'normal', lv(level));
    let clock = 0;
    return seat(() => g.done, () => {
      // The free level: one drum, any tap counts.
      if (g.free) return [{ right: true, tap: () => noted(g.tap((clock += g.beatMs)), false) }];
      // A drum has no answers to pick from: what she can do is tap a rhythm. One pick is one whole
      // try, a rhythm of short and long gaps; the right one is the rhythm she heard. After a miss
      // the drums play it again, and nothing points at anything.
      const want = beatTimes(g.pattern, g.beatMs).join();
      return rhythms(g.pattern.length).map((r) => ({
        right: beatTimes(r, g.beatMs).join() === want,
        tap() {
          let out: Outcome | undefined;
          for (const t of beatTimes(r, g.beatMs)) out = g.tap(clock + t);
          clock += 20 * g.beatMs;
          return out ? noted(out, false) : [];
        },
      }));
    });
  },
};

export const dotToDot: Driver = {
  open(level, mode, rng) {
    const g = new DotToDot(mode, rng, lv(level));
    return seat(() => g.done, () => {
      if (g.pictureDone) g.nextRound();
      const dots = g.current!.dots;
      return dots
        .map((at, i) => ({ at, i }))
        .filter((d) => d.i >= g.next)
        .map((d) => ({ right: d.i === g.next, at: d.at, tap: () => answer(g.tap(d.i), g.round < g.rounds.length - 1) }));
    });
  },
};

/**
 * Where a finger in a maze can go next: into each square beside it. The step toward the end is the
 * right one and a wall is a wrong try. A blind alley is neither, and she does not walk into the
 * same one twice, or back along her own line unless that is the way: a child who did would walk
 * up and down for ever, and that child tells nothing about the game.
 */
export function mazeSteps(grid: MazeGrid, at: Cell, next: Cell | undefined, been: Set<string>): { cell: Cell; right: boolean }[] {
  const key = (c: Cell) => `${c.col},${c.row}`;
  been.add(key(at));
  return [
    { col: at.col + 1, row: at.row },
    { col: at.col - 1, row: at.row },
    { col: at.col, row: at.row + 1 },
    { col: at.col, row: at.row - 1 },
  ]
    .filter((c) => grid.inside(c))
    .map((cell) => ({ cell, right: !!next && cell.col === next.col && cell.row === next.row }))
    .filter((s) => s.right || !grid.open(s.cell) || !been.has(key(s.cell)));
}

export const calmMaze: Driver = {
  open(level, mode, rng) {
    const g = new MazeTrace(mode, rng, lv(level));
    let been = new Set<string>();
    // The way to the friend from a square does not change: worked out once a square.
    let ways = new Map<string, Cell | undefined>();
    return seat(() => g.done, () => {
      if (g.atGoal && g.nextMaze()) {
        been = new Set();
        ways = new Map();
      }
      const here = `${g.end.col},${g.end.row}`;
      if (!ways.has(here)) ways.set(here, g.nextStep);
      return mazeSteps(g.grid, g.end, ways.get(here), been).map((s) => ({ right: s.right, at: { x: s.cell.col, y: s.cell.row }, tap: () => answer(g.enter(s.cell), g.round < g.mazes.length - 1) }));
    });
  },
};

export const jigsaw: Driver = {
  open(level, mode, rng) {
    const g = new Jigsaw(mode, rng, JIGSAW_LEVELS[level]);
    const cells = Array.from({ length: g.grid * g.grid }, (_, id) => id);
    // She takes the loose pieces as they lie, and puts each one down on a square of the board.
    return seat(() => g.done, () => {
      const piece = g.left[0];
      return cells.map((id) => {
        const at = g.home(id);
        return { right: id === piece.id, at, tap: () => answer(g.drop(piece.id, at.x, at.y)) };
      });
    });
  },
};

export const breathing: Driver = {
  open(_level, mode) {
    const g = new BreathingBuddy(mode);
    // Nothing to tap but the balloon to start; each breath out is noted by the view.
    return seat(() => g.done, () => [
      {
        right: true,
        tap() {
          g.start();
          const out = g.breathe();
          const marks: Mark[] = [{ via: 'note', result: 'first' }];
          if (out.done) marks.push({ via: 'finish' });
          return marks;
        },
      },
    ]);
  },
};

export const calmColoring: NotPlayed = {
  why: 'free',
  reason: 'any colour on any part is right: CalmColoring.tapAt (src/core/activities/calm/coloring.ts) never answers "wrong"',
};

export const freeDraw: NotPlayed = {
  why: 'free',
  reason: 'she draws what she likes; the done button on an empty page only says a line (FreeDrawView.done)',
};
