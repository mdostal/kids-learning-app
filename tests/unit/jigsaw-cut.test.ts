import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import {
  Jigsaw,
  JIGSAW_BOARD,
  JIGSAW_LEVELS,
  JIGSAW_PEEK,
  JigsawCut,
  KNOB,
  LOOSE_GAP,
  SIDES,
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

  it('every piece of a grid has a different outline', () => {
    for (const grid of GRIDS)
      for (const seed of SEEDS) {
        const cut = cutOf(grid, seed);
        const outlines = new Set(ids(grid).map((id) => JSON.stringify(cut.outline(id))));
        expect(outlines.size, `grid ${grid} seed ${seed}`).toBe(grid * grid);
        expect(new Set(ids(grid).map((id) => cut.key(id))).size).toBe(grid * grid);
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

  it('the finished-picture button sits in the bar row, big enough for a small finger and clear of the other buttons', () => {
    expect(JIGSAW_PEEK.size).toBeGreaterThanOrEqual(88);
    expect(JIGSAW_PEEK.y).toBe(ACTIVITY_BAR.play.y);
    // 24 px from Play's 88 px button on its left; the points star is far to the right.
    expect(JIGSAW_PEEK.x - JIGSAW_PEEK.size / 2 - (ACTIVITY_BAR.play.x + 44)).toBeGreaterThanOrEqual(24);
    expect(JIGSAW_PEEK.x + JIGSAW_PEEK.size / 2).toBeLessThan(860);
    // It shows for about four seconds.
    expect(JIGSAW_PEEK.ms).toBeGreaterThanOrEqual(3500);
    expect(JIGSAW_PEEK.ms).toBeLessThanOrEqual(4500);
  });
});
