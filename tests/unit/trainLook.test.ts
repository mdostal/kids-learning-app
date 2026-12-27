import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TrainTable, type Board, type Piece } from '../../src/core/lantern/train';
import { openTable } from '../../src/core/lantern/trainPress';
import { barButtons, drawBarButton, drawLook, drawMat, drawOnMat, drawRackItem, lookLayout, rackItems, type LookLayout, type LookTable, type RackItem } from '../../src/ui/train/look';
import { lookPiece } from '../../src/ui/train/screen';

/*
 * The train table's picture is drawn by code, at any size: 140 px squares in a lesson on a large
 * tablet, 60 on the small form, and about 13 on a card's picture of a table (src/ui/train/cards.ts).
 * A browser's canvas refuses a circle or an oval with a radius below nothing: it throws, and the
 * drawing stops where it was. That happened on the small form's card tray (a hill's stitches, drawn
 * 5 px inside an edge that was 4 px from the middle), and the unit tests' page has no canvas to show
 * it. So this draws everything on a canvas that takes any call and refuses what a browser refuses.
 */

const bad = (what: string, values: number[]) => {
  for (const v of values) if (!Number.isFinite(v) || v < 0) throw new RangeError(`${what}: a radius of ${v}`);
};
const finite = (what: string, values: unknown[]) => {
  for (const v of values) if (typeof v === 'number' && !Number.isFinite(v)) throw new TypeError(`${what}: ${v} is not a number a canvas can use`);
};
/** The calls that draw a round thing, on a canvas and on a path alike: each throws where a browser's does. */
const round = {
  arc: (x: number, y: number, r: number, a: number, b: number) => { finite('arc', [x, y, a, b]); bad('arc', [r]); },
  arcTo: (a: number, b: number, c: number, d: number, r: number) => { finite('arcTo', [a, b, c, d]); bad('arcTo', [r]); },
  ellipse: (x: number, y: number, rx: number, ry: number, ...rest: number[]) => { finite('ellipse', [x, y, ...rest]); bad('ellipse', [rx, ry]); },
  roundRect: (x: number, y: number, w: number, h: number, r: number | number[] = 0) => { finite('roundRect', [x, y, w, h]); bad('roundRect', [r].flat()); },
};
/** Anything else takes any call and asks only for real numbers. */
const lenient = (own: Record<string, unknown>) =>
  new Proxy(own, {
    get: (o, key: string) => (key in o ? o[key] : (...args: unknown[]) => finite(key, args)),
    set: (o, key: string, value) => { o[key] = value; return true; },
  });

/** The unit tests' page has no Path2D; the look draws its rails with one. */
class StrictPath {
  constructor() {
    return lenient({ ...round }) as unknown as StrictPath;
  }
}
beforeAll(() => vi.stubGlobal('Path2D', StrictPath));
afterAll(() => vi.unstubAllGlobals());

/** A drawing context that draws nothing and throws where a browser's does. */
function strictCanvas(): CanvasRenderingContext2D {
  const gradient = { addColorStop(at: number) { if (!(at >= 0 && at <= 1)) throw new RangeError(`addColorStop: ${at}`); } };
  const own: Record<string, unknown> = {
    canvas: { width: 1180, height: 820 },
    ...round,
    createRadialGradient: (...v: number[]) => { finite('createRadialGradient', v); bad('createRadialGradient', [v[2], v[5]]); return gradient; },
    createLinearGradient: (...v: number[]) => { finite('createLinearGradient', v); return gradient; },
    createPattern: () => ({}),
    measureText: (text: string) => ({ width: text.length * 8 }),
    getLineDash: () => [],
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
  };
  return lenient(own) as unknown as CanvasRenderingContext2D;
}

const look = (board: Board, more: Partial<LookTable> = {}): LookTable => ({ cols: board.cols, rows: board.rows, ground: board.ground, pieces: board.tiles.map(lookPiece), hand: 'right', words: true, ...more });

/** The same sums a card uses for its small picture of a table (src/ui/train/cards.ts). */
const small = (t: LookTable, square: number): LookLayout => ({ ...lookLayout(1180, 820, { hand: 'right', cols: t.cols, rows: t.rows }), grid: { x: 4, y: 4, w: square * t.cols, h: square * t.rows }, square });

/** The lessons as they begin and as they end, and a free table with every piece on every ground at every turn. */
function tables(): [string, LookTable][] {
  const out: [string, LookTable][] = [];
  for (const level of [0, 1]) {
    const game = new TrainTable(level === 0 ? undefined : { done: 1, table: [] });
    out.push([`lesson ${level + 1}, begun`, look(game.board, { glow: { at: game.goal!.at }, lesson: ['straight', 'curve'], train: { route: [level === 0 ? 1 : 6], at: 0.5 } })]);
    while (game.lesson) {
      const goal = game.goal!;
      if (goal.kind === 'flip') game.flip(goal.at);
      else game.place(goal.kind as Piece, goal.at);
    }
    out.push([`lesson ${level + 1}, finished`, look(game.board, { lesson: ['straight', 'curve'] })]);
  }
  const kinds = ['straight', 'curve', 'bridge', 'tunnel', 'chime', 'switch', 'cottage'] as const;
  for (let rot = 0; rot < 4; rot++) {
    // Each kind on each column, so every piece meets grass, the river and the hill.
    const pieces = Array.from({ length: 40 }, (_, at) => ({ at, kind: kinds[(at + rot * 3) % kinds.length], rot: (rot + (at >> 3)) % 4, ...(kinds[(at + rot * 3) % kinds.length] === 'switch' ? { to: (at % 2) as 0 | 1 } : {}) }));
    const board = openTable(pieces).board;
    out.push([`every piece, turn ${rot}`, look(board, { home: 16, train: { route: [8, 9, 10, 11], at: 1.7, friends: ['#e0564a', '#4a90d9', '#f4c04e', '#6aa84f'] }, rings: [3, 3, 20], pop: 5, blink: { at: 6, tool: rot % 2 ? 'turn' : 'rubber', k: 0.6 }, shift: new Map([[12, [3, -2] as const]]) })]);
  }
  out.push(['an empty table', look(openTable([]).board, { home: 16, train: { route: [16], at: 0.5, friends: ['#e0564a'] }, held: 'track', dot: true, caption: 'Build your own railway!' })]);
  return out;
}

describe('the train table draws at every size without a canvas error', () => {
  it('the mat and everything on it, from a 140 px square down to a card picture\'s 6 px', () => {
    for (const [name, table] of tables()) {
      for (const square of [140, 134, 120, 114, 100, 92, 68, 60, 40, 26, 20, 16, 13, 10, 8, 6]) {
        const g = strictCanvas();
        const L = small(table, square);
        expect(() => { drawMat(g, L, table); drawOnMat(g, L, table); }, `${name}, squares of ${square}`).not.toThrow();
      }
    }
  });

  it('the whole screen at the four window sizes, for both hands', () => {
    for (const [name, table] of tables()) {
      for (const [w, h] of [[1180, 820], [1024, 768], [960, 600], [844, 390]] as const) {
        for (const hand of ['left', 'right'] as const) {
          expect(() => drawLook(strictCanvas(), { ...table, hand }, w, h), `${name}, ${w} by ${h}, ${hand}`).not.toThrow();
        }
      }
    }
  });

  it('every bar button and rack item, at 88 and at the small form\'s 56', () => {
    const items: RackItem[] = [...rackItems, 'straight', 'curve'];
    for (const unit of [88, 56, 40]) {
      for (const id of barButtons) {
        for (const words of [true, false]) {
          for (const running of [true, false]) expect(() => drawBarButton(strictCanvas(), id, { x: 0, y: 0, w: id === 'go' ? Math.round(unit * 1.36) : unit, h: unit }, words, running, false), `${id} at ${unit}`).not.toThrow();
        }
      }
      for (const id of items) {
        for (const [held, asked] of [[false, false], [true, false], [false, true]]) expect(() => drawRackItem(strictCanvas(), id, { x: 8, y: 8, w: unit, h: unit }, held, asked), `${id} at ${unit}`).not.toThrow();
      }
    }
  });

  it('the canvas used here does refuse what a browser refuses', () => {
    const g = strictCanvas();
    expect(() => g.ellipse(0, 0, 5, -1, 0, 0, 1)).toThrow(RangeError);
    expect(() => g.arc(0, 0, -0.5, 0, 1)).toThrow(RangeError);
    expect(() => g.roundRect(0, 0, 10, 10, [2, -1])).toThrow(RangeError);
    expect(() => g.createRadialGradient(0, 0, -1, 0, 0, 5)).toThrow(RangeError);
    expect(() => g.moveTo(Number.NaN, 0)).toThrow(TypeError);
    expect(() => g.ellipse(0, 0, 5, 1, 0, 0, 1)).not.toThrow();
    expect(() => new Path2D().arc(0, 0, -1, 0, 1)).toThrow(RangeError);
  });
});
