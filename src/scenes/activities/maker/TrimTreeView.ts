import { line } from '../../../content';
import { Board, type Goal } from '../../../core/activities/maker/board';
import { levelFor, treeArea, treeTray, TREE_LEVELS } from '../../../core/activities/maker/levels';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { DecorateEngine } from './DecorateEngine';
import { drawTreeStage } from './stages';

const GOAL: Readonly<Record<string, string>> = {
  'star-top': line('maker.tree.goal.star-top'),
  'red-bottom': line('maker.tree.goal.red-bottom'),
  pattern: line('maker.tree.goal.pattern'),
};

/** Free spots on the branches for the e2e tests, far enough apart that pieces never cover the next one. */
export const TREE_SPOTS = [
  { x: 470, y: 400 },
  { x: 400, y: 520 },
  { x: 540, y: 520 },
  { x: 330, y: 640 },
  { x: 470, y: 630 },
  { x: 610, y: 640 },
] as const;

/**
 * BD-01 Trim the big tree. The ornaments found in the ornament hunt (CO-01)
 * come first in the tray with a little star. L2 asks for the star on top and a
 * red ornament low down; L3 a two-color pattern along a garland.
 */
export class TrimTreeView implements ActivityView {
  private readonly engine: DecorateEngine;
  private readonly found: boolean;

  constructor(s: ActivityScene) {
    drawTreeStage(s.add.graphics().setDepth(0));
    const goals: readonly Goal[] = TREE_LEVELS[levelFor(s.mode, TREE_LEVELS.length)];
    const tray = treeTray((c) => s.svc.progress.hasFind(`ornament-${c}`));
    this.found = tray.some((t) => t.collected);
    this.engine = new DecorateEngine(s, {
      board: new Board(s.mode, treeArea, goals),
      tray: tray.map((t) => ({ kind: t.kind, marked: t.collected })),
      activity: `${s.launch.worldId}/${s.launch.activityId}`,
      doneLine: line('maker.tree.done'),
      goalLine: (g) => GOAL[g.id],
      spots: TREE_SPOTS,
    });
  }

  intro(): string[] {
    return [line('maker.tree.intro'), ...(this.found ? [line('maker.tree.found')] : []), ...this.engine.firstGoalLine()];
  }
}
