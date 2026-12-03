/**
 * Whisper Woods finds (plan 5.4, CO-10 and CO-11, story K14): what lies on the
 * trail and what the jar or baskets want, level by level. Easy starts at L1 and
 * Hard at the last level (startLevel in holiday.ts).
 */

import { shuffle, type Rng } from '../rules';
import type { CollectSetup, FindSetup } from './collect';

// CO-10 Firefly numbers: catch the numbered fireflies in order into the jar.
export const FIREFLY_LEVELS = [
  { from: 1, to: 5, step: 1 },
  { from: 1, to: 10, step: 1 },
  { from: 1, to: 20, step: 1 },
  // "Or by 2s": 2, 4, 6 ... 20.
  { from: 2, to: 20, step: 2 },
] as const;

/** The numbers on the fireflies, in catching order. */
export function fireflyNumbers(level: number): number[] {
  const l = FIREFLY_LEVELS[level];
  const out: number[] = [];
  for (let n = l.from; n <= l.to; n += l.step) out.push(n);
  return out;
}

/** Each firefly's kind is its number; the jar's bins want them one by one, in order. */
export function fireflySetup(level: number): CollectSetup<string> {
  const numbers = fireflyNumbers(level).map(String);
  return { style: 'in-turn', bins: numbers.map((kind) => ({ kind, need: 1 })), finds: numbers.map((kind) => ({ kind })) };
}

// CO-11 Leaf collector: sort leaves into baskets by shape (L3: by shape and color).
export const LEAF_SHAPES = ['round', 'pointy', 'three'] as const;
export type LeafShape = (typeof LEAF_SHAPES)[number];
export const LEAF_COLORS = ['green', 'orange'] as const;
export type LeafColor = (typeof LEAF_COLORS)[number];

export const LEAF_LEVELS = [
  { shapes: 2, byColor: false, each: 3 },
  { shapes: 3, byColor: false, each: 3 },
  // Two features at once: a round green leaf goes in a different basket from a round orange one.
  { shapes: 2, byColor: true, each: 2 },
] as const;

/** A leaf's kind: its shape, or "shape-color" when color matters too. Its look is its color (0 green, 1 orange). */
export function leafKind(shape: LeafShape, color?: LeafColor): string {
  return color ? `${shape}-${color}` : shape;
}

/** The shape and color of a leaf kind and look. */
export function leafOf(kind: string, look = 0): { shape: LeafShape; color: LeafColor } {
  const [shape, color] = kind.split('-') as [LeafShape, LeafColor | undefined];
  return { shape, color: color ?? LEAF_COLORS[look % LEAF_COLORS.length] };
}

export function leafSetup(level: number, rng: Rng): CollectSetup<string> {
  const l = LEAF_LEVELS[level];
  const shapes = shuffle(rng, LEAF_SHAPES).slice(0, l.shapes);
  const bins = l.byColor ? shapes.flatMap((s) => LEAF_COLORS.map((c) => ({ kind: leafKind(s, c), need: l.each }))) : shapes.map((s) => ({ kind: leafKind(s), need: l.each }));
  const finds = bins.flatMap((b) =>
    Array.from({ length: b.need }, (_, i): FindSetup<string> => {
      const color = leafOf(b.kind).color;
      // Shape-only levels mix both colors in one basket (color doesn't matter there).
      return { kind: b.kind, look: l.byColor ? LEAF_COLORS.indexOf(color) : i % LEAF_COLORS.length };
    }),
  );
  return { style: 'sort', bins, finds };
}
