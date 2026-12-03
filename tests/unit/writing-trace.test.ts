import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { DIGITS, letterStrokes, LOWER, UPPER } from '../../src/core/letters/strokes';
import {
  checkStroke,
  checkTrace,
  densify,
  freeMatch,
  isClosed,
  isDot,
  PathFollower,
  PenGate,
  resample,
  type Point,
  type Stroke,
  type Tolerance,
} from '../../src/core/activities/writing/trace';

const K = 4;
const glyph = (ch: string, k = K, dx = 0, dy = 0): Point[][] => letterStrokes(ch).map((s) => s.map((p) => ({ x: dx + p.x * k, y: dy + p.y * k })));
const L1: Tolerance = { corridor: 50, start: 56, cover: 0.8 };
const L3: Tolerance = { corridor: 34, start: 40, cover: 0.85 };
const wobble = (s: Stroke, amp: number): Point[] => resample(s, 60).map((p, i) => ({ x: p.x + Math.sin(i) * amp, y: p.y + Math.cos(i * 1.3) * amp }));
const reversed = (s: Stroke): Point[] => [...s].reverse();

describe('checkStroke: the corridor check', () => {
  const [down] = glyph('L');

  it('passes a careful trace and a wobbly one inside the corridor', () => {
    expect(checkStroke(down, down, L3)).toBe('ok');
    expect(checkStroke(down, wobble(down, 20), L3)).toBe('ok');
  });

  it('wants the line to start at the dot', () => {
    expect(checkStroke(down, down.map((p) => ({ x: p.x + 200, y: p.y })), L1)).toBe('start');
  });

  it('gives the direction hint for a line begun at the wrong end', () => {
    expect(checkStroke(down, reversed(down), L1)).toBe('direction');
  });

  it('calls a line that leaves the corridor "off"', () => {
    const stray = down.map((p, i) => (i === 0 ? p : { x: p.x + 120, y: p.y }));
    expect(checkStroke(down, resample(stray, 40), L1)).toBe('off');
  });

  it('calls half a stroke "short"', () => {
    const half = resample(down, 40).slice(0, 15);
    expect(checkStroke(down, half, L1)).toBe('short');
  });

  it('tightens with the level: a wobble that passes L1 is off at L3', () => {
    const w = [down[0], ...wobble(down, 44).slice(1)];
    expect(checkStroke(down, w, L1)).toBe('ok');
    expect(checkStroke(down, w, L3)).toBe('off');
  });

  it('checks curves for direction: O goes counterclockwise from the top', () => {
    const [o] = glyph('O');
    expect(isClosed(o)).toBe(true);
    expect(checkStroke(o, o, L3)).toBe('ok');
    expect(checkStroke(o, reversed(o), L3)).toBe('direction');
    const [c] = glyph('C');
    expect(checkStroke(c, reversed(c), L3)).toBe('direction');
  });
});

describe('checkTrace: stroke order', () => {
  it('gives the order hint when a later stroke is traced first', () => {
    const t = glyph('T');
    expect(checkTrace(t, 0, t[0], L1)).toBe('ok');
    expect(checkTrace(t, 0, t[1], L1)).toBe('order');
    expect(checkTrace(t, 1, t[1], L1)).toBe('ok');
  });

  it('every stroke of every traced capital and numeral passes against itself', () => {
    for (const ch of 'LTIEFHAKMNVWXYZBCDGJOPQRSU0123456789') {
      const s = glyph(ch);
      s.forEach((stroke, i) => expect(checkTrace(s, i, stroke, L3), `${ch} stroke ${i + 1}`).toBe('ok'));
    }
  });

  it('every stroke of every small letter passes against itself, the dots of i and j included', () => {
    for (const ch of LOWER) {
      const s = glyph(ch, 3.5);
      s.forEach((stroke, i) => expect(checkTrace(s, i, stroke, L3), `${ch} stroke ${i + 1}`).toBe('ok'));
    }
  });
});

describe('PathFollower: live tracing', () => {
  const path = [{ x: 0, y: 0 }, { x: 400, y: 0 }];

  it('moves forward with the finger and waits when it leaves the path', () => {
    const f = new PathFollower(path, 40);
    f.feedAll([{ x: 0, y: 0 }, { x: 200, y: 5 }]);
    expect(f.progress).toBeCloseTo(200, 0);
    expect(f.feed({ x: 220, y: 200 })).toBe(false);
    expect(f.progress).toBeCloseTo(200, 0);
    f.feedAll([{ x: 200, y: 0 }, { x: 400, y: 0 }]);
    expect(f.share).toBeCloseTo(1, 2);
  });

  it('does not jump ahead when the finger lands further along', () => {
    const f = new PathFollower(path, 40);
    expect(f.feed({ x: 300, y: 0 })).toBe(false);
    expect(f.progress).toBe(0);
  });

  // N: up, down the diagonal, up again. A quick finger cuts the two sharp corners inside the corridor.
  const n = [{ x: 500, y: 720 }, { x: 500, y: 370 }, { x: 680, y: 720 }, { x: 680, y: 370 }];
  const cut = densify(
    [500, 720, 500, 422, 522, 412, 567, 501, 613, 589, 658, 678, 680, 668, 680, 370].flatMap((v, i, a) => (i % 2 ? [] : [{ x: v, y: a[i + 1] }])),
    8,
  );

  it('follows a sharp corner cut inside the corridor (the points of N), at every level', () => {
    for (const corridor of [50, 42, 34]) {
      const f = new PathFollower(n, corridor);
      f.feedAll(cut);
      expect(f.share, `corridor ${corridor}`).toBeGreaterThan(0.97);
    }
  });

  it('still does not jump across the page to a later part of the letter', () => {
    const f = new PathFollower(n, 42);
    f.feedAll([{ x: 500, y: 720 }, { x: 500, y: 600 }]);
    const at = f.progress;
    // The last upstroke, beside the first one: not reachable from here.
    expect(f.feed({ x: 680, y: 600 })).toBe(false);
    expect(f.progress).toBe(at);
  });
});

describe('freeMatch: free writing', () => {
  const tol = { radius: 0.14, fit: 0.8 };

  it('accepts the letter written somewhere else, at another size', () => {
    expect(freeMatch(glyph('E'), glyph('E', 2.5, 300, 50), tol)).toBe('ok');
    expect(freeMatch(glyph('3'), glyph('3', 3).map((s) => wobble(s, 4)), tol)).toBe('ok');
  });

  it('says "not yet" to another letter, the wrong stroke count, or a backwards stroke', () => {
    expect(freeMatch(glyph('L'), glyph('T'), tol)).toBe('shape');
    expect(freeMatch(glyph('L'), [glyph('I')[0]], tol)).toBe('shape');
    const t = glyph('T');
    expect(freeMatch(t, [[...t[0], ...t[1]]], tol)).toBe('count');
    expect(freeMatch(t, [reversed(t[0]), t[1]], tol)).toBe('direction');
  });

  it('tells p from q and c from o, which a point cloud alone mixes up', () => {
    expect(freeMatch(glyph('p'), glyph('q'), tol)).not.toBe('ok');
    expect(freeMatch(glyph('q'), glyph('p'), tol)).not.toBe('ok');
    expect(freeMatch(glyph('c'), glyph('o'), tol)).not.toBe('ok');
    expect(freeMatch(glyph('o'), glyph('c'), tol)).not.toBe('ok');
  });

  it('lets a loop begin anywhere on it, going the same way round', () => {
    const o = glyph('o')[0];
    const turned = [...o.slice(o.length / 2), ...o.slice(1, o.length / 2 + 1)];
    expect(freeMatch([o], [turned], tol)).toBe('ok');
    expect(freeMatch([o], [reversed(o)], tol)).toBe('direction');
  });

  it('takes a tap as the dot of an i or a j, near its place', () => {
    const i = glyph('i');
    expect(isDot(i, 1)).toBe(true);
    expect(isDot(i, 0)).toBe(false);
    const dot = i[1][0];
    expect(freeMatch(i, [i[0], [{ x: dot.x + 6, y: dot.y - 4 }]], tol)).toBe('ok');
    expect(freeMatch(i, [i[0], [{ x: dot.x, y: dot.y + 110 }]], tol)).not.toBe('ok');
  });

  /*
   * Sample traces for every letter (plan 5.2, WR-12 Accept): the stroke data
   * itself with a hand's wobble added (each stroke shifted a little, a slow
   * wave along it, a small jitter), written at another size and place.
   */
  describe('sample traces for every letter and numeral', () => {
    const wobbly = (strokes: Point[][], seed: number, amt: number): Point[][] => {
      const rng = seededRng(seed);
      return strokes.map((st) => {
        const dx = (rng() - 0.5) * amt;
        const dy = (rng() - 0.5) * amt;
        const ph = rng() * 6.28;
        return resample(st, Math.max(12, st.length * 3)).map((p, i) => ({
          x: p.x + dx + Math.sin(ph + i / 4) * amt * 0.4 + (rng() - 0.5) * 3,
          y: p.y + dy + Math.cos(ph + i / 5) * amt * 0.4 + (rng() - 0.5) * 3,
        }));
      });
    };
    /** Pairs the gentle check lets through on purpose: they differ by a short tail or opening only. */
    const LOOK_ALIKE = new Set(['OG', 'OU', 'UO']);

    it('accepts every letter written with a wobble, at another size and place', () => {
      for (const amt of [8, 12])
        for (const ch of [...LOWER, ...UPPER, ...DIGITS])
          for (let seed = 1; seed <= 3; seed++)
            expect(freeMatch(glyph(ch, 3.5), wobbly(glyph(ch, 3, 200, 40), seed, amt), tol), `${ch} sample ${seed}, wobble ${amt}`).toBe('ok');
    });

    it("rejects every other letter's strokes (apart from the look-alikes listed)", () => {
      for (const set of [LOWER, UPPER, DIGITS])
        for (const a of set)
          for (const b of set) {
            if (a === b || LOOK_ALIKE.has(a + b)) continue;
            expect(freeMatch(glyph(a, 3.5), glyph(b, 3.5), tol), `${b} written for ${a}`).not.toBe('ok');
          }
    });
  });

  it('checks only the outline for shapes', () => {
    const t = glyph('T');
    expect(freeMatch(t, [reversed(t[0]), t[1]], tol, false)).toBe('ok');
  });
});

describe('PenGate: palm rejection', () => {
  it('ignores touches while a pen is down', () => {
    const g = new PenGate();
    expect(g.down(1, 'pen')).toBe('draw');
    expect(g.down(2, 'touch')).toBe('ignore');
    expect(g.owns(2)).toBe(false);
    g.up(1);
    expect(g.down(3, 'touch')).toBe('draw');
  });

  it('lets a pen replace a touch line in progress (the palm landed first)', () => {
    const g = new PenGate();
    expect(g.down(1, 'touch')).toBe('draw');
    expect(g.down(2, 'pen')).toBe('replace');
    expect(g.owns(2)).toBe(true);
    expect(g.owns(1)).toBe(false);
    g.up(1);
    expect(g.owns(2)).toBe(true);
  });

  it('draws one line at a time', () => {
    const g = new PenGate();
    g.down(1, 'touch');
    expect(g.down(2, 'touch')).toBe('ignore');
    g.reset();
    expect(g.penDown).toBe(false);
    expect(g.down(2, 'mouse')).toBe('draw');
  });
});
