/**
 * Cloud Meadow levels (content/calm/levels.json). Levels are data, not code
 * (plan section 1): Easy plays level 1, Hard the last level, and a level
 * number from the child's skill record can pick any level in between.
 */

import levels from '../../../../content/calm/levels.json';
import type { Mode } from '../../progress';

export const CALM_LEVELS = levels;

/**
 * Four calm games read their level one row too low until 2026-12-26 (games deep dive, story 03):
 * their views handed the saved level, which counts from 0, to `calmLevel`, which counts rows from 1.
 * Saved levels 1 and 2 both played the first row, level 3 played the second, and the last row was
 * never played. The views now add one. A record saved before that is moved down one level, once
 * (src/core/progress.ts, `ownRow`), so each child opens the row she was playing.
 */
export const ROW_FIX_KINDS: readonly string[] = ['calm-coloring', 'calm-maze', 'dot-to-dot', 'memory'];
export type CalmActivity = Exclude<keyof typeof levels, 'about'>;

/**
 * `level` counts the table's rows from 1. The panel's level and the saved level count from 0
 * (Progress.levelOf), so a view passes `s.level + 1`.
 */
export function calmLevel<K extends CalmActivity>(activity: K, mode: Mode, level?: number): (typeof levels)[K][number] {
  const all = levels[activity] as (typeof levels)[K];
  const i = level === undefined ? (mode === 'hard' ? all.length - 1 : 0) : Math.min(all.length, Math.max(1, level)) - 1;
  return all[i] as (typeof levels)[K][number];
}
