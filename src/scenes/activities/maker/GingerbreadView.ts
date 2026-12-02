import Phaser from 'phaser';
import { line } from '../../../content';
import { Board } from '../../../core/activities/maker/board';
import { cardGoal, houseArea, houseCard, HOUSE_LEVELS, levelFor, SWEETS, type Sweet } from '../../../core/activities/maker/levels';
import { ShapeBuild, type HouseShape } from '../../../core/activities/maker/steps';
import { Palette } from '../../../core/palette';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { DecorateEngine, TRAY } from './DecorateEngine';
import { makePiece } from './pieces';
import { drawHouseStage } from './stages';

type Step = Exclude<HouseShape, 'circle'>;
const ASK: Readonly<Record<Step, string>> = {
  square: line('maker.house.ask.square'),
  triangle: line('maker.house.ask.triangle'),
  rectangle: line('maker.house.ask.rectangle'),
};
const AGAIN: Readonly<Record<Step, string>> = {
  square: line('maker.house.again.square'),
  triangle: line('maker.house.again.triangle'),
  rectangle: line('maker.house.again.rectangle'),
};

/** Spots on the walls and roof for the e2e tests. */
export const HOUSE_SPOTS = [
  { x: 380, y: 520 },
  { x: 560, y: 520 },
  { x: 470, y: 330 },
  { x: 370, y: 650 },
  { x: 570, y: 650 },
  { x: 470, y: 470 },
] as const;

/** Where the shape buttons sit while building (in the tray column). */
export function shapeAt(i: number): { x: number; y: number } {
  return { x: TRAY.cols[i % 2], y: TRAY.rows[Math.floor(i / 2)] + 60 };
}

/**
 * BD-02 Gingerbread house. L1 decorates a finished house. L2 and L3 build it
 * from shapes first (square walls, triangle roof, rectangle door; a circle
 * that does not belong), and L3 shows a picture card of three sweets to copy.
 */
export class GingerbreadView implements ActivityView {
  private readonly build: ShapeBuild | null;
  private readonly stage: Phaser.GameObjects.Graphics;
  private readonly card: Sweet[];
  private readonly buttons: Phaser.GameObjects.GameObject[] = [];
  private readonly shapeViews = new Map<HouseShape, Phaser.GameObjects.Container>();
  private engine: DecorateEngine | null = null;

  constructor(private readonly s: ActivityScene) {
    const level = HOUSE_LEVELS[levelFor(s.mode, HOUSE_LEVELS.length)];
    this.stage = s.add.graphics().setDepth(0);
    this.card = houseCard(level, s.rng);
    this.build = level.build ? new ShapeBuild(s.mode, s.rng) : null;
    if (this.build) {
      this.drawHouse();
      this.build.tray.forEach((shape, i) => {
        const at = shapeAt(i);
        const bg = s.add.graphics().setDepth(30);
        bg.fillStyle(Palette.cream, 1).fillRoundedRect(at.x - 50, at.y - 50, 100, 100, 18);
        bg.lineStyle(3, Palette.snowShade, 1).strokeRoundedRect(at.x - 50, at.y - 50, 100, 100, 18);
        const view = makePiece(s, shape, at.x, at.y).setDepth(31).setScale(0.8);
        this.shapeViews.set(shape, view);
        this.buttons.push(bg, view, tapZone(s, at.x, at.y, 100, 100, () => this.choose(shape)).setDepth(33).setName(`shape-${shape}`));
      });
      this.aim();
    } else this.decorate();
  }

  intro(): string[] {
    if (this.build) return [line('maker.house.intro-hard'), ASK[this.build.want as Step]];
    return [line('maker.house.intro'), ...this.engine!.firstGoalLine()];
  }

  private drawHouse(): void {
    const step = this.build ? this.build.step : 3;
    this.stage.clear();
    drawHouseStage(this.stage, { walls: step >= 1, roof: step >= 2, door: step >= 3 });
  }

  private aim(): void {
    const want = this.build?.want;
    if (!want) return;
    const at = shapeAt(this.build!.tray.indexOf(want));
    this.s.setTarget(at.x, at.y);
    this.s.setInstruction(ASK[want as Step]);
  }

  private choose(shape: HouseShape): void {
    const b = this.build;
    if (!b || this.s.locked || b.built) return;
    const want = b.want as Step;
    const out = b.choose(shape);
    const view = this.shapeViews.get(shape)!;
    this.s.feedback(out, {
      say: AGAIN[want],
      show: () => {
        const at = shapeAt(b.tray.indexOf(want));
        this.s.glow(at.x, at.y, 60);
      },
    });
    if (out.verdict === 'wrong') return this.s.shake(view);
    if (out.verdict !== 'right') return;
    this.drawHouse();
    view.setAlpha(0.3);
    if (!b.built) {
      this.aim();
      this.s.say(ASK[b.want as Step]);
      return;
    }
    for (const o of this.buttons) o.destroy();
    this.s.praise();
    this.decorate();
    const next = this.card.length ? line('maker.house.card') : undefined;
    this.s.setInstruction(next ?? line('maker.house.built'));
    this.s.sayThen(line('maker.house.built'), next ?? (() => undefined));
  }

  private decorate(): void {
    this.drawHouse();
    if (this.card.length) this.drawCard();
    this.engine = new DecorateEngine(this.s, {
      board: new Board(this.s.mode, houseArea, cardGoal(this.card)),
      tray: SWEETS.map((kind) => ({ kind })),
      activity: `${this.s.launch.worldId}/${this.s.launch.activityId}`,
      doneLine: line('maker.house.done'),
      goalLine: () => line('maker.house.card'),
      spots: HOUSE_SPOTS,
    });
  }

  /** L3: the picture card of sweets to copy, top left of the scene. */
  private drawCard(): void {
    const g = this.s.add.graphics().setDepth(2);
    g.fillStyle(Palette.white, 1).fillRoundedRect(90, 260, 130, 290, 18);
    g.lineStyle(5, Palette.woodDark, 1).strokeRoundedRect(90, 260, 130, 290, 18);
    this.card.forEach((kind, i) => makePiece(this.s, kind, 155, 310 + i * 90).setDepth(3).setScale(0.7));
  }
}
