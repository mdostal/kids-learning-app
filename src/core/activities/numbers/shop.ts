/**
 * The Shape Shop (story K13, plan section 5.3): find the shape, shape sorting,
 * what comes next, play coins, shopkeeper, measuring and heavier or lighter.
 * Plain rules with no Phaser, like sense.ts: the views ask what a tap or a drop
 * means and get an Outcome back. Every problem is generated from
 * content/numbers/levels.json with a seeded random generator; coin values and
 * the currency word come from content/numbers/coins.json.
 */

import coinConfig from '../../../../content/numbers/coins.json';
import type { Mode } from '../../progress';
import { beadRounds, type BeadRound } from '../pattern';
import { Activity, IGNORED, randInt, shuffle, type Outcome, type Rng } from '../rules';
import { levelFor, numberChoices, varied } from './levels';

/** A right answer that finishes one part of a round: a point, and the next part starts its hints afresh. */
abstract class StepActivity extends Activity {
  protected stepDone(): Outcome {
    this.hints.reset();
    return this.right(false, false);
  }
}

/** A right move that is not yet an answer (an apple, a coin, a block): no point, no hint. */
const MOVE: Outcome = { verdict: 'right', hint: 'none', done: false, roundDone: false };

// ---------------------------------------------------------------------------
// Shapes (MA-13, MA-14)

export const SHAPES = ['circle', 'square', 'triangle', 'rectangle', 'oval', 'star', 'heart', 'diamond'] as const;
export type Shape = (typeof SHAPES)[number];

/** Straight sides: 0 for round shapes. Star and heart are not sorted by sides. */
export const SIDES: Record<Shape, number | null> = { circle: 0, oval: 0, triangle: 3, square: 4, rectangle: 4, diamond: 4, star: null, heart: null };

/** Shop colors, each a palette color with a spoken name (the view maps them to Palette). */
export const SHOP_COLORS = ['red', 'blue', 'yellow', 'green', 'purple', 'orange'] as const;
export type ShopColor = (typeof SHOP_COLORS)[number];

/**
 * How far a shape may turn (degrees, either way) and stretch (width over height
 * as a factor) once a level allows it. The limits keep every shape itself: a
 * square never turns far enough to look like a diamond, a circle never
 * stretches into an oval, a rectangle stays clearly longer than tall.
 */
export const TURN: Record<Shape, { turn: number; stretch: [number, number] }> = {
  circle: { turn: 0, stretch: [1, 1] },
  square: { turn: 20, stretch: [1, 1] },
  triangle: { turn: 180, stretch: [0.8, 1.3] },
  rectangle: { turn: 30, stretch: [1, 1.3] },
  oval: { turn: 90, stretch: [1, 1.2] },
  star: { turn: 180, stretch: [1, 1] },
  heart: { turn: 25, stretch: [0.9, 1.15] },
  diamond: { turn: 15, stretch: [0.85, 1.1] },
};

/** One thing on the shelf or one block: a shape in a color, maybe big or small, turned or stretched. */
export interface ShapeItem {
  shape: Shape;
  color: ShopColor;
  /** 1 is the normal size; mixed levels use 0.75 to 1. */
  size: number;
  /** Degrees clockwise. */
  turn: number;
  /** Width factor (1: as drawn). */
  stretch: number;
}

function shapeItem(rng: Rng, shape: Shape, color: ShopColor, turned: boolean, mixed = false): ShapeItem {
  const t = TURN[shape];
  const turn = turned && t.turn > 0 ? randInt(rng, 8, t.turn) * (randInt(rng, 0, 1) === 0 ? -1 : 1) : 0;
  const stretch = turned ? t.stretch[0] + rng() * (t.stretch[1] - t.stretch[0]) : 1;
  return { shape, color, size: mixed ? (randInt(rng, 0, 1) === 0 ? 0.75 : 1) : 1, turn, stretch };
}

export interface ShapeHuntRound {
  target: Shape;
  /** The shelf, left to right: the target once, every other item a different shape. */
  items: ShapeItem[];
}

/** MA-13 Find the shape: "find something shaped like a circle"; tap it on the shop shelf. From L3 shapes turn and stretch, and still count. */
export class ShapeHunt extends Activity {
  readonly config: ReturnType<typeof levelFor<'shape-hunt'>>;
  readonly rounds: ShapeHuntRound[];
  round = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('shape-hunt', mode, level));
    const shapes = c.shapes as Shape[];
    const targets = varied(rng, 0, shapes.length - 1, c.rounds).map((i) => shapes[i]);
    this.rounds = targets.map((target) => {
      const others = shuffle(rng, shapes.filter((s) => s !== target)).slice(0, c.choices - 1);
      const colors = shuffle(rng, SHOP_COLORS);
      const items = shuffle(rng, [target, ...others]).map((s, i) => shapeItem(rng, s, colors[i % colors.length], c.turned));
      return { target, items };
    });
  }

  get current(): ShapeHuntRound | undefined {
    return this.rounds[this.round];
  }

  /** Where the right thing sits on the shelf. */
  get answer(): number {
    const r = this.current;
    return r ? r.items.findIndex((it) => it.shape === r.target) : -1;
  }

  tap(i: number): Outcome {
    const r = this.current;
    if (this.done || !r || i < 0 || i >= r.items.length) return IGNORED;
    if (r.items[i].shape !== r.target) return this.wrong();
    this.round++;
    return this.right(true, this.round >= this.rounds.length);
  }
}

/** A hole in the sorter box: one shape, or (L3) a group by sides. */
export type Bin = { shape: Shape; sides?: undefined } | { sides: number; shape?: undefined };

export function fits(item: ShapeItem, bin: Bin): boolean {
  return bin.shape !== undefined ? item.shape === bin.shape : SIDES[item.shape] === bin.sides;
}

export interface ShapeSortRound {
  bins: Bin[];
  blocks: ShapeItem[];
}

/** MA-14 Shape sorting: drag blocks into the sorter box's holes; L3 sorts into "3 sides", "4 sides" and "no corners". */
export class ShapeSort extends StepActivity {
  readonly config: ReturnType<typeof levelFor<'shape-sort'>>;
  readonly rounds: ShapeSortRound[];
  round = 0;
  /** Blocks already in the box this round. */
  readonly sorted = new Set<number>();

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('shape-sort', mode, level));
    const shapes = c.shapes as Shape[];
    this.rounds = Array.from({ length: c.rounds }, () => {
      const bins: Bin[] = c.bins === 'sides' ? [{ sides: 3 }, { sides: 4 }, { sides: 0 }] : shapes.map((shape) => ({ shape }));
      // Every hole gets at least one block, then the rest are random.
      const kinds = bins.map((b) => (b.shape !== undefined ? b.shape : shuffle(rng, shapes.filter((s) => SIDES[s] === b.sides))[0]));
      while (kinds.length < c.blocks) kinds.push(shapes[randInt(rng, 0, shapes.length - 1)]);
      const blocks = shuffle(rng, kinds).map((s, i) => shapeItem(rng, s, c.mixed ? SHOP_COLORS[randInt(rng, 0, SHOP_COLORS.length - 1)] : SHOP_COLORS[i % SHOP_COLORS.length], false, c.mixed));
      return { bins, blocks };
    });
  }

  get current(): ShapeSortRound | undefined {
    return this.rounds[this.round];
  }

  /** The hole block b goes in. */
  binOf(b: number): number {
    const r = this.current;
    return r ? r.bins.findIndex((bin) => fits(r.blocks[b], bin)) : -1;
  }

  /** For the hints and the e2e tests: the first block still out. */
  get next(): number | undefined {
    const r = this.current;
    if (!r) return undefined;
    const i = r.blocks.findIndex((_, k) => !this.sorted.has(k));
    return i < 0 ? undefined : i;
  }

  drop(block: number, bin: number): Outcome {
    const r = this.current;
    if (this.done || !r || this.sorted.has(block) || !r.blocks[block] || !r.bins[bin]) return IGNORED;
    if (!fits(r.blocks[block], r.bins[bin])) return this.wrong();
    this.sorted.add(block);
    if (this.sorted.size < r.blocks.length) return this.stepDone();
    this.round++;
    this.sorted.clear();
    return this.right(true, this.round >= this.rounds.length);
  }
}

// ---------------------------------------------------------------------------
// Patterns (MA-15), on the shared bead engine in ../pattern.ts

/** The shop's beads: each a color and its own shape, so patterns work without telling colors apart. */
export const SHOP_BEADS = ['red-circle', 'blue-square', 'yellow-triangle', 'green-star'] as const;
/** L3 sound patterns: clap and stomp. */
export const SOUND_BEADS = ['clap', 'stomp'] as const;
export type ShopBead = (typeof SHOP_BEADS)[number] | (typeof SOUND_BEADS)[number];

/** "AAB" -> [0, 0, 1]. */
export function unitOf(letters: string): number[] {
  return letters.split('').map((ch) => ch.charCodeAt(0) - 65);
}

export interface PatternsRound extends BeadRound<ShopBead> {
  /** The beads to drag from, left to right (the round's beads plus decoys, up to the level's `beads`). */
  choices: ShopBead[];
  sound: boolean;
}

/** MA-15 What comes next? A bead string with a gap; drag the bead that belongs. L3 adds a clap and stomp pattern. */
export class Patterns extends Activity {
  readonly config: ReturnType<typeof levelFor<'patterns'>>;
  readonly rounds: PatternsRound[];
  round = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('patterns', mode, level));
    const units = c.units.map(unitOf);
    const gap = c.gap as 'end' | 'any';
    const sounds = c.sounds ? 1 : 0;
    const seen = beadRounds<ShopBead>(rng, SHOP_BEADS, units, c.rounds - sounds, c.length, gap).map((r) => {
      const used = [...new Set(r.unit)];
      const decoys = shuffle(rng, SHOP_BEADS.filter((b) => !used.includes(b))).slice(0, Math.max(0, c.beads - used.length));
      return { ...r, choices: shuffle(rng, [...used, ...decoys]), sound: false };
    });
    // Sound rounds use two-beat units only (every L3 unit has two kinds: A and B).
    const heard = beadRounds<ShopBead>(rng, SOUND_BEADS, units, sounds, c.length, gap).map((r) => ({ ...r, choices: [...SOUND_BEADS], sound: true }));
    this.rounds = [...seen, ...heard];
  }

  get current(): PatternsRound | undefined {
    return this.rounds[this.round];
  }

  get answer(): ShopBead | undefined {
    const r = this.current;
    return r ? r.beads[r.gap] : undefined;
  }

  pick(b: ShopBead): Outcome {
    const r = this.current;
    if (this.done || !r || !r.choices.includes(b)) return IGNORED;
    if (b !== r.beads[r.gap]) return this.wrong();
    this.round++;
    return this.right(true, this.round >= this.rounds.length);
  }
}

// ---------------------------------------------------------------------------
// Money (MA-17, MA-18)

/** A play coin: our own design (plan MA-17), never a copy of real money. */
export interface Coin {
  value: number;
  color: string;
  /** Diameter in design pixels. */
  size: number;
}

/** Coin values, looks and the currency word, from content/numbers/coins.json (founder question 3). */
export const COINS: readonly Coin[] = coinConfig.coins;
export const CURRENCY = coinConfig.currency;

export function coin(value: number): Coin {
  const c = COINS.find((k) => k.value === value);
  if (!c) throw new Error(`No coin worth ${value} in content/numbers/coins.json`);
  return c;
}

/** The currency word for an amount: "1 cent", "7 cents". Spoken lines are numbers.money.<word>. */
export function currencyWord(n: number): string {
  return n === 1 ? CURRENCY.one : CURRENCY.many;
}

/** Fewest coins that make n from the given values (biggest first): the hint the glow follows. */
export function fewestCoins(n: number, values: readonly number[]): number[] {
  const out: number[] = [];
  let left = n;
  for (const v of [...values].sort((a, b) => b - a))
    while (left >= v) {
      out.push(v);
      left -= v;
    }
  return out;
}

export interface CoinsRound {
  price: number;
}

/**
 * MA-17 Play coins: a toy has a price; drag coins onto the counter to pay
 * exactly. A coin that would pay too much is a wrong try and goes back (the
 * child can always finish, since there are always 1s). Coins on the counter
 * can be taken back for free. Paying exactly is the round's point.
 */
export class Coins extends Activity {
  readonly config: ReturnType<typeof levelFor<'coins'>>;
  readonly coins: Coin[];
  readonly rounds: CoinsRound[];
  round = 0;
  /** Coins on the counter this round, in the order they went down. */
  readonly paid: number[] = [];

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('coins', mode, level));
    this.coins = c.coins.map(coin);
    this.rounds = varied(rng, c.min, c.max, c.rounds).map((price) => ({ price }));
  }

  get current(): CoinsRound | undefined {
    return this.rounds[this.round];
  }

  get total(): number {
    return this.paid.reduce((a, b) => a + b, 0);
  }

  /** What is still to pay. */
  get left(): number {
    return (this.current?.price ?? 0) - this.total;
  }

  /** The next coin the glow suggests: the biggest that still fits. */
  get hintCoin(): number | undefined {
    return fewestCoins(this.left, this.config.coins)[0];
  }

  pay(value: number): Outcome {
    const r = this.current;
    if (this.done || !r || !this.config.coins.includes(value)) return IGNORED;
    if (this.total + value > r.price) return this.wrong();
    this.paid.push(value);
    if (this.total < r.price) return MOVE;
    this.round++;
    this.paid.length = 0;
    return this.right(true, this.round >= this.rounds.length);
  }

  /** Take coin i back off the counter (never wrong). */
  takeBack(i: number): boolean {
    if (this.done || i < 0 || i >= this.paid.length) return false;
    this.paid.splice(i, 1);
    return true;
  }
}

export interface ShopChangeRound {
  /** The two prices. */
  prices: [number, number];
  total: number;
  /** What the customer pays with (0: no change step). */
  paid: number;
  change: number;
  totalChoices: number[];
  changeChoices: number[];
}

/** MA-18 Shopkeeper: an animal friend buys two toys; tap the total, then (L3) count up the change from 25 or 50. */
export class ShopChange extends StepActivity {
  readonly config: ReturnType<typeof levelFor<'shop-change'>>;
  readonly rounds: ShopChangeRound[];
  round = 0;
  /** 0: asking the total; 1: asking the change. */
  step = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('shop-change', mode, level));
    this.rounds = Array.from({ length: c.rounds }, () => {
      const paid = c.paid[randInt(rng, 0, c.paid.length - 1)];
      const top = paid > 0 ? Math.min(c.max, paid - 1) : c.max;
      const total = randInt(rng, Math.max(2, c.min + 1), top);
      const a = randInt(rng, 1, total - 1);
      const change = paid > 0 ? paid - total : 0;
      return {
        prices: [a, total - a] as [number, number],
        total,
        paid,
        change,
        totalChoices: numberChoices(rng, total, 2, top, c.choices),
        changeChoices: paid > 0 ? numberChoices(rng, change, 1, paid - 1, c.choices) : [],
      };
    });
  }

  get current(): ShopChangeRound | undefined {
    return this.rounds[this.round];
  }

  /** The number asked for now. */
  get answer(): number | undefined {
    const r = this.current;
    return r ? (this.step === 0 ? r.total : r.change) : undefined;
  }

  get choices(): number[] {
    const r = this.current;
    return r ? (this.step === 0 ? r.totalChoices : r.changeChoices) : [];
  }

  answerWith(k: number): Outcome {
    const r = this.current;
    if (this.done || !r || !this.choices.includes(k)) return IGNORED;
    if (k !== this.answer) return this.wrong();
    if (this.step === 0 && r.paid > 0) {
      this.step = 1;
      return this.stepDone();
    }
    this.round++;
    this.step = 0;
    return this.right(true, this.round >= this.rounds.length);
  }
}

// ---------------------------------------------------------------------------
// Measuring (MA-19, MA-20)

export interface MeasureRound {
  task: 'longer' | 'order' | 'blocks';
  /** Lengths in blocks: two ribbons (longer), three heights (order) or the one ribbon (blocks). */
  lengths: number[];
  /** longer: which the child is asked for. */
  ask: 'longer' | 'shorter' | 'taller';
  /** blocks: number buttons for "how many blocks long?". */
  choices: number[];
}

/**
 * MA-19 Measuring: L1 tap the longer or shorter ribbon; L2 tap three plants
 * from shortest to tallest; L3 drag blocks along a ribbon (each one snaps to
 * the end of the last, the first to the ribbon's start, so there are never
 * gaps), then tap how many blocks long it is.
 */
export class Measure extends StepActivity {
  readonly config: ReturnType<typeof levelFor<'measure'>>;
  readonly rounds: MeasureRound[];
  round = 0;
  /** order: how many are already tapped; blocks: how many blocks are down. */
  placed = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('measure', mode, level));
    const task = c.task as MeasureRound['task'];
    this.rounds = Array.from({ length: c.rounds }, (_, i) => {
      if (task === 'blocks') {
        const n = randInt(rng, c.min, c.max);
        return { task, lengths: [n], ask: 'longer' as const, choices: numberChoices(rng, n, 1, c.max, c.choices) };
      }
      // Lengths at least two blocks apart, so the difference is easy to see.
      const count = task === 'longer' ? 2 : 3;
      const pool = shuffle(rng, Array.from({ length: c.max - c.min + 1 }, (_, k) => c.min + k));
      const lengths: number[] = [];
      for (const n of pool) if (lengths.length < count && lengths.every((m) => Math.abs(m - n) >= 2)) lengths.push(n);
      const ask = task === 'order' ? ('taller' as const) : i % 2 === 0 ? ('longer' as const) : ('shorter' as const);
      return { task, lengths, ask, choices: [] };
    });
    // Mix longer and shorter so it is not always the same question.
    if (task === 'longer') {
      const asks = shuffle(rng, this.rounds.map((r) => r.ask));
      this.rounds.forEach((r, k) => (r.ask = asks[k]));
    }
  }

  get current(): MeasureRound | undefined {
    return this.rounds[this.round];
  }

  /** longer: the ribbon asked for. order: the next one to tap (shortest first). */
  get answer(): number {
    const r = this.current;
    if (!r) return -1;
    if (r.task === 'longer') {
      const pick = r.ask === 'shorter' ? Math.min(...r.lengths) : Math.max(...r.lengths);
      return r.lengths.indexOf(pick);
    }
    if (r.task === 'order') return r.lengths.indexOf([...r.lengths].sort((a, b) => a - b)[this.placed]);
    return r.lengths[0];
  }

  /** blocks: every block is down; now ask how many. */
  get covered(): boolean {
    const r = this.current;
    return !!r && r.task === 'blocks' && this.placed >= r.lengths[0];
  }

  /** Tap ribbon or plant i (longer and order). */
  tap(i: number): Outcome {
    const r = this.current;
    if (this.done || !r || r.task === 'blocks' || i < 0 || i >= r.lengths.length) return IGNORED;
    if (r.task === 'order' && [...r.lengths].sort((a, b) => a - b).indexOf(r.lengths[i]) < this.placed) return IGNORED;
    if (i !== this.answer) return this.wrong();
    if (r.task === 'order' && ++this.placed < r.lengths.length) return this.stepDone();
    return this.next();
  }

  /** blocks: put one block down; it snaps to slot `placed` (0 is the ribbon's start). Returns the slot, or -1. */
  addBlock(): number {
    const r = this.current;
    if (this.done || !r || r.task !== 'blocks' || this.covered) return -1;
    return this.placed++;
  }

  /** blocks: how many blocks long? */
  count(k: number): Outcome {
    const r = this.current;
    if (this.done || !r || !this.covered || !r.choices.includes(k)) return IGNORED;
    if (k !== r.lengths[0]) return this.wrong();
    return this.next();
  }

  private next(): Outcome {
    this.round++;
    this.placed = 0;
    return this.right(true, this.round >= this.rounds.length);
  }
}

/**
 * Things to weigh: pictures children already know, in three clear groups, so
 * every pair is obvious without a scale (a pin is lighter than a cake, a cake
 * lighter than a pig). Pairs and orders always take different groups.
 */
export const WEIGHTS: readonly (readonly string[])[] = [
  ['pin', 'pen', 'hat'],
  ['cup', 'duck', 'cake'],
  ['watermelon', 'pig', 'dog'],
];

export function weightOf(thing: string): number {
  return WEIGHTS.findIndex((g) => g.includes(thing));
}

export interface BalanceRound {
  task: 'heavier' | 'order' | 'weights';
  /** heavier and order: the things, left to right. */
  things: string[];
  ask: 'heavier' | 'lighter';
  /** weights: the two weights on the left pan, and the number weights to pick from. */
  left: [number, number];
  choices: number[];
}

/**
 * MA-20 Heavier or lighter: L1 two things on the balance; it tips, and the
 * child taps the heavier (or lighter) one. L2 tap three things from lightest
 * to heaviest. L3 the left pan holds two number weights (4 and 3); drag the
 * one weight that balances it (7).
 */
export class Balance extends StepActivity {
  readonly config: ReturnType<typeof levelFor<'balance'>>;
  readonly rounds: BalanceRound[];
  round = 0;
  placed = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('balance', mode, level));
    const task = c.task as BalanceRound['task'];
    const asks = shuffle(rng, Array.from({ length: c.rounds }, (_, i) => (i % 2 === 0 ? 'heavier' : 'lighter') as 'heavier' | 'lighter'));
    this.rounds = asks.map((ask) => {
      if (task === 'weights') {
        const sum = randInt(rng, Math.max(2, c.min), c.max);
        const a = randInt(rng, 1, sum - 1);
        return { task, things: [], ask, left: [a, sum - a] as [number, number], choices: numberChoices(rng, sum, 1, c.max, c.choices) };
      }
      const groups = shuffle(rng, [0, 1, 2]).slice(0, task === 'heavier' ? 2 : 3);
      const things = groups.map((g) => WEIGHTS[g][randInt(rng, 0, WEIGHTS[g].length - 1)]);
      return { task, things, ask: task === 'order' ? ('heavier' as const) : ask, left: [0, 0] as [number, number], choices: [] };
    });
  }

  get current(): BalanceRound | undefined {
    return this.rounds[this.round];
  }

  /** heavier: the thing asked for; order: the next to tap (lightest first); weights: the weight that balances. */
  get answer(): number {
    const r = this.current;
    if (!r) return -1;
    if (r.task === 'weights') return r.left[0] + r.left[1];
    const w = r.things.map(weightOf);
    if (r.task === 'heavier') return w.indexOf(r.ask === 'heavier' ? Math.max(...w) : Math.min(...w));
    return w.indexOf([...w].sort((a, b) => a - b)[this.placed]);
  }

  tap(i: number): Outcome {
    const r = this.current;
    if (this.done || !r || r.task === 'weights' || i < 0 || i >= r.things.length) return IGNORED;
    const w = r.things.map(weightOf);
    if (r.task === 'order' && [...w].sort((a, b) => a - b).indexOf(w[i]) < this.placed) return IGNORED;
    if (i !== this.answer) return this.wrong();
    if (r.task === 'order' && ++this.placed < r.things.length) return this.stepDone();
    return this.next();
  }

  /** weights: drop number weight k on the empty pan. */
  weigh(k: number): Outcome {
    const r = this.current;
    if (this.done || !r || r.task !== 'weights' || !r.choices.includes(k)) return IGNORED;
    if (k !== this.answer) return this.wrong();
    return this.next();
  }

  private next(): Outcome {
    this.round++;
    this.placed = 0;
    return this.right(true, this.round >= this.rounds.length);
  }
}
