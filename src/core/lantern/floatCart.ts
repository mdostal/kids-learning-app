/**
 * Ice Cream & Hot Cocoa Float Cart (PANT-2842, docs/plan/float-cart.md): a treats cart in the Shape
 * Shop. A child scoops sorbets onto a waffle cone, a cup or a mug, pours hot cocoa, swirls whipped
 * cream, stacks marshmallow faces and pops in a cinnamon stick, then rings the bell to serve it.
 *
 * Guided Light teaches flavour colours, counting scoops and warm versus cold; Guided Deeper asks for
 * exact 3-layer orders from memory (bottom, middle, top); free play is the open sandbox with towers of
 * up to ten wobbling scoops. A wrong tap never fails: it is not added, and the lesson cue is said again.
 */
export const flavors = ['strawberry', 'lemon', 'mint', 'blueberry', 'grape', 'orange', 'vanilla', 'chocolate'] as const;
export type Flavor = (typeof flavors)[number];
/** What can be stacked: a sorbet scoop, hot cocoa (poured into a mug first), whipped cream or a marshmallow. */
export const toppings = ['cocoa', 'cream', 'mallow'] as const;
export type Topping = (typeof toppings)[number];
export type Layer = Flavor | Topping;
export const holders = ['cone', 'cup', 'mug'] as const;
export type Holder = (typeof holders)[number];

/** The flavour colours taught in Guided Light (the colour is what the child sees and hears). */
export const flavorColors: Record<Flavor, string> = {
  strawberry: 'pink', lemon: 'yellow', mint: 'green', blueberry: 'blue',
  grape: 'purple', orange: 'orange', vanilla: 'white', chocolate: 'brown',
};

/** The tallest tower: ten scoops wobble, an eleventh would topple. */
export const TOWER = 10;
/** Served treats kept on the happy-customer counter; the oldest leaves when a new one is served. */
export const COUNTER = 8;

export interface Treat {
  holder: Holder;
  /** Bottom first. */
  layers: Layer[];
  /** A cinnamon stick poked in the top. */
  stick: boolean;
}

export function emptyTreat(holder: Holder = 'cone'): Treat {
  return { holder, layers: [], stick: false };
}

export function isFlavor(layer: Layer): layer is Flavor {
  return (flavors as readonly string[]).includes(layer);
}

/** Cocoa is poured into an empty mug; everything else stacks anywhere, up to the tallest tower. */
export function fits(treat: Treat, layer: Layer): boolean {
  if (treat.layers.length >= TOWER) return false;
  if (layer === 'cocoa') return treat.holder === 'mug' && treat.layers.length === 0;
  return true;
}

/** What the treat is called, for the counter and screen readers. */
export function treatName(t: Treat): string {
  if (t.layers[0] === 'cocoa') return 'hot cocoa';
  const scoops = t.layers.filter(isFlavor).length;
  if (scoops >= 5) return 'scoop tower';
  if (t.layers.filter((l) => l === 'mallow').length >= 3) return 'marshmallow monster';
  if (!t.layers.length) return 'empty ' + t.holder;
  return t.holder === 'cone' ? 'ice cream cone' : t.holder === 'cup' ? 'sundae' : 'float';
}

// Lessons ----------------------------------------------------------------------

/** Treats sorted warm or cold in Guided Light. */
export const sortItems = { sorbet: 'cold', cocoa: 'warm', ice: 'cold', pie: 'warm' } as const;
export type SortItem = keyof typeof sortItems;
export type Side = 'warm' | 'cold';

/** One step of Guided Light. The cue is the line spoken for it. */
export type LightGoal =
  | { kind: 'flavor'; cue: string; flavor: Flavor }
  | { kind: 'count'; cue: string; n: number }
  | { kind: 'sort'; cue: string; item: SortItem };

export const LIGHT_GOALS: readonly LightGoal[] = [
  { kind: 'flavor', cue: 'pink', flavor: 'strawberry' },
  { kind: 'flavor', cue: 'green', flavor: 'mint' },
  { kind: 'count', cue: 'three', n: 3 },
  { kind: 'count', cue: 'five', n: 5 },
  { kind: 'sort', cue: 'sort-sorbet', item: 'sorbet' },
  { kind: 'sort', cue: 'sort-cocoa', item: 'cocoa' },
  { kind: 'sort', cue: 'sort-ice', item: 'ice' },
  { kind: 'sort', cue: 'sort-pie', item: 'pie' },
];

/** One Guided Deeper order: three layers, bottom to top, in the holder it names. */
export interface Order {
  cue: string;
  holder: Holder;
  layers: readonly [Layer, Layer, Layer];
}

export const ORDERS: readonly Order[] = [
  { cue: 'order1', holder: 'cone', layers: ['lemon', 'strawberry', 'blueberry'] },
  { cue: 'order2', holder: 'mug', layers: ['cocoa', 'cream', 'mallow'] },
  { cue: 'order3', holder: 'cup', layers: ['mint', 'grape', 'cream'] },
];

/** The cue for the next layer of an order once the bottom is in. */
const LAYER_CUES = ['', 'middle', 'top'];

// Saving -------------------------------------------------------------------------

export interface CartSave {
  /** Guided goals finished: 0, 1 (colours, counting, warm and cold) or 2 (and the orders). */
  done: number;
  /** Served treats on the counter, oldest first. */
  counter: Treat[];
}

export function parseTreat(v: unknown): Treat | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  if (!holders.includes(o.holder as Holder)) return undefined;
  const treat = emptyTreat(o.holder as Holder);
  if (Array.isArray(o.layers)) {
    for (const l of o.layers) {
      if ((isFlavor(l as Layer) || toppings.includes(l as Topping)) && fits(treat, l as Layer)) treat.layers.push(l as Layer);
    }
  }
  treat.stick = o.stick === true;
  return treat;
}

export function parseCart(v: unknown): CartSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const done = o.done === 1 || o.done === 2 ? o.done : 0;
  const counter: Treat[] = [];
  if (Array.isArray(o.counter)) {
    for (const t of o.counter.slice(-COUNTER)) {
      const treat = parseTreat(t);
      if (treat) counter.push(treat);
    }
  }
  if (!done && !counter.length) return undefined;
  return { done, counter };
}

function copy(t: Treat): Treat {
  return { ...t, layers: [...t.layers] };
}

// The game -----------------------------------------------------------------------

/** What a tap did: moved the lesson on, changed the treat without finishing a step, or could not apply. */
export type Result = 'good' | 'changed' | 'wrong';

/** Where a step stands: still building, ready to serve, or a warm-or-cold sort. */
export type Phase = 'build' | 'serve' | 'sort';

export class FloatCart {
  free: boolean;
  done: number;
  level: number;
  /** Which goal of the level is being worked on. */
  step = 0;
  treat: Treat;
  counter: Treat[];
  /** The last treat served, waved off to a happy customer. */
  served?: Treat;

  constructor(save?: CartSave) {
    this.done = save?.done ?? 0;
    this.free = this.done >= 2;
    this.level = this.done % 2;
    this.counter = save?.counter.map(copy) ?? [];
    this.treat = this.startTreat();
  }

  get lightGoal(): LightGoal | undefined {
    return !this.free && this.level === 0 ? LIGHT_GOALS[this.step] : undefined;
  }

  get order(): Order | undefined {
    return !this.free && this.level === 1 ? ORDERS[this.step] : undefined;
  }

  get phase(): Phase {
    const goal = this.lightGoal;
    if (goal) {
      if (goal.kind === 'sort') return 'sort';
      if (goal.kind === 'flavor') return this.treat.layers.includes(goal.flavor) ? 'serve' : 'build';
      return this.treat.layers.length === goal.n ? 'serve' : 'build';
    }
    const order = this.order;
    if (order) return this.treat.layers.length === order.layers.length ? 'serve' : 'build';
    return 'build';
  }

  /** The layer a Guided Deeper order is waiting for. */
  get want(): Layer | undefined {
    const order = this.order;
    return order && this.phase === 'build' ? order.layers[this.treat.layers.length] : undefined;
  }

  /** The cue to say now. */
  get cue(): string {
    if (this.free) return 'free';
    if (this.phase === 'serve') return 'serve';
    if (this.lightGoal) return this.lightGoal.cue;
    const order = this.order!;
    return this.treat.layers.length ? LAYER_CUES[this.treat.layers.length] : order.cue;
  }

  /** True when the current lesson was just finished (the caller cheers, then calls next()). */
  get finished(): boolean {
    const goals = this.level === 0 ? LIGHT_GOALS : ORDERS;
    return !this.free && this.step >= goals.length;
  }

  save(): CartSave {
    return { done: this.done, counter: this.counter.map(copy) };
  }

  /** Scoop, pour, swirl or stack one layer on top. */
  add(layer: Layer): Result {
    if (!fits(this.treat, layer)) return 'wrong';
    if (this.free) {
      this.treat.layers.push(layer);
      return 'changed';
    }
    if (this.phase !== 'build') return 'wrong';
    const goal = this.lightGoal;
    if (goal?.kind === 'flavor') {
      if (layer !== goal.flavor) return 'wrong';
    } else if (goal?.kind === 'count') {
      if (!isFlavor(layer)) return 'wrong';
    } else if (layer !== this.want) return 'wrong';
    this.treat.layers.push(layer);
    return (this.phase as Phase) === 'serve' ? 'good' : 'changed';
  }

  /** Swap the cone, cup or mug (free play only: a lesson hands the right one over). Cocoa stays only in a mug. */
  hold(holder: Holder): Result {
    if (!this.free) return 'wrong';
    this.treat.holder = holder;
    if (holder !== 'mug' && this.treat.layers[0] === 'cocoa') this.treat.layers.shift();
    return 'changed';
  }

  /** Poke in (or pull out) a cinnamon stick: free play only. */
  toggleStick(): Result {
    if (!this.free) return 'wrong';
    this.treat.stick = !this.treat.stick;
    return 'changed';
  }

  /** Put a Guided Light treat by the freezer or the stove. */
  sort(side: Side): Result {
    const goal = this.lightGoal;
    if (goal?.kind !== 'sort' || sortItems[goal.item] !== side) return 'wrong';
    this.step++;
    this.treat = this.startTreat();
    return 'good';
  }

  /** Slurp the treat away (free play only: a lesson never loses work). */
  slurp(): boolean {
    if (!this.free) return false;
    this.treat = emptyTreat(this.treat.holder);
    return true;
  }

  /** Ring the bell: the treat goes to the counter, the cart gets a fresh holder, and a lesson moves on. */
  serve(): Result {
    if (!this.treat.layers.length || (!this.free && this.phase !== 'serve')) return 'wrong';
    const treat = copy(this.treat);
    this.counter.push(treat);
    if (this.counter.length > COUNTER) this.counter.splice(0, this.counter.length - COUNTER);
    this.served = treat;
    if (!this.free) this.step++;
    this.treat = this.free ? emptyTreat(treat.holder) : this.startTreat();
    return 'good';
  }

  /** After a finished lesson: count it, then the next lesson, or free play after both. */
  next(): void {
    if (!this.finished) return;
    this.done = Math.max(this.done, this.level + 1);
    if (this.level === 0) this.startLevel(1);
    else {
      this.free = true;
      this.startLevel(0);
    }
  }

  /** Switch between the lessons and free play. The treat starts fresh either way. */
  switchMode(): void {
    this.free = !this.free;
    if (!this.free) this.startLevel(this.done % 2);
    else this.treat = emptyTreat();
  }

  private startLevel(level: number): void {
    this.level = level;
    this.step = 0;
    this.treat = this.startTreat();
  }

  /** An order hands over its own holder; everything else starts on a waffle cone. */
  private startTreat(): Treat {
    return emptyTreat(this.order?.holder ?? 'cone');
  }
}
