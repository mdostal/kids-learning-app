import { describe, expect, it } from 'vitest';
import { seededRng, type Outcome } from '../../src/core/activities/rules';
import { LOOK_ALIKE_THINGS, LOOK_THINGS, LookFindGame } from '../../src/core/activities/letters/look-find';
import { ACTIVITY_AREA } from '../../src/core/layout';
import { LOOK_LIST, LOOK_MEADOW, LOOK_SPOTS, lookListAt } from '../../src/scenes/activities/letters/layout';

/*
 * SP-24 Look and find (story W10, PANT-1776): one busy meadow, Nubbin names
 * a thing, the child taps it. A wrong tap is a hint, never a loss; every
 * thing is asked for once, never twice in a row.
 */

const SEEDS = [1, 2, 3, 42, 1234];

/** Tap every ask's thing in order; returns the last outcome. */
function playAll(g: LookFindGame): Outcome {
  let out: Outcome = { verdict: 'ignored', hint: 'none', done: false, roundDone: false };
  while (!g.done) out = g.tap(g.wanted!.id);
  return out;
}

describe('SP-24 Look and find', () => {
  it('L1 holds four things, L2 six, L3 eight with both look-alike pairs', () => {
    for (const seed of SEEDS) {
      const l1 = new LookFindGame('easy', seededRng(seed));
      expect(l1.finds).toHaveLength(4);
      const l2 = new LookFindGame('easy', seededRng(seed), 2);
      expect(l2.finds).toHaveLength(6);
      const l3 = new LookFindGame('hard', seededRng(seed));
      expect(l3.finds).toHaveLength(8);
      const names = l3.finds.map((f) => f.thing.name);
      for (const pair of [
        ['ladybug', 'bee'],
        ['cloud', 'rain-cloud'],
      ])
        for (const n of pair) expect(names, `seed ${seed}`).toContain(n);
      // Look-alike pairs only at L3: at L1 and L2 only one of each pair is in the meadow.
      for (const g of [l1, l2]) {
        const names12 = g.finds.map((f) => f.thing.name);
        for (const [a, b] of Object.entries(LOOK_ALIKE_THINGS)) expect(names12.includes(a) && names12.includes(b), `seed ${seed}: ${a} and ${b}`).toBe(false);
      }
    }
  });

  it('every thing is asked for once, never the same thing twice in a row', () => {
    for (const seed of SEEDS)
      for (const level of [1, 2, 3]) {
        const g = new LookFindGame('easy', seededRng(seed), level);
        expect([...g.asks].sort((a, b) => a - b)).toEqual(g.finds.map((f) => f.id));
        for (let i = 1; i < g.asks.length; i++) expect(g.asks[i], `seed ${seed} level ${level}`).not.toBe(g.asks[i - 1]);
      }
  });

  it('the right tap finds the thing, earns a point and moves the ask on; the last one is done', () => {
    const g = new LookFindGame('easy', seededRng(2));
    const n = g.finds.length;
    for (let i = 0; i < n; i++) {
      const want = g.wanted!;
      const out = g.tap(want.id);
      expect(out.verdict).toBe('right');
      expect(want.found).toBe(true);
      expect(g.points).toBe(i + 1);
      expect(g.foundCount).toBe(i + 1);
      expect(out.done).toBe(i === n - 1);
    }
    expect(g.done).toBe(true);
    expect(g.star).toBe(true);
    expect(g.wanted).toBeUndefined();
    expect(g.tap(0).verdict).toBe('ignored');
  });

  it('a wrong tap is a hint, never a loss: say twice, then show on the third; a found thing ignores taps', () => {
    const g = new LookFindGame('easy', seededRng(3));
    const want = g.wanted!;
    const other = g.finds.find((f) => f !== want)!;
    const first = g.tap(other.id);
    expect(first.verdict).toBe('wrong');
    expect(first.hint).toBe('say');
    expect(g.points).toBe(0);
    expect(g.foundCount).toBe(0);
    expect(g.wanted).toBe(want);
    const second = g.tap(other.id);
    expect(second.verdict).toBe('wrong');
    expect(second.hint).toBe('say');
    const third = g.tap(other.id);
    expect(third.verdict).toBe('wrong');
    expect(third.hint).toBe('show');
    expect(g.points).toBe(0);
    expect(g.wanted).toBe(want);
    // The right thing still finishes the whole game.
    const done = playAll(g);
    expect(done.done).toBe(true);
    expect(g.points).toBe(g.finds.length);
    // A found thing takes no more taps.
    const g2 = new LookFindGame('easy', seededRng(4));
    const w2 = g2.wanted!;
    g2.tap(w2.id);
    expect(g2.tap(w2.id).verdict).toBe('ignored');
  });

  it('Play climbs the same ladder (say, say, then the glow on the third wrong tap) and still finishes', () => {
    const g = new LookFindGame('play', seededRng(5));
    const want = g.wanted!;
    const other = g.finds.find((f) => f !== want)!;
    expect(g.tap(other.id).hint).toBe('say');
    expect(g.tap(other.id).hint).toBe('say');
    expect(g.tap(other.id).hint).toBe('show');
    expect(g.wanted).toBe(want);
    expect(playAll(g).done).toBe(true);
  });

  it('every thing has a name and a picture, and look-alikes come in pairs', () => {
    for (const t of LOOK_THINGS) {
      expect(t.name).toMatch(/^[a-z-]+$/);
      expect(t.picture).toMatch(/^[a-z-]+$/);
    }
    for (const [a, b] of Object.entries(LOOK_ALIKE_THINGS)) {
      expect(LOOK_ALIKE_THINGS[b]).toBe(a);
      expect(LOOK_THINGS.some((t) => t.name === a)).toBe(true);
      expect(LOOK_THINGS.some((t) => t.name === b)).toBe(true);
    }
  });
});

describe('SP-24 layout: band targets and spacing', () => {
  const GAP = 24;

  it('every meadow spot holds its band target inside the meadow, 24 px from its neighbours', () => {
    for (const level of [1, 2, 3]) {
      const g = new LookFindGame('easy', seededRng(1), level);
      const target = g.config.target;
      expect(target).toBe(level === 1 ? 96 : 80);
      const boxes = LOOK_SPOTS.map((p, i) => ({ ...p, w: target, h: target, name: `spot ${i}` }));
      for (const b of boxes) {
        expect(b.x - b.w / 2, b.name).toBeGreaterThanOrEqual(Math.max(ACTIVITY_AREA.left, LOOK_MEADOW.left));
        expect(b.x + b.w / 2, b.name).toBeLessThanOrEqual(Math.min(ACTIVITY_AREA.right, LOOK_MEADOW.right));
        expect(b.y - b.h / 2, b.name).toBeGreaterThanOrEqual(Math.max(ACTIVITY_AREA.top, LOOK_MEADOW.top));
        expect(b.y + b.h / 2, b.name).toBeLessThanOrEqual(Math.min(ACTIVITY_AREA.bottom, LOOK_MEADOW.bottom));
      }
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const [a, b] = [boxes[i], boxes[j]];
          const gapX = Math.abs(a.x - b.x) - (a.w + b.w) / 2;
          const gapY = Math.abs(a.y - b.y) - (a.h + b.h) / 2;
          expect(Math.max(gapX, gapY), `${a.name} / ${b.name}`).toBeGreaterThanOrEqual(GAP);
        }
    }
  });

  it('the checklist sits in the corner, clear of the meadow, with room for eight pictures', () => {
    expect(LOOK_LIST.left - LOOK_MEADOW.right).toBeGreaterThanOrEqual(GAP);
    for (const n of [4, 6, 8])
      for (let i = 0; i < n; i++) {
        const at = lookListAt(i, n);
        expect(at.x - 32).toBeGreaterThanOrEqual(LOOK_LIST.left);
        expect(at.x + 32).toBeLessThanOrEqual(LOOK_LIST.right);
        expect(at.y - 32).toBeGreaterThanOrEqual(LOOK_LIST.top);
        expect(at.y + 32).toBeLessThanOrEqual(LOOK_LIST.bottom);
      }
  });
});