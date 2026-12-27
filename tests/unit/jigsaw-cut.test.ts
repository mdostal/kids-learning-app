import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import {
  Jigsaw,
  JIGSAW_BOARD,
  JIGSAW_LEVELS,
  JIGSAW_PEEK,
  JIGSAW_REST,
  JigsawCut,
  KNOB,
  LOOSE_GAP,
  peekPressCloses,
  peekTimeUp,
  SIDES,
  SNAP,
  TAB_CLEAR,
  TAB_DEPTH,
  type Pt,
  type Side,
} from '../../src/core/activities/calm/jigsaw';
import { ACTIVITY_AREA, ACTIVITY_BAR } from '../../src/core/layout';

/*
 * The jigsaw's cut (founder, 2026-12-26: "you made the jigsaw puzzle harder than any true jigsaw
 * puzzle ... by not having them actually have puzzle pieces"). Before, a piece was a plain square.
 * Now every inside edge has a knob on one piece and the matching hollow on its neighbour, and the
 * picture's own border is flat, so a corner or an edge piece is seen at a glance.
 */

const GRIDS = JIGSAW_LEVELS.map((l) => l.grid);
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const cutOf = (grid: number, seed: number): JigsawCut => new JigsawCut(grid, JIGSAW_BOARD.size / grid, seededRng(seed));
const OPPOSITE: Record<Side, Side> = { n: 's', e: 'w', s: 'n', w: 'e' };
/** The piece next to `id` across `side`, or null at the picture's border. */
function neighbour(grid: number, id: number, side: Side): number | null {
  const r = Math.floor(id / grid) + (side === 's' ? 1 : side === 'n' ? -1 : 0);
  const c = (id % grid) + (side === 'e' ? 1 : side === 'w' ? -1 : 0);
  return r < 0 || c < 0 || r >= grid || c >= grid ? null : r * grid + c;
}
const ids = (grid: number): number[] => Array.from({ length: grid * grid }, (_, i) => i);

describe("the jigsaw's cut", () => {
  it("neighbours' edges are exact opposites: a knob on one piece, the same line backwards as a hollow on the other", () => {
    for (const grid of GRIDS)
      for (const seed of SEEDS) {
        const cut = cutOf(grid, seed);
        for (const id of ids(grid))
          for (const side of SIDES) {
            const next = neighbour(grid, id, side);
            if (next === null) continue;
            const mine = cut.kind(id, side);
            const theirs = cut.kind(next, OPPOSITE[side]);
            expect([mine, theirs].sort(), `grid ${grid} seed ${seed} piece ${id} ${side}`).toEqual(['blank', 'tab']);
            // The same points, not nearly the same: placed pieces meet with no gap and no overlap.
            expect(cut.edge(next, OPPOSITE[side])).toEqual([...cut.edge(id, side)].reverse());
          }
      }
  });

  it('outside edges are flat: corner pieces have two flat sides, edge pieces one, inside pieces none', () => {
    for (const grid of GRIDS) {
      const cut = cutOf(grid, 5);
      for (const id of ids(grid)) {
        const outside = SIDES.filter((s) => neighbour(grid, id, s) === null);
        for (const side of SIDES) {
          const flat = cut.kind(id, side) === 'flat';
          expect(flat, `grid ${grid} piece ${id} ${side}`).toBe(outside.includes(side));
          // A flat side is one straight line between two corners of the cell.
          if (flat) expect(cut.edge(id, side)).toHaveLength(2);
          else expect(cut.edge(id, side).length).toBeGreaterThan(20);
        }
        const r = Math.floor(id / grid);
        const c = id % grid;
        const onBorder = [r === 0, r === grid - 1, c === 0, c === grid - 1].filter(Boolean).length;
        expect(outside).toHaveLength(onBorder);
      }
      const corners = ids(grid).filter((id) => SIDES.filter((s) => cut.kind(id, s) === 'flat').length === 2);
      expect(corners, `grid ${grid}`).toHaveLength(4);
    }
  });

  it('is the same puzzle for the same seed, another for another, and knobs point both ways', () => {
    const shape = (cut: JigsawCut) => ids(cut.grid).map((id) => cut.key(id)).join(' ');
    for (const grid of GRIDS) {
      expect(shape(cutOf(grid, 9))).toBe(shape(cutOf(grid, 9)));
      expect(cutOf(grid, 9).outline(0)).toEqual(cutOf(grid, 9).outline(0));
      expect(new Set(SEEDS.map((s) => shape(cutOf(grid, s)))).size, `grid ${grid}`).toBeGreaterThan(SEEDS.length / 2);
    }
    const kinds = new Set(SEEDS.flatMap((s) => SIDES.map((side) => cutOf(3, s).kind(4, side))));
    expect([...kinds].sort()).toEqual(['blank', 'tab']);
  });

  it('no coin flips: no two pieces of a puzzle have the same flat, knob and hollow sides in the same order (2,000 cuts a size)', () => {
    // Where a knob sits along its side differs by a few pixels at most: too little to tell two pieces
    // apart by, on a level with no faint picture. So the kinds of the four sides alone must do it.
    for (const grid of GRIDS) {
      let pairs = 0;
      const patterns = new Set<string>();
      for (let seed = 1; seed <= 2000; seed++) {
        const cut = cutOf(grid, seed);
        const seen = ids(grid).map((id) => SIDES.map((side) => cut.kind(id, side)).join());
        pairs += seen.length - new Set(seen).size;
        patterns.add(seen.join(' '));
      }
      expect(pairs, `grid ${grid}: pieces that look like another piece of their puzzle`).toBe(0);
      // Still dealt, not one fixed cut: nearly every seed of a 3 x 3 or 4 x 4 is its own puzzle (a 2 x 2 has 16 in all).
      expect(patterns.size, `grid ${grid}`).toBeGreaterThan(grid === 2 ? 12 : 1500);
    }
  });

  it("an outline goes once round the piece from its top left corner, and its box is the cell plus its knobs", () => {
    for (const grid of GRIDS) {
      const cut = cutOf(grid, 3);
      const half = cut.cell / 2;
      for (const id of ids(grid)) {
        const o = cut.outline(id);
        expect(o[0]).toEqual({ x: -half, y: -half });
        // No point twice in a row, and the four corners of the cell are on it.
        o.forEach((p, i) => expect(p, `piece ${id} point ${i}`).not.toEqual(o[(i + 1) % o.length]));
        for (const corner of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) expect(o).toContainEqual({ x: corner[0] * half, y: corner[1] * half });
        // Clockwise on screen (y down): the area by the shoelace sum is positive.
        const area = o.reduce((sum, p, i) => sum + (p.x * o[(i + 1) % o.length].y - o[(i + 1) % o.length].x * p.y), 0) / 2;
        expect(area).toBeGreaterThan(cut.cell * cut.cell * 0.8);
        const box = cut.box(id);
        const reach = (side: Side): number => (cut.kind(id, side) === 'tab' ? half + TAB_DEPTH * cut.cell : half);
        expect(box.left).toBeCloseTo(-reach('w'), 6);
        expect(box.right).toBeCloseTo(reach('e'), 6);
        expect(box.top).toBeCloseTo(-reach('n'), 6);
        expect(box.bottom).toBeCloseTo(reach('s'), 6);
      }
    }
  });

  it('a knob is a round head on a neck, not a bump: the neck is clearly narrower than the head', () => {
    expect(TAB_DEPTH).toBeCloseTo(KNOB.lift + KNOB.radius, 9);
    // Big enough to see on the smallest piece (a 4 x 4 cell is 120 px): the head is over 20 px across.
    expect(2 * KNOB.radius * (JIGSAW_BOARD.size / 4)).toBeGreaterThan(20);
    for (const seed of SEEDS.slice(0, 10)) {
      const cut = cutOf(3, seed);
      // The middle piece's east side, as (along the side, out from it) in shares of a cell.
      const out = cut.kind(4, 'e') === 'tab' ? 1 : -1;
      const pts = cut.edge(4, 'e').map((p) => ({ u: p.y / cut.cell - 1, v: (out * (p.x - 2 * cut.cell)) / cut.cell }));
      const top = pts.reduce((a, b) => (b.v > a.v ? b : a));
      expect(top.v).toBeCloseTo(TAB_DEPTH, 6);
      // The knob sits near the middle of the side, well clear of the corners.
      expect(Math.abs(top.u - 0.5)).toBeLessThanOrEqual(KNOB.shift + 1e-9);
      const head = pts.filter((p) => p.v >= KNOB.lift);
      const headWidth = Math.max(...head.map((p) => p.u)) - Math.min(...head.map((p) => p.u));
      expect(headWidth).toBeCloseTo(2 * KNOB.radius, 2);
      const left = pts.filter((p) => p.u < top.u && p.v > KNOB.fillet * 0.5 && p.v < KNOB.lift);
      const right = pts.filter((p) => p.u > top.u && p.v > KNOB.fillet * 0.5 && p.v < KNOB.lift);
      const neck = Math.min(...right.map((p) => p.u)) - Math.max(...left.map((p) => p.u));
      expect(neck).toBeLessThan(headWidth * 0.75);
      expect(neck).toBeGreaterThan(headWidth * 0.4);
      // Round: every point of the head lies on one circle.
      for (const p of head) expect(Math.hypot(p.u - top.u, p.v - KNOB.lift)).toBeCloseTo(KNOB.radius, 6);
      // Smooth: no step between two points is longer than a twelfth of the head's width.
      for (let i = 1; i < pts.length - 1; i++) {
        const step = Math.hypot(pts[i].u - pts[i - 1].u, pts[i].v - pts[i - 1].v);
        if (pts[i].v > 0 && pts[i - 1].v > 0) expect(step).toBeLessThan((2 * KNOB.radius) / 6);
      }
    }
  });

  it('a piece is picked up anywhere on its shape, knobs included, and not through its hollows', () => {
    for (const grid of GRIDS)
      for (const seed of SEEDS.slice(0, 12)) {
        const cut = cutOf(grid, seed);
        const half = cut.cell / 2;
        const out: Record<Side, Pt> = { n: { x: 0, y: -1 }, e: { x: 1, y: 0 }, s: { x: 0, y: 1 }, w: { x: -1, y: 0 } };
        for (const id of ids(grid)) {
          expect(cut.covers(id, 0, 0)).toBe(true);
          expect(cut.covers(id, half * 3, 0)).toBe(false);
          for (const side of SIDES) {
            const kind = cut.kind(id, side);
            // The knob's tip (or the hollow's bottom): the point of this side farthest from the cell's straight edge.
            const mid = cut.edge(id, side).map((p) => ({ x: p.x - ((id % grid) + 0.5) * cut.cell, y: p.y - (Math.floor(id / grid) + 0.5) * cut.cell }));
            const off = (p: Pt): number => Math.abs(p.x * out[side].x + p.y * out[side].y - half);
            const tip = mid.reduce((a, b) => (off(b) > off(a) ? b : a), mid[0]);
            const inKnob = { x: tip.x - out[side].x * KNOB.radius * cut.cell, y: tip.y - out[side].y * KNOB.radius * cut.cell };
            const inHollow = { x: tip.x + out[side].x * KNOB.radius * cut.cell, y: tip.y + out[side].y * KNOB.radius * cut.cell };
            const label = `grid ${grid} seed ${seed} piece ${id} ${side} ${kind}`;
            if (kind === 'tab') {
              expect(cut.covers(id, inKnob.x, inKnob.y), label).toBe(true);
              // Just past the knob's tip is off the piece, and inside the slack a finger gets.
              expect(cut.covers(id, tip.x + out[side].x * 5, tip.y + out[side].y * 5), label).toBe(false);
              expect(cut.covers(id, tip.x + out[side].x * 5, tip.y + out[side].y * 5, 8), label).toBe(true);
            } else if (kind === 'blank') {
              expect(cut.covers(id, inHollow.x, inHollow.y), label).toBe(false);
              // The neighbour's knob fills exactly that hollow.
              const next = neighbour(grid, id, side)!;
              const d = { x: (id % grid) - (next % grid), y: Math.floor(id / grid) - Math.floor(next / grid) };
              expect(cut.covers(next, inHollow.x + d.x * cut.cell, inHollow.y + d.y * cut.cell), label).toBe(true);
            } else {
              expect(cut.covers(id, out[side].x * (half - 2), out[side].y * (half - 2)), label).toBe(true);
              expect(cut.covers(id, out[side].x * (half + 2), out[side].y * (half + 2)), label).toBe(false);
            }
          }
        }
      }
  });

  it('the board shows every inside cut once', () => {
    for (const grid of GRIDS) {
      const cut = cutOf(grid, 2);
      const lines = cut.lines();
      expect(lines).toHaveLength(2 * grid * (grid - 1));
      for (const l of lines) {
        // A cut runs from one crossing of the grid to the next.
        for (const end of [l[0], l[l.length - 1]]) {
          expect(end.x / cut.cell).toBeCloseTo(Math.round(end.x / cut.cell), 9);
          expect(end.y / cut.cell).toBeCloseTo(Math.round(end.y / cut.cell), 9);
        }
      }
    }
  });
});

/** The nearest any corner of outline `a` comes to the line of outline `b`. */
function between(a: readonly Pt[], b: readonly Pt[]): number {
  let near = Infinity;
  for (const p of a)
    for (let i = 0; i < b.length; i++) {
      const s = b[i];
      const e = b[(i + 1) % b.length];
      const len = (e.x - s.x) ** 2 + (e.y - s.y) ** 2;
      const t = Math.max(0, Math.min(1, ((p.x - s.x) * (e.x - s.x) + (p.y - s.y) * (e.y - s.y)) / len));
      near = Math.min(near, Math.hypot(p.x - s.x - t * (e.x - s.x), p.y - s.y - t * (e.y - s.y)));
    }
  return near;
}

describe('the jigsaw with real pieces', () => {
  const game = (level: number, seed: number): Jigsaw => new Jigsaw('easy', seededRng(seed), JIGSAW_LEVELS[level]);

  it('has one cut for the board and the pieces, the same for the same seed', () => {
    JIGSAW_LEVELS.forEach((level, l) => {
      const j = game(l, 7);
      expect(j.cut.grid).toBe(level.grid);
      expect(j.cut.cell).toBe(j.cell);
      expect(ids(level.grid).map((id) => j.cut.key(id))).toEqual(ids(level.grid).map((id) => game(l, 7).cut.key(id)));
      expect(j.pieces).toEqual(game(l, 7).pieces);
    });
  });

  it('loose pieces lie clear of each other, knobs and all: no two knobs face, none reaches the board, none leaves the panel', () => {
    JIGSAW_LEVELS.forEach((_, l) => {
      for (let seed = 1; seed <= 150; seed++) {
        const j = game(l, seed);
        const k = j.looseScale;
        const boxes = j.pieces.map((p) => {
          const b = j.cut.box(p.id);
          return { id: p.id, left: p.x + b.left * k, right: p.x + b.right * k, top: p.y + b.top * k, bottom: p.y + b.bottom * k };
        });
        for (const b of boxes) {
          const label = `level ${l + 1} seed ${seed} piece ${b.id}`;
          // 24 px from the board, and inside the panel's play area.
          expect(b.left, label).toBeGreaterThanOrEqual(JIGSAW_BOARD.x + JIGSAW_BOARD.size + LOOSE_GAP);
          expect(b.right, label).toBeLessThanOrEqual(ACTIVITY_AREA.right);
          expect(b.top, label).toBeGreaterThanOrEqual(ACTIVITY_AREA.top);
          expect(b.bottom, label).toBeLessThanOrEqual(ACTIVITY_AREA.bottom);
        }
        // The shapes themselves, not their boxes: two knobs may share a corner of empty space between four pieces.
        const shapes = j.pieces.map((p) => j.cut.outline(p.id).map((o) => ({ x: p.x + o.x * k, y: p.y + o.y * k })));
        for (let a = 0; a < boxes.length; a++)
          for (let b = a + 1; b < boxes.length; b++) {
            const apart = Math.max(boxes[b].left - boxes[a].right, boxes[a].left - boxes[b].right, boxes[b].top - boxes[a].bottom, boxes[a].top - boxes[b].bottom);
            if (apart >= TAB_CLEAR) continue;
            const gap = Math.min(between(shapes[a], shapes[b]), between(shapes[b], shapes[a]));
            expect(gap, `level ${l + 1} seed ${seed} pieces ${boxes[a].id} and ${boxes[b].id}`).toBeGreaterThanOrEqual(TAB_CLEAR - 1); // a piece's place is a whole pixel
          }
      }
    });
  });

  it('still jumbles: the loose pieces are not laid out as the finished picture', () => {
    JIGSAW_LEVELS.forEach((_, l) => {
      const solved = Array.from({ length: 60 }, (_, s) => game(l, s + 1)).filter((j) => j.pieces.every((p, slot) => p.id === slot));
      expect(solved, `level ${l + 1}`).toHaveLength(0);
      const orders = new Set(Array.from({ length: 30 }, (_, s) => game(l, s + 1).pieces.map((p) => p.id).join()));
      expect(orders.size, `level ${l + 1}`).toBeGreaterThan(l === 0 ? 3 : 15);
    });
  });

  it("with a piece picked, a tap anywhere on its shape at its place is right: on its knob as the board draws it, in a corner of its place, on a neighbour's knob where it crosses its square", () => {
    JIGSAW_LEVELS.forEach((level, l) => {
      for (let seed = 1; seed <= 12; seed++) {
        const out: Record<Side, Pt> = { n: { x: 0, y: -1 }, e: { x: 1, y: 0 }, s: { x: 0, y: 1 }, w: { x: -1, y: 0 } };
        // One game to read the cut from (a seed's cut is the same every time); a fresh one for every tap.
        const read = game(l, seed);
        for (const id of ids(level.grid)) {
          const label = `level ${l + 1} seed ${seed} piece ${id}`;
          const fresh = (): Jigsaw => game(l, seed);
          const cell = read.cell;
          const h = read.home(id);
          // A corner of its own place: further than the snap distance from the middle, and still its place.
          const corner = { x: h.x + 0.44 * cell, y: h.y - 0.44 * cell };
          expect(Math.hypot(corner.x - h.x, corner.y - h.y)).toBeGreaterThan(cell * SNAP);
          expect(fresh().tap(id, corner.x, corner.y).verdict, `${label} corner`).toBe('right');
          // The middle, and anywhere within the old snap distance, as before.
          expect(fresh().tap(id, h.x + 0.3 * cell, h.y).verdict, label).toBe('right');
          for (const side of SIDES) {
            const kind = read.cut.kind(id, side);
            if (kind === 'flat') continue;
            // The middle of the knob's head (or of the hollow), which lies past the cell's edge (or inside it).
            const edge = read.cut.edge(id, side);
            const off = (p: Pt): number => Math.abs((JIGSAW_BOARD.x + p.x - h.x) * out[side].x + (JIGSAW_BOARD.y + p.y - h.y) * out[side].y - cell / 2);
            const tip = edge.reduce((a, b) => (off(b) > off(a) ? b : a), edge[0]);
            const sign = kind === 'tab' ? -1 : 1;
            const head = { x: JIGSAW_BOARD.x + tip.x + sign * out[side].x * KNOB.radius * cell, y: JIGSAW_BOARD.y + tip.y + sign * out[side].y * KNOB.radius * cell };
            if (kind === 'tab') {
              // Its own knob, drawn in the neighbour's cell: right for this piece, and a wrong try for no one.
              const j = fresh();
              expect(j.tap(id, head.x, head.y).verdict, `${label} knob ${side}`).toBe('right');
              expect(j.piece(id)).toMatchObject({ placed: true, ...h });
            } else {
              // A neighbour's knob crosses this piece's square: the square is still this piece's place.
              expect(Math.max(Math.abs(head.x - h.x), Math.abs(head.y - h.y)), `${label} hollow ${side}`).toBeLessThan(cell / 2);
              expect(fresh().tap(id, head.x, head.y).verdict, `${label} hollow ${side}`).toBe('right');
            }
          }
          // Another piece's place is still a wrong try, and a tap off the board is nothing and moves nothing.
          const other = read.home((id + 1) % (level.grid * level.grid));
          expect(fresh().tap(id, other.x, other.y).verdict, label).toBe('wrong');
          const j = fresh();
          const was = { ...j.piece(id)! };
          expect(j.tap(id, 900, 500).verdict, label).toBe('ignored');
          expect(j.piece(id)).toEqual(was);
        }
      }
    });
  });

  it("a tap is right inside the picked piece's drawn outline or its own square, and nowhere else: every point of a lattice over the board", () => {
    JIGSAW_LEVELS.forEach((level, l) => {
      for (let seed = 1; seed <= 2; seed++) {
        const j = game(l, seed);
        const cell = j.cell;
        for (const id of ids(level.grid)) {
          const h = j.home(id);
          const was = { ...j.piece(id)! };
          let right = 0;
          for (let y = JIGSAW_BOARD.y - 30; y <= JIGSAW_BOARD.y + JIGSAW_BOARD.size + 30; y += 15)
            for (let x = JIGSAW_BOARD.x - 30; x <= JIGSAW_BOARD.x + JIGSAW_BOARD.size + 30; x += 15) {
              const inSquare = Math.abs(x - h.x) <= cell / 2 && Math.abs(y - h.y) <= cell / 2;
              const want = j.cut.covers(id, x - h.x, y - h.y) || inSquare ? 'right' : j.onBoard(x, y) ? 'wrong' : 'ignored';
              const got = j.tap(id, x, y).verdict;
              if (got !== want) expect(got, `level ${l + 1} seed ${seed} piece ${id} tapped at ${x}, ${y}`).toBe(want);
              if (got === 'right') {
                right++;
                // Taken out again for the next tap (a wrong tap changes nothing a verdict depends on).
                Object.assign(j.piece(id)!, was);
              }
            }
          // The whole square and its knobs answered: more points than the square alone holds only if it has a knob.
          expect(right, `level ${l + 1} seed ${seed} piece ${id}`).toBeGreaterThanOrEqual(Math.floor(cell / 15) ** 2);
        }
      }
    });
  }, 30_000);

  it('a piece is judged where it comes to rest: moved onto its own place by the resting area, it goes in, and being moved is never a wrong try', () => {
    // The second review's two cases: let go just above the board, over its own column.
    const one = game(0, 11);
    const top = one.home(1);
    expect(one.drop(1, top.x, 245)).toMatchObject({ verdict: 'right' });
    expect(one.piece(1)).toMatchObject({ placed: true, ...top });
    const three = game(2, 11);
    const there = three.home(1);
    expect(three.drop(1, there.x, 245)).toMatchObject({ verdict: 'right' });
    expect(three.piece(1)).toMatchObject({ placed: true, ...there });
    // Everywhere: let go at every point of a lattice over the whole screen, no piece is left loose
    // within the snap of its own place, and a drop off the board is never a wrong try.
    JIGSAW_LEVELS.forEach((level, l) => {
      for (let seed = 1; seed <= 2; seed++) {
        const j = game(l, seed);
        for (const id of ids(level.grid)) {
          const h = j.home(id);
          const was = { ...j.piece(id)! };
          for (let y = 0; y <= 820; y += 53)
            for (let x = 0; x <= 1180; x += 59) {
              const out = j.drop(id, x, y);
              const p = j.piece(id)!;
              const label = `level ${l + 1} seed ${seed} piece ${id} let go at ${x}, ${y}: rests at ${p.x}, ${p.y}`;
              if (!j.onBoard(x, y)) expect(out.verdict, label).not.toBe('wrong');
              if (p.placed) expect(out.verdict, label).toBe('right');
              else expect(Math.hypot(p.x - h.x, p.y - h.y), label).toBeGreaterThan(j.cell * SNAP);
              Object.assign(p, was);
            }
        }
      }
    });
  }, 30_000);

  it('a dropped piece never rests on the bar row, on the X, on the picture button or off the screen: its whole outline stays in the resting area', () => {
    // Clear of the bar's buttons (88 px across, the X's ring 56 px) and of the picture button, and inside the panel's play area.
    expect(JIGSAW_REST.top).toBeGreaterThanOrEqual(ACTIVITY_BAR.close.y + 56);
    expect(JIGSAW_REST.top).toBeGreaterThanOrEqual(JIGSAW_PEEK.y + JIGSAW_PEEK.size / 2 + 8);
    expect(JIGSAW_REST.left).toBeGreaterThanOrEqual(ACTIVITY_AREA.left);
    expect(JIGSAW_REST.right).toBeLessThanOrEqual(ACTIVITY_AREA.right);
    expect(JIGSAW_REST.bottom).toBeLessThanOrEqual(ACTIVITY_AREA.bottom);
    const drops = [
      { x: JIGSAW_PEEK.x, y: JIGSAW_PEEK.y },
      { x: ACTIVITY_BAR.close.x, y: ACTIVITY_BAR.close.y },
      { x: ACTIVITY_BAR.guide.x, y: ACTIVITY_BAR.guide.y },
      { x: 5, y: 600 },
      { x: 1180, y: 820 },
      { x: 1180, y: 0 },
      { x: 0, y: 0 },
      { x: 850, y: 800 },
      { x: 1139, y: 500 },
    ];
    JIGSAW_LEVELS.forEach((level, l) => {
      for (let seed = 1; seed <= 20; seed++) {
        // One game a seed: a drop off the board moves that piece and nothing else.
        const j = game(l, seed);
        for (const id of ids(level.grid))
          for (const at of drops) {
            // Moved by the resting area onto its own place, a piece goes in (the test above); these are the ones that rest.
            if (j.drop(id, at.x, at.y).verdict === 'right') {
              j.piece(id)!.placed = false;
              continue;
            }
            const p = j.piece(id)!;
            const b = j.cut.box(id);
            const k = j.looseScale;
            const label = `level ${l + 1} seed ${seed} piece ${id} dropped at ${at.x}, ${at.y}: rests at ${p.x}, ${p.y}`;
            expect(p.x + b.left * k, label).toBeGreaterThanOrEqual(JIGSAW_REST.left);
            expect(p.x + b.right * k, label).toBeLessThanOrEqual(JIGSAW_REST.right);
            expect(p.y + b.top * k, label).toBeGreaterThanOrEqual(JIGSAW_REST.top);
            expect(p.y + b.bottom * k, label).toBeLessThanOrEqual(JIGSAW_REST.bottom);
          }
      }
    });
    // A piece dropped on a free spot stays where it was put.
    const j = game(1, 3);
    j.drop(0, 870, 520);
    expect(j.piece(0)).toMatchObject({ x: 870, y: 520 });
  });

  it('the finished picture stays up six seconds, and for as long as the finger that opened it stays down', () => {
    expect(JIGSAW_PEEK.ms).toBe(6000);
    // It goes at the later of "six seconds since it opened" and "the opening finger lifted".
    expect(peekTimeUp(5999, false)).toBe(false);
    expect(peekTimeUp(6000, false)).toBe(true);
    expect(peekTimeUp(6000, true)).toBe(false);
    expect(peekTimeUp(60_000, true)).toBe(false);
    expect(peekTimeUp(60_000, false)).toBe(true);
    expect(peekTimeUp(200, false)).toBe(false);
  });

  // The game asks this of both kinds of press (JigsawView: the sheet under the picture's taps with `false`, a press on a loose piece with `true`).
  it('a tap puts the picture away, but not in its first 0.6 s (a double tap must not flash it); a press on a loose piece always does', () => {
    expect(JIGSAW_PEEK.graceMs).toBe(600);
    expect(peekPressCloses(100, false)).toBe(false);
    expect(peekPressCloses(599, false)).toBe(false);
    expect(peekPressCloses(600, false)).toBe(true);
    expect(peekPressCloses(3000, false)).toBe(true);
    expect(peekPressCloses(100, true)).toBe(true);
    expect(peekPressCloses(3000, true)).toBe(true);
  });
});
