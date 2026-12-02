/**
 * The guided steps some decorating activities have before the free
 * decorating starts (plan 5.5). These do have right and wrong answers, with
 * the usual hint ladder: a spoken hint, then the right piece glows.
 *
 * - ShapeBuild (BD-02 L2, L3): build the gingerbread house from shapes.
 * - SnowStack (BD-08): stack snowballs biggest to smallest; L3 builds two
 *   friends and asks which is taller.
 * - SymbolOrder (BD-04 L3): Nubbin names a Kwanzaa symbol, the child picks it.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';

/** Pieces of the gingerbread house frame. */
export type HouseShape = 'square' | 'triangle' | 'rectangle' | 'circle';

/** Walls first, then the roof on top, then the door. */
export const HOUSE_STEPS: readonly HouseShape[] = ['square', 'triangle', 'rectangle'];
/** The tray for building: the three parts and a circle that is not part of the house. */
export const HOUSE_TRAY: readonly HouseShape[] = ['square', 'triangle', 'rectangle', 'circle'];

export class ShapeBuild extends Activity {
  step = 0;
  readonly tray: HouseShape[];

  constructor(mode: Mode, rng: Rng) {
    super(mode);
    this.tray = shuffle(rng, HOUSE_TRAY);
  }

  /** The shape the house needs next (undefined once built). */
  get want(): HouseShape | undefined {
    return HOUSE_STEPS[this.step];
  }

  get built(): boolean {
    return this.step >= HOUSE_STEPS.length;
  }

  choose(shape: HouseShape): Outcome {
    if (this.built || !this.tray.includes(shape)) return IGNORED;
    if (shape !== this.want) return this.wrong();
    this.step++;
    return this.right(true, this.built);
  }
}

/** Snowball sizes, biggest first. */
export const BALL_SIZES = ['big', 'middle', 'small'] as const;
export type BallSize = (typeof BALL_SIZES)[number];

export interface SnowLevel {
  /** The glowing ring shows which ball goes next from the start. */
  glow: boolean;
  /** Balls per friend; two friends of different heights in L3. */
  friends: readonly number[];
}

export const SNOW_LEVELS: readonly SnowLevel[] = [
  { glow: true, friends: [3] },
  { glow: false, friends: [3] },
  { glow: false, friends: [3, 2] },
];

export interface Ball {
  id: number;
  friend: number;
  size: BallSize;
  stacked: boolean;
}

export type SnowPhase = 'stack' | 'taller' | 'built';

export class SnowStack extends Activity {
  readonly balls: Ball[];
  /** Friend sizes in balls (L3: one tall, one short, in a random order). */
  readonly friends: number[];
  friend = 0;
  phase: SnowPhase = 'stack';

  constructor(
    mode: Mode,
    readonly level: SnowLevel,
    rng: Rng,
  ) {
    super(mode);
    this.friends = level.friends.length > 1 ? shuffle(rng, level.friends) : [...level.friends];
    let id = 0;
    this.balls = this.friends.flatMap((n, friend) => BALL_SIZES.slice(0, n).map((size) => ({ id: id++, friend, size, stacked: false })));
  }

  /** The balls of the friend being built, still on the ground. */
  get ground(): Ball[] {
    return this.balls.filter((b) => b.friend === this.friend && !b.stacked);
  }

  /** The ball that goes on the stack next. */
  get next(): Ball | undefined {
    return this.phase === 'stack' ? this.ground[0] : undefined;
  }

  /** How many balls are on friend f's stack. */
  height(f: number): number {
    return this.balls.filter((b) => b.friend === f && b.stacked).length;
  }

  /** The taller friend (L3). */
  get taller(): number {
    return this.friends.indexOf(Math.max(...this.friends));
  }

  /** Tap a ball on the ground to put it on the stack. */
  stack(id: number): Outcome {
    const ball = this.balls.find((b) => b.id === id);
    if (this.phase !== 'stack' || !ball || ball.stacked || ball.friend !== this.friend) return IGNORED;
    if (ball !== this.next) return this.wrong();
    ball.stacked = true;
    if (this.ground.length > 0) return this.right(false, false);
    if (this.friend < this.friends.length - 1) {
      this.friend++;
      return this.right(true, false);
    }
    this.phase = this.friends.length > 1 ? 'taller' : 'built';
    return this.right(true, this.phase === 'built');
  }

  /** L3: tap the taller friend. */
  pickTaller(f: number): Outcome {
    if (this.phase !== 'taller' || f < 0 || f >= this.friends.length) return IGNORED;
    if (f !== this.taller) return this.wrong();
    this.phase = 'built';
    return this.right(true, true);
  }
}

/** The seven Kwanzaa symbols (docs/sources.md), the mat first. */
export const KWANZAA_SYMBOLS = ['mkeka', 'kinara', 'mishumaa', 'mazao', 'muhindi', 'kikombe', 'zawadi'] as const;
export type KwanzaaSymbol = (typeof KWANZAA_SYMBOLS)[number];

/** L3: Nubbin names each symbol in turn (the mat is always laid first) and the child picks it from the tray. */
export class SymbolOrder extends Activity {
  readonly order: KwanzaaSymbol[];
  index = 0;

  constructor(mode: Mode, rng: Rng) {
    super(mode);
    this.order = ['mkeka', ...shuffle(rng, KWANZAA_SYMBOLS.slice(1))];
  }

  get want(): KwanzaaSymbol | undefined {
    return this.order[this.index];
  }

  get complete(): boolean {
    return this.index >= this.order.length;
  }

  choose(symbol: KwanzaaSymbol): Outcome {
    if (this.complete) return IGNORED;
    if (symbol !== this.want) return this.wrong();
    this.index++;
    return this.right(true, this.complete);
  }
}
