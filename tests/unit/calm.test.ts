import { describe, expect, it } from 'vitest';
import { seededRng, type Outcome } from '../../src/core/activities/rules';
import { FillPage, regionPoint, shapeBounds } from '../../src/core/activities/paint';
import { CALM_LEVELS, calmLevel } from '../../src/core/activities/calm/levels';
import { CALM_PAGES, PAGE, PAINT_COLORS, findPage } from '../../src/core/activities/calm/pages';
import { CalmColoring } from '../../src/core/activities/calm/coloring';
import { FreeDraw, strokeWidth } from '../../src/core/activities/calm/draw';
import { MazeTrace, countPaths, generateMaze } from '../../src/core/activities/calm/trace';
import { DOT_FRAME, DOT_PICTURES, DotToDot, dotLabel, minGap, picturesFor, spreadDots } from '../../src/core/activities/calm/dots';
import { CARD_FACES, MemoryMatch } from '../../src/core/activities/calm/memory';
import { MazeGrid, type Cell } from '../../src/core/activities/maze';
import { Pictures, memoryBackend, validPicture } from '../../src/core/pictures';
import * as L from '../../src/scenes/activities/calm/layout';
import { ACTIVITY_AREA, ACTIVITY_BAR } from '../../src/core/layout';

/** A pair to turn next in a pair game: the partner of the open card, or a whole pair still face down. */
function nextPair(g: { cards: readonly unknown[]; open: number[]; matched: Set<number>; partner(i: number): number }): number[] {
  if (g.open.length === 1) return [g.partner(g.open[0]!)];
  const i = g.cards.findIndex((_, j) => !g.matched.has(j));
  return i < 0 ? [] : [i, g.partner(i)];
}

const SEEDS = [1, 2, 3, 42, 1234, 99999];
const levels = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/** The shared hint ladder: the 1st and 2nd wrong tries say a hint, the 3rd also shows the answer. */
function checkLadder(first: Outcome, second: Outcome, third: Outcome): void {
  expect(first).toMatchObject({ verdict: 'wrong', hint: 'say', done: false });
  expect(second).toMatchObject({ verdict: 'wrong', hint: 'say', done: false });
  expect(third).toMatchObject({ verdict: 'wrong', hint: 'show', done: false });
}

describe('Cloud Meadow levels', () => {
  it('Easy plays level 1, Hard the last; explicit levels are clamped', () => {
    expect(calmLevel('mazes', 'easy')).toBe(CALM_LEVELS.mazes[0]);
    expect(calmLevel('mazes', 'hard')).toBe(CALM_LEVELS.mazes[2]);
    expect(calmLevel('mazes', 'easy', 2)).toBe(CALM_LEVELS.mazes[1]);
    expect(calmLevel('mazes', 'easy', 9)).toBe(CALM_LEVELS.mazes[2]);
    expect(calmLevel('free-draw', 'hard')).toBe(CALM_LEVELS['free-draw'][0]);
  });

  it('levels step down through the bands (96, 80, 64 px)', () => {
    for (const a of ['coloring', 'mazes', 'dot-to-dot', 'memory'] as const) expect(CALM_LEVELS[a].map((l) => l.target)).toEqual([96, 80, 64]);
  });
});

describe('CA-01 picture book', () => {
  it('has 20 pages, each in exactly one level, with unique part ids', () => {
    expect(CALM_PAGES).toHaveLength(20);
    const inLevels = CALM_LEVELS.coloring.flatMap((l) => l.pages);
    expect([...inLevels].sort()).toEqual(CALM_PAGES.map((p) => p.id).sort());
    for (const p of CALM_PAGES) expect(new Set(p.regions.map((r) => r.id)).size).toBe(p.regions.length);
  });

  it('every part is big enough for its level and its own tap point colors it', () => {
    CALM_LEVELS.coloring.forEach((lvl, i) => {
      const [min, max] = [[3, 6], [7, 10], [11, 16]][i];
      for (const id of lvl.pages) {
        const page = findPage(id);
        const fill = new FillPage(page.regions);
        const parts = page.regions.filter((r) => !r.preset);
        expect(parts.length, id).toBeGreaterThanOrEqual(min);
        expect(parts.length, id).toBeLessThanOrEqual(max);
        for (const r of parts) {
          const b = shapeBounds(r.shape);
          expect(Math.min(b.w, b.h), `${id}/${r.id}`).toBeGreaterThanOrEqual(lvl.target);
          const p = regionPoint(r);
          expect(fill.regionAt(p.x, p.y)?.id, `${id}/${r.id} tap point`).toBe(r.id);
          expect(p.x >= 0 && p.y >= 0 && p.x <= PAGE.w && p.y <= PAGE.h).toBe(true);
        }
      }
    });
  });

  it('a crayon first, then each first fill is a point; the last part finishes the page and the star', () => {
    const g = new CalmColoring('easy', seededRng(3));
    const parts = g.page.regions.filter((r) => !r.preset);
    const p0 = regionPoint(parts[0]);
    expect(g.tapAt(p0.x, p0.y).verdict).toBe('ignored');
    expect(g.pick('pink')).toBe(true);
    expect(g.pick('gray' as never)).toBe(false);
    const first = g.tapAt(p0.x, p0.y);
    expect(first).toMatchObject({ verdict: 'right', result: 'first', pageDone: false });
    expect(g.points).toBe(1);
    expect(g.tapAt(p0.x, p0.y).verdict).toBe('ignored');
    g.pick('blue');
    expect(g.tapAt(p0.x, p0.y)).toMatchObject({ verdict: 'right', result: 'recolor' });
    expect(g.points).toBe(1);
    expect(g.tapAt(-50, -50).verdict).toBe('ignored');
    let last: ReturnType<CalmColoring['tapAt']> | undefined;
    for (const r of parts.slice(1)) {
      const p = regionPoint(r);
      last = g.tapAt(p.x, p.y);
    }
    expect(last).toMatchObject({ verdict: 'right', done: true, pageDone: true });
    expect(g.points).toBe(parts.length);
    expect(g.snapshot().page).toBe(g.page.id);
    expect(Object.keys(g.snapshot().fills)).toHaveLength(g.page.regions.length);
  });

  it('there are no wrong answers in coloring', () => {
    const g = new CalmColoring('hard', seededRng(1));
    g.pick('red');
    for (let x = 0; x <= PAGE.w; x += 50) for (let y = 0; y <= PAGE.h; y += 50) expect(g.tapAt(x, y).verdict).not.toBe('wrong');
  });

  it('pages turn round the book and keep their own colors; each level shuffles from the seed', () => {
    const g = new CalmColoring('easy', seededRng(5));
    const firstPage = g.page.id;
    g.pick('green');
    const r = g.page.regions.find((x) => !x.preset)!;
    g.tapAt(regionPoint(r).x, regionPoint(r).y);
    g.turn(1);
    expect(g.page.id).not.toBe(firstPage);
    expect(g.paint.fills.size).toBe(g.page.regions.filter((x) => x.preset).length);
    g.turn(-1);
    expect(g.page.id).toBe(firstPage);
    expect(g.paint.fills.get(r.id)).toBe('green');
    g.turn(-1);
    expect(g.index).toBe(g.pages.length - 1);
    for (const lvl of levels(3)) {
      const ids = new CalmColoring('easy', seededRng(9), lvl).pages.map((p) => p.id);
      expect(ids).toEqual(new CalmColoring('easy', seededRng(9), lvl).pages.map((p) => p.id));
      expect([...ids].sort()).toEqual([...CALM_LEVELS.coloring[lvl - 1].pages].sort());
    }
  });

  it('has ten crayons', () => {
    expect(PAINT_COLORS).toHaveLength(10);
  });
});

describe('CA-02 free draw', () => {
  it('pressure changes width only with a pen', () => {
    expect(strokeWidth(18, 'touch', 0.1)).toBe(18);
    expect(strokeWidth(18, 'mouse', 1)).toBe(18);
    expect(strokeWidth(18, 'pen', 0)).toBe(18);
    expect(strokeWidth(18, 'pen', 0.1)).toBe(11);
    expect(strokeWidth(18, 'pen', 1)).toBe(27);
    expect(strokeWidth(18, 'pen', 5)).toBe(27);
  });

  it('draws strokes, stamps and eraser marks; undo takes the last off', () => {
    const d = new FreeDraw('easy');
    expect(d.sizes).toEqual([8, 18, 34]);
    d.pickSize(34);
    d.pickColor('purple');
    const m = d.down(400, 300, 'touch')!;
    expect(d.move(401, 300, 'touch')).toBe(false); // too close
    expect(d.move(420, 310, 'touch')).toBe(true);
    d.up();
    expect(m).toMatchObject({ kind: 'stroke', tool: 'crayon', color: 'purple', points: [400, 300, 420, 310], widths: [34, 34] });
    d.pickBrush('eraser');
    expect(d.down(410, 305, 'pen', 1)).toMatchObject({ tool: 'eraser', color: 'white', widths: [51] });
    d.up();
    d.pickStamp('star');
    expect(d.down(600, 500, 'mouse')).toMatchObject({ kind: 'stamp', tool: 'star' });
    expect(d.move(650, 500, 'mouse')).toBe(false);
    expect(d.marks).toHaveLength(3);
    expect(d.undo()?.kind).toBe('stamp');
    expect(d.marks).toHaveLength(2);
  });

  it('clear asks first, then clears only on yes', () => {
    const d = new FreeDraw('easy');
    expect(d.askClear()).toBe(false);
    d.down(400, 300, 'touch');
    d.up();
    expect(d.askClear()).toBe(true);
    expect(d.down(500, 300, 'touch')).toBeNull();
    d.cancelClear();
    expect(d.marks).toHaveLength(1);
    d.askClear();
    d.confirmClear();
    expect(d.marks).toHaveLength(0);
    expect(d.asking).toBe(false);
  });

  it('all done needs a drawing (eraser alone is not one), then earns the star once', () => {
    const d = new FreeDraw('easy');
    expect(d.finish().verdict).toBe('ignored');
    d.pickBrush('eraser');
    d.down(400, 300, 'touch');
    d.up();
    expect(d.finish().verdict).toBe('ignored');
    d.pickBrush('glitter');
    d.down(400, 300, 'touch');
    d.up();
    expect(d.finish()).toMatchObject({ verdict: 'right', done: true });
    expect(d.finish().done).toBe(false);
    expect(d.snapshot().marks).toHaveLength(2);
  });

  it('strokes and the paper have limits', () => {
    const d = new FreeDraw('easy');
    d.down(0, 0, 'touch');
    for (let i = 1; i < 2000; i++) d.move(i * 4, 0, 'touch');
    expect(d.marks[0].points.length / 2).toBe(d.config.maxPoints);
    d.up();
    for (let i = 0; i < 400; i++) {
      d.down(i, i, 'touch');
      d.up();
    }
    expect(d.marks).toHaveLength(d.config.maxMarks);
    expect(d.down(1, 1, 'touch')).toBeNull();
  });
});

/** Walk the maze's own path, one cell at a time. */
function solve(g: MazeTrace): Outcome[] {
  return g.grid.path(g.end).slice(1).map((c) => g.enter(c));
}

describe('CA-03 mazes', () => {
  it('generated mazes always have exactly one path, from the seed', () => {
    for (const seed of SEEDS) {
      const lines = generateMaze(seededRng(seed), 15, 7);
      expect(lines).toEqual(generateMaze(seededRng(seed), 15, 7));
      const grid = new MazeGrid(lines);
      expect(countPaths(grid, 5)).toBe(1);
      expect(grid.path(grid.start).length).toBeGreaterThan(1);
    }
    expect(() => generateMaze(seededRng(1), 14, 7)).toThrow();
  });

  it('hand-drawn mazes have exactly one path; L1 wide paths with one turn, L2 several turns', () => {
    const turns = (p: Cell[]) => p.slice(2).filter((c, i) => c.col - p[i + 1].col !== p[i + 1].col - p[i].col || c.row - p[i + 1].row !== p[i + 1].row - p[i].row).length;
    for (const [lvl, min, max] of [
      [0, 1, 1],
      [1, 3, 99],
    ] as const) {
      const c = CALM_LEVELS.mazes[lvl];
      for (const m of ('mazes' in c ? c.mazes : undefined) ?? []) {
        const grid = new MazeGrid(m);
        expect(countPaths(grid, 5)).toBe(1);
        const t = turns(grid.path(grid.start));
        expect(t).toBeGreaterThanOrEqual(min);
        expect(t).toBeLessThanOrEqual(max);
      }
    }
  });

  it('the line grows along the path; the last maze earns the star', () => {
    for (const lvl of levels(3)) {
      const g = new MazeTrace('easy', seededRng(7), lvl);
      for (let r = 0; r < g.mazes.length; r++) {
        const outs = solve(g);
        expect(outs.every((o) => o.verdict === 'right')).toBe(true);
        expect(g.atGoal).toBe(true);
        expect(outs[outs.length - 1].done).toBe(r === g.mazes.length - 1);
        expect(g.enter(g.grid.start).verdict).toBe('ignored');
        g.nextMaze();
      }
      expect(g.done).toBe(true);
      expect(g.nextMaze()).toBe(false);
    }
  });

  it('a wall stops the line gently: hint twice, then the next cell glows on the third; going back shrinks the line', () => {
    const g = new MazeTrace('easy', seededRng(1));
    const start = g.grid.start;
    const wall = [{ col: start.col, row: start.row + 1 }, { col: start.col + 1, row: start.row }].find((c) => g.grid.inside(c) && !g.grid.open(c))!;
    checkLadder(g.enter(wall), g.enter(g.grid.goal), g.enter(wall));
    expect(g.line).toHaveLength(1);
    expect(g.points).toBe(0);
    expect(g.nextStep).toEqual(g.grid.path(start)[1]);
    expect(g.enter(g.nextStep!)).toMatchObject({ verdict: 'right' });
    expect(g.line).toHaveLength(2);
    expect(g.enter(start).verdict).toBe('ignored');
    expect(g.line).toHaveLength(1);
    expect(g.enter({ col: -1, row: 0 }).verdict).toBe('ignored');
    expect(g.points).toBe(1);
  });
});

describe('CA-04 dot to dot', () => {
  it('labels count by ones, by twos, or letters', () => {
    expect([0, 9].map((i) => dotLabel('ones', i))).toEqual(['1', '10']);
    expect([0, 9].map((i) => dotLabel('twos', i))).toEqual(['2', '20']);
    expect([0, 25].map((i) => dotLabel('letters', i))).toEqual(['a', 'z']);
  });

  it('dots spread evenly along an outline, inside the frame', () => {
    const sq = [0, 0, 400, 0, 400, 400, 0, 400];
    expect(spreadDots(sq, 4)).toEqual([
      { x: 0, y: 0 },
      { x: 400, y: 0 },
      { x: 400, y: 400 },
      { x: 0, y: 400 },
    ]);
    for (const p of DOT_PICTURES)
      for (const d of spreadDots(p.outline, 26)) {
        expect(d.x >= 0 && d.x <= DOT_FRAME.w && d.y >= 0 && d.y <= DOT_FRAME.h, p.id).toBe(true);
      }
  });

  it('every level round has pictures whose dots fit its touch size', () => {
    for (const lvl of CALM_LEVELS['dot-to-dot']) for (const r of lvl.rounds) expect(picturesFor(r.dots, lvl.target).length, `${r.dots} @ ${lvl.target}`).toBeGreaterThan(0);
  });

  it('each level makes its rounds from the seed (L1 1-10, L2 1-20, L3 by twos then letters)', () => {
    const sizes = [[10, 10], [20, 20], [10, 26]];
    for (const lvl of levels(3))
      for (const seed of SEEDS) {
        const g = new DotToDot('easy', seededRng(seed), lvl);
        expect(g.rounds.map((r) => r.dots.length)).toEqual(sizes[lvl - 1]);
        expect(g.rounds.map((r) => r.picture.id)).toEqual(new DotToDot('easy', seededRng(seed), lvl).rounds.map((r) => r.picture.id));
        for (const r of g.rounds) expect(minGap(r.dots)).toBeGreaterThanOrEqual(CALM_LEVELS['dot-to-dot'][lvl - 1].target + 24);
      }
    expect(new DotToDot('hard', seededRng(1)).rounds.map((r) => r.labels)).toEqual(['twos', 'letters']);
  });

  it('the next dot joins; another dot gets a hint twice, then the next dot glows on the third; the last picture earns the star', () => {
    const g = new DotToDot('easy', seededRng(2));
    checkLadder(g.tap(3), g.tap(5), g.tap(7));
    expect(g.next).toBe(0);
    expect(g.tap(0)).toMatchObject({ verdict: 'right', roundDone: false, done: false });
    expect(g.tap(0).verdict).toBe('ignored');
    expect(g.tap(99).verdict).toBe('ignored');
    let out: Outcome | undefined;
    for (let r = 0; r < g.rounds.length; r++) {
      while (!g.pictureDone) {
        out = g.tap(g.next);
        // Only the dot that closes the picture ends the round.
        expect(out.roundDone).toBe(g.pictureDone);
      }
      expect(out!.done).toBe(r === g.rounds.length - 1);
      g.nextRound();
    }
    expect(g.done).toBe(true);
    expect(g.points).toBe(20);
  });
});

describe('CA-09 memory match', () => {
  it('layouts are seeded and solvable: every face on exactly two cards (6, 12, 16)', () => {
    for (const lvl of levels(3))
      for (const seed of SEEDS) {
        const g = new MemoryMatch('easy', seededRng(seed), lvl);
        expect(g.cards).toHaveLength([6, 12, 16][lvl - 1]);
        expect(g.cards).toEqual(new MemoryMatch('easy', seededRng(seed), lvl).cards);
        for (const f of new Set(g.cards)) expect(g.cards.filter((c) => c === f)).toHaveLength(2);
        expect(g.cols * g.rows).toBeGreaterThanOrEqual(g.cards.length);
      }
    expect(new Set(CARD_FACES).size).toBe(CARD_FACES.length);
  });

  it('a pair is a point; a miss is not judged and never a hint, however many; the last pair earns the star', () => {
    const g = new MemoryMatch('easy', seededRng(4));
    const a = 0;
    const miss = g.cards.findIndex((f) => f !== g.cards[a]);
    expect(g.press(a).out.verdict).toBe('ignored');
    expect(g.faceUp(a)).toBe(true);
    expect(g.press(a).out.verdict).toBe('ignored');
    // Before t-118 a miss was a wrong try: a hint line twice, and from the third the partner glowed.
    for (let m = 1; m <= 5; m++) {
      if (m > 1) expect(g.press(a)).toMatchObject({ kind: 'first', help: null });
      expect(g.press(miss)).toMatchObject({ kind: 'miss', help: null, out: { verdict: 'ignored', hint: 'none' } });
      expect(g.missShowing).toBe(true);
      // One of the two showing does nothing.
      expect(g.press(a).out.verdict).toBe('ignored');
      expect(g.open).toEqual([a, miss]);
      g.hideMiss();
      expect(g.faceUp(a)).toBe(false);
      expect(g.board.misses).toBe(m);
    }
    expect(g.hints.tries).toBe(0);
    expect(g.points).toBe(0);
    // A third card while two show: they flip back at once and it is the first card of a new turn.
    g.press(a);
    g.press(miss);
    const third = g.cards.findIndex((_, i) => i !== a && i !== miss);
    expect(g.press(third)).toMatchObject({ kind: 'first', closed: [a, miss] });
    expect(g.open).toEqual([third]);
    expect(nextPair(g)).toEqual([g.partner(third)]);
    expect(g.press(g.partner(third)).out).toMatchObject({ verdict: 'right', done: false });
    expect(g.board.misses).toBe(0);
    let out: Outcome | undefined;
    while (!g.done) {
      const [i, j] = nextPair(g);
      g.press(i);
      out = g.press(j).out;
    }
    expect(out!.done).toBe(true);
    expect(g.points).toBe(3);
    // Over: a press does nothing.
    expect(g.press(0).kind).toBe('none');
  });
});

describe('Cloud Meadow saves pictures on the device only', () => {
  it('a coloring page and a drawing go into My pictures with their paint, and read back', async () => {
    const pictures = new Pictures(memoryBackend(), () => 1000);
    const c = new CalmColoring('easy', seededRng(1));
    c.pick('red');
    const r = c.page.regions.find((x) => !x.preset)!;
    c.tapAt(regionPoint(r).x, regionPoint(r).y);
    const saved = await pictures.save('calm/coloring', { name: c.page.name }, [], c.snapshot());
    expect(saved.ok).toBe(true);
    const d = new FreeDraw('easy');
    d.down(400, 300, 'pen', 0.5);
    d.move(450, 320, 'pen', 0.9);
    d.up();
    await pictures.save('calm/free-draw', {}, [], d.snapshot());
    const all = await pictures.list();
    expect(all).toHaveLength(2);
    expect(all.find((p) => p.activity === 'calm/coloring')?.paint).toEqual({ page: c.page.id, fills: c.snapshot().fills });
    expect(all.find((p) => p.activity === 'calm/free-draw')?.paint?.marks?.[0].widths).toEqual([18, 25]);
  });

  it('broken paint data is skipped, never shown half-drawn', () => {
    const base = { id: 'a', child: 'child-1', activity: 'calm/free-draw', scene: {}, pieces: [], createdAt: 1 };
    expect(validPicture(base)).toBe(true);
    expect(validPicture({ ...base, paint: { marks: [{ kind: 'stroke', tool: 'crayon', color: 'red', widths: [8], points: [1] }] } })).toBe(false);
    expect(validPicture({ ...base, paint: { fills: { a: 3 } } })).toBe(false);
    expect(validPicture({ ...base, paint: { page: 'fish', fills: { body: 'red' } } })).toBe(true);
  });

  it('the paint modules never reach the network', async () => {
    const { readFileSync } = await import('node:fs');
    for (const f of ['pages', 'coloring', 'draw', 'trace', 'dots', 'memory', 'levels']) {
      const src = readFileSync(`src/core/activities/calm/${f}.ts`, 'utf8');
      expect(src, f).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|navigator\.|localStorage/);
    }
  });
});

describe('Cloud Meadow layout (band A targets, 96 px, 24 px apart)', () => {
  const inArea = (p: L.Pt, half: number) => p.x - half >= ACTIVITY_AREA.left && p.x + half <= ACTIVITY_AREA.right && p.y - half >= ACTIVITY_AREA.top && p.y + half <= ACTIVITY_AREA.bottom;
  const apart = (pts: L.Pt[], size: number) => {
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) expect(Math.max(Math.abs(pts[i].x - pts[j].x), Math.abs(pts[i].y - pts[j].y))).toBeGreaterThanOrEqual(size + 24);
  };

  it('coloring: crayons and page buttons in the tray, the page beside it, all inside the panel', () => {
    const tray = [...PAINT_COLORS.map((_, i) => L.crayonAt(i)), L.PAGE_PREV, L.PAGE_NEXT];
    apart(tray, L.BUTTON);
    for (const p of tray) expect(inArea(p, L.BUTTON / 2)).toBe(true);
    expect(L.PAGE_AT.x).toBeGreaterThanOrEqual(Math.max(...tray.map((p) => p.x)) + L.BUTTON / 2 + 24);
    expect(L.PAGE_AT.y).toBeGreaterThanOrEqual(ACTIVITY_AREA.top);
    expect(L.PAGE_AT.x + PAGE.w).toBeLessThanOrEqual(ACTIVITY_AREA.right);
    expect(L.PAGE_AT.y + PAGE.h).toBeLessThanOrEqual(ACTIVITY_AREA.bottom);
  });

  it('free draw: brushes, tools, trays and the are-you-sure buttons', () => {
    // The color has its own wide panel on top; brushes, size and stamps sit under it.
    const under = [0, 1, 2, 3].map(L.BRUSH_AT).concat([L.TOOL_AT.size, L.TOOL_AT.stamps]);
    apart(under, L.BUTTON);
    for (const p of under) expect(inArea(p, L.BUTTON / 2)).toBe(true);
    const panel = L.COLOR_PANEL;
    expect(panel.x - panel.w / 2).toBeGreaterThanOrEqual(ACTIVITY_AREA.left);
    expect(panel.y - panel.h / 2).toBeGreaterThanOrEqual(ACTIVITY_AREA.top);
    expect(L.PAPER.left).toBeGreaterThanOrEqual(panel.x + panel.w / 2 + 24);
    // Nothing else is on the color's row, and the tools start a clear gap below it.
    for (const p of under) expect(p.y - L.BUTTON / 2).toBeGreaterThanOrEqual(panel.y + panel.h / 2 + 24);
    expect(L.TOOL_DIVIDER_Y).toBeGreaterThan(panel.y + panel.h / 2);
    expect(L.TOOL_DIVIDER_Y).toBeLessThan(Math.min(...under.map((p) => p.y)) - L.BUTTON / 2);
    apart(Array.from({ length: 10 }, (_, i) => L.swatchAt(i)), L.BUTTON);
    for (let i = 0; i < 10; i++) expect(L.swatchAt(i).x + L.BUTTON / 2).toBeLessThanOrEqual(L.PAPER.right);
    apart([L.CLEAR_NO, L.CLEAR_YES], L.CLEAR_BUTTON);
    const bar = [L.TOOL_AT.undo, L.CLEAR_AT, L.DONE_AT, ACTIVITY_BAR.guide, ACTIVITY_BAR.easy, ACTIVITY_BAR.hard, ACTIVITY_BAR.close];
    apart(bar, 64);
    // Undo, clear and done are full-size buttons side by side.
    apart([L.TOOL_AT.undo, L.CLEAR_AT, L.DONE_AT], L.BUTTON);
  });

  it('mazes fit the panel with cells of the level size', () => {
    for (const lvl of levels(3)) {
      const g = new MazeTrace('easy', seededRng(1), lvl);
      const cell = g.config.cell;
      expect(cell).toBeGreaterThanOrEqual(g.config.target);
      for (const m of g.mazes) {
        const o = L.mazeOrigin(m.cols, m.rows, cell);
        expect(inArea({ x: o.x, y: o.y }, 0) && inArea({ x: o.x + m.cols * cell, y: o.y + m.rows * cell }, 0)).toBe(true);
        expect(L.cellAt(L.cellCenter(m.goal, o, cell), o, cell)).toEqual(m.goal);
      }
    }
  });

  it('dots stay inside the panel at every level', () => {
    for (const lvl of levels(3))
      for (const seed of SEEDS) {
        const g = new DotToDot('easy', seededRng(seed), lvl);
        for (const r of g.rounds) for (const d of r.dots) expect(inArea(L.dotToScreen(d), g.config.target / 2)).toBe(true);
      }
  });

  it('memory cards are big enough and inside the panel', () => {
    for (const lvl of levels(3)) {
      const g = new MemoryMatch('easy', seededRng(1), lvl);
      const s = L.cardSize(g.cols, g.rows);
      expect(Math.min(s.width, s.height)).toBeGreaterThanOrEqual(g.config.target);
      const pts = g.cards.map((_, i) => L.cardAt(i, g.cols, g.rows));
      for (const p of pts) expect(inArea({ x: p.x - s.width / 2, y: p.y - s.height / 2 }, 0) && inArea({ x: p.x + s.width / 2, y: p.y + s.height / 2 }, 0)).toBe(true);
      apart(pts, Math.min(s.width, s.height));
    }
  });
  it('music pond: xylophone bars, listen buttons, drum, pictures and the balloon fit the panel, 24 px apart', () => {
    const bars = Array.from({ length: 8 }, (_, i) => L.barAt(i));
    for (const [i, b] of bars.entries()) {
      expect(L.XYLO.width).toBeGreaterThanOrEqual(L.BUTTON);
      expect(barHeightOk(b, L.barHeight(i))).toBe(true);
    }
    apart(bars, L.XYLO.width);
    // The listen button sits clear above the tallest bar.
    expect(L.barAt(0).y - L.barHeight(0) / 2).toBeGreaterThanOrEqual(L.XYLO_LISTEN.y + L.BUTTON / 2 + 24);
    expect(inArea(L.XYLO_LISTEN, L.BUTTON / 2)).toBe(true);
    for (const n of [2, 4]) {
      const row = Array.from({ length: n }, (_, i) => L.choiceAt(i, n));
      apart(row, L.CHOICE);
      for (const p of row) expect(inArea(p, L.CHOICE / 2)).toBe(true);
      expect(row[0].y - L.CHOICE / 2).toBeGreaterThanOrEqual(L.SPEAKER_AT.y + L.SPEAKER / 2 + 24);
    }
    expect(inArea(L.SPEAKER_AT, L.SPEAKER / 2)).toBe(true);
    expect(inArea(L.DRUM_AT, L.DRUM_R)).toBe(true);
    expect(inArea(L.RHYTHM_LISTEN, L.BUTTON / 2)).toBe(true);
    expect(L.DRUM_AT.y - L.DRUM_R).toBeGreaterThanOrEqual(L.RHYTHM_LISTEN.y + L.BUTTON / 2 + 24);
    expect(inArea(L.BALLOON_AT, L.BALLOON.big)).toBe(true);
    expect(L.breathDotAt(0, 10).y).toBeGreaterThan(L.BALLOON_AT.y + L.BALLOON.big + 24);
    for (const i of [0, 9]) expect(inArea(L.breathDotAt(i, 10), 14)).toBe(true);
    for (const i of [0, 4]) expect(inArea(L.beatDotAt(i, 5), 20)).toBe(true);
  });
  const barHeightOk = (b: L.Pt, h: number) => h >= L.BUTTON * 2 && inArea({ x: b.x, y: b.y }, 0) && b.y - h / 2 >= ACTIVITY_AREA.top && b.y + h / 2 <= ACTIVITY_AREA.bottom && b.x - L.XYLO.width / 2 >= ACTIVITY_AREA.left && b.x + L.XYLO.width / 2 <= ACTIVITY_AREA.right;
});
