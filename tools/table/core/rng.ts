/*
 * Seeded chance for the made-up children (tools/table/core/children.ts): the same seed gives the
 * same child, so a line of the known list can be played again.
 */

export type Rng = () => number;

/** A small seeded generator (mulberry32): numbers from 0 up to, not including, 1. */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One seed from several parts (the run's seed, the child's kind, her number), so no two children share a stream. */
export function mixSeed(...parts: (number | string)[]): number {
  let h = 2166136261;
  for (const part of parts) {
    for (const ch of String(part) + '|') {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 16777619);
    }
  }
  return h >>> 0;
}

export const pick = <T>(rng: Rng, from: readonly T[]): T => from[Math.floor(rng() * from.length)];
