/**
 * Cloud Meadow levels (content/calm/levels.json). Levels are data, not code
 * (plan section 1): Easy plays level 1, Hard the last level, and a level
 * number from the child's skill record can pick any level in between.
 */

import levels from '../../../../content/calm/levels.json';
import type { Mode } from '../../progress';

export const CALM_LEVELS = levels;
export type CalmActivity = Exclude<keyof typeof levels, 'about'>;

export function calmLevel<K extends CalmActivity>(activity: K, mode: Mode, level?: number): (typeof levels)[K][number] {
  const all = levels[activity] as (typeof levels)[K];
  const i = level === undefined ? (mode === 'easy' ? 0 : all.length - 1) : Math.min(all.length, Math.max(1, level)) - 1;
  return all[i] as (typeof levels)[K][number];
}
