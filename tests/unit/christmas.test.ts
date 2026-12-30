import { describe, expect, it } from 'vitest';
import { HintLadder, seededRng, WRONGS_BEFORE_SHOW, XMAS_COLORS, type XmasColor } from '../../src/core/activities/rules';
import { DecorateGame, DECORATE } from '../../src/core/activities/decorate';
import { COUNT, CountGame } from '../../src/core/activities/count';
import { PRESENTS, PresentsGame, samePresent } from '../../src/core/activities/presents';
import { adjacent, MazeGame, MazeGrid, MAZES, sameCell } from '../../src/core/activities/maze';
import { ColoringGame, CRAYONS, PAGES, regionPoint, shapeContains } from '../../src/core/activities/coloring';
import { contentOf, MODES } from '../../src/core/progress';

const SEEDS = [1, 2, 3, 42, 1234, 99999];

describe('hint ladder (shared by every activity)', () => {
  it('the first and second wrong say a hint, the third and later also show the answer; reset starts over', () => {
    expect(WRONGS_BEFORE_SHOW).toBe(3);
    const h = new HintLadder();
    expect(h.wrong()).toBe('say');
    expect(h.wrong()).toBe('say');
    expect(h.tries).toBe(2);
    expect(h.wrong()).toBe('show');
    expect(h.wrong()).toBe('show');
    h.reset();
    expect(h.tries).toBe(0);
    expect(h.wrong()).toBe('say');
    expect(h.wrong()).toBe('say');
    expect(h.wrong()).toBe('show');
  });
});

describe('decorate the tree', () => {
  it.each(MODES)('%s: right color hops on, earns a point, and the next spot glows', (mode) => {
    const g = new DecorateGame(mode, seededRng(7));
    const first = g.target!;
    const out = g.choose(first);
    expect(out).toMatchObject({ verdict: 'right', hint: 'none', roundDone: true, done: false });
    expect(g.points).toBe(1);
    expect(g.current).toBe(1);
  });

  // The same in every way of playing (Play too): a hint twice, then show-me on the third wrong try.
  it.each(MODES)('%s: wrong color gets a gentle hint twice, then show-me on the third, and costs nothing', (mode) => {
    const g = new DecorateGame(mode, seededRng(7));
    const wrong = g.tray.find((c) => c !== g.target)!;
    expect(g.choose(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say', done: false });
    expect(g.choose(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say', done: false });
    expect(g.choose(wrong)).toMatchObject({ verdict: 'wrong', hint: 'show', done: false });
    expect(g.points).toBe(0);
    expect(g.current).toBe(0);
    // A right answer after hints still counts, and the next spot starts with a fresh ladder.
    g.choose(g.target!);
    expect(g.points).toBe(1);
    const next = g.tray.find((c) => c !== g.target)!;
    expect(g.choose(next).hint).toBe('say');
    expect(g.choose(next).hint).toBe('say');
    expect(g.choose(next).hint).toBe('show');
  });

  it.each(MODES)('%s: filling every spot finishes it with a star', (mode) => {
    for (const seed of SEEDS) {
      const g = new DecorateGame(mode, seededRng(seed));
      expect(g.spots).toHaveLength(contentOf(DECORATE, mode).spots);
      expect(g.tray).toHaveLength(contentOf(DECORATE, mode).tray);
      for (const c of g.spots) expect(g.tray).toContain(c);
      let last;
      for (let i = 0; i < g.spots.length; i++) last = g.choose(g.target!);
      expect(last!.done).toBe(true);
      expect(g.star).toBe(true);
      expect(g.points).toBe(contentOf(DECORATE, mode).spots);
      expect(g.choose(g.tray[0]).verdict).toBe('ignored');
    }
  });

  it('Easy shows the color on the ring; Hard only says it', () => {
    expect(new DecorateGame('easy', seededRng(1)).ringShowsColor).toBe(true);
    expect(new DecorateGame('hard', seededRng(1)).ringShowsColor).toBe(false);
  });

  it('a color not in the tray is ignored', () => {
    const g = new DecorateGame('easy', seededRng(3));
    const missing = XMAS_COLORS.find((c) => !g.tray.includes(c)) as XmasColor;
    expect(g.choose(missing).verdict).toBe('ignored');
  });
});

describe('count the ornaments', () => {
  it.each(MODES)('%s: rounds stay in range with the answer among distinct choices', (mode) => {
    const c = contentOf(COUNT, mode);
    for (const seed of SEEDS) {
      const g = new CountGame(mode, seededRng(seed));
      expect(g.rounds).toHaveLength(c.rounds);
      expect(new Set(g.rounds.map((r) => r.n)).size).toBe(c.rounds);
      for (const r of g.rounds) {
        expect(r.n).toBeGreaterThanOrEqual(c.min);
        expect(r.n).toBeLessThanOrEqual(c.max);
        expect(r.choices).toHaveLength(c.choices);
        expect(new Set(r.choices).size).toBe(c.choices);
        expect(r.choices).toContain(r.n);
        expect([...r.choices].sort((a, b) => a - b)).toEqual(r.choices);
        for (const k of r.choices) expect(k >= c.min && k <= c.max).toBe(true);
      }
    }
  });

  it('right number earns a point and moves on; wrong number hints twice, shows on the third, and stays', () => {
    const g = new CountGame('easy', seededRng(5));
    const r = g.current!;
    const wrong = r.choices.find((k) => k !== r.n)!;
    expect(g.answer(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.answer(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.answer(wrong)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.round).toBe(0);
    expect(g.points).toBe(0);
    expect(g.answer(r.n)).toMatchObject({ verdict: 'right', roundDone: true, done: false });
    expect(g.points).toBe(1);
    expect(g.round).toBe(1);
  });

  it.each(MODES)('%s: every round right gives the star', (mode) => {
    const g = new CountGame(mode, seededRng(11));
    let out;
    while (g.current) out = g.answer(g.current.n);
    expect(out!.done).toBe(true);
    expect(g.star).toBe(true);
    expect(g.points).toBe(contentOf(COUNT, mode).rounds);
    expect(g.answer(1).verdict).toBe('ignored');
  });

  it('Easy shows dots under the numbers; Hard does not', () => {
    expect(new CountGame('easy', seededRng(1)).showDots).toBe(true);
    expect(new CountGame('hard', seededRng(1)).showDots).toBe(false);
  });

  it('a number that is not a button is ignored', () => {
    const g = new CountGame('easy', seededRng(1));
    expect(g.answer(99).verdict).toBe('ignored');
  });
});

describe('match the presents', () => {
  it.each(MODES)('%s: each round has exactly one twin of the target', (mode) => {
    for (const seed of SEEDS) {
      const g = new PresentsGame(mode, seededRng(seed));
      expect(g.rounds).toHaveLength(contentOf(PRESENTS, mode).rounds);
      for (const r of g.rounds) {
        expect(r.choices).toHaveLength(contentOf(PRESENTS, mode).choices);
        expect(r.choices.filter((p) => samePresent(p, r.target))).toHaveLength(1);
      }
    }
  });

  it('Easy: all bows gold, papers differ, so color alone decides', () => {
    const g = new PresentsGame('easy', seededRng(4));
    for (const r of g.rounds) {
      expect(r.choices.every((p) => p.bow === 'gold')).toBe(true);
      expect(new Set(r.choices.map((p) => p.paper)).size).toBe(r.choices.length);
    }
  });

  it('Hard: decoys share the paper or the bow, so both must be checked', () => {
    for (const seed of SEEDS) {
      const g = new PresentsGame('hard', seededRng(seed));
      for (const r of g.rounds) {
        const decoys = r.choices.filter((p) => !samePresent(p, r.target));
        expect(decoys.some((p) => p.paper === r.target.paper)).toBe(true);
        expect(decoys.some((p) => p.bow === r.target.bow)).toBe(true);
      }
    }
  });

  it('wrong pick hints at what differs (paper or bow); right pick earns a point', () => {
    const g = new PresentsGame('hard', seededRng(8));
    const r = g.current!;
    const samePaper = r.choices.findIndex((p) => p.paper === r.target.paper && p.bow !== r.target.bow);
    const sameBow = r.choices.findIndex((p) => p.bow === r.target.bow && p.paper !== r.target.paper);
    expect(g.pick(samePaper)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.lastMismatch).toBe('bow');
    expect(g.pick(sameBow)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.lastMismatch).toBe('paper');
    // The third wrong pick also shows the answer, and still says what differs.
    expect(g.pick(samePaper)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.lastMismatch).toBe('bow');
    expect(g.round).toBe(0);
    expect(g.points).toBe(0);
    expect(g.pick(g.answerIndex)).toMatchObject({ verdict: 'right', roundDone: true });
    expect(g.points).toBe(1);
    expect(g.round).toBe(1);
  });

  it.each(MODES)('%s: matching every present gives the star', (mode) => {
    const g = new PresentsGame(mode, seededRng(21));
    let out;
    while (g.current) out = g.pick(g.answerIndex);
    expect(out!.done).toBe(true);
    expect(g.star).toBe(true);
    expect(g.points).toBe(contentOf(PRESENTS, mode).rounds);
    expect(g.pick(0).verdict).toBe('ignored');
  });
});

describe('snowy maze', () => {
  it.each(MODES)('%s maze is rectangular and the present can be reached', (mode) => {
    const grid = new MazeGrid(contentOf(MAZES, mode));
    const path = grid.path(grid.start);
    expect(path.length).toBeGreaterThan(2);
    expect(sameCell(path[0], grid.start)).toBe(true);
    expect(sameCell(path.at(-1)!, grid.goal)).toBe(true);
    for (let i = 1; i < path.length; i++) expect(adjacent(path[i - 1], path[i])).toBe(true);
  });

  it('Hard is bigger and longer than Easy', () => {
    const e = new MazeGrid(MAZES.easy);
    const h = new MazeGrid(MAZES.hard);
    expect(h.cols * h.rows).toBeGreaterThan(e.cols * e.rows);
    expect(h.path(h.start).length).toBeGreaterThan(e.path(e.start).length);
  });

  it('a snowy square next to the sled is a right step and earns a point', () => {
    const g = new MazeGame('easy');
    expect(g.step({ col: 1, row: 0 })).toMatchObject({ verdict: 'right', done: false });
    expect(g.pos).toEqual({ col: 1, row: 0 });
    expect(g.points).toBe(1);
    // Going back is allowed.
    expect(g.step({ col: 0, row: 0 }).verdict).toBe('right');
  });

  it('a fir tree or a square too far away is wrong: hint twice, then show the next step on the third', () => {
    const g = new MazeGame('easy');
    expect(g.step({ col: 0, row: 1 })).toMatchObject({ verdict: 'wrong', hint: 'say' }); // fir tree
    expect(g.step({ col: 3, row: 0 })).toMatchObject({ verdict: 'wrong', hint: 'say' }); // too far
    expect(g.step({ col: 0, row: 1 })).toMatchObject({ verdict: 'wrong', hint: 'show' }); // fir tree again
    expect(g.pos).toEqual({ col: 0, row: 0 });
    expect(g.points).toBe(0);
    expect(g.nextStep).toEqual({ col: 1, row: 0 });
  });

  it('own square and squares off the maze are ignored', () => {
    const g = new MazeGame('easy');
    expect(g.step({ col: 0, row: 0 }).verdict).toBe('ignored');
    expect(g.step({ col: -1, row: 0 }).verdict).toBe('ignored');
  });

  it.each(MODES)('%s: following the path reaches the present and gives the star', (mode) => {
    const g = new MazeGame(mode);
    let out;
    while (g.nextStep) out = g.step(g.nextStep);
    expect(out!.done).toBe(true);
    expect(g.star).toBe(true);
    expect(sameCell(g.pos, g.grid.goal)).toBe(true);
    expect(g.step({ col: g.pos.col - 1, row: g.pos.row }).verdict).toBe('ignored');
  });
});

describe('coloring page', () => {
  it.each(MODES)('%s: every part has a unique id and its tap point taps that part', (mode) => {
    const g = new ColoringGame(mode);
    expect(new Set(g.regions.map((r) => r.id)).size).toBe(g.regions.length);
    for (const r of g.regions) {
      const c = regionPoint(r);
      expect(shapeContains(r.shape, c.x, c.y), r.id).toBe(true);
      expect(g.regionAt(c.x, c.y)?.id, r.id).toBe(r.id);
    }
  });

  it('Hard has more, smaller parts than Easy', () => {
    expect(PAGES.hard.length).toBeGreaterThan(PAGES.easy.length);
  });

  it('tapping the picture before picking a color is wrong: hint twice, then show the crayons on the third', () => {
    const g = new ColoringGame('easy');
    const c = regionPoint(g.regions[0]);
    expect(g.tapAt(c.x, c.y)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.tapAt(c.x, c.y)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.tapAt(c.x, c.y)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.fills.size).toBe(0);
    expect(g.points).toBe(0);
  });

  it('with a color, a blank part fills and earns a point; recoloring is free play', () => {
    const g = new ColoringGame('easy');
    g.pickColor('red');
    const c = regionPoint(g.regions[0]);
    expect(g.tapAt(c.x, c.y)).toMatchObject({ verdict: 'right', done: false });
    expect(g.points).toBe(1);
    g.pickColor('blue');
    expect(g.tapAt(c.x, c.y).verdict).toBe('right');
    expect(g.fills.get(g.regions[0].id)).toBe('blue');
    expect(g.points).toBe(1);
  });

  it('tapping off the picture does nothing', () => {
    const g = new ColoringGame('hard');
    g.pickColor('red');
    expect(g.tapAt(100, 100).verdict).toBe('ignored');
  });

  it.each(MODES)('%s: coloring every part gives the star, once', (mode) => {
    const g = new ColoringGame(mode);
    g.pickColor(CRAYONS[0]);
    let out;
    for (let i = 0; i < g.regions.length && g.nextBlank; i++) {
      const c = regionPoint(g.nextBlank);
      out = g.tapAt(c.x, c.y);
    }
    expect(out!.done).toBe(true);
    expect(g.star).toBe(true);
    expect(g.points).toBe(g.regions.length);
    const c = regionPoint(g.regions[0]);
    expect(g.tapAt(c.x, c.y).done).toBe(false);
  });
});
