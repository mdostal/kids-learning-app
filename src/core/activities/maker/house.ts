/**
 * BD-06 Build a house (story K16, plan 5.5): build a house from shape
 * blocks, then add windows, a door, a chimney and a garden.
 *
 * - L1: free. The house is already built; the child decorates it (the
 *   decorate engine: five parts for the star).
 * - L2: a picture card shows a house of three blocks. The child taps the
 *   blocks in the card's order (bottom to top); a wrong block gets a spoken
 *   hint, then the right one glows. Then decorate.
 * - L3: the card, then position words: "the door under the round window".
 *   The child taps where the part goes among the house's slots; a wrong
 *   slot gets a hint, then the right slot glows. Then decorate.
 *
 * Plain TypeScript, no Phaser. The decorate part is a Board (board.ts).
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { rectArea, type Area } from './board';

/** The shape blocks on the buttons; each one is a different shape and color. */
export const BLOCKS = ['square', 'triangle', 'rectangle', 'circle'] as const;
export type Block = (typeof BLOCKS)[number];

/** Houses a picture card can show, bottom block first (a wall, then what goes on it). */
export const HOUSE_CARDS: readonly (readonly Block[])[] = [
  ['square', 'triangle', 'circle'],
  ['square', 'square', 'triangle'],
  ['rectangle', 'triangle', 'circle'],
  ['square', 'rectangle', 'triangle'],
  ['rectangle', 'square', 'triangle'],
];

/** Where a part can go on the built house (L3). Names are what Nubbin says, never shown. */
export const SLOTS = ['roof-top', 'round-window', 'under-round', 'left-wall', 'right-wall', 'beside-house'] as const;
export type Slot = (typeof SLOTS)[number];

/** L3's position steps: a part, and the slot the words point to. */
export interface PositionStep {
  /** The line id ending: maker.block-house.goal.<id>. */
  id: string;
  part: 'door' | 'chimney' | 'window' | 'tree' | 'flower';
  slot: Slot;
}

export const POSITION_STEPS: readonly PositionStep[] = [
  { id: 'door-under', part: 'door', slot: 'under-round' },
  { id: 'chimney-top', part: 'chimney', slot: 'roof-top' },
  { id: 'window-left', part: 'window', slot: 'left-wall' },
  { id: 'window-right', part: 'window', slot: 'right-wall' },
  { id: 'tree-beside', part: 'tree', slot: 'beside-house' },
];

export interface BlockHouseLevel {
  /** Copy a picture card of blocks first. */
  card: boolean;
  /** How many position steps after the card. */
  steps: number;
}

export const BLOCK_HOUSE_LEVELS: readonly BlockHouseLevel[] = [
  { card: false, steps: 0 },
  { card: true, steps: 0 },
  { card: true, steps: 2 },
];

/** The house on the stage (the decorate area is the house and its garden). */
export const BLOCK_HOUSE = { cx: 420, base: 720, wall: 300, height: 220, roof: 150 } as const;
/** Decorate anywhere on the house or in the garden around it (the stage minus the tray edge). */
export const blockHouseArea: Area = rectArea(110, 280, 840, 760);

/** Parts and garden in the decorate tray. */
export const HOUSE_PARTS = ['window-square', 'window-round', 'house-door', 'chimney', 'garden-flower', 'garden-bush', 'garden-tree', 'fence'] as const;

export type Phase = 'card' | 'place' | 'decorate';

export class BlockHouse extends Activity {
  readonly card: readonly Block[];
  readonly steps: readonly PositionStep[];
  private built = 0;
  private placed = 0;

  constructor(mode: Mode, rng: Rng, readonly level: BlockHouseLevel) {
    super(mode);
    this.card = level.card ? shuffle(rng, HOUSE_CARDS)[0] : [];
    this.steps = level.steps ? shuffle(rng, POSITION_STEPS).slice(0, level.steps) : [];
    // Nothing to build or place: straight to decorating, and this part is done.
    if (!this.card.length && !this.steps.length) this.done = true;
  }

  get phase(): Phase {
    if (this.built < this.card.length) return 'card';
    if (this.placed < this.steps.length) return 'place';
    return 'decorate';
  }

  /** How many card blocks are on the house so far. */
  get blocksBuilt(): number {
    return this.built;
  }

  /** The block the card wants next. */
  get wantBlock(): Block | undefined {
    return this.card[this.built];
  }

  /** The position step being asked. */
  get step(): PositionStep | undefined {
    return this.phase === 'place' ? this.steps[this.placed] : undefined;
  }

  /** Steps finished so far (the view draws their parts on the house). */
  get placedSteps(): readonly PositionStep[] {
    return this.steps.slice(0, this.placed);
  }

  /** The card and every position step are done: what is left is free decorating. */
  private get copied(): boolean {
    return this.phase === 'decorate';
  }

  /** Tap a shape block while copying the card. */
  choose(block: Block): Outcome {
    if (this.phase !== 'card') return IGNORED;
    if (block !== this.wantBlock) return this.wrong();
    this.built++;
    return this.right(true, this.copied);
  }

  /** Tap a slot on the house for the position step. */
  put(slot: Slot): Outcome {
    const step = this.step;
    if (!step) return IGNORED;
    if (slot !== step.slot) return this.wrong();
    this.placed++;
    return this.right(true, this.copied);
  }
}
