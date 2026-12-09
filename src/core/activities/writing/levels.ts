/**
 * Doodle Path levels (content/writing/levels.json). Levels are data, not code
 * (plan section 1): Easy plays level 1, Hard the last level, and a level
 * number (1-based) from the child's skill record can pick any level between.
 */

import levels from '../../../../content/writing/levels.json';
import type { Mode } from '../../progress';
import type { FreeTolerance, Tolerance } from './trace';

export const WRITING_LEVELS = levels;
export type WritingActivity = Exclude<keyof typeof levels, 'about'>;

export function writingLevel<K extends WritingActivity>(activity: K, mode: Mode, level?: number): (typeof levels)[K][number] {
  const all = levels[activity] as (typeof levels)[K];
  const i = level === undefined ? (mode === 'hard' ? all.length - 1 : 0) : Math.min(all.length, Math.max(1, level)) - 1;
  return all[i] as (typeof levels)[K][number];
}

/** A level's corridor settings. Warm-up lines trace to the very end, so cover defaults to nearly all. */
export function toleranceOf(c: { corridor: number; start: number; cover?: number }): Tolerance {
  return { corridor: c.corridor, start: c.start, cover: c.cover ?? 0.96 };
}

export function freeOf(c: object): FreeTolerance | undefined {
  return 'free' in c ? (c.free as FreeTolerance) : undefined;
}
