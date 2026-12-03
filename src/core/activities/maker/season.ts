/**
 * BD-10 Seasonal hub tree (story K16, plan 5.5): decorate the tree on
 * Learning Lane for the season. The season follows the device date; a
 * grown-up can pick another one in the grown-up area (src/core/season.ts).
 *
 * One level per season (the pieces change). Easy's tray has only this
 * season's pieces; Hard's tray hides one piece from another season, which
 * is gently refused (hint, then the glow on a right piece). Five pieces for
 * the star, and each season decorated earns its own season badge.
 *
 * In December Winter Lane's tree stays the Christmas world's tree; this
 * tree stands on Learning Lane.
 *
 * Plain TypeScript, no Phaser.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { Board, rectArea, type Area } from './board';

export const SEASONS = ['winter', 'spring', 'summer', 'autumn'] as const;
export type Season = (typeof SEASONS)[number];

/** Northern-hemisphere meteorological seasons (docs/sources.md): Dec-Feb winter, Mar-May spring, Jun-Aug summer, Sep-Nov autumn. */
export function seasonOf(date: Date): Season {
  const m = date.getMonth();
  if (m === 11 || m <= 1) return 'winter';
  if (m <= 4) return 'spring';
  if (m <= 7) return 'summer';
  return 'autumn';
}

/** Each season's pieces (spoken names in the lines file, never shown). */
export const SEASON_PIECES: Readonly<Record<Season, readonly string[]>> = {
  winter: ['snowflake', 'mitten', 'icicle', 'earmuffs'],
  spring: ['blossom', 'raindrop', 'sticker-ladybug', 'sticker-flower'],
  summer: ['sticker-sun-shape', 'sticker-bee', 'sticker-kite', 'sticker-shell'],
  autumn: ['leaf-red', 'leaf-orange', 'acorn', 'sticker-corn'],
};

/** One level per season, in the year's order. */
export const SEASON_LEVELS: readonly Season[] = SEASONS;

/** The bare tree on the stage: a wide round crown above a trunk. */
export const SEASON_TREE = { cx: 470, cy: 430, rx: 300, ry: 190, trunkTop: 560, ground: 740 } as const;
/** Pieces go on the crown, or the trunk and the grass below it. */
export const seasonTreeArea: Area = (x, y) => {
  const t = SEASON_TREE;
  const crown = ((x - t.cx) / t.rx) ** 2 + ((y - t.cy) / t.ry) ** 2 <= 1;
  return crown || rectArea(t.cx - 300, t.trunkTop, t.cx + 300, t.ground)(x, y);
};

/** The sticker id of a season's badge (hub find, one per season). */
export const seasonBadgeId = (season: Season): string => `season-tree-${season}`;

export class SeasonTree extends Activity {
  readonly board: Board;
  readonly tray: readonly string[];
  /** Hard only: the piece from another season. */
  readonly stray: string | null;

  constructor(mode: Mode, rng: Rng, readonly season: Season) {
    super(mode);
    this.board = new Board(mode, seasonTreeArea);
    const own = [...SEASON_PIECES[season]];
    if (mode === 'hard') {
      const other = shuffle(rng, SEASONS.filter((s) => s !== season))[0];
      this.stray = shuffle(rng, SEASON_PIECES[other])[0];
      this.tray = shuffle(rng, [...own, this.stray]);
    } else {
      this.stray = null;
      this.tray = own;
    }
  }

  /** A piece belongs to this season. */
  belongs(kind: string): boolean {
    return SEASON_PIECES[this.season].includes(kind);
  }

  /** Before a piece goes on: this season's is right, another season's is refused. */
  check(kind: string, x: number, y: number): Outcome {
    if (this.done || !this.board.area(x, y)) return IGNORED;
    if (!this.belongs(kind)) return this.wrong();
    return this.right(false, false);
  }

  get canFinish(): boolean {
    return this.board.canFinish;
  }

  finish(): Outcome {
    if (!this.canFinish) return IGNORED;
    this.board.finish();
    return this.right(true, true);
  }
}
