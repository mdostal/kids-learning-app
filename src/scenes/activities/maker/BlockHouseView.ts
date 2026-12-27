import Phaser from 'phaser';
import { line } from '../../../content';
import { Board } from '../../../core/activities/maker/board';
import { BLOCK_HOUSE_LEVELS, BLOCKS, BlockHouse, blockHouseArea, HOUSE_PARTS, SLOTS, type Block, type PositionStep, type Slot } from '../../../core/activities/maker/house';
import { Palette } from '../../../core/palette';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { DecorateEngine } from './DecorateEngine';
import { isCalm } from '../numbers/kit';
import { blockAt, K16_TARGET, SLOT_AT } from './layout';
import { makePiece } from './pieces';
import { drawBlockCard, drawBlockHouseStage } from './stages';

const ASK: Readonly<Record<Block, string>> = {
  square: line('maker.block-house.block.square'),
  triangle: line('maker.block-house.block.triangle'),
  rectangle: line('maker.block-house.block.rectangle'),
  circle: line('maker.block-house.block.circle'),
};
const GOAL: Readonly<Record<string, string>> = {
  'door-under': line('maker.block-house.goal.door-under'),
  'chimney-top': line('maker.block-house.goal.chimney-top'),
  'window-left': line('maker.block-house.goal.window-left'),
  'window-right': line('maker.block-house.goal.window-right'),
  'tree-beside': line('maker.block-house.goal.tree-beside'),
};
/** The piece a position step puts on the house. */
const PART_KIND: Readonly<Record<PositionStep['part'], string>> = {
  door: 'house-door',
  chimney: 'chimney',
  window: 'window-square',
  tree: 'garden-tree',
  flower: 'garden-flower',
};

/** Spots on the house and garden for the e2e tests, clear of the L3 parts. */
export const BLOCK_HOUSE_SPOTS = [
  { x: 180, y: 700 },
  { x: 420, y: 600 },
  { x: 800, y: 720 },
  { x: 300, y: 540 },
  { x: 640, y: 720 },
  { x: 160, y: 560 },
] as const;

/**
 * BD-06 Build a house. L1 decorates a finished house; L2 copies a picture
 * card of blocks first (bottom up); L3 then follows position words ("the door
 * under the round window") before decorating.
 */
export class BlockHouseView implements ActivityView {
  private readonly house: BlockHouse;
  private readonly stage: Phaser.GameObjects.Graphics;
  private readonly temp: Phaser.GameObjects.GameObject[] = [];
  private readonly blockViews = new Map<Block, Phaser.GameObjects.Container>();
  private readonly parts: { kind: string; x: number; y: number }[] = [];
  engine: DecorateEngine | null = null;

  constructor(private readonly s: ActivityScene) {
    this.house = new BlockHouse(s.mode, s.rng, BLOCK_HOUSE_LEVELS[s.level]);
    this.stage = s.add.graphics().setDepth(0);
    if (this.house.card.length) {
      drawBlockCard(s.add.graphics().setDepth(2), this.house.card);
      this.showBlocks();
    } else this.decorate();
    this.draw();
  }

  intro(): string[] {
    const h = this.house;
    if (h.phase === 'card') return [line('maker.block-house.card'), ASK[h.wantBlock!]];
    if (h.phase === 'place') return [GOAL[h.step!.id]];
    return [line('maker.block-house.intro')];
  }

  private draw(): void {
    this.stage.clear();
    drawBlockHouseStage(this.stage, this.house.phase === 'card' ? this.house.card.slice(0, this.house.blocksBuilt) : 'house');
  }

  // Copy the card ------------------------------------------------------------

  private showBlocks(): void {
    const s = this.s;
    BLOCKS.forEach((b, i) => {
      const at = blockAt(i);
      const bg = s.add.graphics().setDepth(30);
      bg.fillStyle(Palette.cream, 1).fillRoundedRect(at.x - 50, at.y - 50, 100, 100, 18);
      bg.lineStyle(3, Palette.snowShade, 1).strokeRoundedRect(at.x - 50, at.y - 50, 100, 100, 18);
      const view = makePiece(s, b, at.x, at.y).setDepth(31).setScale(0.8);
      this.blockViews.set(b, view);
      this.temp.push(bg, view, tapZone(s, at.x, at.y, K16_TARGET, K16_TARGET, () => this.choose(b)).setDepth(33).setName(`block-${b}`));
    });
    this.aimBlock();
  }

  private aimBlock(): void {
    const want = this.house.wantBlock;
    if (!want) return;
    const at = blockAt(BLOCKS.indexOf(want));
    this.s.setTarget(at.x, at.y);
    this.s.setInstruction(ASK[want]);
  }

  private choose(b: Block): void {
    const h = this.house;
    if (this.s.locked || h.phase !== 'card') return;
    const want = h.wantBlock!;
    const out = h.choose(b);
    this.s.feedback(out, {
      say: [line('maker.block-house.again'), ASK[want]],
      show: () => {
        const at = blockAt(BLOCKS.indexOf(want));
        this.s.glow(at.x, at.y, 60);
      },
    }, true); // the house is built, not the game: decorating comes next
    if (out.verdict === 'wrong') return this.s.shake(this.blockViews.get(b)!);
    if (out.verdict !== 'right') return;
    this.draw();
    if (h.phase === 'card') {
      this.aimBlock();
      this.s.hear([ASK[h.wantBlock!]]);
      return;
    }
    for (const o of this.temp.splice(0)) o.destroy();
    this.s.praise();
    const next = h.step ? GOAL[h.step.id] : line('maker.block-house.decorate');
    if (h.step) this.showSlots();
    else this.decorate();
    this.s.setInstruction(next);
    this.s.sayThenAsk(line('maker.block-house.built'), () => this.s.hear([next]));
  }

  // Position words -------------------------------------------------------------

  private showSlots(): void {
    for (const slot of SLOTS) {
      const at = SLOT_AT[slot];
      this.temp.push(tapZone(this.s, at.x, at.y, K16_TARGET, K16_TARGET, () => this.put(slot)).setDepth(33).setName(`slot-${slot}`));
    }
    this.aimSlot();
  }

  private aimSlot(): void {
    const step = this.house.step;
    if (!step) return;
    this.s.setTarget(SLOT_AT[step.slot].x, SLOT_AT[step.slot].y);
    this.s.setInstruction(GOAL[step.id]);
  }

  private put(slot: Slot): void {
    const h = this.house;
    const step = h.step;
    if (this.s.locked || !step) return;
    const out = h.put(slot);
    this.s.feedback(out, {
      say: [line('maker.block-house.place-again'), GOAL[step.id]],
      show: () => this.s.glow(SLOT_AT[step.slot].x, SLOT_AT[step.slot].y, 60),
    }, true);
    if (out.verdict !== 'right') return;
    const at = SLOT_AT[step.slot];
    const kind = PART_KIND[step.part];
    this.parts.push({ kind, x: at.x, y: at.y });
    const view = makePiece(this.s, kind, at.x, at.y).setDepth(10);
    this.temp.push(view);
    if (!isCalm(this.s)) this.s.pop(view);
    if (h.step) {
      this.aimSlot();
      this.s.hear([GOAL[h.step.id]]);
      return;
    }
    for (const o of this.temp.splice(0)) o.destroy();
    this.s.praise();
    this.decorate();
    this.s.setInstruction(line('maker.block-house.decorate'));
    this.s.hear([line('maker.block-house.decorate')]);
  }

  // Decorate -------------------------------------------------------------------

  private decorate(): void {
    const board = new Board(this.s.mode, blockHouseArea);
    // The parts placed by the position words stay on the house (and can be moved).
    if (this.parts.length) board.setUp(this.parts);
    this.engine = new DecorateEngine(this.s, {
      board,
      tray: HOUSE_PARTS.map((kind) => ({ kind })),
      activity: `${this.s.launch.worldId}/${this.s.launch.activityId}`,
      doneLine: line('maker.block-house.done'),
      spots: BLOCK_HOUSE_SPOTS,
      record: true,
    });
  }
}
