/**
 * Counting Cove levels (content/numbers/levels.json). Levels are data, not
 * code (plan section 1): Easy plays level 1, Hard the last level, and the
 * child's skill record can pick any level in between.
 */

import levels from '../../../../content/numbers/levels.json';
import type { Mode } from '../../progress';
import { randInt, shuffle, type Rng } from '../rules';

export const NUMBER_LEVELS = levels;
export type NumbersActivity = Exclude<keyof typeof levels, 'about'>;

/** How answer buttons show a number: dots only (band A sees pictures first), a numeral with dots, or the numeral alone. */
export type AnswerLook = 'dots' | 'both' | 'numerals';

export function levelFor<K extends NumbersActivity>(activity: K, mode: Mode, level?: number): (typeof levels)[K][number] {
  const all = levels[activity] as (typeof levels)[K];
  const i = level === undefined ? (mode === 'hard' ? all.length - 1 : 0) : Math.min(all.length, Math.max(1, level)) - 1;
  return all[i] as (typeof levels)[K][number];
}

/**
 * Number buttons for answer n: `count` different numbers from min to max,
 * smallest first, n among them exactly once. One is a near miss (n - 1 or
 * n + 1) when it fits, so it is real counting, not guessing by size.
 */
export function numberChoices(rng: Rng, n: number, min: number, max: number, count: number): number[] {
  const all = Array.from({ length: max - min + 1 }, (_, i) => min + i).filter((k) => k !== n);
  const others = shuffle(rng, all).slice(0, Math.min(count - 1, all.length));
  const near = n + (randInt(rng, 0, 1) === 0 ? -1 : 1);
  if (near >= min && near <= max && !others.includes(near) && others.length > 0) others[0] = near;
  return [n, ...others].sort((a, b) => a - b);
}

/** `count` numbers from min to max, never the same one twice in a row (repeats only when the range is small). */
export function varied(rng: Rng, min: number, max: number, count: number): number[] {
  const out: number[] = [];
  let pool: number[] = [];
  while (out.length < count) {
    if (pool.length === 0) pool = shuffle(rng, Array.from({ length: max - min + 1 }, (_, i) => min + i));
    const next = pool.pop()!;
    if (out.length > 0 && out[out.length - 1] === next && max > min) {
      pool.unshift(next);
      continue;
    }
    out.push(next);
  }
  return out;
}
