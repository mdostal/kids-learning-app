import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { seededRng, type Outcome } from '../../src/core/activities/rules';
import { CalmColoring } from '../../src/core/activities/calm/coloring';
import { Jigsaw, JIGSAW_BOARD, JIGSAW_LEVELS } from '../../src/core/activities/calm/jigsaw';
import { MazeTrace } from '../../src/core/activities/calm/trace';
import { DECORATE, DecorateGame } from '../../src/core/activities/decorate';
import { Quilt, QUILT_COLORS, QUILT_LEVELS } from '../../src/core/activities/maker/quilt';
import { regionPoint } from '../../src/core/activities/paint';
import { Progress, type Mode } from '../../src/core/progress';
import { isPuzzleRound, PUZZLE_ROUND_KINDS, puzzleRound, PuzzleSitting, wrongTriesAllowed } from '../../src/core/puzzleRound';
import type { ActivityKind } from '../../src/core/worlds';
import type { KeyValueStore } from '../../src/core/sound';

/*
 * Puzzle rounds (games deep dive, story 03; design discussion Rule 5). In a jigsaw, a maze, a quilt,
 * a colouring page and the Christmas tree the round is the whole thing made, so one sitting writes
 * one round to the child's record. Before 2026-12-26 every piece wrote a round: eight clean jigsaw
 * pieces took a new child from the 4-piece puzzle to the 16-piece one with no outline.
 *
 * The panel (ActivityScene) hands each judged answer to a PuzzleSitting and saves the round it gives
 * back. These tests play whole sittings on the real rules and do the same two steps.
 */

function memoryStore() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) } satisfies KeyValueStore;
}

/** One child's sittings of one game: every answer goes through `note`, as the panel does it. */
function child(world: string, activity: string, kind: ActivityKind) {
  const progress = new Progress(memoryStore());
  let sitting = new PuzzleSitting();
  return {
    progress,
    /** A new sitting: the game was opened again. */
    open: () => void (sitting = new PuzzleSitting()),
    note(out: Outcome): Outcome {
      const round = sitting.note(out);
      if (round) progress.recordRound(world, activity, kind, round);
      return out;
    },
    rounds: () => progress.skillOf(world, activity)?.rounds ?? [],
    level: () => progress.levelOf(world, activity, kind),
  };
}
type Child = ReturnType<typeof child>;

/** A whole jigsaw: each piece dropped on its place; the first `wrong` pieces are first dropped on another place. */
function playJigsaw(c: Child, level: number, wrong = 0): number {
  c.open();
  const j = new Jigsaw('easy', seededRng(3), JIGSAW_LEVELS[level]);
  for (const [i, p] of [...j.pieces].entries()) {
    const other = j.home((p.id + 1) % j.pieces.length);
    if (i < wrong) expect(c.note(j.drop(p.id, other.x, other.y)).verdict).toBe('wrong');
    const h = j.home(p.id);
    expect(c.note(j.drop(p.id, h.x, h.y)).verdict).toBe('right');
  }
  expect(j.done).toBe(true);
  return j.pieces.length;
}

/** Both mazes of a sitting, square by square along the way; `wrong` wall touches on the way. Returns the squares drawn. */
function playMazes(c: Child, row: number, wrong = 0): number {
  c.open();
  const m = new MazeTrace('easy', seededRng(5), row);
  let squares = 0;
  let touched = 0;
  for (;;) {
    while (!m.atGoal) {
      if (touched < wrong) {
        const g = m.grid;
        // A wall that is not beside the line's end: the finger wandered off the path.
        const wall = Array.from({ length: g.cols * g.rows }, (_, i) => ({ col: i % g.cols, row: Math.floor(i / g.cols) })).find((cell) => !g.open(cell))!;
        expect(c.note(m.enter(wall)).verdict).toBe('wrong');
        touched++;
      }
      expect(c.note(m.enter(m.nextStep!)).verdict).toBe('right');
      squares++;
    }
    if (!m.nextMaze()) break;
  }
  expect(m.done).toBe(true);
  return squares;
}

/** A whole quilt; on the copy level the first `wrong` squares are first tried in a colour the card does not have there. */
function playQuilt(c: Child, level: number, wrong = 0): number {
  c.open();
  const q = new Quilt('easy', seededRng(2), QUILT_LEVELS[level]);
  let taps = 0;
  for (let i = q.next; i >= 0; i = q.next) {
    const want = q.want(i);
    if (want && taps < wrong) {
      q.pick(QUILT_COLORS.find((x) => x !== want)!);
      expect(c.note(q.paint(i)).verdict).toBe('wrong');
    }
    q.pick(want ?? QUILT_COLORS[taps % QUILT_COLORS.length]);
    expect(c.note(q.paint(i)).verdict).toBe('right');
    taps++;
  }
  expect(q.done).toBe(true);
  return taps;
}

/** One finished colouring page (the sitting ends with the first finished page). */
function playColoring(c: Child, row: number): number {
  c.open();
  const g = new CalmColoring('easy', seededRng(4), row);
  g.pick('red');
  const parts = g.page.regions.filter((r) => !r.preset);
  for (const r of parts) {
    const at = regionPoint(r);
    expect(c.note(g.tapAt(at.x, at.y)).verdict).toBe('right');
  }
  expect(g.done).toBe(true);
  return parts.length;
}

/** A whole tree; the first `wrong` ornaments are first tried in another colour. */
function playTree(c: Child, mode: Mode, wrong = 0): number {
  c.open();
  const g = new DecorateGame(mode, seededRng(7));
  for (let i = 0; i < g.spots.length; i++) {
    const want = g.target!;
    if (i < wrong) expect(c.note(g.choose(g.tray.find((x) => x !== want)!)).verdict).toBe('wrong');
    expect(c.note(g.choose(want)).verdict).toBe('right');
  }
  expect(g.done).toBe(true);
  return g.spots.length;
}

describe('one sitting of a puzzle game writes one round', () => {
  it('the five games of story 03 are puzzle rounds, and no other game is', () => {
    expect([...PUZZLE_ROUND_KINDS].sort()).toEqual(['calm-coloring', 'calm-maze', 'decorate', 'jigsaw', 'pattern-quilt']);
    for (const k of PUZZLE_ROUND_KINDS) expect(isPuzzleRound(k)).toBe(true);
    for (const k of ['memory', 'dot-to-dot', 'my-room', 'maze', 'coloring', 'find-letter'] as const) expect(isPuzzleRound(k)).toBe(false);
  });

  it('the panel hands every answer of these games to the sitting, and saves only what it gives back', () => {
    const src = readFileSync('src/scenes/activities/ActivityScene.ts', 'utf8');
    expect(src).toMatch(/isPuzzleRound\(data\.kind\) \? new PuzzleSitting\(\) : null/);
    expect(src).toMatch(/this\.puzzle\?\.note\(out\)/);
  });

  it('jigsaw: 4, 9 and 16 pieces are each one round', () => {
    JIGSAW_LEVELS.forEach((_, level) => {
      const c = child('calm', 'jigsaw', 'jigsaw');
      const pieces = playJigsaw(c, level);
      expect(pieces).toBe([4, 9, 16][level]);
      expect(c.rounds(), `${pieces} pieces`).toEqual(['first']);
    });
  });

  it('jigsaw: one clean puzzle does not move her; four clean puzzles move her up one level, not two', () => {
    const c = child('calm', 'jigsaw', 'jigsaw');
    playJigsaw(c, 0);
    expect(c.level()).toBe(0);
    for (let i = 0; i < 3; i++) playJigsaw(c, 0);
    expect(c.rounds()).toHaveLength(4);
    expect(c.level()).toBe(1);
  });

  it('mazes: both mazes of a sitting are one round, in each row', () => {
    for (const row of [1, 2, 3]) {
      const c = child('calm', 'mazes', 'calm-maze');
      const squares = playMazes(c, row);
      expect(squares).toBeGreaterThanOrEqual(12);
      expect(c.rounds(), `row ${row}, ${squares} squares`).toEqual(['first']);
      expect(c.level()).toBe(0);
    }
  });

  it('pattern quilt: a whole quilt is one round at each level', () => {
    QUILT_LEVELS.forEach((_, level) => {
      const c = child('maker', 'pattern-quilt', 'pattern-quilt');
      const taps = playQuilt(c, level);
      expect(taps).toBe([16, 16, 18][level]);
      expect(c.rounds(), `level ${level + 1}`).toEqual(['first']);
    });
  });

  it('pattern quilt: a free quilt no longer jumps a new child past the level that asks something', () => {
    const c = child('maker', 'pattern-quilt', 'pattern-quilt');
    playQuilt(c, 0);
    expect(c.level()).toBe(0);
    for (let i = 0; i < 3; i++) playQuilt(c, 0);
    expect(c.level()).toBe(1);
  });

  it('tap to color: a finished page is one round, in each row', () => {
    for (const row of [1, 2, 3]) {
      const c = child('calm', 'coloring', 'calm-coloring');
      playColoring(c, row);
      expect(c.rounds(), `row ${row}`).toEqual(['first']);
    }
  });

  it('decorate the tree: 3 ornaments (Easy) and 5 (Hard) are each one round', () => {
    for (const mode of ['easy', 'hard'] as const) {
      const c = child('christmas', 'tree', 'decorate');
      expect(playTree(c, mode)).toBe(DECORATE[mode].spots);
      expect(c.rounds(), mode).toEqual(['first']);
    }
  });

  it('decorate the tree: one clean tree leaves her on Easy; four clean trees reach Hard', () => {
    const c = child('christmas', 'tree', 'decorate');
    playTree(c, 'easy');
    expect(c.level()).toBe(0);
    for (let i = 0; i < 3; i++) playTree(c, 'easy');
    expect(c.level()).toBe(1);
  });

  it('a sitting she leaves before the end writes nothing', () => {
    const c = child('calm', 'jigsaw', 'jigsaw');
    c.open();
    const j = new Jigsaw('easy', seededRng(3), JIGSAW_LEVELS[1]);
    for (const p of j.pieces.slice(0, 5)) {
      const h = j.home(p.id);
      c.note(j.drop(p.id, h.x, h.y));
    }
    c.note(j.drop(j.left[0].id, JIGSAW_BOARD.x + 1, JIGSAW_BOARD.y + 1));
    expect(c.rounds()).toEqual([]);
  });
});

describe('what the one round says', () => {
  it('wrong tries allowed: a quarter of the pieces, and never fewer than one', () => {
    expect([3, 4, 5, 9, 12, 16, 33].map(wrongTriesAllowed)).toEqual([1, 1, 1, 2, 3, 4, 8]);
  });

  it('"first" up to the allowance, "glow" when the wrong tries are more than half the pieces, "hint" between', () => {
    const by = (pieces: number) => Array.from({ length: pieces + 2 }, (_, wrong) => puzzleRound(wrong, pieces));
    expect(by(4)).toEqual(['first', 'first', 'hint', 'glow', 'glow', 'glow']);
    expect(by(9).slice(0, 7)).toEqual(['first', 'first', 'first', 'hint', 'hint', 'glow', 'glow']);
    expect(by(16).slice(3, 11)).toEqual(['first', 'first', 'hint', 'hint', 'hint', 'hint', 'glow', 'glow']);
    // Three ornaments: one slip is still "first"; two wrong tries are already more than half.
    expect(by(3)).toEqual(['first', 'first', 'glow', 'glow', 'glow']);
    expect(by(5).slice(0, 5)).toEqual(['first', 'first', 'hint', 'glow', 'glow']);
  });

  it('a sitting with no wrong try at all writes "first", whatever its size', () => {
    for (const pieces of [1, 3, 4, 9, 16, 18, 80]) expect(puzzleRound(0, pieces)).toBe('first');
    // The free quilt, the mirror quilt and a colouring page have no wrong try to make.
    for (const level of [0, 2]) {
      const c = child('maker', 'pattern-quilt', 'pattern-quilt');
      playQuilt(c, level);
      expect(c.rounds()).toEqual(['first']);
    }
  });

  it('the wrong tries of the whole sitting are counted, not the worst piece', () => {
    // 9 pieces: two slips are within the quarter; before, one slip anywhere made the round "hint".
    const a = child('calm', 'jigsaw', 'jigsaw');
    playJigsaw(a, 1, 2);
    expect(a.rounds()).toEqual(['first']);
    const b = child('calm', 'jigsaw', 'jigsaw');
    playJigsaw(b, 1, 3);
    expect(b.rounds()).toEqual(['hint']);
    const c = child('calm', 'jigsaw', 'jigsaw');
    playJigsaw(c, 1, 5);
    expect(c.rounds()).toEqual(['glow']);
  });

  it('each game writes what its wrong tries say', () => {
    const maze = child('calm', 'mazes', 'calm-maze');
    expect(playMazes(maze, 1, 3)).toBe(12);
    playMazes(maze, 1, 4);
    playMazes(maze, 1, 7);
    expect(maze.rounds()).toEqual(['first', 'hint', 'glow']);

    const quilt = child('maker', 'pattern-quilt', 'pattern-quilt');
    playQuilt(quilt, 1, 4);
    playQuilt(quilt, 1, 5);
    playQuilt(quilt, 1, 9);
    expect(quilt.rounds()).toEqual(['first', 'hint', 'glow']);

    const tree = child('christmas', 'tree', 'decorate');
    playTree(tree, 'hard', 1);
    playTree(tree, 'hard', 2);
    playTree(tree, 'hard', 3);
    playTree(tree, 'easy', 1);
    playTree(tree, 'easy', 2);
    expect(tree.rounds()).toEqual(['first', 'hint', 'glow', 'first', 'glow']);
  });

  it('three sittings that needed a lot of help move her down, as before', () => {
    const c = child('calm', 'jigsaw', 'jigsaw');
    c.progress.setLevel('calm', 'jigsaw', 'jigsaw', 1);
    for (let i = 0; i < 3; i++) playJigsaw(c, 1, 6);
    expect(c.rounds()).toEqual(['glow', 'glow', 'glow']);
    expect(c.level()).toBe(0);
  });
});

/*
 * The arithmetic of Rule 5 (docs/audit/probes/pairs.mjs), repeated for each game's real piece
 * counts. A child places a piece right first time with chance q; the wrong tries of a sitting are
 * the pieces she did not. The bar is today's: up when 4 of the last 5 rounds were "first".
 */
describe('how fast a child moves up, by the size of the puzzle', () => {
  /** Chance of at most k wrong pieces of n. */
  function atMost(n: number, k: number, q: number): number {
    let sum = 0;
    for (let i = 0; i <= Math.min(k, n); i++) {
      let ways = 1;
      for (let j = 0; j < i; j++) ways = (ways * (n - j)) / (j + 1);
      sum += ways * (1 - q) ** i * q ** (n - i);
    }
    return sum;
  }
  /** Chance of 4 "first" among the last 5 rounds at some point within `sittings`, for a round that is "first" with chance p. */
  function upWithin(p: number, sittings: number): number {
    let states = new Map([['', 1]]);
    let up = 0;
    for (let n = 1; n <= sittings; n++) {
      const next = new Map<string, number>();
      for (const [s, pr] of states)
        for (const [bit, chance] of [['1', p], ['0', 1 - p]] as const) {
          const t = (s + bit).slice(-5);
          if ([...t].filter((ch) => ch === '1').length >= 4) up += pr * chance;
          else next.set(t, (next.get(t) ?? 0) + pr * chance);
        }
      states = next;
    }
    return up;
  }
  const up = (pieces: number, q: number, sittings = 10) => upWithin(atMost(pieces, wrongTriesAllowed(pieces), q), sittings);
  const mazeSquares = (row: number) => {
    const m = new MazeTrace('easy', seededRng(1), row);
    return m.mazes.reduce((sum, g) => sum + g.path(g.start).length - 1, 0);
  };

  /** Every level of the five games that has a wrong try to make and a level above it. */
  const LEVELS: readonly { name: string; pieces: number }[] = [
    { name: 'jigsaw level 1', pieces: JIGSAW_LEVELS[0].grid ** 2 },
    { name: 'jigsaw level 2', pieces: JIGSAW_LEVELS[1].grid ** 2 },
    { name: 'mazes row 1', pieces: mazeSquares(1) },
    { name: 'mazes row 2', pieces: mazeSquares(2) },
    { name: 'pattern quilt level 2', pieces: QUILT_LEVELS[1].size ** 2 },
  ];

  it('the real sizes are 4, 9, 12, 33 and 16 pieces; the tree on Easy has 3', () => {
    expect(LEVELS.map((l) => l.pieces)).toEqual([4, 9, 12, 33, 16]);
    expect(DECORATE.easy.spots).toBe(3);
  });

  it('a child right 8 times in 10 moves up within 10 sittings in 89 to 97 runs of 100', () => {
    const got = LEVELS.map((l) => Math.round(up(l.pieces, 0.8) * 1000) / 10);
    expect(got).toEqual([97, 89.9, 95.4, 95.8, 95.6]);
  });

  it('a child right half the time moves up within 10 sittings in 12 runs of 100 or fewer', () => {
    const got = LEVELS.map((l) => Math.round(up(l.pieces, 0.5) * 1000) / 10);
    expect(got).toEqual([11.9, 0.1, 0.1, 0, 0]);
    for (const g of got) expect(g).toBeLessThanOrEqual(12);
  });

  it('the tree on Easy is too small for the quarter to tell half-right from right: stated, not hidden', () => {
    const pct = (x: number) => Math.round(x * 1000) / 10;
    // One slip in three ornaments has to be allowed, or a child who knows her colours (8 in 10) would
    // move up in only 48 runs of 100.
    expect(pct(up(3, 0.8))).toBe(99.6);
    expect(pct(upWithin(atMost(3, 0, 0.8), 10))).toBe(47.8);
    // With it, a child right half the time moves up in 45 runs of 100: outside the 12 of the larger puzzles.
    expect(pct(up(3, 0.5))).toBe(45.2);
    // A child tapping blind among three ornaments (1 in 3) stays under the 20 in 100 of Rule 5, within 24 sittings.
    expect(pct(up(3, 1 / 3, 24))).toBe(18.2);
  });
});
