import { line } from '../../../content';
import { SEASON_PIECES, SeasonTree, type Season } from '../../../core/activities/maker/season';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { DecorateEngine } from './DecorateEngine';
import { drawSeasonTreeStage } from './stages';

const INTRO: Readonly<Record<Season, string>> = {
  winter: line('maker.season-tree.intro.winter'),
  spring: line('maker.season-tree.intro.spring'),
  summer: line('maker.season-tree.intro.summer'),
  autumn: line('maker.season-tree.intro.autumn'),
};
const AGAIN: Readonly<Record<Season, string>> = {
  winter: line('maker.season-tree.again.winter'),
  spring: line('maker.season-tree.again.spring'),
  summer: line('maker.season-tree.again.summer'),
  autumn: line('maker.season-tree.again.autumn'),
};

/** Spots on the crown for the e2e tests, apart from each other. */
export const SEASON_SPOTS = [
  { x: 470, y: 330 },
  { x: 320, y: 420 },
  { x: 620, y: 420 },
  { x: 400, y: 520 },
  { x: 560, y: 520 },
  { x: 250, y: 680 },
] as const;

/**
 * BD-10 The seasonal hub tree, opened from Nubbin's corner at the end of
 * Learning Lane. The season (device date, or the grown-up's pick) chooses
 * the pieces; Hard hides one piece from another season in the tray.
 */
export class SeasonTreeView implements ActivityView {
  readonly season: Season;
  private readonly engine: DecorateEngine;

  constructor(s: ActivityScene) {
    this.season = s.svc.season.season(new Date());
    markState('seasonTree', this.season);
    drawSeasonTreeStage(s.add.graphics().setDepth(0), this.season);
    const tree = new SeasonTree(s.mode, s.rng, this.season);
    const own = SEASON_PIECES[this.season];
    this.engine = new DecorateEngine(s, {
      board: tree.board,
      tray: tree.tray.map((kind) => ({ kind })),
      activity: `${s.launch.worldId}/${s.launch.activityId}`,
      scene: () => ({ season: this.season }),
      doneLine: line('maker.season-tree.done'),
      spots: SEASON_SPOTS,
      record: true,
      rules: {
        check: (kind, x, y) => tree.check(kind, x, y),
        hint: () => AGAIN[this.season],
        // The answer is a piece from this season: it glows in the tray.
        show: () => this.engine.trayPos(tree.tray.findIndex((k) => tree.belongs(k))),
        canFinish: () => tree.canFinish,
        finish: () => tree.finish(),
        // The e2e tests always take this season's pieces, in turn.
        next: () => ({ kind: own[tree.board.count % own.length] }),
      },
    });
  }

  intro(): string[] {
    return [INTRO[this.season]];
  }
}
